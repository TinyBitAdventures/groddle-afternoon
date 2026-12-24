/**
 * #749 on the loading card (ours; Austin 2026-12-02, with a picture of the live card entering
 * Gregarious Grange: "The loading image preview, can we match the sky to be the current in-game sky
 * color: day/night/sunset and etc."). The card's street picture had the street's daytime sky painted
 * in at every hour. Each strip (tools/loading-strips/build.mjs) now leaves the sky out; the card
 * paints it with the look the street draws on arrival (sky-clock.js skyLook), tints the far layers
 * by depth and lays the world tint over it, only where the place follows the clock; by day and
 * everywhere else it draws the street's own day sky behind it, the picture the old .jpg was.
 * Run: node --test tests/loading-sky-749.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { farLayerTint, gradientColourAt, mixColour, skyLook } from '../public/js/sky-clock.js?v=1cff67cf';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const GREGARIOUS_GRANGE = 'GLI32G3NUTD100I';
const NIGHT_LIGHT = { opacity: 0.3, color: [18, 28, 68] };
const DUSK_LIGHT = { opacity: 0.17, color: [139, 66, 112] };

// The module is new with this change: before it, every assertion below fails on the import.
const mod = await import('../public/js/loading-sky.js?v=3388f964').catch(() => ({}));
const { composeStripPixels, loadingCardSky, stripDaySkyCss, stripDaySkyStops, upscaleFar } = mod;

describe('#749 on the loading card: the look is the street\'s own on arrival', () => {
  it('the card picks sky-clock\'s look for the destination at that game minute (fails before)', () => {
    assert.equal(typeof loadingCardSky, 'function', 'js/loading-sky.js loadingCardSky');
    const gg = street(GREGARIOUS_GRANGE);
    for (const hour of [23.5, 2, 5.4, 6.5, 7.9, 18.6, 19.5, 20.75]) {
      const sky = loadingCardSky(gg, { hour, light: NIGHT_LIGHT });
      const want = skyLook(gg.gradient.top, gg.gradient.bottom, Math.floor(hour * 60) / 60);
      assert.ok(sky, `hour ${hour} follows the clock`);
      assert.deepEqual(sky.look, want, `hour ${hour}`);
      // The world tint the street gets with it: its opacity times the look's share (game.js updateDametimeChrome).
      assert.equal(sky.tint.opacity, Math.round(NIGHT_LIGHT.opacity * want.worldTint * 1000) / 1000);
      assert.deepEqual(sky.tint.color, NIGHT_LIGHT.color);
    }
  });

  it('daytime and the places that keep their own sky stay untouched', () => {
    const gg = street(GREGARIOUS_GRANGE);
    assert.equal(loadingCardSky(gg, { hour: 12, light: NIGHT_LIGHT }), null, 'day: the street\'s own sky');
    assert.equal(loadingCardSky(gg, { hour: 23, light: NIGHT_LIGHT, on: false }), null, 'NIGHT TINT off');
    assert.equal(loadingCardSky(gg, { hour: 23, light: NIGHT_LIGHT, interior: true }), null, 'indoors');
    assert.equal(loadingCardSky({ ...gg, ownLight: true }, { hour: 23, light: NIGHT_LIGHT }), null, 'its own light');
    assert.equal(loadingCardSky({ ...gg, hubId: '50' }, { hour: 23, light: NIGHT_LIGHT }), null, 'a cave hub');
    assert.equal(loadingCardSky({ ...gg, gradient: { top: '101018', bottom: '202030' } }, { hour: 23, light: NIGHT_LIGHT }), null, 'a dark sky of its own');
    assert.equal(loadingCardSky({ ...gg, homePlace: 'room' }, { hour: 23, light: NIGHT_LIGHT }), null, 'a home\'s room');
    assert.equal(loadingCardSky({ ...gg, homePlace: 'street', ownStars: true }, { hour: 23, light: NIGHT_LIGHT }), null, 'a home style\'s own night');
  });
});

describe('#749 on the loading card: the picture painted', () => {
  // A 4 x 4 strip: the top two rows sky (transparent), near pixels (map 0) and far ones (map 1).
  const w = 4;
  const h = 4;
  const picture = new Uint8ClampedArray(w * h * 4);
  const put = (x, y, rgba) => picture.set(rgba, (y * w + x) * 4);
  for (let y = 2; y < h; y += 1) for (let x = 0; x < w; x += 1) put(x, y, [200, 160, 120, 255]);
  // The far map at half size: its right column far (full depth weight), its left near.
  const fw = 2;
  const fh = 2;
  const far = new Uint8ClampedArray(fw * fh * 4);
  for (const c of [1, 3]) far.set([255, 255, 255, 255], c * 4);
  const day = { top: '80c0f0', bottom: 'e0f0ff', t0: 0.5 };
  const rgb = (out, x, y) => Array.from(out.slice((y * w + x) * 4, (y * w + x) * 4 + 3));
  const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

  it('by day (no look) it is the picture over the street\'s own gradient, as the painted strip was', () => {
    assert.equal(typeof composeStripPixels, 'function', 'js/loading-sky.js composeStripPixels');
    const out = composeStripPixels({ picture, w, h, far, fw, fh, day, sky: null });
    const t = 0.5 + 0.5 * (0.5 / h);
    assert.deepEqual(rgb(out, 0, 0), hex(mixColour(0x80c0f0, 0xe0f0ff, t)));
    assert.deepEqual(rgb(out, 3, 3), [200, 160, 120], 'the far layers untinted by day');
    // A strip reaching above its street (t0 under 0) shows the top colour there.
    const tall = composeStripPixels({ picture, w, h, day: { ...day, t0: -1 }, sky: null });
    assert.deepEqual(rgb(tall, 0, 0), [0x80, 0xc0, 0xf0]);
  });

  it('at night the sky is the look\'s gradient, the far layers take their depth tint, the world tint goes over all', () => {
    const gg = { ...street(GREGARIOUS_GRANGE), gradient: { top: day.top, bottom: day.bottom } };
    const sky = loadingCardSky(gg, { hour: 23, light: NIGHT_LIGHT });
    const noStars = { ...sky, look: { ...sky.look, stars: 0 } };
    const out = composeStripPixels({ picture, w, h, far, fw, fh, day, sky: noStars });
    const f = NIGHT_LIGHT.color.map((c) => 1 - sky.tint.opacity + (sky.tint.opacity * c) / 255);
    const skyRow = hex(gradientColourAt(sky.look.stops, sky.look.at, 0.5 + 0.5 * (0.5 / h)));
    assert.deepEqual(rgb(out, 0, 0), skyRow.map((c, i) => Math.round(c * f[i])));
    // Near (map 0): only the world tint. Far (map 1): farLayerTint at full depth, then the world tint.
    assert.deepEqual(rgb(out, 0, 3), [200, 160, 120].map((c, i) => Math.round(c * f[i])));
    const art = hex(farLayerTint(sky.look.art, 1)).map((c) => c / 255);
    rgb(out, 3, 3).forEach((c, i) => assert.ok(Math.abs(c - [200, 160, 120][i] * art[i] * f[i]) <= 1.5, `far channel ${i}: ${c}`));
  });

  it('the far map is upscaled smoothly (bilinear between cell centres)', () => {
    const up = upscaleFar(far, fw, fh, 8, 2);
    assert.deepEqual(Array.from(up.slice(0, 8)).map((v) => Math.round(v * 1000) / 1000), [0, 0, 0.125, 0.375, 0.625, 0.875, 1, 1]);
  });

  it('dusk paints the sunset stops, not the day ones', () => {
    const gg = { ...street(GREGARIOUS_GRANGE), gradient: { top: day.top, bottom: day.bottom } };
    const sky = loadingCardSky(gg, { hour: 19.5, light: DUSK_LIGHT });
    assert.equal(sky.look.day, false);
    const out = composeStripPixels({ picture, w, h, far, fw, fh, day, sky });
    const own = composeStripPixels({ picture, w, h, far, fw, fh, day, sky: null });
    assert.notDeepEqual(rgb(out, 0, 0), rgb(own, 0, 0));
  });

  it('the day sky the hub tile and encyclopedia draw behind a strip is the same gradient', () => {
    assert.deepEqual(stripDaySkyStops({ top: '000000', bottom: 'ffffff', t0: 0.5 }), [[0, '#808080'], [1, '#ffffff']]);
    assert.deepEqual(stripDaySkyStops({ top: 'b5fdff', bottom: 'b5faff', t0: -1 }), [[0, '#b5fdff'], [0.5, '#b5fdff'], [1, '#b5faff']]);
    assert.equal(stripDaySkyCss({ top: 'b5fdff', bottom: 'b5faff', t0: -1 }), 'linear-gradient(180deg, #b5fdff 0%, #b5fdff 50%, #b5faff 100%)');
  });
});

describe('#749 on the loading card: the trip and the card use it', () => {
  it('a street trip paints the destination\'s strip and the card shows it', async () => {
    const game = read('public/game.js');
    assert.match(game, /paintSnap: strip\?\.far \? \(hooks\) => paintLoadingStrip\(tsid, strip, hooks\) : null/);
    assert.match(game, /loadingCardSky\(data, \{ hour: light\.hour, light, interior: streetEcologyEntry\(data\)\?\.interior === true, on: nightTintOn\(\) \}\)/);
    // The Imagination hub's Back to world tile draws the strip over its day sky.
    assert.match(game, /function loadingStripArt\(tsid\) \{[\s\S]*?sky: row\?\.day \? stripDaySkyCss\(row\.day\) : ''/);
    const { hubTileBackground, hubTileState, HUB_TILES } = await import('../public/js/ui/imagination-hub.js?v=0be6dc60');
    const back = HUB_TILES.find((t) => t.id === 'back');
    const st = hubTileState(back, { art: 'assets/loading-strips/GLI32G3NUTD100I.webp', sky: 'linear-gradient(180deg, #b5fdff 0%, #b5faff 100%)' });
    assert.equal(hubTileBackground(back, st), "url('assets/loading-strips/GLI32G3NUTD100I.webp'), linear-gradient(180deg, #b5fdff 0%, #b5faff 100%)");
    const { runStreetTransition } = await import('../public/js/screen-fx.js?v=341792d9');
    const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, window: globalThis.window, revoke: URL.revokeObjectURL };
    globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
    globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
    globalThis.window = new EventTarget();
    const revoked = [];
    URL.revokeObjectURL = (u) => revoked.push(u);
    try {
      const run = async (paintSnap) => {
        const snap = { hidden: true, alt: '', src: '', style: {}, dataset: {}, removeAttribute(a) { if (a === 'src') this.src = ''; } };
        const wrap = { hidden: true, style: {}, dataset: {}, closest: () => ({ classList: { add() {}, remove() {} } }) };
        const el = Object.assign(new EventTarget(), {
          dataset: {},
          style: {},
          hidden: true,
          setAttribute() {},
          querySelector: (sel) => (sel === '[data-st-snap]' ? snap : sel === '[data-st-snap-wrap]' ? wrap : null),
          classList: { add() {}, remove() {} },
        });
        let shown = null;
        await runStreetTransition(el, {
          toLabel: 'Gregarious Grange',
          loadingImg: 'assets/loading-strips/GLI32G3NUTD100I.webp',
          paintSnap,
          snapSky: 'linear-gradient(180deg, #b5fdff 0%, #b5faff 100%)',
          holdMs: 0,
          onMid: async () => {
            await new Promise((r) => setTimeout(r, 20));
            shown = { src: snap.src, background: snap.style.background || '' };
          },
        });
        return { ...shown, sky: el.dataset.stSky };
      };
      const night = await run(async () => ({ url: 'blob:night', sky: 'night-key' }));
      assert.deepEqual(night, { src: 'blob:night', background: '', sky: 'night-key' });
      assert.deepEqual(revoked, ['blob:night'], 'the painted picture is let go with the card');
      // A paint that fails: the strip over its day sky.
      const failed = await run(async () => null);
      assert.deepEqual(failed, { src: 'assets/loading-strips/GLI32G3NUTD100I.webp', background: 'linear-gradient(180deg, #b5fdff 0%, #b5faff 100%)', sky: 'own' });
    } finally {
      Object.assign(globalThis, { document: saved.document, requestAnimationFrame: saved.raf, window: saved.window });
      URL.revokeObjectURL = saved.revoke;
    }
  });

  it('every strip is a picture with its sky left out, a far map and its day sky', async () => {
    const map = JSON.parse(read('public/assets/content/loading-images.json'));
    const { stripDaySky } = await import('../tools/loading-strips/build.mjs');
    const row = map[GREGARIOUS_GRANGE];
    const gg = street(GREGARIOUS_GRANGE);
    assert.deepEqual(row, {
      local: 'assets/loading-strips/GLI32G3NUTD100I.webp',
      tsid: GREGARIOUS_GRANGE,
      far: 'assets/loading-strips/GLI32G3NUTD100I.far.webp',
      day: { top: gg.gradient.top.toLowerCase(), bottom: gg.gradient.bottom.toLowerCase(), t0: Math.round((1 - (160 / 840) * ((gg.bounds.r - gg.bounds.l) / (gg.bounds.b - gg.bounds.t))) * 10000) / 10000 },
      // #1587a: its tower restored, the same street's sky (tests/loading-card-tower-1587.test.js).
      restored: { tower: 'gregarious', local: 'assets/loading-strips/GLI32G3NUTD100I.restored.webp', far: 'assets/loading-strips/GLI32G3NUTD100I.restored.far.webp' },
    });
    assert.deepEqual(stripDaySky(gg), row.day);
    for (const r of Object.values(map)) {
      assert.match(r.local, /^assets\/loading-strips\/G[A-Z0-9]+\.webp$/, r.tsid);
      assert.ok(existsSync(join(here, '..', 'public', r.local)) && existsSync(join(here, '..', 'public', r.far)), r.tsid);
    }
  });
});
