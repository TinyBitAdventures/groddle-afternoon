// #1115: the route GPS arrow spins a full turn when the way crosses straight left (atan2's +-180 seam).
// Runs the real pointArrow body from map-routes-feature.js with stubs; the arrow's svg has
// `transition: transform .15s linear` (same file, ensureStyle), and CSS interpolates rotate() numerically,
// so the sweep a player sees is |written - previous written|.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../public/js/features/map-routes-feature.js', import.meta.url), 'utf8');
const body = SRC.match(/function pointArrow\(engine\) \{[\s\S]*?\n\}\n/)?.[0];

function rig() {
  const svg = { style: { transform: '' } };
  const gps = { el: { hidden: false }, arrow: { querySelector: () => svg }, angle: null };
  const highlight = { view: { destroyed: false }, x: 0, y: 0 };
  const pointArrow = new Function('gps', 'highlight', `${body}; return pointArrow;`)(gps, highlight);
  const deg = () => Number(svg.style.transform.match(/rotate\((-?[\d.]+)deg\)/)?.[1]);
  return { at(x, y) { pointArrow({ player: { x, y } }); return deg(); } };
}

test('the arrow svg animates its rotation (the transition the sweep rides on)', () => {
  assert.ok(body, 'pointArrow found');
  assert.match(SRC, /\.route-gps-arrow svg\{transition:transform/);
});

test('#1115: right of the goal, jumping above it and falling back, the arrow turns a few degrees, not a full turn', () => {
  const r = rig();
  // Goal at (0, 0); player 500 px right. pointArrow aims at the player's y - 40.
  const below = r.at(500, 40 + 30); // aim point 30 px under the goal's line: arrow left and slightly up
  const above = r.at(500, 40 - 30); // jumped: arrow left and slightly down
  const back = r.at(500, 40 + 30);
  assert.ok(Math.abs(Math.abs(below) - 177) <= 3, `starts near straight left, got ${below}`);
  assert.ok(Math.abs(above - below) <= 12, `jump sweep ${Math.abs(above - below)} deg (${below} -> ${above})`);
  assert.ok(Math.abs(back - above) <= 12, `fall sweep ${Math.abs(back - above)} deg (${above} -> ${back})`);
});

test('#1115: left of the goal (arrow pointing right) is already smooth', () => {
  const r = rig();
  const a = r.at(-500, 70);
  const b = r.at(-500, 10);
  assert.ok(Math.abs(b - a) <= 12, `${a} -> ${b}`);
});

test('#1115: walking right round the goal keeps one continuous angle (every step the short way)', () => {
  const r = rig();
  const at = (d) => r.at(Math.cos((d * Math.PI) / 180) * 500, 40 - Math.sin((d * Math.PI) / 180) * 500);
  let prev = at(15);
  for (let i = 1; i <= 36; i += 1) {
    const now = at(15 + i * 10);
    assert.ok(Math.abs(now - prev) <= 13, `step ${i}: ${prev} -> ${now}`);
    prev = now;
  }
});

test('#1115: under reduced motion the arrow turns at once (GpsUI.as 160 set rotation with no animation)', () => {
  assert.match(SRC, /@media \(prefers-reduced-motion: ?reduce\)\{?\s*\.route-gps-arrow svg\{transition:none\}/);
});
