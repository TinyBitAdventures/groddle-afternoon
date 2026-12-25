/**
 * The restoration checklist: every system of the original Glitch, and how
 * much of it the remake has brought back. tools/build-restoration.mjs reads
 * this, adds the numbers it can compute from the repo (quests, rooms, badges,
 * skills, streets, sounds, recipes, commits) and writes
 * public/restoration/data.json for the walkthrough page at /restoration/.
 *
 * Keep it in sync as work lands: flip an item's `status`, point `evidence`
 * at the files that prove it, then `node tools/build-restoration.mjs`.
 * tests/restoration.test.js fails when evidence is missing or data.json is
 * stale.
 *
 * status:
 *   source      Restored from the source: rules, numbers and copy from the original server code
 *   rebuilt     Rebuilt: the original level or art was never archived, so it is reconstructed from footage
 *   reimagined  Reimagined: nothing survives, so it is designed fresh in the original's spirit
 *   solo        Adapted for solo play: a multiplayer system reworked so one player can enjoy it
 *               (the blurb says what multiplayer shares, where it does)
 *   progress    In progress
 *   missing     Not yet
 *   lost        Can't come back: nothing about it survives, or it was retired
 *
 * multiplayer: what of it works between real players in multiplayer (/play/online/), one
 *   sentence for the report (optional; Track M, register G324). Set it when a two-player live
 *   check has proven the system; the inventory's `mp` overrides name the commits.
 * spot: where the item sits in the page's street diorama (optional).
 * shot: a screenshot under spike/shots/ to illustrate it (optional).
 */

import { readFileSync } from 'node:fs';
import { loadContentCatalogsFromDir } from '../../public/js/content-catalogs.js?v=752f542b';
import { skillAuditTable } from '../../public/js/skill-tree.js?v=017a805c';
import { CONVERSATIONS } from '../../public/js/conversations-data.js?v=f11b7e02';
import { MUSICBLOCK_CATALOG } from '../../public/js/musicblocks.js?v=fcc5c313';
import { SELL_BACK } from '../../public/js/quarter.js?v=16fc30c2';

/**
 * #1262: the counts the blurbs say, each from its data, never typed (tests/restoration-counts-1262.test.js
 * fails on a typed one): the archived streets (the street index less rebuilt rooms and published zones, as
 * build-restoration's streetStats), the skills a player can learn (all but those kept for later, as the
 * home page's "skills to learn"), the told conversations and the recovered Musicblock tunes.
 */
export function archivedStreets(index) {
  return Object.keys(index).filter((t) => !index[t].reconstructed && !index[t].zone);
}
await loadContentCatalogsFromDir(new URL('../../public/assets/content', import.meta.url).pathname);
const fmtCount = (n) => Number(n).toLocaleString('en-US');
export const CHECKLIST_COUNTS = Object.freeze({
  streets: archivedStreets(JSON.parse(readFileSync(new URL('../../public/assets/streets/index.json', import.meta.url), 'utf8')).streets).length,
  skills: skillAuditTable().filter((r) => r.status !== 'later').length,
  conversations: Object.keys(CONVERSATIONS).length,
  musicblocks: Object.keys(MUSICBLOCK_CATALOG).length,
});

/**
 * What the region maps' paintings are (G471, G522, G569, lanes maps15-maps18): each region in
 * tools/provenance/repainted-maps.json is Tiny Speck's own 2012 painting restored from the 2012
 * Encyclopedia (method "restored: ..."), a painting made for the remake from its thumbnail, or one
 * painted from its street layout when it had no thumbnail (public/assets/maps/index.json thumbLocal).
 * A region with a map background but no row shows its thumbnail enlarged. The sentence follows
 * those files: 51 of 51 restored since 2026-11-15.
 * Each region is { name, thumb, restored } (a bare name is a region with a thumbnail).
 */
export function repaintedRegions() {
  const read = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));
  const index = read('../../public/assets/maps/index.json').hubs || {};
  return Object.entries(read('../provenance/repainted-maps.json').regions).map(([id, r]) => ({
    name: r.hubName,
    thumb: Boolean(index[id]?.thumbLocal),
    restored: /^restored/.test(r.method || ''),
  }));
}

/** The map row's art sentence. `total`: the regions with a map painting (default: every row). */
export function mapArtLine(repainted = repaintedRegions(), total = null) {
  const rows = repainted.map((r) => (typeof r === 'string' ? { name: r, thumb: true } : r));
  const all = Math.max(total ?? rows.length, rows.length);
  const and = (names) => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const restored = rows.filter((r) => r.restored);
  const restoredLine = 'Tiny Speck’s own 2012 painting, restored from the 2012 Encyclopedia, which drew it under the game’s roads and names';
  if (restored.length && restored.length === all) return `All ${all} region maps show Tiny Speck’s own 2012 paintings, restored from the 2012 Encyclopedia, which drew them under the game’s roads and names.`;
  const parts = [];
  if (restored.length) parts.push(`${restored.length} of ${all} region maps show ${restoredLine}`);
  const made = rows.filter((r) => !r.restored);
  const withThumb = made.filter((r) => r.thumb).map((r) => `${r.name}’s`);
  const noThumb = made.filter((r) => !r.thumb).map((r) => `${r.name}’s`);
  if (withThumb.length) parts.push(`${and(withThumb)} ${withThumb.length === 1 ? 'is repainted for the remake from its thumbnail' : 'are repainted for the remake from their thumbnails'}`);
  if (noThumb.length) parts.push(`${and(noThumb)} ${noThumb.length === 1 ? 'had no thumbnail, so it is painted' : 'had no thumbnail, so they are painted'} for the remake from the streets alone`);
  if (rows.length < all) parts.push('the rest show Tiny Speck’s small thumbnail of the region, enlarged');
  return parts.length ? `${parts.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Each region’s map shows Tiny Speck’s small thumbnail of it, enlarged.';
}

export const STATUS = Object.freeze({
  source: { label: 'Restored from source', short: 'Restored', tone: 'moss', mark: '✓',
    desc: 'Its rules, numbers and words come straight from the original server code Tiny Speck released.' },
  rebuilt: { label: 'Rebuilt from footage', short: 'Rebuilt', tone: 'sky', mark: '✓',
    desc: 'The rules survive but the level or art does not, so it is reconstructed from gameplay recordings.' },
  reimagined: { label: 'Reimagined', short: 'Reimagined', tone: 'plum', mark: '✓',
    desc: 'Nothing about it survives, so it is designed fresh in the spirit of the original.' },
  solo: { label: 'Adapted for solo play', short: 'Solo', tone: 'sun', mark: '✓',
    desc: 'A multiplayer system reworked so one player can enjoy it: rival Glitches, companions, a hired hand.' },
  progress: { label: 'In progress', short: 'In progress', tone: 'sand', mark: '…',
    desc: 'On the workbench right now.' },
  missing: { label: 'Not yet', short: 'Not yet', tone: 'stone', mark: '',
    desc: 'Recoverable, but not started.' },
  lost: { label: "Can't come back", short: 'Lost', tone: 'dusk', mark: '×',
    desc: 'Nothing about it survives, or Tiny Speck retired it before Glitch closed.' },
});

export const GROUPS = Object.freeze([
  { id: 'world', name: 'The world', blurb: 'Streets, hubs and the physics of getting around Ur.' },
  { id: 'creatures', name: 'Creatures & trees', blurb: 'Piggies, chickens, butterflies, trants and the things that roam.' },
  { id: 'making', name: 'Gathering & making', blurb: 'Gardens, mining, cooking, machines: the crafting economy.' },
  { id: 'economy', name: 'Giants & economy', blurb: 'Quoins, currants, vendors, shrines and imagination.' },
  { id: 'quests', name: 'Quests & adventures', blurb: 'Story quests, quest rooms, races and Paradise.' },
  { id: 'home', name: 'Home & neighbours', blurb: 'Houses, furniture, mail and the people next door.' },
  { id: 'late', name: 'Late game', blurb: 'Rooks, Icons, the Rube, skills and the long tail.' },
]);

export const CHECKLIST = Object.freeze([
  // —— The world ——
  { id: 'streets', group: 'world', name: 'Original streets', status: 'source', spot: 'signpost',
    blurb: `All ${fmtCount(CHECKLIST_COUNTS.streets)} archived streets with their real geometry, layered art, parallax, colour grading and signposts.`,
    evidence: ['public/js/street-loader.js', 'public/js/street-render.js', 'public/assets/streets/index.json'], shot: 'street.png' },
  { id: 'navigation', group: 'world', name: 'Doors, ladders and walls', status: 'source',
    blurb: 'Doors between streets, climbable ladders and solid walls restored from the location files, keys included.',
    evidence: ['public/js/location-navigation.js', 'public/js/features/doors-feature.js'] },
  { id: 'physics', group: 'world', name: 'Glitch physics', status: 'source', spot: 'player',
    blurb: 'The client’s walk, jump, Triple Jump, ladder and air rules, plus each street’s own physics (underwater, low gravity, tiny).',
    evidence: ['public/js/movement.js', 'public/js/location-events.js'] },
  { id: 'street-events', group: 'world', name: 'Street scripts and puzzles', status: 'rebuilt',
    blurb: 'Archived street event scripts run again; puzzle streets got their lost switches and triggers rebuilt. Shim Shiri’s Light Beams are clicked to Beam Up into the gut tubes. A Summer’s Day runs on its own archived street the same way: its 44 scripts, with the lost boxes behind its flitterbugs, pressure stones, pool, orbs and pulse dots rebuilt. De-Embiggenify’s catalogue page keeps its one archived box, the one behind the cake that finds Mr. Hairball’s shiny object.',
    evidence: ['public/js/features/location-events-feature.js', 'public/js/features/puzzles-feature.js', 'public/assets/content/puzzle-triggers.json'] },
  { id: 'dametime', group: 'world', name: 'Dametime and the day cycle', status: 'source', spot: 'clock',
    blurb: 'The official calendar: ten-second minutes, four-hour days, eight-day weeks, and a new day that refreshes Ur.',
    evidence: ['public/js/game-day.js'] },
  { id: 'map', group: 'world', name: 'Hub maps and travel', status: 'source',
    blurb: `Every region’s map with its streets. Travel by signpost; from the map, set a destination for a guided path, or with Teleportation IV teleport to a street you have visited. ${mapArtLine()}`,
    evidence: ['public/js/map-graph.js', 'public/js/travel.js', 'public/js/teleportation.js', 'tools/map-backgrounds/build.mjs', 'tools/provenance/repainted-maps.json'] },
  { id: 'subway', group: 'world', name: 'The Ur subway', status: 'rebuilt',
    blurb: 'Twelve stations under Ur on one loop, the Red Line one way and the Blue Line the other. Go down the station stairs on Gregarious Grange, Groddle Forest Junction or any of the other ten, push A Red Button for a 50-currant ticket (Your Papers must be in order), ride, and get off at any stop or stay on for the next. Ride counts earn Subwayfarer, Ground Hogger, Commuter Mug and Chute Jockey. The fares, lines, announcements, gate and badges come from the source; the stations and the train were never archived, so they are rebuilt from players’ footage with Tiny Speck’s own subway art. With nobody else to wait for, the train leaves ten seconds after you board. The quests use the same stations: Legalize It starts when Gregarious Grange’s Red Button turns you away for want of papers, and the robot in We’re Off to See the Lizard waits on whichever station you go down to.',
    multiplayer: 'Trains are shared: everyone who boards the same line at the same station while a train stands there rides it together, sees the others in the carriage and can chat. A new train waits for three riders or a minute while someone else is on the platform, and each rider gets off at their own stop.',
    evidence: ['public/js/subway.js', 'public/js/subway-line.js', 'public/js/features/subway-feature.js', 'public/js/subway-mp.js', 'tools/build-subway.mjs', 'tools/build-subway-art.py', 'tools/build-realtime-subway.mjs', 'public/assets/streets/GCR177QO65T1EON.json', 'public/assets/streets/GTJ101M7R9O1HTT.json'] },
  { id: 'music', group: 'world', name: 'Music and sounds', status: 'source',
    blurb: 'Every region’s own music again, Urwok, Kloro Haoma and Jal included, from a fan’s copy of the game server’s sound folder, file for file the same as Tiny Speck’s, and the original tracks on many streets and party spaces. Every recovered Musicblock and meditation track, Esquibeth’s melody from her own overlay files, and real recordings for most sound keys (that copy, Wayback files and Tiny Speck’s archived sound effects). Where a theme is still missing (the Enchanted Wood, Eesti, the Rook) a track from Tiny Speck’s downloads page plays instead, and gentle synth stand-ins play the other sounds still lost.',
    evidence: ['public/js/ambient-music.js', 'public/js/sound-board.js', 'tools/sound/sounds-zip-map.json', 'tools/sound/archiveorg-sfx-map.json'] },
  { id: 'avatar', group: 'world', name: 'Your Glitch', status: 'source', spot: 'player',
    blurb: 'Tiny Speck’s own vector avatar, rebuilt part by part: walk, climb, jump, happy, angry, surprised, with real hair, eyes, mouths, hats and clothes in their original colourways, sharp on Retina. Start fresh with Tiny Speck’s new-player picker, four choices for each part, or dress up as a giant, the Rook or a chicken from the original wardrobe. Nineteen pieces Tiny Speck left in greyscale are reimagined with colours borrowed from their siblings, and tagged as such. A player’s 2012 sheets, found on the Wayback Machine, were the first reference for the poses; they stay in the research notes and never ship.',
    multiplayer: 'Other players see you in your own look, and a new outfit shows on their screens as soon as you put it on.',
    evidence: ['public/js/avatar-rig.js', 'public/js/avatar-compositor.js', 'public/js/avatar-anims.js', 'public/js/character-builder.js', 'public/js/avatar-starter.js'] },
  { id: 'camera', group: 'world', name: 'Camera Mode', status: 'source',
    blurb: 'Press C to look around the street; with Eyeballery, the whole street.',
    multiplayer: 'With the Snapshottery card, Enter in Camera Mode takes a Snap that other players can come across in a Camera from the Toy Vendor.',
    evidence: ['public/js/features/camera-mode-feature.js'] },
  { id: 'newxp', group: 'world', name: 'The new-player tutorial', status: 'rebuilt',
    blurb: 'An optional start, and where every new online character begins: pull the chain, drop onto the stone GLITCH letters, and fall from cloud to cloud past the giants\' own words in Tiny Speck\'s lettering ("The Eleven Giants who thought and sang and imagined everything into existence…" through "Let\'s go!"); learn to walk and jump with the Welcoming Flamingo among floating platforms, starry ladders and a teleporter tube, then the Dustbunny, and choose your home street at the Home Street Choosing Facility\'s three stations. Get your first skill, buy two bags on Gentle Island, go home for the Magic Rock\'s send-off, and head out into Ur. The levels\' layouts were never archived, so where the pieces stand is rebuilt from a 2012 recording.',
    evidence: ['public/js/newxp.js', 'public/js/features/newxp-feature.js', 'public/assets/decos/groddle/newxptext_eleven.webp', 'public/assets/decos/groddle/newxpblack_choosestreetstyle_meadow.webp'] },
  { id: 'secrets', group: 'world', name: 'Eleven Secret Locations', status: 'source',
    blurb: 'Twenty DNAja-vu beacons across Ur, a Giant’s message at each, and Lem’s at the eleventh.',
    evidence: ['public/js/secret-spots.js', 'public/js/features/secret-spots-feature.js'] },
  { id: 'hidden-floors', group: 'world', name: 'The hidden floors', status: 'rebuilt',
    blurb: 'Three rooms no signpost leads to, each behind its street’s own hidden teleporter: the lost floor off Goorsh Gam’s treetops, the forgotten floor up in Odena Odes’ ceiling, and the missing floor at the top of Ilmenskie’s cave mouth, a running Triple Jump off the mushroom caps. The lost and missing floors are rebuilt from players’ footage and Snaps with Tiny Speck’s own apartment-hall art: ripped posters, dripping pipes, a climbable vine.',
    evidence: ['public/js/hidden-floors.js', 'public/js/features/hidden-floors-feature.js', 'public/assets/streets/GA9QUBPI49J2MOB.json', 'public/assets/streets/GUV1CSSE49J2P2C.json'] },
  { id: 'vicars-peak', group: 'world', name: 'Vicar’s Peak', status: 'rebuilt',
    blurb: 'The Groddle Heights cliff behind Thornfad Layers’ locked door (Door Key 1): seven tiers of pebbly ledges, wooden ladders twined with vines, and a stone-arched door at the top that leads on to Mossystep. Home to 6 Piggies, 4 Chickens and a Metal Rock, between its loading card’s 11 and 7 and its street page’s 1 and 1. Its layout was never archived, so it is a reconstruction from a 2011 party recording and two players’ 2012 Snaps, built with Tiny Speck’s own Heights art.',
    evidence: ['public/js/vicars-peak.js', 'public/js/features/vicars-peak-feature.js', 'public/assets/streets/GCR1516SFHM122V.json', 'tools/build-vicars-peak.mjs'] },
  { id: 'picture-rooms', group: 'world', name: 'Rooms rebuilt from pictures', status: 'reimagined',
    blurb: 'Four places no archive kept, rebuilt from players’ pictures with Tiny Speck’s own art. Snowed In, behind Abbasid River’s door: an apartment hall buried in drifts, eight doors, four windows onto snowy firs, a lift, a teleporter beam and a campfire with washing on the line. Growing Stuff, behind Abbasid Jail’s door: the same hall in lavender, its doors and windows boarded up, with raised beds of ferns and mushrooms along the front. Ethereal Endeavour, behind Doonboggle Trail’s locked door (Door Key 1): a cellular room of neurons and floating quoins, out through the EXIT in the membrane. Martleby Hare, behind Rookthills Lay’s locked door (Door Key 2): a Seams cliff of mossy ledges down to a stone-arched door that opens on Footlands Heath’s balcony.',
    evidence: ['public/js/rebuilt-rooms.js', 'public/js/features/rebuilt-rooms-feature.js', 'tools/build-rebuilt-rooms.mjs', 'public/assets/streets/GA9RLGSQ05F3Q69.json', 'public/assets/streets/GA9EKMN138D3QK2.json', 'public/assets/streets/GCR14T7ECHM18G8.json', 'public/assets/streets/GA9S2N3F15F3JD3.json'] },
  { id: 'interrogation', group: 'world', name: 'The Interrogation room', status: 'reimagined',
    blurb: 'A room nothing in the original game led into: a staff street in the developers’ hub that survives only as one 2011 picture, a bare bulb over a booth of grey office partitions with a red chair in it. Rebuilt from that picture with the Bureaucratic Hall’s own art (its cubicle walls, waiting-room sign, light and door, and its waiting chair in red), it is now the moderators’ room: an administrator goes there from the console, and the door on the left takes them back where they were. Play it to look inside.',
    evidence: ['public/js/interrogation-room.js', 'public/js/features/interrogation-room-feature.js', 'public/assets/streets/GIFLFPPBUUT11SP.json', 'public/assets/sprites/interrogation/waiting-chair-red.svg', 'tools/interrogation/build-chair.mjs', 'tests/g352-interrogation-room.test.js'] },
  { id: 'ancestral-lands', group: 'world', name: 'The Ancestral Lands', status: 'source',
    blurb: 'Baqala, Choru, Zhambu and Xalanga weigh on you: Overwhelming Ancestral Nostalgia gives you 10 minutes a visit (11 and 12 with the two Prepared For Ancestral Nostalgia cards), Dust Trap remnants and Ancestral Spirits buy time back, and time away wins half of it back. Run out and you are Overwhelmed: sent to a street beyond the savanna and kept out for half an hour. The longer you stay, the bolder the Juju Bandits get.',
    evidence: ['public/js/ancestral-nostalgia.js', 'public/js/ancestral-nostalgia-data.js', 'public/js/features/juju-bandits-feature.js', 'public/js/juju-bandits.js', 'tests/g39-ancestral-nostalgia.test.js'] },

  // —— Creatures & trees ——
  { id: 'piggies', group: 'creatures', name: 'Piggies', status: 'source', spot: 'piggy',
    blurb: 'Pet, nibble for meat, feed, name, capture and incubate, with the exact Animal Kinship tables; piggies keep a mood and hunger, sulk in gloomy places and wander over to eat dropped food.',
    multiplayer: 'A street Piggy is everyone’s: its mood, hunger and daily clock, and who petted, nibbled or fed it, are kept by the server, and a hungry one eats a tree’s fruit in front of everyone; a server restart keeps them.',
    evidence: ['public/js/animal-kinship.js', 'public/js/animal-husbandry.js'] },
  { id: 'chickens', group: 'creatures', name: 'Chickens', status: 'source', spot: 'chicken',
    blurb: 'Squeeze for grain, incubate eggs, raise chicks.',
    multiplayer: 'A street Chicken is everyone’s: it walks the same path for every player on the street and stops for everyone while any player has its menu open or squeezes it, everyone sees it squeezed, and one sitting on an egg sits for everyone until it hatches for the player who gave it. Each player keeps their own squeezes a day, which the server counts too; a server restart keeps it all. On another player’s home street you can squeeze their Chickens, which fills their Magic Rock, and a Chicken the Rook rooked needs three different players to revive it.',
    evidence: ['public/js/animal-kinship.js', 'public/js/street-creatures.js'] },
  { id: 'butterflies', group: 'creatures', name: 'Butterflies', status: 'source', spot: 'butterfly',
    blurb: 'Massage with lotion, then milk; the onboarding quests start here.',
    multiplayer: 'A street Butterfly rests or flies in the same place for every player on the street, and everyone sees it massaged and milked. Each player warms it up for themselves and keeps their own milkings a day, which the server counts too. On another player’s home street you can massage and milk their Butterflies, which fills their Magic Rock, and a Butterfly the Rook rooked needs three different players to revive it.',
    evidence: ['public/js/animal-kinship.js', 'public/js/tools.js', 'public/js/street-creatures.js'] },
  { id: 'trants', group: 'creatures', name: 'Trants and Wood Trees', status: 'source', spot: 'tree',
    blurb: 'Six living trees to pet, water and harvest (with super harvests), Wood Trees for planks, and Tree Poison: a poisoned tree dies into a dead tree you clear and replant.',
    multiplayer: 'Trees are shared by everyone on the street: a harvest by anyone wears a Wood Tree down, and a tree the Rook rooks loses its fruit for everyone until it is revived. Tree Poison, its antidote and a tree’s death are everyone’s too: a poisoned tree dies for the whole street, and its Planks fall for the one who poured it. A tree’s poison, its death and the Rook’s damage survive a server restart.',
    evidence: ['public/js/trants.js', 'public/js/trant-care.js', 'public/js/woodcutting.js', 'public/js/tree-poison.js'] },
  { id: 'batterflies', group: 'creatures', name: 'Batterflies and guano', status: 'source',
    blurb: 'Cave Batterflies that turn food into guano, and the bar that boosts them.',
    multiplayer: 'A Batterfly flies the same loops for everyone on its street, and its appetite is shared: what one player feeds it counts toward the next player’s guano.',
    evidence: ['public/js/animal-husbandry.js', 'public/js/street-creatures.js'] },
  { id: 'foxes', group: 'creatures', name: 'Foxes and Heli Kitties', status: 'source',
    blurb: 'Fox brushing in the preserves and the kitties overhead.',
    multiplayer: 'A preserve’s foxes and baits are everyone’s there: one fox comes for every three players on the street, so ten players can see four at once and all earn Fox Flurrier. A fox three players have brushed runs off for everyone, and eight players past the Ranger fill the preserve.',
    evidence: ['public/js/foxes.js', 'public/js/foxes-mp.js'] },
  { id: 'crabs', group: 'creatures', name: 'Crabs', status: 'solo',
    blurb: 'Crabs on eight streets will listen to your Musicblocks, and one that hears its oldest tune is a happy crab. Flatter one and hug it for Crabato Juice. Play a crab the tune it just heard and it still shouts and sulks, but solo you keep the block: the original destroyed it, which only made sense with other players in between. In multiplayer the crab keeps it, as in the original.',
    evidence: ['public/js/crabs.js', 'public/js/features/crabs-feature.js'] },
  { id: 'conversations', group: 'creatures', name: 'Animals, trees and shrines tell their stories', status: 'source',
    blurb: `Walk up to a chicken, piggy, butterfly, tree, rock, peat bog, barnacle, patch, shrine or Icon and it may call you over with something to tell. All ${fmtCount(CHECKLIST_COUNTS.conversations)} of their conversations come word for word from the source, offered by its rules: one every half hour, every 15 seconds while you are in the middle of a chain, and none until you have given to every shrine. Forty-three of them lead up to the shrines, whose stories wake the Street Spirits’ own. A talk cut off by a reload picks up where it stopped.`,
    evidence: ['public/js/conversations.js', 'public/js/conversations-data.js', 'public/js/features/conversations-feature.js', 'tools/build-conversations.mjs'] },
  { id: 'ecology', group: 'creatures', name: 'Who lives where', status: 'source',
    blurb: 'Each street’s real population of animals, trees, rocks and shrines from the archive.',
    evidence: ['public/js/street-ecology.js', 'public/assets/content/street-ecology.json'] },

  // —— Gathering & making ——
  { id: 'gardens', group: 'making', name: 'Gardens and herbs', status: 'source', spot: 'garden',
    blurb: 'Hoe, plant, water and harvest crops and herbs, with the Master Gardener potions.',
    multiplayer: 'Anyone holding a key to your house can water, plant, clear and harvest your gardens, and you see it at once if you are online.',
    evidence: ['public/js/garden.js', 'public/js/master-garden.js'] },
  { id: 'mining', group: 'making', name: 'Mining and metal', status: 'source', spot: 'rock',
    blurb: 'Mine four rock types, smelt, grind and make metal with the original tools. Other Glitches sometimes work a rock near you: Help mine it for I Me Mine, and when they join your rock each one adds to what you get.',
    multiplayer: 'Rocks are shared by everyone on the street, and real players can help each other mine for more chunks. On a friend’s home street you can mine the rocks they cultivated: the chunks are yours, the rock and its wear are the same for everyone, and mining one out fills their Magic Rock.',
    evidence: ['public/js/mining.js', 'public/js/help-mine.js', 'public/js/features/help-mine-feature.js'] },
  { id: 'cooking', group: 'making', name: 'Cooking and making', status: 'source',
    blurb: 'The recipe catalog across every making tool, with skill rules and tool wear.',
    evidence: ['public/js/making.js', 'public/assets/content/recipes.json'] },
  { id: 'powders', group: 'making', name: 'Powders', status: 'source',
    blurb: 'Every Beaker powder does its own thing again: No-No Powder’s rush and crash, Sneezing and Sparkle Powder, the Fecundity powders that make the animals drop their edibles, Fertilidust for the trees (it brings dead ones back to life), and hallowed powder that doubles or triples your next shrine donation. In multiplayer, Sneezing and Sparkle Powder reach every other player on the street.',
    multiplayer: 'Sneezing Powder and Sparkle Powder spread to the other players on your street.',
    evidence: ['public/js/powders.js', 'public/js/features/powders-feature.js'] },
  { id: 'potions', group: 'making', name: 'Potions', status: 'source',
    blurb: 'Every Cauldron potion can be quaffed or poured again: the Amorous Philtre’s Feeling Called Love, the Elixir of Avarice’s fifty extra quoins, favor from a Draught of Giant Amicability (shake it for another Giant), the Keycutter Tonic, Potions of Animal Youth, clouds that embiggen or shrink you, Rainbow Juice that sends you up, and Trantsformation Fluid that turns one tree into another. You can munch a Rug, too.',
    multiplayer: 'Quaff a Charades Potion and everyone on your street can play: the first to say your word wins.',
    evidence: ['public/js/potions.js', 'public/js/features/potions-feature.js'] },
  { id: 'machines', group: 'making', name: 'Machines and the Still', status: 'source',
    blurb: 'Assemble Blockmakers, Fuelmakers and Woodworkers; fuel them; distil hooch. Set an assembled machine down on your home street, in your house or in your Tower, and use it there.',
    multiplayer: 'A machine set down on a home street, in a house or in a Tower is the same for everyone there, even while its owner is away: anyone can refuel it, start a make and collect what they made, one job at a time, and each make by a visitor on the home street adds 7 to the owner’s Magic Rock. Only the owner or a key-holder can pick it up.',
    evidence: ['public/js/machines.js', 'public/js/home-machines.js', 'public/js/features/home-machines-feature.js'] },
  { id: 'resources', group: 'making', name: 'Peat, dirt, jellisacs and more', status: 'source',
    blurb: 'Harvestable street resources and their rare drops.',
    multiplayer: 'Peat, dirt, jellisacs and the other resources are shared by everyone on the street: what one player takes is gone for the rest, and players can help each other dig a Dirt Pile for more Earth and Loam. On a friend’s home street you can harvest their Peat Bogs, dig their Dirt Piles and scrape their barnacles too, even while they are away, and each one fills their Magic Rock.',
    evidence: ['public/js/features/resource-nodes-feature.js', 'public/js/drop-tables.js'] },
  { id: 'tools', group: 'making', name: 'Tools that wear and mend', status: 'source',
    blurb: 'Every tool’s exact condition, breakage and Tinkertool repairs.',
    multiplayer: 'A tool keeps its own wear when you trade it, give it, drop it or sell it at auction to another player.',
    evidence: ['public/js/tools.js'] },

  // —— Giants & economy ——
  { id: 'quoins', group: 'economy', name: 'Quoins', status: 'source', spot: 'quoin',
    blurb: 'All eight quoin types, daily limits, multipliers and Qurazy quoins. Each street quoin spot is given one of the original quoin classes, which sets what it gives (a tiny 1, a small 2 to 6, a steady 25, a long-wait 2 to 100) and how long it takes to come back. Grab an iMG, mood, energy or currants quoin near other Glitches and they get a shard, and their grabs near you share with you. In multiplayer a street’s quoins are shared: the first to touch one gets it.',
    multiplayer: 'A street’s quoins are shared by everyone on it: the first player to touch one gets it.',
    evidence: ['public/js/quoins.js', 'public/js/quoin-shards.js', 'public/js/features/quoin-shards-feature.js'] },
  { id: 'mystery-quoins', group: 'economy', name: 'Mystery quoins', status: 'reimagined',
    blurb: 'Tiny Speck drew mystery quoins and their server knew the type, but never gave one a reward: grabbing it counted toward the day and added nothing. Here a mystery quoin keeps its question-mark art until you grab it, then turns into an iMG, mood, energy or currants quoin, each as likely, pays what that quoin pays on the spot (a small 2 to 6, now and then 25, times your multiplier) and says what it became, as in "Mystery quoin: +4 mood". It still counts toward the daily limit.',
    multiplayer: 'The realtime server rolls what a shared mystery quoin becomes, and the player who grabs it sees what it paid.',
    evidence: ['public/js/quoins.js', 'public/game.js', 'tests/mystery-quoins.test.js'] },
  { id: 'shrines', group: 'economy', name: 'Giants and shrines', status: 'source', spot: 'shrine',
    blurb: 'Donate at the eleven Giants’ shrines for favor; a waiting emblem is handed over as you walk past, and the third shrine you pass says hello. Spend favor, or a spare emblem, to learn the skill you are studying faster.',
    multiplayer: 'When the Rook attacks, any player can prime the street’s shrine, and everyone there strikes the same Rook with their offerings.',
    evidence: ['public/js/shrines.js'] },
  { id: 'bureaucratic-halls', group: 'economy', name: 'Bureaucratic Halls', status: 'rebuilt',
    blurb: 'The hall doors on Gregarious Grange, Chego Chase and Baeli Bray open again onto the Bureaucratic Hall and the Andra and Muufo halls, drawn in Tiny Speck’s own hall art: the desk room, the waiting wall with its orange chairs, the WAITING AREA plaque, the PLEASE WAIT stand and the counter. A bureaucrat comes over to greet you and sends you to the waiting area. Wait ten seconds without moving (move, and you are told to just wait) and one comes to call you. Talk to them for a Card-Carrying Qualification, Your Papers or a General Building Permit, get passed along, answer the random question and pay the fee. The halls’ layout was never archived, so where the signs hang is ours. Every hall has its Water Cooler; a Cup of Water tastes bureaucratic-y and brings on Being Watched.',
    multiplayer: 'Everyone in a hall shares it and its four bureaucrats: one serves one player at a time, the others see who is busy with whom, and when all are busy you wait in line for the next one free. Stand idle at the counter for a minute and you lose your turn.',
    evidence: ['public/js/features/bureaucratic-halls-feature.js', 'public/js/bureaucratic-hall.js', 'public/js/halls-mp.js', 'tools/build-realtime-halls.mjs', 'public/assets/decos/groddle/bureaucratic_hall_bg.webp', 'public/js/bureaucracy.js'] },
  { id: 'bags', group: 'economy', name: 'Bags and the 16-slot pack', status: 'source',
    blurb: 'The pack holds 16 stacks; Generic and Bigger Bags, Toolboxes, the Spice Rack, Alchemistry Kit, Cubimal Case and Elemental Pouch add their own slots and open above the pack. A full pack refuses pickups and vendor buys with the original words, the Grinder destroys the elements it makes that you can’t carry (Barnacle Talc falls to the ground), and the magic rock holds anything else until there is room. Online characters made before bags were given starter bags through the ledger, once.',
    evidence: ['public/js/pack-slots.js', 'public/js/features/bags-feature.js'] },
  { id: 'vendors', group: 'economy', name: 'Street spirits and vendors', status: 'source', spot: 'vendor',
    blurb: 'The original stores, stock and prices, buying and selling. The scarecrow Gardening Tools Vendor, the Meal Vendor, the Tool Vendor, Uncle Friendly, Helga and the Sno Cone Vending Machine stand on the eleven streets the archive puts them on, each with its own store, and the scarecrow sends you on his Meet the Merchants errands. Sno Cones give iMG, not energy: each colour needs its level, the fourth of the day may freeze your brain, and a dropped cone melts. A Street Spirit you have not visited for a game day may get lonely: it calls you from the corner of the screen in its porthole, asks to be your destination, cries on its street until you walk up to it, and thanks you with 1000 iMG, or throws you a party.',
    evidence: ['public/js/vendor.js', 'public/js/store-catalog.js', 'public/js/vendor-npcs.js', 'public/js/features/vendor-npcs-feature.js', 'public/js/sno-cones.js', 'public/js/features/sno-cones-feature.js', 'public/js/spirit-loneliness.js', 'public/js/features/spirit-loneliness-feature.js'] },
  { id: 'imagination', group: 'economy', name: 'Imagination upgrades', status: 'source',
    blurb: 'The upgrade card shop with its hand of three cards, re-deals and effects.',
    evidence: ['public/js/imagination.js'] },
  { id: 'levels', group: 'economy', name: 'Levels, energy and mood', status: 'source',
    blurb: 'The official XP table, level rewards, metabolics, idle mood loss and food variety.',
    multiplayer: 'From level 5 your level shows on your player page, and you are listed on the Players page.',
    evidence: ['public/js/progression.js', 'public/js/food.js', 'public/js/metabolics.js', 'public/js/mood-decay.js'] },
  { id: 'badges', group: 'economy', name: 'Badges', status: 'source',
    blurb: 'The full badge catalog with official art and the original counters.',
    multiplayer: 'From level 5 your badges are on your player page for everyone to see, and the badges for things done with others, like buddies, hugs and helping at a friend’s home, are earned with real players.',
    evidence: ['public/js/achievements.js', 'public/js/exploration.js'] },
  { id: 'trading', group: 'economy', name: 'Trading and giving between players', status: 'source',
    blurb: 'In multiplayer, trade items and currants face to face with another player on your street, up to six stacks a side as in the original: the server holds both offers until you both accept, and the site settles the swap so only what you really hold can change hands. Or give a stack, a written note or a wrapped Gift Box to a player beside you; the site moves it from your ledger to theirs, and they unwrap the box.',
    multiplayer: 'Trade face to face, or give a stack, a written note or a wrapped Gift Box to a player on your street, or drag a pack item onto them to give it. Drop a stack on a public street and everyone there sees it; once you have walked away from it, whoever picks it up first has it. Make a trade offer from the Menu and everyone on the street, and anyone who arrives, hears you are looking for someone to trade with for five minutes; Start negotiation! opens the trade.',
    evidence: ['public/js/trade.js', 'public/js/features/trade-feature.js', 'public/js/gifts.js', 'public/js/features/gifts-feature.js'] },
  { id: 'auctions', group: 'economy', name: 'Auction house', status: 'source',
    blurb: 'In multiplayer, sell a stack to other players for the price you name, and browse, search and buy what they list, at the original’s prices: a non-refundable 1.5% listing fee (at least 3 currants), 8% commission on a sale, 72 hours to sell. Bought, cancelled and expired stacks come by mail from the Auction Fulfillment and Logistics Corporation ten minutes later. The auction pages were never released, so the Auctions window is drawn new.',
    multiplayer: 'List, browse, search and buy between real players; the site holds every listing and moves the stacks and currants through the ledger.',
    evidence: ['public/js/auctions.js', 'public/js/features/auctions-feature.js'] },

  // —— Quests & adventures ——
  { id: 'quests', group: 'quests', name: 'Story and skill quests', status: 'source', spot: 'rock-magic',
    blurb: 'Hundreds of original quests with their dialogue, offered by the Magic Rock or, where the original had one, their own giver: your Butler, the Ghost of Gwendolyn, the Greeterbot.',
    multiplayer: 'The quests that need other players are offered between real players: bootlegging Hooch, handing out Teleportation Scripts, kind gifts, tending, watering and gifting a friend’s home, meditating and radiating together, digging a Dirt Pile together (It Takes Two), and each race challenge goes in the challenger’s quest log.',
    evidence: ['public/js/quests.js', 'public/js/quest-offers.js', 'public/js/quests-mp.js'] },
  { id: 'quest-rooms', group: 'quests', name: 'Quest rooms', status: 'rebuilt',
    blurb: 'Private quest instances: almost none survive, so each is rebuilt from the quest code and gameplay footage.',
    evidence: ['public/js/features/quest-instances-feature.js', 'public/js/quest-rooms/catalog.js'] },
  { id: 'story-quests', group: 'quests', name: 'Hand-built story quests', status: 'rebuilt',
    blurb: 'Phantom Glitch, Rooks’ Woods, Museum of the Rook, Winter Walk, A Summer’s Day, Ilmenskie Jones, Legalize It and more. A Summer’s Day is Tiny Speck’s own memory street, archived as a copy of its template: its flitterbugs, signs, pressure stones, pool, glowing orbs and ladder, with only its Annex drawn. Rooks’ Woods’ Crushers are Tiny Speck’s own crusher art, and the Rook Egg rests in their rook nest. The Museum of the Rook is laid out on the points its quest code kept (where you arrive, where Greeterbot waits and goes, where each painting hangs and where each speaker stands you): Tiny Speck’s framed paintings with their brass plaques, each lesson playing its three frames inside the real frame, the tower’s wood wall and pointed windows, the Mezzanine door and plaque, the Exhibits sign, the bench, spotlights over the orb and the shrine, the shrine’s speaker on its stand, and the wooden Greeterbot. De-Embiggenify shrinks you onto Eesti Life Catalog Page 17 as Tiny Speck built it: the sleeping cat, sofa, ornate chair, kitty frames and long table, climbed by its own sneaker and chair up to the cake.',
    evidence: ['public/js/ghost-quest.js', 'public/js/rook-woods.js', 'public/js/rook-museum.js', 'public/js/rook-art.js', 'public/assets/sprites/quests/rook-woods/crusher@3x.webp', 'public/assets/sprites/quests/rook-museum/rook_hall_painting_01_frame@3x.webp', 'public/js/winter-walk.js', 'public/js/summers-day.js', 'public/js/de-embiggenify.js'] },
  { id: 'purple-journey', group: 'quests', name: 'The Purple Journey', status: 'rebuilt',
    blurb: 'Imbibe an Essence of Purple and wait: the minute of HURRY UP PLEASE ITS TIME, then Le Voyage Violet, where Scions of Purple say strange things and quoins appear. Purpled Out follows, and three journeys earn Elementary Penguin. The room was never archived, so it is rebuilt from the players’ Snaps: its washing, moon, mushrooms, frond heads, ferns, ghost and owl are Tiny Speck’s own pieces, and its drippy stumps and carved spiral stones are new pictures made for Groddle (reimagined).',
    evidence: ['public/js/purple-journey.js', 'public/js/features/purple-journey-feature.js', 'public/js/purple-journey-scene.js'] },
  { id: 'paradise', group: 'quests', name: 'Ticket to Paradise', status: 'rebuilt',
    blurb: 'Thirteen private courses: Cloud Rings, Radial Heights, Starlit Night, Slip ’N Slide, Aerial Boost, Mountain Scaling, Abysmal Thrill, Arbor Hollow, Bippity Bop, Cloud Flight, Updraft, Sky Plunge and Drafty Uplift. Tiny Speck built Updraft and Drafty Uplift, but they may never have reached players: only eleven Paradise courses are known to have gone live.',
    evidence: ['public/js/paradise-flight.js', 'public/js/paradise-courses.js', 'public/js/paradise-course-runtime.js'] },
  { id: 'races', group: 'quests', name: 'Races and Game of Crowns', status: 'rebuilt',
    blurb: 'Seven race courses rebuilt from footage, raced against recovered rival Glitches under the final ticket-race rules, to Tiny Speck’s own finish gate: a striped post behind you, one in front and the red and white bar between (how far apart they stand is ours). In multiplayer, Grab ’Em Good, the seven finish-line races and the Game of Crowns are against the real players on your street; played alone, against the rival Glitches.',
    multiplayer: 'Grab ’Em Good, the seven finish-line races, The Great Hog Haul and the Game of Crowns (four players, the crown, tags and locks decided by the server) are played against the real players on your street; a reload mid-race ends it for both, as a logout did. A reload during a Game of Crowns takes you out while the others play on, and nobody races from Naraka. Math Mayhem, the crowd game on the same arena, is played between real players too: a Game Pig beside the ticket dispensers puts four to twenty in one game, blue and red teams add and subtract numbers when they touch, and the first to make the target wins.',
    evidence: ['public/js/races.js', 'public/js/game-of-crowns.js', 'public/js/races-mp.js', 'public/js/crowns-mp.js', 'public/js/math-mayhem.js'] },
  { id: 'hog-haul', group: 'quests', name: 'The Great Hog Haul', status: 'source',
    blurb: 'The piggy-wrangling race, on its real cave street, by the original rules: against the real players on your street in multiplayer, against a rival when played alone.',
    multiplayer: 'In multiplayer the ticket challenges the real players on your street, the server decides every sack, Piggy and pen delivery, and the challenge puts The Great Hog Haul in your quest log, finished when you win.',
    evidence: ['public/js/hog-haul.js', 'public/js/hog-haul-mp.js'] },
  { id: 'street-jobs', group: 'quests', name: 'Street projects', status: 'source',
    blurb: 'Build new streets and upgrades together. In multiplayer everyone on the street fills the same phases, the site takes what you give from your pack, rewards follow the original shares and top contributors, and a finished street opens its road for everyone. Solo has a hired hand.',
    multiplayer: 'Everyone on a street fills the same project, a finished street opens its road for everyone, and a group can claim one of the ten group halls and build it as its own.',
    evidence: ['public/js/street-jobs.js', 'public/js/street-jobs-mp.js', 'public/js/features/street-jobs-feature.js'] },
  { id: 'feats', group: 'quests', name: 'Feats', status: 'source',
    blurb: 'The Last Feat’s incantation chain and ten of the old Feats. In multiplayer one Feat a day is shared by everyone playing: a live bar with its minimum, bonus and supermegabonus goals, contributors ranked, petrified rocks by place and the top-contributor badges. Solo keeps them as goals of your own, each worth a Small Petrified Rock and open again a game week later, with local companions taking the chain’s other parts.',
    multiplayer: 'One Feat a day is shared by everyone playing, with its goals, the contributors ranked and the top-contributor badges. The 13 who put in most get a Large Petrified Rock.',
    evidence: ['public/js/feats.js', 'public/js/solo-feats.js', 'public/js/feats-mp.js'] },
  { id: 'parties', group: 'quests', name: 'Party spaces', status: 'source',
    blurb: 'All eight party packs and their party streets. In multiplayer a pack opens one space for your whole party: everyone gets a way in, shares the clock, the Party ATM and the quoins, and the creator can kick someone out.',
    multiplayer: 'A Party Pack opens one party space for your whole party, with a shared clock, Party ATM and quoins, kept through a server restart; a space that can’t go on gives back what it cost.',
    evidence: ['public/js/party-spaces.js', 'public/js/party-spaces-mp.js', 'public/js/features/party-spaces-feature.js'] },
  { id: 'smuggling', group: 'quests', name: 'The Smuggler', status: 'source',
    blurb: 'Carry Contraband across Ur without a Deimaginator catching you, then break the wrongfully imprisoned Smuggler out of his cell.',
    evidence: ['public/js/smuggling.js', 'public/js/features/smuggling-feature.js', 'public/js/quest-rooms/penalty.js'] },
  { id: 'seasons', group: 'quests', name: 'Holidays', status: 'source',
    blurb: 'Zilloween, Glitchmas and Pi Day on their dates, and the Egg Hunt all year from Egg Plants.',
    evidence: ['public/js/seasons.js', 'public/js/features/seasons-feature.js', 'public/js/features/drops-feature.js'] },

  // —— Home & neighbours ——
  { id: 'homes', group: 'home', name: 'Your house and yard', status: 'source', spot: 'mailbox',
    blurb: 'Get your house and home street free, as in 2012: the Magic Rock hands you a Home Street Ticket and the Home Street Selection Machine takes it for a Meadow, Firebog or Uralia street. Paper it wall by wall with Tiny Speck’s own 109 wallpapers, floors and ceilings, decorate rooms (see Furniture and decorating), cultivate the street (and move its Mailbox, Magic Rock and Mail Dispatcher wherever you like) and the private back yard left of the house (walk out through the house’s open end; worn-out rocks, gardens and patches become protos you restore with a project), expand both (the yard from 5 to 20 segments, which with a full-width street earns Landgrabber), restyle the street as any of the original 37 street styles and the back yard as any of 36 of its 37 (Change Style, level x 10 iMG; each rebuilt from Tiny Speck’s own scenery, a yard drawn like the street its template pairs with, and 25 yards, among them Bewitched Backwoods, Night Lights, Silent Orbit and the pine-forest yards, from players’ pictures of the yards themselves), keep animals. A Butler arrives in a box, stitched part by part from Tiny Speck’s own pieces (choose its head, face, accessory, body, arms and legs), to greet you home, hold what neighbours leave, invite you to join the club and hear about it, and swap daily hi signs with you (press 5; outrun its hi for the evasion badges). Add a second and third floor with a Door (the Furniture Store, or recipe 260): set it on your top floor and put Wall Segments, Urth Blocks, Girders and Construction Tool work into Build a New Floor, priced by how wide the house is, as in 2012.',
    multiplayer: 'Visitors on your home street fill your Magic Rock’s daily iMG, and you collect it there the next game day; your page on the site shows your home street as a diorama drawn from the game’s own art.',
    evidence: ['public/js/homes.js', 'public/js/home-ticket.js', 'public/js/home-decor.js', 'public/js/home-wallpaper.js', 'public/js/home-cultivation.js', 'public/js/home-styles.js', 'public/js/hi-signs.js', 'public/js/home-pool-mp.js', 'public/js/home-layout.js'] },
  { id: 'furniture', group: 'home', name: 'Furniture and decorating', status: 'source',
    blurb: 'Buy furniture at the Furniture Store or make it, then decorate in Decoration Mode: drag pieces around a full-screen room, flip them, move them forward or back, and set things from your pack on shelves, tables and seats. Give any piece a new style: the original’s 565 furniture upgrades in Tiny Speck’s own art, 113 of them free and the 452 that cost credits sold for currants instead, at 1,000 currants a credit (reimagined: the going rate players sold credit furniture at in the 2012 Marketplace forum), so a 15 credit Chair style is 15,000 currants; Bonus Furniture Upgrade I to III turn 5% of the furniture you make into a style that cost credits. Cabinets open to their own grid of slots (32, 16, 9 or 6), and a Storage Display Box shows off one kind of thing, priced for visitors to buy.',
    multiplayer: 'Visitors in your house buy from your Storage Display Boxes, the currants waiting on the box until you collect them, and friends with your key open your cabinets.',
    evidence: ['public/js/home-decor.js', 'public/js/furniture-upgrades.js', 'public/js/furniture-upgrade-picker.js', 'public/js/home-storage.js', 'public/js/features/home-storage-feature.js'] },
  { id: 'notes', group: 'home', name: 'Notes and Notice Boards', status: 'source',
    blurb: 'With Penpersonship and a working Quill, turn a sheet of Paper into a Note and write on it (a 150-character title and 1,000 characters), then read it, give it, put it in a Fortune Cookie or pin it to a Notice Board, which holds ten. Notes on the ground and on the boards read and come away as they did.',
    multiplayer: 'A Notice Board is shared by everyone on its street: what you pin, the others read with your name on it and can take.',
    evidence: ['public/js/street-furniture.js', 'public/js/note-view.js', 'public/js/features/street-furniture-feature.js', 'public/js/boards-mp.js', 'public/js/features/boards-mp-feature.js'] },
  { id: 'mail', group: 'home', name: 'Mail', status: 'source',
    blurb: 'Mailboxes, postage, parcels and replies. A letter with an item comes by AFLC Frog, and the Mail Dispatcher by the signpost on your home street sends parcels.',
    multiplayer: 'Write to other players, online or not: a letter, one stack and currants, for the original’s postage, to a buddy or anyone by name. Parcels arrive seven minutes later; read your letters anywhere from the mail button, which shows when a parcel waits, and collect what they carry at any mailbox, yours or one on a street. Your Butler tells you that you have mail. Replies quote the letter they answer, and a parcel nobody can take comes back to you. Stacks you buy at auction, and your own that did not sell, come by mail too.',
    evidence: ['public/js/mailbox.js', 'public/js/mail-courier.js', 'public/js/features/mail-courier-feature.js', 'public/js/player-mail.js', 'public/js/features/player-mail-feature.js'] },
  { id: 'neighbours', group: 'home', name: 'Neighbours', status: 'reimagined',
    blurb: 'Visiting Stones lead to six authored neighbours, standing in for other players’ homes.',
    multiplayer: 'Visit other players’ homes as they keep them, their Mailbox where they moved it and their Butler at his post, knock to be let in, give friends house keys, leave a package or a message with their Butler, and water and tend their gardens with their key. Put up to five friends’ homes on your home street’s signpost, post a note on a Note Pole for visitors to read, sell furniture to visitors (the price waits in a Pile of Currants), and restore a friend’s worn-out cultivations together. On a friend’s home street you can harvest their Wood Trees, plant your own beans in their Patches, pet their Seedlings and whistle their Firefly Hive’s Fireflies into your jar, even while they are away; a jar you fill there fills their Magic Rock. While you are away, your Butler tells you who comes onto your home street and what they say there, and says what you tell it to.',
    evidence: ['public/js/neighbours.js'] },
  { id: 'more-homes', group: 'home', name: 'Quarter lots, apartments and treehouses', status: 'rebuilt',
    blurb: `Glitch’s other homes, beside the home street, whose streets were never archived and are rebuilt from Tiny Speck’s templates and players’ pictures: a house on a Quarter lot, in a row of neighbours’ houses (follow a QUARTER signpost on Marylpole Mount, Mien Evoke or Isalan Interval); an apartment behind a For Sale door in Gregarious Towers or Sabudana Drama Towers, with its own name plate and a balcony garden; and a treehouse in the pines off Doon Way, Pasha’s Place and Fairgower Lane, or on the ground off Tii Street, bought with a copy of the Groddle Gazette (ours: Glitch sold houses on its Realty pages). Glitch let a player own one home at a time; here you can keep one of each, every place has its own door to leave Open, Knock or Locked, and anything bought sells back for ${Math.round(SELL_BACK * 100)}% of what you paid.`,
    multiplayer: 'On a Quarter block, a tower floor or a treehouse street your neighbours are real players: each claimed lot shows its owner’s house or name, and visitors knock at your door or come in with your key.',
    evidence: ['public/js/quarter.js', 'public/js/apartment.js', 'public/js/treehouse.js', 'public/js/treehouse-quarter.js', 'public/js/gazette.js'] },
  { id: 'tower', group: 'home', name: 'Your Tower', status: 'solo',
    blurb: 'Cultivate a Tower on your home street, build it as a project, pick one of six styles and every floor, roof and decoration the original offered, and raise it to nine floors marked L to 8 on the elevator, each decorated on its own; every new floor goes up at a Workbench on a planked frame open to the stars. The Jethimadh Tower Base hides eleven secret spots.',
    multiplayer: 'Visitors to your home street see your Tower as you built it, go in and ride the elevator to every floor to look at your furniture, and you see each other when you are on the same floor.',
    evidence: ['public/js/home-tower.js', 'public/js/features/home-tower-feature.js'] },
  { id: 'craftybot', group: 'home', name: 'Craftybot', status: 'source',
    blurb: 'A crafting robot delivered in a box by your Magic Rock: queue jobs and it fetches the ingredients and tools, crafts every step, burns fuel and crystals, and hands you the results.',
    evidence: ['public/js/craftybot.js', 'public/js/features/craftybot-feature.js', 'public/assets/content/craftybot-specs.json'] },
  { id: 'chat', group: 'home', name: 'Other players and chat', status: 'source',
    blurb: 'Make a character with an email and a password, right in the game, and finish it from the link we email you; in multiplayer you share the street with other players: see them walk and emote, chat on the street, form a party with its own chat, keep buddies (who is online and where) and block players. Global Chat, Live Help and the Trade Channel are open to everyone the original let in, and players make, find and join groups with their own chat. Say hi with 5 and your daily hi sign flies to another player; a player with no sign catches it, matching signs share a bonus, and the clock shows the day’s Hi sign leaderboard. Follow another player and your Glitch walks after them wherever they go, teleports included. Send anyone an IM from their menu, the Buddies tab or their page on the site, even when they are offline (it waits until they are back); every conversation beyond Local, Global and Buddies is in the Chats tab.',
    multiplayer: 'See other players and chat on the street, form parties, keep buddies, send IMs, join groups and channels, trade hi signs, follow another player from street to street, and see a little “…” over a player who is starting to say something. Hug, high five, kiss, moon or splank another player from their menu, soak them with a Watering Can or play them a Musicblock, play Charades on the street (the first to say your word wins), and throw a house party big enough for Epic Blowout.',
    evidence: ['public/js/realtime-client.js', 'public/js/features/realtime-feature.js', 'public/js/features/party-feature.js', 'public/js/account-forms.js', 'public/js/features/buddies-feature.js', 'public/js/features/groups-feature.js', 'public/js/follow-mp.js', 'public/js/player-im.js', 'public/js/features/player-im-feature.js'] },

  { id: 'group-halls', group: 'home', name: 'Group halls', status: 'reimagined',
    blurb: 'Glitch was building group halls when it closed. Its hall lots, their Group Location Markers and the hall projects survive, and those are Glitch’s own: a group claims a lot and builds its hall together, phase by phase. The halls’ own streets were never archived, so most of what is past the front door is new: the group’s street with a shrine to its Giant, a shared bank, a Hall Room to decorate, the Community Machine Room, a garden and a mine added as projects, a Giant’s Request each game week, and a Library whose reading room shelves the members’ Books.',
    multiplayer: 'A hall belongs to a group of real players: its members build it, share its bank, shrine, garden and mine, and meet in its rooms, and an open house lets everyone else in for a while.',
    evidence: ['public/js/group-hall-lot.js', 'public/js/group-hall-street.js', 'public/js/group-hall-room.js', 'public/js/group-hall-upgrades.js', 'public/js/group-hall-shrine.js', 'public/js/hall-goals.js', 'public/js/group-hall-library.js'] },

  // —— Late game ——
  { id: 'rooks', group: 'late', name: 'Rook attacks', status: 'source',
    blurb: 'The herald, the attack, stuns with the Focusing Orb, primed shrines and the revival, by the original rules. In multiplayer, everyone on the street fights the same Rook together at the original’s full costs; played alone, the street’s critters, trees and shrine join your orb and the costs are lighter.',
    multiplayer: 'Everyone on the street fights the same Rook together.',
    evidence: ['public/js/rook-attack.js', 'public/js/rook-mp.js'] },
  { id: 'skills', group: 'late', name: 'Skills', status: 'source',
    blurb: `All ${fmtCount(CHECKLIST_COUNTS.skills)} skills to learn, with the real effects where their systems exist.`,
    multiplayer: 'From level 5 the skills you have learned are on your player page for everyone to see.',
    evidence: ['public/js/skill-tree.js', 'public/js/skills.js'] },
  { id: 'better-learning', group: 'late', name: 'Better Learning', status: 'reimagined',
    blurb: 'Better Learning I to V, skills from 2011 that the late game retired, are back with their 2011 learn times in proportion (1 minute up to about 10.6 hours at the late game’s study speed): each rank cuts the time of every skill you learn after it by 2, 5, 8, 12 and then 20%, the third needs an Emblem of Lem, and learning them opens their favor quests and the street project work that asks for them. In 2011 they also raised a 20-skill limit. That limit is not here, the late game’s Brain Capacity cards stay, so that half of them is reimagined.',
    evidence: ['public/js/better-learning.js', 'tests/g62-better-learning.test.js'] },
  { id: 'meditation', group: 'late', name: 'Meditation and teleportation', status: 'source',
    blurb: 'Focusing Orb meditation, levitation, teleport points and scripts.',
    multiplayer: 'Transcendental Radiation works between real players: radiate calm to everyone near you, the Transcendental cards widen and lengthen it, and meditating players show their orb to the street.',
    evidence: ['public/js/meditation.js', 'public/js/teleportation.js'] },
  { id: 'icons', group: 'late', name: 'Giant Icons', status: 'source',
    blurb: 'Make an Icon from eleven emblems and tend it for the Giants’ love.',
    evidence: ['public/js/giant-icons.js'] },
  { id: 'rube', group: 'late', name: 'The Rube', status: 'source',
    blurb: 'The mysterious trader who appears and offers a swap.',
    evidence: ['public/js/rube.js'] },
  { id: 'hell', group: 'late', name: 'Hell (Naraka)', status: 'source',
    blurb: 'Croak and work your way out by squishing grapes, or step into the Hell Bar behind Panka Surazu, where Hell’s Bartender swaps a Diabolical Drink Ticket for Wine of the Dead.',
    evidence: ['public/js/hell.js', 'public/js/hell-bar.js'] },
  { id: 'collectibles', group: 'late', name: 'Musicblocks, Cubimals and the Stoot doll', status: 'source',
    blurb: `All ${fmtCount(CHECKLIST_COUNTS.musicblocks)} recovered Musicblock tunes (five series of five, SB-1 and Goodnight Groddle) with their collector trophies, both Cubimal series and the memorial pull-string doll.`,
    multiplayer: 'Play a Musicblock for another player on your street, and Blocks That Rock counts it. Set a Cubimal down to battle another player\'s with Panache, Wile or Gumption: they trade insults until one runs out of Ego, and the winner gains experience and levels.',
    evidence: ['public/js/musicblocks.js', 'public/js/cubimals.js', 'public/js/stoot-doll.js', 'public/js/cubimal-battle.js'] },
  { id: 'small-items', group: 'late', name: 'Fortune Cookies, Plates of Beans and other small things', status: 'source',
    blurb: 'Put a written note in a Fortune Cookie and break it for a Fortune to read, type /beans in Local chat for a Plate of Beans to overthink (again and again, each time with one more "really"), turn a Great Hog Haul Ticket into the Hog Haul, chop Wood Trees with the Class Axe, and hit the Ball on Plexus. Their verbs, words, numbers and art come from the source. Only the three numbers behind the Ball’s hit survive, not what the game did with them, so the way it flies and bounces is reimagined. The Ball on Nandu Pitha is ours: the “Ball” listed there in the archived world data was a player, not an object.',
    multiplayer: 'The Balls on Plexus and Nandu Pitha are the street’s: everyone there sees the same ball and can kick it to each other.',
    evidence: ['public/js/small-items.js', 'public/js/features/small-items-feature.js', 'public/assets/sprites/small-items/ball.webp'] },
  { id: 'artifacts', group: 'late', name: 'Artifacts and petrified rocks', status: 'source',
    blurb: 'Crack a petrified rock with a pick, hoe, hatchet, shovel or grinder for artifact pieces, necklace beads, a gem and currants; a whole set rebuilds one of the ten artifacts or five necklaces, and all four artifact badges track them. Solo Feats award a Small rock and open again every game week; shared daily Feats online award Large, Medium and Small rocks by contributor rank, and spare pieces or whole artifacts can be donated to the Archaeological Museum.',
    multiplayer: 'Shared daily Feats award Large, Medium and Small Petrified Rocks by contributor rank, cracking a rock broadcasts the crack bubble to the street, and pieces, artifacts and necklaces can be traded with other players.',
    evidence: ['public/js/artifacts.js', 'public/js/features/artifacts-feature.js'] },
  { id: 'door-drink', group: 'late', name: 'Door Drink portals', status: 'solo',
    blurb: 'Pour a Door Drink and a Hyperspacetime Portal Door stands at your feet. The original chained everyone’s doors across Ur; here the chain is yours, so each new door leads back to the one you poured before it.',
    evidence: ['public/js/door-drink.js', 'public/js/features/door-drink-feature.js', 'public/assets/sprites/door-drink/portal_sheet.webp'] },
  { id: 'snaps', group: 'late', name: 'Snapshots', status: 'source',
    blurb: 'With the Snapshottery card, press Enter in Camera Mode to take a Snap and caption it; your Snaps live on the site.',
    multiplayer: 'A Camera from the Toy Vendor shows a random Snap by another player and takes you to where it was taken.',
    evidence: ['public/js/features/snaps-feature.js', 'public/js/snaps.js'] },
]);
