/**
 * #668 (Austin 2026-11-24): the Encyclopedia's "How do I…" guides, written from questions players
 * actually asked. Each guide is data here: the question, a one-sentence answer, its parts (steps or
 * short lists), the words a search for it uses, the pages that link back to it, and its facts.
 *
 *   /encyclopedia/how/          every guide (tools/encyclopedia/build.mjs writes the pages)
 *   /encyclopedia/how/<slug>/   one guide
 *
 * Words are ours, plain and short, and every fact in them is the game's: each guide's `facts` names
 * a piece of its text (`say`) and checks it against the game's own code and data (`ok`), so a guide
 * cannot drift from the game silently. checkGuides() runs them; the builder refuses to write a guide
 * whose fact fails, and tests/encyclopedia-how-668.test.js checks that every number in a guide is
 * one of its facts and that every link resolves to a built page.
 *
 * Links in the text: [[key]] draws the page's own name, [[key|words]] other words. Keys are the
 * encyclopedia's (item:x, streets:x, stores:x, quests:x, ...) plus list:<slug> (a "Streets with…"
 * list), search:<query> (the home search, filled in), page:<path/> (a page by its site path) and
 * how:<slug> (another guide).
 *
 * Search (public/encyclopedia/search-core.js): each guide is an entry of section "how" whose name is
 * its question and whose `words` are strong keywords; a query whose words are all in the question or
 * the words ranks the guide first.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GARDEN_LOCK_MS, SHARED_GARDEN_STREETS } from '../../public/js/shared-gardens.js?v=966505cb';
import { GARDEN_WATER_MS, HERB_GARDEN_STREETS, SEED_CATALOG, gardenActionProfile } from '../../public/js/garden.js?v=f6fb6c8e';
import { HERB_SEEDS } from '../../public/js/item-transforms.js?v=70f9f909';
import { DROP_TABLES } from '../../public/js/drop-tables-data.js?v=c696dc0a';
import { STONE_LEVEL } from '../../public/js/street-furniture.js?v=5276c1a4';
import { GRAVE_VISIT } from '../../public/js/hell-tickets.js?v=453e7c14';
import { GRAPES_REQUIRED, GRAVE_MARKER_FADE_MS, GRAVE_MARKER_RECOGNITION_FAVOR, HELL_QUESTS } from '../../public/js/hell.js?v=500c9a3c';
import { DOOR_CLASS, DOOR_JOB, MAX_FLOORS, addFloor, createFloorsState, doorDestination, doorLiftCheck, floorJobClass, quoteHouseUnexpand, slideDoor, wallExpandItems } from '../../public/js/home-floors.js?v=438faf3e';
import { CULTIVATION_CLASSES, FURNITURE_STARTER_KIT, FURNITURE_STORE } from '../../public/js/homes-catalog.js?v=b0793a8f';
import { createHomeDecorState, interiorWidth, placeFurniture, restY, standSetAt } from '../../public/js/home-decor.js?v=715632c8';
import { learningTimeModifier } from '../../public/js/imagination-effects.js?v=97efb054';
import { BRAIN_CAPACITY_AMOUNTS, BRAIN_CAPACITY_DEFAULT, BRAIN_CAPACITY_LIMIT } from '../../public/js/imagination.js?v=e6e123db';
import { BETTER_LEARNING_DISCOUNTS } from '../../public/js/better-learning.js?v=044ff9ff';
import { EMBLEM_SPEND_FAVOR, FAVOR_STUDY_SECONDS } from '../../public/js/shrines.js?v=79ee825c';
import { esc } from './parts.mjs';
import { APARTMENT_SLOTS, APARTMENT_TEXT, HOME_KINDS, blockLabel, QUARTERS, QUARTER_TEXT, SELL_BACK, SNOW_HOME_POL, sellBack } from '../../public/js/quarter.js?v=ad7593a3';
import { HOME_STYLES } from '../../public/js/homes.js?v=4984e897';
import { HOME_MACHINE, HOME_TICKET_CLASS } from '../../public/js/home-ticket.js?v=08d53f4f';
import { STYLE_TEXT, styleSwitchCost } from '../../public/js/home-styles.js?v=b142872e';
import { HOUSE_STYLE_IDS } from '../../public/js/home-house.js?v=836c4cca';
import { TOWER_CONFIG, TOWER_EXPANDER, TOWER_IMG_COST, TOWER_JOBS, TOWER_MIN_LEVEL, TOWER_STYLES, BUILD_A_TOWER } from '../../public/js/home-tower.js?v=435573f9';
import { HOME_BUYBACK_MS } from '../../public/js/home-buyback.js?v=d5ebb615';
import { HOUSE_FURNISHINGS } from '../../public/js/old-house-storage.js?v=220823ed';
import { HOME_SALE_KINDS } from '../../public/js/home-sale.js?v=6590b348';
import { ABODE_DEED_TIERS } from '../../public/js/abode-deed-quests.js?v=0d391900';
import { MOVING_FEE, moveCost } from '../../public/js/home-move.js?v=ca34e76b';
import { TREEHOUSE_BLOCKS, TREEHOUSE_LOTS, TREEHOUSE_PRICE, TREEHOUSE_QUARTERS } from '../../public/js/treehouse.js?v=9294dde3';
import { LISTING_DAY_MS, treehouseListing } from '../../public/js/treehouse-listing.js?v=34ac8358';
import { GAZETTE_CLASS, GAZETTE_HUBS, GAZETTE_SPOTS, gazetteSpot } from '../../public/js/gazette.js?v=0491cadf';
import { MACHINE_ROOM_LAYOUTS, MACHINE_SKILLS, altarBonusTable } from '../../public/js/machine-rooms.js?v=31735efc';
import { HALL_STREETS } from '../../public/js/group-hall-lot.js?v=12bd1d08';
import { CONTRIBUTION_BADGES, SOLO_DIVISOR, STREET_JOB_COOLDOWN_MS, TROPHY_FAMILIES, soloNeed } from '../../public/js/street-jobs.js?v=a45bfb57';
import { SOLO_CURVE, SOLO_PANEL_LINE } from '../../public/js/street-jobs-solo.js?v=60465b24';
import { PROJECTS_TEXT } from '../../public/js/projects-tracker.js?v=32131e76';
import { HALL_CLAIM_TEXT, MP_TEXT, hallPhaseAsks, hallWorkSkills } from '../../public/js/street-jobs-mp.js?v=3a233956';
import { FARE, STATIONS, TEXT as SUBWAY_TEXT, lineName } from '../../public/js/subway.js?v=0e5cd8a5';
import { TELEPORT_ENERGY_FRACTION, TELEPORT_TEXT, maxTargets } from '../../public/js/teleportation.js?v=f2b7d6a2';
import { ROUTE_COLOR_CSS, ROUTE_TEXT } from '../../public/js/map-routes.js?v=e17118ab';
import { ROOKABLE_CLASSES, ROOK_HIDDEN_HUBS, ROOK_SOLO, ROOK_SOURCE, ROOK_TEXT, offerDefaultCount, strikeDamageFor } from '../../public/js/rook-attack.js?v=ece35313';
import { MP_ROOK } from '../../public/js/rook-mp.js?v=309976ae';
import { LEVEL_OFFER_FRACTION, OFFER_INTERVAL_MS, QUEST_MOVES_NOTE } from '../../public/js/quest-offers.js?v=1178b682';
import { QUEST_SEARCH_MIN, QUEST_SORTS, QUEST_TABS } from '../../public/js/ui/quest-sheet.js?v=042255f5';
import { VENDOR_MAX_BUY, VENDOR_PROFILES } from '../../public/js/vendor.js?v=42de4a80';
import { vendorBuyBonus, vendorSellDiscount } from '../../public/js/imagination-effects.js?v=97efb054';
import { DEFAULT_RULES as AUCTION_RULES, listingFee, proceeds } from '../../public/js/auctions.js?v=76e890e4';
import { SLOT_MAX, TRADE_SLOTS } from '../../public/js/trade.js?v=7c54884a';
import { PLAYER_MAIL_RULES, playerMailCost } from '../../public/js/player-mail.js?v=98f9fcf9';
import { MAIL_COMPANIONS } from '../../public/js/mailbox.js?v=5629e4f6';
import { BOX_SLOTS, GIFT_BOX_OFFER } from '../../public/js/gifts.js?v=e44d6e30';
import { RARE_VENDOR_LABEL, RARE_VENDOR_STREET } from '../../public/js/rare-vendor.js?v=e330dd67';
import { LIGHT_STEPS, LIGHT_TEXT, UNDER_LIGHT_CLASSES } from '../../public/js/home-lights.js?v=080f451a';
import { CABINETS } from '../../public/js/home-storage.js?v=f7a77faa';
import { CURRANTS_PER_CREDIT, UPGRADE_TEXT } from '../../public/js/furniture-upgrades.js?v=534a2de3';
import { MAX_CASES_PER_HOME } from '../../public/js/trophy-case-styles.js?v=e411193a';
import { commandsGuide } from './commands.mjs';
import { homeCostsGuide, towerCostsGuide } from './cost-guides.mjs';
import { craftyBotGuide } from './crafty-bot.mjs';
import { raceGuide } from './race-guide.mjs';
import { FLOATING_CLASSES } from '../../public/js/item-floats-data.js?v=9e0726de';
import { NUDGERY_FLOAT_MAX_PER_ROOM } from '../../public/js/nudgery.js?v=a3bb1e8a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
/** A file of the game's (under public/) says these words, exactly. */
/** The three Community Machine Rooms: [the street with the door, the room], as the Encyclopedia names them. */
const MACHINE_ROOM_DOORS = [['otterlane', 'meadow-community-machine-room'], ['middle-valley-clearing', 'forest-community-machine-room'], ['canary-send', 'besara-community-machine-room']];
const machinesIn = (tsid) => (MACHINE_ROOM_LAYOUTS[tsid]?.machines || []).map((m) => m.classTsid).sort().join(' ');
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };
/** #766: what the Door's project asks for on a house of `floors` floors and `inner` segments (classId -> count). */
const floorReqs = (floors, inner) => Object.fromEntries(floorJobClass(floors, inner, json('assets/content/street-jobs.json').classes[DOOR_JOB]).requirements.map((r) => [r.classId, r.num]));
/** The stores (encyclopedia data) that sell `id`. */
/** The Door's price at the Furniture Store (homes-catalog.js FURNITURE_STORE, catalog_stores.js store 23). */
const doorPrice = () => FURNITURE_STORE.offers.find((o) => o.classTsid === 'furniture_door')?.cost || 0;
const sellers = (d, test) => [...d.entries.values()].filter((e) => e.section === 'stores' && (e.shop?.offers || []).some((o) => test(o.classTsid))).map((e) => e.key);

/*
 * hallux #8: the Group Halls guide is drawn from the halls' own data (street-jobs.json halls, js/group-hall-lot.js
 * HALL_STREETS, js/street-jobs-mp.js hallWorkSkills / hallPhaseAsks), so its lots, costs, clock and skills are the
 * game's, never typed. Every number it says comes from the same data, and its facts recompute them.
 */
const HALLS = json('assets/content/street-jobs.json').halls;
const hallJobs = () => Object.entries(HALLS.jobs).sort(([a], [b]) => Number(a) - Number(b));
const hallReqs = (job) => (i) => HALLS.classes[job.phases[i]?.classTsid]?.requirements || [];
const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const one = (values) => (new Set(values).size === 1 ? values[0] : null);
const hallClaim = one(hallJobs().map(([, j]) => soloNeed(j.claim?.find((c) => c.type === 'currants')?.num || 0)));
const hallMinutes = one(hallJobs().map(([, j]) => j.duration));
const hallDelays = hallJobs().map(([id, j]) => [id, Math.round((j.phases[1]?.delaySeconds || 0) / 60)]);
const usualDelay = one(hallDelays.map(([, m]) => m).filter((m, i, all) => all.filter((x) => x === m).length > all.length / 2));
const oddDelays = hallDelays.filter(([, m]) => m !== usualDelay);
const skillLinks = (list) => list.map((s) => `[[skills:${s.skill}]]`).join(', ');
const hallLotLine = ([id, j]) => {
  const reqs = hallReqs(j);
  const skills = hallWorkSkills(reqs, j.phases.length);
  const two = hallPhaseAsks(reqs(1));
  const lot = HALL_STREETS[id];
  return `[[streets:${slugOf(lot.name)}]], [[places:${slugOf(j.hub)}]]. The first phase's tool work needs ${skillLinks(skills.filter((x) => x.phase === 1))}. The second asks for ${two.items.map((c) => `[[item:${c}]]`).join(', ')}, and its work needs ${skillLinks(skills.filter((x) => x.phase === 2))}.`;
};
const hallsCount = hallJobs().length;

/*
 * Mid-air drops: the cubimal figures that float (js/item-floats-data.js, GSJS obey_physics false) and the
 * kinds Glitch let a player Drop that float (GSJS items with verbs.drop and obey_physics false), read from
 * Tiny Speck's GSJS beside the repo when it is there.
 */
const FLOAT_CUBIMALS = [...FLOATING_CLASSES].filter((c) => /^npc_cubimal_/.test(c)).length;
const GSJS_ITEMS = join(root, '..', 'glitch-GameServerJS', 'items');
const gsjsItem = (c) => { try { return readFileSync(join(GSJS_ITEMS, `${c}.js`), 'utf8'); } catch { return ''; } };
const CUBIMAL_FIGURES = [...FLOATING_CLASSES].filter((c) => /^npc_cubimal_/.test(c) && /^verbs\.drop = /m.test(gsjsItem(c))).length || FLOAT_CUBIMALS;
const GLITCH_DROP_FLOATS = [...FLOATING_CLASSES].filter((c) => /^verbs\.drop = /m.test(gsjsItem(c)));

const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const hoursWords = (m) => (m % 60 === 0 ? `${m / 60} hours` : `${m} minutes`);
const hallStreetOf = (id) => HALLS.jobs[id] && HALL_STREETS[id]?.name;

/*
 * Encyclopedia review (Austin 2026-12-10): the homes guide is drawn from the homes' own data (js/quarter.js QUARTERS
 * and its prices, js/home-tower.js TOWER_JOBS), so its quarters, prices and the Tower's project are the game's.
 */
const n0 = (n) => Number(n).toLocaleString('en-US');
/** Once a street of model homes is open for sale (not `soon`), the guides' facts below fail until they tell of its price and its half back. */
const modelHomesOpen = QUARTERS.some((q) => q.kind === 'model' && q.blocks.some((b) => !b.soon));
// A quarter of model homes (kind 'model') has its own price and rules: no lots to put a house on.
const lotQuarters = QUARTERS.filter((q) => q.style !== 'apartment' && q.kind !== 'model');
const aptQuarters = QUARTERS.filter((q) => q.style === 'apartment');
const towerAptQuarters = aptQuarters.filter((q) => !q.single);
const singleAptQuarters = aptQuarters.filter((q) => q.single);
const lotPrice = one(lotQuarters.map((q) => q.pol.price));
const aptPrice = one(aptQuarters.map((q) => q.pol.price));
const orList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
const andWords = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const quarterWhere = (list) => orList(list.map((q) => `[[streets:${slugOf(q.parentLabel)}]] (${q.hubName})`));
const aptFloors = towerAptQuarters.map((q) => `${q.parentLabel} has ${words[q.blocks.length]} floors`);
const bogAptDoors = Math.max(...singleAptQuarters.map((q) => q.blocks[0]?.spots?.length || 0));
const plural = (cls, n) => (n === 1 ? `[[item:${cls}]]` : `[[item:${cls}|${(PLURALS[cls] || `${cls}s`)}]]`);
const PLURALS = { grade_aa_earth_block: 'Urth Blocks', snail: 'snails', girder: 'girders', wall_segment: 'wall segments', general_building_permit: 'General Building Permits' };
/** One bucket of the Tower's project, in words: "bring 20 [[..]], 1 [[..]] and 200 [[..]], then work with a [[shovel]]". */
const towerBucket = (b) => {
  const reqs = TOWER_JOBS.job_cult_tower.requirements.filter((r) => r.bucket === b);
  const items = reqs.filter((r) => r.type === 'item').map((r) => `${n0(r.num)} ${plural(r.classId, r.num)}`);
  const work = reqs.filter((r) => r.type === 'work').map((r) => `[[item:${r.classId}]]`);
  return `bring ${andWords(items)}, then work on it with a ${orList(work)}`;
};
/* The street projects guide: its counts from street-jobs.json (the jobs, their phases and the waits between them). */
const SJ = json('assets/content/street-jobs.json');
const sjJobs = Object.values(SJ.jobs);
const maxPhases = Math.max(...sjJobs.map((j) => j.phases.length));
const waits = sjJobs.flatMap((j) => j.phases.slice(1).map((p) => p.delaySeconds || 0)).filter(Boolean);
const usualWait = (() => { const by = new Map(); for (const w of waits) by.set(w, (by.get(w) || 0) + 1); return [...by].sort((a, b) => b[1] - a[1])[0][0] / 60; })();
const homeRestores = Object.values(SJ.restorations || {});
const towerLine = `The plan becomes a project. First ${towerBucket(1)}. Then ${towerBucket(2)}.`;

export const HOW_PATH = 'encyclopedia/how/';
export const HOW_TITLE = 'How do I…';

/**
 * The guides, in the order the index shows them. Each:
 *   slug, question, short (the index's few words), answer (one sentence, the page's lead),
 *   parts: [{ h, steps?: [..] (numbered), list?: [..], p?: [..] }], words (strong search keywords),
 *   queries (sample searches that must bring it first, tests/encyclopedia-how-668.test.js),
 *   icon (the key whose picture it shows), covers(d) (pages that link back to it),
 *   facts: [{ say, ok(d) }].
 */

/* Selling: what the vendors pay (js/vendor.js VENDOR_PROFILES buyMultiplier), most of them alike. */
const VP = Object.values(VENDOR_PROFILES);
const pct = (m) => Math.round(m * 100);
const usualPay = (() => { const n = new Map(); for (const v of VP) n.set(v.buyMultiplier, (n.get(v.buyMultiplier) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0]; })();
const payNothing = () => Object.entries(VENDOR_PROFILES).filter(([, v]) => !v.buyMultiplier).map(([k]) => k);
const tiers = (fn, prefix) => [1, 2, 3, 4].map((t) => pct(fn(new Set([`${prefix}${t}`]))));
const BUY_BONUS = tiers(vendorBuyBonus, 'vendors_higher_buy_price_');
const SELL_DISCOUNT = tiers(vendorSellDiscount, 'vendors_lower_sell_price_');

/*
 * The Tower's level: the Cultivate menu asks for TOWER_MIN_LEVEL (home-cultivation.js cultivationChoices), and the
 * quest build_a_tower's over_level prerequisite passes at that same level (quest-offers.js: it fails only below it).
 */
const towerQuestLevel = () => {
  const q = JSON.parse(readFileSync(join(PUB, 'assets/content/quests.json'), 'utf8'));
  const list = Array.isArray(q.quests || q) ? (q.quests || q) : Object.values(q.quests || q);
  return Number(list.find((x) => x.classTsid === BUILD_A_TOWER.id)?.prerequisites?.find((p) => p.condition === 'over_level' && !p.not)?.value);
};


/* Decorating: a cabinet's slots (home-storage.js CABINETS), and Cultivate mode's cheapest choice and top level (homes-catalog.js). */
const slotsOf = (cls) => CABINETS[cls].cols * CABINETS[cls].rows;
const CULT = Object.values(CULTIVATION_CLASSES);
const cultTop = Math.max(...CULT.map((c) => c.minLevel));

export const GUIDES = [
  /*
   * 1. Community gardens. Glitch: items/include/garden.js (plot states clean, seeds, shoots, crop,
   * dirty; timings.water 12 hours; plant 441-446 "You need to clean that plot first"; water with a
   * watering_can 125-130, hoe a dirty plot 233-238; isPublic 1244-1247 a garden with no owner; the
   * planter's 0.0167 hours 1042-1055), GardenView.as 481-486 (LOCK_LINE). The remake: js/garden.js
   * (GARDEN_SPEEDUP 10, GARDEN_WATER_HOURS 14, so a watering is 84 minutes), js/shared-gardens.js, the server's gardens.go.
   */
  {
    slug: 'community-gardens',
    question: 'Where are the community gardens, and how do I use one?',
    short: 'Community gardens',
    answer: 'Community gardens are public crop and herb beds on a few streets, and anyone can plant, water and pick there.',
    icon: 'item:proto_crop_garden_large',
    words: 'community gardens public garden crop garden herb garden gardening grow crops',
    queries: ['community garden', 'where gardens', 'community gardens', 'public garden'],
    parts: [
      { h: 'Where they are', p: [
        'The [[list:community-garden]] list shows every street with one, by region, such as [[streets:community-gardens]] and [[streets:kipacre-greens]].',
        'On the three Herb Gardens streets every bed is an herb bed.',
      ] },
      { h: 'How to grow something', steps: [
        'Bring seeds. Crop seeds are sold by the [[stores:gardening_tools]] and the [[stores:gardening]]. Herb seeds come from shucking herbs, or now and then from a [[item:dust_trap]].',
        'Plant in a clean plot. Crop seeds only go in a crop bed, and herb seeds only in an herb bed.',
        'Water it with a [[item:watering_can]]. Seeds only grow while the plot is wet. One watering lasts 84 minutes, and a dry plot stops growing until you water it again.',
        'Pick the crop when it is ripe. Without [[skills:croppery_1]] (or [[skills:herbalism_1]] in an herb bed) you get half the crop.',
        'Clear the picked plot with a [[item:hoe]], and it is clean for the next seeds.',
      ] },
      { h: 'Playing online', list: [
        'Everyone shares the same plots in the public gardens, except the tutorial bed on [[streets:doonboggle-trail]].',
        'When a crop ripens, the player who planted it has 60 seconds to pick it before anyone else can.',
      ] },
    ],
    covers: (d) => ['list:community-garden', ...[...d.entries.values()].filter((e) => e.section === 'streets' && e.street?.gardens > 0).map((e) => e.key)],
    facts: [
      { say: 'three Herb Gardens streets', ok: () => HERB_GARDEN_STREETS.length === 3 },
      { say: 'Crop seeds are sold by', ok: (d) => ['stores:gardening_tools', 'stores:gardening'].every((k) => sellers(d, (id) => /^seed_/.test(id)).includes(k)) },
      // No store sells an herb seed; herb_base extract_seeds (item-transforms.js HERB_SEEDS) and the Dust Trap's drops give them.
      { say: 'Herb seeds come from shucking herbs', ok: (d) => {
        const herbSeeds = Object.values(SEED_CATALOG).filter((s) => s.gardenType === 'herb').map((s) => s.seedId);
        const shucked = new Set(Object.values(HERB_SEEDS).map((r) => r.seed));
        return herbSeeds.length > 0 && herbSeeds.every((id) => shucked.has(id)) && !sellers(d, (id) => herbSeeds.includes(id)).length
          && JSON.stringify(DROP_TABLES.dust_trap).includes('herb_seed_');
      } },
      { say: 'Plant in a clean plot', ok: () => says('js/garden.js', "'Oops. You need to clean that plot first.'") },
      { say: 'Crop seeds only go in a crop bed, and herb seeds only in an herb bed', ok: () => says('js/garden.js', "'Only herb seeds go in an herb garden.'", "'Only crop seeds go in a crop garden.'") },
      { say: 'Seeds only grow while the plot is wet', ok: () => says('js/garden.js', 'Growth only advances while wet') },
      { say: '84 minutes', ok: () => GARDEN_WATER_MS === 84 * 60_000 },
      { say: 'you get half the crop', ok: () => gardenActionProfile('default', 'harvest', []).halfHarvest && gardenActionProfile('herb', 'harvest', []).halfHarvest
        && !gardenActionProfile('default', 'harvest', ['croppery_1']).halfHarvest && !gardenActionProfile('herb', 'harvest', ['herbalism_1']).halfHarvest },
      { say: 'Clear the picked plot with a', ok: () => says('js/garden.js', "'You need a Hoe to clear dirty plots.'") },
      // The ten shared streets are the eleven garden streets without the tutorial's (shared-gardens.js).
      { say: 'except the tutorial bed on', ok: (d) => {
        const doon = d.entries.get('streets:doonboggle-trail');
        return SHARED_GARDEN_STREETS.length === 10 && Boolean(doon) && !SHARED_GARDEN_STREETS.includes(doon.street?.tsid) && says('js/shared-gardens.js', 'Doonboggle Trail is left out');
      } },
      { say: '60 seconds', ok: () => GARDEN_LOCK_MS === 60_000 },
    ],
  },

  /*
   * 2. Visitors. Glitch: players/inc_visiting.js visiting_can_opt_in 1-37 (level 4, a home, 3
   * cultivated items on the home street: home.exterior.cultivation_count_all_items, a Butler) and
   * visiting_visit_random; items/visiting_stone.js verbs. The remake: js/street-furniture.js
   * (STONE_LEVEL), features/street-furniture-feature.js multiplayerStoneVerbs, the site's
   * Neighbours.php canOptIn, features/butler-feature.js (the box at level 3), js/neighbours.js (solo).
   */
  {
    slug: 'get-visitors',
    question: 'How do I get visitors to my home street?',
    short: 'Visitors',
    answer: 'Choose Get visitors at any Visiting Stone, and players who press Visit on a stone can be sent to your home street.',
    icon: 'item:visiting_stone',
    words: 'visitors visitor visit visits visited home street visiting stone random visitors get visitors',
    queries: ['visitors', 'get visitors', 'home street visitors', 'visiting stone visitors'],
    parts: [
      { h: 'Before you can opt in', list: [
        'Reach level 4.',
        'Have your home street.',
        'Cultivate 3 items on your home street.',
        'Unbox your Butler. Its [[item:butler_box]] turns up on your home street once you have a home and reach level 3.',
      ] },
      { h: 'What counts as cultivated', p: [
        'Each thing you set down in Cultivate mode on your home street counts as one: a Patch, a rock, a garden, a [[item:dirt_pile]], a [[item:firefly_hive]] and the rest. Things in your back yard do not count.',
        'Open Cultivate mode with the Cultivate button on your home street, or press Shift+C. Each thing costs iMG, and the price grows with each one you add.',
      ] },
      { h: 'How players get visited', steps: [
        'Walk up to a [[item:visiting_stone]] and choose Get visitors. Stop random visitors opts you out again.',
        'Anyone who chooses Visit at a stone goes to the home street of a random player who opted in.',
        'Friends can also come any time with Visit Home Street, from your name, your player page or their buddy list, and a house key lets them inside.',
      ] },
      { h: 'Playing solo', p: [
        'With no other players, Get visitors needs level 4, a home and your Butler. A neighbour then drops by your home street each new game day and leaves a gift with your Butler.',
      ] },
    ],
    covers: () => ['item:visiting_stone', 'item:butler_box', 'item:bag_butler', 'list:visiting-stone'],
    facts: [
      { say: 'Get visitors', ok: () => says('js/street-furniture.js', "label: 'Get visitors'", "label: 'Stop random visitors'") },
      { say: 'Reach level 4', ok: () => STONE_LEVEL === 4 && says('js/features/street-furniture-feature.js', 'const gate = canOptIn({ level: engine.pc.level') },
      { say: 'Cultivate 3 items on your home street', ok: () => says('js/features/street-furniture-feature.js', "neighboursMpApi.cultivations() < 3", "'You need to cultivate 3 items.'") && says('js/features/neighbours-mp-feature.js', 'cultivations: () => homesFeature._state?.().cult?.items?.length') },
      { say: 'reach level 3', ok: () => says('js/features/butler-feature.js', 'own a home and are level 3') },
      { say: 'a Patch, a rock, a garden, a [[item:dirt_pile]], a [[item:firefly_hive]]', ok: () => {
        const defs = Object.values(CULTIVATION_CLASSES);
        return ['Patch', 'Dirt Pile', 'Firefly Hive'].every((l) => defs.some((x) => x.label === l)) && ['rock', 'garden'].every((k) => defs.some((x) => x.kind === k));
      } },
      { say: 'Things in your back yard do not count', ok: () => says('js/features/homes-feature.js', 'let backCult = createBackYardState()') },
      { say: 'press Shift+C', ok: () => says('js/client-hotkeys.js', "['Cultivation Mode', [['Shift', 'C']]") && says('js/features/homes-feature.js', "text: 'Cultivate', onclick") },
      { say: 'the price grows with each one you add', ok: () => says('js/home-cultivation.js', 'cultivation_get_img_cost: cost = (1.15 ^ every cultivated item here') },
      { say: 'a random player who opted in', ok: () => says('js/features/neighbours-mp-feature.js', 'Visit goes to a random opted-in real player') },
      { say: 'Visit Home Street', ok: () => says('js/neighbours-mp.js', "label: 'Visit Home Street'") },
      { say: 'a house key lets them inside', ok: () => says('js/features/neighbours-mp-feature.js', 'The door: Go inside with a key') },
      { say: 'needs level 4, a home and your Butler', ok: () => says('js/street-furniture.js', 'visiting_can_opt_in: level 4, a home street and an unboxed Butler') },
      { say: 'each new game day', ok: () => says('js/neighbours.js', 'makes one neighbour drop by your own home street\n * each new game day') },
    ],
  },

  /*
   * 3. Wine of the Dead. Glitch: players/player.js croak() 1305-1309 (the grave), recognizeDeath()
   * 1430-1477 (Hell One and neither quest: hell_hole; any Naraka street and hell_quest not started:
   * hell_quest; otherwise a drink_ticket); items/graveside_marker.js celebrate/mourn;
   * quests/hell_quest.js (Beelzebooze: the ticket, buy_wotd, drink_wotd, 250 iMG and 150 currants);
   * items/hell_bartender.js grantWine 333-370 (one ticket, one wine); items/wine_of_the_dead.js.
   * The remake: js/hell-tickets.js GRAVE_VISIT (the companions' visit: every croak until Beelzebooze
   * is done, then one in three, 20 to 50 seconds in), js/hell.js, js/hell-bar.js.
   */
  {
    slug: 'wine-of-the-dead',
    question: 'How do I get Wine of the Dead?',
    short: 'Wine of the Dead',
    answer: "Hell's Bartender in the Hell Bar swaps one Diabolical Drink Ticket for one Wine of the Dead, and you get a ticket when someone mourns or celebrates your grave while you are dead.",
    icon: 'item:wine_of_the_dead',
    words: 'wine of the dead wotd drink ticket diabolical drink ticket hell bartender hell bar',
    queries: ['wine of the dead', 'wine dead', 'drink ticket', 'get wine of the dead'],
    parts: [
      { h: 'Step by step', steps: [
        'Croak. When your energy runs out you die, leave a [[item:graveside_marker]] where you fell, and wake in [[streets:hell-one]] in [[places:naraka]].',
        'Wait to be recognised. While you are still dead, a companion may walk past your grave and Mourn or Celebrate it, 20 to 50 seconds after you croak. Until you finish [[quests:hell_quest]] this happens every time you croak; after that, one croak in 3. Online, another player who finds your grave can do it too.',
        'Get a ticket. The first time, you are offered [[quests:hell_hole]]: jump down the Hell Hole. Finishing it offers [[quests:hell_quest]], which gives you your first [[item:drink_ticket]]. After that, each recognition gives you a ticket.',
        'Trade it. Go to [[streets:panka-surazu]] at the far end of Naraka, step into the [[streets:hell-bar]], and choose Buy wine at [[people:hell_bartender]]. One ticket buys one bottle.',
      ] },
      { h: 'Drinking it', list: [
        'In Naraka, drinking it takes away Pooped.',
        'Drinking it among the living kills you.',
        'It does not bring you back to life: squish 11 bunches of [[item:bunch_of_grapes_hell|Hellish Grapes]] for that.',
        'Beelzebooze ends when you drink your first bottle, for 250 iMG and 150 currants.',
        'On your home street, pouring it on something you cultivated wears it out.',
      ] },
    ],
    covers: () => ['item:wine_of_the_dead', 'item:drink_ticket', 'people:hell_bartender', 'item:hell_bartender', 'quests:hell_quest', 'quests:hell_hole', 'streets:hell-bar'],
    facts: [
      { say: 'one Diabolical Drink Ticket for one Wine of the Dead', ok: () => says('js/hell-bar.js', "{ type: 'consume_item', classTsid: 'drink_ticket', count: 1 }", "{ type: 'grant_item', classTsid: 'wine_of_the_dead', count: 1 }") },
      { say: 'When your energy runs out you die', ok: () => says('js/hell.js', 'export function croak(') && says('js/features/hell-feature.js', 'shouldCroak(engine.pc') },
      { say: '20 to 50 seconds after you croak', ok: () => GRAVE_VISIT.minDelayMs === 20_000 && GRAVE_VISIT.maxDelayMs === 50_000 },
      { say: 'one croak in 3', ok: () => GRAVE_VISIT.chance === 1 / 3 && says('js/hell-tickets.js', "hellQuestStatus(opts.questState, 'hell_quest') !== 'done'") },
      { say: 'another player who finds your grave can do it too', ok: () => says('js/hell-tickets.js', 'other players see it\n * and may mourn or celebrate it once') },
      { say: 'jump down the Hell Hole', ok: () => HELL_QUESTS.hell_hole.requirement.desc === 'Jump down the Hell Hole' && HELL_QUESTS.hell_hole.onCompleteOffers === 'hell_quest' },
      { say: 'which gives you your first', ok: () => HELL_QUESTS.hell_quest.acceptedGrant.drink_ticket === 1 },
      { say: 'each recognition gives you a ticket', ok: () => says('js/hell.js', "effects.push({ type: 'grant_item', classTsid: 'drink_ticket', count: 1 });") },
      { say: 'at the far end of Naraka', ok: () => HELL_QUESTS.hell_quest.offer.includes('Hell Bar at the far end of Naraka') },
      { say: 'Buy wine', ok: () => says('js/hell-bar.js', 'Buy wine / Talk to menu') },
      { say: 'takes away Pooped', ok: () => says('js/hell.js', "{ type: 'remove_buff', buff: 'pooped' }") },
      { say: 'among the living kills you', ok: () => says('js/hell.js', 'alive -> croak') },
      { say: 'squish 11 bunches', ok: () => GRAPES_REQUIRED === 11 },
      { say: '250 iMG and 150 currants', ok: () => HELL_QUESTS.hell_quest.rewards.xp === 250 && HELL_QUESTS.hell_quest.rewards.currants === 150 && HELL_QUESTS.hell_quest.requirements.map((r) => r.flag).join() === 'buy_wotd,drink_wotd' },
      { say: 'pouring it on something you cultivated wears it out', ok: () => says('js/features/homes-feature.js', '"pour" works on your home street, on the nearest cultivated item') },
    ],
  },

  /*
   * 3b. Graves (2026-12-30: players asked in chat whether mourning needs a level or a badge). Glitch:
   * items/graveside_marker.js celebrate 37-86 and mourn 88-137, onCreate 199-202, onFade 211-213; players/player.js
   * resurrect 1338. The remake: js/graves-mp.js and the server's graves.go (graveFade 45 minutes, graveLife 60).
   */
  {
    slug: 'mourn-a-grave',
    question: 'How do I mourn or celebrate a grave?',
    short: 'Graves',
    answer: "Online, click another player's Graveside Marker and choose Mourn or Celebrate. Anyone can: it needs no level, skill or badge. Each grave takes one, from whoever is first.",
    icon: 'item:graveside_marker',
    words: 'mourn mourning grave graves gravestone tombstone celebrate dead died death graveside marker respects',
    queries: ['mourn', 'mourning', 'mourn a grave', 'tombstone'],
    parts: [
      { h: 'The rules', list: [
        "The grave must be another player's, and they must still be dead: a croak sends them to [[streets:hell-one]] in [[places:naraka]]. You can't mourn your own.",
        'One Mourn or one Celebrate for each grave. After that it says someone else has already recognized it.',
        'You get 5 favor with the Giant on the grave. A plain grave with no Giant gives none.',
        'The player who died hears of it, and it can bring them a [[item:drink_ticket]]. See [[how:wine-of-the-dead]].',
      ] },
      { h: 'How long a grave stays', list: [
        'It starts to fade after 45 minutes and is gone an hour after the croak.',
        'It goes at once when its owner comes back to life.',
      ] },
    ],
    covers: () => ['item:graveside_marker'],
    facts: [
      { say: 'choose Mourn or Celebrate', ok: () => says('js/graves-mp.js', "{ id: 'mourn', label: 'mourn'", "id: 'celebrate'") },
      { say: 'it needs no level, skill or badge', ok: () => says('js/graves-mp.js', '(any player there, once per grave, the first wins') },
      { say: "someone else has already recognized it", ok: () => says('js/graves-mp.js', 'Someone else has already recognized the passing of this Glitch.') },
      { say: '5 favor with the Giant on the grave', ok: () => GRAVE_MARKER_RECOGNITION_FAVOR === 5 },
      { say: 'with no Giant gives none', ok: () => says('js/graves-mp.js', "giant === 'generic' ? 0") },
      { say: 'fade after 45 minutes', ok: () => GRAVE_MARKER_FADE_MS === 45 * 60 * 1000 },
      { say: 'gone an hour after the croak', ok: () => says('js/graves-mp.js', 'after 45 minutes, gone 15 minutes later') },
      { say: 'when its owner comes back to life', ok: () => says('js/graves-mp.js', "{t:'grave_clear'}                                            the owner resurrected") },
    ],
  },

  /*
   * 4. House floors and Doors. Glitch: items/furniture_door.js (base_cost 2,500; canDropAt only where
   * the house can add a door; onContainerChanged opens job_proto_door; canPickup 531-534 "You can't
   * pick up placed doors." once the project has started or the floor is built; onJobComplete
   * homes_add_floor_at), quests/job_proto_door.js (its 100 Planks never stood: quest.js onJobStart
   * 1245-1290 priced the floor by homes_get_expand_costs `floor`, #766), locations/inc_homes.js
   * homes_can_add_door 418-428 (top floor only), homes_get_expand_costs 2511-2622, config_base.js
   * MAX_FLOORS 3; catalog_recipes.js recipe 260 (the Door); main.js doFurnitureMove 7051-7106 (a
   * placed Door slides along its own floor at its own y, and the other floor's Door then leads to
   * where it stands: target_door.connect.x), HandOfDecorator.as 1269-1273 (the drag keeps to the
   * Door's own plat), inc_homes.js 741-788 (each Door of a pair has its own x). The remake:
   * js/home-floors.js (slideDoor, noteDoorMoved, doorDestination, doorLiftCheck; G1242, #634,
   * tests/g1242-door-slide.test.js), features/homes-feature.js (the move in Decoration Mode and the
   * drag outside it, G369).
   */
  {
    slug: 'house-floors',
    question: 'How do I add a floor to my house, and can I move the Doors?',
    short: 'House floors and Doors',
    answer: 'Set a Door down on the top floor of your house: that starts the Build a New Floor project. It takes Wall Segments, Urth Blocks and Girders by how wide your house is, and some work with a Construction Tool.',
    icon: 'item:furniture_door',
    words: 'add floor floors house upstairs new floor build a new floor door doors move door',
    queries: ['add a floor', 'move door', 'house floor', 'new floor', 'upstairs'],
    parts: [
      { h: 'Adding a floor', steps: [
        `Get a Door. Buy one for ${doorPrice().toLocaleString('en-US')} currants at the Furniture Store (the Furniture Store button at the bottom of Decorate), or make it with a [[item:construction_tool]] from 8 [[item:wood_post|Wood Posts]], 16 [[item:board|Boards]] and 20 [[item:snail|Snails]]. The recipe needs [[skills:engineering_1]] and [[skills:furnituremaking_2]].`,
        'In your house, set the Door down on your top floor. That starts the Build a New Floor project.',
        'Bring what it asks for: one [[item:wall_segment]] and one [[item:grade_aa_earth_block]] for each wall segment your house is wide, a [[item:girder]] for every four, and 10 units of work with a [[item:construction_tool]]. The third floor takes 2 Urth Blocks a segment, a Girder more for every eight, and 15 units of work.',
        'A house costs the same whichever you build first, the floors or the width.',
        'When it is done, the Door is the way up, and a Door down stands in the same place on the new floor. A house can have up to 3 floors.',
      ] },
      { h: 'Can I move a Door?', list: [
        'Yes, sideways: drag a placed Door left or right along its own floor, in Decoration Mode or by dragging it in your house. It stays inside the walls and never goes up, down or to another floor.',
        'Each Door of a pair keeps its own spot, and going through one lands you at the other, wherever it stands.',
        'You can only pick a Door back up before its project starts. After that, and on every finished floor, it slides but never comes up.',
      ] },
      { h: 'Making the house wider', p: [
        'Expanding works on every floor at once, so each new wall segment takes one [[item:wall_segment]] per floor. On two floors it also takes an [[item:grade_aa_earth_block]]; on three floors, 3 of them. Every fourth segment on more than one floor also takes [[item:girder|Girders]].',
        'Un-expanding gives back what that wall segment cost, its share of the upper floors too. A floor built when floors cost 100 Planks gives back its share of those Planks.',
        'Every widening and every floor, by how wide your house is, is in the tables on [[how:home-costs]].',
      ] },
    ],
    covers: () => ['item:furniture_door'],
    facts: [
      // #766: quest.js onJobStart, js/home-floors.js floorJobClass (tests/r766-floor-cost-order.test.js).
      { say: 'It takes Wall Segments, Urth Blocks and Girders by how wide your house is', ok: () => { const a = floorReqs(1, 5); const b = floorReqs(1, 9); return a.wall_segment === 5 && b.wall_segment === 9 && a.grade_aa_earth_block === 5 && a.girder === 1; } },
      { say: 'one [[item:wall_segment]] and one [[item:grade_aa_earth_block]] for each wall segment your house is wide, a [[item:girder]] for every four, and 10 units of work', ok: () => { const r = floorReqs(1, 12); return r.wall_segment === 12 && r.grade_aa_earth_block === 12 && r.girder === 3 && r.construction_tool === 10; } },
      { say: 'The third floor takes 2 Urth Blocks a segment, a Girder more for every eight, and 15 units of work', ok: () => { const r = floorReqs(2, 16); return r.grade_aa_earth_block === 32 && r.girder === 6 && r.construction_tool === 15; } },
      { say: 'A house costs the same whichever you build first', ok: () => {
        let a = 0;
        let b = 0;
        for (let w = 5; w < 18; w += 1) { a += wallExpandItems(3, w).wall_segment; b += wallExpandItems(1, w).wall_segment; }
        return 2 * 5 + a === b + 2 * 18 && floorReqs(1, 18).wall_segment === 18;
      } },
      { say: 'Un-expanding gives back what that wall segment cost, its share of the upper floors too', ok: () => {
        const ground = createHomeDecorState({ wallSegments: 12 });
        const fs = createFloorsState({ upper: [{}, {}], links: [], built: [{ price: 'glitch', inner: 10 }, { price: 'glitch', inner: 10 }] }, ground);
        const back = quoteHouseUnexpand(fs, ground).items;
        return back.wall_segment === 3 && back.grade_aa_earth_block === 3;
      } },
      { say: 'A floor built when floors cost 100 Planks gives back its share of those Planks', ok: () => {
        const ground = createHomeDecorState({ wallSegments: 12 });
        const fs = createFloorsState({ upper: [{}, {}], links: [] }, ground);
        const back = quoteHouseUnexpand(fs, ground).items;
        return back.plank === 20 && !back.grade_aa_earth_block;
      } },
      // The Furniture Store has no store page (sellers finds none): its own offers, and the button Decorate shows.
      { say: `Buy one for ${doorPrice().toLocaleString('en-US')} currants at the Furniture Store`, ok: () => doorPrice() > 0 && says('js/features/homes-feature.js', 'footActions:', "{ label: 'Furniture Store'", 'offers: [...FURNITURE_STORE.offers') },
      { say: 'from 8 [[item:wood_post|Wood Posts]], 16 [[item:board|Boards]] and 20 [[item:snail|Snails]]', ok: () => {
        const q = Object.fromEntries((doorRecipe()?.inputs || []).map((i) => [i.classTsid, i.qty]));
        return q.wood_post === 8 && q.board === 16 && q.snail === 20 && Object.keys(q).length === 3;
      } },
      { say: 'The recipe needs', ok: () => { const r = doorRecipe(); return r?.tool === 'construction_tool' && ['engineering_1', 'furnituremaking_2'].every((s) => r.skills.includes(s)); } },
      { say: 'set the Door down on your top floor', ok: () => says('js/home-floors.js', "notTop: 'A Door can only go on the top floor of your house.'") },
      { say: 'a Door down stands in the same place on the new floor', ok: () => says('js/home-floors.js', "'down' door is made at the same x on the new floor") },
      { say: 'up to 3 floors', ok: () => MAX_FLOORS === 3 },
      // G1242 (#634): home-floors.js slideDoor / noteDoorMoved, as tests/g1242-door-slide.test.js runs them.
      { say: 'drag a placed Door left or right along its own floor', ok: () => { const r = doorSlide(); return r.slid && r.sameY && r.onItsFloor; } },
      { say: 'in Decoration Mode or by dragging it in your house', ok: () => says('js/features/homes-feature.js', 'isDoor ? slideDoor(floors, decor,', 'Your furniture outside Decorate (register G369)') },
      { say: 'It stays inside the walls and never goes up, down or to another floor', ok: () => { const r = doorSlide(); return r.insideWalls && r.sameY && r.onItsFloor && says('js/home-floors.js', 'inside the walls (the same clamp as any piece)'); } },
      { say: 'Each Door of a pair keeps its own spot', ok: () => { const r = doorSlide(); return r.upMoved && r.downStayed; } },
      { say: 'going through one lands you at the other, wherever it stands', ok: () => { const r = doorSlide(); return r.upLandsAtDown && r.downLandsAtUp; } },
      { say: 'You can only pick a Door back up before its project starts', ok: () => {
        const fs = { upper: [{}], links: [{ floor: 0, upX: 0, downX: 0, up: 1, down: 2 }], pending: { floor: 1, id: 3 } };
        return doorLiftCheck(fs, 1, 3).ok && !doorLiftCheck(fs, 1, 3, { inProgress: true }).ok && !doorLiftCheck(fs, 0, 1).ok && !doorLiftCheck(fs, 1, 2).ok
          && !doorSlide().liftAfter;
      } },
      { say: 'one [[item:wall_segment]] per floor', ok: () => [1, 2, 3].every((n) => wallExpandItems(n, 6).wall_segment === n) },
      { say: 'On two floors it also takes an', ok: () => wallExpandItems(2, 5).grade_aa_earth_block === 1 && !wallExpandItems(1, 5).grade_aa_earth_block },
      { say: 'on three floors, 3 of them', ok: () => wallExpandItems(3, 5).grade_aa_earth_block === 3 },
      { say: 'Every fourth segment on more than one floor', ok: () => wallExpandItems(2, 3).girder === 1 && !wallExpandItems(2, 4).girder && wallExpandItems(3, 3).girder >= 2 && !wallExpandItems(1, 3).girder },
    ],
  },

  /*
   * 5. Learning time. Glitch: players/inc_skills.js skills_get_learning_time_modifier 1792-1810
   * (config.skill_learning_modifier_step 0.05: 15% for the first skill, else 1.05 to the power of the
   * skills known and queued past brain capacity), skills_increase_brain_capacity 1893-1931,
   * get_skill_info 1852-1886 (favor buys 10, 7 or 5 seconds a point by the Giant's place),
   * skills_start_acceleration 957-999 (at most half the time left), emblem_base (1,000 favor);
   * inc_imagination.js brain_capacity cards. The remake: js/imagination-effects.js 225-259,
   * js/imagination.js (capacity 20 to 60, cards of 1, 3 or 5), js/better-learning.js (G62, the
   * remake's own return of the 2011 skills), js/shrines.js, js/skills.js maxStudyAcceleration.
   */
  {
    slug: 'learning-time',
    question: 'Why does learning a skill take so long?',
    short: 'Learning time',
    answer: 'Once you know more skills than your brain capacity, which starts at 20, each skill past it makes the next one take 5% longer, and that adds up.',
    icon: 'imagination:brain_capacity',
    words: 'learning skill skills slow slower slowly long longer takes time learn faster brain capacity why',
    queries: ['skill slow', 'learning takes long', 'why learning slow', 'learn faster', 'brain capacity slow'],
    parts: [
      { h: 'How it works', list: [
        'Your very first skill takes only 15% of its usual time.',
        'Skills you know and the one you are learning count against your brain capacity of 20.',
        'Past it, the time grows by 5% for each skill over, on top of the last: 10 over is about 63% longer.',
      ] },
      { h: 'How to learn faster', list: [
        'Raise your capacity with [[imagination:brain_capacity|Brain Capacity]] cards: each adds 1, 3 or 5, up to 60. They join your Imagination hand after the [[achievements:first_eleven_skills]] achievement.',
        'Learn [[skills:betterlearning_1]] to [[skills:betterlearning_5]]: the ranks take 2%, 5%, 8%, 12% and then 20% off every skill you learn after them.',
        'Learning Speed cards take time off every skill of one kind.',
        "Spend favor at a Giant's shrine while you learn: each point takes 10 seconds off with the skill's main Giant, 7 with its second Giant and 5 with any other. One spend cuts at most half the time left. An emblem spends as 1,000 favor.",
      ] },
    ],
    covers: () => ['imagination:brain_capacity', 'skills:betterlearning_1', 'skills:betterlearning_2', 'skills:betterlearning_3', 'skills:betterlearning_4', 'skills:betterlearning_5'],
    facts: [
      { say: 'which starts at 20', ok: () => BRAIN_CAPACITY_DEFAULT === 20 },
      { say: '5% longer', ok: () => near(learningTimeModifier(21, 20), 1.05) && learningTimeModifier(20, 20) === 1 },
      { say: '15% of its usual time', ok: () => learningTimeModifier(0, 20) === 0.15 },
      { say: 'brain capacity of 20', ok: () => BRAIN_CAPACITY_DEFAULT === 20 },
      { say: 'the time grows by 5% for each skill over', ok: () => near(learningTimeModifier(22, 20), 1.05 ** 2) },
      { say: '10 over is about 63% longer', ok: () => Math.round((learningTimeModifier(30, 20) - 1) * 100) === 63 },
      { say: 'each adds 1, 3 or 5, up to 60', ok: () => BRAIN_CAPACITY_AMOUNTS.join() === '1,3,5' && BRAIN_CAPACITY_LIMIT === 60 },
      { say: 'They join your Imagination hand after the', ok: () => readImaginationCard().includes('"achievement_id": "first_eleven_skills"') },
      { say: 'take 2%, 5%, 8%, 12% and then 20%', ok: () => Object.values(BETTER_LEARNING_DISCOUNTS).join() === '0.02,0.05,0.08,0.12,0.2' },
      { say: 'Learning Speed cards take time off every skill of one kind', ok: () => says('js/imagination-effects.js', 'then the category reduction (100 - percent) / 100') },
      { say: "each point takes 10 seconds off with the skill's main Giant, 7 with its second Giant and 5 with any other", ok: () => FAVOR_STUDY_SECONDS.p === 10 && FAVOR_STUDY_SECONDS.s === 7 && FAVOR_STUDY_SECONDS.u === 5 },
      { say: 'cuts at most half the time left', ok: () => says('js/skills.js', 'return Math.max(0, Math.round(unacceleratedSeconds / 2));') },
      { say: 'An emblem spends as 1,000 favor', ok: () => EMBLEM_SPEND_FAVOR === 1000 },
    ],
  },

  /*
   * Community Machine Rooms (Global chat 2026-12-23, Austin's pick A on Explainer dec-23-morning-calls): which
   * streets have one was only on the Map. The machines: js/machine-rooms.js MACHINE_ROOM_LAYOUTS; the bonus:
   * its ALTAR_BONUS_TABLES (the sign's "+5%" is a drop table on two recipes, not a multiplier).
   */
  {
    slug: 'community-machine-rooms',
    question: 'Where are the Community Machine Rooms?',
    short: 'Community Machine Rooms',
    answer: 'There are three, each behind a door on a street: [[streets:otterlane]] in Groddle Meadow, [[streets:middle-valley-clearing]] in Groddle Forest and [[streets:canary-send]] in Besara. Anyone can use the machines inside.',
    icon: 'item:blockmaker',
    words: 'community machine room machine rooms public machines machine shop shared machines fuelmaker blockmaker woodworker metal machine make boards urth blocks fuel cells where which street streets',
    queries: ['community machine room', 'machine room', 'machine rooms', 'public machines'],
    parts: [
      { h: 'Where they are, and what each one has', list: [
        '[[streets:meadow-community-machine-room]], from [[streets:otterlane]]: two [[item:blockmaker|Blockmakers]], a [[item:fuelmaker]], a [[item:woodworker]] and a [[item:metalmaker]].',
        '[[streets:forest-community-machine-room]], from [[streets:middle-valley-clearing]]: two [[item:fuelmaker|Fuelmakers]], a [[item:blockmaker]], a [[item:metalmaker]] and a [[item:woodworker]].',
        '[[streets:besara-community-machine-room]], from [[streets:canary-send]]: a [[item:fuelmaker]], a [[item:blockmaker]], a [[item:metalmaker]] and a [[item:woodworker]].',
      ] },
      { h: 'Using the machines', list: [
        'You need the skill for a machine: [[skills:fuelmaking_1]], [[skills:blockmaking_1]], [[skills:woodworking_1]] or [[skills:metalwork_1]].',
        'The machines stay where they are. You can use and refuel them, but not pick them up or take them apart.',
        'They run on [[item:fuel_cell|Fuel Cells]]. Online everyone shares the same tank, so a refill helps the next player too.',
      ] },
      { h: 'The +5% on the sign', p: [
        'Each time you finish making Fuel Cells or Urth Blocks in one of these rooms you get a little extra: some mood, energy or iMG, or an item or two. Other recipes get no bonus.',
      ] },
      { h: 'Group halls', p: [
        "A finished group hall has a Community Machine Room of its own, for the group's members. See [[how:build-a-group-hall]].",
      ] },
    ],
    covers: () => ['streets:meadow-community-machine-room', 'streets:forest-community-machine-room', 'streets:besara-community-machine-room'],
    facts: [
      { say: 'There are three', ok: () => Object.keys(MACHINE_ROOM_LAYOUTS).length === 3 },
      { say: 'each behind a door on a street', ok: (d) => MACHINE_ROOM_DOORS.every(([door, room]) => {
        const [a, b] = [d.entries.get(`streets:${door}`)?.street?.tsid, d.entries.get(`streets:${room}`)?.street?.tsid];
        const file = (t) => readFileSync(join(PUB, `assets/streets/${t}.json`), 'utf8');
        return Boolean(MACHINE_ROOM_LAYOUTS[b]) && file(a).includes(b);
      }) },
      { say: 'two [[item:blockmaker|Blockmakers]], a [[item:fuelmaker]], a [[item:woodworker]] and a [[item:metalmaker]]', ok: () => machinesIn('GCR101Q98A12EHH') === 'blockmaker blockmaker fuelmaker metalmaker woodworker' },
      { say: 'two [[item:fuelmaker|Fuelmakers]], a [[item:blockmaker]], a [[item:metalmaker]] and a [[item:woodworker]]', ok: () => machinesIn('GIF16EM56A12FSB') === 'blockmaker fuelmaker fuelmaker metalmaker woodworker' },
      { say: 'a [[item:fuelmaker]], a [[item:blockmaker]], a [[item:metalmaker]] and a [[item:woodworker]]', ok: () => machinesIn('GA9MU59GB792T80') === 'blockmaker fuelmaker metalmaker woodworker' },
      { say: 'You need the skill for a machine', ok: () => Object.values(MACHINE_SKILLS).sort().join() === 'blockmaking_1,fuelmaking_1,metalwork_1,woodworking_1' },
      { say: 'but not pick them up or take them apart', ok: () => says('js/features/machine-rooms-feature.js', 'nobody can pick them up or take them apart') },
      { say: 'Online everyone shares the same tank', ok: () => says('js/features/machine-rooms-feature.js', 'multiplayer shared-state for fixed room machines') },
      { say: 'making Fuel Cells or Urth Blocks', ok: () => altarBonusTable('fuelmaker', 192) === 'crafting_altar_bonus_rewards_fuel' && altarBonusTable('blockmaker', 190) === 'crafting_altar_bonus_rewards_grade_aa_block' },
    ],
  },

  /*
   * 6. Finding things. The remake's own pages (#668): the search (public/encyclopedia/search-core.js:
   * plurals folded, one typo allowed when nothing matches as typed, the "Streets with…" lists first
   * among equals) and the lists (tools/encyclopedia/street-lists.mjs). Glitch had no encyclopedia.
   */
  {
    slug: 'find-things',
    question: 'How do I find a particular resource or animal?',
    short: 'Finding things',
    answer: 'Search for it by name: the Streets with… list for it comes first, then every street whose page names it.',
    icon: 'animals:npc_salmon',
    words: 'find finding resource resources animal animals locate location where is particular',
    queries: ['find a resource', 'where animals', 'find animal', 'locate resource'],
    parts: [
      { h: 'Step by step', steps: [
        'Type its name in the [[page:encyclopedia/|Encyclopedia search]], for example [[search:salmon|salmon]] or [[search:metal rock|metal rock]]. Plurals work, and one typo is fine.',
        'Open its Streets with… list, such as the [[list:salmon|salmon list]] or the [[list:metal-rock|Metal Rock list]]: every street that has it, by region, with how many when a street has more than one. A tree’s list says how many stand on each today.',
        'Pick a street near you. Each street page shows what lives and grows there, and the other lists it is on.',
      ] },
      { h: 'Other ways in', list: [
        'Browse [[page:encyclopedia/streets/with/|every Streets with… list]]: gardens, shrines, vendors, subway stations, rocks, trees, animals and more.',
        'An animal or item page says where to find it and what gives it, such as [[animals:npc_salmon]] and [[item:metal_rock]].',
        'The [[page:encyclopedia/subway/|subway map]] shows the street each station comes up on.',
      ] },
    ],
    covers: () => ['page:encyclopedia/streets/with/'],
    facts: [
      { say: 'Plurals work, and one typo is fine', ok: () => says('encyclopedia/search-core.js', 'so a plural finds the singular and back', 'One typo (a letter missing, extra, changed or two swapped) is allowed') },
      { say: 'the Streets with… list for it comes first', ok: () => says('encyclopedia/search-core.js', 'ties put the "Streets with…" lists first') },
      { say: 'with how many when a street has more than one', ok: () => says('../tools/encyclopedia/street-lists.mjs', "A number after a street is how many it has.") },
      { say: 'A tree’s list says how many stand on each today', ok: () => says('../public/encyclopedia/street-live.js', '`${n} standing`') },
      { say: 'the other lists it is on', ok: () => says('../tools/encyclopedia/streets.mjs', "sub('Other streets with these'") },
    ],
  },
  /*
   * 10. Getting a home (Encyclopedia review 2026-12-10, gap 1). Glitch 2012: the Magic Rock's ticket and the Home Street
   * Selection Machine (items/homestreet_ticket.js, homestreet_ticket_dispenser.js); 2011 houses were bought with currants
   * and Your Papers (inc_pols.js). The remake: js/home-ticket.js, js/homes.js, js/quarter.js (lots and apartments),
   * js/home-tower.js, js/home-sale.js, js/home-buyback.js, js/old-house-storage.js (what a first claim brings).
   */
  {
    slug: 'get-a-home',
    question: 'How do I get a home?',
    short: 'Getting a home',
    answer: 'Your first home is free: the [[people:magic_rock]] gives you a [[item:homestreet_ticket]], and picking a street style with it makes your home street, with your house on it. A Quarter lot, an apartment, a treehouse and a Tower can come after.',
    icon: `item:${HOME_TICKET_CLASS}`,
    words: 'home house get a home first house home street ticket home street selection machine quarter lot apartment apartments tower towers buy a house sell house move house house style second home',
    queries: ['get a home', 'home street', 'apartment', 'quarter lot', 'buy a house', 'tower'],
    need: [
      'A [[item:homestreet_ticket]], free from the [[people:magic_rock]]',
      `For a Quarter lot: ${n0(lotPrice)} currants`,
      `For an apartment: ${n0(aptPrice)} currants`,
      `For a Tower: level ${TOWER_MIN_LEVEL}, ${n0(TOWER_IMG_COST)} iMG and the items [[feats:job_cult_tower|its project]] asks for`,
    ],
    parts: [
      { h: 'Your first home', steps: [
        `Play the new player tutorial. Near its end the [[people:magic_rock]] hands you a [[item:homestreet_ticket]], and the [[item:homestreet_ticket_dispenser|Home Street Selection Machine]] offers ${orList(HOME_MACHINE.styles.map((k) => HOME_STYLES[k].label))} style.`,
        'Skipped the tutorial? Open the Home window with Shift+H. The rock gives you the ticket there, and the window works as the machine.',
        'Pick a style. The ticket is used up and you are taken to your new home street, with your house on it.',
        'It costs nothing: no currants and no papers. You can have one home street, and it cannot be sold.',
      ] },
      { h: 'Making it yours', list: [
        `Change Style in the Home window changes your street's look for 10 iMG per level of yours (at least ${styleSwitchCost(1)}). Your house is separate.`,
        `Click your house and choose Customize to pick one of the ${words[HOUSE_STYLE_IDS.length]} house styles and its parts. Every house style is free.`,
        'For more room inside, see [[how:house-floors]]. For people dropping by, see [[how:get-visitors]].',
      ] },
      { h: 'A Quarter lot', steps: [
        'Have your home street and finish the tutorial first.',
        `Go to ${quarterWhere(lotQuarters)} and take its QUARTER signpost to the blocks of lots.`,
        `Click a lot that is for sale and choose Buy this lot, for ${n0(lotPrice)} currants.`,
        'A lot is not a second house: its front leads to your home street, and your house shows on it.',
      ] },
      { h: 'An apartment', steps: [
        `Go to ${quarterWhere(towerAptQuarters)} and ride the lift to a floor (${aptFloors.join(', and ')}, with ${words[APARTMENT_SLOTS.length]} doors on each), or climb to the door on a giant Bottletree's balcony on ${quarterWhere(singleAptQuarters)}. Each Bottletree is a building of its own, with ${words[bogAptDoors]} doors inside.`,
        `Click a door that is for sale and choose Buy this apartment, for ${n0(aptPrice)} currants.`,
        'Behind the door is a room of your own to decorate, with a balcony and a garden bed. Your furniture storage is the same as your house\'s.',
      ] },
      { h: 'A Tower', steps: [
        `Reach level ${TOWER_MIN_LEVEL}. From then the Cultivate menu has the Tower, and the rock offers the quest [[quests:build_a_tower]]. You do not need the quest to build one.`,
        `On your home street (not the back yard), open Cultivate mode with Shift+C and choose the Tower. Its plan costs ${n0(TOWER_IMG_COST)} iMG.`,
        towerLine,
        `A Tower starts with ${words[TOWER_CONFIG.START_FLOORS]} floors and grows to ${words[TOWER_CONFIG.MAX_FLOORS]}. Each new floor is a project of its own, run from its [[item:${TOWER_EXPANDER}|Workbench]]: see [[how:street-projects]].`,
        `Its ${words[Object.keys(TOWER_STYLES).length]} styles are all free. You can have one Tower, and once it is built it stays.`,
      ] },
      { h: 'An estate', steps: [
        'Estates are big houses you furnish yourself, sold on Alakol Estates off [[streets:torpan-cleft]] in Alakol.',
        'A medium estate costs 120,000 currants (2100 and 2200 blocks) and a large estate costs 200,000 currants (1100 and 1200 blocks). Each counts as a house and uses an extra abode slot.',
        'Its house style cannot be changed, and selling an estate back brings back half of what you paid (50%).',
      ] },
      { h: 'A winter house', steps: [
        'Winter houses stand on the Snowfall Quarter, in the snow of Nottis. Follow its sign on [[streets:snullin-ballin]]: Model Houses has one of each to walk through, and the 1100 and 1200 blocks just past it have ten each for sale.',
        `Each costs ${n0(SNOW_HOME_POL.price)} currants. It counts as a house and uses an extra abode slot, and you furnish its rooms and yard yourself.`,
        'Pick which house yours is from its front door, as often as you like: an Igloo, a Snow Castle, a Log Cabin or a Gingerbread House. Selling it brings back half of what you paid (50%).',
      ] },
      { h: 'Good to know', list: [
        'A treehouse is a second home of its own, bought with a Groddle Gazette: see [[how:get-a-treehouse]].',
        'You can hold one Quarter lot and one apartment at the same time, and one treehouse. Two later quests, A Second Key (level 25) and Master of Many Doors (level 35), make room for up to three more homes.',
        'Your first Quarter lot or apartment comes with a cabinet and a trophy case for your house.',
        `To sell a lot, an apartment or a treehouse, click its door and choose Sell. You get back ${Math.round(SELL_BACK * 100)}% of what you paid (50% for an estate or a winter house), and one you got free brings nothing back.`,
        'What its cabinets, display boxes and floor held is packed into a [[item:bag_moving_box]] in your house.',
        'Moving house? On a free lot, apartment or treehouse of the same kind and shape as yours, choose Move here. Everything in it stays where it is. It costs the new price and 1,000 currants for the move, less what the old one would sell for.',
        'Changed your mind? Buy it back within a Groddle day (four real hours) and it is put back as it was.',
        'In Glitch a player held one home of any kind; Groddle lets you hold one of each, and more with those quests.',
        'Every price in one place: see [[how:home-costs]] and [[how:tower-costs]].',
      ] },
    ],
    covers: () => [`item:${HOME_TICKET_CLASS}`, 'item:homestreet_ticket_dispenser', 'item:bag_moving_box', `quests:${BUILD_A_TOWER.id}`, 'item:furniture_tower_chassis',
      ...QUARTERS.flatMap((q) => [`streets:${slugOf(q.parentLabel)}`, ...(q.style === 'apartment' ? [] : q.blocks.map((b) => `streets:${slugOf(blockLabel(q.name, b.x, b.y))}`))])],
    facts: [
      { say: 'Your first home is free', ok: () => says('js/home-ticket.js', 'currants and no Your Papers: that gate belonged') && says('js/homes.js', "The remake's old 1,000-currant deed is retired") },
      { say: 'Home Street Selection Machine', ok: () => HOME_MACHINE.label === 'Home Street Selection Machine' },
      { say: `offers ${orList(HOME_MACHINE.styles.map((k) => HOME_STYLES[k].label))} style`, ok: () => HOME_MACHINE.styles.join() === 'meadow,firebog,uralia' },
      { say: 'Open the Home window with Shift+H', ok: () => says('js/ui/imagination-hub.js', 'Shift+H opens the Home window from anywhere') },
      { say: 'The rock gives you the ticket there', ok: () => says('js/home-ticket.js', 'gets the same free ticket from the rock the first') },
      { say: 'The ticket is used up', ok: () => says('js/home-ticket.js', 'removeItem(inv, HOME_TICKET_CLASS, 1);') },
      { say: 'You can have one home street, and it cannot be sold', ok: () => !HOME_SALE_KINDS.includes('home') && says('js/homes.js', "if (home.owned) return { ok: false, reason: 'already_owned' };") },
      { say: `10 iMG per level of yours (at least ${styleSwitchCost(1)})`, ok: () => styleSwitchCost(1) === 40 && styleSwitchCost(4) === 40 && styleSwitchCost(7) === 70 && styleSwitchCost(30) === 300 },
      { say: 'Your house is separate', ok: () => STYLE_TEXT.houseNote === 'Change Style changes your street. Your house is separate.' },
      { say: 'choose Customize', ok: () => says('js/features/homes-feature.js', "picked and customized with the house's Customize verb") },
      { say: `the ${words[HOUSE_STYLE_IDS.length]} house styles`, ok: () => HOUSE_STYLE_IDS.length === 10 },
      { say: 'Every house style is free', ok: () => says('js/home-house.js', 'house and part is free, as Tower styles are') },
      { say: 'Have your home street and finish the tutorial first', ok: () => QUARTER_TEXT.noHome === 'You need a home street first.' && /finish the tutorial/.test(QUARTER_TEXT.newxp) },
      { say: quarterWhere(lotQuarters), ok: () => lotQuarters.length === 3 && lotQuarters.every((q) => q.hubName && q.parentLabel) },
      { say: 'QUARTER signpost', ok: () => says('js/quarter.js', "export const QUARTER_PARENT_SIGN_ID = 'signpost_quarter';") },
      { say: 'Buy this lot', ok: () => QUARTER_TEXT.claimVerb === 'Buy this lot' },
      { say: `${n0(lotPrice)} currants`, ok: () => lotPrice === 4000 },
      { say: 'its front leads to your home street, and your house shows on it', ok: () => says('js/quarter.js', "A claimed lot leads to its owner's home street through the visit") && /shows on this lot and on your home street/.test(QUARTER_TEXT.houseTip) },
      { say: quarterWhere(towerAptQuarters), ok: () => towerAptQuarters.length === 3 },
      { say: aptFloors.join(', and '), ok: () => towerAptQuarters.every((q) => q.blocks.length >= 3) },
      { say: quarterWhere(singleAptQuarters), ok: () => singleAptQuarters.length === 4 && singleAptQuarters.every((q) => q.blocks[0].spots.length === 10) },
      { say: `${words[APARTMENT_SLOTS.length]} doors on each`, ok: () => APARTMENT_SLOTS.length === 8 },
      { say: 'Buy this apartment', ok: () => APARTMENT_TEXT.claimVerb === 'Buy this apartment' },
      { say: `${n0(aptPrice)} currants`, ok: () => aptPrice === 1500 },
      { say: 'with a balcony and a garden bed', ok: () => says('js/home-cultivation.js', 'export const BALCONY_BED = Object.freeze({') },
      { say: `level ${TOWER_MIN_LEVEL}`, ok: () => TOWER_MIN_LEVEL === 18 },
      { say: 'and the rock offers the quest', ok: () => BUILD_A_TOWER.giver === 'magic_rock' && towerQuestLevel() === TOWER_MIN_LEVEL && says('js/quest-offers.js', 'if (not ? level > Number(p.value) : level < Number(p.value)) return { ok: false, missing: p };') },
      { say: 'You do not need the quest to build one.', ok: () => !readFileSync(join(PUB, 'js/home-cultivation.js'), 'utf8').includes(BUILD_A_TOWER.id) && says('js/home-cultivation.js', 'if (level < def.minLevel) reason = `Requires level ${def.minLevel}.`;') },
      { say: '(not the back yard)', ok: () => says('js/home-cultivation.js', 'no Tower choice once one is cultivated or built, and none off the street') },
      { say: `${n0(TOWER_IMG_COST)} iMG`, ok: () => TOWER_IMG_COST === 20_000 },
      { say: towerLine, ok: () => TOWER_JOBS.job_cult_tower.requirements.length === 7 },
      { say: `starts with ${words[TOWER_CONFIG.START_FLOORS]} floors and grows to ${words[TOWER_CONFIG.MAX_FLOORS]}`, ok: () => TOWER_CONFIG.START_FLOORS === 2 && TOWER_CONFIG.MAX_FLOORS === 9 },
      { say: 'Workbench', ok: () => says('js/home-tower.js', 'the Workbench that runs a floor project') },
      { say: `Its ${words[Object.keys(TOWER_STYLES).length]} styles are all free`, ok: () => Object.keys(TOWER_STYLES).length === 6 },
      { say: 'once it is built it stays', ok: () => says('js/home-cultivation.js', "You can't place any more of those.") && (says('js/home-cultivation.js', 'Your Tower is built; it stays.') || says('js/features/homes-feature.js', 'Your Tower is built; it stays.')) },
      { say: `the new price and ${n0(MOVING_FEE)} currants for the move, less what the old one would sell for`, ok: () => MOVING_FEE === 1000 },
      { say: 'choose Move here', ok: () => says('js/home-move.js', "`Move here from ${from}` : 'Move here'") && moveCost(1500, 1500) === 1300 },
      { say: 'one Quarter lot and one apartment at the same time, and one treehouse', ok: () => HOME_KINDS.join() === 'lot,apartment' && says('js/quarter.js', 'One of each kind (Austin 2026-11-30)') && says('js/features/treehouse-feature.js', "'have'") },
      { say: 'A Second Key (level 25) and Master of Many Doors (level 35), make room for up to three more homes', ok: () => ABODE_DEED_TIERS.map((t) => `${t.title} ${t.minLevel}`).join() === 'A Second Key 25,Master of Many Doors 35' && ABODE_DEED_TIERS.reduce((n, t) => n + t.slots, 0) === 3 },
      { say: 'comes with a cabinet and a trophy case', ok: () => Object.values(HOUSE_FURNISHINGS).every((f) => f.length === 2 && f.some((c) => c.startsWith('bag_cabinet_')) && f.some((c) => c.startsWith('bag_trophycase_'))) },
      { say: `${Math.round(SELL_BACK * 100)}% of what you paid`, ok: () => SELL_BACK === 0.8 && sellBack(1500) === 1200 && sellBack(200000, 'model') === 100000 && sellBack(120000, 'model') === 60000 && HOME_SALE_KINDS.filter((k) => k !== 'model').join() === 'apartment,treehouse,lot' && modelHomesOpen },
      { say: '120,000 currants (2100 and 2200 blocks) and a large estate costs 200,000 currants (1100 and 1200 blocks)', ok: () => {
        const am = QUARTERS.find((q) => q.id === 'AM');
        return am?.blocks.map((b) => `${b.x}${b.y}00:${b.pol.price}`).join() === '1100:200000,1200:200000,2100:120000,2200:120000';
      } },
      { say: 'Each costs 120,000 currants', ok: () => SNOW_HOME_POL.price === 120000 },
      { say: '(50% for an estate or a winter house)', ok: () => sellBack(200000, 'model') === 100000 && sellBack(SNOW_HOME_POL.price, 'model') === SNOW_HOME_POL.price / 2 },
      { say: 'the 1100 and 1200 blocks just past it have ten each for sale', ok: () => { const q = QUARTERS.find((x) => x.id === 'SF'); return q?.blocks.map((b) => `${b.x}${b.y}00`).join() === '1100,1200' && q.blocks.every((b) => b.nums.length === 10); } },
      { say: 'half of what you paid (50%)', ok: () => sellBack(200000, 'model') === 100000 && sellBack(120000, 'model') === 60000 },
      { say: 'choose Sell', ok: () => [QUARTER_TEXT.sellVerb, APARTMENT_TEXT.sellVerb].every((v) => v.startsWith('Sell ')) },
      { say: 'one you got free brings nothing back', ok: () => QUARTER_TEXT.sellTip(0).includes('brings nothing back') },
      { say: 'is packed into a', ok: () => says('js/home-sale.js', 'What your cabinets, display boxes and floor hold is packed into a Moving Box in your house.') },
      { say: 'within a Groddle day (four real hours)', ok: () => HOME_BUYBACK_MS === 4 * 3600 * 1000 },
      { say: 'In Glitch a player held one home of any kind', ok: () => says('js/quarter.js', 'one Quarter lot across every block of every quarter and one apartment') },
    ],
  },
  /*
   * 11. Street projects (Encyclopedia review 2026-12-10, gap 2). Glitch: quests/job_*.js, the Street Spirit's project
   * verbs and the job bubble (JobIndicator); amounts sized for a whole server. The remake: js/street-jobs.js (phases,
   * shares, rewards), js/street-jobs-solo.js (solo amounts), js/street-jobs-mp.js (online), js/projects-tracker.js
   * (the Projects panel), js/job-indicator.js (the bubble), js/open-roads.js (closed roads), tools/encyclopedia/feats.mjs
   * (a page per phase, and the home projects' pages).
   */
  {
    slug: 'street-projects',
    question: 'How do street projects work?',
    short: 'Street projects',
    answer: 'A street project builds a new street: a Street Spirit offers it, everyone brings the items and does the work each phase asks for, and when the last phase is done the road to the new street opens.',
    icon: 'item:street_spirit',
    words: 'street project projects street projects job jobs build a street phase phases donate contribute project available projects panel closed road unbuilt street under construction restore project tower floor',
    queries: ['street projects', 'street project', 'projects', 'under construction'],
    need: [
      'The items a phase asks for, such as [[item:plank|planks]] or [[item:earth]]',
      'The tools its work needs, such as a [[item:shovel]], a [[item:hatchet]] or a [[item:construction_tool]], and energy for each go',
      'Sometimes a skill for the work',
    ],
    parts: [
      { h: 'Finding one', steps: [
        'Look for a [[item:street_spirit]] with a "Project available" bubble over it. A street with no Street Spirit has a Job Board instead.',
        'Click the bubble to see the project: its phases, what each asks for, and how far along it is.',
        'Press P to open the Projects panel. It lists every street you have helped build, and Roads to a region shows which projects open the way to a region you cannot walk to yet.',
      ] },
      { h: 'Helping build it', steps: [
        `A project has up to ${words[maxPhases]} phases, done in order. Each phase asks for items, sometimes currants, and work done with a tool.`,
        'Give items or currants from the project window. Work goes one go at a time, and each go costs energy and wears your tool.',
        'Some work needs a skill. Without the skill or a working tool, the window tells you which one is missing.',
        'Within a phase some steps open only after the earlier ones are done.',
        `The next phase can wait a while after the one before. Most wait ${usualWait} minutes, and the bubble shows the time left.`,
      ] },
      { h: 'Rewards', list: [
        'Everyone who worked on a phase shares its rewards, by how much they put in.',
        'The top contributors also split extra rewards, and get a roll for a prize such as a piece of a [[item:trophy_street_creator_wood_piece1|Street Creator trophy]].',
        'When the street is built, everyone who helped gets a [[item:teleportation_script_imbued|Teleportation Script]] to it.',
        'Working on many different phases earns achievements, starting with [[achievements:interested_party]].',
        'Each phase has a page of its own in [[page:encyclopedia/feats/|Feats and street projects]], with what it asks for and the streets it builds.',
      ] },
      { h: 'Amounts and time', list: [
        `Online, the amounts are 1/${SOLO_DIVISOR} of the original totals, shared by everyone on the street. Playing solo, streets near the start ask even less, down to 1/${SOLO_CURVE[0].divisor}.`,
        `Street projects have no time limit. A street that has just finished one offers no new project for ${STREET_JOB_COOLDOWN_MS / 60000} minutes.`,
        'Playing solo, you can Hire a hand with currants for work you cannot do yourself.',
        'In Glitch the totals were sized for a whole server of players, which is why Groddle divides them.',
      ] },
      { h: 'Closed roads', list: [
        'A street whose project is not finished has its road closed. On the region map it is a blue road with a sign at its middle, and you cannot teleport there.',
        'When the project is done, everyone is told the road is open.',
        'A street you have stood on stays open for you, even before it is built.',
        'Home quarters and treehouse quarters off an unbuilt street stay closed with it.',
      ] },
      { h: 'Projects at home', list: [
        `Everything you cultivate wears out in time, and then a Restore project brings it back. Each of the ${words[homeRestores.length] || homeRestores.length} kinds has its own page, such as [[feats:job_cult_patch_2]] and [[feats:job_cult_metal_rock_2]].`,
        'Your Tower is built by a project, [[feats:job_cult_tower]], and each floor after the second is another, from [[feats:job_tower_floor_3]] to [[feats:job_tower_floor_9]].',
        'Home projects ask for the original amounts. For a Tower, see [[how:get-a-home]]. For a group\'s own hall, see [[how:build-a-group-hall]].',
      ] },
    ],
    covers: (d) => [...d.entries.values()].filter((e) => e.section === 'feats' && !e.feat && !e.epicOf).map((e) => e.key),
    facts: [
      { say: '"Project available" bubble', ok: () => says('js/job-indicator.js', "available: 'Project available',") },
      { say: 'has a Job Board instead', ok: () => says('js/features/street-jobs-feature.js', "const BOARD_CLASS = 'street_job_board';") },
      { say: 'Press P to open the Projects panel', ok: () => says('js/client-hotkeys.js', "['Projects', [['P']]],") },
      { say: 'It lists every street you have helped build', ok: () => PROJECTS_TEXT.empty.includes('every street you help build shows up here') },
      { say: 'Roads to a region', ok: () => PROJECTS_TEXT.aheadTitle === 'Roads to a region' },
      { say: `up to ${words[maxPhases]} phases`, ok: () => maxPhases === 4 },
      { say: 'each go costs energy and wears your tool', ok: () => Object.values(SJ.classes).filter((c) => !c.excluded).flatMap((c) => c.requirements || []).filter((r) => r.type === 'work').every((r) => r.energy > 0 && r.wear >= 0) },
      { say: 'the window tells you which one is missing', ok: () => says('js/street-jobs.js', "You don't know ${skillName(req.skill)}.") },
      { say: 'open only after the earlier ones are done', ok: () => says('js/street-jobs.js', "'Finish the earlier steps first.'") },
      { say: `Most wait ${usualWait} minutes`, ok: () => usualWait === 20 },
      { say: 'the bubble shows the time left', ok: () => says('js/job-indicator.js', "untilNext: 'until next phase',") },
      { say: 'by how much they put in', ok: () => says('js/street-jobs.js', 'const mult = (share / divisor) * wearMultiplier;') },
      { say: 'The top contributors also split extra rewards', ok: () => says('js/street-jobs.js', 'The top ${pct}% of players${floor} will also split: ') && TROPHY_FAMILIES.includes('wood') },
      { say: 'everyone who helped gets a', ok: () => says('js/features/street-jobs-feature.js', 'teleportationFeature.grantScript(engine, arrivalFor(job));') },
      { say: 'starting with [[achievements:interested_party]]', ok: () => CONTRIBUTION_BADGES[0][0] === 'interested_party' },
      { say: `1/${SOLO_DIVISOR} of the original totals, shared by everyone on the street`, ok: () => SOLO_DIVISOR === 50 && MP_TEXT.note === 'Amounts are 1/50 of the original totals, shared by everyone on this street.' },
      { say: `down to 1/${SOLO_CURVE[0].divisor}`, ok: () => SOLO_CURVE[0].divisor === 500 && SOLO_PANEL_LINE.includes('down to 1/500 near the start') },
      { say: 'Street projects have no time limit', ok: () => sjJobs.every((j) => !j.duration) },
      { say: `${STREET_JOB_COOLDOWN_MS / 60000} minutes`, ok: () => STREET_JOB_COOLDOWN_MS === 30 * 60 * 1000 },
      { say: 'Hire a hand with currants', ok: () => says('js/features/street-jobs-feature.js', 'Hire a hand\n * is solo only') && says('js/street-jobs.js', "'You can do this work yourself.'") },
      { say: 'a blue road with a sign at its middle', ok: () => says('../tools/encyclopedia/map.mjs', 'A blue road with a sign at its middle is a street a new world keeps closed') },
      { say: 'you cannot teleport there', ok: () => says('js/street-jobs.js', "so you can't teleport there yet.") },
      { say: 'everyone is told the road is open', ok: () => says('js/street-jobs.js', 'The road to ${to} is open!') },
      { say: 'stays open for you, even before it is built', ok: () => PROJECTS_TEXT.keptForYou.startsWith('Its road is open for you because you have been there.') },
      { say: 'stay closed with it', ok: () => says('js/home-quarter-road.js', "A home quarter closes with its parent street's project") },
      { say: `Each of the ${words[homeRestores.length] || homeRestores.length} kinds`, ok: () => homeRestores.length === 16 },
      { say: 'each floor after the second is another', ok: () => TOWER_CONFIG.START_FLOORS === 2 && Object.keys(TOWER_JOBS).filter((k) => k.startsWith('job_tower_floor_')).length === TOWER_CONFIG.MAX_FLOORS - 2 },
      { say: 'Home projects ask for the original amounts', ok: () => says('../tools/build-realtime-projects.mjs', 'divisor 1 (the source amounts, as solo\'s homes-feature restoreJob)') },
    ],
  },
  /*
   * 12. Getting around (Encyclopedia review 2026-12-10, gap 5; owe#128's GPS tip). Glitch: the map's Set as Destination
   * (apiFindGlobalPathX), players/inc_teleportation.js, the subway (items/subway_gate.js), locked project roads
   * (locations/inc_jobs.js). The remake: js/map-routes.js and js/street-graph.js (the GPS), js/teleportation.js,
   * js/subway.js, js/open-roads.js (which roads are open).
   */
  {
    slug: 'get-around',
    question: 'How do I get around?',
    short: 'Getting around',
    answer: 'Walk the signposts with the map\'s GPS (Set as Destination), ride the subway between regions, or teleport once you learn Teleportation.',
    icon: 'item:teleportation_script',
    words: 'get around travel gps set as destination route map world map teleport teleporting teleport point teleportation script subway train fare papers closed road can not reach region',
    queries: ['gps', 'set as destination', 'teleport', 'subway', 'get around'],
    need: [
      `For the subway: [[item:your_papers]], and ${FARE} currants a ride`,
      'To teleport: [[skills:teleportation_1]], and energy for each jump',
      'Or a [[item:teleportation_script]], for one trip',
    ],
    parts: [
      { h: 'The map and its GPS', steps: [
        'Press M (or G) for the map of the world, and Shift+M for the map of the street you are on.',
        'Click a street on the map and choose Set as Destination. A yellow path and a "To:" line with the next street guide you there, sign by sign.',
        'The path is the shortest over open roads. It takes the subway only when that is quicker, and says "No road there yet" when no open road reaches the street.',
        'You can also Set as Destination from a friend\'s name in your buddy list, to walk to where they are.',
      ] },
      { h: 'The subway', steps: [
        'Get [[item:your_papers]] first: without them the subway turns you away. The Bureaucratic Hall on [[streets:gregarious-grange]] gives them out.',
        `Go to one of the ${words[STATIONS.length]} stations: the [[page:encyclopedia/subway/|subway map]] shows them, each in its region.`,
        `Press A Red Button at the gate to buy a ticket, for ${FARE} currants.`,
        `Ride the ${lineName('forwards')} one way or the ${lineName('backwards')} the other, and get off when your stop comes up.`,
        'Carrying contraband gets you turned away too.',
      ] },
      { h: 'Teleporting', steps: [
        'Learn [[skills:teleportation_1]]. Each jump costs a share of your most energy: a third at Teleportation I, down to a tenth at [[skills:teleportation_5]].',
        `Set a teleport point from the Teleportation card on the map: Set this location as Teleport Point. You can keep ${words[maxTargets(['teleportation_1'])]}, ${words[maxTargets(['teleportation_2'])]} with [[skills:teleportation_2]], and ${words[maxTargets(['teleportation_3'])]} from [[skills:teleportation_3]] on.`,
        'With [[skills:teleportation_4]] you can also choose Teleport Here on the map, for any street you have been to.',
        'You cannot teleport to a street still under construction, or while a Rook attack is on you.',
      ] },
      { h: 'Teleportation Scripts', list: [
        'A script takes whoever reads it to one street, once. It needs Teleportation I and the energy, unless it is imbued: an imbued script needs neither.',
        'Write one on [[item:paper]] with a [[item:quill]]: choose Create Teleportation Script on the paper. It needs [[skills:teleportation_4]] and [[skills:penmanship_1]].',
        'Helping finish a street project gives you an imbued script to the new street.',
        'Spares: any vendor buys them and any shrine takes them. Or hand them out, as the quest [[quests:teleportation_make_and_hand_out_tp_scripts]] asks.',
      ] },
      { h: 'Streets you cannot reach yet', list: [
        'A street whose street project is not finished has its road closed, and so does anything past it. See [[how:street-projects]].',
        'Press P for the Projects panel: Roads to a region shows which projects open the way to a region, in the order to build them.',
        'A street you have stood on stays open for you.',
        'In Glitch too a street with an unfinished project was closed to everyone; a new Groddle world starts with those streets closed until its players build them.',
      ] },
    ],
    covers: () => ['item:your_papers', 'item:teleportation_script', 'item:teleportation_script_imbued', 'item:subway_map', 'skills:teleportation_1', 'skills:teleportation_4'],
    facts: [
      { say: `${FARE} currants`, ok: () => FARE === 50 },
      { say: 'Press M (or G)', ok: () => says('js/client-hotkeys.js', "['Show Map', [['M'], ['G']]],") },
      { say: 'Shift+M for the map of the street', ok: () => says('js/client-hotkeys.js', "['Street Map', [['Shift', 'M']]],") },
      { say: 'Set as Destination', ok: () => says('js/map-views.js', 'Set as Destination') },
      { say: 'A yellow path and a "To:" line', ok: () => ROUTE_COLOR_CSS === '#f0f258' && ROUTE_TEXT.to === 'To: ' && ROUTE_TEXT.next === 'Next: ' },
      { say: 'The path is the shortest over open roads', ok: () => says('js/street-graph.js', 'Shortest route over visible signposts and doors') },
      { say: 'takes the subway only when that is quicker', ok: () => says('js/street-graph.js', 'a tie walks, and a walk is the same shortest walk as before.') },
      { say: '"No road there yet"', ok: () => ROUTE_TEXT.noRoad === 'No road there yet' },
      { say: 'from a friend\'s name in your buddy list', ok: () => says('js/buddy-list.js', "verb: 'Set as Destination'") },
      { say: 'without them the subway turns you away', ok: () => SUBWAY_TEXT.refusePapers.includes('without Your Papers') },
      { say: 'The Bureaucratic Hall on', ok: () => SUBWAY_TEXT.papersAtHall === 'You can get Your Papers at the Bureaucratic Hall on Gregarious Grange.' },
      { say: `${words[STATIONS.length]} stations`, ok: () => STATIONS.length === 12 },
      { say: 'A Red Button', ok: () => SUBWAY_TEXT.gateLabel === 'A Red Button' && SUBWAY_TEXT.gateTooltip === 'Buy a ticket' },
      { say: `the ${lineName('forwards')} one way or the ${lineName('backwards')}`, ok: () => lineName('forwards') === 'Red Line' && lineName('backwards') === 'Blue Line' },
      { say: 'Carrying contraband gets you turned away', ok: () => says('js/subway.js', 'dont_get_caught buff (carrying contraband)') },
      { say: 'a third at Teleportation I, down to a tenth', ok: () => TELEPORT_ENERGY_FRACTION[1] === 0.33 && TELEPORT_ENERGY_FRACTION[5] === 0.1 },
      { say: 'Set this location as Teleport Point', ok: () => says('js/features/teleportation-feature.js', "'Set this location as Teleport Point'") && says('js/features/teleportation-feature.js', 'A Teleportation card in the Map panel') },
      { say: `You can keep ${words[maxTargets(['teleportation_1'])]}, ${words[maxTargets(['teleportation_2'])]} with`, ok: () => maxTargets(['teleportation_1']) === 1 && maxTargets(['teleportation_2']) === 2 && maxTargets(['teleportation_5']) === 3 },
      { say: `and ${words[maxTargets(['teleportation_3'])]} from`, ok: () => maxTargets(['teleportation_3']) === 3 },
      { say: 'Teleport Here on the map, for any street you have been to', ok: () => says('js/teleportation.js', "noSkill: 'You need Teleportation IV to teleport from the map.'", "unvisited: 'You need to visit this location first!'") },
      { say: 'still under construction', ok: () => says('js/street-jobs.js', "is still under construction, so you can't teleport there yet.") },
      { say: 'while a Rook attack is on you', ok: () => TELEPORT_TEXT.rooked === 'You are still under the effects of a Rook attack.' },
      { say: 'It needs Teleportation I and the energy', ok: () => TELEPORT_TEXT.scriptSkill === 'You need to know Teleportation I to use this.' && says('js/features/teleportation-feature.js', 'Imbued scripts need no skill or energy.') },
      { say: 'choose Create Teleportation Script on the paper', ok: () => says('js/features/teleportation-feature.js', "label: 'Create Teleportation Script',") },
      { say: 'It needs [[skills:teleportation_4]] and [[skills:penmanship_1]]', ok: () => says('js/teleportation.js', "if (!has(ctx.learned, 'teleportation_4')) return { ok: false, hidden: true, error: '' };", "if (!has(ctx.learned, 'penmanship_1')) return { ok: false, error: TELEPORT_TEXT.needPenmanship };") },
      { say: 'gives you an imbued script to the new street', ok: () => says('js/features/street-jobs-feature.js', 'teleportationFeature.grantScript(engine, arrivalFor(job));') },
      { say: 'any vendor buys them and any shrine takes them', ok: () => says('js/teleportation.js', '#657: any vendor buys one and any shrine takes one') },
      { say: 'and so does anything past it', ok: () => says('js/open-roads.js', 'the open world is every street the starter street reaches over those open roads') },
      { say: 'Roads to a region shows', ok: () => PROJECTS_TEXT.aheadCopy.includes('in the order you would build them') },
      { say: 'A street you have stood on stays open for you', ok: () => says('js/open-roads.js', 'a street you have stood on keeps its road open for you') },
      { say: 'In Glitch too a street with an unfinished project was closed to everyone', ok: () => says('js/open-roads.js', 'a street with a street-building project not done was locked for the whole world') },
    ],
  },
  /*
   * 13. Rook attacks (Encyclopedia review 2026-12-10, gap 4). Glitch: groups/rook_attack.js and locations/inc_rook.js, a
   * Rook every hour per region at the admin default, for crowds of players. The remake: js/rook-attack.js (once a day,
   * solo rules), js/rook-mp.js (online: the source rules, the server's rook.go), features/rook-attack-feature.js.
   */
  {
    slug: 'rook-attacks',
    question: 'What do I do in a Rook attack?',
    short: 'Rook attacks',
    answer: 'Stun the Rook with a Focusing Orb, then prime the street\'s shrine and strike it with offerings until it is driven off. Afterwards, revive the trees and animals it left rooked.',
    icon: 'item:potion_rook_balm', // the Focusing Orb's sharp render was refused (page-art plan.json); 64 css px needs one
    words: 'rook rook attack rooked attack the rook stun focusing orb shrine strike offering revive rook balm rookswort der rook iz coming',
    queries: ['rook attack', 'rook', 'rooked', 'revive rooked'],
    need: [
      'A [[item:focusing_orb]], to stun it',
      'Things to offer at the shrine: anything it takes, or an emblem of its Giant',
      'Energy, and for later a [[item:potion_rook_balm]] if you have one',
    ],
    parts: [
      { h: 'What happens', list: [
        `First a warning: "${ROOK_TEXT.herald.txt}" Then the Rook arrives over the street.`,
        `It comes only to streets with a shrine, never to homes, and never to [[places:gentle-island]] or the practice streets. It comes at most once a day (24 real hours).`,
        `Every ${ROOK_SOURCE.wingBeatS / 60} minutes it beats its wings (every ${ROOK_SOURCE.angryWingBeatS / 60} once it is angry): everyone loses energy and mood, and each tree and animal on the street has a ${ROOK_SOURCE.rookChance * 100}% chance to be rooked.`,
        'A rooked tree loses its fruit and some health. Rooked trees and animals give nothing until someone revives them.',
        'While it is there, nobody on the street can teleport or give to the shrine.',
      ] },
      { h: 'Fighting it off', steps: [
        'Choose Stun attack on your [[item:focusing_orb]] (or click the Rook). The orb gathers help as it rises, and fires at the Rook when you let it go.',
        `When its stun reaches ${n0(ROOK_SOURCE.maxStun)}, the Rook is STUNNED for ${ROOK_SOURCE.stunRecoveryS / 60} minutes: "${ROOK_TEXT.stunnedHint}"`,
        `Prime the shrine (${ROOK_SOURCE.primeMs / 1000} seconds, ${ROOK_SOURCE.primeEnergy} energy), then strike: offer it items. Each hits for a tenth of the items' base price, or ${ROOK_SOURCE.strikeEmblem} for each emblem of that shrine's Giant. The "How many?" picker starts at half your stack.`,
        `Keep at it until "${ROOK_TEXT.defeated.txt}" Everyone who helped gets iMG for the damage they did, and those who watched get some too.`,
        `Imbibe an [[item:essence_of_rookswort]] first for ${ROOK_SOURCE.armorS / 60} minutes of Rook Armor: you lose less energy and mood in the fight.`,
      ] },
      { h: 'Afterwards', list: [
        `Revive a rooked tree or animal by choosing Revive: ${ROOK_SOURCE.reviveMs / 1000} seconds and ${ROOK_SOURCE.reviveEnergy} energy, and it takes ${words[ROOK_SOURCE.reviveHealers]} goes.`,
        `A [[item:potion_rook_balm]] revives one at once, with ${words[ROOK_SOURCE.balmPoints]} uses in each. It is made in a [[item:cauldron]] with [[skills:potionmaking_2]].`,
        'Things stay rooked on that street until someone revives them.',
      ] },
      { h: 'Solo and online', list: [
        `Playing solo, the street's trees, animals and shrine join your orb, you need no skill, and strikes hit ${words[ROOK_SOLO.strikeCrowd]} times as hard (at least ${ROOK_SOLO.strikeFloor}). If you cannot drive it off, the Rook leaves after ${words[ROOK_SOLO.maxWingBeats]} wing beats.`,
        'Playing online, other players join your orb. Starting one needs [[skills:martial_imagination_1]], and priming the shrine needs [[skills:piety_1]]. Without them, join someone else\'s orb, or strike a shrine someone else primed.',
        'Online, each player can give one go of a revive, so it takes three players.',
        'In Glitch a Rook could come every hour in each region, and the fight was made for crowds; Groddle sends it once a day.',
      ] },
    ],
    covers: () => ['item:focusing_orb', 'item:potion_rook_balm', 'item:essence_of_rookswort', 'skills:martial_imagination_1'],
    facts: [
      { say: 'Stun the Rook with a Focusing Orb', ok: () => ROOK_TEXT.stunStarted(50).includes('with the Focusing Orb') },
      { say: 'an emblem of its Giant', ok: () => strikeDamageFor({ emblem: true, solo: false }) === ROOK_SOURCE.strikeEmblem },
      { say: `"${ROOK_TEXT.herald.txt}"`, ok: () => ROOK_TEXT.herald.txt === '¡Der Rook iz Coming!' && ROOK_SOLO.heraldMs > 0 },
      { say: 'only to streets with a shrine, never to homes', ok: () => says('js/rook-attack.js', 'return Boolean(hasShrine) && !instance && !home;') },
      { say: 'or the practice streets', ok: () => ROOK_HIDDEN_HUBS.includes('129') && says('js/rook-attack.js', '129 is Gentle Island, the new-player island') },
      { say: 'at most once a day (24 real hours)', ok: () => ROOK_SOLO.dailyMs === 24 * 3600 * 1000 && says('js/rook-attack.js', "export const ROOK_SCHEDULE_RULE = 'daily';") },
      { say: `Every ${ROOK_SOURCE.wingBeatS / 60} minutes`, ok: () => ROOK_SOURCE.wingBeatS === 600 },
      { say: `(every ${ROOK_SOURCE.angryWingBeatS / 60} once it is angry)`, ok: () => ROOK_SOURCE.angryWingBeatS === 120 },
      { say: 'everyone loses energy and mood', ok: () => ROOK_SOURCE.wingBeatEnergy > 0 && ROOK_SOURCE.wingBeatMood > 0 },
      { say: `${ROOK_SOURCE.rookChance * 100}% chance to be rooked`, ok: () => ROOK_SOURCE.rookChance === 0.5 && ['wood_tree', 'npc_piggy'].every((c) => ROOKABLE_CLASSES.includes(c)) },
      { say: 'A rooked tree loses its fruit and some health', ok: () => says('js/rook-attack.js', 'items/include/trants.js onRooked: fruit gone, health -2') },
      { say: 'nobody on the street can teleport or give to the shrine', ok: () => ROOK_TEXT.donateBlocked === 'Interference from the Rook is blocking donations.' && TELEPORT_TEXT.rooked.includes('Rook attack') },
      { say: 'Choose Stun attack', ok: () => says('js/features/rook-attack-feature.js', '3. Stun: Focusing Orb -> Stun attack (or click the Rook).') },
      { say: `${n0(ROOK_SOURCE.maxStun)}, the Rook is STUNNED for ${ROOK_SOURCE.stunRecoveryS / 60} minutes`, ok: () => ROOK_SOURCE.maxStun === 1000 && ROOK_SOURCE.stunRecoveryS === 120 },
      { say: `"${ROOK_TEXT.stunnedHint}"`, ok: () => ROOK_TEXT.stunnedHint === 'Prime the shrine and strike!' },
      { say: `(${ROOK_SOURCE.primeMs / 1000} seconds, ${ROOK_SOURCE.primeEnergy} energy)`, ok: () => ROOK_SOURCE.primeMs === 10000 && ROOK_SOURCE.primeEnergy === 10 },
      { say: "a tenth of the items' base price", ok: () => ROOK_SOURCE.strikeBaseCostRate === 0.1 && strikeDamageFor({ baseCost: 100, count: 2, solo: false }) === 20 },
      { say: `or ${ROOK_SOURCE.strikeEmblem} for each emblem`, ok: () => strikeDamageFor({ emblem: true, count: 2, solo: false }) === 500 },
      { say: 'The "How many?" picker starts at half your stack', ok: () => offerDefaultCount(10) === 5 },
      { say: `"${ROOK_TEXT.defeated.txt}"`, ok: () => ROOK_TEXT.defeated.txt === 'THE ROOK IS DEFEATED!' },
      { say: 'those who watched get some too', ok: () => ROOK_SOURCE.witnessXp > 0 && ROOK_TEXT.defeatWitness(50).includes('witnessing') },
      { say: `${ROOK_SOURCE.armorS / 60} minutes of Rook Armor`, ok: () => says('js/features/rook-attack-feature.js', "label: 'Imbibe',") && ROOK_SOURCE.armorS === 300 && ROOK_TEXT.armorOn.includes('You will lose less energy and mood') },
      { say: `${ROOK_SOURCE.reviveMs / 1000} seconds and ${ROOK_SOURCE.reviveEnergy} energy, and it takes ${words[ROOK_SOURCE.reviveHealers]} goes`, ok: () => ROOK_SOURCE.reviveMs === 10000 && ROOK_SOURCE.reviveEnergy === 25 && ROOK_SOURCE.reviveHealers === 3 },
      { say: `with ${words[ROOK_SOURCE.balmPoints]} uses in each`, ok: () => ROOK_SOURCE.balmPoints === 5 && ROOK_TEXT.balmTooltip === 'Instantly revive a rooked plant or animal' },
      { say: 'made in a [[item:cauldron]] with [[skills:potionmaking_2]]', ok: () => {
        const r = json('assets/content/recipes.json');
        const x = (Array.isArray(r) ? r : Object.values(r.recipes || r)).find((y) => y?.outputs?.some((o) => o.classTsid === 'potion_rook_balm'));
        return x?.tool === 'cauldron' && x.skill === 'potionmaking_2';
      } },
      { say: 'Things stay rooked on that street until someone revives them', ok: () => says('js/features/rook-attack-feature.js', '7. Aftermath: rooked critters and trees keep their state per street') },
      { say: "the street's trees, animals and shrine join your orb, you need no skill", ok: () => ROOK_SOLO.shrineJoins === true && says('js/features/rook-attack-feature.js', 'critters and trees, nearest first, then the shrine)') },
      { say: `strikes hit ${words[ROOK_SOLO.strikeCrowd]} times as hard (at least ${ROOK_SOLO.strikeFloor})`, ok: () => strikeDamageFor({ baseCost: 100, count: 2, solo: true }) === 200 && strikeDamageFor({ baseCost: 10, count: 1, solo: true }) === 100 },
      { say: `the Rook leaves after ${words[ROOK_SOLO.maxWingBeats]} wing beats`, ok: () => ROOK_SOLO.maxWingBeats === 3 && ROOK_TEXT.departed.txt === 'THE ROOK FLIES OFF' },
      { say: 'Starting one needs [[skills:martial_imagination_1]], and priming the shrine needs [[skills:piety_1]]', ok: () => MP_ROOK.stunSkill === 'martial_imagination_1' && MP_ROOK.primeSkill === 'piety_1' },
      { say: "join someone else's orb, or strike a shrine someone else primed", ok: () => ROOK_TEXT.stunnedHintNoMartial.includes("Join someone's orb, or strike a shrine someone else primed") },
      { say: 'each player can give one go of a revive, so it takes three players', ok: () => ROOK_TEXT.reviveDone('tree').includes('Now others need to help!') && ROOK_SOURCE.reviveHealers === 3 },
      { say: 'Groddle sends it once a day', ok: () => ROOK_SOLO.dailyMs === 24 * 3600 * 1000 && ROOK_SOURCE.scheduleMinMin === 60 },
    ],
  },
  /*
   * 14. The quest log (Encyclopedia review 2026-12-10, gap 3). Glitch: QuestsDialog.as and QuestElementUI.as (the log,
   * "Try it"), quests_offer_queue (one offer every five minutes), quest.js get_status ("Not right now"). The remake:
   * js/quest-offers.js, js/ui/quest-sheet.js (tabs, search and sort, ours), features/quest-offers-feature.js,
   * features/quest-pins-feature.js, features/quest-instances-feature.js (quest rooms).
   */
  {
    slug: 'quest-log',
    question: 'How does the quest log work?',
    short: 'The quest log',
    answer: 'Press Q for the quest log: Active holds the quests you are on, Offered the ones waiting for you to start, and Done the ones you finished.',
    icon: 'people:magic_rock',
    words: 'quest log quests quest journal offered quests active quests not right now try it pin quest stuck quest quest will not start replay quest new quest added',
    queries: ['quest log', 'quests', 'stuck quest', 'replay a quest'],
    parts: [
      { h: 'Opening it', steps: [
        'Press Q, or click the Quests button.',
        `It has ${words[QUEST_TABS.length]} tabs: ${QUEST_TABS.map((t) => t[0].toUpperCase() + t.slice(1)).join(', ')}.`,
        `Once you have ${QUEST_SEARCH_MIN} quests, a search box and sorting turn up: ${QUEST_SORTS.map((x) => x.label).join(', ')}.`,
        'Click a quest\'s menu to Pin to screen. You can pin two, and pinned quests show their steps over the game.',
      ] },
      { h: 'Tracking what you need to make something', steps: [
        'Press Track this in the Make window, for the number you chose, or beside an item a street, home or Tower project asks for.',
        'The list turns up in Active: what to gather, what to make and in which order, with how many you have. Press a line to see where yours are.',
        'It counts your pack, your bags and the storage in your own homes, and what you have already put into the project.',
        'You can track three things at once, and they share the two pins with your quests. A list goes by itself once you have everything.',
      ] },
      { h: 'How quests come to you', list: [
        'The [[people:magic_rock]] brings new quests one at a time, and "New Quest Added!" tells you one is waiting in the log.',
        `At most one new quest arrives every ${OFFER_INTERVAL_MS / 60000} minutes; an urgent one can skip the wait.`,
        'Quests are offered when you reach a level, learn a skill, finish another quest, earn an achievement, or come to a street or person. Some people offer their own quests when you talk to them.',
        'A quest you put off with "Not right now" waits in Offered, and is not offered again: start it there with Try it.',
        'Saying no to a person\'s quest records nothing, so they ask again next time.',
      ] },
      { h: 'When a quest will not start or finish', list: [
        'It may need a skill, a level, another quest or an achievement first; the quest\'s page here lists what it needs.',
        'A quest whose street no open road reaches is held back until the road opens. See [[how:street-projects]].',
        'Some places, such as races, games and party spaces, do not let you start quests: "Starting new quests is not allowed right now!"',
        `A quest that takes you to a room of its own says "${QUEST_MOVES_NOTE}" Leaving the room early, running out of time or reloading inside fails the run; its card then says Try again.`,
        'There is no way to give up a quest you are on: finish it, or leave it in Active.',
      ] },
      { h: 'Doing a quest again', list: [
        'A finished quest is offered again only if it can be repeated, and then by a person, not the rock.',
        'The puzzle rooms come back from the Play Cube an hour after you finish one, such as [[quests:puzzle_level_color_blockage]].',
        'A [[people:street_spirit]] can reminisce: it is the only way back into the three memory quests, such as [[quests:blue_and_white_part2]].',
        'The search box and sorting are Groddle\'s own; Glitch\'s quest log had neither.',
      ] },
    ],
    covers: () => ['people:magic_rock', 'quests:puzzle_level_color_blockage', 'quests:puzzle_level_light_perspective', 'quests:btc_room_3'],
    facts: [
      { say: 'Press Q for the quest log', ok: () => says('js/client-hotkeys.js', "['Quest Log', [['Q']]],") },
      { say: 'Active holds the quests you are on, Offered the ones waiting for you to start, and Done', ok: () => says('js/ui/quest-sheet.js', "const TAB_LABELS = { active: 'Active', offered: 'Offered', done: 'Done' };") },
      { say: 'Press Q, or click the Quests button', ok: () => says('play/index.html', 'aria-label="Quests (Q)"') },
      { say: `${words[QUEST_TABS.length]} tabs: ${QUEST_TABS.map((t) => t[0].toUpperCase() + t.slice(1)).join(', ')}`, ok: () => QUEST_TABS.join() === 'active,offered,done' },
      { say: `Once you have ${QUEST_SEARCH_MIN} quests`, ok: () => QUEST_SEARCH_MIN === 8 },
      { say: QUEST_SORTS.map((x) => x.label).join(', '), ok: () => QUEST_SORTS.length === 4 },
      { say: 'Pin to screen. You can pin two', ok: () => says('js/ui/quest-sheet.js', "label: pinned ? 'Unpin' : 'Pin to screen',") && says('js/features/quest-pins-feature.js', 'export const MAX_QUEST_PINS = 2;') },
      { say: 'Press Track this in the Make window', ok: () => says('js/make-goals.js', "track: 'Track this',") && says('js/features/street-jobs-feature.js', "query?.('trackThis'") && says('js/features/home-tower-feature.js', "query?.('trackThis'") },
      { say: 'You can track three things at once', ok: () => says('js/make-goals.js', 'export const MAX_MAKE_GOALS = 3;') },
      { say: 'It counts your pack, your bags and the storage in your own homes', ok: () => says('js/make-goals.js', "counts: 'Counts your pack, bags and home storage.',") },
      { say: 'brings new quests one at a time', ok: () => says('js/quest-offers.js', 'The Magic Rock familiar delivers offers one at a time.') },
      { say: '"New Quest Added!"', ok: () => says('js/features/quest-offers-feature.js', "notice.textContent = 'New Quest Added!';") },
      { say: `every ${OFFER_INTERVAL_MS / 60000} minutes; an urgent one can skip the wait`, ok: () => OFFER_INTERVAL_MS === 5 * 60 * 1000 && says('js/quest-offers.js', 'is_emergency quests skip the wait.') },
      { say: 'when you reach a level, learn a skill, finish another quest, earn an achievement', ok: () => LEVEL_OFFER_FRACTION > 0 && says('js/quest-offers.js', 'skill learning (skills_get_quest_map), XP thresholds,', 'quest completion code (chains), achievements, and named hooks.') },
      { say: 'Some people offer their own quests when you talk to them', ok: () => says('js/quest-offers.js', 'NPC givers (setAvailableQuests)') },
      { say: '"Not right now" waits in Offered, and is not offered again', ok: () => says('js/quest-offers.js', 'is accepted, which starts it, from the log. It is never auto-offered') },
      { say: 'start it there with Try it', ok: () => says('js/features/quest-offers-feature.js', "go.textContent = failed ? 'Try again' : 'Try it';") },
      { say: 'records nothing, so they ask again next time', ok: () => says('js/quest-offers.js', 'Declining an NPC offer records nothing: the NPC asks again next') },
      { say: "It may need a skill, a level, another quest or an achievement first", ok: () => says('js/quest-offers.js', 'check `prerequisites` (has_skill,') },
      { say: 'A quest whose street no open road reaches is held back', ok: () => says('js/quest-offers.js', 'a quest that needs a street no open road reaches yet') },
      { say: '"Starting new quests is not allowed right now!"', ok: () => says('js/features/quest-offers-feature.js', "export const NO_STARTING_QUESTS_TIP = 'Starting new quests is not allowed right now!';") },
      { say: `"${QUEST_MOVES_NOTE}"`, ok: () => QUEST_MOVES_NOTE === 'Accepting takes you somewhere new.' },
      { say: 'Leaving the room early, running out of time or reloading inside fails the run', ok: () => says('js/features/quest-instances-feature.js', 'Leaving early, running out of time or reloading inside fails the run:') },
      { say: 'There is no way to give up a quest', ok: () => !/abandon|give up/i.test(readFileSync(join(PUB, 'js/ui/quest-sheet.js'), 'utf8')) },
      { say: 'offered again only if it can be repeated, and then by a person', ok: () => says('js/quest-offers.js', 'A done quest is offered again only when it is repeatable, and then only by an NPC.') },
      { say: 'from the Play Cube an hour after', ok: () => says('js/quest-rooms/catalog.js', "hour_after:puzzle_level_color_blockage") },
      { say: 'the only way back into the three memory quests', ok: () => says('js/spirit-reminisce.js', 'the only way back into the three') },
      { say: "Glitch's quest log had neither", ok: () => says('js/ui/quest-sheet.js', "Glitch's quest log had neither") },
    ],
  },
  /*
   * 15. Selling, buying and trading (encyclopedia review 2026-12-10, gap 11). The remake: js/vendor.js (prices, what
   * cannot be sold), js/auctions.js, js/trade.js, js/gifts.js, js/player-mail.js and js/mailbox.js (online), and
   * js/home-storage.js and js/home-street-mp.js (selling from your house).
   */
  {
    slug: 'sell-buy-trade',
    question: 'How do I sell, buy and trade?',
    short: 'Selling, buying and trading',
    answer: `Press V by a vendor to buy or sell. Most vendors pay ${pct(usualPay)}% of what a thing is worth. Online you can also hold auctions, trade, give and mail things to other players.`,
    icon: 'people:street_spirit',
    words: 'sell buy trade vendor sell price buy price currants auction auctions trade player give gift mail parcel postage storage display box sell from house sale price haggler fast talker rare items',
    queries: ['sell items', 'auction', 'trade with a player', 'mail an item'],
    need: [
      'A vendor or a [[people:street_spirit]] in reach, to buy and sell',
      `Currants: at least ${AUCTION_RULES.listMin} to list an auction, ${PLAYER_MAIL_RULES.baseCost} or more to post a letter`,
      'A [[item:bag_furniture_sdb]], to sell from your house',
      'A [[item:bag_gift_box]], to wrap a gift (if you like)',
    ],
    parts: [
      { h: 'Buying and selling at a vendor', steps: [
        'Walk up to a vendor or a [[people:street_spirit]] and press V, or click it and choose buy/sell.',
        `To buy, pick a thing and how many: up to ${VENDOR_MAX_BUY} at a time, as many as you can pay for and carry.`,
        `To sell, pick a thing from your pack. Most vendors pay ${pct(usualPay)}% of its base price; the [[stores:tools]] pays ${pct(VENDOR_PROFILES.tools.buyMultiplier)}%. The [[stores:sno_cone]] and the [[stores:bags]] buy nothing.`,
        'Tools sell one at a time, and a bag must be empty first. Some things no vendor takes: "You can\'t sell that kind of thing."',
        `The [[imagination:vendors_higher_buy_price_1]] upgrades make vendors pay ${BUY_BONUS.join(', ').replace(/, (\d+)$/, ' or $1')}% more, and the [[imagination:vendors_lower_sell_price_1]] ones make them charge ${SELL_DISCOUNT.join(', ').replace(/, (\d+)$/, ' or $1')}% less.`,
        `The [[people:npc_rare_item_vendor]] only sells, and only at night, on [[streets:haqiq-cedony]].`,
        'Glitch had no key for vendors: the V key is Groddle\'s own.',
      ] },
      { h: 'Auctions (online)', steps: [
        'Press O or open the Menu and choose Auctions, or choose Sell at auction on a thing in your pack. Find auctions shows who else sells it.',
        `Set a price. Listing costs ${AUCTION_RULES.listPercent}% of it, at least ${AUCTION_RULES.listMin} currants, and the fee is not refunded if you cancel.`,
        `An auction runs ${AUCTION_RULES.hours} hours. When it sells, you get ${100 - AUCTION_RULES.commission}% of the price.`,
        'Bought items come by AFLC Frog in about 10 minutes.',
        `You can run up to ${AUCTION_RULES.maxActive} auctions at once. Some things cannot be auctioned, such as bags and anything that cannot be traded.`,
      ] },
      { h: 'Trading with a player (online)', steps: [
        'Click a player on your street and choose Offer to Trade, or type /trade and their name.',
        `Put in up to ${TRADE_SLOTS} stacks and some currants. They do the same.`,
        'Click "Looks good. Make offer...", and when you both agree, "Confirm the trade".',
        'To find someone, choose Make a trade offer: anyone on the street can answer with Start negotiation!',
        'Bags with things in them, and things locked to you such as the [[item:play_cube]], cannot be traded.',
      ] },
      { h: 'Gifts and mail (online)', steps: [
        'To give a thing, click a player on your street and choose Give, or drag the thing onto them. Quest items cannot be given.',
        `A [[item:bag_gift_box]] holds ${BOX_SLOTS} things; the [[stores:toys]] sells it for ${GIFT_BOX_OFFER.cost} currants.`,
        'To mail a thing, choose Open mailbox at a mailbox, write a letter and add one stack or some currants.',
        `Postage is ${PLAYER_MAIL_RULES.baseCost} currants, plus a tenth of what the stack is worth and a tenth of the currants you send, up to ${PLAYER_MAIL_RULES.postageMax}. The currants you send are added on top.`,
        'A parcel arrives in about 7 minutes. Open a mailbox to collect it: yours on your home street, or any mailbox on a street.',
        `In solo you can write letters only to ${andWords([...MAIL_COMPANIONS])}.`,
        'Glitch\'s AFLC Frog brought parcels to wherever you stood; in Groddle they wait at a mailbox.',
      ] },
      { h: 'Selling from your house', steps: [
        'Put a [[item:bag_furniture_sdb]] in your house, fill it, and choose set selling price. Choose collect currants to take what it earned.',
        'Visitors to your house can buy what you sell here when you play online. In solo nobody comes to buy.',
        'Online you can also set a sale price on a piece of furniture. When a visitor buys it, a Pile of Currants waits where it stood.',
        'See [[how:get-a-home]] for a house, and [[how:get-visitors]] for visitors.',
      ] },
    ],
    covers: () => ['people:street_spirit', 'stores:tools', 'stores:sno_cone', 'stores:bags', 'stores:toys', 'item:bag_furniture_sdb', 'item:bag_gift_box'],
    facts: [
      { say: 'Press V by a vendor', ok: () => says('js/client-hotkeys.js', "['Vendor', [['V']], '(A vendor in reach)'],") },
      { say: `Most vendors pay ${pct(usualPay)}%`, ok: () => VP.filter((v) => v.buyMultiplier === usualPay).length > VP.length / 2 },
      { say: `Currants: at least ${AUCTION_RULES.listMin} to list an auction, ${PLAYER_MAIL_RULES.baseCost} or more to post a letter`, ok: () => listingFee(1) === AUCTION_RULES.listMin && playerMailCost({}) === PLAYER_MAIL_RULES.baseCost },
      { say: 'click it and choose buy/sell', ok: () => says('js/features/vendor-npcs-feature.js', "label: 'buy/sell'") && says('game.js', "const VENDOR_KEY_VERBS = ['browse', 'buy_sell'];") },
      { say: `up to ${VENDOR_MAX_BUY} at a time, as many as you can pay for and carry`, ok: () => says('js/vendor.js', 'return Math.max(1, Math.min(afford, fits, VENDOR_MAX_BUY));') },
      { say: `pays ${pct(VENDOR_PROFILES.tools.buyMultiplier)}%`, ok: () => VENDOR_PROFILES.tools.buyMultiplier > usualPay },
      { say: 'buy nothing', ok: () => payNothing().sort().join() === 'bags,sno_cone' },
      { say: 'Tools sell one at a time, and a bag must be empty first', ok: () => says('js/vendor.js', "export const VENDOR_TOOL_ONE = 'Tools sell one at a time.';", 'export const VENDOR_BAG_HOLDS = "You can\'t sell a bag with stuff in it. Empty it first.";') },
      { say: '"You can\'t sell that kind of thing."', ok: () => says('js/vendor.js', `msgs: ["You can't sell that kind of thing."]`) },
      { say: `${BUY_BONUS.join(', ').replace(/, (\d+)$/, ' or $1')}% more`, ok: () => BUY_BONUS.join() === '2,5,7,10' },
      { say: `${SELL_DISCOUNT.join(', ').replace(/, (\d+)$/, ' or $1')}% less`, ok: () => SELL_DISCOUNT.join() === '2,5,7,10' },
      { say: 'only sells, and only at night, on [[streets:haqiq-cedony]]', ok: () => RARE_VENDOR_LABEL === 'Extremely Rare Items Vendor' && RARE_VENDOR_STREET === 'GDORIA62TLQ2HOH' && says('js/rare-vendor.js', "RARE_VENDOR_SUBTITLE = 'Only about at night'", '/** Haqiq Cedony (Folivoria), the street in the photo. */') },
      { say: 'Glitch had no key for vendors', ok: () => says('game.js', 'the client had no store key') },
      { say: 'Press O or open the Menu', ok: () => says('js/client-hotkeys.js', "['Auctions', [['O']]]") },
      { say: 'choose Auctions, or choose Sell at auction', ok: () => says('js/auctions.js', "title: 'Auctions',", "sell: 'Sell at auction',", "find: 'Find auctions',") && says('js/features/auctions-feature.js', 'no auctions: in solo this feature answers nothing and draws nothing.') },
      { say: `Listing costs ${AUCTION_RULES.listPercent}% of it, at least ${AUCTION_RULES.listMin} currants, and the fee is not refunded`, ok: () => listingFee(1000) === Math.trunc(1000 / 100 * AUCTION_RULES.listPercent) && says('js/auctions.js', "cancelSub: 'The listing fee is not refunded',") },
      { say: `runs ${AUCTION_RULES.hours} hours. When it sells, you get ${100 - AUCTION_RULES.commission}%`, ok: () => proceeds(100) === 100 - AUCTION_RULES.commission },
      { say: 'Bought items come by AFLC Frog in about 10 minutes.', ok: () => says('js/auctions.js', "hint: 'Bought items come by AFLC Frog in about 10 minutes.',") && AUCTION_RULES.delivery === 600 },
      { say: `up to ${AUCTION_RULES.maxActive} auctions at once`, ok: () => AUCTION_RULES.maxActive > 0 },
      { say: 'cannot be auctioned, such as bags and anything that cannot be traded', ok: () => says('js/auctions.js', "forbidden: 'This type of item can not be auctioned.',") },
      { say: 'choose Offer to Trade, or type /trade and their name', ok: () => says('js/trade.js', "verb: 'Offer to Trade',", "usage: 'Type /trade and a name to trade with someone on this street.',") && says('js/features/trade-feature.js', 'this feature does nothing: no UI, no verbs, no save slice.') },
      { say: `up to ${TRADE_SLOTS} stacks and some currants`, ok: () => TRADE_SLOTS === 6 && SLOT_MAX > 0 },
      { say: '"Looks good. Make offer...", and when you both agree, "Confirm the trade"', ok: () => says('js/trade.js', "offer: 'Looks good. Make offer...',", "confirm: 'Confirm the trade',") },
      { say: 'choose Make a trade offer: anyone on the street can answer with Start negotiation!', ok: () => says('js/features/trade-feature.js', "menu: 'Make a trade offer',", "accept: 'Start negotiation!',") },
      { say: 'cannot be traded', ok: () => says('js/trade.js', "bagHolds: 'You may not trade non-empty bags.',", 'soulbound: "That item is locked to you, and can\'t be traded.",') },
      { say: 'choose Give, or drag the thing onto them. Quest items cannot be given', ok: () => says('js/gifts.js', "verb: 'Give',", "verbTip: 'Or, drag item to player',", `quest: "This item is needed for a quest and can't be given to another player.",`) },
      { say: `holds ${BOX_SLOTS} things; the [[stores:toys]] sells it for ${GIFT_BOX_OFFER.cost} currants`, ok: () => GIFT_BOX_OFFER.store === 'toys' && GIFT_BOX_OFFER.classTsid === 'bag_gift_box' },
      { say: 'choose Open mailbox at a mailbox', ok: () => says('js/features/street-furniture-feature.js', "label: 'Open mailbox'") },
      { say: `Postage is ${PLAYER_MAIL_RULES.baseCost} currants, plus a tenth of what the stack is worth and a tenth of the currants you send, up to ${PLAYER_MAIL_RULES.postageMax}. The currants you send are added on top.`, ok: () => playerMailCost({ c: 'x', n: 1 }, { x: 100 }) === PLAYER_MAIL_RULES.baseCost + 10 && playerMailCost({ currants: 100 }) === PLAYER_MAIL_RULES.baseCost + 10 + 100 && playerMailCost({ c: 'x', n: 999 }, { x: 1000 }) === PLAYER_MAIL_RULES.postageMax },
      { say: 'A parcel arrives in about 7 minutes. Open a mailbox to collect it: yours on your home street, or any mailbox on a street.', ok: () => PLAYER_MAIL_RULES.delayAttached === 420 && says('js/player-mail.js', "atMailbox: 'Open a mailbox to collect it: yours on your home street, or any mailbox on a street.',") },
      { say: `only to ${andWords([...MAIL_COMPANIONS])}`, ok: () => MAIL_COMPANIONS.length > 0 },
      { say: 'brought parcels to wherever you stood', ok: () => says('js/player-mail.js', 'with a stack came by the AFLC Frog to wherever you stood') },
      { say: 'choose set selling price. Choose collect currants', ok: () => says('js/home-storage.js', "setSelling: 'set selling price',", "collect: 'collect currants',") },
      { say: 'Visitors to your house can buy what you sell here when you play online.', ok: () => says('js/home-storage.js', "soloNobody: 'Visitors to your house can buy what you sell here when you play online.',") },
      { say: 'set a sale price on a piece of furniture. When a visitor buys it, a Pile of Currants waits', ok: () => says('js/home-street-mp.js', "setPriceVerb: 'set sale price',") && says('js/features/home-street-mp-feature.js', 'a Pile of Currants waits') },
    ],
  },
  /*
   * 16. Furnishing and decorating (encyclopedia review 2026-12-10, gap 13). The remake: features/homes-feature.js
   * (Decorate's tabs, its piece buttons, the Furniture Store button), js/home-decor.js (swatches), js/furniture-upgrades.js
   * (styles), js/home-lights.js (the light switches, ours), js/home-storage.js (cabinets), js/home-cultivation.js.
   */
  {
    slug: 'furnish-and-decorate',
    question: 'How do I furnish and decorate my home?',
    short: 'Furnishing and decorating',
    answer: 'Inside your house, press Shift+D for Decorate mode: place, move, flip and put away furniture, and paper the walls, floors and ceilings for free. Outside, Shift+C opens Cultivate mode.',
    icon: 'item:furniture_chair',
    words: 'decorate decorating furniture furnish place furniture move furniture flip wallpaper floor ceiling swatch style upgrade change style light lamp dimmer under-shelf light cabinet storage display box trophy case cultivate cultivation patch rock furniture store',
    queries: ['decorate', 'move furniture', 'wallpaper', 'dim the lights'],
    need: [
      'A home of your own: see [[how:get-a-home]]',
      'Furniture: the starter set, the [[stores:furniture]], or a [[item:construction_tool]] and [[skills:furnituremaking_1]]',
      'Currants, for styles that are not free',
      `iMG, for Cultivate mode: from ${n0(CULTIVATION_CLASSES.proto_patch.baseCost)} for a Patch`,
    ],
    parts: [
      { h: 'Decorate mode', steps: [
        'Go into your house, Tower, apartment or treehouse and press Shift+D, or click Decorate.',
        'It has five tabs: Pack, Furniture, Walls, Floors and Ceilings. It opens on Furniture, with your furniture storage first and then any furniture in your pack.',
        'Pick a piece, then click in the room to place it. Esc cancels.',
        'Click a placed piece for Move, Flip, In front and Behind (which piece is drawn over the other) and Pick up. Pick up puts it back in storage, style and all. To stand a piece nearer the wall or nearer you, drag it up or down; some pieces have only one place to stand.',
        'On Walls, Floors and Ceilings, click a swatch. Wallpaper goes on the whole room, or on one wall section if you click the middle of it. Whole room and One section, under Paint, choose for you. Swatches are free to apply.',
        'Press Esc or Leave Decoration Mode when you are done.',
        'Glitch sold many swatches for credits, its real-money coin; in Groddle every swatch is free.',
      ] },
      { h: 'Styles', steps: [
        'Click a placed piece and choose Upgrade, or Change style once it has one.',
        `Some styles are Free for everyone. The others cost ${n0(CURRANTS_PER_CREDIT)} currants for each credit Glitch charged. Buying a style unlocks it on that piece (not account-wide), and a style that piece already has says You own this.`,
        'A piece that is for sale cannot be restyled.',
      ] },
      { h: 'Lights', steps: [
        `Click a lamp, fireplace or shelf light and choose Brightness, then pick ${orList(LIGHT_STEPS.map((x) => x.label))}.`,
        'Turn all lights in this room on (or off) does the whole room at once.',
        'A [[item:furniture_shelf]] or a [[item:bag_furniture_sdb]] can have a light under it: choose Add an under-shelf light. It is free.',
        'Only the owner can change the lights.',
        'Glitch\'s lamps were always on: the switches are Groddle\'s own.',
      ] },
      { h: 'Storage furniture', list: [
        `A [[item:bag_furniture_cabinet]] holds ${slotsOf('bag_furniture_cabinet')} stacks, a [[item:bag_furniture_smallcabinet]] ${slotsOf('bag_furniture_smallcabinet')}, a [[item:bag_furniture_wallcabinet]] ${slotsOf('bag_furniture_wallcabinet')} and a [[item:bag_furniture_largecabinet]] ${slotsOf('bag_furniture_largecabinet')}.`,
        'A [[item:bag_furniture_sdb]] shows off one kind of thing, and can sell it: see [[how:sell-buy-trade]].',
        `Trophy cases, such as the [[item:bag_trophycase_made]], hold your trophies. A home can have ${words[MAX_CASES_PER_HOME]}.`,
        'Empty a cabinet before you pick it up: "You must empty the cabinet first."',
      ] },
      { h: 'Where furniture comes from', list: [
        'A new house comes with a starter set: a chair, a table, two shelves, lamps, a small cabinet, decorations and two Storage Display Boxes.',
        'The [[stores:furniture]] sells a Door, a Bed, a Chair, a Sofa, the [[item:furniture_snap_frame]] and the [[item:furniture_painting]]. Open it from the bottom of Decorate.',
        'With [[skills:furnituremaking_1]] you can make furniture with a [[item:construction_tool]].',
        'A Door adds a floor: see [[how:house-floors]].',
      ] },
      { h: 'Cultivate mode (outside)', steps: [
        'On your home street or in your back yard, press Shift+C or click Cultivate.',
        `Choose what to grow: a Patch at any level, then rocks, gardens, a Dirt Pile, a Peat Bog and more as you level up, the last at level ${cultTop}.`,
        'Each costs more iMG the more you have cultivated there already, and more again for the same kind.',
        'Trees cannot be cultivated. To restore what you cultivated, see [[how:street-projects]].',
      ] },
    ],
    covers: () => ['stores:furniture', 'item:bag_furniture_cabinet', 'item:bag_furniture_smallcabinet', 'item:bag_furniture_wallcabinet', 'item:bag_furniture_largecabinet', 'item:furniture_snap_frame', 'item:furniture_shelf'],
    facts: [
      { say: 'press Shift+D for Decorate mode', ok: () => says('js/client-hotkeys.js', "['Decorate Mode', [['Shift', 'D']], '(Only inside your house or tower)'],", "{ key: 'Shift+D', handler: 'shiftDKeyHandler', action: 'decorate' },") },
      { say: 'Shift+C opens Cultivate mode', ok: () => says('js/client-hotkeys.js', "['Cultivation Mode', [['Shift', 'C']], '(Only on home streets and yards)'],") && says('game.js', "if (e.shiftKey && (e.key === 'c' || e.key === 'C') && features.query('cultivateKey', engine)) return;") },
      { say: `from ${n0(CULTIVATION_CLASSES.proto_patch.baseCost)} for a Patch`, ok: () => CULT.every((c) => c.baseCost >= CULTIVATION_CLASSES.proto_patch.baseCost || c.minLevel > 0) && CULTIVATION_CLASSES.proto_patch.minLevel === 0 },
      { say: 'five tabs: Pack, Furniture, Walls, Floors and Ceilings. It opens on Furniture', ok: () => says('js/features/homes-feature.js', "const DECOR_TABS = Object.freeze([['pack', 'Pack'], ['furniture', 'Furniture'], ['wall', 'Walls'], ['floor', 'Floors'], ['ceiling', 'Ceilings']]);", "if (next === 'decorate' && (!tab || tab === 'house' || tab === 'pack')) tab = 'furniture';") },
      { say: 'click in the room to place it. Esc cancels.', ok: () => says('js/features/homes-feature.js', "'Click in the room to place it. Esc cancels.'") },
      { say: 'Move, Flip, In front and Behind (which piece is drawn over the other) and Pick up', ok: () => says('js/features/homes-feature.js', "{ label: 'Move', attrs: { 'data-home-action': 'move' },", "{ label: 'Flip', disabled: !canFlipPiece(item),", "{ label: 'In front', title: 'Draw it in front of the pieces it overlaps',", "{ label: 'Behind', title: 'Draw it behind the pieces it overlaps',", "{ label: 'Pick up', attrs: { 'data-home-action': 'pickup' },") },
      { say: 'To stand a piece nearer the wall or nearer you, drag it up or down; some pieces have only one place to stand', ok: () => standSetAt('furniture_floorlamp', restY('furniture_floorlamp', 'bookshelf')) === 'bookshelf' && standSetAt('furniture_floorlamp', restY('furniture_floorlamp', 'front')) === 'front' && standSetAt('furniture_bed', restY('furniture_bed', 'front')) === 'bookshelf' },
      { say: 'Wallpaper goes on the whole room, or on one wall section', ok: () => says('js/home-decor.js', 'homes_set_ceiling). Wallpaper goes on the whole room, or with `segment` on one') },
      { say: 'Whole room and One section', ok: () => says('js/home-wallpaper.js', "room: 'Whole room'") && says('js/home-wallpaper.js', "section: 'One section'") },
      { say: 'Swatches are free to apply.', ok: () => says('js/features/homes-feature.js', 'Swatches are free to apply.') },
      { say: 'Leave Decoration Mode', ok: () => says('js/features/homes-feature.js', "closeLabel: 'Leave Decoration Mode',") },
      { say: 'Glitch sold many swatches for credits', ok: () => says('js/homes-catalog.js', 'costCredits') },
      { say: 'choose Upgrade, or Change style once it has one', ok: () => UPGRADE_TEXT.verbUpgrade === 'Upgrade' && UPGRADE_TEXT.verbChange === 'Change style' },
      { say: `Some styles are Free for everyone. The others cost ${n0(CURRANTS_PER_CREDIT)} currants for each credit Glitch charged. Buying a style unlocks it on that piece (not account-wide), and a style that piece already has says You own this.`, ok: () => UPGRADE_TEXT.freeForEveryone === 'Free for everyone' && UPGRADE_TEXT.owned === 'You own this' && UPGRADE_TEXT.pieceNote.includes('this piece') && says('js/furniture-upgrades.js', 'export function styleCurrants(credits) {', 'export function pieceOwns(piece, id) {') },
      { say: 'A piece that is for sale cannot be restyled.', ok: () => UPGRADE_TEXT.forSale === "Cannot be upgraded while it's for sale" },
      { say: `choose Brightness, then pick ${orList(LIGHT_STEPS.map((x) => x.label))}`, ok: () => LIGHT_TEXT.verb === 'Brightness' && LIGHT_STEPS.at(-1).level === 0 },
      { say: 'Turn all lights in this room on (or off)', ok: () => LIGHT_TEXT.roomOn === 'Turn all lights in this room on' && LIGHT_TEXT.roomOff === 'Turn all lights in this room off' },
      { say: 'choose Add an under-shelf light. It is free.', ok: () => LIGHT_TEXT.addUnder === 'Add an under-shelf light' && LIGHT_TEXT.addUnderTip.endsWith(', free') && UNDER_LIGHT_CLASSES.join() === 'furniture_shelf,bag_furniture_sdb' },
      { say: 'Only the owner can change the lights.', ok: () => LIGHT_TEXT.ownerOnly === 'Only the owner can change the lights.' },
      { say: "Glitch's lamps were always on", ok: () => says('js/home-lights.js', "Glitch's placed lamps", 'were always lit') },
      { say: `holds ${slotsOf('bag_furniture_cabinet')} stacks, a [[item:bag_furniture_smallcabinet]] ${slotsOf('bag_furniture_smallcabinet')}, a [[item:bag_furniture_wallcabinet]] ${slotsOf('bag_furniture_wallcabinet')} and a [[item:bag_furniture_largecabinet]] ${slotsOf('bag_furniture_largecabinet')}`, ok: () => slotsOf('bag_furniture_cabinet') > 0 },
      { say: `A home can have ${words[MAX_CASES_PER_HOME]}`, ok: () => says('js/trophy-case-styles.js', "CASE_CAP_TEXT = 'Your home already has four trophy cases.'") && MAX_CASES_PER_HOME === 4 },
      { say: '"You must empty the cabinet first."', ok: () => says('js/home-storage.js', "emptyCabinet: 'You must empty the cabinet first.',") },
      { say: 'a chair, a table, two shelves, lamps, a small cabinet, decorations and two Storage Display Boxes', ok: () => FURNITURE_STARTER_KIT.furniture_shelf === 2 && FURNITURE_STARTER_KIT.bag_furniture_sdb === 2 && FURNITURE_STARTER_KIT.bag_furniture_smallcabinet === 1 && FURNITURE_STARTER_KIT.furniture_chair === 1 && FURNITURE_STARTER_KIT.furniture_table === 1 },
      { say: 'sells a Door, a Bed, a Chair, a Sofa, the [[item:furniture_snap_frame]] and the [[item:furniture_painting]]. Open it from the bottom of Decorate.', ok: () => FURNITURE_STORE.offers.map((o) => o.classTsid).join() === 'furniture_door,furniture_bed,furniture_chair,furniture_sofa' && says('js/features/homes-feature.js', 'offers: [...FURNITURE_STORE.offers, SNAP_FRAME_OFFER, PAINTING_OFFER]', 'footActions:', "{ label: 'Furniture Store'") },
      { say: 'make furniture with a [[item:construction_tool]]', ok: () => says('js/making.js', "construction_tool: Object.freeze({ requiredSkill: 'furnituremaking_1', makingType: '' }),") },
      { say: 'press Shift+C or click Cultivate', ok: () => says('js/features/homes-feature.js', "text: 'Cultivate', onclick: () => setMode(engine, 'cultivate') }),") },
      { say: `the last at level ${cultTop}`, ok: () => cultTop === 10 },
      { say: 'more iMG the more you have cultivated there already, and more again for the same kind', ok: () => says('js/home-cultivation.js', 'cultivation_get_img_cost: cost = (1.15 ^ every cultivated item here', '+ 0.5 × same-class items) × the proto') },
      { say: 'Trees cannot be cultivated.', ok: () => !CULT.some((c) => /tree/i.test(c.label)) },
    ],
  },
  /*
   * 7. A treehouse (lane treehome1206, ours: Glitch sold houses through its Realty pages and had no paper).
   * The remake: js/treehouse.js (the lots and the price), js/treehouse-listing.js (the listing: every free lot),
   * js/gazette.js and features/gazette-feature.js (the paper), features/treehouse-feature.js (buying).
   */
  {
    slug: 'get-a-treehouse',
    question: 'How do I get a treehouse?',
    short: 'Getting a treehouse',
    answer: 'Find a [[item:groddle_gazette|Groddle Gazette]] on a street of Groddle Forest, Groddle Meadow or Groddle Heights, then take it to one of the treehouse quarters in Groddle Forest or Bortola and buy a lot with a For Sale board.',
    icon: 'item:groddle_gazette',
    words: "treehouse treehouses tree house buy treehouse gazette groddle gazette paper newspaper doon way pasha's place fairgower lane tii street vuos bosca bortola ground treehouse listing for sale",
    queries: ['treehouse', 'buy a treehouse', 'groddle gazette', 'gazette'],
    parts: [
      { h: 'Step by step', steps: [
        'You need a house first: a treehouse is a second home.',
        'Find today\'s [[item:groddle_gazette|Groddle Gazette]]. Each Groddle day (four real hours) one copy lies on one street of [[places:groddle-forest]], [[places:groddle-meadow]] or [[places:groddle-heights]], the same street for everyone. Click it and pick it up. Everyone can take one copy a day.',
        'Read it from your pack: it lists the treehouses for sale.',
        'Go to [[streets:doon-way]] and take the signpost to Doon Way Treehouses: [[streets:doon-way-treehouses-1100-block|the 1100 block]], [[streets:doon-way-treehouses-1200-block|the 1200 block]], [[streets:doon-way-treehouses-1300-block|the 1300 block]] or [[streets:doon-way-treehouses-1400-block|the 1400 block]]. Or take the signpost on [[streets:pasha-s-place]] to [[streets:pasha-s-place-treehouses-1100-block|Pasha\'s Place Treehouses]], on [[streets:fairgower-lane]] to [[streets:fairgower-lane-treehouses-1100-block|Fairgower Lane Treehouses]], or on [[streets:tii-street]] to [[streets:tii-street-treehouses-1100-block|Tii Street Treehouses]], or in Bortola on [[streets:vuos-bosca]] to [[streets:vuos-bosca-treehouses-1100-block|Vuos Bosca Treehouses]]. A lot for sale has a For Sale board on its door.',
        'With a copy in your pack, click the board and buy it for 2,000 currants.',
      ] },
      { h: 'Good to know', list: [
        'Doon Way Treehouses and Tii Street Treehouses each have 4 blocks of 7 lots, Pasha\'s Place Treehouses and Vuos Bosca Treehouses each have 2 blocks of 7 lots, and Fairgower Lane Treehouses has one block of 7 lots. Pasha\'s Place also has a tall block, [[streets:pasha-s-place-treehouses-3100-block|the 3100]], with 12 lots up three climbing trees: climb a trunk and step off at a branch. You can look around there now, but its treehouses are not for sale yet. In multi-block quarters, the signpost at each end of a block opens a list of every other block. Every other lot nobody holds is for sale.',
        'Tii Street\'s treehouses stand on the forest floor; the others hang up in the pines, but for two of the tall block\'s on the ground.',
        'Fairgower Lane and Vuos Bosca are street projects: until one is built, the road there is closed, and so are its treehouses. The Groddle Gazette lists their lots once the road opens.',
        'Without a copy, the board tells you which region today\'s copy blew into.',
        'Any copy will do, whatever day it was printed. Buying uses up one copy, your oldest.',
        'A hatch in the deck by the front door leads down a ladder to a store under it. Things you drop there stay, and only you can pick them up. A visitor can look, but can\'t leave anything there.',
        'You can have one treehouse. Sell it back from its door for 80% of what you paid.',
      ] },
    ],
    covers: () => [...TREEHOUSE_BLOCKS.map((b) => `streets:${slugOf(b.label)}`), ...TREEHOUSE_QUARTERS.map((q) => `streets:${slugOf(q.parentLabel)}`), `item:${GAZETTE_CLASS}`],
    facts: [
      { say: 'the same street for everyone', ok: () => gazetteSpot(5, 'x').tsid === gazetteSpot(5, 'x').tsid && GAZETTE_SPOTS.length > 20 },
      { say: '[[places:groddle-forest]], [[places:groddle-meadow]] or [[places:groddle-heights]]', ok: () => Object.values(GAZETTE_HUBS).join('|') === 'Groddle Forest|Groddle Meadow|Groddle Heights' && GAZETTE_SPOTS.every((x) => GAZETTE_HUBS[x[3]]) },
      { say: 'four real hours', ok: () => LISTING_DAY_MS === 4 * 3600 * 1000 },
      { say: 'Everyone can take one copy a day', ok: () => says('js/features/gazette-feature.js', 'if (slice.day === day) {') },
      { say: 'for 2,000 currants', ok: () => TREEHOUSE_PRICE === 2000 },
      ...[1100, 1200, 1300, 1400].map((n, i) => ({ say: `${n} block`, ok: () => TREEHOUSE_BLOCKS[i]?.label === `Doon Way Treehouses, ${n} block` })),
      { say: 'Doon Way Treehouses and Tii Street Treehouses each have 4 blocks of 7 lots', ok: () => [0, 3].map((i) => `${TREEHOUSE_QUARTERS[i].label} ${TREEHOUSE_QUARTERS[i].blocks.length}`).join() === 'Doon Way Treehouses 4,Tii Street Treehouses 4' && TREEHOUSE_BLOCKS.every((b) => b.lots.length === (b.layout === 'tall' ? 12 : 7)) },
      { say: "Pasha's Place Treehouses and Vuos Bosca Treehouses each have 2 blocks of 7 lots, and Fairgower Lane Treehouses has one block of 7 lots", ok: () => TREEHOUSE_QUARTERS.length === 5 && TREEHOUSE_QUARTERS.every((q) => q.blocks.filter((b) => b.layout !== 'tall').length === ({ DW: 4, TS: 4, PP: 2, VB: 2, FL: 1 }[q.id])) },
      { say: 'the 3100]], with 12 lots up three climbing trees', ok: () => TREEHOUSE_BLOCKS.filter((b) => b.layout === 'tall').map((b) => `${b.label} ${b.lots.length} ${new Set(b.lots.map((l) => l.tree).filter(Boolean)).size}`).join() === "Pasha's Place Treehouses, 3100 block 12 3" },
      { say: "Tii Street's treehouses stand on the forest floor", ok: () => TREEHOUSE_QUARTERS.map((q) => q.layout).join(' ') === 'hanging hanging hanging ground hanging' && TREEHOUSE_QUARTERS[3].parentLabel === 'Tii Street' },
      ...TREEHOUSE_QUARTERS.slice(1).map((q) => ({ say: q.label, ok: () => q.blocks[0].label === `${q.label}, 1100 block` })),
      // Austin 2026-12-09: Fairgower Lane is street project 43; its quarter is closed with its road (js/home-quarter-road.js).
      { say: 'Fairgower Lane and Vuos Bosca are street projects', ok: () => TREEHOUSE_QUARTERS[2].parentLabel === 'Fairgower Lane' && TREEHOUSE_QUARTERS[4].parentLabel === 'Vuos Bosca' && says('js/features/treehouse-feature.js', "closedHomeQuarters(worldLocked(engine), 'treehouse')") && says('js/gazette.js', 'closedRoadText(q)') },
      { say: 'its treehouses are not for sale yet', ok: () => TREEHOUSE_BLOCKS.filter((b) => b.soon).map((b) => b.label).join() === "Pasha's Place Treehouses, 3100 block" },
      { say: 'Every other lot nobody holds is for sale', ok: () => treehouseListing({ day: 1 }).listed.length === TREEHOUSE_LOTS.length - 12 },
      { say: 'the signpost at each end of a block opens a list of every other block', ok: () => says('js/treehouse-quarter.js', "post('signpost_treehouses_next', quarter.nextSignX)") && says('js/treehouse-quarter.js', 'quarter: treehouseQuarterInfo(quarter)') },
      { say: 'Buying uses up one copy, your oldest', ok: () => says('js/features/gazette-feature.js', 'gazetteUseForPurchase(engine) {') && says('js/features/treehouse-feature.js', "engine.query?.('gazetteUseForPurchase', engine)") },
      { say: 'Any copy will do', ok: () => says('js/features/gazette-feature.js', 'return countItem(engine?.inv, GAZETTE_CLASS) > 0;') },
      { say: 'You need a house first', ok: () => says('js/features/treehouse-feature.js', "if (engine.homeContext?.()?.owned !== true) return 'no_home';") },
      { say: 'which region today\'s copy blew into', ok: () => says('js/features/treehouse-feature.js', "paper: GAZETTE_TEXT.needPaper(engine?.query?.('gazetteHint', engine)") },
      { say: 'A hatch in the deck by the front door', ok: () => says('js/treehouse.js', 'treehouseStoreLine(),') && says('js/drops-mp.js', "homeFloorOf(street)?.room === 'treehouse' && inTreehouseStore(x, y)") && says('js/features/drops-mp-feature.js', 'if (session.inFriendsStore()) return TREEHOUSE_STORE_TEXT.ownerOnly;') },
      { say: 'for 80% of what you paid', ok: () => sellBack(2000) === 1600 && says('js/features/treehouse-feature.js', 'Math.floor(((h.paid || 0) * 4) / 5)') },
    ],
  },
  /*
   * 8. Group Halls (lane hallux, from the halls' data: see HALLS above). Glitch: GSJS groups and the "Build a
   * Group-owned Location" projects (street-jobs.json halls, from the 2013 job classes job_group_*); the remake's
   * amounts are 1/50 (street-jobs.js SOLO_DIVISOR).
   */
  {
    slug: 'build-a-group-hall',
    question: 'How do I build a Group Hall?',
    short: 'Building a Group Hall',
    answer: `A group claims one of the ${words[hallsCount]} hall lots, its members and friends bring what the hall asks for, and once it is built the group has its own hall street to meet in.`,
    icon: `streets:${slugOf(HALL_STREETS[692].name)}`,
    words: 'group hall halls group location clubhouse claim lot marker build members hall room officer administrator',
    queries: ['group hall', 'group halls', 'build a group hall'],
    parts: [
      { h: 'Step by step', steps: [
        'Make or join a group first: Menu, then Groups. Only a group can claim a hall.',
        `Go to one of the ${words[hallsCount]} hall lots below and click its Group Location Marker.`,
        `Claim it for your group for ${hallClaim} currants. The first phase must then be finished within ${hoursWords(hallMinutes)}, or everything put in is lost.`,
        'The first phase asks for items and for tool work: each kind of work needs a skill, listed for each lot below. Anyone on the street can bring items.',
        `The second phase opens ${usualDelay} minutes after the first (${oddDelays.map(([id, m]) => `${m} on ${hallStreetOf(id)}`).join(', ')}) and has no clock.`,
        "When it is built, every member gets a card to go in. The group's hall street has a Community Machine Room and a Hall Room to decorate.",
      ] },
      { h: 'Good to know', list: [
        "Only members go into the hall, unless the group's administrator or an officer holds an open house for an hour.",
        'If the clock runs out, everyone who helped is told.',
        'The claim window lists the skills the tool work needs and marks the ones nobody online in your group has.',
        'What every lot\'s phases and the hall\'s upgrades ask for, in tables: see [[how:home-costs]].',
      ] },
      { h: `The ${words[hallsCount]} lots`, list: hallJobs().map(hallLotLine) },
    ],
    covers: () => hallJobs().map(([id]) => `streets:${slugOf(HALL_STREETS[id].name)}`),
    facts: [
      { say: `one of the ${words[hallsCount]} hall lots`, ok: () => hallsCount === Object.keys(HALL_STREETS).length },
      { say: `for ${hallClaim} currants`, ok: () => hallClaim > 0 && hallJobs().every(([, j]) => soloNeed(j.claim[0].num) === hallClaim) },
      { say: `within ${hoursWords(hallMinutes)}`, ok: () => hallMinutes > 0 && says('js/street-jobs-mp.js', 'Phase 1 must be finished within') },
      { say: `opens ${usualDelay} minutes after the first`, ok: () => usualDelay > 0 && oddDelays.length < hallsCount / 2 },
      ...oddDelays.map(([id, m]) => ({ say: `${m} on ${hallStreetOf(id)}`, ok: () => HALLS.jobs[id].phases[1].delaySeconds === m * 60 })),
      { say: 'has no clock', ok: () => HALL_CLAIM_TEXT.clock(180, 2).includes('The phases after it have no clock.') },
      { say: 'Only a group can claim a hall', ok: () => says('js/street-jobs-mp.js', "noGroup: 'Claiming takes a group") },
      { say: 'every member gets a card to go in', ok: () => says('js/features/group-hall-social-feature.js', 'function showBuiltCard(') },
      { say: 'a Community Machine Room and a Hall Room', ok: () => HALL_CLAIM_TEXT.get.includes('Community Machine Room') && HALL_CLAIM_TEXT.get.includes('Hall Room') },
      { say: 'holds an open house for an hour', ok: () => says('js/group-hall-social.js', "openHouseTip: 'Open the hall to everyone for an hour'") },
      { say: 'marks the ones nobody online in your group has', ok: () => typeof HALL_CLAIM_TEXT.nobody === 'function' },
    ],
  },
  /*
   * 9. Chat commands (Austin 2026-12-09: "We should document the commands somewhere"): drawn from the game's
   * own list (js/slash-commands.js commandHelp) and its answers (slashPlan) by commands.mjs, so a command added,
   * changed or taken out there changes this page at the next build. Admin commands (/tp) are never on it.
   */
  commandsGuide(),
  /*
   * 10. The Calendar (lane hints: in live chat on 2026-12-13 a player could not find the holiday calendar; another found
   * it by clicking the clock). Glitch: the clock's dialog had a Calendar button (glitch-client DateTimeDialog.as 131-160)
   * and the Butler pointed at it (items/include/butler_hints.js:101). The remake: features/calendar-feature.js (solo the
   * clock opens it), features/hi-signs-feature.js (online the clock opens the hi sign board, whose Calendar button opens
   * it), js/classic/classic-topbar.js (Classic's date block passes its click on), js/calendar.js, js/ur-calendar.js.
   */
  {
    slug: 'calendar',
    question: 'Where is the calendar of events and holidays?',
    short: 'The Calendar',
    answer: 'Click the clock beside the street name at the top of the screen. Online it opens the hi sign board first: press its Calendar button.',
    icon: 'item:glitchmas_present',
    words: 'birthday ur-day convert converter new year primuary recurse calendar calender holiday holidays event events dates date schedule when season seasons glitchmas zilloween feat feats clock',
    queries: ['calendar', 'holiday calendar', 'events calendar', 'holidays', 'when is glitchmas'],
    parts: [
      { h: 'Opening it', steps: [
        'Click the clock beside the street name at the top of the screen.',
        'Online, the clock opens the hi sign board. Press the Calendar button at its top.',
        'Playing solo, the clock opens the Calendar itself.',
        'In the Classic interface, click the date and time.',
      ] },
      { h: 'What it shows', list: [
        'The events on now and coming up, such as Glitchmas and Zilloween, with their dates and times in your own time zone.',
        'The [[page:encyclopedia/feats/|Feats]]: online the Feat of each day, solo the day each Feat you finished opens again.',
        'Glitchmas brings its own stock to the Toy Vendor, such as the [[item:glitchmas_cracker]] and the [[item:glitchmas_card]].',
        'A month at a glance with today marked, and arrows for earlier and later months.',
        "A second tab, Ur's calendar, with Ur's own months and the holidays Glitch had on them.",
      ] },
      { h: "Ur dates, your Ur-day and Ur's New Year", list: [
        "Open the Ur's calendar tab. Online, the hi sign board also has a button straight to it, beside today's Ur date.",
        'The date converter turns a real date and time into its Ur date, and an Ur date into the real hours it runs, in your own time zone. Show on the calendar goes to the day.',
        'It says the Ur date you were imagined on, how old you are in Ur years and when your next Ur-day is. Online it also names buddies whose Ur-day is close.',
        "Ur's year ends on Recurse, a month of one day, and the next begins on the 1st of Primuary. The tab counts down to it.",
      ] },
    ],
    covers: () => ['quests:glitchmas2010'],
    facts: [
      { say: 'Click the clock beside the street name', ok: () => says('play/index.html', '<span id="street-name"', '<span id="dametime-clock"') && says('js/features/calendar-feature.js', "const clock = document.getElementById('dametime-clock');") },
      { say: 'Online it opens the hi sign board first', ok: () => says('js/features/hi-signs-feature.js', "clock.dataset.hiBoard = '';", "const toggle = () => setBoardOpen(engine, !board.open);") },
      { say: 'Press the Calendar button at its top', ok: () => says('js/features/hi-signs-feature.js', "el('button', 'hi-calendar', 'Calendar')", "new CustomEvent('groddle:calendar')") },
      { say: 'the clock opens the Calendar itself', ok: () => says('js/features/calendar-feature.js', "engine?.mode === 'multiplayer') return;", "clock.dataset.calendar = '';") },
      { say: 'In the Classic interface, click the date and time', ok: () => says('js/classic/classic-topbar.js', 'if (classic() && clockOpens(clock)) clock.click();') },
      { say: 'such as Glitchmas and Zilloween', ok: () => says('js/seasons.js', 'zilloween: Object.freeze({ from:', 'glitchmas: Object.freeze({ from:') },
      { say: 'in your own time zone', ok: () => says('js/calendar.js', "yourTime: 'Dates and times are in your own time zone.'") },
      { say: 'online the Feat of each day, solo the day each Feat you finished opens again', ok: () => says('js/calendar.js', "featNow: \"Today's Feat\"", "soloDone: 'Opens again'") },
      { say: 'arrows for earlier and later months', ok: () => says('js/calendar.js', "earlier: 'Earlier months'", "later: 'Later months'") },
      { say: 'Glitchmas brings its own stock to the Toy Vendor', ok: () => says('js/features/seasons-feature.js', '/** Seasonal stock in and out of the Toy Vendor. */') && says('js/seasons.js', "classTsid: 'glitchmas_cracker', label: 'Glitchmas Cracker'", "classTsid: 'glitchmas_card', label: 'Glitchmas Card'") },
      { say: "Ur's calendar", ok: () => says('js/ur-calendar.js', 'tabUr: "Ur\'s calendar"') },
      { say: 'a button straight to it', ok: () => says('js/features/hi-signs-feature.js', "new CustomEvent('groddle:calendar', { detail: { view: 'ur' } })") },
      { say: 'Show on the calendar goes to the day', ok: () => says('js/ur-calendar.js', "show: 'Show on the calendar'") && says('js/features/calendar-feature.js', ".querySelector('.cal-day.found')?.scrollIntoView") },
      { say: 'how old you are in Ur years and when your next Ur-day is', ok: () => says('js/ur-birthday.js', 'export function urBirthdayFacts(') && says('js/features/calendar-feature.js', 'T.nextUrDay(') },
      { say: 'names buddies whose Ur-day is close', ok: () => says('js/features/calendar-feature.js', "buddyUrDaysSoon(engine?.query?.('buddyUrDays', engine), t)") },
      { say: "Ur's year ends on Recurse, a month of one day, and the next begins on the 1st of Primuary", ok: () => says('js/game-day.js', "'Primuary', 'Spork'", "'Eleventy', 'Recurse'", '47, 11, 1]') },
    ],
  },
  /*
   * Mid-air drops (reports #764, #1384, #1413, #1416, #1534; Austin 2026-12-18: "draft up this jump mid air research
   * into an Encyclopedia entry ... and then link to that as the explainer"). The remake: game.js packDropPoint (#764),
   * js/item-floats-data.js (GSJS obey_physics), js/walk-surface.js restingStackYAt. The history is Tiny Speck's GSJS
   * (items/include/takeable.js takeable_drop 157-213, each item's obey_physics and verbs.drop) and players' snaps and
   * forum posts kept by the Wayback Machine (research/wayback/raw/snaps/pages: 136879 "Flying Cubimal Parade",
   * 215229 "Levitating cubimals!", 267440 and 273851 the cubimal Glitch letters in Zug Zug with the comments that
   * explain them; forum/threads/general-19777 drinks and lamps left floating over counters by an update;
   * hunts/2026-11-07-juju-and-styles glitch-e-yards 12886 Icons left in the air by a new back yard).
   */
  {
    slug: 'drop-in-mid-air',
    question: 'How do I leave things floating in mid-air?',
    short: 'Floating things in mid-air',
    answer: 'Jump, click a cubimal in your pack while you are in the air, and choose Drop: it stays right where you let it go. Everything else falls to the floor or furniture under it, as it did in Glitch.',
    icon: 'item:cubimal_package',
    words: 'mid-air midair mid air item items thing float floating floats hover hovering hang hanging suspend drop dropping jump jumping jump-drop jumpdrop air art cubimal cubimals cubi cubis art installation shelf shelves',
    queries: ['drop in mid-air', 'jump drop', 'floating items', 'cubimal art'],
    need: [
      'A cubimal figure: they come out of a [[item:cubimal_package]] or a [[item:cubimal_package_2]]',
      'A good jump. [[item:spinach]] or [[skills:levitation_1]] take you higher',
    ],
    parts: [
      { h: 'Leave a cubimal in the air', steps: [
        'Jump, and while you are in the air click the cubimal in your pack.',
        'Its menu holds you where you are for as long as it stays open, so there is no rush.',
        'Choose Drop. The cubimal goes in at your feet and stays there, in mid-air.',
        'Jump again from another spot to place the next one. Build a shape one figure at a time.',
      ] },
      { h: 'What stays and what falls', list: [
        `All ${FLOAT_CUBIMALS} cubimal figures stay where you drop them, on a street, on your home street and in your home.`,
        'Everything else falls to the first floor, shelf or table under it.',
        `With [[skills:nudgery_3]], you can choose Float here (or Shift+Drop) inside your own home to leave any droppable item hanging in mid-air (up to ${NUDGERY_FLOAT_MAX_PER_ROOM} per room).`,
        'In your own home, a thing that lands on a piece of furniture stays with that piece.',
        'Things stay where you left them when you leave the street and come back.',
        "Online, what you drop on a public street is everyone's: anyone passing can pick it up.",
      ] },
      { h: 'How it worked in Glitch', p: [
        'Every kind of thing in Glitch had a setting for whether it obeyed physics. Drop put a thing in at your feet, and a thing that obeyed physics then fell to whatever was under it.',
        'Of the things you could drop, only the cubimals were set not to fall (and the Crafty Bot), so a cubimal dropped mid-jump stayed in the air. Furniture and machines were set not to fall too, but they went down through Decorate mode and by building, never by Drop.',
        "That is how players made the floating art of Glitch's last months: a Flying Cubimal Parade over one player's home street, a cloud of levitating cubimals, and the word Glitch spelled out in cubimals in [[streets:zug-zug]]. Players also found that a cubimal they battled in mid-air froze there, and nobody else could take it while it waited, so the biggest pieces were made that way.",
        'Anything else stayed in the air only where there was no floor under it at all: out-of-bounds corners that players reached through bugs in the game. Nothing fell there, because there was nothing to fall onto.',
        "Things could also be left hanging when what was under them changed. One update left drinks and lamps floating above counters until their owners flipped the counter, and a new back yard left one player's Icons in the air. Groddle settles things onto whatever is under them when a room changes.",
      ] },
    ],
    covers: (d) => ['item:cubimal_package', 'item:cubimal_package_2', ...[...d.entries.values()].filter((e) => e.section === 'animals' && /^npc_cubimal_/.test(e.id)).map((e) => e.key)],
    facts: [
      { say: 'click a cubimal in your pack while you are in the air, and choose Drop: it stays right where you let it go', ok: () => FLOATING_CLASSES.has('npc_cubimal_piggy') && says('game.js', 'if (!player.onGround && floatsWhereDropped(classTsid)) return { x, y: feet, on: null };') },
      { say: 'Its menu holds you where you are for as long as it stays open', ok: () => says('game.js', '} else if (menuTarget || currentAction || isPackPopoverOpen()) {') },
      { say: 'The cubimal goes in at your feet and stays there, in mid-air.', ok: () => says('game.js', 'const feet = Math.round(player.y - 20);', 'if (!player.onGround && floatsWhereDropped(classTsid)) return { x, y: feet, on: null };') },
      { say: `All ${FLOAT_CUBIMALS} cubimal figures stay where you drop them, on a street, on your home street and in your home.`, ok: () => FLOAT_CUBIMALS === CUBIMAL_FIGURES && FLOAT_CUBIMALS > 40 && says('js/walk-surface.js', "#764 `floats` (a class with obey_physics false, js/item-floats-data.js): anywhere, it stays where") },
      { say: 'Everything else falls to the first floor, shelf or table under it.', ok: () => !FLOATING_CLASSES.has('apple') && !FLOATING_CLASSES.has('pick') && says('game.js', 'const hit = landingSurface(streetPlatforms, x, feet);') },
      { say: `With [[skills:nudgery_3]], you can choose Float here (or Shift+Drop) inside your own home to leave any droppable item hanging in mid-air (up to ${NUDGERY_FLOAT_MAX_PER_ROOM} per room).`, ok: () => NUDGERY_FLOAT_MAX_PER_ROOM === 40 && says('js/nudgery.js', "verb: 'Float here'") },
      { say: 'a thing that lands on a piece of furniture stays with that piece', ok: () => says('game.js', '// #1140: in your own home, landing on a furniture plat locks the stack to that piece') },
      { say: 'Things stay where you left them when you leave the street and come back.', ok: () => says('game.js', 'floats: floatsWhereDropped(stack?.classTsid) || stack?.float === true });') },
      { say: "what you drop on a public street is everyone's", ok: () => says('game.js', "in multiplayer a public street's drop (and your own floor, not furniture) is everyone's") },
      { say: 'only the cubimals were set not to fall (and the Crafty Bot)', ok: () => GLITCH_DROP_FLOATS.every((c) => /^npc_(?:combat_)?cubimal/.test(c) || c === 'npc_crafty_bot') && GLITCH_DROP_FLOATS.length > 40 },
      { say: 'Furniture and machines were set not to fall too', ok: () => FLOATING_CLASSES.has('furniture_chair') && FLOATING_CLASSES.has('woodworker') && !GLITCH_DROP_FLOATS.includes('furniture_chair') && !GLITCH_DROP_FLOATS.includes('woodworker') },
      { say: 'Groddle settles things onto whatever is under them when a room changes', ok: () => says('js/walk-surface.js', 'export function settleStackY(platforms, x, y, solid = isItemSolid) {', 'A floor line moved between releases') },
    ],
  },
  // I569 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 2): how to use the Crafty Bot (crafty-bot.mjs).
  craftyBotGuide(),
  // Austin 2026-12-30: where race tickets are, how a race starts, and every course (race-guide.mjs).
  raceGuide(),
  // #1547 (Austin 2026-12-18): the Tower's costs in one table, and the rest of a home's costs (cost-guides.mjs),
  // last so a page's own guides come before them in its "How do I…" links.
  towerCostsGuide(),
  homeCostsGuide(),
];

const near = (a, b) => Math.abs(a - b) < 1e-9;
/**
 * A two-floor house, its ground floor's Door slid 200 to the right and then far past the wall
 * (home-floors.js slideDoor / noteDoorMoved): what the game did, for the Door guide's facts.
 */
let slid = null;
function doorSlide() {
  if (slid) return slid;
  const ground = createHomeDecorState({ starterKit: true });
  ground.storage[DOOR_CLASS] = 1;
  const door = placeFurniture(ground, {}, DOOR_CLASS, { x: 600 }).item;
  const fs = createFloorsState();
  fs.pending = { floor: 0, id: door.id };
  const res = addFloor(fs, ground);
  const upper = fs.upper[0];
  const down = upper.placed.find((row) => row.id === res.link.down);
  const y = door.y;
  const downX = down.x;
  const a = slideDoor(fs, ground, 0, door.id, { x: 800, y: y - 300 });
  const atX = door.x;
  const wall = slideDoor(fs, ground, 0, door.id, { x: 99999, y });
  const link = fs.links[0];
  slid = {
    slid: a.ok === true && atX === 800,
    sameY: door.y === y,
    onItsFloor: ground.placed.includes(door) && !upper.placed.includes(door),
    insideWalls: wall.ok === true && door.x < 99999 && door.x <= interiorWidth(ground),
    upMoved: link.upX === door.x,
    downStayed: down.x === downX && link.downX === downX,
    upLandsAtDown: doorDestination(fs, 0, door.id)?.x === downX,
    downLandsAtUp: doorDestination(fs, 1, down.id)?.x === door.x,
    liftAfter: doorLiftCheck(fs, 0, door.id).ok || doorLiftCheck(fs, 1, down.id).ok,
  };
  return slid;
}

/** catalog_recipes.js recipe 260, the Door (public/assets/content/recipes.json). */
function doorRecipe() {
  const r = json('assets/content/recipes.json');
  const all = Array.isArray(r) ? r : Object.values(r.recipes || r);
  return all.find((x) => x?.id === '260' && x.outputs?.some((o) => o.classTsid === 'furniture_door')) || null;
}
/** The Brain Capacity card's conditions, from the game's own card data (js/imagination-data.js). */
function readImaginationCard() {
  const text = readFileSync(join(PUB, 'js/imagination-data.js'), 'utf8');
  const at = text.indexOf('"brain_capacity": {');
  return at < 0 ? '' : text.slice(at, text.indexOf('\n }', at));
}

/** Every [[key]] / [[key|words]] in a text: [{ key, words }]. */
export const linksIn = (text) => [...String(text).matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)].map(([, key, words]) => ({ key, words: words || '' }));

/** All of a guide's text: answer, its "You'll need" lines, then every part, in page order. */
export const guideTexts = (g) => [g.answer, ...(g.need || []), ...g.parts.flatMap((part) => [...(part.p || []), ...(part.steps || []), ...(part.list || [])])];

/** Where a link key points, from the site root ('' when it names nothing the encyclopedia builds). */
export function hrefOf(key, info) {
  const at = key.indexOf(':');
  const kind = key.slice(0, at);
  const id = key.slice(at + 1);
  if (kind === 'list') return `encyclopedia/streets/with/${id}/`;
  if (kind === 'search') return `encyclopedia/?q=${encodeURIComponent(id)}`;
  if (kind === 'page') return id;
  if (kind === 'how') return `${HOW_PATH}${id}/`;
  if (!info(key)) return '';
  return kind === 'item' ? `encyclopedia/items/${id}/` : `encyclopedia/${kind}/${id}/`;
}

/** A link's words when none are given: the page's own name. */
function nameFor(key, info, lists) {
  if (key.startsWith('list:')) return lists?.get(key.slice(5))?.title || key.slice(5);
  if (key.startsWith('how:')) return GUIDES.find((g) => g.slug === key.slice(4))?.question || key.slice(4);
  return info(key)?.name || key.slice(key.indexOf(':') + 1);
}

/** A guide's text as HTML: escaped, with its links drawn from `p` (the page's way to the site root). */
export function guideHtml(text, { p, info, lists }) {
  return esc(text).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, key, words) => {
    const href = hrefOf(key, info);
    const label = esc(words || nameFor(key, info, lists));
    if (!href) throw new Error(`a guide links ${key}, which has no page`);
    return `<a href="${p}${href.replace(/&/g, '&amp;')}">${label}</a>`;
  });
}

/** A guide's text as plain words (for the search's facts and the page description). */
export function guidePlain(text, { info, lists }) {
  return String(text).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, key, words) => words || nameFor(key, info, lists));
}

/**
 * Run every guide's facts against the game. Returns the failures: [{ slug, say, why }] (a fact
 * that does not hold, or one whose words are not in the guide).
 */
export function checkGuides(d) {
  const out = [];
  for (const g of GUIDES) {
    const text = guideTexts(g).join('\n');
    for (const f of g.facts) {
      if (!text.includes(f.say)) out.push({ slug: g.slug, say: f.say, why: 'not in the guide' });
      let ok = false;
      try { ok = Boolean(f.ok(d)); } catch (err) { out.push({ slug: g.slug, say: f.say, why: err.message }); continue; }
      if (!ok) out.push({ slug: g.slug, say: f.say, why: 'the game says otherwise' });
    }
  }
  return out;
}

/** The guides that link from a page (its key, or list:<slug>, or page:<path>), for its "How do I…" links. */
export function guidesFor(key, d) {
  return GUIDES.filter((g) => g.covers(d).includes(key));
}

/** The "How do I…" links a covered page shows (`p`: its way to the site root), or ''. */
export function howLinks(key, d, p) {
  const list = guidesFor(key, d);
  if (!list.length) return '';
  return `<ul class="how-links">${list.map((g) => `<li><a href="${p}${HOW_PATH}${g.slug}/">${esc(g.question)}</a></li>`).join('')}</ul>`;
}

/** Guide search entries for search.json (section "how"): the question as the name, `k` the strong words. */
export function guideEntries(info) {
  return [
    { s: 'how', id: 'all', n: HOW_TITLE, g: 'guides questions help how to', st: 'source', ic: '', h: HOW_PATH, k: 'how do i guides' },
    ...GUIDES.map((g) => ({ s: 'how', id: g.slug, n: g.question, g: g.short, st: 'source', ic: info(g.icon)?.icon?.src || '', h: `${HOW_PATH}${g.slug}/`, k: g.words })),
  ];
}

/** Each guide's facts for the search (search-core.js addFacts): its answer and every line, as plain words. */
export function guideFacts(ctx) {
  return new Map(GUIDES.map((g) => [g.slug, guideTexts(g).map((t) => guidePlain(t, ctx))]));
}
