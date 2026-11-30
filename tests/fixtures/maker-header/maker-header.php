<?php
/**
 * Draws the editor's shell header and document (the map maker at /maps/make/, the level builder at
 * /console/builder/) with the site repo's src/AdminBuilderPage.php against the engine's classes, from
 * the header menu in tests/fixtures/site-nav, and prints them as JSON for tests/maker-header.test.js:
 * per reader (signed out, a signed-in player, an administrator) and path, the header; and the whole
 * document in mode player with and without the editor in the build.
 *
 *   php tests/fixtures/maker-header/maker-header.php <engine public/minn> <groddle-afternoon-site> <menu.html>
 */

declare(strict_types=1);

[, $engine, $extension, $menu] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    if (str_starts_with($class, 'Groddle\\Minn\\')) {
        $file = $extension . '/src/' . str_replace('\\', '/', substr($class, strlen('Groddle\\Minn\\'))) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

use Groddle\Minn\AdminBuilderPage;
use Groddle\Minn\SiteNav;

$links = SiteNav::parse((string) file_get_contents($menu));
$readers = ['out' => [false, false], 'player' => [true, false], 'admin' => [true, true]];
$header = [];
foreach (['/maps/make/', '/console/builder/'] as $path) {
    foreach ($readers as $who => [$signed, $admin]) {
        $header[$path][$who] = AdminBuilderPage::header($links, $path, $signed ? [SiteNav::COMMUNITY => 2] : [], $signed, $admin);
    }
}
$keys = [AdminBuilderPage::EDITOR => 'e1e1e1e1', AdminBuilderPage::STYLES => 'c5c5c5c5', AdminBuilderPage::PIXI => 'p1p1p1p1', 'js/data-versions.js' => 'd1d1d1d1', 'js/data-urls.js' => 'u1u1u1u1'];
$head = "<!-- site head -->\n" . AdminBuilderPage::headerAssets('/wp-content/themes/groddle/community/app-header.css?v=aaaa1111', '/wp-content/themes/groddle/community/app-header.js?v=bbbb2222');
$nav = $header['/maps/make/']['player'];
echo json_encode([
    'header' => $header,
    'assets' => AdminBuilderPage::headerAssets('/x.css?v=1', '/x.js?v=2'),
    'document' => AdminBuilderPage::shellDocument($head, $nav, $keys, 'player', 'Map maker', 'The map maker needs JavaScript.', '<p><a href="/play/">Back to the game</a></p>'),
    'noEditor' => AdminBuilderPage::shellDocument($head, $nav, [AdminBuilderPage::EDITOR => ''] + $keys, 'player', 'Map maker', 'The map maker needs JavaScript.', '<p><a href="/play/">Back to the game</a></p>'),
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
