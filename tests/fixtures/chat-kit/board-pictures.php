<?php
/** I1343 on a throwaway database (kit.php): your own pictures in board posts: who may, what is kept, who sees them. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\AdminCommunity;
use Groddle\Minn\BoardPictures;
use Groddle\Minn\Community;
use Groddle\Minn\MultiplayerSave;

chatKit($argv, static function (ChatKit $k): array {
    $c = Community::class;
    $level = static fn (int $id, int $level) => $k->insert(MultiplayerSave::TABLE, ['user_id' => $id, 'data' => '{}', 'level' => $level, 'version' => 1, 'updated_at' => $k->at()]);
    foreach ([7 => 5, 8 => 12, 9 => 4, 10 => 9] as $id => $n) {
        $level($id, $n);
    }
    $k->person(13, 'Sorrel', 1); // level 9, a day old
    $level(13, 9);
    $draw = static function (int $w, int $h, string $kind): string {
        $im = imagecreatetruecolor($w, $h);
        imagefill($im, 0, 0, (int) imagecolorallocate($im, 90, 160, 80));
        ob_start();
        $kind === 'png' ? imagepng($im) : imagejpeg($im, null, 85);
        return (string) ob_get_clean();
    };
    // A JPEG with a note and a place in it, as a phone's has.
    $jpeg = $draw(2000, 1000, 'jpeg');
    $exif = "Exif\0\0" . 'SECRET-PLACE';
    $jpeg = substr($jpeg, 0, 2) . "\xFF\xE1" . pack('n', strlen($exif) + 2) . $exif . substr($jpeg, 2);
    $pic = base64_encode($jpeg);
    $png = base64_encode($draw(300, 200, 'png'));
    $start = static fn (int $as, mixed $pictures, string $board = 'general', string $title = 'Look at this'): array => $k->call($as, $c, 'createRoute', ['title' => $title, 'body' => 'My garden.', 'pictures' => $pictures], ['board' => $board]);
    $rows = static fn (): int => (int) $k->db->value('SELECT COUNT(*) FROM ' . $k->db->table(BoardPictures::TABLE));
    $out = ['why' => []];
    foreach ([9, 13, 11] as $as) {
        $out['why'][] = [$start($as, [$png])[1], BoardPictures::refusal($k->db, ['id' => $as, 'admin' => false])];
    }
    $out['bad'] = [$start(7, [base64_encode('<svg onload=alert(1)>')])[1], $start(7, ['not base64 !'])[1], $start(7, [base64_encode($draw(20, 20, 'png'))])[1], $start(7, array_fill(0, 5, $png))[1], $start(7, 'x')[1]];
    $out['nothing kept'] = [$rows(), (int) $k->db->value('SELECT COUNT(*) FROM ' . $k->db->table(Community::THREADS))];
    $made = $start(7, [$pic, $png]);
    $post = $made[1]['post']['id'];
    $thread = (string) $made[1]['thread']['id'];
    $list = $k->call(8, $c, 'threadRoute', null, ['id' => $thread])[1]['posts'][0]['pictures'];
    $out['made'] = array_map(static fn (array $p): array => [$p['width'], $p['height']], $list);
    $see = static function (int $as, int $id) use ($k): array {
        [$s, $r] = $k->as($as);
        try {
            $a = (new BoardPictures($s))->picture($r, (string) $id);
            return [$a->status, $a->headers['Content-Type'] ?? '', $a->body];
        } catch (\Throwable $e) {
            return [str_ends_with($e::class, 'RouteMiss') ? 404 : $e->getMessage(), '', ''];
        }
    };
    $first = $see(0, $list[0]['id']);
    $out['kept'] = [$first[0], $first[1], str_starts_with($first[2], "\xFF\xD8\xFF"), str_contains($first[2], 'SECRET-PLACE'), strlen($first[2]) <= 307200];
    $reply = $k->call(10, $c, 'replyRoute', ['body' => '', 'pictures' => [$png]], ['id' => $thread]);
    $out['a reply of only a picture'] = [$reply[0], str_contains($reply[1]['html'], '/board-pictures/'), str_contains($reply[1]['html'], 'alt="A picture from Yarrow"')];
    $out['nothing at all'] = $k->call(10, $c, 'replyRoute', ['body' => '', 'pictures' => []], ['id' => $thread])[1];
    // The writer's own delete throws the picture away.
    $before = $rows();
    $k->call(10, $c, 'deleteRoute', [], ['id' => (string) $reply[1]['post']['id']]);
    $out['deleted'] = [$before, $rows()];
    // Reported, then removed by the team: gone for everyone but the team.
    $k->call(8, $c, 'reportRoute', ['why' => 'A test'], ['id' => (string) $post]);
    $out['the report'] = str_contains((string) $k->db->value('SELECT body FROM ' . $k->db->table('groddle_ticket_messages') . ' ORDER BY id DESC LIMIT 1'), '(With 2 pictures.)');
    $out['the console'] = count($k->call(1, AdminCommunity::class, 'index', null, [], ['show' => 'reported'])[1]['posts'][0]['pictures']);
    $k->call(1, AdminCommunity::class, 'remove', ['post' => $post]);
    $out['removed'] = [$see(8, $list[0]['id'])[0], $see(7, $list[0]['id'])[0], $see(1, $list[0]['id'])[0]];
    // On a group's board: the group's only.
    $group = $start(8, [$png], 'group-5', 'Our kitchen');
    $id = $group[1]['post'] ? (int) $k->db->value('SELECT MAX(id) FROM ' . $k->db->table(BoardPictures::TABLE)) : 0;
    $out['a group board'] = [$see(7, $id)[0], $see(10, $id)[0], $see(1, $id)[0], $see(0, $id)[0]];
    // Twenty a day.
    $n = (int) $k->db->value('SELECT COUNT(*) FROM ' . $k->db->table(BoardPictures::TABLE) . ' WHERE author_id = 8');
    for ($i = $n; $i < BoardPictures::PER_DAY; $i++) {
        $k->insert(BoardPictures::TABLE, ['post_id' => 900 + $i, 'author_id' => 8, 'position' => 0, 'picture' => 'x', 'created_at' => $k->at()]);
    }
    $out['too many'] = $start(8, [$png], 'general', 'One more')[1];
    return $out;
});
