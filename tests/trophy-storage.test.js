/**
 * #876 (iPhone 402x812, own apartment) and #854 follow-up (desktop 1372x801, own apartment): the Ok
 * Trophy Case's "open" window listed only some trophies, and an earned trophy would not go on the case.
 *
 * Cause: an earned trophy went into the pack count with no slot (collection-trophies-feature.js,
 * street-jobs-feature.js grantItems, seasons-feature.js tickEggs, pot-luck-feast-feature.js
 * completeQuest), while the case reads furniture storage only (old-house-storage.js privateTrophies,
 * casePut refuses what is not stored) and only trophies placed and picked up again reached storage
 * (home-decor.js pickUpFurniture). The Furniture tab counted both (listPlaceable).
 *
 * Glitch: every trophy went to the one Private Trophy Storage (items/bag.js 98-104 ->
 * players/inc_trophies.js trophies_add_hidden 52-65), the bag the case opened
 * (bag_trophycase_ok.js 48-58), and old trophies were moved there once
 * (players/inc_furniture.js furniture_migrate_trophies 176-198). Austin 2026-12-01: "Move them all to
 * storage once, like Glitch". The case is no Decorate drop target (bag_trophycase_ok.js 37), as here.
 *
 * Reproductions: research/checks/2026-12-01-19-50/repros/876 and /854, played through the load and
 * the grant (both fail on 921afb19e2e).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createHomeDecorState, furnitureSize, listPlaceable, snapPlacement } from '../public/js/home-decor.js?v=e73f7744';
import { casePut, caseTake, grantFurnishings, privateTrophies } from '../public/js/old-house-storage.js?v=fe907b09';
import { apartmentDecorSeed } from '../public/js/apartment.js?v=019d77af';
import { homesFeature } from '../public/js/features/homes-feature.js?v=3c37aec2';
import { collectionTrophiesFeature as collection } from '../public/js/features/collection-trophies-feature.js?v=6a9777de';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { applyAchievementProgress, createAchievementState } from '../public/js/achievements.js?v=275665d7';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const skipPhp = skipWithoutSite || (!HAS_PHP && 'no php');
const CASE = 'bag_trophycase_ok';
const clean = () => homesFeature.restore({}, { param: () => null, setData() {}, inv: {} });

/** An engine whose home answers come from the real homes feature. */
function engineWith(inv = {}) {
  const achieve = createAchievementState();
  const data = {};
  return {
    data,
    started: true,
    inv,
    pc: { imaginationUpgrades: [] },
    unlockedAchievements: [],
    achievement: (c, n = 1) => applyAchievementProgress(achieve, c, n, {}),
    resetAchievementCounter() {},
    pushActivity() {},
    save() {},
    refreshPack() {},
    setData: (k, v) => { data[k] = v; },
    param: () => null,
    query: (hook, ...args) => (typeof homesFeature[hook] === 'function' ? homesFeature[hook](...args) ?? null : null),
  };
}

/** A save with a case on the apartment wall, two trophies placed and picked up (storage), three earned (pack). */
function savedPlayer() {
  const house = createHomeDecorState({});
  house.storage.trophy_music_d_green = 1;
  house.storage.trophy_street_creator_dirt = 1;
  const apt = createHomeDecorState(apartmentDecorSeed());
  const row = { id: 900, classTsid: CASE, x: 600, y: 300, slot: 'wall' };
  apt.placed.push(row);
  const { storage, styles, ...aptRest } = apt;
  const inv = { trophy_music_d_blue: 1, trophy_gem: 1, trophy_fruit: 1, apple: 3, trophy_street_creator_rock_piece2: 1 };
  return { slice: JSON.parse(JSON.stringify({ decor: house, apartment: aptRest })), inv };
}

const restoredCase = () => homesFeature.save().apartment.placed.find((r) => r.classTsid === CASE);

describe('#876: the Private Trophy Storage lists every trophy the player owns', () => {
  after(clean);

  it('on load, trophies in the pack count move to furniture storage: the case and the Furniture tab agree', () => {
    const { slice, inv } = savedPlayer();
    const engine = engineWith(inv);
    homesFeature.restore(slice, engine);
    const house = homesFeature.save().decor;
    const tray = listPlaceable(house, engine.inv).filter((r) => r.classTsid.startsWith('trophy_')).map((r) => r.classTsid).sort();
    const cased = privateTrophies(house).map((t) => t.classTsid).sort();
    assert.equal(tray.length, 5, 'the tray offers all five');
    assert.deepEqual(cased, tray, 'the case lists the same five');
    assert.equal(engine.data.trophiesMoved, 3);
  });

  it('a trophy never placed goes on show from the case, and comes down into storage', () => {
    const { slice, inv } = savedPlayer();
    homesFeature.restore(slice, engineWith(inv));
    const house = homesFeature.save().decor;
    const row = restoredCase();
    const res = casePut(house, row, 'trophy_music_d_blue');
    assert.equal(res.ok, true, `casePut refused: ${res.reason}`);
    assert.equal(house.storage.trophy_music_d_blue || 0, 0);
    caseTake(house, row, res.slot);
    assert.equal((inv.trophy_music_d_blue || 0) + (house.storage.trophy_music_d_blue || 0), 1, 'one, never two');
  });

  it('the move is once and exact: counts kept, nothing else moved, a second load moves nothing', () => {
    const { slice, inv } = savedPlayer();
    inv.trophy_gem = 2; // a save from before the guards could hold two
    const engine = engineWith(inv);
    homesFeature.restore(slice, engine);
    const house = homesFeature.save().decor;
    assert.equal(house.storage.trophy_gem, 2);
    assert.equal(house.storage.trophy_music_d_green, 1);
    assert.equal(inv.trophy_gem, 0);
    assert.equal(inv.apple, 3, 'not a trophy');
    assert.equal(inv.trophy_street_creator_rock_piece2, 1, 'a piece is a pack item');
    const again = JSON.parse(JSON.stringify(homesFeature.save()));
    const engine2 = engineWith(inv);
    homesFeature.restore(again, engine2);
    assert.equal(engine2.data.trophiesMoved, 0);
    assert.equal(homesFeature.save().decor.storage.trophy_gem, 2);
  });
});

describe('#854: an earned trophy goes to storage, so the apartment case takes it', () => {
  before(async () => {
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  });
  after(() => {
    collection.restore({ given: [] });
    clean();
  });

  it('a collection trophy given in play lands in the Private Trophy Storage, not the pack', () => {
    const house = createHomeDecorState({});
    const apt = createHomeDecorState(apartmentDecorSeed());
    apt.storage = house.storage;
    grantFurnishings(apt, 'MM'); // the Ok Trophy Case and a cabinet, the first claim's
    house.storage[CASE] -= 1;
    const { storage, styles, ...aptRest } = apt;
    aptRest.placed.push({ id: 77, classTsid: CASE, x: 520, y: 290, slot: 'wall', z: 2 });
    const engine = engineWith({});
    homesFeature.restore(JSON.parse(JSON.stringify({ decor: house, apartment: aptRest })), engine);
    collection.restore({ given: [] });
    engine.unlockedAchievements = ['collection_gems'];
    collection.onTick(16, 1e9, engine);
    assert.deepEqual(collection.save().given, ['collection_gems']);
    const home = homesFeature.save().decor;
    assert.equal(engine.inv.trophy_gem || 0, 0, 'not in the pack');
    assert.deepEqual(privateTrophies(home).map((t) => t.classTsid), ['trophy_gem']);
    assert.ok(listPlaceable(home, engine.inv).some((r) => r.classTsid === 'trophy_gem' && r.stored === 1), 'the Furniture tab offers it');
    assert.equal(casePut(home, restoredCase(), 'trophy_gem').ok, true);
  });

  it("Glitch's rule stays: a trophy let go over the case does not land on it (no drop target)", () => {
    const apt = createHomeDecorState(apartmentDecorSeed());
    const row = { id: 77, classTsid: CASE, x: 520, y: 290, slot: 'wall', z: 2 };
    apt.placed.push(row);
    const { h } = furnitureSize(CASE);
    assert.notEqual(snapPlacement(apt, 'trophy_gem', { x: row.x, y: row.y - h + 4 }).on, row.id);
  });
});

describe('the guards count a trophy on show in a case (no second one)', () => {
  before(async () => {
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  });
  after(() => {
    collection.restore({ given: [] });
    clean();
  });

  it('homeFurnitureHeld counts case slots, and a badge with no record gives no second trophy', () => {
    const house = createHomeDecorState({});
    house.placed.push({ id: 5, classTsid: CASE, x: 400, y: 300, slot: 'wall', trophies: ['trophy_gem', null, null, null, null] });
    const engine = engineWith({});
    homesFeature.restore(JSON.parse(JSON.stringify({ decor: house })), engine);
    assert.equal(homesFeature.homeFurnitureHeld('trophy_gem'), 1);
    collection.restore({ given: [] });
    engine.unlockedAchievements = ['collection_gems'];
    collection.onTick(16, 2e9, engine);
    assert.deepEqual(collection.save().given, ['collection_gems'], 'recorded');
    assert.equal(engine.inv.trophy_gem || 0, 0);
    assert.equal(homesFeature.save().decor.storage.trophy_gem || 0, 0, 'no second in storage');
  });

  it('one function answers "which trophies do I own, and where" (R5)', async () => {
    const { trophyHoldings } = await import('../public/js/home-trophies.js?v=b679063b');
    const h = trophyHoldings({
      storage: { trophy_gem: 1, furniture_chair: 2 },
      inv: { trophy_gem: 1, apple: 4 },
      rooms: [{ placed: [{ classTsid: 'trophy_gas' }, { classTsid: CASE, trophies: ['trophy_gem', null, 'trophy_fruit'] }] }, null],
    });
    assert.deepEqual(h.trophy_gem, { stored: 1, packed: 1, standing: 0, onCase: 1, total: 3 });
    assert.deepEqual(h.trophy_gas, { stored: 0, packed: 0, standing: 1, onCase: 0, total: 1 });
    assert.equal(h.trophy_fruit.onCase, 1);
    assert.equal(h.furniture_chair, undefined);
    assert.equal(h.apple, undefined);
  });
});

describe("online: the move is no gain or loss to the site's ledger", () => {
  it('LedgerMath::holdings reads the same before and after (whole trophies are no ledger item)', { skip: skipPhp }, () => {
    const state = (moved) => ({
      inventory: moved ? { apple: 3, trophy_gem: 0 } : { apple: 3, trophy_gem: 1 },
      player: { currants: 10 },
      systems: { features: { homes: { decor: { storage: moved ? { furniture_chair: 1, trophy_gem: 1 } : { furniture_chair: 1 }, placed: [] } } } },
    });
    const run = (moved) => {
      const entries = JSON.stringify({ playerState: JSON.stringify(state(moved)) });
      const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`;
      return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    };
    const before = run(false);
    const afterMove = run(true);
    assert.deepEqual(afterMove, before);
    assert.equal(before.items.trophy_gem, undefined);
    assert.equal(before.items.furniture_chair, 1);
  });
});
