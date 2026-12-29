/**
 * I904: a Rook attack's rooks and scars climb over the pack, the top row and the player's badge.
 * Source: glitch-client TSMainView.as 313-320 (rook_damage_container and rook_attack_container are added
 * last, over the whole main view, and take no mouse), RookManager.as 1850-1876 (every point is picked on
 * StageBeacon.stage, the whole window). Keeping off open windows, one bird on a phone and the calm
 * version for Lite graphics are ours (Austin 2026-12-29).
 * Remake: js/ui/rook-overlay.js (the layer), js/rook-scratch.js (avoid, perches), features/rook-scratch-feature.js.
 * Run: node --test tests/rook-overlay.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOK_SCRATCH_SETTINGS, blockedAt, createRookScratch, onscreenPoint, peckStand, perchPoint } from '../public/js/rook-scratch.js?v=844007cc';
import { overlayAllowed, seededRng } from '../public/js/features/rook-scratch-feature.js?v=24d7a06e';
import { clampRect, createRookOverlay, cutOut, readPage } from '../public/js/ui/rook-overlay.js?v=74e4ea4f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = ROOK_SCRATCH_SETTINGS;
const VIEW = { w: 1000, h: 625 };
const PACK = { x: 210, y: 585, w: 590, h: 34 };
const TOP = { x: 10, y: 6, w: 980, h: 34 };
const CHAT = { x: 780, y: 40, w: 210, h: 420 };

function run(e, from, to, input, each = null) {
  for (let t = from; t <= to; t += 50) {
    e.update(t, { window: 'on', allowed: 3, view: VIEW, ...input });
    each?.(t);
  }
}

/** Enough of a page for the layer: elements with children, a style and a canvas context that counts its draws. */
function fakeDoc() {
  const el = (tag) => ({
    tag, children: [], style: {}, attrs: {}, className: '', width: 0, height: 0, draws: 0, parent: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); c.parent = this; return c; },
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; },
    getContext() { const me = this; return { clearRect() {}, drawImage() { me.draws += 1; } }; },
  });
  const wrap = el('div');
  return { wrap, createElement: el, getElementById: () => wrap };
}

describe('where the rooks go', () => {
  it('they peck the pack and the top row, and walk along them', () => {
    const e = createRookScratch({ rng: seededRng(11), view: VIEW });
    const beaks = new Set();
    let walked = 0;
    run(e, 1000, 240000, { perches: [PACK, TOP] }, () => {
      for (const d of e.damages) if (d.kind === 'peck' && d.visible) beaks.add(d.beak);
      for (const r of e.rooks) if (r.perch && r.move) walked += 1;
    });
    const on = (r) => [...beaks].filter((b) => blockedAt(b, [r])).length;
    assert.ok(on(PACK) > 0, 'a peck on the pack');
    assert.ok(on(TOP) > 0, 'a peck on the top row');
    assert.ok(walked > 0, 'a walk to or along a row');
  });
  it('never to an open window or the box being typed in, whatever the dice', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const e = createRookScratch({ rng: seededRng(seed), view: VIEW });
      run(e, 1000, 90000, { perches: [PACK, TOP], avoid: [CHAT] }, () => {
        for (const d of e.damages) {
          if (d.kind === 'peck') assert.equal(blockedAt(d.beak, [CHAT]), false);
          else assert.equal(blockedAt(d, [CHAT]), false);
        }
        for (const r of e.rooks) if (r.state === 'AT_ATTACK_PNT') assert.equal(blockedAt(r, [CHAT]), false);
      });
    }
  });
  it('a window opened over a rook sends it off, and its hole is free again', () => {
    const e = createRookScratch({ rng: seededRng(3), view: VIEW });
    let t = 1000;
    for (; t < 200000 && !e.rooks.some((r) => r.state === 'AT_ATTACK_PNT'); t += 50) e.update(t, { window: 'on', allowed: 1, view: VIEW, perches: [PACK, TOP] });
    const r = e.rooks.find((x) => x.state === 'AT_ATTACK_PNT');
    const hole = r.target;
    e.update(t, { window: 'on', allowed: 1, view: VIEW, perches: [PACK, TOP], avoid: [{ x: r.x - 80, y: r.y - 80, w: 160, h: 160 }] });
    assert.equal(r.state, 'MOVING_OFFSCREEN');
    assert.equal(hole.by, null);
  });
  it('a window over everything: no place to stand, no error, and they come back after', () => {
    const all = [{ x: 0, y: 0, ...VIEW }];
    assert.equal(onscreenPoint(seededRng(1), VIEW, S, all), null);
    assert.equal(perchPoint(seededRng(1), [PACK], S, all), null);
    assert.equal(peckStand({ x: 300, y: 300 }, { x: 0, y: 0 }, 100, VIEW, all), null);
    const e = createRookScratch({ rng: seededRng(5), view: VIEW });
    run(e, 1000, 40000, { avoid: all, perches: [PACK] });
    assert.equal(e.rooks.some((r) => r.state === 'AT_ATTACK_PNT'), false);
    let back = false;
    run(e, 40050, 90000, { perches: [PACK] }, () => { back ||= e.rooks.some((r) => r.state === 'AT_ATTACK_PNT' || (r.state === 'MOVING_ONSCREEN' && r.visible)); });
    assert.ok(back);
  });
  it('a rook that pecks a row stands inside the window, its beak on the mark', () => {
    for (const from of [{ x: 500, y: -300 }, { x: -300, y: 20 }, { x: 1300, y: 900 }]) {
      const at = peckStand({ x: 400, y: 20 }, from, 110, VIEW);
      assert.ok(at.x > 0 && at.x < VIEW.w && at.y >= 20 && at.y < VIEW.h);
      assert.ok(Math.abs(Math.hypot(at.x - 400, at.y - 20) - 110) < 0.01);
    }
  });
});

describe('who sees it', () => {
  it('a player who chose Lite graphics, safe or simple graphics keeps the calm version; a phone does not by itself', () => {
    assert.equal(overlayAllowed({}), true);
    assert.equal(overlayAllowed({ lite: true, device: 'phone' }), true);
    assert.equal(overlayAllowed({ lite: true, device: 'phone', choice: 'on' }), false);
    assert.equal(overlayAllowed({ lite: true, device: 'phone', safe: true }), false);
    assert.equal(overlayAllowed({ lite: true, device: 'computer' }), false);
    assert.equal(overlayAllowed({ choice: 'on' }), false);
  });
  it('one bird at a time on a phone', () => {
    const src = readFileSync(join(root, 'public/js/features/rook-scratch-feature.js'), 'utf8');
    assert.match(src, /deviceKind\(\) === 'phone' \? Math\.min\(1, allowed\) : allowed/);
    const e = createRookScratch({ rng: seededRng(2), view: { w: 400, h: 860 } });
    run(e, 1000, 120000, { allowed: 1, view: { w: 400, h: 860 } }, () => assert.ok(e.rooks.length <= 1));
  });
});

describe('the layer', () => {
  const cell = [0, 0, 0, 40, 20, -10, -5, 0.45];
  const rook = (o = {}) => ({ id: 'r1', group: 'rooks', x: 10, y: 20, r: 0, wh: 300, image: {}, cell, key: 'rook:1', cols: null, ...o });
  it('is on the page only while there is something to draw', () => {
    const doc = fakeDoc();
    const L = createRookOverlay({ doc });
    L.paint([], 1);
    assert.equal(doc.wrap.children.length, 0);
    L.paint([rook(), rook({ id: 5, group: 'damage' })], 1);
    assert.equal(doc.wrap.children.length, 1);
    assert.equal(L.size, 2);
    L.paint([rook()], 1);
    assert.equal(L.size, 1);
    L.paint([], 1);
    assert.equal(doc.wrap.children.length, 0);
    assert.equal(L.root, null);
    assert.equal(L.size, 0);
  });
  it('draws a picture once, then only moves it', () => {
    const doc = fakeDoc();
    const L = createRookOverlay({ doc });
    for (let i = 0; i < 30; i++) L.paint([rook({ x: i })], 1);
    const el = doc.wrap.children[0].children[1].children[0];
    assert.equal(el.draws, 1);
    assert.match(el.style.transform, /translate\(29\.00px/);
    L.paint([rook({ key: 'rook:2' })], 1);
    assert.equal(el.draws, 2);
  });
  it('takes no click and is not read out', () => {
    const doc = fakeDoc();
    createRookOverlay({ doc }).paint([rook()], 1);
    assert.equal(doc.wrap.children[0].attrs['aria-hidden'], 'true');
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /\.rook-overlay \{[^}]*pointer-events: none/);
    const src = readFileSync(join(root, 'public/js/ui/rook-overlay.js'), 'utf8');
    assert.doesNotMatch(src, /addEventListener|tabIndex|\.focus\(/);
  });
  it('the box being typed in is found by its focus, with room around it, and only while it is on show', () => {
    const was = globalThis.getComputedStyle;
    globalThis.getComputedStyle = () => ({ visibility: 'visible', display: 'block', opacity: '1' });
    try {
      const box = { hidden: false, closest: () => null, matches: (q) => q.includes('textarea'), getBoundingClientRect: () => ({ left: 100, top: 600, right: 400, bottom: 640, width: 300, height: 40 }) };
      const doc = { defaultView: { innerWidth: 1000, innerHeight: 650 }, querySelectorAll: () => [], activeElement: box };
      assert.deepEqual(readPage(doc).typing, { x: 88, y: 588, w: 324, h: 62 });
      box.hidden = true;
      assert.equal(readPage(doc).typing, null);
      doc.activeElement = null;
      assert.equal(readPage(doc).typing, null);
    } finally { globalThis.getComputedStyle = was; }
  });
  it('windows are cut out of it, two over each other too', () => {
    assert.equal(cutOut([], 100, 100), '');
    const inside = (path, x, y) => path.match(/M[^Z]+Z/g).some((b) => {
      const [, x0, y0, x1, y1] = b.match(/M(\d+) (\d+)H(\d+)V(\d+)/).map(Number);
      return x > x0 && x < x1 && y > y0 && y < y1;
    });
    const p = cutOut([{ x: 10, y: 10, w: 40, h: 40 }, { x: 30, y: 30, w: 40, h: 40 }], 100, 100);
    for (const [x, y] of [[20, 20], [40, 40], [60, 60]]) assert.equal(inside(p, x, y), false, `${x},${y}`);
    for (const [x, y] of [[5, 5], [60, 20], [20, 60], [90, 90]]) assert.equal(inside(p, x, y), true, `${x},${y}`);
    assert.equal(cutOut([{ x: 0, y: 0, w: 100, h: 100 }], 100, 100), 'path("M0 0Z")');
    assert.deepEqual(clampRect({ left: -5, top: 5, right: 50, bottom: 200 }, 100, 100), { x: 0, y: 5, w: 50, h: 95 });
  });
});
