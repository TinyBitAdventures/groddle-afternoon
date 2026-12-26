/**
 * I414 (ours): a Group Hall's guestbook. Its words and place are js/hall-guestbook.js; the site keeps it
 * (groddle-afternoon-site src/HallGuestbook.php).
 *
 * - In the Hall Room the open book lies on a stand by the back wall, off the doors, the vault and the cabinet.
 *   Everyone in the room reads and signs there.
 * - At the hall's front, on its public street, the lot's verbs have the guestbook too (a private group's only
 *   while it is open, or for its members, as the site says).
 * - A member sees how many lines are new since they last looked, on both.
 * - Remove for the group's administrator and officers (and your own line), Report for everyone else's lines.
 *   No chat line and no letter tells of a signing.
 *
 * The hall's answer comes by features/group-hall-social-feature.js (hallGuestbookHere, hallGuestbookCall). An
 * older site says nothing of a guestbook, and nothing is drawn.
 *
 * QA: canvas data hallGuestbook ('x:<px>' in the room, 'open:<lines>', 'closed').
 */

import { openBookReport } from '../book-view.js?v=a4d79097';
import { LOT_CLASS } from '../group-hall-lot.js?v=69600f67';
import { hallCabinetFeetY } from '../group-hall-social.js?v=d7bd01bd';
import { GUEST_ICON, GUEST_MAX, GUEST_STAND, GUEST_TEXT as T, guestDay, hallBookSpot, normalizeGuestbook } from '../hall-guestbook.js?v=4af57021';
import { anchorBottomCentre } from '../sprite-feet.js?v=6a218264';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { openListDialog } from '../ui/storage-windows.js?v=522a06cf';

export const HALL_GUESTBOOK_FEATURE_ID = 'hall-guestbook';
const CLASS_STAND = 'group_hall_guestbook';
const VERB = 'hall_guestbook';

/** The window open now: { gid, handle, book, busy }. */
let win = null;

const here = (engine) => engine?.query?.('hallGuestbookHere', engine) || null;
const call = (engine, gid, path, opts) => Promise.resolve(engine.query?.('hallGuestbookCall', { gid, path, opts }, engine)).then((a) => {
  if (!a) throw new Error(T.offline);
  return a;
});

function say(engine, text) {
  engine?.toast?.(text, 3200);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) node.setAttribute(k, v === true ? '' : String(v));
  if (text) node.textContent = text;
  return node;
}

function verbRow(row) {
  return { id: VERB, label: T.verb(row.new), enabled: true, tooltip: T.tip(row.new), durationMs: 0 };
}

/** The stand in the Hall Room. */
function spawnStand(engine, { groundY, width, decor, job }) {
  const row = here(engine);
  if (!row || row.job !== String(job)) return;
  const spot = hallBookSpot(decor, width);
  const spr = new engine.PIXI.Sprite(textureFromUrl(GUEST_STAND.art));
  anchorBottomCentre(spr, 'deco');
  const size = () => {
    if (spr.destroyed) return;
    spr.width = GUEST_STAND.w;
    spr.height = GUEST_STAND.h;
  };
  size();
  if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, size);
  spr.x = spot.x;
  // Its foot on the cabinet's and the vault's floor line.
  spr.y = Math.round(hallCabinetFeetY(groundY));
  spr.zIndex = spot.clear ? GUEST_STAND.z : GUEST_STAND.front;
  spr.label = 'group-hall-guestbook';
  spr._worldHitW = GUEST_STAND.w;
  spr._worldHitH = GUEST_STAND.h;
  engine.entityLayer.addChild(spr);
  engine.register?.({ classId: CLASS_STAND, featureId: HALL_GUESTBOOK_FEATURE_ID, label: T.title, subtitle: T.sub(row.name), sprite: spr, state: { job: String(job) } });
  engine.setData?.('hallGuestbook', `x:${spot.x}`);
}

/* ------------------------------------------------------------------ */
/* The window                                                          */
/* ------------------------------------------------------------------ */

function openBook(engine) {
  const row = here(engine);
  if (!row || typeof document === 'undefined') return false;
  const handle = openListDialog({
    title: T.title,
    sub: T.sub(row.name),
    onClose: () => {
      if (win?.handle === handle) win = null;
      engine.setData?.('hallGuestbook', 'closed');
    },
  });
  handle.root.classList.add('hgb-win');
  handle.root.dataset.hallGuestbook = String(row.gid);
  handle.root.querySelector('header')?.prepend(el('img', { src: GUEST_ICON, alt: '', class: 'hgb-icon' }));
  handle.root.querySelector('.hst-foot')?.remove();
  handle.root.querySelector('.hst-body').replaceChildren(el('p', { class: 'hst-sub', role: 'status' }, T.loading));
  win = { gid: row.gid, handle, book: null, busy: false };
  const mine = win;
  // The keyboard starts on its close button until the line to write on is there.
  handle.root.querySelector('.hst-x')?.focus({ preventScroll: true });
  call(engine, row.gid, '').then((a) => {
    if (win !== mine) return;
    draw(engine, normalizeGuestbook(a), { focus: true });
    seen(engine);
  }).catch((err) => {
    if (win === mine) handle.root.querySelector('.hst-body').replaceChildren(el('p', { class: 'hst-sub', role: 'alert' }, err?.message || T.offline));
  });
  return true;
}

/** A member has looked: nothing is new any more, here and on the site. */
function seen(engine) {
  const top = win?.book?.pages[0]?.id || 0;
  if (!win?.book?.member || !top) return;
  const gid = win.gid;
  engine.query?.('hallGuestbookSeen', gid, engine);
  call(engine, gid, '/seen', { method: 'PUT', body: { page: top } }).catch(() => {});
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
  engine.setData?.('hallGuestbook', `open:${book.pages.length}`);
  // A touch screen's keyboard would cover the book: there the player taps the line first.
  if (focus && input && !globalThis.matchMedia?.('(pointer: coarse)')?.matches) input.focus({ preventScroll: true });
  else if (focus) list.focus({ preventScroll: true });
}

function pageRow(engine, p) {
  const li = el('li', { 'data-hgb-page': p.id });
  const head = el('div', { class: 'hgb-by' });
  head.append(el('b', {}, p.by));
  if (p.fresh) head.append(el('span', { class: 'hgb-new' }, T.fresh));
  head.append(el('time', { datetime: new Date(p.at).toISOString() }, guestDay(p.at)));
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
    const a = normalizeGuestbook(await work());
    if (win === mine) draw(engine, a, { note });
  } catch (err) {
    // Signed on another device, or the line is gone: the book as it is now, with the site's words.
    const now = await call(engine, mine.gid, '').then(normalizeGuestbook).catch(() => mine.book);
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
  change(engine, () => call(engine, win.gid, '', { method: 'POST', body: { text: line } }), { note: T.signed, keep: line });
}

function askRemove(engine, p) {
  engine.prompt?.({
    modal: true,
    text: p.mine ? T.removeMine : T.removeAsk(p.by),
    choices: [{ label: T.removeYes, value: true }, { label: T.removeNo, value: false }],
    onChoice: (v) => {
      if (v === true && win) change(engine, () => call(engine, win.gid, `/${p.id}`, { method: 'DELETE' }), { note: T.removed });
    },
  });
}

function report(engine, p) {
  const gid = win?.gid;
  if (!gid) return;
  win.handle.close();
  openBookReport({
    kicker: `${T.title} · ${p.by}`,
    title: T.reportTitle,
    label: T.reportLabel,
    hint: `${T.reportHint} "${p.text}"`,
    send: T.reportSend,
    onSend: async (why) => {
      try {
        const a = await call(engine, gid, `/${p.id}/report`, { method: 'POST', body: { why } });
        say(engine, a?.status === 'already' ? T.reportedAlready : T.reported);
        return { ok: true };
      } catch (err) {
        return { ok: false, text: err?.message || T.offline };
      }
    },
  });
}

export const hallGuestbookFeature = {
  id: HALL_GUESTBOOK_FEATURE_ID,

  onStreetClear() {
    win?.handle.close();
  },

  hallRoomShown(args = {}, engine) {
    if (!args.library && engine?.entityLayer) spawnStand(engine, args);
    return null;
  },

  verbsFor(target, engine) {
    if (target.classId !== CLASS_STAND) return null;
    const row = here(engine);
    return row ? [{ ...verbRow(row), primary: true }] : [];
  },

  runVerb(target, verbId, engine) {
    return target.classId === CLASS_STAND && verbId === VERB ? openBook(engine) : false;
  },

  /** The hall's front: the lot's own verbs, and the guestbook. */
  extraVerbs(target, engine) {
    if (target.classId !== LOT_CLASS) return null;
    const row = here(engine);
    return row ? [verbRow(row)] : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (target?.classId !== LOT_CLASS || verbId !== VERB) return null;
    openBook(engine);
    return true;
  },
};
