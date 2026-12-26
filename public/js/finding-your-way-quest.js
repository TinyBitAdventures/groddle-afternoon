/**
 * Finding Your Way: a short quest of our own that teaches the Map's Find, the Resource Finder (ours; Austin
 * 2026-12-19, Explainer dec-19-quests-for-finished-features call 1, A; held until the Finder left the Testers'
 * Lab, Explainer dec-19-evening-check call 15, A). Rules only: no Pixi, no DOM.
 *
 * Why: players miss Set as Destination and the Resource Finder (I293, I562, #1018, #1088, #1379; one took the
 * region box for a dropdown). Glitch taught the Map in A Little Tutorial Reinforcement (GSJS
 * quests/tutorial_reinforcement.js: pet a Pig, water a Tree, reach a map destination, r284 map_dest_reached),
 * which Tiny Speck retired when Gentle Island replaced the old tutorial; it stays retired (the catalog's
 * removed_feature). Glitch had no Resource Finder. Ours keeps that quest's giver (the familiar, which is our
 * Magic Rock: familiar_turnin 1), its last step (reach the place you marked) and its rewards (150 iMG, 30 mood,
 * 20 energy, tutorial_reinforcement.js 63-67), and adds the Find.
 *
 * The steps, in order (each counts only once the one before it has, and only after the game did it):
 *  1. search: a thing chosen in the Map's Find (finder-feature selectFinderThing).
 *  2. pick: a street picked from its results (a row, a pin, or the Nearest button), for that thing.
 *  3. go: that street set as your destination or added as a stop (mapRoute said ok), or Teleport Here taken
 *     (teleportation-feature mapTeleport go launched you).
 *  4. arrive: you stand on a street from step 3.
 *  5. gather: there, the game's own event for that thing: a harvest the Finder itself counts
 *     (finder.js finderThingFromEvent), a donation at that Giant's shrine (shrines_donated:<giant>), or a buy
 *     or sale at a vendor (vendor_bought / vendor_sold).
 * Steps 1 to 3 come from finder-feature through engine.query('findingYourWayDid', act, info) (FYW_ACTS);
 * steps 4 and 5 the feature sees itself (features/finding-your-way-feature.js). Each step is one flag, the
 * quest is not repeatable (acceptOffer refuses a done one, turnInQuest pays only an active one). Rewards are
 * iMG, mood and energy only: the site's ledger credits currants and items only for its own table.
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=91b002a5';
import { finderThingFromEvent } from './finder.js?v=2fab4688';

export const FINDING_YOUR_WAY_QUEST = 'finding_your_way';

/** The events the feature passes to engine.achievement; each is its step's flag (quest-offers eventCounters). */
export const FINDING_YOUR_WAY_EVENTS = Object.freeze({
  search: 'findingyourway_search',
  pick: 'findingyourway_pick',
  go: 'findingyourway_go',
  arrive: 'findingyourway_arrive',
  gather: 'findingyourway_gather',
});

/** The step order: a step counts only once every one before it has. */
export const FYW_ORDER = Object.freeze(['search', 'pick', 'go', 'arrive', 'gather']);

/** What each act finder-feature reports counts (engine.query('findingYourWayDid', act, info)). */
export const FYW_ACTS = Object.freeze({
  search: Object.freeze(['search']),
  pick: Object.freeze(['pick']),
  route: Object.freeze(['go']),
  teleport: Object.freeze(['go']),
});

const step = (id, name, classId, desc) => Object.freeze({ id, type: 'flag', name, num: 1, classId, desc });

export const FINDING_YOUR_WAY_DEF = Object.freeze({
  classTsid: FINDING_YOUR_WAY_QUEST,
  title: 'Finding Your Way',
  desc: 'Open the Map and press Find. Search for something, pick a street from the list, then Set as Destination or Teleport Here. Get there and use what you found: mine it, harvest it, donate at it or shop there.',
  offer: 'Psst. Ur is big. Nobody remembers where everything is. Not even rocks, and rocks have nothing else to do.<split butt_txt="So how do I find things?" />Open your Map and press Find. Type what you are after, a Metal Rock, a Bean Tree, a Piggy, and pick it. The Map lists every street that has one, nearest first.<split butt_txt="Then what?" />Pick a street. Set as Destination and follow the arrows, or Teleport Here if you know how. When you get there, use what you found: mine it, harvest it, donate at the shrine or shop at the vendor. Go on, find something!',
  acceptLabel: 'Let\'s find something!',
  completion: 'Well done with the path finding. Find, pick, go: anything in Ur, any time you like. You have proven that you are a great and noble instruction follower. This will prove a valuable skill.',
  requirements: Object.freeze([
    step('fyw1', FINDING_YOUR_WAY_EVENTS.search, 'magic_rock', 'Search for something in the Map\'s Find'),
    step('fyw2', FINDING_YOUR_WAY_EVENTS.pick, 'magic_rock', 'Pick a street from the results'),
    step('fyw3', FINDING_YOUR_WAY_EVENTS.go, 'magic_rock', 'Set it as your destination, or Teleport Here'),
    step('fyw4', FINDING_YOUR_WAY_EVENTS.arrive, 'magic_rock', 'Get to that street'),
    step('fyw5', FINDING_YOUR_WAY_EVENTS.gather, 'magic_rock', 'Use what you found there: mine it, harvest it, donate or shop'),
  ]),
  // tutorial_reinforcement.js 63-67 (and its rewards table 76-80).
  rewards: Object.freeze({ xp: 150, mood: 30, energy: 20 }),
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
  // The familiar's own offer path never offers it (quest-offers.js eligibleTrigger): the feature does.
  custom: true,
  ours: true,
  offerNote: 'ours (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock offers it on the streets after the tutorial',
});

/** Merge the quest into the quest catalog (js/content-catalogs.js), leaving quests.json Tiny Speck's. */
export function withFindingYourWayQuest(catalog) {
  if (!catalog || typeof catalog !== 'object' || catalog[FINDING_YOUR_WAY_QUEST]) return catalog;
  return { ...catalog, [FINDING_YOUR_WAY_QUEST]: JSON.parse(JSON.stringify(FINDING_YOUR_WAY_DEF)) };
}

/** PURE: is the quest running (in the log, not done)? */
export function findingYourWayActive(questState) {
  return Boolean(questState?.active?.[FINDING_YOUR_WAY_QUEST]) && !(questState.completed || []).includes(FINDING_YOUR_WAY_QUEST);
}

/**
 * PURE: the quest to offer now, or null. Only on an open street (`onStreet`: not a home, a scene or Gentle
 * Island, and the tutorial over), once its date has come (js/quest-schedule.js), never again once taken or done.
 */
export function findingYourWayToOffer(questState, { onStreet = false, now = questScheduleNow() } = {}) {
  if (!questState || !onStreet) return null;
  if (questState.active?.[FINDING_YOUR_WAY_QUEST]) return null;
  if ((questState.completed || []).includes(FINDING_YOUR_WAY_QUEST)) return null;
  // Austin 2026-12-19 (js/quest-schedule.js): new quests open a week or so apart.
  return questScheduledOpen(FINDING_YOUR_WAY_QUEST, now) ? FINDING_YOUR_WAY_QUEST : null;
}

/** PURE: a step's flag already set in the running quest. */
export function stepDone(questState, key) {
  const name = FINDING_YOUR_WAY_EVENTS[key];
  return Number(questState?.active?.[FINDING_YOUR_WAY_QUEST]?.progress?.[name]) >= 1;
}

/** PURE: may step `key` count now (the quest runs, it is not set, and every step before it is)? */
export function stepReady(questState, key) {
  const at = FYW_ORDER.indexOf(key);
  if (at < 0 || !findingYourWayActive(questState) || stepDone(questState, key)) return false;
  return FYW_ORDER.slice(0, at).every((k) => stepDone(questState, k));
}

/** A street id the way the Finder writes them (its rows are G..., a street you stand on may be L...). */
export const streetKey = (tsid) => String(tsid || '').replace(/^L/, 'G');

const THING_ID = /^[a-z][a-z0-9_]{1,40}$/;
const STREET_ID = /^[GL][A-Z0-9]{5,20}$/;

/** The quest's own memory: the thing searched, and the streets set for it (destinations, stops, teleports). */
export function emptyTrack() {
  return { thing: '', picked: '', targets: [], at: null };
}

/** PURE: a saved track made safe (anything odd is dropped). */
export function normalizeTrack(raw) {
  const out = emptyTrack();
  if (!raw || typeof raw !== 'object') return out;
  if (THING_ID.test(String(raw.thing || ''))) out.thing = String(raw.thing);
  if (STREET_ID.test(String(raw.picked || ''))) out.picked = streetKey(raw.picked);
  if (Array.isArray(raw.targets)) {
    for (const t of raw.targets.slice(-MAX_TARGETS)) {
      if (t && THING_ID.test(String(t.thing || '')) && STREET_ID.test(String(t.tsid || ''))) out.targets.push({ thing: String(t.thing), tsid: streetKey(t.tsid) });
    }
  }
  const at = raw.at;
  if (at && THING_ID.test(String(at.thing || '')) && STREET_ID.test(String(at.tsid || ''))) out.at = { thing: String(at.thing), tsid: streetKey(at.tsid) };
  return out;
}

const MAX_TARGETS = 8;

/**
 * PURE: an act finder-feature reported (FYW_ACTS) with its info ({ thingId, tsid }). Returns the steps it counts
 * now (in order) and the track after it. Nothing counts while the quest is not running.
 */
export function findingYourWayAct(questState, track, act, info = {}) {
  const next = normalizeTrack(track);
  const steps = [];
  if (!FYW_ACTS[act] || !findingYourWayActive(questState)) return { steps, track: next };
  const thing = String(info?.thingId || '');
  const tsid = String(info?.tsid || '');
  if (!THING_ID.test(thing)) return { steps, track: next };
  // A pretend progress so a step counted here lets the next one in the same act count (Nearest: pick and go).
  const qs = { ...questState, active: { ...questState.active, [FINDING_YOUR_WAY_QUEST]: { ...questState.active[FINDING_YOUR_WAY_QUEST], progress: { ...(questState.active[FINDING_YOUR_WAY_QUEST].progress || {}) } } } };
  const mark = (key) => {
    steps.push(key);
    qs.active[FINDING_YOUR_WAY_QUEST].progress[FINDING_YOUR_WAY_EVENTS[key]] = 1;
  };
  if (act === 'search') {
    next.thing = thing;
    next.picked = '';
    if (stepReady(qs, 'search')) mark('search');
    return { steps, track: next };
  }
  if (!STREET_ID.test(tsid) || thing !== next.thing) return { steps, track: next };
  const key = streetKey(tsid);
  if (act === 'pick') {
    next.picked = key;
    if (stepReady(qs, 'pick')) mark('pick');
    return { steps, track: next };
  }
  // route or teleport: the street must be the one picked (the Nearest button picks as it routes).
  if (next.picked !== key) return { steps, track: next };
  if (!next.targets.some((t) => t.tsid === key && t.thing === thing)) {
    next.targets.push({ thing, tsid: key });
    if (next.targets.length > MAX_TARGETS) next.targets.splice(0, next.targets.length - MAX_TARGETS);
  }
  if (stepReady(qs, 'go')) mark('go');
  return { steps, track: next };
}

/** PURE: standing on `streetTsid`: the target there (and whether arrive counts now). */
export function findingYourWayArrive(questState, track, streetTsid) {
  const next = normalizeTrack(track);
  const key = streetKey(streetTsid);
  const target = key ? next.targets.find((t) => t.tsid === key) : null;
  if (!findingYourWayActive(questState) || !target) return { steps: [], track: next };
  next.at = { ...target };
  return { steps: stepReady(questState, 'arrive') ? ['arrive'] : [], track: next };
}

/** PURE: does game event `counter` use Finder thing `thingId` (a harvest, a donation at its shrine, a vendor sale)? */
export function eventUsesThing(thingId, counter) {
  const id = String(thingId || '');
  const c = String(counter || '');
  if (!id || !c) return false;
  if (finderThingFromEvent(c) === id) return true;
  const shrine = id.match(/^shrine_([a-z]+)$/);
  if (shrine) return c === `shrines_donated:${shrine[1]}`;
  if (/^vendor_[a-z_]+$/.test(id)) return /^vendor_(?:bought|sold):[a-z0-9_]+$/.test(c);
  return false;
}

/** PURE: a game event on `streetTsid`: whether gather counts now (only on the street you got to, for its thing). */
export function findingYourWayGather(questState, track, counter, streetTsid) {
  const t = normalizeTrack(track);
  if (!t.at || t.at.tsid !== streetKey(streetTsid)) return [];
  if (!eventUsesThing(t.at.thing, counter)) return [];
  return stepReady(questState, 'gather') ? ['gather'] : [];
}
