/**
 * Dec 24 hunt — Neon's six v0.124.0 bug fixes (Explainer dec-24-hunt call 5):
 * 1. Tool break sound (TOOL_BREAKS) across all player tool wears via listenForToolBreaks.
 * 2. Croaking on a Tower floor preserves towerFloor through Naraka and resurrects back on that floor.
 * 3. Crafty Bot preserves virtual bot.clock while awaiting a shared-floor take so away catch-up finishes.
 * 4. Online server clock compensates for page/module load time between bootDataFrom and save-store anchor.
 * 5. Double-clicking Play disables the button and guards enter() against claiming the save twice.
 * 6. Any failed texture (not only timeouts and kept caches) retries automatically; crest and map-inside drop failed entries.
 *
 * Run: node --test tests/hunt-dec24-six-fixes.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createToolConditionState, listenForToolBreaks, setToolRemaining, useToolCondition } from '../public/js/tools.js?v=db30273a';
import { croak, normalizeHellState, resurrect } from '../public/js/hell.js?v=28a3c81f';
import { advanceCraftybot, createBot, createCraftybotState, fetchAnswered, setCraftybotSpecs, setJobTotal } from '../public/js/craftybot.js?v=f710d0e5';
import { syncServerClock, serverClockNow, resetServerClock } from '../public/js/server-clock.js?v=ba574e50';
import { bootDataFrom } from '../public/js/online-boot.js?v=594b9b10';

const ROOT = join(import.meta.dirname, '..');
const readPub = (rel) => readFileSync(join(ROOT, 'public', rel), 'utf8');
setCraftybotSpecs(JSON.parse(readPub('assets/content/craftybot-specs.json')).specs);

describe('1. Tools play TOOL_BREAKS when wearing out', () => {
  afterEach(() => listenForToolBreaks(null));

  it('listenForToolBreaks fires once when a wear tool hits 0 and distinguishes fuel/charges', () => {
    const events = [];
    listenForToolBreaks((state, cls, info) => events.push({ state, cls, info }));
    const ts = createToolConditionState();
    setToolRemaining(ts, 'hatchet', 2);
    useToolCondition(ts, 'hatchet', 1);
    assert.equal(events.length, 0, 'normal wear does not fire break');
    const last = useToolCondition(ts, 'hatchet', 1);
    assert.equal(last.broke, true);
    assert.equal(events.length, 1);
    assert.equal(events[0].state, ts);
    assert.equal(events[0].cls, 'hatchet');
    assert.equal(events[0].info.fuel, false);
    assert.equal(events[0].info.charges, false);
    // Already broken: no second fire.
    useToolCondition(ts, 'hatchet', 1);
    assert.equal(events.length, 1);
  });

  it('game.js wires listenForToolBreaks for player toolState -> TOOL_BREAKS and stops playing alert on hand-tool breaks', () => {
    const src = readPub('game.js');
    assert.match(src, /listenForToolBreaks\(\(state, _classTsid, info\) => \{[\s\S]*?state === toolState && !info\?\.fuel && !info\?\.charges[\s\S]*?playSound\('TOOL_BREAKS'/);
    assert.match(src, /if \(isMachineArt\(record\.recipe\.tool\)\) playSfx\('alert'/);
  });
});

describe('2. Croaking on a Tower floor returns you to that Tower floor', () => {
  it('croak, normalizeHellState, and resurrect preserve towerFloor on resurrectLocation and teleport effect', () => {
    const died = croak({}, {
      streetTsid: 'RH_HOME_INT',
      x: 640,
      y: 540,
      home: 'interior',
      towerFloor: 2,
      label: 'Your Tower',
      pc: { energy: 0, mood: 0, energyMax: 100, moodMax: 100 },
      introDone: true,
      now: 1_700_000_000_000,
      rng: () => 0,
    });
    assert.equal(died.ok, true);
    assert.equal(died.state.resurrectLocation.towerFloor, 2);

    // Survives save/restore round-trip while dead in Naraka.
    const reloaded = normalizeHellState(JSON.parse(JSON.stringify(died.state)));
    assert.equal(reloaded.resurrectLocation.towerFloor, 2);

    const back = resurrect(reloaded, { energy: 0, mood: 0, energyMax: 100, moodMax: 100 }, 1_700_000_060_000, {
      streetExists: () => true,
    });
    assert.equal(back.ok, true);
    assert.equal(back.target.tsid, 'RH_HOME_INT');
    assert.equal(back.target.towerFloor, 2);
    const tp = back.effects.find((e) => e.type === 'teleport');
    assert.equal(tp.tsid, 'RH_HOME_INT');
    assert.equal(tp.x, 640);
    assert.equal(tp.y, 540);
    assert.equal(tp.towerFloor, 2);
  });

  it('hell-feature and home-tower-feature capture and restore towerFloor on croak/resurrect', () => {
    const hellFeat = readPub('js/features/hell-feature.js');
    const towerFeat = readPub('js/features/home-tower-feature.js');
    assert.match(hellFeat, /engine\.query\?\.\('towerFloorIndex', engine\)/);
    assert.match(hellFeat, /engine\.query\?\.\('towerRestoreFloor', to\.towerFloor, engine\)/);
    assert.match(towerFeat, /towerFloorIndex\(\)/);
    assert.match(towerFeat, /towerRestoreFloor\(floor\)/);
  });
});

describe('3. Crafty Bot preserves away time across shared-floor takes', () => {
  it('completes a 10-apple away job from a shared floor instead of dropping the absence at the first take', () => {
    const stacks = [
      { id: 'sh_c', cls: 'cherry', count: 30, x: 400 },
      { id: 'sh_m', cls: 'fruit_changing_machine', count: 1, x: 700 },
    ];
    const pending = [];
    const world = {
      inLocation: false,
      count(cls) {
        const list = String(cls).split('|');
        return stacks.filter((s) => list.includes(s.cls)).reduce((a, s) => a + s.count, 0);
      },
      find(cls) {
        const list = String(cls).split('|');
        const hit = stacks.find((s) => list.includes(s.cls) && s.count > 0);
        return hit ? { id: hit.id, cls: hit.cls, x: hit.x, count: hit.count } : null;
      },
      take(id, cls, n) {
        // Shared floor take: always returns -1 and answers asynchronously.
        const s = stacks.find((r) => r.id === id && r.cls === cls && r.count > 0);
        const got = s ? Math.min(s.count, n) : 0;
        if (s) s.count -= got;
        pending.push({ id, got });
        return -1;
      },
      put() { return 0; },
      wearTool() { return { broke: false }; },
      fuel() { return 0; },
      prompt() {},
      say() {},
      sound() {},
      imagination() {},
    };

    const t0 = 1_000_000;
    const bot = createBot(createCraftybotState(), 200, 'interior', t0);
    advanceCraftybot(bot, t0 + 2000, world);
    assert.equal(setJobTotal(bot, world, 'apple', 10), 0);

    // Player returns 10 minutes later.
    const tReturn = t0 + 2000 + 10 * 60_000;
    advanceCraftybot(bot, tReturn, world);
    assert.ok(bot.awaiting, 'paused waiting for shared-floor pickup');
    assert.ok(bot.clock < tReturn - 500_000, `bot.clock stayed at virtual ask time (${bot.clock} vs ${tReturn})`);

    // Pump async server answers and resume catch-up until done.
    for (let i = 0; i < 20 && pending.length; i += 1) {
      const ans = pending.shift();
      fetchAnswered(bot, world, ans.id, ans.got);
      advanceCraftybot(bot, tReturn, world);
    }
    assert.equal(bot.queue[0].crafted, 10, 'all 10 apples crafted during the 10-minute absence');
    assert.equal(bot.clock, tReturn);
    assert.equal(stacks[0].count, 0);
  });

  it('drops-mp-feature exposes craftybotSharedReady and craftybot-feature holds initial catch-up until ready', () => {
    const drops = readPub('js/features/drops-mp-feature.js');
    const cb = readPub('js/features/craftybot-feature.js');
    assert.match(drops, /craftybotSharedReady\(tsid, engine\)/);
    assert.match(cb, /function waitingForOnlineCatchup\(engine\)/);
  });
});

describe('4. Online clock compensates for load time before save-store anchors', () => {
  afterEach(() => resetServerClock());

  it('bootDataFrom stores serverNowAt and syncServerClock adds elapsed load time', () => {
    const boot = bootDataFrom({
      account: { urls: { api: 'https://example.test/api/', nonce: 'https://example.test/nonce' }, nonce: 'n1' },
      session: { player: { id: 1, name: 'Test' } },
      save: { version: 1, serverNow: 1_700_000_000_000, serverNowAt: 1000, data: { kind: 'groddle-multiplayer', format: 1, entries: { playerState: '{}' } } },
      writer: 'writer123456',
    });
    assert.equal(boot.serverNow, 1_700_000_000_000);
    assert.equal(boot.serverNowAt, 1000);

    let mono = 21_000; // 20 s of module loading
    syncServerClock(boot.serverNow, { receivedAt: boot.serverNowAt, monoNow: () => mono });
    assert.equal(serverClockNow(), 1_700_000_020_000, 'zero seconds behind after 20 s load');
    mono = 26_000;
    assert.equal(serverClockNow(), 1_700_000_025_000);
  });
});

describe('5. Double-clicking Play cannot claim the save twice', () => {
  it('online-boot disables Play immediately on click and guards enter() with gate.dataset.entering', () => {
    const src = readPub('js/online-boot.js');
    assert.match(src, /if \(c\.current\) \{\s*busy\(true\);\s*onPlay\?\.\(\);/);
    assert.match(src, /if \(gate\?\.dataset\?\.entering === '1'\) return;\s*if \(gate\?\.dataset\) gate\.dataset\.entering = '1';/);
  });
});

describe('6. Any failed texture retries automatically; crest and map-inside drop failed entries', () => {
  it('textures.js retries all failed pictures (not only timeouts or kept), and hall-extras + map-inside evict failures', () => {
    const tex = readPub('js/textures.js');
    assert.doesNotMatch(tex, /if \(isLoadTimeout\(err\) \|\| state\.kept\) retryLater/);
    assert.match(tex, /retryLater\(source, state\);/);

    const hall = readPub('js/features/hall-extras-feature.js');
    assert.match(hall, /img\.addEventListener\('error', \(\) => \{\s*if \(symbolImages\.get\(url\) === img\) symbolImages\.delete\(url\);/);

    const mapInside = readPub('js/map-inside.js');
    assert.match(mapInside, /i\.onerror = \(\) => \{ sheets\.delete\(url\); ok\(null\); \};/);
  });
});
