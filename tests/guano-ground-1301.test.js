/**
 * #1301 follow-up / #1243: Guano ground resting height on Ilmenskie cavern streets.
 * Ensures guanoRestY never falls back to engine.player.y (an upper ledge or mid-air jump)
 * when a Batterfly dips below a floor hump or flies over a platform gap.
 *
 * Run: node --test tests/guano-ground-1301.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guanoRestY } from '../public/js/features/animal-husbandry-feature.js?v=9388f008';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { stackRestY } from '../public/js/walk-surface.js?v=a5f17b4c';

const root = join(import.meta.dirname, '..');

function loadPlats(tsid) {
  const st = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
  return platformsScreen(st);
}

describe('#1301 / #1243: Guano resting ground height in Ilmenskie', () => {
  it('matches stackRestY for normal drops above multi-tier cavern floors', () => {
    const platforms = [
      { x1: 0, y1: 350, x2: 2000, y2: 350, pcPerm: -1, itemPerm: -1 },
      { x1: 0, y1: 750, x2: 2000, y2: 750, pcPerm: -1, itemPerm: -1 },
    ];
    const engine = { platforms, player: { y: 350 }, groundY: 900 };
    assert.equal(guanoRestY(engine, 500, 600), stackRestY(platforms, 500, 600));
    assert.equal(guanoRestY(engine, 500, 600), 750);
  });

  it('brings below-floor dips up onto the lowest floor above fromY instead of snapping to player.y on an upper ledge', () => {
    // Reproduces Malika Whim / Churni Sanctum geometry: upper ledge y=349, lower floor y=744,
    // Batterfly dipped slightly below floor hump (fromY=775) while player stands on upper ledge (y=349).
    const platforms = [
      { x1: 0, y1: 349, x2: 2000, y2: 349, pcPerm: -1, itemPerm: -1 },
      { x1: 0, y1: 744, x2: 2000, y2: 744, pcPerm: -1, itemPerm: -1 },
    ];
    const engine = { platforms, player: { y: 349 }, groundY: 900 };
    assert.equal(guanoRestY(engine, 1014, 775), 744, 'must rest on lower floor (744), not upper ledge (349)');
  });

  it('settles onto the nearest platform edge over a horizontal gap in real Ilmenskie street Kosi Aracana (never floats at player.y)', () => {
    // Kosi Aracana (GM113FUK5422FVO) has a platform gap at x=89.
    const platforms = loadPlats('GM113FUK5422FVO');
    const engine = { platforms, player: { y: 400 }, groundY: 1900 };
    const y = guanoRestY(engine, 89, 1483);
    assert.ok(Number.isFinite(y));
    assert.notEqual(y, 400, 'must not float mid-air at engine.player.y');
    assert.ok(y > 1400, `expected floor near lower cavern (~1800), got ${y}`);
  });

  it('re-settles saved guano rows in buildPile when reloading a street', () => {
    const src = readFileSync(join(root, 'public/js/features/animal-husbandry-feature.js'), 'utf8');
    assert.match(src, /function buildPile[\s\S]*?guanoRestY\(engine, row\.x/);
  });
});
