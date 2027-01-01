/**
 * #1172: to compare a player's upgrades with the Encyclopedia,
 *  - the Encyclopedia's Imagination list has a status filter beside Kind (All / In Groddle / Not in
 *    Groddle, with true counts), drawn without JavaScript like Kind and filtering with it;
 *  - in game, Your upgrades has a sort (ours: Glitch's had none): "Newest first", the list's own order,
 *    or "A to Z", kept while the window is open like the search and kind (report 135), and the search
 *    and kind still apply.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OWNED_SORTS, filterOwnedUpgrades } from '../public/js/imagination.js?v=e6e123db';
import { STATUS } from '../tools/encyclopedia/parts.mjs';

const root = join(import.meta.dirname, '..');
const page = readFileSync(join(root, 'public/encyclopedia/imagination/index.html'), 'utf8');
const feature = readFileSync(join(root, 'public/js/features/imagination-feature.js'), 'utf8');

describe('#1172: the Encyclopedia\'s Imagination list filters by status', () => {
  // A card says its status only when it is not simply In the remake (I1633), which is 'source'.
  const tiles = [...page.matchAll(/<li data-name="[^"]*"([^>]*)>(.*?)<\/a><\/li>/g)].map((m) => ({ attrs: m[1], status: /<span class="cat-st st-([a-z_]+)">/.exec(m[2])?.[1] || 'source' }));
  const select = /<label><span>Status<\/span>\s*<select id="here" data-here>([\s\S]*?)<\/select>/.exec(page)?.[1] || '';
  const option = (value) => new RegExp(`<option value="${value}"[^>]*>([^<]*)</option>`).exec(select)?.[1];

  it('has a Status filter beside Kind, with All, In Groddle and Not in Groddle and their true counts', () => {
    assert.ok(select, 'no Status select');
    assert.ok(tiles.length > 250, `${tiles.length} cards`);
    const inCount = tiles.filter((t) => STATUS[t.status].inRemake).length;
    assert.equal(option(''), `All (${tiles.length})`);
    assert.equal(option('yes'), `In Groddle (${inCount})`);
    assert.equal(option('no'), `Not in Groddle (${tiles.length - inCount})`);
    assert.match(page, new RegExp(`<strong>${inCount}</strong> of ${tiles.length} are in the remake`));
    assert.match(page, /<span>Kind<\/span>[\s\S]*?<\/select>\s*<\/label>\s*<label><span>Status<\/span>/, 'Status sits beside Kind');
  });

  it('marks each card In Groddle or not, as its pill says, and the options wear the pills\' colours', () => {
    for (const t of tiles) assert.match(t.attrs, new RegExp(`data-here="${STATUS[t.status].inRemake ? 'yes' : 'no'}"`), t.status);
    assert.match(select, /<option value="yes" data-dot="source">/);
    assert.match(select, /<option value="no" data-dot="missing">/);
  });
});

describe('#1172: Your upgrades sorts newest first or A to Z', () => {
  // Newest first, as ownedUpgradeList gives them.
  const rows = [
    { id: 'c', name: 'Twinsies', desc: 'More energy from food', kind: 'Rewards and prices' },
    { id: 'a', name: 'Walk Speed I', desc: 'Walk a bit faster', kind: 'Moving and jumping' },
    { id: 'b', name: 'Energy Tank +60', desc: 'More to spend', kind: 'Stats and handy extras' },
    { id: 'd', name: 'anywhere energy', desc: 'Energy on the go', kind: 'Stats and handy extras' },
  ];
  const ids = (opts) => filterOwnedUpgrades(rows, opts).map((r) => r.id);

  it('offers Newest first and A to Z', () => {
    assert.deepEqual(Object.values(OWNED_SORTS), ['Newest first', 'A to Z']);
    assert.equal(Object.keys(OWNED_SORTS)[0], 'newest');
  });

  it('flips to alphabetical and back', () => {
    assert.deepEqual(ids({}), ['c', 'a', 'b', 'd']);
    assert.deepEqual(ids({ sort: 'az' }), ['d', 'b', 'c', 'a']);
    assert.deepEqual(ids({ sort: 'newest' }), ['c', 'a', 'b', 'd']);
    assert.deepEqual(rows.map((r) => r.id), ['c', 'a', 'b', 'd'], 'the list itself is left as it was');
  });

  it('keeps the search and the kind', () => {
    assert.deepEqual(ids({ query: 'energy', sort: 'az' }), ['d', 'b', 'c']);
    assert.deepEqual(ids({ kind: 'Stats and handy extras', sort: 'az' }), ['d', 'b']);
    assert.deepEqual(ids({ query: 'energy', kind: 'Stats and handy extras', sort: 'newest' }), ['b', 'd']);
  });

  it('is in the search and kind bar, kept while the window is open and back to newest when it closes', () => {
    assert.match(feature, /el\('select', \{ class: 'img-owned-sort', 'aria-label': 'Sort', dataset: \{ imgOwned: 'sort' \} \}\)/);
    assert.match(feature, /bar\.append\(search, kinds, sorts\)/);
    assert.match(feature, /filterOwnedUpgrades\(list, \{ query: ownedQuery, kind: ownedKind, sort: ownedSort \}\)/);
    const close = /function closePanel\(\) \{([\s\S]*?)\n\}/.exec(feature)[1];
    assert.match(close, /ownedSort = 'newest';/);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1172: the status filter in a browser', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'imagination-filter-sort-1172', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('"Not in Groddle" leaves the cards not in the remake, with Kind and the address', async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const base = `http://127.0.0.1:${h.server.address().port}/encyclopedia/imagination/`;
    await page.goto(base, { waitUntil: 'load' });
    const seen = () => page.evaluate(() => ({
      shown: [...document.querySelectorAll('li[data-name]')].filter((li) => !li.hidden && li.offsetParent).map((li) => li.dataset.here),
      count: document.getElementById('count').textContent,
      search: location.search,
    }));
    const total = (await seen()).shown.length;
    const out = await page.evaluate(() => document.querySelectorAll('li[data-here="no"]').length);
    // The themed combobox in place of the <select> (items/combobox.js): open it and pick the row.
    await page.locator('.cbx-input').nth(1).click();
    await page.locator('.cbx-list:not([hidden]) li', { hasText: 'Not in Groddle' }).click();
    const no = await seen();
    assert.equal(no.shown.length, out);
    assert.equal(no.shown.length, 6, 'six of the cards are not in Groddle today');
    assert.ok(no.shown.every((x) => x === 'no'));
    assert.equal(no.count, `6 of ${total} imagination upgrades`);
    assert.equal(no.search, '?here=no');
    // From the address, with a kind, as a shared link.
    await page.goto(`${base}?here=yes&g=${encodeURIComponent('Keepable cards')}`, { waitUntil: 'load' });
    const kept = await seen();
    assert.ok(kept.shown.length > 0 && kept.shown.every((x) => x === 'yes'), JSON.stringify(kept));
    await ctx.close();
  });
});
