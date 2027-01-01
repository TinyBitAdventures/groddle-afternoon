/**
 * #790 (round 2, Austin 2026-11-28: "Quarter lots get house lines too") with #775 (Calls 28 Nov: a
 * claimed lot keeps its own house, as Glitch's inc_pols.js pols_buyHouse / pols_setOwner 65-123): a
 * claimed quarter lot stands the lines of the house the lot itself draws, never the owner's
 * home-street house. lotView takes the picture and the lines from one value (quarter-feature.js
 * lotHouse): a chassis house brings its style's plats (items/catalog_furniture.js furniture_chassis
 * 3334-3523, home-house.js houseLines), which hold players and, but for the Frog House's tongue
 * stairs, things let go over them; a door-deco house (every lot on every block today: Tiny Speck's
 * meadow houses) adds none. The quarter templates are lost, so this is our reading
 * (tools/inventions/inventions.json quarter-house-lines).
 * #807 (Austin 2026-11-29): a claimed lot draws its owner's home-street house by default, and stands
 * that house's lines; the lot's own house (and its lines) is the owner's "plain" look.
 * Run: node --test tests/quarter-house-lines-790.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QUARTER_BLOCKS, QUARTER_TSID, quarterOfStreet } from '../public/js/quarter.js?v=9277bcdc';
import { LOT_HOUSE_ROOFS } from '../public/js/lot-houses.js?v=7cf712c4';
import { houseLines } from '../public/js/home-house.js?v=3beb44b2';
import { platformsScreen } from '../public/js/street-model.js?v=df7f514c';
import { settleStackY } from '../public/js/walk-surface.js?v=f6454e7e';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=256ba8e8';
import { QUARTER_HOUSE_LINE_PREFIX, lotHouse, lotHouseLines, quarterFeature, _resetQuarter, setLotHouseShown } from '../public/js/features/quarter-feature.js?v=b5208033';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const readStreet = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const block = readStreet(QUARTER_TSID);
const FIREBOG = { chassis: 'firebog', config: {}, facingRight: false };
const FROG = { chassis: 'frog', config: {}, facingRight: false };
const COTTAGE = { chassis: 'cottage', config: {}, facingRight: false };

/** The block with lot 1105 laid with a chassis house (no block lays one today). */
function blockWith(house) {
  const b = structuredClone(block);
  b.quarter.lots = b.quarter.lots.map((l) => (l.lot === 1105 ? { ...l, house } : l));
  return b;
}

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

/** The owner's own home-street house is `home`; the lot's is whatever the block lays. */
function fakeEngine(street = block, home = FIREBOG) {
  const targets = new Set();
  return {
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: street.tsid,
    street,
    platforms: platformsScreen(street),
    pc: { name: 'Ur', currants: 100000 }, // enough for a lot (2026-11-30: lots cost currants)
    setData() {},
    param: () => null,
    save() {},
    toast() {},
    pushActivity() {},
    homeContext: () => ({ owned: true, style: home.chassis, house: home }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}

// #1008: the block's flat-roofed lots stand their roofs too, so a test reads one lot's lines (1105, a pitched medium house).
const houseLinesIn = (engine, lot = 1105) => engine.platforms.filter((l) => String(l.id).startsWith(`${QUARTER_HOUSE_LINE_PREFIX}${lot}-`));
const otherLines = (engine) => engine.platforms.filter((l) => !String(l.id).startsWith(QUARTER_HOUSE_LINE_PREFIX)).length;
const lotTarget = (engine, n = 1105) => [...engine.targets].find((t) => t.quarterLot === n);
/** Lot `n` in the street's screen space, as quarter-feature draws it. */
const spotOf = (street, n = 1105) => {
  const at = street.quarter.lots.find((s) => s.lot === n);
  return { ...at, x: at.x - street.bounds.l, y: at.y - street.bounds.t };
};
const mid = (l) => Math.round((l.x1 + l.x2) / 2);

function jumpOn(lines, x, floor) {
  const body = { x, y: floor, vx: 0, vy: JUMP_SPEED, onGround: false };
  const ground = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: floor });
  for (let i = 0; i < 120; i += 1) {
    steerBody(body, 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 8000, ground });
  }
  return body;
}

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('#790 + #775 a claimed quarter lot stands the lines of the house it draws', () => {
  it('lotHouse is the lot\'s own house: its door deco, or the chassis the block lays there', () => {
    const deco = spotOf(block);
    assert.deepEqual(lotHouse(deco), { sprite: deco.sprite, house: null });
    // A door deco stands only its roof (#1008 flat; I367 pitched, as this medium meadow house).
    assert.ok(lotHouseLines(deco).length > 0 && lotHouseLines(deco).every((l) => l.roof === true));
    const laid = spotOf(blockWith(FIREBOG));
    assert.deepEqual(lotHouse(laid).house, FIREBOG);
    const got = lotHouseLines(laid);
    const home = houseLines(FIREBOG, laid.x, laid.y);
    assert.equal(got.length, 5);
    assert.deepEqual(got.map(({ id, ...l }) => l), home.map(({ id, ...l }) => l));
    assert.ok(got.every((l) => l.id.startsWith(`${QUARTER_HOUSE_LINE_PREFIX}1105-`)));
    assert.ok(lotHouseLines(spotOf(blockWith(COTTAGE))).every((l) => l.roof === true), 'the Groddle Cottage has its roof (W385)');
  });

  it('every lot on every quarter block today draws a door-deco house (meadow or Alakol): only its roof stands lines (#1008 flat, I367 pitched)', () => {
    // House-lot blocks; apartment floors and Bog Apartments (FV) are door-only (tests/apartments.test.js).
    for (const b of QUARTER_BLOCKS.filter((x) => (x.template || x.compose) && quarterOfStreet(x.tsid)?.style !== 'apartment')) {
      const street = readStreet(b.tsid);
      assert.equal(street.quarter.lots.length, (b.nums || []).length || 10, b.tsid);
      for (const at of street.quarter.lots) {
        const spot = spotOf(street, at.lot);
        assert.match(spot.sprite, /^door_asset_(house_(small|medium|large)_0[1-5]|alakol_[1-5])$/, `${b.tsid} ${at.lot}`);
        assert.equal(lotHouse(spot).house, null);
        const roof = lotHouseLines(spot);
        const flat = LOT_HOUSE_ROOFS[spot.sprite];
        if (flat) assert.equal(roof.length, flat.length, `${b.tsid} ${at.lot} ${spot.sprite}`);
        else assert.ok(roof.length > 1 && roof.some((l) => l.y1 !== l.y2), `${b.tsid} ${at.lot} ${spot.sprite}: a pitched roof's slopes`);
        assert.ok(roof.every((l) => Math.max(l.y1, l.y2) < spot.y - (flat ? 0.6 : 0.5) * spot.h && l.item_perm === 0 && l.roof === true), `${b.tsid} ${at.lot}: a roof line`);
      }
    }
  });

  it('#807: a claimed meadow lot stands its owner\'s Firebog House lines, its own roof once its own house is their style', () => {
    const engine = fakeEngine(block, FIREBOG);
    const before = otherLines(engine);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(quarterFeature.runVerb(lotTarget(engine), 'quarter_claim', engine), true);
    assert.deepEqual(houseLinesIn(engine), lotHouseLines(spotOf(block), { house: FIREBOG }));
    assert.equal(setLotHouseShown(engine, true), true);
    quarterFeature.onStreetEnter(block, engine);
    // I367: the lot's own pitched meadow house stands its roof (none until then).
    assert.deepEqual(houseLinesIn(engine), lotHouseLines(spotOf(block)));
    assert.equal(otherLines(engine), before);
  });

  it('a lot laid with a Firebog House: claimed, a player stands on its step and porch and a stack rests on the porch', () => {
    const street = blockWith(FIREBOG);
    // The owner's own house is a Cottage (its roof alone, W385): the porch comes from the lot's house.
    const engine = fakeEngine(street, COTTAGE);
    const before = otherLines(engine);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(street, engine);
    // #1008: what a player sees holds them, for sale too (the laid Firebog House's 5 lines).
    assert.equal(houseLinesIn(engine).length, 5, 'For Sale: the house it draws stands its lines');
    const drawn = lotTarget(engine).sprite;
    assert.ok(drawn.children.some((c) => c.houseLayer), 'the lot draws the chassis house');
    assert.equal(quarterFeature.runVerb(lotTarget(engine), 'quarter_claim', engine), true);
    // #807: the owner's Cottage (its roof, W385); picked as their style, the lot's own Firebog House (house1205).
    assert.ok(houseLinesIn(engine).length > 0 && houseLinesIn(engine).every((l) => l.roof === true));
    assert.equal(setLotHouseShown(engine, true), true);
    quarterFeature.onStreetEnter(street, engine);
    const spot = spotOf(street);
    const lines = houseLinesIn(engine);
    assert.deepEqual(lines, lotHouseLines(spot));
    const [step, porch] = lines;
    const onStep = jumpOn(engine.platforms, mid(step), spot.y);
    assert.ok(onStep.onGround && Math.abs(onStep.y - (spot.y - 60)) <= 1.5, `on the step (y ${onStep.y}, lot ${spot.y})`);
    const onPorch = jumpOn(engine.platforms, mid(porch), spot.y);
    assert.ok(onPorch.onGround && Math.abs(onPorch.y - (spot.y - 135)) <= 1.5, `on the porch (y ${onPorch.y})`);
    assert.ok(Math.abs(settleStackY(engine.platforms, mid(porch), spot.y - 150) - (spot.y - 135)) <= 2, 'a stack rests on the porch');
    // Drawing again (a refresh, the site's answer) replaces them, never doubles them; giving it up takes them away.
    quarterFeature.onStreetEnter(street, engine);
    assert.equal(houseLinesIn(engine).length, 5);
    assert.equal(quarterFeature.runVerb(lotTarget(engine), 'quarter_release', engine), true);
    assert.equal(houseLinesIn(engine).length, 5, 'for sale again: the laid house still stands its lines');
    quarterFeature.onStreetClear(engine);
    assert.deepEqual(houseLinesIn(engine), []);
    assert.equal(otherLines(engine), before);
  });

  it('a lot laid with a Frog House: its tongue stairs hold a player but no things; its roof holds things', () => {
    const street = blockWith(FROG);
    const engine = fakeEngine(street, COTTAGE);
    quarterFeature.restore({ street: street.tsid, lot: 1105, homeHouse: true }, engine);
    quarterFeature.onStreetEnter(street, engine);
    const spot = spotOf(street);
    const lines = houseLinesIn(engine);
    assert.equal(lines.length, 9);
    const tongue = lines[0];
    assert.equal(tongue.item_perm, 0);
    const onTongue = jumpOn(engine.platforms, mid(tongue), spot.y);
    assert.ok(onTongue.onGround && onTongue.y < spot.y - 60, `on the tongue stair (y ${onTongue.y})`);
    assert.equal(Math.round(settleStackY(engine.platforms, mid(tongue), spot.y - 150)), spot.y, 'a stack falls through the tongue');
    const roof = lines[7];
    assert.ok(Math.abs(settleStackY(engine.platforms, mid(roof), spot.y - 400) - (spot.y - 340)) <= 4, 'the roof holds it');
    quarterFeature.onStreetClear(engine);
    assert.deepEqual(houseLinesIn(engine), []);
  });
});
