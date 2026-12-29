/**
 * #1598: Mental Block's target ring on the top block was a white 0.3-alpha fill under a 0.5-alpha dark
 * edge and a white line, pulsing down to 0.6. On a light-blue block that read about 1.2:1. The ring is
 * now unfilled: an 8 px near-black edge at 0.9 alpha under a 3.5 px line in the Limit board's amber
 * (MAP_STOP_LIT, the current stop's colour), pulsing only between 0.84 and 1.
 * Runs the room's real build/enter/tick on a fake Pixi whose Graphics records fills and strokes.
 * Run: node --test tests/mental-block-target-contrast-1598.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fakeRoomCtx, testPixi } from './room-autoplay-harness.js';
import { Display } from './fake-scene.js';
import { MAP_STOP_LIT, room } from '../public/js/quest-rooms/mental-block.js?v=31638490';

class RecGraphics extends Display {
  constructor() { super(); this.ops = []; this.pending = []; }
  rect(x, y, w, h) { this.pending.push({ shape: 'rect', w, h }); return this; }
  roundRect(x, y, w, h) { this.pending.push({ shape: 'roundRect', w, h }); return this; }
  ellipse(x, y, rx, ry) { this.pending.push({ shape: 'ellipse', rx, ry }); return this; }
  circle(x, y, r) { this.pending.push({ shape: 'circle', w: r * 2, h: r * 2 }); return this; }
  poly() { this.pending.push({ shape: 'poly' }); return this; }
  moveTo() { return this; }
  lineTo() { return this; }
  fill(o) {
    const color = typeof o === 'number' ? o : o?.color;
    for (const p of this.pending) this.ops.push({ ...p, fill: color, alpha: o?.alpha ?? 1 });
    this.pending = [];
    return this;
  }
  stroke(o) {
    for (const p of this.pending) this.ops.push({ ...p, stroke: o.color, width: o.width, alpha: o.alpha ?? 1 });
    this.pending = [];
    return this;
  }
  clear() { this.ops = []; this.pending = []; return this; }
}
const PIXI = new Proxy({ Graphics: RecGraphics }, { get: (t, k) => (k in t ? t[k] : testPixi[k]) });

function enterRoom(stage, params = {}) {
  const ctx = fakeRoomCtx(room, { stage, params });
  ctx.PIXI = PIXI;
  ctx.engine.buildStreetScene = () => new PIXI.Container();
  room.build(ctx, stage);
  room.enter(ctx);
  return ctx;
}
/** WCAG-style contrast of two 0xRRGGBB colours. */
function contrast(c1, c2) {
  const lum = (c) => [16, 8, 0].map((sh) => ((c >> sh) & 255) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [a, b] = [lum(c1), lum(c2)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
const LIGHT_BLUE = 0x86e3f6;

describe('#1598 the target ring reads on every block colour', () => {
  it('no fill, a wide near-black edge at >= 0.85 alpha, and a narrower amber line over it', () => {
    // MB2 station 3 solved (cleops' picture): the tube at its first stop, over the red and blue column, so the ring shows.
    const ctx = enterRoom('mb2', { mbstation: '3', mbsolved: '1' });
    const v = ctx.data.view[2];
    assert.equal(v.landing.visible, true);
    const ops = v.landing.ops;
    assert.equal(ops.filter((o) => o.fill != null).length, 0, 'no fill (a white wash vanished on light blue)');
    const strokes = ops.filter((o) => o.stroke != null);
    assert.equal(strokes.length, 2, JSON.stringify(strokes));
    const [edge, line] = strokes;
    assert.ok(contrast(edge.stroke, LIGHT_BLUE) > 12, `edge 0x${edge.stroke.toString(16)} on light blue`);
    assert.ok(edge.alpha >= 0.85, `edge alpha ${edge.alpha}`);
    assert.equal(line.stroke, MAP_STOP_LIT, 'the line is the Limit board\'s current-stop amber');
    assert.equal(line.alpha, 1);
    assert.ok(edge.width > line.width + 3, `the dark edge shows either side of the line (${edge.width} vs ${line.width})`);
    assert.ok(!strokes.some((o) => o.stroke === 0xffffff), 'no white');
    for (const o of strokes) {
      assert.equal(o.shape, 'ellipse');
      assert.ok(o.rx >= 30 && o.rx <= 34 && o.ry >= 7 && o.ry <= 9, `ellipse ${o.rx}x${o.ry}`);
    }
    assert.ok(contrast(MAP_STOP_LIT, 0x0d0f11) > 7, 'amber on the dark edge');
  });

  it('the pulse never fades the ring below 0.84', () => {
    const ctx = enterRoom('mb2', { mbstation: '3', mbsolved: '1' });
    const v = ctx.data.view[2];
    const realNow = Date.now;
    const seen = [];
    try {
      for (let ms = 0; ms < 2200; ms += 50) {
        Date.now = () => 1_700_000_000_000 + ms;
        room.tick(ctx);
        seen.push(v.landing.alpha);
      }
    } finally {
      Date.now = realNow;
    }
    assert.ok(Math.min(...seen) >= 0.84 - 1e-9, `min ${Math.min(...seen)}`);
    assert.ok(Math.max(...seen) <= 1 + 1e-9, `max ${Math.max(...seen)}`);
    assert.ok(Math.max(...seen) - Math.min(...seen) > 0.1, 'it still pulses');
  });
});
