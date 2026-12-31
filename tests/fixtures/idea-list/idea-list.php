<?php
/**
 * The Idea List (groddle-afternoon-site src/IdeaList.php, IdeaListPages.php) run against a throwaway MariaDB
 * database (test_groddle_ideas_<hex>: the site's tickets and the list's two tables only), made here and dropped at
 * the end, and printed as JSON for tests/idea-list.test.js.
 *
 *   php tests/fixtures/idea-list/idea-list.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-ideas-none/');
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

use Groddle\Minn\IdeaList;
use Groddle\Minn\IdeaListPages;
use Minn\Db;

const PREFIX = 'wp_';
const ADA = 910;
const BEA = 911;

$idea = static fn (int $num, string $status, array $reports = [], array $more = []): array => IdeaList::row($more + [
    'num' => $num, 'title' => "Idea number {$num}", 'note' => '', 'area' => 'homes', 'status' => $status,
    'version' => $status === 'built' ? 'v0.100.0' : '', 'asked' => count($reports), 'reports' => $reports,
]);

$name = 'test_groddle_ideas_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_tickets', IdeaList::TABLE, IdeaList::REPORTS] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $db = new Db($conn, PREFIX);
    $ticket = static function (int $id, int $player) use ($db): void {
        $db->execute('INSERT INTO ' . $db->table('groddle_tickets') . " (id, player_user_id, status, subject, created_at, updated_at, last_message_at, context) VALUES (?, ?, 'closed', 's', NOW(), NOW(), NOW(), '{}')", [$id, $player]);
    };
    $ticket(101, ADA);
    $ticket(102, ADA);
    $ticket(201, BEA);

    // Ada's two reports became ideas 1 (built) and 2 ('planned', from a list published before 12-30); Bea's became 2 and 3; 4 came from chat only.
    IdeaList::replaceAll($db, [
        $idea(1, 'built', [101]),
        $idea(2, 'planned', [102, 201], ['title' => 'A shared idea with 100% fun_stuff', 'pics' => ['2-0-before-aaaaaaaaaaaa.webp', '2-1-idea-bbbbbbbbbbbb.webp']]),
        $idea(3, 'list', [201]),
        $idea(4, 'no', [], ['area' => 'map']),
    ], time());
    $ids = static fn (array $page): array => array_map(static fn (array $r): int => (int) $r['num'], $page['rows']);
    $out['counts'] = IdeaList::counts($db);
    $out['countAda'] = IdeaList::countFor($db, ADA);
    $out['countBea'] = IdeaList::countFor($db, BEA);
    $out['countNobody'] = IdeaList::countFor($db, 999);
    $out['all'] = $ids(IdeaList::page($db, null, '', '', 0, 1, 50));
    $out['orders'] = [];
    foreach (array_keys(IdeaList::SORTS) as $sort) {
        $out['orders'][$sort] = $ids(IdeaList::page($db, null, '', '', 0, 1, 50, $sort));
    }
    $out['withPictures'] = $ids(IdeaList::page($db, null, '', '', 0, 1, 50, 'new', true));
    $out['notInGame'] = IdeaList::page($db, null, '', '', 0, 1, 50, 'new', false, true);
    $out['notInGame'] = ['nums' => $ids($out['notInGame']), 'total' => $out['notInGame']['total']];
    $out['hiddenWords'] = [IdeaListPages::hiddenWords(1), IdeaListPages::hiddenWords(1200)];
    $out['yoursAda'] = IdeaList::page($db, null, '', '', ADA, 1, 50)['rows'];
    $out['yoursBea'] = $ids(IdeaList::page($db, null, '', '', BEA, 1, 50));
    $out['list'] = $ids(IdeaList::page($db, 'list', '', '', 0, 1, 50));
    $out['map'] = $ids(IdeaList::page($db, null, 'map', '', 0, 1, 50));
    $out['search'] = $ids(IdeaList::page($db, null, '', 'shared', 0, 1, 50));
    $out['searchLiteral'] = $ids(IdeaList::page($db, null, '', '100%', 0, 1, 50));
    $out['searchUnderscore'] = $ids(IdeaList::page($db, null, '', 'n_stuff', 0, 1, 50));
    $out['pageTwo'] = $ids(IdeaList::page($db, null, '', '', 0, 2, 3));
    $out['total'] = IdeaList::page($db, null, '', '', 0, 2, 3)['total'];
    $out['ofReport201'] = array_map(static fn (array $r): int => (int) $r['num'], IdeaList::ofReport($db, 201));
    $out['ofReport999'] = IdeaList::ofReport($db, 999);
    $out['section'] = IdeaListPages::reportSection(IdeaList::ofReport($db, 101));
    $out['sectionNone'] = IdeaListPages::reportSection([]);

    $two = $db->rows('SELECT * FROM ' . $db->table(IdeaList::TABLE) . ' WHERE num = 2')[0];
    $out['picturesOf'] = IdeaList::picturesOf($two);
    $out['picturesOfBuilt'] = array_column(IdeaList::picturesOf(['status' => 'built'] + $two), 'label');
    $out['picturesOfBad'] = IdeaList::picturesOf(['pics' => '["../../wp-config.php","2-0-before-aaaaaaaaaaaa.webp.php",7]'] + $two);
    $out['rowPictures'] = IdeaListPages::rowHtml($two, false);

    // A publish replaces the whole list.
    IdeaList::replaceAll($db, [$idea(7, 'list', [101])], time());
    $out['afterReplace'] = $ids(IdeaList::page($db, null, '', '', 0, 1, 50));
    $out['reportsAfter'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(IdeaList::REPORTS));

    // Pure: the checks, the tabs and the rows.
    $ok = ['num' => 9, 'title' => 'Fish tanks swim', 'note' => 'The fish move as they did in Glitch.', 'area' => 'homes', 'status' => 'built', 'version' => 'v0.100.0', 'asked' => 3, 'reports' => [5, 6]];
    $out['refusals'] = [
        'ok' => IdeaList::refusal($ok),
        'dash' => IdeaList::refusal(['title' => "Fish \u{2014} tanks"] + $ok),
        'enDash' => IdeaList::refusal(['note' => "one \u{2013} two"] + $ok),
        'report' => IdeaList::refusal(['note' => 'From #1411'] + $ok),
        'hash' => IdeaList::refusal(['note' => 'Landed in a47158278db'] + $ok),
        'gap' => IdeaList::refusal(['note' => 'Gap G1338 left'] + $ok),
        'versionWords' => IdeaList::refusal(['note' => 'In v0.113.0'] + $ok),
        'path' => IdeaList::refusal(['note' => 'See homes-feature.js'] + $ok),
        'link' => IdeaList::refusal(['note' => 'https://x.test'] + $ok),
        'team' => IdeaList::refusal(['note' => 'Austin said yes'] + $ok),
        'status' => IdeaList::refusal(['status' => 'liked'] + $ok),
        'area' => IdeaList::refusal(['area' => 'secret'] + $ok),
        'versionNotBuilt' => IdeaList::refusal(['status' => 'list'] + $ok),
        'planned' => IdeaList::refusal(['status' => 'planned', 'version' => ''] + $ok),
        'versionShape' => IdeaList::refusal(['version' => '0.100'] + $ok),
        'reportsShape' => IdeaList::refusal(['reports' => ['#5']] + $ok),
        'shortTitle' => IdeaList::refusal(['title' => 'Hi'] + $ok),
        'longNote' => IdeaList::refusal(['note' => str_repeat('a', IdeaList::NOTE_MAX + 1)] + $ok),
        'num' => IdeaList::refusal(['num' => '9'] + $ok),
        'picsOther' => IdeaList::refusal(['pics' => ['8-0-before-aaaaaaaaaaaa.webp']] + $ok),
        'picsPath' => IdeaList::refusal(['pics' => ['../9-0-before-aaaaaaaaaaaa.webp']] + $ok),
        'picsShape' => IdeaList::refusal(['pics' => 'all'] + $ok),
    ];
    $out['tabs'] = [
        'none-hasYours' => IdeaListPages::tab(null, true),
        'none-noYours' => IdeaListPages::tab(null, false),
        'yours-noYours' => IdeaListPages::tab('yours', false),
        'built' => IdeaListPages::tab('built', true),
        'bad' => IdeaListPages::tab('<x>', true),
    ];
    $out['ok with pictures'] = IdeaList::refusal(['pics' => ['9-0-before-aaaaaaaaaaaa.webp', '9-1-idea-bbbbbbbbbbbb.webp']] + $ok);
    $out['sorts'] = [IdeaListPages::sort('new'), IdeaListPages::sort('asked; DROP TABLE'), IdeaListPages::sort(null)];
    $out['asked'] = array_map(IdeaListPages::askedWords(...), [0, 1, 1400]);

    // Keeping pictures: real WebPs in a throwaway folder.
    if (function_exists('imagewebp')) {
        $webp = static function (int $w, int $h): string {
            ob_start();
            imagewebp(imagecreatetruecolor($w, $h), null, 60);
            return (string) ob_get_clean();
        };
        $folder = sys_get_temp_dir() . '/' . $name;
        $big = $webp(IdeaList::PICTURE_W, IdeaList::PICTURE_H);
        $small = $webp(IdeaList::THUMB_W, IdeaList::THUMB_H);
        $named = '9-0-before-' . substr(sha1($big), 0, 12) . '.webp';
        $out['save'] = [
            'escape' => IdeaList::savePicture($folder, '../' . $named, $big, $small),
            'otherBytes' => IdeaList::savePicture($folder, '9-0-before-aaaaaaaaaaaa.webp', $big, $small),
            'php' => IdeaList::savePicture($folder, '9-0-before-' . substr(sha1('<?php echo 1;'), 0, 12) . '.webp', '<?php echo 1;', $small),
            'size' => IdeaList::savePicture($folder, '9-0-before-' . substr(sha1($small), 0, 12) . '.webp', $small, $small),
            'noThumb' => IdeaList::savePicture($folder, $named, $big, ''),
            'nothing kept' => IdeaList::pictures($folder),
            'ok' => IdeaList::savePicture($folder, $named, $big, $small),
            'held' => IdeaList::pictures($folder) === [$named],
        ];
        file_put_contents("{$folder}/keep-me.webp", 'x');
        IdeaList::prune($folder, [['pics' => [$named]]]);
        $out['save']['kept'] = IdeaList::pictures($folder) === [$named];
        IdeaList::prune($folder, [['pics' => []]]);
        $out['save']['pruned'] = array_map('basename', glob("{$folder}/*") ?: []);
        @unlink("{$folder}/keep-me.webp");
        @rmdir($folder);
    }
    $out['areas'] = [IdeaListPages::area('homes'), IdeaListPages::area('nope'), IdeaListPages::area(null)];
    $out['rowMine'] = IdeaListPages::rowHtml(['num' => 9, 'title' => 'Fish <b>tanks</b>', 'note' => 'Swim', 'area' => 'homes', 'status' => 'built', 'version' => 'v0.100.0', 'asked' => 3, 'mine' => 101], true);
    $out['rowOther'] = IdeaListPages::rowHtml(['num' => 9, 'title' => 'Fish', 'note' => '', 'area' => '', 'status' => 'list', 'version' => '', 'asked' => 0, 'mine' => 101], false);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
