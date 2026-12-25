/**
 * Quests that need other players, offered and completed between real
 * players in multiplayer (register G329). Pure data and helpers: no DOM, no
 * socket. js/quest-offers.js reads MULTIPLAYER_QUESTS when its ctx says
 * multiplayer (features/quest-offers-feature.js questContext); the world side
 * is features/quests-mp-feature.js. Solo never reads any of this: there
 * these quests stay left out (quests.json solo:false) exactly as before.
 *
 * Each quest was judged against its GSJS quest file and the code that
 * offers it and counts it:
 *
 * Offered by its source trigger (quests.json offerTriggers, mined from GSJS):
 *  - distilling_make_and_distribute_hooch: Distilling I's quest
 *    (inc_data_skills.js:1049, 3973). make_hooch is still.js giveHooch 453
 *    (features/supply-feature.js counts a collect in multiplayer);
 *    bootleg_hooch is hooch.js onSell 144-147 (vendor_sold:hooch), onTrade
 *    149-152 (a settled trade, the server's trade_done) and onGive 135-137
 *    (a Give to a player, once G332 has one) and onAuctionSold 131-133 (a
 *    sale the site settled, G333 features/auctions-feature.js). onMail
 *    139-142 has no multiplayer path yet.
 *  - teleportation_make_and_hand_out_tp_scripts: Teleportation V's quest
 *    (inc_data_skills.js:3491, 3967). make_teleportation_script is the
 *    script written (js/teleportation.js making_recipe:teleportation_script);
 *    give_teleportation_script is teleportation_script.js onGive 277-286,
 *    once per player given one. Only the pack's Give counts (not a trade), so
 *    it waits for a Give to a player (needs: give).
 *  - kindly_randomness: the level 10 quest (inc_quests.js quests_level_map
 *    1025). give_player_level1 is takeable.js takeable_give 283-289: once per
 *    player of level 3 to 5 given anything. Needs a Give whose receiver's
 *    level the site or server vouches for (needs: give).
 *  - croppery_harvest_and_sell_at_auction (Tater 'n' Mater): Croppery II's
 *    quest (inc_data_skills.js:938, 3920). auctions_sold_potato and
 *    auctions_sold_tomato are inc_auctions.js:526, the seller's count of a
 *    sale; G333's Auction House counts it once per sale the site settled
 *    (features/auctions-feature.js), so it waits for the auctions (needs:
 *    auctions). The harvest counters are the garden's, as in solo.
 *  - herbalism_plant_seeds_in_someones_garden: Herbalism III's quest
 *    (inc_data_skills.js:1937, 3977). herb_seeds_planted_for_others is
 *    include/garden.js 394-396, counted by features/neighbours-mp-feature.js
 *    when a key-holder's planting in a friend's herb garden is taken by the
 *    site (HomeTending.php).
 *  - transcendentalradiation_radiate_to_five_people: Transcendental Radiation
 *    I's quest (inc_data_skills.js:3750, 3942). transcendence_5players is
 *    focusing_orb.js 1298-1300 (6+ players on the street when it ends),
 *    decided by the server (G330 radiance.go) and set by meditation-feature.
 *  - teleportation_teleport_with_followers (Three's a Cloud): Teleportation
 *    III's quest (inc_data_skills.js:3417, 3965). teleportation_self_withfollowers_3
 *    is inc_teleportation.js teleport_complete 1048-1057: 3 or more still
 *    following 3 s after the teleport. The server counts the followers
 *    (follow.go follow_teleported) and features/follow-mp-feature.js sets
 *    the flag; offered once following another player works (needs: follow).
 *  - bogspecialization_harvest_full_peat_bog_in_time_period (Peter out Peat):
 *    Bog Specialization I's quest (inc_data_skills.js:494, 3960). peat_bog_fully_harvested
 *    is the quest's testBog 87-92, decided by the server when its 9 seconds end
 *    (objects_peat.go) and set by features/peat-quest-mp-feature.js. Solo no longer
 *    offers it (G451, Austin 2026-11-07).
 *  - soilappreciation_help_digging (It Takes Two): Soil Appreciation II's
 *    quest (inc_data_skills.js:3158, 3891). helped_dig is dirt_pile.js
 *    onDigComplete 481-483: a dig that had helpers (others who started
 *    digging the same Dirt Pile while it ran, addDigger 153-166). The
 *    realtime server keeps the dig crews (objects.go obj_dig, digHelp) and
 *    features/help-mine-feature.js counts a dig its answer says was helped.
 *  - meditative_arts_with_friends (is_multiplayer): offered by its own
 *    conditions (the quest file's prerequisites has_skill meditativearts_1
 *    and its two prereq_quests; quests.json 'prerequisites' trigger), as the
 *    familiar offers any such quest. GSJS never sets meditate_10players, so
 *    the count is ours: a meditation during which 10 other players were
 *    meditating on the street at once (the server counts them, G330
 *    radiance.go meditate_together; meditation-feature's meditated_together
 *    carries the peak).
 *
 * Offered by a trigger of ours (nothing in GSJS offers them: no file names
 * them, and their counters are never incremented there; the neighbours
 * slice counts them, neighbours-mp.js NEIGHBOUR_COUNTERS). The familiar
 * offers each once the act it asks for first becomes possible:
 *  - good_neighbor ("visit their home streets, and tend 11 of their
 *    resources", end_npcs magic_rock: the Magic Rock is the familiar) and
 *    water_neighbor_garden ("Water 5 gardens that belong to any neighbor"):
 *    once you stand on a friend's home street holding their key (tending
 *    needs one in the remake: garden_new.js tend conditions).
 *  - neighbor_gifts ("pop on over to 5 different neighbors and leave a gift
 *    with their butler"): once you have stood on another player's home
 *    street, where their Butler takes a package.
 *
 * Offered by a trigger of ours once the player verbs work (nothing in
 * GSJS offers them; features/player-verbs-mp-feature.js counts them from the
 * server's verb_done):
 *  - play_musicblocks (Blocks That Rock): by its prerequisite (over level
 *    10), as quests.json infers; each block's <class>_played flag from a Play
 *    for, each player once in the quest (musicblock_*.js 239-242).
 *  - watering_time (Super Soaker): once you hold a Watering Can with another
 *    player on the street (fact soak_ready); players_soaked once per player
 *    soaked (watering_can.js 320-326).
 *
 * Logged by a race challenge (offer: 'challenge'): amazing_race, canyon_run,
 * crystal_climb, grab_em_good, lava_leap, space_race, star_sprint,
 * time_warp. These are the quest races (is_multiplayer, familiar_turnin,
 * repeatable, no rewards): accepting one was the challenge (quest.js
 * onAccept 74-76 -> onRestart 106-140 quests_multiplayer_invite). The final
 * game raced by ticket (inc_games.js), which the remake runs (races.go); the
 * ticket's challenge now also puts the course's quest in the challenger's
 * log, started. Nobody coming fails it (quests_multiplayer_invite_timeout
 * inc_quests.js 1099-1125 failQuest; a repeatable quest leaves the log,
 * failQuest 456-465); the winner gets multiplayer_quest_win (inc_race.js
 * 386); the owner who did not win fails it (inc_race.js 183-189);
 * race_leave is set on entering a street that is no race (location.js
 * 533-538), which completes a won race's quest. Only the challenger holds
 * the quest (inc_race.js quest_owner), as in the source.
 *
 * The Great Hog Haul (hogtie_piggy, G334 lane RACES3) is logged the same way:
 * quests/hogtie_piggy.js is a quest race too (is_multiplayer, familiar_turnin,
 * repeatable, no rewards; r273 multiplayer_quest_win, r274 race_leave), the
 * Hog Haul is one of the source's race quests (inc_quests.js
 * clean_race_quests 1394), and a Great Hog Haul Ticket's challenge
 * (race_ticket_hogtie_piggy.js, races.go course hogtie_piggy) now logs it for
 * the challenger. The haul's win is the server's (hoghaul.go race_end); the
 * counters the source keeps for it are hogtie_piggy:won and :lost
 * (inc_games.js games_end_hogtie_piggy 2136, 2149), counted by
 * hog-haul-mp-feature from that race_end. No badge or trophy reads them
 * (achievements/inc_data_counters.js has no hogtie_piggy group), and the quest
 * pays nothing, so data/economy.json has no row for it. Solo's own Hog Haul
 * (the bot race the quest log offers) stays solo.
 *
 * Left out (MULTIPLAYER_QUESTS_LEFT_OUT says what each would need).
 */

/**
 * The quest races' courses (js/races-mp.js MP_RACE_COURSES, and the Hog Haul's,
 * js/hog-haul-mp.js HOG_MP_COURSE): each course id is its quest's class.
 */
export const MP_RACE_QUESTS = Object.freeze([
  'amazing_race', 'canyon_run', 'crystal_climb', 'grab_em_good', 'lava_leap', 'space_race', 'star_sprint', 'time_warp',
  'hogtie_piggy',
]);

/** The source's counter and flag names these quests use. */
export const MP_QUEST_COUNTERS = Object.freeze({
  makeHooch: 'make_hooch',
  bootlegHooch: 'bootleg_hooch',
  giveScript: 'give_teleportation_script',
  giveLowLevel: 'give_player_level1',
  meditateTen: 'meditate_10players',
  meditatedTogether: 'meditated_together',
  raceWin: 'multiplayer_quest_win',
  raceLeave: 'race_leave',
});

/** Multiply Your Meditation (quests/meditative_arts_with_friends.js). */
export const MEDITATE_TOGETHER_QUEST = 'meditative_arts_with_friends';

/**
 * G1165: our hint under the quest's step, beside Tiny Speck's words ("Meditate with 10 players",
 * kept as they were). Players read 10 as everyone there; the count is the others meditating on your
 * street at the same time (the realtime server's radiance.go recount: everyone meditating there less
 * you; features/quests-mp-feature.js MEDITATE_TOGETHER 10), so 11 in all, the quest's eleven-ness.
 */
export const MEDITATE_TOGETHER_HINT = 'Hint: 10 others, 11 in all. You and 10 more Glitchen meditate on the same street at the same time, each with a Focusing Orb.';

/** How many others the quest wants ("Meditate with 10 players"). */
export const MEDITATE_TOGETHER = 10;

/**
 * I788 (Austin 2026-12-25): the count over your own head while you meditate with the quest unfinished. Ours: the
 * step has no other sign that the street is filling up. PURE: `others` is the server's count of the others
 * meditating here now, `peak` the most there were in this meditation (what the quest is given when it ends).
 */
export function meditateTogetherSign(others, peak = 0) {
  const here = Math.max(0, Math.floor(Number(others) || 0)) + 1;
  const need = MEDITATE_TOGETHER + 1;
  if (Math.max(here, peak + 1) >= need) return { title: `${here} meditating`, line: 'Enough for your quest!' };
  return { title: `${here} of ${need} meditating`, line: `${need - here} more for your quest` };
}

/** Facts the ours-triggers test (features/quests-mp-feature.js keeps them in its save slice). */
export const MP_FACTS = Object.freeze({
  /** Stood on a friend's home street holding their house key. */
  tendNeighbour: 'tend_neighbour',
  /** Stood on another player's home street. */
  visitNeighbour: 'visit_neighbour',
  /** Player verbs: held a Watering Can with another player on the street (Super Soaker's offer, ours). */
  soakReady: 'soak_ready',
});

const ours = (fact) => Object.freeze([Object.freeze({ type: 'mp', fact })]);

/**
 * The quests multiplayer offers or logs. offer: 'source' (the quest's own
 * quests.json offerTriggers), 'ours' (offerTriggers here), 'challenge' (a
 * race challenge logs it; never offered by the familiar). needs: what must
 * be live first (ctx.mpReady[name]).
 */
export const MULTIPLAYER_QUESTS = Object.freeze({
  distilling_make_and_distribute_hooch: Object.freeze({ offer: 'source', source: 'inc_data_skills.js:1049, 3973' }),
  teleportation_make_and_hand_out_tp_scripts: Object.freeze({ offer: 'source', needs: Object.freeze(['give']), source: 'inc_data_skills.js:3491, 3967' }),
  kindly_randomness: Object.freeze({ offer: 'source', needs: Object.freeze(['give']), source: 'inc_quests.js:1025' }),
  herbalism_plant_seeds_in_someones_garden: Object.freeze({ offer: 'source', source: 'inc_data_skills.js:1937, 3977' }),
  // G333: Croppery II's quest (inc_data_skills.js:938, 3920); auctions_sold_<class> is the seller's,
  // counted when the site settled the sale (inc_auctions.js:526; features/auctions-feature.js).
  croppery_harvest_and_sell_at_auction: Object.freeze({ offer: 'source', needs: Object.freeze(['auctions']), source: 'inc_data_skills.js:938, 3920' }),
  transcendentalradiation_radiate_to_five_people: Object.freeze({ offer: 'source', source: 'inc_data_skills.js:3750, 3942' }),
  // G334 follow: Teleportation III's quest; the flag is the server's count at teleport_complete (follow.go).
  teleportation_teleport_with_followers: Object.freeze({ offer: 'source', needs: Object.freeze(['follow']), source: 'inc_data_skills.js:3417, 3965' }),
  meditative_arts_with_friends: Object.freeze({ offer: 'source', source: 'quests/meditative_arts_with_friends.js prerequisites, prereq_quests' }),
  // G451: Bog Specialization I's quest; started by a full bog and judged at 9 s by the server (objects_peat.go, js/peat-quest.js).
  bogspecialization_harvest_full_peat_bog_in_time_period: Object.freeze({ offer: 'source', source: 'inc_data_skills.js:494, 3960' }),
  // G329 help digging: the server's Dirt Pile dig crews (objects.go digHelp); helped_dig from its answer.
  soilappreciation_help_digging: Object.freeze({ offer: 'source', source: 'inc_data_skills.js:3158, 3891' }),
  good_neighbor: Object.freeze({ offer: 'ours', offerTriggers: ours(MP_FACTS.tendNeighbour) }),
  water_neighbor_garden: Object.freeze({ offer: 'ours', offerTriggers: ours(MP_FACTS.tendNeighbour) }),
  neighbor_gifts: Object.freeze({ offer: 'ours', offerTriggers: ours(MP_FACTS.visitNeighbour) }),
  // Player verbs (features/player-verbs-mp-feature.js, the server's verbs.go): nothing in GSJS
  // offers these two. Blocks That Rock by its own prerequisite (over_level 10, quests.json's inferred
  // trigger) once Play for works between players; each block's flag is set by a Play for the server
  // confirmed, each player once (musicblock_*.js 239-242 canPlayFor). Super Soaker once you hold a
  // Watering Can with another player here; players_soaked once per player (watering_can.js 320-326).
  play_musicblocks: Object.freeze({ offer: 'ours', needs: Object.freeze(['verbs']), offerTriggers: Object.freeze([Object.freeze({ type: 'prerequisites' })]), source: 'quests/play_musicblocks.js prerequisites; musicblock_*.js 239-242' }),
  watering_time: Object.freeze({ offer: 'ours', needs: Object.freeze(['verbs']), offerTriggers: ours(MP_FACTS.soakReady), source: 'watering_can.js:320-326' }),
  ...Object.fromEntries(MP_RACE_QUESTS.map((id) => [id, Object.freeze({ offer: 'challenge', source: 'quest.js:74-76, 106-140' })])),
});

/** The quests G329 judged and left out, with what each needs (or why it stays out). */
export const MULTIPLAYER_QUESTS_LEFT_OUT = Object.freeze({
  zero_mood: 'Staff only: the familiar offers Tickle Me Emo at zero mood only to a god (players/inc_metabolics.js:215-217 is_god). Hugs between players are counted all the same (player verbs).',
  grub_giver: 'Nothing in GSJS offers or names it; unfinished: the offer stops mid-sentence (grub_giver.js:3) and its requirements are only cooking, with no give.',
  butler_zombies: 'Nothing in GSJS offers it (no quests_offer, giver or map names it). The counting was written: saying "zombie" to a butler sets butlers_zombied to the different butlers told today (butler_data.js 1350-1368, 2052-2065), reset each game day (player.js:1018-1021), but no giver ever handed the quest out.',
  tower_defense: 'Nothing offers it and it has no requirements (tower_defense.js:24); its only trace is a "Tower Defense" test street in inc_data_maps_dev.js:5084.',
  multiplayer_races: 'Development only: its course is in config_dev.js:169, not config_prod.js.',
});

/** The multiplayer row for a quest, or null. */
export function multiplayerQuest(classTsid) {
  return Object.hasOwn(MULTIPLAYER_QUESTS, String(classTsid || '')) ? MULTIPLAYER_QUESTS[classTsid] : null;
}

/**
 * The row when the familiar may offer this quest in this ctx: multiplayer,
 * not a challenge-logged race quest, and every need live. Otherwise null.
 */
export function offerableMultiplayerQuest(classTsid, ctx = {}) {
  if (ctx?.multiplayer !== true) return null;
  const row = multiplayerQuest(classTsid);
  if (!row || row.offer === 'challenge') return null;
  if ((row.needs || []).some((need) => ctx.mpReady?.[need] !== true)) return null;
  return row;
}

/** Quests completable online whose rewards the ledger credits once (tools/build-economy.mjs). */
export function creditedMultiplayerQuests() {
  return Object.keys(MULTIPLAYER_QUESTS).sort();
}

const positiveInt = (v) => {
  const n = Math.floor(Number(v));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/**
 * What one confirmed Give to a player counts (the GIVER's side):
 * `{ classTsid, count, to, toLevel }`. Returns [{ counter, amount, label? }];
 * a label means once per label (the quest's distinct receivers).
 *  - bootleg_hooch: hooch.js onGive 135-137, the count given.
 *  - give_teleportation_script: teleportation_script.js onGive 277-286, once per receiver
 *    (imbued scripts too: teleportation_script_imbued.js onGive 282-291).
 *  - give_player_level1: takeable.js 283-289, once per receiver of level 3 to 5.
 */
export function giveCounters({ classTsid, count = 1, to = 0, toLevel = null } = {}) {
  const cls = String(classTsid || '');
  const n = Math.max(1, positiveInt(count) || 1);
  const target = positiveInt(to);
  const out = [];
  if (!cls || !target) return out;
  if (cls === 'hooch') out.push({ counter: MP_QUEST_COUNTERS.bootlegHooch, amount: n });
  if (cls === 'teleportation_script' || cls === 'teleportation_script_imbued') {
    out.push({ counter: MP_QUEST_COUNTERS.giveScript, amount: 1, label: String(target) });
  }
  const level = Number(toLevel);
  if (Number.isFinite(level) && level >= 3 && level <= 5) {
    out.push({ counter: MP_QUEST_COUNTERS.giveLowLevel, amount: 1, label: String(target) });
  }
  return out;
}

/** Hooch traded away in a settled trade (hooch.js onTrade 149-152: the trader's count). */
export function tradeHoochCount(gave) {
  let n = 0;
  for (const row of Array.isArray(gave?.items) ? gave.items : []) {
    const c = String(row?.c ?? row?.class ?? row?.classTsid ?? '');
    if (c === 'hooch') n += positiveInt(row?.n ?? row?.count);
  }
  return n;
}

/** Is this street id a race instance (the server's RACE_<id>, js/races-mp.js)? */
export function isRaceStreet(tsid) {
  return /^RACE_/.test(String(tsid || ''));
}

/**
 * The save slice, cleaned: { facts: { name: at }, trades: [trade id counted for hooch],
 * scriptsGiven: [receiver id] } (teleportation_script.js onGive 285-289 kept that list for good).
 */
export function normalizeQuestsMpSlice(seed) {
  const s = seed && typeof seed === 'object' ? seed : {};
  const facts = {};
  for (const name of Object.values(MP_FACTS)) {
    const at = Math.floor(Number(s.facts?.[name]) || 0);
    if (at > 0) facts[name] = at;
  }
  const trades = (Array.isArray(s.trades) ? s.trades : [])
    .map((id) => String(id || ''))
    .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))
    .slice(-50);
  const scriptsGiven = [...new Set((Array.isArray(s.scriptsGiven) ? s.scriptsGiven : [])
    .map((id) => String(positiveInt(id) || ''))
    .filter(Boolean))]
    .slice(-200);
  return { facts, trades, scriptsGiven };
}
