<?php
/**
 * I1406: the website's Groups page (groddle-afternoon-site src/GroupsPage.php) and the game's Find Groups on the same
 * list (Groups::listed). tests/groups-page-i1406.test.js runs it. The players and groups are made up.
 */

declare(strict_types=1);

require __DIR__ . '/../profiles/w320-lib.php';

use Groddle\Minn\Buddies;
use Groddle\Minn\Groups;
use Groddle\Minn\GroupsPage;
use Groddle\Minn\LedgerHall;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site): array {
    $at = static fn (int $ago): string => gmdate('Y-m-d H:i:s', time() - $ago);
    foreach ([1 => 'Zz Ada', 2 => 'Zz Bea', 3 => 'Zz Cy', 4 => 'Zz Dot', 5 => 'Zz Eve'] as $id => $name) {
        w320player($db, $id, $name);
    }
    $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_registered, display_name) VALUES (9, 'staff', ?, 'staff')", [$at(0)]);
    $group = static function (int $id, string $name, string $mode, int $age, array $in) use ($db, $at): void {
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . ' (id, name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)', [$id, $name, strtolower($name), 'Words.', $mode, $at($age)]);
        foreach ($in as $i => $who) {
            $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)', [$id, $who, $i === 0 ? 'admin' : 'member', $at($age)]);
        }
    };
    $group(11, 'Piggy Route', 'public', 86400 * 90, [1, 2, 3, 4]);
    $group(12, 'Herb Helpers', 'request', 86400 * 40, [1, 2, 4]);
    $group(13, 'Piggy Secrets', 'private', 86400, [1, 2, 4, 5]);
    $group(14, 'Night Miners', 'private', 86400 * 3, [2, 1]);
    $group(15, 'My Own Secret', 'private', 86400 * 4, [3]);
    $group(16, 'Loud Ones', 'public', 60, [4]);
    $group(17, '100_percent', 'public', 86400 * 2, [5]);
    foreach ([[14, 2], [16, 4]] as [$g, $by]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::INVITES) . ' (group_id, user_id, invited_by, invited_at) VALUES (?, 3, ?, ?)', [$g, $by, $at(50 - $g)]);
    }
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (3, 4, ?)', [$at(0)]); // Cy blocks Dot.
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, status, claimed_at, built_at) VALUES ('hc-1', '694', 11, 1, 'built', ?, ?)", [$at(9000), $at(900)]);
    $caps = Capabilities::fromDb($db);
    $call = static function (int $as, Method $m, string $path, array $query, array $form, \Closure $run) use ($db, $site, $caps): array {
        $r = new Request($m, $path, $query, $m === Method::Post ? ['content-type' => 'application/x-www-form-urlencoded'] : [], [], http_build_query($form), true, 'groddle.test');
        $a = $run(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? "token-{$as}" : '')), $r);
        return ['status' => $a->status, 'html' => $a->body, 'to' => $a->headers['Location'] ?? null, 'cache' => $a->headers['Cache-Control'] ?? null];
    };
    $page = static function (int $as, array $query = []) use ($call): array {
        $a = $call($as, Method::Get, '/chat/groups/', $query, [], static fn (Seams $s, Request $r) => (new GroupsPage($s))->index($r));
        $sections = [];
        preg_match_all('~<section class="cgroup-sec" aria-labelledby="cgroups-(\w+)">(.*?)</section>~s', $a['html'], $m, PREG_SET_ORDER);
        foreach ($m as [, $key, $inner]) {
            preg_match_all('~href="/chat/groups/(\d+)/".*?cx-label">(.*?)</span>.*?cx-last">(.*?)</span>~s', $inner, $rows, PREG_SET_ORDER);
            $sections[$key] = array_map(static fn (array $r): array => [(int) $r[1], html_entity_decode($r[2], ENT_QUOTES), html_entity_decode($r[3], ENT_QUOTES)], $rows);
        }
        preg_match('~cx-sec-groups.*?</section>~s', $a['html'], $rail);
        preg_match_all('~name="do" value="(\w+)"~', $a['html'], $do);
        return ['status' => $a['status'], 'cache' => $a['cache'], 'sections' => $sections, 'do' => $do[1], 'rail' => $rail[0] ?? null, 'noindex' => str_contains($a['html'], 'name="robots" content="noindex"'), 'secret' => array_values(array_filter(['Piggy Secrets', 'Night Miners', 'My Own Secret'], static fn (string $n): bool => str_contains($a['html'], $n))), 'start' => str_contains($a['html'], 'href="/chat/groups/new/"'), 'text' => html_entity_decode(trim((string) preg_replace('~\s+~', ' ', strip_tags((string) strstr((string) strstr($a['html'], 'cgroup-log'), '</main>', true)))), ENT_QUOTES)];
    };
    $find = static function (int $as, string $q) use ($call): array {
        $a = $call($as, Method::Get, '/groddle/v1/groups/search', ['q' => $q], [], static fn (Seams $s, Request $r) => (new Groups($s))->search($r));
        return array_map(static fn (array $g): array => [$g['name'], $g['members'], $g['member'], $g['hall'] !== null], json_decode($a['html'], true)['groups']);
    };
    $make = static function (int $as, array $form, ?string $nonce = null) use ($call, $db): array {
        $before = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Groups::TABLE));
        $a = $call($as, Method::Post, '/chat/groups/new/', [], $form + ['_wpnonce' => $nonce ?? Nonce::create($as, "token-{$as}")], static fn (Seams $s, Request $r) => (new GroupsPage($s))->create($r));
        preg_match('~data-tone="bad">(.*?)</p>~s', $a['html'], $m);
        return ['status' => $a['status'], 'to' => preg_replace('~/\d+/~', '/N/', (string) $a['to']), 'said' => html_entity_decode($m[1] ?? '', ENT_QUOTES), 'made' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Groups::TABLE)) - $before, 'kept' => str_contains($a['html'], 'value="Zz &amp; co"')];
    };
    $out = ['cy' => $page(3), 'eve' => $page(5), 'out' => $page(0), 'outFinds' => $page(0, ['q' => 'piggy']), 'staff' => $page(9)];
    $out['find'] = $page(3, ['q' => ' PIGGY ']);
    $out['none'] = $page(5, ['q' => 'night miners']);
    $out['wild'] = [$page(5, ['q' => '__']), $page(5, ['q' => '%%']), $page(5, ['q' => '0_p'])];
    $out['short'] = array_keys($page(5, ['q' => 'p'])['sections']);
    $out['list'] = $page(5, ['q' => ['a', 'b']])['status'];
    $out['game'] = [$find(3, ''), $find(3, 'piggy'), $find(3, 'secret')];
    $out['make'] = ['ok' => $make(5, ['name' => 'Salmon Club', 'description' => 'Fish.', 'mode' => 'request']), 'taken' => $make(5, ['name' => 'salmon club', 'mode' => 'public']), 'bad' => $make(5, ['name' => 'Zz & co', 'mode' => 'public']), 'mode' => $make(5, ['name' => 'Fine Name', 'mode' => 'secret']), 'nonce' => $make(5, ['name' => 'Fine Name', 'mode' => 'public'], 'nope'), 'out' => $make(0, ['name' => 'Fine Name', 'mode' => 'public']), 'staff' => $make(9, ['name' => 'Fine Name', 'mode' => 'public']), 'lists' => $make(5, ['name' => ['x'], 'mode' => ['public']])];
    $out['admin'] = $db->row('SELECT g.mode, m.role FROM ' . $db->table(Groups::TABLE) . ' g JOIN ' . $db->table(Groups::MEMBERS) . " m ON m.group_id = g.id WHERE g.name = 'Salmon Club' AND m.user_id = 5");
    for ($i = 0; $i < GroupsPage::SEARCHES; $i++) {
        $last = $page(4, ['q' => 'piggy']);
    }
    $out['slow'] = [$last['sections'], $page(4, ['q' => 'piggy'])];
    return $out;
});
