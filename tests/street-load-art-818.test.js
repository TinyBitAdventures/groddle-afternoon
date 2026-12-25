/**
 * #818/#819 (R46's sibling): no art the street load waits for can end a trip. Each of its waits on
 * art is stalled in turn (its requests held, never answered while the trip runs), on the reporters'
 * browser and screen (Firefox, 1687x967), and the street must still be reached:
 * - the shrine's sheet (enterStreet: settledWithin + artWhenItArrives, js/late-art.js), on the trip
 *   #818 took, Langden Abbey -> Tillymurry Hurry (Grendaline shrine); released, the shrine stands up;
 * - the shrine's sheet failing twice (an error each time): the shrine comes on a later try;
 * - the signpost pictures (street-render.js loadSignpostTextures, 2 s) and the words' font
 *   (world-text.js loadWorldFont, its wait), on the first street's load, a trip too (streetMove.run).
 * The street load's two data files beside them never throw either: the deco manifest falls back to
 * the new zone art, the arrivals table to null (checked without a browser below).
 * Serves this checkout's public/ (tools/qa/serve.mjs). Run: node --test tests/street-load-art-818.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadStreetArrivals } from '../public/js/street-arrival.js?v=c6844394';
import { LoadTimeout } from '../public/js/load-retry.js?v=477aa7a7';
import { loadStreetExt, resetStreetExtIndex, STREET_EXT_WAIT_MS } from '../public/js/street-ext.js?v=fcaea409';
import { artWhenItArrives, settledWithin } from '../public/js/late-art.js?v=4b9015ba';

const root = join(import.meta.dirname, '..');
let firefox = null;
try { firefox = (await import('playwright')).firefox; } catch { /* no Playwright */ }

const LANGDEN = 'GCR111KI08O1HLB';
const TILLYMURRY = 'GCR1985LIRK12N4';
const SHRINE_ART = /\/assets\/sprites\/shrines\//;
const SIGNPOST_ART = /\/assets\/.*signpost_(post|arm|shadow|quarter_arm)[^/]*$/;
const FONT = /\/assets\/fonts\/nunito\//;

/** Holds every request matching `pattern` until release(); `fails` requests are aborted first. */
async function hold(ctx, pattern, { fails = 0 } = {}) {
  const held = [];
  let released = false;
  let failed = 0;
  let seen = 0;
  await ctx.route(pattern, async (route) => {
    seen += 1;
    if (failed < fails) {
      failed += 1;
      await route.abort('failed');
      return;
    }
    if (released) await route.continue();
    else held.push(route);
  });
  return {
    get seen() { return seen; },
    async release() {
      released = true;
      for (const r of held.splice(0)) await r.continue().catch(() => {});
    },
  };
}

async function bootAt(page, base, tsid) {
  await page.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=${tsid}&streetx=2600`, { timeout: 60_000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction((t) => window.groddleQA?.snapshot?.()?.street?.tsid === t && !document.body.classList.contains('is-booting'), tsid, { timeout: 60_000 });
}

async function travel(page, to) {
  return page.evaluate(async (t) => {
    try { return { ok: true, at: await window.groddleQA.audio.travel(t) }; } catch (e) { return { ok: false, err: String(e) }; }
  }, to);
}

const shrines = (page) => page.evaluate(() => window.groddleQA.snapshot().interactables.filter((t) => t.classId.startsWith('npc_shrine_')).map((t) => t.classId));

describe('#818: no street-load art can end a trip', () => {
  it('artWhenItArrives and settledWithin never reject, and stop for a street that is gone', async () => {
    assert.equal(await settledWithin(new Promise(() => {}), 10), false, 'a stalled load is waited for only so long');
    assert.equal(await settledWithin(Promise.reject(new LoadTimeout(20_000)), 10), false);
    assert.equal(await settledWithin(Promise.resolve(1), 10), true);
    let n = 0;
    const flaky = () => (n++ < 2 ? Promise.reject(new LoadTimeout(20_000)) : Promise.resolve('in'));
    assert.equal(await artWhenItArrives(flaky, { waits: [1, 1, 1], pause: async () => {} }), 'in', 'it comes on a later try');
    assert.equal(await artWhenItArrives(() => Promise.reject(new Error('404')), { waits: [1, 1], pause: async () => {} }), null, 'out of tries: null');
    let calls = 0;
    assert.equal(await artWhenItArrives(() => { calls += 1; return Promise.resolve('x'); }, { gone: () => true }), null, 'a street left meanwhile: nothing');
    assert.equal(calls, 0);
  });

  it('the street load\'s data files never throw for a failed or stalled fetch', async () => {
    assert.equal(await loadStreetArrivals(() => Promise.reject(new LoadTimeout(20_000))), null, 'the arrivals table: null');
    const render = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    const manifest = render.slice(render.indexOf('export async function loadDecoManifest('), render.indexOf('// —— Glitch layer colour'));
    assert.match(manifest, /catch \{/, 'the deco manifest catches its fetch');
    assert.match(manifest, /return new Set\(NEW_DECOS\);/, 'and falls back to the new zone art');
    const sign = render.slice(render.indexOf('export async function loadSignpostTextures('), render.indexOf('/** Blurred copies'));
    assert.match(sign, /onFailed\(tex\.source, done\)/, 'a failed signpost picture ends its wait');
    assert.match(sign, /setTimeout\(done, 2000\)/, 'a stalled one ends it after 2 s');
    // Every wait in enterStreet is one of these, or the street file itself: a new wait on art fails this.
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const enter = game.slice(game.indexOf('async function enterStreet('), game.indexOf('async function travelTo('));
    // 5c00242: the deco manifest, signpost pictures and extension load together (await Promise.all): each member counts.
    const waits = [...enter.matchAll(/await\s+(?:Promise\.all\(\[([^\]]*)\]\)|([A-Za-z_$][\w$]*))/g)].flatMap((m) => (m[2] ? [m[2]] : [...m[1].matchAll(/([A-Za-z_$][\w$.]*)\(/g)].map((c) => c[1])));
    // b9469b9c4fe (#1537): Follow's way out of the home street, written after enterStreet, awaits engine.enter: a whole street load, not art.
    const allowed = new Set(['loadStreetData', 'arrivalsTable', 'loadDecoManifest', 'loadSignpostTextures', 'settledWithin', 'loadStreetExt', 'Promise.resolve', 'engine']);
    // The street's extension (js/street-ext.js): null for a failed or stalled fetch, within its wait.
    const ext = { loadStreetExt, resetStreetExtIndex, STREET_EXT_WAIT_MS };
    ext.resetStreetExtIndex();
    const t0 = Date.now();
    assert.equal(await ext.loadStreetExt({ tsid: 'GX' }, () => new Promise(() => {}), { waitMs: 50 }), null, 'a stalled index');
    assert.ok(Date.now() - t0 < 1000);
    ext.resetStreetExtIndex();
    assert.equal(await ext.loadStreetExt({ tsid: 'GX' }, () => Promise.reject(new LoadTimeout(20_000)), { waitMs: 50 }), null, 'a failed index');
    ext.resetStreetExtIndex();
    const listed = (url) => (url.endsWith('index.json') ? Promise.resolve({ ok: true, json: async () => ({ streets: { GX: 1 } }) }) : new Promise(() => {}));
    assert.equal(await ext.loadStreetExt({ tsid: 'GX' }, listed, { waitMs: 50 }), null, 'a stalled street file');
    ext.resetStreetExtIndex();
    assert.ok(ext.STREET_EXT_WAIT_MS <= 2000, 'no longer than a signpost picture');
    assert.deepEqual(waits.filter((w) => !allowed.has(w)), [], `enterStreet waits only on what cannot throw for art (${waits.join(', ')})`);
  });

  it('on the reporters\' browser, each stalled in turn, the street is reached', { skip: !firefox && 'no playwright', timeout: 600_000 }, async () => {
    const { acquireLock } = await import('../tools/qa/browser-lock.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const lock = await acquireLock({ label: '#818 street-load art', waitMs: 500_000 });
    const seen = {};
    let browser = null;
    try {
      browser = await firefox.launch({ headless: true });
      const fresh = () => browser.newContext({ viewport: { width: 1687, height: 967 } });

      // 1. #818's trip with the shrine's sheet stalled: reached; released, the shrine stands up.
      {
        const ctx = await fresh();
        const page = await ctx.newPage();
        await bootAt(page, base, LANGDEN);
        const art = await hold(ctx, SHRINE_ART);
        const t0 = Date.now();
        const res = await travel(page, TILLYMURRY);
        const ms = Date.now() - t0;
        const before = await shrines(page);
        await art.release();
        await page.waitForFunction(() => window.groddleQA.snapshot().interactables.some((t) => t.classId.startsWith('npc_shrine_')), null, { timeout: 30_000 }).catch(() => {});
        seen.stalled = { res, ms, held: art.seen, before, after: await shrines(page) };
        await ctx.close();
      }
      // 2. The shrine's sheet failing twice: reached, and the shrine comes on a later try.
      {
        const ctx = await fresh();
        const page = await ctx.newPage();
        await bootAt(page, base, LANGDEN);
        const art = await hold(ctx, SHRINE_ART, { fails: 2 });
        await art.release();
        const res = await travel(page, TILLYMURRY);
        await page.waitForFunction(() => window.groddleQA.snapshot().interactables.some((t) => t.classId.startsWith('npc_shrine_')), null, { timeout: 30_000 }).catch(() => {});
        seen.failing = { res, asked: art.seen, after: await shrines(page) };
        await ctx.close();
      }
      // 3-4. The signpost pictures, then the font, stalled from the first street's load on.
      for (const [name, pattern] of [['signposts', SIGNPOST_ART], ['font', FONT]]) {
        const ctx = await fresh();
        const art = await hold(ctx, pattern);
        const page = await ctx.newPage();
        const t0 = Date.now();
        let booted = true;
        await bootAt(page, base, TILLYMURRY).catch(() => { booted = false; });
        seen[name] = { booted, ms: Date.now() - t0, held: art.seen, at: await page.evaluate(() => window.groddleQA?.snapshot?.()?.street?.tsid).catch(() => '') };
        await art.release();
        await ctx.close();
      }
    } finally {
      await browser?.close().catch(() => {});
      lock.release();
      await server.stop();
    }
    const all = JSON.stringify(seen);
    assert.ok(seen.stalled.held > 0, `the shrine's sheet was asked for and held (${all})`);
    assert.deepEqual(seen.stalled.res, { ok: true, at: TILLYMURRY }, `reached Tillymurry Hurry with its shrine's sheet stalled (${all})`);
    assert.deepEqual(seen.stalled.before, [], `no shrine before its art (${all})`);
    assert.equal(seen.stalled.after.length, 1, `the shrine stands up once its art comes (${all})`);
    assert.deepEqual(seen.failing.res, { ok: true, at: TILLYMURRY }, `reached with the sheet failing (${all})`);
    assert.ok(seen.failing.asked >= 3, `the sheet was asked for again after failing (${all})`);
    assert.equal(seen.failing.after.length, 1, `the shrine came on a later try (${all})`);
    for (const name of ['signposts', 'font']) {
      assert.ok(seen[name].held > 0, `${name}: requests were held (${all})`);
      assert.ok(seen[name].booted && seen[name].at === TILLYMURRY, `${name} stalled: the street is reached (${all})`);
    }
  });
});
