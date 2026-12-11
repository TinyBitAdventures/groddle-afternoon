/**
 * The group shrine in the solo hall demo (js/hall-demo.js, ?halldemo=): a stand-in for the realtime
 * server's shrine (group_hall_shrine.go) and the site's routes (src/HallShrine.php), in this page
 * only. Nothing is saved and nothing reaches a server.
 *
 *   &hallshrine=none (the default: no Giant yet) | vote (a vote open, two days left) | chosen (the
 *   Giant chosen, 400 favor) | blessing | emblem | bonus | blessing2 (that perk just unlocked)
 *   &hallgiant=<giant> (default cosma): the group's Giant (and the vote's leader)
 *   &hallstart=shrine stands you beside the shrine on the hall's street.
 */

import { hallDemo } from './hall-demo.js?v=7e4baaaa';
import { HALL_SHRINE_GIANTS, HALL_SHRINE_PERKS, HALL_SHRINE_RULES, HALL_SHRINE_BLESSING, perksAt } from './group-hall-shrine.js?v=0a4f839c';

export const HALL_SHRINE_DEMO_STAGES = Object.freeze(['none', 'vote', 'chosen', ...HALL_SHRINE_PERKS.map((p) => p.id)]);

const DAY = 24 * 3600 * 1000;
const GAME_DAY = 4 * 3600 * 1000;

let world = null;

function params() {
  try {
    return new URLSearchParams(globalThis.location?.search || '');
  } catch {
    return new URLSearchParams('');
  }
}

/** The demo's shrine stage and Giant, or null when no hall demo runs. */
export function hallShrineDemoFrom(search = null) {
  if (!hallDemo()) return null;
  const q = search == null ? params() : new URLSearchParams(search);
  const stage = HALL_SHRINE_DEMO_STAGES.includes(q.get('hallshrine')) ? q.get('hallshrine') : 'none';
  const giant = HALL_SHRINE_GIANTS.includes(q.get('hallgiant')) ? q.get('hallgiant') : 'cosma';
  return { stage, giant };
}

function fresh(cfg) {
  const now = Date.now();
  const perk = HALL_SHRINE_PERKS.find((p) => p.id === cfg.stage);
  const chosen = cfg.stage !== 'none' && cfg.stage !== 'vote';
  return {
    giant: chosen ? cfg.giant : '',
    favor: { [cfg.giant]: perk ? perk.favor + 150 : chosen ? 400 : 0 },
    vote: cfg.stage === 'vote' ? { opened: now - DAY, ends: now + 2 * DAY, by: 'Mabbie Grendel', ballots: { 2: cfg.giant, 3: cfg.giant, 4: cfg.giant === 'alph' ? 'lem' : 'alph' } } : null,
    lastOpen: cfg.stage === 'none' ? 0 : now - DAY,
    last: chosen ? { at: now - 3 * DAY, giant: cfg.giant, kept: false } : null,
    day: Math.floor(now / GAME_DAY),
    given: 0,
    blessed: false,
  };
}

const W = () => {
  const cfg = hallShrineDemoFrom();
  if (!cfg) return null;
  return (world ||= fresh(cfg));
};

/** Tests: start again (search: the page's query to read, or null for the page's own). */
export function resetHallShrineDemo() {
  world = null;
}

function today(w) {
  const d = Math.floor(Date.now() / GAME_DAY);
  if (w.day !== d) Object.assign(w, { day: d, given: 0, blessed: false });
}

/** The demo shrine as the server's view (group_hall_shrine.go view) for you (id 1). */
export function hallShrineDemoView() {
  const w = W();
  if (!w) return null;
  today(w);
  const favor = w.giant ? w.favor[w.giant] || 0 : 0;
  const tally = {};
  for (const g of Object.values(w.vote?.ballots || {})) tally[g] = (tally[g] || 0) + 1;
  return {
    giant: w.giant,
    favor,
    perks: perksAt(favor),
    vote: w.vote ? { opened: w.vote.opened, ends: w.vote.ends, by: w.vote.by, tally, votes: Object.keys(w.vote.ballots).length, mine: w.vote.ballots[1] || '' } : null,
    last: w.last,
    nextVote: Math.max(Date.now(), w.lastOpen ? w.lastOpen + HALL_SHRINE_RULES.everyDays * DAY : 0),
    blessed: w.blessed,
    given: w.given,
  };
}

const refuse = (text, why = 'demo') => Object.assign(new Error(text), { status: 409, code: why });

/** The stand-in for the site's routes and the server's messages. */
export const hallShrineDemo = {
  async show() {
    return { status: 'ok', shrine: hallShrineDemoView() };
  },
  async vote(giant) {
    const w = W();
    if (!w.vote) throw refuse("There's no vote open right now.", 'closed');
    w.vote.ballots[1] = giant;
    return { status: 'voted', shrine: hallShrineDemoView() };
  },
  async open() {
    const w = W();
    const role = hallDemo()?.role || 'admin';
    if (role === 'member') throw refuse("Only the group's administrator and officers can open a vote for its Giant.", 'lead');
    if (w.vote) throw refuse("A vote for the group's Giant is already open.", 'open');
    if (w.lastOpen && Date.now() < w.lastOpen + HALL_SHRINE_RULES.everyDays * DAY) throw refuse('Your group can hold one vote for its Giant a week.', 'week');
    w.vote = { opened: Date.now(), ends: Date.now() + HALL_SHRINE_RULES.voteDays * DAY, by: 'You', ballots: {} };
    w.lastOpen = Date.now();
    return { status: 'opened', shrine: hallShrineDemoView() };
  },
  /** hall_shrine_give: the favor counted (0 when nothing was). */
  give(giant, favor) {
    const w = W();
    today(w);
    if (!w.giant || giant !== w.giant) return 0;
    const add = Math.max(0, Math.min(Math.floor(Number(favor) || 0), HALL_SHRINE_RULES.giveMax, HALL_SHRINE_RULES.giveDaily - w.given));
    w.favor[w.giant] = (w.favor[w.giant] || 0) + add;
    w.given += add;
    return add;
  },
  /** hall_shrine_bless: the server's answer frame. */
  bless() {
    const w = W();
    today(w);
    const favor = w.giant ? w.favor[w.giant] || 0 : 0;
    if (!w.giant || !perksAt(favor).includes('blessing')) return { t: 'hall_shrine_refused', why: 'favor', text: "Your group's favor hasn't reached the blessing yet." };
    const again = w.blessed;
    w.blessed = true;
    return { t: 'hall_shrine_blessed', giant: w.giant, mood: HALL_SHRINE_BLESSING.mood, energy: perksAt(favor).includes('blessing2') ? HALL_SHRINE_BLESSING.energy : 0, day: w.day, again };
  },
  /** QA: end the open vote now (the server's settle). */
  endVote() {
    const w = W();
    if (!w?.vote) return false;
    const tally = {};
    for (const g of Object.values(w.vote.ballots)) tally[g] = (tally[g] || 0) + 1;
    const top = Math.max(0, ...Object.values(tally));
    const best = Object.keys(tally).filter((g) => tally[g] === top);
    const kept = !top || best.length !== 1;
    w.giant = kept ? w.giant : best[0];
    w.last = { at: Date.now(), giant: w.giant, kept };
    w.vote = null;
    return true;
  },
};
