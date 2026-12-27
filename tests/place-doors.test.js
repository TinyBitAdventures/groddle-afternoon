/**
 * Place doors (ours, Austin 2026-12-13: "With all of the extra livable spaces, it would be nice if each one
 * could be uniquely managed, whether locked or open"). Each of a player's own places, the house (every floor
 * and its back yard), the apartment and the treehouse, has its own door: Open (anyone not blocked comes in),
 * Knock (the default and the old rule: key holders in, others knock and the owner chooses) or Locked (key
 * holders only). The site keeps it (groddle-afternoon-site src/PlaceAccess.php, read by Neighbours for the
 * visit view, mayEnter and the pass), the realtime server holds to it at the door (groddle-afternoon-server
 * homes.go accessOf, home_access_tell; homes_access_test.go), and the Your places window sets it on each
 * place's card (game.js renderHomePanel, js/neighbours-mp.js placeDoorMarkup). Group halls keep their own
 * open house. Keys stay per place (a house key opens the house and the treehouse, an apartment key the
 * apartment); blocking beats every setting.
 *
 * Run: node --test tests/place-doors.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import {
  NEIGHBOURS_TEXT,
  PLACE_ACCESS_PLACES,
  PLACE_ACCESS_STATES,
  doorVerbs,
  normalizeHomeView,
  normalizePlaceAccess,
  outText,
  placeDoorControl,
  placeDoorMarkup,
  placeLockedText,
} from '../public/js/neighbours-mp.js?v=c35b5c41';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('the door control on each place\'s card (js/neighbours-mp.js, game.js renderHomePanel)', () => {
  const state = normalizePlaceAccess({ access: { house: 'open', apartment: 'locked', treehouse: 'nonsense' }, places: { house: true, apartment: true, treehouse: true } });

  it('reads the site\'s answer, knock wherever it says nothing good', () => {
    assert.deepEqual(state.access, { house: 'open', apartment: 'locked', treehouse: 'knock' });
    assert.deepEqual(normalizePlaceAccess({}), { access: { house: 'knock', apartment: 'knock', treehouse: 'knock' }, places: { house: false, apartment: false, treehouse: false } });
    assert.equal(normalizePlaceAccess(null), null);
    assert.deepEqual(PLACE_ACCESS_STATES, ['open', 'knock', 'locked']);
    assert.deepEqual(PLACE_ACCESS_PLACES, ['house', 'apartment', 'treehouse']);
  });

  it('gives a held place three choices with the one in force pressed; a hall, a place not held, or no answer gets none', () => {
    const c = placeDoorControl('apartment', state);
    assert.equal(c.label, 'Who can come into your apartment');
    assert.deepEqual(c.options.map((o) => [o.value, o.label, o.on]), [['open', 'Open', false], ['knock', 'Knock', false], ['locked', 'Locked', true]]);
    assert.equal(c.options[0].tip, "Open: anyone you don't block can come into your apartment, even while you're away.");
    assert.equal(c.options[1].tip, 'Knock: key holders come into your apartment. Others knock and you choose.');
    assert.equal(c.options[2].tip, 'Locked: only key holders can come into your apartment.');
    assert.equal(placeDoorControl('hall', state), null);
    assert.equal(placeDoorControl('treehouse', { ...state, places: { ...state.places, treehouse: false } }), null);
    assert.equal(placeDoorControl('house', null), null);
  });

  it('draws a radio group of three buttons for game.js to put under the card', () => {
    const html = placeDoorMarkup('house', state);
    assert.match(html, /^<div class="home-place-door" role="radiogroup" aria-label="Who can come into your house" data-place-door="house">/);
    assert.equal((html.match(/<button type="button" class="home-door-opt/g) || []).length, 3);
    assert.match(html, /class="home-door-opt is-on" role="radio" aria-checked="true" data-door-value="open"/);
    assert.match(html, /title="Open: anyone you don&#39;t block can come into your house, even while you&#39;re away."/);
    assert.equal(placeDoorMarkup('hall', state), '');
    for (const text of [html, ...PLACE_ACCESS_STATES.map((s) => placeDoorControl('house', state).options.find((o) => o.value === s).tip)]) assert.doesNotMatch(text, /—/, 'no em-dashes');
  });

  it('is wired into the Your places window in multiplayer only, with the house card as the house', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /const doors = engine\.mode === 'multiplayer' \? features\.query\('placeAccess', engine\) : null;/);
    assert.match(game, /const door = p\.abode \? \(p\.door \? placeDoorMarkup\(p\.door, doors\) : ''\) : placeDoorMarkup\(p\.id === 'home' \? 'house' : p\.id, doors\);/);
    assert.match(game, /\$\{card\}\$\{door\}/);
    assert.match(game, /features\.query\('setPlaceAccess', group\.dataset\.placeDoor, button\.dataset\.doorValue, engine\)/);
    const feature = readFileSync(join(root, 'public/js/features/neighbours-mp-feature.js'), 'utf8');
    assert.match(feature, /client\.send\('home_access_tell', \{ token: answer\.told \}\)/, 'a change is told to the realtime server');
  });
});

describe('what a visitor reads at each door (js/neighbours-mp.js)', () => {
  it('walks through an open door, says each place\'s own locked line, and why they were walked out', () => {
    assert.equal(doorVerbs({ open: true, ownerName: 'Ada' })[0].id, 'enter');
    assert.equal(doorVerbs({ ownerName: 'Ada' })[0].id, 'knock');
    assert.equal(placeLockedText('house'), 'That house is locked.');
    assert.equal(placeLockedText('apartment'), 'That apartment is locked.');
    assert.equal(placeLockedText('treehouse'), 'That treehouse is locked.');
    assert.equal(outText('locked', 'Ada', 'apartment'), 'Ada locked their apartment, so you are outside again.');
    assert.deepEqual(['apartment', 'treehouse', 'model'].map((kind) => outText('gone', 'Ada', kind)), ['apartment', 'treehouse', 'model home'].map((home) => `Ada gave up their ${home}, so you are outside again.`));
    assert.equal(NEIGHBOURS_TEXT.outLocked('', 'house'), 'The owner locked their house, so you are outside again.');
  });

  it('keeps each place\'s setting from the visit view, knock from a site that sends none', () => {
    const base = { owner: { id: 7, name: 'Ada' }, home: { owned: true } };
    assert.deepEqual(normalizeHomeView(base).access, { house: 'knock', apartment: 'knock', treehouse: 'knock' });
    assert.deepEqual(normalizeHomeView({ ...base, access: { house: 'open', treehouse: 'locked' } }).access, { house: 'open', apartment: 'knock', treehouse: 'locked' });
  });

  it('says the same locked lines as the realtime server', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
    const go = readFileSync(serverPath('homes.go'), 'utf8');
    // homeLockedText: the house's line with the table's noun for the kind in its place (homeNounText).
    const line = /homeTextLocked\s+= "([^"]+)"/.exec(go)[1];
    assert.match(go, /func homeLockedText\(place string\) string \{ return homeNounText\(homeTextLocked, place\) \}/);
    assert.match(go, /return strings\.Replace\(text, "house", k\.Noun, 1\)/);
    const { kinds } = JSON.parse(readFileSync(serverPath('data', 'home-kinds.json'), 'utf8'));
    for (const [kind, k] of Object.entries(kinds)) assert.equal(placeLockedText(k.firstRoom ? `${kind}:${k.firstRoom}` : kind), line.replace('house', k.noun), kind);
    assert.deepEqual(Object.keys(kinds).filter((kind) => !kinds[kind].firstRoom), [...PLACE_ACCESS_PLACES]);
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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site keeps and enforces each place\'s door (src/PlaceAccess.php, src/Neighbours.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(root, 'tests/fixtures/place-doors/place-doors.php'), engineDir, SITE_DIR, join(root, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_doors_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('starts every place at knock, so a player with today\'s rules sees the same access everywhere', () => {
    const knock = { house: 'knock', apartment: 'knock', treehouse: 'knock' };
    assert.deepEqual(r.before.ada, { access: knock, places: { house: true, apartment: true, treehouse: true } });
    assert.deepEqual(r.before.bo.places, { house: true, apartment: false, treehouse: false });
    assert.deepEqual(r.before.rows, []);
    // The old rule: a stranger sees no inside, a let-in at the apartment's door its inside only, the house's key the house and the treehouse.
    assert.deepEqual([r.before.boVisit.house, r.before.boVisit.apartment, r.before.boVisit.treehouse], [false, false, false]);
    assert.deepEqual([r.before.boLetIn.house, r.before.boLetIn.apartment, r.before.boLetIn.treehouse], [false, true, false]);
    assert.deepEqual([r.before.cyVisit.house, r.before.cyVisit.apartment, r.before.cyVisit.treehouse], [true, false, true]);
    assert.equal(r.before.boVisit.acc, null, 'a pass with every place knock reads as passes did before');
    assert.deepEqual([r.before.boMay, r.before.cyMay], [false, true]);
  });

  it('stores each place on its own and tells the realtime server', () => {
    assert.deepEqual(r.openHouse.access, { house: 'open', apartment: 'knock', treehouse: 'knock' });
    assert.equal(r.openHouse.text, "Your house is open. Anyone you don't block can come in.");
    assert.equal(r.lockApt.text, 'Your apartment is locked. Only key holders can come in.');
    assert.deepEqual({ k: r.openHouse.told.k, sub: r.openHouse.told.sub, at: r.openHouse.told.at, v: r.openHouse.told.v }, { k: 'home_access', sub: 7, at: 'house', v: 'open' });
    assert.ok(r.openHouse.told.n && r.openHouse.told.exp - r.openHouse.told.iat === 120);
    assert.deepEqual(r.after.ada, { house: 'open', apartment: 'locked', treehouse: 'open' });
    assert.deepEqual(r.after.rows.map((x) => [x.place, x.access]), [['apartment', 'locked'], ['house', 'open'], ['treehouse', 'open']]);
  });

  it('shows the inside of an open place to anyone not blocked, and nothing of a locked one but to its keys', () => {
    assert.deepEqual([r.after.boVisit.house, r.after.boVisit.apartment, r.after.boVisit.treehouse], [true, false, true]);
    assert.deepEqual(r.after.boVisit.acc, { house: 'open', apartment: 'locked', treehouse: 'open' }, 'the pass carries the places not knock');
    assert.equal(r.after.boLetInApt.apartment, false, 'a let-in opens no locked apartment');
    assert.equal(r.after.boMay, true, 'the open house\'s back yard and machines too (mayEnter)');
    assert.equal(r.after.diVisit, 'groddle_home_blocked: You are blocked by that player.', 'blocking beats an open door');
    assert.equal(r.after.diMay, false);
    assert.deepEqual([r.lockedHouse.boLetIn.house, r.lockedHouse.boMayLetIn], [false, false], 'a let-in opens no locked house');
    assert.deepEqual([r.lockedHouse.cyVisit.house, r.lockedHouse.cyVisit.treehouse, r.lockedHouse.cyMay], [true, true, true], 'the house\'s key still opens it (and the treehouse)');
  });

  it('goes back to the old rule with knock, keeping no row', () => {
    assert.deepEqual(r.backToKnock.rows, []);
    assert.equal(r.backToKnock.boVisit.house, false);
    assert.equal(r.backToKnock.boLetIn.house, true);
  });

  it('refuses a place you don\'t hold and anything but the three settings; giving a place up forgets it', () => {
    assert.equal(r.refusals.boApt, "groddle_access_place: You don't have that place.");
    assert.match(r.refusals.badValue, /^groddle_access_bad: Choose Open, Knock or Locked/);
    assert.match(r.refusals.badPlace, /^groddle_access_bad/);
    assert.equal(r.forgot, 'knock');
  });
});

describe('place doors across the repos', { skip: !HAS_SITE && 'no groddle-afternoon-site checkout' }, () => {
  it('declares its table additively and forgets a given-up place\'s door', () => {
    const tables = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8')).tables;
    assert.deepEqual(tables.groddle_place_access, ['user_id bigint(20) unsigned NOT NULL', 'place varchar(16) NOT NULL', 'access varchar(8) NOT NULL', 'updated_at datetime NOT NULL', 'PRIMARY KEY  (user_id,place)']);
    assert.match(readFileSync(sitePath('src/Quarter.php'), 'utf8'), /if \(!\$stillHasKind && in_array\(\$mineKind, \[Neighbours::PLACE_APARTMENT, Neighbours::PLACE_TREEHOUSE\], true\)\) \{\s*PlaceAccess::forget\(\$db, \$id, \$mineKind\);/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new PlaceAccess\(\$minn\)/);
    assert.ok(existsSync(join(SITE_DIR, 'src/PlaceAccess.php')));
  });
});
