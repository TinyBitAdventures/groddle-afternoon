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
 * getRecipeByOutputClass: Glitch's server sent one recipe for an output. With several here, the one
 * you can make wins (nothing but ingredients missing), then one whose tool you carry, then the first.
 * `check(recipe)` is canCraft's answer for that recipe.
 */
export function pickIngredientRecipe(candidates = [], check = () => ({ ok: false })) {
  if (!candidates.length) return null;
  const rows = candidates.map((c) => ({ ...c, check: check(c.recipe) || { ok: false } }));
  return rows.find((r) => r.check.ok || r.check.reason === 'ingredients')
    || rows.find((r) => r.check.reason !== 'tool')
    || rows[0];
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

/** An item's plural name (label_plural), as the Make window's subtitle and Done say it. */
export function pluralName(meta, classTsid) {
  return meta?.namePlural || meta?.label || classTsid || '';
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
