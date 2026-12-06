#!/usr/bin/env node
/**
 * Every badge counter Glitch watched, and what in the game feeds it (root R62, 2026-12-01).
 *
 * Each achievements/*.js condition watches one counter (players/inc_achievements.js):
 *   counter      `group:label`  (achievements_increment(group, label, n))
 *   group_sum    `group`        (the sum of every label in the group)
 *   group_count  `group`        (how many different labels the group holds)
 *   has_currants the currants held (inc_stats.js stats_add_currants 813-836)
 * A badge whose counter nothing increments can never move: its row in the
 * Achievements window stays at 0 for good (#859 mining, #860 Tinkertool,
 * projects, currants, time played).
 *
 * The scan looks for the counter written where the game builds it: the whole
 * key as a string ('nodes_mined:metal_rock'), or its group with a label made at
 * run time ('nodes_mined:' + x, `nodes_mined:${x}`, achievementCounter('nodes_mined', x)),
 * in public/ (comments left out, generated catalogs skipped). Counters built
 * from parts the scan can't read are in DYNAMIC_FEEDS with the file that feeds
 * them and the words that must stay there; counters nothing feeds are in UNFED
 * with the reason. tests/achievement-counter-feeds.test.js holds every catalog
 * key to one of the three.
 *
 * CLI: node tools/achievements/counter-feeds.mjs [--list]   prints the unfed keys.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Counters the game builds from parts (a hub number, a verb, a face) or that the
 * realtime server sends (multiplayer only), with the file and the words that feed
 * them. `server:` files are in the groddle-afternoon-server repo (checked when it
 * is beside the game or named by GRODDLE_SERVER_DIR).
 */
export const DYNAMIC_FEEDS = Object.freeze([
  { key: /^streets_visited_in_hub:number_\d+$/, file: 'public/js/exploration.js', mark: '`streets_visited_in_hub:number_${hub}`' },
  { key: /^streets_visited_in_hub_\d+$/, file: 'public/js/exploration.js', mark: '`streets_visited_in_hub_${hub}:${tsid}`' },
  { key: 'VERB:tend', file: 'public/js/patches.js', mark: '`VERB:${verb}:${classTsid}`' },
  { key: 'VERB:plant', file: 'public/js/patches.js', mark: '`VERB:${verb}:${classTsid}`' },
  { key: 'fox_hubs', file: 'public/js/foxes.js', mark: '`fox_hubs:brushed_in_${ctx.hubId}`' },
  { key: 'pumpkins_carved', file: 'public/js/seasons.js', mark: '`pumpkins_carved:number_${face}`' },
  { key: 'hi_jackpot', file: 'server:hi.go', mark: '"hi_jackpot:"' },
  { key: 'hi_variants', file: 'server:hi.go', mark: '"hi_variants:"' },
  { key: 'powders:sneezeorama', file: 'server:hi.go', mark: '"powders:sneezeorama"' },
  { key: 'powders:sparkle_buddy', file: 'server:hi.go', mark: '"powders:sparkle_buddy"' },
  { key: 'feats:top_26', file: 'server:feats.go', mark: '"feats:top_26"' },
  // G1375: the Glitchmas Tree's lit helpers (TREE_BADGE_COUNTER, built from TREE_BADGE_GROUP in js/glitchmas-tree.js).
  { key: 'glitchmas_tree:lit', file: 'public/js/features/glitchmas-tree-feature.js', mark: 'engine.achievement?.(TREE_BADGE_COUNTER, 1)' },
]);

/** Counters nothing in the game feeds, and why. */
export const UNFED = Object.freeze({
  // players/inc_emotes.js 498: `//this.achievements_increment('alltime_evasion_record_made', 'set', 1);`
  // (and a different group): Glitch itself never counted it, so The Speedhermit was never granted.
  'alltime_evasion_record:set': 'uncounted in Tiny Speck\'s own server: players/inc_emotes.js 498 is commented out',
});

/** The counter one condition watches. */
export function conditionKey(condition) {
  if (condition.type === 'has_currants') return 'has_currants';
  if (condition.type === 'counter') return `${condition.group}:${condition.name}`;
  return String(condition.group || '');
}

/** Every counter key in the catalog, with its type and the badges that watch it. */
export function catalogCounterKeys(catalog) {
  const keys = new Map();
  for (const def of Object.values(catalog)) {
    for (const c of def.conditions || []) {
      const key = conditionKey(c);
      if (!key) continue;
      if (!keys.has(key)) keys.set(key, { key, type: c.type, group: c.group || '', badges: [] });
      keys.get(key).badges.push(def.classTsid);
    }
  }
  return keys;
}

const SKIP_DIRS = new Set(['assets', 'vendor', 'restoration', 'codebase', 'encyclopedia']);

function gameSources(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(p);
      // achievement-words.js names every counter key to give its row words (#863): it feeds none.
      } else if (name.endsWith('.js') && !/-data\.js$|^data-versions\.js$|^module-keys|^achievement-words\.js$/.test(name)) {
        out.push([relative(root, p), stripComments(readFileSync(p, 'utf8'))]);
      }
    }
  };
  walk(join(root, 'public'));
  return out;
}

/** Code without its comments (a counter named in a comment feeds nothing). */
export function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function patternsFor(key, group) {
  const g = group || key;
  return [
    `'${key}'`, `"${key}"`, '`' + key + '`',
    `'${g}:' +`, `"${g}:" +`, '`' + g + ':${',
    `achievementCounter('${g}'`,
  ];
}

function serverDir() {
  const env = process.env.GRODDLE_SERVER_DIR;
  const dir = env || join(ROOT, '..', 'groddle-afternoon-server');
  return existsSync(join(dir, 'go.mod')) ? dir : null;
}

function dynamicFor(key) {
  return DYNAMIC_FEEDS.find((row) => (typeof row.key === 'string' ? row.key === key : row.key.test(key))) || null;
}

/** Does the DYNAMIC_FEEDS row's file still hold its words? null when the file is in a repo that isn't here. */
export function dynamicHolds(row, root = ROOT) {
  const server = row.file.startsWith('server:');
  const base = server ? serverDir() : root;
  if (!base) return null;
  const path = join(base, server ? row.file.slice(7) : row.file);
  if (!existsSync(path)) return false;
  return readFileSync(path, 'utf8').includes(row.mark);
}

/**
 * Every catalog key and what feeds it:
 *   { key, type, badges, feed: 'scan'|'dynamic'|'unfed'|null, files, reason }
 * feed null = nothing in the game feeds it and UNFED doesn't say why.
 */
export function counterFeedReport({ root = ROOT } = {}) {
  const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/achievements.json'), 'utf8'));
  const sources = gameSources(root);
  const rows = [];
  for (const row of catalogCounterKeys(catalog).values()) {
    const pats = patternsFor(row.key, row.type === 'counter' ? row.group : row.key);
    const files = sources.filter(([, text]) => pats.some((p) => text.includes(p))).map(([f]) => f);
    const dyn = dynamicFor(row.key);
    let feed = null;
    if (files.length) feed = 'scan';
    else if (dyn) feed = 'dynamic';
    else if (UNFED[row.key]) feed = 'unfed';
    rows.push({ ...row, feed, files: files.length ? files : dyn ? [dyn.file] : [], reason: UNFED[row.key] || '' });
  }
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = counterFeedReport();
  const unfed = rows.filter((r) => r.feed === null || r.feed === 'unfed');
  console.log(`${rows.length} counter keys; fed ${rows.length - unfed.length}; unfed ${unfed.length}`);
  if (process.argv.includes('--list') || unfed.length) {
    for (const r of unfed) console.log(`${r.key} (${r.type}): ${r.badges.join(', ')}${r.reason ? ` - ${r.reason}` : ''}`);
  }
}
