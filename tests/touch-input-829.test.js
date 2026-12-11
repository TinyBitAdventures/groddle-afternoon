/**
 * #829 (root R60, Austin 2026-11-30): Firefox on an iPad reads as Mac Safari and runs the full game as a
 * tablet, and the rule that turns off long-press selection and the iOS callout was the phone layout's
 * (html.touch-phone), so a long press on a pack slot selected the whole page and iOS cancelled the
 * touch drag. The touch fixes now follow touch input (html.touch-input): on from the start with a
 * coarse main pointer, on at the first real touch, off at a mouse press (text selects with a mouse).
 * Browser check: WebKit with an iPad Pro 11 context and desktop Chrome with a mouse (lane bagsk3).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOUCH_INPUT_CLASS, installTouchInput } from '../public/js/touch-controls.js?v=0bbc6974';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

function fakePage({ coarse = false } = {}) {
  const classes = new Set();
  const listeners = [];
  const doc = { documentElement: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) } } };
  const win = {
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' && coarse }),
    addEventListener: (type, fn, opts) => listeners.push({ type, fn, opts }),
    removeEventListener: (type, fn) => { const i = listeners.findIndex((l) => l.type === type && l.fn === fn); if (i >= 0) listeners.splice(i, 1); },
  };
  const press = (pointerType) => listeners.filter((l) => l.type === 'pointerdown').forEach((l) => l.fn({ pointerType }));
  return { doc, win, classes, listeners, press };
}

describe('#829 touch fixes follow touch input, not the phone layout', () => {
  it('a tablet (coarse main pointer) has html.touch-input from the start', () => {
    const p = fakePage({ coarse: true });
    installTouchInput({ win: p.win, doc: p.doc });
    assert.ok(p.classes.has(TOUCH_INPUT_CLASS));
  });

  it('a computer gets it at its first touch and loses it at a mouse press', () => {
    const p = fakePage();
    installTouchInput({ win: p.win, doc: p.doc });
    assert.equal(p.classes.has(TOUCH_INPUT_CLASS), false, 'a mouse computer keeps text selection');
    assert.equal(p.listeners[0].opts.capture, true, 'on before the press reaches anything');
    p.press('touch');
    assert.ok(p.classes.has(TOUCH_INPUT_CLASS));
    p.press('mouse');
    assert.equal(p.classes.has(TOUCH_INPUT_CLASS), false);
    p.press('pen');
    assert.equal(p.classes.has(TOUCH_INPUT_CLASS), false, 'a pen leaves it as it is');
  });

  it('a phone keeps it, even after a mouse press', () => {
    const p = fakePage();
    installTouchInput({ win: p.win, doc: p.doc, always: true });
    p.press('mouse');
    assert.ok(p.classes.has(TOUCH_INPUT_CLASS));
  });

  it('game.js installs it at load, the phone always on', () => {
    assert.match(game, /installTouchInput\(\{ win: window, doc: document, always: TOUCH_PHONE \}\);/);
  });

  it('no phone-layout rule turns off selection, the callout or page gestures any more', () => {
    const phoneRules = css.split('\n').filter((l) => /:root\.touch-phone[^{]*\bbody\s*\{/.test(l) || /:root\.touch-phone\s*,\s*:root\.touch-phone body/.test(l));
    for (const line of phoneRules) assert.doesNotMatch(line, /user-select|touch-callout|touch-action|overscroll-behavior/, line);
    assert.match(css, /:root\.touch-input body \{ touch-action: pan-x pan-y; -webkit-tap-highlight-color: transparent; \}/);
    // Selection and the callout: off for every pointer since 2026-12-11 (style.css NO SELECT, tests/no-select.test.js).
    assert.match(css, /\nbody \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; \}/);
  });

  it('chat, the logs and every typing field still select under touch', () => {
    const m = css.match(/:where\(([^{]*)\) \{ -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; \}/);
    assert.ok(m, 'the NO SELECT opt-in rule');
    for (const sel of ['input', 'textarea', 'select', '.social-log', '.activity-log-list']) assert.ok(m[1].includes(sel), sel);
  });
});
