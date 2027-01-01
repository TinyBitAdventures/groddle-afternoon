/**
 * Join the Club village (quest-rooms/clubhouse-art.js): the red crowns are where the players' whole-street picture has
 * them, over the decks and under them, none left out. Austin 2026-12-19 asked for them at and below deck level from the
 * snaps then at hand; the whole picture (2026-12-29) shows both, so the picture now decides.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as club from '../public/js/quest-rooms/clubhouse.js?v=7ea6a653';
import { LAYOUT } from '../public/js/quest-rooms/clubhouse-art.js?v=77a500fb';

const crowns = LAYOUT.layers.flatMap((l) => l.decos).filter((d) => d[0].startsWith('tree_foliage_red'));

describe('Join the Club red crowns', () => {
  it('hang over the huts and in the pines under the decks', () => {
    assert.ok(crowns.length >= 30, `${crowns.length}`);
    const low = Math.max(...Object.values(club.DECKS).map((d) => d.y));
    const high = Math.min(...Object.values(club.DECKS).map((d) => d.y));
    assert.ok(crowns.some((d) => d[2] < high), 'over the decks');
    assert.ok(crowns.some((d) => d[2] > low), 'under the decks');
    for (const d of crowns) assert.ok(d[2] <= 1200, 'none on the field');
  });

  it('keep the pictured walk lines and rungs', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(club.DECKS).map(([k, d]) => [k, d.y])), {
      charms: 942, landing: 957, jars: 618, clothes: 606, vases: 508, club: 594, perch: 622, ledge: 1000, table: 512,
    });
    assert.deepEqual(club.LADDERS.map((l) => [l.x, l.yTop, l.yBot]), [[640, 942, 1390], [1435, 618, 957], [2112, 606, 1000]]);
  });
});
