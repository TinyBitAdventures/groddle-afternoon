/**
 * R70 (1): a settled give (a trade, gift, drop or street project contribution) leaves the ledger once,
 * when it settles. Until the save lists it as applied, the ledger's view of the save adds its goods
 * back (LedgerMath::view: a save written before it applied the give still holds them). A save that no
 * longer holds them has applied it: that part is no loss to pay for anything else, on any write.
 * groddle-afternoon-site src/LedgerMath.php check, run through the php CLI.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/ledger-gives-once.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skip = skipWithoutSite || !HAS_PHP;

/** Runs successive save writes through LedgerMath::check, each on the ledger the last one left. */
function writes(ledger, pending, saves, budget = 0) {
  const code = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    $e = Economy::shared();
    $ledger = ['items' => (array) $in['ledger']['items'], 'currants' => (int) $in['ledger']['currants']];
    $pending = array_map(static fn ($p) => ['trade' => $p['trade'], 'gave' => ['items' => (array) $p['gave']['items'], 'currants' => (int) $p['gave']['currants']], 'got' => ['items' => (array) $p['got']['items'], 'currants' => (int) $p['got']['currants']]], $in['pending']);
    $credited = ['base' => ['base' => 1], 'mark' => ['base' => 1, 'base905' => 1], 'level' => ['level' => 1]];
    $out = [];
    foreach ($in['saves'] as $s) {
      $state = ['player' => ['currants' => $s['currants'], 'level' => 1, 'xp' => 0], 'inventory' => (object) $s['inv'], 'systems' => ['features' => ['trade' => ['applied' => []]]]];
      $c = LedgerMath::check($ledger, $credited, $pending, ['playerState' => json_encode($state)], (float) $in['budget'], 50000.0, $e, null, fn () => 0, 1765000000);
      $ledger = $c['after'];
      $out[] = ['after' => $ledger, 'clamped' => $c['reconciled']['clamped'], 'budget' => $c['reconciled']['budget']];
    }
    echo json_encode($out);`;
  const out = execFileSync(PHP, ['-r', code], { input: JSON.stringify({ ledger, pending, saves, budget }) });
  return JSON.parse(String(out), (k, v) => (k === 'items' && Array.isArray(v) && !v.length ? {} : v));
}

const counts = (items, currants = 0) => ({ items, currants });

describe('R70: a settled give counts once against the save', { skip }, () => {
  it('currants given away pay for nothing the save shows afterwards, write after write', () => {
    // 1000 currants given (the ledger took them when it settled); the save shows planks instead.
    const pending = [{ trade: 't-1', gave: counts({}, 1000), got: counts({}) }];
    const r = writes(counts({}, 0), pending, [
      { currants: 0, inv: { plank: 200 } },
      { currants: 0, inv: { plank: 400 } },
      { currants: 0, inv: { plank: 600 } },
    ]);
    for (const w of r) assert.equal(w.after.items.plank ?? 0, 0, 'no planks stand without budget');
    assert.deepEqual(r.map((w) => w.clamped.items.plank), [200, 400, 600]);
  });

  it('an item given away pays for no currants the save shows afterwards', () => {
    const pending = [{ trade: 't-2', gave: counts({ plank: 100 }), got: counts({}) }];
    const r = writes(counts({}, 0), pending, [
      { currants: 500, inv: {} },
      { currants: 500, inv: {} },
    ]);
    for (const w of r) assert.equal(w.after.currants, 0);
    assert.deepEqual(r.map((w) => w.clamped.currants), [500, 500]);
  });

  it('a save that has not applied the give yet (it still holds the goods) changes nothing', () => {
    const pending = [{ trade: 't-3', gave: counts({ plank: 100 }, 50), got: counts({}) }];
    const [w] = writes(counts({ plank: 20 }, 10), pending, [{ currants: 60, inv: { plank: 120 } }]);
    assert.deepEqual(w.after, counts({ plank: 20 }, 10));
    assert.deepEqual(w.clamped, counts({}));
  });

  it('what the ledger held besides the give still pays for a write\'s gains (a sale)', () => {
    // The give is applied (its planks are gone); 20 of the ledger's own planks are sold for currants.
    const pending = [{ trade: 't-4', gave: counts({ plank: 100 }), got: counts({}) }];
    const [w] = writes(counts({ plank: 50 }, 0), pending, [{ currants: 40, inv: { plank: 30 } }]);
    assert.deepEqual(w.clamped, counts({}));
    assert.deepEqual(w.after, counts({ plank: 30 }, 40));
  });

  it('an honest gain within the budget still stands while a give waits', () => {
    const pending = [{ trade: 't-5', gave: counts({}, 1000), got: counts({}) }];
    const [w] = writes(counts({}, 0), pending, [{ currants: 0, inv: { plank: 10 } }], 500);
    assert.deepEqual(w.after.items, { plank: 10 });
    assert.deepEqual(w.clamped, counts({}));
  });
});
