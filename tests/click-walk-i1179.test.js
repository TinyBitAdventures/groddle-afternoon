/**
 * I1179: a click on empty ground walks there and a double click jumps too (js/click-walk.js;
 * LocationInputHandler.as 250-266, 405-409), with a mark and a switch in Settings.
 * Run: node --test tests/click-walk-i1179.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLICK_WALK_HINT, CLICK_WALK_STORAGE_KEY, MARK_FADE_MS, createClickWalkSetting, createDoubleClick, createWalkMark, markPose, somethingOpen, typingInField } from '../public/js/click-walk.js?v=51f8f102';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const game = read('game.js');

describe('I1179: the switch', () => {
  const storage = (seed = {}) => ({ seed, getItem: (k) => seed[k] ?? null, setItem(k, v) { seed[k] = v; } });
  it('is on until turned off, and remembers', () => {
    const s = storage();
    const a = createClickWalkSetting({ storage: s });
    const heard = [];
    a.onChange((on) => heard.push(on));
    assert.equal(a.get(), true);
    a.set(false);
    a.set(false);
    assert.deepEqual(heard, [false]);
    assert.equal(s.seed[CLICK_WALK_STORAGE_KEY], 'off');
    assert.equal(createClickWalkSetting({ storage: s }).get(), false);
  });
  it('blocked storage is on and still switches', () => {
    const a = createClickWalkSetting({ storage: { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } } });
    assert.equal(a.get(), true);
    assert.equal(a.set(false), false);
  });
  it('has a row in Settings (not on a phone) and in Preferences', () => {
    assert.match(read('js/ui/settings-window.js'), /if \(!phone\) \{\n\s*const s = switchInput\(doc, 'settings-click-walk', CLICK_WALK_LABEL/);
    assert.match(read('js/classic/classic-prefs.js'), /clickWalk\.set\(parts\.clickWalk\.checked\)/);
    assert.doesNotMatch(CLICK_WALK_HINT, /[\u2013\u2014]/);
  });
});

describe('I1179: the double click', () => {
  it('two close together in time and place, once', () => {
    const d = createDoubleClick();
    assert.equal(d.press({ at: 0, x: 10, y: 10 }), false);
    assert.equal(d.press({ at: 250, x: 14, y: 9 }), true);
    assert.equal(d.press({ at: 400, x: 14, y: 9 }), false, 'a third press starts over');
  });
  it('not when slow, far apart, or after a press that did not walk', () => {
    const d = createDoubleClick();
    d.press({ at: 0, x: 0, y: 0 });
    assert.equal(d.press({ at: 900, x: 0, y: 0 }), false);
    assert.equal(d.press({ at: 1000, x: 200, y: 0 }), false);
    d.forget();
    assert.equal(d.press({ at: 1100, x: 200, y: 0 }), false);
  });
});

describe('I1179: what holds a click back', () => {
  const node = (shown, inside = '') => ({ checkVisibility: () => shown, closest: (sel) => (inside && sel.includes(inside) ? {} : null) });
  const doc = (...nodes) => ({ querySelectorAll: () => nodes });
  it('anything open that shows; not what is hidden, nor the chat drawer', () => {
    assert.equal(somethingOpen(doc(node(true))), true);
    assert.equal(somethingOpen(doc(node(false), node(true, '#local-chat-dock'))), false);
    assert.equal(somethingOpen(null), false);
  });
  it('a text field with the keys, not a button or the page', () => {
    assert.equal(typingInField({ matches: (s) => s.startsWith('textarea') }), true);
    assert.equal(typingInField({ matches: () => false }), false);
    assert.equal(typingInField(null), false);
  });
  it('is asked before the press closes anything, for the mouse only', () => {
    assert.match(game, /window\.addEventListener\('pointerdown', \(e\) => \{\n\s*if \(e\.pointerType === 'mouse'\) clickWalkHeld = e\.target !== app\?\.canvas \|\| clickWalkHeldBack\(\);\n\s*\}, \{ capture: true \}\);/);
    const at = game.indexOf('function clickWalkHeldBack()');
    const body = game.slice(at, game.indexOf('\n}\n', at));
    for (const need of ['!clickWalk.get()', 'gameplayInputBlocked()', 'seat.active', 'gardenTend', 'playerIsDead()', 'paradiseIsInstanced()', 'avatarMoveOwner()', "'homeEditMode'", "'cameraModeActive'", "'avatarHeld'", 'typingInField(document.activeElement)', 'somethingOpen(document)']) {
      assert.ok(body.includes(need), need);
    }
  });
  it('a click lets go of a signpost the arrow keys held, as a walking key does, and is not held back by it', () => {
    const fn = (name) => { const at = game.indexOf(`function ${name}(`); return game.slice(at, game.indexOf('\n}\n', at)); };
    assert.match(fn('clickStreet'), /if \(!clickWalkHeld && signpostFocus\) releaseSignpostFocus\(\);/);
    assert.doesNotMatch(fn('clickWalkHeldBack'), /signpostFocus/);
  });
  it('a finger keeps its own way', () => {
    assert.match(game, /e\.pointerType === 'touch'\) \{\n\s*\/\/ TOUCH: a tap on empty street walks there, or climbs the tapped ladder\.\n\s*touchTapStreet\(sx, sy\);\n\s*\} else if \(e\.pointerType === 'mouse'\) clickStreet\(sx, sy, e\);/);
  });
});

describe('I1179: the mark', () => {
  it('stays while the walk goes, then fades; with less motion it is there and then gone', () => {
    assert.equal(markPose({ age: 5000 }).alpha, 1);
    assert.ok(markPose({ age: 0 }).scale > 1);
    assert.equal(markPose({ age: 900, over: MARK_FADE_MS / 2 }).alpha, 0.5);
    assert.equal(markPose({ age: 900, over: MARK_FADE_MS }).done, true);
    assert.deepEqual(markPose({ age: 0, still: true }), { alpha: 1, scale: 1, done: false });
    assert.equal(markPose({ age: 900, over: 0, still: true }).done, true);
  });
  it('is one at a time and cleans up after itself, a street change included', () => {
    const live = new Set();
    class Graphics {
      constructor() { live.add(this); this.scale = { set() {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; }
      ellipse() { return this; }
      stroke() { return this; }
      destroy() { this.destroyed = true; live.delete(this); }
    }
    const ticks = new Set();
    let t = 0;
    let going = true;
    const mark = createWalkMark({ PIXI: { Graphics }, ticker: { add: (f) => ticks.add(f), remove: (f) => ticks.delete(f) }, place() {}, now: () => t });
    mark.show(1, 2, () => going);
    mark.show(3, 4, () => going);
    assert.deepEqual([live.size, ticks.size, mark.shown().x], [1, 1, 3]);
    going = false;
    const step = () => { for (const f of [...ticks]) f(); };
    t = 1000; step();
    t = 1000 + MARK_FADE_MS; step();
    assert.deepEqual([live.size, ticks.size, mark.shown()], [0, 0, null]);
    going = true;
    mark.show(5, 6, () => going);
    [...live][0].destroy();
    step();
    assert.equal(ticks.size, 0);
  });
});
