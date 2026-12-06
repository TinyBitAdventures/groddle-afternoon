/**
 * #975: a pack card's Sell at auction sells the copy the card is about, as Glitch auctioned the
 * itemstack chosen (inc_auctions.js 780). Before, auctions-feature.js runPackVerb dropped the copy
 * game.js passes ({ copy }) and the Sell tab picked the class's first copy (the other street's
 * Teleportation Script). The fake page is tests/r849-auction-refused.test.js's.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR } from '../tools/repos.mjs';
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';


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

const trade = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/trade-items.json'), 'utf8'));
globalThis.fetch = async (url) => {
  const u = String(url);
  let out;
  if (u.includes('trade-items.json')) out = trade;
  else if (u.includes('auctions/mine')) out = { active: [], ended: [], deliveries: [], receipts: [], listable: { teleportation_script: { n: 2, v: 5 } }, rules: {}, now: Date.now() };
  else out = { auctions: [], total: 0, page: 1, per: 20 };
  return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
};
const { auctionsFeature } = await import('../public/js/features/auctions-feature.js?fresh=r975');
const { addItem } = await import('../public/js/inventory.js?fresh=r975');
const { bindToolInventory, createToolConditionState, setCopyTag } = await import('../public/js/tools.js?v=ddaa9618');
const { scriptTag } = await import('../public/js/teleportation.js?v=36252e84');

const inv = {};
let session;
before(async () => {
  addItem(inv, 'teleportation_script', 2);
  const toolState = bindToolInventory(createToolConditionState(), inv);
  setCopyTag(toolState, 'teleportation_script', 0, { ...scriptTag({ destination: { tsid: 'LANDRA', label: 'Modati Modes', hubName: 'Andra' } }), imbued: true });
  setCopyTag(toolState, 'teleportation_script', 1, scriptTag({ destination: { tsid: 'LDRIFA', label: 'Fort Aban Don', hubName: 'Drifa' } }));
  const engine = { mode: 'multiplayer', started: true, inv, toolState, setData() {}, save() {}, query: () => null, pushActivity() {}, playSound() {} };
  auctionsFeature.init(engine);
  auctionsFeature.onTick(16, Date.now(), engine);
  session = globalThis.groddleAuctions;
  for (let i = 0; i < 50 && !session.table; i++) await new Promise((r) => setTimeout(r, 5));
  await session.sync();
  // The pack card of the Drifa script (its copy 1): game.js runPackCardVerb passes { copy: 1 }.
  auctionsFeature.runPackVerb('teleportation_script', 'auctions_sell', engine, { copy: 1 });
  await new Promise((r) => setTimeout(r, 20));
});

describe('#975 Sell at auction from a copy\'s own card', () => {
  it('Sell at auction from the Drifa script card picks the Drifa script', () => {
    const on = withAttr(body, 'data-auctions-copy').filter((n) => n.getAttribute('aria-pressed') === 'true');
    assert.equal(on.length, 1, 'one copy picked');
    assert.equal(on[0].getAttribute('data-auctions-copy'), '1', `picked: ${on[0].getAttribute('aria-label')}`);
  });

  it('opened on the class alone, it still starts on the first copy', async () => {
    session.close();
    session.openWindow({ tab: 'post', c: 'teleportation_script' });
    await new Promise((r) => setTimeout(r, 20));
    const on = withAttr(body, 'data-auctions-copy').filter((n) => n.getAttribute('aria-pressed') === 'true');
    assert.equal(on.length, 1);
    assert.equal(on[0].getAttribute('data-auctions-copy'), '0');
  });
});

describe('#975 Add to trade from a copy\'s own card', () => {
  it('trade-feature runPackVerb offers the card\'s copy, as a drag of its slot (#515)', async () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/features/trade-feature.js'), 'utf8');
    const verb = src.slice(src.indexOf('  runPackVerb(classTsid, verbId'), src.indexOf('  ledgerReceipt('));
    assert.match(verb, /runPackVerb\(classTsid, verbId, engine, opts = \{\}\)/);
    assert.match(verb, /draggedStack\(engine, \{ from: 'pack', cls: classTsid, count: at\?\.count \|\| 1, copy, /);
    assert.match(verb, /session\.addFromPack\(classTsid, undefined, \{ ds \}\)/);
  });

  it('the copy given is that copy: the Drifa script\'s words ride with it', async () => {
    const { draggedStack } = await import('../public/js/drag-stack.js?v=1392d0df');
    const { bindToolInventory, createToolConditionState, setCopyTag } = await import('../public/js/tools.js?v=ddaa9618');
    const { scriptTag } = await import('../public/js/teleportation.js?v=36252e84');
    const pack = {};
    addItem(pack, 'teleportation_script', 2);
    const toolState = bindToolInventory(createToolConditionState(), pack);
    setCopyTag(toolState, 'teleportation_script', 0, scriptTag({ destination: { tsid: 'LANDRA', label: 'Modati Modes', hubName: 'Andra' } }));
    setCopyTag(toolState, 'teleportation_script', 1, scriptTag({ destination: { tsid: 'LDRIFA', label: 'Fort Aban Don', hubName: 'Drifa' } }));
    const ds = draggedStack({ inv: pack, toolState, query: () => null }, { from: 'pack', cls: 'teleportation_script', count: 1, copy: 1 });
    assert.deepEqual(ds.pick.copies, [1]);
    assert.match(JSON.stringify(ds.pick.t), /LDRIFA/);
  });
});
