/**
 * #1231 (the hallhook follow-on): online the hall gate opens with the realtime server's hello, which
 * always comes after the first street has loaded. featureHooksChanged (#1228) makes the hall features'
 * hooks run from then on, but their onStreetEnter for the street you stand on had already been missed:
 * a player who reloads on a hall street saw no Library, Bookcase or charter wall (they draw only in
 * onStreetEnter), and the shrine's plinth stood where no street bounds put it, until they walked off
 * and back. Now the feature host, once it re-indexes, runs onStreetEnter for the street you stand on
 * for each feature that has the hook now and did not run it there; the rest never enter twice.
 *
 * Run: node --test tests/hall-gate-street-enter-1231.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createFeatureHost, featureHooksChanged } from '../public/js/feature-host.js?v=658580e9';
import { hallFeatures, hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';

const root = fileURLToPath(new URL('..', import.meta.url));
const startedOn = hallFeatures();
after(() => setHallFeatures(startedOn));

/** A feature that writes down each street it enters. */
const recorder = (id, log) => ({
  id,
  onStreetEnter(street, _engine, opts) { log.push(`${id}:${street.tsid}${opts?.late ? ':late' : ''}`); },
  onTick() {},
});

describe('#1231: a hall feature enters the street you stand on when the gate opens', () => {
  it('the gated features enter it once, late; a feature that already entered it does not again', () => {
    setHallFeatures(false); // online boot: shut until the hello
    const log = [];
    const host = createFeatureHost([recorder('plain', log), hallGatedFeature(recorder('library', log)), hallGatedFeature(recorder('shrine', log))]);
    host.streetEnter({ tsid: 'LHALL' }, {});
    assert.deepEqual(log, ['plain:LHALL']);
    setHallFeatures(true); // the hello
    host.tick(16, 0, {});
    assert.deepEqual(log, ['plain:LHALL', 'library:LHALL:late', 'shrine:LHALL:late']);
    host.tick(16, 0, {});
    host.query('anything');
    assert.equal(log.length, 3, 'once only');
    host.streetClear({}, { arriving: true });
    host.streetEnter({ tsid: 'LNEXT' }, {});
    assert.deepEqual(log.slice(3), ['plain:LNEXT', 'library:LNEXT', 'shrine:LNEXT']);
  });

  it('a gate shut and opened again on the same street does not enter it twice', () => {
    setHallFeatures(false);
    const log = [];
    const host = createFeatureHost([hallGatedFeature(recorder('books', log))]);
    host.streetEnter({ tsid: 'LHALL' }, {});
    setHallFeatures(true);
    host.tick(16, 0, {});
    setHallFeatures(false);
    host.tick(16, 0, {});
    setHallFeatures(true);
    host.tick(16, 0, {});
    assert.deepEqual(log, ['books:LHALL:late']);
  });

  it('nothing enters late while a street is on its way in, or in a scene (a home), which runs no onStreetEnter', () => {
    setHallFeatures(false);
    const log = [];
    const host = createFeatureHost([hallGatedFeature(recorder('goals', log))]);
    host.streetEnter({ tsid: 'LHALL' }, {});
    host.streetClear({}, { arriving: true }); // leaving: the next street loads
    setHallFeatures(true);
    host.tick(16, 0, {});
    assert.deepEqual(log, []);
    host.streetEnter({ tsid: 'LNEXT' }, {});
    assert.deepEqual(log, ['goals:LNEXT'], 'the new street entered once, as any street');
    setHallFeatures(false);
    host.streetClear({}); // a home: a scene
    setHallFeatures(true);
    host.tick(16, 0, {});
    assert.deepEqual(log, ['goals:LNEXT']);
  });

  it('a late onStreetEnter that throws is reported once, and the frame goes on', () => {
    setHallFeatures(false);
    const errors = [];
    const ticks = [];
    const host = createFeatureHost([
      hallGatedFeature({ id: 'broken', onStreetEnter() { throw new Error('boom'); } }),
      { id: 'ticker', onTick() { ticks.push(1); } },
    ], { onError: (where) => errors.push(where) });
    host.streetEnter({ tsid: 'LHALL' }, {});
    setHallFeatures(true);
    host.tick(16, 0, {});
    assert.deepEqual(ticks, [1]);
    assert.deepEqual(errors, ['broken.onStreetEnter']);
  });

  it('a host told to re-index itself (host.rehook) enters too', () => {
    const log = [];
    const f = { id: 'grown' };
    const host = createFeatureHost([f]);
    host.streetEnter({ tsid: 'LHERE' }, {});
    f.onStreetEnter = (street) => log.push(street.tsid);
    host.rehook();
    assert.deepEqual(log, ['LHERE']);
    featureHooksChanged();
    host.tick(16, 0, {});
    assert.deepEqual(log, ['LHERE']);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1231 in the game: the gate opens on a hall street after it loaded', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'hall-gate-street-enter-1231', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1920, height: 935 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
    h.errors = [];
    h.page.on('pageerror', (e) => h.errors.push(e.message));
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const HALL = 'autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1&halldemo=built&hallstart=library';
  const boot = async (q) => {
    await h.page.goto(`http://127.0.0.1:${h.server.address().port}/play/?${q}`);
    await h.page.waitForFunction(() => (document.getElementById('street-name')?.dataset.tsid || '').startsWith('G'), null, { timeout: 40_000 });
    await h.page.waitForTimeout(3000);
  };
  /** What the hall features drew here, as their canvas data says. */
  const drawn = () => h.page.evaluate(() => {
    const d = document.querySelector('canvas')?.dataset || {};
    const bar = document.querySelector('[data-hall-bar]');
    return { tsid: document.getElementById('street-name')?.dataset.tsid || '', library: d.hallLibrary || '', books: d.hallBooksAt || '', plinth: d.hallShrinePlinth || '', bar: Boolean(bar && !bar.hidden) };
  });

  it('the Library\'s place, the Bookcase and charter, the shrine plinth and the hall bar, without leaving the street', { timeout: 150_000 }, async () => {
    await boot(HALL); // the gate open from the start (solo): what the street looks like
    const want = await drawn();
    assert.match(want.library, /^street:\d+:none$/, JSON.stringify(want));
    assert.ok(want.books && want.plinth.startsWith('on:') && want.bar, JSON.stringify(want));

    await boot(`${HALL}&halls=0`); // online: the gate shut until the hello
    const shut = await drawn();
    assert.equal(shut.tsid, want.tsid);
    assert.equal(shut.library, '', 'nothing drawn while the gate is shut');
    const url = await h.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/js/group-hall-lot.js')));
    assert.ok(url, 'the hall gate module');
    await h.page.evaluate(async (u) => (await import(u)).setHallFeatures(true), url); // the hello
    await h.page.waitForFunction((lib) => document.querySelector('canvas')?.dataset.hallLibrary === lib, want.library, { timeout: 10_000 }).catch(() => {});
    await h.page.waitForTimeout(1500);
    const open = await drawn();
    assert.deepEqual(open, want, 'the gate opened late draws what a street entered with it open draws, where it draws it');
    assert.deepEqual(h.errors, []);
  });

  it('#1233 still holds: after a late gate, the hall bar goes once you leave the hall for home', { timeout: 120_000 }, async () => {
    await boot(`${HALL}&halls=0&homedemo=owned`); // a home to go to
    const url = await h.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/js/group-hall-lot.js')));
    await h.page.evaluate(async (u) => (await import(u)).setHallFeatures(true), url);
    await h.page.waitForTimeout(2000);
    const here = await drawn();
    assert.ok(here.tsid.startsWith('G') && here.bar, `on the hall street with its bar (${JSON.stringify(here)})`);
    await h.page.keyboard.press('Enter'); // the Magic Rock's greeting
    for (let i = 0; i < 3; i++) {
      await h.page.keyboard.press('Escape');
      await h.page.waitForTimeout(400);
    }
    const chat = h.page.locator('input[placeholder^="Say something"], textarea[placeholder^="Say something"]').first();
    await chat.fill('/home');
    await chat.press('Enter');
    await h.page.waitForFunction((hall) => (document.getElementById('street-name')?.dataset.tsid || hall) !== hall, here.tsid, { timeout: 40_000 });
    await h.page.waitForTimeout(2000);
    const home = await drawn();
    assert.equal(home.bar, false, `the hall bar is put away at ${home.tsid}`);
    assert.deepEqual(h.errors, []);
  });
});
