/**
 * #1000 reopened (12-08, Chrome webgl2 Intel UHD D3D11, "lost 1 (not back)"). Two ways the game stayed blank after its
 * graphics were lost, both reproduced in Chrome with WEBGL_lose_context on Raagi Road (failed on main 8697a88294b):
 * 1. A context lost while the street was still loading (the loading card at "pictures") and back 1.5 s later: the
 *    street came back with no trees, no avatar, no NPCs and a black street map. Pixi 8.23's GlUniformGroupSystem keeps
 *    its uniform sync functions across a context change (_uniformGroupSyncHash, _cache); a colour matrix filter first
 *    drawn while lost got one built from a program with no uniforms (getProgramParameter answers nothing on a lost
 *    context), so after the restore its matrix and alpha were never uploaded and every filtered layer drew as nothing.
 *    Now the cache is emptied on every context change (js/pixi-fixes.js clearUniformSyncOnContextChange), and the
 *    street map takes a new snapshot after a restore (a snapshot taken while lost is black).
 * 2. A context that does not come back: the Reload notice left after 12 s (NOTICE_MAX_MS) while the street stayed an
 *    empty sky. Now a card at the top of the game says so and offers Reload for as long as the graphics stay lost, in
 *    both interfaces (js/renderer-fallback.js mountContextLostCard), and goes when they come back.
 * Glitch ran in Flash and had nothing like this: ours (inventions renderer-fallback-notice).
 * Browser part: holds the browser lock under 55 s.
 * Run: node --test tests/context-loss-1000.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { clearUniformSyncOnContextChange } from '../public/js/pixi-fixes.js?v=9e4a2959';
import { CONTEXT_LOST_TEXT, CONTEXT_LOST_TITLE, mountContextLostCard } from '../public/js/renderer-fallback.js?v=644ceb08';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('#1000 a restored context builds its uniform syncs again', () => {
  it('the uniform group system forgets its sync functions on each context change', () => {
    const calls = [];
    const system = {
      _uniformGroupSyncHash: { sig: { prog: () => 'empty' } },
      _cache: { 'u-uColorMatrix': () => 'empty' },
      contextChange(gl) { calls.push(gl); this.gl = gl; },
    };
    assert.equal(clearUniformSyncOnContextChange({ uniformGroup: system }), true);
    system.contextChange('gl2');
    assert.deepEqual([calls, system.gl, system._uniformGroupSyncHash, system._cache], [['gl2'], 'gl2', {}, {}]);
    // Once only, and nothing to do on a renderer without the system (WebGPU, Canvas 2D).
    assert.equal(clearUniformSyncOnContextChange({ uniformGroup: system }), false);
    assert.equal(clearUniformSyncOnContextChange({}), false);
    assert.match(read('public/game.js'), /installPixiFixes\(PIXI\);[\s\S]{0,6000}clearUniformSyncOnContextChange\(app\.renderer\)/);
  });

  it('a restore asks the street map for a new snapshot after the bakes are dropped', () => {
    assert.match(read('public/game.js'), /const dropped = bgLayer\?\.dropBakes\?\.\(\) \?\? 0;[\s\S]{0,600}features\.query\('resnapMiniMap', 'context-restored', engine\)/);
  });
});

describe('#1000 graphics still lost keep a card with Reload until they come back', () => {
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.hidden = false; this.listeners = {}; this.textContent = ''; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    append(...c) { this.children.push(...c); }
    replaceChildren(...c) { this.children = c; }
    addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  }
  const fakeDoc = () => {
    const body = new El('body');
    const gameRoot = new El('div');
    return { body, gameRoot, createElement: (t) => new El(t), getElementById: (id) => (id === 'game-root' ? gameRoot : null) };
  };

  it('shows the words and a Reload button, stays shown, and hides when the graphics are back', () => {
    const doc = fakeDoc();
    let reloads = 0;
    const card = mountContextLostCard(doc, { onReload: () => reloads++ });
    assert.equal(doc.gameRoot.children.length, 0, 'nothing until a loss');
    card.show();
    const box = doc.gameRoot.children[0];
    assert.equal(box.id, 'context-lost');
    assert.equal(box.hidden, false);
    assert.equal(box.attrs.role, 'alert');
    const [title, body, button] = box.children;
    assert.equal(title.textContent, CONTEXT_LOST_TITLE);
    assert.equal(body.textContent, CONTEXT_LOST_TEXT);
    assert.equal(button.className, 'save-trouble-btn context-lost-reload');
    assert.equal(button.textContent, 'Reload');
    button.listeners.click[0]();
    assert.equal(reloads, 1);
    card.show();
    assert.equal(doc.gameRoot.children.length, 1, 'one card however often it is shown');
    card.hide();
    assert.equal(box.hidden, true);
    assert.doesNotMatch(`${CONTEXT_LOST_TITLE} ${CONTEXT_LOST_TEXT}`, /—/);
  });

  it('game.js shows it on a stuck loss (not a 12 s notice) and hides it when the context is back; both skins style it', () => {
    const game = read('public/game.js');
    assert.match(game, /onStuck: \(\) => \{\n\s*contextLostCard\.show\(\);\n\s*notify\.log\(CONTEXT_LOST_TEXT\);/);
    assert.match(game, /onBack: \(\) => \{\n\s*contextLostCard\.hide\(\);/);
    assert.doesNotMatch(game, /notify\.notice\(CONTEXT_LOST_TEXT/);
    assert.match(read('public/style.css'), /#save-trouble,\n#context-lost \{/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] #save-trouble, :root\[data-ui="classic"\] #context-lost \{/);
  });
});

// ---------------------------------------------------------------------------

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const QUERY = 'autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GA51IVI7PC62L64&streetx=3250';
// The world under the HUD and left of the Activity panel, in CSS px at 1536x897.
const BAND = { x: 0, y: 140, width: 1200, height: 640 };

/** Hooks getContext so the test can lose the game's context; with atLoad, loses it at the "pictures" boot step. */
function hooks(atLoad) {
  try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ }
  window.__gls = [];
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...a) {
    const g = gc.call(this, type, ...a);
    if (g && /webgl/.test(type) && !window.__gls.includes(g)) window.__gls.push(g);
    return g;
  };
  window.__gameGl = () => window.__gls.slice().sort((a, b) => b.canvas.width * b.canvas.height - a.canvas.width * a.canvas.height)[0];
  if (!atLoad) return;
  let done = false;
  new MutationObserver(() => {
    if (done || document.querySelector('[data-boot-step]')?.dataset.bootStep !== 'pictures') return;
    const ext = window.__gameGl()?.getExtension('WEBGL_lose_context');
    if (!ext) return;
    done = true;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 1500);
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-boot-step'], childList: true });
}

/** Mean neighbour difference in a box of the screen: an empty sky (or a black map) is near 0, a drawn street is not. */
async function detail(page, clip) {
  await page.addStyleTag({ content: '#notify-notices, .notify-notices, .classic-growl, .speech, .bubble { visibility: hidden !important; }' });
  const png = await page.screenshot({ clip });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let e = 0;
    let n = 0;
    for (let y = 0; y < c.height; y += 2) {
      for (let x = 2; x < c.width; x += 2) {
        const i = (y * c.width + x) * 4;
        const j = i - 8;
        e += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
        n += 1;
      }
    }
    return e / n;
  }, png.toString('base64'));
}

/** The street map's picture box on screen, or null when it is not shown. */
async function mapBox(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#street-minimap canvas') || document.getElementById('street-minimap');
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    return r.width > 20 && r.height > 10 ? { x: Math.round(r.x) + 2, y: Math.round(r.y) + 2, width: Math.round(r.width) - 4, height: Math.round(r.height) - 4 } : null;
  });
}

describe('#1000 in Chrome: a loss while the street loads, and a loss that stays', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'context-loss-1000', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome?.close(), 54_000);
    h.url = `http://127.0.0.1:${h.server.address().port}/play/?${QUERY}`;
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.chrome?.close();
    await h.server?.stop();
  });

  async function open(atLoad) {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1536, height: 897 }, deviceScaleFactor: 1.25 });
    await ctx.addInitScript(hooks, atLoad);
    const page = await ctx.newPage();
    await page.goto(h.url, { timeout: 20_000 });
    await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 20_000 });
    return { ctx, page };
  }

  it('the street and its map draw after a loss during the load; a loss left lost keeps its Reload card', { timeout: 60_000 }, async () => {
    // Baseline: no loss.
    const a = await open(false);
    await a.page.waitForTimeout(3500);
    const before = await detail(a.page, BAND);
    const mapA = await mapBox(a.page);
    const mapBefore = mapA ? await detail(a.page, mapA) : null;
    // A loss left lost: the card is still up, with its Reload button, at 15 s.
    await a.page.evaluate(() => { window.__ext = window.__gameGl().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
    await a.page.waitForTimeout(15_000);
    const stuck = await a.page.evaluate(() => {
      const card = document.getElementById('context-lost');
      const btn = card?.querySelector('.context-lost-reload');
      const r = btn?.getBoundingClientRect();
      return { notice: document.querySelector('#game-root canvas[role="application"]')?.dataset.contextLostNotice, card: Boolean(card && !card.hidden), button: Boolean(r && r.width > 0 && r.height > 0) };
    });
    await a.page.screenshot({ path: join(process.env.GRODDLE_SHOTS || '/tmp', 'context-loss-1000-stuck.png') }).catch(() => {});
    // Back after all: the card goes.
    await a.page.evaluate(() => window.__ext.restoreContext());
    await a.page.waitForTimeout(1500);
    const backHidden = await a.page.evaluate(() => document.getElementById('context-lost')?.hidden);
    await a.ctx.close();
    // Lost at "pictures", back 1.5 s later.
    const b = await open(true);
    await b.page.waitForTimeout(4500);
    const d = await b.page.evaluate(() => ({ ...document.querySelector('#game-root canvas[role="application"]').dataset }));
    const after = await detail(b.page, BAND);
    const mapB = await mapBox(b.page);
    const mapAfter = mapB ? await detail(b.page, mapB) : null;
    await b.page.screenshot({ path: join(process.env.GRODDLE_SHOTS || '/tmp', 'context-loss-1000-restored.png') }).catch(() => {});
    await b.ctx.close();
    assert.equal(d.contextRestores, '1', 'the context came back once');
    assert.ok(after >= before * 0.7, `the street draws after a loss during its load (detail ${before.toFixed(1)} with no loss, ${after.toFixed(1)} after)`);
    if (mapBefore != null) assert.ok(mapAfter != null && mapAfter >= mapBefore * 0.5, `the street map draws after the restore (detail ${mapBefore.toFixed(1)} with no loss, ${mapAfter?.toFixed(1)} after)`);
    assert.equal(stuck.notice, '1');
    assert.ok(stuck.card && stuck.button, `a context still lost at 15 s still offers Reload (${JSON.stringify(stuck)})`);
    assert.equal(backHidden, true, 'the card goes when the graphics come back');
  });
});
