/**
 * The encyclopedia's Stores section (Austin 2026-11-05): one page per kind of store,
 * at /encyclopedia/stores/<store key>/, with what it sells at what price and every
 * street that has one, linked to the Streets pages. loadEncyclopedia (data.mjs) calls
 * addStores after addStreets; build.mjs draws each page with storePage (the section's
 * list is the shared section index).
 *
 * Sources: js/store-catalog.js (Tiny Speck's catalog_stores.js: the stock and its
 * prices) through js/vendor.js VENDOR_PROFILES (the remake's buy and sell-back prices and
 * its one-line shop blurbs), and js/vendor-npcs.js (the stores a vendor of its own keeps:
 * Tiny Speck's description of the vendor and its buy tooltip). A street has a store when
 * the remake puts one there: its Street Spirit's (streets.mjs, as game.js picks it) or a
 * vendor standing on it (street-ecology.json `vendors`).
 */
import { join } from 'node:path';
import { SEASONAL_STOCK, SEASONS } from '../../public/js/seasons.js?v=05dd1fae';
import { esc, fmt } from './parts.mjs';

const PUB = join(import.meta.dirname, '..', '..', 'public');
const mod = (name) => import(join(PUB, 'js', name));

export const storesSection = { key: 'stores', label: 'Stores', one: 'store', css: 'encyclopedia/streets.css', blurb: 'Every kind of store: what it sells, at what price, and the streets that have one.' };

/** An entry `stores:<key>` per store in js/vendor.js VENDOR_PROFILES. */
export async function addStores(d, { itemIcon, portrait }) {
  const [vendor, npcs, stores] = await Promise.all([mod('vendor.js'), mod('vendor-npcs.js'), mod('store-catalog.js')]);
  const keyOfId = new Map(stores.STORE_CATALOG.map((s) => [s.storeId, s.key]));
  const keeperOf = new Map(Object.entries(npcs.VENDOR_NPCS).map(([cls, v]) => [keyOfId.get(v.storeId), cls]));
  const streetsOf = new Map();
  for (const e of d.entries.values()) {
    if (e.section !== 'streets') continue;
    for (const key of new Set([e.street.store, ...e.street.npcStores.map((v) => v.store)].filter(Boolean))) (streetsOf.get(key) || streetsOf.set(key, []).get(key)).push(e.key);
  }
  for (const p of Object.values(vendor.VENDOR_PROFILES)) {
    const keeper = keeperOf.get(p.key) || null;
    const npc = keeper ? npcs.VENDOR_NPCS[keeper] : null;
    const streets = streetsOf.get(p.key) || [];
    const seasonal = [];
    for (const [seasonId, byStore] of Object.entries(SEASONAL_STOCK)) {
      const offers = byStore?.[p.key];
      if (!offers?.length) continue;
      const season = SEASONS[seasonId];
      seasonal.push({
        seasonId,
        seasonLabel: season?.label || seasonId,
        window: season?.window || '',
        offers: offers.map((o) => ({
          classTsid: o.classTsid,
          label: o.label || o.classTsid,
          buyPrice: o.cost,
          icon: itemIcon(o.classTsid),
        })),
      });
    }
    d.entries.set(`stores:${p.key}`, {
      key: `stores:${p.key}`, section: 'stores', id: p.key, name: p.label, status: 'source', register: '', refs: [],
      group: keeper ? 'Kept by a vendor of their own' : 'Kept by Street Spirits', storeName: p.label.replace(/ Vendor$/, ''),
      icon: (keeper && portrait(keeper)) || itemIcon('street_spirit'),
      desc: p.desc,
      shop: {
        key: p.key, buyMultiplier: p.buyMultiplier, offers: p.offers.filter((o) => o.classTsid), seasonal, keeper, keeperDesc: npc?.desc || '', buyTooltip: npc?.buyTooltip || '',
        streets, person: d.stores.get(p.key) || null, near: nearestStreets(streets, d.entries),
      },
    });
  }
  for (const x of await specialStores(d)) {
    const streets = [...new Set(x.streets.map((t) => d.streetKeyOf?.(t)).filter(Boolean))];
    streetsOf.set(x.key, streets);
    d.entries.set(`stores:${x.key}`, {
      key: `stores:${x.key}`, section: 'stores', id: x.key, name: x.label, status: 'source', register: '', refs: [],
      group: 'Stores of their own', storeName: x.label,
      icon: (x.keeper && portrait(x.keeper)) || itemIcon(x.iconItem || 'street_spirit'),
      desc: x.desc,
      shop: {
        key: x.key, buyMultiplier: x.buyMultiplier, offers: x.offers, keeper: x.keeper || null, keeperDesc: '', buyTooltip: x.verb || '',
        streets, person: x.keeper && d.entries.has(`people:${x.keeper}`) ? `people:${x.keeper}` : null, near: nearestStreets(streets, d.entries),
        own: x.own, whereText: x.where || '', subline: x.subline,
      },
    });
  }
  d.storeStreets = (key) => streetsOf.get(key)?.length || 0;
  d.storeNear = (key, n = NEAR) => nearestStreets(streetsOf.get(key) || [], d.entries, n);
}

/*
 * Encyclopedia review (Austin 2026-12-10, gap 9): the stores that are not a Street Spirit's or a street vendor's,
 * each from the game's own store data: the Furniture Store (features/homes-feature.js furnitureStoreProfile), the
 * Fox Ranger (js/foxes.js foxRangerStoreProfile), the Race Ticket Dispenser (js/races.js), the Bureaucratic Hall
 * (js/bureaucratic-hall.js HALL_STORE) and the Extremely Rare Items Vendor (js/quest-rooms/penalty.js
 * rareStoreProfile, with js/rare-vendor.js RARE_VENDOR_OFFERS). Prices as the game sells them; `streets` are
 * street tsids; `own` is our line about how the store works; `where`, a rule when it is not a fixed street.
 */
export async function specialStores(d) {
  const [homes, foxes, races, hall, halls, penalty, rare, ecology] = await Promise.all([
    mod('features/homes-feature.js'), mod('foxes.js'), mod('races.js'), mod('bureaucratic-hall.js'), mod('features/bureaucratic-halls-feature.js'),
    mod('quest-rooms/penalty.js'), mod('rare-vendor.js'), import(join(PUB, 'assets/content/street-ecology.json'), { with: { type: 'json' } }).then((m) => m.default),
  ]);
  const G = (t) => (String(t).startsWith('L') ? `G${String(t).slice(1)}` : String(t));
  const label = (cls, fallback) => d.entries.get(`item:${cls}`)?.name || fallback || cls;
  const offers = (list, price = (o) => o.buyPrice ?? o.cost) => list.map((o) => ({ classTsid: o.classTsid, label: o.label || label(o.classTsid), buyPrice: price(o) }));
  const furniture = homes.furnitureStoreProfile();
  const fox = foxes.foxRangerStoreProfile();
  const rareP = penalty.rareStoreProfile();
  const preserves = Object.entries(ecology.wildlife || {}).filter(([, w]) => Number(w?.npc_fox_ranger) > 0).map(([t]) => G(t));
  return [
    { key: 'furniture', label: furniture.label, iconItem: 'furniture_chair', buyMultiplier: furniture.buyMultiplier ?? 0.5, offers: offers(furniture.offers), desc: furniture.desc,
      subline: 'Store, in your own house', streets: [],
      own: 'Nobody keeps this store. In your own house, open Decorate mode (Shift+D) and press Furniture Store at the bottom of the tray. It sells back what you sell it for half its price. The Snap Frame and the Painting are Groddle’s own additions: Glitch sold neither anywhere.',
      where: 'In your own house, from Decorate mode. Not on any street.' },
    { key: 'fox_ranger', label: fox.label, keeper: 'npc_fox_ranger', buyMultiplier: fox.buyMultiplier, offers: offers(fox.offers), desc: fox.desc, streets: preserves,
      subline: 'Store, kept by the Fox Ranger', verb: 'Buy things',
      own: `A Fox Ranger stands at the way in to each Fox Brushing Preserve. Talk to him first: a Fox Brushing License costs ${foxes.FOX_LICENSE.cost.toLocaleString('en-US')} currants and comes with ${foxes.FOX_LICENSE.brush} brush and ${foxes.FOX_LICENSE.bait} bait. After that he sells brushes and bait, and gives tips. He buys nothing.` },
    { key: 'race_tickets', label: 'Race Ticket Dispenser', iconItem: races.RACE_DISPENSER_CLASS, buyMultiplier: 0, offers: offers(races.RACE_STORE_ITEMS), desc: 'Dispenses race tickets!',
      streets: Object.keys(races.RACE_DISPENSER_STREETS), subline: 'Store, a machine on the street', verb: 'Purchase a race ticket',
      own: `Click the dispenser and choose purchase. Every ticket costs ${races.RACE_TICKET_PRICE} currants, and you can carry ${races.RACE_TICKET_STACK} of each. Using a ticket starts its game. Online, the other players it needs must be on the street, and the ticket says how many that is. The machine buys nothing.` },
    { key: 'bureaucratic_hall', label: 'Bureaucratic Hall', keeper: hall.BUREAUCRAT_CLASS, buyMultiplier: 0, offers: offers(hall.HALL_STORE), desc: 'Papers and permits, for a fee, after a conversation.',
      streets: Object.values(halls.HALL_DOORS).map((h) => h.street), subline: 'Store, kept by the bureaucrats', verb: hall.HALL_TEXT?.talkTooltip || '',
      own: 'There is no shop window here: walk through a hall’s door, talk to a bureaucrat and ask for what you need. "We only accept cash." Anyone can get a Card-Carrying Qualification; Your Papers need Bureaucratic Arts I, and a General Building Permit Bureaucratic Arts II. The hall buys nothing.',
      where: 'Inside the Bureaucratic Halls, through doors on these streets.' },
    { key: 'rare_items', label: rare.RARE_VENDOR_LABEL, keeper: 'npc_rare_item_vendor', buyMultiplier: rareP.buyMultiplier, offers: [...offers(rareP.offers), ...offers(rare.RARE_VENDOR_OFFERS)], desc: rareP.desc,
      streets: [rare.RARE_VENDOR_STREET], subline: 'Store, kept by its vendor', verb: rare.RARE_VENDOR_BUY_TOOLTIP,
      own: 'He stands on Haqiq Cedony only while it is night on Ur’s clock, and buys nothing. Some of his things are limited: when they are gone, they are gone. The Stoot Barfield Pullstring Doll is Groddle’s own addition; Glitch’s staff set him out by hand for short sales.',
      where: `${rare.RARE_VENDOR_SUBTITLE}, on this street.` },
  ];
}

/** How many of a store's streets its page and the item pages name as the nearest. */
export const NEAR = 3;

/**
 * PURE (players in Global, 12-08): a store's streets nearest to where every new player starts
 * (streets.mjs hopsFromStart: the fewest streets walked on open roads), then by name; a street a
 * new player cannot walk to yet comes last. [{ key, name, place, region, hops }]
 */
export function nearestStreets(keys, entries, n = NEAR) {
  return keys.map((k) => entries.get(k)).filter(Boolean)
    .map((e) => ({ key: e.key, name: e.name, place: e.street.place, region: entries.get(e.street.place)?.name || '', hops: e.street.hops ?? null }))
    .sort((a, b) => (a.hops ?? Infinity) - (b.hops ?? Infinity) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.key.localeCompare(b.key))
    .slice(0, n);
}

/** The nearest streets as linked words, by region: "Hechey Track and Grand Mile in Groddle Forest; Gregarious Grange in Groddle Meadow" (P: the page's parts). */
export function nearWords(near, P) {
  const byRegion = new Map();
  for (const s of near) (byRegion.get(s.place) || byRegion.set(s.place, []).get(s.place)).push(s);
  const and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
  return [...byRegion.values()].map((list) => `${and(list.map((s) => `<a href="${P.href(s.key)}">${esc(s.name)}</a>`))}${list[0].region ? ` in <a href="${P.href(list[0].place)}">${esc(list[0].region)}</a>` : ''}`).join('; ');
}

/** One store's page body (build.mjs wraps it in the page frame and the pager). */
export function storePage(e, P, { info, kit }) {
  const s = e.shop;
  const { band, sub } = kit;
  const sells = s.offers.map((o) => P.tile(`item:${o.classTsid}`, { name: info(`item:${o.classTsid}`) ? '' : o.label, sub: P.currants(o.buyPrice) }));
  const seasonalHtml = (s.seasonal || []).length ? sub('Seasonal stock', `<p class="ency-lead-small">Only stocked while each holiday is on.</p>\n        ${s.seasonal.map((g) => {
    const hKey = `holidays:${g.seasonId}`;
    const hLabel = info(hKey) ? `<a href="${P.href(hKey)}">${esc(g.seasonLabel)}</a>` : esc(g.seasonLabel);
    const tiles = g.offers.map((o) => {
      const iKey = `item:${o.classTsid}`;
      const has = Boolean(info(iKey));
      return P.tile(iKey, { name: has ? '' : o.label, pic: has ? null : o.icon, sub: P.currants(o.buyPrice) });
    });
    return `<h4>During ${hLabel}${g.window ? ` (${esc(g.window)})` : ''}</h4>\n        ${P.tiles(tiles, 'ency-shop')}`;
  }).join('\n        ')}`) : '';
  const byPlace = new Map();
  for (const k of s.streets) { const st = info(k); (byPlace.get(st.street.place) || byPlace.set(st.street.place, []).get(st.street.place)).push(st); }
  const places = [...byPlace.keys()].sort((a, b) => info(a).name.localeCompare(info(b).name, 'en', { sensitivity: 'base' }));
  const where = places.map((pk) => `<div class="st-region"><h3><a href="${P.href(pk)}">${esc(info(pk).name)}</a> <span class="count">${fmt(byPlace.get(pk).length)}</span></h3>${P.chips(byPlace.get(pk).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })).map((st) => P.chip(esc(st.name), { link: P.href(st.key), cls: 'ency-place' })))}</div>`).join('\n        ');
  const person = s.person && info(s.person) ? P.tiles([P.tile(s.person, { sub: 'keeps it' })]) : '';
  const original = s.own ? `<p class="cat-desc">${esc(s.own)}</p>${s.buyTooltip ? `<p class="ency-talk">${esc(s.buyTooltip)}</p>` : ''}` : s.keeper
    ? `<div class="cat-desc"><p>${esc(s.keeperDesc)}</p></div>${s.buyTooltip ? `<p class="ency-talk">${esc(s.buyTooltip)}</p>` : ''}<p class="cat-source">In Tiny Speck’s words, from their game code. The line below is the remake’s.</p>`
    : '<p class="cat-desc">A Street Spirit keeps this store: the stock is Tiny Speck’s, from their store catalog. The line below is the remake’s.</p>';
  return `${kit.entryHead(e, P, { subline: esc(s.subline || (s.keeper ? 'Store, kept by its vendor' : 'Store, kept by a Street Spirit')) })}
  <main>
${band('about-h', 'About this store', `${original}<p>${esc(e.desc)}</p>${person ? sub('Who keeps it', person) : ''}`)}
${band('sells-h', 'What it sells', `${P.tiles(sells, 'ency-shop')}${seasonalHtml ? `\n        ${seasonalHtml}` : ''}`, { alt: true, lead: `Prices in currants, as the remake sells them before Imagination upgrades. ${s.buyMultiplier > 0 ? 'It buys back what you sell it too.' : 'It buys nothing back.'}` })}
${band('where-h', 'Where to find one', (s.whereText ? `<p class="ency-lead-small">${esc(s.whereText)}</p>\n        ` : '') + (s.streets.length ? `<p class="ency-lead-small">On ${fmt(s.streets.length)} street${s.streets.length === 1 ? '' : 's'} in ${fmt(places.length)} region${places.length === 1 ? '' : 's'}.</p>\n        ${s.near.length ? `<p class="ency-near">Nearest to where new players start: ${nearWords(s.near, P)}.</p>\n        ` : ''}${where}` : s.whereText ? '' : '<p class="cat-muted">No street in the remake has one.</p>'))}
  </main>`;
}
