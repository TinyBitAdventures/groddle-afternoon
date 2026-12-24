/**
 * Apartment keys (Austin 2026-11-30, research/apartments-2026-11-30.md "Keys"): Glitch kept each
 * location's own keys (locations/inc_acl_keys.js acl_keys_player_has_key), so a house key opens the
 * house and an apartment key the apartment. This runs the site's side on a throwaway database
 * (tests/fixtures/apartment-keys/apartment-keys.php): keys by place (groddle_house_keys,
 * groddle_apartment_keys), the limits (config_prod.js:48-49: per place for giving, one keyring for holding), a key-holder at a cabinet in
 * the apartment (bag_cabinet_crap_2_3.js isOwner 88-96), the balcony's gardens tended by the
 * apartment's key (main.js doGardenAction 6513-6518), and giving the apartment up clearing its keys
 * (inc_pols.js 161). Without the site, the engine, php or a database it skips.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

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

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('apartment keys at the site (Neighbours, LedgerBoxes, HomeTending)', { skip }, () => {
  let r;
  before(() => {
    const out = execFileSync(PHP, [join(root, 'tests/fixtures/apartment-keys/apartment-keys.php'), engine, SITE_DIR, 'run', db.host, db.user, db.pass], { timeout: 90000 }).toString();
    r = JSON.parse(out);
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_aptkeys_[0-9a-f]{8}$/);
    assert.equal(r.droppedDb, true);
  });

  it('keeps keys by place: an apartment key is no house key, and the other way round', () => {
    assert.deepEqual(r.hasApartment, { 7: true, 9: false });
    assert.deepEqual(r.grant, { apt: false, house: false, aptAgain: true });
    assert.equal(r.noApartment, "groddle_key_no_apartment: You can't give out keys because you don't have an apartment!");
    assert.match(r.badPlace, /^groddle_key_place/);
    assert.deepEqual(r.places, ['house', 'house', 'apartment', 'treehouse:2']);
    assert.deepEqual(r.keyIn, { aptHolderApt: true, aptHolderHouse: false, houseHolderHouse: true, houseHolderApt: false });
    assert.deepEqual(r.ownerRows.given.map((k) => [k.name, k.place]), [['Cy', 'house'], ['Bo', 'apartment']], 'newest first, each naming its place');
    assert.deepEqual(r.ownerRows.received, []);
    assert.deepEqual(r.holderRows.received.map((k) => [k.id, k.name, k.place]), [[7, 'Ada', 'apartment']]);
  });

  it('holds Glitch\'s key limits per place', () => {
    assert.equal(r.limits.aptFull, "groddle_key_apartment_full: You've already given out the maximum number of keys for your apartment.");
    assert.equal(r.limits.houseOpen, null, 'a full apartment keyring leaves the house\'s open');
  });

  it('counts one keyring across the house and the apartment, as Glitch\'s acl_keys_count_received', () => {
    assert.equal(r.ring.count, 100);
    const full = 'groddle_key_ring_full: They already have too many keys on their keyring!';
    assert.equal(r.ring.aptAfterHouses, full, '100 house keys leave no room for an apartment key');
    assert.equal(r.ring.houseAfterApts, full, '100 apartment keys leave no room for a house key');
    assert.equal(r.ring.roomAgain, null);
  });

  it('opens the apartment\'s cabinet to its key-holder only, standing for the apartment\'s uid', () => {
    assert.equal(r.uids.apt, 100000005);
    assert.deepEqual(r.uids.place, { tower: null, apartment: true, id: 5 });
    assert.deepEqual(r.uids.house, { tower: null, apartment: false, id: 5 });
    assert.deepEqual(r.rows, { apt: 'bag_cabinet_crap_2_3', house: 'bag_furniture_cabinet' });
    assert.equal(r.cabinet.aptHolderTakesApt.status, 'settled', JSON.stringify(r.cabinet.aptHolderTakesApt));
    assert.equal(r.cabinet.aptHolderTakesApt.n, 2);
    assert.equal(r.aptHolderApples, 2);
    for (const k of ['aptHolderAtHouse', 'houseHolderAtApt']) assert.equal(r.cabinet[k].why, 'key', k);
    assert.equal(r.cabinet.houseHolderAtHouse.status, 'settled');
    assert.deepEqual(r.aptCabinetCaughtUp?.[0], { classTsid: 'apple', count: 1 }, 'the owner\'s save loses the apples from the apartment\'s cabinet');
    assert.deepEqual(r.houseCabinetCaughtUp?.[0], { classTsid: 'plum', count: 1 });
  });

  it('lets the apartment\'s key tend the balcony\'s gardens, and only it', () => {
    assert.deepEqual(r.mayTend, { balconyAptKey: true, balconyHouseKey: false, backAptKey: false, backHouseKey: true, street: true });
    assert.equal(r.act.yard, 'balcony');
    assert.equal(r.balconyWatered, true, 'a waiting act reaches the balcony\'s garden (homes.apartment.balcony)');
  });

  it('giving the apartment up clears its keys; the house\'s stay; a revoke is per place', () => {
    assert.equal(r.dropped, 1);
    assert.deepEqual(r.afterGiveUp.given.map((k) => [k.name, k.place]), [['Cy', 'house']]);
    assert.deepEqual(r.revoke, { houseKeyOfAptHolder: false, aptKey: true, again: false });
  });
});

describe('apartment keys across the repos', { skip: skipWithoutSite }, () => {
  it('the site declares the apartment keys table additively and names the place in its proofs and passes', () => {
    const manifest = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    assert.deepEqual(manifest.tables.groddle_apartment_keys, manifest.tables.groddle_house_keys, 'the same shape as the house keys');
    const php = readFileSync(sitePath('src/Neighbours.php'), 'utf8');
    assert.match(php, /'house_key', 'sub' => \$owner, 'to' => \$holder, 'on' => \$on \? 1 : 0, 'at' => \$place/);
    assert.match(php, /'at' => \$place, 'one' => \$one \? 1 : 0/, 'one home, or an older game\'s kind (I772, tests/home-keys-i772.test.js)');
    assert.match(php, /'aptKey' => self::keysAll\(\$keys, \$held, self::PLACE_APARTMENT\) \? 1 : 0, 'keys' => \$keys/);
    assert.match(php, /\$apartment = PlaceAccess::opens\(\$access\[self::PLACE_APARTMENT\], \$aptKey, \$letIn === self::PLACE_APARTMENT\);/, 'an apartment key sees inside the apartment (place doors: or an open one, tests/place-doors.test.js)');
    assert.match(readFileSync(sitePath('src/Quarter.php'), 'utf8'), /Neighbours::dropHomeKeys\(\$db, \$id, \$mineKind, \(int\) \$mine\['room'\]\);/);
  });
});
