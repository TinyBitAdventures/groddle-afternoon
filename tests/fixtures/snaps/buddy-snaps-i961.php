<?php
/**
 * I961: the game's list of buddies' shared Snaps (groddle-afternoon-site src/Snaps.php buddies, SnapsPage::forGame).
 * tests/buddy-snaps-i961.test.js runs it; the database is made and dropped by w320-lib.php.
 */

declare(strict_types=1);

require __DIR__ . '/../profiles/w320-lib.php';

use Groddle\Minn\Buddies;
use Groddle\Minn\Snaps;
use Groddle\Minn\SnapsPage;
use Minn\Db;
use Minn\RestError;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site, callable $as): array {
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    foreach ([[1, 'Zz Bea'], [2, 'Zz Ada'], [3, 'Zz Cy'], [4, 'Zz Dee']] as [$id, $name]) {
        w320player($db, $id, $name);
    }
    // Bea's buddies: Ada and Cy, who blocks her. Dee is nobody's buddy.
    foreach ([2, 3] as $b) {
        $db->execute('INSERT INTO ' . $db->table(Buddies::TABLE) . ' (user_id, buddy_id, added_at) VALUES (1, ?, ?)', [$b, $at(time())]);
    }
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (3, 1, ?)', [$at(time())]);
    $t = $db->table(Snaps::TABLE);
    $day = intdiv(time(), 86400) * 86400 - 3 * 86400;
    $snap = static function (int $owner, string $caption, ?int $page, array $more = []) use ($db, $t, $at, $day): int {
        $db->execute("INSERT INTO {$t} (user_id, file, street, x, y, caption, width, height, bytes, created_at, public) VALUES (?, ?, 'LLI32G3NUTD100I', 111, 222, ?, 960, 540, 205, ?, 1)", [$owner, bin2hex(random_bytes(16)) . '.jpg', $caption, $at($day)]);
        $id = $db->insertId();
        foreach ($more + ['page_at' => $page === null ? null : $at($page)] as $k => $v) {
            $db->execute("UPDATE {$t} SET {$k} = ? WHERE id = ?", [$v, $id]);
        }
        return $id;
    };
    $ids = [
        'plain' => $snap(2, 'Plain', $day + 40000),
        'nowhere' => $snap(2, 'Nowhere', $day + 41000, ['hide_location' => 1]),
        'not shared' => $snap(2, 'Never put on the page', null),
        'private' => $snap(2, 'Private again', $day + 42000, ['public' => 0]),
        'hidden' => $snap(2, 'Hidden by moderators', $day + 43000, ['hidden' => 1]),
        'blocker' => $snap(3, 'From somebody who blocks Bea', $day + 44000),
        'stranger' => $snap(4, 'Not a buddy', $day + 45000),
        'own' => $snap(1, 'Her own', $day + 46000),
    ];
    $ask = static function (int $who, ?string $before = null) use ($as): array {
        [$seams, $r] = $as($who, '/', $before === null ? [] : ['before' => $before]);
        try {
            $a = (new Snaps($seams))->buddies($r);
            return ['status' => $a->status, 'text' => $a->body, 'body' => json_decode($a->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status];
        }
    };
    $out = ['ids' => $ids, 'day' => gmdate('Y-m-d', $day), 'today' => gmdate('Y-m-d'), 'bea' => $ask(1), 'dee' => $ask(4)];

    // Thirty days with one each: a page of 24, then the rest, and no time in the cursor.
    for ($i = 1; $i <= 30; $i++) {
        $snap(2, "Older {$i}", $day - $i * 86400 + 12345);
    }
    $first = $ask(1);
    $second = $ask(1, $first['body']['next']);
    $ids1 = array_column($first['body']['snaps'], 'id');
    $ids2 = array_column($second['body']['snaps'], 'id');
    $out['paged'] = ['first' => count($ids1), 'second' => count($ids2), 'both' => count(array_unique([...$ids1, ...$ids2])), 'next' => $first['body']['next'], 'last' => $second['body']['next']];
    // The Snap the cursor stands on was taken off meanwhile: the rest of its day and older still come.
    $db->execute("UPDATE {$t} SET page_at = NULL, public = 0 WHERE id = ?", [end($ids1)]);
    $out['gone'] = count($ask(1, $first['body']['next'])['body']['snaps']);
    $out['junk'] = count($ask(1, "1' OR 1=1")['body']['snaps']);
    return $out;
});
