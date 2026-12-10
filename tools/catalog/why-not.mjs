#!/usr/bin/env node
/**
 * Why an item is not in Groddle (Austin 2026-12-07: "add all of the items uncovered to the
 * encyclopedia. For unfinished items never added to Glitch, we can just mention that.").
 *
 * Every item class the coverage inventory has without a player source in the remake
 * (unbuilt_original, excluded, lost, multiplayer) gets one reason from a small fixed set,
 * decided by the rules below from evidence in GSJS (tags, is_hidden, descriptions) and the
 * inventory's own evidence (tools/inventory/overrides.json reasons, detector notes). The
 * result is one generated file, tools/catalog/why-not.json, with each item's reason and the
 * evidence (with its path) behind it. Nothing in it is typed by hand per item.
 *
 *   node tools/catalog/why-not.mjs          write tools/catalog/why-not.json
 *   node tools/catalog/why-not.mjs --check  exit 1 if it is stale
 *   node tools/catalog/why-not.mjs --report counts per reason
 *
 * Every reason but not_item gets an encyclopedia page (tools/catalog/build.mjs); not_item
 * (catalogs, base classes, test items, spawners, overlays, quest icons, typo duplicates) is
 * left out. The words players read are ours: plain, no file names, no em-dashes
 * (tests/player-copy-dev-refs.test.js, tests/player-copy-dashes.test.js).
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readItemTags } from '../inventory/gsjs-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const AUDIT = join(root, '..');
const GSJS = join(AUDIT, 'glitch-GameServerJS');
const DEFAULT_DB = process.env.INVENTORY_DB || join(AUDIT, 'research', 'coverage', 'inventory.sqlite');
export const WHY_NOT_FILE = join(here, 'why-not.json');

/**
 * The reasons. `status` is the status the encyclopedia shows for it (parts.mjs STATUS): the
 * inventory's own for unbuilt, lost and multiplayer rows, and one of the encyclopedia's
 * not-in-the-remake statuses for rows the inventory excluded. `line` is the page's status line.
 */
export const WHY_NOT = Object.freeze({
  unfinished: Object.freeze({ label: 'Unfinished in Glitch', status: 'unbuilt_original', line: 'Tiny Speck never finished this one: it was in Glitch’s files but never added to the game.' }),
  retired: Object.freeze({ label: 'Retired in Glitch', status: 'retired_original', line: 'Tiny Speck retired this one: it stayed in Glitch’s files, but the game had stopped handing it out before the end.' }),
  gift: Object.freeze({ label: 'A staff gift or event item', status: 'staff_gift', line: 'A staff gift: Tiny Speck handed this one out themselves, so nothing in the game made it.' }),
  staff_tool: Object.freeze({ label: 'A staff or admin tool', status: 'staff_only', line: 'A tool for Tiny Speck’s staff and helpers, not something players could get.' }),
  online: Object.freeze({ label: 'Online only here', status: 'multiplayer', line: 'Online only in Groddle: it works between real players, so it is in multiplayer and not in solo play.' }),
  lost: Object.freeze({ label: 'Lost', status: 'lost', line: 'Lost: the part of Glitch it belonged to did not survive, so there is nothing to rebuild it from yet.' }),
  // Austin 2026-12-10: in the remake's code, but nothing hands it out yet (marked, no source added).
  not_yet: Object.freeze({ label: 'Not handed out yet', status: 'missing', line: 'Not yet: it is in Groddle’s code, but nothing in the remake hands it out yet.' }),
  not_item: Object.freeze({ label: 'Not an item', status: null, line: '' }),
});

const NOT_SOURCE = ['unbuilt_original', 'excluded', 'lost', 'multiplayer', 'missing'];

/** The inventory's own reason: an override's words, or the detector's, without the auto tail. */
const firstPart = (evidence) => String(evidence || '').split(' | ')[0].trim();
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** What the rules read about one GSJS item file. */
export function gsjsFacts(id, tagIndex, catalogTags) {
  const file = `items/${id}.js`;
  const text = existsSync(join(GSJS, file)) ? readFileSync(join(GSJS, file), 'utf8') : '';
  const str = (name) => { const m = new RegExp(`^var ${name}\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(text); return m ? JSON.parse(`"${m[1]}"`) : ''; };
  const hidden = /^var is_hidden\s*=\s*true/m.exec(text);
  const tagsAt = text.search(/^var tags\s*=\s*\[/m);
  const ownTags = tagsAt < 0 ? [] : [...text.slice(tagsAt, text.indexOf(']', tagsAt)).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const tagWhere = (tag) => {
    if (ownTags.includes(tag)) return `${file}:${lineOf(text, tagsAt)}`;
    const at = catalogTags.text.indexOf(`"${tag}" : [`);
    if (at < 0) return 'items/catalog_tags.js';
    const end = catalogTags.text.indexOf(']', at);
    const idAt = [`'${id}'`, `"${id}"`].map((q) => catalogTags.text.indexOf(q, at)).find((i) => i > 0 && i < end) ?? -1;
    return `items/catalog_tags.js:${lineOf(catalogTags.text, idAt > 0 ? idAt : at)}`;
  };
  return {
    file,
    name: str('name_single') || str('label') || id,
    desc: str('description'),
    hiddenAt: hidden ? `${file}:${lineOf(text, hidden.index)}` : null,
    tags: new Set([...ownTags, ...(tagIndex.get(id) || [])]),
    parents: (() => { const at = text.search(/^var parent_classes\s*=\s*\[/m); return at < 0 ? [] : [...text.slice(at, text.indexOf(']', at)).matchAll(/"([^"]+)"/g)].map((m) => m[1]); })(),
    tagWhere,
  };
}

/**
 * The rules, first match wins. Each returns null, or { evidence } (with the path that shows
 * it) and, for a gift, the `event` when the evidence names one.
 */
const RULES = [
  // Rows the inventory already settled outside the excluded set.
  ['not_yet', (r) => (r.status === 'missing' ? { evidence: `tools/inventory/overrides.json item:${r.id}: ${firstPart(r.evidence)}` } : null)],
  ['online', (r) => (r.status === 'multiplayer' ? { evidence: `tools/inventory/overrides.json item:${r.id}: ${firstPart(r.evidence)}` } : null)],
  ['lost', (r) => (r.status === 'lost' ? { evidence: `tools/inventory/overrides.json item:${r.id}: ${firstPart(r.evidence)}` } : null)],
  // Internal code: what the inventory itself calls not an item.
  ['not_item', (r) => (r.status === 'excluded' && /^(data catalog|base class|base container class|placeholder for a missing item|quest requirement icon|quest reward icon|client overlay|typo duplicate|internal container)|not a catalog item/.test(firstPart(r.evidence)) ? { evidence: firstPart(r.evidence) } : null)],
  // Staff and admin tools: an adminonly tag, "for admins" in its own words, or a staff-only placement.
  ['staff_tool', (r, g) => {
    if (r.status !== 'excluded') return null;
    if (g.tags.has('adminonly')) return { evidence: `${g.tagWhere('adminonly')} tags it adminonly` };
    if (/\badmins? only\b/i.test(g.desc)) return { evidence: `${g.file} description: "${g.desc}"` };
    const own = firstPart(r.evidence);
    if (/^(admin tool|staff notice)|staff tool|street-project template|greeter_group/.test(own)) return { evidence: own };
    return null;
  }],
  // Test items: Tiny Speck's testing framework and test classes.
  ['not_item', (r, g) => (r.status === 'excluded' && (g.tags.has('test') || /\btest/i.test(g.name) || /(^|_)test(_|$)|tester/.test(r.id) || /^test\/admin id/.test(firstPart(r.evidence)) || /^testing$/i.test(g.desc))
    ? { evidence: `${g.tags.has('test') ? `${g.tagWhere('test')} tags it test` : `${g.file}: a test class ("${g.name}")`}` } : null)],
  // Hidden from players by Tiny Speck: spawners, markers, collision boxes, private containers.
  ['not_item', (r, g) => (r.status === 'excluded' && g.hiddenAt ? { evidence: `${g.hiddenAt} is_hidden = true${g.desc ? ` ("${g.desc.slice(0, 90)}")` : ''}` } : null)],
  // A street fixture the remake builds itself (the gardens): placed on archived streets, itself or the class it
  // extends (public/assets/content/street-ecology.json counts). Not a thing anyone holds, and not retired.
  ['not_item', (r, g, ctx) => {
    if (r.status !== 'excluded') return null;
    const cls = [r.id, ...g.parents].find((c) => ctx.placed.get(c));
    return cls ? { evidence: `public/assets/content/street-ecology.json: ${cls === r.id ? 'it stands' : `its class ${cls} stands`} on ${ctx.placed.get(cls)} archived street${ctx.placed.get(cls) === 1 ? '' : 's'}, a street fixture the remake builds itself` } : null;
  }],
  // Staff gifts and event collectibles.
  ['gift', (r, g) => {
    if (r.status !== 'excluded') return null;
    const own = firstPart(r.evidence);
    if (/^staff gift/.test(own)) {
      const event = /commemorate (the [^.]+?)\./i.exec(g.desc)?.[1] || null;
      return { evidence: own, event };
    }
    const year = /^a (\d{4}) collectible/.exec(own)?.[1];
    if (year) return { evidence: own, event: `a ${year} collectible` };
    return null;
  }],
  // Retired: Tiny Speck tagged it deleted, swapped it for something else, or retired its recipe.
  ['retired', (r, g) => {
    if (r.status !== 'excluded') return null;
    if (g.tags.has('deleted')) return { evidence: `${g.tagWhere('deleted')} tags it deleted` };
    const own = firstPart(r.evidence);
    if (/^retired\b|\bis retired\b/.test(own)) return { evidence: own };
    return null;
  }],
  // Unfinished: in Glitch's files, never handed out (the inventory's unbuilt_original).
  ['unfinished', (r, g) => {
    if (r.status !== 'unbuilt_original') return null;
    const own = firstPart(r.evidence);
    if (/^artifact_/.test(r.id) || r.id === 'set_square') return { evidence: `${g.file}: an artifact of the unfinished artifact collection (no recipe, drop table or vendor gives any); ${own}` };
    if (/^mental_/.test(r.id)) return { evidence: `${g.file}: a mental item; the only table that lists them, mental_items_basic (items/catalog_drop_tables.js:1752), is never run; ${own}` };
    return { evidence: /items\/|\.js/.test(own) ? own : `${g.file}: ${own}` };
  }],
];

/** Each non-source item row -> { reason, status, evidence, event? }; throws on a row no rule settles. */
export function classify(rows, { gsjs = GSJS, ecology = join(root, 'public', 'assets', 'content', 'street-ecology.json') } = {}) {
  const tagIndex = readItemTags(gsjs);
  const placed = new Map();
  for (const st of Object.values(JSON.parse(readFileSync(ecology, 'utf8')).streets)) for (const [c, n] of Object.entries(st.counts || {})) placed.set(c, (placed.get(c) || 0) + n);
  const ctx = { placed };
  const catalogTags = { text: readFileSync(join(gsjs, 'items', 'catalog_tags.js'), 'utf8') };
  const out = {};
  const unsettled = [];
  for (const r of rows) {
    if (!NOT_SOURCE.includes(r.status)) continue;
    const g = gsjsFacts(r.id, tagIndex, catalogTags);
    let hit = null;
    for (const [reason, test] of RULES) {
      const m = test(r, g, ctx);
      if (m) { hit = { reason, ...m }; break; }
    }
    if (!hit) { unsettled.push(`${r.id} (${r.status}): ${firstPart(r.evidence)}`); continue; }
    out[r.id] = { reason: hit.reason, inventory: r.status, evidence: hit.evidence, ...(hit.event ? { event: hit.event } : {}) };
  }
  if (unsettled.length) throw new Error(`why-not: no rule settles ${unsettled.length} item(s); add a rule with its evidence:\n  ${unsettled.join('\n  ')}`);
  return out;
}

export function readItemRows(path = DEFAULT_DB) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare("SELECT id, status, evidence FROM entities WHERE kind = 'item' ORDER BY id").all();
  } finally {
    db.close();
  }
}

/** The file's text for a classification. One item a line, so a change reads as a small diff. */
export function whyNotText(items) {
  const reasons = Object.fromEntries(Object.entries(WHY_NOT).map(([k, v]) => [k, { label: v.label, count: Object.values(items).filter((i) => i.reason === k).length }]));
  const head = {
    about: 'Why each item with no source in solo play is where it is (not in Groddle, or online only), from the coverage inventory and GSJS. Generated by tools/catalog/why-not.mjs; do not edit by hand.',
    reasons,
  };
  const lines = Object.keys(items).sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(items[id])}`);
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, ',')}\n  "items": {\n${lines.map((l) => `  ${l}`).join(',\n')}\n  }\n}\n`;
}

/** The committed file: { id -> { reason, inventory, evidence, event? } }. */
export function loadWhyNot(path = WHY_NOT_FILE) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).items : {};
}

/** The encyclopedia status an item shows: its reason's, or the inventory's own when it has none. */
export function shownStatus(id, inventoryStatus, whyNot) {
  const w = whyNot[id];
  if (!w || inventoryStatus === 'source') return inventoryStatus;
  return WHY_NOT[w.reason]?.status || inventoryStatus;
}

/** Whether an item class gets a page: everything but what is not an item. */
export const hasPage = (id, inventoryStatus, whyNot) => (inventoryStatus === 'excluded' ? Boolean(whyNot[id]) && whyNot[id].reason !== 'not_item' : true);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const items = classify(readItemRows());
  const text = whyNotText(items);
  if (args.includes('--report')) {
    for (const [k, v] of Object.entries(WHY_NOT)) console.log(`${String(Object.values(items).filter((i) => i.reason === k).length).padStart(4)}  ${v.label}`);
  } else if (args.includes('--check')) {
    const now = existsSync(WHY_NOT_FILE) ? readFileSync(WHY_NOT_FILE, 'utf8') : '';
    if (now !== text) { console.error('tools/catalog/why-not.json is stale: run node tools/catalog/why-not.mjs'); process.exit(1); }
    console.log(`why-not.json up to date (${Object.keys(items).length} items)`);
  } else {
    writeFileSync(WHY_NOT_FILE, text);
    console.log(`${Object.keys(items).length} items -> tools/catalog/why-not.json`);
  }
}
