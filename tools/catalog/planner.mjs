/**
 * The recipe planner's data, encyclopedia/items/planner.json (players in Global, 12-08 and 12-09:
 * "What do I need?"). Every recipe the remake makes, and every item a recipe takes, makes or is made
 * with: its name and picture, the vendors that sell it at what price, the other ways the item page
 * lists to get it (harvests, conversions, handovers), and the vendors' streets. The shapes are
 * documented in public/encyclopedia/planner-core.js, which plans with them.
 *
 * Sources, all as the item pages read them (tools/catalog/build.mjs): assets/content/recipes.json
 * (Tiny Speck's catalog_recipes.js), each item's ways (js/vendor.js VENDOR_PROFILES from
 * store-catalog.js and the other stores, the harvests and conversions), tools/catalog/costs.mjs for
 * each recipe's skills, energy and time, and the Stores section's streets
 * (tools/encyclopedia/stores.mjs storeNear).
 */
import { MAKING_TOOL_SKILLS } from '../../public/js/making.js?v=221328fd';
import { convWords } from '../encyclopedia/made-from.mjs';
import { pathOf, plainText } from '../encyclopedia/parts.mjs';
import { sources } from '../page-art/index.mjs';

/** How many other ways to get an item the planner carries (the item page has them all). */
const WAYS = 2;
const PARTY = / Party Space /;

const transmog = (r) => MAKING_TOOL_SKILLS[r.tool]?.makingType === 'transmogrification';

/**
 * { items, recipes, vendors, skills } for planner-core.js.
 * entries: buildCatalog's item entries; pageOf(id): the page an item's link opens (null for none).
 */
/**
 * An item's icon for the planner: [1x src, w, h], then its sharper files ([[src, w], ...]: the @3x and the
 * page art, tools/page-art) when it has any, for planner-core.js's srcset (tests/page-art-sharp.test.js).
 */
function iconRow(icon) {
  const sharper = sources(icon).filter((s) => s.src !== icon.src).map((s) => [s.src, s.w]);
  return sharper.length ? [icon.src, icon.w, icon.h, sharper] : [icon.src, icon.w, icon.h];
}

export function plannerData({ recipes, entries, names, pageOf, remake, costs, ency, newItems = new Map() }) {
  const ways = new Map(entries.map((e) => [e.it.id, e.ways]));
  const used = new Set();
  for (const r of Object.values(recipes)) {
    for (const x of [...(r.inputs || []), ...(r.outputs || [])]) used.add(x.classTsid);
    if (r.tool) used.add(r.tool);
  }
  const plain = (html) => plainText(html);
  const nameOf = (id) => names.get(id)?.name || newItems.get(id)?.name || remake.uses[id]?.label || id;
  const pluralOf = (id) => names.get(id)?.plural || newItems.get(id)?.plural || nameOf(id);
  const conv = (c) => plain(convWords(c, { link: (id, label = nameOf(id)) => label, pluralOf, tool: (id) => `the ${nameOf(id)}` }));
  const harvest = (h) => {
    const tools = (h.tools || []).filter((t) => names.has(t));
    const text = h.text.replace(/\.$/, '');
    return `${text}${tools.length ? ` with ${tools.length === 1 ? `a ${nameOf(tools[0])}` : `a ${tools.slice(0, -1).map(nameOf).join(', ')} or ${nameOf(tools[tools.length - 1])}`}` : ''}.`;
  };

  const madeBy = new Map();
  for (const [key, r] of Object.entries(recipes)) for (const o of r.outputs || []) (madeBy.get(o.classTsid) || madeBy.set(o.classTsid, []).get(o.classTsid)).push(key);
  const items = {};
  const vendorKeys = new Set();
  for (const id of [...used].sort()) {
    const w = ways.get(id) || [];
    const sold = w.filter((x) => x.kind === 'sold' && x.price > 0).map((x) => [x.vendor, x.price])
      .filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i);
    for (const [v] of sold) vendorKeys.add(v);
    const other = [
      ...w.filter((x) => x.harvest).map((x) => harvest(x.harvest)),
      ...w.filter((x) => x.conv).map((x) => conv(x.conv)),
      ...w.filter((x) => x.kind === 'other' && x.text).map((x) => x.text),
    ].filter((x, i, a) => x && a.indexOf(x) === i)
      // A party's leftovers are the least useful way to stock up: last.
      .sort((a, b) => Number(PARTY.test(a)) - Number(PARTY.test(b)));
    // Its recipes: a recipe that takes the item itself never makes it here; a transmogrifier's last.
    const r = (madeBy.get(id) || []).filter((k) => !(recipes[k].inputs || []).some((i) => i.classTsid === id))
      .sort((a, b) => Number(transmog(recipes[a])) - Number(transmog(recipes[b])));
    // Made by default, unless the only recipes change one thing into another and it can be had another way
    // (a Cherry is picked, not changed out of Grapes).
    const mk = r.some((k) => !transmog(recipes[k])) || (r.length > 0 && !sold.length && !w.some((x) => x.harvest || x.conv));
    const icon = ency.items.get(id)?.icon || newItems.get(id)?.icon;
    const page = pageOf(id);
    items[id] = {
      n: nameOf(id), pl: pluralOf(id),
      ...(icon ? { ic: iconRow(icon) } : {}),
      ...(page ? { h: pathOf(`item:${page}`) } : {}),
      ...(sold.length ? { s: sold } : {}),
      // A party's leftovers only when there is no other way.
      ...(other.length ? { f: (other.some((x) => !PARTY.test(x)) ? other.filter((x) => !PARTY.test(x)) : other).slice(0, WAYS) } : {}),
      ...(r.length ? { r, mk: mk ? 1 : 0 } : {}),
      // A new player's first sources (the tour, the practice streets: handouts.mjs `start`), then the solo kit.
      ...(w.some((x) => x.start) ? { g: w.filter((x) => x.start).map((x) => x.text).filter((x, i, a) => a.indexOf(x) === i) } : {}),
      ...(remake.starter.has(id) ? { st: 1 } : {}),
    };
  }

  const skills = {};
  const outRecipes = {};
  for (const [key, r] of Object.entries(recipes)) {
    const c = costs.recipeCosts(r);
    for (const s of c.skills) {
      skills[s] ||= { n: ency.entries.get(`skills:${s}`)?.name || remake.skillName(s), ...(ency.entries.has(`skills:${s}`) ? { h: pathOf(`skills:${s}`) } : {}) };
    }
    outRecipes[key] = {
      n: r.name, t: r.tool || '',
      i: (r.inputs || []).map((x) => [x.classTsid, x.qty]), o: (r.outputs || []).map((x) => [x.classTsid, x.qty]),
      s: c.skills, e: c.energy || 0, ms: c.ms, ...(c.batchMs ? { b: c.batchMs } : {}), ...(r.taskLimit ? { lim: r.taskLimit } : {}),
    };
  }

  const vendors = {};
  const labelOf = new Map(entries.flatMap((e) => e.ways.filter((x) => x.kind === 'sold').map((x) => [x.vendor, x.label])));
  for (const v of [...vendorKeys].sort()) {
    const store = ency.entries.get(`stores:${v}`);
    vendors[v] = {
      n: labelOf.get(v) || store?.name || v,
      ...(store ? { h: pathOf(`stores:${v}`), c: ency.storeStreets(v), near: ency.storeNear(v).map((s) => [s.name, s.region, pathOf(s.key)]) } : {}),
    };
  }
  return { items, recipes: outRecipes, vendors, skills };
}

/** The file: one line per item and per recipe, so a change reads as a small diff. */
export function plannerJson(data) {
  const block = (obj) => Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
  return `{"about":"The recipe planner's data (tools/catalog/planner.mjs); planned by encyclopedia/planner-core.js.",\n"items":{\n${block(data.items)}},\n"recipes":{\n${block(data.recipes)}},\n"vendors":{\n${block(data.vendors)}},\n"skills":{\n${block(data.skills)}}}\n`;
}
