/**
 * Treehouses online, the visit (Austin 2026-12-06: "visitors get in as into a Quarter house": the treehouse
 * reuses the house's door, keys and permissions). js/neighbours-mp.js (TREE_<id>, MPH_<id>_TREE, the
 * treehouse's let-in proof), features/neighbours-mp-feature.js visitTreehouse (a house key walks in, else a
 * knock the owner answers from inside), homes-feature visitorHomeScene('treehouse'), js/home-storage.js
 * (its cabinets keyed past the apartment's: 200000000 + id, as the site and the realtime server do).
 *
 * Run: node --test tests/treehouse-visit-mp.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
const body = new FakeEl('body');
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null };

const nmp = await import('../public/js/neighbours-mp.js?v=957455b7');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=dee5e53f');
const { TREEHOUSE_BOX_UID_BASE, APARTMENT_BOX_UID_BASE, boxPlaceOf, boxSiteUid } = await import('../public/js/home-storage.js?v=e347572d');
const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=1ec55292');
const { TREEHOUSE } = await import('../public/js/treehouse.js?v=16600f17');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** A let-in proof as homes.go signs one (only its claims are read here). */
const proof = (claims) => `${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
const BLOCK = 'GTRDW1100BLOCK1';

describe('the rules (js/neighbours-mp.js, js/home-storage.js)', () => {
  it("a treehouse is a room of its own: TREE_<id> on the realtime server, MPH_<id>_TREE for a visitor", () => {
    assert.equal(nmp.homeStreetFor(7, 'treehouse'), 'TREE_7');
    assert.equal(nmp.visitSceneTsid(7, 'treehouse'), 'MPH_7_TREE');
    assert.deepEqual(nmp.readVisitScene('MPH_7_TREE'), { owner: 7, room: 'treehouse', floor: 0 });
    assert.deepEqual(nmp.readVisitScene('MPH_7_T2'), { owner: 7, room: 'tower', floor: 2 }, 'a Tower floor still reads as one');
    assert.equal(nmp.sharedHomeStreet({ me: 9, inHome: true, room: 'interior', treehouse: true }), 'TREE_9', 'in your own: shared with those you let in');
    assert.equal(nmp.sharedHomeStreet({ visit: { owner: 7, room: 'treehouse' }, me: 9 }), 'TREE_7');
    assert.equal(nmp.visitReloadPlan({ owner: 7, room: 'treehouse' }), null, 'a reload: back on its block');
  });

  it("the site's answer: insideTreehouse and where it stands, checked", () => {
    const v = nmp.normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true }, insideTreehouse: true, treehouse: { street: BLOCK, lot: 1125, style: 'gf02' } });
    assert.equal(v.insideTreehouse, true);
    assert.deepEqual(v.treehouse, { street: BLOCK, lot: 1125, style: 'gf02' });
    const bare = nmp.normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true }, treehouse: { street: 'x', lot: 1 } });
    assert.equal(bare.insideTreehouse, false);
    assert.equal(bare.treehouse, null);
    assert.equal(nmp.lostInside({ insideTreehouse: true }, { insideTreehouse: false }), true);
  });

  it("a let-in at the treehouse door is the treehouse's proof alone", () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    assert.equal(nmp.rememberInside(31, proof({ exp, at: 'treehouse' })), true);
    assert.ok(nmp.insideProof(31, Date.now(), nmp.INSIDE_TREEHOUSE));
    assert.equal(nmp.insideProof(31), '', 'not the house');
    assert.equal(nmp.insideProof(31, Date.now(), nmp.INSIDE_APARTMENT), '');
    assert.ok(nmp.insideProofUntil(31) > Date.now());
    nmp.forgetInside(31);
    assert.equal(nmp.insideProof(31, Date.now(), nmp.INSIDE_TREEHOUSE), '');
  });

  it('a treehouse cabinet is keyed 200000000 + its id, past the apartment, and read back', () => {
    assert.equal(TREEHOUSE_BOX_UID_BASE, 200000000);
    assert.ok(TREEHOUSE_BOX_UID_BASE > APARTMENT_BOX_UID_BASE);
    assert.equal(boxSiteUid(5, null, { treehouse: true }), 200000005);
    assert.deepEqual(boxPlaceOf(200000005), { tower: null, apartment: false, treehouse: true, id: 5 });
    assert.deepEqual(boxPlaceOf(100000005), { tower: null, apartment: true, treehouse: false, id: 5 });
    assert.deepEqual(boxPlaceOf(5), { tower: null, apartment: false, treehouse: false, id: 5 });
  });

  it("a visitor sees the owner's treehouse room as they keep it, its door out", () => {
    const engine = new Proxy({ PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), param: () => null, register: (t) => t }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
    const built = visitorHomeScene(engine, { owner: { id: 7, name: 'Ada' }, home: { owned: true }, homes: { treehouse: { placed: [{ id: 5, classTsid: 'bag_cabinet_crap_2_3', slot: 'floor', x: 300, y: 620, facingRight: true, z: 1, on: null }] } } }, 'treehouse');
    assert.equal(built.width, TREEHOUSE.width);
    assert.equal(built.spawnX, TREEHOUSE.arriveX);
    const spots = built.populate(engine);
    assert.ok(spots.exit, 'the door out');
    assert.deepEqual(spots.pieces.map((p) => p.item.classTsid), ['bag_cabinet_crap_2_3']);
    assert.equal(spots.roomX, TREEHOUSE.x0);
  });
});

describe('visiting online (features/neighbours-mp-feature.js)', () => {
  const sent = [];
  const listeners = new Map();
  const scenes = [];
  const prompts = [];
  const toasts = [];
  const storage = [];
  const entered = [];
  const registered = [];
  let adaLetIn = false;
  // Di (12) gave me her house's key; Ada (7) did not.
  const keys = { given: [], received: [{ id: 12, name: 'Di', at: '' }], hasHouse: true, hasApartment: false };
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
  };
  const take = (kind) => sent.splice(0).filter((m) => m.t === kind);
  const room = { treehouse: { placed: [{ id: 5, classTsid: 'bag_cabinet_crap_2_3', slot: 'floor', x: 300, y: 620, facingRight: true, z: 1, on: null }] } };
  const view = (owner, name, extra) => ({ owner: { id: owner, name }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, inside: false, pass: { token: 'pass.sig', expiresIn: 1800 }, ...extra });
  const before = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  const asked = [];
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.groddleBuddies = { list: { buddies: [] } };
  globalThis.fetch = async (url, init = {}) => {
    const full = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
    const path = full.split('?')[0];
    const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });
    if (path.startsWith('homes/')) asked.push(full);
    if (path === 'homes/12') return ok(view(12, 'Di', { key: true, inside: true, insideTreehouse: true, treehouse: { street: BLOCK, lot: 1145, style: 'gf03' }, homes: { decor: { placed: [] }, cult: { items: [] }, ...room } }));
    if (path === 'homes/7') return ok(adaLetIn ? view(7, 'Ada', { insideTreehouse: true, treehouse: { street: BLOCK, lot: 1115, style: 'gf04' }, homes: { ...room } }) : view(7, 'Ada'));
    if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
    return ok(keys);
  };
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: BLOCK,
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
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
    pushActivity() {},
    playSound() {},
    prompt: (p) => { prompts.push(p); return `uid${prompts.length}`; },
    removePrompt() {},
    enterScene: (s) => { scenes.push(s); engine.streetTsid = s.tsid; },
    enter: async (tsid, opts) => { entered.push([tsid, opts]); engine.streetTsid = tsid; return true; },
    register: (t) => { registered.push(t); return t; },
    unregister() {},
    redrawDroppedStacks() {},
    param: () => null,
    save() {},
    streetSlot: () => ({}),
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
  const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it("a key to their house says Go inside at the treehouse door and walks in; its cabinets open to it", async () => {
    neighboursMpFeature.onTick(16, 0, engine);
    await settle();
    assert.deepEqual(neighboursMpFeature.treehouseDoorVerbs({ id: 12, name: 'Di' }, engine).map((v) => [v.id, v.label]), [['treehouse_inside', 'Go inside']]);
    assert.deepEqual(neighboursMpFeature.treehouseDoorVerbs({ id: 7, name: 'Ada' }, engine).map((v) => [v.id, v.label]), [['treehouse_knock', 'Knock on the door']]);
    sent.splice(0);
    assert.equal(neighboursMpFeature.visitTreehouse({ owner: { id: 12, name: 'Di' }, lot: 1145 }, engine), true);
    await settle();
    assert.ok(asked.at(-1).startsWith('homes/12'), asked.join(' '));
    assert.match(asked.at(-1), /via=treehouse/);
    assert.equal(take('home_knock').length, 0, 'no knock with the key');
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_TREE');
    assert.equal(scenes.at(-1)?.label, "Di's treehouse");
    assert.equal(neighboursMpFeature.realtimeStreet(engine), 'TREE_12', "the realtime server's room for it");
    assert.deepEqual(neighboursMpFeature.treehouseVisitHere(engine), { street: BLOCK, lot: 1145, style: 'gf03' }, 'a fall off its back lands under her lot');
    const st = storage.at(-1);
    assert.equal(st?.room, 'treehouse');
    assert.equal(st?.key, true, "the house's key opens its cabinets");
    // The owner walked away from it (home_out at the treehouse): back onto the porch.
    client.msg({ t: 'home_out', owner: 12, at: 'treehouse', why: 'owner_left' });
    await settle();
    assert.equal(entered.at(-1)?.[0], BLOCK);
  });

  it('no key: a knock from the porch; let in, the treehouse only', async () => {
    engine.streetTsid = BLOCK;
    sent.splice(0);
    neighboursMpFeature.visitTreehouse({ owner: { id: 7, name: 'Ada' }, lot: 1115 }, engine);
    await settle();
    assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 7, lot: 1115 }]);
    assert.notEqual(scenes.at(-1)?.tsid, 'MPH_7_TREE', 'not in yet');
    adaLetIn = true;
    client.msg({ t: 'home_let_in', owner: { id: 7, name: 'Ada' }, inside: proof({ exp: Math.floor(Date.now() / 1000) + 600, at: 'treehouse' }) });
    assert.equal(prompts.at(-1).text, 'Ada has let you into their treehouse.');
    prompts.at(-1).onChoice('ok');
    await settle();
    assert.equal(scenes.at(-1)?.tsid, 'MPH_7_TREE');
    assert.match(asked.at(-1), /in=/, "asked with the treehouse's proof");
    assert.equal(storage.at(-1)?.key, false, 'let in: its cabinets stay shut');
    // A refused knock elsewhere: nothing left waiting.
    client.msg({ t: 'home_out', owner: 7, at: 'treehouse', why: 'owner_left' });
    await settle();
  });

  it("#1060: the yard's Back Gate takes a visitor back onto the porch they came from, as the door does", async () => {
    engine.streetTsid = BLOCK;
    engine.player.x = 900;
    entered.splice(0);
    registered.splice(0);
    assert.equal(neighboursMpFeature.visitTreehouse({ owner: { id: 12, name: 'Di' }, lot: 1145 }, engine), true);
    await settle();
    assert.equal(scenes.at(-1)?.tsid, 'MPH_12_TREE');
    const gate = registered.find((t) => t.classId === 'mp_home_treehouse_gate');
    assert.ok(gate, 'the Back Gate, a target of the visit');
    assert.ok(Math.abs(gate.sprite.x - (TREEHOUSE.yard.left + TREEHOUSE.yard.gate.dx)) < 2, "at the yard's far end");
    assert.equal(gate.label, 'Back Gate');
    const door = registered.find((t) => t.classId === 'mp_home_treehouse_door');
    assert.equal(gate.subtitle, door.subtitle, 'the same way back as the door');
    const verbs = neighboursMpFeature.verbsFor(gate, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label]), [['go_back', 'Leave']]);
    neighboursMpFeature.runVerb(gate, 'go_back', engine);
    await settle();
    assert.equal(entered.at(-1)?.[0], BLOCK, 'back on the block');
    assert.equal(entered.at(-1)?.[1]?.spawnX, 900, 'at the porch they came from');
  });
});
