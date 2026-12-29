/**
 * Regression tests for all 6 Neon Option A implementations from Explainer dec-28-night-check:
 * - #2040: Abode deed quests gated by Level 25 / Level 35 + persistent Maybe later decline
 * - #2036: Single-tap/click on fertilizable plot opens plot verb menu + clear 1 Guano copy
 * - #2027: Feed What? menus order raw crops / cheap foods ahead of expensive cooked dishes
 * - #2033: Crafty Bot specs for the 29 missing late-Glitch cooking recipes + Bog Sac Powder
 * - W234:  Open House Library Annex read-only access (door, signpost, bay UI readOnly)
 * - #2037: Group Hall Room (HALLCLUB_*) shared drops + tabletop placement host resolution
 *
 * Run: node --test tests/dec29-night-explainer-fixes.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  ABODE_DEED_TIERS,
  REAL_ESTATE_DEED_1,
  REAL_ESTATE_DEED_2,
  abodeDeedOfferFor,
} from '../public/js/abode-deed-quests.js?v=0d391900';
import { declineOffer } from '../public/js/quest-offers.js?v=1494dd55';
import { FERTILIZE_TEXT, createGarden, fertilizePlot } from '../public/js/garden.js?v=7eec2b69';
import { PLOT_CARD_TEXT } from '../public/js/garden-plot-card.js?v=15cfad46';
import { getVerbsFor } from '../public/content.js?v=091c6732';
import { babyFoodOptions, compareFeedFood } from '../public/js/animal-husbandry.js?v=7b796cdb';
import { listAnimalFeedOptions } from '../public/js/animals.js?v=ef40e409';
import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=256d50bb';
import { setMakingItemMeta, ensureMakingItems } from '../public/js/making.js?v=e937d571';
import { setCraftybotSpecs, craftybotSpec } from '../public/js/craftybot.js?v=b6c0ba8b';
import { fullPlaceName, isHallClubStreet, isSharedStreet, shareReason } from '../public/js/drops-mp.js?v=b4ad10a7';
import { normalizeHomeDecorState, stackSurfaceAt } from '../public/js/home-decor.js?v=e8f1b5df';
import { hallStackHostAt } from '../public/js/features/group-hall-social-feature.js?v=dd8c7a9e';
import { hallLibraryFeature } from '../public/js/features/hall-library-feature.js?v=172f0fa1';

const ROOT = join(import.meta.dirname, '..');

describe('#2040: Abode deed quest level gating and persistent decline', () => {
  it('gates A Second Key at Level 25+ and Master of Many Doors at Level 35+', () => {
    const qs = { active: {}, completed: [], offers: { declined: {} } };
    assert.equal(abodeDeedOfferFor(qs, { level: 24, heldCount: 1 }), null);
    assert.equal(abodeDeedOfferFor(qs, { level: 25, heldCount: 0 }), null);
    assert.equal(abodeDeedOfferFor(qs, { level: 25, heldCount: 1 })?.classTsid, REAL_ESTATE_DEED_1);

    const qsTier2 = { active: {}, completed: [REAL_ESTATE_DEED_1], offers: { declined: {} } };
    assert.equal(abodeDeedOfferFor(qsTier2, { level: 27, heldCount: 2 }), null, 'Level 27 does not get Level 35 offer');
    assert.equal(abodeDeedOfferFor(qsTier2, { level: 34, heldCount: 2 }), null);
    assert.equal(abodeDeedOfferFor(qsTier2, { level: 35, heldCount: 2 })?.classTsid, REAL_ESTATE_DEED_2);
    assert.equal(ABODE_DEED_TIERS[0].minLevel, 25);
    assert.equal(ABODE_DEED_TIERS[1].minLevel, 35);
  });

  it('persists Maybe later via declineOffer so Magic Rock stops re-nagging', () => {
    const qs = { active: {}, completed: [REAL_ESTATE_DEED_1] };
    assert.equal(abodeDeedOfferFor(qs, { level: 35, heldCount: 2 })?.classTsid, REAL_ESTATE_DEED_2);
    declineOffer(qs, REAL_ESTATE_DEED_2, 1_700_000_000_000);
    assert.equal(abodeDeedOfferFor(qs, { level: 35, heldCount: 2 }), null);
  });
});

describe('#2036: Gardening Guano confirmation menu & 1 Guano copy', () => {
  it('names 1 Guano in verb label, tooltip, plot card, and completion message', () => {
    assert.equal(FERTILIZE_TEXT.done, 'You fertilized a plot with 1 Guano.');
    assert.match(FERTILIZE_TEXT.tipOk, /1 Guano/);
    assert.match(PLOT_CARD_TEXT.fertilize.tip, /1 Guano/);

    const now = Date.now();
    const garden = createGarden({ cols: 1, rows: 1, now });
    const plot = garden.plots['1-1'];
    Object.assign(plot, { state: 'seeds', seed: 'seed_spinach', wet: true, wetAt: now, stageStartedAt: now });
    const verbs = getVerbsFor(
      { classId: 'garden_plot', label: 'Plot 1-1', state: { garden, plotKey: '1-1', plot } },
      { inv: { guano: 2 }, pc: { energy: 50, mood: 50 } },
    );
    const fert = verbs.find((v) => v.id === 'fertilize');
    assert.ok(fert);
    assert.match(fert.label, /1 Guano/);
    assert.match(fert.tooltip, /1 Guano/);

    const res = fertilizePlot(garden, '1-1', { guano: 2 }, { now });
    assert.equal(res.ok, true);
    assert.deepEqual(res.msgs, ['You fertilized a plot with 1 Guano.']);
  });
});

describe('#2027: Feed What? puts cheap/raw foods ahead of expensive cooked dishes', () => {
  it('puts raw crops and grain ahead of Abbasid Ribs across piggy, batterfly, feeder, and babies', async () => {
    resetContentCatalogs();
    await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
    const makingRaw = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/making-items.json'), 'utf8'));
    setMakingItemMeta(makingRaw.items || makingRaw);
    ensureMakingItems();
    const inv = { abbasid_ribs: 2, waffles: 1, sammich: 3, carrot: 5, grain: 4, cherry: 2, plain_bubble: 3, hard_bubble: 2 };
    for (const cls of ['npc_piggy', 'npc_batterfly', 'piggy_feeder']) {
      const ids = listAnimalFeedOptions(cls, inv).map((o) => o.classTsid);
      assert.ok(ids.indexOf('grain') < ids.indexOf('carrot'), `${cls}: grain before carrot`);
      assert.ok(ids.indexOf('carrot') < ids.indexOf('sammich'), `${cls}: carrot before sammich`);
      assert.ok(ids.indexOf('sammich') < ids.indexOf('abbasid_ribs'), `${cls}: sammich before abbasid_ribs`);
      assert.equal(ids[ids.length - 1], 'abbasid_ribs', `${cls}: Abbasid Ribs last`);
    }
    const pigletIds = babyFoodOptions('piglet', { pumpkin: 2, carrot: 3, spinach: 2 }).map((o) => o.classTsid);
    assert.deepEqual(pigletIds, ['spinach', 'carrot', 'pumpkin']);
    const catIds = babyFoodOptions('caterpillar', inv).map((o) => o.classTsid);
    assert.deepEqual(catIds, ['plain_bubble', 'hard_bubble']);
    assert.ok(compareFeedFood({ classTsid: 'grain', label: 'Grain' }, { classTsid: 'abbasid_ribs', label: 'Abbasid Ribs' }) < 0);
    resetContentCatalogs();
  });
});

describe('#2033: Crafty Bot specs cover 29 late-Glitch cooking recipes + Bog Sac Powder', () => {
  it('includes all 29 missing cooking recipes (322-350) and bog_sac_powder with valid nested trees', () => {
    const json = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/craftybot-specs.json'), 'utf8'));
    setCraftybotSpecs(json.specs);
    const expected = [
      'kings_of_condiments', 'legumes_parisienne', 'hototot_rub', 'swing_batter', 'desssert_rub',
      'naraka_flame_rub', 'trump_rub', 'death_to_veg', 'glitchepoix', 'urfu', 'salmon_jaella',
      'kind_breakfurst_burrito', 'roux', 'red', 'stock_sauce', 'green', 'vegmageddon', 'pottine',
      'maburger_royale', 'hot_potatoes', 'potcorn', 'pad_tii', 'swank_zucchini_loaf', 'heston_mash',
      'luxury_tortellini', 'precious_potato_salad', 'hungry_nachos', 'potians_feast', 'onion_rings',
      'bog_sac_powder',
    ];
    for (const cls of expected) {
      const spec = craftybotSpec(cls);
      assert.ok(spec && Array.isArray(spec.ingredients) && spec.ingredients.length > 0, `spec for ${cls}`);
      assert.ok(spec.required_ingredients && Object.keys(spec.required_ingredients).length > 0, `leaves for ${cls}`);
    }
    const bog = craftybotSpec('bog_sac_powder');
    assert.equal(bog.tool.class_tsid, 'beaker');
    assert.equal(bog.tool.tool_wear, undefined, 'beaker has no tool_wear in Crafty Bot');
    assert.equal(bog.required_ingredients.element_red, 425);
    assert.equal(bog.required_ingredients.barnacle, 10);
    assert.equal(craftybotSpec('onion_rings').tool.class_tsid, 'frying_pan');
    assert.equal(craftybotSpec('onion_rings').tool.tool_wear, 1);
  });
});

describe('W234 (Austin Option A): Open House Library Annex read-only access', () => {
  it('unlocks the Annex door for outsiders during Open House and locks it when closed', () => {
    const makeEngine = (openMin) => ({
      query(q, arg) {
        if (q === 'groupHallOwner' && String(arg) === '692') return { group: { id: 42, name: 'Test Guild' } };
        if (q === 'myGroupIds') return [99];
        if (q === 'hallOpenMinutes' && String(arg) === '692') return openMin;
        return null;
      },
    });
    const target = { featureId: 'hall-library', classId: 'hall_library_annex_door', state: { job: '692' } };
    const closed = hallLibraryFeature.verbsFor(target, makeEngine(0));
    assert.equal(closed[0].enabled, false);
    assert.match(closed[0].reason, /Test Guild/);

    const open = hallLibraryFeature.verbsFor(target, makeEngine(45));
    assert.equal(open[0].enabled, true);
    assert.match(open[0].tooltip, /Open House: read-only/);
  });
});

describe('#2037: Group Hall Room (HALLCLUB_*) shared drops & tabletop host resolution', () => {
  it('recognizes HALLCLUB_<job> as a shared drop street with hall room wording', () => {
    assert.equal(isHallClubStreet('HALLCLUB_692'), true);
    assert.equal(isHallClubStreet('HALLLIB_692'), false);
    assert.equal(isSharedStreet('HALLCLUB_692'), true);
    assert.equal(fullPlaceName('HALLCLUB_692'), 'hall room');
    const table = { items: { apple: { max: 50 }, sammich: { max: 20 } } };
    assert.equal(shareReason('sammich', table, { street: 'HALLCLUB_692' }), '');
    assert.equal(shareReason('bag_gift_box_wrapped', table, { street: 'HALLCLUB_692', presents: true }), 'present');
  });

  it('snaps tabletop drops onto hall_furniture_table and resolves its host piece id for shared stacks', () => {
    const decor = normalizeHomeDecorState({
      segments: 10,
      placed: [{ id: 17, classTsid: 'hall_furniture_table', x: 640, y: 620, z: 3, facingRight: true }],
    });
    const table = decor.placed[0];
    const surface = stackSurfaceAt(decor, table.x, table.y - 90);
    assert.equal(surface.on, 17, 'stackSurfaceAt lands on hall_furniture_table');
    assert.equal(hallStackHostAt(decor, surface.x, surface.y), 17, 'hallStackHostAt resolves table host id from (x, y)');
    assert.equal(hallStackHostAt(decor, table.x, 620), null, 'floor drop returns null host');
    assert.equal(hallStackHostAt(decor, 50, surface.y), null, 'away from table returns null host');
  });
});
