/**
 * #1000 (Yen, Austin's call 2026-12-04): sprites drawn wrong after Chrome turned WebGL off for the site. The game
 * asks Pixi for WebGL, and Pixi 8 quietly falls back: to WebGPU when only WebGL is gone, to its Canvas 2D renderer
 * when the browser has turned the whole GPU off (the 12-05 reproduction: a crash-looping GPU process leaves
 * getContext('webgl') and requestAdapter() both null). Now the game plays on and says so once a session ("Your
 * browser has turned off WebGL for this site, ..."), in Modern and Classic, a click closes it, never on
 * ?renderer=webgpu; and the report's device line names the real renderer, "webgpu (fallback)" or
 * "canvas (fallback)", so the check digest shows it.
 *
 * Browser part, 1536x897, solo: Chrome with WebGL off and WebGPU on (Modern, ?renderer=webgpu), and Chrome with
 * the GPU off (no WebGL, no WebGPU: Modern and Classic). Holds the browser lock, one hold per case (each under
 * 55 s once the lock is taken; the case's time allows for the wait).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import {
  RENDERER_FALLBACK_TEXT, markRendererFallbackShown, rendererBackend, rendererFallbackDue, rendererFallbackHtml, rendererFellBack,
} from '../public/js/renderer-fallback.js?v=ffc7dca4';
import { probeRenderTexture, renderProbeLine } from '../public/js/render-probe.js?v=e70ad15f';

const root = join(import.meta.dirname, '..');
const { openBrowser } = await import('../tools/qa/browser.mjs');
const { startServer } = await import('../tools/qa/serve.mjs');

const memStore = () => { let v = null; return { get: () => v, set: (x) => { v = x; } }; };

describe('#1000 a renderer Pixi fell back to', () => {
  it('rendererBackend and rendererFellBack: WebGPU when WebGL was asked for is a fallback', () => {
    assert.equal(rendererBackend({ name: 'webgl', gl: {} }), 'webgl');
    assert.equal(rendererBackend({ name: 'webgpu' }), 'webgpu');
    assert.equal(rendererBackend({ name: 'canvas' }), 'canvas', 'no GPU at all: Pixi\'s Canvas 2D renderer');
    assert.equal(rendererFellBack('webgl', 'canvas'), true);
    assert.equal(rendererBackend({ gl: {} }), 'webgl');
    assert.equal(rendererBackend(null), '');
    assert.equal(rendererFellBack('webgl', 'webgpu'), true);
    assert.equal(rendererFellBack('webgl', 'webgl'), false);
    assert.equal(rendererFellBack('webgpu', 'webgl'), true);
    assert.equal(rendererFellBack('webgl', ''), false);
  });

  it('the notice is due once a session, only when the game asked for WebGL', () => {
    const store = memStore();
    assert.equal(rendererFallbackDue({ asked: 'webgl', used: 'webgpu', store }), RENDERER_FALLBACK_TEXT);
    markRendererFallbackShown(store);
    assert.equal(rendererFallbackDue({ asked: 'webgl', used: 'webgpu', store }), null, 'once a session');
    assert.equal(rendererFallbackDue({ asked: 'webgl', used: 'webgl', store: memStore() }), null);
    assert.equal(rendererFallbackDue({ asked: 'webgl', used: 'canvas', store: memStore() }), RENDERER_FALLBACK_TEXT, 'Canvas 2D too');
    assert.equal(rendererFallbackDue({ asked: 'webgpu', used: 'webgpu', store: memStore() }), null, '?renderer=webgpu');
    assert.equal(rendererFallbackDue({ asked: 'webgpu', used: 'webgl', store: memStore() }), null, '?renderer=webgpu on a browser with none');
    const throwing = { get() { throw new Error('refused'); }, set() { throw new Error('refused'); } };
    assert.equal(rendererFallbackDue({ asked: 'webgl', used: 'webgpu', store: throwing }), RENDERER_FALLBACK_TEXT);
    assert.doesNotThrow(() => markRendererFallbackShown(throwing));
    assert.doesNotMatch(RENDERER_FALLBACK_TEXT, /[—–]/, 'no dashes');
    assert.match(rendererFallbackHtml(), /<button type="button"[^>]*>Got it<\/button>/, 'a button: the card takes the click that closes it');
  });

  it('the device line names the renderer: "webgpu (fallback)", "canvas (fallback)"', () => {
    const fake = (name) => ({ name, resolution: 1, extract: { pixels: () => ({ pixels: new Uint8Array([255, 0, 255, 255]) }) } });
    const PIXI = { RenderTexture: { create: () => ({ destroy() {} }) }, Graphics: class { rect() { return this; } fill() { return this; } destroy() {} } };
    const r = (name) => Object.assign(fake(name), { render() {} });
    assert.equal(probeRenderTexture(PIXI, r('canvas'), { fallback: true }).api, 'canvas', 'not "webgpu" for a renderer without GL');
    assert.equal(probeRenderTexture(PIXI, r('webgpu')).api, 'webgpu');
    assert.match(renderProbeLine(probeRenderTexture(PIXI, r('canvas'), { fallback: true })), / · canvas \(fallback\)$/);
    const probe = { ok: true, plain: true, api: 'webgpu', gl: '', resolution: 1 };
    assert.match(renderProbeLine({ ...probe, fallback: true }), / · webgpu \(fallback\)$/);
    assert.match(renderProbeLine(probe), / · webgpu$/);
    assert.match(renderProbeLine({ ...probe, api: 'webgl2', gl: 'ANGLE (Intel)' }), /webgl2 · ANGLE/);
  });
});

/**
 * Boots /play/ in a Chrome without WebGL; returns what the canvas and the notices say, whether Got it closed
 * the notice, and whether the session remembers it.
 */
/** Chrome with WebGL off and WebGPU on: Pixi takes WebGPU. */
const NO_WEBGL = ['--disable-webgl', '--disable-3d-apis', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'];
/** Chrome with the GPU off (no WebGL, no WebGPU), as after a GPU crash loop: Pixi takes Canvas 2D. */
const NO_GPU = ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-features=WebGPU'];

async function boot(query, { expectNotice = true, extra = NO_WEBGL } = {}) {
  const server = await startServer({ root: join(root, 'public'), port: 0 });
  const { browser, close } = await openBrowser({ label: '#1000 renderer fallback', extra });
  const kill = setTimeout(() => close(), 55000);
  try {
    const page = await browser.newPage({ viewport: { width: 1536, height: 897 } });
    await page.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&questoffer=off&hstip=0&resetgame=1${query}`);
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.renderProbe && window.groddleQA?.snapshot, null, { timeout: 30000 });
    // Modern: the notice card; Classic: the growl line (js/classic/classic-growl.js), the cards' stack unseen there.
    const classic = /ui=classic/.test(query);
    const card = classic ? '.classic-growl.is-on:has(.renderer-fallback-text)' : '.notify-card:has(.renderer-fallback-text)';
    // It comes RENDERER_FALLBACK_DELAY_MS after the arrival lines.
    if (expectNotice) await page.waitForSelector(card, { timeout: 20000 }).catch(() => {});
    else await page.waitForTimeout(9000);
    const first = await page.evaluate((sel) => {
      const c = document.querySelector('canvas');
      return {
        ui: document.documentElement.dataset.ui || 'modern',
        renderer: c.dataset.renderer,
        fallback: c.dataset.rendererFallback,
        line: c.dataset.renderProbe,
        notice: document.querySelector(sel)?.querySelector('.renderer-fallback-text')?.textContent || '',
        // The log (Activity, or Classic's Local Chat / Activity): the words, without the button.
        log: [...document.querySelectorAll('body *')].some((el) => !el.closest('#notify-notices, .classic-growl') && el.children.length === 0 && /turned off WebGL/.test(el.textContent)),
        logButton: [...document.querySelectorAll('.renderer-fallback-close')].some((el) => !el.closest('#notify-notices, .classic-growl')),
      };
    }, card);
    let closed = null;
    let session = null;
    if (first.notice) {
      await page.click(`${card} .renderer-fallback-close`);
      await page.waitForTimeout(600);
      await page.waitForTimeout(classic ? 700 : 0);
      closed = (await page.$(card)) === null;
      session = await page.evaluate(() => sessionStorage.getItem('groddle.rendererFallbackNotice'));
    }
    return { first, closed, session };
  } finally {
    clearTimeout(kill);
    await close();
    await server.stop();
  }
}

describe('#1000 in the game, WebGL or the whole GPU turned off', () => {
  it('WebGL off, Modern: WebGPU, the notice that Got it closes, once a session, the line says fallback', { timeout: 240000 }, async () => {
    const { first, closed, session } = await boot('');
    assert.equal(first.renderer, 'webgpu');
    assert.equal(first.fallback, '1');
    assert.match(first.line, /webgpu \(fallback\)/);
    assert.equal(first.notice, RENDERER_FALLBACK_TEXT);
    assert.equal(first.log, true, 'the Activity log keeps the words');
    assert.equal(first.logButton, false, 'and not the button');
    assert.equal(closed, true, 'Got it closes it');
    assert.equal(session, '1', 'marked for the session (rendererFallbackDue: not again)');
  });

  it('GPU off, Modern: Canvas 2D, the same notice, the line says "canvas (fallback)"', { timeout: 240000 }, async () => {
    const { first, closed, session } = await boot('', { extra: NO_GPU });
    assert.equal(first.renderer, 'canvas');
    assert.equal(first.fallback, '1');
    assert.match(first.line, /canvas \(fallback\)/);
    assert.doesNotMatch(first.line, /webgpu/);
    assert.equal(first.notice, RENDERER_FALLBACK_TEXT);
    assert.equal(closed, true);
    assert.equal(session, '1');
  });

  it('GPU off, Classic: the notice on the growl line, Got it closes it', { timeout: 240000 }, async () => {
    const { first, closed } = await boot('&ui=classic', { extra: NO_GPU });
    assert.equal(first.ui, 'classic');
    assert.equal(first.renderer, 'canvas');
    assert.match(first.line, /canvas \(fallback\)/);
    assert.equal(first.notice, RENDERER_FALLBACK_TEXT, 'on the growl line');
    assert.equal(first.log, true);
    assert.equal(first.logButton, false);
    assert.equal(closed, true, 'Got it closes the growl line');
  });

  it('WebGL off, ?renderer=webgpu: asked for, so no notice and no fallback', { timeout: 240000 }, async () => {
    const { first } = await boot('&renderer=webgpu', { expectNotice: false });
    assert.equal(first.renderer, 'webgpu');
    assert.equal(first.fallback, '0');
    assert.equal(first.notice, '');
    assert.doesNotMatch(first.line, /fallback/);
  });
});
