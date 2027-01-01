/**
 * The Book's windows (lane hallbooks1203, DOM only, no game state): binding notes into a Book,
 * reading one page by page, a Group Hall's Bookcase and its charter wall. All in the note card's look
 * and shell (js/note-view.js mountNoteView, `.glitch-modal`), so engine.busy() and the pack-safe
 * layout treat them like every other panel, and one closes the other. Used by
 * js/features/hall-books-feature.js.
 */

import { mountNoteView, openNoteView, openReportView, closeNoteView } from './note-view.js?v=8406cba4';
import { markOff } from './ui/why-off.js?v=98613a13';
import { BOOK_COVERS, BOOK_COVER_DEFAULT, BOOK_COVER_LABELS, BOOK_LIMITS, BOOK_TEXT, bookIcon } from './books.js?v=19bce10a';
import { bookFront, coverPicturePicker } from './ui/book-front.js?v=8d3a234d';
import { CHARTER_TITLE_MAX, HALL_BOOKS_TEXT } from './group-hall-books.js?v=b5b118da';

export { closeNoteView as closeBookView, openReportView as openBookReport };

const STYLE_ID = 'book-view-style';
const CSS = `
.note-view .book-card { width: min(560px, 94vw); }
.note-view .book-pick { display: grid; gap: var(--sp-3); margin-top: var(--sp-3); }
.note-view .book-pick button { display: flex; gap: var(--sp-4); align-items: baseline; text-align: left; font: inherit; font-size: var(--fs-base); border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: 0.45rem var(--sp-5); cursor: pointer; overflow-wrap: anywhere; color: var(--c-sand-33); }
.note-view .book-pick button[aria-pressed="true"] { background: var(--surface-moss); border-color: var(--c-lime-77b); }
.note-view .book-pick .book-order { min-width: 1.4rem; font-weight: 700; color: var(--c-gold-63); }
.note-view .book-covers { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin: var(--sp-2) 0 var(--sp-4); }
.note-view .book-covers button { display: grid; place-items: center; width: 3.6rem; height: 2.6rem; padding: 0; border: 2px solid transparent; border-radius: var(--radius-sm); background: var(--surface-bright); cursor: pointer; }
.note-view .book-covers button[aria-checked="true"] { border-color: var(--c-lime-77b); background: var(--surface-moss); }
.note-view .book-covers button:focus-visible { outline: 2px solid var(--c-gold-63); outline-offset: 1px; }
.note-view .book-covers img { width: 48px; height: 24px; }
.note-view .note-list .book-icon { width: 48px; height: 24px; vertical-align: middle; margin-right: var(--sp-3); }
.note-view .book-row .book-icon { width: 48px; height: 24px; flex: none; align-self: center; }
/* A narrow window (a phone): the title keeps the row's width and the buttons go under it, never squeezing it to a word a line. */
.note-view .book-row .book-text { flex: 1 1 14rem; min-width: 0; display: flex; gap: var(--sp-4); align-items: center; }
.note-view .book-shelf { display: grid; gap: var(--sp-4); margin-top: var(--sp-4); }
.note-view .book-row { display: flex; gap: var(--sp-5); align-items: center; justify-content: space-between; flex-wrap: wrap; border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: var(--sp-4) var(--sp-5); }
.note-view .book-row strong { display: block; font-size: var(--fs-lg); color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .book-row .book-meta { font-size: var(--fs-sm); color: var(--c-gold-59); font-style: italic; overflow-wrap: anywhere; }
.note-view .book-row .note-actions { margin-top: 0; margin-left: auto; flex: none; }
.note-view .book-log { margin-top: var(--sp-6); font-size: var(--fs-sm); color: var(--c-sand-44b); }
.note-view .book-log h3, .note-view .charter-card h3 { margin: var(--sp-5) 0 var(--sp-2); font-size: var(--fs-base); color: var(--c-gold-63); letter-spacing: 0.04em; text-transform: uppercase; }
.note-view .book-log ul, .note-view .charter-card ul { margin: 0; padding-left: 1.1rem; }
.note-view .charter-card .charter-line { margin: var(--sp-1) 0; font-size: var(--fs-base); color: var(--c-sand-44b); }
.note-view .charter-member { border-top: 1px solid var(--c-cream-91); padding: var(--sp-4) 0; display: grid; gap: var(--sp-1); }
.note-view .charter-member strong { font-size: var(--fs-lg); color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .charter-member .charter-title { font-style: italic; color: var(--c-umber-48b); }
.note-view .charter-member .charter-books { font-size: var(--fs-sm); color: var(--c-sand-44b); overflow-wrap: anywhere; }
.note-view .charter-member form { display: flex; gap: var(--sp-3); align-items: center; }
.note-view .charter-member form input { flex: 1; }
.note-view .charter-member form button { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-2) var(--sp-5); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.note-view .bay-name { display: flex; gap: var(--sp-3); align-items: center; margin: var(--sp-2) 0; }
.note-view .bay-name input { flex: 1; min-width: 0; }
.note-view .bay-name button { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-2) var(--sp-5); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
/* #1545: a locked Book's mark beside its title (a small padlock drawn in CSS; its words are its tooltip). */
.note-view .book-lock { display: inline-block; position: relative; width: 0.62em; height: 0.5em; margin: 0 0 0 0.5em; vertical-align: 0.05em; border-radius: 0.1em; background: var(--c-gold-63); cursor: help; }
.note-view .book-lock::before { content: ''; position: absolute; left: 0.11em; right: 0.11em; bottom: 100%; height: 0.3em; border: 0.085em solid var(--c-gold-63); border-bottom: 0; border-radius: 0.3em 0.3em 0 0; }
.note-view .book-lock:focus-visible { outline: 2px solid var(--c-gold-63); outline-offset: 3px; }
.note-view .book-page-edit h2 { margin-bottom: var(--sp-3); }
.note-view .book-page-edit form label { display: block; margin-top: var(--sp-3); }
`;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') node.className = value;
    else if (value != null) node.setAttribute(key, value);
  }
  if (text) node.textContent = text;
  return node;
}

function button(label, onClick, { primary = false, disabled = false, title = '', data = null } = {}) {
  const b = el('button', { type: 'button', className: primary ? 'is-primary' : '' }, label);
  // #904 (R60): an off button with a reason says it on a tap (js/ui/why-off.js), as note-view's do.
  // Every off button here has its reason (the Bookcase's Shelve a book: full, or no Book to shelve).
  if (disabled) markOff(b, title);
  else if (title) b.title = title;
  if (data) for (const [k, v] of Object.entries(data)) b.dataset[k] = v;
  b.addEventListener('click', onClick);
  return b;
}

function card(kicker, title, { wide = false, extra = '' } = {}) {
  ensureStyle();
  const c = el('div', { className: `note-card${wide ? ' book-card' : ''}${extra ? ` ${extra}` : ''}` });
  c.appendChild(el('div', { className: 'note-kicker' }, kicker));
  c.appendChild(el('h2', {}, title));
  return c;
}

/**
 * I428: the nine cover colours as a row of the Book's own icons (a radio group; arrow keys move). The
 * picked one is `value()`; `onPick(cover)` on each change.
 */
function coverPicker(selected = BOOK_COVER_DEFAULT, onPick = null) {
  let value = BOOK_COVERS.includes(selected) ? selected : BOOK_COVER_DEFAULT;
  const group = el('div', { className: 'book-covers', role: 'radiogroup', 'aria-label': BOOK_TEXT.coverLabel });
  const buttons = BOOK_COVERS.map((cover, i) => {
    const b = el('button', { type: 'button', role: 'radio', 'aria-label': BOOK_COVER_LABELS[cover], title: BOOK_COVER_LABELS[cover], 'data-book-cover': cover });
    b.appendChild(el('img', { src: bookIcon(cover), alt: '', width: '48', height: '24' }));
    b.addEventListener('click', () => set(cover));
    b.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = BOOK_COVERS[(i + step + BOOK_COVERS.length) % BOOK_COVERS.length];
      set(next);
      buttons[BOOK_COVERS.indexOf(next)].focus();
    });
    group.appendChild(b);
    return b;
  });
  function set(cover) {
    value = cover;
    buttons.forEach((b, i) => {
      const on = BOOK_COVERS[i] === value;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    onPick?.(value);
  }
  set(value);
  return { node: group, value: () => value };
}

/**
 * Bind written notes into a Book: pick them in page order, give it a title and a cover colour, Bind.
 * opts: { notes: [{ id, title }], max, onBind(ids, title, cover, pic) -> string (an error) | true, onClose }
 */
export function openBindView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const max = opts.max || BOOK_LIMITS.pages;
  const c = card(BOOK_TEXT.bindKicker, BOOK_TEXT.bindHead, { extra: 'book-bind' });
  c.appendChild(el('div', { className: 'note-byline' }, BOOK_TEXT.bindHint(max)));
  c.appendChild(el('div', { className: 'note-hint', 'data-book-snap-hint': '' }, BOOK_TEXT.snapEmbedHint));
  const picked = [];
  const list = el('div', { className: 'book-pick' });
  const title = el('input', { id: 'book-bind-title', type: 'text', maxlength: String(BOOK_LIMITS.title), autocomplete: 'off', spellcheck: 'true' });
  const rows = (opts.notes || []).map((n) => {
    const order = el('span', { className: 'book-order' }, '');
    const b = el('button', { type: 'button', 'aria-pressed': 'false', 'data-note': n.id });
    b.appendChild(order);
    b.appendChild(el('span', {}, n.title));
    b.addEventListener('click', () => {
      const at = picked.indexOf(n.id);
      if (at >= 0) picked.splice(at, 1);
      else if (picked.length < max) picked.push(n.id);
      for (const r of rows) {
        const i = picked.indexOf(r.id);
        r.b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
        r.order.textContent = i >= 0 ? `${i + 1}.` : '';
      }
      if (!String(title.value || '').trim() || title.dataset.auto === '1') {
        const first = (opts.notes || []).find((x) => x.id === picked[0]);
        title.value = first ? first.title.slice(0, BOOK_LIMITS.title) : '';
        title.dataset.auto = '1';
      }
    });
    list.appendChild(b);
    return { id: n.id, b, order };
  });
  c.appendChild(list);
  const form = el('form');
  form.appendChild(el('label', { for: 'book-bind-title' }, BOOK_TEXT.titleLabel));
  title.addEventListener('input', () => { title.dataset.auto = '0'; });
  form.appendChild(title);
  form.appendChild(el('label', {}, BOOK_TEXT.coverLabel));
  let pics = null;
  const covers = coverPicker(opts.cover, (cover) => pics?.setCover(cover));
  form.appendChild(covers.node);
  pics = coverPicturePicker({ cover: covers.value(), pic: opts.pic });
  form.appendChild(pics.node);
  const error = el('div', { className: 'note-reason', role: 'status' });
  form.appendChild(error);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button('Cancel', () => closeNoteView()));
  actions.appendChild(el('button', { type: 'submit', className: 'is-primary', 'data-book-bind': '' }, BOOK_TEXT.bindButton));
  form.appendChild(actions);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const out = opts.onBind ? opts.onBind([...picked], String(title.value || ''), covers.value(), pics.value()) : true;
    if (typeof out === 'string' && out) {
      error.textContent = out;
      return;
    }
    closeNoteView();
  });
  c.appendChild(form);
  return mountNoteView(c, { label: BOOK_TEXT.bindHead, onClose: opts.onClose });
}

/**
 * I428: change the cover of a Book you hold, its colour and the picture on it.
 * opts: { title, cover, pic, onPick(cover, pic) -> string (an error) | true, onClose }
 */
export function openCoverView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const c = card(`${BOOK_TEXT.kicker} · ${opts.title || ''}`, BOOK_TEXT.coverHead, { extra: 'book-cover-card' });
  c.appendChild(el('label', {}, BOOK_TEXT.coverLabel));
  let pics = null;
  const covers = coverPicker(opts.cover, (cover) => pics?.setCover(cover));
  c.appendChild(covers.node);
  pics = coverPicturePicker({ cover: covers.value(), pic: opts.pic });
  c.appendChild(pics.node);
  const error = el('div', { className: 'note-reason', role: 'status' });
  c.appendChild(error);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button('Cancel', () => closeNoteView()));
  actions.appendChild(button(BOOK_TEXT.coverButton, () => {
    const out = opts.onPick ? opts.onPick(covers.value(), pics.value()) : true;
    if (typeof out === 'string' && out) {
      error.textContent = out;
      return;
    }
    closeNoteView();
  }, { primary: true, data: { bookCoverDone: '' } }));
  c.appendChild(actions);
  return mountNoteView(c, { label: BOOK_TEXT.coverHead, onClose: opts.onClose });
}

/** The reader open now: its Book's key and leaf, while its window is up (#1545: the lock answers later). */
let reader = null;

/** The leaf a reader of Book `key` is open at, -1 when none is (#1545). */
export function bookReaderAt(key) {
  if (!reader?.view?.parentElement || reader.key !== String(key || '')) return -1;
  return reader.at;
}

/** Every node under `node` (the real DOM and the tests' alike). */
function nodes(node, out = []) {
  for (const kid of Array.from(node?.children || [])) {
    out.push(kid);
    nodes(kid, out);
  }
  return out;
}

/** #1545: the small padlock beside the title, its words its tooltip (and its label, for a screen reader and a tap). */
function lockMark(tip) {
  const mark = el('span', { className: 'book-lock', role: 'img', tabindex: '0', title: tip, 'aria-label': tip, 'data-book-lock': '' });
  mark.addEventListener('click', (event) => {
    event.stopPropagation?.();
    mark.focus?.();
  });
  return mark;
}

/**
 * Read a Book, leaf by leaf (js/books.js readerLeaves: the cover, then each page with its writer).
 * opts: { leaves, at, key, report: () => void | null, onClose,
 *         lock: '' | the lock mark's words (#1545, beside the title on every leaf),
 *         lockAction: { label, tooltip, onClick } | null (the cover only: its binder's Lock or Unlock),
 *         onEdit(at, title, body) -> Promise<true | string> (a leaf's `edit` { label, tooltip, enabled, reason, title, body }
 *         gives it an Edit that turns the page into a form in place; true once saved, else the error) }
 */
export function openBookReader(opts = {}) {
  const leaves = opts.leaves || [];
  if (!leaves.length) return null;
  ensureStyle();
  const at = Math.max(0, Math.min(leaves.length - 1, Math.floor(Number(opts.at) || 0)));
  const leaf = leaves[at];
  const go = (n) => openBookReader({ ...opts, at: n });
  const extra = [];
  if (at > 0) extra.push({ label: BOOK_TEXT.prev, onClick: () => go(at - 1) });
  if (leaf.edit && opts.onEdit) {
    extra.push({ label: leaf.edit.label || BOOK_TEXT.editVerb, onClick: () => (leaf.edit.enabled ? openBookPageEdit(opts, at) : null), disabled: !leaf.edit.enabled, title: leaf.edit.enabled ? leaf.edit.tooltip : leaf.edit.reason, mark: 'bookEdit' });
  }
  if (at === 0 && opts.lockAction) extra.push({ label: opts.lockAction.label, onClick: () => opts.lockAction.onClick(), title: opts.lockAction.tooltip, mark: 'bookLockToggle' });
  if (opts.report) extra.push({ label: BOOK_TEXT.report, onClick: () => opts.report() });
  if (at < leaves.length - 1) extra.push({ label: BOOK_TEXT.next, onClick: () => go(at + 1), primary: true });
  const view = openNoteView({
    kicker: leaf.kicker,
    title: leaf.title || BOOK_TEXT.kicker,
    body: leaf.body,
    byline: leaf.byline,
    extra,
    onClose: opts.onClose,
    snapHosts: opts.snapHosts,
    snapLoader: opts.snapLoader,
  });
  if (view) {
    view.dataset.bookLeaf = String(at);
    view.dataset.bookLeaves = String(leaves.length);
    if (opts.key) view.dataset.bookKey = String(opts.key);
    const all = nodes(view);
    // The buttons openNoteView made from `extra`, marked so a test (and QA) can find them.
    for (const x of extra) {
      if (!x.mark) continue;
      const b = all.find((n) => n.tagName?.toLowerCase?.() === 'button' && n.textContent === x.label);
      if (b) b.dataset[x.mark] = '';
    }
    // I428: the cover's picture, on the closed Book beside its title.
    const kicker = leaf.front ? all.find((n) => /\bnote-kicker\b/.test(n.className || '')) : null;
    kicker?.parentElement?.insertBefore?.(bookFront(leaf.front, { say: true }), kicker);
    if (opts.lock) all.find((n) => n.tagName?.toLowerCase?.() === 'h2')?.appendChild(lockMark(opts.lock));
    reader = { view, key: String(opts.key || ''), at };
    opts.onLeaf?.(at, view); // I588: the leaf on screen (js/book-readers.js)
  }
  return view;
}

/**
 * #1545: page `at` of a reader turned into a form in place: its title and words in fields (a note's
 * limits, js/books.js BOOK_LIMITS), Save and Cancel. Cancel goes back to the page as it was; Save asks
 * opts.onEdit, which answers true once the page is saved (it opens the reader again itself) or the
 * error, shown here with the fields kept.
 */
export function openBookPageEdit(opts = {}, at = 0) {
  if (typeof document === 'undefined') return null;
  const leaf = (opts.leaves || [])[at];
  if (!leaf?.edit) return null;
  const c = card(leaf.kicker, leaf.title || BOOK_TEXT.kicker, { extra: 'book-page-edit' });
  const form = el('form', { 'data-book-page-edit': String(at) });
  form.appendChild(el('label', { for: 'book-page-title' }, BOOK_TEXT.editTitle));
  const title = el('input', { id: 'book-page-title', type: 'text', maxlength: String(BOOK_LIMITS.pageTitle), autocomplete: 'off', spellcheck: 'true' });
  title.value = String(leaf.edit.title ?? '');
  form.appendChild(title);
  form.appendChild(el('label', { for: 'book-page-body' }, BOOK_TEXT.editBody));
  const body = el('textarea', { id: 'book-page-body', maxlength: String(BOOK_LIMITS.body), spellcheck: 'true' });
  body.value = String(leaf.edit.body ?? '');
  form.appendChild(body);
  const foot = el('div', { className: 'note-edit-foot' });
  foot.appendChild(el('div', { className: 'note-hint' }, BOOK_TEXT.snapEmbedHint));
  const count = el('div', { className: 'note-count' });
  const updateCount = () => { count.textContent = `${String(body.value || '').length} / ${BOOK_LIMITS.body}`; };
  body.addEventListener('input', updateCount);
  updateCount();
  foot.appendChild(count);
  form.appendChild(foot);
  const error = el('div', { className: 'note-reason', role: 'status' });
  form.appendChild(error);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button(BOOK_TEXT.editCancel, () => openBookReader({ ...opts, at }), { data: { bookEditCancel: '' } }));
  const save = el('button', { type: 'submit', className: 'is-primary', 'data-book-edit-save': '' }, BOOK_TEXT.editSave);
  actions.appendChild(save);
  form.appendChild(actions);
  let busy = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault?.();
    if (busy) return;
    busy = true;
    save.disabled = true;
    error.textContent = '';
    let out;
    try {
      out = opts.onEdit ? await opts.onEdit(at, String(title.value || ''), String(body.value || '')) : true;
    } catch {
      out = BOOK_TEXT.editFailed;
    }
    busy = false;
    save.disabled = false;
    if (typeof out === 'string' && out) error.textContent = out;
  });
  c.appendChild(form);
  const view = mountNoteView(c, { label: leaf.title || BOOK_TEXT.kicker, onClose: opts.onClose });
  if (view) {
    view.dataset.bookLeaf = String(at);
    if (opts.key) view.dataset.bookKey = String(opts.key);
    reader = null;
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => body.focus?.());
  }
  return view;
}

/**
 * Pick one Book from the pack (to shelve). opts: { books: [{ copy, title, cover }], onPick(copy), onClose }
 */
export function openBookPicker(opts = {}) {
  if (typeof document === 'undefined') return null;
  const c = card(HALL_BOOKS_TEXT.bookcase, HALL_BOOKS_TEXT.shelve);
  const list = el('div', { className: 'note-list' });
  for (const b of opts.books || []) {
    const pick = button(b.title, () => {
      closeNoteView({ silent: true });
      opts.onPick?.(b.copy);
    }, { data: { bookCopy: String(b.copy) } });
    // I428: each Book in its own cover.
    pick.prepend(el('img', { className: 'book-icon', src: bookIcon(b.cover), alt: '', width: '48', height: '24' }));
    list.appendChild(pick);
  }
  c.appendChild(list);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button('Cancel', () => closeNoteView()));
  c.appendChild(actions);
  return mountNoteView(c, { label: HALL_BOOKS_TEXT.shelve, onClose: opts.onClose });
}

/**
 * The Bookcase: its Books (title, author line, pages) with Read and Take out, Shelve a book, and the
 * log of who shelved and took out what.
 * opts: { title, rows: js/group-hall-books.js libraryRows, shelveEnabled, shelveReason, note,
 *         onRead(key), onTake(key), onShelve(), onClose }
 * Lane library408 (a Library bay): `kind` names what it is in the line under the title (default
 * Bookcase), and `rename` { value, max, label, save, onSave(name) } gives an officer a field to name it.
 */
export function openBookcaseView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const rows = opts.rows || { books: [], log: [], capacity: 0 };
  const c = card(opts.title || HALL_BOOKS_TEXT.bookcase, `${opts.kind || HALL_BOOKS_TEXT.bookcase} · ${rows.books.length}/${rows.capacity || rows.books.length}`, { wide: true, extra: 'bookcase-card' });
  if (opts.readOnly) {
    c.appendChild(el('div', { className: 'note-byline', 'data-book-readonly': '' }, 'Open House: visitors may browse and read books here.'));
  } else {
    const head = el('div', { className: 'note-actions' });
    head.style.justifyContent = 'flex-start';
    head.appendChild(button(HALL_BOOKS_TEXT.shelve, () => opts.onShelve?.(), { primary: true, disabled: !opts.shelveEnabled, title: opts.shelveReason || '', data: { bookShelve: '' } }));
    c.appendChild(head);
  }
  if (opts.rename?.onSave) {
    const r = opts.rename;
    const form = el('form', { className: 'bay-name', 'data-bay-name': '' });
    const input = el('input', { type: 'text', maxlength: String(r.max || 24), autocomplete: 'off', 'aria-label': r.label || '', placeholder: r.label || '' });
    input.value = r.value || '';
    form.appendChild(input);
    form.appendChild(el('button', { type: 'submit', 'data-bay-name-save': '' }, r.save || 'Save'));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      r.onSave(input.value);
    });
    c.appendChild(form);
  }
  if (opts.note) c.appendChild(el('div', { className: 'note-reason', role: 'status' }, opts.note));
  if (!rows.books.length) c.appendChild(el('div', { className: 'note-byline' }, HALL_BOOKS_TEXT.empty));
  const shelf = el('div', { className: 'book-shelf' });
  for (const b of rows.books) {
    const row = el('div', { className: 'book-row', 'data-book-key': b.key });
    // I428: each Book with its own cover.
    const text = el('div', { className: 'book-text' });
    // With a picture, its front in place of the lying Book.
    text.appendChild(b.pic ? bookFront(b, { small: true, say: true }) : el('img', { className: 'book-icon', src: bookIcon(b.cover), alt: '', width: '48', height: '24', 'data-book-cover': b.cover || BOOK_COVER_DEFAULT }));
    const words = el('div');
    words.appendChild(el('strong', {}, b.title));
    words.appendChild(el('div', { className: 'book-meta' }, [b.by ? BOOK_TEXT.by(b.by) : '', HALL_BOOKS_TEXT.pages(b.pages)].filter(Boolean).join(' · ')));
    text.appendChild(words);
    row.appendChild(text);
    const actions = el('div', { className: 'note-actions' });
    actions.appendChild(button(BOOK_TEXT.readVerb, () => opts.onRead?.(b.key), { data: { bookRead: b.key } }));
    if (!opts.readOnly && opts.onTake) {
      actions.appendChild(button(HALL_BOOKS_TEXT.takeOut, () => opts.onTake?.(b.key), { data: { bookTake: b.key } }));
    }
    row.appendChild(actions);
    shelf.appendChild(row);
  }
  c.appendChild(shelf);
  if (rows.log.length) {
    const log = el('div', { className: 'book-log' });
    log.appendChild(el('h3', {}, HALL_BOOKS_TEXT.logHead));
    const ul = el('ul');
    for (const line of rows.log) ul.appendChild(el('li', {}, line));
    log.appendChild(ul);
    c.appendChild(log);
  }
  const close = el('div', { className: 'note-actions' });
  close.appendChild(button('Close', () => closeNoteView()));
  c.appendChild(close);
  return mountNoteView(c, { label: HALL_BOOKS_TEXT.bookcase, onClose: opts.onClose });
}

/**
 * The charter wall: the group's name, who founded it and when, when the hall was built, its finished
 * upgrades, and each member with their title and the Books they wrote. An administrator gives titles.
 * opts: { rows: js/group-hall-books.js charterRows, note, onTitle(memberId, title) -> Promise, onClose }
 */
export function openCharterView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const r = opts.rows || { name: '', members: [], upgrades: [] };
  const c = card(HALL_BOOKS_TEXT.charter, r.name || HALL_BOOKS_TEXT.charter, { wide: true, extra: 'charter-card' });
  if (r.founded) c.appendChild(el('div', { className: 'charter-line' }, r.founded));
  if (r.built) c.appendChild(el('div', { className: 'charter-line' }, r.built));
  if (r.requests) c.appendChild(el('div', { className: 'charter-line', 'data-charter-requests': '' }, r.requests));
  if (opts.note) c.appendChild(el('div', { className: 'note-reason', role: 'status' }, opts.note));
  c.appendChild(el('h3', {}, HALL_BOOKS_TEXT.upgradesHead));
  if (r.upgrades.length) {
    const ul = el('ul');
    for (const u of r.upgrades) ul.appendChild(el('li', {}, u));
    c.appendChild(ul);
  } else {
    c.appendChild(el('div', { className: 'charter-line' }, HALL_BOOKS_TEXT.noUpgrades));
  }
  c.appendChild(el('h3', {}, HALL_BOOKS_TEXT.membersHead));
  for (const m of r.members) {
    const row = el('div', { className: 'charter-member', 'data-member': String(m.id) });
    row.appendChild(el('strong', {}, m.admin ? `${m.name} · ${HALL_BOOKS_TEXT.admin}` : m.name));
    row.appendChild(el('span', { className: 'charter-title' }, m.title || HALL_BOOKS_TEXT.noTitle));
    row.appendChild(el('span', { className: 'charter-books' }, m.books.length ? `${HALL_BOOKS_TEXT.wrote}: ${m.books.join(', ')}` : HALL_BOOKS_TEXT.noBooks));
    if (r.admin && opts.onTitle) {
      const form = el('form');
      const input = el('input', { type: 'text', maxlength: String(CHARTER_TITLE_MAX), autocomplete: 'off', 'aria-label': `${HALL_BOOKS_TEXT.giveTitle}: ${m.name}`, placeholder: HALL_BOOKS_TEXT.giveTitle });
      input.value = m.title;
      form.appendChild(input);
      form.appendChild(el('button', { type: 'submit', 'data-title-save': String(m.id) }, HALL_BOOKS_TEXT.titleSave));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        opts.onTitle(m.id, input.value);
      });
      row.appendChild(form);
    }
    c.appendChild(row);
  }
  const close = el('div', { className: 'note-actions' });
  close.appendChild(button('Close', () => closeNoteView()));
  c.appendChild(close);
  return mountNoteView(c, { label: HALL_BOOKS_TEXT.charter, onClose: opts.onClose });
}
