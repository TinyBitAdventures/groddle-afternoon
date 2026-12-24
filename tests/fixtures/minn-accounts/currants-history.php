<?php
/**
 * I774: the site's record of a character's currants (groddle-afternoon-site src/CurrantsHistory.php), pure:
 * what one settled move and one credit row read as.
 *
 *   php currants-history.php <engine public/minn> <groddle-afternoon-site>      prints JSON
 */

declare(strict_types=1);

[, $engine, $extension] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});

use Groddle\Minn\CurrantsHistory;

$goods = static fn (int $cur, array $items = []): string => json_encode(['items' => array_map(static fn (string $c, int $n): array => ['c' => $c, 'n' => $n], array_keys($items), $items), 'currants' => $cur]);
$row = static fn (string $id, int $a, int $b, string $gaveA, string $gaveB): array => ['trade_id' => $id, 'a_id' => $a, 'b_id' => $b, 'a_gave' => $gaveA, 'b_gave' => $gaveB, 'created_at' => '2026-12-20 10:00:00'];
$auc = '0123456789abcdef';
$sold = [$auc => ['girder', 12]];
$trade = $row('deadbeefdeadbeef', 7, 8, $goods(500), $goods(0, ['plank' => 3]));
echo json_encode([
    'bought' => CurrantsHistory::move($row("auc-{$auc}-b", 7, 0, $goods(1450), $goods(0)), 7, $sold),
    'fee' => CurrantsHistory::move($row("auc-{$auc}-l", 7, 0, $goods(36, ['girder' => 12]), $goods(0)), 7, []),
    'sale' => CurrantsHistory::move($row("auc-{$auc}-p", 7, 0, $goods(0), $goods(2208)), 7, $sold),
    'mine' => CurrantsHistory::move($trade, 7),
    'theirs' => CurrantsHistory::move($trade, 8),
    'box' => CurrantsHistory::move($row('sdb-' . $auc, 7, 0, $goods(900), $goods(0, ['irrigator_9000' => 1])), 7),
    'items' => CurrantsHistory::move($row('drop-' . $auc, 7, 0, $goods(0, ['plank' => 1]), $goods(0)), 7),
    'unknown' => CurrantsHistory::move($row('new-thing', 7, 0, $goods(5), $goods(0)), 7),
    'paid' => CurrantsHistory::paid(['at' => '2026-12-20 10:00:00', 'detail' => '{"quests":{"a":200,"b":50},"badges":{"c":100},"level":[8,9,1360],"goods":{"items":{},"currants":1710}}']),
    'broken' => CurrantsHistory::paid(['at' => '2026-12-20 10:00:00', 'detail' => 'x']),
], JSON_UNESCAPED_SLASHES);
