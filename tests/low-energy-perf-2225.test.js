/**
 * #2225: Low Energy GPU/CPU perf & reflow thrash.
 * - Replaces main-thread-painting box-shadow keyframe animations (hud-ring-pulse, vital-pulse,
 *   favor-ready-glow, buff-breathe) with GPU-compositor-only transform + opacity animations.
 * - Adds contain: strict and will-change: opacity to .low-energy-edges and pauses its continuous
 *   animation in Lite/Safe graphics (html[data-lite-memory="1"]).
 * - Batches all DOM reads before style writes in low-energy.js place(), caches written style strings
 *   to skip redundant writes, and replaces the 250 ms setInterval with ResizeObserver / resize events.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { mountLowEnergy } from '../public/js/ui/low-energy.js?v=1a106a60';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const lowEnergySrc = readFileSync(new URL('../public/js/ui/low-energy.js', import.meta.url), 'utf8');

function extractKeyframes(stylesheet, name) {
  const start = stylesheet.indexOf(`@keyframes ${name}`);
  assert.ok(start !== -1, `@keyframes ${name} exists in style.css`);
  let depth = 0;
  let open = -1;
  for (let i = start; i < stylesheet.length; i += 1) {
    if (stylesheet[i] === '{') {
      if (open === -1) open = i;
      depth += 1;
    } else if (stylesheet[i] === '}') {
      depth -= 1;
      if (depth === 0 && open !== -1) return stylesheet.slice(open + 1, i);
    }
  }
  throw new Error(`unclosed @keyframes ${name}`);
}

describe('#2225 low energy GPU/CPU perf & reflow thrash', () => {
  it('replaces box-shadow keyframe animations with compositor-only transform/opacity', () => {
    for (const name of ['hud-ring-pulse', 'vital-pulse', 'favor-ready-glow', 'buff-breathe']) {
      const body = extractKeyframes(css, name);
      assert.doesNotMatch(body, /box-shadow\s*:/, `@keyframes ${name} must not animate box-shadow`);
      assert.match(body, /\b(transform|opacity)\s*:/, `@keyframes ${name} animates compositor properties`);
    }
  });

  it('isolates .low-energy-edges and pauses its animation in Lite/Safe graphics', () => {
    const rule = css.match(/\.low-energy-edges\s*\{([^}]*)\}/);
    assert.ok(rule, '.low-energy-edges rule exists');
    assert.match(rule[1], /contain:\s*strict\b/);
    assert.match(rule[1], /will-change:\s*opacity\b/);
    assert.match(css, /html\[data-lite-memory="1"\]\s+\.low-energy-edges\s*\{[^}]*animation:\s*none\b/);
  });

  it('low-energy.js has no 250ms setInterval polling and batches all DOM reads before style writes', () => {
    assert.doesNotMatch(lowEnergySrc, /\bsetInterval\s*\(/, 'no unconditional setInterval polling');

    const ops = [];
    const makeStyle = (label) => {
      const store = {};
      return new Proxy(store, {
        set(target, prop, val) {
          ops.push(`write:${label}.${String(prop)}=${val}`);
          target[prop] = val;
          return true;
        },
        get(target, prop) {
          return target[prop];
        },
      });
    };

    const rects = {
      root: { top: 0, left: 0, right: 1280, bottom: 720, width: 1280, height: 720 },
      row: { top: 640, left: 200, right: 1080, bottom: 700, width: 880, height: 60 },
      bag: { top: 520, left: 200, right: 1080, bottom: 630, width: 880, height: 110 },
      canvas: { top: 0, left: 0, right: 1280, bottom: 720, width: 1280, height: 720 },
    };

    let bagHidden = true;
    const makeEl = (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        attrs: {},
        dataset: {},
        children: [],
        hidden: false,
        textContent: '',
        _offsetWidth: 160,
        style: makeStyle(tag),
        setAttribute(k, v) {
          this.attrs[k] = String(v);
          if (k === 'class') this.style = makeStyle(String(v));
        },
        append(...kids) { this.children.push(...kids); },
        addEventListener() {},
        get offsetWidth() {
          ops.push(`read:${this.attrs.class || tag}.offsetWidth`);
          return this._offsetWidth;
        },
      };
      return node;
    };

    const packRow = {
      getBoundingClientRect() { ops.push('read:pack-row.rect'); return { ...rects.row }; },
    };
    const packBag = {
      get hidden() { return bagHidden; },
      set hidden(v) { bagHidden = v; },
      getBoundingClientRect() { ops.push('read:pack-bag.rect'); return { ...rects.bag }; },
    };
    const canvas = {
      getBoundingClientRect() { ops.push('read:canvas.rect'); return { ...rects.canvas }; },
    };

    const resizeCallbacks = [];
    const observed = [];
    let disconnected = 0;
    class FakeResizeObserver {
      constructor(cb) { this.cb = cb; resizeCallbacks.push(cb); }
      observe(el) { observed.push(el); }
      disconnect() { disconnected += 1; }
    }

    const winListeners = new Map();
    const fakeWin = {
      ResizeObserver: FakeResizeObserver,
      addEventListener(type, fn) { winListeners.set(type, fn); },
      removeEventListener(type, fn) { if (winListeners.get(type) === fn) winListeners.delete(type); },
    };

    const root = {
      children: [],
      append(...kids) { this.children.push(...kids); },
      getBoundingClientRect() { ops.push('read:root.rect'); return { ...rects.root }; },
      querySelector(sel) { return sel === 'canvas' ? canvas : null; },
    };

    const doc = {
      defaultView: fakeWin,
      documentElement: {
        dataset: { ui: 'modern' },
        classList: { contains: () => false },
      },
      createElement: makeEl,
      getElementById(id) {
        if (id === 'pack-row') return packRow;
        if (id === 'pack-bag') return packBag;
        return null;
      },
      querySelector() { return null; },
    };

    const prevRAF = globalThis.requestAnimationFrame;
    const prevCAF = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (cb) => { cb(); return 1; };
    globalThis.cancelAnimationFrame = () => {};

    try {
      const api = mountLowEnergy({ root, eat: () => {}, doc });
      assert.ok(api);

      // First critical sync: all reads must happen before any write.
      ops.length = 0;
      api.sync(50, 1000);
      const firstWrite = ops.findIndex((o) => o.startsWith('write:'));
      const lastRead = ops.findLastIndex((o) => o.startsWith('read:'));
      assert.ok(firstWrite > 0, `expected style writes, got ${JSON.stringify(ops)}`);
      assert.ok(lastRead < firstWrite, `reads must precede all writes (zero layout thrash): ${JSON.stringify(ops)}`);
      assert.ok(observed.includes(root), 'ResizeObserver observes #game-root');
      assert.ok(winListeners.has('resize'), 'window resize listener attached while visible');

      // Second sync with unchanged layout: ZERO style writes.
      ops.length = 0;
      api.sync(49, 1000);
      const writesOnSameLayout = ops.filter((o) => o.startsWith('write:'));
      assert.deepEqual(writesOnSameLayout, [], `unchanged layout must write 0 styles, wrote ${JSON.stringify(writesOnSameLayout)}`);

      // Opening pack-bag changes pill bottom; ResizeObserver triggers one update (still read-then-write).
      bagHidden = false;
      ops.length = 0;
      for (const cb of resizeCallbacks) cb();
      const bagWrites = ops.filter((o) => o.startsWith('write:'));
      assert.equal(bagWrites.length, 1, `only bottom changed when bag opened: ${JSON.stringify(bagWrites)}`);
      assert.match(bagWrites[0], /pill\.bottom=208px/);

      // Returning to ok energy disconnects observers and removes resize listener.
      api.sync(500, 1000);
      assert.ok(disconnected >= 1, 'ResizeObserver disconnected when hidden');
      assert.equal(winListeners.has('resize'), false, 'window resize listener removed when hidden');
    } finally {
      globalThis.requestAnimationFrame = prevRAF;
      globalThis.cancelAnimationFrame = prevCAF;
    }
  });
});
