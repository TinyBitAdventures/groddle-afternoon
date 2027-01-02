/**
 * The Testers' Lab (ours): a permanent gated dark-room hangout for testers with > 25 report points
 * or administrators, structured as a 5-Tier Tester Progression Ladder (>25, 100, 250, 500, 1000 pts).
 * Pure rules, copy, layout coordinates, and street JSON builder (no Pixi, no DOM).
 *
 * - tools/build-rebuilt-rooms.mjs writes public/assets/streets/GIFTESTERSLAB01.json and its index row
 *   (not listed on any public hub map).
 * - features/tester-lab-feature.js draws the lighting pools, animated decos, interactive stations,
 *   modals, and online websocket hooks.
 * - Online multiplayer maps GIFTESTERSLAB01 to LAB_TESTERS (shared among eligible testers).
 *
 * QA (solo): /play/?autostart=1&fresh=1&questoffer=off&qa=testerlab[&labtier=1..5]
 */

import { INTERROGATION_FLOOR_Y } from './interrogation-room.js?v=f621c3b9';
import { ARCADE_COTTAGES, MODEL_STREET } from './model-home.js?v=2721a098';
import { physicsMultipliers } from './location-events.js?v=51d98b1c';

export const TESTER_LAB_TSID = 'GIFTESTERSLAB01';
export const TESTER_LAB_SOURCE_TSID = 'LIFTESTERSLAB01';
export const TESTER_LAB_MP_STREET = 'LAB_TESTERS';
export const TESTER_LAB_LABEL = "The Testers' Lab";
export const TESTER_LAB_MIN_POINTS = 25;

/* ------------------------------------------------------------------ */
/* 5-Tier Tester Progression Ladder                                   */
/* ------------------------------------------------------------------ */

export const TESTER_TIERS = Object.freeze([
  Object.freeze({ tier: 1, min: 26, label: 'Field Tester', short: 'T1', badge: '26+ pts' }),
  Object.freeze({ tier: 2, min: 100, label: 'Lab Technician', short: 'T2', badge: '100+ pts' }),
  Object.freeze({ tier: 3, min: 250, label: 'Lead Investigator', short: 'T3', badge: '250+ pts' }),
  Object.freeze({ tier: 4, min: 500, label: 'Chief Debugger', short: 'T4', badge: '500+ pts' }),
  Object.freeze({ tier: 5, min: 1000, label: 'Architect of Ur', short: 'T5', badge: '1,000+ pts' }),
]);

/** Highest tier 1..5 for a point count (5 if isAdmin), or 0 below 26 pts. */
export function testerTierForPoints(points, isAdmin = false) {
  if (isAdmin === true) return 5;
  const pts = Math.max(0, Math.floor(Number(points) || 0));
  let best = 0;
  for (const row of TESTER_TIERS) {
    if (pts >= row.min) best = row.tier;
  }
  return best;
}

/** Tier metadata row for tier 1..5, or null. */
export function testerLabTierInfo(tier) {
  const t = Math.floor(Number(tier) || 0);
  return TESTER_TIERS.find((row) => row.tier === t) || null;
}

/** Next tier metadata + points needed + normalized progress 0..1, or null when already at Tier 5 (1,000+ pts). */
export function testerLabNextTier(points) {
  const pts = Math.max(0, Math.floor(Number(points) || 0));
  let prevMin = 0;
  for (const row of TESTER_TIERS) {
    if (pts < row.min) {
      const span = Math.max(1, row.min - prevMin);
      return {
        ...row,
        next: row,
        points: pts,
        needed: row.min - pts,
        progress: Math.max(0, Math.min(1, (pts - prevMin) / span)),
      };
    }
    prevMin = row.min;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Per-Tier Keepsakes (Tiers 1 - 4)                                   */
/* ------------------------------------------------------------------ */

export const TESTER_LAB_KEEPSAKES = Object.freeze([
  'artifact_roll_of_blueprints',
  'artifact_goggles',
  'gameserver',
  'depression_button',
]);

export const TESTER_LAB_KEEPSAKE_META = Object.freeze({
  artifact_roll_of_blueprints: Object.freeze({
    id: 'artifact_roll_of_blueprints',
    tier: 1,
    minPoints: 26,
    name: 'Roll of Blueprints for a Prototype Something',
    desc: 'Tier 1 untradeable keepsake. Crisp schematic lines for a contraption nobody has quite finished building. Yes, it looks like a rock: Tiny Speck originally shipped this lost artifact as a rock stand-in in 2012, and we kept the authentic original.',
    icon: 'assets/sprites/icons/artifact_roll_of_blueprints@3x.webp',
  }),
  artifact_goggles: Object.freeze({
    id: 'artifact_goggles',
    tier: 2,
    minPoints: 100,
    name: 'Oversized Brass-Rimmed Protective Goggles',
    desc: 'Tier 2 untradeable keepsake. Essential eye protection when rebooting gs4 or poking experimental physics. Yes, they look like a rock: Tiny Speck originally shipped these lost goggles as a rock stand-in in 2012, and we kept the authentic original.',
    icon: 'assets/sprites/icons/artifact_goggles@3x.webp',
  }),
  gameserver: Object.freeze({
    id: 'gameserver',
    tier: 3,
    minPoints: 250,
    name: 'Game Server',
    desc: 'Tier 3 pocket toy keepsake ("gs4"). Reboot it right from your pack anywhere in Ur for a ghostly server warning.',
    icon: 'assets/sprites/icons/gameserver@3x.webp',
  }),
  depression_button: Object.freeze({
    id: 'depression_button',
    tier: 4,
    minPoints: 500,
    name: 'Depression Button',
    desc: "Tier 4 pocket toy keepsake. Press it inside The Testers' Lab to trigger its low-gravity trick; outside the Lab it just hums with a harmless dev gag.",
    icon: 'assets/sprites/icons/depression_button@3x.webp',
  }),
});

/* ------------------------------------------------------------------ */
/* Weird Door Secret & Unusual Rooms (Tier 4: 500+ pts)               */
/* ------------------------------------------------------------------ */

export const TESTER_LAB_WEIRD_ROOMS = Object.freeze([
  Object.freeze({
    tsid: 'GNV1T7PCUM53T25',
    name: 'Institute of Ocular Testing',
    desc: 'The Vision Quest optical calibration chamber, open here for free exploration.',
  }),
  Object.freeze({
    tsid: 'GA9L33D5CNE3I0J',
    name: 'Hall of Rejected Concepts',
    desc: 'A secret curio room where Tiny Speck tucked away ideas too strange for the main streets of Ur.',
  }),
  Object.freeze({
    tsid: 'GA96OS42D6F3M9P',
    name: 'Piano Party',
    desc: 'A hidden musical party chamber tucked off the beaten path of Ur.',
  }),
  Object.freeze({
    tsid: 'GIFPV9EMLT72DP4',
    name: 'unnnn',
    desc: "Jethimadh Tower's hidden Stoot memorial shrine, tucked away in a quiet corner of Ur.",
  }),
]);

/* ------------------------------------------------------------------ */
/* #1501: Weird Door Old Groddle Vault (15 Hub 28 + Old Main Street)  */
/* ------------------------------------------------------------------ */

export const TESTER_LAB_OLD_GRODDLE_VAULT = Object.freeze([
  Object.freeze({
    tsid: 'GLI12K8HL87171B',
    name: 'Curlingwood',
    region: 'Old Groddle Forest',
    desc: 'Early Groddle woodland lane from the retired Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI14JA80B71JPF',
    name: 'Chad Gallows',
    region: 'Old Groddle Forest',
    desc: 'Retired Old Groddle Forest street with a Zille shrine and rocky ledges.',
  }),
  Object.freeze({
    tsid: 'GLI11SO07871QPM',
    name: 'Chadwick Mews',
    region: 'Old Groddle Forest',
    desc: 'Quiet residential lane preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI2V8CKHRD1JKQ',
    name: 'G010.J',
    region: 'Old Groddle Forest',
    desc: 'Early numbered prototype street preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI14321RA71QC7',
    name: 'Georgian Narrows',
    region: 'Old Groddle Forest',
    desc: 'Narrow wooded passage preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI1018LOKA18M6',
    name: 'Groddle Forest Junction',
    region: 'Old Groddle Forest',
    desc: 'The original retired Groddle Forest Junction crossroads.',
  }),
  Object.freeze({
    tsid: 'GLI11VQR8871IPQ',
    name: 'Hayden Seek Alley',
    region: 'Old Groddle Forest',
    desc: 'Winding woodland alley preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI12LNGM871KU0',
    name: 'Herring Bone Hatch',
    region: 'Old Groddle Forest',
    desc: 'Retired Old Groddle Forest street lined with old house lots.',
  }),
  Object.freeze({
    tsid: 'GLI11B92BD71UJA',
    name: 'Lapulapu Caverns',
    region: 'Old Groddle Forest',
    desc: 'Cavernous rocky hollow preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI14LBT3B71VLS',
    name: 'Maharlika Heights',
    region: 'Old Groddle Forest',
    desc: 'High hillside overlook preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI145VJTA71TU6',
    name: 'Maharlika Meadows',
    region: 'Old Groddle Forest',
    desc: 'Open terraced meadow preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI104NPBDC1DC2',
    name: 'Market St',
    region: 'Old Groddle Forest',
    desc: 'Early market street preserved from Old Groddle Forest. The picture of its big market building was lost, so its upstairs floors hang in the air.',
  }),
  Object.freeze({
    tsid: 'GLI144CHSA71ALA',
    name: 'Meandering Meadow',
    region: 'Old Groddle Forest',
    desc: 'Gentle grassy stretch preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI14KAI2B71CB8',
    name: 'Pants Place',
    region: 'Old Groddle Forest',
    desc: 'Playfully named lane preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GLI11TJJ7871GF3',
    name: 'Whipping Cross Crossing',
    region: 'Old Groddle Forest',
    desc: 'Broad woodland crossing preserved from Old Groddle Forest.',
  }),
  Object.freeze({
    tsid: 'GM4103L52ID23',
    name: 'Old Main Street',
    region: 'Ix (Retired)',
    desc: 'Early 2009 Ix street retired before the final world map.',
  }),
]);

export const TESTER_LAB_ALL_WEIRD_ROOMS = Object.freeze([
  ...TESTER_LAB_WEIRD_ROOMS,
  ...TESTER_LAB_OLD_GRODDLE_VAULT,
]);

const OLD_GRODDLE_VAULT_TSIDS = Object.freeze(new Set(TESTER_LAB_OLD_GRODDLE_VAULT.map((r) => r.tsid)));

function canonicalStreetTsid(tsid) {
  const s = String(tsid || '');
  return /^L[A-Z0-9]{8,20}$/.test(s) ? `G${s.slice(1)}` : s;
}

export function isOldGroddleVaultTsid(tsid) {
  return OLD_GRODDLE_VAULT_TSIDS.has(canonicalStreetTsid(tsid));
}

/** #1479: Barrier/wall IDs bypassed only during Weird Door exploration (never during quests). */
export const WEIRD_ROOM_IGNORED_WALLS = Object.freeze({
  // Institute of Ocular Testing: one-way wall (pc_perm: 1 at x=715) traps free explorers on the right landing.
  // Vision Quest keeps this wall intact because Weird Door mode is inactive outside Lab visits.
  GNV1T7PCUM53T25: Object.freeze(new Set(['wall_1323994553586'])),
});

export function weirdRoomByTsid(tsid) {
  const s = canonicalStreetTsid(tsid);
  return TESTER_LAB_ALL_WEIRD_ROOMS.find((r) => r.tsid === s) || null;
}

export function isWeirdRoomTsid(tsid) {
  return Boolean(weirdRoomByTsid(tsid));
}

/** Extensible catalog of unreleased/experimental features testers can launch from the Prototype Teleporter. */
export const TESTER_LAB_PROTOTYPES = Object.freeze([
  Object.freeze({
    id: 'housing-showroom',
    name: 'Housing Style Showroom',
    desc: 'Try out every House, Street, Yard, Cross-Section Frame, Tower Apartment, Firebog Bog Apartment, and Treehouse style with stocked furniture in a full sandbox. Nothing saves to your character or bags.',
    href: '/play/?showroom=bog&as=online',
    action: 'housing-showroom',
    extraLinks: Object.freeze([
      Object.freeze({ label: 'Open Showroom (Bog Apt)', place: 'bog', href: '/play/?showroom=bog&as=online' }),
      Object.freeze({ label: 'House', place: 'house', href: '/play/?showroom=house&as=online' }),
      Object.freeze({ label: 'House Street', place: 'street', href: '/play/?showroom=street&as=online' }),
      Object.freeze({ label: 'Tower Apt', place: 'apartment', href: '/play/?showroom=apartment&as=online' }),
      Object.freeze({ label: 'Treehouse', place: 'treehouse', href: '/play/?showroom=treehouse&as=online' }),
    ]),
    tag: 'Sandbox',
  }),
  Object.freeze({
    id: 'arcade-cottages',
    name: 'Arcade Cottages',
    desc: 'Two old meadow cottages with an arcade theme, kept here in the Lab. Walk in, have a seat, and take the door at the far end back to the Lab.',
    href: '/play/online/',
    action: 'lab-homes',
    rooms: Object.freeze(ARCADE_COTTAGES.map((h) => Object.freeze({ tsid: h.tsid, label: h.label }))),
    tag: 'Lab only',
  }),
  // Everybody's street of model houses, and a free ride to it (Austin 2026-12-31). Nothing on it is for sale.
  Object.freeze({
    id: 'snowfall-quarter',
    name: 'Snowfall Quarter',
    desc: 'A free ride to the four winter model houses in Nottis: an igloo, a snow castle, a log cabin and a gingerbread house. Go in at any door and look around. Homes like them are for sale on the next block. The ride leaves the Lab, and the signpost on the street leads on into Ur.',
    href: '/play/online/',
    action: 'ride',
    to: Object.freeze({ tsid: MODEL_STREET.tsid, label: 'Take me there', ...MODEL_STREET.arrive }),
    tag: 'Free ride',
  }),
  Object.freeze({
    id: 'host-event',
    name: 'Host an Event',
    desc: 'Build a live custom event room with your online character (Party Hall, Staff Room, or classic Glitch venue), decorate it in Prep mode, invite fellow testers, and start automatically once enough guests join.',
    href: '/play/online/',
    action: 'host-event',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'currants-ledger',
    name: 'Currants Ledger',
    desc: 'See where your currants went and came from over the last 14 days: vendors, auctions, trades, quests, quoins and more. Only you can see it.',
    href: '/play/online/',
    action: 'currants-ledger',
    flag: true,
    icon: 'pile_of_currants',
    how: 'Press your currants on the top bar, then Where your currants went.',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'encumbered',
    name: 'Encumbered',
    desc: 'Being overloaded has consequences. While your magic rock holds what did not fit in your pack, you walk and jump at half speed. Drop what it holds straight from the rock, or make room in your pack.',
    href: '/play/online/',
    action: 'encumbered',
    flag: true,
    icon: 'magic_rock',
    how: 'Click the magic rock beside your pack to drop what it holds.',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'places-signpost',
    name: 'Sign for Your Places',
    desc: 'A little picture for each of your homes outside every place you own: on a small wooden sign by a house, on a board under your name at a treehouse, and in a row over the door at an apartment. Click it to see them all on a map, and press one to go there. You see one on your friends\' home streets too, without the places they keep hidden.',
    href: '/play/online/',
    action: 'places-signpost',
    flag: true,
    icon: 'home_sign',
    how: 'Go to any of your places and look by the front door. Click the pictures to open the map.',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'home-swap',
    name: 'Swap Homes',
    desc: 'Trade one of your homes for another player\'s. You both see what you give, what you get and what the movers ask before anyone says yes. Homes with the same rooms can leave everything in place; any other pair is packed in boxes. The other player needs this on too.',
    href: '/play/online/',
    action: 'home-swap',
    flag: true,
    icon: 'home_sign',
    how: 'Click another tester\'s front door and choose Offer to swap homes. Offers wait in your Home window.',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'made-for-you',
    name: 'Made for You',
    desc: 'Describe one piece of clothing and have it made only for you. Look at each version on your own Glitch, ask for changes, and keep the one you like. One slot for each tester.',
    href: '/play/online/',
    action: 'made-for-you',
    flag: true,
    icon: 'loomer',
    how: 'Press L for your Look, then Made for you.',
    tag: 'Lab Beta',
  }),
  Object.freeze({
    id: 'climb-lab',
    name: 'Mountain Climbing Playground',
    desc: 'Try out the experimental rock wall climbing physics as your online character (your save stays untouched, and R files bug reports from your account).',
    href: '/play/?climblab=novice&as=online',
    extraLinks: Object.freeze([
      Object.freeze({ label: 'Novice', href: '/play/?climblab=novice&as=online' }),
      Object.freeze({ label: 'Intermediate', href: '/play/?climblab=intermediate&as=online' }),
      Object.freeze({ label: 'Expert', href: '/play/?climblab=expert&as=online' }),
    ]),
    tag: 'In development',
  }),
  Object.freeze({
    id: 'map-maker',
    name: 'Community Map Maker',
    desc: 'Build custom streets and play maps shared by fellow testers.',
    href: '/maps/make/',
    tag: 'Testers',
  }),
]);

/**
 * The prototypes a tester turns on and off for the whole game (Austin 2026-12-24): the Lab's Features window lists
 * them with switches, and a visit asks once about each one that is new to this player.
 */
export const TESTER_LAB_FLAGS = Object.freeze(TESTER_LAB_PROTOTYPES.filter((p) => p.flag));

/** PURE: the features to ask about: not shown to this player before, and not on already. */
export function newLabFlags(seen, isOn) {
  return TESTER_LAB_FLAGS.filter((f) => !(seen || []).includes(f.id) && !isOn(f.id));
}

/** Witty Glitch-flavoured dev gags when pressing the red DO NOT PRESS button (plain prose, no em/en dashes). */
export const TESTER_LAB_BUTTON_GAGS = Object.freeze([
  'You pressed it. Somewhere in Groddle, a piggy just forgot how gravity works for half a second.',
  'WARNING: Imaginary butter churn overflow on gs4. Please do not press again. (You are going to press it again.)',
  'A Bureaucratic Hall memo prints itself out: "Form 404-B: Unauthorized Button Pressing."',
  'The Flash Crasher Demon in the corner perks up, checks its watch, and goes back to brooding.',
  'Patch notes updated: "Fixed a bug where testers could resist pressing a big red button."',
  'For 0.3 seconds, every Rook in Ur turned into a slightly confused Batterfly.',
  'Telemetry logged: 100% of QA testers will press a button labeled DO NOT PRESS within 12 seconds.',
  'You hear a distant MaintenanceBot sighing and fetching another roll of duct tape.',
  'A stack of TEST Blocko bricks somewhere in the warehouse just gained sentience and went back to sleep.',
  'Congratulatory siren disabled due to noise complaints from the Bureaucrats upstairs.',
  'Alert: Giant favor recalculated to NaN, then hastily rounded back to normal.',
  'The server rack hums a tiny lullaby in C# minor. Nothing exploded. Probably.',
]);

export const TESTER_LAB_REBOOT_LINE = "You hear a ghostly 'gs4:443 is going down in 10 sec' and the server blinks back online!";

/**
 * Required tier (1 or 2) for each of the 21 hidden Glitch catalog furniture upgrades.
 * Tier 1 (10 styles): 6 TEST Blocko blocks, 2 Test Sofas, Pyramid, Floor Hurdle.
 * Tier 2 (11 styles): 6 rare hidden styles + 5 Ro0k Nest pieces.
 */
export const TESTER_LAB_HIDDEN_TIER = Object.freeze({
  // Tier 1 (10 styles)
  'furniture_tabledeco:373': 1,
  'furniture_tabledeco:374': 1,
  'furniture_tabledeco:375': 1,
  'furniture_tabledeco:376': 1,
  'furniture_tabledeco:377': 1,
  'furniture_tabledeco:378': 1,
  'furniture_sofa:406': 1,
  'furniture_sofa:577': 1,
  'furniture_roomdeco:312': 1,
  'furniture_roomdeco:402': 1,
  // Tier 2 (11 styles)
  'furniture_ceilingdeco:189': 2,
  'furniture_chair:5': 2,
  'furniture_roomdeco:205': 2,
  'furniture_rug:412': 2,
  'furniture_tabledeco:204': 2,
  'furniture_walldeco:636': 2,
  'furniture_bed:106': 2,
  'furniture_chair:110': 2,
  'furniture_coffeetable:107': 2,
  'furniture_sidetable:115': 2,
  'furniture_walllamp:125': 2,
});

/** Required tier (1 or 2) for a hidden catalog furniture upgrade, or 0 if not in the 21 hidden set. */
export function hiddenCatalogUpgradeTier(classTsid, id) {
  return TESTER_LAB_HIDDEN_TIER[`${classTsid}:${String(id)}`] || 0;
}

/** Grouping of the 21 hidden Glitch furniture styles (Tier 1 & Tier 2) for the Blueprint Workbench dialog. */
export const TESTER_LAB_HIDDEN_GROUPS = Object.freeze([
  Object.freeze({
    id: 'blocko',
    tier: 1,
    title: 'TEST Blocko Blocks',
    subtitle: '6 developer test blocks for tabletop building.',
    items: Object.freeze([
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '373' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '374' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '375' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '376' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '377' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '378' }),
    ]),
  }),
  Object.freeze({
    id: 'sofas',
    tier: 1,
    title: 'Test Sofas & Obstacles',
    subtitle: '2 unreleased test sofas plus Pyramid and Floor Hurdle.',
    items: Object.freeze([
      Object.freeze({ classTsid: 'furniture_sofa', id: '406' }),
      Object.freeze({ classTsid: 'furniture_sofa', id: '577' }),
      Object.freeze({ classTsid: 'furniture_roomdeco', id: '312' }),
      Object.freeze({ classTsid: 'furniture_roomdeco', id: '402' }),
    ]),
  }),
  Object.freeze({
    id: 'rare',
    tier: 2,
    title: 'Rare Hidden Styles',
    subtitle: '6 hidden catalog styles kept out of regular home shops.',
    items: Object.freeze([
      Object.freeze({ classTsid: 'furniture_ceilingdeco', id: '189' }),
      Object.freeze({ classTsid: 'furniture_chair', id: '5' }),
      Object.freeze({ classTsid: 'furniture_roomdeco', id: '205' }),
      Object.freeze({ classTsid: 'furniture_rug', id: '412' }),
      Object.freeze({ classTsid: 'furniture_tabledeco', id: '204' }),
      Object.freeze({ classTsid: 'furniture_walldeco', id: '636' }),
    ]),
  }),
  Object.freeze({
    id: 'rook',
    tier: 2,
    title: 'Ro0k Nest Styles',
    subtitle: '5 shadowy Ro0k Nest pieces recovered from the catalog.',
    items: Object.freeze([
      Object.freeze({ classTsid: 'furniture_bed', id: '106' }),
      Object.freeze({ classTsid: 'furniture_chair', id: '110' }),
      Object.freeze({ classTsid: 'furniture_coffeetable', id: '107' }),
      Object.freeze({ classTsid: 'furniture_sidetable', id: '115' }),
      Object.freeze({ classTsid: 'furniture_walllamp', id: '125' }),
    ]),
  }),
]);

export const TESTER_LAB_CEILING_STYLE = Object.freeze({
  key: 'test_greenhouse_ceiling',
  tier: 1,
  name: 'Test Greenhouse Ceiling',
  swatch: 'assets/homes/wallpaper/test_greenhouse_ceiling_swatch@2x.webp',
});

export const TESTER_LAB_FRAME_STYLES = Object.freeze([
  Object.freeze({
    id: 'groddle',
    tier: 0,
    name: 'Groddle Frame (Default)',
    desc: 'Standard wooden cross-section beams.',
    preview: 'assets/homes/wallpaper/crosssection_horizontal_1500px_groddle1@2x.webp',
  }),
  Object.freeze({
    id: 'andra',
    tier: 3,
    name: 'Andra Cavern Frame',
    desc: 'Unreleased rocky cavern interior cross-section frame from Glitch.',
    preview: 'assets/homes/frames/andra/crosssection_top_horizontal_150px_andra1@2x.webp',
  }),
  Object.freeze({
    id: 'firebog',
    tier: 3,
    name: 'Firebog Boghouse Frame',
    desc: 'Unreleased organic boghouse interior cross-section frame from Glitch.',
    preview: 'assets/homes/frames/firebog/crosssection_top_horizontal_500px_firebog1@2x.webp',
  }),
]);

export const TESTER_LAB_TEXT = Object.freeze({
  arrived: "Welcome to The Testers' Lab. Thanks for helping keep Ur stitched together.",
  coats: 'Lab Coats',
  coatsSub: 'Any tester may wear one',
  coatsVerb: 'Try on',
  door: 'Exit Door',
  doorSub: 'Back to Ur',
  leave: 'Leave lab',
  leaveTip: 'Return to where you came from',
  features: 'Features',
  featuresTip: 'Turn Lab features on or off',
  featuresTitle: 'Lab features',
  featuresLead: 'Features still being tested. Turn on the ones you want: they work everywhere in the game, not just in the Lab.',
  featuresNewTitle: 'New features to try',
  featuresNewLead: 'New in the Lab for testers. Turn on any you want to try: they work everywhere in the game, not just in the Lab.',
  featuresFoot: 'Change these any time with Features at the top of the Lab.',
  featuresAll: 'See all Lab features',
  // #2060 (Osprey; Austin 2026-12-29: opt-in, off by default, so helpful players who don't test are never pushed).
  newsTitle: 'Pop up when there is something new to test',
  newsDesc: 'On: when there is something new in the Lab, this window opens the next time you start the game, wherever you are. Off: nothing pops up, and new things wait here under Features, marked New.',
  newsOnToast: 'New things to test will pop up when you start the game.',
  newsOffToast: 'New things to test will wait in the Lab, under Features.',
  featuresDone: 'Done',
  guide: 'Lab Guide',
  guideTip: "Quick guide to how The Testers' Lab works",
  returnToLab: 'Return to Lab',
  returnToLabTip: "Step back into The Testers' Lab",
  teleporter: 'Prototype Teleporter',
  teleporterSub: 'Experiments & Tier 4 Weird Door',
  workbench: 'Blueprint Workbench',
  workbenchSub: '5-Tier decoration & house unlocks',
  workbenchHint: 'Place the matching furniture type in your home, then open Change Style in Decoration Mode to try these Lab designs.',
  laptop: 'Coding Laptop',
  laptopSub: 'Try /code & Lab physics toys',
  button: 'DO NOT PRESS',
  buttonSub: 'Seriously, do not press this button',
  serverRack: 'gs4 Game Server Rack',
  serverRackSub: 'Reboot gs4:443',
  keepsakesShelf: 'Tester Keepsakes Shelf',
  keepsakesSub: 'Claim per-tier keepsakes (T1-T4)',
  clearanceBoard: 'Hall of Testers & Clearance Board',
  clearanceSub: 'Your tier, Honor Roll & Tier 5 perks',
  unlockedToast: (tier) => `Unlocked Tier ${tier} (${testerLabTierInfo(tier)?.label || `T${tier}`}) decoration styles for your home!`,
  keepsakeClaimed: (name) => `You claimed ${name}!`,
  keepsakeAlready: 'You already claimed this keepsake.',
  keepsakeLocked: (tier, pts) => `Unlocks at Tier ${tier} (${pts}+ pts).`,
  weirdDoorLocked: 'The Weird Door unlocks at Tier 4 (Chief Debugger, 500+ pts).',
  offline: 'Not connected. Try again in a moment.',
  noMapRoutes: 'The Lab has no map routes. Take the Exit Door or use Leave lab.',
  accessDenied: "The Testers' Lab is open to testers with over 25 report points.",
  lowGravityStarted: 'Toxic Moon low gravity active for 15 seconds!',
  lowGravityEnded: 'Gravity is back to normal in the Lab.',
});

/** Plain-language quick guide shown from the Lab Guide button in the Lab top banner (I516). */
export const TESTER_LAB_GUIDE = Object.freeze({
  title: "How The Testers' Lab Works",
  lead: "Welcome to The Testers' Lab. Here is a quick guide to unlocking Lab rewards, trying prototypes, and exploring safely.",
  sections: Object.freeze([
    Object.freeze({
      id: 'clearance-tiers',
      heading: 'Clearance Tiers',
      body: 'Earning points on the Tester Leaderboard unlocks Clearance Tiers (over 25 points to enter for Tier 1, plus Tier 2 at 100 pts, Tier 3 at 250 pts, Tier 4 at 500 pts, and Tier 5 at 1,000 pts) with exclusive Lab furniture, styles, and keepsakes.',
    }),
    Object.freeze({
      id: 'blueprints-styles',
      heading: 'Blueprints & Styles',
      body: 'Unlocked Lab wallpapers, ceilings, house frames, and furniture styles appear automatically inside Home Decorate (Walls, Floors, Ceilings, Frames) and Change Style on matching pieces. You do not need to craft blueprints separately.',
    }),
    Object.freeze({
      id: 'prototype-teleporter',
      heading: 'Prototype Teleporter',
      body: 'Use the Prototype Teleporter to try upcoming experiments (Climb Lab, Host an Event, Housing Style Showroom) and report bugs directly from your online character.',
    }),
    Object.freeze({
      id: 'lab-features',
      heading: 'Lab Features',
      body: 'Press Features at the top of the Lab to turn features still being tested (Key Ring, Currants Ledger, Made for You) on or off. They work everywhere in the game. One more switch there pops up new features when you start the game. It starts off.',
    }),
    Object.freeze({
      id: 'keepsakes-buttons',
      heading: "Testers' Keepsakes & Buttons",
      body: 'Lab keepsakes and experiments (like the DO NOT PRESS button) are safe to try and will not break your save. The lab coats by the door are for any tester to wear, all over Ur.',
    }),
  ]),
});

/* ------------------------------------------------------------------ */
/* Gate & Tier helpers (pure)                                         */
/* ------------------------------------------------------------------ */

/** True solo when the URL carries ?qa=testerlab (or opts.search). Never true online. */
export function testerLabPreview(engine, opts = {}) {
  if (engine?.mode === 'multiplayer') return false;
  if (String(engine?.param?.('qa') || '') === 'testerlab') return true;
  const search = opts.search ?? globalThis.location?.search ?? '';
  if (!search) return false;
  try {
    return new URLSearchParams(search).get('qa') === 'testerlab';
  } catch {
    return false;
  }
}

/** Solo QA ?labtier=1..5 override (defaults to 5 when ?qa=testerlab is active). */
export function testerLabPreviewTier(engine, opts = {}) {
  if (!testerLabPreview(engine, opts)) return 0;
  let raw = engine?.param?.('labtier');
  if (raw == null || raw === '') {
    const search = opts.search ?? globalThis.location?.search ?? '';
    if (search) {
      try {
        raw = new URLSearchParams(search).get('labtier');
      } catch {
        raw = null;
      }
    }
  }
  const n = Math.floor(Number(raw));
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 5;
}

/**
 * The points the Lab goes by online: the site's testerLabPoints (report points, a linked main's, and what
 * their maps add, I557), or testerPoints from a site that does not send it.
 */
export function testerLabPoints(boot = globalThis.GRODDLE_MP_BOOT) {
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  return Math.max(n(boot?.testerPoints), n(boot?.testerLabPoints));
}

/**
 * Live Tester Tier (0..5):
 * - Online: boot.admin === true -> 5; else max(boot.testerTier, testerTierForPoints(boot.testerPoints), boot.testerLab ? 1 : 0).
 * - Solo: ?qa=testerlab defaults to 5, or &labtier=1..5.
 */
export function testerLabTier(engine, boot = globalThis.GRODDLE_MP_BOOT, opts = {}) {
  if (engine?.mode === 'multiplayer') {
    if (boot?.admin === true) return 5;
    const fromServer = Math.max(0, Math.min(5, Math.floor(Number(boot?.testerTier) || 0)));
    const fromPts = testerTierForPoints(Number(boot?.testerPoints) || 0, false);
    const fromFlag = boot?.testerLab === true ? 1 : 0;
    return Math.max(fromServer, fromPts, fromFlag);
  }
  return testerLabPreviewTier(engine, opts);
}

/**
 * Pure gate for entering The Testers' Lab and seeing its card in Your places:
 * - Online: boot.testerLab === true || boot.admin === true || Number(boot.testerPoints) > 25 || Number(boot.testerTier) >= 1.
 * - Solo: testerLabPreview(engine, opts) (?qa=testerlab).
 */
export function testerLabAllowed(engine, boot = globalThis.GRODDLE_MP_BOOT, opts = {}) {
  return testerLabTier(engine, boot, opts) >= 1;
}

/** Effective unlocked Lab decoration tier (0..5), migrating legacy stylesUnlocked: true -> tier >= 1. */
export function testerLabUnlockedTier(engine, boot = globalThis.GRODDLE_MP_BOOT) {
  // M7 + #1971: in multiplayer, the server-authenticated tier is authoritative — it both prevents a forged
  // save from unlocking higher tiers and ensures earned Tier 2-5 upgrades appear automatically without re-clicking Unlock.
  if (engine?.mode === 'multiplayer') {
    return testerLabTier(engine, boot);
  }
  const st = engine?.testerLabState || engine?.pc?.testerLab || null;
  if (!st || typeof st !== 'object') return 0;
  const raw = Math.max(0, Math.min(5, Math.floor(Number(st.unlockedTier) || 0)));
  return st.stylesUnlocked === true ? Math.max(1, raw) : raw;
}

/** Whether this player has unlocked at least Tier 1 hidden furniture styles & Test Greenhouse Ceiling. */
export function testerLabStylesUnlocked(engine, boot = globalThis.GRODDLE_MP_BOOT) {
  return testerLabUnlockedTier(engine, boot) >= 1;
}

/** Subtitle shown on the "Your places" card for The Testers' Lab. */
export function testerLabPlaceSubtitle(engine, boot = globalThis.GRODDLE_MP_BOOT, opts = {}) {
  const tier = testerLabTier(engine, boot, opts);
  const info = testerLabTierInfo(tier);
  if (!info) return 'Secret lab · >25 pts';
  if (engine?.mode === 'multiplayer') {
    const pts = testerLabPoints(boot);
    if (boot?.admin === true && pts < info.min) return `${info.label} · Admin`;
    if (pts > 0) return `${info.label} · ${pts.toLocaleString('en-US')} pts`;
    return `${info.label} · ${info.short}`;
  }
  return `${info.label} · ${info.short} QA`;
}

/** Matches GIFTESTERSLAB01, LIFTESTERSLAB01, or the multiplayer room LAB_TESTERS. */
export function isTesterLabTsid(tsid) {
  const s = String(tsid || '');
  return s === TESTER_LAB_TSID || s === TESTER_LAB_SOURCE_TSID || s === TESTER_LAB_MP_STREET;
}

/**
 * Clean persisted testerLabState slice:
 * { unlockedTier: 0..5, stylesUnlocked: bool, keepsakes: string[], wallJumpLab: bool, architectPlaque?: bool,
 *   flagsSeen?: string[], newsPopup?: true }.
 */
export function normalizeTesterLabState(raw) {
  const rawTier = Math.max(0, Math.min(5, Math.floor(Number(raw?.unlockedTier) || 0)));
  const unlockedTier = raw?.stylesUnlocked === true ? Math.max(1, rawTier) : rawTier;
  const stylesUnlocked = unlockedTier >= 1;
  const allowed = new Set(TESTER_LAB_KEEPSAKES);
  const keepsakes = Array.isArray(raw?.keepsakes)
    ? [...new Set(raw.keepsakes.map(String).filter((k) => allowed.has(k)))]
    : [];
  const wallJumpLab = raw?.wallJumpLab === true;
  const out = { unlockedTier, stylesUnlocked, keepsakes, wallJumpLab };
  if (raw?.architectPlaque === true) out.architectPlaque = true;
  const flagsSeen = Array.isArray(raw?.flagsSeen) ? TESTER_LAB_FLAGS.map((f) => f.id).filter((id) => raw.flagsSeen.includes(id)) : [];
  if (flagsSeen.length) out.flagsSeen = flagsSeen;
  // #2060: the tester asked for new Lab features to pop up right away (off unless they turned it on).
  if (raw?.newsPopup === true) out.newsPopup = true;
  return out;
}

/* ------------------------------------------------------------------ */
/* #1340 / I494: DO NOT PRESS Toxic Moon Low Gravity (15 seconds)     */
/* ------------------------------------------------------------------ */

export const TESTER_LAB_LOW_GRAVITY_MS = 15_000;

/**
 * Exact Toxic Moon (GDOBUP8IR8E2IPH) physics setting delta:
 * lunar gravity (346 vs 1190), floaty jump (-332 vs -570), gentle air control.
 */
export const TESTER_LAB_LOW_GRAVITY_SETTING = Object.freeze({
  vx_max: 292,
  gravity: 346,
  vy_jump: -332,
  vx_accel_add_in_air: 0.07,
  friction_air: -0.158,
  jetpack: false,
});

export const TESTER_LAB_LOW_GRAVITY_PHYSICS = Object.freeze(physicsMultipliers(TESTER_LAB_LOW_GRAVITY_SETTING));

/* ------------------------------------------------------------------ */
/* Tier 5 Off The Wall Jump Lab Toy (pure physics step)               */
/* ------------------------------------------------------------------ */

export const TESTER_LAB_WALL_JUMP_MARGIN = 12;

/**
 * PURE: Tier 5 wall-jump kick inside The Testers' Lab.
 * Returns { ok: true, side: 'left'|'right', vx, vy, facing } when airborne within 12px of a Lab wall, else null.
 */
export function labWallJumpStep({ worldX, onGround = false, wallJumpLab = false, tier = 0, jumpVelocity = 12.2 } = {}) {
  if (tier < 5 || wallJumpLab !== true || onGround) return null;
  const x = Number(worldX);
  if (!Number.isFinite(x)) return null;
  const vy = -Math.max(8, Math.abs(Number(jumpVelocity) || 12.2) * 0.96);
  if (x <= TESTER_LAB_WALLS.l + TESTER_LAB_WALL_JUMP_MARGIN) {
    return { ok: true, side: 'left', vx: 6.4, vy, facing: 1 };
  }
  if (x >= TESTER_LAB_WALLS.r - TESTER_LAB_WALL_JUMP_MARGIN) {
    return { ok: true, side: 'right', vx: -6.4, vy, facing: -1 };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Dark-room starter shell & layout coordinates                       */
/* ------------------------------------------------------------------ */

// The left end reaches past the door for the lab coats on their pegs (Austin 2026-12-26).
export const TESTER_LAB_BOUNDS = Object.freeze({ l: -930, r: 720, t: -1296, b: 0 });
export const TESTER_LAB_FLOOR_Y = INTERROGATION_FLOOR_Y;
export const TESTER_LAB_WALLS = Object.freeze({ l: -830, r: 620 });

export const TESTER_LAB_DOOR = Object.freeze({
  x: -530,
  y: TESTER_LAB_FLOOR_Y,
  w: 100,
  h: 238,
  sprite: 'door_asset_bureaucratic_hall_int',
});

/** Arrival spot: standing cleanly on the floor between the Exit Door and Prototype Teleporter. */
export const TESTER_LAB_ARRIVE = Object.freeze({ x: -450, y: TESTER_LAB_FLOOR_Y });
export const TESTER_LAB_ARRIVE_SCREEN = Object.freeze({
  x: TESTER_LAB_ARRIVE.x - TESTER_LAB_BOUNDS.l,
  y: TESTER_LAB_ARRIVE.y - TESTER_LAB_BOUNDS.t,
});

/** World coordinates of each interactive station across the lab. */
export const TESTER_LAB_STATIONS = Object.freeze({
  coats: Object.freeze({ x: -705, y: TESTER_LAB_FLOOR_Y - 70 }),
  door: Object.freeze({ x: -530, y: TESTER_LAB_FLOOR_Y }),
  teleporter: Object.freeze({ x: -350, y: TESTER_LAB_FLOOR_Y }),
  workbench: Object.freeze({ x: -125, y: TESTER_LAB_FLOOR_Y }),
  desk: Object.freeze({ x: 85, y: TESTER_LAB_FLOOR_Y }),
  button: Object.freeze({ x: 146, y: TESTER_LAB_FLOOR_Y - 68 }),
  serverRack: Object.freeze({ x: 315, y: TESTER_LAB_FLOOR_Y }),
  keepsakes: Object.freeze({ x: 500, y: TESTER_LAB_FLOOR_Y }),
  clearance: Object.freeze({ x: 505, y: TESTER_LAB_FLOOR_Y - 185 }),
});

/** Where the shared Lab House Radio sits (left side of the Coding & Dev Desk). */
export const TESTER_LAB_RADIO_SPOT = Object.freeze({
  x: 19,
  y: TESTER_LAB_FLOOR_Y - 68,
  scale: 0.45,
});

/** Overhead bulbs (4 hanging across the lab) and radial light pools cut out of the darkness. */
export const TESTER_LAB_BULB_XS = Object.freeze([-705, -310, 85, 420]);

export const TESTER_LAB_LIGHTS = Object.freeze([
  // Far left pool: the lab coats by the door
  Object.freeze({ x: -705, y: TESTER_LAB_FLOOR_Y - 125, rx: 215, ry: 220, a: 0.03 }),
  // Left pool: Exit Door & Prototype Teleporter
  Object.freeze({ x: -390, y: TESTER_LAB_FLOOR_Y - 140, rx: 270, ry: 250, a: 0.04 }),
  // Center-left pool: Blueprint Workbench
  Object.freeze({ x: -125, y: TESTER_LAB_FLOOR_Y - 135, rx: 245, ry: 235, a: 0.02 }),
  // Center pool: Coding & Dev Desk
  Object.freeze({ x: 85, y: TESTER_LAB_FLOOR_Y - 145, rx: 255, ry: 245, a: 0 }),
  // Center-right pool: gs4 Server Rack
  Object.freeze({ x: 315, y: TESTER_LAB_FLOOR_Y - 140, rx: 240, ry: 235, a: 0.03 }),
  // Right pool: Keepsakes Shelf & Clearance Board (dimmer toward the Flash Crasher Demon corner)
  Object.freeze({ x: 500, y: TESTER_LAB_FLOOR_Y - 160, rx: 210, ry: 235, a: 0.12 }),
  // Soft floor strip so avatars and prop feet stay grounded across the room
  Object.freeze({ x: -115, y: TESTER_LAB_FLOOR_Y + 8, rx: 745, ry: 85, a: 0.42 }),
]);

const B = TESTER_LAB_BOUNDS;
const deco = (sprite, x, y, w, h, z, extra = {}) => ({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z, r: 0, ...extra });
const local = (x, y) => ({ x: x - B.l, y: y - B.t });

function lightDecos() {
  return TESTER_LAB_BULB_XS.map((bx, i) => {
    const at = local(bx, TESTER_LAB_FLOOR_Y - 140 + 320);
    return deco('bureaucratic_hall_light_ray_1', at.x, at.y, 560, 520, i + 1);
  });
}

function backdropDecos() {
  const y = TESTER_LAB_FLOOR_Y;
  return [
    // Cubicle partition behind the Coding & Dev Desk
    deco('cubicle_wall_double', local(85, y).x, local(85, y).y, 178, 228, 1),
    // Blueprint posters on the back wall
    deco('newxpblack_choosestreetstyle_blueprint_meadow', local(-125, y - 115).x, local(-125, y - 115).y, 175, 156, 2),
    deco('newxpblack_choosestreetstyle_blueprint_firebog', local(315, y - 140).x, local(315, y - 140).y, 160, 142, 3),
    // Hall of Testers & Clearance Board frame over the keepsakes shelf
    deco('rook_hall_placeholder_painting_frame', local(505, y - 185).x, local(505, y - 185).y, 142, 108, 6),
  ];
}

function middlegroundDecos() {
  const y = TESTER_LAB_FLOOR_Y;
  const D = TESTER_LAB_DOOR;
  const bulbY = y - 295;
  return [
    // Four hanging bulbs across the dark room
    ...TESTER_LAB_BULB_XS.map((bx, i) => deco('hanging_lightbulb', bx, bulbY, 20, 152, 2 + i)),
    // Exit door (left)
    deco(D.sprite, D.x, D.y, D.w, D.h, 8, { id: 'deco_tester_lab_door' }),
    // Prototype Teleporter base (left-center; animated Teleporter_Beam drawn by feature)
    deco('Teleporter_Base', -350, y + 12, 187, 360, 9, { id: 'deco_tester_lab_teleporter' }),
    // Coding & Dev Desk (center)
    deco('cubicle_desk', 85, y, 182, 89, 12, { id: 'deco_tester_lab_desk' }),
    // Flash Crasher Demon lurking in the dim right corner
    deco('flash_crasher_demon', 610, y - 10, 118, 110, 15, { id: 'deco_tester_lab_demon' }),
  ];
}

/** The Testers' Lab street JSON (1650 x 1296 dark-room shell). */
export function testerLabStreet() {
  const W = B.r - B.l;
  const H = B.b - B.t;
  const y = TESTER_LAB_FLOOR_Y;
  const platforms = [
    { id: 'plat_tester_lab_floor', x1: B.l, y1: y, x2: B.r, y2: y, pc_perm: -1, item_perm: -1 },
  ];
  const barriers = [
    { id: 'wall_tester_lab_left', x: TESTER_LAB_WALLS.l, y: B.t, h: y - B.t, pc_perm: null },
    { id: 'wall_tester_lab_right', x: TESTER_LAB_WALLS.r, y: B.t, h: y - B.t, pc_perm: null },
  ];
  const layers = [
    { id: 'T_tester_lab_light', name: 'light', z: -3, w: W, h: H, decos: lightDecos() },
    { id: 'T_tester_lab_back', name: 'backdrop', z: -2, w: W, h: H, decos: backdropDecos(), filters: { brightness: -22, contrast: 8 } },
    { id: 'middleground', name: 'middleground', z: 0, w: W, h: H, decos: middlegroundDecos() },
  ];
  const decoCount = layers.reduce((n, l) => n + l.decos.length, 0);
  return {
    source: "ours: The Testers' Lab (1650 x 1296 dark-room shell built on js/interrogation-room.js with CC0 Tiny Speck decos)",
    reconstructed: true,
    tsid: TESTER_LAB_TSID,
    label: TESTER_LAB_LABEL,
    hubId: '67',
    hubName: '',
    swf_file: 'bldg_int_bhall.swf,groddle1.swf,newxp_misc.swf',
    bounds: { ...B },
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers,
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount,
      signpostCount: 0,
      doorCount: 0,
      ladderCount: 0,
      barrierCount: barriers.length,
    },
    gradient: { top: '121822', bottom: '1C2432' },
    musicFile: 'NO_MUSIC',
    ownLight: true,
    ladders: [],
    physics: { setting: { y_cam_offset: 220 }, delta: {} },
  };
}

export const testerLabIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: '',
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

export function testerLabEcology(tsid) {
  if (!isTesterLabTsid(tsid)) return null;
  return {
    label: TESTER_LAB_LABEL,
    sourceTsid: TESTER_LAB_SOURCE_TSID,
    counts: {},
    interior: true,
    interiorWhy: "a closed room indoors (The Testers' Lab)",
    quoins: 0,
    spawners: 0,
    apples: 0,
    musicblocks: 0,
    companions: false,
    reconstructed: true,
  };
}
