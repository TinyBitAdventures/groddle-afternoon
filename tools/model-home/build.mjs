#!/usr/bin/env node
/**
 * Write the model homes (js/model-home.js MODEL_HOMES and LAB_HOMES, I441): each one's street JSON from its layout, its row in
 * assets/streets/index.json and its arm on the signpost it is reached by, the Lab's snowy street (labStreet), and the empty homes made from two of them
 * (interior.mjs, assets/home-interiors). Nothing else: tools/build-rebuilt-rooms.mjs
 * calls this too, for the streets. readme.md says how a layout is measured and written.
 *
 *   node tools/model-home/build.mjs [--check]     (--check: write nothing, exit 1 when a file is stale)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arrivalInTarget } from '../../public/js/location-navigation.js?v=68e6d462';
import { LAB_HOMES, LAB_STREET, MODEL_STREET, SNOW_MODEL_HOMES, homeRow, leadsRow, modelHomeRows, nextHome } from '../../public/js/model-home.js?v=a21769f4';
import { QUARTER_ENDS_OPEN, QUARTER_PARENT_SIGN_ID, WAITING_QUARTERS, blockChoice, quarterById, soonSignpost } from '../../public/js/quarter.js?v=bad597fd';
import { TESTER_LAB_ARRIVE, TESTER_LAB_ARRIVE_SCREEN } from '../../public/js/tester-lab.js?v=64b7fbce';
import { WINTER_QUARTERS } from '../../public/js/winter-block.js?v=d6c68581';
import { beside, buildWinterQuarter, labWinterStreet, modelWinterStreet } from '../winter-block.mjs';
import { cottageLayout } from './cottages.mjs';
import { withSnowLook } from '../../public/js/snow-homes.js?v=90c10ccc';
import { INTERIORS, WAITING_INTERIORS, homeInterior } from './interior.mjs';
import { arriveSpot, boundsOf, modelHomeIndexEntry, modelHomeStreet, wayArm } from './street.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const streetsDir = join(here, '..', '..', 'public', 'assets', 'streets');
/** Glitch's signposts hold up to five arms. */
const MOST_ARMS = 5;

const jsonHere = (...path) => JSON.parse(readFileSync(join(here, ...path), 'utf8'));
/** A home's layout: its own file (with its `inRow` sign and arrival while it stands in a row), or its size's shell with its style in it. */
export function readLayout(home) {
  const { inRow, ...layout } = jsonHere('layouts', `${home.layout}.json`);
  if (home.row && inRow) Object.assign(layout, inRow);
  if (home.house) layout.furniture = staged(layout.furniture, jsonHere('snow-staging.json')[home.house]);
  return home.style ? cottageLayout(layout, jsonHere('cottage-styles.json')[home.style]) : layout;
}

/** A snow home's furniture with the pieces of its house in place of the layout's (snow-staging.json), each where the other stood. */
function staged(furniture, house) {
  return furniture.map((f) => {
    const own = house?.[f.n];
    if (!own) return f;
    const { w, h, flip, ...at } = f;
    return { ...at, ...own };
  });
}

/** Where a row's front door leads on to: the next home, where its sign lands you. */
function onTo(next) {
  const layout = readLayout(next);
  const arrive = arriveSpot(layout);
  const { l, t } = boundsOf(layout);
  return { tsid: next.source, label: next.label, street: next.tsid, x: arrive.x + l, y: arrive.y + t, arrive };
}

/** Where the last front door of a row leads on to a street (js/model-home.js `onward`): beside its leftmost signpost. */
function onToStreet({ tsid, label }, raw) {
  const street = JSON.parse(raw(`${tsid}.json`));
  const [sign] = [...street.signposts].sort((a, b) => a.x - b.x);
  const at = arrivalInTarget(street, sign.x + 100, sign.y - 4);
  if (!at?.snapped) throw new Error(`no floor beside ${label}'s signpost`);
  return { tsid: `L${tsid.slice(1)}`, label, street: tsid, x: sign.x + 100, y: sign.y, arrive: { x: at.x, y: at.y } };
}

/**
 * Every home's street, its index row, and the texts of all the files, from the files as they are (shared ones keep their
 * layout). `raw` reads a street file's text and `open` takes the rows as they will be; `laid`: the snowy blocks are among the
 * streets it reads, so the street of model houses leads on to them (tools/waiting-streets.mjs).
 */
export function buildModelHomes({ dir = streetsDir, raw = (file) => readFileSync(join(dir, file), 'utf8'), open = QUARTER_ENDS_OPEN, laid = false } = {}) {
  const rows = modelHomeRows(open);
  const all = rows.filter((h) => !h.street);
  const index = JSON.parse(raw('index.json'));
  const ways = new Map();
  const files = {};
  const homes = all.map((home) => {
    const layout = readLayout(home);
    const next = nextHome(home, all);
    if (!ways.has(home.way.tsid)) ways.set(home.way.tsid, JSON.parse(raw(`${home.way.tsid}.json`)));
    const way = ways.get(home.way.tsid);
    const post = way.signposts.find((s) => s.id === home.way.post) || soonPost(home.way, way);
    if (!post) throw new Error(`${home.way.label} has no ${home.way.post}`);
    // The front door lets you out beside the post that brought you.
    const at = arrivalInTarget(way, post.x, post.y);
    if (!at?.snapped) throw new Error(`no floor at ${home.way.label}'s ${home.way.post}`);
    const out = { x: post.x, y: post.y, arrive: { x: at.x, y: at.y } };
    // A row's cottage has a sign of its own: back out, and to every other one of the row.
    const sign = home.row ? [
      { tsid: `L${home.way.tsid.slice(1)}`, label: home.way.label, hub_id: home.hubId, arrive: out.arrive },
      ...homeRow(home, all).filter((h) => h !== home).map((h) => wayArm(h, readLayout(h))),
    ] : [];
    if (sign.length > MOST_ARMS) throw new Error(`${home.label}'s own sign is full`);
    const street = withSnowLook(modelHomeStreet(home, layout, { wayOut: next ? onTo(next) : home.onward ? onToStreet(home.onward, raw) : out, sign }), home.house);
    const arm = wayArm(home, layout, home.row);
    const landing = arrivalInTarget(street, arm.arrive.x + street.bounds.l, arm.arrive.y + street.bounds.t);
    if (!landing?.snapped || Math.abs(landing.y - arm.arrive.y) > 1) throw new Error(`${home.label}: the arm lands off its floor`);
    const was = post.connects.findIndex((c) => c.tsid === arm.tsid);
    // A home that moved to another post (js/model-home.js `opens`) has no arm left on the one it had.
    for (const s of way.signposts) if (s !== post) s.connects = s.connects.filter((c) => c.tsid !== arm.tsid);
    if (leadsRow(home, all)) {
      const block = post.connects.findIndex(blockChoice); // on a quarter's sign they come before its blocks
      if (was < 0) post.connects.splice(block < 0 ? post.connects.length : block, 0, arm);
      else post.connects[was] = arm;
    }
    if (post.connects.length > MOST_ARMS) throw new Error(`${home.way.label}'s ${home.way.post} is full`);
    return { home, layout, street };
  });
  // The street of model houses in the snow, and the homes behind its doors.
  const snow = snowStreet(ways, raw, rows.filter((h) => h.street), laid);
  homes.push(...snow.homes);
  Object.assign(files, snow.files);
  index.streets[MODEL_STREET.tsid] = modelHomeIndexEntry(MODEL_STREET, snow.street);
  // The Testers' Lab's own: no sign anywhere, and the front door leads back to the Lab.
  for (const home of LAB_HOMES) homes.push(labHome(home));
  for (const h of homes) {
    h.row = modelHomeIndexEntry(h.home, h.street);
    index.streets[h.home.tsid] = h.row;
    files[`${h.home.tsid}.json`] = `${JSON.stringify(h.street)}\n`;
  }
  const street = labStreet(raw);
  index.streets[street.tsid] = modelHomeIndexEntry({ lab: true, way: LAB_HOMES[0].way }, street);
  files[`${street.tsid}.json`] = `${JSON.stringify(street)}\n`;
  for (const [tsid, way] of ways) files[`${tsid}.json`] = styled(way, raw(`${tsid}.json`));
  files['index.json'] = styled(index, raw('index.json'));
  return { homes, files };
}

/** The sign of a quarter that waits, on its parent street, for the model homes that are open before it (js/quarter.js soonSignpost). */
function soonPost({ tsid, post }, street) {
  const quarter = post === QUARTER_PARENT_SIGN_ID && WAITING_QUARTERS.find((q) => q.parent === tsid);
  if (!quarter) return null;
  const sign = soonSignpost({ platforms: street.platforms, quarter });
  street.signposts.push(sign);
  street.stats.signpostCount = street.signposts.length;
  return sign;
}

/**
 * The street of model houses (js/snow-homes.js SNOW_MODEL_STREET), with its arm on the quarter's sign on its `way`, and the homes
 * of `show` behind its doors, each leading back out in front of its house. `laid`: with a road on to the quarter's first
 * block, whose signpost then has an arm back to here.
 */
function snowStreet(ways, raw, show, laid) {
  const { tsid, post: postId, label } = MODEL_STREET.way;
  const q = quarterById('SF');
  const plan = WINTER_QUARTERS.find((w) => w.id === 'SF').models;
  if (!ways.has(tsid)) ways.set(tsid, JSON.parse(raw(`${tsid}.json`)));
  const way = ways.get(tsid);
  const post = way.signposts.find((s) => s.id === postId) || soonPost(MODEL_STREET.way, way);
  const files = {};
  let on = null;
  const block = laid ? JSON.parse(raw(`${q.blocks[0].tsid}.json`)) : null;
  if (block) on = { tsid: block.tsid, label: block.label, arrive: beside(block, block.signposts[0], 100, `${block.label}'s signpost`) };
  const street = modelWinterStreet(q, plan, JSON.parse(raw(`${plan.sky.base}.json`)), { at: MODEL_STREET, homes: show, out: { tsid, label, arrive: beside(way, post, 90, `${label}'s sign`) }, on });
  files[`${street.tsid}.json`] = `${JSON.stringify(street)}\n`;
  if (block) {
    const back = { tsid: MODEL_STREET.source, label: MODEL_STREET.arm, hub_id: MODEL_STREET.hubId, arrive: beside(street, street.signposts[1], -100, `${street.label}'s far signpost`) };
    block.signposts[0].connects = [...block.signposts[0].connects.filter((c) => c.tsid !== back.tsid), back];
    files[`${block.tsid}.json`] = `${JSON.stringify(block)}\n`;
  }
  // One arm on the quarter's sign, before its blocks (which only a development site's sign has yet).
  const mine = new Set([MODEL_STREET, ...show].map((h) => h.source));
  post.connects = post.connects.filter((c) => !mine.has(c.tsid));
  post.connects.unshift({ tsid: MODEL_STREET.source, label: MODEL_STREET.arm, hub_id: MODEL_STREET.hubId, arrive: beside(street, street.signposts[0], 100, `${street.label}'s signpost`) });
  const homes = show.map((home) => {
    const layout = readLayout(home);
    const d = street.doors.find((door) => door.connect.street === home.tsid);
    const at = arrivalInTarget(street, d.x + street.bounds.l, d.y + street.bounds.t);
    if (!at?.snapped) throw new Error(`no floor at ${home.label}'s door`);
    const out = { x: d.x + street.bounds.l, y: d.y + street.bounds.t, arrive: { x: at.x, y: at.y } };
    return { home, layout, street: withSnowLook(modelHomeStreet(home, layout, { wayOut: out }), home.house) };
  });
  return { street, files, homes };
}

/** The Lab's own street: Snowfall Quarter under construction (js/model-home.js LAB_STREET). */
function labStreet(raw) {
  const { tsid, label } = LAB_HOMES[0].way;
  const { rooms } = buildWinterQuarter(quarterById('SF'), { read: (file) => JSON.parse(raw(file)) });
  return labWinterStreet(rooms[0], { at: LAB_STREET, models: SNOW_MODEL_HOMES, lab: { source: `L${tsid.slice(1)}`, label, arrive: TESTER_LAB_ARRIVE_SCREEN } });
}

const labHome = (home) => {
  const layout = readLayout(home);
  const street = modelHomeStreet(home, layout, { wayOut: { ...TESTER_LAB_ARRIVE, arrive: { ...TESTER_LAB_ARRIVE_SCREEN } } });
  return { home, layout, street: withSnowLook(street, home.house) };
};

/** The empty home behind the snow street's doors, which waits with its lots (tools/waiting-streets.mjs), by its path under public/. */
export function buildSnowInteriors() {
  return Object.fromEntries(Object.entries(WAITING_INTERIORS).map(([name, file]) => {
    const home = SNOW_MODEL_HOMES.find((h) => h.layout === file);
    return [`assets/home-interiors/${name}.json`, `${JSON.stringify(homeInterior(name, home, readLayout(home)))}\n`];
  }));
}

/** The empty homes for sale (interior.mjs), by their path under public/. */
export function buildInteriors() {
  return Object.fromEntries(Object.entries(INTERIORS).map(([name, file]) => {
    const home = modelHomeRows(false).find((h) => h.layout === file);
    return [`assets/home-interiors/${name}.json`, `${JSON.stringify(homeInterior(name, home, readLayout(home)))}\n`];
  }));
}

/** `value` in the indent and last newline of the file it replaces. */
function styled(value, before) {
  const indent = /^\{\n( +)"/.exec(before)?.[1].length || 0;
  return JSON.stringify(value, null, indent) + (before.endsWith('\n') ? '\n' : '');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const stale = [];
  const publicDir = join(here, '..', '..', 'public');
  const streets = Object.entries(buildModelHomes().files).map(([file, text]) => [join('assets', 'streets', file), text]);
  for (const [file, text] of [...streets, ...Object.entries(buildInteriors())]) {
    const path = join(publicDir, file);
    let before = '';
    try {
      before = readFileSync(path, 'utf8');
    } catch {
      /* new file */
    }
    if (before === text) continue;
    stale.push(file);
    if (!check) mkdirSync(dirname(path), { recursive: true });
    if (!check) writeFileSync(path, text);
  }
  console.log(stale.length ? `${check ? 'stale' : 'wrote'}: ${stale.join(', ')}` : 'model homes: current');
  if (check && stale.length) process.exit(1);
}
