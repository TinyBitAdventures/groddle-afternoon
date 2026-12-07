#!/usr/bin/env node
/**
 * #1060 follow-up (players walked under the porch boards, not on them): where Tiny Speck ran a walk line over
 * the branch boards (platform_branch_boards_01_g1), measured from every placed copy in the 2012 street files
 * (../streets/mnt/stos/location_data/G*.xml: the middleground's decos and its platform_lines), as px above the
 * deco's foot in the sprite's own 184.2 px height, at fractions of its width (h_flip read back to the art's
 * own left). One median per fraction. js/treehouse.js TREEHOUSE_PORCH_LINE holds the answer; the porches of
 * Doon Way Treehouses (js/treehouse-quarter.js) and the treehouse's back ledge both stand on it.
 *
 * A copy's line at a fraction: the platform line spanning that x within the deco's height (its foot up to its
 * top, 40 px over); of two, the higher (the boards' face; a lower one is the ground or a branch under them).
 *
 *   node tools/build-treehouse-porch-line.mjs            print the medians (and how many copies each)
 *   node tools/build-treehouse-porch-line.mjs --check    exit 1 when TREEHOUSE_PORCH_LINE differs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR } from './repos.mjs';

export const BOARDS = 'platform_branch_boards_01_g1';
/** The sprite's own height (the deco manifest's), the unit the line is kept in. */
export const BOARDS_NATIVE_H = 184.2;
export const PORCH_LINE_FX = Object.freeze([0.06, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.94]);
export const LOCATION_XML = process.env.GRODDLE_LOCATION_XML || join(GAME_DIR, '..', 'streets/mnt/stos/location_data');

/** A Glitch location file's objects as a tree ({ id, kids, vals }: ints, strs and bools by id). PURE. */
export function parseLocation(src) {
  const root = { id: '#root', kids: [], vals: {} };
  const stack = [root];
  const re = /<object id="([^"]*)">|<\/object>|<(int|str|bool) id="([^"]*)">([^<]*)<\/\2>|<(int|str|bool) id="([^"]*)"\s*\/>/g;
  let m;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) {
      const o = { id: m[1], kids: [], vals: {} };
      top.kids.push(o);
      stack.push(o);
    } else if (m[0] === '</object>') {
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      top.vals[m[3]] = m[2] === 'int' ? Number(m[4]) : m[2] === 'bool' ? m[4] === 'true' : m[4];
    }
  }
  return root;
}

const child = (o, id) => o?.kids.find((k) => k.id === id) || null;
function* walk(o) {
  for (const k of o.kids) {
    yield k;
    yield* walk(k);
  }
}

/** One street file's measurements: [{ fx, up }] per placed, unrotated copy of the boards. PURE. */
export function measureLocation(src) {
  const root = parseLocation(src);
  let mg = null;
  for (const o of walk(root)) if (o.id === 'middleground') { mg = o; break; }
  if (!mg) return [];
  const lines = (child(mg, 'platform_lines')?.kids || []).map((p) => {
    const s = child(p, 'start')?.vals;
    const e = child(p, 'end')?.vals;
    if (!s || !e) return null;
    return s.x <= e.x ? [s.x, s.y, e.x, e.y] : [e.x, e.y, s.x, s.y];
  }).filter(Boolean);
  const out = [];
  for (const o of walk(mg)) {
    const v = o.vals;
    if (v.sprite_class !== BOARDS || (v.r || 0) !== 0) continue;
    for (const fx of PORCH_LINE_FX) {
      const px = v.x + ((v.h_flip ? 1 - fx : fx) - 0.5) * v.w;
      let best = null;
      for (const [x1, y1, x2, y2] of lines) {
        if (px < x1 || px > x2) continue;
        const ly = y1 + ((y2 - y1) * (px - x1)) / (x2 - x1 || 1);
        if (ly < v.y - v.h - 40 || ly > v.y + 20) continue;
        if (best === null || ly < best) best = ly;
      }
      if (best !== null) out.push({ fx, up: ((v.y - best) * BOARDS_NATIVE_H) / v.h });
    }
  }
  return out;
}

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

/** Every street's measurements gathered: { line: [[fx, up]], counts, copies, streets }, or null without the files. */
export function measureAll(dir = LOCATION_XML) {
  if (!existsSync(dir)) return null;
  const by = new Map(PORCH_LINE_FX.map((fx) => [fx, []]));
  let streets = 0;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.xml')).sort()) {
    const src = readFileSync(join(dir, f), 'utf8');
    if (!src.includes(BOARDS)) continue;
    const got = measureLocation(src);
    if (got.length) streets += 1;
    for (const { fx, up } of got) by.get(fx).push(up);
  }
  return {
    line: PORCH_LINE_FX.map((fx) => [fx, Math.round(median(by.get(fx)))]),
    counts: PORCH_LINE_FX.map((fx) => by.get(fx).length),
    streets,
  };
}

async function main(argv) {
  const got = measureAll();
  if (!got) {
    console.error(`no street files at ${LOCATION_XML} (set GRODDLE_LOCATION_XML)`);
    process.exit(2);
  }
  const { TREEHOUSE_PORCH_LINE } = await import('../public/js/treehouse.js?v=77b2885f');
  const want = JSON.stringify(got.line);
  const have = JSON.stringify(TREEHOUSE_PORCH_LINE);
  console.log(`${got.streets} streets; per fraction: ${PORCH_LINE_FX.map((fx, i) => `${fx} ${got.line[i][1]} (${got.counts[i]})`).join(', ')}`);
  console.log(`TREEHOUSE_PORCH_LINE = ${want}`);
  if (argv.includes('--check') && want !== have) {
    console.error(`js/treehouse.js TREEHOUSE_PORCH_LINE is ${have}; the street files say ${want}`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2));
