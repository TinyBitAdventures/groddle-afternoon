/**
 * #1841: "bureaucrat" typed in the Encyclopedia's Streets list found nothing and said nothing more.
 * A search the open section has no match for now shows the other sections' pages, grouped, under one
 * plain line (public/encyclopedia/elsewhere.js on the lists, encyclopedia.js on the home page with a
 * section picked, both through search-results.js). A search the section does match stays as it was,
 * and the other sections' index loads only when it is needed.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createIndex, search } from '../public/encyclopedia/search-core.js?v=ec214beb';
import { nothingHere, resultGroups } from '../public/encyclopedia/search-results.js?v=a3fc6354';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public', 'encyclopedia');
const data = JSON.parse(readFileSync(join(dir, 'search.json'), 'utf8'));
const index = createIndex(data.entries, data.sections);

describe('#1841 results of the other sections', () => {
  it('no street is called bureaucrat; People, Stores and Skills answer, each with its link', () => {
    assert.equal(search(index, 'bureaucrat', { section: 'streets' }).hits.length, 0);
    const { hits, fuzzy } = search(index, 'bureaucrat');
    const html = resultGroups(hits, { data, base: '../../', query: 'bureaucrat', fuzzy, limit: 12, more: () => '' });
    assert.deepEqual([...html.matchAll(/<h2>([^<]+) </g)].map((m) => m[1]).slice(0, 4), ['People', 'Animals and creatures', 'Stores', 'Skills']);
    for (const h of ['people/npc_bureaucrat/', 'stores/bureaucratic_hall/']) {
      assert.ok(html.includes(`href="../../encyclopedia/${h}"`), h);
      assert.ok(existsSync(join(dir, h, 'index.html')), h);
    }
  });

  it('one bureaucrat page, in People, and it says where to find them', () => {
    assert.deepEqual(data.entries.filter((e) => e.n === 'Bureaucrat').map((e) => `${e.s}:${e.id}`), ['people:npc_bureaucrat']);
    const page = readFileSync(join(dir, 'people/npc_bureaucrat/index.html'), 'utf8');
    for (const s of ['Chego Chase', 'Gregarious Grange', 'Baeli Bray']) assert.ok(page.includes(s), s);
    assert.match(readFileSync(join(dir, 'people/index.html'), 'utf8'), /data-name="bureaucrat"/);
  });

  it('escapes every text it draws, and cuts a long section short', () => {
    const bad = '<img src=x onerror=alert(1)>"';
    const d = { sections: [{ key: 'x', label: bad }], statuses: { source: bad }, inRemake: [], crops: [bad] };
    const e = { s: 'x', id: 'a', n: bad, st: 'source', ic: bad, cr: 0, h: bad };
    const html = resultGroups([{ e, why: `${bad} hat` }, { e, why: '' }, { e, why: '' }], { data: d, base: '', query: `${bad} hat`, limit: 2, more: (s, l, n) => `${n} more` });
    assert.ok(!/<img src=x/.test(html), html);
    assert.ok(!/style="[^"]*<|href="[^"]*"[^ >]/.test(html), html);
    assert.equal(html.match(/<li>/g).length, 2);
    assert.match(html, /1 more/);
  });

  it('says it in plain words', () => {
    assert.equal(nothingHere('Streets', ' bureaucrat '), 'Nothing in Streets matches “bureaucrat”. Other sections have these:');
    assert.match(nothingHere('Streets', 'zzz', { none: true }), /no other section/);
    assert.match(nothingHere('Streets', 'andra', { own: true }), /come closest/);
    assert.ok(nothingHere('Streets', 'z'.repeat(500)).length < 150);
    for (const o of [{}, { none: true }, { own: true }, { fuzzy: true }]) assert.doesNotMatch(nothingHere('Streets', 'x', o), /[–—]/);
  });
});

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('#1841 in the browser', { skip: !playwright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'encyclopedia-elsewhere-1841', waitMs: 30 * 60_000 });
    h.open = async (path) => {
      const page = await h.chrome.browser.newPage();
      page.data = [];
      page.dialogs = 0;
      page.on('dialog', (d) => { page.dialogs += 1; d.dismiss(); });
      page.on('request', (r) => { if (/search\.json|\/facts/.test(r.url())) page.data.push(new URL(r.url()).pathname.split('/').pop()); });
      await page.goto(`http://127.0.0.1:${h.server.port ?? h.server.address().port}/encyclopedia/${path}`, { waitUntil: 'load' });
      return page;
    };
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });
  const groups = (page, box) => page.$$eval(`${box} h2`, (l) => l.map((x) => x.firstChild.textContent.trim()));

  it('Streets: nothing loads until a search finds no street; then People has the Bureaucrat; a match puts it away', async () => {
    const page = await h.open('streets/');
    await page.fill('#q', 'gregarious');
    await page.waitForFunction(() => /^\d+ of/.test(document.getElementById('count').textContent));
    await page.waitForTimeout(500);
    assert.deepEqual(page.data, []);
    assert.equal(await page.$('#elsewhere'), null);
    await page.fill('#q', 'bureaucrat');
    await page.waitForSelector('#elsewhere:not([hidden]) a[href$="/encyclopedia/people/npc_bureaucrat/"]');
    assert.match(await page.textContent('#elsewhere [role=status]'), /^Nothing in Streets matches “bureaucrat”/);
    assert.ok(!page.data.some((f) => /facts\.json|streets\.json/.test(f)), page.data.join());
    await page.fill('#q', 'gregarious');
    await page.waitForSelector('#elsewhere', { state: 'hidden' });
    await page.fill('#q', '<img src=x onerror=alert(1)> hat');
    await page.waitForFunction(() => /no other section/.test(document.querySelector('#elsewhere [role=status]').textContent));
    assert.equal(await page.$('img[src="x"]'), null);
    assert.equal(page.dialogs, 0);
    await page.close();
  });

  it('a filter that hides the only match is not "nothing in this section"', async () => {
    const page = await h.open('people/?q=bureaucrat&g=Everyone+else');
    await page.waitForFunction(() => /^0 of/.test(document.getElementById('count').textContent));
    await page.waitForTimeout(600);
    assert.equal(await page.$('#elsewhere'), null);
    await page.close();
  });

  it('Items and Foods do the same, in place of their own empty line', async () => {
    for (const [path, own] of [['items/?q=gregarious', '#empty'], ['foods/?q=bureaucrat', '[data-foods-empty]']]) {
      const page = await h.open(path);
      await page.waitForSelector('#elsewhere:not([hidden]) .ency-tile');
      assert.equal(await page.isVisible(own), false, path);
      await page.close();
    }
  });

  it('the home page with Streets picked shows the other sections; with People picked, only People', async () => {
    const page = await h.open('?q=bureaucrat&s=streets');
    await page.waitForFunction(() => /^Nothing in Streets matches “bureaucrat”/.test(document.getElementById('count').textContent));
    assert.ok((await groups(page, '#results')).includes('People'));
    await page.click('#sections [data-s="people"]');
    await page.waitForFunction(() => /^\d+ match/.test(document.getElementById('count').textContent));
    assert.deepEqual(await groups(page, '#results'), ['People']);
    await page.close();
  });
});
