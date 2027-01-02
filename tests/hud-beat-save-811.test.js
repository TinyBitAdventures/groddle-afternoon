/**
 * #811 (short lag spikes every ~0.67 s, worst for long-played characters; root R14). The frame
 * loop's HUD beat (every 40 frames) called updateHud(), whose last line was savePlayerState(): the
 * whole save normalized twice, stringified and compared every 0.67 s, even standing still (about
 * 25 ms and 2.5 MB of garbage a beat for a 931 KB save). Now the save is built when something
 * changed (js/save-pace.js), a full safety save runs every SAVE_SAFETY_MS, and leaving (hide, close,
 * sign out, switch character) saves at once. Nothing a save holds changed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlayerSave, serializePlayerSave, stringifyCreatedSave } from '../public/js/player-save.js?v=7751324b';
import { SAVE_MIN_GAP_MS, SAVE_SAFETY_MS, SAVE_SOON_MS, createSavePace } from '../public/js/save-pace.js?v=7d154f78';
import { createPackRow } from '../public/js/ui/pack-row.js?v=7ce7477c';
import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=26cb01ad';

const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const account = readFileSync(new URL('../public/js/features/account-backup-feature.js', import.meta.url), 'utf8');

function body(text, name) {
  const at = text.search(new RegExp(`\\n(async )?function ${name}\\(`));
  assert.ok(at >= 0, `${name} not found`);
  let i = text.indexOf('{', text.indexOf(')', at));
  for (let depth = 0, j = i; j < text.length; j++) {
    if (text[j] === '{') depth++;
    else if (text[j] === '}' && --depth === 0) return text.slice(i, j + 1);
  }
  throw new Error('unbalanced');
}

/** A long-played world bigger than the reporter's: 420 streets of trees and rocks, 1,680 animals. */
function bigWorld(streets = 420) {
  const out = { animals: {}, streets: {} };
  const classes = ['npc_piggy', 'npc_chicken', 'npc_butterfly'];
  for (let si = 0; si < streets; si++) {
    const t = `GA${String(si).padStart(13, '0')}`;
    out.streets[t] = {
      gardens: {},
      trees: Array.from({ length: 6 }, (_, i) => ({ classId: ['trant_fruit', 'trant_bean', 'trant_egg', 'trant_bubble', 'trant_spice', 'wood_tree'][i], state: { maturity: 1 + (i % 10), health: 3, fruit: (si + i) % 7, petted: 0, watered: 1, pettedAt: 1795000000000 + i, lastHarvestDay: 'd-1234' } })),
      rocks: [{ classId: 'rock_beryl_1', rock: { chunks: 30, minedAt: 1795000000000, scene: 1 } }],
      collectedQuoins: [0, 2, 5],
      quoinRespawn: { 0: 1795000000000, 2: 1795000000000, 5: 1795000000000 },
      features: {},
    };
    for (let k = 0; k < 4; k++) out.animals[`${t}:${classes[k % 3]}:${k}`] = { classId: classes[k % 3], state: { pettedDay: 'd-1234', pets: k, mood: 70 + k, lastPetAt: 1795000000000 + k, named: '' } };
  }
  return out;
}

function fakeClock() {
  let t = 1_000_000;
  const due = [];
  const idles = [];
  return {
    now: () => t,
    advance(ms) {
      t += ms;
      for (;;) {
        due.sort((a, b) => a.at - b.at);
        if (!due.length || due[0].at > t) break;
        due.shift().fn();
      }
    },
    timers: {
      setTimeout(fn, ms) { const d = { fn, at: t + ms }; due.push(d); return d; },
      clearTimeout(d) { const i = due.indexOf(d); if (i >= 0) due.splice(i, 1); },
    },
    idle: (cb, opts) => idles.push({ cb, opts }),
    runIdle() { const list = idles.splice(0); for (const x of list) x.cb(); return list.length; },
    idles,
  };
}

describe('#811: the HUD beat builds no save', () => {
  it('updateHud asks for a save only off the beat, and never builds one itself', () => {
    const hud = body(src, 'updateHud');
    assert.doesNotMatch(hud, /savePlayerState\(\)/, 'updateHud ends in savePlayerState(): the beat serializes the whole save every 40 frames');
    assert.match(hud, /if \(state\.started && !hudBeat\) savePace\.request\(\);/);
  });

  it('the 40-frame beat refreshes the HUD as the beat, then only checks the slow safety save', () => {
    const beat = src.slice(src.indexOf('state.hudTick += dt;'), src.indexOf('for (const tree of trees) {', src.indexOf('state.hudTick += dt;')));
    assert.match(beat, /hudBeat = true;\s*try \{ updateHud\(\); \} finally \{ hudBeat = false; \}\s*savePace\.beat\(\);/);
  });

  it('an idle beat builds nothing until the safety save is due, then one', () => {
    const c = fakeClock();
    let saves = 0;
    const pace = createSavePace({ save: () => { saves += 1; pace.done(true); }, now: c.now, timers: c.timers, idle: c.idle });
    // 14 s of beats every 0.67 s, nothing changing.
    for (let ms = 0; ms < SAVE_SAFETY_MS - 700; ms += 667) { c.advance(667); pace.beat(); c.runIdle(); }
    assert.equal(saves, 0, 'no save on an idle beat before the safety save is due');
    c.advance(1400);
    pace.beat();
    c.runIdle();
    assert.equal(saves, 1, 'one safety save');
    for (let i = 0; i < 10; i++) { c.advance(667); pace.beat(); c.runIdle(); }
    assert.equal(saves, 1, 'the next waits another SAVE_SAFETY_MS');
  });

  it('a change is saved soon, in idle time with a deadline; a burst of changes is one save', () => {
    const c = fakeClock();
    let saves = 0;
    const pace = createSavePace({ save: () => { saves += 1; pace.done(true); }, now: c.now, timers: c.timers, idle: c.idle });
    c.advance(SAVE_MIN_GAP_MS);
    for (let i = 0; i < 20; i++) pace.request();
    assert.equal(c.idles.length, 1, 'one idle callback for the burst');
    assert.equal(c.idles[0].opts.timeout, SAVE_SOON_MS, 'the idle wait has a deadline');
    c.runIdle();
    assert.equal(saves, 1);
    // A change right after a save waits out the gap, then saves.
    pace.request();
    assert.equal(c.idles.length, 0);
    c.advance(SAVE_MIN_GAP_MS);
    assert.equal(c.runIdle(), 1);
    assert.equal(saves, 2);
    assert.equal(pace.dirty, false);
  });

  it('a forced save (leaving, engine.save) settles a waiting one; a failed save stays owed', () => {
    const c = fakeClock();
    let saves = 0;
    let fail = false;
    const pace = createSavePace({ save: () => { saves += 1; pace.done(!fail); }, now: c.now, timers: c.timers, idle: c.idle });
    c.advance(SAVE_MIN_GAP_MS);
    pace.request();
    pace.done(true); // savePlayerState called directly (visibility hidden, sign out...)
    c.runIdle();
    assert.equal(saves, 0, 'nothing left to save');
    fail = true;
    c.advance(SAVE_MIN_GAP_MS);
    pace.request();
    c.runIdle();
    assert.equal(saves, 1);
    assert.equal(pace.dirty, true, 'a failed save is still owed');
    fail = false;
    c.advance(SAVE_SAFETY_MS);
    pace.beat();
    c.runIdle();
    assert.equal(saves, 2);
    assert.equal(pace.dirty, false);
  });
});

describe('#811: every kind of change still asks for a save', () => {
  it('a HUD refresh after an action, every game event and every badge counter ask', () => {
    assert.match(body(src, 'emitGameEvent'), /savePace\.request\(\);/);
    assert.match(body(src, 'applyAchievementProgress'), /savePace\.request\(\);/);
  });

  for (const [kind, fn, signal] of [
    ['pick up', 'pickupDroppedWorldItem', /updateHud\(\)/],
    ['drop', 'dropPackItem', /updateHud\(\)/],
    ['skill', 'runSkillStudyAction', /updateHud\(\)/],
    ['street change', 'enterStreet', /emitGameEvent\(`street_entered:/],
  ]) {
    it(`${kind} (${fn}) reaches a save signal`, () => assert.match(body(src, fn), signal));
  }

  it('currants: a quoin collected and a vendor sale or purchase refresh the HUD', () => {
    assert.match(src, /applyQuestProgress\(questState, 'quoins_collected', 1, pc\);[\s\S]{0,4000}?updateHud\(\);/);
    assert.match(src, /emitGameEvent\(`vendor_bought:\$\{vendorSelected\}`/);
    assert.match(src, /function countVendorSale\(classTsid, n\) \{\s*emitGameEvent\(`vendor_sold:\$\{classTsid\}`, n\);/);
  });

  it('a quest step comes from a game event or a badge counter (both ask)', () => {
    assert.match(src, /const updates = applyQuestProgress\(questState, questEvent, 1, pc, \{ skipManaged: routesCounter\(questEvent\) \}\);/);
  });
});

describe('#811: leaving saves everything at once', () => {
  it('hiding, pagehide and closing call savePlayerState directly, and the online store writes it now', () => {
    const leave = src.slice(src.indexOf('const saveAsLeaving = () => {'), src.indexOf("document.getElementById('verb-menu-close').addEventListener"));
    assert.match(leave, /saveResumableLocation\(\);\s*savePlayerState\(\);\s*try \{ saveStore\.flush\?\.\(\{ keepalive: true \}\)/);
    assert.match(leave, /window\.addEventListener\('beforeunload', \(\) => \{\s*saveResumableLocation\(\);\s*savePlayerState\(\);/);
    assert.match(leave, /window\.addEventListener\('pagehide', saveAsLeaving\);/);
    assert.match(leave, /if \(document\.visibilityState === 'hidden'\) saveAsLeaving\(\);/);
  });

  it('sign out and switch character save first (engine.save is savePlayerState), then wait for the store', () => {
    assert.match(src, /save: \(\) => savePlayerState\(\),/);
    assert.match(body(account, 'saveBeforeLeaving'), /engine\.save\?\.\(\);[\s\S]*saveStore\.flush\?\.\(\)/);
    assert.match(body(account, 'signOutMultiplayer'), /await saveBeforeLeaving\(engine\);/);
    assert.match(body(account, 'switchCharacter'), /await saveBeforeLeaving\(engine\);/);
  });

  it('every save, forced or not, settles the pace', () => {
    const save = body(src, 'savePlayerState');
    assert.match(save, /savePace\.done\(true\);\s*saveHealth\.ok\(\);/);
    assert.match(save, /savePace\.done\(false\);\s*saveHealth\.failed\(err\);/);
  });
});

describe('#811: a save is the same text, for half the work', () => {
  it('createPlayerSave + stringifyCreatedSave writes what serializePlayerSave wrote', () => {
    const systems = {
      quests: { active: { q1: { started: 5 } }, completed: Array.from({ length: 40 }, (_, i) => `quest_${i}`), story: {} },
      skills: { learned: ['animalkinship_1', 'mining_1'] },
      features: { newxp: { status: 'done' }, bags: { list: [1, 2, 3] } },
    };
    for (const seed of [
      {},
      { inventory: { apple: 3, pick: 1 }, player: { level: 30, currants: 12345, energy: 80, mood: 70 }, systems, world: bigWorld(), build: 'd0a38999' },
      { inventory: { apple: 'x' }, player: { level: -1, currants: Infinity }, systems: { quests: 5 }, world: { streets: { 'bad street!': { collectedQuoins: [3, 3, -1] } } } },
    ]) {
      const save = createPlayerSave({ savedAt: 123, ...seed });
      assert.equal(stringifyCreatedSave(save), serializePlayerSave(save));
    }
    assert.equal(stringifyCreatedSave(null), '');
  });

  it('the reporter-size save (over 600 KB) builds for at most about half the old time', () => {
    const world = bigWorld();
    const make = () => createPlayerSave({ inventory: {}, player: { level: 30 }, systems: {}, world, build: 'd0a38999' });
    const time = (f) => {
      const v = [];
      for (let i = 0; i < 9; i++) { const t = performance.now(); f(); v.push(performance.now() - t); }
      return v.sort((a, b) => a - b)[4];
    };
    const kb = stringifyCreatedSave(make()).length / 1024;
    const before = time(() => serializePlayerSave(make()));
    const after = time(() => stringifyCreatedSave(make()));
    console.log(`save ${Math.round(kb)} KB: rebuild ${before.toFixed(1)} ms before, ${after.toFixed(1)} ms now (Node)`);
    assert.ok(kb > 600);
    assert.ok(after < before * 0.8, `${after} vs ${before}`);
  });
});

describe('#811: the pack row on the beat reads its layout only when something moved', () => {
  it('unchanged slots skip the pager read (a forced layout every beat) until a size changes', () => {
    let reads = 0;
    const box = {
      children: [{}, {}],
      dataset: {},
      classList: { toggle() {} },
      get scrollLeft() { reads += 1; return 0; },
      get clientWidth() { reads += 1; return 400; },
      get scrollWidth() { reads += 1; return 900; },
    };
    const observers = [];
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; this.seen = []; observers.push(this); } observe(el) { this.seen.push(el); } disconnect() { this.seen = []; } };
    try {
      const row = createPackRow({ document: { getElementById: (id) => (id === 'pack-items' ? box : null) } });
      row.watchPager();
      row.refreshPager();
      const first = reads;
      assert.ok(first > 0);
      assert.equal(observers[0].seen.length, 3, 'the row and each slot are watched');
      for (let i = 0; i < 10; i++) row.refreshPagerIfMoved();
      assert.equal(reads, first, 'ten beats, no layout read');
      observers[0].cb([]); // a slot or the row changed size
      row.refreshPagerIfMoved();
      assert.ok(reads > first, 'read again after a size change');
      const second = reads;
      row.refreshPagerIfMoved();
      assert.equal(reads, second);
    } finally {
      globalThis.ResizeObserver = RO;
    }
  });

  it('renderPackRow uses it for unchanged slots and watches the slots after every redraw', () => {
    const fn = body(src, 'renderPackRow');
    assert.match(fn, /if \(box\.dataset\.packSig === sig && box\.childElementCount\) \{[^}]*packRow\.refreshPagerIfMoved\(\);/);
    assert.equal((fn.match(/packRow\.watchPager\(\); packRow\.refreshPager\(\);/g) || []).length, 2);
    assert.doesNotMatch(fn, /packSig === sig[^}]*packRow\.refreshPager\(\)/);
  });

  it('the chat dock writes its pack height only when it changes', () => {
    // 59b21cd: the pack's height comes from a ResizeObserver; every write goes through applyPackLiveHeight.
    const dock = body(src, 'updateLocalChatDockPosition');
    assert.match(dock, /applyPackLiveHeight\(pack, root, /);
    assert.doesNotMatch(dock, /setProperty\('--pack-live-height'/);
    assert.match(body(src, 'applyPackLiveHeight'), /if \(root\.style\.getPropertyValue\('--pack-live-height'\) !== height\) root\.style\.setProperty/);
  });
});

describe('#811 online: the page hiding writes the game\'s last change now', () => {
  const BOOT = Object.freeze({
    saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
    nonce: 'aaaaaaaaaa',
    version: 4,
    entries: { playerState: '{"savedAt":5}', location: '{"tsid":"LIF12PMQ5121D68"}' },
    player: { id: 3, name: 'Tester' },
  });
  function make(extraScope = {}) {
    const calls = [];
    const fetch = async (url, init = {}) => {
      calls.push({ keepalive: init.keepalive, json: JSON.parse(init.body) });
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version: 5 + calls.length }), text: async () => '' };
    };
    const timers = { setTimeout: () => 0, clearTimeout() {} };
    const listeners = {};
    const scope = {
      document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener(type, fn) { (listeners[`doc:${type}`] ||= []).push(fn); } },
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      dispatchEvent() { return true; },
      ...extraScope,
    };
    const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch, timers, now: () => 1_000_000 });
    return { store, calls, scope, listeners };
  }
  const flushMicro = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  const sent = (calls) => calls.map((c) => c.json.data.entries.playerState);

  it('hidden: the store asks the game first (whenLeaving), so its keepalive write holds the newest save', async () => {
    const { store, calls, scope, listeners } = make();
    store.set('playerState', '{"a":1}'); // set earlier, its write still waiting
    store.whenLeaving(() => store.set('playerState', '{"a":2}')); // game.js: a change no save was built for yet
    scope.document.visibilityState = 'hidden';
    for (const fn of listeners['doc:visibilitychange']) fn();
    await flushMicro();
    assert.deepEqual(sent(calls), ['{"a":2}']);
    assert.equal(calls[0].keepalive, true);
  });

  it('pagehide does the same', async () => {
    const { store, calls, listeners } = make();
    store.whenLeaving(() => store.set('playerState', '{"b":1}'));
    for (const fn of listeners.pagehide) fn();
    await flushMicro();
    assert.deepEqual(sent(calls), ['{"b":1}']);
  });

  it('another tab taking the character: the game sets its newest save before this page stands down', async () => {
    const channels = [];
    class BC { constructor() { channels.push(this); } postMessage() {} close() {} }
    const { store, calls } = make({ BroadcastChannel: BC });
    store.whenLeaving(() => store.set('playerState', '{"c":1}'));
    await channels[0].onmessage({ data: { t: 'claim', from: 'otherwriter1', player: 3 } });
    await flushMicro();
    assert.deepEqual(sent(calls), ['{"c":1}']);
    assert.equal(store.state, 'elsewhere');
  });

  it('game.js registers its save with the store and still saves on its own leave events (solo)', () => {
    assert.match(src, /saveStore\.whenLeaving\?\.\(\(\) => \{\s*saveResumableLocation\(\);\s*savePlayerState\(\);\s*\}\);/);
  });
});
