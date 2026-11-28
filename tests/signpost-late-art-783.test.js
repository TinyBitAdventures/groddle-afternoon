/**
 * #783: signpost arms stood at the foot of the post when the post's picture came in slowly.
 * loadSignpostTextures (street-render.js) stops waiting for an image after 2 s and keeps the 1x1
 * stand-in textures.js hands out until the image arrives; buildSignpostSprite then read the post's
 * height from that sprite (1, not 246), so every arm, a QUARTER board and the empty "Signpost"
 * words went to the foot, and an arm picture that was late came out 22 tall instead of 30. Glitch's
 * SignpostView.as (185-187, 247: ssv.y = -post.height + visible_i * 25 + 25) laid them out from
 * the art's own height; the street now lays out from the art's known sizes (SIGN_POST_H 246,
 * SIGN_ARM_H 30), so a late image misplaces nothing.
 * Player's screen: 1687x967 at 2.25, the post, arm and quarter board pictures held back 3 s.
 * Serves this checkout's public/ (tools/qa/serve.mjs).
 * Run: node --test tests/signpost-late-art-783.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const DELAY_MS = 3000;
const SCULDENT_SHILL = 'GCR1UJAMSIN1D0G';
const MARYLPOLE_MOUNT = 'GLI32HBOUTD1GQV'; // the 1100/1200 block QUARTER post
// The post is 246 tall at the 0.8 holder scale: 197 world px. An arm sits on it, well above the foot.
const POST_WORLD_H = 246 * 0.8;

async function armsOn(browser, base, tsid) {
  const ctx = await browser.newContext({ viewport: { width: 1687, height: 967 }, deviceScaleFactor: 2.25 });
  try {
    await ctx.route(/(signpost_post|signpost_arm|signpost_quarter_arm)(@3x)?\.webp/, async (route) => {
      await new Promise((r) => setTimeout(r, DELAY_MS));
      await route.continue();
    });
    const tab = await ctx.newPage();
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&fresh=1&resetgame=1&hstip=0&streetdemo=${tsid}`);
    await tab.waitForFunction(() => window.groddleQA?.signArms?.().length && !document.body.classList.contains('is-booting'), null, { timeout: 60_000 });
    // Every picture is in by now: the layout must already have been right without them.
    await tab.waitForTimeout(DELAY_MS + 1500);
    return (await tab.evaluate(() => window.groddleQA.signArms())).map((a) => ({ label: a.label, dy: Math.round(a.y - a.postY), artH: a.artH }));
  } finally {
    await ctx.close();
  }
}

describe('#783: a late signpost picture misplaces nothing', () => {
  it('lays the arms, the quarter board and the empty label out from the art\'s known sizes', () => {
    const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    const body = src.slice(src.indexOf('function buildSignpostSprite'), src.indexOf('export const QUARTER_ARM_H'));
    assert.match(body, /postH = SIGN_POST_H;/);
    assert.doesNotMatch(body, /post\.height/, 'nothing reads the post sprite\'s height');
    assert.match(body, /const armH = SIGN_ARM_H;/);
    assert.doesNotMatch(body, /tex\.arm\.height/, 'nothing reads the arm texture\'s height');
    assert.match(src, /export const SIGN_POST_H = 246;/);
    assert.match(src, /export const SIGN_ARM_H = 30;/);
  });

  it('on the player\'s screen, with the post and arm pictures 3 s late, every arm stands on its post', { skip: !chromium && 'no playwright', timeout: 600_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const seen = {};
    try {
      const chrome = await openBrowser({ label: '#783 late signpost art', waitMs: 500_000 });
      try {
        seen.sculdent = await armsOn(chrome.browser, base, SCULDENT_SHILL);
        seen.marylpole = await armsOn(chrome.browser, base, MARYLPOLE_MOUNT);
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const all = JSON.stringify(seen);
    assert.ok(seen.sculdent.length >= 5, `Sculdent Shill's two posts show their five arms (${all})`);
    const quarter = seen.marylpole.filter((a) => /Quarter/.test(a.label));
    assert.ok(quarter.length >= 1, `Marylpole Mount shows its QUARTER board (${all})`);
    for (const a of [...seen.sculdent, ...seen.marylpole]) {
      assert.ok(a.dy < -100 && a.dy > -POST_WORLD_H, `${a.label}: ${a.dy} px from the post's foot, on the post (${all})`);
    }
    for (const a of seen.sculdent) {
      assert.ok(Math.abs(a.artH - 30 * 0.8) < 0.6, `${a.label}: the arm picture is ${a.artH} px tall, the art's 30 at 0.8 (${all})`);
    }
    for (const a of quarter) {
      assert.ok(Math.abs(a.artH - 85 * 0.8) < 0.6, `${a.label}: the quarter board is ${a.artH} px tall (${all})`);
    }
  });
});
