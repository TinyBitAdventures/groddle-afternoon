/**
 * A dropped stack sent back to its dropper waits for their save however long they are away. The site moved the ledger
 * when the stack went back, but counted the return as in the pack after 24 hours (Ledger::PENDING_FOR), so a dropper
 * who came back later never got it: the 7-day return since shared drops, and a sold home's floor (the exploit review
 * of 2026-12-26). Goods out of a letter wait the same way (#1884, LedgerMail::isCollect).
 *
 * And LedgerDrop::withToolPoints writes out no more copies than the save lists and what comes, whatever count it claims.
 *
 * The site runs on a throwaway MariaDB database (tests/fixtures/drops/drop-return-waits.php), made-up players.
 *
 * Run: node --test tests/drop-return-waits.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { runDbFixture, skipDb } from './fixtures/mail-inbox/run.mjs';
import { PHP, phpSkip } from './php.js';
import { bindToolInventory, normalizeToolConditionState, toolCopies } from '../public/js/tools.js?v=bac66cf8';
import { APPLIED_KEEP } from '../public/js/trade.js?v=d251db76';

describe('a stack sent back to its dropper waits for their save', { skip: skipDb }, () => {
  let r;
  before(() => { r = runDbFixture(join(import.meta.dirname, 'fixtures/drops/drop-return-waits.php')); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    for (const c of Object.values(r.cases)) assert.deepEqual([c.drop, c.back], ['settled', 'settled']);
  });

  it('comes home an hour, a day or forty days later, once', () => {
    for (const k of ['hour', 'day', 'month']) {
      const c = r.cases[k];
      assert.equal(c.away.pack.plank, 6, k);
      assert.deepEqual([c.told.length, c.told[0][1], c.told[0][2]], [1, 'return', 4], `${k}: the page is told`);
      assert.deepEqual(c.write, { clamped: { items: [], currants: 0 }, same: true, stamped: false }, `${k}: a save that lacks it leaves it waiting`);
      assert.deepEqual([c.home.pack.plank, c.ledger, c.stamped, c.told2], [10, 10, true, 0], k);
      assert.deepEqual(c.twice, { same: true, changed: false }, k);
    }
  });

  it('a note comes with its words', () => {
    const c = r.cases.note;
    assert.deepEqual(c.away.notes, []);
    assert.equal(c.told[0][3], 'The key is under the mat');
    assert.deepEqual([c.home.pack.note, c.home.notes], [1, [['For Bo', 'The key is under the mat']]]);
    assert.deepEqual(c.twice, { same: true, changed: false });
  });

  it('one the game has put in the pack already is only marked, however late', () => {
    const c = r.cases.live;
    assert.equal(c.write.stamped, true);
    assert.deepEqual([c.home.pack.plank, c.ledger, c.told2], [10, 10, 0]);
    assert.deepEqual(c.twice, { same: true, changed: false });
  });

  it('a pickup whose answer never came waits as well', () => {
    const c = r.cases.pickup;
    assert.deepEqual([c.told[0][1], c.home.pack.plank, c.ledger, c.twice], ['pickup', 10, 10, { same: true, changed: false }]);
  });

  it('sixty at once: a load brings them all', () => {
    assert.deepEqual([r.many.away, r.many.home, r.many.again], [80, 200, false]);
  });
});

describe('the wear of what comes, whatever count the save claims (LedgerDrop::withToolPoints)', { skip: skipWithoutSite || phpSkip() }, () => {
  const LOAD = `spl_autoload_register(function ($c) { $f = ${JSON.stringify(SITE_DIR)} . '/src/' . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
  /** withToolPoints on a save holding `had` of a class whose row is `row`: the row after, the time and memory it took. */
  const put = (cls, row, had, points, n = 1, tag = null, tags = null) => JSON.parse(execFileSync(PHP, ['-d', 'memory_limit=96M', '-r', `${LOAD}
    [$cls, $row, $had, $points, $n, $tag, $tags] = json_decode(stream_get_contents(STDIN), true);
    $e = ['playerState' => json_encode(['inventory' => [$cls => $had], 'systems' => ['tools' => ['condition' => $row === null ? (object) [] : [$cls => $row]]]])];
    $t = microtime(true);
    $e = Groddle\\Minn\\LedgerDrop::withToolPoints($e, $cls, $points, $had, $n, $tag, $tags);
    echo json_encode(['row' => json_decode($e['playerState'], true)['systems']['tools']['condition'][$cls], 'ms' => 1000 * (microtime(true) - $t), 'mb' => memory_get_peak_usage() / 1048576]);`], { input: JSON.stringify([cls, row, had, points, n, tag, tags]), maxBuffer: 1 << 26 }).toString());

  it('two thousand million claimed: no more is written out than a pack ever held', () => {
    for (const [cls, row, tag] of [['pick', { copies: [45] }, null], ['pick', null, null], ['pick', { remaining: 0, broken: true }, null], ['npc_cubimal_chick', { copies: [0], tags: ['Alph'] }, 'Beta']]) {
      const r = put(cls, row, 2_000_000_000, 7, 1, tag);
      assert.ok(r.row.copies.length <= 1100, `${r.row.copies.length} copies`);
      assert.equal(r.row.copies.at(-1), 7);
      if (row?.copies) assert.equal(r.row.copies[0], row.copies[0]);
      if (tag) assert.deepEqual([r.row.tags.length, r.row.tags[0], r.row.tags.at(-1)], [r.row.copies.length, 'Alph', 'Beta']);
      assert.ok(r.ms < 100 && r.mb < 32, `${r.ms} ms, ${r.mb} MB`);
    }
    const many = put('pick', { copies: Array(3000).fill(9) }, 2_000_000_000, [1, 2], 1);
    assert.deepEqual([many.row.copies.slice(0, 3000), many.row.copies.slice(-2)], [Array(3000).fill(9), [1, 2]], 'every one it lists stays');
  });

  it('a pack as players have them is written out as before', () => {
    assert.deepEqual(put('pick', { copies: [45] }, 3, 7).row, { copies: [45, null, null, 7], remaining: 45, broken: false });
    assert.deepEqual(put('pick', { copies: [0, 4, 9] }, 2, 7, 2).row, { copies: [0, 4, 7, 7], remaining: 4, broken: false });
    assert.deepEqual(put('pick', null, 0, 7).row, { uses: 0, repairs: 0, copies: [7], remaining: 7, broken: false });
    assert.deepEqual(put('npc_cubimal_chick', { copies: [0], tags: ['Alph'] }, 2, [0], 1, null, ['Beta']).row, { copies: [0, null, 0], tags: ['Alph', null, 'Beta'], remaining: 0, broken: true });
    const game = put('pick', { copies: [45] }, 1000, 7).row;
    assert.deepEqual(game.copies, [45, ...Array(999).fill(null), 7]);
  });

  it('the game reads a list that stops early as new ones after it: nothing worn is lost', () => {
    const { row } = put('pick', { copies: [45] }, 3000, 7);
    const tools = bindToolInventory(normalizeToolConditionState({ condition: { pick: row } }), { pick: 3001 });
    const worn = toolCopies(tools, 'pick').map((c) => c.remaining);
    assert.equal(worn.length, 3001);
    assert.deepEqual(worn.filter((x) => x !== 100), [45, 7]);
  });
});
