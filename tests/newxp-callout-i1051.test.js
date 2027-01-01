/**
 * I1051: the tutorial's arrows (js/newxp-callout.js), after glitch-client UICalloutView.as: Tiny
 * Speck's words beside the thing they talk about, in place of the strip at the bottom. The words, the
 * targets in each layout, where the words go, the arrow's shape, and that the arrow and the strip
 * never show together.
 * Run: node --test tests/newxp-callout-i1051.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CALLOUTS, LOST_MS, arrowPath, calloutTargets, createCallouts, placeCallout } from '../public/js/newxp-callout.js?fresh=i1051';

const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');
const feature = read('public/js/features/newxp-feature.js');
const module = read('public/js/newxp-callout.js');
const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });

describe('I1051: the words', () => {
  it("are Tiny Speck's, for the eight things the tutorial introduces", () => {
    assert.deepEqual(Object.fromEntries(Object.entries(CALLOUTS).map(([k, v]) => [k, v.words.replace(/\n/g, ' ')])), {
      energy: 'Watch Your Energy', mood: 'Keep your mood up', eat: 'Eat This', drink: 'Drink This',
      currants: 'These are your Currants. Save and spend!', mini_map: 'The mini-map', icon_map: 'Click to open map', upgrades: 'Upgrade here, any time.',
    });
  });
  it('a phone taps, and points at its own buttons', () => {
    for (const section of Object.keys(CALLOUTS)) for (const row of calloutTargets(section, { touch: true })) assert.doesNotMatch(`${row.words} ${row.sub}`, /click/i);
    assert.deepEqual(calloutTargets('icon_map', { touch: true }).map((r) => [r.sel, r.words]), [['#map-btn', 'Tap to\nopen map'], ['#more-btn', 'Tap here,\nthen Map']]);
    assert.ok(calloutTargets('mini_map').some((r) => r.sel === '#street-map-phone-btn'));
  });
  it('food and drink: the slot, then the Eat or Drink button in its menu', () => {
    const [button, slot] = calloutTargets('eat', { item: 'banana' });
    assert.equal(button.sel, '#pack-popover[data-pack-for="banana"] [data-pack-use]:not([data-pack-use-block])', "that item's own menu only");
    assert.equal(button.sub, '');
    assert.equal(slot.sel, '#pack-items [data-tsid="banana"], #pack-tools [data-tsid="banana"]');
    assert.equal(slot.sub, 'Click it, then Eat');
    assert.ok(!calloutTargets('eat', { item: 'a"] , body [x="' })[1].sel.includes('a"]'), 'a class never breaks out of the selector');
  });
  it('no dashes, never I or we', () => {
    for (const def of Object.values(CALLOUTS)) for (const t of [def.words, ...def.targets.flatMap((x) => (typeof x === 'string' ? [] : [x.words || '', x.sub || '']))]) assert.doesNotMatch(t, /[\u2013\u2014]|\b(I|we)\b/);
  });
});

describe('I1051: where they go', () => {
  const inView = (at, label, view) => at.left >= 8 && at.top >= 8 && at.left + label.w <= view.w - 8 && at.top + label.h <= view.h - 8;
  it('beside the energy ring at the top left, the arrow running back to it', () => {
    const view = { w: 1280, h: 800 };
    const label = { w: 340, h: 46 };
    const at = placeCallout({ target: rect(8, 6, 66, 66), label, view });
    assert.equal(at.side, 'right');
    assert.ok(inView(at, label, view));
    assert.ok(at.to.x > 74 && at.to.x < 90 && at.from.x > at.to.x + 60);
  });
  it('stays on the screen and off the thing, wherever the thing is, on every size of window', () => {
    for (const [view, label] of [[{ w: 1280, h: 800 }, { w: 330, h: 80 }], [{ w: 402, h: 740 }, { w: 200, h: 54 }], [{ w: 874, h: 402 }, { w: 200, h: 54 }]]) {
      for (let x = 4; x <= view.w - 48; x += 37) {
        for (let y = 4; y <= view.h - 48; y += 37) {
          const t = rect(x, y, 44, 44);
          const at = placeCallout({ target: t, label, view });
          assert.ok(inView(at, label, view), `${view.w}: ${x},${y} ${at.side}`);
          const apart = at.left >= t.right || at.left + label.w <= t.left || at.top >= t.bottom || at.top + label.h <= t.top;
          assert.ok(apart, `${view.w}: the words cover ${x},${y} ${at.side}`);
        }
      }
    }
  });
  it('keeps off what it is told to: the pill under the rings, the street name beside them', () => {
    const label = { w: 300, h: 44 };
    const at = placeCallout({ target: rect(60, 10, 36, 36), label, view: { w: 1280, h: 800 }, avoid: [rect(100, 0, 500, 60)] });
    assert.ok(at.top >= 60 || at.left >= 600, JSON.stringify(at));
  });
  it('a shorter arrow when the street name stands close: the mood ring at 1280', () => {
    const label = { w: 313, h: 39 };
    const pill = rect(499, 4, 282, 44);
    const at = placeCallout({ target: rect(50, 8, 42, 38), label, view: { w: 1280, h: 800 }, avoid: [pill, rect(10, 56, 217, 30)] });
    assert.equal(at.side, 'right');
    assert.ok(at.left + label.w + 12 <= pill.left, String(at.left + label.w));
    assert.ok(at.from.x - at.to.x > 30);
  });
  it('the arrow: a closed tapering line and an open head of two strokes at the tip', () => {
    const d = arrowPath({ from: { x: 200, y: 40 }, bend: { x: 140, y: 70 }, to: { x: 90, y: 40 } }, 6);
    assert.match(d.line, /^M[-\d. L]+Z$/);
    assert.equal(d.head.split('L')[1], '90 40');
    assert.equal(d.head.split('L').length, 3);
    for (const p of [d.head.slice(1).split('L')[0], d.head.split('L')[2]]) assert.ok(Number(p.split(' ')[0]) > 90, 'the head opens back along the line');
  });
});

/* A page with one target that can be there or not, and a clock. */
function page() {
  const el = () => ({ style: {}, dataset: {}, attrs: {}, kids: [], offsetWidth: 300, offsetHeight: 44, textContent: '', sel: new Map(),
    setAttribute(k, v) { this.attrs[k] = v; }, append(...k) { this.kids.push(...k); }, appendChild(k) { this.kids.push(k); },
    querySelector(s) { if (!this.sel.has(s)) this.sel.set(s, el()); return this.sel.get(s); } });
  const node = { contains: (o) => o === node, getBoundingClientRect: () => ({ ...rect(...p.at, 40, 40), width: 40, height: 40 }) };
  const p = { at: [8, 6], there: true, covered: false, t: 0, frame: null, avoid: [], body: el(), log: [] };
  const doc = { body: p.body, head: el(), createElement: el, getElementById: () => null,
    querySelectorAll: (s) => (p.there && s === '.meta-pill.energy' ? [node] : []),
    elementFromPoint: () => (p.covered ? { contains: () => false } : node) };
  const win = { innerWidth: 1280, innerHeight: 800, performance: { now: () => p.t }, getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    requestAnimationFrame: (fn) => { p.frame = fn; return 1; }, cancelAnimationFrame: () => { p.frame = null; }, setTimeout: (fn) => fn() };
  p.run = (ms) => { p.t += ms; const f = p.frame; p.frame = null; f?.(); };
  p.c = createCallouts({ doc, win, strip: (w) => p.log.push(w), avoid: () => p.avoid });
  p.root = () => p.body.kids[0];
  p.on = () => p.root()?.dataset.on === 'true';
  return p;
}

describe('I1051: one thing to read', () => {
  it('shows beside its thing, follows it, and goes', () => {
    const p = page();
    assert.equal(p.c.show('energy', { text: 'Watch Your Energy' }), true);
    assert.ok(p.on());
    const words = p.root().querySelector('.nx-arrow-words');
    const before = words.style.transform;
    p.at = [500, 300];
    p.run(16);
    assert.notEqual(words.style.transform, before, 'the layout moved: so did the words');
    p.c.hide();
    assert.ok(!p.on());
    assert.deepEqual(p.log, [], 'the strip never showed');
    assert.equal(p.c.current(), null);
  });
  it('the words stay put while read, and step aside for a notice that lands on them', () => {
    const p = page();
    p.c.show('energy', { ms: 0 });
    const words = p.root().querySelector('.nx-arrow-words');
    const first = words.style.transform;
    const [x, y] = first.match(/-?\d+/g).map(Number);
    p.avoid = [rect(x + 400, y, 50, 30)];
    p.run(16);
    assert.equal(words.style.transform, first, 'near is not on');
    p.avoid = [rect(x + 100, y, 300, 40)];
    p.run(16);
    const moved = words.style.transform;
    assert.notEqual(moved, first);
    p.avoid = [];
    p.run(16);
    assert.equal(words.style.transform, moved, 'and does not hop back');
  });
  it('nothing to point at, or a window over it: the strip after a moment, and back to the arrow; never both', () => {
    for (const gone of ['there', 'covered']) {
      const p = page();
      p[gone] = gone === 'covered';
      p.c.show('energy', { text: 'the strip words' });
      p.run(LOST_MS / 2);
      assert.ok(!p.on());
      assert.deepEqual(p.log, [], 'a part still being drawn gets a moment');
      p.run(LOST_MS);
      assert.deepEqual(p.log, ['the strip words']);
      assert.ok(!p.on());
      p[gone] = gone !== 'covered';
      p.run(16);
      assert.deepEqual(p.log, ['the strip words', '']);
      assert.ok(p.on());
      p.c.hide();
    }
  });
  it('a timed one ends by itself; one whose thing goes away (the menu was used) ends too', () => {
    const p = page();
    p.c.show('energy', { ms: 3000 });
    p.run(2900);
    assert.ok(p.on());
    p.run(200);
    assert.ok(!p.on());
    const q = page();
    q.c.show('energy', { ms: 5000, keep: false });
    q.there = false;
    q.run(16);
    q.run(LOST_MS + 1);
    assert.equal(q.c.current(), null);
    assert.deepEqual(q.log, []);
  });
  it('never takes a press, speaks to screen readers, keeps still for reduced motion', () => {
    assert.match(module, /\.nx-arrow\{[^}]*pointer-events:none/);
    assert.match(module, /class="nx-arrow-words" role="status"/);
    assert.match(module, /<svg aria-hidden="true">/);
    assert.match(module, /@media \(prefers-reduced-motion:reduce\)\{[^}]*transition:none/);
  });
});

describe('I1051: in the tutorial', () => {
  it('each thing it introduces gets the arrow; the key lessons keep the strip', () => {
    for (const s of ['eat', 'energy', 'drink', 'mood', 'currants', 'mini_map', 'icon_map', 'upgrades']) assert.match(feature, new RegExp(`pointAt\\('${s}'`), s);
    for (const s of ['moveInstructions', 'buttonInstructions', 'jumpInstructions', 'jumpAcrossInstructions', 'climbInstructions', 'interactInstructions', 'pullChain']) assert.match(feature, new RegExp(`instruction\\(LINES\\.${s}\\)`), s);
    assert.match(feature, /function instruction\(keysText\) \{\s+arrows\?\.hide\(\);/, 'the strip takes the arrow away');
    assert.match(feature, /function clearInstruction\(\) \{\s+arrows\?\.hide\(\);/, 'a step that ends takes it away too');
    assert.doesNotMatch(feature, /nx-callout/);
  });
  it('the small map is out only while its arrow points at it', () => {
    assert.match(feature, /mapIntro = true;\s+try \{\s+pointAt\('mini_map', \{ ms: 3000 \}\);[\s\S]{0,80}\} finally \{\s+mapIntro = false;/);
    assert.match(read('public/js/features/street-minimap-feature.js'), /tutorialRunning', engine\) === true && engine\.query\?\.\('tutorialShowsMap', engine\) !== true/);
  });
});
