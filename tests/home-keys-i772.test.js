/**
 * A key to one home (I772): a player can give a friend the key to one apartment or one treehouse and not the others.
 * Glitch kept each location's own keys (locations/inc_acl_keys.js acl_keys_player_has_key) and removed them all when
 * the place was sold (inc_pols.js 161). Before this one key opened every treehouse with the house, and one every
 * apartment: those keys were split into one for each home they opened (Neighbours::splitKeys).
 *
 * The site's half runs its real routes on a throwaway MariaDB database (tests/fixtures/home-keys/home-keys.php); the
 * game's half is js/neighbours-mp.js and js/home-keys.js. The realtime server's is homes_onekey_test.go beside it.
 *
 * Run: node --test tests/home-keys-i772.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const here = dirname(fileURLToPath(import.meta.url));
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
// In the environment, not the arguments: a failed run prints its command line.
const dbEnv = { ...process.env, KEYS_DB_HOST: db?.host || '', KEYS_DB_USER: db?.user || '', KEYS_DB_PASS: db?.pass || '' };
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli(getenv("KEYS_DB_HOST"), getenv("KEYS_DB_USER"), getenv("KEYS_DB_PASS")); exit($m->connect_errno ? 1 : 0);'], { env: dbEnv }).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const APT_FLOOR = 'GAPTTEST000FLR1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const STREETS = {
  [APT_FLOOR]: { label: 'Test Towers, floor 1', quarter: { style: 'apartment', price: 1500, lots: [110, 120, 130, 140].map((lot, i) => ({ lot, x: 100 + 100 * i, y: 0, sprite: 'door' })) } },
  [TREE_BLOCK]: { label: 'Doon Way Treehouses, 1100 block', quarter: { style: 'treehouse', price: 2000, lots: [1105, 1115, 1125].map((lot, i) => ({ lot, x: 100 + 300 * i, y: 0, sprite: 'door_asset_treehouse_01', style: `gf0${i + 1}` })) } },
};
const EVERY = { cy: ['house', 'treehouse', 'treehouse:1'], di: ['apartment', 'apartment:1'] };

describe('one key a home, at the site', { skip }, () => {
  let r;
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-homekeys-'));
    mkdirSync(join(dir, 'public/assets/streets'), { recursive: true });
    for (const [tsid, street] of Object.entries(STREETS)) writeFileSync(join(dir, `public/assets/streets/${tsid}.json`), JSON.stringify(street));
    r = JSON.parse(execFileSync(PHP, [join(here, 'fixtures/home-keys/home-keys.php'), engine, SITE_DIR, join(dir, 'public')], { timeout: 90000, env: dbEnv }).toString());
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a key from before opens exactly what it opened, before the split and after it', () => {
    for (const when of ['early', 'beforeSplit', 'afterSplit']) {
      const { cy, di, bo, boAtFy } = r[when].see;
      assert.deepEqual(cy.keys, EVERY.cy, when);
      assert.deepEqual(cy.pass, { key: 1, aptKey: 0, keys: EVERY.cy }, when);
      assert.deepEqual([cy.inside, cy.treehouse, cy.apartment, cy.rooms], [true, true, false, ['treehouse:1']], when);
      assert.deepEqual(di.keys, EVERY.di, when);
      assert.deepEqual(di.pass, { key: 0, aptKey: 1, keys: EVERY.di }, when);
      assert.deepEqual([di.inside, di.treehouse, di.apartment, di.rooms], [false, false, true, ['apartment:1']], when);
      assert.deepEqual([bo.keys, bo.rooms, bo.apartment], [[], [], false], when);
      assert.deepEqual([boAtFy.keys, boAtFy.rooms, boAtFy.apartment], [['apartment:1'], ['apartment:1'], false], `${when}: the first sold, the second kept`);
    }
  });

  it('the split waits for its table and for the room numbers, then runs once', () => {
    assert.equal(r.early.rows, 1);
    assert.deepEqual([r.early.give.http, r.early.give.code, r.early.house, r.early.back], [503, 'groddle_key_not_yet', 201, 200]);
    assert.equal(r.unnumbered, false);
    assert.deepEqual(r.beforeSplit.rows, { house: ['7 9'], apartment: ['7 10', '12 8'], homes: [] });
    assert.deepEqual(r.afterSplit.rows, { house: ['7 9'], apartment: ['7 10'], homes: ['0 0 split', '7 9 treehouse', '7 9 treehouse:1', '7 10 apartment:1', '12 8 apartment:1'] });
    assert.equal(r.again, true);
  });

  it('one home taken back from a key that opened them all leaves the others, and splitting again gives nothing back', () => {
    assert.deepEqual(r.takeOne, { at: 'treehouse', http: 200, told: { to: 9, on: 0, at: 'treehouse', one: 1 } });
    assert.deepEqual(r.takeSecond.told, { to: 10, on: 0, at: 'apartment:1', one: 1 });
    assert.deepEqual([r.takeAgain.http, r.takeAgain.text], [404, 'They do not have a key to your apartment.']);
    assert.deepEqual(r.afterTake.see.cy.keys, ['house', 'treehouse:1']);
    assert.deepEqual(r.afterTake.see.cy.pass, { key: 0, aptKey: 0, keys: ['house', 'treehouse:1'] }, 'a server from before opens nothing more than it may');
    assert.deepEqual(r.afterTake.see.di.keys, ['apartment']);
    assert.deepEqual(r.afterTake.see.di.pass, { key: 0, aptKey: 0, keys: ['apartment'] });
    assert.deepEqual([r.afterTake.see.di.rooms, r.afterTake.see.cy.treehouse], [[], false]);
    assert.deepEqual(r.afterTake.rows.homes, ['0 0 split', '7 9 treehouse:1', '12 8 apartment:1']);
  });

  it('gives a key to the home named and to no other; a home not held is refused, whichever number is tried', () => {
    const g = r.give;
    assert.deepEqual(g.second, { at: 'apartment:1', http: 201, told: { to: 8, on: 1, at: 'apartment:1', one: 1 } });
    assert.equal(g.twice, 200);
    assert.deepEqual([g.unheld.http, g.unheldTree.http], [404, 404]);
    assert.equal(g.unheld.text, g.unheldTree.text);
    assert.equal(g.none.text, "You can't give out keys because you don't have a treehouse!");
    assert.equal(g.noneApt.text, "You can't give out keys because you don't have an apartment!");
    assert.equal(g.noHouse.text, "You can't give out keys because you don't have a house!");
    for (const bad of g.nonsense) assert.equal(bad.code, 'groddle_key_place');
    assert.equal(g.olderFy.at, 'apartment:1', 'an older game names the kind: the first apartment held');
    assert.equal(g.firstByName.http, 404);
    assert.deepEqual(g.olderHouse.told, { to: 10, on: 1, at: 'house', one: 1 }, 'the house alone, not its treehouses');
    assert.deepEqual(r.afterGive.bo.keys, ['apartment:1']);
    assert.deepEqual(r.afterGive.bo.pass, { key: 0, aptKey: 0, keys: ['apartment:1'] });
    assert.deepEqual(r.afterGive.di.keys, ['house', 'apartment']);
    assert.equal(r.afterGive.di.pass.key, 0);
    assert.equal(r.afterGive.di.treehouse, false);
  });

  it('cabinets, gardens go by that home\'s own key; a hidden name is its owner\'s alone (#2321)', () => {
    assert.deepEqual(r.cabinets, { boFirst: 403, boSecond: 200, cyTree: 403, cyTree1: 200, diTree1: 403 });
    assert.deepEqual(r.takes, { boSecond: 'settled', boFirst: 'key' });
    assert.deepEqual(r.tend, { boFirst: false, boSecond: true, diFirst: true, diSecond: false });
    assert.deepEqual(r.hiddenName, { cy: null, di: null });
  });

  it('keeps Glitch\'s limits: a hundred a home, a hundred on one keyring', () => {
    assert.deepEqual(r.full, [{ http: 400, code: 'groddle_key_treehouse_full', text: "You've already given out the maximum number of keys for your treehouse." }, 201]);
    assert.equal(r.ringFull.text, 'They already have too many keys on their keyring!');
  });

  it('keys end with the home: the next one with its number opens to nobody', () => {
    assert.deepEqual(r.sold, { status: 'settled', room: 1 });
    assert.deepEqual(r.afterSold.bo.keys, ['treehouse']);
    assert.equal(r.afterSold.rows.homes.some((x) => /^7 \d+ apartment:1$/.test(x)), false);
    assert.deepEqual(r.bought, { status: 'settled', room: 1 });
    assert.deepEqual([r.afterBought.bo.keys, r.afterBought.di.keys], [['treehouse'], ['house', 'apartment']]);
    assert.deepEqual([r.soldFirst.room ?? 0, r.afterFirst.di.keys], [0, ['house']]);
    assert.deepEqual(r.afterFirst.ada, { 'apartment:1': 130, treehouse: 1105, 'treehouse:1': 1115 });
  });

  it('says where each home is, and not where its owner hides their name', () => {
    assert.deepEqual(r.cyKeys.homeKeys.received.map(({ at, ...k }) => k), [
      { id: 7, name: 'Zz Ada', place: 'house' },
      { id: 7, name: 'Zz Ada', place: 'treehouse', street: TREE_BLOCK, lot: 1105 },
      { id: 7, name: 'Zz Ada', place: 'treehouse:1', hidden: true },
    ]);
    assert.deepEqual(r.adaKeys.homeKeys.given.map((k) => `${k.id} ${k.place}`), ['10 apartment', '10 apartment:1', '9 house', '9 treehouse', '9 treehouse:1']);
    assert.equal(r.adaKeys.homeKeys.given.some((k) => 'street' in k || 'hidden' in k), false);
    assert.deepEqual(r.adaKeys.homes, [
      { place: 'house' }, { place: 'apartment', street: APT_FLOOR, lot: 110, hidden: false }, { place: 'apartment:1', street: APT_FLOOR, lot: 120, hidden: false },
      { place: 'treehouse', street: TREE_BLOCK, lot: 1105, hidden: false }, { place: 'treehouse:1', street: TREE_BLOCK, lot: 1115, hidden: true },
    ]);
    assert.deepEqual(r.fyKeys.homes.map((h) => h.place), ['house', 'apartment:1']);
    assert.deepEqual(r.boKeys.homes, [{ place: 'house' }]);
    assert.deepEqual(r.gusKeys, { hasHouse: false, homes: [] });
  });

  it('an older game reads one row a player and kind, and its take back is all of them', () => {
    assert.deepEqual(r.cyKeys.received.map((k) => k.place), ['house']);
    assert.deepEqual(r.adaKeys.given.map((k) => [k.id, k.place]), [[10, 'apartment'], [9, 'house']]);
    assert.deepEqual(r.houseBack.told, { to: 9, on: 0, at: 'house', one: 1 });
    assert.deepEqual(r.afterHouse.cy.keys, ['treehouse', 'treehouse:1']);
    assert.deepEqual(r.afterHouse.cy.pass.key, 0);
    assert.deepEqual(r.afterHouse.older, [12], 'only the key to an apartment of another\'s: a treehouse\'s key alone is no house to visit');
    assert.deepEqual(r.afterHouse.given.map((k) => k.place), ['house'], 'the giver can still take it back');
    assert.deepEqual(r.olderBack.told, { to: 9, on: 0, at: 'house', one: 0 });
    assert.deepEqual(r.afterOlder.keys, []);
  });

  it('a block ends every key between two players', () => {
    assert.equal(r.blockedGive.http, 403);
    assert.deepEqual(r.blocked.cy, [12], 'the other player\'s key stays');
    assert.equal(JSON.stringify(r.blocked.rows).includes('7 9'), false);
  });
});

describe('one key a home, in the game (js/neighbours-mp.js, js/home-keys.js)', () => {
  const GT = 'GDOBRNDMU2V2Q34';
  const DW = 'GTRDW1200BLOCK1';
  let nmp;
  let hk;
  before(async () => {
    nmp = await import('../public/js/neighbours-mp.js?v=d139f866');
    hk = await import('../public/js/home-keys.js?v=357f73f7');
  });
  // The first apartment sold, a second and a third kept, two treehouses and a house on no lot.
  const mine = () => nmp.normalizeKeys({
    given: [], received: [], hasHouse: true, hasApartment: true,
    homes: [{ place: 'treehouse:1', street: DW, lot: 1225, hidden: true }, { place: 'apartment:2', street: GT, lot: 250 }, { place: 'house' }, { place: 'apartment:1', street: GT, lot: 240 }, { place: 'treehouse', street: DW, lot: 1215 }, { place: 'tower' }],
    homeKeys: { given: [{ id: 9, name: 'Bo', at: '', place: 'apartment:2' }], received: [{ id: 7, name: 'Ada', at: '', place: 'treehouse:1', street: DW, lot: 1235 }, { id: 8, name: 'Eve', at: '', place: 'apartment', hidden: true }] },
  });

  it('each home by its address, in order, with one name everywhere', () => {
    const keys = mine();
    assert.deepEqual(hk.keyHomes(keys).map((h) => [h.place, h.label, h.sub]), [
      ['house', 'Your house', ''],
      ['apartment:1', '240 Gregarious Towers', 'Apartment'], ['apartment:2', '250 Gregarious Towers', 'Apartment'],
      ['treehouse', '1215 Doon Way Treehouses', 'Treehouse'], ['treehouse:1', '1225 Doon Way Treehouses', 'Treehouse'],
    ]);
    assert.equal(hk.yourHome(keys, 'apartment:1'), 'your apartment at 240 Gregarious Towers');
    assert.equal(hk.yourHome(keys, 'house'), 'your house');
    assert.equal(hk.holdsHome(keys, 'apartment'), false, 'sold');
    assert.equal(hk.holdsHome(keys, 'apartment:1'), true);
    assert.deepEqual([hk.homeShown(keys, 'treehouse'), hk.homeShown(keys, 'apartment'), hk.homeShown(null, 'apartment')], ['treehouse', 'house', 'house']);
  });

  it('a key counts for its own home only, given and held', () => {
    const keys = mine();
    assert.deepEqual(nmp.keysGivenTo(keys, 'apartment:2').map((k) => k.id), [9]);
    assert.deepEqual(nmp.keysGivenTo(keys, 'apartment:1'), []);
    assert.deepEqual(nmp.keyCandidates([{ id: 9, name: 'Bo' }], keys, 'apartment:1').map((b) => b.id), [9]);
    assert.deepEqual(nmp.keyCandidates([{ id: 9, name: 'Bo' }], keys, 'apartment:2'), []);
    assert.deepEqual(['treehouse:1', 'treehouse', 'house'].map((p) => nmp.holdsKeyFrom(keys, 7, p)), [true, false, false]);
  });

  it('a friend\'s key says where; a home they keep private says only that', () => {
    const [ada, eve] = mine().received;
    assert.deepEqual(hk.receivedName(ada), { label: '1235 Doon Way Treehouses', sub: 'Treehouse' });
    assert.equal(hk.receivedWords(ada), 'A key to their treehouse, 1235 Doon Way Treehouses.');
    assert.equal(hk.receivedWords(eve), 'A key to their apartment. They keep its address private.');
    assert.equal(hk.receivedWords(hk.cleanHome({ place: 'apartment', street: '"><b>', lot: 3 })), 'A key to their apartment.');
  });

  it('a site from before: the house and the apartment, a treehouse by the house\'s key', () => {
    const keys = nmp.normalizeKeys({ given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'house' }], hasHouse: true, hasApartment: true });
    assert.deepEqual(hk.keyHomes(keys).map((h) => [h.place, h.label]), [['house', 'Your house'], ['apartment', 'Apartment']]);
    assert.equal(nmp.holdsKeyFrom(keys, 7, 'treehouse:1'), true);
    assert.equal(nmp.holdsKeyFrom(keys, 7, 'apartment'), false);
  });

  it('a visit holds the keys to where it is', () => {
    const answer = { owner: { id: 7, name: 'Ada' }, home: { owned: true }, key: true, aptKey: false, keys: ['house', 'apartment:1'] };
    const at = (place) => { const v = nmp.normalizeHomeView(answer, place); return [v.key, v.aptKey]; };
    assert.deepEqual(at(''), [true, false]);
    assert.deepEqual(at('apartment:1'), [true, true]);
    assert.deepEqual(at('apartment'), [true, false]);
    assert.deepEqual(at('treehouse'), [false, false], 'the house\'s key is no key to the treehouse now');
    const inTree = { room: 'treehouse', roomNo: 1 };
    assert.deepEqual(nmp.passKeys({ key: true, keys: ['treehouse:1'] }, inTree), { key: true, aptKey: false });
    assert.deepEqual(nmp.passKeys({ key: true, keys: ['house'] }, inTree), { key: false, aptKey: false });
    const flag = (msg, visit) => nmp.visitKeyFlag(msg, visit);
    assert.equal(flag({ at: 'house', place: 'treehouse:1' }, inTree), 'key');
    assert.equal(flag({ at: 'house', place: 'house' }, inTree), '', 'the house\'s, taken back while in the treehouse');
    assert.equal(flag({ at: 'apartment', place: 'apartment:1' }, { room: 'apartment', roomNo: 0 }), '');
    assert.equal(flag({ at: 'apartment', place: 'apartment:1' }, { room: 'apartment', roomNo: 1 }), 'aptKey');
    assert.equal(flag({ at: 'apartment' }, inTree), 'aptKey', 'a server from before names the kind');
  });
});
