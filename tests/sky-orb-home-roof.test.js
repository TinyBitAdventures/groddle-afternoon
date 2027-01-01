/**
 * The sun and moon of a home with a roof to climb on (js/sky-orb.js orbHomeLine, orbCameraStep): they keep their place in the view
 * up to the roof and down from it (Austin 2027-01-01: "They unrealistically change positions in the sky").
 * Run: node --test tests/sky-orb-home-roof.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ORB_FLOOR, orbCameraStep, orbHomeLine } from '../public/js/sky-orb.js?v=f8a85fad';

const TICK = 1000 / 60;
const fresh = () => ({ cam: null, last: null, jump: false, air: false });
const ground = { onGround: true, vy: 0 };
/** The view's own easing toward where it rests, `frames` long from `cam`; the worst the sky is off it, and where it ends. */
function ride(state, from, to, frames, feet) {
  let cam = from;
  let worst = 0;
  for (let i = 0; i < frames; i += 1) {
    cam += (to - cam) * 0.12;
    orbCameraStep(state, feet(i), cam, TICK);
    worst = Math.max(worst, Math.abs(state.cam - cam));
  }
  return { cam, worst };
}

describe('a home with a roof to climb on', () => {
  it('a hard jump up, or a fall, never moves them in the view', () => {
    for (const [from, to, vy0] of [[500, 70, -14.2], [70, 500, 0.4]]) {
      const s = orbCameraStep(fresh(), ground, from, TICK);
      const { worst } = ride(s, from, to, 120, (i) => (i < 60 ? { onGround: false, vy: vy0 + i * 0.4 } : ground));
      assert.ok(worst < 1, `${from} to ${to}: off by ${worst}`);
    }
  });

  it('a hatch, a chimney or stairs, where the view is moved at once: nor do those', () => {
    const s = orbCameraStep(fresh(), ground, 70, TICK);
    orbCameraStep(s, ground, 916, TICK);
    assert.equal(s.cam, 916);
    orbCameraStep(s, ground, 916, TICK);
    assert.equal(s.cam, 916);
  });

  it('a plain jump on the spot leaves them where they are in the sky (#1402), and a landing higher up eases', () => {
    const s = orbCameraStep(fresh(), ground, 74, TICK);
    const up = ride(s, 74, 20, 30, (i) => ({ onGround: false, vy: -9.5 + i * 0.4 }));
    assert.equal(s.cam, 74);
    const onto = ride(s, up.cam, 0, 90, () => ground);
    assert.ok(s.cam < 74);
    ride(s, onto.cam, 0, 400, () => ground);
    assert.ok(Math.abs(s.cam) < 1, `${s.cam}`);
  });

  it('their horizon: the yard\'s, low enough for the whole arc, and over the feet on the highest roof', () => {
    assert.equal(orbHomeLine({ yardY: 400, vpH: 700, topFeetY: 600 }), 400);
    assert.ok(orbHomeLine({ yardY: 0, vpH: 700, topFeetY: 600 }) > 200, 'the sun at noon is in the view');
    assert.equal(orbHomeLine({ yardY: 600, vpH: 700, topFeetY: 400 }), 400 - ORB_FLOOR.clear);
  });
});

describe('which homes', () => {
  it('each winter home, from its yard to its highest roof; no other street, and not the street of them', async () => {
    const { readFileSync } = await import('node:fs');
    const { snowSkyHome, SNOW_SHOW_HOMES } = await import('../public/js/snow-homes.js?v=2b7b128e');
    const { platformsScreen } = await import('../public/js/street-model.js?v=f049b36b');
    const at = (tsid) => snowSkyHome(platformsScreen(JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'))));
    const tops = Object.fromEntries(SNOW_SHOW_HOMES.map((h) => [h.house, at(h.tsid)]));
    assert.deepEqual(tops.castle, { ground: 1285, top: 318 });
    for (const { house } of SNOW_SHOW_HOMES) assert.ok(tops[house].top < 480 && tops[house].ground === 1285, house);
    for (const tsid of ['GM5NOWMODELST01', 'GM5MODELHOME001']) try { assert.equal(at(tsid), null); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    assert.equal(snowSkyHome([]), null);
  });
});
