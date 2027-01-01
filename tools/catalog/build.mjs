/**
 * The Item Catalog: every item in Tiny Speck's game code, with its status in
 * the remake, generated from the game data at build time. It is the
 * encyclopedia's Items section (/encyclopedia/items/, Austin 2026-11-02; it
 * was /items/ until then, and the site repo's MovedPages sends the old
 * addresses here).
 *
 *   public/encyclopedia/items/data.json         the list the catalog page renders
 *   public/encyclopedia/items/index.html        the catalog (grid, search, filters)
 *   public/encyclopedia/items/<id>/index.html   one page per item
 *   public/encyclopedia/items/facts.json        each page's facts, for the encyclopedia's search (#668)
 *
 *   node tools/catalog/build.mjs          write the files
 *   node tools/catalog/build.mjs --check  exit 1 if any file is stale
 *
 * Sources (all read, nothing written outside public/encyclopedia/items/):
 *  - glitch-GameServerJS/items/<id>.js: name_single, name_plural, description,
 *    base_cost, stackmax, parent_classes, tags, verbs.<id> name/tooltip/sort_on
 *    and the generated info lines in getDescExtras (e.g. items/apple.js:3-18,
 *    30-232, 279-293). Text only; nothing is evaluated.
 *  - items/catalog_tags.js item_tags (read through tools/inventory/gsjs-data.mjs).
 *  - research/coverage/inventory.sqlite entities (kind 'item'): status and
 *    register row. Which classes are items at all (no NPCs, no include/) and
 *    which are server plumbing ('excluded') is the inventory's judgement.
 *  - the remake: js/vendor.js VENDOR_PROFILES (from store-catalog.js), the Fox
 *    Ranger and Bureaucratic Hall stores, assets/content/recipes.json,
 *    making-items.json (food and drink use), buffs.json, js/buffs.js, the
 *    harvest systems (trants, mining, resource nodes, soil) and
 *    tools/job-obtainable.mjs supplyConversions (garden, transforms, machines);
 *    the Race Ticket Dispenser (js/races.js RACE_STORE_ITEMS), Imagination
 *    cards that put an item in your pack (js/imagination-data.js, dealt per
 *    js/imagination-remake.js), the items and rewards of quests the game
 *    offers (quests.json, the inventory's quest status), the Party Spaces'
 *    goods, the Street Creator Trophies and the Glitchmas Cracker's table;
 *    then tools/catalog/handouts.mjs for what a person or scene hands over
 *    (G1021: never the file name of whatever gave it).
 *
 * Words about the original game on the pages are Tiny Speck's, from GSJS.
 * Words about the remake are ours.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { siteNav } from '../changelog/build.mjs';
import { committedMap, keyAssetUrls, mapTags } from '../data-versions/build.mjs';
import { keyOf as moduleKeyOf, sharedLink } from '../module-keys/build.mjs';
import { literalFrom, readItemTags } from '../inventory/gsjs-data.mjs';
import { supplyConversions } from '../job-obtainable.mjs';
import { loadEncyclopedia } from '../encyclopedia/data.mjs';
import { imageSize } from '../image-size.mjs';
import { whereToFind } from '../encyclopedia/where-to-find.mjs';
import { convWords } from '../encyclopedia/made-from.mjs';
import { holidayNameForSource, holidaysOfItem, seasonalItemDef } from '../encyclopedia/holidays.mjs';
import { streetsWithIt } from '../encyclopedia/streets.mjs';
import { sectionRow } from '../encyclopedia/section-row.mjs';
import { SEED_CATALOG, growHoursToMs } from '../../public/js/garden.js?v=e14b05cc';
import { formatInfoTime } from '../../public/js/item-info.js?v=81fa8431';
import { fillTooltip, foodEatTooltip, inRemake, makeParts, sep, statusLabel, verbRow } from '../encyclopedia/parts.mjs';
import { neverReleased, neverReleasedNote, neverReleasedTag } from '../encyclopedia/never-released.mjs';
import { WHY_NOT, hasPage, loadWhyNot, shownStatus } from './why-not.mjs';
import { REMAKE_QUESTS, UNSHIPPED_QUESTS, questStatusOf } from '../encyclopedia/unshipped-quests.mjs';
import { loadCosts } from './costs.mjs';
import { loadHero } from './hero.mjs';
import { pageArt, srcsetAttrs } from '../page-art/index.mjs';
import { loadUses } from './uses.mjs';
import { fixExtrasSource } from '../item-info/fixes.mjs';
import { dropBoilerplate, factsFile, pageFacts } from '../encyclopedia/search-facts.mjs';
import { loadHandouts } from './handouts.mjs';
import { codeIndex, staleNotes } from './note-refs.mjs';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../repos.mjs';
import { FURNITURE_PAGE, galleryAnchor, hasAnimatedStyle, hasLitStyle, stylesSection } from './styles.mjs';
import { isAnimated, previewFigure } from './anim-preview.mjs';
import { NEW_LIST_DIR, NEW_STATUS, loadNewItems } from '../encyclopedia/new-items.mjs';
import { itemIcon, picture } from '../encyclopedia/data.mjs';
import { nearWords } from '../encyclopedia/stores.mjs';
import { plannerData, plannerJson } from './planner.mjs';
import { plan as planFor, planHtml } from '../../public/encyclopedia/planner-core.js?v=5dc16046';
import { howLinks } from '../encyclopedia/guides.mjs';
import { auctionable } from '../../public/js/auctions.js?v=06872c89';
import { ticketPlayers } from '../../public/js/races.js?v=9f77d5be';
import { STREET_SPIRIT_VARIANTS } from '../../public/js/street-spirits.js?v=4f233f1d';
import { BALL_NANDU_NOTE, BALL_NANDU_OURS } from '../../public/js/small-items.js?v=55744f88';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const pub = join(root, 'public');
const AUDIT = join(root, '..');
export const GSJS = join(AUDIT, 'glitch-GameServerJS');
/** INVENTORY_DB=<path> reads another copy, as tools/inventory/build.mjs writes one (check a lane's overrides before the shared DB is rebuilt). */
export const INVENTORY_DB = process.env.INVENTORY_DB || join(AUDIT, 'research', 'coverage', 'inventory.sqlite');
const OUT = 'encyclopedia/items';
const ICONS = join(pub, 'assets', 'sprites', 'icons');
const js = (name) => join(pub, 'js', name);
const content = (name) => JSON.parse(readFileSync(join(pub, 'assets', 'content', name), 'utf8'));
const DRAWN_FOR_GRODDLE_LOST_ICONS = (() => {
  const path = join(root, 'tools', 'provenance', 'made-sprites.json');
  if (!existsSync(path)) return new Set();
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const ids = new Set();
  for (const [id, entry] of Object.entries(raw.sprites || {})) {
    if (Array.isArray(entry?.uses) && entry.uses.some((u) => /\bregister G174\b/.test(String(u)))) {
      ids.add(id);
    }
  }
  return ids;
})();

/* -- Text helpers --------------------------------------- */

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => Number(n).toLocaleString('en-US');
const andList = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
const orList = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}`);
const article = (name) => (/^[aeiou]/i.test(name) ? 'an' : 'a');

/** A GSJS string literal ("..." with JSON escapes), decoded. */
function jsString(raw) {
  try { return JSON.parse(raw); } catch { return raw.slice(1, -1); }
}

/** `var name = <scalar>;` at the start of a line. */
function scalarVar(text, name) {
  const m = new RegExp(`^var ${name}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*"|[^;\\n]+)`, 'm').exec(text);
  if (!m) return undefined;
  const raw = m[1].trim();
  return raw.startsWith('"') ? jsString(raw) : raw;
}

function arrayVar(text, name) {
  const at = text.search(new RegExp(`^var ${name}\\s*=\\s*\\[`, 'm'));
  if (at < 0) return [];
  const lit = literalFrom(text, at, '[');
  return lit ? [...lit.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => jsString(`"${m[1]}"`)) : [];
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/**
 * GSJS text with its small markup (<i>, <b>, <br>, <a glitch="item|x">) made
 * safe: item links point at that item's catalog page when it has one, every
 * other tag is dropped and the rest is escaped. Blank lines become paragraphs.
 */
export function gsjsHtml(text, linkItem) {
  const out = [];
  let open = null;
  const re = /<(\/?)([a-z]+)([^>]*)>/gi;
  let at = 0;
  let m;
  const src = String(text ?? '').replace(/\r\n?/g, '\n');
  while ((m = re.exec(src))) {
    out.push(esc(src.slice(at, m.index)));
    at = re.lastIndex;
    const [, close, tagRaw, attrs] = m;
    const tag = tagRaw.toLowerCase();
    if (tag === 'i' || tag === 'b') out.push(`<${close}${tag === 'i' ? 'em' : 'strong'}>`);
    else if (tag === 'br') out.push('\n');
    else if (tag === 'a' && !close) {
      const id = /glitch="item\|([a-z0-9_]+)"/.exec(attrs)?.[1];
      const href = id ? linkItem(id) : null;
      if (href) { out.push(`<a href="${href}">`); open = 'a'; } else open = 'skip';
    } else if (tag === 'a' && close) {
      if (open === 'a') out.push('</a>');
      open = null;
      // Tiny Speck's peat text runs a link into the next word ("Shovel</a>or", items/peat_1.js:608).
      if (/^[a-z]/i.test(src.slice(at))) out.push(' ');
    }
  }
  out.push(esc(src.slice(at)));
  return out.join('').trim().split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => p.replace(/\n/g, '<br />'));
}
const plainText = (text) => String(text ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/* -- Original game: GSJS items/*.js ------------------------- */

/**
 * #964: a verb whose conditions return { state: null } before anything else never showed in Glitch's
 * menus (the Crafty Bot's Teach and Stop Crafting, "Disabling for now", npc_crafty_bot.js 500-503 and
 * 565-568), so the pages leave it out.
 */
export function disabledVerb(lit) {
  return /^\t"conditions"\s*:\s*function\s*\([^)]*\)\s*\{(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*return\s*\{\s*state\s*:\s*null\s*\}\s*;/m.test(String(lit || ''));
}

function readVerbs(text) {
  const verbs = [];
  for (const m of text.matchAll(/^verbs\.([a-z_0-9]+)\s*=\s*\{/gm)) {
    const lit = literalFrom(text, m.index) || '';
    const field = (k) => {
      const f = new RegExp(`^\\t"${k}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*"|[-0-9.]+|true|false)`, 'm').exec(lit);
      return f ? (f[1].startsWith('"') ? jsString(f[1]) : f[1]) : undefined;
    };
    const name = field('name');
    if (!name) continue;
    verbs.push({ id: m[1], name, tooltip: field('tooltip') || '', sort: Number(field('sort_on')) || 0, emote: field('is_emote') === 'true', disabled: disabledVerb(lit), line: lineOf(text, m.index) });
  }
  return verbs.sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
}

/** getDescExtras: the info lines the original's item page showed, in order (guards dropped). */
function readExtras(text) {
  const at = text.search(/^function getDescExtras\(pc\)\{/m);
  if (at < 0) return [];
  const body = literalFrom(text, at) || '';
  const lines = [...body.matchAll(/out\.push\(\[\d+,\s*("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => jsString(m[1]));
  return [...new Set(lines)];
}

/**
 * #798 (Austin's report G667): Teleportation Tokens were a paid web currency the remake does not
 * have, so pages leave out the verbs that spend one (teleportation_script.js and _imbued.js imbue,
 * "Spend a Teleportation Token...") and reword descriptions that offer one, as build-quests.mjs
 * TEXT_OVERRIDES rewords quest text about systems the remake lacks (Austin 2026-10-31).
 */
export const ABSENT_SYSTEM_VERB = /teleportation token/i;
export const ITEM_TEXT_OVERRIDES = Object.freeze({
  teleportation_script: [['as long as you have a Teleportation Token or the energy to pay', 'as long as you have the energy to pay']],
  // #1399 (Austin 2026-12-16, Option B): fix original "Aquire" typo in Bead of Nyanite Necklace.
  artifact_necklace_amazonite_piece: [['Aquire 17 of them', 'Acquire 17 of them']],
});
/**
 * A note from the archive under "In the remake", where players read the item's page: facts about
 * the item the archive gets wrong or that players ask about (the Ball: who the "Ball" on Nandu
 * Pitha was, Austin 2026-12-06).
 */
export const ITEM_ARCHIVE_NOTES = Object.freeze({
  ball: Object.freeze([BALL_NANDU_NOTE, BALL_NANDU_OURS]),
});

function overrideDesc(id, desc) {
  let out = desc;
  for (const [from, to] of ITEM_TEXT_OVERRIDES[id] || []) {
    if (!out.includes(from)) throw new Error(`ITEM_TEXT_OVERRIDES ${id}: "${from}" is not in its description any more`);
    out = out.split(from).join(to);
  }
  return out;
}

export function readGsjsItem(id) {
  const file = `items/${id}.js`;
  const text = readFileSync(join(GSJS, file), 'utf8');
  const descAt = text.search(/^var description\s*=/m);
  return {
    id,
    file,
    descLine: descAt >= 0 ? lineOf(text, descAt) : null,
    name: scalarVar(text, 'name_single') || scalarVar(text, 'label') || id,
    plural: scalarVar(text, 'name_plural') || '',
    desc: overrideDesc(id, scalarVar(text, 'description') || ''),
    baseCost: Number(scalarVar(text, 'base_cost')) || 0,
    stackmax: Number(scalarVar(text, 'stackmax')) || 0,
    parents: arrayVar(text, 'parent_classes'),
    // Carried in the pack (takeable parent or include/takeable.js), as against street objects.
    takeable: arrayVar(text, 'parent_classes').includes('takeable') || /^\/\/#include .*takeable/m.test(text),
    tags: arrayVar(text, 'tags'),
    verbs: readVerbs(text).filter((v) => !v.disabled && !ABSENT_SYSTEM_VERB.test(v.tooltip)),
    extras: readExtras(fixExtrasSource(id, text)),
  };
}

/* -- Inventory ----------------------------------------- */

export function readInventory(path = INVENTORY_DB) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const rows = db.prepare("SELECT id, name, status, register FROM entities WHERE kind = 'item' ORDER BY id").all();
    return new Map(rows.map((r) => [r.id, { status: r.status, register: r.register || '' }]));
  } finally {
    db.close();
  }
}

/* -- Statuses and categories ---------------------------- */

export const STATUSES = [
  { key: 'source', label: 'In the remake', short: 'In the remake' },
  { key: 'missing', label: 'Not yet', short: 'Not yet' },
  { key: 'multiplayer', label: 'In multiplayer', short: 'In multiplayer' },
  { key: 'lost', label: 'Lost', short: 'Lost' },
  { key: 'unbuilt_original', label: 'Never finished', short: 'Never finished' },
  // Austin 2026-12-07: the items the inventory left out, by why they are not in Groddle (why-not.mjs).
  { key: 'retired_original', label: 'Retired', short: 'Retired' },
  { key: 'staff_gift', label: 'Staff gift', short: 'Staff gift' },
  { key: 'staff_only', label: 'Staff only', short: 'Staff only' },
];
const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

/** What the item page says about each status, in our own words. */
const STATUS_TEXT = {
  source: 'This item is in the remake.',
  missing: WHY_NOT.not_yet.line,
  multiplayer: 'In the remake between real players: it only does anything with someone else to give it to, so it works in multiplayer and not in solo play.',
  // Not in Groddle: the reason's own line (tools/catalog/why-not.mjs), the same on the page's head and here.
  lost: WHY_NOT.lost.line,
  unbuilt_original: WHY_NOT.unfinished.line,
  retired_original: WHY_NOT.retired.line,
  staff_gift: WHY_NOT.gift.line,
  staff_only: WHY_NOT.staff_tool.line,
};

/**
 * Our own grouping for the catalog filter, from each item's GSJS tags
 * (items/<id>.js `tags` plus catalog_tags.js) and parent classes. First match wins.
 */
const CATEGORY_RULES = [
  ['Musicblocks', ['musicblock'], ['musicblock_base']],
  ['Drinks', ['drink'], ['drink']],
  ['Food', ['food'], ['food']],
  ['Tools', ['tool', 'premiumtool', 'cookingtool'], ['tool_base', 'hatchet', 'pick', 'shovel', 'hoe', 'watering_can', 'scraper', 'ore_grinder', 'spindle']],
  ['Potions and powders', ['potion', 'powder', 'tinctures_potions', 'tincture'], ['potion_base', 'powder_base', 'tincture_base', 'mg_potion_base']],
  ['Alchemy', ['alchemy', 'compound', 'element', 'gassesbubbles', 'gas', 'bubble'], ['compound_base', 'element_base']],
  ['Garden', ['seed', 'crop', 'herb', 'herb_seed', 'croppery_gardening_supplies', 'herbalism_supplies', 'bean', 'garden'], ['seed_base', 'crop_base', 'herb_base', 'bean_base']],
  ['Animals', ['animals', 'herdkeeping', 'herdkeepingsupplies', 'babyanimal', 'animal', 'egg', 'animalproduct'], ['takeable_animals', 'magic_animal_stick']],
  ['Resources', ['basic_resource', 'advanced_resource', 'natural-resources', 'mining', 'mineable', 'metal', 'gem', 'earth', 'peat', 'woodproduct', 'metalproduct', 'rock', 'barnacle', 'firebogproduct', 'trantproduct', 'crystal', 'fuel', 'jellisac'], ['peat_base', 'petrified_rock_base']],
  ['Machines', ['machineparts_products', 'blockmaker', 'fuelmaker', 'metalmachine', 'woodworker'], ['machine_part_base', 'machine_base']],
  ['Artifacts', ['artifact', 'artifactpiece'], []],
  ['Trophies', ['trophy', 'trophypiece'], ['trophy_base', 'trophy_piece']],
  ['Emblems and icons', ['emblem', 'icon', 'emblems_icons'], ['emblem_base', 'icon_base']],
  ['Furniture and home', ['furniture', 'cabinet', 'house', 'trophycase', 'furniture_interactable', 'proto', 'treehouse', 'furniture_placed_normally'], ['furniture_base', 'proto', 'bag_cabinet_base', 'bag_trophycase_base', 'bag_furniture_cabinet_base']],
  ['Bags', ['bag', 'pack'], ['bag_generic', 'bag_bigger', 'bag_toolbox_base']],
  ['Toys and games', ['toys', 'games', 'game', 'doll', 'dice', 'cubimal'], ['doll', 'rare_doll', 'cubimal_package_base']],
  ['Cards and tickets', ['upgrade_card', 'ticket', 't2p', 'races', 'gameshowticket', 'party'], ['paradise_ticket', 'race_ticket', 'party_pack']],
  ['Keys', ['key'], ['door_key_base']],
  ['Holidays', ['zilloween', 'glitchmas', 'egghunt', 'xmas'], []],
  ['Mental items', ['mental'], ['mental_item_base']],
];
export const CATEGORIES = [...CATEGORY_RULES.map(([name]) => name), 'Street objects', 'Other'];

export function categoryOf(item) {
  const tags = new Set(item.tags);
  const parents = new Set(item.parents.slice(1));
  for (const [name, tagList, parentList] of CATEGORY_RULES) {
    if (tagList.some((t) => tags.has(t)) || parentList.some((p) => parents.has(p))) return name;
  }
  return item.takeable === false ? 'Street objects' : 'Other';
}

/* -- Icons --------------------------------------------- */

function pngSize(path) {
  const s = imageSize(path);
  return s ? { w: s.w, h: s.h } : null;
}

/**
 * Lost artifacts the original drew as a Large Petrified Rock (register G174).
 * Their item SWFs (GSJS asset_swf_v items/2012-12/artifact_*.swf) were never
 * archived, and Tiny Speck's own icon for each, captured by the Wayback on
 * 2013-11-19 at c2.glitch.bz/items/2012-12-06/<n>_<ts>_iconic.png (the <ts> is
 * the SWF's version stamp), is one and the same 40 x 40 picture: the Large
 * Petrified Rock (md5 f9cbda35..., all 38). Those captures are reference only
 * (research/catalog-icons-2026-10-27/raw/wayback-matches.txt); what ships is a
 * byte copy of the CC0 petrified_rock_large.webp and @3x.webp under each id.
 * id -> the capture's <n>_<ts>.
 */
export const ROCK_STAND_INS = Object.freeze({
  artifact_bag_of_tent_pegs: '5142_1354846617',
  artifact_ball_of_string: '5143_1354846702',
  artifact_bee_key: '5139_1354845888',
  artifact_bronze_ladle: '5137_1354845379',
  artifact_butterfly_windchimes: '5129_1354844799',
  artifact_button_bird: '5114_1354839779',
  artifact_button_cloud: '5113_1354839700',
  artifact_button_frog: '5112_1354839627',
  artifact_button_wasp: '5115_1354839861',
  artifact_carved_ear: '5117_1354840065',
  artifact_caterpillar_trousers: '5118_1354840218',
  artifact_daybag: '5105_1354838545',
  artifact_disembodied_dentures: '5125_1354841791',
  artifact_ear_trumpet: '5111_1354839546',
  artifact_ebony_teaspoon: '5132_1354845018',
  artifact_fan: '5107_1354838936',
  artifact_goggles: '5108_1354839031',
  artifact_gold_butter_knife: '5138_1354845520',
  artifact_handbag_clasp: '5106_1354838842',
  artifact_heart_shaped_lump: '5131_1354844940',
  artifact_ivory_coffeestick: '5144_1354846784',
  artifact_metal_tap: '5136_1354845318',
  artifact_nose_of_plaster: '5119_1354840348',
  artifact_nose_of_wool: '5120_1354841070',
  artifact_paper_bag: '5126_1354841888',
  artifact_plastic_spoon: '5140_1354846076',
  artifact_roll_of_blueprints: '5127_1354844600',
  artifact_scarf: '5110_1354839485',
  artifact_see_through_bottle: '5141_1354846165',
  artifact_seed_pouch: '5116_1354839980',
  artifact_silver_spoon: '5130_1354844865',
  artifact_small_water_glass: '5133_1354845138',
  artifact_sock_garters: '5124_1354841461',
  artifact_sock_hook: '5135_1354845255',
  artifact_three_cornered_hat: '5122_1354841279',
  artifact_toenail_clippers: '5134_1354845197',
  artifact_top_hat: '5109_1354839112',
  artifact_twenty_nine_cornered_hat: '5123_1354841359',
});
export const ROCK_STAND_IN_ICON = 'petrified_rock_large';

/** The pack icon (assets/sprites/icons/<id>.webp, CC0 OGA or tools/icon-hires 3x renders), or null: a placeholder is drawn. */
function iconOf(id, files) {
  if (!files.has(`${id}.webp`)) return null;
  const one = pngSize(join(ICONS, `${id}.webp`));
  const hi = files.has(`${id}@3x.webp`) ? pngSize(join(ICONS, `${id}@3x.webp`)) : null;
  const page = pageArt(pub).get(`assets/sprites/icons/${id}.webp`);
  return one ? { w: one.w, h: one.h, hi: hi ? { w: hi.w, h: hi.h } : null, ...(page ? { page } : {}) } : null;
}

/* -- The remake ---------------------------------------- */

/**
 * Every way to make an item other than a recipe, as the item page's "Made from ..." lines say them
 * (convWords): garden, pack transforms, machines, the Still, animals, holidays (tools/job-obtainable.mjs
 * supplyConversions), the Grinder and the Smelter, iconizing, artifacts and Street Creator Trophies.
 * Returns { otherMade: item -> [conversion], otherUses: item -> [conversion] }. The Encyclopedia's quest
 * pages (#802) use it for a step whose item no vendor sells.
 */
export async function otherWays(conversions = null) {
  const mining = await import(js('mining.js'));
  const streetJobs = await import(js('street-jobs.js'));
  const artifacts = await import(js('artifacts.js'));
  const { GIANT_ICON_DATA } = await import(js('giant-icons-data.js'));
  if (!conversions) conversions = await supplyConversions();
  const push = (map, id, row) => { if (!id) return; if (!map.has(id)) map.set(id, []); map.get(id).push(row); };
  const otherMade = new Map();
  const otherUses = new Map();
  for (const c of conversions) {
    if (c.source.startsWith('recipe:')) continue;
    for (const o of new Set(c.outputs)) push(otherMade, o, c);
    for (const i of new Set(c.inputs)) push(otherUses, i, c);
  }
  // mining.js CRUSH_YIELDS (Grinder), smeltMetalRocks (Smelter, 5 chunks into 1 Plain Metal), giant-icons.js iconize.
  for (const [chunk, rows] of Object.entries(mining.CRUSH_YIELDS)) {
    const c = { inputs: [chunk], tool: 'ore_grinder', outputs: rows.map((r) => r.classTsid), source: 'ore_grinder' };
    for (const o of c.outputs) push(otherMade, o, c);
    push(otherUses, chunk, c);
  }
  const smelt = { inputs: ['metal_rock'], tool: 'smelter', outputs: ['plain_metal'], source: 'smelter' };
  push(otherMade, 'plain_metal', smelt);
  push(otherUses, 'metal_rock', smelt);
  for (const g of Object.values(GIANT_ICON_DATA)) {
    const c = { inputs: [g.emblemClass], tool: null, outputs: [g.iconClass], source: 'iconize', count: 11 };
    push(otherMade, g.iconClass, c);
    push(otherUses, g.emblemClass, c);
  }
  // Artifacts (js/artifacts.js, from players/inc_artifacts.js): the pieces put themselves together, and so do a necklace's beads.
  for (const a of Object.values(artifacts.ARTIFACT_MAP)) {
    const c = { inputs: a.pieces, tool: null, outputs: [a.artifact], source: 'assembly' };
    push(otherMade, a.artifact, c);
    for (const piece of a.pieces) push(otherUses, piece, c);
  }
  for (const [bead, n] of Object.entries(artifacts.ARTIFACT_NECKLACES)) {
    const c = { inputs: [bead], tool: null, outputs: [n.produces], source: 'assembly', count: n.required };
    push(otherMade, n.produces, c);
    push(otherUses, bead, c);
  }

  // Street Creator Trophies (js/street-jobs.js planStreetTrophies): one of each piece becomes the trophy.
  for (const family of streetJobs.TROPHY_FAMILIES) {
    const pieces = streetJobs.TROPHY_PIECES.filter((id) => id.startsWith(`trophy_street_creator_${family}_piece`));
    const c = { inputs: pieces, tool: null, outputs: [`trophy_street_creator_${family}`], source: 'trophy' };
    push(otherMade, c.outputs[0], c);
    for (const piece of pieces) push(otherUses, piece, c);
  }

  return { otherMade, otherUses };
}


async function readRemake(names, questOffered = () => false) {
  const vendor = await import(js('vendor.js'));
  const races = await import(js('races.js'));
  const raceCourses = await import(js('race-courses.js'));
  const imaginationData = await import(js('imagination-data.js'));
  const imaginationRemake = await import(js('imagination-remake.js'));
  const partySpaces = await import(js('party-spaces.js'));
  const streetJobs = await import(js('street-jobs.js'));
  const seasons = await import(js('seasons.js'));
  const foxes = await import(js('foxes.js'));
  const bureaucracy = await import(js('bureaucracy.js'));
  const trants = await import(js('trants.js'));
  const mining = await import(js('mining.js'));
  const imagination = await import(js('imagination-effects.js'));
  const resources = await import(js('resource-nodes.js'));
  const patches = await import(js('patches.js'));
  const making = await import(js('making.js'));
  const tools = await import(js('tools.js'));
  const garden = await import(js('garden.js'));
  const husbandry = await import(js('animal-husbandry.js'));
  const buffsMod = await import(js('buffs.js'));
  const artifacts = await import(js('artifacts.js'));
  const { DROP_TABLES } = await import(js('drop-tables-data.js'));
  const { GIANT_ICON_DATA } = await import(js('giant-icons-data.js'));
  const recipes = content('recipes.json');
  const makingItems = content('making-items.json').items;
  const buffs = content('buffs.json');
  const skills = content('skills.json');
  const conversions = await supplyConversions();

  const push = (map, id, row) => { if (!id) return; if (!map.has(id)) map.set(id, []); map.get(id).push(row); };

  // Stores: every ordinary street-spirit store, the Fox Ranger, the Bureaucratic Hall clerks.
  const vendors = [];
  const soldBy = new Map();
  for (const p of Object.values(vendor.VENDOR_PROFILES)) {
    vendors.push({ key: p.key, label: p.label });
    for (const o of p.offers || []) push(soldBy, o.classTsid, { key: p.key, label: p.label, price: o.buyPrice });
  }
  for (const [seasonId, byStore] of Object.entries(seasons.SEASONAL_STOCK || {})) {
    const season = seasons.SEASONS?.[seasonId];
    const seasonLabel = season?.label || seasonId;
    const windowNote = season?.window ? ` (${season.window})` : '';
    for (const [storeKey, offers] of Object.entries(byStore || {})) {
      const storeLabel = vendor.VENDOR_PROFILES[storeKey]?.label || storeKey;
      for (const o of offers || []) {
        push(soldBy, o.classTsid, {
          key: storeKey,
          label: storeLabel,
          price: o.cost,
          note: `Sold by the ${storeLabel} during ${seasonLabel}${windowNote}.`,
        });
      }
    }
  }
  vendors.push({ key: 'fox_ranger', label: foxes.FOX_RANGER_STORE.name });
  for (const o of foxes.FOX_RANGER_STORE.items) push(soldBy, o.classTsid, { key: 'fox_ranger', label: foxes.FOX_RANGER_STORE.name, price: o.cost });
  vendors.push({ key: 'bureaucracy', label: 'Bureaucratic Hall clerk' });
  for (const [id, row] of Object.entries(bureaucracy.BUREAUCRACY_ITEMS)) push(soldBy, id, { key: 'bureaucracy', label: 'Bureaucratic Hall clerk', price: row.cost });
  // The Race Ticket Dispenser (store 20, js/races.js RACE_STORE_ITEMS): the tickets for games the
  // remake runs (features/races-feature.js buyTicket's playable: It, the Hog Haul and the courses).
  const raceRuns = new Set(['it_game', races.HOG_HAUL_GAME_ID, ...raceCourses.RACE_COURSE_IDS]);
  vendors.push({ key: 'race_ticket_dispenser', label: 'Race Ticket Dispenser' });
  for (const o of races.RACE_STORE_ITEMS) {
    if (raceRuns.has(o.classTsid.replace(/^race_ticket_/, ''))) push(soldBy, o.classTsid, { key: 'race_ticket_dispenser', label: 'Race Ticket Dispenser', price: o.cost });
  }

  // #1016, #1312: the Furniture Store, opened from Decoration Mode's tray (catalog_stores.js store 23,
  // plus the Snap Frame and Painting: features/homes-feature.js furnitureStoreProfile, js/snap-frame.js,
  // js/furniture-painting.js).
  const { FURNITURE_STORE } = await import(js('homes-catalog.js'));
  const { SNAP_FRAME_OFFER } = await import(js('snap-frame.js'));
  const { PAINTING_OFFER } = await import(js('furniture-painting.js'));
  vendors.push({ key: 'furniture', label: FURNITURE_STORE.label });
  for (const o of [...FURNITURE_STORE.offers, SNAP_FRAME_OFFER, PAINTING_OFFER]) push(soldBy, o.classTsid, { key: 'furniture', label: FURNITURE_STORE.label, price: o.cost });

  // #1060: the Extremely Rare Items Vendor (store 25, quest-rooms/penalty.js RARE_STORE): at night on Haqiq
  // Cedony, with the rare stock only he keeps there (js/rare-vendor.js RARE_VENDOR_OFFERS: the Stoot doll),
  // and as the Smuggler in the Smuggle the Smuggler cell.
  const { RARE_STORE } = await import(js('quest-rooms/penalty.js'));
  const rareVendor = await import(js('rare-vendor.js'));
  vendors.push({ key: 'rare_item_vendor', label: rareVendor.RARE_VENDOR_LABEL });
  const rareStreet = JSON.parse(readFileSync(join(pub, 'assets', 'streets', 'index.json'), 'utf8')).streets[rareVendor.RARE_VENDOR_STREET]?.label;
  const cellQuest = String(content('quests.json').smuggle_the_smuggler_part1?.title || '').trim();
  if (!rareStreet || !cellQuest) throw new Error('the Extremely Rare Items Vendor: his street or the Smuggler cell quest is gone');
  const label = rareVendor.RARE_VENDOR_LABEL;
  for (const o of RARE_STORE.offers) push(soldBy, o.classTsid, { key: 'rare_item_vendor', label, price: o.cost, note: `The ${label} stands on ${rareStreet} only at night on Ur’s clock, and keeps the same store in the cell of the quest “${cellQuest}”.` });
  for (const o of rareVendor.RARE_VENDOR_OFFERS) push(soldBy, o.classTsid, { key: 'rare_item_vendor', label, price: o.cost, note: `Only the ${label} sells it, and only at night: he stands on ${rareStreet} while it is night on Ur’s clock. The Smuggler’s store in the cell of the quest “${cellQuest}” does not have it.` });

  // Recipes (assets/content/recipes.json, from catalog_recipes.js by build-recipes.mjs).
  const madeBy = new Map();
  const usedIn = new Map();
  const toolFor = new Map();
  for (const [key, r] of Object.entries(recipes)) {
    const row = { key, ...r };
    for (const o of r.outputs || []) push(madeBy, o.classTsid, row);
    for (const i of new Set((r.inputs || []).map((x) => x.classTsid))) push(usedIn, i, row);
    if (r.tool) push(toolFor, r.tool, row);
  }

  // Other ways to make things: garden, pack transforms, machines, the Still, animals, holidays (otherWays).
  const { otherMade, otherUses } = await otherWays(conversions);

  // Given: lines for the tables that hand an item over (G1021), in our words.
  const given = new Map();
  // Imagination cards that put an item in your pack (rewards type 8), for the cards the remake deals.
  for (const [id, card] of Object.entries(imaginationData.IMAGINATION_UPGRADES)) {
    if (!imaginationRemake.isOfferedInRemake(id)) continue;
    for (const r of card.rewards || []) if (r.type === 8 && r.data?.class_id) push(given, r.data.class_id, { text: `Comes with the Imagination upgrade card “${card.name}”.`, from: `imagination:${id}` });
  }
  // #1016: what a character's first home comes with, by where it is (js/old-house-storage.js HOUSE_FURNISHINGS).
  const { HOUSE_FURNISHINGS } = await import(js('old-house-storage.js'));
  const { QUARTERS } = await import(js('quarter.js'));
  const homesWith = new Map();
  for (const q of QUARTERS) for (const id of HOUSE_FURNISHINGS[q.id] || []) push(homesWith, id, q);
  for (const [id, qs] of homesWith) {
    const lots = qs.filter((q) => !q.tower).map((q) => q.name);
    const flats = qs.filter((q) => q.tower).map((q) => q.name);
    const homes = [lots.length ? `a lot in ${lots.join(' or ')}` : '', flats.length ? `an apartment in ${flats.join(' or ')}` : ''].filter(Boolean);
    push(given, id, { text: `Comes with your first home, when that is ${homes.join(' or ')}.`, from: 'js/old-house-storage.js HOUSE_FURNISHINGS' });
  }
  // Quests the game offers: what you are handed on taking one (giveItems) and its item rewards.
  const { withRefrigeratorQuest } = await import(js('refrigerator.js'));
  const { withEveryToolQuest } = await import(js('big-toolbox.js'));
  const quests = withEveryToolQuest(withRefrigeratorQuest(content('quests.json')));
  for (const [id, q] of Object.entries(quests)) {
    if (!questOffered(id)) continue;
    const title = `“${String(q.title || id).trim()}”`;
    for (const g of q.giveItems || []) push(given, g.classTsid, { text: `Handed to you when you take the quest ${title}.`, from: `quest:${id}` });
    // A reward the quest first took from you (Meet the Merchants: buy a Hoe, hand it over, get it back) is no source.
    const takes = new Set((q.requirements || []).filter((r) => r.type === 'item' && r.remove).map((r) => r.classId));
    for (const r of Object.values(q.rewards?.items || {})) {
      push(given, r.class_tsid, { text: takes.has(r.class_tsid) ? `The quest ${title} asks you to bring one and gives it back when you finish.` : `A reward for the quest ${title}.`, from: `quest:${id}` });
    }
  }
  // The Party Spaces (js/party-spaces.js): their goods, tools and keys lie there while the party lasts.
  for (const space of Object.values(partySpaces.PARTY_SPACES)) {
    for (const list of [space.goods, space.tools, space.keys]) {
      for (const row of list || []) push(given, row.classTsid || row[0], { text: `Lying in the ${space.label} Party Space while a party is on.`, from: `party:${space.label}` });
    }
  }

  // Harvests: each as { text, tool? } in our words, naming the remake's own labels.
  const harvests = new Map();
  for (const t of Object.values(trants.TRANT_META)) push(harvests, t.fruitClass, { text: `Harvested from ${article(t.label)} ${t.label}.` });
  for (const rock of Object.values(mining.ROCK_CATALOG)) push(harvests, rock.chunkId, { text: `Mined from ${article(rock.label)} ${rock.label}`, tools: Object.keys(mining.PICK_TOOLS) });
  for (const [, id] of imagination.GEM_SMALL_DROPS) push(harvests, id, { text: 'Sometimes turns up while mining, once you have the Truly Outrageous upgrades.' });
  push(harvests, 'plank', { text: 'Chopped from a Wood Tree', tools: ['hatchet'] });
  push(harvests, 'meat', { text: 'Nibbled from a Piggy.' });
  push(harvests, 'grain', { text: 'Squeezed from a Chicken.' });
  push(harvests, 'milk_butterfly', { text: 'Milked from a Butterfly.' });
  push(harvests, 'guano', { text: 'Left behind by Batterflies on cave streets when you feed them.' });
  push(harvests, foxes.FIBER_ID, { text: 'Brushed from a Fox', tools: [foxes.FOX_BRUSH_ID] });
  for (const id of husbandry.akDropItems()) push(harvests, id, { text: 'Sometimes dropped by animals once your Animal Kinship is high enough.' });
  const tableIds = (table, seen = new Set()) => {
    const out = new Set();
    const walk = (v) => {
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v)) { v.forEach(walk); return; }
      for (const [k, x] of Object.entries(v)) {
        if ((k === 'classTsid' || k === 'class_id') && typeof x === 'string') out.add(x);
        else if (k === 'table' && typeof x === 'string' && !seen.has(x)) { seen.add(x); for (const id of tableIds(resources.RESOURCE_DROP_TABLES[x] || patches.SOIL_DROP_TABLES[x], seen)) out.add(id); }
        else walk(x);
      }
    };
    walk(table);
    return out;
  };
  const toolUses = new Map();
  for (const node of Object.values(resources.RESOURCE_NODE_CATALOG)) {
    for (const verb of node.verbs || []) {
      const got = new Set();
      for (const y of verb.yields || []) got.add(y.classTsid);
      for (const s of JSON.stringify(verb).match(/"[a-z0-9_]+"/g) || []) {
        const key = s.slice(1, -1);
        if (resources.RESOURCE_DROP_TABLES[key]) for (const id of tableIds(resources.RESOURCE_DROP_TABLES[key])) got.add(id);
      }
      const what = node.kind === 'trap' ? `Dropped by ${article(node.label)} ${node.label} when you walk into it.` : `${verb.label} ${article(node.label)} ${node.label}`;
      for (const id of got) push(harvests, id, { text: what, tools: verb.tools || [] });
      for (const tool of verb.tools || []) push(toolUses, tool, { text: `${verb.label} ${node.labelPlural || node.label}` });
    }
  }
  // Petrified Rocks (js/artifacts.js CRACK_STEPS, rolled through js/drop-tables-data.js): what cracking each one can turn up.
  const dropIds = (key, seen = new Set()) => {
    const out = new Set();
    if (seen.has(key) || !DROP_TABLES[key]) return out;
    seen.add(key);
    for (const [, picks] of DROP_TABLES[key].rows || []) {
      for (const pick of picks) {
        if (pick.item) out.add(pick.item);
        if (pick.table) for (const id of dropIds(pick.table, seen)) out.add(id);
      }
    }
    return out;
  };
  const cracked = new Map();
  for (const [rock, steps] of Object.entries(artifacts.CRACK_STEPS)) {
    for (const step of steps) {
      const got = step.table ? dropIds(step.table) : new Set((step.items || []).map(([id]) => id));
      for (const id of got) push(cracked, id, rock);
    }
  }
  const rockName = (id) => `${article(names.get(id)?.name || id)} ${names.get(id)?.name || id}`;
  for (const [id, rocks] of cracked) push(harvests, id, { text: `Cracked out of ${orList([...new Set(rocks)].map(rockName))}` });
  // The Glitchmas Cracker (js/seasons.js CRACKER, features/seasons-feature.js popCracker rolls its table).
  for (const id of dropIds(seasons.CRACKER.table)) push(harvests, id, { text: `Sometimes pops out of ${rockName('glitchmas_cracker')} when someone helps you pull it` });
  // Patches and Dark Patches (js/patches.js SOIL_SKILL_PACKAGES, SOIL_DROP_TABLES):
  // digging gives Earth (and Loam from Soil Appreciation I); clearing a dead tree gives
  // Planks; tending gives drops from Soil Appreciation III (small) and V (large, which
  // nests musicblocks_brown for SB-1).
  push(harvests, 'earth', { text: 'Dug from a Patch or Dark Patch', tools: ['shovel', 'ace_of_spades'] });
  push(harvests, 'loam', { text: 'With Soil Appreciation I and up, sometimes dug from a Patch or Dark Patch', tools: ['shovel', 'ace_of_spades'] });
  push(harvests, 'plank', { text: 'Cleared from a dead tree on a Patch', tools: ['hatchet', 'class_axe'] });
  const smallTendIds = tableIds(patches.SOIL_DROP_TABLES.soil_appreciation_small);
  const largeTendIds = tableIds(patches.SOIL_DROP_TABLES.soil_appreciation_large);
  for (const id of smallTendIds) {
    push(harvests, id, { text: 'With Soil Appreciation III and up, sometimes drops when tending a Patch or Dark Patch', tools: ['hoe', 'high_class_hoe'] });
  }
  for (const id of largeTendIds) {
    if (smallTendIds.has(id) || id === 'musicblock_sb_secret_01') continue;
    push(harvests, id, { text: 'With Soil Appreciation V, sometimes drops when tending a Patch or Dark Patch', tools: ['hoe', 'high_class_hoe'] });
  }
  if (largeTendIds.has('musicblock_sb_secret_01')) {
    push(harvests, 'musicblock_sb_secret_01', {
      text: 'Very rarely drops when tending a Patch or Dark Patch',
      tools: ['hoe', 'high_class_hoe'],
    });
    push(harvests, 'musicblock_sb_secret_01', {
      text: 'Requires Soil Appreciation V: it cannot drop at Soil Appreciation I to IV, and it does not drop from digging a patch with a Shovel.',
    });
    push(harvests, 'musicblock_sb_secret_01', {
      text: 'How the roll works: each tend has a 10% chance to trigger the Soil Appreciation V drop table (12.5% with the Rubeweed buff, Luck of the Rube). Rolling 100 out of 0 to 100 (1 in 101) enters the hidden SB Musicblock Easter Egg table, and rolling 100 out of 0 to 100 (1 in 101) a second time drops Musicblock SB-1 instead of Musicblock BB-2.',
    });
    push(harvests, 'musicblock_sb_secret_01', {
      text: 'Overall odds: 1 in 102,010 tends normally, or 1 in 81,608 tends with Rubeweed. Hoe vs. High-Class Hoe and Aggressive Hoeing do not change the drop chance.',
    });
  }
  for (const id of Object.keys(mining.PICK_TOOLS)) push(toolUses, id, { text: 'Mine rocks for chunks' });
  push(toolUses, 'smelter', { text: 'Smelt Chunks of Metal Rock into Plain Metal' });
  push(toolUses, 'ore_grinder', { text: 'Grind chunks of Beryl, Dullite and Sparkly into elements' });
  push(toolUses, 'hatchet', { text: 'Chop Wood Trees for Planks' });
  for (const id of Object.keys(garden.starterGardenTools())) push(toolUses, id, { text: id === 'hoe' ? 'Hoe garden plots' : 'Water garden plots' });

  // The solo demo kit's tools (game.js seeds a solo pack with these; js/new-player.js: online starts empty).
  const starter = new Set([
    ...making.STARTER_TOOL_IDS,
    ...Object.keys(garden.starterGardenTools()),
    ...Object.keys(resources.starterResourceTools()),
    ...Object.keys(mining.starterMiningTools()).filter((id) => id !== 'fuel_cell'),
    'hatchet',
  ]);

  // Tools that wear (js/tools.js also keeps potions, powders, a bear's upgrades and Cubimal names per copy).
  const isTool = new Set([...Object.keys(making.TOOL_CATALOG), ...Object.keys(tools.TOOL_CONDITION_CATALOG).filter(tools.isWearTool)]);
  const itemBuffs = new Map();
  for (const b of Object.values(buffs)) if (b.itemClass) push(itemBuffs, b.itemClass, b);
  const questTimers = readQuestTimers();
  const skillName = (id) => {
    const s = skills[id];
    if (!s) return id;
    const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][s.level] || '';
    return `${s.name}${roman && Object.values(skills).some((o) => o.name === s.name && o.classTsid !== s.classTsid) ? ` ${roman}` : ''}`;
  };
  return {
    vendors, soldBy, madeBy, usedIn, toolFor, otherMade, otherUses, harvests, given, toolUses, starter, isTool, itemBuffs, questTimers,
    uses: makingItems, buffItems: buffsMod.BUFF_ITEM_CATALOG, skillName, names,
  };
}

/**
 * Buffs that are a quest's countdown, not an effect: catalog_buffs.js entries
 * whose on_remove fails a quest (e.g. get_a_rasher, items/catalog_buffs.js
 * 887-909, applied by quests/animalkinship_nibble_meat.js:69). Their
 * item_class only picks the picture the buff shows. buff id -> { quest, line }.
 */
export function readQuestTimers(gsjs = GSJS) {
  const text = readFileSync(join(gsjs, 'items', 'catalog_buffs.js'), 'utf8');
  const out = new Map();
  for (const m of text.matchAll(/^\t"([a-z0-9_]+)"\s*:\s*\{/gm)) {
    const body = literalFrom(text, m.index) || '';
    const remove = /on_remove\s*:\s*function[^{]*\{/.exec(body);
    const onRemove = remove ? literalFrom(body, remove.index + remove[0].length - 1) || '' : '';
    if (!/\.failQuest\(/.test(onRemove)) continue;
    const quest = /quest_id\s*=\s*['"]([a-z0-9_]+)['"]/.exec(onRemove)?.[1];
    if (quest) out.set(m[1], { quest, line: lineOf(text, m.index) });
  }
  return out;
}

/** Stores the inventory names that are not ordinary street spirits (evidence `vendor:<key>`). */
const EXTRA_VENDORS = {
  rare_item_vendor: 'Extremely Rare Items Vendor',
  race_ticket_dispenser: 'Race Ticket Dispenser',
};

/**
 * Skill packages whose drop tables the remake rolls (js/features/drops-feature.js),
 * as the thing you do, in our words. Inventory evidence names them as
 * `drop table <table> (skill package <package>, rolled at <file:line>)`.
 */
const PACKAGE_ACTS = {
  scraping: 'scrape a Barnacle',
  peat_harvest: 'harvest a Peat Bog',
  paper_tree_pet: 'pet a Paper Tree',
  paper_tree_water: 'water a Paper Tree',
  herbalism_clear: 'clear an herb garden plot',
  croppery_clear: 'clear a crop garden plot',
  jellisac_scooping: 'scoop a Jellisac',
  refining: 'refine ore in a Grinder',
};

/**
 * A `how:` an override wrote into the inventory evidence (tools/inventory/overrides.json
 * reason "how: <sentence> (<remake file:line>)"): the sentence, without the file references.
 */
export function howOf(evidence) {
  const m = /(?:^|\| )how: ([^|]+)/.exec(evidence || '');
  if (!m) return null;
  const text = m[1].trim().replace(/\s*\((?=[^()]*\.js)[\s\S]*$/, '').trim();
  return text ? (/[.!?]$/.test(text) ? text : `${text}.`) : null;
}

/**
 * What the inventory says gave a source item to the player, when no table and no handover names it,
 * or null when it says nothing a player can follow (G1021: the page never names the remake file
 * that gave it; tools/catalog/handouts.mjs takes such an item). A quest reward counts only for a
 * quest the game offers.
 */
function evidenceWay(evidence, quests, takeable, questOffered = () => true, id = '') {
  const ob = /obtainable: ([^|]*)/.exec(evidence || '')?.[1]?.trim() || '';
  let m;
  if ((m = /^vendor:([a-z0-9_]+)/.exec(ob))) return { kind: 'sold', vendor: m[1], label: EXTRA_VENDORS[m[1]] || m[1].replace(/_/g, ' ') };
  if ((m = /^drop table [a-z0-9_]+ \(skill package ([a-z0-9_]+)/.exec(ob)) && PACKAGE_ACTS[m[1]]) {
    return { kind: 'harvest', harvest: { text: `Sometimes drops when you ${PACKAGE_ACTS[m[1]]}.` } };
  }
  if ((m = /^reward of quest ([a-z0-9_]+)/.exec(ob))) return questOffered(m[1]) ? `A reward for the quest ${quests[m[1]]?.title ? `“${quests[m[1]].title}”` : m[1]}.` : null;
  if ((m = /^given on accepting quest ([a-z0-9_]+)/.exec(ob))) return questOffered(m[1]) ? `Handed to you when you take the quest ${quests[m[1]]?.title ? `“${quests[m[1]].title}”` : m[1]}.` : null;
  if (/^street-project/.test(ob)) return 'Dropped as a reward when you finish a street project.';
  if (/^imagination/.test(ob)) return 'Comes with an Imagination upgrade card.';
  if (/^drop:egg_plant_pet/.test(ob)) return 'Petting an Egg Plant can drop one, any time of year.';
  if (/^drop:/.test(ob)) return 'A drop you can get as you play.';
  if (/^collection:/.test(ob)) return 'A reward for finishing a collection.';
  if (/collection-trophies-feature\.js/.test(ob)) return 'A reward for finishing a collection.';
  if (/^season/.test(ob)) {
    const hName = holidayNameForSource(ob);
    if (hName !== 'its holiday') return `Only while ${hName} is on in the remake.`;
    const hs = id ? holidaysOfItem(id) : [];
    return hs.length ? `Only while ${andList(hs.map((h) => h.label))} ${hs.length === 1 ? 'is' : 'are'} on in the remake.` : 'Only while its holiday is on in the remake.';
  }
  if (/^starter/.test(ob)) return SOLO_STARTER;
  if (/^reward of badge/.test(ob)) return 'A reward for finishing a collection.';
  if (/musicblocks\.js/.test(ob)) return 'Found lying on streets around the world.';
  if (/quest-offers\.js/.test(ob)) return 'A reward for a quest.';
  if (/giant-icons-feature\.js/.test(ob)) return 'A Giant’s shrine hands it over as your favor fills.';
  if (/home cultivation/.test(evidence)) return 'Placed in your home yard with Cultivate.';
  if (!takeable || /street-ecology/.test(evidence)) return 'Found out in the world.';
  if (/spawned|placed/.test(evidence)) return 'Found out in the world.';
  return null;
}

/**
 * #912: what an item page in multiplayer says gets it. Each multiplayer override
 * (tools/inventory/overrides.json) carries `mpHow`, the player's words beside its `mpReason`;
 * without one, the mpReason the inventory evidence carries ("multiplayer (<commits>): <reason>"),
 * less its code references.
 */
export function readMpHows(path = join(root, 'tools', 'inventory', 'overrides.json')) {
  const overrides = JSON.parse(readFileSync(path, 'utf8'));
  return new Map(Object.entries(overrides).filter(([k, v]) => k.startsWith('item:') && v?.mpHow).map(([k, v]) => [k.slice(5), v.mpHow]));
}

export function mpHowOf(mpHow, evidence) {
  const sentence = (t) => (t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}` : null);
  if (mpHow) return sentence(String(mpHow).trim());
  const m = /^multiplayer \([^)]*\): ([^|]+)/.exec(evidence || '');
  if (!m) return null;
  const code = /\.(?:js|go|php|swf|mjs)\b|\b[a-z]+_[a-z0-9_]+\b/;
  return sentence(m[1].replace(/\s*\([^()]*\)/g, '').split(/;\s*/).filter((c) => !code.test(c)).join('; ').trim());
}

/* -- Build --------------------------------------------- */

export async function buildCatalog({ inventory = readInventory(), evidence = readEvidence(), questStatus = readQuestStatus(), encyclopedia = null, mpHows = readMpHows(), whyNot = loadWhyNot() } = {}) {
  // The encyclopedia's cross references (tools/encyclopedia/data.mjs): quests, creatures, people and places of each item.
  const ency = encyclopedia || await loadEncyclopedia();
  const ids = [...inventory.keys()].filter((id) => existsSync(join(GSJS, 'items', `${id}.js`)));
  const tagIndex = readItemTags(GSJS);
  const all = new Map(ids.map((id) => {
    const it = readGsjsItem(id);
    it.tags = [...new Set([...it.tags, ...(tagIndex.get(id) || []).map((t) => t.replace(/,$/, ''))])];
    // Same name, different things (#505): the encyclopedia's qualified name (data.mjs disambiguate), "Piece of Wooden Apple (2 of 4)".
    const own = ency.items.get(id)?.name;
    if (own && own !== it.name) it.name = own;
    return [id, it];
  }));
  // Austin 2026-12-07: every item has a page but what is not an item at all (why-not.mjs not_item: catalogs,
  // base classes, test items, spawners, overlays, quest icons, typo duplicates). An item with nothing to
  // show keeps its page too: it says its picture is lost.
  const problems0 = ids.filter((id) => inventory.get(id).status !== 'source' && !whyNot[id]).map((id) => `${id}: no reason in tools/catalog/why-not.json (run node tools/catalog/why-not.mjs)`);
  const excluded = ids.filter((id) => !hasPage(id, inventory.get(id).status, whyNot));
  const stubs = [];
  // A variant shares its thing's page (tools/encyclopedia/data.mjs foldsOf, #505): its old address forwards there.
  const folds = ency.folds || new Map();
  const listed = ids.filter((id) => !excluded.includes(id) && !folds.has(id))
    .map((id) => all.get(id))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const inCatalog = new Set(listed.map((i) => i.id));
  const names = new Map([...all.values()].map((i) => [i.id, { name: i.name, plural: i.plural }]));
  // G1021: only quests the game offers are a way to get anything (questOffered).
  const questOffered = (id) => QUEST_OFFERED.has(questStatus.get(id));
  const remake = await readRemake(names, questOffered);
  // Recipe skills, energy and time, and vendors' sell prices (tools/catalog/costs.mjs).
  const costs = await loadCosts(root);
  // The picture at the top of each page (tools/catalog/hero.mjs).
  const heroFor = await loadHero(root);
  // "What it is for" beyond recipes and food (tools/catalog/uses.mjs, uses.json).
  const usesFor = await loadUses(root);
  // #912: items made for Groddle, from the inventions register's kept entries (tools/encyclopedia/new-items.mjs).
  const newItems = await loadNewItems(root, { isGsjsItem: (id) => existsSync(join(GSJS, 'items', `${id}.js`)) });
  const { withRefrigeratorQuest } = await import(js('refrigerator.js'));
  const { withEveryToolQuest } = await import(js('big-toolbox.js'));
  const quests = withEveryToolQuest(withRefrigeratorQuest(content('quests.json')));
  const gsjsName = (id) => names.get(id)?.name || (existsSync(join(GSJS, 'items', `${id}.js`)) ? readGsjsItem(id).name : '');
  const { byItem: handouts, problems } = await loadHandouts({ nameOf: gsjsName, quests, offered: questOffered, skillName: remake.skillName });
  problems.push(...problems0);
  // #1060: a note in tools/inventory/overrides.json that names a file or function the code no longer has
  // (tools/catalog/note-refs.mjs): the Stoot doll's said game.js spawnStootMemorial for 21 releases.
  problems.push(...staleOverrideNotes());
  const iconFiles = new Set(readdirSync(ICONS));
  const musicblocks = JSON.parse(readFileSync(join(pub, 'musicblocks', 'data.json'), 'utf8'));
  const musicCards = new Set(musicblocks.sets.flatMap((s) => s.blocks.map((b) => b.id)));

  // #505: a folded variant's ways to get it are its thing's too (a proto's price, a variant's own source).
  const variantsOf = new Map();
  for (const [v, to] of folds) (variantsOf.get(to) || variantsOf.set(to, []).get(to)).push(v);
  const entries = listed.map((it) => {
    const inv = inventory.get(it.id);
    // What the encyclopedia shows: an excluded item's status comes from its reason (why-not.mjs).
    const status = shownStatus(it.id, inv.status, whyNot);
    const own = status === 'source' ? waysFor(it.id, remake, evidence.get(it.id), quests, it.takeable, handouts, questOffered) : [];
    const more = status === 'source' ? (variantsOf.get(it.id) || []).filter((v) => inventory.get(v)?.status === 'source')
      .flatMap((v) => waysFor(v, remake, evidence.get(v), quests, all.get(v)?.takeable, handouts, questOffered)) : [];
    const ways = mergeWays(own, more);
    if (status === 'source' && !ways.length) problems.push(`${it.id}: in the remake, but no table or handover says how to get it (tools/catalog/handouts.mjs)`);
    // #1060: a thing you carry is in the remake because something gives it: its page names that, never
    // only the inventory's generic words (fallbackOnly).
    if (status === 'source' && it.takeable && fallbackOnly(ways)) problems.push(`${it.id}: a thing you carry, but its page says only "${ways.map((w) => w.text).join(' ')}": name its real source (a table, tools/catalog/handouts.mjs or an override's how:)`);
    return {
      it,
      status,
      register: inv.register,
      category: categoryOf(it),
      icon: iconOf(it.id, iconFiles),
      ways,
      get: [...new Set(ways.map((w) => w.kind))],
      mpHow: status === 'multiplayer' ? mpHowOf(mpHows.get(it.id), evidence.get(it.id)) : null,
      // A staff gift's occasion, when its evidence names one ("the Great Item Loss of early 2012").
      event: whyNot[it.id]?.event || null,
    };
  });

  // I1638: the catalog's first order.
  const everyday = (id) => new Set((ency.back.get(`item:${id}`) || []).filter((b) => b.rel !== 'rewards').map((b) => b.from)).size;
  const data = {
    about: 'Every item in Tiny Speck’s Glitch game code (glitch-GameServerJS items/), with its status in the Groddle Afternoon remake. Generated by tools/catalog/build.mjs.',
    counts: {
      listed: entries.length,
      // In the remake by the encyclopedia's own measure (parts.mjs STATUS), as its home counts them.
      inRemake: entries.filter((e) => inRemake(e.status)).length,
      excluded: excluded.length,
      byStatus: Object.fromEntries(STATUSES.map((s) => [s.key, entries.filter((e) => e.status === s.key).length])),
    },
    statuses: STATUSES.map(({ key, label }) => ({ key, label })),
    categories: CATEGORIES.filter((c) => entries.some((e) => e.category === c)),
    gets: GETS.map(({ key, label }) => ({ key, label })),
    vendors: [...remake.vendors, ...Object.entries(EXTRA_VENDORS).map(([key, label]) => ({ key, label }))]
      .filter((v, i, all) => all.findIndex((o) => o.key === v.key) === i)
      .filter((v) => entries.some((e) => e.ways.some((w) => w.vendor === v.key))),
    items: entries.map((e) => ({
      id: e.it.id,
      name: e.it.name,
      category: e.category,
      icon: e.icon ? (e.icon.hi ? 3 : 1) : 0,
      // Its 1x width and the k of its page art (tools/page-art), for catalog.js's srcset.
      ...(e.icon ? { iw: e.icon.w } : {}),
      ...(e.icon?.page ? { pk: e.icon.page.k } : {}),
      status: e.status,
      price: e.it.baseCost,
      get: e.get,
      sold: [...new Set(e.ways.filter((w) => w.vendor).map((w) => w.vendor))],
      desc: plainText(e.it.desc).slice(0, 220),
      // I1638: how many pages make, sell, use or ask for it (not the 94 feats that hand out the same prizes): the catalog opens with the everyday things.
      u: everyday(e.it.id),
      // #1060: it moves (tools/catalog/anim-preview.mjs): the Animated filter.
      ...(isAnimated(e.it.id) ? { anim: 1 } : {}),
      // Never released in Glitch (tools/encyclopedia/never-released.mjs): catalog.js tags its card.
      ...(neverReleased(`item:${e.it.id}`) ? { nr: 1 } : {}),
    })),
  };

  const files = {};
  files[`${OUT}/data.json`] = `${JSON.stringify(data, null, 0).replace(/\{"id":/g, '\n{"id":')}\n`;
  // Each store's picture for the Sold by combobox: a vendor with a face of its own (the scarecrow,
  // Helga, the Sno Cone machine, the Fox Ranger...) shows its People entry's picture; a store a
  // Street Spirit keeps shows an item it sells (js/store-icons.js, G1074, report #564), as the
  // game's vendor finder does, instead of the same Street Spirit beside every one.
  const { storeIconUrl } = await import(js('store-icons.js'));
  const vendorIcons = Object.fromEntries(data.vendors.map((v) => [v.key, vendorIcon(v.key, ency, storeIconUrl)]).filter(([, src]) => src));
  files[`${OUT}/index.html`] = indexPage(data, vendorIcons, newItems.length);
  for (const e of entries) e.hero = heroFor(e.it.id, e.icon);
  // "What do I need?": the recipe planner's data (tools/catalog/planner.mjs), for the item pages and the planner page.
  const newMap = new Map(newItems.map((n) => [n.id, { ...n, icon: n.icon ? picture(n.icon) : iconOf(n.id, iconFiles) }]));
  const pageOfItem = (id) => (inCatalog.has(id) ? id : inCatalog.has(folds.get(id)) ? folds.get(id) : newMap.has(id) ? id : null);
  const planner = plannerData({ recipes: content('recipes.json'), entries, names, pageOf: pageOfItem, remake, costs, ency, newItems: newMap });
  files[`${OUT}/planner.json`] = plannerJson(planner);
  entries.forEach((e, i) => {
    files[`${OUT}/${e.it.id}/index.html`] = itemPage(e, {
      prev: entries[i - 1], next: entries[i + 1], remake, inCatalog, names, musicCards, quests, total: entries.length, index: i, ency, costs, usesFor, questStatus, planner,
      madeFrom: newItems.filter((n) => n.basedOn === e.it.id),
    });
  });
  for (const [id, to] of folds) if (inCatalog.has(to)) files[`${OUT}/${id}/index.html`] = foldedPage(all.get(id), all.get(to));
  // #912: items made for Groddle (tools/encyclopedia/new-items.mjs), each a page and the list of them.
  for (const n of newItems) {
    if (all.has(n.id) || inventory.has(n.id)) problems.push(`${n.id}: a New in Groddle item that Tiny Speck's game has`);
    if (!n.sold.length && !n.recipe && !n.quest && !n.how && !n.sources.length) problems.push(`${n.id}: New in Groddle, but nothing says how to get it (tools/encyclopedia/new-items.mjs)`);
    // Austin 2026-12-19 (House Radio's tiny picture): a made item gets the largest art the build has for it, as Tiny
    // Speck's items do (hero.mjs: the standing furniture art over a small pack icon), unless it names its own picture.
    const hero = n.icon ? null : heroFor(n.id, iconOf(n.id, iconFiles), { made: true });
    files[`${OUT}/${n.id}/index.html`] = newItemPage(n, { inCatalog, names, ency, newItems, costs, remake, hero });
  }
  files[`${OUT}/${NEW_LIST_DIR}/index.html`] = newListPage(newItems);
  // #668: each item page's facts for the encyclopedia's search (its Items file, search.json `facts`).
  // The plan for one is the recipes again, down to the raw things: its words stay out of the facts (planner.mjs).
  const withoutPlan = (html) => html.replace(/<div class="pl-box"[\s\S]*?<!-- \/pl-box -->/, '');
  files[`${OUT}/facts.json`] = factsFile(dropBoilerplate(new Map([
    ...entries.map((e) => [e.it.id, pageFacts(withoutPlan(files[`${OUT}/${e.it.id}/index.html`]))]),
    ...newItems.map((n) => [n.id, pageFacts(files[`${OUT}/${n.id}/index.html`])]),
  ])));
  // Each page's icons and art carry their content keys (tools/data-versions/build.mjs keyAssetUrls).
  const keys = committedMap();
  for (const path of Object.keys(files)) if (path.endsWith('.html')) files[path] = keyAssetUrls(files[path], path, keys);
  return { files, data, excludedIds: excluded, problems };
}

/**
 * A store's picture in the Sold by filter: its keeper's People picture, unless a Street Spirit
 * keeps it (the encyclopedia's own vendor-<key> entry), when its icon item stands in.
 */
export function vendorIcon(key, ency, storeIconUrl) {
  const keeper = ency.stores.get(key);
  // A store a Street Spirit keeps opens its Stores page (data.mjs foldStoreEntries, #505).
  const spirit = !keeper || keeper.startsWith('people:vendor-') || keeper.startsWith('stores:');
  return (spirit && storeIconUrl(key)) || ency.entries.get(keeper)?.icon?.src || '';
}

/** Quest statuses the game offers a quest in (the inventory's): solo, rebuilt or between players. */
export const QUEST_OFFERED = new Set(['source', 'rebuilt', 'solo', 'multiplayer']);

/** The inventory's quest statuses, id -> status. */
export function readQuestStatus(path = INVENTORY_DB) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const status = new Map(db.prepare("SELECT id, status FROM entities WHERE kind = 'quest'").all().map((r) => [r.id, r.status]));
    // The encyclopedia's own record of the quests Tiny Speck never shipped wins (unshipped-quests.mjs).
    for (const id of Object.keys(UNSHIPPED_QUESTS)) status.set(id, questStatusOf(id, status.get(id)));
    for (const id of Object.keys(REMAKE_QUESTS)) status.set(id, questStatusOf(id, status.get(id)));
    return status;
  } finally {
    db.close();
  }
}

export function readEvidence(path = INVENTORY_DB) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return new Map(db.prepare("SELECT id, evidence FROM entities WHERE kind = 'item'").all().map((r) => [r.id, r.evidence || '']));
  } finally {
    db.close();
  }
}

export const GETS = [
  { key: 'sold', label: 'Sold by a vendor' },
  { key: 'made', label: 'Made' },
  { key: 'harvest', label: 'Harvested' },
  { key: 'other', label: 'Found or given' },
];

/** The solo game's demo kit (game.js seeds the solo pack); an online character starts with none (js/new-player.js). */
export const SOLO_STARTER = 'In solo play you start with one.';

/**
 * Every way a player gets this item in the remake today: [{ kind, vendor?, recipe?, conv?, harvest?, text? }].
 * The tables first (stores, recipes, conversions, harvests and drops, what quests and cards hand
 * over), then the handovers (tools/catalog/handouts.mjs); an inventory override's `how:` only when
 * no handover names the item; the inventory's evidence only when nothing else does. [] when nothing
 * says how (buildCatalog reports it: G1021).
 */
function waysFor(id, remake, evidence, quests, takeable, handouts, questOffered) {
  const ways = [];
  for (const v of remake.soldBy.get(id) || []) ways.push({ kind: 'sold', vendor: v.key, label: v.label, price: v.price, ...(v.note ? { note: v.note } : {}) });
  for (const r of remake.madeBy.get(id) || []) ways.push({ kind: 'made', recipe: r });
  for (const c of remake.otherMade.get(id) || []) ways.push({ kind: 'made', conv: c });
  for (const h of remake.harvests.get(id) || []) ways.push({ kind: 'harvest', harvest: h });
  const handed = handouts.get(id) || [];
  // A new player's first sources (the tour and the practice streets) before the rest.
  for (const h of handed.filter((x) => x.start)) ways.push({ kind: 'other', text: h.text, start: true });
  for (const g of remake.given.get(id) || []) ways.push({ kind: 'other', text: g.text });
  for (const h of handed.filter((x) => !x.start)) ways.push({ kind: 'other', text: h.text });
  const how = handed.length ? null : howOf(evidence);
  if (how) ways.push({ kind: 'other', text: how });
  // The solo game's demo kit (game.js: only an online character starts with an empty pack, js/new-player.js).
  if (remake.starter.has(id)) ways.push({ kind: 'other', text: SOLO_STARTER });
  if (!ways.length) {
    const way = evidenceWay(evidence, quests, takeable, questOffered, id);
    if (way) ways.push(typeof way === 'string' ? { kind: 'other', text: way } : way);
  }
  return ways;
}

/**
 * PURE (#505): an item's ways to get it, then the ways its folded variants add that it lacks.
 * A variant's fallback words ("Found out in the world.", from the evidence when nothing else
 * says how) never add to a page that already says how.
 */
const FALLBACK_WAYS = new Set(['Found out in the world.', 'A drop you can get as you play.']);

/** PURE (#1060): whether every way is the inventory's generic fallback words (evidenceWay). */
export function fallbackOnly(ways) {
  return ways.length > 0 && ways.every((w) => w.kind === 'other' && FALLBACK_WAYS.has(w.text));
}

/**
 * #1060: the notes in tools/inventory/overrides.json naming a file or function that is gone
 * (tools/catalog/note-refs.mjs), read against the game, GSJS and, when they are beside it, the
 * site and server repos.
 */
export function staleOverrideNotes(path = join(root, 'tools', 'inventory', 'overrides.json')) {
  const extra = [HAS_SITE ? SITE_DIR : null, HAS_SERVER ? SERVER_DIR : null].filter(Boolean);
  const judge = (file) => !((/\.php$/.test(file) && !HAS_SITE) || (/\.go$/.test(file) && !HAS_SERVER));
  return staleNotes(JSON.parse(readFileSync(path, 'utf8')), codeIndex({ root, gsjs: GSJS, extra }), () => true, { judge })
    .map((p) => `tools/inventory/overrides.json ${p}`);
}
export function mergeWays(own, more) {
  const key = (w) => JSON.stringify(w);
  const seen = new Set(own.map(key));
  const out = [...own];
  for (const w of more) {
    if (seen.has(key(w))) continue;
    if (own.length && w.kind === 'other' && FALLBACK_WAYS.has(w.text)) continue;
    seen.add(key(w));
    out.push(w);
  }
  return out;
}

/* -- Pages --------------------------------------------- */

const FOOT = (p) => `  <footer class="foot">
    <div class="wrap">
      <p>A <a href="https://tinybitadventures.com">fan remake</a> of Tiny Speck’s Glitch · <a href="${p}credits/">Credits</a> · <a href="${p}privacy-policy/">Privacy</a></p>
      <p><a href="${p}">Home</a> · <a href="${p}play/">Play Groddle Afternoon</a> · <a href="${p}restoration/">Restoration report</a> · <a href="${p}encyclopedia/items/">Item catalog</a> · <a href="${p}encyclopedia/">Encyclopedia</a></p>
    </div>
  </footer>`;

/** #1060: the previews' and the Animated filter's styles, linked only by the pages that use them. */
const ANIM_CSS = 'encyclopedia/items/anim.css';
/**
 * I958: "On auction now", filled by encyclopedia/auctions-now.js from the site's public count
 * (groddle-afternoon-site src/LedgerAuction.php counts); hidden without JavaScript, without the site, or with none
 * running. '' for an item the Auction House will not list. `quiet` modules read no game data, so no mapTags.
 */
const AUCTIONS_JS = 'encyclopedia/auctions-now.js';
const tradeTable = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));
const onAuction = (id, p, P, currants) => (tradeTable.items[id] && auctionable(id, tradeTable)
  ? `<div class="ency-auctions" data-auctions="${esc(id)}" data-auctions-url="${p}wp-json/groddle/v1/auctions/now" hidden><h4 class="cat-sub-h">On auction now</h4><div class="ency-auctions-card"><div><p><b><span data-auctions-n></span> ${P.img(currants, 'ency-chip-ic', 18)} <span data-auctions-each></span></b></p><p class="ency-auctions-when" aria-live="polite"></p></div><a class="ency-auctions-go" href="${p}play/online/#auctions=${esc(id)}">See them in the game</a></div></div>` : '');

const shell = ({ p, title, description, body, script, scriptKey = null, css = null, more = {} }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="${esc(description)}" />
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="${p}${sharedLink('restoration/restoration.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('changelog/changelog.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('site/site-nav.css', root)}" />
${script || more.modules?.length ? mapTags(p) : ''}  <script src="${p}${sharedLink('site/theme.js', root)}"></script>
  <link rel="stylesheet" href="${p}${sharedLink('encyclopedia/items/catalog.css', root)}" />
${css ? `  <link rel="stylesheet" href="${p}${css}?v=${moduleKeyOf(css, root)}" />\n` : ''}${(more.css || []).map((c) => `  <link rel="stylesheet" href="${p}${c}?v=${moduleKeyOf(c, root)}" />\n`).join('')}  <link rel="icon" href="${p}favicon.svg?v=arch" type="image/svg+xml" />
  <link rel="icon" href="${p}favicon.ico?v=arch" sizes="32x32" />
  <link rel="apple-touch-icon" href="${p}apple-touch-icon.png?v=arch" />
${script ? `  <script type="module" src="${script}?v=${moduleKeyOf(scriptKey || `${OUT}/${script}`, root)}"></script>\n` : ''}${(more.modules || []).map((m) => `  <script type="module" src="${p}${m}?v=${moduleKeyOf(m, root)}"></script>\n`).join('')}${(more.quiet || []).map((m) => `  <script type="module" src="${p}${m}?v=${moduleKeyOf(m, root)}"></script>\n`).join('')}</head>
<body class="notes catalog">
${siteNav(p, 'items')}
${sectionRow(p, 'items')}
${body}
${FOOT(p)}
</body>
</html>
`;

/** I1638: [category, button, icon]: the catalog's picture buttons. */
const KIND_BUTTONS = [
  ['Food', 'Food', 'simple_slaw'], ['Drinks', 'Drinks', 'cloud_11_smoothie'], ['Garden', 'Garden', 'seed_corn'], ['Resources', 'Resources', 'plank'],
  ['Tools', 'Tools', 'hatchet'], ['Potions and powders', 'Potions', 'sparkle_powder'], ['Bags', 'Bags', 'bag_bigger_green'],
  ['Furniture and home', 'Home', 'furniture_armchair'], ['Toys and games', 'Toys', 'npc_cubimal_piggy'], ['Musicblocks', 'Musicblocks', 'musicblock_d_green_01'],
];

function indexPage(data, vendorIcons = {}, newCount = 0) {
  const c = data.counts;
  const s = c.byStatus;
  const chip = (group, key, label, n, pressed = false) => `<button type="button" class="chip" data-${group}="${esc(key)}" aria-pressed="${pressed}">${group === 'status' && key ? `<span class="dot st-${esc(key)}" aria-hidden="true"></span>` : ''}${esc(label)} <span class="count">${fmt(n)}</span></button>`;
  const getCount = (k) => data.items.filter((i) => i.get.includes(k)).length;
  // I1638: the kinds most people look for, as picture buttons that set the Category select.
  const kinds = KIND_BUTTONS.filter(([name]) => data.categories.includes(name));
  const kind = (name, label, icon, pressed = false) => `<button type="button" class="cat-kind" data-kind="${esc(name)}" aria-pressed="${pressed}">${icon ? `<img src="../../assets/sprites/icons/${icon}@3x.webp" alt="" width="30" height="30" />` : ''}${esc(label)}</button>`;
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · Items</p>
      <h1>Item catalog</h1>
      <p class="lead">Every item, how to get it and what it is for.</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="cat-tools">
        <div class="cat-first">
          <label class="history-search cat-search" for="q">
            <span class="visually-hidden">Search items</span>
            <input id="q" type="search" placeholder="Search, e.g. apple, pick, piggy" autocomplete="off" spellcheck="false" />
          </label>
          <div class="chips" role="group" aria-label="In Groddle">
            ${chip('here', 'yes', 'In Groddle', c.inRemake, true)}
            ${chip('here', 'no', 'Not in Groddle', c.listed - c.inRemake)}
            ${chip('here', '', 'Everything', c.listed)}
          </div>
        </div>
        <div class="cat-kinds" role="group" aria-label="Kind of item">
          ${kind('', 'All kinds', '', true)}
          ${kinds.map(([name, label, icon]) => kind(name, label, icon)).join('\n          ')}
        </div>
        <details class="cat-more" id="more">
          <summary>More filters<span class="cat-more-n" id="more-n" hidden></span></summary>
          <div class="cat-more-body">
            <div class="cat-selects">
              <label><span>Category</span>
                <select id="cat">
                  <option value="">All categories</option>
    ${data.categories.map((name) => { const pic = data.items.find((i) => i.category === name && i.icon); return `              <option value="${esc(name)}"${pic ? ` data-icon="../../assets/sprites/icons/${esc(pic.id)}.webp"` : ''}>${esc(name)} (${fmt(data.items.filter((i) => i.category === name).length)})</option>`; }).join('\n')}
                </select>
              </label>
              <label><span>Sold by</span>
                <select id="sold">
                  <option value="">Any vendor</option>
    ${data.vendors.map((v) => `              <option value="${esc(v.key)}"${vendorIcons?.[v.key] ? ` data-icon="../../${esc(vendorIcons[v.key])}"` : ''}>${esc(v.label)} (${fmt(data.items.filter((i) => i.sold.includes(v.key)).length)})</option>`).join('\n')}
                </select>
              </label>
              <label><span>Order</span>
                <select id="order">
                  <option value="">Most used first</option>
                  <option value="az">A to Z</option>
                </select>
              </label>
            </div>
            <div class="chips" role="group" aria-label="Status">
              ${chip('status', '', 'All', c.listed, true)}
              ${data.statuses.map((st) => chip('status', st.key, st.label, s[st.key])).join('\n          ')}
            </div>
            <div class="chips" role="group" aria-label="Can get it now">
              <span class="cat-chips-label">Get it now:</span>
              ${data.gets.map((g) => chip('get', g.key, g.label, getCount(g.key))).join('\n          ')}
            </div>
            <div class="chips" role="group" aria-label="Animated">
              ${chip('anim', '1', 'Animated', data.items.filter((i) => i.anim).length)}
              <span class="cat-chips-label">its page plays how it moves in Glitch</span>
            </div>
          </div>
        </details>
      </div>
      <p class="cat-count" id="count" aria-live="polite">${fmt(c.inRemake)} items</p>
      <ul class="cat-grid" id="grid"></ul>
      <p class="cat-empty" id="empty" hidden><span id="empty-text">No items match. Try fewer filters.</span> <button type="button" class="cat-show-all" id="show-all" hidden></button></p>
      <noscript><p class="cat-empty">The catalog list needs JavaScript. Every item also has its own page, starting with <a href="${esc(data.items[0].id)}/">${esc(data.items[0].name)}</a>; each page links to the next.</p></noscript>
      <section class="cat-about" aria-labelledby="about-h">
        <h2 id="about-h">About this catalog</h2>
        <p>Every item in Tiny Speck’s Glitch, from the game’s own code, and whether you can get it in the remake yet.</p>
        <p class="cat-score"><strong>${fmt(c.inRemake)}</strong> of ${fmt(c.listed)} items are in the remake${s.multiplayer ? `, ${fmt(s.multiplayer)} of them in multiplayer` : ''}. The other ${fmt(c.listed - c.inRemake)} are not in Groddle, and each page says why: ${andList([
        s.missing ? `${fmt(s.missing)} ${s.missing === 1 ? 'is' : 'are'} not in yet` : '',
        s.unbuilt_original ? `${fmt(s.unbuilt_original)} ${s.unbuilt_original === 1 ? 'was' : 'were'} never finished by Tiny Speck` : '',
        s.retired_original ? `${fmt(s.retired_original)} ${s.retired_original === 1 ? 'was' : 'were'} retired before Glitch closed` : '',
        s.staff_only ? `${fmt(s.staff_only)} ${s.staff_only === 1 ? 'was a tool' : 'were tools'} for Tiny Speck’s staff` : '',
        s.staff_gift ? `${fmt(s.staff_gift)} ${s.staff_gift === 1 ? 'was a gift' : 'were gifts'} the staff handed out` : '',
        s.lost ? `${fmt(s.lost)} ${s.lost === 1 ? 'is' : 'are'} lost` : '',
      ].filter(Boolean))}.</p>
${newCount ? `      <p class="cat-score ency-more">New in Groddle: <a href="${NEW_LIST_DIR}/">${fmt(newCount)} items</a> that Tiny Speck’s game never had.</p>\n` : ''}      <p class="cat-score ency-more">Stuck on a quest? The rest of the <a href="../">Groddle Encyclopedia</a> has every quest step by step, the animals and people, skills, places and achievements, linked to these items.</p>
        <p class="cat-note">${fmt(c.excluded)} more files in the item folder are not items at all (the game’s own lists, shared code, test items, spawners and markers) and are left out.</p>
      </section>
    </div>
  </main>
`;
  return shell({ p: '../../', title: 'Item catalog · Groddle Encyclopedia', description: `Every item in Tiny Speck's Glitch and its status in the Groddle Afternoon remake: ${fmt(c.inRemake)} of ${fmt(c.listed)} are in.`, body, script: 'catalog.js', css: ANIM_CSS });
}

export const PLANNER_CSS = 'encyclopedia/planner.css';
export const PLANNER_JS = 'encyclopedia/planner.js';

/**
 * An item page's "What do I need?" (players in Global, 12-09): the plan for one, drawn at build time
 * by the planner's own code (encyclopedia/planner-core.js), which encyclopedia/planner.js redraws
 * for any number and the player's buy or make choices. Without the script the plan for one stays.
 */
export function plannerBox(id, planner, p) {
  const res = planFor(planner, [{ id, n: 1 }]);
  const one = planner.items[id];
  return `<div class="pl-box" id="plan" data-planner="${esc(id)}" data-base="${esc(p)}" data-data="${esc(p)}encyclopedia/items/planner.json">
            <h3 class="pl-title">What do I need?</h3>
            <p class="pl-lead">Everything ${esc(article(one.n))} ${esc(one.n)} takes, step by step, down to what you buy or gather. <a class="pl-open" href="${esc(p)}encyclopedia/recipes/planner/?make=${esc(id)}&amp;n=1">Plan more than one</a></p>
            <div class="pl-out">${planHtml(planner, res, { base: p })}</div>
          </div><!-- /pl-box -->`;
}

/** I1624: a seed's or its crop's time to grow in the garden, both stages at the game's own speed (js/garden.js). */
export function growTime(id) {
  const seed = Object.values(SEED_CATALOG).find((x) => x.seedId === id || x.cropId === id);
  return seed ? formatInfoTime(Math.round(growHoursToMs(seed.grow1H + seed.grow2H) / 1000)) : '';
}
const growRow = (id) => (growTime(id) ? `<dt>Grows in</dt><dd>${esc(growTime(id))}, while watered</dd>` : '');

function itemPage(e, ctx) {
  const { it } = e;
  const { remake, inCatalog, names } = ctx;
  const p = '../../../';
  const nameOf = (id) => names.get(id)?.name || remake.uses[id]?.label || seasonalItemDef(id)?.label || id;
  const pluralOf = (id) => names.get(id)?.plural || seasonalItemDef(id)?.namePlural || nameOf(id);
  // A folded variant links the page it shares (data.mjs foldsOf, #505).
  const pageOf = (id) => (inCatalog.has(id) ? id : inCatalog.has(ctx.ency.folds?.get(id)) ? ctx.ency.folds.get(id) : null);
  const link = (id, label = nameOf(id)) => (pageOf(id) ? `<a href="../${esc(pageOf(id))}/">${esc(label)}</a>` : esc(label));
  const linkItem = (id) => (pageOf(id) ? `../${esc(pageOf(id))}/` : null);
  const qty = (id, n) => (n === 1 || n === '1' ? `${article(nameOf(id))} ${link(id)}` : `${esc(n)} ${link(id, pluralOf(id))}`);
  const tool = (id) => (id ? `${article(nameOf(id))} ${link(id)}` : '');
  const { ency, costs } = ctx;
  const info = (key) => (key.startsWith('item:') ? (inCatalog.has(key.slice(5)) ? ency.items.get(key.slice(5)) : null) : ency.entries.get(key) || null);
  const P = makeParts(p, info, (key) => (key.startsWith('item:') ? names.get(key.slice(5))?.name : ency.nameOf(key)));

  const recipeText = (r) => {
    const inputs = andList((r.inputs || []).map((i) => qty(i.classTsid, i.qty)));
    const outs = (r.outputs || []).filter((o) => o.classTsid !== it.id);
    const mine = (r.outputs || []).find((o) => o.classTsid === it.id);
    const n = mine && mine.qty > 1 ? ` Makes ${esc(mine.qty)}.` : '';
    const also = outs.length ? ` Also makes ${andList(outs.map((o) => qty(o.classTsid, o.qty)))}.` : '';
    const skill = r.skill ? ` Needs ${esc(remake.skillName(r.skill))}.` : '';
    return `${r.tool ? `With ${tool(r.tool)}` : 'By hand'}, from ${inputs}.${n}${also}${skill}`;
  };
  // One way of saying it for the item page and the Encyclopedia's quest pages (tools/encyclopedia/made-from.mjs).
  const convText = (c) => convWords(c, { link, pluralOf, tool });
  const harvestText = (h) => {
    const tools = (h.tools || []).filter((t) => names.has(t) || remake.uses[t]);
    return tools.length ? `${esc(h.text)} with ${orList(tools.map(tool))}.` : esc(h.text.endsWith('.') ? h.text : `${h.text}.`);
  };

  // How to get it in the remake.
  const recipesShown = new Set();
  const ways = e.ways.map((w) => {
    // #1060: where a vendor who is not always about stands (the Extremely Rare Items Vendor).
    if (w.kind === 'sold') return w.note ? `<li>${esc(w.note)}</li>` : '';
    if (w.recipe) return '';
    if (w.conv) return `<li>${convText(w.conv)}</li>`;
    if (w.harvest) return `<li>${harvestText(w.harvest)}</li>`;
    return `<li>${esc(w.text)}</li>`;
  }).filter((li, i, all) => li && all.indexOf(li) === i);
  const uniq = (list) => [...new Set(list)];
  const sold = e.ways.filter((w) => w.kind === 'sold');
  // Only what goes in a pack is sold: street objects stay where they are.
  const sells = inRemake(e.status) && it.takeable ? costs.sellPrice(it.id) : null;
  // Players in Global (12-08): where each store stands, its streets and the nearest to the start (tools/encyclopedia/stores.mjs).
  const standsAt = (key) => {
    const n = ency.storeStreets?.(key) || 0;
    if (!n) return '';
    const near = ency.storeNear(key);
    return `On ${fmt(n)} ${n === 1 ? 'street' : 'streets'}. Nearest to where new players start: ${nearWords(near, P)}.`;
  };
  // The card opens the store's own page (what it sells, every street with one), else its keeper's.
  const storeKey = (v) => (ency.entries.has(`stores:${v}`) ? `stores:${v}` : ency.stores.get(v) || `vendor:${v}`);
  const vendorCards = uniq(sold.map((w) => P.vendorCard(storeKey(w.vendor), { label: w.label, price: w.price, sell: sells ? costs.sellAt(it.id, w.vendor) : 0, where: standsAt(w.vendor) })));
  // "What do I need?" (tools/catalog/planner.mjs, encyclopedia/planner-core.js): one of it, down to what you buy or gather.
  const planBox = ctx.planner && ctx.planner.items[it.id]?.r?.length && e.status === 'source' ? plannerBox(it.id, ctx.planner, p) : '';
  // Each recipe with every skill it needs, its energy and its time (tools/catalog/costs.mjs).
  const skillWord = (id) => esc(ency.entries.get(`skills:${id}`)?.name || remake.skillName(id));
  const costChips = (c) => [
    P.chip(c.energy ? `${fmt(c.energy)} energy each` : 'no energy'),
    P.chip(esc(c.time)),
    ...(c.better ? [P.chip(`quicker with ${skillWord(c.better)}`)] : []),
  ];
  const recipeRows = uniq(e.ways.filter((w) => w.recipe).map((w) => {
    const c = costs.recipeCosts(w.recipe);
    return P.recipeRow(w.recipe, { id: `recipe-${w.recipe.key}`, skills: c.skills, chips: costChips(c) });
  }));

  // What it is used for in the remake.
  const uses = [];
  // Recipes it goes into, and recipes it is the tool for: a tile of each result, linking its recipe.
  const recipeTile = (r, subText) => {
    const out = r.outputs?.[0]?.classTsid;
    return out && inCatalog.has(out) ? P.tile(`item:${out}`, { name: r.name, anchor: `recipe-${r.key}`, sub: subText }) : P.tile(`recipe:${r.key}`, { name: r.name, sub: subText });
  };
  const seenUse = new Set();
  // The tile's line: the tool, the skills, the energy and the time, as the recipe row on the result's page has them.
  const costLine = (r, withTool) => {
    const c = costs.recipeCosts(r);
    return [
      ...(withTool ? [r.tool ? esc(`with ${nameOf(r.tool)}`) : 'by hand'] : []),
      ...c.skills.map(skillWord),
      // Report #338: the achievement the Make window asks for (Wavy Gravy: Super Saucier).
      ...(r.achievements || []).map((a) => esc(`the ${ency.entries.get(`achievements:${a}`)?.name || a.replace(/_/g, ' ')} achievement`)),
      c.energy ? `${fmt(c.energy)} energy` : 'no energy',
      esc(c.time.replace(/ seconds?\b/, ' s')),
    ].join(', ');
  };
  const usedIn = (remake.usedIn.get(it.id) || []).filter((r) => !seenUse.has(r.key) && seenUse.add(r.key))
    .map((r) => recipeTile(r, costLine(r, true)));
  const seenTool = new Set();
  const makes = (remake.toolFor.get(it.id) || []).filter((r) => !seenTool.has(r.key) && seenTool.add(r.key)).map((r) => recipeTile(r, costLine(r, false)));
  const useTiles = [
    usedIn.length ? `<h3>An ingredient in ${usedIn.length === 1 ? 'one recipe' : `${usedIn.length} recipes`}</h3>\n          ${P.tiles(usedIn)}` : '',
    makes.length ? `<h3>The tool for ${makes.length === 1 ? 'one recipe' : `${makes.length} recipes`}</h3>\n          ${P.tiles(makes)}` : '',
  ].filter(Boolean).join('\n          ');
  for (const c of remake.otherUses.get(it.id) || []) {
    const outs = andList(uniq(c.outputs).map((o) => link(o)));
    const kind = c.source.split(':')[0];
    const text = {
      garden: `Plant it in a garden plot to grow ${outs}.`,
      transform: `Its ${esc((c.source.split(':')[1] || '').replace(/_/g, ' '))} verb turns it into ${outs}.`,
      assembly: `A part for ${outs}.`,
      still: `Distil it in ${tool('still')} for ${outs}.`,
      paper: `Write on it to make ${outs}.`,
      piggy_plop: `Feed it to a Piggy, which plops out ${outs}.`,
      incubation: `A Chicken can incubate it into ${outs}.`,
      herdkeeping: `Use it to catch ${outs}.`,
      season: `During ${esc(holidayNameForSource(c.source))} it becomes ${outs}.`,
      ore_grinder: `Grind it in ${tool('ore_grinder')} for ${outs}.`,
      smelter: `Smelt five in ${tool('smelter')} for ${outs}.`,
      iconize: `Eleven of them make ${outs}.`,
    }[kind] || `Makes ${outs}.`;
    uses.push(`<li>${text}</li>`);
  }
  for (const t of remake.toolUses.get(it.id) || []) uses.push(`<li>${esc(t.text)}.</li>`);
  const use = remake.uses[it.id]?.use;
  if (use?.kind === 'food' && use.energy) uses.push(`<li>Eat it for ${fmt(use.energy)} energy.</li>`);
  if (use?.kind === 'drink') {
    const fx = [use.mood && `${fmt(use.mood)} mood`, use.energy && `${fmt(use.energy)} energy`, use.xp && `${fmt(use.xp)} iMG`].filter(Boolean);
    if (fx.length) uses.push(`<li>Drink it for ${andList(fx)}.</li>`);
  }
  const buffItem = remake.buffItems[it.id];
  if (buffItem) uses.push(`<li>${esc(buffItem.verb)} it: ${esc(buffItem.effectHint)}.</li>`);
  // What the remake does with it beyond recipes and food (tools/catalog/uses.mjs), or, when nothing, says so.
  const more = ctx.usesFor(it.id);
  for (const line of more?.lines || []) uses.push(`<li>${esc(line)}</li>`);
  // A variant folded into this page (#505) keeps what it does differently (foldedUseLines).
  for (const line of foldedUseLines(it.id, ctx.ency.folds, ctx.usesFor)) uses.push(`<li>${esc(line)}</li>`);
  if (!uses.length && !useTiles && e.status === 'source') {
    const keep = more?.none || (it.takeable ? 'Nothing in the remake uses it yet: you keep it as a collectible.' : 'It is part of the street: there is nothing to do with it yet.');
    uses.push(`<li class="cat-none">${esc(keep)}${sells ? ` A vendor will buy it for ${fmt(sells.usual)} ${sells.usual === 1 ? 'currant' : 'currants'}.` : ''}</li>`);
  }
  const usesHtml = uniq(uses);

  // Buffs (GSJS catalog_buffs.js names and descriptions, via buffs.json).
  // buffs.json keeps catalog_buffs.js's escaped quotes (\\"Take a picture\\"); unescape them.
  const unq = (t) => String(t).replace(/\\(["'/])/g, '$1');
  const buffLine = (b, after = '') => `<li><strong>${esc(unq(b.name))}</strong>${b.desc ? `: ${gsjsHtml(unq(b.desc), linkItem).join(' ')}` : ''}${after}</li>`;
  const itemBuffs = remake.itemBuffs.get(it.id) || [];
  const buffs = itemBuffs.filter((b) => !remake.questTimers.has(b.classTsid)).map((b) => buffLine(b));
  // A quest's countdown shows this item's picture; it is not something the item does (readQuestTimers).
  const timers = itemBuffs.filter((b) => remake.questTimers.has(b.classTsid)).map((b) => {
    const quest = ctx.quests[remake.questTimers.get(b.classTsid).quest];
    const title = quest?.title ? `“${esc(String(quest.title).trim())}”` : 'it belongs to';
    return buffLine(b, `${/[.!?]$/.test(plainText(unq(b.desc))) ? '' : '.'} The countdown for the quest ${title}, shown with this item’s picture: if it runs out first, the quest fails.`);
  });

  const status = STATUS[e.status];
  const nr = neverReleased(`item:${it.id}`);
  const isMusic = it.id.startsWith('musicblock_') || it.tags.includes('musicblock');
  const musicHref = `${p}musicblocks/${ctx.musicCards.has(it.id) ? `#${esc(it.id)}` : ''}`;
  // The largest CC0 art the build has for it (tools/catalog/hero.mjs); the heading beside it names it.
  // Austin 2026-12-07: an item not in Groddle keeps its page with or without art; without, it says so.
  const here = inRemake(e.status);
  const icon = e.hero
    ? `<img class="cat-hero-icon cat-from-${e.hero.from}" src="${p}${esc(e.hero.src)}"${srcsetAttrs(e.hero.pic, e.hero.w, p, esc)} alt="" width="${e.hero.w}" height="${e.hero.h}" fetchpriority="high" />`
    : here ? '<span class="cat-hero-icon cat-ph" aria-hidden="true"></span>'
      : '<span class="cat-hero-icon cat-ph cat-lost-pic"><span>Picture lost</span></span>';
  // Report G174 (Austin 2026-12-09): lost-icon items whose picture was drawn for Groddle are marked explicitly.
  const drawnLostNote = DRAWN_FOR_GRODDLE_LOST_ICONS.has(it.id)
    ? 'Picture drawn for Groddle; Tiny Speck’s original icon did not survive.'
    : '';
  // Not in Groddle: one plain line on why (tools/catalog/why-not.mjs), and a staff gift's occasion.
  const whyLine = here || nr ? '' : `${STATUS_TEXT[e.status] || ''}${e.event ? ` ${e.event.startsWith('the ') ? `It marked ${e.event}.` : `It was ${e.event}.`}` : ''}${e.hero ? '' : ' No picture of it survives.'}`;
  const desc = gsjsHtml(it.desc, linkItem);
  const extras = it.extras.map((x) => gsjsHtml(x, linkItem).join(' ')).filter(Boolean);
  const verbs = it.verbs.filter((v, i, a) => a.findIndex((o) => o.name === v.name) === i);
  // Review B5: the eat verbs' game-time tooltip, from the food's own energy (items/include/food.js).
  const foodEnergy = remake.uses[it.id]?.use?.kind === 'food' ? remake.uses[it.id].use.energy || 0 : 0;

  // Report #669: every style the picker offers for it, with its picture and price (tools/catalog/styles.mjs).
  const styles = stylesSection(it.id, { p, esc });
  // #1060: how it moves, played from its sprite strip (tools/catalog/anim-preview.mjs).
  const preview = previewFigure(it.id, { p, esc });
  // I958: how many are on auction now, for an item players can have.
  const onNow = ['source', 'multiplayer'].includes(e.status) && !nr && onAuction(it.id, p, P, info('item:pile_of_currants')?.icon);
  const auctions = onNow ? `          ${onNow}\n` : '';
  const remakeBody = e.status === 'source'
    ? `
          <div class="cat-answers">
          <div class="cat-answer${vendorCards.length || recipeRows.length ? ' cat-answer-wide' : ''}">
          <h3>How to get it</h3>
${vendorCards.length ? `          <h4 class="cat-sub-h">Sold by</h4>\n          ${P.vendors(vendorCards).replace('class="ency-vendors"', 'class="ency-vendors ency-vendors-where"')}\n` : ''}${auctions}${recipeRows.length ? `${vendorCards.length ? '          <h4 class="cat-sub-h">Made</h4>\n' : ''}          ${recipeRows.join('\n          ')}\n` : ''}${ways.length ? `          <ul class="cat-list">
            ${ways.join('\n            ')}
          </ul>\n` : ''}          </div>
${usesHtml.length ? `          <div class="cat-answer${vendorCards.length || recipeRows.length ? ' cat-answer-wide' : ''}"><h3 class="cat-for">What it is for</h3>
          <ul class="cat-list">
            ${usesHtml.join('\n            ')}
          </ul></div>\n` : ''}          </div>
${planBox ? `          ${planBox}\n` : ''}${useTiles ? `          ${usesHtml.length ? useTiles : useTiles.replace('<h3>', '<h3 class="cat-for">')}\n` : ''}${styles ? `          ${styles}\n` : ''}${isMusic ? `          <p class="cat-music"><a href="${musicHref}">Hear it on the Musicblocks page</a></p>\n` : ''}`
    : e.status === 'multiplayer' && e.mpHow && !nr
      ? `
          <h3>How to get it</h3>
          <p class="cat-mp-how">${esc(e.mpHow)}</p>${auctions ? `\n${auctions}` : ''}`
    : `${isMusic ? `\n          <p class="cat-music"><a href="${musicHref}">Hear the Musicblocks on their own page</a></p>` : ''}${nr || e.status !== 'missing' ? '' : `
          <p class="cat-muted">You can’t get it in the remake yet, so there is nothing to make with it or use it for here.</p>`}`;

  // The encyclopedia's way back to this item: where to find it (every store, creature, person and
  // thing that sells or gives it, once: tools/encyclopedia/where-to-find.mjs), quests, places, achievements.
  const backs = ency.back.get(`item:${it.id}`) || [];
  const fromAll = (test) => backs.filter((b) => test(b) && ency.entries.has(b.from)).filter((b, i, a) => a.findIndex((x) => x.from === b.from) === i);
  const QUEST_REL = { needs: 'needs it', tool: 'needs it as a tool', rewards: 'a reward', gives: 'given to you', mentions: 'named in it', involves: 'involves it' };
  const qRank = { needs: 0, tool: 1, rewards: 2, gives: 3, involves: 4, mentions: 5 };
  // G1021: a quest the game never offers is no way to get it: its reward or gift reads as what it is.
  const NOT_OFFERED = { unbuilt_original: 'never offered in Glitch', retired_original: 'retired by Tiny Speck', staff_only: 'only for Tiny Speck’s staff' };
  const unoffered = (b) => (b.rel === 'rewards' || b.rel === 'gives') && !QUEST_OFFERED.has(ctx.questStatus?.get(b.from.slice(7)));
  const questTiles = fromAll((b) => b.from.startsWith('quests:')).map((b) => ({ ...b, rel: backs.filter((x) => x.from === b.from).sort((x, y) => qRank[x.rel] - qRank[y.rel])[0].rel }))
    .map((b) => (unoffered(b) ? { ...b, rel: 'unoffered', sub: `${QUEST_REL[b.rel]}, ${NOT_OFFERED[ctx.questStatus?.get(b.from.slice(7))] || 'not offered in the remake'}` } : b))
    .sort((a, b) => (qRank[a.rel] ?? 6) - (qRank[b.rel] ?? 6)).map((b) => P.tile(b.from, { sub: b.sub || QUEST_REL[b.rel] || '' }));
  // #505: someone you meet who is also an item (Street Spirit, Magic Rock, Butler, Hell's Bartender) has the
  // regions it is found in on its People page; the item page shows the same, and links there.
  const person = [...ency.entries.values()].find((x) => x.itemPage === it.id) || null;
  const personLives = person ? (ency.back.get(person.key) || []).filter((b) => b.rel === 'lives' && ency.entries.has(b.from)) : [];
  const placeChips = [...fromAll((b) => b.from.startsWith('places:') && b.rel === 'lives'), ...personLives].filter((b, i, a) => a.findIndex((x) => x.from === b.from) === i).sort((a, b) => b.n - a.n)
    .map((b) => P.chip(`${esc(ency.entries.get(b.from).name)} <b>${fmt(b.n)}</b>`, { link: P.href(b.from), cls: 'ency-place' }));
  const streetsWith = streetsWithIt(it.id, P, ency, info);
  const achTiles = fromAll((b) => b.from.startsWith('achievements:')).map((b) => P.tile(b.from, { sub: b.n > 1 ? `${fmt(b.n)} times` : '' }));
  // Music and sounds (tools/encyclopedia/sounds.mjs): the sounds Tiny Speck's game played from this item.
  const soundTiles = fromAll((b) => b.from.startsWith('sounds:')).map((b) => P.tile(b.from));
  // Encyclopedia review (2026-12-10): the home projects (Restore projects, your Tower's) that ask for it, linked.
  const homeRel = (b) => b.from.startsWith('feats:') && ency.entries.get(b.from)?.home && (b.rel === 'needs' || b.rel === 'tool');
  const homeTiles = fromAll(homeRel).map((b) => P.tile(b.from, { sub: backs.some((x) => x.from === b.from && x.rel === 'needs') ? 'asks for it' : 'work done with it' }));
  // #668: the "How do I…" guides that rely on this item (tools/encyclopedia/guides.mjs covers).
  const how = howLinks(`item:${it.id}`, ency, p);
  const encyBody = [
    how ? `<h3>How do I…</h3>\n        ${how}` : '',
    whereToFind(it.id, P, ency),
    person ? `<h3>People</h3>\n        ${P.tiles([P.tile(person.key, { sub: 'who they are and where to meet them' })])}` : '',
    questTiles.length ? `<h3>Quests</h3>\n        ${P.tiles(questTiles)}` : '',
    // G1183: the streets that have one, by region (the remake's own streets); Tiny Speck's region counts when none does.
    streetsWith ? `<h3>Where it is found</h3>\n        ${streetsWith}` : placeChips.length ? `<h3>Where it is found</h3>\n        <p class="ency-lead-small">Regions on the map, with how many there are in each, from the streets’ own files.</p>\n        ${P.chips(placeChips)}` : '',
    homeTiles.length ? `<h3>Home projects</h3>\n        ${P.tiles(homeTiles)}` : '',
    achTiles.length ? `<h3>Achievements</h3>\n        ${P.tiles(achTiles)}` : '',
    soundTiles.length ? `<h3>Sounds</h3>\n        ${P.tiles(soundTiles)}` : '',
    // #912: an item made for Groddle that is drawn from this one (new-items.mjs basedOn).
    ctx.madeFrom?.length ? `<h3>New in Groddle</h3>\n        <p class="ency-lead-small">Made for Groddle from this one.</p>\n        ${P.tiles(ctx.madeFrom.map((n) => newTile(P, n, 'new in Groddle')))}` : '',
  ].filter(Boolean).join('\n        ');

  const holidays = holidaysOfItem(it.id);
  const holidayRow = holidays.length
    ? `<dt>${holidays.length === 1 ? 'Holiday' : 'Holidays'}</dt><dd>${andList(holidays.map((h) => `<a href="../../holidays/${esc(h.id)}/">${esc(h.label)}</a>`))}</dd>`
    : '';
  // Report #1125: an item in the remake leads with how to get it and what it is for; Tiny Speck's words and
  // the facts box follow. An item not in Groddle keeps Tiny Speck's section first: it has little else.
  // I1637: the picture and every figure stand together at the left (the facts box and the old header's chips in one).
  const coins = (n) => `${fmt(n)} ${n === 1 ? 'currant' : 'currants'}`;
  const facts = [
    `<dt>Base price</dt><dd>${it.baseCost ? coins(it.baseCost) : 'None'}</dd>`,
    // What a vendor pays for one in the remake (tools/catalog/costs.mjs).
    sells ? `<dt>Vendors pay</dt><dd>${coins(sells.usual)}${sells.at.length ? ` (${andList(sells.at.map((a) => `the ${esc(a.label)} pays ${fmt(a.price)}`))})` : ''}</dd>` : '',
    it.stackmax ? `<dt>Stacks to</dt><dd>${fmt(it.stackmax)}</dd>` : '',
    use?.energy ? `<dt>Energy</dt><dd>${fmt(use.energy)}</dd>` : '',
    use?.mood ? `<dt>Mood</dt><dd>${fmt(use.mood)}</dd>` : '',
    here ? growRow(it.id) : '',
    // I1255: how many players a race ticket's game needs, you included (js/races.js).
    ticketPlayers(it.id) ? `<dt>Needs</dt><dd>${ticketPlayers(it.id)} players online</dd>` : '',
    `<dt>Category</dt><dd>${esc(e.category)}</dd>`,
    holidayRow,
    it.tags.length ? `<dt>Tags</dt><dd><ul class="note-tags">${it.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></dd>` : '',
  ].filter(Boolean).join('\n          ');
  const originalBand = (inGrid) => `    <section class="${inGrid ? '' : 'band band-alt '}cat-original" aria-labelledby="orig-h">
      <div${inGrid ? '' : ' class="wrap"'}>
        <div>
          <h2 id="orig-h">In Tiny Speck’s game</h2>
          ${desc.length ? `<div class="cat-desc">${desc.map((d) => `<p>${d}</p>`).join('')}</div>` : '<p class="cat-muted">The game code gives it no description.</p>'}
${preview ? `          ${preview}\n` : ''}${extras.length ? `          <ul class="cat-list cat-extras">\n${extras.map((x) => `            <li>${x}</li>`).join('\n')}\n          </ul>\n` : ''}${buffs.length ? `          <h3>Buffs</h3>\n          <ul class="cat-list">\n            ${buffs.join('\n            ')}\n          </ul>\n` : ''}${timers.length ? `          <h3>Quest timers</h3>\n          <ul class="cat-list">\n            ${timers.join('\n            ')}\n          </ul>\n` : ''}          <p class="cat-source">From Tiny Speck’s game code.</p>
        </div>
      </div>
    </section>`;
  // I1637: on a page of something you can get, the answers stand right under its name, so the heading is only read out.
  const remakeBand = (inGrid) => `    <section class="${inGrid ? '' : 'band band-alt '}cat-remake" aria-labelledby="remake-h">
      <div${inGrid ? '' : ' class="wrap"'}>
        <h2 id="remake-h"${here ? ' class="visually-hidden"' : ''}>${here ? 'In the remake' : 'In Groddle'}</h2>
        <div class="cat-remake-body">
          ${e.status === 'source' && !nr ? '' : `<p class="cat-status-text">${esc(nr ? nr.remake : here || e.status === 'missing' ? STATUS_TEXT[e.status] : 'Not in Groddle: there is no way to get it here.')}</p>`}${remakeBody}${ITEM_ARCHIVE_NOTES[it.id] ? `
          <h3 class="cat-archive-h">A note from the archive</h3>
          ${ITEM_ARCHIVE_NOTES[it.id].map((t) => `<p class="cat-archive-note">${esc(t)}</p>`).join('\n          ')}` : ''}
        </div>
      </div>
    </section>`;
  const body = `
  <main class="cat-item">
    <div class="wrap cat-item-grid">
  <header class="masthead note-head cat-item-head">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Items</a> · ${esc(e.category)}</p>
      <h1>${esc(it.name)}</h1>
      ${it.plural && it.plural !== it.name ? `<p class="cat-plural">Plural: ${esc(it.plural)}</p>` : ''}
      ${e.status === 'source' && !nr ? '' : `<p class="cat-status"><span class="pill st-${esc(e.status)}">${esc(status.label)}</span>${nr ? ` ${neverReleasedTag()}` : ''}${here ? '' : ' <span class="cat-out">Not in Groddle</span>'}</p>`}${nr ? `\n      ${neverReleasedNote(nr)}` : ''}${whyLine ? `\n      <p class="cat-why">${esc(whyLine)}</p>` : ''}${drawnLostNote ? `\n      <p class="cat-why cat-drawn-note">${esc(drawnLostNote)}</p>` : ''}
  </header>
      <section class="cat-side" aria-label="Facts">
        <div class="cat-hero-frame">${icon}</div>
        <dl class="cat-facts">
          ${facts}
        </dl>
      </section>
${here ? remakeBand(true) : originalBand(true)}
    </div>

${here ? originalBand(false) : remakeBand(false)}
${encyBody ? `
    <section class="band ency-band cat-ency" aria-labelledby="ency-h">
      <div class="wrap">
        <h2 id="ency-h">In the encyclopedia</h2>
        ${encyBody}
      </div>
    </section>
` : ''}${verbs.length ? `
    <section class="band${encyBody ? ' band-alt' : ''} cat-verbs-band" aria-labelledby="verbs-h">
      <div class="wrap">
        <h2 id="verbs-h">Verbs</h2>
        <p class="section-lead">What the original let you do with it, with Tiny Speck’s tooltips.</p>
        <dl class="cat-verbs">
${verbs.map((v) => verbRow(v.name, foodEatTooltip(v.id, foodEnergy) || fillTooltip(v.tooltip, { name: it.name, vars: foodEnergy && /^eat/.test(v.id) ? { energy: foodEnergy } : {} }))).join('\n')}
        </dl>
      </div>
    </section>
` : ''}
    <nav class="band${((encyBody ? 1 : 0) + (verbs.length ? 1 : 0)) % 2 ? ' band-alt' : ''} note-after" aria-label="More items">
      <div class="wrap">
        <div class="note-pager">
          ${ctx.prev ? `<a class="note-pager-older" href="../${esc(ctx.prev.it.id)}/" rel="prev"><span>Previous${sep(':')}</span> ${esc(ctx.prev.it.name)}</a>` : '<span></span>'}
          ${ctx.next ? `<a class="note-pager-newer" href="../${esc(ctx.next.it.id)}/" rel="next"><span>Next${sep(':')}</span> ${esc(ctx.next.it.name)}</a>` : '<span></span>'}
        </div>
        <p class="note-all"><a href="../">All ${fmt(ctx.total)} items</a> · <a href="../../">Search the encyclopedia</a></p>
      </div>
    </nav>
  </main>
`;
  const plainDesc = plainText(it.desc);
  return shell({
    p,
    title: `${it.name} · Groddle Encyclopedia`,
    description: `${plainDesc ? `${plainDesc.slice(0, 150)} ` : ''}${here ? `${status.label}${e.status === 'source' ? '' : ' in the remake'}.` : `${status.label}: not in Groddle.`}`.trim(),
    body,
    // I394, #1060: a page with a preview, an animated style or a lit lamp style plays them (encyclopedia/items/anim-preview.js).
    ...(preview || hasAnimatedStyle(it.id) || (e.status === 'source' && hasLitStyle(it.id)) ? { script: '../anim-preview.js', scriptKey: `${OUT}/anim-preview.js`, css: ANIM_CSS } : {}),
    // The Sold by streets and "What do I need?" (encyclopedia/planner.css, planner.js).
    more: { css: vendorCards.length || planBox ? [PLANNER_CSS] : [], modules: planBox ? [PLANNER_JS] : [], quiet: auctions ? [AUCTIONS_JS] : [] },
  });
}

/* -- New in Groddle (#912) ------------------------------ */

/** A tile for an item made for Groddle, linking its page (P: makeParts of the page). */
/** An item made for Groddle's picture: its def's own (another item's art, as the Groddle Gazette wears note_hint's), or its class's icon. */
export const newItemPic = (n) => (n.icon ? picture(n.icon) : itemIcon(n.id));

function newTile(P, n, sub = '') {
  return `<li><a class="ency-tile" href="${P.href(`item:${n.id}`)}"><span class="ency-tile-pic">${P.img(newItemPic(n), 'ency-ic', 48)}</span> <span class="ency-tile-name">${esc(n.name)}${sub ? sep() : ''}</span>${sub ? ` <span class="ency-tile-sub">${esc(sub)}</span>` : ''}</a></li>`;
}

/** What says the item is ours, on its page and the list. */
const NEW_TEXT = 'New in Groddle: Tiny Speck’s game never had it.';

/** One item made for Groddle: its words from the game, how to get it, and what it is drawn from. */
function newItemPage(n, ctx) {
  const p = '../../../';
  const { inCatalog, names, ency, costs, remake } = ctx;
  const others = new Map(ctx.newItems.map((o) => [o.id, o]));
  const info = (key) => {
    if (!key.startsWith('item:')) return ency.entries.get(key) || null;
    const id = key.slice(5);
    if (others.has(id)) return { name: others.get(id).name, icon: newItemPic(others.get(id)), status: NEW_STATUS };
    return inCatalog.has(id) ? ency.items.get(id) : null;
  };
  const P = makeParts(p, info, (key) => (key.startsWith('item:') ? names.get(key.slice(5))?.name : ency.nameOf(key)));
  const pic = newItemPic(n);
  const onNow = onAuction(n.id, p, P, info('item:pile_of_currants')?.icon);
  const auctions = onNow ? `          ${onNow}\n` : '';
  const big = ctx.hero;
  const hero = big
    ? `<img class="cat-hero-icon cat-from-${big.from}" src="${p}${esc(big.src)}"${srcsetAttrs(big.pic, big.w, p, esc)} alt="" width="${big.w}" height="${big.h}" fetchpriority="high" />`
    : pic
      ? P.img(pic, 'cat-hero-icon', Math.min(208, Math.max(pic.w, pic.h) * 2), '')
      : '<span class="cat-hero-icon cat-ph" aria-hidden="true"></span>';
  const vendorCards = n.sold.map((s) => P.vendorCard(ency.stores.get(s.store) || `vendor:${s.store}`, { label: `${s.label}, during ${s.season}`, price: s.price }));
  const recipe = n.recipe ? (() => {
    const c = costs.recipeCosts({ key: n.recipe.id, ...n.recipe });
    // The A to Z of recipes links by the recipe list's key, which is not always its id (the Refrigerator's).
    const recipeKey = Object.entries(content('recipes.json')).find(([, r]) => r.id === n.recipe.id)?.[0] || n.recipe.id;
    const chips = [
      P.chip(c.energy ? `${fmt(c.energy)} energy each` : 'no energy'),
      P.chip(esc(c.time)),
      ...(n.recipeSeason ? [P.chip(`only during ${esc(n.recipeSeason)}`)] : []),
    ];
    return P.recipeRow({ ...n.recipe, name: '' }, { id: `recipe-${recipeKey}`, skills: c.skills, chips });
  })() : '';
  const questLink = n.quest?.classTsid && ency.entries.has(`quests:${n.quest.classTsid}`)
    ? `<a href="${P.href(`quests:${n.quest.classTsid}`)}">${esc(n.quest.title)}</a>`
    : n.quest ? esc(n.quest.title) : '';
  const ways = [
    // Not "the quest “…”": that names one of Tiny Speck's quests (tests/catalog-how-to-get-1021.test.js); this one is ours.
    ...(n.quest ? [`The reward for ${questLink}, a quest ${n.quest.kicker ? `the ${esc(n.quest.kicker)} offers` : 'of the remake'}.`] : []),
    ...n.sources.map(esc),
    ...(n.how ? [esc(n.how)] : []),
  ];
  const use = remake.uses[n.id]?.use;
  // Idea I382: what it is for, in our words (the register row's `use`).
  const uses = n.use.length ? `<h3>What it is for</h3>
          <ul class="cat-list">
            ${n.use.map((u) => `<li>${esc(u)}</li>`).join('\n            ')}
          </ul>` : '';
  const based = n.basedOn ? `<h3>Drawn from</h3>
          ${P.tiles([P.tile(`item:${n.basedOn}`, { sub: 'Tiny Speck’s item, whose picture it shares' })])}` : '';
  // #960: the looks Change Style gives it (Trophy Case shares Tiny Speck's pieces; others use stylesSection).
  const styles = n.styles?.length ? `<h3>Styles</h3>
          <p>Change Style in Decorate dresses it as any of these. A style bought once stays yours on that piece.</p>
          <p><a href="${p}${FURNITURE_PAGE}#${esc(galleryAnchor(n.id))}">Every piece’s styles side by side</a>.</p>
          ${P.tiles(n.styles.map((s) => P.tile(`item:${s.cls}`, { sub: s.currants ? `${fmt(s.currants)} currants` : 'Free' })))}` : stylesSection(n.id, { p, esc });
  // #668: the "How do I…" guides that rely on it (guides.mjs covers: the Groddle Gazette's treehouse guide, idea I382).
  const how = howLinks(`item:${n.id}`, ency, p);
  const mates = ctx.newItems.filter((o) => o.entry === n.entry && o.id !== n.id);
  const i = ctx.newItems.indexOf(n);
  const prev = ctx.newItems[i - 1];
  const next = ctx.newItems[i + 1];
  const holidays = holidaysOfItem(n.id);
  const holidayRow = holidays.length
    ? `<dt>${holidays.length === 1 ? 'Holiday' : 'Holidays'}</dt><dd>${andList(holidays.map((h) => `<a href="../../holidays/${esc(h.id)}/">${esc(h.label)}</a>`))}</dd>`
    : '';
  const body = `
  <main class="cat-item">
    <div class="wrap cat-item-grid">
  <header class="masthead note-head cat-item-head">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Items</a> · <a href="../${NEW_LIST_DIR}/">New in Groddle</a></p>
      <h1>${esc(n.name)}</h1>
      ${n.plural && n.plural !== n.name ? `<p class="cat-plural">Plural: ${esc(n.plural)}</p>` : ''}
      <p class="cat-status"><span class="pill st-${NEW_STATUS}" style="--tone: var(--moss)">${esc(statusLabel(NEW_STATUS))}</span></p>
  </header>
      <section class="cat-side" aria-label="Facts">
        <div class="cat-hero-frame">${hero}</div>
        <dl class="cat-facts">
          <dt>Base price</dt><dd>${n.baseCost ? `${fmt(n.baseCost)} ${n.baseCost === 1 ? 'currant' : 'currants'}` : 'None'}</dd>
          ${n.stackMax ? `<dt>Stacks to</dt><dd>${fmt(n.stackMax)}</dd>` : ''}
          ${use?.energy ? `<dt>Eat it for</dt><dd>${fmt(use.energy)} energy</dd>` : ''}${growRow(n.id)}${holidayRow}
          ${n.tags.length ? `<dt>Tags</dt><dd><ul class="note-tags">${n.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></dd>` : ''}
        </dl>
      </section>
      <section class="cat-original" aria-labelledby="made-h">
        <h2 id="made-h">Made for Groddle</h2>
        ${n.desc ? `<div class="cat-desc"><p>${esc(n.desc)}</p></div>` : ''}
        <p class="cat-source">${esc(NEW_TEXT)}</p>
      </section>
    </div>

    <section class="band band-alt cat-remake" aria-labelledby="remake-h">
      <div class="wrap">
        <h2 id="remake-h">In the remake</h2>
        <div class="cat-remake-body">
          <h3>How to get it</h3>
${vendorCards.length ? `          ${P.vendors(vendorCards)}\n` : ''}${auctions}${recipe ? `          ${recipe}\n` : ''}${ways.length ? `          <ul class="cat-list">\n            ${ways.map((w) => `<li>${w}</li>`).join('\n            ')}\n          </ul>\n` : ''}${uses ? `          ${uses}\n` : ''}${how ? `          <h3>How do I…</h3>\n          ${how}\n` : ''}${based ? `          ${based}\n` : ''}${styles ? `          ${styles}\n` : ''}${mates.length ? `          <h3>Goes with it</h3>\n          ${P.tiles(mates.map((m) => newTile(P, m)))}\n` : ''}        </div>
      </div>
    </section>

    <nav class="band note-after" aria-label="More items">
      <div class="wrap">
        <div class="note-pager">
          ${prev ? `<a class="note-pager-older" href="../${esc(prev.id)}/" rel="prev"><span>Previous${sep(':')}</span> ${esc(prev.name)}</a>` : '<span></span>'}
          ${next ? `<a class="note-pager-newer" href="../${esc(next.id)}/" rel="next"><span>Next${sep(':')}</span> ${esc(next.name)}</a>` : '<span></span>'}
        </div>
        <p class="note-all"><a href="../${NEW_LIST_DIR}/">All ${fmt(ctx.newItems.length)} items new in Groddle</a> · <a href="../">Every item</a> · <a href="../../">Search the encyclopedia</a></p>
      </div>
    </nav>
  </main>
`;
  return shell({ p, title: `${n.name} · Groddle Encyclopedia`, description: `${n.desc ? `${n.desc.slice(0, 150)} ` : ''}New in Groddle.`.trim(), body, more: { quiet: auctions ? [AUCTIONS_JS] : [] } });
}

/** The list of items made for Groddle. */
function newListPage(list) {
  const p = '../../../';
  const P = makeParts(p, () => null, () => null);
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Items</a> · New in Groddle</p>
      <h1>New in Groddle</h1>
      <p class="lead">Items made for Groddle Afternoon that Tiny Speck’s game never had: ${fmt(list.length)} so far.</p>
      <p class="cat-score ency-more">Everything else in the <a href="../">item catalog</a> is from Tiny Speck’s own game code.</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      ${P.tiles(list.map((n) => newTile(P, n, n.desc ? n.desc.split(/(?<=[.!?])\s/)[0] : '')))}
    </div>
  </main>
`;
  return shell({ p, title: 'New in Groddle · Groddle Encyclopedia', description: `Items made for Groddle Afternoon that Tiny Speck's Glitch never had: ${fmt(list.length)} so far.`, body });
}

/**
 * How a folded variant's own uses read on its thing's page (#505): a lead-in, or null where the
 * page already says it (the street's Mortar Barnacle is How to get it on the barnacle's page).
 * A variant not named here adds the lines its thing's page does not already have.
 */
export const FOLDED_USES = {
  wood_tree_enchanted: 'In the Enchanted Forests',
  mortar_barnacle: null,
  // The regional Street Spirits (data.mjs sameThingOf: each a street_spirit subclass), by their region (js/street-spirits.js).
  ...Object.fromEntries(Object.values(STREET_SPIRIT_VARIANTS).map((v) => [v.classTsid, `The ${v.region} Street Spirit`])),
  // The Conch on the pedestal: How to get it on the Conch's page already says so.
  conch_decoy: null,
};

/**
 * PURE: the use lines the variants folded into `id` add to its page. A home-cultivation proto's
 * lines (how you cultivate it) only stand in where the thing's page says nothing of its own.
 */
export function foldedUseLines(id, folds, usesFor) {
  const own = new Set(usesFor(id)?.lines || []);
  const out = [];
  for (const [v, to] of folds || []) {
    if (to !== id || FOLDED_USES[v] === null) continue;
    if (v.startsWith('proto_') && own.size) continue;
    const lines = (usesFor(v)?.lines || []).filter((l) => !own.has(l) && !out.includes(l));
    if (!lines.length) continue;
    if (FOLDED_USES[v]) out.push(`${FOLDED_USES[v]}: ${lines.map((l, i) => (i ? l : l[0].toLowerCase() + l.slice(1))).join(' ')}`);
    else out.push(...lines);
  }
  return out;
}

/** A folded variant's old address (#505): it forwards to the page of the thing it is. */
export function foldedPage(it, to) {
  const href = `../${to.id}/`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(to.name)} · Groddle Encyclopedia</title>
  <meta name="robots" content="noindex" />
  <link rel="canonical" href="${href}" />
  <meta http-equiv="refresh" content="0; url=${href}" />
</head>
<body>
  <p>This page moved: <a href="${href}">${esc(to.name)}</a>.</p>
</body>
</html>
`;
}

/* -- Write / check -------------------------------------- */

const STATIC = new Set(['catalog.js', 'catalog.css', 'combobox.js', 'anim-preview.js', 'anim.css']);

function strays(files) {
  const dir = join(pub, OUT);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => (d.isDirectory() ? !files[`${OUT}/${d.name}/index.html`] : !files[`${OUT}/${d.name}`] && !STATIC.has(d.name)))
    .map((d) => `${OUT}/${d.name}${d.isDirectory() ? '/' : ''}`);
}

export function staleFiles(files) {
  const stale = Object.entries(files)
    .filter(([path, html]) => !existsSync(join(pub, path)) || readFileSync(join(pub, path), 'utf8') !== html)
    .map(([path]) => path);
  return [...stale, ...strays(files)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const { files, data, problems } = await buildCatalog();
  if (problems.length) {
    console.error(`Item catalog: ${problems.length} item ${problems.length === 1 ? 'way is' : 'ways are'} not backed by the game (G1021):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  if (process.argv.includes('--check')) {
    const stale = staleFiles(files);
    if (stale.length) {
      console.error(`Item catalog is stale (${stale.length} files, e.g. ${stale.slice(0, 5).join(', ')}): run node tools/catalog/build.mjs`);
      process.exit(1);
    }
    console.log(`Item catalog is current (${Object.keys(files).length} files, ${Math.round(performance.now() - t0)} ms)`);
  } else {
    for (const path of strays(files)) rmSync(join(pub, path), { recursive: true });
    let wrote = 0;
    for (const [path, html] of Object.entries(files)) {
      const abs = join(pub, path);
      if (existsSync(abs) && readFileSync(abs, 'utf8') === html) continue;
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, html);
      wrote += 1;
    }
    const s = data.counts.byStatus;
    console.log(`${data.counts.listed} items (${s.source} in the remake, ${s.multiplayer} in multiplayer, ${s.missing} not yet, ${s.lost} lost, ${s.unbuilt_original} never finished, ${s.retired_original} retired, ${s.staff_only} staff only, ${s.staff_gift} staff gifts; ${data.counts.excluded} not items left out), ${wrote} files written -> ${relative(root, join(pub, OUT))}/ (${Math.round(performance.now() - t0)} ms)`);
  }
}
