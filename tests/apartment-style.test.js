/**
 * Your apartment's walls, floor and ceiling (Austin 2026-12-01, player request #854: "Will we be
 * able to remodel (fully decorate) them?"). Glitch's apartments had no Decorate (location.js
 * 2699-2707); ours (inventions: apartment-room-styles). The room is rebuilt from segments as a house
 * room is (js/apartment-style.js apartmentRoom), the default Apt Suite look cut from Tiny Speck's
 * apartment_room art (tools/apartment-style/build.mjs), and the choice is the apartment's own:
 * it never changes the house, and the house's never changes it.
 *
 * Run: node --test tests/apartment-style.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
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

const style = await import('../public/js/apartment-style.js?v=6ccc40d5');
const { APT_STYLE, APT_LOOK, APT_PIECE_DIR, APT_DOOR, aptPieceCrops, aptStrips, aptY, apartmentRoom, aptSwatchUrl, isAptTexture } = style;
const { APARTMENT, apartmentDecorSeed } = await import('../public/js/apartment.js?v=9acdc1e8');
const { createHomeDecorState, listTextures, normalizeHomeDecorState, setHomeTexture, textureConfig } = await import('../public/js/home-decor.js?v=46c80b97');
const { surfaceAt, wallTargetAt } = await import('../public/js/home-wallpaper.js?v=060cf920');
const { homesFeature, visitorHomeScene, decorTabsFor } = await import('../public/js/features/homes-feature.js?v=1ec55292');

const root = join(import.meta.dirname, '..');
const GT2 = 'GDOBRNDMU2V2Q34';
const AT = { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function homeEngine() {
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
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('the apartment keeps a style of its own (home-decor.js, place apartment)', () => {
  it('a new apartment is Apt Suite: the art\'s plaster, flagstones and ceiling', () => {
    const apt = createHomeDecorState(apartmentDecorSeed());
    assert.equal(apt.place, 'apartment');
    assert.equal(apt.look, APT_LOOK);
    assert.deepEqual([apt.wall, apt.floor, apt.ceiling], [APT_STYLE.wall, APT_STYLE.floor, APT_STYLE.ceiling]);
    assert.deepEqual(apt.walls, Array(7).fill(APT_STYLE.wall));
  });

  it('an apartment saved before styles (the house\'s starter keys, never shown) reads as Apt Suite; a chosen style reads back', () => {
    const old = { placed: [], wall: 'grey_unfinished', walls: Array(7).fill('grey_unfinished'), floor: 'starter_crappy', ceiling: 'starter_crappy_ceiling', wallSegments: 7 };
    const read = normalizeHomeDecorState({ ...old, ...apartmentDecorSeed() });
    assert.deepEqual([read.wall, read.floor, read.ceiling, read.walls[3]], [APT_STYLE.wall, APT_STYLE.floor, APT_STYLE.ceiling, APT_STYLE.wall]);
    const chosen = normalizeHomeDecorState({ ...old, look: APT_LOOK, wall: 'red_brick', walls: [...Array(6).fill('red_brick'), APT_STYLE.wall], floor: 'woodpanel', ...apartmentDecorSeed() });
    assert.equal(chosen.walls[2], 'red_brick');
    assert.equal(chosen.walls[6], APT_STYLE.wall, 'a segment left plaster stays plaster');
    assert.equal(chosen.floor, 'woodpanel');
    assert.equal(chosen.ceiling, 'starter_crappy_ceiling', 'a house ceiling key chosen in the apartment stays');
  });

  it('every house swatch is offered in the apartment, free, with Apt Suite\'s first; the house never sees Apt Suite\'s', () => {
    for (const kind of ['wall', 'floor', 'ceiling']) {
      const house = listTextures(kind);
      const apt = listTextures(kind, { place: 'apartment' });
      assert.equal(apt[0].key, APT_STYLE[kind]);
      assert.equal(apt.length, house.length + 1);
      assert.ok(!house.some((row) => isAptTexture(kind, row.key)));
      assert.ok(aptSwatchUrl(kind, APT_STYLE[kind]).startsWith(APT_PIECE_DIR));
      assert.ok(!textureConfig(kind, APT_STYLE[kind]).costCredits, 'free');
    }
    const houseDecor = createHomeDecorState({});
    assert.equal(setHomeTexture(houseDecor, 'wall', APT_STYLE.wall).ok, false, 'Apt Suite plaster is the apartment\'s without Tier 4 Lab unlock');
    assert.equal(normalizeHomeDecorState({ wall: APT_STYLE.wall, floor: APT_STYLE.floor }).wall, APT_STYLE.wall, 'saved Tier 4 cross-place Apt Suite persists on load');
    const apt = createHomeDecorState(apartmentDecorSeed());
    assert.equal(setHomeTexture(apt, 'wall', 'red_brick', { segment: 3 }).ok, true);
    assert.equal(setHomeTexture(apt, 'floor', 'woodpanel').ok, true);
    assert.equal(setHomeTexture(apt, 'wall', APT_STYLE.wall, { segment: 3 }).ok, true, 'back to plaster');
  });

  it('solo: the apartment\'s choice never changes the house, and the house\'s never the apartment (one save, two places)', () => {
    const eng = homeEngine();
    homesFeature.restore({ decor: { wall: 'red_brick', floor: 'woodpanel', storage: {} }, apartment: { look: APT_LOOK, wall: 'blue_stripes', floor: 'marble_floor', ceiling: 'wood', placed: [] }, apartmentAt: AT }, eng);
    const s = homesFeature._state();
    assert.equal(s.houseDecor.wall, 'red_brick');
    assert.equal(s.aptDecor.wall, 'blue_stripes');
    setHomeTexture(s.aptDecor, 'wall', 'navy_stucco');
    setHomeTexture(s.houseDecor, 'floor', 'moss');
    const saved = homesFeature.save();
    assert.equal(saved.decor.wall, 'red_brick');
    assert.equal(saved.decor.floor, 'moss');
    assert.equal(saved.apartment.wall, 'navy_stucco');
    assert.equal(saved.apartment.floor, 'marble_floor');
    assert.equal(saved.apartment.look, APT_LOOK, 'the look version rides with the apartment (online: the site sends homes.apartment whole)');
    homesFeature.restore(JSON.parse(JSON.stringify(saved)), eng);
    assert.equal(homesFeature._state().aptDecor.wall, 'navy_stucco');
    assert.equal(homesFeature._state().houseDecor.wall, 'red_brick');
  });
});

describe('the room rebuilt from segments on the art\'s bands (apartment-style.js apartmentRoom)', () => {
  it('maps the house room\'s bands onto the art\'s: frame, ceiling, back wall, floor', () => {
    assert.equal(aptY(205), 132);
    assert.equal(aptY(255), 203);
    assert.equal(aptY(555), 563);
    assert.equal(aptY(663), 708);
    // An end wall (205..663) crosses three bands: three strips, end to end.
    const strips = aptStrips(205, 458);
    assert.deepEqual(strips.map((s) => [Math.round(s.y), Math.round(s.y + s.h)]), [[132, 203], [203, 563], [563, 708]]);
    assert.deepEqual(strips.map((s) => [+s.sy0.toFixed(3), +s.sy1.toFixed(3)]), [[0, 0.109], [0.109, 0.764], [0.764, 1]]);
    // The ceiling tile's top under the frame is the art's (the frame stays the art's).
    assert.equal(Math.round(aptStrips(192, 63)[0].y), 132);
  });

  it('Apt Suite is the art\'s own segments; a house paper is the house\'s pieces, with its shadows and an end frame', () => {
    const plain = apartmentRoom(createHomeDecorState(apartmentDecorSeed()));
    assert.ok(plain.pieces.every((p) => p.apt), 'only Apt Suite pieces');
    assert.equal(plain.pieces.length, 21, 'seven floor, seven ceiling, seven wall segments');
    assert.equal(plain.rightClosed, false);
    const apt = createHomeDecorState(apartmentDecorSeed());
    setHomeTexture(apt, 'wall', 'red_brick');
    setHomeTexture(apt, 'floor', 'woodpanel');
    const room = apartmentRoom(apt);
    const walls = room.pieces.filter((p) => p.layer === 'wall');
    assert.ok(walls.every((p) => !p.apt && /^red_brick_/.test(p.piece)), walls.map((p) => p.piece).join());
    const back = walls.find((p) => p.segment === 3);
    assert.deepEqual([Math.round(back.strips[0].y), Math.round(back.strips.at(-1).y + back.strips.at(-1).h)], [203, 563]);
    assert.ok(room.pieces.some((p) => p.piece === 'wallpaper_back_shadow_tile'));
    assert.equal(room.pieces.filter((p) => p.layer === 'frame_v').length, 1);
    assert.ok(room.pieces.filter((p) => p.target === 'ceiling').every((p) => p.apt), 'the ceiling stays the art\'s');
    assert.equal(room.rightClosed, true);
    // One segment papered, the rest plaster.
    const one = createHomeDecorState(apartmentDecorSeed());
    setHomeTexture(one, 'wall', 'red_brick', { segment: 2 });
    assert.deepEqual(apartmentRoom(one).pieces.filter((p) => p.layer === 'wall' && !p.apt).map((p) => p.segment), [2]);
  });

  it('stamping finds the walls, floor and ceiling where the art draws them', () => {
    const room = apartmentRoom(createHomeDecorState(apartmentDecorSeed()));
    assert.equal(surfaceAt(room, 500, 640), 'floor');
    assert.equal(surfaceAt(room, 500, 170), 'ceiling');
    assert.deepEqual([wallTargetAt(room, 525, 380).segment, wallTargetAt(room, 525, 380).center], [3, true]);
    assert.equal(wallTargetAt(room, 75, 400).segment, 0, 'the left end wall');
  });

  it('ships every Apt Suite piece the room draws (2x and 3x; the swatches 2x), as tools/apartment-style/build.mjs planned them', () => {
    const plan = JSON.parse(readFileSync(join(root, 'tools/apartment-style/plan.json'), 'utf8'));
    const sha16 = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);
    for (const crop of aptPieceCrops()) {
      for (const scale of crop.swatch ? [2] : [2, 3]) {
        const file = join(root, 'public', `${APT_PIECE_DIR}${crop.piece}@${scale}x.webp`);
        assert.ok(existsSync(file), file);
        assert.equal(sha16(file), plan.files[`${crop.piece}@${scale}x.webp`], `${crop.piece}@${scale}x`);
      }
    }
    assert.equal(APT_DOOR.poly.length % 2, 0);
  });
});

describe('in the game: Decorate\'s swatch tabs, your apartment drawn in your style, a visitor sees it', () => {
  it('your apartment\'s Decorate has the Walls, Floors and Ceilings tabs, as the house\'s', () => {
    assert.deepEqual(decorTabsFor({ apartment: true }).map(([id]) => id), ['pack', 'furniture', 'wall', 'floor', 'ceiling']);
  });

  it('your apartment\'s room is drawn from its style; the balcony and the art stay', () => {
    homesFeature.restore({ apartment: { look: APT_LOOK, wall: 'red_brick', walls: Array(7).fill('red_brick'), floor: 'woodpanel', placed: [] }, apartmentAt: AT }, homeEngine());
    const bg = homesFeature.homeScene('interior', homeEngine()).background;
    assert.ok(bg.children.some((c) => c.label === 'apartment-room'), 'the art (its balcony) stays behind');
    assert.match(bg.aptRoom.summary, /^red_brick,.*\|woodpanel\|apt_suite_ceiling$/);
    assert.ok(bg.room.walls.length === 7 && bg.room.floor.y === 563, 'the stamping targets on the art\'s bands');
  });

  it('a visitor sees the owner\'s style (the owner\'s save, homes.apartment)', () => {
    const view = {
      owner: { id: 7, name: 'Ada' },
      home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [], wall: 'bacon' }, cult: { items: [] }, apartment: { look: APT_LOOK, wall: 'blue_stripes', walls: Array(7).fill('blue_stripes'), floor: 'marble_floor', ceiling: 'wood', placed: [] } },
      key: true,
      inside: true,
      pass: { token: 'pass.sig', expiresIn: 1800 },
    };
    const built = visitorHomeScene(homeEngine(), view, 'apartment');
    assert.match(built.background.aptRoom.summary, /^blue_stripes,.*\|marble_floor\|wood$/);
    // An owner from before styles: Apt Suite, whatever starter keys the old save carries.
    const old = visitorHomeScene(homeEngine(), { ...view, homes: { ...view.homes, apartment: { wall: 'grey_unfinished', floor: 'starter_crappy', placed: [] } } }, 'apartment');
    assert.match(old.background.aptRoom.summary, /^apt_suite,.*\|apt_suite_floor\|apt_suite_ceiling$/);
  });
});
