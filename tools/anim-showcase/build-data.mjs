#!/usr/bin/env node
/**
 * Writes public/restoration/animations/data.json for the Restored animations page
 * (/restoration/animations/, drawn by groddle-afternoon-site src/AnimShowcase.php; the words are
 * core blocks in Minn, tools/anim-showcase/to-minn.mjs).
 *
 * Every item animation the remake plays again from Tiny Speck's own files, each once, grouped:
 *  - styles: the furniture styles whose upgrade SWF loops in a room (tools/furniture-anim, I394 #1060);
 *  - pieces: a plain piece's own loop (the Fireplace's hearth, "<class>/base") and a street item's
 *    resting state (tools/item-anim: the shut Portal Door);
 *  - tools, potions, powders: a thing's tool animation as the pack plays it (js/node-tools.js,
 *    js/potion-bottles.js, js/powder-shakers.js).
 * Each card carries the Encyclopedia's own preview (tools/catalog/anim-preview.mjs: the same JSON its
 * item pages hand encyclopedia/items/anim-preview.js), its name, a one-line note and its item page.
 * The styles whose SWF frames never move (the Fireplaces, render.py `moves: false`) are listed apart.
 * Names, descriptions and statuses come from the Encyclopedia's built data (encyclopedia/items/data.json),
 * so run this after tools/catalog/build.mjs.
 *
 *   node tools/anim-showcase/build-data.mjs          write data.json
 *   node tools/anim-showcase/build-data.mjs --check  exit 1 if data.json is stale
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FURNITURE_ANIM } from '../../public/js/furniture-anim-data.js?v=bdb23c9e';
import { ITEM_ANIM } from '../../public/js/item-anim-data.js?v=3e298536';
import { potionBottleSheet } from '../../public/js/potion-bottles.js?v=17925871';
import { powderShakerSheet } from '../../public/js/powder-shakers.js?v=fcd18855';
import { nodeToolSheet } from '../../public/js/node-tools.js?v=47a93d54';
import { upgradeRow } from '../../public/js/furniture-upgrades.js?v=f6132c71';
import { previewOf, stylePreviewOf } from '../catalog/anim-preview.mjs';
import { stylesOf } from '../catalog/styles.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pub = join(root, 'public');
export const OUT = join(pub, 'restoration', 'animations', 'data.json');
const FURN_ANIM_JSON = join(root, 'tools', 'furniture-anim', 'anim.json');
const ITEMS = join(pub, 'encyclopedia', 'items', 'data.json');

/** The page's groups, in page order (to-minn.mjs gives each a band). */
export const GROUPS = ['styles', 'pieces', 'tools', 'potions', 'powders'];

/** A plain piece's loop key (js/furniture-anim-core.js BASE_ANIM_ID). */
const BASE = 'base';
/** The largest side a card's preview is drawn at, in CSS px. */
const BOX = 160;

/** A short note for an item whose Tiny Speck code has no description (shown on the showcase card). */
const NOTES = {
  portal: 'The door a Door Drink pours onto a street. Its rays turn while it is shut.',
};

/** Where each kind of loop plays, in the card's small print. */
const WHERE = { styles: 'in a room', base: 'in a room', street: 'on a street', tool: 'as you use it' };

const itemUrl = (id, hash = '') => `/encyclopedia/items/${id}/${hash ? `#${hash}` : ''}`;
/** A description's first sentence, the card's one line. */
export const firstSentence = (text) => String(text || '').trim().split(/(?<=[.!?])\s+/)[0] || '';

export function animShowcaseData() {
  const items = JSON.parse(readFileSync(ITEMS, 'utf8'));
  const byId = new Map(items.items.map((it) => [it.id, it]));
  const statusLabel = new Map(items.statuses.map((s) => [s.key, s.label]));
  const page = (id) => {
    const it = byId.get(id);
    if (!it) throw new Error(`${id} moves but has no Encyclopedia page (tools/catalog/build.mjs)`);
    if (!existsSync(join(pub, 'encyclopedia', 'items', id, 'index.html'))) throw new Error(`${id}: no built page at encyclopedia/items/${id}/`);
    return it;
  };
  // Shown only when the item is not one you can have in the game.
  const status = (it) => (['source', 'multiplayer'].includes(it.status) ? '' : statusLabel.get(it.status) || '');
  const card = (key, it, pv, { name = it.name, of = '', note, where, hash = '' }) => {
    if (!pv) throw new Error(`${key}: no preview`);
    const icon = `assets/sprites/icons/${it.id}.webp`;
    return {
      key, item: it.id, name, ...(of ? { of } : {}), note, frames: pv.cfg.seq.length, fps: pv.cfg.fps, where,
      url: itemUrl(it.id, hash), status: status(it), w: pv.w, h: pv.h, cfg: pv.cfg,
      icon: existsSync(join(pub, icon)) ? icon : '',
    };
  };

  const groups = Object.fromEntries(GROUPS.map((g) => [g, []]));
  const seen = new Set();
  const take = (group, c) => {
    if (seen.has(c.key)) throw new Error(`${c.key} twice`);
    seen.add(c.key);
    groups[group].push(c);
  };

  // Furniture: every moving style in its class's own order (the style picker's), classes by name; then a piece's own loop.
  const classes = [...new Set(Object.keys(FURNITURE_ANIM).map((k) => k.split('/')[0]))]
    .sort((a, b) => page(a).name.localeCompare(page(b).name));
  for (const cls of classes) {
    const it = page(cls);
    const styles = stylesOf(cls);
    for (const key of Object.keys(FURNITURE_ANIM).filter((k) => k.startsWith(`${cls}/`) && !k.endsWith(`/${BASE}`))) {
      const id = key.slice(cls.length + 1);
      const listed = styles.find((st) => st.id === id);
      // A style Glitch's catalog hides (the Wind Chimes) is not on the item page's Styles list, so its card links the page.
      const row = listed ? null : upgradeRow(cls, id);
      if (!listed && !row?.art) throw new Error(`${key} moves but is no style of ${cls} (js/furniture-upgrades.js)`);
      const s = listed || { id, name: row.name, art: row.art };
      const note = listed ? `A style of the ${it.name}.` : `A style of the ${it.name} the style picker never sells: it only turns up as a bonus style.`;
      take('styles', card(key, it, stylePreviewOf(cls, s, () => '', BOX), { name: s.name, of: it.name, note, where: WHERE.styles, hash: listed ? `style-${id}` : '' }));
    }
    if (FURNITURE_ANIM[`${cls}/${BASE}`]) {
      take('pieces', card(`${cls}/${BASE}`, it, previewOf(cls, { box: BOX }), { note: firstSentence(it.desc) || NOTES[cls], where: WHERE.base }));
    }
  }
  for (const key of Object.keys(ITEM_ANIM)) {
    const [cls] = key.split('/');
    const it = page(cls);
    take('pieces', card(key, it, previewOf(cls, { box: BOX }), { note: firstSentence(it.desc) || NOTES[cls], where: WHERE.street }));
  }
  // Tool animations: every Encyclopedia item the pack plays one for.
  const kinds = [['tools', nodeToolSheet], ['potions', potionBottleSheet], ['powders', powderShakerSheet]];
  for (const it of [...items.items].sort((a, b) => a.name.localeCompare(b.name))) {
    const kind = kinds.find(([, sheet]) => sheet(it.id));
    if (!kind) continue;
    const note = firstSentence(it.desc) || NOTES[it.id];
    if (!note) throw new Error(`${it.id}: no description and no note (tools/anim-showcase/build-data.mjs NOTES)`);
    take(kind[0], card(`${it.id}/tool`, page(it.id), previewOf(it.id, { box: BOX }), { note, where: WHERE.tool }));
  }

  // The styles whose SWF frames never move: named, with no preview.
  const anim = JSON.parse(readFileSync(FURN_ANIM_JSON, 'utf8'));
  const still = Object.entries(anim).filter(([, a]) => a.moves === false).map(([key, a]) => {
    const [cls, id] = key.split('/');
    const it = page(cls);
    const s = stylesOf(cls).find((st) => st.id === id);
    if (!s) throw new Error(`${key}: not a style the picker lists`);
    return { key, name: s.name, of: it.name, frames: a.frames, url: itemUrl(cls, `style-${id}`) };
  });

  const all = GROUPS.flatMap((g) => groups[g]);
  const counts = {
    animations: all.length,
    items: new Set(all.map((c) => c.item)).size,
    frames: all.reduce((n, c) => n + c.frames, 0),
    still: still.length,
    ...Object.fromEntries(GROUPS.map((g) => [g, groups[g].length])),
  };
  return { counts, fps: [...new Set(all.map((c) => c.fps))].sort((a, b) => a - b), groups: GROUPS.map((id) => ({ id, cards: groups[id] })), still };
}

function main() {
  const body = JSON.stringify(animShowcaseData()) + '\n';
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : null;
  if (process.argv.includes('--check')) {
    if (now !== body) {
      console.log('public/restoration/animations/data.json is stale (node tools/anim-showcase/build-data.mjs)');
      process.exit(1);
    }
    return;
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, body);
  const { counts } = JSON.parse(body);
  console.log(`${counts.animations} animations on ${counts.items} item pages (${GROUPS.map((g) => `${g} ${counts[g]}`).join(', ')}), ${counts.frames} frames; ${counts.still} styles that never move`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
