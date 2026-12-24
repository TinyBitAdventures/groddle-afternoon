/**
 * #1610 (iPhone 430x873): "When I accidentally zoomed in on the screen, the game magnifies on my sprite
 * and I can't zoom out, losing access to menus. I restarted to get out." iOS Safari's own page zoom got
 * stuck: the street canvas (js/touch-pinch.js) and the Map's canvas (js/map-zoom.js) took every touch
 * (touch-action none) and cancelled iOS's gesture events, and the body allowed only pan-x pan-y.
 * Now (js/page-zoom-guard.js) while visualViewport.scale is above 1 on a touch device, those canvases,
 * the body and the root allow pinch zoom, the gesture events go through and the game's own pinch
 * waits; back at scale 1 everything is as before. Computers never change.
 * Run: node --test tests/page-zoom-trap-1610.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installPinchZoom } from '../public/js/touch-pinch.js?v=344899a2';
import { createMapZoom } from '../public/js/map-zoom.js?v=6c8f6b2f';
import { guardPageZoom, pageScaleZoomed, pageZoomed, ZOOMED_TOUCH_ACTION } from '../public/js/page-zoom-guard.js?v=6456fdc2';

/** A fake element: listeners, style, dataset, attributes. */
function fakeEl(doc = null) {
  const on = {};
  const attrs = {};
  const el = {
    ownerDocument: doc,
    style: { setProperty() {} },
    dataset: {},
    on,
    addEventListener: (t, fn) => { (on[t] ||= []).push(fn); },
    removeEventListener: (t, fn) => { on[t] = (on[t] || []).filter((g) => g !== fn); },
    fire(type, ev = {}) {
      const e = { type, pointerType: 'touch', isTrusted: true, pointerId: 1, clientX: 0, clientY: 0, button: 0, defaultPrevented: false, target: null, ...ev };
      e.preventDefault = () => { e.defaultPrevented = true; };
      e.stopPropagation = () => {};
      for (const fn of on[type] || []) fn(e);
      return e;
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => attrs[k] ?? null,
    toggleAttribute: (k, v) => { if (v) attrs[k] = ''; else delete attrs[k]; },
    appendChild() {},
    querySelector: () => ({ disabled: false }),
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 }),
    setPointerCapture() {},
    releasePointerCapture() {},
  };
  return el;
}

/** A phone (or a computer): a visualViewport whose scale the test sets, and a page. */
function fakePage({ touch = 5 } = {}) {
  const vvOn = {};
  const vv = {
    scale: 1,
    addEventListener: (t, fn) => { (vvOn[t] ||= []).push(fn); },
    removeEventListener: (t, fn) => { vvOn[t] = (vvOn[t] || []).filter((g) => g !== fn); },
  };
  const frames = [];
  const win = {
    navigator: { maxTouchPoints: touch },
    visualViewport: vv,
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    cancelAnimationFrame() {},
  };
  const doc = { addEventListener() {}, defaultView: win };
  doc.documentElement = fakeEl(doc);
  doc.body = fakeEl(doc);
  doc.body.style.touchAction = '';
  doc.createElement = () => fakeEl(doc);
  win.document = doc;
  const zoom = (scale) => {
    vv.scale = scale;
    for (const fn of vvOn.resize || []) fn();
  };
  const frame = () => { for (const fn of frames.splice(0)) fn(); };
  return { win, doc, vv, vvOn, zoom, frame };
}

function street(page) {
  const canvas = fakeEl(page.doc);
  let level = 0;
  const taps = [];
  const api = installPinchZoom({
    canvas,
    tap: (e) => taps.push(e.pointerId),
    getLevel: () => level,
    setLevel: (z) => { level = z; },
    span: () => 2,
    win: page.win,
  });
  const pinch = (from, to) => {
    canvas.fire('pointerdown', { pointerId: 1, clientX: 200 - from / 2, clientY: 300 });
    canvas.fire('pointerdown', { pointerId: 2, clientX: 200 + from / 2, clientY: 300 });
    canvas.fire('pointermove', { pointerId: 2, clientX: 200 - from / 2 + to, clientY: 300 });
    page.frame();
    canvas.fire('pointerup', { pointerId: 2, clientX: 200 - from / 2 + to, clientY: 300 });
    canvas.fire('pointerup', { pointerId: 1, clientX: 200 - from / 2, clientY: 300 });
  };
  return { canvas, api, taps, pinch, level: () => level };
}

describe('js/page-zoom-guard.js', () => {
  it('reads a zoomed page from the visual viewport, touch devices only', () => {
    assert.equal(pageScaleZoomed(1), false);
    assert.equal(pageScaleZoomed(1.005), false);
    assert.equal(pageScaleZoomed(2.5), true);
    assert.equal(pageScaleZoomed(undefined), false);
    const phone = fakePage();
    phone.vv.scale = 2.5;
    assert.equal(pageZoomed(phone.win), true);
    const computer = fakePage({ touch: 0 });
    computer.vv.scale = 2.5;
    assert.equal(pageZoomed(computer.win), false, 'a trackpad pinch on a computer is never touched');
    assert.equal(pageZoomed(undefined), false);
  });

  it('puts the canvas, body and root back as they were, and a computer never installs', () => {
    const page = fakePage();
    page.doc.body.style.touchAction = 'pan-y';
    const el = fakeEl(page.doc);
    el.style.touchAction = 'none';
    const seen = [];
    const g = guardPageZoom(el, { win: page.win, onChange: (z) => seen.push(z) });
    assert.equal(g.zoomed(), false);
    page.zoom(3);
    assert.equal(el.style.touchAction, ZOOMED_TOUCH_ACTION);
    assert.equal(page.doc.body.style.touchAction, ZOOMED_TOUCH_ACTION);
    assert.equal(page.doc.documentElement.style.touchAction, ZOOMED_TOUCH_ACTION);
    assert.equal(page.doc.documentElement.dataset.pageZoom, 'on');
    page.zoom(1);
    assert.equal(el.style.touchAction, 'none');
    assert.equal(page.doc.body.style.touchAction, 'pan-y');
    assert.equal(page.doc.documentElement.style.touchAction, '');
    assert.equal(page.doc.documentElement.dataset.pageZoom, undefined);
    assert.deepEqual(seen, [true, false]);
    page.zoom(2);
    g.destroy();
    assert.equal(el.style.touchAction, 'none', 'destroy while zoomed restores');
    assert.equal(page.doc.documentElement.dataset.pageZoom, undefined);
    assert.equal((page.vvOn.resize || []).length, 0);

    const computer = fakePage({ touch: 0 });
    const c = fakeEl(computer.doc);
    c.style.touchAction = 'none';
    guardPageZoom(c, { win: computer.win });
    computer.zoom(2.5);
    assert.equal(c.style.touchAction, 'none');
    assert.equal((computer.vvOn.resize || []).length, 0);
  });
});

describe('#1610 the street canvas (js/touch-pinch.js)', () => {
  it('a zoomed page can be pinched back out over the street', () => {
    const page = fakePage();
    const s = street(page);
    assert.equal(s.canvas.style.touchAction, 'none', 'at scale 1 the canvas takes every touch');
    page.zoom(2.5);
    assert.equal(s.canvas.style.touchAction, ZOOMED_TOUCH_ACTION, 'zoomed: the browser may pinch');
    assert.equal(page.doc.body.style.touchAction, ZOOMED_TOUCH_ACTION);
    assert.equal(s.canvas.fire('gesturestart').defaultPrevented, false, 'iOS gesturestart goes through');
    assert.equal(s.canvas.fire('gesturechange').defaultPrevented, false, 'iOS gesturechange goes through');
    s.pinch(200, 60);
    assert.equal(s.level(), 0, 'the world zoom stays put while the page pinches');
    assert.deepEqual(s.taps, [], 'a pinch is never a tap');
    s.canvas.fire('pointerdown', { pointerId: 7, clientX: 100, clientY: 100 });
    s.canvas.fire('pointerup', { pointerId: 7, clientX: 100, clientY: 100 });
    assert.deepEqual(s.taps, [7], 'a tap still acts while zoomed');
  });

  it('back at scale 1 the game pinch is the game pinch again', () => {
    const page = fakePage();
    const s = street(page);
    page.zoom(2.5);
    page.zoom(1);
    assert.equal(s.canvas.style.touchAction, 'none');
    assert.equal(page.doc.body.style.touchAction, '');
    assert.equal(s.canvas.fire('gesturestart').defaultPrevented, true);
    s.pinch(60, 200);
    assert.ok(s.level() > 0, `the world zooms in (${s.level()})`);
    s.api.destroy();
    assert.equal((page.vvOn.resize || []).length, 0);
  });

  it('a computer is unchanged', () => {
    const page = fakePage({ touch: 0 });
    const s = street(page);
    page.zoom(2.5);
    assert.equal(s.canvas.style.touchAction, 'none');
    assert.equal(s.canvas.fire('gesturestart').defaultPrevented, true);
  });
});

describe('#1610 the Map canvas (js/map-zoom.js)', () => {
  const mapRig = () => {
    const page = fakePage();
    const canvas = fakeEl(page.doc);
    const svg = fakeEl(page.doc);
    svg.setAttribute('viewBox', '0 0 760 460');
    const z = createMapZoom(canvas, { doc: page.doc });
    z.attach(svg, 'r1');
    return { page, canvas, svg, z };
  };

  it('a zoomed page lets the Map canvas pinch the page, not the map', () => {
    const { page, canvas, svg } = mapRig();
    const before = svg.getAttribute('viewBox');
    page.zoom(2.5);
    assert.equal(canvas.style.touchAction, ZOOMED_TOUCH_ACTION);
    assert.equal(canvas.fire('gesturestart', { scale: 1 }).defaultPrevented, false, 'Safari gesturestart goes through');
    canvas.fire('pointerdown', { pointerId: 1, clientX: 150, clientY: 150 });
    canvas.fire('pointerdown', { pointerId: 2, clientX: 250, clientY: 150 });
    canvas.fire('pointermove', { pointerId: 2, clientX: 380, clientY: 150 });
    assert.equal(svg.getAttribute('viewBox'), before, 'the map does not zoom under a page pinch');
  });

  it('back at scale 1 the Map pinches itself again', () => {
    const { page, canvas, svg } = mapRig();
    page.zoom(2.5);
    page.zoom(1);
    assert.equal(canvas.style.touchAction || '', '', 'the style sheet (none) again');
    assert.equal(canvas.fire('gesturestart', { scale: 1 }).defaultPrevented, true);
    canvas.fire('gestureend');
    const before = svg.getAttribute('viewBox');
    canvas.fire('pointerdown', { pointerId: 1, clientX: 150, clientY: 150 });
    canvas.fire('pointerdown', { pointerId: 2, clientX: 250, clientY: 150 });
    canvas.fire('pointermove', { pointerId: 2, clientX: 380, clientY: 150 });
    assert.notEqual(svg.getAttribute('viewBox'), before, 'two fingers zoom the map');
  });
});
