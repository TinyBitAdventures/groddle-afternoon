/**
 * #1113 (an upright phone, 384x748): the New Day rays spun off-centre and left the corners bare, and ignored
 * reduced motion. The rays layer was inset: -30% (1.6x the screen) with its burst drawn at 50% 42% of that
 * box while the box turned about its own middle, so the burst circled about 96 px round the centre, away
 * from the sun's glow (top 38%); and the layer reached only 307 px each side of centre while the corners
 * are 420 px out, so they were bare most of each turn. Glitch pinned the rays to the sun's point
 * (NewDayView.as 199-205). Now the rays are a square centred on the sun's point, the burst at its middle,
 * big enough that its inscribed circle reaches every corner; the Award screen's rays the same about their
 * glow; and under prefers-reduced-motion every awardSpin layer (and Classic's mood rays) stands still.
 * Run: node --test tests/new-day-rays-1113.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolvedStyleCss } from './css-tokens.js';

const pub = join(import.meta.dirname, '../public');
const noComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const css = noComments(resolvedStyleCss());
const classic = noComments(readFileSync(join(pub, 'css/classic.css'), 'utf8'));

/** The declarations of the first top-level rule whose selector is exactly `sel`. */
function rule(sheet, sel) {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = sheet.match(new RegExp(`(?:^|\\n)${esc} \\{([^}]*)\\}`));
  assert.ok(m, `rule ${sel}`);
  const out = {};
  for (const d of m[1].split(/;\s*(?![^(]*\))/)) {
    const i = d.indexOf(':');
    if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
}

/** A square layer centred on (left, top) in vmax: its half side, or null. */
function centredSquare(r) {
  const w = r.width?.match(/^([\d.]+)vmax$/)?.[1];
  const h = r.height?.match(/^([\d.]+)vmax$/)?.[1];
  if (!w || w !== h) return null;
  const half = Number(w) / 2;
  const m = r.margin?.match(/^-([\d.]+)vmax 0 0 -([\d.]+)vmax$/);
  if (!m || Number(m[1]) !== half || Number(m[2]) !== half) return null;
  return half;
}

/** Whether a square of half side `half` vmax centred at (cx%, cy%) covers a w x h screen at any turn. */
function coversAtAnyTurn(half, cx, cy, w, h) {
  const vmax = Math.max(w, h) / 100;
  const far = Math.hypot(Math.max(cx, 100 - cx) / 100 * w, Math.max(cy, 100 - cy) / 100 * h);
  return half * vmax >= far;
}

const SCREENS = [[384, 748], [390, 844], [360, 629], [748, 384], [1280, 720], [1920, 1080], [1024, 1366]];

describe('#1113 the New Day rays turn about the sun and fill the screen', () => {
  it('the rays layer is a square centred on the sun\'s point, its burst at its middle', () => {
    const sun = rule(css, '.new-day-sun');
    const rays = rule(css, '.new-day-rays');
    assert.equal(rays.left, sun.left, 'same left as the sun');
    assert.equal(rays.top, sun.top, 'same top as the sun');
    assert.equal(sun.top, '38%', 'the sun stays at 38%');
    assert.ok(centredSquare(rays), `a square in vmax with half-side negative margins: ${rays.width} ${rays.height} ${rays.margin}`);
    assert.match(rays.background, /repeating-conic-gradient\(from 0deg at 50% 50%/);
    assert.ok(!rays.inset, 'not an inset box');
  });

  for (const [w, h] of SCREENS) {
    it(`${w}x${h}: the corners are covered at every turn (45 degrees included)`, () => {
      const rays = rule(css, '.new-day-rays');
      assert.ok(coversAtAnyTurn(centredSquare(rays), 50, 38, w, h));
      const award = rule(css, '.award-rays');
      const [ax, ay] = [award.left, award.top].map((v) => Number.parseFloat(v));
      assert.ok(coversAtAnyTurn(centredSquare(award), ax, ay, w, h), 'the Award screen\'s rays too');
    });
  }

  it('the Award screen\'s rays turn about their own glow', () => {
    const award = rule(css, '.award-rays');
    assert.ok(centredSquare(award), `${award.width} ${award.height} ${award.margin}`);
    assert.match(award.background, /at 50% 50%/);
    assert.doesNotMatch(award.background, /at 50% 45%/);
  });
});

describe('#1113 rays stand still under reduced motion', () => {
  // The stilling rule has the same specificity as the spinning one, so it must come after it in the sheet.
  const stilled = (sheet, sel) => {
    const spinAt = sheet.indexOf(`${sel} {`);
    for (const media of sheet.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?\})\s*\}/g)) {
      for (const m of media[1].matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const sels = m[1].split(',').map((s) => s.trim());
        if (sels.includes(sel) && /animation: none/.test(m[2]) && media.index > spinAt) return true;
      }
    }
    return false;
  };

  it('every layer that spins with awardSpin has a reduced-motion rule', () => {
    const spinning = [];
    for (const m of css.matchAll(/(?:^|\n)([^{}\n@][^{}]*?)\s*\{([^}]*animation:\s*awardSpin[^}]*)\}/g)) spinning.push(m[1].trim());
    assert.ok(spinning.length >= 4, spinning.join(' | '));
    for (const sel of spinning) assert.ok(stilled(css, sel), `${sel} spins under reduced motion`);
  });

  it('Classic\'s mood rays stand still too', () => {
    assert.ok(stilled(classic, ':root[data-ui="classic"] .top-bar .meta-pill.mood[data-classic-mood="sun"]::before'));
    assert.ok(stilled(classic, ':root[data-ui="classic"] .top-bar .meta-pill.mood[data-classic-mood="glow"]::before'));
  });
});
