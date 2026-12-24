/**
 * "Tell me when it opens" on a street project's card (I469, ours, 2026-12-24). Glitch told only the players standing on
 * the street when a phase opened (GSJS locations/inc_jobs.js jobs_announce_phase 828-836) and kept no such asks.
 *
 * Online the realtime server keeps a player's bells and rings them by its own phase clock (groddle-afternoon-server
 * project_bells.go has the rules); solo the save does, by the board's own readyAt (state.bells, js/street-jobs.js
 * normalizeStreetJobState), under the same rules: off until you turn it on, rings each time the project opens again,
 * off by itself once its last phase is open or it is done, at most BELLS_MAX.
 *
 * Pure: no DOM (js/ui/project-bell.js draws it, features/street-jobs-feature.js wires it).
 */

import { jobDef, jobStatus } from './street-jobs.js?v=6ee47fb4';

/** project_bells.go projectBellMax. */
export const BELLS_MAX = 20;

export const BELL_TEXT = Object.freeze({
  waiting: 'Tell me when it opens',
  running: 'Tell me when the next stage opens',
  online: 'In the game, or next time you sign in',
  solo: 'In the game, or next time you play',
  nextNeeds: 'Next stage needs',
  see: 'See the project',
  seeAll: 'See the projects',
  offline: 'You are not connected right now, so that switch stays as it was.',
  none: 'That project has nothing left to open.',
  full: (max = BELLS_MAX) => `You can have ${max} of these on at once. Turn one off first.`,
});

/** What a refused switch says ('' for one that took). */
export function bellRefusal(why, max = BELLS_MAX) {
  return why === 'full' ? BELL_TEXT.full(max) : why === 'none' ? BELL_TEXT.none : '';
}

/** How a solo project stands for a bell: { live, shut, phase, more } (project_bells.go bellCan). */
function look(state, catalog, jobId, now, opts) {
  const job = jobDef(catalog, jobId);
  const st = job ? jobStatus(state, catalog, jobId, now, opts) : null;
  const live = Boolean(st) && st.status !== 'done' && st.status !== 'built';
  const shut = live && (st.status === 'delayed' || st.status === 'cooldown');
  const phase = st?.phase || 0;
  return { live, shut, phase, more: live && (shut || phase < job.phases.length - 1) };
}

/** Solo: turn a project's bell on or off in the save. { ok, why } */
export function setBell(state, catalog, jobId, on, now = Date.now(), opts = {}) {
  const bells = { ...(state.bells || {}) };
  if (!on) delete bells[jobId];
  else if (!bells[jobId]) {
    const at = look(state, catalog, jobId, now, opts);
    if (!at.more) return { ok: false, why: 'none' };
    if (Object.keys(bells).length >= BELLS_MAX) return { ok: false, why: 'full' };
    bells[jobId] = { phase: at.phase, shut: at.shut };
  }
  state.bells = bells;
  return { ok: true, why: '' };
}

/**
 * Solo: which bells ring now (project_bells.go bellsCheck). Moves the save's bells on, so each opening is told once.
 * @returns {{ changed: boolean, opened: { job: string, phase: number, phases: number }[] }}
 */
export function ringBells(state, catalog, now = Date.now(), opts = {}) {
  const opened = [];
  let changed = false;
  for (const [jobId, bell] of Object.entries(state.bells || {})) {
    const at = look(state, catalog, jobId, now, opts);
    if (!at.live) {
      delete state.bells[jobId];
      changed = true;
      continue;
    }
    if (at.shut === bell.shut && at.phase === bell.phase) continue;
    changed = true;
    if (!at.shut) opened.push({ job: jobId, phase: at.phase, phases: jobDef(catalog, jobId).phases.length });
    if (at.shut || at.more) state.bells[jobId] = { phase: at.phase, shut: at.shut };
    else delete state.bells[jobId];
  }
  return { changed, opened };
}

/** "Clean Up Doon Way: phase 2 of 2 is open now.", or one line for several. */
export function openedLine(rows, { away = false, name = (id) => id } = {}) {
  const list = (rows || []).filter((r) => r?.job);
  if (!list.length) return '';
  if (list.length === 1) {
    const [r] = list;
    const what = r.phases > 1 ? `${name(r.job)}: phase ${r.phase + 1} of ${r.phases}` : name(r.job);
    return away ? `${what} opened while you were away.` : `${what} is open now.`;
  }
  const names = list.slice(0, 3).map((r) => name(r.job));
  const rest = list.length - names.length;
  const said = rest ? `${names.join(', ')} and ${rest} more` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${list.length} projects ${away ? 'opened while you were away' : 'are open now'}: ${said}.`;
}

const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The line as the game's notice draws it (js/notify.js notice html), its button the way to the project. */
export function openedHtml(line, ids = []) {
  return `<span>${escapeHtml(line)}</span> <button type="button" class="pj-open" data-pj-open="${escapeHtml(ids.join(','))}">${ids.length > 1 ? BELL_TEXT.seeAll : BELL_TEXT.see}</button>`;
}
