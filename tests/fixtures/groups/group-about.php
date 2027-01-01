<?php
/**
 * I1425: a group's longer About text (groddle-afternoon-site src/GroupAbout.php): who may write it, what is kept and
 * drawn, who sees it, and reporting it. tests/group-about-i1425.test.js runs it. The players and groups are made up.
 */

declare(strict_types=1);

require __DIR__ . '/../profiles/w320-lib.php';

use Groddle\Minn\CommunityText;
use Groddle\Minn\GroupAbout;
use Groddle\Minn\GroupPages;
use Groddle\Minn\GroupReports;
use Groddle\Minn\Groups;
use Groddle\Minn\TicketStore;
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
    $at = gmdate('Y-m-d H:i:s');
    foreach ([1 => 'Zz Ada', 2 => 'Zz Bea', 3 => 'Zz Cy', 4 => 'Zz Dot', 5 => 'Zz Eve'] as $id => $name) {
        w320player($db, $id, $name);
    }
    $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_registered, display_name) VALUES (9, 'staff', ?, 'staff')", [$at]);
    $db->execute('INSERT INTO ' . $db->table('usermeta') . " (user_id, meta_key, meta_value) VALUES (9, ?, ?)", [$db->table('capabilities'), serialize(['administrator' => true])]);
    $site->setOption($db->table('user_roles'), serialize(['administrator' => ['name' => 'Administrator', 'capabilities' => ['manage_options' => true, 'read' => true]]]));
    foreach ([11 => ['Piggy Route', 'public'], 12 => ['Night Miners', 'private']] as $gid => [$name, $mode]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . ' (id, name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)', [$gid, $name, strtolower($name), 'The short line.', $mode, $at]);
        foreach ([1 => 'admin', 2 => 'officer', 3 => 'member'] as $who => $role) {
            $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)', [$gid, $who, $role, $at]);
        }
    }
    $caps = Capabilities::fromDb($db);
    $seams = static function (int $as, Method $m, string $path, array $query, string $body, string $type) use ($db, $site, $caps): array {
        $r = new Request($m, $path, $query, $body === '' ? [] : ['content-type' => $type], [], $body, true, 'groddle.test');
        return [new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? "token-{$as}" : '')), $r];
    };
    $run = static function (\Closure $go): array {
        try {
            $a = $go();
            preg_match('~data-tone="bad">(.*?)</p>~s', $a->body, $bad);
            return ['status' => $a->status, 'to' => $a->headers['Location'] ?? null, 'said' => html_entity_decode($bad[1] ?? '', ENT_QUOTES), 'html' => $a->body];
        } catch (RouteMiss) {
            return ['status' => 'miss'];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };
    $post = static function (int $as, int $gid, string $do, array $form, ?string $nonce = null) use ($seams, $run): array {
        [$s, $r] = $seams($as, Method::Post, "/chat/groups/{$gid}/{$do}/", [], http_build_query($form + ['_wpnonce' => $nonce ?? Nonce::create($as, "token-{$as}")]), 'application/x-www-form-urlencoded');
        $a = $run(static fn () => $do === 'about' ? (new GroupAbout($s))->save($r, (string) $gid) : (new GroupAbout($s))->report($r, (string) $gid));
        $kept = str_contains($a['html'] ?? '', 'name="about"');
        unset($a['html']);
        return $a + ['kept' => $kept, 'text' => GroupAbout::of($s->db, $gid)];
    };
    $page = static function (int $as, int $gid, array $query = []) use ($seams, $run): array {
        [$s, $r] = $seams($as, Method::Get, "/chat/groups/{$gid}/", $query, '', '');
        $a = $run(static fn () => (new GroupPages($s))->manage($r, (string) $gid));
        $html = $a['html'] ?? '';
        preg_match('~<section class="cgroup-sec" aria-labelledby="cgroup-about">(.*?)</section>~s', $html, $sec);
        preg_match('~<div class="cpanel cpost-body cgroup-text">(.*?)</div>~s', $sec[1] ?? '', $text);
        preg_match('~cgroup-said" role="status"[^>]*>(.*?)</p>~s', $html, $said);
        return ['status' => $a['status'], 'text' => $text[1] ?? null, 'edit' => str_contains($sec[1] ?? '', '?ask=about'), 'report' => str_contains($sec[1] ?? '', '?ask=report'), 'down' => str_contains($sec[1] ?? '', 'value="clear"'),
            'form' => str_contains($sec[1] ?? '', 'name="about"'), 'why' => str_contains($sec[1] ?? '', 'name="why"'), 'short' => substr_count($html, 'The short line.'), 'said' => html_entity_decode($said[1] ?? '', ENT_QUOTES)];
    };
    $out = ['before' => [$page(1, 11), $page(3, 11), $page(4, 11)]];
    $words = "**House rules**\n- Be kind\n- Share the last rock\n\nSee [the Encyclopedia](https://groddle.test/encyclopedia/) or https://example.com/x\n<script>alert(1)</script> <img src=x onerror=alert(1)> [bad](javascript:alert(1))";
    $out['save'] = $post(1, 11, 'about', ['about' => $words]);
    $out['typed'] = $words;
    $out['after'] = [$page(1, 11), $page(3, 11), $page(4, 11), $page(9, 11)];
    $out['asks'] = [$page(1, 11, ['ask' => 'about']), $page(3, 11, ['ask' => 'about']), $page(4, 11, ['ask' => 'report']), $page(1, 11, ['ask' => 'report']), $page(0, 11)];
    $out['refused'] = ['officer' => $post(2, 11, 'about', ['about' => 'Mine now']), 'member' => $post(3, 11, 'about', ['about' => '']), 'outside' => $post(4, 11, 'about', ['about' => 'Hi']), 'signedOut' => $post(0, 11, 'about', ['about' => 'Hi']), 'nonce' => $post(1, 11, 'about', ['about' => 'Hi'], 'nope'), 'others' => $post(1, 11, 'about', ['about' => 'Hi'], Nonce::create(2, 'token-2')),
        'long' => $post(1, 11, 'about', ['about' => str_repeat('a', CommunityText::BODY_MAX + 1)]), 'staffWrites' => $post(9, 11, 'about', ['about' => 'Staff words']), 'list' => $post(1, 11, 'about', ['about' => ['x']])];
    $out['swear'] = [$post(1, 11, 'about', ['about' => 'What the fuck is this'])['text'], CommunityText::body('What the fuck is this')];
    $post(1, 11, 'about', ['about' => $words]);
    // Private: missing to anybody outside, by page, by form and by report.
    $post(1, 12, 'about', ['about' => 'The secret handshake']);
    $out['private'] = [$page(4, 12), $post(4, 12, 'about', ['about' => 'x'])['status'], $post(4, 12, 'report', [])['status'], $post(4, 99, 'about', ['about' => 'x'])['status'], $post(4, 99, 'report', [])['status'], $page(3, 12)['text']];
    // Reports.
    $tickets = static fn (): array => array_map(static fn (array $r): array => [(int) $r['player_user_id'], $r['subject'], $r['body']], $db->rows('SELECT t.player_user_id, t.subject, m.body FROM ' . $db->table(TicketStore::TABLE) . ' t JOIN ' . $db->table(TicketStore::MESSAGES) . ' m ON m.ticket_id = t.id ORDER BY t.id'));
    $out['reports'] = ['first' => $post(4, 11, 'report', ['why' => 'Rude <b>words</b>']), 'again' => $post(4, 11, 'report', []), 'own' => $post(1, 11, 'report', []), 'nonce' => $post(5, 11, 'report', [], 'x'), 'out' => $post(0, 11, 'report', [])];
    $out['tickets'] = $tickets();
    $post(1, 11, 'about', ['about' => 'Other words']);
    $out['reports']['changed'] = $post(4, 11, 'report', []);
    $out['saidReport'] = [$page(4, 11, ['said' => 'reported'])['said'], $page(4, 11, ['said' => 'joined'])['said']];
    [$s, $r] = $seams(5, Method::Post, '/groddle/v1/groups/11/report', [], '{"why":"From the sign"}', 'application/json');
    $out['sign'] = $run(static fn () => (new GroupReports($s))->report($r, '11'))['status'];
    // Staff take it down; then the administrator writes too often; then the group ends.
    $out['down'] = $post(9, 11, 'about', ['do' => 'clear']);
    for ($i = 0; $i < GroupAbout::CHANGES; $i++) {
        $last = $post(1, 11, 'about', ['about' => "Words {$i}"]);
    }
    $out['often'] = [$last['status'], $post(1, 11, 'about', ['about' => 'Once more'])['status'], $post(1, 11, 'about', ['about' => ' '])['text']];
    $post(1, 12, 'about', ['about' => 'x']);
    foreach ([2, 3, 1] as $who) {
        [$s, $r] = $seams($who, Method::Post, '/groddle/v1/groups/12/leave', [], '', '');
        $run(static fn () => (new Groups($s))->leave($r, '12'));
        $left[] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(GroupAbout::TABLE) . ' WHERE group_id = 12');
    }
    $out['ended'] = [$left, (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Groups::TABLE) . ' WHERE id = 12')];
    return $out;
});
