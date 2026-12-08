/**
 * #1008 / #1009, Austin 2026-12-05: "The idea is this turns into the perfect place to view the night sky. Also
 * want to allow jumping off the roof like the apartment jump off." A drop off a flat house roof or Tower top
 * lands the way the apartment balcony's jump off does (features/balcony-jump-feature.js landedOff, the same
 * code): FOX_BAIT_LAND, a happy face and, the first time, the same quiet Activity line. Ours (inventions
 * rooftop-jump-off). Run: node --test tests/rooftop-jump-off.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { ROOF_JUMP, roofJumpStep, roofUnder } from '../public/js/rooftop.js?v=b0bc8663';
import { QUARTER_HOUSES, lotHouseRoofLines } from '../public/js/lot-houses.js?v=4554588b';
import { towerRoofLines } from '../public/js/home-tower.js?v=8c76460f';
import { BALCONY_JUMP_TEXT } from '../public/js/balcony-jump.js?v=e21c4145';
import { balconyJumpFeature, landedOff, _balconyJumpState, _resetBalconyJump } from '../public/js/features/balcony-jump-feature.js?v=c99d0cf2';

const G = 870;
const ground = { id: 'ground', x1: -5000, y1: G, x2: 5000, y2: G, pc_perm: -1 };

function fakeEngine(lines) {
  const log = { sounds: [], emotions: [], lines: [], data: {}, saves: 0 };
  return {
    log,
    player: { x: 0, y: G, vx: 0, vy: 0, onGround: true },
    platforms: [ground, ...lines],
    streetTsid: 'GQRII1100BLOCK1',
    query: () => null,
    param: () => null,
    playSound: (k) => log.sounds.push(k),
    playEmotion: (k) => log.emotions.push(k),
    pushActivity: (t) => log.lines.push(t),
    setData: (k, v) => { log.data[k] = v; },
    save: () => { log.saves += 1; },
  };
}
const tick = (engine) => balconyJumpFeature.onTick(16, Date.now(), engine);
const at = (engine, x, y, onGround = true, extra = {}) => Object.assign(engine.player, { x, y, onGround, ...extra });

beforeEach(() => _resetBalconyJump());

describe('a roof is a line marked roof', () => {
  it('house roofs and Tower tops carry the mark; roofUnder finds the one under the feet', () => {
    const [w, h] = QUARTER_HOUSES.door_asset_alakol_2;
    const [roof] = lotHouseRoofLines('door_asset_alakol_2', w, h, { x: 0, y: G });
    assert.equal(roof.roof, true);
    assert.equal(towerRoofLines('adobe', 1, { floor_top: 1 }, true, 0, G)[0].roof, true);
    assert.equal(roofUnder([ground, roof], { x: 0, y: roof.y1, onGround: true }), roof);
    assert.equal(roofUnder([ground, roof], { x: 0, y: roof.y1, onGround: false }), null, 'in the air');
    assert.equal(roofUnder([ground, roof], { x: 0, y: G, onGround: true }), null, 'on the street');
  });

  it('roofJumpStep: a drop of at least minDrop lands once; a hop between tiers or a ladder down does not', () => {
    const roof = { x1: -100, x2: 100, y1: 500, y2: 500, roof: true };
    const tier = { x1: -100, x2: 100, y1: 560, y2: 560, roof: true };
    let s = roofJumpStep(null, { x: 0, y: 500, onGround: true }, [ground, roof]).state;
    assert.deepEqual(s, { fromY: 500 });
    s = roofJumpStep(s, { x: 150, y: 600, onGround: false }, [ground, roof]).state;
    const down = roofJumpStep(s, { x: 150, y: G, onGround: true }, [ground, roof]);
    assert.equal(down.landed, true);
    assert.equal(down.state, null);
    const hop = roofJumpStep({ fromY: 500 }, { x: 0, y: 560, onGround: true }, [ground, roof, tier]);
    assert.equal(hop.landed, false, 'onto the lower tier: still on a roof');
    const porch = roofJumpStep({ fromY: 500 }, { x: 150, y: 500 + ROOF_JUMP.minDrop - 1, onGround: true }, [ground, roof, { x1: 120, x2: 200, y1: 619, y2: 619 }]);
    assert.equal(porch.landed, false, 'a short step down');
    assert.deepEqual(roofJumpStep({ fromY: 500 }, { x: 150, y: G, onGround: true, climbing: true }, [ground, roof]), { state: null, landed: false }, 'a ladder down');
    // Walking off the edge, the feet count as grounded a frame a few px down: still in the air, as it were.
    const edge = roofJumpStep({ fromY: 500 }, { x: 101, y: 503, onGround: true }, [ground, roof]);
    assert.deepEqual(edge, { state: { fromY: 500 }, landed: false });
    assert.equal(roofJumpStep(edge.state, { x: 130, y: G, onGround: true }, [ground, roof]).landed, true);
  });
});

describe('the landing is the balcony jump off\'s own (landedOff)', () => {
  it('off an Alakol roof onto the street: a thump, a happy face and the quiet line the first time only', () => {
    const [w, h] = QUARTER_HOUSES.door_asset_alakol_2;
    const [roof] = lotHouseRoofLines('door_asset_alakol_2', w, h, { x: 0, y: G });
    const engine = fakeEngine([roof]);
    at(engine, 0, roof.y1);
    tick(engine);
    assert.equal(engine.log.data.roofJump, 'on');
    at(engine, roof.x2 + 10, roof.y1 + 40, false, { vy: 3 });
    tick(engine);
    assert.equal(engine.log.data.roofJump, 'off');
    at(engine, roof.x2 + 30, G, true);
    tick(engine);
    assert.equal(engine.log.data.roofJump, 'landed');
    assert.deepEqual(engine.log.sounds, ['FOX_BAIT_LAND']);
    assert.deepEqual(engine.log.emotions, ['happy']);
    assert.deepEqual(engine.log.lines, [BALCONY_JUMP_TEXT.found]);
    assert.equal(_balconyJumpState().roofFound, true);
    assert.deepEqual(balconyJumpFeature.save(), { roofFound: true });
    // Again: the thump and the face, no second line.
    at(engine, 0, roof.y1); tick(engine);
    at(engine, roof.x1 - 10, roof.y1 + 30, false); tick(engine);
    at(engine, roof.x1 - 30, G, true); tick(engine);
    assert.equal(engine.log.sounds.length, 2);
    assert.equal(engine.log.lines.length, 1);
  });

  it('off a flat Tower top too; walking on the street, or a jump on the roof itself, is no landing', () => {
    const [top] = towerRoofLines('adobe', 1, { floor_top: 1 }, true, 0, G);
    const engine = fakeEngine([top]);
    at(engine, -500, G); tick(engine);
    at(engine, -400, G); tick(engine);
    assert.equal(engine.log.sounds.length, 0, 'the street alone');
    const x = (top.x1 + top.x2) / 2;
    at(engine, x, top.y1); tick(engine);
    at(engine, x, top.y1 - 80, false); tick(engine);
    at(engine, x, top.y1, true); tick(engine);
    assert.equal(engine.log.sounds.length, 0, 'a jump on the roof');
    at(engine, top.x2 + 10, top.y1 + 100, false); tick(engine);
    at(engine, top.x2 + 20, G, true); tick(engine);
    assert.deepEqual(engine.log.sounds, ['FOX_BAIT_LAND']);
  });

  it('one landing for both ways down: the balcony\'s first fall and a roof\'s first jump each say the line once', () => {
    const engine = fakeEngine([]);
    assert.equal(landedOff(engine, 'balcony'), true);
    assert.equal(landedOff(engine, 'balcony'), false);
    assert.equal(landedOff(engine, 'roof'), true);
    assert.equal(landedOff(engine, 'roof'), false);
    assert.deepEqual(engine.log.lines, [BALCONY_JUMP_TEXT.found, BALCONY_JUMP_TEXT.found]);
    assert.equal(engine.log.sounds.length, 4);
    balconyJumpFeature.restore({ found: true });
    assert.deepEqual(_balconyJumpState().roofFound, false, 'an old save: the roof line still to come');
  });
});
