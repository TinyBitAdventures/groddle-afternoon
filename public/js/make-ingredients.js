/**
 * #833: an ingredient in a recipe, as Glitch's Make window offered it (glitch-client, CC0):
 *   view/ui/making/MakingComponentUI.as  each ingredient row: its name opens Get Info (77, 312-324);
 *     when a recipe makes it and its tool works, a Make button ("Make More" once you carry some,
 *     159-217), else the reason why not (getToolString 222-286): no tool, a broken tool, the server's
 *     reason, a skill to learn, not discovered yet, not known.
 *   port/MakingDialog.as  Make opens that recipe as a new pane (startWithRecipeId 224-262,
 *     onRecipeClick 499-511) with "Making X for Y" under the title; Back goes to the recipe it came
 *     from (onBackClick 566+); the finished pane's Done reads "Back to making <parent>" (380-388).
 */

import { itemName as nameOfItem } from './item-names.js?v=02574403';

/** StringUtil.aOrAn: "a Knife & Board", "an Awesome Pot". */
export function aOrAn(word) {
  return /^[aeiou]/i.test(String(word || '').trim()) ? 'an' : 'a';
}

/**
 * The recipes that make `classTsid` ([{ key, recipe }]), leaving out the ones in `skip` (the recipe the
 * ingredient belongs to and those it came from, so a pair of recipes that make each other never loops).
 */
export function ingredientRecipes(classTsid, catalog = {}, skip = []) {
  const out = [];
  for (const [key, recipe] of Object.entries(catalog || {})) {
    if (skip.includes(key)) continue;
    if ((recipe?.outputs || []).some((o) => o?.classTsid === classTsid)) out.push({ key, recipe });
  }
  return out;
}

/**
 * getRecipeByOutputClass: Glitch's server sent one recipe for an output. With several here, the first of
 * ingredientSources wins, then one whose tool you carry, then the first.
 * `check(recipe)` is canCraft's answer for that recipe.
 */
export function pickIngredientRecipe(candidates = [], check = () => ({ ok: false }), classTsid = '') {
  if (!candidates.length) return null;
  const rows = candidates.map((c) => ({ ...c, check: check(c.recipe) || { ok: false } }));
  return ingredientSources(rows, (r) => rows.find((c) => c.recipe === r).check, classTsid)[0]
    || rows.find((r) => r.check.reason !== 'tool')
    || rows[0];
}

/**
 * #1889 (ours: Glitch crushed rock from the rock's own menu, so its Make window had no recipe for an element, and one
 * recipe for anything else): every way you can make `classTsid` now or once you find its ingredients, so Red Elements
 * offer Beryl, Sparkly and Dullite and not only the first of them. The ones whose ingredients you hold come first, then
 * the one that gives the most each time. [{ key, recipe, check }]
 */
export function ingredientSources(candidates = [], check = () => ({ ok: false }), classTsid = '') {
  const gives = (r) => (r.outputs || []).reduce((n, o) => n + (o?.classTsid === classTsid ? Number(o.qty) || 1 : 0), 0);
  return candidates
    .map((c) => ({ ...c, check: check(c.recipe) || { ok: false } }))
    .filter((r) => r.check.ok || r.check.reason === 'ingredients')
    .sort((a, b) => Number(Boolean(b.check.ok)) - Number(Boolean(a.check.ok)) || gives(b.recipe) - gives(a.recipe));
}

/** #1889: a source's name on its button: its recipe's, with the tool when two share it (Thread, from either Spindle). */
export function sourceName(recipe, sources = [], toolLabel = (id) => id) {
  const twin = sources.some((s) => s.recipe !== recipe && s.recipe.name === recipe.name);
  return twin ? `${recipe.name} (${toolLabel(recipe.tool)})` : recipe.name;
}

/**
 * MakingComponentUI getToolString, from canCraft's answer for the ingredient's recipe:
 *   { make: 'Make' | 'Make More' } when nothing but its own ingredients (or nothing) stands in the way,
 *   { reason: [parts] } otherwise, parts being strings and { item } (a Get Info link) or { skill }.
 * `have` is how many of the ingredient you carry; `toolLabel` and `skillName` name things.
 */
export function ingredientAction(check, { have = 0, toolLabel = (id) => id, skillName = (id) => id } = {}) {
  const c = check || { ok: false, reason: 'unknown' };
  const more = have > 0;
  if (c.ok || c.reason === 'ingredients') return { make: more ? 'Make More' : 'Make' };
  if (c.reason === 'tool') {
    const tool = c.tool;
    const label = toolLabel(tool);
    // Construction Tool and Woodworker: "Use a ..." (MakingComponentUI.as 275-277).
    const lead = tool === 'construction_tool' || tool === 'woodworker' ? 'Use' : 'You need';
    return { reason: [`${lead} ${aOrAn(label)} `, { item: tool, text: label }, ` to make ${more ? 'more of ' : ''}this`] };
  }
  if (c.reason === 'broken_tool') return { reason: [`You need a working ${toolLabel(c.tool)} to make this`] };
  if (c.reason === 'skill') return { reason: ['You need ', { skill: c.skill, text: skillName(c.skill) }, ' to make this'] };
  if (c.reason === 'undiscovered') return { reason: ["You haven't discovered this yet!"] };
  // recipe.disabled_reason: the server's own words (a season, a pouch to carry what it makes).
  if (c.msg && (c.reason === 'season' || c.reason === 'pouch')) return { reason: [c.msg] };
  return { reason: ["You don't know how to make this"] };
}

/**
 * I858 (ours, inventions make-machine-needs; Austin 2026-12-26 "Add the line"): what a machine takes for the ones you are still short of, so it can all be
 * gathered in one go: { more, inputs: [{ classTsid, qty }] } for `short` more of a machine's recipe. Glitch named the machine alone.
 */
export function machineNeeds(recipe, classTsid, short) {
  const n = Math.max(0, Math.floor(Number(short)) || 0);
  if (!n || !recipe?.inputs?.length) return null;
  const gives = Math.max(1, Number(recipe.outputs?.find((o) => o.classTsid === classTsid)?.qty) || 1);
  const times = Math.ceil(n / gives);
  return { more: n, times, inputs: recipe.inputs.map((i) => ({ classTsid: i.classTsid, qty: ingredientNeed(i.qty, times) })) };
}

/** An item's plural name (label_plural), as the Make window's subtitle and Done say it. */
export function pluralName(meta, classTsid) {
  return meta?.namePlural || meta?.label || (classTsid ? nameOfItem(classTsid, 2) : '');
}

/** onRecipeClick: "Making Buns for Sammiches". */
export const makingForLine = (childPlural, parentPlural) => `Making ${childPlural} for ${parentPlural}`;

/** MakingDialog 380-388: the finished pane's Done when it was made for another recipe. */
export const backToMakingLabel = (parentPlural) => `Back to making ${parentPlural}`;

/**
 * #833 follow-up (ours, inventions project-ask-make): a recipe opened from a street project's ask leads
 * back to that project: the finished pane's button and the Back pill's words.
 */
export const backToLabel = (label) => `Back to ${label}`;

/** MakingComponentUI getHasString: "You have 4", "You only have 1!", "You don't have any!". */
export function haveLine(have, need) {
  const n = Math.max(0, Math.floor(Number(have)) || 0);
  if (n >= need) return { text: `You have ${n}`, short: false };
  return { text: n === 0 ? "You don't have any!" : `You only have ${n}!`, short: true };
}

/**
 * #894 (idea I330, Austin 2026-12-02; the remake's own): the Make window's count goes past what you
 * can make now, so you can plan a batch: Make greys out while the count is too high and comes back
 * when it fits, and each ingredient row names the amount for the chosen count. Glitch hid the count
 * picker until you had every ingredient, and capped it at what you could make (MakingDetailsUI.as
 * setTitle 165-181: qp.visible only when missing_count is 0, qp.max_value = make_total).
 *
 * The highest count: the recipe's batch limit (task_limit after the batch-size cards, the most one
 * make can ever ask for; making.js recipeTaskLimit). A verb batch has none (Infinity: its pack and
 * energy set it), so it goes to MAKE_COUNT_FALLBACK (making.js DEFAULT_TASK_LIMIT, 99), or to what
 * you can make now when that is more.
 */
export const MAKE_COUNT_FALLBACK = 99;

/** The count row's top: the batch limit, never below 1 or what you can make now. */
export function makeCountCap(taskLimit, canMakeNow = 0) {
  const now = Math.max(0, Math.floor(Number(canMakeNow)) || 0);
  const limit = Number(taskLimit);
  const top = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : Math.max(MAKE_COUNT_FALLBACK, now);
  return Math.max(1, top, now);
}

/** A count typed or stepped to, kept within 1..cap. */
export function clampMakeCount(n, cap) {
  const want = Math.floor(Number(n)) || 1;
  return Math.max(1, Math.min(Math.max(1, cap), want));
}

/** Whether Make takes this count now: you can make at least one, and no more than you can. */
export const makeCountFits = (count, canMakeNow) => canMakeNow >= 1 && count <= canMakeNow;

/** The Make button's tip while the count is more than you can make now. */
export const makeTooManyLine = (canMakeNow) => (canMakeNow >= 1 ? `You can make up to ${canMakeNow} now.` : '');

/** #981: the recipe's per-make limit (task_limit after the batch-size cards), or null for a verb batch (no limit). */
const perMakeLimit = (taskLimit) => {
  const limit = Number(taskLimit);
  return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : null;
};

/** #981: the line for a count that stops at the per-make limit (MakingDetailsUI.as 174-175). */
export const makeAtATimeLine = (taskLimit) => {
  const limit = perMakeLimit(taskLimit);
  return limit ? `You can make ${limit} at a time.` : '';
};

/**
 * #981: how many the Make window says you can make. When the per-make limit is what sets the most,
 * Glitch said "You can make 20 at a time"; otherwise "up to" what you can make (MakingDetailsUI.as 168-177).
 */
export function makeHowManyLine(canMakeNow, taskLimit) {
  const now = Math.max(0, Math.floor(Number(canMakeNow)) || 0);
  const limit = perMakeLimit(taskLimit);
  return limit && now >= limit ? makeAtATimeLine(limit) : `You can make up to ${now}.`;
}

/** #981: whether the count row is held at the per-make limit (the + and a typed count stop there). */
export const makeCountAtLimit = (count, taskLimit) => {
  const limit = perMakeLimit(taskLimit);
  return Boolean(limit) && count >= limit;
};

/** How many of an ingredient the chosen count needs (an input's qty for each one made). */
export const ingredientNeed = (qtyEach, count) => Math.max(1, Math.floor(Number(qtyEach)) || 1) * Math.max(1, Math.floor(Number(count)) || 1);
