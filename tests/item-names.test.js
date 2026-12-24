/**
 * Live v0.107.0: mining a Metal Rock floated "+9 metal_rock" over the rock while the line under it
 * said "You mine 9 Chunks of Metal Rock." The verb's gain float named items through a small label
 * table that did not have metal_rock, and fell back to the class id. Other floats, toasts and reward
 * rows had their own catalog-label-or-id helpers, so any class missing from them showed its id.
 *
 * Every player-facing line now names an item through js/item-names.js (itemName / itemCount /
 * itemGain): the catalog's label, else the source's name_single / name_plural for every GSJS item
 * class (js/item-names-data.js, tools/build-item-names.mjs). Glitch's own words for a gain are
 * "+9 Chunks of Metal Rock" (items/item.js transformEffects item_give: gain + value + ' ' + which,
 * which = the proto's name_plural, e.g. dirt_pile.js 422).
 *
 * This file checks the function, that every class a verb, drop table or quest can grant has a name,
 * and that no source file builds a player line from a class id again.
 *
 * Run: node --test tests/item-names.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hasItemName, itemCount, itemGain, itemName, itemNameMisses, readableId } from '../public/js/item-names.js?v=02574403';
import { ITEM_NAMES } from '../public/js/item-names-data.js?v=0553cee9';
import { listRockTypes } from '../public/js/mining.js?v=da1c444f';
import { TRANT_META } from '../public/js/trants.js?v=b9577da7';
import { SEED_CATALOG } from '../public/js/garden.js?v=97f04419';
import { ITEM_TRANSFORMS } from '../public/js/item-transforms.js?v=70f9f909';
import { formatActivityLine } from '../public/js/verb-rewards.js?v=d3094071';
import { effectTokens } from '../public/js/notify.js?v=52bcead0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(root, p), 'utf8');
const GSJS = join(root, '..', 'glitch-GameServerJS', 'items');

describe('itemName: the one way a line names an item', () => {
  it('says the source\'s single for one and plural for more', () => {
    assert.equal(itemGain('metal_rock', 9), '+9 Chunks of Metal Rock');
    assert.equal(itemGain('metal_rock', 1), '+1 Chunk of Metal Rock');
    assert.equal(itemCount('beryl', 3), '3 Chunks of Beryl');
    assert.equal(itemName('cherry', 2), 'Cherries');
    assert.equal(itemName('plain_metal'), 'Plain Metal Ingot');
    assert.equal(itemGain('plank', -2), '-2 Planks');
  });

  it('keeps the catalog\'s own label first (the pack\'s words)', () => {
    assert.equal(itemName('egg_plain'), 'Egg');
    assert.equal(itemName('egg_plain', 4), 'Eggs');
  });

  it('never shows a class id: a class with no name reads as words and is recorded as a miss', () => {
    assert.equal(itemName('zz_no_such_thing', 2), 'Zz No Such Thing');
    assert.equal(readableId('metal_rock'), 'Metal Rock');
    assert.ok(itemNameMisses().includes('zz_no_such_thing'));
  });

  it('the gain lines name items by count: the Activity line and the floats', () => {
    assert.equal(formatActivityLine('You mine 9 Chunks of Metal Rock.', { items: { metal_rock: 9 } }), 'You mine 9 Chunks of Metal Rock. +9 Chunks of Metal Rock.');
    assert.deepEqual(effectTokens({ items: { metal_rock: 9, cherry: 1 } }).map((t) => t.unit), ['Chunks of Metal Rock', 'Cherry']);
  });
});

describe('every class a verb, drop or quest can grant has a name', () => {
  it('the names table is the source\'s, and current', { skip: existsSync(GSJS) ? false : 'needs glitch-GameServerJS beside the game' }, () => {
    const run = spawnSync(process.execPath, [join(root, 'tools/build-item-names.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    assert.equal(ITEM_NAMES.metal_rock, 'Chunk of Metal Rock|Chunks of Metal Rock');
  });

  it('no grantable class falls back to words made from its id', () => {
    const found = new Map();
    const add = (cls, where) => {
      if (cls && !found.has(cls)) found.set(cls, where);
    };
    for (const r of listRockTypes()) add(r.chunkId, 'mining');
    for (const m of Object.values(TRANT_META)) add(m.fruitClass, 'trees');
    for (const s of Object.values(SEED_CATALOG)) add(s.cropId, 'garden');
    for (const rows of Object.values(ITEM_TRANSFORMS)) for (const t of rows) {
      add(t.out, 'transforms');
      add(t.becomes, 'transforms');
    }
    for (const m of read('public/js/drop-tables-data.js').matchAll(/"item":"([a-z0-9_]+)"/g)) add(m[1], 'drop tables');
    const quests = JSON.parse(read('public/assets/content/quests.json'));
    for (const q of Object.values(quests)) for (const it of Object.values(q?.rewards?.items || {})) add(it?.class_tsid, `quest ${q.classTsid}`);
    for (const [file, text] of sources()) {
      for (const m of text.matchAll(/addItem\([^,()]+,\s*'([a-z0-9_]+)'/g)) add(m[1], file);
      for (const m of text.matchAll(/\{ classTsid: '([a-z0-9_]+)', (?:qty|count): /g)) add(m[1], file);
    }
    assert.ok(found.size > 250, `${found.size} classes`);
    const missing = [...found].filter(([cls]) => !hasItemName(cls)).map(([cls, where]) => `${cls} (${where})`);
    assert.deepEqual(missing, []);
  });
});

/** game.js, content.js and every module under js/ but the level editor and the name module itself. */
function sources() {
  const out = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        if (f !== 'builder') walk(p);
      } else if (f.endsWith('.js') && !/^item-names(-data)?\.js$/.test(f)) out.push(p);
    }
  };
  walk(join(pub, 'js'));
  return [join(pub, 'game.js'), join(pub, 'content.js'), ...out].map((p) => [p.slice(pub.length + 1), readFileSync(p, 'utf8')]);
}

// An expression naming an item's class: `cls`, `id`, `classTsid`, `out.classTsid`, `item.class_tsid`.
const CLASS = String.raw`(?:[\w$]+(?:\?\.|\.))*(?:cls|id|c|classTsid|class_tsid|itemClass|itemClassTsid|itemId)`;
const ITEM_CLASS = String.raw`(?:[\w$]+(?:\?\.|\.))*(?:cls|classTsid|class_tsid|itemClass|itemClassTsid|itemId)`;

const RULES = [
  { name: 'a catalog label that falls back to the class id', re: new RegExp(String.raw`ITEM_CATALOG\[(${CLASS})\]\??\.(?:label|namePlural) \|\| (?:String\()?\1\b(?![\w$.(\[]*\s*\|\|)`) },
  { name: 'the retired ITEM_LABELS table', re: /\bITEM_LABELS\b/ },
  { name: 'a gain "+N <class id>"', re: new RegExp(String.raw`\+\$\{[^}]+\} \$\{${CLASS}\}`) },
  // A street or route namer's (t) => t names streets, not items.
  { name: 'a namer whose default returns the id', re: /\b(?:labelOf|itemName|itemLabel|label|nameOf)\s*=\s*\((id|cls|c|x|classTsid)(?:,\s*\w+)?\)\s*=>\s*(?:String\(\1\)|\1|`\$\{\w+\} \$\{\1\}`)\s*[,)}]/ },
  // Skill, quest and achievement ids (`id`) have their own catalogs; this is for item classes.
  { name: 'words made from a class id', re: new RegExp(String.raw`\b${ITEM_CLASS}\b(?:\s*\|\|\s*'')?\)?\.replace\(/_/g, ' '\)`) },
];

describe('no player line is built from a class id', () => {
  it('every item name goes through js/item-names.js', () => {
    const hits = [];
    for (const [file, text] of sources()) {
      text.split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('*') || t.startsWith('//') || t.startsWith('/*') || line.includes('item-name-ok')) return;
        for (const rule of RULES) if (rule.re.test(line)) hits.push(`${file}:${i + 1} ${rule.name}: ${t.slice(0, 140)}`);
      });
    }
    assert.deepEqual(hits, []);
  });

  it('the rules catch the shapes that showed "+9 metal_rock"', () => {
    const bad = [
      'floatText(x, y, `+${n} ${ITEM_LABELS[id] || id}`);',
      'engine.floatText?.(x, y, `+${out.qty} ${out.classTsid}`, 0xfff4d6);',
      "const label = ITEM_CATALOG[result.classTsid]?.label || result.classTsid.replace(/_/g, ' ');",
      'const label = ITEM_CATALOG[cls]?.label || cls;',
      'export function effectTokens(effects = {}, labelOf = (id) => id) {',
    ];
    for (const line of bad) assert.ok(RULES.some((r) => r.re.test(line)), line);
    const good = ["const label = ITEM_CATALOG[cls]?.label || '';", 'floatText(x, y, itemGain(id, n));', 'const lab = `+${n} ${t.gives}`;'];
    for (const line of good) assert.ok(!RULES.some((r) => r.re.test(line)), line);
  });
});

describe('the gain float over a verb\'s target', () => {
  const game = read('public/game.js');
  it('names its items with itemGain, and the QA hooks see every float and every miss', () => {
    assert.match(game, /floatText\(target\.sprite\.x, target\.sprite\.y - 90, itemGain\(id, n\), 0x7dcea0\)/);
    assert.match(game, /setCanvasData\('floatLast', words\)/);
    assert.match(game, /setItemNameMissHook\(/);
  });
});
