/**
 * The loading card's street picture on a first visit (lane cardimg1203; Austin 2026-12-03, v0.91.0,
 * Chrome on a Mac, /play/online/). The first time he entered a street the card showed a broken
 * picture: an empty grey box with the street's name ("Coldthorp Lam") in its corner, the alt text of
 * an <img> with no picture. The second visit showed the picture at once.
 *
 * Cause: js/screen-fx.js streetTransition showed the <img data-st-snap> (hidden = false, alt = the
 * street's name) and took its src away while #749's sky painting (js/loading-sky.js
 * composeLoadingStrip) fetched the strip and its far map, decoded both and made a JPEG. Until that
 * ended the shown <img> had no src, so the browser drew its broken-picture look and the alt text; a
 * first visit fetches over the network (often the whole load), a second one from the cache.
 *
 * Now the picture stays invisible until it has loaded (no alt text, no broken icon), the box shows
 * the destination's sky meanwhile, and the picture fades in (no fade under reduced motion). The
 * pictures of the streets you can reach next (signposts and doors) are fetched at idle, so a first
 * visit next door paints at once.
 *
 * Browser part: Coldthorp Lam (GCR17BAC6OL11L8) on a fresh profile with its loading picture held
 * back 3 s, through the real trip (loadcarddemo), Modern at 1280x800 and Classic on an upright phone
 * (390x844). Holds the browser lock (two short runs).
 * Run: node --test tests/loading-card-snap-1203.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';

const root = join(import.meta.dirname, '..');
const COLDTHORP_LAM = 'GCR17BAC6OL11L8';
// js/strip-prefetch.js picks Coldthorp Lam's neighbours; the check takes the first it lists.
const HOLD_MS = 2500;
const SHOTS = process.env.CARDIMG_SHOTS || '';
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const read = (rel) => readFileSync(join(root, rel), 'utf8');
// New with this change: before it, the assertions below fail on these imports.
const fx = await import('../public/js/screen-fx.js?v=de521774').catch(() => ({}));
const sky = await import('../public/js/loading-sky.js?v=d1f70b26').catch(() => ({}));
const pre = await import('../public/js/strip-prefetch.js?v=b39767e7').catch(() => ({}));

/** Just enough of the card for runStreetTransition: the picture box, its <img> and the card. */
function fakeCard() {
  const snap = {
    hidden: true, alt: '', src: '', style: {}, dataset: {}, complete: false, naturalWidth: 0, onload: null, onerror: null,
    removeAttribute(a) { if (a === 'src') this.src = ''; },
  };
  const wrap = { hidden: true, style: {}, dataset: {}, closest: () => ({ classList: { add() {}, remove() {} } }) };
  const el = Object.assign(new EventTarget(), {
    dataset: {}, style: {}, hidden: true, setAttribute() {},
    querySelector: (sel) => (sel === '[data-st-snap]' ? snap : sel === '[data-st-snap-wrap]' ? wrap : null),
    classList: { add() {}, remove() {} },
  });
  /** The browser finishing the <img>'s load (or failing it). */
  const load = (ok = true) => {
    snap.complete = true;
    snap.naturalWidth = ok ? 1680 : 0;
    (ok ? snap.onload : snap.onerror)?.();
  };
  return { el, snap, wrap, load };
}

async function withFakeDom(fn) {
  const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, window: globalThis.window, revoke: URL.revokeObjectURL };
  globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.window = new EventTarget();
  const revoked = [];
  URL.revokeObjectURL = (u) => revoked.push(u);
  try {
    return await fn(revoked);
  } finally {
    Object.assign(globalThis, { document: saved.document, requestAnimationFrame: saved.raf, window: saved.window });
    URL.revokeObjectURL = saved.revoke;
  }
}

const DAY_SKY = 'linear-gradient(180deg, #f9fcc5 0%, #f73100 100%)';
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('The card\'s picture box while its picture loads (no browser)', () => {
  it('snapBox: pending shows the sky and keeps the <img> invisible; shown only once the picture loaded', () => {
    assert.equal(typeof fx.snapBox, 'function', 'screen-fx.js snapBox (fails before)');
    const { snap, wrap, load } = fakeCard();
    const box = fx.snapBox(snap, wrap);
    box.pending(DAY_SKY);
    assert.equal(wrap.dataset.snapState, 'pending');
    assert.equal(wrap.style.background, DAY_SKY);
    box.sky('linear-gradient(180deg, #0b1030 0%, #2a2050 100%)');
    assert.equal(wrap.style.background, 'linear-gradient(180deg, #0b1030 0%, #2a2050 100%)', 'the painted sky, once known');
    box.show('blob:a', () => assert.fail('no failure'));
    assert.equal(snap.src, 'blob:a');
    assert.equal(wrap.dataset.snapState, 'pending', 'a src is not a picture yet');
    load();
    assert.equal(wrap.dataset.snapState, 'shown');
    box.sky(DAY_SKY);
    assert.notEqual(wrap.style.background, DAY_SKY, 'a shown picture keeps its box');
    // A late load of an older picture does nothing to a newer one.
    const old = snap.onload;
    snap.complete = false; // a new src: the browser starts over
    box.show('blob:b');
    old?.();
    assert.equal(wrap.dataset.snapState, 'pending');
    let failed = 0;
    box.show('blob:c', () => { failed += 1; });
    load(false);
    assert.equal(failed, 1, 'a picture that can\'t load falls back');
    box.clear();
    assert.deepEqual([snap.src, wrap.dataset.snapState, wrap.style.background], ['', 'pending', '']);
  });

  it('a slow paint: the plain strip asked for at once, the box pending on the sky; then the painted picture, shown when loaded', async () => {
    assert.equal(typeof fx.snapBox, 'function', 'fails before');
    await withFakeDom(async (revoked) => {
      const { el, snap, wrap, load } = fakeCard();
      let finish;
      const looks = [];
      await fx.runStreetTransition(el, {
        toLabel: 'Coldthorp Lam',
        loadingImg: 'assets/loading-strips/GCR17BAC6OL11L8.webp',
        snapSky: DAY_SKY,
        paintSnap: ({ onSky }) => new Promise((done) => {
          onSky('linear-gradient(180deg, #102040 0%, #301030 100%)');
          finish = done;
        }),
        holdMs: 0,
        onMid: async () => {
          await tick(5);
          looks.push({ src: snap.src, state: wrap.dataset.snapState, sky: wrap.style.background, alt: snap.alt, hidden: snap.hidden });
          finish({ url: 'blob:painted', sky: 'night' });
          await tick(5);
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
          load();
          looks.push({ src: snap.src, state: wrap.dataset.snapState });
        },
      });
      assert.deepEqual(looks, [
        // #1010: the plain strip is asked for at once (pending until it loads), over the painted sky.
        { src: 'assets/loading-strips/GCR17BAC6OL11L8.webp', state: 'pending', sky: 'linear-gradient(180deg, #102040 0%, #301030 100%)', alt: 'Coldthorp Lam', hidden: false },
        { src: 'blob:painted', state: 'pending' },
        { src: 'blob:painted', state: 'shown' },
      ]);
      assert.deepEqual(revoked, ['blob:painted'], 'let go with the card');
      assert.deepEqual([snap.src, wrap.dataset.snapState, wrap.style.background], ['', 'pending', ''], 'the next card starts pending');
    });
  });

  it('a card that closes before its paint ends revokes the late picture and never shows it', async () => {
    assert.equal(typeof fx.snapBox, 'function', 'fails before');
    await withFakeDom(async (revoked) => {
      const { el, snap, wrap } = fakeCard();
      let finish;
      await fx.runStreetTransition(el, {
        toLabel: 'Coldthorp Lam',
        loadingImg: 'assets/loading-strips/GCR17BAC6OL11L8.webp',
        snapSky: DAY_SKY,
        paintSnap: () => new Promise((done) => { finish = done; }),
        holdMs: 0,
        onMid: async () => { await tick(2); },
      });
      finish({ url: 'blob:late', sky: 'night' });
      await tick(5);
      assert.deepEqual(revoked, ['blob:late'], 'the late picture is let go');
      assert.equal(snap.src, '', 'and never set on the card');
      assert.equal(wrap.dataset.snapState, 'pending');
    });
  });

  it('the plain picture (no paint, or the paint failed) waits for its load too; one that fails drops the box', async () => {
    assert.equal(typeof fx.snapBox, 'function', 'fails before');
    await withFakeDom(async () => {
      const { el, snap, wrap, load } = fakeCard();
      const looks = [];
      await fx.runStreetTransition(el, {
        toLabel: 'Coldthorp Lam', loadingImg: 'assets/loading-strips/GCR17BAC6OL11L8.webp', snapSky: DAY_SKY, holdMs: 0,
        onMid: async () => {
          looks.push({ src: snap.src, state: wrap.dataset.snapState, sky: wrap.style.background });
          load(false);
          looks.push({ wrap: wrap.hidden, snap: el.dataset.stSnap });
        },
      });
      assert.deepEqual(looks, [
        { src: 'assets/loading-strips/GCR17BAC6OL11L8.webp', state: 'pending', sky: DAY_SKY },
        { wrap: true, snap: 'none' },
      ]);
    });
  });

  it('the stylesheet hides a pending picture and fades it in (not under reduced motion)', () => {
    const css = read('public/style.css');
    assert.match(css, /\.st-snap-wrap\[data-snap-state="pending"\] \.st-snap \{ opacity: 0; visibility: hidden; \}/);
    assert.match(css, /\.st-snap \{[^}]*transition: opacity var\(--motion-med\)/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.st-snap \{ transition: none; \} \}/);
  });

  it('the painted sky as CSS: the day sky when the street keeps it, else the look\'s colours over the strip', () => {
    assert.equal(typeof sky.stripSkyCss, 'function', 'fails before');
    const day = { top: 'f9fcc5', bottom: 'f73100', t0: 0.4139 };
    assert.equal(sky.stripSkyCss(day, null), sky.stripDaySkyCss(day));
    const look = { look: { stops: [0x000000, 0x404040, 0xffffff], at: 0.5 } };
    assert.equal(sky.stripSkyCss({ t0: 0 }, look), 'linear-gradient(180deg, #000000 0%, #202020 25%, #404040 50%, #a0a0a0 75%, #ffffff 100%)');
  });

  it('loadStripImage: one load per picture, shared by the prefetch and the paint; a failure is asked again', async () => {
    assert.equal(typeof sky.loadStripImage, 'function', 'fails before');
    sky.forgetStripImages();
    const made = [];
    class Img { constructor() { made.push(this); } decode() { return this.src.includes('bad') ? Promise.reject(new Error('404')) : Promise.resolve(); } }
    const doc = { defaultView: { Image: Img } };
    const a = sky.loadStripImage('assets/loading-strips/A.webp', { doc, low: true });
    const b = sky.loadStripImage('assets/loading-strips/A.webp', { doc });
    assert.equal(a, b);
    assert.equal(made.length, 1);
    assert.equal(made[0].fetchPriority, 'low');
    await assert.rejects(sky.loadStripImage('assets/loading-strips/bad.webp', { doc }));
    await tick();
    sky.loadStripImage('assets/loading-strips/bad.webp', { doc }).catch(() => {});
    assert.equal(made.length, 3, 'the failed one is fetched again');
    for (let i = 0; i < sky.STRIP_IMAGE_KEEP + 3; i++) sky.loadStripImage(`assets/loading-strips/n${i}.webp`, { doc });
    sky.loadStripImage('assets/loading-strips/A.webp', { doc });
    assert.equal(made.length, 3 + sky.STRIP_IMAGE_KEEP + 3 + 1, 'a few kept, the oldest let go');
    sky.forgetStripImages();
  });
});

describe('The next streets\' loading pictures, fetched ahead (no browser)', () => {
  it('allowed unless the browser asks to save data or the connection is slow', () => {
    assert.equal(typeof pre.stripPrefetchAllowed, 'function', 'fails before');
    assert.equal(pre.stripPrefetchAllowed({}), true, 'Safari and Firefox say nothing');
    assert.equal(pre.stripPrefetchAllowed({ connection: { effectiveType: '4g', saveData: false } }), true);
    assert.equal(pre.stripPrefetchAllowed({ connection: { effectiveType: '4g', saveData: true } }), false);
    for (const t of ['slow-2g', '2g', '3g']) assert.equal(pre.stripPrefetchAllowed({ connection: { effectiveType: t } }), false, t);
  });

  it('Coldthorp Lam: its signposts\' roads and doors, unvisited, a few, each with a picture', () => {
    const street = JSON.parse(read('public/assets/streets/GCR17BAC6OL11L8.json'));
    const map = JSON.parse(read('public/assets/content/loading-images.json'));
    const resolve = (t) => map[t] || map[`G${String(t).slice(1)}`] || map[`L${String(t).slice(1)}`] || null;
    const next = pre.nextStreetTsids(street);
    assert.ok(next.length >= 3, `its roads (${next})`);
    assert.ok(!next.some((t) => t.slice(1) === 'CR17BAC6OL11L8'), 'not itself');
    const rows = pre.nextStripTsids(street, { resolve, visited: (t) => t === next[0] });
    assert.ok(rows.length > 0 && rows.length <= pre.STRIP_PREFETCH_MAX);
    // #1010: a visited street comes after the unvisited ones (no longer left out).
    const at = rows.findIndex((r) => r.tsid.slice(1) === next[0].slice(1));
    assert.ok(at === -1 || at === rows.length - 1 || rows.slice(at).every((r) => r.tsid.slice(1) === next[0].slice(1)), 'a visited street comes last');
    for (const r of rows) assert.ok(r.local && r.far, 'a picture and its far map');
  });

  it('a street with many roads: one from each signpost and door first, at most four, hidden doors left out', () => {
    const street = {
      tsid: 'GX',
      signposts: [{ connects: [{ tsid: 'LA1' }, { tsid: 'LA2' }, { tsid: 'LA3' }] }, { connects: [{ tsid: 'LB1' }, { tsid: 'GA1' }] }],
      doors: [{ connect: { street: 'GD1', tsid: 'LD1' } }, { hidden: true, connect: { tsid: 'LH1' } }, { connect: { tsid: 'LX' } }],
    };
    assert.deepEqual(pre.nextStreetTsids(street), ['LA1', 'LB1', 'GD1', 'LA2', 'LA3']);
    const rows = pre.nextStripTsids(street, { resolve: (t) => ({ tsid: t, local: `${t}.webp` }) });
    assert.deepEqual(rows.map((r) => r.tsid), ['LA1', 'LB1', 'GD1', 'LA2']);
  });

  it('game.js: the paint loads the picture alongside the street\'s data and passes its sky; each street prefetches its next', () => {
    const game = read('public/game.js');
    assert.match(game, /async function paintLoadingStrip\(tsid, row, hooks = \{\}\) \{[\s\S]*?preloadStrip\(row\);[\s\S]*?await loadStreetData\(tsid\)[\s\S]*?hooks\.onSky\?\.\(stripSkyCss\(row\.day, sky\)\);/);
    assert.match(game, /paintSnap: strip\?\.far \? \(hooks\) => paintLoadingStrip\(tsid, strip, hooks\) : null/);
    assert.match(game, /features\.streetEnter\(data, engine, opts\);\n(?:  if \(leftTsid === AXIS_DENYDE_STREET_ID[^\n]*\n)?  prefetchNextStrips\(currentStreet\);/);
    assert.match(game, /function prefetchNextStrips\(street\) \{[\s\S]*?stripPrefetchAllowed\(globalThis\.navigator\)[\s\S]*?requestIdleCallback\(run, \{ timeout: 8000 \}\)/);
    assert.match(game, /preloadStrip\(row, \{ low: true \}\)/);
  });
});

/** What the card's picture box shows right now (in the page). */
function pictureLook() {
  const card = document.getElementById('screen-transition');
  const img = card?.querySelector('[data-st-snap]');
  const wrap = card?.querySelector('[data-st-snap-wrap]');
  if (!img || !wrap) return null;
  const cs = getComputedStyle(img);
  const ws = getComputedStyle(wrap);
  const loaded = img.complete && img.naturalWidth > 0 && Boolean(img.getAttribute('src'));
  return {
    cardUp: getComputedStyle(card).display !== 'none' && Number(getComputedStyle(card).opacity) > 0.5,
    snap: card.dataset.stSnap || '',
    wrapShown: !wrap.hidden && ws.display !== 'none',
    imgShown: !img.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0,
    opacity: Number(cs.opacity),
    loaded,
    src: img.getAttribute('src') || '',
    alt: img.alt,
    wrapBg: ws.backgroundImage !== 'none' ? ws.backgroundImage : ws.backgroundColor,
  };
}

describe('The loading card never shows a broken picture while its picture loads (browser)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.openBrowser = openBrowser;
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  });
  after(async () => {
    await h.server?.stop();
  });

  for (const run of [
    { name: 'Modern, 1280x800', ui: 'modern', viewport: { width: 1280, height: 800 }, mobile: false, next: true },
    { name: 'Classic, upright phone 390x844', ui: 'classic', viewport: { width: 390, height: 844 }, mobile: true, next: false },
  ]) {
    it(`${run.name}: a first visit to Coldthorp Lam shows its sky, then the picture; never the alt text`, { timeout: 240_000 }, async () => {
      const chrome = await h.openBrowser({ label: `loading-card-snap-1203 ${run.ui}`, waitMs: 30 * 60_000 });
      const t0 = Date.now();
      const log = (m) => console.log(`[${run.ui}] ${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
      try {
        const ctx = await chrome.browser.newContext({ viewport: run.viewport, deviceScaleFactor: 2, isMobile: run.mobile, hasTouch: run.mobile });
        await ctx.addInitScript((ui) => { try { localStorage.setItem('groddle.ui', ui); localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } }, run.ui);
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        // Every loading picture comes late, as a first visit over the network does.
        const asked = [];
        const done = new Set();
        await page.route('**/assets/loading-strips/**', async (route) => {
          asked.push(new URL(route.request().url()).pathname);
          await new Promise((r) => setTimeout(r, HOLD_MS));
          await route.continue().catch(() => {});
        });
        page.on('requestfinished', (r) => { if (r.url().includes('/assets/loading-strips/')) done.add(new URL(r.url()).pathname); });
        await page.goto(`${h.base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&awardautoclose=1&memqa=1&loadcardhold=${HOLD_MS + 1500}`);
        await page.waitForFunction(() => typeof globalThis.groddleQA?.travel === 'function' && globalThis.groddleQA.snapshot?.()?.street, null, { timeout: 90_000 });
        log('booted');
        await page.evaluate((tsid) => { globalThis.__trip = globalThis.groddleQA.travel(tsid); }, COLDTHORP_LAM);
        await page.waitForFunction(() => document.getElementById('screen-transition')?.dataset.stSnap === 'picture', null, { timeout: 20_000 });
        // While the picture is on its way: sample the box several times.
        const pending = [];
        for (let i = 0; i < 6; i++) {
          await page.waitForTimeout(250);
          const look = await page.evaluate(pictureLook);
          if (look && !look.loaded) pending.push(look);
        }
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `${run.ui}-${run.viewport.width}-pending.png`) });
        log(`pending samples ${pending.length}`);
        assert.ok(asked.some((u) => u.includes(COLDTHORP_LAM)), 'the picture was asked for (and held back)');
        assert.ok(pending.length > 0, 'the card was seen while its picture was still loading');
        for (const look of pending) {
          assert.equal(look.wrapShown, true, 'the picture box stands');
          assert.equal(look.imgShown, false, `no picture element shown without a picture (alt "${look.alt}", src "${look.src}")`);
          assert.match(look.wrapBg, /gradient/, `the box shows the destination's sky, not an empty grey box (${look.wrapBg})`);
        }
        // Then the picture arrives and shows.
        await page.waitForFunction(() => {
          const img = document.querySelector('#screen-transition [data-st-snap]');
          return img && img.complete && img.naturalWidth > 0 && Number(getComputedStyle(img).opacity) >= 0.99 && getComputedStyle(img).visibility !== 'hidden';
        }, null, { timeout: 15_000 });
        const shown = await page.evaluate(pictureLook);
        assert.equal(shown.imgShown, true, 'the picture shows once loaded');
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `${run.ui}-${run.viewport.width}-shown.png`) });
        await page.evaluate(() => globalThis.__trip);
        log('arrived');
        if (run.next) {
          // On Coldthorp Lam the next streets' pictures are fetched ahead; a trip to one paints at once.
          await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.dataset.stripPrefetch), null, { timeout: 15_000 });
          const list = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.dataset.stripPrefetch).find(Boolean));
          const next = list.split(',')[0];
          log(`prefetched ${list}`);
          assert.ok(next, 'a neighbour\'s picture was fetched ahead');
          const deadline = Date.now() + 15_000;
          while (![...done].some((u) => u.includes(`${next}.webp`)) && Date.now() < deadline) await page.waitForTimeout(100);
          assert.ok([...done].some((u) => u.includes(`${next}.webp`)), 'the prefetch finished');
          await page.evaluate((tsid) => { globalThis.__trip = globalThis.groddleQA.travel(tsid); }, next);
          await page.waitForFunction(() => document.getElementById('screen-transition')?.dataset.stSnap === 'picture', null, { timeout: 20_000 });
          const at = Date.now();
          await page.waitForFunction(() => {
            const img = document.querySelector('#screen-transition [data-st-snap]');
            return img && img.complete && img.naturalWidth > 0 && getComputedStyle(img).visibility !== 'hidden';
          }, null, { timeout: 15_000 });
          const ms = Date.now() - at;
          log(`next street picture in ${ms} ms`);
          if (SHOTS) await page.screenshot({ path: join(SHOTS, `${run.ui}-${run.viewport.width}-next.png`) });
          assert.ok(ms < HOLD_MS / 2, `a prefetched picture shows at once (${ms} ms), not after the network's ${HOLD_MS} ms`);
          await page.evaluate(() => globalThis.__trip);
        }
        await ctx.close().catch(() => {});
      } finally {
        await chrome.close();
        log('closed');
      }
    });
  }
});
