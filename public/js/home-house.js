/**
 * The house on the home street (G796, pure rules: no Pixi, no DOM).
 *
 * Sources (tinyspeck/glitch-GameServerJS and glitch-client, CC0):
 * - items/furniture_chassis.js          label "Groddle Cottage", the base chassis; instanceProps
 *                                       upgrade_id, facing_right, user_config; can_flip "1";
 *                                       verbs.customize (sort_on 54, owner only, after the intro)
 *                                       runs verbs.upgrade's handler: furniture_upgrade_start
 *                                       with every style and its config (201-346);
 *                                       getDefaultUpgradeConfig (the Cottage's start, 404-412)
 * - items/catalog_furniture.js          furniture_chassis 3334-3523: the nine upgrade styles,
 *                                       each with its name, SWF, start config and credits_cost
 * - locations/inc_homes.js              the chassis stands on the street's door, facing left
 *                                       (setInstanceProp('facing_right', 0), 2459-2504); a street
 *                                       style change keeps it (homes_rebuild_exterior)
 * - items/magic_rock.js                 the three free starter houses a new player picked from
 *                                       (Firebog 220, Tiny Hominid 219, the Cottage: 859-876,
 *                                       showChassisPicker 1075-1171)
 * - glitch-client ChassisManager.as,    the house picker: every style, then one row per part
 *   ChassisPickerUI.as, ConfigOption.as (sorted by label, ConfigOption.as 181-182), with
 *   ConfiggerUI.as                      Randomize and Flip; "You are in House Changing Mode"
 *
 * Remake decisions:
 * - Styles cost credits (real money) in the original; the remake has no credits, so every
 *   house and part is free, as Tower styles are (inventions: house-styles-free).
 * - The remake's first homes drew one of three door-deco houses (Meadow, Firebog, Uralia,
 *   from the Selection Machine's style); saves move onto the originals: Meadow to the
 *   Groddle Cottage, Firebog to the Firebog House, Uralia to the Tiny Hominid House, so the
 *   three stay three different houses and are the three free starter houses Glitch offered
 *   (inventions: house-save-migration).
 * - Art: tools/house-art/build.mjs (every choice of every part, 1x + 3x WebP).
 */

import { HOUSE_ART } from './home-house-art.js?v=404470df';
import { HOUSE_FLAMES } from './home-house-flames.js?v=d86cc795';
import { FURNITURE_PLATS } from './furniture-plats-data.js?v=c15fdb7d';
import { HOUSE_ROOFS } from './house-roofs.js';
import { ALAKOL_HOUSES, LOT_HOUSE_CHASSIS, MEADOW_HOUSES, QUARTER_HOUSES, isLotHouseSprite, lotHouseArt, lotHouseName, lotHouseRoofLines } from './lot-houses.js?v=7c8e1d0e';

export { LOT_HOUSE_CHASSIS };

export { HOUSE_ART };

export const HOUSE_CHASSIS = 'furniture_chassis';
export const HOUSE_ART_DIR = 'assets/sprites/home-house/';

/** catalog_furniture.js furniture_chassis (upgrade id, name, credits_cost) and the base chassis. */
export const HOUSE_STYLES = Object.freeze({
  cottage: Object.freeze({ id: 'cottage', upgradeId: '', name: 'Groddle Cottage', credits: 0 }),
  frog: Object.freeze({ id: 'frog', upgradeId: '201', name: 'Frog House', credits: 140 }),
  creepy: Object.freeze({ id: 'creepy', upgradeId: '213', name: 'Creepy House', credits: 140 }),
  hominid: Object.freeze({ id: 'hominid', upgradeId: '219', name: 'Tiny Hominid House', credits: 0 }),
  firebog: Object.freeze({ id: 'firebog', upgradeId: '220', name: 'Firebog House', credits: 0 }),
  whimsy: Object.freeze({ id: 'whimsy', upgradeId: '249', name: 'House of Whimsy', credits: 180 }),
  orient: Object.freeze({ id: 'orient', upgradeId: '250', name: 'House of Orient', credits: 90 }),
  shipwreck: Object.freeze({ id: 'shipwreck', upgradeId: '709', name: 'Shipwreck', credits: 160 }),
  tipi: Object.freeze({ id: 'tipi', upgradeId: '710', name: 'Tipi Tent', credits: 0 }),
  bone: Object.freeze({ id: 'bone', upgradeId: '711', name: 'Prehistoric Bone Dwelling', credits: 180 }),
});
export const HOUSE_STYLE_IDS = Object.freeze(Object.keys(HOUSE_STYLES));

/**
 * Each style's start config by symbol: getDefaultUpgradeConfig for the Cottage and the
 * catalog's `config` for the rest (the Tipi Tent's is empty: every part's first choice, as
 * the client's ConfigOption falls back to index 0). A part the config leaves out is its
 * first choice.
 */
export const HOUSE_DEFAULT_CONFIG = Object.freeze({
  cottage: { chimney: 'chimney_stone1', door: 'door_wood', entrance: 'entrance_wood', roof: 'roof_wood', siding: 'siding_rocky', window: 'window_circle' },
  frog: { door: 'door_candy', glasses: 'white', window: 'window_dark', housedeco: 'housedeco_mustache', lip: 'lip_pink', siding: 'siding_green_frog_02', stair: 'stair_tongue_01', topdeco: 'topdeco_cupcake' },
  creepy: { door: 'door_pigwood', fence: 'fence_bars', platform: 'platform_wood', roof: 'roof_wood', topdeco: 'topdeco_empty', window: 'window_roundlight', stairsdeco: 'stairsdeco_pig', siding: 'siding_natural' },
  hominid: { base: 'base_mud', door: 'door_Blue', entrance: 'entrance_vines', ground: 'groundstep_rocks', siding: 'siding_Stone', roof: 'roof_GrassGreenMushroom' },
  firebog: { siding: 'body_brown', bottom: 'bottom_brownmed', branches: 'branches_bells', door: 'door_red', steps: 'steps_yellow', platform: 'platform_brown', top: 'topdeco_plant', windows: 'windows_circle' },
  whimsy: { body: 'body_bluepurple_ceramic', door: 'door_round_brown', side: 'side_blue', top: 'top_purple', topdeco: 'topdeco_mushrooms', windows: 'windows_shutters_purple' },
  orient: { baseboard: 'baseboard_redbrick', door: 'door_red_round', housedeco: 'housedeco_red_lamp', roof: 'roofContainer_green', topdeco: 'topdeco_green_rock' },
  shipwreck: { bowdeco: 'bowdeco_mermaid', door: 'door_window', mast: 'mast_tornfabric', siding: 'siding_bluegreen', stairs: 'stairs_planks' },
  tipi: {},
  bone: { body: 'body_two', door: 'door_one', frontbones: 'frontbones_two', skull: 'skull_hogosaurus', stair: 'stair_brokenbone' },
});

/**
 * The save migration (G796): the remake's three first homes (js/homes.js HOME_STYLES, the
 * door-deco houses they drew) onto the original chassis. A home whose save has no house
 * gets this one with its start config.
 */
export const HOUSE_FROM_HOME_STYLE = Object.freeze({ meadow: 'cottage', firebog: 'firebog', uralia: 'hominid' });

/** inc_homes.js 2502: a home street's chassis faces left. */
export const HOUSE_FACING_RIGHT = false;

const styleId = (id) => (HOUSE_STYLES[id] ? id : 'cottage');

/**
 * A Quarter lot's house as its owner's house style (Austin 2026-12-04, "They can only have it look like
 * this style of house if they select the quarter style"; 2026-12-05, one style on the home street and the
 * lot alike; ours: Glitch's homes never showed a POL house): { chassis: 'lot', config: { sprite },
 * facingRight: false }, the block's own house deco (js/lot-houses.js). It is never kept as the home's
 * house: the home keeps its last Glitch style (js/homes.js `house`), and the street shows this one while
 * the owner picks it in Customize your house (homes.js `lotHouse`, shownHouse).
 */
export function isLotHouse(house) {
  return house?.chassis === LOT_HOUSE_CHASSIS && isLotHouseSprite(house?.config?.sprite);
}

/**
 * A lot's house for its deco sprite (lotHouseArt), or null for a sprite no block lays. `facingRight`
 * true turns it round (Flip, Austin 2026-12-04): its art mirrored. It follows the home's house's facing
 * (homes.js `house.facingRight`), so Flip turns both and visitors see it as the save keeps it.
 */
export function lotHouse(sprite, facingRight = false) {
  return isLotHouseSprite(sprite) ? { chassis: LOT_HOUSE_CHASSIS, config: { sprite }, facingRight: facingRight === true } : null;
}

/** Tier 5 Testers' Lab (Architect of Ur): Quarter / POL house exteriors selectable without holding a lot. */
export const LAB_QUARTER_HOUSE_TIER = 5;

export function labQuarterHouseAllowed(labTier = 0) {
  return (Number(labTier) || 0) >= LAB_QUARTER_HOUSE_TIER;
}

/** Curated & complete Quarter house exterior choices (Alakol + Meadow) for Tier 5 testers. */
export function labQuarterHouseChoices() {
  const out = [];
  let idx = 1;
  for (const sprite of Object.keys(ALAKOL_HOUSES)) {
    out.push(Object.freeze({ sprite, group: 'Alakol', name: `Alakol House ${idx}`, baseName: 'Alakol House' }));
    idx += 1;
  }
  const meadowLabels = [
    ['door_asset_house_large_', 'Large Meadow'],
    ['door_asset_house_medium_', 'Medium Meadow'],
    ['door_asset_house_small_', 'Small Meadow'],
  ];
  for (const sprite of Object.keys(MEADOW_HOUSES)) {
    const m = meadowLabels.find(([p]) => sprite.startsWith(p));
    const num = sprite.slice(-2).replace(/^0/, '');
    out.push(Object.freeze({
      sprite,
      group: 'Meadow',
      name: m ? `${m[1]} ${num}` : lotHouseName(sprite),
      baseName: 'Meadow House',
    }));
  }
  return out;
}

/** The house a home street shows: its owner's lot's house when it is their picked style (`lotHouse`,
 * { street, lot, sprite } or Tier 5 lab { lab: true, sprite }: homes.js normalizeLotHouse), else the home's own Glitch house.
 */
export function shownHouse(house, lot = null, homeStyle = 'meadow') {
  const h = normalizeHouse(house, homeStyle);
  return lotHouse(lot?.sprite, h.facingRight) || h;
}

/**
 * The rows the client offers for a style, in its order (ConfigOption.as: sorted by label,
 * case-insensitively, there being no config_option_names_sort in any house): { key, label,
 * choices } with choices the symbol names.
 */
export function houseConfigRows(id) {
  // A lot's house is one picture: no parts to change.
  if (id === LOT_HOUSE_CHASSIS) return [];
  const parts = HOUSE_ART[styleId(id)].parts;
  return [...parts].sort((a, b) => a.label.toLowerCase().localeCompare(b.label.toLowerCase())).map((p) => ({ key: p.key, label: p.label, choices: p.choices.length, symbols: p.choices }));
}

/** A style's start config as choice numbers (1-based). */
export function defaultHouseConfig(id) {
  const style = styleId(id);
  const def = HOUSE_DEFAULT_CONFIG[style];
  const out = {};
  for (const part of HOUSE_ART[style].parts) {
    const i = part.choices.indexOf(def[part.key]);
    out[part.key] = i >= 0 ? i + 1 : 1;
  }
  return out;
}

/** A full, valid config for a style: every part 1..choices, the start config filling in. */
export function normalizeHouseConfig(id, seed = {}) {
  if (id === LOT_HOUSE_CHASSIS) return isLotHouseSprite(seed?.sprite) ? { sprite: seed.sprite } : {};
  const style = styleId(id);
  const start = defaultHouseConfig(style);
  const src = seed && typeof seed === 'object' ? seed : {};
  const out = {};
  for (const part of HOUSE_ART[style].parts) {
    const v = Math.floor(Number(src[part.key]));
    out[part.key] = Number.isInteger(v) && v >= 1 && v <= part.choices.length ? v : start[part.key];
  }
  return out;
}

/**
 * A home's house: { chassis, config, facingRight }. A seed with no known chassis is a save from
 * before G796: it takes the house its home style moves to (HOUSE_FROM_HOME_STYLE), facing left.
 */
export function normalizeHouse(seed, homeStyle = 'meadow') {
  const src = seed && typeof seed === 'object' ? seed : {};
  // A lot's house is never a home's own house (a save naming one takes its style's start, as any unknown chassis).
  if (!HOUSE_STYLES[src.chassis]) {
    const chassis = HOUSE_FROM_HOME_STYLE[homeStyle] || 'cottage';
    return { chassis, config: defaultHouseConfig(chassis), facingRight: HOUSE_FACING_RIGHT };
  }
  return {
    chassis: src.chassis,
    config: normalizeHouseConfig(src.chassis, src.config),
    facingRight: src.facingRight === true,
  };
}

/** Pick a style: its start config, as the client's upgrade picker showed it (ChassisPickerUI). */
export function setHouseStyle(house, id) {
  if (!HOUSE_STYLES[id]) return { ok: false, reason: 'unknown_style' };
  house.chassis = id;
  house.config = defaultHouseConfig(id);
  return { ok: true, name: HOUSE_STYLES[id].name };
}

/** ConfiggerChoiceElementUI prev / next: one choice along, wrapping round. */
export function stepHouseConfig(id, config, key, dir) {
  const style = styleId(id);
  const part = HOUSE_ART[style].parts.find((p) => p.key === key);
  const cfg = normalizeHouseConfig(style, config);
  if (!part) return cfg;
  const max = part.choices.length;
  const next = ((cfg[key] - 1 + (dir < 0 ? -1 : 1)) % max + max) % max + 1;
  return { ...cfg, [key]: next };
}

/** ChassisManager randomHouse / the Randomize button: a random choice for every part. */
export function randomHouseConfig(id, rand = Math.random) {
  const style = styleId(id);
  const out = {};
  for (const part of HOUSE_ART[style].parts) out[part.key] = 1 + Math.floor(rand() * part.choices.length);
  return normalizeHouseConfig(style, out);
}

/** furniture_base `flip` (can_flip "1"), the Flip button beside Randomize. */
export function flipHouse(house) {
  house.facingRight = house.facingRight !== true;
  return house.facingRight;
}

/**
 * initializehead(): the house's pieces for a style, config and facing, back to front, as sprite
 * placements from the item's foot (the bottom centre of the SWF stage, where Glitch stood the
 * item: LocationItemstackView.as 853-854): { part, file, anchorX, anchorY, w, h, x, y, scaleX,
 * scaleY, depth }. Bands (the house's own shadows and dressing) have part null. Facing left
 * mirrors the whole chassis about its foot (LocationItemstackView._faceLeft).
 *
 * `flames` (idea I440, ours, Austin 2026-12-11: glow and embers): a Firebog House's branches as
 * tools/house-flames cut them, the flames taken out (`file` the cut picture) and each flame its own
 * piece just behind them ({ part: 'flame', flame: k, anchorX 0.5, anchorY 1 }: its bottom centre at
 * x, y), so js/house-flames.js can move them; drawn still they are the old picture. Only the street's
 * house asks for them: the picker, the places window, the site and every measure keep the one picture.
 */
export function composeHouse(id, config = null, facingRight = HOUSE_FACING_RIGHT, { flames = false } = {}) {
  if (id === LOT_HOUSE_CHASSIS) {
    // A lot's house: its deco, foot at its bottom middle, as the block draws it; turned round (Flip) it is mirrored.
    const art = lotHouseArt(config?.sprite);
    if (!art) return [];
    return [{ part: 'lot', file: '', url: art.url, img: art.img, anchorX: 0.5, anchorY: 1, w: art.w, h: art.h, artW: art.artW, artH: art.artH, x: 0, y: 0, scaleX: facingRight === true ? -1 : 1, scaleY: 1, depth: 0 }];
  }
  const style = styleId(id);
  const a = HOUSE_ART[style];
  const cfg = normalizeHouseConfig(style, config || {});
  const [fsx, fsy, fx, fy] = a.foot;
  const mx = facingRight === false ? -1 : 1;
  const ops = [];
  a.layers.forEach((layer, depth) => {
    const p = layer.band ? layer.art : layer.art[cfg[layer.part] - 1];
    if (!p) return;
    const [sx, sy, cx, cy] = layer.band ? [1, 1, 0, 0] : layer.m;
    const cut = flames && !layer.band ? flameCut(style, layer.part, cfg[layer.part]) : null;
    const [file, ox, oy, w, h] = cut ? cut.cut : p;
    const x = mx * (fx + fsx * cx);
    const y = fy + fsy * cy;
    const scaleX = mx * fsx * sx;
    const scaleY = fsy * sy;
    if (cut) {
      cut.flames.forEach(([ff, ax, ay, fw, fh], k) => {
        ops.push({ part: 'flame', flame: k, file: ff, anchorX: 0.5, anchorY: 1, w: fw, h: fh, x: x + scaleX * ax, y: y + scaleY * ay, scaleX, scaleY, depth });
      });
    }
    ops.push({
      part: layer.band ? null : layer.part,
      file,
      anchorX: ox / w,
      anchorY: oy / h,
      w,
      h,
      x,
      y,
      scaleX,
      scaleY,
      depth,
    });
  });
  return ops;
}

/** A part choice's cut picture and flames (js/home-house-flames.js), or null when it has none. */
function flameCut(style, part, choice) {
  const row = HOUSE_FLAMES[style];
  if (!row || row.part !== part) return null;
  const c = row.choices[choice - 1];
  return c && c.flames.length ? c : null;
}

/** One placement's box (foot-relative). */
export function opBox(op) {
  const x0 = op.x - op.anchorX * op.w * op.scaleX;
  const x1 = x0 + op.w * op.scaleX;
  const y0 = op.y - op.anchorY * op.h * op.scaleY;
  const y1 = y0 + op.h * op.scaleY;
  return { l: Math.min(x0, x1), r: Math.max(x0, x1), t: Math.min(y0, y1), b: Math.max(y0, y1) };
}

/** Bounding box of a composition (foot-relative): { l, r, t, b, w, h }. */
export function houseBounds(ops) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const op of ops) {
    const box = opBox(op);
    l = Math.min(l, box.l);
    r = Math.max(r, box.r);
    t = Math.min(t, box.t);
    b = Math.max(b, box.b);
  }
  return Number.isFinite(l) ? { l, r, t, b, w: r - l, h: b - t } : { l: 0, r: 0, t: 0, b: 0, w: 0, h: 0 };
}

/**
 * PURE (lane homethumbs1203): a house as one picture, the pieces houseThumb (js/ui/house-picker.js)
 * lays out in the places window and the site's Homes page draws for a lot (groddle-afternoon-site
 * src/HouseArt.php, from data/home-house.json that tools/house-art/site-data.mjs writes from this
 * module): the house normalized from a save's house and home style (normalizeHouse, as js/homes.js
 * keeps it), `name` its style's, `w`/`h` its bounds (houseBounds) and each piece, back to front, as
 * { file, left, top, width, height, flip } in bound units from the bounds' top left (flip: drawn
 * mirrored). Scale it by one factor to draw it at any size.
 */
export function housePicture(house, homeStyle = 'meadow') {
  const h = isLotHouse(house) ? lotHouse(house.config.sprite, house.facingRight) : normalizeHouse(house, homeStyle);
  const ops = composeHouse(h.chassis, h.config, h.facingRight);
  const b = houseBounds(ops);
  const pieces = ops.map((op) => {
    const sx = Math.abs(op.scaleX);
    // The piece's left / top: its registration point at (x, y), drawn mirrored when scaleX < 0.
    const left = op.scaleX < 0 ? op.x - (1 - op.anchorX) * op.w * sx : op.x - op.anchorX * op.w * op.scaleX;
    const top = op.y - op.anchorY * op.h * op.scaleY;
    return { file: op.file, ...(op.img ? { img: op.img } : {}), left: left - b.l, top: top - b.t, width: op.w * sx, height: op.h * Math.abs(op.scaleY), flip: op.scaleX < 0 };
  });
  return { house: h, name: houseLabel(h), w: b.w, h: b.h, pieces };
}

/** The doorway is at least this wide (the door and room to step up to it). */
export const HOUSE_DOORWAY_MIN = 100;

/**
 * Where the house meets the street, foot-relative, measured on its own art: `bounds` (the whole
 * house), `door` (the door piece's middle `x` and `top`, and the doorway `x1`..`x2`: the door's span,
 * at least HOUSE_DOORWAY_MIN wide round its middle, which the street's plants keep clear of) and
 * `sign` (the Mailbox's usual spot: just off the house's left corner).
 */
export function houseLot(id, config = null, facingRight = HOUSE_FACING_RIGHT) {
  if (id === LOT_HOUSE_CHASSIS) {
    // A lot's house: its door where its art has it (js/lot-houses.js LOT_HOUSE_DOORS).
    const art = lotHouseArt(config?.sprite);
    const bounds = houseBounds(composeHouse(id, config, facingRight));
    if (!art) return { bounds, door: { x1: -HOUSE_DOORWAY_MIN / 2, x2: HOUSE_DOORWAY_MIN / 2, x: 0, top: -150 }, sign: Math.round(bounds.l - 20) };
    const half = HOUSE_DOORWAY_MIN / 2;
    const dx = facingRight === true ? -art.door.x : art.door.x;
    const door = { x1: Math.round(Math.max(bounds.l, dx - half)), x2: Math.round(Math.min(bounds.r, dx + half)), x: dx, top: art.door.top };
    return { bounds, door, sign: Math.round(bounds.l - 20) };
  }
  const ops = composeHouse(id, config, facingRight);
  const bounds = houseBounds(ops);
  const doors = ops.filter((op) => op.part === 'door');
  const db = doors.length ? houseBounds(doors) : { l: -40, r: 40, t: -150 };
  const mid = (db.l + db.r) / 2;
  const half = Math.max(HOUSE_DOORWAY_MIN, db.r - db.l) / 2;
  const door = { x1: Math.round(Math.max(bounds.l, mid - half)), x2: Math.round(Math.min(bounds.r, mid + half)), x: Math.round(mid), top: Math.round(db.t) };
  const sign = Math.round(bounds.l - 20);
  return { bounds, door, sign };
}

/** The name the house goes by (the style's, as the catalog named it). */
export function houseLabel(house) {
  if (isLotHouse(house)) return lotHouseName(house.config.sprite);
  return HOUSE_STYLES[house?.chassis]?.name || HOUSE_STYLES.cottage.name;
}

/**
 * The house styles a home street's layout names a Quarter lot's house by (js/home-layout.js, the
 * profile's diorama; the site's src/HomeLayout.php LOT_HOUSE_STYLES holds the same names): the kind
 * of house its deco is (lotHouseName). Lane homecard (Austin 2026-12-07): the layout said only 'lot',
 * which the site refused, so a profile kept the house picked before.
 */
export const HOUSE_LAYOUT_LOT_STYLES = Object.freeze({ lot_meadow: 'Meadow House', lot_alakol: 'Alakol House', lot_ice: 'Ice House', lot_cabin: 'Log Cabin' });

/** The style a home street's layout names the house by: its chassis, or a lot's house by its kind. */
export function houseLayoutStyle(house) {
  if (!isLotHouse(house)) return house?.chassis || 'cottage';
  const name = lotHouseName(house.config.sprite);
  return Object.keys(HOUSE_LAYOUT_LOT_STYLES).find((k) => HOUSE_LAYOUT_LOT_STYLES[k] === name) || 'lot_meadow';
}

/** Ids of the house's lines on the home street (houseLines). */
export const HOUSE_LINE_PREFIX = 'home-house-';

/**
 * PURE (#790): the lines the house adds to the street it stands on, in world px with its foot at
 * (x, groundY): [{ id, x1, y1, x2, y2, pc_perm: -1, item_perm, reachOpen: true }], x1 <= x2. In Glitch the house was
 * furniture (items/furniture_chassis.js) and a style's plats went on the street with it
 * (include/furniture.js applyUpgrade 50-68): the Frog House's tongue and roof, the Creepy House's
 * stairs and porch, the Firebog House's step (y -60), porch (-135) and branches (-205 to -230), the
 * House of Whimsy's ledges, the Shipwreck's decks and the Bone Dwelling's bones
 * (items/catalog_furniture.js furniture_chassis 3334-3523, js/furniture-plats-data.js). Facing left
 * mirrors them about the foot (getPlatsAndWalls). The Groddle Cottage, Tiny Hominid House, House of
 * Orient and Tipi Tent added none; here the first three have their roof, read off its art, one line a stretch, as
 * the Quarter's painted houses do (js/house-roofs.js; ours, Austin 2026-12-30: "Can we allow folks to walk on
 * these roofs?"), for players only: a stack let go up there drops to the street. Each other keeps the source's platform_item_perm: -1, a stack let go over
 * it rests on it (walk-surface.js isItemSolid, as on any street line); 0, players only (the Frog
 * House's tongue stairs). `prefix` names the lines (a quarter lot's: quarter-feature.js).
 * #805: like a room's furniture lines (home-decor.js furniturePlatforms) they are `reachOpen`: the house
 * is a piece of furniture, and the floor test is js/reach.js's alone (Glitch's reach was distance only),
 * so a porch or branch never stands between a player and the mailbox, a yard machine or a stack.
 */
export function houseLines(house, x = 0, groundY = 0, { prefix = HOUSE_LINE_PREFIX } = {}) {
  const h = house && typeof house === 'object' ? house : { chassis: house };
  // A lot's house is a picture: its roof read off its art is its one line (#1008 / #1009, lot-houses.js
  // LOT_HOUSE_ROOFS; a pitched roof's segments since I367, LOT_HOUSE_PITCHED_ROOFS), at the size the home street
  // draws it, turned with it (Flip).
  if (h.chassis === LOT_HOUSE_CHASSIS) {
    const art = lotHouseArt(h.config?.sprite);
    if (!art) return [];
    const lines = lotHouseRoofLines(art.sprite, art.w, art.h, { x, y: groundY, mirrored: h.facingRight === true, prefix });
    // #1008 follow-up: Alakol roofs on a home street hold dropped stacks (and carry roof stacks across style changes).
    return Object.hasOwn(ALAKOL_HOUSES, art.sprite) ? lines.map((l) => ({ ...l, item_perm: -1 })) : lines;
  }
  const roofs = HOUSE_ROOFS[styleId(h.chassis)];
  if (roofs) {
    const right = h.facingRight === true;
    const pts = roofs[normalizeHouseConfig(h.chassis, h.config).roof - 1].map(([px, py]) => [Math.round((Number(x) || 0) + (right ? px : -px)), Math.round((Number(groundY) || 0) + py)]);
    if (!right) pts.reverse();
    return pts.slice(1).map(([x2, y2], i) => ({ id: `${prefix}${i}`, x1: pts[i][0], y1: pts[i][1], x2, y2, pc_perm: -1, item_perm: 0, reachOpen: true, roof: true }));
  }
  const up = HOUSE_STYLES[styleId(h.chassis)]?.upgradeId;
  const rows = up ? FURNITURE_PLATS[HOUSE_CHASSIS]?.upgrades?.[up] || [] : [];
  const dir = h.facingRight === true ? 1 : -1;
  const fx = Number(x) || 0;
  const fy = Number(groundY) || 0;
  return rows.map(([ax1, ay1, ax2, ay2, itemPerm], i) => {
    let a = { x: Math.round(fx + dir * ax1), y: Math.round(fy + ay1) };
    let b = { x: Math.round(fx + dir * ax2), y: Math.round(fy + ay2) };
    if (a.x > b.x) [a, b] = [b, a];
    return { id: `${prefix}${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: itemPerm === -1 ? -1 : 0, reachOpen: true };
  });
}

/** World px the street keeps in view over the house's top, clear of the top bar over the canvas. */
export const HOUSE_HEADROOM = 64;

/**
 * PURE (G796 follow-up, Austin 2026-11-22 "Raise it on home streets"): the least location view
 * height, in world px, that shows the whole house over the walk line. Walking on the ground the
 * camera rests at the street's bottom (movement.js cameraTargetY: the 75% anchor sits below that
 * clamp for any view of 408 or more on a street with 102 px of soil), so the view holds the soil
 * under the walk line (worldH - groundY), the house's height over its foot (measured on its art,
 * houseLot) and HOUSE_HEADROOM. js/location-view.js stageFor zooms out to this (`fitViewH`).
 */
export function houseFitViewH(id, config = null, facingRight = HOUSE_FACING_RIGHT, { groundY = 0, worldH = 0, headroom = HOUSE_HEADROOM } = {}) {
  const { bounds } = houseLot(id, config, facingRight);
  const soil = Math.max(0, (Number(worldH) || 0) - (Number(groundY) || 0));
  return Math.ceil(soil + Math.max(0, -bounds.t) + Math.max(0, Number(headroom) || 0));
}
