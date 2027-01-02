/**
 * Trading in multiplayer (phase 4): two players on one street trade items
 * and currants in the original's trade window. The server is
 * groddle-afternoon-server/trade.go (its header lists the messages, the source rules and
 * the escrow guarantees); the pure rules and copy are js/trade.js.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * this feature does nothing: no UI, no verbs, no save slice.
 *
 * - Click another player's Glitch for Offer to Trade (the player menu the
 *   party feature draws, extended through verbOverride), or type
 *   /trade <name>. The window opens for both players at once, as in the
 *   original (trading_request_start sends trade_start to the target).
 * - Your side: the pack strip (click, or drag onto the left column) puts a
 *   stack in a slot, each slot one stack up to the class's stackmax, six
 *   slots; - and + change a slot; the x takes it out; the currants field.
 *   "Looks good. Make offer..." accepts and locks your side; with the other
 *   side locked the button is "Confirm the trade"; Edit unlocks. Any change
 *   to either offer unlocks both (the server's rule). The x on the window
 *   cancels.
 * - Escrow: what you offer leaves the pack into the trade hold, which is
 *   saved with the character before the offer is sent; the hold returns on
 *   a cancel, a void (asked for on every connect while a hold is kept) or
 *   with whatever the trade did not take. On trade_done the hold minus what
 *   you gave comes back, what you got goes in, the save is written and only
 *   then the server hears trade_ack.
 * - Furniture in home storage (ours): plain pieces are offered under the pack, by the pack's own rules.
 *   One offered leaves storage for the hold in the same save, so it can't be placed, donated or offered
 *   again meanwhile; hold.home counts them, and a cancel or a void puts them back in storage. The site's
 *   ledger counts storage, the pack and the hold alike (LedgerMath::holdings), so the trade settles as
 *   any other. A styled piece stays home: no trade carries a style.
 * - Settling (G335): once both accept, the server asks the site's ledger to
 *   move both sides; until it answers the window shows "settling" (Edit and
 *   the x are off). A refusal arrives as a cancel plus the source's words.
 *
 * - Trade requests (G329, players/inc_requests.js; server requests.go):
 *   Menu, Make a trade offer tells the street "<name> is looking for someone
 *   to trade with." for 5 minutes (End trade takes it back); everyone there,
 *   and anyone arriving, gets it with Start negotiation!, which starts a
 *   trade with the requester (inc_requests.js:110-121).
 *
 * QA: canvas data tradeState (none|open|locked|settling|sealed), tradeWith,
 * tradeHold, tradeMine, tradeTheirs, tradeLast, tradeRequest (mine|''),
 * tradeRequestsHeard (requester ids); window.groddleTrade (request,
 * endRequest, acceptRequest).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ITEM_CATALOG, addItem, countItem, itemIcon, listPackSlots, removeItem } from '../inventory.js?v=f2b875a0';
import { keptCopies, keptLeaves, keptWhy } from '../kept-items.js?v=bbd9c621';
import { TOOL_CONDITION_CATALOG, copyTagKind, copyTags, leavingToolWear, moveToolCopy, pickToolCopies, receiveToolCopies, receiveToolCopy, setCopyTag, setToolRemaining, takeToolCopy, toolCopies } from '../tools.js?v=b7d8e78e';
import { noteTitleOf } from '../copy-tags.js?v=4883dc8f';
import { scriptFromTag, scriptLabel } from '../teleportation.js?v=f2b7d6a2';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { playOverlay } from '../overlays.js?v=fdf747d6';
import {
  APPLIED_KEEP,
  TRADE_SLOTS,
  TRADE_TEXT,
  addToGoods,
  backedBy,
  changeLines,
  completeLine,
  countsOf,
  currantsLabel,
  emptyGoods,
  holdEmpty,
  holdFor,
  n0,
  normalizeGoods,
  normalizeSlice,
  returnedLine,
  sameGoods,
  setSlot,
  settleDone,
  slotMax,
  splitFromHome,
  tradeCommand,
  untradeableReason,
  goodsWithHeldTags,
} from '../trade.js?v=7c54884a';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { beginDrag, registerDropTarget } from '../drop-targets.js?v=ccad6d32';
import { draggedCount, draggedStack, takeDragged } from '../drag-stack.js?v=948103e6';
import { copyIcon } from '../books.js?v=d5810a9e';

export const TRADE_FEATURE_ID = 'trade';
export const TRADE_VERB = 'trade_start';
const SEND_DEBOUNCE_MS = 220;
/** The currants ledger's words for what an open trade holds (js/currants-ledger.js). */
const TRADE_HELD = 'Held in a trade';
const LOG_LINES = 40;
const TABLE_URL = 'assets/content/trade-items.json';

/**
 * G329 trade requests (players/inc_requests.js, the realtime server's requests.go):
 * "<name> is looking for someone to trade with." to the street for 5 minutes;
 * whoever accepts starts a trade with the requester.
 */
export const TRADE_REQUEST_TEXT = Object.freeze({
  menu: 'Make a trade offer', // ChatDropdown.as:100
  menuTip: 'Tell everyone on this street you are looking for someone to trade with',
  accept: 'Start negotiation!', // RightSideManager.as getActionLink
  end: 'End trade', // ActionRequestUI.as:78
  notNow: 'Not now',
});

/** The saved slice: { hold: { trade, with, items, currants } | null, applied: [tradeId] }. */
let saved = normalizeSlice(null);
let multiplayer = false;

/**
 * R3 (pays twice, 2026-12-06): ledger receipts applied whose save write has not landed yet. The site
 * stamps a receipt applied by its id when a save write lists it (Ledger.php pending), and the applied
 * list keeps only APPLIED_KEEP: a burst larger than that (30 auction sales applied from one answer)
 * left ids out of the write, unstamped, and the next sync paid them again. Every id stays listed
 * (save: applied, and stamp) until a write holding it has landed; then it stays known STAMP_RECENT_MS
 * more, for an answer the site made before the stamp.
 */
export const STAMP_MAX = 1000;
export const STAMP_RECENT_MS = 10 * 60 * 1000;
let stamping = [];
const stampedAt = new Map(); // id -> when the write that stamped it landed
let stampRun = null;
let stampEngine = null;

function stampKnown(id) {
  const at = stampedAt.get(id);
  if (at != null && Date.now() - at > STAMP_RECENT_MS) stampedAt.delete(id);
  return stamping.includes(id) || stampedAt.has(id);
}

/** Writes the save and, once it has landed, the ids it listed are stamped at the site. */
function confirmStamps(engine) {
  if (stampRun || !engine) return;
  stampRun = (async () => {
    try {
      while (stamping.length) {
        const batch = [...stamping];
        if (!(await persist(engine))) return;
        const now = Date.now();
        for (const id of batch) stampedAt.set(id, now);
        stamping = stamping.filter((id) => !batch.includes(id));
      }
    } catch {
      /* the next receipt or load tries again */
    } finally {
      stampRun = null;
    }
  })();
}

const STYLE = `
/* Above overlay art (z 70, e.g. the Qurazy banner): a window in use is never covered by an effect. */
.trade-win { position: fixed; z-index: calc(var(--z-dialog) + 5); left: 50%; top: calc(9vh + var(--safe-t, 0px)); transform: translateX(-50%); width: min(660px, calc(100vw - 32px)); max-height: calc(84vh - var(--safe-t, 0px)); overflow-y: auto;
  border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3), 0 0 0 1px color-mix(in srgb, var(--c-violet-50) 18%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); pointer-events: auto; }
.trade-win[hidden] { display: none; }
.trade-head { display: flex; gap: var(--sp-5); align-items: flex-start; padding: 0.8rem var(--sp-7) var(--sp-3); }
.trade-head h2 { margin: 0; font: 700 var(--fs-lg)/var(--lh-snug) var(--font-ui); color: var(--c-violet-36); }
.trade-head p { margin: var(--sp-1) 0 0; color: var(--text-muted); font-size: var(--fs-sm); }
.trade-head .trade-x { margin-left: auto; border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); }
.trade-head .trade-x:hover { background: var(--surface-lilac); color: var(--c-violet-36); }
.trade-cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-5); padding: 0 var(--sp-7); }
.trade-side { position: relative; border-radius: var(--radius-lg); padding: var(--sp-4) 0.55rem var(--sp-5); background: var(--c-cream-96); box-shadow: inset 0 0 0 1px var(--c-sand-90); min-height: 11rem; }
.trade-side h3 { margin: 0 0 var(--sp-3); font: 700 var(--fs-sm)/var(--lh-snug) var(--font-system); color: var(--c-sand-42); }
.trade-side[data-drop="true"] { box-shadow: inset 0 0 0 2px var(--c-violet-50); background: var(--surface-lilac); }
.trade-cur { display: flex; align-items: center; gap: var(--sp-3); margin: 0 0 0.45rem; font-size: var(--fs-sm); color: var(--c-sand-42); }
.trade-cur input { width: 7rem; font: inherit; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); border: 1px solid var(--c-sand-86); background: var(--surface-bright); }
.trade-cur b { color: var(--text-moss); }
.trade-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--sp-3); }
.trade-slot { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 4.4rem; border-radius: var(--radius-md); background: var(--surface-card); box-shadow: inset 0 0 0 1px var(--c-sand-90); padding: 0.2rem; }
.trade-slot img { width: 34px; height: 34px; object-fit: contain; image-rendering: auto; }
.trade-slot .trade-n { font: 700 var(--fs-xs)/var(--lh-tight) var(--font-system); color: var(--text-heading); }
.trade-slot .trade-name { font-size: var(--fs-2xs); color: var(--text-muted); text-align: center; line-height: var(--lh-tight); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trade-slot .trade-tools { display: flex; gap: var(--sp-1); margin-top: var(--sp-1); }
.trade-slot button { font: 700 var(--fs-xs)/var(--lh-none) var(--font-system); border: 0; border-radius: var(--radius-sm); width: 1.25rem; height: 1.15rem; cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.trade-slot button:disabled { opacity: 0.4; cursor: default; }
.trade-slot.is-empty { color: var(--c-sand-75); font-size: var(--fs-xl); }
.trade-lock { position: absolute; inset: 0; border-radius: var(--radius-lg); background: color-mix(in srgb, var(--c-lime-67) 16%, transparent); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--c-lime-67) 75%, transparent); display: flex; align-items: flex-start; justify-content: flex-end; padding: var(--sp-3) 0.45rem; pointer-events: none; font: 700 var(--fs-xs)/var(--lh-none) var(--font-system); color: var(--text-moss); }
.trade-lock[hidden] { display: none; }
.trade-pack { padding: 0.55rem var(--sp-7) 0; }
.trade-pack h4 { margin: 0 0 0.3rem; font: 700 var(--fs-sm)/var(--lh-snug) var(--font-system); color: var(--c-sand-42); }
.trade-pack-list + h4 { margin-top: var(--sp-4); }
.trade-pack-list { display: flex; flex-wrap: wrap; gap: 0.3rem; max-height: 7.4rem; overflow-y: auto; }
.trade-pack-list button { display: inline-flex; align-items: center; gap: var(--sp-2); font: 600 var(--fs-xs)/var(--lh-tight) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: var(--sp-1) var(--sp-4) var(--sp-1) 0.2rem; cursor: pointer; color: var(--text-heading); background: var(--surface-lilac); box-shadow: inset 0 0 0 1px var(--c-mauve-85); }
.trade-pack-list button img { width: 22px; height: 22px; object-fit: contain; }
.trade-pack-list button[aria-disabled="true"] { opacity: 0.45; cursor: not-allowed; }
.trade-pack-list .trade-none { color: var(--text-subtle); font-size: var(--fs-sm); }
.trade-log { list-style: none; margin: 0.55rem var(--sp-7) 0; padding: var(--sp-3) var(--sp-4); max-height: 6.5rem; overflow-y: auto; border-radius: var(--radius-md); background: var(--surface-card); color: var(--c-mauve-40); font-size: var(--fs-sm); }
.trade-log li { margin: 0.08rem 0; overflow-wrap: anywhere; }
.trade-log li.is-error { color: var(--text-danger); }
.trade-foot { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-5) var(--sp-7) 0.8rem; flex-wrap: wrap; }
.trade-foot .trade-wait { color: var(--text-muted); font-style: italic; }
.trade-foot .trade-spacer { flex: 1 1 auto; }
.trade-foot button { font: 700 var(--fs-sm)/var(--lh-tight) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: 0.42rem 0.95rem; cursor: pointer; color: var(--text-inverse); background: var(--c-violet-50); box-shadow: var(--shadow-1); }
.trade-foot button.is-quiet { color: var(--text-heading); background: var(--surface-parchment); }
.trade-foot button:disabled { opacity: 0.5; cursor: default; }
.trade-foot button[hidden] { display: none; }
.trade-win[data-state="sealed"] .trade-side { background: var(--surface-moss); box-shadow: inset 0 0 0 1px var(--c-lime-85); }
@media (max-width: 560px) { .trade-cols { grid-template-columns: 1fr; } .trade-win { top: calc(4vh + var(--safe-t, 0px)); max-height: calc(88vh - var(--safe-t, 0px)); } }
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function itemLabel(c, n = 1) {
  return itemName(c, n);
}

/** #1646: a copy's own picture where its words are at hand (a Book's cover, I428), else the class's. */
function iconFor(c, t) {
  return copyIcon(c, t) || ITEM_CATALOG[c]?.icon || itemIcon(c);
}

/**
 * Writes the character's save now and waits for it to land: true once a write
 * holding the change is in (R28: savedThrough, a busy save never reads "saved";
 * a solo store has nothing to wait for).
 */
export async function persist(engine, store = saveStore) {
  engine.save?.();
  return savedThrough(store);
}

function createSession(engine, client) {
  let table = null;
  let tableLoading = null;
  /** The open trade, or null. */
  let open = null;
  let sendTimer = null;
  /** #515: per class, the pack stack dragged into the offer (js/drag-stack.js); it gives those units to the hold. */
  const dragFrom = new Map();
  let lastLine = '';

  // —— Trade table (tools/build-realtime-trade.mjs) ——
  function loadTable() {
    if (table || tableLoading) return tableLoading;
    tableLoading = fetchRetry(TABLE_URL, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => {
        table = t && t.items ? t : { items: {}, untradeable: {} };
        render();
      })
      .catch(() => {
        tableLoading = null;
      });
    return tableLoading;
  }

  // —— UI ——
  const style = el('style', { id: 'trade-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const win = el('section', { id: 'trade-window', class: 'trade-win', hidden: true, role: 'dialog', 'aria-label': 'Trade', 'data-trade-window': '' });
  const title = el('h2', { 'data-trade-title': '' });
  const sub = el('p', { 'data-trade-sub': '' });
  const closeBtn = el('button', { type: 'button', class: 'trade-x', 'aria-label': 'Cancel the trade', title: 'Cancel the trade', 'data-trade-close': '' }, '×');
  const headText = el('div');
  headText.append(title, sub);
  const head = el('div', { class: 'trade-head' });
  head.append(headText, closeBtn);
  const cols = el('div', { class: 'trade-cols' });
  const mineCol = el('div', { class: 'trade-side', 'data-trade-mine': '' });
  const theirsCol = el('div', { class: 'trade-side', 'data-trade-theirs': '' });
  cols.append(mineCol, theirsCol);
  const packBox = el('div', { class: 'trade-pack' });
  const packList = el('div', { class: 'trade-pack-list', 'data-trade-pack': '' });
  const homeHead = el('h4', { hidden: true }, TRADE_TEXT.yourStorage);
  const homeList = el('div', { class: 'trade-pack-list', hidden: true, 'data-trade-storage': '' });
  packBox.append(el('h4', {}, TRADE_TEXT.yourPack), packList, homeHead, homeList);
  const logList = el('ol', { class: 'trade-log', 'aria-live': 'polite', 'data-trade-log': '' });
  const foot = el('div', { class: 'trade-foot' });
  const waitText = el('span', { class: 'trade-wait', hidden: true });
  const editBtn = el('button', { type: 'button', class: 'is-quiet', hidden: true, 'data-trade-edit': '' }, TRADE_TEXT.edit);
  const offerBtn = el('button', { type: 'button', 'data-trade-offer': '' }, TRADE_TEXT.offer);
  const doneBtn = el('button', { type: 'button', hidden: true, 'data-trade-done': '' }, TRADE_TEXT.done);
  foot.append(waitText, el('span', { class: 'trade-spacer' }), editBtn, offerBtn, doneBtn);
  win.append(head, cols, packBox, logList, foot);
  document.body.append(win);

  closeBtn.addEventListener('click', () => cancel());
  editBtn.addEventListener('click', () => unlock());
  offerBtn.addEventListener('click', () => accept());
  doneBtn.addEventListener('click', () => close());
  // Drag a pack stack (from the pack or this window's own list) onto your side. R9 (G967): a target
  // of the drop registry (js/drop-targets.js), so the touch lift reaches it too (LocalTradeBuySellUI.as
  // is an IDragTarget of the client's one drag, DragVO.as).
  registerDropTarget({
    id: 'trade',
    order: 12,
    scope: () => (win.hidden ? null : mineCol),
    over(d) {
      const st = d.stack;
      if (!open || open.sealed || open.mine.accepted || !st.cls || (st.from !== 'pack' && st.from !== 'trade')) return null;
      mineCol.dataset.drop = 'true';
      return { ok: true };
    },
    leave() { delete mineCol.dataset.drop; },
    end() { delete mineCol.dataset.drop; },
    drop(d) {
      delete mineCol.dataset.drop;
      // #515: the stack dragged goes in, its own count (TradeDialog.as 1088: clientAddItem(dragged
      // itemstack's tsid, min(its count, MAX_COUNT))); a slot of this window's own list, the class.
      addFromPack(d.stack.cls, undefined, { ds: draggedStack(engine, d.stack) });
    },
  });

  publish();

  function line(text, kind = '') {
    if (!text) return;
    lastLine = text;
    if (open) {
      open.lines.push({ text, kind });
      while (open.lines.length > LOG_LINES) open.lines.shift();
    }
    renderLog();
    publish();
  }

  function renderLog() {
    if (!open) return;
    logList.replaceChildren(...open.lines.map((l) => el('li', l.kind ? { class: `is-${l.kind}` } : {}, l.text)));
    logList.scrollTop = logList.scrollHeight;
  }

  function publish() {
    const state = !open ? 'none' : open.sealed ? 'sealed' : open.settling ? 'settling' : open.mine.accepted ? 'locked' : 'open';
    engine.setData?.('tradeState', state);
    engine.setData?.('tradeWith', open?.with.name || '');
    engine.setData?.('tradeHold', saved.hold ? JSON.stringify({ items: saved.hold.items, currants: saved.hold.currants }) : '');
    engine.setData?.('tradeMine', open ? JSON.stringify({ ...countsOf(open.draft), currants: open.draft.currants }) : '');
    engine.setData?.('tradeTheirs', open ? JSON.stringify({ ...countsOf(open.theirs.goods), currants: open.theirs.goods.currants }) : '');
    engine.setData?.('tradeLast', lastLine);
  }

  function slotNode(it, index, editable) {
    const slot = el('div', { class: 'trade-slot', 'data-trade-slot': String(index), 'data-class': it.c });
    const img = el('img', { src: iconFor(it.c, it.t), alt: '' });
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    // A named Cubimal shows its own name (PackItemstackView.as: the user_name as the label).
    const kind = copyTagKind(it.c);
    const script = kind === 'script' ? scriptFromTag(it.t) : null;
    const named = script
      ? scriptLabel(script)
      : kind === 'name' && typeof it.t === 'string' && it.t ? `${it.t} (${itemLabel(it.c, it.n)})`
        // R63: a written note goes by its title (note.js getLabel 209-218).
        : kind === 'note' && noteTitleOf(it.t) ? `${noteTitleOf(it.t)} (${itemLabel(it.c, it.n)})` : itemLabel(it.c, it.n);
    slot.append(img, el('span', { class: 'trade-n' }, it.n.toLocaleString('en-US')), el('span', { class: 'trade-name', title: named }, named));
    if (editable) {
      const tools = el('div', { class: 'trade-tools' });
      const minus = el('button', { type: 'button', 'aria-label': `One fewer ${itemLabel(it.c)}`, 'data-trade-minus': String(index) }, '−');
      const plus = el('button', { type: 'button', 'aria-label': `One more ${itemLabel(it.c)}`, 'data-trade-plus': String(index) }, '+');
      const out = el('button', { type: 'button', 'aria-label': `Take the ${itemLabel(it.c, it.n)} out`, 'data-trade-remove': String(index) }, '×');
      plus.disabled = it.n >= slotMax(it.c, table) || available(it.c) <= 0;
      minus.addEventListener('click', () => {
        if (it.n <= 1) scriptSlotLeaves(index);
        editDraft(setSlot(open.draft, index, it.n - 1, table));
      });
      plus.addEventListener('click', () => editDraft(setSlot(open.draft, index, it.n + 1, table)));
      out.addEventListener('click', () => {
        scriptSlotLeaves(index);
        editDraft(setSlot(open.draft, index, 0, table));
      });
      tools.append(minus, plus, out);
      slot.append(tools);
    }
    return slot;
  }

  function sideNode(col, heading, goods, { editable, locked, lockLabel }) {
    const slots = el('div', { class: 'trade-slots' });
    goods.items.forEach((it, i) => slots.append(slotNode(it, i, editable)));
    for (let i = goods.items.length; i < TRADE_SLOTS; i += 1) slots.append(el('div', { class: 'trade-slot is-empty' }, editable ? '+' : ''));
    const cur = el('label', { class: 'trade-cur' });
    if (editable) {
      const input = el('input', { type: 'number', min: '0', step: '1', inputmode: 'numeric', value: String(goods.currants), 'data-trade-currants': '', 'aria-label': TRADE_TEXT.offerCurrants });
      input.addEventListener('change', () => {
        const v = n0(input.value);
        editDraft({ items: open.draft.items, currants: v });
      });
      cur.append(el('span', {}, TRADE_TEXT.offerCurrants), input);
    } else {
      cur.append(el('span', {}, TRADE_TEXT.currants), el('b', {}, goods.currants ? currantsLabel(goods.currants) : '0'));
    }
    const lock = el('div', { class: 'trade-lock', hidden: !locked }, lockLabel);
    col.replaceChildren(el('h3', {}, heading), cur, slots, lock);
  }

  /** What more of a class the pack can still put in (the pack, plus what the hold already keeps, minus the offer). */
  /** Whether n of a bag class can't leave the pack empty (bags-feature packSaleBags; false for anything else). */
  function bagsHold(c, n) {
    if (!(n > 0)) return false;
    const empty = engine.query?.('packSaleBags', c, engine);
    return empty != null && n > empty;
  }

  function available(c) {
    if (!open) return 0;
    return countItem(engine.inv, c) + homePlain(c) + n0(saved.hold?.items?.[c]) - (countsOf(open.draft)[c] || 0);
  }

  // —— Furniture in home storage (homes-feature homeStoredFurniture; nothing without a home) ——
  /** Per class, how many of the offer were picked from home storage (chosen there, not in the pack). */
  const homePick = new Map();
  const homeGoods = () => engine.query?.('homeStoredFurniture', engine) || {};
  const homePlain = (c) => n0(homeGoods()[c]?.plain);

  /** What each side of a class still has to offer: { pack, home }, the units already chosen taken off where they came from. */
  function leftOf(c) {
    const held = open && saved.hold?.trade === open.id ? n0(saved.hold.items[c]) : 0;
    const pack = countItem(engine.inv, c);
    const home = homePlain(c);
    const waiting = (countsOf(open.draft)[c] || 0) - held;
    if (waiting < 0) {
      // Taken out of the offer and still held until the server answers: home's own go back home first (giveBack).
      const back = Math.min(-waiting, n0(saved.hold.home?.[c]));
      return { pack: pack - waiting - back, home: home + back };
    }
    const take = splitFromHome(waiting, { pack, home, picked: homePick.get(c) }) || { pack, home };
    return { pack: pack - take.pack, home: home - take.home };
  }

  /** `n` of a class come back from the hold: `fromHome` of them to furniture storage, the rest to the pack. */
  function giveBack(c, n, fromHome) {
    const home = Math.min(n0(n), n0(fromHome));
    const stored = home > 0 ? Math.min(home, n0(engine.query?.('homeStoreFurniture', { [c]: home }, engine))) : 0;
    if (n - stored > 0) addItem(engine.inv, c, n - stored);
  }

  function renderPack() {
    if (!open || open.sealed) {
      packBox.hidden = true;
      return;
    }
    packBox.hidden = false;
    const editable = !open.mine.accepted;
    const rows = listPackSlots(engine.inv || {});
    const buttons = [];
    for (const row of rows) {
      const c = row.classTsid;
      const pending = Math.max(0, (countsOf(open.draft)[c] || 0) - (saved.hold?.trade === open.id ? n0(saved.hold.items[c]) : 0));
      const freeCopies = TOOL_CONDITION_CATALOG[c] ? keptCopies(c) : null;
      const kept = freeCopies ? keptWhy(c, { copies: freeCopies }) : keptWhy(c);
      const rawLeft = leftOf(c).pack;
      const left = kept ? rawLeft : Math.min(rawLeft, (freeCopies ? freeCopies.length : keptLeaves(c)) - pending);
      if (left <= 0) continue;
      const reason = (table ? untradeableReason(c, table) : '') || kept;
      // Each Teleportation Script goes by its street, and you offer the one you choose.
      if (copyTagKind(row.classTsid) === 'script' && engine.toolState) {
        for (const tag of freeScripts(row.classTsid)) {
          const script = scriptFromTag(tag);
          const name = script ? scriptLabel(script) : itemLabel(row.classTsid, 1);
          const b = el('button', { type: 'button', 'aria-disabled': String(Boolean(reason) || !editable), title: reason || `${TRADE_TEXT.add} ${name}`, 'data-trade-pack-item': row.classTsid });
          const img = el('img', { src: iconFor(row.classTsid), alt: '' });
          img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
          b.append(img, document.createTextNode(name));
          b.addEventListener('click', () => addFromPack(row.classTsid, tag));
          buttons.push(b);
        }
        continue;
      }
      const b = el('button', {
        type: 'button',
        draggable: editable && !reason ? 'true' : 'false',
        'aria-disabled': String(Boolean(reason) || !editable),
        title: reason || `${TRADE_TEXT.add} ${itemLabel(row.classTsid, left)}`,
        'data-trade-pack-item': row.classTsid,
      });
      const img = el('img', { src: iconFor(row.classTsid), alt: '' });
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
      b.append(img, document.createTextNode(`${left.toLocaleString('en-US')} ${itemLabel(row.classTsid, left)}`));
      b.addEventListener('click', () => addFromPack(row.classTsid));
      b.addEventListener('dragstart', (e) => {
        if (reason || !editable) {
          e.preventDefault();
          return;
        }
        e.dataTransfer?.setData('text/x-groddle-item', row.classTsid);
        beginDrag({ from: 'trade', cls: row.classTsid, count: left }, { input: 'mouse' });
      });
      buttons.push(b);
    }
    packList.replaceChildren(...(buttons.length ? buttons : [el('span', { class: 'trade-none' }, 'Nothing in your pack to trade.')]));
    renderHome(editable);
  }

  /** The storage list: plain pieces to add, a styled one greyed with the reason. */
  function renderHome(editable) {
    const goods = homeGoods();
    // A class whose last piece is in the hold and just taken out of the offer still shows.
    const classes = [...new Set([...Object.keys(goods), ...Object.keys(saved.hold?.home || {})])].sort((a, b) => itemLabel(a).localeCompare(itemLabel(b)));
    const buttons = [];
    for (const c of classes) {
      const reason = table ? untradeableReason(c, table) : '';
      const chip = (n, why) => {
        const b = el('button', { type: 'button', 'aria-disabled': String(Boolean(why) || !editable), title: why || `${TRADE_TEXT.add} ${itemLabel(c, n)}`, 'data-trade-storage-item': c });
        const img = el('img', { src: iconFor(c), alt: '' });
        img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
        b.append(img, document.createTextNode(`${n.toLocaleString('en-US')} ${itemLabel(c, n)}`));
        b.addEventListener('click', () => {
          if (why) line(why, 'error');
          else addFromPack(c, undefined, { home: true });
        });
        buttons.push(b);
      };
      const left = leftOf(c).home;
      if (left > 0) chip(left, reason);
      if (n0(goods[c]?.styled) > 0 && !reason) chip(n0(goods[c].styled), TRADE_TEXT.styled);
    }
    homeHead.hidden = homeList.hidden = !buttons.length;
    homeList.replaceChildren(...buttons);
  }

  function render() {
    if (!open) {
      win.hidden = true;
      publish();
      return;
    }
    win.hidden = false;
    win.dataset.state = open.sealed ? 'sealed' : open.settling ? 'settling' : open.mine.accepted ? 'locked' : 'open';
    const name = open.with.name;
    if (open.sealed) {
      title.textContent = TRADE_TEXT.sealedTitle;
      sub.textContent = TRADE_TEXT.sealedSub(name);
      sideNode(mineCol, TRADE_TEXT.tradedMine, open.sealed.gave, { editable: false, locked: false });
      sideNode(theirsCol, TRADE_TEXT.tradedTheirs(name), open.sealed.got, { editable: false, locked: false });
    } else {
      title.textContent = TRADE_TEXT.title(name);
      sub.textContent = TRADE_TEXT.subtitle(name);
      const editable = !open.mine.accepted;
      sideNode(mineCol, TRADE_TEXT.mineHead, editable ? draftShown() : open.mine.goods, { editable, locked: open.mine.accepted, lockLabel: 'Locked' });
      sideNode(theirsCol, TRADE_TEXT.theirsHead(name), open.theirs.goods, { editable: false, locked: open.theirs.accepted, lockLabel: 'Locked' });
    }
    renderPack();
    renderLog();
    const online = client.state === 'online';
    closeBtn.hidden = Boolean(open.sealed) || Boolean(open.settling);
    doneBtn.hidden = !open.sealed;
    offerBtn.hidden = Boolean(open.sealed) || open.mine.accepted;
    editBtn.hidden = Boolean(open.sealed) || !open.mine.accepted || Boolean(open.settling);
    waitText.hidden = Boolean(open.sealed) || !open.mine.accepted;
    waitText.textContent = open.settling ? TRADE_TEXT.settling : TRADE_TEXT.waiting(name);
    offerBtn.textContent = open.theirs.accepted ? TRADE_TEXT.confirm : TRADE_TEXT.offer;
    offerBtn.disabled = !online || open.closing;
    editBtn.disabled = !online || open.closing;
    publish();
  }

  // —— The hold (escrow) ——
  function heldCounts() {
    return saved.hold ? { items: { ...saved.hold.items }, currants: saved.hold.currants } : { items: {}, currants: 0 };
  }

  /** The wear of the last `n` tools of a class, about to leave the pack for the hold (js/tools.js copies). */
  function toolPointsOut(c, n) {
    if (!TOOL_CONDITION_CATALOG[c] || !engine.toolState) return [];
    const all = toolCopies(engine.toolState, c).map((x) => x.remaining);
    return all.slice(Math.max(0, all.length - n));
  }

  /** Tools just back in the pack (the newest copies) take the wear they had. */
  function toolPointsIn(c, points) {
    if (!TOOL_CONDITION_CATALOG[c] || !engine.toolState || !points?.length) return;
    const n = toolCopies(engine.toolState, c).length;
    points.forEach((r, k) => setToolRemaining(engine.toolState, c, r, { copy: n - points.length + k }));
  }

  /** The words of the last `n` copies of a class, about to leave the pack for the hold (js/tools.js row.tags). */
  function toolTagsOut(c, n) {
    if (!copyTagKind(c) || !engine.toolState) return [];
    const all = copyTags(engine.toolState, c);
    return all.slice(Math.max(0, all.length - n));
  }

  /** Copies just back in the pack (the newest) take the words they had. */
  function toolTagsIn(c, tags) {
    if (!copyTagKind(c) || !engine.toolState || !tags?.length) return;
    const n = toolCopies(engine.toolState, c).length;
    tags.forEach((t, k) => setCopyTag(engine.toolState, c, n - tags.length + k, t ?? null));
  }

  const tagKey = (t) => JSON.stringify(t ?? null);
  const heldTagsOf = (c) => (open && saved.hold?.trade === open.id ? saved.hold.tags?.[c] || [] : []);

  /** The words of a kept-apart class's slots the hold doesn't have yet (chosen, not yet sent). */
  function chosenTags(c, goods = open.draft) {
    const held = heldTagsOf(c).map(tagKey);
    const out = [];
    for (const it of goods.items) {
      if (it.c !== c) continue;
      const at = held.indexOf(tagKey(it.t));
      if (at >= 0) held.splice(at, 1);
      else out.push(it.t ?? null);
    }
    return out;
  }

  /** The scripts of this class still free to offer: in the pack, outside any kept bag, and not chosen for a slot. */
  function freeScripts(c) {
    const chosen = chosenTags(c).map(tagKey);
    return copyTags(engine.toolState, c).filter((t, i) => {
      if (keptWhy(c, { copy: i })) return false;
      const at = chosen.indexOf(tagKey(t));
      if (at < 0) return true;
      chosen.splice(at, 1);
      return false;
    });
  }

  /** The scripts chosen move last in the pack, so the copies that go into the hold (the last ones) are those. */
  function chosenScriptsLast(c, goods) {
    if (copyTagKind(c) !== 'script' || !engine.toolState) return;
    for (const t of chosenTags(c, goods)) {
      const all = copyTags(engine.toolState, c);
      const at = all.findIndex((x, i) => tagKey(x) === tagKey(t) && !keptWhy(c, { copy: i }));
      if (at >= 0) {
        engine.query?.('packTakeUnit', c, at, 1, engine);
        moveToolCopy(engine.toolState, c, at, all.length - 1);
      }
    }
  }

  /** A slot's script about to leave the offer: last in the hold, since the hold gives back its last ones. */
  function scriptSlotLeaves(index) {
    const it = open?.draft.items[index];
    if (!it || copyTagKind(it.c) !== 'script') return;
    const held = saved.hold?.trade === open.id ? saved.hold.tags?.[it.c] : null;
    const j = open.draft.items.slice(0, index).filter((x) => x.c === it.c).length;
    if (Array.isArray(held) && j < held.length) held.push(...held.splice(j, 1));
  }

  /** The draft as it stands: a slot already held shows the script the hold has for it, the truth of the offer. */
  function draftShown() {
    const held = {};
    const items = open.draft.items.map((it) => {
      if (copyTagKind(it.c) !== 'script') return it;
      const j = held[it.c] || 0;
      held[it.c] = j + 1;
      const list = heldTagsOf(it.c);
      return j < list.length ? { ...it, t: list[j] } : it;
    });
    return { ...open.draft, items };
  }

  /** Move from the pack into the hold so it covers goods. False when the pack cannot. */
  function growHold(goods) {
    const want = holdFor([{ items: Object.entries(heldCounts().items).map(([c, n]) => ({ c, n })), currants: heldCounts().currants }, goods]);
    const have = heldCounts();
    const pc = engine.pc;
    const splits = {};
    for (const [c, n] of Object.entries(want.items)) {
      const more = n - (have.items[c] || 0);
      if (more <= 0) continue;
      const split = splitFromHome(more, { pack: countItem(engine.inv, c), home: homePlain(c), picked: homePick.get(c) });
      if (!split) return false;
      // #544: a bag leaves only empty; asked last, the empty ones are lined up to be the ones that go.
      if (bagsHold(c, split.pack)) return false;
      splits[c] = split;
    }
    if (want.currants - have.currants > n0(pc?.currants)) return false;
    if (!saved.hold) saved.hold = { trade: open.id, with: { ...open.with }, items: {}, currants: 0 };
    for (const [c, n] of Object.entries(want.items)) {
      const fromHome = splits[c]?.home || 0;
      if (fromHome > 0) {
        // Storage's own leave it here (all or none), and the hold remembers where they go back to.
        if (engine.query?.('homeTakeFurniture', c, fromHome, engine) !== true) return false;
        saved.hold.items[c] = (saved.hold.items[c] || 0) + fromHome;
        (saved.hold.home ||= {})[c] = (saved.hold.home[c] || 0) + fromHome;
        homePick.delete(c);
      }
      const more = splits[c]?.pack || 0;
      if (more > 0) {
        chosenScriptsLast(c, goods);
        // #515: the stack dragged in gives them (its slot, its copy's wear and words).
        const ds = dragFrom.get(c);
        if (ds) takeDragged(engine, ds, Math.min(more, ds.count));
        else if (TOOL_CONDITION_CATALOG[c] && copyTagKind(c) !== 'script' && engine.toolState) {
          // #2306: move only unkept copy ranks last so kept-bag copies stay untouched.
          const free = keptCopies(c);
          if (free && free.length < countItem(engine.inv, c)) {
            const ranks = free.slice(-more);
            for (const rank of ranks) engine.query?.('packTakeUnit', c, rank, 1, engine);
            if (ranks.length === 1) takeToolCopy(engine.toolState, c, { copy: ranks[0] });
            else if (ranks.length > 1) pickToolCopies(engine.toolState, c, ranks);
          }
        }
        dragFrom.delete(c);
        const out = toolPointsOut(c, more);
        const words = toolTagsOut(c, more);
        removeItem(engine.inv, c, more);
        saved.hold.items[c] = n;
        if (out.length) (saved.hold.points ||= {})[c] = [...(saved.hold.points?.[c] || []), ...out];
        // A copy keeps its words in the hold too, lined up with its wear (goodsWithHeldTags sends them).
        if (words.length) (saved.hold.tags ||= {})[c] = [...(saved.hold.tags?.[c] || []), ...words];
      }
    }
    const moreCur = want.currants - have.currants;
    if (moreCur > 0) {
      pc.currants -= moreCur;
      noteCurrants(pc, -moreCur, 'trade', { l: TRADE_HELD });
      saved.hold.currants = want.currants;
    }
    engine.updateHud?.();
    return true;
  }

  /** Give back what no offer the server could still swap asks for. */
  function shrinkHold() {
    if (!open || !saved.hold || saved.hold.trade !== open.id) return;
    const want = holdFor([open.mine.goods, ...open.pending.values()]);
    let moved = false;
    for (const [c, n] of Object.entries(saved.hold.items)) {
      const extra = n - (want.items[c] || 0);
      if (extra > 0) {
        const fromHome = Math.min(extra, n0(saved.hold.home?.[c]));
        giveBack(c, extra, fromHome);
        if (fromHome) {
          saved.hold.home[c] -= fromHome;
          if (!saved.hold.home[c]) delete saved.hold.home[c];
          if (!Object.keys(saved.hold.home).length) delete saved.hold.home;
        }
        const held = saved.hold.points?.[c];
        if (held?.length) toolPointsIn(c, held.splice(held.length - Math.min(extra, held.length)));
        const words = saved.hold.tags?.[c];
        if (words?.length) toolTagsIn(c, words.splice(words.length - Math.min(extra, words.length)));
        moved = true;
        if (want.items[c]) saved.hold.items[c] = want.items[c];
        else delete saved.hold.items[c];
      }
    }
    const extraCur = saved.hold.currants - want.currants;
    if (extraCur > 0) {
      engine.pc.currants += extraCur;
      noteCurrants(engine.pc, extraCur, 'trade', { l: TRADE_HELD, back: true });
      saved.hold.currants = want.currants;
      moved = true;
    }
    if (moved) {
      engine.updateHud?.();
      engine.save?.();
    }
  }

  /** Everything held goes back to the pack (cancel, void): the source's rollback prompt when items return. */
  function returnHold(tradeId) {
    const hold = saved.hold;
    if (!hold || (tradeId && hold.trade !== tradeId)) return;
    saved.hold = null;
    for (const [c, n] of Object.entries(hold.items)) {
      if (n <= 0) continue;
      giveBack(c, n, hold.home?.[c]);
      toolPointsIn(c, (hold.points?.[c] || []).slice(0, n));
      toolTagsIn(c, (hold.tags?.[c] || []).slice(0, n));
    }
    if (hold.currants > 0) {
      engine.pc.currants += hold.currants;
      noteCurrants(engine.pc, hold.currants, 'trade', { l: TRADE_HELD, back: true });
    }
    engine.updateHud?.();
    engine.save?.();
    const text = returnedLine(hold.items, table, itemLabel);
    if (text) {
      // inc_trading.js rollback 327-334: a prompt with OK, 5 s.
      engine.prompt?.({ text, choices: [{ label: TRADE_TEXT.ok, value: 'ok' }], timeout: 5 });
      engine.pushActivity?.(text);
    }
    publish();
  }

  // —— Offers ——
  function latestSent() {
    let v = 0;
    let g = null;
    for (const [pv, pg] of open.pending) if (pv > v) { v = pv; g = pg; }
    return g || open.mine.goods;
  }

  function editDraft(goods) {
    if (!open || open.sealed || open.mine.accepted) return;
    // Home storage's plain pieces back an offer beside the pack.
    const stock = { ...(engine.inv || {}) };
    for (const c of Object.keys(countsOf(goods))) if (homePlain(c)) stock[c] = n0(stock[c]) + homePlain(c);
    const why = backedBy(goods, stock, engine.pc?.currants, saved.hold?.trade === open.id ? saved.hold : null);
    if (why) {
      line(why, 'error');
      render();
      return;
    }
    open.draft = normalizeGoods(goods);
    // A piece picked from home storage and taken out again before it was sent is no longer picked.
    for (const [c, n] of [...homePick]) {
      const waiting = Math.max(0, (countsOf(open.draft)[c] || 0) - (saved.hold?.trade === open.id ? n0(saved.hold.items[c]) : 0));
      if (n > waiting) homePick.set(c, waiting);
    }
    render();
    if (sendTimer) clearTimeout(sendTimer);
    sendTimer = setTimeout(() => {
      sendTimer = null;
      sendNext();
    }, SEND_DEBOUNCE_MS);
  }

  function addFromPack(c, tag = undefined, { ds = null, home = false } = {}) {
    if (!open || open.sealed || open.mine.accepted) return;
    if (!table) {
      loadTable();
      return;
    }
    const reason = untradeableReason(c, table);
    if (reason) {
      line(reason, 'error');
      return;
    }
    // Added from the storage list, or from the pack: each gives its own (home storage's plain pieces only).
    const pending = Math.max(0, (countsOf(open.draft)[c] || 0) - (saved.hold?.trade === open.id ? n0(saved.hold.items[c]) : 0));
    const freeCopies = !home && !ds && TOOL_CONDITION_CATALOG[c] ? keptCopies(c) : null;
    const kept = home
      ? ''
      : keptWhy(c, {
        n: pending + 1,
        ...(freeCopies ? { copies: freeCopies } : { copy: ds?.pick?.copy ?? null }),
        container: ds?.place?.container || '',
      });
    if (kept) {
      line(kept, 'error');
      return;
    }
    const maxFree = freeCopies ? freeCopies.length : keptLeaves(c, { copy: ds?.pick?.copy ?? null });
    const left = home ? leftOf(c).home : Math.min(leftOf(c).pack, maxFree - pending);
    if (left <= 0) {
      line(TRADE_TEXT.notEnough, 'error');
      return;
    }
    const n = Math.min(left, slotMax(c, table), ds ? draggedCount(engine, ds) : Infinity);
    // #544: only empty bags go (inc_trading.js 465-469), the bags offered and not yet held counted too.
    if (!home && bagsHold(c, (countsOf(open.draft)[c] || 0) - n0(saved.hold?.items?.[c]) - n0(homePick.get(c)) + n)) {
      line(TRADE_TEXT.bagHolds, 'error');
      return;
    }
    // A dragged script is that script (its words ride on its slot, chosenTags).
    if (tag === undefined && ds?.pick && copyTagKind(c) === 'script') tag = ds.pick.t;
    // Each tool wears on its own (js/tools.js): the offered ones carry their own wear (the most worn of
    // them), a dragged one its own.
    const tracked = TOOL_CONDITION_CATALOG[c]
      ? (ds?.pick && n === 1
        ? ds.pick.r
        : freeCopies && freeCopies.length && engine.toolState
          ? toolCopies(engine.toolState, c)[freeCopies[freeCopies.length - 1]]?.remaining ?? leavingToolWear(engine.toolState, c, n)
          : leavingToolWear(engine.toolState, c, n))
      : null;
    const { goods, added, reason: why } = addToGoods(open.draft, c, n, table, { tool: tracked });
    if (!added) {
      line(why, 'error');
      return;
    }
    // A chosen script's words ride on its slot until the hold has it (chosenTags).
    if (tag != null) goods.items[goods.items.length - 1].t = tag;
    if (ds) dragFrom.set(c, ds);
    else dragFrom.delete(c);
    if (home) homePick.set(c, n0(homePick.get(c)) + added);
    editDraft(goods);
  }

  /** Sends the draft when it differs from the last offer sent: hold first, saved, then the offer. */
  async function sendNext() {
    if (!open || open.sending || open.sealed || open.closing) return;
    const goods = open.draft;
    if (sameGoods(goods, latestSent())) return;
    open.sending = true;
    const trade = open.id;
    if (!growHold(goods)) {
      open.sending = false;
      line(TRADE_TEXT.notEnough, 'error');
      open.draft = latestSent();
      render();
      return;
    }
    render();
    const ok = await persist(engine);
    if (!open || open.id !== trade) return;
    open.sending = false;
    if (!ok) {
      line(TRADE_TEXT.saveFailed, 'error');
      engine.toast?.(TRADE_TEXT.saveFailed, 3200);
      cancel();
      return;
    }
    open.sentV = Math.max(open.sentV, open.mine.v) + 1;
    const v = open.sentV;
    // Each one-copy slot carries the words of the copy the hold took for it (a Cubimal's name ...).
    const offer = goodsWithHeldTags(goods, saved.hold?.trade === trade ? saved.hold : null);
    open.pending.set(v, offer);
    if (!client.send('trade_offer', { trade, v, items: offer.items, currants: offer.currants })) {
      open.pending.delete(v);
      line(TRADE_TEXT.offline, 'error');
    }
    if (!sameGoods(open.draft, goods)) sendNext();
    else if (open.autoAccept) accept();
  }

  function accept() {
    if (!open || open.sealed || open.closing) return;
    if (open.sending || sendTimer || open.pending.size || !sameGoods(open.draft, open.mine.goods)) {
      // TradeDialog.as onOfferClick 837-850: an offer still on its way is accepted once it lands.
      open.autoAccept = true;
      if (sendTimer) {
        clearTimeout(sendTimer);
        sendTimer = null;
        sendNext();
      }
      return;
    }
    open.autoAccept = false;
    if (!client.send('trade_accept', { trade: open.id, mine: open.mine.v, seen: open.theirs.v })) line(TRADE_TEXT.offline, 'error');
  }

  function unlock() {
    if (!open || open.sealed) return;
    open.autoAccept = false;
    client.send('trade_unlock', { trade: open.id });
  }

  function cancel() {
    if (!open || open.sealed) return;
    open.closing = true;
    if (!client.send('trade_cancel', { trade: open.id })) {
      // Offline: the server ended it when the socket went; the hold comes back with the check on reconnect.
      close();
      return;
    }
    render();
  }

  // G383 inc_trading.js 188-205, 247: the other trader wears Tiny Speck's trading picture, 70 px,
  // 110 px over the head, until the trade ends (apiSendAnnouncementX: everyone but the wearer sees it).
  let tradingBubble = null;
  function showTradingBubble(withId) {
    tradingBubble?.stop();
    let last = null;
    tradingBubble = engine.PIXI ? playOverlay(engine.PIXI, 'trading', {
      layer: engine.fxLayer || engine.entityLayer,
      wh: 70,
      durationMs: 0,
      at: () => {
        const p = (client.players || []).find((x) => Number(x.id) === Number(withId));
        if (p) last = { x: Number(p.x) || 0, y: (Number(p.y) || 0) - 110 };
        return last || { x: -1e5, y: -1e5 };
      },
    }) : null;
  }

  function close() {
    if (sendTimer) clearTimeout(sendTimer);
    sendTimer = null;
    dragFrom.clear();
    homePick.clear();
    tradingBubble?.stop();
    tradingBubble = null;
    open = null;
    render();
  }

  // —— Trade requests (G329) ——
  /** Your open request's prompt uid (or '' when the prompt went), null when you have none. */
  let myRequest = null;
  /** Requests heard on this street: requester id -> prompt uid. */
  const heard = new Map();
  function requestData() {
    engine.setData?.('tradeRequest', myRequest !== null ? 'mine' : '');
    engine.setData?.('tradeRequestsHeard', [...heard.keys()].join(','));
  }
  function request() {
    if (!client.send('trade_request', {})) {
      engine.toast?.(TRADE_TEXT.offline, 2600);
      return false;
    }
    return true;
  }
  function endRequest() {
    return client.send('trade_request_cancel', {});
  }
  function acceptRequest(from) {
    const id = n0(from);
    if (!id) return false;
    if (open && !open.sealed) {
      engine.toast?.(TRADE_TEXT.busySelf, 2800);
      return false;
    }
    if (!holdEmpty(saved.hold)) {
      engine.toast?.(TRADE_TEXT.unsettled, 4200);
      client.send('trade_check', { trade: saved.hold.trade });
      return false;
    }
    loadTable();
    return client.send('trade_request_accept', { from: id });
  }
  const menu = document.getElementById?.('more-list');
  if (menu && !document.getElementById?.('trade-request-btn')) {
    const btn = el('button', { id: 'trade-request-btn', type: 'button', class: 'chrome-btn', title: TRADE_REQUEST_TEXT.menuTip, 'data-trade-request': '' }, TRADE_REQUEST_TEXT.menu);
    btn.addEventListener('click', () => request());
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(btn, before);
    else menu.append(btn);
  }

  client.on('msg:trade_requested', (msg) => {
    const from = n0(msg.from?.id);
    const text = String(msg.text || '');
    if (!from || !text) return;
    // Someone you block: the server never tells you (requests.go toStreet); nor does the game.
    if (msg.mine !== true && engine.query?.('realtimeHidden', from)) return;
    const timeout = Math.max(1, Math.min(300, n0(msg.timeout) || 300));
    if (msg.mine === true) {
      if (myRequest) engine.removePrompt?.(myRequest);
      // ActionRequestUI.as:76-83: your own line has End trade and the time left.
      myRequest = engine.prompt?.({
        text,
        choices: [{ label: TRADE_REQUEST_TEXT.end, value: 'end' }],
        timeout,
        onChoice: (v) => {
          myRequest = '';
          if (v === 'end') endRequest();
          requestData();
        },
        onTimeout: () => { myRequest = ''; },
      }) || '';
    } else {
      if (heard.has(from)) engine.removePrompt?.(heard.get(from));
      engine.pushActivity?.(text);
      const uid = engine.prompt?.({
        text,
        choices: [{ label: TRADE_REQUEST_TEXT.accept, value: 'accept' }, { label: TRADE_REQUEST_TEXT.notNow, value: 'no' }],
        timeout,
        onChoice: (v) => {
          heard.delete(from);
          requestData();
          if (v === 'accept') acceptRequest(from);
        },
        onTimeout: () => { heard.delete(from); requestData(); },
      });
      heard.set(from, uid || '');
    }
    requestData();
  });

  client.on('msg:trade_unrequested', (msg) => {
    const from = n0(msg.from);
    if (from && from === n0(client.me?.id)) {
      if (myRequest) engine.removePrompt?.(myRequest);
      myRequest = null;
    } else if (heard.has(from)) {
      const uid = heard.get(from);
      if (uid) engine.removePrompt?.(uid);
      heard.delete(from);
    }
    if (msg.text) engine.pushActivity?.(String(msg.text));
    requestData();
  });

  let requestStreet = '';
  client.on('roster', (r) => {
    const street = String(r?.street || '');
    if (street === requestStreet) return;
    requestStreet = street;
    // A new street: the requests heard on the last one are gone (location.js:895-950).
    for (const uid of heard.values()) if (uid) engine.removePrompt?.(uid);
    heard.clear();
    requestData();
  });

  // —— Starting ——
  function start(who) {
    if (open && !open.sealed) {
      engine.toast?.(TRADE_TEXT.busySelf, 2800);
      return true;
    }
    if (!holdEmpty(saved.hold)) {
      engine.toast?.(TRADE_TEXT.unsettled, 4200);
      client.send('trade_check', { trade: saved.hold.trade });
      return true;
    }
    loadTable();
    if (!client.send('trade_start', who)) engine.toast?.(TRADE_TEXT.offline, 2600);
    return true;
  }

  // —— Messages ——
  client.on('hello', () => {
    // A new socket: any trade open on the old one was ended by the server.
    if (open && !open.sealed) close();
    if (saved.hold && holdEmpty(saved.hold)) saved.hold = null;
    if (saved.hold) client.send('trade_check', { trade: saved.hold.trade });
  });

  client.on('msg:trade_open', (msg) => {
    const id = String(msg.trade || '');
    const withP = { id: n0(msg.with?.id), name: String(msg.with?.name || UNNAMED_PLAYER) };
    if (!id || !withP.id) return;
    if (!holdEmpty(saved.hold) && saved.hold.trade !== id) {
      // Items still held from an earlier trade: settle that first (inc_trading.js 99-104).
      client.send('trade_cancel', { trade: id });
      client.send('trade_check', { trade: saved.hold.trade });
      engine.toast?.(TRADE_TEXT.unsettled, 4200);
      return;
    }
    const resumed = open?.id === id;
    if (!resumed) {
      open = {
        id,
        with: withP,
        by: n0(msg.by),
        mine: { v: 0, goods: emptyGoods(), accepted: false },
        theirs: { v: 0, goods: emptyGoods(), accepted: false },
        draft: emptyGoods(),
        sentV: 0,
        pending: new Map(),
        sending: false,
        autoAccept: false,
        closing: false,
        sealed: null,
        lines: [],
      };
      line(TRADE_TEXT.begun(withP.name));
      engine.playSound?.('UI_PANEL_OPEN');
      showTradingBubble(withP.id);
    }
    loadTable();
    render();
  });

  client.on('msg:trade_state', (msg) => {
    if (!open || msg.trade !== open.id || open.sealed) return;
    const mine = { v: n0(msg.mine?.v), goods: normalizeGoods(msg.mine), accepted: msg.mine?.accepted === true };
    const theirs = { v: n0(msg.theirs?.v), goods: normalizeGoods(msg.theirs), accepted: msg.theirs?.accepted === true };
    const name = open.with.name;
    for (const l of changeLines(name, open.theirs.goods, theirs.goods, table, itemLabel)) line(l);
    for (const l of changeLines('You', open.mine.goods, mine.goods, table, itemLabel)) line(l);
    if (theirs.accepted !== open.theirs.accepted) line(`${name} ${theirs.accepted ? TRADE_TEXT.confirmed : TRADE_TEXT.theyEdit}`);
    if (mine.accepted !== open.mine.accepted) line(`You ${mine.accepted ? TRADE_TEXT.confirmed : TRADE_TEXT.youEdit}`);
    open.mine = mine;
    open.theirs = theirs;
    open.settling = msg.settling === true;
    open.sentV = Math.max(open.sentV, mine.v);
    for (const v of [...open.pending.keys()]) if (v <= mine.v || v === n0(msg.rejected)) open.pending.delete(v);
    if (msg.rejected) {
      open.autoAccept = false;
      open.draft = latestSent();
    } else if (!open.pending.size && !open.sending && !sendTimer && mine.accepted) {
      open.draft = mine.goods;
    }
    shrinkHold();
    render();
    if (open.autoAccept && !open.pending.size && !open.sending && !sendTimer && sameGoods(open.draft, open.mine.goods)) accept();
  });

  client.on('msg:trade_cancel', (msg) => {
    const id = String(msg.trade || '');
    if (msg.by?.name) {
      // inc_trading.js 268-275: "<name> canceled their trade with you." [Oh well], 10 s.
      const text = TRADE_TEXT.canceled(String(msg.by.name));
      engine.prompt?.({ text, choices: [{ label: TRADE_TEXT.ohWell, value: 'ok' }], timeout: 10 });
      engine.pushActivity?.(text);
    }
    if (open?.id === id) close();
    returnHold(id);
  });

  client.on('msg:trade_void', (msg) => {
    const id = String(msg.trade || '');
    if (open?.id === id && !open.sealed) close();
    returnHold(id);
  });

  client.on('msg:trade_done', (msg) => applyDone(msg));

  client.on('msg:trade_activity', (msg) => {
    const text = String(msg.text || '');
    if (!text) return;
    engine.pushActivity?.(text);
    engine.toast?.(text, 3200);
  });

  client.on('error', ({ code, message }) => {
    if (code !== 'trade' || !message) return;
    if (open && !open.sealed) {
      open.autoAccept = false;
      open.closing = false;
      line(message, 'error');
      render();
    } else {
      engine.toast?.(message, 3200);
      engine.pushActivity?.(message);
    }
  });

  client.on('state', () => { if (open) render(); });

  async function applyDone(msg) {
    const id = String(msg.trade || '');
    if (!id) return;
    if (saved.applied.includes(id)) {
      if (await persist(engine)) client.send('trade_ack', { trade: id });
      return;
    }
    const withP = { id: n0(msg.with?.id), name: String(msg.with?.name || UNNAMED_PLAYER) };
    const hold = saved.hold?.trade === id ? saved.hold : null;
    if (!hold && Object.keys(countsOf(normalizeGoods(msg.gave))).length) console.warn('[trade] done without its hold', id);
    const s = settleDone(hold, msg);
    const inv = engine.inv;
    // What the trade left of a piece from home storage goes back there, not into the pack.
    const gaveCounts = countsOf(normalizeGoods(msg.gave));
    for (const [c, n] of Object.entries(hold?.home || {})) {
      const back = Math.min(n, n0(hold.items[c]) - (gaveCounts[c] || 0));
      if (!(back > 0)) continue;
      s.pack[c] = (s.pack[c] || 0) - back;
      giveBack(c, back, back);
    }
    for (const [c, n] of Object.entries(s.pack)) {
      if (n > 0) addItem(inv, c, n);
      else if (n < 0) {
        const pack = Math.min(countItem(inv, c), -n);
        removeItem(inv, c, pack);
        // A save from before the hold may still show the piece in home storage.
        const rest = Math.min(-n - pack, homePlain(c));
        if (rest > 0) engine.query?.('homeTakeFurniture', c, rest, engine);
      }
    }
    // Held tools the trade did not take come back with their own wear: the given ones were the most
    // worn (the offer carried that wear: leavingToolWear), the rest return (the newest copies, before what came).
    for (const [c, list] of Object.entries(hold?.points || {})) {
      const gaveN = Math.min(list.length, (countsOf(normalizeGoods(msg.gave))[c] || 0));
      // A class whose copies keep their words went slot by slot, in hold order (goodsWithHeldTags):
      // the first ones held were given. Any other tool: the given ones were the most worn.
      const back = copyTagKind(c) ? list.slice(gaveN) : [...list].sort((a, b) => a - b).slice(gaveN);
      const got = countsOf(normalizeGoods(msg.got))[c] || 0;
      if (!back.length || !engine.toolState) continue;
      const n = toolCopies(engine.toolState, c).length;
      back.forEach((r, k) => setToolRemaining(engine.toolState, c, r, { copy: n - got - back.length + k }));
    }
    for (const [c, list] of Object.entries(hold?.tags || {})) {
      const gaveN = Math.min(list.length, (countsOf(normalizeGoods(msg.gave))[c] || 0));
      const back = list.slice(gaveN);
      const got = countsOf(normalizeGoods(msg.got))[c] || 0;
      if (!back.length || !engine.toolState) continue;
      const n = toolCopies(engine.toolState, c).length;
      back.forEach((t, k) => setCopyTag(engine.toolState, c, n - got - back.length + k, t ?? null));
    }
    engine.pc.currants = Math.max(0, n0(engine.pc.currants) + s.currants);
    // The held currants come off the ledger's line; what the trade really moved is written in its place.
    noteCurrants(engine.pc, n0(hold?.currants), 'trade', { l: TRADE_HELD, back: true });
    noteCurrants(engine.pc, -normalizeGoods(msg.gave).currants, 'trade', { l: `Trade with ${withP.name}` });
    noteCurrants(engine.pc, normalizeGoods(msg.got).currants, 'trade', { l: `Trade with ${withP.name}` });
    // A traded tool keeps its wear (the source carried tool_state): the ones that came take the
    // sender's points; the ones you had keep their own (js/tools.js copies).
    const gotCounts = countsOf(normalizeGoods(msg.got));
    const gotItems = normalizeGoods(msg.got).items;
    for (const t of s.tools) {
      if (!TOOL_CONDITION_CATALOG[t.c] || !engine.toolState || !(gotCounts[t.c] > 0)) continue;
      if (copyTagKind(t.c)) continue;
      receiveToolCopy(engine.toolState, t.c, t.r, gotCounts[t.c]);
    }
    // Copies that keep their words came one to a slot: each takes its own wear and words, in slot order.
    for (const c of Object.keys(gotCounts)) {
      if (!copyTagKind(c) || !engine.toolState) continue;
      const list = [];
      for (const it of gotItems) if (it.c === c) for (let k = 0; k < it.n; k += 1) list.push({ r: it.r ?? null, t: it.n === 1 ? it.t ?? null : null });
      receiveToolCopies(engine.toolState, c, list);
    }
    if (hold) saved.hold = null;
    saved.applied = [...saved.applied, id].slice(-APPLIED_KEEP);
    const gave = normalizeGoods(msg.gave);
    const got = normalizeGoods(msg.got);
    // trading_transfer 1122-1129: players_traded counts a trade where something moved.
    if (gave.items.length || gave.currants || got.items.length || got.currants) engine.achievement?.(`players_traded:${withP.id}`, 1);
    engine.updateHud?.();
    const text = completeLine(withP.name, gave, got, table, itemLabel);
    engine.pushActivity?.(text);
    engine.playSound?.('TRADE_COMPLETED');
    if (!open || open.id !== id) {
      open = { id, with: withP, mine: { v: 0, goods: gave, accepted: true }, theirs: { v: 0, goods: got, accepted: true }, draft: gave, pending: new Map(), lines: [] };
    }
    open.sealed = { gave, got };
    line(text);
    render();
    if (await persist(engine)) client.send('trade_ack', { trade: id });
  }

  return {
    client,
    get open() { return open; },
    get hold() { return saved.hold; },
    get applied() { return saved.applied; },
    get table() { return table; },
    start,
    request,
    endRequest,
    acceptRequest,
    get requesting() { return myRequest !== null; },
    get requestsHeard() { return [...heard.keys()]; },
    addFromPack,
    editDraft,
    accept,
    unlock,
    cancel,
    close,
    lines: () => (open ? open.lines.map((l) => l.text) : []),
    /** QA: the pack counts and purse the trade works on, and the hold. */
    snapshot: () => ({ inv: { ...(engine.inv || {}) }, currants: engine.pc?.currants ?? 0, hold: saved.hold ? JSON.parse(JSON.stringify(saved.hold)) : null }),
    tick() {
      // The pack can change under an open window (a pickup, a meal): redraw the strip now and then.
      if (!open || open.sealed || win.hidden) return;
      const key = JSON.stringify([engine.inv, homeGoods()]);
      if (key !== open.packKey) {
        open.packKey = key;
        renderPack();
      }
    },
    verb(target) {
      return { id: TRADE_VERB, label: TRADE_TEXT.verb, tooltip: TRADE_TEXT.verbTip, enabled: true, reason: '', durationMs: 0, sort: 200 };
    },
    command(text) {
      const cmd = tradeCommand(text);
      if (!cmd) return null;
      if (cmd.kind === 'usage') {
        engine.toast?.(TRADE_TEXT.usage, 3000);
        return true;
      }
      return start({ name: cmd.name });
    },
  };
}

let session = null;
let guard = false;

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleTrade = session;
  return session;
}

export const tradeFeature = {
  id: TRADE_FEATURE_ID,

  init(engine) {
    multiplayer = engine?.mode === 'multiplayer';
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick();
  },

  /** Another player's Glitch (pc_remote, drawn by realtime and party): its menu plus Offer to Trade. */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== TRADE_VERB), session.verb(target)];
  },

  runVerbOverride(target, verbId) {
    if (verbId !== TRADE_VERB || !session || !target?.playerId) return null;
    return session.start({ id: target.playerId });
  },

  /** /trade <name>. */
  chatCommand(text, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    return s ? s.command(text) : null;
  },

  /** The pack popover's Add to trade, while a trade window is open on your side. */
  packVerbs(classTsid) {
    const o = session?.open;
    if (!o || o.sealed || o.mine?.accepted) return null;
    const reason = session.table ? untradeableReason(classTsid, session.table) : '';
    return [{ id: 'trade_add', label: 'Add to trade', enabled: !reason, reason, tooltip: 'Put this in the trade window' }];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (verbId !== 'trade_add' || !session?.open) return false;
    // #975: a copy's own card offers that copy (its street, its words, its wear), as a drag of its slot
    // does (#515); Glitch traded the itemstack chosen (inc_trading.js trading_add_item 364 takes its tsid).
    const copy = opts?.copy;
    if (copy != null && engine?.toolState) {
      const at = engine.query?.('packFocused', classTsid, engine);
      const ds = draggedStack(engine, { from: 'pack', cls: classTsid, count: at?.count || 1, copy, container: at?.container, index: at?.index });
      if (ds?.pick) {
        session.addFromPack(classTsid, undefined, { ds });
        return true;
      }
    }
    session.addFromPack(classTsid);
    return true;
  },

  /**
   * G334: a ledger spend the realtime server made for this player (a Party
   * Pack, the Party ATM's currants: party_spaces.go), remembered with the
   * trades the save has applied so the site counts it once (LedgerSpend.php).
   * True the first time (the caller applies it), false when already applied.
   */
  ledgerReceipt(id, engine) {
    if (!multiplayer || typeof id !== 'string' || !id || id.length > 40) return null;
    if (saved.applied.includes(id) || stampKnown(id)) return false;
    saved.applied = [...saved.applied, id].slice(-APPLIED_KEEP);
    // R3: listed in every write until one holding it lands (the site stamps it by id then).
    stamping = [...stamping, id].slice(-STAMP_MAX);
    // #1086: the write that stamps it goes once the caller has applied it (true means "apply it now"), never
    // before: a write made here listed the id with the pack as it was, so the site counted the drop (or the
    // take) and saw the bag still held, one more than it could account for, and clamped a real one.
    const target = engine?.save ? engine : stampEngine;
    queueMicrotask(() => confirmStamps(target));
    return true;
  },

  save() {
    if (!multiplayer) return undefined;
    if (!saved.hold && !saved.applied.length && !stamping.length) return undefined;
    // The site stamps what `applied` lists (LedgerMath::applied): every receipt not yet stamped goes in.
    const applied = [...stamping.filter((id) => !saved.applied.includes(id)), ...saved.applied];
    return stamping.length ? { hold: saved.hold, applied, stamp: [...stamping] } : { hold: saved.hold, applied: saved.applied };
  },

  restore(slice, engine) {
    multiplayer = engine?.mode === 'multiplayer';
    saved = multiplayer ? normalizeSlice(slice) : normalizeSlice(null);
    stamping = multiplayer && Array.isArray(slice?.stamp) ? slice.stamp.filter((t) => typeof t === 'string' && t && t.length <= 40).slice(-STAMP_MAX) : [];
    stampedAt.clear();
    stampEngine = multiplayer && engine?.save ? engine : null;
    if (stamping.length) confirmStamps(stampEngine);
  },
};
