/**
 * Red-Team Audit Batch 3 regression tests (`C2`, `H3`, `H10`):
 * - C2: Transform surplus daily cap (TRANSFORM_SURPLUS_DAILY), garden seed timing
 *       (same-write garden:* blocked, @t<unix_ts> pool buckets with GARDEN_MIN_AGE = 15s),
 *       and max vendor sell valuation (sv, 0 for unsellable / NO_VENDOR_ITEMS).
 * - H3: Server-synced monotonic game-day clock (server-clock.js, game-day.js, save-store.js,
 *       online-boot.js) + server-side MultiplayerSave::enforceMonotonicGameDay() and
 *       seasons.yetiMail future-year clamping.
 * - H10: MultiplayerSave::decide() only returns 'takeover' on a real conflict, server-tracked
 *        writer timestamps (ignoring client `since`, refusing unknown writers with 409), and
 *        Ledger::reapply() force-reapplying post-divergence unpriced mail sends even when
 *        forged into trade.applied.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/security-batch3-c2-h3-h10.test.js
 */
import assert from 'node:assert/strict';
import { before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { sellValue, unitValue } from '../tools/build-economy.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import {
  syncServerClock,
  serverClockNow,
  isServerClockSynced,
  resetServerClock,
} from '../public/js/server-clock.js?v=ba574e50';
import {
  GAME_EPOCH_MS,
  GAME_DAY_MS,
  GAME_HOUR_MS,
  gameNow,
  getGameDayKey,
  parseGameDayKey,
  compareGameDayKeys,
  shouldFireNewDay,
  newDayPending,
  setLastNewDayTs,
  getLastNewDayKey,
  getLastNewDayTs,
  resetGameDayClock,
} from '../public/js/game-day.js?v=fbd5cf0d';
import { createMultiplayerSaveStore, createSaveSync } from '../public/js/save-store.js?v=26cb01ad';
import { bootDataFrom } from '../public/js/online-boot.js?v=ada3f514';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skipPhp = skipWithoutSite || !HAS_PHP;
const ECON = skipWithoutSite ? null : JSON.parse(readFileSync(join(SITE_DIR, 'data/economy.json'), 'utf8'));

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const T0 = 1765000000;
const counts = (items = {}, currants = 0) => ({ items, currants });
const save = (inv = {}, currants = 0, extra = {}) => ({
  playerState: JSON.stringify({
    version: 7,
    inventory: inv,
    player: { currants, xp: 5000, level: 5 },
    systems: { quests: { completed: [] }, achievements: { unlocked: [] }, features: extra.features || {} },
  }),
  ...(extra.entries || {}),
});
const baseCredited = (extra = {}) => ({
  base: { base: 1 },
  level: { level: 5 },
  mark: { base: 1, base905: 1, books: 1 },
  builtn: { base: 1 },
  ...extra,
});
const mergeRows = (cred, rows) => {
  const next = structuredClone(cred);
  for (const [kind, ref, n] of rows) {
    next[kind] ||= {};
    if (n === 0 && kind === 'pool') delete next[kind][ref];
    else next[kind][ref] = n;
  }
  return next;
};

function phpLedger(op, args) {
  const code = `
    foreach (['Economy', 'LedgerMath', 'MultiplayerSave'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath, MultiplayerSave};
    $in = json_decode(stream_get_contents(STDIN), true);
    $e = Economy::shared();
    $a = $in['args'];
    $out = match ($in['op']) {
      'check' => LedgerMath::check($a[0], $a[1], [], $a[2], (float) $a[3], 50000.0, $e, null, fn (): int => 0, (int) ($a[4] ?? ${T0})),
      'reconcile' => LedgerMath::reconcile($a[0], $a[1], (float) $a[2], (float) $a[3], $e),
      'sellValue' => $e->sellValue($a[0]),
      'gardenSeed' => $e->gardenSeed($a[0]),
      'enforceMonotonicGameDay' => MultiplayerSave::enforceMonotonicGameDay($a[0], $a[1], (int) $a[2]),
      'gameDayKey' => MultiplayerSave::gameDayKey((int) $a[0]),
      'currentGlitchmasYear' => MultiplayerSave::currentGlitchmasYear((int) $a[0]),
      'decide' => MultiplayerSave::decide($a[0], $a[1], $a[2], $a[3], $a[4], $a[5], $a[6]),
    };
    echo json_encode($out);`;
  const raw = execFileSync(PHP, ['-r', code], { input: JSON.stringify({ op, args }) });
  return JSON.parse(String(raw), (k, v) => (Array.isArray(v) && !v.length && ['items', 'made', 'runs', 'capped', 'detail', 'held', 'spent'].includes(k) ? {} : v));
}

// ---------------------------------------------------------------------------
// C2: Transform surplus daily cap, garden seed timing & vendor sell valuation
// ---------------------------------------------------------------------------
describe('C2: transform surplus daily cap, garden timing & vendor sell valuation', { skip: skipPhp }, () => {
  it('economy.json carries sv on every tradeable class and sets sv=0 for unsellables & books', () => {
    for (const [cls, row] of Object.entries(ECON.items)) {
      assert.equal(typeof row.sv, 'number', `${cls} has numeric sv`);
      assert.ok(row.sv >= 0 && row.sv <= row.v, `${cls}: 0 <= sv (${row.sv}) <= v (${row.v})`);
      assert.equal(row.sv, sellValue(cls), `${cls} matches sellValue()`);
    }
    for (const unsellable of ['emblem_alph', 'icon_alph', 'element_red', 'book', 'npc_cubimal_batterfly', 'stoot_barfield_pullstring_doll', 'gameshow_ticket']) {
      assert.equal(ECON.items[unsellable].sv, 0, `${unsellable} has sv=0`);
      assert.equal(phpLedger('sellValue', [unsellable]), 0, `PHP sellValue(${unsellable}) = 0`);
    }
    assert.ok(ECON.items.apple.sv > 0 && ECON.items.apple.sv < unitValue('apple'));
    assert.equal(phpLedger('gardenSeed', ['seed_spinach']), true);
    assert.equal(phpLedger('gardenSeed', ['plain_metal']), false);
  });

  it('deleting unsellable sv=0 items yields 0 budget/currants', () => {
    for (const cls of ['element_red', 'book', 'npc_cubimal_batterfly', 'stoot_barfield_pullstring_doll', 'emblem_alph']) {
      const r = phpLedger('reconcile', [counts({ [cls]: 10 }, 0), counts({}, 500), 0, 50_000]);
      assert.deepEqual(r.clamped, counts({}, 500), `deleting ${cls} cannot fund currants`);
      assert.equal(r.delta.currants, 0);
    }
  });

  it('blocks same-write garden harvesting while keeping 2s street:* and machine/craft recipes working', () => {
    const sameWrite = phpLedger('check', [counts({ seed_spinach: 1 }), baseCredited(), save({ spinach: 12 }), 0, T0]);
    assert.equal(sameWrite.reconciled.runs['garden:seed_spinach'], undefined, 'garden:* blocked in same-write explain()');
    // Unused seed_spinach loss only funds its vendor sell value sv=10 -> floor(10/3)=3 spinach, clamping the remaining 9.
    const maxFromSell = Math.floor(ECON.items.seed_spinach.sv / ECON.items.spinach.v);
    assert.deepEqual(sameWrite.reconciled.clamped, counts({ spinach: 12 - maxFromSell }));
    assert.equal(sameWrite.after.items.spinach, maxFromSell);
    // Unnu Slight dragon (street:* transform) still works in one write with 0 budget.
    const dragon = phpLedger('check', [counts({ broccoli: 80 }), baseCredited(), save({ gem_ruby: 1 }), 0, T0]);
    assert.deepEqual(dragon.reconciled.clamped, counts());
    assert.equal(dragon.after.items.gem_ruby, 1);
  });

  it('rejects garden harvest < 5s after planting (keeping seed bucket untouched) and accepts >= 5s (double-Guano Spinach, #1936)', () => {
    const spinCrop = ECON.transforms.find((t) => t.s === 'garden:seed_spinach').o.spinach;
    const w1 = phpLedger('check', [counts({ seed_spinach: 2 }), baseCredited(), save({}), 0, T0]);
    assert.ok(w1.rows.some(([k, ref, n]) => k === 'pool' && ref === `seed_spinach@t${T0}` && n === 2));
    const cred1 = mergeRows(baseCredited(), w1.rows);

    // 2 seconds later (< 5s GARDEN_MIN_AGE): rejected, bucket stays intact
    const tooEarly = phpLedger('check', [w1.after, cred1, save({ spinach: spinCrop }), 0, T0 + 2]);
    assert.deepEqual(tooEarly.reconciled.clamped, counts({ spinach: spinCrop }));
    assert.equal(tooEarly.rows.filter(([k]) => k === 'pool').length, 0, 'young seed bucket untouched');

    // 5 seconds later (double-Guano Spinach): succeeds and consumes 1 seed from @t bucket
    const ready = phpLedger('check', [w1.after, cred1, save({ spinach: spinCrop }), 0, T0 + 5]);
    assert.deepEqual(ready.reconciled.clamped, counts());
    assert.equal(ready.after.items.spinach, spinCrop);
    assert.ok(ready.rows.some(([k, ref, n]) => k === 'pool' && ref === `seed_spinach@t${T0}` && n === 1));
  });

  it("clamps exponential garden seed loop once the gardens' day (500,000, #1754 / #1936) is exhausted", () => {
    const spinCrop = ECON.transforms.find((t) => t.s === 'garden:seed_spinach').o.spinach;
    const w1 = phpLedger('check', [counts({ seed_spinach: 20_000 }), baseCredited(), save({}), 0, T0]);
    const cred1 = mergeRows(baseCredited(), w1.rows);
    const w2 = phpLedger('check', [w1.after, cred1, save({ spinach: 20_000 * spinCrop }), 0, T0 + 60]);
    assert.ok((w2.reconciled.clamped.items.spinach || 0) > 0, 'huge spinach harvest clamped by the gardens\' daily cap');
    assert.ok(w2.after.items.spinach < 20_000 * spinCrop);
    const xfRow = w2.rows.find(([k, ref]) => k === 'xfday' && ref === 'garden');
    assert.ok(xfRow && xfRow[2] > 499_000 && xfRow[2] <= 500_000, `xfday garden persisted: ${JSON.stringify(xfRow)}`);
  });

  it('clamps paper -> book -> 10 notes loop at daily transform surplus cap', () => {
    // 10000 paper -> 10000 books -> 100,000 notes (surplus = 10000 * (10*4 - 2) = 380,000 > 250,000)
    const r = phpLedger('check', [counts({ paper: 10_000 }), baseCredited(), save({ note: 100_000 }), 0, T0]);
    assert.ok((r.reconciled.clamped.items.note || 0) > 30_000, 'paper->book->notes loop clamped');
    assert.ok(r.after.items.note < 70_000);
  });

  it('clamps luxury_tortellini mass-craft loop at daily transform surplus cap', () => {
    // Each luxury_tortellini has surplus 398; 1000 crafts = 398,000 surplus > 250,000 cap (allows floor(250000/398)=628 transform runs).
    // Any leftover unconsumed ingredients only fund their vendor sell value sv < v (zero net profit); excess is clamped.
    const start = counts({ cheese_very_very_stinky: 2000, green: 3000, plain_noodles: 2000, wicked_bolognese_sauce: 1000 });
    const r = phpLedger('check', [start, baseCredited(), save({ luxury_tortellini: 1000 }), 0, T0]);
    assert.equal(r.reconciled.runs['recipe:luxury_tortellini'], 628);
    assert.ok((r.reconciled.clamped.items.luxury_tortellini || 0) >= 100, 'mass-craft surplus clamped');
    assert.ok(r.after.items.luxury_tortellini < 900);
  });

  it('allows an honest chef and honest multi-plot gardener with 0 false clamps', () => {
    // Honest chef cooks 5 luxury_tortellini (surplus 1,990)
    const chefStart = counts({ cheese_very_very_stinky: 10, green: 15, plain_noodles: 10, wicked_bolognese_sauce: 5 });
    const chef = phpLedger('check', [chefStart, baseCredited(), save({ luxury_tortellini: 5 }), 0, T0]);
    assert.deepEqual(chef.reconciled.clamped, counts());
    assert.equal(chef.after.items.luxury_tortellini, 5);
    const credAfterChef = mergeRows(baseCredited(), chef.rows);

    // Honest multi-plot gardener plants 12 plots (6 cucumber, 6 spinach), harvests 20 minutes later
    const cucCrop = ECON.transforms.find((t) => t.s === 'garden:seed_cucumber').o.cucumber;
    const spinCrop = ECON.transforms.find((t) => t.s === 'garden:seed_spinach').o.spinach;
    const plant = phpLedger('check', [counts({ seed_cucumber: 6, seed_spinach: 6 }), credAfterChef, save({}), 0, T0 + 10]);
    assert.deepEqual(plant.reconciled.clamped, counts());
    const credAfterPlant = mergeRows(credAfterChef, plant.rows);

    const harvest = phpLedger('check', [plant.after, credAfterPlant, save({ cucumber: 6 * cucCrop, spinach: 6 * spinCrop }), 0, T0 + 1210]);
    assert.deepEqual(harvest.reconciled.clamped, counts());
    assert.equal(harvest.after.items.cucumber, 6 * cucCrop);
    assert.equal(harvest.after.items.spinach, 6 * spinCrop);
  });
});

// ---------------------------------------------------------------------------
// H3: Server-synced monotonic game-day clock & seasonal year clamp
// ---------------------------------------------------------------------------
describe('H3: server-synced monotonic game-day clock & seasonal year clamp', () => {
  const store = new Map();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    };
    resetServerClock();
    resetGameDayClock();
  });

  it('syncServerClock isolates gameNow()/serverClockNow() and shouldFireNewDay() from OS Date.now() jumps (-4h/+4h)', () => {
    const dayStart = GAME_EPOCH_MS + 100 * GAME_DAY_MS;
    const serverStart = dayStart + 2 * GAME_HOUR_MS;
    let fakeMono = 10_000;
    syncServerClock(serverStart, { monoNow: () => fakeMono });
    assert.equal(isServerClockSynced(), true);
    assert.equal(serverClockNow(), serverStart);
    assert.equal(gameNow(), serverStart);

    // Seed day clock at serverStart
    assert.equal(shouldFireNewDay(), false);
    assert.equal(getLastNewDayKey(), getGameDayKey(serverStart));

    // Mock OS Date.now jumping -4h and +4h: server-synced clock ignores it!
    const origDateNow = Date.now;
    try {
      Date.now = () => serverStart - GAME_DAY_MS;
      assert.equal(gameNow(), serverStart);
      assert.equal(shouldFireNewDay(), false);
      assert.equal(newDayPending(), false);

      Date.now = () => serverStart + GAME_DAY_MS * 3;
      assert.equal(gameNow(), serverStart);
      assert.equal(shouldFireNewDay(), false);
      assert.equal(newDayPending(), false);

      // Advance monotonic clock past official midnight (+22 game hours + 1 min): now it fires once!
      fakeMono += 22 * GAME_HOUR_MS + 60_000;
      assert.equal(shouldFireNewDay(), true);
      setLastNewDayTs(gameNow());
      assert.equal(shouldFireNewDay(), false);

      // Backward server jitter never moves serverClockNow() backward
      const beforeJitter = serverClockNow();
      syncServerClock(beforeJitter - 5000, { monoNow: () => fakeMono });
      assert.equal(serverClockNow(), beforeJitter);
    } finally {
      Date.now = origDateNow;
    }
  });

  it('monotonic day-key comparison refuses backward new-day triggers and backward setLastNewDayTs()', () => {
    const day10 = GAME_EPOCH_MS + 10 * GAME_DAY_MS + GAME_HOUR_MS;
    const day9 = day10 - GAME_DAY_MS;
    const day11 = day10 + GAME_DAY_MS;
    assert.ok(compareGameDayKeys('10-01-01', '9-12-01') > 0);
    assert.deepEqual(parseGameDayKey('10-01-01'), { year: 10, month: 1, day: 1 });
    assert.equal(parseGameDayKey('bad'), null);

    setLastNewDayTs(day10);
    assert.equal(shouldFireNewDay(day9), false, 'backward -4h jump never triggers new day');
    assert.equal(newDayPending(day9), false);
    assert.equal(setLastNewDayTs(day9), false, 'refuses backward overwrite by default');
    assert.equal(getLastNewDayKey(), getGameDayKey(day10));
    assert.equal(getLastNewDayTs(), day10);

    // Explicit allowBackward works (used only by QA animalcrowdrespawn demo)
    assert.equal(setLastNewDayTs(day9, { allowBackward: true }), true);
    assert.equal(getLastNewDayKey(), getGameDayKey(day9));
    assert.equal(shouldFireNewDay(day11), true);
  });

  it('online-boot bootDataFrom and save-store sync serverNow on boot, 200 OK, and 409 conflict', async () => {
    const tBoot = GAME_EPOCH_MS + 200 * GAME_DAY_MS + 1000;
    const boot = bootDataFrom({
      account: { urls: { api: '/wp-json/groddle/v1/', nonce: '/nonce' }, nonce: 'abc1234567' },
      session: { player: { id: 1, name: 'Ada' } },
      save: { version: 2, updatedAt: '2026-12-16T00:00:00Z', serverNow: tBoot, data: { kind: 'groddle-multiplayer', format: 1, entries: { playerState: '{"player":{"level":1}}' } } },
      writer: 'writerBoot11',
    });
    assert.equal(boot.serverNow, tBoot);
    const mp = createMultiplayerSaveStore({ boot, fetch: async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ version: 3, updatedAt: '2026-12-16T00:01:00Z', serverNow: tBoot + 60_000 }) }) });
    assert.equal(isServerClockSynced(), true);
    assert.ok(serverClockNow() >= tBoot);
    mp.close();

    // Also syncs from 409 refusal data.data.serverNow
    resetServerClock();
    const t409 = tBoot + 120_000;
    const sync = createSaveSync({
      url: '/save',
      version: 1,
      writer: 'writer409aaa',
      payload: () => ({}),
      fetch: async () => ({
        ok: false,
        status: 409,
        headers: new Headers(),
        json: async () => ({ code: 'groddle_save_elsewhere', message: 'elsewhere', data: { version: 2, updatedAt: '2026-12-16T00:02:00Z', savedAt: 0, serverNow: t409 } }),
      }),
    });
    sync.changed();
    assert.equal(await sync.flush(), 'elsewhere');
    assert.equal(isServerClockSynced(), true);
    assert.ok(serverClockNow() >= t409);
  });

  it('MultiplayerSave::enforceMonotonicGameDay rejects backward keys and clamps future keys + future yetiMail years', { skip: skipPhp }, () => {
    const nowSec = Math.floor(Date.UTC(2026, 11, 25, 20, 0, 0) / 1000); // Dec 25, 2026 -> Glitchmas year 2026
    const serverKey = phpLedger('gameDayKey', [nowSec]);
    const prevKey = phpLedger('gameDayKey', [nowSec - 14400]);
    const futureKey = phpLedger('gameDayKey', [nowSec + 14400 * 500]);
    assert.equal(phpLedger('currentGlitchmasYear', [nowSec]), 2026);
    assert.equal(phpLedger('currentGlitchmasYear', [Math.floor(Date.UTC(2027, 0, 2, 20, 0, 0) / 1000)]), 2026);

    // 1. Backward lastNewDayKey rejected (keeps stored key & ts)
    const stored = { lastNewDayKey: serverKey, lastNewDayTs: String(nowSec * 1000) };
    const rewound = phpLedger('enforceMonotonicGameDay', [{ lastNewDayKey: prevKey, lastNewDayTs: String((nowSec - 14400) * 1000) }, stored, nowSec]);
    assert.equal(rewound.lastNewDayKey, serverKey);
    assert.equal(rewound.lastNewDayTs, String(nowSec * 1000));

    // 2. Missing lastNewDayKey when stored has one restores stored key & ts
    const dropped = phpLedger('enforceMonotonicGameDay', [{}, stored, nowSec]);
    assert.equal(dropped.lastNewDayKey, serverKey);
    assert.equal(dropped.lastNewDayTs, String(nowSec * 1000));

    // 3. Future lastNewDayKey + future yetiMail years clamped
    const futureSave = {
      lastNewDayKey: futureKey,
      lastNewDayTs: String((nowSec + 14400 * 500) * 1000),
      playerState: JSON.stringify({
        systems: {
          features: {
            seasons: {
              yetiMail: ['glitchmas:2025', 'glitchmas:2026', 'glitchmas:2027', 'glitchmas:2099'],
            },
          },
        },
      }),
    };
    const clamped = phpLedger('enforceMonotonicGameDay', [futureSave, null, nowSec]);
    assert.equal(clamped.lastNewDayKey, serverKey);
    assert.equal(clamped.lastNewDayTs, String(nowSec * 1000));
    const parsedState = JSON.parse(clamped.playerState);
    assert.deepEqual(parsedState.systems.features.seasons.yetiMail, ['glitchmas:2025', 'glitchmas:2026']);
  });
});

// ---------------------------------------------------------------------------
// H10: Server-computed multi-tab takeover `since` & hardened `reapply()`
// ---------------------------------------------------------------------------
describe('H10: decide() real-conflict gate, server writerSince & unpriced reapply hardening', { skip: skipPhp }, () => {
  it('decide() never returns takeover without a real conflict', () => {
    // Owning writer with takeover=true -> write / superseded (never takeover!)
    assert.equal(phpLedger('decide', [4, 'writerAAA111', 3, 4, 'writerAAA111', 4, true]), 'write');
    assert.equal(phpLedger('decide', [4, 'writerAAA111', 3, 4, 'writerAAA111', 2, true]), 'superseded');
    // Unclaimed up-to-date row with takeover=true -> write (never takeover!)
    assert.equal(phpLedger('decide', [4, '', 0, 4, 'writerAAA111', 1, true]), 'write');
    // Real conflict (different writer or stale unclaimed version) with takeover=true -> takeover!
    assert.equal(phpLedger('decide', [4, 'writerBBB222', 1, 4, 'writerAAA111', 2, true]), 'takeover');
    assert.equal(phpLedger('decide', [5, '', 0, 4, 'writerAAA111', 2, true]), 'takeover');
  });

  it('MultiplayerSave::write ignores client-supplied since completely', () => {
    const src = readFileSync(join(SITE_DIR, 'src/MultiplayerSave.php'), 'utf8');
    assert.doesNotMatch(src, /\$body\['since'\]/);
  });

  describe('end-to-end on throwaway MariaDB', { skip: skipDb }, () => {
    let r;
    before(() => {
      r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/ledger-reapply/h10-takeover.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 120000 }).toString());
    });

    it('ran cleanly and dropped its throwaway database', () => {
      assert.equal(r.error, undefined, r.error);
      assert.match(r.db, /^test_groddle_h10_[0-9a-f]{8}$/);
      assert.equal(r.dropped, true);
    });

    it('prunes tracked writers beyond 16 and keeps writer kind outside DAILY_KINDS', () => {
      assert.equal(r.pruneCount, 16);
      assert.equal(r.oldestDropped, null);
      assert.equal(r.newestKept, true);
      assert.equal(r.writerInDailyKinds, false);
    });

    it('refuses unknown/forged writer takeover with 409 groddle_save_elsewhere and includes serverNow', () => {
      assert.equal(r.unknownWriter.status, 409);
      assert.equal(r.unknownWriter.code, 'groddle_save_elsewhere');
      assert.equal(r.unknownWriter.hasServerNow, true);
    });

    it('ignores forged future client since and force-reapplies forged trade.applied unpriced mail send with reload=true', () => {
      assert.equal(r.takeover.status, 200);
      assert.equal(r.takeover.took, true);
      assert.equal(r.takeover.reload, true);
      assert.equal(r.takeover.hasServerNow, true);
      assert.equal(r.takeover.inv.apple, 1, 'priced trade applied using server writerSince');
      assert.equal(r.takeover.inv.emotional_bear, 1, 'priced trade applied using server writerSince');
      assert.equal(r.takeover.inv.crabphones, 0, 'forged trade.applied could not skip post-divergence unpriced mail send');
      assert.equal(r.takeover.writerUpdated, true);
    });
  });
});
