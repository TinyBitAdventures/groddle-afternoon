/**
 * The Idea List in the game (Austin 2026-12-30: "Allow folks to access the idea list in-game through a large model
 * popup (maybe not covering the chat/social features)"). Ours: Glitch had no such list. The same list as the
 * website's /chat/idea-list/, from the same query (groddle-afternoon-site src/IdeaListPages.php,
 * GET groddle/v1/idea-list): the tabs by where an idea stands, search, area, order, With pictures, In the game too (All
 * leaves out what is already in the game until it is ticked), how many players asked, and each idea's sketches in the same viewer (js/ui/idea-pictures.js).
 *
 * It is the social windows' shell (js/ui/social-window.js), larger, laid over the street only: it ends where the
 * Social drawer (or its rail) starts, --inset-r, and it is not modal, so nothing dims and chat can be read and
 * answered beside it. In Classic it stays in the world's cell, and on a phone it is a full-screen sheet.
 *
 * Every plain click on a link to the list in the game opens it here (the Menu's row, Reports' line); one with Ctrl,
 * Cmd, Shift or the middle button keeps its new tab, and so does every link when the site has no such route.
 */
import { createSocialWindow, swBtn, swChip, swEl, swEmpty, swSearch, swSeg } from './social-window.js?v=71429057';
import { openIdeaPictures } from './idea-pictures.js?v=f83385d3';
import { IDEA_LIST_PATH } from '../reports.js?v=b392eeb9';

export const IDEA_WINDOW_TEXT = Object.freeze({
  title: 'Idea List',
  icon: 'assets/ui/menu/ideas.svg',
  search: 'Search ideas',
  area: 'Area',
  everyArea: 'Every area',
  sort: 'Sort by',
  pics: 'With pictures',
  built: 'In the game too',
  builtTip: 'Also show the ideas already in the game',
  showBuilt: 'Show them',
  send: 'Send a report',
  sendTip: 'Every idea sent in a report is added to this list',
  loading: 'Loading the ideas',
  none: 'No ideas match',
  noneLine: 'Try fewer words, or every area.',
  failed: 'The Idea List did not load',
  failedLine: 'It may be back in a moment.',
  again: 'Try again',
  site: 'Open it on the website',
  more: 'Show more',
  fromReport: (n) => `From your report #${n}`,
  meta: (all, built) => `${all.toLocaleString('en-US')} ideas from players' reports, ${built.toLocaleString('en-US')} in the game`,
  shown: (n, total) => `${n.toLocaleString('en-US')} of ${total.toLocaleString('en-US')}`,
  pictures: (n, title) => `${n === 1 ? 'Picture' : `${n} pictures`} of ${title}`,
});

const STYLE = `
:root:not(.touch-phone) .idl-shade.sw-shade { position: absolute; inset: 0 var(--inset-r, 0px) 0 0; background: none; pointer-events: none; }
:root[data-ui]:not(.touch-phone) .idl-shade .idl-win { width: min(960px, 100%); height: min(780px, 100%); pointer-events: auto; }
.idl-win .idl-tabs { overflow-x: auto; scrollbar-width: thin; }
.idl-win .idl-tabs button { flex: 1 0 auto; }
.idl-win .idl-body { container-type: inline-size; padding: 0 var(--sp-6) var(--sp-6); }
.idl-tools .sw-search { flex: 1 1 150px; min-width: 0; }
.idl-win .idl-tools .sw-search input:is(:focus, :focus-visible) { outline: none; box-shadow: none; }
.idl-tools > .combo { flex: 0 0 148px; width: 148px; max-width: none; }
.idl-check { display: inline-flex; align-items: center; gap: var(--sp-3); height: 34px; box-sizing: border-box; padding: 0 var(--sp-6); border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); font-size: var(--fs-md); font-weight: var(--fw-bold); cursor: pointer; white-space: nowrap; }
.idl-check[hidden] { display: none; }
.idl-hidden { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-5); margin: 0; padding: var(--sp-4) var(--sp-2); color: var(--text-muted); font-size: var(--fs-md); }
.idl-check input { margin: 0; accent-color: var(--accent); }
.idl-check:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
.idl-list { list-style: none; margin: 0; padding: 0; }
.idl-row { display: grid; grid-template-columns: 132px minmax(0, 1fr) auto; gap: 2px var(--sp-7); align-items: center; padding: var(--sp-5) var(--sp-2); border-bottom: 1px solid var(--border); }
.idl-row:last-child { border-bottom: 0; }
.idl-pic { position: relative; display: block; width: 132px; aspect-ratio: 4 / 3; margin: 0; padding: 0; border: 1px solid var(--border-strong); border-radius: var(--radius-lg); overflow: hidden; background: var(--surface-sunken); cursor: zoom-in; }
.idl-pic:hover { border-color: var(--accent); }
.idl-pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
.idl-pic span { position: absolute; right: 5px; bottom: 5px; min-width: 20px; padding: 1px 6px; box-sizing: border-box; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--c-black) 80%, transparent); color: var(--c-white); font-size: var(--fs-xs); font-weight: var(--fw-heavy); text-align: center; }
.idl-row:not(.has-pic) .idl-words { grid-column: 1 / 3; }
.idl-words { min-width: 0; display: grid; gap: 2px; }
.idl-words h3 { margin: 0; font-size: var(--fs-l); font-weight: var(--fw-heavy); line-height: var(--lh-snug); color: var(--text); }
.idl-words p { margin: 0; color: var(--text-muted); font-size: var(--fs-md); overflow-wrap: anywhere; }
.idl-words .idl-asked { color: var(--text); font-size: var(--fs-sm); font-weight: var(--fw-heavy); }
.idl-words a { justify-self: start; color: var(--accent); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.idl-tags { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--sp-3); max-width: 190px; }
.idl-tags .sw-chip { height: 22px; line-height: 22px; padding: 0 var(--sp-5); font-size: var(--fs-xs); }
.idl-more { display: grid; place-items: center; padding: var(--sp-6) 0 0; }
@container (max-width: 620px) {
  .idl-row { grid-template-columns: 96px minmax(0, 1fr); }
  .idl-pic { width: 96px; align-self: start; }
  .idl-row.has-pic .idl-pic { grid-row: 1 / 3; }
  .idl-row.has-pic .idl-tags { grid-column: 2; }
  .idl-row:not(.has-pic) :is(.idl-words, .idl-tags) { grid-column: 1 / -1; }
  .idl-tags { justify-content: flex-start; max-width: none; margin-top: var(--sp-2); }
}
:root.touch-phone .idl-tools .sw-search { flex: 1 1 100%; }
:root.touch-phone .idl-tools .sw-search input { font-size: var(--fs-lg); }
:root.touch-phone .idl-win .sw-head h2 { flex: 1; }
:root.touch-phone .idl-win .sw-meta { display: none; }
:root.touch-phone .idl-tools .idl-send { display: none; }
:root.touch-phone .idl-tools > :is(select, .combo) { flex: 1 1 40%; width: auto; min-width: 0; }
`;

/** The chip an idea's place wears: moss in the game, violet planned, quiet for the rest. */
const CHIP = { built: 'on', planned: 'acc' };

/** The words asked of the site: only what isn't its default, so the address stays short. */
export function ideaQuery({ tab = '', area = '', q = '', sort = '', pics = false, built = false, page = 1 } = {}) {
  const p = new URLSearchParams();
  if (tab) p.set('tab', tab);
  if (area) p.set('area', area);
  if (q.trim()) p.set('q', q.trim().slice(0, 80));
  if (sort && sort !== 'asked') p.set('sort', sort);
  if (pics) p.set('pics', '1');
  if (built) p.set('built', '1');
  if (page > 1) p.set('page', String(page));
  const s = p.toString();
  return `idea-list${s ? `?${s}` : ''}`;
}

/** The website's page with what the window shows now (its fallback link, and a new tab from the window). */
export const ideaPageHref = (at) => `${IDEA_LIST_PATH}${ideaQuery(at).slice('idea-list'.length)}`;

/** Whether a link goes to the Idea List (any of its tabs), on this site. */
export function isIdeaListLink(a, base = globalThis.document?.baseURI) {
  if (!a?.getAttribute?.('href')) return false;
  try {
    const url = new URL(a.getAttribute('href'), base);
    return url.origin === new URL(base).origin && `${url.pathname.replace(/\/$/, '')}/`.endsWith(IDEA_LIST_PATH);
  } catch {
    return false;
  }
}

/**
 * @param {{ load: (path: string) => Promise<object>, report?: () => void }} opts load: a signed-in read of
 *   groddle/v1/<path> that throws on a refusal (game.js, the account's own nonce, so Yours is the player's);
 *   report opens the game's report window.
 */
export function createIdeaListWindow({ load, report = null, doc = globalThis.document } = {}) {
  const T = IDEA_WINDOW_TEXT;
  const at = { tab: '', area: '', q: '', sort: 'asked', pics: false, built: false, page: 1 };
  let sw = null;
  let seg = null;
  let asked = 0;
  let typing = null;
  let opener = null;
  let shown = 0;
  const parts = {};

  const row = (idea) => {
    const li = swEl('li', { class: `idl-row${idea.pics?.length ? ' has-pic' : ''}`, 'data-idea': String(idea.num) });
    if (idea.pics?.length) {
      const first = Math.max(0, idea.pics.findIndex((p) => p.label === 'The idea'));
      const b = swEl('button', { type: 'button', class: 'idl-pic', 'aria-label': T.pictures(idea.pics.length, idea.title) });
      b.append(swEl('img', { src: idea.pics[first].thumb, alt: '', width: '320', height: '240', loading: 'lazy', decoding: 'async' }));
      if (idea.pics.length > 1) b.append(swEl('span', { 'aria-hidden': 'true' }, String(idea.pics.length)));
      b.addEventListener('click', () => openIdeaPictures({ pics: idea.pics, at: first, title: idea.title, note: idea.sketch, opener: b, doc }));
      li.append(b);
    }
    const words = swEl('div', { class: 'idl-words' });
    words.append(swEl('h3', {}, idea.title));
    if (idea.note) words.append(swEl('p', {}, idea.note));
    if (idea.asked) words.append(swEl('p', { class: 'idl-asked' }, idea.asked));
    if (idea.report > 0) words.append(swEl('a', { href: `/chat/support/${Number(idea.report)}/`, target: '_blank', rel: 'noopener' }, T.fromReport(Number(idea.report))));
    const tags = swEl('div', { class: 'idl-tags' });
    if (idea.area) tags.append(swChip(idea.area));
    tags.append(swChip(idea.statusLabel, CHIP[idea.status] || '', { title: idea.statusHint || false, 'data-status': idea.status }));
    li.append(words, tags);
    return li;
  };

  const drawTabs = (data) => {
    const items = data.tabs.map((t) => ({ id: t.id, label: t.label, n: Number(t.count).toLocaleString('en-US'), on: t.id === data.tab }));
    const next = swSeg(items, { label: T.title, cls: 'sw-tabs idl-tabs', attr: 'data-idea-tab', pick: (id) => pick({ tab: id }) });
    const held = seg?.el.contains(doc.activeElement);
    (seg?.el || parts.segAt).replaceWith(next.el);
    seg = next;
    if (held) seg.buttons[data.tab]?.button.focus({ preventScroll: true });
  };
  const fill = (select, list, now) => {
    if (select.options.length <= 1) select.append(...list.map((o) => swEl('option', { value: o.id }, o.label)));
    select.value = now;
  };

  const draw = (data, more) => {
    drawTabs(data);
    fill(parts.area, data.areas, data.area);
    fill(parts.sort, data.sorts, data.sort);
    Object.assign(at, { tab: data.tab, page: data.page });
    sw.setMeta(T.meta(Number(data.every) || 0, Number(data.inGame) || 0));
    parts.built.hidden = data.tab !== 'all';
    const rows = data.ideas.map(row);
    parts.more?.remove();
    parts.more = null;
    if (more && parts.list?.isConnected) {
      parts.list.append(...rows);
      shown += rows.length;
    } else {
      shown = rows.length;
      parts.list = swEl('ul', { class: 'idl-list' });
      parts.list.append(...rows);
      parts.body.replaceChildren(rows.length ? parts.list : swEmpty('search', T.none, T.noneLine, null, { 'data-idea-none': '' }));
      if (data.hiddenWords) {
        const line = swEl('p', { class: 'idl-hidden', 'data-idea-hidden': '' }, `${data.hiddenWords} `);
        line.append(swBtn(T.showBuilt, { run: () => { parts.built.querySelector('input').checked = true; pick({ built: true }); } }));
        parts.body.prepend(line);
      }
      parts.body.scrollTop = 0;
    }
    sw.say('main', data.total ? T.shown(shown, data.total) : '');
    if (data.page < data.pages) {
      parts.more = swEl('div', { class: 'idl-more' });
      parts.more.append(swBtn(T.more, { attrs: { 'data-idea-more': '' }, run: () => read(true) }));
      parts.body.append(parts.more);
    }
    // The first of the new rows takes the focus the button had.
    if (more && rows[0]) { rows[0].tabIndex = -1; rows[0].focus({ preventScroll: true }); }
  };

  const refused = () => {
    const box = swEmpty('search', T.failed, T.failedLine, swBtn(T.again, { kind: 'primary', run: () => read() }), { 'data-idea-failed': '' });
    box.append(swEl('a', { href: ideaPageHref(at), target: '_blank', rel: 'noopener', class: 'sw-link' }, T.site));
    parts.body.replaceChildren(box);
    sw.say('main', '');
  };

  async function read(more = false) {
    const turn = ++asked;
    clearTimeout(typing);
    sw.say('main', `${T.loading}...`);
    parts.body.setAttribute('aria-busy', 'true');
    try {
      const data = await load(ideaQuery({ ...at, page: more ? at.page + 1 : 1 }));
      if (turn !== asked) return;
      if (!Array.isArray(data?.ideas) || !Array.isArray(data?.tabs)) throw new Error('not the Idea List');
      draw(data, more);
    } catch {
      if (turn === asked) refused();
    } finally {
      if (turn === asked) parts.body.removeAttribute('aria-busy');
    }
  }
  const pick = (what) => { Object.assign(at, what); return read(); };

  const close = () => sw?.close();
  /** Esc with the focus in the world (never in a text field, chat's or any other, or with a dialog open on top) closes it too. */
  const onKey = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog, [role="dialog"]')) return;
    if ([...doc.querySelectorAll('[role="dialog"][aria-modal="true"]')].some((d) => d.getClientRects().length > 0)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  };

  const build = () => {
    const style = swEl('style', { id: 'idea-list-css' });
    style.textContent = STYLE;
    doc.head.append(style);
    sw = createSocialWindow({
      title: T.title,
      icon: T.icon,
      titleId: 'idea-list-title',
      shadeAttrs: { id: 'idea-list-shade', class: 'sw-shade idl-shade' },
      winAttrs: { class: 'sw-win idl-win', 'aria-modal': false, 'data-idea-list-window': '' },
      closeAttrs: { class: 'sw-x', 'data-idea-close': '' },
      onClose: () => {
        clearTimeout(typing);
        asked += 1;
        doc.removeEventListener('keydown', onKey, true);
        const back = opener;
        opener = null;
        if (back?.isConnected && back.getClientRects().length) back.focus({ preventScroll: true });
      },
    });
    // Over the street and not the page: the drawer beside it is the page's.
    doc.getElementById('game-root')?.append(sw.shade);
    const { el, tools, body } = sw.panels.main;
    parts.segAt = swEl('span', { hidden: true });
    el.before(parts.segAt);
    body.classList.add('idl-body');
    parts.body = body;
    tools.classList.add('idl-tools');
    const find = swSearch(T.search, { maxlength: 80, attrs: { 'data-idea-q': '' } });
    find.input.addEventListener('input', () => {
      clearTimeout(typing);
      typing = setTimeout(() => pick({ q: find.input.value }), 300);
    });
    find.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); pick({ q: find.input.value }); }
      // The first Escape empties the search, the next closes the window.
      if (e.key === 'Escape' && find.input.value) { e.preventDefault(); e.stopPropagation(); find.input.value = ''; pick({ q: '' }); }
    });
    parts.area = swEl('select', { 'aria-label': T.area, 'data-idea-area': '' });
    parts.area.append(swEl('option', { value: '' }, T.everyArea));
    parts.area.addEventListener('change', () => pick({ area: parts.area.value }));
    parts.sort = swEl('select', { 'aria-label': T.sort, 'data-idea-sort': '' });
    parts.sort.addEventListener('change', () => pick({ sort: parts.sort.value }));
    const check = (words, attr, run, title = false) => {
      const label = swEl('label', { class: 'idl-check', title });
      const box = swEl('input', { type: 'checkbox', [attr]: '' });
      box.addEventListener('change', () => run(box.checked));
      label.append(box, doc.createTextNode(words));
      return label;
    };
    const only = check(T.pics, 'data-idea-pics-only', (on) => pick({ pics: on }));
    parts.built = check(T.built, 'data-idea-built', (on) => pick({ built: on }), T.builtTip);
    tools.append(find.el, parts.area, parts.sort, only, parts.built);
    if (report) tools.append(swBtn(T.send, { kind: 'primary', cls: 'idl-send', attrs: { title: T.sendTip, 'data-idea-report': '' }, run: () => { opener = null; close(); report(); } }));
  };

  return {
    get isOpen() { return Boolean(sw?.isOpen); },
    get root() { return sw?.win || null; },
    open(from = null) {
      if (!sw) build();
      if (sw.isOpen) return;
      opener = from;
      sw.open();
      doc.addEventListener('keydown', onKey, true);
      read();
    },
    close,
  };
}

/** The game's links to the list open the window (game.js calls this once). Returns the window. */
export function installIdeaListWindow({ doc = globalThis.document, ...opts } = {}) {
  const list = createIdeaListWindow({ doc, ...opts });
  doc.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // The window's own way out to the website stays a link.
    if (a.closest('#idea-list-shade') || !isIdeaListLink(a, doc.baseURI)) return;
    e.preventDefault();
    list.open(a);
  });
  return list;
}
