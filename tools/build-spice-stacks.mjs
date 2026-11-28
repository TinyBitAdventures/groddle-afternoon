/**
 * #777: the spice stacks that lay on the ground of Glitch's streets. Writes
 * public/js/spice-stacks-data.js (SPICE_STACKS, SPICE_LEFT_OUT) for js/spice-stacks.js.
 *
 * Source: the 2012-12 location files (../streets/mnt/stos/location_data/L<tsid>.xml) list every item
 * lying on a street in `<objrefs id="items">`, a spice stack by its label (Camphor, Turmeric, ...).
 * build-street-ecology.mjs keeps only the classes it maps, so these were dropped. A stack is a
 * spice when its class is in js/pack-slots-data.js SPICE_CLASSES (GameServerJS items/<class>.js
 * `label` names it). The 25 spice stacks on public streets are sorted three ways:
 *
 * - laid (SPICE_STACKS): a street whose location file also lists a `spawner` (items/spawner.js
 *   22-32: spawn_count 1, max_count 1; its spawn_class and interval were lost, register G44b), so
 *   the stack came back after a pickup. East Spice (5) and Flipside (2).
 * - party-space (SPICE_LEFT_OUT): a Party Space template; js/party-spaces.js already lays these as
 *   goods on their spawners. The build stops if a template's goods disagree with its file.
 * - no-spawner (SPICE_LEFT_OUT): a street with no spawner at all (uutiif, the end-of-game junk pile
 *   of player drops), so the stack was a player's, like the emblems and bags the brief leaves out.
 *
 * Where each stack lay was not archived: an objref carries only its tsid and label, and the
 * spawners' x/y went with their settings. The placement rule (ours, inventions spice-stack-spots):
 * each stack lies at the foot of one of the street's own plants (a middleground deco named tree,
 * bush, cactus, plant, shrub or trunk, not a house), on the first floor at or below the deco's foot, skipping
 * plants within 300 px of a signpost; the street's N stacks take N plants spread evenly left to
 * right (plant floor((k + 0.5) * P / N) of P), in the file's order. One stack of 1, as spawner.js.
 *
 * Run from the game repo root (needs ../streets and ../glitch-GameServerJS beside the repo):
 *   node tools/build-spice-stacks.mjs           (write)
 *   node tools/build-spice-stacks.mjs --check   (fail when stale)
 */

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_DIR } from './repos.mjs';

import { SPICE_CLASSES } from '../public/js/pack-slots-data.js?v=800f664c';
import { PARTY_SPACES } from '../public/js/party-spaces.js?v=91ce15c5';
import { isStandable, platformYAt, platformsScreen, worldToScreen } from '../public/js/street-model.js?v=a9a05f9d';

const LOCATIONS = process.env.GRODDLE_LOCATION_XML || join(GAME_DIR, '..', 'streets/mnt/stos/location_data');
const GSJS_ITEMS = join(process.env.GRODDLE_GSJS || join(GAME_DIR, '..', 'glitch-GameServerJS'), 'items');
const STREETS = join(GAME_DIR, 'public/assets/streets');
const OUT = join(GAME_DIR, 'public/js/spice-stacks-data.js');

/** A plant's deco: a tree, bush, cactus, plant, shrub or trunk, not a house built in one (cl2_houseTrunk). */
const PLANT = /^(?!.*house).*(tree|bush|cactus|plant|shrub|trunk)/i;
const SIGNPOST_CLEAR = 300;
/** How far under a plant's foot its floor may lie (Ix's gear trees stand in front of a ground strip). */
const FLOOR_BELOW = 300;

const decode = (s) => s.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

async function spiceLabels() {
  const byLabel = new Map();
  for (const cls of SPICE_CLASSES) {
    const src = await readFile(join(GSJS_ITEMS, `${cls}.js`), 'utf8');
    const m = /^var label = "([^"]*)"/m.exec(src);
    if (m) byLabel.set(m[1], cls);
  }
  return byLabel;
}

/** The floor a stack at the foot of `deco` rests on (screen space), or null. */
function plantSpot(street, plats, deco) {
  const foot = worldToScreen(street, deco.x, deco.y);
  const x = Math.round(foot.x);
  const ys = plats.map((p) => platformYAt(p, x, 0)).filter((y) => y != null && y >= foot.y - 20 && y <= foot.y + FLOOR_BELOW);
  if (!ys.length) return null;
  return { x, y: Math.round(Math.min(...ys)) };
}

function placeOnStreet(street, n) {
  const plats = platformsScreen(street).filter(isStandable);
  const posts = (street.signposts || []).map((p) => p.x - street.bounds.l);
  const mg = (street.layers || []).find((l) => l.name === 'middleground');
  const plants = [];
  for (const deco of mg?.decos || []) {
    if (!PLANT.test(deco.sprite || '')) continue;
    const spot = plantSpot(street, plats, deco);
    if (!spot || posts.some((x) => Math.abs(x - spot.x) < SIGNPOST_CLEAR)) continue;
    if (plants.some((p) => p.x === spot.x)) continue;
    plants.push({ ...spot, by: deco.sprite });
  }
  plants.sort((a, b) => a.x - b.x);
  if (plants.length < n) throw new Error(`${street.label}: ${n} spice stacks but only ${plants.length} plants to lay them by`);
  return Array.from({ length: n }, (_, k) => plants[Math.floor(((k + 0.5) * plants.length) / n)]);
}

export async function spiceStacks() {
  const labels = await spiceLabels();
  const index = JSON.parse(await readFile(join(STREETS, 'index.json'), 'utf8')).streets;
  const tsids = Array.isArray(index) ? index.map((s) => s.tsid) : Object.keys(index);
  const party = new Map(Object.values(PARTY_SPACES).map((s) => [s.streetTsid, s]));
  const laid = [];
  const leftOut = [];
  for (const tsid of tsids.sort()) {
    const file = join(LOCATIONS, `L${tsid.slice(1)}.xml`);
    if (!existsSync(file)) continue;
    const xml = await readFile(file, 'utf8');
    if (/<bool id="is_instance">true<\/bool>/.test(xml)) continue;
    const lines = xml.split('\n');
    const start = lines.findIndex((l) => /<objrefs id="items">/.test(l));
    if (start < 0) continue;
    const found = [];
    let spawners = 0;
    for (let i = start + 1; i < lines.length && !/<\/objrefs>/.test(lines[i]); i++) {
      const m = /tsid="([^"]+)" label="([^"]*)"/.exec(lines[i]);
      if (!m) continue;
      const label = decode(m[2]);
      if (label === 'spawner') spawners += 1;
      const cls = labels.get(label);
      if (cls) found.push({ item: m[1], classTsid: cls, line: i + 1 });
    }
    if (!found.length) continue;
    const streetLabel = decode(/label="([^"]*)"/.exec(lines[0])[1]);
    const space = party.get(tsid);
    if (space) {
      const want = {};
      for (const f of found) want[f.classTsid] = (want[f.classTsid] || 0) + 1;
      const have = {};
      for (const g of space.goods) if (SPICE_CLASSES.has(g.classTsid)) have[g.classTsid] = g.count;
      if (JSON.stringify(Object.entries(want).sort()) !== JSON.stringify(Object.entries(have).sort())) {
        throw new Error(`${space.label}: the file's spices ${JSON.stringify(want)} are not js/party-spaces.js goods ${JSON.stringify(have)}`);
      }
      for (const f of found) leftOut.push({ street: tsid, label: streetLabel, classTsid: f.classTsid, item: f.item, line: f.line, why: 'party-space' });
      continue;
    }
    if (!spawners) {
      for (const f of found) leftOut.push({ street: tsid, label: streetLabel, classTsid: f.classTsid, item: f.item, line: f.line, why: 'no-spawner' });
      continue;
    }
    const street = JSON.parse(await readFile(join(STREETS, `${tsid}.json`), 'utf8'));
    const spots = placeOnStreet(street, found.length);
    found.forEach((f, k) => {
      laid.push({ street: tsid, label: street.label, classTsid: f.classTsid, count: 1, x: spots[k].x, y: spots[k].y, by: spots[k].by, item: f.item, line: f.line });
    });
  }
  return { laid, leftOut };
}

const row = (o) => `  { ${Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')} },`;

export async function spiceStacksModule() {
  const { laid, leftOut } = await spiceStacks();
  return [
    '/* Generated by tools/build-spice-stacks.mjs from the 2012-12 location files and GameServerJS items (CC0). Do not edit. */',
    '',
    '/**',
    ' * Spice stacks lying on public streets with a spawner (#777): street, its name, class, count, feet',
    ' * x/y in screen space, the plant it lies by (ours: positions were not archived), and the archived',
    ' * item tsid and its line in L<tsid>.xml. The index is the spot id client and server share.',
    ' */',
    'export const SPICE_STACKS = Object.freeze([',
    ...laid.map(row),
    '].map((r) => Object.freeze(r)));',
    '',
    '/** The other archived spice stacks: why: party-space (js/party-spaces.js goods) | no-spawner (a player drop). */',
    'export const SPICE_LEFT_OUT = Object.freeze([',
    ...leftOut.map(row),
    '].map((r) => Object.freeze(r)));',
    '',
  ].join('\n');
}

async function main() {
  const text = await spiceStacksModule();
  if (process.argv.includes('--check')) {
    const now = await readFile(OUT, 'utf8').catch(() => '');
    if (now !== text) {
      console.error(`${OUT} is stale: run node tools/build-spice-stacks.mjs`);
      process.exit(1);
    }
    console.log(`${OUT} is current`);
    return;
  }
  await writeFile(OUT, text);
  const { laid, leftOut } = await spiceStacks();
  console.log(`${laid.length} spice stacks laid, ${leftOut.length} left out -> ${OUT}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
