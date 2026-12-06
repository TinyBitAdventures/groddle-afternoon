/**
 * Write Doon Way Treehouses (public/js/treehouse-quarter.js treehouseQuarterStreet), the treehouse quarter
 * up in the pines, to public/assets/content/treehouse-quarter.json from Doon Way's archived street JSON.
 * A solo test only: the street is in no index (assets/streets/index.json leaves it out) and no street
 * file links to it; features/treehouse-feature.js fetches and registers it, and adds Doon Way's signpost
 * to it, on a solo page with a treehouse link or a test treehouse.
 *
 *   node tools/build-treehouse-quarter.mjs          write
 *   node tools/build-treehouse-quarter.mjs --check  exit 1 if it is stale
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TREEHOUSE_QUARTER, treehouseQuarterStreet } from '../public/js/treehouse-quarter.js?v=81aad6ec';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = join(root, 'public', TREEHOUSE_QUARTER.file);

export function buildTreehouseQuarter() {
  const doon = JSON.parse(readFileSync(join(root, `public/assets/streets/${TREEHOUSE_QUARTER.parent}.json`), 'utf8'));
  return `${JSON.stringify(treehouseQuarterStreet(doon))}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = buildTreehouseQuarter();
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) {
      console.error(`${TREEHOUSE_QUARTER.file} is stale: run node tools/build-treehouse-quarter.mjs`);
      process.exit(1);
    }
    console.log(`${TREEHOUSE_QUARTER.file} is current`);
  } else {
    writeFileSync(OUT, text);
    console.log(`wrote ${TREEHOUSE_QUARTER.file}`);
  }
}
