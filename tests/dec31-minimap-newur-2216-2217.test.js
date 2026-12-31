/**
 * Dec 31 regressions (#2216a, #2217):
 * - #2216a: minimap snapshot backdrop must not draw fallback platform strokes under a transparent sky,
 *   and game.js must sync streetPlatforms immediately when assigning currentStreet before async awaits.
 * - #2217: Unnu Slight confetti uses viewport height (not hardcoded 620 px), and seasonal party hats
 *   dress player-owned home and visited yard Chickens while manual Pot Luck Day dressing stays street-only.
 * Run: node --test tests/dec31-minimap-newur-2216-2217.test.js
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStreetMinimap, drawLinesPicture } from '../public/js/ui/street-minimap.js?fresh=dec31-2216-2217';
import { newUrFeature } from '../public/js/features/new-ur-feature.js?fresh=dec31-2216-2217';
import { PARTY_STREET } from '../public/js/new-ur.js?fresh=dec31-2216-2217';
import { POT_LUCK_LINES } from '../public/js/pot-luck.js?fresh=dec31-2216-2217';
import { potLuckFeature } from '../public/js/features/pot-luck-feature.js?fresh=dec31-2216-2217';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

function fakeEl(tag = 'div', ctxLog = null) {
  const listeners = {};
  const el = {
    tagName: tag.toUpperCase(),
    hidden: false,
    inert: false,
    dataset: {},
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    attrs: {},
    children: [],
    parentElement: null,
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      contains(c) { return this.set.has(c); },
      toggle(c, on) { if (on ?? !this.set.has(c)) this.set.add(c); else this.set.delete(c); },
    },
    sel: new Map(),
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = ''; },
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    append(...kids) { for (const k of kids) { k.parentElement = el; el.children.push(k); } },
    prepend(...kids) { el.append(...kids); },
    replaceChildren() { el.children = []; },
    remove() {},
    contains: () => false,
    closest: () => null,
    focus() {},
    querySelector(s) { if (!el.sel.has(s)) el.sel.set(s, fakeEl('div', ctxLog)); return el.sel.get(s); },
    querySelectorAll: () => [],
    decode: () => Promise.resolve(),
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 192, bottom: 100, width: 192, height: 100 }),
    clientWidth: 192,
    offsetWidth: 0,
    set innerHTML(v) { el._html = v; },
    get innerHTML() { return el._html || ''; },
  };
  if (tag === 'canvas') {
    el.width = 300;
    el.height = 150;
    el.ops = [];
    const push = (op) => {
      el.ops.push(op);
      if (ctxLog) ctxLog.push(op);
    };
    el.getContext = () => ({
      createLinearGradient: () => ({ addColorStop() {} }),
      clearRect: () => push('clearRect'),
      fillRect: () => push('fillRect'),
      beginPath: () => push('beginPath'),
      moveTo: (x, y) => push(['moveTo', x, y]),
      lineTo: (x, y) => push(['lineTo', x, y]),
      stroke: () => push('stroke'),
      drawImage: (img) => push(['drawImage', img]),
    });
    el.toDataURL = () => 'data:image/png;base64,AAAA';
  }
  return el;
}

const makeStreet = (tsid = 'LTJ101134321105') => ({
  tsid,
  bounds: { l: -3000, r: 3000, t: -1200, b: 0 },
  signposts: [],
  gradient: { top: '4477aa', bottom: 'aaccff' },
});

describe('#2216a: minimap snapshot sky and synchronous streetPlatforms sync', () => {
  it('drawLinesPicture draws platforms in fallback mode and skips platform strokes when platforms is empty', () => {
    const s = makeStreet();
    const withPlats = fakeEl('canvas');
    drawLinesPicture(withPlats, s, [{ x1: 0, y1: 680, x2: 6000, y2: 680, pc_perm: -1 }]);
    assert.ok(withPlats.ops.includes('fillRect'));
    assert.ok(withPlats.ops.includes('stroke'), 'fallback lines mode strokes platforms');
    assert.ok(withPlats.ops.some((op) => Array.isArray(op) && op[0] === 'lineTo'));

    const skyOnly = fakeEl('canvas');
    drawLinesPicture(skyOnly, s, []);
    assert.ok(skyOnly.ops.includes('fillRect'), 'sky backdrop is still filled');
    assert.equal(skyOnly.ops.includes('stroke'), false, 'no platform strokes when platforms is []');
    assert.equal(skyOnly.ops.some((op) => Array.isArray(op) && op[0] === 'lineTo'), false);
  });

  it('setPicture draws only the sky backdrop under a snapshot (no platform lines bleed through sky)', () => {
    const ops = [];
    const doc = {
      createElement: (tag) => fakeEl(tag, tag === 'canvas' ? ops : null),
      documentElement: { clientWidth: 1280 },
      activeElement: null,
    };
    const host = fakeEl('div');
    const view = createStreetMinimap(doc, host, { raf: (fn) => fn(0) });
    const plats = [{ x1: 0, y1: 680, x2: 6000, y2: 680, pc_perm: -1 }];

    // Fallback lines mode before a snapshot exists DOES stroke platforms.
    view.setStreet(makeStreet(), { platforms: plats });
    assert.equal(view.root.dataset.picture, 'lines');
    assert.ok(ops.includes('stroke'), 'fallback lines picture draws platforms before snapshot');

    // Once a snapshot arrives, setPicture clears and paints only the sky gradient + snapshot image.
    ops.length = 0;
    const snap = fakeEl('canvas');
    assert.equal(view.setPicture(snap), true);
    assert.equal(view.root.dataset.picture, 'snapshot');
    assert.ok(ops.includes('fillRect'), 'sky gradient drawn behind snapshot');
    assert.equal(ops.includes('stroke'), false, 'setPicture never strokes fallback platforms under snapshot');
    assert.equal(ops.some((op) => Array.isArray(op) && op[0] === 'lineTo'), false);
    assert.ok(ops.some((op) => Array.isArray(op) && op[0] === 'drawImage' && op[1] === snap));

    // Re-laying out with keepPicture: true over an existing snapshot also skips platform strokes.
    ops.length = 0;
    view.setStreet(makeStreet(), { platforms: plats, keepPicture: true });
    assert.equal(view.root.dataset.picture, 'snapshot');
    assert.equal(ops.includes('stroke'), false, 'kept snapshot does not redraw platform strokes underneath');

    // Updating platforms in fallback mode redraws lines; in snapshot mode it preserves the snapshot.
    view.setStreet(makeStreet('LB'), { platforms: [] });
    assert.equal(view.root.dataset.picture, 'lines');
    ops.length = 0;
    view.setPlatforms(plats);
    assert.ok(ops.includes('stroke'), 'setPlatforms draws fallback lines when no snapshot exists yet');

    view.setPicture(snap);
    ops.length = 0;
    view.setPlatforms(plats);
    assert.equal(ops.length, 0, 'setPlatforms does not overwrite an existing snapshot');

    view.destroy();
  });

  it('game.js synchronously updates streetPlatforms right after currentStreet = data before awaiting manifests', () => {
    const src = read('public/game.js');
    const idxCurrent = src.indexOf('currentStreet = data;');
    assert.ok(idxCurrent > 0, 'found currentStreet = data;');
    const block = src.slice(idxCurrent, idxCurrent + 1200);
    const idxAwait = block.indexOf('await Promise.all(');
    assert.ok(idxAwait > 0, 'found subsequent await Promise.all');
    const beforeAwait = block.slice(0, idxAwait);
    assert.match(beforeAwait, /streetPlatforms\s*=\s*(?:\[\]|Array\.isArray\(data\.platforms\)\s*\?\s*platformsScreen\(data\)\s*:\s*\[\])/);
  });

  it('street-minimap-feature.js refreshes fallback platforms when platforms finish loading', () => {
    const feat = read('public/js/features/street-minimap-feature.js');
    assert.match(feat, /onStreetEnter\(_street, engine\)/);
    assert.match(feat, /view\.setPlatforms\?\.\(engine\.platforms\)/);
  });
});

describe('#2217: Unnu Slight confetti viewport height and home/yard chicken party hats', () => {
  it('new-ur-feature.js wraps confetti across the full viewport height instead of hardcoded 620 px', () => {
    const feat = read('public/js/features/new-ur-feature.js');
    assert.doesNotMatch(feat, /\bconst h = 620;/, 'hardcoded 620 px height removed');
    assert.match(feat, /engine\.viewHeight/, 'respects engine.viewHeight');
    assert.match(feat, /cam\.viewH/, 'respects engine.camera.viewH');

    // Runtime check: confetti positioned across a 1200 px tall viewport reaches well below 620 px.
    class FakeContainer {
      constructor() { this.children = []; this.destroyed = false; }
      addChild(c) { this.children.push(c); return c; }
      addChildAt(c, i) { this.children.splice(i, 0, c); return c; }
      destroy() { this.destroyed = true; }
    }
    class FakeGraphics {
      constructor() { this.x = 0; this.y = 0; this.alpha = 1; this.rotation = 0; this.visible = true; }
      circle() { return this; }
      rect() { return this; }
      fill() { return this; }
    }

    const fxLayer = new FakeContainer();
    const realDateNow = Date.now;
    // 2026-12-31 12:00 PST (20:00 UTC) -> isNewUrEve is true.
    Date.now = () => Date.parse('2026-12-31T20:00:00Z');
    try {
      const engine = {
        started: true,
        street: { tsid: PARTY_STREET },
        streetTsid: PARTY_STREET,
        PIXI: { Container: FakeContainer, Graphics: FakeGraphics },
        fxLayer,
        camera: { x: 0, y: 100, w: 1400, h: 1100, viewH: 1200 },
        viewWidth: 1400,
        viewHeight: 1200,
        param: () => '',
        setData() {},
      };
      newUrFeature.onStreetEnter(engine.street, engine);
      newUrFeature.onTick(16, 0, engine);
      const layer = fxLayer.children.find((c) => c.label === 'new-ur-party');
      assert.ok(layer, 'party confetti layer mounted on Unnu Slight');
      // child 0 is the dragon glow; remaining visible children are confetti bits.
      const ys = layer.children.slice(1).filter((g) => g.visible).map((g) => g.y);
      assert.ok(ys.length >= 60, 'calm confetti bits are visible');
      const maxY = Math.max(...ys);
      assert.ok(maxY > 100 + 750, `expected confetti to span 1200 px height (maxY=${Math.round(maxY)})`);
      newUrFeature.onStreetClear();
    } finally {
      Date.now = realDateNow;
    }
  });

  describe('pot-luck-feature.js seasonal party_hat on home/yard chickens vs street-only manual Pot Luck dressing', () => {
    const prevPIXI = globalThis.PIXI;

    class FakeAnimatedSprite {
      constructor(frames) {
        this._textures = frames;
        this.currentFrame = 0;
        this.playing = true;
        this.destroyed = false;
      }
      get textures() { return this._textures; }
      set textures(v) { this._textures = v; }
      gotoAndPlay(f) { this.currentFrame = f; this.playing = true; }
      gotoAndStop(f) { this.currentFrame = f; this.playing = false; }
    }

    const wrapOf = (spr) => {
      const sym = Object.getOwnPropertySymbols(spr).find((s) => s.description === 'potLuckCostume');
      return sym ? spr[sym] : null;
    };

    beforeEach(() => {
      potLuckFeature._reset();
      globalThis.PIXI = { Texture: { EMPTY: { empty: true } } };
    });

    afterEach(() => {
      potLuckFeature._reset();
      globalThis.PIXI = prevPIXI;
    });

    it('applies seasonal party_hat to owned home and visited yard chickens as well as wild street chickens, then removes it when the season ends', () => {
      const wild = { classId: 'npc_chicken', classIndex: 0, state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };
      const owned = { classId: 'npc_chicken', featureId: 'animal-husbandry', state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };
      const yard = { classId: 'npc_chicken', yardVisit: true, state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };
      const piggy = { classId: 'npc_piggy', featureId: 'animal-husbandry', state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };

      let seasonal = 'party_hat';
      const engine = {
        mode: 'solo',
        streetTsid: 'RH_HOME_EXT',
        inv: {},
        interactables: [wild, owned, yard, piggy],
        query(name) {
          if (name === 'seasonOn') return false;
          if (name === 'chickenCostume') return seasonal;
          return null;
        },
        setData() {},
        save() {},
      };

      potLuckFeature.onTick(16, 1000, engine);
      assert.equal(wrapOf(wild.sprite)?.costume, 'party_hat', 'wild street chicken wears party_hat');
      assert.equal(wrapOf(owned.sprite)?.costume, 'party_hat', 'player-owned home chicken wears party_hat');
      assert.equal(wrapOf(yard.sprite)?.costume, 'party_hat', 'visited yard chicken wears party_hat');
      assert.equal(wrapOf(piggy.sprite), null, 'non-chicken animal is untouched');

      seasonal = '';
      potLuckFeature.onTick(16, 1100, engine);
      assert.equal(wrapOf(wild.sprite)?.costume, '', 'wild street chicken removes party_hat');
      assert.equal(wrapOf(owned.sprite)?.costume, '', 'player-owned home chicken removes party_hat');
      assert.equal(wrapOf(yard.sprite)?.costume, '', 'visited yard chicken removes party_hat');
    });

    it('keeps manual Pot Luck Day dressing verbs and actions strictly limited to wild street chickens', () => {
      const owned = { classId: 'npc_chicken', featureId: 'animal-husbandry', state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };
      const yard = { classId: 'npc_chicken', yardVisit: true, state: {}, sprite: new FakeAnimatedSprite([globalThis.PIXI.Texture.EMPTY]) };
      const lines = [];
      const engine = {
        mode: 'solo',
        streetTsid: 'RH_HOME_EXT',
        inv: { turkey_tailfan: 1 },
        interactables: [owned, yard],
        query(name, arg) {
          if (name === 'seasonOn') return arg === 'pot_luck_day';
          if (name === 'chickenCostume') return '';
          return null;
        },
        toast: (m) => lines.push(m),
        pushActivity() {},
        playSound() {},
        setData() {},
        save() {},
      };

      // Verbs on owned/yard chickens stay disabled with streetOnly reason.
      const ownedRows = potLuckFeature.extraVerbs(owned, engine);
      assert.equal(ownedRows.length, 1);
      assert.equal(ownedRows[0].enabled, false);
      assert.equal(ownedRows[0].reason, POT_LUCK_LINES.streetOnly);

      const yardRows = potLuckFeature.decorateVerbs(yard, [], engine);
      assert.equal(yardRows.length, 1);
      assert.equal(yardRows[0].enabled, false);
      assert.equal(yardRows[0].reason, POT_LUCK_LINES.streetOnly);

      // Attempting to dress an owned or yard chicken refuses and keeps the item.
      potLuckFeature.runVerbOverride(owned, 'potluck:dress:turkey_tailfan', engine);
      assert.equal(lines.at(-1), POT_LUCK_LINES.streetOnly);
      assert.equal(engine.inv.turkey_tailfan, 1);

      potLuckFeature.runVerbOverride(yard, 'potluck:dress:turkey_tailfan', engine);
      assert.equal(lines.at(-1), POT_LUCK_LINES.streetOnly);
      assert.equal(engine.inv.turkey_tailfan, 1);

      // Pot Luck Day tick does not put Pot Luck costumes on owned/yard chickens.
      potLuckFeature.onTick(16, 1000, engine);
      assert.equal(wrapOf(owned.sprite), null);
      assert.equal(wrapOf(yard.sprite), null);
    });
  });
});
