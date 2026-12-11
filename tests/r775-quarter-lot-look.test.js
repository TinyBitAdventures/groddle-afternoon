/**
 * #775 (Austin 2026-11-28, Groddle Calls 28 Nov): a claimed Quarter lot keeps the lot's own house look,
 * as Glitch's did (locations/quarter.js create_pols_from_markers 91-113 made each lot's house from its
 * marker; inc_pols.js pols_buyHouse / pols_setOwner 65-123 changed only the owner). It was drawn as the
 * owner's home-street house (houseOf(row.house || row.style)). Now: the lot's deco, no For Sale sign,
 * its number and "Owned by <name>", and its door still leads to the owner's home street.
 *
 * #807 (Austin 2026-11-29) made the owner's home-street house the default again, and since 2026-12-05
 * (lane house1205) the lot's own house shows when its owner picks it as their one house style in
 * Customize your house (tests/house1205-one-house-style.test.js), which is what this checks.
 * Run: node --test tests/r775-quarter-lot-look.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUARTER_TEXT, QUARTER_TSID } from '../public/js/quarter.js?v=7400b3be';
import { lotArt, quarterFeature, _resetQuarter, setLotHouseShown } from '../public/js/features/quarter-feature.js?v=6b85d726';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${QUARTER_TSID}.json`), 'utf8'));

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine() {
  const targets = new Set();
  const log = { toasts: [], home: [] };
  return {
    log,
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: QUARTER_TSID,
    street: block,
    pc: { name: 'Ur', currants: 100000 }, // enough for a lot (2026-11-30: lots cost currants)
    setData() {},
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: (a) => { log.home.push(a); return Promise.resolve(true); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('#775 a claimed Quarter lot keeps its own house', () => {
  it('lotArt: the For Sale art while for sale, the plain deco once claimed', () => {
    const spot = block.quarter.lots[0];
    assert.match(lotArt(spot, null), /door-signs\/.*__forsale/);
    assert.equal(lotArt(spot, { owner: { id: 7, name: 'Ada' }, house: { chassis: 'frog' }, style: 'meadow' }), `assets/decos/groddle/${spot.sprite}.png`);
  });

  it('a claimed lot whose owner picked its house draws the lot\'s own deco, sized as the lot, no sign, numbered and owned, and its door goes home', () => {
    const engine = fakeEngine();
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    const spot = block.quarter.lots.find((l) => l.lot === 1135);
    quarterFeature.runVerb(lotTarget(engine, 1135), 'quarter_claim', engine);
    setLotHouseShown(engine, true);
    quarterFeature.onStreetEnter(block, engine);
    const t = lotTarget(engine, 1135);
    assert.match(t.subtitle, /^Owned by Ur/);
    const art = t.sprite;
    assert.ok(art instanceof FakeSprite, 'one deco sprite, not the owner\'s home-street house');
    assert.match(String(art.texture?.label || ''), new RegExp(spot.sprite));
    assert.doesNotMatch(String(art.texture.label), /forsale/);
    assert.equal(art.width, spot.w);
    assert.equal(art.height, spot.h);
    // The number stays over the house.
    const plates = engine.entityLayer.children.filter((c) => !(c instanceof FakeSprite));
    assert.ok(plates.length >= 10, 'a number plate per lot');
    // Its door still leads home.
    quarterFeature.runVerb(t, 'quarter_visit', engine);
    assert.deepEqual(engine.log.home, ['teleport']);
    // An unclaimed neighbour still shows its sign.
    assert.match(String(lotTarget(engine, 1145).sprite.texture.label), /forsale/);
    assert.equal(lotTarget(engine, 1145).subtitle, QUARTER_TEXT.forSale);
  });
});
