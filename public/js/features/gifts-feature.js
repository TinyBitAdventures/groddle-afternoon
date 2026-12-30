/**
 * Giving things to another player in multiplayer (register G332): the pack's
 * Give verb, a written Note given with its writing, and the Gift Box you
 * wrap, give and the receiver unwraps. The server is
 * groddle-afternoon-server/gifts.go (its header lists the messages and the
 * source rules); the site's ledger moves the goods (src/LedgerGift.php); the
 * pure rules and words are js/gifts.js.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * this feature does nothing: no verbs, no windows, no save slice.
 *
 * - Click another player's Glitch for Give (the player menu, extended
 *   through verbOverride as trade-feature does), or a pack item's Give to…:
 *   the Give window picks who (the players on your street) and what (a
 *   stack and how many, a written note, a wrapped Gift Box). Nothing leaves
 *   the pack until the server says the site's ledger moved it (gift_given);
 *   the receiver's game adds it on gift_got. Each applies the op once
 *   through the trade slice's applied list (ledgerReceipt), and on every
 *   connect asks the site for gives it has not applied (a missed answer).
 * - A Wrappable Gift Box in the pack: Wrap (up to three stacks go inside),
 *   Recycle (four Sheets of Paper). A wrapped Gift Box: Unwrap, or give it.
 *   What is inside a wrapped box lives in this feature's slice under the box's
 *   id, and each bag_gift_box_wrapped copy in the pack carries that id (#1094,
 *   js/gifts.js giftTag on js/tools.js tags), so a box is its own wherever it
 *   goes in the player's keeping: a cabinet or a bag keeps the id and the slice
 *   keeps what is inside; #1073: Drop sets one down whole, what is inside and
 *   who gave it with it, the player's own as a bag with things in it is
 *   (packWholeOut / packWholeIn, game.js dropWholeStack). Nothing ever trims the
 *   slice to the pack's count (#1094: that threw away the newest box's
 *   contents when a box left by a path that did not tell the slice).
 * - Counts: items_given:<class> for the giver ({ to, toLevel, count }: the
 *   QUESTS lane's kindly_randomness and hand-out quests read it), and
 *   items_received:<class> for the receiver (takeable.js 278-281).
 *
 * - #1586: a bag goes whole, with what it holds (takeable.js 276 addItemStack(this)), the very bag
 *   chosen (its pack key, root R76): the giver's pack lets go of it and exactly what the ledger moved
 *   when the server answers (bags-feature packTakeBag), and it arrives in the receiver's pack holding
 *   the same slots (packGiveBag). An empty bag goes by its count, the chosen one marked to leave
 *   (packBagLeaves), so of two bags of a class the one given is the one picked.
 *
 * - Drag a pack stack onto another player's Glitch (the source's "Or, drag
 *   item to player"): the tip says Give, and the drop opens the Give window
 *   for that player with that stack picked (a target of js/drop-targets.js, R9).
 *
 * QA: canvas data giftState (none|open|wrap|sending), giftLast, giftBoxes,
 * giftDrag (none|dragging|over:<id>); window.groddleGifts.
 */

import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, listPackSlots, removeItem } from '../inventory.js?v=f2b875a0';
import { keptLeaves, keptWhy } from '../kept-items.js?v=2c76e80b';
import { TOOL_CONDITION_CATALOG, copyTag, copyTagKind, copyTags, leavingCopyTag, leavingToolWear, receiveToolCopy, setCopyTag, takeToolCopy } from '../tools.js?v=efaa113d';
import { scriptFromTag, scriptLabel } from '../teleportation.js?v=e1d74a64';
import { copyPicks, copyWire, markLeaving, packPicks, takeCopies } from '../copy-picks.js?v=54c7e80a';
import { isBagClass, unitPlaces, unitRankAt } from '../pack-slots.js?v=72edcf38';
import { createMinnAccount } from '../minn-account.js?v=90e67123';
import { createItemPicker } from '../ui/item-picker.js?v=6540e2e8';
import { countStart } from '../ui/count-chooser.js?v=2c09f704';
// The same key as features/index.js: one module instance holds the carried notes.
import { carriedNoteList, giveCarriedNote, takeCarriedNote, writtenCarriedNotes } from './street-furniture-feature.js?v=9441d643';
import { noteDropWire } from '../ground-notes.js?v=1393e1f7';
import {
  BOX_KEEP,
  BOX_SLOTS,
  GIFT_BOX,
  GIFT_NOTE,
  GIFT_PAPER,
  GIFT_TEXT,
  GIFT_WRAPPED,
  RECYCLE_PAPER,
  bagGiveReason,
  GIFT_HOLDS,
  GIFT_HOLDS_VERB,
  boxReason,
  findBox,
  formatStack,
  giftEffects,
  giftTag,
  giftTagId,
  giveReason,
  normalizeGift,
  normalizeGiftsSlice,
  stackMax,
  unwrapGrowl,
  boxStack,
  stackBox,
  unwrapPack,
  withGiftBox,
  wrapBox,
} from '../gifts.js?v=aee49910';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { registerDropTarget } from '../drop-targets.js?v=ccad6d32';
import { keptLine } from '../kept-with-you.js?v=62cbfd95';
import { draggedHere, draggedStack } from '../drag-stack.js?v=735e5469';
import { ownGroundPlaces } from '../ground-stacks.js?v=22792362';
import { copyIcon } from '../books.js?v=36d137e2';

export const GIFTS_FEATURE_ID = 'gifts';
export const GIFT_VERB = 'gift_give';
const TABLE_URL = 'assets/content/trade-items.json';
const SYNC_EVERY_MS = 60000;

let slice = normalizeGiftsSlice(null);
let multiplayer = false;
/** The gifts session (multiplayer with a page): a box under a give in flight stays put. */
let session = null;

// —— #1094: each wrapped box is its own, by its id ——

/**
 * Every box id named by a wrapped box kept outside the pack: the home's cabinets and display boxes (and
 * the bags in them), packed Moving Boxes (features' storedStacksOf), and the player's own floors
 * (js/ground-stacks.js ownGroundPlaces). A box whose stack names it there is not the pack's to take.
 */
function storedBoxIds(engine) {
  const ids = new Set();
  const walk = (rows, depth = 0) => {
    for (const r of Array.isArray(rows) ? rows : []) {
      if (!r || typeof r !== 'object') continue;
      if ((r.classTsid ?? r.cls) === GIFT_WRAPPED && Array.isArray(r.tags)) {
        for (const t of r.tags) {
          const id = giftTagId(t);
          if (id) ids.add(id);
        }
      }
      if (depth < 3 && Array.isArray(r.contents)) walk(r.contents, depth + 1);
    }
  };
  walk(engine?.collect?.('storedStacksOf', GIFT_WRAPPED, engine));
  for (const rows of Object.values(ownGroundPlaces(engine))) walk(rows);
  return ids;
}

/** The pack's wrapped copies' words in pack order, or null without per-copy state (an engine with no toolState). */
function packTags(engine) {
  if (!engine?.toolState) return null;
  return countItem(engine.inv || {}, GIFT_WRAPPED) > 0 ? copyTags(engine.toolState, GIFT_WRAPPED) : [];
}

/**
 * The box each wrapped copy in the pack is, in pack order (null for a copy with none: a box lost before).
 * A copy that names no box the slice holds (a save from before #1094, a path that moved only the count)
 * takes the first box no copy names and no stack kept elsewhere names, in the slice's order, so an older
 * save's list maps to its boxes in pack order. It never drops a box: a box that is nowhere in the pack
 * stays in the slice (it may lie in a cabinet). Without per-copy state, the first boxes, one per copy.
 */
function bindPack(engine) {
  const n = countItem(engine?.inv || {}, GIFT_WRAPPED);
  const tags = packTags(engine);
  if (!tags) return Array.from({ length: n }, (_, i) => slice.boxes[i] || null);
  const byId = new Map(slice.boxes.map((b) => [b.id, b]));
  const held = tags.map(() => null);
  const claimed = new Set();
  const loose = [];
  tags.forEach((t, i) => {
    const id = giftTagId(t);
    if (id && byId.has(id) && !claimed.has(id)) {
      claimed.add(id);
      held[i] = byId.get(id);
    } else loose.push(i);
  });
  if (!loose.length) return held;
  let spare = [];
  if (slice.boxes.length > claimed.size) {
    const elsewhere = storedBoxIds(engine);
    spare = slice.boxes.filter((b) => !claimed.has(b.id) && !elsewhere.has(b.id));
  }
  for (const i of loose) {
    const b = spare.shift() || null;
    held[i] = b;
    const t = b ? giftTag(b) : null;
    if (JSON.stringify(tags[i] ?? null) !== JSON.stringify(t)) setCopyTag(engine.toolState, GIFT_WRAPPED, i, t);
  }
  return held;
}

/** A box on its way down to a street (features/drops-mp-feature.js): the server's answer takes it out of the pack. */
function goingDown(engine, id) {
  return engine?.query?.('presentGoingDown', id, engine) === true;
}

/** The copy whose menu is open (bags-feature packFocused), as an index into the pack's wrapped copies, or -1. */
function focusedCopy(engine) {
  const at = engine.query?.('packFocused', GIFT_WRAPPED, engine);
  const layout = at ? engine.query?.('packLayout', engine) : null;
  return layout ? unitRankAt(layout, GIFT_WRAPPED, at.container, at.index) : -1;
}

/** The boxes in the pack, in pack order. */
function heldBoxes(engine) {
  return bindPack(engine).filter(Boolean);
}

/** The slice index of the box a give or a Butler answer names: by its id, else a box in the pack with the same contents. */
function findHeld(engine, ref, items) {
  if (ref) {
    const i = slice.boxes.findIndex((b) => b.id === ref);
    if (i >= 0) return i;
  }
  const held = heldBoxes(engine);
  const j = findBox(held, '', items);
  return j >= 0 ? slice.boxes.indexOf(held[j]) : -1;
}

/** One wrapped copy out of the pack: the one that is box `id` (its words go with it), else the last. */
function takeBoxCopy(engine, id) {
  if (countItem(engine.inv, GIFT_WRAPPED) < 1) return false;
  const tags = packTags(engine);
  if (tags) {
    bindPack(engine);
    const i = copyTags(engine.toolState, GIFT_WRAPPED).findIndex((t) => giftTagId(t) === id);
    if (i >= 0) takeToolCopy(engine.toolState, GIFT_WRAPPED, { copy: i });
  }
  removeItem(engine.inv, GIFT_WRAPPED, 1);
  return true;
}

/** One wrapped copy into the pack, naming `box` (null: a box with nothing known inside). */
function addBoxCopy(engine, box) {
  addItem(engine.inv, GIFT_WRAPPED, 1);
  if (engine.toolState) setCopyTag(engine.toolState, GIFT_WRAPPED, countItem(engine.inv, GIFT_WRAPPED) - 1, box ? giftTag(box) : null);
}

/** Take a box out of the slice (by identity). */
function dropFromSlice(box) {
  const i = slice.boxes.indexOf(box);
  if (i >= 0) slice.boxes.splice(i, 1);
}

const STYLE = `
.gift-win { position: fixed; z-index: calc(var(--z-dialog) + 5); left: 50%; top: calc(10vh + var(--safe-t, 0px)); transform: translateX(-50%); width: min(520px, calc(100vw - 32px)); max-height: calc(82vh - var(--safe-t, 0px)); overflow-y: auto; box-sizing: border-box;
  border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3), 0 0 0 1px color-mix(in srgb, var(--c-violet-50) 18%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); pointer-events: auto; }
.gift-win[hidden] { display: none; }
.gift-head { display: flex; gap: var(--sp-5); align-items: flex-start; padding: 0.8rem var(--sp-7) 0.3rem; }
.gift-head h2 { margin: 0; font: 700 var(--fs-lg)/var(--lh-snug) var(--font-ui); color: var(--c-violet-36); }
.gift-head p { margin: var(--sp-1) 0 0; color: var(--text-muted); font-size: var(--fs-sm); }
.gift-x { margin-left: auto; border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); }
.gift-x:hover { background: var(--surface-lilac); color: var(--c-violet-36); }
.gift-sec { padding: var(--sp-3) var(--sp-7) 0; }
.gift-sec h3 { margin: 0 0 0.3rem; font: 700 var(--fs-sm)/var(--lh-snug) var(--font-system); color: var(--c-sand-42); }
.gift-list { display: flex; flex-wrap: wrap; gap: 0.3rem; max-height: 9.5rem; overflow-y: auto; }
.gift-list button { display: inline-flex; align-items: center; gap: var(--sp-2); font: 600 var(--fs-xs)/var(--lh-tight) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: 0.18rem 0.55rem 0.18rem var(--sp-2); cursor: pointer; color: var(--text-heading); background: var(--surface-lilac); box-shadow: inset 0 0 0 1px var(--c-mauve-85); max-width: 100%; }
.gift-list button.is-who { padding: var(--sp-2) 0.7rem; }
.gift-list button img { width: 22px; height: 22px; object-fit: contain; }
.gift-list button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gift-list button[aria-pressed="true"] { background: var(--c-violet-50); color: var(--text-inverse); box-shadow: none; }
.gift-list button[aria-disabled="true"] { opacity: 0.45; cursor: not-allowed; }
.gift-none { color: var(--text-subtle); font-size: var(--fs-sm); }
/* #141: the recipient sits with the amount, just above Give (the picker's How many is right above it). */
.gift-sec.gift-to { margin-top: var(--sp-3); }
.gift-sec.gift-to .gift-list { max-height: 5.2rem; }
@media (max-height: 560px) { .gift-win { top: calc(4vh + var(--safe-t, 0px)); max-height: calc(92vh - var(--safe-t, 0px) - var(--safe-b, 0px)); } }
.gift-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--sp-3); }
.gift-slot { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 4.2rem; border-radius: var(--radius-md); background: var(--surface-card); box-shadow: inset 0 0 0 1px var(--c-sand-90); padding: 0.2rem; font-size: var(--fs-xs); text-align: center; }
.gift-slot img { width: 32px; height: 32px; object-fit: contain; }
.gift-slot .gift-tools { display: flex; gap: var(--sp-1); margin-top: var(--sp-1); }
.gift-slot button { font: 700 var(--fs-xs)/var(--lh-none) var(--font-system); border: 0; border-radius: var(--radius-sm); width: 1.25rem; height: 1.15rem; cursor: pointer; color: var(--text-heading); background: var(--surface-parchment); }
.gift-slot.is-empty { color: var(--c-sand-75); font-size: var(--fs-xl); }
.gift-status { margin: var(--sp-4) var(--sp-7) 0; min-height: 1.2em; font-size: var(--fs-sm); color: var(--c-mauve-40); }
.gift-status.is-error { color: var(--text-danger); }
.gift-foot { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-5) var(--sp-7) 0.8rem; justify-content: flex-end; flex-wrap: wrap; }
.gift-foot button { font: 700 var(--fs-sm)/var(--lh-tight) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: 0.42rem 0.95rem; cursor: pointer; color: var(--text-inverse); background: var(--c-violet-50); box-shadow: var(--shadow-1); }
.gift-foot button.is-quiet { color: var(--text-heading); background: var(--surface-parchment); }
.gift-foot button:disabled { opacity: 0.5; cursor: default; }
.gift-drag-tip { position: fixed; z-index: calc(var(--z-dialog) + 6); pointer-events: none; transform: translate(14px, 10px); padding: 0.2rem 0.55rem; border-radius: var(--radius-sm); background: var(--surface-card); color: var(--text);
  box-shadow: 0 2px 6px color-mix(in srgb, var(--c-mauve-22) 30%, transparent); font: 700 var(--fs-sm)/var(--lh-snug) var(--font-system); white-space: nowrap; }
.gift-drag-tip[hidden] { display: none; }
.gift-drag-tip.is-no { color: var(--c-red-53d); }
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

function icon(c, t) {
  const img = el('img', { src: iconFor(c, t), alt: '' });
  img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
  return img;
}

/** The source's names and words for the two Gift Box classes, for the pack (multiplayer only). */
function ensureGiftItems() {
  if (!ITEM_CATALOG[GIFT_BOX] || ITEM_CATALOG[GIFT_BOX].label !== 'Wrappable Gift Box') {
    ensureItem(GIFT_BOX, { label: 'Wrappable Gift Box', namePlural: 'Wrappable Gift Boxes', desc: "An empty box, filled with promise. Not really, it's filled with nothing, but once someone (the gifter) fills it with something (the gift), wraps it, and gives it to another (the giftee) it will be filled with joy. Each box can take three stacks of joy (or three stacks of anything, in fact).", baseCost: 400, stackMax: 1 });
  }
  ensureItem(GIFT_WRAPPED, { label: 'Gift Box', namePlural: 'Gift Boxes', desc: "One mystery surprise gift box, filled with… well, filled with gifts. But what gifts? There's only one way to find out… No, not asking the person who gave it to you. The OTHER, non-spoilerific way. Open it!", stackMax: 1, sellable: false, donatable: false, tags: ['no_rube', 'glitchmas', 'toys'] });
}

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  let table = null;
  let tableLoading = null;
  /** The Give window: { to: { id, name } | null, pick: { kind, c, n, noteId?, boxId? } | null }. */
  let give = null;
  /** The Wrap window: { picks: [{ c, n, copy?, copies?, r?, t?, note? }] }. */
  let wrap = null;
  /** ref -> what the give took out of the pack, until gift_given. */
  const sending = new Map();
  let lastLine = '';
  let syncing = false;
  let syncedAt = 0;
  let refN = 0;

  ensureGiftItems();

  function loadTable() {
    if (table || tableLoading) return tableLoading;
    tableLoading = fetchRetry(TABLE_URL, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => {
        table = t && t.items ? t : { items: {}, untradeable: {} };
        render();
      })
      .catch(() => { tableLoading = null; });
    return tableLoading;
  }
  loadTable();

  // —— UI ——
  const style = el('style', { id: 'gift-css' });
  style.textContent = STYLE;
  document.head.append(style);

  const win = el('section', { class: 'gift-win', hidden: true, role: 'dialog', 'aria-label': 'Give', 'data-gift-window': '' });
  const title = el('h2', { 'data-gift-title': '' });
  const sub = el('p', { 'data-gift-sub': '' });
  const closeBtn = el('button', { type: 'button', class: 'gift-x', 'aria-label': 'Close', 'data-gift-close': '' }, '×');
  const headText = el('div');
  headText.append(title, sub);
  const head = el('div', { class: 'gift-head' });
  head.append(headText, closeBtn);
  const whoSec = el('div', { class: 'gift-sec gift-to' });
  const whoList = el('div', { class: 'gift-list', 'data-gift-who': '' });
  whoSec.append(el('h3', {}, 'To'), whoList);
  const whatSec = el('div', { class: 'gift-sec' });
  const whatHead = el('h3', {}, 'What');
  const slotsBox = el('div', { class: 'gift-slots', 'data-gift-slots': '' });
  // #141: the shared item picker (js/ui/item-picker.js): tiles with a search, How many right under the
  // picked stack; Wrap uses the same grid to put stacks in the box.
  const picker = createItemPicker(document, {
    hook: 'gift',
    label: 'Your pack',
    searchLabel: 'Search your pack',
    countLabel: () => 'How many?',
    countVerb: 'Give',
    countHooks: { dec: 'data-gift-minus', inc: 'data-gift-plus', max: 'data-gift-all', of: 'data-gift-count' },
    onPick: (it) => (wrap ? wrapPick(it) : givePick(it)),
    onCount: (n) => setCount(n),
    onConfirm: () => { if (!wrap && !goBtn.disabled) send(); },
  });
  picker.el.setAttribute('data-gift-what', '');
  whatSec.append(whatHead, slotsBox, picker.el);
  const status = el('p', { class: 'gift-status', 'aria-live': 'polite', 'data-gift-status': '' });
  const foot = el('div', { class: 'gift-foot' });
  const cancelBtn = el('button', { type: 'button', class: 'is-quiet', 'data-gift-cancel': '' }, 'Cancel');
  const goBtn = el('button', { type: 'button', 'data-gift-go': '' }, GIFT_TEXT.verb);
  foot.append(cancelBtn, goBtn);
  // #141: What (the grid and How many), then To, then Give: the amount and the recipient stay together by the button.
  win.append(head, whatSec, whoSec, status, foot);
  document.body.append(win);

  closeBtn.addEventListener('click', () => close());
  cancelBtn.addEventListener('click', () => close());
  goBtn.addEventListener('click', () => (wrap ? doWrap() : send()));

  function publish() {
    engine.setData?.('giftState', wrap ? 'wrap' : give ? 'open' : sending.size ? 'sending' : 'none');
    engine.setData?.('giftLast', lastLine);
    engine.setData?.('giftBoxes', JSON.stringify(heldBoxes(engine).map((b) => b.items.map((it) => `${it.c}:${it.n}`).join(','))));
  }

  function say(text, kind = '') {
    status.textContent = text || '';
    status.className = `gift-status${kind ? ` is-${kind}` : ''}`;
  }

  function others() {
    return (client.players || []).filter((p) => p && p.id).map((p) => ({ id: Number(p.id), name: String(p.name || UNNAMED_PLAYER) }));
  }

  /** #1586: the pack's bags of a class in pack order (bags-feature's layout), with the layout; null without one. */
  function packBags(c) {
    const layout = engine.query?.('packLayout', engine);
    if (!layout?.bags || !layout.pack) return null;
    const bags = (layout.pack.slots || []).filter((s) => s?.kind === 'bag' && s.cls === c).map((s) => layout.bags[s.key]).filter(Boolean);
    return { layout, bags };
  }

  /**
   * #1586: one bag's slots as a give names them ({ c, n, r?, t? }), read only. A tool's slot carries its
   * copies' wear (the most worn, as leavingToolWear) and one copy its own words.
   */
  function bagWire(layout, box) {
    const out = [];
    (box.slots || []).forEach((s, j) => {
      if (s?.kind !== 'stack' || !(s.count > 0)) return;
      const it = { c: s.cls, n: s.count };
      const def = TOOL_CONDITION_CATALOG[s.cls];
      if (def && engine.toolState) {
        const ranks = [];
        unitPlaces(layout, s.cls).forEach((pl, r) => { if (pl.container === box.key && pl.index === j) ranks.push(r); });
        const pts = ranks.map((r) => takeToolCopy(engine.toolState, s.cls, { copy: r, take: false })).filter((v) => Number.isFinite(v));
        if (pts.length) it.r = def.contents ? Math.max(...pts) : Math.min(...pts);
        const t = it.n === 1 && ranks.length ? copyTag(engine.toolState, s.cls, ranks[0]) : null;
        if (t != null) it.t = t;
      }
      out.push(it);
    });
    return out;
  }

  /** #1586: why this bag can't be given for what it holds, or '' (gifts.js bagGiveReason, and anything inside a feature still holds). */
  function bagReason(contents, cls) {
    if (!table) return '';
    const why = bagGiveReason(contents, table, (c) => ITEM_CATALOG[c]?.tags || [], engine.questState, cls);
    if (why) return why;
    for (const it of contents) {
      const busy = engine.query?.('packBagContentBlockReason', it.c, engine);
      if (busy) return busy;
    }
    return '';
  }

  /** #1586: each bag of a class its own choice (by its key), none that a give under way holds; null with no bag layout. */
  function bagGivables(c, have, busyBags) {
    const found = packBags(c);
    if (!found || !found.bags.length) return null;
    const out = [];
    for (const box of found.bags) {
      if (busyBags.has(box.key)) continue;
      const inside = bagWire(found.layout, box);
      const k = inside.length;
      const note = k ? `${k} ${k === 1 ? 'stack' : 'stacks'} inside` : 'empty';
      out.push({ kind: 'bag', c, n: 1, max: 1, bagKey: box.key, label: box.label || itemLabel(c, 1), note, have: 1, reason: bagReason(inside, c) || keptWhy(c, { bag: box.key }) });
    }
    // A bag of the class with no slot of its own (the magic rock holds it) goes by its count, as before.
    const loose = have - found.bags.length;
    if (loose > 0) out.push({ kind: 'stack', c, n: 1, max: Math.min(loose, stackMax(c, table)), label: itemLabel(c, loose), have: loose, reason: table ? giveReason(c, table, ITEM_CATALOG[c]?.tags, engine.questState) : '' });
    return out;
  }

  /** The pack's givable things: stacks, each written note, each wrapped box, each bag (ids not in a give under way). */
  function givables() {
    const out = [];
    const busyBoxes = new Set([...sending.values()].map((s) => s.boxId).filter(Boolean));
    for (const b of slice.boxes) if (goingDown(engine, b.id)) busyBoxes.add(b.id);
    const busyNotes = new Set([...sending.values()].map((s) => s.noteId).filter(Boolean));
    const busyBags = new Set([...sending.values()].map((s) => s.bagKey).filter(Boolean));
    for (const row of listPackSlots(engine.inv || {})) {
      const c = row.classTsid;
      const have = countItem(engine.inv, c);
      if (have <= 0 || c === GIFT_WRAPPED) continue;
      if (isBagClass(c) && c !== GIFT_BOX) {
        const bags = bagGivables(c, have, busyBags);
        if (bags) {
          out.push(...bags);
          continue;
        }
      }
      if (c === GIFT_NOTE) {
        const written = writtenCarriedNotes(engine);
        for (const n of written) {
          if (!busyNotes.has(n.id)) out.push({ kind: 'note', c, n: 1, noteId: n.id, label: n.title || 'Note', reason: keptWhy(c) });
        }
        const blank = have - written.length;
        if (blank > 0) out.push({ kind: 'stack', c, n: 1, max: 1, label: 'A blank Note', reason: keptWhy(c) });
        continue;
      }
      const reason = table ? giveReason(c, table, ITEM_CATALOG[c]?.tags, engine.questState) : '';
      // Opened from one stack's menu, the give is that stack's: no more than it holds (main.js doVerb 3243-3246).
      const own = give?.from?.cls === c ? give.from.count : Infinity;
      // R18 (G974, G557 #125): each copy that differs (a Teleportation Script's street, a Cubimal's
      // name, a Draught's Giant, a tool's wear) is its own choice, as each was its own itemstack
      // (stackmax 1, main.js doVerb names the itemstack given); alike ones share one with their count.
      const picks = engine.toolState ? copyPicks(engine.toolState, c) : null;
      if (picks && give?.from?.cls !== c) {
        for (const p of picks) {
          out.push({ kind: 'stack', c, n: 1, max: Math.min(p.count, stackMax(c, table)), copy: p.copy, copies: p.copies, r: p.r, t: p.t, label: itemLabel(c, p.count), note: p.note, title: p.title || '', have: p.count, reason: reason || keptWhy(c, { copies: p.copies, n: p.count }) });
        }
        continue;
      }
      // Opened from one copy's own menu: that copy, named as it is (a script by its street).
      const from = picks && give?.from?.cls === c ? engine.query?.('packLayout', engine) : null;
      const rank = from ? unitRankAt(from, c, give.from.container, give.from.index) : -1;
      const mine = rank >= 0 ? picks.find((p) => p.copies.includes(rank)) : null;
      const fromScript = mine && copyTagKind(c) === 'script' ? scriptFromTag(copyTag(engine.toolState, c, rank)) : null;
      out.push({ kind: 'stack', c, n: 1, max: Math.max(1, Math.min(have, stackMax(c, table), own, give?.from?.cls === c ? Infinity : keptLeaves(c))), label: itemLabel(c, mine && own === 1 ? 1 : have), ...(mine ? { note: mine.note, title: fromScript ? scriptLabel(fromScript) : '' } : {}), have: fromScript ? 1 : have, reason: reason || keptWhy(c, { copy: rank >= 0 ? rank : null, container: give?.from?.cls === c ? give.from.container : '' }) });
    }
    heldBoxes(engine).forEach((b) => {
      if (busyBoxes.has(b.id)) return;
      out.push({ kind: 'box', c: GIFT_WRAPPED, n: 1, boxId: b.id, label: b.from ? `Gift Box from ${b.from.name}` : 'Gift Box', reason: keptWhy(GIFT_WRAPPED) });
    });
    return out;
  }

  function sameThing(a, b) {
    return a && b && a.kind === b.kind && a.c === b.c && (a.noteId || '') === (b.noteId || '') && (a.boxId || '') === (b.boxId || '') && (a.bagKey || '') === (b.bagKey || '') && (a.copy ?? -1) === (b.copy ?? -1);
  }

  function render() {
    publish();
    if (!give && !wrap) {
      win.hidden = true;
      return;
    }
    win.hidden = false;
    if (wrap) return renderWrap();
    title.textContent = give.to ? `Give to ${give.to.name}` : 'Give';
    sub.textContent = GIFT_TEXT.verbTip;
    whoSec.hidden = false;
    const people = others();
    whoList.replaceChildren(...(people.length
      ? people.map((p) => {
        const b = el('button', { type: 'button', class: 'is-who', 'aria-pressed': String(give.to?.id === p.id), 'data-gift-to': String(p.id) }, p.name);
        b.addEventListener('click', () => { give.to = p; say(''); render(); });
        return b;
      })
      : [el('span', { class: 'gift-none' }, GIFT_TEXT.nobody)]));
    slotsBox.hidden = true;
    whatHead.textContent = 'What';
    const things = givables();
    // A pick that left the pack (eaten, given) goes.
    if (give.pick && !things.some((t) => sameThing(t, give.pick))) give.pick = null;
    picker.update({
      items: things.map((t) => ({
        key: thingKey(t),
        c: t.c,
        label: t.label,
        note: t.note || '',
        title: t.title || '',
        count: t.kind === 'stack' ? t.have || 1 : 1,
        icon: iconFor(t.c, t.t),
        max: t.kind === 'stack' ? t.max || 1 : 1,
        reason: t.reason,
        attrs: { 'data-gift-item': t.c, 'data-gift-note': t.noteId || null, 'data-gift-box': t.boxId || null, 'data-gift-bag': t.bagKey || null, 'data-gift-copy': Number.isInteger(t.copy) ? t.copy : null },
      })),
      selected: give.pick ? thingKey(give.pick) : null,
      count: give.pick?.n || 1,
    });
    const p = give.pick;
    const what = p ? (p.kind === 'box' ? 'the Gift Box' : p.kind === 'note' ? 'the note' : p.kind === 'bag' ? `${p.label}${p.note ? ` (${p.note})` : ''}` : `${formatStack(p.c, p.n, table, itemLabel)}${p.note ? ` (${p.note})` : ''}`) : '';
    // The button names both: what goes and to whom (#141: never the wrong amount to the wrong player).
    goBtn.textContent = p && give.to ? `Give ${what} to ${give.to.name}` : !p ? 'Choose something to give' : 'Choose who to give it to';
    goBtn.disabled = !p || !give.to || give.waiting;
  }

  /** One key per givable thing (a note, a box, a script copy are each their own). */
  function thingKey(t) {
    return [t.kind, t.c, t.noteId || '', t.boxId || '', t.bagKey || '', t.copy ?? ''].join('|');
  }

  function givePick(it) {
    const t = givables().find((x) => thingKey(x) === it.key);
    if (!t || !give) return;
    if (t.reason) return say(t.reason, 'error');
    // #832: the same stack keeps its count; a new one starts by the shared rule (COUNT_STARTS give).
    const keep = sameThing(give.pick, t) ? give.pick.n : countStart('give', t.max);
    give.pick = { ...t, n: Math.min(keep, t.max || 1) };
    say('');
    render();
  }

  function setCount(n) {
    const p = give?.pick;
    if (!p || p.kind !== 'stack') return;
    p.n = Math.max(1, Math.min(p.max || 1, Math.floor(Number(n)) || 1));
    render();
  }

  /** `from`: the stack the give comes off ({ cls, container, index, count }), a dragged one (#515); else the menu's. */
  function open({ to = null, classTsid = null, from = null } = {}) {
    if (client.state !== 'online') {
      engine.toast?.("You're offline.", 2400);
      return true;
    }
    wrap = null;
    let why = '';
    give = { to: to || null, pick: null, from: null };
    if (!give.to && others().length === 1) give.to = others()[0];
    if (classTsid) {
      // The stack whose menu opened this (features/bags-feature.js packFocused): the give comes off it.
      const at = from?.cls === classTsid ? from : engine.query?.('packFocused', classTsid, engine);
      if (at?.count > 0) give.from = at;
      const t = (classTsid === GIFT_NOTE && noteAt(give.from)) || (isBagClass(classTsid) && bagAt(classTsid, give.from)) || givables().find((x) => x.c === classTsid);
      if (t && !t.reason) give.pick = { ...t, n: t.kind === 'stack' ? countStart('give', t.max) : 1 };
      // #1586: a bag that can't go says why (takeable.js 231), rather than open with nothing picked.
      why = t?.kind === 'bag' ? t.reason : '';
    }
    say(why, why ? 'error' : '');
    picker.clearSearch();
    render();
    focusPicker();
    return true;
  }

  /** The written note in the pack slot a give was opened from (its menu or a drag), or null. */
  function noteAt(from) {
    const layout = from ? engine.query?.('packLayout', engine) : null;
    const rank = layout ? unitRankAt(layout, GIFT_NOTE, from.container, from.index) : -1;
    const id = rank >= 0 ? carriedNoteList(engine)[rank]?.id : null;
    return (id && givables().find((x) => x.kind === 'note' && x.noteId === id)) || null;
  }

  /** #1586: the bag a give was opened on (its pack slot, else the bag whose menu is open), as a givable, or null. */
  function bagAt(c, from) {
    const layout = engine.query?.('packLayout', engine);
    const slot = from?.container === 'pack' ? layout?.pack?.slots?.[from.index] : null;
    const key = slot?.kind === 'bag' && slot.cls === c ? slot.key : String(engine.query?.('packMenuBagKey') || '');
    return (key && givables().find((x) => x.kind === 'bag' && x.bagKey === key)) || null;
  }

  /** The keyboard starts in the window: at How many for a stack already picked, else the search (not on a phone: no keyboard pops up). */
  function focusPicker() {
    picker.open();
  }

  function close() {
    give = null;
    wrap = null;
    render();
  }

  // —— Giving ——

  function send() {
    const p = give?.pick;
    const to = give?.to;
    // One give at a time from the window (a second click while the first waits sends nothing).
    if (!p || !to || give.waiting) return;
    if (!others().some((o) => o.id === to.id)) return say(GIFT_TEXT.nobody, 'error');
    const ref = p.kind === 'box' ? p.boxId : `g${Date.now().toString(36)}${(refN += 1)}`;
    let frame;
    let giveCopy = null;
    let bagSend = null;
    if (p.kind === 'bag') {
      // #1586: the very bag chosen, with each slot it holds now (takeable.js 276 moved `this` bag).
      const found = packBags(p.c);
      const box = found?.bags.find((b) => b.key === p.bagKey);
      if (!box) return say(GIFT_TEXT.bagGone, 'error');
      const inside = bagWire(found.layout, box);
      const why = bagReason(inside, p.c);
      if (why) return say(why, 'error');
      frame = { to: to.id, ref, item: { c: p.c, n: 1 }, ...(inside.length ? { bag: inside, bagKey: box.key } : {}) };
      bagSend = { bagKey: box.key, emptyBag: !inside.length };
    } else if (p.kind === 'box') {
      const box = slice.boxes.find((b) => b.id === p.boxId);
      if (!box) return say('That Gift Box is gone.', 'error');
      frame = { to: to.id, ref, box: box.items.map((it) => ({ ...it })) };
    } else if (p.kind === 'note') {
      const note = writtenCarriedNotes(engine).find((n) => n.id === p.noteId);
      if (!note) return say('That note is gone.', 'error');
      // notes2: the writer the note names (0 for yours); the site checks it against its own records.
      const wire = noteDropWire(note);
      frame = { to: to.id, ref, item: { c: GIFT_NOTE, n: 1 }, note: { title: note.title, body: note.body, author: wire.author } };
    } else {
      const item = { c: p.c, n: Math.min(p.n, countItem(engine.inv, p.c)) };
      if (item.n < 1) return say("You don't have enough of that item.", 'error');
      // Each tool wears on its own (js/tools.js): the one given from its own slot carries its own
      // wear (2026-11-04), else the given ones carry the most worn of theirs.
      // R18: the copies chosen in the picker carry their own wear and words (js/copy-picks.js).
      const wire = engine.toolState ? copyWire(p.c, p, item.n) : null;
      if (wire) {
        item.r = wire.r;
        if (wire.t != null) item.t = wire.t;
        giveCopy = { c: p.c, pick: { copy: p.copy, copies: p.copies, r: p.r, t: p.t } };
      } else if (TOOL_CONDITION_CATALOG[p.c] && engine.toolState) {
        const layout = p.kind === 'stack' && give.from?.cls === p.c && item.n === 1 ? engine.query?.('packLayout', engine) : null;
        const rank = layout ? unitRankAt(layout, p.c, give.from.container, give.from.index) : -1;
        if (rank >= 0) giveCopy = { c: p.c, copy: rank };
        item.r = rank >= 0 ? takeToolCopy(engine.toolState, p.c, { copy: rank, take: false }) : leavingToolWear(engine.toolState, p.c, item.n);
        // Its own words go with it (a Cubimal's name, a Draught's Giant, a Still's Hooch, a pumpkin's phrases).
        const t = leavingCopyTag(engine.toolState, p.c, item.n, rank >= 0 ? rank : null);
        if (t != null) item.t = t;
      } else if (p.c === 'plop' && item.n === 1) {
        // G605: one Plop given takes its seeds along, as one dropped does (drops-mp-feature).
        const t = engine.query?.('plopSeedsOut', engine);
        if (t) item.t = t;
      }
      frame = { to: to.id, ref, item };
    }
    const hasTrackedTool = (it) => Boolean(it && (it.r != null || TOOL_CONDITION_CATALOG[it.c]));
    const needsSaveFlush = hasTrackedTool(frame.item)
      || (Array.isArray(frame.bag) && frame.bag.some(hasTrackedTool))
      || (Array.isArray(frame.box) && frame.box.some(hasTrackedTool));
    const currentGive = give;
    const commitSend = () => {
      if (!client.send('gift_give', frame)) {
        if (give === currentGive) {
          give.waiting = false;
          render();
        }
        return say("You're offline.", 'error');
      }
      // R76: an empty bag goes by its count; the one chosen is the one that leaves (bags-feature packBagLeaves).
      if (bagSend?.emptyBag) engine.query?.('packBagLeaves', bagSend.bagKey, engine);
      // The give leaves the pack when the server settles it: from the stack it was opened on.
      if (p.kind === 'stack' && give?.from?.cls === p.c) engine.query?.('packTakeFrom', p.c, frame.item.n, engine, { place: give.from, wait: 60000 });
      else if (p.kind === 'stack' && giveCopy?.pick) markLeaving(engine, p.c, giveCopy.pick, frame.item.n, 60000);
      sending.set(ref, { kind: p.kind, noteId: p.noteId || null, boxId: p.boxId || null, to, at: Date.now(), ...(bagSend || {}), ...(giveCopy ? { tool: giveCopy } : {}), ...(frame.note ? { words: { title: frame.note.title, body: frame.note.body } } : {}) });
      if (give === currentGive) {
        give.waiting = true;
        say('Giving…');
        render();
      }
    };
    const store = engine.saveStore || saveStore;
    // W3: flush any pending tool repair / wear mutation to the site before sending gift_give,
    // so LedgerGift::heldWear reads the up-to-date stored save (bounded so offline/errors never hang).
    if (needsSaveFlush && typeof store?.flush === 'function') {
      give.waiting = true;
      say('Giving…');
      render();
      engine.save?.();
      Promise.resolve(savedThrough(store, { limitMs: 5000 })).catch(() => false).then(() => {
        if (give !== currentGive) return;
        if (!others().some((o) => o.id === to.id)) {
          give.waiting = false;
          render();
          return say(GIFT_TEXT.nobody, 'error');
        }
        commitSend();
      });
      return;
    }
    commitSend();
  }

  /** Takes one blank note out of the pack, keeping every written one (the pack drops the last note it carries). */
  function takeBlankNote() {
    const written = writtenCarriedNotes(engine);
    if (countItem(engine.inv, GIFT_NOTE) <= written.length) return false;
    const kept = written.map((n) => takeCarriedNote(engine, n.id)).filter(Boolean);
    removeItem(engine.inv, GIFT_NOTE, 1);
    for (const n of kept) giveCarriedNote(engine, n);
    return true;
  }

  /**
   * One settled give, from the server's message or the site's list: true when it was applied now.
   * `sent`: this game's own give it answers (the sending entry), which knows the very note that went.
   */
  function apply(raw, side, level = null, sent = null) {
    const tool = sent?.tool || null;
    const gift = normalizeGift(raw, side);
    if (!gift) return false;
    if (engine.query?.('ledgerReceipt', gift.op, engine) !== true) return false;
    const fx = giftEffects(gift, { table, label: itemLabel, level });
    const inv = engine.inv;
    const blankNote = gift.side === 'gave' && gift.item?.c === GIFT_NOTE && !gift.note;
    for (const [c, d] of Object.entries(fx.pack)) {
      // #1094: a wrapped box comes and goes as its own copy, with its id (below).
      if (c === GIFT_WRAPPED && (fx.addBox || fx.removeBox)) continue;
      // The tool given from its own slot is the one that leaves (its copy moves last first).
      if (d < 0 && tool?.c === c && engine.toolState && tool.pick) takeCopies(engine.toolState, c, tool.pick, -d);
      else if (d < 0 && tool?.c === c && engine.toolState && tool.copy < countItem(inv, c)) takeToolCopy(engine.toolState, c, { copy: tool.copy });
      if (d > 0) addItem(inv, c, d);
      else if (blankNote && c === GIFT_NOTE) {
        if (!takeBlankNote()) removeItem(inv, c, Math.min(countItem(inv, c), -d));
      } else removeItem(inv, c, Math.min(countItem(inv, c), -d));
    }
    if (fx.tool && TOOL_CONDITION_CATALOG[fx.tool.c] && engine.toolState && (fx.pack[fx.tool.c] || 0) > 0) {
      // As a trade does (trade-feature applyDone): the tools that came keep the giver's wear; yours keep their own.
      receiveToolCopy(engine.toolState, fx.tool.c, fx.tool.r, fx.pack[fx.tool.c], fx.tool.t ?? null);
    } else if (fx.tool?.c === 'plop' && fx.tool.t && fx.pack.plop === 1) {
      // G605: the Plop that came brings its seeds.
      engine.query?.('plopSeedsIn', fx.tool.t, engine);
    }
    if (fx.removeNote) {
      // The note given leaves: the one this give sent (by its id, else its words as sent), else the one
      // with the words the site names. Never the pack's last note in its place (that lost another note
      // and left the giver holding the one given: review of v0.91.0).
      const written = writtenCarriedNotes(engine);
      const same = (w) => (x) => w && x.title === w.title && x.body === w.body;
      const n = (sent?.noteId && written.find((x) => x.id === sent.noteId))
        || written.find(same(sent?.words))
        || (!fx.removeNote.unnamed && written.find(same(fx.removeNote)));
      if (n) takeCarriedNote(engine, n.id);
      else if (countItem(inv, GIFT_NOTE) > 0) removeItem(inv, GIFT_NOTE, 1);
    }
    if (fx.addNote) giveCarriedNote(engine, fx.addNote);
    if (fx.removeBox) {
      const i = findHeld(engine, fx.removeBox.ref, fx.removeBox.items);
      if (i >= 0) {
        takeBoxCopy(engine, slice.boxes[i].id);
        slice.boxes.splice(i, 1);
      } else if (countItem(inv, GIFT_WRAPPED) > 0) removeItem(inv, GIFT_WRAPPED, 1);
    }
    if (fx.addBox) {
      slice.boxes.push(fx.addBox);
      addBoxCopy(engine, fx.addBox);
    }
    if (fx.takeBag) takeGivenBag(fx.takeBag, sent?.bagKey || fx.takeBag.key);
    if (fx.giveBag) giveGivenBag(fx.giveBag);
    for (const row of fx.counters) engine.achievement?.(row.counter, row.amount, row.detail);
    if (gift.item?.c) {
      engine.query?.('zilloweenCandyGifted', {
        side: gift.side,
        otherId: gift.otherId ?? gift.other ?? '',
        otherName: gift.otherName ?? '',
        cls: gift.item.c,
        count: gift.item.n || 1,
      }, engine);
    }
    lastLine = fx.line;
    engine.pushActivity?.(fx.line);
    engine.toast?.(fx.line, 3200);
    engine.playSound?.(gift.side === 'gave' ? 'ITEM_GIVE' : 'ITEM_GIVEN_TO_YOU', { volume: 0.6 });
    engine.refreshPack?.();
    engine.save?.();
    publish();
    return true;
  }

  /**
   * #1586: the giver's side of a bag given whole. The bag the give named leaves with what it holds
   * (bags-feature packTakeBag), and the pack ends short exactly what the ledger moved: a stack put in
   * the bag while the give was on its way stays (laid out again, each tool with its own wear), one taken
   * out of it leaves from wherever it is now. A bag no longer in the pack by its key: the counts alone.
   */
  function takeGivenBag(want, key) {
    const inv = engine.inv;
    const left = {};
    for (const it of want.contents) left[it.c] = (left[it.c] || 0) + it.n;
    const info = key ? engine.query?.('packBagInfo', key, engine) : null;
    const res = info?.cls === want.c ? engine.query?.('packTakeBag', key, engine) : null;
    if (res?.ok) {
      for (const row of res.contents) {
        const went = Math.min(row.count, left[row.cls] || 0);
        left[row.cls] = (left[row.cls] || 0) - went;
        const keep = row.count - went;
        if (keep <= 0) continue;
        if (engine.toolState && TOOL_CONDITION_CATALOG[row.cls]) {
          const pts = Array.isArray(row.points) ? row.points.slice(-keep) : [];
          const words = Array.isArray(row.tags) ? row.tags.slice(-keep) : [];
          for (let k = 0; k < keep; k += 1) {
            addItem(inv, row.cls, 1);
            receiveToolCopy(engine.toolState, row.cls, pts[k] ?? null, 1, words[k] ?? null);
          }
        } else addItem(inv, row.cls, keep);
      }
    } else if (countItem(inv, want.c) > 0) removeItem(inv, want.c, 1);
    for (const [c, n] of Object.entries(left)) if (n > 0) removeItem(inv, c, Math.min(countItem(inv, c), n));
  }

  /**
   * #1586: the receiver's side: the bag arrives holding the same slots (bags-feature packGiveBag), its
   * tools with the giver's wear. With no room for it, Glitch refused the give ("Their bag is full!",
   * takeable.js 266-270); ours: the ledger has moved it already, so it arrives as anything else does
   * (the pack lays the bag and what it held out where they fit, the magic rock the rest), as gifts.go says.
   */
  function giveGivenBag(want) {
    const contents = want.contents.map((it) => ({ cls: it.c, count: it.n, ...(it.r != null ? { points: Array(it.n).fill(it.r) } : {}), ...(it.t != null && it.n === 1 ? { tags: [it.t] } : {}) }));
    const res = engine.query?.('packGiveBag', want.c, contents, engine);
    if (res?.ok) return;
    addItem(engine.inv, want.c, 1);
    for (const it of want.contents) {
      addItem(engine.inv, it.c, it.n);
      if (engine.toolState && TOOL_CONDITION_CATALOG[it.c] && (it.r != null || it.t != null)) receiveToolCopy(engine.toolState, it.c, it.r ?? null, it.n, it.n === 1 ? (it.t ?? null) : null);
    }
  }

  client.on('msg:gift_given', (msg) => {
    const ref = String(msg.ref || '');
    const sent = sending.get(ref) || null;
    sending.delete(ref);
    if (give) give.waiting = false;
    if (msg.status !== 'settled') {
      // R76: an empty bag marked to leave stays after all.
      if (sent?.emptyBag) engine.query?.('packBagStays', sent.bagKey, engine);
      const text = String(msg.text || "That didn't work.");
      lastLine = text;
      if (give) say(text, 'error');
      else engine.toast?.(text, 3200);
      engine.pushActivity?.(text);
      render();
      return;
    }
    apply(msg, 'gave', Number(msg.level) || null, sent);
    if (give) {
      give.pick = null;
      say(lastLine);
    }
    render();
  });

  client.on('msg:gift_got', (msg) => {
    apply(msg, 'got');
    render();
  });

  client.on('state', ({ state } = {}) => {
    if (state === 'online') {
      // I699: the server learns this game reads a 32-slot bag (gifts.go gift_holds); again on every reconnect.
      sayHolds();
      sync();
    } else if (sending.size) {
      // The answer to a give under way is lost with the socket; the site's list brings a settled one back.
      sending.clear();
      if (give) give.waiting = false;
    }
    if (give || wrap) render();
  });

  client.on('roster', () => { if (give) render(); });

  function sayHolds() {
    client.send(GIFT_HOLDS_VERB, { slots: GIFT_HOLDS });
  }

  /** The site's gives this save has not applied (a gift_given or gift_got that never arrived). */
  async function sync() {
    if (syncing) return;
    syncing = true;
    syncedAt = Date.now();
    try {
      const data = await account.gifts?.();
      if (!table) await loadTable();
      for (const row of Array.isArray(data?.gifts) ? data.gifts : []) {
        const waiting = sending.get(String(row.ref || ''));
        if (waiting && Date.now() - waiting.at < 20000) continue;
        apply(row, row.side === 'gave' ? 'gave' : 'got', Number(row.level) || null, waiting || null);
      }
    } catch (err) {
      console.warn('[gifts]', err?.message || err);
    } finally {
      syncing = false;
    }
  }
  if (client.state === 'online') sayHolds();
  sync();

  // —— Gift Boxes ——

  function renderWrap() {
    title.textContent = GIFT_TEXT.wrapTip;
    sub.textContent = 'Up to three stacks go inside. The one you give it to opens it.';
    whoSec.hidden = true;
    slotsBox.hidden = false;
    whatHead.textContent = 'Inside';
    const slots = wrap.picks.map((it, i) => {
      const slot = el('div', { class: 'gift-slot', 'data-gift-slot': String(i), 'data-class': it.c });
      const tools = el('div', { class: 'gift-tools' });
      const less = el('button', { type: 'button', 'aria-label': `One fewer ${itemLabel(it.c)}` }, '−');
      const more = el('button', { type: 'button', 'aria-label': `One more ${itemLabel(it.c)}` }, '+');
      const out = el('button', { type: 'button', 'aria-label': `Take the ${itemLabel(it.c, it.n)} out` }, '×');
      // A copy chosen (R18) goes in by itself, or with the ones just like it.
      more.disabled = it.n >= Math.min(stackMax(it.c, table), countItem(engine.inv, it.c), Array.isArray(it.copies) ? it.copies.length : Infinity);
      less.addEventListener('click', () => { if (it.n > 1) it.n -= 1; else wrap.picks.splice(i, 1); render(); });
      more.addEventListener('click', () => { it.n += 1; render(); });
      out.addEventListener('click', () => { wrap.picks.splice(i, 1); render(); });
      tools.append(less, more, out);
      slot.append(icon(it.c, it.t), el('span', {}, `${it.n} ${itemLabel(it.c, it.n)}${it.note ? ` (${it.note})` : ''}`), tools);
      return slot;
    });
    for (let i = wrap.picks.length; i < BOX_SLOTS; i += 1) slots.push(el('div', { class: 'gift-slot is-empty' }, '+'));
    slotsBox.replaceChildren(...slots);
    const rows = listPackSlots(engine.inv || {}).filter((r) => countItem(engine.inv, r.classTsid) > 0 && r.classTsid !== GIFT_BOX);
    // R18 (G974): a class whose copies differ offers each (js/copy-picks.js); one stack of each class goes in.
    const items = packPicks(engine.toolState, rows.map((r) => {
      const c = r.classTsid;
      const have = countItem(engine.inv, c);
      return { c, label: itemLabel(c, have), count: have, icon: iconFor(c), reason: (table ? boxReason(c, table, ITEM_CATALOG[c]?.tags) : '') || keptWhy(c), attrs: { 'data-gift-wrap-item': c } };
    }));
    picker.update({
      items: items.map((it) => ({ ...it, label: Number.isInteger(it.copy) ? itemLabel(it.c, it.count) : it.label, max: 1, disabled: wrap.picks.some((p) => p.c === it.c), attrs: { ...it.attrs, 'data-gift-copy': Number.isInteger(it.copy) ? it.copy : null } })),
      selected: null,
    });
    goBtn.textContent = GIFT_TEXT.wrap;
    goBtn.disabled = !wrap.picks.length;
  }

  function wrapPick(it) {
    if (!wrap) return;
    const c = it.c;
    if (it.reason) return say(it.reason, 'error');
    if (wrap.picks.some((p) => p.c === c)) return;
    if (wrap.picks.length >= BOX_SLOTS) return say(GIFT_TEXT.boxFull, 'error');
    const copy = Number.isInteger(it.copy) ? { copy: it.copy, copies: it.copies, r: it.r, t: it.t, note: it.note } : null;
    wrap.picks.push({ c, n: Math.min(countItem(engine.inv, c), stackMax(c, table), copy ? it.copies.length : Infinity), ...copy });
    say('');
    render();
  }

  function openWrap() {
    give = null;
    wrap = { picks: [] };
    say('');
    picker.clearSearch();
    render();
    focusPicker();
    return true;
  }

  function doWrap() {
    if (!wrap) return;
    const picks = wrap.picks.map((p) => {
      const it = { c: p.c, n: p.n };
      const wire = engine.toolState ? copyWire(p.c, p, p.n) : null;
      if (wire) {
        // R18: the copy chosen goes in with its own wear and words.
        it.r = wire.r;
        if (wire.t != null) it.t = wire.t;
      } else if (TOOL_CONDITION_CATALOG[p.c] && engine.toolState) {
        it.r = leavingToolWear(engine.toolState, p.c, p.n);
        const t = leavingCopyTag(engine.toolState, p.c, p.n);
        if (t != null) it.t = t;
      }
      return it;
    });
    const out = wrapBox(slice, picks, (c) => countItem(engine.inv, c), table, (c) => ITEM_CATALOG[c]?.tags || []);
    if (!out.ok) return say(out.error, 'error');
    for (const [c, d] of Object.entries(out.pack)) {
      // #1094: the wrapped box comes in as its own copy, with its id (below).
      if (c === GIFT_WRAPPED) continue;
      if (d > 0) addItem(engine.inv, c, d);
      else {
        // The chosen copies move last first, so they are the ones the count going down takes.
        const p = wrap.picks.find((x) => x.c === c);
        if (p && engine.toolState && markLeaving(engine, c, p, -d)) takeCopies(engine.toolState, c, p, -d);
        removeItem(engine.inv, c, -d);
      }
    }
    slice.boxes.push(out.box);
    slice.next = out.next;
    addBoxCopy(engine, out.box);
    lastLine = GIFT_TEXT.wrapped;
    engine.pushActivity?.(GIFT_TEXT.wrapped);
    engine.toast?.(GIFT_TEXT.wrapped, 3200);
    engine.refreshPack?.();
    engine.save?.();
    close();
  }

  function unwrapOne() {
    // #1094: the box whose menu is open (bags-feature packFocused), else the first one with something in it.
    const held = bindPack(engine).map((b) => (b && goingDown(engine, b.id) ? null : b));
    const rank = focusedCopy(engine);
    const box = (rank >= 0 && held[rank]) || held.find(Boolean);
    if (!box || countItem(engine.inv, GIFT_WRAPPED) < 1) return false;
    takeBoxCopy(engine, box.id);
    dropFromSlice(box);
    for (const [c, d] of Object.entries(unwrapPack(box))) {
      if (c === GIFT_WRAPPED) continue;
      if (d > 0) addItem(engine.inv, c, d);
      else removeItem(engine.inv, c, Math.min(countItem(engine.inv, c), -d));
    }
    for (const it of box.items) {
      if ((it.r != null || it.t != null) && TOOL_CONDITION_CATALOG[it.c] && engine.toolState) receiveToolCopy(engine.toolState, it.c, it.r ?? null, it.n, it.t ?? null);
    }
    const growl = unwrapGrowl(box.items, table, itemLabel);
    lastLine = growl;
    engine.pushActivity?.(growl);
    engine.toast?.(growl, 4200);
    engine.refreshPack?.();
    engine.save?.();
    publish();
    return true;
  }

  function recycle() {
    engine.prompt?.({
      text: GIFT_TEXT.recycleAsk,
      modal: true,
      choices: [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }],
      onChoice: (v) => {
        if (v !== 'yes' || countItem(engine.inv, GIFT_BOX) < 1) return;
        removeItem(engine.inv, GIFT_BOX, 1);
        addItem(engine.inv, GIFT_PAPER, RECYCLE_PAPER);
        lastLine = GIFT_TEXT.recycled;
        engine.pushActivity?.(GIFT_TEXT.recycled);
        engine.toast?.(GIFT_TEXT.recycled, 3200);
        engine.refreshPack?.();
        engine.save?.();
        publish();
      },
    });
    return true;
  }

  // —— Drag a pack item onto another player (the source's "Or, drag item to player") ——
  // glitch-client DragVO.as findDragTargetForStack 148-155: a giveable stack dragged over a
  // player's Glitch targets them; LocationInputHandler.as 531-537 and 692-697 show "Give" (or, for a
  // soulbound one, "You can't give this item away!" in red), and a drop there (633-638, 848-853) opens
  // the give "as if they had already chosen give and an itemstack".
  let drag = null;
  const tip = el('div', { class: 'gift-drag-tip', hidden: true, 'data-gift-drag-tip': '' });
  document.body.append(tip);

  function canvasEl() {
    return document.querySelector('canvas[aria-label="Groddle game world"]');
  }

  /** The other player whose Glitch is under a client point, or null. */
  function playerAt(clientX, clientY) {
    const canvas = canvasEl();
    const remotes = globalThis.groddleRealtime?.remotes;
    if (!canvas || !remotes?.entries) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const res = Number(canvas.dataset.renderResolution) || 1;
    const sx = ((clientX - rect.left) * (canvas.width / res)) / rect.width;
    const sy = ((clientY - rect.top) * (canvas.height / res)) / rect.height;
    const people = others();
    for (const [id, r] of remotes.entries()) {
      const p = people.find((o) => o.id === Number(id));
      if (!p || !r?.root || r.root.destroyed) continue;
      const b = r.root.getBounds();
      if (sx >= b.x - 8 && sx <= b.x + b.width + 8 && sy >= b.y - 8 && sy <= b.y + b.height + 8) return p;
    }
    return null;
  }

  function dragTip(text, no, x, y) {
    if (!text) {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.textContent = text;
    tip.classList.toggle('is-no', Boolean(no));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function endDrag() {
    drag = null;
    dragTip('');
    engine.setData?.('giftDrag', 'none');
  }

  /** A pack stack dragged while others are here: true when it may go to a player (DragVO.as:148 item.giveable). */
  function startDrag(classTsid) {
    const c = String(classTsid || '');
    drag = null;
    // Not while decorating (DragVO.as findDragTargetForStack 147: !decorator_mode).
    if (client.state !== 'online' || !others().length || c === GIFT_WRAPPED || engine.query?.('homeEditMode', engine)) return false;
    const reason = table ? giveReason(c, table, ITEM_CATALOG[c]?.tags, engine.questState) : '';
    // #1201 #1207: the Gazette goes nowhere (nor a Book before its key), but says so (it was a silent drag): its line on the tip and the drop.
    const kept = keptLine(c);
    // Only a giveable stack targets a player; a soulbound one shows the red tip.
    if (reason && reason !== GIFT_TEXT.soulbound && !kept) return false;
    drag = { c, soulbound: reason === GIFT_TEXT.soulbound, kept, over: null };
    engine.setData?.('giftDrag', 'dragging');
    return true;
  }

  // R9 (G967): another player is a target of the drop registry (js/drop-targets.js), for the mouse
  // and the touch lift alike; it asks before plots and things, as DragVO.as asks players first.
  registerDropTarget({
    id: 'gift',
    order: 35,
    scope: canvasEl,
    start(d) {
      const st = d.stack;
      drag = null;
      if (st.from === 'pack' && !st.tool && !st.bag && engine?.mode === 'multiplayer' && startDrag(st.cls)) drag.ds = draggedStack(engine, st);
    },
    over(d, at) {
      if (!drag) return null;
      const p = playerAt(at.x, at.y);
      drag.over = p;
      engine.setData?.('giftDrag', p ? `over:${p.id}` : 'dragging');
      if (!p) {
        dragTip('');
        return null;
      }
      dragTip(drag.kept || (drag.soulbound ? "You can't give this item away!" : GIFT_TEXT.verb), drag.soulbound || Boolean(drag.kept), at.x, at.y);
      return { ok: true };
    },
    leave() {
      if (drag) dragTip('');
    },
    drop(d, at) {
      if (!drag) return;
      const p = playerAt(at.x, at.y) || drag.over;
      const c = drag.c;
      const soulbound = drag.soulbound;
      const kept = drag.kept;
      const ds = drag.ds || null;
      endDrag();
      if (p && kept) engine.toast?.(kept, 3200);
      if (!p || soulbound || kept) return;
      // #515: the give is the dragged stack's (LocationInputHandler.as 851: startPcGiveMenuWithItemstack
      // with the dragged itemstack), as one opened from that stack's menu is; gone, the item as a whole.
      const here = draggedHere(engine, ds);
      open({ to: p, classTsid: c, from: here ? { ...ds.place, count: here } : null });
    },
    end() {
      if (drag) endDrag();
    },
  });

  publish();

  return {
    client,
    startDrag,
    playerAt,
    get drag() { return drag; },
    get give() { return give; },
    get wrap() { return wrap; },
    get boxes() { return slice.boxes; },
    get table() { return table; },
    get sending() { return [...sending.keys()]; },
    open,
    close,
    openWrap,
    unwrapOne,
    recycle,
    sync,
    /** A box a give in flight names (it leaves when gift_given comes). */
    boxSending(id) {
      for (const v of sending.values()) if (v.boxId && v.boxId === id) return true;
      return goingDown(engine, id);
    },
    others,
    givables,
    tick(now) {
      // The pack can change under an open window.
      if (give || wrap) {
        const key = JSON.stringify(engine.inv);
        if (key !== this._packKey) {
          this._packKey = key;
          render();
        }
      }
      // #1094: never trims the slice (a box out of the pack may lie in a cabinet or on the floor, its
      // contents still its own); it only names each wrapped copy's box, when the pack's copies change.
      const packKey = () => {
        const tags = packTags(engine);
        return `${countItem(engine.inv, GIFT_WRAPPED)}|${slice.boxes.length}|${tags ? JSON.stringify(tags) : ''}`;
      };
      if (packKey() !== this._bindKey || now - (this._bindAt || 0) > 2000) {
        bindPack(engine);
        this._bindKey = packKey();
        this._bindAt = now;
      }
      if (now - syncedAt > SYNC_EVERY_MS && client.state === 'online') sync();
    },
  };
}

let guard = false;

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleGifts = session;
  return session;
}

function hasPlayersHere() {
  return (session?.others() || []).length > 0;
}

export const giftsFeature = {
  id: GIFTS_FEATURE_ID,

  init(engine) {
    multiplayer = engine?.mode === 'multiplayer';
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick(Date.now());
  },

  /** catalog_stores.js 1430-1433: the Toy Vendor's Wrappable Gift Box, in multiplayer (Austin 2026-12-02). */
  vendorProfile(profile, engine) {
    if (engine?.mode !== 'multiplayer' || !engine.query?.('realtimeClient')) return null;
    ensureGiftItems();
    return withGiftBox(profile);
  },

  /** QUESTS (G329): the hand-out quests are offered once a Give to a player works. */
  playerGiveReady(engine) {
    return engine?.mode === 'multiplayer' && session ? true : null;
  },

  /** Another player's Glitch: its menu plus Give (takeable.js give: requires_target_pc). */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== GIFT_VERB), { id: GIFT_VERB, label: GIFT_TEXT.verb, tooltip: GIFT_TEXT.verbTip, enabled: true, reason: '', durationMs: 0, sort: 190 }];
  },

  runVerbOverride(target, verbId) {
    if (verbId !== GIFT_VERB || !session || !target?.playerId) return null;
    return session.open({ to: { id: Number(target.playerId), name: String(target.label || target.name || UNNAMED_PLAYER) } });
  },

  /** The pack popover: Give to…, and the Gift Box's own verbs. */
  packVerbs(classTsid, engine) {
    if (!multiplayer || !session) return null;
    const c = String(classTsid || '');
    const out = [];
    if (c === GIFT_BOX) {
      out.push({ id: 'gift_wrap', label: GIFT_TEXT.wrap, enabled: true, reason: '', tooltip: GIFT_TEXT.wrapTip });
      out.push({ id: 'gift_recycle', label: GIFT_TEXT.recycle, enabled: true, reason: '', tooltip: GIFT_TEXT.recycleTip });
    }
    if (c === GIFT_WRAPPED) {
      const ok = heldBoxes(engine).length > 0;
      out.push({ id: 'gift_unwrap', label: GIFT_TEXT.unwrap, enabled: ok, reason: ok ? '' : 'There is nothing in it.', tooltip: GIFT_TEXT.unwrapTip, primary: true });
    }
    const reason = session.table ? giveReason(c, session.table, ITEM_CATALOG[c]?.tags, engine.questState) : '';
    if (!reason) {
      const here = hasPlayersHere();
      out.push({ id: 'gift_give_to', label: GIFT_TEXT.packVerb, enabled: here, reason: here ? '' : GIFT_TEXT.nobody, tooltip: GIFT_TEXT.verbTip });
    }
    return out;
  },

  runPackVerb(classTsid, verbId) {
    if (!session) return false;
    if (verbId === 'gift_give_to') return session.open({ classTsid });
    if (verbId === 'gift_wrap') return session.openWrap();
    if (verbId === 'gift_unwrap') return session.unwrapOne();
    if (verbId === 'gift_recycle') return session.recycle();
    return false;
  },

  /**
   * G332, bag_butler.js:1013: leave_package takes a wrapped Gift Box though it
   * is no_trade. neighbours-mp-feature lists the boxes for a friend's Butler
   * (giftBoxList), takes one out when the site has it (giftBoxOut), and the
   * owner's Butler hands one over with what is inside (giftBoxIn).
   */
  giftBoxList(engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    return heldBoxes(engine).filter((b) => !goingDown(engine, b.id)).map((b) => ({ id: b.id, items: b.items.map((it) => ({ ...it })), from: b.from ? { ...b.from } : null }));
  },

  /**
   * Austin 2026-12-25 (drops-mp-feature drop): the box a Drop on a street sends down, { id, items }: the one
   * whose menu is open, else the pack's last, never one being given or already on its way down. Null: none.
   */
  giftBoxToDrop(engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    const held = bindPack(engine);
    const free = (b) => b && b.items.length > 0 && !session?.boxSending(b.id) && !goingDown(engine, b.id);
    const at = focusedCopy(engine);
    if (at >= 0) return free(held[at]) ? { id: held[at].id, items: held[at].items.map((it) => ({ ...it })) } : null;
    const box = held.filter(free).at(-1);
    return box ? { id: box.id, items: box.items.map((it) => ({ ...it })) } : null;
  },

  /** Whether a box is still in the pack (a drop waiting its turn asks before it goes). */
  giftBoxHeld(id, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    return heldBoxes(engine).some((b) => b.id === id) ? true : null;
  },

  giftBoxOut(ref, items, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    const i = findHeld(engine, ref, items);
    if (i < 0) return false;
    takeBoxCopy(engine, slice.boxes[i].id);
    slice.boxes.splice(i, 1);
    engine.refreshPack?.();
    return true;
  },

  giftBoxIn(box, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    const clean = normalizeGiftsSlice({ boxes: [box] }).boxes[0];
    if (!clean || !clean.items.length) return false;
    ensureGiftItems();
    if (slice.boxes.some((b) => b.id === clean.id)) clean.id = `w${slice.next++}`;
    slice.boxes.push(clean);
    if (slice.boxes.length > BOX_KEEP) slice.boxes.splice(0, slice.boxes.length - BOX_KEEP);
    addBoxCopy(engine, clean);
    engine.refreshPack?.();
    return true;
  },

  /** #1073: while every box in the pack is being given (the answer takes it), none can go down. */
  packDropBlockReason(classTsid, engine) {
    if (!multiplayer || classTsid !== GIFT_WRAPPED || !session) return null;
    const held = engine?.inv ? heldBoxes(engine) : slice.boxes;
    if (!held.length) return null;
    return held.some((b) => !session.boxSending(b.id)) ? null : GIFT_TEXT.giving;
  },

  /** A present on the street stays there while the pack can keep no more boxes (BOX_KEEP): taking it would push an older one out. */
  groundPickupRefused(target, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer' || target?.state?.classTsid !== GIFT_WRAPPED || !target.state.shared) return null;
    return slice.boxes.length >= BOX_KEEP ? GIFT_TEXT.tooMany : null;
  },

  /** #1177: game.js packBagDropBlockReason: a bag holding the box being given stays (the send still holds it). */
  packBagContentBlockReason(classTsid, engine) {
    return giftsFeature.packDropBlockReason(classTsid, engine);
  },

  /** #1073: game.js: a wrapped Gift Box goes down and comes up whole (packWholeOut, packWholeIn). */
  packKeepsWhole(classTsid, engine) {
    return multiplayer && engine?.mode === 'multiplayer' && classTsid === GIFT_WRAPPED ? true : null;
  },

  /**
   * #1073: game.js dropWholeStack, any way a wrapped Gift Box leaves the pack for the ground (Drop, a
   * drag, Decoration Mode): it goes down whole with what is inside and who gave it (gifts.js boxStack),
   * as takeable_drop moved the box with its hiddenItems (bag_gift_box_wrapped.js verbs.drop 174-193).
   * The pack's copy and the slice's box leave together (#1094: the last copy in the pack not being
   * given, and the box its id names). A wrapped box whose box was lost before goes down as just itself.
   * Null: not a wrapped box here (solo, another class, none in the pack, every one being given).
   */
  packWholeOut(classTsid, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer' || classTsid !== GIFT_WRAPPED || countItem(engine.inv, GIFT_WRAPPED) < 1) return null;
    const copies = bindPack(engine);
    // The box whose menu is open goes down, else the pack's last.
    const at = focusedCopy(engine);
    let i = at >= 0 && at < copies.length && !(copies[at] && session?.boxSending(copies[at].id)) ? at : copies.length - 1;
    while (i >= 0 && copies[i] && session?.boxSending(copies[i].id)) i -= 1;
    if (i < 0) return null;
    const box = copies[i];
    if (box) {
      const stack = boxStack(box);
      if (!stack) return null;
      takeBoxCopy(engine, box.id);
      dropFromSlice(box);
      engine.refreshPack?.();
      return stack;
    }
    if (engine.toolState) takeToolCopy(engine.toolState, GIFT_WRAPPED, { copy: i });
    removeItem(engine.inv, GIFT_WRAPPED, 1);
    engine.refreshPack?.();
    return { classTsid: GIFT_WRAPPED, count: 1 };
  },

  /**
   * #1073: game.js pickupWholeStack, a wrapped Gift Box picked up off the ground (or set back after a
   * drop that failed): the same box, what is inside and who gave it, back in the slice with the pack's
   * box (takeable_pickup, verbs.pickup 78-98). Room is game.js's to ask first. { ok: true }, or null for
   * another class.
   */
  packWholeIn(stack, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer' || stack?.classTsid !== GIFT_WRAPPED || Number(stack.count) !== 1) return null;
    const id = giftTagId(stack.tags?.[0]);
    const inside = Array.isArray(stack.contents) && stack.contents.length > 0;
    // #1094: a box whose contents stayed in the slice under its id (one from a cabinet or a Moving Box).
    let box = id && !inside ? slice.boxes.find((b) => b.id === id) || null : null;
    if (!box && inside) {
      box = stackBox(stack);
      if (box) {
        // Never two boxes with one id (the give and Butler answers find a box by it).
        if (slice.boxes.some((b) => b.id === box.id)) box.id = `w${slice.next++}`;
        slice.boxes.push(box);
      }
    }
    addBoxCopy(engine, box);
    engine.refreshPack?.();
    return { ok: true };
  },

  save() {
    if (!multiplayer || !slice.boxes.length) return undefined;
    return { boxes: slice.boxes, next: slice.next };
  },

  restore(s, engine) {
    multiplayer = engine?.mode === 'multiplayer';
    slice = multiplayer ? normalizeGiftsSlice(s) : normalizeGiftsSlice(null);
  },
};
