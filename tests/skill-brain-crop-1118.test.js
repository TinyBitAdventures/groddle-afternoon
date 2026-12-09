// #1118: every skill icon is cropped to the skill art's 125x125 window (object-view-box), but skills with no
// picture of their own fall back to art_brain.svg, whose brain is 145 px wide: both sides were cut off
// (the Today card, the New Day recap, the familiar, the top bar tips, the study chip, the Classic skills panel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const sheets = { 'style.css': read('style.css'), 'css/classic.css': read('css/classic.css') };
const SKILL_WINDOW = 'inset(76px 51px 109px 54px)';

/** The brain layer's box in art_brain.svg (its paths' points, on the 230x310 card). */
function brainBox() {
  const svg = read('assets/imagination/cards/art_brain.svg');
  const [W, H] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  let g = svg.slice(svg.indexOf('<g id="shape1">'));
  g = g.slice(0, g.indexOf('</g>'));
  const xs = [];
  const ys = [];
  for (const [, d] of g.matchAll(/ d="([^"]*)"/g)) {
    for (const [, args] of d.matchAll(/[MLQC]([^MLQCZ]*)/g)) {
      const n = args.trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); }
    }
  }
  return { W, H, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

const insetOf = (v) => v.match(/inset\(([\d.]+)px ([\d.]+)px ([\d.]+)px ([\d.]+)px\)/)?.slice(1).map(Number);

test('#1118: the brain is wider than the skill art window (why it was cut off)', () => {
  const b = brainBox();
  const [, r, , l] = insetOf(SKILL_WINDOW);
  assert.ok(b.x1 - b.x0 > b.W - l - r, `brain ${Math.round(b.x1 - b.x0)} px, window ${b.W - l - r} px`);
});

test('#1118: no skill icon rule hard-codes the skill window; they all read one --skill-crop', () => {
  for (const [name, css] of Object.entries(sheets)) {
    const uses = [...css.matchAll(/object-view-box:\s*([^;}]+)/g)].map((m) => m[1].trim());
    const literal = uses.filter((v) => v === SKILL_WINDOW);
    assert.deepEqual(literal, [], `${name} repeats the skill window instead of var(--skill-crop)`);
  }
  const uses = Object.values(sheets).join('\n').match(/object-view-box:\s*var\(--skill-crop\)/g) || [];
  assert.ok(uses.length >= 9, `${uses.length} skill icon rules read --skill-crop`);
  const def = sheets['style.css'].match(/:root\s*\{[^}]*--skill-crop:\s*([^;]+);/);
  assert.ok(def, 'the default --skill-crop');
  assert.equal(def[1].trim(), SKILL_WINDOW, 'other skills keep their window');
});

test('#1118: wherever the brain stands in, its window holds the whole brain, square', () => {
  // src*= (not $=): asset URLs carry a ?v= key (assets/imagination/cards/art_brain.svg?v=...).
  const rule = sheets['style.css'].match(/img\[src\*="\/art_brain\.svg"\]\s*\{\s*--skill-crop:\s*([^;]+);/);
  assert.ok(rule, 'one rule gives the brain its own --skill-crop, whatever key its URL carries');
  const [t, r, bt, l] = insetOf(rule[1]);
  const b = brainBox();
  const win = { x0: l, x1: b.W - r, y0: t, y1: b.H - bt };
  assert.equal(win.x1 - win.x0, win.y1 - win.y0, 'square, like the skill window');
  assert.ok(win.x0 <= b.x0 && win.x1 >= b.x1 && win.y0 <= b.y0 && win.y1 >= b.y1,
    `brain ${b.x0}..${b.x1} x ${b.y0}..${b.y1}, window ${win.x0}..${win.x1} x ${win.y0}..${win.y1}`);
});
