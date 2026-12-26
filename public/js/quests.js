/**
 * Quest runner over mined GSJS quest catalog (assets/content/quests.json).
 * Assign → counter progress → complete with rewards.
 *
 * Offers, event routing, item sync, timers and turn-in live in
 * quest-offers.js; this module keeps the original small runner API
 * (createQuestState … listQuestTracker) plus reward helpers:
 *   applyRewards(pc, rewards)                  scalar + per-Giant favor (unchanged contract)
 *   applyQuestRewards(pc, rewards, ctx)        + items into ctx.inv, recipes via ctx.learnRecipe; returns summary
 *   questRewardSummary(rewards, { multiplier }) award-screen lines without applying anything
 */

import { noteCurrants } from './currants-note.js?v=413baa0a';
import { getQuestCatalog } from './content-catalogs.js?v=a2436346';
import { questRewardModifier } from './imagination-effects.js?v=97efb054';
import { gainMetabolic } from './metabolics.js?v=48f784bf';
import { giantDisplayName } from './giant-names.js?v=0e295891';
import { decodeEntities } from './html-text.js?v=4835aba1';
import { currentPcLabel } from './pc-label.js?v=d54da634';
import { armedStep } from './quest-armed.js?v=08dee976';

/**
 * @typedef {{
 *   classTsid: string,
 *   title: string,
 *   desc: string,
 *   offer: string,
 *   completion: string,
 *   requirements: { id: string, type: string, name: string, num: number, classId?: string, desc: string }[],
 *   rewards: { xp?: number, currants?: number, energy?: number, mood?: number },
 *   prereqQuests?: string[],
 * }} QuestDef
 */

/**
 * Backward-compatible catalog accessor (mined data after loadContentCatalogs).
 * Falls back to empty until catalogs load.
 */
export const QUEST_CATALOG = new Proxy(
  {},
  {
    get(_t, prop) {
      if (prop === 'then') return undefined;
      const cat = getQuestCatalog();
      if (prop === Symbol.toStringTag) return 'Object';
      if (prop === 'toJSON') return () => cat;
      return cat[prop];
    },
    ownKeys() {
      return Object.keys(getQuestCatalog());
    },
    getOwnPropertyDescriptor(_t, prop) {
      const cat = getQuestCatalog();
      if (prop in cat) return { configurable: true, enumerable: true, value: cat[prop] };
      return undefined;
    },
    has(_t, prop) {
      return prop in getQuestCatalog();
    },
  }
);

export function createQuestState() {
  return { active: {}, completed: [], story: {} };
}

/**
 * Convert the original quest dialogue markup into guide text plus the player's
 * response-button copy. This preserves Tiny Speck's authored cadence without
 * putting raw <split> tags into the remake UI.
 */
export function parseQuestConversation(raw = '') {
  const source = String(raw || '').replace(/\r\n?/g, '\n').trim();
  if (!source) return [];
  const split = /<split\b[^>]*butt_txt=(["'])(.*?)\1[^>]*\/?>/gis;
  const beats = [];
  let cursor = 0;
  let match;
  while ((match = split.exec(source))) {
    const text = cleanQuestMarkup(source.slice(cursor, match.index));
    const response = cleanQuestMarkup(match[2]);
    if (text || response) beats.push({ text, response });
    cursor = split.lastIndex;
  }
  const tail = cleanQuestMarkup(source.slice(cursor));
  if (tail) beats.push({ text: tail, response: '' });
  return beats;
}

/**
 * What `{pc_label}` (the player's name in GSJS copy) reads as: your name online, "friend" in solo,
 * which has no character name (js/pc-label.js currentPcLabel). setQuestPlayerLabel pins one (tests).
 */
let questPlayerLabel = '';
export function setQuestPlayerLabel(label) {
  questPlayerLabel = String(label || '').trim();
}

export function cleanQuestMarkup(raw = '') {
  return String(raw || '')
    .replace(/\{pc_label\}/g, questPlayerLabel || currentPcLabel())
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a\b[^>]*>(.*?)<\/a>/gis, '$1')
    .replace(/<b\b[^>]*>(.*?)<\/b>/gis, '$1')
    .replace(/<[^>]+>/g, '')
    // G955: the one decoder (js/html-text.js); a non-breaking space reads as a space here.
    .replace(/[^\n]+/g, (line) => decodeEntities(line).replace(/\u00a0/g, ' '))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function listQuests(filter = 'all') {
  const cat = getQuestCatalog();
  const rows = Object.values(cat);
  if (filter === 'jobs') return rows.filter((q) => q.isJob);
  if (filter === 'story') return rows.filter((q) => !q.isJob);
  return rows;
}

/**
 * @param {ReturnType<typeof createQuestState>} state
 * @param {string} classTsid
 */
/**
 * @param {ReturnType<typeof createQuestState>} state
 * @param {string} classTsid
 * @param {{ ignorePrereq?: boolean }} [opts]
 */
export function assignQuest(state, classTsid, opts = {}) {
  const def = getQuestCatalog()[classTsid];
  if (!def) throw new Error(`Unknown quest: ${classTsid}`);
  if (state.completed.includes(classTsid)) {
    return { ok: false, reason: 'already_completed', quest: null };
  }
  if (state.active[classTsid]) {
    return { ok: false, reason: 'already_active', quest: state.active[classTsid] };
  }
  if (!opts.ignorePrereq) {
    for (const pre of def.prereqQuests || []) {
      if (!state.completed.includes(pre)) {
        return { ok: false, reason: 'prereq', quest: null, missing: pre };
      }
    }
  }
  const progress = {};
  for (const r of def.requirements || []) {
    progress[r.name] = 0;
  }
  state.active[classTsid] = {
    classTsid,
    progress,
    startedAt: Date.now(),
  };
  return { ok: true, reason: 'assigned', quest: state.active[classTsid], def };
}

export function eventToCounter(event) {
  const map = {
    pet_piggy: 'piggies_petted',
    squeeze_chicken: 'chickens_squeezed',
    milk_butterfly: 'butterflies_milked',
    harvest_tree: 'trees_harvested',
    harvest_fruit: 'trees_harvested',
    // generic passthrough: use counter name as event
  };
  return map[event] || null;
}

/**
 * Apply progress for a counter name (or known event alias).
 * @param {ReturnType<typeof createQuestState>} state
 * @param {string} counterOrEvent
 * @param {number} [amount=1]
 * @param {object} [pc]
 * @param {{ skipManaged?: boolean }} [opts]
 */
export function applyQuestProgress(state, counterOrEvent, amount = 1, pc = null, { skipManaged = false } = {}) {
  const counter = eventToCounter(counterOrEvent) || counterOrEvent;
  const updates = [];
  const cat = getQuestCatalog();

  for (const qid of Object.keys(state.active)) {
    // G267: `skipManaged` leaves out quests the offer system handed out (quest-offers.js
    // acceptOffer marks them managed): it counts this counter for them through its own
    // routes, with their timers, distinct labels and familiar turn-in.
    if (skipManaged && state.offers?.managed?.[qid]) continue;
    const q = state.active[qid];
    const def = cat[qid];
    if (!def) continue;
    const req = (def.requirements || []).find((r) => r.name === counter);
    if (!req) continue;
    q.progress[counter] = Math.min(req.num, (q.progress[counter] || 0) + amount);
    const done = (def.requirements || []).every((r) => (q.progress[r.name] || 0) >= r.num);
    if (done) {
      const result = completeQuest(state, qid, pc);
      updates.push({ classTsid: qid, completed: true, rewards: result.rewards, def });
    } else {
      updates.push({ classTsid: qid, completed: false, def });
    }
  }
  return updates;
}

/**
 * When a quest was last finished (ms), 0 when unknown: a save from before
 * finish times were kept, or never finished.
 */
export function questDoneAt(state, classTsid) {
  const at = Number(state?.doneAt?.[classTsid]);
  return Number.isFinite(at) && at > 0 ? at : 0;
}

/**
 * @param {ReturnType<typeof createQuestState>} state
 * @param {string} classTsid
 * @param {object} [pc]
 * @param {number} [now] the finish time recorded in state.doneAt
 */
export function completeQuest(state, classTsid, pc = null, now = Date.now()) {
  const def = getQuestCatalog()[classTsid];
  if (!def) throw new Error(`Unknown quest: ${classTsid}`);
  if (!state.active[classTsid]) {
    return { ok: false, reason: 'not_active', rewards: null };
  }
  delete state.active[classTsid];
  if (!state.completed.includes(classTsid)) state.completed.push(classTsid);
  // The quest's ts_done (inc_quests.js completeQuest 373): conversations wait a minute after donate_to_all_shrines (G202).
  (state.doneAt ||= {})[classTsid] = now;

  const rewards = { ...(def.rewards || {}) };
  // Fit for a King I-V: +2% to +10% on top of any reward buff (inc_quests.js:844).
  const paid = {};
  applyRewards(pc, rewards, { bonus: questRewardModifier(pc?.imaginationUpgrades), paid, why: def.title ? `Quest: ${def.title}` : '' });
  return { ok: true, reason: 'completed', rewards, paid, def };
}

/**
 * The amounts a quest really paid (completeQuest's `paid`: reward buffs and Fit for a King
 * included, a gain the dead / Super Pooped gate refused or the tank cap cut left out), as
 * "+N iMG" chips. `giantName(id)` names a Giant.
 */
export function paidRewardBits(paid, giantName = (g) => g) {
  const bits = [];
  if (!paid) return bits;
  if (paid.xp) bits.push(`+${paid.xp} iMG`);
  if (paid.currants) bits.push(`+${paid.currants} currants`);
  if (paid.energy) bits.push(`+${paid.energy} energy`);
  if (paid.mood) bits.push(`+${paid.mood} mood`);
  for (const f of paid.favor || []) {
    if (f.points) bits.push(`+${f.points} favor with ${f.giant === 'all' ? 'every Giant' : giantName(f.giant)}`);
  }
  return bits;
}

/**
 * common.js round_to_5: every quest and badge reward is rounded to the
 * nearest 5 (a remainder of 2.5 rounds up), even at multiplier 1.
 */
export function roundTo5(value) {
  const v = Number(value) || 0;
  return v % 5 >= 2.5 ? Math.trunc(v / 5) * 5 + 5 : Math.trunc(v / 5) * 5;
}

/**
 * @param {object|null} pc
 * @param {object} rewards
 * @param {{ bonus?: number, factor?: number }} [opts] factor multiplies after the bonus (Completist level/4)
 */
/** config.giants: the eleven Giants, as the save keys their favor (js/shrines.js GIANTS). */
const ALL_GIANTS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);

export function applyRewards(pc, rewards, opts = {}) {
  if (!pc || !rewards) return pc;
  const buffMultiplier = Math.max(1, Number(pc.rewardMultiplier) || 1);
  // Imagination reward upgrades add to the buff multiplier (Overachiever,
  // Fit for a King): multiplier = buff + modifier.
  const factor = Number(opts.factor) > 0 ? Number(opts.factor) : 1;
  const multiplier = (buffMultiplier + Math.max(0, Number(opts.bonus) || 0)) * factor;
  const scaled = (value) => Math.max(0, roundTo5((Number(value) || 0) * multiplier));
  const energy = scaled(rewards.energy);
  const mood = scaled(rewards.mood);
  const xp = scaled(rewards.xp);
  const currants = scaled(rewards.currants);
  const favorRewards = questFavorEntries(rewards.favor).map((entry) => ({
    giant: entry.giant,
    points: scaled(entry.points),
  }));
  const favorPoints = favorRewards.reduce((sum, entry) => sum + entry.points, 0);
  const paid = opts.paid && typeof opts.paid === 'object' ? opts.paid : null;
  const energyBefore = Number(pc.energy) || 0;
  const moodBefore = Number(pc.mood) || 0;
  // G213: metabolics_add_energy / _mood refuse a gain while dead or Super Pooped (js/metabolics.js).
  if (energy) gainMetabolic(pc, 'energy', energy);
  if (mood) gainMetabolic(pc, 'mood', mood);
  if (paid) {
    // What landed: metabolics_add_* returns the change after the cap (inc_metabolics.js 55-76).
    paid.energy = Math.max(0, (Number(pc.energy) || 0) - energyBefore);
    paid.mood = Math.max(0, (Number(pc.mood) || 0) - moodBefore);
    paid.xp = xp;
    paid.currants = currants;
    paid.favor = favorRewards.filter((entry) => entry.points);
  }
  if (xp) {
    pc.imagination = (pc.imagination || 0) + xp;
    pc.xp = (pc.xp || 0) + xp;
  }
  if (currants) {
    pc.currants = (pc.currants || 0) + currants;
    noteCurrants(pc, currants, 'quest', { l: opts.why || 'Quest reward' });
  }
  const favor = pc.giantFavor || pc.favor;
  if (favor && typeof favor === 'object') {
    for (const entry of favorRewards) {
      if (!entry.points) continue;
      // stats_add_favor_points('all', n) gives n to every Giant (inc_stats.js 956-961), as the
      // Street Creator trophies' 30 do (report 97); 'tii' is the save's 'ti'. In the game it caps
      // each Giant at its emblem target (inc_stats.js 975-976) through pc.addGiantFavor.
      const giants = entry.giant === 'all' ? ALL_GIANTS : [entry.giant === 'tii' ? 'ti' : entry.giant];
      if (typeof pc.addGiantFavor === 'function') pc.addGiantFavor(entry.giant === 'all' ? 'all' : giants[0], entry.points);
      else for (const g of giants) favor[g] = Math.max(0, Number(favor[g]) || 0) + entry.points;
    }
  }
  if (buffMultiplier > 1 && (energy || mood || xp || currants || favorPoints)) {
    pc.rewardBuffConsumed = true;
  }
  return pc;
}

/**
 * GSJS favor rewards are numeric buckets ({"0": {giant, points}}); older
 * callers pass a single {giant, points}. Returns every valid entry.
 */
export function questFavorEntries(favor) {
  if (!favor || typeof favor !== 'object') return [];
  const list = favor.points ? [favor] : Object.values(favor);
  return list
    .filter((entry) => entry && Number(entry.points) > 0 && String(entry.giant || '').trim())
    .map((entry) => ({ giant: String(entry.giant).trim(), points: Number(entry.points) }));
}

function questRewardRows(bucket) {
  if (!bucket || typeof bucket !== 'object') return [];
  return Array.isArray(bucket) ? bucket : Object.values(bucket);
}

const giantLabel = (giant) => giantDisplayName(giant || '');

/**
 * #705: a quest reward that is not an item in the pack but something the quest unlocks elsewhere
 * (ours: Glitch had no such reward). `rewards.unlock`: { label, icon, where, notice } or a list of
 * them. Each comes back as { label, icon, text, notice }: `text` for the award card ("Vine Radio,
 * waiting in Cultivate on your home street"), `notice` for the Activity line when the quest is done.
 */
export function questUnlockRows(unlock) {
  return (Array.isArray(unlock) ? unlock : unlock ? [unlock] : [])
    .map((row) => {
      const label = String(row?.label || '').trim();
      const where = String(row?.where || '').trim();
      return {
        label,
        icon: String(row?.icon || ''),
        text: where ? `${label}, waiting in ${where}` : label,
        notice: String(row?.notice || '').trim() || (where ? `Your ${label} is waiting in ${where}.` : `You got the ${label}.`),
      };
    })
    .filter((row) => row.label);
}

/** The Activity lines a turned-in quest's unlocks add (questUnlockRows `notice`). */
export function questUnlockNotices(summary = {}) {
  return (Array.isArray(summary?.unlocks) ? summary.unlocks : []).map((row) => row.notice).filter(Boolean);
}

/**
 * Reward lines for the award screen (screen-fx.js awardRewardTokens reads the
 * ` · `-joined subtitle). Nothing is applied.
 * @param {object} rewards  quest def rewards
 * @param {{ multiplier?: number }} [opts]
 */
export function questRewardSummary(rewards = {}, opts = {}) {
  const multiplier = Math.max(1, Number(opts.multiplier) || 1);
  const scaled = (value) => Math.max(0, roundTo5((Number(value) || 0) * multiplier));
  const summary = {
    xp: scaled(rewards?.xp),
    currants: scaled(rewards?.currants),
    mood: scaled(rewards?.mood),
    energy: scaled(rewards?.energy),
    favor: questFavorEntries(rewards?.favor).map((entry) => ({ giant: entry.giant, points: scaled(entry.points) })),
    items: questRewardRows(rewards?.items)
      .map((row) => ({
        classTsid: String(row?.class_tsid || row?.classTsid || ''),
        label: String(row?.label || row?.class_tsid || row?.classTsid || ''),
        count: Math.max(1, Math.floor(Number(row?.count) || 1)),
      }))
      .filter((row) => row.classTsid),
    recipes: questRewardRows(rewards?.recipes)
      // GSJS data names the recipe by its output class_tsid; rewards_deep_copy used recipe_id.
      .map((row) => ({
        recipeId: String(row?.recipe_id ?? row?.recipeId ?? row?.class_tsid ?? row?.classTsid ?? ''),
        label: String(row?.label || ''),
      }))
      .filter((row) => row.recipeId),
    unlocks: questUnlockRows(rewards?.unlock),
  };
  // #492: the award card takes these rows as they are (questAwardPayload `rewards`), one chip each
  // with its own icon (glitch-client Slug.as getIcon 223-245: a slug per reward, items with their icon).
  const rows = [];
  if (summary.xp) rows.push({ kind: 'img', amount: summary.xp, text: `+${summary.xp.toLocaleString('en-US')} iMG` });
  if (summary.currants) rows.push({ kind: 'currants', amount: summary.currants, text: `+${summary.currants.toLocaleString('en-US')} currants` });
  if (summary.mood) rows.push({ kind: 'mood', amount: summary.mood, text: `+${summary.mood} mood` });
  if (summary.energy) rows.push({ kind: 'energy', amount: summary.energy, text: `+${summary.energy} energy` });
  for (const entry of summary.favor) rows.push({ kind: 'favor', amount: entry.points, giant: entry.giant, text: `+${entry.points} ${giantLabel(entry.giant)} favor` });
  for (const item of summary.items) rows.push({ kind: 'item', amount: item.count, classTsid: item.classTsid, text: `${item.count}× ${item.label}` });
  for (const recipe of summary.recipes) rows.push({ kind: 'recipe', recipeId: recipe.recipeId, text: `Recipe: ${recipe.label || recipe.recipeId}` });
  for (const unlock of summary.unlocks) rows.push({ kind: 'unlock', icon: unlock.icon, text: unlock.text });
  summary.rows = rows;
  summary.lines = rows.map((row) => row.text);
  summary.subtitle = summary.lines.join(' · ');
  return summary;
}

/**
 * Full quest reward grant: everything applyRewards does, plus reward items
 * into ctx.inv (ctx.addItem(inv, classTsid, n) if given, otherwise plain
 * pack-map arithmetic) and recipe rewards through ctx.learnRecipe(id).
 * Returns the questRewardSummary of what was granted.
 * @param {object|null} pc
 * @param {object} rewards
 * @param {{ inv?: object, addItem?: Function, learnRecipe?: Function }} [ctx]
 */
export function applyQuestRewards(pc, rewards = {}, ctx = {}) {
  const bonus = questRewardModifier(pc?.imaginationUpgrades);
  const summary = questRewardSummary(rewards, {
    multiplier: Math.max(1, Number(pc?.rewardMultiplier) || 1) + bonus,
  });
  if (pc) applyRewards(pc, rewards, { bonus });
  if (ctx.inv) {
    for (const item of summary.items) {
      if (typeof ctx.addItem === 'function') ctx.addItem(ctx.inv, item.classTsid, item.count);
      else ctx.inv[item.classTsid] = (Number(ctx.inv[item.classTsid]) || 0) + item.count;
    }
  }
  if (typeof ctx.learnRecipe === 'function') {
    for (const recipe of summary.recipes) ctx.learnRecipe(recipe.recipeId, recipe);
  }
  return summary;
}

/**
 * @param {ReturnType<typeof createQuestState>} state
 * @param {string} classTsid
 */
export function getQuestProgress(state, classTsid) {
  const def = getQuestCatalog()[classTsid];
  const active = state.active[classTsid];
  if (!def) return null;
  return {
    def,
    active: !!active,
    completed: state.completed.includes(classTsid),
    progress: active ? { ...active.progress } : {},
    // #585: a saved quest without its progress (or a def without a list of steps) is still listed.
    requirements: (Array.isArray(def.requirements) ? def.requirements : []).filter(Boolean).map((r) => {
      const current = active
        ? active.progress?.[r.name] || 0
        : state.completed.includes(classTsid)
          ? r.num
          : 0;
      // #781: an order-gated row whose first half is done says so (js/quest-armed.js).
      const armed = active && current < (Number(r.num) || 1) ? armedStep(state, classTsid, r.name) : '';
      return { ...r, current, ...(armed ? { armed } : {}) };
    }),
  };
}

/**
 * Listable log rows for UI.
 * @param {ReturnType<typeof createQuestState>} state
 */
export function listQuestLog(state) {
  const cat = getQuestCatalog();
  const rows = [];
  for (const qid of Object.keys(state.active)) {
    // hide_questlog (inc_quests.js 175, 328, 390-409): the seasonal day quests never show in the log.
    if (cat[qid]?.hideQuestlog) continue;
    const p = getQuestProgress(state, qid);
    // A quest you are on is listed once, as active, even when `completed` also names it (a save that
    // holds both, 2026-11-08 "I can see that I have active quests, but cannot see any of them": the row
    // was drawn as done, so the footer counted it active while the Active tab stood empty).
    if (p) rows.push({ ...p, completed: false, status: 'active' });
  }
  for (const qid of new Set(state.completed)) {
    if (state.active?.[qid]) continue;
    const def = cat[qid];
    if (def && !def.hideQuestlog) {
      rows.push({
        def,
        active: false,
        completed: true,
        progress: {},
        requirements: (def.requirements || []).map((r) => ({ ...r, current: r.num })),
        status: 'completed',
      });
    }
  }
  return rows;
}

/**
 * The Quests sheet's order: the log newest first, as the client listed it (QuestManager.as
 * sortQuests 404-410: unfinished before finished, then offered_time DESCENDING). An active quest
 * goes by when it was taken (startedAt), a finished one by when it was finished (doneAt); one
 * without a time (an older save) goes by its place in the save, the later ones first.
 * @param {ReturnType<typeof createQuestState>} state
 */
export function listQuestLogNewestFirst(state) {
  const rows = listQuestLog(state);
  const activeIds = Object.keys(state.active || {});
  const doneIds = state.completed || [];
  const when = (row) => (row.status === 'active'
    ? Number(state.active[row.def.classTsid]?.startedAt) || 0
    : questDoneAt(state, row.def.classTsid));
  const place = (row) => (row.status === 'active' ? activeIds : doneIds).indexOf(row.def.classTsid);
  return rows
    .map((row) => ({ row, at: when(row), n: place(row) }))
    .sort((a, b) => (a.row.status === 'active' ? 0 : 1) - (b.row.status === 'active' ? 0 : 1) || b.at - a.at || b.n - a.n)
    .map((x) => x.row);
}

/**
 * Compact active-quest projection for the always-visible play HUD.
 * Keeps UI concerns out of the quest runner while providing stable progress values.
 * @param {ReturnType<typeof createQuestState>} state
 * @param {number} [limit=2]
 */
export function listQuestTracker(state, limit = 2) {
  const safeLimit = Math.max(0, Math.floor(Number(limit) || 0));
  return listQuestLog(state)
    .filter((row) => row.status === 'active')
    .sort((a, b) =>
      (Number(state.active[b.def.classTsid]?.startedAt) || 0) -
      (Number(state.active[a.def.classTsid]?.startedAt) || 0)
    )
    .slice(0, safeLimit)
    .map((row) => ({
      classTsid: row.def.classTsid,
      title: row.def.title || row.def.name || row.def.classTsid,
      requirements: row.requirements.map((req) => {
        const total = Math.max(0, Number(req.num) || 0);
        const current = Math.max(0, Math.min(total, Number(req.current) || 0));
        // #781: an order-gated row whose first half is done is half way, and says so.
        const shown = req.armed ? Math.max(current, total / 2) : current;
        return {
          name: req.name,
          desc: req.desc || req.name,
          current,
          total,
          percent: total > 0 ? Math.round((shown / total) * 100) : 100,
          ...(req.armed ? { armed: req.armed } : {}),
        };
      }),
    }));
}
