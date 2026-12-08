/**
 * Light the Glitchmas Tree, slice 2 (G1375; plan research/plans/glitchmas-tree-2026-12-05.md 4.1): the keepsake
 * felt Glitchmas Tree (home furniture with Light up / Lights out, js/glitchmas-keepsake.js), once a season to
 * every helper; the Tree Lighter badge; the top 11 helpers' ornaments and the Look's names; Admire once a game
 * day; the Calendar line and the Map pin; the console's card (groddle-afternoon-site src/AdminGlitchmasTree.php,
 * console/glitchmas-tree.js). The server's side is glitchmas_tree.go (its own tests).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/glitchmas-tree-slice2.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

import {
  ADMIRE_MOOD,
  BULBS,
  LIGHTERS,
  LIGHTER_ART,
  LIGHTER_SPOTS,
  ORNAMENT_SPOTS,
  PINE,
  TREE_BADGE,
  TREE_BADGES,
  TREE_BADGE_COUNTER,
  TREE_KEEPSAKE,
  TREE_TEXT,
  admireDue,
  keepsakeDue,
  lighterOrnament,
  normalizeLighters,
  treeLookText,
  treeYear,
} from '../public/js/glitchmas-tree.js?v=d24c67a1';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_DECOR, KEEPSAKE_ITEM, KEEPSAKE_LIGHTS, KEEPSAKE_STAR, keepsakeLit, keepsakeTwinkle } from '../public/js/glitchmas-keepsake.js?v=a141706a';
import { furnitureDef, listPlaceable, normalizeHomeDecorState } from '../public/js/home-decor.js?v=3a5f6d3a';
import { tradeRefusal } from '../public/js/tradeable.js?v=e54cf7bd';
import { ITEM_CATALOG, ensureItem } from '../public/js/inventory.js?v=a765eb41';

const root = join(import.meta.dirname, '..');
const pub = (p) => join(root, 'public', p);

describe('the keepsake (js/glitchmas-keepsake.js)', () => {
  it('is the tree feature\'s keepsake class, furniture on the floor, never traded or sold', () => {
    assert.equal(KEEPSAKE_CLASS, TREE_KEEPSAKE);
    assert.equal(furnitureDef(KEEPSAKE_CLASS), KEEPSAKE_DECOR);
    assert.equal(KEEPSAKE_DECOR.slot, 'floor');
    assert.equal(KEEPSAKE_ITEM.sellable, false);
    for (const t of ['no_trade', 'no_auction', 'no_mail', 'no_vendor']) assert.ok(KEEPSAKE_ITEM.tags.includes(t), t);
    ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
    assert.ok(tradeRefusal(KEEPSAKE_CLASS), 'refused in trades');
    assert.equal(ITEM_CATALOG[KEEPSAKE_CLASS].label, 'Glitchmas Tree');
  });

  it('every picture it names is on disk, the lights on the tree\'s own canvas', () => {
    for (const p of [KEEPSAKE_ART.path, KEEPSAKE_ITEM.icon, ...KEEPSAKE_LIGHTS, KEEPSAKE_STAR]) assert.ok(existsSync(pub(p)), p);
    assert.equal(KEEPSAKE_LIGHTS.length, 3);
    assert.deepEqual([KEEPSAKE_ART.w, KEEPSAKE_ART.h], [135, 243]);
  });

  it('a placed one keeps its lights with the house; nothing else does; one in the pack is placeable', () => {
    const st = normalizeHomeDecorState({ placed: [
      { id: 1, classTsid: KEEPSAKE_CLASS, x: 300, lit: true },
      { id: 2, classTsid: KEEPSAKE_CLASS, x: 600, lit: 'yes' },
      { id: 3, classTsid: 'furniture_chair_bench', x: 800, lit: true },
    ] });
    const rows = Object.fromEntries(st.placed.map((r) => [r.id, r]));
    assert.equal(rows[1].lit, true);
    assert.equal(rows[2]?.lit, undefined);
    if (rows[3]) assert.equal(rows[3].lit, undefined);
    assert.equal(keepsakeLit(rows[1]), true);
    assert.equal(keepsakeLit(rows[2]), false);
    const placeable = listPlaceable(normalizeHomeDecorState({}), { [KEEPSAKE_CLASS]: 1 });
    assert.ok(placeable.some((r) => r.classTsid === KEEPSAKE_CLASS && r.packed === 1));
  });

  it('its three light groups breathe a third apart, steady under reduced motion', () => {
    const a = keepsakeTwinkle(1234);
    assert.equal(a.length, 3);
    assert.ok(a.every((x) => x >= 0.24 && x <= 1));
    assert.notDeepEqual(new Set(a).size, 1);
    assert.deepEqual(keepsakeTwinkle(1234, false), [1, 1, 1]);
  });
});

describe('the keepsake and the badge, once a season', () => {
  it('is due to a helper once a season (kept by year)', () => {
    assert.equal(keepsakeDue({ helped: true, kept: {}, year: '2026' }), true);
    assert.equal(keepsakeDue({ helped: true, kept: { 2026: true }, year: '2026' }), false);
    assert.equal(keepsakeDue({ helped: true, kept: { 2026: true }, year: '2027' }), true);
    assert.equal(keepsakeDue({ helped: false, kept: {}, year: '2026' }), false);
    assert.equal(keepsakeDue({ helped: true, kept: {}, year: '' }), false);
    assert.equal(treeYear('xmas-tree-2026'), '2026');
    assert.equal(treeYear('job-k-xmas-tree-2026-4'), '');
  });

  it('Tree Lighter: a designed seasonal badge counted per Glitchmas, in the catalog and drawn', () => {
    const b = TREE_BADGES[TREE_BADGE];
    assert.equal(b.category, 'seasonal');
    const [c] = b.conditions;
    assert.equal(`${c.group}:${c.name}`, TREE_BADGE_COUNTER);
    assert.equal(c.num, 1);
    const ach = JSON.parse(readFileSync(pub('assets/content/achievements.json'), 'utf8'));
    const row = ach[TREE_BADGE] || ach.achievements?.[TREE_BADGE] || Object.values(ach).find?.((r) => r?.classTsid === TREE_BADGE);
    assert.ok(row, 'achievements.json carries it (tools/achievement-overrides.mjs)');
    assert.ok(existsSync(pub(`assets/badges/${TREE_BADGE}.webp`)), 'its medallion (tools/badge-art)');
    const specs = JSON.parse(readFileSync(join(root, 'tools/badge-art/badge-specs.json'), 'utf8'));
    assert.ok(JSON.stringify(specs).includes(`"${TREE_BADGE}"`), 'badge-specs.json names it');
  });

  it('the card\'s words match the server\'s (glitchmas_tree.go treeTextKept*)', { skip: !process.env.GRODDLE_SERVER_DIR && !existsSync(join(root, '..', 'groddle-afternoon-server')) && 'needs the server' }, () => {
    const dir = process.env.GRODDLE_SERVER_DIR || join(root, '..', 'groddle-afternoon-server');
    const go = existsSync(join(dir, 'glitchmas_tree.go')) ? readFileSync(join(dir, 'glitchmas_tree.go'), 'utf8') : '';
    if (!go.includes('treeTextKeptLit')) return;
    assert.ok(go.includes(JSON.stringify(TREE_TEXT.keepsake)), 'lit');
    assert.ok(go.includes(JSON.stringify(TREE_TEXT.keepsakeUnlit)), 'unlit');
    assert.ok(go.includes(`"${TREE_KEEPSAKE}"`) && go.includes(`"${TREE_BADGE}"`));
  });
});

describe('the top helpers\' ornaments and the Look', () => {
  it('eleven spots on the pine, clear of the red ornaments, each its own A picture by rank', () => {
    assert.equal(LIGHTER_SPOTS.length, LIGHTERS);
    for (const p of LIGHTER_SPOTS) {
      assert.ok(p.x > 0 && p.x < PINE.fileW && p.y > 0 && p.y < PINE.fileH);
      for (const o of ORNAMENT_SPOTS) assert.ok(Math.hypot(p.x - o.x, p.y - o.y) >= 40, `${p.x},${p.y} near ${o.x},${o.y}`);
    }
    assert.deepEqual([0, 1, 2, 3, 4].map(lighterOrnament), ['gold', 'ice', 'stripe', 'piggy', 'gold']);
    for (const v of ['gold', 'ice', 'stripe', 'piggy']) assert.ok(existsSync(pub(LIGHTER_ART(v))), v);
  });

  it('takes the server\'s lighters, at most eleven, nameless ones out', () => {
    const list = normalizeLighters([...Array.from({ length: 14 }, (_, i) => ({ id: i + 1, name: `P${i}`, cost: 50 - i })), { id: 99, name: '  ' }]);
    assert.equal(list.length, 11);
    assert.deepEqual(list[0], { id: 1, name: 'P0', cost: 50 });
    assert.deepEqual(normalizeLighters(null), []);
  });

  it('the Look names the top helpers and how many more helped', () => {
    const lit = treeLookText(3, true, BULBS, [{ name: 'Ada' }, { name: 'Bo' }], 5);
    assert.match(lit, /5 Glitches helped/);
    assert.match(lit, /Top helpers: Ada, Bo, and 3 more\./);
    assert.match(treeLookText(2, false, 10, [{ name: 'Ada' }], 1), /10 of 66 bulbs strung\. Top helpers: Ada\./);
    assert.doesNotMatch(treeLookText(0, false, 0, [{ name: 'Ada' }], 1), /Top helpers/);
  });
});

describe('Admire, the Calendar and the Map', () => {
  it('Admire is +11 mood once a game day', () => {
    assert.equal(ADMIRE_MOOD, 11);
    assert.equal(admireDue('', '0034-03-01'), true);
    assert.equal(admireDue('0034-03-01', '0034-03-01'), false);
    assert.equal(admireDue('0034-03-01', '0034-03-02'), true);
  });

  it('the Calendar line and the Map pin follow the tree', () => {
    assert.match(TREE_TEXT.calendar(2, 23), /23 of 66 bulbs strung/);
    assert.match(TREE_TEXT.calendar(3, 66), /is lit/);
    assert.equal(TREE_TEXT.mapPin(3, 66), 'Glitchmas Tree: lit');
    const cal = readFileSync(pub('js/features/calendar-feature.js'), 'utf8');
    assert.match(cal, /query\?\.\('glitchmasTreeLine', engine\)/);
    const map = readFileSync(pub('js/map-graph.js'), 'utf8');
    assert.match(map, /map-event-pin/);
    assert.match(readFileSync(pub('game.js'), 'utf8'), /features\.query\('mapEventPin'/);
  });

  it('no em dashes in the words players read', () => {
    const words = [...Object.values(TREE_TEXT).filter((v) => typeof v === 'string'), TREE_TEXT.admired(11), TREE_TEXT.calendar(2, 1), KEEPSAKE_ITEM.desc, TREE_BADGES[TREE_BADGE].desc];
    for (const w of words) assert.doesNotMatch(w, /—/, w);
  });
});

const skipPhp = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');

describe('the console\'s Glitchmas Tree card (site)', { skip: skipPhp }, () => {
  const php = (body, input = {}) => JSON.parse(String(execFileSync(PHP, ['-r', `
    require ${JSON.stringify(SITE_DIR)} . '/src/AdminGlitchmasTree.php';
    use Groddle\\Minn\\AdminGlitchmasTree;
    $in = json_decode(stream_get_contents(STDIN), true);
    ${body}`], { input: JSON.stringify(input) })));

  it('administrators only, registered, loaded on the console, each press logged', () => {
    const src = readFileSync(sitePath('src/AdminGlitchmasTree.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/glitchmas-tree', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/glitchmas-tree', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(src, /AdminConsole::recordAction\(\$this->minn->db, \$admin->id, 0, self::KIND,/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminGlitchmasTree\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /glitchmas-tree\.js\?v=" \. self::XMAS_ASSET_KEY/);
  });

  it('sends only a size from 0.5 to 2, set it out, or start again', () => {
    const out = php(`echo json_encode(array_map(fn ($b) => AdminGlitchmasTree::callOf($b), $in['b']));`, {
      b: [{ op: 'scale', scale: 1.5 }, { op: 'scale', scale: 3 }, { op: 'scale', scale: '1' }, { op: 'spawn', scale: 2 }, { op: 'reset' }, { op: 'clear' }, {}],
    });
    assert.deepEqual(out, [{ op: 'scale', scale: 1.5 }, null, null, { op: 'spawn' }, { op: 'reset' }, null, null]);
  });

  it('reads the server\'s answer, checked; the log\'s kind and delivery fit their columns', () => {
    const out = php(`echo json_encode([AdminGlitchmasTree::statusOf($in['a']), AdminGlitchmasTree::statusOf(null), array_map(fn ($a) => AdminGlitchmasTree::deliveryOf($a), $in['d']), AdminGlitchmasTree::KIND]);`, {
      a: { status: 'ok', season: true, enabled: true, job: 'xmas-tree-2026', scale: 1.5, phase: 3, phases: 3, done: 0, bulbs: 23, helpers: 9, scalable: false, extra: 'x' },
      d: [{ status: 'ok' }, { status: 'started' }, { status: 'off-season' }, { status: 'none' }, null],
    });
    assert.equal(out[0].job, 'xmas-tree-2026');
    assert.equal(out[0].bulbs, 23);
    assert.equal(out[0].extra, undefined);
    assert.equal(out[1].server, 'down');
    assert.deepEqual(out[2], ['live', 'started', 'closed', 'none', 'down']);
    assert.ok(out[3].length <= 12);
    for (const d of out[2]) assert.ok(d.length <= 8, d);
  });

  it('the card\'s words and the Activity log line', async () => {
    const card = await import(pathToFileURL(sitePath('console/glitchmas-tree.js')).href);
    assert.match(card.treeWords({ server: 'up', enabled: true, season: true, job: 'xmas-tree-2026', phase: 3, phases: 3, bulbs: 23, helpers: 9, scale: 1.5 }), /phase 3 of 3, 23 of 66 bulbs, 9 helpers\. Size 1\.5x\./);
    assert.match(card.treeWords({ server: 'up', enabled: true, season: false }), /December 12/);
    assert.match(card.pressWords('scale', { delivery: 'started' }), /Too late/);
    const con = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(con.xmasTreeLogWords({ op: 'scale', scale: 1.5, job: 'xmas-tree-2026' }, 'live'), 'sized the Glitchmas Tree 1.5x (xmas-tree-2026)');
    assert.match(con.xmasTreeLogWords({ op: 'reset' }, 'none'), /^tried: start the Glitchmas Tree again \(no tree stands\)$/);
  });
});

void HAS_SITE;
