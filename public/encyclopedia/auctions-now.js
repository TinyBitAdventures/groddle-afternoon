/**
 * An item page's "On auction now" (idea I958, the smaller version: Austin 2026-12-30): how many of it players are
 * selling and the lowest price for one, under Sold by. tools/catalog/build.mjs onAuction draws the block hidden; the
 * site's groddle/v1/auctions/now fills it (groddle-afternoon-site src/LedgerAuction.php counts: two numbers an item,
 * nobody's name, counted every few minutes). Without JavaScript, without the site, or with none on auction it stays hidden.
 *
 * "See them in the game" shows the game's Auctions window on that item: in a game that is already open in this browser
 * (a BroadcastChannel message, as a player's page does for an IM: groddle-afternoon-site players/buddy.js), else the
 * link starts the game there (/play/online/#auctions=<class>; js/features/auctions-feature.js reads both).
 */
const CHANNEL = 'groddle-auctions-handoff';
const WAIT_MS = 250;
/** A count older than this says nothing about now. */
const KEEP_S = 86400;

const plural = (n, one) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

/** PURE: a price for one, as the game's Auctions window writes it (js/auctions.js unitPrice, one decimal at most). */
export function eachText(each) {
  if (!(each >= 0.1)) return '<0.1';
  const tenths = each * 10;
  let r = Math.round(tenths);
  if (Math.abs(tenths - Math.trunc(tenths) - 0.5) < 1e-3 && r % 2 === 1) r -= 1;
  return (r / 10).toLocaleString('en-US');
}

/** PURE: the block's words for an item, or null when there is nothing to show. */
export function words(answer, cls, nowS) {
  const [n, each] = answer?.items && Object.hasOwn(answer.items, cls) ? answer.items[cls] : [];
  const age = nowS - Number(answer?.at);
  if (!(Number.isInteger(n) && n > 0 && each >= 0 && age < KEEP_S)) return null;
  const min = Math.floor(age / 60);
  const price = eachText(each);
  return {
    count: `${plural(n, 'auction')}, ${n === 1 ? 'at' : 'from'}`,
    each: `${price} ${price === '1' ? 'currant' : 'currants'} each`,
    when: min < 1 ? 'Counted just now' : `Counted ${min < 60 ? plural(min, 'minute') : plural(Math.floor(min / 60), 'hour')} ago`,
    go: n === 1 ? 'See it in the game' : 'See them in the game',
  };
}

export async function load(el, fetchFn = fetch, now = Date.now) {
  try {
    const r = await fetchFn(new URL(el.dataset.auctionsUrl, document.baseURI), { credentials: 'omit', headers: { Accept: 'application/json' } });
    const w = r.ok ? words(await r.json(), el.dataset.auctions, now() / 1000) : null;
    if (!w) return false;
    el.querySelector('[data-auctions-n]').textContent = w.count;
    el.querySelector('[data-auctions-each]').textContent = w.each;
    el.querySelector('.ency-auctions-when').textContent = w.when;
    el.querySelector('.ency-auctions-go').textContent = w.go;
    el.hidden = false;
    return true;
  } catch {
    return false;
  }
}

/** Asks an open game to show the item's auctions; false when none answers in time. */
export function askGame(cls, Channel = globalThis.BroadcastChannel, wait = WAIT_MS) {
  return new Promise((done) => {
    let ch;
    try { ch = new Channel(CHANNEL); } catch { done(false); return; }
    const req = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const finish = (yes) => { clearTimeout(timer); ch.close(); done(yes); };
    const timer = setTimeout(finish, wait, false);
    ch.onmessage = ({ data: m }) => { if (m?.t === 'auctions_ack' && m.req === req) finish(true); };
    ch.postMessage({ t: 'auctions_open', req, c: cls });
  });
}

if (typeof document !== 'undefined') {
  const el = document.querySelector('[data-auctions]');
  if (el) load(el);
  el?.querySelector('.ency-auctions-go').addEventListener('click', async (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const { href } = e.currentTarget;
    if (await askGame(el.dataset.auctions)) el.querySelector('.ency-auctions-when').textContent = 'Opened in your game window.';
    else location.href = href;
  });
}
