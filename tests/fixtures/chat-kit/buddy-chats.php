<?php
/** I1344 on a throwaway database (kit.php): private chats of buddies, and who can never read one. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\Buddies;
use Groddle\Minn\BuddyChats;
use Groddle\Minn\ChatExtras;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\ChatPlaces;
use Groddle\Minn\ChatSearch;

chatKit($argv, static function (ChatKit $k): array {
    $c = BuddyChats::class;
    $both = static function (int $a, int $b) use ($k): void {
        foreach ([[$a, $b], [$b, $a]] as [$x, $y]) {
            $k->insert(Buddies::TABLE, ['user_id' => $x, 'buddy_id' => $y, 'added_at' => '2026-12-01 00:00:00']);
        }
    };
    $both(7, 8);
    $both(7, 10);
    $both(8, 11);
    $both(7, 9); // and 7 blocks 9
    $k->insert(Buddies::TABLE, ['user_id' => 7, 'buddy_id' => 12, 'added_at' => '2026-12-01 00:00:00']); // one way
    $mine = static fn (array $r): mixed => isset($r[1]['buddyChats']) ? array_map(static fn (array $x): array => [$x['id'], $x['name'], array_column($x['people'], 'id')], $r[1]['buddyChats']) : $r[1];
    $start = static fn (int $as, array $body): array => $k->call($as, $c, 'start', $body);
    $out = ['nobody' => $start(7, ['people' => []])[1], 'one way' => $start(7, ['people' => [12]])[1], 'blocked' => $start(7, ['people' => [9]])[1], 'swear' => $start(7, ['people' => [8], 'name' => 'fuck'])[1], 'ten' => $start(7, ['people' => range(100, 109)])[1]];
    $made = $start(7, ['people' => [8, 10]]);
    $id = $made[1]['created'] ?? 0;
    $out['made'] = [$made[0], $id - BuddyChats::BASE, $mine($made), $made[1]['count'] ?? null];
    $out['again'] = $start(8, ['people' => [7]])[1]['created'] - BuddyChats::BASE;
    $out['same'] = $start(7, ['people' => [10, 8]])[1]['created'] === $id;
    $p = ['id' => (string) $id];
    $out['add'] = [$k->call(9, $c, 'add', ['people' => [7]], $p)[1], $k->call(8, $c, 'add', ['people' => [10]], $p)[1], $mine($k->call(8, $c, 'add', ['people' => [11]], $p))];
    $out['name'] = [$k->call(12, $c, 'rename', ['name' => 'Mine'], $p)[1], $mine($k->call(10, $c, 'rename', ['name' => ' Fork  search '], $p))];

    // Its lines: the four in it, and nobody else by any road there is.
    $room = "group:{$id}";
    $key = "group-{$id}";
    $k->line(501, $room, 8, 'the treasure is under the hall');
    $k->line(502, $room, 7, 'the treasure? no');
    $k->line(503, 'group:5', 8, 'no treasure here');
    $read = static fn (int $as): mixed => (static fn (array $r): mixed => isset($r[1]['lines']) ? count($r[1]['lines']) : $r[1])($k->call($as, ChatHistory::class, 'lines', null, ['key' => $key]));
    $out['read'] = [$read(7), $read(11), $read(12), $read(1)];
    $search = static fn (int $as, array $q): mixed => (static fn (array $r): mixed => isset($r[1]['lines']) ? array_column($r[1]['lines'], 'lid') : $r[1])($k->call($as, ChatSearch::class, 'search', null, [], $q));
    $out['search'] = [$search(7, ['q' => 'treasure']), $search(7, ['q' => 'treasure', 'c' => $key]), $search(1, ['q' => 'treasure'])];
    $out['audit sql'] = array_map(static fn (array $r): string => (string) $r['room'], $k->db->rows('SELECT DISTINCT room FROM ' . $k->db->table(ChatHistory::LINES) . ' WHERE ' . BuddyChats::notThese() . ' ORDER BY room'));
    $report = ChatHistory::groupReportSnapshot($k->db, $id, 8);
    $out['report'] = array_map(static fn (array $l): array => [$l['id'], $l['text']], $report);
    $extras = static fn (int $as): mixed => $k->call($as, ChatExtras::class, 'all', [], ['key' => $key])[1];
    $out['extras'] = [$extras(11)['can'], $extras(12)];
    [$s7] = $k->as(7);
    $out['places'] = array_key_exists($room, (new ChatPlaces($s7))->of(7));

    foreach ([7, 8, 10] as $who) {
        $k->call($who, $c, 'leave', [], $p);
    }
    $out['left'] = [$read(7), $read(11), $k->call(7, $c, 'leave', [], $p)[1]];
    $k->call(11, $c, 'leave', [], $p);
    $out['gone'] = (int) $k->db->value('SELECT COUNT(*) FROM ' . $k->db->table(ChatHistory::LINES) . ' WHERE room = ?', [$room]);
    $out['group kept'] = (int) $k->db->value('SELECT COUNT(*) FROM ' . $k->db->table(ChatHistory::LINES) . ' WHERE room = ?', ['group:5']);
    return $out;
});
