/**
 * The encyclopedia's data: every entry of every section (quests, animals,
 * people, skills, places, achievements) and the items they touch, read from
 * the game data at build time, with one cross-reference index so each link has
 * its way back. tools/encyclopedia/build.mjs draws the pages from it, and
 * tools/catalog/build.mjs reads the same index for the item pages.
 * Spec: docs/encyclopedia.md.
 *
 * Sources (read only):
 *  - research/coverage/inventory.sqlite: which entries exist and their status
 *    (kinds quest, npc, skill, location, achievement, item; 'excluded' is left out).
 *  - assets/content/quests.json, skills.json (+ js/better-learning.js), achievements.json.
 *  - glitch-GameServerJS items/npc_*.js and the item classes of people (Street
 *    Spirit, Hell's Bartender, Magic Rock, Butler): name, description, verbs,
 *    the item classes the file creates (createItem*('x')) and the skills it
 *    checks (skills_has('x')). Text only; nothing is evaluated.
 *  - assets/maps/hubs/hub-<id>.json (the 2012 hub maps: streets, store, shrine),
 *    assets/streets/index.json and assets/content/street-ecology.json.
 *  - js/vendor.js stores, js/foxes.js Fox Ranger store, js/bureaucracy.js.
 *  - for the blank stubs left out (isBlankStub): assets/content/recipes.json,
 *    buffs.json, js/drop-tables-data.js, js/resource-nodes.js, js/patches.js,
 *    js/artifacts.js and tools/job-obtainable.mjs supplyConversions.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GSJS, INVENTORY_DB, readGsjsItem } from '../catalog/build.mjs';
import { hasPage, loadWhyNot, shownStatus } from '../catalog/why-not.mjs';
import { readSkills } from '../inventory/gsjs-data.mjs';
import { supplyConversions } from '../job-obtainable.mjs';
import { inRemake, plainText, statusLabel } from './parts.mjs';
import { addSounds } from './sounds.mjs';
import { MORE_SECTIONS, addMoreSections } from './sections.mjs';
import { addStreets, streetsSection } from './streets.mjs';
import { addStores, storesSection } from './stores.mjs';
import { addWhereToFind, GSJS_GIVER_HOW } from './where-to-find.mjs';
import { CREATURE_STILLS, STILLS_DIR } from './creature-stills.mjs';
import { PLACE_CROPS, cropFile } from './place-crops.mjs';
import { regionThumb } from './region-thumbs.mjs';
import { REMAKE_QUESTS, UNSHIPPED_QUESTS, questStatusOf, withRemakeQuests } from './unshipped-quests.mjs';
import { pageArt, pageThumbs } from '../page-art/index.mjs';
import { BADGE_PART_GROUPS } from '../../public/js/badge-parts-data.js?v=7564461c';
import { skillArtFor } from '../../public/js/familiar.js?v=3e8b85a8';
import { CARD_ART_LAYERS } from '../../public/js/imagination-data.js?v=97e742bd';
import { counterNamesThing } from './quest-counters.mjs';

const root = join(import.meta.dirname, '..', '..');
export const PUB = join(root, 'public');
const content = (name) => JSON.parse(readFileSync(join(PUB, 'assets', 'content', name), 'utf8'));
const js = (name) => join(PUB, 'js', name);

/** The sections built so far (docs/encyclopedia.md "Order of work"). */
export const BUILT_SECTIONS = ['quests', 'animals', 'people', 'skills', 'places', 'achievements', 'sounds', 'streets', 'stores', ...MORE_SECTIONS.map((s) => s.key)];

/** Permanent New-in-Groddle badges (not in Tiny Speck's inventory) that earn their own Encyclopedia pages (#2059). */
export const REMAKE_ACHIEVEMENTS = Object.freeze(['stewards_qualification', 'vortex_completist', 'bacon_saver', 'good_fetch']);

const ALL_SECTIONS = [
  { key: 'quests', label: 'Quests', one: 'quest', blurb: 'How to get each quest, every step, what it needs and what it gives.' },
  { key: 'animals', label: 'Animals and creatures', one: 'creature', blurb: 'Where they live, what you can do with them and what they give.' },
  { key: 'people', label: 'People', one: 'person', blurb: 'Vendors and what they sell, the Giants’ shrines and everyone else you meet.' },
  { key: 'skills', label: 'Skills', one: 'skill', blurb: 'What each skill needs, how long it takes and what it opens.', css: 'encyclopedia/sections.css' },
  { key: 'places', label: 'Places', one: 'region', blurb: 'Every region on the map, its streets and what lives on them.' },
  { key: 'achievements', label: 'Achievements', one: 'achievement', blurb: 'Every badge, what earns it and what it rewards.' },
  { key: 'sounds', label: 'Music and sounds', one: 'sound', blurb: 'Every tune and sound of the original, what the remake plays for it, and what is still missing.' },
  streetsSection,
  storesSection,
  // Imagination upgrades, recipes, buffs, feats and street projects, Giants (tools/encyclopedia/sections.mjs).
  ...MORE_SECTIONS.map(({ key, label, one, noun, blurb, groupWord, statusFilter, sample, css, cardCount, scoreMore, tilePic }) => ({ key, label, one, noun, blurb, groupWord, statusFilter, sample, css, cardCount, scoreMore, tilePic })),
];
export const SECTIONS = ALL_SECTIONS.filter((s) => BUILT_SECTIONS.includes(s.key));

export const GIANTS = {
  alph: 'Alph', cosma: 'Cosma', friendly: 'Friendly', grendaline: 'Grendaline', humbaba: 'Humbaba', lem: 'Lem',
  mab: 'Mab', pot: 'Pot', spriggan: 'Spriggan', ti: 'Tii', zille: 'Zille',
};
export const giantIcon = (g) => `assets/sprites/giant-icons/icon_${g === 'ti' ? 'tii' : g}.webp`;

/* -- Pictures -------------------------------------------- */

function imageSize(path) {
  const b = readFileSync(path);
  if (b.toString('ascii', 12, 16) === 'IHDR') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
    if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc2) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

const sizeCache = new Map();
/** A picture under public/: { src, w, h, hi? } or null when the file is missing. */
export function picture(src, caption = '') {
  const abs = join(PUB, src);
  if (!sizeCache.has(src)) sizeCache.set(src, existsSync(abs) ? imageSize(abs) : null);
  const size = sizeCache.get(src);
  if (!size) return null;
  const hiSrc = src.replace(/\.(png|webp)$/, '@3x.$1');
  const hi = hiSrc !== src && existsSync(join(PUB, hiSrc)) ? hiSrc : null;
  if (hi && !sizeCache.has(hiSrc)) sizeCache.set(hiSrc, imageSize(join(PUB, hiSrc)));
  // Its page art (tools/page-art): a render at k times the 1x for the pages only.
  const page = pageArt(PUB).get(src) || null;
  // Its page thumbnails (tools/page-art/thumbs.py): smaller files for small tiles (the badges).
  const thumbs = pageThumbs(PUB).get(src) || null;
  return { src, w: size.w, h: size.h, hi, ...(hi ? { hiW: sizeCache.get(hiSrc)?.w } : {}), ...(page ? { page } : {}), ...(thumbs ? { thumbs } : {}), caption };
}
export const itemIcon = (id) => picture(`assets/sprites/icons/${id}.webp`);
/**
 * #882: a region Glitch drew no world-map thumbnail for has one cropped from its own street's
 * loading strip (place-crops.mjs); the region's page says so (placeCropNote), and the pages that
 * borrow the picture (its streets, its music) show it plainly.
 */
function placeCrop(hubId) {
  const row = PLACE_CROPS.regions[String(hubId)];
  return row ? picture(regionThumb(row.slug) || cropFile(row)) : null;
}
function placeCropNote(hubId) {
  const row = PLACE_CROPS.regions[String(hubId)];
  return row ? `Glitch had no picture of this region; this one is cropped from ${row.streetName}, drawn from its own art.` : '';
}

/**
 * A skill's picture (#1174): Tiny Speck's skill card art, the one the game (js/familiar.js skillArtFor)
 * and the player pages (site PlayerPages::skillRows) show, not its primary Giant's icon. The art is
 * 230x310 with the picture near its middle, so `crop` is the square of the card the pages draw
 * (parts.mjs img, catalog.css .ency-crop): the player pages' .profile-skill-art window, and for
 * art_brain, whose brain is 145 wide, the game's own wider brain window (style.css, #1118).
 */
export const SKILL_ART_CARD = { w: 230, h: 310 };
// `name`: the stylesheet class (catalog.css .ency-crop-<name>) that carries the crop's custom properties (parts.mjs cropVars).
export const SKILL_ART_CROP = { x: 45, y: 66.5, s: 143.75, name: 'card' };
export const BRAIN_ART_CROP = { x: 40, y: 60, s: 150, name: 'brain' };
export function skillArt(classTsid) {
  const src = skillArtFor(classTsid, CARD_ART_LAYERS);
  if (!existsSync(join(PUB, src))) return null;
  // The brain is every art-less skill's stand-in, not art of its own (isBlankStub still leaves out a blank one).
  const brain = src.endsWith('/art_brain.svg');
  return { src, ...SKILL_ART_CARD, hi: null, crop: brain ? BRAIN_ART_CROP : SKILL_ART_CROP, ...(brain ? { standIn: true } : {}) };
}

/**
 * Creatures and people with no pack icon of their own: a still of Tiny Speck's from their own art
 * (report 133; creature-stills.mjs makes most of them). No one is shown as their Cubimal now.
 */
const STILLS = {
  npc_butterfly: 'assets/sprites/butterfly_rest_single.webp',
  npc_salmon: 'assets/sprites/icons/salmon.webp',
  npc_cubimal_factorydefect_chick: 'assets/sprites/cubimals/npc_cubimal_factorydefect_chick_1.webp',
  npc_newxp_dustbunny: `${STILLS_DIR}/npc_dustbunny.webp`,
  // Greeterbot Sentry G-42 is one Widget art (npc_widget.swf; the quest copies have no SWF).
  npc_quest_widget: `${STILLS_DIR}/npc_widget.webp`,
  npc_quest_giver_widget: `${STILLS_DIR}/npc_widget.webp`,
  ...Object.fromEntries(Object.keys(CREATURE_STILLS).map((id) => [id, `${STILLS_DIR}/${id}.webp`])),
};
export function portrait(id) {
  const own = itemIcon(id);
  if (own) return own;
  if (STILLS[id]) { const p = picture(STILLS[id]); if (p) return p; }
  const shrine = /^npc_shrine_(?:(?:firebog|ix|uralia)_)?([a-z]+)$/.exec(id);
  if (shrine && GIANTS[shrine[1]]) return picture(giantIcon(shrine[1]), 'The Giant’s icon');
  return null;
}

/* -- Inventory ------------------------------------------- */

export function readInventoryAll(path = INVENTORY_DB) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const out = {};
    for (const r of db.prepare('SELECT kind, id, name, source_ref, status, register, evidence FROM entities').all()) {
      (out[r.kind] ||= new Map()).set(r.id, { name: r.name, ref: r.source_ref || '', status: r.status, register: r.register || '', evidence: r.evidence || '' });
    }
    return out;
  } finally {
    db.close();
  }
}

/* -- GSJS creature files ---------------------------------- */

/** Verbs a player could use (no admin, debug or cubimal-likeness verbs). */
const HIDDEN_VERBS = new Set(['debug', 'rook_attack', 'unrook', 'test', 'give_cubimal']);
function readCreature(id) {
  const it = readGsjsItem(id);
  const text = readFileSync(join(GSJS, 'items', `${id}.js`), 'utf8');
  const makes = [...new Set([...text.matchAll(/createItem[A-Za-z]*\(\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]))];
  const skills = [...new Set([...text.matchAll(/skills_has\(\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]))];
  const verbs = it.verbs.filter((v) => !HIDDEN_VERBS.has(v.id) && !/^ADMIN/.test(v.tooltip) && /[ A-Z]|^[a-z]+$/.test(v.name))
    .filter((v, i, a) => a.findIndex((o) => o.name === v.name) === i);
  return { ...it, verbs, makes, skills };
}

/* -- Sections ---------------------------------------------- */

/** Animals and creatures (npc classes), in our grouping. Everything else that is an npc is a person or a Cubimal. */
const ANIMAL_GROUPS = [
  ['Animals', ['npc_piggy', 'npc_chicken', 'npc_butterfly', 'npc_batterfly', 'npc_kitty_chicken', 'npc_kitty', 'npc_fox', 'npc_salmon', 'npc_sloth', 'npc_firefly', 'npc_crab', 'npc_flamingo']],
  ['Creatures', ['npc_squid', 'npc_swoonerfly', 'npc_dustbunny', 'npc_cactus', 'npc_juju_bandit', 'npc_juju_black', 'npc_deimaginator', 'npc_catch_me_ghost', 'npc_blimp']],
];
const ANIMAL_GROUP = new Map(ANIMAL_GROUPS.flatMap(([g, ids]) => ids.map((id) => [id, g])));

/** Item classes that are people you meet (they also keep their item page). */
const ITEM_PEOPLE = ['street_spirit', 'hell_bartender', 'magic_rock', 'bag_butler'];
const STREET_SPIRITS = ['street_spirit', 'street_spirit_firebog', 'street_spirit_groddle', 'street_spirit_ix', 'street_spirit_zutto'];

/** Stores that belong to a person (the rest are kept by Street Spirits). */
const STORE_KEEPER = {
  emporium: 'npc_jabba1', liquor: 'npc_jabba2', meals: 'npc_cooking_vendor', tools: 'npc_tool_vendor',
  gardening_tools: 'npc_gardening_vendor', sno_cone: 'npc_sno_cone_vending_machine',
};

function peopleGroup(id) {
  if (id.startsWith('vendor-') || STREET_SPIRITS.includes(id) || Object.values(STORE_KEEPER).includes(id) || /vendor|fox_ranger|bureaucrat|smuggler|bartender/.test(id)) return 'Vendors and stores';
  if (id.startsWith('npc_shrine_')) return 'Giants’ shrines';
  return 'Everyone else';
}

const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * A quest's own offer rules (report #166). The source offers a skill's quest when the skill is
 * learned (inc_data_skills.js skills_get_quest_map, each skill's quest_id), and its map names
 * rook_hall_start (It's Educational) for Piety and Martial Imagination, although both skills need
 * that same quest done before they can be learned (their req_quests). Learning them can never be
 * how a player gets it (quests_level_map offers it at level 12, inc_quests.js 1027), so a "learn
 * this skill" rule whose skill needs the quest is left off the page. The game's data keeps the row.
 */
export function ownOfferTriggers(id, triggers = [], skills = {}) {
  return triggers.filter((t) => !(t.type === 'skill' && (skills[t.skill]?.reqQuests || []).includes(id)));
}

/** What a too-short group counts, in its page's words. */
const CANT_EARN_NOUN = { epics_completed: 'epics' };

/**
 * calls1203 (Austin 2026-12-02, card epic): a badge that asks for more parts than the game has can't be
 * earned yet (Epic Poet 3, Epic Urian 7, Covered in Epic Win 13 epics; only 2 epics survive in the Feats
 * data). Its page says so in our words; null for any other badge. The game's Badges window says the same
 * (js/achievements.js achievementOutOfReach).
 */
export function cantEarnYet(a) {
  for (const c of a?.conditions || []) {
    const have = c.type === 'group_count' ? BADGE_PART_GROUPS[c.group]?.length : undefined;
    if (have !== undefined && Number(c.num) > have) return `Can’t be earned yet: it needs ${Number(c.num)} ${CANT_EARN_NOUN[c.group] || 'parts'}, and only ${have} are in the game.`;
  }
  return null;
}

export async function loadEncyclopedia({ inventory = readInventoryAll() } = {}) {
  const live = (kind) => [...(inventory[kind] || new Map())].filter(([, r]) => r.status !== 'excluded');
  const entries = new Map(); // `${section}:${id}` -> entry
  const add = (section, id, e) => { if (!BUILT_SECTIONS.includes(section)) return null; const key = `${section}:${id}`; entries.set(key, { key, section, id, refs: [], ...e }); return entries.get(key); };

  /* Items: every catalog item, for names, icons and links. Austin 2026-12-07: every item but what is
     not an item has a page, the inventory's excluded rows included, each with the status of its reason
     for not being in Groddle (tools/catalog/why-not.mjs: retired, a staff tool, a staff gift). */
  const items = new Map();
  const gsjsPage = new Map(); // id -> { infopage, proxy }: Glitch's has_infopage and proxy_item
  const whyNot = loadWhyNot();
  for (const [id, r0] of inventory.item || new Map()) {
    if (!hasPage(id, r0.status, whyNot)) continue;
    const r = { ...r0, status: shownStatus(id, r0.status, whyNot) };
    if (!existsSync(join(GSJS, 'items', `${id}.js`))) continue;
    const text = readFileSync(join(GSJS, 'items', `${id}.js`), 'utf8');
    const name = /^var name_single\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(text)?.[1] || id;
    const plural = /^var name_plural\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(text)?.[1] || '';
    items.set(id, { id, name: JSON.parse(`"${name}"`), plural: plural ? JSON.parse(`"${plural}"`) : '', status: r.status, icon: itemIcon(id) });
    gsjsPage.set(id, gsjsPageFacts(text));
  }
  /* One thing, one page (#505): fold an item's variants into the item Glitch gave the page (foldsOf). */
  const folds = foldsOf(items, gsjsPage);
  for (const id of folds.keys()) items.delete(id);
  // What still shares a name is really different: each gets a plain qualifier (itemQualifier).
  for (const [id, name] of disambiguate([...items.values()], (m, group) => itemQualifier(m, group, gsjsPage))) items.get(id).name = name;

  // Our own quests too (REMAKE_QUESTS), as the game adds them (js/content-catalogs.js).
  const quests = withRemakeQuests(content('quests.json'));
  const { withBetterLearning } = await import(js('better-learning.js'));
  const { withNudgery } = await import(js('nudgery.js'));
  const skills = withBetterLearning(withNudgery(content('skills.json')));
  const achievements = content('achievements.json');
  const ecology = content('street-ecology.json').streets;
  const streetIndex = JSON.parse(readFileSync(join(PUB, 'assets', 'streets', 'index.json'), 'utf8')).streets;
  const recipes = content('recipes.json');
  const vendor = await import(js('vendor.js'));
  const foxes = await import(js('foxes.js'));
  const bureaucracy = await import(js('bureaucracy.js'));

  /* Quests (inventory kind quest; street projects are a kind of their own). */
  // Quests Tiny Speck never shipped (unshipped-quests.mjs) are listed even where the inventory leaves
  // them out, with that list's status: never finished, retired, staff only, or built in a season.
  const questRows = new Map(live('quest'));
  for (const id of Object.keys(UNSHIPPED_QUESTS)) if (!questRows.has(id)) questRows.set(id, { status: 'excluded', register: null });
  for (const id of Object.keys(REMAKE_QUESTS)) if (!questRows.has(id)) questRows.set(id, { status: REMAKE_QUESTS[id].status, register: null });
  for (const [id, r] of questRows) {
    if (!quests[id]) continue;
    const q = { ...quests[id], offerTriggers: ownOfferTriggers(id, quests[id].offerTriggers, skills) };
    add('quests', id, { name: String(q.title).trim(), status: questStatusOf(id, r.status), register: r.register, quest: q, icon: picture('assets/ui/quest-book.webp'), group: questGroup(id, q), unshipped: UNSHIPPED_QUESTS[id] || null });
  }

  /* Skills. */
  const gsjsSkills = new Map(readSkills(GSJS).map((s) => [s.id, s]));
  for (const [id, r] of live('skill')) {
    const s = skills[id] || (gsjsSkills.has(id) ? { ...gsjsSkills.get(id), classTsid: id, description: '', learned: '', pointCost: 0, postSkills: [], giants: {} } : null);
    if (!s) continue;
    // #1174: its skill card art (skillArt), as the game and the player pages show it; its Giants stay on its page.
    add('skills', id, { name: skillName(s, skills), status: r.status, register: r.register, skill: s, icon: skillArt(id), group: SKILL_CATEGORIES[s.categoryId] || 'Other' });
  }

  /* Achievements (Tiny Speck's from the coverage register + New-in-Groddle permanent badges). */
  const achRows = new Map(live('achievement'));
  for (const id of REMAKE_ACHIEVEMENTS) {
    if (!achRows.has(id) && achievements[id]) achRows.set(id, { status: 'new_remake', register: null });
  }
  for (const [id, r] of achRows) {
    const a = achievements[id];
    if (!a) continue;
    add('achievements', id, { name: a.name, status: r.status, register: r.register, ach: a, icon: picture(`assets/badges/${id}.webp`), group: a.category ? a.category[0].toUpperCase() + a.category.slice(1) : 'Other', cantEarn: cantEarnYet(a) });
  }

  /* Animals, Cubimals and people (inventory kind npc), plus the item-class people and the stores. */
  const npcs = live('npc');
  const npcStatus = new Map(npcs);
  // One person, one page (#505): a creature's or person's copies share the page Glitch gave one of them (foldsOf),
  // as Greeterbot Sentry G-42's quest copies do (npc_widget, npc_quest_widget -> npc_quest_giver_widget).
  const npcNames = new Map();
  const npcPage = new Map();
  for (const [id] of npcs) {
    if (!existsSync(join(GSJS, 'items', `${id}.js`)) || /^npc_shrine_(firebog|ix|uralia)_|^npc_letterblock_/.test(id)) continue;
    const text = readFileSync(join(GSJS, 'items', `${id}.js`), 'utf8');
    npcNames.set(id, { id, name: readCreature(id).name });
    npcPage.set(id, gsjsPageFacts(text));
  }
  const personFolds = foldsOf(npcNames, npcPage);
  for (const [id, r] of npcs) {
    if (!existsSync(join(GSJS, 'items', `${id}.js`))) continue;
    if (/^npc_shrine_(firebog|ix|uralia)_/.test(id)) continue; // variants: folded into the shrine
    if (/^npc_letterblock_/.test(id)) continue; // letters of the one Letter Block
    if (personFolds.has(id)) continue; // a copy: it shares its person's page (personFolds)
    const c = readCreature(id);
    const base = { name: c.name, status: r.status, register: r.register, creature: c, icon: portrait(id) };
    if (id.startsWith('npc_cubimal_')) add('animals', id, { ...base, group: 'Cubimals' });
    else if (ANIMAL_GROUP.has(id)) add('animals', id, { ...base, group: ANIMAL_GROUP.get(id) });
    else add('people', id, { ...base, group: peopleGroup(id) });
  }
  const itemInv = inventory.item || new Map();
  for (const id of ITEM_PEOPLE) {
    const r = itemInv.get(id);
    if (!r || r.status === 'excluded') continue;
    const c = readCreature(id);
    add('people', id, { name: id === 'bag_butler' ? 'Butler' : c.name, status: r.status, register: r.register, creature: c, icon: portrait(id), group: peopleGroup(id), itemPage: items.has(id) ? id : null });
  }
  const shrineVariants = npcs.filter(([id]) => /^npc_shrine_(firebog|ix|uralia)_/.test(id)).map(([id]) => id);
  for (const v of shrineVariants) {
    const g = /_([a-z]+)$/.exec(v)[1].replace(/^tii$/, 'ti');
    const main = entries.get(`people:npc_shrine_${g}`);
    if (main) (main.variants ||= []).push(v);
  }
  // The regional Street Spirits share the Street Spirit's page (foldsOf: each is a street_spirit subclass).
  const spirit = entries.get('people:street_spirit');
  if (spirit) spirit.variants = STREET_SPIRITS.slice(1).filter((v) => items.has(v) || folds.get(v) === 'street_spirit');

  // Stores: a person's own, or a Street Spirit store of its own entry.
  const storeOf = (key, label, offers) => ({ key, label, offers: offers.filter((o) => o.classTsid) });
  for (const p of Object.values(vendor.VENDOR_PROFILES)) {
    const store = storeOf(p.key, p.label, p.offers.map((o) => ({ classTsid: o.classTsid, price: o.buyPrice })));
    const keeper = entries.get(`people:${STORE_KEEPER[p.key]}`);
    if (keeper) { keeper.store = store; continue; }
    add('people', `vendor-${p.key}`, {
      name: p.label, status: 'source', register: '', store, desc: p.desc, icon: itemIcon('street_spirit'), iconCaption: 'A Street Spirit keeps this store',
      group: 'Vendors and stores', storeName: p.label.replace(/ Vendor$/, ''),
    });
  }
  const fox = entries.get('people:npc_fox_ranger');
  if (fox) fox.store = storeOf('fox_ranger', foxes.FOX_RANGER_STORE.name, foxes.FOX_RANGER_STORE.items.map((o) => ({ classTsid: o.classTsid, price: o.cost })));
  // #1060: the Extremely Rare Items Vendor's store 25 (quest-rooms/penalty.js), and the rare stock he keeps at night (js/rare-vendor.js).
  const rare = entries.get('people:npc_rare_item_vendor');
  if (rare) {
    const { RARE_STORE } = await import(js('quest-rooms/penalty.js'));
    const { RARE_VENDOR_LABEL, RARE_VENDOR_OFFERS } = await import(js('rare-vendor.js'));
    rare.store = storeOf('rare_item_vendor', RARE_VENDOR_LABEL, [...RARE_STORE.offers, ...RARE_VENDOR_OFFERS].map((o) => ({ classTsid: o.classTsid, price: o.cost })));
  }
  const clerk = entries.get('people:npc_bureaucrat');
  if (clerk) clerk.store = storeOf('bureaucracy', 'Bureaucratic Hall clerk', Object.entries(bureaucracy.BUREAUCRACY_ITEMS).map(([id, o]) => ({ classTsid: id, price: o.cost })));

  /* Places: the hubs on the 2012 map, with their streets. */
  // #1153: a street nothing leads to, a Start street or a hall's street is on no region's list
  // (map-graph.js unlistedStreetWhy; the lost ones are named on the Lost streets page, lost-streets.mjs),
  // and a region left with none has no page: its old address forwards there (lostPlaces).
  const { unlistedStreetWhy } = await import(js('map-graph.js'));
  const lostPlaces = [];
  const locInv = inventory.location || new Map();
  const hubDir = join(PUB, 'assets', 'maps', 'hubs');
  const usedSlugs = new Set();
  for (const file of readdirSync(hubDir).filter((f) => /^hub-\d+\.json$/.test(f))) {
    const hub = JSON.parse(readFileSync(join(hubDir, file), 'utf8'));
    let s = slug(hub.hubName) || `hub-${hub.hubId}`;
    if (usedSlugs.has(s)) s = `${s}-${hub.hubId}`;
    usedSlugs.add(s);
    const unlisted = (hub.streets || []).filter((st) => unlistedStreetWhy(st.tsid, hub.hubId));
    const streets = (hub.streets || []).filter((st) => !unlisted.includes(st)).map((st) => {
      const g = `G${st.tsid.slice(1)}`;
      const inv = locInv.get(st.tsid);
      const eco = ecology[g]?.counts || {};
      return {
        tsid: st.tsid, name: String(st.name).trim(), status: inv ? inv.status : (streetIndex[g] ? 'source' : 'missing'),
        inRemake: Boolean(streetIndex[g]), store: st.store || '', shrine: st.shrine || '', subway: Boolean(st.has_subway), counts: eco,
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    const kept = streets.filter((x) => x.status !== 'excluded');
    if (!kept.length) {
      if (unlisted.some((st) => locInv.get(st.tsid)?.status !== 'excluded')) lostPlaces.push({ id: s, name: hub.hubName, hubId: String(hub.hubId) });
      continue;
    }
    const inCount = kept.filter((x) => x.inRemake).length;
    add('places', s, {
      name: hub.hubName, hubId: hub.hubId, status: inCount === kept.length ? 'source' : inCount ? 'partial' : 'missing', register: '',
      streets: kept, color: hub.color || '', icon: hub.thumbLocal ? picture(regionThumb(hub.thumbLocal) || hub.thumbLocal.replace(/^\//, '')) : placeCrop(hub.hubId), group: hubGroup(hub.hubName),
      ...(!hub.thumbLocal ? { iconCaption: placeCropNote(hub.hubId) } : regionThumb(hub.thumbLocal) ? { iconCaption: 'Repainted for the remake from Tiny Speck’s small picture of the region.' } : {}),
    });
  }

  /* Cross references. */
  const has = (key) => entries.has(key);
  const animalOrPerson = (id) => {
    const p = personFolds.get(id) || id;
    return has(`animals:${p}`) ? `animals:${p}` : has(`people:${p}`) ? `people:${p}` : STREET_SPIRITS.includes(id) && has('people:street_spirit') ? 'people:street_spirit' : null;
  };
  /** Any class id named in the data, as the key of its entry (an item, or a creature or person). */
  const keyOf = (id) => {
    if (!id) return null;
    const ap = animalOrPerson(id);
    if (ap) return ap;
    if (/^npc_shrine_(firebog|ix|uralia)_([a-z]+)$/.test(id)) return `people:npc_shrine_${/_([a-z]+)$/.exec(id)[1].replace(/^tii$/, 'ti')}`;
    if (items.has(id)) return `item:${id}`;
    if (folds.has(id)) return `item:${folds.get(id)}`;
    return null;
  };
  /** A class id's names, for counterNamesThing (#937): an item's name and plural, else its page's name. */
  const thingNames = (id) => (items.has(id) ? [items.get(id).name, items.get(id).plural] : [entries.get(keyOf(id) || '')?.name]);
  const ref = (from, to, rel, extra = {}) => { if (to && (to.startsWith('item:') || has(to))) from.refs.push({ to, rel, ...extra }); };
  const textLinks = (text) => [...String(text || '').matchAll(/(?:event:|glitch=")item\|([a-z0-9_]+)/g)].map((m) => m[1]);

  for (const e of entries.values()) {
    if (e.section === 'quests') {
      const q = e.quest;
      for (const r of q.requirements) {
        if (r.type === 'item') ref(e, keyOf(r.classId), 'needs', { n: r.num });
        else if (r.type === 'make') { ref(e, keyOf(r.outputClass), 'needs', { n: r.num, make: true }); ref(e, keyOf(r.tool), 'tool'); }
        // #937: a counter's class_id is only its quest log picture; it is involved when the step's words name it.
        else if (r.type === 'counter' && r.classId && !counterNamesThing(r.desc, thingNames(r.classId))) continue;
        else if (r.classId) ref(e, keyOf(r.classId), r.type === 'work' ? 'tool' : 'involves');
      }
      for (const it of Object.values(q.rewards.items || {})) ref(e, keyOf(it.class_tsid), 'rewards', { n: it.count || 1 });
      for (const it of q.giveItems || []) ref(e, keyOf(it.classTsid), 'gives', { n: it.count || 1 });
      for (const id of new Set([...textLinks(q.desc), ...textLinks(q.offer)])) ref(e, keyOf(id), 'mentions');
      for (const t of q.offerTriggers) {
        if (t.type === 'skill') ref(e, `skills:${t.skill}`, 'offered-by');
        if (t.type === 'npc') ref(e, keyOf(t.npc), 'giver');
        if (t.type === 'quest') ref(e, `quests:${t.quest}`, 'after');
        if (t.type === 'achievement') ref(e, `achievements:${t.achievement}`, 'after');
        for (const qq of t.quests || []) ref(e, `quests:${qq}`, 'after');
      }
      for (const qq of q.prereqQuests) ref(e, `quests:${qq}`, 'after');
      for (const p of q.prerequisites) {
        if (p.condition === 'has_skill') ref(e, `skills:${p.value}`, 'needs-skill');
        if (p.condition === 'has_achievement') ref(e, `achievements:${p.value}`, 'after');
        if (p.condition === 'completed_quest' && !p.not) ref(e, `quests:${p.value}`, 'after');
      }
      for (const n of q.endNpcs) ref(e, keyOf(n), 'return-to');
    } else if (e.section === 'animals' || e.section === 'people') {
      const c = e.creature;
      if (c) {
        // Not every item a creature file names is one it gives (where-to-find.mjs GSJS_HOW: null).
        for (const id of c.makes) if (id !== e.id && GSJS_GIVER_HOW[`${e.id}>${id}`] !== null) ref(e, keyOf(id), 'gives');
        for (const id of c.skills) ref(e, `skills:${id}`, 'skill');
        for (const id of textLinks(c.desc)) if (id !== e.id) ref(e, keyOf(id), 'mentions');
      }
      for (const o of e.store?.offers || []) ref(e, keyOf(o.classTsid), 'sells', { price: o.price });
    } else if (e.section === 'skills') {
      const s = e.skill;
      for (const id of s.reqSkills || []) ref(e, `skills:${id}`, 'needs-skill');
      for (const id of s.reqQuests || []) ref(e, `quests:${id}`, 'after');
      for (const id of s.reqAchievements || []) ref(e, `achievements:${id}`, 'after');
      // A skill that needs its own quest done first does not open it (ownOfferTriggers).
      if (s.questId && !(s.reqQuests || []).includes(s.questId)) ref(e, `quests:${s.questId}`, 'opens');
      for (const [, r] of Object.entries(recipes)) {
        if (r.skill !== e.id) continue;
        for (const o of r.outputs || []) ref(e, keyOf(o.classTsid), 'recipe', { recipe: r.name });
      }
    } else if (e.section === 'achievements') {
      for (const c of e.ach.conditions || []) {
        for (const id of [c.name, c.group]) {
          const k = keyOf(id) || keyOf(`npc_${id}`);
          if (k) { ref(e, k, 'counts', { n: c.num }); break; }
        }
      }
      for (const r of Object.values(e.ach.rewards?.items || {})) ref(e, keyOf(r.class_tsid), 'rewards', { n: r.count || 1 });
    } else if (e.section === 'places') {
      // id -> { n: how many in all, streets: on how many streets }
      const tally = new Map();
      const count = (id, n) => { const t = tally.get(id) || { n: 0, streets: 0 }; t.n += n; t.streets += 1; tally.set(id, t); };
      for (const st of e.streets) {
        for (const [id, n] of Object.entries(st.counts)) count(id, n);
        if (st.store) count(`vendor-store:${st.store}`, 1);
        if (st.shrine) count(`npc_shrine_${st.shrine}`, 1);
      }
      for (const [id, t] of tally) {
        const store = /^vendor-store:(.+)$/.exec(id)?.[1];
        if (store) {
          const v = [...entries.values()].find((x) => x.storeName === store) || [...entries.values()].find((x) => x.store?.label === `${store} Vendor`);
          if (v) ref(e, v.key, 'lives', t);
          continue;
        }
        ref(e, keyOf(id), 'lives', t);
      }
    }
  }

  // The way back: key -> [{ from, rel, ...extra }].
  const backOf = () => {
    const out = new Map();
    for (const e of entries.values()) {
      for (const r of e.refs) {
        if (!out.has(r.to)) out.set(r.to, []);
        out.get(r.to).push({ ...r, from: e.key });
      }
    }
    return out;
  };

  /* Blank stubs (isBlankStub): left out of every section, and every link to one becomes its name in plain text. */
  const stubs = await findStubs({ entries, back: backOf(), recipes, vendor, foxes, bureaucracy, ecology });
  for (const s of stubs.values()) {
    if (s.section === 'items') items.delete(s.id);
    else entries.delete(s.key);
  }
  for (const e of entries.values()) e.refs = e.refs.filter((r) => !stubs.has(r.to));
  // Skill trees: postSkills come back as needs-skill, so "unlocks" reads from back.

  // Store key (js/vendor.js profile, fox_ranger, bureaucracy) -> the entry that keeps it.
  const stores = new Map([...entries.values()].filter((e) => e.store).map((e) => [e.store.key, e.key]));
  if (entries.has('people:npc_rare_item_vendor')) stores.set('rare_item_vendor', 'people:npc_rare_item_vendor');
  /** A left-out stub's key for a class id named in the data (a creature, person or item), or null. */
  const stubKey = (id) => ['animals', 'people', 'item'].map((sec) => `${sec}:${id}`).find((k) => stubs.has(k)) || null;
  /** The name of any key, a left-out stub's included (for the plain text that replaces its links). */
  const nameOf = (key) => (key.startsWith('item:') ? items.get(key.slice(5))?.name : entries.get(key)?.name) || stubs.get(key)?.name || null;
  /* Music and sounds (tools/encyclopedia/sounds.mjs): added once the stubs are known, so a sound keeps none of them. */
  const sounds = addSounds({ entries, items, keyOf, stubKey, nameOf }, { picture });
  for (const s of sounds.stubs) stubs.set(s.key, s);
  addMoreSections({ add, entries, items, keyOf, nameOf, picture, itemIcon, recipes, skills, ecology });
  const out = { entries, items, recipes, keyOf, skills, stores, stubs, stubKey, nameOf, sounds, folds, personFolds, lostPlaces };
  /* Streets, Stores and the item pages' Where to find it (streets.mjs, stores.mjs, where-to-find.mjs). */
  await addStreets(out, { inventory, picture, slug });
  await addStores(out, { itemIcon, portrait });
  out.movedKeys = foldStoreEntries(out);
  await addWhereToFind(out);
  // What still shares a name in a section is really different: each gets a plain qualifier (#505, entryQualifier).
  for (const sec of new Set([...entries.values()].map((e) => e.section))) {
    for (const [key, name] of disambiguate([...entries.values()].filter((e) => e.section === sec), (m, group) => entryQualifier(m, group, entries), (e) => e.key)) entries.get(key).name = name;
  }
  out.back = backOf();
  return out;
}

/* -- One thing, one page (#505) ------------------------------ */

/**
 * What a GSJS class file says about its encyclopedia page: has_infopage, proxy_item, its
 * parent_classes, the class a home-cultivation proto places (instanceProps item_class) and
 * whether it has a description of its own.
 */
export function gsjsPageFacts(text) {
  const parents = /^var parent_classes\s*=\s*\[([^\]]*)\]/m.exec(text)?.[1].match(/[a-z0-9_]+/g) || [];
  const becomes = /"item_class"\s*:\s*"([^"]*)"/.exec(text)?.[1].split(/\s*,\s*/).filter(Boolean) || [];
  return {
    infopage: !/^var has_infopage\s*=\s*false/m.test(text),
    proxy: /^var proxy_item\s*=\s*"([a-z0-9_]+)"/m.exec(text)?.[1] || null,
    parents,
    becomes: parents.includes('proto') ? becomes : [],
    desc: Boolean(/^var description\s*=\s*"((?:[^"\\]|\\.)+)"/m.exec(text)),
  };
}

/** Kept on a page of their own: the remake's new player tour door is not a house Door. */
export const OWN_PAGE = new Set(['newxp_door']);

/**
 * PURE: the classes folded into another class's page: id -> the id whose page it shares.
 * Glitch's encyclopedia gave one page to one thing. A variant named its page with proxy_item
 * (rock_metal_2 and rock_metal_3 -> rock_metal_1, items/rock_metal_2.js 12), and the classes it
 * kept off the encyclopedia (has_infopage = false: the variants, the home-cultivation protos,
 * the street's barnacle) shared their name with the one class that had the page. Fold both, so
 * a name never has two pages that tell different halves (one with the streets, one without).
 * Where Glitch gave none of a name's classes a page (report #505: Street Spirit x5, Jellisac
 * Mound, Firefly Hive, Barnacle Pod, Tower, Conch, Teleporter), a class folds into the one the
 * game code says it is (sameThingOf).
 * `items` is id -> { name }, `page` is id -> gsjsPageFacts.
 */
export function foldsOf(items, page) {
  const withPage = new Map(); // name -> the ids of that name Glitch gave a page
  const byName = new Map(); // name -> every id of that name
  for (const [id, it] of items) {
    (byName.get(it.name) || byName.set(it.name, []).get(it.name)).push(id);
    if (page.get(id)?.infopage && !page.get(id)?.proxy) (withPage.get(it.name) || withPage.set(it.name, []).get(it.name)).push(id);
  }
  const folds = new Map();
  for (const [id, it] of items) {
    if (OWN_PAGE.has(id)) continue;
    const g = page.get(id) || {};
    const proxy = g.proxy && g.proxy !== id && items.has(g.proxy) ? g.proxy : null;
    const same = withPage.get(it.name) || [];
    const to = proxy || (!g.infopage && same.length === 1 && same[0] !== id ? same[0] : null) || (!g.infopage && !same.length ? sameThingOf(id, byName.get(it.name), page) : null);
    if (to) folds.set(id, to);
  }
  // A proxy of a proxy ends at the page.
  for (const [id, to] of folds) { let t = to; const seen = new Set([id]); while (folds.has(t) && !seen.has(t)) { seen.add(t); t = folds.get(t); } folds.set(id, t); }
  return folds;
}

/**
 * PURE: where Glitch gave no class of a name a page, the other class of that name this one is,
 * by its game code: the class it inherits from (street_spirit_firebog is a street_spirit,
 * teleporter_ground a teleporter_visible), the class its proto places (proto_jellisac_mound's
 * item_class jellisac_mound), or, for a class with no description, the one class of its name
 * that has one (the Conch on the pedestal, conch_decoy, is the Conch you take). Else null.
 */
export function sameThingOf(id, ids = [], page) {
  const g = page.get(id) || {};
  const others = ids.filter((o) => o !== id && !OWN_PAGE.has(o));
  const named = others.filter((o) => (g.parents || []).includes(o) || (g.becomes || []).includes(o));
  if (named.length === 1) return named[0];
  if (named.length) return null;
  const told = others.filter((o) => page.get(o)?.desc && !(page.get(o).parents || []).includes(id));
  return !g.desc && told.length === 1 ? told[0] : null;
}

/**
 * One store, one page (#505): a store a Street Spirit keeps had a People entry of its own
 * (people:vendor-<key>, "Alchemical Goods Vendor") beside its Stores page of the same name, stock
 * and streets. The Stores page is its one page: what linked the People entry links it, the Street
 * Spirit keeps it, and the old address forwards (build.mjs movedPageKeys). Returns old key -> new key.
 */
export function foldStoreEntries(d) {
  const moved = new Map();
  for (const e of d.entries.values()) if (e.section === 'people' && e.id.startsWith('vendor-') && d.entries.has(`stores:${e.store?.key}`)) moved.set(e.key, `stores:${e.store.key}`);
  for (const [from, to] of moved) {
    const store = d.entries.get(to);
    store.refs.push(...d.entries.get(from).refs);
    for (const x of d.entries.values()) for (const r of x.refs) if (r.to === from) r.to = to;
    for (const [k, v] of d.stores) if (v === from) d.stores.set(k, to);
    if (store.shop?.person === from) store.shop.person = d.entries.has('people:street_spirit') ? 'people:street_spirit' : null;
    d.entries.delete(from);
  }
  return moved;
}

/* -- Same name, different things (#505) ---------------------------- */

/**
 * PURE: the new names of the members of `list` that share a name with another member: the
 * name plus the qualifier `qualifierOf(member, group)` gives (a member it gives null keeps its
 * name). Returns key -> new name, only for the names that change.
 */
export function disambiguate(list, qualifierOf, keyOf = (m) => m.id) {
  const byName = new Map();
  for (const m of list) (byName.get(m.name) || byName.set(m.name, []).get(m.name)).push(m);
  const out = new Map();
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    for (const m of group) {
      const q = qualifierOf(m, group);
      if (q) out.set(keyOf(m), q.startsWith(',') ? `${name}${q}` : `${name} (${q})`);
    }
  }
  return out;
}

/** Plain words for the class id words that tell same-named classes apart. */
export const ID_WORDS = { newxp: 'new player tour', rem: 'reminisce', reminisce: 'reminisce', repeat: 'repeat' };

/** PURE: the words of `id` none of the `others` has, as plain words (ID_WORDS), or ''. */
export function idWords(id, others) {
  const theirs = new Set(others.flatMap((o) => o.split('_')));
  return id.split('_').filter((w) => !theirs.has(w)).map((w) => ID_WORDS[w] || w).join(' ');
}

/** The statuses of items left out until 2026-12-07 (tools/catalog/why-not.mjs): retired, staff tools and staff gifts. */
const OUT_OF_USE = new Set(['retired_original', 'staff_only', 'staff_gift']);

/** PURE: the number a class id ends with (artifact_wooden_apple_piece2, swf_2), or null. */
const endNumber = (id) => { const m = /(\d+)$/.exec(id); return m ? Number(m[1]) : null; };

/**
 * PURE: an item's qualifier in a group of same-named items. Numbered classes (an artifact's
 * pieces, the three SWFs) are "2 of 4", as Glitch's own words count them ("one fourth of a
 * most wonderful apple"); otherwise the class Glitch gave the page keeps the name and the
 * others take the words their class id adds (newxp_door: the new player tour's Door).
 */
export function itemQualifier(m, group, page) {
  // Austin 2026-12-07: an item Tiny Speck retired, kept for staff or handed out as a gift has a page of its
  // own now (tools/catalog/why-not.mjs). Where one shares a name with the item the remake has, the remake's
  // keeps its name and the other says what it is ("Wall Decoration (retired)").
  const here = group.filter((x) => inRemake(x.status));
  if (here.length === 1 && group.some((x) => OUT_OF_USE.has(x.status))) {
    if (here[0].id === m.id) return null;
    if (OUT_OF_USE.has(m.status) && group.filter((x) => x.status === m.status).length === 1) return statusLabel(m.status).toLowerCase();
  }
  const nums = group.map((x) => endNumber(x.id));
  if (nums.every((n) => n !== null) && new Set(nums).size === nums.length) return `${endNumber(m.id)} of ${Math.max(group.length, ...nums)}`;
  const withPage = group.filter((x) => page.get(x.id)?.infopage);
  if (withPage.length === 1 && withPage[0].id === m.id) return null;
  return idWords(m.id, group.filter((x) => x !== m).map((x) => x.id)) || null;
}

/**
 * PURE: an encyclopedia entry's qualifier in a group of same-named entries of one section.
 *  - quests: Glitch's reminisce copies (_rem, _reminisce) are "(reminisce)", a repeat is
 *    "(repeat)", the later parts of a quest ", part 2" as Glitch titled The Ultimate Smoothie;
 *    the quest whose id the others start with keeps the name;
 *  - streets: the region, where the streets are in different regions, else the street its
 *    first signpost leads to;
 *  - else the words its id adds.
 */
export function entryQualifier(m, group, entries) {
  const ids = group.map((x) => x.id);
  if (m.section === 'quests') {
    if (/_(?:rem|reminisce)$/.test(m.id)) return 'reminisce';
    if (/[a-z0-9]repeat$/.test(m.id)) return 'repeat';
    if (ids.some((o) => o !== m.id && o.startsWith(m.id))) return null;
    const part = /_part(\d+)$/.exec(m.id);
    if (part) return `, part ${Number(part[1])}`;
  }
  if (m.section === 'streets') {
    const regions = new Set(group.map((x) => x.street?.place));
    if (regions.size === group.length) return entries.get(m.street.place)?.name || null;
    const to = (m.street?.signposts || []).map((t) => [...entries.values()].find((x) => x.section === 'streets' && x.street.tsid === t)).find(Boolean);
    return to ? `by ${to.name}` : null;
  }
  // The shortest id keeps the name (buy_bag); the others take the words their id adds (buy_two_bags: two bags).
  const others = ids.filter((o) => o !== m.id);
  if (others.every((o) => o.length > m.id.length)) return null;
  return idWords(m.id, others) || null;
}

/* -- Blank stubs ------------------------------------------- */

/**
 * A blank stub is an entry with nothing to show (Austin 2026-11-03: "leave the
 * blank pages out of the encyclopedia"; the example was Kitty, npc_kitty). It
 * gets no page, no search row and no place in any count, in every section
 * (not items: since 2026-12-07 every item has a page, tools/catalog/why-not.mjs). An entry is one
 * when ALL of these hold (each a field of `f`, filled in by findStubs):
 *
 *  1. status: not in the remake (never finished, not yet or lost: parts.mjs STATUS inRemake false);
 *  2. art: no picture of its own (pack icon, still, Cubimal, Giant's icon,
 *     badge, map). The quest book every quest shares is not one;
 *  3. desc: Tiny Speck's description is empty, or only says its name (or its id);
 *  4. content: no content of its own on the page: no steps or rewards (a
 *     quest), no Giants, requirements, learn time or quest (a skill), no
 *     conditions, rewards or status text (an achievement), no streets (a
 *     place), no store or other shrines (a person), no info lines or buffs (an item);
 *  5. linked: no other kept entry links to it: no quest that needs, gives,
 *     rewards, involves or mentions it, no achievement that counts or rewards
 *     it, no skill, creature or person that names it, no region whose streets
 *     hold it. A quest that only names it as the one who offers the quest or
 *     takes it back does not count: nobody met a creature or person that was
 *     never in the game (Kitty: npc_kitty.js:731 offers The Greedy Street
 *     Spirit only when the class is npc_piggy; Black Juju: manor_mystery.js:20
 *     end_npcs, a quest the original never offered either);
 *  6. used: the remake's own systems never name it: no recipe takes, makes or
 *     needs it as the tool, no store sells it, no drop table, harvest or other
 *     conversion gives or takes it;
 *  7. placed: no archived street holds one (street-ecology.json counts).
 *
 * What a creature's or item's own class file lists (its verbs, the items it
 * would create, the skills it checks) is not content for this rule: in a class
 * nobody ever met, that is code it inherits (npc_kitty.js carries npc_animal's
 * Piggy code: nibble for Meat, the Animal Kinship checks, the quest above).
 */
export function isBlankStub(f) {
  return !inRemake(f.status) && !f.art && !hasWords(f.desc, f.name, f.id) && !f.content && !f.linked && !f.used && !f.placed;
}

const bare = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
/** Whether a description says anything beyond the name (markup stripped). */
export function hasWords(desc, name = '', id = '') {
  const text = bare(plainText(desc));
  return Boolean(text) && text !== bare(name) && text !== bare(id);
}

/** Quest relations that only name who offers a quest or takes it back (rule 5). */
const NAMING_ONLY = new Set(['giver', 'return-to']);
const QUEST_BOOK = 'assets/ui/quest-book.webp';
const filled = (o) => Object.values(o || {}).some((v) => (v && typeof v === 'object' ? Object.keys(v).length : Boolean(v)));

/** Every class id the remake's systems name (rule 6): recipes, stores, drop tables, harvests and conversions. */
async function remakeClassIds({ recipes, vendor, foxes, bureaucracy }) {
  const ids = new Set();
  const collect = (v) => { for (const m of JSON.stringify(v ?? null).matchAll(/"([a-z0-9_]+)"/g)) ids.add(m[1]); };
  collect(recipes);
  collect(Object.values(vendor.VENDOR_PROFILES).map((p) => p.offers.map((o) => o.classTsid)));
  collect(foxes.FOX_RANGER_STORE.items.map((o) => o.classTsid));
  collect(Object.keys(bureaucracy.BUREAUCRACY_ITEMS));
  collect((await import(js('drop-tables-data.js'))).DROP_TABLES);
  const nodes = await import(js('resource-nodes.js'));
  collect([nodes.RESOURCE_DROP_TABLES, nodes.RESOURCE_NODE_CATALOG]);
  const patches = await import(js('patches.js'));
  collect([patches.SOIL_DROP_TABLES, patches.SOIL_ITEM_DEFS]);
  const artifacts = await import(js('artifacts.js'));
  collect([artifacts.CRACK_STEPS, artifacts.ARTIFACT_MAP, artifacts.ARTIFACT_NECKLACES]);
  collect(await supplyConversions());
  return ids;
}

/** The blank stubs among the entries and items: key -> { key, section, id, name, status }. */
async function findStubs({ entries, back, recipes, vendor, foxes, bureaucracy, ecology }) {
  const used = await remakeClassIds({ recipes, vendor, foxes, bureaucracy });
  const placed = new Set(Object.values(ecology).flatMap((st) => Object.keys(st.counts || {})));
  const ownContent = (e) => {
    if (e.section === 'quests') return e.quest.requirements.length > 0 || filled(e.quest.rewards) || (e.quest.giveItems || []).length > 0;
    if (e.section === 'skills') {
      const s = e.skill;
      return filled(s.giants) || [s.reqSkills, s.reqQuests, s.reqAchievements].some((l) => l?.length) || Boolean(s.questId || s.requiresLevel || s.pointCost || s.learned);
    }
    if (e.section === 'achievements') return (e.ach.conditions || []).length > 0 || filled(e.ach.rewards) || Boolean(e.ach.statusText);
    if (e.section === 'places') return e.streets.length > 0;
    return Boolean(e.store?.offers?.length || e.variants?.length);
  };
  const candidates = [];
  for (const e of entries.values()) {
    if (inRemake(e.status)) continue;
    const desc = e.quest?.desc || e.creature?.desc || e.skill?.description || e.ach?.desc || e.desc || '';
    candidates.push({ key: e.key, section: e.section, id: e.id, name: e.name, status: e.status, art: Boolean(e.icon && e.icon.src !== QUEST_BOOK && !e.icon.standIn), desc, content: ownContent(e) });
  }
  // Items are never left out (Austin 2026-12-07): every item but what is not an item has a page, and one
  // with no art says its picture is lost (tools/catalog/build.mjs, tools/catalog/why-not.mjs).
  // Links from a stub do not keep another stub: repeat until nothing more drops out.
  const stubs = new Map();
  for (let grew = true; grew;) {
    grew = false;
    for (const c of candidates) {
      if (stubs.has(c.key)) continue;
      const linked = (back.get(c.key) || []).some((b) => b.from !== c.key && !stubs.has(b.from) && !NAMING_ONLY.has(b.rel));
      if (isBlankStub({ ...c, linked, used: used.has(c.id), placed: placed.has(c.id) })) {
        stubs.set(c.key, { key: c.key, section: c.section, id: c.id, name: c.name, status: c.status });
        grew = true;
      }
    }
  }
  return stubs;
}

/* -- Helpers ------------------------------------------- */

export const SKILL_CATEGORIES = { 6: 'Alchemy', 8: 'Cooking', 11: 'Industrial', 14: 'Animals', 16: 'Gathering', 17: 'Growing', 19: 'Intellectual' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
function skillName(s, all) {
  const siblings = Object.values(all).some((o) => o.name === s.name && o.classTsid !== s.classTsid);
  return `${s.name}${siblings && ROMAN[s.level] ? ` ${ROMAN[s.level]}` : ''}`;
}

/**
 * #143: does taking the quest send you somewhere in this game? build-quests.mjs's `instanced` only says
 * the quest file names a location (Notice the Unnoticeable names its haunting streets and goes nowhere).
 * The move comes from onStarted/onAccepted (movesOnStart, movesOnAccept, e639758785), and only where the
 * remake carries it: a rebuilt room or a quest run by its own module (quest-offers.js questMoveNote).
 * QUEST_MOVES_HERE holds the remake's own cases, each checked against the code named.
 */
export const QUEST_MOVES_HERE = Object.freeze({
  // Accepting It's Educational opens the Museum of the Rook (game.js startRookMuseum); GSJS moved you
  // with part two's onAccepted (rook_hall.js 280-285), which here begins inside the museum already.
  rook_hall_start: true,
  rook_hall: false,
});

export function questTakesYouAway(q) {
  const own = QUEST_MOVES_HERE[q?.classTsid];
  if (typeof own === 'boolean') return own;
  return Boolean((q?.movesOnStart || q?.movesOnAccept) && (q?.instanceRoom || q?.custom));
}

/** Our own grouping for quests: by the skill or system they belong to. */
function questGroup(id, q) {
  const skill = q.offerTriggers.find((t) => t.type === 'skill')?.skill;
  if (skill) return 'Skill quests';
  if (q.instanceRoom || questTakesYouAway(q)) return 'Quests with their own place';
  if (/race|run|climb|dash|hogtied|crown/.test(id) && q.isMultiplayer) return 'Races and games';
  if (q.isMultiplayer) return 'Games with other players';
  return 'Other quests';
}

function hubGroup(name) {
  if (/Groddle|Ilmenskie|Uralia|Ix|Seams|Naraka|Gentle|Start/.test(name)) return 'Early regions';
  if (/Quest|Puzzle|Party|Paradise|Hall|Tower|Penalty|POL|Lab|Vortex|Moshi/.test(name)) return 'Special places';
  return 'Regions';
}

export { slug };
