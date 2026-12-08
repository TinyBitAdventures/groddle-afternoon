/**
 * calls1203 (Austin 2026-12-02, card sdbuntrade): a Storage Display Box filled with something that may
 * not trade (the Greeter Twig, untradeable since 2026-12-01) is no longer listed to visitors (G1353,
 * site 0589ada), but its owner's own box list still said it was selling: a price tag over it, "Stop
 * selling" and "Edit price" in its menu, "selling" in the site's GET homes/boxes. Now the owner sees it
 * as not for sale (it can't be traded), the same as visitors: no price tag, the pricer off with the
 * reason, the hover and the world label saying so, and the site's list marking it.
 * Site half on a throwaway database: tests/fixtures/home-storage/untradeable-box.php.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { SDB_CLASS, STORAGE_TEXT, sdbSelling, sdbVerbs, setSdbPrice } from '../public/js/home-storage.js?v=b05b3b5e';
import { sdbHoverLabel } from '../public/js/enter-chooser.js?v=05e46728';

const twigBox = () => ({ classTsid: SDB_CLASS, display: { classTsid: 'greeter_twig', count: 1, plural: 'Greeter Twigs' }, selling: true, price: 5 });
const appleBox = () => ({ classTsid: SDB_CLASS, display: { classTsid: 'apple', count: 2, plural: 'Apples' }, selling: true, price: 3 });

describe('calls1203: the owner sees an untradeable display box as not for sale', () => {
  it('a box of Greeter Twigs put on sale before the rule is not selling; an apple box still is', () => {
    assert.equal(sdbSelling(twigBox()), false);
    assert.equal(sdbSelling(appleBox()), true);
  });

  it("the owner's menu: no Stop or Edit price, the pricer off with the reason", () => {
    const verbs = sdbVerbs(twigBox(), { owner: true, online: true });
    const ids = verbs.map((v) => v.id);
    assert.ok(!ids.includes('sdb_stop') && !ids.includes('sdb_edit_price'), ids.join(','));
    const set = verbs.find((v) => v.id === 'sdb_set_price');
    assert.deepEqual([set.enabled, set.reason], [false, "Not for sale: Greeter Twigs can't be traded."]);
    assert.ok(sdbVerbs(appleBox(), { owner: true, online: true }).some((v) => v.id === 'sdb_stop'), 'the apple box sells as before');
  });

  it('a price for it is refused with the same words', () => {
    const r = setSdbPrice(twigBox(), 9);
    assert.deepEqual([r.ok, r.reason, r.msg], [false, 'untradeable', "Not for sale: Greeter Twigs can't be traded."]);
  });

  it('its hover and the world label say not for sale', () => {
    assert.equal(sdbHoverLabel({ name: 'Storage Display Box', count: 1, label: 'Greeter Twig', plural: 'Greeter Twigs', notForSale: true }), '1 Greeter Twig (in a Storage Display Box, not for sale)');
    assert.equal(STORAGE_TEXT.untradeable, 'Not for sale');
    const feature = readFileSync(join(GAME_DIR, 'public/js/features/home-storage-feature.js'), 'utf8');
    // #996: visitors see it as not for sale too.
    assert.match(feature, /isSdbClass\(row\.classTsid\) && sdbUntradeable\(row\)\) subtitle \+=/);
    assert.match(feature, /notForSale: sdbUntradeable\(row\)/);
  });
});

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
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!existsSync(join(SITE_DIR, 'src/LedgerBoxes.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe("calls1203: the site's list of the owner's boxes (LedgerBoxes::mine)", { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/home-storage/untradeable-box.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('the Twig box is not selling and marked untradeable; the apple box sells', () => {
    assert.equal(r.error, undefined, r.error);
    const twig = r.mine.find((b) => b.class === 'greeter_twig');
    const apple = r.mine.find((b) => b.class === 'apple');
    assert.deepEqual([twig.selling, twig.untradeable], [false, true]);
    assert.deepEqual([apple.selling, apple.untradeable], [true, undefined]);
  });
});
