/**
 * #790 (round 2, Austin 2026-11-28: "Quarter lots get house lines too"): a claimed lot's house on a
 * quarter block stands its style's lines on the street, from the same source data as the owner's home
 * street (items/catalog_furniture.js furniture_chassis plats, home-house.js houseLines), set again on
 * every draw: arrival, a claim, a give-up, the site's answer (a restyle). The quarter templates are
 * lost, so this is our reading (tools/inventions/inventions.json quarter-house-lines).
 * Run: node --test tests/quarter-house-lines-790.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QUARTER_TSID } from '../public/js/quarter.js?v=1f3a7f5a';
import { houseLines } from '../public/js/home-house.js?v=bb25d579';
import { platformsScreen } from '../public/js/street-model.js?v=a9a05f9d';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerX } from '../public/js/avatar-step.js?v=8415ee96';
import { QUARTER_HOUSE_LINE_PREFIX, lotHouseLines, quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=c6486c44';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${QUARTER_TSID}.json`), 'utf8'));
const FIREBOG = { chassis: 'firebog', config: {}, facingRight: false };

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(house = FIREBOG) {
  const targets = new Set();
  return {
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: QUARTER_TSID,
    street: block,
    platforms: platformsScreen(block),
    pc: { name: 'Ur' },
    setData() {},
    param: () => null,
    save() {},
    toast() {},
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'firebog', house }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}

const houseLinesIn = (engine) => engine.platforms.filter((l) => String(l.id).startsWith(QUARTER_HOUSE_LINE_PREFIX));
/** Lot 1105 in the street's screen space, as quarter-feature draws its house. */
const spot1105 = () => {
  const at = block.quarter.lots.find((s) => s.lot === 1105);
  return { lot: 1105, x: at.x - block.bounds.l, y: at.y - block.bounds.t };
};

function walk(body, lines, frames, floor) {
  const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: floor });
  for (let i = 0; i < frames; i += 1) {
    body.vx = steerX(body.vx, 0, body.onGround, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 6000, ground });
  }
  return body;
}

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('#790 a claimed quarter lot\'s house has its porch, steps and branches', () => {
  it('lotHouseLines are the house\'s own lines (houseLines) from the lot\'s foot, named for the lot', () => {
    const spot = spot1105();
    const got = lotHouseLines(spot, FIREBOG);
    const home = houseLines(FIREBOG, spot.x, spot.y);
    assert.equal(got.length, 5);
    assert.deepEqual(got.map(({ id, ...l }) => l), home.map(({ id, ...l }) => l));
    assert.ok(got.every((l) => l.id.startsWith(`${QUARTER_HOUSE_LINE_PREFIX}1105-`)));
  });

  it('a player stands on a Firebog porch on a quarter lot; giving the lot up takes the lines away', () => {
    const engine = fakeEngine();
    const lot = () => [...engine.targets].find((t) => t.quarterLot === 1105);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.deepEqual(houseLinesIn(engine), [], 'For Sale: the lot\'s deco house adds none');
    assert.equal(quarterFeature.runVerb(lot(), 'quarter_claim', engine), true);
    const spot = spot1105();
    const lines = houseLinesIn(engine);
    assert.deepEqual(lines, lotHouseLines(spot, FIREBOG));
    // The step (y -60), and the porch (y -135): a plain jump from the lot's ground reaches both (142.5 px).
    const [step, porch] = lines;
    const onStep = walk({ x: Math.round((step.x1 + step.x2) / 2), y: spot.y, vx: 0, vy: JUMP_SPEED, onGround: false }, engine.platforms, 120, spot.y);
    assert.equal(onStep.onGround, true);
    assert.ok(Math.abs(onStep.y - (spot.y - 60)) <= 1, `on the step (y ${onStep.y}, lot ${spot.y})`);
    const onPorch = walk({ x: Math.round((porch.x1 + porch.x2) / 2), y: spot.y, vx: 0, vy: JUMP_SPEED, onGround: false }, engine.platforms, 120, spot.y);
    assert.ok(onPorch.onGround && Math.abs(onPorch.y - (spot.y - 135)) <= 1.5, `on the porch (y ${onPorch.y})`);
    // Drawing again (a refresh, a restyle) replaces them; it never doubles them.
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(houseLinesIn(engine).length, 5);
    // Freed: the For Sale house adds none.
    assert.equal(quarterFeature.runVerb(lot(), 'quarter_release', engine), true);
    assert.deepEqual(houseLinesIn(engine), []);
  });

  it('a lot whose house adds none (the Cottage) and leaving the block leave the street\'s lines as they were', () => {
    const engine = fakeEngine({ chassis: 'cottage', config: {}, facingRight: false });
    const before = engine.platforms.length;
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105 }, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.equal(engine.platforms.length, before);
    const firebog = fakeEngine();
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105 }, firebog);
    quarterFeature.onStreetEnter(block, firebog);
    quarterFeature.onStreetClear(firebog);
    assert.deepEqual(houseLinesIn(firebog), []);
  });
});
