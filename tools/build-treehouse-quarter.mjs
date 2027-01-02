/**
 * Write the treehouse quarters' blocks (public/js/treehouse.js TREEHOUSE_QUARTERS: Doon Way Treehouses, and since
 * lane treeq Pasha's Place, Fairgower Lane and Tii Street Treehouses; laid out by public/js/treehouse-quarter.js
 * treehouseQuarterStreet), up in the pines, each quarter's from its parent street's archived street JSON: each
 * block to public/assets/streets/<tsid>.json and its row in assets/streets/index.json, and the parent's QUARTER
 * signpost to them into the parent's own file, as
 * tools/build-rebuilt-rooms.mjs writes the Quarters' blocks and their parent's signpost (so the realtime
 * server's objects, the signpost graph and the arrivals see it as every page does).
 * Then the realtime server's tools/build-realtime-quarters.mjs (the blocks' `quarter`, kind "treehouse").
 *
 *   node tools/build-treehouse-quarter.mjs          write
 *   node tools/build-treehouse-quarter.mjs --check  exit 1 if anything is stale
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=9294dde3';
import { tallTreehouseStreet } from '../public/js/treehouse-tall.js?v=9839778c';
import { treehouseQuarterSignpost, treehouseQuarterStreet } from '../public/js/treehouse-quarter.js?v=08ba91d0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const indexPath = join(streetsDir, 'index.json');

/** A block's index row (js/quarter.js quarterIndexEntry's shape). */
export const treehouseIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: street.hubName,
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

/** Every block's file text by tsid, and the index with their rows (text). */
export function buildTreehouseQuarter() {
  const index = JSON.parse(readFileSync(indexPath, 'utf8'));
  const files = {};
  for (const quarter of TREEHOUSE_QUARTERS) {
    const doon = JSON.parse(readFileSync(join(streetsDir, `${quarter.parent}.json`), 'utf8'));
    // The parent's signpost to the quarter, laid out from the parent as archived (its own earlier one left out).
    const archived = { ...doon, signposts: (doon.signposts || []).filter((p) => p.id !== 'signpost_treehouses') };
    const parent = { ...archived, signposts: [...archived.signposts, treehouseQuarterSignpost(archived, quarter)] };
    parent.stats = { ...parent.stats, signpostCount: parent.signposts.length };
    files[`${quarter.parent}.json`] = `${JSON.stringify(parent)}\n`;
    for (const block of quarter.blocks) {
      const street = block.layout === 'tall' ? tallTreehouseStreet(archived, block, quarter) : treehouseQuarterStreet(archived, block, quarter);
      files[`${block.tsid}.json`] = `${JSON.stringify(street)}\n`;
      index.streets[block.tsid] = treehouseIndexEntry(street);
    }
  }
  files['index.json'] = `${JSON.stringify(index, null, 2)}\n`;
  return files;
}

const blockCount = () => TREEHOUSE_QUARTERS.reduce((n, q) => n + q.blocks.length, 0);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = buildTreehouseQuarter();
  const stale = Object.entries(files).filter(([f, text]) => !existsSync(join(streetsDir, f)) || readFileSync(join(streetsDir, f), 'utf8') !== text).map(([f]) => f);
  if (process.argv.includes('--check')) {
    if (stale.length) {
      console.error(`stale: ${stale.join(', ')}: run node tools/build-treehouse-quarter.mjs`);
      process.exit(1);
    }
    console.log(`${blockCount()} treehouse blocks in ${TREEHOUSE_QUARTERS.length} quarters are current`);
  } else {
    for (const f of stale) writeFileSync(join(streetsDir, f), files[f]);
    console.log(`wrote ${stale.length} files (${blockCount()} treehouse blocks in ${TREEHOUSE_QUARTERS.length} quarters)`);
  }
}
