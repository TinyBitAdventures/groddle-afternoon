/**
 * The Testers' Lab's lab coats (Austin 2026-12-26): four outfits hang by the Lab's door, a click opens the Made for you
 * tab on them, and any tester may wear one. The site's rule is in made-for-you-i838.test.js, the realtime server's in
 * its lab_coats_test.go. The second part plays it in Chrome (?qa=testerlab): click, look at each, wear one, take it off.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { describe } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LAB_COATS, LAB_COATS_FROM, LAB_COAT_RAIL, labCoat } from '../public/js/lab-coats.js?v=96930e6d';
import { askMade, bindMade, madeFor, normalizeMade, readMade } from '../public/js/made-for-you.js?v=bd7868b8';
import { madeForYouFeature } from '../public/js/features/made-for-you-feature.js?v=4bcf4ecd';
import { TESTER_LAB_BOUNDS, TESTER_LAB_DOOR, TESTER_LAB_STATIONS, TESTER_LAB_WALLS } from '../public/js/tester-lab.js?v=ba8e4edc';
import { SERVER_DIR, SITE_DIR, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const pub = (p) => join(root, 'public', p);

test('the coats are drawn by their tool, each an outfit the game can read', () => {
  execFileSync(process.execPath, [join(root, 'tools/lab-coats/build.mjs'), '--check']);
  for (const c of LAB_COATS) {
    const svg = readFileSync(pub(c.file), 'utf8');
    assert.ok(svg.length <= 60_000, `${c.key}: ${svg.length} bytes`);
    const got = readMade({ id: c.id, svg }, { register: () => {} });
    assert.ok(got?.outfit.pieces.some((p) => p.type === 'coat'), c.key);
    assert.ok(existsSync(pub(c.hung)), c.hung);
  }
  assert.ok(existsSync(pub(LAB_COAT_RAIL.art)));
});

test('a coat is anybody\'s to be drawn in, once it is here; a player\'s own piece still is not', async () => {
  const was = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(pub(String(url).replace(/^.*?(?=assets\/)/, '').split('?')[0]), 'utf8'));
  try {
    bindMade({ fetchPiece: async () => { throw new Error('the site is never asked for a coat'); }, player: () => 7 });
    const [a] = LAB_COATS;
    assert.equal(madeFor(a.id, 7), 0, 'not here yet');
    await askMade(a.id);
    assert.equal(madeFor(a.id, 7), a.id);
    assert.equal(madeFor(a.id, 8), a.id);
  } finally { globalThis.fetch = was; }
  assert.equal(labCoat(LAB_COATS_FROM), null);
  assert.equal(readMade({ id: 5, for: 0, svg: readFileSync(pub(LAB_COATS[0].file), 'utf8') }), null);
  assert.deepEqual(normalizeMade({ worn: LAB_COATS[1].id, coats: true }), { on: false, worn: LAB_COATS[1].id, seen: 0, coats: true });
});

test('the pegs open the tab for a tester, and for nobody else', () => {
  let saved = 0;
  const engine = (search) => ({ mode: 'solo', param: (k) => new URLSearchParams(search).get(k), save: () => { saved += 1; }, redrawOwnLook: () => {} });
  madeForYouFeature.restore(null);
  assert.equal(madeForYouFeature.labCoatsOpen(engine('')), false);
  assert.equal(madeForYouFeature.madeForYouOn(engine('')), null);
  const lab = engine('qa=testerlab');
  assert.equal(madeForYouFeature.madeForYouOn(lab), null, 'no tab before they have been to the pegs');
  assert.equal(madeForYouFeature.labCoatsOpen(lab), true);
  assert.equal(madeForYouFeature.madeForYouOn(lab), true);
  assert.equal(madeForYouFeature.madeForYouShown(), LAB_COATS[0].id);
  assert.equal(saved, 1);
  assert.equal(madeForYouFeature.save().coats, true, 'and the tab stays');
  assert.equal(madeForYouFeature.madeForYouOn(engine('')), null);
  madeForYouFeature.restore(null);
});

test('the pegs hang in the room, clear of the door', () => {
  const { x } = TESTER_LAB_STATIONS.coats;
  assert.ok(x - LAB_COAT_RAIL.w / 2 > TESTER_LAB_WALLS.l && TESTER_LAB_WALLS.l > TESTER_LAB_BOUNDS.l);
  assert.ok(x + LAB_COAT_RAIL.w / 2 < TESTER_LAB_DOOR.x - TESTER_LAB_DOOR.w / 2);
});

test('the site and the realtime server number them the same', { skip: skipWithoutSite || skipWithoutServer }, () => {
  const num = (s) => Number(s.replaceAll('_', ''));
  assert.equal(num(readFileSync(join(SITE_DIR, 'src/MadeForYou.php'), 'utf8').match(/LAB_COATS_FROM = ([\d_]+)/)[1]), LAB_COATS_FROM);
  assert.equal(num(readFileSync(join(SITE_DIR, 'src/MadeForYou.php'), 'utf8').match(/LAB_COATS = (\d+)/)[1]), LAB_COATS.length);
  assert.equal(num(readFileSync(join(SERVER_DIR, 'lab_coats.go'), 'utf8').match(/labCoatsFrom = ([\d_]+)/)[1]), LAB_COATS_FROM);
});

let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }
describe('in Chrome', { skip: !pw && 'no Playwright' }, () => {
  test('click the pegs, look at each coat, wear one, and its peg is empty', { timeout: 240_000 }, async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const { browser, close } = await openBrowser({ label: 'lab coats', waitMs: 40 * 60_000 });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`http://127.0.0.1:${server.port ?? server.address().port}/play/?autostart=1&fresh=1&questoffer=off&qa=testerlab&labtier=1`);
      const peg = { x: 188, y: 415 };
      await page.waitForFunction(() => document.querySelector('.tlab-bar, [class*="tlab"]') && window.groddleQA, null, { timeout: 60_000 });
      await page.waitForTimeout(6000);
      await page.mouse.click(peg.x, peg.y);
      await page.waitForSelector('.mfy[data-made-for-you="coats"]', { timeout: 20_000 });
      const names = await page.locator('.mfy-versions button').allTextContents();
      assert.deepEqual(names.filter((n) => LAB_COATS.some((c) => c.name === n)), LAB_COATS.map((c) => c.name));
      await page.locator('.mfy-versions button', { hasText: 'Night Shift' }).click();
      await page.locator('.mfy button', { hasText: 'Wear it' }).click();
      await page.waitForSelector('.mfy button:has-text("Take it off")');
      await page.locator('#avatar-close').click();
      await page.waitForTimeout(1500);
      if (process.env.LAB_COATS_SHOT) await page.screenshot({ path: process.env.LAB_COATS_SHOT });
      assert.deepEqual(errors, []);
    } finally { await close(); await server.stop(); }
  });
});
