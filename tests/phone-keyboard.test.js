/**
 * The on-screen keyboard on a phone (the mobile QA, 2026-11-12): with chat open the window shrank and
 * the pack row jumped to the middle of the screen, the stick and Jump beside it.
 * Run: node --test tests/phone-keyboard.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTypingField, keyboardBox, keyboardUp, watchPhoneKeyboard } from '../public/js/touch-controls.js?v=cf6209e4';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');

function fakeWin(h) {
  const on = {};
  const timers = [];
  return {
    innerHeight: h,
    scrollY: 0,
    scrolled: null,
    visualViewport: { height: h, addEventListener() {}, removeEventListener() {} },
    addEventListener: (t, fn) => { on[t] = fn; },
    removeEventListener: () => {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    scrollTo(x, y) { this.scrolled = [x, y]; this.scrollY = y; },
    run: () => { while (timers.length) timers.shift()(); },
    fire: (t) => on[t]?.(),
  };
}
function fakeDoc() {
  const on = {};
  const classes = new Set();
  return {
    activeElement: null,
    documentElement: { classList: { contains: (c) => classes.has(c), toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)), remove: (c) => classes.delete(c) } },
    addEventListener: (t, fn) => { on[t] = fn; },
    removeEventListener: () => {},
    fire: (t) => on[t]?.(),
    classes,
  };
}

describe('the on-screen keyboard on a phone', () => {
  it('#2330: the phone\'s Menu has its room as it opens, at its top, so no row moves under the finger', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const open = game.slice(game.indexOf('function installMoreMenu()')).split('btn.addEventListener')[0];
    assert.match(open, /phoneLayout\?\.layout\(\);\s+list\.scrollTop = 0;/);
  });
  it('#2326: typing in large Social hides the rows over the lines upright and sideways, and its foot clears the home bar', () => {
    assert.match(css, /html\[data-big-typing\]:is\(\[data-social-big="stack"\], \[data-social-big="side"\]\) \.social-drawer \.social-body :is\(\.sd-head, \.social-view-head\)/);
    for (const shape of ['stack', 'side']) assert.match(css, new RegExp(`data-social-big="${shape}"\\]:not\\(\\[data-big-typing\\]\\) \\.social-drawer \\.social-compose \\{ padding-bottom: max\\([^;]*--safe-b`));
  });

  it('typing fields', () => {
    assert.equal(isTypingField({ tagName: 'INPUT', type: 'text' }), true);
    assert.equal(isTypingField({ tagName: 'INPUT', type: 'search' }), true);
    assert.equal(isTypingField({ tagName: 'TEXTAREA' }), true);
    assert.equal(isTypingField({ tagName: 'INPUT', type: 'checkbox' }), false);
    assert.equal(isTypingField({ tagName: 'BUTTON' }), false);
    assert.equal(isTypingField(null), false);
  });
  it('up only while typing and the screen lost a quarter of its height', () => {
    assert.equal(keyboardUp({ typing: true, height: 170, visualHeight: 170, baseHeight: 343 }), true);
    assert.equal(keyboardUp({ typing: true, height: 343, visualHeight: 160, baseHeight: 343 }), true, 'iOS: the visual viewport shrinks');
    assert.equal(keyboardUp({ typing: false, height: 170, visualHeight: 170, baseHeight: 343 }), false);
    assert.equal(keyboardUp({ typing: true, height: 330, visualHeight: 330, baseHeight: 343 }), false);
  });
  it('html.kbd-up while it is up; the page goes back to the top after', () => {
    const win = fakeWin(343);
    const doc = fakeDoc();
    watchPhoneKeyboard({ doc, win });
    doc.activeElement = { tagName: 'INPUT', type: 'text' };
    doc.fire('focusin');
    win.innerHeight = 170;
    win.visualViewport.height = 170;
    win.fire('resize');
    assert.equal(doc.classes.has('kbd-up'), true);
    doc.activeElement = null;
    win.innerHeight = 343;
    win.visualViewport.height = 343;
    win.scrollY = 120;
    doc.fire('focusout');
    win.run();
    assert.equal(doc.classes.has('kbd-up'), false);
    assert.deepEqual(win.scrolled, [0, 0]);
  });
  it('style.css: the stick, Jump and the pack row wait (not the pack\'s own search)', () => {
    assert.match(css, /:root:is\(\.touch-phone, \.touch-tablet\)\.kbd-up \.touch-controls \{ display: none; \}/);
    assert.match(css, /:root\.touch-phone\.kbd-up \.pack-bar:not\(:focus-within\) \{ visibility: hidden; \}/);
  });
});

// Landscape audit #5: the Social drawer's chat box sat under the keyboard (sideways about 145 px of
// 335 are left). While it is up, html carries the box above it and the drawer you type in fits it.
describe('the chat box above the keyboard (#5)', () => {
  it('keyboardBox: the visual viewport in the game root\'s px, a gap all round', () => {
    assert.deepEqual(keyboardBox({ top: 0, height: 144, innerHeight: 335, rootTop: 0 }), { top: 4, height: 136 }, 'iOS sideways');
    assert.deepEqual(keyboardBox({ top: 40, height: 144, innerHeight: 335, rootTop: 0 }), { top: 44, height: 136 }, 'iOS scrolled the view down');
    assert.deepEqual(keyboardBox({ top: 0, height: 144, innerHeight: 144, rootTop: 0 }), { top: 4, height: 136 }, 'Android: the window shrank');
    assert.deepEqual(keyboardBox({ top: 0, height: 300, innerHeight: 200 }), { top: 4, height: 192 }, 'never taller than the window');
    assert.deepEqual(keyboardBox({}), { top: 4, height: 0 });
  });
  it('watchPhoneKeyboard sets --kbd-top and --kbd-h while it is up, follows a scroll, and clears them', () => {
    const win = fakeWin(335);
    const vvOn = {};
    win.visualViewport = { height: 335, offsetTop: 0, addEventListener: (t, fn) => { vvOn[t] = fn; }, removeEventListener() {} };
    const doc = fakeDoc();
    const props = new Map();
    doc.documentElement.style = { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) };
    doc.getElementById = (id) => (id === 'game-root' ? { getBoundingClientRect: () => ({ top: 0 }) } : null);
    watchPhoneKeyboard({ doc, win });
    doc.activeElement = { tagName: 'INPUT', type: 'text' };
    win.visualViewport.height = 144;
    vvOn.resize();
    assert.equal(doc.classes.has('kbd-up'), true);
    assert.equal(props.get('--kbd-top'), '4px');
    assert.equal(props.get('--kbd-h'), '136px');
    win.visualViewport.offsetTop = 40;
    vvOn.scroll();
    assert.equal(props.get('--kbd-top'), '44px');
    doc.activeElement = null;
    win.visualViewport.height = 335;
    win.visualViewport.offsetTop = 0;
    vvOn.resize();
    assert.equal(props.has('--kbd-top'), false);
    assert.equal(props.has('--kbd-h'), false);
  });
  it('#2326, #2310: large Social places the street by this box, so the street\'s own place is not measured with it', () => {
    for (const pageTop of [0, 90]) {
      const win = fakeWin(874);
      const doc = fakeDoc();
      const vars = {};
      doc.documentElement.style = { setProperty: (k, v) => { vars[k] = v; }, removeProperty: (k) => { delete vars[k]; }, getPropertyValue: (k) => vars[k] || '' };
      doc.documentElement.dataset = { socialBig: 'stack' };
      // The street's box lies where js/ui/social-big.js last put it.
      doc.getElementById = () => ({ getBoundingClientRect: () => ({ top: parseFloat(vars['--big-street-t']) || 0 }) });
      const kb = watchPhoneKeyboard({ doc, win });
      doc.activeElement = { tagName: 'TEXTAREA' };
      win.visualViewport.height = 480;
      win.visualViewport.pageTop = pageTop;
      const seen = [];
      for (let i = 0; i < 6; i += 1) {
        kb.sync();
        seen.push(vars['--kbd-top']);
        vars['--big-street-t'] = vars['--kbd-top'];
      }
      assert.deepEqual([...new Set(seen)], [`${pageTop + 4}px`], 'it stays where it is');
    }
  });
  it('style.css: the open drawer you type in fits the box, over the HUD', () => {
    const at = css.indexOf('/* CHAT ABOVE THE KEYBOARD (#5)');
    assert.ok(at > 0);
    const rule = css.slice(at, css.indexOf('/* === end LANDSCAPE-PANELS === */', at));
    assert.match(rule, /:root\.touch-phone\.kbd-up #game-root \.local-chat-dock\.social-drawer\.is-open:focus-within \{\s*top: var\(--kbd-top, var\(--social-top, 8px\)\);\s*height: var\(--kbd-h, auto\);\s*min-height: 0;/);
  });
});

