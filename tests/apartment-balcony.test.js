/**
 * The apartment balcony's garden and its Cultivate spots (Austin 2026-11-30: "Can we allow for a
 * garden/tree and etc placements on the outside of the apartment?").
 *
 * Glitch's: the Apt Suite balcony held a 2 x 2 garden bed on its dirt (GameServerJS
 * items/garden_new.js 44 style apartment_2, 198 columns in twos; the 2011 render shows 4 plots),
 * tended as any garden (include/garden.js), the owner's or a key-holder's (main.js doGardenAction
 * 6513-6518). Ours (inventions: apartment-balcony): the bed's two spots take what the yard's
 * Cultivate offers that fits a small bed (a small crop or herb garden, a Patch to grow a tree in),
 * at the yard's prices; the 2 x 2 garden stands in one from the start. No Expand.
 *
 * Run: node --test tests/apartment-balcony.test.js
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
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const {
  BALCONY_BED,
  BALCONY_TEXT,
  createBalconyState,
  cultivate,
  cultivationChoices,
  cultivationCost,
  isBalcony,
  normalizeCultivationState,
  placementCheck,
  quoteYardExpansion,
  removeCultivation,
} = await import('../public/js/home-cultivation.js?v=efe84dbb');
const { APARTMENT, APARTMENT_TSID } = await import('../public/js/apartment.js?v=1ed9109b');
const { BALCONY_CULT_TEXT, REMOVE_TEXT, cultivateModel, soilKeyMap, homesFeature, apartmentGiveBack, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=8efa5f98');
const { createGarden, harvestPlot, plotGivenBack, sowPlot, tickGarden, wetPlot } = await import('../public/js/garden.js?v=246c4a04');
const { mayTendBalcony } = await import('../public/js/neighbours-mp.js?v=4b789819');
const mbMod = await import('../public/js/features/moving-box-feature.js?v=1161b514');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const AT = { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const rich = () => ({ level: 60, imagination: 1_000_000 });
const [SPOT_A, SPOT_B] = BALCONY_BED.spots;
/** The balcony's dirt in apartment_room, world y: its front edge and the wall's foot behind it. */
const DIRT_FRONT_Y = 685;
const WALL_FOOT_Y = 625;

/** The home scene's engine (homes-feature's own drawing on the fake Pixi), its gardens made for real. */
function homeEngine({ pc = rich(), query = () => null } = {}) {
  const registered = [];
  const gardens = [];
  const slots = new Map();
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc,
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query,
    streetWorld: () => null,
    streetSlot: (id, tsid) => {
      const k = `${id}:${tsid}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    spawnGarden(opts) {
      const garden = opts.garden || createGarden({ cols: opts.cols, rows: opts.rows, gardenType: opts.gardenType });
      const target = { classId: 'garden_new', opts, sprite: new Display(), state: { garden } };
      target.sprite.x = opts.x;
      gardens.push(target);
      return target;
    },
    registered,
    gardens,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** Into the apartment as its owner: the scene built, its targets and what grows on the balcony. */
function enterApartment(engine) {
  const scene = homesFeature.homeScene('interior', engine);
  assert.equal(scene.tsid, APARTMENT_TSID);
  scene.spawnTargets();
  scene.enter();
  return scene;
}

beforeEach(() => {
  homesFeature.restore({ apartmentAt: AT }, homeEngine());
});

describe('the balcony bed (pure: home-cultivation.js)', () => {
  it("starts with Glitch's 2 x 2 garden in one of its two spots, drawn in the apartment_2 style", () => {
    const st = createBalconyState();
    assert.equal(isBalcony(st), true);
    assert.equal(BALCONY_BED.spots.length, 2);
    assert.equal(BALCONY_BED.gardenStyle, 'apartment_2');
    assert.deepEqual(st.items.map((r) => [r.protoClass, r.rx]), [['proto_crop_garden_small', SPOT_A.x]]);
    // Both spots lie on the balcony's dirt, left of its stone path, within the art.
    for (const s of BALCONY_BED.spots) assert.ok(s.x - s.half >= 60 && s.x + s.half <= APARTMENT.balcony.stepFrom, `spot ${s.x} on the bed`);
  });

  it('each bed lies in the dirt in front of the wall, not up on its face (Austin 2026-11-30: "The garden is floating in the air")', () => {
    // The first (Glitch's garden) stands on the balcony's walk line; the second in front of it, on the dirt.
    assert.equal(SPOT_A.y, APARTMENT.balcony.y, 'the first bed\'s foot on the walk line');
    assert.ok(SPOT_B.y > SPOT_A.y && SPOT_B.y <= DIRT_FRONT_Y, 'the second in front of it, on the dirt');
    // The apartment_2 bed (garden_bed_apartment_2_2, 231 x 59 at the garden's 0.7) is a slanted strip like the
    // dirt; its foot row runs from x - 80 to x + 52 and its back row starts 41 px higher. The dirt, read off
    // apartment_room (world y = art y + 65): at y 650 it runs 185..385, at y 676 128..376, and the wall's foot
    // is y 625. So both feet lie on the dirt, and no bed's back reaches far up the wall.
    const DIRT_AT = { 650: [185, 385], 676: [128, 376] };
    for (const sp of BALCONY_BED.spots) {
      const [l, r] = DIRT_AT[sp.y];
      assert.ok(sp.x - 80 >= l && sp.x + 52 <= r, `bed at ${sp.x} has its foot on the dirt`);
      assert.ok(sp.y - 41 >= WALL_FOOT_Y - 16, `bed at ${sp.x} keeps its back down`);
    }
  });

  it('draws each bed at its own spot\'s ground, for you and for a visitor', () => {
    const eng = homeEngine();
    enterApartment(eng);
    assert.equal(homesFeature.cultivateAt('proto_patch', SPOT_B.x, eng).ok, true);
    assert.equal(eng.gardens[0].opts.y, SPOT_A.y + 2);
    const view = {
      owner: { id: 7, name: 'Ada' },
      home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [], balcony: { yard: 'balcony', items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: SPOT_A.x }, { id: 2, protoClass: 'proto_herb_garden_small', rx: SPOT_B.x }], gardens: {} } } },
      key: false,
      inside: false,
      insideApartment: true,
    };
    const v = homeEngine();
    visitorHomeScene(v, view, 'apartment').populate(v);
    assert.deepEqual(v.gardens.map((g) => [g.opts.x, g.opts.y]), [[SPOT_A.x, SPOT_A.y + 2], [SPOT_B.x, SPOT_B.y + 2]]);
  });

  it('offers what fits a small bed at the yard\'s prices: small gardens and a Patch; no Expand', () => {
    const st = createBalconyState();
    const rows = cultivationChoices(st, rich());
    assert.deepEqual(rows.map((r) => r.protoClass), ['proto_patch', 'proto_crop_garden_small', 'proto_herb_garden_small']);
    // cultivation_get_img_cost over what the balcony holds: one garden already.
    assert.equal(rows.find((r) => r.protoClass === 'proto_patch').cost, Math.round(1.15 * 400));
    assert.equal(cultivationCost(st, 'proto_crop_garden_small'), Math.round((1.15 + 0.5) * 500));
    assert.ok(rows.every((r) => r.canPlace));
    assert.equal(quoteYardExpansion(st, rich()).ok, false);
    assert.equal(quoteYardExpansion(st, rich()).count, 0);
  });

  it('Cultivate sets a Patch (a tree grows in it) in the free spot, paying its iMG; then the bed is full', () => {
    const st = createBalconyState();
    const pc = rich();
    const off = placementCheck(st, 'proto_patch', SPOT_A.x + 10);
    assert.equal(off.ok, false, 'the garden\'s spot is taken');
    assert.equal(placementCheck(st, 'proto_rock_metal', SPOT_B.x).ok, false);
    assert.equal(placementCheck(st, 'proto_crop_garden_medium', SPOT_B.x).ok, false, 'a medium garden does not fit the bed');
    assert.equal(placementCheck(st, 'proto_patch', 900).ok, false, 'not on the room floor');
    const res = cultivate(st, pc, 'proto_patch', SPOT_B.x + 25, { now: 1, rng: () => 0 });
    assert.equal(res.ok, true);
    assert.equal(res.item.rx, SPOT_B.x, 'set in the middle of its spot');
    assert.equal(pc.imagination, 1_000_000 - Math.round(1.15 * 400));
    const full = cultivationChoices(st, rich());
    assert.ok(full.every((r) => !r.canPlace && /balcony/i.test(r.reason)), 'no room left');
    // Removing the garden frees its spot (as the yard's Remove: no refund).
    assert.equal(removeCultivation(st, st.items[0].id).ok, true);
    assert.ok(cultivationChoices(st, rich()).every((r) => r.canPlace));
  });

  it('reads back as saved: kept to its spots, the bed\'s own things only; a removed garden stays removed', () => {
    const st = normalizeCultivationState({ yard: 'balcony', items: [
      { id: 1, protoClass: 'proto_herb_garden_small', rx: SPOT_A.x + 3 },
      { id: 2, protoClass: 'proto_patch', rx: SPOT_A.x },
      { id: 3, protoClass: 'proto_metal_rock', rx: SPOT_B.x },
    ], gardens: { 1: { plots: {} } } });
    assert.deepEqual(st.items.map((r) => [r.id, r.protoClass, r.rx]), [[1, 'proto_herb_garden_small', SPOT_A.x]]);
    assert.deepEqual(createBalconyState({ items: [] }).items, []);
  });
});

describe('the balcony in your apartment (homes-feature)', () => {
  it('the bed is plantable and grows: its garden is a real garden, kept with the apartment', () => {
    const eng = homeEngine();
    enterApartment(eng);
    assert.equal(eng.gardens.length, 1, 'one garden on the balcony');
    const g = eng.gardens[0];
    assert.equal(g.opts.style, 'apartment_2');
    assert.equal(g.opts.cols, 2);
    assert.equal(g.opts.rows, 2);
    assert.equal(g.opts.gardenType, 'default');
    assert.equal(g.opts.detached, true);
    assert.equal(g.opts.x, SPOT_A.x);
    assert.equal(g.opts.y, SPOT_A.y + 2);
    // Plant and water a plot, and it grows as any garden does.
    const plot = g.state.garden.plots['1-1'];
    const t0 = Date.now();
    sowPlot(plot, 'seed_spinach', t0);
    wetPlot(plot, t0);
    tickGarden(g.state.garden, t0 + 60 * 60 * 1000);
    assert.equal(plot.state, 'crop');
    // The apartment's save keeps it.
    const saved = homesFeature.save();
    assert.equal(saved.apartment.balcony.yard, 'balcony');
    assert.equal(saved.apartment.balcony.gardens['1'].plots['1-1'].seed, 'seed_spinach');
  });

  it('Cultivate opens on the balcony and places a garden and a Patch in its spots; it survives a reload', () => {
    const eng = homeEngine();
    enterApartment(eng);
    homesFeature.cultivateKey(eng);
    assert.equal(eng.data.homeCultivateKey, 'on', 'Cultivate works in the apartment');
    assert.equal(homesFeature.homeEditMode(), 'cultivate');
    // Swap the garden for an herb garden: remove it, then cultivate both spots.
    const st = homesFeature._state().aptCult;
    removeCultivation(st, st.items[0].id);
    const herb = homesFeature.cultivateAt('proto_herb_garden_small', SPOT_A.x, eng);
    assert.equal(herb.ok, true, herb.msg);
    const patch = homesFeature.cultivateAt('proto_patch', SPOT_B.x - 20, eng);
    assert.equal(patch.ok, true, patch.msg);
    assert.equal(patch.item.rx, SPOT_B.x);
    const refused = homesFeature.cultivateAt('proto_patch', SPOT_B.x, eng);
    assert.equal(refused.ok, false);
    // Back to no mode; a reload brings both back, in their spots, and draws them.
    homesFeature.cultivateKey(eng);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(saved.apartment.balcony.items.map((r) => [r.protoClass, r.rx]), [['proto_herb_garden_small', SPOT_A.x], ['proto_patch', SPOT_B.x]]);
    homesFeature.restore({}, homeEngine());
    assert.equal(homesFeature._state().aptCult, null);
    homesFeature.restore(saved, homeEngine());
    const eng2 = homeEngine();
    enterApartment(eng2);
    assert.deepEqual(homesFeature._state().aptCult.items.map((r) => [r.protoClass, r.rx]), [['proto_herb_garden_small', SPOT_A.x], ['proto_patch', SPOT_B.x]]);
    assert.equal(eng2.gardens.length, 1);
    assert.equal(eng2.gardens[0].opts.gardenType, 'herb');
    assert.equal(eng2.gardens[0].opts.style, 'apartment_2');
  });

  it('a visitor let into the apartment sees its balcony as the owner keeps it', () => {
    const view = {
      owner: { id: 7, name: 'Ada' },
      home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [], balcony: { yard: 'balcony', items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: SPOT_A.x }, { id: 2, protoClass: 'proto_patch', rx: SPOT_B.x }], gardens: {} } } },
      key: false,
      inside: false,
      insideApartment: true,
    };
    const eng = homeEngine();
    const scene = visitorHomeScene(eng, view, 'apartment');
    const spots = scene.populate(eng);
    assert.equal(eng.gardens.length, 1);
    assert.equal(eng.gardens[0].opts.style, 'apartment_2');
    assert.equal(eng.gardens[0].opts.x, SPOT_A.x);
    assert.equal(spots.gardens.length, 1, 'the garden, for the owner or the apartment\'s key-holder to tend (neighbours-mp-feature mapBeds)');
  });
});

describe("who tends the balcony's garden (one rule: neighbours-mp.js mayTendBalcony)", () => {
  it('the owner or the apartment\'s key-holder; a visitor let in only looks', () => {
    assert.equal(mayTendBalcony(7, 7), true);
    assert.equal(mayTendBalcony(9, 7, { aptKey: true }), true);
    assert.equal(mayTendBalcony(9, 7, { letIn: true }), false);
    assert.equal(mayTendBalcony(null, 7), false);
    // The visit's garden verbs ask that rule in the apartment, and its beds go to the site as yard 'balcony'
    // (tests/apartment-balcony-keys-mp.test.js drives a visit).
    const src = readFileSync(join(import.meta.dirname, '../public/js/features/neighbours-mp-feature.js'), 'utf8');
    assert.match(src, /if \(session\.inApartment\(\)\) \{\n\s+if \(mayTendBalcony\(session\.me\(\), session\.ownerId\(\), \{ aptKey: session\.aptKey\(\), letIn: session\.letIn\(\) \}\)\) return null;/);
    assert.match(src, /const yard = room === 'apartment' \? 'balcony'/);
  });
});

describe('the Cultivate shelf on the balcony', () => {
  it('a free spot: its note and live cards; the bed full: the note says so and every card is off, saying Full', () => {
    const eng = homeEngine();
    enterApartment(eng);
    let m = cultivateModel(eng);
    assert.equal(m.note, BALCONY_CULT_TEXT.note);
    assert.ok(m.tiles.every((t) => !t.disabled), 'one spot free');
    assert.equal(homesFeature.cultivateAt('proto_patch', SPOT_B.x, eng).ok, true);
    m = cultivateModel(eng);
    assert.equal(m.note, "Your balcony's bed is full. Remove something to grow something else.");
    assert.deepEqual(m.tiles.map((t) => [t.disabled, t.cost, t.title]), m.tiles.map(() => [true, 'Full', BALCONY_TEXT.full]));
    assert.ok(m.tiles.every((t) => t.ariaLabel.endsWith(BALCONY_TEXT.full)));
  });

  it('a card that can\'t be had looks off, not only on hover (Modern and Classic)', () => {
    const css = readFileSync(join(import.meta.dirname, '../public/style.css'), 'utf8');
    const classic = readFileSync(join(import.meta.dirname, '../public/css/classic.css'), 'utf8');
    assert.match(css, /\[data-ui="modern"\] #game-root \.hb-tile\[disabled\] img \{ filter: grayscale\(1\); \}/);
    assert.match(css, /\[data-ui="modern"\] #game-root \.hb-tile\[disabled\] \{ background: var\(--surface-sunken\); \}/);
    assert.match(classic, /:root\[data-ui="classic"\] #game-root \.hb-tile\[disabled\] img \{ filter: grayscale\(1\); \}/);
  });
});

describe('removing a balcony Patch with something growing in it', () => {
  it('the prompt says the seedling or tree will be lost; a bare Patch asks as before', () => {
    const eng = homeEngine();
    const said = [];
    eng.scriptedDialogue = (d) => said.push(d.beats.map((b) => b.text).join(' '));
    enterApartment(eng);
    assert.equal(homesFeature.cultivateAt('proto_patch', SPOT_B.x, eng).ok, true);
    const st = homesFeature._state().aptCult;
    const patch = st.items.find((r) => r.protoClass === 'proto_patch');
    const key = soilKeyMap(st.items).get(patch.id)[0];
    const slot = eng.streetSlot('patches', APARTMENT_TSID);
    slot.plots = {};
    homesFeature.confirmRemoveCultivation(patch.id, eng);
    assert.equal(said.at(-1), 'Are you really sure you want to remove this Patch?', 'bare: proto_patch.js remove, as written');
    slot.plots[key] = { stage: 'seedling', seedling: { trantClass: 'trant_bean' } };
    homesFeature.confirmRemoveCultivation(patch.id, eng);
    assert.equal(said.at(-1), 'Are you really sure you want to remove this Patch? The seedling growing in it will be lost.');
    slot.plots[key] = { stage: 'tree', tree: { classId: 'trant_bean' } };
    homesFeature.confirmRemoveCultivation(patch.id, eng);
    assert.equal(said.at(-1), `Are you really sure you want to remove this Patch? ${REMOVE_TEXT.treeLost('Bean Tree')}`);
  });
});

describe('what a balcony plot gives back (garden.js plotGivenBack)', () => {
  it('seeds or shoots: the seed, one as planted; ripe: a plain hand harvest (half, no skill); bare: nothing', () => {
    const p = (state, seed) => ({ state, seed });
    assert.deepEqual(plotGivenBack(p('seeds', 'seed_carrot')), { classTsid: 'seed_carrot', count: 1 });
    assert.deepEqual(plotGivenBack(p('shoots', 'seed_carrot')), { classTsid: 'seed_carrot', count: 1 });
    assert.deepEqual(plotGivenBack(p('crop', 'seed_carrot')), { classTsid: 'carrot', count: 7 }, '14 carrots a plot, 7 by hand without Croppery');
    assert.deepEqual(plotGivenBack(p('crop', 'herb_seed_purple_flower'), 'herb'), { classTsid: 'purple_flower', count: 2 });
    assert.equal(plotGivenBack(p('clean', null)), null);
    assert.equal(plotGivenBack(p('dirty', null)), null);
    // The same count harvestPlot gives a player with no garden skill.
    const g = createGarden({ cols: 1, rows: 1 });
    const plot = g.plots['1-1'];
    sowPlot(plot, 'seed_carrot', Date.now());
    plot.state = 'crop';
    const inv = {};
    harvestPlot(g, '1-1', inv, { energy: 100, mood: 50 }, { learned: [], rng: () => 0 });
    assert.equal(inv.carrot, plotGivenBack({ state: 'crop', seed: 'seed_carrot' }).count);
  });
});

describe('giving up the apartment: the balcony goes back to its 2 x 2 garden, what grew comes home', () => {
  it('an unripe plot gives its seed back, a ripe one a plain hand harvest; the next apartment starts with a fresh garden', () => {
    mbMod._resetMovingBox();
    const eng = homeEngine();
    eng.query = (hook, ...args) => (hook === 'movingBoxPack' ? mbMod.movingBoxFeature.movingBoxPack(args[0], eng) : null);
    enterApartment(eng);
    const g = eng.gardens[0].state.garden;
    const t0 = Date.now();
    sowPlot(g.plots['1-1'], 'seed_spinach', t0); // seeds
    sowPlot(g.plots['2-1'], 'seed_onion', t0);
    g.plots['2-1'].state = 'crop'; // ripe
    homesFeature.cultivateAt('proto_patch', SPOT_B.x, eng);
    const out = apartmentGiveBack(eng, { where: AT.label });
    assert.equal(out.plantings, 2, 'the garden and the Patch');
    const boxes = mbMod._movingBoxState().boxes;
    assert.equal(boxes.length, 1);
    // Never more than tending gives: the sown spinach comes back as its seed, the ripe onions as a hand
    // harvest without Croppery (12 / 2), so buying, planting and giving up is no farm.
    assert.deepEqual(boxes[0].items.map((i) => [i.classTsid, i.count]).sort(), [['onion', 6], ['seed_spinach', 1]]);
    // The balcony is the template's again (pols_reset): its one garden, empty, the next time.
    assert.equal(homesFeature._state().aptCult, null);
    assert.equal(homesFeature.save().apartment?.balcony, undefined);
    const eng2 = homeEngine();
    enterApartment(eng2);
    assert.deepEqual(homesFeature._state().aptCult.items.map((r) => [r.protoClass, r.rx]), [['proto_crop_garden_small', SPOT_A.x]]);
    assert.equal(eng2.gardens.length, 1);
    assert.ok(Object.values(eng2.gardens[0].state.garden.plots).every((p) => p.state === 'clean'), 'nothing sown');
  });
});
