/**
 * PINCH PREVIEW (Austin 2026-11-13 on his iPhone: "The phone zoom in/out flickers and is mostly black
 * during the zoom itself"): a pinch resized the renderer once a frame, after Pixi had drawn, so the
 * screen showed the cleared canvas. Now js/touch-pinch.js says when a pinch begins and ends, game.js
 * scales only app.stage between, and sizes the renderer once, drawing at once, when the fingers lift.
 * Run: node --test tests/phone-pinch-preview.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installPinchZoom } from '../public/js/touch-pinch.js?v=123407e6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const fnBody = (name) => {
  const at = game.indexOf(`function ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at));
};

/** A canvas that keeps its listeners, and touch events as the browser sends them. */
function rig() {
  const on = {};
  const canvas = { style: {}, addEventListener: (t, fn) => { on[t] = fn; }, removeEventListener: (t) => { delete on[t]; }, setPointerCapture() {} };
  const log = [];
  let level = 0;
  const frames = [];
  const win = { requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; }, cancelAnimationFrame: () => {} };
  const api = installPinchZoom({
    canvas,
    tap: () => log.push('tap'),
    getLevel: () => level,
    setLevel: (z) => { level = z; log.push(`level ${z}`); },
    span: () => 2,
    begin: () => log.push('begin'),
    end: () => log.push('end'),
    win,
  });
  const ev = (type, id, x, y = 300) => on[type]({ type, pointerType: 'touch', isTrusted: true, pointerId: id, clientX: x, clientY: y });
  const frame = () => { const fns = frames.splice(0); for (const fn of fns) fn(); };
  return { api, ev, frame, log, on };
}

describe('js/touch-pinch.js: begin before the first level, end after the last', () => {
  it('a pinch that moves: begin once, levels once a frame, end once after the final level', () => {
    const { ev, frame, log } = rig();
    ev('pointerdown', 1, 150);
    ev('pointerdown', 2, 250);
    assert.deepEqual(log, [], 'two fingers down alone begin nothing');
    ev('pointermove', 2, 300);
    assert.deepEqual(log, ['begin']);
    ev('pointermove', 2, 350);
    frame();
    assert.deepEqual(log, ['begin', 'level 1']);
    ev('pointermove', 2, 300);
    ev('pointerup', 2, 300);
    assert.deepEqual(log, ['begin', 'level 1', 'level 0.58', 'end']);
    ev('pointerup', 1, 150);
    assert.deepEqual(log, ['begin', 'level 1', 'level 0.58', 'end'], 'no tap after a pinch, no second end');
  });
  it('a two-finger tap (no spread) never begins or ends', () => {
    const { ev, log } = rig();
    ev('pointerdown', 1, 150);
    ev('pointerdown', 2, 250);
    ev('pointermove', 2, 252);
    ev('pointerup', 2, 252);
    ev('pointerup', 1, 150);
    assert.deepEqual(log, []);
  });
  it('a cancelled pinch still ends; one finger is a tap with no begin', () => {
    const a = rig();
    a.ev('pointerdown', 1, 150);
    a.ev('pointerdown', 2, 250);
    a.ev('pointermove', 2, 320);
    a.ev('pointercancel', 1, 150);
    assert.equal(a.log[0], 'begin');
    assert.equal(a.log.at(-1), 'end');
    const b = rig();
    b.ev('pointerdown', 1, 150);
    b.ev('pointerup', 1, 152);
    assert.deepEqual(b.log, ['tap']);
  });
  it('destroy mid-pinch ends it', () => {
    const { api, ev, log } = rig();
    ev('pointerdown', 1, 150);
    ev('pointerdown', 2, 250);
    ev('pointermove', 2, 320);
    api.destroy();
    assert.deepEqual(log, ['begin', 'end']);
  });
});

describe('#2051: taps a tablet lost', () => {
  /** A canvas in a page with a clock; `ev` sends any pointer or click event. */
  function tablet() {
    const on = {};
    const add = (t, fn) => { on[t] = fn; };
    const page = { visibilityState: 'visible', addEventListener: add, removeEventListener() {} };
    const canvas = { style: {}, ownerDocument: page, addEventListener: add, removeEventListener() {}, setPointerCapture() {} };
    const log = [];
    let t = 1000;
    let level = 0;
    const win = { requestAnimationFrame: (fn) => { fn(); return 0; }, cancelAnimationFrame() {}, addEventListener: add, removeEventListener() {} };
    installPinchZoom({ canvas, win, now: () => t, tap: (e) => log.push(`tap ${e.clientX}`), getLevel: () => level, setLevel: (z) => { level = z; }, span: () => 2, begin: () => log.push('begin'), end: () => log.push('end') });
    const ev = (type, id, x, more = {}) => on[type]({ type, pointerType: 'touch', isTrusted: true, pointerId: id, clientX: x, clientY: 300, isPrimary: false, ...more });
    return { ev, log, page, on, wait: (ms) => { t += ms; } };
  }
  const first = { isPrimary: true };
  it('a finger that strays 15 px is still a tap; 25 px is a drag', () => {
    const { ev, log } = tablet();
    ev('pointerdown', 1, 100, first); ev('pointermove', 1, 115); ev('pointerup', 1, 115);
    ev('pointerdown', 2, 200, first); ev('pointermove', 2, 225); ev('pointerup', 2, 225);
    assert.deepEqual(log, ['tap 100']);
  });
  it('a finger whose lift never came is forgotten by the next first finger, the page losing focus or being hidden', () => {
    const { ev, log, page, on } = tablet();
    ev('pointerdown', 1, 100, first);
    ev('pointerdown', 2, 200, first); ev('pointerup', 2, 200);
    ev('pointerdown', 3, 100, first);
    on.blur();
    ev('pointerdown', 4, 300); ev('pointerup', 4, 300);
    ev('pointerdown', 5, 100, first);
    page.visibilityState = 'hidden'; on.visibilitychange();
    ev('pointerdown', 6, 400); ev('pointerup', 6, 400);
    assert.deepEqual(log, ['tap 200', 'tap 300', 'tap 400']);
  });
  it('a finger another element took is let go, and a lift just after that word still taps', async () => {
    const { ev, log } = tablet();
    ev('pointerdown', 1, 100, first); ev('lostpointercapture', 1, 100); ev('pointerup', 1, 100);
    ev('pointerdown', 2, 200, first); ev('lostpointercapture', 2, 200);
    await new Promise((r) => setTimeout(r, 90));
    ev('pointerdown', 3, 300); ev('pointerup', 3, 300);
    assert.deepEqual(log, ['tap 100', 'tap 300']);
  });
  it('beside a finger resting on the street a quick tap taps, again and again; spreading is still a pinch', () => {
    const { ev, log, wait } = tablet();
    ev('pointerdown', 1, 100, first);
    wait(400);
    ev('pointerdown', 2, 500); ev('pointermove', 2, 510); wait(90); ev('pointerup', 2, 510);
    ev('pointerdown', 3, 600); wait(90); ev('pointerup', 3, 600);
    assert.deepEqual(log, ['tap 500', 'tap 600'], 'before: neither');
    ev('pointerdown', 4, 500); ev('pointermove', 4, 560); ev('pointerup', 4, 560);
    ev('pointerdown', 5, 500); wait(800); ev('pointerup', 5, 500);
    ev('pointerup', 1, 100);
    assert.deepEqual(log, ['tap 500', 'tap 600', 'begin', 'end'], 'and a long second press, or the resting finger, is none');
  });
  it('a press Safari calls off and then sends as a click is one tap; a late or far click, or a drag called off, is none', () => {
    const { ev, log, wait } = tablet();
    ev('pointerdown', 1, 100, first); ev('pointercancel', 1, 100); wait(100); ev('click', 1, 102); ev('click', 1, 102);
    ev('pointerdown', 2, 200, first); ev('pointercancel', 2, 200); wait(900); ev('click', 2, 200);
    ev('pointerdown', 3, 300, first); ev('pointercancel', 3, 300); ev('click', 3, 400);
    ev('pointerdown', 4, 400, first); ev('pointermove', 4, 460); ev('pointercancel', 4, 460); ev('click', 4, 400);
    ev('pointerdown', 5, 500, first); ev('pointerup', 5, 500); ev('click', 5, 500);
    assert.deepEqual(log, ['tap 100', 'tap 500']);
  });
});

describe('game.js: no renderer resize while a pinch is live', () => {
  it('the pinch wires begin and end to the preview', () => {
    assert.match(game, /begin: \(\) => beginPinchPreview\(\),\n\s*end: \(\) => endPinchPreview\(\),/);
  });
  it('the stage only scales during the preview; the renderer, CSS band and resize relay wait', () => {
    const sync = fnBody('syncLocationViewHeight');
    assert.match(sync, /if \(root && !stage\.pinned && !pinchPreview\) \{/);
    assert.match(sync, /if \(pinchPreview && app\?\.stage\) app\.stage\.scale\.set\(STAGE_SCALE \/ pinchPreview\.scale\);/);
    assert.match(sync, /if \(!pinchPreview\) resizeRendererToView\(stage\.cssWidth\);/);
    assert.doesNotMatch(sync, /app\.renderer\.resize\(/, 'every resize goes through resizeRendererToView');
    assert.match(fnBody('syncRenderResolution'), /if \(!app\?\.renderer \|\| !app\.canvas \|\| pinchPreview\) return;/);
    const apply = fnBody('applyWorldZoom');
    assert.ok(apply.indexOf('if (pinchPreview) return;') < apply.indexOf("dispatchEvent(new Event('resize'))"));
  });
  it('the lift sizes the renderer once, then draws in the same task', () => {
    const end = fnBody('endPinchPreview');
    const order = ['pinchPreview = null;', 'app.stage.scale.set(1);', 'resizeRendererToView(', 'app.render();', "dispatchEvent(new Event('resize'))"].map((s) => end.indexOf(s));
    assert.ok(order.every((i) => i >= 0), String(order));
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.match(fnBody('beginPinchPreview'), /pinchPreview = \{ scale: STAGE_SCALE \};/);
  });
  it('no em-dashes in the new words', () => {
    for (const name of ['beginPinchPreview', 'endPinchPreview', 'resizeRendererToView']) assert.doesNotMatch(fnBody(name), /—/);
    assert.doesNotMatch(readFileSync(join(root, 'public/js/touch-pinch.js'), 'utf8'), /—/);
  });
});
