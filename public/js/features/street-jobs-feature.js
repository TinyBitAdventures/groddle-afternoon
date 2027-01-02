/**
 * Street projects: the Street Spirit on a street offers the archived street's
 * collaborative projects (build a new street, upgrade this one) in the solo
 * form documented in js/street-jobs.js.
 *
 *  - Every street the source's Street Spirit offered a project from
 *    (catalog.byStreet) offers it from its spirit (talk to, and the
 *    clickable bubble over it: js/job-indicator.js). A street whose archived
 *    location has no spirit, and a group hall, get a Job Board (sign_stake)
 *    at a planner point with the same bubble.
 *  - Contribute items, currants, or timed work (1.5 s a unit, energy and tool
 *    wear per unit); hire a hand for work you cannot do.
 *  - Finishing a street project opens the road (the signpost into the new
 *    street, which shows a barricade until then) and hands you an imbued
 *    Teleportation Script there. Finishing an upgrade re-plans the street
 *    with the chosen option's shrine, animals, rocks, and flora.
 *  - A street still being built is shut to signposts, doors and teleports
 *    (travelGate), and the Map draws it as the client drew a locked street,
 *    a row of dots with a dimmed name, with no destination or teleport
 *    (streetUnderConstruction; js/map-graph.js, MapStreet.as 51-64, 125).
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&jobdemo=<job class or job id> (&jobopen=1: its window open, unseeded)
 *     (&jobautoplay=1, &jobphase=N)
 *
 * Multiplayer (G346, engine.mode 'multiplayer' with a realtime client): a
 * street's build and upgrade projects are shared. The realtime server
 * (groddle-afternoon-server projects.go) owns them: every player's items,
 * currants and work fill the same phases, an item or currant contribution
 * counts once the site's ledger has taken it out of the player's ledger
 * (project_given: then it leaves the pack here), work units go one per
 * 1.5 s, and each contributor's reward comes from the server by the
 * source's shares and top-contributor rules (project_reward: the currants
 * and items already in the ledger). Everyone at the board sees it fill; a
 * finished street opens its road for everyone (project_built). Hire a hand
 * is solo only; restorations (projectApi) stay per player. Pure half:
 * js/street-jobs-mp.js. Solo runs none of it.
 *
 * Group halls (G331, multiplayer only): the catalog's ten halls join the
 * board on the streets they came from (mergeHalls). One takes nothing until
 * someone claims it for one of their groups (project_claim: the site checks
 * the group and takes the claim's currants), the claimed phase has three
 * hours (project_expired: it all resets), and the finished hall is the
 * group's (project_built with its group). The hall's own street is not in the
 * archive, so it ends there (the server's group_halls.go header).
 *
 * Other features run their own projects through `projectApi` (the same
 * panel, contributions, work units, Hire a hand, phase settling and badges):
 * homes-feature.js registers a depleted cultivation's restoration (kind
 * 'restore', job type 5) and finishes the restore in its `onDone` hook.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { registerDropTarget } from '../drop-targets.js?v=ccad6d32';
import { dropTip, GIVE_PROJECT_TIP, PROJECT_THING } from '../world-drop.js?v=ae394e4e';
import { showWorldDropTip } from './world-drop-feature.js?v=e290f3ae';
import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ensureStreetIndex } from '../street-loader.js?v=cb1145ad';
import { priceText } from '../price.js?v=35cd2331';
import { pluralize } from '../words.js?v=274023af';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, packStamp, removeItem } from '../inventory.js?v=f2b875a0';
import { keptLeaves, keptWhy } from '../kept-items.js?v=bbd9c621';
import { canUseTool, useToolCondition, workStepCost } from '../tools.js?v=ea13537f';
import { ecologyForStreet, streetReservedSpots, vendorPaceBlock } from '../street-ecology.js?v=5370a549';
import { LOT_BLOCK_KEYS, lotBlocks } from '../group-hall-lot-blocks.js?v=4caea5a6';
import { floorRun } from '../street-spirits.js?v=b0464e31';
import { worldToScreen } from '../street-model.js?v=baab7932';
import { signArmWidth } from '../street-render.js?v=5645d70c';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { getSkillCatalog } from '../content-catalogs.js?v=cf9474b6';
import { listRecipesProducing } from '../making.js?v=fa88ae54';
import { GIANTS } from '../shrines.js?v=b51d978c';
import { giantDisplayName } from '../giant-names.js?v=0e295891';
import { teleportationFeature } from './teleportation-feature.js?v=1648193f';
import {
  SOLO_DIVISOR,
  WORK_UNIT_MS,
  PHASE_WINNER_COUNTER,
  PARTICIPANT_COUNTER,
  TROPHY_PIECES,
  planStreetTrophies,
  normalizeStreetJobState,
  initializeStreetJobs,
  jobDef,
  phaseClass,
  phaseRequirements,
  phaseOrdinal,
  jobStatus,
  streetJobs,
  streetActiveProject,
  streetHasOpenProject,
  contributeItems,
  contributeCurrants,
  acceptedWorkTools,
  workCheck,
  applyWorkUnit,
  hireQuote,
  hireWork,
  phaseIsComplete,
  settlePhase,
  chooseOption,
  roadClosure,
  closedRoadText,
  firstBuilds,
  noteArrival,
  openRoadsWanted,
  openWayHome,
  SUBWAY_STREETS,
  wayHomeTerms,
  closedStreets as rawClosedStreets,
  appliedUpgrade,
  upgradeEcologyEntry,
  upgradeFeatures,
  contributionBadgesReached,
  contributionsText,
  jobText,
  phaseName,
  plainText,
  isJobBuilt,
  jobInProgress,
  cancelJob,
  jobDivisor,
  performanceScale,
  dropChancePercent,
  upgradeOption,
  findWork,
  countsForBadges,
  sharePercent,
  overallShare,
  phaseBaseCost,
  percentCompleteText,
  stepCountsText,
  jobRewardsText,
  streetOpenWords,
} from '../street-jobs.js?v=a45bfb57';
import { gateTerms } from '../subway.js?v=0e5cd8a5';
import { engineCollectionOwnedCounter } from '../collection-trophies.js?v=a67c4657';
import { forceMetabolic, gainMetabolic, loseEnergy } from '../metabolics.js?v=48f784bf';
import { holdNote, placeIndex, questHold, questStoryKey } from '../quest-reach.js?v=eb456d42';
import { fewestClosures, loadStreetGraph, reachableStreets, roadJoins, streetGraph, worldRoads } from '../street-graph.js?v=f8e1e050';
import { doorKeysHeld } from '../doors.js?v=c68aff30';
import { openWorld } from '../open-roads.js?v=47e24943';
import { NEW_UR_PARTY, bitAt, burstBits } from '../new-ur-party.js?v=fe83c9fc';
import { getQuestCatalog as questCatalog } from '../content-catalogs.js?v=cf9474b6';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import {
  HALL_CLAIM_TEXT,
  HALL_TEXT,
  MP_TEXT,
  applyWorld,
  contributedKey as mpContributedKey,
  giveAfterSave,
  hallClaimNote,
  hallClock,
  hallRefusalText,
  isSharedJob,
  hallPhaseAsks,
  hallWorkSkills,
  lotClaimView,
  mergeHalls,
  mergePersonalRow,
  listsFrom,
  localTime,
  markContributed,
  migrateToShared,
  phaseShare,
  remember,
  rewardParts,
  refusalFor,
  reqCapHint,
  reqCapInfo,
  rewardPlan,
  rowFromServer,
  sharedSlice,
  topLine,
  leaderboard,
  upgradeLeadersOf,
} from '../street-jobs-mp.js?v=3a233956';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { normalizeGroups } from '../groups.js?v=0ecc5e9d';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { createJobIndicator, jobIndicatorTip, jobIndicatorView, jobPerc } from '../job-indicator.js?v=eb621a81';
import { HALL_ICON_SIZE, LOT_ART, LOT_CLASS, LOT_PLOT_FRONT, hallIconUrl, LOT_STAGES, lotStage, lotStageUrls, LOT_NAME_SIGN, LOT_OWNER_PLATE, LOT_PLACEMENT, LOT_SIGN_BLOCKERS, LOT_SIGN_X, LOT_SIGNPOST, LOT_TEXT, OWNED_TEXT, ownerLabel, orphanDays, floorYAt, walkFloorAt, hallStreetName, lotBuilding, lotBuildingTop, lotFit, lotFitScale, lotHeadline, lotRun, lotJobIds, lotLayout, lotOwner, lotShopXs, lotSignpostDestinations, lotSignpostHitArm, lotSignpostKey, lotSignpostLayout, lotVerb, ownedVerb, hallFeatures, hallStreetOpen } from '../group-hall-lot.js?v=12bd1d08';
import { HALL_ART_BUILDINGS, HALL_LIBRARY, HALL_UPGRADE_TEXT, hallArt, hallLevel, hallUpgradeBegun, hallUpgradeId } from '../group-hall-upgrades.js?v=cbf0c053';
import { hallDemo, hallDemoRows } from '../hall-demo.js?v=9acdf1bf';
import { HALL_STREET_TEXT, hallStreetOf, hallStreetJob, memberHallGroup } from '../group-hall-street.js?v=e3313d1f';
import { hallBoardPlanned, hallBoardSpot } from '../group-hall-board.js?v=7d500fa7';
import { enterBackyard, enterBackyardVerb, enterHall, enterLibraryVerb, enterVerb, hallLevelOf } from './group-hall-street-feature.js?v=f030f7e5';
import { decoUrl, wantsHiresDecos } from '../deco-hires.js?v=947abcac';
import { signWords } from '../deco-sign.js?v=457c4e93';
import { JOB_WORK_REMOTE_BUBBLE_DY, avatarDrawnHeight, buildJobWorkBubble, jobWorkBubbleY, jobWorkFloatPoint, jobWorkSoundKey, jobWorkToolSheet } from '../job-work-fx.js?v=2a64db99';
import { WORLD_LABEL_Z, itemZ } from '../item-bands.js?v=ef8603a4';
import { SIGN_ARMS } from '../map-routes.js?v=e17118ab';
import { TELEPORTERS } from '../hidden-floors.js?v=75f21460';
import { WINTRY_PORTAL_TELEPORTERS } from '../wintry-portal.js?v=1437deda';
import { PROJECTS_TEXT, aheadEntries, aheadRegions, contributedJobs, mineTotal, projectEntry, projectList, waitLine } from '../projects-tracker.js?v=32131e76';
import { BELL_TEXT, BELLS_MAX, bellRefusal, openedHtml, openedLine, ringBells, setBell } from '../project-bells.js?v=1ac76f4d';
import { PROJECTS_PANEL_ID, buildProjectsPanel, renderAhead, renderProjects } from '../ui/projects-sheet.js?v=47c94973';
import { SIDE_SHEET_IDS } from '../ui/panel-shell.js?v=a6c63bd6';
import { giveTrophy, isTrophyDecor, trophyGotText, trophyOwned } from '../home-trophies.js?v=32b2753f';
import { FEATURED_TEXT, featuredChanged, featuredFromServer, featuredInReach, featuredNeedsLine, featuredOpenedToast, featuredToast, featuredWaitMins, readFeaturedMemo, writeFeaturedMemo } from '../featured-project.js?v=715a85ca';
import { featuredStore, renderFeaturedLine, renderFeaturedRow } from '../ui/featured-project.js?v=b84520ae';
import { GEM_HINTS, isGem } from '../gem-hints.js?v=01a8d317';
import { markOff, markWhyRow, WHY_HOST, WHY_NOTE } from '../ui/why-off.js?v=98613a13';
import { JOB_ASK_TEXT, askOffReason, itemAskSubject, itemAskWords, itemGetHref, itemMakeNote, phaseDelayNotice, phasePageSubject, showAskRule, skillRankLabel, workSkillMissing, workSkillNote } from '../street-job-asks.js?v=f57a918e';
import { applySoloScale, hopsFromStart, soloAmountsLine } from '../street-jobs-solo.js?v=60465b24';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { syncWorkCard } from '../ui/work-card.js?v=e8aea308';
import { sitePageWhere } from '../site-pages.js?v=639cc988';
import { streetUpgradePayload, upgradeChangedHere } from '../street-upgrade-screen.js?v=d7cf39a2';
import { mergeTowerRestores, onTowerProjects, restoreForJob, setTowerProjects, towerBoardSpot } from '../apartment-tower-restore.js?v=a0b3924b';
import { isUpkeepJob, mergeUpkeep, onUpkeep, setUpkeepRunning, UPKEEP_CLASSES, UPKEEP_JOBS, upkeepJob, upkeepRunning } from '../upkeep.js?v=d8d718f8';
import { readWireId } from '../home-street-mp.js?v=da081497';
import { readTowerFloorWire, towerFloorClass, towerFloorProject } from '../home-tower.js?v=fef4b497';

export const STREET_JOBS_FEATURE_ID = 'street-jobs';
const BOARD_CLASS = 'street_job_board';
const BOARD_ART = 'assets/sprites/street-jobs/sign_stake.webp';
const BARRICADE_ART = 'assets/decos/groddle/door_barricade_wood_1.png';
const FLORA_ART = Object.freeze({
  flowers: ['bling_branchflowerbrush_red_1', 'bling_branchflowerbrush_white_1', 'bling_branchflowerbrush_purple_2'],
  mushrooms: ['bling_wildmushrooms_1', 'bling_wildmushrooms_2', 'bling_mushroom_king_bolete_1'],
  bushes: ['bush_1', 'bush_2'],
});
const FLORA_COUNT = 6;
/** items/include/jobs.js acceptJobWork 369-373: work stops only when you leave the street. */
const LEFT_TEXT = 'You left the location.';
/** The Door's Build a New Floor: job_proto_door, or the class js/home-floors.js floorJobClass priced for the house (#766). */
const isDoorJob = (cls) => cls === 'job_proto_door' || String(cls || '').startsWith('job_proto_door_f');
/** quest.js onJobComplete 1652-1656: these type 5 jobs count no cultivation_projects_restored. */
const NOT_A_RESTORATION = (cls) => isDoorJob(cls) || cls === 'job_cult_tower' || String(cls || '').startsWith('job_tower_floor_');

let catalog = null;
let streetIndex = null;
let loading = null;
let state = normalizeStreetJobState({});
let generation = 0;
let board = null; // { sprite, target, plate, jobs: [jobId], demo }
let barricades = [];
let flora = [];
let work = null; // { jobId, rid, nextAt, units, energy, startedAt, toolSprite }
let panel = null;
let panelJobId = null;
let panelDelayUntil = 0;
let panelDelayMin = 0;
let lastResult = '';
let autoplay = { stage: '', timer: 0 };
let demo = null; // { jobId, phase }
/** Projects other features own (projectApi.register): jobId -> { onDone, kicker, place, target } */
const external = new Map();
/** QA autoplay of an external project (projectApi.autoplay). */
let extAuto = null; // { jobId }
/** Multiplayer (G346): the shared board's session, the ids the save has applied, the option backed per upgrade. */
let mpMode = false;
let mp = null;
let mpLists = { applied: [], rewarded: [] };
let mpMigrated = false;
/**
 * #520: online, the save keeps no shared rows (sharedSlice) and the board starts empty, so every
 * project reads open until the server says otherwise. Glitch drew a giver's bubble only on the
 * server's job_status (items/street_spirit.js 578-600; a resting street sent none, locations/inc_jobs.js
 * 463-467). worldKnown: the first project_world of this save came. Until then, online, no giver,
 * bubble, board sign or barricade, and no road opens on arrival (arrivalOwed: the street waiting).
 */
let worldKnown = false;
let arrivalOwed = 0;
const waitingWorld = () => mpMode && !worldKnown;
/** #2207: online before the first project_world, never claim all world-built streets are closed. */
const closedStreets = (st, cat, o) => (waitingWorld() ? [] : rawClosedStreets(st, cat, o));
const mpChoice = {};
/** Is this project the server's (multiplayer, a street's build or upgrade)? */
const shared = (jobId) => mpMode && Boolean(catalog) && isSharedJob(catalog, jobId);
/**
 * HOMES3: a home restoration's id on the realtime server (projectApi.register
 * job.wire, projects.go kind "restore") and the id it has here: the owner's
 * homes-feature keeps its own (home-proto-…), a visitor registers the wire id.
 */
const wireIds = new Map();
const localIds = new Map();
const wireOf = (jobId) => wireIds.get(jobId) || jobId;
/** HOMES3: restorations that finished here (their unregister must not give the server's job up). */
const finishedHere = new Set();
const localOf = (id) => localIds.get(String(id || '')) || String(id || '');

/* ------------------------------------------------------------------ */
/* Loading                                                              */
/* ------------------------------------------------------------------ */

/** A phase's name; the source's phase classes title themselves "{job_location}" (the new street's name). */
function phaseTitle(job, phase, def) {
  return phaseName(job, phase, def);
}

/** The next phase's name in a phase card ("the next phase" when it has none). */
function nextPhaseName(job, next) {
  return (next && phaseTitle(job, next, catalog?.classes?.[next.classTsid] || UPKEEP_CLASSES[next.classTsid])) || 'the next phase';
}

/**
 * Every way between streets, for openWayHome (ticket 50, Wintry Place): the street graph
 * (js/street-graph.js: signposts and doors, with this world's closed roads in it, R11 G969), and the
 * ways no closure holds: the subway between its streets and the Collision-triggered Teleporters.
 */
let ways = null;
/** The street graph, fetched once for every feature (the ways home and the solo distances, report #425). */
const loadGraph = () => loadStreetGraph().then((ok) => (ok ? worldRoads() : Promise.reject(new Error('street graph'))));
/** The street projects as they stand: the closed roads the graph holds (closedRoads below). */
const closedNowHere = () => (catalog ? closedStreets(state, catalog, opts()) : null);
function loadWays() {
  ways ||= loadGraph()
    .then((roads) => {
      const free = {};
      const rails = {};
      const add = (a, b) => (free[a] ||= []).push(b);
      for (const a of SUBWAY_STREETS) for (const b of SUBWAY_STREETS) if (a !== b) { add(a, b); (rails[a] ||= []).push(b); }
      const g = (t) => String(t || '').replace(/^L/, 'G');
      for (const t of [...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]) add(g(t.from), g(t.to));
      waysReady = { graph: streetGraph(roads, { closed: closedNowHere }), roads, free, rails };
      return waysReady;
    })
    .catch(() => {
      ways = null;
      return null;
    });
  return ways;
}
let waysReady = null;

/**
 * Quests on hold (Austin, 2026-11-03; js/quest-reach.js): the streets the roads as they stand
 * let you reach, worked out again only when the roads change (a project built here or in the
 * shared world, a street opened by arriving on it), so asking for every quest costs a lookup.
 * The starts: the starter street, where you stand and every street already open to you.
 */
let reachCache = { key: '', reach: null, shut: null, starts: [], holds: new Map() };
let placeIdx = null;
function roadsKey(engine) {
  let done = 0;
  // #1045: counted in place (asked for every quest an offer check looks at, every frame at home).
  const jobs = state.jobs;
  for (const id in jobs) if (Object.hasOwn(jobs, id) && jobs[id]?.doneAt) done += 1;
  return `${state.grandfathered.length}|${done}|${engine?.streetTsid || ''}|${demo?.jobId || ''}|${waitingWorld() ? 0 : 1}`;
}
/**
 * Sibling audit B3/B5 (2026-11-21): online, the roads are unknown until the first project_world
 * (the save holds no shared rows, so every world-built street reads closed). The reach answers
 * (questReach, walkReach, roadsKnown) say unknown until then, so nothing decides from them and saves.
 */
function questReach(engine) {
  if (!catalog || !streetIndex || waitingWorld()) return null;
  if (!waysReady) {
    loadWays();
    return null;
  }
  const key = roadsKey(engine);
  if (reachCache.key !== key) {
    placeIdx ||= placeIndex(streetIndex);
    const starts = [streetIndex.default, engine?.streetTsid, ...state.grandfathered].filter(Boolean);
    reachCache = { key, starts, reach: reachableStreets(waysReady.graph, { free: waysReady.free, starts }), holds: new Map() };
  }
  return reachCache;
}
/**
 * #480: the streets `from` reaches on foot by the roads as they stand: closed roads stay closed,
 * and no subway ride or Teleporter counts (no `free` ways). Warm and Smuggly's package shuts both
 * (subway_gate.js 72-76, players/inc_teleportation.js 165), so its destinations come from these.
 * A Set of G tsids, or null while the ways load. Glitch had every street walkable, so contraband.js
 * picked from its lists with no check.
 */
let walkCache = { key: '', reach: null };
function walkReach(from, engine) {
  if (!catalog || !from || waitingWorld()) return null;
  if (!waysReady) {
    loadWays();
    return null;
  }
  let done = 0;
  // #1045: counted in place (asked for every quest an offer check looks at, every frame at home).
  const jobs = state.jobs;
  for (const id in jobs) if (Object.hasOwn(jobs, id) && jobs[id]?.doneAt) done += 1;
  // Austin 2026-11-25: a locked door only with its key in your pack, as the route there would go.
  const keys = doorKeysHeld(engine?.inv);
  const key = `${state.grandfathered.length}|${done}|${demo?.jobId || ''}|${from}|${keys.join(',')}`;
  if (walkCache.key !== key) walkCache = { key, reach: reachableStreets(streetGraph(waysReady.roads, { closed: closedNowHere, keys }), { starts: [from], keyed: 'held' }) };
  return walkCache.reach;
}

/**
 * Live report 212 (2026-11-12), R11: the open world for everyone (js/open-roads.js openWorld), the
 * streets the starter street reaches over the roads built for everyone and the Teleporters. Never
 * your own kept roads or the subway (it needs papers), so it is the same for every player and never
 * starts from a pocket you stand in. Teleports that pick a street from Glitch's lists (the Ancestral
 * Lands' do_baqala_boot) ask it, so they never set you down past a road still being built. A Set of
 * G tsids, or null while the roads load.
 */
let everyoneCache = { key: '', reach: null };
function openForEveryone() {
  if (!catalog || !streetIndex?.default) return null;
  if (!waysReady) {
    loadWays();
    return null;
  }
  let done = 0;
  // #1045: counted in place (asked for every quest an offer check looks at, every frame at home).
  const jobs = state.jobs;
  for (const id in jobs) if (Object.hasOwn(jobs, id) && jobs[id]?.doneAt) done += 1;
  const key = `${done}|${demo?.jobId || ''}|${openRoads() ? 1 : 0}|${waitingWorld() ? 0 : 1}`;
  if (everyoneCache.key !== key) {
    const closed = closedStreets(state, catalog, { ...opts(), mine: false });
    const { free } = wayHomeTerms({ starter: streetIndex.default, free: waysReady.free, rails: waysReady.rails, papers: false });
    everyoneCache = { key, reach: openWorld(waysReady.roads, { closed, starter: streetIndex.default, free }) };
  }
  return everyoneCache.reach;
}

/**
 * What to build first for each closed street (js/street-jobs.js firstBuilds): on foot from the
 * starter street or here, with your keys and, once you have papers, the subway. Null while the roads load.
 */
let firstCache = { key: '', next: null };
function firstBuildsNow(engine) {
  const r = questReach(engine);
  if (!r) return null;
  const keys = doorKeysHeld(engine?.inv);
  const papers = gateTerms(engine).hasPapers;
  const key = `${r.key}|${keys.join(',')}|${papers ? 1 : 0}|${openRoads() ? 1 : 0}`;
  if (firstCache.key !== key) {
    const { free } = wayHomeTerms({ starter: streetIndex.default, free: waysReady.free, rails: waysReady.rails, papers });
    firstCache = { key, next: firstBuilds(state, catalog, waysReady.roads, { starts: [streetIndex.default, engine?.streetTsid].filter(Boolean), free, keys, opts: opts() }) };
  }
  return firstCache.next;
}

/** Each project street's board streets (street-jobs.json connecting), G tsids. */
let boardsMap = null;
function boardsOf() {
  if (boardsMap) return boardsMap;
  boardsMap = {};
  for (const job of Object.values(catalog?.jobs || {})) {
    if (job.kind !== 'street') continue;
    (boardsMap[job.street] ||= []).push(...(job.connecting || []).map((t) => String(t).replace(/^L/, 'G')));
  }
  return boardsMap;
}
let lastRoadsCheck = 0;
let lastRoadsKey = '';
/**
 * QA &openroad=<job id>[,<job id>] or for:<quest> (every street project on the way to that
 * quest's street, the chain its On hold note starts), &openroadms=<ms> (default 8000): those
 * projects count as built once the wait is up, as when they are finished (solo) or the shared
 * world builds them (online, project_built), so a quest on hold comes back. Nothing goes to the server.
 */
let qaRoadOpened = false;
function qaOpenRoad(engine, now) {
  const want = qaRoadOpened ? '' : String(engine.param?.('openroad') || '');
  if (!want || !waysReady) return;
  qaOpenAt ||= now + Math.max(0, Number(engine.param('openroadms')) || 8000);
  if (now < qaOpenAt) return;
  qaRoadOpened = true;
  let ids = want.split(',');
  if (want.startsWith('for:')) {
    const r = questReach(engine);
    const hold = r && questHold(questCatalog()?.[want.slice(4)], r.reach, placeIdx);
    const chain = hold ? fewestClosures(waysReady.graph, { free: waysReady.free, starts: r.starts, targets: hold.streets, boards: boardsOf() }) : [];
    ids = chain.map(({ street }) => Object.keys(catalog.jobs).find((id) => catalog.jobs[id].kind === 'street' && catalog.jobs[id].street === street));
  }
  const opened = [];
  for (const jobId of ids) {
    if (!jobId || !jobDef(catalog, jobId)) continue;
    (state.jobs[jobId] ||= normalizeStreetJobState({ jobs: { [jobId]: {} } }).jobs[jobId]).doneAt = now;
    opened.push(jobId);
  }
  engine.setData?.('openRoad', opened.join(','));
  drawBarricades(engine);
  publish(engine);
}
let qaOpenAt = 0;

/** Why a quest waits for a road, with the project that opens it, or null (cached per roads). */
function questHoldFor(classTsid, engine) {
  const r = questReach(engine);
  const def = r && questCatalog()?.[classTsid];
  if (!def) return null;
  // #145: Notice the Unnoticeable's per-player cold spots join the hold (quest-reach questStoryNeeds).
  const storyKey = questStoryKey(classTsid, engine?.questState);
  const cacheKey = storyKey ? `${classTsid}|${storyKey}` : classTsid;
  if (r.holds.has(cacheKey)) return r.holds.get(cacheKey);
  let out = null;
  const hold = questHold(def, r.reach, placeIdx, engine?.questState);
  if (hold) {
    const first = fewestClosures(waysReady.graph, { free: waysReady.free, starts: r.starts, targets: hold.streets, boards: boardsOf() })[0] || null;
    const jobId = first ? Object.keys(catalog.jobs || {}).find((id) => catalog.jobs[id].kind === 'street' && catalog.jobs[id].street === first.street) || '' : '';
    const job = jobId ? catalog.jobs[jobId] : null;
    out = { ...hold, street: first?.street || '', jobId, building: job ? job.label || streetLabel(first.street) : '', board: first?.board ? streetLabel(first.board) : '' };
    out.note = holdNote(out, { building: out.building, board: out.board, giver: first?.board && jobId ? giverNoun(first.board, jobId) : '' });
  }
  r.holds.set(cacheKey, out);
  return out;
}

/** No closed road may cut this street off from the rest of the world: open the fewest that would. */
function keepWayHome(engine, mine) {
  loadWays().then((w) => {
    if (!w || mine !== generation || !catalog || demo) return;
    // The subway is a way home only for a player it will carry (report #162: no papers, turned back at Alakol's gate).
    // The gate's own papers check (subway.js gateTerms, R24); the dubious buff passes with the run, so it opens no road for good.
    const papers = gateTerms(engine).hasPapers;
    const terms = wayHomeTerms({ starter: streetIndex?.default, free: w.free, rails: w.rails, papers });
    const opened = openWayHome(state, catalog, { graph: w.graph, free: terms.free, here: engine.streetTsid, homes: terms.homes, opts: opts() });
    engine.setData('streetJobWayHomeBy', papers ? 'subway' : 'road');
    engine.setData('streetJobWayHome', opened.join(','));
    if (!opened.length) return;
    engine.save();
    drawBarricades(engine);
    publish(engine);
  });
}

/**
 * Sibling audit B9: the catalog came in without the street graph (its fetch failed), so every solo
 * project took the far-out amounts. The graph is asked for again on the next load() (every street
 * entered), and once it is in the distances are put on the catalog.
 */
let distancesOwed = false;
let distancesLoading = null;
function retryDistances() {
  if (!distancesOwed || distancesLoading || !catalog) return;
  distancesLoading = loadGraph()
    .then((graph) => {
      if (!catalog || !distancesOwed) return;
      distancesOwed = false;
      applySoloScale(catalog, hopsFromStart(graph, streetIndex?.default), !mpMode);
      if (engineRef) projectsChanged(engineRef);
    })
    .catch(() => null)
    .finally(() => {
      distancesLoading = null;
    });
}

// The apartment tower switch (online the server's hello): its projects come into the catalog or leave it.
onTowerProjects(() => {
  if (catalog) mergeTowerRestores(catalog);
});
// Lane upkeep (js/upkeep.js): the running cleanup (online the server's word) joins the board on its street; the
// one before leaves it. features/upkeep-feature.js builds the street again in place so its board stands.
onUpkeep(() => {
  if (catalog) mergeUpkeep(catalog);
});

function load() {
  if (catalog) {
    retryDistances();
    return Promise.resolve(catalog);
  }
  if (!loading) {
    loading = Promise.all([
      fetchRetry('assets/content/street-jobs.json?v=jobs-6').then((r) => r.json()),
      ensureStreetIndex(),
      // Report #425: without the graph every project keeps the far-out amounts.
      loadGraph().catch(() => null),
    ])
      .then(([cat, idx, graph]) => {
        catalog = cat;
        streetIndex = idx;
        // Group halls are multiplayer only (G331): solo's board never sees them.
        if (mpMode || hallDemo()) mergeHalls(catalog);
        // Lane apttower (ours): the apartment towers' restorations, street upgrades on their streets and lobbies,
        // only those switched on (dormant until Austin turns one on: js/apartment-tower-restore.js).
        mergeTowerRestores(catalog);
        // Lane upkeep: the cleanup running now, if any (js/upkeep.js).
        mergeUpkeep(catalog);
        // Report #425: solo projects scale by distance from the start (js/street-jobs-solo.js); online never.
        applySoloScale(catalog, hopsFromStart(graph, idx?.default), !mpMode);
        // B9: without the graph the far-out amounts stand for now; the next load asks for it again.
        distancesOwed = !graph;
        for (const [id, meta] of Object.entries(cat.items || {})) {
          ensureItem(id, { label: meta.label, desc: meta.desc, baseCost: meta.baseCost, stackMax: meta.stackMax });
        }
        return catalog;
      })
      .catch((err) => {
        console.warn('street jobs catalog', err);
        loading = null;
        return null;
      });
  }
  return loading;
}

const exemptFrom = () => (streetIndex?.default ? [streetIndex.default] : []);
// A QA demo board runs its project even when the starter street exempts it.
// QA ?openroads=1 (street-jobs.js openRoadsWanted): every road open this session, solo only, never saved.
const openRoads = () => openRoadsWanted(engineRef?.param?.('openroads') ?? null, { multiplayer: mpMode, path: globalThis.location?.pathname || '' });
// #294: online, a street you have stood on is open for you but its project is still the world's (jobStatus sharedWorld).
const opts = () => ({ exemptFrom: exemptFrom(), force: demo ? [demo.jobId] : [], open: openRoads(), sharedWorld: mpMode });
/**
 * What a finished street project `job` says from its board's street `from` (chat 2026-12-09, job 745):
 * the road named open only when one really joins them (street-graph.js roadJoins over the game's
 * roads, the server's list), else how to get there (js/street-jobs.js streetOpenWords).
 */
function openWords(job, from) {
  const roads = worldRoads();
  const road = roads ? roadJoins(roads, from, job.street) : null;
  return streetOpenWords(job, { fromLabel: from ? streetLabel(from) : '', road });
}

const streetLabel = (tsid) => {
  const g = String(tsid || '').startsWith('L') ? `G${String(tsid).slice(1)}` : tsid;
  return streetIndex?.streets?.[g]?.label || g;
};
const itemLabel = (cls, n = 1) => {
  const meta = catalog?.items?.[cls];
  if (meta) return n === 1 ? meta.label : meta.namePlural || meta.label;
  return itemName(cls, n);
};
/** 'mining_4' -> 'Mining IV' (the source requirement wording). */
const skillLabel = (id) => skillRankLabel(id, getSkillCatalog());
/** The source's own requirement line without its multiplayer total. */
const reqTitle = (r) => String(r.desc || '').replace(/\s*-\s*[\d,]+ (?:units )?needed.*$/i, '').trim();

/* ------------------------------------------------------------------ */
/* Board and road markers                                               */
/* ------------------------------------------------------------------ */

function boardJobs(engine) {
  if (demo) return [demo.jobId];
  return (catalog?.byStreet?.[engine.streetTsid] || []).slice();
}

/** The street's projects, best first (offerJobs order), or the QA demo's one. */
function headRows(engine) {
  return demo
    ? [{ jobId: demo.jobId, ...jobStatus(state, catalog, demo.jobId, Date.now(), opts()) }]
    : streetJobs(state, catalog, engine.streetTsid, Date.now(), opts());
}

function boardHeadline(engine) {
  const ids = boardJobs(engine);
  if (!ids.length) return null;
  // Gap 3: what the street's spirit gives is not the board's; gap 1: nor is a hall, its lot's.
  return headRows(engine).filter((r) => !(giver && spiritOffers(r.jobId)) && !lotOffers(r.jobId))[0] || null;
}

/*
 * Gap 3 (research/street-projects-audit-2026-11-11.md): the Street Spirit gives the street's
 * projects. Glitch's projects came from the spirit on the connecting street (the job's `connecting`
 * street, catalog.byStreet): items/include/street_spirits.js 1 includes jobs.js, and its talk_to
 * (items/street_spirit.js 279-315, sort_on 53, tooltip "See what's up with this spirit") offers
 * them first (hasJobs -> offerJobs). A spirit offers job types 1, 2 and 4 (jobs.js canOffer 101-103);
 * a group hall (type 3) came from its lot marker (104-106), drawn as the lot (gap 1, below). The board
 * (sign_stake) stays only where no spirit stands in the archive (the Baqala and Ajaya Bliss streets
 * and others: their location XML lists no street_spirit).
 */
/** A hall upgrade's completion line (ours). */
const HALL_UPGRADE_DONE = Object.freeze({
  garden: "Your Group Hall has a Community Garden now, and the hall has grown into a clubhouse. Every member can tend its beds.",
  mining: "Your Group Hall has a Mining Area now, and the hall has grown into a mansion. Every member can mine its rocks.",
  // Lane library408 (I408): the Library Annex stands where the Bookcase was, its first bay holding the Bookcase's books.
  library: "Your Group Hall has a Library now. The Library Annex stands where the Bookcase was, and its books are on the first shelves inside. Members can read there and fill all three bays.",
});

export const SPIRIT_PROJECT_VERB = Object.freeze({ id: 'talk_to', label: 'talk to', tooltip: "See what's up with this spirit" });
/** The bubble's tip above its giver's top: clear of the Enter hint (12 px up, 22 px tall) with 4 px to spare. */
const INDICATOR_LIFT = 38;
let giver = null; // { target, indicator }: the street's spirit, when it gives a project here
let boardIndicator = null;

const spiritOffers = (jobId) => {
  // Lane aptboard (Austin 2026-12-12, "Maybe put it outside in front?"): a tower's restoration (ours) is given by
  // its board, beside the tower's front door on the street (towerBoardSpot), not by the street's spirit.
  if (restoreForJob(jobId)) return false;
  const kind = jobDef(catalog, jobId)?.kind;
  // Lane upkeep: a street's cleanup is given by its spirit as any of its projects; a tower's by the tower's board.
  if (kind === 'upkeep') return UPKEEP_JOBS[jobId]?.kind === 'street';
  return kind === 'street' || kind === 'upgrade';
};

/** The street's selling spirit (game.js spawnVendorNpc; street-spirits-feature vendorSpirit). */
function streetSpirit(engine) {
  return (engine.interactables || []).find(
    (it) => /^street_spirit_/.test(String(it.classId || '')) && it.state?.vendorKey && it.sprite && !it.sprite.destroyed
  ) || null;
}

/** The spirit's headline: its best project not built (offerJobs: given, then open). */
function giverHeadline(engine) {
  if (!giver) return null;
  return headRows(engine).filter((r) => spiritOffers(r.jobId))[0] || null;
}

/** hasJobs (jobs.js 91-96): a project open or under way, not resting between phases or after a build. */
function giverHasJobs(engine) {
  const head = giverHeadline(engine);
  return Boolean(head && (head.status === 'active' || head.status === 'open'));
}

/** Who gives this job on this street: the spirit, else the board. */
function giverFor(jobId) {
  if (lot && lotOffers(jobId)) return lot;
  return giver && spiritOffers(jobId) ? giver : board;
}

/** Does this street need the Job Board: a project not built that no spirit here gives (halls, spirit-less streets)? */
function boardNeeded(tsid, spiritHere) {
  return streetJobs(state, catalog, tsid, Date.now(), opts()).some(
    (r) => r.status !== 'done' && r.status !== 'built' && !(spiritHere && spiritOffers(r.jobId)) && !lotOffers(r.jobId)
  );
}

/** Gap 3: who gives this job on a street, in words ("the Street Spirit"), or '' for the project board. */
const upperFirst = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
function giverNoun(tsid, jobId) {
  if (!catalog || !spiritOffers(jobId)) return '';
  return Number(ecologyForStreet(String(tsid || '').replace(/^L/, 'G'))?.counts?.street_spirit) > 0 ? 'the Street Spirit' : '';
}

function openGiver(engine, from) {
  const head = from === 'board' ? boardHeadline(engine) : giverHeadline(engine);
  if (head) openPanel(engine, head.jobId);
}

/**
 * Report #231: the modern top bar's pills (stats, nameplate with the featured project's line, buttons) as
 * boxes in view px, none where they do not show (Classic draws its chrome outside the world).
 * Measured at most twice a second.
 */
let topBarAt = -Infinity;
let topBarBoxes = [];
function topBarViewBoxes(engine, now = Date.now()) {
  if (now - topBarAt < 500) return topBarBoxes;
  topBarAt = now;
  topBarBoxes = [];
  const canvas = engine.renderer?.canvas;
  if (typeof document === 'undefined' || !canvas?.getBoundingClientRect) return topBarBoxes;
  const c = canvas.getBoundingClientRect();
  if (!c.width) return topBarBoxes;
  const scale = (engine.viewWidth || c.width) / c.width;
  for (const node of document.querySelectorAll('.top-bar > .hud-pill, #street-nameplate')) {
    if (node.offsetParent === null || node.hidden) continue;
    const r = node.getBoundingClientRect();
    if (r.height > 0) topBarBoxes.push({ left: (r.left - c.left) * scale, right: (r.right - c.left) * scale, bottom: (r.bottom - c.top) * scale });
  }
  return topBarBoxes;
}

/** The first view row clear of the top bar over the view columns left..right (0 with nothing there). */
export function topClearOver(boxes, left, right) {
  let y = 0;
  for (const b of boxes || []) if (b.left < right && b.right > left) y = Math.max(y, b.bottom);
  return y;
}

/**
 * #339 (G761): the street's spirit gives a project here while one it offers is not built (resting
 * included: its bubble shows the rest). Run on arrival and, online, whenever the server's project
 * state changes after it (createMp refresh), so a spirit whose state came late still gives.
 */
function syncGiver(engine) {
  if (!catalog || demo) return;
  const spirit = streetSpirit(engine);
  const want = Boolean(spirit) && !waitingWorld() && streetJobs(state, catalog, engine.streetTsid, Date.now(), opts())
    .some((r) => spiritOffers(r.jobId) && r.status !== 'built' && r.status !== 'done');
  if (want && giver && giver.target !== spirit) {
    giver.indicator.destroy();
    giver = null;
  }
  if (want && !giver) spawnGiver(engine, spirit);
  else if (!want && giver) {
    giver.indicator.destroy();
    giver = null;
  }
}

function spawnGiver(engine, target) {
  const ind = createJobIndicator(engine.PIXI, { onClick: () => openGiver(engine, 'spirit'), textureFor: textureFromUrl });
  ind.root.label = 'job-indicator-spirit';
  (engine.fxLayer || engine.entityLayer).addChild(ind.root);
  giver = { target, indicator: ind };
  tickIndicators(engine);
}

/** The bubble's view for a headline (JobManager.as 100-125); `resting`: the spirit's rest countdown (ours). */
function indicatorView(head, now, resting = false) {
  if (!head) return null;
  const job = jobDef(catalog, head.jobId);
  const reqs = phaseRequirements(state, catalog, head.jobId);
  return jobIndicatorView(head, { phases: job?.phases?.length || 1, perc: jobPerc(reqs), now, featured: Boolean(featured && featured.jobId === head.jobId), resting });
}

/**
 * Ours (Austin 2026-11-19, after #520): online, a resting street's spirit counts down to its next
 * project ("Opens in 12 min"); Glitch showed nothing there. When the rest runs out here the server
 * is asked again, so the bubble that follows is its state, not only this page's clock.
 */
function tickRest(head, now) {
  if (!giver || !mpMode) return;
  if (head?.status === 'cooldown') giver.restUntil = Number(head.until) || 0;
  else if (giver.restUntil) {
    giver.restUntil = 0;
    mp?.sync();
  }
}

/** Each frame: the bubbles' text (the countdown ticks each second), their flip, and the spirit's over its head. */
function tickIndicators(engine, now = Date.now()) {
  if (giver) {
    const spr = giver.target?.sprite;
    const root = giver.indicator.root;
    if (spr && !spr.destroyed && !root.destroyed) {
      const head = giverHeadline(engine);
      tickRest(head, now);
      const v = indicatorView(head, now, mpMode);
      giver.indicator.update(v, now);
      // Over the spirit's head and its name (ActionIndicatorView worldDisposableSpriteChangeHandler:
      // y above the display, less the bubble's height), and over our Enter hint, which sits on
      // the same top (game.js: box.top - 12, a 22 px chip), so the two never cover each other.
      root.x = spr.x;
      const want = spr.y - Math.abs(spr._worldHitH || spr.height || 0) - INDICATOR_LIFT;
      // Report #231: down into the view, under the top bar, when the head is too near its top.
      const cam = engine.camera;
      const hit = root.hitArea;
      if (cam && hit && v) {
        const left = spr.x + hit.x - cam.x;
        const clear = topClearOver(topBarViewBoxes(engine, now), left, left + hit.width);
        root.y = jobIndicatorTip({ tip: want, height: -hit.y + 2, viewTop: cam.y + clear + 6, feet: spr.y });
      } else root.y = want;
      giver.bubble = v ? v.main.join(' ') : '';
    }
  }
  if (boardIndicator && !boardIndicator.root.destroyed) {
    const v = indicatorView(boardHeadline(engine), now);
    boardIndicator.update(v, now);
    if (board) board.bubble = v ? v.main.join(' ') : '';
  }
}

function spawnBoard(engine, point) {
  const { PIXI } = engine;
  const spr = new PIXI.Container();
  const sign = new PIXI.Sprite(textureFromUrl(BOARD_ART));
  standOnFeet(sign);
  spr.addChild(sign);
  // Gap 4: the board where no spirit stands carries the same bubble.
  boardIndicator = createJobIndicator(PIXI, { onClick: () => openGiver(engine, 'board'), textureFor: textureFromUrl });
  boardIndicator.root.y = -110 - INDICATOR_LIFT;
  const plate = boardIndicator.root;
  spr.addChild(plate);
  spr.x = point.x;
  spr.y = point.y + 2;
  // Tiny Speck's sign_stake (neither in_background nor in_foreground): a normal item, over the trees.
  spr.zIndex = itemZ(BOARD_CLASS, 1);
  spr._worldHitW = 70;
  spr._worldHitH = 110;
  engine.entityLayer.addChild(spr);
  const head = boardHeadline(engine);
  const job = head ? jobDef(catalog, head.jobId) : null;
  const target = engine.register({
    classId: BOARD_CLASS,
    featureId: STREET_JOBS_FEATURE_ID,
    label: job?.kind === 'upgrade' ? 'Street Upgrade Project' : job?.kind === 'hall' || job?.kind === 'hallup' ? 'Group Hall Project' : job?.kind === 'upkeep' ? 'Cleanup Project' : 'Street Project',
    subtitle: job ? job.title : 'Projects for this street',
    sprite: spr,
  });
  board = { sprite: spr, target, plate };
  drawPlate(engine);
}

/** Gap 4: the givers' bubbles, after a change (each frame keeps them too: tickIndicators). */
function drawPlate(engine) {
  tickIndicators(engine);
}

/*
 * Gap 1 (research/street-projects-audit-2026-11-11.md): the Group Hall lot. A hall (job type 3) is
 * offered by its group_hall_lot_marker, not the spirit or a board (items/include/jobs.js canOffer
 * 104-106): the roped plot and its sign (group_hall_lot_marker.swf, js/group-hall-lot.js), the sign
 * being what you click (its interaction_target) with the job bubble over it (jobs.js onPlayerEnter,
 * items/group_hall_lot_marker.js 63-98, sends the status as the spirit's does). A finished hall
 * hid the lot (quest.js 1838 'visible:false') because its street opened; that street is not in the
 * archive, so here a hall a group owns keeps the lot, with "<group>'s Group Hall" over its sign,
 * and visiting it says the street opens later (G1301, #696, Austin 2026-11-25; lotOwner). Halls
 * are multiplayer only (G331, mergeHalls), so the lot is too.
 */
let lot = null; // { jobId, owner, at, plot, sign, plate, target, indicator, bubble }
/** G1301: the street generation arrive() ran for, and whether this street has a hall (the lot may come or change after). */
let lotGen = -1;
let lotStreet = false;

/** Does the lot give this job (a group hall)? */
const lotOffers = (jobId) => jobDef(catalog, jobId)?.kind === 'hall';

/** The hall the street's lot offers, or null when it shows none (no hall here, or all built). */
function lotHead(engine) {
  if ((!mpMode && !hallDemo()) || demo || !catalog) return null;
  return lotHeadline(streetJobs(state, catalog, engine.streetTsid, Date.now(), opts()), catalog);
}

/** #1129: a hall's group as you read it: your own group by its name, anyone else's as the server names it. */
function hallGroupFor(group, engine = engineRef) {
  return memberHallGroup(group, engine?.query?.('myGroupList', engine));
}

/** G1301: the finished hall a group owns here ({ jobId, group }), or null. */
function lotOwnerHere(engine) {
  if ((!mpMode && !hallDemo()) || demo || !catalog) return null;
  const owner = lotOwner(streetJobs(state, catalog, engine.streetTsid, Date.now(), opts()), catalog, state.jobs);
  const shown = owner && !owner.orphan ? hallGroupFor(state.jobs?.[owner.jobId]?.hall?.group, engine)?.name : '';
  return shown ? { ...owner, group: shown } : owner;
}

/**
 * #1336 (I493): the destinations that sprout directional arms on a built Group Hall's lot signpost.
 * Hall and Backyard appear for every built hall with hallFeatures on; Library sprouts once built,
 * and future annexes can register via the `hallSignpostAnnexes` engine query hook.
 */
function lotSignpostDestinationsFor(engine, owner) {
  if (!owner || owner.orphan || !hallStreetOf(owner.jobId)) return [];
  const built = hallFeatures();
  const extra = built ? engine?.query?.('hallSignpostAnnexes', owner.jobId, engine) : null;
  return lotSignpostDestinations({
    hall: true,
    backyard: built,
    library: built && hallLibraryState(owner.jobId) === 'built',
    annexes: Array.isArray(extra) ? extra : [],
  });
}

/**
 * #1336 (I493): draws the Glitch-style directional wooden signpost arms inside the existing carved
 * lot sign's open lower bay (LOT_NAME_SIGN footprint). Pure Pixi Graphics + crisp Nunito labels.
 */
function buildLotSignpost(PIXI, signpostLayout) {
  const root = new PIXI.Container();
  root.label = 'group-hall-lot-signpost';
  if (!signpostLayout?.arms?.length || !signpostLayout.post) return root;
  const pal = LOT_SIGNPOST.palette;
  const p = signpostLayout.post;
  const post = new PIXI.Graphics();
  post.label = 'group-hall-lot-signpost-post';
  post.roundRect(p.x, p.y, p.w, p.h, 3).fill(pal.postFill).stroke({ color: pal.postStroke, width: 1.5 });
  post.rect(p.x + p.w - 3, p.y + 2, 2.5, Math.max(0, p.h - 4)).fill({ color: pal.postShade, alpha: 0.7 });
  root.addChild(post);
  for (const arm of signpostLayout.arms) {
    const holder = new PIXI.Container();
    holder.label = `group-hall-lot-signpost-arm-${arm.id}`;
    holder.x = arm.x;
    holder.y = arm.y;
    holder.rotation = arm.tiltRad;
    holder.armId = arm.id;
    holder.verbId = arm.verbId;
    holder.armLabel = arm.label;
    holder.armDir = arm.dir;
    const hh = arm.h / 2;
    const board = new PIXI.Graphics();
    board.label = 'group-hall-lot-signpost-board';
    const pts = arm.dir > 0
      ? [arm.left, -hh, arm.right - arm.tip, -hh, arm.right, 0, arm.right - arm.tip, hh, arm.left, hh]
      : [arm.right, -hh, arm.left + arm.tip, -hh, arm.left, 0, arm.left + arm.tip, hh, arm.right, hh];
    board.poly(pts, true).fill(pal.armFill).stroke({ color: pal.armStroke, width: 1.5, join: 'round' });
    // Subtle wood bevel highlight along the top edge and shadow along the bottom edge.
    const innerL = arm.dir > 0 ? arm.left + 2 : arm.left + arm.tip;
    const innerR = arm.dir > 0 ? arm.right - arm.tip : arm.right - 2;
    if (innerR > innerL) {
      board.rect(innerL, -hh + 1.5, innerR - innerL, 1.5).fill({ color: pal.armBevel, alpha: 0.85 });
      board.rect(innerL, hh - 3, innerR - innerL, 1.8).fill({ color: pal.armShade, alpha: 0.85 });
    }
    // Small brass nails pinning each arrow board to the centre timber post.
    const nailY = Math.max(2, hh * 0.42);
    board.circle(0, -nailY, 1.2).fill(pal.nail);
    board.circle(0, nailY, 1.2).fill(pal.nail);
    holder.addChild(board);

    const text = new PIXI.Text({
      text: arm.label,
      style: {
        fontFamily: WORLD_FONT_FAMILY,
        fontSize: arm.fontSize,
        fontWeight: '700',
        fill: pal.textFill,
        stroke: { color: pal.textStroke, width: 2.5 },
        padding: 2,
      },
    });
    text.resolution = 3;
    text.anchor.set(0.5, 0.5);
    text.x = arm.textX;
    text.y = -0.5;
    if (Number(text.width) > arm.textMaxW && arm.textMaxW > 0) text.scale?.set?.(arm.textMaxW / text.width);
    text.label = 'group-hall-lot-signpost-label';
    holder.addChild(text);
    root.addChild(holder);
  }
  return root;
}

/**
 * G1301: the lot as the street's halls want it now: offering one (head), naming its owner, or gone.
 * The owner's row can come after the street is drawn (project_street follows project_world), so
 * each frame on a hall street checks it and redraws the lot when it changes.
 */
function syncLot(engine) {
  const head = lotHead(engine);
  const owner = head ? null : lotOwnerHere(engine);
  const want = head || owner;
  // The hall's building on a finished hall's lot is the held-back hall work (HALL_FEATURES): off, the
  // lot names its owner over the sign as before.
  const built = Boolean(owner) && hallFeatures();
  const level = built ? hallLevelOf(engine, owner.jobId) : null;
  const signpostKey = built ? lotSignpostKey(lotSignpostDestinationsFor(engine, owner)) : '';
  if (lot && want && (lot.owner || '') === (owner?.group || '') && Boolean(lot.orphan) === Boolean(owner?.orphan) && (lot.level ?? null) === level && (lot.signpostKey || '') === signpostKey) return head;
  const at = lot?.at || engine.placement(LOT_PLACEMENT.key)[0] || lotFallback(engine);
  clearLot(engine);
  if (want) (built ? spawnBuiltLot(engine, at, owner, level) : spawnLot(engine, at, want, owner));
  return head;
}

/**
 * Where the lot goes when the plan has no spot for it. The solo hall demo (no plan asks for it): 360 px
 * right of the player. #1122: online (a street built before the catalog came) never by the player,
 * who stands somewhere else each visit: the middle of the street, the same every time.
 */
function lotFallback(engine) {
  if (!mpMode) return besidePlayer(engine);
  const xs = (engine.platforms || []).flatMap((p) => [p.x1, p.x2]).filter(Number.isFinite);
  const worldW = Number(engine.worldW);
  const mid = Number.isFinite(worldW) && worldW > 0 ? worldW / 2 : xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : engine.player.x;
  return floorPoint(engine, mid, engine.player.y);
}

/** The lot's spot at x, with its floor's free room both ways measured (floorRun) so lotFit can slide it as it slides a planned one. */
function floorPoint(engine, x, nearY) {
  const y = floorYAt(engine.platforms, x, nearY);
  const run = floorRun(engine.platforms, x, y, LOT_ART.plot.w + 700);
  return { x, y, room: 2 * Math.max(0, Math.min(x - run.left, run.right - x)) };
}

/** The solo hall demo's lot: 360 px right of the player. */
function besidePlayer(engine) {
  return floorPoint(engine, engine.player.x + 360, engine.player.y);
}

/** Hall stage 1: a pacing Street Spirit's whole walk (vendorPaceBlock), which the shop's boxes and the sign keep clear of. */
function lotWalks(engine, planned) {
  const walkOpts = { hubId: streetMeta(engine.streetTsid).hubId || null, worldW: Number(engine.worldW) || Infinity };
  return (planned.vendor || []).map((v) => vendorPaceBlock(engine.platforms, v, walkOpts)).filter(Boolean);
}

function lotPlanned(engine) {
  const planned = {};
  for (const key of new Set([...Object.keys(LOT_SIGN_BLOCKERS), ...LOT_BLOCK_KEYS])) planned[key] = engine.placement(key);
  return planned;
}

/**
 * hallfit: where a finished hall's lot may stand and what it keeps clear of: its floor run from the
 * plan's point (lotRun, level ground both ways) and every thing on the street a player clicks
 * (js/group-hall-lot-blocks.js lotBlocks: the planned trees, rocks, shrine, beds, furniture and the
 * Street Spirit's walk, the street's signposts, doors and ladder feet).
 */
function lotFitFor(engine, at, layout) {
  const planned = lotPlanned(engine);
  let reserved = [];
  try {
    reserved = engine.street ? streetReservedSpots(engine.street) : [];
  } catch {
    reserved = [];
  }
  const run = lotRun(engine.platforms, at.x, at.y);
  const blocks = lotBlocks(planned, reserved, lotWalks(engine, planned), { treeClasses: engine.population?.treeClasses || [] });
  return lotFit({ ...at, run }, planned, [], layout, { blocks });
}

/**
 * A finished hall's lot (Austin 2026-12-07: "shouldn't it look like a building to enter?"): the
 * hall's building as it stands now (js/group-hall-lot.js lotBuilding: the shack, the clubhouse or
 * the mansion), the group's name on its sign, and the building the door into the hall's street
 * (enterHall: members, or anyone while it is open). The shop's boxes stand past its other end
 * (lotLayout), clear of the building, the sign and any spirit's walk (lotFit). No bubble: a
 * finished hall offers no project.
 */
/** The art a hall lot draws in: its region's (js/group-hall-upgrades.js hallArt), or the solo page's ?hallart=forest|meadow. */
function lotArt(engine, jobId) {
  const qa = mpMode ? '' : String(engine.param?.('hallart') || '');
  return HALL_ART_BUILDINGS[qa] ? qa : hallArt(jobId);
}

function spawnBuiltLot(engine, at, owner, level) {
  const { PIXI } = engine;
  const z = itemZ(LOT_CLASS);
  // The hall's region's own buildings (the Forest's job 13, the Meadow's job 17), else Tiny Speck's
  // placeholders. QA (solo): &hallart=forest|meadow shows that region's on the hall demo's lot.
  const own = HALL_ART_BUILDINGS[lotArt(engine, owner.jobId)];
  // hallfit: a lot's own scale (LOT_FIT_SCALES: Welldale's mansion at 0.95).
  const building = lotBuilding(level, own ? own[Math.max(0, Math.min(2, Number(level) || 0))] : null, lotFitScale(owner.jobId, level));
  const layout = lotLayout(building);
  // hallfit: no piece of it over a tree, a rock, the shrine, a spirit's walk, a signpost or a door (lotFit's rule).
  const fit = lotFitFor(engine, at, layout);
  const side = fit.side;
  const point = { x: fit.x, y: Number.isFinite(fit.y) ? fit.y : at.y };
  const hires = wantsHiresDecos(engine.resolution || 1);
  const deco = (name) => textureFromUrl(decoUrl(`assets/decos/groddle/${name}.png`, { hires }));
  // The building: behind everyone, as the plot was (in_background), its floor line behind the lot's (LOT_BUILDING_SETBACK).
  const house = new PIXI.Container();
  house.label = 'group-hall-lot-building';
  house.x = point.x;
  house.y = point.y;
  house.zIndex = z;
  const art = new PIXI.Sprite(building.src ? textureFromUrl(building.src) : deco(building.sprite));
  const size = () => {
    if (art.destroyed) return;
    art.width = building.pw;
    art.height = building.ph;
  };
  size();
  if (art.texture?.source && !isLoaded(art.texture.source)) onLoaded(art.texture.source, size);
  art.x = -building.pw / 2;
  art.y = lotBuildingTop(building);
  house.addChild(art);
  // hallfit: a building with its own name board (the Forest and Meadow shacks' plank over the door) carries the
  // group's name there, in the world's nameplate lettering.
  const plank = building.plank;
  // hallrules: a hall with no members says so where its group's name was.
  const signName = owner.orphan ? OWNED_TEXT.orphan : owner.group;
  const plankWords = plank ? signWords({ signText: signName, signClass: LOT_NAME_SIGN.signClass, w: (plank.w - 24) * building.scale }) : null;
  if (plankWords) {
    const fontSize = signName.length > 18 ? 12 : signName.length > 12 ? 14 : 17;
    // Cream letters edged dark, as the world's nameplates (the sign's mud-brown letters were lost on the plank's wood).
    const plate = new PIXI.Text({ text: plankWords.text, style: { ...plankWords.style, fontSize, fill: 0xfff3d6, stroke: { color: 0x3a2410, width: 3 }, padding: 3 } });
    plate.resolution = 3;
    plate.anchor.set(0.5, 0.5);
    plate.x = art.x + (plank.x + plank.w / 2) * building.scale;
    plate.y = art.y + (plank.y + plank.h / 2) * building.scale;
    // A long name on the plank shrinks to it.
    const room = (plank.w - 24) * building.scale;
    if (Number(plate.width) > room) plate.scale?.set?.(room / plate.width);
    plate.label = 'group-hall-lot-plank-name';
    house.addChild(plate);
  }
  house._worldHitW = building.pw;
  house._worldHitH = Math.max(building.ph, -lotBuildingTop(building));
  // The group's name on its sign, at the building's far end from the boxes.
  const sign = new PIXI.Container();
  sign.label = 'group-hall-lot-sign';
  // The hall's name sign on its posts (ours, Grok Bot's hall pack): the @3x file draws at its 1x size.
  const k = LOT_NAME_SIGN.scale;
  const board = new PIXI.Sprite(textureFromUrl(LOT_NAME_SIGN.url));
  board.scale.set(k);
  board.x = -LOT_NAME_SIGN.w / 2;
  board.y = -LOT_NAME_SIGN.h;
  sign.addChild(board);
  const area = LOT_NAME_SIGN.text;
  const words = signWords({ signText: signName, signClass: LOT_NAME_SIGN.signClass, w: (area.w - 6) * k });
  if (words) {
    const text = new PIXI.Text({ text: words.text, style: { ...words.style, fontSize: signName.length > 18 ? 10 : signName.length > 12 ? 12 : 14, padding: 2 } });
    text.resolution = 3;
    text.anchor.set(0.5, 0.5);
    // The panel's flat middle, hung from the beam.
    text.x = -LOT_NAME_SIGN.w / 2 + (area.x + area.w / 2) * k;
    text.y = -LOT_NAME_SIGN.h + (area.y + area.h / 2) * k;
    text.label = 'group-hall-lot-name';
    sign.addChild(text);
  }
  // A split lot's sign stands where lotFit found it room (its own floor), else at the building's end.
  sign.x = fit.split ? fit.sign : point.x + side * layout.sign.x;
  // #1273: on the walk line at its own x (followed along the lot's floor), not the lot's height.
  sign.y = walkFloorAt(engine.platforms, point, sign.x, fit.split && Number.isFinite(fit.signY) ? fit.signY : null) + 4;
  // #1336 (I493): directional multi-arm signpost mounted inside the same fitted lot sign footprint.
  const signpostDests = lotSignpostDestinationsFor(engine, owner);
  const buildingDir = fit.split ? (point.x >= sign.x ? 1 : -1) : (side >= 0 ? 1 : -1);
  const signpostLayout = lotSignpostLayout(signpostDests, { side: buildingDir });
  const signpostKey = lotSignpostKey(signpostDests);
  if (signpostLayout.count > 0) sign.addChild(buildLotSignpost(PIXI, signpostLayout));
  sign._signpostLayout = signpostLayout;
  sign.zIndex = itemZ(LOT_CLASS, 0.01);
  sign._worldHitW = LOT_NAME_SIGN.w;
  sign._worldHitH = LOT_NAME_SIGN.h;
  engine.entityLayer.addChild(house, sign);
  // Stage 3 (features/hall-extras-feature.js): the group's crest, standing on its name sign's beam.
  engine.query?.('hallSignShown', { group: owner.group, job: owner.jobId, x: sign.x, y: sign.y - LOT_NAME_SIGN.h + 14, at: 'over', size: 44, z: sign.zIndex }, engine);
  const label = ownerLabel(owner);
  const subtitle = owner.orphan ? OWNED_TEXT.orphanFrees(orphanDays(owner.frees)) : hallStreetOpen(owner.jobId) ? HALL_TEXT.openStreet : OWNED_TEXT.closed;
  const target = engine.register({ classId: LOT_CLASS, featureId: STREET_JOBS_FEATURE_ID, label, subtitle, sprite: house, state: { building: building.name } });
  const signTarget = engine.register({ classId: LOT_CLASS, featureId: STREET_JOBS_FEATURE_ID, label, subtitle, sprite: sign, state: { building: building.name, signpost: true } });
  const indicator = createJobIndicator(PIXI, { onClick: () => openLot(engine), textureFor: textureFromUrl });
  lot = { jobId: owner.jobId, owner: owner.group, orphan: Boolean(owner.orphan), frees: owner.frees || 0, level, building, layout, fit, at, plot: house, sign, plate: null, target, signTarget, indicator, bubble: '', x: point.x, side, signText: words?.text || '', signpost: signpostLayout, signpostKey };
  engine.setData('streetJobLot', owner.jobId);
  engine.setData('streetJobLotX', String(Math.round(point.x)));
  engine.setData('streetJobLotBuilding', building.name);
  engine.setData('streetJobLotArt', building.art || 'placeholder');
  engine.setData('streetJobLotPlank', plankWords ? plankWords.text : '');
  engine.setData('streetJobLotSignpost', signpostLayout.arms.map((a) => a.id).join(','));
  // QA (hallfit): 'clear', or what it could not keep clear of (the least overlap the floor allowed).
  const hits = fit.hits.map((h) => `${h.piece}:${h.key}:${h.px}`).join(',');
  engine.setData('streetJobLotFit', fit.clear ? 'clear' : hits || 'overlap');
  if (!fit.clear) console.warn(`[hall lot] ${building.name} on ${engine.streetTsid} has no clear spot: ${hits}`);
}

function spawnLot(engine, at, head, owner = null) {
  const { PIXI } = engine;
  const z = itemZ(LOT_CLASS);
  // The sign clear of the shrine, trees and the rest (lotFit): slid along its floor, or facing the other way.
  const planned = lotPlanned(engine);
  // A spirit's walk is kept clear for the members' shop, which is the held-back hall work's.
  // #1223: an owned lot's name plate over its sign is kept clear with it.
  const layout = lotLayout(null, { plate: Boolean(owner) });
  const fit = hallFeatures() ? lotFit(at, planned, lotWalks(engine, planned), layout) : lotFit(at, planned, [], layout, { shop: false });
  const side = fit.side;
  const point = { x: fit.x, y: fit.x === at.x ? at.y : floorYAt(engine.platforms, fit.x, at.y) };
  // The plot: in_background (group_hall_lot_marker.js 134), behind everyone in the line along the rope.
  const plot = new PIXI.Sprite(textureFromUrl(LOT_ART.plot.url));
  plot.label = 'group-hall-lot-plot';
  plot.x = point.x + side * LOT_ART.plot.x;
  plot.y = point.y + LOT_ART.plot.y;
  plot.scale.x = side;
  plot.zIndex = z;
  // The sign (DefineSprite 3, interaction_target): its post's foot at the item's origin line.
  const sign = new PIXI.Container();
  sign.label = 'group-hall-lot-sign';
  const art = new PIXI.Sprite(textureFromUrl(LOT_ART.sign.url));
  art.x = -LOT_ART.sign.w / 2;
  art.y = -LOT_ART.sign.h;
  sign.addChild(art);
  sign.x = point.x + side * LOT_SIGN_X;
  sign.y = point.y;
  sign.zIndex = itemZ(LOT_CLASS, 0.01);
  sign._worldHitW = Math.ceil(LOT_ART.sign.w);
  sign._worldHitH = Math.ceil(LOT_ART.sign.h);
  engine.entityLayer.addChild(plot, sign);
  // Job 13 D (the hall work's): the build's stage on the plot, in front of it and behind the sign.
  let stage = null;
  if (!owner && hallFeatures()) {
    // The hall's region's stages (job 13 and 15 in the Forest, job 17 in the Meadow).
    const urls = lotStageUrls(lotArt(engine, head.jobId));
    stage = new PIXI.Sprite(textureFromUrl(urls[0]));
    stage.urls = urls;
    stage.label = 'group-hall-lot-stage';
    stage.anchor?.set?.(0.5, 1);
    stage.x = point.x + side * LOT_STAGES.dx;
    stage.y = point.y + LOT_PLOT_FRONT - LOT_STAGES.lift;
    stage.scale.x = side;
    stage.zIndex = itemZ(LOT_CLASS, 0.005);
    stage.visible = false;
    stage.stage = 0;
    engine.entityLayer.addChild(stage);
  }
  // G1301: a hall a group owns names it over the sign, in the world's nameplate lettering (ours:
  // Glitch renamed the hall's own location after the group, quest.js 1846-1852, which is not here).
  let plate = null;
  if (owner) {
    // #1255: a name over the sign, not on it: a world label, left out of a Snap.
    // #1223: wrapped to the width the fit keeps clear (LOT_OWNER_PLATE), over trees and animals.
    plate = makeWorldLabel(PIXI, { text: ownerLabel(owner), style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0xfff6dc, stroke: { color: 0x3a2a18, width: 3 }, padding: 2, align: 'center', wordWrap: true, breakWords: true, wordWrapWidth: LOT_OWNER_PLATE.wrap, lineHeight: LOT_OWNER_PLATE.lineH } });
    plate.resolution = 3;
    anchorBottomCentre(plate, 'text');
    plate.label = 'group-hall-lot-owner';
    plate.x = sign.x;
    plate.y = sign.y - LOT_ART.sign.h - LOT_OWNER_PLATE.gap;
    plate.zIndex = WORLD_LABEL_Z;
    engine.entityLayer.addChild(plate);
    // Stage 3 (features/hall-extras-feature.js): the group's crest by its name.
    engine.query?.('hallSignShown', { group: owner.group, job: head.jobId, x: plate.x, y: plate.y, w: plate.width, z: plate.zIndex }, engine);
  }
  const target = owner
    ? engine.register({ classId: LOT_CLASS, featureId: STREET_JOBS_FEATURE_ID, label: ownerLabel(owner), subtitle: owner.orphan ? OWNED_TEXT.orphanFrees(orphanDays(owner.frees)) : hallStreetOpen(head.jobId) ? HALL_TEXT.openStreet : OWNED_TEXT.closed, sprite: sign })
    : engine.register({ classId: LOT_CLASS, featureId: STREET_JOBS_FEATURE_ID, label: LOT_TEXT.label, subtitle: LOT_TEXT.desc, sprite: sign });
  const indicator = createJobIndicator(PIXI, { onClick: () => openLot(engine), textureFor: textureFromUrl });
  indicator.root.label = 'job-indicator-lot';
  indicator.root.x = sign.x;
  indicator.root.y = sign.y - LOT_ART.sign.h - 4;
  // A hall a group owns offers nothing: no bubble over its sign.
  if (!owner) (engine.fxLayer || engine.entityLayer).addChild(indicator.root);
  lot = { jobId: head.jobId, owner: owner?.group || '', orphan: Boolean(owner?.orphan), frees: owner?.frees || 0, at, plot, sign, plate, stage, target, indicator, bubble: '', x: point.x, side };
  engine.setData('streetJobLot', head.jobId);
  engine.setData('streetJobLotX', String(Math.round(point.x)));
}

function clearLot(engine) {
  if (!lot) return;
  lot.indicator.destroy();
  if (engine?.unregister) {
    engine.unregister(lot.target);
    if (lot.signTarget) engine.unregister(lot.signTarget);
  }
  if (!lot.sign.destroyed) lot.sign.destroy({ children: true });
  if (!lot.plot.destroyed) lot.plot.destroy({ children: true });
  if (lot.plate && !lot.plate.destroyed) lot.plate.destroy();
  if (lot.stage && !lot.stage.destroyed) lot.stage.destroy();
  lot = null;
  engine?.setData('streetJobLotStage', '');
  engine?.setData('streetJobLot', '');
  engine?.setData('streetJobLotX', '');
  engine?.setData('streetJobLotBuilding', '');
  engine?.setData('streetJobLotArt', '');
  engine?.setData('streetJobLotSignpost', '');
}

/**
 * offerJobs (jobs.js 124-158): the lot's hall, given or open. A hall a group owns leads into its
 * street when it has one (G1312, features/group-hall-street-feature.js enterHall: members only),
 * else says its street is not open yet (G1301).
 */
function openLot(engine, verbId = 'enter') {
  if (lot?.owner) {
    // hallrules: a hall with no members is shut until its lot is free.
    if (lot.orphan) engine.toast(`${OWNED_TEXT.orphan}. ${OWNED_TEXT.orphanFrees(orphanDays(lot.frees))}`, 3200);
    else if (hallStreetOf(lot.jobId)) {
      if (verbId === 'enter_backyard') enterBackyard(engine, lot.jobId);
      else if (verbId === 'enter_library') {
        if (engine.query?.('hallLibraryEnter', String(lot.jobId), engine) !== true) enterHall(engine, lot.jobId);
      } else if (verbId && verbId !== 'enter' && engine.query?.('hallAnnexEnter', { jobId: String(lot.jobId), verbId }, engine) === true) {
        return;
      } else enterHall(engine, lot.jobId);
    } else engine.toast(`${OWNED_TEXT.name(lot.owner)}. ${OWNED_TEXT.closed}`, 3200);
    return;
  }
  const head = lotHead(engine);
  if (head) openPanel(engine, head.jobId);
}

/**
 * Each frame: the bubble; a hall built while you watch takes the offer away (quest.js 1838), and
 * once the server's row says which group owns it the lot names that group (G1301).
 */
function tickLot(engine, now) {
  if (lotGen !== generation || !lotStreet) return;
  // hallux idea: a built hall's sign says how long its open house has left.
  if (lot?.owner && lot.target) {
    const left = lot.orphan ? 0 : Number(engine.query?.('hallOpenMinutes', lot.jobId)) || 0;
    const base = lot.orphan ? OWNED_TEXT.orphanFrees(orphanDays(lot.frees)) : hallStreetOpen(lot.jobId) ? HALL_TEXT.openStreet : OWNED_TEXT.closed;
    // I1226: the group's own words, who can join and how many are in it (features/hall-sign-about-feature.js).
    const about = lot.orphan ? null : engine.query?.('hallSignWords', lot.jobId, engine) || null;
    const line = about?.line || base;
    const openLine = left > 0 ? HALL_TEXT.openHouseLeft(left) : '';
    const subtitle = openLine && !about ? `${line} · ${openLine}` : line;
    const note = about ? [openLine, about.note].filter(Boolean).join(' · ') : '';
    if (lot.target.subtitle !== subtitle || (lot.target.homeNote || '') !== note) {
      for (const t of [lot.target, lot.signTarget]) if (t) Object.assign(t, { subtitle, homeNote: note, homeMark: note ? 'group' : '' });
      engine.setData?.('streetJobLotOpen', String(left));
    }
  }
  const head = syncLot(engine);
  if (!head) grandOpening(engine, now);
  if (!lot || !head) return;
  lot.jobId = head.jobId;
  // hallux #9 and #6: a claimed hall's bubble names who builds it, and its clock in the last half hour.
  const hall = state.jobs?.[head.jobId]?.hall || null;
  const v = lotClaimView(indicatorView(head, now), hall, hall?.claimed ? buildProgress(engine, head.jobId) : 0, now);
  lot.indicator.update(v, now);
  lot.bubble = v ? v.main.join(' ') : '';
  const claimer = hall?.claimed && !hall.owned ? hallGroupFor(hall.group, engine)?.name : '';
  const label = claimer ? HALL_TEXT.buildingName(claimer) : LOT_TEXT.label;
  if (lot.target && lot.target.label !== label) {
    lot.target.label = label;
    engine.setData?.('streetJobLotLabel', label);
  }
  if (lot.stage) syncLotStage(engine, head.jobId);
}

/**
 * hallux #7: "Finish Up and Party On": a hall finished while you stand on its street throws a short
 * party over its lot (three confetti bursts, new-ur-party.js's bits). Ours: Glitch's phase was named
 * for a party the archive does not hold.
 */
let lotParty = [];
function partyOnLot(engine) {
  const PIXI = engine?.PIXI;
  const fx = engine?.fxLayer || engine?.entityLayer;
  if (!PIXI?.Container || !fx || !lot) return;
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    const layer = new PIXI.Container();
    layer.label = 'group-hall-lot-party';
    layer.eventMode = 'none';
    layer.x = lot.x + (i - 1) * 90;
    layer.y = lot.sign.y - LOT_ART.sign.h;
    const bits = burstBits(['mix', 'shiny', 'mix'][i] || 'mix').map((bit) => {
      const g = new PIXI.Graphics();
      g.rect(-bit.w / 2, -bit.h / 2, bit.w, bit.h).fill(bit.colour);
      layer.addChild(g);
      return { g, bit };
    });
    layer.visible = false;
    fx.addChild(layer);
    lotParty.push({ layer, bits, at: now + i * 450 });
  }
  engine.setData?.('streetJobLotParty', String(now));
  engine.playSound?.('COMPLETE_QUEST_REQUIREMENT', { volume: 0.5 });
}

function tickLotParty(now = Date.now()) {
  if (!lotParty.length) return;
  lotParty = lotParty.filter((b) => {
    const t = (now - b.at) / 1000;
    if (b.layer.destroyed || t * 1000 > NEW_UR_PARTY.burstMs) {
      if (!b.layer.destroyed) b.layer.destroy({ children: true });
      return false;
    }
    if (t < 0) return true;
    b.layer.visible = true;
    const fade = Math.min(1, Math.max(0, (NEW_UR_PARTY.burstMs / 1000 - t) / 0.6));
    for (const { g, bit } of b.bits) {
      const p = bitAt(bit, t);
      g.x = p.x;
      g.y = p.y;
      g.rotation = bit.spin * t;
      g.alpha = fade;
    }
    return true;
  });
}

/**
 * The grand opening (ours, Austin 2026-12-09): a hall finished before the finish moment went live
 * (v0.100.0) throws its lot party once for each member, on their first visit to its lot street, with
 * the members' card (group-hall-social-feature hallGrandOpening decides and remembers it). Asked at most
 * once a second while the owner's row and the player's groups arrive. Nothing is granted.
 */
let openingAskedAt = 0;
function grandOpening(engine, now = Date.now()) {
  if (!lot?.owner || lot.orphan || !lot.jobId || now - openingAskedAt < 1000) return false;
  // Online, or the hall demo's &hallopening=1 (js/hall-demo.js: its hall finished before the moment).
  if (!mpMode && !hallDemo()?.opening) return false;
  openingAskedAt = now;
  const row = state.jobs?.[lot.jobId];
  const hall = row?.hall;
  if (!hall?.owned || !(hall.group?.id > 0)) return false;
  const ask = { job: lot.jobId, group: { id: hall.group.id, name: hall.group.name }, doneAt: row.doneAt };
  if (engine.query?.('hallGrandOpening', ask, engine) !== true) return false;
  partyOnLot(engine);
  engine.setData?.('streetJobGrandOpening', lot.jobId);
  return true;
}

function clearLotParty() {
  for (const b of lotParty) if (!b.layer.destroyed) b.layer.destroy({ children: true });
  lotParty = [];
}

/** The build's progress over all its phases (0 to 1): the phases done and the share of this one (jobPerc). */
function buildProgress(engine, jobId) {
  const job = jobDef(catalog, jobId);
  if (!job?.phases?.length) return 0;
  const status = jobStatus(state, catalog, jobId, Date.now(), { ...opts(), street: engine.streetTsid });
  if (status.status === 'done' || status.status === 'built') return 1;
  const phase = Math.min(status.phase || 0, job.phases.length - 1);
  return Math.min(1, (phase + jobPerc(phaseRequirements(state, catalog, jobId))) / job.phases.length);
}

/** Job 13 D (job 15's frame, job 17 D in the Meadow): the stage the lot shows (QA &lotstage=1|2|3 in the solo hall demo). */
function syncLotStage(engine, jobId) {
  const raw = mpMode ? null : engine.param?.('lotstage');
  const qa = raw != null && raw !== '' ? Number(raw) : NaN;
  const want = qa >= 0 && qa <= 3 ? Math.floor(qa) : lotStage(buildProgress(engine, jobId));
  if (lot.stage.stage === want) return;
  lot.stage.stage = want;
  lot.stage.visible = want > 0;
  if (want) lot.stage.texture = textureFromUrl((lot.stage.urls || LOT_STAGES.urls)[want - 1]);
  engine.setData?.('streetJobLotStage', String(want));
  engine.setData?.('streetJobLotStageArt', want ? String((lot.stage.urls || LOT_STAGES.urls)[want - 1]).replace(/^.*\/|@3x\.webp$/g, '') : '');
}

function signpostTsids(street) {
  const out = [];
  for (const s of street?.signposts || []) for (const c of s.connects || []) if (c?.tsid) out.push(c.tsid);
  return out;
}

/**
 * Crossed planks over each closed arm. Arm layout mirrors street-render.js
 * buildSignpostSprite (post 246 px, arms every 28 px from 32 px below the
 * top, alternating right/left, width 18 + 9 per letter clamped 100..220,
 * holder scale 0.8, first four connections shown).
 */
const SIGN_SCALE = 0.8;
const SIGN_POST_H = 246;
function drawBarricades(engine) {
  clearBarricades();
  // #520: online, which roads stand closed is the server's to say.
  if (waitingWorld()) return;
  const street = engine.street;
  if (!street?.signposts?.length || !street.bounds) return;
  const { PIXI } = engine;
  for (const s of street.signposts) {
    const shown = (s.connects || []).filter((c) => c && (c.label || c.tsid)).slice(0, SIGN_ARMS);
    const closed = shown.filter((c) => roadClosure(state, catalog, c.tsid, [c.tsid], opts()));
    if (!closed.length) continue;
    const pos = worldToScreen(street, s.x, s.y);
    const wrap = new PIXI.Container();
    wrap.x = pos.x;
    wrap.y = pos.y;
    wrap.zIndex = 7;
    shown.forEach((c, i) => {
      if (!closed.includes(c)) return;
      const left = Boolean(i % 2);
      const label = c.label || c.tsid || 'Somewhere';
      const armW = signArmWidth(PIXI, label);
      const art = new PIXI.Sprite(textureFromUrl(BARRICADE_ART));
      art.anchor.set(0.5, 0.5);
      art.scale.set(0.085);
      art.alpha = 0.95;
      art.rotation = ((left ? 5.5 : -5.5) * Math.PI) / 180;
      // Nailed just past the arm's tip so the street name stays readable.
      art.x = (left ? -1 : 1) * (2 + armW + 18) * SIGN_SCALE;
      art.y = (-SIGN_POST_H + i * 28 + 32) * SIGN_SCALE;
      wrap.addChild(art);
    });
    // #1255: words beside the post, not on its planks: a world label, left out of a Snap.
    const tag = makeWorldLabel(PIXI, { text: closed.length === 1 ? `${closed[0].label}: under construction` : `${closed.length} roads under construction`, style: {
      // G903: the signposts' own Nunito, as the arms (R17: the world font, js/world-text.js).
      fontFamily: WORLD_FONT_FAMILY,
      fontSize: 11,
      fontWeight: '700',
      fill: 0xfff6dc,
      stroke: { color: 0x3b2f22, width: 3 },
    } });
    tag.anchor.set(0.5, 0);
    tag.y = (-SIGN_POST_H + Math.min(shown.length, 4) * 28 + 40) * SIGN_SCALE;
    // The planks say it from afar; the words only show close up, in front
    // of the avatar so its head never hides them.
    const tagWrap = new PIXI.Container();
    tagWrap.x = pos.x;
    tagWrap.y = pos.y;
    tagWrap.zIndex = 8001;
    tagWrap.visible = false;
    tagWrap.addChild(tag);
    wrap.barricadeTag = tagWrap;
    engine.entityLayer.addChild(wrap, tagWrap);
    barricades.push(wrap, tagWrap);
  }
}

function clearBarricades() {
  for (const b of barricades) if (!b.destroyed) b.destroy({ children: true });
  barricades = [];
}

function drawFlora(engine) {
  clearFlora();
  const option = appliedUpgrade(state, catalog, engine.streetTsid);
  if (!option) return;
  const kinds = upgradeFeatures(option).flora;
  if (!kinds.length) return;
  const art = kinds.flatMap((k) => FLORA_ART[k] || []);
  const points = engine.placement('street-job-flora');
  points.forEach((p, i) => {
    const spr = new engine.PIXI.Sprite(textureFromUrl(`assets/decos/groddle/${art[i % art.length]}.png`));
    anchorBottomCentre(spr, 'deco');
    spr.scale.set(0.55);
    spr.x = p.x;
    spr.y = p.y + 6;
    spr.zIndex = 1;
    engine.entityLayer.addChild(spr);
    flora.push(spr);
  });
}

function clearFlora() {
  for (const f of flora) if (!f.destroyed) f.destroy();
  flora = [];
}

/* ------------------------------------------------------------------ */
/* Rewards                                                              */
/* ------------------------------------------------------------------ */

/**
 * quests/job_*.js job_complete and job_complete_performance award with
 * stats_add_xp(n, false), so the iMG takes the mood bonus. Returns the
 * rewards with the iMG that landed.
 */
function payout(engine, rewards = {}) {
  const { xp = 0, currants = 0, mood = 0, energy = 0, favor = [] } = rewards || {};
  const pc = engine.pc;
  const landed = xp ? grantMoodXp(pc, xp) : 0;
  if (currants) {
    pc.currants = (pc.currants || 0) + currants;
    noteCurrants(pc, currants, 'project', { l: 'Project rewards' });
  }
  // G289: job_complete pays mood and energy through metabolics_add_mood /
  // metabolics_add_energy, refused while dead (and energy while Super Pooped),
  // capped at the tank (inc_metabolics.js 40-53, 79-86; quests/job_cw_test.js
  // 172-173 keeps the returned change as the reward). Report what landed.
  const moodLanded = mood > 0 ? gainMetabolic(pc, 'mood', mood) : 0;
  const energyLanded = energy > 0 ? gainMetabolic(pc, 'energy', energy) : 0;
  const ledger = pc.giantFavor;
  for (const f of favor) {
    if (!f?.points || !ledger) continue;
    const giants = f.giant === 'all' ? Object.keys(GIANTS) : [f.giant === 'tii' ? 'ti' : f.giant];
    // stats_add_favor_points: capped at the emblem target with its prompt (pc.addGiantFavor, inc_stats.js 975-996).
    if (typeof pc.addGiantFavor === 'function') pc.addGiantFavor(f.giant === 'all' ? 'all' : giants[0], f.points);
    else for (const g of giants) ledger[g] = Math.max(0, Number(ledger[g]) || 0) + f.points;
  }
  return { ...(rewards || {}), xp: landed, mood: moodLanded, energy: energyLanded };
}

function rewardBits(r) {
  const bits = [];
  if (r.xp) bits.push(`+${r.xp.toLocaleString()} iMG`);
  if (r.currants) bits.push(`+${r.currants.toLocaleString()} currants`);
  if (r.mood) bits.push(`+${r.mood.toLocaleString()} mood`);
  if (r.energy) bits.push(`+${r.energy.toLocaleString()} energy`);
  for (const f of r.favor || []) {
    if (!f.points) continue;
    const who = f.giant === 'all' ? 'favor with every Giant' : `${giantDisplayName(f.giant)} favor`;
    bits.push(`+${f.points.toLocaleString()} ${who}`);
  }
  for (const it of r.items || []) bits.push(`+${it.count} ${itemLabel(it.classTsid, it.count)}`);
  return bits;
}

function grantItems(engine, items) {
  for (const it of items) {
    if (catalog.items?.[it.classTsid]) {
      const meta = catalog.items[it.classTsid];
      ensureItem(it.classTsid, { label: meta.label, desc: meta.desc, baseCost: meta.baseCost, stackMax: meta.stackMax });
    }
    // A whole trophy goes to furniture storage (#876); pieces are pack items.
    if (isTrophyDecor(it.classTsid)) giveTrophy(engine, it.classTsid, it.count);
    else addItem(engine.inv, it.classTsid, it.count);
    // collection_street_creator_* count in_inventory pieces.
    if (/^trophy_street_creator_/.test(it.classTsid)) engine.achievement(`in_inventory:${it.classTsid}`, 1);
  }
  grantFinishedTrophies(engine);
}

/**
 * The collection badges' trophy (planStreetTrophies): one of each piece goes, the whole trophy
 * comes, once a family.
 */
function grantFinishedTrophies(engine) {
  if (!engine?.inv) return;
  const plans = planStreetTrophies(state, engine.unlockedAchievements, (cls) => countItem(engine.inv, cls));
  for (const plan of plans) {
    state.trophiesGranted.push(plan.family);
    // Guard (report 99): one trophy a class. A save holding it, in the pack or at home (storage, a room,
    // a trophy case: trophyOwned, #876), with no record of giving it is only recorded: it keeps its pieces and gets no second.
    if (trophyOwned(engine, plan.trophy) > 0) continue;
    for (const cls of plan.take) removeItem(engine.inv, cls, 1);
    grantItems(engine, [{ classTsid: plan.trophy, count: 1 }]);
    const name = itemLabel(plan.trophy);
    engine.pushActivity(trophyGotText(plan.take.length === 5 ? `Your five pieces became the ${name}!` : `You got the ${name}!`));
  }
  if (plans.length) {
    piecesOwned = new Set(TROPHY_PIECES.filter((cls) => countItem(engine.inv, cls) > 0));
    engine.refreshPack?.();
    engine.save?.();
  }
}

/**
 * Report 97: pieces reach the pack from a project's reward (solo, or online through the site's
 * ledger, which puts a reward settled while you were away straight into the save), a trade, a
 * gift, mail or the ground, so the pack is watched, as for the Egg Hunter's eggs: each piece counts
 * for its badge the first time it shows up (and every piece held at the first look, so a save
 * that already holds all five gets its trophy on load). Then the trophy exchange runs.
 */
let piecesOwned = null;
let piecesCheckAt = 0;
function tickTrophyPieces(engine, now) {
  if (!engine?.inv || now < piecesCheckAt) return;
  piecesCheckAt = now + 1000;
  const owned = TROPHY_PIECES.filter((cls) => countItem(engine.inv, cls) > 0);
  const fresh = piecesOwned ? owned.filter((cls) => !piecesOwned.has(cls)) : owned;
  piecesOwned = new Set(owned);
  for (const cls of fresh) engine.achievement?.(`in_inventory:${cls}`, 1);
  grantFinishedTrophies(engine);
}

/**
 * A phase helped with (record / markContributed): #860, the job_contributions badges (Interested
 * Party to Deeply Concerned Citizen) show the phases counted in state.phasesContributed, and
 * one reached is granted (achievements/*.js group_count on job_contributions).
 */
function creditPhase(engine, res) {
  showPhaseCount(engine);
  if (!res?.newPhase) return;
  for (const badge of contributionBadgesReached(res.distinctPhases)) engine.grantAchievement(badge);
}

/** The distinct phases helped with, onto the badges' rows (progress only). */
function showPhaseCount(engine) {
  engine?.achievementGroup?.('job_contributions', state.phasesContributed || []);
}

function afterContribution(engine, res) {
  creditPhase(engine, res);
  if (res.phaseReady) finishPhase(engine, res.jobId || panelJobId);
}

/** Source completion text -> { header, pages } split on <split butt_txt="..."/>. */
function completionPages(html, vars) {
  const text = jobText(html, vars);
  const header = plainText(text.match(/^<b>([\s\S]*?)<\/b>/)?.[1] || '');
  const body = text.replace(/^<b>[\s\S]*?<\/b>(?:<br\s*\/?>)*/, '');
  const pages = [];
  const re = /<split\s+butt_txt="([^"]*)"\s*\/?>/g;
  let last = 0;
  let m;
  while ((m = re.exec(body))) {
    pages.push({ text: plainText(body.slice(last, m.index)), response: m[1] });
    last = re.lastIndex;
  }
  pages.push({ text: plainText(body.slice(last)), response: 'Continue' });
  return { header, pages: pages.filter((p) => p.text) };
}

function finishPhase(engine, jobId) {
  // A shared project's phases are settled by the server (project_reward).
  if (shared(jobId)) return;
  if (!phaseIsComplete(state, catalog, jobId)) return;
  if (work?.jobId === jobId) stopWork(engine, '');
  const job = jobDef(catalog, jobId);
  const ownedCount = engineCollectionOwnedCounter(engine, {
    bonus: (cls) => {
      const m = String(cls || '').match(/^trophy_street_creator_(dirt|earth|rock|wood)_piece[1-5]$/);
      return m && state.trophiesGranted.includes(m[1]) ? 1 : 0;
    },
  });
  const out = settlePhase(state, catalog, jobId, Date.now(), Math.random, ownedCount ? { ownedCount } : null);
  if (!out.ok) return;
  if ((demo && engine.param('jobautoplay')) || extAuto?.jobId === jobId) {
    // QA autoplay runs straight through the source phase delays.
    const row = state.jobs[jobId];
    if (row) row.readyAt = 0;
  }
  const paid = payout(engine, out.rewards);
  const paidPerformance = payout(engine, out.performance);
  grantItems(engine, out.performance.items);
  // quest.js 1671, 1715-1719: a type 5 job (restore) has no top five.
  if (countsForBadges(job)) engine.achievement(PHASE_WINNER_COUNTER, 1);
  const bits = [...rewardBits(paid), ...rewardBits(paidPerformance)];
  // Report #425: a solo project's divisor is its distance from the start's (js/street-jobs-solo.js).
  const d = jobDivisor(job);
  const solo = job.kind === 'restore' || job.kind === 'season'
    ? ''
    : `Solo amounts are 1/${d} of the original multiplayer totals, and the phase rewards scale by the same 1/${d}. ${topRewardText(job)}`;
  let title = `${job.title}: phase ${out.index + 1} of ${out.phaseCount}`;
  let steps;
  if (out.finalPhase) {
    ({ title, steps } = finishJob(engine, jobId, out, solo));
  } else {
    // players/inc_jobs.js jobs_familiar_turnin_do phase text.
    steps = [
      {
        text: `Yay! The ${phaseOrdinal(out.index)} phase, ${phaseTitle(job, out.phase, out.def)}, of the project ${job.title} has been completed! You did ${out.participation}% of the work.`,
        response: 'View Rewards',
      },
      { text: solo, response: 'Continue' },
    ];
    const next = out.next;
    const mins = phaseOpensInMins(out.readyAt);
    steps.push({
      text: mins
        ? `${next?.delayText ? `${plainText(jobText(next.delayText, { location: job.label }))} It opens in ${pluralize(mins, 'minute')}.` : `The ${phaseOrdinal(out.index + 1)} phase, ${nextPhaseName(job, next)}, opens in ${pluralize(mins, 'minute')}.`}`
        : `The ${phaseOrdinal(out.index + 1)} phase, ${nextPhaseName(job, next)}, is ready now.`,
      response: 'OK',
    });
  }
  engine.award({ kind: 'quest', title, body: '', subtitle: bits.join(' · '), iconUrl: external.get(jobId)?.iconUrl || BOARD_ART, steps, primaryLabel: 'OK' });
  lastResult = `${jobId}:phase${out.index + 1}${out.finalPhase ? ':done' : ''}`;
  engine.pushActivity({ base: `Project phase complete: ${job.title}`, effects: { xp: paid.xp + paidPerformance.xp } });
  engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  engine.updateHud();
  engine.save();
  renderPanel(engine);
  drawPlate(engine);
}

/**
 * The phase card's top-contributor line. G890: near the start in solo the performance rewards shrink
 * with the curve (street-jobs.js performanceScale), so the card names the share and the drop chance.
 */
function topRewardText(job) {
  const ps = performanceScale(job);
  if (!(ps < 1)) return 'As the top contributor you also earned the full performance rewards.';
  const pct = dropChancePercent(ps);
  return `As the top contributor you also earned the performance rewards, scaled the same way: ${pct}% of a far-out project's, with a ${pct}% chance at each drop.`;
}

let pendingReload = null;

/**
 * Sibling audit B1 (2026-11-21): the upgrade a street was built with, as ecologyOverride answered
 * when enterStreet asked (keyed by the street's data object: the option's id, '' for none, null
 * while unknown). Online the save holds no shared rows, so before the first project_world the
 * answer is unknown and the street stands as archived (the old shrine Giant, no upgrade animals,
 * rocks or flowers). When the world's word changes what stands where you are, the street is built
 * again, once, in place. Glitch reloaded every player on an upgraded street, not only the one who
 * finished it (locations/inc_upgrades.js upgrades_move_players 729-739).
 */
const builtWith = new WeakMap();
let standing = null; // { tsid, upgrade }
/** The upgrade standing on `tsid` as far as this page knows: its option id, '' for none, null while unknown. */
function upgradeKnown(tsid) {
  if (!catalog || !tsid || waitingWorld()) return null;
  const option = appliedUpgrade(state, catalog, tsid);
  return option ? String(option.id || option.name || 'upgraded') : '';
}
/** The street you stand on was built with another upgrade than the one now known: build it again once. */
function rebuildIfUpgraded(engine) {
  if (!standing || standing.tsid !== engine?.streetTsid) return;
  const now = upgradeKnown(standing.tsid);
  if (now == null) return;
  const was = standing.upgrade;
  standing.upgrade = now;
  // Built while unknown, and nothing stands: it was built right (the archived street).
  if (was === now || (was == null && now === '')) return;
  // Lane apttower: if the tower street was already drawn in its restored look from the boot memo,
  // skip the redundant reload once project_world confirms it is restored.
  if (was == null && now === 'restored' && engine?.query?.('apartmentTowerShownRestored', standing.tsid) === true) return;
  // StreetUpgradeView: an upgrade finished here by others while you stand on the street shows its screen
  // (inc_upgrades.js upgrades_move_players moved every player on it with change_type 'upgrade').
  pendingReload ||= { tsid: standing.tsid, x: engine.player?.x, y: engine.player?.y, quiet: true, upgraded: upgradeChangedHere(was, now) };
}

function finishJob(engine, jobId, out, solo) {
  const job = out.job || jobDef(catalog, jobId);
  const def = phaseClass(catalog, jobId, 0)?.def || UPKEEP_CLASSES[job?.phases?.[0]?.classTsid] || out.def;
  const isShared = shared(jobId) || out.shared === true;
  if (out.participant) engine.achievement(PARTICIPANT_COUNTER, 1);
  if (job.kind === 'restore') return finishRestore(engine, jobId, job, def, out);
  // Shared (multiplayer): your share of each phase's base cost, as the source's text said it. The
  // phase that just finished takes the server's own figure (project_reward participation): by the
  // last phase the project's row may already be gone, and ticket 190's card said "You did not
  // contribute" after the phase card had said 49%. An earlier phase also counts as yours when this
  // player's own record has it (markContributed).
  // The server's project_reward / completion names your share of every phase (shares, two decimals as
  // quest.js expandText 261 printed {job_participation}); an older message falls back to the row.
  const sharedShare = (p) => {
    const named = out.shares?.[p.classTsid];
    if (named != null) return Math.max(0, Number(named) || 0);
    if (out.phase?.classTsid === p.classTsid && Number(out.participation) > 0) return Number(out.participation);
    return sharePercent(phaseShare(state.jobs[jobId], p.classTsid, catalog?.classes?.[p.classTsid] || UPKEEP_CLASSES[p.classTsid], jobDivisor(job)));
  };
  const contributions = contributionsText(job, catalog, {
    mine: (p) =>
      isShared
        ? (out.shares ? out.shares[p.classTsid] != null : sharedShare(p) > 0 || (state.phasesContributed || []).includes(mpContributedKey(jobId, p.classTsid)))
        : Boolean(state.jobs[jobId]?.mine?.[p.classTsid]),
    share: (p) => (isShared ? sharedShare(p) : 100),
  });
  if (job.kind === 'hall') return finishHall(engine, jobId, job, contributions, solo);
  // G1375: a seasonal project (the Glitchmas Tree): no script, no road; its owner's hook says what changed.
  if (job.kind === 'season') {
    let after = '';
    try {
      after = external.get(jobId)?.onDone?.(engine, { jobId, out, job, byMe: !shared(jobId) || out?.finisher === true }) || '';
    } catch (err) {
      console.warn('season onDone', err);
    }
    return {
      title: job.title,
      steps: [
        { text: `Hooray! The project ${job.title} has been completed! Your contributions: ${contributions}`, response: 'View Rewards' },
        { text: after || plainText(def.completion || '') || job.title, response: 'OK' },
      ],
    };
  }
  // A hall's upgrade (js/group-hall-upgrades.js, ours): no script, no road; the hall street is planned
  // again where its members stand (features/group-hall-street-feature.js, on the level's change).
  if (job.kind === 'hallup') {
    return {
      title: job.title,
      steps: [
        { text: `Hooray! The project ${job.title} has been completed! Your contributions: ${contributions}`, response: 'Continue' },
        { text: HALL_UPGRADE_DONE[job.upgrade] || 'Your Group Hall has grown.', response: 'OK' },
      ],
    };
  }
  // Lane upkeep (js/upkeep.js): a cleanup opens no road and changes no street; the dirt is gone (features/upkeep-feature.js).
  if (job.kind === 'upkeep') {
    const { header, pages } = completionPages(def.completion, { location: job.label, participation: out.overall ?? 0 });
    const steps = pages.length ? pages : [{ text: `Hooray! The project ${job.title} has been completed!`, response: 'View Rewards' }];
    steps.push({ text: `Your contributions: ${contributions}`, response: 'OK' });
    return { title: header || job.title, steps };
  }
  teleportationFeature.grantScript(engine, arrivalFor(job));
  // G1109 (Austin 2026-11-21): "You did {job_participation}% of the work" is the share of the whole
  // project, each phase by its size (Glitch filled it from the last phase, quest.js expandText 261).
  // The server names it (project_reward overall); an older message is weighed from its shares here.
  const overall = out.overall != null
    ? out.overall
    : sharePercent(overallShare(job.phases.map((p) => {
      const total = phaseBaseCost(catalog.classes?.[p.classTsid], 1);
      return { mine: shared(jobId) ? (sharedShare(p) / 100) * total : total, total };
    })));
  if (job.kind === 'street') {
    const { header, pages } = completionPages(def.completion, { location: job.label, participation: overall });
    const steps = pages.length ? pages : [{ text: `Hooray! The project ${job.title} has been completed!`, response: 'Continue' }];
    steps.push({ text: `Your contributions: ${contributions}`, response: 'Continue' });
    const from = job.connecting.includes(engine.streetTsid) ? engine.streetTsid : job.connecting[0];
    const words = openWords(job, from);
    steps.push({
      text: `${words.finish} ${solo}`,
      response: 'OK',
    });
    engine.toast(words.toast, 3200);
    drawBarricades(engine);
    return { title: header || job.title, steps };
  }
  const option = out.option;
  // Lane apttower (ours): a restored tower is no archived upgrade tree; its own art stands (js/apartment-tower-restore.js).
  const made = Boolean(catalog.upgrades?.[job.street]?.made);
  // #1310: multi-phase upgrade completion cards include G1109's overall share across phases, like street projects.
  const overallLine = job.phases.length > 1 ? ` You did ${overall}% of the work overall.` : '';
  const steps = [
    { text: `Hooray! The project ${job.title} has been completed!${overallLine} Your contributions: ${contributions}`, response: 'View Rewards' },
    { text: made ? `${option?.name || job.title}. ${option?.desc || ''} ${solo}`.trim() : `${job.label} is now ${option?.name || 'upgraded'}. ${option?.desc || ''}`, response: made ? 'OK' : 'Continue' },
  ];
  if (!made) steps.push(
    {
      text: `The original upgrade template geometry is not in the public archive, so ${job.label} keeps its shape and gains what the option promises that the remake can show: its shrine, more animals, mining rocks, and flowers or mushrooms. ${solo}`,
      response: 'OK',
    },
  );
  // locations/inc_upgrades.js upgrades_move_players: reload the street once the award closes. Standing on the
  // upgraded street, the reload is the upgrade's and its screen shows (StreetUpgradeView; a contributor
  // elsewhere gets only the completion, as players off the street did: upgrades_move_players 731).
  pendingReload = { tsid: engine.streetTsid, x: engine.player?.x, y: engine.player?.y, upgraded: job.street === engine.streetTsid };
  return { title: job.title, steps };
}

/**
 * A group hall (G331): players/inc_jobs.js:484's "Hooray!", your share of each
 * phase, and whose hall it is (quest.js doJobEffects 1831-1863). The source's
 * completion teleported you to the new location; here no Teleportation Script
 * is given: the hall's door on its lot leads to the group's hall street
 * (features/group-hall-street-feature.js), and its members get the "Your hall is
 * built!" card with Go in now (group-hall-social-feature.js showBuiltCard). This
 * dialog reaches only the final phase's contributors (project_reward).
 */
function finishHall(engine, jobId, job, contributions, note) {
  const group = hallGroupFor(state.jobs[jobId]?.hall?.group, engine)?.name || 'its group';
  return {
    title: job.title,
    steps: [
      { text: `Hooray! The project ${job.title} has been completed! Your contributions: ${contributions}`, response: 'View Rewards' },
      { text: hallStreetOpen(jobId) ? HALL_TEXT.finishedOpen(group, hallStreetName(jobId)) : HALL_TEXT.finished(group, hallStreetName(jobId)), response: 'Continue' },
      { text: note, response: 'OK' },
    ],
  };
}

/**
 * players/inc_jobs.js jobs_familiar_job_complete_do, type 5: no
 * Teleportation Script; "The <b>title</b> restoration project on your home
 * street has completed. Since you contributed, you got N imagination."
 * The owner's hook (quest.js doJobEffects type 5) puts the item back.
 */
function finishRestore(engine, jobId, job, def, out) {
  const hooks = external.get(jobId);
  if (hooks) finishedHere.add(jobId);
  const where = hooks?.place || job.place || 'on your home street';
  const name = phaseTitle(job, job.phases[0], def);
  const xp = Number(out?.rewards?.xp) || 0;
  const cls = job.phases[0]?.classTsid;
  // quest.js 1652-1656: the player whose contribution finished a restoration (not the Door, the Tower or a
  // Tower floor) counts one cultivation_projects_restored (Cultivation Nurturer, Restorer of Stuff, Make Do
  // and Mender). Online the server names that player (finisher).
  const byMe = !(shared(jobId) || out?.shared === true) || out?.finisher === true;
  if (!NOT_A_RESTORATION(cls) && byMe) engine.achievement(`cultivation_projects_restored:${jobId}`, 1);
  const text = `The ${name} restoration project ${where} has completed.${xp ? ` Since you contributed, you got ${xp.toLocaleString()} imagination.` : ''}`;
  // quest.js 1734: the Door's Build a New Floor sends no completion line.
  if (!isDoorJob(cls)) engine.pushActivity(text);
  let after = '';
  try {
    // quest.js doJobEffects(pc): the finisher becomes the item's restorer (homes-feature finishRestore).
    after = hooks?.onDone?.(engine, { jobId, out, job, byMe }) || '';
  } catch (err) {
    console.warn('restore onDone', err);
  }
  const done = plainText(def.completion || '');
  if (isDoorJob(cls)) return { title: name, steps: [{ text: [done, after].filter(Boolean).join(' ') || name, response: 'OK' }] };
  const steps = [{ text, response: 'View Rewards' }];
  steps.push({ text: [done, after].filter(Boolean).join(' '), response: 'OK' });
  return { title: `${name} restored`, steps };
}

function tickReload(engine) {
  if (!pendingReload) return;
  if (document.querySelector('#award-screen:not([hidden])') || engine.busy()) return;
  const r = pendingReload;
  pendingReload = null;
  if (engine.streetTsid !== r.tsid) return;
  // NetController.as 1517-1519: a move with change_type 'upgrade' shows Street Upgrade! as the street reloads.
  if (r.upgraded) {
    engine.award?.(streetUpgradePayload(streetLabel(r.tsid)));
    engine.setData?.('streetUpgradeScreen', r.tsid);
  }
  // B1: a street learned late is built again where you stand, with no loading card or arrival line.
  engine.enter(r.tsid, { spawnX: r.x, spawnY: r.y, ...(r.quiet ? { useTransition: false, quiet: true } : {}) });
}

/** players/inc_jobs.js: the script points at an incoming signpost's arrival. */
function arrivalFor(job) {
  const meta = streetIndex?.streets?.[job.street];
  return { tsid: job.street, label: job.label, hubName: meta?.hubName || job.hub || '' };
}

/* ------------------------------------------------------------------ */
/* Work sessions                                                        */
/* ------------------------------------------------------------------ */

function workCtx(engine) {
  return {
    jobOpts: opts(), // #302/#304: the work gate reads the street as the board does
    inv: engine.inv,
    pc: engine.pc,
    learned: engine.learnedSkills,
    energy: engine.pc.energy,
    toolOk: (tool, wear) => canUseTool(engine.toolState, tool, wear).ok,
    useTool: (tool, wear) => useToolCondition(engine.toolState, tool, wear),
    itemName: (cls) => itemLabel(cls),
    skillName: (id) => skillLabel(id),
  };
}

/**
 * The tool overlay while working (items/include/jobs.js startJobWork 293-305: a pc_overlay in a
 * bubble, 40x40, the tool's tool_animation, delta_y -110), drawn in front of the street on the fx
 * layer like the Focusing Orb's meditation (meditation-feature zIndex 40). js/job-work-fx.js.
 */
/** Job 13 E: a hall build's work shows the hall's thought icon in its bubble (the hall work's switch on). */
const hallWorkIcon = (jobId) => (jobId && hallFeatures() && lotOffers(jobId) ? hallIconUrl() : '');

function toolBubble(engine, tool, label, icon = '') {
  const sheet = icon ? null : jobWorkToolSheet(tool);
  const { root, art } = buildJobWorkBubble(engine.PIXI, { label, sheet, iconUrl: icon || itemIcon(tool), iconSize: icon ? HALL_ICON_SIZE : 0 });
  if (icon) art.label = 'job-hall-icon';
  return root;
}

/** Your own tool bubble, over your avatar for the run of units. */
function workToolFx(engine, tool, jobId = '') {
  const icon = hallWorkIcon(jobId);
  const root = toolBubble(engine, tool, 'job-work-tool', icon);
  root.x = engine.player.x;
  // #583: above the head, the bubble's point at the top of it (jobWorkBubbleY), not on the face.
  root.y = jobWorkBubbleY(engine.player.y, avatarDrawnHeight(engine.player));
  (engine.fxLayer || engine.entityLayer).addChild(root);
  engine.setData?.('jobWorkTool', `${tool}:${icon ? 'hall' : jobWorkToolSheet(tool) ? 'animation' : 'icon'}`);
  return root;
}

/*
 * The other workers' tool bubbles (gap 2, research/street-projects-audit-2026-11-11.md). Glitch sent
 * each worker's pc_overlay to everyone else on the street (items/include/jobs.js startJobWork 293-307,
 * apiSendAnnouncementX(anncx, pc)) and took it down the same way (cancelJobWork 435-438). The tool's
 * sound went to the worker alone (pc.announce_sound, jobs.js 308), so the street sees these and hears
 * nothing. The realtime server relays one start and one stop per run (projects_crew.go project_working,
 * and project_workers on arriving).
 */
/** Over the remote avatar's name plate, as the meditation bubble (meditation-feature.js 483 BUBBLE_DY). */
const CREW_BUBBLE_DY = JOB_WORK_REMOTE_BUBBLE_DY;
let crewToolSet = null;

/** The tools the catalog's work asks for (workGear): the only classes a remote bubble draws. */
function crewTools() {
  if (crewToolSet || !catalog) return crewToolSet || new Set();
  crewToolSet = new Set();
  for (const cls of Object.values(catalog.classes || {})) {
    for (const r of cls.requirements || []) {
      if (r.type !== 'work') continue;
      for (const t of acceptedWorkTools(r)) if (t) crewToolSet.add(String(t));
    }
  }
  return crewToolSet;
}

function crewNote(engine) {
  engine.setData?.('jobCrewTools', [...(mp?.crew?.entries() || [])].map(([id, c]) => `${id}:${c.tool}`).join(','));
}

function crewSet(engine, id, tool, job = '') {
  if (!mp?.crew || !id || id === n0(mp.client.me?.id)) return;
  const was = mp.crew.get(id);
  if (was && was.tool === tool && was.job === job) return;
  crewDrop(id);
  // The server names the job (projects_crew.go) so a hall's build shows the hall's icon (job 13 E).
  if (tool && crewTools().has(tool)) mp.crew.set(id, { tool, job, sprite: null });
  crewNote(engine);
}

function crewDrop(id) {
  const c = mp?.crew?.get(id);
  if (!c) return;
  if (c.sprite && !c.sprite.destroyed) c.sprite.destroy({ children: true });
  mp.crew.delete(id);
}

/** Each frame: a bubble over each remote worker, made when its avatar is here, following it. */
function tickCrew(engine) {
  if (!mp?.crew?.size || !engine.PIXI) return;
  const remotes = globalThis.groddleRealtime?.remotes;
  const layer = engine.fxLayer || engine.entityLayer;
  for (const [id, c] of mp.crew) {
    const root = remotes?.get?.(id)?.root;
    const live = c.sprite && !c.sprite.destroyed && c.sprite.parent === layer;
    if (!root || root.destroyed) {
      if (live) c.sprite.destroy({ children: true });
      c.sprite = null;
      continue;
    }
    if (!live) {
      c.sprite = toolBubble(engine, c.tool, 'job-crew-tool', hallWorkIcon(c.job ? localOf(c.job) : ''));
      layer.addChild(c.sprite);
    }
    c.sprite.x = root.x;
    c.sprite.y = root.y + CREW_BUBBLE_DY;
  }
}

/** A work unit's float, beside the bubble and away from the board's Enter hint. */
function workFloat(engine, text) {
  const boardX = (external.get(work?.jobId)?.target?.() || giverFor(work?.jobId)?.target)?.sprite?.x;
  const at = jobWorkFloatPoint(engine.player, Number.isFinite(boardX) ? boardX : null);
  engine.floatText(at.x, at.y, text, 0xf2c14e);
}

function startWork(engine, jobId, rid, maxUnits = Infinity) {
  if (work) stopWork(engine, '');
  const check = workCheck(state, catalog, jobId, rid, workCtx(engine));
  if (!check.ok) {
    engine.toast(check.msg);
    return false;
  }
  if (shared(jobId)) {
    const capInfo = reqCapInfo(state.jobs[jobId], rid, Date.now());
    if (capInfo) {
      if (capInfo.capLeft <= 0) {
        const msg = reqCapHint(capInfo, Date.now());
        engine.toast(msg, 3200);
        engine.pushActivity(msg);
        return false;
      }
      maxUnits = Math.min(maxUnits, capInfo.capLeft);
    }
  }
  const fx = workToolFx(engine, check.tool, jobId);
  work = {
    jobId,
    rid,
    maxUnits,
    units: 0,
    energy: 0,
    startedAt: Date.now(),
    nextAt: Date.now() + WORK_UNIT_MS,
    street: engine.streetTsid,
    toolSprite: fx,
    sound: jobWorkSoundKey(check.tool) ? engine.playSoundLoop?.(jobWorkSoundKey(check.tool), { volume: 0.5 }) || null : null,
    tool: check.tool,
    // Shared: each unit goes to the server, and counts (energy, wear) when it answers.
    mp: shared(jobId),
    awaiting: 0,
    paceRetry: false, // #594: a pace refusal's unit is being sent again
    req: check.req,
    cls: jobDef(catalog, jobId).phases[state.jobs[jobId]?.phase || 0]?.classTsid || '',
  };
  // Gap 2: the street sees your bubble for the run (projects_crew.go), one start and one stop.
  if (work.mp) mp?.client?.send?.('project_work_start', { job: wireOf(jobId), req: rid, tool: check.tool });
  engine.pushActivity(`You start to ${check.req.verb} with your ${itemLabel(check.tool)}.`);
  // Step back to the street so the work is visible; the board reopens the panel.
  closePanel();
  return true;
}

/** I956: what the card over the pack says of this run (js/ui/work-card.js), null when nobody works. */
function workCardData(engine) {
  if (!work) return null;
  const req = phaseRequirements(state, catalog, work.jobId).find((r) => r.id === work.rid) || work.req;
  return { title: reqTitle(req), got: req.got, need: req.need, energy: work.energy, icon: itemIcon(work.unitTool || work.tool), onStop: () => stopWork(engine, '') };
}

/**
 * Stop the work. `left` is what the requirement still needs after the last unit when the caller
 * knows it (the server's project_worked, applyWorkUnit's answer); else the board's copy is read.
 * Report 111: online the server answers project_worked before its row (projects.go 993 then 996),
 * so the copy had not counted the last unit yet and the bubble said "2 of the 3" for a need of 2.
 * Glitch counted the unit before it spoke (items/include/jobs.js 453).
 */
function stopWork(engine, reason, left = null, { quiet = false } = {}) {
  if (!work) return;
  const w = work;
  work = null;
  if (w.toolSprite && !w.toolSprite.destroyed) w.toolSprite.destroy({ children: true });
  if (w.mp) mp?.client?.send?.('project_work_stop');
  w.sound?.stop?.();
  const req = phaseRequirements(state, catalog, w.jobId).find((r) => r.id === w.rid);
  if (reason) engine.prompt({ kicker: 'Street Project', title: 'Work stopped', text: reason });
  const sayTo = external.get(w.jobId)?.target?.() || giverFor(w.jobId)?.target;
  const known = Number.isFinite(left);
  // quiet: items/include/jobs.js cancelJobWork 434-435 thanks only while a step for the tool is left.
  if (!quiet && (req || known) && sayTo && w.units) {
    const remaining = known ? Math.max(0, left) : Math.max(0, req.need - req.got);
    engine.say(
      sayTo,
      `Thanks! You contributed ${w.units} units of the ${w.units + remaining} we need right now. It took ${(w.units * WORK_UNIT_MS) / 1000} seconds and used ${w.energy} energy.`,
      5000,
    );
  }
  renderPanel(engine);
  if (w.units) thank(w.jobId, thanksWords({ n: w.units, tool: itemLabel(w.tool) }), itemIcon(w.tool), { keep: true });
}

function tickWork(engine, now) {
  if (!work) return;
  const p = engine.player;
  if (work.toolSprite && !work.toolSprite.destroyed) {
    // items/include/jobs.js 293-305: the overlay rides the player at delta_y -110.
    work.toolSprite.x = p.x;
    work.toolSprite.y = jobWorkBubbleY(p.y, avatarDrawnHeight(p));
  }
  if (work.street && engine.streetTsid !== work.street) {
    stopWork(engine, LEFT_TEXT, null, { quiet: true });
    return;
  }
  if (work.mp) {
    mpTickWork(engine, now);
    return;
  }
  if (now < work.nextAt) return;
  work.nextAt += WORK_UNIT_MS;
  if (work.nextAt < now) work.nextAt = now + WORK_UNIT_MS;
  const jobId = work.jobId;
  if (!retargetWork()) return;
  const res = applyWorkUnit(state, catalog, jobId, work.rid, workCtx(engine));
  if (!res.ok) {
    stopWork(engine, res.msg);
    return;
  }
  work.units += 1;
  work.energy += res.energy;
  workFloat(engine, `+1 ${res.req.verbPast}`);
  if (res.wear?.msg) engine.pushActivity(res.wear.msg);
  engine.updateHud();
  drawPlate(engine);
  creditPhase(engine, res);
  if (res.phaseReady) {
    stopWork(engine, '', res.left);
    finishPhase(engine, jobId);
    return;
  }
  // items/include/jobs.js acceptJobWork 340-344: the run ends at its count; a step done before then
  // hands the next unit to the next open step for the same tool (find_work).
  if (work.units >= work.maxUnits || (res.left <= 0 && !findWork(state, catalog, jobId, work.tool))) {
    stopWork(engine, '', res.left);
    return;
  }
  if (panel && !panel.hidden) renderPanel(engine);
}

/**
 * items/include/jobs.js acceptJobWork 355-360 and quest.js find_work 1501-1514: each unit goes to the
 * first open step of the phase that takes the tool you work with; when none is left (someone else
 * finished it) the work stops without a word. False when it stopped.
 */
function retargetWork() {
  if (!work) return false;
  const rid = findWork(state, catalog, work.jobId, work.tool);
  if (!rid) {
    if (engineRef) stopWork(engineRef, '', null, { quiet: true });
    else work = null;
    return false;
  }
  if (rid !== work.rid) {
    work.rid = rid;
    work.req = phaseRequirements(state, catalog, work.jobId).find((r) => r.id === rid) || work.req;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Panel                                                                */
/* ------------------------------------------------------------------ */

const PANEL_CSS = `
.sj-card{width:min(600px,94vw);background:radial-gradient(circle at 92% 0%,color-mix(in srgb, var(--c-gold-83b) 18%, transparent),transparent 36%),var(--surface-card)}
.sj-kicker{font-size:var(--fs-sm);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-gold-55);margin:0}
.sj-desc{margin:var(--sp-1) 0 .55rem;padding-left:var(--sp-5);border-left:4px solid var(--c-gold-79);color:var(--c-grey-45);font-size:var(--fs-md)}
.sj-delay{margin:var(--sp-2) 0 var(--sp-4);padding:.55rem var(--sp-5);border-radius:var(--radius-md);background:var(--c-cream-96c);border:1px solid var(--c-gold-79);border-left:4px solid var(--c-gold-70);color:var(--c-umber-30)}
.sj-delay strong{display:block;font-size:var(--fs-md);color:var(--c-umber-30)}
.sj-delay span{display:block;margin-top:.15rem;font-size:var(--fs-sm);color:var(--c-umber-41)}
.sj-phase{display:flex;align-items:center;gap:var(--sp-4);margin:.2rem 0 .45rem;font-size:var(--fs-base);font-weight:700;color:var(--c-sand-39)}
.sj-bar{flex:1;height:8px;border-radius:var(--radius-xs);background:var(--surface-sunken);overflow:hidden}
.sj-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--c-gold-79),var(--c-gold-87))}
.sj-reqs{list-style:none;margin:0;padding:0;display:grid;gap:var(--sp-3)}
.sj-req{display:flex;flex-wrap:wrap;gap:var(--sp-3) var(--sp-4);align-items:center;background:color-mix(in srgb, var(--surface-bright) 86%, transparent);border:1px solid var(--border);border-radius:var(--radius-md);padding:var(--sp-3) var(--sp-4)}
.sj-req img{width:32px;height:32px;object-fit:contain;flex:0 0 34px}
/* The row's text keeps the row: the How many controls sit beside it only with room to spare, else under it. */
.sj-req>div:not(.sj-acts){flex:1 1 22rem;min-width:0}
.sj-req b{display:block;font-size:var(--fs-md);color:var(--c-sand-33)}
.sj-req small{display:block;font-size:var(--fs-sm);color:var(--c-sand-56)}
.sj-req.is-done{opacity:.6}
.sj-req.is-locked{opacity:.55;background:color-mix(in srgb, var(--surface-parchment) 80%, transparent)}
.sj-req.is-delayed{opacity:.78;cursor:pointer}
.sj-req .sj-acts{display:flex;gap:.3rem;flex-wrap:wrap;justify-content:flex-end;margin-left:auto}
.sj-req button,.sj-options button,.sj-hall button{font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--c-gold-78);background:var(--surface-bright);color:var(--c-umber-45);padding:.3rem .55rem;cursor:pointer;white-space:nowrap}
.sj-req button.primary,.sj-hall button.primary{background:var(--c-gold-79);border-color:var(--c-gold-70);color:var(--c-umber-30)}
.sj-req button[disabled],.sj-req button[aria-disabled="true"],.sj-hall button[disabled]{opacity:.45;cursor:not-allowed}
.sj-req .sj-qty input:disabled{pointer-events:none}
.sj-req small.sj-why{color:var(--c-umber-45);font-weight:700}
.sj-req small.sj-why[hidden]{display:none}
.sj-options{display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3);margin:var(--sp-1) 0 .55rem}
.sj-options button{text-align:left;white-space:normal;padding:.45rem .55rem;line-height:var(--lh-snug)}
.sj-options button.is-chosen{background:var(--c-cream-96c);border-color:var(--c-gold-79);box-shadow:0 0 0 2px color-mix(in srgb, var(--c-gold-79) 35%, transparent)}
.sj-options button span{display:block;font-weight:400;color:var(--c-sand-51b);font-size:var(--fs-xs);margin-top:var(--sp-1)}
.sj-rule{margin:0 0 .45rem;font-size:var(--fs-sm);color:var(--c-sand-39)}
.sj-phase-ency{margin:-.2rem 0 .45rem;font-size:var(--fs-sm)}
.sj-req a.sj-get{display:inline-block;font-size:var(--fs-sm);color:var(--c-blue-51);text-decoration:underline}
.sj-status{margin:var(--sp-4) 0 0;font-size:var(--fs-sm);color:var(--c-sand-51b)}
.sj-others{margin:.55rem 0 0;padding:.45rem 0 0;border-top:1px dashed var(--c-sand-86);font-size:var(--fs-sm);color:var(--c-sand-51b)}
.sj-others ul{margin:.2rem 0 0;padding-left:var(--sp-9)}
.sj-extra{display:flex;justify-content:flex-end;margin:var(--sp-3) 0 0}
.sj-extra button{font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--c-gold-78);background:var(--surface-bright);color:var(--c-umber-45);padding:.3rem .55rem;cursor:pointer;white-space:nowrap}
.sj-map-card{margin:0 0 var(--sp-4);background:var(--c-cream-99b);border:1px solid var(--c-gold-84b);border-radius:var(--radius-md);padding:.45rem var(--sp-5);font-size:var(--fs-sm);color:var(--c-umber-41)}
.sj-map-card header{display:flex;gap:var(--sp-4);align-items:center}
.sj-map-card img{width:24px;height:38px;object-fit:contain}
.sj-map-card strong{display:block;font-size:var(--fs-md);color:var(--c-umber-33)}
.sj-map-card span{display:block}
.sj-map-card .sj-map-mine{margin-top:var(--sp-3);font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--c-gold-78);background:var(--surface-bright);color:var(--c-umber-45);padding:.25rem .55rem;cursor:pointer}
.sj-map-card .sj-map-mine:hover,.sj-map-card .sj-map-mine:focus-visible{background:var(--c-cream-96c)}
.sj-hall{margin:var(--sp-1) 0 var(--sp-4);padding:.45rem var(--sp-5);border-radius:var(--radius-md);background:color-mix(in srgb, var(--surface-bright) 86%, transparent);border:1px solid var(--border);font-size:var(--fs-md);color:var(--c-sand-39)}
.sj-hall p{margin:var(--sp-1) 0}
.sj-hall-skills{margin:0 0 var(--sp-2);padding-left:1.1rem;font-size:var(--fs-sm)}
.sj-link{background:none;border:0;padding:0;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}
.sj-hall-skills li.is-missing{color:var(--c-umber-45);font-weight:700}
.sj-hall-skills li.is-missing::before{content:"✕ "}
.sj-hall .sj-hall-row{display:flex;flex-wrap:wrap;gap:var(--sp-3);align-items:center;margin-top:var(--sp-3)}
.sj-hall :is(select,.combo-input){font:inherit;font-size:var(--fs-md);padding:.2rem .3rem;border-radius:var(--radius-sm);border:1px solid var(--c-sand-83);max-width:100%}
.sj-hall .combo{width:calc(var(--combo-longest,12) * .6em + 2.6rem);max-width:100%}
.sj-hall .combo .combo-toggle{border:0;background:transparent;padding:0;border-radius:var(--radius-round)}
.sj-hall .combo-input{padding-right:1.9rem;background:var(--surface-bright);color:inherit;box-shadow:none}
.sj-others button{font:inherit;font-size:var(--fs-sm);background:none;border:0;color:var(--c-blue-51);cursor:pointer;padding:0;text-decoration:underline}
.sj-perc{font-size:var(--fs-sm);font-weight:400;color:var(--c-sand-51b);white-space:nowrap}
.sj-qty{display:flex;align-items:center;gap:.2rem;flex-wrap:wrap;justify-content:flex-end}
.sj-qty label{font-size:var(--fs-xs);color:var(--c-sand-56);margin-right:.15rem}
.sj-qty input{width:4.2em;font:inherit;font-size:var(--fs-sm);padding:.2rem .25rem;border-radius:var(--radius-sm);border:1px solid var(--c-sand-83);background:var(--surface-bright);color:inherit;text-align:center}
.sj-req .sj-qty button[data-sj-qty-step]{padding:.15rem .4rem;min-width:1.7em}
.sj-req small.sj-but,.sj-req small.sj-make-why{color:var(--c-umber-45)}
.sj-req small.sj-cap{color:var(--c-sand-51b)}
.sj-req small.sj-cap.is-full{color:var(--c-umber-45);font-weight:700}
.sj-req small.sj-skill.is-missing{font-weight:700;color:var(--c-umber-45)}
.sj-req small.sj-skill.is-missing::before{content:"✕ "}
.sj-note{margin:var(--sp-3) 0 0;font-size:var(--fs-sm);font-weight:700;color:var(--c-umber-45)}
.sj-rewards{margin:var(--sp-4) 0 0;font-size:var(--fs-sm);color:var(--c-sand-39)}
.sj-rewards b{color:var(--c-sand-33)}
.sj-board{margin:var(--sp-4) 0 0;font-size:var(--fs-sm);color:var(--c-sand-39)}
.sj-board b{display:block;color:var(--c-sand-33)}
.sj-board ol{margin:.15rem 0 0;padding-left:var(--sp-9)}
.sj-board li.is-me,.sj-board p.is-me{font-weight:700;color:var(--c-umber-41)}
.sj-board p{margin:.15rem 0 0}
/* I1421: the thank you bar over the window's foot (Toast.as: up in .6 s, 3 s, down). Presses go through it. */
.sj-thanks{position:absolute;overflow:hidden;pointer-events:none;box-sizing:border-box;border-radius:0 0 var(--radius-lg) var(--radius-lg)}
.sj-thanks>p{display:flex;align-items:center;justify-content:center;gap:var(--sp-4);margin:0;padding:var(--sp-5) var(--sp-7);border-top:1px solid var(--c-lime-83);background:var(--c-sage-95);color:var(--text);font-size:var(--fs-lg);line-height:var(--lh-snug);transform:translateY(100%);transition:transform .6s ease-out}
.sj-thanks.is-up>p{transform:none}
.sj-thanks img{width:36px;height:36px;object-fit:contain;flex:none}
.sj-thanks>p:empty{display:none}
@media (prefers-reduced-motion:reduce){.sj-thanks>p{transition:none}}
@media (max-width:480px){.sj-phase-ency a{display:inline-block;padding:.3rem 0}.sj-options{grid-template-columns:1fr}.sj-req .sj-acts{flex-basis:100%}}
`;

function ensurePanel() {
  if (panel) return panel;
  if (!document.getElementById('sj-css')) {
    const style = document.createElement('style');
    style.id = 'sj-css';
    style.textContent = PANEL_CSS;
    document.head.appendChild(style);
  }
  panel = document.createElement('div');
  panel.id = 'street-job-panel';
  panel.className = 'glitch-modal street-job-panel';
  panel.hidden = true;
  panel.innerHTML = `<div class="glitch-modal-card sj-card" role="dialog" aria-modal="true" aria-labelledby="sj-title">
    <div class="glitch-modal-head"><div style="flex:1 1 auto"><p class="sj-kicker" data-sj-kicker></p><h2 id="sj-title" data-sj-title></h2></div>
    <button type="button" class="verb-menu-x" data-sj-close aria-label="Close">×</button></div>
    <div class="sj-delay" data-sj-delay role="status" hidden></div>
    <p class="sj-desc" data-sj-desc></p>
    <div class="sj-options" data-sj-options hidden></div>
    <div class="sj-hall" data-sj-hall hidden></div>
    <div class="sj-phase"><span data-sj-phase></span><div class="sj-bar"><i data-sj-bar></i></div><small class="sj-perc" data-sj-perc></small></div>
    <p class="sj-phase-ency" data-sj-phase-ency hidden></p>
    <p class="sj-rule" data-sj-rule hidden></p>
    <ul class="sj-reqs" data-sj-reqs></ul>
    <p class="sj-note" data-sj-note role="alert" hidden></p>
    <p class="sj-rewards" data-sj-rewards hidden></p>
    <div class="sj-board" data-sj-board hidden></div>
    <p class="sj-status" data-sj-status></p>
    <div class="sj-extra" data-sj-extra hidden></div>
    <div class="sj-others" data-sj-others hidden></div>
  </div><div class="sj-thanks" data-sj-thanks role="status"><p data-sj-thanks-line></p></div>`;
  const host = document.getElementById('make-panel')?.parentElement || document.body;
  host.appendChild(panel);
  panel.addEventListener('click', (e) => {
    if (e.target === panel || e.target.closest('[data-sj-close]')) closePanel();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      e.stopPropagation();
      closePanel();
    }
  }, true);
  return panel;
}

let engineRef = null;

/* ---- I1421: the thank you bar (JobDialog.as 523-531 and 757, JobWorkUI.as 227-236) ---- */

const CURRANTS_ART = 'assets/sprites/street-jobs/pile_of_currants.webp';
/** Toast.as DEFAULT_OPEN_TIME and animation_time. */
export const THANKS_MS = 3000;
const THANKS_MOVE_MS = 600;
/** Ours: the window steps aside while you work, so the thanks for a run wait this long for it to be opened again. */
export const THANKS_KEEP_MS = 60000;

/** PURE: the bar's words, { lead, b, tail }: `what` in bold ("11 Boards"), the tool named for work. */
export function thanksWords({ n = 0, label = '', tool = '' } = {}) {
  if (tool) return { lead: 'You contributed ', b: `${n.toLocaleString('en-US')} work ${n === 1 ? 'unit' : 'units'}`, tail: ` with your ${tool}. Thanks.` };
  return { lead: 'You contributed ', b: `${n.toLocaleString('en-US')} ${label}`, tail: '. Thanks.' };
}

let thanksTimers = [];
let thanksShown = false;
/** A run's thanks, kept for the window: { jobId, words, icon, until }. */
let thanksKept = null;
const thanksEl = (part = '') => panel.querySelector(`[data-sj-thanks${part}]`);

/** The bar sits beside the card, not in it: the card scrolls, and its height changes as its rows do. */
function thanksPlace() {
  if (!thanksShown) return;
  const card = panel.querySelector('.sj-card');
  Object.assign(thanksEl().style, { left: `${card.offsetLeft + 1}px`, width: `${card.offsetWidth - 2}px`, bottom: `${panel.clientHeight - card.offsetTop - card.offsetHeight + 1}px` });
}

function thanksHide() {
  if (!thanksShown) return;
  thanksShown = false;
  for (const t of thanksTimers) clearTimeout(t);
  thanksTimers = [];
  thanksEl().classList.remove('is-up');
  thanksEl('-line').replaceChildren();
}

const thanksSeen = (jobId) => Boolean(panel) && !panel.hidden && panelJobId === jobId;

/** The Activity line of a gift. With the bar saying it in the window, no notice says it a second time over the window. */
function logGiven(engine, jobId, line) {
  if (thanksSeen(jobId) && engine.notify?.log) engine.notify.log(line, { kind: 'info' });
  else engine.pushActivity(line);
}

/** Thank the player in `jobId`'s window; with it shut, `keep` holds the words until it is opened (a run of work). */
function thank(jobId, words, icon, { keep = false } = {}) {
  if (!thanksSeen(jobId)) {
    if (keep) thanksKept = { jobId, words, icon, until: Date.now() + THANKS_KEEP_MS };
    return;
  }
  thanksKept = null;
  thanksHide();
  thanksShown = true;
  const line = el('span');
  line.append(words.lead, el('b', {}, words.b), words.tail);
  if (icon) thanksEl('-line').append(el('img', { src: icon, alt: '' }));
  thanksEl('-line').append(line);
  thanksPlace();
  void thanksEl().offsetHeight; // it starts down, so it rises
  thanksEl().classList.add('is-up');
  thanksTimers = [
    setTimeout(() => thanksEl().classList.remove('is-up'), THANKS_MOVE_MS + THANKS_MS),
    setTimeout(thanksHide, THANKS_MS + 2 * THANKS_MOVE_MS),
  ];
}

const thankItems = (jobId, classId, n) => thank(jobId, thanksWords({ n, label: itemLabel(classId, n) }), itemIcon(classId));
const thankCurrants = (jobId, n) => thank(jobId, thanksWords({ n, label: n === 1 ? 'Currant' : 'Currants' }), CURRANTS_ART);

function openPanel(engine, jobId) {
  ensurePanel();
  if (jobDef(catalog, jobId)?.kind === 'hall' && mpMode && !hallGroups.loading) {
    hallGroups.list = null;
    loadHallGroups(engine);
  }
  if (panelJobId !== jobId) hallConfirm = '';
  // JobDetailsUI.as 131: the picker starts at 1 each time it shows.
  if (panelJobId !== jobId || panel.hidden) pickQty.clear();
  if (panelJobId !== jobId) thanksHide();
  panelJobId = jobId;
  panel.hidden = false;
  renderPanel(engine);
  if (thanksKept?.jobId === jobId && !work) {
    const kept = thanksKept;
    thanksKept = null;
    if (Date.now() < kept.until) thank(jobId, kept.words, kept.icon);
  }
  // Report #425: a save's phase that the smaller solo amounts near the start already fill finishes
  // as you open it (a phase settles on a contribution, and none is left to give).
  const status = catalog && !shared(jobId) ? jobStatus(state, catalog, jobId, Date.now(), { ...opts(), street: engine.streetTsid }) : null;
  if (status?.status === 'active' && phaseIsComplete(state, catalog, jobId)) finishPhase(engine, jobId);
}

/* ---- I1657: a stack dragged onto a worn out garden, the project board or the open window ---- */

/**
 * The open step of project `jobId` that asks for `cls`: { rid, left, have, why } (left: what it still
 * needs from you; why: it asks for it but you can't give it now), or null when none does. The window's
 * own rules (renderPanel): a claim, a start, a pause between phases and a street elsewhere all take nothing.
 */
function projectAsk(engine, jobId, cls) {
  const job = catalog && jobId && cls !== 'wine_of_the_dead' ? jobDef(catalog, jobId) : null;
  if (!job) return null;
  const now = Date.now();
  const { status } = jobStatus(state, catalog, jobId, now, { ...opts(), street: engine.streetTsid });
  if (status !== 'active' && status !== 'open') return null;
  const row = state.jobs[jobId] || {};
  if (job.kind === 'hall' && !row.hall?.claimed) return null;
  if (job.kind === 'hallup' && (!hallUpgradeBegun(row) || !awayOk(engine, job))) return null;
  for (const r of phaseRequirements(state, catalog, jobId)) {
    if (r.type !== 'item' || r.classId !== cls || !r.open) continue;
    const left = Math.max(0, r.need - r.got - (shared(jobId) ? n0(row.held?.[r.id]) : 0));
    if (left < 1) continue;
    const cap = shared(jobId) ? reqCapInfo(row, r.id, now) : null;
    const can = cap ? Math.min(left, cap.capLeft) : left;
    const have = Math.min(countItem(engine.inv, cls), keptLeaves(cls));
    const why = can < 1 ? reqCapHint(cap, now) : have < 1 ? keptWhy(cls) : '';
    return { rid: r.id, left, give: Math.max(0, Math.min(have, can)), why };
  }
  return null;
}

/** The project a thing on the street stands for and its step for `cls`: { jobId, ask } or null. */
function projectAt(engine, target, cls) {
  let ids = [];
  if (target?.classId === BOARD_CLASS) ids = headRows(engine).filter((r) => !(giver && spiritOffers(r.jobId)) && !lotOffers(r.jobId)).map((r) => r.jobId);
  else if (PROJECT_THING(String(target?.classId || ''))) ids = [...external].filter(([, hooks]) => hooks.target?.() === target).map(([id]) => id);
  for (const jobId of ids) {
    const ask = projectAsk(engine, jobId, cls);
    if (ask) return { jobId, ask };
  }
  return null;
}

/** The project's window, its step for `cls` in view with what you can give filled in. Contribute gives it. */
function openFilled(engine, jobId, cls) {
  if (panelJobId !== jobId || !panel || panel.hidden) openPanel(engine, jobId);
  const ask = projectAsk(engine, jobId, cls);
  if (!ask || ask.give < 1) return Boolean(ask);
  pickQty.set(`${jobId}:${ask.rid}`, ask.give);
  renderPanel(engine);
  panel.querySelector(`[data-sj-req="${ask.rid}"]`)?.scrollIntoView?.({ block: 'nearest' });
  return true;
}

/** The open window takes a pack stack too (js/drop-targets.js): letting go there fills in the same count. */
function windowTarget(engine) {
  const askFor = (d) => (d.stack.from === 'pack' && !d.stack.bag && d.stack.cls ? projectAsk(engine, panelJobId, d.stack.cls) : null);
  return {
    id: 'street-job',
    order: 14,
    scope: () => (panel && !panel.hidden && panelJobId ? panel : null),
    over(d, at) {
      const ask = askFor(d);
      if (!ask) {
        showWorldDropTip('');
        return null;
      }
      const meta = ITEM_CATALOG[d.stack.cls] || {};
      showWorldDropTip(ask.why || dropTip(GIVE_PROJECT_TIP, { stackName: meta.label || d.stack.cls, stackPlural: meta.namePlural, needed: ask.left }), Boolean(ask.why), at.x, at.y);
      return { ok: !ask.why };
    },
    leave: () => showWorldDropTip(''),
    end: () => showWorldDropTip(''),
    drop(d) {
      const ask = askFor(d);
      showWorldDropTip('');
      if (ask?.why) engine.toast?.(ask.why, 2400);
      else if (ask) openFilled(engine, panelJobId, d.stack.cls);
    },
  };
}

/** What the "How many?" pickers hold while the panel is open: `${jobId}:${rid}` -> count. */
const pickQty = new Map();

/**
 * JobDetailsUI.as's QuantityPicker (63-75: min 1, a Max button) and its Contribute button: from 1 to
 * `max` (what you have and the step still needs, 216), starting at 1 (131). `go(n)` contributes n.
 * Nothing to give (max 0) shows the picker greyed out and Contribute off.
 */
function qtyPicker({ jobId, rid, act, max, busy, go, why = '' }) {
  const key = `${jobId}:${rid}`;
  const top = Math.max(0, Math.floor(Number(max) || 0));
  const box = el('span', { class: 'sj-qty', dataset: { sjQty: act } });
  const label = el('label', {}, 'How many?');
  const input = el('input', { type: 'number', min: '1', max: String(Math.max(1, top)), inputmode: 'numeric', 'aria-label': 'How many?' });
  const minus = el('button', { type: 'button', 'aria-label': 'Fewer', dataset: { sjQtyStep: '-' } }, '−');
  const plus = el('button', { type: 'button', 'aria-label': 'More', dataset: { sjQtyStep: '+' } }, '+');
  const maxBtn = el('button', { type: 'button', dataset: { sjQtyMax: act } }, 'Max');
  const goBtn = el('button', { type: 'button', class: 'primary', dataset: { sjAct: act } }, 'Contribute');
  const set = (v) => {
    const n = top ? Math.max(1, Math.min(top, Math.floor(Number(v)) || 1)) : 1;
    pickQty.set(key, n);
    input.value = String(n);
    minus.disabled = !top || n <= 1;
    plus.disabled = !top || n >= top;
    return n;
  };
  set(pickQty.get(key) || 1);
  input.disabled = maxBtn.disabled = !top;
  goBtn.disabled = !top || busy;
  // #904 (R60): with a reason, the dead buttons stay tappable and a tap says why (a disabled button
  // took the tap silently on a phone; its title showed only under a mouse).
  if (why) {
    for (const b of top ? [goBtn] : [goBtn, maxBtn, minus, plus]) if (b.disabled) markOff(b, why);
  }
  minus.addEventListener('click', () => set((pickQty.get(key) || 1) - 1));
  plus.addEventListener('click', () => set((pickQty.get(key) || 1) + 1));
  maxBtn.addEventListener('click', () => set(top));
  input.addEventListener('change', () => set(input.value));
  goBtn.addEventListener('click', () => {
    const n = set(input.value || pickQty.get(key) || 1);
    pickQty.set(key, 1);
    go(n);
  });
  box.append(label, minus, input, plus, maxBtn, goBtn);
  return box;
}

/**
 * #1568: the loading card's "Led by" for a finished street upgrade (location.js 3201-3229, the top 3
 * of getJobLeaderboard; LoadingLocationView.as 772-789). Online, the server's row for a done job keeps
 * its last phase's contributors (projects.go); solo, the player's own share of that phase. A world-built
 * upgrade has no contributors, and the card then shows only when it was upgraded.
 */
function upgradeLeaders(engine, jobId) {
  const job = jobId && catalog?.jobs?.[jobId];
  const row = job && state.jobs[jobId];
  if (!row || !job.phases?.length) return [];
  const last = job.phases.length - 1;
  return upgradeLeadersOf(row, job, phaseClass(catalog, jobId, last)?.def, jobDivisor(job), { shared: shared(jobId), playerLabel: engine?.playerLabel });
}

/**
 * The dialog's rewards (JobDialog.as showRewards 713-742) and Leaderboard (763-770, LeaderboardUI.as;
 * items/include/jobs.js getJobLeaderboard 524-560: the top ten, two-decimal shares, your place). A
 * restoration or the house's floor shows neither (JobDialog.as 348-357, 715), a group hall no rewards.
 */
function renderRewardsAndBoard(engine, jobId, job, def, row, status) {
  const rewardsBox = panel.querySelector('[data-sj-rewards]');
  const boardBox = panel.querySelector('[data-sj-board]');
  rewardsBox.replaceChildren();
  boardBox.replaceChildren();
  const live = status.status === 'active' || status.status === 'open';
  const words = live ? jobRewardsText(job, def, { giant: giantDisplayName, drop: (id) => catalog.drops?.[id]?.name || id }) : null;
  rewardsBox.hidden = !words?.all && !words?.top;
  if (words?.all) rewardsBox.append(el('span', {}, words.all));
  if (words?.top) rewardsBox.append(el('br'), el('span', {}, words.top));
  const divisor = jobDivisor(job);
  let board = null;
  if (live && job.kind !== 'restore') {
    if (shared(jobId)) board = leaderboard(row, def, divisor, n0(mp?.client?.me?.id));
    else {
      const mine = n0(row.mine?.[def && job.phases[row.phase || 0]?.classTsid]);
      board = leaderboard(mine ? { top: [{ id: 1, name: 'You', cost: mine }] } : {}, def, divisor, 1);
    }
  }
  boardBox.hidden = !board?.top?.length;
  if (!board?.top?.length) return;
  boardBox.append(el('b', {}, 'Leaderboard'));
  const ol = el('ol');
  for (const t of board.top) {
    const li = el('li', { class: board.me?.position === t.position ? 'is-me' : '' }, `${t.name} ${t.contributions}%`);
    ol.append(li);
  }
  boardBox.append(ol);
  if (board.me && board.me.position > board.top.length) boardBox.append(el('p', { class: 'is-me' }, `You: ${board.me.position}. ${board.me.contributions}%`));
}

function closePanel() {
  if (panel) panel.hidden = true;
  thanksHide();
  panelDelayUntil = 0;
  panelDelayMin = 0;
  if (engineRef) publish(engineRef);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * G1073: an item ask's "Where to get it", the item's Encyclopedia page at How to get it
 * (js/street-job-asks.js), or null when it has no page. Before the index is in it asks for it
 * once and draws the board again when it lands.
 */
let askIndexAsked = false;
function boardEncyLink(engine, subject, className) {
  if (!subject || typeof engine?.encyclopediaLink !== 'function') return null;
  const a = engine.encyclopediaLink(subject, className);
  if (!a && !engine.encyclopediaReady && !askIndexAsked && typeof engine.encyclopediaLoad === 'function') {
    askIndexAsked = true;
    Promise.resolve(engine.encyclopediaLoad()).then(() => renderPanel(engine), () => {});
  }
  return a || null;
}
function askGetLink(engine, subject) {
  const a = boardEncyLink(engine, subject, 'sj-get');
  if (!a) return null;
  a.href = itemGetHref(a.href);
  a.textContent = JOB_ASK_TEXT.getIt;
  a.title = JOB_ASK_TEXT.getItTip(sitePageWhere(a.href));
  a.dataset.sjGet = subject.id;
  return a;
}

/** I1357: what is put in counts for a goal that follows this project (features/make-goals-feature.js). */
function goalsSeen(engine, jobId) {
  const row = state.jobs[jobId];
  if (!row || !catalog || !jobDef(catalog, jobId)) return;
  engine?.query?.('projectSeen', { job: wireOf(jobId), phase: row.phase || 0, over: Boolean(row.doneAt), rows: phaseRequirements(state, catalog, jobId).map((r) => ({ rid: r.id, need: r.need, got: r.got })) }, engine);
}

function renderPanel(engine) {
  if (!panel || panel.hidden || !panelJobId || !catalog) return;
  if (!jobDef(catalog, panelJobId)) {
    panel.hidden = true;
    return;
  }
  const jobId = panelJobId;
  const job = jobDef(catalog, jobId);
  const status = jobStatus(state, catalog, jobId, Date.now(), { ...opts(), street: engine.streetTsid });
  const row = state.jobs[jobId] || { phase: 0 };
  const pcx = phaseClass(catalog, jobId, Math.min(status.phase, job.phases.length - 1));
  const def = pcx.def;
  const q = (s) => panel.querySelector(s);
  const kind = external.get(jobId)?.kindLabel || job.kindLabel || { upgrade: 'Street Upgrade', restore: 'Restoration Project', hall: HALL_TEXT.kicker }[job.kind] || 'Street Project';
  q('[data-sj-kicker]').textContent = `${kind} · ${external.get(jobId)?.kicker || job.hub || streetLabel(engine.streetTsid)}`;
  q('[data-sj-title]').textContent = job.title;
  // Job 13 E: a hall's build window carries the hall's thought icon by its title (the hall work's switch on).
  const iconUrl = job.kind === 'hall' ? hallWorkIcon(jobId) : '';
  if (iconUrl) {
    const img = el('img', { class: 'sj-hall-icon', src: iconUrl, alt: '', width: String(HALL_ICON_SIZE), height: String(HALL_ICON_SIZE), dataset: { sjHallIcon: '' } });
    img.style.cssText = 'vertical-align:middle;margin-right:8px';
    q('[data-sj-title]').prepend(img);
  }
  const desc = job.kind === 'street'
    ? plainText(jobText(job.desc || def.desc, { location: job.label }))
    : job.desc;
  q('[data-sj-desc]').textContent = desc;

  // Upgrade vote.
  const optBox = q('[data-sj-options]');
  optBox.replaceChildren();
  optBox.hidden = job.kind !== 'upgrade';
  if (job.kind === 'upgrade') {
    const up = catalog.upgrades[job.street];
    const chosen = (shared(jobId) && mpChoice[jobId]) || row.option || up.options[0]?.id;
    for (const o of up.options) {
      const b = el('button', { type: 'button', class: o.id === chosen ? 'is-chosen' : '', dataset: { sjOption: o.id } });
      b.append(document.createTextNode(`${o.id === chosen ? '★ ' : ''}${o.name}`), el('span', {}, o.desc));
      b.disabled = status.status === 'done';
      b.addEventListener('click', () => {
        // Shared: the option you back rides on each contribution (the server counts the votes).
        if (shared(jobId)) {
          mpChoice[jobId] = o.id;
          renderPanel(engine);
          return;
        }
        chooseOption(state, catalog, jobId, o.id);
        engine.save();
        renderPanel(engine);
      });
      optBox.append(b);
    }
  }

  // A group hall: who has it, or the claim (G331).
  const hallBox = q('[data-sj-hall]');
  const hall = job.kind === 'hall' ? row.hall || null : null;
  // Stage 1 (Austin 2026-12-07): a hall upgrade takes nothing until the founder or an officer starts it.
  const unbegun = job.kind === 'hallup' && !hallUpgradeBegun(row) && status.status !== 'done' && status.status !== 'built';
  // Lane libfind: a started hall project opened away from its street (the Hall Room's bar) shows how it
  // stands; things go in at its board there (the realtime server takes them only on its street).
  const away = job.kind === 'hallup' && !unbegun && status.status !== 'done' && status.status !== 'built' && !awayOk(engine, job);
  const unclaimed = (job.kind === 'hall' && !hall?.claimed && status.status !== 'done') || unbegun || away;
  const lockedText = unbegun ? HALL_UPGRADE_TEXT.locked : away ? HALL_UPGRADE_TEXT.atBoard : HALL_TEXT.locked;
  // #1310: show phase delay/cooldown prominently at the top of the board dialog so players can preview the next phase.
  const delayText = pcx.phase.delayText ? plainText(jobText(pcx.phase.delayText, { location: job.label })) : '';
  const delayBanner = !unclaimed ? phaseDelayNotice(status, { phaseCount: job.phases.length, delayText }) : null;
  const delayBox = q('[data-sj-delay]');
  if (delayBox) {
    delayBox.replaceChildren();
    delayBox.hidden = !delayBanner;
    if (delayBanner) delayBox.append(el('strong', {}, delayBanner.title), el('span', {}, delayBanner.detail));
  }
  panelDelayUntil = delayBanner && status.until ? Number(status.until) || 0 : 0;
  panelDelayMin = panelDelayUntil ? phaseOpensInMins(panelDelayUntil) : 0;
  hallBox.hidden = job.kind !== 'hall' && !unbegun;
  if (job.kind === 'hall') renderHall(engine, hallBox, jobId, job, hall, status);
  else if (unbegun) renderUpgradeStart(engine, hallBox, jobId, job);

  const reqs = status.status === 'done' || status.status === 'built'
    ? phaseRequirements(state, catalog, jobId, job.phases.length - 1)
    : phaseRequirements(state, catalog, jobId);
  // JobDialog.as updateProgress 655-661 and quest.js 1012: by base cost, "N.N% complete".
  const perc = status.status === 'done' ? 1 : jobPerc(reqs);
  q('[data-sj-phase]').textContent = `Phase ${Math.min(job.phases.length, status.phase + 1)} of ${job.phases.length}: ${phaseTitle(job, pcx.phase, def)}`;
  // Chat 12-04 (ours, inventions project-phase-ency): the page of the class this phase really uses;
  // the board's words for it can stand for other phases with other amounts.
  const phaseEncy = q('[data-sj-phase-ency]');
  const phaseLink = boardEncyLink(engine, phasePageSubject(pcx.phase), 'sj-phase-link');
  if (phaseLink) {
    phaseLink.textContent = JOB_ASK_TEXT.phasePage;
    phaseLink.title = JOB_ASK_TEXT.getItTip(sitePageWhere(phaseLink.href));
    phaseLink.dataset.sjPhaseClass = pcx.phase.classTsid;
  }
  phaseEncy.replaceChildren(...(phaseLink ? [phaseLink] : []));
  phaseEncy.hidden = !phaseLink;
  q('[data-sj-bar]').style.width = `${Math.round(perc * 1000) / 10}%`;
  // hallux: a hall's steps counted beside its percent (cost-weighted, it moves little for cheap items).
  const counts = job.kind === 'hall' && status.status !== 'done' ? stepCountsText(reqs) : '';
  q('[data-sj-perc]').textContent = counts ? `${percentCompleteText(perc)} · ${counts}` : percentCompleteText(perc);

  goalsSeen(engine, jobId);
  const list = q('[data-sj-reqs]');
  list.replaceChildren();
  const open = (status.status === 'active' || status.status === 'open') && !unclaimed;
  const ctx = workCtx(engine);
  // G1073: anyone can give items; skills are for tool work (quest.js 1471, 942-986).
  const rule = q('[data-sj-rule]');
  rule.textContent = JOB_ASK_TEXT.rule;
  rule.hidden = !showAskRule(reqs, open);
  const now = Date.now();
  for (const r of reqs) {
    const li = el('li', { class: `sj-req${r.done ? ' is-done' : ''}${!r.done && delayBanner ? ' is-delayed' : !r.done && !r.open ? ' is-locked' : ''}`, dataset: { sjReq: r.id } });
    const iconCls = r.type === 'currants' ? 'currant' : r.classId;
    const img = el('img', { src: r.type === 'currants' ? CURRANTS_ART : itemIcon(iconCls), alt: '' });
    img.onerror = () => {
      img.style.visibility = 'hidden';
    };
    const text = el('div');
    const toolName = itemLabel(r.classIds?.[0] || r.classId);
    // #944 (R5): a restoration's item ask names its item as Glitch did, its own line the tooltip.
    const restoreAsk = job.kind === 'restore' && r.type === 'item';
    const title = r.type === 'work'
      ? `Contribute work: ${r.verb} with a ${toolName}`
      : restoreAsk ? itemAskWords(r, itemLabel)
        : reqTitle(r) || (r.type === 'currants' ? 'Contribute currants' : `Contribute ${itemLabel(r.classId, 2)}`);
    if (restoreAsk && reqTitle(r)) li.title = reqTitle(r);
    text.append(el('b', {}, title));
    const meta = [`${r.got.toLocaleString()} / ${r.need.toLocaleString()}`];
    if (r.type === 'item') meta.push(`you have ${countItem(engine.inv, r.classId)}`);
    if (r.type === 'work') meta.push(workStepCost(r));
    if (unclaimed) meta.push(lockedText);
    else if (delayBanner && !r.done) meta.push(delayBanner.short);
    else if (!r.done && !r.open) meta.push('opens after the earlier steps');
    if (shared(jobId) && row.held?.[r.id]) meta.push(`${row.held[r.id]} being counted`);
    text.append(el('small', {}, meta.join(' · ')));
    // G802: every work step not done names its skill, a locked one too, and says when you don't know it
    // (#425: lower or waived near the start, solo).
    const skillNote = workSkillNote(r, skillLabel, ctx.learned || []);
    if (skillNote) text.append(el('small', { class: `sj-skill${workSkillMissing(r, ctx.learned) ? ' is-missing' : ''}`, dataset: { sjSkill: r.skill || '' } }, skillNote));
    // #641: what an item ask's part takes to make (its tool and skills), the ones you lack marked.
    const make = itemMakeNote(r, { recipesFor: listRecipesProducing, skillLabel, itemName: (cls) => itemLabel(cls), learned: ctx.learned || [] });
    if (make) text.append(el('small', { class: `sj-skill${make.missing.length ? ' is-missing' : ''}`, dataset: { sjMake: r.classId } }, make.text));
    // G617: how gems are found, under a gem ask still open (the remake's own line; no source).
    if (r.type === 'item' && isGem(r.classId) && !r.done) text.append(el('small', { class: 'sj-hint', dataset: { sjHint: 'gems' } }, GEM_HINTS.project));
    // G1073: where an item comes from: its Encyclopedia page's How to get it (the item card's link).
    const getLink = askGetLink(engine, itemAskSubject(r, itemLabel));
    if (getLink) text.append(getLink);
    // I1357 (ours): Track this lists everything the item takes, in Quests.
    const track = r.type === 'item' && !r.done ? engine.query?.('trackThis', { cls: r.classId, src: { job: wireOf(jobId), phase: row.phase || 0, rid: r.id, label: job.title, need: r.need, got: r.got } }, engine) : null;
    if (track) text.append(track);
    const acts = el('div', { class: 'sj-acts' });
    // JobDetailsUI.as 63-75, 131, 216: "How many?", from 1 to what you have and the step still needs, 1 to start, Max.
    const capInfo = shared(jobId) && !r.done ? reqCapInfo(row, r.id, now) : null;
    const rawLeft = Math.max(0, r.need - r.got - (shared(jobId) ? n0(row.held?.[r.id]) : 0));
    const left = capInfo ? Math.min(rawLeft, capInfo.capLeft) : rawLeft;
    const capHint = open && r.open && capInfo && rawLeft > 0 ? reqCapHint(capInfo, now) : '';
    const capFull = Boolean(capHint && capInfo.capLeft === 0);
    if (capHint) text.append(el('small', { class: `sj-cap${capFull ? ' is-full' : ''}`, dataset: { sjCap: r.id } }, capHint));
    // #904 (R60): a step you can't give to (nothing to give, or it opens later) says why on a tap,
    // in the row (a live region), where before only a mouse's hover tooltip told it.
    const check = open && r.open && r.type === 'work' && !(work && work.jobId === jobId && work.rid === r.id) ? workCheck(state, catalog, jobId, r.id, ctx) : null;
    const have = r.type === 'item' ? Math.min(countItem(engine.inv, r.classId), keptLeaves(r.classId)) : r.type === 'currants' ? n0(engine.pc.currants) : 0;
    const why = capFull
      ? capHint
      : (r.type === 'item' && have < 1 && keptWhy(r.classId)) || askOffReason(r, { open, unclaimed, have, left: rawLeft, busy: Boolean(mp?.giving), work: check, plural: itemLabel(r.classId, 2), lockedText, delayReason: delayBanner?.reason || '' });
    if (why) {
      li.setAttribute(WHY_HOST, '');
      markWhyRow(li, why);
      text.append(el('small', { class: 'sj-why', role: 'status', 'aria-live': 'polite', hidden: '', [WHY_NOTE]: '', dataset: { sjWhy: r.id } }));
    }
    if (open && r.open) {
      if (r.type === 'item') {
        const max = Math.min(have, left);
        acts.append(qtyPicker({ jobId, rid: r.id, act: 'give', max, busy: Boolean(mp?.giving), go: (n) => doGive(engine, jobId, r.classId, n, r.id), why }));
      } else if (r.type === 'currants') {
        const max = Math.min(have, left);
        acts.append(qtyPicker({ jobId, rid: r.id, act: 'currants', max, busy: Boolean(mp?.giving), go: (n) => doCurrants(engine, jobId, n, r.id), why }));
      } else if (r.type === 'work') {
        const busy = work && work.jobId === jobId && work.rid === r.id;
        if (busy) {
          const b = el('button', { type: 'button', dataset: { sjAct: 'stop' } }, `Stop (${work.units})`);
          b.addEventListener('click', () => stopWork(engine, ''));
          acts.append(b);
        } else {
          const picker = qtyPicker({ jobId, rid: r.id, act: 'work', max: check.ok ? left : 0, busy: false, go: (n) => startWork(engine, jobId, r.id, n), why });
          if (check.ok) picker.title = `${left} units, ${(WORK_UNIT_MS / 1000).toFixed(1)}s each`;
          acts.append(picker);
          // JobDetailsUI.as 165-167: "But! <the reason>" when you can't do this work. hallux: not for a
          // missing skill, which the row's skill line already says ("needs Mining IV, you don't know it yet").
          if (!check.ok && !check.missingSkill) text.append(el('small', { class: 'sj-but', dataset: { sjBut: r.id } }, `But! ${check.msg}`));
          if (check.canHire && !shared(jobId)) {
            const quote = hireQuote(state, catalog, jobId, r.id);
            const h = el('button', { type: 'button', dataset: { sjAct: 'hire' } }, `Hire a hand · ${priceText(quote.cost)}`);
            h.title = `${check.msg} A neighbour who has it does the rest for its base cost.`;
            if ((engine.pc.currants || 0) < quote.cost) markOff(h, JOB_ASK_TEXT.whyHire(quote.cost));
            h.addEventListener('click', () => doHire(engine, jobId, r.id));
            acts.append(h);
          }
        }
      }
    } else if (r.done) {
      acts.append(el('small', {}, '✓'));
    }
    // #833 follow-up (ours, inventions project-ask-make): the Make window's ingredient Make on each item
    // still asked for: Make or Make More, else why not; Make opens its recipe, which leads back here.
    if (r.type === 'item' && !r.done && typeof engine.makeOffer === 'function') {
      const offer = engine.makeOffer(r.classId);
      if (offer?.sources?.length > 1) {
        // #1889: more than one way to make it (Red Elements from Beryl, Sparkly or Dullite): a button for each.
        for (const s of offer.sources) {
          const b = el('button', { type: 'button', class: 'sj-make', title: `${offer.make}: ${itemLabel(r.classId, 2)}. You have ${s.have} to use.`, dataset: { sjMakeGo: r.classId, sjMakeKey: s.key } }, `${s.name} (${s.have})`);
          b.addEventListener('click', () => makeForProject(engine, jobId, s.key));
          acts.append(b);
        }
      } else if (offer?.make) {
        const b = el('button', { type: 'button', class: 'sj-make', title: `${offer.make}: ${itemLabel(r.classId, 2)}`, dataset: { sjMakeGo: r.classId } }, offer.make);
        b.addEventListener('click', () => makeForProject(engine, jobId, offer.key));
        acts.append(b);
      } else if (offer?.reason) {
        text.append(el('small', { class: 'sj-make-why', dataset: { sjMakeWhy: r.classId } }, offer.reason));
      }
    }
    li.append(img, text, acts);
    list.append(li);
  }

  renderRewardsAndBoard(engine, jobId, job, def, row, status);

  // #502: a give's refusal stays under the asks (it was a 3.2 s toast only).
  const giveNote = q('[data-sj-note]');
  const gn = mp?.note?.kind === 'give' && mp.note.job === jobId ? mp.note.text : '';
  giveNote.textContent = gn;
  giveNote.hidden = !gn;

  const statusLine = q('[data-sj-status]');
  const mins = (t) => Math.max(1, Math.ceil((t - Date.now()) / 60000));
  statusLine.textContent = {
    done: `Finished. ${{ street: job.kind === 'street' ? openWords(job, job.connecting.includes(engine.streetTsid) ? engine.streetTsid : job.connecting[0]).status : '', restore: `${job.label} is restored.` }[job.kind] || `${job.label} is upgraded.`}`,
    built: `${job.label} is already built.`,
    delayed: `${delayText || 'The next phase is getting ready.'} It opens in ${pluralize(status.until ? mins(status.until) : 1, 'minute')}.`,
    cooldown: `This street just finished a project. The next one opens in ${pluralize(status.until ? mins(status.until) : 1, 'minute')}.`,
    active: `${soloAmountsLine(job) || `Solo amounts: 1/${SOLO_DIVISOR} of the original multiplayer totals.`}${work ? ` Working: ${work.units} units so far.` : ''}`,
    open: `${soloAmountsLine(job) || `Solo amounts: 1/${SOLO_DIVISOR} of the original multiplayer totals.`} Every contribution counts toward this phase.`,
  }[status.status];
  if (shared(jobId) && (status.status === 'active' || status.status === 'open')) {
    // The Leaderboard below names the contributors (items/include/jobs.js getJobLeaderboard).
    statusLine.textContent = `${MP_TEXT.note}${row.top?.length ? '' : ' Nobody has put anything in yet.'}${work ? ` Working: ${work.units} units so far.` : ''}`;
  }
  if (job.kind === 'hall' && status.status === 'done') statusLine.textContent = `${HALL_TEXT.owned(hallGroupFor(hall?.group, engine)?.name || 'A group')} ${hallStreetOpen(jobId) ? HALL_TEXT.openStreet : HALL_TEXT.noStreet}`;
  else if (unbegun) statusLine.textContent = HALL_UPGRADE_TEXT.locked;
  else if (away) statusLine.textContent = HALL_UPGRADE_TEXT.atBoard;
  else if (unclaimed) statusLine.textContent = job.kind === 'hall' ? '' : MP_TEXT.note;
  // hallux: a hall's status line is not the street projects' developer note on amounts.
  if (job.kind === 'hall' && statusLine.textContent.startsWith(MP_TEXT.note)) statusLine.textContent = statusLine.textContent.slice(MP_TEXT.note.length).trim();
  if (job.kind === 'restore' && (status.status === 'active' || status.status === 'open')) {
    const reward = Math.round((def.rewards?.xp || 0) * (Number(job.rewardMultiplier) || 1));
    statusLine.textContent = `${external.get(jobId)?.note || ''} Original amounts${jobDivisor(job) === 1 ? '' : ` / ${jobDivisor(job)}`}.${reward ? ` Finishing it pays up to ${reward.toLocaleString()} iMG.` : ''}${work ? ` Working: ${work.units} units so far.` : ''}`.trim();
  }

  // A project another feature owns may add one action of its own (a Tower floor's Cancel: home-street-mp-feature).
  const extra = q('[data-sj-extra]');
  extra.replaceChildren();
  const act = external.get(jobId)?.action;
  const showAct = Boolean(act?.label && typeof act.run === 'function' && shared(jobId) && (status.status === 'active' || status.status === 'open'));
  extra.hidden = !showAct;
  if (showAct) {
    const b = el('button', { type: 'button', dataset: { sjExtra: act.id || 'action' } }, act.label);
    b.addEventListener('click', () => {
      closePanel();
      act.run(engine, jobId);
    });
    extra.append(b);
  }

  const others = q('[data-sj-others]');
  others.replaceChildren();
  const rows = demo ? [] : streetJobs(state, catalog, engine.streetTsid, Date.now(), opts()).filter((r) => r.jobId !== jobId);
  others.hidden = !rows.length;
  if (rows.length) {
    others.append(document.createTextNode('More projects on this street:'));
    const ul = el('ul');
    for (const r of rows) {
      const li = el('li');
      const b = el('button', { type: 'button' }, jobDef(catalog, r.jobId).title);
      b.addEventListener('click', () => openPanel(engine, r.jobId));
      li.append(b, document.createTextNode(` · ${r.status}`));
      ul.append(li);
    }
    others.append(ul);
  }
  thanksPlace();
  publish(engine);
}

/**
 * #833 follow-up (ours, inventions project-ask-make): an item ask's Make: this window steps aside for
 * Make on the item's recipe ("Making Planks for <project>"), whose Back pill and finished pane reopen it.
 */
function makeForProject(engine, jobId, recipeKey) {
  const title = jobDef(catalog, jobId)?.title || 'the project';
  closePanel();
  const ok = engine.openMakeFor?.(recipeKey, { label: title, back: () => openPanel(engine, jobId) });
  if (!ok) openPanel(engine, jobId);
}

/** The claim (JobIntroUI.as: the cost, a group, "Claim this project!", the confirm) or who has it and the clock. */
/**
 * A hall upgrade not started yet (stage 1): who starts it, and the founder's or an officer's button
 * (features/group-hall-social-feature.js hallUpgradeStart asks the site, which tells the server).
 */
let upgradeStarting = '';
function renderUpgradeStart(engine, box, jobId, job) {
  box.replaceChildren(el('p', { dataset: { sjHallUp: 'locked' } }, HALL_UPGRADE_TEXT.locked));
  if (engine.query?.('hallLead', job.hall, engine) !== true) return;
  const rowEl = el('div', { class: 'sj-hall-row' });
  const b = el('button', { type: 'button', class: 'primary', dataset: { sjAct: 'hall-upgrade-start' } }, upgradeStarting === jobId ? HALL_UPGRADE_TEXT.starting : HALL_UPGRADE_TEXT.start);
  b.disabled = upgradeStarting === jobId;
  b.addEventListener('click', async () => {
    upgradeStarting = jobId;
    renderPanel(engine);
    let ok = false;
    try {
      ok = (await engine.query?.('hallUpgradeStart', job.hall, job.upgrade, engine)) === true;
    } finally {
      upgradeStarting = '';
    }
    if (ok && state.jobs[jobId]) state.jobs[jobId].begun = true;
    else if (ok) state.jobs[jobId] = { ...rowFromServer({}), begun: true };
    if (ok) engine.toast?.(HALL_UPGRADE_TEXT.started, 3600);
    placeHallBoard(engine);
    renderPanel(engine);
    publish(engine);
  });
  rowEl.append(b);
  box.append(rowEl);
}

function renderHall(engine, box, jobId, job, hall, status) {
  box.replaceChildren();
  const claim = hall?.claim || 0;
  const minutes = hall?.minutes || job.duration || 0;
  if (status.status === 'done') {
    box.append(el('p', {}, HALL_TEXT.owned(hallGroupFor(hall?.group, engine)?.name || 'A group')));
    return;
  }
  if (hall?.claimed) {
    box.append(el('p', {}, `${HALL_TEXT.claimedBy(hallGroupFor(hall.group, engine)?.name || 'a group')}${hall.by?.name ? ` (${hall.by.name})` : ''}.`));
    // hallux: someone outside the group can look the group up (Groups, Find).
    const mine = (engine.query?.('myGroupIds', engine) || []).map(Number);
    if (hall.group?.name && hall.group?.id && !mine.includes(Number(hall.group.id))) {
      const about = el('button', { type: 'button', class: 'sj-link', dataset: { sjHallAbout: '' } }, HALL_TEXT.aboutGroup(hall.group.name));
      about.addEventListener('click', () => engine.query?.('groupsFind', hall.group.name, engine));
      const line = el('p');
      line.append(about);
      box.append(line);
    }
    const clock = hallClock(hall);
    if (clock) box.append(el('p', { dataset: { sjHallClock: '' } }, clock));
    // hallux: the next phase's wait, at the top where it is seen (the status line sits under every step).
    if (status.status === 'delayed' && status.until) box.append(el('p', { dataset: { sjHallOpens: '' } }, HALL_TEXT.opensIn(status.phase + 1, Math.max(1, Math.ceil((status.until - Date.now()) / 60000)))));
    return;
  }
  // #502: your own claim says it is waiting, and a refusal or the street's silence is said here, not only in a toast.
  const note = hallClaimNote({ jobId, claiming: mp?.claiming, note: mp?.note });
  if (note?.kind === 'pending') {
    box.append(el('p', { dataset: { sjHallNote: 'pending' } }, note.text));
    return;
  }
  if (hall?.claiming) {
    box.append(el('p', {}, HALL_TEXT.claiming));
    return;
  }
  if (note) box.append(el('p', { class: 'sj-note', role: 'alert', dataset: { sjHallNote: 'refused' } }, note.text));
  // hallux: what a claim gets, its clock (phase 1 only), and phase 2's cooking, before anyone pays.
  const phases = job.phases?.length || 1;
  box.append(el('p', { dataset: { sjHallGet: '' } }, HALL_CLAIM_TEXT.get));
  box.append(el('p', { dataset: { sjHallClockRule: '' } }, HALL_CLAIM_TEXT.clock(minutes, phases)));
  if (phases > 1) {
    const asks = hallPhaseAsks(phaseRequirements(state, catalog, jobId, 1));
    if (asks.items.length) box.append(el('p', { dataset: { sjHallPhase2: '' } }, HALL_CLAIM_TEXT.phase2(asks.items.map((c) => itemLabel(c)).join(', '), asks.tools.map((c) => itemLabel(c)).join(', '))));
  }
  box.append(el('p', {}, `${HALL_TEXT.need} ${claim.toLocaleString()} currants.`));
  const groups = hallGroups.list;
  if (!groups) {
    loadHallGroups(engine);
    box.append(el('p', {}, 'Loading your groups...'));
    return;
  }
  if (!groups.length) {
    box.append(el('p', {}, HALL_TEXT.noGroup));
    return;
  }
  if (!groups.some((g) => g.id === hallGroups.chosen)) hallGroups.chosen = groups[0].id;
  // hallux #5: the skills the tool work needs, marked where nobody in the chosen group who is online knows it.
  const needs = hallWorkSkills((i) => phaseRequirements(state, catalog, jobId, i), phases);
  if (needs.length) {
    const chosen = groups.find((g) => g.id === hallGroups.chosen);
    const known = hallSkills.get(hallGroups.chosen);
    if (!known) loadHallSkills(engine, hallGroups.chosen);
    const ul = el('ul', { class: 'sj-hall-skills', dataset: { sjHallSkills: String(hallGroups.chosen) } });
    for (const n of needs) {
      const has = known ? known.skills.includes(n.skill) || (engine.learnedSkills || []).includes(n.skill) : null;
      const why = has == null ? HALL_CLAIM_TEXT.checking : has ? HALL_CLAIM_TEXT.someone : HALL_CLAIM_TEXT.nobody(chosen?.name || 'your group');
      ul.append(el('li', { class: has === false ? 'is-missing' : '', dataset: { sjHallSkill: n.skill, sjHallSkillKnown: has == null ? '' : String(has) } }, `${skillLabel(n.skill)} (${n.tools.map((c) => itemLabel(c)).join(' or ')}, phase ${n.phase}): ${why}`));
    }
    box.append(el('p', {}, HALL_CLAIM_TEXT.skills), ul);
  }
  const rowEl = el('div', { class: 'sj-hall-row' });
  if (hallConfirm === jobId) {
    rowEl.append(el('span', {}, HALL_TEXT.confirm(minutes)));
    const yes = el('button', { type: 'button', class: 'primary', dataset: { sjAct: 'claim-yes' } }, HALL_TEXT.yes);
    yes.addEventListener('click', () => {
      hallConfirm = '';
      mpClaim(engine, jobId, hallGroups.chosen);
    });
    const no = el('button', { type: 'button', dataset: { sjAct: 'claim-no' } }, HALL_TEXT.no);
    no.addEventListener('click', () => {
      hallConfirm = '';
      renderPanel(engine);
    });
    rowEl.append(yes, no);
  } else {
    const pick = el('select', { 'aria-label': HALL_TEXT.pickGroup, dataset: { sjHallGroup: '' } });
    for (const g of groups) {
      const o = el('option', { value: String(g.id) }, g.name);
      if (g.id === hallGroups.chosen) o.selected = true;
      pick.append(o);
    }
    if (!groups.some((g) => g.id === hallGroups.chosen)) hallGroups.chosen = groups[0].id;
    pick.addEventListener('change', () => {
      hallGroups.chosen = Number(pick.value) || 0;
      renderPanel(engine);
    });
    const b = el('button', { type: 'button', class: 'primary', dataset: { sjAct: 'claim' } }, HALL_TEXT.claim);
    b.disabled = (engine.pc.currants || 0) < claim || Boolean(mp?.claiming);
    b.addEventListener('click', () => {
      hallConfirm = jobId;
      if (mp?.note?.job === jobId) mp.note = null;
      renderPanel(engine);
    });
    rowEl.append(el('span', {}, HALL_TEXT.pickGroup), pick, b);
  }
  box.append(rowEl);
}

/** hallux #5: the skills each group's online members know (Groups::skills), by group id, kept a minute. */
const hallSkills = new Map();
const hallSkillsAsked = new Map();
function loadHallSkills(engine, gid) {
  if (!gid || Date.now() - (hallSkillsAsked.get(gid) || 0) < 60000) return;
  hallSkillsAsked.set(gid, Date.now());
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  account.groupSkills(gid)
    .then((a) => {
      hallSkills.set(gid, { skills: Array.isArray(a?.skills) ? a.skills.map(String) : [], online: Number(a?.online) || 1 });
      setTimeout(() => hallSkills.delete(gid), 60000);
    })
    .catch(() => {})
    .finally(() => renderPanel(engine));
}

/** The groups a claim may name: the caller's own (groddle/v1/groups, Groups::answer). */
const hallGroups = { list: null, chosen: 0, loading: null };
let hallConfirm = '';
function loadHallGroups(engine) {
  if (hallGroups.loading) return hallGroups.loading;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  hallGroups.loading = account.groups()
    .then((answer) => {
      hallGroups.list = normalizeGroups(answer).groups;
    })
    .catch(() => {
      hallGroups.list = null;
    })
    .finally(() => {
      setTimeout(() => {
        hallGroups.loading = null;
      }, hallGroups.list ? 60000 : 5000);
      renderPanel(engine);
    });
  return hallGroups.loading;
}

/** #290: `rid` is the row the player chose (street-jobs.js contributionReq); '' means the first open one. */
function doGive(engine, jobId, classId, n, rid = '') {
  const kept = keptWhy(classId, { n });
  if (kept) return engine.toast(kept), false;
  if (shared(jobId)) return mpGive(engine, jobId, { classId, n, rid });
  const res = contributeItems(state, catalog, jobId, classId, n, engine.inv, Date.now(), rid, opts());
  if (!res.ok) return engine.toast(res.msg), false;
  logGiven(engine, jobId, `You contributed ${res.amount} ${itemLabel(classId, res.amount)}.`);
  engine.playSound('ITEM_GIVE', { volume: 0.55 });
  engine.updateHud();
  afterContribution(engine, { ...res, jobId });
  engine.save();
  renderPanel(engine);
  thankItems(jobId, classId, res.amount);
  drawPlate(engine);
  return true;
}

function doCurrants(engine, jobId, n, rid = '') {
  if (shared(jobId)) return mpGive(engine, jobId, { currants: n, rid });
  const res = contributeCurrants(state, catalog, jobId, n, engine.pc, Date.now(), rid, opts());
  if (!res.ok) return engine.toast(res.msg), false;
  logGiven(engine, jobId, `You contributed ${res.amount.toLocaleString()} currants.`);
  engine.updateHud();
  afterContribution(engine, { ...res, jobId });
  engine.save();
  renderPanel(engine);
  thankCurrants(jobId, res.amount);
  drawPlate(engine);
  return true;
}

function doHire(engine, jobId, rid) {
  if (shared(jobId)) return false;
  const res = hireWork(state, catalog, jobId, rid, workCtx(engine));
  if (!res.ok) return engine.toast(res.msg), false;
  engine.pushActivity(`You hired a hand for ${res.units} units of work (${res.cost.toLocaleString()} currants).`);
  engine.updateHud();
  afterContribution(engine, { ...res, jobId });
  engine.save();
  renderPanel(engine);
  drawPlate(engine);
  return true;
}


/* ------------------------------------------------------------------ */
/* Multiplayer: the shared board (G346, projects.go)                    */
/* ------------------------------------------------------------------ */

const n0 = (v) => Math.max(0, Math.floor(Number(v) || 0));
/** A cancelled Tower floor's refund line (ours, project_refund). */
const REFUND_TEXT = (floor, what) => `${floor ? `Tower floor ${floor}` : 'A Tower floor'} you put things into was cancelled, so they came back to you: ${what}.`;

/** A give the server has not answered is let go after this (its answer still applies when it comes). */
const GIVE_WAIT_MS = 20000;
const WORK_WAIT_MS = 6000;
/** projects.go projectTextPace: a unit came before the server's pace allowed (#594). */
const WORK_PACE_REFUSAL = 'Work takes a moment a unit.';

/**
 * Writes the save now and waits for a write holding this change to land: true once the site has
 * accepted one (the ack of a project_given / project_reward waits on it, so the server keeps
 * sending the message until its effect is in a stored save). Not "saved": a player whose game
 * keeps changing never sees that state, and their acks never went (2026-11-11, 68 owed).
 */
async function persist(engine) {
  engine.save?.();
  return savedThrough(saveStore);
}

/**
 * A street's projects on arrival: the roads you stand past open, the giver (spirit, board or lot),
 * the barricades and the upgrade's flora. Solo at once; online once the server's state is in (#520).
 */
/** The hall demo (js/hall-demo.js, solo QA): its hall's rows, as the realtime server would send them, once a page. */
let hallDemoSeeded = false;
function seedHallDemo() {
  if (hallDemoSeeded || !hallDemo() || !catalog) return;
  hallDemoSeeded = true;
  mergeHalls(catalog);
  for (const [jobId, raw] of Object.entries(hallDemoRows(catalog))) state.jobs[jobId] = rowFromServer(raw);
}

function arrive(engine, mine) {
  if (mine !== generation || !catalog) return;
  arrivalOwed = 0;
  seedHallDemo();
  if (mpMode) mergeHalls(catalog);
  // Ticket 50: a street you stand on opens its roads, so none of them can cut you off from here,
  // and if closed roads further on still stand between here and the rest of the world, the
  // fewest of them open too (keepWayHome).
  if (!demo && noteArrival(state, catalog, engine.streetTsid, opts())) engine.save();
  if (!demo && !engine.param('jobdemo')) keepWayHome(engine, mine);
  const tsid = engine.streetTsid;
  // Gap 3: the street's spirit gives its projects (a QA demo's too, when one stands here).
  const spiritHere = streetSpirit(engine);
  if (demo) {
    if (spiritHere && spiritOffers(demo.jobId)) spawnGiver(engine, spiritHere);
  } else syncGiver(engine);
  if (demo && !giver) {
    const p = engine.player;
    const x = p.x + 110;
    spawnBoard(engine, { x, y: floorYAt(engine.platforms, x, p.y) });
  } else if (!demo && !board && boardNeeded(tsid, Boolean(spiritHere))) {
    // Lane libfind: a hall street's board stands by its Bookcase (hallBoardPoint), never where the
    // planner or your arrival put it (hall 689's stood 3,500 px off, or 220 px from where you came in).
    const point = hallBoardPoint(engine) || engine.placement('street-job-board')[0] || { x: engine.player.x + 220, y: engine.player.y };
    spawnBoard(engine, point);
  }
  lotGen = mine;
  lotStreet = lotJobIds(catalog, tsid).length > 0;
  if (lotStreet) syncLot(engine);
  drawBarricades(engine);
  drawFlora(engine);
}

/**
 * Lane libfind (Austin 2026-12-12): on a hall street, where its project board stands (street px, on
 * the floor): by the Bookcase, where the Library's build stage and Annex stand, clear of what the
 * hall has built (js/group-hall-board.js hallBoardSpot). null elsewhere, or with no street drawn.
 */
function hallBoardPoint(engine) {
  const job = hallStreetJob(engine.streetTsid);
  const street = engine.street;
  if (!job || !street?.bounds || !Array.isArray(street.platforms)) return null;
  const planned = hallBoardPlanned({ gardens: engine.placement('gardens'), rocks: engine.placement('rocks') });
  const spot = hallBoardSpot(job, { street, level: hallLevelOf(engine, job), library: hallLibraryState(job), planned });
  if (!spot) return null;
  const x = spot.x - street.bounds.l;
  return { x, y: floorYAt(engine.platforms, x, spot.y - street.bounds.t), by: spot.by };
}

/** Is a hall project's window open on its hall's street (where things go in)? Unknown halls count as here. */
function awayOk(engine, job) {
  const street = hallStreetOf(job?.hall)?.tsid;
  return !street || String(engine.streetTsid || '') === street;
}

/**
 * Lane libfind (Austin 2026-12-12): hall `jobId`'s project for its bar's Hall project button
 * ({ id, title, begun }): one under way first (things to put in), else the next to start, in the
 * board's order; null when nothing is left to build (or the hall's projects are not known here).
 */
function hallNextProject(jobId) {
  const street = hallStreetOf(String(jobId || ''))?.tsid;
  if (!catalog || !street) return null;
  const rows = streetJobs(state, catalog, street, Date.now(), opts()).filter((r) => {
    const job = jobDef(catalog, r.jobId);
    return job?.kind === 'hallup' && String(job.hall) === String(jobId) && r.status !== 'done' && r.status !== 'built';
  });
  const pick = rows.find((r) => state.jobs[r.jobId] && hallUpgradeBegun(state.jobs[r.jobId])) || rows[0];
  if (!pick) return null;
  return { id: pick.jobId, title: jobDef(catalog, pick.jobId).title, begun: hallUpgradeBegun(state.jobs[pick.jobId]) };
}

/** The hall board to its spot again: the Library started moves it out of the build stage's way. */
function placeHallBoard(engine) {
  if (demo || !board?.sprite || board.sprite.destroyed) return;
  const p = hallBoardPoint(engine);
  if (!p || (Math.round(board.sprite.x) === Math.round(p.x) && Math.round(board.sprite.y) === Math.round(p.y + 2))) return;
  board.sprite.x = p.x;
  board.sprite.y = p.y + 2;
  tickIndicators(engine);
}

/** Hall `job`'s Library from its project row: 'built', 'build' (started) or null (not started). */
function hallLibraryState(job) {
  const row = state.jobs?.[hallUpgradeId(String(job || ''), HALL_LIBRARY.key)];
  if (!row) return null;
  if (row.doneAt) return 'built';
  return hallUpgradeBegun(row) ? 'build' : null;
}

/** The Job Board sign off the street (onStreetClear, or the server says nothing here wants it). */
function clearBoard(engine) {
  if (!board) return;
  if (engine?.unregister && board.target) engine.unregister(board.target);
  if (board.sprite && !board.sprite.destroyed) board.sprite.destroy({ children: true });
  board = null;
  boardIndicator = null;
}

function ensureMp(engine) {
  if (mp || !mpMode || !catalog || typeof document === 'undefined') return mp;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  mergeHalls(catalog);
  if (!mpMigrated) {
    mpMigrated = true;
    // The server's rows replace any this character kept on its own (a project it finished keeps its road).
    if (migrateToShared(state, catalog)) engine.save?.();
  }
  mp = createMp(engine, client);
  globalThis.groddleProjects = mp;
  return mp;
}

/** R59b: the shortest gap between two redraws of the board and panel for the server's project messages (ms). */
export const REFRESH_MS = 250;

function createMp(engine, client) {
  let offset = 0;
  let synced = null;
  const s = { client, giving: null, applying: new Set(), lastError: '', get offset() { return offset; } };
  const clock = (msg) => {
    if (Number(msg?.now) > 0) offset = Number(msg.now) - Date.now();
  };
  const refresh = () => {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = null;
    refreshAt = Date.now();
    // #339: the spirit's giver follows the server's project state, not only the state on arrival.
    syncGiver(engine);
    // #520: a Job Board put up for a project the server says is built comes down.
    if (board && !demo && !boardNeeded(engine.streetTsid, Boolean(streetSpirit(engine)))) clearBoard(engine);
    placeHallBoard(engine);
    drawPlate(engine);
    renderPanel(engine);
    publish(engine);
  };
  // R59b: a busy project sends project_state for every unit of work anyone puts in; for those the
  // board and the panel are drawn again at most every REFRESH_MS (the first at once, the last always).
  let refreshAt = 0;
  let refreshTimer = null;
  const refreshSoon = () => {
    if (refreshTimer) return;
    const wait = refreshAt + REFRESH_MS - Date.now();
    if (wait <= 0) refresh();
    else refreshTimer = setTimeout(refresh, wait);
  };
  s.sync = () => {
    synced = client.street || '';
    // Ticket 81: with the Projects panel open, the answer brings your projects too (project_mine).
    if (pj.open) pj.asked = Date.now();
    client.send('project_sync', pj.open ? { mine: true } : {});
  };
  client.on('hello', () => s.sync());
  client.on('roster', ({ street } = {}) => {
    if ((street || '') !== synced) s.sync();
  });
  if (client.state === 'online') s.sync();

  client.on('msg:project_world', (msg) => {
    clock(msg);
    // Ensure switched-on apartment towers from hello are merged into catalog BEFORE applyWorld filters built rows.
    if (Array.isArray(client.me?.aptTowers)) setTowerProjects(client.me.aptTowers);
    const towersChanged = mergeTowerRestores(catalog);
    const upkeepSwitched = typeof client.me?.upkeep === 'string' && setUpkeepRunning(client.me.upkeep); // upkeep.go
    const upkeepChanged = mergeUpkeep(catalog) || upkeepSwitched;
    // Clear stale finished row if the running cleanup was restarted (e.g. admin force) and is no longer built.
    const runningUpkeep = upkeepRunning();
    if (runningUpkeep && !msg.built?.[runningUpkeep] && state.jobs[runningUpkeep]?.doneAt) {
      delete state.jobs[runningUpkeep];
      if (mineRows.get(runningUpkeep)?.doneAt) mineRows.delete(runningUpkeep);
    }
    // The hall upgrades join the board once the hello has turned the hall work on (it comes after the
    // catalog); a street that gained one is entered again so its board and giver stand.
    if ((mergeHalls(catalog) || towersChanged || upkeepChanged) && worldKnown && !arrivalOwed) arrivalOwed = generation;
    const wasKnown = worldKnown;
    const prevClosed = catalog && worldKnown ? closedStreets(state, catalog, opts()).join(',') : '';
    applyWorld(state, catalog, msg, offset);
    worldKnown = true;
    takeBells(engine, msg);
    // #520: the street entered before the server's answer arrives now.
    if (arrivalOwed && arrivalOwed === generation) arrive(engine, arrivalOwed);
    drawBarricades(engine);
    refresh();
    // #2207: once the server's world state arrives (or street closures change), let map routes recover / replan.
    const nextClosed = catalog ? closedStreets(state, catalog, opts()).join(',') : '';
    if (!wasKnown || nextClosed !== prevClosed) engine.query?.('mapRoutesWorldReady', engine);
    // B1: the street stood as archived until now; an upgrade the world built here builds it again.
    rebuildIfUpgraded(engine);
  });
  client.on('msg:upkeep', (msg) => {
    const jobId = typeof msg?.job === 'string' ? msg.job : '';
    const switched = setUpkeepRunning(jobId);
    const changed = mergeUpkeep(catalog) || switched;
    // Admin force-restarting the same cleanup id: clear any stale finished row so the board and dirt reset.
    const cleared = Boolean(jobId && state.jobs[jobId]?.doneAt);
    if (cleared) {
      delete state.jobs[jobId];
      if (mineRows.get(jobId)?.doneAt) mineRows.delete(jobId);
    }
    if (changed || cleared) {
      if (worldKnown && engine.streetTsid && !board && !demo && boardNeeded(engine.streetTsid, Boolean(streetSpirit(engine)))) {
        arrive(engine, generation);
      }
      refresh();
    }
    if (changed || jobId) s.sync();
  });
  // I469: which switches are on (project_bells.go), and what opened (owed: said once, however often it comes).
  client.on('msg:project_bells', (msg) => {
    takeBells(engine, msg);
    const why = bellRefusal(msg.why, bells.max);
    if (why) engine.toast(why, 3200);
    projectsChanged(engine);
  });
  client.owed?.('project_open', (msg) => {
    tellOpened(engine, (Array.isArray(msg.jobs) ? msg.jobs : []).map((r) => ({ job: localOf(r?.job), phase: n0(r?.phase), phases: n0(r?.phases) })), { away: msg.away === true });
  });
  // Ticket 81: the answer to project_sync with mine: every project of yours, anywhere (the whole list).
  client.on('msg:project_mine', (msg) => {
    clock(msg);
    mineRows.clear();
    for (const [wire, row] of Object.entries(msg.jobs || {})) {
      const jobId = localOf(wire);
      // I469: a cleanup you helped with stays under Done after the next one takes its board (trackerCatalog).
      if (isSharedJob(catalog, jobId) || (isUpkeepJob(jobId) && n0(row?.done) > 0)) mineRows.set(jobId, rowFromServer(row, offset));
    }
    pj.answered = true;
    projectsChanged(engine);
  });
  client.on('msg:project_built', (msg) => {
    clock(msg);
    const jobId = String(msg.job || '');
    // #1568 call 4: an upgrade's project_built carries its top 3, as the world list does.
    applyWorld(state, catalog, { built: { [jobId]: { at: msg.at, option: msg.option, top: msg.top } }, rest: msg.rest }, offset);
    if (mineRows.has(jobId)) mineRows.get(jobId).doneAt = localTime(msg.at, offset) || 1;
    if (pj.open) askMine();
    const job = jobDef(catalog, jobId);
    if (work?.jobId === jobId) stopWork(engine, '');
    // locations/inc_jobs.js jobs_modify_connections: the road opens for everyone.
    if (job?.kind === 'street' && job.connecting.includes(engine.streetTsid)) engine.toast(openWords(job, engine.streetTsid).toast, 3200);
    if (job?.kind === 'hall' && msg.hall?.group?.name) {
      const row = state.jobs[jobId];
      if (row) row.hall = { ...(row.hall || {}), claimed: true, owned: true, group: { id: n0(msg.hall.group.id), name: String(msg.hall.group.name).slice(0, 40) } };
      // hallux #7: the group's members get their own card (Go in now; the administrator a What next list),
      // everyone on the street sees the party over the lot, and anyone else hears whose hall it is.
      const group = { id: n0(msg.hall.group.id), name: String(msg.hall.group.name).slice(0, 40) };
      const mine = engine.query?.('hallBuilt', { job: jobId, group }, engine) === true;
      if (job.connecting.includes(engine.streetTsid)) {
        if (lotStreet) syncLot(engine);
        partyOnLot(engine);
        if (!mine) engine.toast((hallStreetOpen(jobId) ? HALL_TEXT.builtOpen : HALL_TEXT.built)(group.name, hallStreetName(jobId)), 5000);
      }
    }
    drawBarricades(engine);
    refresh();
    // #2207: a street project finished live while standing on a street: let map routes recover / replan.
    if (job?.kind === 'street') engine.query?.('mapRoutesWorldReady', engine);
    // B1: someone else finished this street's upgrade while you stand on it: it is built again for you too.
    rebuildIfUpgraded(engine);
  });
  client.on('msg:project_street', (msg) => {
    clock(msg);
    for (const [wire, row] of Object.entries(msg.jobs || {})) {
      const jobId = localOf(wire);
      if (isSharedJob(catalog, jobId)) state.jobs[jobId] = rowFromServer(row, offset);
      if (mineRows.has(jobId) || mineTotal(state.jobs[jobId]) > 0) mineRows.set(jobId, state.jobs[jobId]);
    }
    refresh();
  });
  client.on('msg:project_state', (msg) => {
    clock(msg);
    const jobId = localOf(msg.job);
    if (!isSharedJob(catalog, jobId)) return;
    // HOMES3: a home restoration its owner gave up (home_projects.go homeDrop): everything put in is lost.
    if (msg.gone === true) {
      delete state.jobs[jobId];
      if (work?.jobId === jobId) stopWork(engine, '');
      mineRows.delete(jobId);
      refresh();
      return;
    }
    state.jobs[jobId] = rowFromServer(msg.row, offset);
    goalsSeen(engine, jobId);
    // Ticket 81: the Projects panel follows the board for a project of yours.
    if (mineRows.has(jobId) || mineTotal(state.jobs[jobId]) > 0) mineRows.set(jobId, state.jobs[jobId]);
    // Someone else finished the step you work on: the next open one for your tool, else a quiet stop (retargetWork).
    if (work?.mp && work.jobId === jobId && !work.awaiting) retargetWork();
    refreshSoon();
  });
  // G656: the world's featured street project (projects_featured.go), on every sync and when it changes or moves.
  client.on('msg:project_featured', (msg) => {
    clock(msg);
    const next = featuredFromServer(msg, offset);
    if (next) next.jobId = localOf(next.jobId);
    if (next?.back) next.back.jobId = localOf(next.back.jobId);
    // #780: one whose board no open road reaches is not shown as featured (featuredShown).
    featuredSent = next;
    const shown = featuredShown(engine, next);
    if (next && !waysReady) ways?.then(() => recheckFeatured(engine));
    const first = !s.featuredSeen;
    s.featuredSeen = true;
    const changed = featuredChanged(featured, shown);
    const prev = featured;
    featured = shown;
    // A new one while you play is said once (the first sync only shows it); G1140: a stand-in for one
    // waiting between phases, and that one coming back, say so (featuredToast).
    if (changed && !first && featured) {
      const now = Date.now();
      const text = featuredToast(prev, featured, now);
      engine.toast(text, 4200);
      engine.pushActivity(text);
      featuredWaitTold = prev?.back?.jobId === featured.jobId && featuredWaitMins(featured, now) ? featured : null;
    }
    // G1206: the start card's tile shows it next time, before the realtime session starts.
    writeFeaturedMemo(featuredStore(), featured);
    drawFeatured(engine);
    drawPlate(engine);
    projectsChanged(engine);
    // G1206: the start card's "See the project" asked before the server had said which it is. Nothing
    // is sent for it: the first project_featured after connecting (every project_sync carries one) answers.
    if (featuredOpenAsked) {
      featuredOpenAsked = false;
      if (featured) openFeatured(engine);
    }
  });
  client.on('msg:project_given', (msg) => applyGiven(msg));
  client.on('msg:project_refund', (msg) => applyRefund(msg));
  client.on('msg:project_worked', (msg) => mpWorked(engine, msg));
  client.on('msg:project_reward', (msg) => {
    applyReward(msg);
    if (pj.open) askMine();
  });
  client.on('msg:project_expired', (msg) => applyExpired(msg));
  // Gap 2: the other workers' tool bubbles (tickCrew).
  s.crew = new Map(); // id -> { tool, sprite }
  client.on('msg:project_working', (msg) => crewSet(engine, n0(msg.id), String(msg.tool || ''), String(msg.job || '')));
  client.on('msg:project_workers', (msg) => {
    for (const row of Array.isArray(msg.list) ? msg.list : []) crewSet(engine, n0(row?.id), String(row?.tool || ''), String(row?.job || ''));
  });
  client.on('roster', ({ players } = {}) => {
    const here = new Set((players || []).map((p) => n0(p?.id)));
    for (const id of [...s.crew.keys()]) if (!here.has(id)) crewDrop(id);
    crewNote(engine);
  });
  client.on('error', ({ code, message } = {}) => {
    if (code !== 'project' || !message) return;
    // #594: a unit the network delayed less than the last arrives early and the pace refuses it.
    // The run goes on: the unit did not count, and it is sent again at the next 1.5 s slot (a
    // whole unit after it was first sent, so the server's pace allows it). Once: a second pace
    // refusal in a row stops the run as any other refusal does.
    if (work?.mp && work.awaiting && message === WORK_PACE_REFUSAL && !work.paceRetry) {
      work.awaiting = 0;
      work.paceRetry = true;
      return;
    }
    // #502: the refusal is kept for the ask it answers and drawn in the panel (the hall box, or under the asks).
    const owner = refusalFor(s);
    s.note = owner ? { ...owner, text: owner.kind === 'claim' ? hallRefusalText(message) : message } : null;
    s.giving = null;
    s.claiming = null;
    s.lastError = message;
    if (work?.mp) stopWork(engine, message);
    else {
      engine.toast(message, 3200);
      engine.pushActivity(message);
    }
    renderPanel(engine);
    publish(engine);
  });

  /** project_given: the ledger took it, so it leaves the pack now (once: the id is remembered and saved). */
  async function applyGiven(msg) {
    const id = String(msg.id || '');
    if (!id) return;
    if (s.giving?.job === localOf(msg.job)) s.giving = null;
    if (s.applying.has(id)) return;
    if (mpLists.applied.includes(id)) {
      if (await persist(engine)) client.send('project_ack', { id });
      return;
    }
    s.applying.add(id);
    const jobId = localOf(msg.job);
    const items = Object.entries(msg.items && typeof msg.items === 'object' ? msg.items : {});
    for (const [c, n] of items) {
      const k = Math.min(countItem(engine.inv, c), n0(n));
      if (k > 0) removeItem(engine.inv, c, k);
    }
    const cur = Math.min(n0(msg.currants), n0(engine.pc.currants));
    if (cur > 0) {
      engine.pc.currants = n0(engine.pc.currants) - cur;
      noteCurrants(engine.pc, -cur, 'project', { l: msg.claim === true ? 'Group hall claimed' : 'Given to projects' });
    }
    remember(mpLists.applied, id);
    const [c, n] = items[0] || [];
    if (msg.claim === true) {
      // A group hall's claim (G331): the currants are spent, not contributed.
      s.claiming = null;
      s.note = null;
      engine.pushActivity(HALL_TEXT.paid(n0(msg.currants)));
    } else {
      // quest.js 1434: a restoration (type 5) adds no job_contributions.
      const rec = countsForBadges(jobDef(catalog, jobId)) ? markContributed(state, jobId, String(msg.cls || '')) : { newPhase: false };
      creditPhase(engine, rec);
      logGiven(engine, jobId, c ? `You contributed ${n0(n)} ${itemLabel(c, n0(n))}.` : `You contributed ${n0(msg.currants).toLocaleString()} currants.`);
    }
    if (c) engine.playSound('ITEM_GIVE', { volume: 0.55 });
    lastResult = `${jobId}:given:${c || 'currants'}`;
    engine.updateHud();
    refresh();
    if (msg.claim !== true) {
      if (c) thankItems(jobId, c, n0(n));
      else if (n0(msg.currants)) thankCurrants(jobId, n0(msg.currants));
    }
    const ok = await persist(engine);
    s.applying.delete(id);
    if (ok) client.send('project_ack', { id });
  }

  /**
   * project_refund: a Tower floor you put things into was cancelled by its owner (home_projects.go
   * towerCancel; ours, Austin 2026-12-05): what you gave comes back, once. The site's ledger has it
   * already; a load that applied it (the id listed) means the stored save has it too.
   */
  async function applyRefund(msg) {
    const id = String(msg.id || '');
    if (!id || s.applying.has(id)) return;
    if (mpLists.applied.includes(id)) {
      if (await persist(engine)) client.send('project_ack', { id });
      return;
    }
    s.applying.add(id);
    const items = Object.entries(msg.items && typeof msg.items === 'object' ? msg.items : {}).filter(([c, n]) => /^[a-z0-9_]{1,64}$/.test(c) && n0(n) > 0);
    for (const [c, n] of items) addItem(engine.inv, c, n0(n));
    const cur = n0(msg.currants);
    if (cur > 0) {
      engine.pc.currants = n0(engine.pc.currants) + cur;
      noteCurrants(engine.pc, cur, 'project', { l: 'Given to projects', back: true });
    }
    remember(mpLists.applied, id);
    const parts = items.map(([c, n]) => `${n0(n).toLocaleString()} ${itemLabel(c, n0(n))}`);
    if (cur > 0) parts.push(`${cur.toLocaleString()} currants`);
    if (parts.length) engine.pushActivity(REFUND_TEXT(n0(msg.floor), parts.join(', ')));
    lastResult = `${localOf(msg.job)}:refund`;
    engine.updateHud();
    engine.refreshPack?.();
    const ok = await persist(engine);
    s.applying.delete(id);
    if (ok) client.send('project_ack', { id });
  }

  /**
   * #1658: online home restorations (`h<owner>-<item>-<cycle>` / `y…`) and Tower floors (`t<owner>-<floor>`)
   * can be unregistered before `project_reward` arrives — `home_restored` / `home_tower_floor` arrive ahead
   * of the async ledger payout, a visitor can leave the home first, or an unacked reward drains on reconnect.
   * Reconstruct the type-5 job and phase class from the wire id and `msg.cls` rather than dropping the reward.
   */
  function fallbackHomeRewardJob(wire, msg, index, meId) {
    const tower = readTowerFloorWire(wire);
    if (tower) {
      const built = towerFloorProject(tower.floor - 1, wire);
      const phase = built?.phases?.[index] || null;
      const cls = phase?.classTsid || (typeof msg?.cls === 'string' ? msg.cls : '');
      const def = (cls && (catalog?.classes?.[cls] || built?.classes?.[cls] || towerFloorClass(cls))) || null;
      if (!built || !def) return null;
      const owner = n0(msg?.owner) || tower.owner;
      const place = meId > 0 && owner !== meId ? "in a friend's Tower" : 'in your Tower';
      const { classes: _own, ...rest } = built;
      return {
        job: { ...rest, place },
        pc: { phase: phase || { classTsid: cls, order: index + 1, delaySeconds: 0, label: def.title }, def },
      };
    }
    const home = readWireId(wire);
    if (!home) return null;
    const cls = typeof msg?.cls === 'string' ? msg.cls : '';
    const def = (cls && catalog?.classes?.[cls]) || null;
    if (!def) return null;
    const rest = Object.values(catalog?.restorations || {}).find((r) => r?.phases?.some((p) => p.classTsid === cls)) || null;
    if (!rest && def.type !== 5) return null;
    const phase = rest?.phases?.[index] || { classTsid: cls, order: index + 1, delaySeconds: 0, label: def.title || cls };
    const owner = n0(msg?.owner) || home.owner;
    const back = home.yard === 'back' || msg?.yard === 'back';
    const place = meId > 0 && owner !== meId
      ? (back ? "in a friend's yard" : "on a friend's home street")
      : (back ? 'in your yard' : 'on your home street');
    return {
      job: {
        kind: 'restore',
        title: def.title || rest?.label || phase.label,
        label: def.title || rest?.label || phase.label,
        desc: def.desc || '',
        phases: rest?.phases?.length ? rest.phases : [phase],
        divisor: 1,
        rewardMultiplier: 1,
        wire,
        place,
      },
      pc: { phase, def },
    };
  }

  /** project_reward: the server's share for this phase (players/inc_jobs.js); its currants and items are in the ledger already. */
  async function applyReward(msg) {
    const id = String(msg.id || '');
    if (!id || s.applying.has(id)) return;
    const plan = rewardPlan(msg, mpLists);
    if (plan.skip) {
      if (await persist(engine)) client.send('project_ack', { id });
      return;
    }
    s.applying.add(id);
    const wire = String(msg.job || '');
    const jobId = localOf(wire);
    const index = n0(msg.phase);
    let job = jobDef(catalog, jobId);
    let pc = job ? phaseClass(catalog, jobId, index) : null;
    // Rolled-over cleanup rewards (e.g. helped yesterday, logged in after today's rollover):
    // job is no longer in catalog.jobs, so resolve from upkeep definitions rather than dropping the reward.
    if ((!job || !pc?.def) && isUpkeepJob(jobId)) {
      job ||= upkeepJob(jobId, { online: true });
      const phase = job?.phases?.[index] || null;
      const cls = phase?.classTsid || (typeof msg.cls === 'string' ? msg.cls : '');
      const def = (cls && (catalog?.classes?.[cls] || UPKEEP_CLASSES[cls])) || null;
      if (job && def) pc = { phase: phase || { classTsid: cls, order: index + 1, label: def.title }, def };
    }
    if (!job || !pc?.def) {
      const recovered = fallbackHomeRewardJob(wire, msg, index, n0(client.me?.id));
      if (recovered) ({ job, pc } = recovered);
    }
    if (!job || !pc?.def) {
      s.applying.delete(id);
      return;
    }
    const parts = rewardParts(msg, { ledger: plan.ledger });
    const paid = payout(engine, parts.rewards);
    const paidPerformance = payout(engine, parts.performance);
    grantItems(engine, parts.performance.items);
    // quest.js 1715-1719: the top five get a job_phase_winner count (1671: never for a restoration).
    if (msg.top5 && countsForBadges(job)) {
      engine.achievement(PHASE_WINNER_COUNTER, 1);
      state.phaseWins += 1;
    }
    const out = {
      index,
      phase: pc.phase,
      def: pc.def,
      job,
      shared: true,
      // HOMES3: a shared restoration's award names the iMG it paid (finishRestore).
      rewards: paid,
      participation: Math.max(0, Number(msg.participation) || 0),
      // G1109: your share of the whole project, on the last phase's message (projects.go overallShareOf).
      overall: msg.final === true && msg.overall != null ? Math.max(0, Number(msg.overall) || 0) : null,
      // Your share of every phase (projects.go shares), and whether your contribution finished it (finisher).
      shares: msg.shares && typeof msg.shares === 'object' ? msg.shares : null,
      finisher: msg.finisher === true,
      finalPhase: msg.final === true,
      phaseCount: job.phases.length,
      participant: n0(msg.phases) >= 4,
      option: job.kind === 'upgrade' ? upgradeOption(catalog, job.street, msg.option) : null,
      next: job.phases[index + 1],
      readyAt: localTime(msg.readyAt, offset),
    };
    mpPhaseAward(engine, jobId, out, paid, paidPerformance, `${MP_TEXT.note} ${msg.winner ? MP_TEXT.winner : MP_TEXT.notWinner}`);
    remember(mpLists.rewarded, id);
    remember(mpLists.applied, id);
    const ok = await persist(engine);
    s.applying.delete(id);
    if (ok) client.send('project_ack', { id });
  }

  /** project_expired: your hall claim ran out of time (quest.js onJobTimeout 1356-1380); everything put in is lost. */
  async function applyExpired(msg) {
    const id = String(msg.id || '');
    if (!id || s.applying.has(id)) return;
    s.applying.add(id);
    const text = plainText(String(msg.text || ''));
    const jobId = String(msg.job || '');
    if (work?.jobId === jobId) stopWork(engine, '');
    engine.pushActivity(text);
    engine.award({ kind: 'quest', title: jobDef(catalog, jobId)?.title || 'Group Hall', body: '', subtitle: '', iconUrl: BOARD_ART, steps: [{ text, response: HALL_TEXT.shucks }], primaryLabel: HALL_TEXT.shucks });
    lastResult = `${jobId}:expired`;
    refresh();
    s.applying.delete(id);
    client.send('project_ack', { id });
  }

  // QA (window.groddleProjects): the board's own actions, and the row as this page sees it.
  s.open = (jobId) => openPanel(engine, jobId);
  s.give = (jobId, classId, n, rid = '') => doGive(engine, jobId, classId, n, rid);
  s.currants = (jobId, n, rid = '') => doCurrants(engine, jobId, n, rid);
  s.work = (jobId, rid, max = Infinity) => startWork(engine, jobId, rid, max);
  s.row = (jobId) => JSON.parse(JSON.stringify(state.jobs[jobId] || null));
  s.claim = (jobId, group) => mpClaim(engine, jobId, group);
  s.lists = () => ({ applied: [...mpLists.applied], rewarded: [...mpLists.rewarded] });
  s.working = () => (work ? { jobId: work.jobId, rid: work.rid, units: work.units } : null);
  s.roadOpen = (tsid) => !roadClosure(state, catalog, tsid, [tsid], opts());
  s.tick = (now) => {
    if (s.giving && now - s.giving.at > GIVE_WAIT_MS) {
      s.note = { kind: 'give', job: s.giving.job, text: MP_TEXT.noAnswer };
      s.giving = null;
      renderPanel(engine);
    }
    // #502: while the server's row says the hall is being claimed, the claim is yours (claim refuses a second) and still asked.
    if (s.claiming && now - s.claiming.at > GIVE_WAIT_MS && !state.jobs[s.claiming.job]?.hall?.claiming) {
      s.note = { kind: 'claim', job: s.claiming.job, text: HALL_TEXT.noAnswer };
      s.claiming = null;
      renderPanel(engine);
    }
    tickCrew(engine);
    // A hall's clock on the open panel, once a minute.
    if (panel && !panel.hidden && jobDef(catalog, panelJobId)?.kind === 'hall' && now - (s.clockAt || 0) > 30000) {
      s.clockAt = now;
      renderPanel(engine);
    }
  };
  return s;
}

/** An item or currant contribution: asked of the server, which asks the site's ledger; the pack changes on project_given. */
function mpGive(engine, jobId, what) {
  const s = ensureMp(engine);
  if (!s) return engine.toast(MP_TEXT.offline), false;
  if (s.giving) return engine.toast(MP_TEXT.counting), false;
  const money = what.currants != null;
  const reqs = phaseRequirements(state, catalog, jobId);
  // #290: the row the player chose; the server credits the req it is sent (projects.go give).
  const req = reqs.find((r) => (money ? r.type === 'currants' : r.type === 'item' && r.classId === what.classId) && r.open && (!what.rid || r.id === what.rid));
  if (!req) return engine.toast(money ? 'No currants are needed right now.' : 'Nothing here needs that right now.'), false;
  const have = money ? n0(engine.pc.currants) : countItem(engine.inv, what.classId);
  const row = state.jobs[jobId];
  const rawLeft = req.need - req.got - n0(row?.held?.[req.id]);
  const capInfo = reqCapInfo(row, req.id, Date.now());
  if (capInfo && capInfo.capLeft <= 0) {
    const msg = reqCapHint(capInfo, Date.now());
    engine.toast(msg, 3200);
    engine.pushActivity(msg);
    return false;
  }
  const n = Math.min(n0(money ? what.currants : what.n), have, capInfo ? Math.min(rawLeft, capInfo.capLeft) : rawLeft);
  if (n <= 0) return engine.toast(money ? 'You do not have any currants to give.' : "You don't have any."), false;
  const payload = { job: wireOf(jobId), req: req.id, option: mpChoice[jobId] || '' };
  if (money) payload.currants = n;
  else payload.n = n;
  // #105: the save lands first, so the ledger has what was made with the window open.
  const giving = { job: jobId, req: req.id, at: Date.now() };
  s.giving = giving;
  s.note = null;
  renderPanel(engine);
  publish(engine);
  const unsaved = () => {
    s.giving = null;
    engine.toast(MP_TEXT.unsaved);
    renderPanel(engine);
    publish(engine);
  };
  giveAfterSave({ persist: () => persist(engine), send: () => s.client.send('project_give', payload), still: () => s.giving === giving, unsaved }).then((sent) => {
    if (sent || s.giving !== giving) return;
    s.giving = null;
    engine.toast(MP_TEXT.offline);
    renderPanel(engine);
    publish(engine);
  });
  return true;
}

/** Claim a group hall for one of your groups (G331): the server asks the site, which takes the currants. */
function mpClaim(engine, jobId, group) {
  const s = ensureMp(engine);
  if (!s) return engine.toast(MP_TEXT.offline), false;
  if (s.claiming) return engine.toast(MP_TEXT.counting), false;
  if (!n0(group)) return engine.toast(HALL_TEXT.noGroup), false;
  // The claim's currants come out of the ledger too (#105): the save lands first.
  const claiming = { job: jobId, at: Date.now() };
  s.claiming = claiming;
  s.note = null;
  renderPanel(engine);
  publish(engine);
  const unsaved = () => {
    s.claiming = null;
    engine.toast(MP_TEXT.unsaved);
    renderPanel(engine);
    publish(engine);
  };
  giveAfterSave({ persist: () => persist(engine), send: () => s.client.send('project_claim', { job: jobId, group: n0(group) }), still: () => s.claiming === claiming, unsaved }).then((sent) => {
    if (sent || s.claiming !== claiming) return;
    s.claiming = null;
    engine.toast(MP_TEXT.offline);
    renderPanel(engine);
    publish(engine);
  });
  return true;
}

/** A shared work session: one unit sent every 1.5 s; it counts (energy, wear) when the server says so. */
function mpTickWork(engine, now) {
  if (!mp) {
    stopWork(engine, MP_TEXT.offlineWork);
    return;
  }
  if (work.awaiting) {
    if (now - work.awaiting > WORK_WAIT_MS) stopWork(engine, MP_TEXT.lostWork);
    return;
  }
  if (now < work.nextAt) return;
  if (!retargetWork()) return;
  const check = workCheck(state, catalog, work.jobId, work.rid, { ...workCtx(engine), tick: true });
  if (!check.ok) {
    stopWork(engine, check.msg);
    return;
  }
  if (!mp.client.send('project_work', { job: wireOf(work.jobId), req: work.rid, option: mpChoice[work.jobId] || '' })) {
    stopWork(engine, MP_TEXT.offlineWork);
    return;
  }
  work.awaiting = now;
  work.nextAt = now + WORK_UNIT_MS;
  // Ticket 242: the tool this unit uses (the first one may have broken and a requirement that
  // takes both variants goes on with the other), so its wear lands on that tool.
  work.unitTool = check.tool;
}

function mpWorked(engine, msg) {
  if (!work?.mp || localOf(msg.job) !== work.jobId || msg.req !== work.rid) return;
  work.awaiting = 0;
  work.paceRetry = false;
  const req = work.req;
  // items/include/jobs.js acceptJobWork: the unit's energy and tool wear (G289 loseEnergy).
  loseEnergy(engine.pc, req.energy);
  const wear = useToolCondition(engine.toolState, work.unitTool || work.tool, req.wear);
  work.units += 1;
  work.energy += req.energy;
  workFloat(engine, `+1 ${req.verbPast}`);
  if (wear?.msg) engine.pushActivity(wear.msg);
  const rec = countsForBadges(jobDef(catalog, work.jobId)) ? markContributed(state, work.jobId, work.cls) : { newPhase: false };
  creditPhase(engine, rec);
  engine.updateHud();
  drawPlate(engine);
  // The row may not have counted this unit yet (report 111), so a finished step is passed over by id.
  const next = n0(msg.left) <= 0 ? findWork(state, catalog, work.jobId, work.tool, work.rid) : work.rid;
  if (work.units >= work.maxUnits || !next) {
    stopWork(engine, '', n0(msg.left));
    return;
  }
  if (next !== work.rid) {
    work.rid = next;
    work.req = phaseRequirements(state, catalog, work.jobId).find((r) => r.id === next) || work.req;
  }
  if (panel && !panel.hidden) renderPanel(engine);
}

/** The phase award for a shared project, in the solo board's words (finishPhase) with the shared note. */
function mpPhaseAward(engine, jobId, out, paid, paidPerformance, note) {
  if (work?.jobId === jobId) stopWork(engine, '');
  const job = out.job || jobDef(catalog, jobId);
  const bits = [...rewardBits(paid), ...rewardBits(paidPerformance)];
  let title = `${job.title}: phase ${out.index + 1} of ${out.phaseCount}`;
  let steps;
  if (out.finalPhase) {
    ({ title, steps } = finishJob(engine, jobId, out, note));
  } else {
    steps = [
      {
        text: `Yay! The ${phaseOrdinal(out.index)} phase, ${phaseTitle(job, out.phase, out.def)}, of the project ${job.title} has been completed! You did ${out.participation}% of the work.`,
        response: 'View Rewards',
      },
      { text: note, response: 'Continue' },
    ];
    const upcoming = out.next;
    const mins = phaseOpensInMins(out.readyAt);
    steps.push({
      text: mins
        ? `${upcoming?.delayText ? `${plainText(jobText(upcoming.delayText, { location: job.label }))} It opens in ${pluralize(mins, 'minute')}.` : `The ${phaseOrdinal(out.index + 1)} phase, ${nextPhaseName(job, upcoming)}, opens in ${pluralize(mins, 'minute')}.`}`
        : `The ${phaseOrdinal(out.index + 1)} phase, ${nextPhaseName(job, upcoming)}, is ready now.`,
      response: 'OK',
    });
  }
  // hallux: a hall's award is a project's, not a quest's ("Quest Complete!" over a building phase).
  const kicker = job.kind === 'hall' ? (out.finalPhase ? HALL_TEXT.awardDone : HALL_TEXT.awardPhase) : undefined;
  engine.award({ kind: 'quest', ...(kicker ? { kicker } : {}), title, body: '', subtitle: bits.join(' · '), iconUrl: BOARD_ART, steps, primaryLabel: 'OK' });
  lastResult = `${jobId}:phase${out.index + 1}${out.finalPhase ? ':done' : ''}`;
  engine.pushActivity({ base: `Project phase complete: ${job.title}`, effects: { xp: paid.xp + paidPerformance.xp } });
  engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  engine.updateHud();
  renderPanel(engine);
  drawPlate(engine);
}

/* ------------------------------------------------------------------ */
/* QA                                                                   */
/* ------------------------------------------------------------------ */

function resolveDemo(engine) {
  const want = engine.param('jobdemo');
  if (!want || !catalog) return null;
  let jobId = catalog.jobs[want] ? want : null;
  if (!jobId) jobId = Object.keys(catalog.jobs).find((id) => catalog.jobs[id].phases.some((p) => p.classTsid === want)) || null;
  if (!jobId) {
    engine.toast(`No playable street project uses ${want}.`);
    return null;
  }
  const job = catalog.jobs[jobId];
  // Fresh demo row: not grandfathered, no cooldown, at the requested phase.
  state.grandfathered = state.grandfathered.filter((t) => t !== job.street);
  for (const t of job.connecting || [job.street]) delete state.streetDone[t];
  const byClass = job.phases.findIndex((p) => p.classTsid === want);
  const phase = Math.max(0, Math.min(job.phases.length - 1, Number(engine.param('jobphase')) || (byClass > 0 ? byClass : 0)));
  state.jobs[jobId] = { phase, got: {}, mine: {}, hired: {}, startedAt: 0, readyAt: 0, doneAt: 0, option: null };
  return { jobId, phase };
}

/** Seed one phase's needs (QA only): items, currants, a working tool + skill per work req. */
function seedPhase(engine, jobId, { realWork }) {
  const reqs = phaseRequirements(state, catalog, jobId);
  let currants = 0;
  const now = Date.now();
  for (const r of reqs) {
    if (r.done) continue;
    if (r.type === 'item') addItem(engine.inv, r.classId, r.need - r.got);
    if (r.type === 'currants') currants += r.need - r.got;
    if (r.type === 'work') {
      const quote = hireQuote(state, catalog, jobId, r.id);
      currants += quote.cost;
      if (realWork) {
        const tool = r.classIds?.[0] || r.classId;
        if (!countItem(engine.inv, tool)) addItem(engine.inv, tool, 1);
        if (r.skill && !engine.learnedSkills.includes(r.skill)) engine.grantSkill(r.skill);
      }
    }
  }
  engine.pc.currants = (engine.pc.currants || 0) + currants;
  forceMetabolic(engine.pc, 'energy', 100);
}

function autoplayStep(engine, now) {
  const jobId = extAuto?.jobId || (demo && engine.param('jobautoplay') ? demo.jobId : null);
  if (!jobId || autoplay.stage === 'done' || shared(jobId)) return;
  if (now < autoplay.timer) return;
  if (engine.questDialogueOpen()) {
    engine.acceptOpenOffer();
    autoplay.timer = now + 400;
    return;
  }
  if (document.querySelector('#award-screen:not([hidden])')) {
    // jobautoplay=hold leaves the first award open for a screenshot.
    if (engine.param('jobautoplay') === 'hold' || extAuto?.hold) {
      autoplay.stage = 'award';
      publish(engine);
      return;
    }
    document.querySelector('#award-screen [data-award-next]:not([hidden]), #award-screen [data-award-close]:not([hidden])')?.click();
    autoplay.timer = now + 500;
    return;
  }
  if (work) return;
  if (!jobDef(catalog, jobId)) {
    // An external project finished and its owner dropped it.
    autoplay.stage = 'done';
    extAuto = null;
    publish(engine);
    return;
  }
  const st = jobStatus(state, catalog, jobId, Date.now(), opts());
  if (st.status === 'done') {
    autoplay.stage = 'done';
    closePanel();
    publish(engine);
    return;
  }
  if (!panel || panel.hidden) openPanel(engine, jobId);
  if (autoplay.seededPhase !== st.phase) {
    autoplay.seededPhase = st.phase;
    autoplay.worked = {};
    seedPhase(engine, jobId, { realWork: true });
    if (jobDef(catalog, jobId).kind === 'upgrade') chooseOption(state, catalog, jobId, catalog.upgrades[jobDef(catalog, jobId).street].options.at(-1).id);
    renderPanel(engine);
    autoplay.timer = now + 700;
    return;
  }
  const reqs = phaseRequirements(state, catalog, jobId).filter((r) => r.open);
  const r = reqs[0];
  if (!r) {
    autoplay.timer = now + 500;
    return;
  }
  autoplay.stage = `phase${st.phase + 1}:${r.type}`;
  if (r.type === 'item') doGive(engine, jobId, r.classId, r.need - r.got, r.id);
  else if (r.type === 'currants') doCurrants(engine, jobId, r.need - r.got, r.id);
  else if (r.type === 'work') {
    // Two real work units, then hire the rest (both source paths).
    if (!autoplay.worked[r.id] && workCheck(state, catalog, jobId, r.id, workCtx(engine)).ok && r.need - r.got > 1) {
      autoplay.worked[r.id] = true;
      startWork(engine, jobId, r.id, 2);
    } else {
      const res = hireWork(state, catalog, jobId, r.id, workCtx(engine));
      if (!res.ok) {
        // Skill/tool in hand: finish it by hand but keep QA quick.
        const row = state.jobs[jobId];
        if (row) row.got[r.id] = r.need;
        const classTsid = jobDef(catalog, jobId).phases[row.phase].classTsid;
        row.mine[classTsid] = (row.mine[classTsid] || 0) + (r.need - r.got) * r.baseCost;
        if (phaseIsComplete(state, catalog, jobId)) finishPhase(engine, jobId);
        renderPanel(engine);
      } else {
        afterContribution(engine, { ...res, jobId });
        renderPanel(engine);
      }
    }
  }
  autoplay.timer = now + 650;
}

/* ------------------------------------------------------------------ */
/* QA attributes                                                        */
/* ------------------------------------------------------------------ */

function publish(engine) {
  if (!catalog) return;
  // Gap 3: the spirit's project first, else the board's.
  const head = (giver ? giverHeadline(engine) : null) || (board ? boardHeadline(engine) : null);
  const giving = head ? giverFor(head.jobId) : null;
  const giverSprite = giving === giver ? giver?.target?.sprite : board?.sprite;
  engine.setData('streetJobBoard', head?.jobId || '');
  engine.setData('streetJobBoardX', giverSprite && !giverSprite.destroyed ? String(Math.round(giverSprite.x)) : '');
  engine.setData('streetJobGiver', !head ? '' : giving === giver ? 'spirit' : 'board');
  engine.setData('streetJobBubble', (giving === giver ? giver?.bubble : board?.bubble) || '');
  engine.setData('streetJobStatus', head?.status || '');
  // G656: the giver's bubble carries the featured project's star.
  engine.setData('streetJobFeatured', head && featured?.jobId === head.jobId ? '1' : '');
  if (head) {
    const job = jobDef(catalog, head.jobId);
    const reqs = phaseRequirements(state, catalog, head.jobId);
    const need = reqs.reduce((s, r) => s + r.need, 0) || 1;
    const got = reqs.reduce((s, r) => s + r.got, 0);
    engine.setData('streetJobPhase', `${Math.min(job.phases.length, head.phase + 1)}/${job.phases.length}`);
    engine.setData('streetJobProgress', String(Math.round((got / need) * 100)));
  }
  engine.setData('streetJobClosedRoads', String(barricades.length));
  engine.setData('streetJobBuilt', String(Object.values(state.jobs).filter((r) => r.doneAt).length));
  engine.setData('streetJobPanel', panel && !panel.hidden ? panelJobId : '');
  engine.setData('streetJobWork', work ? `${work.rid}:${work.units}` : '');
  engine.setData('streetJobLast', lastResult);
  engine.setData('streetJobUpgrade', appliedUpgrade(state, catalog, engine.streetTsid)?.name || '');
  engine.setData('streetJobPlayable', String(catalog.counts?.playableJobs || 0));
  if (engine.param('jobautoplay') || extAuto) engine.setData('streetJobAutoplay', autoplay.stage);
  if (mpMode) {
    engine.setData('streetJobShared', mp ? 'on' : 'waiting');
    engine.setData('streetJobGiving', mp?.giving ? mp.giving.req : '');
    const row = head ? state.jobs[head.jobId] : null;
    const pcx = head ? phaseClass(catalog, head.jobId, row?.phase || 0) : null;
    engine.setData('streetJobTop', row && pcx?.def ? topLine(row, pcx.def, jobDivisor(jobDef(catalog, head.jobId))) : '');
    engine.setData('streetJobMine', row ? JSON.stringify(row.mine || {}) : '');
    const hall = head && jobDef(catalog, head.jobId)?.kind === 'hall' ? row?.hall : null;
    engine.setData('streetJobHall', hall ? `${hall.owned ? 'owned' : hall.claimed ? 'claimed' : hall.claiming ? 'claiming' : 'open'}:${hall.group?.name || ''}` : '');
  }
  projectsChanged(engine);
}

/* ------------------------------------------------------------------ */
/* Projects panel (ticket 81)                                           */
/* ------------------------------------------------------------------ */

/*
 * Ticket 81 (G520): the Projects panel lists every street project you have put something into
 * (js/projects-tracker.js has the data and the source notes, js/ui/projects-sheet.js the panel).
 * Solo reads the save's rows. Online asks the realtime server for your rows on every street
 * (project_sync with mine: project_mine, projects.go), keeps them in `mineRows`, and follows the
 * board messages for them; a server without it answers the sync as before, and the panel shows
 * what this page knows. Opened from the Menu (Projects), P, and the Map's "Street projects here".
 * A project that finished since you last opened the panel has a quiet dot on the Menu row and the
 * Menu button, and a New mark in the panel until it closes (state.trackerSeen); nothing else is said.
 */
const mineRows = new Map();
/** G656: the featured street project (js/featured-project.js featuredFromServer), online only; null in solo. */
let featured = null;
/** #780: the featured project as the server last sent it; `featured` holds it only while it is in reach. */
let featuredSent = null;

/** The streets whose board offers a job (catalog.byStreet), G tsids. */
function offersOf(jobId) {
  const out = [];
  for (const [tsid, ids] of Object.entries(catalog?.byStreet || {})) if ((ids || []).includes(jobId)) out.push(String(tsid).replace(/^L/, 'G'));
  return out;
}

/** The open world for a rider with papers (openForEveryone plus the subway): the server's "by subway" pick. */
let subwayCache = { key: '', reach: null };
function openBySubway() {
  const base = openForEveryone();
  if (!base) return null;
  if (subwayCache.key !== everyoneCache.key) {
    const closed = closedStreets(state, catalog, { ...opts(), mine: false });
    subwayCache = { key: everyoneCache.key, reach: openWorld(waysReady.roads, { closed, starter: streetIndex.default, free: waysReady.free }) };
  }
  return subwayCache.reach;
}

/**
 * Report #780: the featured project the page shows, null when its board stands out of reach
 * (js/featured-project.js featuredInReach; the server should never send one since #780). Canvas
 * featuredOutOfReach names one held back.
 */
function featuredShown(engine, f) {
  if (!f || !catalog) return f || null;
  // Before project_world the built streets are unknown here (the server sends it first on every sync).
  const reach = waitingWorld() ? null : f.subway ? openBySubway() : openForEveryone();
  const ok = featuredInReach(f, jobDef(catalog, f.jobId), offersOf(f.jobId), reach);
  engine?.setData?.('featuredOutOfReach', ok ? '' : f.jobId);
  return ok ? f : null;
}

/** #780: the roads finished loading after project_featured came: check it again. */
function recheckFeatured(engine) {
  const next = featuredShown(engine, featuredSent);
  if ((next?.jobId || '') === (featured?.jobId || '')) return;
  featured = next;
  writeFeaturedMemo(featuredStore(), featured);
  drawFeatured(engine);
  drawPlate(engine);
  projectsChanged(engine);
  if (featuredOpenAsked && featured) {
    featuredOpenAsked = false;
    openFeatured(engine);
  }
}
let featuredTick = 0;
/** #1195: the featured project a toast said "opens in" for, until it opens (featuredOpenedToast). */
let featuredWaitTold = null;
/** G1206: the start card's "See the project" came before project_featured did; the next one opens it. */
let featuredOpenAsked = false;
const pj = { panel: null, btn: null, dot: null, open: false, sessionSeen: 0, sig: '', badge: -1, asked: 0, answered: false, openNeeds: new Set(), last: '', pack: '', packAt: 0, aheadOpen: false, aheadTo: '', aheadSig: '', aheadRetry: 0 };

/** The rows the panel reads: the save's in solo; online the server's list, then this page's live board rows. */
function trackerRows() {
  if (!mpMode) return state.jobs;
  const rows = {};
  for (const [id, row] of mineRows) rows[id] = row;
  for (const [id, row] of Object.entries(state.jobs || {})) {
    if (rows[id] || !isSharedJob(catalog, id)) continue;
    // A finished project the world told of (project_world: when, not who): partial, its share unknown.
    rows[id] = mineTotal(row) > 0 ? row : { ...row, partial: true };
  }
  return rows;
}

/**
 * I469: the catalog the panel reads: the board's, and every finished cleanup of yours. The board's holds only the
 * cleanup running now (js/upkeep.js mergeUpkeep), so yesterday's left the panel as soon as today's began.
 */
let pastCache = { key: '', of: null, catalog: null };
function trackerCatalog(rows) {
  const past = Object.keys(rows).filter((id) => rows[id]?.doneAt && !catalog.jobs[id] && isUpkeepJob(id));
  if (!past.length) return catalog;
  const key = `${past.join(',')}|${catalog._boardsVersion || 0}`;
  if (pastCache.key !== key || pastCache.of !== catalog) {
    const jobs = { ...catalog.jobs };
    for (const id of past) jobs[id] = upkeepJob(id, { online: mpMode });
    pastCache = { key, of: catalog, catalog: { ...catalog, jobs, classes: { ...UPKEEP_CLASSES, ...catalog.classes } } };
  }
  return pastCache.catalog;
}

/** A street's name, region and map hub (assets/streets/index.json). */
const streetMeta = (tsid) => {
  const g = String(tsid || '').replace(/^L/, 'G');
  const meta = streetIndex?.streets?.[g];
  return { tsid: g, label: meta?.label || g, hubId: String(meta?.hubId || ''), hubName: meta?.hubName || '' };
};

/** What the Projects panel reads from you for its can-do marks (js/projects-tracker.js needCan). */
function projectsCtx(engine) {
  if (!engine?.inv) return null;
  const ctx = workCtx(engine);
  return { inv: ctx.inv, learned: ctx.learned || [], toolOk: ctx.toolOk, currants: engine.pc?.currants || 0, have: (cls) => countItem(engine.inv, cls) };
}

function trackerList(engine, seenAt) {
  if (!catalog) return { active: [], done: [], fresh: 0 };
  const rows = trackerRows();
  const known = {};
  // Only rows the board would read: a world-only row (doneAt, no share) still lists a job you joined.
  for (const [id, row] of Object.entries(rows)) known[id] = row?.partial && !row.doneAt ? null : row;
  const list = projectList(state, trackerCatalog(rows), known, {
    also: [...bellsHere(), ...bells.named],
    now: Date.now(),
    opts: opts(),
    seenAt,
    closed: closedStreets(state, catalog, opts()),
    labels: { item: (cls, n) => itemLabel(cls, n), skill: skillLabel, icon: itemIcon },
    // Ticket 81: each need says whether you can do it now (the board's rules: workCheck's tool and skill, what you carry).
    ctx: projectsCtx(engine),
  });
  list.featured = featuredEntry(engine, seenAt);
  for (const e of [...list.active, ...list.done, ...(list.featured ? [list.featured] : [])]) {
    if (known[e.jobId]?.partial) e.known = false;
    if (e.asked && !e.known) e.unknownText = PROJECTS_TEXT.aheadUnknown;
    const where = streetMeta(e.place);
    e.placeLabel = where.label;
    e.placeTip = e.finished ? `A guided path to ${where.label}` : `A guided path to ${giverNoun(e.place, e.jobId) || 'the project board'} on ${where.label}`;
  }
  return list;
}

/**
 * G656: the featured project's card for the Projects panel, whether or not you have put anything
 * in: the server's row from project_featured (what it still needs, anywhere), with your own share
 * from your list or this street's board.
 */
function featuredEntry(engine, seenAt) {
  if (!mpMode || !featured || !catalog || !jobDef(catalog, featured.jobId)) return null;
  const id = featured.jobId;
  const own = mineRows.get(id) || state.jobs[id] || null;
  const row = featured.row ? mergePersonalRow(rowFromServer(featured.row, mp?.offset || 0), own) : own;
  const e = projectEntry(state, catalog, id, row, {
    now: Date.now(),
    opts: opts(),
    seenAt,
    closed: closedStreets(state, catalog, opts()),
    labels: { item: (cls, n) => itemLabel(cls, n), skill: skillLabel, icon: itemIcon },
    ctx: projectsCtx(engine),
  });
  if (e) e.featured = true;
  return e;
}

/** G656: the line in the street name bubble and the Feat panel's row (js/ui/featured-project.js), multiplayer only. */
function drawFeatured(engine) {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const f = mpMode || qaFeatured ? featured : null;
  const onOpen = () => openFeatured(engine);
  // Ticket 240: the row (and the line's tip) say what is left, from the Projects panel's own entry.
  const needs = f && engine ? featuredNeedsLine(featuredEntry(engine, Number(state.trackerSeen) || 0)) : '';
  const now = Date.now();
  renderFeaturedLine(document, f, { onOpen, now, needs });
  renderFeaturedRow(document, f, { onOpen, now, needs });
  // #1195: a toast said when its next phase opens; once it is open (this draw comes as the wait ends), say so.
  if (featuredWaitTold) {
    const said = featuredOpenedToast(featuredWaitTold, f, now);
    if (said || f?.jobId !== featuredWaitTold.jobId) featuredWaitTold = null;
    // I469: with its switch on, that message says it (tellOpened).
    if (said && !bells.on?.has(f.jobId)) {
      engine?.toast?.(said, 4200);
      engine?.pushActivity?.(said);
    }
  }
  // G1023: "opens in N min" counts down a minute at a time and gives way to the progress when it opens.
  clearTimeout(featuredTick);
  featuredTick = 0;
  const wait = featuredWaitMins(f, now);
  // G1140: a stand-in's "Ex Lane is back in N min" counts down the same way.
  const until = wait ? f.readyAt : featuredWaitMins(f?.back, now) ? f.back.readyAt : 0;
  if (until) featuredTick = setTimeout(() => drawFeatured(engine), ((until - now) % 60_000 || 60_000) + 50);
  engine?.setData?.('featuredWait', wait ? String(wait) : '');
  engine?.setData?.('featuredNeeds', needs);
  engine?.setData?.('featuredJob', f?.jobId || '');
  engine?.setData?.('featuredPercent', f ? String(f.percent) : '');
  engine?.setData?.('featuredLabel', f?.label || '');
}

/** A click on the line or the row: the Projects panel on the featured project, its way there one click on. */
function openFeatured(engine) {
  if (!featured) return;
  // #1873: if the start card's "See the project" fired before the catalog loaded, wait for it so the featured card still scrolls and focuses.
  if (!catalog) {
    load().then(() => catalog && featured && openFeatured(engine));
    return;
  }
  // The Feat panel is a side sheet too: the Projects panel takes its place.
  const feat = document.getElementById('feat-panel');
  if (feat && !feat.hidden) document.getElementById('feat-close')?.click();
  // Ticket 240: its needs open, so what is left shows without another click.
  pj.openNeeds.add(featured.jobId);
  pj.sig = '';
  if (!pj.open) openProjects(engine);
  else renderProjectsPanel(engine);
  const card = pj.panel?.querySelector(`[data-featured="1"]`);
  card?.scrollIntoView?.({ block: 'nearest' });
  card?.querySelector('[data-pj-act="route"]')?.focus?.();
  engine.setData?.('featuredOpened', featured.jobId);
}

/**
 * QA (&projectsdemo=1, solo only, G1116): the Projects panel filled for a look without playing for
 * it: the first street upgrades, 2 under way and the rest finished an hour apart (upgrades only, so
 * no road opens), then the panel opens. Kept in the save like any contribution.
 * &projectsdemo=wait (#1776): the same, the first one's next phase 5 hours 48 min off.
 * &projectsdemo=stages (I469): instead, street projects of several phases: one in its first phase, one whose next
 * phase opens in 15 seconds, one whose next opens in 6 hours, and the running cleanup (&upkeepdemo) if there is one.
 * &projectsdemo=featured (G805): instead, the featured project's line in the street name bubble as
 * online, for a street project at 40%, and nothing seeded or opened.
 * &projectsdemo=featuredback (#1195): that project featured again after a stand-in, its phase 2 still
 * 2 hours off: the toast online shows then (featuredToast), and the line.
 */
let qaProjectsSeeded = false;
let qaFeatured = false;
function qaProjectsDemo(engine) {
  if (qaProjectsSeeded || mpMode || !catalog || !engine.param?.('projectsdemo')) return;
  qaProjectsSeeded = true;
  const demo = engine.param('projectsdemo');
  if (demo === 'featured' || demo === 'featuredback') {
    const id = Object.keys(catalog.jobs).find((k) => catalog.jobs[k].kind === 'street' && catalog.jobs[k].phases.length > 1);
    const job = catalog.jobs[id];
    const msg = { job: id, kind: 'street', street: job.street, board: job.connecting[0], label: job.label, hub: job.hub, phases: job.phases.length, percent: 40, perc: 0.4 };
    if (demo === 'featured') featured = featuredFromServer(msg);
    else {
      const now = Date.now();
      const ready = now + 2 * 3_600_000;
      const standIn = featuredFromServer({ ...msg, job: 'qa-stand-in', label: 'A stand-in', back: { job: id, label: job.label, ready } });
      featured = featuredFromServer({ ...msg, phase: 1, ready });
      const text = featuredToast(standIn, featured, now);
      engine.toast(text, 4200);
      engine.pushActivity(text);
      featuredWaitTold = featured;
    }
    qaFeatured = true;
    drawFeatured(engine);
    return;
  }
  const now = Date.now();
  if (demo === 'stages') {
    const long = Object.keys(catalog.jobs).filter((id) => catalog.jobs[id].kind === 'street' && catalog.jobs[id].phases.length > 2 && jobStatus(state, catalog, id, now, opts()).status === 'open').slice(0, 3);
    for (const [i, id] of [...long, ...(upkeepRunning() ? [upkeepRunning()] : [])].entries()) {
      const row = (state.jobs[id] = normalizeStreetJobState({ jobs: { [id]: {} } }).jobs[id]);
      row.mine[catalog.jobs[id].phases[0].classTsid] = 20 + i;
      row.startedAt = now - 3_600_000;
      if (i === 1 || i === 2) Object.assign(row, { phase: 1, readyAt: now + (i === 1 ? 15_000 : 6 * 3_600_000) });
    }
    openProjects(engine);
    return;
  }
  const ups = Object.keys(catalog.jobs).filter((id) => catalog.jobs[id].kind === 'upgrade').slice(0, 16);
  ups.forEach((id, i) => {
    const job = catalog.jobs[id];
    const row = normalizeStreetJobState({ jobs: { [id]: {} } }).jobs[id];
    row.mine[job.phases[0].classTsid] = 20 + i;
    row.startedAt = now - (i + 2) * 3_600_000;
    if (i >= 2) {
      row.phase = job.phases.length - 1;
      row.doneAt = now - (i - 1) * 3_600_000;
    } else {
      state.jobs[id] = row;
      const reqs = phaseRequirements(state, catalog, id);
      for (const r of reqs.slice(0, 1 + i)) row.got[r.id] = Math.ceil(r.need / 2);
      if (demo === 'wait' && i === 0) row.readyAt = now + 348 * 60_000;
    }
    state.jobs[id] = row;
  });
  engine.save?.();
  openProjects(engine);
}

/** How many projects of yours finished since you last looked (the Menu's dot). */
function freshCount() {
  if (!catalog) return 0;
  const seen = Number(state.trackerSeen) || 0;
  const rows = trackerRows();
  let n = 0;
  for (const id of contributedJobs(state, trackerCatalog(rows), rows)) {
    const at = Number(rows[id]?.doneAt || state.jobs[id]?.doneAt) || 0;
    if (at > seen) n += 1;
  }
  return n;
}

function mountProjects(engine) {
  if (pj.panel || typeof document === 'undefined' || !document.getElementById) return;
  const root = document.getElementById('game-root');
  if (!root) return;
  pj.panel = buildProjectsPanel(document, root);
  pj.panel.querySelector('#projects-close')?.addEventListener('click', () => closeProjects(engine));
  engine.panelShell?.add?.({ id: PROJECTS_PANEL_ID, close: () => closeProjects(engine) });
  // I469: the button in a "phase 2 is open now" notice (js/project-bells.js openedHtml).
  document.addEventListener?.('click', (ev) => {
    const ids = ev.target?.closest?.('[data-pj-open]')?.dataset.pjOpen;
    if (ids) openNamed(engine, ids.split(',').filter((id) => jobDef(catalog, id)));
  });
  // Classic has no panel shell: one 2012 window at a time, as opening Quests closes the rest there.
  if (typeof MutationObserver === 'function') {
    const watch = new MutationObserver(() => {
      if (!pj.open || engine.panelShell) return;
      if (SIDE_SHEET_IDS.some((id) => id !== PROJECTS_PANEL_ID && document.getElementById(id) && !document.getElementById(id).hidden)) closeProjects(engine);
    });
    for (const id of SIDE_SHEET_IDS) {
      const node = document.getElementById(id);
      if (node) watch.observe(node, { attributes: true, attributeFilter: ['hidden'] });
    }
  }
  const menu = document.getElementById('more-list');
  if (menu && !document.getElementById('projects-btn')) {
    pj.btn = document.createElement('button');
    pj.btn.id = 'projects-btn';
    pj.btn.type = 'button';
    pj.btn.className = 'chrome-btn';
    pj.btn.title = 'Your street projects (P)';
    pj.btn.textContent = PROJECTS_TEXT.title;
    pj.dot = document.createElement('span');
    pj.dot.className = 'pj-dot';
    pj.dot.dataset.projectsNew = '';
    pj.dot.hidden = true;
    pj.dot.setAttribute('aria-hidden', 'true');
    pj.btn.append(pj.dot);
    pj.btn.addEventListener('click', () => {
      document.getElementById('more-list')?.setAttribute('hidden', '');
      document.getElementById('more-btn')?.setAttribute('aria-expanded', 'false');
      toggleProjects(engine);
    });
    menu.append(pj.btn);
  }
}

/** Online: ask the server for your projects (at most every 2 s; the answer is project_mine). */
function askMine(force = false) {
  if (!mp?.client) return false;
  const now = Date.now();
  if (!force && now - pj.asked < 2000) return false;
  pj.asked = now;
  return mp.client.send('project_sync', { mine: true });
}

function openProjects(engine) {
  if (!catalog) {
    load().then(() => catalog && openProjects(engine));
    return;
  }
  mountProjects(engine);
  if (!pj.panel) return;
  if (!engine.panelShell) engine.closeContentPanels?.();
  pj.open = true;
  // The New marks hold while the panel is open; the dot goes now.
  pj.sessionSeen = Number(state.trackerSeen) || 0;
  state.trackerSeen = Date.now();
  engine.save?.();
  pj.sig = '';
  pj.panel.hidden = false;
  if (mpMode) {
    ensureMp(engine);
    askMine(true);
  }
  renderProjectsPanel(engine);
  syncProjectsBadge(engine);
}

function closeProjects(engine) {
  if (!pj.panel || pj.panel.hidden) {
    pj.open = false;
    return false;
  }
  pj.panel.hidden = true;
  pj.open = false;
  // Anything that finished while it was open was seen.
  state.trackerSeen = Date.now();
  engine?.save?.();
  syncProjectsBadge(engine);
  engine?.setData?.('projectsOpen', '');
  return true;
}

function toggleProjects(engine) {
  if (pj.open && pj.panel && !pj.panel.hidden) closeProjects(engine);
  else openProjects(engine);
}

/** The Teleport button: the Map's Teleport Here rule, else a Teleportation Script to the street; hidden with neither. */
function projectTeleport(engine, e) {
  if (!e.place || e.place === engine.streetTsid) return null;
  const target = streetMeta(e.place);
  // The Map's Teleport Here needs Teleportation IV (js/teleportation.js canMapTeleport); without it only a script can.
  const rank4 = (engine.learnedSkills || []).some((id) => /^teleportation_[45]$/.test(id));
  const map = rank4 ? engine.query?.('mapTeleport', 'check', target, engine) || null : null;
  if (map?.ok) return { show: true, ok: true, how: 'map', label: map.energyCost ? `${PROJECTS_TEXT.teleport} · ${map.energyCost} energy` : PROJECTS_TEXT.teleport, tip: map.tooltip || '' };
  const script = engine.query?.('teleportScriptTo', 'check', e.place, engine) || null;
  if (script) return { show: true, ok: script.ok, how: 'script', label: script.energyCost ? `Read Script · ${script.energyCost} energy` : 'Read Script', reason: script.error, tip: `Your Teleportation Script to ${target.label}` };
  // No Teleportation IV and no script: no button (the Map greys its row, the panel leaves it out).
  if (!map) return null;
  return { show: true, ok: false, how: 'map', label: PROJECTS_TEXT.teleport, reason: map.error || '' };
}

function projectAction(engine, act, e) {
  const where = streetMeta(e.place);
  pj.last = `${act}:${e.jobId}:${where.tsid}`;
  engine.setData?.('projectsLast', pj.last);
  if (act === 'map') {
    closeProjects(engine);
    if (where.hubId) engine.openMap?.(where.hubId, { find: where.tsid });
    else engine.openMap?.();
    return;
  }
  if (act === 'teleport') {
    const tp = projectTeleport(engine, e);
    if (!tp?.ok) {
      if (tp?.reason) engine.toast(tp.reason, 3200);
      return;
    }
    const went = tp.how === 'script'
      ? engine.query?.('teleportScriptTo', 'go', e.place, engine)
      : engine.query?.('mapTeleport', 'go', where, engine);
    if (went) closeProjects(engine);
    return;
  }
  if (act === 'route') {
    if (where.tsid === engine.streetTsid) {
      engine.toast(e.finished ? `You are on ${where.label}.` : `${upperFirst(giverNoun(e.place, e.jobId) || 'the project board')} is here on ${where.label}.`, 2600);
      return;
    }
    const res = engine.query?.('mapRoute', 'set', { to: where.tsid, source: 'player' }, engine);
    if (res && res.ok === false) {
      // Routes never go through a closed road (js/map-routes.js findRoute): say which street is in the way.
      const through = (Array.isArray(res.through) ? res.through : []).map((t) => streetJobsFeature.streetUnderConstruction(t, engine)).find(Boolean);
      engine.toast(through ? `No open road leads to ${where.label} yet: the way runs through ${through.label}, which is still under construction. ${through.help}` : res.error || 'No path to there.', 6000);
      return;
    }
    engine.pushActivity(`Destination set: ${where.label}.`);
    engine.toast(`Destination set: ${where.label}.`, 2600);
  }
}

function renderProjectsPanel(engine) {
  if (!pj.panel || pj.panel.hidden || !catalog) return;
  const list = trackerList(engine, pj.sessionSeen);
  const tps = new Map();
  const teleport = (e) => {
    if (!tps.has(e.jobId)) tps.set(e.jobId, projectTeleport(engine, e));
    return tps.get(e.jobId);
  };
  let meta = mpMode ? PROJECTS_TEXT.online : PROJECTS_TEXT.solo;
  if (mpMode && (!mp || mp.client?.state !== 'online')) meta = PROJECTS_TEXT.offline;
  else if (mpMode && !pj.answered && list.active.some((e) => !e.known)) meta = PROJECTS_TEXT.loading;
  // Redraw only when something shown changed: a redraw would take the focus off a button.
  const sig = JSON.stringify([
    meta,
    list.featured ? `f:${list.featured.jobId}` : '',
    ...[...(list.featured ? [list.featured] : []), ...list.active, ...list.done].map((e) => {
      const w = waitLine(e);
      return [e.jobId, e.status, e.phase, Math.round(e.progress * 1000), e.known, e.isNew, e.doneAt ? agoMinute(e.doneAt) : 0, w?.text || '', w?.note || '', bellSig(e), e.needs.map((n) => `${n.id}:${n.left}:${n.open}:${n.can}:${n.mark}`).join(','), e.shares.map((s) => Math.round(s.share * 100)).join(','), JSON.stringify(teleport(e)), e.place, e.keptForYou ? 1 : 0];
    }),
  ]);
  if (sig !== pj.sig) {
    pj.sig = sig;
    keepBellFocus(() => renderProjects(document, list, { meta, teleport, onAction: (act, e) => projectAction(engine, act, e), openNeeds: pj.openNeeds, bell: bellView, onBell: (on, e) => switchBell(engine, e, on) }));
  }
  renderProjectsAhead(engine, { teleport });
  engine.setData?.('projectsOpen', '1');
  engine.setData?.('projectsCount', `${list.active.length}/${list.done.length}`);
  engine.setData?.('projectsNewShown', String(list.fresh));
  engine.setData?.('projectsSource', mpMode ? (pj.answered ? 'server' : 'local') : 'solo');
}

/**
 * G801: the regions, from the street index (each map hub and its streets), made once.
 */
let regionHubs = null;
function hubsOfIndex() {
  if (regionHubs || !streetIndex?.streets) return regionHubs || [];
  const by = new Map();
  for (const [tsid, meta] of Object.entries(streetIndex.streets)) {
    const id = String(meta?.hubId || '');
    if (!id || !meta.hubName) continue;
    if (!by.has(id)) by.set(id, { id, name: meta.hubName, streets: [] });
    by.get(id).streets.push(tsid);
  }
  regionHubs = [...by.values()];
  return regionHubs;
}

/**
 * G801: a project's row for the Roads to a region cards. Solo the save's (a fresh one when nobody
 * has started it); online the shared rows this client holds: yours (project_mine), the featured
 * one's (project_featured), a street's you have been on (project_street, project_state); null for
 * one it has not seen (its card says so). Asks nothing of the server.
 */
function aheadRow(jobId) {
  if (!mpMode) return state.jobs[jobId] || normalizeStreetJobState({ jobs: { [jobId]: {} } }).jobs[jobId];
  const own = mineRows.get(jobId) || state.jobs[jobId] || null;
  if (featured?.jobId === jobId && featured.row) return mergePersonalRow(rowFromServer(featured.row, mp?.offset || 0), own);
  return own;
}

let aheadCache = { key: '', regions: null };
/**
 * G801: what the Roads to a region box shows (projects-sheet.js renderAhead's view). The pick is a
 * region ("h:<hub id>", from the box's list) or a street ("s:<tsid>", from the Map's Roads to build).
 */
function aheadView(engine) {
  if (!pj.aheadOpen) return { status: 'closed' };
  const to = pj.aheadTo;
  const r = questReach(engine);
  if (!r || !waysReady || !streetIndex) return { status: 'loading', hub: to, name: aheadName(to) };
  const chainTo = (targets) => fewestClosures(waysReady.graph, { free: waysReady.free, starts: r.starts, targets, boards: boardsOf() });
  if (aheadCache.key !== r.key) {
    aheadCache = { key: r.key, regions: aheadRegions(hubsOfIndex(), r.reach, chainTo).map((x) => ({ ...x, id: `h:${x.id}` })) };
  }
  const regions = aheadCache.regions;
  const streets = aheadStreets(to);
  if (!streets.length) return { status: regions.length ? 'pick' : 'none', regions };
  const base = { regions, hub: to, name: aheadName(to) };
  if (streets.some((t) => r.reach.has(t))) return { ...base, status: 'open' };
  const chain = chainTo(streets);
  if (!chain.length) return { ...base, status: 'noroad' };
  const entries = aheadEntries(state, catalog, chain, aheadRow, {
    now: Date.now(),
    opts: opts(),
    closed: closedStreets(state, catalog, opts()),
    labels: { item: (cls, n) => itemLabel(cls, n), skill: skillLabel, icon: itemIcon },
    ctx: projectsCtx(engine),
  });
  for (const e of entries) {
    const where = streetMeta(e.place);
    e.placeLabel = where.label;
    e.placeTip = `A guided path to ${giverNoun(e.place, e.jobId) || 'the project board'} on ${where.label}`;
  }
  return { ...base, status: 'list', entries };
}

/** G801: the streets a pick stands for: a region's, or the one street. */
function aheadStreets(to) {
  if (to.startsWith('h:')) return hubsOfIndex().find((h) => h.id === to.slice(2))?.streets || [];
  if (to.startsWith('s:') && streetIndex?.streets?.[streetMeta(to.slice(2)).tsid]) return [streetMeta(to.slice(2)).tsid];
  return [];
}

/** G801: a pick's name: the region, or the street and its region. */
function aheadName(to) {
  if (to.startsWith('h:')) return hubsOfIndex().find((h) => h.id === to.slice(2))?.name || '';
  if (!to.startsWith('s:')) return '';
  const m = streetMeta(to.slice(2));
  return m.hubName ? `${m.label} (${m.hubName})` : m.label;
}

/**
 * G801: the Projects panel opened on the roads to a street (the Map's Roads to build), or to a
 * region ("h:<hub id>": the Map card of a region no open road leads into, check 2026-11-25).
 */
function openAhead(engine, tsid) {
  pj.aheadOpen = true;
  const to = String(tsid || '');
  pj.aheadTo = to.startsWith('h:') ? to : to ? `s:${streetMeta(to).tsid}` : pj.aheadTo;
  pj.aheadSig = '';
  if (!pj.open) openProjects(engine);
  else renderProjectsPanel(engine);
  const box = pj.panel?.querySelector?.('#projects-ahead');
  box?.scrollIntoView?.({ block: 'start' });
  box?.querySelector?.('select')?.focus?.();
}

/** G801: draw the Roads to a region box when what it shows changed (a redraw would take the focus off its select). */
function renderProjectsAhead(engine, { teleport, force = false } = {}) {
  if (!pj.panel || pj.panel.hidden || !catalog || typeof document === 'undefined') return;
  const view = aheadView(engine);
  const tp = teleport || ((e) => projectTeleport(engine, e));
  const sig = JSON.stringify([view.status, view.hub || '', (view.regions || []).map((x) => `${x.id}:${x.count}`).join(','),
    ...(view.entries || []).map((e) => [e.jobId, e.status, e.phase, Math.round(e.progress * 1000), e.known, e.place, bellSig(e), JSON.stringify(tp(e)), e.needs.map((n) => `${n.id}:${n.left}:${n.can}`).join(',')])]);
  // The roads still loading (or, online, the world's first word): look again in a second while the box is open.
  if (view.status === 'loading' && !pj.aheadRetry) {
    pj.aheadRetry = setTimeout(() => {
      pj.aheadRetry = 0;
      if (pj.open && pj.aheadOpen) renderProjectsAhead(engine);
    }, 1000);
  }
  engine.setData?.('projectsAhead', view.status);
  engine.setData?.('projectsAheadSteps', (view.entries || []).map((e) => e.jobId).join(','));
  if (!force && sig === pj.aheadSig) return;
  pj.aheadSig = sig;
  keepBellFocus(() => renderAhead(document, view, {
    bell: bellView,
    onBell: (on, e) => switchBell(engine, e, on),
    teleport: tp,
    onAction: (act, e) => projectAction(engine, act, e),
    openNeeds: pj.openNeeds,
    onToggle: (open) => {
      if (open === pj.aheadOpen) return;
      pj.aheadOpen = open;
      renderProjectsAhead(engine);
    },
    onPick: (to) => {
      pj.aheadTo = to;
      renderProjectsAhead(engine);
    },
  }));
}

/**
 * Ticket 81: the open panel follows your pack and skills (its can-do marks), as the board follows
 * "you have N" (inventory.js packStamp). Checked once a second; the panel redraws only when what it
 * shows changed (renderProjectsPanel's signature). And once a minute, for a wait counting down (#1776).
 */
function tickProjectsPack(engine, now) {
  if (!pj.open || now - (pj.packAt || 0) < 1000) return;
  pj.packAt = now;
  // G801: and the street you stand on (the Roads to a region start there).
  const stamp = `${packStamp(engine.inv, { currants: engine.pc?.currants }, engine.toolState)}|${(engine.learnedSkills || []).length}|${engine.streetTsid || ''}|${Math.floor(Date.now() / 60000)}`;
  if (stamp === pj.pack) return;
  pj.pack = stamp;
  renderProjectsPanel(engine);
}

/** Minutes since a time, for the redraw check ("5 min ago" moves on). */
const agoMinute = (t) => Math.floor((Date.now() - t) / 60000);

/**
 * #542: whole minutes until the next phase opens, rounded up, or 0 when it is open: a phase
 * that opened while you were away is "ready now", never "opens in -86 minutes".
 */
export function phaseOpensInMins(readyAt, now = Date.now()) {
  const t = Number(readyAt) || 0;
  return t > now ? Math.ceil((t - now) / 60000) : 0;
}

function syncProjectsBadge(engine) {
  const n = pj.open ? 0 : freshCount();
  if (n === pj.badge) return;
  pj.badge = n;
  if (pj.dot) pj.dot.hidden = n === 0;
  if (pj.btn) pj.btn.setAttribute('aria-label', n ? `${PROJECTS_TEXT.title}, ${n} finished since you last looked` : PROJECTS_TEXT.title);
  engine?.setData?.('projectsNew', String(n));
}

/** After any change to the board's state: the badge, and the open panel when it shows something new. */
function projectsChanged(engine) {
  if (!engine || !catalog) return;
  syncProjectsBadge(engine);
  if (pj.open) renderProjectsPanel(engine);
}

/* I469: "Tell me when it opens" (js/project-bells.js; the server's project_bells.go online, the save solo). */

/** on: online, the server's word (null: a server without them, so no switch); named: what a message this session named. */
const bells = { on: null, max: BELLS_MAX, named: new Set(), at: 0, away: true, held: [] };

const bellsHere = () => (mpMode ? [...(bells.on || [])] : Object.keys(state.bells || {}));

/** The bells as project_world or project_bells carries them; a project_world without them is an older server's. */
function takeBells(engine, msg) {
  bells.on = Array.isArray(msg?.bells) ? new Set(msg.bells.map(localOf)) : null;
  bells.max = n0(msg?.bellMax) || BELLS_MAX;
  engine.setData?.('projectBells', bellsHere().join(','));
}

/** The card's switch: null when nothing opens later (or the server keeps none), unless it is on. */
function bellView(e) {
  if (e.finished || (mpMode && !bells.on)) return null;
  const on = mpMode ? bells.on.has(e.jobId) : Boolean(state.bells?.[e.jobId]);
  return on || e.later ? { on, note: mpMode ? BELL_TEXT.online : BELL_TEXT.solo } : null;
}
const bellSig = (e) => `${bellView(e)?.on ?? ''}:${e.next.map((n) => `${n.id}:${n.can}:${n.mark}`).join(',')}`;

/** A redraw puts the keyboard back on the switch it was on. */
function keepBellFocus(draw) {
  const id = document.activeElement?.dataset?.pjBell || '';
  draw();
  if (id) pj.panel?.querySelector?.(`[data-pj-bell="${id}"]`)?.focus?.({ preventScroll: true });
}

function switchBell(engine, e, on) {
  if (mpMode) {
    if (!bells.on || !mp?.client?.send('project_bell', { job: wireOf(e.jobId), on })) engine.toast(BELL_TEXT.offline, 3200);
    // Shown at once; the server's project_bells has the last word.
    else if (on) bells.on.add(e.jobId);
    else bells.on.delete(e.jobId);
  } else {
    const res = setBell(state, catalog, e.jobId, on, Date.now(), opts());
    if (!res.ok) engine.toast(bellRefusal(res.why), 3200);
    else engine.save?.();
  }
  engine.setData?.('projectBells', bellsHere().join(','));
  pj.sig = '';
  pj.aheadSig = '';
  renderProjectsPanel(engine);
}

/** A project in a sentence: its title has its street's name; a group hall's has not. */
function bellName(jobId) {
  const job = jobDef(catalog, jobId);
  if (job?.kind !== 'hall') return job?.title || job?.label || 'A project';
  return `The group hall on ${streetMeta(offersOf(jobId)[0] || job.connecting?.[0]).label}`;
}

/** What opened, as the game's own notice with a button to the project, and its line in the Activity log. */
function tellOpened(engine, rows, { away = false } = {}) {
  const list = rows.filter((r) => jobDef(catalog, r.job) && !state.jobs[r.job]?.doneAt);
  const line = openedLine(list, { away, name: bellName });
  if (!line) return;
  const ids = list.map((r) => r.job);
  for (const id of ids) bells.named.add(id);
  // The featured project's own "open now" line (#1195) would say the same thing twice.
  if (ids.includes(featuredWaitTold?.jobId)) featuredWaitTold = null;
  if (engine.notify?.notice) {
    engine.notify.log(line, { kind: 'info' });
    bells.held.push([line, ids]);
    showOpened(engine);
  } else engine.toast(line, 6000);
  engine.setData?.('projectOpened', ids.join(','));
  projectsChanged(engine);
}

/** The notice waits for a loading card, an award or the new day's screen: signing in is when those are up. */
function showOpened(engine) {
  if (!bells.held.length || engine.streetCardUp?.() || engine.screenFxScreenUp?.()) return;
  for (const [line, ids] of bells.held.splice(0)) engine.notify.notice(line, { ms: 9000, html: openedHtml(line, ids), log: false });
}

/** The notice's button: the Projects panel on that project (its needs open), or on the first of several. */
function openNamed(engine, ids) {
  if (ids.length === 1) pj.openNeeds.add(ids[0]);
  pj.sig = '';
  if (!pj.open) openProjects(engine);
  else renderProjectsPanel(engine);
  const card = () => ids.map((id) => pj.panel?.querySelector?.(`[data-project="${id}"]`)).find(Boolean);
  // Done is the chip that was picked last: an open project is not in it.
  if (!card()) pj.panel?.querySelector?.('[data-pj-filter="open"]')?.click?.();
  card()?.scrollIntoView?.({ block: 'start' });
  card()?.querySelector?.('[data-pj-bell], [data-pj-act]')?.focus?.({ preventScroll: true });
}

/** Solo: the save's own bells, looked at once a second; the first look after a load is what opened while you were away. */
function tickBells(engine, now) {
  if (mpMode || now - bells.at < 1000) return;
  bells.at = now;
  const away = bells.away;
  bells.away = false;
  if (!state.bells) return;
  const { changed, opened } = ringBells(state, catalog, Date.now(), opts());
  if (!changed) return;
  engine.save?.();
  engine.setData?.('projectBells', bellsHere().join(','));
  if (opened.length) tellOpened(engine, opened, { away });
}

/* ------------------------------------------------------------------ */
/* Feature                                                              */
/* ------------------------------------------------------------------ */

export const streetJobsFeature = {
  id: STREET_JOBS_FEATURE_ID,

  /** The work bubble sits over the player: no Enter hint over it while the work runs (game.js quietEnterHint). */
  quietEnterHint() {
    return work ? true : null;
  },

  /** I1657: the step of a thing's project that asks for a dragged stack ({ left, why }), or null (js/world-drop.js give_project). */
  projectTakes(target, cls, engine) {
    return projectAt(engine, target, cls)?.ask || null;
  },
  /** I1657: let go on it: its window, the count filled in. */
  projectFill(target, cls, engine) {
    const at = projectAt(engine, target, cls);
    return at ? openFilled(engine, at.jobId, cls) : null;
  },

  init(engine) {
    engineRef = engine;
    registerDropTarget(windowTarget(engine));
    mpMode = engine?.mode === 'multiplayer';
    if (state.trackerSeen == null) state.trackerSeen = Date.now();
    mountProjects(engine);
    load().then(() => projectsChanged(engine));
    // G656: the Feat panel draws its own box when it opens; the featured row goes back under it.
    const feat = mpMode && typeof document !== 'undefined' ? document.getElementById?.('feat-panel') : null;
    if (feat && typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (!feat.hidden) drawFeatured(engine);
      }).observe(feat, { attributes: true, attributeFilter: ['hidden'] });
    }
  },

  save() {
    // Multiplayer: the shared rows are the server's; the save keeps the player's own bits and the applied ids.
    if (mpMode) return catalog ? sharedSlice(state, catalog, mpLists) : { ...state, ...mpLists };
    // The hall demo's rows (js/hall-demo.js) are this page's only, never the save's.
    if (hallDemo() && catalog) {
      const jobs = {};
      for (const [id, row] of Object.entries(state.jobs || {})) if (!['hall', 'hallup'].includes(catalog.jobs?.[id]?.kind)) jobs[id] = row;
      return { ...state, jobs };
    }
    return state;
  },

  restore(slice, engine) {
    state = normalizeStreetJobState(slice || {});
    // Ticket 81: a save from before the Projects panel counts what finished before as seen.
    if (state.trackerSeen == null) state.trackerSeen = Date.now();
    mineRows.clear();
    // A save loaded: its pieces are looked at afresh (tickTrophyPieces).
    piecesOwned = null;
    pj.answered = false;
    pj.badge = -1;
    bells.on = null;
    bells.named.clear();
    bells.away = true;
    bells.held = [];
    if (engine) mpMode = engine.mode === 'multiplayer';
    // #520: a save loaded holds no shared rows; the next project_world tells them.
    worldKnown = false;
    mpLists = mpMode ? listsFrom(slice) : { applied: [], rewarded: [] };
    // Report #425: the solo distance terms follow the mode a save loads in.
    if (catalog) applySoloScale(catalog, null, !mpMode);
    mpMigrated = false;
    if (mp && catalog) {
      mpMigrated = true;
      migrateToShared(state, catalog);
      mp.sync();
    }
  },

  /** G1206 (features/start-today-feature.js): the featured project as this browser last saw it, online only. */
  startCardProject() {
    return mpMode ? readFeaturedMemo(featuredStore()) : null;
  },

  /** G1206: the start card's "See the project": open it now, or when the server first names it. */
  openFeaturedProject(engine) {
    if (featured) openFeatured(engine);
    else featuredOpenAsked = true;
    return true;
  },

  /**
   * Lane apttower: the upgrade built on street `tsid` as far as this page knows (its option id, '' for none,
   * null while unknown: online before the first project_world), for features that draw it.
   */
  streetUpgradeOn(tsid) {
    return upgradeKnown(String(tsid || ''));
  },

  ecologyOverride(street) {
    if (!street?.tsid) return null;
    // B1: what the street is built with is kept, so a later word (project_world, the catalog) can build it again.
    if (typeof street === 'object') builtWith.set(street, upgradeKnown(street.tsid));
    // Online before project_world the upgrade is unknown (the save holds no shared rows): the archived row.
    if (!catalog || waitingWorld()) return null;
    const option = appliedUpgrade(state, catalog, street.tsid);
    if (!option) return null;
    return upgradeEcologyEntry(ecologyForStreet(street.tsid), option);
  },

  /**
   * #1837 (G960 recurrence): every street whose completed upgrade overrides its archived ecology
   * (shrine Giant, added mining rocks, or extra animals), so Resource Finder stays in sync with
   * the Hub Map and streetShrineGiant instead of reading static finder.json.
   */
  finderEcologyOverrides() {
    if (!catalog || waitingWorld()) return null;
    const out = [];
    const jobs = catalog.jobs || {};
    for (const jobId in jobs) {
      if (!Object.hasOwn(jobs, jobId)) continue;
      const job = jobs[jobId];
      if (job.kind !== 'upgrade' || !job.street) continue;
      const option = appliedUpgrade(state, catalog, job.street);
      if (!option) continue;
      const base = ecologyForStreet(job.street);
      const entry = upgradeEcologyEntry(base, option);
      out.push({
        tsid: job.street,
        giantId: entry.giantId || '',
        baseGiantId: base?.giantId || '',
        counts: entry.counts || {},
        baseCounts: base?.counts || {},
      });
    }
    return out.length ? out : null;
  },

  placementGroups(population, street) {
    if (!catalog || !street?.tsid) return [];
    const out = [];
    const tsid = street.tsid;
    // Lane libfind: a hall street's board has its own spot by the Bookcase (hallBoardPoint), so it is
    // not planned there: once the hall's rows came after the plan, the board stood by your arrival.
    if (!engineRef?.param('jobdemo') && !hallStreetJob(tsid) && boardNeeded(tsid, Boolean(population?.vendor))) {
      // Lane aptboard (Austin 2026-12-12): a tower's board stands at its own spot, beside the front door on the
      // street and beside the notice board in the lobby (js/apartment-tower-restore.js towerBoardSpot). Seated
      // `late`, at its own turn: nothing planned before it moves (the shared plan), the groups after keep clear.
      const spot = street.bounds ? towerBoardSpot(tsid) : null;
      const fixed = spot ? { fixed: [worldToScreen(street, spot.x, spot.y)], late: true } : {};
      out.push({ key: 'street-job-board', count: 1, clearance: 110, ...fixed });
    }
    // Gap 1: the hall's lot wants a floor run as wide as its rope (the archive kept no x/y).
    // G1301: a hall a group owns keeps its lot. #1122 (R2): asked for on every hall street online,
    // finished or not, owner known or not: the owner comes in project_street after the street is
    // built (projects.go), and a lot placed without its plan stood beside the player instead, so a
    // finished hall stood elsewhere on the first visit than on the next. The lot marker stood at one
    // x/y per street (items/group_hall_lot_marker.js, quests/quest.js 1838-1859).
    if (mpMode && lotJobIds(catalog, tsid).length) out.push({ ...LOT_PLACEMENT });
    const option = waitingWorld() ? null : appliedUpgrade(state, catalog, tsid);
    if (option && upgradeFeatures(option).flora.length) out.push({ key: 'street-job-flora', count: FLORA_COUNT, clearance: 60 });
    return out;
  },

  onStreetEnter(street, engine) {
    generation += 1;
    const mine = generation;
    arrivalOwed = 0;
    // #860: the phases a save already holds show on the job_contributions badges (every street
    // entry: cheap, and a save loaded mid-session is shown too).
    showPhaseCount(engine);
    // B1: the upgrade this street was built with (null: unknown when enterStreet asked, before the
    // catalog or the world). A street another feature's ecology built is left to that feature.
    standing = street && builtWith.has(street) ? { tsid: street.tsid, upgrade: builtWith.get(street) } : null;
    load().then(() => {
      if (mine !== generation || !catalog) return;
      // B1 (solo too): the catalog came after the street was built; an upgrade it holds builds it again.
      rebuildIfUpgraded(engine);
      if (initializeStreetJobs(state, engine.visitedStreets ? engine.visitedStreets() : [])) engine.save();
      if (mpMode) ensureMp(engine);
      if (engine.param('jobdemo') && !demo && !mpMode) demo = resolveDemo(engine);
      qaProjectsDemo(engine);
      // #520: online, the street's projects wait for the server's first word (project_world runs arrive).
      if (waitingWorld()) arrivalOwed = mine;
      else arrive(engine, mine);
      grantFinishedTrophies(engine);
      if (demo && engine.param('jobautoplay')) autoplay.timer = Date.now() + 1500;
      // QA (&jobopen=1): the demo's board window open as you find it, nothing seeded (G802's skill marks).
      else if (demo && engine.param('jobopen')) openPanel(engine, demo.jobId);
      publish(engine);
    });
  },

  onStreetClear(engine) {
    clearLotParty();
    openingAskedAt = 0;
    generation += 1;
    if (work) stopWork(engine, LEFT_TEXT, null, { quiet: true });
    if (panel) panel.hidden = true;
    if (board?.sprite && !board.sprite.destroyed) board.sprite.destroy({ children: true });
    board = null;
    boardIndicator = null;
    // Gap 3: the spirit is the street's (game.js clears it); only its bubble is ours.
    giver?.indicator.destroy();
    giver = null;
    clearLot(engine);
    // Gap 2: the bubbles go with the street; who works stays until the roster says otherwise (tickCrew redraws).
    for (const c of mp?.crew?.values() || []) {
      if (c.sprite && !c.sprite.destroyed) c.sprite.destroy({ children: true });
      c.sprite = null;
    }
    clearBarricades();
    clearFlora();
  },

  /** game.js refreshPackPanels: the pack, currants or energy changed, so the open panel's "you have", Add and Work follow it. */
  packChanged(engine) {
    if (panel && !panel.hidden) renderPanel(engine);
  },

  onTick(dtMs, now, engine) {
    if (!catalog) return;
    if (mpMode) ensureMp(engine)?.tick(now);
    // A road opened (a project built, here or in the shared world): held quests come back now.
    if (now - lastRoadsCheck > 1000) {
      lastRoadsCheck = now;
      const key = roadsKey(engine);
      if (lastRoadsKey && key !== lastRoadsKey && questReach(engine)) engine.updateHud?.();
      lastRoadsKey = key;
    }
    qaOpenRoad(engine, now);
    tickTrophyPieces(engine, now);
    const px = engine.player?.x;
    for (const b of barricades) {
      if (b.barricadeTag && !b.destroyed) b.barricadeTag.visible = Number.isFinite(px) && Math.abs(px - b.x) < 160;
    }
    tickWork(engine, now);
    tickProjectsPack(engine, now);
    syncWorkCard(STREET_JOBS_FEATURE_ID, workCardData(engine));
    tickBells(engine, now);
    showOpened(engine);
    if (panel && !panel.hidden && panelDelayUntil) {
      const rowReady = state.jobs[panelJobId]?.readyAt;
      const until = rowReady != null ? Math.min(panelDelayUntil, Number(rowReady) || 0) : panelDelayUntil;
      const left = phaseOpensInMins(until, Date.now());
      if (left !== panelDelayMin) renderPanel(engine);
    }
    tickReload(engine);
    autoplayStep(engine, now);
    // Gap 4: the bubbles each frame (the countdown and the flip); the QA data every 5 s.
    tickIndicators(engine, Date.now());
    tickLot(engine, Date.now());
    tickLotParty();
    const giving = board || giver;
    if (giving && now - (giving.platedAt || 0) > 5000) {
      giving.platedAt = now;
      publish(engine);
    }
  },

  /**
   * Loading card (location.js getLoadingInfo): the street's finished upgrade
   * time (ts_done, ms) and whether one of its projects is under way.
   */
  streetProjectInfo(tsid, engine) {
    if (!catalog || !tsid) return null;
    const ids = catalog.byStreet?.[String(tsid).replace(/^L/, 'G')] || [];
    let upgradedAt = 0;
    let upgradeId = '';
    for (const jobId of ids) {
      const job = catalog.jobs?.[jobId];
      const doneAt = Number(state.jobs[jobId]?.doneAt) || 0;
      if (job?.kind === 'upgrade' && doneAt > upgradedAt) { upgradedAt = doneAt; upgradeId = jobId; }
    }
    // #962: the board's own status (one source of truth), not any started, unfinished row.
    return { upgradedAt, leaders: upgradeLeaders(engine, upgradeId), activeProject: streetActiveProject(state, catalog, tsid, Date.now(), opts()) };
  },

  /**
   * A street still being built cannot be reached (ticket 37 follow-up): its signpost arms and doors
   * (locations/inc_jobs.js jobs_modify_connections 578-603) and teleports there
   * (players/inc_teleportation.js 219-223) are refused, each saying which project board builds it
   * (js/street-jobs.js closedRoadText). Other ways in (quests, instances) are not roads and pass.
   * #549 (Austin 2026-11-19): following someone onto a street still being built is refused too,
   * with the signpost's line; it used to pass and then noteArrival kept the street open for the
   * follower (#294). A street you have already stood on stays open (roadClosure reads opts()).
   * Lane cmds (Austin 2026-12-09): the Camera's Go there! ('snap', snaps-feature) and a summons
   * ('summoned', summon-mp-feature and teleportation-feature arriveSummoned) are teleports there too,
   * refused with the teleport line; only the road is asked for them (hell-feature's Pooped and Naraka
   * rules stay with 'teleport', as Glitch's doSnapTravel checked none).
   */
  travelGate(tsid, engine, meta = {}) {
    const via = meta?.via;
    if (!catalog || !['signpost', 'door', 'teleport', 'follow', 'snap', 'summoned'].includes(via)) return null;
    if (waitingWorld()) return null;
    const closed = roadClosure(state, catalog, tsid, via === 'signpost' ? signpostTsids(engine.street) : [tsid], opts());
    if (!closed) return null;
    const says = via === 'follow' ? 'signpost' : via === 'snap' || via === 'summoned' ? 'teleport' : via;
    return { ok: false, msg: closedRoadText(state, catalog, closed, { here: engine.streetTsid, via: says, label: streetLabel, giver: giverNoun, next: firstBuildsNow(engine), opts: opts() }) };
  },

  /**
   * The Map's street menu (game.js openMapStreetMenu): a street still being built is no destination
   * and no teleport target (location.js 2915-2935 not_a_destination; InteractionMenuController.as
   * 151-153, 206-208). Returns the note the greyed entries show, or null when its road is open.
   */
  /**
   * Austin 2026-11-03 (js/quest-reach.js): a quest whose requirement needs a street no open road
   * reaches yet: { place, note, building, board } (quest-offers.js holds its offer, game.js shows
   * an accepted one On hold), or null. Derived from the roads every time; nothing is stored.
   */
  questHold(classTsid, engine) {
    return questHoldFor(classTsid, engine);
  },

  /**
   * #145: every street the roads as they stand let this player reach (a Set of G tsids, the
   * reach questHold uses), or null while the ways are still loading. Notice the Unnoticeable
   * picks its cold spots from these.
   */
  streetsReachable(engine) {
    return questReach(engine)?.reach || null;
  },

  /** #480: the streets `from` reaches on foot as the roads stand (walkReach), or null while they load. */
  streetsWalkable(from, engine) {
    return walkReach(from, engine);
  },

  /**
   * B3 / #2207: are the roads' closures known (the catalog in and, online, the world's first project_world)?
   * False while either is still coming; until then, closedRoads and streetUnderConstruction treat roads
   * as open rather than falsely closing every world-built street.
   * The graph may still be loading after (streetsWalkable answers null then).
   */
  roadsKnown() {
    return Boolean(catalog) && !waitingWorld();
  },

  /** G1075: are the roads loaded (openForEveryone can answer)? False starts loading them. */
  openRoadsLoaded() {
    if (catalog && streetIndex?.default && waysReady) return true;
    loadWays();
    return false;
  },

  /** Report 212, R11: the open world for everyone (a Set of G tsids), or null while the roads load. */
  openForEveryone() {
    return openForEveryone();
  },

  streetUnderConstruction(tsid, engine) {
    if (!catalog || !tsid || waitingWorld()) return null;
    const closed = roadClosure(state, catalog, tsid, [tsid], opts());
    if (!closed) return null;
    const next = firstBuildsNow(engine);
    const text = (via) => closedRoadText(state, catalog, closed, { here: engine?.streetTsid, via, label: streetLabel, giver: giverNoun, next, opts: opts() });
    return { tsid: closed.job.street, label: closed.job.label || streetLabel(closed.job.street), note: text('map'), road: text('signpost'), help: text('route') };
  },

  /**
   * I273: is this street still being built for the whole world (Glitch's jobs_is_street_locked,
   * locations/inc_jobs.js 723-735: a street project not done)? Your own kept roads do not count. A
   * Door Drink's door poured on one stays outside the portal chain (door-drink-feature completePour).
   * True or null (no opinion, R58).
   */
  streetLocked(tsid) {
    if (!catalog || !tsid || waitingWorld()) return null;
    return closedStreets(state, catalog, { ...opts(), mine: false }).includes(String(tsid).replace(/^L/, 'G')) || null;
  },

  /**
   * Gap 3: the spirit's talk to while it has a project (street_spirit.js talk_to 279-315: its
   * tooltip, and offerJobs first). Its place in the menu stays after Browse goods (and reminisce),
   * as the source's sort_on 53 follows buy/sell 52 and reminisce 51.
   */
  decorateVerbs(target, verbs, engine) {
    if (!giver || target !== giver.target || !giverHasJobs(engine) || !Array.isArray(verbs)) return null;
    const at = verbs.findIndex((v) => v?.id === SPIRIT_PROJECT_VERB.id);
    if (at < 0) return null;
    const out = verbs.slice();
    out[at] = { ...out[at], tooltip: SPIRIT_PROJECT_VERB.tooltip, enabled: true };
    return out;
  },

  /** street-spirits-feature runVerbOverride: talk to on a spirit with a project opens it (offerJobs). */
  spiritOfferJobs(target, engine) {
    if (!giver || target !== giver.target || !giverHasJobs(engine)) return null;
    openGiver(engine, 'spirit');
    return true;
  },

  /** street-spirits-feature tickOffer: a spirit with a project offers no conversation (street_spirit.js 547). */
  spiritHasJobs(target, engine) {
    if (!giver || target !== giver.target) return null;
    return giverHasJobs(engine) || null;
  },

  verbsFor(target, engine) {
    // Gap 1: the lot's talk_to (group_hall_lot_marker.js 39-61).
    if (target.classId === LOT_CLASS) {
      if (!catalog) return [];
      if (!lot?.owner) return [lotVerb(lotHead(engine))];
      // hallrules: a hall with no members: nobody goes in.
      if (lot.orphan) return [{ ...ownedVerb({ group: lot.owner }), enabled: false, tooltip: `${OWNED_TEXT.orphan}. ${OWNED_TEXT.orphanFrees(orphanDays(lot.frees))}` }];
      // G1312: a hall with its street built is entered from its lot.
      if (!hallStreetOf(lot.jobId)) return [ownedVerb({ group: lot.owner })];
      // #1336 (I493): Enter Hall first, Enter Backyard right below it, and Enter Library when built (members only).
      const verb = enterVerb(lot.owner);
      const backyard = hallFeatures() ? enterBackyardVerb(lot.owner) : null;
      const minutes = Number(engine.query?.('hallOpenMinutes', lot.jobId)) || 0;
      const gid = Number(state.jobs?.[lot.jobId]?.hall?.group?.id) || 0;
      const mine = engine.query?.('myGroupIds', engine);
      const outsider = Boolean(gid && Array.isArray(mine) && !mine.some((g) => Number(g) === gid));
      const library = hallFeatures() && (!outsider || minutes > 0) && hallLibraryState(lot.jobId) === 'built' ? enterLibraryVerb(lot.owner) : null;
      const rawExtra = hallFeatures() ? engine.query?.('hallSignpostAnnexes', lot.jobId, engine) : null;
      const extraVerbs = (Array.isArray(rawExtra) ? rawExtra : [])
        .filter((a) => a && a.built !== false && a.id && a.label && (!outsider || (minutes > 0 && a.membersOnly === false)))
        .map((a) => ({
          id: String(a.verbId || `enter_${a.id}`),
          label: String(a.verbLabel || `Enter ${a.label}`),
          enabled: true,
          tooltip: String(a.tooltip || `Go straight to the ${a.label} of ${lot.owner}'s Group Hall`),
          durationMs: 0,
        }));
      // An open house running: the door says so (anyone may go in for its last minutes).
      if (minutes > 0) {
        const openNote = HALL_STREET_TEXT.openHouse(minutes);
        return [
          { ...verb, tooltip: `${verb.tooltip}. ${openNote}` },
          ...(backyard ? [{ ...backyard, tooltip: `${backyard.tooltip}. ${openNote}` }] : []),
          ...(library ? [{ ...library, tooltip: `${library.tooltip}. ${openNote}` }] : []),
          ...extraVerbs,
        ];
      }
      // hallux #9: someone outside the group sees the door shut, and why, instead of a refusal after.
      if (outsider) return [{ ...verb, enabled: false, tooltip: HALL_STREET_TEXT.membersOnly }];
      return [verb, ...(backyard ? [backyard] : []), ...(library ? [library] : []), ...extraVerbs];
    }
    if (target.classId !== BOARD_CLASS || !catalog) return [];
    const head = boardHeadline(engine);
    return [{ id: 'view', label: 'view project', enabled: Boolean(head), tooltip: head ? jobDef(catalog, head.jobId).title : '', durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target.classId === LOT_CLASS) {
      openLot(engine, verbId);
      return true;
    }
    if (target.classId !== BOARD_CLASS) return false;
    const head = boardHeadline(engine);
    if (head) openPanel(engine, head.jobId);
    return true;
  },

  /** G1312: a group hall's row from the server ({ owned, group: { id, name } }), or null (features/group-hall-street-feature.js). */
  groupHallOwner(jobId) {
    const hall = state.jobs?.[String(jobId || '')]?.hall;
    // #1129: a member reads their own private group's name (hallGroupFor); everyone else the server's word.
    const group = hall?.owned && hall.group ? hallGroupFor(hall.group) : null;
    return group ? { owned: true, group: { id: group.id, name: group.name } } : null;
  },

  /** How far the group has built hall `jobId` up (js/group-hall-upgrades.js hallLevel): 0, 1 or 2. */
  groupHallLevel(jobId) {
    return hallLevel(String(jobId || ''), (id) => Boolean(state.jobs?.[id]?.doneAt));
  },

  /**
   * Lane library408 (I408): hall `jobId`'s Library, from its project row: 'built' (finished), 'build' (started:
   * the timber build stage stands), or null (not started, js/group-hall-upgrades.js HALL_LIBRARY).
   */
  groupHallLibrary(jobId) {
    return hallLibraryState(jobId);
  },

  /** Lane libfind: hall `jobId`'s project for its bar ({ id, title, begun }), or null (hallNextProject). */
  groupHallProject(jobId) {
    return hallNextProject(jobId);
  },

  /** Lane libfind: the hall bar's Hall project button opens project `id`'s window (start it, or see how it stands). */
  openHallProject(id, engine) {
    if (!catalog || jobDef(catalog, String(id || ''))?.kind !== 'hallup') return false;
    openPanel(engine, String(id));
    return true;
  },

  /** G1312: where the lot of hall `jobId` stands on this street ({ x, y } world px, in front of its sign), or null. */
  groupHallLotSpot(jobId) {
    if (!lot || String(lot.jobId) !== String(jobId || '')) return null;
    // A finished hall: in front of its building's door, its shop's boxes past the building (lotShopXs).
    if (lot.building) return { x: Math.round(lot.x + lot.building.door * lot.building.scale), y: Math.round(lot.plot.y), side: lot.side, boxes: lot.fit?.split && lot.fit.boxes?.length ? lot.fit.boxes : lotShopXs(lot.x, lot.side, lot.layout), boxY: lot.fit?.split && Number.isFinite(lot.fit.boxY) ? Math.round(lot.fit.boxY) : undefined };
    return { x: Math.round(lot.sign.x - lot.side * 60), y: Math.round(lot.sign.y), side: lot.side };
  },

  /** Streets whose road is still closed (signposts into them are blocked): map routes go round them (G177). */
  closedRoads() {
    return catalog ? closedStreets(state, catalog, opts()) : null;
  },

  mapCards(engine) {
    if (!catalog || waitingWorld()) return [];
    const rows = streetJobs(state, catalog, engine.streetTsid, Date.now(), opts()).filter((r) => r.status !== 'built');
    if (!rows.length) return [];
    if (!document.getElementById('sj-css')) ensurePanel();
    const card = el('section', { class: 'sj-map-card' });
    const head = el('header');
    const icon = el('img', { src: BOARD_ART, alt: '' });
    const text = el('div');
    text.append(el('strong', {}, 'Street projects here'), el('span', {}, rows.map((r) => `${jobDef(catalog, r.jobId).title} (${r.status})`).join(' · ')));
    head.append(icon, text);
    card.append(head);
    // Ticket 81: every project of yours, from here.
    const mine = el('button', { type: 'button', class: 'sj-map-mine', dataset: { sjMine: '' } }, 'Your projects (P)');
    mine.addEventListener('click', () => {
      engine.closeMap?.();
      openProjects(engine);
    });
    card.append(mine);
    return [card];
  },

  /**
   * Ticket 81: the Projects panel ('open' | 'close' | 'toggle' | 'isOpen'; G801 'ahead' with a street), for game.js's P key,
   * Escape and the panel closers.
   */
  projectsPanel(action, engine, to) {
    if (action === 'open') return openProjects(engine), true;
    // G801: the Map's Roads to build: the panel open on the roads to that street.
    if (action === 'ahead') return openAhead(engine, to), true;
    if (action === 'toggle') return toggleProjects(engine), true;
    if (action === 'close') return closeProjects(engine);
    if (action === 'isOpen') return Boolean(pj.open && pj.panel && !pj.panel.hidden);
    return null;
  },

  /** #1336 (I493): hit-tests sign-local coords against the built lot signpost's arms and runs its enabled verb. */
  activateLotSignpostAt(localX, localY, engine) {
    if (!lot?.signpost || !lot.signTarget) return null;
    const arm = lotSignpostHitArm(lot.signpost, localX, localY);
    if (!arm) return null;
    const verbs = streetJobsFeature.verbsFor(lot.signTarget, engine);
    const match = verbs.find((v) => v.id === arm.verbId && v.enabled);
    if (!match) return { arm, ran: false, verbId: arm.verbId };
    openLot(engine, match.id);
    return { arm, ran: true, verbId: match.id };
  },

  /** QA / tests. */
  _state() {
    return { state, catalog, board: Boolean(board), giver: Boolean(giver), lot: lot ? { jobId: lot.jobId, x: Math.round(lot.x), side: lot.side, signX: Math.round(lot.sign.x), ...(lot.owner ? { owner: lot.owner, label: lot.target?.label || '', plate: Boolean(lot.plate), building: lot.building?.name || '', signText: lot.signText || '' } : {}) } : null, lotSignpost: lot?.signpost || null, bubble: { spirit: giver?.bubble || '', board: board?.bubble || '', lot: lot?.bubble || '', at: giver?.indicator.root.getGlobalPosition?.() || null }, work, demo, barricades: barricades.length };
  },
};

export { isJobBuilt };

/**
 * Projects owned by other features (a depleted cultivation's restoration).
 * The job joins the loaded catalog under its own id (never on a street's
 * board) and keeps its row in this feature's saved state, so it counts for
 * the contribution badges like any project.
 */
export const projectApi = {
  ready: () => load(),
  catalog: () => catalog,
  /**
   * job: { kind: 'restore', title, label, desc, phases: [{ classTsid, order, delaySeconds, label }],
   *        divisor, rewardMultiplier, classes? }  classes (G795): phase classes to add to the catalog when missing
   * hooks: { onDone(engine, { jobId, out, job }) -> extra text, kicker, kindLabel, place, note, target() -> target }
   */
  register(jobId, job, hooks = {}) {
    if (!catalog) return false;
    // G795: a job may bring phase classes the catalog lacks (a Tower floor's, js/home-tower.js towerFloorClass).
    const { classes: own, ...rest } = job || {};
    for (const [cls, def] of Object.entries(own && typeof own === 'object' ? own : {})) {
      // G1375: a seasonal project's classes are its own, sized each season (re-registered at the server's scale).
      if (catalog.classes && (!catalog.classes[cls] || rest.kind === 'season') && def?.requirements) catalog.classes[cls] = def;
    }
    if (!rest.phases?.every((p) => catalog.classes?.[p.classTsid])) return false;
    catalog.jobs[jobId] = { street: '', label: rest.label || rest.title, hub: '', connecting: [], ...rest };
    external.set(jobId, hooks);
    if (typeof job.wire === 'string' && job.wire) {
      wireIds.set(jobId, job.wire);
      localIds.set(job.wire, jobId);
    }
    return true;
  },
  /** Forget a project (its saved row too when `dropRow`). */
  unregister(jobId, { dropRow = false } = {}) {
    // HOMES3: the owner giving up a shared restoration before it finished (a proto removed) tells the server.
    if (dropRow && shared(jobId) && !state.jobs[jobId]?.doneAt && !finishedHere.has(jobId)) mp?.client.send('project_home_drop', { job: wireOf(jobId) });
    finishedHere.delete(jobId);
    if (catalog?.jobs?.[jobId] && external.has(jobId)) delete catalog.jobs[jobId];
    localIds.delete(wireIds.get(jobId));
    wireIds.delete(jobId);
    if (work?.jobId === jobId && engineRef) stopWork(engineRef, '');
    external.delete(jobId);
    if (dropRow) delete state.jobs[jobId];
    if (panelJobId === jobId && panel) panel.hidden = true;
  },
  registered: (jobId) => external.has(jobId),
  /** HOMES3: the local id of a restoration the realtime server names (home_restored), or null. */
  localFor: (wire) => (localIds.has(String(wire || '')) ? localIds.get(String(wire)) : external.has(String(wire || '')) ? String(wire) : null),
  /**
   * HOMES3: the realtime server says a shared restoration finished
   * (home_restored): the owner's hook puts the item back, once. True when a
   * registered project took it.
   */
  restored(engine, wire, { end = '', byMe = false } = {}) {
    const jobId = this.localFor(wire);
    const hooks = jobId ? external.get(jobId) : null;
    if (!hooks?.onDone) return false;
    finishedHere.add(jobId);
    try {
      // #883: `end`, the item the realtime server chose (the site wrote the same one for every visitor).
      // #860: byMe when the server names me as the one who finished it, else someone else's contribution did.
      hooks.onDone(engine, { jobId, out: null, job: catalog?.jobs?.[jobId] || null, byMe: byMe === true, end });
    } catch (err) {
      console.warn('restored onDone', err);
    }
    return true;
  },
  status: (jobId) => (catalog && catalog.jobs[jobId] ? jobStatus(state, catalog, jobId, Date.now(), opts()) : null),
  inProgress: (jobId) => jobInProgress(state, jobId),
  /** What has been put into each requirement of the project's saved row (a copy; {} when none). */
  got: (jobId) => ({ ...(state.jobs[jobId]?.got || {}) }),
  /** quest.js get_status 1012: how far along by base cost, as the bubble and the dialog's bar read it. */
  percent(jobId) {
    if (!catalog?.jobs?.[jobId]) return 0;
    return jobPerc(phaseRequirements(state, catalog, jobId));
  },
  requirements: (jobId) => (catalog?.jobs?.[jobId] ? phaseRequirements(state, catalog, jobId) : []),
  open(engine, jobId) {
    if (!catalog?.jobs?.[jobId]) return false;
    openPanel(engine, jobId);
    return true;
  },
  /** Wine of the Dead: cancel the project (everything put in is lost). */
  cancel(engine, jobId) {
    if (work?.jobId === jobId) stopWork(engine, '');
    // HOMES3: Wine of the Dead on a shared restoration: the server forgets what was put in.
    if (shared(jobId)) mp?.client.send('project_home_drop', { job: wireOf(jobId) });
    const ok = cancelJob(state, jobId);
    if (ok && panelJobId === jobId) renderPanel(engine);
    return ok;
  },
  /**
   * QA (G1375, solo only): set fields of a project's saved row ({ phase, got, readyAt, doneAt }) and
   * redraw; for the seasonal QA panel's stage jumps. False online or for an unknown project.
   */
  qaRow(engine, jobId, patch = {}) {
    if (!catalog?.jobs?.[jobId] || shared(jobId)) return false;
    const row = (state.jobs[jobId] ||= normalizeStreetJobState({ jobs: { [jobId]: {} } }).jobs[jobId]);
    if (patch.phase != null) row.phase = Math.max(0, Math.min(catalog.jobs[jobId].phases.length - 1, Math.floor(Number(patch.phase) || 0)));
    if (patch.got) row.got = { ...patch.got };
    if (patch.readyAt != null) row.readyAt = Math.max(0, Number(patch.readyAt) || 0);
    if (patch.doneAt != null) row.doneAt = Math.max(0, Number(patch.doneAt) || 0);
    if (!row.startedAt) row.startedAt = Date.now();
    if (engine) {
      engine.save?.();
      if (panelJobId === jobId) renderPanel(engine);
    }
    return true;
  },
  /**
   * QA (G1375, solo only): `n` of requirement `rid` arrive in the current phase as if other players
   * gave them ('fill': all it still needs); a phase filled settles as one filled at the board does
   * (its card and rewards by your share). skipDelay: the next phase opens at once.
   */
  qaGive(engine, jobId, rid, n, { skipDelay = false } = {}) {
    if (!catalog?.jobs?.[jobId] || shared(jobId)) return false;
    const req = phaseRequirements(state, catalog, jobId).find((r) => r.id === rid);
    if (!req || req.done) return false;
    const row = (state.jobs[jobId] ||= normalizeStreetJobState({ jobs: { [jobId]: {} } }).jobs[jobId]);
    if (row.readyAt && row.readyAt > Date.now()) {
      if (!skipDelay) return false;
      row.readyAt = 0;
    }
    const add = n === 'fill' ? req.need - req.got : Math.max(0, Math.floor(Number(n) || 0));
    row.got = { ...row.got, [rid]: Math.min(req.need, req.got + add) };
    if (!row.startedAt) row.startedAt = Date.now();
    if (phaseIsComplete(state, catalog, jobId)) {
      finishPhase(engine, jobId);
      const after = state.jobs[jobId];
      if (skipDelay && after && !after.doneAt) after.readyAt = 0;
    }
    engine?.save?.();
    if (engine && panelJobId === jobId) renderPanel(engine);
    return true;
  },
  /** QA: seed and run the project to completion like &jobautoplay=1 (`hold` stops on the award). */
  autoplay(engine, jobId, { hold = false } = {}) {
    extAuto = { jobId, hold };
    autoplay = { stage: '', timer: Date.now() + 600 };
  },
  autoplayStage: () => autoplay.stage,
};
