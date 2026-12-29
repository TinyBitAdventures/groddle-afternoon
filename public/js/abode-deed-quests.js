/**
 * Extra Abode Deed Quests (I502, Austin Option A + Dec 20 Note):
 * Base ownership stays 1 Quarter lot + 1 apartment + 1 treehouse. Two hard-earned progression paths
 * unlock eligibility to purchase extra abode deeds (server-enforced in src/Quarter.php):
 *
 *  - Tier 1 (`real_estate_deed_1`, "A Second Key") + 25,000 currants + level 25+ -> +1 extra abode of ANY kind.
 *  - Tier 2 (`real_estate_deed_2`, "Master of Many Doors") + Tier 1 + 75,000 currants + level 35+ -> +2 additional
 *    abodes of ANY kind (up to +3 bonus slots = 6 total abodes).
 *
 * Rules & definitions only: no Pixi, no DOM. Merged into the quest catalog by js/content-catalogs.js,
 * keeping assets/content/quests.json Tiny Speck's own.
 */

export const REAL_ESTATE_DEED_1 = 'real_estate_deed_1';
export const REAL_ESTATE_DEED_2 = 'real_estate_deed_2';
export const ABODE_DEED_QUEST_IDS = Object.freeze([REAL_ESTATE_DEED_1, REAL_ESTATE_DEED_2]);

/** Mirrors src/Quarter.php UNLOCK_TIERS. */
export const ABODE_DEED_TIERS = Object.freeze([
  Object.freeze({
    tier: 1,
    id: 'abode_deed_1',
    slots: 1,
    price: 25000,
    quest: REAL_ESTATE_DEED_1,
    title: 'A Second Key',
    minLevel: 25,
    requiresTier: 0,
  }),
  Object.freeze({
    tier: 2,
    id: 'abode_deed_2',
    slots: 2,
    price: 75000,
    quest: REAL_ESTATE_DEED_2,
    title: 'Master of Many Doors',
    minLevel: 35,
    requiresTier: 1,
  }),
]);

export const ABODE_DEED_EVENTS = Object.freeze({
  level25: 'abode_deed_level_25',
  twoAbodes: 'abode_deed_two_abodes',
  streets50: 'abode_deed_streets_50',
  furnitureUpgraded: 'abode_deed_furniture_upgraded',
  level35: 'abode_deed_level_35',
  allThreeAbodes: 'abode_deed_all_three_abodes',
  towerMultiFloor: 'abode_deed_tower_multifloor',
  streets150: 'abode_deed_streets_150',
});

const flag = (id, name, classId, desc) => Object.freeze({ id, type: 'flag', name, num: 1, classId, desc });
const counter = (id, name, num, classId, desc) => Object.freeze({ id, type: 'counter', name, num, classId, desc });

export const REAL_ESTATE_DEED_1_DEF = Object.freeze({
  classTsid: REAL_ESTATE_DEED_1,
  title: 'A Second Key',
  desc: 'Prove you are ready to care for another abode across Ur: reach level 25, hold at least two existing abodes, explore 50 streets, and upgrade your home furnishings. Completing this quest unlocks eligibility to purchase the First Extra Abode Deed (+1 abode slot of any kind) for 25,000 currants.',
  offer: 'So, kid, one house, one apartment and one treehouse aren\'t enough for you?<split butt_txt="I need more room!" />Extra deeds aren\'t handed out lightly. Prove yourself across Ur first: reach level 25, hold at least two abodes already, walk 50 streets, and put real care into upgrading your furnishings.<split butt_txt="Then I get the deed?" />Then the Registry will let you buy the First Extra Abode Deed for 25,000 currants, good for one extra house, apartment, or treehouse of your choice.',
  acceptLabel: 'I\'m ready to earn it',
  completion: 'Well done, kid. The Registry has stamped your papers for A Second Key: you may now purchase the First Extra Abode Deed (+1 abode slot of any kind) for 25,000 currants. It\'s in Your places, under Abode slots (X, then Shift+H).',
  requirements: Object.freeze([
    counter('red1_lvl', ABODE_DEED_EVENTS.level25, 25, 'magic_rock', 'Reach level 25'),
    counter('red1_homes', ABODE_DEED_EVENTS.twoAbodes, 2, 'door_asset_house_medium_01', 'Own at least 2 abodes (house, apartment, or treehouse)'),
    counter('red1_streets', ABODE_DEED_EVENTS.streets50, 50, 'signpost', 'Visit 50 streets across Ur'),
    counter('red1_furn', ABODE_DEED_EVENTS.furnitureUpgraded, 5, 'furniture_chair', 'Craft or upgrade 5 pieces of home furniture'),
  ]),
  rewards: Object.freeze({ xp: 500, mood: 50, energy: 50 }),
  prereqQuests: Object.freeze([]),
  isJob: false,
  autoComplete: false,
  isRepeatable: false,
  isEmergency: false,
  isMultiplayer: false,
  hideQuestlog: false,
  familiarTurnin: false,
  silentComplete: false,
  showAlert: false,
  prerequisites: Object.freeze([]),
  endNpcs: Object.freeze([]),
  locations: Object.freeze([]),
  instanced: false,
  needsStart: false,
  hasCanOffer: false,
  offerTriggers: Object.freeze([]),
  solo: true,
  custom: true,
  ours: true,
  offerNote: 'ours (I502): hard-earned prerequisite quest for Tier 1 Extra Abode Deed (+1 abode slot, 25,000 currants)',
});

export const REAL_ESTATE_DEED_2_DEF = Object.freeze({
  classTsid: REAL_ESTATE_DEED_2,
  title: 'Master of Many Doors',
  desc: 'Only the most seasoned citizens of Ur may hold six abodes at once: reach level 35, hold all three base abode types (house, apartment, and treehouse), raise a multi-floor Tower on your home street, and explore 150 streets. Completing this quest (after unlocking A Second Key) unlocks eligibility to purchase the Master Abode Deed (+2 more abode slots of any kind) for 75,000 currants.',
  offer: 'Back for even more keys, kid? Now you\'re talking serious real estate.<split butt_txt="What does it take?" />Level 35, all three kinds of base abode (a house, an apartment, and a treehouse), a multi-floor Tower standing on your home street, and 150 streets under your boots.<split butt_txt="And the price?" />Seventy-five thousand currants at the Registry, once you\'ve already unlocked A Second Key. That buys you two more abode slots of any kind, six abodes in all.',
  acceptLabel: 'Challenge accepted',
  completion: 'Remarkable. Every street in Ur knows your footsteps, and your keys could fill a chandelier. You may now purchase the Master Abode Deed (+2 additional abode slots of any kind) for 75,000 currants. It\'s in Your places, under Abode slots (X, then Shift+H).',
  requirements: Object.freeze([
    counter('red2_lvl', ABODE_DEED_EVENTS.level35, 35, 'magic_rock', 'Reach level 35'),
    counter('red2_all3', ABODE_DEED_EVENTS.allThreeAbodes, 3, 'door_asset_house_large_01', 'Own all 3 base abode types (house, apartment, and treehouse)'),
    flag('red2_tower', ABODE_DEED_EVENTS.towerMultiFloor, 'furniture_tower_chassis', 'Own a built Tower with multiple floors'),
    counter('red2_streets', ABODE_DEED_EVENTS.streets150, 150, 'signpost', 'Visit 150 streets across Ur'),
  ]),
  rewards: Object.freeze({ xp: 1500, mood: 100, energy: 100 }),
  prereqQuests: Object.freeze([REAL_ESTATE_DEED_1]),
  isJob: false,
  autoComplete: false,
  isRepeatable: false,
  isEmergency: false,
  isMultiplayer: false,
  hideQuestlog: false,
  familiarTurnin: false,
  silentComplete: false,
  showAlert: false,
  prerequisites: Object.freeze([]),
  endNpcs: Object.freeze([]),
  locations: Object.freeze([]),
  instanced: false,
  needsStart: false,
  hasCanOffer: false,
  offerTriggers: Object.freeze([]),
  solo: true,
  custom: true,
  ours: true,
  offerNote: 'ours (I502): endgame prerequisite quest for Tier 2 Master Abode Deed (+2 abode slots, 75,000 currants)',
});

/**
 * #2040 (Austin Option A): pure offer eligibility for the extra abode deed quests.
 * Gate A Second Key at Level 25+ (holding at least 1 abode) and Master of Many Doors at Level 35+
 * (after completing A Second Key), and never re-offer once declined (persisted in qs.offers.declined).
 */
export function abodeDeedOfferFor(qs, { level = 0, heldCount = 0 } = {}) {
  const done = Array.isArray(qs?.completed) ? qs.completed : [];
  const active = qs?.active || {};
  const declined = qs?.offers?.declined || {};
  const lvl = Math.max(0, Number(level) || 0);
  const held = Math.max(0, Number(heldCount) || 0);
  if (
    lvl >= ABODE_DEED_TIERS[0].minLevel
    && held >= 1
    && !active[REAL_ESTATE_DEED_1]
    && !done.includes(REAL_ESTATE_DEED_1)
    && !declined[REAL_ESTATE_DEED_1]
  ) {
    return REAL_ESTATE_DEED_1_DEF;
  }
  if (
    lvl >= ABODE_DEED_TIERS[1].minLevel
    && done.includes(REAL_ESTATE_DEED_1)
    && !active[REAL_ESTATE_DEED_2]
    && !done.includes(REAL_ESTATE_DEED_2)
    && !declined[REAL_ESTATE_DEED_2]
  ) {
    return REAL_ESTATE_DEED_2_DEF;
  }
  return null;
}

/** Merge both extra abode deed quests into the quest catalog (js/content-catalogs.js). */
export function withAbodeDeedQuests(catalog) {
  if (!catalog || typeof catalog !== 'object') return catalog;
  const next = { ...catalog };
  if (!next[REAL_ESTATE_DEED_1]) next[REAL_ESTATE_DEED_1] = JSON.parse(JSON.stringify(REAL_ESTATE_DEED_1_DEF));
  if (!next[REAL_ESTATE_DEED_2]) next[REAL_ESTATE_DEED_2] = JSON.parse(JSON.stringify(REAL_ESTATE_DEED_2_DEF));
  return next;
}
