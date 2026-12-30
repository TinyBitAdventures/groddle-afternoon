<?php
/** I960 on a throwaway database (kit.php): a group's own board, who it is there for, and what never shows it. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\AdminCommunity;
use Groddle\Minn\Community;
use Groddle\Minn\CommunityPages;
use Groddle\Minn\GroupRemovals;
use Groddle\Minn\Groups;
use Groddle\Minn\Moderation;
use Minn\Http\Method;

chatKit($argv, static function (ChatKit $k): array {
    // Pie Club (5): Clover (8) leads it, Pipkin (7) and Yarrow (10) are in it; Bramble (11) is not; Austin (1) runs the site.
    $k->insert(Groups::MEMBERS, ['group_id' => 5, 'user_id' => 10, 'role' => 'member', 'joined_at' => '2026-12-10 00:00:00']);
    $c = Community::class;
    $page = static function (int $as, string $method, array $params, array $query = [], ?array $form = null) use ($k): array {
        [$s, $r] = $k->as($as, $query, '/', $form, $form === null ? Method::Get : Method::Post);
        try {
            $a = (new CommunityPages($s))->{$method}($r, ...$params);
            return [$a->status, $a->body, $a->headers ?? []];
        } catch (\Throwable $e) {
            return [$e instanceof \Minn\Http\RouteMiss || str_ends_with($e::class, 'RouteMiss') ? 404 : $e::class . ' ' . $e->getMessage(), '', []];
        }
    };
    $start = static fn (int $as, string $title = 'Pie night on Friday'): array => $k->call($as, $c, 'createRoute', ['title' => $title, 'body' => 'Bring a marzipan spoon.'], ['board' => 'group-5']);
    $out = ['start' => [$start(11)[1], $start(1)[1], $start(0)[1]]];
    $made = $start(7);
    $id = (string) $made[1]['thread']['id'];
    $first = (string) $made[1]['post']['id'];
    $out['made'] = [$made[0], $made[1]['url'], $made[1]['thread']['board']];
    $read = static fn (int $as): mixed => (static fn (array $a): mixed => $a[0] === 200 ? count($a[1]['posts']) : $a[1])($k->call($as, $c, 'threadRoute', null, ['id' => $id]));
    $list = static fn (int $as): mixed => (static fn (array $a): mixed => $a[0] === 200 ? [$a[1]['board']['name'], count($a[1]['threads'])] : $a[1])($k->call($as, $c, 'boardRoute', null, ['board' => 'group-5']));
    $slug = $id . '-pie-night-on-friday';
    $out['read'] = ['member' => [$list(10), $read(10)], 'outsider' => [$list(11), $read(11)], 'team' => [$list(1), $read(1)], 'visitor' => [$list(0), $read(0)]];
    $out['pages'] = [];
    foreach ([10, 11, 1, 0] as $as) {
        $out['pages'][$as] = [$page($as, 'board', ['group-5'])[0], $page($as, 'thread', ['group-5', $slug])[0], $page($as, 'newThread', ['group-5'])[0], $page($as, 'board', ['group-5'], ['q' => 'marzipan'])[0]];
    }
    $mine = $page(10, 'thread', ['group-5', $slug]);
    $out['page'] = ['noindex' => str_contains($mine[1], 'content="noindex"'), 'words' => str_contains($mine[1], 'marzipan'), 'canonical' => str_contains($mine[1], 'rel="canonical"'), 'store' => str_contains(json_encode($mine[2]), 'no-store'), 'description' => preg_match('/name="description" content="([^"]*)"/', $mine[1], $m) === 1 ? $m[1] : ''];
    $here = $page(10, 'board', ['group-5'], ['q' => 'marzipan']);
    $out['search'] = ['here' => str_contains($here[1], '>Pie night on Friday<'), 'all, a member' => str_contains($page(10, 'search', [], ['q' => 'marzipan'])[1], '>Pie night on Friday<'), 'all, the team' => str_contains($page(1, 'search', [], ['q' => 'marzipan'])[1], '>Pie night on Friday<')];
    $reply = static fn (int $as, string $body = 'I will bring jam.'): mixed => (static fn (array $a): mixed => $a[0] === 201 ? 'ok' : $a[1])($k->call($as, $c, 'replyRoute', ['body' => $body], ['id' => $id]));
    $out['reply'] = [$reply(10), $reply(11), $reply(1)];
    $react = static fn (int $as): mixed => (static fn (array $a): mixed => $a[0])($k->call($as, $c, 'reactRoute', ['e' => array_key_first(Groddle\Minn\CommunityText::reactions()), 'on' => true], ['id' => $first]));
    $out['react'] = [$react(10), $react(11)];
    $notices = static fn (int $as): array => array_column($k->call($as, $c, 'noticesRoute')[1]['notices'], 'text');
    $out['notice'] = $notices(7);
    // Pin and lock.
    $lead = static fn (int $as, array $want): mixed => (static fn (array $a): mixed => $a[0] === 200 ? [$a[1]['thread']['pinned'], $a[1]['thread']['locked']] : $a[1])($k->call($as, $c, 'leadRoute', $want, ['id' => $id]));
    $out['lead'] = [$lead(7, ['pinned' => true]), $lead(1, ['pinned' => true]), $lead(8, ['pinned' => true]), $lead(8, ['locked' => true]), $reply(10, 'One more thing.'), $lead(8, ['locked' => false])];
    $out['forms'] = [str_contains($page(8, 'thread', ['group-5', $slug])[1], 'value="unpin"'), str_contains($page(7, 'thread', ['group-5', $slug])[1], 'value="unpin"')];
    // What the team sees, before and after a report.
    $console = static fn (): array => [count($k->call(1, AdminCommunity::class, 'index', null, [], ['show' => 'all'])[1]['posts']), $read(1), $page(1, 'thread', ['group-5', $slug])[0]];
    $before = $console();
    $k->call(10, $c, 'reportRoute', ['why' => 'A test'], ['id' => $first]);
    $out['team'] = [$before, $console(), $reply(1, 'Hello from the team.'), $react(1)];
    // Removed from the group: gone at once, and what it had to tell them.
    $reply(10, 'Pipkin, are you coming?');
    $out['unread before'] = $k->call(7, $c, 'noticesRoute')[1]['unread'];
    $k->call(8, GroupRemovals::class, 'remove', [], ['id' => '5', 'uid' => '7']);
    $out['removed'] = [$list(7), $read(7), $page(7, 'thread', ['group-5', $slug])[0], $k->call(7, $c, 'noticesRoute')[1], $k->call(7, $c, 'editRoute', ['body' => 'Mine still?'], ['id' => $first])[1]];
    $out['boards'] = array_column($k->call(10, $c, 'boardsRoute')[1]['boards'], 'slug');
    // The last one out ends it.
    foreach ([10, 8] as $u) {
        $k->call($u, Groups::class, 'leave', [], ['id' => '5']);
    }
    $out['ended'] = $k->db->value('SELECT status FROM ' . $k->db->table(Community::THREADS) . ' WHERE id = ?', [$id]);
    $out['another group'] = $k->call(8, $c, 'boardRoute', null, ['board' => 'group-6'])[1];
    return $out;
});
