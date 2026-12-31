/**
 * What a tool does to a material, offered on the material itself (report #2107), as Glitch's stacks did:
 * Smelt on Metal Rock (metal_rock.js 93-130, "With a Smelter"), Crush on Beryl, Dullite, Sparkly and
 * Barnacles (beryl.js, barnacle.js 93-130, "With a Grinder") and Grind on Allspice (all_spice.js 201-226,
 * "With a Spice Mill"). So do the plain things a flavouring tool starts from: Change on Cherries (cherry.js 143-151),
 * Season on Plain Beans and Eggs (bean_plain.js 211-221, egg_plain.js 262-272), Tune on Plain Bubbles
 * (plain_bubble.js 211-219) and Gassify on General Vapour (general_vapour.js 181-189). The conditions and their words are the source's: hidden until the skill is known,
 * greyed out without a working tool.
 *
 * Glitch ran the tool on the whole stack at once. Here the row opens Make on that recipe, where the count,
 * the energy and the tool's wear are shown and the checks are; a material with several things to choose
 * from (Allspice's sixteen spices, a Cherry's fruits) opens its tool.
 *
 * Pure: features/pack-tool-verbs-feature.js reads the pack and opens Make.
 */
const crush = Object.freeze({ id: 'material_crush', label: 'Crush', tooltip: 'With a Grinder', tools: Object.freeze(['ore_grinder', 'grand_ol_grinder']), skill: 'refining_1', broken: 'You could crush this with a working Grinder.' });
const smelt = Object.freeze({ id: 'material_smelt', label: 'Smelt', tooltip: 'With a Smelter', tools: Object.freeze(['smelter']), skill: 'smelting_1', broken: 'You could smelt this with a working Smelter.' });
const grind = Object.freeze({ id: 'material_grind', label: 'Grind', tooltip: 'With a Spice Mill', tools: Object.freeze(['spice_mill']), skill: '', broken: 'You could grind this with a working Spice Mill.' });
const change = Object.freeze({ id: 'material_change', label: 'Change', tooltip: 'With a Fruit Changing Machine', tools: Object.freeze(['fruit_changing_machine']), skill: '', broken: 'You could change this with a working Fruit Changing Machine.' });
const seasonBean = Object.freeze({ id: 'material_season', label: 'Season', tooltip: 'Season to taste', tools: Object.freeze(['bean_seasoner']), skill: 'botany_1', broken: 'You could season this with a working Bean Seasoner.' });
const seasonEgg = Object.freeze({ id: 'material_season', label: 'Season', tooltip: 'Season to taste', tools: Object.freeze(['egg_seasoner']), skill: 'animalhusbandry_1', broken: 'You could season this with a working Egg Seasoner.' });
const tune = Object.freeze({ id: 'material_tune', label: 'Tune', tooltip: 'With a Bubble Tuner', tools: Object.freeze(['bubble_tuner']), skill: '', broken: 'You could tune this with a working Bubble Tuner.' });
const gassify = Object.freeze({ id: 'material_gassify', label: 'Gassify', tooltip: 'With a Gassifier', tools: Object.freeze(['gassifier']), skill: '', broken: 'You could gassify this with a working Gassifier.' });

export const MATERIAL_BUSY = 'You are too busy making something.';

/** class -> its verb and the recipe it opens ('' opens the tool, for a material with several). */
export const MATERIAL_VERBS = Object.freeze({
  metal_rock: Object.freeze({ verb: smelt, recipe: 'plain_metal', least: 5, few: 'You need at least five Metal Rocks to smelt.' }),
  beryl: Object.freeze({ verb: crush, recipe: 'crush_beryl' }),
  dullite: Object.freeze({ verb: crush, recipe: 'crush_dullite' }),
  sparkly: Object.freeze({ verb: crush, recipe: 'crush_sparkly' }),
  barnacle: Object.freeze({ verb: crush, recipe: 'crush_barnacle' }),
  all_spice: Object.freeze({ verb: grind, recipe: '' }),
  cherry: Object.freeze({ verb: change, recipe: '' }),
  bean_plain: Object.freeze({ verb: seasonBean, recipe: '' }),
  egg_plain: Object.freeze({ verb: seasonEgg, recipe: '' }),
  plain_bubble: Object.freeze({ verb: tune, recipe: '' }),
  general_vapour: Object.freeze({ verb: gassify, recipe: '' }),
});

/**
 * The material's row, or null. ctx: { have, knows(skill), working(tool), making }.
 * The source's order: the skill, the count, the tool, busy.
 */
export function materialVerb(classTsid, ctx = {}) {
  const row = Object.hasOwn(MATERIAL_VERBS, classTsid) ? MATERIAL_VERBS[classTsid] : null;
  if (!row) return null;
  const { verb } = row;
  if (verb.skill && !ctx.knows?.(verb.skill)) return null;
  const reason = row.least && !(ctx.have >= row.least) ? row.few : !verb.tools.some((t) => ctx.working?.(t)) ? verb.broken : ctx.making ? MATERIAL_BUSY : '';
  return { id: verb.id, label: verb.label, tooltip: verb.tooltip, enabled: !reason, reason };
}

/** What the row opens: { recipe } or { tool }, or null when it isn't that material's row. */
export function materialVerbOpens(classTsid, verbId) {
  const row = Object.hasOwn(MATERIAL_VERBS, classTsid) ? MATERIAL_VERBS[classTsid] : null;
  if (!row || row.verb.id !== verbId) return null;
  return row.recipe ? { recipe: row.recipe } : { tool: row.verb.tools[0] };
}
