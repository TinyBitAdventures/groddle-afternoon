/**
 * The item catalog grid: draws every item in ./data.json (written by
 * tools/catalog/build.mjs) once, then filters by toggling `hidden`, so typing
 * and clicking never rebuild the list. Icons load lazily with fixed sizes, and
 * the filters live in the address (?q=&here=&status=&cat=&get=&sold=&anim=) so a link can
 * open the catalog already filtered (?sold=<key> opens one vendor's stock). The
 * Category and Sold by selects are drawn as themed comboboxes (./combobox.js).
 * In Groddle (?here=yes|no) splits what the remake has from what it doesn't, and a card
 * of an item not in Groddle says so beside its status. Animated (?anim=1, #1060) keeps the items
 * whose page plays how they move (data.json anim), each card with a Moves tag.
 * I1638: the bare page opens on what is in Groddle, most used first (data.json u), and its picture buttons set the
 * Category. ?here=all is everything; a link that filters by something else and names no here= still means everything,
 * as it did before. More filters holds the rest, and opens by itself when one of them is on.
 * #1841: words no item holds show the other sections' pages (../elsewhere.js, loaded only then).
 */
import { combobox } from './combobox.js?v=5ca0df5b';

const ICONS = '../../assets/sprites/icons/';
const PAGE_ART = '../../assets/page-art/sprites/icons/';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => n.toLocaleString('en-US');
/** Statuses the encyclopedia counts as in the remake (tools/encyclopedia/parts.mjs STATUS): the page's headline and this count agree. */
const IN_REMAKE = new Set(['source', 'rebuilt', 'reimagined', 'solo', 'partial', 'multiplayer']);
/** Lower case, accents and punctuation folded, for search. */
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ');

const state = { q: '', here: 'yes', status: '', cat: '', get: new Set(), sold: '', anim: false, order: '' };

function readUrl() {
  const p = new URLSearchParams(location.search);
  state.q = p.get('q') || '';
  const named = ['q', 'status', 'cat', 'sold', 'get', 'anim'].some((k) => p.get(k));
  state.here = ['yes', 'no'].includes(p.get('here')) ? p.get('here') : p.get('here') || named ? '' : 'yes';
  state.order = p.get('order') === 'az' ? 'az' : '';
  state.status = p.get('status') || '';
  state.cat = p.get('cat') || '';
  state.sold = p.get('sold') || '';
  state.get = new Set((p.get('get') || '').split(',').filter(Boolean));
  state.anim = p.get('anim') === '1';
}

function writeUrl() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.status) p.set('status', state.status);
  if (state.cat) p.set('cat', state.cat);
  if (state.get.size) p.set('get', [...state.get].join(','));
  if (state.sold) p.set('sold', state.sold);
  if (state.anim) p.set('anim', '1');
  // In Groddle is what the bare page shows, so it is named only beside another filter, and everything only alone.
  const others = [...p.keys()].length > 0;
  if (state.here === 'no' || (state.here === 'yes' && others)) p.set('here', state.here);
  if (!state.here && !others) p.set('here', 'all');
  if (state.order) p.set('order', state.order);
  const qs = p.toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
}

/**
 * Every file of an item's icon in a width-described srcset: its 1x, its @3x and its page art
 * (tools/page-art, k times the 1x), so the 76 px box takes the smallest file that covers it at
 * the screen's density (data.json: icon 3 when it has an @3x, iw its 1x width, pk its page art's k).
 */
function iconSrcset(item) {
  if (!item.iw) return item.icon === 3 ? ` srcset="${ICONS}${item.id}.webp 1x, ${ICONS}${item.id}@3x.webp 3x"` : '';
  const list = [`${ICONS}${item.id}.webp ${item.iw}w`];
  if (item.icon === 3) list.push(`${ICONS}${item.id}@3x.webp ${item.iw * 3}w`);
  if (item.pk) list.push(`${PAGE_ART}${item.id}@${item.pk}x.webp ${item.iw * item.pk}w`);
  return list.length > 1 ? ` srcset="${list.join(', ')}" sizes="76px"` : '';
}

function card(item, statusLabel) {
  const icon = item.icon
    ? `<img class="cat-ic" src="${ICONS}${item.id}.webp"${iconSrcset(item)} alt="" width="76" height="76" loading="lazy" decoding="async" />`
    : '<span class="cat-ic cat-ph" aria-hidden="true"></span>';
  // Never released in Glitch (tools/encyclopedia/never-released.mjs): a small tag over the picture.
  const tag = item.nr ? '<span class="ency-unreleased cat-card-tag">Never released<span class="ency-sep">,</span></span> ' : '';
  // Not in Groddle (tools/catalog/why-not.mjs): the same kind of tag, unless Never released already says it.
  const out = !item.nr && !IN_REMAKE.has(item.status) ? '<span class="cat-out cat-card-tag">Not in Groddle<span class="ency-sep">,</span></span> ' : '';
  // #1060: it moves; its page plays it. Alone it is the card's tag; beside another tag it is a ▶ in the
  // picture's row, left of the picture (anim.css), the word kept for screen readers.
  const dot = item.anim && (tag || out);
  const moves = !item.anim ? '' : dot
    ? '<span class="cat-play-badge cat-card-moves cat-card-moves-dot" title="Moves"><span class="ency-sep">Moves,</span></span> '
    : '<span class="cat-play-badge cat-card-moves cat-card-tag">Moves<span class="ency-sep">,</span></span> ';
  return `<li><a class="cat-card${item.nr || out || item.anim ? ' cat-card-nr' : ''}${out ? ' cat-card-out' : ''}${dot ? ' cat-card-dot' : ''}" href="${item.id}/" title="${esc(item.name)}">${tag}${out}${moves}${icon}<span class="cat-name">${esc(item.name)}<span class="ency-sep">,</span></span>${item.status === 'source' ? '' : ` <span class="cat-st st-${item.status}">${statusLabel[item.status]}</span>`}</a></li>`;
}

async function main() {
  const res = await fetch('data.json');
  const data = await res.json();
  const statusLabel = Object.fromEntries(data.statuses.map((s) => [s.key, s.label]));
  const grid = $('grid');
  grid.innerHTML = data.items.map((item) => card(item, statusLabel)).join('');
  const rows = [...grid.children];
  // The two orders, as row numbers: most used first, and the list's own A to Z.
  const byUse = data.items.map((_, i) => i).sort((a, b) => (data.items[b].u || 0) - (data.items[a].u || 0) || a - b);
  let drawn = 'az';
  const arrange = () => {
    if (drawn === (state.order || 'use')) return;
    drawn = state.order || 'use';
    grid.append(...(state.order ? rows : byUse.map((i) => rows[i])));
  };
  const hay = data.items.map((i) => fold(`${i.name} ${i.id} ${i.id.replace(/_/g, ' ')} ${i.desc}`));

  const search = $('q');
  const cat = $('cat');
  const sold = $('sold');
  const statusChips = [...document.querySelectorAll('[data-status]')];
  const hereChips = [...document.querySelectorAll('[data-here]')];
  const getChips = [...document.querySelectorAll('[data-get]')];
  const animChips = [...document.querySelectorAll('[data-anim]')];
  const kinds = [...document.querySelectorAll('[data-kind]')];
  const order = $('order');
  const everything = $('show-all');

  readUrl();
  if (state.cat && ![...cat.options].some((o) => o.value === state.cat)) state.cat = '';
  if (state.sold && ![...sold.options].some((o) => o.value === state.sold)) state.sold = '';
  search.value = state.q;
  cat.value = state.cat;
  sold.value = state.sold;
  order.value = state.order;
  const moreOn = () => [state.status, state.sold, state.get.size, state.anim, state.order, state.cat && !kinds.some((k) => k.dataset.kind === state.cat)].filter(Boolean).length;
  if (moreOn()) $('more').open = true;
  // Themed comboboxes over the two selects (./combobox.js): the selects stay the state and fire change.
  combobox(cat);
  combobox(sold);
  combobox(order);

  // #1841: what the other sections have, when no item holds the words (whatever the filters say).
  let away = null;
  const elsewhere = (q) => {
    if (!q && !away) return;
    away ||= import('../elsewhere.js?v=f82b8126').then((m) => m.createElsewhere($('empty'), { instead: $('empty') }));
    away.then((a) => a.show(q)).catch(() => { away = null; });
  };

  let frame = 0;
  const apply = () => {
    frame = 0;
    const words = fold(state.q).split(' ').filter(Boolean);
    let shown = 0;
    let inRemake = 0;
    let named = false;
    let away = 0;
    arrange();
    data.items.forEach((item, i) => {
      const match = words.every((w) => hay[i].includes(w));
      named ||= match;
      const fits = match && (!state.status || item.status === state.status)
        && (!state.cat || item.category === state.cat)
        && (!state.sold || item.sold.includes(state.sold))
        && (!state.get.size || item.get.some((g) => state.get.has(g)))
        && (!state.anim || item.anim === 1);
      const ok = fits && (!state.here || IN_REMAKE.has(item.status) === (state.here === 'yes'));
      if (fits && !ok) away += 1;
      if (rows[i].hidden === ok) rows[i].hidden = !ok;
      if (ok) { shown += 1; if (IN_REMAKE.has(item.status)) inRemake += 1; }
    });
    for (const c of statusChips) c.setAttribute('aria-pressed', String(c.dataset.status === state.status));
    for (const c of hereChips) c.setAttribute('aria-pressed', String(c.dataset.here === state.here));
    for (const c of getChips) c.setAttribute('aria-pressed', String(state.get.has(c.dataset.get)));
    for (const c of animChips) c.setAttribute('aria-pressed', String(state.anim));
    for (const c of kinds) c.setAttribute('aria-pressed', String(c.dataset.kind === state.cat));
    const on = moreOn();
    $('more-n').hidden = !on;
    $('more-n').textContent = on ? `${on} on` : '';
    // Nothing here, but the other side of In Groddle has some: one press shows them.
    everything.hidden = shown > 0 || !away;
    everything.textContent = `Show ${fmt(away)} ${state.here === 'yes' ? 'not in Groddle' : 'in Groddle'}`;
    $('empty-text').textContent = away ? (state.here === 'yes' ? 'Nothing in Groddle matches.' : 'Nothing matches here.') : 'No items match. Try fewer filters.';
    const total = data.items.length;
    $('count').textContent = shown === total
      ? `${fmt(total)} items, ${fmt(inRemake)} of them in the remake`
      : shown === inRemake ? `${fmt(shown)} ${shown === 1 ? 'item' : 'items'} in Groddle`
        : `${fmt(shown)} of ${fmt(total)} items shown, ${fmt(inRemake)} of them in the remake`;
    $('empty').hidden = shown > 0;
    elsewhere(named ? '' : state.q);
    writeUrl();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(apply); };

  search.addEventListener('input', () => { state.q = search.value; schedule(); });
  cat.addEventListener('change', () => { state.cat = cat.value; schedule(); });
  sold.addEventListener('change', () => { state.sold = sold.value; schedule(); });
  order.addEventListener('change', () => { state.order = order.value; schedule(); });
  for (const c of kinds) c.addEventListener('click', () => { cat.value = c.dataset.kind; cat.dispatchEvent(new Event('change', { bubbles: true })); });
  everything.addEventListener('click', () => { state.here = ''; schedule(); });
  // A status is one side of In Groddle already: picking one the other choice hides shows everything instead.
  for (const c of statusChips) c.addEventListener('click', () => { state.status = c.dataset.status; if (state.status && state.here && IN_REMAKE.has(state.status) !== (state.here === 'yes')) state.here = ''; schedule(); });
  for (const c of hereChips) c.addEventListener('click', () => { state.here = c.dataset.here; schedule(); });
  for (const c of animChips) c.addEventListener('click', () => { state.anim = !state.anim; schedule(); });
  for (const c of getChips) {
    c.addEventListener('click', () => {
      if (state.get.has(c.dataset.get)) state.get.delete(c.dataset.get);
      else state.get.add(c.dataset.get);
      schedule();
    });
  }
  apply();
}

main().catch(() => {
  $('count').textContent = 'The item list could not be loaded.';
});
