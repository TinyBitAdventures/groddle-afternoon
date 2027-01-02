/**
 * #2306 (jinya): an unkept tool copy outside a kept bag (e.g. a second Hoe in the pack while
 * another Hoe sits inside a kept Red Toolbox) must remain sellable, auctionable, mailable,
 * givable, gift-wrappable, and tradeable, while the copy inside the kept bag stays protected —
 * both when copies have different wear AND when they have identical wear (copyPicks === null).
 * Class-level "Keep this" on the tool class still blocks all copies.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { GAME_DIR } from '../tools/repos.mjs';

import {
  KEPT_TEXT,
  keptCopies,
  keptFree,
  keptFreeCopies,
  keptGives,
  keptWhy,
  normalizeKept,
} from '../public/js/kept-items.js?v=99d9e3d2';
import {
  ITEM_CATALOG,
  addItem,
  countItem,
  createInventory,
  removeItem,
} from '../public/js/inventory.js?v=f2b875a0';
import { layoutPack, normalizePrefs } from '../public/js/pack-slots.js?v=faee49b7';
import {
  bindToolInventory,
  createToolConditionState,
  mostWornToolCopy,
  setToolRemaining,
  toolCopies,
} from '../public/js/tools.js?v=b7d8e78e';
import {
  copyPicks,
  filterUnkeptPicks,
  markLeaving,
  packPicks,
  takeCopies,
  unkeptCopyPicks,
} from '../public/js/copy-picks.js?v=1bbd017b';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=d3d169e7';

// —— Minimal fake DOM for Auctions & Mail feature tests ——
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
    disabled: false,
    value: '',
    className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    _text: '',
    get textContent() { return this._text + this.children.map((k) => k.textContent || '').join(''); },
    set textContent(t) { this._text = String(t ?? ''); this.children = []; },
    get innerHTML() { return this.textContent; },
    set innerHTML(t) { this.textContent = t; },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'hidden') e.hidden = true; if (k === 'value') e.value = String(v); },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute(k) { attrs.delete(k); },
    toggleAttribute(k, on) { if (on ?? !attrs.has(k)) attrs.set(k, ''); else attrs.delete(k); },
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) {
      for (const fn of listeners[ev?.type] || []) fn(ev);
      return true;
    },
    append(...kids) {
      for (const k of kids) {
        if (k && typeof k === 'object') { k.parentElement = e; e.children.push(k); }
        else if (k != null) e.children.push({ textContent: String(k) });
      }
    },
    appendChild(k) { e.append(k); return k; },
    prepend(...kids) { e.children.unshift(...kids.filter((k) => k && typeof k === 'object')); },
    insertBefore(k) { e.append(k); return k; },
    replaceChildren(...kids) { e.children = []; e.append(...kids); },
    remove() {},
    focus() {},
    blur() {},
    select() {},
    scrollIntoView() {},
    click() { for (const fn of listeners.click || []) fn({ preventDefault() {}, stopPropagation() {} }); },
    contains: () => false,
    closest: () => null,
    matches: () => false,
    querySelector: (sel) => allNodes(e).slice(1).find((n) => matchesSel(n, sel)) || null,
    querySelectorAll: (sel) => allNodes(e).slice(1).filter((n) => matchesSel(n, sel)),
    get firstElementChild() { return e.children.find((k) => k.tagName) || null; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  };
  return e;
}

function matchesSel(n, sel) {
  if (!n.tagName) return false;
  if (sel.startsWith('.')) return String(n.className || '').split(/\s+/).includes(sel.slice(1));
  const a = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
  if (a) return a[2] == null ? n.getAttribute(a[1]) != null : n.getAttribute(a[1]) === a[2];
  return n.tagName === sel.toUpperCase();
}

function allNodes(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  out.push(node);
  for (const k of node.children || []) allNodes(k, out);
  return out;
}

const withAttr = (root, name) => allNodes(root).filter((n) => n.getAttribute?.(name) != null);

/** Build a live engine backed by bagsFeature (so keptCopies / keptWhy / packTakeUnit are real). */
function setupBagsEngine({ toolboxFirst = true, wears = [20, 50], keepBag = true, keepClass = false } = {}) {
  const inv = createInventory({});
  addItem(inv, 'bag_toolbox_red', 1);
  addItem(inv, 'hoe', wears.length);
  const toolState = bindToolInventory(createToolConditionState(), inv);
  wears.forEach((w, i) => setToolRemaining(toolState, 'hoe', w, { copy: i }));

  // Pack slot order: either kept Red Toolbox b1 first (rank 0 in b1, rank 1+ in pack)
  // OR pack Hoe first (rank 0 in pack, last rank in kept Red Toolbox b1).
  const packSlots = toolboxFirst
    ? ['@b1', ...Array(wears.length - 1).fill('hoe')]
    : [...Array(wears.length - 1).fill('hoe'), '@b1'];
  const packCounts = toolboxFirst
    ? [0, ...Array(wears.length - 1).fill(1)]
    : [...Array(wears.length - 1).fill(1), 0];
  const prefs = normalizePrefs({
    bags: [{ key: 'b1', cls: 'bag_toolbox_red' }],
    place: { pack: packSlots, b1: ['hoe'] },
    n: { pack: packCounts, b1: [1] },
  });
  const kept = normalizeKept({
    cls: keepClass ? ['hoe'] : [],
    bags: keepBag ? { b1: 'bag_toolbox_red' } : {},
  });

  const receiptsApplied = new Set();
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv,
    toolState,
    pc: { currants: 5000, imaginationUpgrades: [] },
    setData() {},
    save() {},
    updateHud() {},
    refreshPack() {},
    pushActivity() {},
    playSound() {},
    toast() {},
    query(name, ...args) {
      if (name === 'ledgerReceipt') {
        const op = args[0];
        if (receiptsApplied.has(op)) return false;
        receiptsApplied.add(op);
        return true;
      }
      if (typeof bagsFeature[name] === 'function') return bagsFeature[name](...args);
      return null;
    },
  };
  bagsFeature.restore({ v: 1, prefs, rock: {}, open: '', migrated: true, starter: 'none', kept }, engine);
  bagsFeature.init(engine);
  const layout = bagsFeature.packLayout(engine);
  return { engine, inv, toolState, layout };
}

describe('#2306 pure keptFreeCopies and filterUnkeptPicks', () => {
  const opts = { catalog: ITEM_CATALOG };

  it('keptFreeCopies returns only unit ranks outside kept bags, and [] when class-kept', () => {
    const inv = { bag_toolbox_red: 1, hoe: 2 };
    const prefsA = normalizePrefs({
      bags: [{ key: 'b1', cls: 'bag_toolbox_red' }],
      place: { pack: ['@b1', 'hoe'], b1: ['hoe'] },
      n: { pack: [0, 1], b1: [1] },
    });
    const layoutA = layoutPack(inv, prefsA, opts);
    const keptBag = normalizeKept({ bags: { b1: 'bag_toolbox_red' } });

    assert.deepEqual(keptFreeCopies(keptBag, layoutA, inv, 'hoe'), [1]);
    assert.deepEqual(keptFreeCopies(normalizeKept(null), layoutA, inv, 'hoe'), [0, 1]);
    assert.deepEqual(keptFreeCopies(normalizeKept({ cls: ['hoe'] }), layoutA, inv, 'hoe'), []);
    // keptFree without copy/copies stays 0 for copy-tracked classes (preserves I881 safety guard)
    assert.equal(keptFree(keptBag, layoutA, inv, 'hoe', { hasCopies: () => true }), 0);

    // Reversed slot order: pack Hoe is rank 0, kept Toolbox Hoe is rank 1.
    const prefsB = normalizePrefs({
      bags: [{ key: 'b1', cls: 'bag_toolbox_red' }],
      place: { pack: ['hoe', '@b1'], b1: ['hoe'] },
      n: { pack: [1, 0], b1: [1] },
    });
    const layoutB = layoutPack(inv, prefsB, opts);
    assert.deepEqual(keptFreeCopies(keptBag, layoutB, inv, 'hoe'), [0]);
  });

  it('filterUnkeptPicks handles different wear, identical wear (both orders), mixed 3-copy groups, and class-kept', () => {
    // 1. Different wear: Hoe #0 (20/50) in kept Toolbox, Hoe #1 (50/50) in pack.
    const invDiff = createInventory({});
    addItem(invDiff, 'hoe', 2);
    const stDiff = bindToolInventory(createToolConditionState(), invDiff);
    setToolRemaining(stDiff, 'hoe', 20, { copy: 0 });
    setToolRemaining(stDiff, 'hoe', 50, { copy: 1 });
    const diffFiltered = filterUnkeptPicks(stDiff, 'hoe', copyPicks(stDiff, 'hoe'), [1]);
    assert.equal(diffFiltered.length, 1);
    assert.deepEqual([diffFiltered[0].copy, diffFiltered[0].copies, diffFiltered[0].count, diffFiltered[0].r], [1, [1], 1, 50]);

    // 2. Identical wear (both 50/50): copyPicks returns null, MUST synthesize explicit unkept pick!
    const invSame = createInventory({});
    addItem(invSame, 'hoe', 2);
    const stSame = bindToolInventory(createToolConditionState(), invSame);
    assert.equal(copyPicks(stSame, 'hoe'), null, 'same-wear copies collapse to null');

    const synthOrderA = filterUnkeptPicks(stSame, 'hoe', null, [1]);
    assert.equal(synthOrderA.length, 1);
    assert.deepEqual([synthOrderA[0].copy, synthOrderA[0].copies, synthOrderA[0].count, synthOrderA[0].r], [1, [1], 1, 50]);

    const synthOrderB = filterUnkeptPicks(stSame, 'hoe', null, [0]);
    assert.equal(synthOrderB.length, 1);
    assert.deepEqual([synthOrderB[0].copy, synthOrderB[0].copies, synthOrderB[0].count, synthOrderB[0].r], [0, [0], 1, 50]);

    // When all copies are unkept, identical wear stays null (no unnecessary synthetic pick).
    assert.equal(filterUnkeptPicks(stSame, 'hoe', null, [0, 1]), null);
    // When all copies are kept (or class-kept), returns [].
    assert.deepEqual(filterUnkeptPicks(stSame, 'hoe', null, []), []);

    // 3. Mixed 3 Hoes: #0 (50/50, kept), #1 (50/50, pack), #2 (20/50, pack).
    const inv3 = createInventory({});
    addItem(inv3, 'hoe', 3);
    const st3 = bindToolInventory(createToolConditionState(), inv3);
    setToolRemaining(st3, 'hoe', 20, { copy: 2 });
    const mixed = filterUnkeptPicks(st3, 'hoe', copyPicks(st3, 'hoe'), [1, 2]);
    assert.deepEqual(mixed.map((p) => [p.copy, p.copies, p.count, p.r]), [[1, [1], 1, 50], [2, [2], 1, 20]]);
  });
});

describe('#2306 Auctions end-to-end with kept Toolbox + unkept pack Hoe', () => {
  const body = fakeEl('body');
  let auctionsFeature;
  let session;
  let listedPayloads = [];
  let trade;
  let liveEngine;

  before(async () => {
    globalThis.document = {
      baseURI: 'http://groddle.test/play/online/',
      createElement: fakeEl,
      createTextNode: (t) => ({ textContent: String(t) }),
      head: fakeEl('head'),
      body,
      documentElement: fakeEl('html'),
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
    };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'n' };
    trade = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/trade-items.json'), 'utf8'));
    let opSeq = 0;
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url);
      let out;
      if (u.includes('trade-items.json')) out = trade;
      else if (u.includes('auctions/mine')) {
        out = { active: [], ended: [], deliveries: [], receipts: [], listable: { hoe: { n: countItem(liveEngine?.inv || {}, 'hoe'), v: 60 } }, rules: {}, now: Date.now() };
      } else if (String(init.method || 'GET').toUpperCase() === 'POST' && /\/auctions(?:\?|$)/.test(u)) {
        const payload = JSON.parse(init.body || '{}');
        listedPayloads.push(payload);
        opSeq += 1;
        out = {
          status: 'listed',
          receipt: { op: `auc-${String(opSeq).padStart(16, '0')}-l`, gave: { items: [{ c: payload.c, n: payload.n }], currants: 1 }, got: { items: [], currants: 0 } },
        };
      } else {
        out = { auctions: [], total: 0, page: 1, per: 20 };
      }
      return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    ({ auctionsFeature } = await import('../public/js/features/auctions-feature.js?v=802cc7ab'));
  });

  async function mountAuctions(engine) {
    liveEngine = engine;
    listedPayloads = [];
    if (!session) {
      auctionsFeature.init(engine);
      auctionsFeature.onTick(16, Date.now(), engine);
      session = globalThis.groddleAuctions;
      for (let i = 0; i < 50 && !session.table; i += 1) await new Promise((r) => setTimeout(r, 5));
    }
    await session.sync();
  }

  it('different wear: sellables, packVerbs, renderPost, and post auction only the unkept pack Hoe and protect the kept Toolbox Hoe', async () => {
    const { engine, inv, toolState } = setupBagsEngine({ toolboxFirst: true, wears: [20, 50], keepBag: true });
    await mountAuctions(engine);

    assert.deepEqual(keptCopies('hoe'), [1]);
    assert.deepEqual(session.sellables().map((s) => [s.c, s.have]), [['hoe', 1]]);

    // packVerbs honors opts.copy: enabled on pack Hoe #1, disabled on Toolbox Hoe #0.
    const verbPack = auctionsFeature.packVerbs('hoe', engine, { copy: 1 }).find((v) => v.id === 'auctions_sell');
    const verbBox = auctionsFeature.packVerbs('hoe', engine, { copy: 0 }).find((v) => v.id === 'auctions_sell');
    assert.equal(verbPack.enabled, true);
    assert.equal(verbPack.reason, '');
    assert.equal(verbBox.enabled, false);
    assert.equal(verbBox.reason, KEPT_TEXT.whyIn);

    // Opening Sell on the pack Hoe shows only copy #1 (50/50) and NOT copy #0 (20/50).
    auctionsFeature.runPackVerb('hoe', 'auctions_sell', engine, { copy: 1 });
    await new Promise((r) => setTimeout(r, 20));
    const tiles = withAttr(body, 'data-auctions-pick');
    assert.equal(tiles.length, 1);
    assert.equal(tiles[0].getAttribute('data-auctions-copy'), '1');

    // Post the auction: removes pack Hoe #1 (50/50), keeps Toolbox Hoe #0 (20/50) safely inside b1.
    const postBtn = withAttr(body, 'data-auctions-post')[0];
    assert.ok(postBtn, 'Post auction button rendered');
    postBtn.click();
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(listedPayloads.length, 1);
    assert.equal(listedPayloads[0].c, 'hoe');
    assert.equal(listedPayloads[0].n, 1);
    assert.equal(listedPayloads[0].r, 50, 'posted the unkept 50/50 Hoe');
    assert.equal(countItem(inv, 'hoe'), 1);
    assert.deepEqual(toolCopies(toolState, 'hoe').map((x) => x.remaining), [20], 'kept Toolbox Hoe kept its 20/50 wear');
    const after = bagsFeature.packLayout(engine);
    assert.equal(after.bags.b1.slots.filter((s) => s.cls === 'hoe').length, 1, 'kept Toolbox still holds its Hoe');
    assert.equal(after.pack.slots.filter((s) => s.cls === 'hoe').length, 0, 'pack Hoe slot emptied');
  });

  it('identical wear (reversed slot order: pack Hoe #0, kept Toolbox Hoe #1): posting removes pack Hoe #0 and leaves kept Toolbox Hoe intact', async () => {
    // Re-create a fresh auctions session bound to this engine (reversed order, identical 50/50 wear).
    const freshMod = await import('../public/js/features/auctions-feature.js?fresh=samewear2306');
    const { engine, inv, toolState } = setupBagsEngine({ toolboxFirst: false, wears: [50, 50], keepBag: true });
    liveEngine = engine;
    listedPayloads = [];
    freshMod.auctionsFeature.init(engine);
    freshMod.auctionsFeature.onTick(16, Date.now(), engine);
    const s2 = globalThis.groddleAuctions;
    for (let i = 0; i < 50 && !s2.table; i += 1) await new Promise((r) => setTimeout(r, 5));
    await s2.sync();

    assert.deepEqual(keptCopies('hoe'), [0], 'pack Hoe is rank 0, kept Toolbox Hoe is rank 1');
    assert.equal(copyPicks(toolState, 'hoe'), null, 'both Hoes have identical wear');
    assert.deepEqual(s2.sellables().map((s) => [s.c, s.have]), [['hoe', 1]]);

    // Open Sell tab on class alone (no copy passed) — MUST synthesize pick for unkept rank 0!
    s2.openWindow({ tab: 'post', c: 'hoe' });
    await new Promise((r) => setTimeout(r, 20));
    const postBtns = withAttr(body, 'data-auctions-post');
    const postBtn = postBtns[postBtns.length - 1];
    assert.ok(postBtn, 'Post auction button rendered');
    postBtn.click();
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(listedPayloads.length, 1);
    assert.equal(listedPayloads[0].c, 'hoe');
    assert.equal(listedPayloads[0].r, 50);
    assert.equal(countItem(inv, 'hoe'), 1);
    const after = bagsFeature.packLayout(engine);
    assert.equal(after.bags.b1.slots.filter((s) => s.cls === 'hoe').length, 1, 'kept Toolbox Hoe #1 stayed untouched!');
    assert.equal(after.pack.slots.filter((s) => s.cls === 'hoe').length, 0, 'pack Hoe #0 was the one removed');
  });

  it('class-level Keep this on hoe still blocks all copies in sellables and packVerbs', async () => {
    const freshMod = await import('../public/js/features/auctions-feature.js?fresh=classkept2306');
    const { engine } = setupBagsEngine({ toolboxFirst: true, wears: [20, 50], keepBag: false, keepClass: true });
    liveEngine = engine;
    freshMod.auctionsFeature.init(engine);
    freshMod.auctionsFeature.onTick(16, Date.now(), engine);
    const s3 = globalThis.groddleAuctions;
    for (let i = 0; i < 50 && !s3.table; i += 1) await new Promise((r) => setTimeout(r, 5));
    await s3.sync();

    assert.deepEqual(keptCopies('hoe'), []);
    assert.deepEqual(s3.sellables(), []);
    const verb = freshMod.auctionsFeature.packVerbs('hoe', engine, { copy: 1 }).find((v) => v.id === 'auctions_sell');
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, KEPT_TEXT.why);
    // Austin 2027-01-01: with two of them the row says it means both.
    const row = () => bagsFeature.packVerbs('hoe', engine).find((v) => v.id === 'bags_keep');
    assert.equal(row().label, 'Keep all Hoes');
    engine.inv.hoe = 1;
    assert.equal(row().label, 'Keep this');
  });
});

describe('#2306 sibling pickers: Vendor, Shrine, Mail, Butler, Gifts, Trade', () => {
  it('Vendor & Shrine: mostWornToolCopy({ only }) skips a more-worn kept Toolbox copy, and keptGives counts unkept copies', () => {
    const { inv, toolState } = setupBagsEngine({ toolboxFirst: true, wears: [10, 45], keepBag: true });
    // Hoe #0 (10/50) is MORE worn, but sits inside the kept Toolbox; Hoe #1 (45/50) is in pack.
    assert.equal(mostWornToolCopy(toolState, 'hoe'), 0, 'unfiltered picks most worn (rank 0)');
    assert.equal(mostWornToolCopy(toolState, 'hoe', { only: keptCopies('hoe') }), 1, 'filtered skips kept Toolbox copy');
    assert.equal(keptGives(inv, { hoe: keptCopies('hoe') }).hoe, 1, 'shrine/keptGives allows the 1 unkept Hoe');

    // Class-kept blocks both.
    const { inv: invKept, toolState: stKept } = setupBagsEngine({ toolboxFirst: true, wears: [10, 45], keepBag: false, keepClass: true });
    assert.equal(mostWornToolCopy(stKept, 'hoe', { only: keptCopies('hoe') }), null);
    assert.equal(keptGives(invKept, { hoe: keptCopies('hoe') }).hoe, 0);
  });

  it('MP Mail Attach (player-mail-feature) offers only the unkept Hoe for both different wear and identical wear', async () => {
    const { playerMailFeature } = await import('../public/js/features/player-mail-feature.js?fresh=mail2306');
    for (const wears of [[20, 50], [50, 50]]) {
      const { engine, inv, toolState } = setupBagsEngine({ toolboxFirst: false, wears, keepBag: true });
      playerMailFeature.init(engine);
      const compose = playerMailFeature.mailCompose(engine);
      const slots = [{ classTsid: 'hoe', count: 2, label: 'Hoe', icon: '' }];
      const picks = compose.attachable(slots);
      assert.equal(picks.length, 1, `wears=${wears}: only 1 unkept pick offered`);
      assert.equal(picks[0].copy, 0, 'pack Hoe is rank 0');
      assert.deepEqual(picks[0].copies, [0]);
      assert.equal(keptWhy('hoe', { n: 1, copies: picks[0].copies }), '', 'send guard accepts the unkept copy');
      // Verify markLeaving + takeCopies removes ONLY pack Hoe #0 and protects kept Toolbox Hoe #1.
      assert.equal(markLeaving(engine, 'hoe', picks[0], 1), 1);
      assert.deepEqual(takeCopies(toolState, 'hoe', picks[0], 1), [0]);
      removeItem(inv, 'hoe', 1);
      const after = bagsFeature.packLayout(engine);
      assert.equal(after.bags.b1.slots.filter((s) => s.cls === 'hoe').length, 1);
      assert.equal(after.pack.slots.filter((s) => s.cls === 'hoe').length, 0);
    }

    // Class-kept 'hoe' produces 0 attachable picks.
    const { engine: engKept } = setupBagsEngine({ toolboxFirst: true, wears: [20, 50], keepBag: false, keepClass: true });
    const composeKept = playerMailFeature.mailCompose(engKept);
    assert.deepEqual(composeKept.attachable([{ classTsid: 'hoe', count: 2, label: 'Hoe', icon: '' }]), []);
  });

  it('packPicks({ unkept: true }) and unkeptCopyPicks protect kept Toolbox copies across Butler, Gifts, Trade, and game.js', () => {
    // Live check with bagsFeature: identical wear + reversed order
    const { engine, inv, toolState } = setupBagsEngine({ toolboxFirst: false, wears: [50, 50], keepBag: true });
    const items = packPicks(toolState, [{ c: 'hoe', label: 'Hoe', count: 2, max: 2 }], { unkept: true });
    assert.equal(items.length, 1);
    assert.deepEqual([items[0].copy, items[0].copies, items[0].count, items[0].max], [0, [0], 1, 1]);
    assert.deepEqual(unkeptCopyPicks(toolState, 'hoe').map((p) => p.copies), [[0]]);

    // Removing via items[0] empties pack slot 0 and keeps Toolbox b1 intact.
    markLeaving(engine, 'hoe', items[0], 1);
    takeCopies(toolState, 'hoe', items[0], 1);
    removeItem(inv, 'hoe', 1);
    assert.equal(bagsFeature.packLayout(engine).bags.b1.slots.filter((s) => s.cls === 'hoe').length, 1);

    // Wiring checks in sibling pickers
    const read = (rel) => readFileSync(join(GAME_DIR, 'public', rel), 'utf8');
    const game = read('game.js');
    assert.match(game, /mostWornToolCopy\(toolState, classTsid, free \? \{ only: free \} : undefined\)/);
    assert.match(game, /const shrineCopies = \(\) =>/);
    assert.match(game, /TOOL_WEAR\[slot\.classTsid\] \? \(keptCopies\(slot\.classTsid\)\?\.length \?\? keptLeaves\(slot\.classTsid\)\) > 0/);
    assert.match(read('js/features/butler-feature.js'), /keptCopies\(s\.classTsid\)/);
    assert.match(read('js/features/butler-feature.js'), /\{ unkept: true \}/);
    assert.match(read('js/features/neighbours-mp-feature.js'), /filterUnkeptPicks\(engine\.toolState, c, copyPicks\(engine\.toolState, c\), keptCopies\(c\)\)/);
    assert.match(read('js/features/gifts-feature.js'), /filterUnkeptPicks\(engine\.toolState, c, picks, keptCopies\(c\)\)/);
    assert.match(read('js/features/trade-feature.js'), /const freeCopies = TOOL_CONDITION_CATALOG\[c\] \? keptCopies\(c\) : null/);
    assert.match(read('js/features/trade-feature.js'), /const free = keptCopies\(c\);/);
  });
});
