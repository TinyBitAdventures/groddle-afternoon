/**
 * Hall Monitor: a short tour of your group's Group Hall, a quest of our own (Austin 2026-12-19, Explainer
 * dec-19-quests-for-finished-features call 2, A). Rules only: no Pixi, no DOM. Online only, as the halls are
 * (G331): features/hall-tour-feature.js offers it, counts its steps and the quest log turns it in.
 *
 * Why: the halls drew more confused reports than any other feature (#840 how halls work, #1131 and #1179
 * where the rooms are, #1336 the back door, #1385 the Library, #1453 the charter, #1454 and I529 the board's
 * votes, #1476 and #1494 the shrine; I432 "an instruction for these new areas").
 *
 * What Glitch had: only the build project (GameServerJS quests/job_myles_group_hall_construction.js "Build A
 * Group Hall", its completion "Hurray! The Group Hall is yours!"). The halls themselves never shipped, so
 * nothing ever explained one. Ours (inventions hall-tour-quest): five steps, each counted only from
 * something the realtime server or the site confirmed, and only in a hall your own group owns:
 *  1. the Hall Room (HALLCLUB_<job>) and 2. the Community Machine Room (GHALLROOM<job, five digits>): the
 *     server's answer to your join (its "street" frame; group_hall_social.go and group_hall_streets.go let
 *     in members, or anyone during an open house, so the group is checked against yours too);
 *  3. the hall's Books: the Library's reading room (HALLLIB_<job>, members only on the server,
 *     group_hall_library.go), or the Bookcase on the hall street opened (the site's HallLibrary.php
 *     checks the membership on every call);
 *  4. the Group Bulletin Board read (it opens only on the server's hall_goals for your group, hall_goals.go);
 *  5. a hand lent: a move in the group cabinet the server settled (hall_cabinet_moved), a Book read or
 *     shelved through the site, or a shop box stocked through the site (decorators only: the founder and
 *     officers choose them, so the step offers the cabinet and the Books to every member).
 * `custom: true`: the familiar's own offer path never offers it (quest-offers.js eligibleTrigger); the
 * feature does, in the Magic Rock's voice: the hall may come to you anywhere (a site invite, a hall built
 * while you are away), and the Rock is Glitch's quest giver that reaches you wherever you stand.
 * Rewards iMG, mood, energy and Friendly's favor (the Giant of company), paid once: not repeatable
 * (acceptOffer refuses a done one; completeQuest pays only an active one). No currants or items, so the
 * site's economy table needs no row.
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=12be9cf7';

export const HALL_TOUR_QUEST = 'group_hall_tour';

/** The events the feature passes to engine.achievement; each is its step's flag (quest-offers eventCounters). */
export const HALL_TOUR_EVENTS = Object.freeze({
  room: 'hall_tour_room',
  machines: 'hall_tour_machines',
  books: 'hall_tour_books',
  board: 'hall_tour_board',
  lend: 'hall_tour_lend',
});

const step = (id, name, desc) => Object.freeze({ id, type: 'flag', name, num: 1, desc });

export const HALL_TOUR_DEF = Object.freeze({
  classTsid: HALL_TOUR_QUEST,
  title: 'Hall Monitor',
  desc: 'Your group has a Group Hall. Tour it: the Hall Room, the Community Machine Room, the hall\'s Books and the Group Bulletin Board, then lend a hand. Go in from the lot on the hall\'s public street, or pick Go to my hall in the Home window.',
  offer: 'Psst! A little bird told me your group has a Group Hall. A whole hall! With doors and everything!<split butt_txt="Where is it?" />Enter it from its lot on the hall\'s public street, or pick Go to my hall in the Home window. You come in at the Hall Room. Its left door goes back to the lot, its right door out to the hall street, and its middle door to the Community Machine Room.<split butt_txt="Then what?" />Peek in every room, find the hall\'s Books, read the Group Bulletin Board and lend a hand. Decorating and stocking the shop are for the members your founder and officers pick, but the group cabinet, the Books and the board are for every member. Go on, it is your hall too!',
  acceptLabel: 'Show me around!',
  completion: 'Look at you, a proper Hall Monitor! Rooms, Books, board, the works. Want to Decorate? Ask your founder or an officer. I would help, but rocks cannot hold a hammer.',
  requirements: Object.freeze([
    step('ght1', HALL_TOUR_EVENTS.room, 'Step into your group\'s Hall Room'),
    step('ght2', HALL_TOUR_EVENTS.machines, 'Go through its middle door to the Community Machine Room'),
    step('ght3', HALL_TOUR_EVENTS.books, 'Find the hall\'s Books: the Bookcase on the hall street, or the Library'),
    step('ght4', HALL_TOUR_EVENTS.board, 'Read the Group Bulletin Board on the hall street'),
    step('ght5', HALL_TOUR_EVENTS.lend, 'Lend a hand: use the group cabinet, read or shelve a Book, or stock a shop box'),
  ]),
  rewards: Object.freeze({ xp: 150, mood: 30, energy: 30, favor: Object.freeze({ 0: Object.freeze({ giant: 'friendly', points: 10 }) }) }),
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
  online: true,
  offerNote: 'ours (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock offers it once you belong to a group with a Group Hall (online)',
});

/** Merge Hall Monitor into the quest catalog (js/content-catalogs.js), leaving quests.json Tiny Speck's. */
export function withHallTourQuest(catalog) {
  if (!catalog || typeof catalog !== 'object' || catalog[HALL_TOUR_QUEST]) return catalog;
  return { ...catalog, [HALL_TOUR_QUEST]: JSON.parse(JSON.stringify(HALL_TOUR_DEF)) };
}

/**
 * PURE: the hall a group of yours owns whose rooms are open (each group's `hall.job`, from the site's groups
 * list; `openJobs` the halls with their own street and rooms, js/group-hall-social.js hallSocialJob), or ''.
 */
export function ownHallJob(groups, openJobs = []) {
  if (!Array.isArray(groups)) return '';
  const open = new Set((openJobs || []).map(String));
  for (const g of groups) {
    const job = String(g?.hall?.job || '');
    if (g && g.id != null && job && open.has(job)) return job;
  }
  return '';
}

/**
 * PURE: Hall Monitor to offer now, or null. Online only, to a member of a group that owns a hall with its
 * rooms open; never while it runs or once done (not repeatable); not before its date (js/quest-schedule.js).
 */
export function hallTourToOffer(questState, { online = false, groups = null, openJobs = [], now = questScheduleNow() } = {}) {
  if (!online || !questState) return null;
  if (questState.active?.[HALL_TOUR_QUEST]) return null;
  if ((Array.isArray(questState.completed) ? questState.completed : []).includes(HALL_TOUR_QUEST)) return null;
  if (!ownHallJob(groups, openJobs)) return null;
  return questScheduledOpen(HALL_TOUR_QUEST, now) ? HALL_TOUR_QUEST : null;
}

/**
 * PURE: which tour step a place is, and its hall job: the Hall Room (HALLCLUB_<job>), the Community Machine
 * Room (G or L HALLROOM and the job in five digits) or the Library's reading room (HALLLIB_<job>); else null.
 */
export function tourPlace(tsid) {
  const t = String(tsid || '');
  let m = t.match(/^HALLCLUB_(\d{1,12})$/);
  if (m) return { step: 'room', job: String(Number(m[1])) };
  m = t.match(/^[GL]HALLROOM(\d{5})$/);
  if (m) return { step: 'machines', job: String(Number(m[1])) };
  m = t.match(/^HALLLIB_(\d{1,12})$/);
  if (m) return { step: 'books', job: String(Number(m[1])) };
  return null;
}

/**
 * PURE: whether being at `tsid` counts its step now.
 * - online: only once the realtime server took the join (`confirmed`, the client's street from the
 *   server's "street" frame) for the same room, and the hall's owner (`ownerGroup`, the server's row or
 *   the site's list) is one of your groups (`myGroupIds`): an open house's visitor counts nothing.
 * - demo: the solo hall demo's stand-ins (QA only: never online, js/hall-demo.js), the same group check.
 */
export function placeCounts({ tsid = '', confirmed = '', online = false, demo = false, ownerGroup = 0, myGroupIds = null } = {}) {
  const here = tourPlace(tsid);
  if (!here) return null;
  const mine = Array.isArray(myGroupIds) && Number(ownerGroup) > 0 && myGroupIds.some((id) => Number(id) === Number(ownerGroup));
  if (!mine) return null;
  if (online) {
    const there = tourPlace(confirmed);
    return there && there.step === here.step && there.job === here.job ? here.step : null;
  }
  return demo ? here.step : null;
}

/** What each confirmed hall act counts (features call hallTourDid with one of these). */
export const HALL_TOUR_ACTS = Object.freeze({
  board: Object.freeze(['board']),
  bookcase: Object.freeze(['books']),
  read: Object.freeze(['books', 'lend']),
  shelve: Object.freeze(['books', 'lend']),
  cabinet: Object.freeze(['lend']),
  stock: Object.freeze(['lend']),
});

/** PURE: the steps a confirmed act counts, in a group of yours only ([] for anything else). */
export function actSteps(act, { group = 0, myGroupIds = null } = {}) {
  const steps = HALL_TOUR_ACTS[act];
  if (!steps) return [];
  const mine = Array.isArray(myGroupIds) && Number(group) > 0 && myGroupIds.some((id) => Number(id) === Number(group));
  return mine ? [...steps] : [];
}

/** PURE: a step's flag still to set in the running quest (false when not running or already set). */
export function stepOpen(questState, stepKey) {
  const name = HALL_TOUR_EVENTS[stepKey];
  const quest = questState?.active?.[HALL_TOUR_QUEST];
  if (!name || !quest) return false;
  return !(Number(quest.progress?.[name]) >= 1);
}
