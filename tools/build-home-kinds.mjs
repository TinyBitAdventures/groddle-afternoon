/**
 * The kinds of home (public/js/home-kinds.js) for the site and the realtime server:
 *   groddle-afternoon-site/data/home-kinds.json, groddle-afternoon-server/data/home-kinds.json
 * node tools/build-home-kinds.mjs [--check]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOME_KINDS, HOME_KIND_ROOM_BOXES, HOME_KIND_ROOM_MAX } from '../public/js/home-kinds.js?v=c82a73fb';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from './repos.mjs';

const doc = {
  _doc: 'Written by groddle-afternoon tools/build-home-kinds.mjs from public/js/home-kinds.js, which says what each field is. Never edit it here.',
  roomMax: HOME_KIND_ROOM_MAX,
  roomBoxes: HOME_KIND_ROOM_BOXES,
  kinds: HOME_KINDS,
};
const text = `${JSON.stringify(doc, null, 1)}\n`;
const check = process.argv.includes('--check');
let stale = 0;
for (const [has, dir] of [[HAS_SITE, SITE_DIR], [HAS_SERVER, SERVER_DIR]]) {
  if (!has) continue;
  const path = join(dir, 'data/home-kinds.json');
  if (existsSync(path) && readFileSync(path, 'utf8') === text) continue;
  stale += 1;
  if (check) console.error(`${path} is stale: node tools/build-home-kinds.mjs`);
  else writeFileSync(path, text);
}
console.log(check ? (stale ? 'stale' : 'home kinds: up to date') : `home kinds: ${stale} file(s) written`);
if (check && stale) process.exit(1);
