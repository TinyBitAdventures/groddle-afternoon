// Every quest the game adds beyond Glitch's quests.json (js/content-catalogs.js) has an Encyclopedia page, and the
// page says who offers it (Austin 2026-12-19: "Are there any other quests we created that need to be added to
// the encyclopedia?" Tunes for Crabs, Back to Gentle Island and the Crafty Bot's two had none).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir, getQuestCatalog } from '../public/js/content-catalogs.js?v=12b6a231';
import { REMAKE_QUESTS, withRemakeQuests } from '../tools/encyclopedia/unshipped-quests.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const base = JSON.parse(readFileSync(join(pub, 'assets', 'content', 'quests.json'), 'utf8'));

test("the game's own quests are exactly the Encyclopedia's REMAKE_QUESTS, added the same way", async () => {
  await loadContentCatalogsFromDir(join(pub, 'assets', 'content'));
  const game = Object.keys(getQuestCatalog()).filter((id) => !(id in base)).sort();
  assert.deepEqual(game, Object.keys(REMAKE_QUESTS).sort());
  assert.deepEqual(Object.keys(withRemakeQuests(base)).filter((id) => !(id in base)).sort(), game);
});

test('each has its page, marked new in Groddle, that says how to get it', () => {
  for (const id of Object.keys(REMAKE_QUESTS)) {
    const file = join(pub, 'encyclopedia', 'quests', id, 'index.html');
    assert.ok(existsSync(file), `${id} has a page`);
    const html = readFileSync(file, 'utf8');
    assert.match(html, /New in Groddle/, `${id} is marked new in Groddle`);
    assert.doesNotMatch(html, /The game offers it as you play\./, `${id} names who offers it`);
  }
});
