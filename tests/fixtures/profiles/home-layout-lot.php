<?php
/**
 * Runs the site's src/HomeLayout.php on a home street whose house is a Quarter lot's own house (the
 * game's js/home-house.js lot house, picked in Customize your house) and on a house style the site
 * does not know yet: whether each layout is kept and what the house is called (tests/player-homes.test.js).
 *
 *   php tests/fixtures/profiles/home-layout-lot.php <engine public/minn> <groddle-afternoon-site>
 */

declare(strict_types=1);

[, $engine, $extension] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
foreach (['WordFilter', 'HomeLayout'] as $class) {
    require_once $extension . "/src/{$class}.php";
}

use Groddle\Minn\HomeLayout;

if (!function_exists('imagecreatetruecolor') || !function_exists('imagepng')) {
    echo json_encode(['gd' => 'no']), "\n";
    exit(0);
}

$root = sys_get_temp_dir() . '/groddle-home-layout-lot-' . getmypid();
@mkdir("{$root}/assets/decos/groddle", 0777, true);
@mkdir("{$root}/encyclopedia/items", 0777, true);
$im = imagecreatetruecolor(415, 334);
imagepng($im, "{$root}/assets/decos/groddle/door_asset_house_large_01.png");
file_put_contents("{$root}/encyclopedia/items/data.json", json_encode(['items' => [['id' => 'trant_fruit', 'name' => 'Fruit Tree']]]));

$layout = static fn (mixed $style): array => [
    'v' => 1, 'w' => 960, 'h' => 476,
    'art' => ['assets/decos/groddle/door_asset_house_large_01.png'],
    'draw' => [['a' => 0, 'x' => 300, 'y' => 60, 'w' => 415, 'h' => 334, 's' => 0]],
    'spots' => [['k' => 'house', 's' => $style, 'b' => [300, 60, 415, 334]], ['k' => 'cultivation', 'i' => 'trant_fruit', 'b' => [40, 200, 120, 200]]],
];

$out = [];
foreach (['meadowLot' => 'lot_meadow', 'alakolLot' => 'lot_alakol', 'oldLot' => 'lot', 'newStyle' => 'castle', 'chassis' => 'hominid', 'notText' => 5] as $case => $style) {
    try {
        $kept = HomeLayout::accept($layout($style), $root);
        $out[$case] = [
            'kept' => true,
            's' => $kept['spots'][0]['s'] ?? null,
            'label' => HomeLayout::label($kept['spots'][0], HomeLayout::itemNames($root), 'Zz'),
            'name' => HomeLayout::houseStyleName($kept),
            'spots' => count($kept['spots']),
        ];
    } catch (Minn\RestError $e) {
        $out[$case] = ['kept' => false, 'error' => $e->errorCode . ':' . $e->status];
    }
}
echo json_encode($out), "\n";
