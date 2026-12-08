/**
 * Group Hall streets (G1312, js/group-hall-street.js): a finished hall's own street, for its group's
 * members. Multiplayer only, as the halls are (G331).
 *
 * - The way in: the lot on the hall's public street (features/street-jobs-feature.js openLot) calls
 *   enterHall, which checks what the game knows (pols_canEnter, locations/inc_pols.js 286-349: the
 *   group owns the hall and the site's groups list has you in it) and walks you in beside the hall's
 *   signpost. Any other trip into the hall (the Map, a teleport) meets the same check (travelGate).
 *   The realtime server decides (group_hall_streets.go): a join it refuses ("hall_members") or a
 *   member it walks out after they leave the group ("hall_out") sends you back out to the lot with
 *   its words. On a new socket the join can come before the groups list does, so one refusal while
 *   the game counts you a member waits for the list (groups_status) and joins again.
 * - The name: "<group>'s Group Hall" ("A Private Group's Group Hall"), from the server's hall row
 *   (prepareStreet); quest.js 1849-1854 renamed the hall's location after its group.
 * - The way out: the hall's one signpost, to the lot street, where you are stood in front of the lot
 *   once it is placed. A reload in the hall starts there too (the owner's row comes after the
 *   street is drawn, so the hall cannot be checked at boot).
 * - Nothing grows or lives there (ecologyOverride: no ecology row survives) until the group builds it
 *   up (js/group-hall-upgrades.js), and the hall building grows with it: the hut, then a clubhouse,
 *   then a mansion (prepareStreet, hallStreetAt), each the door into the machine room.
 * - Its Community Machine Room (js/group-hall-room.js, ours), behind the hut's door: the same gate
 *   (travelGate, the server's join check and its walk-out), indoors (ecologyOverride), and a reload
 *   there starts at the lot as in the hall. Its machines and Notice Board are
 *   features/machine-rooms-feature.js's and the shared boards' (features/boards-mp-feature.js).
 * - Only a hall in OPEN_HALL_STREETS (js/group-hall-lot.js) lets anyone in, its room too (Austin
 *   2026-12-02: a hall not ready stays shut).
 * - With the hall work off (js/group-hall-lot.js HALL_FEATURES; on since stage 1, Austin 2026-12-07;
 *   the realtime server's hello turns it off when its kill switch is on) the street is as live
 *   v0.90.0 drew it: the hut with its door shut (no door into the room), never built up, and the
 *   room refuses everyone.
 *
 * QA (solo, the street only): ?autostart=1&questoffer=off&streetdemo=GA51318ODPB2UF7&streetx=2600&streety=745
 * (&hallleveldemo=1 the Community Garden built, =2 the Mining Area too; &halls=0 as v0.90.0 drew it,
 * the kill switch's look); the room: &streetdemo=GHALLROOM00692 (&machineroomdemo=fuelmaker&machineroomautoplay=1
 * runs a job). With &halls=0, Doon Way's street (GA947SLPDPB22IF) and the rooms refuse a streetdemo.
 * The whole hall as a group's founder sees it, solo: ?halldemo= (js/hall-demo.js).
 * Walk them all (lane hallstreets): ?autostart=1&questoffer=off&hallwalk=1 starts on the first hall
 * street (&hallwalk=<job> on that hall's); `]` and `[` go to the next and the one before, each landing
 * by its signpost; add &hallleveldemo=2 to see each built up (the mansion, its garden and its rocks).
 * Canvas data: groupHall (the job id on a hall street or in its room, else ''), groupHallRoom (the job
 * id in a hall's room, else ''), groupHallLast (entered:<job> | room:<job> | refused:<why> | out:<job> |
 * lot:<job> | built:<job>), groupHallLevel (how far the hall street's group has built it up).
 */

import { HALL_STREET_JOBS, HALL_STREET_TEXT, hallEntry, hallLabel, hallStreetEcology, hallStreetJob, hallStreetOf } from '../group-hall-street.js?v=18f347d6';
import { hallRoomEcology, hallRoomJob } from '../group-hall-room.js?v=24b32464';
import { hallFeatures, hallStreetOpen, setHallFeatures } from '../group-hall-lot.js?v=2075375c';
import { hallStreetAt, hallUpgradeCounts } from '../group-hall-upgrades.js?v=bc19d22b';
import { hallDemo, hallDemoClient, hallDemoGroups, hallDemoLevel, hallLive } from '../hall-demo.js?v=0d76573b';

export const GROUP_HALL_STREET_FEATURE_ID = 'group-hall-street';

/** How long the lot street waits for its lot to be placed before you stay where you landed. */
const LOT_WAIT_MS = 8000;

let last = '';
let toLot = null; // { job, until }: stand at the lot once it is placed (after leaving the hall)
let bound = null; // the realtime client the handlers are on
let retry = false; // one join refused before the groups list came: join again when it does
let planned = null; // { tsid, level }: the hall street as planned, by how far its group had built it up

// Online, or the solo hall demo (js/hall-demo.js), which stands in for the server and the site.
const mp = (engine) => hallLive(engine);

/** The hall job of a hall's street or of its machine room ('' elsewhere). */
export const hallPlaceJob = (tsid) => hallStreetJob(tsid) || hallRoomJob(tsid);

function client(engine) {
  if (hallDemo() && engine?.mode !== 'multiplayer') return hallDemoClient();
  return mp(engine) ? engine.query?.('realtimeClient') || null : null;
}

/**
 * How far the group has built hall `job` up (features/street-jobs-feature.js groupHallLevel); QA:
 * &hallleveldemo=0|1|2 shows a level (a solo preview of the street).
 */
export function hallLevelOf(engine, job) {
  if (!hallFeatures()) return 0;
  const demo = engine?.param?.('hallleveldemo');
  if (demo != null && demo !== '') return Math.max(0, Math.min(2, Math.floor(Number(demo)) || 0));
  if (hallDemo() && engine?.mode !== 'multiplayer') return Math.max(hallDemoLevel(), Number(engine?.query?.('groupHallLevel', job)) || 0);
  return Number(engine?.query?.('groupHallLevel', job)) || 0;
}

/**
 * Built up while you stand on the hall street (the project finished, by you or another member): the
 * street is planned again where you stand once nothing is open (as a street upgrade reloads its
 * street, locations/inc_upgrades.js upgrades_move_players).
 */
function replanIfBuiltUp(engine) {
  if (!planned || planned.tsid !== engine.streetTsid || !engine.player) return;
  const job = hallStreetJob(engine.streetTsid);
  if (!job || hallLevelOf(engine, job) === planned.level) return;
  if (engine.busy?.() || globalThis.document?.querySelector?.('#award-screen:not([hidden])')) return;
  planned = null;
  last = `built:${job}`;
  // R46: the trip's answer is the caller's (a failed load says so itself).
  return engine.enter?.(engine.streetTsid, { spawnX: engine.player.x, spawnY: engine.player.y, useTransition: false, quiet: true });
}

/** The game's view of whether you may go into hall `job` (js/group-hall-street.js hallEntry). */
export function hallEntryFor(engine, job) {
  const c = client(engine);
  const entry = hallEntry({
    mp: mp(engine),
    online: c?.state === 'online',
    owner: engine.query?.('groupHallOwner', job) || null,
    // The solo hall demo's group list stands in for the site's (js/hall-demo.js hallDemoGroups).
    myGroups: hallDemo() && engine?.mode !== 'multiplayer' ? (hallDemoGroups() || []).map((g) => g.id) : engine.query?.('myGroupIds', engine) ?? null,
    open: hallStreetOpen(job),
  });
  // Lane hallsocial1203: while the hall is open to everyone (features/group-hall-social-feature.js), anyone may go in.
  if (!entry.ok && (entry.why === 'member' || entry.why === 'checking' || entry.why === 'unbuilt') && engine.query?.('hallOpenHouse', job) === true) return { ok: true, open: true };
  return entry;
}

function publish(engine) {
  engine.setData?.('groupHall', hallPlaceJob(engine.streetTsid));
  engine.setData?.('groupHallRoom', hallRoomJob(engine.streetTsid));
  const street = hallStreetJob(engine.streetTsid);
  engine.setData?.('groupHallLevel', street ? String(hallLevelOf(engine, street)) : '');
  engine.setData?.('groupHallLast', last);
}

/** The lot's verb once its hall has a street (street-jobs-feature verbsFor). */
export function enterVerb(group) {
  return { id: 'enter', label: HALL_STREET_TEXT.enter, enabled: true, tooltip: HALL_STREET_TEXT.enterTip(group), durationMs: 0 };
}

/** Into hall `job` from its lot: beside the hall's signpost, or the words why not. */
export function enterHall(engine, job) {
  const hall = hallStreetOf(job);
  if (!hall) return false;
  const entry = hallEntryFor(engine, job);
  if (!entry.ok) {
    last = `refused:${entry.why}`;
    publish(engine);
    engine.toast?.(entry.text, 3600);
    return false;
  }
  const owner = engine.query?.('groupHallOwner', job);
  engine.travel?.(hall.tsid, { label: hallLabel(owner?.group?.name), arrive: { ...hall.inside }, via: 'door' });
  return true;
}

/**
 * Out of the hall to its lot street, in front of the lot, saying why when the server sent you.
 * R46: a trip that failed (engine.enter's false, already said) leaves you here, so nothing waits
 * for the lot. Answers whether you left.
 */
async function leaveHall(engine, job, text = '') {
  const hall = hallStreetOf(job);
  if (!hall) return false;
  if (text) engine.toast?.(text, 4200);
  const wait = { job: String(job), until: Date.now() + LOT_WAIT_MS };
  toLot = wait;
  const ok = (await engine.enter?.(hall.lot, { spawnX: hall.lotOut.x, spawnY: hall.lotOut.y })) !== false;
  if (!ok && toLot === wait) toLot = null;
  return ok;
}

function bind(engine) {
  const c = client(engine);
  if (!c || bound === c) return;
  bound = c;
  // The server's kill switch (hall_features.go GRODDLE_HALL_FEATURES=0): its hello says halls false.
  c.on('hello', (me) => {
    if (hallFeatures() === (me?.halls !== false)) return;
    setHallFeatures(me?.halls !== false);
    publish(engine);
  });
  c.on('error', ({ code, message }) => {
    if (code !== 'hall_members') return;
    const job = hallPlaceJob(engine.streetTsid);
    if (!job) return;
    // A new socket's join can beat the groups list: once, wait for it while the game counts you in.
    if (!retry && hallEntryFor(engine, job).ok) {
      retry = true;
      return;
    }
    retry = false;
    last = `out:${job}`;
    leaveHall(engine, job, String(message || ''));
    publish(engine);
  });
  c.on('msg:groups_status', () => {
    if (!retry) return;
    const job = hallPlaceJob(engine.streetTsid);
    if (!job || !engine.player || !c.wanted) {
      retry = false;
      return;
    }
    c.join({ street: c.wanted, x: engine.player.x, y: engine.player.y, dir: engine.player.facing === 'left' ? -1 : 1, anim: engine.player.glitchState || 'stand', look: { v: 1, vector: engine.playerAppearance?.vector || {} } });
  });
  c.on('msg:hall_out', (msg) => {
    const job = String(msg?.job || '');
    if (!job || hallPlaceJob(engine.streetTsid) !== job) return;
    last = `out:${job}`;
    leaveHall(engine, job, String(msg.text || ''));
    publish(engine);
  });
}

export const groupHallStreetFeature = {
  id: GROUP_HALL_STREET_FEATURE_ID,

  /**
   * Indoors in the room; on the hall street, what the group has built (js/group-hall-upgrades.js,
   * ours): a Community Garden's bed, then a Mining Area's rocks.
   */
  ecologyOverride(street, engine) {
    const job = hallStreetJob(street?.tsid);
    if (!job) return hallRoomEcology(street?.tsid);
    const level = hallLevelOf(engine, job);
    planned = { tsid: street.tsid, level };
    // Stage 2A: the group's shrine to its Giant (features/group-hall-shrine-feature.js), once it has one.
    return hallStreetEcology(street.tsid, hallUpgradeCounts(level), engine?.query?.('hallShrinePlace', job, street, engine) || null);
  },

  /** The hall's name from its group (the server's row); "A Group Hall" until it is known. */
  prepareStreet(street, engine) {
    const job = hallStreetJob(street?.tsid);
    if (!job) return;
    street.label = hallLabel(engine.query?.('groupHallOwner', job)?.group?.name);
    // The hall work held back (HALL_FEATURES off): the hut's door stays shut, as on live v0.90.0.
    if (!hallFeatures()) {
      street.doors = (street.doors || []).filter((d) => d.id !== 'door_group_hall_room');
      return;
    }
    // The hall building grows with the group (js/group-hall-upgrades.js HALL_BUILDINGS, ours).
    hallStreetAt(street, hallLevelOf(engine, job));
  },

  /** Every way into a hall street or its room (the Map, a teleport, the lot, the hut's door) asks the same as the lot does. */
  travelGate(tsid, engine) {
    const job = hallPlaceJob(tsid);
    if (!job) return null;
    // The hall work held back (HALL_FEATURES off): no way into a hall's room.
    if (!hallFeatures() && hallRoomJob(tsid)) return { ok: false, msg: HALL_STREET_TEXT.notBuilt };
    const entry = hallEntryFor(engine, job);
    return entry.ok ? null : { ok: false, msg: entry.text };
  },

  /** Before the street changes: out of a hall by its signpost to the lot street, stand at the lot there. */
  enterGate(tsid, engine) {
    const job = hallStreetJob(engine?.streetTsid);
    const hall = hallStreetOf(job);
    if (hall && String(tsid || '').slice(1) === hall.lot.slice(1)) toLot = { job, until: Date.now() + LOT_WAIT_MS };
    return null;
  },

  /** A reload in a hall or its room starts on its lot street, at the lot (the hall is checked again from there). */
  reloadLocation(saved) {
    const job = hallPlaceJob(saved?.tsid);
    if (!job) return null;
    const hall = HALL_STREET_JOBS[job];
    toLot = { job, until: Date.now() + LOT_WAIT_MS };
    return { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y };
  },

  onStreetEnter(street, engine) {
    const job = hallPlaceJob(street?.tsid);
    if (job) {
      last = `${hallRoomJob(street?.tsid) ? 'room' : 'entered'}:${job}`;
      retry = false;
    }
    if (toLot && street?.tsid !== hallStreetOf(toLot.job)?.lot) toLot = null;
    publish(engine);
    hallWalk(engine);
  },

  onTick(dtMs, now, engine) {
    if (mp(engine)) bind(engine);
    replanIfBuiltUp(engine);
    if (!toLot) return;
    if (Date.now() > toLot.until) {
      toLot = null;
      return;
    }
    const spot = engine.query?.('groupHallLotSpot', toLot.job);
    if (!spot || !engine.player) return;
    engine.player.x = spot.x;
    engine.player.y = spot.y;
    engine.player.vx = 0;
    engine.player.vy = 0;
    engine.snapCamera?.();
    last = `lot:${toLot.job}`;
    toLot = null;
    publish(engine);
  },
};

/** PURE: QA's hall walk (&hallwalk): the hall streets in job order, and the one `step` from `job`. */
export function hallWalkStep(job, step = 1) {
  const jobs = Object.keys(HALL_STREET_JOBS).filter((j) => hallStreetOpen(j)).sort();
  if (!jobs.length) return '';
  const i = jobs.indexOf(String(job || ''));
  return jobs[(((i < 0 ? (step > 0 ? -1 : 0) : i) + step) % jobs.length + jobs.length) % jobs.length];
}

let walkKeys = null;
let walkStarted = false;

/** &hallwalk: to hall `job`'s street, landing by its signpost (solo QA, past the members' gate). */
function walkTo(engine, job) {
  const hall = HALL_STREET_JOBS[job];
  if (!hall?.inside) return;
  return engine.enter?.(hall.tsid, { spawnX: hall.inside.x, spawnY: hall.inside.y, bypassFeatureGates: true });
}

function hallWalk(engine) {
  const walk = engine?.param?.('hallwalk');
  if (walk == null || walk === '' || mp(engine) || !hallFeatures()) return;
  const doc = globalThis.document;
  if (!walkStarted) {
    walkStarted = true;
    const first = HALL_STREET_JOBS[walk] ? String(walk) : hallWalkStep('', 1);
    // After this arrival settles (a trip from inside onStreetEnter would start mid-arrival).
    if (hallStreetJob(engine.streetTsid) !== first) setTimeout(() => walkTo(engine, first), 400);
  }
  if (walkKeys || !doc?.addEventListener) return;
  walkKeys = (e) => {
    if (e.key !== ']' && e.key !== '[') return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '')) return;
    e.preventDefault();
    walkTo(engine, hallWalkStep(hallStreetJob(engine.streetTsid), e.key === ']' ? 1 : -1));
  };
  doc.addEventListener('keydown', walkKeys);
}

/** Tests: reset the module's state. */
export function resetGroupHallStreet() {
  last = '';
  planned = null;
  toLot = null;
  bound = null;
  retry = false;
  if (walkKeys) globalThis.document?.removeEventListener?.('keydown', walkKeys);
  walkKeys = null;
  walkStarted = false;
}
