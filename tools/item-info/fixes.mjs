import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * I1329 (Austin 2026-12-31): only the last words of a Petrified Rock's story say it can be cracked open, and
 * nothing says how or with what, so its tips start with that. The tools are petrified_rock_base valid_tools
 * (js/artifacts.js CRACK_TOOLS): each named kind covers its better one (Fancy Pick, Class Axe, Ace of Spades...).
 */
export const CRACK_TIP = 'Open its menu in your pack and choose Crack. Any working Pick, Hatchet, Shovel, Hoe or Grinder will do. Larger rocks hold more.';
const crackTip = (type) => {
  const feats = `out.push([${type}, "Petrified Rocks are awarded`;
  return Object.freeze([Object.freeze([feats, `out.push([2, "${CRACK_TIP}"]);\n\t${feats}`])]);
};

/**
 * Tiny Speck's getDescExtras lines that disagree with their own game code, mended wherever the remake
 * shows them: the Get Info window (tools/item-info/build.mjs, item-info.json) and the item catalog and
 * encyclopedia pages (tools/catalog/build.mjs readExtras). Each row is [from, to] on the item's source
 * text; a row whose `from` is gone throws, so a re-import can't drop the mend silently.
 */
export const EXTRA_FIXES = Object.freeze({
  petrified_rock_small: crackTip(0),
  petrified_rock_medium: crackTip(2),
  petrified_rock_large: crackTip(2),
  // #908: getDescExtras (items/npc_smuggler.js 1448) says Level 12, but the give Smuggler lets level 11
  // through (onPlayerCollision 418, `pc.stats.level < 11`), as the remake does (js/smuggling.js SMUGGLER.minLevel).
  npc_smuggler: Object.freeze([
    ['(pc.stats_get_level() < 12)', '(pc.stats_get_level() < 11)'],
    ['at least Level 12 to entice', 'at least Level 11 to entice'],
  ]),
});

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets', 'content');
let taught = null;

/**
 * Recipe id -> the title of the quest that teaches it (recipes.json taughtBy, quests.json title), read
 * once. The Beaker hint (chat 12-02, Austin 12-03): Sparkle Powder's tip "The recipe for this will
 * become available after you use the Beaker a bit more" (items/sparkle_powder.js 505) sent a player
 * through 35 batches, but uses never count: the recipe comes from finishing Master the Beaker
 * (quests/intermediateadmixing_make_more_powders.js onComplete making_try_learn_recipe(169)).
 */
export function questTaughtRecipes() {
  if (taught) return taught;
  taught = new Map();
  try {
    const recipes = JSON.parse(readFileSync(join(CONTENT, 'recipes.json'), 'utf8'));
    const quests = JSON.parse(readFileSync(join(CONTENT, 'quests.json'), 'utf8'));
    for (const r of Object.values(recipes.recipes || recipes)) {
      const title = r?.taughtBy ? quests[r.taughtBy]?.title : null;
      if (r?.id != null && title) taught.set(String(r.id), title);
    }
  } catch {
    /* no content beside the tools: no quest names */
  }
  return taught;
}

/** A tip line "use the <tool> a bit more" for a quest-taught recipe, naming that quest instead. */
const BIT_MORE = /(making_recipe_is_known\("(\d+)"\)\) out\.push\(\[2, ")The recipe for this will become available after you use the (?:[^"\\]|\\.)* a bit more\.("\]\);)/g;

/** The item's source text with its EXTRA_FIXES applied, and a quest-taught recipe's tip naming its quest. */
export function fixExtrasSource(id, text) {
  let out = text;
  for (const [from, to] of EXTRA_FIXES[id] || []) {
    if (out.split(from).length !== 2) throw new Error(`EXTRA_FIXES ${id}: "${from}" is not in its source once any more`);
    out = out.replace(from, to);
  }
  const quests = questTaughtRecipes();
  out = out.replace(BIT_MORE, (all, head, recipeId, tail) => {
    const title = quests.get(recipeId);
    return title ? `${head}You learn this recipe by finishing the quest <b>${title.replace(/["\\<>]/g, '')}</b>.${tail}` : all;
  });
  return out;
}
