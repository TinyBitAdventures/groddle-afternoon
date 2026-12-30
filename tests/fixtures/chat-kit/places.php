<?php
/** I1341 on a throwaway database (kit.php): how far each player has read, and what is new after it. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\ChatPlaces;
use Groddle\Minn\Groups;

chatKit($argv, static function (ChatKit $k): array {
    $get = static fn (int $as): mixed => $k->call($as, ChatPlaces::class, 'all')[1]['places'] ?? null;
    $k->line(101, 'global', 8, 'Before you came.');
    $k->line(102, 'group:5', 8, 'Pies on Thursday.');
    $out = ['first' => $get(7), 'outsider' => $get(10), 'out' => $get(0)];
    $k->line(103, 'global', 8, 'One.');
    $k->line(104, 'global', 7, 'My own.');
    $k->line(105, 'global', 9, 'From somebody I block.');
    $k->line(106, 'global', 10, 'A reply.', 103);
    $k->line(107, 'global', 10, 'Two.');
    $k->line(108, 'global', 10, 'Deleted.');
    $k->entry(['k' => 'delete', 'lid' => 108, 'by' => 1, 'at' => $k->now * 1000]);
    $k->line(109, 'group:5', 8, 'And cake.');
    $out['new'] = $get(7);
    $out['moved'] = [$k->entry(['k' => 'read', 'id' => 7, 'room' => 'global', 'lid' => 103]), $k->entry(['k' => 'read', 'id' => 7, 'room' => 'global', 'lid' => 102]), $k->entry(['k' => 'read', 'id' => 7, 'room' => 'nowhere', 'lid' => 103])];
    $out['after'] = $get(7);
    foreach (range(1, 130) as $i) {
        $k->line(1000 + $i, 'global', 11, "Marble {$i}");
    }
    $out['many'] = $get(7)['global'];
    $k->db->execute('DELETE FROM ' . $k->db->table(Groups::MEMBERS) . ' WHERE user_id = 7');
    $out['left'] = array_keys($get(7));
    return $out;
});
