/**
 * I1073: the project bubble over each worn-out thing in a yard (js/repair-bubbles.js), Glitch's own
 * (JobManager.as 100-125). Yours from homes-feature; at a friend's from home-street-mp-feature, for the
 * repairs the site lets this visitor help with.
 * Run: node --test tests/repair-bubbles-i1073.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPAIR_BUBBLE, createRepairBubbles, repairView, spreadBubbles } from '../public/js/repair-bubbles.js?v=2566caba';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** projectApi with one phase a job; `jobs`: { id: { status, perc } }. */
const api = (jobs) => ({
  status: (id) => jobs[id]?.status || null,
  percent: (id) => jobs[id]?.perc || 0,
  catalog: () => ({ jobs: Object.fromEntries(Object.keys(jobs).map((id) => [id, { phases: [{}] }])) }),
});

describe('what a bubble says', () => {
  it('Project available, then how far along it is, then nothing', () => {
    const job = { status: { status: 'open', phase: 0 } };
    const a = api({ r1: job });
    assert.deepEqual(repairView(a, 'r1').main, ['Project available']);
    job.status = { status: 'active', phase: 0 };
    job.perc = 0.122;
    assert.deepEqual(repairView(a, 'r1').main, ['12.2%', 'complete']);
    assert.equal(repairView(a, 'r1').alt, 'Project available');
    assert.equal(repairView(a, 'r1', { still: true }).alt, '', 'no taking turns with less motion asked for');
    job.status = { status: 'done', phase: 0 };
    assert.equal(repairView(a, 'r1'), null);
    assert.equal(repairView(a, 'not-known'), null);
  });
});

describe('close bubbles never cover each other', () => {
  const covers = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.tip - a.h < b.tip && b.tip - b.h < a.tip;

  it('alone they stay where they were asked', () => {
    assert.deepEqual(spreadBubbles([{ x: 0, tip: 100, w: 140, h: 38 }, { x: 400, tip: 90, w: 140, h: 38 }]), [100, 90]);
  });

  it('a yard of rocks side by side, gardens of other heights among them, none over another', () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ x: (i * 53) % 420, tip: 100 - (i % 4) * 17, w: 120 + (i % 3) * 15, h: i % 2 ? 38 : 31 }));
    const tips = spreadBubbles(rows);
    const set = rows.map((r, i) => ({ ...r, tip: tips[i] }));
    set.forEach((a, i) => set.slice(i + 1).forEach((b) => assert.equal(covers(a, b), false, JSON.stringify([a, b]))));
    tips.forEach((t, i) => assert.ok(t <= rows[i].tip, 'only ever up'));
  });
});

/** Just enough of Pixi for createJobIndicator. */
function fakePixi() {
  class Node {
    constructor() { Object.assign(this, { children: [], x: 0, y: 0, alpha: 1, visible: true, destroyed: false, on: {} }); this.handlers = {}; this.on = (k, f) => { this.handlers[k] = f; }; }
    addChild(...c) { this.children.push(...c); return c[0]; }
    removeChildren() { return this.children.splice(0); }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Node {}
  for (const k of ['clear', 'roundRect', 'poly', 'fill', 'stroke', 'rect', 'circle']) Graphics.prototype[k] = function chain() { return this; };
  class Text extends Node {
    constructor({ text, style }) { super(); Object.assign(this, { text, style, width: text.length * 8 }); }
  }
  class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
  return { Container: Node, Graphics, Text, Rectangle, Sprite: Node };
}

describe('a yard\'s bubbles', () => {
  const yard = (jobs) => {
    const opened = [];
    const engine = { PIXI: fakePixi(), entityLayer: null };
    engine.entityLayer = new engine.PIXI.Container();
    const bubbles = createRepairBubbles({ api: api(jobs), open: (eng, job) => opened.push([eng === engine, job]) });
    return { engine, bubbles, opened, roots: () => engine.entityLayer.children.filter((c) => !c.destroyed) };
  };

  it('one over each, over its top; a click opens that repair', () => {
    const y = yard({ a: { status: { status: 'open' } }, b: { status: { status: 'active' }, perc: 0.5 } });
    y.bubbles.show(y.engine, [{ job: 'a', x: 100, top: 500 }, { job: 'b', x: 600, top: 480 }]);
    y.bubbles.tick(false, 1000);
    assert.deepEqual(y.bubbles.words(), ['a:Project available', 'b:50.0% complete']);
    assert.deepEqual(y.roots().map((r) => [r.x, r.y]), [[100, 500 - REPAIR_BUBBLE.lift], [600, 480 - REPAIR_BUBBLE.lift]]);
    y.roots()[1].handlers.pointertap();
    assert.deepEqual(y.opened, [[true, 'b']]);
  });

  it('follows the work put in, goes when the repair is done and when you leave, and hides while you arrange', () => {
    const jobs = { a: { status: { status: 'open' } } };
    const y = yard(jobs);
    y.bubbles.show(y.engine, [{ job: 'a', x: 100, top: 500 }]);
    y.bubbles.tick(false, 1000);
    jobs.a = { status: { status: 'active' }, perc: 0.25 };
    y.bubbles.tick(false, 1000 + REPAIR_BUBBLE.readMs);
    assert.deepEqual(y.bubbles.words(), ['a:25.0% complete']);
    y.bubbles.tick(true, 1300);
    assert.equal(y.roots()[0].visible, false);
    y.bubbles.tick(false, 1310);
    assert.equal(y.roots()[0].visible, true);
    jobs.a = { status: { status: 'done' } };
    y.bubbles.tick(false, 2000);
    assert.equal(y.roots()[0].visible, false);
    y.bubbles.clear();
    assert.equal(y.roots().length, 0);
    y.bubbles.tick(false, 3000);
  });
});

describe('where they are put', () => {
  const homes = read('public/js/features/homes-feature.js');
  const street = read('public/js/features/home-street-mp-feature.js');

  it('your own yard, taken down with the scene and hidden in Cultivate and Decorate', () => {
    assert.match(homes, /repairBubbles\.show\(engine, bubbles\);/);
    assert.match(homes, /repairBubbles\.tick\(Boolean\(mode\)\);/);
    const clear = homes.slice(homes.indexOf('  onStreetClear(engine) {'), homes.indexOf('  onStreetEnter(street, engine) {'));
    assert.match(clear, /repairBubbles\.clear\(\);/);
  });

  it('a friend\'s, only for the repairs the site named for this visitor', () => {
    const draw = street.slice(street.indexOf('function drawProtosFor('), street.indexOf('function drawVisitProtos('));
    assert.ok(draw.indexOf('if (!registerVisitRestore(r, name)) continue;') < draw.indexOf('bubbles.push({ job: r.job'), 'none for a repair that is not open to them');
    assert.match(draw, /for \(const r of restores\)/);
    assert.match(street.slice(street.indexOf('    left() {'), street.indexOf('    restoreWire(item, yard)')), /repairBubbles\.clear\(\);/);
    // No other bubble in a visited yard.
    assert.equal((street.match(/repairBubbles\.show\(/g) || []).length, 1);
  });
});
