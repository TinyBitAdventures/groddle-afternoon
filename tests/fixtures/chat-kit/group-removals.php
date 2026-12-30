<?php
/** I960 on a throwaway database (kit.php): removing a member, keeping them out, letting them back. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\GroupRemovals;
use Groddle\Minn\Groups;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\Logins;
use Groddle\Minn\Notifications;

chatKit($argv, static function (ChatKit $k): array {
    // Pie Club (5): Clover (8) leads it, Pipkin (7) is in it; Yarrow, Bramble and Tansy join.
    $k->db->execute('UPDATE ' . $k->db->table(Groups::TABLE) . " SET mode = 'public' WHERE id = 5");
    foreach ([10, 11, 12] as $i => $u) {
        $k->insert(Groups::MEMBERS, ['group_id' => 5, 'user_id' => $u, 'role' => $u === 12 ? 'officer' : 'member', 'joined_at' => "2026-12-1{$i} 00:00:00"]);
    }
    // Marmalade (9) is another character of Yarrow's (10).
    (new Logins($k->db))->link(9, 10, time());
    $r = GroupRemovals::class;
    $remove = static fn (int $as, int $who, array $body = []): array => $k->call($as, $r, 'remove', $body, ['id' => '5', 'uid' => (string) $who]);
    $ids = static fn (array $a): mixed => isset($a[1]['people']) ? array_column($a[1]['people'], 'id') : $a[1];
    $out = ['member' => $remove(7, 10)[1], 'officer' => $remove(12, 10)[1], 'outsider' => $remove(1, 10)[1], 'self' => $remove(8, 8)[1], 'nobody' => $remove(8, 1)[1]];
    $gone = $remove(8, 7);
    $out['removed'] = [$gone[0], $ids($gone), $gone[1]['removed'] ?? null, $gone[1]['keptOut'] ?? null];
    $join = static fn (int $as): mixed => (static fn (array $a): mixed => $a[1]['joined'] ?? $a[1])($k->call($as, Groups::class, 'join', [], ['id' => '5']));
    $out['may join again'] = $join(7);
    $kept = $remove(8, 10, ['keepOut' => true]);
    $out['kept'] = [$kept[1]['keptOut'], $kept[1]['removed']];
    $invite = static fn (int $as, int $who): mixed => (static fn (array $a): mixed => $a[1]['invited'] ?? $a[1])($k->call($as, Groups::class, 'inviteSomeone', ['id' => $who], ['id' => '5']));
    $out['out'] = [$join(10), $join(9), $invite(11, 10), $invite(11, 9), $join(9), $k->call(10, Groups::class, 'askToJoin', [], ['id' => '5'])[1]];
    $out['only the administrator sees who'] = array_key_exists('keptOut', $k->call(12, Groups::class, 'show', null, ['id' => '5'])[1]);
    $out['bell'] = array_map(static fn (array $x): array => [$x['kind'], $x['text'], $x['from']], array_values(array_filter($k->call(10, Notifications::class, 'list')[1]['items'], static fn (array $x): bool => $x['kind'] === 'group')));
    $back = static fn (int $as): mixed => $k->call($as, $r, 'letBack', [], ['id' => '5', 'uid' => '10']);
    $out['back'] = [$back(12)[1], $back(8)[1]['keptOut'], $join(10)];
    // A hall: two a day (two are gone already).
    $k->insert(LedgerHall::TABLE, ['claim_id' => 'c1', 'job_id' => 'job1', 'group_id' => 5, 'claimer_id' => 8, 'status' => 'built', 'claimed_at' => '2026-12-01 00:00:00']);
    $out['hall'] = $remove(8, 11)[1];
    $k->db->execute('UPDATE ' . $k->db->table(GroupRemovals::TABLE) . " SET removed_at = '2026-01-01 00:00:00'");
    $out['tomorrow'] = $ids($remove(8, 11));
    return $out;
});
