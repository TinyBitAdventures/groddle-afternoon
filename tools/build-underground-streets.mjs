/**
 * #1289: which streets are underground, read from each street's own art, for js/indoors.js (no snow, rain,
 * sun or moon in a cave). Glitchmas snow fell in Blue Mountain Bore: indoors.js knew caves only by hub
 * (sky-clock.js NO_SKY_HUBS) or by a cave word in the name, and Tiny Speck's caves mostly have neither.
 *
 * A street is underground when its back art (the layers behind the avatar, z < 0) says so, by any of:
 *
 * - "rock sky": the farthest layer with art is underground art (ug_*) across at least ROCK_SKY of its
 *   width (Blue Mountain Bore, the Massadoe, Callopee and Pollokoo caverns);
 * - "cave ceiling": cave-ceiling art (ug_wall*, roots_ug, penaltybox_roof) that reaches the top
 *   CEILING_TOP of its layer spans at least CEILING of the street's width, across the back layers
 *   (Annam Angst, Jee Guru: an open-sky backdrop behind a rock roof);
 * - "dark rock": the sky gradient is unlit (both ends under DARK luminance, so no sky colour) and cave art
 *   (ug_*, roots_ug, penaltybox_*, stalagmite*) is at least DARK_ART of the back layers' art by area
 *   (Doolshe Teff: dark caverns walled with rock faces and stalactites);
 * - "bog cave": one back layer is the bog's own cave wall (back_cave_texture) across at least BOG_CAVE of its
 *   width (Quinmchary, Gooliv Naven: Shimla Mirch and Kalavana's underground streets, which use no ug_* art).
 *   Seela Latta's wall covers under half: a cave mouth under open sky, so it keeps its weather.
 *
 * The thresholds were measured over every street in assets/streets (the margins are in
 * tests/underground-streets.test.js). Cave mouths, part cave and part open sky, keep their sky: MOUTHS.
 *
 *   node tools/build-underground-streets.mjs          write public/js/underground-streets.js
 *   node tools/build-underground-streets.mjs --check  exit 1 if it is stale
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const outPath = join(root, 'public/js/underground-streets.js');
const check = process.argv.includes('--check');

export const ROCK_SKY = 0.9;
export const CEILING = 0.5;
export const CEILING_TOP = 0.2;
export const DARK = 0.2;
export const DARK_ART = 0.05;
export const BOG_CAVE = 0.9;

/** Cave mouths: rock roof over part of the street, open sky over the rest (#1289 trace); snow still falls. */
export const MOUTHS = Object.freeze({
  GHFET4I773D2OUU: 'Awasa Wash (Pollokoo)',
  GHFHR6S923D2RL9: 'ZilZiil Zeal (Pollokoo)',
  GA5S22147DH2QGH: 'Abesh Litcha (Massadoe)',
});

const UG = /^ug_/i;
const CEILING_ART = /^(ug_wall|roots_ug|penaltybox_roof)/i;
const BOG_WALL = /^back_cave_texture/i;
const CAVE_ART = /^(ug_|roots_ug|penaltybox_|stalagmite)/i;

/** Length of the union of [a, b] intervals. */
function unionLength(spans) {
  const sorted = spans.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of sorted) {
    if (b <= end) continue;
    total += b - Math.max(a, end);
    end = b;
  }
  return total;
}

/** A deco's span across its layer, 0..1. */
const span = (d, w) => [Math.max(0, (d.x - d.w / 2) / w), Math.min(1, (d.x + d.w / 2) / w)];

/** Relative luminance (0..1) of a 6-digit hex colour, or null. */
function luminance(hex) {
  if (!/^[0-9a-f]{6}$/i.test(String(hex || ''))) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** PURE: the three measures for one street JSON. */
export function undergroundMeasures(street) {
  const back = (street.layers || []).filter((l) => Number(l.z ?? 0) < 0).sort((a, b) => a.z - b.z);
  const far = back.find((l) => (l.decos || []).length > 0) || null;
  const rockSky = far ? unionLength(far.decos.filter((d) => UG.test(d.sprite || '')).map((d) => span(d, far.w || 1))) : 0;
  const bogCave = Math.max(0, ...back.map((l) => unionLength((l.decos || []).filter((d) => BOG_WALL.test(d.sprite || '')).map((d) => span(d, l.w || 1)))));
  const ceilingSpans = [];
  let area = 0;
  let caveArea = 0;
  for (const l of back) {
    const h = l.h || 1000;
    for (const d of l.decos || []) {
      const a = (d.w || 0) * (d.h || 0);
      area += a;
      if (CAVE_ART.test(d.sprite || '')) caveArea += a;
      if (!CEILING_ART.test(d.sprite || '')) continue;
      const turned = Math.abs((((d.r || 0) % 360) + 360) % 360 - 180) < 30;
      const top = turned ? d.y : d.y - d.h;
      if (top / h <= CEILING_TOP) ceilingSpans.push(span(d, l.w || 1));
    }
  }
  const lums = [luminance(street.gradient?.top), luminance(street.gradient?.bottom)].filter((v) => v !== null);
  return {
    rockSky: Math.round(rockSky * 1000) / 1000,
    ceiling: Math.round(unionLength(ceilingSpans) * 1000) / 1000,
    sky: lums.length ? Math.round(Math.max(...lums) * 1000) / 1000 : null,
    bogCave: Math.round(bogCave * 1000) / 1000,
    caveArt: area ? Math.round((caveArea / area) * 1000) / 1000 : 0,
  };
}

/** PURE: why the street is underground ('rock sky', 'cave ceiling', 'dark rock', 'bog cave'), or null. */
export function undergroundRule(m) {
  if (m.rockSky >= ROCK_SKY) return 'rock sky';
  if (m.ceiling >= CEILING) return 'cave ceiling';
  if (m.sky !== null && m.sky < DARK && m.caveArt >= DARK_ART) return 'dark rock';
  if (m.bogCave >= BOG_CAVE) return 'bog cave';
  return null;
}

export function buildUnderground() {
  const rows = {};
  for (const f of readdirSync(streetsDir).sort()) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const street = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
    if (!street.tsid || Object.prototype.hasOwnProperty.call(MOUTHS, street.tsid)) continue;
    const rule = undergroundRule(undergroundMeasures(street));
    if (rule) rows[street.tsid] = rule;
  }
  return rows;
}

function render(rows) {
  const lines = Object.keys(rows).sort().map((t) => `  ${t}: '${rows[t]}',`);
  return `// Generated by tools/build-underground-streets.mjs from assets/streets: never edit by hand.
/**
 * #1289: the streets drawn as underground (caves), read from their own art; js/indoors.js calls them
 * inside, so no snow, rain, sun or moon. { [tsid]: the rule that matched: 'rock sky', 'cave ceiling',
 * 'dark rock' or 'bog cave' }. The rules and their thresholds are in the builder.
 */
export const UNDERGROUND_STREETS = Object.freeze({
${lines.join('\n')}
});
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = render(buildUnderground());
  let before = '';
  try {
    before = readFileSync(outPath, 'utf8');
  } catch {
    /* new file */
  }
  const stale = before !== text;
  if (!check && stale) writeFileSync(outPath, text);
  console.log(`${check ? (stale ? 'stale' : 'fresh') : stale ? 'wrote' : 'unchanged'}: public/js/underground-streets.js (${Object.keys(buildUnderground()).length} streets)`);
  if (check && stale) process.exit(1);
}
