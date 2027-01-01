/**
 * Someone else's model home, online (own-a-model-home, ours, 2026-12-26; plan K 11, 12, 21 to 25, 27, 28): each is a home of
 * its own by its number ("model:1", MODEL_<owner>_1, MPH_<owner>_MODEL1). features/neighbours-mp-feature.js at its door (its
 * own key, open, a knock let in or not, locked), inside (furniture, stairs, cabinets, the garden, a live change), and out
 * again when it is sold or the key is taken back, with nothing of any other home of theirs touched either way.
 *
 * And a fault in the homes players have today, in the family of #1899: at an owner's second apartment or treehouse a
 * visitor's watering was never written into the home as this page keeps it, and one done in their first could be.
 *
 * Run: node --test tests/model-home-visit-mp.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const kept = { PIXI: globalThis.PIXI, document: globalThis.document, fetch: globalThis.fetch, GRODDLE_MP_BOOT: globalThis.GRODDLE_MP_BOOT, groddleBuddies: globalThis.groddleBuddies };
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { neighboursMpFeature, gardenPlotsAt } = await import('../public/js/features/neighbours-mp-feature.js?v=22db3f20');
const { visitPlace } = await import('../public/js/features/yard-verbs-mp-feature.js?v=68e684a2');
const { refusedBackTarget } = await import('../public/js/features/realtime-feature.js?v=0db61003');
const { visitGardenPlots } = await import('../public/js/home-live.js?v=40923b85');
const { readVisitScene } = await import('../public/js/neighbours-mp.js?v=012e6b46');
const { platformsScreen } = await import('../public/js/street-model.js?v=df7f514c');
const { createGarden } = await import('../public/js/garden.js?v=61c570c5');
const { createBalconyState, createModelYardState } = await import('../public/js/home-cultivation.js?v=6ea850d8');

after(() => {
  for (const [k, v] of Object.entries(kept)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
});

const LARGE = 'GQRAM1100BLOCK1';
const MEDIUM = 'GQRAM2100BLOCK1';
const plain = (v) => JSON.parse(JSON.stringify(v));
const settle = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const proof = (at) => `${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600, at })).toString('base64url')}.sig`;
/** A garden with a dry crop to water at 1-1. */
const dry = () => {
  const g = createGarden({ cols: 2, rows: 2, now: Date.now() });
  Object.assign(g.plots['1-1'], { state: 'crop', seed: 'seed_spinach', ripeAt: Date.now() + 3600000, wet: false, wetUntil: 0 });
  return g;
};
const yard = (room) => createModelYardState({ items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 1560, placedAt: 0, wear: 0 }], nextId: 2, gardens: { 1: dry() } }, { layout: 'alakol-large', room });
const lamp = (id, x, classTsid = 'furniture_lamp_floor_1') => ({ id, classTsid, slot: 'floor', x, y: 912, facingRight: true, z: 1, on: null });
const modelRoom = (n, layout = 'alakol-large') => plain({ layout, placed: [lamp(5, 2600 + n * 10), { ...lamp(6, 3000), classTsid: 'bag_cabinet_crap_2_3' }], yard: yard(n), plots: {} });

/** What the site knows: who may in to which of Di's (12) homes. Her model:1 is a large, her model:2 a medium. */
let may;
let tended;
let asked;
let hidden = false;
const at = (place) => ({ 'model:1': { at: 'model:1', kind: 'model', room: 1, street: LARGE, lot: 1116, layout: 'alakol-large', showName: true }, 'model:2': { at: 'model:2', kind: 'model', room: 2, street: MEDIUM, lot: 2125, layout: 'alakol-medium', showName: true }, 'apartment:1': { at: 'apartment:1', kind: 'apartment', room: 1, street: 'GDOBRNDMU2V2Q34', lot: 240, showName: true }, 'treehouse:1': { at: 'treehouse:1', kind: 'treehouse', room: 1, street: 'GTRDW1100BLOCK1', lot: 1125, style: 'gf02', showName: true } })[place];
let saved;
const answer = () => {
  const rooms = [...may.in].filter((p) => at(p)).map(at);
  const homes = { decor: { placed: [] }, cult: { items: [] } };
  for (const r of rooms) (homes[`${r.kind}Rooms`] ||= {})[r.room] = saved[r.at];
  return plain({ owner: hidden ? { id: 12, name: null, hidden: true } : { id: 12, name: 'Di' }, home: { owned: true, style: 'meadow' }, homes, rooms, keys: [...may.keys], key: may.keys.has('house'), aptKey: false, inside: false, insideApartment: false, insideTreehouse: false, pass: { token: 'pass.sig', expiresIn: 1800 }, access: {}, ...(may.open ? { access: {} } : {}) });
};
globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
globalThis.groddleBuddies = { list: { buddies: [] } };
let keysAnswer = { homeKeys: { given: [], received: [] }, homes: [] };
globalThis.fetch = async (url, init = {}) => {
  const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => plain(out), text: async () => JSON.stringify(out) });
  const full = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
  const file = /assets\/((?:home-interiors|content|decos|streets)\/[^?]+)/.exec(full);
  if (file) {
    try {
      const text = readFileSync(join(import.meta.dirname, '../public/assets', file[1]), 'utf8');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(text), text: async () => text };
    } catch { return { ok: false, status: 404, headers: { get: () => null }, json: async () => null, text: async () => '' }; }
  }
  const path = full.split('?')[0];
  if (path === 'homes/12') { asked.push(full); return ok(answer()); }
  if (path === 'homes/12/tend') {
    const { acts } = JSON.parse(init.body);
    tended.push(...acts);
    return ok({ acts: acts.map(() => ({ ok: true, at: Date.now() })), tell: 'tell.sig' });
  }
  if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
  return ok(keysAnswer);
};

const sent = [];
const listeners = new Map();
const scenes = [];
const prompts = [];
const toasts = [];
const storage = [];
const entered = [];
let registered = [];
let spawned = [];
const client = {
  state: 'online',
  me: { id: 9, name: 'Bo' },
  on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
  msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
  send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
};
const engine = new Proxy({
  mode: 'multiplayer', started: true, streetTsid: LARGE, street: { label: 'Alakol Estates, 1100 block', hubName: 'Alakol' }, player: { x: 900, y: -100 },
  PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), inv: {}, pc: { energy: 500, mood: 50, imaginationUpgrades: [] }, toolState: null, learnedSkills: [],
  query: (hook, ...args) => {
    if (hook === 'realtimeClient') return client;
    if (hook === 'homeStorageVisit') storage.push(args[0]);
    return null;
  },
  homeContext: () => ({ inHome: false, room: 'street', owned: true, style: 'meadow' }),
  homeOwned: () => true,
  transientInstance: () => false,
  setData() {},
  toast: (t) => toasts.push(t),
  pushActivity() {}, playSound() {}, removePrompt() {}, unregister() {}, redrawDroppedStacks() {}, refreshGarden() {}, save() {}, achievement() {},
  prompt: (p) => { prompts.push(p); return `uid${prompts.length}`; },
  // The street renderer is game.js's: the file's own lines are what the scene reads of it.
  buildStreetScene: (file) => Object.assign(new Display(), { platformsScreen: platformsScreen(file), worldW: file.home.size[0], worldH: file.home.size[1], barriers: [], updateParallax() {} }),
  enterScene: (s) => { scenes.push(s); engine.streetTsid = s.tsid; },
  enter: async (tsid, opts) => { entered.push([tsid, opts]); engine.streetTsid = tsid; neighboursMpFeature.onStreetEnter(); return true; },
  register: (t) => { registered.push(t); return t; },
  spawnGarden: (opts) => {
    const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden: opts.garden || createGarden(opts) }, opts };
    spawned.push(e);
    return e;
  },
  param: () => null,
  streetSlot: () => ({}),
  streetExists: () => true,
}, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

const visit = () => globalThis.groddleNeighbours.visit;
const take = (kind) => sent.splice(0).filter((m) => m.t === kind);
const target = (classId) => registered.filter((t) => t.classId === classId);
let clock = Date.now() + 60000;
const tick = () => { clock += 1000; neighboursMpFeature.onTick(16, clock, engine); };
const door = (roomNo, lot, layout) => neighboursMpFeature.visitModelHome(12, 'Di', engine, { door: `${lot} Alakol Estates`, lot, roomNo, layout });
async function goIn(roomNo = 1) {
  engine.streetTsid = roomNo === 1 ? LARGE : MEDIUM;
  assert.equal(roomNo === 1 ? door(1, 1116, 'alakol-large') : door(2, 2125, 'alakol-medium'), true);
  await settle(40);
}
beforeEach(async () => {
  if (globalThis.groddleNeighbours?.visit) await globalThis.groddleNeighbours.goBack();
  neighboursMpFeature.onTick(16, clock, engine);
  client.msg({ t: 'home_answered', owner: 12, allow: false }); // no knock of the test before still waits
  await settle(5);
  may = { in: new Set(), keys: new Set() };
  saved = { 'model:1': modelRoom(1), 'model:2': modelRoom(2, 'alakol-medium'), 'apartment:1': plain({ placed: [], balcony: createBalconyState({ items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 200, placedAt: 0, wear: 0 }], nextId: 2, gardens: { 1: dry() } }) }) };
  saved['treehouse:1'] = plain({ placed: [] });
  hidden = false;
  tended = [];
  asked = [];
  registered = [];
  spawned = [];
  Object.assign(engine, { streetTsid: LARGE });
  for (const a of [sent, scenes, prompts, toasts, storage, entered]) a.length = 0;
});

describe('at the door of someone\'s model home', () => {
  it('a key to that very home says Go inside, and to no other of theirs', async () => {
    keysAnswer = { homeKeys: { given: [], received: [{ id: 12, name: 'Di', at: '', place: 'model:1', street: LARGE, lot: 1116 }] }, homes: [] };
    await globalThis.groddleNeighbours.loadKeys();
    const label = (n) => neighboursMpFeature.modelHomeDoorVerbs(12, 'Di', engine, n)?.map((v) => v.label);
    assert.deepEqual(label(1), ['Go inside']);
    assert.deepEqual(label(2), ['Knock on the door']);
    assert.equal(label(0), undefined, 'a home with no number has no door');
    // Nor does their house's key open one.
    keysAnswer = { homeKeys: { given: [], received: [{ id: 12, name: 'Di', at: '', place: 'house' }] }, homes: [] };
    await globalThis.groddleNeighbours.loadKeys();
    assert.deepEqual(label(1), ['Knock on the door']);
    keysAnswer = { homeKeys: { given: [], received: [] }, homes: [] };
    await globalThis.groddleNeighbours.loadKeys();
  });

  it('let in by the site (a key, or a door left open): in, as that home, its key its own', async () => {
    may.in.add('model:1');
    may.keys.add('model:1');
    await goIn(1);
    assert.match(asked.at(-1), /via=model:1/, 'the site knows which door');
    assert.equal(take('home_knock').length, 0);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_MODEL1');
    assert.equal(scenes.at(-1)?.label, '1116 Alakol Estates');
    assert.equal(neighboursMpFeature.realtimeStreet(engine), 'MODEL_12_1');
    assert.equal(visit().key, true);
    assert.equal(target('mp_home_model_stairs').length, 4, 'its stairs');
    assert.ok(target('mp_home_model_door')[0], 'its front door');
    assert.deepEqual([storage.at(-1).room, storage.at(-1).roomNo, storage.at(-1).place, storage.at(-1).key], ['model', 1, 'model:1', true]);
    assert.ok((storage.at(-1).spots.pieces || []).some((p) => p.item.classTsid === 'bag_cabinet_crap_2_3'), 'their furniture, their cabinet');
    assert.equal(neighboursMpFeature.homeVisitHere(engine).layout, 'alakol-large');
    assert.equal(visitPlace(readVisitScene(engine.streetTsid)), 'model:1', 'and its animals and trees');
  });

  it('what covers their roof beds is what a guest sees (I1366)', async () => {
    may.in.add('model:1');
    saved['model:1'].roofBeds = { roof_1: 'meadow', roof_2: 'lava' };
    const drawn = [];
    const { buildStreetScene } = engine;
    engine.buildStreetScene = (file) => { drawn.push(...file.layers.flatMap((l) => l.decos).filter((d) => /roof-beds/.test(d.src))); return buildStreetScene(file); };
    await goIn(1);
    engine.buildStreetScene = buildStreetScene;
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_MODEL1');
    assert.deepEqual([...new Set(drawn.map((d) => d.src))], ['assets/homes/roof-beds/meadow_roof_1@3x.webp'], 'theirs, and nothing the game has not');
  });

  it('an open door lets anyone in, but a cabinet and a garden need the key', async () => {
    may.in.add('model:1');
    await goIn(1);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_MODEL1');
    assert.equal(storage.at(-1).key, false);
    const bed = spawned.at(-1);
    const noop = neighboursMpFeature.verbOverride({ classId: 'garden_plot', state: { gardenEntity: bed, garden: bed.state.garden, plotKey: '1-1' } }, engine);
    assert.equal(noop[0].enabled, false);
  });

  it('their other one is another place: MODEL_12_2, with its own things', async () => {
    may.in.add('model:2');
    await goIn(2);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_MODEL2');
    assert.equal(neighboursMpFeature.realtimeStreet(engine), 'MODEL_12_2');
    assert.equal(neighboursMpFeature.homeVisitHere(engine).layout, 'alakol-medium');
    assert.equal(visit().view.homes.model.placed[0].x, 2620);
    assert.equal(visit().view.homes.modelRooms, undefined, 'nothing of the first is on this page');
  });

  it('no way in: a knock at that lot, let in to that home alone', async () => {
    await goIn(1);
    assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 12, lot: 1116 }]);
    assert.equal(scenes.length, 0);
    // An answer at another of her doors opens nothing here.
    client.msg({ t: 'home_let_in', owner: { id: 12, name: 'Di' }, at: 'model:2', inside: proof('model:2') });
    await settle();
    assert.equal(scenes.length, 0);
    may.in.add('model:1');
    client.msg({ t: 'home_let_in', owner: { id: 12, name: 'Di' }, at: 'model:1', inside: proof('model:1') });
    assert.equal(prompts.at(-1).text, 'Di has let you into their estate.');
    prompts.at(-1).onChoice('ok');
    await settle(40);
    assert.match(asked.at(-1), /in=/, "asked with that home's proof");
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_MODEL1');
    assert.equal(visit().key, false, 'let in is no key');
  });

  it('opened as you knock, but locked before you are through: you stay outside', async () => {
    await goIn(1);
    client.msg({ t: 'home_open', owner: 12, at: 'model:1', why: 'open' });
    await settle(40);
    assert.equal(scenes.length, 0);
    assert.equal(toasts.at(-1), 'That estate is locked.');
  });

  // One let in who left; their proof is good for ten minutes (homes.go homeInLife), the let-in may not be.
  const KINDS = [
    { kind: 'model', at: LARGE, lot: 1116, scene: 'MPH_12_MODEL1', go: () => door(1, 1116, 'alakol-large') },
    { kind: 'apartment', at: 'GDOBRNDMU2V2Q34', lot: 240, scene: 'MPH_12_APT1', go: () => neighboursMpFeature.visitApartment(12, 'Di', engine, { door: '240 Gregarious Towers', lot: 240, roomNo: 1 }) },
    { kind: 'treehouse', at: 'GTRDW1100BLOCK1', lot: 1125, scene: 'MPH_12_TREE1', go: () => neighboursMpFeature.visitTreehouse({ owner: { id: 12, name: 'Di' }, lot: 1125, roomNo: 1 }, engine) },
  ];
  const errors = (m) => { for (const fn of listeners.get('error')) fn(m); };
  for (const { kind, at: street, lot, scene, go } of KINDS) {
    const place = `${kind}:1`;
    it(`${kind}: an old let-in shows nothing of a home shut since; its door is knocked at`, async () => {
      engine.streetTsid = street;
      client.msg({ t: 'home_pass_ok', owner: 12, insideRooms: { [place]: proof(place) } });
      may.in.add(place); // the site goes by the proof
      sent.length = 0;
      go();
      await settle(30);
      assert.equal(sent.filter((m) => m.t === 'home_pass').length, 1, 'the realtime server is asked');
      assert.equal(scenes.length, 0, 'and nothing is drawn before it answers');
      client.msg({ t: 'home_pass_ok', owner: 12 });
      await settle(30);
      assert.equal(scenes.length, 0);
      assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 12, lot }]);
    });

    it(`${kind}: a let-in that stands walks in, a key without asking`, async () => {
      engine.streetTsid = street;
      client.msg({ t: 'home_pass_ok', owner: 12, insideRooms: { [place]: proof(place) } });
      may.in.add(place);
      go();
      await settle(30);
      client.msg({ t: 'home_pass_ok', owner: 12, insideRooms: { [place]: proof(place) } });
      await settle(50);
      assert.equal(scenes.at(-1)?.tsid, scene);
      assert.equal(take('home_knock').length, 0);
      // Shut as I come in: back outside, and knocked at as for anybody.
      may.in.clear();
      errors({ code: 'home_locked' });
      await settle(60);
      assert.deepEqual([globalThis.groddleNeighbours.visit, entered.at(-1)[0]], [null, street]);
      assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 12, lot }]);
      client.msg({ t: 'home_answered', owner: 12, allow: false });
      // An open door has no let-in to blame: locked, said once.
      may.in.add(place);
      go();
      await settle(50);
      errors({ code: 'home_locked' });
      await settle(60);
      assert.match(toasts.at(-1), new RegExp(`^That ${kind === 'model' ? 'estate' : kind} is locked`));
      assert.equal(take('home_knock').length, 0);
    });
  }

  it('refused, or nobody answers: said once, and the next knock goes out', async () => {
    await goIn(1);
    assert.equal(take('home_knock').length, 1);
    client.msg({ t: 'home_refused', owner: 12, why: 'locked', text: 'Di has locked their estate.' });
    assert.equal(toasts.at(-1), 'Di has locked their estate.');
    await goIn(1);
    assert.equal(take('home_knock').length, 1);
    client.msg({ t: 'home_answered', owner: 12, allow: false });
    await goIn(1);
    assert.equal(take('home_knock').length, 1);
  });

  it('an owner who hides their name there is never named by a visit', async () => {
    hidden = true;
    await goIn(1);
    client.msg({ t: 'home_refused', owner: 12, why: 'offline', text: 'Di is currently offline' });
    assert.doesNotMatch(toasts.at(-1), /Di/);
    may.in.add('model:1');
    await goIn(1);
    assert.equal(visit().name, 'Someone');
    assert.doesNotMatch(toasts.join(' '), /\bDi\b/);
  });
});

describe('inside, and out again', () => {
  it('sold with a guest inside: out to its street, that home off the page', async () => {
    may.in.add('model:1');
    await goIn(1);
    client.msg({ t: 'home_out', owner: 12, at: 'model:1', why: 'gone' });
    await settle();
    assert.equal(toasts.at(-1), 'Di gave up their estate, so you are outside again.');
    assert.deepEqual([entered.at(-1)[0], visit()], [LARGE, null]);
  });

  it('the key taken back, or the door locked: out the same way', async () => {
    for (const [why, said] of [['revoked', "Your key to Di's estate was taken back, so you are outside again."], ['locked', 'Di locked their estate, so you are outside again.']]) {
      may = { in: new Set(['model:1']), keys: new Set(['model:1']) };
      await goIn(1);
      assert.equal(visit().room, 'model');
      client.msg({ t: 'home_out', owner: 12, at: 'model:1', why });
      await settle();
      assert.equal(toasts.at(-1), said);
      assert.equal(visit(), null);
    }
  });

  it('put out of another of their homes: nothing changes in this one', async () => {
    may = { in: new Set(['model:1']), keys: new Set(['model:1']) };
    await goIn(1);
    const view = plain(visit().view);
    for (const place of ['model:2', 'house', 'apartment', 'apartment:1', 'treehouse']) client.msg({ t: 'home_out', owner: 12, at: place, why: 'revoked' });
    await settle();
    assert.equal(visit().room, 'model');
    assert.equal(visit().key, true, 'its own key is still yours');
    assert.deepEqual(plain(visit().view), view);
    assert.equal(entered.length, 0);
    // A key given or taken back to another home of theirs neither.
    client.msg({ t: 'home_key', from: { id: 12, name: 'Di' }, at: 'model', place: 'model:2', on: false });
    assert.equal(visit().key, true);
    client.msg({ t: 'home_key', from: { id: 12, name: 'Di' }, at: 'model', place: 'model:1', on: false });
    assert.equal(visit().key, false);
  });

  it('its owner moves a lamp: the room is built again where you stand, on the floor you are on', async () => {
    may.in.add('model:1');
    await goIn(1);
    Object.assign(engine.player, { x: 3600, y: 407 });
    saved['model:1'].placed[0].x = 2900;
    client.msg({ t: 'home_refresh', owner: 12, what: 'home' });
    await settle(60);
    assert.equal(scenes.length, 2);
    assert.equal(scenes.at(-1).spawn.x, 3600);
    assert.ok(Math.abs(scenes.at(-1).spawn.y - 407) < 30, `upstairs still, not ${scenes.at(-1).spawn.y}`);
    // The stairs take you up and down without leaving.
    const up = target('mp_home_model_stairs').at(-1);
    assert.deepEqual(neighboursMpFeature.verbsFor(up).map((v) => v.id), ['model_stairs']);
    const before = scenes.length;
    assert.equal(neighboursMpFeature.runVerb(up, 'model_stairs'), true);
    assert.equal(scenes.length, before);
    // The front door does.
    const out = target('mp_home_model_door').at(-1);
    neighboursMpFeature.runVerb(out, 'go_back');
    await settle();
    assert.equal(entered.at(-1)[0], LARGE);
  });

  it('a friend with its key waters its garden: that home\'s yard and no other, kept as this page draws it', async () => {
    may = { in: new Set(['model:1']), keys: new Set(['model:1']) };
    await goIn(1);
    const bed = spawned.find((e) => e.sprite.x === 1560);
    assert.ok(bed, 'the garden in its spot');
    bed.state.garden.plots['1-1'].wet = true;
    bed.state.garden.plots['1-1'].wetUntil = Date.now() + 60000;
    tick();
    await settle(600);
    assert.deepEqual(tended.map((a) => [a.yard, a.garden, a.plot, a.act]), [['model:1', '1', '1-1', 'water']]);
    assert.equal(gardenPlotsAt(visit().view, 'model:1', '1')['1-1'].wet, true);
    assert.equal(gardenPlotsAt(visit().view, 'model:2', '1'), null);
  });
});

describe('a further apartment or treehouse of theirs (the same family as #1899)', () => {
  it("a visitor's watering is kept in the home as this page has it, and one in the first is not put there", async () => {
    const { normalizeHomeView } = await import('../public/js/neighbours-mp.js?v=012e6b46');
    const { createTreeYardState } = await import('../public/js/home-cultivation.js?v=6ea850d8');
    const garden = (n) => ({ 1: { plots: { '1-1': { state: 'crop', seed: `s${n}` } } } });
    const raw = {
      owner: { id: 12, name: 'Di' }, home: { owned: true },
      homes: { apartment: { balcony: { gardens: garden(0) } }, treehouse: { yard: { gardens: garden(0) } }, apartmentRooms: { 1: { balcony: { gardens: garden(1) }, bogCellar: { gardens: garden(2) } } }, treehouseRooms: { 1: { yard: { gardens: garden(1) } } } },
      insideApartment: true, insideTreehouse: true,
      rooms: [{ at: 'apartment:1', kind: 'apartment', room: 1, street: 'GDOBRNDMU2V2Q34', lot: 240 }, { at: 'treehouse:1', kind: 'treehouse', room: 1, street: 'GTRDW1100BLOCK1', lot: 1125 }],
    };
    assert.ok(createTreeYardState);
    const second = normalizeHomeView(raw, 'apartment:1');
    assert.equal(visitGardenPlots(second, 'balcony:1', '1'), null, 'read by the number alone there is nothing: the fault');
    assert.equal(gardenPlotsAt(second, 'balcony:1', '1')['1-1'].seed, 's1');
    assert.equal(gardenPlotsAt(second, 'bog_cellar:1', '1')['1-1'].seed, 's2');
    assert.equal(gardenPlotsAt(second, 'balcony', '1'), null, "the first apartment's garden is not this one's");
    const tree = normalizeHomeView(raw, 'treehouse:1');
    assert.equal(gardenPlotsAt(tree, 'tree:1', '1')['1-1'].seed, 's1');
    assert.equal(gardenPlotsAt(tree, 'tree', '1'), null);
    // The first of each, and the house's, as before.
    const first = normalizeHomeView(raw, 'apartment');
    assert.equal(gardenPlotsAt(first, 'balcony', '1')['1-1'].seed, 's0');
    assert.equal(gardenPlotsAt(normalizeHomeView(raw), 'balcony', '1')['1-1'].seed, 's0');
  });

  it('in the game: watered in the second apartment, the kept view says so', async () => {
    may = { in: new Set(['apartment:1']), keys: new Set(['apartment:1']) };
    engine.streetTsid = 'GDOBRNDMU2V2Q34';
    assert.equal(neighboursMpFeature.visitApartment(12, 'Di', engine, { door: '240 Gregarious Towers', lot: 240, roomNo: 1 }), true);
    await settle(40);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_APT1');
    const bed = [...visit().beds.entries()][0];
    assert.equal(bed[1].yard, 'balcony:1');
    const plot = () => visit().view.homes.apartment.balcony.gardens[bed[1].id].plots['1-1'];
    assert.equal(plot().wet === true, false);
    client.msg({ t: 'home_tended', owner: 12, from: { id: 30, name: 'Cy' }, acts: [{ id: 'tend-1', yard: 'balcony:1', garden: bed[1].id, plot: '1-1', act: 'water', at: Date.now() }] });
    assert.equal(plot().wet, true, "another guest's watering too");
  });
});

describe('where a refused street puts you back (features/realtime-feature.js)', () => {
  it('your own model home by its number, never your house or another', () => {
    const was = (street) => refusedBackTarget({ streetExists: (t) => /^(RH_HOME_|G)/.test(t) }, { wanted: 'GX', street, me: { id: 9 } });
    assert.equal(was('MODEL_9_2').tsid, 'RH_HOME_MODEL_2');
    assert.notEqual(was('MODEL_12_2').tsid, 'RH_HOME_MODEL_2');
    assert.equal(was('APT_9_1').tsid, 'RH_HOME_APT');
    assert.equal(was('TREE_9').tsid, 'RH_HOME_TREE');
    assert.notEqual(was('MODEL_9').tsid, 'RH_HOME_MODEL', 'a bare one is no home');
  });
});
