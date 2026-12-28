/**
 * Snaps linked on the website's own pages (Austin 2026-12-27: "can we add a visual embed on the boards, similar to we
 * have in live chat?"): the card in the site's chat asks the site's root (it asked /chat/wp-json/ and never got its
 * picture), the site's stylesheet draws it, and a board post shows its Snaps' whole pictures (js/snap-links.js siteBase,
 * appendPostSnaps; groddle-afternoon-site community/community.js, community.css). What a card may show is
 * SnapCards.php's rule, as in the game. The DOM half runs in Chrome.
 * Run: node --test tests/post-snaps.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardsUrl, siteBase } from '../public/js/snap-links.js?v=c4348ddc';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const loc = { origin: 'https://groddleafternoon.com', href: 'https://groddleafternoon.com/chat/bugs/12-x/' };

describe('where the cards are asked', () => {
  it('a page of the site asks its root; the game asks where its <base> says', () => {
    const page = siteBase({ baseURI: loc.href, querySelector: () => null }, loc);
    assert.equal(cardsUrl(['ada/7'], page), 'https://groddleafternoon.com/wp-json/groddle/v1/snaps/cards?s=ada%2F7');
    assert.equal(siteBase({ baseURI: 'https://x.example/sub/', querySelector: () => ({}) }, { ...loc }), 'https://x.example/sub/');
    assert.equal(siteBase({ baseURI: 'https://x.example/play/' }, undefined), 'https://x.example/play/');
  });
});

describe('a page of the site in Chrome', { skip: skipWithoutSite || (!chromium && 'no Playwright') }, () => {
  const h = { asked: [] };
  const link = (id, words = '') => `<a class="chat-link" data-chat-link="home" href="${h.at}/players/ada/snaps/${id}/" rel="ugc">${words || `${h.at}/players/ada/snaps/${id}/`}</a>`;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
    h.at = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ label: 'post-snaps', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 900, height: 900 } });
    await h.ctx.route('**/chat/bugs/1-x/', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>${readFileSync(sitePath('community/community.css'), 'utf8')}</style><body class="community-page"><main data-community class="cx"></main>` }));
    await h.ctx.route('**/wp-json/groddle/v1/snaps/cards*', (r) => {
      const u = new URL(r.request().url());
      h.asked.push(u.pathname);
      const cards = Object.fromEntries(u.searchParams.get('s').split(',').map((k) => [k, k === 'ada/9' ? null : { caption: 'A rube', line: 'Groddle', owner: { name: 'Ada' }, small: '/players/3/snaps/7/small', picture: '/players/3/snaps/7/picture', page: '/players/ada/snaps/7/', width: 800, height: 400, shown: true }]));
      return r.fulfill({ json: { cards } });
    });
    await h.ctx.route('**/players/3/snaps/7/*', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="teal"/></svg>' }));
    h.page = await h.ctx.newPage();
    await h.page.goto(`${h.at}/chat/bugs/1-x/`);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const draw = (body) => h.page.evaluate(async (html) => {
    const m = await import('/js/chat-links.js');
    const main = document.querySelector('main');
    main.innerHTML = `<div class="cpost-body" data-post-body>${html}</div>`;
    const made = m.appendPostSnaps(main);
    for (let i = 0; i < 60 && main.querySelector('[data-snap-state="loading"]'); i += 1) await new Promise((r) => setTimeout(r, 50));
    const again = m.appendPostSnaps(main);
    const box = main.querySelector('[data-post-body]');
    return { made, again, parts: [...box.children].map((x) => (x.matches('[data-snap-card]') ? `card ${x.dataset.snapCard} ${x.dataset.snapState}` : `${x.tagName} ${x.textContent}`)), pics: [...box.querySelectorAll('img')].map((i) => i.getAttribute('src')), brs: box.querySelectorAll('br').length };
  }, body);

  it('a post shows the whole picture where the address was; words around it and links with words stay', async () => {
    assert.deepEqual(await draw(`<p>Look<br>${link(7)}<br>nice</p><p>${link(8)}</p>`), { made: 2, again: 0, parts: ['P Looknice', 'card ada/7 ready', 'card ada/8 ready'], pics: ['/players/3/snaps/7/picture', '/players/3/snaps/7/picture'], brs: 1 });
    assert.deepEqual((await draw(`<p>See ${link(7, 'my rube')} now</p>`)).parts, ['P See my rube now', 'card ada/7 ready']);
    assert.deepEqual(new Set(h.asked), new Set(['/wp-json/groddle/v1/snaps/cards']));
  });

  it('a click on the picture opens it over the page in the game\'s viewer; Escape and Back close it, and the page stays', async () => {
    await draw(`<p>${link(7)}</p><p>${link(8)}</p>`);
    await h.page.evaluate(async () => {
      const [links, v] = await Promise.all([import('/js/chat-links.js'), import('/js/features/chat-snaps-feature.js')]);
      if (!globalThis.__wired) links.bindChatLinks(document.querySelector('main'));
      globalThis.__wired = true;
      v.chatSnapsFeature.init(null);
    });
    const at = h.page.url();
    const pages = h.ctx.pages().length;
    await h.page.click('[data-snap-card="ada/7"]');
    const box = await h.page.locator('[data-chat-snap-viewer]').evaluate((n) => { const b = n.getBoundingClientRect(); const i = n.querySelector('img').getBoundingClientRect(); return { all: b.width === innerWidth && b.height === innerHeight, fits: i.width > 300 && i.right <= innerWidth && i.bottom <= innerHeight, count: n.dataset.count, pos: getComputedStyle(n).position, focus: n.contains(document.activeElement) }; });
    assert.deepEqual(box, { all: true, fits: true, count: '2', pos: 'fixed', focus: true });
    await h.page.keyboard.press('ArrowRight');
    assert.equal(await h.page.locator('[data-chat-snap-viewer]').getAttribute('data-key'), 'ada/8');
    await h.page.keyboard.press('Escape');
    assert.equal(await h.page.locator('[data-chat-snap-viewer]').count(), 0);
    await h.page.waitForFunction(() => !history.state?.chatSnapViewer);
    await h.page.click('[data-snap-card="ada/8"]');
    await h.page.goBack();
    await h.page.waitForFunction(() => !document.querySelector('[data-chat-snap-viewer]'));
    assert.equal(h.page.url(), at);
    assert.equal(h.ctx.pages().length, pages, 'no new tab');
  });

  it('the site wires it: the viewer is loaded by its content key, and Back to the same address draws nothing', () => {
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /'\/js\/features\/chat-snaps-feature\.js',/);
    assert.match(readFileSync(sitePath('community/community.js'), 'utf8'), /import\('\/js\/features\/chat-snaps-feature\.js'\)\.then\(\(v\) => v\.chatSnapsFeature\.init\(null\)\)/);
    assert.match(readFileSync(sitePath('community/chat-nav.js'), 'utf8'), /if \(here && to\.path \+ to\.hash === here\.path \+ here\.hash\) return;/);
  });

  it('a Snap the reader may not see has no picture; quotes and code keep links; four a post, each once', async () => {
    const gone = await draw(`<p>${link(9)}</p>`);
    assert.deepEqual([gone.parts, gone.pics], [['card ada/9 gone'], []]);
    assert.equal((await draw(`<blockquote>${link(7)}</blockquote><pre><code>${link(7)}</code></pre>`)).made, 0);
    const many = await draw(`<p>${[11, 11, 12, 13, 14, 15].map((n) => link(n)).join('<br>')}</p>`);
    assert.equal(many.made, 4);
    assert.match(many.parts[0], /^P .*snaps\/15\/$/, 'the fifth stays a link');
  });

  it("a chat line's card is a small picture beside its words, as wide as the game's, not words run together", async () => {
    const r = await h.page.evaluate(async (href) => {
      const m = await import('/js/chat-links.js');
      const line = document.createElement('div');
      document.querySelector('main').replaceChildren(line);
      m.appendLinkedText(line, `careful with the rube ${href}`, { doc: document });
      const card = line.querySelector('[data-snap-card]');
      for (let i = 0; i < 60 && card.dataset.snapState === 'loading'; i += 1) await new Promise((x) => setTimeout(x, 50));
      const c = card.getBoundingClientRect();
      return { words: line.firstChild.textContent, state: card.dataset.snapState, display: getComputedStyle(card).display, w: Math.round(c.width), pic: Math.round(card.querySelector('img').getBoundingClientRect().width), src: card.querySelector('img').getAttribute('src') };
    }, `${h.at}/players/ada/snaps/7/`);
    assert.deepEqual(r, { words: 'careful with the rube', state: 'ready', display: 'flex', w: 300, pic: 104, src: '/players/3/snaps/7/small' });
  });
});
