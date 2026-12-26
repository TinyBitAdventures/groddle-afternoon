<?php
/**
 * The website's Mailbox (groddle-afternoon-site src/MailPages.php, MailItems.php) and the read and
 * deleted marks it shares with the game (src/LedgerMail.php: markRead, deleteFor, unreadCount,
 * collectFor, POST mail/read and mail/delete, GET mail's read and deleted) run against a throwaway
 * MariaDB database and printed as JSON (tests/mail-inbox-web.test.js). The database
 * (test_groddle_mail_<hex>: users, usermeta, options, posts and every table of the site's minn.json) is
 * made here and dropped at the end. Only made-up players (900s) and their letters.
 *
 *   php tests/fixtures/mail-inbox/mail-inbox.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> [static root]
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
$staticRoot = $argv[6] ?? '';
define('ABSPATH', sys_get_temp_dir() . '/groddle-mail-none/');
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

use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\CommunityPages;
use Groddle\Minn\GardenPayout;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerAuction;
use Groddle\Minn\LedgerMail;
use Groddle\Minn\MailPages;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 910;
const BEA = 911;
const GONE = 919; // a player whose account is gone (no users row)
const DEE = 913; // someone Ada blocks

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_mail_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_date_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL DEFAULT '', post_title text NOT NULL DEFAULT '', post_excerpt text NOT NULL DEFAULT '', post_status varchar(20) NOT NULL DEFAULT 'publish', comment_status varchar(20) NOT NULL DEFAULT 'open', ping_status varchar(20) NOT NULL DEFAULT 'open', post_password varchar(255) NOT NULL DEFAULT '', post_name varchar(200) NOT NULL DEFAULT '', to_ping text NOT NULL DEFAULT '', pinged text NOT NULL DEFAULT '', post_modified datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_modified_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content_filtered longtext NOT NULL DEFAULT '', post_parent bigint(20) unsigned NOT NULL DEFAULT 0, guid varchar(255) NOT NULL DEFAULT '', menu_order int(11) NOT NULL DEFAULT 0, post_type varchar(20) NOT NULL DEFAULT 'post', post_mime_type varchar(100) NOT NULL DEFAULT '', comment_count bigint(20) NOT NULL DEFAULT 0, PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'postmeta (meta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (meta_id), KEY post_id (post_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    if ($staticRoot !== '') {
        $site->setOption('groddle_static_root', $staticRoot);
    }
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $person = static function (int $id, string $character) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "login-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "login-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    };
    $person(ADA, 'Ada');
    $person(BEA, 'Bea');
    $person(DEE, 'Dee');
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [ADA, DEE, $at($now - 5000)]);

    // The letters, as LedgerMail::post writes them (the sender's -s move is not needed to read or collect).
    $t = $db->table(LedgerMail::TABLE);
    $letter = static function (string $id, int $from, int $to, string $text, int $deliverAt, string $class = '', int $count = 0, int $currants = 0, array $more = []) use ($db, $t, $at): void {
        $db->execute("INSERT INTO {$t} (id, from_id, to_id, deliver_to, text, class_tsid, count, currants, postage, status, created_at, deliver_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2, 'sent', ?, ?, ?)", [
            $id, $from, $to, $to, $text, $class, $count, $currants, $at($deliverAt - ($class !== '' || $currants > 0 ? LedgerMail::DELAY_ATTACHED : 0)), $at($deliverAt), $more['read_at'] ?? null,
        ]);
    };
    $ids = [
        'plain' => '00000000000000a1', 'parcel' => '00000000000000a2', 'early' => '00000000000000a3', 'system' => '00000000000000a4',
        'returned' => '00000000000000a5', 'blocked' => '00000000000000a6', 'beas' => '00000000000000a7', 'digits' => '1234567890123456',
    ];
    $out['ids'] = $ids;
    $letter($ids['plain'], BEA, ADA, "Hello Ada!\nSee you on Hechey Track.", $now - 3600);
    $letter($ids['parcel'], BEA, ADA, 'Cherries for you', $now - 600, 'cherry', 3, 25);
    $letter($ids['early'], BEA, ADA, 'Apples on the way', $now + 300, 'apple', 2);
    $letter($ids['system'], 0, ADA, GardenPayout::TEXT, $now - 1800, '', 0, 40);
    // Ada's parcel to a player whose account is gone: it comes back (the sweep), unread even if marked read before.
    $letter($ids['returned'], ADA, GONE, 'Five for you', $now - 7200, '', 0, 5, ['read_at' => $at($now - 7000)]);
    $letter($ids['blocked'], DEE, ADA, 'Let me in', $now - 900);
    $letter($ids['beas'], ADA, BEA, 'For Bea only', $now - 1200);
    $letter($ids['digits'], BEA, ADA, 'A letter whose id is all digits', $now - 2400);

    $caps = Capabilities::fromDb($db);
    $token = static fn (int $as): string => $as > 0 ? 'token-' . $as : '';
    $nonce = static fn (int $as): string => Nonce::create($as, $token($as));
    $request = static fn (Method $method, string $path, array $query = [], array $form = [], array $headers = [], string $body = ''): Request => new Request($method, $path, $query, $headers, [], $body, true, 'groddle.test', $form, []);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $token($as)));
    $page = static function (int $as, Request $r, Closure $call) use ($seams): array {
        try {
            /** @var Response $res */
            $res = $call($seams($as, $r));
            return ['status' => $res->status, 'body' => $res->body, 'location' => $res->headers['Location'] ?? null];
        } catch (RouteMiss) {
            return ['status' => 404, 'miss' => true];
        } catch (Throwable $e) {
            return ['status' => 0, 'error' => get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine()];
        }
    };
    $api = static function (int $as, Request $r, Closure $call) use ($seams): array {
        try {
            $res = $call(new LedgerMail($seams($as, $r)), $r);
            return ['status' => $res->status, 'body' => json_decode($res->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        } catch (Throwable $e) {
            return ['status' => 0, 'error' => get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine()];
        }
    };
    $getMail = static fn (int $as): array => $api($as, $request(Method::Get, '/groddle/v1/mail'), static fn (LedgerMail $m, Request $r) => $m->mine($r));
    $markRead = static fn (int $as, mixed $ids): array => $api($as, $request(Method::Post, '/groddle/v1/mail/read', [], [], ['content-type' => 'application/json'], (string) json_encode(['ids' => $ids])), static fn (LedgerMail $m, Request $r) => $m->read($r));
    $delete = static fn (int $as, mixed $ids): array => $api($as, $request(Method::Post, '/groddle/v1/mail/delete', [], [], ['content-type' => 'application/json'], (string) json_encode(['ids' => $ids])), static fn (LedgerMail $m, Request $r) => $m->delete($r));
    $collect = static fn (int $as, string $id): array => $api($as, $request(Method::Post, "/groddle/v1/mail/{$id}/collect"), static fn (LedgerMail $m, Request $r) => $m->collect($r, $id));
    $list = static function (int $as, array $query = []) use ($page, $request): array {
        $r = $request(Method::Get, '/chat/mail/', $query);
        return $page($as, $r, static fn (Seams $s) => (new MailPages($s))->index($r));
    };
    $open = static function (int $as, string $id, array $query = []) use ($page, $request): array {
        $r = $request(Method::Get, "/chat/mail/{$id}/", $query);
        return $page($as, $r, static fn (Seams $s) => (new MailPages($s))->letter($r, $id));
    };
    $post = static function (int $as, string $id, string $what, bool $withNonce = true) use ($page, $request, $nonce): array {
        $r = $request(Method::Post, "/chat/mail/{$id}/{$what}/", [], $withNonce ? ['_wpnonce' => $nonce($as)] : []);
        return $page($as, $r, static fn (Seams $s) => $what === 'receive' ? (new MailPages($s))->receive($r, $id) : (new MailPages($s))->delete($r, $id));
    };
    $chat = static function (int $as) use ($page, $request): array {
        $r = $request(Method::Get, '/chat/');
        return $page($as, $r, static fn (Seams $s) => (new CommunityPages($s))->index($r));
    };
    $row = static fn (string $id): array => (array) $db->row("SELECT deliver_to, status, read_at, deleted_at, collected_at FROM {$t} WHERE id = ?", [$id]);
    $shown = static fn (string $html): array => preg_match_all('/data-mail-letter="([0-9a-f]{16})"/', $html, $m) ? $m[1] : [];
    $badge = static fn (string $html): ?string => preg_match('/<span class="cx-badge" data-cx-mail-unread[^>]*?(hidden)?>([^<]*)</', $html, $m) ? (($m[1] ?? '') === 'hidden' ? '0' : $m[2]) : null;
    $said = static fn (string $html): array => preg_match_all('/<p class="csupport-said cmail-said[^"]*" role="(?:status|alert)">([^<]*)<\/p>/', $html, $m) ? array_map('html_entity_decode', $m[1]) : [];
    $ledger = static function (int $user) use ($db): array {
        $items = [];
        foreach ($db->rows('SELECT class_tsid, count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ?', [$user]) as $r) {
            $items[(string) $r['class_tsid']] = (int) $r['count'];
        }
        return ['currants' => (int) $db->value('SELECT currants FROM ' . $db->table(Ledger::TABLE) . ' WHERE user_id = ?', [$user]), 'items' => $items];
    };
    $trades = static fn (string $op): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id = ?', [$op]);

    // == Signed out: what the Mailbox is and the sign-in links, nothing of anyone's mail ==
    $so = $list(0);
    $out['signedOut'] = ['status' => $so['status'], 'links' => str_contains($so['body'] ?? '', 'href="/play/online/"'), 'shown' => $shown($so['body'] ?? ''), 'error' => $so['error'] ?? null];
    $out['signedOutLetter'] = $open(0, $ids['plain'])['status'];

    // == The rail on /chat/ and the list: what has arrived, unread, a plain letter from someone Ada blocks left out ==
    $c = $chat(ADA);
    $out['rail'] = ['status' => $c['status'], 'error' => $c['error'] ?? null, 'badge' => $badge($c['body'] ?? ''), 'link' => str_contains($c['body'] ?? '', 'href="/chat/mail/"'), 'sections' => preg_match_all('/<h2 class="cx-sec-title" id="cx-sec-([a-z]+)"/', $c['body'] ?? '', $m) ? $m[1] : []];
    $l = $list(ADA);
    $html = (string) ($l['body'] ?? '');
    $out['list'] = [
        'status' => $l['status'], 'error' => $l['error'] ?? null,
        'shown' => $shown($html),
        'unreadRows' => preg_match_all('/class="cx-row cmail-row is-unread"[^>]*data-mail-letter="([0-9a-f]{16})"/', $html, $m) ? $m[1] : [],
        'view' => preg_match('/data-mail-view="([a-z]+)"/', $html, $m) ? $m[1] : null,
        'dataUnread' => preg_match('/data-mail-unread="(\d+)"/', $html, $m) ? (int) $m[1] : null,
        'badge' => $badge($html),
        'cherryChip' => (bool) preg_match('#<span class="cmail-chip" title="3 Cherries"><img class="cmail-chip-icon" src="/assets/sprites/icons/cherry\.webp" srcset="/assets/sprites/icons/cherry@3x\.webp 3x"#', $html),
        'currantChip' => str_contains($html, '<span class="cmail-chip"><span>25₡</span></span>'),
        'systemRow' => (bool) preg_match('#data-mail-letter="' . $ids['system'] . '">.*?Groddle Afternoon</span>.*?' . preg_quote(htmlspecialchars(GardenPayout::SUBJECT, ENT_QUOTES), '#') . '#s', $html),
        'returnedRow' => (bool) preg_match('#data-mail-letter="' . $ids['returned'] . '">.*?Groddle Afternoon Post</span>.*?Your letter came back#s', $html),
        'pick' => str_contains($html, 'Choose an envelope to read it.'),
        'noForms' => !str_contains($html, '/receive/') && !str_contains($html, '/delete/'),
    ];
    $out['returnedRow'] = $row($ids['returned']);

    // == The game's GET: read marks on letters to Ada, none on her Sent copies; Bea's Sent copy of Ada's letter tells Bea nothing ==
    $g = $getMail(ADA);
    $out['get'] = [
        'status' => $g['status'], 'error' => $g['error'] ?? null,
        'letters' => array_map(static fn (array $x): array => ['id' => $x['id'], 'box' => $x['box'], 'read' => $x['read'] ?? null], $g['body']['letters'] ?? []),
        'sent' => array_map(static fn (array $x): array => ['id' => $x['id'], 'box' => $x['box'], 'hasRead' => array_key_exists('read', $x)], $g['body']['sent'] ?? []),
        'deleted' => $g['body']['deleted'] ?? null,
    ];

    // == Opening a letter reads it, here and for the game; the count follows ==
    $o = $open(ADA, $ids['plain']);
    $ohtml = (string) ($o['body'] ?? '');
    $out['openPlain'] = [
        'status' => $o['status'], 'error' => $o['error'] ?? null,
        'view' => preg_match('/data-mail-view="([a-z]+)"/', $ohtml, $m) ? $m[1] : null,
        'dataUnread' => preg_match('/data-mail-unread="(\d+)"/', $ohtml, $m) ? (int) $m[1] : null,
        'badge' => $badge($ohtml),
        'title' => preg_match('#<h3 class="cmail-title" id="cmail-title">([^<]*)</h3>#', $ohtml, $m) ? html_entity_decode($m[1]) : null,
        'from' => str_contains($ohtml, '<p class="cmail-from">From <b>Bea</b></p>'),
        'words' => str_contains($ohtml, '<p>Hello Ada!<br />See you on Hechey Track.</p>'),
        'replyHint' => str_contains($ohtml, 'To reply, open a mailbox in the game.'),
        'delete' => str_contains($ohtml, 'action="/chat/mail/' . $ids['plain'] . '/delete/"'),
        'noReceive' => !str_contains($ohtml, '/receive/'),
        'close' => substr_count($ohtml, 'class="cx-chip cmail-close'),
        'back' => str_contains($ohtml, 'data-mail-back'),
        'current' => (bool) preg_match('/data-mail-letter="' . $ids['plain'] . '" aria-current="true"/', $ohtml),
        'railCurrent' => (bool) preg_match('#href="/chat/mail/" aria-current="page" data-cx-mail#', $ohtml),
        'row' => $row($ids['plain']),
    ];
    $out['afterOpen'] = array_values(array_filter(array_map(static fn (array $x): ?string => ($x['read'] ?? false) ? $x['id'] : null, $getMail(ADA)['body']['letters'] ?? [])));
    $out['allDigits'] = ['status' => $open(ADA, $ids['digits'])['status'], 'row' => $row($ids['digits'])];

    // == The game marks read: only Ada's own letters that have arrived ==
    $r1 = $markRead(ADA, [$ids['system'], $ids['early'], $ids['beas'], $ids['system']]);
    $out['gameRead'] = ['status' => $r1['status'], 'read' => $r1['body']['read'] ?? null, 'unread' => $r1['body']['unread'] ?? null, 'early' => $row($ids['early'])['read_at'], 'beas' => $row($ids['beas'])['read_at']];
    $out['badIds'] = [
        'notList' => $markRead(ADA, 'x')['status'],
        'badId' => $markRead(ADA, ['nothex'])['status'],
        'empty' => $markRead(ADA, [])['status'],
        'tooMany' => $markRead(ADA, array_map(static fn (int $i): string => sprintf('%016x', $i + 1), range(1, LedgerMail::MARK_MAX + 1)))['status'],
        'deleteNotList' => $delete(ADA, ['a' => $ids['plain']])['status'],
    ];

    // == Someone else's letter: missing, never read, collected or deleted for them ==
    $out['notMine'] = [
        'open' => $open(BEA, $ids['blocked'])['status'],
        'beaOpensHerSent' => $open(BEA, $ids['parcel'])['status'],
        'receive' => $post(BEA, $ids['parcel'], 'receive')['status'],
        'delete' => $post(BEA, $ids['parcel'], 'delete')['status'],
        'adaOpensBeas' => $open(ADA, $ids['beas'])['status'] === 200 ? 'sent copy' : 'missing',
        'row' => $row($ids['parcel']),
    ];
    $beaGet = $getMail(BEA);
    $out['beaSees'] = array_map(static fn (array $x): array => ['id' => $x['id'], 'box' => $x['box'], 'read' => $x['read'] ?? null], $beaGet['body']['letters'] ?? []);

    // == A parcel: Delete refused while it holds things; Receive once, whoever asks first ==
    $openParcel = $open(ADA, $ids['parcel']);
    $phtml = (string) ($openParcel['body'] ?? '');
    $out['parcel'] = [
        'status' => $openParcel['status'], 'error' => $openParcel['error'] ?? null,
        'receiveForm' => str_contains($phtml, 'action="/chat/mail/' . $ids['parcel'] . '/receive/"'),
        'thing' => (bool) preg_match('#<img class="cmail-thing-icon" src="/assets/sprites/icons/cherry\.webp"[^>]*/><span class="cmail-thing-txt"><b>3 Cherries</b>#', $phtml),
        'coin' => str_contains($phtml, '<b>25₡</b>'),
        'waiting' => str_contains($phtml, 'Waiting in this envelope'),
        'room' => str_contains($phtml, 'Anything your pack has no room for waits with your magic rock until you make room.'),
        'deleteOff' => str_contains($phtml, 'aria-disabled="true" title="You still have attachments!"'),
        'noDeleteForm' => !str_contains($phtml, 'action="/chat/mail/' . $ids['parcel'] . '/delete/"'),
    ];
    $webDelete = $post(ADA, $ids['parcel'], 'delete');
    $out['deleteHeld'] = ['status' => $webDelete['status'], 'said' => $said((string) ($webDelete['body'] ?? '')), 'row' => $row($ids['parcel'])];
    $gameDelete = $delete(ADA, [$ids['parcel']]);
    $out['gameDeleteHeld'] = $gameDelete['body'] ?? $gameDelete;
    $out['noNonce'] = ['status' => $post(ADA, $ids['parcel'], 'receive', false)['status'], 'row' => $row($ids['parcel'])];

    $before = $ledger(ADA);
    $received = $post(ADA, $ids['parcel'], 'receive');
    $after = $ledger(ADA);
    $back = $open(ADA, $ids['parcel'], ['said' => 'received']);
    $op = LedgerMail::op($ids['parcel'], 'c');
    $out['received'] = [
        'status' => $received['status'], 'location' => $received['location'] ?? null, 'error' => $received['error'] ?? null,
        'said' => $said((string) ($back['body'] ?? '')),
        'collected' => str_contains((string) ($back['body'] ?? ''), 'data-mail-enclosed="collected"'),
        'deleteNow' => str_contains((string) ($back['body'] ?? ''), 'action="/chat/mail/' . $ids['parcel'] . '/delete/"'),
        'gained' => ['currants' => $after['currants'] - $before['currants'], 'cherry' => ($after['items']['cherry'] ?? 0) - ($before['items']['cherry'] ?? 0)],
        'trades' => $trades($op),
    ];
    // The game asks too (the player in both at once): the same receipt, nothing moves again.
    $again = $collect(ADA, $ids['parcel']);
    $out['gameAgain'] = ['status' => $again['body']['status'] ?? $again, 'op' => $again['body']['receipt']['op'] ?? null, 'got' => $again['body']['receipt']['got'] ?? null, 'trades' => $trades($op), 'ledger' => $ledger(ADA) === $after];
    $webAgain = $post(ADA, $ids['parcel'], 'receive');
    $out['webAgain'] = ['location' => $webAgain['location'] ?? null, 'said' => $said((string) ($open(ADA, $ids['parcel'], ['said' => 'done'])['body'] ?? '')), 'ledger' => $ledger(ADA) === $after];
    // Even if the letter's own mark were lost, the move is recorded once under its op: never twice.
    $db->execute("UPDATE {$t} SET collected_at = NULL WHERE id = ?", [$ids['parcel']]);
    $forced = (new LedgerMail($seams(ADA, $request(Method::Post, '/x'))))->collectFor(ADA, $ids['parcel']);
    $out['neverTwice'] = ['status' => $forced['status'], 'trades' => $trades($op), 'ledger' => $ledger(ADA) === $after];
    // GET lists the receipt for the game to apply once (the trade slice's applied list).
    $out['receiptListed'] = in_array($op, array_map(static fn (array $x): string => $x['op'], $getMail(ADA)['body']['receipts'] ?? []), true);

    // == A letter on its way: not shown; Receive on it says so on the list ==
    $early = $post(ADA, $ids['early'], 'receive');
    $out['early'] = ['status' => $early['status'], 'location' => $early['location'] ?? null, 'open' => $open(ADA, $ids['early'])['status'], 'said' => $said((string) ($list(ADA, ['said' => 'early'])['body'] ?? ''))];

    // == The returned letter: back from the Post, its currants Ada's again ==
    $ret = $open(ADA, $ids['returned']);
    $rhtml = (string) ($ret['body'] ?? '');
    $out['returned'] = [
        'status' => $ret['status'],
        'from' => str_contains($rhtml, '<p class="cmail-from">From <b>Groddle Afternoon Post</b></p>'),
        'why' => str_contains($rhtml, 'Your letter came back: there is nobody at that address any more. Here are your things.'),
        'quote' => str_contains($rhtml, '<blockquote class="cmail-quote"><p>Five for you</p></blockquote>'),
        'noReplyHint' => !str_contains($rhtml, 'To reply, open a mailbox in the game.'),
        'receive' => $post(ADA, $ids['returned'], 'receive')['location'] ?? null,
    ];

    // == Delete: once nothing is left in it, here or in the game; it leaves the list and GET says so ==
    $d1 = $post(ADA, $ids['parcel'], 'delete');
    $d2 = $delete(ADA, [$ids['plain'], $ids['beas'], $ids['early']]);
    $g2 = $getMail(ADA);
    $l2 = $list(ADA, ['said' => 'deleted']);
    $out['deleted'] = [
        'web' => ['status' => $d1['status'], 'location' => $d1['location'] ?? null],
        'game' => $d2['body'] ?? $d2,
        'rows' => ['parcel' => $row($ids['parcel']), 'plain' => $row($ids['plain']), 'beas' => $row($ids['beas'])],
        'getLetters' => array_map(static fn (array $x): string => $x['id'], $g2['body']['letters'] ?? []),
        'getDeleted' => $g2['body']['deleted'] ?? null,
        'list' => $shown((string) ($l2['body'] ?? '')),
        'said' => $said((string) ($l2['body'] ?? '')),
        'openDeleted' => $open(ADA, $ids['parcel'])['status'],
    ];

    // == Sent: Ada's letters to others, with nothing to receive or delete ==
    $s = $list(ADA, ['box' => 'sent']);
    $shtml = (string) ($s['body'] ?? '');
    $out['sent'] = [
        'status' => $s['status'],
        'shown' => $shown($shtml),
        'to' => str_contains($shtml, '<span class="cmail-to">To </span>Bea'),
        'current' => (bool) preg_match('#<a class="cx-chip cmail-folder" href="/chat/mail/\?box=sent" aria-current="page">Sent#', $shtml),
        'empty' => str_contains($shtml, 'This folder is pleasingly empty.'),
    ];
    $sentOpen = $open(ADA, $ids['beas']);
    $out['sentOpen'] = ['status' => $sentOpen['status'], 'to' => str_contains((string) ($sentOpen['body'] ?? ''), '<p class="cmail-from">To <b>Bea</b></p>'), 'noForms' => !str_contains((string) ($sentOpen['body'] ?? ''), '<form class="cmail-'), 'readBea' => $row($ids['beas'])['read_at'] === null];

    // == Every letter read and the rest deleted: an empty Inbox ==
    $markRead(ADA, [$ids['digits'], $ids['returned']]);
    $post(ADA, $ids['system'], 'receive');
    $delete(ADA, [$ids['system'], $ids['digits'], $ids['returned']]);
    $e = $list(ADA);
    $out['empty'] = ['shown' => $shown((string) ($e['body'] ?? '')), 'words' => str_contains((string) ($e['body'] ?? ''), 'This folder is pleasingly empty.'), 'badge' => $badge((string) ($e['body'] ?? '')), 'count' => (new LedgerMail($seams(ADA, $request(Method::Get, '/x'))))->unreadCount(ADA)];

    // == Delete all read mail (#1884): a whole mailbox in one call; what holds something, is on its way or is Bea's stays ==
    $many = array_map(static fn (int $i): string => sprintf('5e%014x', $i), range(1, LedgerMail::DELETE_MAX));
    foreach ($many as $i => $id) {
        $letter($id, BEA, $i === 3 ? BEA : ADA, "Letter {$i}", $i === 2 ? $now + 900 : $now - 100 - $i, $i === 0 ? 'cherry' : '', $i === 0 ? 2 : 0, $i === 1 ? 7 : 0);
    }
    $sweep = $delete(ADA, $many);
    $g3 = $getMail(ADA);
    $out['sweep'] = [
        'max' => LedgerMail::DELETE_MAX,
        'status' => $sweep['status'], 'error' => $sweep['error'] ?? null,
        'deleted' => count($sweep['body']['deleted'] ?? []),
        'refused' => $sweep['body']['refused'] ?? null,
        'kept' => array_map(static fn (int $i): bool => $row($many[$i])['deleted_at'] === null, range(0, 4)),
        'marked' => (int) $db->value("SELECT COUNT(*) FROM {$t} WHERE id LIKE '5e%' AND deleted_at IS NOT NULL AND read_at IS NOT NULL"),
        'left' => array_map(static fn (array $x): string => $x['id'], $g3['body']['letters'] ?? []),
        'toldGone' => count(array_intersect($many, $g3['body']['deleted'] ?? [])),
        'again' => count($delete(ADA, $many)['body']['deleted'] ?? []),
        'overMax' => $delete(ADA, [...$many, '5f00000000000001'])['status'],
        'parcel' => $collect(ADA, $many[0])['body']['status'] ?? null,
        'thenGoes' => $delete(ADA, [$many[0]])['body']['deleted'] ?? null,
    ];

    // == The way back for letters a full save lost (#1884, tests/mail-full-recovery-1884.test.js) ==
    $cal = 920; // 33 letters nobody took, up to four days old, and three auction deliveries as old
    $eve = 921; // five old parcels under 120 newer letters, all read
    $fay = 922; // took a letter and a delivery on the website, and played again three days later
    $person($cal, 'Cal');
    $person($eve, 'Eve');
    $person($fay, 'Fay');
    $day = 86400;
    for ($i = 0; $i < 33; $i++) {
        $kind = $i % 3; // a stack sent back by nobody, currants and a stack from a player, words from a player
        $letter(sprintf('ca%014x', $i), $kind === 0 ? 0 : ($i % 2 ? BEA : ADA), $cal, $kind === 0 ? LedgerMail::HALL_LEFT_TEXT : "Words {$i}", $now - 4 * $day + $i * 9000, $kind === 2 ? '' : ['cherry', 'apple'][$i % 2], $kind === 2 ? 0 : 1 + $i, $kind === 1 ? 10 + $i : 0);
    }
    $at0 = $at;
    $auctions = $db->table(LedgerAuction::TABLE);
    $auction = static function (string $id, int $to, string $status, int $n, int $at) use ($db, $auctions, $at0): void {
        $db->execute("INSERT INTO {$auctions} (id, seller_id, class_tsid, count, cost, fee, status, buyer_id, created_at, expires_at, ended_at, deliver_to, deliver_at) VALUES (?, ?, 'cherry', ?, 5, 1, ?, ?, ?, ?, ?, ?, ?)", [$id, $status === 'bought' ? BEA : $to, $n, $status, $status === 'bought' ? $to : null, $at0($at - 300000), $at0($at), $at0($at), $to, $at0($at)]);
    };
    foreach (['bought', 'cancelled', 'expired'] as $i => $status) {
        $auction(sprintf('ab%014x', $i), $cal, $status, 40 + $i, $now - 4 * $day + $i * 9000);
    }
    $mine = static fn (int $as): array => $api($as, $request(Method::Get, '/groddle/v1/auctions/mine'), static fn (LedgerMail $m, Request $r) => (new LedgerAuction($seams($as, $r)))->mine($r));
    $collectAuction = static fn (int $as, string $id): array => $api($as, $request(Method::Post, "/groddle/v1/auctions/{$id}/collect"), static fn (LedgerMail $m, Request $r) => (new LedgerAuction($seams($as, $r)))->collect($r, $id));
    $get = $getMail($cal);
    $cals = $get['body']['letters'] ?? [];
    $out['stranded'] = ['get' => $get['body'] ?? $get, 'auctions' => ($mineCal = $mine($cal))['body'] ?? $mineCal, 'collect' => [], 'again' => [], 'collectAuction' => []];
    foreach ($cals as $x) {
        if ($x['item'] !== null || $x['currants'] > 0) {
            $out['stranded']['collect'][$x['id']] = $collect($cal, $x['id'])['body'];
            $out['stranded']['again'][$x['id']] = $collect($cal, $x['id'])['body']['status'] ?? null;
        }
    }
    foreach (range(0, 2) as $i) {
        $out['stranded']['collectAuction'][sprintf('ab%014x', $i)] = $collectAuction($cal, sprintf('ab%014x', $i))['body'] ?? null;
    }
    $out['stranded']['ledger'] = $ledger($cal);

    for ($i = 0; $i < 120; $i++) {
        $letter(sprintf('eb%014x', $i), BEA, $eve, 'New', $now - 100 - $i, '', 0, 0, ['read_at' => $at($now)]);
    }
    for ($i = 0; $i < 5; $i++) {
        $letter(sprintf('ea%014x', $i), $i ? BEA : 0, $eve, 'Old', $now - 90 * $day - $i, 'cherry', 1);
    }
    $page = $getMail($eve)['body']['letters'] ?? [];
    $out['page'] = ['n' => count($page), 'old' => count(array_filter($page, static fn (array $x): bool => str_starts_with($x['id'], 'ea'))), 'sorted' => array_column($page, 'at') === (static function (array $a): array { sort($a); return $a; })(array_column($page, 'at'))];

    $letter('fa00000000000001', BEA, $fay, 'For later', $now - 5 * $day, 'cherry', 3, 25);
    $auction('fb00000000000001', $fay, 'bought', 4, $now - 5 * $day);
    $post($fay, 'fa00000000000001', 'receive');
    $collectAuction($fay, 'fb00000000000001');
    $old = $at($now - 3 * $day);
    $db->execute('UPDATE ' . $db->table(Ledger::TRADES) . ' SET created_at = ? WHERE a_id = ?', [$old, $fay]);
    $listed = static fn (array $a): array => array_column($a['body']['receipts'] ?? [], 'op');
    $stored = ['playerState' => (string) json_encode(['inventory' => ['cherry' => 1], 'player' => ['currants' => 100], 'systems' => ['features' => ['trade' => ['applied' => []]]]])];
    $out['late'] = ['receipts' => [...$listed($getMail($fay)), ...$listed($mine($fay))]];
    $load = static function (array $entries) use ($db, $seams, $request, $fay, $now): array {
        return Ledger::atomically($db, static fn () => Ledger::fromSeams($seams($fay, $request(Method::Get, '/x')))->catchUp($fay, $entries, $now))['entries'];
    };
    foreach (['first', 'second'] as $k) {
        $stored = $load($stored);
        $s = json_decode($stored['playerState'], true);
        $out['late'][$k] = [$s['inventory']['cherry'], $s['player']['currants']];
    }

    // == A copy's own wear and words, whichever way it is taken (tests/mail-copy-state.test.js) ==
    // Gil takes them on the website (or in the game: the same collect), Hal has the auctions; a parcel back from
    // the Post and an unsold listing come back to Gil. One tag is stored dirty, one row has neither (an old letter).
    $gil = 923;
    $hal = 924;
    $person($gil, 'Gil');
    $person($hal, 'Hal');
    $kept = [
        ['pick', 7, null], ['note_pole', null, '{"size":"Short","pole":"3","sign":"5","flip":true,"x":"<b>"}'], ['npc_cubimal_chick', null, '"Bis<cuit"'],
        ['note', null, json_encode(['title' => 'Hello', 'body' => 'From the hall', 'author' => BEA])], ['pick', null, null],
    ];
    foreach ($kept as $i => [$class, $r, $tag]) {
        $letter(sprintf('c0%014x', $i), $hal, $gil, "Copy {$i}", $now - 3000 + $i, $class, 1, 5);
        $db->execute("UPDATE {$t} SET r = ?, tag = ? WHERE id = ?", [$r, $tag, sprintf('c0%014x', $i)]);
        $auction(sprintf('d0%014x', $i), $hal, 'bought', 1, $now - 3000 + $i);
        $db->execute("UPDATE {$auctions} SET class_tsid = ?, r = ?, tag = ? WHERE id = ?", [$class, $r, $tag, sprintf('d0%014x', $i)]);
    }
    $letter('c100000000000000', $gil, GONE, 'Come back', $now - 5000, 'pick', 2);
    $db->execute("UPDATE {$t} SET r = 9 WHERE id = 'c100000000000000'");
    $auction('d100000000000000', $gil, 'expired', 1, $now - 5000);
    $db->execute("UPDATE {$auctions} SET class_tsid = 'npc_cubimal_chick', tag = '\"Crumb\"' WHERE id = 'd100000000000000'");
    $getMail($gil);
    $copies = ['collect' => [], 'collectAuction' => []];
    foreach (range(0, 4) as $i) {
        $post($gil, sprintf('c0%014x', $i), 'receive');
        $copies['collect'][] = $collect($gil, sprintf('c0%014x', $i))['body'];
        $copies['collectAuction'][] = $collectAuction($hal, sprintf('d0%014x', $i))['body'] ?? null;
    }
    $copies['returned'] = $collect($gil, 'c100000000000000')['body'];
    $copies['unsold'] = $collectAuction($gil, 'd100000000000000')['body'] ?? null;
    $copies['receipts'] = $getMail($gil)['body']['receipts'] ?? null;
    $copies['auctionReceipts'] = $mine($hal)['body']['receipts'] ?? null;
    // Loaded with nothing of it applied, twice; and a kept copy over the stored one (reapply) after that.
    $before = ['playerState' => (string) json_encode(['inventory' => ['pick' => 1, 'npc_cubimal_chick' => 1], 'player' => ['currants' => 100], 'systems' => ['tools' => ['condition' => ['pick' => ['copies' => [55]], 'npc_cubimal_chick' => ['copies' => [1], 'tags' => ['Old']]]], 'features' => ['trade' => ['applied' => []]]]])];
    $read = static function (array $e): array {
        $s = json_decode($e['playerState'], true);
        return ['pack' => $s['inventory'], 'currants' => $s['player']['currants'], 'tools' => array_map(static fn (array $x): array => ['copies' => $x['copies'], 'tags' => $x['tags'] ?? null], $s['systems']['tools']['condition'])];
    };
    foreach (['mail' => $gil, 'auctions' => $hal] as $k => $who) {
        $l = static fn (string $how, array $e): array => Ledger::atomically($db, static function () use ($how, $e, $who, $now, $seams, $request): array {
            $x = Ledger::fromSeams($seams($who, $request(Method::Get, '/x')));
            return $how === 'load' ? $x->catchUp($who, $e, $now)['entries'] : $x->reapply($who, $e, $now - 3600, $now);
        });
        $one = $l('load', $before);
        $copies['load'][$k] = ['first' => $read($one), 'second' => $read($l('load', $one)), 'kept' => $read($l('reapply', $before)), 'keptTwice' => $read($l('reapply', $one))];
    }
    $copies['stored'] = $one['playerState'];
    $out['copies'] = $copies;
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRETTY_PRINT);
