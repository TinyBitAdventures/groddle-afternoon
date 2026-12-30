<?php
/**
 * I942: streets seen, quests done and Nearly there on a player's page (groddle-afternoon-site src/NearBadges.php,
 * PlayerPages::boardStats). tests/player-numbers-i942.test.js runs it; $cases is a file of made-up badge counts whose
 * order the game's own js/badge-sort.js says.
 */

declare(strict_types=1);

require __DIR__ . '/w320-lib.php';

use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\NearBadges;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\RouteMiss;

[, $engine, $extension, $game, $host, $user, $pass, $cases, $show] = $argv + [8 => ''];
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site) use ($game, $cases, $show): array {
    $catalogue = json_decode((string) file_get_contents("{$game}/assets/content/achievements.json"), true);
    $out = ['near' => array_map(static fn (array $kept): array => array_map(static fn (array $b): array => [$b['id'], $b['left'], $b['says']], NearBadges::nearest($kept, $catalogue, 5)), json_decode((string) file_get_contents($cases), true))];
    foreach ([[1, 'Zz Ada', 12], [2, 'Zz Bea', 12], [3, 'Zz Cy', 3], [4, 'Zz Staff', 30], [5, 'Zz New', 9]] as [$id, $name, $level]) {
        w320player($db, $id, $name, ['player' => ['level' => $level]]);
    }
    $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (4, ?, ?)', ['wp_capabilities', serialize(['administrator' => true])]);
    $save = static function (int $id, int $level, array $systems) use ($db): void {
        $state = json_encode(['player' => ['level' => $level, 'xp' => 1], 'systems' => $systems]);
        $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ?, level = ? WHERE user_id = ?', [json_encode(['entries' => ['playerState' => $state]]), $level, $id]);
    };
    $systems = [
        'achievements' => [
            'unlocked' => ['1star_cuisinartist'],
            'progress' => ['2nd_rate_piggy_piggy_hash_slinger' => ['progress' => ['piglet' => 20]], '1star_cuisinartist' => ['progress' => ['awesome_pot' => 10]], 'nobody_knows' => ['progress' => ['x' => 1]]],
            'groups' => ['locations_visited' => ['LA', 'LB', 'LB', ' ', 'LC']],
        ],
        'quests' => ['completed' => ['one_quest']],
        'skills' => ['learned' => []],
    ];
    foreach ([1 => 12, 3 => 3, 4 => 30] as $id => $level) {
        $save($id, $level, $systems);
    }
    $save(5, 9, []);
    $caps = Capabilities::fromDb($db);
    $page = static function (int $as, string $slug) use ($db, $site, $caps): array {
        $r = new Request(Method::Get, "/players/{$slug}/", [], [], [], '', true, 'groddle.test');
        $s = new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? "token-{$as}" : ''));
        try {
            $body = (new PlayerPages($s, StaticRoot::fromSite($s)))->profile($r, $slug)->body;
        } catch (RouteMiss) {
            return ['status' => 404];
        }
        preg_match('~<ul class="profile-stats">.*?</ul>~s', $body, $stats);
        preg_match('~<section class="profile-section" aria-labelledby="profile-near">.*?</section>~s', $body, $near);
        return ['status' => 200, 'stats' => $stats[0] ?? '', 'near' => $near[0] ?? '', 'body' => $body];
    };
    foreach (['own' => [1, 'zz-ada'], 'bea' => [2, 'zz-ada'], 'out' => [0, 'zz-ada'], 'low own' => [3, 'zz-cy'], 'low' => [2, 'zz-cy'], 'staff' => [2, 'zz-staff'], 'new' => [5, 'zz-new']] as $k => [$as, $slug]) {
        $out[$k] = $page($as, $slug);
    }
    if ($show !== '') {
        file_put_contents($show, $out['own']['body']);
    }
    return array_map(static fn (array $p): array => array_diff_key($p, ['body' => 1]), $out);
});
