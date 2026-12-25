/**
 * Regression tests for Call 1 (#1411, #1414, #1423, I517):
 * - Part A: Removal of clunky post_wood_1 door posts across all 4 Bog Apartment layouts
 * - Part B: Built-in wall_shelf1 real placeable shelf surfaces (items, tabletop decor, lamps, trophies, platforms, settle)
 * - Part C: Free Decorate hide/show toggles for Bog stock fixtures (bogHideRugs, bogHideLights, bogHideLogs) + visitor parity
 * - Part D: 4th Roomy Ceiling-Ladder Bog Style ('loft' - Open Loft) + &homeapt=bog4 preview
 *
 * Run: node --test tests/bog-polish-and-loft-1411-1414-1423.test.js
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
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
const testPixi = new Proxy(
  {
    Container: FakeContainer,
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

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { setBogApartment } = await import('../public/js/apartment.js?v=c97b6d7a');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  BOG_APARTMENT_TEXT,
  BOG_DECO_SPRITES,
  BOG_STYLE_META,
  bogAllPodBounds,
  bogApartmentCeilingLines,
  bogApartmentClimbWalls,
  bogApartmentDoorSprite,
  bogApartmentFloorLines,
  bogApartmentHoleForeground,
  bogBuiltInShelves,
  bogStyleSpec,
  resolveBogStyle,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=e57387ae');
const {
  BOG_APARTMENT_LAYOUTS,
  BOG_STOCK_FIXTURES,
  fitBogApartmentFurniture,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  setBogApartmentLayout,
  snapPlacement,
  stackSurfaceAt,
  toggleBogStockFixture,
} = await import('../public/js/home-decor.js?v=1e6d1d0a');
const {
  BOG_CELLAR_BED,
  createBogCellarState,
  placementCheck,
} = await import('../public/js/home-cultivation.js?v=5e339cf7');
const { spriteWorldHitBox } = await import('../public/js/pick.js?v=2ce6fadc');
const { avatarHitBox, boxesTouch } = await import('../public/js/reach.js?v=1cb48301');
const { findClimbWallNear } = await import('../public/js/street-model.js?v=4ded635c');
const {
  homesFeature,
  settleStacksOntoFloor,
  visitorHomeScene,
} = await import('../public/js/features/homes-feature.js?v=8c8d4a87');

const ROOT = join(import.meta.dirname, '..');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function collectNodes(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collectNodes(c, out);
  return out;
}

function homeEngine({ params = {} } = {}) {
  const registered = [];
  const unregistered = [];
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
    unregister(t) {
      unregistered.push(t);
      const idx = registered.indexOf(t);
      if (idx >= 0) registered.splice(idx, 1);
    },
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    unregistered,
    data,
    get saves() { return saves; },
    get refreshes() { return refreshes; },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Part A (#1411 / #1467): Zero clunky post_wood_1 door posts across all 4 Bog layouts', () => {
  it('omits post_wood_1 from every pod across twin, stacked, grand, and loft while seating door_asset_bottletree_exit on the back-wall seam', () => {
    assert.equal(BOG_DECO_SPRITES.includes('post_wood_1'), false, 'post_wood_1 no longer referenced in BOG_DECO_SPRITES');
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      for (const pod of spec.pods) {
        assert.equal(
          pod.decor.some((d) => d.sprite === 'post_wood_1' || d.label === 'bog-post-left' || d.label === 'bog-post-right'),
          false,
          `${style}/${pod.id}: has no post_wood_1 door posts`,
        );
      }
      if (!spec.door.ceilingExit) {
        assert.equal(spec.door.sprite, 'door_asset_bottletree_exit', `${style}: uses front-facing door_asset_bottletree_exit`);
      }
    }
    assert.equal(bogStyleSpec('twin').door.y, 444);
    assert.equal(bogStyleSpec('stacked').door.y, 570);
    assert.equal(bogStyleSpec('grand').door.y, 266);
  });
});

describe('Part B (#1411): Built-in wall_shelf1 is a real placeable shelf surface', () => {
  it('exports bogBuiltInShelves with exact world & room-relative coords across all 4 layouts', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const shelves = bogBuiltInShelves(style);
      assert.ok(shelves.length >= 1, `${style}: exposes at least one built-in wall_shelf1`);
      for (const s of shelves) {
        const pod = spec.pods.find((p) => p.id === s.podId);
        assert.ok(pod, `${style}: shelf podId ${s.podId} exists`);
        const raw = pod.decor.find((d) => d.label === s.id && d.sprite === 'wall_shelf1');
        assert.ok(raw, `${style}: raw wall_shelf1 deco matches ${s.id}`);
        assert.equal(s.worldTop, Math.round(raw.y - raw.h * 0.72));
        assert.equal(s.worldLeft, Math.round(raw.x - raw.w / 2 + 8));
        assert.equal(s.worldRight, Math.round(raw.x + raw.w / 2 - 8));
        assert.equal(s.top, s.worldTop - spec.y0);
        assert.equal(s.left, s.worldLeft - spec.x0);
        assert.equal(s.right, s.worldRight - spec.x0);
      }
    }
  });

  it('stackSurfaceAt resolves built-in wall_shelf1 with on: null and builtInShelf id, honoring wallPieces: false', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const state = normalizeHomeDecorState({ place: 'apartment', bogLayout: style, starterKit: true });
      const shelf = bogBuiltInShelves(style)[0];
      const midX = Math.round((shelf.left + shelf.right) / 2);

      const hit = stackSurfaceAt(state, midX, shelf.top - 10, { bogStyle: style });
      assert.equal(hit.on, null, `${style}: built-in shelf never uses negative or string on`);
      assert.equal(hit.y, shelf.top, `${style}: lands on shelf room-relative top`);
      assert.equal(hit.builtInShelf, shelf.id, `${style}: reports builtInShelf id`);

      const noWall = stackSurfaceAt(state, midX, shelf.top - 10, { bogStyle: style, wallPieces: false });
      assert.equal(noWall.builtInShelf, undefined, `${style}: wallPieces: false skips built-in shelf`);
    }
  });

  it('snapPlacement, placeFurniture, moveFurniture, normalizeHomeDecorState, and fitBogApartmentFurniture support tabletop decor, lamps, and trophies on wall_shelf1', () => {
    const state = normalizeHomeDecorState({
      place: 'apartment',
      bogLayout: 'twin',
      starterKit: true,
      storage: {
        furniture_tabledeco: 1,
        furniture_tablelamp: 1,
        library_furniture_lamp: 1,
        trophy_gem: 1,
      },
    });
    const twinShelf = bogBuiltInShelves('twin')[0];
    const midX = Math.round((twinShelf.left + twinShelf.right) / 2);

    // 1. Tabletop decor, table lamp, library lamp, and trophy all snap onto built-in shelf with on: null & builtInShelf: true.
    for (const cls of ['furniture_tabledeco', 'furniture_tablelamp', 'library_furniture_lamp', 'trophy_gem']) {
      const snapped = snapPlacement(state, cls, { x: midX, y: twinShelf.top - 6, bogStyle: 'twin' });
      assert.equal(snapped.slot, 'floor', `${cls}: floor slot`);
      assert.equal(snapped.on, null, `${cls}: on stays null`);
      assert.equal(snapped.builtInShelf, true, `${cls}: marks builtInShelf: true`);
      assert.equal(snapped.y, twinShelf.top, `${cls}: snaps to shelf top`);
    }

    const deco = placeFurniture(state, {}, 'furniture_tabledeco', { x: midX - 20, y: twinShelf.top - 4 }).item;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: midX + 20, y: twinShelf.top - 4 }).item;
    const trophy = placeFurniture(state, {}, 'trophy_gem', { x: midX, y: twinShelf.top - 4 }).item;
    assert.equal(deco.builtInShelf, true);
    assert.equal(lamp.builtInShelf, true);
    assert.equal(trophy.builtInShelf, true);
    assert.equal(deco.on, null);
    assert.equal(deco.plat, undefined);

    // Round-trip through normalizeHomeDecorState preserves builtInShelf: true and keeps position idempotent.
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    for (const id of [deco.id, lamp.id, trophy.id]) {
      const row = reloaded.placed.find((r) => r.id === id);
      assert.equal(row.builtInShelf, true, `id ${id}: preserved on reload`);
      assert.equal(row.y, twinShelf.top, `id ${id}: stayed at shelf top`);
      assert.equal(row.on, null);
    }
    assert.equal(fitBogApartmentFurniture(reloaded, 'twin'), 0, 'idempotent fitBogApartmentFurniture on twin');

    // Moving off the shelf onto the pod floor clears builtInShelf cleanly.
    const twinRight = bogAllPodBounds('twin').find((p) => p.podId === 'right');
    assert.equal(moveFurniture(reloaded, lamp.id, { x: twinRight.left + 60, y: twinRight.floorY }).ok, true);
    const movedLamp = reloaded.placed.find((r) => r.id === lamp.id);
    assert.equal(movedLamp.builtInShelf, undefined, 'moving off built-in shelf clears builtInShelf');

    // Switching to 'stacked' where the pod (lower) has no built-in shelf clears builtInShelf and settles onto pod floor!
    assert.equal(setBogApartmentLayout(reloaded, 'stacked').ok, true);
    const migratedDeco = reloaded.placed.find((r) => r.id === deco.id);
    const stackedShelves = bogBuiltInShelves('stacked');
    const podAfter = bogAllPodBounds('stacked').find((p) => p.left <= migratedDeco.x && migratedDeco.x <= p.right && p.ceilingY <= migratedDeco.y && migratedDeco.y <= p.floorY + 32);
    assert.ok(podAfter, 'migrated deco landed inside a stacked pod');
    if (stackedShelves.some((s) => s.podId === podAfter.podId)) {
      assert.equal(migratedDeco.builtInShelf, true);
    } else {
      assert.equal(migratedDeco.builtInShelf, undefined, 'pod without built-in shelf clears builtInShelf');
      assert.ok(migratedDeco.y >= podAfter.floorY - 75 && migratedDeco.y <= podAfter.floorY + 45, 'settles onto pod floor');
    }
  });

  it('mounts item-only one-way shelf platforms (pc_perm: 0, item_perm: -1) and settles dropped stacks at exact worldTop on reload', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const eng = homeEngine();
      homesFeature.restore(
        {
          apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
          apartment: { place: 'apartment', bogLayout: style, starterKit: true },
        },
        eng,
      );
      const built = homesFeature.homeScene('interior', eng);
      const shelves = bogBuiltInShelves(style);
      const plats = built.background.platformsScreen.filter((p) => String(p.id || '').startsWith('bog-shelf-'));
      assert.equal(plats.length, shelves.length, `${style}: one item platform per built-in shelf`);
      for (let i = 0; i < shelves.length; i += 1) {
        const s = shelves[i];
        const p = plats[i];
        assert.equal(p.x1, s.worldLeft);
        assert.equal(p.x2, s.worldRight);
        assert.equal(p.y1, s.worldTop);
        assert.equal(p.y2, s.worldTop);
        assert.equal(p.pc_perm, 0, `${style}: does not block jumping avatars`);
        assert.equal(p.item_perm, -1, `${style}: holds dropped item stacks`);
        assert.equal(p.reachOpen, true, `${style}: does not block reach`);

        // A dropped stack resting on the built-in shelf stays cleanly at worldTop across settleStacksOntoFloor!
        const spec = bogStyleSpec(style);
        const rows = [{ id: 'st1', classTsid: 'apple', count: 2, x: Math.round((s.worldLeft + s.worldRight) / 2), y: s.worldTop, decor: true }];
        const moved = settleStacksOntoFloor(rows, built.background.platformsScreen, homesFeature._state().decor, spec.x0, spec.y0);
        assert.equal(moved, 0, `${style}: stack already at worldTop does not fall off shelf`);
        assert.equal(rows[0].y, s.worldTop);
      }
    }

    // Source check: homes-feature stackSpotAt passes bogStyle and shifts y by +roomY0(), and moveStack locks builtInShelf stacks.
    const src = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');
    const spotFn = src.slice(src.indexOf('function stackSpotAt('), src.indexOf('export const ROOF_DROP_EDGE'));
    assert.match(spotFn, /bogStyle.*roomY0\(\)/s, 'stackSpotAt shifts returned y by roomY0() in Bog Apartments');
    const mvFn = src.slice(src.indexOf('function moveStack('), src.indexOf('function shareOwnStack('));
    assert.match(mvFn, /Boolean\(target\.builtInShelf\)/, 'moveStack treats builtInShelf as owner-locked decor');
  });
});

describe('Part C: Free Decorate Hide/Show Toggles for Bog Stock Fixtures (rugs, lights, logs)', () => {
  it('toggleBogStockFixture and normalizeHomeDecorState persist bogHideRugs, bogHideLights, and bogHideLogs cleanly', () => {
    assert.deepEqual(BOG_STOCK_FIXTURES, { rugs: 'bogHideRugs', lights: 'bogHideLights', logs: 'bogHideLogs', sign: 'bogHideSign', shelves: 'bogHideShelves', charms: 'bogHideCharms' });

    const house = normalizeHomeDecorState({ layout: 'house' });
    assert.equal(toggleBogStockFixture(house, 'rugs').ok, false, 'refuses non-apartment room');

    const apt = normalizeHomeDecorState({ place: 'apartment', bogLayout: 'twin', starterKit: true });
    assert.equal(toggleBogStockFixture(apt, 'bogus').ok, false, 'refuses unknown kind');

    for (const [kind, key] of Object.entries(BOG_STOCK_FIXTURES)) {
      const r1 = toggleBogStockFixture(apt, kind);
      assert.equal(r1.ok, true);
      assert.equal(r1.hidden, true);
      assert.equal(apt[key], true);

      const rt1 = normalizeHomeDecorState(JSON.parse(JSON.stringify(apt)));
      assert.equal(rt1[key], true, `${key} persists through normalizeHomeDecorState`);

      const r2 = toggleBogStockFixture(apt, kind);
      assert.equal(r2.ok, true);
      assert.equal(r2.hidden, false);
      assert.equal(key in apt, false, `${key} deleted when shown`);

      const rt2 = normalizeHomeDecorState(JSON.parse(JSON.stringify(apt)));
      assert.equal(key in rt2, false, `${key} stays omitted when false`);
    }
  });

  it('hides/shows stock rugs, lanterns + switch/halos (keeping cellarGlow), and cellar logs live via redraw() and matches in visitor scenes', () => {
    const eng = homeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: { place: 'apartment', bogLayout: 'twin', starterKit: true },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    const findByPrefix = (root, prefix) => collectNodes(root).filter((n) => String(n.label || '').startsWith(prefix));

    // Initially all stock fixtures visible and apartment_switch registered.
    assert.ok(findByPrefix(built.background, 'bog-rug-').every((n) => n.visible !== false));
    assert.ok(findByPrefix(built.background, 'bog-lantern-').filter((n) => !n.label.includes('-light-')).every((n) => n.visible !== false));
    assert.ok(findByPrefix(built.background, 'bog-cellar-mound-').every((n) => n.visible !== false));
    assert.ok(collectNodes(built.background).some((n) => n.label === 'bog-switch-plate'));
    assert.ok(collectNodes(built.background).some((n) => n.label === 'bog-cellar-glow'));
    assert.equal(built.background.bulbOn, true);
    const initialSw = eng.registered.find((t) => t.classId === 'apartment_switch');
    assert.ok(initialSw, 'apartment_switch registered initially');

    // Toggle rugs off -> rug sprites hidden.
    assert.equal(homesFeature.toggleBogStockFixture('rugs', eng).hidden, true);
    assert.ok(findByPrefix(built.background, 'bog-rug-').every((n) => n.visible === false), 'stock rugs hidden');

    // Toggle logs off -> cellar mounds hidden.
    assert.equal(homesFeature.toggleBogStockFixture('logs', eng).hidden, true);
    assert.ok(findByPrefix(built.background, 'bog-cellar-mound-').every((n) => n.visible === false), 'cellar logs hidden');

    // Toggle lights off -> lanterns hidden, switch plate & halos removed, cellarGlow kept, switch unregistered & verbs guarded!
    assert.equal(homesFeature.toggleBogStockFixture('lights', eng).hidden, true);
    assert.ok(findByPrefix(built.background, 'bog-lantern-').filter((n) => !n.label.includes('-light-')).every((n) => n.visible === false), 'lantern sprites hidden');
    assert.equal(collectNodes(built.background).some((n) => n.label === 'bog-switch-plate'), false, 'switch plate omitted when hidden');
    assert.equal(findByPrefix(built.background, 'bog-lantern-light-').length, 0, 'lantern halos omitted when hidden');
    assert.ok(collectNodes(built.background).some((n) => n.label === 'bog-cellar-glow'), 'cellar bioluminescence preserved');
    assert.equal(built.background.bulbOn, false);
    assert.equal(eng.data.homeAptBulb, 'hidden');
    assert.equal(eng.registered.some((t) => t.classId === 'apartment_switch'), false, 'apartment_switch unregistered when lights hidden');
    assert.deepEqual(homesFeature.verbsFor(initialSw, eng), [], 'verbsFor guards hidden apartment_switch');
    assert.equal(homesFeature.runVerb(initialSw, 'apartment_light_toggle', eng), false, 'runVerb guards hidden apartment_switch');

    // Visitor parity: visitor sees hidden rugs, lights, and logs identically!
    const visEng = homeEngine();
    const visBuilt = visitorHomeScene(
      visEng,
      {
        owner: { id: 42, name: 'BogHost' },
        apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 },
        homes: {
          apartment: {
            place: 'apartment',
            bogLayout: 'twin',
            bogHideRugs: true,
            bogHideLights: true,
            bogHideLogs: true,
            starterKit: true,
          },
        },
      },
      'apartment',
    );
    assert.ok(findByPrefix(visBuilt.background, 'bog-rug-').every((n) => n.visible === false), 'visitor hides stock rugs');
    assert.ok(findByPrefix(visBuilt.background, 'bog-cellar-mound-').every((n) => n.visible === false), 'visitor hides cellar logs');
    assert.ok(findByPrefix(visBuilt.background, 'bog-lantern-').filter((n) => !n.label.includes('-light-')).every((n) => n.visible === false), 'visitor hides lanterns');
    assert.equal(collectNodes(visBuilt.background).some((n) => n.label === 'bog-switch-plate'), false, 'visitor omits switch plate');
    assert.ok(collectNodes(visBuilt.background).some((n) => n.label === 'bog-cellar-glow'), 'visitor keeps cellarGlow');

    // Toggle lights back on -> lanterns, switch plate, halos, and apartment_switch target restored!
    assert.equal(homesFeature.toggleBogStockFixture('lights', eng).hidden, false);
    assert.ok(findByPrefix(built.background, 'bog-lantern-').filter((n) => !n.label.includes('-light-')).every((n) => n.visible === true));
    assert.ok(collectNodes(built.background).some((n) => n.label === 'bog-switch-plate'));
    assert.ok(findByPrefix(built.background, 'bog-lantern-light-').length >= 1);
    assert.equal(built.background.bulbOn, true);
    assert.equal(eng.data.homeAptBulb, 'on');
    assert.equal(eng.registered.some((t) => t.classId === 'apartment_switch'), true, 'apartment_switch re-registered');

    // I581: one button in the banner; its list has a switch for each (tests/bog-builtins-list-i581.test.js).
    const src = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');
    const bannerBlock = src.slice(src.indexOf('  if (inBogApartment()) {\n    return [{'), src.indexOf('// Your treehouse: no Expand'));
    assert.match(bannerBlock, /label: FIXTURE_TEXT\.list,/);
    assert.equal(/[—–]/.test(bannerBlock), false, 'no em/en dashes in Bog fixture banner copy');
  });
});

describe('Part D (#1423 / I517): 4th Roomy Ceiling-Ladder Bog Style (loft - Open Loft)', () => {
  it('registers loft in styles, layouts, metadata, overrides, copy (no dashes), and CC0 assets', () => {
    // #1572: a fifth, Downstairs Den ('den'), follows the loft.
    assert.deepEqual(BOG_APARTMENT_STYLES, ['twin', 'stacked', 'grand', 'loft', 'den']);
    assert.deepEqual(BOG_APARTMENT_LAYOUTS, ['twin', 'stacked', 'grand', 'loft', 'den']);
    assert.equal(BOG_STYLE_META.loft.name, 'Open Loft');
    assert.equal(/[—–]/.test(BOG_STYLE_META.loft.desc), false, 'no em/en dashes in loft desc');
    assert.equal(/[—–]/.test(BOG_APARTMENT_TEXT.layoutNote), false, 'no em/en dashes in layoutNote');
    assert.match(BOG_APARTMENT_TEXT.layoutNote, /five/i, 'layoutNote reflects all five layouts');

    for (const ov of ['loft', 'canopy', 'bog4', '4']) {
      assert.equal(resolveBogStyle({}, { lot: 101 }, ov), 'loft', `override ${ov} -> loft`);
    }

    for (const sprite of BOG_DECO_SPRITES) {
      assert.equal(existsSync(join(ROOT, 'public/assets/decos/groddle', `${sprite}.webp`)), true, `missing asset ${sprite}.webp`);
    }
  });

  it('builds wide continuous floor, zero center door, split ceiling hatch ladder, reachable ceiling exit hitbox, and cellar clearance', () => {
    const spec = bogStyleSpec('loft');
    assert.equal(spec.floorY, 496);
    assert.equal(spec.x0, 140);
    assert.equal(spec.y0, -124);
    assert.equal(spec.cellarLadderX, 1240);
    assert.equal(spec.arriveX, 1165);
    assert.equal(spec.pods.length, 2);
    assert.deepEqual(spec.pods.map((p) => p.id), ['left', 'right']);
    assert.equal(spec.pods[0].floorY, 496);
    assert.equal(spec.pods[1].floorY, 496);

    // Continuous wide floor at y = 496, across both pods: call 182 (Austin 2026-12-20) stops its ends where the
    // left frame's opening ends (298) and at the right-hand ladder (1240), not at the inner walls (124..1316).
    const floors = bogApartmentFloorLines('loft');
    const mainFloor = floors.find((f) => f.id === 'home-floor');
    assert.ok(mainFloor);
    assert.equal(mainFloor.x1, 298);
    assert.equal(mainFloor.x2, 1240);
    assert.equal(mainFloor.y1, 496);
    assert.equal(mainFloor.y2, 496);

    // Zero center door lost from decorating bounds.
    const pods = bogAllPodBounds('loft');
    for (const p of pods) {
      assert.equal(p.door, null, `loft/${p.podId}: zero center door obstacle`);
    }

    // Extended right-side ladder shaft (x = 1240, yTop = 256, yBot = 855) with split ceiling at 1190..1290.
    const ladders = bogApartmentClimbWalls('loft');
    assert.equal(ladders.length, 1);
    assert.equal(ladders[0].x, 1240);
    assert.equal(ladders[0].yTop, 256);
    assert.equal(ladders[0].yBot, 855);
    assert.ok(findClimbWallNear(ladders, 1240, 855));
    assert.ok(findClimbWallNear(ladders, 1240, 496));
    assert.ok(findClimbWallNear(ladders, 1240, 256));

    const ceils = bogApartmentCeilingLines('loft');
    const blocksLadder = ceils.some((c) => c.x1 < 1240 && c.x2 > 1240);
    assert.equal(blocksLadder, false, 'right pod ceiling splits around x = 1240 so climbing never bumps');
    assert.ok(ceils.some((c) => c.x2 === 1190), 'left side of split ceiling ends at 1190');
    assert.ok(ceils.some((c) => c.x1 === 1290), 'right side of split ceiling starts at 1290');

    // Cellar ladder x = 1240 clears starter cellar garden (540) and patches (855, 1085).
    setActiveBogStyle('loft');
    const cellar = createBogCellarState();
    for (const item of cellar.items) {
      assert.ok(Math.abs(item.rx - 1240) > 100, `starter cellar item ${item.protoClass}@${item.rx} clears ladder at 1240`);
    }
    assert.equal(placementCheck(cellar, 'proto_dullite_rock', 1240).ok, false, 'cellar ladder foot at 1240 protected');

    // Ceiling exit door sprite & hit box reach down onto upper rungs so climbing up makes Leave reachable via click & Enter.
    assert.equal(spec.door.ceilingExit, true);
    const texDeps = {
      textureFromUrl: () => FakeTexture.EMPTY,
      decoUrl: (s) => `/assets/decos/groddle/${s}.webp`,
      anchorBottomCentre: () => {},
      isLoaded: () => true,
      onLoaded: () => {},
    };
    const doorSpr = bogApartmentDoorSprite({ PIXI: testPixi }, texDeps, 'loft');
    assert.equal(doorSpr.label, 'bog-apartment-door');
    assert.equal(doorSpr._worldHitW, 120);
    assert.equal(doorSpr._worldHitH, 164);
    assert.equal(doorSpr._worldHitBelow, 110);
    const doorBox = spriteWorldHitBox(doorSpr, 0);
    assert.ok(boxesTouch(avatarHitBox(1240, 256), doorBox), 'avatar at top of ladder (y=256) touches ceiling exit hatch');
    assert.ok(boxesTouch(avatarHitBox(1240, 300), doorBox), 'avatar on upper rungs (y=300) touches ceiling exit hatch');
    assert.equal(boxesTouch(avatarHitBox(1240, 496), doorBox), false, 'avatar standing on main floor does not accidentally trigger ceiling hatch');

    // Foreground overlay renders ceiling hatch rim/apron above climbing avatars.
    const fg = bogApartmentHoleForeground({ PIXI: testPixi }, texDeps, 'loft');
    const fgLabels = collectNodes(fg).map((n) => n.label).filter(Boolean);
    assert.ok(fgLabels.includes('bog-ceiling-hatch-apron'), 'ceiling hatch apron mounted in foreground');
    assert.ok(fgLabels.includes('bog-ceiling-hatch-cover'), 'ceiling hatch cover mounted in foreground');
  });

  it('migrates furniture cleanly into/out of loft via setBogApartmentLayout and previews loft via &homeapt=bog4', () => {
    const state = normalizeHomeDecorState({
      place: 'apartment',
      bogLayout: 'twin',
      starterKit: true,
      storage: { furniture_chair: 2, furniture_table: 1, furniture_tabledeco: 1, furniture_ceilinglamp: 1 },
    });
    const twinRight = bogAllPodBounds('twin').find((p) => p.podId === 'right');
    const twinShelf = bogBuiltInShelves('twin')[0];
    placeFurniture(state, {}, 'furniture_chair', { x: twinRight.left + 60, y: twinRight.floorY });
    placeFurniture(state, {}, 'furniture_table', { x: twinRight.right - 90, y: twinRight.floorY });
    placeFurniture(state, {}, 'furniture_tabledeco', { x: Math.round((twinShelf.left + twinShelf.right) / 2), y: twinShelf.top - 4 });
    placeFurniture(state, {}, 'furniture_ceilinglamp', { x: twinRight.left + 120, y: twinRight.ceilingY });

    assert.equal(setBogApartmentLayout(state, 'loft').ok, true);
    assert.equal(state.bogLayout, 'loft');
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(reloaded.bogLayout, 'loft');
    assert.equal(reloaded.placed.length, 4);
    assert.equal(fitBogApartmentFurniture(reloaded, 'loft'), 0, 'loft placements stay idempotent');

    // Switch back out to grand and verify zero lost pieces.
    assert.equal(setBogApartmentLayout(reloaded, 'grand').ok, true);
    assert.equal(reloaded.placed.length, 4);

    // &homeapt=bog4 preview dispatches straight to 'loft'.
    const eng = homeEngine({ params: { homeapt: 'bog4' } });
    homesFeature.restore({}, eng);
    const built = homesFeature.homeScene('interior', eng);
    assert.equal(built.bogApartment, true);
    assert.equal(built.bogStyle, 'loft');
    assert.equal(built.background.bogStyle, 'loft');
  });
});
