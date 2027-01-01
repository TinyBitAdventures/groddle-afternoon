/**
 * The website's command palette (Austin 2027-01-01): Ctrl+K, or the magnifying glass in the header, finds any page of
 * the site, anything in the Encyclopedia by name, and any part of the Guide. site/theme.js adds the button and the
 * keys on every page with the site header and loads this file the first time either is used; the two indexes
 * (encyclopedia/search.json, guide/search.json) load with it.
 *
 *  - The site's pages are read from the header's own menu and the footer, so a link added in Minn Admin is found here
 *    too and nothing is listed by hand. An administrator's Console link is there only when the header has it.
 *  - The Encyclopedia's search ranks everything (encyclopedia/search-core.js: plurals, one typo, both spellings).
 *  - What it does not hold (the words on the pages, chat, players) is one row away: the last rows take the same words
 *    to those pages' own searches.
 */
import { addFacts, createIndex, fold, queryWords, search } from '../encyclopedia/search-core.js?v=ec214beb';

export const PALETTE_TEXT = Object.freeze({
  label: 'Search the website',
  placeholder: 'Search pages, items, streets, guides',
  goTo: 'Go to',
  look: 'Colour theme',
  found: 'Best matches',
  more: 'Search further',
  none: 'Nothing has that name. Try one of these.',
  loading: 'Loading the rest…',
  failed: 'Some of the search did not load, so this may not be everything.',
  close: 'Close',
});

/** How many matches are listed before the rows that search further. */
export const LIMIT = 12;

/** Words people use for a page that are not in its name. */
const WORDS_FOR = Object.freeze({
  '/whats-new/': 'release notes changes changelog updates versions news latest',
  '/guide/': 'help how to manual tutorial instructions',
  '/play/online/': 'start game sign in log in login account',
  '/players/': 'people profiles who',
  '/homes/': 'houses addresses quarters for sale buy',
  '/chat/': 'chat forum boards talk discussion ideas groups messages',
  '/creations/': 'maps clothes made by players',
  '/contribute/': 'support money help out donate',
  '/restoration/': 'progress how much done percent',
  '/restoration/gaps/': 'missing bugs not done yet',
  '/numbers/': 'stats statistics',
  '/code/': 'source github',
  '/team/': 'about who made',
});

/** What one of a section's entries is called beside its name. */
const KIND = Object.freeze({
  page: 'Page', guide: 'Guide', theme: 'Theme',
  how: 'How do I…', items: 'Item', furniture: 'List', foods: 'List', quests: 'Quest', animals: 'Animal', people: 'Person',
  skills: 'Skill', places: 'Place', achievements: 'Achievement', streets: 'Street', lists: 'List of streets', lost: 'Lost street',
  stores: 'Store', imagination: 'Upgrade', recipes: 'Tool', buffs: 'Buff', feats: 'Feat', giants: 'Giant', holidays: 'Holiday',
});

const THEMES = Object.freeze([['light', 'Light theme'], ['dark', 'Dark theme'], ['system', 'Same theme as my device']]);

/** The index's rows for the site's pages ({ href, name, note }) and the theme choices. */
export function siteEntries(pages) {
  return [
    ...pages.map((p) => ({ s: 'page', id: p.href, n: p.name, k: WORDS_FOR[p.href] || '', h: p.href, note: p.note || '' })),
    ...THEMES.map(([mode, n]) => ({ s: 'theme', id: mode, n, k: 'color colour mode appearance switch', mode })),
  ];
}

/** The Guide's pages, then their parts (guide/search.json: page `t`, heading `h`, address `u`), as rows; the parts' words join as facts. */
export function guideEntries(rows) {
  const pages = new Map(rows.map((r) => [r.u.split('#')[0], r.t]));
  return [
    ...[...pages].map(([u, n]) => ({ s: 'guide', id: u, n, h: `/guide/${u}` })),
    ...rows.filter((r) => r.h !== r.t).map((r) => ({ s: 'guide', id: r.u, n: r.h, h: `/guide/${r.u}`, note: r.t })),
  ];
}
export const guideFacts = (rows) => Object.fromEntries(rows.map((r) => [r.u, r.w]));

/** One index of the pages, the Guide and the Encyclopedia (`ency` and `guide` as their files hold them, or null). */
export function buildIndex(pages, ency = null, guide = null) {
  const index = createIndex([...siteEntries(pages), ...(ency?.entries || []), ...guideEntries(guide || [])], []);
  return addFacts(index, 'guide', guideFacts(guide || []));
}

/** Somebody typing a name wants that thing: its very name first, then the site's own pages, then names that begin so. */
function tier(e, q) {
  const name = fold(e.n);
  if (name === q) return 0;
  if (e.s === 'page' || e.s === 'theme') return 1;
  return name.startsWith(q) ? 2 : 3;
}

/** The matches for `query`, best first (the search's own order inside each tier): [{ name, kind, note, href, mode, icon, section }]. */
export function matches(index, query, { ency = null, limit = LIMIT } = {}) {
  if (!queryWords(query).length) return [];
  const q = fold(query);
  const hits = search(index, query).hits.map(({ e }) => ({ e, t: tier(e, q) }));
  return hits.sort((a, b) => a.t - b.t).slice(0, limit).map(({ e }) => toRow(e, ency));
}

export function toRow(e, ency = null) {
  const here = !e.st || !ency || (ency.inRemake || []).includes(e.st);
  const kind = KIND[e.s] || 'Encyclopedia';
  const own = e.s === 'page' || e.s === 'theme' || e.s === 'guide';
  return {
    name: e.n,
    section: e.s,
    // Something the game does not have says so, as its page does.
    kind: here ? kind : `${kind}, ${String(ency.statuses?.[e.st] || '').toLowerCase()}`,
    note: e.note || (e.s === 'streets' || e.s === 'skills' ? e.g || '' : ''),
    href: e.mode ? '' : own ? e.h : `/${e.h}`,
    mode: e.mode || '',
    icon: e.ic ? `/${e.ic}` : '',
  };
}

/** The rows that take the same words to a search with more in it. */
export function furtherRows(query) {
  const q = query.trim();
  if (!q) return [];
  const to = encodeURIComponent(q);
  return [
    { name: `“${q}” in the whole Encyclopedia`, href: `/encyclopedia/?q=${to}`, section: 'search', kind: '', note: '' },
    { name: `“${q}” on the community boards`, href: `/chat/search/?q=${to}`, section: 'search', kind: '', note: '' },
    { name: `A player called “${q}”`, href: `/players/?q=${to}`, section: 'search', kind: '', note: '' },
  ];
}

/** The pages the header and footer link to, each once: a panel's links before the words that open it. */
export function pagesOf(doc) {
  const pages = new Map();
  const links = ['.site-nav-panel a', '.site-nav-links > a', '.site-nav-sub > a', '.site-nav a.site-nav-console', 'footer a']
    .flatMap((s) => [...doc.querySelectorAll(s)]);
  for (const a of links) {
    const href = a.getAttribute('href') || '';
    if (!/^\/(?!\/)/.test(href) || pages.has(href)) continue;
    const copy = a.cloneNode(true);
    const note = copy.querySelector('small')?.textContent.trim() || '';
    for (const extra of copy.querySelectorAll('small, .site-nav-news, .site-nav-badge')) extra.remove();
    const name = copy.textContent.replace(/\s+/g, ' ').trim();
    if (name) pages.set(href, { href, name, note });
  }
  return [...pages.values()];
}

/** What is listed before anything is typed: Play, then the pages the menu leads with. */
export function startRows(pages) {
  const play = pages.find((p) => /^\/play(\/|$)/.test(p.href));
  return [play, ...pages.filter((p) => p.note)].filter(Boolean).slice(0, 9).map((p) => toRow(siteEntries([p])[0]));
}

const json = async (url) => {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

let palette = null;

function build() {
  const dialog = el('dialog', 'site-find');
  dialog.setAttribute('aria-label', PALETTE_TEXT.label);
  const bar = el('div', 'site-find-bar');
  const input = el('input', 'site-find-input');
  Object.assign(input, { type: 'text', placeholder: PALETTE_TEXT.placeholder, autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' });
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-label': PALETTE_TEXT.label, 'aria-expanded': 'true', 'aria-autocomplete': 'list', 'aria-controls': 'site-find-list', autocapitalize: 'off', autocorrect: 'off' })) input.setAttribute(k, v);
  const touch = window.matchMedia?.('(hover: none)').matches;
  const shut = el('button', 'site-find-close', touch ? PALETTE_TEXT.close : 'Esc');
  shut.type = 'button';
  shut.setAttribute('aria-label', PALETTE_TEXT.close);
  bar.append(input, shut);
  const list = el('div', 'site-find-list');
  list.id = 'site-find-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', PALETTE_TEXT.label);
  const said = el('p', 'site-find-said');
  said.setAttribute('role', 'status');
  dialog.append(bar, list, said);
  document.body.append(dialog);

  const pages = pagesOf(document);
  let ency = null;
  let index = buildIndex(pages);
  let state = 'loading';
  let options = [];
  let active = 0;

  function mark(i, scroll = true) {
    if (!options.length) { input.removeAttribute('aria-activedescendant'); return; }
    active = (i + options.length) % options.length;
    options.forEach((o, n) => o.setAttribute('aria-selected', String(n === active)));
    input.setAttribute('aria-activedescendant', options[active].id);
    if (scroll) options[active].scrollIntoView({ block: 'nearest' });
  }

  function option(row) {
    const a = el('a', 'site-find-row');
    a.id = `site-find-${options.length}`;
    a.tabIndex = -1;
    a.setAttribute('role', 'option');
    a.dataset.section = row.section;
    if (row.href) a.href = row.href;
    const pic = el('span', 'site-find-pic');
    pic.setAttribute('aria-hidden', 'true');
    if (row.icon) {
      const img = el('img');
      Object.assign(img, { alt: '', loading: 'lazy', decoding: 'async', src: row.icon });
      img.addEventListener('error', () => img.remove());
      pic.append(img);
    }
    const text = el('span', 'site-find-text');
    text.append(el('span', 'site-find-name', row.name));
    if (row.note) text.append(el('span', 'site-find-note', row.note));
    a.append(pic, text);
    if (row.kind) a.append(el('span', 'site-find-kind', row.kind));
    const n = options.length;
    a.addEventListener('pointermove', () => { if (active !== n) mark(n, false); });
    a.addEventListener('click', (e) => {
      if (row.mode) { e.preventDefault(); document.dispatchEvent(new CustomEvent('groddle-theme', { detail: row.mode })); }
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey) dialog.close();
    });
    options.push(a);
    return a;
  }

  function group(label, rows) {
    if (!rows.length) return;
    const box = el('div', 'site-find-group');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    const head = el('div', 'site-find-head', label);
    head.setAttribute('aria-hidden', 'true');
    box.append(head, ...rows.map(option));
    list.append(box);
  }

  function draw() {
    const q = input.value.trim();
    options = [];
    list.replaceChildren();
    let none = false;
    if (q) {
      const rows = matches(index, q, { ency });
      none = !rows.length && state !== 'loading';
      group(PALETTE_TEXT.found, rows);
      group(PALETTE_TEXT.more, furtherRows(q));
    } else {
      group(PALETTE_TEXT.goTo, startRows(pages));
      group(PALETTE_TEXT.look, siteEntries([]).map((e) => toRow(e)));
    }
    said.textContent = none ? PALETTE_TEXT.none : q && state === 'loading' ? PALETTE_TEXT.loading : state === 'failed' ? PALETTE_TEXT.failed : '';
    list.scrollTop = 0;
    mark(0, false);
  }

  async function load() {
    state = 'loading';
    const [e, g] = await Promise.allSettled([json('/encyclopedia/search.json'), json('/guide/search.json')]);
    ency = e.value || null;
    index = buildIndex(pages, ency, g.value || null);
    state = ency && g.value ? 'ready' : 'failed';
    if (dialog.open && input.value.trim()) draw();
  }

  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(active + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter' && options[active]) {
      e.preventDefault();
      // The link itself is pressed, with the keys held, so Ctrl or Cmd opens a new tab as anywhere else.
      options[active].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }));
    }
  });
  shut.addEventListener('click', () => dialog.close());
  dialog.addEventListener('pointerdown', (e) => { if (e.target === dialog) dialog.close(); });

  return {
    dialog,
    open() {
      if (dialog.open) { dialog.close(); return; }
      if (state === 'failed' || !ency) void load();
      input.value = '';
      draw();
      dialog.showModal();
      input.focus();
    },
  };
}

/** Opens the palette, or closes it when it is open. */
export function togglePalette() {
  palette ||= build();
  palette.open();
}
