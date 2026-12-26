/**
 * World particles (lane worldfx, Austin 2026-12-12: "effects follow the players but that doesn't make logical
 * sense. I shouldn't be able to move the weather"; "the falling of the snow should look different when character
 * is moving"): js/world-particles.js, the one model the Glitchmas snow and the weather preview keep. A camera move
 * of +dx shifts a flake of parallax p by -dx * p on screen; bands of different depth shift by different amounts;
 * wrapping keeps density at any speed; a jump re-seeds. Then the seasons feature's snow, driven through a
 * stub engine, holds still in the street as the camera walks.
 * Run: node --test tests/world-particles.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_JUMP_PX,
  SNOW_BANDS,
  SNOW_BASE,
  WEATHER_DEPTH,
  cameraStep,
  shiftAgainstCamera,
  snowBandCounts,
  wrapParticle,
  wrapSpan,
} from '../public/js/world-particles.js?v=fe800e0e';

describe('camera compensation', () => {
  it('moves a particle against the camera by its parallax', () => {
    for (const band of SNOW_BANDS) {
      const at = shiftAgainstCamera(400, 200, 30, -12, band.parallax);
      assert.equal(at.x, 400 - 30 * band.parallax, `${band.name} x`);
      assert.equal(at.y, 200 + 12 * band.parallax, `${band.name} y`);
    }
  });

  it('holds a parallax-1 particle still in the world as the camera walks', () => {
    let x = 500;
    let cam = 0;
    const world0 = x + cam;
    for (let i = 0; i < 40; i++) {
      cam += 7;
      x = shiftAgainstCamera(x, 0, 7, 0, 1).x;
      assert.equal(x + cam, world0);
    }
  });

  it('streams near bands past faster than far ones, and jumps shift each band by its own share', () => {
    const far = SNOW_BANDS.find((b) => b.name === 'far');
    const near = SNOW_BANDS.find((b) => b.name === 'near');
    assert.ok(far.parallax < 1 && near.parallax > 1);
    const runRight = (b) => 300 - shiftAgainstCamera(300, 0, 20, 0, b.parallax).x;
    assert.ok(runRight(near) > runRight(far) * 2);
    const jumpUp = (b) => shiftAgainstCamera(0, 100, 0, -15, b.parallax).y - 100;
    assert.ok(jumpUp(near) > jumpUp(far) && jumpUp(far) > 0);
  });

  it('reads a camera step, and a long move as a jump that moves nothing', () => {
    assert.deepEqual(cameraStep(null, { x: 5, y: 5 }), { dx: 0, dy: 0, jumped: false, first: true });
    assert.deepEqual(cameraStep({ x: 10, y: 20 }, { x: 16, y: 17 }), { dx: 6, dy: -3, jumped: false, first: false });
    const j = cameraStep({ x: 0, y: 0 }, { x: CAMERA_JUMP_PX + 1, y: 0 });
    assert.equal(j.jumped, true);
    assert.equal(j.dx, 0);
  });
});

describe('wrapping', () => {
  it('wraps any distance into the span', () => {
    assert.equal(wrapSpan(-5, 0, 100), 95);
    assert.equal(wrapSpan(250, 0, 100), 50);
    assert.equal(wrapSpan(-1234, -10, 90), wrapSpan(-1234 + 1000, -10, 90));
  });

  it('brings a particle back at the far edge with a fresh place on the other axis', () => {
    const rand = () => 0.5;
    const left = wrapParticle(-20, 100, 960, 400, 8, rand);
    assert.ok(left.wrappedX && !left.wrappedY);
    assert.ok(left.x > 900, 'out the left, in at the right');
    assert.equal(left.y, -8 + 0.5 * 416);
    const down = wrapParticle(300, 420, 960, 400, 8, rand);
    assert.ok(down.wrappedY && down.y < 10, 'out the bottom, in at the top');
    assert.equal(down.x, -8 + 0.5 * 976);
    const inside = wrapParticle(300, 200, 960, 400, 8, rand);
    assert.deepEqual(inside, { x: 300, y: 200, wrappedX: false, wrappedY: false });
  });

  it('keeps a band evenly spread while the camera runs one way fast', () => {
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const w = 960;
    const h = 400;
    const flakes = Array.from({ length: 400 }, () => ({ x: rand() * w, y: rand() * h }));
    for (let frame = 0; frame < 600; frame++) {
      for (const f of flakes) {
        const m = shiftAgainstCamera(f.x, f.y + 0.5, 14, 0, 1.45);
        const at = wrapParticle(m.x, m.y, w, h, 8, rand);
        f.x = at.x;
        f.y = at.y;
      }
    }
    const thirds = [0, 0, 0];
    for (const f of flakes) thirds[Math.min(2, Math.max(0, Math.floor(((f.x + 8) / (w + 16)) * 3)))] += 1;
    for (const n of thirds) assert.ok(n > 100 && n < 170, `thirds ${thirds}`);
  });
});

describe('budget', () => {
  it('keeps the 46 flakes at the base view, fewer on a phone and under reduced motion', () => {
    const base = snowBandCounts({ w: SNOW_BASE.w, h: SNOW_BASE.h });
    assert.equal(base.length, SNOW_BANDS.length);
    assert.ok(Math.abs(base.reduce((a, b) => a + b, 0) - SNOW_BASE.count) <= 1);
    const sum = (o) => snowBandCounts(o).reduce((a, b) => a + b, 0);
    assert.ok(sum({ w: 960, h: 408, phone: true }) < sum({ w: 960, h: 408 }));
    assert.ok(sum({ w: 960, h: 408, reduced: true }) < sum({ w: 960, h: 408 }));
    assert.ok(sum({ w: 4000, h: 3000 }) <= Math.ceil(SNOW_BASE.count * 2.5) + SNOW_BANDS.length);
  });

  it('gives the weather the snow bands\' range of depths', () => {
    assert.equal(WEATHER_DEPTH[0], SNOW_BANDS[0].parallax);
    assert.equal(WEATHER_DEPTH[1], SNOW_BANDS[SNOW_BANDS.length - 1].parallax);
  });
});

/* A stub Pixi as much as the snow touches: containers with children, graphics with a fill. */
class StubContainer {
  constructor() {
    this.children = [];
    this.parent = null;
    this.label = '';
    this.x = 0;
    this.y = 0;
    this.destroyed = false;
    this.position = { set: (x, y) => { this.x = x; this.y = y; } };
  }
  addChild(...cs) {
    for (const c of cs) {
      c.parent?.removeChild(c);
      c.parent = this;
      this.children.push(c);
    }
    return cs[0];
  }
  addChildAt(c, i) {
    c.parent?.removeChild(c);
    c.parent = this;
    this.children.splice(i, 0, c);
    return c;
  }
  removeChild(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parent = null;
    return c;
  }
  getChildIndex(c) {
    return this.children.indexOf(c);
  }
  destroy() {
    this.parent?.removeChild(this);
    this.destroyed = true;
  }
}
class StubGraphics extends StubContainer {
  setFillStyle() { return this; }
  circle() { return this; }
  fill() { return this; }
}
const labelled = (label) => Object.assign(new StubContainer(), { label });

describe('the Glitchmas snow in the world (seasons-feature)', async () => {
  const { snowForTests, snowState } = await import('../public/js/features/seasons-feature.js?v=a7a4b89b');
  const make = () => {
    const world = new StubContainer();
    const bg = labelled('bg');
    const entity = labelled('entities');
    const front = labelled('street-front-host');
    const atmos = labelled('dametime-atmosphere');
    const fx = labelled('fx');
    world.addChild(bg, entity, front, atmos, fx);
    const stage = new StubContainer();
    stage.addChild(world);
    const engine = {
      PIXI: { Container: StubContainer, Graphics: StubGraphics },
      stage,
      entityLayer: entity,
      camera: { x: 1000, y: 200, w: 960, h: 408 },
      setData() {},
    };
    return { engine, world };
  };

  it('draws each band in its slot: far behind the avatars, middle under the front layers, near under the tint', () => {
    const { engine, world } = make();
    snowForTests.start(engine);
    const order = world.children.map((c) => c.label);
    assert.deepEqual(order, ['bg', 'glitchmas-snow-far', 'entities', 'glitchmas-snow-mid', 'street-front-host', 'glitchmas-snow-near', 'dametime-atmosphere', 'fx']);
    snowForTests.tick(16, engine);
    assert.deepEqual(world.children.map((c) => c.label), order, 'a tick leaves them in place');
    snowForTests.clear();
    assert.deepEqual(world.children.map((c) => c.label), ['bg', 'entities', 'street-front-host', 'dametime-atmosphere', 'fx']);
  });

  it('shifts each band against a camera walk by its parallax, on top of the fall', () => {
    const { engine } = make();
    snowForTests.start(engine);
    // One still frame to read each flake's own fall and sway, then the same frame with the camera moved.
    const before = snowState().bands.map((b) => b.flakes.map(([x, y]) => [x, y]));
    engine.camera = { ...engine.camera, x: engine.camera.x + 12, y: engine.camera.y - 6 };
    snowForTests.tick(0, engine);
    const after = snowState();
    after.bands.forEach((b, i) => {
      b.flakes.forEach(([x, y], k) => {
        const [x0, y0] = before[i][k];
        // A flake that wrapped is excused (it came back at the far edge).
        if (Math.abs(x - x0) > 100 || Math.abs(y - y0) > 100) return;
        assert.ok(Math.abs(x - x0 + 12 * b.parallax) < 0.11, `${b.name} x ${x0} -> ${x}`);
        assert.ok(Math.abs(y - y0 - 6 * b.parallax) < 0.11, `${b.name} y ${y0} -> ${y}`);
      });
    });
    snowForTests.clear();
  });

  it('sows the flakes again on a jump (a new street or a teleport)', () => {
    const { engine } = make();
    snowForTests.start(engine);
    const sown = snowState().sown;
    engine.camera = { ...engine.camera, x: engine.camera.x + 5000 };
    snowForTests.tick(16, engine);
    assert.equal(snowState().sown, sown + 1);
    snowForTests.clear();
    assert.equal(snowState().on, false);
  });
});
