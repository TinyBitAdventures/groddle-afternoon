// #1138: Seed to Scythe counts the trees grown in your home street, back yard, treehouse yard and
// apartment balcony, once each, including growth caught up while you were away (include/trants.js
// 784-799, wood_tree.js 1091-1104: Glitch counted a tree at full growth in any yard its owner had).
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=cf2b304f';
import { createQuestState } from '../public/js/quests.js?v=f79d8d61';
import { acceptOffer, homeTreesGrown, SEED_TO_SCYTHE } from '../public/js/quest-offers.js?v=3b9f9d39';
import { homeTreePlace, onOwnYard, ownYardPlace, questOffersFeature } from '../public/js/features/quest-offers-feature.js?v=ea5a45b3';
import { createPlot, growTree, normalizePlot, tickPlot } from '../public/js/patches.js?v=63ea81b3';
import { prepareStreetPlots } from '../public/js/features/patches-feature.js?v=2d48ce2f';
import { noteWoodCare } from '../public/js/woodcutting.js?v=f8e9fba2';

const here = dirname(fileURLToPath(import.meta.url));
const PUB = join(here, '../public');
const HOUR = 60 * 60 * 1000;

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
});

/** A test engine: what the quest feature reads, and a no-op for any other engine call. */
const stubEngine = (o) => new Proxy(o, { get: (t, k) => (k in t || k === 'then' || typeof k === 'symbol' ? t[k] : () => undefined) });

const home = (place, room = place === 'street' ? 'street' : 'interior') => ({
  homeContext: () => ({ inHome: true, owned: true, room, place }),
});

/** A save's grown tree on plot `patch:<i>` (as the save holds it, before normalizePlot). */
function savedTree(classId, maturity, grownAt = 1_000) {
  const plot = createPlot('patch', { now: grownAt });
  plot.stage = 'tree';
  plot.tree = { classId, state: { maturity, health: 10 }, grownAt, lastCycleAt: grownAt, resetAt: grownAt };
  return JSON.parse(JSON.stringify(plot));
}

/** The yard loads (patches-feature streetItems): the save's plots normalized, then caught up on time away. */
function loadYard(saved, now, rng = () => 0) {
  const slot = { plots: JSON.parse(JSON.stringify(saved)) };
  const plan = Object.keys(saved).map((key) => ({ key, classTsid: 'patch' }));
  for (const item of prepareStreetPlots(slot, plan, { now })) tickPlot(item.plot, now, { rng });
  return slot;
}

describe('#1138 Seed to Scythe', () => {
  it('the back yard is your own yard for beans (room interior, place house); the treehouse and balcony wait on Austin', () => {
    assert.equal(onOwnYard(home('street')), true);
    assert.equal(onOwnYard(home('house')), true);
    assert.equal(ownYardPlace(home('house')), 'house');
    assert.equal(onOwnYard(home('treehouse')), false);
    assert.equal(onOwnYard(home('apartment')), false);
    assert.equal(onOwnYard(home('tower')), false);
    assert.equal(onOwnYard({ homeContext: () => ({ inHome: true, owned: false, room: 'street', place: null }) }), false);
    assert.equal(onOwnYard({ homeContext: () => ({ inHome: false, owned: true, room: 'street', place: null }) }), false);
  });

  it('trees count in the home street, back yard, treehouse yard and balcony; not a Tower, nor a home not yours', () => {
    for (const place of ['street', 'house', 'treehouse', 'apartment']) assert.equal(homeTreePlace(home(place)), place);
    assert.equal(homeTreePlace(home('tower')), '');
    assert.equal(homeTreePlace({ homeContext: () => ({ inHome: true, owned: false, room: 'street', place: null }) }), '');
    assert.equal(homeTreePlace({ homeContext: () => ({ inHome: false, owned: true, room: 'street', place: null }) }), '');
  });

  it('a tree that reached full growth while you were away counts when you come back', () => {
    const saved = { 'patch:0': savedTree('trant_bean', 9), 'patch:1': savedTree('trant_fruit', 8, 2_000) };
    const slot = loadYard(saved, 3 * HOUR);
    assert.equal(slot.plots['patch:0'].tree.state.maturity, 10);
    assert.equal(slot.plots['patch:1'].tree.state.maturity, 10);
    const grown = homeTreesGrown(slot.plots, 'street');
    assert.equal(grown.length, 2);
    assert.deepEqual(homeTreesGrown(slot.plots, 'street'), [], 'a second look counts nothing more');
  });

  it('a Seedling that grew up and to full growth while you were away counts', () => {
    const plot = createPlot('patch', { now: 0 });
    plot.stage = 'seedling';
    plot.seedling = { trantClass: 'trant_spice', beanClass: '', plantedAt: 0, minAt: 1, maxAt: HOUR, petted: 3, petters: 1, growLevel: 0, upgradeGrowLevel: 0, thirdPetAt: 1 };
    const slot = loadYard({ 'patch:0': JSON.parse(JSON.stringify(plot)) }, 6 * HOUR);
    assert.equal(slot.plots['patch:0'].tree.state.maturity, 10);
    assert.equal(homeTreesGrown(slot.plots, 'house').length, 1);
  });

  it('a tree already fully grown before this look gets no credit (no back-credit)', () => {
    const slot = loadYard({ 'patch:0': savedTree('trant_bean', 10) }, 3 * HOUR);
    assert.deepEqual(homeTreesGrown(slot.plots, 'street'), []);
    const seedlingBornGrown = { stage: 'seedling', seedling: { trantClass: 'trant_bean', growLevel: 10 } };
    growTree(seedlingBornGrown, 5);
    assert.deepEqual(homeTreesGrown({ 'patch:0': seedlingBornGrown }, 'street'), [], 'patch_seedling.js growUp sets maturity, no plusMaturity');
  });

  it('a Wood Tree counts at maturity 6, grown by care', () => {
    const plot = normalizePlot(savedTree('wood_tree', 5));
    const plots = { 'patch:3': plot };
    assert.deepEqual(homeTreesGrown(plots, 'house'), []);
    const s = plot.tree.state;
    s.carePets = 99;
    s.careWaters = 99;
    noteWoodCare(s, 'pet', 10);
    assert.equal(noteWoodCare(s, 'water', 10), 'grew');
    assert.equal(s.maturity, 6);
    assert.equal(homeTreesGrown(plots, 'house').length, 1);
  });

  it('the same plot in the home street and the back yard, or a new tree in it later, is another tree', () => {
    const street = loadYard({ 'patch:0': savedTree('trant_bean', 9) }, 3 * HOUR);
    const back = loadYard({ 'patch:0': savedTree('trant_bean', 9) }, 3 * HOUR);
    const later = loadYard({ 'patch:0': savedTree('trant_bean', 9, 50_000) }, 3 * HOUR);
    const tree = loadYard({ 'patch:0': savedTree('trant_bean', 9) }, 3 * HOUR);
    const balcony = loadYard({ 'patch:0': savedTree('trant_bean', 9) }, 3 * HOUR);
    const ids = [
      ...homeTreesGrown(street.plots, 'street'), ...homeTreesGrown(back.plots, 'house'), ...homeTreesGrown(later.plots, 'street'),
      ...homeTreesGrown(tree.plots, 'treehouse'), ...homeTreesGrown(balcony.plots, 'apartment'),
    ];
    assert.equal(new Set(ids).size, 5, ids.join(' '));
  });

  it('five trees across both yards complete the count, each once, through the feature', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, SEED_TO_SCYTHE, { inv: {}, now: 1_000 }).ok, true);
    const slots = {
      street: loadYard({ 'patch:0': savedTree('trant_bean', 9), 'patch:1': savedTree('trant_egg', 9), 'patch:2': savedTree('trant_bubble', 9) }, 3 * HOUR),
      house: loadYard({ 'patch:0': savedTree('trant_bean', 9), 'patch:1': savedTree('trant_fruit', 9) }, 3 * HOUR),
    };
    let place = 'street';
    let prompts = 0;
    const engine = stubEngine({
      ...home('street'),
      homeContext: () => ({ inHome: true, owned: true, room: place === 'street' ? 'street' : 'interior', place }),
      questState: qs,
      streetSlot: () => slots[place],
      inv: {},
      pc: { level: 10, xp: 0 },
      learnedSkills: [],
      unlockedAchievements: [],
      activeBuffIds: () => [],
      street: {},
      streetTsid: '',
      save() {},
      updateHud() {},
      setData() {},
      pushActivity() {},
      prompt: () => { prompts += 1; },
      mode: 'solo', param: () => '',
    });
    const look = () => questOffersFeature.onStreetEnter({}, engine);
    look();
    look();
    assert.equal(qs.active[SEED_TO_SCYTHE].progress.pol_trants_fully_grown, 3, 'the home street: 3 trees, each once');
    place = 'house';
    look();
    assert.ok(qs.completed.includes(SEED_TO_SCYTHE), 'the back yard\'s 2 make 5');
    assert.equal(prompts, 5, 'One of your trees is now fully grown! once per tree');
  });

  it('a treehouse-yard tree and a balcony tree count through the feature, each once; grown before: no credit', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, SEED_TO_SCYTHE, { inv: {}, now: 1_000 }).ok, true);
    const slots = {
      treehouse: loadYard({ 'patch:0': savedTree('trant_bean', 9), 'patch:1': savedTree('trant_fruit', 10) }, 3 * HOUR),
      apartment: loadYard({ 'patch:0': savedTree('trant_egg', 9) }, 3 * HOUR),
    };
    let place = 'treehouse';
    let prompts = 0;
    const engine = stubEngine({
      homeContext: () => ({ inHome: true, owned: true, room: 'interior', place }),
      questState: qs,
      streetSlot: () => slots[place],
      inv: {}, pc: { level: 10, xp: 0 }, learnedSkills: [], unlockedAchievements: [], activeBuffIds: () => [], street: {}, streetTsid: '',
      save() {}, updateHud() {}, setData() {}, pushActivity() {},
      prompt: () => { prompts += 1; },
      mode: 'solo', param: () => '',
    });
    const look = () => questOffersFeature.onStreetEnter({}, engine);
    look();
    look();
    assert.equal(qs.active[SEED_TO_SCYTHE].progress.pol_trants_fully_grown, 1, 'the treehouse yard: the tree that grew, once (the one already grown gets no back-credit)');
    place = 'apartment';
    look();
    look();
    assert.equal(qs.active[SEED_TO_SCYTHE].progress.pol_trants_fully_grown, 2, 'the balcony\'s tree');
    assert.equal(prompts, 2);
  });

  it('a bean planted in the back yard counts pol_beans_planted (items/patch.js 781-782)', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, 'soilappreciation_plant_beans_in_back_yard_patches', { inv: {}, now: 1_000 }).ok, true);
    const base = { ...home('house'), questState: qs, inv: {}, pc: { level: 10, xp: 0 }, learnedSkills: [], unlockedAchievements: [], activeBuffIds: () => [], street: {}, streetTsid: '', save() {}, updateHud() {}, setData() {}, pushActivity() {}, mode: 'solo', param: () => '' };
    const engine = stubEngine(base);
    questOffersFeature.onEvent('patch:plant', 1, engine);
    assert.equal(qs.active.soilappreciation_plant_beans_in_back_yard_patches?.progress?.pol_beans_planted, 1);
    const treehouse = stubEngine({ ...base, ...home('treehouse') });
    questOffersFeature.onEvent('patch:plant', 1, treehouse);
    assert.equal(qs.active.soilappreciation_plant_beans_in_back_yard_patches?.progress?.pol_beans_planted, 1, 'beans in the treehouse yard still wait on Austin');
  });
});
