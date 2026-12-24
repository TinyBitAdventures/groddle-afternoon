/**
 * Join the Club village (quest-rooms/clubhouse.js): the red crowns hang at and below deck level,
 * down to the fence top, as in the Snaps (keen_eyed_noticers 124315), not above the decks.
 * Art only: the decks, rungs and walk lines stay put. Austin 2026-12-19, quick fixes after #1576.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as club from '../public/js/quest-rooms/clubhouse.js?v=ee6b5241';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/clubhouse.js'), 'utf8');
const CROWN_H = 262; // tree_foliage_red_big.webp
const FENCE_TOP = club.FLOOR - 66 - 360 * 0.3; // fence_wood_1 (360 tall) at sy 0.3, feet at FLOOR - 66

describe('Join the Club red crowns', () => {
  it('draws the crowns from RED_CROWNS', () => {
    assert.match(src, /for \(const \[x, y, s\] of RED_CROWNS\) world\.addChild\(kit\.deco\(PIXI, 'tree_foliage_red_big'/);
    assert.ok(club.RED_CROWNS.length >= 10);
  });

  it('fills the space at and below deck level, down to the fence top', () => {
    const deckYs = Object.values(club.DECKS).map((d) => d.y);
    const highest = Math.min(...deckYs);
    for (const [x, y, s] of club.RED_CROWNS) {
      const top = y - CROWN_H * s;
      assert.ok(y <= FENCE_TOP + 20, `crown ${x} bottom ${y} at most just over the fence top`);
      assert.ok(top >= highest - 120, `crown ${x} top ${top} not up above the decks`);
      assert.ok(x >= 0 && x <= club.CLUB_W, `crown ${x} in the room`);
    }
    // Most of them hang under the low decks, between deck level and the fence.
    const low = club.RED_CROWNS.filter(([, y]) => y > Math.max(...deckYs));
    assert.ok(low.length >= club.RED_CROWNS.length - 2);
  });

  it('leaves the walk lines and rungs where they were', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(club.DECKS).map(([k, d]) => [k, [d.x1, d.x2, d.y]])), {
      charms: [360, 900, 1140], landing: [1180, 1330, 1160], jars: [1190, 1660, 900],
      clothes: [1580, 2000, 1140], vases: [2240, 2620, 1080], club: [2860, 3790, 1120],
    });
    assert.deepEqual(club.LADDERS.map((l) => [l.x, l.yTop, l.yBot]), [[430, 1140, 1400], [1255, 900, 1160], [2920, 1120, 1400]]);
  });
});
