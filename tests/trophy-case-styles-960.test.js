/**
 * #960 (Austin 2026-12-04, the Trophy Case Styles mockup): Change Style for a trophy case, a made Trophy
 * Case (Construction Tool), at most four cases a home, the made case trades, the style shows online.
 * Run: node --test tests/trophy-case-styles-960.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageSize } from '../tools/image-size.mjs';
import { SITE_DIR, serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import {
  CASE_CAP_TEXT,
  MADE_CASE,
  MAX_CASES_PER_HOME,
  TROPHY_CASE_CLASSES,
  TROPHY_CASE_RECIPE,
  TROPHY_CASE_STYLES,
  caseCapRefusal,
  caseLookOf,
} from '../public/js/trophy-case-styles.js?v=e411193a';
import { applyUpgrade, listUpgrades, saveButtonText, upgradeVerb } from '../public/js/furniture-upgrades.js?v=d903fb06';
import { OLD_STORAGE_DECOR, OLD_TROPHY_CASES, caseSlots, caseTrophySpot, isTrophyCaseClass, casePut } from '../public/js/old-house-storage.js?v=6b1142ab';
import { furnitureSize, normalizeHomeDecorState, pickUpFurniture, placeFurniture } from '../public/js/home-decor.js?v=4291f3fa';
import { HIRES_SPRITES } from '../public/js/sprite-hires.js?v=96f7e608';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const OLD = Object.keys(OLD_TROPHY_CASES);
const PRICES = {
  bag_trophycase_crap: 0,
  bag_trophycase_ok: 0,
  bag_trophycase_nice: 10000,
  bag_trophycase_bottletree: 15000,
  bag_trophycase_heights: 15000,
  bag_trophycase_treehouse: 15000,
  bag_trophycase_fancy: 25000,
  bag_trophycase_alakol: 25000,
};
const NAMES = {
  bag_trophycase_crap: 'Crap Trophy Case',
  bag_trophycase_ok: 'Ok Trophy Case',
  bag_trophycase_nice: 'Nice Trophy Case',
  bag_trophycase_fancy: 'Fancy Trophy Case',
  bag_trophycase_alakol: 'Elegant Trophy Case',
  bag_trophycase_bottletree: 'Bottletree Trophy Case',
  bag_trophycase_heights: 'Stone Trophy Case',
  bag_trophycase_treehouse: 'Treehouse Trophy Case',
};
const TROPHIES = ['trophy_fruit', 'trophy_gem', null, 'trophy_spice', 'trophy_gas'];
const label = (cls) => OLD_STORAGE_DECOR[cls].label;

describe('#960 Change Style for a trophy case', () => {
  it('the eight Glitch cases are the styles, by their GSJS names, priced as the Shelf styles', () => {
    assert.equal(OLD.length, 8);
    assert.deepEqual(new Set(TROPHY_CASE_STYLES.map((s) => s.cls)), new Set(OLD));
    for (const cls of OLD) assert.equal(OLD_TROPHY_CASES[cls].label, NAMES[cls], cls);
    for (const cls of TROPHY_CASE_CLASSES) {
      const rows = listUpgrades({ classTsid: cls }, label(cls));
      // The case's own look first and free, then the other seven, cheapest first.
      assert.equal(rows.length, 8, cls);
      assert.equal(rows[0].id, '0');
      assert.equal(rows[0].current, true);
      assert.equal(rows[0].currants, 0);
      for (const r of rows.slice(1)) {
        const style = TROPHY_CASE_STYLES.find((s) => s.id === r.id);
        assert.ok(style, `${cls} ${r.id}`);
        assert.equal(r.label, NAMES[style.cls]);
        assert.equal(r.currants, PRICES[style.cls], `${cls} -> ${style.cls}`);
      }
      const prices = rows.slice(1).map((r) => r.currants);
      assert.deepEqual(prices, [...prices].sort((a, b) => a - b), cls);
      assert.ok(upgradeVerb({ classTsid: cls }), `${cls} offers Upgrade`);
    }
  });

  it('a case\'s own look is free: the Treehouse case keeps its Treehouse look without paying', () => {
    const rows = listUpgrades({ classTsid: 'bag_trophycase_treehouse' }, label('bag_trophycase_treehouse'));
    assert.equal(rows[0].label, 'Treehouse Trophy Case');
    assert.equal(rows.filter((r) => r.label === 'Treehouse Trophy Case').length, 1);
  });

  it('a paid style costs its currants once, keeps the trophies, and switching back is free', () => {
    const piece = { classTsid: 'bag_trophycase_ok', trophies: [...TROPHIES] };
    const fancy = TROPHY_CASE_STYLES.find((s) => s.cls === 'bag_trophycase_fancy').id;
    const option = listUpgrades(piece, 'Ok Trophy Case').find((r) => r.id === fancy);
    assert.equal(saveButtonText(piece, option, { currants: 24999 }).disabled, true);
    const short = applyUpgrade(piece, fancy, { baseLabel: 'Ok Trophy Case', currants: 24999 });
    assert.equal(short.ok, false);
    assert.equal(short.msg, "You don't have enough currants.");
    const paid = applyUpgrade(piece, fancy, { baseLabel: 'Ok Trophy Case', currants: 30000, now: 1000 });
    assert.equal(paid.ok, true);
    assert.equal(paid.cost, 25000);
    assert.equal(paid.name, 'Fancy Trophy Case');
    assert.deepEqual(piece.trophies, TROPHIES);
    assert.equal(caseLookOf(piece.classTsid, piece.upgradeId), 'bag_trophycase_fancy');
    const back = applyUpgrade(piece, '0', { baseLabel: 'Ok Trophy Case', currants: 0, now: 2000 });
    assert.equal(back.ok, true);
    assert.equal(back.cost, 0);
    const again = applyUpgrade(piece, fancy, { baseLabel: 'Ok Trophy Case', currants: 0, now: 3000 });
    assert.equal(again.ok, true, 'a style bought once is owned');
    assert.equal(again.cost, 0);
    assert.deepEqual(piece.trophies, TROPHIES);
  });

  it('the style and the trophies survive a save round trip and a pick up / set down', () => {
    const nice = TROPHY_CASE_STYLES.find((s) => s.cls === 'bag_trophycase_nice').id;
    const saved = JSON.parse(JSON.stringify({ placed: [{ id: 1, classTsid: 'bag_trophycase_crap', x: 400, y: 300, slot: 'wall', upgradeId: nice, upgradeHistory: [{ from: '0', to: nice, when: 5 }], trophies: TROPHIES }] }));
    const state = normalizeHomeDecorState(saved);
    const row = state.placed.find((r) => r.classTsid === 'bag_trophycase_crap');
    assert.equal(row.upgradeId, nice);
    assert.deepEqual(row.trophies, TROPHIES);
    // A case with trophies on show is emptied before it is picked up (bag_trophycase canPickup); empty, it keeps its style.
    assert.equal(pickUpFurniture(state, row.id).ok, false);
    delete row.trophies;
    assert.equal(pickUpFurniture(state, row.id).ok, true);
    assert.equal(state.styles.bag_trophycase_crap[0].upgradeId, nice);
    const put = placeFurniture(state, {}, 'bag_trophycase_crap', { x: 500 }, { style: 0 });
    assert.equal(put.ok, true);
    assert.equal(put.item.upgradeId, nice);
  });

  it('each style draws its own case, and the 5 trophies stand on it (placeTrophies)', () => {
    for (const s of TROPHY_CASE_STYLES) {
      const art = OLD_TROPHY_CASES[s.cls].art;
      for (const cls of TROPHY_CASE_CLASSES) {
        if (caseLookOf(cls) === s.cls) continue;
        assert.deepEqual(furnitureSize(cls, s.id), { w: art.w, h: art.h }, `${cls} as ${s.cls}`);
      }
      assert.equal(caseSlots(s.cls), 5);
      // LocationItemstackView.as placeTrophies: slot i at i x 50 - width/2 + 41, each 50 px icon inside the case.
      for (let i = 0; i < 5; i += 1) {
        const { dx, footBelowTop } = caseTrophySpot(art.w, i);
        assert.equal(dx, Math.round(i * 50 - art.w / 2 + 41));
        assert.ok(dx - 25 >= -art.w / 2 - 1 && dx + 25 <= art.w / 2 + 1, `${s.cls} slot ${i} inside the case`);
        assert.equal(footBelowTop, 7);
      }
    }
  });

  it('every style has its art at 1x and a sharp 3x twin (exactly 3x), listed for dense screens', () => {
    for (const cls of OLD) {
      const one = pub(OLD_TROPHY_CASES[cls].art.path);
      const three = one.replace(/\.webp$/, '@3x.webp');
      assert.ok(existsSync(one) && existsSync(three), cls);
      const a = imageSize(readFileSync(one));
      const b = imageSize(readFileSync(three));
      assert.deepEqual({ w: a.w, h: a.h }, { w: OLD_TROPHY_CASES[cls].art.w, h: OLD_TROPHY_CASES[cls].art.h }, cls);
      assert.deepEqual({ w: b.w, h: b.h }, { w: a.w * 3, h: a.h * 3 }, cls);
      assert.equal(HIRES_SPRITES.get(OLD_TROPHY_CASES[cls].art.path), OLD_TROPHY_CASES[cls].art.path.replace(/\.webp$/, '@3x.webp'), cls);
    }
    const results = json(join(root, 'tools/vector-sprites/results.json'));
    for (const cls of OLD) assert.equal(results[`assets/sprites/furniture/${cls}.webp`]?.status, 'ok', `${cls} rendered from its SWF`);
  });

  it('a case\'s own menu offers its style (home-storage-feature verbsFor)', () => {
    const src = readFileSync(pub('js/features/home-storage-feature.js'), 'utf8');
    assert.match(src, /isTrophyCaseClass\(row\.classTsid\)\) return \[\{ id: 'case_open'[^\n]*\.\.\.extra\]/);
  });
});

describe('#960 the made Trophy Case', () => {
  it('is a Construction Tool recipe between the Shelf (265) and the Wall Cabinet (264)', () => {
    const recipes = json(pub('assets/content/recipes.json'));
    const r = recipes[MADE_CASE];
    assert.ok(r, 'in recipes.json');
    assert.deepEqual(JSON.parse(JSON.stringify(TROPHY_CASE_RECIPE)), r);
    assert.equal(r.tool, 'construction_tool');
    assert.deepEqual(r.skills, ['engineering_1', 'furnituremaking_2']);
    assert.deepEqual(r.inputs, [{ classTsid: 'metal_post', qty: 1 }, { classTsid: 'metal_rod', qty: 2 }, { classTsid: 'board', qty: 8 }, { classTsid: 'snail', qty: 12 }]);
    assert.equal(r.energyCost, 165);
    assert.equal(r.xpReward, 37);
    const shelf = Object.values(recipes).find((x) => x.id === '265');
    const cab = Object.values(recipes).find((x) => x.id === '264');
    for (const k of ['tool', 'waitMs', 'toolWear', 'skill']) assert.deepEqual(r[k], shelf[k], k);
    assert.deepEqual(r.skills, cab.skills);
    assert.ok(r.energyCost > shelf.energyCost && r.energyCost < cab.energyCost);
    assert.ok(r.xpReward > shelf.xpReward && r.xpReward < cab.xpReward);
    assert.equal(r.taskLimit, cab.taskLimit, 'up to 10, as the Shelf and Wall Cabinet');
    assert.equal(r.taskLimit, 10);
    const meta = json(pub('assets/content/making-items.json')).items[MADE_CASE];
    assert.equal(meta.label, 'Trophy Case');
    assert.equal(meta.baseCost, 1350);
    assert.ok(existsSync(pub(`assets/sprites/icons/${MADE_CASE}.webp`)) && existsSync(pub(`assets/sprites/icons/${MADE_CASE}@3x.webp`)));
  });

  it('is a trophy case of 5, placed on the wall, looking like the Ok case until restyled', () => {
    assert.equal(isTrophyCaseClass(MADE_CASE), true);
    assert.equal(caseSlots(MADE_CASE), 5);
    assert.equal(OLD_STORAGE_DECOR[MADE_CASE].slot, 'wall');
    assert.deepEqual(OLD_STORAGE_DECOR[MADE_CASE].art, OLD_TROPHY_CASES.bag_trophycase_ok.art);
    const state = normalizeHomeDecorState({ storage: { [MADE_CASE]: 1, trophy_fruit: 1 } });
    const put = placeFurniture(state, {}, MADE_CASE, { x: 600 });
    assert.equal(put.ok, true);
    assert.equal(casePut(state, put.item, 'trophy_fruit').ok, true);
    assert.equal(put.item.trophies[0], 'trophy_fruit');
  });

  it('trophies move between cases through the Private Trophy Storage', async () => {
    const { caseTake } = await import('../public/js/old-house-storage.js?v=6b1142ab');
    const state = normalizeHomeDecorState({ storage: { [MADE_CASE]: 1, bag_trophycase_ok: 1, trophy_gem: 1 } });
    const a = placeFurniture(state, {}, 'bag_trophycase_ok', { x: 400 }).item;
    const b = placeFurniture(state, {}, MADE_CASE, { x: 900 }).item;
    assert.equal(casePut(state, a, 'trophy_gem').ok, true);
    assert.equal(caseTake(state, a, 0).ok, true);
    assert.equal(casePut(state, b, 'trophy_gem', 3).ok, true);
    assert.equal(a.trophies, undefined);
    assert.deepEqual(b.trophies, [null, null, null, 'trophy_gem', null]);
  });

  it('at most four cases stand in one home, across its rooms; a fifth is refused with a plain line', () => {
    const room = (n, cls = MADE_CASE) => ({ placed: Array.from({ length: n }, (_, i) => ({ id: i + 1, classTsid: cls })) });
    assert.equal(MAX_CASES_PER_HOME, 4);
    assert.equal(caseCapRefusal([room(3)], MADE_CASE), '');
    assert.equal(caseCapRefusal([room(2), room(1, 'bag_trophycase_ok')], 'bag_trophycase_crap'), '');
    assert.equal(caseCapRefusal([room(2), room(2, 'bag_trophycase_ok')], MADE_CASE), CASE_CAP_TEXT);
    assert.equal(CASE_CAP_TEXT, 'Your home already has four trophy cases.');
    assert.equal(caseCapRefusal([room(4)], MADE_CASE, { moving: true }), '', 'moving a case in is no new one');
    assert.equal(caseCapRefusal([room(4)], 'furniture_shelf'), '');
    assert.doesNotMatch(CASE_CAP_TEXT, /—/);
    const homes = readFileSync(pub('js/features/homes-feature.js'), 'utf8');
    assert.match(homes, /const capMsg = caseCapRefusal\(homeRooms\(\), placing\.classTsid, \{ moving: Boolean\(placing\.moveId\) \}\);/);
    assert.match(homes, /function homeRooms\(\) \{\n {2}return \[houseDecor, \.\.\.\(floors\.upper \|\| \[\]\), \.\.\.towerDecor, \.\.\.\(aptDecor \? \[aptDecor\] : \[\]\), \.\.\.\(treeDecor \? \[treeDecor\] : \[\]\), \.\.\.otherRoomDecors\(\), \.\.\.modelDecors\(\), \.\.\.lotDecors\(\)\];/);
  });

  it('a house file sets down four cases at most, across its floors (debug import)', async () => {
    const { buildHouse, validateHouseFile } = await import('../public/js/house-file.js?v=9a8a22f1');
    const raw = { format: 'groddle-house', version: 1, segments: 20, floors: [
      { pieces: [300, 700, 1100].map((x) => ({ class: MADE_CASE, x, y: 300 })) },
      { pieces: [400, 900].map((x) => ({ class: 'bag_trophycase_crap', x, y: 300 })) },
    ] };
    const checked = validateHouseFile(raw, { isItem: () => true });
    assert.equal(checked.ok, true);
    const built = buildHouse(checked.house);
    assert.deepEqual(built.decors.map((d) => d.placed.filter((r) => isTrophyCaseClass(r.classTsid)).length), [3, 1]);
    assert.ok(built.problems.some((p) => p.level === 'error' && p.msg.endsWith(CASE_CAP_TEXT)));
  });

  it('the made case trades and sells at auction; the claim\'s case stays out of trades', () => {
    const trade = json(pub('assets/content/trade-items.json'));
    assert.deepEqual(trade.items[MADE_CASE], { max: 1, name: 'Trophy Case', plural: 'Trophy Cases' });
    for (const cls of OLD) assert.equal(trade.items[cls], undefined, cls);
  });

  it('the realtime server carries the same trade row', { skip: skipWithoutServer }, () => {
    assert.deepEqual(json(serverPath('data', 'trade.json')).items[MADE_CASE], { max: 1, name: 'Trophy Case', plural: 'Trophy Cases' });
  });

  it('the site\'s ledger values it and the Auction House lists it under Furniture', { skip: skipWithoutSite }, () => {
    const economy = json(sitePath('data', 'economy.json'));
    assert.equal(economy.items[MADE_CASE].v, Math.round(1350 * 0.9));
    assert.equal(economy.items[MADE_CASE].g, undefined, 'not credit-gated: a recipe makes it');
    assert.ok(economy.transforms.some((t) => t.s === `recipe:${MADE_CASE}`), 'the recipe explains it');
    assert.equal(json(sitePath('data', 'auctions.json')).items[MADE_CASE], 'furniture');
  });

  it('a visitor gets the case with its style and trophies (Neighbours::homesSlice)', { skip: skipWithoutSite || (!HAS_PHP && 'needs the php CLI') }, () => {
    const fancy = TROPHY_CASE_STYLES.find((s) => s.cls === 'bag_trophycase_fancy').id;
    const state = { systems: { features: { homes: { decor: { placed: [{ id: 3, classTsid: MADE_CASE, x: 500, y: 300, upgradeId: fancy, trophies: TROPHIES }] } } } } };
    const code = `foreach (["WordFilter", "Neighbours"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))})));`;
    const out = JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    const row = out.decor.placed[0];
    assert.equal(row.classTsid, MADE_CASE);
    assert.equal(row.upgradeId, fancy);
    assert.deepEqual(row.trophies, TROPHIES);
  });
});
