#!/usr/bin/env node
/**
 * What a community map changes about the game's own streets (public/js/street-changes.js): for a map that is a
 * suggestion for the real world. Reads a zone (or an export's map.json) and the shipped streets; writes only with --write.
 *
 *   node tools/maps/street-changes.mjs <zone.json> [--json] [--write <dir>]
 *
 * --write puts, for each copy, <tsid>.changes.json (what was added, moved and taken away) and <tsid>.json (the real
 * street with it on), into a folder of your own: public/assets/streets is never written. Things of the map's own (its
 * creatures, art and conditions) are in the changed street as they are in the map, so taking a suggestion in still
 * means giving them a home in the game; the arms of added signposts lead to the map's streets until they have one.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applyChanges, changesLine, originalOf, streetChanges } from '../../public/js/street-changes.js?v=13cfb06f';
import { forkGapList } from '../../public/js/builder/zone.js?v=ea6f1434';

const args = process.argv.slice(2);
const at = args.indexOf('--write');
const out = at >= 0 ? args.splice(at, 2)[1] : '';
const json = args.includes('--json');
const [file] = args.filter((a) => !a.startsWith('--'));
if (!file || (at >= 0 && !out)) {
  console.error('node tools/maps/street-changes.mjs <zone.json> [--json] [--write <dir>]');
  process.exit(2);
}
const STREETS = join(import.meta.dirname, '../../public/assets/streets');
if (out && resolve(out).startsWith(resolve(STREETS))) { console.error('Not into the game\'s own streets: give a folder of yours.'); process.exit(2); }
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const doc = read(file);
const zone = doc.zone || doc;
const gaps = forkGapList(read(join(STREETS, 'missing-decos.json')));
const all = [];
for (const { street } of zone.streets || []) {
  const from = originalOf(street);
  if (!from || !existsSync(join(STREETS, `${from}.json`))) continue;
  const real = read(join(STREETS, `${from}.json`));
  const changes = streetChanges(real, street, { gaps });
  all.push(changes);
  if (!json) console.log(`${real.label} (${from})\n  ${changesLine(changes)}`);
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${from}.changes.json`), `${JSON.stringify(changes, null, 1)}\n`);
    writeFileSync(join(out, `${from}.json`), `${JSON.stringify(applyChanges(real, changes), null, 1)}\n`);
  }
}
if (json) console.log(JSON.stringify(all, null, 1));
else if (!all.length) console.log('No copies of the game\'s own streets in this map.');
