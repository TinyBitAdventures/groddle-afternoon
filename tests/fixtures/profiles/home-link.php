<?php
/**
 * I1426: who a profile's Visit Home Street shows for, and the same asked again by the visit itself
 * (groddle-afternoon-site src/HomeLink.php, src/Neighbours.php home). tests/home-link-site-i1426.test.js runs it.
 * The players are made up.
 */

declare(strict_types=1);

require __DIR__ . '/w320-lib.php';

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Buddies;
use Groddle\Minn\HomeLink;
use Groddle\Minn\Neighbours;
use Groddle\Minn\PlayerPages;
use Minn\Db;
use Minn\Http\RouteMiss;
use Minn\RestError;

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
w320($engine, $extension, $host, $user, $pass, $game, static function (Db $db, $site, \Closure $as): array {
    $home = static fn (array $more = []): array => array_replace_recursive(['systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => ['rooms' => []], 'newxp' => ['status' => 'done']]]], $more);
    w320player($db, 1, 'Zz Ada', $home());
    w320player($db, 2, 'Zz Bea', $home());
    w320player($db, 3, 'Zz Cy', $home(['player' => ['level' => 2]]));                                      // Not listed.
    w320player($db, 4, 'Zz Dot', ['systems' => ['features' => ['newxp' => ['status' => 'done']]]]);         // No home.
    w320player($db, 5, 'Zz Eve', $home(['systems' => ['features' => ['newxp' => ['status' => 'active']]]])); // On Gentle Island.
    w320player($db, 6, 'Zz Fay', $home());                                                                  // Blocks Ada.
    w320player($db, 7, 'Zz Gus', $home());                                                                  // Ada blocks.
    w320player($db, 8, 'Zz Hal', $home());                                                                  // Suspended.
    foreach ([[6, 1], [1, 7]] as [$who, $whom]) {
        $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [$who, $whom, gmdate('Y-m-d H:i:s')]);
    }
    $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . " (user_id, reason, admin_user_id, created_at) VALUES (8, 'test', 1, ?)", [gmdate('Y-m-d H:i:s')]);
    $may = static fn (int $me): array => array_values(array_filter(range(1, 9), static fn (int $owner): bool => HomeLink::may($db, $owner, $me)));
    $visit = static function (int $me, int $owner, array $query) use ($as): array {
        [$seams, $request] = $as($me, "/groddle/v1/homes/{$owner}", $query);
        try {
            $a = (new Neighbours($seams))->home($request, (string) $owner);
            return ['status' => $a->status, 'name' => json_decode($a->body, true)['owner']['name'] ?? null];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'words' => $e->getMessage()];
        }
    };
    $page = static function (int $me, string $slug, string $path = '') use ($as): string {
        [$seams, $request] = $as($me, "/players/{$slug}/{$path}");
        try {
            $pages = new PlayerPages($seams, Groddle\Minn\StaticRoot::fromSite($seams));
            $a = $pages->profile($request, $slug);
            return preg_match('~<p class="profile-visit">.*?</p>~s', $a->body, $m) === 1 ? $m[0] : 'none';
        } catch (RouteMiss) {
            return 'miss';
        }
    };
    return [
        'ada' => $may(1), 'bea' => $may(2), 'eve' => $may(5), 'out' => $may(0),
        'link' => array_map(static fn (int $owner): array => $visit(1, $owner, ['via' => HomeLink::VIA]), array_combine(range(1, 9), range(1, 9))),
        'eveLinks' => $visit(5, 2, ['via' => HomeLink::VIA]),
        'menu' => array_map(static fn (int $owner): array => $visit(1, $owner, []), [2 => 2, 3 => 3, 7 => 7]),
        'pages' => ['out' => $page(0, 'zz-bea'), 'ada' => $page(1, 'zz-bea'), 'own' => $page(2, 'zz-bea'), 'blocked' => $page(1, 'zz-gus'), 'blocks' => $page(1, 'zz-fay'), 'homeless' => $page(1, 'zz-dot'), 'tutorial' => $page(1, 'zz-eve'), 'unlisted' => $page(1, 'zz-cy')],
    ];
});
