/**
 * The Home window's places as rows (Austin 2026-12-16: "This layout is getting to be a little crammed"):
 * six cards with the Open, Knock, Locked switch under three of them cut "Locked" off. One row a place now:
 * picture, name, door, Teleport; the place you are in says where you are and holds its own actions.
 *
 * Browser part: six places (the house and an apartment, a treehouse, two halls and the Testers' Lab, with
 * the doors multiplayer gives) at 1280x800, Classic and a phone's 390x844: nothing cut off, no door over a
 * name or Teleport. The page's game.js is served with those places written in. Holds the browser lock.
 * Run: node --test tests/home-places-rows-1216.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** game.js with six places and their doors; a missing anchor fails by name. */
function sixPlaces() {
  let src = game;
  const swap = (from, to) => {
    assert.ok(src.includes(from), `renderHomePanel reads: ${from}`);
    src = src.replace(from, () => to);
  };
  swap("const apartment = features.query('apartmentShortcut', engine);\n  const hereApartment", "const apartment = { label: '360 Gregarious Towers', towerLabel: 'Gregarious Towers', tower: 'gregarious', tip: '' };\n  const hereApartment");
  swap("const treehouse = features.query('treehouseShortcut', engine);\n  if ((treehouse", "const treehouse = { label: '1215 Doon Way Treehouses', sub: 'Your treehouse', tip: '' };\n  if ((treehouse");
  swap("const halls = features.query('hallPlaces', engine);\n  for (const h", "const halls = [{ id: 'h1', name: \"Bureau of Imagination's Group Hall\", sub: 'Estevan Hummock', tip: '', job: 'a' }, { id: 'h2', name: \"Doon-Doon-Doon's Group Hall\", sub: 'Doon Way', tip: '', job: 'b' }];\n  for (const h");
  swap('if (testerLabAllowed(engine)) {\n    places', 'if (true) {\n    places');
  swap("engine.mode === 'multiplayer' ? features.query('placeAccess', engine) : null", "{ access: { house: 'knock', apartment: 'knock', treehouse: 'open' }, places: { house: true, apartment: true, treehouse: true } }");
  return src;
}

it('renderHomePanel draws one row a place, the actions in the row you are in, and no second heading', () => {
  const panel = game.slice(game.indexOf('function renderHomePanel() {'), game.indexOf('\n}\n', game.indexOf('function renderHomePanel() {')));
  assert.match(panel, /<div class="home-place-row\$\{p\.here \? ' is-here' : ''\}\$\{p\.abode \? ' is-abode' : ''\}" role="listitem">/);
  // I502 (W13): an abode row's door (its kind's, on the first row only) and Sell, after the card.
  assert.match(panel, /\$\{card\}\$\{inside\}\$\{pencil\}\$\{door\}\$\{sell\}\$\{p\.here \? actionsBox : ''\}<\/div>/);
  assert.doesNotMatch(panel, /home-owned-hero/);
});

describe('six places in the Home window', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'home-places-rows-1216', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const VIEWS = [
    ['Modern 1280x800', { viewport: { width: 1280, height: 800 } }, ''],
    ['Classic 1280x800', { viewport: { width: 1280, height: 800 } }, '&ui=classic'],
    ['a phone 390x844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, ''],
  ];
  for (const [name, context, query] of VIEWS) {
    it(`${name}: every name, door and Teleport is whole and clear of the others`, { timeout: 120_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ deviceScaleFactor: 1, ...context });
      try {
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const body = sixPlaces();
        await page.route(/\/game\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1&homedemo=home${query}`);
        await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.querySelector('canvas')?.dataset.homePlace === 'street', null, { timeout: 60_000 });
        await page.evaluate(() => document.getElementById('home-btn').click());
        await page.waitForFunction(() => document.querySelectorAll('#home-body .home-place-row').length === 6, null, { timeout: 15_000 });
        await page.waitForTimeout(500);
        const got = await page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect();
          const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const textBox = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
          const bodyEl = document.getElementById('home-body');
          const rows = [...bodyEl.querySelectorAll('.home-place-row')];
          return {
            wide: bodyEl.scrollWidth > bodyEl.clientWidth + 1,
            cut: [...bodyEl.querySelectorAll('.home-door-opt, .home-place-go, .home-place-words > *')]
              .filter((e) => { const t = textBox(e); const b = box(e); return t.left < b.left - 1 || t.right > b.right + 1; }).map((e) => e.textContent),
            over: rows.filter((r) => {
              const door = r.querySelector('.home-place-door');
              return door && [...r.querySelectorAll('.home-place-words > *, .home-place-go, .home-owned-actions button')].some((e) => hit(box(door), textBox(e)));
            }).map((r) => r.textContent.trim().slice(0, 40)),
            // I893: the pencil that names a home, clear of its words, its door and Teleport.
            pencilOver: rows.filter((r) => {
              const pencil = r.querySelector('.home-pencil');
              return pencil && [...r.querySelectorAll('.home-place-words > *, .home-place-go, .home-door-opt, .home-owned-actions button')].some((e) => hit(box(pencil), textBox(e)));
            }).map((r) => r.textContent.trim().slice(0, 40)),
            doors: rows.map((r) => r.querySelectorAll('.home-door-opt').length),
            widths: new Set(rows.map((r) => Math.round(box(r).width))).size,
            actionsIn: document.querySelector('.home-owned-actions')?.closest('.home-place-row')?.querySelector('[data-home-place]')?.dataset.homePlace,
            goRight: new Set([...bodyEl.querySelectorAll('.home-place-go')].map((e) => Math.round(textBox(e).right))).size,
          };
        });
        assert.deepEqual(got, { wide: false, cut: [], over: [], pencilOver: [], doors: [3, 3, 3, 0, 0, 0], widths: 1, actionsIn: 'home', goRight: 1 });
        assert.deepEqual(errors, []);
      } finally { await ctx.close(); }
    });
  }
});
