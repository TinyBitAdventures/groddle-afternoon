<?php
/** I922 on a throwaway database (kit.php) with a stand-in realtime server: the chat helpers, a hidden line and slow mode. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\ChatHelpers;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\Greeters;
use Groddle\Minn\Groups;

define('GRODDLE_REALTIME_SECRET', str_repeat('k', 48));

chatKit($argv, static function (ChatKit $k): array {
    $port = random_int(20000, 40000);
    $log = tempnam(sys_get_temp_dir(), 'realtime');
    $server = proc_open([PHP_BINARY, '-S', "127.0.0.1:{$port}", __DIR__ . '/realtime-stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes, null, ['REALTIME_STUB_LOG' => $log] + getenv());
    try {
        for ($i = 0; $i < 60 && !@fsockopen('127.0.0.1', $port, $e, $s, 0.1); $i++) {
            usleep(50000);
        }
        $k->site->setOption('groddle_realtime_service_url', "http://127.0.0.1:{$port}/ws");
        $k->http = new \Minn\Http();
        $calls = static function () use ($log): array {
            $all = array_map(static fn (string $l): array => json_decode($l, true), array_filter(explode("\n", (string) file_get_contents($log))));
            file_put_contents($log, '');
            return $all;
        };
        $c = ChatHelpers::class;
        $greet = static fn (int $id, int $opted = 1) => $k->db->execute('INSERT INTO ' . $k->db->table(Greeters::TABLE) . ' (user_id, opted, graduated, updated_at) VALUES (?, ?, 1, ?) ON DUPLICATE KEY UPDATE opted = VALUES(opted)', [$id, $opted, $k->at()]);
        $choose = static fn (int $as, int $who, mixed $on = true): mixed => $k->call($as, $c, 'choose', ['player' => $who, 'on' => $on])[1];
        $hide = static fn (int $as, int $lid, string $key = 'global'): array => $k->call($as, $c, 'hide', [], ['key' => $key, 'lid' => (string) $lid]);
        $slow = static fn (int $as, mixed $on, string $key = 'global'): array => $k->call($as, $c, 'slowRoute', ['on' => $on], ['key' => $key]);
        $seen = static fn (int $as): array => array_column($k->call($as, ChatHistory::class, 'lines', null, ['key' => 'global'])[1]['lines'], 'lid');
        $help = static fn (int $as): mixed => $k->call($as, Groups::class, 'mine')[1]['chatHelp'] ?? null;
        foreach ([[11, 9, 'unkind'], [12, 10, 'fine'], [13, 1, 'from the team'], [14, 8, 'my own']] as [$lid, $by, $text]) {
            $k->line($lid, 'global', $by, $text);
        }
        $k->line(15, 'group:5', 7, 'private');

        // Chosen by an administrator, from those who greet.
        $out = ['not a greeter' => $choose(1, 8)];
        $greet(8);
        $out['before'] = [$hide(8, 11), $slow(8, true), $help(8)];
        $out['chosen'] = $choose(1, 8)['text'] ?? null;
        $out['helper'] = [$help(8), $help(10), $help(1)['role'] ?? null];
        $calls();

        $out['hide'] = [$hide(8, 11), $hide(8, 11)[0], $seen(10), $hide(8, 13)[1], $hide(8, 15)[1], $hide(10, 12)[1]];
        $out['told'] = array_map(static fn (array $x): array => [$x[0], $x[1]['lid'] ?? null, $x[1]['by'] ?? null, $x[2]], $calls());
        $console = $k->call(1, $c, 'console')[1];
        $out['waiting'] = array_map(static fn (array $h): array => [$h['lid'], $h['channel'], $h['text'], $h['author']['name'], $h['by']['name']], $console['hidden']);
        $look = static fn (int $lid, string $op): mixed => $k->call(1, $c, 'look', ['lid' => $lid, 'op' => $op])[1];
        $out['show'] = [$look(11, 'show')['status'] ?? null, $seen(10), $look(11, 'show'), $k->call(1, $c, 'console')[1]['hidden']];
        $told = $calls();
        $out['put back'] = [$told[0][0] ?? null, $told[0][1]['room'] ?? null, $told[0][1]['line']['text'] ?? null];
        $hide(8, 11);
        $out['delete'] = [$look(11, 'delete')['status'] ?? null, $seen(10), (int) $k->db->value('SELECT deleted_by FROM ' . $k->db->table(ChatHistory::LINES) . ' WHERE lid = 11')];
        for ($i = 20; $i < 32; $i++) {
            $k->line($i, 'global', 9, "line {$i}");
        }
        $n = 0;
        for ($i = 20; $i < 32 && $hide(8, $i)[0] === 200; $i++) {
            $n++;
        }
        $out['an hour'] = [$n, $hide(8, 31)[1]];

        // Slow mode: the server is told, everybody's list says it, and it holds neither helper nor team.
        $calls();
        $on = $slow(8, true, 'help')[1]['slow'] ?? [];
        $slow(8, true, 'help');
        $told = $calls();
        $out['slow'] = [array_keys($on), abs(($on['help'] ?? 0) / 1000 - time() - 3600) < 5, count($told), $told[0][0] ?? null, $told[0][1]['rooms'] ?? null, $slow(10, true)[1], $slow(8, 'yes')[1]];
        $slow(8, true);
        $claims = static function (int $as) use ($k): array {
            $t = $k->call($as, Groups::class, 'mine')[1]['watch']['token'];
            $p = json_decode((string) base64_decode(strtr(explode('.', $t)[0], '-_', '+/')), true);
            return [preg_replace('/\d+/', 'N', $p['slow'] ?? ''), $p['free'] ?? 0];
        };
        $out['tokens'] = [$claims(8), $claims(10), $claims(1)];
        $say = static fn (int $as): array => $k->call($as, ChatHistory::class, 'say', ['text' => 'hello'], ['key' => 'global']);
        $out['web'] = [$say(10), $say(8)[0]];
        $out['off'] = [array_keys($slow(8, false)[1]['slow']), count($slow(8, false, 'help')[1]['slow']), $claims(10)];

        // No longer greeting: no longer helping.
        $greet(8, 0);
        $out['stopped greeting'] = [$hide(8, 12)[1], $help(8)];
        $greet(8);
        $choose(1, 8, false);
        $out['taken off'] = [$hide(8, 12)[1], $help(8)];
        $out['log'] = array_column($k->db->rows('SELECT DISTINCT kind FROM ' . $k->db->table('groddle_admin_actions') . ' ORDER BY kind'), 'kind');
        return $out;
    } finally {
        proc_terminate($server);
        proc_close($server);
        @unlink($log);
    }
});
