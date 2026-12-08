/**
 * Where to meet a person the remake has only inside a quest's own place (#908 and its siblings):
 * their encyclopedia page says so instead of "you will meet them out in the world" (our words).
 *
 * Found from the game's code, not by hand: a person is met only in a quest room when a room module
 * (public/js/quest-rooms/<room>.js, a room of catalog.js QUEST_ROOMS) registers them
 * (`classId: '<id>'`) and no other game file names them. The quests are that room's QUEST_ROOMS
 * rows, named by their title with any part number dropped ("Le Misérable II" is "Le Misérable").
 *
 * MEET_ELSEWHERE covers the people the scan cannot see: instances game.js or a feature builds for
 * itself, and people with a sharper sentence of their own.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { QUEST_ROOMS } from '../../public/js/quest-rooms/catalog.js?v=5ed103d4';
import { andList } from './parts.mjs';

/** Our sentences for people the room scan cannot place (or places too loosely). */
export const MEET_ELSEWHERE = Object.freeze({
  // #908: the Smuggle the Smuggler cell (public/js/quest-rooms/penalty.js 83-136, store 25 there), and since
  // world1204 Haqiq Cedony at night (js/features/rare-vendor-feature.js, js/rare-vendor.js).
  npc_rare_item_vendor: 'In the remake: you meet them on Haqiq Cedony at night, and in the cell of the quest Smuggle the Smuggler, where they sell their extremely rare items. On Haqiq Cedony they also sell the Stoot Barfield Pullstring Doll, which the cell’s store does not have.',
  // game.js builds Mr. Block's playroom for Four Letter Words; kids-room.js holds Child's Play and Word Up.
  npc_letterblock: "In the remake: you meet them only in Mr. Block's playroom, inside the quests Child's Play, Four Letter Words and Word Up.",
  // features/gwendolyn-room-23-feature.js (Room 23, behind Corridor Five's key door) and quest-rooms/gwendolyn.js.
  npc_gwendolyn: "In the remake: you meet her in Room 23 of the Jethimadh Tower, behind Corridor Five's locked door, and inside the quest Gwendolyn's Task.",
  // game.js: Jones waits in the Sealed Cavern, reached only by the quest's map teleport (js/ilmenskie-quest.js).
  npc_piggy_explorer: 'In the remake: you meet them only in the Sealed Cavern, inside the quest Ilmenskie Jones and the Sealed Cavern.',
  // js/newxp.js: the Dustbunny's stage of the new player tutorial.
  npc_newxp_dustbunny: 'In the remake: you meet them only in the new player tutorial.',
});

/** Files that name a class without putting it anywhere: generated tables, the offer list, room code itself. */
const NOT_A_PLACE = /(^|\/)(quest-rooms\/|quest-offers\.js$|data-versions\.js$|store-catalog\.js$|icon-hires\.js$|page-art-list\.js$|[^/]*-data\.js$)/;

function gameFiles(pub) {
  const out = ['game.js', 'content.js'];
  const walk = (rel) => {
    for (const ent of readdirSync(join(pub, rel), { withFileTypes: true })) {
      const p = `${rel}/${ent.name}`;
      if (ent.isDirectory()) walk(p);
      else if (ent.name.endsWith('.js')) out.push(p);
    }
  };
  walk('js');
  return out;
}

const baseTitle = (t) => String(t || '').replace(/\s+(?:II|III|IV|V)$/, '').trim();

/**
 * PURE over files: { personId: { rooms, quests } } for every id in `people` that a room module
 * registers and no other game file names. `quests` maps a quest id to its title.
 */
export function roomOnlyPeople(root, people, quests) {
  const pub = join(root, 'public');
  const files = gameFiles(pub);
  const text = new Map(files.map((f) => [f, readFileSync(join(pub, f), 'utf8')]));
  const out = {};
  for (const id of people) {
    const quoted = new RegExp(`['"]${id}['"]`);
    const registers = new RegExp(`classId:\\s*['"]${id}['"]`);
    const rooms = files
      .filter((f) => f.startsWith('js/quest-rooms/') && registers.test(text.get(f)))
      .map((f) => f.slice('js/quest-rooms/'.length, -3).replace(/-/g, '_'))
      .filter((room) => Object.values(QUEST_ROOMS).includes(room));
    if (!rooms.length) continue;
    if (files.some((f) => !NOT_A_PLACE.test(f) && quoted.test(text.get(f)))) continue;
    const titles = [...new Set(Object.entries(QUEST_ROOMS).filter(([, r]) => rooms.includes(r)).map(([q]) => baseTitle(quests[q])).filter(Boolean))];
    out[id] = { rooms, quests: titles };
  }
  return out;
}

/** The sentence for one person met only in quest rooms. */
export function roomOnlyWords({ quests }) {
  return `In the remake: you meet them only inside the quest${quests.length > 1 ? 's' : ''} ${andList(quests)}.`;
}

/** { personId: sentence } for every person whose page should say where to meet them. */
export function whereToMeet(root, people, quests) {
  const out = {};
  for (const [id, r] of Object.entries(roomOnlyPeople(root, people, quests))) if (r.quests.length) out[id] = roomOnlyWords(r);
  for (const [id, words] of Object.entries(MEET_ELSEWHERE)) if (people.includes(id)) out[id] = words;
  return out;
}
