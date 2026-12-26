/**
 * #1577: the Limit board's little map marked the tube's stop with a pale square at y -60, on the queue
 * strip's border (1.09:1 contrast) and, with two rows of chips, over the second row. The stops are now
 * a row between the header and the strip (the board's foot can sit under the pack bar at 1280x720),
 * the current one in amber.
 * #1598: the tube's target glow was added before the block layer, so the top block hid it. The floor
 * light (Glitch's, at the column's foot) and our landing ring on the top block are drawn over the blocks.
 * Runs the room's real build/enter/redraw on a fake Pixi whose Graphics records its shapes and fills.
 * Run: node --test tests/mental-block-target-1577.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fakeRoomCtx, testPixi } from './room-autoplay-harness.js';
import { Display } from './fake-scene.js';
import { CELL, MAP_STOP_DIM, MAP_STOP_LIT, room } from '../public/js/quest-rooms/mental-block.js?v=5266451f';

class RecGraphics extends Display {
  constructor() { super(); this.ops = []; this.pending = []; }
  rect(x, y, w, h) { this.pending.push({ shape: 'rect', x, y, w, h }); return this; }
  roundRect(x, y, w, h) { this.pending.push({ shape: 'roundRect', x, y, w, h }); return this; }
  ellipse(x, y, rx, ry) { this.pending.push({ shape: 'ellipse', x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 }); return this; }
  circle(x, y, r) { this.pending.push({ shape: 'circle', x: x - r, y: y - r, w: r * 2, h: r * 2 }); return this; }
  fill(o) { const color = typeof o === 'number' ? o : o?.color; for (const p of this.pending) this.ops.push({ ...p, fill: color, alpha: o?.alpha ?? 1 }); this.pending = []; return this; }
  stroke(o) { for (const p of this.pending) this.ops.push({ ...p, stroke: o.color, width: o.width }); this.pending = []; return this; }
  clear() { this.ops = []; this.pending = []; return this; }
}
const PIXI = new Proxy({ Graphics: RecGraphics }, { get: (t, k) => (k in t ? t[k] : testPixi[k]) });

function enterRoom(stage, params = {}) {
  const ctx = fakeRoomCtx(room, { stage, params });
  ctx.PIXI = PIXI;
  room.build(ctx, stage);
  room.enter(ctx);
  return ctx;
}
function moveTubeTo(ctx, section, pos) {
  const s = ctx.data.geo.sections[section];
  const st = ctx.data.state[section];
  const btn = ctx.data.buttons.find((b) => b.section === section && b.kind === 'move');
  ctx.place(s.buttons.move.x, s.buttons.move.y);
  let guard = 0;
  while (st.tube !== pos && guard++ < 10) room.runVerb(ctx, btn.target, 'press');
  assert.equal(st.tube, pos);
}
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** WCAG-style contrast of two 0xRRGGBB colours. */
function contrast(c1, c2) {
  const lum = (c) => [16, 8, 0].map((sh) => ((c >> sh) & 255) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [a, b] = [lum(c1), lum(c2)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
/** The four edge bands of a stroked rect. */
function borderBands(o) {
  const h = o.width / 2;
  return [
    { x: o.x - h, y: o.y - h, w: o.w + o.width, h: o.width },
    { x: o.x - h, y: o.y + o.h - h, w: o.w + o.width, h: o.width },
    { x: o.x - h, y: o.y - h, w: o.width, h: o.h + o.width },
    { x: o.x + o.w - h, y: o.y - h, w: o.width, h: o.h + o.width },
  ];
}
const BOARD_FACE = 0x15171a;
/**
 * The lowest board-local y still on screen at 1280x720 (camera unchanged). Measured 2026-12-19 from
 * MB2 station 2 with the avatar at the board: the board draws at 1.28x and the pack bar's top sits
 * about 113 screen px under the frame's top (-112), so local -24 and below is hidden; 6 px margin.
 * At 1909x880 the pack bar cuts the board lower down, so the 720 line is the tighter one.
 */
const VISIBLE_BOTTOM_720 = -30;

describe('#1577 Limit board: the tube stop markers', () => {
  for (const stage of ['mb1', 'mb2']) {
    it(`${stage}: at every stop of every station, one amber marker, clear of the strip's chips and border and inside the frame`, () => {
      const ctx = enterRoom(stage);
      ctx.data.geo.sections.forEach((s, i) => {
        for (let pos = 0; pos < s.positions.length; pos++) {
          moveTubeTo(ctx, i, pos);
          const v = ctx.data.view[i];
          const lit = v.map.ops.filter((o) => o.fill === MAP_STOP_LIT);
          const dim = v.map.ops.filter((o) => o.fill === MAP_STOP_DIM);
          assert.equal(lit.length, 1, `station ${i + 1} stop ${pos}: one lit marker`);
          assert.equal(dim.length, s.positions.length - 1);
          const chips = v.strip.ops.filter((o) => o.fill != null);
          const bands = borderBands(v.strip.ops.find((o) => o.stroke != null));
          for (const m of [...lit, ...dim]) {
            assert.ok(!chips.some((c) => overlaps(m, c)), `station ${i + 1}: marker ${JSON.stringify(m)} covers a chip`);
            assert.ok(!bands.some((b) => overlaps(m, b)), `station ${i + 1}: marker ${JSON.stringify(m)} on the strip border`);
            // Inside the frame (-84..84) and its 2 px stroke.
            assert.ok(m.x >= -83 && m.x + m.w <= 83, `marker ${JSON.stringify(m)} leaves the frame`);
            // A row between the header and the strip: above the strip's top border band...
            const stripTop = Math.min(...bands.map((b) => b.y));
            assert.ok(m.y + m.h <= stripTop - 1, `marker ${JSON.stringify(m)} not above the strip (top band ${stripTop})`);
            // ...below the header's glyphs (centre v.count.y, 19 px type: caps reach about 8 px down)...
            assert.ok(m.y >= v.count.y + 9, `marker ${JSON.stringify(m)} touches the header at ${v.count.y}`);
            // ...and above what the pack bar covers at 1280x720.
            assert.ok(m.y + m.h <= VISIBLE_BOTTOM_720, `marker ${JSON.stringify(m)} under the pack bar at 1280x720`);
          }
          // The map's ground, towers and ledge stay below the strip too.
          const ground = v.map.ops.filter((o) => o.fill === 0x55595d);
          assert.ok(!ground.some((g) => bands.some((b) => overlaps(g, b)) || chips.some((c) => overlaps(g, c))), `station ${i + 1}: the map's ground reaches the strip`);
        }
      });
    });
  }

  it('the lit marker reads on the board face and stands apart from the others', () => {
    assert.ok(contrast(MAP_STOP_LIT, BOARD_FACE) > 7, `lit ${contrast(MAP_STOP_LIT, BOARD_FACE).toFixed(2)}:1`);
    assert.ok(contrast(MAP_STOP_LIT, MAP_STOP_DIM) > 3, `lit vs dim ${contrast(MAP_STOP_LIT, MAP_STOP_DIM).toFixed(2)}:1`);
  });

  it('MB2 stations 2 and 3 (two strip rows, full queue): no marker over the second row', () => {
    const ctx = enterRoom('mb2');
    for (const i of [1, 2]) {
      const v = ctx.data.view[i];
      const chips = v.strip.ops.filter((o) => o.fill != null);
      assert.ok(chips.some((c) => c.y > -70), `station ${i + 1} has a second row`);
      const markers = v.map.ops.filter((o) => o.fill === MAP_STOP_LIT || o.fill === MAP_STOP_DIM);
      assert.equal(markers.filter((m) => chips.some((c) => overlaps(m, c))).length, 0);
    }
  });
});

describe('#1598 the tube target over the blocks', () => {
  it('the floor light and the landing ring are drawn above the block layer', () => {
    const ctx = enterRoom('mb2');
    const v = ctx.data.view[0];
    const kids = v.layer.children;
    assert.ok(kids.indexOf(v.glow) > kids.indexOf(v.blockLayer), `glow ${kids.indexOf(v.glow)}, blockLayer ${kids.indexOf(v.blockLayer)}`);
    assert.ok(kids.indexOf(v.landing) > kids.indexOf(v.blockLayer));
  });

  it('the floor light stays at the column foot (Glitch) and is stronger than the old 0.18 / 0.22', () => {
    const ctx = enterRoom('mb2');
    const s = ctx.data.geo.sections[0];
    const v = ctx.data.view[0];
    for (let pos = 0; pos < s.positions.length; pos++) {
      moveTubeTo(ctx, 0, pos);
      assert.equal(v.glow.x, s.positions[pos]);
      assert.equal(v.glow.y, s.bases[pos] + 2);
    }
    assert.ok(Math.max(...v.glow.ops.map((o) => o.alpha)) >= 0.5);
  });

  it('on a solved station the ring sits on the top block of the tube column, and hides over an empty column', () => {
    // MB2 station 3 solved: columns b,b | b | b,b | r,r,r, tube at stop 1 (one blue block).
    const ctx = enterRoom('mb2', { mbstation: '3', mbsolved: '1' });
    const s = ctx.data.geo.sections[2];
    const st = ctx.data.state[2];
    const v = ctx.data.view[2];
    assert.equal(st.tube, 1);
    assert.equal(st.cols[1].length, 1);
    assert.equal(v.landing.visible, true);
    assert.equal(v.landing.x, s.positions[1]);
    assert.equal(v.landing.y, s.bases[1] - CELL + 4);
    // A dark outline under an amber one, so it reads on light blue and on red (colours and alpha:
    // tests/mental-block-target-contrast-1598.test.js).
    const strokes = v.landing.ops.filter((o) => o.stroke != null).map((o) => o.stroke);
    assert.ok(strokes.includes(MAP_STOP_LIT) && strokes.some((c) => contrast(c, 0x86e3f6) > 7));
    moveTubeTo(ctx, 2, 3);
    assert.equal(v.landing.y, s.bases[3] - 3 * CELL + 4);
    const empty = enterRoom('mb2');
    assert.equal(empty.data.view[0].landing.visible, false, 'no blocks, no ring (the floor light marks it)');
  });
});
