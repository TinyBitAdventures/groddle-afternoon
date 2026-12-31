/**
 * W316 (Austin 2026-12-30; inventions crab-gift-once-a-day): a Crab's big gift (1000 iMG, 2,000 currants, full
 * mood and energy) is paid at most once a game day for each Crab. The page keeps the day by the server's clock,
 * and online asks the server, whose count another device or an older save cannot lose.
 * Run: node --test tests/crab-gift-w316.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { CRAB_GIFT, CRAB_COPY, crabCanPlayTune, crabHearBlock, giftToday, hadGiftToday, normalizeCrabMemory, withoutGift } from '../public/js/crabs.js?v=b830ce0f';
import { getGameDayKey } from '../public/js/game-day.js?v=fbd5cf0d';
import { resetServerClock, syncServerClock } from '../public/js/server-clock.js?v=ba574e50';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=8f413b43';
import { crabsFeature } from '../public/js/features/crabs-feature.js?v=4e94cfe2';
import { setWildlifeCatalog } from '../public/js/wildlife.js?v=fc8b14d5';
import { MUSICBLOCK_CATALOG } from '../public/js/musicblocks.js?v=738a59f1';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';

const STREET = 'GLI2V0UN7RD1T2J'; // Hechey Track, an archived crab street
const settle = () => new Promise((r) => setTimeout(r, 30));

class Obj {
  constructor(textures) {
    this.textures = textures;
    this.children = [];
    this.scale = { x: 1, y: 1, set(a, b) { this.x = a; this.y = b ?? a; } };
    this.anchor = { set() {} };
    this.x = 0;
    this.y = 0;
    this.destroyed = false;
  }
  play() {}
  gotoAndStop() {}
  gotoAndPlay() {}
  addChild(c) { this.children.push(c); }
  on() {}
  emit() {}
}
class Texture { constructor(o) { Object.assign(this, o); } }
Texture.EMPTY = {};
const PIXI = { Container: Obj, AnimatedSprite: Obj, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }, ImageSource: class { on() {} emit() {} }, Texture };

let prevPixi;
beforeEach(() => {
  prevPixi = globalThis.PIXI;
  globalThis.PIXI = PIXI;
  setWildlifeCatalog({ streets: {}, wildlife: { [STREET]: { npc_kitty_chicken: 1 } } });
});
afterEach(() => {
  globalThis.PIXI = prevPixi;
  setWildlifeCatalog(null);
  for (const f of [crabsFeature]) f.onStreetClear({ setData() {} });
});

/** A street with one Heli Kitty, its Crab and one Fire Dragon, each spawned by its own feature. */
async function rig({ mode = 'multiplayer', withClient = true, params = {} } = {}) {
  const sent = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: STREET,
    street: STREET,
    reconnecting: false,
    me: { id: 7 },
    probe() { return true; },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      if (this.state !== 'online') return false;
      sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const slots = {};
  const features = [streetObjectsFeature, crabsFeature];
  const engine = {
    PIXI,
    mode,
    started: true,
    streetTsid: STREET,
    worldW: 3000,
    groundY: 800,
    platforms: [{ x1: 0, y1: 800, x2: 3000, y2: 800, pc_perm: -1, item_perm: -1 }],
    population: { featureCounts: { npc_fire_dragon: 1 } },
    pc: { energy: 200, energyMax: 400, mood: 50, moodMax: 400, xp: 0, imaginationUpgrades: [] },
    inv: createInventory({}),
    learnedSkills: [],
    interactables: [],
    player: { x: 1500, y: 800, vx: 0, vy: 0 },
    entityLayer: new Obj(),
    data: {},
    toasts: [],
    activity: [],
    setData(k, v) { this.data[k] = String(v); },
    toast(line) { this.toasts.push(line); },
    pushActivity(a) { this.activity.push(a); },
    param(k) { return params[k] || ''; },
    placement(key) {
      if (key === 'kitty') return [{ x: 500, y: 800 }];
      return [{ x: key === 'crab' || /crab/i.test(key) ? 1500 : 2500, y: 800 }];
    },
    streetSlot(id) { return (slots[id] ||= {}); },
    register(t) { this.interactables.push(t); return t; },
    says: [],
    say(_t, line) { this.says.push(line); },
    playSound() {},
    floatText() {},
    updateHud() {},
    refreshPack() {},
    save() {},
    grantAchievement() {},
    featsIncrement() {},
    busy() { return false; },
    acting() { return false; },
    transientInstance() { return false; },
    hasBuff() { return false; },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return withClient ? client : null;
      for (const f of features) {
        if (typeof f[hook] !== 'function') continue;
        const out = f[hook](...args);
        if (out != null) return out;
      }
      return null;
    },
  };
  streetObjectsFeature._reset();
  for (const f of [crabsFeature]) {
    f.init(engine);
    f.onStreetEnter({ tsid: STREET }, engine);
  }
  await settle();
  const crab = engine.interactables.find((t) => t.classId === 'npc_crab');
  assert.ok(crab);
  streetObjectsFeature.onTick(16, 0, engine);
  return { engine, client, sent, crab };
}

const IDS = Object.keys(MUSICBLOCK_CATALOG).slice(0, 24);
const realNow = Date.now;
let skew = 0;
beforeEach(() => { skew = 0; Date.now = () => realNow() + skew; });
afterEach(() => { Date.now = realNow; resetServerClock(); });

/** 24 tunes heard, oldest first: the first is its favorite. */
const knows24 = (at = Date.now()) => Object.fromEntries(IDS.map((id, i) => [id, at - (30 - i) * 60_000]));

/** The Crab knows 24 tunes and the player picks its favorite; its answer is `code` ('' yes, null none). */
async function favorite({ code = '', memory = {}, params = {}, leave = false, before, ...opts } = {}) {
  crabsFeature.onStreetClear({ setData() {} });
  const r = await rig({ ...opts, params: { crabautoplay: 'play:oldest', crabwait: '400', ...params } });
  Object.assign(crabsFeature._state().crabs[0].memory, { blocksPlayed: knows24(), ...memory });
  for (const id of IDS) r.engine.inv[id] = 1;
  if (opts.withClient !== false) {
    r.client.emit('roster', { street: STREET, players: [] });
    r.client.emit('msg:objs', { t: 'objs', street: STREET, snap: true, creatures: true, animals: ['crab:0'], spots: { 'crab:0': [1500, 800] }, now: Date.now(), objs: [] });
    streetObjectsFeature.onTick(16, 0, r.engine);
  }
  before?.();
  r.engine.player.x = crabsFeature._state().crabs[0].x;
  crabsFeature.onTick(16, 0, r.engine);
  assert.equal(crabsFeature._state().talk, 'offer');
  await new Promise((done) => setTimeout(done, 1600));
  assert.equal(crabsFeature._state().pending[0]?.kind, 'listen');
  const asked = r.sent.filter((m) => m.t === 'obj_act' && m.verb === 'gift');
  if (code !== null) for (const m of asked) r.client.emit(code ? 'msg:obj_no' : 'msg:obj_ok', { t: code ? 'obj_no' : 'obj_ok', req: m.req, id: m.id, verb: m.verb, code, message: 'no', now: Date.now(), obj: { id: m.id } });
  if (leave) crabsFeature.onStreetClear(r.engine);
  const wait = (ms) => { skew += ms; crabsFeature.onTick(16, 0, r.engine); };
  wait(4100);
  wait(3100);
  return { ...r, asked, wait, paid: () => r.engine.pc.currants || 0 };
}

describe('W316: the rule', () => {
  it('a gift is counted by the game day, kept in the save, and an older save has none', () => {
    const m = normalizeCrabMemory({});
    assert.equal(hadGiftToday(m, 'd1'), false);
    giftToday(m, 'd1');
    const again = normalizeCrabMemory(JSON.parse(JSON.stringify(m)));
    assert.equal(hadGiftToday(again, 'd1'), true);
    assert.equal(hadGiftToday(again, 'd2'), false);
    assert.deepEqual(crabCanPlayTune(again, { inv: { [IDS[0]]: 1 }, dayKey: 'd1' }), { ok: false, reason: CRAB_GIFT.menu });
  });
  it('only the big gift is left out, and the crab still says something short and plain', () => {
    const heard = crabHearBlock(normalizeCrabMemory({ blocksPlayed: knows24() }), IDS[0], Date.now());
    assert.equal(heard.outcome, 'happy');
    const none = withoutGift(heard);
    assert.deepEqual(none.rewards, {});
    assert.equal(none.reply, CRAB_GIFT.given);
    const liked = { outcome: 'liked', rewards: { xp: 10 } };
    assert.equal(withoutGift(liked), liked);
    for (const line of Object.values(CRAB_GIFT)) assert.doesNotMatch(line, /[\u2013\u2014]|glitch/i);
  });
});

describe('W316: online', () => {
  it('the server says yes: paid once, and the page counts it', async () => {
    const r = await favorite();
    assert.deepEqual(r.asked.map((m) => m.id), ['crab:0']);
    assert.equal(r.paid(), 2000);
    assert.equal(r.engine.says.at(-1), CRAB_COPY.happy);
    assert.equal(hadGiftToday(crabsFeature._state().crabs[0].memory, getGameDayKey()), true);
  });
  it('the server had it today (another device, an older save): it listens, says so, pays nothing', async () => {
    const r = await favorite({ code: 'daily_limit' });
    assert.equal(r.paid(), 0);
    assert.equal(r.engine.pc.xp, 0);
    assert.equal(r.engine.pc.mood, 50);
    assert.equal(r.engine.says.at(-1), CRAB_GIFT.given);
    assert.deepEqual(r.engine.toasts, []);
  });
  it('the refusal holds for a player who walks off while the tune plays', async () => {
    const r = await favorite({ code: 'daily_limit', leave: true });
    assert.equal(r.paid(), 0);
  });
  it('a server from before this rule (unknown), or one that never answers: the page\'s own count', async () => {
    assert.equal((await favorite({ code: 'unknown' })).paid(), 2000);
    const r = await favorite({ code: null });
    assert.equal(r.paid(), 0, 'it waits for the answer first');
    r.wait(6100);
    assert.equal(r.paid(), 2000);
    r.wait(6100);
    assert.equal(r.paid(), 2000, 'once');
  });
  it('a computer clock put forward is no new game day', async () => {
    syncServerClock(realNow());
    const day = getGameDayKey();
    const r = await favorite({ memory: { gift: { day, n: 1 } }, before: () => { skew += 26 * 3600_000; } });
    assert.equal(r.asked.length, 0);
    assert.equal(r.paid(), 0);
    assert.equal(r.engine.says.at(-1), CRAB_GIFT.given);
  });
});

describe('W316: solo', () => {
  const solo = { mode: 'solo', withClient: false };
  it('paid once, and not again on a day it was paid', async () => {
    assert.equal((await favorite(solo)).paid(), 2000);
    const r = await favorite({ ...solo, memory: { gift: { day: getGameDayKey(), n: 1 } } });
    assert.equal(r.paid(), 0);
    assert.equal(r.engine.says.at(-1), CRAB_GIFT.given);
  });
});
