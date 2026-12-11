/**
 * #1110 (a player, 12-08, Chrome on a PC and an Android phone): in the Auctions window, More (the next page)
 * opened the next page scrolled to its bottom, where the pager was, so each page meant scrolling up and down
 * again. renderBrowse kept the list's scrollTop on every draw. Now a new page, search, type, sort or seller
 * filter opens the list at its top; the same view redrawn (an answer, a buy) keeps its place. Glitch's auctions
 * were web pages, which open at their top. Failed on main 8697a88294b (the scroll was always kept).
 * Run: node --test tests/auction-pager-scroll-1110.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as auctions from '../public/js/features/auctions-feature.js?v=351d469e';

const src = readFileSync(join(import.meta.dirname, '..', 'public/js/features/auctions-feature.js'), 'utf8');

describe('#1110 the Auctions list opens a new page at its top', () => {
  it('browseView changes with the page, the search, the type, the item, the seller and the sort, and nothing else', () => {
    assert.equal(typeof auctions.browseView, 'function', 'auctions-feature.js browseView');
    const f = { q: '', cat: '', c: '', seller: null, sort: 'new', page: 1 };
    const base = auctions.browseView(f, 1);
    assert.equal(auctions.browseView({ ...f }, 1), base, 'the same view drawn again');
    assert.notEqual(auctions.browseView(f, 2), base, 'More');
    for (const change of [{ q: 'cherry' }, { cat: 'food' }, { c: 'cherry' }, { seller: { id: 7, name: 'x' } }, { sort: 'cheap' }]) {
      assert.notEqual(auctions.browseView({ ...f, ...change }, 1), base, JSON.stringify(change));
    }
  });

  it('renderBrowse keeps the scroll only for the view it drew last', () => {
    const body = src.slice(src.indexOf('function renderBrowse('), src.indexOf('async function buy('));
    assert.match(body, /const view = browseView\(filters, results\.page\);\n\s*const keep = view === browseShown \? body\.scrollTop : 0;\n\s*browseShown = view;\n\s*body\.replaceChildren\(\.\.\.nodes\);\n\s*body\.scrollTop = keep;/);
  });
});
