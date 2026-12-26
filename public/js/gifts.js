/**
 * Giving things to another player in multiplayer (register G332): the pure
 * rules and words. features/gifts-feature.js draws the windows and talks to
 * the realtime server (groddle-afternoon-server gifts.go, whose header lists
 * the messages); the site's ledger moves the goods (groddle-afternoon-site
 * src/LedgerGift.php). Solo never reads this file.
 *
 * Sources (glitch-GameServerJS):
 * - items/include/takeable.js takeable_give_conditions 220-246 (soulbound
 *   222, quest items 235) and takeable_give 248-292: the words both players
 *   read (272-273), items_given / items_received (278-281), and
 *   kindly_randomness's give_player_level1 (283-289). item.js:607-611
 *   formatStack ("a Cherry", "3 Cherries").
 * - items/bag_gift_box.js: wrap 254-297 (its words 295), recycle 221-252
 *   and modal_callback 674-682 (four Sheets of Paper), canContain 666-672
 *   with bag_generic's parent_canContain 719-721, capacity 3 (onCreate 687).
 * - items/bag_gift_box_wrapped.js unwrap 419-484: the growl lists what was
 *   inside, or "nothing. Oh... that was mean!"; the box becomes a Wrappable
 *   Gift Box again (replaceWith('bag_gift_box'), 467).
 *
 * The gifts slice (systems.features.gifts in the save) keeps the wrapped
 * boxes: { boxes: [{ id, items: [{ c, n, r?, t? }], from?: { id, name }, at }], next }
 * (t: a one-copy stack's own words, js/copy-tags.js).
 *
 * A written note (notes2, Austin 2026-12-02): the giver sends the writer its pack copy names
 * (ground-notes.js noteDropWire: 0 for the giver), and the site answers with the writer it found
 * from its own records ({ title, body, author: { id, name } | null }, groddle-afternoon-site
 * NoteTrail), so a note Ada wrote reads "Ada" when Bo gives it on, as Glitch's note kept its
 * last_editor (items/note.js 228-260). A server or site from before names none: the giver.
 * The pack holds one bag_gift_box_wrapped per box. The site's ledger counts
 * each box as one bag_gift_box and what is inside (LedgerMath::holdings).
 *
 * #1586 (Austin 2026-12-19): a bag goes with what it holds, as Glitch's Give moved the bag's own
 * itemstack (takeable.js 276 targetPC.addItemStack(this)), refused only when something inside is
 * soulbound (takeable_give_conditions 225-233). The give names the bag (its pack key) and lists its
 * slots ({ c, n, r?, t? }); the ledger moves the bag and every class inside at once or nothing.
 */

import { itemName as nameOfItem } from './item-names.js?v=02574403';
import { cleanCopyTag } from './tools.js?v=0ee68ad3';
import { noteArrivedWords } from './copy-tags.js?v=4037894c';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { keptLine } from './kept-with-you.js?v=62cbfd95';
import { keepsakeReason } from './keepsakes.js?v=71c1b6d2';
import { BIGGEST_BAG, bagCapacity } from './pack-slots.js?v=6fbee0de';

export const GIFT_BOX = 'bag_gift_box';
export const GIFT_WRAPPED = 'bag_gift_box_wrapped';
export const GIFT_NOTE = 'note';
export const GIFT_PAPER = 'paper';
/** bag_gift_box.js onCreate 687. */
export const BOX_SLOTS = 3;
/**
 * catalog_stores.js 1430-1433 (store 19, the Toy Vendor): the Wrappable Gift Box at 440 currants.
 * Online only, as the Gift Box itself is (Austin 2026-12-02); the solo Toy Vendor leaves it out
 * (build-stores.mjs: bag_ classes without a pack slot).
 */
export const GIFT_BOX_OFFER = Object.freeze({ store: 'toys', classTsid: GIFT_BOX, label: 'Wrappable Gift Box', cost: 440 });

/** The Toy Vendor's stock with the Wrappable Gift Box added (multiplayer); null when nothing changes. */
export function withGiftBox(profile) {
  if (!profile || profile.key !== GIFT_BOX_OFFER.store || !Array.isArray(profile.offers)) return null;
  if (profile.offers.some((o) => o?.classTsid === GIFT_BOX)) return null;
  const buyMultiplier = Number(profile.buyMultiplier) || 0.66;
  return {
    ...profile,
    offers: [...profile.offers, { classTsid: GIFT_BOX, label: GIFT_BOX_OFFER.label, buyPrice: GIFT_BOX_OFFER.cost, sellPrice: Math.max(1, Math.floor(GIFT_BOX_OFFER.cost * buyMultiplier)) }],
  };
}

/**
 * Wrapped boxes the slice keeps (LedgerGift::BOX_KEEP). Past it a wrap is refused, never the oldest
 * box dropped (#1094); a box received past it is the only trim, far past what anyone carries.
 */
export const BOX_KEEP = 400;
/** bag_gift_box.js modal_callback 677-678: the box and three more. */
export const RECYCLE_PAPER = 4;

export const GIFT_TEXT = Object.freeze({
  verb: 'Give',
  verbTip: 'Or, drag item to player', // every item's give verb tooltip
  packVerb: 'Give to…',
  soulbound: "This item is locked to you and can't be given to another player.", // takeable.js:222
  quest: "This item is needed for a quest and can't be given to another player.", // takeable.js:235
  cant: "That can't be given to another player.", // ours: the ledger does not carry it
  nobody: 'There is nobody here to give it to.', // ours
  gave: (name, stack) => `You gave ${name} ${stack}.`, // takeable.js:272
  got: (name, stack) => `${name} gave you ${stack}.`, // takeable.js:273
  wrap: 'Wrap',
  wrapTip: 'Wrap this Gift Box', // bag_gift_box.js:263
  wrapped: 'With the speed and vigor of the Glitchmas Yeti, you wrap the Gift Box into a nice little package.', // :295
  wrapEmpty: 'Put something in the Gift Box first.', // ours
  tooMany: 'You have too many wrapped Gift Boxes. Give or unwrap some first.', // ours (BOX_KEEP)
  boxFull: 'A Gift Box holds three stacks.', // ours (capacity 3)
  unwrap: 'Unwrap',
  unwrapTip: 'Unwrap this Gift Box', // bag_gift_box_wrapped.js:428
  unwrapGrowl: 'You open your wonderfully wrapped Gift Box and receive ', // :431
  unwrapNothing: 'nothing. Oh... that was mean!', // :460
  recycle: 'Recycle',
  recycleTip: 'Recycle this Gift Box into Paper', // bag_gift_box.js:230
  recycleAsk: 'Are you sure you want to recycle this Wrappable Gift Box?', // :241 (this.label)
  recycled: 'You recycled a Wrappable Gift Box into 4 Sheets of Paper.', // :680
  giving: 'Wait until your Gift Box has been given.', // ours (#1073): a box being given can't go down too
  bagLocked: "This contains items locked to you and can't be given to another player.", // takeable.js:231
  bagCant: "Something in this bag can't be given. Take it out first.", // ours (#1586): the ledger can't carry it
  bagNote: 'Take the notes out first. A note is given on its own.', // ours (#1586): a note's writing goes only on its own
  bagGone: 'That bag is gone.', // ours
});

/**
 * I699: the slots of a given bag this game reads, which it tells the realtime server once online (gifts.go
 * gift_holds): a game that never said reads 16, and is not sent a bag holding more.
 */
export const GIFT_HOLDS = BIGGEST_BAG;
export const GIFT_HOLDS_VERB = 'gift_holds';

/** #1586: what never goes inside a given bag: a bag (PackDisplayManager.as:675), furniture, a Gift Box. */
const NO_BAG = /^(bag_|furniture_)|^npc_crafty_bot$/;

/** Pack items that a Gift Box cannot hold (bag_generic parent_canContain 719-721; canContain 667). */
const NO_BOX = /^(bag_|furniture_|element_)|^npc_crafty_bot$/;

const n0 = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const CLASS_RE = /^[a-z0-9_]{1,64}$/;
const REF_RE = /^[A-Za-z0-9_-]{1,40}$/;

/** item.js formatStack: "a Cherry" for one (the item's article: a or an here), else "3 Cherries". */
export function formatStack(classTsid, n, table, label = nameOfItem) {
  const row = table?.items?.[classTsid];
  const single = row?.name || label(classTsid, 1);
  const plural = row?.plural || label(classTsid, 2) || single;
  const count = Math.max(1, n0(n));
  if (count === 1) return `${/^[aeiou]/i.test(single) ? 'an' : 'a'} ${single}`;
  return `${count.toLocaleString('en-US')} ${plural}`;
}

/**
 * takeable_give_conditions for one class of the pack: '' when it can be
 * given, else the reason. table is trade-items.json (the classes the ledger
 * carries); tags the class's catalog tags; questState the player's quests
 * (a kept quest item's words, js/keepsakes.js).
 */
export function giveReason(classTsid, table, tags = [], questState = null) {
  const c = String(classTsid || '');
  // #782: the House Radio is never given (a hard rule, js/house-radio.js).
  if (houseRadioRefusal(c)) return houseRadioRefusal(c);
  // #1201 #1207: the Gazette stays with you (and a Book waits for its key), said in its own words (js/kept-with-you.js).
  if (keptLine(c)) return keptLine(c);
  if (c === GIFT_WRAPPED) return '';
  // #1051: a kept quest item no quest in the log needs says so (js/keepsakes.js), not "needed for a quest".
  if (Array.isArray(tags) && tags.includes('quest-item')) return keepsakeReason(c, questState) || GIFT_TEXT.quest;
  if (table?.items?.[c]) return '';
  return table?.untradeable?.[c] === 'soulbound' ? GIFT_TEXT.soulbound : GIFT_TEXT.cant;
}

/** Can a Gift Box hold this class (canContain)? Notes stay out (ours: a note's writing is given on its own). */
export function boxReason(classTsid, table, tags = []) {
  const c = String(classTsid || '');
  if (NO_BOX.test(c) || c === GIFT_WRAPPED) return "That won't fit in a Gift Box.";
  if (c === GIFT_NOTE) return 'Give a written note on its own.';
  return giveReason(c, table, tags);
}

/**
 * #1586: why a bag can't be given for what it holds ('' when it can): takeable_give_conditions 225-233
 * refuses a bag with anything soulbound in it, with its own words. Ours: anything else inside that the
 * ledger can't carry (no_trade, a kept quest item, the Gazette) refuses it too, as a give of it alone
 * would; a written note goes only on its own (its writing is no stack); a bag never holds a bag.
 * contents: [{ c }]; tagsOf(c): the class's catalog tags; cls: the bag's class (its own slots, pack-slots.js
 * BAG_DEFS; none named: the biggest bag's).
 */
export function bagGiveReason(contents, table, tagsOf = () => [], questState = null, cls = '') {
  const list = Array.isArray(contents) ? contents : [];
  if (list.length > (bagCapacity(cls) || BIGGEST_BAG)) return GIFT_TEXT.bagCant;
  let why = '';
  for (const it of list) {
    const c = String(it?.c ?? it?.cls ?? '');
    if (table?.untradeable?.[c] === 'soulbound') return GIFT_TEXT.bagLocked;
    if (why) continue;
    if (c === GIFT_NOTE) why = GIFT_TEXT.bagNote;
    else if (!CLASS_RE.test(c) || NO_BAG.test(c) || c === GIFT_WRAPPED || giveReason(c, table, tagsOf(c), questState)) why = GIFT_TEXT.bagCant;
  }
  return why;
}

/** The most of a class one give (or one box slot) takes: the class's stack, as the trade table says. */
export function stackMax(classTsid, table) {
  return Math.max(1, Math.min(9999, n0(table?.items?.[classTsid]?.max) || 1));
}

function cleanItem(raw) {
  const c = String(raw?.c ?? '');
  const n = n0(raw?.n);
  if (!CLASS_RE.test(c) || !n) return null;
  const out = { c, n };
  const r = Math.floor(Number(raw?.r));
  if (raw?.r != null && Number.isFinite(r) && r >= 0) out.r = r;
  // A one-copy stack's own words (a Cubimal's name ...), checked again here.
  const t = n === 1 && raw?.t != null ? cleanCopyTag(c, raw.t) : null;
  if (t != null) out.t = t;
  return out;
}

/** What is inside a wrapped box as a server or the site sends it, cleaned ([{ c, n, r?, t? }], at most BOX_SLOTS); null when it lists nothing. */
export function cleanBoxItems(raw) {
  const items = (Array.isArray(raw) ? raw : []).map(cleanItem).filter(Boolean).slice(0, BOX_SLOTS);
  return items.length ? items : null;
}

function cleanFrom(raw) {
  const id = n0(raw?.id);
  return id ? { id, name: String(raw?.name || 'Someone').slice(0, 64) } : null;
}

/** The gifts slice, cleaned. */
export function normalizeGiftsSlice(seed) {
  const s = seed && typeof seed === 'object' ? seed : {};
  const boxes = [];
  for (const b of Array.isArray(s.boxes) ? s.boxes : []) {
    const id = String(b?.id || '');
    const items = (Array.isArray(b?.items) ? b.items : []).map(cleanItem).filter(Boolean).slice(0, BOX_SLOTS);
    if (!REF_RE.test(id)) continue;
    const box = { id, items, at: n0(b?.at) };
    const from = cleanFrom(b?.from);
    if (from) box.from = from;
    boxes.push(box);
  }
  return { boxes: boxes.slice(-BOX_KEEP), next: Math.max(1, n0(s.next) || boxes.length + 1) };
}

/**
 * Wrap: the Wrappable Gift Box and up to three stacks become one wrapped
 * box. picks: [{ c, n, r? }]; have(c) the pack's count. Returns
 * { ok, box, pack: { c: delta }, error }.
 */
export function wrapBox(slice, picks, have, table, tagsOf = () => []) {
  if (have(GIFT_BOX) < 1) return { ok: false, error: 'You need a Wrappable Gift Box.' };
  if ((slice?.boxes?.length || 0) >= BOX_KEEP) return { ok: false, error: GIFT_TEXT.tooMany };
  const items = [];
  for (const raw of Array.isArray(picks) ? picks : []) {
    const it = cleanItem(raw);
    if (!it) continue;
    const why = boxReason(it.c, table, tagsOf(it.c));
    if (why) return { ok: false, error: why };
    if (items.some((x) => x.c === it.c)) return { ok: false, error: 'One stack of each thing.' };
    if (it.n > stackMax(it.c, table) || it.n > have(it.c)) return { ok: false, error: "You don't have enough of that item." };
    items.push(it);
  }
  if (!items.length) return { ok: false, error: GIFT_TEXT.wrapEmpty };
  if (items.length > BOX_SLOTS) return { ok: false, error: GIFT_TEXT.boxFull };
  const box = { id: `w${slice.next}`, items, at: Date.now() };
  const pack = { [GIFT_BOX]: -1, [GIFT_WRAPPED]: 1 };
  for (const it of items) pack[it.c] = (pack[it.c] || 0) - it.n;
  return { ok: true, box, pack, next: slice.next + 1 };
}

/** unwrap: the growl, by the source's own joining (", " then " and " before the last). */
export function unwrapGrowl(items, table, label) {
  const list = (items || []).filter(Boolean);
  if (!list.length) return GIFT_TEXT.unwrapGrowl + GIFT_TEXT.unwrapNothing;
  let growl = GIFT_TEXT.unwrapGrowl;
  list.forEach((it, i) => {
    if (i !== 0 && i === list.length - 1) growl += ' and ';
    else if (i !== 0) growl += ', ';
    growl += formatStack(it.c, it.n, table, label);
  });
  return growl;
}

/** What unwrapping one box does to the pack: { c: delta }. */
export function unwrapPack(box) {
  const pack = { [GIFT_WRAPPED]: -1, [GIFT_BOX]: 1 };
  for (const it of box?.items || []) pack[it.c] = (pack[it.c] || 0) + it.n;
  return pack;
}

/**
 * #1586: a given bag's slots, cleaned ([{ c, n, r?, t? }], at most the bag class's own), or null when
 * `raw` lists none. The same class may fill more than one slot.
 */
export function cleanBagContents(raw, cls = '') {
  if (!Array.isArray(raw)) return null;
  const out = raw.slice(0, bagCapacity(cls) || BIGGEST_BAG).map(cleanItem).filter(Boolean);
  return out.length ? out : null;
}

/** A gift message or a site list row, cleaned: { op, side, with, item, box, bag, bagKey, note, ref }. */
export function normalizeGift(raw, side = null) {
  const op = String(raw?.op || '');
  if (!/^gift-[0-9a-f]{16}$/.test(op)) return null;
  const s = side || (raw?.side === 'gave' ? 'gave' : 'got');
  const withP = cleanFrom(s === 'gave' ? raw?.to || raw?.with : raw?.from || raw?.with) || { id: 0, name: 'Someone' };
  let item = null;
  let box = null;
  let bag = null;
  if (Array.isArray(raw?.box)) box = raw.box.map(cleanItem).filter(Boolean).slice(0, BOX_SLOTS);
  else if (raw?.item) {
    item = cleanItem(raw.item);
    // #1586: a bag given whole (gifts.go "bag": its slots).
    bag = cleanBagContents(raw.bag, item?.c);
  } else if (Array.isArray(raw?.items)) {
    // The site lists the goods as the ledger moved them: a box is the bag_gift_box then what was inside,
    // a bag (#1586, "bag": true) the bag then each slot it held.
    const items = raw.items.map(cleanItem).filter(Boolean);
    if (raw.box === true) box = items.filter((it, i) => !(i === 0 && it.c === GIFT_BOX)).slice(0, BOX_SLOTS);
    else {
      item = items[0] || null;
      if (raw.bag === true) bag = cleanBagContents(items.slice(1), item?.c);
    }
  }
  if (!item && !box) return null;
  // Only a bag holds a bag's slots (never a Gift Box: it goes wrapped, as a box).
  if (bag && (item?.n !== 1 || !/^bag_/.test(item.c) || item.c === GIFT_BOX || item.c === GIFT_WRAPPED)) bag = null;
  let note = null;
  if (item?.c === GIFT_NOTE && raw?.note && typeof raw.note === 'object') {
    note = { title: String(raw.note.title || '').slice(0, 150), body: String(raw.note.body || '').slice(0, 1000) };
    // notes2: the writer the site found (null: nobody), when the answer names one.
    if (Object.hasOwn(raw.note, 'author')) {
      const a = raw.note.author;
      note.author = a && typeof a === 'object' && Number.isInteger(a.id) && a.id > 0 ? { id: a.id, name: String(a.name || '').slice(0, 64) || 'Someone' } : null;
      if (raw.note.remake === true) note.remake = true;
    }
  } else if (s === 'gave' && item?.c === GIFT_NOTE && raw?.note === true) {
    // The server's gift_given says only that a written note went (gifts.go "note": bool), not which:
    // the giving game knows that from its own give (gifts-feature takes the note it sent, by its id).
    note = { title: '', body: '', unnamed: true };
  }
  const ref = REF_RE.test(String(raw?.ref || '')) ? String(raw.ref) : '';
  const bagKey = bag && /^[a-zA-Z0-9_]{1,40}$/.test(String(raw?.bagKey || '')) ? String(raw.bagKey) : '';
  return { op, side: s, with: withP, item, box, ...(bag ? { bag, bagKey } : {}), note, ref };
}

/**
 * What one settled gift does to this player's game: { pack: { c: delta },
 * tool, addBox, removeBox, addNote, removeNote, line, counters }.
 * gift: normalizeGift; ctx: { table, label, level } (level: the receiver's, for the giver's quest).
 */
export function giftEffects(gift, { table, label, level = null } = {}) {
  const out = { pack: {}, tool: null, addBox: null, removeBox: null, addNote: null, removeNote: null, giveBag: null, takeBag: null, line: '', counters: [] };
  const name = gift.with.name;
  const gave = gift.side === 'gave';
  const sign = gave ? -1 : 1;
  let stack;
  let cls;
  if (gift.box) {
    cls = GIFT_WRAPPED;
    out.pack[GIFT_WRAPPED] = sign;
    stack = formatStack(GIFT_WRAPPED, 1, { items: { [GIFT_WRAPPED]: { name: 'Gift Box', plural: 'Gift Boxes' } } });
    if (gave) out.removeBox = { ref: gift.ref, items: gift.box };
    else out.addBox = { id: gift.op, items: gift.box, from: { id: gift.with.id, name }, at: Date.now() };
  } else if (gift.bag) {
    // #1586: the bag and all it holds, moved as one (takeable.js 276 addItemStack(this)); the line names the bag (272-273).
    cls = gift.item.c;
    stack = formatStack(cls, 1, table, label);
    const contents = gift.bag.map((it) => ({ ...it }));
    if (gave) out.takeBag = { c: cls, key: gift.bagKey || '', contents };
    else out.giveBag = { c: cls, contents };
  } else {
    const it = gift.item;
    cls = it.c;
    stack = formatStack(it.c, it.n, table, label);
    if (it.c === GIFT_NOTE && gift.note) {
      if (gave) out.removeNote = gift.note;
      else out.addNote = { ...arrivedNote(gift), lastEdited: Math.floor(Date.now() / 1000) };
    } else {
      out.pack[it.c] = sign * it.n;
      if (!gave && (it.r != null || it.t != null)) out.tool = { c: it.c, r: it.r ?? null, ...(it.t != null ? { t: it.t } : {}) };
    }
  }
  out.line = gave ? GIFT_TEXT.gave(name, stack) : GIFT_TEXT.got(name, stack);
  const count = gift.box || gift.bag ? 1 : gift.item.n;
  if (gave) {
    const detail = { to: gift.with.id, count };
    const lvl = Number(level);
    if (Number.isFinite(lvl) && lvl > 0) detail.toLevel = lvl;
    out.counters.push({ counter: `items_given:${cls}`, amount: 1, detail });
  } else {
    out.counters.push({ counter: `items_received:${cls}`, amount: 1, detail: { from: gift.with.id, count } });
  }
  return out;
}

/**
 * A given note as the receiver's pack keeps it (notes2): the writer the site named (yours again when
 * it comes back, nobody's, or the remake's words), else, from a server or site that names none, the giver.
 */
function arrivedNote(gift) {
  const { title, body } = gift.note;
  if (!Object.hasOwn(gift.note, 'author')) return { title, body, lastEditor: `player:${gift.with.id}` };
  return noteArrivedWords({ title, body, author: gift.note.author, ...(gift.note.remake ? { remake: true } : {}) }) || { title, body };
}

/**
 * #1073: a wrapped box as the whole stack it lies as on the ground (js/whole-stack.js), the way
 * takeable_drop moved the bag_gift_box_wrapped itemstack with its hiddenItems (takeable.js 157-213;
 * bag_gift_box_wrapped.js verbs.drop 174-193): one bag_gift_box_wrapped holding what was wrapped
 * (contents, each with its own wear in points and words in tags), its own words the box's id, giver and
 * when (tags[0].gift). Every store's move copies a stack whole, so it comes back up the same box
 * (stackBox). Null when it is no box.
 */
export function boxStack(box) {
  const clean = normalizeGiftsSlice({ boxes: [box] }).boxes[0];
  if (!clean) return null;
  const contents = clean.items.map((it) => ({
    classTsid: it.c,
    count: it.n,
    ...(it.r != null ? { points: [it.r] } : {}),
    ...(it.t != null ? { tags: [it.t] } : {}),
  }));
  return { classTsid: GIFT_WRAPPED, count: 1, ...(contents.length ? { contents } : {}), tags: [giftTag(clean)] };
}

/**
 * #1094: the words a wrapped box's copy keeps wherever it lies (js/tools.js tags, kind 'gift'): its id,
 * when it was wrapped and who gave it, as boxStack's own. What is inside belongs to that id (the gifts
 * slice, features/gifts-feature.js), not to how many wrapped boxes the pack holds, so any move that
 * keeps a copy's words (a cabinet, a bag, a Moving Box) keeps the box's contents too.
 */
export function giftTag(box) {
  const id = String(box?.id || '');
  if (!REF_RE.test(id)) return null;
  const from = cleanFrom(box?.from);
  return { gift: { id, at: n0(box?.at), ...(from ? { from } : {}) } };
}

/** #1094: the box id a wrapped copy's words name, or ''. */
export function giftTagId(tag) {
  const id = tag?.gift?.id;
  return typeof id === 'string' && REF_RE.test(id) ? id : '';
}

/**
 * #1073: the box a whole bag_gift_box_wrapped stack is (boxStack's), cleaned as the slice's are, or
 * null: another class, more than one, or a stack that names no box (one whose box was lost before).
 */
export function stackBox(stack) {
  if (stack?.classTsid !== GIFT_WRAPPED || Number(stack.count) !== 1) return null;
  const gift = stack.tags?.[0]?.gift;
  if (!gift || typeof gift !== 'object') return null;
  const items = (Array.isArray(stack.contents) ? stack.contents : []).map((c) => ({
    c: c?.classTsid ?? c?.cls,
    n: c?.count,
    ...(Array.isArray(c?.points) && c.points[0] != null ? { r: c.points[0] } : {}),
    ...(Array.isArray(c?.tags) && c.tags[0] != null ? { t: c.tags[0] } : {}),
  }));
  return normalizeGiftsSlice({ boxes: [{ id: gift.id, items, from: gift.from, at: gift.at }] }).boxes[0] || null;
}

/** The box a gift_given names: by its id (ref), else the first with the same contents. */
export function findBox(boxes, ref, items) {
  if (ref) {
    const i = boxes.findIndex((b) => b.id === ref);
    if (i >= 0) return i;
  }
  const key = (list) => JSON.stringify([...(list || [])].map((it) => [it.c, it.n]).sort());
  return boxes.findIndex((b) => key(b.items) === key(items));
}
