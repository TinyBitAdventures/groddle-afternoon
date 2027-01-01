/**
 * #1577: the Limit board's little map marked the tube's stop with a pale square at y -60, on the queue
 * strip's border (1.09:1 contrast) and, with two rows of chips, over the second row. The stops are
 * a row of their own, the current one in amber. Since the level is measured from the players' pictures
 * (2026-12-29) the board is the pictures' Limit panel (its words, its count, the queue box): the row sits
 * under the count and over the queue box, and the old map of the station is gone (the view holds the
 * whole level, so the shelf shows from the corridor).
 * #1598: the tube's target glow was added before the block layer, so the top block hid it. The floor
 * light is Glitch's, at the column's foot. #2159: where the next block lands the same light is brighter, under a cone
 * from the tube's mouth, before anything is dropped too (it took the place of an amber ring on the top block).
 * Runs the room's real build/enter/redraw on a fake Pixi whose Graphics records its shapes and fills.
 * Run: node --test tests/mental-block-target-1577.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fakeRoomCtx, testPixi } from './room-autoplay-harness.js';
import { Display } from './fake-scene.js';
import { MAP_STOP_DIM, MAP_STOP_LIT, STEP, columnTop, dropOnto, landingY, levelGeometry, room } from '../public/js/quest-rooms/mental-block.js?v=d5ed7595';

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
  ctx.engine.buildStreetScene = () => new PIXI.Container();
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
/** The Limit panel's grey in mackenzie's pictures (Mental Block at 1080, 530; Mental Block 2 at 1500, 690). */
const PANEL_FACE = 0x3a3a3a;
/** The queue chips as rects: each a block 24 px wide, its foot centre at the chip's place. */
const chipRects = (v) => v.strip.children.map((c) => ({ x: c.x - 12, y: c.y - 24, w: 24, h: 24 }));

describe('#1577 Limit panel: the tube stop markers', () => {
  for (const stage of ['mb1', 'mb2']) {
    it(`${stage}: at every stop of every station, one amber marker, under the count, over the queue box, clear of the chips`, () => {
      const ctx = enterRoom(stage);
      ctx.data.geo.sections.forEach((s, i) => {
        const [bx, foot, bw, bh] = s.limit.box;
        const [cx, cy] = s.limit.count;
        for (let pos = 0; pos < s.positions.length; pos++) {
          moveTubeTo(ctx, i, pos);
          const v = ctx.data.view[i];
          const lit = v.map.ops.filter((o) => o.fill === MAP_STOP_LIT);
          const dim = v.map.ops.filter((o) => o.fill === MAP_STOP_DIM);
          assert.equal(lit.length, 1, `station ${i + 1} stop ${pos}: one lit marker`);
          assert.equal(dim.length, s.positions.length - 1);
          // The lit one stands where its stop is, left to right.
          const xs = [...lit, ...dim].map((m) => m.x + m.w / 2).sort((a, b) => a - b);
          assert.equal(xs.indexOf(lit[0].x + lit[0].w / 2), pos);
          for (const m of [...lit, ...dim]) {
            assert.ok(!chipRects(v).some((c) => overlaps(m, c)), `station ${i + 1}: marker ${JSON.stringify(m)} covers a chip`);
            assert.ok(m.x >= bx - bw / 2 && m.x + m.w <= bx + bw / 2, `marker ${JSON.stringify(m)} wider than the panel`);
            assert.ok(m.y + m.h <= foot - bh - 2, `marker ${JSON.stringify(m)} on the queue box (top ${foot - bh})`);
            assert.ok(m.y >= cy + s.limit.size[1] * 0.35, `marker ${JSON.stringify(m)} touches the count at ${cy}`);
            assert.ok(Math.abs(m.x + m.w / 2 - cx) <= 30, 'under the count');
          }
        }
      });
    });
  }

  it('the lit marker reads on the panel and stands apart from the others', () => {
    assert.ok(contrast(MAP_STOP_LIT, PANEL_FACE) > 5, `lit ${contrast(MAP_STOP_LIT, PANEL_FACE).toFixed(2)}:1`);
    assert.ok(contrast(MAP_STOP_LIT, MAP_STOP_DIM) > 3, `lit vs dim ${contrast(MAP_STOP_LIT, MAP_STOP_DIM).toFixed(2)}:1`);
  });

  it('the queue chips fill the box in rows (MB2 stations 2 and 3: two rows) and never leave it', () => {
    const ctx = enterRoom('mb2');
    ctx.data.geo.sections.forEach((s, i) => {
      const [bx, foot, bw, bh] = s.limit.box;
      const chips = chipRects(ctx.data.view[i]);
      assert.equal(chips.length, s.queue.length);
      for (const c of chips) assert.ok(c.x >= bx - bw / 2 && c.x + c.w <= bx + bw / 2 && c.y >= foot - bh && c.y + c.h <= foot, `station ${i + 1} chip ${JSON.stringify(c)}`);
      assert.equal(new Set(chips.map((c) => c.y)).size, i === 0 ? 1 : 2);
    });
  });
});

it('?mbstation= starts the avatar at that station (it had no place at all, so nobody was drawn)', () => {
  for (const stage of ['mb1', 'mb2']) {
    for (const n of [1, 2, 3]) {
      const ctx = fakeRoomCtx(room, { stage, params: { mbstation: String(n) } });
      ctx.engine.buildStreetScene = () => new PIXI.Container();
      const { spawn } = room.build(ctx, stage);
      assert.deepEqual(spawn, levelGeometry(stage).sections[n - 1].start);
      assert.ok(Number.isFinite(spawn.x) && Number.isFinite(spawn.y));
    }
  }
});

describe('#1598 the tube target over the blocks', () => {
  it('the floor light and the light where the next block lands are drawn above the block layer', () => {
    const ctx = enterRoom('mb2');
    const v = ctx.data.view[0];
    const kids = v.layer.children;
    assert.ok(kids.indexOf(v.glow) > kids.indexOf(v.blockLayer), `glow ${kids.indexOf(v.glow)}, blockLayer ${kids.indexOf(v.blockLayer)}`);
    assert.ok(kids.indexOf(v.landing) > kids.indexOf(v.blockLayer));
  });

  it('the floor light (Glitch\'s groddle_light_pool) follows the tube to the column foot, and stays bright', () => {
    const ctx = enterRoom('mb2');
    const s = ctx.data.geo.sections[0];
    const v = ctx.data.view[0];
    for (let pos = 0; pos < s.positions.length; pos++) {
      moveTubeTo(ctx, 0, pos);
      assert.equal(v.glow.x, s.positions[pos]);
      assert.equal(v.glow.y, s.bases[pos] + 1);
    }
    room.tick(ctx);
    assert.ok(v.glow.alpha >= 0.5, `alpha ${v.glow.alpha}`);
  });

  it('#2159: with the light where the next block lands, on an empty stop and on a stack alike, and no ring', () => {
    for (const stage of ['mb1', 'mb2']) {
      const ctx = enterRoom(stage);
      ctx.data.geo.sections.forEach((s, i) => {
        const [st, v] = [ctx.data.state[i], ctx.data.view[i]];
        for (let pos = 0; pos < s.positions.length; pos++) {
          moveTubeTo(ctx, i, pos);
          const at = `${stage} station ${i + 1} stop ${pos}`;
          assert.equal(st.cols[pos].length, 0);
          assert.ok(v.landing.visible && v.beam.visible, `${at}: marked before anything is dropped`);
          assert.deepEqual([v.landing.x, v.landing.y, v.beam.x, v.beam.y], [s.positions[pos], s.bases[pos], s.positions[pos], s.bases[pos]], at);
          assert.equal(v.beam.y - v.beam.height, s.mouthY, `${at}: from the tube's mouth`);
        }
        assert.ok(!v.layer.children.some((c) => Array.isArray(c.ops) && c.ops.some((o) => o.shape === 'ellipse' && o.stroke != null)), 'no ring');
      });
    }
  });

  it('#2159: the light is where the block then comes to rest, a red one through the blues it crushes', () => {
    const s = levelGeometry('mb1').sections[0];
    const sec = { ...s, queue: 'bbr' };
    const st = { next: 0, tube: 0, cols: s.positions.map(() => []) };
    const seen = [];
    while (landingY(sec, st) != null) {
      const land = landingY(sec, st);
      seen.push((s.bases[0] - land) / STEP);
      st.cols[0] = dropOnto(st.cols[0], sec.queue[st.next]).stack;
      st.next += 1;
      assert.equal(columnTop(sec, 0, st.cols[0]), land - STEP, 'the block stands on the light');
    }
    assert.deepEqual(seen, [0, 1, 0]);
  });

  it('#2159: no light falls once the blocks are gone; Glitch\'s own stays on the floor', () => {
    const ctx = enterRoom('mb1', { mbstation: '2', mbsolved: '1' });
    const v = ctx.data.view[1];
    const left = landingY(ctx.data.geo.sections[1], ctx.data.state[1]) != null;
    assert.equal(v.beam.visible, left);
    assert.equal(v.landing.visible, left);
    assert.equal(v.glow.visible, true);
  });

  it('#2159: the pulse never takes the light away', () => {
    const ctx = enterRoom('mb2');
    const v = ctx.data.view[0];
    const seen = [];
    const realNow = Date.now;
    try {
      for (let ms = 0; ms < 2200; ms += 50) {
        Date.now = () => 1_700_000_000_000 + ms;
        room.tick(ctx);
        seen.push(v.beam.alpha, v.landing.alpha);
      }
    } finally {
      Date.now = realNow;
    }
    assert.ok(Math.min(...seen) >= 0.7 - 1e-9 && Math.max(...seen) <= 1, `${Math.min(...seen)} to ${Math.max(...seen)}`);
  });
});
