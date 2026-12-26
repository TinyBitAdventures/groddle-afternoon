/**
 * #1329 / I489 Refrigerator: standalone food-only storage furniture (64 slots, 4 x 16) with 5 styles
 * (Retro Mint base + 4 upgrades 9401-9404), Construction Tool recipe, flat top surface, and site
 * ledger food-only parity.
 *
 * Run: node --test tests/refrigerator-i489.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  REFRIGERATOR_ART,
  REFRIGERATOR_CLASS,
  REFRIGERATOR_DECOR,
  REFRIGERATOR_ITEM,
  REFRIGERATOR_RECIPE,
  REFRIGERATOR_SLOTS,
  REFRIGERATOR_STYLES,
  REFRIGERATOR_UPGRADES,
} from '../public/js/refrigerator.js?v=80989f10';
import {
  CABINETS,
  STORAGE_TEXT,
  cabinetDef,
  cabinetPut,
  cabinetRefusal,
  isCabinetClass,
  isFoodOnlyCabinet,
  isFridgeFood,
  isStorageClass,
  normalizeContents,
  storagePickupLock,
} from '../public/js/home-storage.js?v=63f4b787';
import {
  createHomeDecorState,
  furnitureDef,
  listPlaceable,
  placeFurniture,
  surfaceHeight,
} from '../public/js/home-decor.js?v=befb6ceb';
import {
  BONUS_CARDS,
  FURNITURE_UPGRADES,
  applyUpgrade,
  hasUpgrades,
  pieceLabel,
  rollBonusUpgrade,
  upgradeArt,
} from '../public/js/furniture-upgrades.js?v=a70f30ee';
import { takesNoSlot } from '../public/js/pack-slots.js?v=6fbee0de';
import { FRIDGE_FOOD_CLASSES } from '../public/js/pack-slots-data.js?v=10a64f78';
import { OWN_ONE_CLICK } from '../public/js/world-context-menu.js?v=d0650ab9';
import { HIRES_ICONS } from '../public/js/icon-hires.js?v=f658ae16';

const ROOT = join(import.meta.dirname, '..');
const PUB = join(ROOT, 'public');

describe('Refrigerator (I489 / #1329)', () => {
  it('ships all built art files matching tools/refrigerator-styles/built.json', () => {
    const built = JSON.parse(readFileSync(join(ROOT, 'tools/refrigerator-styles/built.json'), 'utf8'));
    assert.equal(Object.keys(built.files).length, 12);
    for (const rel of Object.keys(built.files)) {
      assert.ok(existsSync(join(PUB, rel)), `missing ${rel}`);
    }
    const base = built.pieces.base;
    assert.equal(REFRIGERATOR_ART.w, base.w);
    assert.equal(REFRIGERATOR_ART.h, base.h);
    assert.equal(REFRIGERATOR_ART.top, base.top);
    assert.equal(REFRIGERATOR_ART.foot, base.foot);
    for (const s of REFRIGERATOR_STYLES) {
      const m = built.pieces[s.id];
      assert.ok(m, `missing built meta for ${s.id}`);
      assert.equal(s.w, m.w);
      assert.equal(s.h, m.h);
      assert.equal(s.top, m.top);
      assert.equal(s.foot, m.foot);
    }
    assert.ok(HIRES_ICONS.has(REFRIGERATOR_CLASS));
  });

  it('registers as a 64-slot (4 x 16) food-only storage cabinet', () => {
    assert.ok(isCabinetClass(REFRIGERATOR_CLASS));
    assert.ok(isStorageClass(REFRIGERATOR_CLASS));
    assert.ok(isFoodOnlyCabinet(REFRIGERATOR_CLASS));
    assert.equal(isFoodOnlyCabinet('bag_furniture_cabinet'), false);
    const def = cabinetDef(REFRIGERATOR_CLASS);
    assert.deepEqual(def, { cols: 4, rows: 16, rowsDisplay: 4, foodOnly: true, capacity: 64 });
    assert.equal(CABINETS[REFRIGERATOR_CLASS], REFRIGERATOR_SLOTS);
    assert.ok(takesNoSlot(REFRIGERATOR_CLASS));
    assert.equal(OWN_ONE_CLICK[REFRIGERATOR_CLASS]?.verb, 'cabinet_open');
  });

  it('accepts food, drinks, dairy, meat, produce, spices, herbs and refuses non-foods', () => {
    const accepted = [
      'milk_butterfly', 'butterfly_butter', 'cheese', 'cheese_stinky', 'cheese_very_stinky',
      'meat', 'bacon', 'egg_plain', 'apple', 'cherry', 'broccoli', 'carrot', 'pumpkin',
      'grain', 'grain_bushel',
      'sammich', 'fried_egg', 'waffles', 'harvest_stuffing',
      'beer', 'coffee', 'cup_of_water', 'wine_of_the_dead', 'bubbly',
      'black_pepper', 'garlic', 'all_spice', 'gandlevery', 'fortune_cookie', 'birch_candy', 'ice',
    ];
    for (const cls of accepted) {
      assert.ok(isFridgeFood(cls), `expected ${cls} to be fridge food`);
      assert.equal(cabinetRefusal(cls, {}, REFRIGERATOR_CLASS), null, `expected ${cls} accepted in refrigerator`);
    }

    const refused = [
      'plank', 'plain_bubble', 'blue_bubble', 'hard_bubble', 'tiny_bubble',
      'board', 'metal_post', 'metal_rod', 'hatchet', 'construction_tool',
      'bag_bigger', 'bag_spicerack', 'chicken_egg', 'piggy_egg', 'butterfly_egg',
      'potion_xp', 'musicblock_b_brown_01', 'emblem_pot', 'seed_broccoli',
    ];
    for (const cls of refused) {
      assert.equal(isFridgeFood(cls), false, `expected ${cls} NOT to be fridge food`);
      const res = cabinetRefusal(cls, {}, REFRIGERATOR_CLASS);
      assert.ok(res, `expected ${cls} refused by refrigerator`);
      assert.equal(res.reason, 'food_only');
      assert.equal(res.msg, STORAGE_TEXT.foodOnly);
    }

    // Standard cabinet still accepts non-foods like planks and boards.
    assert.equal(cabinetRefusal('plank', {}, 'bag_furniture_cabinet'), null);
    assert.equal(cabinetRefusal('board', {}, 'bag_furniture_cabinet'), null);
    // Fridge itself cannot go into any cabinet (noSlot).
    assert.equal(cabinetRefusal(REFRIGERATOR_CLASS, { noSlot: true }, REFRIGERATOR_CLASS)?.reason, 'cant');
  });

  it('locks pickup while non-empty with refrigerator wording', () => {
    const slots = normalizeContents(REFRIGERATOR_CLASS, []);
    assert.equal(slots.length, 64);
    const row = { id: 1, classTsid: REFRIGERATOR_CLASS, contents: slots };
    assert.equal(storagePickupLock(row), '');
    cabinetPut(row.contents, 'milk_butterfly', 5);
    assert.equal(storagePickupLock(row), STORAGE_TEXT.emptyFridge);
  });

  it('places in a house, supports flat top surface across all 5 styles, and upgrades via 9401-9404', () => {
    assert.equal(furnitureDef(REFRIGERATOR_CLASS), REFRIGERATOR_DECOR);
    assert.ok(hasUpgrades(REFRIGERATOR_CLASS));
    const entry = FURNITURE_UPGRADES[REFRIGERATOR_CLASS];
    assert.equal(entry.canRevert, true);
    assert.deepEqual(Object.keys(entry.upgrades).sort(), ['9401', '9402', '9403', '9404']);
    assert.equal(REFRIGERATOR_UPGRADES[REFRIGERATOR_CLASS].upgrades['9401'].credits, 0);

    // Eligible for Bonus Furniture Upgrade on 15 and 25 credit styles (not free 9401 or 40-credit 9404)
    const bonusHits = new Set();
    for (const pick of [0.1, 0.9]) {
      let step = 0;
      const hit = rollBonusUpgrade({
        recipe: REFRIGERATOR_RECIPE,
        owned: [BONUS_CARDS[2]],
        rand: () => (step++ === 0 ? 0.01 : pick),
      });
      if (hit) bonusHits.add(hit.id);
    }
    assert.deepEqual([...bonusHits].sort(), ['9402', '9403']);

    const st = createHomeDecorState();
    st.storage = { ...(st.storage || {}), [REFRIGERATOR_CLASS]: 1 };
    const placeable = listPlaceable(st, {});
    assert.ok(placeable.some((p) => p.classTsid === REFRIGERATOR_CLASS));

    const placed = placeFurniture(st, {}, REFRIGERATOR_CLASS, { x: 400 });
    assert.ok(placed.ok, placed.reason);
    const row = placed.item;
    assert.equal(pieceLabel(row, REFRIGERATOR_ITEM.label), 'Refrigerator');
    assert.ok(surfaceHeight(REFRIGERATOR_CLASS, '') > 170, 'base fridge has flat top surface');

    for (const s of REFRIGERATOR_STYLES) {
      if (s.credits > 0) {
        const broke = applyUpgrade(row, s.id, { currants: 0 });
        assert.equal(broke.ok, false, `paid style ${s.id} requires currants`);
      }
      const up = applyUpgrade(row, s.id, { currants: 100000 });
      assert.ok(up.ok, `upgrade ${s.id} failed`);
      assert.equal(pieceLabel(row, REFRIGERATOR_ITEM.label), s.name);
      assert.equal(upgradeArt(REFRIGERATOR_CLASS, s.id)?.path, `assets/sprites/furniture/upgrades/bag_furniture_refrigerator/${s.id}@3x.webp`);
      assert.ok(surfaceHeight(REFRIGERATOR_CLASS, s.id) > 170, `style ${s.id} has flat top surface`);
    }
  });

  it('exists in built recipes, making-items, trade-items, and mirrors food flag to site pack-slots', () => {
    const recipes = JSON.parse(readFileSync(join(PUB, 'assets/content/recipes.json'), 'utf8'));
    const rec = (recipes.recipes || recipes)[REFRIGERATOR_CLASS];
    assert.ok(rec, 'recipe missing from recipes.json');
    assert.equal(rec.id, REFRIGERATOR_RECIPE.id);
    assert.equal(rec.tool, 'construction_tool');
    assert.ok(rec.inputs.some((i) => i.classTsid === 'ice' && i.qty === 10));

    const makingItems = JSON.parse(readFileSync(join(PUB, 'assets/content/making-items.json'), 'utf8'));
    assert.equal((makingItems.items || makingItems)[REFRIGERATOR_CLASS]?.baseCost, REFRIGERATOR_ITEM.baseCost);

    const trade = JSON.parse(readFileSync(join(PUB, 'assets/content/trade-items.json'), 'utf8'));
    assert.equal(trade.items[REFRIGERATOR_CLASS]?.name, 'Refrigerator');

    const sitePackPath = join(ROOT, '..', 'groddle-afternoon-site', 'data', 'pack-slots.json');
    if (existsSync(sitePackPath)) {
      const sitePack = JSON.parse(readFileSync(sitePackPath, 'utf8'));
      const fridgeRow = sitePack.classes[REFRIGERATOR_CLASS];
      assert.ok(fridgeRow, 'refrigerator missing from site pack-slots.json');
      assert.ok(fridgeRow[1].includes('x'), 'refrigerator must carry x (no-slot) flag');
      assert.equal(fridgeRow[1].includes('f'), false, 'refrigerator must not carry f flag');
      assert.ok(sitePack.classes.milk_butterfly[1].includes('f'));
      assert.ok(sitePack.classes.cheese[1].includes('f'));
      assert.ok(sitePack.classes.meat[1].includes('f'));
      assert.equal(sitePack.classes.plank[1].includes('f'), false);
      assert.equal(sitePack.classes.board[1].includes('f'), false);
      assert.ok(FRIDGE_FOOD_CLASSES.size > 200);
    }
  });

  it('offers Keep It Fresh on EZ Cooking II and awards a placeable Refrigerator on completion', async () => {
    const {
      REFRIGERATOR_QUEST_ID,
      REFRIGERATOR_QUEST,
    } = await import('../public/js/refrigerator.js?v=80989f10');
    const { loadContentCatalogsFromDir, resetContentCatalogs, getQuestCatalog } = await import('../public/js/content-catalogs.js?v=a2436346');
    const { createQuestState } = await import('../public/js/quests.js?v=cf81edba');
    const {
      acceptOffer,
      pendingQuestOffers,
      routeQuestEvent,
      syncItemRequirements,
      turnInQuest,
    } = await import('../public/js/quest-offers.js?v=cb46749e');

    resetContentCatalogs();
    await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
    const cat = getQuestCatalog();
    const def = cat[REFRIGERATOR_QUEST_ID];
    assert.ok(def, 'ezcooking_refrigerator merged into quest catalog');
    assert.equal(def.title, 'Keep It Fresh');
    assert.equal(def.ours, true);
    assert.doesNotMatch(`${def.title} ${def.desc} ${def.offer} ${def.completion}`, /[—–]/, 'no em/en-dashes in quest copy');

    // Not offered before EZ Cooking II
    const qs = createQuestState();
    const before = pendingQuestOffers(qs, null, { skills: ['ezcooking_1'] }, cat);
    assert.ok(!before.some((o) => o.classTsid === REFRIGERATOR_QUEST_ID));

    // Offered once EZ Cooking II is learned (covers new learners and veterans alike), and prioritized first (#1407)
    assert.equal(def.offerFirst, true);
    const after = pendingQuestOffers(qs, null, { skills: ['ezcooking_1', 'ezcooking_2', 'mining_1', 'gardening_1'] }, cat);
    assert.ok(after.some((o) => o.classTsid === REFRIGERATOR_QUEST_ID));
    assert.equal(after[0]?.classTsid, REFRIGERATOR_QUEST_ID, 'Keep It Fresh is prioritized ahead of queued skill quests');

    // Accept, gather 5 Ice, make Simple Slaw and Fruit Salad
    const inv = { ice: 7 };
    const pc = { xp: 0, currants: 0, energy: 0, mood: 0, giantFavor: {} };
    assert.equal(acceptOffer(qs, REFRIGERATOR_QUEST_ID, { inv, skills: ['ezcooking_2'] }, cat).ok, true);
    syncItemRequirements(qs, inv, cat);
    routeQuestEvent(qs, 'making_recipe:simple_slaw', 1, { catalog: cat });
    routeQuestEvent(qs, 'making_recipe:fruit_salad', 1, { catalog: cat });

    const done = turnInQuest(qs, REFRIGERATOR_QUEST_ID, pc, { inv, catalog: cat });
    assert.equal(done.ok, true);
    assert.equal(inv.ice, 2, '5 Ice consumed on turn-in');
    assert.equal(inv[REFRIGERATOR_CLASS], 1, '1 Refrigerator granted into inventory');
    assert.equal(pc.xp, REFRIGERATOR_QUEST.rewards.xp);
    assert.equal(pc.currants, REFRIGERATOR_QUEST.rewards.currants);
    assert.equal(pc.giantFavor.pot, 20);

    // Awarded Refrigerator is immediately placeable from Decorate without touching storage first
    const st = createHomeDecorState();
    const placed = placeFurniture(st, inv, REFRIGERATOR_CLASS, { x: 400 });
    assert.equal(placed.ok, true);
    assert.equal(placed.from, 'pack');
    assert.equal(inv[REFRIGERATOR_CLASS], 0);
  });

  it('lists Keep It Fresh in the Encyclopedia quests index, quest page, EZ Cooking II, and Refrigerator item page (#1407)', () => {
    const questsIndex = readFileSync(join(PUB, 'encyclopedia/quests/index.html'), 'utf8');
    const questPage = readFileSync(join(PUB, 'encyclopedia/quests/ezcooking_refrigerator/index.html'), 'utf8');
    const skillPage = readFileSync(join(PUB, 'encyclopedia/skills/ezcooking_2/index.html'), 'utf8');
    const itemPage = readFileSync(join(PUB, 'encyclopedia/items/bag_furniture_refrigerator/index.html'), 'utf8');
    assert.ok(questsIndex.includes('encyclopedia/quests/ezcooking_refrigerator/'), 'quests index lists Keep It Fresh');
    assert.ok(questPage.includes('<h1>Keep It Fresh</h1>'), 'quest page has title');
    assert.ok(questPage.includes('encyclopedia/items/bag_furniture_refrigerator/'), 'quest page links Refrigerator reward');
    assert.ok(skillPage.includes('encyclopedia/quests/ezcooking_refrigerator/'), 'EZ Cooking II skill page lists Keep It Fresh');
    assert.ok(itemPage.includes('encyclopedia/quests/ezcooking_refrigerator/'), 'Refrigerator item page links Keep It Fresh');
  });

  it('L1: includes ezcooking_refrigerator (100 currants + 1 Refrigerator) in economyCredits', async () => {
    const { economyCredits } = await import('../tools/build-economy.mjs');
    const { tradeTable } = await import('../tools/build-realtime-trade.mjs');
    const credits = economyCredits(new Set(Object.keys(tradeTable().items)));
    assert.deepEqual(credits.quests.ezcooking_refrigerator, {
      c: 100,
      i: { [REFRIGERATOR_CLASS]: 1 },
    });
  });
});
