<?php
/** I1346, I1008 and I587 on a throwaway database (kit.php): the words of status, who is on the team, and what covers a spoiler. */

declare(strict_types=1);

require __DIR__ . '/kit.php';

use Groddle\Minn\CommunityText;
use Groddle\Minn\NameColour;
use Groddle\Minn\StatusWords;

chatKit($argv, static function (ChatKit $k): array {
    $all = static fn (int $as = 7): array => (array) ($k->call($as, StatusWords::class, 'all')[1]['words'] ?? []);
    $put = static fn (int $as, array $body): array => $k->call($as, StatusWords::class, 'put', $body);
    $out = ['set' => $put(7, ['text' => "  cooking\n<b>pies</b>  shit ", 'hours' => 4])];
    $out['bad'] = [$put(7, ['text' => 'x', 'hours' => 900])[1], $put(7, ['hours' => 4])[1], $put(0, ['text' => 'x', 'hours' => 4])[0] !== 200];
    $out['long'] = mb_strlen($put(8, ['text' => str_repeat('pie ', 60), 'hours' => 1])[1]['text']);
    $out['all'] = array_map(static fn ($w) => (array) $w, $all());
    $put(8, ['text' => '', 'hours' => 1]);
    $k->db->execute('UPDATE ' . $k->db->table('usermeta') . ' SET meta_value = ? WHERE user_id = 7 AND meta_key = ?', [json_encode(['text' => 'cooking', 'until' => 1000]), StatusWords::META]);
    $out['ended'] = $all();
    for ($i = 0; $i < 9; $i++) {
        $last = $put(10, ['text' => "pie {$i}", 'hours' => 1]);
    }
    $out['many'] = $last[1];
    $out['team'] = $k->call(7, NameColour::class, 'all')[1]['team'] ?? null;
    $out['plain'] = array_map(CommunityText::chatPlain(...), ["> Ada: hi\nIt is ||the Butler||!", '> Ada: hi', 'a||b||', '||one|| ||two||']);
    $out['html'] = CommunityText::chatLineHtml('It is ||<i>him</i>|| https://groddleafternoon.com/a', CommunityText::HOME_HOSTS);
    return $out;
});
