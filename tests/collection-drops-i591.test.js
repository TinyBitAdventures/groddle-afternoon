/**
 * I591 (W8, Austin Option A): Gentle weighted bad-luck protection for random collection piece drops.
 * Run: node --test tests/collection-drops-i591.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  COLLECTION_DUPLICATE_WEIGHTS,
  collectionDropGroup,
  collectionDuplicateFactor,
  collectionPieceWeights,
  engineCollectionOwnedCounter,
  makeCollectionOwnedCounter,
  musicblockCollectionBadge,
  pickWeightedCollectionPiece,
  pickWeightedDropRow,
} from '../public/js/collection-trophies.js?v=a67c4657';
import { DROP_TABLES, rollDropTable, rollPackageDrop } from '../public/js/drop-tables.js?v=e2bd83de';
import { GEM_SMALL_DROPS, rollGemSmall } from '../public/js/imagination-effects.js?v=97efb054';
import { CUBIMAL_SERIES, openCubimalPackage, selectCubimal } from '../public/js/cubimals.js?v=82649e36';
import { rollSoilDropTable } from '../public/js/patches.js?v=dce35cd4';
import { selectSpinningWheelReward, startSpinningWheel, createSpinningWheelState } from '../public/js/spinning-wheel.js?v=445f1cd0';
import { rollDropTable as rollStreetJobDropTable } from '../public/js/street-jobs.js?v=3b80f664';
import { applyKinshipDrop } from '../public/js/animal-husbandry.js?v=1649b0bb';
import { artifactsFeature, finishCrack } from '../public/js/features/artifacts-feature.js?v=771cbd56';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREET_JOBS_JSON = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/street-jobs.json'), 'utf8'));

/** Deterministic LCG PRNG for reproducible Monte Carlo tests. */
function makePrng(seed = 123456789) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('I591 pure weighting helpers (collection-trophies.js)', () => {
  it('uses the exact Austin Option A duplicate-damping curve (1.0 / 0.65 / 0.30 / 0.15)', () => {
    assert.deepEqual([...COLLECTION_DUPLICATE_WEIGHTS], [1.0, 0.65, 0.30, 0.15]);
    assert.equal(collectionDuplicateFactor(-3), 1.0);
    assert.equal(collectionDuplicateFactor(0), 1.0);
    assert.equal(collectionDuplicateFactor(1), 0.65);
    assert.equal(collectionDuplicateFactor(2), 0.30);
    assert.equal(collectionDuplicateFactor(3), 0.15);
    assert.equal(collectionDuplicateFactor(99), 0.15);
    assert.equal(collectionDuplicateFactor(NaN), 1.0);
  });

  it('classifies collection pieces cleanly and excludes non-collection / bead / legendary items', () => {
    assert.equal(collectionDropGroup('gem_amber'), 'gem');
    assert.equal(collectionDropGroup('gem_diamond'), 'gem');
    assert.equal(collectionDropGroup('egghunt_egg_3'), 'egghunt_egg');
    assert.equal(collectionDropGroup('musicblock_d_green_01'), 'musicblock');
    assert.equal(collectionDropGroup('musicblock_x_shiny_05'), 'musicblock');
    assert.equal(collectionDropGroup('npc_cubimal_chick'), 'cubimal');
    assert.equal(collectionDropGroup('artifact_chicken_brick_piece1'), 'artifact_piece');
    assert.equal(collectionDropGroup('trophy_street_creator_wood_piece5'), 'trophy_street_creator');
    assert.equal(collectionDropGroup('emblem_alph'), 'emblem');

    // Excluded: legendary/non-series musicblocks, necklace beads (17-23 needed), boxes, regular items
    assert.equal(collectionDropGroup('musicblock_sb_secret_01'), null);
    assert.equal(collectionDropGroup('musicblock_goodnight_groddle'), null);
    assert.equal(collectionDropGroup('artifact_necklace_onyx_piece'), null);
    assert.equal(collectionDropGroup('cubimal_package'), null);
    assert.equal(collectionDropGroup('plank'), null);

    assert.equal(musicblockCollectionBadge('musicblock_b_brown_02'), 'collection_musicblocks_bb');
    assert.equal(musicblockCollectionBadge('musicblock_d_blue_04'), 'collection_musicblocks_db');
    assert.equal(musicblockCollectionBadge('musicblock_d_green_01'), 'collection_musicblocks_dg');
    assert.equal(musicblockCollectionBadge('musicblock_d_red_05'), 'collection_musicblocks_dr');
    assert.equal(musicblockCollectionBadge('musicblock_x_shiny_03'), 'collection_musicblocks_xs');
    assert.equal(musicblockCollectionBadge('musicblock_sb_secret_01'), null);
  });

  it('is strictly uniform when the player owns 0 of all pieces or equal counts of all pieces', () => {
    const eggs = ['egghunt_egg_1', 'egghunt_egg_2', 'egghunt_egg_3', 'egghunt_egg_4', 'egghunt_egg_5'];
    for (const equalCount of [0, 1, 2, 3, 7]) {
      const weights = collectionPieceWeights(eggs, () => equalCount);
      for (const w of weights) assert.equal(w, weights[0], `equal weights for count=${equalCount}`);
      const rng = makePrng(1000 + equalCount);
      const counts = Object.fromEntries(eggs.map((e) => [e, 0]));
      const N = 25_000;
      for (let i = 0; i < N; i += 1) counts[pickWeightedCollectionPiece(eggs, () => equalCount, rng)] += 1;
      for (const e of eggs) {
        const share = counts[e] / N;
        assert.ok(Math.abs(share - 0.2) < 0.015, `count=${equalCount} ${e} share=${share.toFixed(4)} expected ~0.20`);
      }
    }
  });

  it('matches exact mathematical weights and Monte Carlo when 1 of 5 pieces is missing (20% -> ~45.5%)', () => {
    const eggs = ['egghunt_egg_1', 'egghunt_egg_2', 'egghunt_egg_3', 'egghunt_egg_4', 'egghunt_egg_5'];
    const inv = { egghunt_egg_1: 2, egghunt_egg_2: 2, egghunt_egg_3: 2, egghunt_egg_4: 2, egghunt_egg_5: 0 };
    const ownedFn = (cls) => inv[cls] || 0;
    const weights = collectionPieceWeights(eggs, ownedFn);
    assert.deepEqual(weights, [0.30, 0.30, 0.30, 0.30, 1.0]);
    const total = weights.reduce((a, b) => a + b, 0);
    const expectedMissing = 1.0 / total; // 1 / 2.2 = 0.454545...
    const expectedThird = 0.30 / total; // 0.30 / 2.2 = 0.136363...
    assert.ok(Math.abs(expectedMissing - 1 / 2.2) < 1e-12);

    const rng = makePrng(42);
    const N = 40_000;
    const counts = Object.fromEntries(eggs.map((e) => [e, 0]));
    for (let i = 0; i < N; i += 1) counts[pickWeightedCollectionPiece(eggs, ownedFn, rng)] += 1;
    const missingShare = counts.egghunt_egg_5 / N;
    const thirdCopyShare = counts.egghunt_egg_1 / N;
    assert.ok(Math.abs(missingShare - expectedMissing) < 0.01, `missing=${missingShare.toFixed(4)} expected=${expectedMissing.toFixed(4)}`);
    assert.ok(Math.abs(thirdCopyShare - expectedThird) < 0.01, `3rdCopy=${thirdCopyShare.toFixed(4)} expected=${expectedThird.toFixed(4)}`);
  });

  it('drops 3rd and 4th repeat probability substantially when missing pieces remain', () => {
    const pool = ['p1', 'p2', 'p3', 'p4', 'p5'];
    // Player has 3 of p1, 2 of p2, 1 of p3, 0 of p4 and p5.
    const inv = { p1: 3, p2: 2, p3: 1, p4: 0, p5: 0 };
    const weights = collectionPieceWeights(pool, (cls) => inv[cls] || 0);
    assert.deepEqual(weights, [0.15, 0.30, 0.65, 1.0, 1.0]);
    const total = weights.reduce((a, b) => a + b, 0); // 3.10
    const pFourthCopy = weights[0] / total; // 4.84% (down from 20% -> >4x lower!)
    const pThirdCopy = weights[1] / total; // 9.68% (down from 20% -> >2x lower!)
    const pSecondCopy = weights[2] / total; // 20.97% (spares still drop naturally!)
    const pMissingEach = weights[3] / total; // 32.26% each (64.5% combined!)

    assert.ok(pFourthCopy < 0.055, `4th copy chance ${pFourthCopy.toFixed(4)} should be <5.5%`);
    assert.ok(pThirdCopy < 0.11, `3rd copy chance ${pThirdCopy.toFixed(4)} should be <11%`);
    assert.ok(pSecondCopy > 0.18 && pSecondCopy < 0.24, `2nd copy spare chance ${pSecondCopy.toFixed(4)} stays natural`);
    assert.ok(pMissingEach > 0.30);

    const rng = makePrng(777);
    const N = 30_000;
    const hits = { p1: 0, p2: 0, p3: 0, p4: 0, p5: 0 };
    for (let i = 0; i < N; i += 1) hits[pickWeightedCollectionPiece(pool, (cls) => inv[cls] || 0, rng)] += 1;
    assert.ok(Math.abs(hits.p1 / N - pFourthCopy) < 0.008);
    assert.ok(Math.abs(hits.p2 / N - pThirdCopy) < 0.008);
    assert.ok(Math.abs(hits.p4 / N - pMissingEach) < 0.01);
  });

  it('preserves tiered rarity ordering when multiplying base weights by duplicate factors', () => {
    const gems = [
      { cls: 'gem_amber', weight: 51 },
      { cls: 'gem_sapphire', weight: 20 },
      { cls: 'gem_ruby', weight: 15 },
      { cls: 'gem_moonstone', weight: 10 },
      { cls: 'gem_diamond', weight: 5 },
    ];
    // At equal counts (0 or 3+), exact ordering and ratios preserved
    for (const c of [0, 3]) {
      const w = collectionPieceWeights(gems, () => c);
      assert.ok(w[0] > w[1] && w[1] > w[2] && w[2] > w[3] && w[3] > w[4]);
      assert.ok(Math.abs(w[0] / w[4] - 51 / 5) < 1e-9);
    }
    // With 3+ Ambers owned and 0 of the other four: missing gems preserve Sapphire > Ruby > Moonstone > Diamond,
    // and Amber drops from 50.5% to 7.65 / 57.65 = 13.3% (still higher than Diamond's 5 / 57.65 = 8.7%!)
    const inv = { gem_amber: 4 };
    const w = collectionPieceWeights(gems, (cls) => inv[cls] || 0);
    assert.deepEqual(w, [51 * 0.15, 20, 15, 10, 5]);
    assert.ok(w[1] > w[2] && w[2] > w[3] && w[3] > w[4], 'missing gems stay in rarity order');
    assert.ok(w[0] > w[4], 'common Amber at 3+ still outweighs rare Diamond at 0 instead of flattening rarity');
  });

  it('handles edge cases (empty pool, single item, extreme rng 0 and 1, null ownedCountFn)', () => {
    assert.equal(pickWeightedCollectionPiece([], () => 0), null);
    assert.equal(pickWeightedCollectionPiece(['only'], () => 5, () => 0.5), 'only');
    assert.equal(pickWeightedCollectionPiece(['a', 'b'], null, () => 0), 'a');
    assert.equal(pickWeightedCollectionPiece(['a', 'b'], null, () => 1), 'b');
    assert.equal(pickWeightedCollectionPiece([{ cls: 'a', weight: 1 }, { cls: 'b', weight: 3 }], () => 0, () => 0).cls, 'a');
    assert.equal(pickWeightedCollectionPiece([{ cls: 'a', weight: 1 }, { cls: 'b', weight: 3 }], () => 0, () => 0.999999).cls, 'b');
  });

  it('pickWeightedDropRow preserves exact non-collection and group-total probabilities', () => {
    const rows = [
      { id: 'currants', weight: 49, cls: null, group: null },
      { id: 'plank', weight: 13, cls: null, group: null },
      { id: 'mb1', weight: 9, cls: 'musicblock_d_blue_01', group: 'musicblock' },
      { id: 'mb2', weight: 9, cls: 'musicblock_x_shiny_02', group: 'musicblock' },
      { id: 'gem', weight: 8, cls: 'gem_sapphire', group: 'gem' }, // singleton group: untouched
      { id: 'mb3', weight: 7, cls: 'musicblock_d_red_03', group: 'musicblock' },
      { id: 'ticket', weight: 6, cls: null, group: null },
    ];
    const inv = { musicblock_d_blue_01: 4, musicblock_x_shiny_02: 2, musicblock_d_red_03: 0, gem_sapphire: 5 };
    const rng = makePrng(999);
    const N = 50_000;
    const hits = Object.fromEntries(rows.map((r) => [r.id, 0]));
    for (let i = 0; i < N; i += 1) hits[pickWeightedDropRow(rows, (cls) => inv[cls] || 0, rng).id] += 1;

    // Non-collection & singleton probabilities stay exact
    assert.ok(Math.abs(hits.currants / N - 49 / 101) < 0.008);
    assert.ok(Math.abs(hits.plank / N - 13 / 101) < 0.006);
    assert.ok(Math.abs(hits.gem / N - 8 / 101) < 0.005);
    assert.ok(Math.abs(hits.ticket / N - 6 / 101) < 0.005);
    // Total musicblock probability stays exact 25/101
    const mbTotal = (hits.mb1 + hits.mb2 + hits.mb3) / N;
    assert.ok(Math.abs(mbTotal - 25 / 101) < 0.008, `musicblock group total=${mbTotal.toFixed(4)} expected=${(25 / 101).toFixed(4)}`);
    // Within musicblocks: missing mb3 (7*1.0=7.0) >> 2-owned mb2 (9*0.3=2.7) >> 4-owned mb1 (9*0.15=1.35)
    assert.ok(hits.mb3 > hits.mb2 * 2, `mb3=${hits.mb3} should be >2x mb2=${hits.mb2}`);
    assert.ok(hits.mb2 > hits.mb1 * 1.6, `mb2=${hits.mb2} should be >1.6x mb1=${hits.mb1}`);
  });

  it('makeCollectionOwnedCounter & engineCollectionOwnedCounter combine pack, home, and counted history', () => {
    const counter = makeCollectionOwnedCounter({
      inv: { npc_cubimal_chick: 1, gem_amber: 2 },
      held: { npc_cubimal_chick: 1, gem_amber: 1 },
      collected: (cls) => (cls === 'npc_cubimal_piggy' ? 1 : 0),
      bonus: (cls) => (cls === 'trophy_street_creator_wood_piece1' ? 1 : 0),
    });
    assert.equal(counter('npc_cubimal_chick'), 2);
    assert.equal(counter('npc_cubimal_piggy'), 1); // freed/traded but counted on arrival
    assert.equal(counter('gem_amber'), 3);
    assert.equal(counter('gem_diamond'), 0);
    assert.equal(counter('trophy_street_creator_wood_piece1'), 1);

    const fakeEngine = {
      inv: { musicblock_d_green_01: 1 },
      query: (name) => (name === 'homeItemsHeld' ? { musicblock_d_green_01: 2 } : null),
      collectionPieceCounted: (cls) => cls === 'musicblock_d_green_02',
    };
    const engCounter = engineCollectionOwnedCounter(fakeEngine);
    assert.equal(engCounter('musicblock_d_green_01'), 3);
    assert.equal(engCounter('musicblock_d_green_02'), 1);
    assert.equal(engCounter('musicblock_d_green_03'), 0);
  });
});

describe('I591 wired collection roll sites', () => {
  it('Mining gems (rollGemSmall): preserves base distribution at 0 owned and gently boosts missing gems', () => {
    const rng0 = makePrng(11);
    const N = 30_000;
    const baseCounts = {};
    for (let i = 0; i < N; i += 1) {
      const g = rollGemSmall(rng0, () => 0);
      baseCounts[g] = (baseCounts[g] || 0) + 1;
    }
    assert.ok(Math.abs(baseCounts.gem_amber / N - 51 / 101) < 0.01);
    assert.ok(Math.abs(baseCounts.gem_diamond / N - 5 / 101) < 0.005);

    // Holding 3 Ambers, 2 Sapphires, 0 Ruby/Moonstone/Diamond
    const inv = { gem_amber: 3, gem_sapphire: 2 };
    const rng1 = makePrng(22);
    const weighted = {};
    for (let i = 0; i < N; i += 1) {
      const g = rollGemSmall(rng1, (cls) => inv[cls] || 0);
      weighted[g] = (weighted[g] || 0) + 1;
    }
    // Exact weights: 51*0.15=7.65, 20*0.30=6.0, 15, 10, 5 (total 43.65)
    assert.ok(Math.abs(weighted.gem_amber / N - 7.65 / 43.65) < 0.01);
    assert.ok(Math.abs(weighted.gem_ruby / N - 15 / 43.65) < 0.01);
    assert.ok(weighted.gem_ruby > weighted.gem_moonstone && weighted.gem_moonstone > weighted.gem_diamond);
  });

  it('Cubimal boxes (selectCubimal / openCubimalPackage): cuts duplicate streaks while preserving rarity tiers', () => {
    const rng = makePrng(33);
    const N = 30_000;
    // Player already owns 3+ of Chick, Piggy, Butterfly (top 3 commons = 50% base weight)
    const inv = { npc_cubimal_chick: 3, npc_cubimal_piggy: 3, npc_cubimal_butterfly: 3 };
    const counts = {};
    for (let i = 0; i < N; i += 1) {
      const c = selectCubimal('cubimal_package', rng(), (cls) => inv[cls] || 0);
      counts[c.classTsid] = (counts[c.classTsid] || 0) + 1;
    }
    // Exact: top 3 commons drop from 50% total to (50 * 0.15) / (50 * 0.15 + 50) = 7.5 / 57.5 = 13.04%!
    const top3Share = (counts.npc_cubimal_chick + counts.npc_cubimal_piggy + counts.npc_cubimal_butterfly) / N;
    assert.ok(Math.abs(top3Share - 7.5 / 57.5) < 0.01, `top3Share=${top3Share.toFixed(4)} expected ~0.1304`);
    // Rare Rook (0.25% base) rises gently to 0.25 / 57.5 = 0.43%, still much rarer than 3-owned Chick (2.55 / 57.5 = 4.43%)!
    assert.ok(counts.npc_cubimal_chick > counts.npc_cubimal_rook * 5);

    // openCubimalPackage forwards opts.ownedCount
    const pack = { cubimal_package: 1, npc_cubimal_chick: 3 };
    const res = openCubimalPackage(pack, 'cubimal_package', 0.05, { ownedCount: (cls) => pack[cls] || 0 });
    assert.equal(res.ok, true);
    // With Chick damped from 17 to 2.55 (out of 85.55 total), roll=0.05 -> 4.2775 > 2.55 -> Piggy instead of Chick!
    assert.equal(res.prize.classTsid, 'npc_cubimal_piggy');
  });

  it('Chocolate Eggs (egg_plant_pet drop table): missing 5th egg rises from 20% to ~45.5%', () => {
    const inv = { egghunt_egg_1: 2, egghunt_egg_2: 2, egghunt_egg_3: 2, egghunt_egg_4: 2, egghunt_egg_5: 0 };
    const rng = makePrng(44);
    const N = 20_000;
    let egg5 = 0;
    for (let i = 0; i < N; i += 1) {
      const res = rollDropTable('egg_plant_pet', rng, undefined, 0, { ownedCount: (cls) => inv[cls] || 0 });
      if (res.items[0]?.classTsid === 'egghunt_egg_5') egg5 += 1;
    }
    // Widths are 21, 20, 20, 20, 20 -> expected = 20 / (21*0.3 + 60*0.3 + 20) = 20 / 44.3 = 45.15%
    assert.ok(Math.abs(egg5 / N - 20 / 44.3) < 0.012, `egg5=${(egg5 / N).toFixed(4)} expected ~0.4515`);
  });

  it('Musicblocks in shared drop tables, soil patches, Animal Kinship, and Spinning Wheel preserve rates and SB-1', () => {
    const N = 30_000;
    // 1. Soil patches: soil_appreciation_large preserves SB-1 in musicblocks_brown and favors missing blocks
    const soilInv = { musicblock_b_brown_02: 4, musicblock_x_shiny_04: 3, musicblock_b_brown_05: 2, musicblock_d_red_04: 0, musicblock_d_blue_05: 0 };
    const rngSoil = makePrng(55);
    const soilHits = {};
    let soilMbTotal = 0;
    for (let i = 0; i < N; i += 1) {
      const drops = rollSoilDropTable('soil_appreciation_large', rngSoil, 0, (cls) => soilInv[cls] || 0);
      const cls = drops[0]?.classTsid || 'currants';
      soilHits[cls] = (soilHits[cls] || 0) + 1;
      if (collectionDropGroup(cls) === 'musicblock') soilMbTotal += 1;
    }
    // Base total of the 5 musicblock rows (44..91 = 48/101) + ~99% of musicblocks_brown (1/101) = ~48.99/101
    assert.ok(Math.abs(soilMbTotal / N - 49 / 101) < 0.012);
    assert.ok(soilHits.musicblock_d_red_04 > soilHits.musicblock_b_brown_02 * 3, 'missing DR-4 strongly favored over 4-owned BB-2');
    // musicblocks_brown is NOT re-weighted against SB-1 (1% of 101)
    const rngSb = makePrng(56);
    let sb1 = 0;
    for (let i = 0; i < 20_000; i += 1) {
      const d = rollSoilDropTable('musicblocks_brown', rngSb, 0, () => 5);
      if (d[0]?.classTsid === 'musicblock_sb_secret_01') sb1 += 1;
    }
    assert.ok(sb1 / 20_000 < 0.02, `SB-1 stays ~1% (got ${(sb1 / 20_000).toFixed(4)})`);

    // 2. Spinning Wheel: 38% total musicblock rate preserved; missing DR-5 favored over 3-owned XS-1/XS-2
    const wheelInv = { musicblock_x_shiny_01: 4, musicblock_x_shiny_02: 4, musicblock_b_brown_03: 3, musicblock_d_green_04: 2, musicblock_d_red_05: 0 };
    const rngWheel = makePrng(66);
    let wheelMb = 0;
    let wheelDr5 = 0;
    let wheelXs1 = 0;
    let wheelCurrants = 0;
    for (let i = 0; i < N; i += 1) {
      const r = selectSpinningWheelReward(rngWheel(), rngWheel(), { ownedCount: (cls) => wheelInv[cls] || 0 });
      if (r.kind === 'currants') wheelCurrants += 1;
      if (r.kind === 'item' && collectionDropGroup(r.classTsid) === 'musicblock') {
        wheelMb += 1;
        if (r.classTsid === 'musicblock_d_red_05') wheelDr5 += 1;
        if (r.classTsid === 'musicblock_x_shiny_01') wheelXs1 += 1;
      }
    }
    assert.ok(Math.abs(wheelMb / N - 0.38) < 0.01, `wheel musicblocks=${(wheelMb / N).toFixed(4)} expected 0.38`);
    assert.ok(Math.abs(wheelCurrants / N - 0.35) < 0.01, `wheel currants=${(wheelCurrants / N).toFixed(4)} expected 0.35`);
    assert.ok(wheelDr5 > wheelXs1 * 3, `missing DR-5 (${wheelDr5}) >> 4-owned XS-1 (${wheelXs1})`);

    // startSpinningWheel forwards ownedCount cleanly
    const wheel = createSpinningWheelState('player', 0);
    const spin = startSpinningWheel(wheel, 'player', { now: 2000, rewardRoll: 0.3, ownedCount: (cls) => wheelInv[cls] || 0 });
    assert.equal(spin.ok, true);

    // 3. Animal Kinship (applyKinshipDrop on ak_chicken_squeeze)
    const akInv = { musicblock_d_blue_01: 4, musicblock_d_red_02: 4, musicblock_b_brown_04: 3, musicblock_d_green_05: 2 };
    const rngAk = makePrng(77);
    let akXs3 = 0;
    let akDb1 = 0;
    for (let i = 0; i < 10_000; i += 1) {
      const localInv = { ...akInv };
      const res = applyKinshipDrop({ dropClassId: 'ak_chicken_squeeze', dropChance: 100 }, { pc: { currants: 0 }, inv: localInv, rng: rngAk });
      if (res?.items?.musicblock_x_shiny_03) akXs3 += 1;
      if (res?.items?.musicblock_d_blue_01) akDb1 += 1;
    }
    assert.ok(akXs3 > akDb1 * 4, `missing XS-3 (${akXs3}) >> 4-owned DB-1 (${akDb1})`);
  });

  it('Artifacts (artifact_pieces + finishCrack): favors missing pieces and uncompleted sets while preserving rarity', () => {
    const N = 20_000;
    // Inside chicken_brick: holding 3 of pieces 1..4 and 0 of piece 5
    const inv = {
      artifact_chicken_brick_piece1: 3,
      artifact_chicken_brick_piece2: 3,
      artifact_chicken_brick_piece3: 3,
      artifact_chicken_brick_piece4: 3,
      artifact_chicken_brick_piece5: 0,
    };
    const rng = makePrng(88);
    let piece5 = 0;
    for (let i = 0; i < N; i += 1) {
      const res = rollDropTable('artifact_pieces_chicken_brick', rng, undefined, 0, { ownedCount: (cls) => inv[cls] || 0 });
      if (res.items[0]?.classTsid === 'artifact_chicken_brick_piece5') piece5 += 1;
    }
    // Expected: 20 / (21*0.15 + 60*0.15 + 20) = 20 / 32.15 = 62.2%
    assert.ok(Math.abs(piece5 / N - 20 / 32.15) < 0.015, `piece5=${(piece5 / N).toFixed(4)} expected ~0.622`);

    // Outer artifact_pieces table: already made 3 Chicken Bricks -> Chicken Brick gently damped vs Wooden Apple
    const made = { artifact_chicken_brick: 3 };
    const rngOuter = makePrng(89);
    let brick = 0;
    let apple = 0;
    let cube = 0;
    for (let i = 0; i < N; i += 1) {
      const res = rollDropTable('artifact_pieces', rngOuter, undefined, 0, { ownedCount: (cls) => made[cls] || 0 });
      const id = res.items[0]?.classTsid || '';
      if (id.startsWith('artifact_chicken_brick_')) brick += 1;
      else if (id.startsWith('artifact_wooden_apple_')) apple += 1;
      else if (id.startsWith('artifact_mysterious_cube_')) cube += 1;
    }
    assert.ok(apple > brick * 4, `unmade wooden_apple (${apple}) >> 3x-made chicken_brick (${brick})`);
    assert.ok(apple > cube * 3, `common wooden_apple (${apple}) still much more common than rare cube (${cube})`);

    // finishCrack runs with pack-aware weighting without error
    artifactsFeature._reset();
    const crackInv = { petrified_rock_medium: 1, artifact_chicken_brick_piece1: 3 };
    const engine = { inv: crackInv, pc: { currants: 0 }, pushActivity() {}, toast() {}, achievement() {}, refreshPack() {}, save() {}, setData() {}, param: () => null };
    const out = finishCrack(engine, 'petrified_rock_medium', { rng: makePrng(90) });
    assert.ok(out.items.length >= 2);
  });

  it('Street Creator Trophies & Emblems (street-jobs.js): favors missing pieces and preserves 55% emblem band', () => {
    const trophiesTable = STREET_JOBS_JSON.drops.street_creation_trophies;
    const rewardsATable = STREET_JOBS_JSON.drops.street_creation_rewards_a;
    const N = 25_000;

    // Trophy pieces: holding 3 of dirt_piece1 and 0 of wood_piece1 (both 6% base)
    const tInv = { trophy_street_creator_dirt_piece1: 3 };
    const rngT = makePrng(101);
    let dirt1 = 0;
    let wood1 = 0;
    for (let i = 0; i < N; i += 1) {
      const d = rollStreetJobDropTable(trophiesTable, rngT, { ownedCount: (cls) => tInv[cls] || 0 });
      if (d?.class_id === 'trophy_street_creator_dirt_piece1') dirt1 += 1;
      if (d?.class_id === 'trophy_street_creator_wood_piece1') wood1 += 1;
    }
    assert.ok(wood1 > dirt1 * 5, `missing wood_piece1 (${wood1}) >> 3-owned dirt_piece1 (${dirt1})`);

    // street_creation_rewards_a: 15% diamond, 15% currants, 15% food, 55% emblems (11 emblems @ 5% each)
    const eInv = { emblem_alph: 3, emblem_cosma: 3, emblem_friendly: 3 };
    const rngE = makePrng(102);
    let emblemTotal = 0;
    let diamond = 0;
    let alph = 0;
    let zille = 0;
    for (let i = 0; i < N; i += 1) {
      const d = rollStreetJobDropTable(rewardsATable, rngE, { ownedCount: (cls) => eInv[cls] || 0 });
      if (d?.class_id === 'gem_diamond') diamond += 1;
      if (d?.class_id?.startsWith('emblem_')) {
        emblemTotal += 1;
        if (d.class_id === 'emblem_alph') alph += 1;
        if (d.class_id === 'emblem_zille') zille += 1;
      }
    }
    assert.ok(Math.abs(diamond / N - 0.15) < 0.008, `diamond stays 15% (got ${(diamond / N).toFixed(4)})`);
    assert.ok(Math.abs(emblemTotal / N - 0.55) < 0.01, `emblem band stays 55% (got ${(emblemTotal / N).toFixed(4)})`);
    assert.ok(zille > alph * 5, `missing emblem_zille (${zille}) >> 3-owned emblem_alph (${alph})`);
  });

  it('rollPackageDrop forwards ctx.ownedCount into skill-package drops', () => {
    const inv = { egghunt_egg_1: 3, egghunt_egg_2: 3, egghunt_egg_3: 3, egghunt_egg_4: 3, egghunt_egg_5: 0 };
    const rng = makePrng(202);
    let egg5 = 0;
    const N = 10_000;
    for (let i = 0; i < N; i += 1) {
      const res = rollPackageDrop('lgt_egg_plant_pet', { learned: ['light_green_thumb_1'], maxLuck: true, rng, ownedCount: (cls) => inv[cls] || 0 });
      if (res.result?.items?.[0]?.classTsid === 'egghunt_egg_5') egg5 += 1;
    }
    // 20 / (21*0.15 + 60*0.15 + 20) = 20 / 32.15 = 62.2%
    assert.ok(Math.abs(egg5 / N - 20 / 32.15) < 0.018);
  });

  it('live feature modules and game.js wire engineCollectionOwnedCounter into collection roll sites', () => {
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /function collectionPieceCounted\(/);
    assert.match(game, /openCubimalPackage\(inv, classTsid, roll, ownedCount \? \{ ownedCount \} : null\)/);
    assert.match(game, /ownedCount: pinnedWheelRoll \? null : engineCollectionOwnedCounter\(engine\)/);
    for (const rel of [
      'public/js/features/drops-feature.js',
      'public/js/features/artifacts-feature.js',
      'public/js/features/master-garden-feature.js',
      'public/js/features/street-jobs-feature.js',
    ]) {
      const src = readFileSync(join(ROOT, rel), 'utf8');
      assert.match(src, /engineCollectionOwnedCounter/, `${rel} wires engineCollectionOwnedCounter`);
    }
  });
});
