// #894: the vendors an item card's tip names are links, as Glitch drew them (GSJS items/potato.js 211,
// glitch="item|npc_streetspirit_produce"), and a link sets the route to the nearest one with a line
// saying where (glitch-client GetInfoDialog.as 1017-1036, 1090-1116). Root R34: the vendor finder was
// only reachable from the top bar's currants.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(root, '..', 'glitch-GameServerJS', 'items');

// A tiny fake page: enough for createItemInfoWindow to draw a card.
class El {
  constructor() { this.attrs = {}; this.dataset = {}; this.hidden = false; this.innerHTML = ''; this.isConnected = true; this.listeners = {}; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  appendChild(c) { return c; }
  querySelector() { return null; }
  focus() {}
}
globalThis.HTMLElement = El;
globalThis.document = { createElement: () => new El(), body: new El(), activeElement: null, addEventListener() {}, removeEventListener() {} };
globalThis.requestAnimationFrame = () => 0;

const { createItemInfoWindow } = await import('../public/js/ui/item-info-window.js?v=bec67033');
const { ITEM_CATALOG } = await import('../public/js/inventory.js?v=3be7988a');
const { VENDOR_LINK_STORES } = await import('../public/js/vendor-links-data.js?v=5f76d182');
const { vendorLinkKey } = await import('../public/js/vendor-links.js?v=a21aa838');
const info = JSON.parse(readFileSync(join(root, 'public/assets/content/item-info.json'), 'utf8')).items;

function potatoCard(deps = {}) {
  const host = new El();
  let el;
  host.appendChild = (c) => { el = c; return c; };
  const win = createItemInfoWindow({
    host: () => host,
    label: () => 'Potato',
    hasItem: (c) => Boolean(ITEM_CATALOG[c]),
    card: () => ({ body: 'A humble potato.', tips: info.potato.map((t) => t[1]), warnings: [], rows: [] }),
    ...deps,
  });
  win.openItem('potato');
  return { win, el: () => el };
}

describe('#894 vendor links in item cards', () => {
  it('Potato: the vendors that sell it are links (as Glitch drew them)', () => {
    const { el } = potatoCard();
    const tip = el().innerHTML.match(/<span>(This can be purchased from[\s\S]*?)<\/span>/)?.[1] || '';
    assert.ok(tip, 'the purchased-from tip is drawn');
    for (const name of ['Produce Vendor', 'Gardening Tools Vendor', "Uncle Friendly's Emporium"]) {
      assert.match(tip, new RegExp(`<(a|button)[^>]*>${name}</(a|button)>`), `${name} is a link`);
    }
    assert.match(tip, /data-gi="vendor:produce"/);
    assert.match(tip, /data-gi="vendor:gardening_tools"/);
    assert.match(tip, /data-gi="vendor:emporium"/);
  });

  it('a click on a vendor link asks the vendor finder and puts its line under the tip', () => {
    const asked = [];
    const { el } = potatoCard({ findVendor: (key) => (asked.push(key), { ok: true, line: 'The nearest Produce Vendor is in Gregarious Grange. It is set as your destination.' }) });
    const added = [];
    const li = { insertAdjacentHTML: (where, html) => added.push([where, html]) };
    const link = { dataset: { gi: 'vendor:produce' }, closest: (sel) => (sel === 'li' ? li : null) };
    const target = { closest: (sel) => (sel === '[data-gi]' ? link : null) };
    el().listeners.click({ target, preventDefault() {} });
    assert.deepEqual(asked, ['produce']);
    assert.equal(added.length, 1);
    assert.equal(added[0][0], 'afterend');
    assert.match(added[0][1], /data-item-info-near/);
    assert.match(added[0][1], /role="status"/);
    assert.match(added[0][1], /The nearest Produce Vendor is in Gregarious Grange/);
  });

  it('all 16 vendor classes the tips link come from the source; 15 map to a vendor finder kind', () => {
    const linked = new Set();
    for (const rows of Object.values(info)) for (const r of rows) if (/purchased from/.test(r[1])) for (const m of r[1].matchAll(/data-gi="item:([a-z0-9_]+)"/g)) linked.add(m[1]);
    const vendors = [...linked].filter((c) => c in VENDOR_LINK_STORES).sort();
    assert.equal(vendors.length, 16);
    assert.deepEqual(Object.keys(VENDOR_LINK_STORES).sort(), vendors);
    const expect = {
      npc_streetspirit_produce: 'produce', npc_streetspirit_hardware: 'hardware', npc_streetspirit_gardening_goods: 'gardening',
      npc_streetspirit_kitchen_tools: 'kitchen', npc_streetspirit_groceries: 'groceries', npc_streetspirit_alchemical_goods: 'alchemical',
      npc_streetspirit_animal_goods: 'animal', npc_streetspirit_mining: 'mining', npc_streetspirit_toys: 'toys',
      npc_tool_vendor: 'tools', npc_gardening_vendor: 'gardening_tools', npc_jabba1: 'emporium', npc_jabba2: 'liquor',
      npc_cooking_vendor: 'meals', npc_sno_cone_vending_machine: 'sno_cone',
    };
    for (const [cls, key] of Object.entries(expect)) assert.equal(vendorLinkKey(cls), key, cls);
    // The Fox Ranger's store (22) is not a vendor finder kind: its words stay plain.
    assert.equal(vendorLinkKey('npc_fox_ranger'), '');
    assert.equal(vendorLinkKey('potato'), '');
  });

  it('vendor-links-data.js is what tools/vendor-links/build.mjs writes', { skip: !existsSync(GSJS) && 'needs glitch-GameServerJS beside the repo' }, async () => {
    const { vendorLinksModule } = await import('../tools/vendor-links/build.mjs');
    assert.equal(readFileSync(join(root, 'public/js/vendor-links-data.js'), 'utf8'), vendorLinksModule());
  });

  it('game.js hands the vendor finder to the item card', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /findVendor: \(key\) => features\.query\('vendorFinderFind', key, engine\)/);
  });
});
