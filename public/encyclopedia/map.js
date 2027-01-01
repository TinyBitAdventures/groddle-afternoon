/**
 * I400: the Encyclopedia's World map and region maps (tools/encyclopedia/map.mjs draws them; this
 * adds what needs a browser). Without it the pages read as drawn: every region and street a link.
 *
 *  - Pan and zoom: the game's own js/map-zoom.js (drag, wheel, pinch on touch, +/-/Fit buttons),
 *    filling a phone's taller frame as the game's Map does (fillTall).
 *  - World view: a region's hover card, the one the game's World view shows (Tiny Speck's thumbnail
 *    and lettered name, placed as the game places it), and its name and street count under the map.
 *  - Region view: a street's card (its region and the facts its row in the list says) on hover, on
 *    keyboard focus, or on a first tap on a touch screen (a second tap, or the card's link, opens it).
 *  - Deep links: /encyclopedia/map/#<region>/<street> (and #<region>) open that region's map;
 *    /encyclopedia/map/<region>/#<street> picks the street: lit, flashing, zoomed to, its card shown.
 *  - Streets you have walked (I1221), for a player signed in with a multiplayer character: a green tick on
 *    each one's row, the ones not seen yet dotted on the map as the game's own Map dots them, and a count.
 *    The pages are one file for everybody, so the list comes on its own from groddle/v1/streets/mine.
 *  - Find a street: a search over every street and region (map/streets.json); picking one goes there.
 */
import { createMapZoom } from '../js/map-zoom.js?v=6c8f6b2f';

const main = globalThis.document?.querySelector('main[data-map]') || null;
const kind = main?.dataset.map || '';
const root = main?.dataset.mapRoot ?? '';
const canvas = main ? document.querySelector('.wm-canvas') : null;
const svg = canvas?.querySelector('svg');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Lower case, accents and punctuation folded, for search. */
export const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * PURE: the World view's hash as { region, street } ("#groddle-forest/hechey-track"), or null.
 * A region the page does not know is null (the hash is some other anchor).
 */
export function parseMapHash(hash, regions) {
  const raw = decodeURIComponent(String(hash || '').replace(/^#/, ''));
  const [region, street = ''] = raw.split('/');
  return region && regions.has(region) ? { region, street } : null;
}

/** PURE: the address of a region's view from the World view's folder (`root`), at a street when given. */
export const regionAddress = (root, region, street = '') => `${root}${region}/${street ? `#${encodeURIComponent(street)}` : ''}`;

/**
 * PURE: the search's rows for a query: streets and regions whose names hold every word, names that
 * start with the query first, then shorter names; at most `limit`.
 * data: { regions: { slug: name }, streets: [[slug, name, region]] }.
 */
export function findStreets(data, query, limit = 8) {
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const q = words.join(' ');
  const rows = [
    ...Object.entries(data.regions || {}).map(([slug, name]) => ({ kind: 'region', region: slug, street: '', name, in: 'Region' })),
    ...(data.streets || []).map(([slug, name, region]) => ({ kind: 'street', region, street: slug, name, in: data.regions?.[region] || '' })),
  ];
  return rows
    .map((r) => ({ r, f: fold(r.name) }))
    .filter(({ f }) => words.every((w) => f.includes(w)))
    .map(({ r, f }) => ({ r, rank: (f === q ? 0 : f.startsWith(q) ? 1 : f.split(' ').some((x) => x.startsWith(words[0])) ? 2 : 3) * 1000 + f.length }))
    .sort((a, b) => a.rank - b.rank || a.r.name.localeCompare(b.r.name))
    .slice(0, limit)
    .map(({ r }) => r);
}

// ------------------------------------------------------------------ the map

let zoom = null;
function mountZoom() {
  if (!canvas || !svg) return;
  document.documentElement.classList.add('wm-js');
  zoom = createMapZoom(canvas, { fillTall: true });
  zoom.attach(svg, kind);
  const place = () => zoom.placeControls();
  requestAnimationFrame(place);
  addEventListener('resize', place);
  document.querySelector('.wm-hint')?.removeAttribute('hidden');
}

/** Where the pointer last came from: a touch screen has no hover, so its first tap shows the card. */
let lastPointer = 'mouse';

// ------------------------------------------------------------------ the World view

function worldView() {
  const regions = new Set([...document.querySelectorAll('[data-region]')].map((a) => a.dataset.region));
  // A deep link on the World view's address opens its region's view.
  const go = () => {
    const at = parseMapHash(location.hash, regions);
    if (at) location.replace(regionAddress(root, at.region, at.street));
  };
  go();
  addEventListener('hashchange', go);
  const layer = svg?.querySelector('.world-card-layer');
  const status = document.querySelector('.wm-status');
  let shown = null;
  const show = (a) => {
    if (shown === a) return;
    shown = a;
    const [x, y, w, h] = (a.dataset.box || '').split(' ').map(Number);
    layer.innerHTML = a.dataset.card ? `<image class="world-card" href="${esc(a.dataset.card)}" x="${x}" y="${y}" width="${w}" height="${h}" transform="matrix(${a.dataset.m.split(' ').join(' ')})"/>` : '';
    status.textContent = a.getAttribute('aria-label') || '';
  };
  const hide = (a) => {
    if (a && shown !== a) return;
    shown = null;
    layer.innerHTML = '';
    status.textContent = '';
  };
  for (const a of svg?.querySelectorAll('a.world-region') || []) {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') show(a); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(a); });
    a.addEventListener('focus', () => show(a));
    a.addEventListener('blur', () => hide(a));
    // A first tap on a phone shows the region's card and name; a second opens it.
    a.addEventListener('click', (e) => {
      if (lastPointer === 'touch' && shown !== a) {
        e.preventDefault();
        show(a);
      }
    });
  }
}

// ------------------------------------------------------------------ a region's view

function regionView() {
  const frame = document.querySelector('.wm-frame');
  const card = document.querySelector('.wm-card');
  const regionName = document.querySelector('h1')?.textContent || '';
  let shown = '';
  const linkOf = (slug) => svg?.querySelector(`a.map-street-link[data-street="${CSS.escape(slug)}"]`);
  const midOf = (a) => {
    const l = a?.querySelector('line.map-seg');
    if (!l) return null;
    const n = (k) => Number(l.getAttribute(k));
    return { x: (n('x1') + n('x2')) / 2, y: (n('y1') + n('y2')) / 2 };
  };
  const place = (a) => {
    const fr = frame.getBoundingClientRect();
    const r = a.querySelector('line.map-seg')?.getBoundingClientRect() || a.getBoundingClientRect();
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let left = r.left + r.width / 2 - fr.left - cw / 2;
    let top = r.top - fr.top - ch - 10;
    if (top < 6) top = r.bottom - fr.top + 10;
    left = Math.max(6, Math.min(left, fr.width - cw - 6));
    top = Math.max(6, Math.min(top, fr.height - ch - 6));
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };
  const show = (slug, { tapped = false } = {}) => {
    const a = linkOf(slug);
    const row = document.getElementById(slug);
    if (!a || !row) return;
    shown = slug;
    const name = row.querySelector('a')?.textContent || '';
    const facts = [...row.querySelectorAll('.wm-facts, .wm-closed')].map((p) => p.outerHTML).join('');
    card.innerHTML = `<p class="wm-card-name">${esc(name)}</p><p class="wm-card-region">${esc(regionName)}</p>${facts}${tapped ? `<a class="wm-card-open" href="${esc(a.getAttribute('href'))}">Open its page</a>` : ''}`;
    card.classList.toggle('is-tapped', tapped);
    card.hidden = false;
    for (const x of svg.querySelectorAll('.is-hot')) x.classList.remove('is-hot');
    a.classList.add('is-hot');
    place(a);
  };
  const hide = (slug = shown) => {
    if (!slug || slug !== shown) return;
    shown = '';
    card.hidden = true;
    for (const x of svg.querySelectorAll('.is-hot')) x.classList.remove('is-hot');
  };
  for (const a of svg?.querySelectorAll('a.map-street-link, a.map-label-link') || []) {
    const slug = a.dataset.street;
    a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') show(slug); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && !card.classList.contains('is-tapped')) hide(slug); });
    a.addEventListener('focus', () => show(slug));
    a.addEventListener('blur', () => { if (!card.classList.contains('is-tapped')) hide(slug); });
    a.addEventListener('click', (e) => {
      if (lastPointer === 'touch' && !(shown === slug && card.classList.contains('is-tapped'))) {
        e.preventDefault();
        show(slug, { tapped: true });
      }
    });
  }
  // A tap on the map away from a street puts the card away.
  svg?.addEventListener('click', (e) => { if (!e.target.closest('a')) { card.classList.remove('is-tapped'); hide(); } });
  addEventListener('resize', () => hide());

  // The street a deep link or the search picks.
  const pick = () => {
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    for (const x of document.querySelectorAll('.is-picked, .is-found')) x.classList.remove('is-picked', 'is-found');
    const row = slug ? document.getElementById(slug) : null;
    if (!row?.classList.contains('wm-street')) return;
    row.classList.add('is-picked');
    const a = linkOf(slug);
    if (!a) {
      row.scrollIntoView({ block: 'center' });
      return;
    }
    const g = a.querySelector('.map-street');
    g.classList.add('is-picked');
    // Restart the flash.
    void g.getBoundingClientRect();
    g.classList.add('is-found');
    svg.querySelector(`.map-label-link[data-street="${CSS.escape(slug)}"] .map-label`)?.classList.add('is-picked');
    // The browser jumps to the street's row in the list on load (the anchor): bring the map back after it.
    const toMap = () => frame.scrollIntoView({ block: 'center' });
    if (document.readyState === 'complete') toMap();
    else addEventListener('load', () => setTimeout(toMap, 0), { once: true });
    const m = midOf(a);
    if (m && zoom) zoom.focus(m.x, m.y, 2, { animate: false });
    requestAnimationFrame(() => show(slug));
  };
  pick();
  addEventListener('hashchange', pick);
  return { pick };
}

// ------------------------------------------------------------------ the streets you have walked (I1221)

/** The words a player reads, and what a screen reader hears after a street's name. */
export const WALKED_TEXT = Object.freeze({
  count: (n, total) => `You have been to ${n} of ${total}`,
  legend: 'Dotted streets are ones you have not been to yet.',
  seen: 'You have been here',
  unseen: 'Not been here yet',
});

/**
 * The signed-in player's own streets ([tsid]), or null signed out, without a multiplayer character or without the
 * site. `home` is the site's root. admin-ajax's heartbeat answers 200 to anyone and {"success":false} only to a
 * sign-in cookie with no nonce (js/minn-account-core.js session(), G322), so a signed-out reader's page asks this one
 * thing and no request of it fails.
 */
export async function myStreets(home, fetchFn = fetch) {
  const ask = (path, init = {}) => fetchFn(new URL(path, home), { credentials: 'same-origin', cache: 'no-store', ...init });
  try {
    const beat = await ask('wp-admin/admin-ajax.php?action=heartbeat', { method: 'POST' });
    if (!beat.ok || (await beat.json())?.success !== false) return null;
    const key = await ask('wp-admin/admin-ajax.php?action=rest-nonce');
    const nonce = key.ok ? (await key.text()).trim() : '';
    if (!/^[0-9a-f]{10}$/.test(nonce)) return null;
    const mine = await ask('wp-json/groddle/v1/streets/mine', { headers: { Accept: 'application/json', 'X-WP-Nonce': nonce } });
    const list = mine.ok ? (await mine.json())?.streets : null;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/**
 * Marks a region's page with the streets walked. The count and the dots are for the streets its map draws, which
 * everybody can see. In the list of places the map does not draw (rooms behind doors, hidden floors) only the ones
 * walked get a tick and nothing is counted, so it never says what there is still to find.
 */
export function markWalked(doc, walked) {
  const been = new Set(walked);
  const note = (row, words) => {
    const span = doc.createElement('span');
    span.className = 'visually-hidden';
    span.textContent = ` (${words})`;
    row.querySelector('a').after(span);
  };
  const list = doc.querySelector('[aria-labelledby="wm-streets-h"] .wm-streets');
  const rows = [...(list?.querySelectorAll('.wm-street[data-tsid]') || [])];
  if (!rows.length) return false;
  let n = 0;
  for (const row of rows) {
    const seen = been.has(row.dataset.tsid);
    if (seen) n += 1;
    const cls = seen ? 'is-walked' : 'is-unseen';
    row.classList.add(cls);
    note(row, seen ? WALKED_TEXT.seen : WALKED_TEXT.unseen);
    // You have walked it, so it is open: no "Closed on a new world ..." for it here, in its card, label or tooltip.
    if (seen) row.querySelector('.wm-closed')?.remove();
    const a = doc.querySelector(`a.map-street-link[data-street="${row.id}"]`);
    const g = a?.querySelector('.map-street');
    if (!g) continue;
    const name = seen ? row.querySelector('a').textContent : (a.getAttribute('aria-label') || '').replace(/\.$/, '');
    a.setAttribute('aria-label', `${name}. ${seen ? WALKED_TEXT.seen : WALKED_TEXT.unseen}`);
    g.classList.add(cls);
    if (seen) g.querySelector('title')?.remove();
    // The dots' pale ring, under them (js/map-graph.js renderHubMapSvg draws the game's so); a closed street has its edge.
    const road = g.querySelector('.map-seg');
    if (!seen && road && !g.querySelector('.map-seg-edge')) {
      const ring = road.cloneNode(false);
      ring.setAttribute('class', 'map-seg-ring');
      road.before(ring);
    }
    for (const x of doc.querySelectorAll(`.map-label-link[data-street="${row.id}"] .map-label, .map-project-mark[data-segment="${g.dataset.segment}"]`)) x.classList.add(cls);
  }
  list.classList.add('has-ticks');
  const count = doc.createElement('p');
  count.className = 'wm-walked';
  count.textContent = WALKED_TEXT.count(n, rows.length);
  list.before(count);
  if (n < rows.length) doc.querySelector('.wm-map figcaption')?.append(` ${WALKED_TEXT.legend}`);
  const off = doc.querySelector('[aria-labelledby="wm-more-h"] .wm-streets');
  for (const row of off?.querySelectorAll('.wm-street[data-tsid]') || []) {
    if (!been.has(row.dataset.tsid)) continue;
    row.classList.add('is-walked');
    note(row, WALKED_TEXT.seen);
    off.classList.add('has-ticks');
  }
  return true;
}

// ------------------------------------------------------------------ find a street

function findBox() {
  const box = document.querySelector('.wm-find');
  const input = document.getElementById('wm-q');
  const list = document.getElementById('wm-results');
  if (!box || !input || !list) return;
  box.hidden = false;
  let data = null;
  let rows = [];
  let active = -1;
  const load = () => (data ||= fetch(`${root}streets.json`).then((r) => r.json()).catch(() => ({ regions: {}, streets: [] })));
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const draw = () => {
    list.innerHTML = rows.length
      ? rows.map((r, i) => `<li id="wm-r${i}" role="option" aria-selected="${i === active}" data-i="${i}"><span>${esc(r.name)}</span><span class="wm-in">${esc(r.in)}</span></li>`).join('')
      : '<li class="wm-none" role="option" aria-disabled="true">No street or region by that name</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (active >= 0) input.setAttribute('aria-activedescendant', `wm-r${active}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const go = (r) => {
    if (!r) return;
    close();
    input.value = r.name;
    if (kind === 'region' && main.dataset.region === r.region) {
      if (r.street) {
        if (location.hash === `#${r.street}`) dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = r.street;
      }
      return;
    }
    location.href = regionAddress(root, r.region, r.street);
  };
  input.addEventListener('focus', load, { once: true });
  input.addEventListener('input', async () => {
    const d = await load();
    rows = input.value.trim() ? findStreets(d, input.value) : [];
    active = rows.length ? 0 : -1;
    if (input.value.trim()) draw();
    else close();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!rows.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      draw();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(rows[Math.max(0, active)]);
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); close(); }
    }
  });
  list.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    e.preventDefault();
    go(rows[Number(li.dataset.i)]);
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
}

if (main) {
  addEventListener('pointerdown', (e) => { lastPointer = e.pointerType || 'mouse'; }, true);
  mountZoom();
  if (kind === 'world') worldView();
  else if (kind === 'region') {
    regionView();
    myStreets(new URL(`${root}../../`, document.baseURI)).then((walked) => walked && markWalked(document, walked));
  }
  findBox();
}
