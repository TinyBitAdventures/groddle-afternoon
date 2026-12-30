/**
 * Regression test for W288: visitors chain-falling through stacked floor holes (manholes) in
 * multi-floor houses and arrival holeGraceId protection (matching owner homes-feature behavior).
 *
 * Run: node --test tests/visit-floor-holes-chain.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { FALL_CHAIN_MAX_MS, FALL_MAX_MS, chainFallCheck, fallCheck, holeUnder } from '../public/js/home-floor-holes.js?v=8091c12f';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(HERE, '../public/js/features/neighbours-mp-feature.js'), 'utf8');

describe('visitor stacked floor-hole chain fall and arrival holeGraceId (W288)', () => {
  it('neighbours-mp-feature imports and wires chainFallCheck, FALL_CHAIN_MAX_MS, holeUnder, and holeGraceId', () => {
    assert.match(SRC, /FALL_CHAIN_MAX_MS/, 'imports FALL_CHAIN_MAX_MS');
    assert.match(SRC, /chainFallCheck/, 'imports and calls chainFallCheck');
    assert.match(SRC, /holeUnder/, 'imports and calls holeUnder');
    assert.match(SRC, /let holeGraceId = null;/, 'tracks arrival holeGraceId');
    assert.match(SRC, /ignoreId:\s*holeGraceId/, 'passes ignoreId: holeGraceId to fallCheck');
    assert.match(SRC, /maxMs:\s*holeFall\.chained \? FALL_CHAIN_MAX_MS : FALL_MAX_MS/, 'uses FALL_CHAIN_MAX_MS on chained visitor falls');
    assert.match(SRC, /fall:\s*\{\s*vy,\s*depth\s*\}/, 'propagates chain depth to show(interior)');
  });

  it('aligned floor holes across floor 2 -> floor 1 -> floor 0 chain cleanly and stop at ground floor', () => {
    const hole2 = { id: 'h2', upgradeId: '323', x1: 280, x2: 360 };
    const hole1 = { id: 'h1', upgradeId: '323', x1: 280, x2: 360 };
    // Step 1: visitor walks onto floor 2 hole -> falls
    const f2 = fallCheck({ floor: 2, editing: false, busy: false, onGround: true, prevX: 250, x: 320, vx: 3, holes: [hole2], ignoreId: null });
    assert.equal(f2?.id, 'h2');
    // Step 2: arrives on floor 1 from fall (depth=1) over aligned hole1 -> chain-falls immediately
    const c1 = chainFallCheck({ floor: 1, editing: false, busy: false, x: 320, holes: [hole1], chainDepth: 1 });
    assert.equal(c1?.id, 'h1');
    // Step 3: arrives on ground floor (floor 0) -> no further chain fall
    const c0 = chainFallCheck({ floor: 0, editing: false, busy: false, x: 320, holes: [], chainDepth: 2 });
    assert.equal(c0, null);
  });

  it('arrival holeGraceId prevents immediate fall when spawning directly on top of a floor hole until walking off', () => {
    const hole = { id: 'h1', upgradeId: '323', x1: 280, x2: 360 };
    const grace = holeUnder([hole], 320)?.id ?? null;
    assert.equal(grace, 'h1');
    assert.equal(
      fallCheck({ floor: 1, editing: false, busy: false, onGround: true, prevX: 320, x: 325, vx: 2, holes: [hole], ignoreId: grace }),
      null,
      'must not trigger while still inside grace hole',
    );
    // Walking off clears grace, then walking back on triggers fall
    assert.equal(holeUnder([hole], 400), null);
    assert.equal(
      fallCheck({ floor: 1, editing: false, busy: false, onGround: true, prevX: 400, x: 330, vx: -3, holes: [hole], ignoreId: null })?.id,
      'h1',
    );
  });
});
