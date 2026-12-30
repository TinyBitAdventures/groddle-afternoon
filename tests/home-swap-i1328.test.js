/**
 * I1328 (Austin 2026-12-30), two players swap homes (js/home-swap.js, features/home-swap-feature.js; at the site
 * src/HomeSwap.php). What is held here, against a real database: both say yes to the same terms; the swap is one step
 * that happens whole or not at all, whoever asks twice, sells, or answers at the same moment; nobody ends with two
 * homes or none; each pays the movers once and gains nothing on a resale.
 *
 * Run: node --test tests/home-swap-i1328.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

function mysql() {
  const env = process.env.GRODDLE_TEST_MYSQL;
  if (env) {
    const [host, user, pass] = env.split(',');
    return { host, user, pass: pass || '' };
  }
  let text;
  try { text = readFileSync(join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php'), 'utf8'); } catch { return null; }
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site (HomeSwap, a real database)', { skip: skipDb }, () => {
  const lots = (...rows) => rows.map(([lot, extra]) => ({ lot, x: lot, y: 0, sprite: 'door', ...extra }));
  const TOWER = 'GAPTTEST000FLR1';
  const TOWER2 = 'GAPTTEST000FLR3';
  const TREES = 'GTRDW1100BLOCK1';
  const MODEL = 'GMDTEST00000001';
  const STREETS = {
    GQRTEST1100BLK1: { style: 'quarter', price: 4000, lots: lots([1105], [1115], [1125]) },
    [TOWER]: { style: 'apartment', price: 1500, lots: lots([110], [120], [130], [140], [150]) },
    [TOWER2]: { style: 'apartment', price: 1500, lots: lots([310], [320]) },
    GAPTTEST000FLR2: { style: 'apartment', price: 1500, soon: true, lots: lots([210]) },
    GQFTEST00000001: { style: 'apartment', price: 1500, single: true, lots: lots([101]) },
    GQFTEST00000002: { style: 'apartment', price: 1500, single: true, lots: lots([105]) },
    [TREES]: { style: 'treehouse', price: 2000, lots: lots([1105, { style: 'gf01' }], [1115, { style: 'gf02' }], [1125, { style: 'gf01' }]) },
    GTRTS1100BLOCK1: { style: 'treehouse', price: 2000, lots: lots([1105, { style: 'gf07' }]) },
    [MODEL]: { style: 'normal', kind: 'model', layout: 'alakol-large', price: 60000, lots: lots([505], [515]) },
    GMDTEST00000002: { style: 'normal', kind: 'model', layout: 'alakol-medium', price: 40000, lots: lots([505]) },
  };
  let tmp;
  let out;
  before(() => {
    tmp = mkdtempSync(join(tmpdir(), 'groddle-swap-'));
    mkdirSync(join(tmp, 'assets/streets'), { recursive: true });
    for (const [tsid, quarter] of Object.entries(STREETS)) writeFileSync(join(tmp, 'assets/streets', `${tsid}.json`), JSON.stringify({ label: tsid, quarter }));
    const res = spawnSync(PHP, [...phpArgs, join(import.meta.dirname, 'fixtures/quarter/home-swap.php'), engineDir, SITE_DIR, tmp, db.host, db.user, db.pass], { encoding: 'utf8', env: { ...process.env, SWAP_PHP_ARGS: JSON.stringify(phpArgs) } });
    if (res.status !== 0) throw new Error(`fixture failed: ${res.stdout}\n${res.stderr}`);
    out = JSON.parse(res.stdout);
    if (process.env.SWAP_SHOW) console.log(JSON.stringify(out, null, 1));
  });
  after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

  it('shows both homes and what each choice costs before anyone says yes, and never what was paid', () => {
    assert.deepEqual(out.look[0], { id: 8, name: 'Zz Bo' });
    assert.deepEqual(out.look[1], { street: TOWER2, lot: 310, kind: 'apartment', room: 2, size: 'apartment-tower' });
    assert.deepEqual(out.look[2], [['apartment', false, [['keep', 2000, ''], ['box', 1000, '']]], ['lot', true, [['box', 1000, '']]]]);
    assert.deepEqual(out.hears, [[false, 'Zz Ada', TOWER2, TOWER, 2000, 'keep']]);
    assert.deepEqual([out.hidesPaid, out.boxOnly], [false, ['box']]);
  });

  it('same size: only the addresses change; rooms, sign, keys and door setting stay, and both pay once', () => {
    assert.equal(out.twoPresses, true);
    assert.deepEqual(out.notTheirs, ['gone', 'gone', 'gone', 'changed'], 'only the one asked can say yes, and to what they were shown');
    assert.equal(out.before[2], true, 'an offer costs nothing');
    assert.equal(out.keep, 'ok');
    assert.deepEqual(out.after, [[`apartment:0@${TOWER2}#310 paid 9000`, 'lot:0@GQRTEST1100BLK1#1105 paid 4000'], [`apartment:2@${TOWER}#110 paid 1000`]]);
    assert.deepEqual(out.kept.map((r) => [Number(r.user_id), Number(r.show_name), r.claimed_at]), [[7, 0, '2026-12-01 10:00:00'], [8, 1, '2026-12-01 10:00:00']]);
    assert.deepEqual([out.spent, out.keys], [[2000, 2000], [true, true, 'locked']]);
    assert.deepEqual(out.again, [200, 2000, 2000], 'the yes asked again changes and costs nothing');
    assert.deepEqual(out.read, [['settled', TOWER, TOWER2, 2000], ['settled', TOWER2, TOWER], true]);
    assert.deepEqual([out.ledgerOps, out.seen], [[7, 8], [[], []]]);
  });

  it('any other pair is boxed up: a new room number each, keys and door setting along, no profit in the resale', () => {
    assert.equal(out.box, 'ok');
    // Ada's save still has a chair in apartment room 1, so that number is passed over.
    assert.deepEqual(out.boxAfter, [[`apartment:0@${TOWER}#110 paid 700`, `apartment:2@${TOWER}#120 paid 37501`], [`model:1@${MODEL}#505 paid 4000`], 1000, 1000]);
    assert.deepEqual(out.boxKeys, [false, true, 'open', 'knock']);
    assert.deepEqual(out.resale, [30000, 2000], 'what each of their own homes would have brought');
    assert.equal(out.paidFor, 0);
    assert.deepEqual(out.sameBox, ['ok', [`apartment:1@${TOWER}#120 paid 5000`], [`apartment:1@${TOWER}#110 paid 5000`]]);
  });

  it('each kind of home by its own rules', () => {
    assert.deepEqual(out.lots, [['keep'], 'ok', ['lot:0@GQRTEST1100BLK1#1115 paid 4000'], ['lot:0@GQRTEST1100BLK1#1105 paid 0'], { lot_name: 'Mossy Corner', home_house: out.lots[4].home_house }]);
    assert.equal(Number(out.lots[4].home_house), 1);
    assert.equal(out.trees[0], 'ok');
    assert.deepEqual(out.trees[1].map((r) => [Number(r.user_id), Number(r.lot), r.tree_style]), [[7, 1115, 'gf01'], [8, 1105, 'gf02']], 'each treehouse looks as it did');
    assert.deepEqual(out.trees[2], ['box'], 'hanging and Ground');
    assert.deepEqual(out.estates, [['box'], 'ok', [`model:1@${MODEL}#515 paid 5000`], [`model:3@${MODEL}#505 paid 5000`]]);
    assert.deepEqual(out.bog, [['keep look', 'box ok'], ['keep look_them', 'box ok']]);
    assert.deepEqual(out.bogLaid, ['keep ok', 'box ok']);
  });

  it('refuses with nothing changed', () => {
    assert.deepEqual(out.refused, {
      self: 'self', none: 'none', hidden: 'hidden', off: 'off', notATester: 'lab', askANonTester: 'off', lot: 'bad', notMine: 'mine', terms: 'changed',
      shape: 'shape', poor: 'currants', noSlot: 'slots', soon: 'closed', mode: 'bad', op: 'bad', blocked: 'blocked',
    });
    assert.equal(out.untouched, true);
    assert.deepEqual(out.moved, ['changed', [], ['void']]);
    assert.deepEqual(out.poorSince, ['currants_them', true, 1]);
    assert.deepEqual([out.blockedSince, out.offSince], ['blocked', 'off']);
    assert.equal(out.ended[0], 'gone');
    assert.deepEqual(out.ended[1], []);
    assert.ok(out.ended[2].includes('ended'));
    assert.deepEqual(out.no, ['ok', 'ok', 'gone', true, []]);
    assert.deepEqual(out.back, ['ok', 'gone', []]);
    assert.deepEqual([out.onePair, out.tended], [['keep'], ['tended', true]]);
  });

  it('undoes itself when it breaks halfway, and works the next time', () => {
    assert.deepEqual(out.broken, [true, true]);
    assert.equal(out.thenWorks[0], 'ok');
  });

  it('many answers at once: every home has one holder, nobody has two or none, and nobody pays twice', () => {
    for (const r of [...out.raceYes, ...out.raceTwo, ...out.raceSale]) assert.deepEqual(r.died, []);
    for (const r of out.raceYes) {
      assert.deepEqual([r.said, r.homes, r.each, r.spent], [['ok', 'ok', 'ok', 'ok'], 2, [1, 1, 0], [1000, 1000, 0]]);
    }
    for (const r of out.raceTwo) {
      assert.deepEqual([r.homes, r.each], [3, [1, 1, 1]], JSON.stringify(r));
      assert.ok(r.said.includes('ok') && r.said.every((s) => ['ok', 'changed', 'gone'].includes(s)), JSON.stringify(r));
      assert.equal(r.spent[0] + r.spent[1] + r.spent[2], 4000 * r.said.filter((s) => s === 'ok').length, JSON.stringify(r));
    }
    for (const r of out.raceSale) {
      const [swap, a, b] = r.said;
      const sold = [a, b].filter((s) => s === 'settled').length;
      assert.equal(r.homes, 2 - sold, JSON.stringify(r));
      if (swap === 'ok') assert.deepEqual(r.each.slice(0, 2).map((n) => n <= 1), [true, true]);
      else assert.ok(sold > 0 && ['changed', 'gone'].includes(swap), JSON.stringify(r));
    }
  });

  it('the pretend player is there on the development site only', () => {
    assert.deepEqual(out.pretendLive, [{ refused: 'Only on the development site.' }, 'groddle_no_route', false]);
    assert.deepEqual(out.pretend, ['Pretend Neighbour', ['apartment', 'lot', 'model', 'treehouse'], true]);
    assert.deepEqual(out.pretendYes, ['ok', ['settled'], true, true]);
    assert.deepEqual(out.pretendAsks, ['ok', [[false, 'Pretend Neighbour', 'box']]]);
  });
});
