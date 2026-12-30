/**
 * snaprims (Austin 2026-12-12, a Snap of his treehouse yard with the Camp Fire Pit's white hover
 * rim and a tree's in-reach glow in it: "I don't think snapshots should include the highlight
 * lines"). engine.snapshotView, which Camera Mode's Snap and the home picture draw through, hid only
 * the "Enter: choose" prompt; the hover rim and the reach glows (game.js createSpriteOutline, pale
 * cyan 0xa8e4ff) went into the picture. Now withoutHighlights hides them for the draw only.
 *
 * Here, in Chrome on Flogan Shames (a rock whose rim tests/rim-walk-r54.test.js measures), the
 * avatar stands beside the rock and the mouse is on it: the rim shows on screen. Then a real Snap
 * (window.groddleSnaps.snap, solo with &snapcard=1: engine.snapshotView) and the home picture's draw
 * (window.groddleHomeShot, &homelayoutdemo=1: withPublicView + snapshotView) are read in the same
 * place round the rock: the rim's colour must be (nearly) gone from both. Right after the draw the
 * rim still shows on screen, and the report's read-back (groddleQA.reportSnapshot,
 * engine.snapshotCanvas) keeps it, as the report shows what the player saw.
 * Before the fix the Snap held about as many rim pixels as the screen.
 * Run: node --test tests/snap-no-highlights-snaprims.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../tools/builder/art-image.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const W = 1453;
const H = 805;
const TSID = 'GHV1F2U5M212P9C';
const QUERY = `autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=${TSID}&snapcard=1&homelayoutdemo=1`;

/** The rim's pale cyan over the art's edge (tests/rim-walk-r54.test.js). */
const isRim = (r, g, b) => b >= 120 && b - r >= 20 && g - r >= 12;

describe('snaprims: a Snap leaves out the hover rim and the reach glow (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  let page = null;
  const errors = [];
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'snaprims snap highlights test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
    page = await chrome.browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => errors.push(String(e?.message || e).split('\n')[0]));
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the rock\'s rim shows on screen and in a report, not in the Snap or the home picture', { timeout: 55_000 }, async (t) => {
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?${QUERY}`, { waitUntil: 'load' });
    await page.waitForFunction((tsid) => window.groddleQA?.snapshot && window.groddleQA.placeAvatar && window.groddleSnaps?.snap
      && !document.body.classList.contains('is-booting') && window.groddleQA.snapshot().street?.tsid === tsid, TSID, { timeout: 30_000 });
    await page.waitForTimeout(1200);

    // Beside the rock, the camera settled, then the mouse on it: the reach glow, taken over by the hover.
    const i = await page.evaluate(() => window.groddleQA.snapshot().interactables.findIndex((o) => /^rock_/.test(o.classId)));
    assert.ok(i >= 0, 'Flogan Shames has a rock');
    await page.mouse.move(5, 5);
    await page.evaluate((i) => { const o = window.groddleQA.snapshot().interactables[i]; window.groddleQA.placeAvatar(o.x - 110, o.y - 6); }, i);
    await page.waitForTimeout(1500);
    const at = await page.evaluate((i) => window.groddleQA.snapshot().interactables[i].page, i);
    await page.mouse.move(at.x, at.y - 20);
    await page.waitForTimeout(300);
    const canvasData = () => page.evaluate(() => { const d = document.querySelector('#game-root canvas')?.dataset || {}; return { hover: d.hoverTarget || '', rims: Number(d.hoverRims || 0), glow: d.reachGlow || '' }; });
    const before = await canvasData();
    assert.match(before.hover, /^rock_/, 'the mouse is on the rock');
    assert.ok(before.rims > 0, 'the rock drew its rim');

    // The place round the rock, in page px (clamped to the location view's canvas).
    const rect = await page.evaluate(() => { const r = document.querySelector('#game-root canvas').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; });
    const clip = { x: Math.max(0, Math.round(at.x - 130)), y: Math.max(0, Math.round(at.y - 220)), width: 260, height: 250 };
    // World px to page px (each interactable's page point is its sprite's x, y - 20): the scale from two far apart.
    const world = await page.evaluate((i) => {
      const all = window.groddleQA.snapshot().interactables;
      const o = all[i];
      const far = all.filter((p) => p.page && Math.abs(p.x - o.x) > 200).sort((p, q) => Math.abs(q.x - o.x) - Math.abs(p.x - o.x))[0];
      return { x: o.x, y: o.y - 20, px: o.page.x, py: o.page.y, s: (far.page.x - o.page.x) / (far.x - o.x) };
    }, i);
    const onScreen = async () => {
      const png = decodePng(await page.screenshot({ clip }));
      let n = 0;
      for (let o = 0; o < png.px.length; o += 4) if (isRim(png.px[o], png.px[o + 1], png.px[o + 2])) n++;
      return n;
    };
    const screenBefore = await onScreen();
    t.diagnostic(`screen: ${screenBefore} rim pixels round ${before.hover}`);
    assert.ok(screenBefore > 150, `the rim shows on screen (${screenBefore} rim-coloured pixels)`);

    /**
     * Rim pixels in the same place of a picture (a data URL), in page px as the screen's count. `frame`:
     * the picture is that world frame (HOMESHOT), not the location view, so the clip goes through world px.
     */
    const RIM = 'b >= 120 && b - r >= 20 && g - r >= 12';
    // A JPEG at 0.5 greys the thin rim (js reportSnapshot): still bluer than anything on this rock, seen side by side 2026-12-30.
    const JPEG_RIM = 'b >= 95 && b - r >= 8 && g - r >= 6';
    const countIn = (source, frame = null, rim = RIM) => page.evaluate(async ({ source, clip, rect, frame, world, rim }) => {
      const isRimPx = new Function('r', 'g', 'b', `return ${rim};`);
      const img = new Image();
      img.src = source;
      await img.decode();
      // Picture px per page px, and the clip's corner in picture px.
      let k = img.width / rect.width;
      let sx = (clip.x - rect.left) * k;
      let sy = (clip.y - rect.top) * k;
      if (frame) {
        const kw = img.width / frame.w; // picture px per world px
        k = kw / world.s;
        sx = (world.x + (clip.x - world.px) / world.s - frame.x) * kw;
        sy = (world.y + (clip.y - world.py) / world.s - frame.y) * kw;
      }
      const c = document.createElement('canvas');
      c.width = Math.round(clip.width * k);
      c.height = Math.round(clip.height * k);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, sx, sy, clip.width * k, clip.height * k, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let o = 0; o < d.length; o += 4) if (isRimPx(d[o], d[o + 1], d[o + 2])) n++;
      return Math.round(n / (k * k));
    }, { source, clip, rect, frame, world, rim });

    // The home picture's draw (profiles-feature drawHome: withPublicView + snapshotView), as a data URL.
    // It opens nothing over the street, so the screen right after it shows the rims were put back.
    const home = await page.evaluate(() => { const h = window.groddleHomeShot?.(); return { url: h?.canvas?.toDataURL('image/png') || '', frame: h?.frame || null }; });
    assert.ok(home.url, 'the home picture drew');
    const right = await canvasData();
    assert.equal(right.hover, before.hover, 'still on the rock after the draw');
    assert.ok(right.rims > 0, 'the rim is still drawn after the draw');
    const screenAfter = await onScreen();
    t.diagnostic(`screen after the draw: ${screenAfter} rim pixels`);
    assert.ok(screenAfter > 150, `the rim still shows on screen after the draw (${screenAfter})`);
    const inHome = await countIn(home.url, home.frame);
    // A report's read-back (engine.snapshotCanvas) keeps what the player saw.
    const reportUrl = await page.evaluate(() => window.groddleQA.reportSnapshot?.(1453)?.url || '');
    assert.ok(reportUrl, 'the report read the canvas back');
    const inReport = await countIn(reportUrl, null, JPEG_RIM);
    // A real Snap (Camera Mode's Enter: snaps-feature drawSnap -> engine.snapshotView); its card goes over the street.
    await page.evaluate(() => window.groddleSnaps.snap());
    await page.waitForSelector('.snap-polaroid img', { timeout: 10_000 });
    const snapUrl = await page.evaluate(() => document.querySelector('.snap-polaroid img').src);
    const inSnap = await countIn(snapUrl);
    const snapSoft = await countIn(snapUrl, null, JPEG_RIM);
    t.diagnostic(`snap: ${inSnap}, home picture: ${inHome}, report: ${inReport} rim pixels (screen ${screenBefore}); the Snap by the report's rule: ${snapSoft}`);
    assert.ok(inSnap < screenBefore * 0.2, `the Snap leaves the rim out (${inSnap} rim pixels, ${screenBefore} on screen)`);
    assert.ok(inHome < screenBefore * 0.2, `the home picture leaves the rim out (${inHome} rim pixels, ${screenBefore} on screen)`);
    // Against the Snap by the same rule: the difference is the rim, not the rock.
    assert.ok(inReport > screenBefore * 0.25 && inReport > snapSoft * 2, `a report's picture keeps the rim (${inReport} rim pixels, ${screenBefore} on screen)`);
    await page.click('[data-snap-close]');
    await page.waitForFunction(() => !document.querySelector('.snap-shade'), null, { timeout: 5000 });
    assert.deepEqual(errors, [], 'no page error');
  });
});
