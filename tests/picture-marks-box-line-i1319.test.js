/**
 * I1319 (Austin 2026-12-31): a box or a drawn line on a report's picture, beside the ring of G808
 * (js/ui/picture-marks.js). A box is dragged out and pulled by its corners; a line follows the hand, is
 * smoothed and stops at MARKS.lineMost. The keys, Undo, Clear and the limit of three are the ring's own.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MARKS, MARK_TEXT, boxCorners, clampMark, createMarker, dragBox, lineLength, paintRings, ringKey, smoothLine, tidyRings } from '../public/js/ui/picture-marks.js?v=a804bc6e';

const W = 1000;
const H = 500;
const near = (a, b, e = 1e-3) => Math.abs(a - b) < e;

class Node {
  constructor(tag, doc) { Object.assign(this, { tag, ownerDocument: doc, children: [], attrs: {}, on: {}, style: {}, hidden: false, disabled: false, text: '' }); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = n; }
  addEventListener(k, fn) { (this.on[k] ||= []).push(fn); }
  focus() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 500 }; }
  set textContent(t) { this.children = []; this.text = t; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  all() { return [this, ...this.children.flatMap((c) => c.all?.() || [])]; }
  fire(k, init = {}) { for (const fn of this.on[k] || []) fn({ button: 0, pointerId: 1, preventDefault() {}, stopPropagation() {}, ...init }); }
}
function marker() {
  const doc = { createElement: (t) => new Node(t, doc), createTextNode: (t) => Object.assign(new Node('#text', doc), { text: t }) };
  const root = new Node('div', doc);
  const saved = [];
  const m = createMarker({ doc, root, frame: new Node('div', doc), size: () => ({ w: W, h: H }) });
  m.show({ rings: [], history: [], save: (s) => saved.push(s) });
  const btn = (k) => m.bar.all().find((n) => `data-picture-marks-${k}` in n.attrs);
  const drag = (...pts) => {
    m.layer.fire('pointerdown', { clientX: pts[0][0], clientY: pts[0][1] });
    for (const [clientX, clientY] of pts.slice(1)) m.layer.fire('pointermove', { clientX, clientY });
    m.layer.fire('pointerup', { clientX: pts.at(-1)[0], clientY: pts.at(-1)[1] });
  };
  return { m, btn, drag, saved, live: () => btn('live').textContent };
}

describe('I1319 a box', () => {
  it('is dragged out, then pulled by a corner with the far corner still, as one Undo step', () => {
    const { m, btn, drag, live } = marker();
    btn('box').fire('click');
    assert.equal(btn('box').attrs['aria-pressed'], 'true');
    assert.equal(btn('circle').attrs['aria-pressed'], 'false');
    drag([100, 100], [300, 200]);
    assert.equal(m.rings[0].kind, 'box');
    assert.deepEqual(boxCorners(m.rings[0]).map((c) => c.map((v) => Math.round(v * 1000) / 1000)), [[0.1, 0.2], [0.3, 0.2], [0.3, 0.4], [0.1, 0.4]]);
    assert.equal(live(), 'Box 1, top left.');
    drag([302, 203], [500, 350], [700, 450]);
    assert.equal(m.rings.length, 1, 'pulled, not another');
    const c = boxCorners(m.rings[0]);
    assert.ok(near(c[0][0], 0.1) && near(c[0][1], 0.2) && near(c[2][0], 0.7) && near(c[2][1], 0.9), JSON.stringify(c));
    m.undo();
    assert.ok(near(boxCorners(m.rings[0])[2][0], 0.3));
  });

  it('pulls still work on the third mark, and past the far corner', () => {
    const { m, btn, drag } = marker();
    btn('box').fire('click');
    drag([100, 100], [200, 200]);
    drag([400, 100], [500, 200]);
    drag([700, 100], [800, 200]);
    drag([700, 200], [900, 50]);
    assert.equal(m.rings.length, 3);
    const c = boxCorners(m.rings[2]);
    assert.ok(near(c[0][0], 0.8) && near(c[2][0], 0.9) && near(c[0][1], 0.1) && near(c[2][1], 0.2), JSON.stringify(c));
  });

  it('takes the ring\'s keys', () => {
    let s = ringKey({ rings: [], sel: -1, tool: 'box' }, 'Enter', {}, W, H);
    assert.equal(s.rings[0].kind, 'box');
    s = ringKey(s, 'ArrowRight', {}, W, H);
    assert.ok(near(s.rings[0].x, 0.5 + MARKS.step));
    const was = s.rings[0].rx;
    s = ringKey(s, 'ArrowRight', { shift: true }, W, H);
    assert.ok(near(s.rings[0].rx, was * (1 + MARKS.grow)));
    assert.equal(s.rings[0].kind, 'box');
  });
});

describe('I1319 a drawn line', () => {
  const shaky = Array.from({ length: 80 }, (_, i) => [0.1 + i * 0.005, 0.5 + (i % 2 ? 0.01 : -0.01)]);

  it('is smoothed, its ends where they were drawn', () => {
    const out = smoothLine(shaky, W, H);
    assert.deepEqual(out[0].map((v) => Math.round(v * 1e4) / 1e4), shaky[0].map((v) => Math.round(v * 1e4) / 1e4));
    assert.ok(near(out.at(-1)[0], shaky.at(-1)[0], 0.01));
    const wobble = (pts) => Math.max(...pts.slice(5, -5).map((p) => Math.abs(p[1] - 0.5)));
    assert.ok(wobble(out) < 0.5 * wobble(shaky), `${wobble(out)}`);
  });

  it('stops at the longest it may be', () => {
    const scribble = Array.from({ length: 4000 }, (_, i) => [0.5 + 0.4 * Math.sin(i / 9), 0.5 + 0.4 * Math.cos(i / 7)]);
    const out = smoothLine(scribble, W, H);
    assert.ok(lineLength(out, W, H) <= MARKS.lineMost + 0.05, `${lineLength(out, W, H)}`);
    assert.ok(out.length < 400);
  });

  it('follows the hand; a tap draws nothing and says how; Enter cannot draw one', () => {
    const { m, btn, drag, live } = marker();
    btn('line').fire('click');
    drag([100, 100], [200, 150], [300, 100], [400, 180]);
    assert.equal(m.rings[0].kind, 'line');
    assert.ok(m.rings[0].pts.length > 10);
    assert.equal(live(), 'Line 1, top left.');
    drag([500, 200]);
    assert.equal(m.rings.length, 1);
    assert.equal(live(), MARK_TEXT.lineTap);
    m.layer.fire('keydown', { key: 'Enter' });
    assert.equal(live(), MARK_TEXT.lineKeys);
    m.layer.fire('keydown', { key: 'ArrowRight' });
    assert.ok(near(m.rings[0].pts[0][0], 0.1 + MARKS.step));
  });

  it('stays on the picture, and is kept whole', () => {
    const c = clampMark({ kind: 'line', pts: [[0.9, 0.5], [1.1, 0.6]] }, W, H);
    assert.ok(near(c.pts[0][0], 0.8) && near(c.pts[1][0], 1));
    const kept = tidyRings([{ kind: 'line', pts: [[0.1, 0.1], [0.2, 0.2]] }, { x: 0.5, y: 0.5, rx: 0.1, ry: 0.1 }], W, H);
    assert.equal(kept[0].pts.length, 2);
    assert.deepEqual(Object.keys(kept[1]), ['x', 'y', 'rx', 'ry'], 'a ring is stored as before');
  });
});

describe('I1319 in the picture that is sent, and in the bar', () => {
  it('paints a box and a line as pixels, red with a white edge, and leaves the rest', () => {
    const w = 200;
    const h = 120;
    const base = new Uint8ClampedArray(w * h * 4).fill(90);
    const data = base.slice();
    paintRings(data, w, h, [dragBox(0.1, 0.2, 0.5, 0.8, w, h), { kind: 'line', pts: [[0.6, 0.5], [0.9, 0.5]] }]);
    const at = (x, y) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
    assert.deepEqual(at(60, 24), [238, 34, 34], 'the top edge');
    assert.deepEqual(at(20, 60), [238, 34, 34], 'the left edge');
    assert.deepEqual(at(150, 60), [238, 34, 34], 'the line');
    assert.ok(at(150, 63).every((v) => v > 150), 'its white edge');
    assert.deepEqual(at(60, 60), [90, 90, 90], 'inside the box');
    assert.deepEqual(at(150, 90), [90, 90, 90]);
  });

  it('a tool pressed again puts marking away, as Circle did', () => {
    const { m, btn } = marker();
    btn('line').fire('click');
    assert.equal(m.tool, 'line');
    btn('line').fire('click');
    assert.equal(m.marking, false);
    btn('circle').fire('click');
    assert.equal(m.marking, true);
    assert.match(m.bar.textContent, /Drag around the problem/);
  });
});
