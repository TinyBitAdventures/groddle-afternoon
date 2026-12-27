<?php
/**
 * W168: LedgerCopies::choose and leave (groddle-afternoon-site src/LedgerCopies.php) against the first way they were
 * written, which compared every copy with every other (choose_plainly below), on random small packs; and how long
 * a big or a wildly claimed one takes. Prints JSON (tests/leaving-copy-w168.test.js). No database.
 *
 *   php tests/fixtures/leaving-copies/choose.php <groddle-afternoon-site> <seed> <cases>
 */

declare(strict_types=1);

[, $extension, $seed, $cases] = $argv;
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});

use Groddle\Minn\Economy;
use Groddle\Minn\LedgerCopies;
use Groddle\Minn\LedgerGift;

/** As it was: the best copy of all of them, the last of equals, for each one that leaves. */
function choose_plainly(string $class, array $copies, int $n, array $stacks): array
{
    static $words = null;
    $words ??= (new ReflectionMethod(LedgerCopies::class, 'words'))->getClosure();
    $n = min($n, count($copies));
    $new = LedgerGift::NEW_EMPTY[$class] ?? (Economy::shared()->points($class) ?: null);
    $own = array_map(static fn (array $c): array => $words($class, $c['t']), $copies);
    $gone = [];
    foreach ($stacks as $it) {
        $r = $it['r'] ?? null;
        $want = $words($class, (int) $it['n'] === 1 ? ($it['t'] ?? null) : null);
        for ($k = 0; $k < (int) $it['n'] && count($gone) < $n; $k++) {
            $best = null;
            $score = 0;
            foreach ($copies as $i => $c) {
                if (isset($gone[$i]) || $own[$i][1] !== $want[1]) {
                    continue;
                }
                $worn = $r === null || ($c['r'] === null ? $new === null || $new === $r : (int) $c['r'] === $r);
                $s = ($worn ? 2 : ($want[1] !== null ? 0 : -9)) + ($own[$i][0] === $want[0] ? 2 : 1);
                if ($s > 0 && $s >= $score) {
                    $score = $s;
                    $best = $i;
                }
            }
            if ($best === null) {
                break;
            }
            $gone[$best] = true;
        }
    }
    for ($i = count($copies) - 1; $i >= 0 && count($gone) < $n; $i--) {
        $gone[$i] = true;
    }
    return array_keys($gone);
}

mt_srand((int) $seed);
$pick = static fn (array $list): mixed => $list[mt_rand(0, count($list) - 1)];
// Words that travel as written, that travel as others do ("Al<ph" is "Alph"), and that don't travel at all.
$note = static fn (string $t, array $more = []): array => ['title' => $t, 'body' => 'Words'] + $more;
$pole = ['size' => 'Short', 'pole' => '3', 'sign' => '5', 'flip' => true];
$classes = [
    'pick' => [[null, 0, 9, 45, 100], [null, null, 'Alph']],
    'firefly_jar' => [[null, 0, 3, 7], [null]],
    'npc_cubimal_chick' => [[null, 0, 0, 1], [null, null, 'Alph', 'Al<ph', 'Beta', '<>', ['name' => 'Alph', 'level' => 3, 'xp' => 9]]],
    'note' => [[null, 0], [null, $note('One'), $note('One', ['id' => 'n4', 'lastEditor' => 'player']), $note('Two', ['author' => 7]), $note('', ['body' => ''])]],
    'note_pole' => [[null, 0], [null, $pole, ['x' => 1] + $pole, ['size' => 'Tall'] + $pole, ['flip' => false]]],
    'apple' => [[null, 5], [null]],
];
$out = ['cases' => 0, 'named' => 0, 'wrong' => []];
for ($i = 0; $i < (int) $cases; $i++) {
    $class = $pick(array_keys($classes));
    [$wear, $words] = $classes[$class];
    $copies = [];
    for ($k = mt_rand(0, 9); $k > 0; $k--) {
        $copies[] = ['r' => $pick($wear), 't' => $pick($words)];
    }
    $stacks = [];
    for ($k = mt_rand(0, 4); $k > 0; $k--) {
        $it = ['n' => $pick([1, 1, 1, 2, 3])];
        if (mt_rand(0, 2) > 0) {
            $it['r'] = $pick($wear);
        }
        if (mt_rand(0, 1) > 0) {
            $it['t'] = $pick($words);
        }
        $stacks[] = $it;
    }
    $n = mt_rand(0, 10);
    $was = choose_plainly($class, $copies, $n, $stacks);
    $now = LedgerCopies::choose($class, $copies, $n, $stacks);
    $last = $n < 1 ? [] : range(max(0, count($copies) - $n), max(0, count($copies) - 1));
    sort($was);
    $out['named'] += $was !== $last ? 1 : 0;
    sort($now);
    // A save's own list, stopping before some of what it holds: what stays is the same, new ones after it told or not.
    $held = count($copies) + mt_rand(0, 6);
    $n = mt_rand(1, 10);
    $n = min($n, $held);
    $full = array_pad($copies, $held, ['r' => null, 't' => null]);
    $want = $held < 1 ? [] : array_values(array_diff_key($full, array_flip(choose_plainly($class, $full, $n, $stacks))));
    $row = (object) ['copies' => array_column($copies, 'r'), 'tags' => array_column($copies, 't')];
    $state = (object) ['systems' => (object) ['tools' => (object) ['condition' => (object) [$class => $row]]]];
    LedgerCopies::leave($state, $class, $held, $n, $stacks);
    $size = count($want);
    $same = $held < 1 || (count($row->copies) <= $size && array_pad($row->copies, $size, null) === array_column($want, 'r') && array_pad($row->tags, $size, null) === array_column($want, 't'));
    $out['cases']++;
    if ($was !== $now || !$same) {
        $out['wrong'][] = ['class' => $class, 'copies' => $copies, 'n' => $n, 'held' => $held, 'stacks' => $stacks, 'was' => $was, 'now' => $now, 'left' => $row];
    }
}
$out['wrong'] = array_slice($out['wrong'], 0, 3);

/** The best of three runs, in milliseconds, the most memory it took over what was there, and how many copies are listed after. */
$time = static function (string $class, int $held, int $n, array $copies, array $tags, array $stacks): array {
    $ms = INF;
    for ($k = 0; $k < 3; $k++) {
        $state = (object) ['systems' => (object) ['tools' => (object) ['condition' => (object) [$class => (object) (['copies' => $copies] + ($tags === [] ? [] : ['tags' => $tags]))]]]];
        memory_reset_peak_usage();
        $was = memory_get_usage();
        $t0 = hrtime(true);
        LedgerCopies::leave($state, $class, $held, $n, $stacks);
        $ms = min($ms, (hrtime(true) - $t0) / 1e6);
    }
    return ['ms' => round($ms, 1), 'mb' => round((memory_get_peak_usage() - $was) / 1048576, 1), 'listed' => count($state->systems->tools->condition->{$class}->copies)];
};
$time('pick', 3, 1, [45, 100, 80], [], [['n' => 1, 'r' => 45]]); // the economy table read once
$mixed = array_map(static fn (int $i): int => $i % 101, range(0, 49999));
$out['time'] = [
    'plain' => $time('apple', 50000, 9999, [null], [], [['n' => 9999]]),
    'listed' => $time('pick', 50000, 9999, $mixed, [], [['n' => 9999]]),
    'worn' => $time('pick', 50000, 9999, $mixed, [], [['n' => 9999, 'r' => 45]]),
    'each' => $time('pick', 50000, 9999, $mixed, [], array_map(static fn (int $i): array => ['n' => 1, 'r' => $i % 101], range(1, 9999))),
    'named' => $time('npc_cubimal_chick', 50000, 9999, array_fill(0, 50000, 0), array_map(static fn (int $i): string => 'Chick ' . $i % 97, range(0, 49999)), array_map(static fn (int $i): array => ['n' => 1, 'r' => 0, 't' => 'Chick ' . $i % 97], range(1, 9999))),
    'claimed' => $time('pick', 2000000000, 9999, [45], [], [['n' => 9999, 'r' => 45]]),
];
// ... and a hold that claims as much, of which two went.
$t0 = hrtime(true);
$of = LedgerCopies::fromHold((object) ['points' => (object) ['pick' => [45, 80]]], 'pick', 2000000000, 2, [['n' => 1, 'r' => 45], ['n' => 1, 'r' => 100]]);
$out['hold'] = ['ms' => round((hrtime(true) - $t0) / 1e6, 1), 'back' => array_column($of['back'], 'r'), 'left' => $of['left']];
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
