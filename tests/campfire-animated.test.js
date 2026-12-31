/**
 * The Juju campfire flickers wherever the remake places it (Austin 2026-12-13 on Snowed In: "can
 * this mini fire be animated?"). Its loop (juju_grandma_campfire_01a_al1, 22 frames) is in
 * js/deco-anim-list.js, and street-render plays a deco only when its placement says `animated: true`
 * (deco-anim.js isAnimatedDeco), as Glitch's own placements of it on Fernucopia (GHVQMS17V813FN7) do.
 * Snowed In and Winter Walk are our streets (tools/build-rebuilt-rooms.mjs); the Juju camp quest room
 * (quest-rooms/juju-hideout-art.js) is measured from a picture, and measured-room.js flags what plays.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAnimatedDeco } from '../public/js/deco-anim.js?v=f852b7e9';
import { SNOWED_IN_TSID } from '../public/js/rebuilt-rooms.js?v=b4dafbff';
import { WINTER_WALK_TSID } from '../public/js/winter-walk-streets.js?v=b00dd0c7';
import { LAYOUT as CAMP_ART } from '../public/js/quest-rooms/juju-hideout-art.js?v=a7b1c5ae';
import { measuredStreet } from '../public/js/measured-room.js?v=7f9b2b6e';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const FIRE = 'juju_grandma_campfire_01a_al1';
const fires = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'))
  .layers.flatMap((l) => (l.decos || []).filter((d) => d.sprite === FIRE));

describe('the Juju campfire flickers', () => {
  for (const [label, tsid] of [['Snowed In', SNOWED_IN_TSID], ['Winter Walk', WINTER_WALK_TSID], ['Fernucopia (Glitch\'s own)', 'GHVQMS17V813FN7']]) {
    it(`${label}: every campfire placement plays its loop`, () => {
      const list = fires(tsid);
      assert.ok(list.length > 0, `${label} places the campfire`);
      for (const d of list) assert.equal(isAnimatedDeco(d), true, `${label} campfire at ${d.x}`);
    });
  }

  it('the Juju camp quest room draws its campfire as the loop', () => {
    const list = measuredStreet(CAMP_ART).layers.flatMap((l) => l.decos).filter((d) => d.sprite === FIRE);
    assert.equal(list.length, 1);
    assert.equal(isAnimatedDeco(list[0]), true, 'the loop plays');
  });
});
