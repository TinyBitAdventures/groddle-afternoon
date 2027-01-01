<?php
/**
 * I1424: a group's page for somebody outside it (groddle-afternoon-site src/GroupVisit.php, GroupPages::join), and every
 * way round it a player could try. tests/group-visit-i1424.test.js runs it. The players and groups are made up.
 */

declare(strict_types=1);

require __DIR__ . '/../profiles/w320-lib.php';

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Buddies;
use Groddle\Minn\GroupPages;
use Groddle\Minn\GroupRemovals;
use Groddle\Minn\Groups;
use Groddle\Minn\PlayerGroups;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\RouteMiss;
use Minn\RestError;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site): array {
    $now = gmdate('Y-m-d H:i:s');
    foreach ([1 => 'Zz Ada', 2 => 'Zz Bea', 3 => 'Zz Cy', 4 => 'Zz Dot', 5 => 'Zz <Eve>', 6 => 'Zz Fay', 7 => 'Zz Gus'] as $id => $name) {
        w320player($db, $id, $name);
    }
    $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_registered, display_name) VALUES (9, 'staff', ?, 'staff')", [$now]);
    // 11 public, 12 by request, 13 private, 14 private with Cy invited, 15 public with Cy invited by somebody he blocks.
    foreach ([[11, 'Mushroom Hunters', 'public'], [12, 'The Slow Kettle', 'request'], [13, 'Secret Society', 'private'], [14, 'Quiet Ones', 'private'], [15, 'Loud Ones', 'public'], [16, 'Kept Shut', 'public']] as [$g, $name, $mode]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . ' (id, name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)', [$g, $name, strtolower($name), $g === 11 ? 'We hunt <b>mushrooms</b>.' : '', $mode, $now]);
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, joined_at) VALUES (?, 1, 'admin', ?)", [$g, $now]);
    }
    foreach ([[11, 2], [11, 4], [11, 5], [13, 2], [14, 5]] as [$g, $who]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$g, $who, $now]);
    }
    foreach ([[14, 3, 1], [15, 3, 4]] as [$g, $who, $by]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::INVITES) . ' (group_id, user_id, invited_by, invited_at) VALUES (?, ?, ?, ?)', [$g, $who, $by, $now]);
    }
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (4, 3, ?)', [$now]); // Dot blocks Cy.
    PlayerGroups::hide($db, 2, 11, true); // Bea leaves the group off her own page.
    $db->execute('INSERT INTO ' . $db->table(GroupRemovals::TABLE) . ' (group_id, user_id, login_id, removed_by, removed_at, group_name, keep_out) VALUES (16, 3, ?, 1, ?, ?, 1)', [(new Groddle\Minn\Logins($db))->loginOf(3), $now, 'Kept Shut']);

    $caps = Capabilities::fromDb($db);
    $call = static function (int $as, Method $m, string $path, array $query, string $body, \Closure $run) use ($db, $site, $caps): array {
        $r = $m === Method::Post ? new Request($m, $path, $query, ['content-type' => 'application/x-www-form-urlencoded'], [], $body, true, 'groddle.test') : new Request($m, $path, $query, [], [], $body, true, 'groddle.test');
        $s = new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? "token-{$as}" : ''));
        $asked = static fn (): int => (int) $db->row("SHOW SESSION STATUS LIKE 'Questions'")['Value'];
        $q = $asked();
        try {
            $a = $run($s, $r);
            $got = ['status' => $a->status, 'html' => $a->body, 'to' => $a->headers['Location'] ?? null, 'cache' => $a->headers['Cache-Control'] ?? null];
        } catch (RouteMiss) {
            $got = ['status' => 'miss'];
        } catch (RestError $e) {
            $got = ['status' => $e->status, 'code' => $e->errorCode, 'say' => $e->getMessage()];
        }
        return $got + ['queries' => $asked() - $q];
    };
    $page = static function (int $as, int $g, array $query = []) use ($call): array {
        $a = $call($as, Method::Get, "/chat/groups/{$g}/", $query, '', static fn (Seams $s, Request $r) => (new GroupPages($s))->manage($r, (string) $g));
        if (isset($a['html'])) {
            preg_match('~<section class="cx-conv cgroup.*</section>~s', $a['html'], $m);
            $a['pane'] = $m[0] ?? null;
            preg_match('~<title>(.*?)</title>~', $a['html'], $t);
            $a['title'] = $t[1] ?? null;
            $a['noindex'] = str_contains($a['html'], 'name="robots" content="noindex"');
        }
        return array_diff_key($a, ['html' => 1]);
    };
    $press = static function (int $as, int $g, array $form, string $tail = 'join', string $fn = 'join', array $args = []) use ($call, $db): array {
        $form += ['_wpnonce' => Nonce::create($as, "token-{$as}")];
        $a = $call($as, Method::Post, "/chat/groups/{$g}/{$tail}/", [], http_build_query($form), static fn (Seams $s, Request $r) => (new GroupPages($s))->{$fn}($r, (string) $g, ...$args));
        preg_match('~data-tone="bad">(.*?)</p>~s', $a['html'] ?? '', $m);
        return array_diff_key($a, ['html' => 1]) + ['said' => $m[1] ?? null, 'in' => $db->value('SELECT role FROM ' . $db->table(Groups::MEMBERS) . ' WHERE group_id = ? AND user_id = ?', [$g, $as])];
    };
    $rest = static fn (int $as, Method $m, string $fn, int $g, array $body = [], array $args = []): array => array_diff_key($call($as, $m, "/groddle/v1/groups/{$g}", [], (string) json_encode($body), static fn (Seams $s, Request $r) => (new Groups($s))->{$fn}($r, (string) $g, ...$args)), ['html' => 1, 'to' => 1, 'cache' => 1]);

    $out = ['signedOut' => [$page(0, 11), $page(0, 13), $page(0, 999)]];
    $out['public'] = $page(3, 11);
    $out['request'] = $page(3, 12);
    $out['staff'] = $page(9, 11);
    $out['private'] = [$page(3, 13), $page(3, 999)];
    $out['privateAsks'] = $page(3, 13, ['ask' => 'leave', 'said' => 'joined']);
    $out['invited'] = $page(3, 14);
    $out['invitedOther'] = $page(6, 14);
    $out['blockedInviter'] = $page(3, 15);
    $out['member'] = $page(2, 11);
    $out['lie'] = $page(3, 11, ['said' => 'joined']);

    // Every address under a private group and one that does not exist, as somebody outside.
    $tails = [['join', 'join', [], ['do' => 'join']], ['join', 'join', [], ['do' => 'accept']], ['join', 'join', [], ['do' => 'decline']], ['join', 'join', [], ['do' => 'ask']], ['join', 'join', [], []], ['edit', 'edit', [], ['name' => 'Mine now']], ['mode', 'mode', [], ['mode' => 'private']],
        ['leave', 'leave', [], ['confirm' => 'yes']], ['members/2', 'member', ['2'], ['role' => 'officer']], ['members/2/remove', 'remove', ['2'], ['confirm' => 'yes']], ['removed/2', 'letBack', ['2'], []], ['requests/2', 'answer', ['2'], ['answer' => 'yes']]];
    foreach ($tails as [$tail, $fn, $args, $form]) {
        $out['posts'][$tail . ' ' . ($form['do'] ?? '')] = [$press(3, 13, $form, $tail, $fn, $args), $press(3, 999, $form, $tail, $fn, $args)];
        $out['postsNoNonce'][] = [$press(3, 13, $form + ['_wpnonce' => 'nope'], $tail, $fn, $args)['status'], $press(3, 999, $form + ['_wpnonce' => 'nope'], $tail, $fn, $args)['status']];
        $out['postsSignedOut'][] = [$press(0, 13, $form, $tail, $fn, $args)['status'], $press(0, 999, $form, $tail, $fn, $args)['status']];
    }
    // The same through the game's own routes.
    foreach ([['show', Method::Get, [], []], ['join', Method::Post, [], []], ['askToJoin', Method::Post, [], []], ['inviteSomeone', Method::Post, ['id' => 6], []], ['edit', Method::Put, ['name' => 'Mine now'], []], ['setMember', Method::Put, ['role' => 'admin'], ['2']], ['accept', Method::Post, [], ['6']], ['turnDown', Method::Delete, [], ['6']], ['decline', Method::Delete, [], []], ['leave', Method::Delete, [], []]] as [$fn, $m, $body, $args]) {
        $out['rest'][$fn] = [$rest(3, $m, $fn, 13, $body, $args), $rest(3, $m, $fn, 999, $body, $args)];
    }

    // The presses.
    $out['badNonce'] = $press(3, 11, ['do' => 'join', '_wpnonce' => 'nope']);
    $out['othersNonce'] = $press(3, 11, ['do' => 'join', '_wpnonce' => Nonce::create(2, 'token-2')]);
    $out['staffJoins'] = $press(9, 11, ['do' => 'join']);
    $out['uninvitedAccept'] = $press(3, 11, ['do' => 'accept']);
    $out['uninvitedRequestAccept'] = $press(3, 12, ['do' => 'accept']);
    $out['walksIn'] = $press(3, 12, ['do' => 'join']);
    $out['keptOut'] = $press(3, 16, ['do' => 'join']);
    $out['nothing'] = $press(3, 11, ['do' => 'admin']);
    $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . ' (user_id, admin_user_id, reason, created_at) VALUES (7, 1, ?, ?)', ['test', $now]);
    $out['suspended'] = $press(7, 11, ['do' => 'join']);
    $out['join'] = $press(3, 11, ['do' => 'join']);
    $out['joinedPage'] = $page(3, 11, ['said' => 'joined']);
    $out['ask'] = $press(3, 12, ['do' => 'ask']);
    $out['askedPage'] = $page(3, 12);
    $out['accept'] = $press(3, 14, ['do' => 'accept']);
    $out['invitesLeft'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Groups::INVITES) . ' WHERE group_id = 14');
    $db->execute('DELETE FROM ' . $db->table(Groups::MEMBERS) . ' WHERE group_id = 14 AND user_id = 3');
    $db->execute('INSERT INTO ' . $db->table(Groups::INVITES) . ' (group_id, user_id, invited_by, invited_at) VALUES (14, 3, 1, ?)', [$now]);
    $out['declinePrivate'] = $press(3, 14, ['do' => 'decline']);
    $out['afterDecline'] = $page(3, 14);
    $out['acceptAfterDecline'] = $press(3, 14, ['do' => 'accept']);
    $out['declinePublic'] = $press(3, 15, ['do' => 'decline']);
    $out['declinedPage'] = $page(3, 15, ['said' => 'declined']);
    return $out;
});
