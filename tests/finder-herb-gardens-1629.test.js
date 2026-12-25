/**
 * #1629 (Yen): the Finder found only crop beds. Searching "herb" or "herb garden" led to the Community
 * Garden entry (crop streets only), and the three Firebog Herb Gardens streets, whose beds sit in planter
 * boxes (street-ecology gardenBoxes, `gardens` 0), were in no entry at all. Crop and herb gardens are now
 * two entries; the crop one keeps the id community_garden so saved Finder marks still match.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { finderThingFromEvent, searchFinder } from '../public/js/finder.js?v=682d9216';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/finder.json'), 'utf8'));
const thing = (id) => catalog.things.find((t) => t.id === id);
const HERB_STREETS = ['GA95U14319524O9', 'GA97L62229522GS', 'GA99U5PI39524GN'];

describe('#1629: Herb Gardens and Crop Gardens are found apart', () => {
  it('the three Firebog Herb Gardens streets are in the Herb Garden entry, with their bed counts', () => {
    const herb = thing('herb_garden');
    assert.ok(herb, 'a herb_garden entry');
    assert.equal(herb.name, 'Herb Garden');
    assert.equal(herb.kind, 'Gardens');
    assert.deepEqual(herb.streets.map(([s]) => s).sort(), [...HERB_STREETS].sort());
    assert.ok(herb.streets.every(([, n]) => n > 0));
  });

  it('the crop entry keeps its id, is called Crop Garden, and holds no herb street', () => {
    const crop = thing('community_garden');
    assert.equal(crop.name, 'Crop Garden');
    assert.ok(crop.streets.length > 0);
    assert.ok(crop.streets.every(([s]) => !HERB_STREETS.includes(s)));
    assert.doesNotMatch(crop.words, /\bherbs?\b/);
  });

  it('searching herb finds the Herb Garden first; searching crop finds the Crop Garden', () => {
    for (const q of ['herb', 'herb garden', 'herbs']) {
      const hits = searchFinder(catalog, q).hits.map((h) => h.thing?.id ?? h.id);
      assert.equal(hits[0], 'herb_garden', `${q}: ${hits.slice(0, 3)}`);
      assert.ok(!hits.includes('community_garden'), `${q} should not offer crop beds`);
    }
    assert.equal(searchFinder(catalog, 'crop garden').hits.map((h) => h.thing?.id ?? h.id)[0], 'community_garden');
  });

  it('a herb harvest marks the Herb Garden, a crop harvest the Crop Garden', () => {
    assert.equal(finderThingFromEvent('herb_harvest:rookswort'), 'herb_garden');
    assert.equal(finderThingFromEvent('garden_harvest:onion'), 'community_garden');
    assert.equal(finderThingFromEvent('garden_plot:harvest'), 'community_garden');
  });
});
