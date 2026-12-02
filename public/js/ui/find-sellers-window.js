/**
 * The Find Sellers window (js/find-sellers.js has the rules and words, js/features/find-sellers-feature.js
 * the wiring). Glitch drew the sellers inside the item card's Find Sellers tab (GetInfoDialog.as
 * 340-374, ItemSellersUI.as, ItemSaleUI.as 37-121): one 60 px row a box, every other row shaded, a rule
 * between rows, the count and price over "at <owner>'s Tower" on the left and the Visit Home Street
 * button on the right. Here it is a window of its own (ours: the remake's item card is the pack popover),
 * with the item at the top, a search for another item (ours), the rows as Glitch laid them out, and a
 * pager (ours: the site pages the sellers, cheapest first). Modern by default; css/classic.css restyles
 * it in place for Classic. QA hooks: [data-find-sellers-window], [data-find-sellers-row],
 * [data-find-sellers-visit], [data-find-sellers-page], [data-find-sellers-search].
 */

import { markOff } from './why-off.js?v=98613a13';
import { FIND_SELLERS_TEXT as T, alreadyThere, matchItems, saleLine } from '../find-sellers.js?v=9164b74f';

const STYLE = `
.fs-shade { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); background: color-mix(in srgb, var(--c-mauve-23) 28%, transparent); display: flex; align-items: flex-start; justify-content: center; padding: calc(9vh + var(--safe-t, 0px)) var(--sp-8) var(--sp-8); pointer-events: auto; }
.fs-shade[hidden] { display: none; }
.fs-win { width: min(460px, 100%); max-height: calc(80vh - var(--safe-t, 0px)); display: flex; flex-direction: column; border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3), 0 0 0 1px color-mix(in srgb, var(--c-violet-50) 18%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); overflow: hidden; }
.fs-head { display: flex; gap: var(--sp-5); align-items: center; padding: var(--sp-6) var(--sp-7) var(--sp-3); }
.fs-head img { width: 40px; height: 40px; object-fit: contain; flex: none; }
.fs-head-text { min-width: 0; flex: 1; }
.fs-head h2 { margin: 0; font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); color: var(--c-violet-36); }
.fs-item { margin: 0; color: var(--text-muted); font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-x { border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); align-self: flex-start; }
.fs-x:hover { background: var(--surface-lilac); color: var(--c-violet-36); }
.fs-find { position: relative; padding: 0 var(--sp-7) var(--sp-3); }
.fs-find input { width: 100%; box-sizing: border-box; font: var(--fs-md) var(--font-system); padding: var(--sp-3) var(--sp-5); border-radius: var(--radius-pill); border: 0; box-shadow: inset 0 0 0 1px var(--c-mauve-85); background: var(--surface-bright); }
.fs-picks { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-3); }
.fs-picks:empty { display: none; }
.fs-picks button { border: 0; font: 600 var(--fs-xs)/var(--lh-tight) var(--font-system); padding: var(--sp-2) var(--sp-5); border-radius: var(--radius-pill); cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.fs-picks p { margin: 0; color: var(--text-subtle); font-size: var(--fs-xs); }
.fs-body { overflow-y: auto; padding: 0 var(--sp-7) var(--sp-6); flex: 1; }
.fs-list { display: flex; flex-direction: column; border-radius: var(--radius-lg); overflow: hidden; box-shadow: inset 0 0 0 1px var(--c-cream-93); }
.fs-row { display: flex; align-items: center; gap: var(--sp-5); min-height: 60px; padding: var(--sp-3) var(--sp-6); background: var(--surface-card); border-bottom: 1px solid var(--c-cream-93); box-sizing: border-box; }
.fs-row:last-child { border-bottom: 0; }
.fs-row:nth-child(even) { background: var(--surface-parchment); }
.fs-sale { flex: 1; min-width: 0; }
.fs-cost { margin: 0; color: var(--text-heading); }
.fs-cost b { font-weight: 800; }
.fs-who { margin: 0; color: var(--text-muted); font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-who.is-friend b { color: var(--c-violet-50); }
.fs-who b { font-weight: 700; color: var(--text-heading); }
.fs-visit { flex: none; font: 700 var(--fs-xs)/var(--lh-tight) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: var(--sp-3) var(--sp-5); cursor: pointer; color: var(--text-inverse); background: var(--c-violet-50); box-shadow: var(--shadow-1); }
.fs-visit:is(:disabled, [aria-disabled="true"]) { opacity: 0.5; cursor: default; box-shadow: none; }
.fs-note { text-align: center; color: var(--text-subtle); padding: var(--sp-8) var(--sp-5); margin: 0; }
.fs-note b { display: block; color: var(--text-heading); font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); margin-bottom: var(--sp-2); }
.fs-note.is-error { color: var(--text-danger); }
.fs-pager { display: flex; gap: var(--sp-4); justify-content: center; align-items: center; margin-top: var(--sp-4); color: var(--text-muted); font-size: var(--fs-sm); }
.fs-pager button { border: 0; font: 700 var(--fs-xs)/var(--lh-tight) var(--font-system); padding: var(--sp-2) var(--sp-6); border-radius: var(--radius-pill); cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.fs-pager button:disabled { opacity: 0.45; cursor: default; }
@media (max-width: 420px) { .fs-row { flex-wrap: wrap; } .fs-visit { margin-left: auto; } }
`;

/**
 * createFindSellersWindow({ doc, iconFor(cls), labelFor(cls, n), items(): [[cls, label]], buddies(): Set<id>,
 *   where(): { streetTsid, home }, onFind(cls, page), onVisit(seller), onClose() })
 */
export function createFindSellersWindow({ doc = globalThis.document, iconFor = () => '', labelFor = (c) => c, items = () => [], buddies = () => new Set(), where = () => ({}), onFind = () => {}, onVisit = () => {}, onClose = () => {} } = {}) {
  const el = (tag, attrs = {}, text = '') => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, String(v));
    }
    if (text) node.textContent = text;
    return node;
  };
  if (doc.head && !doc.getElementById?.('find-sellers-css')) {
    const style = el('style', { id: 'find-sellers-css' });
    style.textContent = STYLE;
    doc.head.append(style);
  }
  const shade = el('div', { class: 'fs-shade', hidden: true, 'data-find-sellers-shade': '' });
  const win = el('section', { class: 'fs-win', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.title, 'data-find-sellers-window': '' });
  const head = el('div', { class: 'fs-head' });
  const icon = el('img', { src: '', alt: '' });
  const headText = el('div', { class: 'fs-head-text' });
  const title = el('h2', {}, T.title);
  const itemName = el('p', { class: 'fs-item', 'data-find-sellers-item': '' });
  headText.append(title, itemName);
  const closeBtn = el('button', { type: 'button', class: 'fs-x', 'aria-label': T.close, 'data-find-sellers-close': '' }, '×');
  head.append(icon, headText, closeBtn);
  const find = el('div', { class: 'fs-find' });
  const input = el('input', { type: 'search', placeholder: T.search, 'aria-label': T.search, autocomplete: 'off', 'data-find-sellers-search': '' });
  const picks = el('div', { class: 'fs-picks', 'data-find-sellers-picks': '' });
  find.append(input, picks);
  const body = el('div', { class: 'fs-body', 'aria-live': 'polite' });
  win.append(head, find, body);
  shade.append(win);
  doc.body?.append(shade);

  const state = { open: false, cls: '', mode: 'idle', answer: null, text: '' };

  function close() {
    if (!state.open) return;
    state.open = false;
    shade.hidden = true;
    onClose();
  }
  closeBtn.addEventListener('click', close);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) close(); });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation?.();
    if (e.key === 'Escape') close();
  });
  input.addEventListener('input', () => renderPicks());
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = matchItems(input.value, items(), 1)[0];
    if (first) choose(first.cls);
  });

  function renderPicks() {
    const q = String(input.value || '').trim();
    picks.replaceChildren();
    if (!q) return;
    if (q.length < 3) {
      picks.append(el('p', {}, T.searchHint));
      return;
    }
    const hits = matchItems(q, items());
    if (!hits.length) {
      picks.append(el('p', {}, T.noMatch));
      return;
    }
    for (const h of hits) {
      const b = el('button', { type: 'button', 'data-find-sellers-pick': h.cls }, h.label);
      b.addEventListener('click', () => choose(h.cls));
      picks.append(b);
    }
  }

  function choose(cls) {
    input.value = '';
    picks.replaceChildren();
    open(cls);
  }

  function setItem(cls) {
    state.cls = String(cls || '');
    icon.setAttribute('src', state.cls ? iconFor(state.cls) || '' : '');
    icon.hidden = !state.cls;
    itemName.textContent = state.cls ? labelFor(state.cls, 2) : '';
  }

  /** Opens on an item and asks for its first page (onFind). */
  function open(cls, { page = 1 } = {}) {
    state.open = true;
    shade.hidden = false;
    setItem(cls);
    if (state.cls) {
      state.mode = 'loading';
      render();
      onFind(state.cls, page);
    } else {
      state.mode = 'idle';
      render();
    }
    return true;
  }

  /** The site's answer (js/find-sellers.js normalizeSellers) for the item open now. */
  function show(answer) {
    if (answer?.class && answer.class !== state.cls) return;
    state.answer = answer;
    state.mode = 'list';
    render();
  }

  /** Opens on an item with an answer given (QA: the window as it looks), asking nothing. */
  function preview(cls, answer) {
    state.open = true;
    shade.hidden = false;
    setItem(cls);
    state.answer = answer;
    state.mode = 'list';
    render();
    return true;
  }

  function note(text, { mode = 'error' } = {}) {
    state.mode = mode;
    state.text = String(text || '');
    if (!state.open) {
      state.open = true;
      shade.hidden = false;
    }
    render();
  }

  function rowFor(s, i) {
    const row = el('div', { class: 'fs-row', 'data-find-sellers-row': `${s.owner.id}:${s.uid}`, 'data-owner': s.owner.id, 'data-qty': s.qty, 'data-price': s.price });
    const sale = el('div', { class: 'fs-sale' });
    const line = saleLine(s.qty, s.price);
    const cost = el('p', { class: 'fs-cost' });
    cost.append(el('b', {}, line.count), ' available for ', el('b', {}, line.price), ...(line.each ? [' each'] : []));
    const friend = !s.you && buddies().has(s.owner.id);
    const who = el('p', { class: `fs-who${friend ? ' is-friend' : ''}` });
    if (s.you) who.append(T.atYours);
    else {
      const words = T.at(s.owner.name);
      const at = words.indexOf(s.owner.name);
      who.append(words.slice(0, at), el('b', {}, s.owner.name), words.slice(at + s.owner.name.length));
    }
    sale.append(cost, who);
    const here = alreadyThere(s, where());
    const visit = el('button', { type: 'button', class: 'fs-visit', 'data-find-sellers-visit': String(s.owner.id), title: here ? T.alreadyHere : '' }, T.visit);
    // #904 (R60): a tap on Visit where you already are says so (it was a hover tooltip only).
    if (here) markOff(visit, T.alreadyHere);
    visit.addEventListener('click', () => {
      if (visit.disabled || visit.getAttribute('aria-disabled') === 'true') return;
      visit.disabled = true;
      close();
      onVisit(s);
    });
    row.append(sale, visit);
    if (i % 2 === 1) row.classList.add('is-shaded');
    return row;
  }

  function render() {
    body.replaceChildren();
    win.setAttribute('data-find-sellers-mode', state.mode);
    if (state.mode === 'loading') {
      body.append(el('p', { class: 'fs-note' }, T.loading));
      return;
    }
    if (state.mode === 'error' || state.mode === 'solo') {
      body.append(el('p', { class: `fs-note${state.mode === 'error' ? ' is-error' : ''}`, 'data-find-sellers-note': state.mode }, state.text));
      return;
    }
    if (state.mode !== 'list' || !state.answer) {
      body.append(el('p', { class: 'fs-note' }, T.search));
      return;
    }
    const a = state.answer;
    if (!a.sellers.length) {
      const none = el('p', { class: 'fs-note', 'data-find-sellers-note': 'none' });
      none.append(el('b', {}, T.noneTitle), T.none, el('br'), el('br'), T.noneMore);
      body.append(none);
      return;
    }
    const list = el('div', { class: 'fs-list', 'data-find-sellers-list': '' });
    a.sellers.forEach((s, i) => list.append(rowFor(s, i)));
    body.append(list);
    if (a.page > 1 || a.more) {
      const pager = el('div', { class: 'fs-pager' });
      const prev = el('button', { type: 'button', 'data-find-sellers-page': String(a.page - 1) }, T.prev);
      prev.disabled = a.page <= 1;
      prev.addEventListener('click', () => open(state.cls, { page: a.page - 1 }));
      const next = el('button', { type: 'button', 'data-find-sellers-page': String(a.page + 1) }, T.next);
      next.disabled = !a.more;
      next.addEventListener('click', () => open(state.cls, { page: a.page + 1 }));
      const pages = Math.max(1, Math.ceil(a.total / a.per));
      pager.append(prev, el('span', {}, `${a.page} of ${pages}`), next);
      body.append(pager);
    }
  }

  return {
    open,
    show,
    preview,
    note,
    close,
    get state() { return { ...state }; },
    get node() { return shade; },
  };
}
