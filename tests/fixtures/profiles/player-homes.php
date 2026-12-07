<?php
/**
 * Runs the site's src/PlayerHomes.php (a player's homes on their page, lane homecard) on made-up
 * places and Quarter rows: which homes show to a visitor and to the owner, and the section's HTML;
 * and HomeLayout::focused, the Tower card's view of the home street (tests/player-homes.test.js).
 *
 *   php tests/fixtures/profiles/player-homes.php <engine public/minn> <groddle-afternoon-site>
 */

declare(strict_types=1);

[, $engine, $extension] = $argv;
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

use Groddle\Minn\HomeLayout;
use Groddle\Minn\PlayerHomes;

$root = sys_get_temp_dir() . '/groddle-player-homes-' . getmypid();
@mkdir("{$root}/assets/decos/groddle", 0777, true);
touch("{$root}/assets/decos/groddle/door_asset_treehouse_01@1.5x.webp");

$places = ['areas' => [
    ['id' => 'mien-evoke-quarter', 'kind' => 'quarter', 'name' => 'Mien Evoke Quarter', 'parts' => [
        ['street' => 'GQRME1100BLOCK1', 'label' => '1100 block', 'lots' => [['lot' => 1105, 'x' => 0, 'sprite' => 'door_asset_house_medium_04', 'price' => 0]]],
    ]],
    ['id' => 'doon-way-treehouses', 'kind' => 'treehouse', 'name' => 'Doon Way Treehouses', 'parts' => [
        ['street' => 'GTRDW1100BLOCK1', 'label' => '1100 block', 'lots' => [['lot' => 1107, 'x' => 0, 'sprite' => 'door_asset_treehouse_01', 'price' => 0]]],
    ]],
    ['id' => 'gregarious-towers', 'kind' => 'tower', 'name' => 'Gregarious Towers', 'parts' => [
        ['street' => 'GDOBRLULU2V24DS', 'label' => 'Floor 1', 'lots' => [['lot' => 110, 'x' => 0, 'sprite' => 'door_asset_apartment_pol', 'price' => 0]]],
    ]],
]];
$rows = [
    ['street' => 'GTRDW1100BLOCK1', 'lot' => 1107, 'kind' => 'treehouse', 'show_name' => 1, 'home_house' => 0, 'lot_name' => ''],
    ['street' => 'GDOBRLULU2V24DS', 'lot' => 110, 'kind' => 'apartment', 'show_name' => 0, 'home_house' => 0, 'lot_name' => ''],
    ['street' => 'GQRME1100BLOCK1', 'lot' => 1105, 'kind' => 'lot', 'show_name' => 1, 'home_house' => 1, 'lot_name' => '  Pine   Rest '],
    ['street' => 'GQRGONE0000000', 'lot' => 1101, 'kind' => 'lot', 'show_name' => 1, 'home_house' => 0, 'lot_name' => ''],
];

$out = [];
$out['visitor'] = PlayerHomes::found($places, $rows, false);
$out['owner'] = PlayerHomes::found($places, $rows, true);
$section = static fn (array $homes, bool $own, ?string $tower): string => PlayerHomes::section([
    'name' => 'Zz <b>Owner</b>', 'own' => $own,
    'house' => '<figure class="profile-home">HOUSE</figure>', 'houseName' => 'Meadow House',
    'tower' => $tower, 'towerName' => 'Spire · Tower · 4 floors',
    'homes' => $homes, 'links' => '', 'root' => $root,
]);
$out['visitorHtml'] = $section($out['visitor'], false, '<figure class="profile-home">TOWER</figure>');
$out['ownerHtml'] = $section($out['owner'], true, null);
$out['bareHtml'] = $section([], false, null);

// The Tower card's view: a 3000 px street with the camera at 0; the Tower at 2000..2300.
$street = ['v' => 2, 'w' => 1680, 'h' => 720, 'sw' => 3000, 'cx' => 0, 'art' => [], 'layers' => [], 'spots' => [
    ['k' => 'house', 's' => 'cottage', 'b' => [700, 200, 400, 400]],
    ['k' => 'tower', 'i' => 'furniture_tower_chassis', 'n' => 4, 'b' => [2000, 0, 300, 600]],
]];
$out['spotOf'] = HomeLayout::spotOf($street, ['tower', 'scaffolding']);
$out['spotOfNone'] = HomeLayout::spotOf($street, ['note_pole']);
$out['focused'] = HomeLayout::focused($street, 1);
$out['focusedEdge'] = HomeLayout::focused(['sw' => 3000, 'cx' => 0] + $street + ['spots' => []], 0, 2000);
$street['spots'][1]['b'] = [2800, 0, 300, 600];
$out['focusedEnd'] = HomeLayout::focused($street, 1);
$out['focusedV1'] = HomeLayout::focused(['v' => 1] + $street, 1);
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
