/**
 * The Auction House in multiplayer (register G333). The site owns the
 * listings and moves everything of value (groddle-afternoon-site
 * src/LedgerAuction.php); the rules and words are js/auctions.js. Solo has
 * no auctions: in solo this feature answers nothing and draws nothing.
 *
 * Where the original reached its auctions (the AS3 client, then the
 * glitch.com pages), and where they are here:
 * - Menu, Auctions (PlayerInfoButtons.as:45 addItem('Auctions')): the
 *   Auctions window, with All auctions, Sell (Post a new auction) and Your
 *   auctions, as the web pages had (glitch.com/auctions/, /auctions/create/).
 *   The window's look and its search, category, sort and seller filters are
 *   ours (reimagined: the pages themselves were never released).
 *   SOCIALUI (Austin 2026-11-30): it is the People window's shell (js/ui/social-window.js):
 *   the same header, tabs, tool bar, rows and footer; Cancel auction is in your
 *   own listing's ... menu, in red, and asks first (the listing fee is kept).
 * - A pack item's Find auctions (GetInfoDialog.as:189, StoreBuyUI.as:169:
 *   the item's auctions page), and Sell at auction (ours: the create page
 *   picked a stack from your pack; the pack popover goes straight to it).
 * - An item's Encyclopedia page, See them in the game (I958, ours): the window on that item (openClass).
 * - A vendor's buy window, Find auctions under the count (StoreBuyUI.as
 *   166-187; G803: players could not find the Auctions): vendorFindAuctions.
 * - Another player's menu, View Auctions (InteractionMenuController.as:
 *   560-562, "View active auctions from this person.").
 * - Deliveries (inc_mail.js mail_add_auction_delivery 1209-1212) come 10
 *   minutes after the sale, cancel or expiry, by red AFLC Frog (ticket 74,
 *   features/mail-courier-feature.js: answer_mail_prompt 335-339), which
 *   hands the stack straight into your pack wherever you are, as the source
 *   did; the remake's mailbox-only rule is kept for players' parcels, not
 *   for auctions. Each is also a letter from the Auction Fulfillment and
 *   Logistics Corporation with the stack attached (inc_mail.js 764-771):
 *   what came while you were away, or what you asked the frog to leave
 *   there, waits in the mailbox, and Receive at a mailbox asks the site
 *   (mailReceive), which puts the stack in your ledger first.
 *
 * Every move the site settled (listing, purchase, proceeds, delivery) comes
 * back as a receipt the save applies once (engine.query('ledgerReceipt'),
 * the trade slice's applied list); a missed one comes back on the next sync
 * (every 60 s while you have auctions or deliveries open, and on every
 * open), and a load applies anything still missed to the stored save
 * (Ledger::catchUp). A seller hears of a sale at the next sync: "Someone
 * bought your auction of 3x Tomatoes" (inc_auctions.js:452-479), with
 * auctions_sold_<class> counted once per sale for Tater 'n' Mater.
 *
 * I718 (inventions: auction-slip): a seller can write a short slip with a listing (Sell, Slip for the buyer),
 * such as where an old pick was found. It is only words: every row shows it under the item, on its own
 * paper strip, marked "Slip from the seller", so it never reads as what the item does; the buyer has it in
 * the delivery's letter and under Your auctions, Bought. A blocked player's slips are not shown. The box is
 * there only when the site keeps slips (rules.slip, its longest).
 *
 * QA: canvas data auctionsPanel (closed|browse|post|mine), auctionsLast,
 * auctionsActive (your active listing ids), auctionsMail (deliveries in the
 * mailbox), auctionsCounted (the quest counters the last sales counted);
 * window.groddleAuctions in multiplayer.
 */

import { isPlainKey } from '../client-hotkeys.js?v=06da6560';
import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { priceText } from '../price.js?v=35cd2331';
import { ITEM_CATALOG, addItem, countItem, itemIcon, listPackSlots, removeItem } from '../inventory.js?v=f2b875a0';
import { keptCopies, keptLeaves, keptWhy } from '../kept-items.js?v=7c85f85a';
import { scriptFromTag, scriptLabel } from '../teleportation.js?v=f2b7d6a2';
import { TOOL_CONDITION_CATALOG, copyTagKind, leavingCopyTag, leavingToolWear, receiveToolCopy } from '../tools.js?v=b7d8e78e';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { createItemPicker } from '../ui/item-picker.js?v=a142da40';
import { countStart } from '../ui/count-chooser.js?v=aa3089ab';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { copyNote, copyPicks, copyWire, markLeaving, packPicks, pickKey, takeCopies, unkeptCopyPicks } from '../copy-picks.js?v=ef920ff5';
import {
  AUCTIONS_HANDOFF_CHANNEL,
  AUCTION_TEXT as T,
  DEFAULT_RULES,
  auctionable,
  auctionsLinkFrom,
  ENDED_GROUPS,
  ago,
  arrivedWhileOutText,
  auctionNoteReportable,
  auctionNoteWords,
  auctionSlipReportable,
  commission,
  countName,
  deliveryMail,
  endsIn,
  listingFee,
  newListingId,
  normalizeAuctionsSlice,
  normalizeListing,
  normalizeReceipt,
  normalizeRules,
  othersListings,
  purchaseBadges,
  receiptEffects,
  saleCounters,
  slipWords,
  soldText,
  splitEnded,
  suggestedPrice,
  unitPrice,
} from '../auctions.js?v=06872c89';
import { receiptCopy } from '../player-mail.js?v=98f9fcf9';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { GROUND_NOTE_TEXT } from '../ground-notes.js?v=ecf380c9';
import { openReportView } from '../note-view.js?v=2c43f4c5';
import { readNoteWords } from './street-furniture-feature.js?v=2875d70c';
import { createSocialWindow, swBtn, swChip, swEl, swEmpty, swRow, swSearch, swSection, swSeg } from '../ui/social-window.js?v=71429057';
import { copyIcon } from '../books.js?v=fba540f4';

/** The currants ledger's words for a move that names no item: l listed, b bought, p a sale paid. */
const AUCTION_NOTES = { l: 'Listing fees', b: 'Bought', p: 'Sold' };

export const AUCTIONS_FEATURE_ID = 'auctions';

/**
 * Convert a server delivery timestamp (`serverAt`, ms) into the local clock using the server's
 * current time (`serverNow`, ms). Adds a small safety buffer when the delivery is still in the
 * future so a player whose PC clock runs fast (or rounding/jitter) never spawns the red frog
 * before the server's `deliver_at` has arrived.
 */
export function adjustDeliveryAt(serverAt, serverNow, localNow = Date.now(), bufferMs = 1500) {
  const at = Math.floor(Number(serverAt) || 0);
  if (at <= 0) return 0;
  const sNow = Math.floor(Number(serverNow) || 0);
  if (sNow <= 0) return at;
  const offset = Math.floor(Number(localNow) || 0) - sNow;
  return at > sNow ? at + offset + Math.max(0, Math.floor(Number(bufferMs) || 0)) : at + offset;
}

/**
 * #1110: what the Browse list shows (its search, filters, sort and page). The list keeps its scroll while this
 * stays (an answer redrawn, a buy), and goes back to its top when it changes: More, Newer, a new filter or sort.
 */
export function browseView(filters = {}, page = 1) {
  const f = filters || {};
  return JSON.stringify([String(f.q || ''), String(f.cat || ''), String(f.c || ''), f.seller ? Number(f.seller.id) || String(f.seller.name || '') : '', String(f.sort || ''), Number(page) || 1]);
}
const TABLE_URL = 'assets/content/trade-items.json';
const SYNC_EVERY_MS = 60000;
const VIEW_VERB = 'auctions_view';

let slice = normalizeAuctionsSlice(null);
let multiplayer = false;

// SOCIALUI: the window, its rows and buttons are js/ui/social-window.js (SW_STYLE); these are the Auctions' own parts.
const STYLE = `
.auc-win .sw-row.auc-row { grid-template-columns: 44px minmax(0, 1fr) auto auto; }
.auc-win .sw-row.auc-row.is-mine { background: color-mix(in srgb, var(--accent-soft) 55%, transparent); }
.auc-icon { position: relative; width: 40px; height: 40px; display: grid; place-items: center; border-radius: var(--radius-lg); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--border); }
.auc-icon img { width: 34px; height: 34px; object-fit: contain; }
.auc-win button.auc-icon { padding: 0; border: 0; cursor: pointer; font: inherit; color: inherit; }
.auc-win button.auc-icon:hover, .auc-win button.auc-icon:focus-visible { box-shadow: inset 0 0 0 2px var(--accent); outline: none; }
.auc-info-i { position: absolute; left: -5px; top: -5px; width: 17px; height: 17px; border-radius: var(--radius-pill); background: var(--accent); color: var(--text-inverse); font-size: var(--fs-2xs); font-weight: var(--fw-heavy); font-style: normal; line-height: 17px; text-align: center; }
:root.touch-phone .auc-win button.auc-icon::after { content: ''; position: absolute; inset: -4px; }
.auc-icon b { position: absolute; right: -5px; bottom: -4px; min-width: 18px; height: 17px; box-sizing: border-box; padding: 0 5px; border-radius: var(--radius-pill); background: var(--text); color: var(--text-inverse); font-size: var(--fs-2xs); font-weight: var(--fw-heavy); line-height: 17px; text-align: center; }
.auc-price { text-align: right; white-space: nowrap; }
.auc-price strong { display: block; font-size: var(--fs-base); font-weight: var(--fw-heavy); color: var(--text); }
.auc-price span { display: block; font-size: var(--fs-xs); color: var(--text-subtle); }
.auc-price .auc-cur, .sw-meta .auc-cur { color: var(--currants); }
.auc-win .sw-row .auc-buy { min-width: 58px; }
.auc-tools :is(select, .combo-input) { height: 34px; box-sizing: border-box; padding: 0 var(--sp-6); border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); font-size: var(--fs-md); font-weight: var(--fw-bold); color: var(--text); max-width: 100%; }
.auc-tools .combo { width: calc(var(--combo-longest, 12) * 0.6em + 2.6rem); max-width: 100%; flex: none; }
.auc-tools .combo-input { padding-right: 1.9rem; }
.auc-tools .combo-input:focus { box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 35%, transparent); }
.auc-pager { display: flex; gap: var(--sp-4); justify-content: center; align-items: center; margin-top: var(--sp-4); color: var(--text-muted); font-size: var(--fs-sm); }
.auc-win .item-picker { margin: 0 var(--sp-4) var(--sp-4); }
/* W151: two and a half rows of the pack in a short window, so the price is on show under it. */
@media (max-height: 780px) { .auc-win .item-picker-grid { max-height: 164px; } }
.auc-sell p { margin: var(--sp-2) 0; }
.auc-sell label { display: flex; gap: var(--sp-4); align-items: center; flex-wrap: wrap; margin: var(--sp-3) 0; font-weight: var(--fw-heavy); color: var(--text-muted); font-size: var(--fs-sm); }
.auc-sell label, .auc-sell input { scroll-margin-bottom: 76px; } /* past the bar that stays at the foot */
.auc-sell input { width: 92px; height: 34px; box-sizing: border-box; padding: 0 var(--sp-5); border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface); text-align: right; font-size: var(--fs-base); font-weight: var(--fw-heavy); color: var(--text); }
.auc-slip { grid-column: 2 / -1; min-width: 0; justify-self: start; box-sizing: border-box; max-width: 100%; margin-top: calc(-1 * var(--sp-2)); padding: var(--sp-2) var(--sp-4); border-left: 3px solid var(--border-strong); border-radius: var(--radius-xs); background: var(--surface); color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-snug); overflow: hidden; overflow-wrap: anywhere; }
.auc-slip b { font-weight: var(--fw-heavy); color: var(--text-subtle); }
.auc-slip q { font-style: italic; quotes: '“' '”'; }
.auc-sell .auc-slip-in { display: block; }
.auc-sell .auc-slip-in textarea { display: block; width: 100%; height: 3.6em; box-sizing: border-box; margin-top: var(--sp-2); padding: var(--sp-3) var(--sp-5); border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface); font: inherit; font-size: var(--fs-base); font-weight: var(--fw-regular); color: var(--text); resize: none; }
.auc-sell .auc-slip-in small { display: block; margin-top: var(--sp-3); color: var(--text-subtle); font-size: var(--fs-xs); line-height: var(--lh-snug); font-weight: var(--fw-regular); }
.auc-costs { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-5); margin-top: var(--sp-3); }
.auc-costs small { display: block; color: var(--text-subtle); font-size: var(--fs-xs); line-height: var(--lh-snug); font-weight: var(--fw-regular); }
.auc-ended-seg { padding: var(--sp-1) var(--sp-4) var(--sp-3); }
:root.touch-phone .auc-win .sw-row.auc-row { grid-template-columns: 44px minmax(0, 1fr) auto; }
:root.touch-phone .auc-win .auc-row .auc-price { grid-column: 3; grid-row: 1; }
:root.touch-phone .auc-win .auc-row .auc-icon { grid-column: 1; grid-row: 1 / span 2; align-self: start; margin-top: 2px; }
:root.touch-phone .auc-win .auc-row .sw-what { grid-column: 2; grid-row: 1 / span 2; }
:root.touch-phone .auc-win .auc-row .sw-acts { grid-column: 3; grid-row: 2; }
:root.touch-phone .auc-win .auc-row .sw-l2 { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
:root.touch-phone .auc-win .auc-row .auc-slip { grid-column: 1 / -1; grid-row: 3; }
:root.touch-phone .auc-win .sw-search { flex-basis: 100%; }
:root.touch-phone .auc-costs { grid-template-columns: 1fr; }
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

const money = priceText;

function createSession(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  let table = null;
  let tableLoading = null;
  let rules = { ...DEFAULT_RULES };
  let cats = [];
  /** The last /auctions/mine answer. */
  let mine = { active: [], ended: [], deliveries: [], listable: {}, receipts: [] };
  let haveMine = false;
  let tab = 'browse';
  let endedTab = ''; // Your auctions' ended part: bought, sold or expired (#84)
  let open = false;
  const filters = { q: '', cat: '', c: '', seller: null, sort: 'new', page: 1 };
  let results = { auctions: [], total: 0, page: 1, per: 20 };
  let browseShown = ''; // #1110: browseView of the list as last drawn
  let pick = null; // the Post tab: { c, n, cost, touched, copy?, copies?, r?, t?, note? } (R18: the copy chosen)
  let lowest = null; // { c, each } the lowest active price per one of pick.c
  let busy = false;
  let lastLine = '';
  let syncing = null;
  let syncedAt = 0;
  let clockOffset = 0;
  const startedAt = Date.now();

  const label = (c, n = 1) => {
    const row = table?.items?.[c];
    if (row) return n === 1 ? row.name : row.plural || row.name;
    return itemName(c, n);
  };
  // #1646: a copy's own picture where its words are at hand (a Book's cover, I428), else the class's.
  const iconFor = (c, t) => copyIcon(c, t) || ITEM_CATALOG[c]?.icon || itemIcon(c);

  function loadTable() {
    if (table || tableLoading) return tableLoading;
    tableLoading = fetchRetry(TABLE_URL, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => { table = t && t.items ? t : { items: {}, untradeable: {} }; if (open) render(); })
      .catch(() => { tableLoading = null; });
    return tableLoading;
  }
  loadTable();

  // —— Calls ——

  /** A site call: { ok, data } with a refusal's own words on 409. */
  async function call(fn) {
    try {
      return { ok: true, status: 200, data: await fn() };
    } catch (err) {
      const data = err?.data && typeof err.data === 'object' ? err.data : null;
      return { ok: false, status: Number(err?.status) || 0, data, text: String(data?.text || data?.message || err?.message || T.offline) };
    }
  }

  /** The save as the site will compare it: written before a listing or a purchase (savedThrough, R28; best effort, the call goes on either way). */
  async function persist() {
    engine.save?.();
    await savedThrough(saveStore);
  }

  // —— Applying what the site settled ——

  function messageFor(op) {
    return (engine.mailMessages?.() || []).find((m) => m.ledger === op) || null;
  }

  /** One settled move, once (the trade slice's applied list): true when applied now. `chosen`: the copies posted (R18). */
  function applyReceipt(raw, { quiet = false, r = null, t = null, chosen = null, of = null } = {}) {
    const receipt = normalizeReceipt(raw);
    if (!receipt) return false;
    if (engine.query?.('ledgerReceipt', receipt.op, engine) !== true) {
      if (receipt.kind === 'd') claimMail(receipt.op);
      return false;
    }
    const fx = receiptEffects(receipt);
    const came = receiptCopy(raw);
    const inv = engine.inv;
    for (const [c, d] of Object.entries(fx.pack)) {
      if (d > 0) {
        addItem(inv, c, d);
        // The tools that came keep the listing's wear; yours keep their own (js/tools.js copies).
        // ... and their own words (one copy: a Cubimal's name ...).
        const own = came?.c === c ? came : { r, t };
        if ((own.r != null || own.t != null) && TOOL_CONDITION_CATALOG[c] && engine.toolState) receiveToolCopy(engine.toolState, c, own.r, d, own.t);
      } else {
        // The copies posted are the ones that leave (js/copy-picks.js), not the last of the class.
        if (chosen?.c === c && engine.toolState) takeCopies(engine.toolState, c, chosen, -d);
        removeItem(inv, c, Math.min(countItem(inv, c), -d));
      }
    }
    if (fx.currants) {
      engine.pc.currants = Math.max(0, Math.floor(Number(engine.pc.currants) || 0) + fx.currants);
      noteCurrants(engine.pc, fx.currants, 'auction', of?.c ? { c: of.c, n: of.n } : { l: AUCTION_NOTES[receipt.kind] || '' });
    }
    if (receipt.kind === 'd') claimMail(receipt.op);
    engine.updateHud?.();
    engine.refreshPack?.();
    if (!quiet) engine.save?.();
    return true;
  }

  function claimMail(op) {
    const m = messageFor(op);
    if (m) {
      m.attachmentsClaimed = true;
      m.read = true;
    }
  }

  /**
   * The deliveries the site holds for you, as letters in the mailbox (once
   * each; a deleted one comes back until it is received). A delivery is
   * announced once when it arrives (slice.seenOut keeps the newest told):
   * the source's "arrived while you were out" for ones that came before
   * this session, a toast and the mail sound for the rest.
   */
  function mailDeliveries(list, serverNow) {
    const localNow = Date.now();
    const sNow = Number(serverNow) > 0 ? Number(serverNow) : 0;
    if (sNow > 0) clockOffset = localNow - sNow;
    const now = sNow || localNow;
    let added = 0;
    const away = [];
    let arrived = 0;
    let newest = slice.seenOut;
    for (const d of list) {
      const row = deliveryMail(d);
      if (!row) continue;
      // Convert server deliver_at into the client's local clock so fast PC clocks don't spawn the frog early.
      const localAt = adjustDeliveryAt(d.at, sNow, localNow);
      if (localAt > 0) row.deliveryAt = localAt;
      // mail_login (send_unsent_auctions_to_inbox): what came while you were away is in the mailbox.
      const cameAway = (localAt || d.at) <= startedAt;
      let have = (engine.mailMessages?.() || []).find((m) => m.id === row.id);
      if (have) {
        if (d.collected) claimMail(row.ledger);
        else if (have.deleted) have.deleted = false;
        if (!have.ledger) have.ledger = row.ledger;
        if (!have.auction) have.auction = row.auction;
        if (!have.subject) have.subject = row.subject; // G570: saved before subjects
        // The site says when it arrives (adjusted to local clock).
        if (row.deliveryAt && have.deliveryAt !== row.deliveryAt && !d.collected) have.deliveryAt = row.deliveryAt;
        // A row saved before the frog carried auctions, still on its way: the frog brings it.
        if (!have.express && !d.collected && d.at > now) Object.assign(have, { express: true, inMailbox: false });
        if (have.express && !have.inMailbox && cameAway) have.inMailbox = true;
      } else if (!d.collected) {
        have = engine.deliverMail?.({ ...row, express: true, inMailbox: cameAway });
        added += 1;
      }
      if (!d.collected && d.at <= now && d.at > slice.seenOut) {
        newest = Math.max(newest, d.at);
        if (cameAway) away.push(d.kind);
        // The red frog announces its own ("Special delivery!"); only one already in the mailbox is told here.
        else if (!have?.express || have.inMailbox) arrived += 1;
      }
    }
    if (newest > slice.seenOut) slice.seenOut = newest;
    if (away.length) {
      const text = arrivedWhileOutText(away[0]);
      engine.pushActivity?.(text);
      engine.toast?.(text, 5200);
    }
    if (arrived) {
      lastLine = T.arrived;
      engine.pushActivity?.(T.arrived);
      engine.toast?.(T.arrived, 4200);
      // The chime tells you wherever you are; the recording is the Mailbox's own creak, looped beside it (mailbox-art.js).
      engine.playSound?.('HAS_MAIL', { volume: 0.5, synth: true });
    }
    if (added || away.length || arrived) engine.save?.();
    return added;
  }

  /** Sales not told yet: the source's prompt, the quest counters, once each. */
  function tellSales(ended) {
    const fresh = ended.filter((a) => a.mine && a.status === 'bought' && !slice.told.includes(a.id));
    if (!fresh.length) return;
    const counted = [];
    for (const a of fresh) {
      for (const row of saleCounters(a)) {
        engine.achievement?.(row.counter, row.amount);
        counted.push(`${row.counter}+${row.amount}`);
      }
      slice.told.push(a.id);
    }
    engine.setData?.('auctionsCounted', counted.join(','));
    slice.told = slice.told.slice(-120);
    const text = soldText(fresh.map((a) => countName(a.c, a.n, table, label)));
    lastLine = text;
    engine.pushActivity?.(text);
    engine.playSound?.('VENDOR_SELL', { volume: 0.55 });
    engine.prompt?.({ text, choices: [{ label: 'OK', value: 'accept' }] });
    engine.save?.();
  }

  /** Expired listings told once (the source's activity_notify auction_expire). */
  function tellExpired(ended) {
    for (const a of ended) {
      if (!a.mine || a.status !== 'expired' || slice.told.includes(a.id)) continue;
      slice.told.push(a.id);
      engine.pushActivity?.(T.expired(countName(a.c, a.n, table, label)));
    }
  }

  /** The auction a sale's or a purchase's receipt is for, among the listings that came with it (the currants ledger names it). */
  function receiptListing(receipt, d) {
    const m = /^auc-([0-9a-f]{16})-[bp]$/.exec(String(receipt?.op || ''));
    return (m && [...(d.ended || []), ...(d.deliveries || []).map((x) => ({ ...x, ...(x.item || {}) }))].find((x) => String(x?.id || '') === m[1])) || null;
  }

  async function sync() {
    if (syncing) return syncing;
    syncing = (async () => {
      syncedAt = Date.now();
      const r = await call(() => account.myAuctions());
      if (!r.ok || !r.data) return false;
      if (!table) await loadTable();
      const d = r.data;
      rules = normalizeRules(d.rules);
      for (const receipt of Array.isArray(d.receipts) ? d.receipts : []) applyReceipt(receipt, { quiet: true, of: receiptListing(receipt, d) });
      mine = {
        active: (d.active || []).map(normalizeListing).filter(Boolean),
        ended: (d.ended || []).map(normalizeListing).filter(Boolean),
        deliveries: Array.isArray(d.deliveries) ? d.deliveries.filter((x) => x && x.id) : [],
        listable: d.listable && typeof d.listable === 'object' ? d.listable : {},
      };
      haveMine = true;
      mailDeliveries(mine.deliveries, Number(d.now) || Date.now());
      tellSales(mine.ended);
      tellExpired(mine.ended);
      engine.save?.();
      publish();
      if (open) render();
      return true;
    })().finally(() => { syncing = null; });
    return syncing;
  }

  // —— The window: the People window's shell (SOCIALUI, js/ui/social-window.js) ——

  const style = el('style', { id: 'auctions-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const sw = createSocialWindow({
    title: T.title,
    icon: 'assets/ui/menu/auctions.svg',
    tabs: [['browse', T.browse], ['post', T.post], ['mine', T.mine]].map(([id, label]) => ({ id, label, attrs: id === 'post' ? { title: T.postTitle } : {} })),
    tabAttr: 'data-auctions-tab',
    shadeAttrs: { class: 'sw-shade auc-shade', 'data-auctions-shade': '' },
    winAttrs: { class: 'sw-win auc-win', 'data-auctions-window': '', 'aria-label': T.title },
    closeAttrs: { class: 'sw-x auc-x', 'data-auctions-close': '' },
    panelAttrs: { browse: { class: 'sw-panel', 'data-auctions-panel': 'browse' }, post: { class: 'sw-panel', 'data-auctions-panel': 'post' }, mine: { class: 'sw-panel', 'data-auctions-panel': 'mine' } },
    onTab: (id) => { if (open && id !== tab) show(id); },
    onClose: () => {
      open = false;
      publish();
    },
  });
  const shade = sw.shade;
  // I1266: O closes the window it opened. The window keeps its keys from the game, so it asks here.
  shade.addEventListener('keydown', (e) => {
    if (e.repeat || !isPlainKey(e, 'o') || sw.menuOpen || e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    close();
  });
  const status = sw.statusEl;
  status.setAttribute('data-auctions-status', '');
  sw.hint('browse', T.hint);
  sw.hint('post', T.postHint);
  sw.hint('mine', T.hint);
  const panels = sw.panels;
  // All auctions' tool bar: search, then type and sort (kept, so typing never loses the box).
  const finder = swSearch('Search by item or seller', { attrs: { 'data-auctions-q': '', 'aria-label': 'Search auctions' } });
  const q = finder.input;
  q.addEventListener('input', () => {
    filters.q = q.value;
    filters.page = 1;
    clearTimeout(searchTimer);
    const typed = q.value.trim();
    const ready = !typed || typed.length >= rules.searchMin;
    sw.say('browse', ready ? '' : `(${T.searchHint})`);
    if (ready) searchTimer = setTimeout(search, 350);
  });
  const cat = el('select', { 'aria-label': 'Browse by type', 'data-auctions-cat': '' });
  cat.addEventListener('change', () => { filters.cat = cat.value; filters.page = 1; search(); });
  const sort = el('select', { 'aria-label': 'Sort', 'data-auctions-sort': '' });
  for (const [k, name] of [['new', 'Latest auctions'], ['unit', 'Lowest price each'], ['price', 'Lowest total price'], ['ends', 'Ending soonest']]) sort.append(el('option', { value: k }, name));
  sort.addEventListener('change', () => { filters.sort = sort.value; filters.page = 1; search(); });
  panels.browse.tools.classList?.add?.('auc-tools');
  panels.browse.tools.append(finder.el, cat, sort);
  let catsDrawn = '';

  const menu = document.getElementById?.('more-list');
  if (menu) {
    const btn = el('button', { id: 'auctions-btn', type: 'button', class: 'chrome-btn', title: T.menuTip }, T.title);
    btn.addEventListener('click', () => openWindow());
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(btn, before);
    else menu.append(btn);
  }

  function publish() {
    engine.setData?.('auctionsPanel', open ? tab : 'closed');
    engine.setData?.('auctionsLast', lastLine);
    engine.setData?.('auctionsActive', mine.active.map((a) => a.id).join(','));
    engine.setData?.('auctionsMail', (engine.mailMessages?.() || []).filter((m) => m.ledger && !m.deleted && !m.attachmentsClaimed).map((m) => m.ledger).join(','));
    sw.setCount('mine', haveMine ? mine.active.length : null);
    // The meta line: "You have 1,250₡".
    const have = Math.max(0, Math.floor(Number(engine.pc?.currants) || 0));
    sw.setMeta([`${T.have} `, el('span', { class: 'sw-cur' }, money(have))]);
  }

  function say(text, kind = '') {
    lastLine = text || lastLine;
    sw.say(tab, text || '', kind === 'error' ? 'bad' : '');
    publish();
  }

  function openWindow(opts = {}) {
    open = true;
    if (opts.c != null || opts.seller != null) {
      Object.assign(filters, { q: '', cat: '', c: opts.c || '', seller: opts.seller || null, page: 1 });
    }
    const id = opts.tab || 'browse';
    tab = id;
    sw.open(id);
    say('');
    show(id, opts);
    sync();
    return true;
  }

  function close() {
    sw.close();
  }

  function show(id, opts = {}) {
    tab = id;
    if (sw.tab !== id) sw.show(id);
    if (id === 'browse') search();
    if (id === 'post' && opts.c) choose(opts.c, opts.copy != null ? copyPick(opts.c, opts.copy) : null);
    render();
  }

  function render() {
    publish();
    if (!open) return;
    if (tab === 'browse') renderBrowse();
    else if (tab === 'post') renderPost();
    else renderMine();
  }

  // —— All auctions ——

  let searchTimer = 0;
  async function search() {
    const params = { sort: filters.sort, page: filters.page };
    if (filters.q.trim().length >= rules.searchMin) params.q = filters.q.trim();
    if (filters.cat) params.cat = filters.cat;
    if (filters.c) params.c = filters.c;
    if (filters.seller) params.seller = filters.seller.id;
    // Your own listings are in Your auctions (#84), unless you asked for them.
    if (!filters.seller?.mine) params.others = 1;
    busy = true;
    if (tab === 'browse') renderBrowse();
    const r = await call(() => account.auctions(params));
    busy = false;
    if (r.ok && r.data) {
      results = { auctions: othersListings((r.data.auctions || []).map(normalizeListing), { keepMine: !!filters.seller?.mine }), total: Number(r.data.total) || 0, page: Number(r.data.page) || 1, per: Number(r.data.per) || 20 };
      if (Array.isArray(r.data.cats)) cats = r.data.cats;
      rules = normalizeRules(r.data.rules);
    } else say(r.text, 'error');
    if (open && tab === 'browse') renderBrowse();
  }

  /** #881: an item's Get Info window (game.js openItemInfo), over the Auctions window. */
  function openInfo(c) {
    engine.setData?.('auctionsInfo', c);
    engine.openItemInfo?.(c);
  }

  /** One listing: the item's picture with its count, its name, the seller · when · ends line, the price, then Buy (or your own listing's ... menu). */
  function listingRow(a, { actions = true, why = '' } = {}) {
    // A Teleportation Script goes by its street, here as everywhere (teleportation_script.js getLabel 254-260).
    const script = copyTagKind(a.c) === 'script' ? scriptFromTag(a.t) : null;
    // notes2: a written note goes by its title (note.js getLabel 209-218), and reads with its writer.
    const noteWords = auctionNoteWords(a);
    const name = script ? scriptLabel(script) : noteWords ? `${label(a.c, a.n)} ${copyNote(a.c, a.r ?? null, a.t)}` : label(a.c, a.n);
    const noteItems = noteWords ? [
      { label: T.readNote, sub: T.readNoteSub, attrs: { 'data-auction-read': a.id }, run: () => readNote(a) },
      ...(auctionNoteReportable(a) ? [{ label: T.reportNote, sub: T.reportNoteSub, attrs: { 'data-auction-report': a.id }, run: () => reportNote(a) }] : []),
    ] : [];
    // I718: a blocked player's words are not shown (buddies-feature realtimeHidden), as their chat is not.
    const slip = a.slip && (a.mine || !engine.query?.('realtimeHidden', a.seller.id, engine)) ? a.slip : '';
    if (slip && !auctionNoteReportable(a) && auctionSlipReportable(a)) noteItems.push({ label: T.reportSlip, sub: T.reportSlipSub, attrs: { 'data-auction-report': a.id }, run: () => reportSlip(a) });
    // #881: the picture is the item's Get Info button (its "i" in the corner), as glitch.com's
    // list linked each picture to the auction's page with the item's description.
    const ic = el('button', { type: 'button', class: 'auc-icon auc-info', 'data-auction-info': a.c, title: T.infoTip, 'aria-label': T.infoLabel(name) });
    const img = el('img', { src: iconFor(a.c, a.t), alt: '' });
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    ic.append(img);
    if (a.n > 1) ic.append(el('b', {}, String(a.n)));
    ic.append(el('i', { class: 'auc-info-i', 'aria-hidden': 'true' }, 'i'));
    ic.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      openInfo(a.c);
    });
    const meta = [];
    if (a.mine) meta.push('Your auction');
    else {
      meta.push('Seller: ');
      const who = el('button', { type: 'button', class: 'sw-link', 'data-auction-seller': String(a.seller.id) }, a.seller.name);
      who.addEventListener('click', (e) => { e?.stopPropagation?.(); Object.assign(filters, { seller: { ...a.seller, mine: a.mine }, q: '', c: '', cat: '', page: 1 }); show('browse'); });
      meta.push(who);
    }
    meta.push(` · ${ago(a.at)}`);
    if (a.status === 'active') {
      const left = Number(a.ends) - Date.now();
      meta.push(left > 0 && left < 3 * 3600 * 1000 ? el('span', { class: 'sw-soon' }, ` · Ends in ${endsIn(a.ends)}`) : ` · Ends in ${endsIn(a.ends)}`);
    }
    if (a.r != null && TOOL_CONDITION_CATALOG[a.c] && !TOOL_CONDITION_CATALOG[a.c].noMeter) meta.push(` · ${a.r} uses left`);
    if (why) meta.push(` · ${why}`);
    const acts = [];
    if (actions && a.status === 'active') {
      if (a.mine) {
        // Cancel auction: in the ... menu, red and last, and it asks first (the listing fee is kept).
        acts.push(sw.moreButton(name, () => [
          ...noteItems,
          { label: T.findMore, sub: T.findMoreSub(label(a.c, 2)), attrs: { 'data-auction-find': a.id }, run: () => { Object.assign(filters, { c: a.c, q: '', cat: '', seller: null, page: 1 }); show('browse'); } },
          { sep: true },
          { label: T.cancelVerb, sub: T.cancelSub, danger: true, attrs: { 'data-auction-cancel': a.id }, disabled: busy, run: () => confirmCancel(a) },
        ], { attrs: { 'data-auction-more': a.id } }));
      } else {
        // notes2: Read note and Report note sit in the ... menu beside Buy.
        if (noteItems.length) acts.push(sw.moreButton(name, () => noteItems, { attrs: { 'data-auction-more': a.id } }));
        // Two clicks: Buy, then the price to confirm it (ours; the web page had its own purchase page).
        const b = swBtn('Buy', { kind: 'primary', cls: 'auc-buy auc-btn', attrs: { 'data-auction-buy': a.id }, disabled: busy });
        let armed = 0;
        b.addEventListener('click', () => {
          if (Date.now() - armed < 5000) {
            armed = 0;
            b.classList?.remove?.('is-armed');
            buy(a);
            return;
          }
          armed = Date.now();
          b.textContent = `Buy for ${money(a.cost)}?`;
          b.classList?.add?.('is-armed');
          b.dataset.auctionConfirm = '';
          say(slip ? T.slipBuy : 'Click again to buy. It goes back to Buy in 5 seconds.');
          setTimeout(() => {
            if (armed && Date.now() - armed >= 5000 && b.isConnected) {
              armed = 0;
              b.textContent = 'Buy';
              b.classList?.remove?.('is-armed');
              delete b.dataset.auctionConfirm;
            }
          }, 5100);
        });
        acts.push(b);
      }
    }
    const row = swRow({ pic: ic, name, meta, actions: acts, cls: `auc-row${a.mine ? ' is-mine' : ''}`, attrs: { 'data-auction': a.id, 'data-class': a.c }, metaAttrs: { class: 'sw-l2 auc-meta' } });
    const price = el('div', { class: 'auc-price' });
    price.append(el('strong', {}, `${a.n} for ${money(a.cost)}`));
    if (a.n > 1) price.append(el('span', {}, `${priceText(unitPrice(a.cost, a.n))} each`));
    row.insertBefore(price, row.swActs);
    if (slip) {
      // Under the item, on its own strip, and always said to be the seller's: it can't read as what the item does.
      const strip = el('div', { class: 'auc-slip', 'data-auction-slip': a.id, ...(a.mine ? {} : { title: T.slipTip }) });
      strip.append(el('b', {}, a.mine ? T.slipMine : T.slipFrom), document.createTextNode(' '), el('q', { dir: 'auto' }, slip));
      row.append(strip);
    }
    return row;
  }

  function renderBrowse() {
    // The tool bar stays; only the type list, the chips and the list are drawn again.
    if (document.activeElement !== q && q.value !== filters.q) q.value = filters.q;
    const catsKey = JSON.stringify(cats);
    if (catsKey !== catsDrawn) {
      catsDrawn = catsKey;
      cat.replaceChildren(el('option', { value: '' }, 'All types'), ...cats.map(([k, name]) => el('option', { value: k }, name)));
    }
    cat.value = filters.cat;
    sort.value = filters.sort;
    const chips = panels.browse.chips;
    chips.replaceChildren();
    const chip = (text, drop, key) => {
      const c = el('span', { class: 'sw-fchip', [`data-auctions-chip-${key}`]: '' }, text);
      const x = el('button', { type: 'button', 'aria-label': `Clear ${text}` }, '×');
      x.addEventListener('click', () => { drop(); filters.page = 1; search(); });
      c.append(x);
      chips.append(c);
    };
    if (filters.c) chip(`Auctions for ${label(filters.c, 2)}`, () => { filters.c = ''; }, 'class');
    if (filters.seller) chip(`${filters.seller.name}'s auctions`, () => { filters.seller = null; }, 'seller');
    chips.hidden = !chips.children?.length;
    const nodes = [];
    const list = el('ul', { class: 'sw-rows auc-list', 'data-auctions-list': '' });
    for (const a of results.auctions) list.append(listingRow(a));
    nodes.push(list);
    if (!results.auctions.length) nodes.push(busy ? swEmpty('tag', 'Looking…', '') : swEmpty('tag', T.none, T.noneLine, null, { 'data-auctions-none': '' }));
    const pages = Math.max(1, Math.ceil(results.total / results.per));
    if (pages > 1) {
      const pager = el('div', { class: 'auc-pager' });
      const prev = swBtn('Newer', { attrs: { 'data-auctions-newer': '' }, disabled: results.page <= 1, run: () => { filters.page = Math.max(1, results.page - 1); search(); } });
      const next = swBtn('More', { attrs: { 'data-auctions-more-pages': '' }, disabled: results.page >= pages, run: () => { filters.page = results.page + 1; search(); } });
      pager.append(prev, el('span', {}, `Page ${results.page} of ${pages}`), next);
      nodes.push(pager);
    }
    const body = panels.browse.body;
    // #1110: another page or filter opens at the top of its list; the same one redrawn keeps its place.
    const view = browseView(filters, results.page);
    const keep = view === browseShown ? body.scrollTop : 0;
    browseShown = view;
    body.replaceChildren(...nodes);
    body.scrollTop = keep;
  }

  async function buy(a) {
    if (busy) return;
    if ((Number(engine.pc.currants) || 0) < a.cost) return say("You don't have enough currants.", 'error');
    busy = true;
    say('Buying…');
    await persist();
    const r = await call(() => account.buyAuction(a.id));
    busy = false;
    if (!r.ok || r.data?.status !== 'bought') {
      say(r.text || r.data?.text || "That didn't work.", 'error');
      search();
      return;
    }
    applyReceipt(r.data.receipt, { of: a });
    for (const id of purchaseBadges(a.cost)) engine.grantAchievement?.(id);
    const line = T.bought(countName(a.c, a.n, table, label), a.cost);
    engine.pushActivity?.(line);
    engine.playSound?.('PURCHASE_ITEM', { volume: 0.6 });
    say(line);
    await sync();
    search();
  }

  /** notes2: a listed note read as a note is anywhere: its words and who wrote it, with Report on somebody else's. */
  function readNote(a) {
    const words = auctionNoteWords(a);
    if (!words) return;
    const extra = auctionNoteReportable(a) ? [{ label: GROUND_NOTE_TEXT.report, onClick: () => reportNote(a) }] : [];
    readNoteWords(engine, words, { kicker: T.noteKicker, extra });
    engine.setData?.('auctionsNoteRead', a.id);
  }

  /**
   * Ours (inventions: auction-note-report): Report a listed note to the administrators, as one on the
   * ground (a ticket with its words, its writer and the listing, never an IM).
   */
  function reportNote(a) {
    const words = auctionNoteWords(a);
    openReportView({
      kicker: `${T.noteKicker} · ${words?.title || words?.initialTitle || 'Note'}`,
      title: GROUND_NOTE_TEXT.reportTitle,
      label: GROUND_NOTE_TEXT.reportLabel,
      hint: GROUND_NOTE_TEXT.reportHint,
      send: GROUND_NOTE_TEXT.reportSend,
      onBack: () => readNote(a),
      onSend: async (why) => {
        const r = await call(() => account.reportAuctionNote(a.id, String(why || '').slice(0, 500)));
        const out = r.ok
          ? { ok: true, text: r.data?.status === 'already' ? GROUND_NOTE_TEXT.reportedAlready : GROUND_NOTE_TEXT.reported }
          : { ok: false, text: r.text || GROUND_NOTE_TEXT.reportFailed };
        if (out.ok) engine.toast?.(out.text, 2600);
        engine.setData?.('auctionsNoteReport', out.ok ? `reported:${a.id}` : 'failed');
        return out;
      },
    });
    engine.setData?.('auctionsNoteReport', 'open');
  }

  /** I718, ours (inventions: auction-slip): Report a seller's slip to the administrators, as a listed note is. */
  function reportSlip(a) {
    openReportView({
      kicker: T.slipKicker,
      title: T.reportSlipTitle,
      label: GROUND_NOTE_TEXT.reportLabel,
      hint: T.reportSlipHint,
      send: GROUND_NOTE_TEXT.reportSend,
      onSend: async (why) => {
        const r = await call(() => account.reportAuctionNote(a.id, String(why || '').slice(0, 500)));
        const out = r.ok
          ? { ok: true, text: r.data?.status === 'already' ? T.slipReportedAlready : T.slipReported }
          : { ok: false, text: r.text || GROUND_NOTE_TEXT.reportFailed };
        if (out.ok) engine.toast?.(out.text, 2600);
        engine.setData?.('auctionsNoteReport', out.ok ? `reported:${a.id}` : 'failed');
        return out;
      },
    });
    engine.setData?.('auctionsNoteReport', 'open');
  }

  /** Cancel auction asks first: the listing fee is not refunded (ruling 6). */
  function confirmCancel(a) {
    const text = T.cancelConfirm(countName(a.c, a.n, table, label));
    if (!engine.prompt) return cancel(a);
    engine.prompt({ modal: true, text, choices: [{ label: T.cancelYes, value: true }, { label: T.cancelNo, value: false }], onChoice: (v) => { if (v === true) cancel(a); } });
    return true;
  }

  async function cancel(a) {
    if (busy) return;
    busy = true;
    const r = await call(() => account.cancelAuction(a.id));
    busy = false;
    if (!r.ok || r.data?.status !== 'cancelled') {
      say(r.text || "That didn't work.", 'error');
    } else {
      const line = T.cancelled(countName(a.c, a.n, table, label));
      engine.pushActivity?.(line);
      say(line);
    }
    await sync();
    if (tab === 'browse') search();
  }

  // —— Post a new auction ——

  /** The pack's stacks the site would list: the ledger's listable classes (its counts) the pack also holds. */
  function sellables() {
    const out = [];
    for (const row of listPackSlots(engine.inv || {})) {
      const c = row.classTsid;
      const freeCopies = TOOL_CONDITION_CATALOG[c] ? keptCopies(c) : null;
      const have = Math.min(countItem(engine.inv, c), freeCopies ? freeCopies.length : keptLeaves(c));
      if (have <= 0 || out.some((x) => x.c === c)) continue;
      const site = mine.listable[c];
      if (haveMine && !site) continue;
      if (!auctionable(c, haveMine ? null : table)) continue;
      out.push({ c, have: site ? Math.min(have, Number(site.n) || 0) : have, v: site ? Number(site.v) || 0 : 0 });
    }
    return out.filter((x) => x.have > 0);
  }

  /** The stack a pick sells from: the class's, or (R18) only the copies chosen. */
  function pickStack(s, p) {
    return s && p && Array.isArray(p.copies) ? { ...s, have: Math.min(s.have, p.copies.length) } : s;
  }

  /**
   * #975: the pick holding copy `copy` of class `c` (a pack card's own copy: game.js passes it), as the
   * picker's rows carry it, or null when the copies do not differ. Glitch auctioned the itemstack the
   * player chose (inc_auctions.js 780 auctions_start takes its tsid).
   */
  function copyPick(c, copy) {
    const k = Number(copy);
    if (!Number.isInteger(k) || !engine.toolState) return null;
    const p = (unkeptCopyPicks(engine.toolState, c) || []).find((x) => x.copies.includes(k));
    return p ? { ...p, c } : null;
  }

  async function choose(c, chosen = null) {
    // Opened on a class (window.groddleAuctions, show('post', { c })): its first copy when they differ.
    const it = chosen || (engine.toolState ? unkeptCopyPicks(engine.toolState, c)?.[0] : null) || null;
    const s0 = sellables().find((x) => x.c === c);
    const copy = s0 && it && Number.isInteger(it.copy) ? { copy: it.copy, copies: it.copies, r: it.r, t: it.t, note: it.note || '' } : null;
    const s = pickStack(s0, copy);
    if (!s) {
      // #362: a tradeable class the pack holds but the site has not counted yet is not "forbidden";
      // #849: a class the site refuses (no_auction, bags) is, however long it waits.
      const pending = countItem(engine.inv, c) > 0 && auctionable(c, table);
      pick = { c, n: 0, cost: 0, forbidden: true, pending };
      render();
      return;
    }
    // #832: a sale starts on the whole stack, by the shared rule (js/ui/count-chooser.js COUNT_STARTS auctionSell).
    const n = countStart('auctionSell', s.have);
    pick = { c, n, cost: suggestedPrice(n, s.v), touched: false, slip: pick?.c === c ? pick.slip || '' : '', ...copy };
    lowest = null;
    render();
    showPrice();
    const r = await call(() => account.auctions({ c, sort: 'unit' }));
    const best = r.ok ? (r.data?.auctions || []).map(normalizeListing).filter(Boolean).find((a) => !a.mine) : null;
    if (pick?.c === c) {
      lowest = best ? { c, each: best.cost / best.n } : { c, each: null };
      render();
    }
  }

  /** In a short window the price sits under the Post auction bar (style.css, W151): a pick brings it clear. */
  const showPrice = () => sellRefs?.costIn.closest('label')?.scrollIntoView?.({ block: 'nearest' });

  /**
   * #141: the shared item picker (js/ui/item-picker.js): a tile grid with a search, and How many
   * right under the picked stack; the price and the costs follow it.
   */
  let postPicker = null;
  /** The open sell box's parts, so a count from the picker reaches the price and the readout. */
  let sellRefs = null;
  function picker() {
    postPicker ||= createItemPicker(document, {
      hook: 'auctions',
      label: 'Your pack',
      searchLabel: 'Search your pack',
      emptyText: T.nothingToSell,
      countLabel: (it) => `How many ${label(it.c, 2)} do you want to sell?`,
      countVerb: 'Sell',
      countHooks: { num: 'data-auctions-count' },
      onPick: (it) => choose(it.c, it),
      onCount: (n) => {
        if (!pick || !sellRefs) return;
        pick.n = n;
        if (!pick.touched) sellRefs.costIn.value = String(suggestedPrice(n, sellRefs.s.v) || '');
        sellRefs.readout();
      },
      onConfirm: () => sellRefs?.costIn.focus(),
    });
    return postPicker;
  }

  function renderPost() {
    const nodes = [];
    const stacks = sellables();
    const oldRefs = sellRefs;
    sellRefs = null;
    const body = panels.post.body;
    if (!stacks.length) {
      body.replaceChildren(swEmpty('tag', T.nothingToSell, '', null, { 'data-auctions-nothing': '' }));
      return;
    }
    const { head } = swSection('Choose a stack from your pack', null);
    nodes.push(head);
    const pk = picker();
    // R18 (G974): a class whose copies differ offers each (js/copy-picks.js), its note under its name.
    const items = packPicks(engine.toolState, stacks.map((s) => ({ c: s.c, label: label(s.c, s.have), count: s.have, icon: iconFor(s.c), max: s.have, attrs: { 'data-auctions-pick': s.c } })), { unkept: true });
    pk.update({
      items: items.map((it) => (Number.isInteger(it.copy) ? { ...it, label: label(it.c, it.count), attrs: { ...it.attrs, 'data-auctions-copy': it.copy } } : it)),
      selected: pick && !pick.forbidden ? pickKey(pick.c, pick) : null,
      count: pick?.n || 1,
    });
    pk.el.setAttribute('data-auctions-pack', '');
    nodes.push(pk.el);
    if (pick) nodes.push(sellBox(pickStack(stacks.find((x) => x.c === pick.c), pick)));
    const keep = body.scrollTop;
    // The minute's sync draws the tab again: a slip or a price being typed keeps its cursor.
    const typing = [oldRefs?.slipIn, oldRefs?.costIn].findIndex((x) => x && x === document.activeElement);
    const at = typing === 0 ? [oldRefs.slipIn.selectionStart, oldRefs.slipIn.selectionEnd] : null;
    body.replaceChildren(...nodes);
    body.scrollTop = keep;
    const back = typing < 0 ? null : typing === 0 ? sellRefs?.slipIn : sellRefs?.costIn;
    if (back) {
      back.focus({ preventScroll: true });
      if (at) back.setSelectionRange?.(...at);
    }
  }

  function sellBox(s) {
    const box = el('div', { class: 'sw-card auc-sell', 'data-auctions-sell': pick.c });
    if (!s || pick.forbidden) {
      box.append(el('h3', {}, label(pick.c, 1)), el('p', { 'data-auctions-why': pick.pending ? 'not-counted' : 'forbidden' }, pick.pending ? T.notCounted : T.forbidden));
      return box;
    }
    const one = label(pick.c, 1);
    const rate = lowest?.c === pick.c && lowest.each != null
      ? `Lowest current auction price for a single ${one}: ${money(Math.round(lowest.each))}`
      : `Current going rate for a single ${one}: ${money(s.v)}`;
    box.append(el('p', { 'data-auctions-rate': '' }, rate));
    const costIn = el('input', { type: 'number', min: '1', max: String(rules.costMax), step: '1', value: pick.cost ? String(pick.cost) : '', 'data-auctions-cost': '', inputmode: 'numeric' });
    const lp = el('label');
    lp.append('For what price?', costIn, el('span', {}, 'currants'));
    const each = el('p', { 'data-auctions-each': '' });
    const costs = el('div', { class: 'auc-costs' });
    const comm = el('div');
    const fee = el('div');
    costs.append(comm, fee);
    const go = el('button', { type: 'button', class: 'sw-btn is-primary auc-btn', 'data-auctions-post': '' }, 'Post auction');
    const readout = () => {
      const n = Math.max(0, Math.min(s.have, Math.floor(Number(pick.n) || 0)));
      const cost = Math.max(0, Math.floor(Number(costIn.value) || 0));
      pick.n = n;
      pick.cost = cost;
      each.textContent = `Your price per ${one}: ${n && cost ? priceText(unitPrice(cost, n)) : '–'}`;
      comm.replaceChildren(el('strong', {}, `Commission ${cost ? money(commission(cost, rules)) : '–'}`), el('small', {}, T.commissionDesc(rules)));
      fee.replaceChildren(el('strong', {}, `Listing fee ${cost ? money(listingFee(cost, rules)) : '–'}`), el('small', {}, T.feeDesc(rules)));
      // #904 (R60): Post that can't go yet says why on a tap (it greyed out with no word).
      const why = n < 1 ? T.postNeedCount : cost < 1 ? T.postNeedPrice : cost > rules.costMax ? T.postTooDear(money(rules.costMax)) : '';
      markOff(go, why);
      go.disabled = busy && !why;
    };
    costIn.addEventListener('input', () => { pick.touched = true; readout(); });
    costIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !go.disabled) {
        e.preventDefault();
        // An off Post says why (js/ui/why-off.js), as a tap on it does.
        if (go.getAttribute('aria-disabled') === 'true') go.click();
        else post(s);
      }
    });
    go.addEventListener('click', () => post(s));
    const end = el('div', { class: 'sw-inl is-end' });
    end.append(go);
    let slipIn = null;
    let slipBox = null;
    if (rules.slip > 0) {
      // I718, ours (inventions: auction-slip): the seller's few words; Enter makes no new line (the site keeps one line).
      slipBox = el('label', { class: 'auc-slip-in' }, T.slipLabel);
      slipIn = el('textarea', { rows: '2', maxlength: String(rules.slip), spellcheck: 'true', 'data-auctions-slip': '' });
      slipIn.value = pick.slip || '';
      const left = el('small');
      const count = () => { left.textContent = T.slipHint(Math.max(0, rules.slip - slipIn.value.length)); };
      slipIn.addEventListener('input', () => { pick.slip = slipIn.value; count(); });
      slipIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault(); });
      count();
      slipBox.append(slipIn, left);
    }
    box.append(...[lp, each, slipBox, costs, end].filter(Boolean));
    sellRefs = { costIn, slipIn, readout, s };
    readout();
    return box;
  }

  async function post(s) {
    if (busy || !pick) return;
    const c = pick.c;
    const n = pick.n;
    const cost = pick.cost;
    if (n < 1 || n > s.have) return say('Choose how many to sell.', 'error');
    if (cost < 1 || cost > rules.costMax) return say('Ask for a price from 1 to 9,999,999 currants.', 'error');
    if ((Number(engine.pc.currants) || 0) < listingFee(cost, rules)) return say("You don't have enough currants for the listing fee.", 'error');
    busy = true;
    say('Posting…');
    render();
    await persist();
    const listing = { id: newListingId(), c, n, cost };
    const slip = rules.slip > 0 ? slipWords(pick.slip, rules.slip) : '';
    if (slip) listing.slip = slip;
    // R18: the copies chosen go with their own wear and words; #2306: same-wear guard targets only unkept copies.
    const fallback = !Array.isArray(pick.copies) && TOOL_CONDITION_CATALOG[c] && engine.toolState ? unkeptCopyPicks(engine.toolState, c)?.[0] : null;
    const src = Array.isArray(pick.copies) ? pick : fallback;
    const chosen = src && Array.isArray(src.copies) ? { c, copy: src.copy, copies: src.copies, r: src.r, t: src.t ?? null } : null;
    const wire = chosen && engine.toolState ? copyWire(c, chosen, n) : null;
    if (wire) {
      listing.r = wire.r;
      if (wire.t != null) listing.t = wire.t;
    } else if (TOOL_CONDITION_CATALOG[c] && engine.toolState) {
      listing.r = leavingToolWear(engine.toolState, c, n);
      const t = leavingCopyTag(engine.toolState, c, n);
      if (t != null) listing.t = t;
    }
    const r = await call(() => account.listAuction(listing));
    busy = false;
    if (!r.ok || r.data?.status !== 'listed') {
      say(r.text || r.data?.text || "That didn't work.", 'error');
      render();
      return;
    }
    if (wire) markLeaving(engine, c, chosen, n);
    applyReceipt(r.data.receipt, { chosen: wire ? chosen : null });
    // The site's copy of the save already counts one fewer; which copy left only this save knows.
    if (wire) persist();
    const line = T.listed(countName(c, n, table, label), cost);
    engine.pushActivity?.(line);
    engine.playSound?.('PACKAGE_SENT', { volume: 0.55 });
    pick = null;
    await sync();
    show('mine');
    say(line);
  }

  // —— Your auctions ——

  function renderMine() {
    const nodes = [];
    const waiting = mine.deliveries.filter((d) => !d.collected);
    if (waiting.length) {
      // Deliveries: a green notice at the top, with Open your mailbox when one is in.
      const localAtOf = (d) => Number(d.at) + clockOffset;
      const ready = waiting.filter((d) => localAtOf(d) <= Date.now()).length;
      const card = el('div', { class: 'sw-card is-good', 'data-auctions-deliveries': String(waiting.length) });
      card.append(el('p', {}, ready
        ? `${ready} ${ready === 1 ? 'delivery is' : 'deliveries are'} waiting in your mailbox.`
        : `${waiting.length} ${waiting.length === 1 ? 'delivery is' : 'deliveries are'} on the way to your mailbox (${endsIn(Math.min(...waiting.map(localAtOf)))}).`));
      if (ready) card.append(swBtn('Open your mailbox', { attrs: { 'data-auctions-mailbox': '' }, run: () => { close(); engine.openMailbox?.(); } }));
      nodes.push(card);
    }
    const running = swSection(T.running, `${mine.active.length} of ${rules.maxActive}`, { listAttrs: { class: 'sw-rows auc-list', 'data-auctions-mine': '' } });
    for (const a of mine.active) running.list.append(listingRow(a));
    nodes.push(running.head, running.list);
    if (!mine.active.length) nodes.push(swEmpty('tag', T.noneMine, '', null, { 'data-auctions-mine-none': '' }));
    if (mine.ended.length) {
      // Ended in three parts (#84): Bought, Sold, Expired (cancelled ones too: both came back unsold), on the one segmented control.
      const parts = splitEnded(mine.ended);
      if (!parts[endedTab]) endedTab = ENDED_GROUPS.find(([id]) => parts[id].length)?.[0] || 'bought';
      nodes.push(swSection(T.ended, null).head);
      const seg = swSeg(ENDED_GROUPS.map(([id, text]) => ({ id, label: text, n: parts[id].length, on: id === endedTab })), {
        small: true, label: 'Ended auctions', attrs: { 'data-auctions-ended-tabs': '' }, attr: 'data-auctions-ended-tab',
        pick: (id) => { endedTab = id; renderMine(); },
      });
      const wrap = el('div', { class: 'auc-ended-seg' });
      wrap.append(seg.el);
      nodes.push(wrap);
      const done = el('ul', { class: 'sw-rows auc-list', 'data-auctions-ended': endedTab });
      for (const a of parts[endedTab]) {
        const why = a.status === 'bought'
          ? (a.mine ? `Sold to ${a.buyer?.name || 'someone'}: you got ${money(a.proceeds)}` : `You bought it for ${money(a.cost)}`)
          : a.status === 'cancelled' ? 'Cancelled' : 'Expired';
        const row = listingRow(a, { actions: false, why });
        row.setAttribute('data-auction-status', a.status);
        done.append(row);
      }
      nodes.push(done);
      if (!parts[endedTab].length) nodes.push(swEmpty('tag', T.endedNone[endedTab], ''));
    }
    const body = panels.mine.body;
    const keep = body.scrollTop;
    body.replaceChildren(...nodes);
    body.scrollTop = keep;
  }

  // —— The mailbox's Receive ——

  /** `quiet` (the red frog's hand-over): the frog says what came ("Mail time!"), so no toast or line here. */
  async function receive(message, { quiet = false } = {}) {
    if (message.attachmentsClaimed) return false; // taken already: a receipt older than the applied list is never read again
    const id = String(message.ledger || '').slice(4, 20);
    const r = await call(() => account.collectAuction(id));
    if (!r.ok || !['collected', 'done'].includes(r.data?.status)) {
      const localNow = Date.now();
      if (r.data?.why === 'early') {
        const retryAt = Number(r.data.at) > 0 && Number(r.data.now) > 0
          ? adjustDeliveryAt(r.data.at, r.data.now, localNow, 2000)
          : localNow + 30000;
        message.deliveryAt = Math.max(Number(message.deliveryAt) || 0, retryAt);
        engine.save?.();
      } else if (r.status === 0 || r.status >= 500) {
        message.deliveryAt = Math.max(Number(message.deliveryAt) || 0, localNow + 30000);
      } else if (r.data?.why === 'not_found') {
        sync();
      }
      if (!quiet) engine.toast?.(r.text || 'There is nothing left to receive.', 3200);
      return false;
    }
    const d = r.data.delivery || {};
    const applied = applyReceipt(r.data.receipt, { r: d.item?.r ?? null, t: d.item?.t ?? null });
    claimMail(message.ledger);
    if (applied && !quiet) {
      const what = countName(message.attachment?.classTsid, message.attachment?.count, table, label);
      engine.toast?.(`Received ${what}.`, 3200);
      engine.pushActivity?.(`Auction delivery collected: ${what}`);
      engine.playSound?.('ITEM_GIVEN_TO_YOU', { volume: 0.55 });
    }
    mine.deliveries = mine.deliveries.map((x) => (x.id === id ? { ...x, collected: true } : x));
    publish();
    return true;
  }

  sync();

  // I958: an Encyclopedia item page's "See them in the game": the window opens on that item in this game, by a
  // message from the page (js/features/player-im-feature.js does the same for an IM) or, in a game the page
  // started, by the address (once, when the table is here).
  const openClass = (c) => auctionable(c, table) && openWindow({ tab: 'browse', c });
  let handoff = null;
  try {
    handoff = new globalThis.BroadcastChannel(AUCTIONS_HANDOFF_CHANNEL);
    handoff.unref?.();
    handoff.onmessage = ({ data: m } = {}) => {
      if (m?.t !== 'auctions_open' || engine.mode !== 'multiplayer' || !table || !/^[a-z0-9_]{1,64}$/.test(String(m.c || ''))) return;
      if (!openClass(m.c)) return;
      try { handoff.postMessage({ t: 'auctions_ack', req: m.req }); } catch { /* closed */ }
      try { globalThis.focus?.(); } catch { /* ignored */ }
    };
  } catch { /* no channel here: the page starts the game */ }

  function followLink() {
    const c = table && auctionsLinkFrom(globalThis.location?.hash);
    if (!c) return;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* the link stays */ }
    openClass(c);
  }

  return {
    get open() { return open; },
    get tab() { return tab; },
    get mine() { return mine; },
    get results() { return results; },
    get table() { return table; },
    get rules() { return rules; },
    openWindow,
    close,
    isOpen: () => open,
    sync,
    search,
    receive,
    sellables,
    tick(now) {
      followLink();
      // Every minute while anything of yours is running or on its way (a sale, an expiry, a delivery), and while the window is open.
      const pending = mine.active.length || mine.deliveries.some((d) => !d.collected);
      if ((open || pending || !haveMine) && now - syncedAt > SYNC_EVERY_MS) sync();
    },
  };
}

let session = null;
let guard = false;

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  session = createSession(engine);
  globalThis.groddleAuctions = session;
  return session;
}

export const auctionsFeature = {
  id: AUCTIONS_FEATURE_ID,

  init(engine) {
    multiplayer = engine?.mode === 'multiplayer';
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick(Date.now());
  },

  /** SOCIALUI: a buddy's View Auctions in the People window (their active auctions). */
  auctionsOpenSeller(id, name, engine) {
    if (engine?.mode !== 'multiplayer' || !session || !(Number(id) > 0)) return null;
    return session.openWindow({ tab: 'browse', seller: { id: Number(id), name: String(name || UNNAMED_PLAYER) } });
  },

  /** I1266 (Austin 2026-12-30): O opens the window and closes it (game.js). Null in solo, which has no auctions. */
  auctionsKey(engine) {
    if (engine?.mode !== 'multiplayer' || !session) return null;
    if (session.isOpen()) session.close();
    else session.openWindow();
    return true;
  },

  /** QUESTS (G329): Tater 'n' Mater is offered once the Auction House is live. */
  auctionsReady(engine) {
    return engine?.mode === 'multiplayer' && session ? true : null;
  },

  /** The mailbox's Receive on an auction delivery (game.js renderMailboxReader) and the red frog's hand-over: settled by the site. */
  mailReceive(message, engine, opts = {}) {
    if (!multiplayer || !session || !/^auc-[0-9a-f]{16}-d$/.test(String(message?.ledger || ''))) return null;
    return session.receive(message, opts);
  },

  /** Another player's Glitch: its menu plus View Auctions (InteractionMenuController.as:560-562). */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== VIEW_VERB), { id: VIEW_VERB, label: T.viewAuctions, tooltip: T.viewAuctionsTip, enabled: true, reason: '', durationMs: 0, sort: 195 }];
  },

  runVerbOverride(target, verbId) {
    if (verbId !== VIEW_VERB || !session || !target?.playerId) return null;
    return session.openWindow({ tab: 'browse', seller: { id: Number(target.playerId), name: String(target.label || target.name || UNNAMED_PLAYER) } });
  },

  /** The pack popover: Find auctions (GetInfoDialog.as:189) and Sell at auction (ours). */
  packVerbs(classTsid, _engine, opts = {}) {
    if (!multiplayer || !session) return null;
    const c = String(classTsid || '');
    // #849: nothing for a class the Auction House will not list (Item.as 145-149 is_auctionable).
    if (!auctionable(c, session.table)) return null;
    const out = [{ id: 'auctions_find', sortGroup: 'look', label: T.find, enabled: true, reason: '', tooltip: T.findTip }];
    const copy = Number.isInteger(opts?.copy) ? opts.copy : null;
    const kept = copy != null ? keptWhy(c, { copy }) : '';
    const can = !kept && session.sellables().some((s) => s.c === c);
    // #362: the table lists this class, so a stack in the pack the site cannot sell yet is waiting to be counted.
    out.push({ id: 'auctions_sell', sortGroup: 'look', label: T.sell, enabled: can, reason: kept || (can ? '' : T.notCounted), tooltip: T.sellTip });
    return out;
  },

  /**
   * G803 (two players could not find the Auctions until told they are in the Menu): a vendor's buy
   * window offers Find auctions for what it sells, as Glitch's did (StoreBuyUI.as 166-187, 548-558:
   * the "Find auctions" button for an auctionable item). game.js renderVendorList asks; null in solo
   * or for a class the trade table does not list.
   */
  vendorFindAuctions(classTsid) {
    const verbs = this.packVerbs(classTsid);
    const find = verbs?.find((v) => v.id === 'auctions_find');
    return find ? { label: find.label, tooltip: find.tooltip } : null;
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (!session) return false;
    if (verbId === 'auctions_find') return session.openWindow({ tab: 'browse', c: String(classTsid) });
    // #975: a copy's own card sells that copy (its street, its words, its wear), not the class's first.
    if (verbId === 'auctions_sell') return session.openWindow({ tab: 'post', c: String(classTsid), copy: opts?.copy ?? null });
    return false;
  },

  save() {
    if (!multiplayer || (!slice.told.length && !slice.seenOut)) return undefined;
    return { told: slice.told, seenOut: slice.seenOut };
  },

  restore(s, engine) {
    multiplayer = engine?.mode === 'multiplayer';
    slice = multiplayer ? normalizeAuctionsSlice(s) : normalizeAuctionsSlice(null);
  },
};
