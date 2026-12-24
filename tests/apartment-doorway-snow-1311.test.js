import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { APARTMENT, apartmentInsidePoly } from '../public/js/apartment.js?v=9acdc1e8';
import { apartmentRoom } from '../public/js/apartment-style.js?v=6ccc40d5';
import { snowOutdoorClip } from '../public/js/features/seasons-feature.js?v=2e3a3b94';

const root = join(import.meta.dirname, '..');

describe('Report #1311: apartment doorway seams and masked outdoor-only snow', () => {
  it('papered left apartment wall omits the chopped crosssection_endwall_groddle1 post at x=600 while keeping the right frame', () => {
    const room = apartmentRoom({ walls: Array(7).fill('red_brick'), floor: 'woodpanel', ceiling: 'wood' });
    const frames = room.pieces.filter((p) => p.layer === 'frame_v');
    assert.equal(frames.length, 1, 'only the right end wall keeps a vertical timber frame');
    assert.ok(frames[0].x > 0, 'right end frame sits at the right edge, not x=0 (world x=600)');
  });

  it('apartmentInsidePoly starts at outer wall x=572, stays within roomTop..roomBottom, and traces around the doorway arch and step', () => {
    const poly = apartmentInsidePoly();
    assert.ok(Array.isArray(poly) && poly.length >= 20);
    assert.equal(poly[0], APARTMENT.wallLeft, 'starts at outer wall x=572');
    assert.equal(poly[1], APARTMENT.roomTop, 'starts at ceiling cross-section beam (below exterior top wall)');
    // Arch peak point (686, 621) keeps doorway & step outside the indoor night polygon; never extends into tower wall below roomBottom.
    let hasArchRight = false;
    for (let i = 0; i < poly.length; i += 2) {
      if (poly[i] === 686 && poly[i + 1] === 621) hasArchRight = true;
      assert.ok(poly[i + 1] >= APARTMENT.roomTop && poly[i + 1] <= APARTMENT.roomBottom, `y=${poly[i + 1]} stays inside room cross-section`);
    }
    assert.equal(hasArchRight, true, 'traces around balcony doorway threshold');
  });

  it('snowOutdoorClip reads engine.outdoorSnowClip for split scenes and game.js masks balcony/yard/roof outdoors', () => {
    const fakeClip = { edge: 572, roofY: null, left: -840, right: 4572, top: -1500, bottom: 2100 };
    assert.deepEqual(snowOutdoorClip({ street: { homePlace: 'balcony' }, outdoorSnowClip: () => fakeClip }), fakeClip);
    assert.equal(snowOutdoorClip({ street: null, outdoorSnowClip: () => fakeClip }), null);
    assert.equal(snowOutdoorClip({ street: { tsid: 'GA5' } }), null);
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /outdoorSnowClip:\s*\(\)\s*=>\s*\{[\s\S]{0,400}place !== 'balcony' && place !== 'yard'/);
    const seasons = readFileSync(join(root, 'public/js/features/seasons-feature.js'), 'utf8');
    assert.match(seasons, /glitchmas-snow-outdoor-mask/);
    assert.match(seasons, /b\.root\.mask = g;/);
  });
});
