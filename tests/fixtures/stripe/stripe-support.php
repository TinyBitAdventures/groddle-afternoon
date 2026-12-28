<?php
/**
 * Supporting Groddle with Stripe (Austin 2026-12-05), end to end without the network: runs the site repo's
 * AdminStripe, StripeKeys, DonatePages, StripeWebhook, Supports and Contribute (groddle-afternoon-site src/) against
 * a throwaway MariaDB database, with Stripe answered by a fake (Minn\Http\Fake: nothing leaves the machine), and
 * prints what each step answered as JSON (tests/stripe-support.test.js): the console's keys (live keys refused, a
 * secret never sent back, sealed at rest), Test connection, Checkout started from the chooser (the params Stripe
 * got, the origin and nonce checks, the throttle, amounts refused), the webhook (good, bad, stale and replayed
 * signatures; idempotent by event id), the thanks page settling a monthly support without a webhook, invoices and
 * subscription changes, payments as ledger gifts (never a supporter's name), Manage support, the Contribute page's
 * shrine (no supporter named, even a row from before 2026-12-06 that asked), and the console's list; live mode
 * (Austin 2026-12-07: the mode chosen in the console, a key of the other mode refused, live refused until its three
 * keys are saved, each webhook event checked against its own mode's secret, and in live mode only live payments on the
 * ledger and in the emails: $out['modes']; the fake answers in live mode for a live key); the console's switch (off by default: the pages are the site's 404 until it is on, while the webhook and
 * Manage support keep working) and the supporters' two emails, once per support. The emails go out as on the
 * thanks page of a real site: no WordPress layer (no runtime, no wp_mail), so Groddle sends them itself (SiteMail)
 * on the site's own transport, here the engine's log transport (minn_mail {"transport":"log"}, read back with
 * MailLog); a failed send is an SMTP server that is not there. The engine's wp_mail seam (Handoff) is a tripwire:
 * nothing may reach it. PHP's error log goes to a scratch file, read back for the failure lines. The database (test_groddle_stripe_<hex>) is made here and dropped at the end; every person is made up.
 *
 *   php tests/fixtures/stripe/stripe-support.php <engine public/minn> <groddle-afternoon-site> <data.json> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $dataJson, $host, $user, $pass] = $argv;
$scratch = sys_get_temp_dir() . '/groddle-stripe-' . bin2hex(random_bytes(4));
mkdir($scratch . '/game/contribute', 0777, true);
copy($dataJson, $scratch . '/game/contribute/data.json');
mkdir($scratch . '/public/wp-content', 0777, true);
define('ABSPATH', $scratch . '/public/');
// The failure lines Supports writes (error_log) land here, read back at the end.
ini_set('log_errors', '1');
ini_set('error_log', $scratch . '/php-error.log');
define('MINN_ENGINE_DIR', $engine);
// The site secret StripeKeys seals with (wp-config.php's on a real site).
define('SECURE_AUTH_KEY', 'fixture secure auth key ' . str_repeat('x', 40));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\AdminContribute;
use Groddle\Minn\AdminStripe;
use Groddle\Minn\Contribute;
use Groddle\Minn\ContributeLedger;
use Groddle\Minn\DonatePages;
use Groddle\Minn\StaticRoot;
use Groddle\Minn\StripeKeys;
use Groddle\Minn\StripeWebhook;
use Groddle\Minn\Supports;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Outbound;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\RouteMiss;
use Minn\RestError;
use Minn\Mail\MailLog;
use Minn\Mail\MailSettings;
use Minn\Runtime\Handoff;
use Minn\Runtime\Runtime;

const PREFIX = 'wp_';
const ADMIN = 1;
const PLAYER = 2;   // signed in (an old form of theirs still sends named=1, which is ignored)
const OTHER = 3;    // signed in: another player

// Made-up keys, put together here so no key-shaped literal sits in the file.
$pk = 'pk' . '_test_' . str_repeat('P', 24);
$sk = 'sk' . '_test_' . str_repeat('S', 20) . 'k4242';
$wh = 'whsec' . '_' . str_repeat('W', 24) . 'w9999';
$live = ['sk' . '_live_' . str_repeat('L', 24), 'pk' . '_live_' . str_repeat('L', 24), 'rk' . '_live_' . str_repeat('L', 24)];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

/** The form fields Stripe was sent, decoded (nested brackets as arrays). */
/** Whether a call to the fake Stripe was made with a live key (it answers in live mode then, as Stripe does). */
function liveCall(Outbound $o): bool
{
    return str_contains(implode("\n", $o->headers), 'Bearer ' . 'sk' . '_live_') || str_contains(implode("\n", $o->headers), 'Bearer ' . 'rk' . '_live_');
}

function formOf(Outbound $o): array
{
    parse_str((string) $o->body, $f);
    return $f;
}

$name = 'test_groddle_stripe_' . bin2hex(random_bytes(4));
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
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', post_type varchar(20) NOT NULL DEFAULT 'post', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('timezone_string', 'UTC');
    $site->setOption('groddle_static_root', $scratch . '/game');
    foreach ([[ADMIN, 'zz-admin', 'administrator'], [PLAYER, 'Zz Tester', 'subscriber'], [OTHER, 'Zz Other', 'subscriber']] as [$id, $display, $role]) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", gmdate('Y-m-d H:i:s'), $display]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
    }
    $caps = Capabilities::fromDb($db);
    // PLAYER's character (the name the emails use; the username player-2 must never show).
    $db->execute('INSERT INTO ' . $db->table('groddle_players') . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [PLAYER, 'Zz Tester', 'zztester', gmdate('Y-m-d H:i:s')]);

    // == The mailer: the site's own transport, as on a page with no WordPress layer ==
    // Every email lands in the engine's mail log; $mailWorks(false) points the transport at an SMTP server that isn't
    // there, so a send fails. The wp_mail seam must never be asked (no layer here): it only counts.
    $mailLog = MailLog::forSite();
    $mailWorks = static function (bool $works) use ($site): void {
        $site->setOption(MailSettings::OPTION, json_encode($works ? ['transport' => 'log'] : ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 1, 'encryption' => 'none']));
    };
    $mailWorks(true);
    $handoffMails = 0;
    Handoff::bind(['mail' => static function () use (&$handoffMails): bool {
        $handoffMails++;
        return true;
    }]);
    $mails = static fn (): array => array_map(static fn (array $m): array => ['to' => (string) ($m['to'][0] ?? ''), 'subject' => (string) $m['subject'], 'body' => (string) $m['body'], 'from' => (string) $m['from']], is_file($mailLog) ? MailLog::read($mailLog) : []);
    $mailsOut = static function () use ($mails): array {
        return array_map(static fn (array $m): array => ['to' => $m['to'], 'subject' => $m['subject']], $mails());
    };
    $errorLog = static fn (): array => array_values(array_filter(array_map(static fn (string $l): string => (string) preg_replace('/^\[[^\]]*\] /', '', $l), is_file($scratch . '/php-error.log') ? (file($scratch . '/php-error.log', FILE_IGNORE_NEW_LINES) ?: []) : []), static fn (string $l): bool => str_contains($l, 'Groddle Afternoon:')));

    // == The fake Stripe: answers by path, keeps what it was sent ==
    $n = 0;
    $sessions = [];   // id => the session Stripe would read back
    $fail = ['create' => false, 'balance' => false, 'receipt' => false];
    $fake = new Fake([
        'api.stripe.com/v1/balance' => static function (Outbound $o) use (&$fail): mixed {
            return $fail['balance']
                ? Fake::reply(['error' => ['type' => 'invalid_request_error', 'message' => 'Invalid API Key provided: ' . 'sk' . '_test_' . str_repeat('Q', 20) . 'zzzz']], 401)
                : ['object' => 'balance', 'livemode' => liveCall($o), 'available' => [['amount' => 0, 'currency' => 'usd']]];
        },
        'api.stripe.com/v1/checkout/sessions/*' => static function (Outbound $o) use (&$sessions): mixed {
            $id = basename((string) parse_url($o->url, PHP_URL_PATH));
            return $sessions[$id] ?? Fake::reply(['error' => ['message' => 'No such checkout.session']], 404);
        },
        'api.stripe.com/v1/checkout/sessions' => static function (Outbound $o) use (&$n, &$sessions, &$fail): mixed {
            if ($fail['create']) {
                return Fake::reply(['error' => ['message' => 'Something went wrong']], 500);
            }
            $f = formOf($o);
            $id = (liveCall($o) ? 'cs_live_fixture' : 'cs_test_fixture') . str_pad((string) ++$n, 6, '0', STR_PAD_LEFT);
            $s = ['id' => $id, 'object' => 'checkout.session', 'mode' => $f['mode'], 'status' => 'open', 'payment_status' => 'unpaid', 'livemode' => liveCall($o),
                'url' => 'https://checkout.stripe.com/c/pay/' . $id, 'metadata' => $f['metadata'] ?? [], 'amount_total' => (int) $f['line_items'][0]['price_data']['unit_amount'], 'currency' => 'usd',
                'customer' => $f['customer'] ?? null, 'client_reference_id' => $f['client_reference_id'] ?? null];
            $sessions[$id] = $s;
            return $s;
        },
        'api.stripe.com/v1/billing_portal/sessions' => static fn (Outbound $o): array => ['id' => 'bps_fixture', 'url' => 'https://billing.stripe.com/p/session/test_fixture'],
        // Receipts, read on click: an invoice's hosted page, a payment_intent's charge receipt (only when expanded).
        'api.stripe.com/v1/invoices/*' => static function (Outbound $o) use (&$fail): mixed {
            $id = basename((string) parse_url($o->url, PHP_URL_PATH));
            return $fail['receipt'] ? Fake::reply(['error' => ['message' => 'Something went wrong']], 500)
                : ['id' => $id, 'object' => 'invoice', 'status' => 'paid', 'hosted_invoice_url' => 'https://invoice.stripe.com/i/acct_fixture/test_' . $id];
        },
        'api.stripe.com/v1/payment_intents/*' => static function (Outbound $o) use (&$fail): mixed {
            $id = basename((string) parse_url($o->url, PHP_URL_PATH));
            $expanded = str_contains(urldecode((string) parse_url($o->url, PHP_URL_QUERY)), 'expand[0]=latest_charge');
            return $fail['receipt'] ? Fake::reply(['error' => ['message' => 'Something went wrong']], 500)
                : ['id' => $id, 'object' => 'payment_intent', 'status' => 'succeeded', 'latest_charge' => $expanded ? ['id' => 'ch_fixture', 'object' => 'charge', 'receipt_url' => 'https://pay.stripe.com/receipts/payment/test_' . $id] : 'ch_fixture'];
        },
    ]);
    $http = $fake->http(['https://api.stripe.com/v1/']);

    $readerFor = static fn (int $as): Reader => $as > 0 ? Reader::forUser($as, $caps, '', 'token-' . $as) : Reader::anonymous();
    $request = static fn (Method $method, string $path, mixed $body = null, array $headers = [], array $query = [], array $form = []): Request => new Request($method, $path, $query, $headers, [], $body === null ? '' : (is_string($body) ? $body : (string) json_encode($body)), true, 'groddle.test', $form, [], '203.0.113.7');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, $readerFor($as), $http);
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $json = json_decode($r->body, true);
            return ['status' => $r->status, 'headers' => $r->headers] + (is_array($json) ? ['body' => $json] : ['html' => $r->body]);
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        } catch (RouteMiss) {
            return ['status' => 404, 'miss' => true];
        }
    };
    $admin = static function (Method $method, string $path, mixed $body = null, array $query = []) use ($request, $seams, $answer): array {
        $r = $request($method, '/groddle/v1/admin/stripe' . $path, $body, [], $query);
        $routes = new AdminStripe($seams(ADMIN, $r));
        $fn = match (true) {
            $path === '' => 'show',
            $path === '/keys' => $method === Method::Delete ? 'removeKeys' : 'saveKeys',
            $path === '/test' => 'test',
            $path === '/settings' => 'settings',
            $path === '/mode' => 'setMode',
        };
        return $answer(static fn () => $routes->{$fn}($r));
    };
    $root = StaticRoot::fromSite(new Seams($db, $site, $request(Method::Get, '/'), Reader::anonymous(), $http));
    $page = static function (int $as, Method $method, string $path, array $form = [], array $headers = [], array $query = []) use ($request, $seams, $answer, $root): array {
        $r = $request($method, $path, null, $headers, $query, $form);
        $pages = new DonatePages($seams($as, $r), $root);
        if (str_starts_with($path, DonatePages::RECEIPT)) {
            return $answer(static fn () => $pages->receipt($r, trim(substr($path, strlen(DonatePages::RECEIPT)), '/')));
        }
        $fn = match ($path) {
            DonatePages::BASE => 'chooser',
            DonatePages::CHECKOUT => 'checkout',
            DonatePages::THANKS => 'thanks',
            DonatePages::CANCELLED => 'cancelled',
            DonatePages::MANAGE => 'manage',
        };
        return $answer(static fn () => $pages->{$fn}($r));
    };
    $hook = static function (string $body, ?string $signature) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, '/groddle/v1/stripe/webhook', $body, $signature === null ? [] : ['stripe-signature' => $signature]);
        return $answer(static fn () => (new StripeWebhook($seams(0, $r)))->receive($r));
    };
    $event = static fn (string $id, string $type, array $object, bool $livemode = false): string => (string) json_encode(['id' => $id, 'object' => 'event', 'type' => $type, 'livemode' => $livemode, 'data' => ['object' => $object]]);
    $nonce = static fn (int $as): string => Nonce::create($as, 'token-' . $as);
    $row = static fn (int $id): ?array => $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' WHERE id = ?', [$id]);
    $count = static fn (string $t): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table($t));
    $originOk = ['origin' => 'https://groddle.test'];

    // == Before any key: the chooser is the site's 404, the console shows nothing saved, the shrine is GitHub Sponsors ==
    $out['before'] = [
        'state' => $admin(Method::Get, '')['body'],
        'chooser' => $page(0, Method::Get, DonatePages::BASE),
        'webhook' => $hook($event('evt_fixture000', 'checkout.session.completed', ['id' => 'cs_test_x']), null),
    ];
    // The switch on without keys: still the 404 until keys are ready. Then off again (the default).
    $out['before']['onWithoutKeys'] = $admin(Method::Put, '/settings', ['enabled' => true])['body'];
    $out['before']['chooserOnWithoutKeys'] = $page(0, Method::Get, DonatePages::BASE)['status'];
    $admin(Method::Put, '/settings', ['enabled' => false]);

    // == Keys: live keys refused, a pair saved, never sent back ==
    $out['keys'] = [
        'live' => array_map(static fn (string $k) => $admin(Method::Put, '/keys', str_starts_with($k, 'pk') ? ['publishable' => $k, 'secret' => $sk] : ['publishable' => $pk, 'secret' => $k]), $live),
        'swapped' => $admin(Method::Put, '/keys', ['publishable' => $sk, 'secret' => $pk]),
        'alone' => $admin(Method::Put, '/keys', ['publishable' => $pk]),
        'save' => $admin(Method::Put, '/keys', ['publishable' => $pk, 'secret' => $sk, 'webhook' => $wh]),
    ];
    $out['keys']['state'] = $admin(Method::Get, '');
    $stored = (string) $site->option(StripeKeys::OPTION);
    $everything = json_encode($out['keys']);
    $out['keys']['leak'] = [
        'secretInAnswers' => str_contains($everything, $sk) || str_contains($everything, substr($sk, 8, 20)),
        'webhookInAnswers' => str_contains($everything, $wh) || str_contains($everything, substr($wh, 6, 20)),
        'secretInOption' => str_contains($stored, $sk) || str_contains($stored, substr($sk, 8, 20)),
        'webhookInOption' => str_contains($stored, $wh),
        'autoload' => (string) $db->value('SELECT autoload FROM ' . $db->table('options') . ' WHERE option_name = ?', [StripeKeys::OPTION]),
        'opens' => StripeKeys::fromSite($site)->secret() === $sk && StripeKeys::fromSite($site)->webhookSecret() === $wh,
        'otherKeyOpens' => StripeKeys::fromSite($site, 'another site secret ' . str_repeat('y', 40))->secret(),
        'log' => $db->rows('SELECT kind, detail FROM ' . $db->table('groddle_admin_actions') . ' ORDER BY id'),
    ];
    $out['keys']['leak']['inLog'] = str_contains(json_encode($out['keys']['leak']['log']), substr($sk, 8, 20));
    // Replace the webhook secret alone: the pair stays.
    $wh2 = 'whsec' . '_' . str_repeat('V', 24) . 'v1111';
    $out['keys']['replaceWebhook'] = $admin(Method::Put, '/keys', ['webhook' => $wh2])['body']['keys'] ?? null;
    $admin(Method::Put, '/keys', ['webhook' => $wh]);

    // == Test connection ==
    $out['test'] = ['ok' => $admin(Method::Post, '/test')['body']];
    $fail['balance'] = true;
    $out['test']['refused'] = $admin(Method::Post, '/test')['body'];
    $fail['balance'] = false;

    // == The switch: off by default, keys or not; the pages are the site's 404 until it is on ==
    $site->deleteOption(Supports::ENABLED_OPTION);
    $out['switch'] = [
        'state' => $admin(Method::Get, '')['body'],
        'offered' => Supports::offered($site),
        'chooser' => $page(0, Method::Get, DonatePages::BASE),
        'playerChooser' => $page(PLAYER, Method::Get, DonatePages::BASE),
        'checkout' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000'], $originOk),
        'thanks' => $page(0, Method::Get, DonatePages::THANKS, [], [], ['session_id' => 'cs_test_notours00000']),
        'cancelled' => $page(0, Method::Get, DonatePages::CANCELLED),
        'sent' => count($fake->sent('api.stripe.com/v1/checkout/sessions')),
    ];
    $out['switch']['on'] = $admin(Method::Put, '/settings', ['enabled' => true])['body'];
    $out['switch']['offeredAfter'] = Supports::offered($site);
    $out['switch']['autoload'] = (string) $db->value('SELECT autoload FROM ' . $db->table('options') . ' WHERE option_name = ?', [Supports::ENABLED_OPTION]);
    $out['switch']['log'] = json_decode((string) $db->value('SELECT detail FROM ' . $db->table('groddle_admin_actions') . ' ORDER BY id DESC LIMIT 1'), true);

    // == The chooser and Checkout ==
    $out['chooser'] = [
        'anon' => $page(0, Method::Get, DonatePages::BASE),
        'player' => $page(PLAYER, Method::Get, DonatePages::BASE),
    ];
    $before = count($fake->sent('api.stripe.com/v1/checkout/sessions'));
    $out['checkout'] = [
        'noOrigin' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000']),
        'otherOrigin' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000'], ['origin' => 'https://evil.test']),
        'badNonce' => $page(PLAYER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000', '_wpnonce' => 'abcdef0123'], $originOk),
        'notPreset' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '777'], $originOk),
        'tooSmall' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => 'custom', 'custom' => '1'], $originOk),
        'tooBig' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'month', 'amount' => 'custom', 'custom' => '500'], $originOk),
        'priceField' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500', 'unit_amount' => '1', 'cents' => '1'], $originOk),
    ];
    $out['checkout']['sentBeforeGood'] = count($fake->sent('api.stripe.com/v1/checkout/sessions')) - $before;
    $sent = $fake->sent('api.stripe.com/v1/checkout/sessions');
    $out['checkout']['anonParams'] = formOf(end($sent));
    $out['checkout']['anonHeaders'] = end($sent)->headers;
    $out['checkout']['player'] = $page(PLAYER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'month', 'amount' => 'custom', 'custom' => '7.50', 'named' => '1', '_wpnonce' => $nonce(PLAYER)]);
    $sent = $fake->sent('api.stripe.com/v1/checkout/sessions');
    $out['checkout']['playerParams'] = formOf(end($sent));
    $out['checkout']['anonNamed'] = $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '2500', 'named' => '1'], ['referer' => 'https://groddle.test/contribute/support/']);
    $fail['create'] = true;
    $out['checkout']['stripeDown'] = $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500'], $originOk);
    $fail['create'] = false;
    $out['checkout']['rows'] = $db->rows('SELECT id, kind, cents, status, user_id, named, session_id FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id');
    // The throttle: OTHER tries again and again.
    $tries = [];
    for ($i = 0; $i < DonatePages::CHECKOUT_LIMIT + 1; $i++) {
        $tries[] = $page(OTHER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500', '_wpnonce' => $nonce(OTHER)])['status'];
    }
    $out['checkout']['throttle'] = $tries;

    // == The webhook: a one-time payment settles once ==
    $anon = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . " WHERE kind = 'once' AND cents = 500 AND user_id = 0 AND session_id IS NOT NULL ORDER BY id LIMIT 1");
    $paid = ['id' => $anon['session_id'], 'object' => 'checkout.session', 'mode' => 'payment', 'status' => 'complete', 'payment_status' => 'paid', 'amount_total' => 500, 'currency' => 'usd',
        'payment_intent' => 'pi_fixture0001', 'customer' => null, 'customer_details' => ['email' => 'zz-anon@groddle.test', 'name' => 'Zz Card Name'], 'metadata' => ['groddle' => '1', 'support_id' => (string) $anon['id']]];
    $body = $event('evt_fixture001', 'checkout.session.completed', $paid);
    $now = time();
    $out['webhook'] = [
        'good' => $hook($body, StripeWebhook::sign($body, $wh, $now)),
        'replayed' => $hook($body, StripeWebhook::sign($body, $wh, $now)),
        'badSignature' => $hook($body, StripeWebhook::sign($body, $wh . 'x', $now)),
        'stale' => $hook($event('evt_fixture002', 'checkout.session.completed', $paid), StripeWebhook::sign($event('evt_fixture002', 'checkout.session.completed', $paid), $wh, $now - 600)),
        'tampered' => $hook(str_replace('"amount_total":500', '"amount_total":5', $body), StripeWebhook::sign($body, $wh, $now)),
        'noHeader' => $hook($body, null),
        'otherType' => $hook($event('evt_fixture003', 'charge.refunded', ['id' => 'ch_x']), StripeWebhook::sign($event('evt_fixture003', 'charge.refunded', ['id' => 'ch_x']), $wh, $now)),
        'live' => $hook($b = str_replace('"livemode":false', '"livemode":true', $event('evt_fixture004', 'checkout.session.completed', $paid)), StripeWebhook::sign($b, $wh, $now)),
        'notOurs' => $hook($b = $event('evt_fixture005', 'checkout.session.completed', ['id' => 'cs_test_elsewhere000', 'status' => 'complete', 'payment_status' => 'paid', 'metadata' => []]), StripeWebhook::sign($b, $wh, $now)),
    ];
    // The same payment seen again under a new event id (Stripe's async_payment_succeeded) is not counted twice.
    $out['webhook']['sameIntent'] = $hook($b = $event('evt_fixture006', 'checkout.session.async_payment_succeeded', $paid), StripeWebhook::sign($b, $wh, $now));
    $out['webhook']['row'] = $row((int) $anon['id']);
    $out['webhook']['payments'] = $db->rows('SELECT support_id, ref, cents FROM ' . $db->table(Supports::PAYMENTS) . ' ORDER BY id');
    $out['webhook']['events'] = $db->rows('SELECT event_id, outcome FROM ' . $db->table(Supports::EVENTS) . ' ORDER BY event_id');
    $out['webhook']['thanks'] = $page(0, Method::Get, DonatePages::THANKS, [], [], ['session_id' => $anon['session_id']]);
    $out['webhook']['mails'] = $mailsOut();
    $out['webhook']['mailBody'] = $mails()[0]['body'] ?? '';
    $out['webhook']['mailFrom'] = $mails()[0]['from'] ?? null;

    // == The thanks page settles a monthly support without a webhook ==
    $monthly = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' WHERE user_id = ? AND kind = ? ORDER BY id LIMIT 1', [PLAYER, 'month']);
    $sessions[$monthly['session_id']] = array_replace($sessions[$monthly['session_id']], ['status' => 'complete', 'payment_status' => 'paid', 'subscription' => 'sub_fixture0001', 'customer' => 'cus_fixture0001', 'invoice' => 'in_fixture0001']);
    // The mail fails on the thanks page's settle: logged, and the claim is let go, so the page loaded again sends it.
    $mailWorks(false);
    $out['thanks'] = [
        'unknown' => $page(0, Method::Get, DonatePages::THANKS, [], [], ['session_id' => 'cs_test_notours00000']),
        'player' => $page(PLAYER, Method::Get, DonatePages::THANKS, [], [], ['session_id' => $monthly['session_id']]),
        'reads' => count($fake->sent('api.stripe.com/v1/checkout/sessions/' . $monthly['session_id'])),
    ];
    $mailWorks(true);
    $out['thanks']['mailsAfterFail'] = $mailsOut();
    $out['thanks']['claimAfterFail'] = $row((int) $monthly['id'])['thanks_mailed_at'];
    $out['thanks']['errorLogAfterFail'] = $errorLog();
    $out['thanks']['monthlyId'] = (int) $monthly['id'];
    // Loaded again (no webhook yet): the live support's thanks is owed, so this page sends it; once more sends nothing.
    $out['thanks']['again'] = $page(PLAYER, Method::Get, DonatePages::THANKS, [], [], ['session_id' => $monthly['session_id']])['status'];
    $out['thanks']['mailsAfterAgain'] = $mailsOut();
    $out['thanks']['againTwice'] = $page(0, Method::Get, DonatePages::THANKS, [], [], ['session_id' => $monthly['session_id']])['status'];
    $out['thanks']['mailsAfterTwice'] = count($mails());
    $out['thanks']['readsAfter'] = count($fake->sent('api.stripe.com/v1/checkout/sessions/' . $monthly['session_id']));
    $out['thanks']['row'] = $row((int) $monthly['id']);
    // The webhook for the same session and the first invoice changes nothing more.
    $done = $sessions[$monthly['session_id']];
    $out['thanks']['webhookAfter'] = $hook($b = $event('evt_fixture010', 'checkout.session.completed', $done), StripeWebhook::sign($b, $wh, $now));
    $out['thanks']['mails'] = $mailsOut();
    $out['thanks']['mailBody'] = $mails()[1]['body'] ?? '';
    $inv = static fn (string $id, int $cents, bool $newShape) => $newShape
        ? ['id' => $id, 'object' => 'invoice', 'amount_paid' => $cents, 'currency' => 'usd', 'customer' => 'cus_fixture0001', 'parent' => ['subscription_details' => ['subscription' => 'sub_fixture0001', 'metadata' => ['support_id' => (string) $monthly['id']]]]]
        : ['id' => $id, 'object' => 'invoice', 'amount_paid' => $cents, 'currency' => 'usd', 'customer' => 'cus_fixture0001', 'subscription' => 'sub_fixture0001'];
    $out['invoices'] = [
        'first' => $hook($b = $event('evt_fixture011', 'invoice.paid', $inv('in_fixture0001', 750, true)), StripeWebhook::sign($b, $wh, $now)),
        'second' => $hook($b = $event('evt_fixture012', 'invoice.paid', ['customer_email' => 'zz-billing@groddle.test'] + $inv('in_fixture0002', 750, false)), StripeWebhook::sign($b, $wh, $now)),
        'secondAgain' => $hook($b = $event('evt_fixture013', 'invoice.paid', $inv('in_fixture0002', 750, true)), StripeWebhook::sign($b, $wh, $now)),
    ];
    $out['invoices']['row'] = $row((int) $monthly['id']);
    $out['invoices']['mails'] = count($mails());

    // == Receipts: Your support lists the payments; Receipt asks Stripe on click, for the payment's owner only ==
    $payId = static fn (string $ref): int => (int) $db->value('SELECT id FROM ' . $db->table(Supports::PAYMENTS) . ' WHERE ref = ?', [$ref]);
    $receiptOf = static fn (string $ref): string => DonatePages::RECEIPT . $payId($ref) . '/';
    $receiptCalls = static fn (): int => count($fake->sent('api.stripe.com/v1/invoices/*')) + count($fake->sent('api.stripe.com/v1/payment_intents/*'));
    $out['receipts'] = [
        'ids' => [$payId('in_fixture0001'), $payId('in_fixture0002'), $payId('pi_fixture0001')],
        'list' => $page(PLAYER, Method::Get, DonatePages::BASE),
        'otherPlayer' => $page(OTHER, Method::Get, $receiptOf('in_fixture0002')),
        'visitor' => $page(0, Method::Get, $receiptOf('in_fixture0002')),
        'visitorsPayment' => $page(PLAYER, Method::Get, $receiptOf('pi_fixture0001')),
        'missing' => $page(PLAYER, Method::Get, DonatePages::RECEIPT . '999999/'),
        'callsAfterRefusals' => $receiptCalls(),
        'mine' => $page(PLAYER, Method::Get, $receiptOf('in_fixture0002')),
    ];
    $out['receipts']['invoiceUrl'] = array_values(array_map(static fn (Outbound $o): string => $o->url, $fake->sent('api.stripe.com/v1/invoices/*')));
    $fail['receipt'] = true;
    $out['receipts']['stripeDown'] = $page(PLAYER, Method::Get, $receiptOf('in_fixture0001'));
    $fail['receipt'] = false;

    // == The Contribute page names no supporter (Austin 2026-12-06: support gives nothing back), and Manage support ==
    // A row from before then that asked to be named (named = 1) changes nothing: the block, drawn through its seam as
    // the site draws it, never reads names.
    $db->execute('UPDATE ' . $db->table(Supports::TABLE) . ' SET named = 1 WHERE user_id = ?', [PLAYER]);
    $data = json_decode((string) file_get_contents($dataJson), true);
    $shrineSeams = $seams(0, $request(Method::Get, '/contribute/'));
    (new ReflectionProperty(Seams::class, 'dir'))->setValue($shrineSeams, $extension);
    Contribute::register($shrineSeams, $root);
    $out['shrine'] = [
        'legacyNamed' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Supports::TABLE) . ' WHERE named = 1 AND status = ?', ['active']),
        'block' => (string) $shrineSeams->registrations()->blocks['groddle/contribute-shrine']['render'](['hint' => 'Click the shrine', 'footer' => 'Footer words'], ''),
        'html' => Contribute::shrine($data, 'Click the shrine', 'Footer words', DonatePages::BASE),
        'sponsors' => Contribute::shrine($data, 'Click the shrine', 'Footer words'),
    ];
    $out['manage'] = [
        'mine' => $page(PLAYER, Method::Get, DonatePages::BASE),
        'go' => $page(PLAYER, Method::Post, DonatePages::MANAGE, ['_wpnonce' => $nonce(PLAYER)]),
        'badNonce' => $page(PLAYER, Method::Post, DonatePages::MANAGE, ['_wpnonce' => 'x']),
        'nothing' => $page(OTHER, Method::Post, DonatePages::MANAGE, ['_wpnonce' => $nonce(OTHER)]),
        'anon' => $page(0, Method::Post, DonatePages::MANAGE, [], $originOk),
    ];
    $portal = $fake->sent('api.stripe.com/v1/billing_portal/sessions');
    $out['manage']['portalParams'] = $portal === [] ? null : formOf($portal[0]);
    $out['manage']['portalCalls'] = count($portal);

    // == Switched off: the pages are the 404 again, but Manage support and the webhook keep working ==
    $admin(Method::Put, '/settings', ['enabled' => false]);
    $out['off'] = [
        'anonChooser' => $page(0, Method::Get, DonatePages::BASE),
        'playerChooser' => $page(PLAYER, Method::Get, DonatePages::BASE),
        'otherChooser' => $page(OTHER, Method::Get, DonatePages::BASE),
        'manage' => $page(PLAYER, Method::Post, DonatePages::MANAGE, ['_wpnonce' => $nonce(PLAYER)]),
        'checkout' => $page(PLAYER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500', '_wpnonce' => $nonce(PLAYER)]),
        'receipt' => $page(PLAYER, Method::Get, $receiptOf('in_fixture0001')),
    ];

    // == Subscription changes ==
    $sub = static fn (string $status, bool $cancelAtEnd) => ['id' => 'sub_fixture0001', 'object' => 'subscription', 'status' => $status, 'cancel_at_period_end' => $cancelAtEnd, 'customer' => 'cus_fixture0001', 'metadata' => ['support_id' => (string) $monthly['id']]];
    $out['subscription'] = [
        'endsAtPeriod' => $hook($b = $event('evt_fixture020', 'customer.subscription.updated', $sub('active', true)), StripeWebhook::sign($b, $wh, $now)),
        'rowEnding' => $row((int) $monthly['id']),
        'deleted' => $hook($b = $event('evt_fixture021', 'customer.subscription.deleted', $sub('canceled', false)), StripeWebhook::sign($b, $wh, $now)),
        'rowDeleted' => $row((int) $monthly['id']),
        'manageAfter' => $page(PLAYER, Method::Post, DonatePages::MANAGE, ['_wpnonce' => $nonce(PLAYER)])['status'],
    ];
    $out['subscription']['mails'] = $mailsOut();
    $out['subscription']['mailBody'] = array_reverse($mails())[0]['body'] ?? '';
    // The same end told again under another event id: the support's own claim keeps it to one email.
    $out['subscription']['deletedAgain'] = $hook($b = $event('evt_fixture022', 'customer.subscription.deleted', $sub('canceled', false)), StripeWebhook::sign($b, $wh, $now));
    $out['subscription']['mailsAfterAgain'] = count($mails());
    // Switched off with nothing left to manage: the supporter still sees their payments, and Receipt still works.
    $out['subscription']['chooserAfterEnd'] = $page(PLAYER, Method::Get, DonatePages::BASE);
    $out['subscription']['otherAfterEnd'] = $page(OTHER, Method::Get, DonatePages::BASE);
    $out['subscription']['receiptAfterEnd'] = $page(PLAYER, Method::Get, $receiptOf('in_fixture0002'));
    $admin(Method::Put, '/settings', ['enabled' => true]);

    // == Every payment is a Contribute ledger gift (Austin 2026-12-06): owed until the ledger is imported, added
    // by the import; then each new payment at once, once per Stripe reference ==
    $site->setOption('groddle_stripe_ledger_gifts', '0');   // the old console toggle's row, left behind: ignored
    $owed = static fn (): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Supports::PAYMENTS) . ' WHERE gift_id = 0 AND cents > 0');
    $stripeGifts = static fn (): array => $db->rows('SELECT given_on, source, cents FROM ' . $db->table(ContributeLedger::GIFTS) . " WHERE source LIKE 'Stripe%' ORDER BY id");
    $out['ledger'] = [
        'oldToggle' => $admin(Method::Put, '/settings', ['ledgerGifts' => true]),
        'owedBefore' => $owed(),
        'giftsBeforeImport' => $count(ContributeLedger::GIFTS),
    ];
    $import = new AdminContribute(new Seams($db, $site, $req = $request(Method::Post, '/groddle/v1/admin/contribute/import'), $readerFor(ADMIN), $http));
    $imported = $import->import($req);
    $out['ledger']['import'] = $imported->status;
    $out['ledger']['importText'] = json_decode($imported->body, true)['text'] ?? '';
    $out['ledger']['importLog'] = json_decode((string) $db->value('SELECT detail FROM ' . $db->table('groddle_admin_actions') . ' ORDER BY id DESC LIMIT 1'), true);
    $out['ledger']['backfilled'] = $stripeGifts();
    $out['ledger']['owedAfter'] = $owed();
    $out['ledger']['importAgain'] = json_decode($import->import($req)->body, true)['text'] ?? '';
    $out['ledger']['afterAgain'] = count($stripeGifts());
    $out['ledger']['today'] = gmdate('Y-m-d');
    $giftsBefore = $count(ContributeLedger::GIFTS);
    // A signed-in player's one-time payment (their old form still sends named=1): a gift at once; the replay and the same payment under another event add none.
    $page(PLAYER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000', 'named' => '1', '_wpnonce' => $nonce(PLAYER)]);
    $s1 = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id DESC LIMIT 1');
    $paid1 = ['id' => $s1['session_id'], 'status' => 'complete', 'payment_status' => 'paid', 'amount_total' => 1000, 'currency' => 'usd', 'payment_intent' => 'pi_fixture0030', 'metadata' => ['support_id' => (string) $s1['id']]];
    $hook($b = $event('evt_fixture030', 'checkout.session.completed', $paid1), StripeWebhook::sign($b, $wh, $now));
    $hook($b, StripeWebhook::sign($b, $wh, $now));
    $hook($b = $event('evt_fixture033', 'checkout.session.async_payment_succeeded', $paid1), StripeWebhook::sign($b, $wh, $now));
    $out['ledger']['afterOne'] = $count(ContributeLedger::GIFTS) - $giftsBefore;
    $out['ledger']['settings'] = $admin(Method::Put, '/settings', ['portalLogin' => 'https://billing.stripe.com/p/login/test_fixture00'])['body'];
    $out['ledger']['badPortal'] = $admin(Method::Put, '/settings', ['portalLogin' => 'https://evil.test/login']);
    // A signed-in player's (named=1 sent, ignored) and an anonymous supporter's payments become gifts, neither named.
    $page(PLAYER, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '2500', 'named' => '1', '_wpnonce' => $nonce(PLAYER)]);
    $s2 = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id DESC LIMIT 1');
    $hook($b = $event('evt_fixture031', 'checkout.session.completed', ['id' => $s2['session_id'], 'status' => 'complete', 'payment_status' => 'paid', 'amount_total' => 2500, 'currency' => 'usd', 'payment_intent' => 'pi_fixture0031', 'metadata' => ['support_id' => (string) $s2['id']]]), StripeWebhook::sign($b, $wh, $now));
    $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500'], $originOk);
    $s3 = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id DESC LIMIT 1');
    $sessions[$s3['session_id']] = array_replace($sessions[$s3['session_id']], ['status' => 'complete', 'payment_status' => 'paid', 'payment_intent' => 'pi_fixture0032']);
    $page(0, Method::Get, DonatePages::THANKS, [], [], ['session_id' => $s3['session_id']]);
    $hook($b = $event('evt_fixture032', 'checkout.session.completed', $sessions[$s3['session_id']]), StripeWebhook::sign($b, $wh, $now));
    // A later month of the monthly support (an invoice), then the same invoice again.
    $hook($b = $event('evt_fixture034', 'invoice.paid', $inv('in_fixture0009', 750, true)), StripeWebhook::sign($b, $wh, $now));
    $hook($b = $event('evt_fixture035', 'invoice.paid', $inv('in_fixture0009', 750, false)), StripeWebhook::sign($b, $wh, $now));
    $out['ledger']['gifts'] = array_reverse($db->rows('SELECT source, cents FROM ' . $db->table(ContributeLedger::GIFTS) . ' ORDER BY id DESC LIMIT 4'));
    $out['ledger']['onGifts'] = $count(ContributeLedger::GIFTS) - $giftsBefore;
    $out['ledger']['owedAtEnd'] = $owed();
    $out['ledger']['dupGiftIds'] = (int) $db->value('SELECT COUNT(*) - COUNT(DISTINCT gift_id) FROM ' . $db->table(Supports::PAYMENTS) . ' WHERE gift_id > 0');
    // What the Contribute page draws: the ledger's money in, Stripe's lines among the rest.
    $book = ContributeLedger::loadSafely($db);
    $out['ledger']['pageIn'] = array_values(array_filter($book['in'] ?? [], static fn (array $g): bool => str_starts_with((string) $g['source'], 'Stripe')));
    $out['ledger']['chooserAnon'] = $page(0, Method::Get, DonatePages::BASE);

    // == A one-time receipt: the payment_intent read with its latest charge expanded ==
    $out['receipts']['intent'] = $page(PLAYER, Method::Get, $receiptOf('pi_fixture0031'));
    $pis = $fake->sent('api.stripe.com/v1/payment_intents/*');
    $out['receipts']['intentUrl'] = $pis === [] ? null : end($pis)->url;
    // Nothing the receipts read was stored: no receipt address in any of our tables.
    $out['receipts']['stored'] = json_encode([$db->rows('SELECT * FROM ' . $db->table(Supports::TABLE)), $db->rows('SELECT * FROM ' . $db->table(Supports::PAYMENTS)), $db->rows('SELECT * FROM ' . $db->table('options')), $db->rows('SELECT * FROM ' . $db->table(Supports::EVENTS))]);
    $out['receipts']['stored'] = (bool) preg_match('#invoice\.stripe\.com|pay\.stripe\.com|receipts/payment#', $out['receipts']['stored']);
    // Clicking again and again is throttled per player, before Stripe is asked.
    $tries = [];
    for ($i = 0; $i < DonatePages::RECEIPT_LIMIT + 1; $i++) {
        $tries[] = $page(PLAYER, Method::Get, $receiptOf('pi_fixture0031'))['status'];
    }
    $out['receipts']['throttle'] = ['last' => end($tries), 'calls' => $receiptCalls(), 'limit' => DonatePages::RECEIPT_LIMIT];

    // == The console's list, and every key removed ==
    $out['console'] = $admin(Method::Get, '')['body'];
    $out['removeWebhook'] = $admin(Method::Delete, '/keys', null, ['only' => 'webhook'])['body']['keys'] ?? null;
    $out['webhookWithout'] = $hook($b = $event('evt_fixture040', 'invoice.paid', $inv('in_fixture0003', 750, true)), StripeWebhook::sign($b, $wh, $now));
    $out['removeAll'] = $admin(Method::Delete, '/keys')['body'] ?? null;
    $out['afterRemove'] = [
        'chooser' => $page(0, Method::Get, DonatePages::BASE)['status'],
        'checkout' => $page(0, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '500'], $originOk),
        'option' => $site->option(StripeKeys::OPTION),
        'cancelled' => $page(0, Method::Get, DonatePages::CANCELLED),
        'receipt' => $page(OTHER, Method::Get, $receiptOf('in_fixture0001')),
        'receiptOwner' => $page(PLAYER, Method::Get, $receiptOf('in_fixture0001')),
    ];
    $out['mails'] = $mailsOut();
    $out['errorLog'] = $errorLog();
    $out['layer'] = ['booted' => Runtime::booted(), 'wpMail' => function_exists('wp_mail'), 'handoffMails' => $handoffMails];
    $logs = json_encode([$db->rows('SELECT * FROM ' . $db->table('groddle_admin_actions')), $db->rows('SELECT * FROM ' . $db->table(Supports::EVENTS)), is_file($scratch . '/php-error.log') ? (string) file_get_contents($scratch . '/php-error.log') : '']);
    $out['mailLeak'] = array_values(array_filter(array_unique(array_column($mails(), 'to')), static fn (string $to): bool => str_contains((string) $logs, $to)));

    // == Live mode (Austin 2026-12-07): two sets of keys, the mode chosen in the console ==
    $lpk = 'pk' . '_live_' . str_repeat('M', 24);
    $lsk = 'sk' . '_live_' . str_repeat('N', 20) . 'n7777';
    $lwh = 'whsec' . '_' . str_repeat('Z', 24) . 'z5555';
    $admin(Method::Put, '/keys', ['publishable' => $pk, 'secret' => $sk, 'webhook' => $wh]);
    $admin(Method::Put, '/settings', ['enabled' => true]);
    $mailsAt = count($mails());
    $giftsAt = $count(ContributeLedger::GIFTS);
    // A test support left open at Checkout before the switch to live.
    $page(ADMIN, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '1000', '_wpnonce' => $nonce(ADMIN)]);
    $openTest = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id DESC LIMIT 1');
    $out['modes'] = [
        'start' => $admin(Method::Get, ''),
        'liveNoKeys' => $admin(Method::Put, '/mode', ['mode' => 'live']),
        'badMode' => $admin(Method::Put, '/mode', ['mode' => 'production']),
        'testKeyInLive' => $admin(Method::Put, '/keys', ['mode' => 'live', 'publishable' => $pk, 'secret' => $lsk]),
        'liveKeyInTest' => $admin(Method::Put, '/keys', ['mode' => 'test', 'secret' => $lsk]),
        'livePair' => $admin(Method::Put, '/keys', ['mode' => 'live', 'publishable' => $lpk, 'secret' => $lsk]),
    ];
    $out['modes']['liveNoWebhook'] = $admin(Method::Put, '/mode', ['mode' => 'live']);
    $out['modes']['stillTest'] = StripeKeys::fromSite($site)->mode();
    $out['modes']['liveWebhook'] = $admin(Method::Put, '/keys', ['mode' => 'live', 'webhook' => $lwh]);
    $out['modes']['testLiveConnection'] = $admin(Method::Post, '/test', ['mode' => 'live'])['body'] ?? null;
    $out['modes']['switchOnline'] = $admin(Method::Put, '/mode', ['mode' => 'live']);
    $out['modes']['state'] = $admin(Method::Get, '')['body'];
    $out['modes']['removeLive'] = $admin(Method::Delete, '/keys', null, ['mode' => 'live']);
    $out['modes']['removeLiveWebhook'] = $admin(Method::Delete, '/keys', null, ['mode' => 'live', 'only' => 'webhook']);
    $out['modes']['log'] = array_map(static fn (array $r): array => json_decode((string) $r['detail'], true), $db->rows('SELECT detail FROM ' . $db->table('groddle_admin_actions') . " WHERE detail LIKE '%stripe_mode%' OR detail LIKE '%\"mode\":\"live\"%' ORDER BY id"));
    $stored = (string) $site->option(StripeKeys::OPTION);
    $out['modes']['leak'] = [
        'liveSecretInAnswers' => str_contains(json_encode($out['modes']), substr($lsk, 8, 20)),
        'liveWebhookInAnswers' => str_contains(json_encode($out['modes']), substr($lwh, 6, 20)),
        'liveSecretInOption' => str_contains($stored, substr($lsk, 8, 20)),
        'liveWebhookInOption' => str_contains($stored, substr($lwh, 6, 20)),
        'opens' => StripeKeys::fromSite($site)->secret('live') === $lsk && StripeKeys::fromSite($site)->webhookSecret('live') === $lwh && StripeKeys::fromSite($site)->secret('test') === $sk,
    ];
    // Checkout in live mode: the live key, a live session, a live row; the chooser drops the test-card line.
    $out['modes']['chooser'] = $page(0, Method::Get, DonatePages::BASE);
    $out['modes']['checkout'] = $page(ADMIN, Method::Post, DonatePages::CHECKOUT, ['kind' => 'once', 'amount' => '2500', '_wpnonce' => $nonce(ADMIN)]);
    $sent = $fake->sent('api.stripe.com/v1/checkout/sessions');
    $out['modes']['checkoutLiveKey'] = liveCall(end($sent));
    $liveRow = $db->row('SELECT * FROM ' . $db->table(Supports::TABLE) . ' ORDER BY id DESC LIMIT 1');
    $out['modes']['liveRow'] = ['livemode' => (int) $liveRow['livemode'], 'session' => (string) $liveRow['session_id']];
    $livePaid = ['id' => $liveRow['session_id'], 'object' => 'checkout.session', 'status' => 'complete', 'payment_status' => 'paid', 'amount_total' => 2500, 'currency' => 'usd', 'payment_intent' => 'pi_fixturelive1', 'customer_details' => ['email' => 'zz-live@groddle.test'], 'metadata' => ['support_id' => (string) $liveRow['id']]];
    $testPaid = ['id' => $openTest['session_id'], 'object' => 'checkout.session', 'status' => 'complete', 'payment_status' => 'paid', 'amount_total' => 1000, 'currency' => 'usd', 'payment_intent' => 'pi_fixturetest9', 'customer_details' => ['email' => 'zz-testlate@groddle.test'], 'metadata' => ['support_id' => (string) $openTest['id']]];
    // The webhook, per mode: each event checked against its own mode's secret.
    $out['modes']['webhook'] = [
        'liveSignedTest' => $hook($b = $event('evt_fixture050', 'checkout.session.completed', $livePaid, true), StripeWebhook::sign($b, $wh, $now)),
        'testSignedLive' => $hook($b = $event('evt_fixture051', 'checkout.session.completed', $testPaid, false), StripeWebhook::sign($b, $lwh, $now)),
        'liveClaimFlipped' => $hook(str_replace('"livemode":true', '"livemode":false', $b = $event('evt_fixture052', 'checkout.session.completed', $livePaid, true)), StripeWebhook::sign($b, $lwh, $now)),
        'testEventForLiveRow' => $hook($b = $event('evt_fixture053', 'checkout.session.completed', $livePaid, false), StripeWebhook::sign($b, $wh, $now)),
        'live' => $hook($b = $event('evt_fixture054', 'checkout.session.completed', $livePaid, true), StripeWebhook::sign($b, $lwh, $now)),
        'test' => $hook($b = $event('evt_fixture055', 'checkout.session.completed', $testPaid, false), StripeWebhook::sign($b, $wh, $now)),
    ];
    $out['modes']['rows'] = [
        'live' => array_intersect_key($row((int) $liveRow['id']), array_flip(['status', 'livemode', 'paid_cents'])),
        'test' => array_intersect_key($row((int) $openTest['id']), array_flip(['status', 'livemode', 'paid_cents', 'thanks_mailed_at'])),
    ];
    $out['modes']['payments'] = $db->rows('SELECT ref, cents, livemode, gift_id > 0 AS gifted FROM ' . $db->table(Supports::PAYMENTS) . " WHERE ref IN ('pi_fixturelive1', 'pi_fixturetest9') ORDER BY ref");
    $out['modes']['newGifts'] = array_slice($db->rows('SELECT source, cents FROM ' . $db->table(ContributeLedger::GIFTS) . ' ORDER BY id'), $giftsAt);
    $out['modes']['newMails'] = array_map(static fn (array $m): string => $m['to'], array_slice($mails(), $mailsAt));
    // The import's owed gifts skip a test payment in live mode.
    $out['modes']['owedInLive'] = (new Supports($db, $site, $http))->giftsOwed($now);
    $out['modes']['console'] = $admin(Method::Get, '')['body'];
    // Back to test: allowed at any time; then the live set can be removed.
    $out['modes']['backToTest'] = $admin(Method::Put, '/mode', ['mode' => 'test']);
    $out['modes']['chooserTest'] = $page(0, Method::Get, DonatePages::BASE);
    $out['modes']['removeLiveAfter'] = $admin(Method::Delete, '/keys', null, ['mode' => 'live']);
    $out['modes']['testKeysKept'] = StripeKeys::fromSite($site)->ready('test');
    // The Contribute page's own count (Austin 2026-12-27): people who give every month now, one person once, never a Checkout left open or a stopped one.
    $db->execute('DELETE FROM ' . $db->table(Supports::TABLE));
    foreach ([['month', 500, 'active', 'cus_a', 1, 1], ['month', 300, 'active', 'cus_a', 1, 2], ['month', 1000, 'past_due', 'cus_b', 1, 3], ['month', 700, 'open', 'cus_c', 1, 0], ['month', 900, 'canceled', 'cus_d', 1, 4], ['once', 5000, 'paid', 'cus_e', 1, 1], ['month', 2500, 'active', 'cus_t', 0, 1]] as [$kind, $cents, $status, $who, $live, $paid]) {
        $db->execute('INSERT INTO ' . $db->table(Supports::TABLE) . ' (kind, cents, status, customer_id, livemode, payments, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())', [$kind, $cents, $status, $who, $live, $paid]);
    }
    $admin(Method::Put, '/mode', ['mode' => 'live']);
    $out['monthlyNow'] = ['test' => (new Supports($db, $site, $http))->counts(false), 'count' => (new Supports($db, $site, $http))->monthly()];
    $out['network'] = array_values(array_unique(array_map(static fn (Outbound $o): string => (string) parse_url($o->url, PHP_URL_HOST), $fake->sent())));
} finally {
    $root2 = connect($host, $user, $pass);
    $root2->query("DROP DATABASE IF EXISTS `{$name}`");
    @unlink($scratch . '/game/contribute/data.json');
    @rmdir($scratch . '/game/contribute');
    @rmdir($scratch . '/game');
    @unlink($mailLog ?? '');
    @unlink($scratch . '/php-error.log');
    @rmdir($scratch . '/public/wp-content');
    @rmdir($scratch . '/public');
    @rmdir($scratch);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
