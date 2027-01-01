/**
 * I367 (Austin 2026-12-10: "Allow jumping on Quarter house roofs"; four players asked): the Quarter blocks' large
 * and medium meadow houses (pol_ext_meadow, Marylpole Mount and Mien Evoke Quarters) stood no roof lines, as #1008
 * gave only the flat roofs (the Alakol and small meadow houses) one, so most of a meadow block's houses could not be
 * stood on. Now every house a block lays has roof lines that follow its art (a pitched roof's eave, gable, ridge and
 * back slope, read off its alpha by tools/lot-house-roofs/measure.py), one-way from below like Glitch's house roofs
 * (pc_perm -1), so the door and the street under them still work.
 * Checks: every Quarter house front has roof lines inside its art box, walkable (no wall-steep segment) and joined;
 * on every block a max-skill jump from the street lands on every lot's roof; the jump sweep (tests/jump-sweep.js,
 * #1163) finds no trap: no run ends under every floor or past the street's ends, and every roof walks off to the
 * street at both eaves.
 * Run: node --test tests/quarter-roofs-367.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUARTERS } from '../public/js/quarter.js?v=9da78b9f';
import { LOT_HOUSE_LOW_ROOFS, SNOW_HOUSES, QUARTER_HOUSES, lotHouseRoofLines } from '../public/js/lot-houses.js?v=27435189';
import { houseLines, lotHouse as homeLotHouse } from '../public/js/home-house.js?v=836c4cca';
import { lotHouse, lotHouseLines } from '../public/js/features/quarter-feature.js?v=2020ed0f';
import { isSolidFromBelow, isStandable, isSteepSide, platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=69c3b8bb';
import { jumpChain, lineYAt, strandedRuns, sweepJumps, walk } from './jump-sweep.js';

const root = join(import.meta.dirname, '..');
const readStreet = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
/** Every Quarter lot block (not the apartment towers' floors). */
const BLOCKS = QUARTERS.filter((q) => q.style !== 'apartment').flatMap((q) => q.blocks.map((b) => b.tsid));
const MULTS = [1, 1.2, 1.4, 1.6, 1.8];

/** A block as the game stands it: its street lines and every lot's house lines (for sale: the lot's own house). */
function blockScene(tsid) {
  const street = readStreet(tsid);
  const B = street.bounds;
  const base = platformsScreen(street);
  const lots = street.quarter.lots.map((at) => {
    const spot = { ...at, x: at.x - B.l, y: at.y - B.t };
    return { spot, roofs: lotHouseLines(spot, lotHouse(spot)) };
  });
  const roofs = lots.flatMap((l) => l.roofs);
  return { street, base, lots, roofs, scene: { platforms: [...base, ...roofs], barriers: street.barriers || [], bounds: B } };
}

/** The floor line under feet at (x, y), or null. */
const lineAt = (lines, { x, y }) => lines.find((p) => { const ly = lineYAt(p, x); return ly != null && Math.abs(ly - y) <= 3; }) || null;
/** The street's own floor's y at x (its deepest line there). */
const floorY = (base, x) => Math.max(...base.map((p) => lineYAt(p, x)).filter((v) => v != null));

describe('I367: every Quarter house front stands roof lines on its art', () => {
  const sprites = [...new Set([...Object.keys(QUARTER_HOUSES), ...BLOCKS.flatMap((t) => readStreet(t).quarter.lots.map((l) => l.sprite))])];

  it('every house a block lays (the fifteen meadow, five Alakol and three snow houses) has roof lines', () => {
    const none = sprites.filter((s) => lotHouseRoofLines(s, ...QUARTER_HOUSES[s], { x: 0, y: 0 }).length === 0);
    assert.deepEqual(none, [], 'houses nobody can stand on');
  });

  it('inside the art box, one-way from below, walkable, joined end to end, turned with the house', () => {
    for (const s of sprites) {
      const [w, h] = QUARTER_HOUSES[s];
      const all = lotHouseRoofLines(s, w, h, { x: 1000, y: 800 });
      const turned = lotHouseRoofLines(s, w, h, { x: 1000, y: 800, mirrored: true });
      // A low roof (the igloo's tunnel) comes after the house's own, its lines joined to each other.
      const lines = all.slice(0, all.length - Math.max(0, (LOT_HOUSE_LOW_ROOFS[s]?.length || 0) - 1));
      const low = all.slice(lines.length);
      for (let i = 1; i < low.length; i += 1) assert.deepEqual([low[i].x1, low[i].y1], [low[i - 1].x2, low[i - 1].y2], `${s}: the low roof's ${i - 1} and ${i} joined`);
      for (const l of low) assert.ok(isStandable(l) && !isSteepSide(l) && l.roof === true && l.y1 < 800 && l.x1 >= 1000 - w / 2, l.id);
      for (const l of lines) {
        for (const [x, y] of [[l.x1, l.y1], [l.x2, l.y2]]) {
          assert.ok(x >= 1000 - w / 2 && x <= 1000 + w / 2 && y >= 800 - h && y < 800 - h / 2, `${s}: ${JSON.stringify(l)} in the roof half of its ${w} x ${h} box`);
        }
        assert.ok(l.x1 < l.x2, `${s} ${l.id} runs left to right`);
        assert.ok(isStandable(l) && !isSolidFromBelow(l) && l.pc_perm === -1, `${s} ${l.id}: a floor jumped up through from below`);
        assert.equal(isSteepSide(l), false, `${s} ${l.id}: no wall`);
        assert.equal(l.roof, true);
      }
      const pitched = lines.some((l) => l.y1 !== l.y2);
      // The igloo is a dome and the cabin's far edge a drop: walls well above where eaves would be.
      const lowest = s in SNOW_HOUSES ? 0.9 : 0.7;
      if (pitched) {
        for (let i = 1; i < lines.length; i += 1) assert.deepEqual([lines[i].x1, lines[i].y1], [lines[i - 1].x2, lines[i - 1].y2], `${s}: segments ${i - 1} and ${i} joined`);
        const top = Math.min(...lines.map((l) => Math.min(l.y1, l.y2)));
        // The log cabin's ridge runs behind its tall chimney, which is above any roof line.
        assert.ok(top <= 800 - (s === 'k03_logcabin_01' ? 0.8 : 0.95) * h, `${s}: the line climbs to the peak (${800 - top} of ${h})`);
        assert.ok(Math.min(lines[0].y1, lines.at(-1).y2) > 800 - lowest * h, `${s}: from eave to eave`);
      }
      assert.equal(turned.length, all.length, `${s} turned`);
      const xs = (ls) => ls.flatMap((l) => [l.x1, l.x2]).sort((a, b) => a - b);
      assert.deepEqual(xs(turned), xs(all).map((x) => 2000 - x).sort((a, b) => a - b), `${s}: mirrored about its middle`);
    }
  });

  it('a pitched house picked as your house style holds its roof on your home street too', () => {
    for (const s of Object.keys(QUARTER_HOUSES).filter((x) => /_(large|medium)_/.test(x))) {
      const lines = houseLines(homeLotHouse(s), 0, 870);
      assert.ok(lines.length > 1 && lines.some((l) => l.y1 !== l.y2), `${s} on a home street: ${lines.length} lines`);
    }
  });
});

describe('I367: getting up and getting down (R81), on every block', () => {
  for (const tsid of BLOCKS) {
    it(`${tsid}: a max-skill jump from the street lands on every lot's roof`, () => {
      const { base, lots, scene } = blockScene(tsid);
      const missed = [];
      for (const { spot, roofs } of lots) {
        let landed = false;
        for (let dx = -spot.w / 2 - 120; dx <= spot.w / 2 + 120 && !landed; dx += 20) {
          const start = { x: spot.x + dx, y: floorY(base, spot.x + dx) };
          for (const dir of [-1, 0, 1]) {
            const r = jumpChain(scene, { start, dir, mult: 1.8, stopOnLand: true });
            if (r.end.onGround && roofs.includes(lineAt(scene.platforms, r.end))) { landed = true; break; }
          }
        }
        if (!landed) missed.push(`${spot.lot} ${spot.sprite}`);
      }
      assert.deepEqual(missed, [], 'roofs no jump from the street lands on');
    });

    it(`${tsid}: the sweep finds no trap (no pocket, nothing past the street's ends) and every roof walks off to the street`, () => {
      const { base, lots, roofs, scene } = blockScene(tsid);
      const W = scene.bounds.r - scene.bounds.l;
      const starts = [];
      for (const { spot } of lots) {
        for (const dx of [-0.6, -0.3, 0, 0.3, 0.6]) starts.push({ x: spot.x + dx * spot.w, y: floorY(base, spot.x + dx * spot.w) });
      }
      for (const r of roofs) starts.push({ x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 });
      const runs = sweepJumps(scene, { starts, mults: MULTS });
      assert.deepEqual(strandedRuns(scene, runs).map((r) => [r.start, r.dir, r.mult, r.end]), [], 'runs that ended under every floor');
      const out = runs.filter((r) => r.end.x < 0 || r.end.x > W);
      assert.deepEqual(out.map((r) => [r.start, r.end]), [], "runs that left the street past its ends");
      // Every roof segment: walk off either way and come down on the street's own floor (no spot with no way down).
      const stuck = [];
      for (const r of roofs) {
        for (const dir of [-1, 1]) {
          const end = walk(scene, { start: { x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 }, dir, frames: 400, buff: NORMAL_BUFF });
          const on = lineAt(scene.platforms, end);
          if (!end.onGround || !on || !base.includes(on)) stuck.push(`${r.id} ${dir}: ${JSON.stringify(end)}`);
        }
      }
      assert.deepEqual(stuck, [], 'roof lines a player cannot walk off to the street');
    });
  }
});
