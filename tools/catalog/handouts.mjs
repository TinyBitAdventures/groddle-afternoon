/**
 * Handovers: the items a person, a creature or a scene in the remake hands you, where no store,
 * recipe, drop table, quest reward or other table says so (register G1021, report #505). The item
 * catalog (tools/catalog/build.mjs waysFor) reads the tables first; these lines name the rest.
 *
 * Each entry points at the code that hands the item out (`site`, a file under public/, and `mark`,
 * text that must stand in it), so a handover that moves or goes fails `build.mjs --check` instead
 * of leaving an old sentence on the page. Its words are ours, built from the game's own data where
 * there is any (names from GSJS, quest titles from quests.json for quests the game offers, chances
 * and commands from the modules). An item with no table and no handover fails the check too: the
 * catalog never falls back to naming the file that gave it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { COLLECTION_TROPHIES } from '../../public/js/collection-trophies.js?v=a67c4657';
import { FIRST_SKILLS, PRACTICE_TOOLS } from '../../public/js/newxp.js?v=9a7156c8';
import { TESTER_LAB_KEEPSAKES, TESTER_LAB_KEEPSAKE_META, testerLabTierInfo } from '../../public/js/tester-lab.js?v=2c033b96';

const PUB = join(import.meta.dirname, '..', '..', 'public');
const mod = (name) => import(join(PUB, 'js', name));

/** Badge names (assets/content/achievements.json, the GSJS achievement files' names). */
const BADGES = JSON.parse(readFileSync(join(PUB, 'assets', 'content', 'achievements.json'), 'utf8'));

/** About 1 in n, for a chance of 1/n. */
const oneIn = (chance) => `about 1 in ${Math.round(1 / chance)}`;

/** "a, b and c". */
const andWords = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/**
 * The regions (the street index's hub names) of the public streets that hide Señor Funpickle
 * (funpickle.js isFindStreet over the streets PUBLIC_HUBS covers, as funpickle-feature.js eligible).
 */
export function funpickleRegions(fp) {
  const idx = JSON.parse(readFileSync(join(PUB, 'assets', 'streets', 'index.json'), 'utf8'));
  const names = new Set();
  for (const [tsid, st] of Object.entries(idx.streets)) {
    if (st.hubId == null || !fp.PUBLIC_HUBS.includes(String(st.hubId)) || !fp.isFindStreet(tsid)) continue;
    if (st.hubName) names.add(st.hubName);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * The handovers, each as { items, site, mark, text(h) }. h.name(id) is an item's or creature's
 * GSJS name, h.quest(id) a quest's “title” (the check fails when the game does not offer it),
 * h.skill(id) a skill's name, h.m the loaded modules.
 */
const HANDOUTS = [
  // A new player's first tools (js/new-player.js: an online character starts with an empty pack). `start`
  // marks the ways the planner's "Tools you need" names before the cheapest vendor (planner.mjs).
  // The tour's first-skill practice streets (js/newxp.js PRACTICE_TOOLS, FIRST_SKILLS): the pick's tool waits there.
  ...FIRST_SKILLS.filter((s) => PRACTICE_TOOLS[s.id]).map((s) => ({
    items: [PRACTICE_TOOLS[s.id].classTsid],
    site: 'js/features/newxp-feature.js',
    mark: 'practiceToolToPlace(skill.id, save.trainingTaken',
    start: true,
    text: () => `On the new player tour on Gentle Island, one waits on the ${s.name} practice street when you pick ${s.name} as your first skill.`,
  })),
  // The skill practice quests (quests/ezcooking_1.js, soilappreciation_1.js: offered when the skill is learnt).
  {
    items: ['knife_and_board'],
    site: 'js/quest-rooms/ez-cookin.js',
    mark: "row: Object.freeze({ ...EZ_KNIFE_AND_BOARD, label: 'Knife & Board' })",
    start: true,
    text: (h) => `One waits on the practice street of the quest ${h.quest('ezcooking_1')}, which starts when you learn ${h.skill('ezcooking_1')}.`,
  },
  {
    items: ['hoe', 'shovel'],
    site: 'js/quest-rooms/soil-appreciation.js',
    mark: 'if (left > 0) addPickup(ctx, SOIL_TSID, left < tool.count',
    start: true,
    text: (h) => `One waits on the practice street of the quest ${h.quest('soilappreciation_1')}, which starts when you learn ${h.skill('soil_appreciation_1')}.`,
  },
  // Encyclopedia review (2026-12-10, content #17): things whose page said only "Found out in the world.".
  {
    items: ['butler_box'],
    site: 'js/butler.js',
    mark: 'BOX_MIN_LEVEL: 3',
    text: (h) => `Delivered to your home street once you have a home and reach level ${h.m.butler.BUTLER.BOX_MIN_LEVEL}. Open it to meet your Butler.`,
  },
  {
    items: ['bag_butler'],
    site: 'js/features/butler-feature.js',
    mark: 'createButler(st, { now: now() })',
    text: (h) => `Comes out of the ${h.name('butler_box')} delivered to your home street once you have a home and reach level ${h.m.butler.BUTLER.BOX_MIN_LEVEL}.`,
  },
  {
    items: ['firefly_whistle', 'whistle_stand_button'],
    site: 'js/quest-rooms/firefly-whistle.js',
    mark: "classId: 'firefly_whistle'",
    text: (h) => `In the Fireflex 3000 Lab, on the quest ${h.quest('firefly_whistle')}.`,
  },
  {
    items: ['club_house_picture'],
    site: 'js/quest-rooms/clubhouse.js',
    mark: "classId: 'club_house_picture'",
    text: (h) => `Hangs in the club house, on the quest ${h.quest('join_club')}.`,
  },
  {
    items: ['esquibeth_button'],
    site: 'js/quest-rooms/esquibeth.js',
    mark: "classId: 'esquibeth_button'",
    text: (h) => `Carved beside the glyph, on the quest ${h.quest('last_pilgrimage_of_esquibeth')}.`,
  },
  {
    items: ['letter_block'],
    site: 'js/quest-rooms/kids-room.js',
    mark: "classId: 'letter_block'",
    text: (h) => `In the kids' room, on the quests ${h.quest('letter_block_1')} and ${h.quest('letter_block_3')}.`,
  },
  {
    items: ['rook_egg'],
    site: 'js/rook-woods.js',
    mark: "export const ROOK_QUEST_ID = 'rook_egg_smash'",
    text: (h) => `In the Rook Woods, on the quest ${h.quest('rook_egg_smash')}.`,
  },
  {
    items: ['light_beam'],
    site: 'js/features/puzzles-feature.js',
    mark: "export const LIGHT_BEAM_CLASS = 'light_beam'",
    text: () => 'Six of them stand on Shim Shiri: beam up from one to travel.',
  },
  {
    items: ['toy_star_1'],
    site: 'js/symphonious-maximus.js',
    mark: "classTsid: 'toy_star_1'",
    text: () => 'On Symphonious Maximus, the hidden street behind the wooden door in Cebarkul.',
  },
  {
    items: ['crown_game_lock'],
    site: 'js/game-of-crowns.js',
    mark: 'crown_game_lock.js onPlayerCollision',
    text: () => 'In the Game of Crowns arena: touch one while you hold the crown to lock it for a few seconds.',
  },
  {
    items: ['golgi_apparatus'],
    site: 'js/resource-nodes.js',
    mark: "id: 'golgi_apparatus'",
    text: (h) => `Sometimes caught when ${h.a('dust_trap')} ${h.name('dust_trap')} in Baqala snaps on you.`,
  },
  {
    items: ['graveside_marker'],
    site: 'js/hell.js',
    mark: 'GRAVE_MARKER_DISAPPEAR_MS = 60 * 60 * 1000',
    text: () => 'Appears where someone croaks, and is gone within an hour.',
  },
  {
    items: ['bunch_of_grapes_hell'],
    site: 'js/hell.js',
    mark: 'bunch_of_grapes_hell: Object.freeze({',
    text: (h) => `Grows in Hell, where you go when you croak: squish ${h.m.hell.GRAPES_REQUIRED} to come back to life.`,
  },
  {
    items: ['tower_expander'],
    site: 'js/features/home-tower-feature.js',
    mark: 'classId: TOWER_EXPANDER',
    text: () => 'Stands on the floor being built in your Tower while its floor project runs.',
  },
  ...[['avatar_embiggenifier', 'potion_avatar_large'], ['avatar_smallifier', 'potion_avatar_small'], ['anti_gravitys_rainbow', 'potion_rainbow_juice']].map(([id, potion]) => ({
    items: [id],
    site: 'js/potions.js',
    mark: `spawns: '${id}'`,
    text: (h) => `Appears for a while where someone pours ${h.a(potion)} ${h.name(potion)}.`,
  })),
  {
    // Nothing gives these yet (js/old-house-storage.js keeps the old box; a first home's cabinet is a bigger one).
    items: ['bag_sdb'],
    site: 'js/old-house-storage.js',
    mark: "export const OLD_SDB_CLASS = 'bag_sdb'",
    text: (h) => `Nothing in the remake hands out this older box yet. The ${h.name('bag_furniture_sdb')} you can make is the newer kind.`,
  },
  {
    items: ['bag_cabinet_crap_2_3'],
    site: 'js/old-house-storage.js',
    mark: "SD: Object.freeze(['bag_trophycase_crap', 'bag_cabinet_crap_3_3'])",
    text: () => 'Nothing in the remake hands out this size yet: a first home comes with a bigger cabinet.',
  },
  {
    items: ['wine_of_the_dead'],
    site: 'js/features/hell-bar-feature.js',
    mark: 'grantWine(',
    text: (h) => `Trade ${h.a('drink_ticket')} ${h.name('drink_ticket')} to ${h.name('hell_bartender')} in the ${h.m.hellBar.HELL_BAR_LABEL}, ${h.m.hell.HELL_BAR.entranceStreetLabel}.`,
  },
  {
    items: ['drink_ticket'],
    site: 'js/features/hell-tickets-feature.js',
    mark: 'ticketGiven: true',
    text: (h) => `Handed to you once, when you take the quest ${h.quest('hell_quest')}.`,
  },
  {
    items: ['drink_ticket'],
    site: 'js/features/hell-tickets-feature.js',
    mark: "effect.classTsid === TICKET_CLASS) grantTicket(engine)",
    text: (h) => `After that, while you stay dead, a companion visits your grave ${oneIn(h.m.hellTickets.GRAVE_VISIT.chance)} times you croak and leaves one.`,
  },
  {
    items: ['juju_trowel'],
    site: 'js/quest-rooms/juju-camp.js',
    mark: "ctx.give('juju_trowel'",
    text: (h) => `The ${h.name('npc_juju_grandma')} hands you one in the Juju Hideout on the quest ${h.quest('help_juju_bandits')}.`,
  },
  {
    items: ['note_hint'],
    site: 'js/quest-rooms/juju-camp.js',
    mark: "w.give('note_hint'",
    text: (h) => `The ${h.name('npc_juju_grandma')} hands you the first on the quest ${h.quest('help_juju_bandits')}, and each dig at a clue that is not the last turns up the next.`,
  },
  {
    items: ['juju_paperweight'],
    site: 'js/quest-rooms/juju-camp.js',
    mark: "w.give('juju_paperweight'",
    text: (h) => `Dug up at the last clue on the quest ${h.quest('help_juju_bandits')}.`,
  },
  {
    items: ['conch'],
    site: 'js/quest-rooms/esquibeth.js',
    mark: "ctx.give('conch'",
    text: (h) => `Taken from the pedestal in the hollow on the quest ${h.quest('last_pilgrimage_of_esquibeth')}.`,
  },
  {
    // #1060: Señor Funpickle's street find (js/funpickle.js shouldPlaceFind, features/funpickle-feature.js):
    // the regions its streets lie in, never the streets, which are the same for everyone. #1643 (Osprey): found
    // is each player's own (state.found in your save), so it says once for you, not once for everyone.
    items: ['special_item_that_only_beta_testers_get'],
    site: 'js/funpickle.js',
    mark: 'return isFindStreet(tsid);',
    text: (h) => `A hidden street find: from level ${h.m.funpickle.FIND_MIN_LEVEL} it lies on the ground on about 1 in ${h.m.funpickle.FIND_ODDS} public streets, the same streets for everyone. Each player finds it once: after you pick it up, it never turns up for you again, though others can still find theirs. Those streets are in ${andWords(funpickleRegions(h.m.funpickle))}.`,
  },
  {
    items: ['crabato_juice'],
    site: 'js/crabs.js',
    mark: 'items: { [CRABATO_JUICE]: 1 }',
    text: () => 'Hug a crab you have flattered that day: it gives you one, once a day.',
  },
  {
    items: ['crabphones'],
    site: 'js/features/crabs-feature.js',
    mark: 'addItem(engine.inv, CRABPHONES, 1)',
    text: () => 'Play a musicblock for a crab when it asks: it gives you a pair.',
  },
  {
    items: ['faded_heart'],
    site: 'js/ghost-quest.js',
    mark: 'export function grantFadedHeart',
    text: (h) => `Given at the end of the quest ${h.quest(h.m.ghost.PHANTOM_QUEST_ID)}.`,
  },
  {
    items: ['fortune'],
    site: 'js/features/small-items-feature.js',
    mark: 'addItem(engine.inv, FORTUNE, 1)',
    text: (h) => `Break ${h.a('fortune_cookie')} ${h.name('fortune_cookie')}: the fortune is inside.`,
  },
  {
    items: ['plate_of_beans'],
    site: 'js/features/small-items-feature.js',
    mark: 'PLATE_OF_BEANS',
    text: (h) => `Type ${h.m.smallItems.BEANS_TEXT.command} in Local chat.`,
  },
  {
    items: ['greeter_twig'],
    site: 'js/features/newxp-feature.js',
    mark: "addItem(engine.inv, 'greeter_twig', 1)",
    text: (h) => `Given when you finish the new player tour, with the quest ${h.quest('leave_gentle_island')}.`,
  },
  {
    items: ['homestreet_ticket'],
    site: 'js/home-ticket.js',
    mark: 'HOME_TICKET_CLASS',
    text: () => 'The Magic Rock gives you one on the new player tour, or the first time you open the Home panel without one.',
  },
  {
    items: ['teleportation_script_imbued'],
    site: 'js/features/street-jobs-feature.js',
    mark: 'teleportationFeature.grantScript(',
    text: () => 'Everyone who helped finish a street project gets one to the new street.',
  },
  {
    items: ['teleportation_script'],
    site: 'js/teleportation.js',
    mark: "has(ctx.learned, 'teleportation_4')",
    text: (h) => `Written where you stand, on ${h.name('paper')} with a working ${h.name('quill')}, once you know ${h.skill('teleportation_4')} and ${h.skill('penmanship_1')}: it takes you back there.`,
  },
  {
    // #1082: a street object, not carried (portal.js tags no_trade, no pick up): the page says how one appears.
    items: ['portal'],
    site: 'js/features/door-drink-feature.js',
    mark: 'addPortal(group,',
    text: (h) => `It appears where someone pours ${h.a('potion_chris')} ${h.name('potion_chris')}, and it can't be picked up. All doors share one chain: the newest leads to the door poured before it, and every older door leads to the newest.`,
  },
  // A collection badge's trophy (achievements/collection_*.js onComplete; js/collection-trophies.js): it goes
  // to furniture storage when the badge is earned (js/home-trophies.js giveTrophy).
  ...Object.entries(COLLECTION_TROPHIES).map(([badge, { trophy }]) => ({
    items: [trophy],
    site: 'js/features/collection-trophies-feature.js',
    mark: 'giveTrophy(engine, plan.trophy, 1)',
    text: () => `Given when you earn the badge “${String(BADGES[badge]?.name || badge).trim()}”: it waits with your furniture.`,
  })),
  // #1366 (R5): The Testers' Lab keepsakes (Tiers 1 to 4: js/tester-lab.js TESTER_LAB_KEEPSAKE_META,
  // js/features/tester-lab-feature.js claimKeepsake), claimed online from the Tester Keepsakes Shelf.
  ...TESTER_LAB_KEEPSAKES.map((id) => {
    const meta = TESTER_LAB_KEEPSAKE_META[id];
    const tier = testerLabTierInfo(meta.tier);
    const tierLabel = tier
      ? `Tier ${tier.tier} (${tier.label}, ${meta.minPoints.toLocaleString('en-US')}+ report points)`
      : `Tier ${meta.tier} (${meta.minPoints.toLocaleString('en-US')}+ report points)`;
    return {
      items: [id],
      site: 'js/features/tester-lab-feature.js',
      mark: 'export function claimKeepsake(engine, id)',
      text: () => `Claimed online from the Tester Keepsakes Shelf in The Testers' Lab once you reach ${tierLabel}.`,
    };
  }),
];

/**
 * The handovers by item id ({ text, site }[]), and what failed: a site gone, a mark not in it, a
 * quest the game does not offer, an item missing from GSJS.
 * @param {{ nameOf: (id: string) => string, quests: object, offered: (id: string) => boolean, skillName: (id: string) => string }} o
 */
export async function loadHandouts({ nameOf, quests, offered, skillName }) {
  const m = {
    hell: await mod('hell.js'),
    hellBar: await mod('hell-bar.js'),
    hellTickets: await mod('hell-tickets.js'),
    ghost: await mod('ghost-quest.js'),
    smallItems: await mod('small-items.js'),
    funpickle: await mod('funpickle.js'),
    butler: await mod('butler.js'),
  };
  const problems = [];
  const files = new Map();
  const byItem = new Map();
  for (const entry of HANDOUTS) {
    const where = `${entry.site} (${entry.items.join(', ')})`;
    const h = {
      m,
      name: (id) => {
        const n = nameOf(id);
        if (!n) problems.push(`${where}: no GSJS name for ${id}`);
        return n || id;
      },
      skill: (id) => skillName(id),
      a: (id) => (/^[aeiou]/i.test(nameOf(id) || id) ? 'an' : 'a'),
      quest: (id) => {
        if (!quests[id] || !offered(id)) problems.push(`${where}: the quest ${id} is not one the game offers`);
        return `“${String(quests[id]?.title || id).trim()}”`;
      },
    };
    if (!files.has(entry.site)) {
      try {
        files.set(entry.site, readFileSync(join(PUB, entry.site), 'utf8'));
      } catch {
        files.set(entry.site, null);
      }
    }
    const src = files.get(entry.site);
    if (src == null) problems.push(`${where}: the file is gone`);
    else if (!src.includes(entry.mark)) problems.push(`${where}: "${entry.mark}" is no longer in it`);
    const text = entry.text(h);
    for (const id of entry.items) {
      if (!byItem.has(id)) byItem.set(id, []);
      byItem.get(id).push({ text, site: entry.site, ...(entry.start ? { start: true } : {}) });
    }
  }
  return { byItem, problems };
}

export const HANDOUT_ITEMS = Object.freeze([...new Set(HANDOUTS.flatMap((e) => e.items))]);
