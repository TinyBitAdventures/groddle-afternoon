#!/usr/bin/env node
/**
 * The Get Info window's warnings and tips (public/assets/content/item-info.json), from every item's
 * getDescExtras in Tiny Speck's game code (glitch-GameServerJS/items/<id>.js).
 *
 * Glitch's item card (glitch-client ItemInfoUI.as 184-246) drew an item's `warnings` and `tips` from
 * the web API's items.info call, which asked the item for its extras with the player in hand
 * (players/inc_admin.js adminGetItemDescExtras 1133-1140 -> proto.getDescExtras(pc)). Each extra is
 * [type, html]: 1 a warning (ItemInfoUI.buildInfoBlocks, red), 2 a tip (cream), 0 two plain lines
 * (dirt_pile.js, petrified_rock_small.js), drawn here as tips. Most carry a guard on the player
 * (`if (pc && !pc.skills_has("cheffery_1"))`): the guard is kept as a small expression the game
 * checks against the player when the card opens (public/js/item-info.js guardHolds).
 *
 * Links are Tiny Speck's `<a href=".." glitch="item|apple">`: an item link opens that item's card
 * (TSLinkedTextField.as 90 showItemInfo), a skill link the Skills panel; external and location links
 * become plain words. Only <a> and <b> are kept.
 *
 *   node tools/item-info/build.mjs          write the file
 *   node tools/item-info/build.mjs --check  exit 1 when it is stale
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixExtrasSource } from './fixes.mjs';
import { TIP_GUARDS, buildThings } from './things.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
export const GSJS = process.env.GRODDLE_GSJS_DIR || join(root, '..', 'glitch-GameServerJS');
export const OUT = join(root, 'public', 'assets', 'content', 'item-info.json');

function jsString(raw) {
  return JSON.parse(raw);
}

/* -- Guards ---------------------------------------------- */

/** Tokens of a guard: pc, calls, !, &&, (, ), <, numbers. */
function tokens(src) {
  const out = [];
  const re = /\s*(?:(&&)|(!)|(\()|(\))|(<)|(\d+)|pc\.([A-Za-z_]+)\(((?:"(?:[^"\\]|\\.)*"|[\s,\d])*)\)|(pc))/y;
  let at = 0;
  const s = src.trim();
  while (at < s.length) {
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m || m[0].length === 0) throw new Error(`guard: cannot read "${s.slice(at)}" in "${s}"`);
    at = re.lastIndex;
    if (m[1]) out.push({ t: '&&' });
    else if (m[2]) out.push({ t: '!' });
    else if (m[3]) out.push({ t: '(' });
    else if (m[4]) out.push({ t: ')' });
    else if (m[5]) out.push({ t: '<' });
    else if (m[6]) out.push({ t: 'num', v: Number(m[6]) });
    else if (m[7]) {
      const args = m[8].trim() ? [...m[8].matchAll(/"(?:[^"\\]|\\.)*"|\d+/g)].map((a) => (a[0].startsWith('"') ? jsString(a[0]) : Number(a[0]))) : [];
      out.push({ t: 'call', name: m[7], args });
    } else if (m[9]) out.push({ t: 'pc' });
  }
  return out;
}

const CALLS = {
  skills_has: (a) => ['skill', a[0]],
  making_recipe_is_known: (a) => ['recipe', String(a[0])],
  checkItemsInBag: (a) => ['has', a[0], Number(a[1]) || 1],
  achievements_has: (a) => ['badge', a[0]],
};
const STATS = { stats_get_level: 'level', metabolics_get_energy: 'energy' };

/**
 * A guard as nested arrays: ['and', a, b], ['not', a], ['skill', id], ['recipe', id],
 * ['has', class, n], ['badge', id], ['lt', 'level'|'energy', n]; `pc` itself is true and drops out.
 * Returns null for a guard that is only `pc`.
 */
export function parseGuard(src) {
  const toks = tokens(src);
  let i = 0;
  const peek = () => toks[i];
  const take = (t) => {
    if (peek()?.t !== t) throw new Error(`guard: wanted ${t} in "${src}"`);
    return toks[i++];
  };
  function atom() {
    const tok = peek();
    if (!tok) throw new Error(`guard: ends early in "${src}"`);
    if (tok.t === '!') {
      i += 1;
      const a = atom();
      return a == null ? null : ['not', a];
    }
    if (tok.t === '(') {
      i += 1;
      const e = and();
      take(')');
      return e;
    }
    if (tok.t === 'pc') {
      i += 1;
      return null;
    }
    if (tok.t === 'call') {
      i += 1;
      if (STATS[tok.name]) {
        take('<');
        return ['lt', STATS[tok.name], take('num').v];
      }
      const make = CALLS[tok.name];
      if (!make) throw new Error(`guard: unknown call pc.${tok.name} in "${src}"`);
      return make(tok.args);
    }
    throw new Error(`guard: unexpected ${tok.t} in "${src}"`);
  }
  function and() {
    let left = atom();
    while (peek()?.t === '&&') {
      i += 1;
      const right = atom();
      left = left == null ? right : right == null ? left : ['and', left, right];
    }
    return left;
  }
  const e = and();
  if (i !== toks.length) throw new Error(`guard: left over in "${src}"`);
  return e;
}

/* -- Text -------------------------------------------------- */

/** Tiny Speck's extra html with only <b> and our <a data-gi> links (item and skill links). */
export function cleanHtml(html) {
  let out = String(html).replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/g, (_, attrs, text) => {
    const g = /glitch="([a-z]+)\|([^"]*)"/.exec(attrs);
    const words = text.replace(/<[^>]+>/g, '');
    if (g && (g[1] === 'item' || g[1] === 'skill')) return `<a data-gi="${g[1]}:${g[2]}">${words}</a>`;
    return words;
  });
  // Spaces their html let go or doubled: "Shovel</a>or", "from  Caterpillars", "Tuner .".
  out = out.replace(/<\/a>(?=[A-Za-z]{2})/g, '</a> ').replace(/ {2,}/g, ' ').replace(/ \.$/, '.').replace(/manuevers/g, 'maneuvers');
  out = out.replace(/<(?!\/?b>|a data-gi="[a-z]+:[a-z0-9_]+">|\/a>)[^>]*>/g, '');
  return out;
}

/** One item's extras: [[type, html, guard?], ...] in the order getDescExtras pushes them. */
export function readItemExtras(text, file = '') {
  const at = text.search(/^function getDescExtras\(pc\)\{/m);
  if (at < 0) return [];
  const end = text.indexOf('\n}', at);
  const body = text.slice(at, end);
  const out = [];
  for (const line of body.split('\n')) {
    const m = /^\s*(?:if \((.*)\)\s*)?out\.push\(\[(\d+),\s*("(?:[^"\\]|\\.)*")\]\);\s*$/.exec(line);
    if (!m) {
      if (/out\.push/.test(line)) throw new Error(`${file}: cannot read "${line.trim()}"`);
      continue;
    }
    const guard = m[1] ? parseGuard(m[1]) : null;
    const row = [Number(m[2]), cleanHtml(jsString(m[3]))];
    if (guard) row.push(guard);
    out.push(row);
  }
  return out;
}

export function buildItemInfo(gsjs = GSJS) {
  const dir = join(gsjs, 'items');
  const items = {};
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    const id = name.slice(0, -3);
    const extras = readItemExtras(fixExtrasSource(id, readFileSync(join(dir, name), 'utf8')), `items/${name}`);
    for (const row of extras) if (!row[2] && TIP_GUARDS[id]?.[0].test(row[1])) row.push(TIP_GUARDS[id][1]);
    if (extras.length) items[id] = extras;
  }
  return items;
}

export function itemInfoJson(gsjs = GSJS) {
  return `${JSON.stringify({ _doc: 'Generated by tools/item-info/build.mjs from glitch-GameServerJS items/*.js getDescExtras (do not edit). [type, html, guard]: type 1 warning, 2 tip, 0 plain.', things: buildThings(gsjs), items: buildItemInfo(gsjs) })}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(GSJS)) {
    console.error(`item-info: no glitch-GameServerJS at ${GSJS}`);
    process.exit(2);
  }
  const text = itemInfoJson();
  if (process.argv.includes('--check')) {
    const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (now !== text) {
      console.error('item-info: public/assets/content/item-info.json is stale; run node tools/item-info/build.mjs');
      process.exit(1);
    }
    console.log('item-info: up to date');
  } else {
    writeFileSync(OUT, text);
    console.log(`item-info: wrote ${Object.keys(JSON.parse(text).items).length} items, ${text.length} bytes`);
  }
}
