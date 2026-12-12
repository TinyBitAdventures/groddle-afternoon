/**
 * #1008 / #1009, Austin 2026-12-05: "The idea is this turns into the perfect place to view the night sky."
 * Standing still on a flat roof or Tower top under a night sky eases the camera up into the sky, and a lone
 * shooting star crosses it now and then (meteor-shower-feature.js stargazeStar). Ours (inventions
 * rooftop-stargazing). Run: node --test tests/rooftop-stargaze.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { STARGAZE, easeLook, stargazeGap, stargazeLookFor, stargazeStep } from '../public/js/rooftop.js?v=b29d84e2';
import { QUARTER_HOUSES, lotHouseRoofLines } from '../public/js/lot-houses.js?v=e9af4677';
import { rooftopFeature, rooftopRun, resetRooftop } from '../public/js/features/rooftop-feature.js?v=6b66a8c5';
import { meteorShowerFeature, meteorRun, resetMeteorRun } from '../public/js/features/meteor-shower-feature.js?v=b82afd7f';
import { FEATURES } from '../public/js/features/index.js?v=41c78b4b';

const G = 870;
const NIGHT = { stars: 1, day: false };
const [w, h] = QUARTER_HOUSES.door_asset_alakol_2;
const [roof] = lotHouseRoofLines('door_asset_alakol_2', w, h, { x: 0, y: G });

describe('stargazeStep', () => {
  it('settles after stillMs of standing still on a roof at night, then a lone star first after firstStarMs, then every 25 to 45 s', () => {
    let s = stargazeStep(null, { onRoof: true, still: true, sky: 1, now: 0 }).state;
    assert.equal(s.gazing, false);
    s = stargazeStep(s, { onRoof: true, still: true, sky: 1, now: STARGAZE.stillMs - 1 }).state;
    assert.equal(s.gazing, false);
    s = stargazeStep(s, { onRoof: true, still: true, sky: 1, now: STARGAZE.stillMs }).state;
    assert.equal(s.gazing, true);
    assert.equal(stargazeStep(s, { onRoof: true, still: true, sky: 1, now: STARGAZE.stillMs + STARGAZE.firstStarMs - 1 }).star, false);
    const due = stargazeStep(s, { onRoof: true, still: true, sky: 1, now: STARGAZE.stillMs + STARGAZE.firstStarMs, roll: 0 });
    assert.equal(due.star, true);
    assert.equal(due.state.nextStar - (STARGAZE.stillMs + STARGAZE.firstStarMs), 25000);
    assert.equal(stargazeGap(1), 45000);
  });

  it('ends on moving, off the roof, or under a sky that is not night', () => {
    const s = { since: 0, gazing: true, nextStar: 1e9 };
    assert.equal(stargazeStep(s, { onRoof: true, still: false, sky: 1, now: 5 }).state, null);
    assert.equal(stargazeStep(s, { onRoof: false, still: true, sky: 1, now: 5 }).state, null);
    assert.equal(stargazeStep(s, { onRoof: true, still: true, sky: 0.2, now: 5 }).state, null, 'dusk');
    assert.equal(stargazeStep(s, { onRoof: true, still: true, sky: 0, now: 5 }).state, null, 'day');
  });

  it('stargazeLookFor: the full look in a tall view, less where the feet would sink under the pack row, none in a short one', () => {
    assert.equal(stargazeLookFor({ camY: 0, camH: 700, feetY: 300 }), STARGAZE.lookUp, 'feet high in a tall view');
    // Feet 250 over the bottom with no look: the look may lower them to 0.12 x 700 = 84 over it.
    assert.equal(stargazeLookFor({ camY: 0, camH: 700, feetY: 450 }), -166);
    assert.equal(stargazeLookFor({ camY: -166, camH: 700, feetY: 450, look: -166 }), -166, 'the same once applied');
    assert.equal(stargazeLookFor({ camY: 0, camH: 700, feetY: 640 }), 0, 'feet already low');
    assert.equal(stargazeLookFor({}), STARGAZE.lookUp, 'no camera: the full look');
  });

  it('easeLook eases toward the target and lands on it', () => {
    let v = 0;
    for (let i = 0; i < 200; i += 1) v = easeLook(v, STARGAZE.lookUp, 16);
    assert.equal(v, STARGAZE.lookUp);
    assert.ok(easeLook(0, -240, 16) < 0 && easeLook(0, -240, 16) > -30);
  });
});

describe('the rooftop feature', () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    resetRooftop();
    resetMeteorRun();
  });
  afterEach(() => mock.timers.reset());

  function fakeEngine({ look = NIGHT, camera = false } = {}) {
    const log = { looks: [], data: {} };
    const engine = {
      started: true,
      mode: 'solo',
      player: { x: 0, y: roof.y1, vx: 0, vy: 0, onGround: true },
      platforms: [{ id: 'g', x1: -3000, y1: G, x2: 3000, y2: G }, roof],
      meteorSky: () => ({ look, layer: null }),
      setCameraLook: (x, y) => { log.looks.push(y); return { x, y }; },
      setData: (k, v) => { log.data[k] = v; },
      query: (hook, ...args) => (hook === 'cameraModeActive' ? (camera ? true : null) : hook === 'stargazeStar' ? meteorShowerFeature.stargazeStar(...args) : null),
      param: () => null,
      log,
    };
    return engine;
  }
  const run = (engine, ms) => {
    for (let t = 0; t < ms; t += 16) {
      mock.timers.tick(16);
      rooftopFeature.onTick(16, Date.now(), engine);
    }
  };

  it('is one of the game\'s features', () => {
    assert.ok(FEATURES.includes(rooftopFeature));
  });

  it('standing still on a roof at night: the camera eases up into the sky and a lone shooting star comes, local', () => {
    const engine = fakeEngine();
    run(engine, STARGAZE.stillMs - 100);
    assert.equal(engine.log.data.stargaze, 'settling');
    assert.equal(engine.log.looks.length, 0, 'no look before it settles');
    run(engine, 3000);
    assert.equal(engine.log.data.stargaze, 'on');
    assert.ok(engine.log.looks.at(-1) < -150, `the look rises (${engine.log.looks.at(-1)})`);
    run(engine, 1000);
    assert.equal(rooftopRun().stars, 1);
    assert.equal(meteorRun().event?.kind, 'star');
    assert.equal(meteorRun().event?.stargaze, true);
    assert.equal(meteorRun().clock, 'local');
    // Walking away: the camera comes back down to nothing.
    engine.player.vx = 3;
    run(engine, 4000);
    assert.equal(engine.log.data.stargaze, 'off');
    assert.equal(engine.log.looks.at(-1), 0);
  });

  it('by day, on the street, or with Camera Mode on: the camera is left alone', () => {
    const day = fakeEngine({ look: { stars: 0, day: true } });
    run(day, 6000);
    assert.equal(day.log.looks.length, 0);
    const street = fakeEngine();
    Object.assign(street.player, { y: G });
    run(street, 6000);
    assert.equal(street.log.looks.length, 0);
    const cam = fakeEngine({ camera: true });
    run(cam, 6000);
    assert.equal(cam.log.looks.length, 0);
  });

  it('a running shower comes first: no lone star over it', () => {
    const engine = fakeEngine();
    meteorShowerFeature.init?.(engine);
    assert.equal(meteorShowerFeature.stargazeStar(engine), true, 'an empty sky takes one');
    assert.equal(meteorShowerFeature.stargazeStar(engine), false, 'not over another');
  });
});
