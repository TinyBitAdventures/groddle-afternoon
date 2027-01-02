/**
 * I958 (Austin 2026-12-30, "smaller"): an item's Encyclopedia page says how many are on auction now and the lowest
 * price for one, and opens the game's Auctions window on it. The site's public count is groddle-afternoon-site
 * src/LedgerAuction.php counts; the page's half is public/encyclopedia/auctions-now.js.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { AUCTIONS_HANDOFF_CHANNEL, auctionable, auctionsLinkFrom, unitPrice } from '../public/js/auctions.js?v=a673f94e';
import { askGame, eachText, load, words } from '../public/encyclopedia/auctions-now.js?v=0286fb82';
import { buildCatalog } from '../tools/catalog/build.mjs';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const read = (f) => readFileSync(join(GAME_DIR, f), 'utf8');
const AT = 1_798_600_000;

describe('the site\'s count (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  before(() => { out = runFixture('profiles/auctions-now-i958.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });
  const items = (a) => JSON.parse(a.body).items;

  it('two numbers an item, running auctions only, and nothing about who sells', () => {
    assert.equal(out.error, undefined);
    assert.deepEqual(items(out.some), { cherry: [2, 2.5], firefly_jar: [1, 85] });
    assert.deepEqual(Object.keys(JSON.parse(out.some.body)), ['at', 'items']);
    assert.doesNotMatch(out.some.body, /seller|slip|Zz/);
  });
  it('an object even with none, so the page never reads a list', () => assert.match(out.none.body, /"items":\{\}/));
  it('counted every few minutes, however often it is asked, and cached by browsers as long', () => {
    assert.deepEqual(items(out.kept), items(out.some));
    assert.match(out.some.cache, /^public, max-age=(300|29\d)$/);
    assert.deepEqual(items(out.later).firefly_jar, [2, 12]);
    assert.deepEqual(items(out.broken).firefly_jar, [2, 12], 'a kept count that does not read is counted again');
  });
});

describe('the page', () => {
  const block = () => {
    const at = { '[data-auctions-n]': {}, '[data-auctions-each]': {}, '.ency-auctions-when': {}, '.ency-auctions-go': {} };
    return { hidden: true, dataset: { auctions: 'firefly_jar', auctionsUrl: '../x' }, querySelector: (s) => at[s], at };
  };
  it('says how many, from what price, and when they were counted', () => {
    const w = (n, each, ago = 240) => words({ at: AT - ago, items: { firefly_jar: [n, each] } }, 'firefly_jar', AT);
    assert.deepEqual(w(3, 85), { count: '3 auctions, from', each: '85 currants each', when: 'Counted 4 minutes ago', go: 'See them in the game' });
    assert.deepEqual(w(1, 1, 5), { count: '1 auction, at', each: '1 currant each', when: 'Counted just now', go: 'See it in the game' });
    assert.equal(w(2, 1234.5, 7300).each, '1,234.5 currants each');
    assert.equal(w(2, 5, 7300).when, 'Counted 2 hours ago');
  });
  it('nothing with none, an old count, or an answer that does not read', () => {
    for (const a of [{ at: AT, items: {} }, { at: AT, items: { firefly_jar: [0, 0] } }, { at: AT - 90000, items: { firefly_jar: [1, 1] } }, { items: { firefly_jar: [1, 1] } }, null, {}]) assert.equal(words(a, 'firefly_jar', AT), null);
    assert.equal(words({ at: AT, items: {} }, 'constructor', AT), null);
  });
  it('prices read as the game\'s Auctions window writes them', () => {
    for (let cost = 1; cost < 400; cost += 7) for (const n of [1, 2, 3, 4, 7, 20, 40, 195, 4000]) assert.equal(eachText(Math.round((cost / n) * 1e4) / 1e4), unitPrice(cost, n), `${cost} for ${n}`);
  });
  it('stays hidden when the site does not answer', async () => {
    globalThis.document = { baseURI: 'https://groddle.test/encyclopedia/items/firefly_jar/' };
    try {
      for (const f of [async () => { throw new Error('offline'); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => { throw new Error('html'); } })]) {
        const el = block();
        assert.equal(await load(el, f), false);
        assert.equal(el.hidden, true);
      }
      const el = block();
      assert.equal(await load(el, async () => ({ ok: true, json: async () => ({ at: AT, items: { firefly_jar: [3, 85] } }) }), () => AT * 1000), true);
      assert.equal(el.hidden, false);
    } finally { delete globalThis.document; }
  });
});

describe('See them in the game', () => {
  it('asks an open game, and starts one when none answers', async () => {
    const game = new BroadcastChannel(AUCTIONS_HANDOFF_CHANNEL);
    const heard = [];
    game.onmessage = ({ data }) => { heard.push(data); if (data.c === 'cherry') game.postMessage({ t: 'auctions_ack', req: data.req }); };
    assert.equal(await askGame('cherry', BroadcastChannel, 2000), true);
    assert.equal(await askGame('onion', BroadcastChannel, 60), false);
    assert.deepEqual(heard.map((m) => [m.t, m.c]), [['auctions_open', 'cherry'], ['auctions_open', 'onion']]);
    game.close();
  });
  it('the link names an item and nothing else', () => {
    assert.equal(auctionsLinkFrom('#auctions=firefly_jar'), 'firefly_jar');
    for (const h of ['', '#im=4', '#auctions=', '#auctions=<b>', '#auctions=a&b=c', `#auctions=${'a'.repeat(65)}`]) assert.equal(auctionsLinkFrom(h), '');
  });
  it('the game opens its window on an item the Auction House lists, never buys', () => {
    const src = read('public/js/features/auctions-feature.js');
    assert.match(src, /openClass = \(c\) => auctionable\(c, table\) && openWindow\(\{ tab: 'browse', c \}\)/);
    assert.match(src, /tick\(now\) \{\n\s+followLink\(\);/);
  });
});

describe('the built pages', () => {
  it('carry the block hidden, on items that can be auctioned only', async () => {
    const { files } = await buildCatalog();
    const table = JSON.parse(read('public/assets/content/trade-items.json'));
    const page = (id) => String(files[Object.keys(files).find((f) => f.endsWith(`/items/${id}/index.html`))] || '');
    const jar = page('firefly_jar');
    assert.match(jar, /Sold by[\s\S]*<div class="ency-auctions" data-auctions="firefly_jar" data-auctions-url="\.\.\/\.\.\/\.\.\/wp-json\/groddle\/v1\/auctions\/now" hidden><h4 class="cat-sub-h">On auction now<\/h4>/);
    assert.match(jar, /href="\.\.\/\.\.\/\.\.\/play\/online\/#auctions=firefly_jar">See them in the game</);
    assert.match(jar, /<script type="module" src="\.\.\/\.\.\/\.\.\/encyclopedia\/auctions-now\.js\?v=/);
    let n = 0;
    for (const [f, html] of Object.entries(files)) {
      const id = /data-auctions="([^"]+)"/.exec(String(html))?.[1];
      if (!id) { assert.doesNotMatch(String(html), /auctions-now\.js/, f); continue; }
      n += 1;
      assert.ok(auctionable(id, table) && f.endsWith(`/items/${id}/index.html`), f);
    }
    assert.ok(n > 500);
    assert.doesNotMatch(page('groddle_gazette'), /data-auctions/);
  });
});
