/**
 * I1357 (ours, Austin 2026-12-30: "Three goals at once, sharing the two pins with quests"): Track this, on
 * a thing a project asks for or a thing the Make window makes. The goal says everything it takes, from the
 * first plank to the last beam, with how many you have. Rules only: no DOM, no save, no network.
 *
 * The sums are the Encyclopedia's own planner (encyclopedia/planner-core.js, its data items/planner.json),
 * so the game and the "What do I need?" page can not disagree. What you hold comes off at every step:
 * boards you have need no planks.
 *
 * A goal (kept in the player save, js/features/make-goals-feature.js):
 *   { id, cls, n, base, key?, ways: { id: 'buy' | 'make' }, src? }
 *   - from the Make window: `n` more on top of the `base` you had when you asked.
 *   - from a project (`src`: { job, phase, rid, label, need, got }): what the project still wants. What is
 *     already put in counts, so the goal is over when the project has it all.
 */
import { cheapest, fmt, plan, recipeOf } from '../encyclopedia/planner-core.js?v=5dc16046';

/** How many goals at once (Austin's pick, I1357). */
export const MAX_MAKE_GOALS = 3;
/** The most of one thing a goal plans for. */
export const MAX_GOAL_COUNT = 9999;
/** The planner's data, as the "What do I need?" page loads it. */
export const PLANNER_DATA = 'encyclopedia/items/planner.json';

export const GOAL_TEXT = Object.freeze({
  track: 'Track this',
  tracked: 'Tracked in Quests',
  trackTip: 'Lists everything it takes, with how many you have, in Quests.',
  trackedTip: 'Opens it in Quests.',
  full: 'You are tracking three things already. Stop one in Quests first.',
  added: 'You can follow it in Quests.',
  addedPinned: 'It is in Quests, and pinned to your screen.',
  gather: 'Gather',
  make: 'Then make',
  makeOnly: 'Make',
  order: 'in this order',
  counts: 'Counts your pack, bags and home storage.',
  loading: 'Working out what it takes.',
  failed: 'The recipe list did not load.',
  retry: 'Try again',
  change: 'Change',
  stop: 'Stop tracking',
  set: 'Set',
  cancel: 'Cancel',
  buy: 'Buy instead',
  makeIt: 'Make instead',
  none: 'You have none yet.',
  shared: 'Some of yours are counted for another goal.',
});

const whole = (n) => Math.max(0, Math.floor(Number(n)) || 0);
const CLS = /^[a-z0-9_]{1,64}$/;
const JOB = /^\S{1,160}$/;
const words = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const count = (n) => Math.min(MAX_GOAL_COUNT, Math.max(1, whole(n)));
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

function cleanSource(src) {
  const s = obj(src);
  if (!JOB.test(String(s.job || '')) || !words(s.rid, 80)) return null;
  const need = whole(s.need);
  if (!need) return null;
  return { job: String(s.job), phase: whole(s.phase), rid: words(s.rid, 80), label: words(s.label, 80), need, got: Math.min(need, whole(s.got)) };
}

/** PURE: a saved goal made clean, or null. */
export function normalizeGoal(raw) {
  const g = obj(raw);
  const cls = String(g.cls || '');
  if (!CLS.test(cls)) return null;
  const src = g.src ? cleanSource(g.src) : null;
  if (g.src && !src) return null;
  const ways = {};
  for (const [id, way] of Object.entries(obj(g.ways)).slice(0, 60)) if (CLS.test(id) && (way === 'buy' || way === 'make')) ways[id] = way;
  return {
    id: goalId(cls, src),
    cls,
    n: src ? count(src.need) : count(g.n),
    base: src ? 0 : whole(g.base),
    ...(!src && CLS.test(String(g.key || '')) ? { key: String(g.key) } : {}),
    ways,
    ...(src ? { src } : {}),
  };
}

/** PURE: the saved slice's goals: clean, one of each, at most MAX_MAKE_GOALS. */
export function normalizeGoals(slice) {
  const out = [];
  for (const raw of Array.isArray(slice?.goals) ? slice.goals : []) {
    const g = normalizeGoal(raw);
    if (g && !out.some((o) => o.id === g.id)) out.push(g);
    if (out.length >= MAX_MAKE_GOALS) break;
  }
  return out;
}

/** A goal's id, which its pin keeps too (quest-pins-feature.js: letters, digits, _ : -, at most 80). */
export function goalId(cls, src = null) {
  if (!src) return `goal:${cls}`.slice(0, 80);
  let h = 5381;
  for (const c of `${src.job}|${src.phase}|${src.rid}`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return `goal:${h.toString(36)}:${cls}`.slice(0, 80);
}

/** PURE: the goals with this one added, or changed when it is there already. { ok, goals, goal, changed, reason } */
export function addGoal(goals, raw) {
  const goal = normalizeGoal(raw);
  if (!goal) return { ok: false, goals, reason: 'unknown' };
  const at = goals.findIndex((g) => g.id === goal.id);
  if (at >= 0) {
    const next = [...goals];
    next[at] = { ...goal, ways: { ...goals[at].ways, ...goal.ways } };
    return { ok: true, goals: next, goal: next[at], changed: true };
  }
  if (goals.length >= MAX_MAKE_GOALS) return { ok: false, goals, reason: 'full' };
  return { ok: true, goals: [...goals, goal], goal, changed: false };
}

/**
 * PURE: the project goals after a look at a project's rows. `seen`: { job, phase, over?, rows: [{ rid, got, need }] }.
 * A goal of a phase that is past, or of a project that is done, has all it asked for.
 */
export function syncProject(goals, seen) {
  let changed = false;
  const next = goals.map((g) => {
    if (!g.src || g.src.job !== seen?.job) return g;
    const row = !seen.over && whole(seen.phase) === g.src.phase ? (seen.rows || []).find((r) => String(r.rid) === g.src.rid) : null;
    const past = Boolean(seen.over) || whole(seen.phase) > g.src.phase;
    if (!row && !past) return g;
    const need = row ? whole(row.need) || g.src.need : g.src.need;
    const got = past ? need : Math.min(need, whole(row.got));
    if (need === g.src.need && got === g.src.got) return g;
    changed = true;
    return { ...g, n: count(need), src: { ...g.src, need, got } };
  });
  return { goals: changed ? next : goals, changed };
}

/**
 * PURE: how many of each thing you have, from what the page already knows (no server call):
 * `pack` the pack's stacks with those in its bags ([{ classTsid, count }]), `home` the stacks in your
 * cabinets, refrigerators and display boxes ([{ cls, count }]). Map of class to { you, home }.
 */
export function goalStock({ pack = [], home = [] } = {}) {
  const out = new Map();
  const add = (cls, n, where) => {
    if (!cls || !(whole(n) > 0)) return;
    const row = out.get(cls) || { you: 0, home: 0 };
    row[where] += whole(n);
    out.set(cls, row);
  };
  for (const s of pack) add(s?.classTsid, s?.count, 'you');
  for (const s of home) add(s?.cls, s?.count, 'home');
  return out;
}

const total = (stock, id) => {
  const s = stock?.get(id);
  return s ? s.you + s.home : 0;
};

/** "Wall Segments" for 16, "Wall Segment" for 1. `itemName(cls, n)` is the game's own name for it. */
const nameOf = (data, id, n, itemName) => {
  const it = data?.items?.[id];
  return (it && (n === 1 ? it.n : it.pl || it.n)) || itemName(id, n);
};

/** PURE: where a thing comes from, one short line: the cheapest vendor, else the first way to get it. */
export function sourceLine(data, id) {
  const best = cheapest(data, id);
  if (best) return `Sold by ${data.vendors?.[best[0]]?.n || 'a vendor'}, ${fmt(best[1])} each`;
  return String(data.items?.[id]?.f?.[0] || '').replace(/\.$/, '');
}

/** PURE: "240 on you and 172 at home", with a word when another goal has some of them. */
export function whereLine(stock, id, taken = 0) {
  const s = stock?.get(id);
  if (!s || !(s.you + s.home)) return GOAL_TEXT.none;
  const parts = [s.you ? `${fmt(s.you)} on you` : '', s.home ? `${fmt(s.home)} at home` : ''].filter(Boolean);
  return `${parts.join(' and ')}.${taken > 0 ? ` ${GOAL_TEXT.shared}` : ''}`;
}

/** PURE: the goal's name: "16 Wall Segments". */
export const goalTitle = (goal, data = null, itemName = (id) => id) => `${fmt(goal.n)} ${nameOf(data, goal.cls, goal.n, itemName)}`;

/** PURE: the line under its name. */
export function goalSub(goal) {
  if (goal.src) {
    const label = goal.src.label || 'your project';
    return `For ${label}${goal.src.got ? `. ${fmt(goal.src.got)} put in` : ''}`;
  }
  return goal.base ? `On top of the ${fmt(goal.base)} you had` : '';
}

/**
 * PURE: one goal worked out. `stock` is goalStock's, `taken` (Map) what the goals before it already count,
 * added to here. `learned`: the skills you know (null: not asked). `offer(cls)`: the game's own word on
 * making it (engine.makeOffer), for a recipe not found yet.
 * { id, title, sub, have, need, ready, over, ask, status, lines, note }
 *   lines [{ id, kind: 'gather' | 'make' | 'target', need, have, done, name, icon, from, why, way, where }]
 *   way: 'buy' when it can be bought instead of made, 'make' when it can be made instead, else ''.
 */
export function goalView(goal, { data = null, stock = new Map(), taken = new Map(), learned = null, offer = () => null, itemName = (id) => id } = {}) {
  const held = goal.src ? total(stock, goal.cls) : Math.max(0, total(stock, goal.cls) - goal.base);
  const got = goal.src?.got || 0;
  const have = Math.min(goal.n, got + held);
  const view = { id: goal.id, cls: goal.cls, title: goalTitle(goal, data, itemName), sub: goalSub(goal), have, need: goal.n, ready: have >= goal.n, over: goal.src ? got >= goal.n : have >= goal.n, ask: goal.src ? `Put them in ${goal.src.label || 'your project'}` : '', status: 'ready', lines: [], note: '' };
  if (!data) return { ...view, status: 'loading' };
  const name = (id, n = 2) => nameOf(data, id, n, itemName);
  if (!data.items?.[goal.cls]) {
    view.note = `There is no recipe known for ${name(goal.cls)} yet, so this only counts the ones you have.`;
    return view;
  }
  const choices = { ...(goal.src ? {} : { [goal.cls]: goal.key ? `make:${goal.key}` : 'make' }), ...goal.ways };
  const targets = [{ id: goal.cls, n: Math.max(1, goal.n - got) }];
  const full = plan(data, targets, choices);
  const free = (id) => (id === goal.cls ? held : Math.max(0, total(stock, id) - (taken.get(id) || 0)));
  const net = plan(data, targets, choices, { have: free });
  const before = new Map(taken);
  const told = new Set(); // a skill you lack is said once, on the first thing it stops
  const line = (id, kind) => {
    const s = net.stock[id] || { need: 0, used: 0 };
    const key = recipeOf(data, id, choices);
    const recipe = key ? data.recipes[key] : null;
    const it = data.items[id] || {};
    const done = s.used >= s.need;
    if (id !== goal.cls && s.used) taken.set(id, (taken.get(id) || 0) + s.used);
    const missing = recipe && !done && Array.isArray(learned) ? (recipe.s || []).filter((k) => !learned.includes(k)) : [];
    const news = missing.filter((k) => !told.has(k));
    for (const k of news) told.add(k);
    // The Make window's own reason ("You haven't discovered this yet!"), never its tool ones: a machine at home counts.
    const said = recipe && !done && !missing.length ? String(offer(id)?.reason || '') : '';
    return {
      id,
      kind,
      need: s.need,
      have: s.used,
      done,
      name: name(id, s.need || 2),
      icon: it.ic?.[0] || '',
      from: recipe ? (recipe.t ? name(recipe.t, 1) : 'By hand') : sourceLine(data, id),
      why: news.length ? `You have not learned ${listWords(news.map((k) => data.skills?.[k]?.n || k))} yet.` : /^(?:Use|You need) an? /.test(said) ? '' : said,
      way: recipe ? (id !== goal.cls && it.s?.length ? 'buy' : '') : it.r?.length ? 'make' : '',
      where: whereLine(stock, id, before.get(id) || 0),
    };
  };
  const made = Object.keys(full.made).reverse(); // what the others are made from comes first
  view.lines = [
    ...full.raw.map(({ id }) => line(id, 'gather')),
    ...made.map((id) => line(id, id === goal.cls ? 'target' : 'make')),
  ];
  if (!data.items[goal.cls].r?.length) view.note = `${name(goal.cls)} can't be made, only found or bought.`;
  return view;
}

const listWords = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** PURE: the goals worked out in order: a plank counted for the first is not counted again for the next. */
export function goalViews(goals, ctx = {}) {
  const taken = new Map();
  return goals.map((g) => goalView(g, { ...ctx, taken }));
}

/** PURE: a goal as the Quests card's head and the pinned card read it (game.js featureQuestPinInfo). */
export function goalPinInfo(view) {
  if (!view) return null;
  if (view.ready && view.ask) return { title: view.title, count: `${view.have}/${view.need}`, requirements: [{ desc: view.ask, current: view.have, num: view.need }] };
  const reqs = view.lines.map((l) => ({ desc: l.kind === 'gather' ? l.name : `Make ${l.name}`, current: l.done ? Math.max(1, l.need) : l.have, num: Math.max(1, l.need) }));
  return {
    title: view.title,
    count: `${view.have}/${view.need}`,
    requirements: reqs.length ? reqs : [{ desc: view.sub || view.title, current: view.have, num: view.need }],
  };
}

/** PURE: what is said when a goal is over. */
export function goalDoneLine(view, goal) {
  if (!goal.src) return `You have your ${view.title}.`;
  const label = goal.src.label || 'Your project';
  return `${label[0].toUpperCase()}${label.slice(1)} has all it needs of ${view.title.replace(/^[\d,]+ /, '')}.`;
}
