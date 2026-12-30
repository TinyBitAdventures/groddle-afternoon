/**
 * I1307: a paid style on every piece like it in a room, on the site: priced there, all or none, paid once. A
 * throwaway database, never the site's tables.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-piece-style-i1307.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');

/** The database to make the throwaway one on: GRODDLE_TEST_MYSQL, else the local groddle.localhost's wp-config. */
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const minn = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(minn, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I1307 online: the site prices it and takes it in one step (HomePieceStyle)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-pieces/style-i1307.php'), minn, SITE_DIR, db.host, db.user, db.pass, join(root, 'public')], { timeout: 90000 }).toString());
  });
  const why = (s) => `groddle_style_${s}`;
  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.equal(r.price, 5000);
  });
  it('refuses a wrong price, pieces that changed and a short purse, and writes nothing then', () => {
    assert.deepEqual(r.refused, {
      cheaper: why('price'), free: why('price'), dearer: why('price'), worn: why('gone'), gone: why('gone'), 'other class': why('gone'), 'free style': why('price'), 'hidden style': why('price'),
      'other window': why('elsewhere'), 'no floor': why('gone'), 'no room': why('gone'), nonsense: why('gone'), 'no pieces': why('invalid'), 'bad op': why('invalid'), short: why('short'),
    });
    assert.equal(r.unwritten, true);
  });
  it('changes them all together, and a piece that had the style pays nothing', () => {
    assert.deepEqual([r.first.http, r.first.status, r.first.cost, r.first.ids], [200, 'styled', r.price * 3, [1, 2, 3, 5]]);
    assert.equal(r.afterFirst.purse, r.price * 5 + 7);
    assert.deepEqual(r.afterFirst.styles, ['215', '215', '215', '215', '215', '']);
    assert.equal(r.afterFirst.history.length, 3);
    assert.deepEqual(r.afterFirst.display, { classTsid: 'cherry', count: 9 });
  });
  it('asked again it answers the same and takes nothing more', () => {
    assert.deepEqual(r.again, { ...r.first, again: true });
    assert.deepEqual([r.reused, r.newOp], [why('gone'), why('gone')]);
    assert.deepEqual(r.afterAgain, { purse: r.afterFirst.purse, version: r.afterFirst.version, ops: 1 });
  });
  it('the page\'s next write lowers the ledger by the price once; undone and chosen again it is free', () => {
    assert.equal(r.write, 200);
    assert.equal(r.ledger, r.price * 5 + 7);
    assert.equal(r.repaid, why('price'));
    assert.deepEqual([r.redo.status, r.redo.cost, r.purseAfterRedo], ['styled', 0, r.price * 5 + 7]);
  });
  it('knows every kind of room, and touches only that one', () => {
    assert.deepEqual(r.rooms, { 'house:1': 'styled', 'tower:0': 'styled', apartment: 'styled', 'model:1': 'styled' });
    assert.deepEqual(r.roomStyles, ['215', '', '215', '215', '215']);
    assert.equal(r.purseEnd, 7);
  });
});
