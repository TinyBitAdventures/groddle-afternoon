/**
 * I1357 (ours, Austin 2026-12-30): Track this. A goal for a thing a project asks for (the Tower's, a
 * house's or a street's, on its row) or for the number chosen in the Make window: what to gather, what to
 * make and in which order, and how many you have. Up to three (js/make-goals.js, the rules and the sums).
 *
 * - They are cards in the Quests window's Active tab (questLogCards), and pin beside the quests as a
 *   quest does (questPinInfo; the two pins are shared). There is no button in the top bar.
 * - Kept in the player save as this feature's slice, where the quest pins are (quest-pins-feature.js).
 * - What you have: the pack with its bags, and the cabinets, refrigerators and display boxes of your own
 *   homes, all from the save on the page: nothing is asked of the server. Not counted: a box that is for
 *   sale, things on floors and shelves, furniture storage, the Magic Rock and a Group Hall's storage.
 * - Counted again only when something changed (the pack, a save, a project's row), a moment after it, and
 *   not at all while there is no goal.
 *
 * QA: canvas data makeGoals ("id:have/need,..."); window.groddleMakeGoals (qa-gate): goals(), views(), last().
 */
import { isSdbClass, sdbSelling } from '../home-storage.js?v=d3661ed9';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { itemIcon } from '../inventory.js?v=f2b875a0';
import { itemName } from '../item-names.js?v=02574403';
import { GOAL_TEXT as T, MAX_GOAL_COUNT, PLANNER_DATA, addGoal, goalDoneLine, goalPinInfo, goalStock, goalViews, normalizeGoals, syncProject } from '../make-goals.js?v=74d7061c';
import { fmt } from '../../encyclopedia/planner-core.js?v=5dc16046';
import { questPinsFeature as pins } from './quest-pins-feature.js?v=0e07d9a1';
import { exposeQA } from '../qa-gate.js?v=49b01be4';

export const MAKE_GOALS_ID = 'make-goals';
/** A change is counted this long after it, once for all that happened meanwhile. */
const SETTLE_MS = 250;

let goals = [];
let views = [];
let stale = true;
let timer = 0;
let data = null;
let loading = null;
let failed = false;
let openLine = '';
let editing = '';
let lastMs = 0;

const isClassic = () => globalThis.document?.documentElement?.dataset?.ui === 'classic';
const nameFor = (id, n = 1) => itemName(id, n) || id;

function make(tag, cls = '', text = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

/** The planner's list, once, the first time a goal needs it. */
function load(engine) {
  if (data || loading || failed) return loading;
  loading = fetchRetry(PLANNER_DATA)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`planner ${r.status}`))))
    .then((json) => { if (!json?.items || !json?.recipes) throw new Error('planner data'); data = json; })
    .catch(() => { failed = true; })
    .finally(() => { loading = null; touch(engine); });
  return loading;
}

function readStock(engine) {
  const pack = engine.packFinderEntries?.()?.stacks || [];
  const home = [];
  for (const room of engine.query?.('homeFinderRooms', engine)?.rooms || []) {
    const placed = (room?.decor?.placed || []).filter((p) => !(isSdbClass(p?.classTsid) && sdbSelling(p)));
    for (const piece of engine.query?.('storageFinderPieces', placed, engine) || []) home.push(...piece.stacks);
  }
  return goalStock({ pack, home });
}

const stamp = () => JSON.stringify([goals, views]);

/** Count everything again. Returns true when anything shown is different. */
function recount(engine) {
  stale = false;
  if (!goals.length) {
    const had = views.length > 0;
    views = [];
    engine.setData?.('makeGoals', '');
    return had;
  }
  load(engine);
  const was = stamp();
  const t0 = performance.now();
  const ctx = { data, stock: readStock(engine), learned: engine.learnedSkills || null, offer: (cls) => engine.makeOffer?.(cls), itemName: nameFor };
  views = goalViews(goals, ctx);
  // A goal that is over leaves by itself, and the rest are counted without it.
  const over = data && engine.started ? views.filter((v) => v.over) : [];
  if (over.length) {
    const lines = over.map((v) => goalDoneLine(v, goals.find((g) => g.id === v.id)));
    goals = goals.filter((g) => !over.some((v) => v.id === g.id));
    views = goalViews(goals, ctx);
    for (const line of lines) engine.toast?.(line, 4200);
    engine.save?.();
  }
  lastMs = performance.now() - t0;
  engine.setData?.('makeGoals', views.map((v) => `${v.id}:${v.have}/${v.need}`).join(','));
  return was !== stamp();
}

const fresh = (engine) => { if (stale) recount(engine); };
const typing = () => Boolean(document.activeElement?.closest?.('.mg-edit'));

/** Something may have changed: count again shortly, and draw only when a number did. */
function touch(engine) {
  if (!goals.length || timer || !engine) return;
  timer = setTimeout(() => {
    timer = 0;
    // Never under a number being typed: the next change, or Set, counts it.
    if (typing()) { stale = true; return; }
    if (recount(engine)) engine.updateHud?.();
  }, SETTLE_MS);
}

/** After a press on a card: keep, count, draw, and put the keys back where they were. */
function changed(engine, focus = '') {
  recount(engine);
  engine.save?.();
  engine.updateHud?.();
  if (focus) document.querySelector(`#quest ${focus}`)?.focus?.({ preventScroll: true });
}

const cardSel = (id) => `[data-make-goal="${id}"]`;

function track(engine, { cls, src = null, n = 1, key = '' }) {
  const base = src ? 0 : (() => { const s = readStock(engine).get(cls); return s ? s.you + s.home : 0; })();
  const res = addGoal(goals, { cls, n, base, key, src });
  if (!res.ok) {
    if (res.reason === 'full') engine.toast?.(T.full, 3600);
    return null;
  }
  goals = res.goals;
  failed = false;
  let pinned = false;
  // Classic draws no pins (#306), so none is taken there.
  if (!isClassic()) pinned = pins.isPinned(res.goal.id) || (!res.changed && pins.toggle(res.goal.id).pinned);
  changed(engine);
  engine.toast?.(`Tracking ${fmt(res.goal.n)} ${nameFor(cls, res.goal.n)}. ${pinned ? T.addedPinned : T.added}`, 3600);
  return res.goal;
}

function stop(engine, id) {
  if (pins.isPinned(id)) pins.toggle(id);
  goals = goals.filter((g) => g.id !== id);
  if (editing === id) editing = '';
  changed(engine, '.qc-head');
}

function lineRow(engine, goal, l) {
  const li = make('li', `mg-line${l.done ? ' is-done' : ''}`);
  li.dataset.mgLine = l.id;
  const key = `${goal.id}|${l.id}`;
  const open = openLine === key;
  const btn = make('button', 'mg-go');
  btn.type = 'button';
  btn.setAttribute('aria-expanded', String(open));
  const img = make('img');
  img.src = itemIcon(l.id) || l.icon;
  img.alt = '';
  const text = make('span', 'mg-text');
  text.append(make('b', '', l.name));
  if (l.from) text.append(make('small', '', l.from));
  btn.append(img, text, make('span', 'mg-n', `${fmt(l.have)} / ${fmt(l.need)}`));
  btn.addEventListener('click', () => {
    openLine = open ? '' : key;
    engine.updateHud?.();
    document.querySelector(`#quest ${cardSel(goal.id)} [data-mg-line="${l.id}"] .mg-go`)?.focus({ preventScroll: true });
  });
  const bar = make('span', 'mg-bar');
  bar.setAttribute('aria-hidden', 'true');
  const fill = make('i');
  fill.style.width = `${Math.round((l.have / Math.max(1, l.need)) * 100)}%`;
  bar.append(fill);
  li.append(btn, bar);
  if (l.why) li.append(make('p', 'mg-why', l.why));
  if (open) {
    const more = make('p', 'mg-where', `You have ${l.where.replace(/^You have /, '')}`);
    if (l.where === T.none) more.textContent = T.none;
    li.append(more);
  }
  if (l.way) {
    const b = make('button', 'mg-way', l.way === 'buy' ? T.buy : T.makeIt);
    b.type = 'button';
    b.setAttribute('aria-label', `${b.textContent}: ${l.name}`);
    b.addEventListener('click', () => {
      goals = goals.map((g) => (g.id === goal.id ? { ...g, ways: { ...g.ways, [l.id]: l.way } } : g));
      changed(engine, `${cardSel(goal.id)} [data-mg-line="${l.id}"] .mg-way`);
    });
    li.append(b);
  }
  return li;
}

function editRow(engine, goal) {
  const form = make('form', 'mg-edit');
  const label = make('label', '', 'How many ');
  const input = make('input');
  input.type = 'number';
  input.min = '1';
  input.max = String(MAX_GOAL_COUNT);
  input.inputMode = 'numeric';
  input.setAttribute('value', String(goal.n));
  label.append(input);
  const shut = () => { editing = ''; changed(engine, `${cardSel(goal.id)} [data-mg-change]`); };
  // The game's own keys never hear what is typed here; Escape leaves the number as it was.
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); shut(); }
  });
  const set = make('button', 'content-action-btn', T.set);
  const no = make('button', 'mg-way', T.cancel);
  no.type = 'button';
  no.addEventListener('click', shut);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = Math.min(MAX_GOAL_COUNT, Math.max(1, Math.floor(Number(input.value)) || goal.n));
    goals = goals.map((g) => (g.id === goal.id ? { ...g, n } : g));
    shut();
  });
  form.append(label, set, no);
  return form;
}

function card(engine, goal, view) {
  const el = make('div', 'q-card mg-card');
  el.dataset.quest = goal.id;
  el.dataset.makeGoal = goal.id;
  el.append(make('div', 'q-title', view.title));
  if (view.sub) el.append(make('p', 'mg-sub', view.sub));
  if (view.ready && goal.src) el.append(make('p', 'mg-ready', `You have them all. ${view.ask}.`));
  else if (view.note) el.append(make('p', 'mg-note', view.note));
  if (view.status === 'loading') {
    el.append(make('p', 'mg-note', failed ? T.failed : T.loading));
    if (failed) {
      const again = make('button', 'mg-way', T.retry);
      again.type = 'button';
      again.addEventListener('click', () => { failed = false; changed(engine); });
      el.append(again);
    }
  }
  if (!view.ready) {
    const left = view.lines.filter((l) => !l.done);
    const section = (rows, words) => {
      if (!rows.length) return;
      const list = make('ul', 'mg-list');
      list.setAttribute('aria-label', words);
      for (const l of rows) list.append(lineRow(engine, goal, l));
      el.append(make('p', 'mg-h', words), list);
    };
    const gather = left.filter((l) => l.kind === 'gather');
    const makes = left.filter((l) => l.kind !== 'gather');
    section(gather, T.gather);
    section(makes, `${gather.length ? T.make : T.makeOnly}${makes.length > 1 ? `, ${T.order}` : ''}`);
    const done = view.lines.filter((l) => l.done);
    if (done.length) el.append(make('p', 'mg-done', `${done.length} done: ${done.map((l) => l.name).join(', ')}`));
    el.append(make('p', 'mg-note', T.counts));
  }
  if (editing === goal.id && !goal.src) el.append(editRow(engine, goal));
  const acts = make('div', 'qc-actions mg-acts');
  if (!goal.src && editing !== goal.id) {
    const b = make('button', 'content-action-btn', T.change);
    b.type = 'button';
    b.dataset.mgChange = '';
    b.addEventListener('click', () => {
      editing = goal.id;
      engine.updateHud?.();
      const f = document.querySelector(`#quest ${cardSel(goal.id)} .mg-edit input`);
      f?.focus();
      f?.select?.();
    });
    acts.append(b);
  }
  const b = make('button', 'content-action-btn', T.stop);
  b.type = 'button';
  b.addEventListener('click', () => stop(engine, goal.id));
  acts.append(b);
  el.append(acts);
  return el;
}

export const makeGoalsFeature = {
  id: MAKE_GOALS_ID,

  init(engine) {
    exposeQA('groddleMakeGoals', { goals: () => goals, views: () => { fresh(engine); return views; }, last: () => lastMs, track: (o) => track(engine, o) });
  },

  save() {
    return goals.length ? { goals } : undefined;
  },

  restore(slice, engine) {
    goals = normalizeGoals(slice);
    views = [];
    stale = true;
    openLine = '';
    editing = '';
    touch(engine);
  },

  packChanged(engine) { stale = true; touch(engine); },
  onSaved(save, engine) { stale = true; touch(engine); },

  /** The Quests window's cards (game.js updateHud). */
  questLogCards(engine) {
    if (!goals.length) return [];
    if (!typing()) fresh(engine);
    return goals.map((g) => [g, views.find((v) => v.id === g.id)]).filter(([, v]) => v).map(([g, v]) => card(engine, g, v));
  },

  /** A goal's head and pinned row (game.js featureQuestPinInfo). */
  questPinInfo(id, engine) {
    if (!goals.some((g) => g.id === id)) return null;
    if (!typing()) fresh(engine);
    return goalPinInfo(views.find((v) => v.id === id));
  },

  /** A project's rows as its window last read them ({ job, phase, over, rows }): what is put in counts. */
  projectSeen(seen, engine) {
    if (!goals.some((g) => g.src)) return null;
    const next = syncProject(goals, seen);
    if (!next.changed) return null;
    goals = next.goals;
    stale = true;
    engine.save?.();
    touch(engine);
    return null;
  },

  /**
   * The Track this button, for a project's item row (`src`) or the Make window (`count()` things of recipe
   * `key`): an element to put in place, or null when there is nothing to track.
   */
  trackThis({ cls, src = null, count = null, key = '', className = '' } = {}, engine) {
    if (!cls || typeof document === 'undefined') return null;
    const b = make('button', `mg-track ${className}`.trim());
    b.type = 'button';
    b.dataset.trackThis = cls;
    const mine = () => (src ? goals.find((g) => g.cls === cls && g.src?.job === src.job && g.src.phase === (src.phase || 0) && g.src.rid === String(src.rid)) : null);
    const draw = () => {
      const on = Boolean(mine());
      b.textContent = on ? T.tracked : T.track;
      b.title = on ? T.trackedTip : T.trackTip;
      b.setAttribute('aria-label', `${b.textContent}: ${nameFor(cls, 2)}`);
    };
    draw();
    b.addEventListener('click', () => {
      const on = mine();
      if (on) { engine.openQuestCard?.(on.id); return; }
      track(engine, { cls, src, n: count ? count() : src?.need, key });
      draw();
    });
    return b;
  },
};
