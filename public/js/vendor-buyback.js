/**
 * I779 (Austin 2026-12-25, ours: a Glitch store kept what it bought, inc_stores.js storeSell 252-378): the
 * last few things you sold a vendor stay at the top of its Sell tab with a Buy back button, at exactly
 * what you were paid, until the shop closes.
 *
 * A sale and its return must leave nothing behind, so:
 *  - what left comes back as it was: a tool's wear, a potion's uses, a jar's Fireflies, a copy's own words
 *    (taken as they are, never sent anywhere) and an empty bag's name and sort;
 *  - the sale counts for a quest, a map or a badge (`vendor_sold:<class>`) only once it can no longer be
 *    taken back: when the shop closes, or when BUYBACK_KEEP newer sales push it out. A page shut with the
 *    shop open counts it on the next load (the slice's `due`). Buying back is no `vendor_bought`, and
 *    what comes back is no new find and no new break (quest-offers-feature packSaleMoved);
 *  - only things the site keeps count of online are offered: those that may go to another player
 *    (js/tradeable.js), less NOT_IN_LEDGER. Any other sale is final, as all were.
 *
 * Online there is no request: the pack and purse are the save's, checked by the site on every write. The
 * slice names the sales still offered (`open`) and the ones taken back (`back`, by id); the site banks a sale
 * when it sees the things gone and gives it back once, at the price it banked (groddle-afternoon-site
 * src/LedgerMath.php BUYBACK), so neither a price nor a sale can be made up here.
 *
 * QA: canvas data vendorBuyback ("<class>:<n>:<price>", newest first).
 */
import { addItem, countItem, itemCount, itemName } from './inventory.js?v=f2b875a0';
import { brokenToolCopies, copyTags, lastCopyPoints, placeToolCopies } from './tools.js?v=bcb5bbee';
import { PACK_COPY, isBagClass } from './pack-slots.js?v=38502498';
import { VENDOR_LIMIT_COPY } from './vendor.js?v=17d24e51';
import { noteCurrants } from './currants-note.js?v=413baa0a';
import { currantCount, priceText } from './price.js?v=35cd2331';
import { tradeRefusal } from './tradeable.js?v=8d4b8b64';

export const VENDOR_BUYBACK_FEATURE_ID = 'vendor-buyback';
/** Sales a shop offers to take back at once (the site keeps the same: LedgerMath BUYBACK_KEEP). */
export const BUYBACK_KEEP = 5;
/** Ids taken back that a save still names: more than any gap between two saves could hold. */
const BACK_KEEP = 24;

export const BUYBACK_TEXT = Object.freeze({
  group: 'Buy back what you just sold',
  sold: (cls, n) => `Sold ${n === 1 ? itemName(cls) : itemCount(cls, n)}`,
  price: (p) => `Yours again for ${priceText(p)}`,
  go: 'Buy back',
  goLabel: (cls, n, p) => `Buy back ${n === 1 ? itemName(cls) : itemCount(cls, n)} for ${currantCount(p)} ${p === 1 ? 'currant' : 'currants'}`,
  more: (n) => `${n} more`,
  moreLabel: (n) => `Show ${n} earlier ${n === 1 ? 'sale' : 'sales'}`,
  less: 'Show less',
  broke: "Sorry, you can't afford that.", // inc_stores.js 161, as vendorBuy says it
  done: (cls, n, p) => `You bought back ${n === 1 ? itemName(cls) : itemCount(cls, n)} for ${currantCount(p)} ${p === 1 ? 'currant' : 'currants'}.`,
  /** The currants ledger's line (js/currants-ledger.js). */
  note: (cls, n) => `Bought back ${n === 1 ? itemName(cls) : itemCount(cls, n)}`,
});

/** Newest first: { i, c, n, p, broken, points, tags, bags }. */
let sales = [];
/** Ids taken back lately. */
let back = [];
/** [class, n] sold on an earlier page, still to be counted. */
let due = [];
/** When Buy back was last pressed: the next sale slides under the pointer, and a double click would take it too. */
let pressedAt = 0;
const DOUBLE_PRESS_MS = 400;
/** The strip shows every sale, not only the last. */
let open = false;

const newId = () => Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Classes with a price that the site's table (economy.json) leaves out, though nothing marks them no_trade; gzi_ is a community map's own item. */
const NOT_IN_LEDGER = /^(gzi_|proto_|bag_test_item$|test_item|avatar_(embiggen|small)ifier$|bag_furniture_largecabinet$|brick$|furniture_smallwindow$|grade_a(aa)?_earth_block$)/;

/** Whether a sale of this class can be taken back. */
export function buybackOffered(cls) {
  return !tradeRefusal(cls) && !NOT_IN_LEDGER.test(cls);
}

const bagsOf = (ctx, cls) => new Map(Object.entries(ctx.query('packLayout', ctx.engine)?.bags || {}).filter(([, b]) => b.cls === cls));

/**
 * One sale about to be made. leaving() runs just before the count falls (the copies that go are the
 * last ones then, js/tools.js takeToolCopy); sold(r) after it, with vendorSell's result: true when the
 * sale is kept here (its vendor_sold waits), false when it is final.
 * ctx: { engine, toolState, query(hook, ...args), count(cls, n) (sends vendor_sold) }.
 */
export function watchSale(cls, n, ctx) {
  const offered = buybackOffered(cls);
  const bag = isBagClass(cls);
  let points = [];
  let tags = [];
  let before = null;
  return {
    leaving() {
      if (!offered) return;
      points = lastCopyPoints(ctx.toolState, cls, n);
      tags = points.length ? copyTags(ctx.toolState, cls).slice(-n) : [];
      if (bag) before = bagsOf(ctx, cls);
    },
    sold(r) {
      if (!offered || !r?.ok || !(r.gain > 0)) return false;
      let bags = null;
      if (bag) {
        const now = bagsOf(ctx, cls);
        bags = [...before].filter(([key]) => !now.has(key)).map(([, b]) => ({ name: b.name || '', ...(b.sort ? { sort: b.sort, sortNamed: b.sortNamed === true } : {}) }));
        // Which bags left is not known (no bags feature): the sale is final.
        if (bags.length !== r.qty) return false;
      }
      const sale = { i: newId(), c: cls, n: r.qty, p: r.gain, broken: brokenToolCopies({ copies: points }, cls), points: [...points], tags: JSON.parse(JSON.stringify(tags)), bags };
      ctx.query('packSaleMoved', sale, -1);
      sales.unshift(sale);
      for (const old of sales.splice(BUYBACK_KEEP)) ctx.count(old.c, old.n);
      return true;
    },
  };
}

/**
 * Take one sale back: all of it, or nothing. The sale is off the list before anything moves, so a second
 * press finds none. ctx also has inv, pc and vendor (its name, for the currants ledger).
 */
export function buyBack(id, ctx) {
  const at = sales.findIndex((s) => s.i === id);
  if (at < 0) return { ok: false, reason: 'gone', msgs: [] };
  const s = sales[at];
  const { inv, pc, toolState, engine } = ctx;
  if (whole(pc.currants) < s.p) return { ok: false, reason: 'broke', msgs: [BUYBACK_TEXT.broke] };
  const room = ctx.query('packRoom', s.c, s.n, engine);
  if ((room != null && room < s.n) || (s.bags && ctx.query('packBagRoom', s.c, [], engine) === false)) {
    return { ok: false, reason: 'pack_full', msgs: [ctx.query('packFullMessage', s.c, 'buy', engine) || PACK_COPY.buyNone] };
  }
  sales.splice(at, 1);
  back = [...back, s.i].slice(-BACK_KEEP);
  pc.currants -= s.p;
  noteCurrants(pc, -s.p, 'vendor', { c: s.c, n: s.n, l: BUYBACK_TEXT.note(s.c, s.n), p: ctx.vendor });
  for (const b of s.bags || []) {
    if (!ctx.query('packGiveBag', s.c, [], engine, b.name, b)?.ok) addItem(inv, s.c, 1);
  }
  if (!s.bags) addItem(inv, s.c, s.n);
  if (s.points.length) {
    const held = countItem(inv, s.c);
    placeToolCopies(toolState, s.c, s.points.map((_, k) => held - s.points.length + k), s.points, s.tags);
  }
  ctx.query('packSaleMoved', s, 1);
  return { ok: true, reason: 'bought_back', classTsid: s.c, qty: s.n, cost: s.p, msgs: [BUYBACK_TEXT.done(s.c, s.n, s.p)], currants: pc.currants };
}

/** The shop closed: every sale still offered is final, and counts. */
export function closeBuyback(count) {
  const final = sales.reverse();
  sales = [];
  open = false;
  for (const s of final) count(s.c, s.n);
}

/** What can be taken back now, newest first: [{ id, classTsid, qty, price }]. */
export function buybackList() {
  return sales.map((s) => ({ id: s.i, classTsid: s.c, qty: s.n, price: s.p }));
}

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

/**
 * The strip between the tabs and the shelf: the last sale, and the ones before it behind "2 more".
 * opts: { show, currants, icon(cls), onBuy(id) }.
 */
export function drawBuyback(body, { show, currants, icon, onBuy }) {
  let box = document.getElementById('vendor-buyback');
  if (!box) {
    box = el('div', 'vendor-buyback');
    box.id = 'vendor-buyback';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', BUYBACK_TEXT.group);
    // A held Enter or Space presses a button here once, as the vendor's own (#557).
    box.addEventListener('keydown', (e) => {
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    });
    body.before(box);
  }
  box.hidden = !show || !sales.length;
  const more = sales.length - 1;
  if (more < 1) open = false;
  const stamp = JSON.stringify([box.hidden, open, sales.map((s) => [s.i, currants >= s.p])]);
  if (box.dataset.stamp === stamp) return box;
  box.dataset.stamp = stamp;
  const focused = box.contains(document.activeElement) ? document.activeElement.dataset.buyback : null;
  box.replaceChildren(...(box.hidden ? [] : sales.slice(0, open ? BUYBACK_KEEP : 1)).map((s, k) => {
    const row = el('div', 'vendor-buyback-row');
    const img = el('img');
    img.src = icon(s.c);
    img.alt = '';
    const words = el('div', 'vendor-buyback-words');
    const can = currants >= s.p;
    words.append(el('strong', '', BUYBACK_TEXT.sold(s.c, s.n)), el('span', '', can ? BUYBACK_TEXT.price(s.p) : `${priceText(s.p)}. ${VENDOR_LIMIT_COPY.afford}`));
    const go = el('button', 'vendor-buyback-go', BUYBACK_TEXT.go);
    go.type = 'button';
    go.dataset.buyback = s.i;
    go.disabled = !can;
    go.setAttribute('aria-label', BUYBACK_TEXT.goLabel(s.c, s.n, s.p));
    go.addEventListener('click', () => {
      const now = Date.now();
      if (Math.abs(now - pressedAt) < DOUBLE_PRESS_MS) return;
      pressedAt = now;
      onBuy(s.i);
    });
    row.append(img, words, go);
    if (k === 0 && more > 0) {
      const all = el('button', 'vendor-buyback-more', open ? BUYBACK_TEXT.less : BUYBACK_TEXT.more(more));
      all.type = 'button';
      all.dataset.buyback = 'more';
      all.setAttribute('aria-expanded', String(open));
      if (!open) all.setAttribute('aria-label', BUYBACK_TEXT.moreLabel(more));
      all.addEventListener('click', () => {
        open = !open;
        drawBuyback(body, { show, currants, icon, onBuy });
      });
      words.append(all);
    }
    return row;
  }));
  if (focused) box.querySelector(`[data-buyback="${focused}"]`)?.focus({ preventScroll: true });
  return box;
}

/** Its place in the save (js/feature-host.js). */
export const vendorBuybackFeature = {
  id: VENDOR_BUYBACK_FEATURE_ID,
  save() {
    return { v: 1, open: sales.map((s) => ({ i: s.i, c: s.c, n: s.n, p: s.p })), back: [...back], due: due.map((d) => [...d]) };
  },
  /** A load is a closed shop: what it still offered is final. */
  restore(slice) {
    sales = [];
    back = [];
    const rows = [...(Array.isArray(slice?.due) ? slice.due : []), ...(Array.isArray(slice?.open) ? slice.open : []).map((s) => [s?.c, s?.n]).reverse()];
    due = rows.filter((d) => Array.isArray(d) && /^[a-z0-9_]{1,64}$/.test(String(d[0])) && whole(d[1]) > 0).map((d) => [d[0], whole(d[1])]).slice(-BUYBACK_KEEP);
  },
  onTick(dtMs, now, engine) {
    if (!due.length || !engine.started) return;
    const rows = due;
    due = [];
    for (const [cls, n] of rows) engine.achievement(`vendor_sold:${cls}`, n);
  },
};
