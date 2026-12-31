/**
 * Model homes a player can own, the site's half (own-a-model-home, Austin 2026-12-26): groddle-afternoon-site
 * src/Quarter.php (kind "model": its slot, price, half back, rooms from 1, a deleted character's), src/Neighbours.php
 * (its keys, the visit, a budget a home), src/HomeRooms.php, src/HomeTending.php, src/HomeYard.php, src/LedgerBoxes.php,
 * src/PlaceAccess.php, src/HomesMap.php, src/HomesPages.php, src/PlayerHomes.php. The table of kinds itself:
 * home-kinds-site.test.js.
 *
 * The rules run through php -r; the routes on a throwaway MariaDB database (made-up streets and players, dropped at
 * the end), the races with PHP processes at the same moment.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/model-homes-site.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const LOAD = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
const run = (body, input = null) => JSON.parse(execFileSync(PHP, ['-d', 'memory_limit=1G', '-r', `${LOAD} use Groddle\\Minn\\{HomeKinds, HomeRooms, HomesMap, HomesPages, HomeYard, LedgerMath, Neighbours, PlaceAccess, PlayerHomes, Quarter}; $raw = stream_get_contents(STDIN); $in = json_decode($raw, true); $obj = json_decode($raw); ${body}`], { input: JSON.stringify(input), maxBuffer: 1 << 26 }).toString());

const DASH = /[–—]/;

describe('what a block sells and for how much (Quarter.php)', { skip: skipSite }, () => {
  it('quarter.kind says the kind; one the site does not know is none, never a lot', () => {
    const kinds = run('echo json_encode(array_map([Quarter::class, "kindOf"], $in));', [
      { quarter: { kind: 'model', style: 'normal' } }, { quarter: { kind: 'castle', style: 'normal' } }, { quarter: { kind: null } }, { quarter: { kind: ['model'] } },
      { quarter: { style: 'normal' } }, { quarter: { style: 'apartment' } }, { quarter: { style: 'treehouse' } }, null,
    ]);
    assert.deepEqual(kinds, ['model', null, null, null, 'lot', 'apartment', 'treehouse', 'lot']);
  });

  it('a price that is missing, not whole or too high is none, never 0', () => {
    const at = (price) => ({ quarter: { ...(price === undefined ? {} : { price }), lots: [{ lot: 1116 }] } });
    assert.deepEqual(run('echo json_encode(array_map(fn ($s) => Quarter::priceOf($s, 1116), $in));', [at(200000), at(250000), at(250001), at(undefined), at('200000'), at(1999.5), at(-1), at(null), at(true), null]), [200000, 250000, ...Array(8).fill(null)]);
    assert.equal(run('echo json_encode(Quarter::priceOf($in, 1116));', { quarter: { price: 200000, lots: [{ lot: 1116, price: 'free' }] } }), null, 'a lot\'s own price counts, a bad one too');
  });

  it('every block the game has today has a price and a kind, so nothing sold now is refused', () => {
    const dir = join(GAME_DIR, 'public/assets/streets');
    const blocks = readdirSync(dir).filter((f) => /^G[A-Z0-9]+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((s) => s.quarter?.lots?.length).map((s) => ({ quarter: s.quarter }));
    assert.ok(blocks.length >= 20);
    const r = run('echo json_encode(array_map(fn ($s) => [Quarter::kindOf($s), array_map(fn ($l) => Quarter::priceOf($s, $l), Quarter::lotsOf($s))], $in));', blocks);
    for (const [kind, prices] of r) assert.ok(kind !== null && prices.every((p) => p > 0), JSON.stringify([kind, prices]));
  });

  it('half back for a model home, 80% for the others', () => {
    assert.deepEqual(run('echo json_encode([Quarter::sellBack(200000, "model"), Quarter::sellBack(120000, "model"), Quarter::sellBack(3, "model"), Quarter::sellBack(0, "model"), Quarter::sellBack(4000), Quarter::sellBack(1500, "apartment"), Quarter::sellBack(2000, "treehouse")]);'), [100000, 60000, 1, 0, 3200, 1200, 1600]);
  });

  it('starter house + estates count as houses (3 abode kinds: house, apartment, treehouse), and refusal words fit', () => {
    const slots = (rows, bonus = 0) => { const s = run('echo json_encode(Quarter::slotSummary($in[0], $in[1]));', [rows, bonus]); return [s.counts, s.canClaim, s.bonusRemaining, s.totalCapacity]; };
    assert.deepEqual(slots([], 0), [{ lot: 1, apartment: 0, treehouse: 0 }, { lot: true, apartment: true, treehouse: true, model: false }, 0, 3]);
    assert.deepEqual(slots([{ kind: 'model' }], 1), [{ lot: 2, apartment: 0, treehouse: 0 }, { lot: true, apartment: true, treehouse: true, model: false }, 0, 4]);
    assert.deepEqual(slots(['model', 'lot', 'apartment'], 1), [{ lot: 2, apartment: 1, treehouse: 0 }, { lot: false, apartment: false, treehouse: true, model: false }, 0, 4]);
    assert.deepEqual(slots(['model', 'lot', 'model'], 3)[2], 1);
    const words = run('echo json_encode([Quarter::text("have", "model", "house"), Quarter::text("have", "model", "model"), Quarter::text("have", "lot", "lot"), Quarter::text("have", "lot"), Quarter::text("none", "model"), Quarter::TEXT_UNPRICED, Quarter::TEXT_NO_MOVE, Quarter::TEXT_WHICH_MODEL]);');
    assert.match(words[0], /You already have a house, so you'll need an extra abode slot/);
    assert.match(words[1], /You already own an estate, which/);
    assert.equal(words[2], words[3], 'a lot for a lot: as it was');
    for (const w of words) assert.doesNotMatch(w, DASH);
  });

  it('rooms are given from 1, the smallest free one, beside the other kinds\' own', () => {
    const rows = [{ kind: 'apartment', room: 0 }, { kind: 'apartment', room: 1 }, { kind: 'lot', room: 0 }];
    assert.deepEqual(run('echo json_encode([Quarter::roomFor($in, "model"), Quarter::roomFor([...$in, ["kind" => "model", "room" => 1]], "model"), Quarter::roomFor([...$in, ["kind" => "model", "room" => 2]], "model"), Quarter::roomFor($in, "apartment")]);', rows), [1, 2, 1, 2]);
    assert.equal(run('echo json_encode(Quarter::roomFor(array_map(fn ($n) => ["kind" => "model", "room" => $n], range(1, 99)), "model"));'), null);
  });
});

describe('a save keeps every model home (HomeRooms.php)', { skip: skipSite }, () => {
  const state = (homes) => JSON.stringify({ inventory: {}, systems: { features: { homes } } });
  const stored = (homes) => JSON.stringify({ kind: 'groddle-multiplayer', format: 1, entries: { playerState: state(homes) } });
  const carry = (raw, was) => run('echo json_encode(HomeRooms::carry(["playerState" => $in[0]], $in[1]));', [raw, was]).playerState;
  const homes = (raw) => JSON.parse(raw).systems.features.homes;
  const held = { modelRooms: { 1: { layout: 'alakol-large', placed: [{ id: 3 }] } } };

  it('a game that knows only today\'s rooms sends no modelRooms: the stored ones go on', () => {
    for (const sent of [{ apartmentRooms: {}, treehouseRooms: {} }, {}, { apartmentRooms: { 1: { placed: [] } }, treehouseRooms: {} }]) {
      const out = homes(carry(state(sent), stored({ ...held, apartmentRooms: { 2: { placed: [] } } })));
      assert.deepEqual(out.modelRooms, held.modelRooms);
      if ('apartmentRooms' in sent) assert.deepEqual(out.apartmentRooms, sent.apartmentRooms, 'what it did send is its own');
    }
  });

  it('none stored: byte for byte what came; {} is an emptied home', () => {
    const today = '{ "systems":{"features":{"homes":{"apartmentRooms":{},"treehouseRooms":{},"x":1.0}}}}';
    assert.equal(carry(today, stored({ apartmentRooms: {}, treehouseRooms: {} })), today);
    assert.equal(carry(today, ''), today);
    const all = state({ apartmentRooms: {}, treehouseRooms: {}, modelRooms: {} });
    assert.equal(carry(all, stored(held)), all);
  });

  it('only rooms from 1 to 99, a room that is none is the stored one', () => {
    assert.deepEqual(homes(carry(state({ modelRooms: { 0: {}, '01': {}, 100: {}, 1: 'no', 2: { placed: [] } } }), stored(held))).modelRooms, { 1: held.modelRooms[1], 2: { placed: [] } });
  });
});

describe('a visit has room for every home (Neighbours.php, row 26)', { skip: skipSite }, () => {
  // Built in PHP: a room of $n bytes or so.
  const BIG = 'function big($n) { return (object) ["placed" => [], "note" => str_repeat("x", $n)]; } function see($homes, $rooms) { $s = (object) ["systems" => (object) ["features" => (object) ["homes" => (object) $homes]]]; $v = Neighbours::forVisitor(["homes" => Neighbours::homesSlice($s)], true, true, true, array_map(fn ($r) => ["at" => implode(":", $r), "kind" => $r[0], "room" => $r[1]], $rooms))["homes"]; $o = []; foreach (["apartmentRooms", "treehouseRooms", "modelRooms"] as $k) foreach ((array) ($v->{$k} ?? []) as $n => $r) $o[] = "$k:$n"; return $o; }';

  it('one big home never pushes another out (they shared 1.5 MB)', () => {
    const r = run(`${BIG} echo json_encode(see(["apartmentRooms" => (object) ["1" => big(1400000)], "treehouseRooms" => (object) ["1" => big(1200000)], "modelRooms" => (object) ["1" => big(300000)]], [["apartment", 1], ["treehouse", 1], ["model", 1]]));`);
    assert.deepEqual(r, ['apartmentRooms:1', 'treehouseRooms:1', 'modelRooms:1']);
  });

  it('a home over its own 1.5 MB is left out alone; one a visitor may not enter counts for nothing', () => {
    const r = run(`${BIG} $h = ["apartmentRooms" => (object) ["1" => big(1600000), "2" => big(1000)], "modelRooms" => (object) ["1" => big(1400000), "2" => big(1400000), "3" => big(1400000), "4" => big(1400000)]]; echo json_encode([see($h, [["apartment", 1], ["apartment", 2]]), see($h, [["model", 4]]), see($h, [["model", 1], ["model", 2], ["model", 3], ["model", 4], ["apartment", 2]])]);`);
    assert.deepEqual(r[0], ['apartmentRooms:2']);
    assert.deepEqual(r[1], ['modelRooms:4']);
    assert.deepEqual(r[2], ['apartmentRooms:2', 'modelRooms:1', 'modelRooms:2'], 'all together stay under the 4 MB a whole save may hold');
  });

  it('the visit names a model home among its rooms only to who may enter, its lamps and Patches with it', () => {
    const held = [{ at: 'model:1', kind: 'model', room: 1, street: 'GM', lot: 1, layout: 'alakol-large', showName: false }, { at: 'model:2', kind: 'model', room: 2, street: 'GM', lot: 2, layout: 'alakol-large', showName: true }];
    const at = (access, keys, letIn) => run('echo json_encode(array_column(Neighbours::roomsFor($in[0], $in[1], $in[2], $in[3]), "at"));', [held, access, keys, letIn]);
    assert.deepEqual([at({}, ['house', 'model:2'], null), at({}, [], 'model:1'), at({}, ['house', 'apartment'], null), at({ 'model:1': 'open', 'model:2': 'locked' }, [], 'model:2')], [['model:2'], ['model:1'], [], ['model:1']]);
    assert.deepEqual(Object.keys(run('echo json_encode(Neighbours::accessShown($in[0], $in[1], []));', [{ house: 'knock', 'model:1': 'locked', 'model:2': 'locked' }, held])), ['house', 'model:2']);
    const lamp = { placed: [{ classTsid: 'furniture_floorlamp' }] };
    const save = { systems: { features: { homes: { decor: { placed: [] }, modelRooms: { 1: lamp, 2: { placed: [] } } } } } };
    assert.deepEqual(run('echo json_encode([Neighbours::lampOn($obj), Neighbours::lampOn($obj, 1, "model"), Neighbours::lampOn($obj, 2, "model"), Neighbours::lampOn($obj, 1)]);', save), [false, true, false, false], 'each home\'s own lamps');
  });
});

describe('the pages (HomesMap.php, HomesPages.php, PlayerHomes.php)', { skip: skipSite }, () => {
  const street = (label, quarter) => ({ label, file: `assets/streets/${label.includes('2100') ? 'GQRAM2100BLOCK1' : 'GQRAM1100BLOCK1'}.json`, quarter });
  const model = { kind: 'model', style: 'normal', label: 'Test Estates', price: 200000, layout: 'alakol-large', block: { x: 1, y: 1 }, lots: [{ lot: 1116, x: 10, sprite: 'model_front' }, { lot: 1138, x: 20, sprite: 'model_front' }] };
  const page = (quarter, rows = [], show = '') => run(`$p = HomesMap::placesFrom(['GQRAM1100BLOCK1' => $in[0]], fn () => $in[0]); $b = HomesMap::build($p, $in[1], 1766700000); echo json_encode(['kinds' => array_column($p['areas'], 'kind'), 'b' => $b, 'html' => ($b['areas'] ? HomesPages::models($b['areas'][0], true, '/') : '') . HomesPages::summary($b)]);`, [street('Test Estates, 1100 block', quarter), rows, show]);
  const row = { street: 'GQRAM1100BLOCK1', lot: 1116, claimed_at: '2025-12-25 00:00:00', home_house: 0, show_name: 1, lot_name: 'x', name: 'Zz Ada', listed: 1, barred: 0, slug: 'zz-ada', house: { chassis: 'bog' }, style: 'meadow' };

  it('a street of model homes is an area of its own, its houses the lots\' own, names by the owner\'s choice', () => {
    const r = page(model, [row]);
    assert.deepEqual(r.kinds, ['model']);
    assert.deepEqual(r.b.models, { claimed: 1, total: 2 });
    assert.deepEqual(r.b.lots, { claimed: 0, total: 0 }, 'not counted as Quarter lots');
    assert.deepEqual(r.b.areas[0].parts[0].lots[0].claim, { lotHouse: false, name: 'Zz Ada', slug: 'zz-ada', lotName: '', house: null });
    assert.match(r.html, /1 of 2 estates claimed/);
    assert.match(r.html, /200,000/);
    assert.match(r.html, /data-kind="estates">[\s\S]*1 of 2 taken<\/p>/);
    assert.doesNotMatch(page(model, [{ ...row, show_name: 0 }]).html, /Zz Ada|zz-ada/);
    assert.doesNotMatch(r.html, DASH);
  });

  it('with none open the page is as it was; a closed one sells nothing; an unknown kind is not shown', () => {
    const r = page({ ...model, kind: undefined, label: 'Test Quarter' });
    assert.deepEqual([r.kinds, 'models' in r.b], [['quarter'], false]);
    assert.doesNotMatch(r.html.split('homes-summary')[1], /[Mm]odel/);
    assert.match(page({ ...model, soon: true }).html, /Coming soon/);
    assert.doesNotMatch(page({ ...model, soon: true }).html, /200,000/);
    assert.deepEqual(page({ ...model, kind: 'castle' }).kinds, []);
  });

  it('they come first on the page, with their size by the number and one sentence on what they are', () => {
    const index = { GQRII1100BLOCK1: street('Aardvark Quarter, 1100 block', { style: 'normal', price: 4000, lots: model.lots }), GQRAM1100BLOCK1: street('Test Estates, 1100 block', model), GQRAM2100BLOCK1: street('Test Estates, 2100 block', { ...model, layout: 'alakol-medium' }) };
    index.GQRII1100BLOCK1.file = 'assets/streets/GQRII1100BLOCK1.json';
    const r = run('$p = HomesMap::placesFrom($in, fn ($f) => $in[basename($f, ".json")]); $b = HomesMap::build($p, [], 1766700000); echo json_encode([array_column($b["areas"], "kind"), array_column($b["areas"][0]["parts"], "size"), HomesPages::body($b, false), HomesPages::body($b, true)]);', index);
    assert.deepEqual([r[0], r[1]], [['model', 'quarter'], ['Large homes', 'Medium homes']]);
    assert.match(r[2], /1100 block, large homes[\s\S]*2100 block, medium homes/);
    assert.match(r[2], /Estates are big houses[^.]*counts as a house[^.]*extra abode slot[^.]*half its price\.<\/p>/);
    assert.doesNotMatch(r[2], /Not open yet|homes-waiting/);
    assert.doesNotMatch(r[2] + r[3], DASH);
  });

  it('the ones not open yet are Austin\'s local site\'s alone, and only the Homes page asks for them', () => {
    assert.deepEqual(run('echo json_encode(array_map([HomesMap::class, "isLocal"], $in));', ['groddle.localhost', 'omarchy.tail0.ts.net:9004', 'groddleafternoon.com', 'evil.com/x.localhost', 'localhost.evil.com', 'groddle.localhost.evil.com', '']), [true, true, false, false, false, false, false]);
    for (const f of readdirSync(join(SITE_DIR, 'src'))) {
      const src = readFileSync(join(SITE_DIR, 'src', f), 'utf8');
      if (f !== 'HomesMap.php') assert.doesNotMatch(src, /groddle_homes_preview_dir|PREVIEW_OPTION/, f);
      if (!['HomesMap.php', 'HomesPages.php'].includes(f)) assert.doesNotMatch(src, /withPreview/, f);
    }
  });

  it('a player\'s page has a card for it, the lot\'s own house', () => {
    const html = existsSync(join(engineDir, 'src/Minn/Html.php')) ? `require ${JSON.stringify(join(engineDir, 'src/Minn/Html.php'))};` : 'eval("namespace Minn; class Html { static function esc($s) { return htmlspecialchars($s); } static function attr($s) { return htmlspecialchars($s); } }");';
    const r = run(`${html} $p = HomesMap::placesFrom(['GQRAM1100BLOCK1' => $in[0]], fn () => $in[0]); $h = PlayerHomes::found($p, $in[1], false); echo json_encode([$h, PlayerHomes::where($h[0]), PlayerHomes::found($p, [['show_name' => 0] + $in[1][0]], false), PlayerHomes::section(['name' => 'Zz Ada', 'own' => false, 'house' => '', 'houseName' => '', 'tower' => null, 'towerName' => '', 'homes' => $h, 'links' => '', 'root' => '/nowhere'])]);`, [street('Test Estates, 1100 block', model), [{ ...row, kind: 'model' }]]);
    assert.deepEqual([r[0][0].kind, r[0][0].title, r[1], r[2]], ['model', 'Estate', 'Estate 1116, Test Estates, 1100 block', []]);
    assert.match(r[3], /model_front\.webp/);
  });
});

// —— The routes on a throwaway database ——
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
const skipDb = skipSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const LARGE = 'GTMLARGE1100B1';
const MEDIUM = 'GTMMEDIUM2100B';
const LOTS = 'GTMQUARTER1100';
const APTS = 'GTMTOWERSFLR1';
const TREES = 'GTMTREES1100B1';
const lots = (...n) => n.map((lot, i) => ({ lot, x: 100 + 100 * i, y: 0, sprite: 'front' }));
const STREETS = {
  [LARGE]: { quarter: { kind: 'model', style: 'normal', layout: 'alakol-large', price: 200000, lots: lots(1116, 1138, 1162, 1184) } },
  [MEDIUM]: { quarter: { kind: 'model', style: 'normal', layout: 'alakol-medium', price: 120000, lots: lots(2112, 2125, 2137, 2150) } },
  [LOTS]: { quarter: { style: 'normal', price: 4000, lots: lots(1105, 1115, 1125) } },
  [APTS]: { quarter: { style: 'apartment', price: 1500, lots: lots(110, 120, 130, 140, 150, 160) } },
  [TREES]: { quarter: { style: 'treehouse', price: 2000, lots: lots(1105, 1115, 1125, 1135) } },
  GTMNOPRICE1100: { quarter: { kind: 'model', layout: 'alakol-large', lots: lots(1101) } },
  GTMDEAR1100BL1: { quarter: { kind: 'model', layout: 'alakol-large', price: 250001, lots: lots(1101) } },
  GTMTEXT1100BL1: { quarter: { kind: 'model', layout: 'alakol-large', price: '200000', lots: lots(1101) } },
  GTMOLDLOT1100B: { quarter: { style: 'normal', lots: lots(1101) } },
  GTMCASTLE1100B: { quarter: { kind: 'castle', style: 'normal', price: 10, lots: lots(1101) } },
};

/**
 * Ada (7) owns; Bo (8) is a stranger, Cy (9) has her house's and apartment's keys, Di (10) her model home's, Eve (11) a
 * let-in. Fy (12) and Gil (13) race. Hal (14) is a second character of Ada's login, deleted; Ivy (15) another, brought
 * back in time. Jo (16) has a poor purse. Kit (17) has two of each kind and gives them up. The players are made up.
 */
const FIXTURE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\{Buddies, Characters, Economy, HomeTending, HomeYard, Ledger, LedgerBoxes, LedgerStarter, Logins, MultiplayerSave, Neighbours, PlaceAccess, Quarter, RealtimeTicket, ServiceCall};
use Minn\Auth\Capabilities;
use Minn\Content\{Reader, Site};
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\{Method, Request};
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const LARGE = '${LARGE}';
const MEDIUM = '${MEDIUM}';
const LOTS = '${LOTS}';
const APTS = '${APTS}';
const TREES = '${TREES}';
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve', 12 => 'Zz Fy', 13 => 'Zz Gil', 14 => 'Zz Hal', 15 => 'Zz Ivy', 16 => 'Zz Jo', 17 => 'Zz Kit'];

$name = $argv[7] ?? 'test_groddle_model_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
if (!isset($argv[7])) {
    $root->query("CREATE DATABASE ` + '`{$name}`' + String.raw`");
}
$conn = new mysqli($host, $user, $pass, $name);
$conn->set_charset('utf8mb4');
$db = new Db($conn, PREFIX);
$site = new Site($db);
$caps = null;
$seams = static function (int $as, Request $r) use ($db, $site, &$caps): Seams {
    $caps ??= Capabilities::fromDb($db);
    return new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
};
$call = static function (Request $r, Closure $work): array {
    try {
        $res = $work($r);
        return ['http' => $res->status] + (array) json_decode($res->body, true);
    } catch (RestError $e) {
        return ['http' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
    }
};
$signed = static function (string $route, array $body, Closure $work) use ($call): array {
    $json = (string) json_encode($body);
    $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
    $a = $call(new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test'), $work);
    return $a;
};
$ops = 0;
$op = static function () use (&$ops): string { return 'quarter-' . str_pad(dechex(++$ops), 16, '0', STR_PAD_LEFT); };
$claim = static fn (int $id, string $street, int $lot, ?string $as = null): array => array_diff_key($signed(Quarter::CLAIM, ['op' => $as ?? $op(), 'id' => $id, 'street' => $street, 'lot' => $lot], fn (Request $r) => (new Quarter($seams(0, $r)))->claimRoute($r)), ['lots' => 1]);
$release = static fn (int $id, array $more, ?string $as = null): array => array_diff_key($signed(Quarter::RELEASE, ['op' => $as ?? $op(), 'id' => $id] + $more, fn (Request $r) => (new Quarter($seams(0, $r)))->releaseRoute($r)), ['lots' => 1]);

if (isset($argv[7])) {
    // One of the racers: waits for the moment named, claims, says how it went.
    [, , , , , , , , $at, $id, $street, $lot, $as] = $argv;
    while (microtime(true) < (float) $at) {
        usleep(200);
    }
    echo json_encode($claim((int) $id, $street, (int) $lot, $as));
    exit;
}

$out = ['db' => $name];
try {
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $cab = static fn (int $id, string $what, int $n): array => ['placed' => [['id' => $id, 'classTsid' => 'bag_furniture_cabinet', 'slot' => 'floor', 'x' => 200, 'y' => 0, 'contents' => [['classTsid' => $what, 'count' => $n]]]]];
    $garden = static fn (): array => ['items' => [['id' => 1, 'protoClass' => 'proto_patch', 'rx' => 50]], 'gardens' => ['g1' => ['plots' => ['1-1' => ['state' => 'clean', 'wet' => false]]]]];
    $beasts = ['features' => ['animal-husbandry' => ['animals' => [['id' => 'a1', 'classId' => 'npc_chicken', 'x' => 400, 'state' => (object) []]]], 'patches' => ['plots' => ['patch:0' => ['stage' => 'seedling', 'seedling' => ['petted' => 0]]]]]];
    $homes = ['decor' => ['placed' => []], 'apartment' => $cab(5, 'apple', 3) + ['balcony' => $garden()], 'treehouse' => $cab(5, 'plum', 3) + ['yard' => $garden()],
        'modelRooms' => ['1' => $cab(5, 'cherry', 3) + ['layout' => 'alakol-large', 'yard' => $garden()], '2' => $cab(5, 'lime', 3) + ['layout' => 'alakol-medium', 'yard' => $garden()]]];
    $kit = ['decor' => ['placed' => []], 'apartment' => $cab(5, 'cherry', 3) + ['balcony' => $garden()], 'treehouse' => $cab(5, 'cherry', 3) + ['yard' => $garden()]];
    foreach (['apartmentRooms' => 'balcony', 'treehouseRooms' => 'yard', 'modelRooms' => 'yard'] as $k => $yardKey) {
        $kit[$k] = ['1' => $cab(5, 'cherry', 3) + [$yardKey => $garden()]];
    }
    $world = ['streets' => ['RH_HOME_MODEL_1' => $beasts, 'RH_HOME_MODEL_2' => $beasts, 'RH_HOME_TREE' => $beasts]];
    foreach (PLAYERS as $id => $char) {
        $state = ['inventory' => (object) [], 'player' => ['currants' => $id === 16 ? 199999 : 1000000, 'level' => 30], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow', 'house' => ['chassis' => 'bog', 'config' => (object) []]], 'features' => ['homes' => (object) ($id === 7 ? $homes : ($id === 17 ? $kit : []))]]] + ($id === 7 ? ['world' => $world] : []);
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now - 7 * 86400)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        foreach (array_keys(PLAYERS) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $t = $db->table(Quarter::TABLE);
    (new Quarter($seams(0, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test'))))->migrate();
    $deeds = static fn (int $id, int $slots) => $db->execute('INSERT INTO ' . $db->table(Quarter::UNLOCKS) . ' (user_id, tier, slots, paid, op, unlocked_at) VALUES (?, 1, ?, 25000, ?, ?) ON DUPLICATE KEY UPDATE slots = VALUES(slots)', [$id, $slots, 'deed-' . str_pad((string) $id, 16, '0', STR_PAD_LEFT), $at($now)]);
    $purse = static fn (int $id): int => (int) $db->value('SELECT currants FROM ' . $db->table(Ledger::TABLE) . ' WHERE user_id = ?', [$id]);
    $rows = static fn (int $id): array => array_map(static fn (array $r): array => [(string) $r['kind'], (string) $r['street'], (int) $r['lot'], (int) $r['room'], (int) $r['paid']], $db->rows("SELECT kind, street, lot, room, paid FROM {$t} WHERE user_id = ? ORDER BY kind, room", [$id]));
    $get = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $post = static fn (int $as, string $route, array $body, Closure $work): array => $call(new Request(Method::Post, $route, [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test'), $work);
    $block = static fn (int $as, string $street): array => $call($get('/groddle/v1/quarter/' . $street), fn (Request $r) => (new Quarter($seams($as, $r)))->block($r, $street));
    $table = static fn (): array => $signed(Quarter::LOTS, [], fn (Request $r) => (new Quarter($seams(0, $r)))->lotsRoute($r))['lots'];
    $move = static fn (int $id, string $street, int $lot, string $from, int $fromLot): array => array_diff_key($signed(Quarter::MOVE, ['op' => $op(), 'id' => $id, 'street' => $street, 'lot' => $lot, 'fromStreet' => $from, 'fromLot' => $fromLot], fn (Request $r) => (new Quarter($seams(0, $r)))->moveRoute($r)), ['lots' => 1]);

    // A block that can't be priced or known sells nothing.
    foreach (['GTMNOPRICE1100', 'GTMDEAR1100BL1', 'GTMTEXT1100BL1', 'GTMOLDLOT1100B', 'GTMCASTLE1100B'] as $bad) {
        $out['bad'][$bad] = $claim(8, $bad, 1101);
    }
    $out['bad']['none'] = $claim(8, 'GTMNOSUCHSTREE', 1101);
    $out['badAfter'] = [$rows(8), $purse(8)];
    $out['castle'] = $block(8, 'GTMCASTLE1100B');
    $deeds(16, 1);
    $out['poor'] = [$claim(16, LARGE, 1116), $purse(16), $rows(16)];

    // Buying: an estate requires an extra abode slot (starter house fills the base house slot); a 1st Quarter lot still fits alongside it.
    $out['modelNoSlot'] = $claim(7, LARGE, 1116);
    $deeds(7, 1);
    $out['buy'] = $claim(7, LARGE, 1116, 'quarter-00000000000a0001');
    $out['buyAgain'] = $claim(7, LARGE, 1116, 'quarter-00000000000a0001');
    $out['buyOwn'] = $claim(7, LARGE, 1116);
    $out['purse'] = $purse(7);
    $out['modelWhileModel'] = $claim(7, MEDIUM, 2112);
    $out['taken'] = $claim(8, LARGE, 1116);
    $claim(8, LOTS, 1105);
    $out['modelWhileLot'] = $claim(8, LARGE, 1138);
    $out['boRows'] = [$rows(8), $purse(8)];
    $claim(7, APTS, 110);
    $claim(7, TREES, 1105);
    $out['lotWhileModel'] = $claim(7, LOTS, 1115); // 1st Quarter lot places starter house: still 2 houses, 1 extra slot used!
    $deeds(7, 3);
    $out['second'] = $claim(7, MEDIUM, 2112);
    $out['rows'] = $rows(7);
    $out['block'] = $block(8, LARGE);
    $out['blockMine'] = $block(7, LARGE);
    $out['blockLots'] = $block(8, LOTS);
    $out['table'] = array_values(array_filter($table(), static fn (array $r): bool => $r['owner'] === 7));

    // The page's preview of what is not open: a folder of its own, on a local site only, and never for sale.
    $local = $seams(0, $get('/homes/'));
    $map = new Groddle\Minn\HomesMap($local, Groddle\Minn\StaticRoot::fromSite($local));
    $snap = $map->snapshot($now);
    $see = static fn (string $host): array => $map->withPreview($snap, $host);
    $out['preview']['unset'] = $see('groddle.localhost') === $snap;
    $site->setOption('groddle_homes_preview_dir', dirname($public) . '/preview');
    $out['preview']['live'] = $see('groddle.localhost') === $snap; // the site's own home is no local one here
    $site->setOption('home', 'https://groddle.localhost');
    $out['preview']['asked'] = $see('groddleafternoon.com') === $snap;
    $p = $see('groddle.localhost');
    $out['preview']['areas'] = array_map(static fn (array $a): array => [$a['name'], $a['waiting'] ?? false, $a['total']], $p['areas']);
    $out['preview']['html'] = Groddle\Minn\HomesPages::body($p, true);
    $out['preview']['places'] = array_column($map->places()['areas'], 'name');
    $out['preview']['claim'] = $claim(16, 'GTMWAITING1100', 1101);
    $site->setOption('home', 'https://groddle.test');

    // Moving house is not for these, either way round.
    $out['moves'] = [$move(7, LARGE, 1138, LARGE, 1116), $move(7, LARGE, 1138, LOTS, 1115), $move(7, LOTS, 1105, LARGE, 1116), $move(7, MEDIUM, 2125, LARGE, 1116)];

    // Keys, doors, visits, help: each home its own.
    $grant = static fn (int $as, array $body): array => $post($as, '/groddle/v1/keys', $body, fn (Request $r) => (new Neighbours($seams($as, $r)))->grant($r));
    $out['grant'] = $grant(7, ['id' => 10, 'at' => 'model:1', 'one' => true]);
    foreach ([['id' => 9], ['id' => 9, 'at' => 'apartment', 'one' => true], ['id' => 9, 'at' => 'treehouse']] as $k) {
        $grant(7, $k);
    }
    $out['grantBad'] = array_map(static fn (string $p): array => array_intersect_key($grant(7, ['id' => 8, 'at' => $p]), ['http' => 1, 'code' => 1]), ['model', 'model:0', 'model:3', 'castle:1']);
    $out['grantNone'] = $grant(8, ['id' => 9, 'at' => 'model:1']);
    $out['keys'] = array_values(array_filter(['house', 'apartment', 'treehouse', 'model:1', 'model:2'], static fn (string $p): bool => Neighbours::keyIn($db, 7, 10, $p)));
    $out['cyKeys'] = array_values(array_filter(['house', 'apartment', 'treehouse', 'model:1', 'model:2'], static fn (string $p): bool => Neighbours::keyIn($db, 7, 9, $p)));
    $old = $get('/groddle/v1/keys');
    $out['oldRing'] = $call($old, fn (Request $r) => (new Neighbours($seams(7, $r)))->keys($r));
    Neighbours::revokeKind($db, 7, 10, 'house');
    Neighbours::revokeKind($db, 7, 10, 'apartment');
    $out['keyStays'] = Neighbours::keyIn($db, 7, 10, 'model:1');

    $doors = static fn (int $as, ?array $body = null): array => $body === null
        ? $call($get('/groddle/v1/homes/access'), fn (Request $r) => (new PlaceAccess($seams($as, $r)))->show($r))
        : $post($as, '/groddle/v1/homes/access', $body, fn (Request $r) => (new PlaceAccess($seams($as, $r)))->change($r));
    $proof = static fn (int $me, string $place): string => RealtimeTicket::sign(['k' => 'house_in', 'sub' => $me, 'o' => 7, 'at' => $place, 'iat' => time(), 'exp' => time() + 300], GRODDLE_REALTIME_SECRET);
    $visit = static function (int $as, array $q = []) use ($get, $seams): array {
        $h = $get('/groddle/v1/homes/7', $q);
        return json_decode((new Neighbours($seams($as, $h)))->home($h, '7')->body, true);
    };
    $told = static fn (array $v): array => ['rooms' => $v['rooms'] ?? [], 'models' => array_keys($v['homes']['modelRooms'] ?? []), 'inside' => [$v['inside'], $v['insideApartment'], $v['insideTreehouse']], 'keys' => $v['keys']];
    $out['visits'] = ['owner' => $told($visit(7)), 'stranger' => $told($visit(8)), 'cy' => $told($visit(9)), 'di' => $told($visit(10)), 'letIn' => $told($visit(11, ['in' => $proof(11, 'model:2')])), 'letInBare' => $told($visit(11, ['in' => $proof(11, 'model')])), 'letInHouse' => $told($visit(11, ['in' => $proof(11, 'house')]))];
    $di = $visit(10);
    $out['diRoom'] = $di['homes']['modelRooms']['1'];
    $claims = json_decode(base64_decode(strtr(explode('.', $di['pass']['token'])[0], '-_', '+/')), true);
    $out['pass'] = array_intersect_key($claims, ['key' => 1, 'aptKey' => 1, 'keys' => 1]);
    $yard = static fn (int $as, string $place, array $q = []): array => $call($get('/groddle/v1/homes/7/yard', ['place' => $place] + $q), fn (Request $r) => (new HomeYard($seams($as, $r)))->view($r, '7'));
    $out['yards'] = ['di' => $yard(10, 'model:1'), 'diOther' => $yard(10, 'model:2'), 'cy' => $yard(9, 'model:1'), 'letIn' => $yard(11, 'model:2', ['in' => $proof(11, 'model:2')]), 'unheld' => $yard(10, 'model:3'), 'bare' => $yard(10, 'model'), 'odd' => $yard(10, 'castle:1'), 'street' => $yard(8, 'street')];
    $act = static fn (int $as, string $id, string $verb, string $kind = 'animal'): array => $signed(HomeYard::ROUTE, ['op' => 'yd-' . bin2hex(random_bytes(8)), 'owner' => 7, 'visitor' => $as, 'kind' => $kind, 'id' => $id, 'verb' => $verb], fn (Request $r) => (new HomeYard($seams(0, $r)))->act($r));
    $out['acts'] = ['model' => $act(10, 'm1:a1', 'squeeze'), 'modelPatch' => $act(10, 'm1:patch:0', 'pet', 'plot'), 'modelDig' => $act(10, 'm1:patch:0', 'dig', 'plot'), 'other' => $act(10, 'm2:a1', 'squeeze'), 'unheld' => $act(10, 'm3:a1', 'squeeze'), 'bare' => $act(10, 'm:a1', 'squeeze'), 'tree' => $act(9, 't:a1', 'squeeze')];
    $tend = static fn (int $as, string $yard): bool => $post($as, '/groddle/v1/homes/7/tend', ['acts' => [['yard' => $yard, 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water']]], fn (Request $r) => (new HomeTending($seams($as, $r)))->tend($r, '7'))['acts'][0]['ok'];
    $out['tend'] = ['di' => $tend(10, 'model:1'), 'diOther' => $tend(10, 'model:2'), 'diHouse' => $tend(10, 'back'), 'cy' => $tend(9, 'model:1'), 'cyTree' => $tend(9, 'tree'), 'bare' => $tend(10, 'model'), 'unheld' => $tend(10, 'model:3')];
    $wet = static fn (array $v): array => array_map(static fn (array $m): bool => $m['yard']['gardens']['g1']['plots']['1-1']['wet'], $v['homes']['modelRooms']);
    $out['wet'] = $wet($visit(7));
    $cabinet = static fn (int $as, int $uid): array => $call($get('/groddle/v1/homes/7/cabinets/' . $uid), fn (Request $r) => (new LedgerBoxes($seams($as, $r)))->cabinetRoute($r, '7', (string) $uid));
    $out['cabinets'] = ['di' => $cabinet(10, 301000005), 'diOther' => $cabinet(10, 302000005), 'cy' => $cabinet(9, 301000005), 'cyTree' => $cabinet(9, 200000005), 'none' => $cabinet(7, 300000005)];
    $take = static fn (string $o, int $as, int $uid, string $c): array => Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), $o, $as, 7, $uid, 'take', null, $c, 1, time()));
    $out['take'] = [$take('cab-00000000000000c1', 10, 301000005, 'cherry')['status'], $take('cab-00000000000000c2', 10, 302000005, 'lime')['status'], $take('cab-00000000000000c3', 9, 301000005, 'cherry')['status']];

    $out['setOpen'] = $doors(7, ['at' => 'model:2', 'access' => 'open']);
    $doors(7, ['at' => 'apartment', 'access' => 'locked']);
    $out['setBad'] = [$doors(7, ['at' => 'model', 'access' => 'open'])['http'], $doors(7, ['at' => 'model:3', 'access' => 'open'])['http']];
    $out['openVisit'] = $told($visit(8));
    $doors(7, ['at' => 'model:1', 'access' => 'locked']);
    $look = static fn (array $body): array => $post(7, '/groddle/v1/quarter/look', $body, fn (Request $r) => (new Quarter($seams(7, $r)))->look($r));
    $out['look'] = [$look(['kind' => 'model', 'street' => LARGE, 'lot' => 1116, 'showName' => false]), $look(['kind' => 'model', 'street' => LARGE, 'lot' => 1116, 'name' => 'Ours'])['http'], $look(['kind' => 'model', 'street' => LARGE, 'lot' => 1116, 'homeHouse' => true])['http']];
    $out['hiddenBlock'] = array_column($block(8, LARGE)['lots'], 'owner')[0];
    $hidden = $visit(8);
    unset($hidden['pass']);
    $out['hiddenVisit'] = json_encode($hidden);
    $out['via'] = [$visit(8, ['via' => 'model:1'])['owner']['name'] ?? null, $visit(8, ['via' => 'model:2'])['owner']['name'] ?? null, $visit(8, ['via' => 'model'])['owner']['name'] ?? null];

    $out['audit'] = array_values(array_filter(Groddle\Minn\PlayerAudit::overview($db)['players'], static fn (array $p): bool => $p['player']['id'] === 10))[0]['stats']['keysHeld'] ?? 'none';

    // Giving one up touches nothing of the others.
    $others = static fn (): array => [
        $db->rows('SELECT * FROM ' . $db->table(Neighbours::HOME_KEYS) . " WHERE owner_id = 7 AND place <> 'model:1' ORDER BY holder_id, place"), $db->rows('SELECT * FROM ' . $db->table(Neighbours::KEYS)), $db->rows('SELECT * FROM ' . $db->table(Neighbours::APT_KEYS)),
        $db->rows('SELECT place, access FROM ' . $db->table(PlaceAccess::TABLE) . " WHERE user_id = 7 AND place <> 'model:1' ORDER BY place"), $db->rows('SELECT * FROM ' . $db->table(HomeTending::TABLE) . " WHERE yard <> 'm1' ORDER BY id"),
        $db->rows('SELECT * FROM ' . $db->table(HomeYard::TABLE) . " WHERE target NOT LIKE 'm1:%' ORDER BY id"), array_values(array_filter($rows(7), static fn (array $r): bool => $r[3] !== 1)), md5((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = 7')),
    ];
    $was = $others();
    $out['helpWas'] = [(int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeTending::TABLE) . " WHERE yard = 'm1'"), (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeYard::TABLE) . " WHERE target LIKE 'm1:%'")];
    $before = $purse(7);
    $out['which'] = $release(7, ['kind' => 'model']);
    $out['release'] = $release(7, ['kind' => 'model', 'street' => LARGE, 'lot' => 1116], 'quarter-00000000000b0001');
    $out['releaseAgain'] = $release(7, ['kind' => 'model', 'street' => LARGE, 'lot' => 1116], 'quarter-00000000000b0001');
    $out['releaseTwice'] = $release(7, ['kind' => 'model', 'street' => LARGE, 'lot' => 1116]);
    $out['releaseOther'] = $release(8, ['kind' => 'model', 'street' => MEDIUM, 'lot' => 2112]);
    $out['back'] = $purse(7) - $before;
    $out['othersSame'] = $others() === $was;
    $out['helpNow'] = [(int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeTending::TABLE) . " WHERE yard = 'm1'"), (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeYard::TABLE) . " WHERE target LIKE 'm1:%'")];
    $out['afterRelease'] = ['di' => $told($visit(10)), 'cabinet' => $cabinet(10, 301000005)['http'], 'yard' => $yard(10, 'model:1')['http'], 'act' => $act(10, 'm1:a1', 'squeeze')['why'] ?? null, 'key' => Neighbours::keyIn($db, 7, 10, 'model:1'), 'doors' => $doors(7)['access']];
    $out['rebuy'] = $claim(7, LARGE, 1184);
    $out['rebuyKey'] = [Neighbours::keyIn($db, 7, 10, 'model:1'), $doors(7)['access']['model:1'], $wet($visit(7))];
    $release(7, ['street' => LARGE, 'lot' => 1184]);

    // The same moment.
    $race = static function (array $claims) use ($argv, $name): array {
        $go = sprintf('%.3f', microtime(true) + 0.7);
        $procs = [];
        foreach ($claims as $c) {
            $p = proc_open([PHP_BINARY, ...(extension_loaded('mysqli') && !str_contains((string) shell_exec(escapeshellarg(PHP_BINARY) . ' -m'), 'mysqli') ? ['-d', 'extension=mysqli'] : []), __FILE__, ...array_slice($argv, 1, 6), $name, $go, ...array_map('strval', $c)], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            $procs[] = [$p, $pipes];
        }
        return array_map(static function (array $x): array {
            $text = stream_get_contents($x[1][1]);
            $err = stream_get_contents($x[1][2]);
            proc_close($x[0]);
            return json_decode($text, true) ?? ['error' => $text . $err];
        }, $procs);
    };
    $deeds(12, 1);
    $deeds(13, 1);
    $o = static fn (string $n): string => 'quarter-' . str_pad($n, 16, 'c', STR_PAD_LEFT);
    for ($i = 0; $i < 3; $i++) {
        $lot = [1138, 1162, 1184][$i];
        $two = $race([[12, LARGE, $lot, $o("1{$i}")], [13, LARGE, $lot, $o("2{$i}")]]);
        $out['raceBuyers'][] = [array_column($two, 'status'), array_column($two, 'why'), $purse(12) + $purse(13), count($rows(12)) + count($rows(13)), array_filter(array_column($two, 'error'))];
        foreach ([12, 13] as $id) {
            foreach ($rows($id) as $r) {
                $release($id, ['street' => $r[1], 'lot' => $r[2]]);
            }
        }
        foreach ([12, 13] as $id) {
            $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET currants = 1000000 WHERE user_id = ?', [$id]);
        }
    }
    $two = $race([[12, LARGE, 1138, $o('31')], [12, LARGE, 1162, $o('32')], [12, MEDIUM, 2125, $o('33')], [12, MEDIUM, 2137, $o('34')]]);
    $out['raceSlot'] = [array_count_values(array_column($two, 'status')), array_values(array_unique(array_column($two, 'why'))), $rows(12), $purse(12), array_filter(array_column($two, 'error'))];
    $two = $race([[13, LARGE, 1184, $o('41')], [13, LARGE, 1184, $o('41')], [13, LARGE, 1184, $o('41')]]);
    $out['raceOp'] = [array_column($two, 'status'), $purse(13), count($rows(13)), array_filter(array_column($two, 'error'))];

    // A deleted character.
    $deeds(14, 1);
    $deeds(15, 1);
    $deeds(8, 1);
    $logins = new Logins($db);
    $logins->link(14, 7, $now - 90 * 86400);
    $logins->link(15, 7, $now - 90 * 86400);
    $release(12, ['street' => $rows(12)[0][1], 'lot' => $rows(12)[0][2]]);
    $release(13, ['street' => LARGE, 'lot' => 1184]);
    $claim(14, LARGE, 1138);
    $claim(14, APTS, 120);
    $claim(15, LARGE, 1162);
    $grant(14, ['id' => 9, 'at' => 'model:1']);
    $saved = static fn (int $id): array => (static fn (array $r): array => ['currants' => json_decode(json_decode((string) $r['data'], true)['entries']['playerState'], true)['player']['currants'], 'version' => (int) $r['version'], 'at' => (string) $r['updated_at']])($db->row('SELECT data, version, updated_at FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [$id]));
    $del = ['purse' => $purse(14), 'save' => $saved(14)];
    $logins->retire(14, $now - 29 * 86400);
    $logins->retire(15, $now - 29 * 86400);
    $block(8, LARGE);
    $del['day29'] = [$rows(14), $purse(14), $claim(8, LARGE, 1138)['why']];
    $logins->restore(15);
    $db->execute('UPDATE ' . $db->table(Logins::TABLE) . ' SET retired_at = ? WHERE user_id = 14', [$at($now - 30 * 86400 - 5)]);
    $del['blocks'] = [array_column($block(8, LARGE)['lots'], 'lot'), $rows(14), $purse(14), $saved(14), Neighbours::keyIn($db, 14, 9, 'model:1')];
    $block(8, LARGE);
    $table();
    $del['again'] = [$purse(14), $saved(14)['currants'], $saved(14)['version']];
    $del['ivy'] = [$rows(15), $purse(15)];
    $del['op'] = $db->rows('SELECT kind, currants FROM ' . $db->table(Quarter::OPS) . ' WHERE user_id = 14 ORDER BY at, op');
    // Long after, brought back: the half is in the save itself, once.
    $db->execute('UPDATE ' . $db->table(Ledger::TRADES) . ' SET created_at = ? WHERE a_id = 14', [$at($now - 3 * 86400)]);
    $logins->restore(14);
    $r = $get('/groddle/v1/save');
    $loaded = $call($r, fn (Request $q) => (new MultiplayerSave($seams(14, $q)))->read($q));
    $del['loaded'] = json_decode($loaded['data']['entries']['playerState'], true)['player']['currants'];
    // The claim itself puts it back, with nobody having read the block; then the table, for a restarted server.
    $claim(14, MEDIUM, 2137);
    $logins->retire(14, $now - 31 * 86400);
    $was14 = $purse(14);
    $release(8, ['street' => LOTS, 'lot' => 1105]);
    $del['claimed'] = [$claim(8, MEDIUM, 2137), $rows(14), $purse(14) - $was14];
    $logins->restore(14);
    $claim(14, MEDIUM, 2150);
    $logins->retire(14, $now - 31 * 86400);
    $del['table'] = [array_values(array_filter($table(), static fn (array $r): bool => $r['owner'] === 14 && $r['street'] === MEDIUM)), $purse(14) - $was14];
    $out['deleted'] = $del;
    // Every kind of home given up and another bought with its number: nothing of the old one is on the new one.
    $deeds(17, 3);
    $spots = ['apartment' => [APTS, 110, 130], 'apartment:1' => [APTS, 140, 150], 'treehouse' => [TREES, 1115, 1125], 'treehouse:1' => [TREES, 1135, 1115], 'model:1' => [LARGE, 1116, 1184]];
    $release(7, ['street' => APTS, 'lot' => 110]);
    foreach ($spots as [$street, $first]) {
        $claim(17, $street, $first);
    }
    $yards = ['apartment' => 'balcony', 'apartment:1' => 'balcony:1', 'treehouse' => 'tree', 'treehouse:1' => 'tree:1', 'model:1' => 'model:1'];
    $ids = ['apartment' => 'p:', 'apartment:1' => 'p1:', 'treehouse' => 't:', 'treehouse:1' => 't1:', 'model:1' => 'm1:'];
    $uids = ['apartment' => 100000005, 'apartment:1' => 101000005, 'treehouse' => 200000005, 'treehouse:1' => 201000005, 'model:1' => 301000005];
    $help = static function (string $place, int $when, string $n) use ($db, $at, $yards, $ids, $uids): void {
        $row = [17, 10];
        $db->execute('INSERT INTO ' . $db->table(HomeTending::TABLE) . " (id, owner_id, visitor_id, yard, garden, plot, act, seed, at_ms, created_at) VALUES (?, ?, ?, ?, 'g1', '1-1', 'water', '', ?, ?)", ["tend-{$n}", ...$row, HomeTending::yardKept($yards[$place]), $when * 1000, $at($when)]);
        $db->execute('INSERT INTO ' . $db->table(HomeYard::TABLE) . " (id, owner_id, visitor_id, kind, target, verb, took, at_ms, created_at) VALUES (?, ?, ?, 'animal', ?, 'squeeze', 0, ?, ?)", ["yd-{$n}", ...$row, $ids[$place] . 'a1', $when * 1000, $at($when)]);
        $db->execute('INSERT INTO ' . $db->table(LedgerBoxes::OPS) . " (op, owner_id, actor_id, uid, kind, class_tsid, n, created_at) VALUES (?, ?, ?, ?, 'take', 'cherry', 1, ?)", ["cab-{$n}", ...$row, $uids[$place], $at($when)]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::TRADES) . " (trade_id, status, a_id, b_id, a_gave, b_gave, b_applied_at, created_at) VALUES (?, 'settled', 17, 0, ?, ?, ?, ?)", ["cab-{$n}-o", '{"items":[{"c":"cherry","n":1}],"currants":0}', '{"items":[],"currants":0}', $at($when), $at($when)]);
    };
    $seen = static function (string $place, string $in = '') use ($db, $get, $seams, $call, $yards, $ids, $uids): array {
        $h = $get('/groddle/v1/homes/17', $in === '' ? [] : ['in' => $in]);
        $v = json_decode((new Neighbours($seams(11, $h)))->home($h, '17')->body, true);
        $all = [...($v['insideApartment'] ? ['apartment'] : []), ...($v['insideTreehouse'] ? ['treehouse'] : []), ...array_column($v['rooms'] ?? [], 'at')];
        $c = $get('/x');
        $cab = $call($c, fn (Request $r) => (new LedgerBoxes($seams(17, $r)))->cabinetRoute($r, '17', (string) $uids[$place]));
        $y = $get('/x', ['place' => $place] + ($in === '' ? [] : ['in' => $in]));
        return [
            'key' => Neighbours::keyIn($db, 17, 10, $place), 'door' => PlaceAccess::get($db, 17, $place), 'letIn' => in_array($place, $all, true),
            'yardIn' => $call($y, fn (Request $r) => (new HomeYard($seams(11, $r)))->view($r, '17'))['http'],
            'tend' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeTending::TABLE) . ' WHERE owner_id = 17 AND yard = ?', [HomeTending::yardKept($yards[$place])]),
            'yard' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeYard::TABLE) . ' WHERE owner_id = 17 AND target LIKE ?', [$ids[$place] . '%']),
            'cherries' => array_sum(array_column(array_filter($cab['contents'] ?? []), 'count')),
        ];
    };
    $in17 = static fn (string $place, int $iat): string => RealtimeTicket::sign(['k' => 'house_in', 'sub' => 11, 'o' => 17, 'at' => $place, 'iat' => $iat, 'exp' => time() + 300], GRODDLE_REALTIME_SECRET);
    // Bought a while ago, so what follows is of that home.
    $db->execute("UPDATE {$t} SET claimed_at = ? WHERE user_id = 17", [$at($now - 600)]);
    $n = 0;
    $id16 = static function () use (&$n): string { return str_pad(dechex(++$n), 16, 'e', STR_PAD_LEFT); };
    foreach ($spots as $place => [$street, $first, $next]) {
        $grant(17, ['id' => 10, 'at' => $place, 'one' => true]);
        $help($place, $now - 60, $id16());
    }
    foreach ($spots as $place => [$street, $first, $next]) {
        $keep = array_diff(array_keys($spots), [$place]);
        $was = array_map(static fn (string $p): array => $seen($p), $keep);
        $c = ['held' => $seen($place, $in17($place, $now - 60))];
        PlaceAccess::set($db, 17, $place, 'open');
        $release(17, ['street' => $street, 'lot' => $first]);
        $c['gone'] = [(int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeTending::TABLE) . ' WHERE owner_id = 17 AND yard = ?', [HomeTending::yardKept($yards[$place])]), (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HomeYard::TABLE) . ' WHERE owner_id = 17 AND target LIKE ?', [$ids[$place] . '%'])];
        // Left by a give-up from before this, or come in as it was given up.
        $help($place, $now - 30, $id16());
        PlaceAccess::set($db, 17, $place, 'open');
        $c['next'] = $claim(17, $street, $next)['status'];
        $c['new'] = $seen($place, $in17($place, $now - 60));
        $c['newLetIn'] = $seen($place, $in17($place, time() + 1))['letIn'];
        $c['others'] = array_map(static fn (string $p): array => $seen($p), $keep) === $was;
        $out['carry'][$place] = $c;
    }
    // The takes from the old cabinets settle out of the pack when it has them, never the new home's cabinet.
    $row = json_decode((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = 17'), true);
    $st = json_decode($row['entries']['playerState'], true);
    $st['inventory'] = ['cherry' => 20];
    $row['entries']['playerState'] = json_encode($st);
    $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ? WHERE user_id = 17', [json_encode($row)]);
    $rq = $get('/groddle/v1/save');
    $st = json_decode($call($rq, fn (Request $q) => (new MultiplayerSave($seams(17, $q)))->read($q))['data']['entries']['playerState'], true);
    $hs = $st['systems']['features']['homes'];
    $out['carryLoad'] = [$st['inventory']['cherry'], array_map(static fn (array $h): int => $h['placed'][0]['contents'][0]['count'], [$hs['apartment'], $hs['apartmentRooms']['1'], $hs['treehouse'], $hs['treehouseRooms']['1'], $hs['modelRooms']['1']])];
    foreach (['treehouse:1', 'apartment:1'] as $p) {
        $grant(17, ['id' => 12, 'at' => $p, 'one' => true]);
    }
    // The treehouse's as splitKeys made it, out of a house key given yesterday: the two are one key given.
    $db->execute('UPDATE ' . $db->table(Neighbours::HOME_KEYS) . " SET granted_at = ? WHERE owner_id = 17 AND holder_id = 12 AND place = 'treehouse:1'", [$at($now - 86400)]);
    $db->execute('INSERT INTO ' . $db->table(Neighbours::KEYS) . ' (owner_id, holder_id, granted_at) VALUES (17, 12, ?)', [$at($now - 86400)]);
    $out['auditFy'] = array_values(array_filter(Groddle\Minn\PlayerAudit::overview($db)['players'], static fn (array $p): bool => $p['player']['id'] === 12))[0]['stats']['keysHeld'] ?? 'none';
    $out['negative'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Ledger::TABLE) . ' WHERE currants < 0');
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS ` + '`{$name}`' + String.raw`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
`;

describe('the routes (a throwaway database)', { skip: skipDb }, () => {
  let r;
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-model-'));
    mkdirSync(join(dir, 'public/assets/streets'), { recursive: true });
    for (const [tsid, street] of Object.entries(STREETS)) writeFileSync(join(dir, `public/assets/streets/${tsid}.json`), JSON.stringify({ tsid, label: tsid, ...street }));
    writeFileSync(join(dir, 'public/assets/streets/index.json'), JSON.stringify({ streets: { [LARGE]: { label: 'Test Estates, 1100 block', file: `assets/streets/${LARGE}.json` } } }));
    mkdirSync(join(dir, 'preview'));
    const waits = { label: 'Waiting Model Homes, 1100 block', file: 'assets/streets/GTMWAITING1100.json' };
    writeFileSync(join(dir, 'preview/index.json'), JSON.stringify({ streets: { [LARGE]: { label: 'Never read again, 1100 block', file: `assets/streets/${LARGE}.json` }, GTMWAITING1100: waits } }));
    writeFileSync(join(dir, 'preview/GTMWAITING1100.json'), JSON.stringify({ quarter: { kind: 'model', layout: 'alakol-large', price: 200000, lots: lots(1101, 1102) } }));
    writeFileSync(join(dir, 'fixture.php'), FIXTURE);
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(dir, 'fixture.php'), engineDir, SITE_DIR, join(dir, 'public'), db.host, db.user, db.pass], { timeout: 120000, maxBuffer: 1 << 26 }).toString());
  });
  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.equal(r.negative, 0);
  });

  it('no price, a price too high or not whole, a kind unknown: no sale, never a free home', () => {
    for (const [street, a] of Object.entries(r.bad)) {
      assert.deepEqual([a.http, a.status, a.why], [409, 'refused', street === 'none' ? 'lot' : 'closed'], street);
      if (street !== 'none') assert.match(a.text, /still have all your currants/);
    }
    assert.deepEqual(r.badAfter, [[], 1000000]);
    assert.equal(r.castle.code, 'groddle_quarter_street');
    assert.deepEqual([r.poor[0].why, r.poor[1], r.poor[2]], ['currants', 199999, []], 'a currant short is short');
  });

  it('200,000 once, room 1, and the same op answers the same', () => {
    assert.deepEqual(r.buy, { http: 200, status: 'settled', lot: 1116, currants: 200000, room: 1 });
    assert.deepEqual(r.buyAgain, r.buy);
    assert.deepEqual([r.buyOwn.status, r.buyOwn.currants], ['settled', 0]);
    assert.equal(r.purse, 800000);
    assert.equal(r.taken.why, 'taken');
  });

  it('an estate uses an extra abode slot beyond your starter house; your 1st Quarter lot still fits alongside it', () => {
    assert.equal(r.modelNoSlot.why, 'have');
    assert.match(r.modelNoSlot.text, /extra abode slot/);
    assert.equal(r.lotWhileModel.status, 'settled');
    assert.equal(r.modelWhileLot.why, 'have');
    assert.match(r.modelWhileLot.text, /extra abode slot/);
    assert.equal(r.modelWhileModel.why, 'have');
    assert.deepEqual(r.boRows, [[['lot', LOTS, 1105, 0, 4000]], 996000]);
    assert.equal(r.second.room, 2);
    assert.deepEqual(r.rows, [['apartment', APTS, 110, 0, 1500], ['lot', LOTS, 1115, 0, 4000], ['model', LARGE, 1116, 1, 200000], ['model', MEDIUM, 2112, 2, 120000], ['treehouse', TREES, 1105, 0, 2000]]);
    assert.deepEqual([r.blockMine.slots.counts, r.blockMine.slots.bonusUsed, r.blockMine.slots.bonusRemaining], [{ lot: 3, apartment: 1, treehouse: 1 }, 2, 1]);
  });

  it('a block shows the lot\'s own house, never its owner\'s; the caller\'s own homes by kind; the server\'s table its room', () => {
    assert.deepEqual(r.block.lots.map((l) => [l.lot, l.house, l.homeHouse, l.room, l.owner.name]), [[1116, null, true, 1, 'Zz Ada']]);
    assert.equal(r.block.mine, null);
    assert.deepEqual(r.blockMine.mine, { street: LARGE, lot: 1116, paid: 200000, room: 1 });
    assert.deepEqual(r.blockMine.held.model, r.blockMine.mine);
    assert.deepEqual(Object.keys(r.blockLots.held), ['lot', 'apartment', 'treehouse'], 'nothing said of a kind the caller has none of');
    assert.deepEqual(r.table.map((x) => [x.street, x.lot, x.room]).sort(), [[APTS, 110, 0], [LARGE, 1116, 1], [MEDIUM, 2112, 2], [LOTS, 1115, 0], [TREES, 1105, 0]].sort());
  });

  it('the Homes page shows what is not open on a local site only, tagged, and nothing of it can be bought', () => {
    const p = r.preview;
    assert.deepEqual([p.unset, p.live, p.asked], [true, true, true]);
    assert.deepEqual(p.areas, [['Waiting Model Homes', true, 2], ['Test Estates', false, 4]]);
    assert.equal(p.html.match(/<p class="homes-waiting">Not open yet<\/p>/g).length, 1);
    assert.match(p.html, /homes-advice"><strong>0% full\.<\/strong> Not open yet\./);
    assert.deepEqual(p.places, ['Test Estates'], 'never in the places a player\'s page reads');
    assert.deepEqual([p.claim.status, p.claim.why], ['refused', 'lot']);
  });

  it('moving house refuses it either way', () => {
    for (const m of r.moves) assert.deepEqual([m.status, m.why, m.text], ['refused', 'shape', "You can't move house with an estate. Give yours up first, then buy the other one."]);
  });

  it('a key opens that very home, and no other home\'s key opens it', () => {
    assert.deepEqual([r.grant.http, r.grant.at], [201, 'model:1']);
    assert.deepEqual(r.grantBad, [{ http: 400, code: 'groddle_key_place' }, { http: 400, code: 'groddle_key_place' }, { http: 404, code: 'groddle_key_place' }, { http: 400, code: 'groddle_key_place' }]);
    assert.equal(r.grantNone.code, 'groddle_key_no_model');
    assert.deepEqual([r.keys, r.cyKeys], [['model:1'], ['house', 'apartment', 'treehouse']]);
    assert.deepEqual(r.oldRing.given.filter((k) => k.id === 10), [], 'an older game, which has no word for it, is not told of it');
    assert.deepEqual(r.oldRing.homeKeys.given.filter((k) => k.id === 10).map((k) => k.place), ['model:1']);
    assert.deepEqual(r.oldRing.homes.filter((h) => h.place.startsWith('model')).map((h) => [h.place, h.street, h.lot]), [['model:1', LARGE, 1116], ['model:2', MEDIUM, 2112]]);
    assert.equal(r.audit, 1, 'the console\'s player audit counts it as a key held');
    assert.equal(r.keyStays, true, 'nor takes it back with the house\'s or the apartments\'');
  });

  it('a visit carries only the model homes its visitor may enter, with each one\'s layout from its address', () => {
    const v = r.visits;
    const one = { at: 'model:1', kind: 'model', room: 1, street: LARGE, lot: 1116, layout: 'alakol-large' };
    const two = { at: 'model:2', kind: 'model', room: 2, street: MEDIUM, lot: 2112, layout: 'alakol-medium' };
    assert.deepEqual([v.owner.rooms, v.owner.models], [[one, two], [1, 2]]);
    assert.deepEqual([v.stranger.rooms, v.stranger.models], [[], []]);
    assert.deepEqual([v.cy.rooms, v.cy.models, v.cy.inside], [[], [], [true, true, true]], 'every other key opens none');
    assert.deepEqual([v.di.rooms, v.di.models, v.di.inside], [[one], [1], [false, false, false]], 'its key opens nothing else');
    assert.deepEqual([v.letIn.rooms, v.letIn.inside], [[two], [false, false, false]]);
    assert.deepEqual([v.letInBare.rooms, v.letInBare.inside, v.letInHouse.rooms], [[], [false, false, false], []]);
    assert.equal(r.diRoom.placed[0].contents, undefined, 'no cabinet\'s slots');
    assert.ok(r.diRoom.plots['patch:0'], 'what grows in its Patches');
    assert.deepEqual(r.pass, { key: 0, aptKey: 0, keys: ['model:1'] });
    assert.deepEqual([r.openVisit.rooms, r.openVisit.inside], [[two], [false, false, false]], 'open: that one alone');
  });

  it('its animals, trees, garden and cabinets are its own', () => {
    const y = r.yards;
    assert.deepEqual([y.di.place, y.di.animals.map((a) => a.id), y.di.trees.map((x) => x.key)], ['model:1', ['m1:a1'], ['m1:patch:0']]);
    assert.deepEqual([y.diOther.http, y.cy.http, y.unheld.http, y.letIn.http], [403, 403, 403, 200]);
    assert.deepEqual([y.bare.http, y.odd.http, y.street.http], [404, 404, 200], 'no such place is not the street');
    const a = r.acts;
    assert.equal(a.model.http, 200, JSON.stringify(a.model));
    assert.equal(a.modelPatch.http, 200, JSON.stringify(a.modelPatch));
    // #2241: a visitor may dig a bare Patch here; this one has a tree on it, so it is refused for that.
    assert.deepEqual([a.modelDig.why, a.unheld.why, a.bare.code], ['stage', 'gone', 'groddle_yard_invalid']);
    assert.deepEqual(r.tend, { di: true, diOther: false, diHouse: false, cy: false, cyTree: true, bare: false, unheld: false });
    assert.deepEqual(r.wet, { 1: true, 2: false }, 'watered in one, dry in the other');
    assert.match(JSON.stringify(r.cabinets.di), /cherry/);
    assert.match(JSON.stringify(r.cabinets.cyTree), /plum/);
    for (const k of ['diOther', 'cy', 'none']) assert.notEqual(r.cabinets[k].http, 200, k);
    assert.deepEqual(r.take, ['settled', 'refused', 'refused']);
  });

  it('a door setting of its own, words that say model home, and a hidden name', () => {
    assert.deepEqual([r.setOpen.access['model:2'], r.setOpen.access['model:1'], r.setOpen.access.house], ['open', 'knock', 'knock']);
    assert.match(r.setOpen.text, /^Your estate is open\./);
    assert.deepEqual(r.setBad, [400, 404]);
    assert.deepEqual([r.look[0].status, r.look[0].kind, r.look[0].showName, r.look[1], r.look[2]], ['saved', 'model', false, 422, 422], 'shown or hidden; no name or house of its own');
    assert.deepEqual([r.hiddenBlock.name, r.hiddenBlock.hidden], [null, true]);
    assert.doesNotMatch(r.hiddenVisit, /model:1|GTMLARGE/);
    assert.deepEqual(r.via, [null, 'Zz Ada', null], 'a bare model names nobody');
  });

  it('giving one up: half back once, its keys, door and waiting help with it, nothing of any other home', () => {
    assert.equal(r.which.why, 'which');
    assert.match(r.which.text, /your estate/);
    assert.deepEqual(r.release, { http: 200, status: 'settled', street: LARGE, lot: 1116, currants: 100000, room: 1 });
    assert.deepEqual([r.releaseAgain.status, r.releaseAgain.currants, r.releaseTwice.why, r.releaseOther.why], ['settled', 100000, 'none', 'none']);
    assert.equal(r.back, 100000);
    assert.equal(r.othersSame, true);
    assert.deepEqual([r.helpWas, r.helpNow], [[1, 2], [0, 0]]);
    const a = r.afterRelease;
    assert.deepEqual([a.di.rooms.map((x) => x.at), a.di.models, a.act, a.key], [['model:2'], [2], 'gone', false], 'only the one left open to all');
    assert.notEqual(a.cabinet, 200);
    assert.equal(a.yard, 403);
    assert.equal('model:1' in a.doors, false);
    assert.deepEqual([r.rebuy.room, r.rebuyKey], [1, [false, 'knock', { 1: false, 2: false }]], 'the next one with its number starts untouched');
  });

  it('two buyers at one moment: one home, one price', () => {
    for (const [status, why, purses, homes, errors] of r.raceBuyers) {
      assert.deepEqual(errors, []);
      assert.deepEqual([...status].sort(), ['refused', 'settled']);
      assert.deepEqual([why, purses, homes], [['taken'], 1800000, 1]);
    }
  });

  it('one player\'s claims at one moment: one in the slot, a lot counted with them; one op asked three times pays once', () => {
    const [status, why, rows, purse, errors] = r.raceSlot;
    assert.deepEqual(errors, []);
    assert.deepEqual([status, why], [{ settled: 1, refused: 3 }, ['have']]);
    assert.equal(rows.length, 1);
    assert.equal(purse, 1000000 - rows[0][4]);
    assert.deepEqual(r.raceOp, [['settled', 'settled', 'settled'], 800000, 1, []]);
  });

  it('a deleted character\'s model home goes back on sale after 30 days, half into their own purse, once', () => {
    const d = r.deleted;
    assert.equal(d.purse, 1000000 - 200000 - 1500);
    assert.deepEqual([d.day29[0].map((x) => x[0]), d.day29[1], d.day29[2]], [['apartment', 'model'], d.purse, 'taken'], 'not a day before');
    const [onBlock, rows, purse, save, key] = d.blocks;
    assert.equal(onBlock.includes(1138), false);
    assert.deepEqual(rows.map((x) => x[0]), ['apartment'], 'only a model home');
    assert.equal(purse, d.purse + 100000);
    assert.equal(save.currants, d.save.currants - 201500 + 100000, 'what they paid and got back, in the save too');
    assert.equal(save.at, d.save.at, 'they have not played since');
    assert.equal(key, false);
    assert.deepEqual(d.again, [purse, save.currants, save.version]);
    assert.deepEqual(d.op.filter((o) => o.kind === 'deleted'), [{ kind: 'deleted', currants: 100000 }].map((o) => ({ ...o, currants: d.op.find((x) => x.kind === 'deleted').currants })));
    assert.equal(Number(d.op.find((x) => x.kind === 'deleted').currants), 100000);
    assert.equal(d.loaded, save.currants, 'brought back long after: there, and not twice');
  });

  it('brought back in time it is theirs still; a claim and the server\'s table put one back too', () => {
    const d = r.deleted;
    assert.deepEqual([d.ivy[0].map((x) => x[0]), d.ivy[1]], [['model'], 800000]);
    assert.deepEqual([d.claimed[0].status, d.claimed[1].map((x) => x[0]), d.claimed[2]], ['settled', ['apartment'], 60000]);
    assert.deepEqual(d.table, [[], 60000 - 120000 + 60000]);
  });

  it('a home bought with the number of one given up starts untouched, every kind: key, door, let-in, help, cabinet moves', () => {
    for (const [place, c] of Object.entries(r.carry)) {
      assert.deepEqual(c.held, { key: true, door: 'knock', letIn: true, yardIn: 200, tend: 1, yard: 1, cherries: 2 }, `${place} while held`);
      assert.deepEqual([c.gone, c.next], [[0, 0], 'settled'], place);
      assert.deepEqual(c.new, { key: false, door: 'knock', letIn: false, yardIn: 403, tend: 0, yard: 0, cherries: 3 }, `the next ${place}`);
      assert.equal(c.newLetIn, true, `${place}: let in since`);
      assert.equal(c.others, true, `${place}: the other homes are as they were`);
    }
    assert.equal(Object.keys(r.carry).length, 5);
    assert.deepEqual(r.carryLoad, [10, [3, 3, 3, 3, 3]]);
  });

  it('the player audit counts a key to a treehouse and a further apartment, one split in two once', () => assert.equal(r.auditFy, 2));
});
