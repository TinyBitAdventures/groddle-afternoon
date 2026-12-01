/**
 * #881 (Austin 2026-12-01, a phone player's request): "in auctions, add an item info button either to
 * the picture of the item, or elsewhere to be able to quickly see what the item is without looking
 * it up in the encyclopedia manually."
 *
 * Glitch: glitch.com's auction list linked each item's picture and name to the auction's own page
 * (research/wayback/raw/auctions/pages/20111029130459-auctions_.html: td.thumbnail a.auction-item),
 * which showed the item's picture and its Description (20111020054351-auctions_<id>_.html). Here the
 * picture on every listing is a button that opens the game's own Get Info window (game.js
 * openItemInfo, GetInfoDialog.as), the card the pack's Info button opens, with an "i" in its corner.
 *
 * Drives the real feature (All auctions, Your auctions) on a small fake page.
 * Run: node --test tests/qol1201-auction-item-info.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR } from '../tools/repos.mjs';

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
    fire(t) { const ev = { type: t, target: e, stopPropagation() {}, preventDefault() {} }; for (const fn of listeners[t] || []) fn(ev); },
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

const NOW = Date.now();
const LISTINGS = [
  { id: 'a1a1a1a1a1a1a1a1', c: 'cherry', n: 12, cost: 60, cat: 'food', seller: { id: 7, name: 'Pat' }, status: 'active', at: NOW - 60000, ends: NOW + 86400000 },
  { id: 'b2b2b2b2b2b2b2b2', c: 'pick', n: 1, cost: 300, cat: 'tools', seller: { id: 8, name: 'Lee' }, status: 'active', at: NOW - 60000, ends: NOW + 86400000 },
];
const MINE = [{ id: 'c3c3c3c3c3c3c3c3', c: 'meat', n: 2, cost: 40, cat: 'food', seller: { id: 1, name: 'Me' }, status: 'active', at: NOW - 1000, ends: NOW + 86400000, mine: true }];
globalThis.fetch = async (url) => {
  const u = String(url);
  let out;
  if (u.includes('trade-items.json')) out = trade;
  else if (u.includes('auctions/mine')) out = { active: MINE, ended: [], deliveries: [], receipts: [], listable: {}, rules: {}, now: Date.now() };
  else out = { auctions: LISTINGS, total: LISTINGS.length, page: 1, per: 20 };
  return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { auctionsFeature } = await import('../public/js/features/auctions-feature.js?fresh=qol1201-881');

const opened = [];
const data = {};
let session;
before(async () => {
  const engine = {
    mode: 'multiplayer', started: true, inv: {}, save() {}, query: () => null, pushActivity() {}, playSound() {},
    setData(k, v) { data[k] = v; },
    openItemInfo(c) { opened.push(c); },
  };
  auctionsFeature.init(engine);
  auctionsFeature.onTick(16, Date.now(), engine);
  session = globalThis.groddleAuctions;
  assert.ok(session, 'the session is made');
  for (let i = 0; i < 50 && !session.table; i++) await new Promise((r) => setTimeout(r, 5));
});

const settle = () => new Promise((r) => setTimeout(r, 30));

describe("#881: every auction's picture opens its item's Get Info", () => {
  it("All auctions: each row's picture is a button naming its item, with the \"i\" mark", async () => {
    session.openWindow({ tab: 'browse' });
    await settle();
    const rows = withAttr(body, 'data-auction');
    assert.equal(rows.length, 2, 'both listings are drawn');
    const pics = withAttr(body, 'data-auction-info');
    assert.deepEqual(pics.map((p) => p.getAttribute('data-auction-info')), ['cherry', 'pick'], 'one info button a row, for its class');
    for (const p of pics) {
      assert.equal(p.tagName, 'BUTTON', 'a button: a tap or Enter opens it');
      assert.equal(p.getAttribute('type'), 'button');
      assert.match(p.getAttribute('aria-label') || '', /^Get information on /);
      assert.ok(all(p).some((n) => n.tagName === 'IMG'), "the item's picture is inside it");
      assert.ok(all(p).some((n) => n.tagName === 'I' && n.textContent === 'i'), 'with its "i" mark');
    }
    assert.match(pics[0].getAttribute('aria-label'), /Cherries/, 'named as the row names it');
  });

  it('a click on the picture opens the Get Info window for that item, and never buys', async () => {
    const pic = withAttr(body, 'data-auction-info').find((p) => p.getAttribute('data-auction-info') === 'pick');
    pic.fire('click');
    assert.deepEqual(opened, ['pick']);
    assert.equal(data.auctionsInfo, 'pick');
    assert.equal(withAttr(body, 'data-auction-confirm').length, 0, 'the Buy button was not armed');
  });

  it("Your auctions: your own listings' pictures open Get Info too", async () => {
    session.openWindow({ tab: 'mine' });
    await session.sync();
    await settle();
    const pics = withAttr(body, 'data-auction-info').filter((p) => p.getAttribute('data-auction-info') === 'meat');
    assert.ok(pics.length >= 1, "your listing's picture is an info button");
    pics[0].fire('click');
    assert.equal(opened.at(-1), 'meat');
    session.close();
  });
});
