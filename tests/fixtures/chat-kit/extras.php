<?php
/** I1345 on a throwaway database (kit.php): who may pin, ask and vote, and what is counted. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\ChatExtras;

chatKit($argv, static function (ChatKit $k): array {
    $c = ChatExtras::class;
    $all = static fn (int $as, string $key = 'group-5'): mixed => $k->call($as, $c, 'all', [], ['key' => $key])[1];
    $pin = static fn (int $as, string $key, int $lid, string $how = 'pin'): mixed => (static fn (array $r) => isset($r[1]['pins']) ? array_column($r[1]['pins'], 'lid') : $r[1])($k->call($as, $c, $how, [], ['key' => $key, 'lid' => (string) $lid]));
    $vote = static fn (int $as, int $lid, mixed $choices): mixed => (static fn (array $r) => isset($r[1]['poll']) ? [$r[1]['poll']['n'], $r[1]['poll']['voters'], $r[1]['poll']['mine']] : $r[1])($k->call($as, $c, 'vote', ['choices' => $choices], ['key' => 'group-5', 'lid' => (string) $lid]));
    $ask = static fn (int $as, string $key, array $body): mixed => $k->call($as, $c, 'start', $body, ['key' => $key])[1];
    foreach (range(101, 107) as $lid) {
        $k->line($lid, 'group:5', 8, "Line {$lid}");
    }
    $k->line(108, 'global', 9, 'From somebody 7 blocks.');
    $out = ['member' => $pin(7, 'group-5', 101), 'outsider' => $pin(10, 'group-5', 101), 'team in a group' => $pin(1, 'group-5', 101), 'player in global' => $pin(8, 'global', 108)];
    $out['officer'] = $pin(8, 'group-5', 101);
    $out['wrong room'] = $pin(8, 'group-5', 108);
    foreach (range(102, 106) as $lid) {
        usleep(2000);
        $out['most'] = $pin(8, 'group-5', $lid);
    }
    $k->entry(['k' => 'delete', 'lid' => 106, 'by' => 8, 'at' => $k->now * 1000]);
    $out['deleted'] = array_column($all(7)['pins'], 'lid');
    $out['unpin'] = $pin(8, 'group-5', 105, 'unpin');
    $out['team'] = $pin(1, 'global', 108);
    $out['blocked'] = [count($all(7, 'global')['pins']), count($all(10, 'global')['pins'])];
    $out['can'] = [$all(7)['can'], $all(8)['can'], $all(7, 'global')['can'], $all(1, 'global')['can']];

    $two = ['q' => 'Pie?', 'options' => ['Yes', 'No'], 'hours' => 24];
    $out['ask'] = [$ask(10, 'group-5', $two), $ask(7, 'global', $two), $ask(7, 'group-5', ['q' => ''] + $two), $ask(7, 'group-5', ['options' => ['Yes', 'yes ']] + $two), $ask(7, 'group-5', ['hours' => 9999] + $two), $ask(7, 'group-5', $two)];
    $poll = static fn (int $lid, int $multi, int $closes) => $k->insert(ChatExtras::POLLS, ['lid' => $lid, 'room' => 'group:5', 'author_id' => 8, 'question' => 'Pie?', 'options_json' => '["Yes","No","Cake"]', 'multi' => $multi, 'created_ms' => 1, 'closes_ms' => $closes]);
    $later = (int) (microtime(true) * 1000) + 3_600_000;
    $poll(107, 0, $later);
    $poll(104, 1, $later);
    $poll(103, 0, 5);
    $out['vote'] = [$vote(7, 107, [0]), $vote(8, 107, [0]), $vote(7, 107, [2]), $vote(7, 107, []), $vote(7, 107, [0, 1]), $vote(7, 107, [3]), $vote(7, 107, 'x'), $vote(10, 107, [0]), $vote(7, 103, [0]), $vote(7, 108, [0])];
    $out['many'] = $vote(7, 104, [2, 0, 0]);
    $out['close'] = [$k->call(7, $c, 'close', [], ['key' => 'group-5', 'lid' => '107'])[1], $k->call(8, $c, 'close', [], ['key' => 'group-5', 'lid' => '107'])[1]['poll']['closed'] ?? null, $vote(7, 107, [0])];
    $out['shown'] = array_map(static fn (array $p): array => [$p['lid'], $p['closed']], $all(7)['polls']);
    return $out;
});
