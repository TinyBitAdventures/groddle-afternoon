/**
 * #1936 (Austin 2026-12-27): Femke's garden harvest, herb shucking, and cheese aging were clamped.
 * Verifies:
 *  - herb shucking (`shuck:*`) and item transforms (`cheese*`, `butter`, `milk`) exist in economy.json and stand at budget 0;
 *  - planting seeds in the same 5s save as bonus drops/harvests still keeps all planted seeds in the pool without double-dipping;
 *  - selling seeds for currants (`dc > 0`) does NOT credit those seeds to the garden pool;
 *  - `GARDEN_MIN_AGE = 5` lets double-Guano Spinach stand on the very next 5s save;
 *  - `POOL_HOURS = 168` preserves seeds planted days earlier;
 *  - `HomeTending::tend` credits the owner's ledger pool when a visitor plants a seed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const SEED = 'herb_seed_yellow_crumb_flower', FLOWER = 'yellow_crumb_flower';
const SPINACH_SEED = 'seed_spinach', SPINACH = 'spinach';
const T0 = Date.UTC(2026, 11, 27, 12, 0) / 1000;
const counts = (items = {}, currants = 0) => ({ items, currants });
const save = (inv, currants = 0) => ({
  playerState: JSON.stringify({
    version: 7,
    inventory: inv,
    player: { currants, xp: 5000, level: 10 },
    systems: { quests: { completed: [] }, achievements: { unlocked: [] } },
  }),
});
const base = () => ({ base: { base: 1 }, level: { level: 10 }, mark: { base: 1, base905: 1 } });

function play(start, steps, startCurrants = 0, budget = 0.0) {
  let ledger = counts(start, startCurrants), credited = base(), now = T0;
  return steps.map(([inv, later, currants = startCurrants]) => {
    now += later;
    const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      $a = json_decode(stream_get_contents(STDIN), true);
      echo json_encode(Groddle\\Minn\\LedgerMath::check($a[0], $a[1], [], $a[2], $a[4], 50000.0, Groddle\\Minn\\Economy::shared(), null, fn (): int => 0, $a[3]));`;
    const r = JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify([ledger, credited, save(inv, currants), now, budget]) })));
    ledger = { items: { ...r.after.items }, currants: r.after.currants };
    for (const [kind, ref, n] of r.rows) (credited[kind] ||= {})[ref] = n;
    return { lost: { ...r.reconciled.clamped.items }, has: ledger.items, currants: ledger.currants, rows: r.rows, budgetAfter: r.reconciled.budget };
  });
}

describe('#1936: herb shucking, cheese transforms, and garden seed pool accounting', { skip: skipWithoutSite || !HAS_PHP }, () => {
  it('herb shucking (up to 4 seeds per herb) stands at budget 0', () => {
    const [r] = play({ [FLOWER]: 12 }, [[{ [SEED]: 41 }, 5]]);
    assert.deepEqual(r.lost, {});
    assert.equal(r.has[SEED], 41);
  });

  it('cheese aging (cheese -> stinky -> very_stinky -> very_very_stinky) stands at budget 0', () => {
    const [r1, r2, r3] = play({ cheese: 5 }, [
      [{ cheese_stinky: 5 }, 5],
      [{ cheese_very_stinky: 5 }, 5],
      [{ cheese_very_very_stinky: 5 }, 5],
    ]);
    assert.deepEqual(r1.lost, {});
    assert.deepEqual(r2.lost, {});
    assert.deepEqual(r3.lost, {});
    assert.equal(r3.has.cheese_very_very_stinky, 5);
  });

  it('planting seeds in the same 5s save as bonus drops preserves all planted seeds without double-dipping budget', () => {
    // 10 seeds planted + 1 gameshow_ticket (value 50) + 1 rubeweed (value 5) drop in the same save;
    // with budget=100, ticket+rubeweed spend 55 from budget, while all 10 planted seeds go to pool (never double-counted).
    const [r1, r2] = play({ [SEED]: 10 }, [
      [{ gameshow_ticket: 1, rubeweed: 1 }, 5],
      [{ gameshow_ticket: 1, rubeweed: 1, [FLOWER]: 30 }, 10],
    ], 0, 100.0);
    assert.deepEqual(r1.lost, {});
    const poolRows = r1.rows.filter(([k]) => k === 'pool');
    assert.equal(poolRows.length, 1);
    assert.equal(poolRows[0][2], 10, 'all 10 planted seeds enter the pool');
    // Budget must NOT gain the planted seeds' value back (100 - 55 = 45, not 100 + 300 - 55).
    assert.ok(r1.budgetAfter <= 50, `budgetAfter should not double-dip planted seeds, got ${r1.budgetAfter}`);
    assert.deepEqual(r2.lost, {});
    assert.equal(r2.has[FLOWER], 30);
  });

  it('selling seeds for currants (dc > 0) does NOT credit those seeds to the garden pool', () => {
    const [r1, r2] = play({ [SEED]: 10 }, [
      [{}, 5, 280], // sold 10 seeds at max sell value (28 each)
      [{ [FLOWER]: 30 }, 60, 280], // then try to conjure a harvest out of thin air
    ], 0, 0.0);
    const poolRows = r1.rows.filter(([k]) => k === 'pool');
    assert.equal(poolRows.length, 0, 'sold seeds must not enter the garden pool');
    assert.equal(r2.lost[FLOWER], 30, 'no free harvest after selling seeds');
  });

  it('double-Guano Spinach harvested after 5s and seeds planted 5 days ago both stand', () => {
    const [, fast] = play({ [SPINACH_SEED]: 4 }, [
      [{}, 0],
      [{ [SPINACH]: 12 }, 5],
    ]);
    assert.deepEqual(fast.lost, {});
    assert.equal(fast.has[SPINACH], 12);

    const [, weekOld] = play({ [SEED]: 4 }, [
      [{}, 0],
      [{ [FLOWER]: 12 }, 5 * 86400],
    ]);
    assert.deepEqual(weekOld.lost, {});
    assert.equal(weekOld.has[FLOWER], 12);
  });

  it('HomeTending credits owner garden pool when a visitor plants a seed', () => {
    const src = readFileSync(join(SITE_DIR, 'src/HomeTending.php'), 'utf8');
    assert.match(src, /Ledger::CREDITED.*LedgerMath::POOL/s);
    assert.match(src, /\$act\['act'\] === 'plant' && \$act\['seed'\] !== ''/);
  });

  it('normal 3-flower harvest charges actual surplus (147), not triple-super-harvest 501', () => {
    const [, r] = play({ [SEED]: 10 }, [[{}, 0], [{ [FLOWER]: 3 }, 60]]);
    assert.deepEqual(r.lost, {});
    const day = Object.fromEntries(r.rows.filter(([k]) => k === 'xfday').map(([, ref, n]) => [ref, n]));
    assert.equal(day.garden, 3 * 59 - 30, 'normal 3-flower plot charges 147, not 501');
  });

  it('high-volume crafting (>20,000 surplus) and gameshow_ticket (>15/day) stand cleanly', () => {
    // 100 luxury_tortellini = 39,800 surplus (previously clamped at 20,000); stands cleanly under 250,000 cap
    const [craft] = play(
      { cheese_very_very_stinky: 200, green: 300, plain_noodles: 200, wicked_bolognese_sauce: 100 },
      [[{ luxury_tortellini: 100 }, 5]]
    );
    assert.deepEqual(craft.lost, {});
    assert.equal(craft.has.luxury_tortellini, 100);
    // 25 gameshow_tickets (value 1000 each) with 30,000 budget all stand under dcap=60
    const [tix] = play({}, [[{ gameshow_ticket: 25 }, 5]], 0, 30000.0);
    assert.deepEqual(tix.lost, {});
    assert.equal(tix.has.gameshow_ticket, 25);
  });

  it('Confetti Popper hoarders are seeded server-side in Ledger::write (not untrusted PUTs in LedgerMath::earned, #1953)', () => {
    const hoard = {
      confetti_popper_red: 1000,
      confetti_popper_green: 1000,
      confetti_popper_blue: 1000,
      confetti_popper_shiny: 1000,
    };
    const [r] = play({}, [[hoard, 5]], 0, 0.0);
    assert.deepEqual(r.lost, hoard);
    // Pre-seeded ledger holdings stand cleanly with 0 budget.
    const [seeded] = play(hoard, [[hoard, 5]], 0, 0.0);
    assert.deepEqual(seeded.lost, {});
    assert.equal(seeded.has.confetti_popper_red, 1000);
    assert.equal(seeded.has.confetti_popper_shiny, 1000);
  });
});
