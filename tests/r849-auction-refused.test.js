/**
 * #849: a player's Gameshow Tickets showed "Sell at auction" locked with "This is not counted for trading
 * yet. New items usually count within a few minutes, so try again soon." forever. The site never lists a
 * class it refuses for auction (data/auctions.json `refused`, LedgerAuction::listable), however long the
 * player waits; the game asked the trade table (trade-items.json), which lists all 75 refused classes (the
 * bags, 43 Cubimals, the four elements, Game Box, Gameshow Ticket ...), so it called the refusal "not
 * counted yet".
 *
 * Glitch: items/gameshow_ticket.js 139-146 tags it no_auction, players/inc_auctions.js 789-794 refuses
 * no_auction and bag stacks, and the client offered no auction verbs for an item it could not auction
 * (Item.as 145-149 is_auctionable). So a refused class offers neither Sell at auction nor Find auctions,
 * the Sell tab never offers it, and "not counted yet" stays for a class the ledger really lacks.
 *
 * Drives the real feature (pack popover verbs, the vendor's Find auctions, the Sell tab) on a small fake
 * page. Replaces G785's source-match test (G785 / #362: a tradeable stack the ledger has not counted yet
 * says so, and is not told it "can not be auctioned").
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { GAME_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { AUCTION_REFUSED } from '../public/js/auction-refused-data.js?v=e1fa3ee9';

const trade = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/trade-items.json'), 'utf8'));

// —— A small fake page: elements keep their attributes, text and children, so the Sell tab can be read. ——
function fakeEl(tag = 'div') {
  const attrs = new Map();
  const listeners = {};
  const e = {
    tagName: String(tag).toUpperCase(),
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    children: [],
    parentElement: null,
    hidden: false,
    value: '',
    className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    _text: '',
    get textContent() { return this._text + this.children.map((k) => k.textContent || '').join(''); },
    set textContent(t) { this._text = String(t ?? ''); this.children = []; },
    get innerHTML() { return this.textContent; },
    set innerHTML(t) { this.textContent = t; },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'hidden') e.hidden = true; },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute(k) { attrs.delete(k); },
    toggleAttribute(k, on) { if (on ?? !attrs.has(k)) attrs.set(k, ''); else attrs.delete(k); },
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    removeEventListener() {},
    dispatchEvent() { return true; },
    append(...kids) { for (const k of kids) if (k && typeof k === 'object') { k.parentElement = e; e.children.push(k); } else if (k != null) e.children.push({ textContent: String(k) }); },
    appendChild(k) { e.append(k); return k; },
    prepend(...kids) { e.children.unshift(...kids.filter((k) => k && typeof k === 'object')); },
    insertBefore(k) { e.append(k); return k; },
    replaceChildren(...kids) { e.children = []; e.append(...kids); },
    remove() {},
    focus() {}, blur() {}, select() {}, scrollIntoView() {}, click() {},
    contains: () => false,
    closest: () => null,
    matches: () => false,
    querySelector: (sel) => all(e).slice(1).find((n) => matches(n, sel)) || null,
    querySelectorAll: (sel) => all(e).slice(1).filter((n) => matches(n, sel)),
    get firstElementChild() { return e.children.find((k) => k.tagName) || null; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  };
  return e;
}
/** Enough of a selector for the picker: a tag, a .class, or [attr="value"]. */
function matches(n, sel) {
  if (!n.tagName) return false;
  if (sel.startsWith('.')) return String(n.className || '').split(/\s+/).includes(sel.slice(1));
  const a = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
  if (a) return a[2] == null ? n.getAttribute(a[1]) != null : n.getAttribute(a[1]) === a[2];
  return n.tagName === sel.toUpperCase();
}
function all(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  out.push(node);
  for (const k of node.children || []) all(k, out);
  return out;
}
const withAttr = (root, name) => all(root).filter((n) => n.getAttribute?.(name) != null);

const body = fakeEl('body');
globalThis.document = {
  baseURI: 'http://groddle.test/play/online/',
  createElement: fakeEl,
  createTextNode: (t) => ({ textContent: String(t) }),
  head: fakeEl('head'),
  body,
  documentElement: fakeEl('html'),
  activeElement: null,
  addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
};
globalThis.GRODDLE_MP_BOOT = { nonce: 'n' };

// The pack holds Gameshow Tickets, a Rube Cubimal and a Generic Bag (refused), Cherries (counted by the
// ledger) and Meat (tradeable, auctionable, not counted yet). /auctions/mine answers what the site
// would: listable holds only counted classes it may list (LedgerAuction::mine drops refused ones).
const HELD = { gameshow_ticket: 8, npc_cubimal_rube: 1, bag_generic: 1, cherry: 3, meat: 2 };
const LISTABLE = { cherry: { n: 3, v: 2 } };
let answerMine;
const mineAnswered = new Promise((res) => { answerMine = res; });
globalThis.fetch = async (url) => {
  const u = String(url);
  let out;
  if (u.includes('trade-items.json')) out = trade;
  else if (u.includes('auctions/mine')) {
    await mineAnswered;
    out = { active: [], ended: [], deliveries: [], receipts: [], listable: LISTABLE, rules: {}, now: Date.now() };
  } else out = { auctions: [], total: 0, page: 1, per: 20 };
  return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { auctionsFeature } = await import('../public/js/features/auctions-feature.js?fresh=r849');
const { AUCTION_TEXT, auctionable } = await import('../public/js/auctions.js?fresh=r849');
const { addItem, countItem } = await import('../public/js/inventory.js?fresh=r849');

const REFUSED = ['gameshow_ticket', 'npc_cubimal_rube', 'bag_generic'];
const verbIds = (c) => (auctionsFeature.packVerbs(c) || []).map((v) => v.id);
const sellOf = (c) => (auctionsFeature.packVerbs(c) || []).find((v) => v.id === 'auctions_sell');

let session;
const inv = {};
before(async () => {
  for (const [c, n] of Object.entries(HELD)) addItem(inv, c, n);
  for (const [c, n] of Object.entries(HELD)) assert.equal(countItem(inv, c), n, `fixture: the pack holds ${c}`);
  const engine = { mode: 'multiplayer', started: true, inv, setData() {}, save() {}, query: () => null, pushActivity() {}, playSound() {} };
  auctionsFeature.init(engine);
  auctionsFeature.onTick(16, Date.now(), engine);
  session = globalThis.groddleAuctions;
  assert.ok(session, 'the session is made');
  for (let i = 0; i < 50 && !session.table; i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(session.table?.items?.gameshow_ticket, 'the trade table loaded and lists the ticket (the cause)');
});

describe('#849: classes the site refuses for auction', () => {
  it('auctionable() refuses them, whatever the trade table says', () => {
    for (const c of REFUSED) {
      assert.ok(trade.items[c], `${c} is in the trade table`);
      assert.equal(auctionable(c, trade), false, c);
      assert.equal(auctionable(c, null), false, `${c} with no table yet`);
    }
    assert.equal(auctionable('cherry', trade), true);
    assert.equal(auctionable('meat', trade), true);
  });

  it('before /auctions/mine answers: no auction verbs on a refused class, and the Sell tab does not offer it', () => {
    for (const c of REFUSED) assert.deepEqual(verbIds(c), [], `${c} offers no auction verbs`);
    assert.deepEqual(verbIds('cherry'), ['auctions_find', 'auctions_sell']);
    const offered = session.sellables().map((s) => s.c);
    for (const c of REFUSED) assert.ok(!offered.includes(c), `${c} is not offered to sell`);
    assert.ok(offered.includes('cherry'));
  });

  it('after it answers: refused classes still offer nothing; a class the ledger lacks still says not counted yet', async () => {
    answerMine();
    await session.sync();
    for (const c of REFUSED) {
      assert.deepEqual(verbIds(c), [], `${c} offers no auction verbs`);
      assert.equal(auctionsFeature.vendorFindAuctions(c), null, `${c}: no Find auctions in a vendor's window`);
    }
    assert.equal(sellOf('cherry')?.enabled, true, 'a counted class sells');
    const meat = sellOf('meat');
    assert.equal(meat?.enabled, false);
    assert.equal(meat?.reason, AUCTION_TEXT.notCounted, 'a class the ledger lacks keeps the not-counted words');
    assert.ok(auctionsFeature.vendorFindAuctions('cherry'), 'a listable class keeps Find auctions in a vendor window');
    assert.deepEqual(session.sellables().map((s) => s.c), ['cherry']);
  });

  it('the Sell tab: a refused class gets the 2012 refusal, never "not counted yet"; the picker lists only what sells', async () => {
    session.openWindow({ tab: 'post', c: 'gameshow_ticket' });
    await new Promise((r) => setTimeout(r, 20));
    const why = withAttr(body, 'data-auctions-why');
    assert.equal(why.length, 1, 'the sell box gives a reason');
    assert.equal(why[0].getAttribute('data-auctions-why'), 'forbidden');
    assert.equal(why[0].textContent, AUCTION_TEXT.forbidden);
    assert.equal(withAttr(body, 'data-auctions-sell')[0]?.getAttribute('data-auctions-sell'), 'gameshow_ticket');
    const picks = withAttr(body, 'data-auctions-pick').map((n) => n.getAttribute('data-auctions-pick'));
    for (const c of REFUSED) assert.ok(!picks.includes(c), `${c} is not a pick`);

    session.openWindow({ tab: 'post', c: 'meat' });
    await new Promise((r) => setTimeout(r, 20));
    const why2 = withAttr(body, 'data-auctions-why');
    assert.equal(why2[0]?.getAttribute('data-auctions-why'), 'not-counted', 'a class the ledger lacks is waiting to be counted');
    assert.equal(why2[0].textContent, AUCTION_TEXT.notCounted);
    session.close();
  });
});

describe('#849: one list of refusals, the site\'s own', () => {
  it('the words: the 2012 refusal, and a plain not-counted line (G785)', () => {
    assert.equal(AUCTION_TEXT.forbidden, 'This type of item can not be auctioned.');
    assert.match(AUCTION_TEXT.notCounted, /not counted for trading yet/);
    assert.doesNotMatch(AUCTION_TEXT.notCounted, /\u2014/);
  });

  it('the game\'s copy holds the bags, Cubimals, elements and the Gameshow Ticket, each in the trade table', () => {
    assert.equal(AUCTION_REFUSED.gameshow_ticket, 'no_auction');
    assert.equal(AUCTION_REFUSED.bag_generic, 'bag');
    assert.equal(AUCTION_REFUSED.element_red, 'no_auction');
    assert.equal(Object.keys(AUCTION_REFUSED).filter((c) => c.startsWith('npc_cubimal_')).length, 43);
    for (const c of Object.keys(AUCTION_REFUSED)) assert.ok(trade.items[c], `${c} is tradeable`);
    assert.equal(AUCTION_REFUSED.cherry, undefined);
  });

  it('equals the site\'s data/auctions.json refused, and tools/build-auctions.mjs --check passes', { skip: skipWithoutSite }, () => {
    const site = JSON.parse(readFileSync(sitePath('data', 'auctions.json'), 'utf8'));
    assert.deepEqual({ ...AUCTION_REFUSED }, site.refused);
    for (const c of Object.keys(site.items)) assert.equal(AUCTION_REFUSED[c], undefined, `${c} lists and is not refused`);
    execFileSync(process.execPath, [join(GAME_DIR, 'tools/build-auctions.mjs'), '--check'], { cwd: GAME_DIR, stdio: 'pipe' });
  });
});
