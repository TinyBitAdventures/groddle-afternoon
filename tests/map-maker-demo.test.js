/**
 * The map maker demo in a real browser (/map-maker/demo/, js/builder/maker-demo.js): the real
 * editor opens its copy of Hechey Track with no site and no account, an edit and its undo work, the
 * controls that would reach an account show the demo's note, and in all of it the page asks for
 * nothing but its own files: every request a spy sees is to the game's own server, none to a site
 * route (wp-json, wp-admin) and none to anywhere else. Nothing reaches the real localStorage. On a
 * phone the page shows a picture and a note and never loads the editor (not even Pixi).
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: node --test tests/map-maker-demo.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { GAME_DIR } from '../tools/repos.mjs';
import { DEMO_WORDS } from '../public/js/builder/maker-demo-api.js?v=7f0f77bf';

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the map maker demo in a browser', { skip: !chromium && 'no playwright' }, () => {
  it('runs the editor on its copy of Hechey Track with no request outside its own files; an edit undoes; a phone gets a picture', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(GAME_DIR, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const seen = {};
    try {
      const chrome = await openBrowser({ label: 'map maker demo', waitMs: 1_500_000 });
      try {
        // —— A computer ——
        const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
        const requests = [];
        ctx.on('request', (r) => requests.push({ method: r.method(), url: r.url() }));
        const tab = await ctx.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e)));
        // The real localStorage, from a plain file of the same origin (no demo running).
        await tab.goto(`${base}/favicon.svg`);
        await tab.evaluate(() => localStorage.setItem('groddle.builder.panels', '"real"'));
        const realBefore = await tab.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
        await tab.goto(`${base}/map-maker/demo/`);
        await tab.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1', null, { timeout: 120_000 });
        await tab.waitForFunction(() => window.groddleBuilderQA?.state().decos > 300, null, { timeout: 60_000 });
        const opened = await tab.evaluate(() => window.groddleBuilderQA.state());

        // An edit: select a deco on the middleground, nudge it right with the arrow key, then undo.
        const id = await tab.evaluate(() => {
          const z = window.groddleBuilderQA.zone();
          return z.streets[0].street.layers.find((l) => l.id === 'middleground').decos.find((d) => /tree/.test(d.sprite)).id;
        });
        const x0 = await tab.evaluate((d) => window.groddleBuilderQA.deco(d).x, id);
        await tab.evaluate((d) => window.groddleBuilderQA.select([d]), id);
        await tab.focus('[data-builder-view]');
        await tab.keyboard.press('Shift+ArrowRight');
        const moved = await tab.evaluate((d) => ({ x: window.groddleBuilderQA.deco(d).x, canUndo: window.groddleBuilderQA.state().canUndo }), id);
        await tab.keyboard.press('Control+z');
        const undone = await tab.evaluate((d) => ({ x: window.groddleBuilderQA.deco(d).x, canRedo: window.groddleBuilderQA.state().canRedo }), id);
        // The demo's client takes the batch, in memory (the session's save), and the status says where it is kept.
        await tab.evaluate(() => window.groddleBuilderQA.flush());
        await tab.waitForTimeout(400);
        const kept = await tab.evaluate(() => ({ status: document.querySelector('[data-builder-status]')?.textContent || '', rev: window.groddleBuilderQA.state().rev }));

        // The deco picker opens and places library art at the view centre.
        await tab.click('[data-builder-picker] > summary');
        await tab.fill('[data-builder-picker-search]', 'bush');
        await tab.waitForSelector('[data-builder-picker-results] button', { timeout: 30_000 });
        const before = await tab.evaluate(() => window.groddleBuilderQA.state().decos);
        await tab.click('[data-builder-picker-results] button');
        await tab.waitForFunction((n) => window.groddleBuilderQA.state().decos === n + 1, before, { timeout: 10_000 });

        // Controls that would reach an account: the note, and nothing else happens.
        const notes = {};
        for (const [sel, what] of [['[data-builder-save]', 'save'], ['[data-builder-play]', 'play'], ['[data-builder-share]', 'share']]) {
          await tab.click(sel);
          notes[what] = await tab.locator('[data-demo-toast]').textContent();
        }
        await tab.keyboard.press('Control+s');
        notes.ctrlS = await tab.evaluate(() => window.groddleMakerDemo.notes.at(-1));
        const pages = ctx.pages().length;
        const realAfter = await tab.evaluate(() => {
          // The page's localStorage is the demo's own; read the real one through a fresh frame of the same origin.
          const f = document.createElement('iframe');
          f.src = '/favicon.svg';
          document.body.append(f);
          return new Promise((resolve) => { f.onload = () => resolve(JSON.stringify(Object.keys(f.contentWindow.localStorage).sort().map((k) => [k, f.contentWindow.localStorage.getItem(k)]))); });
        });
        seen.desktop = { opened, x0, moved, undone, kept, notes, pages, requests, errors, realBefore, realAfter };
        await ctx.close();

        // —— A phone ——
        const phone = await chrome.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
        const phoneRequests = [];
        phone.on('request', (r) => phoneRequests.push(r.url()));
        const ptab = await phone.newPage();
        await ptab.goto(`${base}/map-maker/demo/`);
        await ptab.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === 'phone', null, { timeout: 60_000 });
        await ptab.waitForTimeout(800);
        seen.phone = await ptab.evaluate(() => {
          const pic = document.querySelector('[data-demo-phone] img');
          return {
            shown: !document.querySelector('[data-demo-phone]').hidden,
            editorHidden: document.querySelector('[data-builder]').hidden,
            picture: pic?.complete && pic.naturalWidth,
            words: document.querySelector('[data-demo-phone]').textContent,
            scrolls: document.documentElement.scrollWidth <= window.innerWidth,
          };
        });
        seen.phoneRequests = phoneRequests;
        await phone.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }

    const d = seen.desktop;
    assert.deepEqual(d.errors, []);
    assert.equal(d.opened.player, true);
    assert.equal(d.opened.mode, 'draft');
    assert.equal(d.opened.label, 'Hechey Track Remix');
    assert.match(d.opened.street, /^GZ/);
    assert.equal(d.moved.x, d.x0 + 20, 'Shift+Right moved the deco 20 px');
    assert.equal(d.moved.canUndo, true);
    assert.equal(d.undone.x, d.x0, 'undo put it back');
    assert.equal(d.undone.canRedo, true);
    assert.match(d.kept.status, /kept in this tab$/);
    assert.ok(d.kept.rev >= 2, 'the in-memory client took the batch');
    assert.equal(d.notes.save, DEMO_WORDS.save);
    assert.equal(d.notes.play, DEMO_WORDS.play);
    assert.equal(d.notes.share, DEMO_WORDS.share);
    assert.equal(d.notes.ctrlS, 'save');
    assert.equal(d.pages, 1, 'Play opened no game tab');
    assert.equal(d.realAfter, d.realBefore, 'the real localStorage is as it was');

    // The spy: every request is to the demo's own server, for a file of the game; no site route.
    const http = d.requests.filter((r) => /^https?:/.test(r.url));
    assert.ok(http.length > 50, `${http.length} requests seen`);
    const outside = http.filter((r) => new URL(r.url).origin !== base);
    assert.deepEqual(outside, [], 'no request leaves the demo\'s own files');
    assert.deepEqual(http.filter((r) => /\/(wp-json|wp-admin|maps-art|builder-art)\//.test(r.url) || /\/ws\b/.test(new URL(r.url).pathname)), [], 'no site route');
    assert.deepEqual(http.filter((r) => r.method !== 'GET'), [], 'nothing sent anywhere');

    assert.equal(seen.phone.shown, true);
    assert.equal(seen.phone.editorHidden, true);
    assert.ok(seen.phone.picture > 0, 'the picture of the editor loaded');
    assert.match(seen.phone.words, /does not fit on a phone yet/);
    assert.equal(seen.phone.scrolls, true, 'no sideways scroll at 390 px');
    assert.deepEqual(seen.phoneRequests.filter((u) => /pixi|js\/builder\/editor\.js/.test(u)), [], 'a phone never loads the editor');
    assert.deepEqual(seen.phoneRequests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== base), []);
  });
});
