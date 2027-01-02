/**
 * The storage the 2011 houses came with, plus the first (March 2012) Storage Display Box (register
 * G683; audit systems-2026-11-29 rows "Old-house storage", "Moving Box" and "Homesteader"), rules
 * only: no Pixi, no DOM. Glitch switched the old houses' storage off with the old houses in 2012
 * (config_base.js:249 disable_old_pols); the remake brings it back with the old apartments and
 * Quarter lots. Data (labels, sizes, art) is js/old-house-storage-data.js,
 * written by tools/old-house-storage/build.mjs from GameServerJS (CC0).
 *
 * What Glitch had (tinyspeck/glitch-GameServerJS, CC0):
 * - Each house came with a Trophy Case and a Cabinet, the bigger house the bigger cabinet
 *   (locations/inc_upgrades.js 397 and 645: a house template's bag_trophycase_base and
 *   bag_cabinet_base items are `nodelete`, kept through every upgrade). They were never sold
 *   (base_cost 0, tags no_trade). The 2011 player wiki's House page: "Each house contains a Trophy
 *   Case and a Cabinet", apartments with an 18-slot cabinet, tree houses 18 (research/community/raw/
 *   glitch-strategy/w_index.php_title_House_oldid_24651.html).
 * - A cabinet (bag_cabinet_base): open (verbs.open, the owner or a key-holder: isOwner,
 *   acl_keys_player_has_key) sends cabinet_start with cols, rows and rows_display; canContain refuses
 *   contraband, elements, trophies, what can't be taken and no_bag: the 2012 cabinet's rules
 *   (bag_furniture_cabinet.js 437-444), so js/home-storage.js runs both (CABINETS).
 * - A trophy case (bag_trophycase_base): open, for the owner only, "Arrange your trophies"; trophy_start
 *   sends the case's width x height display (5 x 1) and the hidden Private Trophy Storage (7 x 10,
 *   players/inc_trophies.js trophies_find_container); canContain takes only trophies (is_trophy). Its
 *   trophies show on the case for everyone (is_public; common.js 517-520 sends its stacks;
 *   LocationItemstackView.as placeTrophies 360-380: 50 px iconic views, slot i centred at
 *   i x 50 - width/2 + 41 across the case, standing 7 px into its top). Moving out returned them to
 *   the owner (inc_pols.js 200-210, 824-834).
 * - Not the 2011 houses: those had only the Cabinet and the Trophy Case. The first Storage Display Box
 *   (bag_sdb, a wall piece) came with new housing, the March 2012 home beta (bag_sdb.js version
 *   1331922835 = 2012-03-16, a furniture_base piece): deposit and remove, one kind of thing at a time
 *   (class_type), no selling (selling came later with bag_furniture_sdb). The remake keeps it beside
 *   the old houses' storage as the "old" box only because it came before the selling one.
 * - The Moving Box (bag_moving_box, "The ... Advanced Moving Service (GAMS) will pack up your
 *   belongings and transfer them to your new home for you."): inc_pols.js pack_moving_boxes
 *   1197-1291 filled boxes with everything packable in a home a player left (consume: Piggies,
 *   Butterflies and Chickens went in as their eggs, a cabinet or display box gave what it held, the
 *   rest went in as it was), kept them out of sight (store: apiAddHiddenStack) and set them down
 *   200 px left of the arrival point when the player next walked into their home
 *   (inc_houses.js houses_undo_moving_boxes 1262-1289, home.js playerEnterCallback 20-24). Unpack
 *   ("Open 'er up", at home, for the owner) spread what it held across the floor around it
 *   (bag_moving_box.js unpack 220-239) and the box was gone.
 * - Homesteader (achievements/homesteader.js, "Took the big plunge and purchased first home", 400
 *   iMG) has no conditions: the purchase granted it, outside the files that survive.
 *
 * The remake's own (inventions: old-house-furnishings, old-sdb-art, moving-box-ready):
 * - A Quarter lot or an apartment is a door to its owner's home street (js/quarter.js), with no
 *   interior of its own, so the furnishings it came with go into the owner's furniture storage, once:
 *   with the Homesteader badge on a character's first claim (HOUSE_FURNISHINGS, the place's house type
 *   from the wiki's table). Placed through Decorate in the house, as every piece is.
 * - The old Storage Display Box has no art left; it wears the Storage Display Box's own frame.
 * - Giving up a Quarter lot leaves nothing behind (everything is in the house). Giving up an apartment
 *   packs what its cabinets, display boxes and floor held into a Moving Box with packMovingBox
 *   (features/moving-box-feature.js, asked by homes-feature apartmentGiveBack); Unpack in the house sets it out.
 */

import { MOVING_BOX, OLD_CABINETS, OLD_SDB, OLD_TROPHY_CASES, PRIVATE_TROPHY_GRID } from './old-house-storage-data.js?v=fa3e6097';
import { TROPHY_DECOR, isTrophyDecor, trophyHoldings } from './home-trophies.js?v=32b2753f';
import { FURNITURE_CATALOG } from './homes-catalog.js?v=b0793a8f';
import { wholeStack } from './whole-stack.js?v=63caa1fd';
import { MADE_CASE, MADE_CASE_ITEM, caseBaseLook } from './trophy-case-styles.js?v=e411193a';

export { OLD_CABINETS, OLD_TROPHY_CASES, PRIVATE_TROPHY_GRID, MOVING_BOX };

export const OLD_SDB_CLASS = 'bag_sdb';
export const MOVING_BOX_CLASS = 'bag_moving_box';
export const HOMESTEADER = 'homesteader';

/** The words, the source's where it has them (file:line), ours where marked. */
export const OLD_STORAGE_TEXT = Object.freeze({
  open: 'open',
  openTip: 'Arrange your trophies', // bag_trophycase_base verbs.open tooltip
  privateTitle: 'Private Trophy Storage', // players/inc_trophies.js:21
  done: 'Done', // TrophyCaseDialog.as:96
  moveHere: 'Move here', // TrophyCaseDialog.as:357
  onShow: 'On show', // ours: the dialog's display row has no heading
  noTrophies: 'You have no trophies in storage. Trophies you earn wait here.', // ours
  caseFull: 'The case is full. Take one down first.', // ours: canContain just refuses
  onlyTrophies: 'Only trophies go in a trophy case.', // ours (canContain: is_trophy)
  notStored: 'That trophy is not in your storage.', // ours
  emptyCase: 'Take the trophies out of the case first.', // ours: the case never left a house in Glitch
  ownerOnly: 'Only the owner can arrange this case.', // ours: isOwner hides the verb
  unpack: 'unpack',
  unpackTip: "Open 'er up", // bag_moving_box.js verbs.unpack tooltip
  unpackHome: 'You can only place Moving Boxes at home.', // bag_moving_box.js canDrop:151
  boxDesc: 'The Advanced Moving Service will pack up your belongings and transfer them to your new home for you.', // items/bag_moving_box.js description, without the game's name
  unpacked: (n) => `You unpacked a Moving Box: ${n} ${n === 1 ? 'thing' : 'things'} set out around it.`, // ours (buildVerbMessage "unpacked")
  furnished: (names) => `Your new home came with ${names}. Find them in the Furniture tab when you Decorate your house.`, // ours
  oldSdbLabel: 'Old Storage Display Box', // ours: items/bag_sdb.js shares the 2012 box's name
  oldSdbDesc: 'A Storage Display Box from before boxes could sell: it shows off one kind of thing and keeps the rest behind it.', // ours (bag_sdb.js has none)
});

// —— Cabinets ——

/** classProps width (cols), height (rows) and rows_display of each old cabinet, for js/home-storage.js CABINETS. */
export const OLD_CABINET_DEFS = Object.freeze(Object.fromEntries(Object.entries(OLD_CABINETS).map(([cls, d]) => [cls, Object.freeze({ cols: d.cols, rows: d.rows, rowsDisplay: d.rowsDisplay })])));

// —— Trophy cases ——

export function isTrophyCaseClass(cls) {
  const c = String(cls || '');
  return c === MADE_CASE || Object.prototype.hasOwnProperty.call(OLD_TROPHY_CASES, c);
}

/**
 * #1017 (Austin 2026-12-05; #919 before it): a trophy let go on a trophy case, carried in Decoration
 * Mode or dragged from the pack, goes in the case's next open slot (casePut, as the case's Open puts
 * one). Ours: Glitch's case took trophies only through its Open (bag_trophycase_base verbs.open,
 * TrophyCaseDialog.as); arranging stays there. A case is a plank (the Ok one 283 x 34) with its
 * trophies standing on top, so a drop counts from the case's art up to a trophy's height over it
 * (the trophy's own, at least CASE_DROP_RISE, the 50 px they are shown at: placeTrophies).
 */
export const CASE_DROP_RISE = 50;

/** A case's catch box for drops: its art `b` ({ x, y, w, h }) and `rise` over its top. */
export function caseDropBox(b, rise = CASE_DROP_RISE) {
  const r = Math.max(0, Number(rise) || 0);
  return b ? { x: b.x, y: b.y - r, w: b.w, h: b.h + r } : null;
}

/** How far over a case a piece `cls` `h` tall still counts as let go on it: a trophy its height (at least CASE_DROP_RISE), anything else CASE_DROP_RISE. */
export function caseDropRise(cls, h) {
  return caseTakes(cls) ? Math.max(CASE_DROP_RISE, Math.round(Number(h) || 0)) : CASE_DROP_RISE;
}

/**
 * The trophy case a piece `h` tall let go at room point `at` falls on (any piece: a non-trophy is
 * told why it does not go in): its feet or its middle inside a case's catch box (caseDropBox of
 * `boundsOf(item)` → { x, y, w, h }, `rise` over it). `pieces` front-most first; `exclude` the id
 * of the piece carried (a case moved over itself). Null off every case.
 */
export function trophyCaseAtDrop(at, h, pieces, boundsOf, { exclude = null, rise = CASE_DROP_RISE } = {}) {
  if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
  const points = [at, { x: at.x, y: at.y - Math.max(0, Number(h) || 0) / 2 }];
  for (const item of pieces || []) {
    if (!isTrophyCaseClass(item?.classTsid) || (exclude != null && item.id === exclude)) continue;
    const b = caseDropBox(boundsOf(item), rise);
    if (b && points.some((p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h)) return item;
  }
  return null;
}

/** The trophy case a trophy (`cls`) let go at `at` goes in (trophyCaseAtDrop), or null for anything else. */
export function trophyCaseUnderDrop(cls, at, h, pieces, boundsOf) {
  return caseTakes(cls) ? trophyCaseAtDrop(at, h, pieces, boundsOf, { rise: caseDropRise(cls, h) }) : null;
}

/** Ours (#1017): the words for a drop on a case. */
export const CASE_DROP_TEXT = Object.freeze({
  // While a trophy is held over a case it can go in.
  dropTip: 'Drop to put it on show',
  // `decorating`: the case's Open is not offered in Decoration Mode (home-storage-feature draw).
  full: (decorating = false) => (decorating ? 'This trophy case is full. Click it and pick Arrange trophies to take one down.' : 'This trophy case is full. Open it to take one down.'),
  put: (trophy, caseName) => `You put the ${trophy} on show in your ${caseName}.`,
});

/**
 * Whether a drop of `cls` on case `row` goes in: { ok, slot } (the next open slot), or refused with
 * reason not_trophy (it lands where it was let go, with OLD_STORAGE_TEXT.onlyTrophies) or full.
 */
export function caseDropPlan(row, cls, { decorating = false } = {}) {
  if (!isTrophyCaseClass(row?.classTsid)) return { ok: false, reason: 'not_case' };
  if (!caseTakes(cls)) return { ok: false, reason: 'not_trophy', msg: OLD_STORAGE_TEXT.onlyTrophies };
  const slot = normalizeCaseTrophies(row.classTsid, row.trophies).indexOf(null);
  if (slot < 0) return { ok: false, reason: 'full', msg: CASE_DROP_TEXT.full(decorating) };
  return { ok: true, slot };
}

export function isOldSdbClass(cls) {
  return cls === OLD_SDB_CLASS;
}

/** The slots a case shows (classProps width x height: 5). */
export function caseSlots(cls) {
  const d = OLD_TROPHY_CASES[caseBaseLook(cls)];
  return d ? d.cols * d.rows : 0;
}

/** canContain: a trophy (is_trophy; the remake's trophies are js/home-trophies.js TROPHY_DECOR). */
export function caseTakes(cls) {
  return isTrophyDecor(cls);
}

/** A case's slots as saved: always caseSlots long, each null or a trophy class (a row's `trophies`). */
export function normalizeCaseTrophies(cls, raw) {
  const n = caseSlots(cls);
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(caseTakes(list[i]) ? String(list[i]) : null);
  return out;
}

export function caseHasTrophies(row) {
  return isTrophyCaseClass(row?.classTsid) && normalizeCaseTrophies(row.classTsid, row.trophies).some(Boolean);
}

/**
 * The Private Trophy Storage: the trophies in furniture storage, [{ classTsid, count, label }] by name
 * (js/home-trophies.js trophyHoldings `stored`). Every trophy given goes there (giveTrophy) and a
 * save's pack-held ones are moved there on load (moveTrophiesToStorage, #876).
 */
export function privateTrophies(decor) {
  return Object.entries(trophyHoldings({ storage: decor?.storage }))
    .filter(([, h]) => h.stored > 0)
    .map(([c, h]) => ({ classTsid: c, count: h.stored, label: TROPHY_DECOR[c]?.label || c }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function setTrophies(row, slots) {
  if (slots.some(Boolean)) row.trophies = slots;
  else delete row.trophies;
}

/** Puts one stored trophy on the case (in `slot`, else the first free one). Mutates decor.storage and the row. */
export function casePut(decor, row, cls, slot = null) {
  if (!isTrophyCaseClass(row?.classTsid)) return { ok: false, reason: 'not_case' };
  if (!caseTakes(cls)) return { ok: false, reason: 'not_trophy', msg: OLD_STORAGE_TEXT.onlyTrophies };
  if (!(Number(decor?.storage?.[cls]) > 0)) return { ok: false, reason: 'not_stored', msg: OLD_STORAGE_TEXT.notStored };
  const slots = normalizeCaseTrophies(row.classTsid, row.trophies);
  const at = Number.isInteger(slot) && slot >= 0 && slot < slots.length && !slots[slot] ? slot : slots.indexOf(null);
  if (at < 0) return { ok: false, reason: 'full', msg: OLD_STORAGE_TEXT.caseFull };
  slots[at] = cls;
  decor.storage[cls] -= 1;
  if (decor.storage[cls] <= 0) delete decor.storage[cls];
  setTrophies(row, slots);
  return { ok: true, slot: at, classTsid: cls };
}

/** Takes the trophy in `slot` off the case back into storage. */
export function caseTake(decor, row, slot) {
  if (!isTrophyCaseClass(row?.classTsid)) return { ok: false, reason: 'not_case' };
  const slots = normalizeCaseTrophies(row.classTsid, row.trophies);
  const cls = slots[slot];
  if (!cls) return { ok: false, reason: 'empty' };
  slots[slot] = null;
  decor.storage ||= {};
  decor.storage[cls] = (Number(decor.storage[cls]) || 0) + 1;
  setTrophies(row, slots);
  return { ok: true, slot, classTsid: cls };
}

/** Moves a trophy to another slot of the case (swapping with what is there). */
export function caseMove(row, from, to) {
  if (!isTrophyCaseClass(row?.classTsid)) return { ok: false, reason: 'not_case' };
  const slots = normalizeCaseTrophies(row.classTsid, row.trophies);
  if (!slots[from] || !Number.isInteger(to) || to < 0 || to >= slots.length || to === from) return { ok: false, reason: 'bad_slot' };
  [slots[from], slots[to]] = [slots[to], slots[from]];
  setTrophies(row, slots);
  return { ok: true };
}

/**
 * Where slot i's trophy stands on a case drawn `w` wide (LocationItemstackView.as placeTrophies):
 * its 50 px icon's centre x from the case's middle, and its foot 7 px under the case's top.
 */
export const CASE_ICON = 50;
export function caseTrophySpot(w, slot) {
  return { dx: Math.round(slot * CASE_ICON - w / 2 + CASE_ICON - 9), footBelowTop: 7 };
}

// —— Decor rows (js/home-decor.js furnitureDef reads these beside the furniture catalog) ——

const SDB_ART = FURNITURE_CATALOG.bag_furniture_sdb?.art;

export const OLD_STORAGE_DECOR = Object.freeze({
  ...Object.fromEntries(Object.entries(OLD_TROPHY_CASES).map(([cls, d]) => [cls, Object.freeze({
    classTsid: cls,
    label: d.label,
    desc: `It shows ${caseSlots(cls)} trophies.`, // ours: the files have no description
    baseCost: 0,
    placementSet: Object.freeze(['wall']),
    slot: 'wall',
    tabletop: false,
    canFlip: false,
    art: Object.freeze({ ...d.art }),
    noTrade: true,
    source: `items/${cls}.js`,
  })])),
  // #960 (ours, js/trophy-case-styles.js): the made case, drawn as the Ok Trophy Case until restyled; it trades.
  [MADE_CASE]: Object.freeze({
    classTsid: MADE_CASE,
    label: MADE_CASE_ITEM.label,
    desc: MADE_CASE_ITEM.desc,
    baseCost: MADE_CASE_ITEM.baseCost,
    placementSet: Object.freeze(['wall']),
    slot: 'wall',
    tabletop: false,
    canFlip: false,
    art: Object.freeze({ ...OLD_TROPHY_CASES[caseBaseLook(MADE_CASE)].art }),
    noTrade: false,
    source: 'ours (#960): js/trophy-case-styles.js MADE_CASE_ITEM; art items/bag_trophycase_ok.js',
  }),
  ...Object.fromEntries(Object.entries(OLD_CABINETS).map(([cls, d]) => [cls, Object.freeze({
    classTsid: cls,
    label: d.label,
    desc: d.desc || `This cabinet has ${d.cols * d.rows} slots.`, // bag_furniture_cabinet.js getDescExtras words where the file has none
    baseCost: 0,
    placementSet: Object.freeze(['bookshelf']),
    slot: 'floor',
    tabletop: false,
    canFlip: true,
    art: Object.freeze({ ...d.art }),
    // #1161 (ours, inventions cabinet-tops): things set on it rest on its top, as on the 2012 Cabinet's
    // (tools/old-house-storage/build.mjs cabinetTop: read off each style's own art).
    surface: d.surface,
    noTrade: true,
    source: `items/${cls}.js`,
  })])),
  [OLD_SDB_CLASS]: Object.freeze({
    classTsid: OLD_SDB_CLASS,
    label: OLD_STORAGE_TEXT.oldSdbLabel,
    desc: OLD_STORAGE_TEXT.oldSdbDesc,
    baseCost: 0,
    placementSet: Object.freeze([...OLD_SDB.placementSet]),
    slot: 'wall',
    tabletop: false,
    canFlip: true,
    art: Object.freeze({ ...(SDB_ART || { path: 'assets/sprites/furniture/bag_furniture_sdb.webp', w: 60, h: 60 }) }),
    noTrade: true,
    source: 'items/bag_sdb.js (art: the Storage Display Box, inventions old-sdb-art)',
  }),
});

export function isOldStorageDecor(cls) {
  return Object.prototype.hasOwnProperty.call(OLD_STORAGE_DECOR, String(cls || ''));
}

// —— What a claimed home came with, and Homesteader ——

/**
 * Per quarter (js/quarter.js QUARTERS ids), the trophy case and cabinet its houses came with: the
 * house type Glitch had there, by the wiki's table (meadow homes "12, 18" slots, tree houses 18,
 * apartments 18). Marylpole Mount Quarter is a meadow block, Mien Evoke Quarter (Bortola) a tree-house
 * region, Isalan Interval Quarter (Alakol) Alakol houses, the towers apartments.
 */
export const HOUSE_FURNISHINGS = Object.freeze({
  MM: Object.freeze(['bag_trophycase_ok', 'bag_cabinet_ok_3_3']),
  ME: Object.freeze(['bag_trophycase_treehouse', 'bag_cabinet_treehouse_3_3']),
  // Isalan Interval Quarter: Alakol's white houses came with Alakol's own (bag_trophycase_alakol, bag_cabinet_alakol_4_4).
  II: Object.freeze(['bag_trophycase_alakol', 'bag_cabinet_alakol_4_4']),
  AM: Object.freeze(['bag_trophycase_alakol', 'bag_cabinet_alakol_4_4']),
  SD: Object.freeze(['bag_trophycase_crap', 'bag_cabinet_crap_3_3']),
  GT: Object.freeze(['bag_trophycase_crap', 'bag_cabinet_crap_3_3']),
  ET: Object.freeze(['bag_trophycase_crap', 'bag_cabinet_crap_3_3']),
  // Firebog Bottletree apartments (#1324, expanded 2026-12-21): Bottletree apartments came with Bottletree storage.
  FV: Object.freeze(['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']),
  AV: Object.freeze(['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']),
  OV: Object.freeze(['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']),
  CV: Object.freeze(['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']),
  // Snowfall Quarter: no house of Glitch's stood there, so the meadow homes' (what furnishingsFor gave them already).
  SF: Object.freeze(['bag_trophycase_ok', 'bag_cabinet_ok_3_3']),
});

export function furnishingsFor(quarterId) {
  return HOUSE_FURNISHINGS[quarterId] || HOUSE_FURNISHINGS.MM;
}

/**
 * The first claim's furnishings into furniture storage (mutates decor). `had` the Homesteader badge
 * already: nothing (one set a character, however many claims). Returns the classes given.
 */
export function grantFurnishings(decor, quarterId, { had = false } = {}) {
  if (had || !decor) return [];
  decor.storage ||= {};
  const given = [];
  for (const cls of furnishingsFor(quarterId)) {
    decor.storage[cls] = (Number(decor.storage[cls]) || 0) + 1;
    given.push(cls);
  }
  return given;
}

export function furnishedText(classes) {
  const a = (n) => `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`;
  const names = classes.map((c) => a(OLD_STORAGE_DECOR[c]?.label || c));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
  return OLD_STORAGE_TEXT.furnished(list);
}

// —— The Moving Box ——

/** consume: an animal goes in as its egg (insta_count 1). */
export const PACKED_AS = Object.freeze({ npc_piggy: 'piggy_egg', npc_butterfly: 'butterfly_egg', npc_chicken: 'chicken_egg' });

/** capacity 1000 stacks. */
export const MOVING_BOX_CAPACITY = 1000;

const cleanCls = (v) => String(v || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);
const whole = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * pack_moving_boxes + consume, for one place: `stacks` the things lying there (whole stacks: a bag with
 * what it holds and its name, js/whole-stack.js), `pieces` its furniture rows ({ classTsid, contents?,
 * display?, trophies? }) and `animals` the animals ({ classTsid }). A cabinet or display box gives what
 * it held, each slot's stack whole (a stored bag still holding its things: bag.js getFlatContents 54-67
 * is the cabinet's own slots, not what a bag in one holds), and goes in itself; a trophy case's trophies
 * go back to storage, not the box (inc_pols.js 200-210). consume (bag_moving_box.js 165-210) moved each
 * itemstack whole (addItemStack), so every row here is copied whole (R63, #873). Returns boxes of at
 * most MOVING_BOX_CAPACITY stacks: [{ label, items: [stack], furniture: { cls: n } }], and `trophies`
 * (class -> n) for furniture storage. The label: "Moving Box from <where>".
 */
export function packMovingBox({ where = '', stacks = [], pieces = [], animals = [] } = {}) {
  const items = [];
  const furniture = {};
  const trophies = {};
  const put = (raw) => {
    const s = wholeStack(raw);
    if (s) items.push(s);
  };
  for (const s of stacks) put(s);
  for (const a of animals) {
    const egg = PACKED_AS[a?.classTsid];
    if (egg) put({ classTsid: egg, count: 1 });
  }
  for (const p of pieces) {
    const c = cleanCls(p?.classTsid);
    if (!c) continue;
    for (const slot of Array.isArray(p.contents) ? p.contents : []) put(slot);
    if (p.display) put(p.display);
    for (const t of Array.isArray(p.trophies) ? p.trophies : []) if (t) trophies[t] = (trophies[t] || 0) + 1;
    furniture[c] = (furniture[c] || 0) + 1;
  }
  const label = `${MOVING_BOX.label}${where ? ` from ${where}` : ''}`;
  const boxes = [];
  // One box holds 1000 stacks; furniture rides in the first (the source's do ... while loop made as many as it took).
  for (let i = 0; i === 0 || i < items.length; i += MOVING_BOX_CAPACITY) {
    boxes.push({ label, items: items.slice(i, i + MOVING_BOX_CAPACITY), furniture: i === 0 ? furniture : {} });
  }
  const filled = boxes.filter((b) => b.items.length || Object.keys(b.furniture).length);
  return { boxes: filled, trophies };
}

/** A saved box, cleaned: { id, label, items (whole stacks), furniture, x? } or null when it holds nothing. */
export function normalizeMovingBox(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const items = (Array.isArray(raw.items) ? raw.items : []).map((s) => wholeStack(s)).filter(Boolean).slice(0, MOVING_BOX_CAPACITY);
  const furniture = {};
  for (const [c, n] of Object.entries(raw.furniture && typeof raw.furniture === 'object' ? raw.furniture : {})) {
    const k = cleanCls(c);
    if (k && whole(n)) furniture[k] = whole(n);
  }
  if (!items.length && !Object.keys(furniture).length) return null;
  const out = { id: cleanCls(raw.id) || 'box', label: String(raw.label || MOVING_BOX.label).slice(0, 120), items, furniture };
  if (Number.isFinite(Number(raw.x))) out.x = Math.round(Number(raw.x));
  return out;
}

/**
 * houses_undo_moving_boxes: where the packed boxes go down in a home, the first 200 px left of the
 * arrival point and each next one 200 further.
 */
export function movingBoxSpots(arrivalX, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(Math.round(arrivalX) - 200 * (i + 1));
  return out;
}

/** upgrades_fix_location's margin (inc_upgrades.js 676-684): a stack set down stays this far in from each end. */
export const UNPACK_MARGIN = 150;

/** How far in from the edge of the screen an unpacked stack stays (about a bag's width; past Glitch, see unpackSpots). */
export const UNPACK_VIEW_MARGIN = 40;

/**
 * unpack (bag_moving_box.js 220-239): where each stack goes, around the box. range = max(min(200 x
 * stacks / 10, 600), 200); the centre moves in from a wall so the spread stays 150 px clear of each end
 * (geo l, r), and each spot is then kept 150 px in from each end (upgrades_fix_location, inc_upgrades.js
 * 676-684). Past Glitch (#873): in a room narrower than the spread, the spread shrinks to the walkable floor
 * between those margins, so nothing piles at a wall; and a spot behind a piece drawn in front of you
 * (`hide`: [{ l, r }] room x spans, homes-feature homeFrontSpans) moves out to the nearer side of it that
 * is still on the floor, so nothing lands where it can't be seen. And the floor is the part of it on
 * screen (`view`: { l, r } world x, the camera's span) when that holds the spread's margins, so a phone's
 * narrow view never has a bag land off its edge (homes review 12-02). `rand` 0..1. Returns
 * [{ ...stack (whole), x }].
 */
export function unpackSpots(box, { x = 0, l = -Infinity, r = Infinity, rand = Math.random, hide = [], view = null } = {}) {
  const items = Array.isArray(box?.items) ? box.items : [];
  let range = Math.max(Math.min(200 * items.length / 10, 600), 200);
  let lo = l + UNPACK_MARGIN;
  let hi = r - UNPACK_MARGIN;
  const narrow = hi < lo;
  // On screen: the room's floor within the camera's span, when some of it is.
  if (!narrow && Number.isFinite(view?.l) && Number.isFinite(view?.r)) {
    const vl = Math.max(lo, view.l + UNPACK_VIEW_MARGIN);
    const vr = Math.min(hi, view.r - UNPACK_VIEW_MARGIN);
    if (vr > vl) {
      lo = vl;
      hi = vr;
    }
  }
  if (Number.isFinite(lo) && Number.isFinite(hi)) range = Math.min(range, Math.max(0, Math.floor((hi - lo) / 2)));
  let center = Math.round(x);
  if (hi < center + range) center = hi - range;
  else if (lo > center - range) center = lo + range;
  const onFloor = (v) => Math.round(narrow ? (l + r) / 2 : Math.max(lo, Math.min(hi, v)));
  const spans = (Array.isArray(hide) ? hide : []).filter((h) => Number.isFinite(h?.l) && Number.isFinite(h?.r) && h.r > h.l);
  const hidden = (v) => spans.find((h) => v > h.l && v < h.r);
  const inView = (v) => {
    const h = hidden(v);
    if (!h) return v;
    // The nearer side first, then the other; one that is still on the floor and not behind another piece.
    const sides = [h.l - 1, h.r + 1].sort((p, q) => Math.abs(p - v) - Math.abs(q - v));
    for (const side of sides) {
      const at = onFloor(side);
      if (!hidden(at)) return at;
    }
    return v;
  };
  return items.map((s) => {
    const spot = onFloor(center + (Math.floor(rand() * (2 * range + 1)) - range));
    return { ...wholeStack(s), x: inView(spot) };
  }).filter((s) => s.classTsid);
}
