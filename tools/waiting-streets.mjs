/**
 * The streets that wait to open (public/js/quarter.js WAITING_QUARTERS), and every street that changes on the day they do
 * (QUARTER_ENDS_OPEN): their blocks, their parent street with its sign, the two model homes in their row, and the older
 * quarters' blocks with the signposts at their ends. Built in memory from the game's own files; nothing here is written into
 * the game while they wait (tests/model-quarter.test.js).
 *
 *   node tools/build-rebuilt-rooms.mjs --waiting=<dir>       writes them to <dir>, a folder outside public/: the street
 *                                                            files, index.json with their rows, and quarters.json as the
 *                                                            realtime server would have it
 *
 * In a test or a script: `const { files } = buildWaiting()`, and `await routeWaiting(page)` to play on them in Chrome.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUARTERS, WAITING_QUARTERS, quarterIndexEntry } from '../public/js/quarter.js?v=16fc30c2';
import { buildModelHomes } from './model-home/build.mjs';
import { buildQuarter } from './quarter-streets.mjs';
import { quartersData } from './build-realtime-quarters.mjs';

const gameDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const streetsDir = join(gameDir, 'assets', 'streets');

/** @returns {{ files: Record<string, string>, streets: Record<string, object>, quarters: object, graph: object }} each file that differs from the game's, by name */
export function buildWaiting() {
  const now = (file) => readFileSync(join(streetsDir, file), 'utf8');
  const next = new Map();
  const raw = (file) => next.get(file) ?? now(file);
  const read = (file) => JSON.parse(raw(file));
  const index = read('index.json');
  for (const quarter of [...QUARTERS.filter((q) => q.style !== 'apartment'), ...WAITING_QUARTERS]) {
    const { rooms, parent } = buildQuarter(quarter, { read, open: true });
    for (const room of rooms) {
      next.set(`${room.tsid}.json`, `${JSON.stringify(room)}\n`);
      index.streets[room.tsid] = quarterIndexEntry(room);
    }
    next.set(`${quarter.parent}.json`, `${JSON.stringify(parent)}\n`);
  }
  next.set('index.json', `${JSON.stringify(index, null, 2)}\n`);
  for (const [file, text] of Object.entries(buildModelHomes({ raw, open: true }).files)) next.set(file, text);
  const same = (file, text) => {
    try {
      return now(file) === text;
    } catch {
      return false; // a street the game does not have yet
    }
  };
  const files = Object.fromEntries([...next].filter(([file, text]) => !same(file, text)));
  const streets = Object.fromEntries(Object.entries(files).filter(([file]) => file !== 'index.json').map(([file, text]) => [file.slice(0, -5), JSON.parse(text)]));
  return { files, streets, quarters: quartersData({ read }), graph: graphWith(streets) };
}

/** The game's road graph with these streets' own roads in it (tools/build-signpost-graph.mjs makes it for good): without them the page takes each for a dead end. */
function graphWith(streets) {
  const graph = JSON.parse(readFileSync(join(gameDir, 'assets', 'content', 'signpost-graph.json'), 'utf8'));
  for (const [tsid, s] of Object.entries(streets)) {
    const to = [...s.signposts.flatMap((p) => p.connects), ...(s.doors || []).map((d) => d.connect).filter(Boolean)].map((c) => `G${c.tsid.slice(1)}`);
    graph.streets[tsid] = [...new Set(to)].filter((t) => t !== tsid).sort();
  }
  return graph;
}

/** Write them to `dir`, which may not be in the game. The names written. */
export function writeWaiting(dir) {
  const out = resolve(dir || '');
  if (!dir || !relative(gameDir, out).startsWith('..')) throw new Error('--waiting=<dir> takes a folder outside public/: these streets are not open');
  mkdirSync(out, { recursive: true });
  const { files, quarters } = buildWaiting();
  for (const [file, text] of Object.entries(files)) writeFileSync(join(out, file), text);
  writeFileSync(join(out, 'quarters.json'), `${JSON.stringify(quarters)}\n`);
  return [...Object.keys(files), 'quarters.json'];
}

/** A Playwright page (or context) that gets these street files where the game asks for its own. */
export async function routeWaiting(page, { files, graph } = buildWaiting()) {
  await page.route(/\/assets\/content\/signpost-graph\.json/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(graph) }));
  await page.route(/\/assets\/streets\/[A-Za-z0-9_]+\.json/, (route) => {
    const body = files[/([A-Za-z0-9_]+\.json)/.exec(new URL(route.request().url()).pathname.split('/').pop())[1]];
    return body ? route.fulfill({ contentType: 'application/json', body }) : route.continue();
  });
}
