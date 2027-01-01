/**
 * The apartment behind an apartment door (Austin 2026-11-30: "I claimed an apartment however when I
 * go into it, it takes me to my street? I don't think this is the proper flow or how it worked in
 * Glitch."). In Glitch a tower apartment was a place of its own, Apt Suite (template
 * LCR13BOJ0PK1E46), entered from its hall: the owner walked in, a visitor needed a key or a knock
 * the owner answered (inc_houses.js 434-489, the house's rules). js/apartment.js, homes-feature
 * apartmentScene and visitorHomeScene 'apartment', quarter-feature's door, neighbours-mp-feature's
 * visitApartment; research/apartments-2026-11-30.md.
 *
 * Run: node --test tests/apartment-interior.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { APARTMENT, APARTMENT_ROOM_TEXT, APARTMENT_TSID, apartmentFloorLines, normalizeApartmentAt, skyBands } = await import('../public/js/apartment.js?v=07f8cccc');
const { QUARTER_TEXT, quarterTextFor } = await import('../public/js/quarter.js?v=4de23e97');
const { quarterFeature, _quarterAnswered, _quarterState, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=ca90c9bd');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=d8f76b49');
const { homeStreetFor, readVisitScene, sharedHomeStreet, visitReloadPlan, visitSceneTsid } = await import('../public/js/neighbours-mp.js?v=72fc7790');
const { isHomePlaceTsid } = await import('../public/js/homes.js?v=c1c5a3b9');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=9f5c806c');
const { PHONE_HOME_MIN_VIEW_W, phoneStage, sceneViewCap, sceneViewWidthCap } = await import('../public/js/location-view.js?v=7a9d78de');
const mbMod = import('../public/js/features/moving-box-feature.js?v=c9946a76');
const { movingBoxFeature: mbFeature } = await mbMod;

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** An apartment floor as quarter-feature sees it (tests/apartments.test.js's fake, with its home travel logged). */
function hallEngine(tsid, { mode = 'solo', me = -1, query = null } = {}) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new Display();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], home: [], queries: [], data: {} };
  return {
    log,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    decoViews,
    street: s,
    streetTsid: tsid,
    pc: { name: 'Ur', currants: 100000 }, // enough for an apartment (2026-11-30: apartments cost currants)
    me,
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: (a, o) => { log.home.push([a, o]); return Promise.resolve({ ok: true }); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => { log.queries.push([hook, ...args]); return query ? query(hook, ...args) : null; },
  };
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

/** The home scene's engine (homes-feature's own drawing, on the fake Pixi). */
function homeEngine() {
  const registered = [];
  const travels = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: 0, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: (a, o) => { travels.push([a, o]); return Promise.resolve({ ok: true }); },
    registered,
    travels,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

beforeEach(() => _resetQuarter());

describe('your apartment door opens your apartment, not your home street (solo)', () => {
  it('claimed, the door says Enter your apartment, and the feed says it leads there', () => {
    const engine = hallEngine(GT2);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_claim', engine);
    assert.equal(engine.log.toasts.at(-1), '240 Gregarious Towers is yours! You paid 1,500 currants. Its door leads to your apartment.');
    assert.equal(quarterTextFor(GT2).claimed('240 Gregarious Towers'), '240 Gregarious Towers is yours! Its door leads to your apartment.');
    const verbs = quarterFeature.verbsFor(doorOf(engine, 240), engine);
    // Austin 2026-11-30: Enter your apartment (the default) and Sell (paid; Give up when free), and (#854) the name plaque's Hide; going home stays on Home.
    assert.deepEqual(verbs.map((v) => v.label), ['Enter your apartment', 'Hide my name on the door', 'Sell this apartment']);
    assert.equal(verbs[0].primary, true);
    assert.ok(!verbs.some((v) => v.id === 'quarter_visit' || v.label === QUARTER_TEXT.homeVerb), 'no home-street trip on an apartment door');
  });

  it('entering lands in the apartment interior (RH_HOME_APT, Apt Suite), the hall its way back', async () => {
    const engine = hallEngine(GT2);
    quarterFeature.restore({ street: GT2, lot: 240 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    // One held from before prices (paid nothing): Give up, not Sell.
    assert.deepEqual(quarterFeature.verbsFor(doorOf(engine, 240), engine).map((v) => v.label), ['Enter your apartment', 'Hide my name on the door', 'Give up this apartment']);
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_apt_enter', engine);
    await new Promise((r) => setTimeout(r, 0));
    // The trip home goes straight inside (teleportHome remembers the hall as the way back), never 'teleport' (the street).
    assert.deepEqual(engine.log.home, [['teleport-inside', { door: '240 Gregarious Towers', throughDoor: true }]]);
    assert.deepEqual(homesFeature._state().aptAt, { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' });
    assert.equal(homesFeature.homeRoomLabel('interior'), '240 Gregarious Towers');

    const eng = homeEngine();
    const scene = homesFeature.homeScene('interior', eng);
    assert.equal(scene.tsid, APARTMENT_TSID);
    assert.equal(scene.apartment, true);
    assert.equal(scene.label, '240 Gregarious Towers');
    assert.equal(scene.width, APARTMENT.width);
    assert.equal(scene.background.apartment, true);
    assert.ok(scene.background.children.some((c) => c.label === 'apartment-room'), "Tiny Speck's apartment_room backdrop");
    assert.equal(scene.spawnFor({}), APARTMENT.arriveX, 'in by its door');
    scene.spawnTargets();
    scene.enter();
    const door = eng.registered.find((t) => t.classId === 'apartment_door');
    assert.ok(door, 'a door back to the hall');
    assert.equal(door.subtitle, 'Back to Gregarious Towers, floor 2');
    assert.deepEqual(homesFeature.verbsFor(door, eng).map((v) => v.label), [APARTMENT_ROOM_TEXT.leaveVerb]);
    homesFeature.runVerb(door, 'apartment_leave', eng);
    assert.deepEqual(eng.travels.at(-1), ['return', undefined], "Leave: the home's way back, the hall");
    // Furniture as in a house room: no back yard, no Cultivate, no Expand; the room keeps its size.
    assert.equal(homesFeature._state().scene.apartment, true);
    assert.equal(homesFeature._state().decor, homesFeature._state().aptDecor);
    assert.equal(homesFeature._state().decor.wallSegments, APARTMENT.wallSegments);
    assert.equal(homesFeature._state().decor.storage, homesFeature._state().houseDecor.storage, "the house's furniture storage");
    // The save keeps it, and where you are in it, for a reload inside.
    const saved = homesFeature.save();
    assert.ok(saved.apartment && !('storage' in saved.apartment));
    assert.deepEqual(saved.apartmentAt, { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' });

    // The home street (Home, the house's door) ends it: the house's own door brings the house, not the apartment.
    homesFeature.homeScene('street', homeEngine());
    assert.equal(homesFeature._state().aptAt, null);
    assert.equal(homesFeature.homeRoomLabel('interior'), null);
    assert.notEqual(homesFeature.homeScene('interior', homeEngine()).tsid, APARTMENT_TSID);
  });

  it('a reload inside comes back inside; leaving for the hall ends it', () => {
    const at = { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
    homesFeature.restore({ apartmentAt: at, apartment: { placed: [] } }, homeEngine());
    // The boot loads a world street under the stay at home first: that is no leaving.
    homesFeature.onStreetEnter({ tsid: 'GA5101HF7F429V5' }, { ...homeEngine(), homeContext: () => ({ inHome: false }), setData() {} });
    const eng = homeEngine();
    const scene = homesFeature.homeScene('interior', eng);
    assert.equal(scene.tsid, APARTMENT_TSID, 'back in the apartment');
    scene.spawnTargets();
    // Out by its door: the hall (a world street) ends it, so the house's door brings the house again.
    homesFeature.onStreetEnter({ tsid: GT2 }, { ...homeEngine(), homeContext: () => ({ inHome: false }), setData() {} });
    assert.equal(homesFeature._state().aptAt, null);
    assert.equal(homesFeature.save().apartmentAt, undefined);
  });

  it('the balcony floor lies in its bed, a step down from the room; the sky has no hard edge; the art runs on past its edge', () => {
    const lines = apartmentFloorLines();
    assert.deepEqual(lines.map((l) => [l.id, l.y1, l.y2]), [['apartment-balcony', 650, 650], ['apartment-step', 650, APARTMENT.floorY], ['home-floor', APARTMENT.floorY, APARTMENT.floorY]]);
    assert.equal(lines.at(-1).x2, APARTMENT.width);
    assert.ok(lines[1].x1 >= APARTMENT.x0 && lines[1].x2 <= APARTMENT.x0 + 80, 'the threshold step sits where the stone landing meets the flagstones');
    const bands = skyBands(0x000000, 0x202020, 0, 320, 32);
    assert.equal(bands.length, 32);
    for (let i = 1; i < bands.length; i += 1) {
      assert.ok(bands[i].y <= bands[i - 1].y + bands[i - 1].h, 'no gap');
      assert.ok((bands[i].color & 255) - (bands[i - 1].color & 255) <= 2, 'no step a band can see');
    }
    const bg = homesFeature.homeScene('street', homeEngine()) && (() => {
      homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: 'x' } }, homeEngine());
      return homesFeature.homeScene('interior', homeEngine()).background;
    })();
    assert.ok(bg.children.some((c) => c.label === 'apartment-room-edge'));
    assert.ok(bg.platformsScreen.some((l) => l.id === 'apartment-balcony' && l.y1 === APARTMENT.balcony.y));
  });

  it('a room of your home as the house is, and the save reads back', () => {
    assert.equal(isHomePlaceTsid(APARTMENT_TSID), true);
    assert.equal(normalizeApartmentAt({ street: GT2, lot: '240', label: 'x' }).lot, 240);
    assert.equal(normalizeApartmentAt({ street: 'bad tsid', lot: 1 }), null);
    assert.equal(normalizeApartmentAt(null), null);
  });
});

describe('an upright phone frames the apartment with no band over it (as the house: SKY FILL)', () => {
  // The street band an upright phone leaves the canvas between the top bar and the controls (game.js
  // stageRoomInBand), read in the browser at 390 x 844 and 430 x 932 with touch on (2026-11-30).
  for (const [w, h, band] of [[390, 844, 552], [430, 932, 640]]) {
    it(`${w} x ${h}: the canvas fills the band, and the view's top lies in the drawn backdrop`, () => {
      homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers' } }, homeEngine());
      const bg = homesFeature.homeScene('interior', homeEngine()).background;
      assert.equal(bg.phoneMinViewW, PHONE_HOME_MIN_VIEW_W, 'a home place\'s phone floor');
      const stage = phoneStage({ width: w, height: band, packReserve: 132, sceneWidth: sceneViewWidthCap(bg, APARTMENT.width), sceneHeight: sceneViewCap(bg), minViewW: bg.phoneMinViewW });
      assert.equal(stage.cssHeight, band, 'not held: no band above the canvas');
      assert.ok(stage.viewH <= APARTMENT.height, 'the view no taller than the scene');
      // Whatever the camera shows above the art's top (y 65) is the sky and the tower's timber, drawn from y -500.
      assert.ok(APARTMENT.sky.y0 <= -(stage.canvasH - APARTMENT.height), 'drawn above the top the camera can reach');
    });
  }
});

describe('giving up an apartment brings its furniture home (Austin 2026-11-30: furniture stays yours when you move)', () => {
  const placed = () => [
    { id: 1, classTsid: 'bag_cabinet_crap_3_3', slot: 'floor', x: 400, y: 620, contents: [{ classTsid: 'apple', count: 3 }] },
    { id: 2, classTsid: 'furniture_chair', slot: 'floor', x: 600, y: 620, upgradeId: '' },
  ];
  const seed = (engine) => {
    homesFeature.restore({ decor: { storage: {} }, apartment: { placed: placed() } }, engine);
    engine.droppedItems = { version: 1, nextId: 9, streets: { [APARTMENT_TSID]: [{ id: 's1', classTsid: 'plank', count: 2, x: 500, y: 620 }] } };
  };
  const withBoxes = (engine) => {
    const q = engine.query;
    engine.query = (hook, ...args) => (hook === 'movingBoxPack' ? mbFeature.movingBoxPack(args[0], engine) : q(hook, ...args));
    return engine;
  };

  it('solo: Give up this apartment puts its pieces in the Furniture tab and what they held in a Moving Box', async () => {
    const mb = await mbMod;
    mb._resetMovingBox();
    const engine = withBoxes(hallEngine(GT2));
    seed(engine);
    quarterFeature.restore({ street: GT2, lot: 240 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_release', engine);
    const st = homesFeature._state();
    assert.deepEqual(st.aptDecor.placed, [], 'nothing left standing in the apartment');
    assert.equal(st.houseDecor.storage.bag_cabinet_crap_3_3, 1);
    assert.equal(st.houseDecor.storage.furniture_chair, 1);
    const boxes = mb._movingBoxState().boxes;
    assert.equal(boxes.length, 1);
    assert.match(boxes[0].label, /240 Gregarious Towers/);
    assert.deepEqual(boxes[0].items.map((i) => [i.classTsid, i.count]).sort(), [['apple', 3], ['plank', 2]]);
    assert.deepEqual(boxes[0].furniture, {}, 'the furniture itself is in storage, not the box');
    assert.equal((engine.droppedItems.streets[APARTMENT_TSID] || []).length, 0, 'its floor is cleared');
    assert.ok(engine.log.toasts.some((t) => /Its furniture is back in your Furniture tab\. What it held waits in a Moving Box in your house\./.test(t)));
  });

  it('online: once the server settles the give-up; and when the site says no apartment is held', async () => {
    const mb = await mbMod;
    mb._resetMovingBox();
    const listeners = new Map();
    const client = { me: { id: 9 }, on: (t, fn) => { listeners.set(t, fn); return () => {}; }, send: () => true };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    const fetchSaved = globalThis.fetch;
    let mine = { street: GT2, lot: 240 };
    globalThis.fetch = async () => new Response(JSON.stringify({ street: GT2, lots: mine ? [{ lot: 240, owner: { id: 9, name: 'Ur' } }] : [], mine }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      const engine = withBoxes(hallEngine(GT2, { mode: 'multiplayer', me: 9, query: (hook) => (hook === 'realtimeClient' ? client : null) }));
      seed(engine);
      quarterFeature.restore(undefined, engine);
      quarterFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(homesFeature._state().aptDecor.placed.length, 2, 'still yours: nothing moves');
      mine = null;
      listeners.get('msg:quarter_released')({ t: 'quarter_released', status: 'settled', lot: 240 });
      assert.deepEqual(homesFeature._state().aptDecor.placed, []);
      assert.equal(homesFeature._state().houseDecor.storage.furniture_chair, 1);
      await new Promise((r) => setTimeout(r, 20));
      // One Quarter lot and one apartment may both be yours (Austin 2026-11-30): the site naming the lot you
      // hold never moves the apartment's furniture; only giving up an apartment does.
      homesFeature.restore({ decor: { storage: {} }, apartment: { placed: placed() } }, engine);
      seed(engine);
      mine = { street: 'GQRMM1100BLOCK1', lot: 1105 };
      quarterFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(homesFeature._state().aptDecor.placed.length, 2, 'still standing in the apartment');
    } finally {
      globalThis.fetch = fetchSaved;
      delete globalThis.GRODDLE_MP_BOOT;
    }
  });

  // #873 guard (Austin 2026-12-01: "patch this so selling an apartment/house can't lose items"): the house
  // keeps at most 50 Moving Boxes, so with 50 waiting a new one would not be kept. The sale is refused
  // before anything moves, solo and online (nothing sent), and the apartment stays as it was.
  const fiftyBoxes = () => ({ boxes: Array.from({ length: 50 }, (_, i) => ({ id: `full${i}`, label: 'Moving Box', items: [{ classTsid: 'apple', count: 1 }], furniture: {} })) });

  it('solo: a sale whose things would not all reach a Moving Box is refused, and nothing moves', async () => {
    const mb = await mbMod;
    mb._resetMovingBox();
    mb.movingBoxFeature.restore(fiftyBoxes());
    const engine = withBoxes(hallEngine(GT2));
    seed(engine);
    quarterFeature.restore({ street: GT2, lot: 240 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const currants = engine.pc.currants;
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_release', engine);
    const st = homesFeature._state();
    assert.equal(st.aptDecor.placed.length, 2, 'its furniture still stands');
    assert.deepEqual(st.aptDecor.placed[0].contents.filter(Boolean), [{ classTsid: 'apple', count: 3 }], 'the cabinet still holds its apples');
    assert.equal(engine.droppedItems.streets[APARTMENT_TSID].length, 1, 'its floor still holds its planks');
    assert.equal(st.houseDecor.storage.bag_cabinet_crap_3_3, undefined, 'nothing went to storage');
    assert.equal(mb._movingBoxState().boxes.length, 50, 'no box made');
    assert.equal(engine.pc.currants, currants, 'not sold');
    assert.ok(doorOf(engine, 240), 'still yours');
    assert.ok(engine.log.toasts.some((t) => t === APARTMENT_ROOM_TEXT.packRefused), engine.log.toasts.join(' | '));
    mb._resetMovingBox();
  });

  it('online: the refusal comes before the sale is sent', async () => {
    const mb = await mbMod;
    mb._resetMovingBox();
    mb.movingBoxFeature.restore(fiftyBoxes());
    const sent = [];
    const client = { me: { id: 9 }, state: 'online', on: () => () => {}, send: (t, m) => { sent.push(t); return true; } };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    const fetchSaved = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ street: GT2, lots: [{ lot: 240, owner: { id: 9, name: 'Ur' } }], mine: { street: GT2, lot: 240 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      const engine = withBoxes(hallEngine(GT2, { mode: 'multiplayer', me: 9, query: (hook) => (hook === 'realtimeClient' ? client : null) }));
      seed(engine);
      quarterFeature.restore(undefined, engine);
      quarterFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 20));
      quarterFeature.runVerb(doorOf(engine, 240), 'quarter_release', engine);
      assert.ok(!sent.includes('quarter_release'), `nothing sent: ${sent.join(',')}`);
      assert.equal(homesFeature._state().aptDecor.placed.length, 2);
      assert.ok(engine.log.toasts.some((t) => t === APARTMENT_ROOM_TEXT.packRefused), engine.log.toasts.join(' | '));
    } finally {
      globalThis.fetch = fetchSaved;
      delete globalThis.GRODDLE_MP_BOOT;
      mb._resetMovingBox();
    }
  });
});

/** Ada's apartment as the site sends it to someone let in (Neighbours::homesSlice `apartment`). */
const VIEW = {
  owner: { id: 7, name: 'Ada' },
  home: { owned: true, style: 'meadow' },
  homes: {
    decor: { placed: [] },
    cult: { items: [] },
    apartment: { placed: [{ id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 400, y: 620, facingRight: true, z: 1, on: null }] },
  },
  key: true,
  inside: true,
  pass: { token: 'pass.sig', expiresIn: 1800 },
};

describe('a visitor at an apartment door lands in the owner\'s apartment (online)', () => {
  it('the door offers the house door\'s verbs and asks for the apartment, not the home street', () => {
    const engine = hallEngine(GT2, { mode: 'multiplayer', me: 9, query: (hook) => (hook === 'apartmentDoorVerbs' ? [{ id: 'knock', label: 'Knock on the door', tooltip: 'See if Ada will let you in', enabled: true, reason: '' }] : hook === 'visitApartment' ? true : null) });
    quarterFeature.restore(undefined, engine);
    // The site's table for the floor, as the online answer gives it.
    _quarterState().lots.set(240, { lot: 240, owner: { id: 7, name: 'Ada' } });
    quarterFeature.onStreetEnter(engine.street, { ...engine, mode: 'solo' });
    _quarterState().lots.set(240, { lot: 240, owner: { id: 7, name: 'Ada' } });
    _quarterAnswered(engine.street.tsid);
    const t = doorOf(engine, 240);
    const verbs = quarterFeature.verbsFor(t, engine);
    assert.deepEqual(verbs.map((v) => v.label), ['Knock on the door']);
    quarterFeature.runVerb(t, verbs[0].id, engine);
    const asked = engine.log.queries.filter(([hook]) => hook === 'visitApartment');
    assert.equal(asked.length, 1);
    assert.equal(asked[0][1], 7);
    assert.deepEqual(asked[0][4], { door: '240 Gregarious Towers', via: 'apartment', lot: 240, roomNo: 0 });
    assert.equal(engine.log.queries.filter(([hook]) => hook === 'visitHome').length, 0, 'never the home street');
  });

  it('keeps a let-in proof per place: the apartment\'s never reads as the house\'s', async () => {
    const { rememberInside, insideProof, forgetInside } = await import('../public/js/neighbours-mp.js?v=72fc7790');
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 600;
    const apt = `${b64({ k: 'house_in', sub: 9, o: 7, at: 'apartment', exp })}.sig`;
    const house = `${b64({ k: 'house_in', sub: 9, o: 7, at: 'house', exp })}.sig`;
    assert.equal(rememberInside(7, apt), true);
    assert.equal(insideProof(7), '', 'no house proof: the yard, machines and street reads go without one');
    assert.equal(insideProof(7, Date.now(), 'apartment'), apt);
    rememberInside(7, house);
    assert.equal(insideProof(7), house);
    forgetInside(7);
    assert.equal(insideProof(7, Date.now(), 'apartment'), '');
  });

  it('names the apartment a place of the house: APT_<owner> on the server, MPH_<owner>_APT for the visitor', () => {
    assert.equal(homeStreetFor(7, 'apartment'), 'APT_7');
    assert.equal(visitSceneTsid(7, 'apartment'), 'MPH_7_APT');
    assert.deepEqual(readVisitScene('MPH_7_APT'), { owner: 7, room: 'apartment', floor: 0 });
    assert.equal(sharedHomeStreet({ visit: { owner: 7, room: 'apartment' }, me: 9 }), 'APT_7');
    assert.equal(sharedHomeStreet({ me: 7, inHome: true, room: 'interior', apartment: true }), 'APT_7', 'the owner inside shares it');
    assert.equal(visitReloadPlan({ owner: 7, room: 'apartment' }), null, 'a reload stays in the hall');
  });

  it('the owner\'s apartment drawn from their save: its furniture, its door back to the hall', () => {
    const engine = homeEngine();
    const built = visitorHomeScene(engine, VIEW, 'apartment');
    assert.equal(built.width, APARTMENT.width);
    assert.equal(built.spawnX, APARTMENT.arriveX);
    assert.equal(built.background.apartment, true);
    const spots = built.populate(engine);
    assert.ok(spots.exit, 'the door back');
    assert.deepEqual(spots.pieces.map((p) => p.item.classTsid), ['furniture_chair']);
    assert.equal(spots.roomX, APARTMENT.x0);
  });

  it('knock, let in: the visitor walks into the owner\'s apartment scene', async () => {
    const saved = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    let inside = false;
    const asked = [];
    // The realtime server's let-in proof for the apartment (homes.go insideProof "at": "apartment").
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const aptProof = `${b64({ k: 'house_in', sub: 9, o: 7, at: 'apartment', exp: Math.floor(Date.now() / 1000) + 600 })}.sig`;
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
      if (path === 'homes/7') asked.push(String(url));
      // Let in at the apartment's door: the site shows the apartment (insideApartment), not the house (inside).
      const out = path === 'homes/7' ? { ...VIEW, key: false, inside: false, insideApartment: inside, homes: inside ? { cult: { items: [] }, apartment: VIEW.homes.apartment } : { cult: { items: [] } } } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const listeners = new Map();
    const sent = [];
    const client = {
      state: 'online',
      me: { id: 9, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
      send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
    };
    const scenes = [];
    const prompts = [];
    const base = homeEngine();
    const engine = new Proxy({
      mode: 'multiplayer',
      started: true,
      streetTsid: GT2,
      player: { x: 900, y: 500 },
      PIXI: testPixi,
      entityLayer: new Display(),
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      homeContext: () => ({ inHome: false, room: 'street' }),
      transientInstance: () => false,
      setData() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      prompt: (p) => { prompts.push(p); return 'uid'; },
      enterScene: (s) => { scenes.push(s); },
      register: (t) => t,
      redrawDroppedStacks() {},
      param: () => null,
    }, { get: (t, k) => (k in t ? t[k] : base[k]) });
    try {
      neighboursMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 5));
      assert.equal(neighboursMpFeature.visitApartment(7, 'Ada', engine, { door: '240 Gregarious Towers' }), true);
      await new Promise((r) => setTimeout(r, 5));
      assert.deepEqual(sent.filter((m) => m.t === 'home_knock'), [{ t: 'home_knock', owner: 7 }], 'no key: a knock (the server reads the door from the hall you stand in)');
      assert.ok(sent.some((m) => m.t === 'home_pass'), 'the pass first');
      assert.equal(scenes.length, 0);
      inside = true;
      client.msg({ t: 'home_let_in', owner: { id: 7, name: 'Ada' }, at: 'apartment', text: 'Ada has let you into their house.', inside: aptProof });
      assert.equal(prompts.at(-1)?.text, 'Ada has let you into their house.');
      prompts.at(-1).onChoice('ok');
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(scenes.length, 1);
      assert.equal(scenes[0].tsid, 'MPH_7_APT');
      assert.equal(scenes[0].label, '240 Gregarious Towers');
      assert.deepEqual(scenes[0].returnTo, { tsid: GT2, x: 900, y: 500 }, 'its way out is the hall at the door');
      assert.ok(asked.at(-1).includes(`in=${encodeURIComponent(aptProof)}`), 'the site is asked with the apartment\'s own proof');
    } finally {
      globalThis.fetch = saved.fetch;
      if (saved.boot === undefined) delete globalThis.GRODDLE_MP_BOOT;
      else globalThis.GRODDLE_MP_BOOT = saved.boot;
    }
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const php = (classes, body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`]).toString());

describe('the site keeps the apartment with the house (Neighbours.php, LedgerMath.php)', { skip: skipSite }, () => {
  const state = { systems: { features: { homes: {
    decor: { placed: [] },
    apartment: { placed: [{ id: 1, classTsid: 'bag_furniture_cabinet', slot: 'floor', x: 300, y: 620, contents: [{ classTsid: 'apple', count: 3 }] }] },
  } } } };

  it('sends the apartment, never a cabinet\'s contents, and only to who may enter', () => {
    const slice = php(['WordFilter', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))})));`);
    assert.equal(slice.apartment.placed[0].classTsid, 'bag_furniture_cabinet');
    assert.equal(slice.apartment.placed[0].contents, undefined);
    const bare = php(['WordFilter', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))}), false));`);
    assert.equal(bare.apartment, undefined, 'the yard and machine answers read none');
    const view = { homes: { decor: { placed: [] }, apartment: { placed: [] }, cult: { items: [] } } };
    const answer = (inside) => php(['Neighbours'], `use Groddle\\Minn\\Neighbours as N; $v = json_decode(${JSON.stringify(JSON.stringify(view))}, true); $v['homes'] = json_decode(json_encode($v['homes'])); echo json_encode(N::forVisitor($v, ${inside ? 'true' : 'false'}));`);
    assert.equal(answer(false).homes.apartment, undefined, 'a visitor without a key or a let-in sees none');
    assert.equal(answer(true).homes.apartment, undefined, 'inside the house (a key, a let-in at its door): still none');
  });

  it('a let-in proof reads its own place only: the house\'s never the apartment, the apartment\'s never the house', () => {
    const secret = 'test-secret-test-secret-test-secret-12';
    const now = 1_700_000_000;
    const sign = (claims) => {
      const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
      return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
    };
    const proof = (at) => sign({ k: 'house_in', sub: 9, o: 7, ...(at ? { at } : {}), iat: now, exp: now + 300 });
    const read = (token) => php(['Neighbours'], `use Groddle\\Minn\\Neighbours as N; echo json_encode([N::insidePlace(${JSON.stringify(token)}, ${JSON.stringify(secret)}, 9, 7, ${now}), N::insideProof(${JSON.stringify(token)}, ${JSON.stringify(secret)}, 9, 7, ${now})]);`);
    assert.deepEqual(read(proof('house')), ['house', true]);
    assert.deepEqual(read(proof('apartment')), ['apartment', false], 'an apartment proof is no way into the house, its yard or its machines');
    assert.deepEqual(read(proof(null)), ['house', true], 'a proof from before "at" meant the house');
    assert.deepEqual(read(proof('tower')), [null, false]);
    const view = { homes: { decor: { placed: [{ id: 1 }] }, apartment: { placed: [{ id: 2 }] }, cult: { items: [] } } };
    const answer = (house, apartment) => php(['Neighbours'], `use Groddle\\Minn\\Neighbours as N; $v = json_decode(${JSON.stringify(JSON.stringify(view))}, true); $v['homes'] = json_decode(json_encode($v['homes'])); echo json_encode(N::forVisitor($v, ${house}, ${apartment}));`);
    const byHouse = answer('true', 'false');
    assert.ok(byHouse.homes.decor && byHouse.homes.apartment === undefined && byHouse.insideApartment === false, 'a house let-in or key: the house, no apartment');
    const byApt = answer('false', 'true');
    assert.ok(byApt.homes.apartment && byApt.homes.decor === undefined && byApt.inside === false && byApt.insideApartment === true, 'an apartment let-in: the apartment, no house');
  });

  it('counts its furniture as the house\'s: a piece set out there is a move, not a loss', () => {
    const run = (where) => {
      const homes = { decor: { placed: [], storage: where === 'storage' ? { furniture_chair: 1 } : {} } };
      if (where === 'apartment') homes.apartment = { placed: [{ id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 }] };
      const entries = JSON.stringify({ playerState: JSON.stringify({ inventory: {}, player: { currants: 0 }, systems: { features: { homes } } }) });
      return php(['Economy', 'LedgerMath'], `use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`);
    };
    assert.deepEqual(run('apartment').items, run('storage').items);
  });
});

describe('the realtime server keeps the apartment\'s door as the house\'s (homes.go)', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
  it('APT_<owner> opens to whoever the house opens to', () => {
    const go = readFileSync(serverPath('homes.go'), 'utf8');
    // Its street is the table's, which is the game's (home_kinds.go, data/home-kinds.json): APT_<owner>, read back to its owner.
    assert.equal(JSON.parse(readFileSync(serverPath('data', 'home-kinds.json'), 'utf8')).kinds.apartment.realtime, 'APT_');
    assert.equal(homeStreetFor(7, 'apartment'), 'APT_7');
    const kinds = readFileSync(serverPath('home_kinds.go'), 'utf8');
    assert.match(kinds, /\/\/go:embed data\/home-kinds\.json/);
    assert.match(kinds, /func homeRoomOf\(street string\) \(owner int64, kind string, room int\)/);
    // The gate asks which place a street is, and opens that one to its key, its door setting or a let-in at it.
    assert.match(go, /place := placeOf\(street\)/);
    assert.match(go, /if o, kind, room := homeRoomOf\(street\); o > 0 \{/);
    // A knock on the apartment's door finds its owner only inside it, the door read from where the knocker
    // stands, and a yes opens that place only (TestAnApartmentKnockNeedsItsOwnerInside, TestALetInOpensOnlyThePlaceKnockedOn, TestAForgedDoorIsRefused).
    assert.match(go, /case placeApartment:/);
    assert.match(go, /func \(m \*homes\) knockPlace\(cl \*Client, owner int64/);
    assert.match(go, /m\.authed\[owner\]\[visitor\]\[place\]/);
  });
});
