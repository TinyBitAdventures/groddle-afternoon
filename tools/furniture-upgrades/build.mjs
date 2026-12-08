/**
 * Furniture upgrades (register G358): the style variants each furniture class
 * could carry in the source, with their art, written as
 * public/js/furniture-upgrades-data.js.
 *
 * Source (tinyspeck/glitch-GameServerJS and glitch-items, CC0):
 * - items/catalog_furniture.js        every upgrade per class: name, swf,
 *                                     credits_cost (0 = free), subscriber_only,
 *                                     is_visible, is_new, config, plats
 * - items/furniture_*.js              can_revert_to_base (getUpgrades adds the
 *                                     plain piece as upgrade 0 when it is 1)
 * - glitch-items/furniture/<class>/<class>_<name>.swf
 *                                     the art (catalog swf URL minus its upload stamp)
 *
 * Steps (run from the spike root):
 *   node tools/furniture-upgrades/build.mjs            plan.json + the data module
 *   python3 -I tools/furniture-upgrades/render.py      renders plan.json to
 *                                                      public/assets/sprites/furniture/upgrades/
 *                                                      and records sizes in art.json
 *   node tools/furniture-upgrades/tops.mjs             the visible tops of the pieces things
 *                                                      rest on, into art.json (--check sweeps
 *                                                      that nothing set on one floats)
 *   node tools/furniture-upgrades/build.mjs            again, to pick the sizes up
 *   node tools/furniture-upgrades/build.mjs --check    exit 1 when the data module,
 *                                                      plan or art is stale or missing
 *
 * The Door (G1137): its look follows its role through the SWF's config
 * (items/furniture_door.js getDefaultUpgradeConfig / getUserConfig: door_up,
 * door_down, door_up_job; the up / down role only picks the frame inside a
 * style). Each Door style is rendered once per role (render.py `parts` swaps
 * the placed door_up, `group` crops the three alike): row.art is the style
 * building a floor (door_up_job, as the plain Door's art is) and row.doorArt
 * { up, up_job, down } the art for each role.
 *
 * Left out (written into the data module's LEFT_OUT):
 * - furniture_chassis / furniture_tower_chassis: the house itself ("Change
 *   House"), not a piece in the room.
 * - classes the remake does not place (the 2012-01 furniture_wallcabinet,
 *   _shortcabinet, _smallcabinet, _largecabinet and furniture_snap_frame).
 */

import vm from 'node:vm';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadItem } from '../../build-recipes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const AUDIT = join(process.env.HOME || '', 'Documents/glitch-audit');
const GSJS = process.env.GLITCH_GSJS || join(AUDIT, 'glitch-GameServerJS');
const ITEMS = process.env.GLITCH_ITEMS || join(AUDIT, 'glitch-items/furniture');
const OUT = join(root, 'public/js/furniture-upgrades-data.js');
const PLAN = join(here, 'plan.json');
const ART = join(here, 'art.json');
const ART_DIR = 'assets/sprites/furniture/upgrades';

/**
 * Keys rendered on a fixed crop (render.py `box`, [w, h, x, y] at zoom 3) instead of their own trim:
 * the Firebog Counter's MSAA render (issue #3, lane smooth2) trims one row taller, which would stand it
 * 1 px lower and lift the Gentle Island drinks counter off the drinks GSJS places over it
 * (tests/g892-*.test.js); its box is the earlier render's trim, so size, foot and centre stay put.
 */
export const PINNED_BOXES = Object.freeze({ 'furniture_counter/408': [676, 230, 721, 316] });

/** G1137: a Door style's art per role (getDefaultUpgradeConfig door_<direction>[_job]); '' is row.art. */
export const DOOR_ROLES = Object.freeze({ '': 'door_up_job', up: 'door_up', down: 'door_down' });

const LEFT_OUT = {
  furniture_chassis: 'The house itself (Change House), not a piece in the room.',
  furniture_tower_chassis: 'The Tower itself, not a piece in the room.',
};

export function loadCatalog() {
  const ctx = {};
  vm.runInNewContext(
    `${readFileSync(join(GSJS, 'items/catalog_furniture.js'), 'utf8')}\n` +
      'var o = { furniture: {} }; for (var k in this) if (/^add_furniture_/.test(k)) this[k].call(o); this.out = o.furniture;',
    ctx,
    { filename: 'catalog_furniture.js', timeout: 5000 },
  );
  return ctx.out;
}

function swfIndex() {
  const out = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, name.name);
      if (name.isDirectory()) walk(p);
      else if (name.name.endsWith('.swf')) out.set(name.name, p);
    }
  };
  walk(ITEMS);
  return out;
}

/** The catalog swf URL's file name without its upload stamp: 1343239350-furniture_chair_x.swf -> furniture_chair_x.swf */
function swfName(url) {
  return String(url || '').split('/').pop().replace(/^\d+-/, '');
}

/**
 * Height above the foot where tabletop decor rests on an upgraded piece: the
 * highest catalog plat that spans the piece's middle (x 0), else the highest.
 * Plats are relative to the piece's foot (applyUpgrade adds item x / y), the
 * SWF stage's bottom centre; a plat under it (a hearth: the Foresty Fireplace's
 * at y 10) is kept as a negative height, since the art reaches below that point
 * (js/home-decor.js surfaceHeight takes art.foot off).
 */
export function surfaceTop(plats) {
  const rows = Object.values(plats || {}).filter((p) => p?.start && p?.end);
  if (!rows.length) return null;
  const mid = rows.filter((p) => Math.min(p.start.x, p.end.x) <= 0 && Math.max(p.start.x, p.end.x) >= 0);
  const pick = (mid.length ? mid : rows).reduce((best, p) => {
    const y = -Math.min(p.start.y, p.end.y);
    return !best || y > best.y ? { y, len: Math.abs(p.end.x - p.start.x) } : best;
  }, null);
  return pick ? Math.round(pick.y) : null;
}

/** A plat things can be set on: platform_item_perm -1 (solid from the top for items, PlatformLine.as), or none given. */
const holdsItems = (p) => p?.start && p?.end && (p.platform_item_perm == null || Number(p.platform_item_perm) === -1);

/**
 * #792: every plat a piece holds things on, highest first: [{ x1, x2, y }] with x1 <= x2 the plat's
 * ends and y its height (the higher end), in px from the SWF stage's bottom centre (y up is
 * positive), or null with none. In Glitch a piece put all its plats in the room (include/furniture.js
 * 50-68) and a stack set down landed on the item plat under the pointer (HandOfDecorator.as
 * calculateTargetPlatformLineForRegStackFromPt), so a Fireplace held things on its mantel and on its
 * hearth, the firebox floor players walk through (platform_pc_perm 0, items/furniture_fireplace.js
 * 387: y -5); one height per piece kept only the mantel.
 */
export function surfaceFrom(plats) {
  const rows = Object.values(plats || {}).filter(holdsItems);
  if (!rows.length) return null;
  return rows
    .map((p) => ({ x1: Math.min(p.start.x, p.end.x), x2: Math.max(p.start.x, p.end.x), y: Math.round(-Math.min(p.start.y, p.end.y)) }))
    .sort((a, b) => b.y - a.y || a.x1 - b.x1);
}

/**
 * The lines a piece with more than one holds things on, as data rows [x1, x2, y]: x from the drawn
 * art's centre (less the art's cx, as tools/furniture-plats/build.mjs moves its lines), y over the
 * SWF stage's bottom centre (js/home-decor.js takes the art's foot off). null for one line or none:
 * that piece rests things on its platY alone.
 */
export function itemLines(plats, cx) {
  const rows = surfaceFrom(plats);
  if (!rows || rows.length < 2 || !Number.isFinite(cx)) return null;
  return rows.map((l) => [Math.round(l.x1 - cx), Math.round(l.x2 - cx), l.y]);
}

/**
 * The plain piece's plats: items/<class>.js getFurnitureBaseGeo ("generated by
 * the furniture plat editor"), the geo a piece with no upgrade put in the room
 * (include/furniture.js 50-68 adds them at the piece's x / y). null when the
 * class has none (the bookcase and the storage cabinets: nothing rested on them
 * in the original) or its file is missing.
 */
export function basePlats(cls, gsjs = GSJS) {
  const file = join(gsjs, 'items', `${cls}.js`);
  if (!existsSync(file)) return null;
  const src = readFileSync(file, 'utf8');
  const at = src.indexOf('function getFurnitureBaseGeo(');
  if (at < 0) return null;
  const end = src.indexOf('\n}', at);
  const ctx = {};
  vm.runInNewContext(`${src.slice(at, end + 2)}\nthis.geo = getFurnitureBaseGeo();`, ctx, { timeout: 2000 });
  return ctx.geo?.plats || null;
}

async function remakeClasses() {
  const mod = await import(join(root, 'public/js/homes-catalog.js'));
  return mod.FURNITURE_CATALOG;
}

export async function build() {
  const catalog = loadCatalog();
  const remake = await remakeClasses();
  const swfs = swfIndex();
  const art = existsSync(ART) ? JSON.parse(readFileSync(ART, 'utf8')) : {};
  const plan = {};
  const classes = {};
  const counts = { classes: 0, upgrades: 0, free: 0, paid: 0, hidden: 0, withArt: 0 };
  const missingArt = [];
  const leftOut = {};
  for (const [cls, ups] of Object.entries(catalog)) {
    if (!Object.keys(ups).length) continue;
    if (LEFT_OUT[cls]) {
      leftOut[cls] = { upgrades: Object.keys(ups).length, why: LEFT_OUT[cls] };
      continue;
    }
    if (!remake[cls]) {
      leftOut[cls] = { upgrades: Object.keys(ups).length, why: 'The remake does not place this class.' };
      continue;
    }
    const item = loadItem(cls, GSJS);
    const canRevert = String(item?.classProps?.can_revert_to_base ?? '0') === '1';
    const rows = {};
    const plainPlats = basePlats(cls, GSJS);
    for (const id of Object.keys(ups).sort((a, b) => Number(a) - Number(b))) {
      const u = ups[id];
      const key = `${cls}/${id}`;
      const swf = swfs.get(swfName(u.swf));
      const door = cls === 'furniture_door';
      if (swf && !door) plan[key] = { swf: swf.replace(process.env.HOME, '~'), ...(PINNED_BOXES[key] ? { box: PINNED_BOXES[key] } : {}) };
      if (swf && door) {
        for (const [role, part] of Object.entries(DOOR_ROLES)) {
          plan[role ? `${key}_${role}` : key] = { swf: swf.replace(process.env.HOME, '~'), group: key, ...(part === 'door_up' ? {} : { parts: { door_up: part } }) };
        }
      }
      const a = art[key];
      const row = {
        name: u.name,
        credits: Number(u.credits_cost) || 0,
        visible: Boolean(u.is_visible),
      };
      if (u.subscriber_only) row.subscriberOnly = true;
      if (u.is_new) row.isNew = true;
      const surface = surfaceTop(u.plats);
      if (surface != null) row.platY = surface;
      // include/furniture.js getPlatsAndWalls: an upgrade with plats or walls uses its own, else the plain piece's.
      const lines = a && swf ? itemLines(u.plats || u.walls ? u.plats : plainPlats, a.cx) : null;
      if (lines) row.itemLines = lines;
      if (a && swf) {
        // G448: rendered at 3x (tools/furniture-upgrades/render.py ZOOM).
        row.art = { path: `${ART_DIR}/${cls}/${id}@3x.webp`, w: a.w, h: a.h, ...(Number.isFinite(a.foot) ? { foot: a.foot } : {}), ...(Number.isFinite(a.top) ? { top: a.top } : {}) };
        // #1060 (Austin 2026-12-08): a two-frame lamp's lit placed frame, laid on the unlit art's body.
        if (a.lit) row.art.lit = { path: `${ART_DIR}/${cls}/${id}-lit@3x.webp`, w: a.lit.w, h: a.lit.h, x: a.lit.x, y: a.lit.y, ...(a.lit.scale ? { scale: a.lit.scale } : {}) };
        if (door) {
          const roles = Object.keys(DOOR_ROLES).filter(Boolean);
          if (roles.every((role) => art[`${key}_${role}`])) {
            row.doorArt = { up_job: row.art.path };
            for (const role of roles) row.doorArt[role] = `${ART_DIR}/${cls}/${id}_${role}@3x.webp`;
          } else delete row.art;
        }
      }
      if (row.art) {
        counts.withArt += 1;
      } else {
        missingArt.push({ key, swf: swfName(u.swf), why: swf ? 'not rendered yet' : 'no SWF in glitch-items' });
      }
      rows[id] = row;
      counts.upgrades += 1;
      if (row.credits) counts.paid += 1;
      else counts.free += 1;
      if (!row.visible) counts.hidden += 1;
    }
    classes[cls] = { canRevert, upgrades: rows };
    counts.classes += 1;
  }
  return { classes, plan, counts, missingArt, leftOut };
}

function render({ classes, counts, missingArt, leftOut }) {
  const json = (v) => JSON.stringify(v, null, 1);
  return `/**
 * Generated by tools/furniture-upgrades/build.mjs from glitch-GameServerJS
 * items/catalog_furniture.js and the glitch-items furniture SWFs (CC0). Do not
 * edit by hand.
 *
 * FURNITURE_UPGRADES[class] = { canRevert, upgrades: { [upgrade_id]: row } }
 *   row.name / credits (0 = free) / visible / subscriberOnly / isNew are the
 *   catalog's name, credits_cost, is_visible, subscriber_only, is_new;
 *   row.platY is the highest catalog plat over the piece's middle (where
 *   tabletop decor rests, measured from the SWF stage's bottom centre);
 *   row.itemLines, on a piece with more than one plat things are set on (#792:
 *   a Fireplace's mantel and hearth), every such plat as [x1, x2, y], x from
 *   the drawn art's centre and y over the stage's bottom centre; row.art
 *   the rendered frame ({ path, w, h } at 1x, and foot: how far the art's bottom
 *   sits above that point, tools/furniture-upgrades/render.py --feet; top, on a
 *   piece things rest on: its visible top over the middle, px from the art's top
 *   edge, tools/furniture-upgrades/tops.mjs; lit, on a two-frame lamp: its lit placed
 *   frame { path, w, h, x, y[, scale] }, x and y its top-left from the art's top-left (scale: how much
 *   larger a room draws the art, the Rook Claw Ceiling Lamp's half-size iconic picture), which a room draws in
 *   place of the art while the pack, the shop and the encyclopedia keep the unlit picture). A Door style's row.doorArt is its
 *   art per role ({ up, up_job, down }, cropped alike; row.art is up_job).
 */

export const FURNITURE_UPGRADES = Object.freeze(${json(classes)});

export const FURNITURE_UPGRADE_COUNTS = Object.freeze(${json(counts)});

/** Upgrades with no art (blocked), by "<class>/<id>". */
export const FURNITURE_UPGRADES_MISSING_ART = Object.freeze(${json(missingArt)});

/** Classes whose upgrades the remake does not offer, and why. */
export const FURNITURE_UPGRADES_LEFT_OUT = Object.freeze(${json(leftOut)});
`;
}

async function main() {
  const check = process.argv.includes('--check');
  if (!existsSync(GSJS) || !existsSync(ITEMS)) {
    console.log(`skip: ${existsSync(GSJS) ? ITEMS : GSJS} not found`);
    return;
  }
  const result = await build();
  const text = render(result);
  const planText = `${JSON.stringify(result.plan, null, 1)}\n`;
  if (check) {
    const problems = [];
    if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) problems.push(`${relative(root, OUT)} is stale: run node tools/furniture-upgrades/build.mjs`);
    if (!existsSync(PLAN) || readFileSync(PLAN, 'utf8') !== planText) problems.push(`${relative(root, PLAN)} is stale`);
    for (const [cls, c] of Object.entries(result.classes)) {
      for (const [id, row] of Object.entries(c.upgrades)) {
        if (row.art && !existsSync(join(root, 'public', row.art.path))) problems.push(`missing ${row.art.path}`);
        if (row.art?.lit && !existsSync(join(root, 'public', row.art.lit.path))) problems.push(`missing ${row.art.lit.path}`);
        for (const path of Object.values(row.doorArt || {})) if (!existsSync(join(root, 'public', path))) problems.push(`missing ${path}`);
        if (!row.art && result.plan[`${cls}/${id}`]) problems.push(`${cls}/${id} has a SWF but no art: run render.py`);
      }
    }
    if (problems.length) {
      console.error(problems.slice(0, 20).join('\n'));
      process.exit(1);
    }
    console.log(`ok: ${result.counts.upgrades} upgrades in ${result.counts.classes} classes, ${result.counts.withArt} with art`);
    return;
  }
  writeFileSync(PLAN, planText);
  writeFileSync(OUT, text);
  console.log(JSON.stringify(result.counts), `missing art ${result.missingArt.length}`, `left out ${Object.keys(result.leftOut).join(', ')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
