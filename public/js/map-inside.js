/**
 * WHAT IS INSIDE A COMMUNITY MAP (Austin 2026-12-22, of the item map drawn for Old Growth: "On the community maps
 * listings, would there be some ways could see a similar listing of all that this individual community maps
 * contains? Ideally it would list everything out visually just like that artifact."): the page at /maps/<id>/
 * (the site's src/MapsPages.php inside(), which draws the frame, title and Play), filled in from the same bundle the
 * game plays (GET groddle/v1/maps/drafts/<id>/play), so no maker writes any of it and it can't fall out of step.
 *
 *   insideOf(bundle)    PURE: everything the page says, as plain rows (tests/map-inside.test.js)
 *   drawInside(el, m)   the page: only the parts the map has something for. All words go in as text.
 *
 * The bundle is asked for as a guest: with a player's session it would count as playing the map (MapVotes).
 */
import { aftersOf, givesOf, takesOf } from './map-routines.js?v=6804c889';
import { isGameItem, loopOf, mapPlan, nameOf, shrineOf, worthOf } from './map-real.js?v=0f2bf7cf';
import { ITEM_NAMES } from './item-names-data.js?v=0553cee9';
import { normaliseRides, ridesElement } from './map-rides.js?v=8b6caac6';
import { changesWords, originalOf, streetChanges } from './street-changes.js?v=13cfb06f';
import { giantDisplayName } from './giant-names.js?v=0e295891';

const listOf = (v) => (Array.isArray(v) ? v : []);
const uniq = (l) => [...new Set(l)];
const HEX = /^#?([0-9a-f]{6})$/i;
const HUB = { w: 760, h: 460 };

/** How a thing is come by that is not made: the shortest true words for the first way there is. */
function comesFrom(ways, about) {
  if (about.places.length > 1 || about.lies) return about.places.length > 1 ? 'lying about on the trails' : `lying about in ${about.places[0]}`;
  const sure = ways.find((w) => w.kind === 'creature' && !w.maybe);
  if (sure) return about.places.length ? `at ${sure.who}` : `from ${sure.who}`;
  const shop = ways.find((w) => w.kind === 'shop');
  if (shop) return `sold at ${shop.name}`;
  const luck = ways.find((w) => w.kind === 'creature');
  if (luck) return `now and then from ${luck.who}`;
  const hearts = ways.find((w) => w.kind === 'hearts');
  if (hearts) return `a gift from ${hearts.who}`;
  const quest = ways.find((w) => w.kind === 'quest');
  return quest ? 'a quest reward' : '';
}

/** PURE: { title, streets, region, people, lying, stations, shops, shrines, items, quests, badges, buffs, outfits, chain }. */
export function insideOf(bundle) {
  const streets = Object.values(bundle?.streets || {});
  const plan = mapPlan({ ...bundle, title: bundle?.draft?.title, streets });
  const loop = loopOf(plan);
  const place = new Map(streets.map((s) => [s.tsid, String(s.label || '')]));
  const raw = new Map(streets.flatMap((s) => listOf(s.creatures).map((c) => [`${s.tsid}/${c.id}`, c])));
  const named = plan.people.filter((p) => p.n.name);
  const verbs = named.flatMap((p) => p.n.verbs.map((v) => ({ p, v })));
  const portion = ({ id, n = 1 }) => ({ id, n, name: nameOf(plan, id) });
  const own = (id) => plan.items.has(id) || isGameItem(id);

  // What a place or an animal turns one thing into: a verb that takes and gives, or one that takes and sets a flag a later verb of its own gives for (a marshmallow over a fire).
  const works = [];
  for (const { p, v } of verbs) {
    const gives = givesOf(v).filter((g) => g.item).map((g) => ({ id: g.item, n: g.n || 1 }));
    if (!gives.length) continue;
    const from = takesOf(v).length ? v : p.n.verbs.find((w) => takesOf(w).length && [w, ...aftersOf(w)].flatMap((x) => listOf(x.sets)).some((s) => listOf(v.needs).includes(s)));
    const takes = from ? takesOf(from).filter((t) => own(t.id)) : [];
    if (takes.length) for (const g of gives) works.push({ who: p.n.name, key: p.key, label: from.label, takes, gives: g, person: p.n.guide !== false });
  }
  const setter = (flag) => verbs.find(({ v }) => [v, ...aftersOf(v)].some((x) => listOf(x.sets).includes(flag)));

  const people = [];
  for (const p of named) {
    if (p.n.guide === false || people.some((q) => q.name === p.n.name)) continue;
    const same = named.filter((q) => q.n.name === p.n.name);
    const gives = new Map();
    for (const { n } of same) for (const v of n.verbs) {
      if (v.once || listOf(v.needs).some((c) => c.startsWith('quest:') && !c.endsWith(':done'))) continue;
      const at = Number(/^hearts:(\d)$/.exec(listOf(v.needs).find((c) => /^hearts:\d$/.test(c)) || '')?.[1] || 0);
      if (!v.every && !takesOf(v).length) continue;
      for (const g of givesOf(v).filter((x) => x.item)) {
        const row = gives.get(g.item) || gives.set(g.item, { ...portion({ id: g.item }), n: 0, later: 0, at: 0, day: v.every === 'day', wants: [] }).get(g.item);
        const many = (g.n || 1) * (v.every ? v.times || 1 : 1);
        if (at) { row.later += many; row.at = Math.max(row.at, at); } else row.n += many;
        if (!row.wants.length) row.wants = takesOf(v).filter((t) => own(t.id)).map((t) => portion({ id: t.id, n: (t.n || 1) * (v.every ? v.times || 1 : 1) }));
      }
    }
    people.push({ key: p.key, name: p.n.name, about: p.n.about || '', place: place.get(p.tsid), hearts: same.reduce((n, q) => Math.max(n, q.n.hearts?.max || 0), 0), gives: [...gives.values()], does: uniq(same.flatMap((q) => q.n.verbs.filter((v) => !v.offers && !v.shop && !v.open).map((v) => v.label))).slice(0, 6), pic: raw.get(p.key) });
  }

  const lying = new Map();
  for (const { p, v } of verbs) {
    if (p.n.guide !== false || !(v.every || v.once) || takesOf(v).length) continue;
    for (const g of givesOf(v).filter((x) => x.item)) {
      const row = lying.get(g.item) || lying.set(g.item, { ...portion({ id: g.item }), n: 0, day: v.every === 'day', places: [], seen: new Set() }).get(g.item);
      if (!row.seen.has(p.key)) row.n += g.n || 1;
      row.seen.add(p.key);
      row.lies ||= p.n.name === row.name;
      row.places = uniq([...row.places, place.get(p.tsid)]);
    }
  }
  const whence = (id) => comesFrom(loop.get(id)?.from || [], { places: lying.get(id)?.places || [], lies: Boolean(lying.get(id)?.lies) });

  const taught = (id) => {
    for (const { p, v } of verbs) if (listOf(v.teaches).includes(id)) return p.n.name;
    for (const { n } of named) for (const h of n.hearts?.at || []) if (listOf(h.teaches).includes(id)) return `${n.name}, at ${h.n} hearts`;
    return '';
  };
  const recipeRow = (r) => ({ takes: r.takes.map(portion), gives: portion(r.gives), worth: r.takes.reduce((s, t) => s + worthOf(plan.items, t.id) * (t.n || 1), 0), out: worthOf(plan.items, r.gives.id) * (r.gives.n || 1), secret: Boolean(r.secret), taught: r.secret ? taught(r.id) : '' });
  const stations = [...plan.stations.values()].map((s) => {
    const opens = verbs.find(({ v }) => v.make === s.id);
    const flag = listOf(opens?.p.n.when).find((c) => c.startsWith('map:'));
    const built = flag ? setter(flag)?.v : null;
    const also = opens ? works.filter((w) => w.key === opens.p.key).map((w) => recipeRow({ takes: w.takes, gives: w.gives })) : [];
    return { id: s.id, name: s.name, pic: s.pic, place: opens ? place.get(opens.p.tsid) : '', needs: built ? takesOf(built).filter((t) => own(t.id)).map(portion) : [], recipes: [...also, ...[...plan.recipes.values()].filter((r) => r.at === s.id).map(recipeRow)] };
  }).filter((s) => s.recipes.length);

  const shops = [...plan.shops.values()].map((s) => { const at = verbs.find(({ v }) => v.shop === s.id); return { name: s.name, keeper: at?.p.n.name || '', place: at ? place.get(at.p.tsid) : '', buys: s.buys, sells: s.sells.map((g) => ({ ...portion(g), price: g.price || Math.max(1, worthOf(plan.items, g.id)) })) }; });
  const shrines = streets.map((s) => [shrineOf(s), s.label]).filter(([x]) => x).map(([x, at]) => ({ giant: giantDisplayName(x.giant), place: at }));

  const made = new Set([...[...plan.recipes.values()].map((r) => r.gives.id), ...works.filter((w) => !w.person).map((w) => w.gives.id)]);
  const items = [...loop.values()].filter((r) => plan.items.has(r.id) || r.from.length).map((r) => ({ id: r.id, name: nameOf(plan, r.id), about: plan.items.get(r.id)?.about || '', own: plan.items.has(r.id), made: made.has(r.id), keep: Boolean(plan.items.get(r.id)?.keep), worth: worthOf(plan.items, r.id), sells: r.sells, favor: r.favor / 10, eat: r.eat })).sort((a, b) => b.worth - a.worth || a.name.localeCompare(b.name));

  const cond = (c) => {
    const quest = /^quest:([a-z0-9_]+):done$/.exec(c);
    if (quest) return plan.quests.has(quest[1]) ? `“${plan.quests.get(quest[1]).title}” is done` : '';
    if (c.startsWith('knows:')) { const r = plan.recipes.get(c.slice(6)); return r ? `you know how to make ${nameOf(plan, r.gives.id)}` : ''; }
    if (c.startsWith('buff:')) return plan.buffs.has(c.slice(5)) ? `“${plan.buffs.get(c.slice(5)).name}” is on you` : '';
    if (c.startsWith('map:')) { const s = setter(c); return s ? `you have done “${s.v.label}” (${s.p.n.name})` : ''; }
    const has = /^has:([a-z0-9_]+)/.exec(c);
    return has ? `you have ${nameOf(plan, has[1])}` : '';
  };
  const quests = [...plan.quests.values()].map((q) => {
    const at = verbs.find(({ v }) => v.offers === q.id);
    const badge = plan.badges.get(q.rewards.badge);
    const w = q.done.wear ? listOf(bundle.wardrobe).find((o) => o.id === q.done.wear) : null;
    return { id: q.id, title: q.title, about: q.about || '', who: at?.p.n.name || q.from || '', where: at ? place.get(at.p.tsid) : '', verb: at?.v.label || '', start: listOf(q.start).map(cond).filter(Boolean), daily: q.repeat === 'day', steps: q.steps.map((s) => s.text), rewards: { img: q.rewards.img || 0, currants: q.rewards.currants || 0, mood: q.rewards.mood || 0, energy: q.rewards.energy || 0, items: listOf(q.rewards.items).map(portion), favor: q.rewards.favor ? { giant: giantDisplayName(q.rewards.favor.giant), points: q.rewards.favor.points } : null, wear: w?.name || '' }, badge: badge ? { name: badge.name, about: badge.about, pic: badge.pic } : null };
  });

  return {
    copies: streets.map((s) => ({ of: originalOf(s), street: s })).filter((x) => x.of),
    proposal: proposalOf(bundle?.proposal),
    title: plan.title, sky: streets[0]?.gradient || null, streets: streets.map((s) => ({ tsid: s.tsid, name: String(s.label || '') })), region: regionOf(bundle?.hub, streets),
    people, lying: [...lying.values()].map(({ seen, ...r }) => r), stations, shops, shrines, items, quests,
    buffs: [...plan.buffs.values()].map((b) => ({ name: b.name, about: b.about, pic: b.pic, secs: b.secs, from: uniq(verbs.filter(({ v }) => listOf(v.buffs).includes(b.id)).map(({ p }) => p.n.name)) })).filter((b) => b.from.length),
    outfits: listOf(bundle?.wardrobe).map((o) => ({ name: String(o?.name || ''), svg: String(o?.svg || '') })).filter((o) => o.svg.startsWith('<svg')),
    chain: chainOf({ plan, works: works.filter((w) => !w.person), quests: [...plan.quests.values()], loop, portion, whence, shops, shrines }), pics: plan.items,
  };
}

/** PURE: a map's proposal as [{ head } | { text }]: a line in capitals is a heading, an empty line starts a paragraph. */
export function proposalOf(text) {
  return String(text || '').split(/\n\s*\n/).flatMap((part) => part.split('\n').map((l) => l.trim()).filter(Boolean)).map((l) => (l.length < 60 && l === l.toUpperCase() && /[A-Z]{3}/.test(l) ? { head: l } : { text: l }));
}

/** The region map as the maker drew it: its picture, and each street's line on it, as shares of its size. */
function regionOf(hub, streets) {
  const lines = listOf(hub?.map?.streets).filter((l) => streets.some((s) => s.tsid === l.tsid) && [l.x1, l.y1, l.x2, l.y2].every(Number.isFinite));
  return lines.length > 1 ? { bg: typeof hub.map.bg === 'string' ? hub.map.bg : '', color: HEX.test(hub.map.color || '') ? hub.map.color : '', rides: normaliseRides(hub.map.rides), lines: lines.map((l) => ({ name: String(l.name || ''), x1: l.x1 / HUB.w, y1: l.y1 / HUB.h, x2: l.x2 / HUB.w, y2: l.y2 / HUB.h })) } : null;
}

/**
 * The one worked example at the top: the thing a quest asks you to sell or donate, else what takes most making (then
 * is worth most). { raw: [...], mid: [...], end, sells, favor, worth, cost }, or null when nothing is made of anything.
 */
function chainOf({ plan, works, quests, loop, portion, whence, shops, shrines }) {
  const how = new Map();
  for (const w of works) if (!how.has(w.gives.id)) how.set(w.gives.id, { takes: w.takes, at: w.who });
  for (const r of plan.recipes.values()) if (!how.has(r.gives.id)) how.set(r.gives.id, { takes: r.takes, at: plan.stations.get(r.at)?.name || '', n: r.gives.n || 1 });
  if (!how.size) return null;
  const deep = (id, seen = []) => (!how.has(id) || seen.includes(id) ? 0 : 1 + Math.max(...how.get(id).takes.map((t) => deep(t.id, [...seen, id]))));
  const asked = quests.flatMap((q) => q.steps.map((s) => (['sell', 'donate'].includes(s.count?.kind) ? s.count.what : null))).find((id) => id && how.has(id));
  const end = asked || [...how.keys()].sort((a, b) => deep(b) - deep(a) || worthOf(plan.items, b) - worthOf(plan.items, a))[0];
  const mid = how.get(end).takes.filter((t) => how.has(t.id));
  const raw = new Map();
  for (const t of [...mid.flatMap((m) => how.get(m.id).takes.map((x) => ({ id: x.id, n: (x.n || 1) * (m.n || 1) }))), ...how.get(end).takes.filter((t) => !how.has(t.id))]) raw.set(t.id, (raw.get(t.id) || 0) + (t.n || 1));
  const row = loop.get(end) || {};
  const cost = [...raw].reduce((s, [id, n]) => s + worthOf(plan.items, id) * n, 0);
  return {
    raw: [...raw].map(([id, n]) => ({ ...portion({ id, n }), note: whence(id) || (how.has(id) ? `made at ${how.get(id).at}` : '') })), mid: mid.map((t) => ({ ...portion(t), note: how.get(t.id).at ? `made at ${how.get(t.id).at}` : '' })),
    end: { ...portion({ id: end }), at: how.get(end).at }, worth: worthOf(plan.items, end), cost, sells: row.sells || 0, favor: Math.round(worthOf(plan.items, end) * 0.1), img: Math.round(worthOf(plan.items, end) * 0.2), shop: shops.find((s) => s.buys) || null, shrine: shrines[0] || null,
  };
}

// —— Drawing it ——

const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined && v !== false) { if (k === 'class') el.className = v; else el.setAttribute(k, v); }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return el;
};
const many = (m, { id, n, name }) => (n > 1 ? `${n} ${m.pics.get(id)?.plural || (!m.pics.has(id) && ITEM_NAMES[id]?.split('|')[1]) || name}` : name);
const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** Pictures: a map's own by the bundle's address, a library one by its name, a game item by its icon; cut to a frame on a canvas once it is near the screen. */
function pictures(art) {
  const sheets = new Map();
  const load = (url) => sheets.get(url) || sheets.set(url, new Promise((ok) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => ok(i);
    i.onerror = () => { sheets.delete(url); ok(null); };
    i.src = url;
  })).get(url);
  const url = (sprite) => { const u = art?.[sprite]?.url; return typeof u === 'string' && /^\/maps-art\/[a-z0-9-]+\/[0-9a-f]{64}$/.test(u) ? u : /^[a-z0-9_]+$/i.test(sprite || '') && !String(sprite).startsWith('gz_') ? `/assets/decos/groddle/${sprite}.webp` : ''; };
  const near = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { near.unobserve(e.target); e.target.paint(); } }, { rootMargin: '500px' });
  return {
    url,
    /** `frame` [x, y, w, h] of the sheet, or all of it; at most w by h CSS px. */
    cut(sprite, frame, w, hi, name = '') {
      const c = h('canvas', { width: 1, height: 1, class: 'in-pic', ...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': 'true' }) });
      const u = url(sprite);
      c.style.width = `${w}px`;
      c.style.height = `${hi}px`;
      c.paint = async () => {
        const img = u ? await load(u) : null;
        if (!img) { c.classList.add('in-pic-none'); return; }
        const [x, y, fw, fh] = frame || [0, 0, img.naturalWidth, img.naturalHeight];
        const k = Math.min(w / fw, hi / fh, 1.6);
        const px = Math.min(2, globalThis.devicePixelRatio || 1);
        c.width = Math.max(1, Math.round(fw * k * px));
        c.height = Math.max(1, Math.round(fh * k * px));
        c.style.width = `${Math.round(fw * k)}px`;
        c.style.height = `${Math.round(fh * k)}px`;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, x, y, fw, fh, 0, 0, c.width, c.height);
      };
      near.observe(c);
      return c;
    },
  };
}

/** The page's parts into `el`. */
export function drawInside(el, m, bundle) {
  const P = pictures(bundle.art);
  const item = (id, size = 44) => { const pic = m.pics.get(id)?.pic; return h('span', { class: 'in-ic', style: `width:${size}px;height:${size}px` }, pic ? P.cut(pic.sprite, pic.frame, size, size) : m.pics.has(id) ? h('span', { class: 'in-pic-none' }) : h('img', { src: `/assets/sprites/icons/${encodeURIComponent(id)}.webp`, alt: '', loading: 'lazy', style: `max-width:${size}px;max-height:${size}px` })); };
  const row = (x, size) => h('li', {}, item(x.id, size), h('b', {}, many(m, x)));
  const arrow = () => h('i', { class: 'in-to', 'aria-hidden': 'true' });
  const section = (cls, title, lead, ...kids) => h('section', { class: `in-part ${cls}` }, h('div', { class: 'wrap' }, h('h2', {}, title), lead ? h('p', { class: 'in-lead' }, lead) : null, ...kids));
  const out = [];
  const c = m.chain;
  if (c) {
    const tile = (x) => h('li', {}, item(x.id), h('span', {}, h('b', {}, many(m, x)), x.note ? h('small', {}, x.note) : null));
    const ends = [c.shop && c.sells ? h('li', {}, h('span', {}, h('b', {}, `Sell it for ${c.sells} currants`), h('small', {}, `at ${c.shop.name}`))) : null, c.shrine && c.favor ? h('li', {}, h('span', {}, h('b', {}, `Donate it for ${c.favor} favor`), h('small', {}, `and ${c.img} iMG, at the shrine to ${c.shrine.giant}`))) : null].filter(Boolean);
    out.push(section('in-chain', `How ${/^[aeiou]/i.test(c.end.name) ? 'an' : 'a'} ${c.end.name} gets made`, c.cost && c.worth > c.cost ? `${c.cost} currants of ingredients become something worth ${c.worth}.` : '', h('div', { class: 'in-flow' }, h('ul', {}, c.raw.map(tile)), arrow(), ...(c.mid.length ? [h('ul', {}, c.mid.map(tile)), arrow()] : []), h('div', { class: 'in-end' }, item(c.end.id, 96), h('b', {}, c.end.name), h('small', {}, [c.end.at && `made at ${c.end.at}`, c.worth && `worth ${c.worth}`].filter(Boolean).join(', '))), ...(ends.length ? [arrow(), h('ul', {}, ends)] : []))));
  }
  if (m.region) {
    const bg = m.region.bg ? P.url(m.region.bg) : '';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${HUB.w} ${HUB.h}`);
    svg.setAttribute('aria-hidden', 'true');
    for (const [w, col] of [[9, 'rgba(20,16,14,.55)'], [4, '#fff']]) for (const l of m.region.lines) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'line'); for (const [k, v] of Object.entries({ x1: l.x1 * HUB.w, y1: l.y1 * HUB.h, x2: l.x2 * HUB.w, y2: l.y2 * HUB.h, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' })) s.setAttribute(k, v); svg.append(s); }
    const rides = ridesElement(m.region.rides, { secs: Date.now() / 1000 });
    if (rides) svg.append(rides);
    const map = h('div', { class: 'in-region' }, bg ? h('img', { src: bg, alt: '', loading: 'lazy' }) : null, svg, m.region.lines.map((l) => h('span', { style: `left:${((l.x1 + l.x2) / 2 * 100).toFixed(1)}%;top:${((l.y1 + l.y2) / 2 * 100).toFixed(1)}%` }, l.name)));
    if (!bg && m.region.color) map.style.background = m.region.color.startsWith('#') ? m.region.color : `#${m.region.color}`;
    out.push(section('in-where', `${m.streets.length} streets to walk`, m.region.rides.length ? `${list(m.region.rides.map((r) => r.name))} ${m.region.rides.length === 1 ? 'goes' : 'go'} round by the clock: ${m.region.rides.map((r) => list(r.stops.map((s) => s.name))).join('; ')}.` : '', map));
  }
  if (m.changes?.length) out.push(section('in-changes', m.changes.length === 1 ? 'A real street, changed' : `${m.changes.length} real streets, with this map's changes`, 'These are copies. The streets in Ur stay as they are.', h('ul', { class: 'in-row in-row-wide' }, m.changes.map((c) => h('li', {}, h('span', {}, h('b', {}, c.name), h('small', {}, c.same ? 'As it is in Ur' : [c.fresh.length ? `New here: ${list(c.fresh)}` : '', c.moved.length ? `Moved: ${list(c.moved)}` : '', c.removed.length ? `Taken away: ${list(c.removed)}` : '', c.set.length ? `Changed: ${list(c.set)}` : ''].filter(Boolean).join('. '))))))));
  if (m.people.length) {
    const daily = m.people.some((p) => p.hearts);
    out.push(section('in-people', m.people.length === 1 ? 'Who lives here' : `${m.people.length} characters live here`, daily ? 'Look after one once a game day and it earns you a heart. More hearts open more.' : '', h('ul', { class: 'in-who' }, m.people.map((p) => {
      const s = p.pic?.sheet;
      const at = p.pic?.clips?.hello?.from ?? p.pic?.clips?.idle?.from ?? 0;
      const f = s?.rects?.[at] || s?.rects?.[0];
      return h('li', {}, P.cut(p.pic?.sprite, f ? f.slice(0, 4) : null, 150, 96, p.name), h('h3', {}, p.name), h('p', {}, [p.about, p.place].filter(Boolean).join('. ')),
        p.gives.length ? h('ul', { class: 'in-gives' }, p.gives.map((g) => h('li', {}, item(g.id, 36), h('span', {}, h('b', {}, many(m, { ...g, n: g.n || g.later })), h('small', {}, [g.day ? 'a day' : '', g.n && g.later ? `${g.n + g.later} at ${g.at} hearts` : g.later ? `at ${g.at} hearts` : '', g.wants.length ? `for ${list(g.wants.map((w) => many(m, w)))}` : ''].filter(Boolean).join(', ')))))) : p.does.length ? h('p', { class: 'in-does' }, p.does.join(' · ')) : null);
    }))));
  }
  if (m.lying.length) out.push(section('in-lying', 'Lying about', m.lying.every((l) => l.day) ? 'These come back every game day.' : m.lying.some((l) => l.day) ? 'Most of these come back every game day.' : '', h('ul', { class: 'in-row' }, m.lying.map((l) => h('li', {}, item(l.id), h('span', {}, h('b', {}, many(m, l)), h('small', {}, l.places.length > 3 ? `on ${l.places.length} streets` : list(l.places))))))));
  if (m.stations.length) out.push(section('in-make', m.stations.length > 1 ? `${m.stations.length} places to make things` : 'A place to make things', '', m.stations.map((s) => h('div', { class: 'in-station' }, h('div', {}, s.pic ? P.cut(s.pic.sprite, s.pic.frame, 190, 120) : null, h('h3', {}, s.name), s.place ? h('p', {}, `On ${s.place}`) : null, s.needs.length ? h('div', {}, h('p', {}, 'To set it up:'), h('ul', { class: 'in-needs' }, s.needs.map((n) => row(n, 36)))) : null), h('ul', { class: 'in-recipes' }, s.recipes.map((r) => h('li', {}, h('ul', {}, r.takes.map((t) => row(t, 40))), arrow(), h('div', { class: 'in-out' }, item(r.gives.id, 56), h('span', {}, h('b', {}, many(m, r.gives)), r.taught ? h('small', {}, `taught by ${r.taught}`) : null, r.out ? h('small', {}, r.worth ? `worth ${r.out}, from ${r.worth}` : `worth ${r.out}`) : null)))))))));
  if (m.shops.length || m.shrines.length) out.push(section('in-shops', 'Where it all goes', '', h('ul', { class: 'in-row in-row-wide' }, m.shops.map((s) => h('li', {}, h('span', {}, h('b', {}, s.name), h('small', {}, [s.place && `On ${s.place}`, s.buys && 'buys anything you can sell, at the usual vendor price'].filter(Boolean).join('. '))), s.sells.length ? h('ul', { class: 'in-needs' }, s.sells.map((g) => h('li', {}, item(g.id, 36), h('b', {}, `${g.name}, ${g.price} currant${g.price === 1 ? '' : 's'}`)))) : null)), m.shrines.map((s) => h('li', {}, h('span', {}, h('b', {}, `Shrine to ${s.giant}`), h('small', {}, `On ${s.place}. Takes donations for favor, iMG and mood`)))))));
  const goods = m.items.filter((i) => i.worth && !i.keep);
  if (goods.length) {
    const table = (title, l) => (l.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, title), h('th', { scope: 'col' }, 'Worth'), m.shops.some((s) => s.buys) ? h('th', { scope: 'col' }, 'Sells') : null, m.shrines.length ? h('th', { scope: 'col' }, 'Favor') : null)), h('tbody', {}, l.map((i) => h('tr', {}, h('th', { scope: 'row' }, item(i.id, 32), h('span', {}, i.name, i.own ? null : h('small', {}, 'from the wider world'))), h('td', {}, String(i.worth)), m.shops.some((s) => s.buys) ? h('td', {}, String(i.sells)) : null, m.shrines.length ? h('td', {}, String(i.favor)) : null)))) : null);
    out.push(section('in-items', `Every item, and what it is worth`, '', h('div', { class: 'in-two' }, table('Made', goods.filter((i) => i.made)), table('Gathered', goods.filter((i) => !i.made)))));
  }
  if (m.quests.length) {
    const chip = (...k) => h('span', {}, ...k);
    out.push(section('in-quests', m.quests.length === 1 ? 'One quest' : `${m.quests.length} quests`, 'What starts each one, and what it pays.', h('ul', { class: 'in-qs' }, m.quests.map((q) => h('li', {}, q.badge ? P.cut(q.badge.pic?.sprite, q.badge.pic?.frame, 72, 72) : h('span', { class: 'in-nobadge' }), h('div', {}, h('h3', {}, q.title), h('p', {}, q.verb ? [[q.who, q.where].filter(Boolean).join(', '), ': ', h('b', {}, q.verb)] : 'Starts by itself'), q.start.length ? h('p', {}, `Once ${list(q.start)}`) : null, q.daily ? h('p', {}, 'Can be done again every game day') : null), h('details', { open: '' }, h('summary', {}, q.steps.length === 1 ? 'One step' : `${q.steps.length} steps`), h('ol', {}, q.steps.map((s) => h('li', {}, s)))), h('div', { class: 'in-pay' }, h('div', {}, q.rewards.img ? chip(`${q.rewards.img} iMG`) : null, q.rewards.currants ? chip(`${q.rewards.currants} currants`) : null, q.rewards.mood ? chip(`${q.rewards.mood} mood`) : null, q.rewards.energy ? chip(`${q.rewards.energy} energy`) : null, q.rewards.favor ? chip(`${q.rewards.favor.points} favor with ${q.rewards.favor.giant}`) : null, q.rewards.items.map((i) => chip(item(i.id, 22), many(m, i))), q.rewards.wear ? chip(`${q.rewards.wear}, to wear`) : null), q.badge ? h('small', {}, `Badge: ${q.badge.name}`) : null))))));
  }
  if (m.buffs.length) out.push(section('in-buffs', 'What can come over you', 'For a while, and only on the map.', h('ul', { class: 'in-row' }, m.buffs.map((b) => h('li', {}, b.pic ? P.cut(b.pic.sprite, b.pic.frame, 48, 48, '') : null, h('span', {}, h('b', {}, b.name), h('small', {}, `${b.about ? `${b.about.replace(/[.]$/, '')}. ` : ''}From: ${list(b.from)}.`)))))));
  if (m.outfits.length) out.push(section('in-wear', m.outfits.length === 1 ? 'One thing to wear' : `${m.outfits.length} things to wear`, 'Only while you are on the map.', h('ul', { class: 'in-row' }, m.outfits.map((o) => h('li', {}, h('img', { class: 'in-outfit', alt: '', loading: 'lazy', src: `data:image/svg+xml,${encodeURIComponent(o.svg)}` }), h('b', {}, o.name))))));
  if (m.proposal.length) out.push(section('in-proposal', 'If it came to Ur', 'What it would take, in its maker\'s words.', h('details', {}, h('summary', {}, 'Read it'), m.proposal.map((p) => (p.head ? h('h3', {}, p.head.charAt(0) + p.head.slice(1).toLowerCase()) : h('p', {}, p.text))))));
  el.replaceChildren(...out);
  return out.length;
}

/** What the map changes about the game's own streets it holds copies of (js/street-changes.js); one whose original does not come is left out. */
export async function changesOf(copies, fetchImpl = globalThis.fetch) {
  const get = (path) => fetchImpl(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!copies.length) return [];
  const [missing, ...real] = await Promise.all([get('/assets/streets/missing-decos.json'), ...copies.map((c) => get(`/assets/streets/${encodeURIComponent(c.of)}.json`))]);
  return copies.flatMap(({ street }, i) => {
    if (!real[i]) return [];
    const w = changesWords(streetChanges(real[i], street, { gaps: missing?.missing || [] }));
    return [{ name: String(street.label || ''), same: w.same, fresh: [...w.names, ...w.added], moved: w.moved, removed: w.removed, set: w.set }];
  });
}

/** The page itself: <div id="map-inside" data-map="m1-..." data-v="">. */
export async function openInside(el, fetchImpl = globalThis.fetch) {
  const v = el.dataset.v ? `?v=${encodeURIComponent(el.dataset.v)}` : '';
  try {
    const res = await fetchImpl(`/wp-json/groddle/v1/maps/drafts/${encodeURIComponent(el.dataset.map)}/play${v}`, { credentials: 'omit' });
    if (!res.ok) throw new Error(String(res.status));
    const bundle = await res.json();
    const m = insideOf(bundle);
    m.changes = await changesOf(m.copies, fetchImpl);
    const page = document.documentElement.style;
    const hex = (x) => HEX.exec(String(x || ''))?.[1];
    if (hex(bundle.hub?.map?.color)) page.setProperty('--in-map', `#${hex(bundle.hub.map.color)}`);
    if (hex(m.sky?.top)) page.setProperty('--in-sky', `#${hex(m.sky.top)}`);
    drawInside(el, m, bundle);
    el.dataset.state = 'ready';
  } catch (err) {
    console.warn('[maps] what is inside could not be drawn', err);
    el.dataset.state = 'failed';
    el.replaceChildren(h('div', { class: 'wrap' }, h('p', { class: 'maps-note' }, 'What is inside could not be fetched just now. The map can still be played.')));
  }
}

if (typeof document !== 'undefined') { const el = document.getElementById('map-inside'); if (el) openInside(el); }
