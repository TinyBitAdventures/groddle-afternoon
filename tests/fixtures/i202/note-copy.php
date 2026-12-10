<?php
/**
 * I202 follow-up (a copy keeps its writer online): the site's side against a throwaway MariaDB database,
 * printed as JSON for tests/note-copy-online-i202.test.js. A copy is made in the copier's game; the site
 * hears of it only when it is dropped, pinned or handed on, and then credits the first writer only from
 * its own records of notes left in the open (NoteTrail::published), stamping the copier
 * (GroundNotes::settledTag). The database (test_groddle_i202_<hex>, from the site's minn.json) is made
 * here and dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/i202/note-copy.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\GroundNotes;
use Groddle\Minn\LedgerBoard;
use Groddle\Minn\LedgerDrop;
use Minn\Db;

const PREFIX = 'wp_';
const ADA = 7;
const BO = 9;
const CY = 11;
const DI = 13;

$name = 'test_groddle_i202_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', display_name varchar(250) NOT NULL DEFAULT '', user_registered datetime NOT NULL, PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $stamp = gmdate('Y-m-d H:i:s');
    foreach ([ADA => 'Ada', BO => 'Bo', CY => 'Cy', DI => 'Di'] as $id => $n) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, display_name, user_registered) VALUES (?, ?, ?, ?)', [$id, "player-{$id}", $n, $stamp]);
        $db->execute('INSERT INTO ' . $db->table('groddle_players') . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $n, strtolower($n), $stamp]);
    }
    $drops = $db->table(LedgerDrop::TABLE);
    $put = static function (string $id, int $dropper, string $tag, string $status = 'ground', int $taker = 0) use ($db, $drops, $stamp): void {
        $db->execute("INSERT INTO {$drops} (id, dropper_id, street, x, y, class_tsid, count, points, tag, status, taker_id, created_at) VALUES (?, ?, 'LIF12PMQ5121D68', 0, 0, 'note', 1, NULL, ?, ?, ?, ?)", [$id, $dropper, $tag, $status, $taker, $stamp]);
    };
    $claim = static fn (array $t): array => GroundNotes::claim($t);
    $view = static fn (string $tag): ?array => GroundNotes::outOne($db, $tag);

    // Ada leaves a note on the street.
    $put('drop-00000000000000a1', ADA, GroundNotes::stored('For you', 'The view is worth the climb.', ADA, false));

    // Bo copies it and drops the copy: the game says it is Ada's and a copy.
    $boCopy = GroundNotes::settledTag($db, BO, $claim(['title' => 'For you', 'body' => 'The view is worth the climb.', 'author' => ADA, 'copied' => true]), true);
    $out['boCopy'] = json_decode($boCopy, true);
    $out['boCopyView'] = $view($boCopy);
    $put('drop-00000000000000b1', BO, $boCopy);

    // Bo names Ada on words Ada never left anywhere: Bo's own.
    $forged = GroundNotes::settledTag($db, BO, $claim(['title' => 'For you', 'body' => 'Ada owes Bo a hundred currants.', 'author' => ADA, 'copied' => true]), true);
    $out['forged'] = json_decode($forged, true);
    // Without saying copy, the same: the words must be Ada's on record.
    $out['forgedPlain'] = json_decode(GroundNotes::settledTag($db, BO, $claim(['title' => 'x', 'body' => 'Made up', 'author' => ADA]), true), true);

    // Cy picks up Bo's copy and drops it again, naming Bo as the copier: Ada's, copied by Bo.
    $db->execute("UPDATE {$drops} SET status = 'taken', taker_id = ? WHERE id = 'drop-00000000000000b1'", [CY]);
    $out['cyAgain'] = json_decode(GroundNotes::settledTag($db, CY, $claim(['title' => 'For you', 'body' => 'The view is worth the climb.', 'author' => ADA, 'copied' => true, 'copier' => BO]), true), true);
    // Naming Di, who made no such copy: Cy is the copier.
    $out['cyNamesDi'] = json_decode(GroundNotes::settledTag($db, CY, $claim(['title' => 'For you', 'body' => 'The view is worth the climb.', 'author' => ADA, 'copied' => true, 'copier' => DI]), true), true);

    // A note on a board counts too (and reachedBy says so for a pin, a gift, a trade).
    $db->execute('INSERT INTO ' . $db->table(LedgerBoard::TABLE) . " (id, street, board, poster_id, author_id, remake, title, body, status, created_at) VALUES ('board-00000000000000c1', 'LIF12PMQ5121D68', 0, ?, ?, 0, 'Board words', 'Pinned for all', 'pinned', ?)", [DI, DI, $stamp]);
    $out['boardReached'] = LedgerBoard::reachedBy($db, BO, DI, 'Board words', 'Pinned for all');
    $out['boardNotReached'] = LedgerBoard::reachedBy($db, BO, DI, 'Board words', 'Something else');
    $out['fromBoard'] = json_decode(GroundNotes::settledTag($db, BO, $claim(['title' => 'Board words', 'body' => 'Pinned for all', 'author' => DI, 'copied' => true]), true), true);
    // Elsewhere (not the ground) the copier is not kept.
    $out['notOnGround'] = json_decode(GroundNotes::settledTag($db, BO, $claim(['title' => 'For you', 'body' => 'The view is worth the climb.', 'author' => ADA, 'copied' => true])), true);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['droppedDb'] = true;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
