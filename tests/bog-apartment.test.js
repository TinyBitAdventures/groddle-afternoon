/**
 * Froughtful Villa Bog Apartment interiors (#1324 / I496):
 * all 3 authentic underground submarine-windowed Shimla Mirch layouts ('twin', 'stacked', 'grand'),
 * floor-matched defaults + Decorate Layout switcher persistence, zero outdoor balcony/sky,
 * foreground floor-hole masks for every ladder hole, open multi-plot underground root-cellar
 * cultivation (BOG_CELLAR, NO fixed firebog_planter_box_2x3), Bottletree starter storage,
 * QA preview query params (&homeapt=bog|bog1|bog2|bog3 &bogstyle=), visitor parity, and CC0 deco check.
 *
 * Run: node --test tests/bog-apartment.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy(
  {
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const {
  APARTMENT,
  APARTMENT_TSID,
  apartmentBelowRoom,
  isBogApartmentHere,
  setBogApartment,
} = await import('../public/js/apartment.js?v=4f5422f5');
const { FROUGHTFUL_FEN_TSID, FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  BOG_APARTMENT_TEXT,
  BOG_DECO_SPRITES,
  BOG_STYLE_META,
  bogAllPodBounds,
  bogApartmentClimbWalls,
  bogApartmentFloorLines,
  bogApartmentInsidePolys,
  bogApartmentOutside,
  bogApartmentShotFrame,
  bogApartmentWalls,
  bogCellarLadderX,
  bogFurnitureBounds,
  bogNearestPod,
  bogPodAt,
  bogStyleSpec,
  defaultBogStyleForLot,
  resolveBogStyle,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=0be8c568');
const { fallenOffBalcony, towerOfFloor, towerStreetExit } = await import('../public/js/balcony-jump.js?v=4ecb1d6e');
const {
  BOG_CELLAR,
  BOG_CELLAR_BED,
  BOG_CELLAR_TEXT,
  bogCellarGarden,
  createBogCellarState,
  cultivate,
  cultivationChoices,
  isBogCellar,
  normalizeCultivationState,
  placementCheck,
  quoteYardExpansion,
  removeCultivation,
} = await import('../public/js/home-cultivation.js?v=a7633b03');
const {
  INTERIOR,
  fitBogApartmentFurniture,
  furniturePlatforms,
  furnitureSize,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  placementRoom,
  setBogApartmentLayout,
  snapPlacement,
} = await import('../public/js/home-decor.js?v=3b05f44a');
const { gridFurnitureSpot, nudgeFurniture } = await import('../public/js/home-arrange.js?v=72afa4ce');
const { drawArrangeGuides } = await import('../public/js/home-arrange-ui.js?v=8d82e666');
const { HOUSE_FURNISHINGS, furnishingsFor, grantFurnishings } = await import('../public/js/old-house-storage.js?v=d6c7b2bf');
const { findClimbWallNear, ladderTopDeck } = await import('../public/js/street-model.js?v=4ded635c');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=b757a89c');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=2437b465');
const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=abf2c89d');
const { homeStorageFeature } = await import('../public/js/features/home-storage-feature.js?v=34574fde');
const { snapFrameFeature } = await import('../public/js/features/snap-frame-feature.js?v=bf3bee8d');
const { fireplaceFeature } = await import('../public/js/features/fireplace-feature.js?v=39b498fd');

const root = join(import.meta.dirname, '..');
const GT2 = 'GDOBRNDMU2V2Q34';

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function collectLabels(node, out = []) {
  if (!node) return out;
  if (node.label) out.push(node.label);
  for (const c of node.children || []) collectLabels(c, out);
  return out;
}

function homeEngine({ params = {} } = {}) {
  const registered = [];
  const gardens = [];
  const data = {};
  let saves = 0;
  let refreshes = 0;
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: (k) => (k in params ? params[k] : null),
    save() { saves += 1; },
    refreshHomeScene() { refreshes += 1; },
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    spawnGarden(opts) { gardens.push(opts); return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    gardens,
    data,
    get saves() { return saves; },
    get refreshes() { return refreshes; },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Froughtful Villa Bog Apartment CC0 assets, copy, and zero-planter/zero-balcony rules', () => {
  it('references only existing CC0 deco sprites in public/assets/decos/groddle/ with NO fixed firebog_planter_box_2x3', () => {
    assert.ok(BOG_DECO_SPRITES.length >= 25, 'rich submarine pod + root-cellar sprite set across all 3 styles');
    assert.equal(BOG_DECO_SPRITES.includes('firebog_planter_box_2x3'), false, 'no fixed firebog_planter_box_2x3');
    assert.equal(BOG_DECO_SPRITES.includes('ground_rail_1'), false, 'no outdoor balcony deck/rail sprite');
    assert.equal(BOG_DECO_SPRITES.includes('background_horizon_bottletrees_2'), false, 'no outdoor horizon sky');
    for (const sprite of BOG_DECO_SPRITES) {
      const webp = join(root, 'public/assets/decos/groddle', `${sprite}.webp`);
      assert.equal(existsSync(webp), true, `missing deco asset: ${sprite}.webp`);
    }
  });

  it('uses no em-dashes or en-dashes in any player-facing copy', () => {
    const texts = [
      BOG_APARTMENT_TEXT.switchLabel,
      BOG_APARTMENT_TEXT.switchOffTip,
      BOG_APARTMENT_TEXT.switchOnTip,
      BOG_APARTMENT_TEXT.decorateNote,
      BOG_APARTMENT_TEXT.styleTip,
      BOG_APARTMENT_TEXT.layoutNote,
      BOG_APARTMENT_TEXT.cult.strip,
      BOG_APARTMENT_TEXT.cult.choose,
      BOG_APARTMENT_TEXT.cult.carry,
      BOG_APARTMENT_TEXT.cult.note,
      BOG_APARTMENT_TEXT.cult.placed('Patch', 100),
      BOG_APARTMENT_TEXT.cult.removed('Patch'),
      BOG_CELLAR_TEXT.expand,
      BOG_CELLAR_TEXT.ladder,
      BOG_CELLAR_TEXT.edge,
      ...BOG_APARTMENT_STYLES.flatMap((id) => [
        BOG_STYLE_META[id].name,
        BOG_STYLE_META[id].shortName,
        BOG_STYLE_META[id].desc,
      ]),
    ];
    for (const line of texts) {
      assert.equal(/[—–]/.test(line), false, `dash found in copy: ${line}`);
    }
  });
});

describe('All 3 Bog Apartment styles: geometry, ladders, floor-hole masks, and lot defaults', () => {
  it('maps Floor 1 -> twin, Floor 2 -> stacked, Floor 3 -> grand and resolves override > saved > lot > twin', () => {
    // #1572: the fifth, Downstairs Den, is chosen in the Layout tab only (no floor defaults to it).
    assert.deepEqual(BOG_APARTMENT_STYLES, ['twin', 'stacked', 'grand', 'loft', 'den']);
    assert.equal(defaultBogStyleForLot(101), 'twin');
    assert.equal(defaultBogStyleForLot(199), 'twin');
    assert.equal(defaultBogStyleForLot(201), 'stacked');
    assert.equal(defaultBogStyleForLot(250), 'stacked');
    assert.equal(defaultBogStyleForLot(301), 'grand');
    assert.equal(defaultBogStyleForLot(303), 'grand');
    assert.equal(defaultBogStyleForLot(null), 'twin');

    assert.equal(resolveBogStyle({}, { lot: 101 }), 'twin');
    assert.equal(resolveBogStyle({}, { lot: 205 }), 'stacked');
    assert.equal(resolveBogStyle({}, { lot: 303 }), 'grand');
    assert.equal(resolveBogStyle({ bogLayout: 'stacked' }, { lot: 101 }), 'stacked');
    assert.equal(resolveBogStyle({ bogLayout: 'stacked' }, { lot: 101 }, 'grand'), 'grand');
    assert.equal(resolveBogStyle({}, { lot: 101 }, 'bog2'), 'stacked');
    assert.equal(resolveBogStyle({}, { lot: 101 }, 'bog3'), 'grand');
  });

  it('persists bogLayout via setBogApartmentLayout and normalizeHomeDecorState', () => {
    const state = normalizeHomeDecorState({ place: 'apartment', starterKit: true });
    assert.equal(state.bogLayout, undefined);
    const res1 = setBogApartmentLayout(state, 'stacked');
    assert.equal(res1.ok, true);
    assert.equal(state.bogLayout, 'stacked');
    assert.equal(setBogApartmentLayout(state, 'stacked').reason, 'same');
    assert.equal(setBogApartmentLayout(state, 'bogus').ok, false);

    const roundTrip = normalizeHomeDecorState(state);
    assert.equal(roundTrip.bogLayout, 'stacked');
    assert.equal(setBogApartmentLayout(roundTrip, 'grand').ok, true);
    assert.equal(normalizeHomeDecorState(roundTrip).bogLayout, 'grand');
  });

  it('verifies platforms, solid outer walls, climbable ladders, and ladderTopDeck across ALL 3 styles', () => {
    assert.equal(BOG_APARTMENT.width, 1440);
    assert.equal(BOG_APARTMENT.height, 960);
    assert.deepEqual(bogApartmentShotFrame(), { x: 0, y: 0, w: 1440, h: 960 });

    const expectedLadderCounts = { twin: 1, stacked: 1, grand: 2, loft: 1, den: 1 };
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const floors = bogApartmentFloorLines(style);
      const walls = bogApartmentWalls(style);
      const ladders = bogApartmentClimbWalls(style);

      assert.equal(ladders.length, expectedLadderCounts[style], `${style}: expected ladder count`);
      const cellar = floors.find((f) => f.id === 'bog-apt-cellar');
      assert.ok(cellar, `${style}: cellar floor present`);
      assert.equal(cellar.y1, 855);
      assert.equal(cellar.x1, 70);
      assert.equal(cellar.x2, 1370);

      // Outer cavern left & right walls enclose 70..1370 cleanly.
      assert.ok(walls.some((w) => w.id === 'bog-cellar-left'), `${style}: outer left wall`);
      assert.ok(walls.some((w) => w.id === 'bog-cellar-right'), `${style}: outer right wall`);

      // Every ladder is grabbable at both top & bottom and steps cleanly onto its top deck (or holds inside ceiling exit hatch).
      for (const lad of ladders) {
        const hitTop = findClimbWallNear(ladders, lad.x, lad.yTop);
        const hitBot = findClimbWallNear(ladders, lad.x, lad.yBot);
        assert.ok(hitTop && hitTop.wall.id === lad.id, `${style}/${lad.id}: grabbable from top`);
        assert.ok(hitBot && hitBot.wall.id === lad.id, `${style}/${lad.id}: grabbable from bottom floor`);
        if (spec.door?.ceilingExit) {
          const hitMain = findClimbWallNear(ladders, lad.x, spec.floorY);
          assert.ok(hitMain && hitMain.wall.id === lad.id, `${style}/${lad.id}: grabbable from main floor`);
        } else {
          const deckY = ladderTopDeck(floors, lad.x, lad.yTop, lad.yBot);
          assert.equal(deckY, lad.yTop, `${style}/${lad.id}: climbing hands off onto top deck`);
        }
      }

      // Night interior polygons cover every pod plus the root cavern.
      assert.equal(bogApartmentInsidePolys(style).length, spec.pods.length + 1);
    }

    // Style-specific architectural features
    assert.ok(bogApartmentFloorLines('twin').some((f) => f.id === 'bog-twin-steps' && f.y1 === 394 && f.y2 === 496));
    assert.ok(bogApartmentFloorLines('twin').some((f) => f.id === 'bog-twin-mid-plat' && f.y1 === 716));
    const stackedPlats = bogApartmentFloorLines('stacked').filter((f) => f.id.startsWith('bog-stacked-plat-')).map((f) => f.y1);
    assert.deepEqual(stackedPlats, [532, 652, 728], 'stacked cavern has 3 jumpable terraced cave platforms');
    assert.ok(bogApartmentFloorLines('grand').some((f) => f.id === 'bog-grand-threshold' && f.y1 === 294 && f.y2 === 304));
    assert.equal(bogStyleSpec('grand').porthole, null, 'grand layout has no floating porthole frame over the cellar ladder shaft');
  });

  it('has NO outdoor balcony and never triggers balcony-jump from inside Froughtful Villa', () => {
    setBogApartment(true, BOG_APARTMENT.height);
    assert.equal(isBogApartmentHere(), true);
    assert.equal(bogApartmentOutside({ x: 70, y: 855 }), false);
    assert.equal(bogApartmentOutside({ x: -20, y: 900 }), false);
    assert.equal(fallenOffBalcony({ x: 50, y: 855 }), false);
    assert.equal(fallenOffBalcony({ x: -20, y: 1200 }), false);
    assert.equal(apartmentBelowRoom({ x: 720, y: 855 }), false);
    assert.equal(apartmentBelowRoom({ x: 720, y: BOG_APARTMENT.height + 20 }), true);

    // Keep towerOfFloor('GQF0100000001') untouched for tests/apartment-balcony-jump.test.js.
    const tower = towerOfFloor(FROUGHTFUL_VILLA_TSID);
    assert.ok(tower);
    const villa = JSON.parse(readFileSync(join(root, `public/assets/streets/${FROUGHTFUL_VILLA_TSID}.json`), 'utf8'));
    assert.equal(towerStreetExit(villa, tower)?.tsid, FROUGHTFUL_FEN_TSID);

    setBogApartment(false);
    assert.equal(apartmentBelowRoom({ x: 500, y: APARTMENT.height + 10 }), true);
  });
});

describe('Open multi-plot underground root-cellar cultivation (BOG_CELLAR)', () => {
  it('starts with 1 bare-soil Crop Garden and 2 Patches clear of every style ladder, and supports 5+ cultivations freely', () => {
    const cellar = createBogCellarState();
    assert.equal(isBogCellar(cellar), true);
    assert.equal(cellar.yard, BOG_CELLAR);
    assert.equal(cellar.items.length, 3, 'starter layout: 1 bare-soil garden + 2 patches');
    assert.equal(bogCellarGarden(cellar, cellar.items[0])?.style, 'none', 'starter garden sits bare in underground earth');

    // Choices include Patches, Gardens, Dirt Piles, Peat Bogs, Rocks, etc., and NEVER Tower.
    const choices = cultivationChoices(cellar, { level: 60, imagination: 1_000_000 });
    assert.ok(choices.some((c) => c.protoClass === 'proto_patch'));
    assert.ok(choices.some((c) => c.protoClass === 'proto_crop_garden_medium'));
    assert.ok(choices.some((c) => c.protoClass === 'proto_herb_garden_small'));
    assert.ok(choices.some((c) => c.protoClass === 'proto_dirt_pile'));
    assert.ok(choices.some((c) => c.protoClass === 'proto_peat'));
    assert.ok(choices.some((c) => c.protoClass === 'proto_dullite_rock'));
    assert.equal(choices.some((c) => c.kind === 'tower'), false, 'no Tower underground');

    // Cannot expand root cellar.
    assert.equal(quoteYardExpansion(cellar, { imagination: 1_000_000 }).ok, false);

    // Ladder foot clearance is enforced for every style (340, 700, 1240).
    for (const style of BOG_APARTMENT_STYLES) {
      setActiveBogStyle(style);
      const lx = bogCellarLadderX(style);
      const onLadder = placementCheck(cellar, 'proto_dullite_rock', lx);
      assert.equal(onLadder.ok, false, `${style}: rejects cultivation on ladder foot x=${lx}`);
      assert.equal(onLadder.msg, BOG_CELLAR_TEXT.ladder);
    }

    // Place 5+ cultivations freely across the wide cellar floor!
    setActiveBogStyle('stacked'); // ladderX = 700
    const pc = { level: 60, imagination: 1_000_000 };
    const r1 = cultivate(cellar, pc, 'proto_dirt_pile', 160, { rng: () => 0 });
    assert.equal(r1.ok, true, `place #4 dirt pile: ${r1.msg}`);
    const r2 = cultivate(cellar, pc, 'proto_dullite_rock', 340, { rng: () => 0 });
    assert.equal(r2.ok, true, `place #5 rock: ${r2.msg}`);
    const r3 = cultivate(cellar, pc, 'proto_dullite_rock', 1284, { rng: () => 0 });
    assert.equal(r3.ok, true, `place #6 rock: ${r3.msg}`);
    assert.equal(cellar.items.length, 6, 'holds 6 cultivations simultaneously');

    // Round-trip through normalizeCultivationState preserves all items and yard kind.
    const restored = normalizeCultivationState(JSON.parse(JSON.stringify(cellar)));
    assert.equal(isBogCellar(restored), true);
    assert.equal(restored.items.length, 6);
    assert.deepEqual(restored.items.map((r) => r.rx), cellar.items.map((r) => r.rx));

    // Removal works cleanly.
    assert.equal(removeCultivation(restored, r3.item.id).ok, true);
    assert.equal(restored.items.length, 5);
  });
});

describe('Froughtful Villa Bottletree starter storage (old-house-storage.js)', () => {
  it('grants bag_trophycase_bottletree and bag_cabinet_bottletree_3_3 for FV', () => {
    assert.deepEqual(HOUSE_FURNISHINGS.FV, ['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']);
    assert.deepEqual(furnishingsFor('FV'), ['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']);
    const decor = { storage: {} };
    const given = grantFurnishings(decor, 'FV');
    assert.deepEqual(given, ['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']);
    assert.equal(decor.storage.bag_trophycase_bottletree, 1);
    assert.equal(decor.storage.bag_cabinet_bottletree_3_3, 1);
  });
});

describe('Owner dispatch across all 3 styles, Decorate Layout tab, save/restore, and visitor parity', () => {
  it('dispatches all 3 floors to twin / stacked / grand with foreground hole masks on EVERY floor hole', () => {
    const cases = [
      { lot: 101, style: 'twin', walls: 1, holes: 1, hasPorthole: false },
      { lot: 201, style: 'stacked', walls: 1, holes: 2, hasPorthole: false },
      { lot: 303, style: 'grand', walls: 2, holes: 2, hasPorthole: false },
    ];
    for (const c of cases) {
      const eng = homeEngine();
      homesFeature.restore(
        { apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: c.lot, label: `${c.lot} Froughtful Villa Apartments`, hall: 'Froughtful Villa Apartments' } },
        eng,
      );
      const built = homesFeature.homeScene('interior', eng);
      assert.equal(built.tsid, APARTMENT_TSID);
      assert.equal(built.apartment, true);
      assert.equal(built.bogApartment, true);
      assert.equal(built.bogStyle, c.style, `lot ${c.lot} defaults to ${c.style}`);
      assert.equal(built.width, 1440);
      assert.equal(built.background.worldH, 960);
      assert.equal(built.background.worldLeft, 0);
      assert.equal(built.background.bogStyle, c.style);
      assert.equal(built.background.walls.length, c.walls);

      const bgLabels = collectLabels(built.background);
      assert.ok(bgLabels.includes('bog-earth-surround'), 'pitch-black Bottletree earth surround');
      assert.ok(bgLabels.includes('bog-root-cellar'), 'subterranean root cellar drawn');
      assert.equal(bgLabels.includes('bog-cellar-planter'), false, 'no fixed firebog_planter_box_2x3');
      assert.equal(bgLabels.includes('bog-apartment-sky'), false, 'no outdoor sky');
      assert.equal(bgLabels.includes('bog-balcony'), false, 'no outdoor balcony');
      assert.ok(bgLabels.includes('bog-ladder-hole-back'), 'hole back in bgLayer');
      assert.equal(bgLabels.includes('bog-ladder-hole-cover'), false, 'hole cover NOT in bgLayer');

      built.spawnTargets();
      built.enter();
      assert.equal(eng.data.homeApartmentKind, 'bog');
      assert.equal(eng.data.homeBogStyle, c.style);

      // Foreground floor-hole + pod-frame overlay in entityLayer above avatar (zIndex > 50, pointer pass-through)!
      const holeFg = eng.entityLayer.children.find((ch) => ch.label === 'bog-ladder-hole-foreground');
      assert.ok(holeFg, `${c.style}: foreground hole overlay mounted`);
      assert.equal(holeFg.zIndex, 85, `${c.style}: zIndex above avatar (50) and below front furniture (90)`);
      assert.equal(holeFg.eventMode, 'none', `${c.style}: foreground overlay lets clicks pass through`);
      assert.equal(holeFg.interactiveChildren, false, `${c.style}: foreground overlay children non-interactive`);
      const fgLabels = collectLabels(holeFg);
      const covers = fgLabels.filter((l) => l.startsWith('bog-ladder-hole-cover'));
      const aprons = fgLabels.filter((l) => l.startsWith('bog-ladder-hole-apron'));
      assert.equal(covers.length, c.holes, `${c.style}: every floor hole has a foreground cover`);
      assert.equal(aprons.length, c.holes, `${c.style}: every floor hole has a foreground apron`);
      assert.equal(fgLabels.includes('bog-porthole-frame'), c.hasPorthole, `${c.style}: porthole presence`);

      // Door & switch work in every style.
      const door = eng.registered.find((t) => t.classId === 'apartment_door');
      const sw = eng.registered.find((t) => t.classId === 'apartment_switch');
      assert.ok(door && sw);
      assert.equal(built.background.bulbOn, true);
      homesFeature.runVerb(sw, 'apartment_light_toggle', eng);
      assert.equal(built.background.bulbOn, false);
      homesFeature.runVerb(sw, 'apartment_light_toggle', eng);
      assert.equal(built.background.bulbOn, true);

      // Starter root-cellar bare-soil garden spawns at BOG_CELLAR_BED.groundY (855).
      assert.equal(eng.gardens.length, 1);
      assert.equal(eng.gardens[0].x, BOG_CELLAR_BED.garden.rx);
      assert.equal(eng.gardens[0].y, BOG_CELLAR_BED.groundY + 2);
      assert.equal(eng.gardens[0].style, 'none');

      // Change Style live redraw succeeds cleanly.
      assert.equal(built.background.redraw(), true);
    }
  });

  it('persists bogLayout and bogCellar separately from tower balcony in save/restore', () => {
    const eng = homeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: {
          bogLayout: 'grand',
          balcony: { yard: 'balcony', items: [{ id: 1, protoClass: 'proto_patch', rx: 300 }] },
          bogCellar: {
            yard: BOG_CELLAR,
            items: [
              { id: 1, protoClass: 'proto_crop_garden_small', rx: 520 },
              { id: 2, protoClass: 'proto_patch', rx: 855 },
              { id: 3, protoClass: 'proto_dullite_rock', rx: 220 },
            ],
          },
        },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    assert.equal(built.bogStyle, 'grand', 'saved bogLayout overrides floor 1 default');
    built.spawnTargets();
    built.enter();

    const saved = homesFeature.save();
    assert.equal(saved.apartment.bogLayout, 'grand');
    assert.equal(saved.apartment.balcony.items.length, 1, 'tower balcony preserved untouched');
    assert.equal(saved.apartment.bogCellar.items.length, 3, 'bog root cellar saved independently');
  });

  it('keeps Gregarious Towers apartments on the classic stone tower interior', () => {
    const eng = homeEngine();
    homesFeature.restore(
      { apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' } },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    assert.equal(built.tsid, APARTMENT_TSID);
    assert.equal(built.apartment, true);
    assert.equal(built.bogApartment, undefined);
    assert.equal(built.width, APARTMENT.width);
    assert.notEqual(built.background.bogApartment, true);
    assert.ok(collectLabels(built.background).includes('apartment-room'));
    assert.equal(isBogApartmentHere(), false);
  });

  it('supports &homeapt=bog2 and &bogstyle= preview query params', () => {
    const eng = homeEngine({ params: { homeapt: 'bog2' } });
    homesFeature.restore({}, eng);
    const built = homesFeature.homeScene('interior', eng);
    assert.equal(built.tsid, APARTMENT_TSID);
    assert.equal(built.bogApartment, true);
    assert.equal(built.bogStyle, 'stacked');
    assert.equal(built.label, '201 Froughtful Villa Apartments');

    const engOverride = homeEngine({ params: { bogstyle: 'grand' } });
    homesFeature.restore(
      { apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' } },
      engOverride,
    );
    const overridden = homesFeature.homeScene('interior', engOverride);
    assert.equal(overridden.bogStyle, 'grand');
  });

  it('renders identical chosen Bog Apartment layout, ladders, hole masks, and root cellar for visitors', () => {
    const view = {
      owner: { id: 42, name: 'Boggy' },
      home: { owned: true, style: 'firebog' },
      homes: {
        decor: { placed: [] },
        cult: { items: [] },
        apartment: {
          bogLayout: 'stacked',
          placed: [{ id: 1, classTsid: 'bag_cabinet_bottletree_3_3', slot: 'floor', x: 350, y: 620, facingRight: true, z: 1, on: null }],
          bogCellar: {
            yard: BOG_CELLAR,
            items: [
              { id: 1, protoClass: 'proto_crop_garden_small', rx: 520 },
              { id: 2, protoClass: 'proto_herb_garden_small', rx: 220 },
              { id: 3, protoClass: 'proto_patch', rx: 855 },
              { id: 4, protoClass: 'proto_dullite_rock', rx: 1085 },
            ],
          },
        },
      },
      key: true,
      insideApartment: true,
    };
    const eng = homeEngine();
    const built = visitorHomeScene(eng, view, 'apartment', { apartmentStreet: FROUGHTFUL_VILLA_TSID, lot: 101 });
    assert.equal(built.bogApartment, true);
    assert.equal(built.bogStyle, 'stacked', 'visitor sees owner chosen bogLayout');
    assert.equal(built.width, 1440);
    assert.equal(built.spawnX, bogStyleSpec('stacked').arriveX);
    assert.equal(built.walls.length, 1, 'visitor gets continuous stacked climbable ladder');
    assert.equal(isBogApartmentHere(), true);

    const spots = built.populate(eng);
    assert.equal(spots.exit.label, 'bog-apartment-door');
    assert.equal(spots.roomX, bogStyleSpec('stacked').x0);
    assert.deepEqual(spots.pieces.map((p) => p.item.classTsid), ['bag_cabinet_bottletree_3_3']);
    assert.equal(eng.gardens.length, 2, 'visitor sees both underground gardens');
    assert.equal(eng.gardens[0].x, 520);
    assert.equal(eng.gardens[0].y, 857);
    assert.equal(eng.gardens[1].x, 220);

    // Visiting a regular tower apartment still uses classic stone apartment.
    const towerEng = homeEngine();
    const towerBuilt = visitorHomeScene(towerEng, view, 'apartment', { apartmentStreet: GT2 });
    assert.equal(towerBuilt.bogApartment, undefined);
    assert.equal(towerBuilt.width, APARTMENT.width);
    assert.equal(isBogApartmentHere(), false);
  });

  it('wires neighbours-mp-feature visitApartment from Froughtful Villa hallway to visitor Bog Apartment', async () => {
    const saved = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
      const out = path === 'homes/42'
        ? {
          owner: { id: 42, name: 'Boggy' },
          home: { owned: true, style: 'firebog' },
          homes: { cult: { items: [] }, apartment: { placed: [] } },
          key: false,
          aptKey: true,
          inside: false,
          insideApartment: true,
          pass: { token: 'pass.sig', expiresIn: 1800 },
        }
        : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const listeners = new Map();
    const client = {
      state: 'online',
      me: { id: 9, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send: () => true,
    };
    const scenes = [];
    const base = homeEngine();
    const engine = new Proxy(
      {
        mode: 'multiplayer',
        started: true,
        streetTsid: FROUGHTFUL_VILLA_TSID,
        player: { x: 1065, y: 369 },
        PIXI: testPixi,
        entityLayer: new Display(),
        query: (hook) => (hook === 'realtimeClient' ? client : null),
        homeContext: () => ({ inHome: false, room: 'street' }),
        transientInstance: () => false,
        enterScene: (s) => { scenes.push(s); },
        enter: () => Promise.resolve(true),
        register: (t) => t,
        redrawDroppedStacks() {},
        param: () => null,
      },
      { get: (t, k) => (k in t ? t[k] : base[k]) },
    );
    try {
      neighboursMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 5));
      assert.equal(neighboursMpFeature.visitApartment(42, 'Boggy', engine, { door: '303 Froughtful Villa Apartments' }), true);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(scenes.length, 1);
      assert.equal(scenes[0].tsid, 'MPH_42_APT');
      assert.equal(scenes[0].background.bogApartment, true);
      assert.equal(scenes[0].background.bogStyle, 'grand', 'lot 303 door resolves floor 3 Grand 3-Pod default');
      assert.equal(scenes[0].walls.length, 2, 'visitor scene receives both climbable ladders');
    } finally {
      globalThis.fetch = saved.fetch;
      if (saved.boot === undefined) delete globalThis.GRODDLE_MP_BOOT;
      else globalThis.GRODDLE_MP_BOOT = saved.boot;
      setBogApartment(false);
    }
  });
});

describe('#1375 (R57): fitBogApartmentFurniture clamps migrated/layout-switched furniture inside pod & clears doorway', () => {
  function assertFitsPod(state, style) {
    const byId = new Map(state.placed.map((r) => [r.id, r]));
    for (const row of state.placed) {
      if (row.on && byId.has(row.on)) continue;
      const b = bogPodAt(style, row.x, row.y) || bogNearestPod(style, row.x, row.y);
      const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
      const half = Math.ceil(w / 2);
      assert.ok(row.x - half >= b.left - 1 && row.x + half <= b.right + 1, `${style}/${b.podId} ${row.classTsid}: x=${row.x} ± ${half} inside [${b.left}, ${b.right}]`);
      if (row.slot === 'ceiling') {
        assert.equal(row.y, b.ceilingY, `${style}/${b.podId} ${row.classTsid}: ceiling hangs at pod ceiling ${b.ceilingY}`);
      }
      if (row.slot === 'wall') {
        assert.ok(row.y - h >= b.ceilingY, `${style}/${b.podId} ${row.classTsid}: wall piece top ${row.y - h} below pod ceiling ${b.ceilingY}`);
        assert.ok(row.y <= b.floorY - INTERIOR.wallMarginBottom, `${style}/${b.podId} ${row.classTsid}: wall piece above pod floor`);
      }
      if (b.door) {
        const top = row.slot === 'ceiling' ? row.y : row.y - h;
        const bottom = row.slot === 'ceiling' ? row.y + h : row.y;
        const hitsY = bottom > b.door.top && top < b.door.bottom;
        const hitsX = row.x + half > b.door.left && row.x - half < b.door.right;
        assert.equal(hitsY && hitsX, false, `${style}/${b.podId} ${row.classTsid} at (${row.x}, ${row.y}) must not overlap doorway ${JSON.stringify(b.door)}`);
      }
    }
  }

  for (const style of BOG_APARTMENT_STYLES) {
    it(`${style}: migrated standard-apartment furniture (ceiling, wall, doorway table + rider, edge pieces) settles inside pod and clears spec.door`, () => {
      const b = bogFurnitureBounds(style);
      const doorMidX = b.door ? Math.round((b.door.left + b.door.right) / 2) : Math.round((b.left + b.right) / 2);
      const state = normalizeHomeDecorState({
        place: 'apartment',
        starterKit: true,
        storage: {
          furniture_ceilinglamp: 1,
          furniture_painting: 1,
          furniture_table: 1,
          furniture_tablelamp: 1,
          furniture_chair: 2,
        },
      });
      const ceil = placeFurniture(state, {}, 'furniture_ceilinglamp', { x: doorMidX }).item;
      const wall = placeFurniture(state, {}, 'furniture_painting', { x: doorMidX, y: 290 }).item;
      const table = placeFurniture(state, {}, 'furniture_table', { x: doorMidX }).item;
      const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: doorMidX }).item;
      assert.equal(lamp.on, table.id, 'table lamp rides on the table');
      const leftEdge = placeFurniture(state, {}, 'furniture_chair', { x: 160 }).item;
      const rightEdge = placeFurniture(state, {}, 'furniture_chair', { x: 890 }).item;
      const dxLampBefore = lamp.x - table.x;
      const dyLampBefore = lamp.y - table.y;

      assert.equal(ceil.y, INTERIOR.ceilingY, 'starts at standard house ceiling before migration');
      const moved = fitBogApartmentFurniture(state, style);
      assert.ok(moved >= (b.door ? 4 : 2), `${style}: moved out-of-bounds / doorway pieces (${moved})`);
      assertFitsPod(state, style);
      assert.equal(lamp.x - table.x, dxLampBefore, `${style}: rider keeps x offset on moved host`);
      assert.equal(lamp.y - table.y, dyLampBefore, `${style}: rider keeps y offset on moved host`);
      if (b.door) {
        assert.ok(leftEdge.x > 160, `${style}: left edge chair pulled inside pod`);
        assert.ok(rightEdge.x < 890, `${style}: right edge chair pulled inside pod`);
      }
      assert.ok(wall.y > 290, `${style}: wall painting lowered under pod ceiling`);
    });
  }

  it('preserves user placements that already fit cleanly inside the active pod and clear the door', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const b = bogFurnitureBounds(style);
      const state = normalizeHomeDecorState({
        place: 'apartment',
        starterKit: true,
        bogLayout: style,
        storage: { furniture_chair: 2, furniture_painting: 1, furniture_ceilinglamp: 1 },
      });
      const leftChair = placeFurniture(state, {}, 'furniture_chair', { x: b.left + 80 }).item;
      const rightChair = placeFurniture(state, {}, 'furniture_chair', { x: b.right - 80 }).item;
      const wall = placeFurniture(state, {}, 'furniture_painting', { x: b.left + 90, y: b.floorY - 40 }).item;
      const ceil = placeFurniture(state, {}, 'furniture_ceilinglamp', { x: b.left + 90 }).item;
      // Set ceiling lamp to pod's own ceiling height as a valid placement.
      ceil.y = b.ceilingY;
      const before = state.placed.map((r) => ({ id: r.id, x: r.x, y: r.y }));
      const moved = fitBogApartmentFurniture(state, style);
      assert.equal(moved, 0, `${style}: valid placements must stay untouched`);
      assert.deepEqual(state.placed.map((r) => ({ id: r.id, x: r.x, y: r.y })), before);
      assert.ok(leftChair && rightChair && wall);
    }
  });

  it('setBogApartmentLayout invokes fitBogApartmentFurniture across twin -> stacked -> grand -> twin and round-trips through normalizeHomeDecorState', () => {
    const state = normalizeHomeDecorState({
      place: 'apartment',
      starterKit: true,
      storage: { furniture_ceilinglamp: 1, furniture_table: 1, furniture_chair: 1 },
    });
    placeFurniture(state, {}, 'furniture_ceilinglamp', { x: 525 });
    placeFurniture(state, {}, 'furniture_table', { x: 525 });
    placeFurniture(state, {}, 'furniture_chair', { x: 870 });

    for (const next of ['twin', 'stacked', 'grand', 'twin']) {
      const res = setBogApartmentLayout(state, next);
      assert.equal(res.ok, true, `switch to ${next}`);
      assertFitsPod(state, next);
      const reloaded = normalizeHomeDecorState(state);
      assert.equal(reloaded.bogLayout, next);
      assertFitsPod(reloaded, next);
    }
  });

  it('owner bogApartmentScene and visitorHomeScene both fit migrated furniture on load', () => {
    const engine = homeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 201, label: '201 Froughtful Villa', hall: 'Froughtful Villa, floor 2' },
        apartment: {
          place: 'apartment',
          starterKit: true,
          placed: [
            { id: 1, classTsid: 'furniture_ceilinglamp', slot: 'ceiling', x: 525, y: 207, facingRight: true, z: 1, on: null },
            { id: 2, classTsid: 'furniture_table', slot: 'floor', x: 525, y: 590, facingRight: true, z: 2, on: null, plat: 'chair' },
          ],
        },
      },
      engine,
    );
    const built = homesFeature.homeScene('interior', engine);
    assert.equal(built.bogStyle, 'stacked');
    const saved = homesFeature.save();
    assertFitsPod(saved.apartment, 'stacked');

    const vBuilt = visitorHomeScene(
      engine,
      {
        owner: { id: 9, name: 'Ada' },
        apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 303 },
        homes: {
          apartment: {
            place: 'apartment',
            starterKit: true,
            placed: [
              { id: 1, classTsid: 'furniture_ceilinglamp', slot: 'ceiling', x: 535, y: 207, facingRight: true, z: 1, on: null },
              { id: 2, classTsid: 'furniture_table', slot: 'floor', x: 535, y: 590, facingRight: true, z: 2, on: null, plat: 'chair' },
            ],
          },
        },
      },
      'apartment',
    );
    assert.equal(vBuilt.bogStyle, 'grand');
    const pop = vBuilt.populate(engine);
    const bGrand = bogFurnitureBounds('grand');
    for (const { item } of pop.pieces) {
      const { w, h } = furnitureSize(item.classTsid, item.upgradeId);
      const half = Math.ceil(w / 2);
      const top = item.slot === 'ceiling' ? item.y : item.y - h;
      const bottom = item.slot === 'ceiling' ? item.y + h : item.y;
      assert.equal(bottom > bGrand.door.top && top < bGrand.door.bottom && item.x + half > bGrand.door.left && item.x - half < bGrand.door.right, false, 'visitor bog piece clears doorway');
      if (item.slot === 'ceiling') assert.equal(item.y, bGrand.ceilingY, 'visitor bog ceiling piece sits at pod ceiling');
    }
  });
});

describe('#1403 / #1411 / #1467: Bog Apartment back-wall Bottletree door seating without clunky post_wood_1 door posts', () => {
  it('seats symmetrical door_asset_bottletree_exit on the back-wall seam in twin (444), stacked (570), and grand (266) with zero post_wood_1 door posts', () => {
    const expected = {
      twin: { podId: 'right', doorY: 444, lot: 101 },
      stacked: { podId: 'lower', doorY: 570, lot: 201 },
      grand: { podId: 'upperRight', doorY: 266, lot: 303 },
    };
    for (const [style, exp] of Object.entries(expected)) {
      const spec = bogStyleSpec(style);
      assert.equal(spec.door.sprite, 'door_asset_bottletree_exit', `${style}: uses front-facing Bottletree exit door`);
      assert.equal(spec.door.y, exp.doorY, `${style}: door seated on back-wall-to-floor seam`);

      const pod = spec.pods.find((p) => p.id === exp.podId);
      assert.ok(pod, `${style}: entrance pod ${exp.podId} exists`);
      const backWallSeam = pod.y + 0.71 * pod.h;
      const lip = spec.door.y - backWallSeam;
      assert.ok(lip >= 7 && lip <= 13, `${style}: door threshold lip ${lip.toFixed(1)}px sits cleanly on back-wall seam ${backWallSeam.toFixed(1)}`);
      assert.equal(pod.decor.some((d) => d.sprite === 'post_wood_1'), false, `${style}: clunky post_wood_1 door posts removed`);
      assert.equal(pod.decor.some((d) => d.label === 'bog-post-left' || d.label === 'bog-post-right'), false, `${style}: post labels removed`);

      // Rendered background omits post_wood_1 door posts.
      const eng = homeEngine();
      homesFeature.restore(
        {
          apartmentAt: {
            street: FROUGHTFUL_VILLA_TSID,
            lot: exp.lot,
            label: `${exp.lot} Froughtful Villa Apartments`,
            hall: 'Froughtful Villa Apartments',
          },
        },
        eng,
      );
      const built = homesFeature.homeScene('interior', eng);
      const labels = collectLabels(built.background);
      assert.equal(labels.includes('bog-post-left'), false, `${style}: bog-post-left not mounted`);
      assert.equal(labels.includes('bog-post-right'), false, `${style}: bog-post-right not mounted`);
    }
  });
});

describe('#1395: Multi-Pod Decorating across ALL pods of Bog Apartments (grid, placement, tall items, clearance, parity)', () => {
  it('draws per-pod Decorate grids inside EVERY pod of twin (2), stacked (2), and grand (3) without spilling into earth', () => {
    class RecordingGraphics extends Display {
      constructor() {
        super();
        this.moves = [];
        this.lines = [];
        this.rects = [];
      }
      moveTo(x, y) { this.moves.push([x, y]); return this; }
      lineTo(x, y) { this.lines.push([x, y]); return this; }
      roundRect(x, y, w, h) { this.rects.push({ x, y, w, h }); return this; }
      stroke() { return this; }
      fill() { return this; }
    }
    const recPixi = new Proxy(
      { Graphics: RecordingGraphics },
      { get: (t, k) => (k in t ? t[k] : testPixi[k]) },
    );
    const prevStorage = globalThis.localStorage;
    const store = new Map([['groddle-home-arrange-v1', JSON.stringify({ grid: 'medium', guides: true })]]);
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
    };

    try {
      const expectedPodIds = {
        twin: ['left', 'right'],
        stacked: ['upper', 'lower'],
        grand: ['upperLeft', 'lowerLeft', 'upperRight'],
      };
      for (const [lot, style] of [[101, 'twin'], [201, 'stacked'], [303, 'grand']]) {
        const eng = homeEngine();
        eng.PIXI = recPixi;
        eng.learnedSkills = ['nudgery_2'];
        eng.inv = { furniture_chair: 1 };
        homesFeature.restore(
          { apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot, label: `${lot} Froughtful Villa Apartments`, hall: 'Froughtful Villa Apartments' } },
          eng,
        );
        const built = homesFeature.homeScene('interior', eng);
        built.spawnTargets();
        built.enter();

        // Enter Decorate mode via pack place_furniture and ensure the Nudgery II grid is on.
        assert.equal(homesFeature.runPackVerb('furniture_chair', 'place_furniture', eng), true, `${style}: enters Decorate mode`);
        let grid = eng.entityLayer.children.find((ch) => ch.label === 'arrange-grid');
        if (!grid) {
          homesFeature.homeArrange('grid', eng);
          grid = eng.entityLayer.children.find((ch) => ch.label === 'arrange-grid');
        }
        assert.ok(grid, `${style}: arrange-grid drawn in Decorate mode`);

        const pods = bogAllPodBounds(style);
        assert.deepEqual(pods.map((p) => p.podId), expectedPodIds[style], `${style}: expected pods`);
        assert.equal(grid.regions?.length, pods.length, `${style}: draws one grid region per pod`);
        assert.deepEqual(grid.regions.map((r) => r.podId), expectedPodIds[style], `${style}: regions cover every pod`);

        // Verify every region matches its pod's exact world bounds.
        for (let i = 0; i < pods.length; i += 1) {
          const pod = pods[i];
          const reg = grid.regions[i];
          assert.equal(reg.left, pod.left + pod.x0, `${style}/${pod.podId}: left`);
          assert.equal(reg.right, pod.right + pod.x0, `${style}/${pod.podId}: right`);
          assert.equal(reg.top, pod.ceilingY + pod.y0, `${style}/${pod.podId}: top`);
          assert.equal(reg.bottom, pod.floorY + pod.y0, `${style}/${pod.podId}: bottom`);
          assert.ok(reg.xs.length >= 2 && reg.ys.length >= 2, `${style}/${pod.podId}: non-empty grid lines`);
        }

        // Every drawn segment stays strictly inside ONE of the pods (never spills into dark earth!).
        assert.equal(grid.moves.length, grid.lines.length);
        assert.ok(grid.moves.length > 0, `${style}: drew grid segments`);
        const podRects = pods.map((p) => ({
          l: p.left + p.x0,
          r: p.right + p.x0 + 1,
          t: p.ceilingY + p.y0,
          b: p.floorY + p.y0 + 1,
        }));
        for (let i = 0; i < grid.moves.length; i += 1) {
          const [x1, y1] = grid.moves[i];
          const [x2, y2] = grid.lines[i];
          const insideAnyPod = podRects.some((r) => x1 >= r.l && x1 <= r.r && x2 >= r.l && x2 <= r.r && y1 >= r.t && y1 <= r.b && y2 >= r.t && y2 <= r.b);
          assert.equal(insideAnyPod, true, `${style}: segment (${x1},${y1})->(${x2},${y2}) stays inside a pod (never in dark earth)`);
        }
      }
    } finally {
      if (prevStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = prevStorage;
    }
  });

  it('bogAllPodBounds, bogPodAt, and bogNearestPod map coordinates cleanly across all pods of twin, stacked, and grand', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const pods = bogAllPodBounds(style);
      assert.equal(pods.length, spec.pods.length, `${style}: one bounds row per pod`);
      const entrance = bogFurnitureBounds(style);
      assert.equal(pods.filter((p) => p.entrance).length, 1, `${style}: exactly one entrance pod`);
      assert.equal(pods.find((p) => p.entrance).podId, entrance.podId);
      assert.equal(pods.filter((p) => p.door).length, spec.door?.ceilingExit ? 0 : 1, `${style}: expected door count across pods`);

      for (const pod of pods) {
        assert.equal(pod.floorY, pod.roomFloorY);
        assert.equal(pod.ceilingY, pod.roomCeilingY);
        assert.equal(pod.width, pod.right - pod.left);
        assert.equal(pod.floorY + pod.y0, pod.worldFloorY);
        assert.equal(pod.ceilingY + pod.y0, pod.worldCeilingY);
        const cx = Math.round((pod.left + pod.right) / 2);
        const cy = Math.round((pod.ceilingY + pod.floorY) / 2);
        assert.equal(bogPodAt(style, cx, cy)?.podId, pod.podId, `${style}/${pod.podId}: center resolves via bogPodAt`);
        assert.equal(bogNearestPod(style, cx, cy)?.podId, pod.podId, `${style}/${pod.podId}: center resolves via bogNearestPod`);
      }
      // Point deep in cellar earth is outside bogPodAt.
      assert.equal(bogPodAt(style, 500, 950 - spec.y0), null, `${style}: cellar earth is outside all pods`);
    }
    // Verify specific non-entrance pod floor world heights & ladders:
    const twinLeft = bogAllPodBounds('twin').find((p) => p.podId === 'left');
    assert.equal(twinLeft.worldFloorY, 394);
    assert.equal(twinLeft.ladderX, 340 - bogStyleSpec('twin').x0);
    assert.equal(twinLeft.door, null);

    const stackedUpper = bogAllPodBounds('stacked').find((p) => p.podId === 'upper');
    assert.equal(stackedUpper.worldFloorY, 294);
    assert.equal(stackedUpper.ladderX, 680 - bogStyleSpec('stacked').x0);
    assert.equal(stackedUpper.door, null);

    const grandUL = bogAllPodBounds('grand').find((p) => p.podId === 'upperLeft');
    const grandLL = bogAllPodBounds('grand').find((p) => p.podId === 'lowerLeft');
    const grandUR = bogAllPodBounds('grand').find((p) => p.podId === 'upperRight');
    assert.equal(grandUL.worldFloorY, 294);
    assert.equal(grandLL.worldFloorY, 588);
    assert.equal(grandUR.worldFloorY, 304);
    assert.equal(grandUL.ladderX, 455 - bogStyleSpec('grand').x0);
    assert.equal(grandLL.ladderX, 455 - bogStyleSpec('grand').x0);
    assert.equal(grandUR.ladderX, 1240 - bogStyleSpec('grand').x0);
  });

  it('places floor, wall, ceiling, rug, tabletop, and tall glitchmas_tree in EVERY pod of twin, stacked, and grand with door/ladder clearance', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const pods = bogAllPodBounds(style);
      const state = normalizeHomeDecorState({
        place: 'apartment',
        bogLayout: style,
        starterKit: true,
        storage: {
          furniture_chair: 10,
          furniture_table: 10,
          furniture_tablelamp: 10,
          furniture_painting: 10,
          furniture_ceilinglamp: 10,
          furniture_rug: 10,
          glitchmas_tree: 10,
          bag_cabinet_bottletree_3_3: 10,
        },
      });

      for (const pod of pods) {
        const cx = Math.round((pod.left + pod.right) / 2);
        const midY = Math.round((pod.ceilingY + pod.floorY) / 2);

        // 1. Floor chair (dropped directly onto ladder or door -> nudged clear when possible!)
        const targetX = pod.door ? Math.round((pod.door.left + pod.door.right) / 2) : (pod.ladderX ?? cx);
        const chair = placeFurniture(state, {}, 'furniture_chair', { x: targetX, y: pod.floorY - 25 }).item;
        const chairHalf = Math.ceil(furnitureSize('furniture_chair').w / 2);
        assert.ok(chair.x - chairHalf >= pod.left && chair.x + chairHalf <= pod.right, `${style}/${pod.podId}: chair inside pod X`);
        assert.ok(chair.y >= pod.ceilingY && chair.y <= pod.floorY + 25, `${style}/${pod.podId}: chair seated on pod floor`);
        if (pod.door) {
          assert.equal(chair.x + chairHalf > pod.door.left && chair.x - chairHalf < pod.door.right, false, `${style}/${pod.podId}: chair clears door`);
        }
        if (pod.ladderX != null) {
          const lHalf = pod.ladderHalf || 29;
          assert.equal(chair.x + chairHalf > pod.ladderX - lHalf && chair.x - chairHalf < pod.ladderX + lHalf, false, `${style}/${pod.podId}: chair clears ladder hole`);
        }

        // 2. Wall painting
        const wall = placeFurniture(state, {}, 'furniture_painting', { x: cx, y: midY }).item;
        const wallSz = furnitureSize('furniture_painting');
        const wallHalf = Math.ceil(wallSz.w / 2);
        assert.ok(wall.x - wallHalf >= pod.left && wall.x + wallHalf <= pod.right, `${style}/${pod.podId}: wall painting inside pod X`);
        assert.ok(wall.y - wallSz.h >= pod.ceilingY, `${style}/${pod.podId}: wall painting below pod ceiling`);
        assert.ok(wall.y <= pod.floorY - INTERIOR.wallMarginBottom, `${style}/${pod.podId}: wall painting above pod floor`);

        // 3. Ceiling lamp
        const ceil = placeFurniture(state, {}, 'furniture_ceilinglamp', { x: cx, y: pod.ceilingY + 20 }).item;
        assert.equal(ceil.y, pod.ceilingY, `${style}/${pod.podId}: ceiling lamp hangs at pod ceiling ${pod.ceilingY}`);
        const ceilHalf = Math.ceil(furnitureSize('furniture_ceilinglamp').w / 2);
        assert.ok(ceil.x - ceilHalf >= pod.left && ceil.x + ceilHalf <= pod.right, `${style}/${pod.podId}: ceiling lamp inside pod X`);

        // 4. Rug
        const rug = placeFurniture(state, {}, 'furniture_rug', { x: pod.left + 120, y: pod.floorY }).item;
        assert.equal(Math.round(rug.y - pod.floorY), 24, `${style}/${pod.podId}: rug sits flush on this pod floor`);

        // 5. Tall floor item: glitchmas_tree (h = 243) fits comfortably inside EVERY pod & clears door!
        const tree = placeFurniture(state, {}, 'glitchmas_tree', { x: cx, y: pod.floorY - 60 }).item;
        const treeSz = furnitureSize('glitchmas_tree');
        const treeHalf = Math.ceil(treeSz.w / 2);
        assert.equal(treeSz.h, 243);
        assert.ok(tree.x - treeHalf >= pod.left && tree.x + treeHalf <= pod.right, `${style}/${pod.podId}: glitchmas_tree inside pod X`);
        assert.ok(tree.y <= pod.floorY + 24 && tree.y >= pod.floorY - 70, `${style}/${pod.podId}: glitchmas_tree stands on pod floor`);
        if (pod.floorY + 20 - pod.ceilingY >= treeSz.h) {
          assert.ok(tree.y - treeSz.h >= pod.ceilingY, `${style}/${pod.podId}: glitchmas_tree top fits under pod ceiling`);
        }
        if (pod.door) {
          assert.equal(tree.x + treeHalf > pod.door.left && tree.x - treeHalf < pod.door.right, false, `${style}/${pod.podId}: glitchmas_tree clears door`);
        }

        // 6. Tall Bottletree cabinet (h = 208, bookshelf-only) fits under EVERY pod ceiling!
        const cab = placeFurniture(state, {}, 'bag_cabinet_bottletree_3_3', { x: pod.left + 100, y: pod.floorY - 40 }).item;
        const cabSz = furnitureSize('bag_cabinet_bottletree_3_3');
        assert.ok(cab.y - cabSz.h >= pod.ceilingY, `${style}/${pod.podId}: tall cabinet fits under pod ceiling`);
      }

      // Idempotency: fitBogApartmentFurniture preserves EVERY valid multi-pod placement untouched!
      const before = state.placed.map((r) => ({ id: r.id, x: r.x, y: r.y, plat: r.plat }));
      assert.equal(fitBogApartmentFurniture(state, style), 0, `${style}: fitBogApartmentFurniture preserves all multi-pod placements`);
      assert.deepEqual(state.placed.map((r) => ({ id: r.id, x: r.x, y: r.y, plat: r.plat })), before);

      // Save/restore round-trip via normalizeHomeDecorState preserves EVERY pod's pieces at exact coords!
      const restored = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
      assert.deepEqual(restored.placed.map((r) => ({ id: r.id, x: r.x, y: r.y, plat: r.plat })), before, `${style}: save/restore preserves all multi-pod pieces`);
    }
  });

  it('supports tabletop riders, nudging, furniturePlatforms, and owner/visitor parity across stacked upper pod and grand lowerLeft pod', () => {
    // Stacked upper + lower pods at the same X: tabletop lamp lands on the upper table (not lower!) and platforms are built for upper pod!
    const state = normalizeHomeDecorState({
      place: 'apartment',
      bogLayout: 'stacked',
      starterKit: true,
      storage: { furniture_table: 2, furniture_tablelamp: 2, furniture_chair: 2 },
    });
    const [upper, lower] = bogAllPodBounds('stacked');
    const lowerTable = placeFurniture(state, {}, 'furniture_table', { x: 400, y: lower.floorY - 20 }).item;
    const upperTable = placeFurniture(state, {}, 'furniture_table', { x: 400, y: upper.floorY - 20 }).item;
    assert.ok(upperTable.y < 320 && lowerTable.y > 580, 'upper and lower tables stand on their own pod floors');

    const upperLamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: upperTable.x, y: upperTable.y - 60 }).item;
    assert.equal(upperLamp.on, upperTable.id, 'table lamp in stacked upper pod rests on upper table');
    assert.ok(upperLamp.y < upperTable.y, 'upper lamp sits atop upper table');

    // furniturePlatforms generates standable platforms for BOTH upper pod and lower pod tables!
    const specStacked = bogStyleSpec('stacked');
    const plats = furniturePlatforms(state, specStacked.x0, { bogStyle: 'stacked' });
    assert.ok(plats.some((l) => l.furnitureId === upperTable.id), 'stacked upper pod table gets standable furniturePlatforms');
    assert.ok(plats.some((l) => l.furnitureId === lowerTable.id), 'stacked lower pod table gets standable furniturePlatforms');

    // Nudging an upper-pod chair stays in the upper pod (never teleports downstairs!).
    const upperChair = placeFurniture(state, {}, 'furniture_chair', { x: 520, y: upper.floorY - 20 }).item;
    const chairYBefore = upperChair.y;
    const nudged = nudgeFurniture(state, upperChair.id, [1, 0], 5, { bogStyle: 'stacked' });
    assert.equal(nudged.ok, true);
    assert.equal(upperChair.y, chairYBefore, 'nudging upper-pod chair keeps it on upper pod floor');
    assert.equal(upperChair.x, 525);

    // Move an upper-pod chair x-only via moveFurniture: stays in upper pod!
    assert.equal(moveFurniture(state, upperChair.id, { x: 540 }).ok, true);
    assert.equal(upperChair.y, chairYBefore, 'x-only moveFurniture stays in upper pod');

    // Layout-switch survival: stacked -> grand -> twin -> stacked never drops any piece and always keeps every piece inside a valid pod!
    const totalCount = state.placed.length;
    for (const next of ['grand', 'twin', 'stacked']) {
      assert.equal(setBogApartmentLayout(state, next).ok, true);
      assert.equal(state.placed.length, totalCount, `layout switch to ${next} preserves all pieces`);
      for (const row of state.placed) {
        if (row.on) continue;
        const p = bogPodAt(next, row.x, row.y) || bogNearestPod(next, row.x, row.y);
        const half = Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2);
        assert.ok(row.x - half >= p.left - 1 && row.x + half <= p.right + 1, `after switch to ${next}, piece stays inside pod ${p.podId}`);
      }
    }

    // Owner bogApartmentScene and visitorHomeScene render multi-pod placed furniture at the EXACT SAME world coordinates!
    const multiState = normalizeHomeDecorState({
      place: 'apartment',
      bogLayout: 'grand',
      starterKit: true,
      storage: { furniture_chair: 3, glitchmas_tree: 1, furniture_painting: 1, furniture_ceilinglamp: 1 },
    });
    const [gUL, gLL, gUR] = bogAllPodBounds('grand');
    const cUL = placeFurniture(multiState, {}, 'furniture_chair', { x: gUL.left + 50, y: gUL.floorY - 20 }).item;
    const cLL = placeFurniture(multiState, {}, 'furniture_chair', { x: gLL.left + 80, y: gLL.floorY - 20 }).item;
    const tUR = placeFurniture(multiState, {}, 'glitchmas_tree', { x: gUR.left + 90, y: gUR.floorY - 40 }).item;
    const pLL = placeFurniture(multiState, {}, 'furniture_painting', { x: gLL.right - 90, y: gLL.floorY - 90 }).item;
    const lUL = placeFurniture(multiState, {}, 'furniture_ceilinglamp', { x: gUL.right - 60, y: gUL.ceilingY }).item;

    const ownerEng = homeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 303, label: '303 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: JSON.parse(JSON.stringify(multiState)),
      },
      ownerEng,
    );
    const ownerScene = homesFeature.homeScene('interior', ownerEng);
    ownerScene.spawnTargets();
    ownerScene.enter();
    const ownerViews = homesFeature._state().scene.furnitureViews;
    const grandSpec = bogStyleSpec('grand');

    const visEng = homeEngine();
    const visScene = visitorHomeScene(
      visEng,
      {
        owner: { id: 99, name: 'PodOwner' },
        apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 303 },
        homes: { apartment: JSON.parse(JSON.stringify(multiState)) },
      },
      'apartment',
    );
    const visPop = visScene.populate(visEng);
    assert.equal(visPop.roomX, grandSpec.x0);
    assert.equal(visPop.roomY, grandSpec.y0);
    assert.equal(visPop.pieces.length, multiState.placed.length);

    for (const orig of [cUL, cLL, tUR, pLL, lUL]) {
      const ov = ownerViews.get(orig.id);
      const vv = visPop.pieces.find((p) => p.item.id === orig.id);
      assert.ok(ov && vv, `piece ${orig.classTsid} rendered in both owner and visitor scenes`);
      assert.equal(ov.x, orig.x, `owner x matches stored x for ${orig.classTsid}`);
      assert.equal(ov.y, orig.y, `owner y matches stored y for ${orig.classTsid}`);
      assert.equal(vv.box.x, ov.x, `visitor x matches owner x for ${orig.classTsid}`);
      assert.equal(vv.box.y, ov.y, `visitor y matches owner y for ${orig.classTsid}`);
    }
    // Verify world floor alignment for lowerLeft chair (worldFloorY = 588) and upperLeft ceiling lamp (worldCeilingY = 84).
    assert.equal(lUL.y + grandSpec.y0, 84, 'grand upperLeft ceiling lamp sits at world ceiling y = 84');
    assert.ok(cLL.y + grandSpec.y0 >= 550 && cLL.y + grandSpec.y0 <= 590, 'grand lowerLeft chair sits on lowerLeft floor (world y ~ 588)');
  });

  it('gridFurnitureSpot resolves per-pod bogStyle origins (including non-entrance pods) without explicit decor.bogLayout, and drawArrangeGuides shifts lines & swapBox by y0', () => {
    const state = normalizeHomeDecorState({ place: 'apartment', starterKit: true });
    assert.equal(state.bogLayout, undefined);
    const grandRoom = placementRoom(state, 'grand');
    const snapped = gridFurnitureSpot(state, 'furniture_chair', { x: grandRoom.start + 13, y: 620, bogStyle: 'grand' }, 20);
    assert.equal(snapped.x, grandRoom.start + 20, 'snaps against grand entrance pod start instead of default 150');

    // Non-entrance pods snap against their own pod left & wall base!
    const stackedUpper = bogAllPodBounds('stacked').find((p) => p.podId === 'upper');
    const snappedUpper = gridFurnitureSpot(state, 'furniture_painting', { x: stackedUpper.left + 14, y: stackedUpper.floorY - 22 - 33, bogStyle: 'stacked' }, 20);
    assert.equal(snappedUpper.x, stackedUpper.left + 20, 'stacked upper pod snaps X to upper pod start');
    assert.equal(snappedUpper.y, stackedUpper.floorY - 22 - 40, 'stacked upper pod wall snaps Y to upper pod wall base');

    const twinLeft = bogAllPodBounds('twin').find((p) => p.podId === 'left');
    const snappedTwinLeft = gridFurnitureSpot(state, 'furniture_chair', { x: twinLeft.left + 14, y: twinLeft.floorY, bogStyle: 'twin' }, 25);
    assert.equal(snappedTwinLeft.x, twinLeft.left + 25, 'twin left pod snaps X to left pod start');

    const grandLL = bogAllPodBounds('grand').find((p) => p.podId === 'lowerLeft');
    const snappedGrandLL = gridFurnitureSpot(state, 'furniture_chair', { x: grandLL.left + 38, y: grandLL.floorY, bogStyle: 'grand' }, 25);
    assert.equal(snappedGrandLL.x, grandLL.left + 50, 'grand lowerLeft pod snaps X to lowerLeft pod start');

    class RecordingGraphics extends Display {
      constructor() {
        super();
        this.moves = [];
        this.lines = [];
        this.rects = [];
      }
      moveTo(x, y) { this.moves.push([x, y]); return this; }
      lineTo(x, y) { this.lines.push([x, y]); return this; }
      roundRect(x, y, w, h) { this.rects.push({ x, y, w, h }); return this; }
      stroke() { return this; }
      fill() { return this; }
    }
    const recPixi = { Graphics: RecordingGraphics };
    const layer = new Display();
    const spec = bogStyleSpec('grand'); // x0 = 470, y0 = -316
    const g = drawArrangeGuides(recPixi, layer, null, {
      lines: [
        { axis: 'x', at: 300, from: 400, to: 620, kind: 'center' },
        { axis: 'y', at: 500, from: 250, to: 400, kind: 'bottom' },
      ],
      x0: spec.x0,
      y0: spec.y0,
      swapBox: { x: 300 + spec.x0, y: 520 + spec.y0, w: 60, h: 100 },
    });
    assert.ok(g);
    assert.deepEqual(g.moves[0], [300 + spec.x0, 400 + spec.y0 - 12], 'vertical guide shifted by x0 and y0');
    assert.deepEqual(g.lines[0], [300 + spec.x0, 620 + spec.y0 + 12]);
    assert.deepEqual(g.moves[1], [250 + spec.x0 - 12, 500 + spec.y0], 'horizontal guide shifted by x0 and y0');
    assert.deepEqual(g.lines[1], [400 + spec.x0 + 12, 500 + spec.y0]);
    assert.equal(g.rects[0].x, 300 + spec.x0 - 6);
    assert.equal(g.rects[0].y, 520 + spec.y0 - 6, 'swapBox y aligned with roomY0()');

    // Source check: homes-feature.js passes bogStyle to placementRoom, uses bogAllPodBounds for per-pod grids, and adds roomY0() to swapBox.y.
    const homesSrc = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(homesSrc, /placementRoom\(decor,\s*bogStyle\)/, 'drawArrangeGridNow passes bogStyle to placementRoom');
    assert.match(homesSrc, /bogAllPodBounds\(bogStyle, decor\.bogFixtures\)/, 'drawArrangeGridNow builds per-pod grids across all pods');
    assert.match(homesSrc, /y:\s*sb\.y \+ \(swapRow \? roomY0\(\) : 0\)/, 'drawArrangeLive adds roomY0() to swapBox.y');
  });

  it('includes houseY/roomY vertical offset in seat, storage, snap-frame, and fireplace hitboxes on Twin (-124) and Grand (-316) Bog pods (owner & visitor)', () => {
    for (const { style, lot, expectedY0 } of [
      { style: 'twin', lot: 101, expectedY0: -124 },
      { style: 'grand', lot: 303, expectedY0: -316 },
    ]) {
      const spec = bogStyleSpec(style);
      assert.equal(spec.y0, expectedY0, `${style}: expected y0=${expectedY0}`);
      const entPod = bogAllPodBounds(style).find((p) => p.x0 === spec.x0 && p.y0 === spec.y0) || bogAllPodBounds(style)[0];
      const floorX = Math.round((entPod.left + entPod.right) / 2);
      const floorY = entPod.floorY;
      const wallY = Math.round((entPod.ceilingY + entPod.floorY) / 2);
      const placed = [
        { id: 101, classTsid: 'furniture_chair', slot: 'floor', x: floorX - 80, y: floorY, facingRight: true, z: 1, on: null, plat: 'chair' },
        { id: 102, classTsid: 'bag_furniture_cabinet', slot: 'floor', x: floorX + 80, y: floorY, facingRight: true, z: 2, on: null, plat: 'bookshelf' },
        { id: 103, classTsid: 'furniture_snap_frame', slot: 'wall', x: floorX, y: wallY, facingRight: true, z: 3, on: null, snap: 42 },
        { id: 104, classTsid: 'furniture_fireplace', slot: 'floor', x: floorX, y: floorY, facingRight: true, z: 4, on: null, plat: 'bookshelf' },
      ];

      // 1. Owner scene: all four interactive furniture features include houseY (spec.y0).
      const ownerEng = homeEngine();
      ownerEng.streetTsid = APARTMENT_TSID;
      let seatedPose = null;
      ownerEng.playerSeat = () => seatedPose;
      ownerEng.seatPlayer = (pose) => { seatedPose = pose; return true; };
      ownerEng.standPlayer = () => { seatedPose = null; };
      homesFeature.onStreetClear(ownerEng);
      homesFeature.onStreetEnter({}, { ...ownerEng, homeContext: () => ({ inHome: false }) });
      homesFeature.restore(
        {
          apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot, label: `${lot} Froughtful Villa Apartments`, hall: 'Froughtful Villa Apartments' },
          apartment: { place: 'apartment', bogLayout: style, starterKit: true, placed },
        },
        ownerEng,
      );
      const built = homesFeature.homeScene('interior', ownerEng);
      built.spawnTargets();
      built.enter();

      const stateNow = homesFeature._state();
      const byId = new Map(stateNow.decor.placed.map((p) => [p.id, p]));
      const chair = byId.get(101);
      const cabinet = byId.get(102);
      const frame = byId.get(103);
      const fireplace = byId.get(104);
      assert.ok(chair && cabinet && frame && fireplace, `${style}: all 4 pieces placed`);
      assert.equal(stateNow.scene.background.houseY, expectedY0, `${style}: scene background carries houseY`);

      seatsFeature.onTick(16, 1000, ownerEng);
      homeStorageFeature.onTick(16, 1000, ownerEng);
      snapFrameFeature.onTick(16, 1000, ownerEng);
      fireplaceFeature.onTick(16, 1000, ownerEng);

      const seatTarget = ownerEng.registered.find((t) => t.classId === 'home_seat' && t.state?.itemClass === 'furniture_chair');
      const cabTarget = ownerEng.registered.find((t) => t.classId === 'home_storage' && t.state?.uid === cabinet.id);
      const frameTarget = ownerEng.registered.find((t) => t.classId === 'snap_frame' && t.state?.uid === frame.id);
      const fireTarget = ownerEng.registered.find((t) => t.classId === 'home_fireplace' && t.state?.uid === fireplace.id);

      assert.ok(seatTarget, `${style} owner: seat target registered`);
      assert.ok(cabTarget, `${style} owner: cabinet target registered`);
      assert.ok(frameTarget, `${style} owner: snap-frame target registered`);
      assert.ok(fireTarget, `${style} owner: fireplace target registered`);

      assert.equal(seatTarget.sprite.y, Math.round(chair.y + expectedY0), `${style} owner: seat hitbox y includes houseY`);
      assert.equal(cabTarget.sprite.y, Math.round(cabinet.y + expectedY0), `${style} owner: storage hitbox y includes houseY`);
      assert.equal(frameTarget.sprite.y, Math.round(frame.y + expectedY0), `${style} owner: snap-frame hitbox y includes houseY`);
      assert.equal(fireTarget.sprite.y, Math.round(fireplace.y + expectedY0), `${style} owner: fireplace hitbox y includes houseY`);

      // Sitting on the chair places the avatar at the pod's world y (shifted by houseY, not +124/+316px below).
      assert.equal(seatsFeature.runVerb(seatTarget, 'seat_sit', ownerEng), true, `${style} owner: sit succeeds`);
      assert.ok(seatedPose, `${style} owner: player seated`);
      assert.ok(seatedPose.y < chair.y + expectedY0 && seatedPose.y > chair.y + expectedY0 - 120, `${style} owner: seated y (${seatedPose.y}) sits on chair at world y ${chair.y + expectedY0}`);

      seatsFeature.onStreetClear(ownerEng);
      homeStorageFeature.onStreetClear(ownerEng);
      snapFrameFeature.onStreetClear(ownerEng);
      fireplaceFeature.onStreetClear(ownerEng);

      // 2. Visitor scene: seat, storage (key holder), and snap-frame hitboxes include roomY / parent.y.
      const visEng = homeEngine();
      visEng.mode = 'multiplayer';
      visEng.streetTsid = 'MPH_9_APT';
      visEng.homeContext = () => ({ inHome: false, owned: false });
      let visSeat = null;
      visEng.playerSeat = () => visSeat;
      visEng.seatPlayer = (pose) => { visSeat = pose; return true; };
      visEng.standPlayer = () => { visSeat = null; };

      const visBuilt = visitorHomeScene(
        visEng,
        {
          owner: { id: 9, name: 'Ada' },
          apartment: { street: FROUGHTFUL_VILLA_TSID, lot },
          homes: { apartment: { place: 'apartment', bogLayout: style, starterKit: true, placed } },
        },
        'apartment',
      );
      const spots = visBuilt.populate(visEng);
      assert.equal(spots.roomY, expectedY0, `${style} visitor: spots.roomY equals ${expectedY0}`);

      const visitInfo = { owner: 9, name: 'Ada', room: 'apartment', floor: 0, key: true, spots };
      seatsFeature.homeStorageVisit(visitInfo, visEng);
      homeStorageFeature.homeStorageVisit(visitInfo, visEng);
      snapFrameFeature.snapFrameVisit(visitInfo, visEng);
      seatsFeature.onTick(16, 2000, visEng);
      homeStorageFeature.onTick(16, 2000, visEng);

      const vById = new Map(spots.pieces.map(({ item }) => [item.id, item]));
      const vChair = vById.get(101);
      const vCabinet = vById.get(102);
      const vFrame = vById.get(103);

      const vSeatTarget = visEng.registered.find((t) => t.classId === 'home_seat' && t.state?.itemClass === 'furniture_chair');
      const vCabTarget = visEng.registered.find((t) => t.classId === 'home_storage' && t.state?.uid === vCabinet.id);
      const vFrameTarget = visEng.registered.find((t) => t.classId === 'snap_frame' && t.state?.visitUid === vFrame.id);

      assert.ok(vSeatTarget, `${style} visitor: seat target registered`);
      assert.ok(vCabTarget, `${style} visitor: cabinet target registered`);
      assert.ok(vFrameTarget, `${style} visitor: snap-frame target registered`);

      assert.equal(vSeatTarget.sprite.y, Math.round(vChair.y + expectedY0), `${style} visitor: seat hitbox y includes roomY`);
      assert.equal(vCabTarget.sprite.y, Math.round(vCabinet.y + expectedY0), `${style} visitor: storage hitbox y includes roomY`);
      assert.equal(vFrameTarget.sprite.y, Math.round(vFrame.y + expectedY0), `${style} visitor: snap-frame hitbox y includes parent.y`);

      assert.equal(seatsFeature.runVerb(vSeatTarget, 'seat_sit', visEng), true, `${style} visitor: sit succeeds`);
      assert.ok(visSeat && visSeat.y < vChair.y + expectedY0 && visSeat.y > vChair.y + expectedY0 - 120, `${style} visitor: seated y (${visSeat?.y}) sits on chair at world y ${vChair.y + expectedY0}`);

      seatsFeature.onStreetClear(visEng);
      homeStorageFeature.onStreetClear(visEng);
      snapFrameFeature.onStreetClear(visEng);
    }
  });
});
