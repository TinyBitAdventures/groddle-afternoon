#!/usr/bin/env node
/**
 * Vector Glitch avatar data and the default look's sheets, from Tiny Speck's
 * CC0 glitch-avatars SWFs (base_avatar/Avatar.swf + vanity/wardrobe parts,
 * plus the missing containers from base_avatar/Avatar2011.fla).
 *
 *   node tools/avatar-compositor/build.mjs data     # rig, articles, catalog -> public/assets/avatar/
 *   node tools/avatar-compositor/build.mjs render   # default look -> assets/sprites/avatar/vector/ (+ @3x)
 *   node tools/avatar-compositor/build.mjs score    # pose alignment vs the 62d8dab1 reference (research, not shipped)
 *   node tools/avatar-compositor/build.mjs all
 *   node tools/avatar-compositor/build.mjs data --only hair/hair_20101116B,hat/tiara   # just those articles
 *
 * data: Avatar.swf's avatarContainer (sprite 409) is flattened at every swf
 * frame the game's sheets use (js/avatar-anims.js SHEET_FRAMES); each
 * container keeps its per-frame matrix, so an article part placed in it
 * follows the limb exactly as AvatarSwf.addArticlePartToContainer did. The
 * 17 article containers that SWF lacks (coat sleeves and shoulders, front and
 * back hair locks, headdresses, tails) come from Avatar2011.fla (xfl.mjs). Each
 * catalog article (tools/avatar-compositor/catalog.json) is flattened the
 * same way (face parts animate on the same frame numbers). Shapes come from
 * FFDec's SVG export. Colours: GSJS default colours per article and the
 * skin/hair palettes (data_avatar_colors), applied as the client's colour
 * matrices.
 *
 * render/score run js/avatar-compositor.js in Chromium (Playwright) against
 * a local static server, so the shipped files come from the same code the
 * character builder uses at runtime.
 *
 * Options: --work <dir> (FFDec cache; default $TMPDIR/avatar-compositor)
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { readSwf } from './swf.mjs';
import { writeLosslessWebp } from '../webp-lossless.mjs';
import { exportMorphShapes, exportShapes, morphShapeAt } from './shapes.mjs';
import { buildRig, flattenPart, morphOfShapeId, nodeContent, shapeIds } from './rig.mjs';
import { mergeContainers, readAvatarFla, validateAgainstSwf } from './xfl.mjs';
import { loadGsjsAvatarData, loadHatHairMap } from './gsjs.mjs';
import { ARTICLE_LABELS } from './labels.mjs';
import { addSeen } from './slot-share.mjs';
import { addGlasses } from '../glasses/build.mjs';
import { addLines } from '../face-lines/build.mjs';
import { addHeadphones } from '../headphones/build.mjs';
import { addBracelets } from '../bracelets/build.mjs';
import { ARTICLE_CONTAINERS, SLOT_PARTS } from '../../public/js/avatar-rig.js?v=c3559f28';
import { CORE_FRAMES, IDLE_FRAMES } from '../../public/js/avatar-anims.js?v=67a1e88f';

/** The pose sheets (ours) have no Glitch reference sheet to score against. */
const POSE_SCORE_KIND = 'ours: posed from the rig (js/avatar-poses.js), no reference';
import { COLOR_FIELDS, expandCatalog, resolveLook } from '../../public/js/avatar-looks.js?v=e43f1b38';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const PUBLIC = join(ROOT, 'public');
const OUT = join(PUBLIC, 'assets/avatar');
const SHEETS_OUT = join(PUBLIC, 'assets/sprites/avatar/vector');
const AVATARS = join(os.homedir(), 'Documents/glitch-audit/glitch-avatars');
const CLIENT = join(os.homedir(), 'Documents/glitch-audit/glitch-client');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const WORK = resolve(opt('work', join(os.tmpdir(), 'avatar-compositor')));
const cmd = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1]?.startsWith('--') !== true) || 'all';

/**
 * Every swf frame a sheet holds: the core sheets' frames (sorted), then the
 * idle sheets' own. The data is built over all of them and split at
 * CORE_FRAMES.length: base.json / <article>.json hold the core frames that
 * every look loads, base.idle.json / <article>.idle.json the idle and sleepy
 * frames a look loads only when its avatar first idles (js/avatar-rig.js
 * mergeIdleRig / mergeIdleArticle put them back together).
 */
export const RIG_FRAMES = [...CORE_FRAMES, ...IDLE_FRAMES];
const NC = CORE_FRAMES.length;

const LEG_CONTAINERS = ['sideLegLowerCloseContainer_mc', 'sideLegLowerOffsideContainer_mc', 'backLegLowerLeftNakedContainer_mc', 'backLegLowerRightNakedContainer_mc'];

function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data)}\n`);
  return statSync(file).size;
}

/** FFDec work dir per SWF (shapes cached by file name + size). */
function workFor(swf) {
  const dir = join(WORK, `${basename(swf, '.swf')}-${statSync(swf).size}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function writeBitmaps(bitmaps, ids, prefix) {
  const out = {};
  for (const id of ids) {
    const png = bitmaps.get(id);
    if (!png) continue;
    const file = `textures/${prefix}-${id}.webp`;
    mkdirSync(join(OUT, 'textures'), { recursive: true });
    writeLosslessWebp(join(OUT, file), png);
    out[id] = file;
  }
  return out;
}

/**
 * Outlines for the shape ids an op list uses: SWF shapes from FFDec's shape
 * export, morph draw ids (rig.mjs morphShapeId) interpolated at their ratio
 * from its morph export (run only for SWFs that place a morph).
 */
function outlinesFor(file, swf, ids, allShapes) {
  const ordered = [...ids].sort((a, b) => a - b);
  const morphs = ordered.some((id) => morphOfShapeId(id)) ? exportMorphShapes(file, workFor(file)) : null;
  const shapes = {};
  for (const id of ordered) {
    const mo = morphOfShapeId(id);
    if (!mo) { shapes[id] = allShapes.get(id); continue; }
    const paths = morphs.get(mo.id);
    if (!paths) throw new Error(`${basename(file)}: no FFDec export for morph shape ${mo.id}`);
    shapes[id] = morphShapeAt(paths, mo.ratio, swf.morphBounds.get(mo.id));
  }
  return shapes;
}

function bitmapIdsOf(shapes) {
  const ids = new Set();
  for (const sh of Object.values(shapes)) for (const p of sh.p) if (p.f && p.f.t === 'b') ids.add(p.f.id);
  return ids;
}

// ---------------------------------------------------------------------------
// data
// ---------------------------------------------------------------------------

/**
 * Article containers the public Avatar.swf lacks (coat sleeves and
 * shoulders, front/back hair, headdresses, tails), merged in from
 * Avatar2011.fla's avatarContainer after its shared containers are checked
 * against the SWF at every sheet frame (xfl.mjs).
 */
function recoverContainers(swf, rootId) {
  const fla = join(AVATARS, 'base_avatar/Avatar2011.fla');
  const root = swf.sprites.get(rootId);
  const inSwf = new Set([...swf.sprites.values()].flatMap((t) => t.frames.flat()).filter((op) => op.name).map((op) => op.name));
  const absent = ARTICLE_CONTAINERS.filter((c) => !inSwf.has(c));
  if (!existsSync(fla)) {
    console.warn(`no ${fla}: ${absent.length} containers stay empty (git sparse-checkout add /base_avatar/Avatar2011.fla)`);
    return null;
  }
  const symbol = readAvatarFla(fla);
  const check = validateAgainstSwf(symbol, root, RIG_FRAMES);
  if (check.compared < 10000 || check.maxPx > 0.25 || check.maxM > 0.01 || check.alphaMismatches) {
    throw new Error(`Avatar2011.fla does not reproduce Avatar.swf: ${JSON.stringify(check)}`);
  }
  const inFla = new Set(symbol.layers.flatMap((l) => l.frames.flatMap((f) => f.els.map((e) => e.name))));
  const names = absent.filter((c) => inFla.has(c));
  const { timeline, depths } = mergeContainers(swf, rootId, symbol, names);
  swf.sprites.set(rootId, timeline);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  console.log(`Avatar2011.fla: ${names.length} containers merged; shared containers within ${r3(check.maxPx)} px over ${check.compared} placements; still missing: ${absent.filter((c) => !inFla.has(c)).join(', ') || 'none'}`);
  return {
    source: 'glitch-avatars/base_avatar/Avatar2011.fla (CC0), LIBRARY/~containers/avatarContainer.xml',
    containers: Object.fromEntries(Object.entries(depths).sort((a, b) => a[1] - b[1])),
    missing: absent.filter((c) => !inFla.has(c)),
    check: { placements: check.compared, maxPx: r3(check.maxPx), maxMatrix: Math.round(check.maxM * 1e4) / 1e4 },
  };
}

function buildBase() {
  const file = join(AVATARS, 'base_avatar/Avatar.swf');
  const swf = readSwf(file);
  const rootId = swf.classes.get('avatarContainer');
  const recovered = recoverContainers(swf, rootId);
  const rig = buildRig(swf, rootId, RIG_FRAMES, ARTICLE_CONTAINERS, LEG_CONTAINERS);
  const { shapes: allShapes, bitmaps } = exportShapes(file, workFor(file), swf.shapeBounds);
  const nodes = rig.nodes.map((n) => {
    const { ops } = nodeContent(swf, rootId, n);
    return { name: n.name, ops };
  });
  // The eye/mouth mask is a fresh sideSkull at skull.x/y: the skull node's
  // own matrix must be a pure translation for the node world matrix to match.
  const ids = new Set();
  for (const n of nodes) shapeIds(n.ops, ids);
  for (const rows of rig.table) for (const r of rows) if (r.s !== undefined) ids.add(r.s);
  const shapes = outlinesFor(file, swf, ids, allShapes);
  const bmp = writeBitmaps(bitmaps, bitmapIdsOf(shapes), 'base');
  const packed = packTable(rig);
  // Shapes the core frames draw (their rows' nodes) stay in base.json.
  const coreIds = new Set();
  for (const rows of rig.table.slice(0, NC)) for (const r of rows) {
    if (r.n !== undefined) shapeIds(nodes[r.n].ops, coreIds);
    if (r.s !== undefined) coreIds.add(r.s);
  }
  const [coreShapes, idleShapes] = splitShapes(shapes, coreIds);
  const data = {
    source: 'glitch-avatars/base_avatar/Avatar.swf (CC0), sprite avatarContainer',
    recovered,
    frames: CORE_FRAMES,
    nodes,
    slots: packed.slots,
    table: packed.table.slice(0, NC),
    head: packed.head.slice(0, NC),
    containers: packed.containers.slice(0, NC),
    shapes: coreShapes,
    bitmaps: pickBitmaps(bmp, coreShapes),
  };
  const idle = {
    frames: IDLE_FRAMES,
    table: packed.table.slice(NC),
    head: packed.head.slice(NC),
    containers: packed.containers.slice(NC),
    shapes: idleShapes,
    bitmaps: pickBitmaps(bmp, idleShapes, data.bitmaps),
  };
  const bytes = writeJson(join(OUT, 'base.json'), data);
  const idleBytes = writeJson(join(OUT, 'base.idle.json'), idle);
  console.log(`base.json: ${nodes.length} body parts, ${Object.keys(coreShapes).length} shapes, ${NC} frames, ${(bytes / 1024).toFixed(0)} KB; base.idle.json: ${IDLE_FRAMES.length} frames, ${Object.keys(idleShapes).length} more shapes, ${(idleBytes / 1024).toFixed(0)} KB`);
  return { swf, data };
}

/** Shapes split into [those in `ids`, the rest]. */
function splitShapes(shapes, ids) {
  const a = {};
  const b = {};
  for (const [id, sh] of Object.entries(shapes)) (ids.has(Number(id)) ? a : b)[id] = sh;
  return [a, b];
}

/** The bitmap files `shapes` fill with, less any `already` listed. */
function pickBitmaps(bmp, shapes, already = {}) {
  const ids = bitmapIdsOf(shapes);
  return Object.fromEntries(Object.entries(bmp).filter(([id]) => ids.has(Number(id)) && !already[id]));
}

/**
 * An article part flattened over RIG_FRAMES, split at the core frames:
 * core { frames: 0 | [variant per core frame], variants } with only the
 * variants core frames use (renumbered), idle { frames: [index into core
 * variants + extra], variants: extra } or null when the idle frames add
 * nothing and reuse variant 0 of a static part.
 */
function splitPart(flat) {
  const all = flat.frames === 0 ? RIG_FRAMES.map(() => 0) : flat.frames;
  const order = [];
  const remap = new Map();
  const take = (v) => {
    if (!remap.has(v)) { remap.set(v, order.length); order.push(v); }
    return remap.get(v);
  };
  const core = all.slice(0, NC).map(take);
  const coreCount = order.length;
  const idle = all.slice(NC).map(take);
  const variants = order.map((v) => flat.variants[v]);
  return {
    core: { frames: core.every((v) => v === 0) ? 0 : core, variants: variants.slice(0, coreCount) },
    idle: { frames: idle.every((v) => v === 0) ? 0 : idle, variants: variants.slice(coreCount) },
  };
}

/**
 * Compact frame table (js/avatar-rig.js expandRig reads it): each row is
 * [ref, a, b, c, d, tx, ty, alpha?] where ref >= 0 is a body-part node and
 * ref < 0 is slot -(ref + 1); face slots move in the head container's
 * space, kept once per frame in `head`.
 */
function packTable(rig) {
  const slots = [];
  const slotIndex = new Map();
  const head = [];
  const table = rig.table.map((rows, f) => rows.map((r) => {
    let ref;
    if (r.slot) {
      if (!slotIndex.has(r.slot)) { slotIndex.set(r.slot, slots.length); slots.push(r.slot); }
      ref = -(slotIndex.get(r.slot) + 1);
      if (r.pm) {
        if (head[f] && head[f].join() !== r.pm.join()) throw new Error(`frame ${rig.frames?.[f]}: face slots in different parents`);
        head[f] = r.pm;
      }
    } else if (r.n !== undefined) ref = r.n;
    else throw new Error('loose shape in the rig table');
    const row = [ref, ...r.m];
    if (r.a !== undefined && r.a < 1) row.push(r.a);
    return row;
  }));
  return { slots, table, head, containers: rig.containers };
}

/** Article SWF for a catalog entry. */
/** Face and hair types: SWFs under vanity/, coloured by the look's palettes, no colourways. */
const FACE_DIRS = Object.freeze({ eyes: 'vanity/eyes', mouth: 'vanity/mouth', nose: 'vanity/nose', ears: 'vanity/ears', hair: 'vanity/hair' });

function articleSwf(type, name, asset) {
  const dirs = FACE_DIRS;
  const rel = asset ? (dirs[type] ? `vanity/${asset}` : `wardrobe/${asset}`) : `${dirs[type] || `wardrobe/${type}`}/${name}.swf`;
  const file = join(AVATARS, rel);
  if (!existsSync(file)) throw new Error(`no SWF for ${type}/${name} (${rel})`);
  return file;
}

function buildArticle(type, name, gsjsEntry) {
  const file = articleSwf(type, name, gsjsEntry?.asset);
  const swf = readSwf(file);
  const partNames = [...new Set(Object.entries(SLOT_PARTS).filter(([t]) => t === type || (type === 'shoes' && t === 'boots')).flatMap(([, l]) => l.map(([p]) => p)))];
  if (type === 'hat') partNames.push('sideHatHairMask', 'backHatHairMask');
  const parts = {};
  const ids = new Set();
  // Manifest `partsFrom` { part: swfClass }: a SWF that exports a part under a
  // sibling slot's class (skirt/glitchfashionShirt.swf names its back sleeves
  // backCoatSleeve*; the coat and shirt sleeve containers share one
  // registration in Avatar2011.fla's guide layers).
  const from = gsjsEntry?.partsFrom || {};
  for (const [part, cls] of Object.entries(from)) {
    if (!partNames.includes(part)) throw new Error(`${type}/${name}: partsFrom ${part} is not a ${type} part`);
    if (!swf.classes.has(cls)) throw new Error(`${type}/${name}: partsFrom ${part} <- ${cls}, which ${basename(file)} does not export`);
  }
  for (const part of partNames) {
    const id = swf.classes.get(from[part] || part);
    if (id === undefined || !swf.sprites.has(id)) continue;
    const flat = flattenPart(swf, id, RIG_FRAMES);
    if (!flat.variants.some((v) => v.length)) continue;
    parts[part] = flat;
    for (const v of flat.variants) shapeIds(v, ids);
  }
  const { shapes: allShapes, bitmaps } = exportShapes(file, workFor(file), swf.shapeBounds);
  const shapes = outlinesFor(file, swf, ids, allShapes);
  const bmp = writeBitmaps(bitmaps, bitmapIdsOf(shapes), `${type}-${name}`);
  const groups = new Set();
  const collect = (ops) => { for (const o of ops) { if (o.g) o.g.forEach((g) => groups.add(g)); if (o.ops) collect(o.ops); if (o.clip) collect(o.clip); } };
  for (const p of Object.values(parts)) p.variants.forEach(collect);
  // Split at the core frames (RIG_FRAMES): <name>.json and <name>.idle.json.
  const coreParts = {};
  const idleParts = {};
  const coreIds = new Set();
  for (const [part, flat] of Object.entries(parts)) {
    const { core, idle } = splitPart(flat);
    coreParts[part] = core;
    for (const v of core.variants) shapeIds(v, coreIds);
    if (idle.frames !== 0 || idle.variants.length) idleParts[part] = idle;
  }
  const [coreShapes, idleShapes] = splitShapes(shapes, coreIds);
  const data = { name, type, source: `glitch-avatars/${relative(AVATARS, file)} (CC0)`, parts: coreParts, groups: [...groups].sort(), shapes: coreShapes, bitmaps: pickBitmaps(bmp, coreShapes) };
  const idle = { parts: idleParts, shapes: idleShapes, bitmaps: pickBitmaps(bmp, idleShapes, data.bitmaps) };
  const bytes = writeJson(join(OUT, 'articles', type, `${name}.json`), data);
  const idleBytes = writeJson(join(OUT, 'articles', type, `${name}.idle.json`), idle);
  return { data: { ...data, parts }, bytes: bytes + idleBytes, coreBytes: bytes, idleBytes };
}

/**
 * only: Set of 'type/name' to rebuild in place (base.json and every other
 * article stay as they are; catalog.json is rewritten from the manifest,
 * reading the untouched articles' parts and groups from their JSON).
 */
function buildData({ only = null } = {}) {
  const gs = loadGsjsAvatarData();
  const hatHair = loadHatHairMap(join(CLIENT, 'com/tinyspeck/core/data/AvatarSwfParticulars.as'));
  const manifest = JSON.parse(readFileSync(join(HERE, 'catalog.json'), 'utf8'));
  if (!only) {
    rmSync(join(OUT, 'articles'), { recursive: true, force: true });
    rmSync(join(OUT, 'textures'), { recursive: true, force: true });
    buildBase();
  }
  const pending = new Set(only || []);
  const labelled = new Set();
  // GSJS articles by slot and class: one class name can be two articles
  // (chaulkywhite_coatshirtvest is a shirt and a coat, two SWFs).
  const byClass = new Map();
  const variantsOf = new Map();
  for (const [id, c] of Object.entries(gs.clothing)) {
    const key = `${c.slot}/${c.article_class_name}`;
    if (!byClass.has(key)) byClass.set(key, { id, ...c });
    if (!variantsOf.has(key)) variantsOf.set(key, []);
    variantsOf.get(key).push({ id: Number(id), colors: c.colors || {} });
  }
  for (const [id, c] of Object.entries(gs.faces)) {
    const key = `${c.slot}/${c.article_class_name}`;
    if (!byClass.has(key)) byClass.set(key, { id, ...c });
  }
  const catalog = { source: 'glitch-avatars + glitch-GameServerJS (CC0)', types: {}, hatHair: {}, palettes: {}, defaultLook: manifest.defaultLook, looks: manifest.looks || {} };
  let total = 0;
  let idleTotal = 0;
  for (const [type, entries] of Object.entries(manifest.articles)) {
    catalog.types[type] = [];
    for (const [index, e] of entries.entries()) {
      const name = typeof e === 'string' ? e : e.name;
      // `class`: the GSJS article_class_name when the catalog name differs (a class worn in two slots).
      const cls = (typeof e === 'object' && e.class) || name;
      const g = byClass.get(`${type}/${cls}`);
      // Articles GSJS never listed (manifest `ownColours`): `asset` names the
      // SWF under wardrobe/ or vanity/ when it sits in another type's folder;
      // a wardrobe article's one colourway is the SWF's own fills (hair and
      // face parts take the look's palette colours as usual). Appended to
      // their type's list, so no GSJS article's colourway indices move.
      const own = typeof e === 'object' && e.ownColours;
      // Greyscale masters (manifest `reimagined`): SWFs GSJS never listed
      // whose fills are grey, so they need colourways. They borrow a
      // sibling GSJS article's (`borrowedColours: 'type/class'`, slots
      // remapped by `colourMap`, missing slots filled by `fill`) or carry
      // designed ones (`colourways`). Row G52: invented pairings, so the
      // catalog marks them reimagined and the builder says so.
      const reim = typeof e === 'object' && e.reimagined;
      if ((own || reim) && g) throw new Error(`${type}/${name}: ${own ? 'ownColours' : 'reimagined'}, but GSJS lists it`);
      if (own && reim) throw new Error(`${type}/${name}: ownColours and reimagined`);
      const src = g || ((own || reim) && (e.asset || e.partsFrom) ? { asset: e.asset, partsFrom: e.partsFrom } : undefined);
      const key = `${type}/${name}`;
      let data;
      if (only && !only.has(key)) {
        // Untouched: the catalog needs only its parts and groups.
        data = JSON.parse(readFileSync(join(OUT, 'articles', type, `${name}.json`), 'utf8'));
      } else {
        pending.delete(key);
        if (only) clearTextures(type, name);
        let bytes;
        let idleBytes;
        ({ data, bytes, idleBytes } = buildArticle(type, name, src));
        total += bytes;
        idleTotal += idleBytes;
        console.log(`  ${type}/${name}: ${Object.keys(data.parts).length} parts, groups ${data.groups.join(',') || '-'}, ${(bytes / 1024).toFixed(0)} KB`);
      }
      // Builder label: the manifest's, else labels.mjs (friendly names, source vs ours), else words from the class name.
      const named = ARTICLE_LABELS.get(key);
      if (named) labelled.add(key);
      const item = { name, label: e.label || named?.label || labelOf(cls, type, index), parts: Object.keys(data.parts), groups: data.groups };
      if (g?.id) item.gsjsId = Number(g.id);
      // Every GSJS colourway of the article (data_clothing has one id per colourway).
      const variants = variantsOf.get(`${type}/${cls}`);
      if (variants?.length) item.variants = variants.sort((a, b) => a.id - b.id).map((v) => ({ id: v.id, colors: packColors(v.colors) }));
      else if (own && !(type in FACE_DIRS)) item.variants = [{ colors: {} }];
      else if (reim) Object.assign(item, reimaginedColours(key, e, data.groups, variantsOf));
      if (own || reim) item.swfOnly = true;
      catalog.types[type].push(item);
      if (type === 'hat' && hatHair[name]) catalog.hatHair[name] = hatHair[name];
    }
  }
  // I807 (ours, Austin 2026-12-28): Glitch hid all hair under a Party Hat. Its cone stands on top of the head, so every style
  // shows but Tied hive, which is tall enough to swallow it (all 46 looked at under it).
  catalog.hatHair.party_hat = catalog.types.hair.map((h) => h.name).filter((n) => n !== 'tiedHive');
  if (pending.size) throw new Error(`--only: not in the manifest: ${[...pending].join(', ')}`);
  const unused = [...ARTICLE_LABELS.keys()].filter((k) => !labelled.has(k));
  if (unused.length) throw new Error(`labels.mjs: not in the manifest: ${unused.join(', ')}`);
  // A reimagined article names its colour source in the builder's words.
  for (const list of Object.values(catalog.types)) {
    for (const item of list) {
      if (!item.borrowedColours) continue;
      const [t, n] = item.borrowedColours.split('/');
      const sib = catalog.types[t]?.find((i) => i.name === n);
      if (!sib) throw new Error(`${item.name}: borrowedColours ${item.borrowedColours} is not in the catalog`);
      item.borrowedLabel = sib.label;
    }
  }
  for (const slot of ['skin', 'hair']) {
    catalog.palettes[slot] = Object.entries(gs.colors)
      .filter(([, c]) => c.slot === slot)
      .map(([id, c]) => ({ id: Number(id), color: String(c.color).toLowerCase(), colors: packColors(c.colors) }));
  }
  catalog.defaults = gs.defaults;
  const bytes = writeJson(join(OUT, 'catalog.json'), addSeen(addHeadphones(addLines(addBracelets(addGlasses(catalog, OUT), OUT), OUT), OUT)));
  console.log(`articles: ${(total / 1024).toFixed(0)} KB (idle files ${(idleTotal / 1024).toFixed(0)} KB); catalog.json ${(bytes / 1024).toFixed(0)} KB`);
}

/**
 * Colourways for a reimagined greyscale master (manifest entry e):
 *   borrowedColours: 'type/class'  a GSJS article; its colourways in id order
 *   pick: [gsjs ids]               only these of the sibling's colourways
 *   colourMap: { color_N: 'color_M' | null }  this master's slot <- the sibling's
 *                                  slot (null keeps the SWF's grey); unmapped slots keep their name
 *   fill: { color_N: 'color_M' | filter | null }  when a sibling colourway lacks
 *                                  the slot: its own color_M, a fixed filter, or grey
 *   colourways: [{ color_N: filter }]  designed instead (no sibling fits)
 * A filter is a GSJS colour object or its packed string (packColors). A
 * borrowed tintAmount 0 is kept: GSJS uses it to leave a slot's own fills.
 * Every other slot the master draws must receive a colour, or the build stops.
 * Returns the catalog fields: variants ({ from: gsjs id, colors }), reimagined,
 * borrowedColours or designedColours.
 */
function reimaginedColours(key, e, groups, variantsOf) {
  const unpack = (c) => (typeof c === 'string' ? Object.fromEntries(COLOR_FIELDS.map((f, i) => [f, c.split(' ')[i] ?? ''])) : c);
  const slots = groups.filter((g) => /^color_\d+$/.test(g));
  const grey = new Set([...Object.entries(e.colourMap || {}), ...Object.entries(e.fill || {})].filter(([, v]) => v === null).map(([k]) => k));
  const check = (colors, what) => {
    const missing = slots.filter((s) => !colors[s] && !grey.has(s));
    if (missing.length) throw new Error(`${key}: ${what} leaves ${missing.join(', ')} grey`);
    return packColors(colors);
  };
  if (e.colourways) {
    if (e.borrowedColours) throw new Error(`${key}: borrowedColours and colourways`);
    return { reimagined: true, designedColours: true, variants: e.colourways.map((cw, i) => ({ colors: check(Object.fromEntries(Object.entries(cw).map(([k, v]) => [k, unpack(v)])), `colourway ${i + 1}`) })) };
  }
  const list = variantsOf.get(e.borrowedColours);
  if (!list?.length) throw new Error(`${key}: borrowedColours ${e.borrowedColours} has no GSJS colourways`);
  const picked = [...list].sort((a, b) => a.id - b.id).filter((v) => !e.pick || e.pick.includes(v.id));
  if (e.pick && picked.length !== e.pick.length) throw new Error(`${key}: pick ${e.pick} not all in ${e.borrowedColours}`);
  const isSlot = (v) => typeof v === 'string' && /^color_\d+$/.test(v);
  const variants = picked.map((v) => {
    const colors = {};
    for (const s of slots) {
      const from = e.colourMap && s in e.colourMap ? e.colourMap[s] : s;
      if (from === null) continue;
      let c = v.colors[from];
      if (!c && e.fill?.[s]) c = isSlot(e.fill[s]) ? v.colors[e.fill[s]] : unpack(e.fill[s]);
      if (c) colors[s] = c;
    }
    return { from: v.id, colors: check(colors, `${e.borrowedColours} ${v.id}`) };
  });
  return { reimagined: true, borrowedColours: e.borrowedColours, variants };
}

/** An article's bitmap textures (writeBitmaps names them <type>-<name>-<id>.webp). */
function clearTextures(type, name) {
  const dir = join(OUT, 'textures');
  if (!existsSync(dir)) return;
  const re = new RegExp(`^${type}-${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+\\.(png|webp)$`);
  for (const f of readdirSync(dir)) if (re.test(f)) rmSync(join(dir, f));
}

/**
 * A GSJS colour filter as one string, COLOR_FIELDS joined by spaces
 * (js/avatar-looks.js expandCatalog turns them back into objects on load):
 * a fifth of the catalog's size with every colourway listed.
 */
function packColors(colors = {}) {
  const out = {};
  for (const [k, c] of Object.entries(colors)) {
    const vals = COLOR_FIELDS.map((f) => String(c?.[f] ?? ''));
    if (vals.some((v) => /\s/.test(v)) || Object.keys(c || {}).some((f) => !COLOR_FIELDS.includes(f))) throw new Error(`colour ${k} does not pack: ${JSON.stringify(c)}`);
    out[k] = vals.join(' ');
  }
  return out;
}

/** Builder label: words from the class name, or "Eyes 3" for coded names. */
function labelOf(name, type, index) {
  const rest = name.replace(/^(eyes?|mouth|nose|ears|hair)_?/i, '');
  const typeLabel = { eyes: 'Eyes', mouth: 'Mouth', nose: 'Nose', ears: 'Ears', hair: 'Hair' }[type];
  if (typeLabel && (!rest || /^[A-Z]?\d+[A-Z]?$/i.test(rest) || /^\d{6,}/.test(rest))) return `${typeLabel} ${index + 1}`;
  return rest.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().replace(/^\w/, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// render / score (Chromium)
// ---------------------------------------------------------------------------

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css' };

function serve() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = url.startsWith('/tools/') ? join(ROOT, url) : join(PUBLIC, url);
      if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

async function withPage(fn) {
  const { chromium } = await import('playwright');
  const server = await serve();
  // Real Chrome, as tools/qa/browser.mjs launches it (Playwright's own build is not installed on every machine).
  const channel = process.env.GRODDLE_BROWSER_CHANNEL ?? 'chrome';
  const browser = await chromium.launch(channel ? { channel } : {});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/avatar-compositor/harness.html`);
    await page.waitForFunction(() => window.harnessReady === true);
    const out = await fn(page);
    if (errors.length) console.log('page errors:', errors.slice(0, 5));
    return out;
  } finally {
    await browser.close();
    server.close();
  }
}

/**
 * Write a sheet losslessly: lossless WebP when it is smaller than the PNG (Austin 2026-11-07,
 * the same rule as tools/vector-sprites), else PNG. Returns the file written; removes the other.
 */
function saveSheet(stem, dataUrl) {
  mkdirSync(dirname(stem), { recursive: true });
  const png = `${stem}.png`;
  const webp = `${stem}.webp`;
  writeFileSync(png, Buffer.from(dataUrl.split(',')[1], 'base64'));
  execFileSync('magick', [png, '-define', 'png:compression-level=9', '-define', 'png:compression-filter=5', '-strip', `PNG32:${png}`]);
  execFileSync('cwebp', ['-quiet', '-lossless', '-exact', '-z', '9', png, '-o', webp]);
  if (statSync(webp).size < statSync(png).size) { rmSync(png); return webp; }
  rmSync(webp);
  return png;
}

async function render({ only = null } = {}) {
  const catalog = expandCatalog(JSON.parse(readFileSync(join(OUT, 'catalog.json'), 'utf8')));
  const look = resolveLook(catalog.defaultLook, catalog);
  const result = await withPage((page) => page.evaluate(async ([l, o]) => window.renderLook(l, [1, 3], o), [look, only]));
  // --sheets a,b: just those sheets, the others' files and defs kept as they are (no new score).
  if (only) return renderOnly(result);
  rmSync(SHEETS_OUT, { recursive: true, force: true });
  const defs = {};
  for (const [name, r] of Object.entries(result)) {
    const f1 = saveSheet(join(SHEETS_OUT, name), r[1]);
    const f3 = saveSheet(join(SHEETS_OUT, `${name}@3x`), r[3]);
    defs[name] = { ...r.def, file: basename(f1), hires: basename(f3) };
    const mb = (r.def.cols * r.def.fw * 3 * r.def.rows * r.def.fh * 3 * 4) / 2 ** 20;
    console.log(`  ${name}: ${r.def.cells} cells ${r.def.fw}x${r.def.fh} in ${r.def.cols}x${r.def.rows}, 1x ${(statSync(f1).size / 1024).toFixed(0)} KB, 3x ${(statSync(f3).size / 1024).toFixed(0)} KB (${mb.toFixed(1)} MB decoded)`);
  }
  writeSheetsModule(defs);
  // Poses must match the 62d8dab1 reference (research only, score.mjs) before the files are listed for 3x.
  const { score } = await import('./score.mjs');
  const report = await score();
  if (!report.pass) throw new Error('composed poses do not match the 62d8dab1 reference (tools/avatar-compositor/score.json)');
  await registerHires(defs, report);
  return defs;
}

/**
 * Some sheets only (render --sheets sit,lie,nap): write their files, keep every other sheet's
 * file and def from the current module, and list the new ones for 3x. The pose sheets (ours,
 * js/avatar-poses.js) have no reference sheet to score against.
 */
async function renderOnly(result) {
  const { VECTOR_AVATAR, VECTOR_AVATAR_HIRES } = await import(`../../public/js/avatar-vector-sheets.js?t=${Date.now()}`);
  const dir = relative(PUBLIC, SHEETS_OUT);
  const defs = {};
  for (const [name, d] of Object.entries(VECTOR_AVATAR.sheets)) defs[name] = { ...d, hires: basename(VECTOR_AVATAR_HIRES[`${dir}/${d.file}`] || '') };
  for (const [name, r] of Object.entries(result)) {
    for (const f of readdirSync(SHEETS_OUT)) if (f.startsWith(`${name}.`) || f.startsWith(`${name}@3x.`)) rmSync(join(SHEETS_OUT, f));
    const f1 = saveSheet(join(SHEETS_OUT, name), r[1]);
    const f3 = saveSheet(join(SHEETS_OUT, `${name}@3x`), r[3]);
    defs[name] = { ...r.def, file: basename(f1), hires: basename(f3) };
    const mb = (r.def.cols * r.def.fw * 3 * r.def.rows * r.def.fh * 3 * 4) / 2 ** 20;
    console.log(`  ${name}: ${r.def.cells} cells ${r.def.fw}x${r.def.fh} in ${r.def.cols}x${r.def.rows}, 1x ${statSync(f1).size} B, 3x ${statSync(f3).size} B (${mb.toFixed(2)} MB decoded at 3x)`);
  }
  writeSheetsModule(defs);
  const resultsFile = join(ROOT, 'tools/vector-sprites/results.json');
  const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : {};
  for (const name of Object.keys(result)) {
    const d = defs[name];
    results[`${dir}/${d.file}`] = {
      animal: 'avatar-vector', character: 'avatar-vector', source: 'tools/avatar-compositor', status: 'ok',
      hires: `${dir}/${d.hires}`, bytes: statSync(join(SHEETS_OUT, d.hires)).size, cells: d.cells, fw: d.fw, fh: d.fh,
      firstDraw: true, sheet: name, reference: false, scoreKind: POSE_SCORE_KIND,
    };
  }
  writeFileSync(resultsFile, `${JSON.stringify(results, null, 1)}\n`);
  const { writeModule } = await import('../vector-sprites/build.mjs');
  writeModule(results);
  return defs;
}

/**
 * public/js/avatar-vector-sheets.js: the default look's sheet layout (the
 * sheet def shape the game reads, with cols/rows) and its 3x
 * files for js/sprite-hires.js.
 */
function writeSheetsModule(defs) {
  const dir = relative(PUBLIC, SHEETS_OUT);
  const sheets = Object.entries(defs).map(([name, d]) => `    ${name}: Object.freeze(${JSON.stringify({ file: d.file, cells: d.cells, fw: d.fw, fh: d.fh, cols: d.cols, rows: d.rows, feetY: d.feetY, midX: d.midX })}),`).join('\n');
  writeFileSync(join(PUBLIC, 'js/avatar-vector-sheets.js'), `/**
 * The default vector Glitch look's sheets (generated by
 * tools/avatar-compositor/build.mjs render; do not edit by hand). Composited
 * from Tiny Speck's CC0 avatar SWFs at every swf frame of
 * js/avatar-anims.js SHEET_FRAMES, one sheet per animation group, wrapped
 * into rows (cols x rows). feetY/midX: the standing pose's feet.
 */
export const VECTOR_AVATAR = Object.freeze({
  id: 'vector-default',
  dir: '${dir}/',
  sheets: Object.freeze({
${sheets}
  }),
  scale: 1,
  facesRight: true,
});

/** 1x sheet path -> 3x file (registered with js/sprite-hires.js). */
export const VECTOR_AVATAR_HIRES = Object.freeze({
${Object.values(defs).map((d) => `  ${JSON.stringify(`${dir}/${d.file}`)}: ${JSON.stringify(`${dir}/${d.hires}`)},`).join('\n')}
});
`);
}

/**
 * List the default sheets in tools/vector-sprites/results.json and
 * regenerate public/js/sprite-hires.js, so the game's URL texture route
 * swaps them to 3x on first draw like the other vector sheets.
 */
async function registerHires(defs, report) {
  const { writeModule } = await import('../vector-sprites/build.mjs');
  const resultsFile = join(ROOT, 'tools/vector-sprites/results.json');
  const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : {};
  const dir = relative(PUBLIC, SHEETS_OUT);
  for (const [k, r] of Object.entries(results)) if (r.source === 'tools/avatar-compositor') delete results[k];
  for (const [name, d] of Object.entries(defs)) {
    if (!report.sheets[name]) {
      // Ours (sit, lie, nap): no Glitch sheet to score against.
      results[`${dir}/${d.file}`] = {
        animal: 'avatar-vector', character: 'avatar-vector', source: 'tools/avatar-compositor', status: 'ok',
        hires: `${dir}/${d.hires}`, bytes: statSync(join(SHEETS_OUT, d.hires)).size, cells: d.cells, fw: d.fw, fh: d.fh,
        firstDraw: true, sheet: name, reference: false, scoreKind: POSE_SCORE_KIND,
      };
      continue;
    }
    results[`${dir}/${d.file}`] = {
      animal: 'avatar-vector',
      character: 'avatar-vector',
      source: 'tools/avatar-compositor',
      status: 'ok',
      hires: `${dir}/${d.hires}`,
      bytes: statSync(join(SHEETS_OUT, d.hires)).size,
      cells: d.cells,
      fw: d.fw,
      fh: d.fh,
      firstDraw: true,
      sheet: name,
      // Silhouette agreement with the 62d8dab1 reference sheet, frame for frame (score.mjs, research only).
      scoreKind: 'pose vs 62d8dab1 reference',
      score: report.sheets[name].mean,
      minFrame: report.sheets[name].min,
      drift: report.sheets[name].drift,
      frameScores: report.sheets[name].frames.map((f) => f.score),
    };
  }
  writeFileSync(resultsFile, `${JSON.stringify(results, null, 1)}\n`);
  writeModule(results);
}

export { buildData, render, withPage, RIG_FRAMES as FRAMES };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = async () => {
    // --only type/name[,type/name...]: rebuild just those articles (data).
    const only = opt('only', null);
    if (cmd === 'data' || cmd === 'all') buildData({ only: only ? new Set(only.split(',').map((s) => s.trim()).filter(Boolean)) : null });
    const sheets = opt('sheets', null);
    if (cmd === 'render' || cmd === 'all') await render({ only: cmd === 'render' && sheets ? sheets.split(',').map((x) => x.trim()).filter(Boolean) : null });
    if (cmd === 'score') {
      const { score } = await import('./score.mjs');
      await score();
    }
  };
  run().catch((err) => { console.error(err); process.exit(1); });
}
