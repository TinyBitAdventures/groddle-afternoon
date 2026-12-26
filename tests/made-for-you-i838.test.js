/**
 * Made for you (I838, Austin 2026-12-25: "Only one clothing item slot per tester"): the rules the game keeps
 * (js/made-for-you.js: a piece is drawn on nobody but its own player) and the ones the site keeps
 * (groddle-afternoon-site src/MadeForYou.php: who may ask, one slot a login, who may read a version).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import test, { before, describe, it } from 'node:test';
import { askMade, bindMade, madeChoice, madeFor, madeLook, madeVersion, normalizeMade, ownMade, readMade, setMadeChoice } from '../public/js/made-for-you.js?v=bd7868b8';
import { MADE_TEXT, slotState, versionsOf, wearable } from '../public/js/features/made-for-you-feature.js?v=3f079af6';
import { LAB_COATS, LAB_COATS_FROM } from '../public/js/lab-coats.js?v=96930e6d';
import { PHP, HAS_PHP, phpSkip } from './php.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const svg = readFileSync(new URL('../public/clothing-maker/examples/sombrero.svg', import.meta.url), 'utf8');

test('a piece is drawn on the player it was made for, and on nobody who names it', async () => {
  let asked = 0; let changed = 0;
  bindMade({ fetchPiece: async (id) => { asked += 1; if (id === 9) throw new Error('404'); return { id, name: 'Hat', for: 7, svg }; }, player: () => 7, changed: () => { changed += 1; } });
  assert.equal(madeFor(5, 7), 0, 'not here yet: drawn without it');
  const was = madeVersion();
  await askMade(5);
  assert.equal(madeVersion(), was + 1);
  assert.equal(madeFor(5, 7), 5);
  assert.equal(madeFor(5, 8), 0, 'a look naming somebody else\'s piece wears nothing');
  assert.equal(madeFor(5, 0), 0);
  assert.equal(asked, 1, 'asked for once');
  const look = { outfit: { shirt: { name: 'a' }, hat: { name: 'b' } } };
  assert.equal(madeLook(look, 0), look);
  assert.match(madeLook(look, 5).outfit.hat.name, /made_5/);
  assert.equal(madeLook(look, 5).outfit.shirt.name, 'a');
  assert.equal(await askMade(9), null);
  assert.equal(await askMade(9), null);
  assert.equal(asked, 2, 'one that failed is not asked for again at once');
  setMadeChoice({ on: true, worn: 5 });
  assert.equal(ownMade(), 5);
  assert.equal(changed, 1);
  setMadeChoice({ on: false });
  assert.equal(ownMade(), 0, 'turned off in the Lab, it comes off');
  assert.equal(madeChoice().worn, 5, 'and is remembered');
});

test('what is no drawing is not worn, and the save is cleaned', () => {
  assert.equal(readMade({ id: 1, for: 7, svg: '<svg><script>1</script></svg>' }), null);
  assert.equal(readMade({ id: 1, for: 0, svg }), null);
  assert.deepEqual(normalizeMade({ on: 'yes', worn: -2, seen: '9', more: 1 }), { on: false, worn: 0, seen: 0 });
  assert.deepEqual(normalizeMade(undefined), { on: false, worn: 0, seen: 0 });
});

test('the window\'s words and states', () => {
  for (const v of Object.values(MADE_TEXT)) assert.doesNotMatch(typeof v === 'function' ? v(2) : v, /[–—]/);
  assert.equal(slotState(null), '');
  assert.equal(slotState({ request: null }), 'none');
  assert.equal(slotState({ request: { state: 'ready' } }), 'ready');
  assert.deepEqual(versionsOf({ lines: [{ id: 1, kind: 'ask' }, { id: 2, kind: 'piece' }, { id: 3, kind: 'note' }] }).map((l) => l.id), [2]);
});

const minnEngine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
test('what may be worn: the kept version, and every version of a set', () => {
  const piece = (id) => ({ id, kind: 'piece' });
  assert.deepEqual(wearable(null), []);
  assert.deepEqual(wearable({ request: { here: true, state: 'ready', kept: 0, lines: [piece(1)] }, gifts: [] }), [], 'not before it is kept');
  assert.deepEqual(wearable({ request: { here: true, state: 'kept', kept: 2, lines: [piece(1), piece(2)] }, gifts: [{ id: 9, lines: [piece(5), piece(6), { id: 7, kind: 'note' }] }] }), [2, 5, 6]);
  assert.deepEqual(wearable({ request: { here: false, state: 'kept', kept: 2, lines: [] } }), [], 'not another character\'s');
});

function mysqlCfg() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) { const [host, user, ...pass] = env.split(/\s+/); return { host, user, pass: pass.join(' ') }; }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const def = (k) => readFileSync(cfg, 'utf8').match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysqlCfg();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite || phpSkip('mysqli') || (!existsSync(join(minnEngine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') || (!reachable && 'no MariaDB available');

describe('the site: one slot a tester', { skip }, () => {
  let r;
  before(() => {
    const script = `
      error_reporting(E_ALL);
      [$engine, $site, $host, $user, $pass, $svg] = array_slice($argv, 1);
      define('ABSPATH', sys_get_temp_dir() . '/'); define('MINN_ENGINE_DIR', $engine);
      require $engine . '/src/Minn/Autoloader.php'; Minn\\Autoloader::register();
      spl_autoload_register(static function (string $c) use ($site): void { $p = 'Groddle\\\\Minn\\\\'; if (str_starts_with($c, $p) && is_file($f = $site . '/src/' . substr($c, strlen($p)) . '.php')) { require $f; } });
      mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
      use Groddle\\Minn\\{Characters, Logins, MadeForYou, ReportCredits};
      use Minn\\{Db, RestError};
      use Minn\\Auth\\Capabilities;
      use Minn\\Content\\{Reader, Site};
      use Minn\\Extension\\Seams;
      use Minn\\Http\\{Method, Request};
      $name = 'test_groddle_i838_' . bin2hex(random_bytes(4));
      $raw = new mysqli($host, $user, $pass);
      $raw->query("CREATE DATABASE \`{$name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"); $raw->select_db($name); $raw->set_charset('utf8mb4');
      $db = new Db($raw, 'wp_'); $out = [];
      try {
        foreach (json_decode(file_get_contents($site . '/minn.json'), true)['tables'] as $t => $cols) { $raw->query('CREATE TABLE ' . $db->table($t) . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'); }
        $raw->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL DEFAULT '2026-01-01 00:00:00', user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
        $raw->query("CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) NULL, meta_value longtext NULL, PRIMARY KEY (umeta_id), KEY user_id (user_id))");
        $raw->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");
        $now = gmdate('Y-m-d H:i:s');
        // The columns a table wants a value for, filled with a zero or a date.
        $fill = static function (Db $db, string $t, array $given) use ($now): string { $x = ''; foreach ($db->rows('SHOW COLUMNS FROM ' . $db->table($t)) as $c) { if ($c['Null'] === 'NO' && $c['Default'] === null && $c['Extra'] === '' && !in_array($c['Field'], $given, true)) { $x .= ', ' . $c['Field'] . ' = ' . (str_contains($c['Type'], 'date') ? "'{$now}'" : "'0'"); } } return $x; };
        // Ada (7) and her second character Ana (8) are one login and a tester; Bo (9) is a tester; Cy (11) is not one.
        foreach ([7 => 'Ada', 8 => 'Ana', 9 => 'Bo', 11 => 'Cy'] as $id => $n) { $raw->query("INSERT INTO wp_users (ID, user_login, user_nicename, display_name) VALUES ({$id}, '{$n}', '{$n}', '{$n}')"); $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $n, strtolower($n), $now]); }
        $have = array_column($db->rows('SHOW COLUMNS FROM ' . $db->table(Logins::TABLE)), 'Field');
        $row = array_intersect_key(['user_id' => 8, 'login_id' => 7, 'created_at' => $now], array_flip($have));
        $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (' . implode(',', array_keys($row)) . ') VALUES (' . implode(',', array_fill(0, count($row), '?')) . ')', array_values($row));
        foreach ([7, 9] as $id) { $db->execute('INSERT INTO ' . $db->table(ReportCredits::TABLE) . " (ticket_id, player_user_id, points, kind, reason, refs, scored_by, scored_at) VALUES (?, ?, 40, 'bug', '', '[]', 'qa', ?)", [$id, $id, $now]); }
        $s = new Site($db); $caps = Capabilities::fromDb($db);
        $call = static function (int $as, string $do, array $body = [], ...$args) use ($db, $s, $caps): array {
          $q = new Request(Method::Post, '/x', [], ['content-type' => 'application/json'], [], json_encode($body), true, 'groddle.test');
          try { $res = (new MadeForYou(new Seams($db, $s, $q, Reader::forUser($as, $caps, '', $as > 0 ? 't' . $as : ''))))->{$do}($q, ...$args); return ['s' => $res->status, 'b' => json_decode($res->body, true)]; }
          catch (RestError $e) { return ['s' => $e->status, 'c' => $e->errorCode]; }
        };
        $want = ['text' => "A tall blue hat\\u{202e} with a feather"];
        $out['cy'] = $call(11, 'ask', $want);
        $out['short'] = $call(7, 'ask', ['text' => 'hat']);
        $out['long'] = $call(7, 'ask', ['text' => str_repeat('a', 601)]);
        $out['asked'] = $call(7, 'ask', $want);
        $out['again'] = $call(7, 'ask', $want);
        $out['sister'] = $call(8, 'ask', $want);
        $out['sisterSees'] = $call(8, 'mine');
        $out['cancel'] = $call(7, 'change', [], 'cancel');
        $out['after'] = $call(8, 'ask', $want);
        $call(8, 'change', [], 'cancel');
        $id = $call(7, 'ask', $want)['b']['request']['id'];
        $try = static function (callable $f) { try { return $f(); } catch (RestError $e) { return $e->errorCode; } };
        $out['bad'] = $try(static fn () => MadeForYou::act($db, $id, 'send', '<svg data-groddle-outfit="1"><script>1</script></svg>', '', '', 1));
        $out['noWhy'] = $try(static fn () => MadeForYou::act($db, $id, 'decline', '', '', '', 1));
        $p1 = MadeForYou::act($db, $id, 'send', $svg, 'First go', '', 1);
        $out['ready'] = $call(7, 'mine');
        $out['cancelLate'] = $call(7, 'change', [], 'cancel');
        $out['read'] = [7 => $call(7, 'made', [], (string) $p1)['s'], 8 => $call(8, 'made', [], (string) $p1)['s'], 9 => $call(9, 'made', [], (string) $p1)['s'], 0 => $call(0, 'made', [], (string) $p1)['s']];
        $notes = []; for ($i = 0; $i < 7; $i++) { $notes[] = $call(7, 'change', ['text' => "Bigger, please {$i}"], 'note')['s']; } $out['notes'] = $notes;
        $p2 = MadeForYou::act($db, $id, 'send', $svg, '', 'Blue hat', 1);
        $call(9, 'ask', $want); $bo = (int) $db->value('SELECT id FROM ' . $db->table(MadeForYou::TABLE) . ' WHERE user_id = 9');
        $out['boKeeps'] = $call(9, 'change', ['piece' => $p2], 'keep');
        $out['declined'] = MadeForYou::act($db, $bo, 'decline', '', 'Pick something of your own.', '', 1) > 0;
        $out['boAfter'] = $call(9, 'mine'); $out['boAgain'] = $call(9, 'ask', $want)['s'];
        $out['kept'] = $call(7, 'change', ['piece' => $p1], 'keep');
        $out['keptTwice'] = $call(7, 'change', ['piece' => $p2], 'keep');
        $out['afterKept'] = $call(7, 'ask', $want);
        $out['anyone'] = $call(0, 'made', [], (string) $p1); $out['other'] = $call(9, 'made', [], (string) $p2)['s'];
        unset($out['anyone']['b']['svg']);
        // A set for Cy, who is no tester, by the report they sent; and one for Ada, whose slot is full.
        $db->execute('INSERT INTO ' . $db->table('groddle_tickets') . ' SET id = 1683, player_user_id = 11' . $fill($db, 'groddle_tickets', ['id', 'player_user_id']));
        $set = [['svg' => $svg], ['svg' => $svg, 'name' => 'Second']];
        $out['given'] = $try(static fn () => MadeForYou::gift($db, '#1683', 'Three dresses', 'For you', $set, 1));
        $out['toAda'] = $try(static fn () => MadeForYou::gift($db, 'ADA', 'A hat', '', [['svg' => $svg]], 1));
        $out['nobody'] = $try(static fn () => MadeForYou::gift($db, 'Nobody Here', 'A hat', '', $set, 1));
        $out['badSet'] = $try(static fn () => MadeForYou::gift($db, 'Cy', 'Bad', '', [['svg' => $svg], ['svg' => '<svg></svg>']], 1));
        $g = $out['given'];
        $out['cyMine'] = $call(11, 'mine'); $out['anaMine'] = $call(8, 'mine'); $out['has'] = [MadeForYou::given($db, 11), MadeForYou::given($db, 8), MadeForYou::given($db, 7)];
        $out['seenByAll'] = [$call(0, 'made', [], (string) $g['pieces'][1])['s'], $call(9, 'made', [], (string) $g['pieces'][0])['b']['for']];
        $out['cyNote'] = $call(11, 'change', ['gift' => $g['id'], 'text' => 'Longer, please'], 'note');
        $out['boNote'] = $call(9, 'change', ['gift' => $g['id'], 'text' => 'Mine now'], 'note');
        $out['cyKeep'] = $call(11, 'change', ['gift' => $g['id'], 'piece' => $g['pieces'][0]], 'keep');
        $out['more'] = MadeForYou::act($db, $g['id'], 'send', $svg, 'Longer', 'Third', 1) > 0;
        MadeForYou::act($db, $g['id'], 'withdraw', '', '', '', 1);
        $out['gone'] = [$call(11, 'made', [], (string) $g['pieces'][0])['s'], MadeForYou::given($db, 11)];
        // The Testers' Lab's coats: a tester's save may name one, nobody else's, and no number past the last.
        $coat = MadeForYou::LAB_COATS_FROM; $w = static fn (int $as, int $n): int => MadeForYou::worn($db, $as, ['worn' => $n]);
        $out['coats'] = ['from' => $coat, 'n' => MadeForYou::LAB_COATS, 'tester' => $w(9, $coat + 1), 'last' => $w(9, $coat + MadeForYou::LAB_COATS), 'past' => $w(9, $coat + MadeForYou::LAB_COATS + 1), 'plain' => $w(11, $coat + 1)];
        $out['p'] = [$p1, $p2];
      } catch (Throwable $e) { $out['error'] = $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine(); }
      finally { $raw->query("DROP DATABASE IF EXISTS \`{$name}\`"); }
      echo json_encode($out);
    `;
    r = JSON.parse(execFileSync(PHP, ['-r', script, minnEngine, SITE_DIR, db.host, db.user, db.pass, svg], { timeout: 60000 }).toString());
  });

  it('asks only testers, in words that can be drawn from', () => {
    assert.equal(r.error, undefined, r.error);
    assert.deepEqual([r.cy.s, r.cy.c], [403, 'made_not_allowed']);
    assert.equal(r.short.c, 'made_short');
    assert.equal(r.long.c, 'made_long');
    assert.equal(r.asked.s, 201);
    assert.equal(r.asked.b.request.lines[0].text, 'A tall blue hat  with a feather');
  });
  it('lets a tester, and only a tester, wear one of the Lab\'s coats', () => {
    assert.deepEqual(r.coats, { from: LAB_COATS_FROM, n: LAB_COATS.length, tester: LAB_COATS_FROM + 1, last: LAB_COATS.at(-1).id, past: 0, plain: 0 });
  });
  it('one slot for a login, whichever character asks', () => {
    assert.deepEqual([r.again.s, r.sister.s], [409, 409]);
    assert.equal(r.sisterSees.b.request.here, false);
    assert.equal(r.cancel.b.request, null, 'taken back, the slot is empty');
    assert.equal(r.after.s, 201);
  });
  it('sends drawings only, and a version is its login\'s alone until it is kept', () => {
    assert.equal(r.bad, 'made_refused');
    assert.equal(r.noWhy, 'made_note');
    assert.equal(r.ready.b.request.state, 'ready');
    assert.equal(r.cancelLate.c, 'made_started');
    assert.deepEqual(r.read, { 0: 404, 7: 200, 8: 200, 9: 404 });
    assert.deepEqual(r.notes, [200, 200, 200, 200, 200, 200, 409], 'six notes a request');
  });
  it('keeps one version for good, and nobody keeps another\'s', () => {
    assert.equal(r.boKeeps.c, 'made_no_piece');
    assert.equal(r.declined, true);
    assert.equal(r.boAfter.b.request.state, 'declined');
    assert.equal(r.boAgain, 201, 'a declined request frees the slot');
    assert.deepEqual([r.kept.b.request.state, r.kept.b.request.kept], ['kept', r.p[0]]);
    assert.equal(r.keptTwice.c, 'made_kept');
    assert.equal(r.afterKept.s, 409);
    assert.deepEqual([r.anyone.s, r.anyone.b.for], [200, 7], 'whoever draws them can fetch it, and it says whose it is');
    assert.equal(r.other, 404);
  });  it('an administrator gives a set to anybody, slot or no slot', () => {
    assert.deepEqual(r.given.player, { id: 11, name: r.given.player.name });
    assert.equal(r.given.pieces.length, 2);
    assert.equal(r.toAda.player.id, 7, 'by name, whatever its case, and with a full slot');
    assert.equal(r.nobody, 'made_no_player');
    assert.equal(r.badSet, 'made_refused');
    assert.equal(r.cyMine.b.request, null);
    assert.equal(r.cyMine.b.gifts.length, 1, 'the refused set left nothing behind');
    assert.deepEqual([r.cyMine.b.gifts[0].title, r.cyMine.b.gifts[0].lines.map((l) => l.name)[1]], ['Three dresses', 'Second']);
    assert.deepEqual(r.anaMine.b.gifts, [], 'a set is one character\'s, not the login\'s');
    assert.deepEqual(r.has, [true, false, true]);
    assert.deepEqual(r.seenByAll, [200, 11]);
    assert.equal(r.cyNote.s, 200);
    assert.equal(r.boNote.s, 404);
    assert.equal(r.cyKeep.s, 409);
    assert.equal(r.more, true);
    assert.deepEqual(r.gone, [404, false], 'taken back, nobody draws it');
  });
});

test('a player who was given a set is told so when they sign in, tester or not', async () => {
  const { createMinnAccount } = await import('../public/js/minn-account.js?v=5f13a358');
  const { bootDataFrom } = await import('../public/js/online-boot.js?v=3254812c');
  const answers = (madeForYou) => async (url) => {
    const u = String(url);
    const body = u.includes('rest-nonce') ? 'abcdef0123' : JSON.stringify(u.includes('/me') ? { signedIn: true, player: { id: 11, name: 'Cy' }, madeForYou } : { success: false });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
  };
  const session = (v) => createMinnAccount({ baseUri: 'https://groddle.test/', fetch: answers(v) }).session();
  assert.equal((await session(true)).madeForYou, true);
  assert.equal('madeForYou' in (await session(false)), false);
  assert.match(bootDataFrom.toString(), /session\.madeForYou === true \? \{ madeForYou: true \}/);
});
