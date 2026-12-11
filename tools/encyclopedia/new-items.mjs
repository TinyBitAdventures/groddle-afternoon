/**
 * #912 (Austin 2026-12-02, idea I341): items made for Groddle, which Tiny Speck's game never had,
 * get encyclopedia pages of their own with a "New in the remake" tag, and a list page. Which items:
 * every kept entry of the inventions register (tools/inventions/inventions.json, status kept)
 * that names `items`. Each row points into the game for the item's words and numbers:
 *
 *   { "id": "<class>", "def": "<file>#<SYMBOL>[.<key>]",       label, namePlural, desc, baseCost, stackMax, tags
 *     "recipe": "<file>#<SYMBOL>",                             a recipe that makes it (optional)
 *     "quest": "<file>#<SYMBOL>",                              a quest that gives it (optional)
 *     "how": "<our words>", "price": "<file>#<SYMBOL>",         a way no game table says ({price} filled in)
 *     "basedOn": "<GSJS class>",                               the Tiny Speck item it is drawn from
 *     "use": ["<our words>", ...],                             what it is for, a line each (idea I382)
 *     "search": "<words>",                                     more words the encyclopedia's search finds it by
 *     "styles": "<file>#<SYMBOL>" }                            the looks Change Style gives it (#960:
 *                                                              [{ cls, credits }], priced as js/furniture-upgrades.js styleCurrants)
 *
 * Its picture is assets/sprites/icons/<class>.webp, or the def's own `icon` (a site path) when it wears
 * another item's art (the Groddle Gazette wears Tiny Speck's note_hint).
 *
 * The other ways are read from the game: the vendors' seasonal stock (js/seasons.js SEASONAL_STOCK)
 * and the season's own sources (seasonalSources). Nothing here lists the items themselves.
 * tools/catalog/build.mjs draws the pages (newItemPage, newListPage).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The status key the pages and the catalog's pill use (parts.mjs STATUS). */
export const NEW_STATUS = 'new_remake';
/** The list page, under encyclopedia/items/. */
export const NEW_LIST_DIR = 'new-in-the-remake';

/** A season's own source codes (js/seasons.js seasonalSources), in our words. */
const SOURCE_WORDS = {
  'season:pot_luck_squeeze': 'Now and then a dressed Chicken lets one go when you squeeze it, during Pot Luck Day.',
  'season:new_ur_midnight': 'Yours for seeing a Groddle midnight on December 31.',
};

/** `<file>#<SYMBOL>[.<key>...]` in the game, its value. */
async function pointer(root, ref) {
  const [file, path] = String(ref || '').split('#');
  if (!file || !path) throw new Error(`new-items: bad pointer ${ref}`);
  const abs = join(root, file);
  if (!existsSync(abs)) throw new Error(`new-items: no file ${file}`);
  const mod = await import(pathToFileURL(abs).href);
  let v = mod;
  for (const k of path.split('.')) v = v?.[k];
  if (v == null) throw new Error(`new-items: ${ref} is not in the game`);
  return v;
}

/**
 * The made items, sorted by name: { id, entry, name, plural, desc, baseCost, stackMax, tags, icon,
 * recipe, quest, how, use: [words], search, basedOn, sold: [{ store, label, season, price }], sources: [words] }.
 * `isGsjsItem(id)` says Tiny Speck's game has the class (a row naming one is refused).
 */
export async function loadNewItems(root, { isGsjsItem = () => false } = {}) {
  const register = JSON.parse(readFileSync(join(root, 'tools', 'inventions', 'inventions.json'), 'utf8'));
  const seasons = await import(pathToFileURL(join(root, 'public', 'js', 'seasons.js')).href);
  const vendor = await import(pathToFileURL(join(root, 'public', 'js', 'vendor.js')).href);
  const out = [];
  for (const entry of register.entries || []) {
    if (entry.status !== 'kept' || !Array.isArray(entry.items)) continue;
    for (const row of entry.items) {
      if (isGsjsItem(row.id)) throw new Error(`new-items: ${row.id} (${entry.id}) is Tiny Speck's item, not ours`);
      const def = await pointer(root, row.def);
      const sold = [];
      for (const [season, stores] of Object.entries(seasons.SEASONAL_STOCK)) {
        for (const [store, offers] of Object.entries(stores)) {
          for (const o of offers) {
            if (o.classTsid === row.id) sold.push({ store, label: vendor.VENDOR_PROFILES[store]?.label || store, season: seasons.SEASONS[season]?.label || season, price: o.cost });
          }
        }
      }
      const sources = seasons.seasonalSources().filter(([id, code]) => id === row.id && SOURCE_WORDS[code]).map(([, code]) => SOURCE_WORDS[code]);
      const recipe = row.recipe ? await pointer(root, row.recipe) : null;
      const quest = row.quest ? await pointer(root, row.quest) : null;
      const price = row.price ? await pointer(root, row.price) : null;
      const styles = row.styles ? await pointer(root, row.styles) : null;
      const upgrades = styles ? await import(pathToFileURL(join(root, 'public', 'js', 'furniture-upgrades.js')).href) : null;
      out.push({
        id: row.id,
        entry: entry.id,
        name: String(def.label || row.id),
        plural: String(def.namePlural || ''),
        desc: String(def.desc || ''),
        baseCost: Number(def.baseCost) || 0,
        stackMax: Number(def.stackMax) || 0,
        tags: [...(def.tags || [])],
        // A site path when the def names its own picture (another item's art), '' for the class's own icon.
        icon: typeof def.icon === 'string' && def.icon !== `assets/sprites/icons/${row.id}.webp` ? def.icon : '',
        recipe,
        recipeSeason: recipe?.season ? seasons.SEASONS[recipe.season]?.label || recipe.season : '',
        quest,
        how: row.how ? String(row.how).replaceAll('{price}', Number(price).toLocaleString('en-US')) : '',
        use: (Array.isArray(row.use) ? row.use : row.use ? [row.use] : []).map(String),
        search: String(row.search || ''),
        basedOn: row.basedOn || '',
        styles: (styles || []).map((s) => ({ cls: String(s.cls), currants: upgrades.styleCurrants(s.credits) })),
        sold,
        sources,
      });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}
