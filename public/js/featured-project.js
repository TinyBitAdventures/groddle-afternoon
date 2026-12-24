/**
 * The featured street project (register G656, Austin 2026-11-11): "One featured street project at
 * a time, shown with the Feat and announced in Global. It might take many days before a project
 * is finished, so keep it until it's finished before opening the next one." Report #183:
 * with the whole world waiting to be rebuilt, projects get lost; Glitch ran one well-publicised
 * project at a time. Glitch had no featured-project screen (Tiny Speck chose which streets opened),
 * so the screen and its words are ours.
 *
 * Multiplayer only: the realtime server picks it and keeps it (groddle-afternoon-server
 * projects_featured.go, its rule in that file's header) and sends project_featured on every
 * project_sync and when it changes or moves. Solo has no shared world to rebuild together, so it
 * shows nothing.
 *
 * Pure: the message read into a plain object, and the words the bubble's line, the Feat panel's row, the
 * Projects panel and the giver's bubble show. features/street-jobs-feature.js draws them
 * (js/ui/featured-project.js).
 */

import { waitShort } from './opens-when.js?v=be99d655';
import { projectReachable } from './open-roads.js?v=47e24943';
import { inWords } from './hall-goals.js?v=e33a292f';
import { TOWER_RESTORES } from './apartment-tower-restore.js?v=f0ef2589';

export const FEATURED_TEXT = Object.freeze({
  tag: 'Featured',
  heading: 'Featured street project',
  copy: 'One street project at a time, for everyone to build together. It stays featured until it is built, and another stands in while it waits between phases.',
  open: 'See the project',
  toast: (label) => `New featured street project: ${label}.`,
  // G1140: a project waiting between phases steps aside; another stands in until its next phase opens.
  standIn: (label, back) => `Featured street project while ${back} waits for its next phase: ${label}.`,
  again: (label) => `The next phase of ${label} is open. It is the featured street project again.`,
  // #1195: back while its next phase still waits (nothing else open to stand in): when, not "open".
  againWaiting: (phase, label, when) => `${phase} of ${label} opens ${when}. It is the featured street project again.`,
  // #1195: that wait over, the phase is open (said once, if it is still the featured one).
  opened: (label) => `The next phase of ${label} is open.`,
  backIn: (back, mins) => `${back} is back in ${waitShort(mins)}`,
  // G1023: a street in its 30-minute post-build rest shows no board (Glitch inc_jobs.js 463-467).
  waiting: (mins) => `Opens in ${waitShort(mins)}`,
  needs: 'Needs',
  // G802: the skills its tool work needs, marked when you don't know one.
  skills: 'Skills',
  notLearned: 'not learned',
  // R11: nothing was left to build on foot, so the server featured one the subway reaches (needs papers).
  bySubway: 'by subway',
  // G805: the one-time hint under the street name bubble, the first time the line shows.
  hint: (label) => `This line is the featured street project, ${label}. Click it to see what it needs.`,
});

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const clean = (v, n = 64) => String(v ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, n);
const words = (v, n = 80) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

/** A tower restoration's job id -> its building ("apt-sabudana" -> "Sabudana Drama Towers"). */
const TOWER_BY_JOB = new Map(Object.values(TOWER_RESTORES).map((r) => [r.jobId, r.label]));

/**
 * The featured project's name: an apartment tower's restoration goes by its building, "Sabudana Drama
 * Towers", like its card in the Projects panel (js/apartment-tower-restore.js towerRestoreJob title); any
 * other project by its street (the server's label).
 */
export function featuredTitle(p) {
  // Lane upkeep (js/upkeep.js): a cleanup by its board's title, "Clean Up Alpine Vista".
  if (p?.kind === 'upkeep') return `Clean Up ${p.label || ''}`.trim();
  return TOWER_BY_JOB.get(p?.jobId) || p?.label || '';
}

/** The kinds the featured line knows: a street's build, its upgrade, or a cleanup (upkeep.go). */
const kindOf = (k) => (k === 'upgrade' || k === 'upkeep' ? k : 'street');

/**
 * project_featured into { jobId, kind, street, board, label, hub, boardLabel, phase, phases, perc,
 * percent, since, by, readyAt, resting, subway, back, row } in this page's clock, or null when nothing is featured.
 * `back` (G1140): { jobId, label, kind, readyAt } of the featured project waiting between phases while
 * this one stands in (the server features it again when its next phase opens), else null.
 * `row` is the server's row as it came (street-jobs-mp.js rowFromServer reads it). `resting`: readyAt
 * is the board street's post-build rest ending (G1023), not the next phase opening. `subway`: its
 * board is reached only by subway (the server's fallback when no project is left on foot, R11).
 * @param {object} msg
 * @param {number} offset server ms minus this page's ms
 */
export function featuredFromServer(msg, offset = 0) {
  const jobId = clean(msg?.job, 16);
  if (!jobId) return null;
  const local = (t) => (whole(t) ? whole(t) - offset : 0);
  const phases = Math.max(1, whole(msg.phases));
  return {
    jobId,
    kind: kindOf(msg.kind),
    street: clean(msg.street),
    board: clean(msg.board),
    label: words(msg.label) || jobId,
    hub: words(msg.hub),
    boardLabel: words(msg.boardLabel),
    phase: Math.min(phases - 1, whole(msg.phase)),
    phases,
    perc: Math.max(0, Math.min(1, Number(msg.perc) || 0)),
    percent: Math.min(100, whole(msg.percent)),
    since: local(msg.since),
    by: msg.by === 'admin' ? 'admin' : 'auto',
    readyAt: local(msg.ready),
    resting: msg.rest === true && whole(msg.ready) > 0,
    subway: msg.subway === true,
    back: msg.back && typeof msg.back === 'object' && clean(msg.back.job, 16)
      ? { jobId: clean(msg.back.job, 16), label: words(msg.back.label) || clean(msg.back.job, 16), kind: kindOf(msg.back.kind), readyAt: local(msg.back.ready) }
      : null,
    row: msg.row && typeof msg.row === 'object' ? msg.row : null,
  };
}

/**
 * Report #780: may the featured card show `f`? Only when its board (the server's `board`, or any
 * street offering the job, `offer`; an upgrade's own street) stands in `reach`, the open world as
 * this page works it out (with the subway when the server said "by subway"). Since #780 the server
 * features no project out of reach (an administrator's choice gives way to the first step on its
 * road); this keeps the page from showing one that ever arrives. `reach` null (the roads still
 * loading) trusts the server.
 * @param {object|null} f featuredFromServer's answer
 * @param {object|null} job the catalog's job (kind, street)
 * @param {string[]} offer the streets whose board offers it
 * @param {Set<string>|null} reach G tsids
 */
export function featuredInReach(f, job, offer = [], reach = null) {
  if (!f) return false;
  if (!reach) return true;
  const kind = job?.kind || f.kind;
  // Lane upkeep: a cleanup is on its own street, as an upgrade is.
  if (kind === 'upgrade' || kind === 'upkeep') return projectReachable({ kind: 'upgrade', street: job?.street || f.street }, [], reach);
  return projectReachable({ kind: 'street' }, [f.board, ...offer].filter(Boolean), reach);
}

/** Did the featured project itself change (not only its progress)? */
export function featuredChanged(prev, next) {
  return (prev?.jobId || '') !== (next?.jobId || '');
}

/**
 * The toast when the featured project changes (G1140): a stand-in for one waiting between phases
 * says so, the waiting one coming back says that, any other change is a new featured project.
 * #1195: the waiting one comes back early too, when its stand-in is built and nothing else is open
 * (projects_featured.go): while its "ready" is ahead the toast says when its next phase opens
 * ("Phase 3 of Ex Lane opens in 2 hours", hall-goals.js inWords), and "open" only once it is
 * (featuredOpenedToast then says so).
 */
export function featuredToast(prev, next, now = Date.now()) {
  if (!next) return '';
  if (next.back) return FEATURED_TEXT.standIn(featuredTitle(next), featuredName(next.back));
  if (prev?.back && prev.back.jobId === next.jobId) {
    if (featuredWaitMins(next, now)) return FEATURED_TEXT.againWaiting(featuredPhaseName(next), featuredName(next, true), inWords(next.readyAt - now));
    return FEATURED_TEXT.again(featuredName(next, true));
  }
  return FEATURED_TEXT.toast(featuredTitle(next));
}

/** "Phase 3" (the one that opens next), or "The next phase" for a project of one phase. */
function featuredPhaseName(f) {
  return f.phases > 1 ? `Phase ${f.phase + 1}` : 'The next phase';
}

/**
 * #1195: the toast when the wait a "opens in" toast named is over: `f` is still the featured
 * project (same job) and open now; '' otherwise (another one featured, or still waiting).
 */
export function featuredOpenedToast(told, f, now = Date.now()) {
  if (!told || !f || told.jobId !== f.jobId || featuredWaitMins(f, now)) return '';
  return FEATURED_TEXT.opened(featuredName(f, true));
}

/** A project by name mid-sentence: "Ex Lane", "the upgrade of Grand Mile", "the restoration of Sabudana Drama Towers". */
function featuredName(p, lower = true) {
  const the = lower ? 'the' : 'The';
  if (TOWER_BY_JOB.has(p.jobId)) return `${the} restoration of ${featuredTitle(p)}`;
  if (p.kind === 'upkeep') return `${the} cleanup of ${p.label}`;
  return p.kind === 'upgrade' ? `${the} upgrade of ${p.label}` : p.label;
}

/** Whole minutes until it opens (at least 1), or 0 when it is open. */
export function featuredWaitMins(f, now = Date.now()) {
  return f?.readyAt > now ? Math.max(1, Math.ceil((f.readyAt - now) / 60000)) : 0;
}

/**
 * The bubble line's tooltip (and the phone Menu row): "Featured: Lowland Slough · 25%", or while its
 * board street rests after a build (G1023) "Featured: Lowland Slough · opens in 12 min".
 */
export function featuredPillText(f, now = Date.now()) {
  if (!f) return '';
  // #1776: waiting between phases too, so the line says it is closed before you go.
  const mins = featuredWaitMins(f, now);
  return `${FEATURED_TEXT.tag}: ${featuredTitle(f)} · ${mins ? FEATURED_TEXT.waiting(mins).toLowerCase() : `${f.percent}%`}`;
}

/** How it stands: "Phase 2 of 3 · 40% built", "Phase 2 of 3 opens in 12 min", or (resting) "Opens in 12 min". */
export function featuredStatus(f, now = Date.now()) {
  if (!f) return '';
  const phase = f.phases > 1 ? `Phase ${f.phase + 1} of ${f.phases}` : '';
  const mins = featuredWaitMins(f, now);
  if (mins && f.resting) return FEATURED_TEXT.waiting(mins);
  if (mins) {
    return `${phase || 'The next phase'} opens in ${waitShort(mins)}`;
  }
  // G1140: standing in for the featured project waiting between phases, and when that one is back.
  const backMins = f.back ? featuredWaitMins(f.back, now) : 0;
  const back = backMins ? FEATURED_TEXT.backIn(featuredName(f.back, false), backMins) : '';
  return [phase, `${f.percent}% built`, back].filter(Boolean).join(' · ');
}

/**
 * Where it is: "A new street in Groddle Forest, from Hechey Track", "An upgrade of Grand Mile, Groddle
 * Forest", and ", by subway" when only the subway reaches it.
 */
export function featuredWhere(f) {
  if (!f) return '';
  const by = f.subway ? `, ${FEATURED_TEXT.bySubway}` : '';
  if (TOWER_BY_JOB.has(f.jobId)) return `An apartment tower${f.hub ? ` in ${f.hub}` : ''}, on ${f.label}${by}`;
  if (f.kind === 'upkeep') return `A cleanup${f.hub ? ` in ${f.hub}` : ''}${by}`;
  if (f.kind === 'upgrade') return `An upgrade of ${f.label}${f.hub ? `, ${f.hub}` : ''}${by}`;
  const from = f.boardLabel ? `, from ${f.boardLabel}` : '';
  return `A new street${f.hub ? ` in ${f.hub}` : ''}${from}${by}`;
}

/** The line's and the row's accessible name. */
export function featuredLabel(f, now = Date.now()) {
  if (!f) return '';
  return `${FEATURED_TEXT.heading}: ${featuredTitle(f)}. ${featuredWhere(f)}. ${featuredStatus(f, now)}.`;
}

/**
 * Ticket 240: what is left, in one line, so a player can tell before travelling whether they can
 * help: the first need of the phase you can do now ("Needs: Clear with a Pick (Mining IV) · 7
 * units, and 2 more"). `entry` is the Projects panel's entry for it (js/projects-tracker.js
 * projectEntry: needs with their needLine words). '' when it is not known or nothing is left.
 * G802: then the skills the phase's tool work needs, its later steps too, with the ones you don't
 * know marked (featuredSkillsLine).
 */
export function featuredNeedsLine(entry) {
  if (!entry || entry.known === false || entry.finished) return '';
  const open = (entry.needs || []).filter((n) => n.open && n.text);
  if (!open.length) return '';
  const more = open.length - 1;
  const skills = featuredSkillsLine(entry);
  return `${FEATURED_TEXT.needs}: ${open[0].text}${more ? `, and ${more} more` : ''}${skills ? `. ${skills}` : ''}`;
}

/**
 * G802 (players gathered a phase's items, then found they lacked its skill): "Skills: Mining IV,
 * Piety (not learned)", each skill the phase's work still asks for once, '' for none.
 */
export function featuredSkillsLine(entry) {
  const seen = new Map();
  for (const n of entry?.needs || []) {
    if (n.type !== 'work' || !n.skill || seen.has(n.skill)) continue;
    seen.set(n.skill, `${n.skillName || n.skill}${n.skillMissing ? ` (${FEATURED_TEXT.notLearned})` : ''}`);
  }
  return seen.size ? `${FEATURED_TEXT.skills}: ${[...seen.values()].join(', ')}` : '';
}


/**
 * G1206: the start card's street project tile. The realtime session starts only after Start, so the
 * card shows the featured project as this browser last saw it ({ jobId, label, kind, hub, boardLabel,
 * subway, percent, at }), kept on every project_featured, cleared when nothing is featured. One a
 * week old or more is not shown (FEATURED_MEMO_MAX_MS).
 */
export const FEATURED_MEMO_KEY = 'groddle.featured.last';
export const FEATURED_MEMO_MAX_MS = 7 * 24 * 3600 * 1000;

/** The featured project, cut to what the card shows. null for nothing featured. */
export function featuredMemo(f, now = Date.now()) {
  if (!f?.jobId) return null;
  return { jobId: f.jobId, label: f.label, kind: f.kind, hub: f.hub, boardLabel: f.boardLabel, subway: f.subway === true, percent: f.percent, at: whole(now) };
}

/** Keep (or with null, forget) the last featured project. A browser that keeps nothing keeps nothing. */
export function writeFeaturedMemo(storage, f, now = Date.now()) {
  try {
    const memo = featuredMemo(f, now);
    if (memo) storage?.setItem(FEATURED_MEMO_KEY, JSON.stringify(memo));
    else storage?.removeItem(FEATURED_MEMO_KEY);
  } catch {
    /* storage refused */
  }
}

/** The last featured project this browser saw, cleaned, or null (none, unreadable or a week old). */
export function readFeaturedMemo(storage, now = Date.now()) {
  let raw = null;
  try {
    raw = JSON.parse(storage?.getItem(FEATURED_MEMO_KEY) || 'null');
  } catch {
    return null;
  }
  const jobId = clean(raw?.jobId, 16);
  const at = whole(raw?.at);
  if (!jobId || !at || now - at >= FEATURED_MEMO_MAX_MS) return null;
  return {
    jobId,
    label: words(raw.label) || jobId,
    kind: kindOf(raw.kind),
    hub: words(raw.hub),
    boardLabel: words(raw.boardLabel),
    subway: raw.subway === true,
    percent: Math.min(100, whole(raw.percent)),
    at,
  };
}
