/**
 * The note_view and notice-board windows (DOM only, no game state): the
 * original client opened a paper note card for `note_view` (read, or edit with
 * a 150-character title and 1,000-character body) and a cork board for
 * `notice_board_start` / `notice_board_status` (read or take each pinned note,
 * capacity shown). Used by js/features/street-furniture-feature.js.
 *
 * Multiplayer (js/features/boards-mp-feature.js): a pin names who wrote it, as
 * the source's board listed each note's last editor (bag_notice_board.js
 * 203-210), and openReportView asks why a player reports a note.
 *
 * The window uses the shared `.glitch-modal` shell, so engine.busy() and the
 * pack-safe layout treat it like every other panel.
 */

import { markOff } from './ui/why-off.js?v=98613a13';
import { SNAP_TEXT, appendSnapRichText, bindSnapCardClicks } from './snap-links.js?v=c4348ddc';

const STYLE_ID = 'note-view-style';
const CSS = `
.note-view .note-card { background: var(--surface-card); border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); box-shadow: var(--shadow-4), inset 0 0 0 6px var(--c-cream-99); width: min(440px, 92vw); max-height: min(76vh, 620px); overflow: auto; padding: var(--sp-8) var(--sp-9) var(--sp-7); position: relative; }
.note-view .note-frame { position: relative; transform: rotate(-0.6deg); }
.note-view .note-frame::before { content: ''; position: absolute; z-index: var(--z-raised); top: -7px; left: calc(50% - 9px); width: 18px; height: 18px; background: url('assets/ui/notice-board/pin-red.webp') center / contain no-repeat; }
/* I1111: a note is the board's own paper (Tiny Speck's NoticeBoardDialog art, CC0). */
.note-view .note-card[data-note-paper] { background: var(--c-white) url('assets/ui/notice-board/paper.webp') center top / 300px 211px; border-color: var(--c-grey-84); border-radius: var(--radius-xs); box-shadow: var(--shadow-4); }
.note-view .note-kicker { font-size: var(--fs-sm); letter-spacing: 0.08em; text-transform: uppercase; color: var(--c-gold-63); }
.note-view h2 { margin: var(--sp-1) 0 var(--sp-4); font-size: var(--fs-2xl); color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .note-body { white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--fs-lg); line-height: var(--lh-loose); color: var(--c-sand-33); min-height: 3.2rem; background-image: repeating-linear-gradient(transparent, transparent 1.45rem, var(--c-cream-91) 1.45rem, var(--c-cream-91) 1.5rem); padding-bottom: 0.3rem; }
.note-view .note-byline { margin-top: 0.55rem; font-size: var(--fs-sm); color: var(--c-gold-59); font-style: italic; }
.note-view .note-marker { display: inline-block; margin: var(--sp-2) 0 var(--sp-1); padding: var(--sp-1) var(--sp-4); border: 1px dashed var(--c-gold-70b); border-radius: var(--radius-pill); background: var(--c-yellow-98); color: var(--c-umber-48b); font-size: var(--fs-xs); font-weight: 700; letter-spacing: 0.02em; }
.note-view .board-pin .note-marker { margin: 0; align-self: flex-start; font-size: var(--fs-2xs); padding: 0.05rem var(--sp-3); }
.note-view .note-reason { margin-top: var(--sp-3); font-size: var(--fs-sm); color: var(--c-red-53c); }
.note-view .note-actions { display: flex; gap: var(--sp-4); justify-content: flex-end; flex-wrap: wrap; margin-top: 0.8rem; }
.note-view .note-actions button { font: inherit; font-size: var(--fs-base); border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-3) var(--sp-7); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.note-view .note-actions button.is-primary { background: var(--surface-moss); border-color: var(--c-lime-77b); font-weight: 700; }
.note-view .note-actions button:is(:disabled, [aria-disabled="true"]) { opacity: 0.5; cursor: default; }
/* #1589: a window's own buttons (its last row, Close among them) stay in sight under a long text, pinned to the
   card's foot while the words scroll under them, as Glitch's NoteDialog kept Done under a fixed text box
   (NoteDialog.as 160-161). The row reaches into the card's bottom padding so no words show below it. */
.note-view .note-card > .note-actions:last-child, .note-view .note-card > form:last-child > .note-actions:last-child { position: sticky; bottom: calc(-1 * var(--sp-7)); z-index: var(--z-raised); margin-bottom: calc(-1 * var(--sp-7)); padding: var(--sp-2) 0 var(--sp-7); background: var(--surface-card); }
.note-view .note-card > .note-actions:last-child::before, .note-view .note-card > form:last-child > .note-actions:last-child::before { content: ''; position: absolute; left: 0; right: 0; bottom: 100%; height: 0.8rem; background: linear-gradient(color-mix(in srgb, var(--surface-card) 0%, transparent), var(--surface-card)); pointer-events: none; }
.note-view input, .note-view textarea { font: inherit; width: 100%; box-sizing: border-box; border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-card); padding: 0.45rem 0.55rem; color: var(--c-sand-33); }
.note-view textarea { min-height: 9rem; resize: vertical; line-height: var(--lh-loose); }
.note-view label { display: block; font-size: var(--fs-sm); color: var(--c-gold-59); margin: 0.45rem 0 0.2rem; }
.note-view [data-note-report] :is(select, .combo) { width: 100%; max-width: none; margin: 0.25rem 0 0.6rem; }
.note-view [data-note-report] select { font: inherit; box-sizing: border-box; padding: 0.45rem 0.55rem; border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-card); color: var(--c-sand-33); }
.note-view .note-urgent { margin: 0 0 0.6rem; padding: var(--sp-3) var(--sp-4); border: 1px solid var(--c-red-81); border-radius: var(--radius-sm); background: color-mix(in srgb, var(--c-red-90) 45%, var(--surface-card)); color: var(--c-red-45); font-size: var(--fs-sm); line-height: var(--lh-loose); }
.note-view label.note-check { display: flex; align-items: flex-start; gap: var(--sp-3); margin: 0.65rem 0 0; font-size: var(--fs-base); color: var(--c-sand-33); line-height: var(--lh-loose); cursor: pointer; }
.note-view label.note-check input { flex: none; width: 1rem; height: 1rem; margin: 0.2rem 0 0; padding: 0; accent-color: var(--c-sand-33); }
.note-view .note-notice { margin-top: 0.65rem; padding: var(--sp-3) var(--sp-4); border-radius: var(--radius-sm); background: var(--surface-parchment); color: var(--c-sand-33); font-size: var(--fs-sm); line-height: var(--lh-loose); }
.note-view .note-count { font-size: var(--fs-sm); color: var(--c-gold-69); text-align: right; }
.note-view .note-edit-foot { display: flex; justify-content: space-between; align-items: baseline; gap: var(--sp-3); flex-wrap: wrap; margin-top: 0.25rem; }
.note-view .note-hint { font-size: var(--fs-sm); color: var(--c-gold-59); }
.note-view .note-snap-card { display: flex; align-items: center; gap: var(--sp-4); width: 100%; max-width: 100%; box-sizing: border-box; margin: 0.55rem 0; padding: var(--sp-3); border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); color: var(--c-sand-33); text-decoration: none; white-space: normal; line-height: var(--lh-tight); cursor: pointer; }
.note-view .note-snap-card:hover { border-color: var(--c-lime-77b); }
.note-view .note-snap-card:focus-visible { outline: 2px solid var(--c-gold-63); outline-offset: 1px; }
.note-view .note-snap-card .chat-snap-card-pic { flex: none; display: block; width: 6.5rem; height: 4.25rem; border-radius: var(--radius-xs, 4px); background: var(--c-cream-91); overflow: hidden; }
.note-view .note-snap-card .chat-snap-card-img { display: block; width: 100%; height: 100%; object-fit: cover; }
.note-view .note-snap-card .chat-snap-card-words { min-width: 0; display: flex; flex-direction: column; gap: var(--sp-1); }
.note-view .note-snap-card .chat-snap-card-caption { font-size: var(--fs-base); font-weight: 700; color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .note-snap-card .chat-snap-card-meta { font-size: var(--fs-sm); color: var(--c-gold-59); }
.note-view .note-snap-card[data-snap-state="gone"] { border-style: dashed; background: color-mix(in srgb, var(--surface-card) 65%, transparent); cursor: default; }
.note-view .note-snap-card[data-snap-state="gone"]:hover { border-color: var(--c-gold-87b); }
.note-view .note-snap-card[data-snap-state="gone"] .chat-snap-card-caption { font-weight: 400; color: var(--c-gold-59); font-style: italic; }
.note-view .board-card { position: relative; width: min(600px, 94vw); max-height: min(78vh, 640px); box-sizing: border-box; padding: 22px; display: flex; border-radius: var(--radius-xs); box-shadow: var(--shadow-4);
  background: url('assets/ui/notice-board/frame.webp') 0 0 / 507px 22px repeat-x, url('assets/ui/notice-board/frame.webp') 0 100% / 507px 22px repeat-x, url('assets/ui/notice-board/frame-side.webp') 0 0 / 22px 507px repeat-y, url('assets/ui/notice-board/frame-side.webp') 100% 0 / 22px 507px repeat-y, url('assets/ui/notice-board/cork.webp') 0 0 / 178px 178px; }
/* The cork scrolls inside the frame, which stays round it. */
.note-view .board-cork { flex: 1; min-width: 0; overflow: auto; padding: 0 14px 14px; box-shadow: inset 0 2px 8px color-mix(in srgb, var(--c-black) 35%, transparent); }
.note-view .board-head { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-4); margin: 0 -4px var(--sp-4); padding: 15px 24px 16px; background: url('assets/ui/notice-board/title.webp') center / 100% 100% no-repeat; }
.note-view .board-head h2 { margin: 0; font-size: var(--fs-lg); }
.note-view .note-card[data-note-paper] > .note-actions:last-child, .note-view .note-card[data-note-paper] > form:last-child > .note-actions:last-child { background: var(--c-white); }
.note-view .note-card[data-note-paper] > .note-actions:last-child::before, .note-view .note-card[data-note-paper] > form:last-child > .note-actions:last-child::before { background: linear-gradient(transparent, var(--c-white)); }
/* #1589: the board's head (Add a note, Close) stays at the top of a long board. */
.note-view .board-head { position: sticky; top: 0; z-index: var(--z-raised); }
@media (max-width: 480px) {
  .note-view .board-cork { padding: 0 8px 10px; }
  .note-view .board-head { padding: 12px 14px 13px; gap: var(--sp-2); }
  .note-view .board-head h2 { font-size: var(--fs-base); }
  .note-view .board-head .note-actions { flex-wrap: nowrap; gap: var(--sp-2); }
  .note-view .board-head .note-actions button { padding: var(--sp-2) var(--sp-4); font-size: var(--fs-sm); white-space: nowrap; }
}
.note-view .board-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--sp-5); }
.note-view .board-pin { position: relative; background: var(--c-white) url('assets/ui/notice-board/paper.webp') center / 300px 211px; box-shadow: 0 4px 10px color-mix(in srgb, var(--c-black) 25%, transparent); padding: 26px var(--sp-5) var(--sp-4); display: flex; flex-direction: column; gap: 0.3rem; min-height: 120px; }
.note-view .board-pin::before { content: ''; position: absolute; top: 4px; left: calc(50% - 9px); width: 18px; height: 19px; background: url('assets/ui/notice-board/pin-red.webp') center / contain no-repeat; }
.note-view .board-pin:nth-child(4n+2)::before { background-image: url('assets/ui/notice-board/pin-green.webp'); }
.note-view .board-pin:nth-child(4n+3)::before { background-image: url('assets/ui/notice-board/pin-blue.webp'); }
.note-view .board-pin:nth-child(4n)::before { background-image: url('assets/ui/notice-board/pin-yellow.webp'); }
.note-view .board-pin:nth-child(odd) { transform: rotate(-1.4deg); }
.note-view .board-pin:nth-child(even) { transform: rotate(1.1deg); }
.note-view .board-pin strong { font-size: var(--fs-base); color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .board-pin p { margin: 0; font-size: var(--fs-sm); color: var(--c-sand-44b); flex: 1; overflow-wrap: anywhere; }
.note-view .board-pin .board-by { font-size: var(--fs-2xs); color: var(--c-gold-59); font-style: italic; overflow-wrap: anywhere; }
.note-view .board-pin .note-actions { margin-top: 0.2rem; justify-content: flex-start; gap: 0.3rem; }
.note-view .board-pin .note-actions button { padding: 0.2rem 0.55rem; font-size: var(--fs-sm); }
.note-view .board-empty { background: color-mix(in srgb, var(--surface-card) 90%, transparent); border-radius: var(--radius-sm); padding: 0.8rem; font-size: var(--fs-base); color: var(--c-sand-44b); }
.note-view .note-list { display: grid; gap: var(--sp-3); margin-top: var(--sp-3); }
.note-view .note-list button { text-align: left; font: inherit; font-size: var(--fs-base); border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: 0.45rem var(--sp-5); cursor: pointer; overflow-wrap: anywhere; }
`;

let wrap = null;
let keyHandler = null;
let onCloseCb = null;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function host() {
  return document.getElementById('mail-panel')?.parentElement || document.body;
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

function button(label, onClick, { primary = false, disabled = false, title = '' } = {}) {
  const b = el('button', { type: 'button', className: primary ? 'is-primary' : '' }, label);
  // #904 (R60): an off button with a reason says it on a tap (the title showed only on hover).
  if (disabled && title) markOff(b, title);
  else {
    b.disabled = Boolean(disabled);
    if (title) b.title = title;
  }
  b.addEventListener('click', onClick);
  return b;
}

function mount(card, { label = 'Note', onClose } = {}) {
  closeNoteView({ silent: true });
  ensureStyle();
  wrap = el('div', { className: 'glitch-modal note-view', role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
  // The card scrolls, so its pin sits on a frame around it, where the card's overflow can't clip it.
  if (card.classList?.contains('note-card')) {
    const frame = el('div', { className: 'note-frame' });
    frame.appendChild(card);
    wrap.appendChild(frame);
  } else {
    wrap.appendChild(card);
  }
  wrap.addEventListener('click', (event) => {
    if (event.target === wrap) closeNoteView();
  });
  bindSnapCardClicks(card);
  keyHandler = (event) => {
    if (event.key === 'Escape') {
      // Let an open Snap viewer lightbox handle Escape first before closing the note/book underneath.
      if (document.querySelector?.('[data-chat-snap-viewer]')) return;
      event.preventDefault();
      event.stopPropagation();
      closeNoteView();
    }
  };
  document.addEventListener('keydown', keyHandler, true);
  onCloseCb = onClose || null;
  host().appendChild(wrap);
  return wrap;
}

/**
 * Another window in the note card's look and shell (js/book-view.js: a Book's binding, a Bookcase,
 * a charter wall): one at a time with the notes' own, Escape and a click outside close it.
 * #1694: a card that comes without a Close or Cancel gets a Close row at its foot, which the CSS above
 * keeps in sight (#1589). It hangs on the card itself, so what the window redraws inside leaves it alone.
 */
export function mountNoteView(card, opts = {}) {
  if (typeof document === 'undefined') return null;
  if (!hasWayOut(card)) {
    const actions = el('div', { className: 'note-actions', 'data-note-close-row': '' });
    actions.appendChild(button('Close', () => closeNoteView()));
    card.appendChild(actions);
  }
  return mount(card, opts);
}

/** Whether a card shows a Close or Cancel button of its own. A hidden part (a tab not picked) does not count. */
function hasWayOut(node) {
  if (!node || node.hidden) return false;
  if (String(node.tagName || '').toUpperCase() === 'BUTTON') return /^(Close|Cancel)$/.test(String(node.textContent || '').trim());
  return Array.from(node.children || []).some(hasWayOut);
}

export function noteViewOpen() {
  return Boolean(wrap?.parentElement);
}

export function closeNoteView({ silent = false } = {}) {
  if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
  keyHandler = null;
  if (wrap?.parentElement) wrap.parentElement.removeChild(wrap);
  wrap = null;
  const cb = onCloseCb;
  onCloseCb = null;
  if (!silent && cb) cb();
}

/**
 * Read a note, or write on it.
 * opts: { kicker, title, body, byline, reason, editable, startEdit, about: { label, text } (in the title's place: only the
 *         body is written), bodyLabel, hint, saveLabel,
 *         maxTitle, maxBody, onSave(title, body) -> string|true, extra: [{ label, onClick, primary, disabled, title }], onClose }
 */
export function openNoteView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const card = el('div', { className: 'note-card', 'data-note-paper': '' });
  const render = (editing) => {
    card.innerHTML = '';
    card.appendChild(el('div', { className: 'note-kicker' }, opts.kicker || 'Note'));
    if (!editing) {
      // Remake text (street-furniture.js isRemakeNote): said so on the note itself (G175).
      if (opts.marker) card.appendChild(el('div', { className: 'note-marker', 'data-remake': '1' }, opts.marker));
      card.appendChild(el('h2', {}, opts.title || 'A note!'));
      const bodyEl = el('div', { className: 'note-body' });
      const snapOpts = { doc: document };
      if (opts.snapHosts) snapOpts.hosts = opts.snapHosts;
      if (opts.snapLoader) snapOpts.loader = opts.snapLoader;
      appendSnapRichText(bodyEl, opts.body || '', snapOpts);
      card.appendChild(bodyEl);
      if (opts.byline) card.appendChild(el('div', { className: 'note-byline' }, opts.byline));
      if (opts.reason) card.appendChild(el('div', { className: 'note-reason' }, opts.reason));
      const actions = el('div', { className: 'note-actions' });
      for (const extra of opts.extra || []) actions.appendChild(button(extra.label, extra.onClick, extra));
      if (opts.editable) actions.appendChild(button('Write on it', () => render(true)));
      actions.appendChild(button('Close', () => closeNoteView(), { primary: !opts.editable }));
      card.appendChild(actions);
      return;
    }
    const form = el('form');
    // I803: a Teleportation Script's note has no title: where it goes stands there.
    if (opts.about) {
      form.appendChild(el('div', { className: 'note-hint' }, opts.about.label));
      form.appendChild(el('h2', {}, opts.about.text));
    } else form.appendChild(el('label', { for: 'note-view-title' }, 'Title'));
    const title = el('input', { id: 'note-view-title', type: 'text', maxlength: String(opts.maxTitle || 150), autocomplete: 'off', spellcheck: 'true' });
    title.value = opts.editTitle ?? (opts.title === 'A note!' ? '' : opts.title || '');
    if (!opts.about) form.appendChild(title);
    form.appendChild(el('label', { for: 'note-view-body' }, opts.bodyLabel || 'What it says'));
    const body = el('textarea', { id: 'note-view-body', maxlength: String(opts.maxBody || 1000), spellcheck: 'true' });
    body.value = opts.editBody ?? opts.body ?? '';
    form.appendChild(body);
    const foot = el('div', { className: 'note-edit-foot' });
    foot.appendChild(el('div', opts.hint ? { className: 'note-hint' } : { className: 'note-hint', 'data-snap-embed-hint': '' }, opts.hint || SNAP_TEXT.embedHint));
    const count = el('div', { className: 'note-count' });
    const updateCount = () => { count.textContent = `${body.value.length} / ${opts.maxBody || 1000}`; };
    body.addEventListener('input', updateCount);
    updateCount();
    foot.appendChild(count);
    form.appendChild(foot);
    const error = el('div', { className: 'note-reason' });
    form.appendChild(error);
    const actions = el('div', { className: 'note-actions' });
    actions.appendChild(button('Cancel', () => (opts.startEdit ? closeNoteView() : render(false))));
    const save = el('button', { type: 'submit', className: 'is-primary' }, opts.saveLabel || 'Save');
    actions.appendChild(save);
    form.appendChild(actions);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const out = opts.onSave ? opts.onSave(title.value, body.value) : true;
      if (typeof out === 'string' && out) {
        error.textContent = out;
        return;
      }
      closeNoteView();
    });
    card.appendChild(form);
    requestAnimationFrame(() => (opts.startEdit && !opts.about && !title.value ? title : body).focus());
  };
  mount(card, { label: opts.title || 'Note', onClose: opts.onClose });
  render(Boolean(opts.startEdit));
  return wrap;
}

/**
 * The notice board: pinned notes with Read / Take, plus Add a note.
 * opts: { title, count, capacity, pins: [{ id, title, preview, marker?, by? }], addLabel,
 *         addEnabled, addReason, onRead(id), onTake(id), onAdd(), onClose }
 */
export function openBoardView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const card = el('div', { className: 'board-card' });
  const head = el('div', { className: 'board-head' });
  head.appendChild(el('h2', {}, `${opts.title || 'Notice Board'} · ${opts.count ?? (opts.pins || []).length}/${opts.capacity || 10}`));
  const headActions = el('div', { className: 'note-actions' });
  headActions.style.marginTop = '0';
  headActions.appendChild(button(opts.addLabel || 'Add a note', () => opts.onAdd?.(), { primary: true, disabled: !opts.addEnabled, title: opts.addReason || '' }));
  headActions.appendChild(button('Close', () => closeNoteView()));
  head.appendChild(headActions);
  const cork = el('div', { className: 'board-cork' });
  card.appendChild(cork);
  cork.appendChild(head);
  if (!opts.addEnabled && opts.addReason) {
    const why = el('div', { className: 'board-empty' }, opts.addReason);
    why.style.marginBottom = '0.6rem';
    why.style.padding = '0.45rem 0.7rem';
    cork.appendChild(why);
  }
  const pins = opts.pins || [];
  if (!pins.length) {
    cork.appendChild(el('div', { className: 'board-empty' }, 'Nothing pinned here yet. A good board is a hungry board.'));
  } else {
    const grid = el('div', { className: 'board-grid' });
    for (const pin of pins) {
      const box = el('div', { className: 'board-pin' });
      if (pin.marker) box.appendChild(el('span', { className: 'note-marker', 'data-remake': '1' }, pin.marker));
      box.appendChild(el('strong', {}, pin.title));
      box.appendChild(el('p', {}, pin.preview));
      if (pin.by) box.appendChild(el('span', { className: 'board-by' }, pin.by));
      const actions = el('div', { className: 'note-actions' });
      actions.appendChild(button('Read', () => opts.onRead?.(pin.id)));
      actions.appendChild(button('Take', () => opts.onTake?.(pin.id)));
      box.appendChild(actions);
      grid.appendChild(box);
    }
    cork.appendChild(grid);
  }
  mount(card, { label: opts.title || 'Notice Board', onClose: opts.onClose });
  return wrap;
}

/** Choose one carried note ({ id, title }) for posting or reading. */
export function openNotePicker(opts = {}) {
  if (typeof document === 'undefined') return null;
  const card = el('div', { className: 'note-card' });
  card.appendChild(el('div', { className: 'note-kicker' }, opts.kicker || 'Your notes'));
  card.appendChild(el('h2', {}, opts.title || 'Which note?'));
  const list = el('div', { className: 'note-list' });
  for (const row of opts.notes || []) {
    list.appendChild(button(row.title, () => {
      closeNoteView({ silent: true });
      opts.onPick?.(row.id);
    }));
  }
  card.appendChild(list);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button('Cancel', () => closeNoteView()));
  card.appendChild(actions);
  mount(card, { label: opts.title || 'Your notes', onClose: opts.onClose });
  return wrap;
}

/**
 * Report a note (multiplayer): why, in the player's words (optional), then Send.
 * opts: { kicker, title, label, hint, send, maxWhy, armMs?, onSend(why) -> Promise<{ ok, text }>, onBack? }
 * Send waits REPORT_ARM_MS before it can be pressed (report #643: a report sent by a second tap landing on
 * Send as the window opened), so a report always takes a deliberate press.
 */
export const REPORT_ARM_MS = 1000;
export function openReportView(opts = {}) {
  if (typeof document === 'undefined') return null;
  const card = el('div', { className: 'note-card', 'data-note-report': '' });
  card.appendChild(el('div', { className: 'note-kicker' }, opts.kicker || 'Notice Board'));
  card.appendChild(el('h2', {}, opts.title || 'Report this note?'));
  const form = el('form');
  let catSelect = null;
  let urgentBox = null;
  if (Array.isArray(opts.categories) && opts.categories.length) {
    form.appendChild(el('label', { for: 'note-report-cat' }, opts.categoryLabel || 'Reason'));
    catSelect = el('select', { id: 'note-report-cat' });
    for (const c of opts.categories) {
      catSelect.appendChild(el('option', { value: c.value }, c.label));
    }
    form.appendChild(catSelect);
    if (opts.urgentHelp) {
      urgentBox = el('div', { className: 'note-urgent', hidden: true }, opts.urgentHelp);
      form.appendChild(urgentBox);
      catSelect.addEventListener('change', () => {
        const sel = opts.categories.find((c) => c.value === catSelect.value);
        urgentBox.hidden = !(sel && sel.urgent);
      });
    }
  }
  form.appendChild(el('label', { for: 'note-report-why' }, opts.label || 'Why?'));
  const why = el('textarea', { id: 'note-report-why', maxlength: String(opts.maxWhy || 500), spellcheck: 'true' });
  form.appendChild(why);
  let blockCheck = null;
  if (opts.alsoBlockLabel) {
    blockCheck = el('input', { type: 'checkbox', id: 'note-report-block' });
    if (opts.alsoBlockDefault) blockCheck.checked = true;
    const blockLbl = el('label', { for: 'note-report-block', className: 'note-check' });
    blockLbl.appendChild(blockCheck);
    blockLbl.appendChild(document.createTextNode(opts.alsoBlockLabel));
    form.appendChild(blockLbl);
  }
  // What goes with the report, in a box of its own above the buttons: the player reads it before sending.
  if (opts.hint) form.appendChild(el('div', { className: 'note-notice', 'data-report-notice': '' }, opts.hint));
  const status = el('div', { className: 'note-reason', role: 'status' });
  form.appendChild(status);
  const actions = el('div', { className: 'note-actions' });
  actions.appendChild(button('Cancel', () => (opts.onBack ? opts.onBack() : closeNoteView())));
  const send = el('button', { type: 'submit', className: 'is-primary', disabled: true, 'data-report-arming': '' }, opts.send || 'Send');
  actions.appendChild(send);
  form.appendChild(actions);
  let armed = false;
  setTimeout(() => {
    armed = true;
    send.disabled = false;
    send.removeAttribute('data-report-arming');
  }, Number.isFinite(opts.armMs) ? Math.max(0, opts.armMs) : REPORT_ARM_MS);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!armed) return;
    send.disabled = true;
    status.textContent = '';
    const extra = (catSelect || blockCheck) ? { category: catSelect ? catSelect.value : 'general', alsoBlock: Boolean(blockCheck && blockCheck.checked) } : null;
    const out = await Promise.resolve(opts.onSend ? (extra ? opts.onSend(why.value, extra) : opts.onSend(why.value)) : { ok: true });
    send.disabled = false;
    if (out && out.ok === false) {
      status.textContent = out.text || '';
      return;
    }
    closeNoteView();
  });
  card.appendChild(form);
  mount(card, { label: opts.title || 'Report', onClose: opts.onClose });
  requestAnimationFrame(() => why.focus());
  return wrap;
}
