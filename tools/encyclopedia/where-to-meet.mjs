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
import { QUEST_ROOMS } from '../../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { CRAB_STREETS } from '../../public/js/crabs.js?v=b830ce0f';
import { SMUGGLER, SMUGGLER_STREETS, DEIMAGINATOR } from '../../public/js/smuggling.js?v=0c9a3870';
import { HALL_DOORS } from '../../public/js/features/bureaucratic-halls-feature.js?v=35a76634';
import { SAVANNA_HUBS } from '../../public/js/juju-bandits.js?v=c350ebba';
import { RUBE_BANNED_HUBS } from '../../public/js/rube.js?v=a09bd964';
import { SPINNING_WHEEL_LIFETIME_MS } from '../../public/js/spinning-wheel.js?v=a59a2152';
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

/*
 * Encyclopedia review (Austin 2026-12-10, gap 8): the 23 creatures and people whose pages said only "out in the
 * world". Each: our sentence (`words`), the streets it stands on when the game's data lists them (`streets`: street
 * tsids, drawn as a "Where to find it" list like every other creature's), and `ok`, the check against the game's
 * code that the sentence still holds (build.mjs refuses a page whose check fails; tests/encyclopedia-meet-more.test.js).
 */
const PUB = join(import.meta.dirname, '..', '..', 'public');
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };
const ecology = () => JSON.parse(readFileSync(join(PUB, 'assets/content/street-ecology.json'), 'utf8'));
const G = (t) => (String(t).startsWith('L') ? `G${String(t).slice(1)}` : String(t));
const vendorStreets = (cls) => Object.entries(ecology().vendors || {}).filter(([, v]) => v?.[cls] > 0).map(([t]) => G(t));
export const MEET_MORE = Object.freeze({
  npc_cactus: { words: 'In the remake: you meet it only in Area 42, inside the quest Gwendolyn’s Task.', ok: () => says('js/quest-rooms/gwendolyn.js', "classId: 'npc_cactus', label: 'Cactus'", 'tower_quest -> Area 42') },
  npc_crab: { words: 'In the remake: crabs live on the streets under Where to find it, and one waits by the door at the end of the quest Color Unblocking.', streets: () => CRAB_STREETS.map((c) => c.tsid), ok: () => CRAB_STREETS.length > 0 && says('js/quest-rooms/color-unblocking.js', 'door_asset_purple) and Crab (npc_crab)') },
  npc_deimaginator: { words: 'In the remake: it comes only while you carry Contraband for the quest Warm and Smuggly, and then turns up on most streets you walk onto, never in Hell or a quest’s own place.', ok: () => DEIMAGINATOR.noSpawnChance === 0.1 && says('js/smuggling.js', 'export const DEIMAGINATOR_CLASS') },
  npc_dustbunny: { words: 'In the remake: you meet Mr. Hairball only in the miniature room of the quest De-Embiggenify.', ok: () => says('js/de-embiggenify.js', "Mr. Hairball (the instance's Dust Bunny") },
  npc_flamingo: { words: 'In the remake: the Welcoming Flamingo says hello on the practice streets of the skill quests Breezy, EZ Cookin’ and Talking ‘bout Soil Appreciation.', ok: () => says('js/quest-rooms/practice-kit.js', "classId: 'npc_flamingo', label: 'Welcoming Flamingo'") && says('js/quest-rooms/ez-cookin.js', 'addFlamingo(ctx, EZ_COOKIN_TSID') && says('js/quest-rooms/soil-appreciation.js', 'addFlamingo(ctx, SOIL_TSID') },
  npc_fox: { words: 'In the remake: foxes live on the Fox Preserves, the streets with a Fox Ranger, listed under Where to find it.', streets: () => Object.entries(ecology().wildlife || {}).filter(([, w]) => Number(w?.npc_fox_ranger) > 0).map(([t]) => G(t)), ok: () => says('js/features/foxes-feature.js', 'export function isPreserveRow(row)') },
  npc_juju_bandit: { words: 'In the remake: Juju Bandits come on the streets of the Savanna (Baqala, Choru, Zhambu and Xalanga), after a Dust Trap pays out while you carry something it gave. One also waits in the Juju Hideout.', ok: () => SAVANNA_HUBS.join() === '86,90,91,95' && says('js/quest-rooms/juju-camp.js', "classId: 'npc_juju_bandit'") },
  npc_squid: { words: 'In the remake: you meet Zzybzfrx only inside the quest Gwendolyn’s Task, in Area 42 and The Outer Mind.', ok: () => says('js/quest-rooms/gwendolyn.js', "classId: 'npc_squid', label: 'Zzybzfrx'", 'tower_quest_part2 -> The Outer Mind') },
  npc_swoonerfly: { words: 'In the remake: Swoonerflies drop out of the sky only in Area 42, inside the quest Gwendolyn’s Task.', ok: () => says('js/quest-rooms/gwendolyn.js', 'function swoonerfly(ctx, offX, offY)', 'tower_quest -> Area 42') },
  bag_butler: { words: 'In the remake: a Butler Box arrives on your home street once you have a home and reach level 3. Open it, and your Butler stays there.', ok: () => says('js/features/butler-feature.js', 'own a home and are level 3') },
  hell_bartender: { words: 'In the remake: you meet them only in the Hell Bar, through its door on Panka Surazu in Naraka.', ok: () => says('js/hell-bar.js', "export const HELL_BAR_TSID = 'GA5FPUNAI7P2NVF';", 'export const PANKA_TSID') },
  magic_rock: { words: 'In the remake: your own Magic Rock sits on your home street and in your back yard, where only you see it, and it brings you your quests wherever you are.', ok: () => says('js/magic-rock-home.js', 'the home street at (221, -144); both only_visible_to the owner.') && says('js/quest-offers.js', 'The Magic Rock familiar delivers offers one at a time.') },
  npc_bureaucrat: { words: 'In the remake: you meet them in the Bureaucratic Halls, through doors on the streets under Where to find it.', streets: () => Object.values(HALL_DOORS).map((h) => h.street), ok: () => Object.keys(HALL_DOORS).length === 3 },
  npc_crafty_bot: { words: 'In the remake: a box with your Craftybot turns up in your back yard the first time you go into your house without one. Open it, and the bot lives in your house.', ok: () => says('js/features/craftybot-feature.js', 'locations/location.js onPlayerEnter 128-156 puts a "Special') },
  npc_forehorseman: { words: 'In the remake: the Forehorseman comes just before a Rook attack, on a street with a shrine.', ok: () => says('js/features/rook-attack-feature.js', 'function spawnForehorseman(engine) {') && says('js/rook-attack.js', 'return Boolean(hasShrine) && !instance && !home;') },
  npc_garden_gnome: { words: 'In the remake: a Garden Gnome is bought from a vendor and set down in your own home.', ok: () => says('js/garden-gnome.js', 'Place: in your own home only') },
  npc_jabba1: { words: 'In the remake: Uncle Friendly keeps his Emporium on the street under Where to find it.', streets: () => vendorStreets('npc_jabba1'), ok: () => vendorStreets('npc_jabba1').length === 1 },
  npc_jabba2: { words: 'In the remake: Helga keeps her stall on the street under Where to find it.', streets: () => vendorStreets('npc_jabba2'), ok: () => vendorStreets('npc_jabba2').length === 1 },
  npc_quest_giver_widget: { words: 'In the remake: Greeterbot Sentry G-42 stands in the Mezzanine of Jethimadh Tower, by the door to the Rook Museum.', ok: () => says('js/tower-mid-rooms.js', '/** Greeterbot Sentry G-42 (GSJS npc_quest_giver_widget). */', 'LIFGJ2246R72LJL "Mezzanine", LIFH35R0HR72BHV "Rook Museum"') },
  npc_rube: { words: 'In the remake: now and then The Rube turns up on a street you walk onto, to offer a trade. Never in a home, in Hell or in a quest’s own place.', ok: () => RUBE_BANNED_HUBS.length > 0 && says('js/rube.js', 'return !instance && !home && !hell && !RUBE_BANNED_HUBS.includes(String(hubId));') },
  npc_smuggler: { words: `In the remake: from level ${SMUGGLER.minLevel}, a Smuggler waits on each of the streets under Where to find it to hand you a delivery.`, streets: () => SMUGGLER_STREETS.map(G), ok: () => SMUGGLER.minLevel === 11 },
  npc_sno_cone_vending_machine: { words: 'In the remake: it stands on the street under Where to find it.', streets: () => vendorStreets('npc_sno_cone_vending_machine'), ok: () => vendorStreets('npc_sno_cone_vending_machine').length === 1 },
  npc_spinning_wheel: { words: `In the remake: it appears beside you for ${SPINNING_WHEEL_LIFETIME_MS / 60000} minutes when you use a Gameshow Ticket.`, ok: () => SPINNING_WHEEL_LIFETIME_MS === 5 * 60 * 1000 },
  npc_yoga_frog: { words: 'In the remake: the AFLC Frog drops onto whatever street you are on to bring you express mail.', ok: () => says('js/features/mail-courier-feature.js', "const FROG_CLASS = 'npc_yoga_frog';") && says('js/mail-courier.js', 'Express mail by AFLC Frog') },
});

/** The check of every MEET_MORE line: [{ id, why }] for each that no longer holds. */
export function checkMeetMore() {
  const out = [];
  for (const [id, m] of Object.entries(MEET_MORE)) {
    let ok = false;
    try { ok = Boolean(m.ok()); } catch (err) { out.push({ id, why: err.message }); continue; }
    if (!ok) out.push({ id, why: 'the game says otherwise' });
    if (m.streets && !m.streets().length) out.push({ id, why: 'no streets' });
  }
  return out;
}

/** Files that name a class without putting it anywhere: generated tables, the offer list, the dialog card's pictures, room code itself. */
const NOT_A_PLACE = /(^|\/)(quest-rooms\/|quest-offers\.js$|data-versions\.js$|store-catalog\.js$|icon-hires\.js$|ui\/dialog-card\.js$|page-art-list\.js$|[^/]*-data\.js$)/;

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
  for (const [id, m] of Object.entries(MEET_MORE)) if (people.includes(id) && !out[id]) out[id] = m.words;
  return out;
}
