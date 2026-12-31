/**
 * The streets that wait to open (public/js/quarter.js WAITING_QUARTERS), and every street that changes on the day they do
 * (QUARTER_ENDS_OPEN): their blocks, their parent street with its sign, the two model homes in their row, and the older
 * quarters' blocks with the signposts at their ends. Built in memory from the game's own files; nothing here is written into
 * the game while they wait (tests/model-quarter.test.js).
 *
 *   node tools/build-rebuilt-rooms.mjs --waiting=<dir>       writes them to <dir>, a folder outside public/: the street
 *                                                            files, index.json with their rows, and quarters.json as the
 *                                                            realtime server would have it
 *   node tools/waiting-streets.mjs --local[=<site folder>]   lays them on a development site (~/Cove/Sites/groddle.localhost
 *                                                            by default) so they can be played there. Run it after every
 *                                                            sync of the game (the sync takes them off again) and before
 *                                                            tools/deploy/build-id.mjs. It refuses a folder that is not
 *                                                            a .localhost site's
 *
 * In a test or a script: `const { files } = buildWaiting()`, and `await routeWaiting(page)` to play on them in Chrome.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUARTERS, WAITING_QUARTERS, quarterIndexEntry } from '../public/js/quarter.js?v=b9a3a827';
import { buildModelHomes, buildSnowHomes } from './model-home/build.mjs';
import { buildQuarter } from './quarter-streets.mjs';
import { quartersData } from './build-realtime-quarters.mjs';
import { shortHash } from './data-versions/build.mjs';

const gameDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const streetsDir = join(gameDir, 'assets', 'streets');
const SNOW_ART_DIR = join(gameDir, '..', 'tools', 'snow-home', 'art');

/** @returns {{ files: Record<string, string>, streets: Record<string, object>, quarters: object, graph: object, interiors: Record<string, string>, lab: string[] }} each file that differs from the game's, by name; `interiors` by path; `lab` the streets only testers may join */
export function buildWaiting() {
  const now = (file) => readFileSync(join(streetsDir, file), 'utf8');
  const next = new Map();
  const raw = (file) => next.get(file) ?? now(file);
  const read = (file) => JSON.parse(raw(file));
  const index = read('index.json');
  for (const quarter of [...QUARTERS.filter((q) => q.style !== 'apartment' || q.outdoors), ...WAITING_QUARTERS]) {
    const { rooms, parent } = buildQuarter(quarter, { read, open: true });
    for (const room of rooms) {
      next.set(`${room.tsid}.json`, `${JSON.stringify(room)}\n`);
      index.streets[room.tsid] = quarterIndexEntry(room);
    }
    next.set(`${quarter.parent}.json`, `${JSON.stringify(parent)}\n`);
  }
  const snow = buildSnowHomes();
  for (const { home, row, street } of snow.homes) {
    index.streets[home.tsid] = row;
    next.set(`${home.tsid}.json`, `${JSON.stringify(street)}\n`);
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
  return { files, streets, quarters: quartersData({ read }), graph: graphWith(streets), interiors: snow.interiors, lab: snow.homes.map((h) => h.home.tsid) };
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

/** What the realtime server reads on a development site (its waiting.go, GRODDLE_WAITING_HOMES): each waiting block's row, where its roads land, and the Lab's homes. PURE. */
export function realtimeWaiting({ streets, quarters, lab = [] }) {
  const out = Object.fromEntries(lab.map((tsid) => [tsid, { lab: true, entries: [] }]));
  const at = (tsid) => (out[`G${tsid.slice(1)}`] ??= { entries: [] });
  for (const [tsid, s] of Object.entries(streets)) {
    const own = s.quarter?.waiting === true;
    if (own) {
      at(tsid).quarter = quarters.streets[tsid];
      for (const p of s.signposts) at(tsid).entries.push([p.x - s.bounds.l, p.y - s.bounds.t]);
      for (const l of s.quarter.lots) at(tsid).entries.push([l.x - s.bounds.l, l.ground - s.bounds.t]);
    }
    for (const c of s.signposts.flatMap((p) => p.connects)) if (own || streets[`G${c.tsid.slice(1)}`]?.quarter?.waiting === true) at(c.tsid).entries.push([c.arrive.x, c.arrive.y]);
  }
  return { streets: out };
}

const VERSION_ROW = /^( *)"([^"]+)": "([0-9a-f]{8})",?$/gm;

/** js/data-versions.js with these files' own keys in it, so an open browser fetches the new ones. PURE. */
export function versionsWith(text, keys) {
  const from = text.indexOf('files: {') + 'files: {'.length;
  const to = text.indexOf('\n    }', from);
  const rows = new Map([...text.slice(from, to).matchAll(VERSION_ROW)].map((m) => [m[2], m[3]]));
  for (const [file, key] of Object.entries(keys)) rows.set(file, key);
  const lines = [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([file, key]) => `      ${JSON.stringify(file)}: "${key}",`);
  return `${text.slice(0, from)}\n${lines.join('\n')}${text.slice(to)}`;
}

/** Lays them on the development site in `site`. The names written. */
export function openLocally(site = join(homedir(), 'Cove/Sites/groddle.localhost')) {
  const dir = resolve(site);
  const game = join(dir, 'game');
  if (!basename(dir).endsWith('.localhost') || !existsSync(join(game, 'assets/streets/index.json'))) throw new Error(`${dir} is no .localhost site with the game in game/: these streets open on a development site only`);
  const built = buildWaiting();
  const files = Object.fromEntries(Object.entries(built.files).map(([file, text]) => [`assets/streets/${file}`, text]));
  Object.assign(files, built.interiors);
  files['assets/content/signpost-graph.json'] = `${JSON.stringify(built.graph)}\n`;
  for (const [file, text] of Object.entries(files)) writeFileSync(join(game, file), text);
  // The snow homes' rooms (tools/snow-home/art.mjs).
  cpSync(SNOW_ART_DIR, join(game, 'assets/home-interiors/snow-home'), { recursive: true });
  const versions = join(game, 'js/data-versions.js');
  const text = versionsWith(readFileSync(versions, 'utf8'), Object.fromEntries(Object.entries(files).map(([file, body]) => [file, shortHash(Buffer.from(body))])));
  writeFileSync(versions, text);
  for (const page of ['index.html', 'play/index.html', 'play/online/index.html']) {
    const at = join(game, page);
    if (existsSync(at)) writeFileSync(at, readFileSync(at, 'utf8').replace(/(js\/data-versions\.js\?v=)[0-9a-f]{8}/g, `$1${shortHash(Buffer.from(text))}`));
  }
  const server = join(dir, 'realtime');
  if (existsSync(server)) writeFileSync(join(server, 'waiting-homes.json'), `${JSON.stringify(realtimeWaiting(built))}\n`);
  return [...Object.keys(files), 'js/data-versions.js'];
}

/** A Playwright page (or context) that gets these street files where the game asks for its own. */
export async function routeWaiting(page, { files, graph, interiors } = buildWaiting()) {
  await page.route(/\/assets\/home-interiors\/snow-home/, (route) => {
    const at = new URL(route.request().url()).pathname.replace(/^.*(?=assets\/home-interiors\/)/, '');
    if (interiors[at]) return route.fulfill({ contentType: 'application/json', body: interiors[at] });
    return route.fulfill({ contentType: 'image/webp', path: join(SNOW_ART_DIR, at.replace('assets/home-interiors/snow-home/', '')) });
  });
  await page.route(/\/assets\/content\/signpost-graph\.json/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(graph) }));
  // The streets' own rows, by which the page knows they are laid (js/quarter.js streetLaidHere).
  await page.route(/\/js\/data-versions\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: versionsWith(readFileSync(join(gameDir, 'js/data-versions.js'), 'utf8'), Object.fromEntries(Object.entries(files).map(([file, body]) => [`assets/streets/${file}`, shortHash(Buffer.from(body))]))) }));
  await page.route(/\/assets\/streets\/[A-Za-z0-9_]+\.json/, (route) => {
    const body = files[/([A-Za-z0-9_]+\.json)/.exec(new URL(route.request().url()).pathname.split('/').pop())[1]];
    return body ? route.fulfill({ contentType: 'application/json', body }) : route.continue();
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = process.argv.slice(2).find((a) => a === '--local' || a.startsWith('--local='));
  if (!arg) {
    console.error('node tools/waiting-streets.mjs --local[=<site folder>]');
    process.exit(1);
  }
  const names = openLocally(arg.split('=')[1] || undefined);
  console.log(`${names.length} files: the streets that wait to open are on the development site. Its realtime server needs GRODDLE_WAITING_HOMES=<site>/realtime/waiting-homes.json and a restart.`);
}
