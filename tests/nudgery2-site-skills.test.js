/**
 * Nudgery II on the site's player pages: a player who learned it saw it nowhere on /players/<name>/skills/
 * (the profile's Skills list, src/PlayerPages.php skillRows), because the site reads the game's
 * assets/content/skills.json and Nudgery II is the game's own (js/nudgery.js NUDGERY_2_SKILL, added at load by
 * withNudgery), as Better Learning is. The site now adds it as the game does: titled "Nudgery II" with
 * Nudgery's card art, and Nudgery I titled with its rank.
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/nudgery2-site-skills.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { getSkillCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=14830a4a';
import { skillTitle } from '../public/js/skill-tree.js?v=9c6c8f64';
import { skillArtFor } from '../public/js/familiar.js?v=3e8b85a8';
import { CARD_ART_LAYERS } from '../public/js/imagination-data.js?v=97e742bd';

const PUBLIC = join(GAME_DIR, 'public');

/** PlayerPages::skillRows over the game's own skills.json, as the live site reads it. */
function siteRows(ids) {
  const code = `require ${JSON.stringify(join(SITE_DIR, 'src/PlayerPages.php'))};
$catalog = json_decode(file_get_contents(${JSON.stringify(join(PUBLIC, 'assets/content/skills.json'))}), true);
echo json_encode(Groddle\\Minn\\PlayerPages::skillRows(${JSON.stringify(ids)}, $catalog, ${JSON.stringify(PUBLIC)}));`;
  const r = spawnSync(PHP, ['-r', code.replace(/^<\?php/, '')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return JSON.parse(r.stdout);
}

describe('Nudgery II on a player\'s Skills page (site repo)', { skip: skipWithoutSite || phpSkip() }, () => {
  it('lists it with the game\'s title and card art, and Nudgery I with its rank', async () => {
    await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
    const game = getSkillCatalog();
    assert.ok(game.nudgery_2, 'the game knows Nudgery II');
    assert.equal(JSON.parse(readFileSync(join(PUBLIC, 'assets/content/skills.json'), 'utf8')).nudgery_2, undefined, 'skills.json does not hold it (the site must add it)');
    const rows = siteRows(['nudgery_2', 'nudgery_1', 'betterlearning_1']);
    assert.deepEqual(rows.map((r) => r[0]), ['nudgery_2', 'nudgery_1', 'betterlearning_1'], 'every learned skill shows');
    for (const [id, title, art] of rows.slice(0, 2)) {
      assert.equal(title, skillTitle(game[id]), `${id}: the game's title`);
      assert.equal(art, `/${skillArtFor(id, CARD_ART_LAYERS)}`, `${id}: the game's card art`);
    }
    assert.deepEqual(rows.slice(0, 2).map((r) => r[1]), ['Nudgery II', 'Nudgery I']);
  });
});
