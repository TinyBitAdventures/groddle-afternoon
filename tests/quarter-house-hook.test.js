/**
 * Austin 2026-12-04, previewing Isalan Interval Quarter on his home street with Customize your house open:
 * "If players let it appear as location house style, shouldn't it appear as such on the street view? Maybe
 * that's the hook. They can only have it look like this style of house if they select the quarter style."
 * A Quarter lot's own house can be its owner's house style (home-house.js the `lot` house, homes.js
 * `lotHouse`). The Customize window has a card for it (the quarter's house: "Alakol House", "Meadow
 * House"), shown only with a Quarter lot. Austin 2026-12-05 (lane house1205): one house style, drawn on
 * the home street and the lot alike; the lot's own look (the Lot look verb, #807) and v0.94.0's separate
 * home-street pick (#1004) are gone (tests/house1205-one-house-style.test.js). The home keeps its last
 * chosen style for switching back and for when the lot is sold. A new claim (Isalan Interval's too) shows
 * the owner's style until the card is picked; a save or a site row from before the pick shows the own
 * house. Apartments are doors only: no card.
 * Visitors see it from the site's own claims (src/Quarter.php lotHouse, home_house), never from a save,
 * so nobody shows a block's house they don't hold.
 * Run: node --test tests/quarter-house-hook.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LOT_HOUSE_CHASSIS, LOT_HOUSE_MAX_W, lotHouseArt } from '../public/js/lot-houses.js?v=7c8e1d0e';
import {
  HOUSE_STYLE_IDS,
  composeHouse,
  houseConfigRows,
  houseLabel,
  houseLines,
  houseLot,
  housePicture,
  isLotHouse,
  lotHouse,
  normalizeHouse,
  shownHouse,
} from '../public/js/home-house.js?v=389e2c38';
import { createHomeState, keptLotHouse, normalizeHomeState, normalizeLotHouse, setHomeHouse, setHomeLotHouse } from '../public/js/homes.js?v=42f864ac';
import { lotHouseOf } from '../public/js/quarter.js?v=16fc30c2';
import { housePickerChoose, housePickerModel } from '../public/js/ui/house-picker.js?v=12ac3ed2';
import { houseFixtureX, visitorHomeState } from '../public/js/features/homes-feature.js?v=525d29bd';
import { lotMirrored, quarterFeature, quarterHouseCard, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=12e59c5e';
import { normalizeHomeView, visitLotHouse } from '../public/js/neighbours-mp.js?v=1cf8d17f';
import { homeStreetLayout } from '../public/js/home-cultivation.js?v=a7633b03';
import { signpostX } from '../public/js/home-street-fixtures.js?v=db14c1f3';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const II = 'GQRII1100BLOCK1';
const MM = 'GQRMM1100BLOCK1';
const ME = 'GQRME1100BLOCK1';

describe('a lot\'s house is a house the home street can stand (home-house.js)', () => {
  it('its sprite is the lot\'s own, read from the built blocks', () => {
    assert.equal(lotHouseOf(II, 1151), 'door_asset_alakol_2');
    assert.equal(lotHouseOf(`L${II.slice(1)}`, 1122), 'door_asset_alakol_4');
    assert.equal(lotHouseOf(MM, 1105), street(MM).quarter.lots.find((l) => l.lot === 1105).sprite);
    assert.equal(lotHouseOf(II, 1105), '', 'no such lot');
    assert.equal(lotHouseOf('GNV6EBBIS2V2JB8', 110), '', 'an apartment is a door: no house');
    for (const tsid of [II, MM, ME]) for (const l of street(tsid).quarter.lots) assert.equal(lotHouseOf(tsid, l.lot), l.sprite, `${tsid} ${l.lot}`);
  });

  it('one picture: no parts, only its flat roof\'s lines (#1008), its door where its art has it, no wider than Glitch\'s widest chassis', () => {
    const h = lotHouse('door_asset_alakol_4');
    assert.deepEqual(h, { chassis: LOT_HOUSE_CHASSIS, config: { sprite: 'door_asset_alakol_4' }, facingRight: false });
    assert.equal(isLotHouse(h), true);
    assert.deepEqual(houseConfigRows(LOT_HOUSE_CHASSIS), []);
    // #1008 / #1009: its flat roof (the terrace and the capped upper storey) is its only lines, holding stacks on
    // a home street (item_perm -1); a pitched meadow house's are its roof's slopes (I367: none until then).
    assert.deepEqual(houseLines(h, 100, 870).map((l) => [l.id, l.pc_perm, l.item_perm, l.y1 === l.y2]), [['home-house-0', -1, -1, true], ['home-house-1', -1, -1, true]]);
    const pitched = houseLines(lotHouse('door_asset_house_medium_03'), 100, 870);
    assert.ok(pitched.length > 1 && pitched.some((l) => l.y1 !== l.y2) && pitched.every((l) => l.roof === true && l.pc_perm === -1), 'a pitched roof\'s slopes');
    assert.equal(houseLabel(h), 'Alakol House');
    assert.equal(houseLabel(lotHouse('door_asset_house_medium_03')), 'Meadow House');
    const ops = composeHouse(h.chassis, h.config, h.facingRight);
    assert.equal(ops.length, 1);
    assert.equal(ops[0].url, 'assets/decos/groddle/door_asset_alakol_4.png');
    let widest = 0;
    for (const id of HOUSE_STYLE_IDS) for (const f of [false, true]) {
      const b = houseLot(id, null, f).bounds;
      widest = Math.max(widest, b.r - b.l);
    }
    for (const i of [1, 2, 3, 4, 5]) {
      const { bounds, door, sign } = houseLot(LOT_HOUSE_CHASSIS, { sprite: `door_asset_alakol_${i}` });
      assert.ok(bounds.r - bounds.l <= Math.max(widest, LOT_HOUSE_MAX_W), `alakol_${i} ${bounds.r - bounds.l} wide`);
      assert.ok(door.x1 >= bounds.l && door.x2 <= bounds.r && door.top < 0 && door.top > bounds.t, `alakol_${i}: its door inside it`);
      assert.ok(sign < bounds.l, 'the Mailbox stands off its left corner');
    }
    const pic = housePicture(h);
    assert.equal(pic.pieces.length, 1);
    assert.equal(pic.pieces[0].img, 'assets/decos/groddle/door_asset_alakol_4.webp', 'a page picture of it');
    assert.equal(lotHouseArt('door_asset_house_large_01').w, 415, 'the meadow houses stand at their own size');
  });

  it('never a home\'s own house: a save naming one takes its style\'s start (no forged block house)', () => {
    assert.equal(normalizeHouse({ chassis: 'lot', config: { sprite: 'door_asset_alakol_4' } }, 'meadow').chassis, 'cottage');
    const state = createHomeState({ owned: true, style: 'meadow' });
    assert.deepEqual(setHomeHouse(state, lotHouse('door_asset_alakol_4')), { ok: false, reason: 'lot_house' });
    assert.equal(state.house.chassis, 'cottage');
  });

  it('the home street on its lot: the house between the signpost and the Mailbox, its door the house\'s', () => {
    const layout = homeStreetLayout({});
    for (const i of [1, 2, 3, 4, 5]) {
      const h = lotHouse(`door_asset_alakol_${i}`);
      const { left, doorX, signX } = houseFixtureX(layout, h);
      const { bounds } = houseLot(h.chassis, h.config, h.facingRight);
      assert.ok(signpostX(layout) < signX - 30, `alakol_${i}: the signpost clear of the Mailbox`);
      assert.ok(signX < left, 'the Mailbox off the house');
      assert.ok(left >= layout.lotLeft && layout.houseX + bounds.r <= layout.lotRight, `alakol_${i}: on the house lot`);
      assert.ok(doorX > left && doorX < layout.houseX + bounds.r);
    }
  });
});

describe('the home keeps its last style; the pick shows the lot\'s house (homes.js)', () => {
  it('lotHouse is checked against the lot it names', () => {
    assert.deepEqual(normalizeLotHouse({ street: II, lot: 1151, sprite: 'door_asset_alakol_2' }), { street: II, lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(normalizeLotHouse({ street: II, lot: 1151, sprite: 'door_asset_alakol_1' }), null, 'not that lot\'s house');
    assert.equal(normalizeLotHouse({ street: II, lot: 1105, sprite: 'door_asset_alakol_2' }), null);
    const state = createHomeState({ owned: true, style: 'firebog', house: { chassis: 'frog' } });
    assert.equal(setHomeLotHouse(state, { street: II, lot: 1151, sprite: 'door_asset_alakol_2' }).ok, true);
    assert.equal(shownHouse(state.house, state.lotHouse).config.sprite, 'door_asset_alakol_2');
    assert.equal(state.house.chassis, 'frog', 'the home still keeps the Frog House');
    assert.equal(normalizeHomeState(state).lotHouse.sprite, 'door_asset_alakol_2', 'saved');
    assert.equal(state.lotHouse.picked, true, '#1004: kept marked as picked');
    setHomeLotHouse(state, null);
    assert.equal(shownHouse(state.house, state.lotHouse).chassis, 'frog', 'back to the last chosen style');
  });

  it('#1004: a v0.93.0 save\'s lotHouse (written from a plain lot, no pick) shows the home\'s own house', () => {
    const old = { owned: true, style: 'meadow', house: { chassis: 'frog' }, lotHouse: { street: MM, lot: 1125, sprite: lotHouseOf(MM, 1125) } };
    const home = normalizeHomeState(old);
    assert.equal(home.lotHouse, null);
    assert.equal(shownHouse(home.house, home.lotHouse).chassis, 'frog');
    assert.equal(home.house.chassis, 'frog', 'her own style was kept all along');
    assert.equal(keptLotHouse({ ...old.lotHouse, picked: true }).sprite, lotHouseOf(MM, 1125), 'a picked row stays');
  });
});

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(where) {
  const targets = new Set();
  const home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'whimsy' } });
  return {
    home,
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: where.tsid,
    street: where,
    pc: { name: 'Ur', currants: 100000 },
    setData() {},
    param: () => null,
    save() {},
    toast() {},
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { ...home.house }, lotHouse: home.lotHouse ? { ...home.lotHouse } : null }),
    setHomeLotHouse: (row) => setHomeLotHouse(home, row),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const shown = (engine) => shownHouse(engine.home.house, engine.home.lotHouse);

describe('solo: one house in two places (quarter-feature keeps the home\'s lotHouse)', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('an Isalan Interval claim shows the owner\'s house on the lot and at home; the card shows the Alakol House in both; selling brings the style back', () => {
    const block = street(II);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    assert.equal(_quarterState().lots.get(1151).homeHouse, false, 'the lot shows the owner\'s house');
    assert.equal(engine.home.lotHouse, null, 'not picked, so not on the home street either');
    assert.equal(shown(engine).chassis, 'whimsy');
    assert.equal(quarterHouseCard(engine).on, false);
    assert.equal(quarterFeature.quarterHouseShown(true, engine), true);
    assert.equal(shown(engine).config.sprite, 'door_asset_alakol_2', 'picked: the home street shows it');
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(_quarterState().lots.get(1151).homeHouse, true, 'and the lot');
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_release', engine);
    assert.equal(engine.home.lotHouse, null, 'sold: the lot\'s house goes');
    assert.equal(shown(engine).chassis, 'whimsy', 'and the last chosen style is back');
    assert.equal(quarterHouseCard(engine), null, 'no lot: no card');
  });

  it('the Customize card is the one house setting: saved with the lot, no look beside it', () => {
    const block = street(MM);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(quarterHouseCard(engine), null, 'no lot: no card');
    quarterFeature.runVerb(lotTarget(engine, 1125), 'quarter_claim', engine);
    assert.equal(engine.home.lotHouse, null);
    const sprite = lotHouseOf(MM, 1125);
    assert.deepEqual(quarterHouseCard(engine), { sprite, name: 'Meadow House', label: '1125 Marylpole Mount Quarter', on: false });
    assert.equal(quarterFeature.quarterHouseShown(true, engine), true);
    assert.deepEqual(engine.home.lotHouse, { street: MM, lot: 1125, sprite, picked: true });
    assert.equal(quarterHouseCard(engine).on, true);
    assert.equal(quarterFeature.save().homeHouse, true, 'the pick is saved with the lot');
    assert.equal(quarterFeature.save().look, undefined);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(_quarterState().lots.get(1125).homeHouse, true);
    quarterFeature.quarterHouseShown(false, engine);
    assert.equal(engine.home.lotHouse, null);
    assert.equal(quarterFeature.save().homeHouse, undefined);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(_quarterState().lots.get(1125).homeHouse, false);
  });

  it('a save from before the pick shows its own house even with a plain lot; a picked one shows the lot\'s', () => {
    const engine = fakeEngine(street(MM));
    engine.home.lotHouse = { street: II, lot: 1164, sprite: 'door_asset_alakol_5', picked: true };
    quarterFeature.restore({ street: II, lot: 1164, paid: 4000, look: 'plain' }, engine);
    assert.equal(engine.home.lotHouse, null, 'plain lot, no pick: its own house');
    _resetQuarter();
    quarterFeature.restore({ street: II, lot: 1164, paid: 4000, homeHouse: true }, engine);
    assert.deepEqual(engine.home.lotHouse, { street: II, lot: 1164, sprite: 'door_asset_alakol_5', picked: true });
    assert.equal(quarterFeature.save().look, undefined, 'no look saved');
    _resetQuarter();
    quarterFeature.restore({ street: II, lot: 1164, paid: 4000 }, engine);
    assert.equal(engine.home.lotHouse, null, 'no pick: a stale lotHouse cleared');
  });
});

describe('the Customize window: the quarter\'s house as a card (ui/house-picker.js)', () => {
  const house = normalizeHouse({ chassis: 'frog' });
  const card = (on) => ({ sprite: 'door_asset_alakol_2', name: 'Alakol House', label: '1151 Isalan Interval Quarter', on });

  it('no lot (or only an apartment): the ten styles as before', () => {
    const m = housePickerModel(house, null);
    assert.equal(m.lotCard, null);
    assert.equal(m.pressed, 'frog');
    assert.ok(m.rows.length > 0);
    assert.equal(m.tools, true);
  });

  it('the lot\'s house shown: its card pressed, no style pressed, no parts, Randomize off, and why', () => {
    const m = housePickerModel(house, card(true));
    assert.equal(m.lotCard.name, 'Alakol House');
    assert.equal(m.lotCard.pressed, true);
    assert.equal(m.pressed, '');
    assert.deepEqual(m.rows, []);
    assert.equal(m.tools, false);
    assert.equal(m.kicker, 'Alakol House');
    assert.match(m.note, /lot's own house/);
    assert.doesNotMatch(m.note, /—/);
  });

  it('picking: the card shows the lot\'s house; a style shows yours, and your kept style needs no change', () => {
    assert.deepEqual(housePickerChoose('lot', house, card(false)), { lotHouse: true, style: null });
    assert.deepEqual(housePickerChoose('lot', house, card(true)), { lotHouse: null, style: null });
    assert.deepEqual(housePickerChoose('frog', house, card(true)), { lotHouse: false, style: null }, 'back to the kept Frog House');
    assert.deepEqual(housePickerChoose('tipi', house, card(true)), { lotHouse: false, style: 'tipi' });
    assert.deepEqual(housePickerChoose('tipi', house, card(false)), { lotHouse: null, style: 'tipi' });
    const src = readFileSync(join(root, 'public/js/ui/house-picker.js'), 'utf8');
    assert.doesNotMatch(src, /setLotLook/, 'the window sets only the house style');
  });
});

describe('visitors see the same house, from the site\'s claims (neighbours-mp.js)', () => {
  it('the visit answer\'s lotHouse is drawn only when it is that lot\'s own house', () => {
    assert.deepEqual(visitLotHouse({ street: II, lot: 1151, sprite: 'door_asset_alakol_2' }), { street: II, lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(visitLotHouse({ street: II, lot: 1151, sprite: 'door_asset_alakol_5' }), null);
    const view = normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false }, lotHouse: { street: II, lot: 1151, sprite: 'door_asset_alakol_2' } } });
    assert.equal(visitorHomeState(view).house.config.sprite, 'door_asset_alakol_2');
    const own = normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false }, lotHouse: null } });
    assert.equal(visitorHomeState(own).house.chassis, 'frog');
    const forged = normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow', house: { chassis: 'lot', config: { sprite: 'door_asset_alakol_2' } } } });
    assert.equal(visitorHomeState(forged).house.chassis, 'cottage', 'a save naming a lot house shows none');
  });

  it('#1026: a hidden lot comes as its sprite alone, still drawn, with no street or number kept', () => {
    assert.deepEqual(visitLotHouse({ sprite: 'door_asset_alakol_2' }), { sprite: 'door_asset_alakol_2' });
    assert.equal(visitLotHouse({ sprite: 'door_asset_nope' }), null, 'only a house some lot stands as');
    assert.equal(visitLotHouse({ sprite: 'door_asset_alakol_2', street: II }), null, 'half a lot is no lot');
    const view = normalizeHomeView({ owner: { id: 7, name: null, hidden: true }, home: { owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false }, lotHouse: { sprite: 'door_asset_alakol_2' } } });
    assert.deepEqual(view.home.lotHouse, { sprite: 'door_asset_alakol_2' });
    assert.equal(visitorHomeState(view).house.config.sprite, 'door_asset_alakol_2');
  });
});

describe('Flip turns the lot\'s house round, on the home street and on the lot (Austin 2026-12-04)', () => {
  const sprites = [1, 2, 3, 4, 5].map((i) => `door_asset_alakol_${i}`).concat(['door_asset_house_large_01', 'door_asset_house_medium_03', 'door_asset_house_small_01']);

  it('its facing is the home house\'s (saved with it), and the art and its door are mirrored', () => {
    const home = { chassis: 'frog', config: {}, facingRight: true };
    const h = shownHouse(home, { street: II, lot: 1151, sprite: 'door_asset_alakol_2' });
    assert.equal(h.facingRight, true);
    for (const sprite of sprites) {
      const plain = houseLot(LOT_HOUSE_CHASSIS, { sprite }, false);
      const turned = houseLot(LOT_HOUSE_CHASSIS, { sprite }, true);
      assert.equal(composeHouse(LOT_HOUSE_CHASSIS, { sprite }, true)[0].scaleX, -1, sprite);
      assert.equal(composeHouse(LOT_HOUSE_CHASSIS, { sprite }, false)[0].scaleX, 1, sprite);
      assert.equal(turned.door.x, -plain.door.x, `${sprite}: its door goes to the other side`);
      assert.ok(turned.door.x1 >= turned.bounds.l && turned.door.x2 <= turned.bounds.r, `${sprite}: the doorway inside it`);
      assert.deepEqual(turned.bounds, plain.bounds, `${sprite}: the same footprint, so the Mailbox and signpost stay clear`);
      assert.equal(turned.sign, plain.sign);
    }
    assert.equal(housePicture(lotHouse('door_asset_alakol_2', true)).pieces[0].flip, true, 'its picture in the places window turns too');
  });

  it('the lot turns with it only while it shows its own house; its number, sign and visit spot stay centred', () => {
    const owner = { owner: { id: 7, name: 'Ada' }, homeHouse: true, house: { chassis: 'frog', config: {}, facingRight: true } };
    assert.equal(lotMirrored(owner), true);
    assert.equal(lotMirrored({ ...owner, house: { ...owner.house, facingRight: false } }), false);
    assert.equal(lotMirrored({ ...owner, homeHouse: false }), false, 'a Glitch style: the owner\'s chassis, turned by its own facing');
    assert.equal(lotMirrored({ ...owner, homeHouse: undefined, look: 'plain' }), false, 'an old plain look is not read');
    assert.equal(lotMirrored(null), false, 'for sale: never turned');
    const block = street(II);
    for (const l of block.quarter.lots) assert.ok(Number.isFinite(l.x), 'the visit spot is the lot\'s middle');
  });

  it('the window: Flip works with the lot\'s house; Randomize greyed with its reason; the line says so', () => {
    const house = normalizeHouse({ chassis: 'frog' });
    const m = housePickerModel(house, { sprite: 'door_asset_alakol_2', name: 'Alakol House', label: '1151 Isalan Interval Quarter', on: true });
    assert.equal(m.flip, true);
    assert.equal(m.random, false);
    assert.match(m.randomTip, /Randomize changes a house's parts, and the Alakol House's can't be changed/);
    assert.match(m.note, /parts can't be changed\. You can still turn it around/);
    assert.doesNotMatch(m.note, /turned around/);
    const off = housePickerModel(house, null);
    assert.equal(off.flip, true);
    assert.equal(off.random, true);
    const src = readFileSync(join(root, 'public/js/ui/house-picker.js'), 'utf8');
    assert.match(src, /random\.disabled = true;\s*random\.setAttribute\('aria-disabled', 'true'\);\s*random\.title = model\.randomTip;/);
    assert.match(src, /\.hp-special button:disabled\{opacity:\.45;cursor:not-allowed\}/);
    assert.doesNotMatch(src, /flip\.disabled = true/, 'Flip is never switched off');
  });
});
