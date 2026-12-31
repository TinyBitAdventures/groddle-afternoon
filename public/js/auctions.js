/**
 * The Auction House between real players (register G333): pure rules and
 * words, no DOM and no fetch. The site decides everything of value
 * (groddle-afternoon-site src/LedgerAuction.php: listings, the ledger's
 * moves, expiry, deliveries); features/auctions-feature.js draws it and
 * applies what the site settled. Multiplayer only.
 *
 * Source (glitch-GameServerJS players/inc_auctions.js, inc_mail.js; the
 * prices and copy of glitch.com's /auctions/ pages, Wayback 2011-2012, saved
 * in research/wayback/raw/auctions/pages/; the AS3 client's entry points):
 *  - Listing fee: intval(cost / 100 * 1.5), at least 3 currants, never
 *    refunded (inc_auctions.js:166-178; the create page's costs and its
 *    "All auctions have a non-refundable listing fee of 1.5% (minimum 3
 *    currants)"). Commission 8% at the time of sale ("Successful auctions are
 *    charged a commission of 8% at time of sale"); the seller gets
 *    Math.round(cost * 0.92) (inc_auctions.js:504).
 *  - The price the create page offers: count x the class's going rate, 10%
 *    under its base cost (Math.round(count * base_cost * 0.9); the site's
 *    economy value v is round(0.9 * base_cost)).
 *  - A sale tells the seller "Someone bought your auction of 3x Tomatoes",
 *    or, with more waiting, "4 of your auctions were purchased: ..." (452-479),
 *    and counts auctions_sold_<class> by the count (526; Tater 'n' Mater),
 *    bootleg_hooch for Hooch (hooch.js onAuctionSold 131-133); the buyer's
 *    big purchases grant Big Spender, El Big Spenderino and Moneybags Magoo
 *    (532-546).
 *  - Deliveries come by mail (inc_mail.js 764-771), and the ones that came
 *    while you were away are announced once (800-806).
 */

import { itemName as nameOfItem } from './item-names.js?v=02574403';
import { formatStack } from './gifts.js?v=88f2cb2c';
import { cleanCopyTag } from './tools.js?v=80a326a2';
import { noteArrivedWords } from './copy-tags.js?v=feb6da36';
import { groundNoteReportable } from './ground-notes.js?v=1393e1f7';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { AUCTION_REFUSED } from './auction-refused-data.js?v=e8a99e57';
import { keptLine } from './kept-with-you.js?v=62cbfd95';

export const AUCTION_SENDER = 'Auction Fulfillment and Logistics Corporation';
/** Our save slice keeps this many announced sales. */
export const TOLD_KEEP = 120;

export const AUCTION_TEXT = Object.freeze({
  // #904 (R60): why Post auction is off, said on a tap.
  postNeedCount: 'Choose how many to sell.',
  postNeedPrice: 'Set a price first.',
  postTooDear: (max) => `The most you can ask is ${max}.`,
  title: 'Auctions',
  menuTip: 'Buy from and sell to other players',
  browse: 'All auctions',
  // SOCIALUI (Austin 2026-11-30): the tab is Sell ("Post a new auction" was too long for a phone's tab).
  post: 'Sell',
  postTitle: 'Post a new auction',
  hint: 'Bought items come by AFLC Frog in about 10 minutes.',
  postHint: 'Choose a stack from your pack, then a price.',
  have: 'You have',
  noneLine: 'Nothing matches that. Try fewer letters, or All types.',
  noneMine: 'You have no auctions running.',
  running: 'Running',
  ended: 'Ended',
  findMore: 'Find more like this',
  findMoreSub: (name) => `All auctions for ${name}`,
  // #881: the picture opens the item's Get Info (GetInfoDialog.as; the button's words, ITEM_INFO_TEXT.infoTip).
  infoTip: 'Get information.',
  // notes2: a written note listed here reads with its writer; one somebody else wrote can be reported.
  noteKicker: 'Note · at the Auction House',
  readNote: 'Read note',
  readNoteSub: 'What it says and who wrote it',
  reportNote: 'Report note',
  reportNoteSub: 'Send it to the administrators',
  // I718, ours (inventions: auction-slip): the seller's few words with a listing, always marked as theirs.
  slipLabel: 'Slip for the buyer',
  slipHint: (left) => `If you like, say where it came from. Buyers see it as your own words. ${left} ${left === 1 ? 'letter' : 'letters'} left.`,
  slipFrom: 'Slip from the seller:',
  slipMine: 'Your slip:',
  slipTip: 'The seller wrote this. The picture opens what the item really does.',
  slipBuy: "Click again to buy. The slip is only the seller's words.",
  slipKicker: 'Slip · at the Auction House',
  reportSlip: 'Report slip',
  reportSlipSub: 'Send it to the administrators',
  reportSlipTitle: 'Report this slip?',
  reportSlipHint: 'It goes to the administrators with the slip and who wrote it, and shows in your Reports.',
  slipReported: 'Thanks. The administrators will look at that slip.',
  slipReportedAlready: 'You have already reported that slip.',
  infoLabel: (name) => `Get information on ${name}`,
  cancelVerb: 'Cancel auction',
  cancelSub: 'The listing fee is not refunded',
  cancelConfirm: (stack) => `Cancel your auction of ${stack}? It comes back to you by mail, and the listing fee is not refunded.`,
  cancelYes: 'Yes, cancel it',
  cancelNo: 'Never mind.',
  mine: 'Your auctions',
  // GetInfoDialog.as:189, StoreBuyUI.as:169
  find: 'Find auctions',
  findTip: 'See who is selling these',
  // Ours: the create page picked a stack from your pack; the pack popover goes straight there.
  sell: 'Sell at auction',
  sellTip: 'Post this stack on the Auction House',
  // InteractionMenuController.as:560-562
  viewAuctions: 'View Auctions',
  viewAuctionsTip: 'View active auctions from this person.',
  searchHint: 'Give us at least 3 letters to search for',
  none: 'No active auctions',
  forbidden: 'This type of item can not be auctioned.',
  // Ours (#362): tradeable, but the site has not counted this stack yet (the ledger catches up with the pack at its own pace).
  notCounted: 'This is not counted for trading yet. New items usually count within a few minutes, so try again soon.',
  feeDesc: (r) => `All auctions have a non-refundable listing fee of ${r.listPercent}% (minimum ${r.listMin} currants)`,
  commissionDesc: (r) => `Successful auctions are charged a commission of ${r.commission}% at time of sale`,
  snooze: 'You snooze, you lose... Someone purchased this auction.',
  nothingToSell: "You don't have anything to sell!",
  offline: 'The Auction House is not answering. Try again in a moment.',
  listed: (stack, cost) => `You put ${stack} up for auction for ${cost.toLocaleString('en-US')} currants.`,
  bought: (stack, cost) => `You bought ${stack} for ${cost.toLocaleString('en-US')} currants. An AFLC Frog will bring it in about 10 minutes.`,
  cancelled: (stack) => `You cancelled your auction of ${stack}. It will come back to you by mail.`,
  expired: (stack) => `Your auction of ${stack} ended without a buyer. It will come back to you by mail.`,
  arrived: 'An auction delivery is waiting in your mailbox.',
  // Ours (#84): Your auctions splits what ended; the 2012 page was never released.
  endedNone: Object.freeze({ bought: "You haven't bought anything at auction yet.", sold: 'None of your auctions have sold yet.', expired: 'None of your auctions have expired or been cancelled.' }),
});

/** Your auctions' ended parts, in order (#84): what you bought, what you sold, and what came back unsold (expired or cancelled). */
export const ENDED_GROUPS = Object.freeze([['bought', 'Bought'], ['sold', 'Sold'], ['expired', 'Expired']]);

/** Which part of Your auctions an ended listing goes in. */
export function endedGroup(a) {
  if (a?.status === 'bought') return a.mine ? 'sold' : 'bought';
  return 'expired';
}

/** The ended listings split into { bought, sold, expired }, each keeping the site's order (newest first). */
export function splitEnded(list) {
  const out = { bought: [], sold: [], expired: [] };
  for (const a of Array.isArray(list) ? list : []) if (a) out[endedGroup(a)].push(a);
  return out;
}

/**
 * All auctions without your own listings (#84: they are in Your auctions).
 * The site leaves them out when asked (others=1, so the pages count right);
 * this drops any an older site still sends. Asking for your own (your name
 * on one of your listings, as the seller filter) keeps them.
 */
export function othersListings(list, { keepMine = false } = {}) {
  const rows = (Array.isArray(list) ? list : []).filter(Boolean);
  return keepMine ? rows : rows.filter((a) => !a.mine);
}

const n0 = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const DEFAULT_RULES = Object.freeze({ listPercent: 1.5, listMin: 3, commission: 8, hours: 72, delivery: 600, maxActive: 100, costMax: 9999999, searchMin: 3, slip: 0 }); // slip: 0 until the site says it keeps slips (I718)

export function normalizeRules(r) {
  const out = { ...DEFAULT_RULES };
  for (const k of Object.keys(out)) if (Number.isFinite(Number(r?.[k])) && Number(r[k]) >= 0) out[k] = Number(r[k]);
  return out;
}

/** inc_auctions.js:168-171 (the site charges the same). */
export function listingFee(cost, rules = DEFAULT_RULES) {
  const fee = Math.trunc((n0(cost) / 100) * rules.listPercent);
  return fee > rules.listMin ? fee : rules.listMin;
}

/** The create page's readout: the commission the sale will pay. */
export function commission(cost, rules = DEFAULT_RULES) {
  return n0(cost) - proceeds(cost, rules);
}

/** inc_auctions.js:504: what the seller gets. */
export function proceeds(cost, rules = DEFAULT_RULES) {
  return Math.round(n0(cost) * ((100 - rules.commission) / 100));
}

/** The create page's first price: count x the going rate (v, round(0.9 x base cost)). */
export function suggestedPrice(count, value) {
  const cost = Math.round(n0(count) * Math.max(0, Number(value) || 0));
  return cost >= 1 ? cost : 0;
}

/**
 * "36.2 each": the price per one as the list pages printed it, one decimal
 * with an exact half to the even digit (4 for 145 showed 36.2, 4 for 195
 * showed 48.8), and never below 0.1.
 */
export function unitPrice(cost, count) {
  const n = n0(count);
  if (!n) return '';
  const each = n0(cost) / n;
  if (each < 0.1) return '<0.1';
  const tenths = each * 10;
  let r = Math.round(tenths);
  if (Math.abs(tenths - Math.trunc(tenths) - 0.5) < 1e-9 && r % 2 === 1) r -= 1;
  return String(r / 10);
}

/** "3x Tomatoes" (inc_auctions.js:450). */
/**
 * #849: the source tag a class the site refuses for auction carries ('no_auction' or 'bag'), else ''.
 * The site's own list (data/auctions.json, copied by tools/build-auctions.mjs).
 */
export function auctionRefusal(classTsid) {
  return Object.hasOwn(AUCTION_REFUSED, String(classTsid)) ? AUCTION_REFUSED[classTsid] : '';
}

/** I958: an Encyclopedia item page asks an open game to show an item's auctions (encyclopedia/auctions-now.js). */
export const AUCTIONS_HANDOFF_CHANNEL = 'groddle-auctions-handoff';

/** PURE: the item whose auctions a link asks for: "See them in the game" goes to /play/online/#auctions=<class>. '' for anything else. */
export function auctionsLinkFrom(hash) {
  return /^#auctions=([a-z0-9_]{1,64})$/.exec(String(hash || ''))?.[1] || '';
}

/**
 * Whether a class may go on the Auction House (pure): the trade table carries it (or no table to
 * ask yet), never a class the site refuses (#849: no_auction and bags, inc_auctions.js 789-794), and
 * never the House Radio (#782, a hard rule, js/house-radio.js) or the Gazette (#1201 #1207,
 * js/kept-with-you.js; a Book only the moment before the site keeps its words).
 */
export function auctionable(classTsid, table) {
  if (houseRadioRefusal(classTsid) || keptLine(classTsid) || auctionRefusal(classTsid)) return false;
  return !table || Boolean(table.items?.[classTsid]);
}

export function countName(c, n, table, label = nameOfItem) {
  const row = table?.items?.[c];
  const count = Math.max(1, n0(n));
  const name = count > 1 ? (row?.plural || label(c, 2)) : (row?.name || label(c, 1));
  return `${count}x ${name}`;
}

/** "a Cherry", "3 Cherries" (item.js formatStack). */
export function stackWords(c, n, table, label) {
  return formatStack(c, n, table, label);
}

/** The seller's prompt for the sales not told yet (inc_auctions.js:452-479). */
export function soldText(names) {
  const list = (Array.isArray(names) ? names : []).filter(Boolean);
  if (!list.length) return '';
  if (list.length === 1) return `Someone bought your auction of ${list[0]}`;
  const count = list.length;
  let shown = list;
  let extra = 0;
  if (count > 10) {
    // As the source counts it: nine named, and count - 10 others (one fewer than are left).
    extra = count - 10;
    shown = list.slice(0, 9);
  }
  let txt = `${count} of your auctions were purchased: `;
  const last = shown.length - 1;
  shown.forEach((item, i) => {
    txt += item;
    if (i === last - 1 && !extra) txt += ' and ';
    else if (i !== last) txt += ', ';
  });
  if (extra) txt += ` and ${extra}${extra > 1 ? ' others' : ' other'}`;
  return txt;
}

/**
 * calls1203 (Austin 2026-12-02): a listing an administrator took down after a report (the site's
 * Delivery "why": "reported", AdminAuctions) comes back to its seller with a letter that says so, plainly,
 * and never who reported it. Ours (inventions: auction-note-report): Glitch's auctions had no takedown.
 */
export const TAKEN_DOWN_MAIL = Object.freeze({
  subject: 'Your auction was taken down',
  text: 'Your auction was taken down after a report, and the item is returned to you here, courtesy of the Auction Fulfillment and Logistics Corporation.',
});

/** inc_mail.js:764-770: the letter a delivery comes with. */
export function mailText(kind) {
  const thing = kind === 'cancelled' ? 'cancelled auction' : kind === 'expired' ? 'expired auction' : 'auction purchase';
  return `Your ${thing}, courtesy of the Auction Fulfillment and Logistics Corporation.`;
}

/** G570: a delivery's subject in the mailbox (ours: the original's letters had none). */
export function mailSubject(kind) {
  return kind === 'cancelled' ? 'Your cancelled auction' : kind === 'expired' ? 'Your expired auction' : 'Your auction purchase';
}

/** inc_mail.js:800-806: deliveries that came while you were away. */
export function arrivedWhileOutText(kind) {
  if (kind === 'cancelled') return 'Your cancelled auctions arrived while you were out. All items have been placed in your mailbox for convenient pickup.';
  if (kind === 'expired') return 'Your expired auctions arrived while you were out. All items have been placed in your mailbox for convenient pickup.';
  return 'Your purchased auctions arrived while you were out. All items have been placed in your mailbox for convenient pickup.';
}

/** "Ends in 23h 59m 55s" (the list pages). */
export function endsIn(ends, now = Date.now()) {
  let s = Math.max(0, Math.floor((Number(ends) - now) / 1000));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/** "just now", "12 sec ago", "26 hr ago" (the list pages). */
export function ago(at, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - Number(at)) / 1000));
  if (s < 3) return 'just now';
  if (s < 60) return `${s} sec ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400 * 2) return `${Math.floor(s / 3600)} hr ago`;
  return `${Math.floor(s / 86400)} days ago`;
}

/** I718: a seller's slip as one line of plain text (the site cleans, cuts and filters it, LedgerAuction::slipText). */
export function slipWords(raw, max = 200) {
  return typeof raw === 'string' ? [...raw.replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : '';
}

/** A listing from the site, checked. */
export function normalizeListing(raw) {
  const id = String(raw?.id || '');
  const c = String(raw?.c || '');
  if (!/^[0-9a-f]{16}$/.test(id) || !/^[a-z0-9_]{1,64}$/.test(c)) return null;
  const who = (p) => (p && n0(p.id) ? { id: n0(p.id), name: String(p.name || 'Someone').slice(0, 40) } : null);
  const out = {
    id,
    c,
    n: Math.max(1, n0(raw.n)),
    cost: n0(raw.cost),
    cat: String(raw.cat || 'other'),
    seller: who(raw.seller) || { id: 0, name: 'Someone' },
    status: ['active', 'bought', 'cancelled', 'expired'].includes(raw.status) ? raw.status : 'active',
    at: n0(raw.at),
    ends: n0(raw.ends),
    mine: raw.mine === true,
  };
  if (raw.r != null && Number.isFinite(Number(raw.r))) out.r = Math.max(0, Math.floor(Number(raw.r)));
  // A one-copy listing's own words (a Cubimal's name ...), as the site keeps them.
  const t = out.n === 1 && raw.t != null ? cleanCopyTag(c, raw.t) : null;
  if (t != null) out.t = t;
  const slip = slipWords(raw.slip);
  if (slip) out.slip = slip;
  if (raw.ended) out.ended = n0(raw.ended);
  if (raw.buyer) out.buyer = who(raw.buyer);
  if (raw.proceeds != null) out.proceeds = n0(raw.proceeds);
  if (raw.fee != null) out.fee = n0(raw.fee);
  return out;
}

/** One of the site's settled moves (a Receipt), checked: { op, gave, got } as counts. */
export function normalizeReceipt(raw) {
  const op = String(raw?.op || '');
  if (!/^auc-[0-9a-f]{16}-[lbpd]$/.test(op)) return null;
  const goods = (g) => {
    const items = {};
    for (const it of Array.isArray(g?.items) ? g.items : []) {
      const c = String(it?.c || '');
      const n = n0(it?.n);
      if (/^[a-z0-9_]{1,64}$/.test(c) && n) items[c] = (items[c] || 0) + n;
    }
    return { items, currants: n0(g?.currants) };
  };
  return { op, kind: op.slice(-1), id: op.slice(4, 20), gave: goods(raw.gave), got: goods(raw.got) };
}

/** What a receipt does to the pack and the purse. */
export function receiptEffects(receipt) {
  const pack = {};
  for (const [c, n] of Object.entries(receipt?.gave?.items || {})) pack[c] = (pack[c] || 0) - n;
  for (const [c, n] of Object.entries(receipt?.got?.items || {})) pack[c] = (pack[c] || 0) + n;
  for (const c of Object.keys(pack)) if (!pack[c]) delete pack[c];
  return { pack, currants: n0(receipt?.got?.currants) - n0(receipt?.gave?.currants) };
}

/** The quest counters one sale counts for its seller (inc_auctions.js:526, hooch.js:131-133). */
export function saleCounters(listing) {
  if (!listing?.c) return [];
  const n = Math.max(1, n0(listing.n));
  const out = [{ counter: `auctions_sold_${listing.c}`, amount: n }];
  if (listing.c === 'hooch') out.push({ counter: 'bootleg_hooch', amount: n });
  return out;
}

/** The badges one purchase grants its buyer (inc_auctions.js:532-546). */
export function purchaseBadges(cost) {
  const c = n0(cost);
  const out = [];
  if (c >= 1009) out.push('big_spender');
  if (c >= 2003) out.push('el_big_spenderino');
  if (c >= 5003) out.push('moneybags_magoo');
  return out;
}

/** The mail row for a delivery (js/mailbox.js deliverMail), carrying its ledger op. */
export function deliveryMail(d) {
  const id = String(d?.id || '');
  if (!/^[0-9a-f]{16}$/.test(id) || !d?.item?.c) return null;
  // I718: what the seller wrote comes with the buyer's letter, as the seller's.
  const slip = d.kind === 'purchased' ? slipWords(d.slip) : '';
  return {
    id: `auction-${id}`,
    sender: AUCTION_SENDER,
    subject: d.why === 'reported' ? TAKEN_DOWN_MAIL.subject : mailSubject(d.kind),
    text: d.why === 'reported' ? TAKEN_DOWN_MAIL.text : `${mailText(d.kind)}${slip ? `\n\n${AUCTION_TEXT.slipFrom} “${slip}”` : ''}`,
    sentAt: n0(d.at),
    deliveryAt: n0(d.at),
    attachment: { classTsid: String(d.item.c), count: Math.max(1, n0(d.item.n)) },
    ledger: `auc-${id}-d`,
    // Ticket 74: what the red AFLC Frog says it brought (auction_action).
    auction: d.kind === 'cancelled' || d.kind === 'expired' ? d.kind : 'purchased',
  };
}

/** A fresh listing id (16 hex): asking twice with it lists once. */
export function newListingId(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 16; i += 1) s += Math.floor(rand() * 16).toString(16);
  return s;
}

/** The save slice: sales already told and counted (listing ids). */
export function normalizeAuctionsSlice(s) {
  const told = (Array.isArray(s?.told) ? s.told : []).map(String).filter((x) => /^[0-9a-f]{16}$/.test(x));
  const seenOut = n0(s?.seenOut);
  return { told: [...new Set(told)].slice(-TOLD_KEEP), seenOut };
}

/**
 * notes2: a listed note's words as a pack copy keeps them (js/copy-tags.js noteArrivedWords: the writer
 * the site found, named; yours as "player"), or null for anything else or a blank note. Anyone browsing
 * sees them (R63: the listing carries them), as a note on the ground is read by anyone there.
 */
export function auctionNoteWords(a) {
  if (a?.c !== 'note' || a.n !== 1 || !a.t) return null;
  return noteArrivedWords(a.t);
}

/**
 * Ours (inventions: auction-note-report): Report on a note listed by someone else, active, that somebody
 * else wrote (not yours, not the remake's, not a blank one), as on the ground (ground-notes.js
 * groundNoteReportable; the site's POST groddle/v1/auctions/{id}/report).
 */
export function auctionNoteReportable(a) {
  return !a?.mine && a?.status === 'active' && groundNoteReportable(auctionNoteWords(a));
}

/** I718: Report on somebody else's running listing with a slip (a listed note's Report sends its slip too). */
export function auctionSlipReportable(a) {
  return Boolean(a?.slip) && !a.mine && a.status === 'active';
}
