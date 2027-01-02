/**
 * Build public/assets/content/finder.json for the Resource Finder (Testers' Lab Beta).
 * Reads assets/streets/index.json, assets/content/street-ecology.json, vendorKinds(),
 * and STORE_CATALOG from one canonical source of truth (populationForStreet).
 *
 *   node tools/finder/build.mjs          write
 *   node tools/finder/build.mjs --check  exit 1 if stale
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { populationForStreet, setStreetEcologyCatalog } from '../../public/js/street-ecology.js?v=70b96171';
import { STORE_CATALOG } from '../../public/js/store-catalog.js?v=45414817';
import { vendorKinds } from '../../public/js/vendor-finder.js?v=193d8059';
import { PUBLIC_HUBS, unlistedStreet } from '../../public/js/map-graph.js?v=2a4067b2';
import { isPrivateStreet } from '../../public/js/private-streets.js?v=e0a38930';
import { SUBWAY_LINE } from '../../public/js/subway-line.js?v=d74b3ee0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pub = join(root, 'public');
const outPath = join(pub, 'assets/content/finder.json');
const checkOnly = process.argv.includes('--check');

const streetIndex = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
const ecology = JSON.parse(readFileSync(join(pub, 'assets/content/street-ecology.json'), 'utf8'));
setStreetEcologyCatalog(ecology);

function firstIcon(...candidates) {
  for (const c of candidates) {
    if (c && existsSync(join(pub, c))) return c;
  }
  throw new Error(`finder/build: missing icon on disk (tried ${candidates.filter(Boolean).join(', ')})`);
}

const NATURAL_DEFS = [
  // Rocks
  { id: 'rock_metal_1', kind: 'Rocks', name: 'Metal Rock', plural: 'Metal Rocks', unit: 'rock', units: 'rocks', verb: 'Mine it', words: 'rock mining mine ore metal', icon: firstIcon('assets/sprites/icons/metal_rock@3x.webp'), gives: [{ id: 'metal_rock', name: 'Chunk of Metal Rock' }] },
  { id: 'rock_beryl_1', kind: 'Rocks', name: 'Beryl Rock', plural: 'Beryl Rocks', unit: 'rock', units: 'rocks', verb: 'Mine it', words: 'rock mining mine ore beryl', icon: firstIcon('assets/sprites/icons/beryl@3x.webp'), gives: [{ id: 'beryl', name: 'Chunk of Beryl' }] },
  { id: 'rock_dullite_1', kind: 'Rocks', name: 'Dullite Rock', plural: 'Dullite Rocks', unit: 'rock', units: 'rocks', verb: 'Mine it', words: 'rock mining mine ore dullite', icon: firstIcon('assets/sprites/icons/dullite@3x.webp'), gives: [{ id: 'dullite', name: 'Chunk of Dullite' }] },
  { id: 'rock_sparkly_1', kind: 'Rocks', name: 'Sparkly Rock', plural: 'Sparkly Rocks', unit: 'rock', units: 'rocks', verb: 'Mine it', words: 'rock mining mine ore sparkly', icon: firstIcon('assets/sprites/icons/sparkly@3x.webp'), gives: [{ id: 'sparkly', name: 'Chunk of Sparkly' }] },

  // Trees & plants
  { id: 'trant_fruit', kind: 'Trees and plants', name: 'Fruit Tree', plural: 'Fruit Trees', unit: 'tree', units: 'trees', verb: 'Harvest it', words: 'tree trant harvest fruit cherry cherries', icon: firstIcon('assets/sprites/icons/cherry@3x.webp'), gives: [{ id: 'cherry', name: 'Cherry' }] },
  { id: 'trant_bean', kind: 'Trees and plants', name: 'Bean Tree', plural: 'Bean Trees', unit: 'tree', units: 'trees', verb: 'Harvest it', words: 'tree trant harvest bean beans', icon: firstIcon('assets/sprites/icons/bean_plain@3x.webp'), gives: [{ id: 'bean_plain', name: 'Bean' }] },
  { id: 'trant_bubble', kind: 'Trees and plants', name: 'Bubble Tree', plural: 'Bubble Trees', unit: 'tree', units: 'trees', verb: 'Harvest it', words: 'tree trant harvest bubble bubbles', icon: firstIcon('assets/sprites/icons/plain_bubble@3x.webp'), gives: [{ id: 'plain_bubble', name: 'Plain Bubble' }] },
  { id: 'trant_egg', kind: 'Trees and plants', name: 'Egg Plant', plural: 'Egg Plants', unit: 'plant', units: 'plants', verb: 'Harvest it', words: 'tree plant trant harvest egg eggs', icon: firstIcon('assets/sprites/icons/egg_plain@3x.webp'), gives: [{ id: 'egg_plain', name: 'Egg' }] },
  { id: 'trant_gas', kind: 'Trees and plants', name: 'Gas Plant', plural: 'Gas Plants', unit: 'plant', units: 'plants', verb: 'Harvest it', words: 'tree plant trant harvest gas vapour vapor', icon: firstIcon('assets/sprites/icons/general_vapour@3x.webp'), gives: [{ id: 'general_vapour', name: 'General Vapour' }] },
  { id: 'trant_spice', kind: 'Trees and plants', name: 'Spice Plant', plural: 'Spice Plants', unit: 'plant', units: 'plants', verb: 'Harvest it', words: 'tree plant trant harvest spice allspice', icon: firstIcon('assets/sprites/icons/all_spice@3x.webp'), gives: [{ id: 'all_spice', name: 'All-Spice' }] },
  { id: 'wood_tree', kind: 'Trees and plants', name: 'Wood Tree', plural: 'Wood Trees', unit: 'tree', units: 'trees', verb: 'Chop it', words: 'tree wood plank planks lumber hatchet', icon: firstIcon('assets/sprites/icons/plank@3x.webp'), gives: [{ id: 'plank', name: 'Plank' }] },
  { id: 'paper_tree', kind: 'Trees and plants', name: 'Paper Tree', plural: 'Paper Trees', unit: 'tree', units: 'trees', verb: 'Harvest it', words: 'tree paper sheet harvest', icon: firstIcon('assets/sprites/icons/paper@3x.webp'), gives: [{ id: 'paper', name: 'Paper' }] },

  // Harvestable nodes
  { id: 'dirt_pile', kind: 'Things to harvest', name: 'Dirt Pile', plural: 'Dirt Piles', unit: 'pile', units: 'piles', verb: 'Dig it', words: 'dirt dig shovel earth loam lump', icon: firstIcon('assets/sprites/icons/earth@3x.webp'), gives: [{ id: 'earth', name: 'Lump of Earth' }, { id: 'loam', name: 'Lump of Loam' }] },
  { id: 'dust_trap', kind: 'Things to harvest', name: 'Dust Trap', plural: 'Dust Traps', unit: 'trap', units: 'traps', verb: 'Rummage it', words: 'dust trap rummage keys', icon: firstIcon('assets/sprites/icons/dust_trap@3x.webp'), gives: [] },
  { id: 'peat_1', kind: 'Things to harvest', name: 'Peat Bog', plural: 'Peat Bogs', unit: 'bog', units: 'bogs', verb: 'Harvest it', words: 'peat bog shovel dig fuel', icon: firstIcon('assets/sprites/icons/peat@3x.webp'), gives: [{ id: 'peat', name: 'Block of Peat' }] },
  { id: 'mortar_barnacle', kind: 'Things to harvest', name: 'Mortar Barnacle', plural: 'Mortar Barnacles', unit: 'barnacle', units: 'barnacles', verb: 'Scrape it', words: 'barnacle mortar scrape scraper', icon: firstIcon('assets/sprites/icons/barnacle@3x.webp'), gives: [{ id: 'barnacle', name: 'Barnacle' }] },
  { id: 'jellisac', kind: 'Things to harvest', name: 'Jellisac Growth', plural: 'Jellisac Growths', unit: 'growth', units: 'growths', verb: 'Scoop it', words: 'jellisac clump scoop', icon: firstIcon('assets/sprites/icons/jellisac_clump@3x.webp', 'assets/sprites/icons/jellisac_mound@3x.webp', 'assets/sprites/icons/earth@3x.webp'), gives: [{ id: 'jellisac_clump', name: 'Clump of Jellisac' }] },
  { id: 'ice_knob', kind: 'Things to harvest', name: 'Ice Nubbin', plural: 'Ice Nubbins', unit: 'nubbin', units: 'nubbins', verb: 'Scrape it', words: 'ice nubbin scrape cold snow', icon: firstIcon('assets/sprites/icons/ice@3x.webp'), gives: [{ id: 'ice', name: 'Ice' }] },

  // Animals
  { id: 'npc_piggy', kind: 'Animals', name: 'Piggy', plural: 'Piggies', unit: 'piggy', units: 'piggies', verb: 'Nibble it', words: 'animal piggy pig meat nibble', icon: firstIcon('assets/sprites/icons/meat@3x.webp'), gives: [{ id: 'meat', name: 'Meat' }] },
  { id: 'npc_chicken', kind: 'Animals', name: 'Chicken', plural: 'Chickens', unit: 'chicken', units: 'chickens', verb: 'Squeeze it', words: 'animal chicken grain squeeze', icon: firstIcon('assets/sprites/icons/grain@3x.webp'), gives: [{ id: 'grain', name: 'Grain' }] },
  { id: 'npc_butterfly', kind: 'Animals', name: 'Butterfly', plural: 'Butterflies', unit: 'butterfly', units: 'butterflies', verb: 'Milk it', words: 'animal butterfly milk', icon: firstIcon('assets/sprites/icons/milk_butterfly@3x.webp'), gives: [{ id: 'milk_butterfly', name: 'Butterfly Milk' }] },
  { id: 'npc_batterfly', kind: 'Animals', name: 'Batterfly', plural: 'Batterflies', unit: 'batterfly', units: 'batterflies', verb: 'Feed it', words: 'animal batterfly guano', icon: firstIcon('assets/sprites/icons/guano@3x.webp'), gives: [{ id: 'guano', name: 'Guano' }] },
  { id: 'npc_firefly', kind: 'Animals', name: 'Firefly Swarm', plural: 'Firefly Swarms', unit: 'swarm', units: 'swarms', verb: 'Whistle for it', words: 'animal firefly fireflies jar', icon: firstIcon('assets/sprites/icons/firefly_jar_full@3x.webp', 'assets/sprites/encyclopedia/npc_firefly@3x.webp'), gives: [{ id: 'firefly', name: 'Firefly' }] },
  { id: 'npc_salmon', kind: 'Animals', name: 'Salmon', plural: 'Salmon', unit: 'salmon', units: 'salmon', verb: 'Catch it', words: 'animal salmon fish bubble', icon: firstIcon('assets/sprites/icons/salmon@3x.webp'), gives: [{ id: 'salmon', name: 'Salmon' }] },
  { id: 'npc_sloth', kind: 'Animals', name: 'Sloth', plural: 'Sloths', unit: 'sloth', units: 'sloths', verb: 'Knock for it', words: 'animal sloth snail snails', icon: firstIcon('assets/sprites/icons/snail@3x.webp'), gives: [{ id: 'snail', name: 'Snail' }] },

  // Gardens (#1629): crop beds and the Firebog herb beds are found apart. The crop id stays
  // community_garden so saved Finder marks still match it.
  { id: 'community_garden', kind: 'Gardens', name: 'Crop Garden', plural: 'Crop Gardens', unit: 'garden', units: 'gardens', verb: 'Plant & tend', words: 'garden crop crops community plot vegetables seeds', icon: firstIcon('assets/sprites/icons/proto_crop_garden_medium@3x.webp', 'assets/sprites/icons/earth@3x.webp'), gives: [] },
  { id: 'herb_garden', kind: 'Gardens', name: 'Herb Garden', plural: 'Herb Gardens', unit: 'garden', units: 'gardens', verb: 'Plant & tend', words: 'garden herb herbs community plot', icon: firstIcon('assets/sprites/icons/proto_herb_garden_medium@3x.webp', 'assets/sprites/icons/garden_herb@3x.webp', 'assets/sprites/icons/earth@3x.webp'), gives: [] },

  // Mailboxes (street furniture)
  { id: 'npc_mailbox', kind: 'Mailboxes', name: 'Mailbox', plural: 'Mailboxes', unit: 'mailbox', units: 'mailboxes', verb: 'Check mail', words: 'mailbox mail post postbox letter parcel send receive inbox', icon: firstIcon('assets/sprites/encyclopedia/npc_mailbox@3x.webp', 'assets/sprites/icons/proto_mailbox@3x.webp'), gives: [] },

  // Subway stations (surface entrances from SUBWAY_LINE.stations)
  { id: 'subway_station', kind: 'Subway', name: 'Subway Station', plural: 'Subway Stations', unit: 'station', units: 'stations', verb: 'Ride the subway', words: 'subway station train transit red line blue line underground travel', icon: firstIcon('assets/sprites/icons/subway_gate@3x.webp', 'assets/sprites/icons/subway_map@3x.webp'), gives: [] },
];

const GIANTS = [
  ['alph', 'Alph'],
  ['cosma', 'Cosma'],
  ['friendly', 'Friendly'],
  ['grendaline', 'Grendaline'],
  ['humbaba', 'Humbaba'],
  ['lem', 'Lem'],
  ['mab', 'Mab'],
  ['pot', 'Pot'],
  ['spriggan', 'Spriggan'],
  ['ti', 'Tii'],
  ['zille', 'Zille'],
];

const streetMap = new Map(); // thingId -> Map<tsid, count>
const addSpot = (id, tsid, n) => {
  if (!n || n <= 0) return;
  let m = streetMap.get(id);
  if (!m) { m = new Map(); streetMap.set(id, m); }
  m.set(tsid, (m.get(tsid) || 0) + n);
};

// Walk all indexed public streets using the single canonical populationForStreet()
for (const [tsid, meta] of Object.entries(streetIndex.streets || {})) {
  const hubId = String(meta?.hubId || '');
  if (meta?.unlisted || !PUBLIC_HUBS.has(hubId) || unlistedStreet(tsid, hubId) || isPrivateStreet(tsid)) continue;
  const furn = ecology.furniture?.[tsid] || ecology.furniture?.[`L${tsid.slice(1)}`];
  const mailboxes = Number(furn?.npc_mailbox || 0);
  if (mailboxes > 0) addSpot('npc_mailbox', tsid, mailboxes);
  const entry = ecology.streets?.[tsid];
  if (!entry) continue;
  const pop = populationForStreet(tsid, entry);

  for (const c of pop.rockClasses || []) addSpot(c, tsid, 1);
  for (const c of pop.treeClasses || []) addSpot(c, tsid, 1);
  for (const c of pop.resourceNodeClasses || []) addSpot(c, tsid, 1);
  if (pop.piggies > 0) addSpot('npc_piggy', tsid, pop.piggies);
  if (pop.chickens > 0) addSpot('npc_chicken', tsid, pop.chickens);
  const butterflies = (pop.flyingButterflies || 0) + (pop.butterflies || 0);
  if (butterflies > 0) addSpot('npc_butterfly', tsid, butterflies);
  const bat = Number(entry.counts?.npc_batterfly || 0);
  if (bat > 0) addSpot('npc_batterfly', tsid, Math.min(bat, 4));
  if (pop.gardens > 0) addSpot('community_garden', tsid, pop.gardens);
  // The Herb Gardens streets keep their beds in planter boxes (street-ecology gardenBoxes), not `gardens`.
  if (pop.gardenBoxes > 0) addSpot('herb_garden', tsid, pop.gardenBoxes);
  if (pop.shrine && pop.giantId) addSpot(`shrine_${pop.giantId}`, tsid, 1);
}

// Subway stations: map each stop to its public surface street entrance
for (const st of SUBWAY_LINE.stations || []) {
  const tsid = st?.surfaceStreetTsid || (st?.connects_to ? `G${String(st.connects_to).slice(1)}` : '');
  const meta = streetIndex.streets?.[tsid];
  const hubId = String(meta?.hubId || st?.surfaceHubId || '');
  if (!tsid || !meta || meta.unlisted || !PUBLIC_HUBS.has(hubId) || unlistedStreet(tsid, hubId) || isPrivateStreet(tsid)) continue;
  addSpot('subway_station', tsid, 1);
}

const things = [];
for (const def of NATURAL_DEFS) {
  const m = streetMap.get(def.id);
  const streets = m ? [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])) : [];
  things.push({ ...def, streets });
}

for (const [gid, gname] of GIANTS) {
  const id = `shrine_${gid}`;
  const m = streetMap.get(id);
  const streets = m ? [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])) : [];
  things.push({
    id,
    kind: 'Shrines',
    name: `Shrine to ${gname}`,
    plural: `Shrines to ${gname}`,
    unit: 'shrine',
    units: 'shrines',
    verb: 'Donate here',
    words: `shrine giant favor donate ${gid} ${gname.toLowerCase()}`,
    icon: firstIcon(`assets/sprites/giants/emblem_${gid}.webp`, `assets/sprites/icons/emblem_${gid}@3x.webp`),
    gives: [],
    streets,
  });
}

// Vendors via vendorKinds()
const vKinds = vendorKinds(ecology, streetIndex, STORE_CATALOG);
const itemToVendors = new Map();
for (const store of STORE_CATALOG) {
  for (const cls of store.items || []) {
    const id = `vendor_${store.key}`;
    const arr = itemToVendors.get(cls) || [];
    if (!arr.includes(id)) arr.push(id);
    itemToVendors.set(cls, arr);
  }
}
for (const vk of vKinds) {
  const id = `vendor_${vk.key}`;
  things.push({
    id,
    kind: 'Vendors',
    name: vk.label,
    plural: `${vk.label}s`,
    unit: 'vendor',
    units: 'vendors',
    verb: 'Shop here',
    words: `vendor store shop buy sell ${vk.label.toLowerCase()}`,
    icon: vk.icon || firstIcon('assets/sprites/icons/currant@3x.webp'),
    gives: [],
    streets: vk.streets.map((tsid) => [tsid, 1]),
  });
}

// Item -> sources lookup (natural first, then vendors)
const items = {};
for (const th of things) {
  for (const g of th.gives || []) {
    if (!items[g.id]) items[g.id] = { name: g.name, icon: firstIcon(`assets/sprites/icons/${g.id}@3x.webp`, th.icon), sources: [] };
    if (!items[g.id].sources.includes(th.id)) items[g.id].sources.push(th.id);
  }
}
for (const [cls, vIds] of itemToVendors.entries()) {
  const validVendors = vIds.filter((vid) => things.some((t) => t.id === vid && t.streets.length > 0));
  if (!validVendors.length) continue;
  if (!items[cls]) {
    const niceName = cls.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    items[cls] = { name: niceName, icon: firstIcon(`assets/sprites/icons/${cls}@3x.webp`), sources: [] };
  }
  for (const vid of validVendors) {
    if (!items[cls].sources.includes(vid)) items[cls].sources.push(vid);
  }
}

// Made-not-found curated helpers (Mockup 9: Plain Metal Ingot, Tin, Molybdenum, etc.)
const made = {
  plain_metal: { name: 'Plain Metal Ingot', icon: firstIcon('assets/sprites/icons/plain_metal@3x.webp'), how: 'smelt 5 Chunks of Metal Rock with a Smelter', findId: 'rock_metal_1' },
  tin: { name: 'Tin', icon: firstIcon('assets/sprites/icons/tin@3x.webp'), how: 'alchemize Plain Metal Ingots with a Test Tube', findId: 'rock_metal_1' },
  molybdenum: { name: 'Molybdenum', icon: firstIcon('assets/sprites/icons/molybdenum@3x.webp'), how: 'smelt Metal Rock with a Smelter', findId: 'rock_metal_1' },
  element_red: { name: 'Red Element', icon: firstIcon('assets/sprites/icons/element_red@3x.webp'), how: 'crush Dullite or Beryl with a Grinder', findId: 'rock_dullite_1' },
  element_green: { name: 'Green Element', icon: firstIcon('assets/sprites/icons/element_green@3x.webp'), how: 'crush Beryl with a Grinder', findId: 'rock_beryl_1' },
  element_blue: { name: 'Blue Element', icon: firstIcon('assets/sprites/icons/element_blue@3x.webp'), how: 'crush Dullite with a Grinder', findId: 'rock_dullite_1' },
  element_shiny: { name: 'Shiny Element', icon: firstIcon('assets/sprites/icons/element_shiny@3x.webp'), how: 'crush Sparkly with a Grinder', findId: 'rock_sparkly_1' },
  board: { name: 'Board', icon: firstIcon('assets/sprites/icons/board@3x.webp'), how: 'plane Planks at a Woodworker', findId: 'wood_tree' },
  butter: { name: 'Butterfly Butter', icon: firstIcon('assets/sprites/icons/butterfly_butter@3x.webp'), how: 'churn Butterfly Milk in a Kitchen', findId: 'npc_butterfly' },
  cheese: { name: 'Cheese', icon: firstIcon('assets/sprites/icons/cheese@3x.webp'), how: 'make from Butterfly Milk', findId: 'npc_butterfly' },
};

const out = {
  version: 1,
  things,
  items,
  made,
};
const json = `${JSON.stringify(out)}\n`;

if (checkOnly) {
  const cur = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (cur !== json) {
    console.error('finder.json is stale; run node tools/finder/build.mjs');
    process.exit(1);
  }
  console.log(`finder.json is current (${things.length} things, ${Object.keys(items).length} items, ${Object.keys(made).length} made)`);
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, json, 'utf8');
  console.log(`wrote public/assets/content/finder.json (${things.length} things, ${Object.keys(items).length} items, ${Object.keys(made).length} made, ${Math.round(json.length / 1024)} KB)`);
}
