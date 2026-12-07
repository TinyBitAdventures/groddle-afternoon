/**
 * #1010 (compostghost, 384x748 Brave on a phone, since v0.91/v0.92): the loading card's street picture
 * was very slow. js/screen-fx.js streetTransition gave the box only the sky while #749's paint
 * (game.js paintLoadingStrip: the street's data first, then the strip painted with the hour's sky,
 * then the painted JPEG loaded again) ran, often the whole trip on a throttled phone; and the next
 * streets' prefetch left visited streets out, whose pictures v0.91's new WebP strips had taken out
 * of the cache.
 * Now the plain strip (the cached webp) shows at once over its day sky, the hour's sky goes behind it
 * as soon as it is known, and the painted picture takes its place when made, decoded off the page
 * first so the box never goes back to empty (no flash). The prefetch takes the GPS route's next
 * street first (I365), then unvisited roads, then visited ones, at most four; a street picked on the
 * map to teleport to is fetched while its menu is open.
 * Run: node --test tests/loading-card-1010.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const fx = await import('../public/js/screen-fx.js?v=60c71dd8');
const pre = await import('../public/js/strip-prefetch.js?v=b39767e7');

const PLAIN = 'assets/loading-strips/GA5PPFP86NF2FOS.webp';
const DAY_SKY = 'linear-gradient(180deg, #f9fcc5 0%, #f73100 100%)';
const NIGHT_SKY = 'linear-gradient(180deg, #102040 0%, #301030 100%)';
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function fakeCard() {
  const snap = {
    hidden: true, alt: '', _src: '', style: {}, dataset: {}, complete: false, naturalWidth: 0, onload: null, onerror: null,
    removeAttribute(a) { if (a === 'src') this._src = ''; },
    get src() { return this._src; },
    set src(v) { this._src = v; this.complete = false; this.naturalWidth = 0; },
  };
  const wrap = { hidden: true, style: {}, dataset: {}, closest: () => ({ classList: { add() {}, remove() {} } }) };
  const el = Object.assign(new EventTarget(), {
    dataset: {}, style: {}, hidden: true, setAttribute() {},
    querySelector: (sel) => (sel === '[data-st-snap]' ? snap : sel === '[data-st-snap-wrap]' ? wrap : null),
    classList: { add() {}, remove() {} },
  });
  const load = (ok = true) => {
    snap.complete = true;
    snap.naturalWidth = ok ? 1680 : 0;
    (ok ? snap.onload : snap.onerror)?.();
  };
  return { el, snap, wrap, load };
}

/** Pictures decoded off the page (the swap's Image): `fail` lists srcs that do not load. */
async function withFakeDom(fn, { fail = [] } = {}) {
  const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, window: globalThis.window, Image: globalThis.Image, revoke: URL.revokeObjectURL };
  globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.window = new EventTarget();
  const decoded = [];
  globalThis.Image = class {
    decode() {
      decoded.push(this.src);
      return fail.includes(this.src) ? Promise.reject(new Error('no')) : Promise.resolve();
    }
  };
  URL.revokeObjectURL = () => {};
  try {
    return await fn(decoded);
  } finally {
    Object.assign(globalThis, { document: saved.document, requestAnimationFrame: saved.raf, window: saved.window, Image: saved.Image });
    URL.revokeObjectURL = saved.revoke;
  }
}

describe('#1010: the card shows the plain strip at once, then the painted one with no flash', () => {
  it('a slow paint (a throttled phone): the plain strip over its sky at once, the hour\'s sky behind it, then the swap', async () => {
    await withFakeDom(async (decoded) => {
      const { el, snap, wrap, load } = fakeCard();
      let finish;
      let sky;
      const looks = [];
      const states = [];
      await fx.runStreetTransition(el, {
        toLabel: 'Navran Dissent',
        loadingImg: PLAIN,
        snapSky: DAY_SKY,
        paintSnap: ({ onSky }) => new Promise((done) => { sky = onSky; finish = done; }),
        holdMs: 0,
        onMid: async () => {
          looks.push({ src: snap.src, bg: snap.style.background, state: wrap.dataset.snapState });
          load();
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
          sky(NIGHT_SKY);
          looks.push({ bg: snap.style.background });
          const watch = setInterval(() => states.push(wrap.dataset.snapState), 0);
          finish({ url: 'blob:painted', sky: 'night' });
          await tick(10);
          clearInterval(watch);
          looks.push({ src: snap.src, state: wrap.dataset.snapState, sky: el.dataset.stSky });
        },
      });
      assert.deepEqual(looks, [
        { src: PLAIN, bg: DAY_SKY, state: 'pending' },
        { src: PLAIN, state: 'shown' },
        { bg: NIGHT_SKY },
        { src: 'blob:painted', state: 'shown', sky: 'night' },
      ], 'before: the box stayed on the sky with no picture until the paint ended');
      assert.ok(states.length > 0 && states.every((s) => s === 'shown'), `never back to an empty box (${states})`);
      assert.deepEqual(decoded, ['blob:painted'], 'decoded off the page before it is put in');
    });
  });

  it('the paint done before the plain strip loaded: the painted one shows', async () => {
    await withFakeDom(async () => {
      const { el, snap, wrap, load } = fakeCard();
      const looks = [];
      await fx.runStreetTransition(el, {
        toLabel: 'Navran Dissent', loadingImg: PLAIN, snapSky: DAY_SKY, holdMs: 0,
        paintSnap: async () => ({ url: 'blob:fast', sky: 'day' }),
        onMid: async () => {
          await tick(2);
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
          load();
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
        },
      });
      assert.deepEqual(looks, [{ src: 'blob:fast', state: 'pending' }, { src: 'blob:fast', state: 'shown' }]);
    });
  });

  it('a painted picture that will not decode leaves the plain strip; no paint and no plain strip drops the box', async () => {
    await withFakeDom(async () => {
      const { el, snap, wrap, load } = fakeCard();
      const looks = [];
      let painted;
      const gate = new Promise((r) => { painted = r; });
      await fx.runStreetTransition(el, {
        toLabel: 'Navran Dissent', loadingImg: PLAIN, snapSky: DAY_SKY, holdMs: 0,
        paintSnap: async () => { await gate; return { url: 'blob:bad', sky: 'night' }; },
        onMid: async () => {
          load();
          painted();
          await tick(10);
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
        },
      });
      assert.deepEqual(looks, [{ src: PLAIN, state: 'shown' }]);
    }, { fail: ['blob:bad'] });
    await withFakeDom(async () => {
      const { el, wrap, load } = fakeCard();
      const looks = [];
      let painted;
      const gate = new Promise((r) => { painted = r; });
      await fx.runStreetTransition(el, {
        toLabel: 'Navran Dissent', loadingImg: PLAIN, snapSky: DAY_SKY, holdMs: 0,
        paintSnap: async () => { await gate; return null; },
        onMid: async () => {
          load(false);
          looks.push(wrap.hidden);
          painted();
          await tick(10);
          looks.push({ wrap: wrap.hidden, snap: el.dataset.stSnap });
        },
      });
      assert.deepEqual(looks, [false, { wrap: true, snap: 'none' }], 'the plain strip failing waits for the paint');
    });
  });
});

describe('#1010: the prefetch warms the GPS route\'s next street and visited roads, still capped', () => {
  const street = {
    tsid: 'GX',
    signposts: [{ connects: [{ tsid: 'LA1' }, { tsid: 'LA2' }] }, { connects: [{ tsid: 'LB1' }] }],
    doors: [{ connect: { tsid: 'LD1' } }],
  };
  const resolve = (t) => ({ tsid: t, local: `${t}.webp` });
  it('route next first (visited or not), unvisited roads, then visited ones; at most four', () => {
    const visited = (t) => t === 'LA1' || t === 'LR';
    const rows = pre.nextStripTsids(street, { resolve, visited, first: ['LR'] });
    assert.deepEqual(rows.map((r) => r.tsid), ['LR', 'LB1', 'LD1', 'LA2'], 'before: visited streets never fetched, the route ignored');
    assert.deepEqual(pre.nextStripTsids(street, { resolve, visited: () => true }).map((r) => r.tsid), ['LA1', 'LB1', 'LD1', 'LA2']);
    assert.deepEqual(pre.nextStripTsids(street, { resolve, first: ['', 'LY', 'GX'] }).map((r) => r.tsid), ['LY', 'LA1', 'LB1', 'LD1'], 'not this street, no blanks');
  });
  it('game.js: the route\'s next street goes first; a teleport target is fetched when its map menu opens', () => {
    const game = read('public/game.js');
    assert.match(game, /const routeNext = features\.query\('mapRoute', 'next', null, engine\) \|\| '';\n\s*const rows = nextStripTsids\(street, \{[^}]*first: \[routeNext\] \}\);/);
    assert.match(game, /if \(tp\.ok\) warmStreetStrip\(street\.tsid\);/);
    assert.match(game, /function warmStreetStrip\(tsid\) \{[\s\S]*?stripPrefetchAllowed\(globalThis\.navigator\)[\s\S]*?preloadStrip\(row\);/);
    assert.match(read('public/js/features/map-routes-feature.js'), /if \(action === 'next'\) return state\.route \? currentStep\(engine\)\.next \|\| '' : '';/);
  });
});
