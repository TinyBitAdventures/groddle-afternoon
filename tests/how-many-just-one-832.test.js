/**
 * Report #832: feeding a Piggy, How many opened on the whole stack (80) with no quick way to give one.
 * Feed starts on All since #806, as Glitch put All first (InteractionMenuController.as getCountChoices
 * 1757-1761), but Glitch always offered a one-press "Just One" beside it (InteractionMenu.as 686), and
 * each How many worked out its own start (root R5: eight verbs on the whole stack, others on one, the
 * Rook offer on half, no rule anywhere).
 * Austin's ruling (2026-11-30): every How many that can be more than one offers Just One, and every
 * start comes from one shared rule (js/ui/count-chooser.js COUNT_STARTS / countStart), keeping each
 * verb's start as it was. No default-to-one preference.
 * Run: node --test tests/how-many-just-one-832.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const chooser = await import('../public/js/ui/count-chooser.js?v=2c09f704');
const { pickerMaxCount, piggySnackFood } = await import('../public/js/animals.js?v=c70a5075');

/** Every JS file the game ships (public/, not vendor), as [path, text]. */
function sources() {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (!/vendor|node_modules|assets/.test(name)) walk(p);
      } else if (name.endsWith('.js')) out.push([relative(ROOT, p), readFileSync(p, 'utf8')]);
    }
  };
  walk(join(ROOT, 'public'));
  return out;
}

/** A small DOM: enough HTML (flat tags with attributes) for a chooser's parts, their clicks and keys. */
class El {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    this.kids = [];
    this.on = {};
    this.textContent = '';
    this.value = attrs.value ?? '';
    this.disabled = 'disabled' in attrs;
    this.dataset = {};
    this.ownerDocument = null;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  set className(v) { this.attrs.class = v; }
  set innerHTML(html) {
    this.kids = [];
    for (const m of String(html).matchAll(/<(button|input|output|span|p|div)\b([^>]*)>/g)) {
      const attrs = {};
      for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? '';
      const el = new El(m[1], attrs);
      el.ownerDocument = this.ownerDocument;
      el.parent = this;
      this.kids.push(el);
    }
  }
  matches(sel) {
    const m = /^\[([\w-]+)\]$/.exec(sel) || /^\.([\w-]+)$/.exec(sel);
    if (!m) return false;
    return sel.startsWith('.') ? String(this.attrs.class || '').split(/\s+/).includes(m[1]) : m[1] in this.attrs;
  }
  querySelector(sel) { return this.kids.find((k) => k.matches(sel)) || null; }
  querySelectorAll(sel) { return this.kids.filter((k) => k.matches(sel)); }
  closest() { return null; }
  contains(el) { return el === this || this.kids.includes(el); }
  addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
  fire(type, ev = {}) {
    const e = { target: this, preventDefault() {}, stopPropagation() {}, ...ev };
    for (const fn of this.on[type] || []) fn(e);
    if (this.parent && type === 'keydown') for (const fn of this.parent.on[type] || []) fn(e);
  }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  select() {}
}
function fakeDoc() {
  const doc = { activeElement: null };
  doc.createElement = (tag) => Object.assign(new El(tag), { ownerDocument: doc });
  return doc;
}

describe('#832: one rule for where every How many starts', () => {
  it('the rule keeps each verb\'s start: All where it was All (#806), one where it was one, the Rook offer on half', () => {
    const { countStart, COUNT_STARTS } = chooser;
    assert.deepEqual({ ...COUNT_STARTS }, {
      feed: 'all', feedSnack: 'one', pickup: 'all', takeOut: 'all', storageRemove: 'all', storageDeposit: 'all', auctionSell: 'all',
      drop: 'one', eat: 'one', packVerb: 'one', refuel: 'one', give: 'one', butlerGive: 'one', disperse: 'all', towerAdd: 'one', vendor: 'one', storeBuy: 'one',
      rookOffer: 'half', storageDrop: 'stack',
    });
    assert.deepEqual([[838, 250], [838, 900], [838, 0], [838, undefined]].map(([max, n]) => countStart('storageDrop', max, n)), [250, 838, 1, 1], 'I1415: the dragged stack, of all you carry');
    assert.equal(countStart('feed', 80), 80, 'the player\'s 80 Carrots: Feed opens on All, as Glitch');
    assert.equal(countStart('pickup', 6), 6);
    assert.equal(countStart('drop', 12), 1);
    assert.equal(countStart('vendor', Infinity), 1);
    assert.deepEqual([1, 2, 3, 7, 40, 41, 999].map((n) => countStart('rookOffer', n)), [1, 1, 2, 4, 20, 21, 500]);
    assert.equal(countStart('feed', 0), 1, 'never below one');
    assert.throws(() => countStart('made-up', 5), /no How many rule/, 'a chooser can\'t invent its own start');
  });

  it('no chooser picks its start outside the rule: each asks countStart with its own kind', () => {
    const src = Object.fromEntries(sources());
    const asks = (file, kind) => new RegExp(`countStart\\('${kind}'|kind: '${kind}'`).test(src[file] || '');
    const sites = [
      ['public/game.js', 'feed'], ['public/game.js', 'pickup'], ['public/game.js', 'drop'], ['public/game.js', 'eat'],
      ['public/game.js', 'packVerb'], ['public/game.js', 'vendor'], ['public/js/machine-rooms.js', 'refuel'],
      ['public/js/features/homes-feature.js', 'pickup'], ['public/js/ui/storage-windows.js', 'takeOut'],
      ['public/js/ui/storage-windows.js', 'storeBuy'], ['public/js/features/home-storage-feature.js', 'storageRemove'],
      ['public/js/features/home-storage-feature.js', 'storageDeposit'], ['public/js/features/home-storage-feature.js', 'storageDrop'], ['public/js/features/gifts-feature.js', 'give'],
      ['public/js/features/auctions-feature.js', 'auctionSell'], ['public/js/features/butler-feature.js', 'butlerGive'],
      ['public/js/features/home-tower-feature.js', 'towerAdd'], ['public/js/features/rook-attack-feature.js', 'rookOffer'],
      ['public/js/item-verbs-more.js', 'disperse'],
    ];
    for (const [file, kind] of sites) assert.ok(asks(file, kind), `${file} starts its ${kind} How many by the rule`);
    // Every kind named anywhere is one the rule knows, and every rule is used: one table, nothing beside it.
    const named = new Set();
    for (const [, text] of sources()) for (const m of text.matchAll(/countStart\('(\w+)'|\bkind: '(\w+)'/g)) named.add(m[1] || m[2]);
    for (const kind of Object.keys(chooser.COUNT_STARTS)) assert.ok(named.has(kind), `${kind} is used`);
    // The old private starts are gone.
    const feed = src['public/game.js'].slice(src['public/game.js'].indexOf('function showFeedPickerQty('));
    assert.doesNotMatch(feed.slice(0, feed.indexOf('\n}\n')), /input\.value = String\(max\)|setFeedPickerQty\(max\)/);
    assert.doesNotMatch(src['public/js/ui/count-chooser.js'], /start = max/);
    assert.doesNotMatch(src['public/js/ui/storage-windows.js'], /let n = s\.count;|value \?\? max|let n = 1;/);
    assert.doesNotMatch(src['public/js/features/auctions-feature.js'], /pick = \{ c, n: s\.have/);
    assert.doesNotMatch(src['public/js/features/rook-attack-feature.js'], /offerDefaultCount\(o\.count\)/);
    assert.doesNotMatch(src['public/js/machine-rooms.js'], /start: 1, title: REFUEL_COUNT_TITLE/);
    // Every chooser built on the shared parts names a kind (createCountChooser / openCountDialog take no start).
    for (const [file, text] of sources()) {
      for (const call of text.matchAll(/(?:createCountChooser|openCountDialog)\((?:document, )?\{([\s\S]*?)\n?\s*\}\);?/g)) {
        if (/^export function/.test(text.slice(Math.max(0, call.index - 16), call.index + 1).trim())) continue;
        assert.match(call[1], /\bkind[,:]/, `${file}: a How many names its kind`);
        assert.doesNotMatch(call[1], /\bstart[,:]/, `${file}: no start of its own`);
      }
    }
  });
});

describe('#832: every How many offers Just One', () => {
  it('Just One is a button when the count can be more than one, never for one; its key is J', () => {
    const { justOneMarkup, isJustOneKey } = chooser;
    const b = justOneMarkup({ max: 80, attr: 'data-x-one', key: true });
    assert.match(b, /<button type="button" class="count-pop-one" data-x-one data-count-one aria-keyshortcuts="J">/);
    assert.match(b, /<span class="count-pop-one-small">Just<\/span> <span class="count-pop-one-large">One<\/span>/);
    assert.match(b, /<span class="kcap mp-modern-only" aria-hidden="true">J<\/span>/);
    assert.doesNotMatch(justOneMarkup({ max: 80 }), /kcap/, 'the key cap only where the chooser shows keys');
    assert.equal(justOneMarkup({ max: 1 }), '');
    assert.equal(isJustOneKey({ key: 'j' }), true);
    assert.equal(isJustOneKey({ key: 'J' }), true);
    assert.equal(isJustOneKey({ key: 'j', ctrlKey: true }), false);
    assert.equal(isJustOneKey({ key: 'j', repeat: true }), false);
    assert.equal(isJustOneKey({ key: '1' }), false, 'digits still type the count');
  });

  it('J in a count field does Just One; Enter still does what the field says', () => {
    const { bindCountField } = chooser;
    const input = new El('input', { value: '80' });
    const did = [];
    bindCountField(input, { max: () => 80, set() {}, confirm: (n) => did.push(`ok ${n}`), cancel() {}, one: () => did.push('one') });
    input.fire('keydown', { key: 'j' });
    input.fire('keydown', { key: 'Enter' });
    assert.deepEqual(did, ['one', 'ok 80']);
    const single = new El('input', { value: '1' });
    const none = [];
    bindCountField(single, { max: () => 1, set() {}, confirm() {}, cancel() {}, one: () => none.push('one') });
    single.fire('keydown', { key: 'j' });
    assert.deepEqual(none, [], 'no Just One for a count of one');
  });

  it('a stack\'s Pick up (createCountChooser) opens on its kind\'s start, OK and Enter as before, Just One picks up one', () => {
    const got = [];
    const c = chooser.createCountChooser(fakeDoc(), { title: 'Pick up how many?', max: 80, kind: 'pickup', verb: 'Pick up', hook: 'sc', confirm: (n) => got.push(n), cancel() {} });
    assert.equal(c.count, 80);
    assert.equal(c.panel.querySelector('[data-sc-num]').getAttribute('value'), '80');
    const one = c.panel.querySelector('[data-sc-one]');
    assert.ok(one, 'Just One is there');
    c.panel.querySelector('[data-sc-confirm]').fire('click');
    one.fire('click');
    c.panel.querySelector('[data-sc-num]').fire('keydown', { key: 'J' });
    assert.deepEqual(got, [80, 1, 1]);
    const single = chooser.createCountChooser(fakeDoc(), { title: 't', max: 1, kind: 'pickup', verb: 'Pick up', hook: 'sc', confirm() {}, cancel() {} });
    assert.equal(single.panel.querySelector('[data-sc-one]'), null);
  });

  it('Feed a Piggy 80 Carrots: How many opens on 80 by the rule, and Just One feeds one in one press', () => {
    const game = read('public/game.js');
    const cut = (name) => {
      const at = game.indexOf(`function ${name}(`);
      assert.ok(at >= 0, name);
      let depth = 0;
      for (let i = game.indexOf('{', at + game.slice(at).search(/\)\s*\{/)); i < game.length; i++) {
        if (game[i] === '{') depth++;
        else if (game[i] === '}' && --depth === 0) return game.slice(at, i + 1);
      }
      return '';
    };
    const inv = { carrot: 80 };
    const els = {};
    const fed = [];
    const node = () => ({ hidden: true, textContent: '', value: '', max: '', disabled: false, src: '', setAttribute() {} });
    const sandbox = {
      document: { getElementById: (id) => (els[id] ||= node()) },
      requestAnimationFrame: () => {},
      bindCountField: () => {},
      openCountField: () => {},
      placeFeedPicker: () => {},
      countStart: chooser.countStart,
      piggySnackFood,
      clamp: (n, a, b) => Math.max(a, Math.min(b, n)),
      TOUCH_PHONE: false,
      ITEM_CATALOG: { carrot: { namePlural: 'Carrots' } },
      ITEM_ICONS: {},
      FEED_PICKER_VERB_LABELS: { feed: 'Feed' },
      FEED_PICKER_TITLES: { feed: 'Feed what?' },
      feedPickerVerb: 'feed',
      feedPickerTarget: { classId: 'npc_piggy' },
      feedPickerQtyFood: null,
      app: { canvas: { dataset: {} } },
      pickMax: (target, cls) => pickerMaxCount(target.classId, cls, inv),
      commitFeedPick: (cls, n) => fed.push(`${cls}:${n}`),
    };
    vm.createContext(sandbox);
    vm.runInContext(`${cut('setFeedPickerQty')}\n${cut('showFeedPickerQty')}\n${cut('feedPickerJustOne')}\nshowFeedPickerQty({ classTsid: 'carrot', label: 'Carrot', have: 80 });`, sandbox);
    assert.equal(els['feed-picker-qty-input'].value, '80', 'All first, as #806 and Glitch');
    assert.equal(els['feed-picker-qty-go'].textContent, 'Feed 80');
    assert.equal(els['feed-picker-qty-one'].hidden, false, 'Just One beside it');
    assert.match(els['feed-picker-hint'].textContent, /J just one/);
    vm.runInContext('feedPickerJustOne();', sandbox);
    assert.deepEqual(fed, ['carrot:1']);
    // One Carrot: nothing to choose between.
    inv.carrot = 1;
    vm.runInContext(`showFeedPickerQty({ classTsid: 'carrot', label: 'Carrot', have: 1 });`, sandbox);
    assert.equal(els['feed-picker-qty-one'].hidden, true);
  });

  it('the feed picker\'s Just One is on both play pages, its click, its key and Enter on it feed one', () => {
    for (const page of ['public/play/index.html', 'public/play/online/index.html']) {
      assert.match(read(page), /<button type="button" id="feed-picker-qty-back"[^\n]*\n\s*<button type="button" id="feed-picker-qty-one" class="count-pop-one feed-picker-qty-one" data-count-one aria-keyshortcuts="J" hidden>/, page);
    }
    const game = read('public/game.js');
    assert.match(game, /getElementById\('feed-picker-qty-one'\)\?\.addEventListener\('click', \(\) => feedPickerJustOne\(\)\);/);
    assert.match(game, /if \(most > 1 && isJustOneKey\(e\)\) \{\n\s+e\.preventDefault\(\);\n\s+feedPickerJustOne\(\);/);
    assert.match(game, /else if \(document\.activeElement\?\.id === 'feed-picker-qty-one'\) feedPickerJustOne\(\);/);
  });

  it('every chooser drawn on the shared step row draws Just One and wires it to do the verb with one', () => {
    for (const [file, text] of sources()) {
      if (file.endsWith('count-chooser.js')) continue;
      const steps = (text.match(/countStepMarkup\(\{/g) || []).length;
      if (!steps) continue;
      const ones = (text.match(/justOne(?:Markup\(\{|Button\(document, \{)/g) || []).length;
      assert.ok(ones >= steps, `${file}: ${steps} How many, ${ones} Just One`);
      assert.match(text, /\bone: (?:justOne|\(\) =>)/, `${file}: J in the field is Just One`);
    }
    const game = read('public/game.js');
    // Drop, Eat more, the pack's count verbs and a vendor's Buy and Sell: each its own one-press.
    assert.match(game, /\[data-pack-drop-one\]'\)\?\.addEventListener\('click', \(\) => dropPackItem\(classTsid, 1, \{ float: packDropFloat \}\)\);/);
    assert.match(game, /\[data-pack-count-one\]'\)\?\.addEventListener\('click', \(\) => runCount\(1\)\);/);
    assert.match(game, /\[data-pack-eat-one\]'\)\?\.addEventListener\('click', \(\) => \{\n\s+packEatQty = 1;/);
    assert.match(game, /justOneMarkup\(\{ max: maxQ, attr: 'data-v-one' \}\)/);
    assert.match(game, /\[data-v-one\]'\)\?\.addEventListener\('click', vendorJustOne\);/);
    // The Rook offer, the Tower's Add, the storage windows and the item picker (Give, Auction, Butler).
    assert.match(read('public/js/features/rook-attack-feature.js'), /\[data-rook-count-one\]'\)\?\.addEventListener\('click', \(\) => giveOffering\(engine, target, o, 1\)\);/);
    assert.match(read('public/js/features/home-tower-feature.js'), /\[data-ht-qty-one\]'\)\.addEventListener\('click', justOne\);/);
    assert.equal((read('public/js/ui/storage-windows.js').match(/one\??\.addEventListener\('click', justOne\);/g) || []).length, 3);
    assert.match(read('public/js/ui/item-picker.js'), /const justOne = \(\) => \{ set\(1\); opts\.onConfirm\?\.\(\); \};/);
  });

  it('both skins draw it: Modern an outlined pill beside OK, Classic the client\'s two-line count button after All', () => {
    const css = read('public/style.css');
    assert.match(css, /\[data-ui="modern"\] \.count-pop-one \{/);
    const classic = read('public/css/classic.css');
    // COUNTUI: OK stays last, where the client's picker had its go button (QuantityPickerSpecial.as 149-154).
    assert.match(classic, /:root\[data-ui="classic"\] \.count-pop-one \{ display: inline-flex; flex-direction: column;/);
    assert.match(classic, /:root\[data-ui="classic"\] \.count-pop-one \.count-pop-one-large \{/);
  });
});
