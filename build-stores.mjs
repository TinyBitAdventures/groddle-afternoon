/**
 * Generate js/store-catalog.js from Tiny Speck's catalog_stores.js (CC0).
 *
 * Keeps the street-spirit shops a player meets on ordinary streets, with their
 * exact stock, prices, and buy-back multipliers, and the Bag Vendor (store 24)
 * of Progress Way. Test, unused, Bags Only (21), furniture, ticket, and
 * limited-quantity rarity stores are left out. A row with a non-zero
 * total_quantity (a capped, world-wide stock) is left out; total_quantity 0 is
 * unlimited stock in Glitch (inc_stores.js 527-537, tools/store-stock.mjs), so
 * the Toy Vendor's Million Currant Trophy is stocked.
 *
 * Also writes every item's base_cost and the no_vendor items, which set
 * what a store pays (inc_stores.js storeSell: round(base_cost * buy_multiplier)).
 *
 * Run from spike root:
 *   node build-stores.mjs
 */

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { BAG_DEFS } from './public/js/pack-slots.js';
import { storeRowLimit } from './tools/store-stock.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const gsjs = process.env.GSJS_ROOT || decodeURIComponent(new URL('../glitch-GameServerJS', import.meta.url).pathname);
const outPath = join(root, 'public/js/store-catalog.js');

/** Street-spirit store ids kept, with the colour of the store's panel. */
const KEEP = {
  3: { key: 'produce', id: 'street_spirit_produce', color: 0xc74f47 },
  4: { key: 'hardware', id: 'street_spirit_hardware', color: 0x6b7280 },
  5: { key: 'sno_cone', id: 'street_spirit_sno_cone', color: 0x5aa7d6 },
  6: { key: 'gardening', id: 'street_spirit_gardening', color: 0x6f9e3b },
  7: { key: 'kitchen', id: 'street_spirit_kitchen_tools', color: 0xb5651d },
  8: { key: 'groceries', id: 'street_spirit_groceries', color: 0xd87439 },
  9: { key: 'alchemical', id: 'street_spirit_alchemical_goods', color: 0x7a4fb5 },
  10: { key: 'animal', id: 'street_spirit_animal_goods', color: 0xc9a227 },
  11: { key: 'tools', id: 'street_spirit_tool_vendor', color: 0x3f6f8f },
  12: { key: 'gardening_tools', id: 'street_spirit_gardening_tools', color: 0x4f8a3b },
  13: { key: 'emporium', id: 'street_spirit_uncle_friendly', color: 0xd4a017 },
  15: { key: 'liquor', id: 'street_spirit_helgas_liquor', color: 0x9b2d30 },
  16: { key: 'meals', id: 'street_spirit_meals', color: 0xe07b39 },
  18: { key: 'mining', id: 'street_spirit_mining', color: 0x8a6d4b },
  19: { key: 'toys', id: 'street_spirit_toys', color: 0x7653a6 },
  // Progress Way's spirit (quests/buy_two_bags.js 2: "a bag vendor"; map_stores "Bags" for Old Progress Way).
  24: { key: 'bags', id: 'street_spirit_bag_vendor', color: 0xc79a4a },
};

const SEASONAL = new Set(['glitchmas_cracker', 'glitchmas_card']);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
function plainText(html) {
  return String(html)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

function itemMeta(classTsid) {
  const path = join(gsjs, 'items', `${classTsid}.js`);
  if (!existsSync(path)) return null;
  return readFile(path, 'utf8').then((src) => {
    const label = src.match(/^var label = "([^"]*)";/m)?.[1] || null;
    const hidden = /^var is_hidden = true;/m.test(src);
    const baseCost = Number(src.match(/^var base_cost = ([\d.]+);/m)?.[1] || 0);
    // The item's own description, the words a player reads in its menu: plain text (its
    // encyclopedia links <a href="/items/.." glitch="item|x">X</a> become their words).
    const literal = src.match(/^var description = ("(?:[^"\\]|\\.)*");/m)?.[1];
    const desc = literal ? plainText(vm.runInNewContext(literal)) : '';
    return { label, hidden, baseCost, desc };
  });
}

const source = await readFile(join(gsjs, 'items/catalog_stores.js'), 'utf8');
const sandbox = {};
vm.runInNewContext(`${source}\nthis.stores = stores;`, sandbox);

const stores = [];
const skipped = [];
for (const [rawId, meta] of Object.entries(KEEP)) {
  const store = sandbox.stores[rawId];
  if (!store) throw new Error(`catalog_stores.js has no store ${rawId}`);
  const offers = [];
  for (const entry of store.items || []) {
    if (!entry?.class_tsid || !(entry.cost > 0)) continue;
    if (storeRowLimit(entry) !== null) continue;
    const info = await itemMeta(entry.class_tsid);
    if (!info || info.hidden) continue;
    // Machine parts and pasture machines have no remake system yet and no
    // recovered icon, so stock only what the pack can actually show.
    // Icons that arrived with drop tables still have no system behind them:
    // the snapshot Camera (no photos). Bags are stocked when the pack has a
    // slot for them (G152, js/pack-slots.js BAG_DEFS: the Generic and Bigger
    // Bags, the Toolboxes, Spice Rack, Alchemistry Kit, Cubimal Case and the
    // Elemental Pouch, G83); other bag_ classes (furniture cabinets) stay out.
    // js/seasons.js SEASONAL_STOCK adds these only during Glitchmas.
    if (SEASONAL.has(entry.class_tsid)) continue;
    if ((/^bag_/.test(entry.class_tsid) && !Object.prototype.hasOwnProperty.call(BAG_DEFS, entry.class_tsid)) || entry.class_tsid === 'camera') {
      skipped.push(`${store.name}: ${entry.class_tsid}`);
      continue;
    }
    if (!existsSync(join(root, 'public/assets/sprites/icons', `${entry.class_tsid}.webp`))) {
      skipped.push(`${store.name}: ${entry.class_tsid}`);
      continue;
    }
    offers.push({ classTsid: entry.class_tsid, label: info.label || entry.class_tsid, cost: entry.cost, ...(info.desc ? { desc: info.desc } : {}) });
  }
  // #1451: Tiny Speck appended late-addition parsnip / seed_parsnip at the end of catalog_stores.js;
  // place them alphabetically beside onion / potato so Parsnip Seed is not orphaned at the bottom.
  const moveAfter = (cls, afterCls) => {
    const i = offers.findIndex((o) => o.classTsid === cls);
    const j = offers.findIndex((o) => o.classTsid === afterCls);
    if (i < 0 || j < 0 || i === j + 1) return;
    const [row] = offers.splice(i, 1);
    const nextJ = offers.findIndex((o) => o.classTsid === afterCls);
    offers.splice(nextJ + 1, 0, row);
  };
  if (Number(rawId) === 6 || Number(rawId) === 12) moveAfter('seed_parsnip', 'seed_onion');
  if (Number(rawId) === 12) moveAfter('parsnip', 'onion');
  // I1377 (Austin 2026-12-31): the Toy Vendor's two Cubimal boxes stand side by side, the Cubimal Case after
  // them. Tiny Speck's list has Series 2 among the party packs (catalog_stores.js 1435). The Fortune Cookie goes
  // after the Case, so both boxes are on the window's first row of four; nothing else moves.
  if (Number(rawId) === 19) {
    moveAfter('cubimal_package_2', 'cubimal_package');
    moveAfter('fortune_cookie', 'bag_cubimal_case');
  }
  stores.push({
    storeId: Number(rawId),
    ...meta,
    label: store.name,
    buyMultiplier: store.buy_multiplier,
    offers,
  });
}

// inc_stores.js storeSell prices every item from its own base_cost.
const baseCosts = {};
const noVendor = [];
for (const file of (await readdir(join(gsjs, 'items'))).sort()) {
  if (!file.endsWith('.js')) continue;
  const src = await readFile(join(gsjs, 'items', file), 'utf8');
  const cost = src.match(/^var base_cost = ([\d.]+);/m);
  if (!cost) continue;
  const classTsid = file.slice(0, -3);
  baseCosts[classTsid] = Number(cost[1]);
  const tags = src.match(/^var tags = \[([\s\S]*?)\];/m)?.[1] || '';
  if (/"no_vendor"/.test(tags)) noVendor.push(classTsid);
}

const banner = `/**
 * Generated by build-stores.mjs from glitch-GameServerJS items/catalog_stores.js
 * (CC0). Do not edit by hand; re-run \`node build-stores.mjs\`.
 */
`;
await writeFile(
  outPath,
  `${banner}\nexport const STORE_CATALOG = Object.freeze(${JSON.stringify(stores, null, 2)});\n`
    + `\n/** items/*.js base_cost, for store sell prices. */\nexport const ITEM_BASE_COSTS = Object.freeze(${JSON.stringify(baseCosts)});\n`
    + `\n/** Items tagged no_vendor: stores never buy them. */\nexport const NO_VENDOR_ITEMS = Object.freeze(new Set(${JSON.stringify(noVendor)}));\n`
);
console.log(
  `Wrote ${stores.length} stores, ${stores.reduce((n, s) => n + s.offers.length, 0)} offers to ${outPath}`
);
for (const s of stores) console.log(`  ${s.storeId} ${s.label}: ${s.offers.length}`);
console.log(`Skipped ${skipped.length} offers with no remake icon or system.`);
console.log(`Base costs for ${Object.keys(baseCosts).length} items, ${noVendor.length} no_vendor.`);
