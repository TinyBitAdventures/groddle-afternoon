/**
 * Build the Craftybot job catalog from Tiny Speck's GameServerJS sources.
 *
 * Reads:
 *   items/catalog_craftytasking.js   1,162 static build specs (craftytasking_specs), one per
 *                                     item class, each the nested recipe tree the Crafty Bot
 *                                     walks (utils/craftytasking.js craftytasking_get_static_build_spec)
 *   public/assets/content/recipes.json the remake's recipe catalog (menu coverage only)
 *
 * Writes:
 *   public/assets/content/craftybot-specs.json
 *     { source, coverage, specs }: only the specs queueAdd accepts (a spec with
 *     `ingredients`, npc_crafty_bot.js queueAdd), stripped to the fields
 *     craftytasking_build_sequence reads (class_tsid, count, energy_cost,
 *     fuel_cost, tool, machine, recipe_id, ingredients, and the top-level
 *     required_ingredients it scans for elements), plus `full` (#954): the full containers
 *     the remake's recipe empties, from recipes.json.
 *
 * The catalog is evaluated in a node:vm sandbox; nothing from the Rhino host runs.
 *
 * Run from spike root:
 *   node build-craftybot.mjs          write the JSON and print coverage
 *   node build-craftybot.mjs --check  fail when the JSON on disk is stale
 */

import vm from 'node:vm';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const GSJS = process.env.GLITCH_GSJS || join(process.env.HOME || '', 'Documents/glitch-audit/glitch-GameServerJS');
const CATALOG = join(GSJS, 'items/catalog_craftytasking.js');
const OUT = join(root, 'public/assets/content/craftybot-specs.json');
const RECIPES = join(root, 'public/assets/content/recipes.json');

const ELEMENTS = new Set(['element_red', 'element_green', 'element_blue', 'element_shiny']);

export function loadCraftytaskingSpecs(file = CATALOG) {
  const src = readFileSync(file, 'utf8').replace(/^var craftytasking_specs = \{\};/m, '');
  const ctx = { craftytasking_specs: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'catalog_craftytasking.js' });
  return JSON.parse(JSON.stringify(ctx.craftytasking_specs));
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** The fields craftytasking_build_sequence(_step) and build_shopping_list_step read. */
export function stripSpec(spec, top = true) {
  const out = { class_tsid: spec.class_tsid, count: num(spec.count) };
  if (num(spec.energy_cost)) out.energy_cost = num(spec.energy_cost);
  if (num(spec.fuel_cost)) out.fuel_cost = num(spec.fuel_cost);
  if (spec.recipe_id != null) out.recipe_id = String(spec.recipe_id);
  if (spec.tool && spec.tool.class_tsid) {
    // #1817: Splendid Spindle spins thread identically to Spindle (like ore_grinder|grand_ol_grinder).
    const toolClass = spec.tool.class_tsid === 'spindle' ? 'spindle|splendid_spindle' : spec.tool.class_tsid;
    out.tool = { class_tsid: toolClass, wait_ms: num(spec.tool.wait_ms) };
    if (spec.tool.verb) out.tool.verb = spec.tool.verb;
    if (spec.tool.tool_wear != null) out.tool.tool_wear = num(spec.tool.tool_wear);
  }
  if (spec.machine && spec.machine.class_tsid) {
    out.machine = { class_tsid: spec.machine.class_tsid, wait_ms: num(spec.machine.wait_ms) };
    if (spec.machine.fuel_cost) out.machine.fuel_cost = num(spec.machine.fuel_cost);
  }
  if (top && spec.required_ingredients) {
    const req = {};
    for (const [k, v] of Object.entries(spec.required_ingredients)) req[k] = num(v);
    out.required_ingredients = req;
  }
  if (spec.ingredients) {
    out.ingredients = Object.keys(spec.ingredients)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => stripSpec(spec.ingredients[k], false));
  }
  return out;
}

function walk(spec, fn) {
  fn(spec);
  for (const ing of spec.ingredients || []) walk(ing, fn);
}

/**
 * #2033 (Austin Option A): recipes intentionally excluded from Crafty Bot (matching WorldModel.as
 * 596-597 and #1617): machine jobs (fuel_cell), furniture, and direct Ore Grinder rock crushes.
 */
function isExcludedCraftyRecipe(outClass, recipe) {
  if (!outClass || !recipe) return true;
  if (recipe.fuel || (recipe.inputs || []).some((i) => i.classTsid === 'fuel_cell')) return true;
  if (outClass.startsWith('furniture_') || outClass.startsWith('bag_furniture_') || outClass === 'bag_trophycase_made') return true;
  if (recipe.tool === 'ore_grinder' || recipe.tool === 'ore_grinder|grand_ol_grinder') return true;
  return false;
}

/**
 * Scale an already-built spec (base count >= 1) to `targetCount` for use as a nested ingredient,
 * matching utils/craftytasking.js craftytasking_get_build_spec_recurs (lines 231-233, 288, 325-330).
 */
function scaleNestedSpec(spec, targetCount) {
  const baseCount = Math.max(1, num(spec.count) || 1);
  const ratio = targetCount / baseCount;
  const out = { class_tsid: spec.class_tsid, count: targetCount };
  if (num(spec.energy_cost)) out.energy_cost = Math.round(num(spec.energy_cost) * ratio);
  if (num(spec.fuel_cost)) out.fuel_cost = Math.round(num(spec.fuel_cost) * ratio);
  if (spec.recipe_id != null) out.recipe_id = String(spec.recipe_id);
  if (spec.tool && spec.tool.class_tsid) {
    const baseWait = Math.max(0, num(spec.tool.wait_ms) - 300) / baseCount;
    out.tool = { class_tsid: spec.tool.class_tsid, wait_ms: Math.round(baseWait * targetCount) + 300 };
    if (spec.tool.verb) out.tool.verb = spec.tool.verb;
    if (spec.tool.tool_wear != null) out.tool.tool_wear = Math.round(num(spec.tool.tool_wear) * ratio);
  }
  if (spec.machine && spec.machine.class_tsid) {
    const baseWait = Math.max(0, num(spec.machine.wait_ms) - 300) / baseCount;
    out.machine = { class_tsid: spec.machine.class_tsid, wait_ms: Math.round(baseWait * targetCount) + 300 };
    if (spec.machine.fuel_cost) out.machine.fuel_cost = Math.round(num(spec.machine.fuel_cost) * ratio);
  }
  if (spec.ingredients) {
    out.ingredients = spec.ingredients.map((ing) => scaleNestedSpec(ing, Math.round(num(ing.count) * ratio)));
  }
  return out;
}

/**
 * #2033: synthesize a Crafty Bot spec from `recipes.json` for recipes missing from Tiny Speck's
 * stale catalog_craftytasking.js (the 29 late-Glitch cooking recipes 322-350 + Bog Sac Powder).
 */
function synthesizeSpecFromRecipe(classTsid, count, { specs, byOutput, wearingTools, seen = new Set() }) {
  const recipe = byOutput[classTsid];
  if (!recipe || isExcludedCraftyRecipe(classTsid, recipe) || seen.has(classTsid)) {
    return { class_tsid: classTsid, count };
  }
  const nextSeen = new Set(seen);
  nextSeen.add(classTsid);
  const outQty = Math.max(1, num(recipe.outputs?.[0]?.qty) || 1);
  const crafts = Math.ceil(count / outQty);
  const node = { class_tsid: classTsid, count };
  const energy = num(recipe.energyCost) * crafts;
  if (energy > 0) {
    node.energy_cost = energy;
    node.fuel_cost = energy;
  }
  node.recipe_id = String(recipe.id);
  if (recipe.tool) {
    const toolClass = recipe.tool === 'spindle' ? 'spindle|splendid_spindle' : recipe.tool;
    const waitMs = (num(recipe.waitMs) || 2000) * crafts + 300;
    node.tool = { class_tsid: toolClass, wait_ms: waitMs };
    if (wearingTools.has(toolClass) || wearingTools.has(recipe.tool)) {
      node.tool.tool_wear = crafts;
    }
  }
  node.ingredients = (recipe.inputs || []).map((inp) => {
    const need = (num(inp.qty) || 1) * crafts;
    if (specs[inp.classTsid]?.ingredients) return scaleNestedSpec(specs[inp.classTsid], need);
    const subRecipe = byOutput[inp.classTsid];
    if (subRecipe && !isExcludedCraftyRecipe(inp.classTsid, subRecipe) && !nextSeen.has(inp.classTsid)) {
      return synthesizeSpecFromRecipe(inp.classTsid, need, { specs, byOutput, wearingTools, seen: nextSeen });
    }
    return { class_tsid: inp.classTsid, count: need };
  });
  return node;
}

function collectLeafIngredients(spec, out = {}) {
  if (!spec.ingredients?.length) {
    out[spec.class_tsid] = (out[spec.class_tsid] || 0) + num(spec.count);
    return out;
  }
  for (const ing of spec.ingredients) collectLeafIngredients(ing, out);
  return out;
}

export function buildCraftybotCatalog(all, recipes = {}) {
  const specs = {};
  const keys = Object.keys(all).sort();
  const wearingTools = new Set();
  for (const k of keys) {
    if (!all[k]?.ingredients) continue;
    specs[k] = stripSpec(all[k]);
    walk(specs[k], (n) => {
      if (n.tool?.class_tsid && num(n.tool.tool_wear) > 0) wearingTools.add(n.tool.class_tsid);
    });
  }
  const byOutput = {};
  for (const r of Object.values(recipes)) for (const o of r.outputs || []) byOutput[o.classTsid] ||= r;
  // #2033 (Austin Option A): fill missing non-excluded recipes (29 late-Glitch cooking recipes + Bog Sac Powder)
  // that were added after Tiny Speck last regenerated catalog_craftytasking.js.
  const synthOutputs = Object.keys(byOutput).sort().filter((out) => !specs[out] && !isExcludedCraftyRecipe(out, byOutput[out]));
  for (const out of synthOutputs) {
    const built = synthesizeSpecFromRecipe(out, 1, { specs, byOutput, wearingTools });
    built.required_ingredients = collectLeafIngredients(built);
    specs[out] = built;
  }
  // Keep deterministic key order across specs.
  const orderedSpecs = Object.fromEntries(Object.keys(specs).sort().map((k) => [k, specs[k]]));
  for (const k of Object.keys(specs)) delete specs[k];
  Object.assign(specs, orderedSpecs);
  // #954: a craft whose remake recipe empties a full container (recipes.json plain_crystal: one Firefly
  // Jar of 7, as crystallizer.js crystalmalize 287-294 and onCrystalizeComplete 393-401 asked) gets the
  // same as `full`, so the bot fetches and empties one like the Make window. The source's specs never
  // named the jar (craftytasking_specs plain_crystal lists only the talc), which let it make crystals free.
  for (const s of Object.values(specs)) {
    walk(s, (n) => {
      const r = byOutput[n.class_tsid];
      if (!n.tool || !r || r.tool !== n.tool.class_tsid) return;
      const full = (r.inputs || []).filter((i) => i.full > 0).map((i) => ({ class_tsid: i.classTsid, count: num(i.qty) || 1, full: num(i.full) }));
      if (full.length) n.full = full;
    });
  }
  const coverage = {
    sourceSpecs: keys.length,
    queueable: Object.keys(specs).length,
    withMachineStep: 0,
    withElements: 0,
    withFirefly: 0,
    topTools: {},
    menu: 0,
    menuSkipped: { noRemakeRecipe: [], machineRecipe: [], furniture: [] },
  };
  for (const [k, s] of Object.entries(specs)) {
    let machine = false;
    let firefly = false;
    walk(s, (n) => {
      if (n.machine) machine = true;
      if (n.class_tsid === 'firefly') firefly = true;
    });
    if (machine) coverage.withMachineStep += 1;
    if (firefly) coverage.withFirefly += 1;
    if (Object.keys(s.required_ingredients || {}).some((c) => ELEMENTS.has(c))) coverage.withElements += 1;
    const tool = s.tool?.class_tsid || (s.machine ? `machine:${s.machine.class_tsid}` : 'none');
    coverage.topTools[tool] = (coverage.topTools[tool] || 0) + 1;
    // The client's Which tool? / Which recipe? lists (WorldModel.getRecipesByTool defaults):
    // catalog recipes only, no furniture outputs, no recipes with a fuel_cell input (machines).
    const recipe = byOutput[k];
    if (!recipe) coverage.menuSkipped.noRemakeRecipe.push(k);
    // build-recipes.mjs moves a machine recipe's fuel_cell input into `fuel`.
    else if (recipe.fuel || (recipe.inputs || []).some((i) => i.classTsid === 'fuel_cell')) coverage.menuSkipped.machineRecipe.push(k);
    else if (k.startsWith('furniture_') || k.startsWith('bag_furniture_')) coverage.menuSkipped.furniture.push(k);
    else coverage.menu += 1;
  }
  coverage.topTools = Object.fromEntries(Object.entries(coverage.topTools).sort((a, b) => b[1] - a[1]));
  return {
    source: 'glitch-GameServerJS items/catalog_craftytasking.js (craftytasking_specs), stripped by build-craftybot.mjs',
    coverage,
    specs,
  };
}

function main() {
  const all = loadCraftytaskingSpecs();
  const recipesRaw = existsSync(RECIPES) ? JSON.parse(readFileSync(RECIPES, 'utf8')) : {};
  const recipes = recipesRaw.recipes || recipesRaw;
  const out = buildCraftybotCatalog(all, recipes);
  const text = `${JSON.stringify(out)}\n`;
  if (process.argv.includes('--check')) {
    const disk = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (disk !== text) {
      console.error('craftybot-specs.json is stale: run node build-craftybot.mjs');
      process.exit(1);
    }
    console.log('craftybot-specs.json is current');
    return;
  }
  writeFileSync(OUT, text);
  const c = out.coverage;
  console.log(`source specs ${c.sourceSpecs}, queueable ${c.queueable}, in the job menu ${c.menu}`);
  console.log(`machine steps ${c.withMachineStep}, element jobs ${c.withElements}, firefly ${c.withFirefly}`);
  console.log(`menu skips: no remake recipe ${c.menuSkipped.noRemakeRecipe.length}, machine recipes ${c.menuSkipped.machineRecipe.length}, furniture ${c.menuSkipped.furniture.length}`);
  console.log(`wrote ${OUT} (${(text.length / 1024).toFixed(0)} KB)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
