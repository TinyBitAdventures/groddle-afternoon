#!/usr/bin/env node
/**
 * Write the model homes (js/model-home.js MODEL_HOMES and LAB_HOMES, I441): each one's street JSON from its layout, its row in
 * assets/streets/index.json and its arm on the signpost it is reached by. Nothing else: tools/build-rebuilt-rooms.mjs
 * calls this too. readme.md says how a layout is measured and written.
 *
 *   node tools/model-home/build.mjs [--check]     (--check: write nothing, exit 1 when a file is stale)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arrivalInTarget } from '../../public/js/location-navigation.js?v=68e6d462';
import { LAB_HOMES, MODEL_HOMES, homeRow, leadsRow, nextHome } from '../../public/js/model-home.js?v=a64e8dce';
import { TESTER_LAB_ARRIVE, TESTER_LAB_ARRIVE_SCREEN } from '../../public/js/tester-lab.js?v=ba8e4edc';
import { cottageLayout } from './cottages.mjs';
import { arriveSpot, boundsOf, modelHomeIndexEntry, modelHomeStreet, wayArm } from './street.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const streetsDir = join(here, '..', '..', 'public', 'assets', 'streets');
/** Glitch's signposts hold up to five arms. */
const MOST_ARMS = 5;

const jsonHere = (...path) => JSON.parse(readFileSync(join(here, ...path), 'utf8'));
/** A home's layout: its own file, or its size's shell with its style in it. */
export function readLayout(home) {
  const layout = jsonHere('layouts', `${home.layout}.json`);
  return home.style ? cottageLayout(layout, jsonHere('cottage-styles.json')[home.style]) : layout;
}

/** Where a row's front door leads on to: the next home, where its sign lands you. */
function onTo(next) {
  const layout = readLayout(next);
  const arrive = arriveSpot(layout);
  const { l, t } = boundsOf(layout);
  return { tsid: next.source, label: next.label, street: next.tsid, x: arrive.x + l, y: arrive.y + t, arrive };
}

/** Every home's street, its index row, and the texts of all the files, from the files as they are (shared ones keep their layout). */
export function buildModelHomes({ dir = streetsDir } = {}) {
  const raw = (file) => readFileSync(join(dir, file), 'utf8');
  const index = JSON.parse(raw('index.json'));
  const ways = new Map();
  const files = {};
  const homes = MODEL_HOMES.map((home) => {
    const layout = readLayout(home);
    const next = nextHome(home);
    if (!ways.has(home.way.tsid)) ways.set(home.way.tsid, JSON.parse(raw(`${home.way.tsid}.json`)));
    const way = ways.get(home.way.tsid);
    const post = way.signposts.find((s) => s.id === home.way.post);
    if (!post) throw new Error(`${home.way.label} has no ${home.way.post}`);
    // The front door lets you out beside the post that brought you.
    const at = arrivalInTarget(way, post.x, post.y);
    if (!at?.snapped) throw new Error(`no floor at ${home.way.label}'s ${home.way.post}`);
    const out = { x: post.x, y: post.y, arrive: { x: at.x, y: at.y } };
    // A row's cottage has a sign of its own: back out, and to every other one of the row.
    const sign = home.row ? [
      { tsid: `L${home.way.tsid.slice(1)}`, label: home.way.label, hub_id: home.hubId, arrive: out.arrive },
      ...homeRow(home).filter((h) => h !== home).map((h) => wayArm(h, readLayout(h))),
    ] : [];
    if (sign.length > MOST_ARMS) throw new Error(`${home.label}'s own sign is full`);
    const street = modelHomeStreet(home, layout, { wayOut: next ? onTo(next) : out, sign });
    const arm = wayArm(home, layout, home.row);
    const landing = arrivalInTarget(street, arm.arrive.x + street.bounds.l, arm.arrive.y + street.bounds.t);
    if (!landing?.snapped || Math.abs(landing.y - arm.arrive.y) > 1) throw new Error(`${home.label}: the arm lands off its floor`);
    const was = post.connects.findIndex((c) => c.tsid === arm.tsid);
    if (leadsRow(home)) {
      if (was < 0) post.connects.push(arm);
      else post.connects[was] = arm;
    }
    if (post.connects.length > MOST_ARMS) throw new Error(`${home.way.label}'s ${home.way.post} is full`);
    return { home, layout, street };
  });
  // The Testers' Lab's own: no sign anywhere, and the front door leads back to the Lab.
  for (const home of LAB_HOMES) {
    const layout = readLayout(home);
    homes.push({ home, layout, street: modelHomeStreet(home, layout, { wayOut: { ...TESTER_LAB_ARRIVE, arrive: { ...TESTER_LAB_ARRIVE_SCREEN } } }) });
  }
  for (const h of homes) {
    h.row = modelHomeIndexEntry(h.home, h.street);
    index.streets[h.home.tsid] = h.row;
    files[`${h.home.tsid}.json`] = `${JSON.stringify(h.street)}\n`;
  }
  for (const [tsid, way] of ways) files[`${tsid}.json`] = styled(way, raw(`${tsid}.json`));
  files['index.json'] = styled(index, raw('index.json'));
  return { homes, files };
}

/** `value` in the indent and last newline of the file it replaces. */
function styled(value, before) {
  const indent = /^\{\n( +)"/.exec(before)?.[1].length || 0;
  return JSON.stringify(value, null, indent) + (before.endsWith('\n') ? '\n' : '');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [file, text] of Object.entries(buildModelHomes().files)) {
    const path = join(streetsDir, file);
    let before = '';
    try {
      before = readFileSync(path, 'utf8');
    } catch {
      /* new file */
    }
    if (before === text) continue;
    stale.push(file);
    if (!check) writeFileSync(path, text);
  }
  console.log(stale.length ? `${check ? 'stale' : 'wrote'}: ${stale.join(', ')}` : 'model homes: current');
  if (check && stale.length) process.exit(1);
}
