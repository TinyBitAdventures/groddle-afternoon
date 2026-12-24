#!/usr/bin/env node
/**
 * Write the Large Alakol Model Home (I441): its street JSON, its row in assets/streets/index.json and
 * the arm on Torpan Cleft's east signpost. Nothing else: tools/build-rebuilt-rooms.mjs calls this too.
 * The layout is tools/model-home/layout.json (street.mjs says how it was measured).
 *
 *   node tools/model-home/build.mjs [--check]     (--check: write nothing, exit 1 when a file is stale)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arrivalInTarget } from '../../public/js/location-navigation.js?v=e9221d85';
import { MODEL_HOME_TSID, WAY_TSID } from '../../public/js/model-home.js?v=008ba9cc';
import { WAY_POST, modelHomeIndexEntry, modelHomeStreet, wayArm } from './street.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const streetsDir = join(here, '..', '..', 'public', 'assets', 'streets');

/** The street, its index row and the three texts, from the files as they are (the shared two keep their layout). */
export function buildModelHome({ dir = streetsDir } = {}) {
  const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const layout = JSON.parse(readFileSync(join(here, 'layout.json'), 'utf8'));
  const way = read(`${WAY_TSID}.json`);
  const post = way.signposts.find((s) => s.id === WAY_POST);
  if (!post) throw new Error(`Torpan Cleft has no ${WAY_POST}`);
  // The front doors let you out beside the post that brought you.
  const at = arrivalInTarget(way, post.x, post.y);
  if (!at?.snapped) throw new Error(`no floor at Torpan Cleft's ${WAY_POST}`);
  const street = modelHomeStreet(layout, { wayOut: { x: post.x, y: post.y, arrive: { x: at.x, y: at.y } } });
  const arm = wayArm(street);
  const landing = arrivalInTarget(street, arm.arrive.x + street.bounds.l, arm.arrive.y + street.bounds.t);
  if (!landing?.snapped || landing.y !== arm.arrive.y) throw new Error('the arm lands off the living room floor');
  post.connects = [...post.connects.filter((c) => c.tsid !== arm.tsid), arm];
  const index = read('index.json');
  index.streets[MODEL_HOME_TSID] = modelHomeIndexEntry(street);
  return {
    street,
    row: index.streets[MODEL_HOME_TSID],
    files: {
      [`${MODEL_HOME_TSID}.json`]: `${JSON.stringify(street)}\n`,
      [`${WAY_TSID}.json`]: styled(JSON.stringify(way), readFileSync(join(dir, `${WAY_TSID}.json`), 'utf8')),
      'index.json': styled(JSON.stringify(index), readFileSync(join(dir, 'index.json'), 'utf8')),
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const { files } = buildModelHome();
  const stale = [];
  for (const [file, text] of Object.entries(files)) {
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
  console.log(stale.length ? `${check ? 'stale' : 'wrote'}: ${stale.join(', ')}` : 'model home: current');
  if (check && stale.length) process.exit(1);
}

/** `text` in the indent and last newline of the file it replaces. */
function styled(text, before) {
  const indent = /^\{\n( +)"/.exec(before)?.[1].length || 0;
  return JSON.stringify(JSON.parse(text), null, indent) + (before.endsWith('\n') ? '\n' : '');
}
