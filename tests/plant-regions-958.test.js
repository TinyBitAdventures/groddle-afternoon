// #958: The Unbearable Lightness of Bean counts regions (offers.distinct[quest].hub_plant_beans),
// but its card showed only "2/3". The card now names the regions done, beside a hint where beans grow,
// as Notice the Unnoticeable's card names its Cold spots.
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=d40c9942';
import { createQuestState } from '../public/js/quests.js?v=dff270f6';
import { acceptOffer, routeQuestEvent } from '../public/js/quest-offers.js?v=e873ae20';
import {
  BEAN_REGIONS_HINT, BEAN_REGIONS_QUEST, CAN_PLANT_MAPPINGS, beanRegionsDoneLine, createPlot, performPlotVerb,
} from '../public/js/patches.js?v=8a1c46fc';
import { FIREBOG_HUBS, IX_HUBS, URALIA_HUBS } from '../public/js/street-spirits.js?v=a946142d';

const pub = (p) => fileURLToPath(new URL(`../public/${p}`, import.meta.url));
const game = readFileSync(pub('game.js'), 'utf8');
const index = JSON.parse(readFileSync(pub('assets/streets/index.json'), 'utf8'));
const hubName = (id) => Object.values(index.streets).find((s) => String(s.hubId) === String(id))?.hubName || '';
const ctx = { managedOnly: true, pc: { currants: 0, xp: 0, energy: 50, mood: 50 } };

describe('#958: the bean-regions card names the regions done', () => {
  before(async () => { await loadContentCatalogsFromDir(pub('assets/content')); });

  it('counts each region once and names them (Groddle Meadow 58, Bortola 75)', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, BEAN_REGIONS_QUEST, { now: 1 }).ok, true);
    for (const hub of [58, 58, 75]) routeQuestEvent(qs, `hub_bean_planted:${hub}`, 1, ctx);
    assert.equal(qs.active[BEAN_REGIONS_QUEST].progress.hub_plant_beans, 2);
    const done = qs.offers.distinct[BEAN_REGIONS_QUEST].hub_plant_beans;
    assert.equal(beanRegionsDoneLine(done, hubName), 'Done: Groddle Meadow · Bortola');
    assert.equal(beanRegionsDoneLine([], hubName), '');
  });

  it('a home street sends no region, as in Glitch', () => {
    const plot = createPlot('patch');
    plot.stage = 'clean';
    const result = performPlotVerb(plot, 'plant:bean_bean', { hubId: 'home', inv: { bean_bean: 1 }, pc: { energy: 50, mood: 50, xp: 0 }, now: 1 });
    assert.equal(result.ok, true);
    assert.ok(!result.counters.some((r) => r.counter.startsWith('hub_bean_planted')));
  });

  it('the hint agrees with where each bean can be planted (patch.js 813-833)', () => {
    const firebog = FIREBOG_HUBS.filter((h) => h !== '77').map(Number);
    const under = URALIA_HUBS.map(Number);
    const ix = IX_HUBS.map(Number);
    assert.deepEqual([...CAN_PLANT_MAPPINGS.trant_spice].sort(), [...firebog, ...ix].sort());
    assert.deepEqual([...CAN_PLANT_MAPPINGS.trant_gas].sort(), [...firebog, ...ix, ...under].sort());
    for (const t of ['trant_bean', 'trant_fruit', 'wood_tree']) {
      assert.ok(!CAN_PLANT_MAPPINGS[t].some((h) => [...firebog, ...under, ...ix].includes(h)), t);
    }
    assert.ok(under.every((h) => CAN_PLANT_MAPPINGS.trant_bubble.includes(h)) && CAN_PLANT_MAPPINGS.trant_bubble.includes(27));
    assert.ok(!firebog.some((h) => CAN_PLANT_MAPPINGS.trant_bubble.includes(h)));
    assert.match(BEAN_REGIONS_HINT, /Spice in Firebog and Ix/);
    assert.doesNotMatch(BEAN_REGIONS_HINT, /—|\bwe\b/i);
  });

  it('the quest card draws both lines from the saved regions', () => {
    const at = game.indexOf('p.def.classTsid === BEAN_REGIONS_QUEST');
    assert.ok(at > 0, 'drawQuestLogCard has a branch for the quest');
    const branch = game.slice(at, at + 900);
    assert.match(branch, /offers\?\.distinct\?\.\[BEAN_REGIONS_QUEST\]\?\.hub_plant_beans/);
    assert.match(branch, /beanRegionsDoneLine\(/);
    assert.match(branch, /BEAN_REGIONS_HINT/);
  });
});
