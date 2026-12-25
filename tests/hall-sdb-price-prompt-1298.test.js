/**
 * #1298 part C: Auto-open Set Price after stocking an empty, unpriced Group Hall shop SDB.
 *
 * Run: node --test tests/hall-sdb-price-prompt-1298.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { shouldPromptShopPrice } from '../public/js/group-hall-social.js?v=3b68a78e';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { groupHallSocialFeature as F, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=358dc53b';
import { hallDemoClient, hallDemoGroups, hallDemoSite, setHallDemo } from '../public/js/hall-demo.js?v=ccac0b9b';
import { closeStorageWindow, storageWindowKind } from '../public/js/ui/storage-windows.js?v=2f86d99d';
import { FakeEl } from './social-fake-dom.js';

setHallFeatures(true);

class DomEl extends FakeEl {
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = String(v); }
  appendChild(k) { this.append(k); return k; }
  // I447's "Give it away" is added to the open price window (js/hall-free-box.js).
  get ownerDocument() { return globalThis.document; }
  prepend(...kids) {
    const had = this.children;
    this.children = [];
    this.append(...kids, ...had);
  }
  after(...kids) {
    const up = this.parentElement || this.parentNode || this.parent;
    const had = up.children;
    const at = had.indexOf(this) + 1;
    up.children = [];
    up.append(...had.slice(0, at), ...kids, ...had.slice(at));
  }
  replaceChildren(...kids) {
    this.children = [];
    this.append(...kids);
  }
  select() {}
  setSelectionRange() {}
  get innerHTML() { return this._html || ''; }
  set innerHTML(v) {
    this._html = String(v || '');
    // Parse the minimal count-chooser input/buttons used by openCountDialog.
    if (this._html.includes('data-hst-num')) {
      const num = new DomEl('input');
      num.setAttribute('data-hst-num', '');
      const m = /value="(\d+)"/.exec(this._html);
      num.value = m ? m[1] : '1';
      this.append(num);
    }
  }
}

function installFakeDom() {
  const head = new DomEl('head');
  const body = new DomEl('body');
  const gameRoot = new DomEl('div');
  gameRoot.id = 'game-root';
  body.append(gameRoot);
  const doc = {
    head,
    body,
    activeElement: null,
    createElement: (t) => new DomEl(t),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }),
    getElementById(id) {
      if (id === 'game-root') return gameRoot;
      return body.querySelector(`#${id}`) || head.querySelector(`#${id}`);
    },
    querySelector: (sel) => (sel.includes(' ') ? null : body.querySelector(sel)),
  };
  globalThis.document = doc;
  return { doc, gameRoot };
}

function makeEngine(inv) {
  const applied = new Set();
  const client = hallDemoClient();
  return {
    mode: 'solo',
    started: true,
    streetTsid: 'GLI32N0F1UD114O', // Archimedes Acres (lot street for job 692)
    inv: { ...inv },
    pc: { currants: 100 },
    setData() {},
    toast() {},
    pushActivity() {},
    refreshPack() {},
    updateHud() {},
    save() {},
    query(name, ...args) {
      if (name === 'realtimeClient') return client;
      if (name === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      if (name === 'myGroupList') return hallDemoGroups();
      if (name === 'myGroupIds') return hallDemoGroups().map((g) => g.id);
      if (name === 'groupHallOwner') return { owned: true, group: { id: 1, name: 'Zebra Club' } };
      if (name === 'groupHallLotSpot') return { x: 1000, y: 900 };
      return undefined;
    },
  };
}

describe('#1298 part C: auto-open Set Price on unpriced Group Hall shop box', () => {
  beforeEach(() => {
    resetHallSocial();
    F._lastTry = 0;
    setHallDemo('?halldemo=built');
  });
  afterEach(() => {
    closeStorageWindow();
    resetHallSocial();
    setHallDemo(null);
    delete globalThis.document;
  });

  it('shouldPromptShopPrice returns true only when an empty, unpriced box becomes stocked and still has price 0', () => {
    const empty = { uid: 4, cls: '', stock: 0, price: 0 };
    const stockedUnpriced = { uid: 4, cls: 'apple', stock: 5, price: 0 };
    const stockedPriced = { uid: 4, cls: 'apple', stock: 5, price: 12 };
    const alreadyStockedUnpriced = { uid: 4, cls: 'apple', stock: 3, price: 0 };
    const alreadyStockedPriced = { uid: 4, cls: 'apple', stock: 3, price: 12 };

    assert.equal(shouldPromptShopPrice(empty, stockedUnpriced), true);
    assert.equal(shouldPromptShopPrice(empty, stockedPriced), false);
    assert.equal(shouldPromptShopPrice(alreadyStockedUnpriced, { uid: 4, cls: 'apple', stock: 8, price: 0 }), false);
    assert.equal(shouldPromptShopPrice(alreadyStockedPriced, { uid: 4, cls: 'apple', stock: 8, price: 12 }), false);
    assert.equal(shouldPromptShopPrice(empty, empty), false);
    assert.equal(shouldPromptShopPrice(null, stockedUnpriced), false);
    assert.equal(shouldPromptShopPrice(empty, null), false);
  });

  it('group-hall-social-feature hall_stock opens hall_price after stocking an empty unpriced box', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    const block = src.slice(src.indexOf("if (verb === 'hall_stock')"), src.indexOf("if (verb === 'hall_price')"));
    assert.match(block, /shouldPromptShopPrice\(/);
    assert.match(block, /shopAct\(engine,\s*uid,\s*'hall_price'\)/);
  });

  it('stocking an empty unpriced shop box auto-opens Set Price, and cancelling leaves price at 0', async () => {
    const { gameRoot } = installFakeDom();
    const engine = makeEngine({ apple: 5 });
    F.onTick(16, 0, engine);
    await F.onStreetEnter({ tsid: 'GLI32N0F1UD114O' }, engine);
    F.onTick(16, 2000, engine);
    await new Promise((r) => setTimeout(r, 20));

    // Box 4 starts empty and unpriced in hallDemo.
    const api = globalThis.groddleHallSocial;
    assert.ok(api, 'hall demo QA handle exposed');
    await api.shopAct(4, 'hall_stock');
    assert.equal(storageWindowKind(), 'count', 'count dialog opens for single stockable item');

    // Confirm stocking apples into box 4.
    const okBtn = gameRoot.querySelector('[data-hst-ok]');
    assert.ok(okBtn);
    okBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(storageWindowKind(), 'price', 'Set Price dialog auto-opens after stocking an empty unpriced box');

    // Cancelling leaves price at 0 cleanly.
    const closeBtn = gameRoot.querySelector('[data-hst-close]');
    assert.ok(closeBtn);
    closeBtn.click();
    assert.equal(storageWindowKind(), '');
    const state = await hallDemoSite().hall(1);
    const box4 = state.boxes.find((b) => b.uid === 4);
    assert.equal(box4.class, 'apple');
    assert.equal(box4.stock, 5);
    assert.equal(box4.price, 0);
  });

  it('restocking an already-priced shop box does NOT re-open Set Price', async () => {
    const { gameRoot } = installFakeDom();
    const engine = makeEngine({ plank: 4 });
    F.onTick(16, 0, engine);
    await F.onStreetEnter({ tsid: 'GLI32N0F1UD114O' }, engine);
    F.onTick(16, 2000, engine);
    await new Promise((r) => setTimeout(r, 20));

    // Box 2 starts stocked with plank at price 25 in hallDemo.
    await globalThis.groddleHallSocial.shopAct(2, 'hall_stock');
    assert.equal(storageWindowKind(), 'count');
    gameRoot.querySelector('[data-hst-ok]').click();
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(storageWindowKind(), '', 'Set Price does not open when restocking a priced box');
  });
});
