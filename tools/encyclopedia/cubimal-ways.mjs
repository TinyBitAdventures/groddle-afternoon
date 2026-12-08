/**
 * How to get each Cubimal in the remake (#1060): a Cubimal never roams the world, so its Animals page
 * names the box it comes out of (Series 1 or 2) and the odds of that figure (js/cubimals.js
 * CUBIMAL_SERIES cutoffs, items/cubimal_package*.js), the stores that sell the box (js/vendor.js
 * VENDOR_PROFILES), the Gameshow Ticket's Spinning Wheel (js/spinning-wheel.js SPINNING_WHEEL_DROP_TABLE)
 * and, for the Factory Defect Chick, which no box holds, the Extremely Rare Items Vendor
 * (quest-rooms/penalty.js RARE_STORE). Every number comes from those tables; the words are ours.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUB = join(import.meta.dirname, '..', '..', 'public');
const mod = (name) => import(join(PUB, 'js', name));

const fmt = (n) => Number(n).toLocaleString('en-US');

/** "17%" or "0.25%", from a chance 0..1. */
export function percent(chance) {
  const p = Math.round(chance * 10000) / 100;
  return `${p}%`;
}

/** "17% of boxes, about 1 in 6". PURE. */
export function oddsWords(chance, what = 'boxes') {
  return `${percent(chance)} of ${what}, about 1 in ${fmt(Math.round(1 / chance))}`;
}

/** "a, b or c". */
const orWords = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`);

/**
 * The ways, by Cubimal class: Map(id -> [{ kind: 'box'|'store'|'wheel'|'rare', ... }]). A figure's
 * chance in its box is its cutoff less the one before it, out of 100 (cubimals.js selectCubimal).
 */
export async function loadCubimalWays() {
  const cub = await mod('cubimals.js');
  const wheel = await mod('spinning-wheel.js');
  const vendor = await mod('vendor.js');
  const { RARE_STORE } = await mod('quest-rooms/penalty.js');
  const rareVendor = await mod('rare-vendor.js');
  const street = JSON.parse(readFileSync(join(PUB, 'assets', 'streets', 'index.json'), 'utf8')).streets[rareVendor.RARE_VENDOR_STREET]?.label;
  const quests = JSON.parse(readFileSync(join(PUB, 'assets', 'content', 'quests.json'), 'utf8'));
  const cellQuest = String(quests.smuggle_the_smuggler_part1?.title || '').trim();
  const boxOf = new Map(Object.entries(cub.CUBIMAL_PACKAGE_IDS).map(([series, box]) => [box, Number(series)]));
  const sellers = new Map();
  for (const p of Object.values(vendor.VENDOR_PROFILES)) {
    for (const o of p.offers || []) if (boxOf.has(o.classTsid)) (sellers.get(o.classTsid) || sellers.set(o.classTsid, []).get(o.classTsid)).push({ key: p.key, label: p.label, price: o.buyPrice });
  }
  const spins = new Map();
  let prev = 0;
  for (const row of wheel.SPINNING_WHEEL_DROP_TABLE) {
    if (row.kind === 'item' && boxOf.has(row.classTsid)) spins.set(row.classTsid, (spins.get(row.classTsid) || 0) + (row.cutoff - prev) / 100);
    prev = row.cutoff;
  }
  const out = new Map();
  for (const [series, list] of Object.entries(cub.CUBIMAL_SERIES)) {
    const box = cub.CUBIMAL_PACKAGE_IDS[series];
    let before = 0;
    for (const f of list) {
      const ways = [{ kind: 'box', box, series: Number(series), chance: (f.cutoff - before) / 100 }];
      before = f.cutoff;
      for (const s of sellers.get(box) || []) ways.push({ kind: 'store', box, ...s });
      if (spins.get(box)) ways.push({ kind: 'wheel', box, chance: spins.get(box), ticket: wheel.GAMESHOW_TICKET_ID });
      out.set(f.classTsid, ways);
    }
  }
  for (const o of [...RARE_STORE.offers, ...rareVendor.RARE_VENDOR_OFFERS]) {
    if (!o.classTsid.startsWith('npc_cubimal_')) continue;
    (out.get(o.classTsid) || out.set(o.classTsid, []).get(o.classTsid)).push({ kind: 'rare', price: o.cost, label: rareVendor.RARE_VENDOR_LABEL, street, cellQuest });
  }
  return out;
}

/**
 * The page's "How to get it" lines (HTML) for one Cubimal's ways. `link(key, name)` draws an
 * encyclopedia link (escaping the name), `nameOf(key)` a name.
 */
export function cubimalWayLines(ways, { link, nameOf }) {
  const lines = [];
  for (const w of ways) {
    if (w.kind === 'box') lines.push(`Comes out of ${link(`item:${w.box}`, `a ${nameOf(`item:${w.box}`)}`)}: ${oddsWords(w.chance)}. Opening a box gives one Cubimal of Series ${w.series}.`);
  }
  const stores = ways.filter((w) => w.kind === 'store');
  if (stores.length) lines.push(`${orWords(stores.map((s) => link(`stores:${s.key}`, `The ${s.label}`)))} ${stores.length > 1 ? 'sell' : 'sells'} the box for ${fmt(stores[0].price)} currants.`);
  for (const w of ways) {
    if (w.kind === 'wheel') lines.push(`${link(`item:${w.ticket}`, `A ${nameOf(`item:${w.ticket}`)}`)}’s Spinning Wheel gives the box on ${oddsWords(w.chance, 'spins')}.`);
    if (w.kind === 'rare') lines.push(`No box holds it: ${link('people:npc_rare_item_vendor', `the ${w.label}`)} sells it for ${fmt(w.price)} currants, on ${w.street} while it is night on Ur’s clock and in the cell of the quest “${w.cellQuest}”.`);
  }
  return lines;
}
