/**
 * Occasion banners, the site's half (Austin 2026-12-07, a player's birthday: "a banner over it that says Happy Birthday
 * Flask"). groddle-afternoon-site src/LotBanners.php reads the option groddle_lot_banners ({"<street>:<lot>":"words"}),
 * set by an administrator for a treehouse they hold; src/HomesPages.php draws the words as a ribbon across the lot's
 * card on /homes/ in place of any name (homes/homes.css), and src/Quarter.php's block answer carries them as the lot's
 * `banner` for the game's plank, only while an administrator (Team) holds the lot: freed or bought, it is gone with no
 * option edit. No option: nothing changes. The words are escaped; a hidden owner stays hidden.
 *
 * The rules run through php -r; the block answer and the page run on a throwaway MariaDB database (made-up players,
 * dropped at the end).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/lot-banners-site.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const PUB = join(GAME_DIR, 'public');
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesScenes", "HomesPages", "LotBanners"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages; use Groddle\\Minn\\LotBanners;
  $pub = ${JSON.stringify(PUB)};
  $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
  ${body}`], { maxBuffer: 1 << 26 }).toString());

const TREE = 'GTRDW1100BLOCK1';
const WORDS = 'Happy Birthday, flask!';
const NOW = Date.UTC(2026, 11, 7, 12) / 1000;
const row = (street, lot, o = {}) => ({ street, lot, claimed_at: '2026-12-07 10:00:00', home_house: 0, show_name: o.show ?? 1, lot_name: '', name: o.name ?? 'Zz Ada', listed: 1, barred: 0, slug: o.slug ?? 'zz-ada', house: null, style: 'meadow' });
// Austin's hold (show_name 0), a shown neighbour on the same block, and a Quarter lot elsewhere.
const ROWS = [row(TREE, 1135, { show: 0, name: 'Zz Admin', slug: 'zz-admin' }), row(TREE, 1115, { name: 'Zz Bo', slug: 'zz-bo' })];
const draw = (banners, rows = ROWS) => php(`$snap = HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW});
  $b = LotBanners::parse(${JSON.stringify(banners)});
  echo json_encode(['plain' => HomesPages::body($snap, false), 'body' => HomesPages::body(LotBanners::apply($snap, $b), false), 'admin' => HomesPages::body(LotBanners::apply($snap, $b), true), 'same' => LotBanners::apply($snap, $b) === $snap]);`);
/** A treehouse lot's card (Quarter blocks have lots with the same numbers: look only in Doon Way Treehouses). */
const card = (html, lot) => html.slice(Math.max(0, html.indexOf('homes-treehouses'))).match(new RegExp(`<li class="homes-lot"[^>]*><span class="homes-lot-no">${lot}</span>.*?</li>`))?.[0] || '';

describe('LotBanners: the option read', { skip: skipSite }, () => {
  it('JSON (or a serialized array) of "<street>:<lot>" to words; bad keys, non-strings and empties dropped; folded and cut to 40', () => {
    const parse = (raw) => php(`echo json_encode((object) LotBanners::parse(${raw === null ? 'null' : JSON.stringify(raw)}));`);
    assert.deepEqual(parse(null), {});
    assert.deepEqual(parse(''), {});
    assert.deepEqual(parse('not json'), {});
    assert.deepEqual(parse('"a string"'), {});
    assert.deepEqual(parse(JSON.stringify({ [`${TREE}:1135`]: WORDS })), { [`${TREE}:1135`]: WORDS });
    assert.deepEqual(parse(JSON.stringify({ [`${TREE}:1135`]: '  Happy\n\tBirthday,\u0007   flask!  ', 'gtrdw1100block1:1': 'x', [`${TREE}:x`]: 'x', [`${TREE}:1145`]: 7, [`${TREE}:1155`]: '   ', '<b>': 'x' })), { [`${TREE}:1135`]: 'Happy Birthday, flask!' });
    assert.equal([...Object.values(parse(JSON.stringify({ [`${TREE}:1135`]: 'é'.repeat(60) })))[0]].length, 40);
    assert.deepEqual(php(`echo json_encode(LotBanners::parse(serialize(['${TREE}:1135' => 'Hi'])));`), { [`${TREE}:1135`]: 'Hi' }, 'wp option update --format=json');
  });
});

describe('LotBanners::heldByTeam: a banner only while an administrator holds the lot', { skip: skipSite }, () => {
  it('kept for a lot held by one of the team; dropped when free or held by anyone else', () => {
    const b = { [`${TREE}:1135`]: WORDS, [`${TREE}:1145`]: 'B', [`${TREE}:1155`]: 'C' };
    const out = php(`echo json_encode((object) LotBanners::heldByTeam(json_decode(${JSON.stringify(JSON.stringify(b))}, true), ['${TREE}:1135' => 1, '${TREE}:1145' => 8], [1]));`);
    assert.deepEqual(out, { [`${TREE}:1135`]: WORDS });
    assert.deepEqual(php(`echo json_encode((object) LotBanners::heldByTeam(['${TREE}:1135' => 'x'], [], [1]));`), {}, 'free');
    assert.deepEqual(php(`echo json_encode((object) LotBanners::heldByTeam(['${TREE}:1135' => 'x'], ['${TREE}:1135' => 9], [1]));`), {}, 'a player bought it');
  });
});

describe('the Homes page with a banner (HomesPages::treehouseLot)', { skip: skipSite }, () => {
  it('no option, or an empty one: the page and the snapshot exactly as before', () => {
    for (const raw of ['', '{}', 'junk']) {
      const d = draw(raw);
      assert.equal(d.same, true, raw);
      assert.equal(d.body, d.plain, raw);
      assert.doesNotMatch(d.body, /homes-lot-banner|data-banner/);
    }
  });

  it('the held lot\'s card carries the ribbon in place of any name; the other lots keep theirs', () => {
    const d = draw(JSON.stringify({ [`${TREE}:1135`]: WORDS }));
    const c = card(d.body, 1135);
    assert.match(c, /data-state="claimed" data-banner/);
    assert.match(c, /<span class="homes-lot-banner">Happy Birthday, flask!<\/span>/);
    assert.doesNotMatch(c, /homes-lot-who|Claimed|Zz Admin|zz-admin|<a /, 'no name, no link, no "Claimed"');
    assert.match(card(d.body, 1115), /<a href="\/players\/zz-bo\/">Zz Bo<\/a>/);
    assert.match(card(d.admin, 1135), /homes-lot-banner/, 'the administrators\' page too');
    assert.equal(d.body.replace(c, ''), d.plain.replace(card(d.plain, 1135), ''), 'nothing else on the page changes');
  });

  it('escaped: markup and quotes are text', () => {
    const c = card(draw(JSON.stringify({ [`${TREE}:1135`]: '<b>Hi</b> "flask" & \'co\'' })).body, 1135);
    assert.match(c, /<span class="homes-lot-banner">&lt;b&gt;Hi&lt;\/b&gt; &quot;flask&quot; &amp; &apos;co&apos;<\/span>/);
    assert.doesNotMatch(c, /<b>/);
  });

  it('only a held treehouse: a lot nobody holds, a Quarter lot and an unknown key show nothing', () => {
    const d = draw(JSON.stringify({ [`${TREE}:1145`]: WORDS, 'GQR10K3HC9NQ8HJ:1105': WORDS, 'GZZZZZZZZZZZZZZ:1': WORDS }));
    assert.equal(d.same, true);
    assert.doesNotMatch(d.body, /Happy Birthday/);
  });

  it('a hidden owner stays hidden with or without a banner', () => {
    for (const raw of ['', JSON.stringify({ [`${TREE}:1135`]: WORDS })]) assert.doesNotMatch(card(draw(raw).body, 1135), /Zz Admin|zz-admin/);
  });

  it('homes.css: the ribbon in the site\'s tokens, light and dark', () => {
    const css = readFileSync(join(SITE_DIR, 'homes/homes.css'), 'utf8');
    assert.match(css, /\.homes-lot\[data-banner\] \{/);
    assert.match(css, /\.homes-lot-banner \{[^}]*clip-path: polygon/);
    assert.doesNotMatch(css.slice(css.indexOf('.homes-lot[data-banner]')), /#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});

// —— The block answer and the page on a throwaway database ——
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

const TREE_LOTS = [1105, 1115, 1125, 1135, 1145, 1155, 1165];
const STREETS = {
  [TREE]: { label: 'Doon Way Treehouses, 1100 block', quarter: { style: 'treehouse', price: 2000, lots: TREE_LOTS.map((lot, i) => ({ lot, x: 100 + 300 * i, y: 0, sprite: `door_asset_treehouse_0${(i % 5) + 1}` })) } },
};

/** The administrator (1) holds 1135 with their name hidden, as on live; Bo (8) holds 1115, shown; Cy (9) is a stranger who later buys 1135. */
const FIXTURE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass, $words] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Characters;
use Groddle\Minn\HomesMap;
use Groddle\Minn\HomesPages;
use Groddle\Minn\LotBanners;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Quarter;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const TREE = '${TREE}';
const PLAYERS = [1 => 'Zz Admin', 8 => 'Zz Bo', 9 => 'Zz Cy'];

$name = 'test_groddle_banner_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE ` + '`{$name}`' + String.raw`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    foreach (PLAYERS as $id => $char) {
        $state = ['inventory' => (object) [], 'player' => ['currants' => 100, 'level' => 10], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow']]];
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$id === 1 ? 'administrator' : 'subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    // As on live: a held lot, the administrator's, name hidden, nothing paid.
    $t = $db->table(Quarter::TABLE);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, paid, kind) VALUES (?, 1135, 1, ?, 0, 0, 'treehouse')", [TREE, $at($now)]);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, paid, kind) VALUES (?, 1115, 8, ?, 1, 2000, 'treehouse')", [TREE, $at($now)]);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $get = static fn (string $path): Request => new Request(Method::Get, $path, [], [], [], '', true, 'groddle.test');
    $block = static function (int $as) use ($get, $seams): array {
        $g = $get('/groddle/v1/quarter/' . TREE);
        $lots = [];
        foreach (json_decode((new Quarter($seams($as, $g)))->block($g, TREE)->body, true)['lots'] as $l) {
            $lots[(string) $l['lot']] = $l;
        }
        return $lots;
    };
    $page = static function () use ($db, $site, $seams, $get, $public): string {
        $files = [];
        $index = [];
        foreach (glob($public . '/assets/streets/*.json') as $f) {
            $tsid = basename($f, '.json');
            $files['assets/streets/' . $tsid . '.json'] = json_decode((string) file_get_contents($f), true);
            $index[$tsid] = ['label' => $files['assets/streets/' . $tsid . '.json']['label'], 'file' => 'assets/streets/' . $tsid . '.json'];
        }
        $places = HomesMap::placesFrom($index, static fn (string $f): mixed => $files[$f] ?? null);
        $h = $get('/homes/');
        $snap = HomesMap::build($places, (new HomesMap($seams(0, $h), StaticRoot::fromSite($seams(0, $h))))->claims(), time());
        return HomesPages::body(LotBanners::apply($snap, LotBanners::shown($db, $site)), false);
    };
    $out['before'] = ['stranger' => $block(9), 'page' => $page()];
    $site->setOption(LotBanners::OPTION, (string) json_encode([TREE . ':1135' => $words]));
    $out['after'] = ['stranger' => $block(9), 'owner' => $block(1), 'signedOut' => $block(0), 'page' => $page()];
    // Austin lets the hold go and a player buys it: no option edit, the banner is gone by itself.
    $db->execute("DELETE FROM {$t} WHERE street = ? AND lot = 1135", [TREE]);
    $out['freed'] = ['stranger' => $block(9), 'page' => $page(), 'shown' => LotBanners::shown($db, $site)];
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, paid, kind) VALUES (?, 1135, 9, ?, 1, 2000, 'treehouse')", [TREE, $at($now)]);
    $out['bought'] = ['stranger' => $block(8), 'owner' => $block(9), 'page' => $page(), 'shown' => LotBanners::shown($db, $site)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS ` + '`{$name}`' + String.raw`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
`;

describe('the block answer and the page with the option set (a throwaway database)', { skip: skipDb }, () => {
  let r;
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-banner-'));
    mkdirSync(join(dir, 'public/assets/streets'), { recursive: true });
    for (const [tsid, street] of Object.entries(STREETS)) writeFileSync(join(dir, `public/assets/streets/${tsid}.json`), JSON.stringify({ tsid, ...street }));
    writeFileSync(join(dir, 'fixture.php'), FIXTURE);
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(dir, 'fixture.php'), engineDir, SITE_DIR, join(dir, 'public'), db.host, db.user, db.pass, '<b>Happy Birthday,</b> "flask"!'], { timeout: 60000 }).toString());
  });
  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('no option: no `banner` in the block answer, and the page names nobody at 1135', () => {
    assert.equal('banner' in r.before.stranger['1135'], false);
    assert.equal('banner' in r.before.stranger['1115'], false);
    assert.doesNotMatch(r.before.page, /homes-lot-banner/);
  });

  it('with the option: the lot\'s row carries the banner as plain words (the game draws them as text)', () => {
    for (const who of ['stranger', 'owner', 'signedOut']) {
      assert.equal(r.after[who]['1135'].banner, '<b>Happy Birthday,</b> "flask"!', who);
      assert.equal('banner' in r.after[who]['1115'], false, `${who}: only the lot named`);
    }
  });

  it('only while an administrator holds it: freed, or bought by a player, the banner is gone with no option edit', () => {
    for (const [what, at] of [['freed', r.freed], ['bought', r.bought]]) {
      assert.deepEqual(at.shown, [], what);
      assert.doesNotMatch(at.page, /homes-lot-banner|Happy Birthday/, `${what}: the page`);
      for (const lot of Object.values(at.stranger)) assert.equal('banner' in lot, false, `${what}: the block answer`);
    }
    assert.equal('1135' in r.freed.stranger, false, 'free');
    // A free treehouse is for sale on the Homes page (site 2026-12-07: no third "open" key, as tests/treehouse-site.test.js has it).
    assert.match(card(r.freed.page, 1135), /data-state="free"/);
    assert.match(card(r.freed.page, 1135), /<span class="homes-lot-who">For sale<\/span>/);
    assert.equal(r.bought.stranger['1135'].owner.name, 'Zz Cy', 'the buyer\'s own name, shown as they chose');
    assert.equal('banner' in r.bought.owner['1135'], false, 'not even to the buyer');
    assert.match(card(r.bought.page, 1135), /Zz Cy/);
  });

  it('a hidden owner stays hidden from a stranger: no name in the row, banner or not', () => {
    for (const s of [r.before.stranger, r.after.stranger]) {
      assert.equal(s['1135'].owner.name, null);
      assert.equal(s['1135'].owner.hidden, true);
      assert.doesNotMatch(JSON.stringify(s['1135']), /Zz Admin/);
    }
  });

  it('the page: the ribbon, escaped, no name; Bo keeps his', () => {
    const c = card(r.after.page, 1135);
    assert.match(c, /<span class="homes-lot-banner">&lt;b&gt;Happy Birthday,&lt;\/b&gt; &quot;flask&quot;!<\/span>/);
    assert.doesNotMatch(c, /Zz Admin|<b>/);
    assert.match(card(r.after.page, 1115), /Zz Bo/);
  });
});
