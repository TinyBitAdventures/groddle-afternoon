<?php
/**
 * I964: the Groups section of a player's page and the one zip of your own Snaps (groddle-afternoon-site
 * src/PlayerGroups.php, PlayerPages::group, Snaps::all). tests/player-groups-i964.test.js runs it.
 */

declare(strict_types=1);

require __DIR__ . '/w320-lib.php';

use Groddle\Minn\Buddies;
use Groddle\Minn\Groups;
use Groddle\Minn\HallExtras;
use Groddle\Minn\PlayerGroups;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\Snaps;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\RouteMiss;
use Minn\RestError;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site): array {
    $now = gmdate('Y-m-d H:i:s');
    foreach ([[1, 'Zz Ada'], [2, 'Zz Bea'], [3, 'Zz Cy']] as [$id, $name]) {
        w320player($db, $id, $name);
    }
    $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_registered, display_name) VALUES (9, 'staff', ?, 'staff')", [$now]);
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (1, 3, ?)', [$now]);
    foreach ([[11, 'Mushroom Hunters', 'public'], [12, 'The Slow <Kettle>', 'request'], [13, 'Secret Society', 'private'], [14, 'Somebody Elses', 'public']] as [$g, $name, $mode]) {
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . ' (id, name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)', [$g, $name, strtolower($name), '', $mode, $now]);
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$g, $g === 14 ? 3 : 1, $now]);
    }
    $db->execute('INSERT INTO ' . $db->table(HallExtras::TABLE) . ' (group_id, crest, updated_at) VALUES (11, ?, ?)', ['heater:mushroom:plum:cream', $now]);
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? "token-{$as}" : ''));
    $run = static function (int $as, Request $r, string $call, array $args) use ($seams): array {
        $s = $seams($as, $r);
        try {
            $a = (new PlayerPages($s, StaticRoot::fromSite($s)))->{$call}($r, ...$args);
        } catch (RouteMiss) {
            return ['status' => 404, 'section' => null, 'to' => null];
        }
        preg_match('~<section class="profile-section" id="groups".*?</section>~s', $a->body, $m);
        return ['status' => $a->status, 'section' => $m[0] ?? null, 'to' => $a->headers['Location'] ?? null, 'cache' => $a->headers['Cache-Control'] ?? null];
    };
    $page = static fn (int $as, string $slug = 'zz-ada', array $query = []): array => $run($as, new Request(Method::Get, "/players/{$slug}/", $query, [], [], '', true, 'groddle.test'), 'profile', [$slug]);
    $press = static function (int $as, int $gid, string $do, ?string $nonce = null, string $slug = 'zz-ada') use ($run): array {
        $body = http_build_query(['do' => $do, '_wpnonce' => $nonce ?? Nonce::create($as, "token-{$as}")]);
        return $run($as, new Request(Method::Post, "/players/{$slug}/groups/{$gid}/", [], ['content-type' => 'application/x-www-form-urlencoded'], [], $body, true, 'groddle.test'), 'group', [$slug, (string) $gid]);
    };
    $in = static fn (int $g, int $who): bool => $db->value('SELECT 1 FROM ' . $db->table(Groups::MEMBERS) . ' WHERE group_id = ? AND user_id = ?', [$g, $who]) !== null;
    $out = ['bea' => $page(2), 'out' => $page(0), 'blocked' => $page(3), 'staff' => $page(9), 'own' => $page(1), 'lie' => $page(2, 'zz-ada', ['did' => 'join', 'group' => '11'])];
    $out['bad nonce'] = $press(2, 11, 'join', '0123456789') + ['in' => $in(11, 2)];
    $out['signed out'] = $press(0, 11, 'join', '0123456789');
    $out['blocked join'] = $press(3, 11, 'join') + ['in' => $in(11, 3)];
    $out['private'] = $press(2, 13, 'join') + ['in' => $in(13, 2)];
    $out['not theirs'] = $press(2, 14, 'join') + ['in' => $in(14, 2)];
    $out['wrong way'] = $press(2, 12, 'join') + ['in' => $in(12, 2)];
    $out['join'] = $press(2, 11, 'join') + ['in' => $in(11, 2)];
    $out['joined'] = $page(2, 'zz-ada', ['did' => 'join', 'group' => '11']);
    $out['ask'] = $press(2, 12, 'ask') + ['in' => $in(12, 2)];
    $out['asked'] = $page(2, 'zz-ada', ['did' => 'ask', 'group' => '12']);
    // Leaving one off the page: its owner alone.
    $press(2, 11, 'off');
    $out['not hers'] = PlayerGroups::hidden($db, 1);
    $out['off'] = $press(1, 11, 'off');
    $out['own off'] = $page(1, 'zz-ada', ['did' => 'off', 'group' => '11']);
    $out['bea after'] = $page(2);
    $out['hidden join'] = $press(2, 11, 'join');
    $press(1, 11, 'on');
    $out['back on'] = $page(2);

    // The zip's list.
    foreach ([[1, 'LLI32G3NUTD100I', 1, 0], [1, 'LLI32G3NUTD100I', 0, 0], [1, 'LLI32G3NUTD100I', 0, 1], [2, 'LLI32G3NUTD100I', 1, 0]] as [$who, $street, $public, $hide]) {
        $db->execute('INSERT INTO ' . $db->table(Snaps::TABLE) . " (user_id, file, street, x, y, caption, width, height, bytes, created_at, public, hide_location) VALUES (?, ?, ?, 0, 0, '', 960, 540, 205, '2026-11-24 10:11:12', ?, ?)", [$who, bin2hex(random_bytes(16)) . '.jpg', $street, $public, $hide]);
    }
    $all = static function (int $as) use ($seams): array {
        $r = new Request(Method::Post, '/groddle/v1/snaps/all', [], [], [], '', true, 'groddle.test');
        try {
            return ['status' => 200, 'files' => json_decode((new Snaps($seams($as, $r)))->all($r)->body, true)['files']];
        } catch (RestError $e) {
            return ['status' => $e->status, 'say' => $e->getMessage()];
        }
    };
    $out['zip'] = [$all(1), $all(1), $all(1), $all(1), $all(2), $all(3), $all(9)];
    $tab = static function (int $as) use ($seams): string {
        $r = new Request(Method::Get, '/players/zz-ada/snaps/', [], [], [], '', true, 'groddle.test');
        $s = $seams($as, $r);
        return (new PlayerPages($s, StaticRoot::fromSite($s)))->subpage($r, 'zz-ada', 'snaps')->body;
    };
    $out['button'] = [preg_match('~<p class="profile-snaps-all".*?</p>~s', $tab(1), $m) ? $m[0] : null, str_contains($tab(2), 'data-snaps-all')];
    return $out;
});
