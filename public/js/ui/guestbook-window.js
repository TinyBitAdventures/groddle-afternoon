/**
 * A guestbook as the player meets it, whoever's it is (I414): the open book on its stand, and the window
 * with the line to sign and everyone's lines. The Group Hall's (features/hall-guestbook-feature.js) and a Tower's
 * (features/tower-guestbook-feature.js) both open this one. Its words are js/hall-guestbook.js; the site settles who
 * may read, sign and remove (groddle-afternoon-site src/GuestbookPages.php). Styles: .hgb-* in style.css, classic.css.
 */

import { openBookReport } from '../book-view.js?v=71a22bef';
import { hallCabinetFeetY } from '../group-hall-social.js?v=28f20fa4';
import { GUEST_ICON, GUEST_MAX, GUEST_STAND, GUEST_TEXT as T, guestDay, normalizeGuestbook } from '../hall-guestbook.js?v=7cb64db4';
import { anchorBottomCentre } from '../sprite-feet.js?v=c11b1587';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { openListDialog } from './storage-windows.js?v=bfd4a6a1';

const VERB = 'read_guestbook';

/** The window open now: { opts, handle, book, busy }. */
let win = null;

/** The one verb of a guestbook with `fresh` lines new to the reader. */
export function guestbookVerb(fresh, id = VERB) {
  return { id, label: T.verb(fresh), enabled: true, tooltip: T.tip(fresh), durationMs: 0 };
}

/**
 * The stand in a room, its foot on the line the hall's cabinet and vault stand on. `spot` is where
 * ({ x, clear }, js/hall-guestbook.js standSpot; a hall's says its depth too, `dy` px forward drawn at `z`). Returns its sprite.
 */
export function drawGuestbookStand(engine, { spot, groundY, label, flip = false }) {
  const spr = new engine.PIXI.Sprite(textureFromUrl(GUEST_STAND.art));
  anchorBottomCentre(spr, 'deco');
  const size = () => {
    if (spr.destroyed) return;
    spr.width = GUEST_STAND.w;
    spr.height = GUEST_STAND.h;
    if (flip) spr.scale.x = -Math.abs(spr.scale.x);
  };
  size();
  if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, size);
  spr.x = spot.x;
  spr.y = Math.round(hallCabinetFeetY(groundY)) + (spot.dy || 0);
  spr.zIndex = spot.z ?? (spot.clear ? GUEST_STAND.z : GUEST_STAND.front);
  spr.label = label;
  spr._worldHitW = GUEST_STAND.w;
  spr._worldHitH = GUEST_STAND.h;
  // #2001: a soft shadow on the floor, as the furniture's art has; it goes with the stand.
  const shade = new engine.PIXI.Graphics();
  for (const [w, alpha] of [[0.4, 0.1], [0.34, 0.12], [0.27, 0.14]]) shade.ellipse(0, 0, GUEST_STAND.w * w, GUEST_STAND.w * w * 0.17).fill({ color: 0x1c140c, alpha });
  shade.position?.set?.(spr.x, spr.y - 2);
  shade.zIndex = spr.zIndex - 0.5;
  shade.eventMode = 'none';
  engine.entityLayer.addChild(shade);
  spr.on?.('destroyed', () => { if (!shade.destroyed) shade.destroy(); });
  engine.entityLayer.addChild(spr);
  return spr;
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) node.setAttribute(k, v === true ? '' : String(v));
  if (text) node.textContent = text;
  return node;
}

/** The open window closed, if there is one. */
export function closeGuestbook() {
  win?.handle.close();
}

/**
 * Opens a book. `sub` is whose it is, `call(path, { method, body })` the site's routes after ".../guestbook" (a
 * promise, refused with the words to show), `seen()` hears that someone who runs it has looked, `mark(text)` is QA's.
 */
export function openGuestbook(engine, opts) {
  if (typeof document === 'undefined') return false;
  const handle = openListDialog({
    title: T.title,
    sub: opts.sub,
    onClose: () => {
      if (win?.handle === handle) win = null;
      opts.mark?.('closed');
    },
  });
  handle.root.classList.add('hgb-win');
  handle.root.dataset.guestbook = String(opts.key);
  handle.root.querySelector('header')?.prepend(el('img', { src: GUEST_ICON, alt: '', class: 'hgb-icon' }));
  handle.root.querySelector('.hst-foot')?.remove();
  handle.root.querySelector('.hst-body').replaceChildren(el('p', { class: 'hst-sub', role: 'status' }, T.loading));
  win = { opts, handle, book: null, busy: false };
  const mine = win;
  // The keyboard starts on its close button until the line to write on is there.
  handle.root.querySelector('.hst-x')?.focus({ preventScroll: true });
  opts.call('').then((a) => {
    if (win !== mine) return;
    draw(engine, normalizeGuestbook(a), { focus: true });
    seen();
  }).catch((err) => {
    if (win === mine) handle.root.querySelector('.hst-body').replaceChildren(el('p', { class: 'hst-sub', role: 'alert' }, err?.message || T.offline));
  });
  return true;
}

/** Someone who is told of new lines has looked: nothing is new any more, here and on the site. */
function seen() {
  const top = win?.book?.pages[0]?.id || 0;
  if (!win?.book?.member || !top) return;
  win.opts.seen?.();
  win.opts.call('/seen', { method: 'PUT', body: { page: top } }).catch(() => {});
}

function draw(engine, book, { note = '', bad = false, keep = '', focus = false } = {}) {
  win.book = book;
  const body = win.handle.root.querySelector('.hst-body');
  const top = body.querySelector('.hgb-list')?.scrollTop || 0;
  const status = el('p', { class: `hst-note${bad ? ' is-bad' : ''}`, role: 'status' }, note);
  let input = null;
  let head;
  if (book.sign.ok) {
    head = el('form', { class: 'hgb-sign' });
    input = el('input', { type: 'text', maxlength: GUEST_MAX, 'aria-label': T.line, autocomplete: 'off', 'data-hgb-line': '' });
    input.value = keep;
    const go = el('button', { type: 'submit', class: 'hst-btn btn-glitch-primary', 'data-hgb-sign': '' }, T.sign);
    const hint = el('span', { class: 'hgb-hint' }, T.hint);
    input.addEventListener('input', () => {
      const left = GUEST_MAX - input.value.length;
      hint.textContent = left <= 30 ? T.left(left) : T.hint;
    });
    const foot = el('div', { class: 'hgb-sign-row' });
    foot.append(hint, go);
    head.append(input, foot);
    head.addEventListener('submit', (e) => {
      e.preventDefault();
      sign(engine, input.value, go);
    });
  } else head = el('p', { class: 'hst-sub hgb-why' }, book.sign.text);
  const list = el('ul', { class: 'hgb-list', tabindex: '0', 'aria-label': T.title });
  if (!book.pages.length) list.append(el('li', { class: 'hgb-empty' }, T.empty));
  for (const p of book.pages) list.append(pageRow(engine, p));
  body.replaceChildren(head, status, list);
  list.scrollTop = top;
  win.opts.mark?.(`open:${book.pages.length}`);
  // A touch screen's keyboard would cover the book: there the player taps the line first.
  if (focus && input && !globalThis.matchMedia?.('(pointer: coarse)')?.matches) input.focus({ preventScroll: true });
  else if (focus) list.focus({ preventScroll: true });
}

function pageRow(engine, p) {
  const li = el('li', { 'data-hgb-page': p.id });
  const head = el('div', { class: 'hgb-by' });
  head.append(el('b', {}, p.by));
  if (p.fresh) head.append(el('span', { class: 'hgb-new' }, T.fresh));
  const dt = new Date(p.at);
  head.append(el('time', { datetime: dt.toISOString(), title: dt.toLocaleString() }, guestDay(p.at)));
  const acts = el('div', { class: 'hgb-acts' });
  const act = (label, name, run) => {
    const b = el('button', { type: 'button', 'aria-label': `${label}: ${p.by}`, [name]: p.id }, label);
    b.addEventListener('click', run);
    acts.append(b);
  };
  if (p.remove) act(T.remove, 'data-hgb-remove', () => askRemove(engine, p));
  if (!p.mine) act(T.report, 'data-hgb-report', () => report(engine, p));
  li.append(head, el('p', { class: 'hgb-text' }, p.text), acts);
  return li;
}

async function change(engine, work, { note, keep = '' }) {
  const mine = win;
  if (!mine || mine.busy) return;
  mine.busy = true;
  try {
    const a = normalizeGuestbook(await work(mine.opts.call));
    if (win === mine) draw(engine, a, { note });
  } catch (err) {
    // Signed on another device, or the line is gone: the book as it is now, with the site's words.
    const now = await mine.opts.call('').then(normalizeGuestbook).catch(() => mine.book);
    if (win === mine) draw(engine, now, { note: err?.message || T.offline, bad: true, keep });
  } finally {
    mine.busy = false;
  }
}

function sign(engine, text, button) {
  const line = String(text || '').trim();
  if (!line) {
    draw(engine, win.book, { note: T.emptyLine, bad: true, focus: true });
    return;
  }
  button.disabled = true;
  change(engine, (call) => call('', { method: 'POST', body: { text: line } }), { note: T.signed, keep: line });
}

function askRemove(engine, p) {
  engine.prompt?.({
    modal: true,
    text: p.mine ? T.removeMine : T.removeAsk(p.by),
    choices: [{ label: T.removeYes, value: true }, { label: T.removeNo, value: false }],
    onChoice: (v) => {
      if (v === true) change(engine, (call) => call(`/${p.id}`, { method: 'DELETE' }), { note: T.removed });
    },
  });
}

function report(engine, p) {
  const call = win?.opts.call;
  if (!call) return;
  win.handle.close();
  openBookReport({
    kicker: `${T.title} · ${p.by}`,
    title: T.reportTitle,
    label: T.reportLabel,
    hint: `${T.reportHint} "${p.text}"`,
    send: T.reportSend,
    onSend: async (why) => {
      try {
        const a = await call(`/${p.id}/report`, { method: 'POST', body: { why } });
        engine?.toast?.(a?.status === 'already' ? T.reportedAlready : T.reported, 3200);
        return { ok: true };
      } catch (err) {
        return { ok: false, text: err?.message || T.offline };
      }
    },
  });
}
