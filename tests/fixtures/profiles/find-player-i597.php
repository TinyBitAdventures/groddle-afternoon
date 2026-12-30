<?php
/** I597, tests/buddy-find-i597.test.js: ChatPeople::find's whole names and its limit. php ... <engine> <site> <host> <user> <pass> */

declare(strict_types=1);

require __DIR__ . '/w320-lib.php';
[, $engine, $extension, $host, $user, $pass] = $argv;

use Groddle\Minn\ChatPeople;
use Minn\RestError;

w320($engine, $extension, $host, $user, $pass, '/nowhere', static function ($db, $site, $as): array {
    w320player($db, 11, 'Ada');
    w320player($db, 12, 'Juniper Moss');
    w320player($db, 13, 'Pip');
    $find = static function (int $me, string $name) use ($as): array {
        [$minn, $r] = $as($me, '/', ['name' => $name]);
        try {
            $a = (new ChatPeople($minn))->find($r);
            return [$a->status, json_decode($a->body, true)];
        } catch (RestError $e) {
            return [$e->status, null];
        }
    };
    $out = ['max' => ChatPeople::FIND_LIMIT, 'whole' => $find(11, ' juniper  MOSS ')[1], 'part' => $find(11, 'juniper')[1], 'wild' => $find(11, 'juniper%')[1]];
    $n = 3;
    while ($n < 200 && ($last = $find(11, 'nobody')[0]) === 200) {
        $n++;
    }
    return $out + ['limit' => ['answered' => $n, 'status' => $last], 'other' => $find(13, 'nobody')[0]];
});
