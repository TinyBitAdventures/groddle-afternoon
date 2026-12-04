/**
 * #908 and its siblings: people the remake has only inside a quest's own place said "you will meet
 * them out in the world" on their encyclopedia pages. tools/encyclopedia/where-to-meet.mjs finds them
 * from the game's code (a quest room module registers them and no other game file names them) plus
 * MEET_ELSEWHERE for instances game.js or a feature builds; each page now says where to meet them.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { MEET_ELSEWHERE, roomOnlyPeople, whereToMeet } from '../tools/encyclopedia/where-to-meet.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const pages = `${root}public/encyclopedia/people`;
const people = readdirSync(pages).filter((f) => f !== 'index.html');
const quests = Object.fromEntries(Object.entries(JSON.parse(readFileSync(`${root}public/assets/content/quests.json`, 'utf8'))).map(([id, q]) => [id, q?.title || '']));
const statusText = (id) => /cat-status-text">([^<]*)</.exec(readFileSync(`${pages}/${id}/index.html`, 'utf8'))?.[1] || '';
const decode = (s) => s.replace(/&#39;|&#x27;|&rsquo;/g, "'").replace(/&amp;/g, '&');

describe('#908: people met only inside a quest say where', () => {
  const where = whereToMeet(root, people, quests);

  it('the quest-room scan finds them from the code', () => {
    const found = roomOnlyPeople(root, people, quests);
    for (const id of ['npc_juju_grandma', 'npc_maintenance_bot', 'npc_myopic_frog']) assert.ok(found[id], id);
    assert.deepEqual(found.npc_maintenance_bot.quests, ['Le Misérable', "We're Off to See the Lizard"]);
    assert.equal(found.npc_rube, undefined, 'the Rube also roams the world');
    assert.equal(found.npc_rare_item_vendor, undefined, 'the Extremely Rare Items Vendor also stands on Haqiq Cedony at night (world1204)');
    assert.equal(found.npc_bureaucrat, undefined, 'the Bureaucrat also stands on world streets');
  });

  it('every one of them, and the ones built outside the rooms, has its sentence on its page', () => {
    for (const id of [...Object.keys(MEET_ELSEWHERE), 'npc_juju_grandma', 'npc_maintenance_bot', 'npc_myopic_frog']) {
      assert.ok(where[id], id);
      const said = decode(statusText(id));
      assert.equal(said, where[id], id);
      assert.doesNotMatch(said, /out in the world/, id);
    }
  });
});
