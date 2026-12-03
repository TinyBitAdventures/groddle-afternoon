/**
 * #927 (Unnu Slight, desktop 1660x919, root R18): Unnu Slight's check_apples (LIFUNGIBHQ1243A.xml 80-102).
 * Step into the dragon's mouth with 80 Broccoli and it takes them, says "Nom nom nom", lights the rays
 * (apples_got, fading out 3 s later in turn_off_glow) and gives a Modestly Sized Ruby 2 s later. The box
 * that fired it was not archived: ours, in the throat, read from the art (js/street-rewards.js). Online the
 * ledger takes the trade as a transform (site data/economy.json, street:GIFUNGIBHQ1243A:check_apples).
 * The rays starting hidden is tests/hidden-decos-927.test.js; the browser part here checks both.
 *
 * Fails on e85e58a1576: no street rewards, and the rays drawn on arrival.
 * Run: node --test tests/unnu-dragon-927.test.js (the browser part holds the browser lock).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createEventRuntime, runLocationEvent } from '../public/js/location-events.js?v=539d444b';
import {
  STREET_REWARDS,
  UNNU_SLIGHT_TSID,
  checkStreetReward,
  dueGifts,
  inRewardBox,
  locationToScreen,
  normalizePendingGifts,
  streetRewardFor,
  streetRewardTransforms,
} from '../public/js/street-rewards.js?v=7fed7a86';
import { runStreetReward, streetRewardsFeature } from '../public/js/features/street-rewards-feature.js?v=fa305860';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const street = (tsid) => JSON.parse(readFileSync(join(streetsDir, `${tsid}.json`), 'utf8'));
const RAYS = ['bureaucratic_hall_light_ray_1_1344626601204', 'bureaucratic_hall_light_ray_1_1344626601205'];

describe('#927: Unnu Slight\'s dragon eats 80 Broccoli for a Ruby', () => {
  const def = STREET_REWARDS[UNNU_SLIGHT_TSID];

  it('the rule is the street\'s script: 80 Broccoli, one Ruby 2 s later, "Nom nom nom", the glow', () => {
    assert.equal(streetRewardFor('LIFUNGIBHQ1243A'), def);
    assert.deepEqual(checkStreetReward(def, 79), { ok: false, have: 79 });
    assert.deepEqual(checkStreetReward(def, 120), { ok: true, take: { classTsid: 'broccoli', count: 80 }, give: { classTsid: 'gem_ruby', count: 1, delayMs: 2000 } });
    assert.equal(def.activity, 'Nom nom nom');
    const s = street(UNNU_SLIGHT_TSID);
    assert.equal(s.events.check_apples?.[0]?.code?.supported, false, 'the script\'s own code stays unsupported: this runs it');
    const rt = createEventRuntime();
    const glow = runLocationEvent(rt, s.events, def.broadcast, { now: 0 }).filter((e) => e.type === 'deco');
    assert.deepEqual(glow.map((e) => [e.id, e.visible]).sort(), RAYS.map((id) => [id, true]));
    assert.deepEqual(rt.timers.map((t) => [t.event, t.at]), [['turn_off_glow', 3000]]);
  });

  it('the box is in the dragon\'s throat: over the jaw\'s floor, round the point the Broccoli is fed to', () => {
    const s = street(UNNU_SLIGHT_TSID);
    const box = def.box;
    const mouth = locationToScreen(s, def.mouth);
    assert.deepEqual(mouth, { x: 500, y: 1075 });
    assert.ok(inRewardBox(box, mouth.x, mouth.y), 'the mouth point is inside');
    // The floor under the box (platforms are location space): standable all the way across it.
    const floorAt = (x) => {
      const lx = x + s.bounds.l;
      // The lowest standable line there (the ledges high in the rock are above the throat).
      const ys = s.platforms
        .filter((q) => Number(q.pc_perm) !== 0 && Number(q.pc_perm) !== 1 && Math.min(q.x1, q.x2) <= lx && lx <= Math.max(q.x1, q.x2))
        .map((q) => q.y1 + ((q.y2 - q.y1) * (lx - q.x1)) / (q.x2 - q.x1) - s.bounds.t);
      return ys.length ? Math.max(...ys) : null;
    };
    for (const x of [box.x - box.w / 2, box.x, box.x + box.w / 2]) {
      const y = floorAt(x);
      assert.ok(y != null, `a floor at ${x}`);
      assert.ok(inRewardBox(box, x, y), `feet on the floor at ${x} (${Math.round(y)}) are in the box`);
    }
    assert.ok(!inRewardBox(box, box.x + box.w / 2 + 20, floorAt(box.x + box.w / 2 + 20)), 'past the throat, outside');
    assert.match(box.why, /^Ours:/);
  });

  it('the trade: the Broccoli go, the glow is asked for, the words, and the Ruby comes 2 s later (pack, or the floor when full)', () => {
    const s = street(UNNU_SLIGHT_TSID);
    const lines = [];
    const data = {};
    const flown = [];
    const dropped = [];
    let room = 99;
    const engine = {
      inv: { broccoli: 85, gem_ruby: 0 },
      started: true,
      streetTsid: UNNU_SLIGHT_TSID,
      player: { x: 900, y: 1300 },
      refreshPack() {},
      pushActivity: (t) => lines.push(t),
      setData: (k, v) => { data[k] = v; },
      query: (name) => (name === 'packRoom' ? room : null),
      flyToPack: (cls, n, from) => flown.push([cls, n, from.x, from.y]),
      dropWorldStack: (cls, n) => dropped.push([cls, n]),
      transientInstance: () => false,
      homeContext: () => ({}),
      param: () => null,
    };
    streetRewardsFeature.onStreetEnter(s, engine);
    assert.equal(data.rewardStreet, 'Unnu Slight');
    streetRewardsFeature.onTick(16, 0, engine);
    assert.equal(engine.inv.broccoli, 85, 'outside the mouth nothing happens');
    engine.player = { x: def.box.x, y: def.box.y - 20 };
    streetRewardsFeature.onTick(16, 0, engine);
    assert.equal(engine.inv.broccoli, 5);
    assert.deepEqual(lines, ['Nom nom nom']);
    assert.equal(data.rewardLast, 'traded');
    assert.equal(engine.inv.gem_ruby, 0, 'the Ruby is 2 s off');
    assert.equal(streetRewardsFeature.save().pending.length, 1, 'owed, and saved');
    streetRewardsFeature.onTick(16, 0, engine);
    assert.equal(engine.inv.broccoli, 5, 'standing in it does not run it again');
    // Two seconds on, from the mouth.
    const realNow = Date.now;
    Date.now = () => realNow() + 2100;
    try {
      streetRewardsFeature.onTick(16, 0, engine);
    } finally {
      Date.now = realNow;
    }
    assert.equal(engine.inv.gem_ruby, 1);
    assert.deepEqual(flown, [['gem_ruby', 1, 500, 1075]]);
    assert.equal(data.rewardLast, 'paid:gem_ruby:1');
    // Out and in again with only 5: nothing.
    engine.player = { x: 900, y: 1300 };
    streetRewardsFeature.onTick(16, 0, engine);
    engine.player = { x: def.box.x, y: def.box.y - 20 };
    streetRewardsFeature.onTick(16, 0, engine);
    assert.equal(data.rewardLast, 'short:5');
    assert.equal(engine.inv.broccoli, 5);
    // A full pack: the Ruby lands at the player's feet.
    engine.inv.broccoli = 80;
    room = 0;
    assert.equal(runStreetReward(engine, 0), true);
    streetRewardsFeature.onTick(16, 0, engine);
    assert.deepEqual(dropped, [['gem_ruby', 1]]);
    streetRewardsFeature.onStreetClear(engine);
  });

  it('a Ruby still owed when the page went is paid on the next load', () => {
    assert.deepEqual(normalizePendingGifts([{ classTsid: 'gem_ruby', count: 1, at: 50 }, { classTsid: '../x', count: 1 }, null], 0), [{ classTsid: 'gem_ruby', count: 1, at: 50, x: 0, y: 0 }]);
    assert.deepEqual(dueGifts([{ at: 10 }, { at: 30 }], 20), { due: [{ at: 10 }], rest: [{ at: 30 }] });
    streetRewardsFeature.restore({ pending: [{ classTsid: 'gem_ruby', count: 1, at: 1 }] });
    const engine = { inv: {}, started: true, refreshPack() {}, setData() {}, query: () => 9, player: null };
    streetRewardsFeature.onTick(16, 0, engine);
    assert.equal(engine.inv.gem_ruby, 1);
    assert.deepEqual(streetRewardsFeature.save(), {});
  });

  it('the ledger\'s transform: 80 Broccoli into a Ruby, timed', () => {
    assert.deepEqual(streetRewardTransforms(), [{ s: 'street:GIFUNGIBHQ1243A:check_apples', i: { broccoli: 80 }, o: { gem_ruby: 1 }, w: true }]);
  });
});

describe('#927: online, the site\'s ledger takes the trade', { skip: (skipWithoutSite || !HAS_PHP) && 'needs the site repo and PHP' }, () => {
  const check = (ledger, credited, entries, now) => {
    const code = `
      foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\{Economy, LedgerMath};
      $a = json_decode(stream_get_contents(STDIN), true);
      echo json_encode(LedgerMath::check($a[0], $a[1], [], $a[2], 0.0, 50000.0, Economy::shared(), null, fn (): int => 0, (int) $a[3]));`;
    const out = execFileSync(PHP, ['-r', code], { input: JSON.stringify([ledger, credited, entries, now]) });
    return JSON.parse(String(out), (k, v) => (Array.isArray(v) && !v.length && ['items', 'made', 'runs', 'capped', 'detail', 'held', 'spent'].includes(k) ? {} : v));
  };
  const counts = (items = {}) => ({ items, currants: 0 });
  const save = (inv) => ({ playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0, xp: 5000, level: 5 }, systems: { quests: { completed: [] }, achievements: { unlocked: [] } } }) });
  const credited = (extra = {}) => ({ base: { base: 1 }, level: { level: 5 }, mark: { base: 1, base905: 1 }, ...extra });
  const T0 = Date.UTC(2026, 11, 3, 12, 5) / 1000;
  const econ = skipWithoutSite ? { transforms: [] } : JSON.parse(readFileSync(join(SITE_DIR, 'data/economy.json'), 'utf8'));

  it('economy.json carries it (tools/build-economy.mjs)', () => {
    assert.deepEqual(econ.transforms.find((t) => t.s === 'street:GIFUNGIBHQ1243A:check_apples'), { s: 'street:GIFUNGIBHQ1243A:check_apples', i: { broccoli: 80 }, o: { gem_ruby: 1 }, w: 1 });
  });

  it('in one write, with no earning budget, the Ruby stands', () => {
    const r = check(counts({ broccoli: 80 }), credited(), save({ gem_ruby: 1 }), T0);
    assert.deepEqual(r.after.items, { gem_ruby: 1 });
    assert.deepEqual(r.reconciled.clamped, counts());
  });

  it('the Broccoli in one write and the Ruby in the next stand too (the pool)', () => {
    const w1 = check(counts({ broccoli: 80 }), credited(), save({}), T0);
    const pool = Object.fromEntries(w1.rows.filter((x) => x[0] === 'pool').map(([, ref, n]) => [ref, n]));
    const r = check(w1.after, credited({ pool }), save({ gem_ruby: 1 }), T0 + 5);
    assert.deepEqual(r.after.items, { gem_ruby: 1 });
    assert.deepEqual(r.reconciled.clamped, counts());
  });

  it('a second Ruby the Broccoli do not explain does not stand outside the budget', () => {
    const r = check(counts({ broccoli: 80 }), credited(), save({ gem_ruby: 2 }), T0);
    assert.equal(r.after.items.gem_ruby, 1);
  });
});

describe('#927 in the browser (desktop 1660x919, Unnu Slight)', { skip: process.env.GRODDLE_SKIP_BROWSER === '1' && 'GRODDLE_SKIP_BROWSER' }, () => {
  const h = {};
  let chromium = null;
  before(async () => {
    try {
      await import('../tools/qa/playwright-env.mjs');
      chromium = (await import('playwright')).chromium;
    } catch {
      chromium = null;
    }
    if (!chromium) return;
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'unnu-dragon-927', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the rays start hidden; stepping into the mouth with 80 Broccoli lights them, pays a Ruby, then they fade', { timeout: 60_000 }, async (t) => {
    if (!chromium) return t.skip('no Playwright');
    const page = await h.chrome.browser.newPage({ viewport: { width: 1660, height: 919 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=${UNNU_SLIGHT_TSID}&streetx=900&streety=1300&unnudemo=1`);
    await page.waitForFunction((tsid) => window.groddleQA?.snapshot?.().street?.tsid === tsid && !document.body.classList.contains('is-booting'), UNNU_SLIGHT_TSID, { timeout: 30_000 });
    await page.waitForTimeout(1200);
    const rays = () => page.evaluate((ids) => ids.map((id) => window.groddleQA.streetDeco(id)?.visible), RAYS);
    assert.deepEqual(await rays(), [false, false], 'hidden on arrival');
    const data = () => page.evaluate(() => ({ ...document.querySelector('canvas')?.dataset }));
    assert.equal((await data()).rewardStreet, 'Unnu Slight');
    const box = STREET_REWARDS[UNNU_SLIGHT_TSID].box;
    await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [box.x, box.y - box.h / 2]);
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.rewardLast === 'traded', null, { timeout: 5000 });
    await page.waitForTimeout(1600);
    assert.deepEqual(await rays(), [true, true], 'the glow');
    await page.waitForFunction(() => /^paid:gem_ruby:1$/.test(document.querySelector('canvas')?.dataset.rewardLast || ''), null, { timeout: 5000 });
    await page.waitForTimeout(3500);
    assert.deepEqual(await rays(), [false, false], 'faded 3 s on');
    assert.deepEqual(errors, []);
    await page.close();
  });
});
