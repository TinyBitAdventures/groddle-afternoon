/**
 * #1550: the group hall vault's "Change vault style" opened a picker nobody saw online.
 * openVaultStylePicker built an .hx-win but never loaded the hall-extras sheet (ensureCss); only the
 * bank / Groups window and a crest chat circle did. The solo demo opens the bank at boot, so it always
 * had the sheet; an online decorator who had not opened the bank got an unstyled box appended to
 * <body>, under the canvas. The picker now loads the sheet itself and mounts where the bank window
 * does (#game-root, else body). Decorate's button (group-hall-social-feature) opens the same picker.
 *
 * Run: node --test tests/vault-style-picker-1550.test.js
 * Chrome part: GRODDLE_BROWSER_LOCK=$HOME/.cache/groddle/locks/browser node --test --test-concurrency=1 tests/vault-style-picker-1550.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

// The vault's sprite loads its art through js/textures.js, which reads globalThis.PIXI.
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const root = join(import.meta.dirname, '..');
const src = readFileSync(join(root, 'public/js/features/hall-extras-feature.js'), 'utf8');

class DomEl extends FakeEl {
  constructor(tag) {
    super(tag);
    this.className = '';
    this.parent = null;
    this.isConnected = false;
  }
  append(...kids) {
    for (const k of kids) {
      if (k && typeof k === 'object') {
        k.parent = this;
        k.isConnected = true;
      }
      this.children.push(k);
    }
  }
  remove() {
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
      this.parent = null;
    }
    this.isConnected = false;
  }
}

describe('#1550 vault style picker (source)', () => {
  it('openVaultStylePicker loads the hall-extras sheet itself and mounts like the bank window', () => {
    const body = src.slice(src.indexOf('function openVaultStylePicker('), src.indexOf('function syncVault('));
    assert.ok(body.length > 100, 'function found');
    assert.match(body, /ensureCss\(\)/, 'the picker relies on .hx-win CSS');
    assert.match(body, /getElementById\('game-root'\) \|\| document\.body\)\.append\(box\)/);
  });
});

describe('#1550 online: Change vault style before the bank was ever opened', () => {
  const docBefore = globalThis.document;
  const pixiBefore = globalThis.PIXI;
  const imageBefore = globalThis.Image;
  after(() => {
    if (docBefore === undefined) delete globalThis.document;
    else globalThis.document = docBefore;
    globalThis.PIXI = pixiBefore;
    globalThis.Image = imageBefore;
  });

  it('the picker loads the sheet and opens inside #game-root', async () => {
    const head = new DomEl('head');
    const body = new DomEl('body');
    const gameRoot = new DomEl('div');
    gameRoot.attrs.id = 'game-root';
    body.append(gameRoot);
    globalThis.PIXI = testPixi;
    globalThis.Image ??= class { set src(_) {} };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      head,
      body,
      createElement: (t) => new DomEl(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      getElementById: (id) => (id === 'game-root' ? gameRoot : id === 'hall-extras-css' ? head.children.find((c) => c.id === 'hall-extras-css') || null : null),
      querySelectorAll: () => [],
    };

    const { hallExtrasFeature } = await import('../public/js/features/hall-extras-feature.js?v=b7aa56f8');
    // Online: no hall demo, the server's hello turned stage 3 on, the player may decorate the hall.
    const client = { state: 'online', me: { hallExtras: true }, on() {} };
    const engine = {
      mode: 'multiplayer',
      PIXI: testPixi,
      entityLayer: new Display(),
      register: () => ({}),
      setData() {},
      query: (k) => (k === 'realtimeClient' ? client : k === 'hallCanDecorate' ? true : null),
    };
    hallExtrasFeature.hallRoomShown({ job: 'hall_job', group: 7, groundY: 500, width: 1500 }, engine);
    assert.equal(head.children.length, 0, 'no sheet yet: the bank was never opened');

    assert.equal(hallExtrasFeature.openHallVaultStyle(engine), true, 'the picker opened');
    assert.ok(head.children.some((c) => c.id === 'hall-extras-css'), 'the hall-extras sheet is loaded');
    const box = gameRoot.children.find((c) => 'data-hx-vault-style-picker' in c.attrs);
    assert.ok(box, 'picker mounted in #game-root');
    assert.equal(body.children.filter((c) => 'data-hx-vault-style-picker' in (c.attrs || {})).length, 0, 'not on body');
    hallExtrasFeature.onStreetClear(engine);
  });
});

let chromium = null;
try { chromium = createRequire(join(root, 'package.json'))('playwright').chromium; } catch { /* none */ }

describe('#1550 in Chrome: Change vault style before the bank was ever opened', { skip: !chromium && 'no playwright' }, () => {
  it('the picker shows on screen', { timeout: 300_000 }, async () => {
    const { openBrowser } = await import(join(root, 'tools/qa/browser.mjs'));
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    const chrome = await openBrowser({ label: 'vault-style-picker-1550', waitMs: 240_000 });
    const server = await startServer({ root: join(root, 'public') });
    try {
      const tab = await (await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&questoffer=off&halldemo=bank&hallstart=room`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'group_hall_vault'), null, { timeout: 30_000 });
      await tab.waitForTimeout(800);
      // Online, nothing opens the bank window at boot, so the sheet is not there yet: close the demo's and take its sheet away.
      await tab.evaluate(() => { document.querySelector('[data-hall-extras] [data-hx-close]')?.click(); document.getElementById('hall-extras-css')?.remove(); });
      await tab.evaluate(() => { const s = window.groddleQA.snapshot(); const v = s.interactables.find((x) => x.classId === 'group_hall_vault'); window.groddleQA.placeAvatar(v.x - 120, s.player.y - 10); });
      await tab.waitForTimeout(700);
      const at = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'group_hall_vault').page);
      await tab.mouse.click(at.x, at.y - 60);
      await tab.waitForTimeout(400);
      await tab.locator('#verb-menu button', { hasText: 'Change vault style' }).first().click({ timeout: 5000 });
      await tab.waitForTimeout(700);
      const r = await tab.evaluate(() => {
        const n = document.querySelector('[data-hx-vault-style-picker]');
        const b = n?.getBoundingClientRect();
        return b ? { top: b.top, bottom: b.bottom, vh: innerHeight, pos: getComputedStyle(n).position, inRoot: Boolean(n.closest('#game-root')) } : null;
      });
      assert.ok(r, 'picker built');
      assert.equal(r.pos, 'fixed', 'styled as an .hx-win');
      assert.ok(r.inRoot, 'mounted in #game-root');
      assert.ok(r.top < r.vh && r.bottom > 0 && r.top >= 0, `picker on screen: top ${Math.round(r.top)} of ${r.vh}`);
      if (process.env.SHOT_1550) await tab.screenshot({ path: process.env.SHOT_1550 });
    } finally { await chrome.close(); await server.stop(); }
  });
});
