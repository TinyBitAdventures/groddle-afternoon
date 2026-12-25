/**
 * Regression tests for the 4 scoped fixes:
 * - #1401: Cebarkul hanging vine ladder override + game.js ladder top clamp at wall.yTop
 * - #1399: Bead of Nyanite Necklace "Acquire 17 of them" typo fix (drop tables + catalog + encyclopedia)
 * - I516:  Testers' Lab "Lab Guide" banner button & modal (plain copy, zero em/en dashes, zero dev refs)
 * - #1400: Boot render-probe Simple Graphics offer banner, broadened WebKit / Apple GPU upload guard,
 *          and R54 render-stack reset in guardTickerRender
 *
 * Run: node --test tests/batch-1399-1400-1401-i516.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function makeFakeDoc() {
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  const byId = new Map();
  const track = (node) => {
    const origAppend = node.append.bind(node);
    node.append = (...kids) => {
      for (const k of kids) {
        if (k && typeof k === 'object' && k.id) byId.set(k.id, k);
      }
      return origAppend(...kids);
    };
    const origAppendChild = node.appendChild.bind(node);
    node.appendChild = (kid) => {
      if (kid && typeof kid === 'object' && kid.id) byId.set(kid.id, kid);
      return origAppendChild(kid);
    };
    return node;
  };
  track(head);
  track(body);
  const doc = {
    baseURI: 'https://groddle.localhost/',
    head,
    body,
    listeners: new Map(),
    createElement: (t) => track(new FakeEl(t)),
    createTextNode: (t) => ({ text: t }),
    getElementById: (id) => byId.get(id) || null,
    querySelector: () => null,
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, []);
      this.listeners.get(ev).push(fn);
    },
  };
  return doc;
}

globalThis.document ??= makeFakeDoc();
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
globalThis.PIXI = new Proxy(
  { Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.Image ??= class { set src(_) {} };

const { DROP_ITEMS } = await import('../public/js/drop-tables-data.js?v=c696dc0a');
const { ITEM_TEXT_OVERRIDES, readGsjsItem } = await import('../tools/catalog/build.mjs');
const {
  RENDER_PROBE_SIMPLE_DISMISS,
  RENDER_PROBE_SIMPLE_LABEL,
  RENDER_PROBE_SIMPLE_TEXT,
  RENDER_PROBE_SIMPLE_TITLE,
  mountRenderProbeSimpleBanner,
  shouldOfferSimpleForRenderProbe,
} = await import('../public/js/simple-graphics.js?v=e9076e8c');
const { shouldGuardImageUploads } = await import('../public/js/textures.js?v=68c7cf1a');
const { guardTickerRender, resetRenderState } = await import('../public/js/pixi-fixes.js?v=61fd7b8a');
const { TESTER_LAB_GUIDE, TESTER_LAB_TEXT, TESTER_LAB_TSID } = await import('../public/js/tester-lab.js?v=2c033b96');
const { closeModal, openGuideModal, testerLabFeature } = await import('../public/js/features/tester-lab-feature.js?v=d6312aea');

const findAll = (node, pred, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const child of node.children || []) findAll(child, pred, out);
  return out;
};

describe('#1401: ladder top clamp in game.js', () => {
  it('clamps climbing at wall.yTop instead of wall.yTop + 4 / wall.yTop + 2', () => {
    const game = read('public/game.js');
    assert.match(game, /if \(player\.y <= wall\.yTop && up\)/);
    assert.match(game, /player\.y = wall\.yTop;\s*\n\s*player\.vy = 0;/);
    assert.match(game, /player\.y = clamp\(player\.y, wall\.yTop, wall\.yBot\);/);
    assert.doesNotMatch(game, /wall\.yTop \+ 4/);
    assert.doesNotMatch(game, /wall\.yTop \+ 2/);
  });
});

describe('#1399: Bead of Nyanite Necklace "Acquire 17 of them" typo fix', () => {
  it('fixes the typo in drop-tables-data.js, encyclopedia HTML, data.json, and facts.json', () => {
    const desc = DROP_ITEMS.artifact_necklace_amazonite_piece.desc;
    assert.match(desc, /Acquire 17 of them/);
    assert.doesNotMatch(desc, /Aquire/);

    const html = read('public/encyclopedia/items/artifact_necklace_amazonite_piece/index.html');
    assert.match(html, /Acquire 17 of them/);
    assert.doesNotMatch(html, /Aquire/);

    const data = JSON.parse(read('public/encyclopedia/items/data.json'));
    const rows = Array.isArray(data) ? data : (data.items || []);
    const bead = rows.find((r) => r.id === 'artifact_necklace_amazonite_piece');
    assert.ok(bead);
    assert.match(bead.desc, /Acquire 17 of them/);
    assert.doesNotMatch(bead.desc, /Aquire/);

    const facts = JSON.parse(read('public/encyclopedia/items/facts.json'));
    assert.match(facts.artifact_necklace_amazonite_piece, /Acquire 17 of them/);
    assert.doesNotMatch(facts.artifact_necklace_amazonite_piece, /Aquire/);
  });

  it('keeps the override in tools/catalog/build.mjs ITEM_TEXT_OVERRIDES', () => {
    assert.ok(ITEM_TEXT_OVERRIDES.artifact_necklace_amazonite_piece);
    const gsjs = join(root, '..', 'glitch-GameServerJS');
    if (existsSync(gsjs)) {
      const item = readGsjsItem('artifact_necklace_amazonite_piece');
      assert.match(item.desc, /Acquire 17 of them/);
      assert.doesNotMatch(item.desc, /Aquire/);
    }
  });
});

describe('I516: Testers\' Lab quick guide button and modal', () => {
  it('exports crisp plain-language guide copy with zero em-dashes or en-dashes', () => {
    assert.equal(TESTER_LAB_TEXT.guide, 'Lab Guide');
    assert.equal(TESTER_LAB_GUIDE.title, "How The Testers' Lab Works");
    assert.equal(TESTER_LAB_GUIDE.sections.length, 5);
    const allCopy = [
      TESTER_LAB_TEXT.guide,
      TESTER_LAB_TEXT.guideTip,
      TESTER_LAB_GUIDE.title,
      TESTER_LAB_GUIDE.lead,
      ...TESTER_LAB_GUIDE.sections.flatMap((s) => [s.heading, s.body]),
    ].join('\n');
    assert.doesNotMatch(allCopy, /[—–]/, 'no em-dash or en-dash');
    assert.match(allCopy, /Clearance Tiers/);
    assert.match(allCopy, /Home Decorate/);
    assert.match(allCopy, /Change Style/);
    assert.match(allCopy, /Prototype Teleporter/);
    assert.match(allCopy, /DO NOT PRESS/);
  });

  it('renders a Lab Guide button in the Lab banner and opens the guide modal', () => {
    const engine = {
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : ''),
      setData() {},
    };
    openGuideModal(engine);
    const modal = document.getElementById('tester-lab-modal');
    assert.ok(modal, 'modal host mounted');
    assert.equal(modal.hidden, false);
    const dlg = findAll(modal, (n) => n.attrs?.['data-tlab-modal'] === 'guide')[0];
    assert.ok(dlg, 'guide dialog rendered');
    const sections = findAll(dlg, (n) => Boolean(n.attrs?.['data-tlab-guide-section']));
    assert.equal(sections.length, 5);
    closeModal();
    assert.equal(modal.hidden, true);

    // Check Lab Guide button is wired in tester-lab-feature.js HUD banner.
    const src = read('public/js/features/tester-lab-feature.js');
    assert.match(src, /guideBtn\.dataset\.tlabGuide = '1'/);
    assert.match(src, /guideBtn\.textContent = TESTER_LAB_TEXT\.guide/);
    assert.match(src, /bar\.append\(dot, img, title, tierBadge, gravBadge, featBtn, hostEvBtn, protoBtn, clearanceBtn, guideBtn, leaveBtn\)/);
  });
});

describe('#1400: boot rt-failed Simple Graphics offer, WebKit/Apple GPU upload guard, and R54 render-stack reset', () => {
  it('offers Simple Graphics when boot render probe fails (!ok && !plain) or WebGL maxTexture === 0', () => {
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: false, plain: false, api: 'webgl2', maxTexture: 16384 }, backend: 'webgl', simpleOn: false }), true);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: true, plain: true, api: 'webgl2', maxTexture: 0 }, backend: 'webgl', simpleOn: false }), true);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: true, plain: true, api: 'webgl2', maxTexture: 16384 }, backend: 'webgl', simpleOn: false }), false);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: true, plain: true, api: 'webgpu', maxTexture: 0 }, backend: 'webgpu', simpleOn: false }), false);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: false, plain: false, api: 'webgl2', maxTexture: 0 }, backend: 'canvas', simpleOn: false }), false);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: { ok: false, plain: false, api: 'webgl2', maxTexture: 0 }, backend: 'webgl', simpleOn: true }), false);
    assert.equal(shouldOfferSimpleForRenderProbe({ probe: null, backend: 'webgl', simpleOn: false }), false);
  });

  it('mounts a dismissible non-modal banner offering Switch to Simple Graphics with clean copy', () => {
    const copy = [RENDER_PROBE_SIMPLE_TITLE, RENDER_PROBE_SIMPLE_TEXT, RENDER_PROBE_SIMPLE_LABEL, RENDER_PROBE_SIMPLE_DISMISS].join(' ');
    assert.doesNotMatch(copy, /[—–]/);

    const doc = makeFakeDoc();
    let switched = 0;
    let dismissed = 0;
    const banner = mountRenderProbeSimpleBanner(doc, {
      onSimple: () => { switched += 1; },
      onDismiss: () => { dismissed += 1; },
    });
    assert.equal(banner.isShown(), false);
    banner.show();
    assert.equal(banner.isShown(), true);

    const box = doc.getElementById('render-probe-simple-banner');
    assert.ok(box);
    const buttons = findAll(box, (n) => n.tagName === 'BUTTON');
    assert.equal(buttons.length, 2);
    assert.equal(buttons[0].textContent, 'Switch to Simple Graphics');
    assert.equal(buttons[1].textContent, 'Dismiss');

    buttons[0].listeners.click[0]();
    assert.equal(switched, 1);

    buttons[1].listeners.click[0]();
    assert.equal(dismissed, 1);
    assert.equal(banner.isShown(), false);
    assert.equal(banner.isDismissed(), true);
    // Dismissed stays hidden even if show() is called again.
    banner.show();
    assert.equal(banner.isShown(), false);
  });

  it('broadens guardImageUploads to non-phone WebKit and Apple GPU drivers while keeping overrides', () => {
    const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
    const winChrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const appleGlRenderer = {
      gl: {
        RENDERER: 0x1f01,
        getParameter: (p) => (p === 0x1f01 ? 'Apple GPU' : ''),
      },
    };
    const intelGlRenderer = {
      gl: {
        RENDERER: 0x1f01,
        getParameter: (p) => (p === 0x1f01 ? 'ANGLE (Intel, Intel(R) UHD Graphics)' : ''),
      },
    };

    assert.equal(shouldGuardImageUploads({ phone: true, userAgent: winChrome, renderer: intelGlRenderer }), true, 'phones stay on');
    assert.equal(shouldGuardImageUploads({ phone: false, userAgent: macSafari, renderer: intelGlRenderer }), true, 'non-phone Safari/WebKit turns on');
    assert.equal(shouldGuardImageUploads({ phone: false, userAgent: winChrome, renderer: appleGlRenderer }), true, 'non-phone Apple GPU turns on');
    assert.equal(shouldGuardImageUploads({ phone: false, userAgent: winChrome, renderer: intelGlRenderer }), false, 'desktop non-Apple Chrome stays off');
    assert.equal(shouldGuardImageUploads({ phone: false, param: '1', userAgent: winChrome, renderer: intelGlRenderer }), true, 'uploadguard=1 forces on');
    assert.equal(shouldGuardImageUploads({ phone: true, param: '0', userAgent: macSafari, renderer: appleGlRenderer }), false, 'uploadguard=0 forces off');
  });

  it('R54: guardTickerRender resets dangling render-target and filter stacks when render throws', () => {
    const events = [];
    const renderer = {
      renderTarget: {
        _renderTargetStack: [{ id: 'stale-rt' }],
        resetState() { events.push('rt.resetState'); },
      },
      filter: {
        _filterStackIndex: 2,
        _activeFilterData: { id: 'stale-filter' },
        reset() { events.push('filter.reset'); },
      },
      globalUniforms: {
        reset() { events.push('uniforms.reset'); },
      },
      resetState() { events.push('renderer.resetState'); },
    };

    const listeners = [];
    const ticker = {
      remove() {},
      add(fn) { listeners.push(fn); },
    };
    let shouldThrow = true;
    let drawn = 0;
    const app = {
      ticker,
      renderer,
      render() {
        if (shouldThrow) throw new TypeError("Cannot read properties of null (reading 'float32View')");
        drawn += 1;
      },
    };

    const caught = [];
    assert.equal(guardTickerRender({ UPDATE_PRIORITY: { LOW: -25 } }, app, (fn) => {
      try { fn(); } catch (e) { caught.push(e.message); }
    }), true);

    listeners[0]();
    assert.equal(caught.length, 1);
    assert.deepEqual(events, ['rt.resetState', 'filter.reset', 'uniforms.reset', 'renderer.resetState']);
    assert.equal(renderer.renderTarget._renderTargetStack.length, 0);
    assert.equal(renderer.filter._filterStackIndex, 0);
    assert.equal(renderer.filter._activeFilterData, null);

    // Subsequent frame renders cleanly.
    shouldThrow = false;
    listeners[0]();
    assert.equal(drawn, 1);

    // resetRenderState tolerates throwing sub-resets and missing renderer.
    assert.doesNotThrow(() => resetRenderState(null));
    assert.doesNotThrow(() => resetRenderState({
      renderTarget: { resetState() { throw new Error('boom'); } },
      filter: { reset() { throw new Error('boom'); } },
    }));
  });
});
