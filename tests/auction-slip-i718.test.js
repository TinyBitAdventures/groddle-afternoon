/**
 * I718: a few words from the seller with an auction (a slip), such as where an old pick was found. Buyers
 * see it on its own strip marked as the seller's, never as what the item does; no paper and no Penmanship.
 * The site's half runs on a throwaway database (tests/fixtures/auction-slip-i718/slip.php).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/auction-slip-i718.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { AUCTION_TEXT, DEFAULT_RULES, auctionSlipReportable, deliveryMail, normalizeListing, normalizeRules, slipWords } from '../public/js/auctions.js?v=25c2ab78';

const root = join(import.meta.dirname, '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I718: the site keeps, cleans and hands on the slip', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/auction-slip-i718/slip.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_i718_[0-9a-f]{8}$/);
    assert.equal(r.droppedDb, true);
  });

  it('one plain line, < and > as written: no control or direction characters; asking twice keeps the first words', () => {
    assert.equal(r.listed.status, 'listed');
    assert.equal(r.listed.auction.slip, 'Found under the <b>old</b> bridge by Uralia');
    assert.equal(r.again.auction.slip, r.listed.auction.slip);
    assert.equal(r.listed.auction.t, undefined, "never among the item's own words");
  });

  it('is cut at 140 characters and has the word filter, whatever a client sends', () => {
    const [empty, blank, none, number, long, bad, huge, plain] = r.clean;
    assert.deepEqual([empty, blank, none, number, huge], [null, null, null, null, null]);
    assert.equal([...long].length, 140);
    assert.match(bad, /^what the [^a-z]{4}$/);
    assert.equal(plain, 'plain');
    assert.equal(r.browse.rules.slip, 140, 'the game offers the box only when the site says so');
  });

  it('a listing from a client without the field, or with an odd one, still lists and has no slip', () => {
    assert.equal(r.old.status, 'listed');
    assert.equal(r.odd.status, 'listed');
    assert.deepEqual(Object.values(r.stored).map((x) => x === null), [false, true, false, false, true]);
    const by = Object.fromEntries(r.browse.auctions.map((a) => [a.id.slice(-1), a]));
    assert.equal('slip' in by[2], false);
    assert.equal(by[3].slip, 'Mean words');
  });

  it('the buyer keeps it (the delivery and Bought); a listing that comes back brings none in the letter', () => {
    const got = Object.fromEntries(r.buyer.deliveries.map((d) => [d.id.slice(-1), d]));
    assert.equal(got[1].slip, r.listed.auction.slip);
    assert.equal('slip' in got[2], false);
    assert.equal(r.buyer.ended.find((a) => a.id.endsWith('1')).slip, r.listed.auction.slip);
    assert.equal(r.cancelled.status, 'cancelled');
    const back = r.seller.deliveries.find((d) => d.id.endsWith('4'));
    assert.equal(back.kind, 'cancelled');
    assert.equal('slip' in back, false);
    assert.equal(r.seller.ended.find((a) => a.id.endsWith('4')).slip, 'Coming home', 'the seller can still read their own');
  });

  it('can be reported once, reaches the console with its item, and Take down ends the listing', () => {
    assert.equal(r.report.http, 201);
    assert.equal(r.reportAgain.status, 'already');
    assert.equal(r.reportPlain.code, 'groddle_auction_no_note', 'nothing to report on a listing with no words');
    assert.match(r.ticket, /^Reporting a seller's slip at the Auction House\n\nOn: 1 Cherry\nWritten and listed by: Bo \(#9\) for 10 currants\n\nMean words\n/);
    assert.deepEqual([r.thread.slip, r.thread.item, r.thread.status], ['Mean words', '1 Cherry', 'active']);
    assert.equal(r.takedown.listing.status, 'removed');
    assert.deepEqual(r.takedown.closed, [1]);
    assert.equal(r.takedown.text, 'The listing is down. The item goes back to Bo by mail, as a cancelled auction does. Its report is closed.');
    assert.deepEqual([r.action.item, r.action.slip], ['1 Cherry', 'Mean words']);
  });
});

describe('I718: the console shows the slip', { skip: skipWithoutSite }, () => {
  it("under what is sold, or under a note's words", async () => {
    const mod = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(mod.auctionReportWords({ item: '1 Cherry', slip: 'Mean words' }), "1 Cherry\n\nThe seller's slip: Mean words");
    assert.equal(mod.auctionReportWords({ title: 'Rude', body: 'x' }), 'Rude\n\nx', 'a note with no slip reads as before');
    assert.match(mod.auctionReportStatus({ status: 'removed', item: '1 Cherry', removed: { by: { name: 'A' }, at: 0 }, seller: { name: 'Bo' } }), /The item went back to Bo by mail\.$/);
  });
});

describe('I718: the rules in the game', () => {
  const raw = { id: 'a1a1a1a1a1a1a1a1', c: 'pick', n: 1, cost: 300, seller: { id: 8, name: 'Lee' }, status: 'active', at: 1, ends: 2 };

  it('a listing without a slip is as before; one with it keeps one short line', () => {
    assert.equal('slip' in normalizeListing(raw), false);
    assert.equal('slip' in normalizeListing({ ...raw, slip: { a: 1 } }), false);
    assert.equal(normalizeListing({ ...raw, slip: ' Found \n in Groddle ' }).slip, 'Found in Groddle');
    assert.equal(slipWords('x'.repeat(900)).length, 200);
  });

  it('an older site has no slips, so the box stays away', () => {
    assert.equal(DEFAULT_RULES.slip, 0);
    assert.equal(normalizeRules({ listPercent: 1.5 }).slip, 0);
    assert.equal(normalizeRules({ slip: 140 }).slip, 140);
  });

  it("Report is on somebody else's running listing only", () => {
    const a = normalizeListing({ ...raw, slip: 'Hi' });
    assert.equal(auctionSlipReportable(a), true);
    for (const x of [{ ...a, mine: true }, { ...a, status: 'bought' }, { ...a, slip: undefined }]) assert.equal(auctionSlipReportable(x), false);
  });

  it("the buyer's letter carries it as the seller's words; an older delivery reads as before", () => {
    const d = { id: raw.id, kind: 'purchased', item: { c: 'pick', n: 1 }, at: 5 };
    assert.equal(deliveryMail({ ...d, slip: 'Found in Groddle' }).text, `${deliveryMail(d).text}\n\nSlip from the seller: “Found in Groddle”`);
    assert.equal(deliveryMail({ ...d, kind: 'cancelled', slip: 'x' }).text, deliveryMail({ ...d, kind: 'cancelled' }).text);
    for (const [k, v] of Object.entries(AUCTION_TEXT)) if (/slip/i.test(k)) assert.doesNotMatch(String(typeof v === 'function' ? v(3) : v), /[\u2013\u2014]/, k);
  });
});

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
    setSelectionRange() {},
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
const EVIL = '<img src=x onerror=alert(1)> Found in Groddle';
let siteRules = { slip: 140 };
const row = (id, over) => ({ id: id.repeat(8), c: 'cherry', n: 2, cost: 60, cat: 'food', seller: { id: 7, name: 'Pat' }, status: 'active', at: NOW - 60000, ends: NOW + 86400000, ...over });
const LISTINGS = [row('a1', { slip: EVIL }), row('b2', {}), row('c3', { seller: { id: 66, name: 'Blocked' }, slip: 'Hidden words' })];
let posted = null;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  let out;
  if (u.includes('trade-items.json')) out = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));
  else if (u.includes('auctions/mine')) out = { active: [row('d4', { mine: true, slip: 'My own words' })], ended: [], deliveries: [], receipts: [], listable: { cherry: { n: 1, v: 3 } }, rules: siteRules, now: Date.now() };
  else if (init.method === 'POST') {
    posted = JSON.parse(init.body);
    out = { status: 'refused', text: 'No' };
  } else out = { auctions: LISTINGS, total: LISTINGS.length, page: 1, per: 20, rules: siteRules };
  return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { auctionsFeature } = await import('../public/js/features/auctions-feature.js?fresh=i718');
const settle = (ms = 30) => new Promise((done) => setTimeout(done, ms));
/** Post waits for the save first: press it and give back what was sent. */
const press = async (post) => {
  posted = null;
  const cost = withAttr(body, 'data-auctions-cost').at(-1);
  cost.value = '30';
  cost.fire('input');
  post.fire('click');
  for (let i = 0; i < 250 && !posted; i++) await settle(20);
  await settle();
  return posted;
};

describe('I718: the Auctions window', () => {
  let session;
  before(async () => {
    const engineStub = {
      mode: 'multiplayer', started: true, inv: { cherry: 1 }, pc: { currants: 500 }, save() {}, pushActivity() {}, playSound() {}, setData() {},
      query: (hook, id) => (hook === 'realtimeHidden' && id === 66 ? true : null),
    };
    auctionsFeature.init(engineStub);
    auctionsFeature.onTick(16, Date.now(), engineStub);
    session = globalThis.groddleAuctions;
    for (let i = 0; i < 50 && !session.table; i++) await settle(5);
  });
  const strips = () => withAttr(body, 'data-auction-slip');

  it("All auctions: the slip has its own strip, said to be the seller's, as text; a blocked player's is not shown", async () => {
    session.openWindow({ tab: 'browse' });
    await settle();
    assert.equal(withAttr(body, 'data-auction').filter((n) => n.getAttribute('data-auction') !== 'd4'.repeat(8)).length, 3);
    const others = strips().filter((n) => n.getAttribute('data-auction-slip') !== 'd4'.repeat(8));
    assert.deepEqual(others.map((n) => n.getAttribute('data-auction-slip')), ['a1'.repeat(8)]);
    assert.equal(others[0].textContent, `Slip from the seller: ${EVIL}`);
    assert.equal(all(others[0]).some((n) => n.tagName === 'IMG'), false, 'never markup');
  });

  it('Sell: the box counts down and the words go with the listing; blank ones do not', async () => {
    session.openWindow({ tab: 'post', c: 'cherry' });
    await settle();
    const box = () => withAttr(body, 'data-auctions-slip').at(-1);
    assert.equal(box().getAttribute('maxlength'), '140');
    box().value = '  Picked in   Groddle ';
    box().fire('input');
    const go = () => press(withAttr(body, 'data-auctions-post').at(-1));
    assert.equal((await go()).slip, 'Picked in Groddle');
    assert.equal(box().value, '  Picked in   Groddle ', 'a refusal keeps what was typed');
    box().value = '   ';
    box().fire('input');
    assert.equal('slip' in (await go()), false);
  });

  it('a site from before slips: no box, and nothing sent', async () => {
    siteRules = {};
    await session.sync();
    session.openWindow({ tab: 'post', c: 'cherry' });
    await settle();
    const post = withAttr(body, 'data-auctions-post').at(-1);
    assert.ok(post);
    assert.equal(withAttr(body, 'data-auctions-slip').length, 0);
    assert.equal('slip' in (await press(post)), false);
  });
});
