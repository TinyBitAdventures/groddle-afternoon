/**
 * I447 (ours): a hall shop box can give its things away. Glitch's Storage Display Box only sold. The box's
 * stocker chooses "Give it away" in the price window and how many each player may take a day (1 to start, at
 * most FREE_MAX); anyone at the hall's front takes. The site keeps the choice (groddle_hall_boxes.free_limit),
 * counts each player's takes for the day and moves the item once (groddle-afternoon-site src/HallSocial.php
 * give); the box's price stays 0, so a game from before this shows it as not for sale.
 *
 * The rules are pure; dressPriceDialog adds the choice to the price window (js/ui/storage-windows.js
 * openPriceDialog). Styles: .hfb-* in style.css and classic.css.
 */

/** The most a day a stocker may allow each player (the site's HallSocial::FREE_MAX), and where it starts. */
export const FREE_MAX = 5;
export const FREE_START = 1;

export const FREE_TEXT = Object.freeze({
  sell: 'Sell it',
  give: 'Give it away',
  choice: 'What this box does',
  each: 'Each player may take',
  aDay: 'a day',
  eachLabel: 'How many each player may take a day',
  help: 'Anyone at the hall\'s front can take from this box. The group chat says who did.',
  qty: (label, stock) => `${label} × ${stock}, free`,
  submit: 'Give it away',
  verb: 'Take',
  tip: (today) => `Free. You can take ${today} today.`,
  doneTip: 'You have had yours from this box today. Come back tomorrow.',
  line: (n) => `Free, ${n} a day each`,
  took: (n, label) => `You took ${n} ${label}. Free, from the hall's shop.`,
  range: `Choose how many each player may take a day, from 1 to ${FREE_MAX}.`,
});

/** PURE: what a site row says a box gives: { free, today }, or {} for a box that sells or holds nothing. */
export function freeOf({ cls, stock, price, free, today } = {}) {
  const n = Math.min(FREE_MAX, Math.max(0, Math.floor(Number(free) || 0)));
  if (!cls || !(stock > 0) || price > 0 || !n) return {};
  return { free: n, today: Math.max(0, Math.min(n, Math.floor(Number(today) || 0))) };
}

/** PURE: the Take verb of a box that gives its things away, for anyone but its stocker (who has Remove); null otherwise. */
export function freeVerb(box, { online = true, offline = '' } = {}) {
  if (!box?.free || box.mine) return null;
  const ok = online && box.today > 0;
  const why = !online ? offline : box.today > 0 ? '' : FREE_TEXT.doneTip;
  return { id: 'hall_free', label: FREE_TEXT.verb, enabled: ok, reason: why, tooltip: why || FREE_TEXT.tip(Math.min(box.today, box.stock)), ...(ok ? {} : { showReason: true }) };
}

/** PURE: a typed daily number, 1 to FREE_MAX, else null. */
export function parseFreeLimit(text) {
  const s = String(text ?? '').trim();
  const n = Number(s);
  return /^\d$/.test(s) && n >= 1 && n <= FREE_MAX ? n : null;
}

/**
 * The price window `h` (openPriceDialog) with "Sell it | Give it away" on top. Giving hides the price and asks how
 * many a day. Returns { giving(), limit() }: limit is null when the number typed is not one a box may have.
 */
export function dressPriceDialog(h, { box, label }) {
  const root = h.root;
  const body = root.querySelector('.hst-body');
  const qty = body.querySelector('.hst-sub');
  const priceRow = body.querySelector('.hst-price-row');
  const price = priceRow.querySelector('[data-hst-price]');
  const help = priceRow.nextElementSibling;
  const ok = body.querySelector('[data-hst-setprice]');
  const sold = { qty: qty.textContent, submit: ok.textContent };
  const doc = root.ownerDocument;
  const el = (tag, attrs, text = '') => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.textContent = text;
    return n;
  };
  const seg = el('div', { class: 'hfb-seg', role: 'group', 'aria-label': FREE_TEXT.choice });
  const sell = el('button', { type: 'button', 'data-hfb': 'sell' }, FREE_TEXT.sell);
  const give = el('button', { type: 'button', 'data-hfb': 'give' }, FREE_TEXT.give);
  seg.append(sell, give);
  const row = el('label', { class: 'hst-price-row hfb-row' }, FREE_TEXT.each);
  const input = el('input', { type: 'text', inputmode: 'numeric', maxlength: '1', 'aria-label': FREE_TEXT.eachLabel, 'data-hfb-limit': '' });
  input.value = String(box.free || FREE_START);
  input.addEventListener('input', () => { input.value = input.value.replace(new RegExp(`[^1-${FREE_MAX}]`, 'g'), '').slice(0, 1); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
  row.append(input, doc.createTextNode(FREE_TEXT.aDay));
  const words = el('p', { class: 'hst-sub' }, FREE_TEXT.help);
  body.prepend(seg);
  priceRow.after(row, words);
  let giving = Boolean(box.free);
  const paint = () => {
    sell.setAttribute('aria-pressed', String(!giving));
    give.setAttribute('aria-pressed', String(giving));
    priceRow.hidden = giving;
    if (help?.classList.contains('hst-sub')) help.hidden = giving;
    row.hidden = words.hidden = !giving;
    // I845: a slip goes with what is sold, not with what is given away.
    const slip = body.querySelector('[data-hst-slip-field]');
    if (slip) slip.hidden = giving;
    qty.textContent = giving ? FREE_TEXT.qty(label, box.stock) : sold.qty;
    ok.textContent = giving ? FREE_TEXT.submit : sold.submit;
  };
  const pick = (to) => {
    giving = to;
    paint();
    const f = giving ? input : price;
    f.focus();
    f.select();
  };
  sell.addEventListener('click', () => pick(false));
  give.addEventListener('click', () => pick(true));
  paint();
  // openPriceDialog puts the caret in its price a moment after it opens.
  if (giving) setTimeout(() => { input.focus(); input.select(); }, 0);
  return { giving: () => giving, limit: () => parseFreeLimit(input.value) };
}
