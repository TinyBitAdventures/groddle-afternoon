/**
 * Animation previews on item pages (#1060, Austin 2026-12-08: "Can we add animation previews to the
 * encyclopedia? Maybe even as a filter/category."). An item animates when the game holds a loop of it:
 *
 *  - a furniture piece's own loop (js/furniture-anim-data.js "<class>/base": the plain Fireplace's
 *    hearth) or its styles' loops ("<class>/<upgrade>": fish tanks, firefly jars, lamps...);
 *  - a street item's resting state (js/item-anim-data.js "<class>/<state>": the shut Portal Door's rays);
 *  - a thing's tool animation as the pack plays it (js/packed-sheets-data.js: the potion bottles, the
 *    powder shakers, the Scraper, Super Scraper, Ace of Spades and Shovel).
 *
 * Its page shows one preview (previewFigure): the sprite strip played at Glitch's own fps on a canvas,
 * a still under reduced motion, nothing loaded until it scrolls into view (encyclopedia/items/
 * anim-preview.js). The piece's own loop first, then a street state, then a tool animation, then its
 * first moving style; the style cards play their loops too and carry a Moves badge (styles.mjs). The
 * catalog's Animated filter lists every item that animates (isAnimated).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FURNITURE_ANIM as SWF_ANIM } from '../../public/js/furniture-anim-data.js?v=bdb23c9e';
import { FURNITURE_ANIM_MADE } from '../../public/js/furniture-anim-made.js?v=f0681c48';
import { ITEM_ANIM } from '../../public/js/item-anim-data.js?v=3e298536';
import { potionBottleSheet } from '../../public/js/potion-bottles.js?v=17925871';
import { powderShakerSheet } from '../../public/js/powder-shakers.js?v=eb433855';
import { nodeToolSheet } from '../../public/js/node-tools.js?v=47a93d54';
import { stylesOf } from './styles.mjs';

/** Every style that moves: Tiny Speck's loops, and ours for a style they left still. */
const FURNITURE_ANIM = { ...FURNITURE_ANIM_MADE, ...SWF_ANIM };

/** The plain piece's loop key (js/furniture-anim-core.js BASE_ANIM_ID). */
const BASE = 'base';
/** The largest side a preview is drawn at, in CSS px, and the most it is blown up. */
const BOX = 200;
const MAX_UP = 2;

const PUB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
/**
 * A packed preview's still (a phone's before a tap, and reduced motion's): one frame of its strip,
 * the first that has fully come in (a potion's bottle fades in first), chosen and cut on its own by
 * tools/catalog/packed-stills.py, which records its place in the loop in packed-stills.json. It is
 * drawn where and as large as the frames play, so nothing moves or changes size when the strip starts.
 */
export const stillOfStrip = (path) => path.replace(/\.webp$/, '-still.webp');
const STILL_FRAMES = join(dirname(fileURLToPath(import.meta.url)), 'packed-stills.json');
const stillFrames = existsSync(STILL_FRAMES) ? JSON.parse(readFileSync(STILL_FRAMES, 'utf8')) : {};
/** { poster, stillFrame, box } from packed-stills.json ({} before it is cut): box [x, y, w, h] in the cell's px holds every frame's pixels. */
const stillOfDef = (def) => {
  const row = stillFrames[def.path];
  return existsSync(join(PUB, stillOfStrip(def.path))) && Number.isInteger(row?.frame) ? { poster: stillOfStrip(def.path), stillFrame: row.frame, box: [...row.box] } : {};
};
const seqOf = (def) => (def.seq ? [...def.seq] : Array.from({ length: def.plays }, (_, i) => i));

/** Every strip a page's packed preview plays, once: { src, still, fw, fh, cols, seq }. */
export function packedStrips() {
  const out = new Map();
  for (const id of readdirSync(join(PUB, 'encyclopedia/items')).sort()) {
    const def = packedOf(id);
    if (!def || out.has(def.path)) continue;
    out.set(def.path, { src: def.path, still: stillOfStrip(def.path), fw: def.fw, fh: def.fh, cols: def.cols, at: [...def.at], seq: seqOf(def) });
  }
  return [...out.values()];
}

const itemStates = (classTsid) => Object.keys(ITEM_ANIM).filter((k) => k.startsWith(`${classTsid}/`)).map((k) => k.slice(classTsid.length + 1));
const packedOf = (classTsid) => potionBottleSheet(classTsid) || powderShakerSheet(classTsid) || nodeToolSheet(classTsid) || null;
const movingStyles = (classTsid) => stylesOf(classTsid).filter((s) => FURNITURE_ANIM[`${classTsid}/${s.id}`]);

/** Whether anything of this class moves (the catalog's Animated filter). */
export function isAnimated(classTsid) {
  return Boolean(FURNITURE_ANIM[`${classTsid}/${BASE}`] || itemStates(classTsid).length || packedOf(classTsid) || movingStyles(classTsid).length);
}

const bandFields = (row) => ({ fps: row.fps, seq: [...row.seq], cols: row.cols, band: [...row.band], still: [...row.still], sheets: [...row.sheets] });

/**
 * The preview of a class, no side past `box` CSS px: { cfg, w, h, caption } (cfg the player's JSON: k 'band' with the still's
 * picture and the band atlas, or k 'packed' with the strip), or null when nothing of it moves.
 */
export function previewOf(classTsid, { box = BOX } = {}) {
  const base = FURNITURE_ANIM[`${classTsid}/${BASE}`];
  if (base) {
    return withSize({ k: 'band', src: `assets/sprites/furniture/${classTsid}@3x.webp`, ...bandFields(base) }, base.still, `As it moves in a room: ${frames(base.seq.length, base.fps)}.`, box);
  }
  const state = itemStates(classTsid)[0];
  if (state) {
    const row = ITEM_ANIM[`${classTsid}/${state}`];
    return withSize({ k: 'band', src: `assets/sprites/item-anim/${classTsid}/${state}-still.webp`, ...bandFields(row) }, row.still, `As it stands on a street: ${frames(row.seq.length, row.fps)}.`, box);
  }
  const def = packedOf(classTsid);
  if (def) {
    const seq = seqOf(def);
    const still = stillOfDef(def);
    // The picture is the box every frame draws in, fitted and centred (the card centres the canvas), not the whole cell.
    return withSize({ k: 'packed', src: def.path, fw: def.fw, fh: def.fh, cols: def.cols, seq, cell: [...def.cell], at: [...def.at], fps: def.fps, ...still }, still.box ? still.box.slice(2) : def.cell, `As it plays when you use it: ${frames(seq.length, def.fps)}.`, box);
  }
  const styles = movingStyles(classTsid);
  if (styles.length) {
    const more = styles.length > 1 ? `, one of ${styles.length} styles that move` : ', the style that moves';
    return stylePreviewOf(classTsid, styles[0], (s, row) => `The ${s.name}${more} (Styles, below): ${frames(row.seq.length, row.fps)}.`, box);
  }
  return null;
}

/**
 * One moving style's preview, the same shape as previewOf's (the restored animations page draws every
 * style, tools/anim-showcase). `caption(style, row)` words it; null when the style does not move.
 */
export function stylePreviewOf(classTsid, s, caption = (_s, row) => `${frames(row.seq.length, row.fps)}.`, box = BOX) {
  const row = FURNITURE_ANIM[`${classTsid}/${s.id}`];
  if (!row) return null;
  return withSize({ k: 'band', src: s.art.path, ...bandFields(row) }, row.still, caption(s, row), box);
}

const frames = (n, fps) => `${n} frames at ${fps} frames a second, as Glitch played it`;

function withSize(cfg, [w, h], caption, box = BOX) {
  const k = Math.min(MAX_UP, box / Math.max(w, h));
  return { cfg, w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), caption };
}

/**
 * The preview's HTML: a figure the page's anim-preview.js fills when it comes into view (a canvas the
 * preview's size, its caption). '' when nothing of the class moves. `p` is the path to the site root.
 */
export function previewFigure(classTsid, { p = '', esc }) {
  const pv = previewOf(classTsid);
  if (!pv) return '';
  return `<figure class="cat-anim" data-anim="${esc(JSON.stringify(pv.cfg))}" data-root="${esc(p)}">
            <canvas class="cat-anim-pic" width="${pv.w}" height="${pv.h}" aria-hidden="true"></canvas>
            <figcaption>${esc(pv.caption)}</figcaption>
          </figure>`;
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--packed-strips')) console.log(JSON.stringify(packedStrips()));
