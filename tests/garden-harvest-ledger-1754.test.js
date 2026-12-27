/**
 * #1754 (Austin 2026-12-23): a big garden's harvests were taken back. Two causes in groddle-afternoon-site
 * src/LedgerMath.php: gardens shared the day's 20,000 of made value with machines and crafting, about 40 Yellow
 * Crumb Flower plots; and new seeds (a Piggy Plop's) were taken for the ones in the ground, so those plots' harvest
 * had nothing left to stand on.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const SEED = 'herb_seed_yellow_crumb_flower', FLOWER = 'yellow_crumb_flower';
const T0 = Date.UTC(2026, 11, 23, 6, 0) / 1000;
const counts = (items = {}, currants = 0) => ({ items, currants });
const save = (inv) => ({ playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0, xp: 5000, level: 5 }, systems: { quests: { completed: [] }, achievements: { unlocked: [] } } }) });
const base = () => ({ base: { base: 1 }, level: { level: 5 }, mark: { base: 1, base905: 1 } });

/** Runs the steps [holdings, seconds later] one after the other with no budget; the answers. */
function play(start, steps) {
  let ledger = counts(start), credited = base(), now = T0;
  return steps.map(([inv, later]) => {
    now += later;
    const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      $a = json_decode(stream_get_contents(STDIN), true);
      echo json_encode(Groddle\\Minn\\LedgerMath::check($a[0], $a[1], [], $a[2], 0.0, 50000.0, Groddle\\Minn\\Economy::shared(), null, fn (): int => 0, $a[3]));`;
    const r = JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify([ledger, credited, save(inv), now]) })));
    ledger = { items: { ...r.after.items }, currants: r.after.currants };
    for (const [kind, ref, n] of r.rows) (credited[kind] ||= {})[ref] = n;
    return { lost: { ...r.reconciled.clamped.items }, has: ledger.items, rows: r.rows };
  });
}

describe('#1754: what your own garden grew is yours', { skip: skipWithoutSite || !HAS_PHP }, () => {
  it('120 herb plots picked one by one in a day all stand', () => {
    const steps = [[{}, 0]];
    for (let i = 1; i <= 24; i += 1) steps.push([{ [FLOWER]: i * 15 }, i === 1 ? 3600 : 5]); // five plots a write, three each
    const out = play({ [SEED]: 120 }, steps);
    for (const r of out) assert.deepEqual(r.lost, {});
    assert.equal(out.at(-1).has[FLOWER], 360);
  });

  it('a hundred plots at the triple super harvest stand too', () => {
    const [, r] = play({ [SEED]: 100 }, [[{}, 0], [{ [FLOWER]: 900 }, 3600]]);
    assert.deepEqual(r.lost, {});
  });

  it('new seeds leave the planted ones on record', () => {
    // Fifty planted; then a Plop's fifty arrive, which nothing explains here (the budget is 0).
    const [, , r] = play({ [SEED]: 50 }, [[{}, 0], [{ [SEED]: 50 }, 600], [{ [FLOWER]: 150 }, 600]]);
    assert.deepEqual(r.lost, {}, 'the harvest stands');
    assert.equal(r.has[FLOWER], 150);
  });

  it('a harvest is still bounded by the seeds planted and by the day', () => {
    const [, more] = play({ [SEED]: 10 }, [[{}, 0], [{ [FLOWER]: 100 }, 3600]]);
    assert.equal(more.has[FLOWER], 90, 'nine a seed at the most');
    const [, huge] = play({ [SEED]: 5000 }, [[{}, 0], [{ [FLOWER]: 45000 }, 3600]]);
    assert.ok(huge.lost[FLOWER] > 30000, 'a made-up field does not stand');
  });

  it("gardens leave the day's room for machines and crafting alone", () => {
    const [, r] = play({ [SEED]: 100 }, [[{}, 0], [{ [FLOWER]: 900 }, 3600]]);
    const day = Object.fromEntries(r.rows.filter(([k]) => k === 'xfday').map(([, ref, n]) => [ref, n]));
    assert.equal(day.surplus, undefined);
    assert.equal(day.garden, 100 * (9 * 59 - 30));
  });
});
