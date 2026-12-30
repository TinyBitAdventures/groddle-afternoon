<?php
/**
 * I958: the public count of what is on auction (groddle-afternoon-site src/LedgerAuction.php counts).
 * tests/encyclopedia-auctions-i958.test.js runs it.
 */

declare(strict_types=1);

require __DIR__ . '/w320-lib.php';

use Groddle\Minn\LedgerAuction;
use Minn\Db;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site, callable $as): array {
    w320player($db, 1, 'Zz Ada');
    $add = static function (string $c, int $n, int $cost, string $status = 'active', int $hours = 5) use ($db): void {
        $db->execute('INSERT INTO ' . $db->table(LedgerAuction::TABLE) . ' (id, seller_id, class_tsid, count, cost, fee, status, created_at, expires_at) VALUES (?, 1, ?, ?, ?, 3, ?, ?, ?)', [bin2hex(random_bytes(8)), $c, $n, $cost, $status, gmdate('Y-m-d H:i:s', time() - 3600), gmdate('Y-m-d H:i:s', time() + $hours * 3600)]);
    };
    $ask = static function (int $who) use ($as): array {
        [$seams, $request] = $as($who, '/groddle/v1/auctions/now');
        $a = (new LedgerAuction($seams))->counts($request);
        return ['status' => $a->status, 'body' => $a->body, 'cache' => $a->headers['Cache-Control'] ?? ''];
    };
    $out = ['none' => $ask(0)];
    $site->setOption(LedgerAuction::COUNT_OPTION, '', 'off');
    $add('cherry', 3, 10);
    $add('cherry', 10, 25);
    $add('cherry', 1, 1, 'bought');
    $add('cherry', 1, 1, 'cancelled');
    $add('cherry', 1, 1, 'active', -1); // over, and not swept yet
    $add('firefly_jar', 1, 85);
    $out['some'] = $ask(0);
    $add('firefly_jar', 1, 12);
    $out['kept'] = $ask(1);
    $old = json_decode((string) $site->option(LedgerAuction::COUNT_OPTION), true);
    $site->setOption(LedgerAuction::COUNT_OPTION, (string) json_encode(['at' => $old['at'] - LedgerAuction::COUNT_EVERY] + $old), 'off');
    $out['later'] = $ask(0);
    $site->setOption(LedgerAuction::COUNT_OPTION, '{"at":"x"', 'off');
    $out['broken'] = $ask(0);
    return $out;
});
