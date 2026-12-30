/**
 * W188: Older iPad performance, memory, and save resilience (Rascalmom 2026-12-27):
 * 1. NewXP flamingo reuses flamingo_talk_tall in Lite mode (saving 25.1 MB) and releases
 *    cached NewXP sprite sheets between stages (Lite) and on tutorial teardown.
 * 2. Lite graphics caps Pixi's ticker at 30 fps (targetFpsFor) and mirrors data-lite-memory
 *    onto <html> so live updates and CSS rules react immediately.
 * 3. style.css disables backdrop-filter blur over the WebGL canvas on Lite / tablet / phone.
 * 4. save-store.js falls back from gzip octet-stream PUT to plain JSON after consecutive
 *    save timeouts (GZIP_TIMEOUT_FALLBACK = 2).
 * 5. home-screen-tip.js shows a gentle "Faster in Safari" tip on iOS/iPadOS Chrome (CriOS)
 *    and other non-Safari iOS browsers.
 *
 * Run: node --test tests/ipad-perf-w188.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_MAX_FPS, LITE_MAX_FPS, targetFpsFor } from '../public/js/lite-memory.js?v=f8e688e4';
import { GZIP_TIMEOUT_FALLBACK, createSaveSync } from '../public/js/save-store.js?v=26cb01ad';
import {
  HOME_SCREEN_TEXT,
  IOS_SAFARI_TIP_TEXT,
  homeScreenTipKind,
  iosOtherBrowser,
  iosSafari,
  mountHomeScreenTip,
} from '../public/js/home-screen-tip.js?v=b77f6241';
import { FakeEl } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const IPAD_CHROME = 'Mozilla/5.0 (iPad; CPU OS 18_7_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.8154.57 Mobile/15E148 Safari/604.1';
const IPAD_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function fakeDoc() {
  const byId = new Map();
  const body = new FakeEl('body');
  const track = (el) => {
    const append = el.append.bind(el);
    el.append = (...kids) => { for (const k of kids) if (k?.id) byId.set(k.id, k); append(...kids); };
    el.remove = () => { byId.delete(el.id); };
    return el;
  };
  track(body);
  return { body, getElementById: (id) => byId.get(id) || null, createElement: (t) => track(new FakeEl(t)) };
}

describe('W188: Lite graphics 30 fps frame pacing & DOM hook', () => {
  it('targetFpsFor uses 30 fps in Lite mode, 60 fps on desktop, and respects ?maxfps= QA overrides', () => {
    assert.equal(targetFpsFor({ lite: true }), LITE_MAX_FPS);
    assert.equal(targetFpsFor({ lite: false }), DEFAULT_MAX_FPS);
    assert.equal(targetFpsFor({ lite: true, qaRaw: '0' }), 0);
    assert.equal(targetFpsFor({ lite: true, qaRaw: '45' }), 45);
    assert.equal(targetFpsFor({ lite: false, qaRaw: '24' }), 24);
  });

  it('game.js wires syncTickerMaxFps and syncLiteMemoryDom at boot and on Lite toggle', () => {
    const game = read('public/game.js');
    assert.match(game, /document\.documentElement\.dataset\.liteMemory = LITE_MEMORY \? '1' : '0';/);
    assert.match(game, /const fps = targetFpsFor\(\{ lite: LITE_MEMORY, qaRaw: qaParam\('maxfps'\) \}\);/);
    assert.match(game, /onLiteGraphicsChange\(\(pref\) => \{[\s\S]*syncLiteMemoryDom\(\);\s*syncTickerMaxFps\(\);/);
  });

  it('style.css disables backdrop-filter blur over the WebGL canvas on Lite / tablet / phone', () => {
    const css = read('public/style.css');
    assert.match(css, /html\[data-lite-memory="1"\] \.play-context-card,[\s\S]*backdrop-filter: none;/);
  });
});

describe('W188: NewXP flamingo memory relief & sheet release', () => {
  it('reuses flamingo_talk_tall in Lite mode and releases cached sheets in clearRun and teardown', () => {
    const src = read('public/js/features/newxp-feature.js');
    assert.match(src, /if \(kind === 'flamingo' && want === 'short' && isLiteMemory\(engine\)\) want = 'talk';/);
    assert.match(src, /function releaseNewxpSheets\(\) \{[\s\S]*sheet\?\.base\?\.unload\?\.\(\);[\s\S]*forgetTexture\(`\$\{ART\}\$\{file\}\.webp`\);[\s\S]*sheetCache\.clear\(\);/);
    assert.match(src, /function clearRun\(engine\) \{[\s\S]*if \(isLiteMemory\(engine\)\) releaseNewxpSheets\(\);/);
    assert.match(src, /function teardown\(engine\) \{[\s\S]*clearRun\(engine\);\s*releaseNewxpSheets\(\);/);
  });
});

describe('W188: save-store gzip timeout fallback', () => {
  it('falls back to plain JSON after GZIP_TIMEOUT_FALLBACK consecutive timeouts', async () => {
    assert.equal(GZIP_TIMEOUT_FALLBACK, 2);
    const seenHeaders = [];
    let calls = 0;
    const fetchFn = (_url, init) => {
      calls += 1;
      seenHeaders.push({ ...(init.headers || {}) });
      if (calls <= 2) {
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, version: 2, savedAt: Date.now() }),
      });
    };
    const sync = createSaveSync({
      url: 'https://example.test/wp-json/groddle/v1/save',
      nonce: 'n1',
      version: 1,
      payload: () => ({ kind: 'groddle-multiplayer', format: 1, entries: { playerState: JSON.stringify({ pad: 'y'.repeat(12_000) }) } }),
      fetch: fetchFn,
      compress: true,
      debounceMs: 1,
      maxWaitMs: 5,
      writeTimeoutMs: 25,
    });
    sync.changed();
    await sync.flush(); // timeout #1 (gzip)
    await sync.flush(); // timeout #2 (gzip) -> disables gzipAllowed
    const finalState = await sync.flush(); // attempt #3 -> plain JSON succeeds
    assert.equal(finalState, 'saved');
    assert.equal(calls, 3);
    assert.equal(seenHeaders[0]['X-Groddle-Encoding'], 'gzip');
    assert.equal(seenHeaders[1]['X-Groddle-Encoding'], 'gzip');
    assert.equal(seenHeaders[2]['X-Groddle-Encoding'], undefined);
    assert.equal(seenHeaders[2]['Content-Type'], 'application/json');
  });
});

describe('W188: Faster in Safari tip for iPad/iPhone Chrome (CriOS)', () => {
  it('detects CriOS on iPad as iosOtherBrowser and shows IOS_SAFARI_TIP_TEXT with no dashes', () => {
    for (const t of Object.values(IOS_SAFARI_TIP_TEXT)) assert.doesNotMatch(t, /[–—]/);
    assert.equal(iosSafari({ userAgent: IPAD_CHROME }), false);
    assert.equal(iosOtherBrowser({ userAgent: IPAD_CHROME }), true);
    assert.equal(iosOtherBrowser({ userAgent: IPAD_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 }), false);
    assert.equal(iosOtherBrowser({ userAgent: DESKTOP_CHROME }), false);
    assert.equal(homeScreenTipKind({ nav: { userAgent: IPAD_CHROME } }), 'use-safari');
    assert.equal(homeScreenTipKind({ nav: { userAgent: IPAD_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 } }), 'home-screen');
    assert.equal(homeScreenTipKind({ nav: { userAgent: IPAD_CHROME }, dismissed: true }), null);

    const doc = fakeDoc();
    let stored = null;
    const store = { get: () => stored, set: (v) => { stored = String(v); } };
    const win = { navigator: { userAgent: IPAD_CHROME }, matchMedia: () => ({ matches: false }), location: { search: '' } };
    const tip = mountHomeScreenTip(doc, { host: doc.body, win, store });
    assert.ok(tip);
    assert.equal(tip.dataset.tipKind, 'use-safari');
    assert.match(tip.all().map((n) => n.textContent).join(' '), /Faster in Safari/);
    const close = tip.all().find((n) => n.dataset?.homeScreenTipClose === '');
    assert.equal(close.textContent, HOME_SCREEN_TEXT.close);
    close.fire('click');
    assert.equal(stored, '1');
    assert.equal(mountHomeScreenTip(fakeDoc(), { win, store }), null);
  });
});
