/**
 * #1219 (live v0.104.0, Purplysa GHVP7QOKT403F5Q): a short avatar floating up from the first floor
 * pad (x 738, part1_gravity_off, gravity x-0.1) stopped at x 627, y 322.61 under the T rock's
 * overhang (plat_1337202603134, x 626-782, y 278) and could not move. The float holds the head
 * under a ceiling at the avatar's own height (sprite height x 0.85: puzzles-feature avatarHeight,
 * gut-gravity.js gutBodyHeight), but the walls were tested with the fixed head circle (46.1 px at
 * the street's 0.41, avatar-step.js), so with a hold under 45.1 px the body poked into
 * wall_1337202603135, which hangs from the overhang's open left corner, and blockBarrierCrossing
 * stopped the walk there. #1087's test walked only the reach graph's 51.23 px, which clears it.
 * Glitch tested walls with the same head circle that sits under the ceiling (AvatarPhysicsHandler.as
 * 1000-1037, the gap from the avatar's own view height at calcCircleGap 567); now stepAvatar's walls
 * meet the head the hold sets (hold.height, less HOLD_WALL_GRACE: a wall end a px or two under the
 * corner is rounded, as the circle rounds a segment's end).
 * The sweeps: the #1087 walk, and every open ceiling corner on the six ceiling-owning puzzle streets
 * (#1087's sweep), at avatar heights from short to tall, with gravity turned over at full and at
 * Purplysa's tenth. v0.104.0 held the walk at x 627 for every sprite under 53 px at 0.41 and 36
 * corner walks on Purplysa (18 corners at both gravities) for a short avatar, plus gut corners.
 * Run: node --test tests/purplysa-float-heights-1219.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=93898b5e';
import { EDGE_MARGIN, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=85ce767e';
import { GUT_AVATAR_HEIGHT, ceilingYAt, gutBodyHeight } from '../public/js/gut-gravity.js?v=a4f3939b';

const PUB = join(import.meta.dirname, '..', 'public');
const load = (tsid) => JSON.parse(readFileSync(join(PUB, 'assets/streets', `${tsid}.json`), 'utf8'));
const TRIGGERS = JSON.parse(readFileSync(join(PUB, 'assets/content/puzzle-triggers.json'), 'utf8'));
const CEILING_STREETS = Object.keys(TRIGGERS.streets).filter((t) => TRIGGERS.streets[t]?.ceilings === true);

/** Sprite heights at scale 1, short to tall (gutBodyHeight takes 16-160; the measured avatar is 147). */
const SPRITES = [100, 110, 120, 128, 135, 140, GUT_AVATAR_HEIGHT, 155, 160];

/** The hold height the game gives an avatar whose sprite is `sprite` px tall at scale 1, on a street at `scale`. */
const holdFor = (sprite, scale) => gutBodyHeight(sprite * scale, 34);

function walk(world, gravity, b, plan, height, pinned = false) {
  const buff = { ...world.buff, gravity: world.buff.gravity * gravity };
  const state = { pinned, prevX: b.x, prevY: b.y };
  for (const [dir, n] of plan) {
    for (let i = 0; i < n; i += 1) {
      steerBody(b, dir, buff, 1);
      stepAvatar(b, { buff, platforms: world.lines, barriers: world.barriers, worldW: world.W, worldH: world.H, bodyScale: world.scale, ceilings: false, ground: world.ground, hold: { ceilings: world.flip.ceilings, height, state } });
    }
  }
  return b;
}

describe('#1219 no avatar height wedges under a ceiling corner', () => {
  it('Purplysa: float up from the first pad and hold Left: past the overhang at every avatar height', () => {
    const world = streetWorld(load('GHVP7QOKT403F5Q'), { gravityFlip: true });
    const held = [];
    // The live report's hold (y 322.61 under y 278) and the measured avatar's, besides the sweep.
    for (const height of [44.61, ...SPRITES.map((s) => holdFor(s, world.scale))]) {
      const b = walk(world, -0.1, { x: 738, y: 527, vx: 0, vy: 0, onGround: true }, [[0, 200], [-1, 300]], height);
      if (!(b.x < 600)) held.push(`hold ${height.toFixed(2)}: x ${b.x.toFixed(2)} y ${b.y.toFixed(2)}`);
    }
    assert.deepEqual(held, []);
  });

  it('the ceiling-owning puzzle streets: every open ceiling corner at every avatar height', () => {
    assert.deepEqual([...CEILING_STREETS].sort(), ['GA931BPTNLD3E35', 'GA9TCL1H7LD37DC', 'GA9TKSRJ7LD3SGK', 'GA9U27HN7LD3FVE', 'GA9UCEFP7LD3523', 'GHVP7QOKT403F5Q']);
    const held = [];
    const corners = new Set();
    let walks = 0;
    for (const tsid of CEILING_STREETS) {
      const world = streetWorld(load(tsid), { gravityFlip: true });
      for (const sprite of SPRITES) {
        const height = holdFor(sprite, world.scale);
        for (const L of world.lines) {
          if (!world.flip.ceilings.has(L.id)) continue;
          const lo = Math.min(L.x1, L.x2);
          const hi = Math.max(L.x1, L.x2);
          if (hi - lo < 16) continue;
          for (const [ex, dir] of [[lo, -1], [hi, 1]]) {
            if (ex <= EDGE_MARGIN + 3 || ex >= world.W - EDGE_MARGIN - 3) continue;
            const ey = ceilingYAt(L, ex);
            const meets = (q) => q !== L && ((Math.abs(q.x1 - ex) <= 1.5 && Math.abs(q.y1 - ey) <= 1.5) || (Math.abs(q.x2 - ex) <= 1.5 && Math.abs(q.y2 - ey) <= 1.5));
            if (world.lines.some(meets)) continue;
            // A wall hanging down past the corner into the body really stops it (#1087's sweep).
            if (world.barriers.some((w) => Math.abs(w.x - ex) <= 3 && w.yBot > ey + 2 && w.yTop < ey + height)) continue;
            corners.add(`${tsid} ${L.id}@${Math.round(ex)}`);
            for (const g of [-1, -0.1]) {
              walks += 1;
              const x = ex - dir * 6;
              const b = walk(world, g, { x, y: ceilingYAt(L, x) + height, vx: 0, vy: 0, onGround: false }, [[dir, 180]], height, true);
              if (Math.abs(b.x - ex) <= 3) held.push(`${tsid} ${L.id}@${Math.round(ex)},${Math.round(ey)} g${g} sprite ${sprite} hold ${height.toFixed(1)}`);
            }
          }
        }
      }
    }
    const purplysa = [...corners].filter((c) => c.startsWith('GHVP7QOKT403F5Q')).length;
    assert.ok(purplysa >= 18, `only ${purplysa} open corners on Purplysa`);
    assert.ok(walks > 400, `only ${walks} corner walks`);
    assert.deepEqual(held, []);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1219 in the browser: a short avatar floats up from pad 738 and rounds the overhang', { skip: !chromium && 'no Playwright' }, () => {
  it('sprite 52.5 px at 0.41 (the report\'s hold, y 322.61 under y 278): Left takes it past x 600', { timeout: 90_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'purplysa-float-1219', waitMs: 30 * 60_000 });
    try {
      const page = await chrome.browser.newPage({ viewport: { width: 1687, height: 967 } });
      await page.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&hstip=0&prompt=off&puzzledemo=GHVP7QOKT403F5Q&puzzlex=738&puzzley=520&puzzlespriteh=52.48`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.puzzleDemo === 'arrived', null, { timeout: 30_000 });
      const snap = () => page.evaluate(() => {
        const p = globalThis.groddleQA.snapshot().player;
        return { x: p.x, y: p.y, g: Number(document.querySelector('canvas').dataset.puzzleGravity) };
      });
      // The pad turns gravity to x-0.1; the head comes to rest under the overhang (y 278).
      await page.waitForFunction(() => Number(document.querySelector('canvas').dataset.puzzleGravity) < 0, null, { timeout: 8000 });
      await page.waitForTimeout(3500);
      const up = await snap();
      assert.ok(Math.abs(up.y - 278 - 44.61) < 0.5, `floated to y ${up.y.toFixed(2)}, not 44.61 px under y 278`);
      await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(3500);
      await page.keyboard.up('ArrowLeft');
      const end = await snap();
      assert.ok(end.x < 600, `held at the overhang's left end: x ${end.x.toFixed(2)}, y ${end.y.toFixed(2)}`);
      await page.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});
