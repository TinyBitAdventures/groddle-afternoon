/**
 * Street projects in multiplayer (G346): the pure half of the shared Job
 * Board. The realtime server (groddle-afternoon-server projects.go, its
 * header lists the messages and the source rules) owns every street-building
 * and street-upgrade project; the Groddle site's ledger takes each item and
 * currant contribution out before it counts and puts each phase reward's
 * currants and items in (src/LedgerProject.php). This turns the server's
 * rows into the board's (js/street-jobs.js) state, keeps the ids a save has
 * applied, and words the shared bits. features/street-jobs-feature.js uses
 * it only when engine.mode is 'multiplayer'; solo never loads a line of it
 * into its state.
 */

import { phaseBaseCost } from './street-jobs.js?v=3b80f664';
import { UNNAMED_PLAYER } from './player-names.js?v=f9b78094';
import { hallFeatures } from './group-hall-lot.js?v=69600f67';
import { hallUpgradeJobs } from './group-hall-upgrades.js?v=39c307d6';

/** items/include/jobs.js getJobLeaderboard: the top ten. */
export const LEADERBOARD_SIZE = 10;

/** Ids a save remembers as applied (the site's LedgerMath::PROJECT_APPLIED_KEEP). */
export const APPLIED_KEEP = 64;

/** Words the multiplayer board adds (the refusals come from the server). */
export const MP_TEXT = Object.freeze({
  offline: 'You are not connected right now, so the project cannot take that.',
  /** #904/#906: the save did not land, so the give was not sent. */
  unsaved: 'Your game could not save just now, so the project did not take that yet. Try again in a moment.',
  offlineWork: 'You are not connected right now, so your work on the project stopped.',
  counting: 'Counting your contribution...',
  // #502: a give with no answer before the wait ran out (ours).
  noAnswer: "The street didn't answer that contribution yet. If it counts, it leaves your pack.",
  lostWork: 'The project stopped hearing your work.',
  note: 'Amounts are 1/50 of the original totals, shared by everyone on this street.',
  winner: 'As one of the top contributors you also earned the performance rewards.',
  notWinner: 'The top contributors also earned the performance rewards.',
});

/**
 * A contribution after the save has landed (#105). The site weighs a give
 * against the character's ledger, which learns the pack from save writes
 * (LedgerProject.php refuses what it lacks, and projects.go answers
 * "That item doesn't exist."). Something made with the window open, like
 * Barnacle Talc crushed a moment ago, is not in the ledger until the next
 * write, so the save is written first and the give sent after it, as
 * trades, auctions and drops already do. `still()` is false when the give
 * was given up meanwhile; a write that threw still sends (the ledger may hold
 * the stack from earlier). Resolves to what send() answered, or false.
 *
 * #904/#906: a save that did not land (persist() resolved false: savedThrough gave up, offline or
 * a write that never answered) sends nothing when the caller passes `unsaved`: it is called
 * instead, so the board says the game could not save yet and to try again (as a garden or a trade
 * does). Before, a write that never answered held the give for good and nothing happened.
 */
export async function giveAfterSave({ persist, send, still = () => true, unsaved = null }) {
  let saved = true;
  try {
    saved = (await persist()) !== false;
  } catch {
    // The give goes on: the server and the ledger have the last word.
  }
  if (!still()) return false;
  if (!saved && typeof unsaved === 'function') {
    unsaved();
    return false;
  }
  return Boolean(send());
}

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const clean = (value) => String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

/** Is this one of the projects the server shares (a street's build or upgrade, a group hall)? Homes' restorations stay per player. */
export function isSharedJob(catalog, jobId) {
  const job = catalog?.jobs?.[jobId];
  const kind = job?.kind;
  // HOMES3: a home restoration is shared once it has the realtime server's id (projects.go kind "restore").
  // G1375: a seasonal project (the Glitchmas Tree, glitchmas_tree.go kind "season") is the server's too.
  // Lane upkeep: a cleanup (upkeep.go kind "upkeep") is the server's, run for everyone.
  return kind === 'street' || kind === 'upgrade' || kind === 'hall' || kind === 'hallup' || kind === 'season' || kind === 'upkeep' || (kind === 'restore' && typeof job.wire === 'string' && job.wire !== '');
}

/*
 * Group halls (G331, the server's group_halls.go): the catalog's `halls`
 * (build-street-jobs.mjs) join the board in multiplayer only. A hall takes
 * nothing until someone claims it for one of their groups (quest.js
 * claimJob 1297-1338), the claimed phase has a clock (onJobTimeout
 * 1356-1380), and the finished hall is the group's (doJobEffects 1831-1863).
 */

/** Words for the hall's board: the client's where it has them (file:line), else ours. */
export const HALL_TEXT = Object.freeze({
  kicker: 'Group Hall',
  claim: 'Claim this project!', // JobIntroUI.as:37
  need: 'You\'ll need the following thing:', // JobIntroUI.as:252
  // JobDialog.as:802-803 (duration 180 minutes: "3 hours").
  confirm: (minutes) => `Would you like to claim this project? I'll go ahead and give you ${hoursText(minutes)} to finish it up. Can you hack it?`,
  yes: 'Yes, I can!', // JobDialog.as:805
  no: 'Never mind', // JobDialog.as:806
  claimedBy: (group) => `Claimed by ${group}`, // JobIntroUI.as:326
  noGroup: 'Claiming takes a group: make or join one in Menu, Groups.', // ours (JobIntroUI.as:410-413 needs one)
  pickGroup: 'For which group?', // ours
  claiming: 'Someone is claiming this project right now.', // ours (the server's word)
  locked: 'Opens once a group claims this project.', // ours
  shucks: 'Aw, shucks', // quest.js:1367
  paid: (n) => `You paid ${n.toLocaleString()} currants to claim the project.`, // ours
  owned: (group) => `Finished. This Group Hall belongs to ${group}.`, // ours (quest.js:1849-1861)
  // G1301 (#696, Austin 2026-11-25): plain about the street. Glitch opened the hall's own street
  // to its members (quest.js:1844-1859); that street is not in the archive, so it comes later.
  noStreet: 'Its street will open in a later update.', // ours
  built: (group, street) => `${group} owns the Group Hall${street ? ` on ${street}` : ''}! Its street will open in a later update.`, // ours
  // G1312: a hall whose street is built (group-hall-lot.js hallStreetOpen). Ours. Lane hallobby: the lot's
  // building leads straight into the hall (its Hall Room), so its sub line says so.
  openStreet: 'Its members go in here, straight into the Hall Room.',
  aboutGroup: (group) => `About ${group} (Groups)`,
  // hallux idea: the open house's time left, on the lot's sign.
  openHouseLeft: (min) => `Open house: everyone may go in for ${min} more ${min === 1 ? 'minute' : 'minutes'}`,
  builtOpen: (group, street) => `${group} owns the Group Hall on ${street}! Its members can go in from the lot.`,
  finishedOpen: (group, street) => `The Group Hall belongs to ${group} now. Its members can go in from its lot on ${street}.`,
  // G1301: the finish dialog's page about the hall (ours).
  finished: (group, street) => `The Group Hall belongs to ${group} now. Its street will open in a later update.${street ? ` Until then, its lot on ${street} and Menu > Groups show whose hall it is.` : ''}`,
  // #502: your own claim while the street asks the site (ours; JobDialog.as closes on "Yes, I can!" and waits).
  yourClaim: 'Claiming this hall for your group... the street is checking with the ledger.',
  // #502: no answer before the wait ran out (ours).
  noAnswer: "The street didn't answer your claim. Try again in a moment.",
  // hallux #9: the lot while a group builds it (ours): the bubble and the sign name the group.
  beingBuilt: (group, pct) => `Being built by ${group}: ${pct}%`,
  buildingName: (group) => `${group}'s Group Hall (being built)`,
  // hallux: the next phase's wait in the hall box, and the hall's awards' headings (ours).
  opensIn: (phase, m) => `Phase ${phase} opens in ${m} minute${m === 1 ? '' : 's'}.`,
  awardPhase: 'Project Phase Complete!',
  awardDone: 'Group Hall Built!',
  // hallux #6: the claim's last half hour, on the lot for everyone (ours).
  minutesLeft: (m) => `${m} minute${m === 1 ? '' : 's'} left!`,
});

/**
 * hallux (the claim window, findings #5 and the phase 2 warning): what a claim gets, its clock, what
 * phase 2 asks, and the skills the tool work needs, each marked when nobody in the group who is online
 * knows it. Ours.
 */
export const HALL_CLAIM_TEXT = Object.freeze({
  get: "What you get: your group's own hall street, with a Community Machine Room (its machines sometimes make a bonus Fuel Cell or Urth Block) and a Hall Room to decorate. Later the group can add a garden and a mining area.",
  // hallrules (Austin 2026-12-08): what was put in comes back by mail when the clock runs out.
  clock: (minutes, phases) => `Phase 1 must be finished within ${hoursText(minutes)} of the claim. If it isn't, the project starts over and everything put in, the claim's currants too, goes back by mail.${phases > 1 ? ' The phases after it have no clock.' : ''}`,
  // hallux: each lot's phase 2 asks its own things (cooked food on most, crops and blocks on some), named as they are.
  phase2: (items, tools) => `Phase 2 asks for ${items}${tools ? `, and work with ${tools}` : ''}. Line those up before you claim.`,
  skills: 'The tool work needs these skills:',
  checking: 'checking who is online...',
  someone: 'someone online knows it',
  nobody: (group) => `nobody in ${group} who is online knows it`,
});

/**
 * Every skill a hall's tool work needs, once each, in phase order: [{ skill, phase (1-based), tools }].
 * `reqsOf(i)` is phase i's requirements (street-jobs.js phaseRequirements).
 */
export function hallWorkSkills(reqsOf, phases) {
  const out = [];
  for (let i = 0; i < phases; i++) {
    for (const r of reqsOf(i) || []) {
      if (r.type !== 'work' || !r.skill) continue;
      const tools = r.classIds?.length ? r.classIds : [r.classId].filter(Boolean);
      const had = out.find((o) => o.skill === r.skill);
      if (had) {
        for (const t of tools) if (!had.tools.includes(t)) had.tools.push(t);
      } else out.push({ skill: r.skill, phase: i + 1, tools: [...tools] });
    }
  }
  return out;
}

/** The items and tools a hall's phase asks for ({ items, tools } of class ids, once each). */
export function hallPhaseAsks(reqs) {
  const items = [];
  const tools = [];
  for (const r of reqs || []) {
    if (r.type === 'item' && r.classId && !items.includes(r.classId)) items.push(r.classId);
    if (r.type === 'work') for (const t of r.classIds?.length ? r.classIds.slice(0, 1) : [r.classId].filter(Boolean)) if (!tools.includes(t)) tools.push(t);
  }
  return { items, tools };
}

/** hallux #6: the lot shows the claim's clock in its last 30 minutes (ms). */
export const HALL_LAST_CALL_MS = 30 * 60 * 1000;

/**
 * hallux #9 and #6: the lot's bubble while a group builds its hall: "Being built by <group>: N%" (N the
 * whole build, every phase), and in the claim's last 30 minutes how many are left. `view` is the
 * project bubble's (job-indicator.js jobIndicatorView); null or a hall nobody claimed keeps it.
 */
export function lotClaimView(view, hall, progress, now = Date.now()) {
  if (!view || !hall?.claimed || hall.owned || !hall.group?.name) return view;
  const pct = Math.floor(Math.min(1, Math.max(0, Number(progress) || 0)) * 100);
  const main = [HALL_TEXT.beingBuilt(hall.group.name, pct)];
  const left = hall.until ? hall.until - now : 0;
  if (left > 0 && left <= HALL_LAST_CALL_MS) main.push(HALL_TEXT.minutesLeft(Math.max(1, Math.ceil(left / 60000))));
  const out = { ...view, kind: 'progress', main, alt: '', percent: Math.min(1, Math.max(0, Number(progress) || 0)), clickable: true };
  out.key = `${out.kind}|${out.main.join('|')}||${out.percent}|${out.featured ? 'f' : ''}`;
  return out;
}

/*
 * #502: every refusal a hall claim can meet, in the hall box's words. The
 * server sends text, not a code (group_halls.go claim 173-235 refuses
 * itself; claimed 291-309 words the site's `why` from LedgerHall.php
 * claim: member, owns, currants, anything else "Could not claim"). The
 * keys are the server's projectText* strings as sent; tests/
 * street-jobs-claim-refusal.test.js checks them against the server.
 */
export const HALL_REFUSALS = Object.freeze({
  // LedgerHall.php owns(): a group with a built hall (group.hasPol, quest.js:1325).
  'That group already owns a group hall.': 'Your group already has a hall. A group can own only one.',
  // LedgerHall.php: not a member of the group named.
  "You're not in that group": "You're not in that group, so you can't claim the hall for it. Pick one of your own groups.",
  // LedgerHall.php: the ledger does not hold the claim's currants.
  "You don't have enough currants to claim this project.": "You don't have enough currants to claim this hall. Nothing was taken.",
  'Could not claim': 'The claim did not go through. Try again in a moment.',
  'Someone has already claimed this project.': 'Another group claimed this hall first.',
  'Someone is claiming this project right now.': 'Someone else is claiming this hall right now. Look again in a moment.',
  'This project is finished.': 'This hall is already built.',
  'Your last contribution is still being counted.': 'Your last claim is still being counted. Wait a moment, then look again.',
  'Street projects are not set up on this server.': 'Group halls are not set up on this server.',
  'The project could not take that just now. Try again in a moment.': 'The street could not take your claim just now. Try again in a moment.',
  'You need to be at the project board to do that.': 'Stand at the project board to claim this hall.',
  'There is no such project here.': 'This street has no hall to claim.',
  'This project is not one you can claim.': 'This project is not one you can claim.',
});

/** #502: a claim refusal from the server, in plain words for the hall box (an unknown one as it came). */
export function hallRefusalText(message) {
  const m = String(message || '').replace(/<[^>]*>/g, '').trim();
  return HALL_REFUSALS[m] || m || HALL_REFUSALS['Could not claim'];
}

/**
 * #502: which pending ask a project refusal answers. The server's error
 * frame names no job (projects.go refuse), so it goes to what is waiting:
 * a give when one is (its refusals are the give's), else a claim.
 * Returns { kind: 'give' | 'claim', job } or null when nothing waits.
 */
export function refusalFor({ giving = null, claiming = null } = {}) {
  if (giving?.job) return { kind: 'give', job: giving.job };
  if (claiming?.job) return { kind: 'claim', job: claiming.job };
  return null;
}

/**
 * #502: what the hall box says about your own claim: pending while it is
 * yours and waiting, else the last note for this job (a refusal or the
 * street's silence), else nothing.
 */
export function hallClaimNote({ jobId, claiming = null, note = null } = {}) {
  if (claiming?.job === jobId) return { kind: 'pending', text: HALL_TEXT.yourClaim };
  if (note?.job === jobId && note.kind === 'claim' && note.text) return { kind: 'refused', text: note.text };
  return null;
}

/** "3 hours", "90 minutes" (StringUtil.formatTime of duration*60). */
export function hoursText(minutes) {
  const m = whole(minutes);
  if (m && m % 60 === 0) return `${m / 60} hour${m === 60 ? '' : 's'}`;
  return `${m} minute${m === 1 ? '' : 's'}`;
}

/**
 * The catalog's group halls onto its board (multiplayer only; idempotent), and each built hall's
 * upgrade projects onto its own street (js/group-hall-upgrades.js, kind 'hallup', ours).
 */
export function mergeHalls(catalog) {
  const halls = catalog?.halls;
  if (!halls?.jobs) return false;
  const add = (id, job) => {
    if (job.blockers?.length) return;
    catalog.jobs[id] = job;
    for (const tsid of job.connecting || []) {
      const list = (catalog.byStreet[tsid] ||= []);
      if (!list.includes(id)) list.push(id);
    }
  };
  let grew = false;
  if (!catalog._hallsMerged) {
    for (const [id, def] of Object.entries(halls.classes || {})) if (!catalog.classes[id]) catalog.classes[id] = def;
    for (const [id, job] of Object.entries(halls.jobs)) add(id, job);
    catalog._hallsMerged = true;
    grew = true;
  }
  // The upgrades only while the hall work is on (js/group-hall-lot.js HALL_FEATURES: the server's kill
  // switch). Online that is the server's hello, which comes after the catalog: this merges them then
  // (the project_world answer and every arrival call it again), not only at the catalog's first load.
  if (hallFeatures() && !catalog._hallUpgradesMerged) {
    for (const [id, job] of Object.entries(hallUpgradeJobs())) if (job.phases.every((p) => catalog.classes[p.classTsid])) add(id, job);
    catalog._hallUpgradesMerged = true;
    grew = true;
  }
  if (grew) Object.defineProperty(catalog, '_boardsVersion', { value: (catalog._boardsVersion || 0) + 1, enumerable: false, writable: true, configurable: true });
  return grew;
}

/** A hall row's claim as the server sent it (group_halls.go hallJSON), checked. */
export function hallFromServer(h, offset = 0) {
  if (!h || typeof h !== 'object') return null;
  const who = (o) => ({ id: whole(o?.id), name: String(o?.name || '').slice(0, 40) });
  return {
    claim: whole(h.claim),
    minutes: whole(h.minutes),
    claimed: h.claimed === true,
    claiming: h.claiming === true,
    owned: h.owned === true,
    until: localTime(h.until, offset),
    by: h.by ? who(h.by) : null,
    group: h.group ? who(h.group) : null,
    // hallrules: a hall whose group has no members left (since orphan), its lot free at frees.
    ...(whole(h.orphan) > 0 ? { orphan: localTime(h.orphan, offset), frees: localTime(h.frees, offset) } : {}),
  };
}


/** "2 hours 5 minutes left to finish this phase" (JobDialog.as showTimerAndTitle). */
export function hallClock(hall, now = Date.now()) {
  if (!hall?.claimed || !hall.until) return '';
  const left = Math.max(0, Math.ceil((hall.until - now) / 60000));
  const h = Math.floor(left / 60);
  const m = left % 60;
  const parts = [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m || !h ? `${m} minute${m === 1 ? '' : 's'}` : ''].filter(Boolean);
  return `${parts.join(' ')} left to finish this phase.`;
}

/** A server time (ms) on this page's clock: offset is server now minus local now. */
export const localTime = (t, offset) => (whole(t) ? whole(t) - (Number(offset) || 0) : 0);

/** The server's row (projects.go rowJSON) as the board's row (street-jobs.js cleanRow), plus the shared extras. */
export function rowFromServer(row, offset = 0) {
  const counts = (o) => {
    const out = {};
    for (const [k, n] of Object.entries(o && typeof o === 'object' ? o : {})) if (clean(k)) out[clean(k)] = whole(n);
    return out;
  };
  const cap = counts(row?.cap);
  const hasCap = Object.keys(cap).length > 0;
  return {
    phase: whole(row?.phase),
    got: counts(row?.got),
    mine: counts(row?.mine),
    hired: {},
    startedAt: localTime(row?.started, offset),
    readyAt: localTime(row?.ready, offset),
    doneAt: localTime(row?.done, offset),
    option: row?.option ? clean(row.option) : null,
    held: counts(row?.held),
    votes: counts(row?.votes),
    top: (Array.isArray(row?.top) ? row.top : []).slice(0, LEADERBOARD_SIZE).map((c) => ({ id: whole(c?.id), name: String(c?.name || UNNAMED_PLAYER).slice(0, 40), cost: whole(c?.cost) })),
    me: row?.me && typeof row.me === 'object' ? { position: whole(row.me.position), cost: whole(row.me.cost) } : null,
    count: whole(row?.count),
    ...(hasCap ? { cap, capLeft: counts(row?.capLeft), capLiftsAt: localTime(row?.capLiftsAt, offset) } : {}),
    ...(row?.hall ? { hall: hallFromServer(row.hall, offset) } : {}),
    // A hall upgrade (projects.go kind hallup): started by the group's administrator or an officer (stage 1, Austin 2026-12-07).
    ...(typeof row?.begun === 'boolean' ? { begun: row.begun } : {}),
  };
}

/**
 * #1776: overlay a player's own share and active phase cap (from project_mine / project_street /
 * project_state) onto a broadcast row (project_featured, which carries nobody's personal state).
 * Cap fields apply only while both rows describe the same phase.
 */
export function mergePersonalRow(shared, own) {
  if (!shared) return own || null;
  const samePhase = Boolean(own && whole(own.phase) === whole(shared.phase));
  const hasCap = samePhase && Boolean(own.cap && Object.keys(own.cap).length > 0);
  return {
    ...shared,
    mine: own?.mine || {},
    ...(hasCap ? { cap: own.cap, capLeft: own.capLeft || {}, capLiftsAt: whole(own.capLiftsAt) } : {}),
  };
}

/**
 * Call #4: active per-player share cap for one requirement in the current phase, or null when no cap
 * applies (uncapped project, small requirement, or the 12-hour window has elapsed).
 * @returns {{ cap: number, capLeft: number, capLiftsAt: number } | null}
 */
export function reqCapInfo(row, reqId, now = Date.now()) {
  if (!row?.cap || !reqId || !(reqId in row.cap)) return null;
  const cap = whole(row.cap[reqId]);
  if (cap <= 0) return null;
  const capLiftsAt = whole(row.capLiftsAt);
  if (capLiftsAt > 0 && now >= capLiftsAt) return null;
  const capLeft = row.capLeft && reqId in row.capLeft ? whole(row.capLeft[reqId]) : cap;
  return { cap, capLeft: Math.min(cap, capLeft), capLiftsAt };
}

/** Plain-English time remaining until a phase share cap lifts (no em-dashes or en-dashes). */
export function capLiftWaitText(liftsAt, now = Date.now()) {
  const ms = Math.max(0, Number(liftsAt || 0) - now);
  if (ms <= 60_000) return '1 minute';
  if (ms < 3_600_000) {
    const mins = Math.ceil(ms / 60_000);
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  const hours = Math.ceil(ms / 3_600_000);
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/**
 * Friendly hint line for a requirement with an active per-player phase share cap.
 * Shows remaining share when capLeft > 0, or when the limit lifts when capLeft === 0.
 */
export function reqCapHint(info, now = Date.now()) {
  if (!info || !(info.cap > 0)) return '';
  if (info.capLeft <= 0) {
    if (info.capLiftsAt > now) {
      return `You have reached your share for this phase so others can join in. Limit lifts in ${capLiftWaitText(info.capLiftsAt, now)}.`;
    }
    return 'You have reached your share for this phase so others can join in.';
  }
  return `Your share this phase: ${info.capLeft.toLocaleString('en-US')} of ${info.cap.toLocaleString('en-US')} left.`;
}

/**
 * #1568: a finished upgrade's top 3 as the world list sends them (projects.go upgradeLeaders: name and
 * base cost, no id), kept on the row as `lead` for the loading card until the street's own row comes.
 * Austin 2026-12-19, Explainer dec-19-afternoon-check call 4 (A); GSJS location.js 3201-3229.
 */
export function leadFromServer(top) {
  return (Array.isArray(top) ? top : [])
    .filter((c) => c && typeof c.name === 'string' && c.name && whole(c.cost) > 0)
    .slice(0, 3)
    .map((c) => ({ name: c.name.slice(0, 40), cost: whole(c.cost) }));
}

/** project_world / project_built: finished projects and resting streets into the board's state. */
export function applyWorld(state, catalog, { built = {}, rest = {} } = {}, offset = 0) {
  let changed = false;
  for (const [jobId, b] of Object.entries(built || {})) {
    if (!isSharedJob(catalog, jobId)) continue;
    const row = state.jobs[jobId] || rowFromServer({}, offset);
    const at = localTime(b?.at, offset) || 1;
    if (row.doneAt !== at || row.option !== (b?.option ? clean(b.option) : row.option)) changed = true;
    row.doneAt = at;
    if (b?.option) row.option = clean(b.option);
    // #1568: an old server sends no top; the row then keeps whatever it had (the card falls back to the time).
    const lead = leadFromServer(b?.top);
    if (lead.length) row.lead = lead;
    state.jobs[jobId] = row;
  }
  for (const [tsid, at] of Object.entries(rest || {})) {
    if (!clean(tsid)) continue;
    const t = localTime(at, offset);
    if (state.streetDone[clean(tsid)] !== t) changed = true;
    state.streetDone[clean(tsid)] = t;
  }
  return changed;
}

/**
 * A character's save from before the shared board: a project it finished on
 * its own keeps its road open for it (grandfathered), and every shared row
 * goes (the server's rows replace them). Returns whether anything changed.
 */
export function migrateToShared(state, catalog) {
  let changed = false;
  for (const [jobId, row] of Object.entries(state.jobs || {})) {
    if (!isSharedJob(catalog, jobId)) continue;
    const job = catalog.jobs[jobId];
    if (row?.doneAt && job.kind === 'street' && job.street && !state.grandfathered.includes(job.street)) state.grandfathered.push(job.street);
    delete state.jobs[jobId];
    changed = true;
  }
  for (const tsid of Object.keys(state.streetDone || {})) {
    delete state.streetDone[tsid];
    changed = true;
  }
  return changed;
}

/** The saved slice in multiplayer: the player's own bits (no shared rows) and the applied ids. */
export function sharedSlice(state, catalog, lists) {
  const jobs = {};
  for (const [jobId, row] of Object.entries(state.jobs || {})) if (!isSharedJob(catalog, jobId)) jobs[jobId] = row;
  return {
    ...state,
    jobs,
    streetDone: {},
    applied: [...(lists?.applied || [])].slice(-APPLIED_KEEP),
    rewarded: [...(lists?.rewarded || [])].slice(-APPLIED_KEEP),
  };
}

/** The applied and rewarded id lists out of a saved slice. */
export function listsFrom(slice) {
  const list = (v) => [...new Set((Array.isArray(v) ? v : []).map((id) => String(id || '')).filter((id) => /^job-[gr]-[a-z0-9-]{1,34}$/.test(id)))].slice(-APPLIED_KEEP);
  return { applied: list(slice?.applied), rewarded: list(slice?.rewarded) };
}

export function remember(list, id) {
  if (!list.includes(id)) list.push(id);
  if (list.length > APPLIED_KEEP) list.splice(0, list.length - APPLIED_KEEP);
  return list;
}

/** The player's own count of distinct phases contributed to (the group_count badges), as street-jobs.js record does. */
/** The key markContributed records a phase under. */
export function contributedKey(jobId, classTsid) {
  return clean(`${jobId}-${classTsid}`);
}

export function markContributed(state, jobId, classTsid) {
  const key = contributedKey(jobId, classTsid);
  const newPhase = !state.phasesContributed.includes(key);
  if (newPhase) state.phasesContributed.push(key);
  return { newPhase, distinctPhases: state.phasesContributed.length };
}

/** "Ada 59%, Bo 41%": the phase's top contributors by their share of its total base cost. */
export function topLine(row, def, divisor) {
  const total = phaseBaseCost(def, divisor) || 1;
  const top = (row?.top || []).slice(0, 5);
  if (!top.length) return '';
  const more = whole(row?.count) > top.length ? ` and ${whole(row.count) - top.length} more` : '';
  return `${top.map((c) => `${c.name} ${Math.round((c.cost / total) * 10000) / 100}%`).join(', ')}${more}`;
}

/**
 * The job dialog's Leaderboard (items/include/jobs.js getJobLeaderboard 524-560, LeaderboardUI.as):
 * the current phase's top ten by base cost with each share of the phase's total to two decimals, and
 * your own place when you contributed (row.me, the server's; else found in the list).
 */
export function leaderboard(row, def, divisor, meId = 0) {
  const total = phaseBaseCost(def, divisor) || 1;
  const pct = (cost) => Math.round((whole(cost) / total) * 10000) / 100;
  const top = (row?.top || []).slice(0, LEADERBOARD_SIZE).map((c, i) => ({ position: i + 1, id: whole(c.id), name: c.name, contributions: pct(c.cost) }));
  let me = null;
  if (row?.me && whole(row.me.position) > 0) me = { position: whole(row.me.position), contributions: pct(row.me.cost) };
  else {
    const mine = top.find((t) => meId && t.id === meId);
    if (mine) me = { position: mine.position, contributions: mine.contributions };
  }
  return { top, me };
}

/**
 * #1568: the loading card's "Led by" for a finished upgrade (GSJS location.js 3201-3229: the top 3 of
 * getJobLeaderboard; LoadingLocationView.as 772-789). Online, the server's row keeps the last phase's
 * contributors once the job is done (projects.go); before that row arrives, the world list's top 3
 * (row.lead, applyWorld); solo, the player's own part of that phase. No contributors (a world-built
 * upgrade): none, never the viewer by default.
 */
export function upgradeLeadersOf(row, job, def, divisor, { shared = false, playerLabel = '' } = {}) {
  const phases = job?.phases || [];
  if (!row || !phases.length) return [];
  let board;
  if (shared) {
    board = leaderboard(row, def, divisor);
    // #1568 call 4: a first visit has no street row yet (project_street), only the world list's top 3.
    if (!board.top.length && row.lead?.length) board = leaderboard({ top: row.lead }, def, divisor);
  } else {
    const mine = whole(row.mine?.[phases[phases.length - 1]?.classTsid]);
    board = leaderboard(mine ? { top: [{ id: 1, name: playerLabel || 'You', cost: mine }] } : {}, def, divisor, 1);
  }
  return board.top.slice(0, 3).map(({ name, contributions }) => ({ name, contributions }));
}

/** The share of a phase this player put in, from its row's mine (per phase class). */
export function phaseShare(row, classTsid, def, divisor) {
  const total = phaseBaseCost(def, divisor);
  return total ? Math.min(1, whole(row?.mine?.[classTsid]) / total) : 0;
}

/**
 * What of a project_reward to apply: everything, unless the site already put
 * its currants and items into the stored save on a load (the id is applied
 * but this page never applied the reward), or it was all applied before.
 */
export function rewardPlan(msg, lists) {
  const id = String(msg?.id || '');
  if (lists.rewarded.includes(id)) return { skip: true };
  return { skip: false, ledger: !lists.applied.includes(id) };
}

/** A reward message's parts as payout() takes them; ledger false drops what the site already put in. */
export function rewardParts(msg, { ledger = true } = {}) {
  const r = msg?.rewards || {};
  const p = msg?.performance || {};
  const favor = (list) => (Array.isArray(list) ? list : []).filter((f) => f && f.giant && whole(f.points)).map((f) => ({ giant: String(f.giant), points: whole(f.points) }));
  return {
    rewards: { xp: whole(r.xp), currants: ledger ? whole(r.currants) : 0, mood: whole(r.mood), energy: whole(r.energy), favor: favor(r.favor) },
    performance: {
      xp: whole(p.xp),
      mood: whole(p.mood),
      energy: whole(p.energy),
      currants: ledger ? whole(p.currants) : 0,
      favor: favor(p.favor),
      items: ledger ? (Array.isArray(p.items) ? p.items : []).filter((it) => clean(it?.c) && whole(it?.n)).map((it) => ({ classTsid: clean(it.c), count: whole(it.n) })) : [],
    },
  };
}
