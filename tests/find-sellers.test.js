/**
 * Find Sellers (systems audit 2026-11-29: C-client-ui.md and E-records.md M3): the game's window lists
 * who sells an item from their Storage Display Boxes, as Glitch's ItemSaleUI.as 67-121 drew each box
 * ("<qty> available for <price>₡ each", the owner, a Visit Home Street button that is off with "You are
 * already here!" on that street), pages, says Darn! when nobody sells (GetInfoDialog.as 372), and its
 * Visit opens the same home visit the Buddies window makes (features/neighbours-mp-feature.js
 * visitHome). The pack popover offers it online and explains it is online-only in solo. The site half
 * is tests/find-sellers-site.test.js.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page } from './social-fake-dom.js';
import { FIND_SELLERS_TEXT, alreadyThere, canSeekSellers, matchItems, normalizeSellers, saleLine } from '../public/js/find-sellers.js?v=b1ce8990';
import { createFindSellersWindow } from '../public/js/ui/find-sellers-window.js?v=e15d58fd';

const answer = (over = {}) => normalizeSellers({
  class: 'apple', page: 1, per: 10, total: 3, more: false,
  sellers: [
    { owner: { id: 4, name: 'Cheap Apples' }, you: false, uid: 3000005, floor: 2, qty: 10, price: 3, street: 'TOWER_4_2' },
    { owner: { id: 12, name: 'Bess' }, you: false, uid: 1000001, floor: 0, qty: 1, price: 1250, street: 'TOWER_12_0' },
    { owner: { id: 2, name: 'Me' }, you: true, uid: 1000001, floor: 0, qty: 4, price: 9, street: 'TOWER_2_0' },
  ],
  ...over,
});

describe('Find Sellers: the words and rules (js/find-sellers.js)', () => {
  it('keeps Glitch\'s words where it had them', () => {
    assert.equal(FIND_SELLERS_TEXT.title, 'Find Sellers');
    assert.equal(FIND_SELLERS_TEXT.visit, 'Visit Home Street');
    assert.equal(FIND_SELLERS_TEXT.alreadyHere, 'You are already here!');
    assert.equal(`${FIND_SELLERS_TEXT.noneTitle} ${FIND_SELLERS_TEXT.none} ${FIND_SELLERS_TEXT.noneMore}`, 'Darn! It seems that no one is selling these. Maybe you should jump on this untapped market!');
    for (const v of Object.values(FIND_SELLERS_TEXT)) if (typeof v === 'string') { assert.doesNotMatch(v, /—/); assert.doesNotMatch(v, /Glitch/); }
    assert.equal(FIND_SELLERS_TEXT.at('Bess'), "at Bess' Tower");
  });
  it('the sale line: " each" only for more than one, the price with its commas and sign', () => {
    assert.deepEqual(saleLine(10, 3), { count: '10', price: '3₡', each: true });
    assert.deepEqual(saleLine(1, 1250), { count: '1', price: '1,250₡', each: false });
  });
  it('drops rows that are not a sale, and keeps the rest in the site\'s order', () => {
    const a = normalizeSellers({ class: 'apple', sellers: [{ owner: { id: 3, name: 'A' }, qty: 0, price: 2 }, { owner: { id: 0 }, qty: 2, price: 2 }, { owner: { id: 7, name: '' }, qty: 2, price: 4 }] });
    assert.deepEqual(a.sellers.map((s) => [s.owner.id, s.owner.name, s.floor, s.street]), [[7, 'Someone', 0, 'TOWER_7_0']]);
  });
  it('already there: on that floor of the owner\'s Tower, or your own home street for your own box', () => {
    const [cheap, , mine] = answer().sellers;
    assert.equal(alreadyThere(cheap, { streetTsid: 'MPH_4_T2' }), true);
    assert.equal(alreadyThere(cheap, { streetTsid: 'MPH_4_T1' }), false);
    assert.equal(alreadyThere(cheap, { streetTsid: 'MPH_4' }), false);
    assert.equal(alreadyThere(mine, { home: { inHome: true, room: 'street' } }), true);
    assert.equal(alreadyThere(mine, { home: { inHome: true, room: 'interior' } }), false);
  });
  it('only what a Storage Display Box holds can be looked for, and the search wants 3 letters', () => {
    assert.equal(canSeekSellers('apple'), true);
    assert.equal(canSeekSellers('pick', { tool: true }), false);
    assert.equal(canSeekSellers('furniture_chair', { furniture: true }), false);
    assert.equal(canSeekSellers('bag_bigger', { bag: true }), false);
    const items = [['apple', 'Apple'], ['pineapple', 'Pineapple'], ['cherry', 'Cherry']];
    assert.deepEqual(matchItems('ap', items), []);
    assert.deepEqual(matchItems('app', items).map((h) => h.cls), ['apple', 'pineapple']);
  });
});

describe('Find Sellers: the window lists and opens a visit (js/ui/find-sellers-window.js)', () => {
  let doc;
  let asked;
  let visited;
  let w;
  let where;
  beforeEach(() => {
    ({ doc } = page());
    globalThis.document = doc;
    asked = [];
    visited = [];
    where = { streetTsid: 'LA9QUBPI49J2MOB', home: { inHome: false } };
    w = createFindSellersWindow({
      doc,
      iconFor: (c) => `assets/sprites/icons/${c}.png`,
      labelFor: (c, n) => (n === 1 ? 'Apple' : 'Apples'),
      items: () => [['apple', 'Apple'], ['plum', 'Plum']],
      buddies: () => new Set([12]),
      where: () => where,
      onFind: (cls, p) => asked.push([cls, p]),
      onVisit: (s) => visited.push([s.owner.id, s.floor]),
    });
  });

  it('opens on an item and asks the site for its first page', () => {
    w.open('apple');
    assert.deepEqual(asked, [['apple', 1]]);
    assert.equal(doc.querySelector('[data-find-sellers-shade]').hidden, false);
    assert.equal(doc.querySelector('[data-find-sellers-window]').getAttribute('data-find-sellers-mode'), 'loading');
    assert.equal(doc.querySelector('[data-find-sellers-item]').textContent, 'Apples');
  });

  it('lists each box: count and price, the owner, and a Visit button', () => {
    w.open('apple');
    w.show(answer());
    const rows = doc.body.querySelectorAll('[data-find-sellers-row]');
    assert.deepEqual(rows.map((r) => r.getAttribute('data-find-sellers-row')), ['4:3000005', '12:1000001', '2:1000001']);
    assert.equal(rows[0].querySelector('.fs-cost').textContent, '10 available for 3₡ each');
    assert.equal(rows[1].querySelector('.fs-cost').textContent, '1 available for 1,250₡');
    assert.equal(rows[0].querySelector('.fs-who').textContent, "at Cheap Apples' Tower");
    assert.ok(rows[1].querySelector('.fs-who').classList.contains('is-friend'), 'a buddy\'s name in its own style (ItemSaleUI.as 87)');
    assert.equal(rows[2].querySelector('.fs-who').textContent, 'at your Tower');
    assert.ok(rows.every((r) => r.querySelector('[data-find-sellers-visit]').textContent === 'Visit Home Street'));
  });

  it('Visit Home Street closes the window and opens that owner\'s visit, to the Tower floor the box is on', () => {
    w.open('apple');
    w.show(answer());
    doc.querySelector('[data-find-sellers-visit="4"]').click();
    assert.deepEqual(visited, [[4, 2]]);
    assert.equal(doc.querySelector('[data-find-sellers-shade]').hidden, true);
  });

  it('Visit is off on that floor of the owner\'s Tower, with "You are already here!"', () => {
    where = { streetTsid: 'MPH_4_T2', home: { inHome: false } };
    w.open('apple');
    w.show(answer());
    const b = doc.querySelector('[data-find-sellers-visit="4"]');
    // #904 (R60): off but still tappable, so a tap says why (js/ui/why-off.js).
    assert.equal(b.getAttribute('aria-disabled'), 'true');
    assert.equal(b.title, 'You are already here!');
    b.click();
    assert.deepEqual(visited, []);
  });

  it('pages: More asks for the next page, Back for the one before', () => {
    w.open('apple');
    w.show(answer({ total: 23, more: true }));
    doc.querySelector('[data-find-sellers-page="2"]').click();
    assert.deepEqual(asked, [['apple', 1], ['apple', 2]]);
    w.show(answer({ page: 2, total: 23, more: true }));
    assert.match(doc.querySelector('.fs-pager').textContent, /2 of 3/);
    doc.querySelector('[data-find-sellers-page="1"]').click();
    assert.deepEqual(asked.at(-1), ['apple', 1]);
  });

  it('nobody selling: Darn!', () => {
    w.open('apple');
    w.show(answer({ sellers: [], total: 0 }));
    assert.equal(doc.body.querySelectorAll('[data-find-sellers-row]').length, 0);
    assert.match(doc.querySelector('[data-find-sellers-note="none"]').textContent, /^Darn!It seems that no one is selling these\./);
  });

  it('an answer for another item is not drawn over this one', () => {
    w.open('plum');
    w.show(answer());
    assert.equal(doc.body.querySelectorAll('[data-find-sellers-row]').length, 0);
  });

  it('the search finds another item and opens it', () => {
    w.open('apple');
    const input = doc.querySelector('[data-find-sellers-search]');
    input.value = 'plu';
    input.dispatch('input');
    doc.querySelector('[data-find-sellers-pick="plum"]').click();
    assert.deepEqual(asked.at(-1), ['plum', 1]);
  });
});

describe('Find Sellers: where it is reached (features/find-sellers-feature.js)', () => {
  const src = readFileSync(new URL('../public/js/features/find-sellers-feature.js', import.meta.url), 'utf8');
  it('is a feature', () => {
    assert.match(readFileSync(new URL('../public/js/features/index.js', import.meta.url), 'utf8'), /import \{ findSellersFeature \} from '\.\/find-sellers-feature\.js\?v=[0-9a-f]{8}'; FEATURES\.push\(findSellersFeature\);/);
  });
  it('the pack popover: on online, off in solo with the reason', () => {
    assert.match(src, /return \[\{ id: FIND_SELLERS_VERB, sortGroup: 'look', label: T\.title, enabled: on, reason: on \? '' : T\.solo, tooltip: on \? T\.tip : T\.solo \}\];/);
    assert.match(FIND_SELLERS_TEXT.solo, /online/);
  });
  it('asks the site, and Visit goes through the home visit', () => {
    assert.match(src, /account\.boxSellers\(\{ class: cls, page \}\)/);
    assert.match(src, /engine\.query\?\.\('visitHome', s\.owner\.id, s\.owner\.name, engine, \{ tower: s\.floor \}\)/);
    assert.match(readFileSync(new URL('../public/js/minn-account.js', import.meta.url), 'utf8'), /buddyCall\('Finding sellers', `homes\/sellers\?\$\{q\.toString\(\)\}`\)/);
  });
});
