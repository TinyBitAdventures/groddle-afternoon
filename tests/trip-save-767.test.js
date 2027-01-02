/**
 * #767 (an iPhone stuck in a subway station): leaving Eastern Approach Subway Station loads a big
 * outdoor street, WebKit's memory climbed past what iOS allows and the tab was killed mid-load. The
 * reload came back in the station because the location was saved only once the new street had
 * finished loading (game.js enterStreet's last line). Now a trip is saved when it starts, once the
 * destination's street file is in and before its art loads (js/trip-save.js tripStartSpot); a trip
 * that fails (its load throws, tried twice) puts the save back where you stood.
 * Glitch: the server moved you, and the location it kept was the destination from the move's start.
 * Run: node --test tests/trip-save-767.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tripStartSpot } from '../public/js/trip-save.js?v=a87548ca';
import { tripWithRetry } from '../public/js/street-trip.js?v=4ec34cee';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#767: tripStartSpot, where a trip will set you down', () => {
  const cebarkul = street('GIF12PMQ5121D68');
  it('a trip naming a spot saves that spot', () => {
    assert.deepEqual(tripStartSpot(cebarkul, { spawnX: 300, spawnY: 420 }), { tsid: 'GIF12PMQ5121D68', x: 300, y: 420 });
  });
  it('a spot given as x only stands on the ground at that x', () => {
    const spot = tripStartSpot(cebarkul, { spawnX: 600 });
    assert.equal(spot.tsid, 'GIF12PMQ5121D68');
    assert.equal(spot.x, 600);
    assert.ok(Number.isFinite(spot.y), JSON.stringify(spot));
  });
  it('no spot: the street\'s incoming arrival nearest its middle (the arrivals table)', () => {
    const table = JSON.parse(read('public/assets/content/street-arrivals.json'));
    const spot = tripStartSpot(cebarkul, {}, { table });
    assert.ok(spot && Number.isFinite(spot.x) && Number.isFinite(spot.y), JSON.stringify(spot));
    // No table: the street's own way out (street-model.js stuckWay), still a real spot.
    const way = tripStartSpot(cebarkul, {}, { table: null });
    assert.ok(way === null || (Number.isFinite(way.x) && Number.isFinite(way.y)));
  });
  it('no street: nothing to save', () => {
    assert.equal(tripStartSpot(null, { spawnX: 1, spawnY: 2 }), null);
  });
});

describe('#767: game.js saves the trip at its start and puts it back when it fails', () => {
  const game = read('public/game.js');
  const body = game.slice(game.indexOf('async function enterStreet(tsid, opts = {}) {'));
  it('enterStreet saves the start spot before the street view (its art) is built', () => {
    const save = body.indexOf('if (startSpot) savePlayerLocation(startSpot);');
    assert.ok(save > 0, 'the start save');
    assert.ok(save > body.indexOf('await loadStreetData(tsid)'), 'after the street file is in');
    assert.ok(save < body.indexOf('bgLayer = buildStreetView(data, PIXI'), 'before the view is built');
  });
  it('the location autosave waits while a street loads (the new id with the old spot)', () => {
// (#2216a: the new street's lines are read between the two. `ok`, not `match`: a miss would print all of game.js.)
    assert.ok(/currentStreet = data;\n(?:  (?:\/\/|streetPlatforms = )[^\n]*\n)*  streetArriving = true;\n  currentStreetTsid = data\.tsid;/.test(body), 'the wait is set with the street');
    const placed = body.indexOf('streetArriving = false;');
    assert.ok(placed > body.indexOf('player.x = opts.spawnX ?? sourceSpawnX'), 'cleared once the avatar stands on the new street');
    assert.match(game, /const saveResumableLocation = \(\) => \{\n[^\n]*\n    if \(streetArriving\) return false;/);
  });
  it('a failed trip puts the save back (enterStreetOrStay undo, called once the retry fails)', () => {
    assert.match(game, /undo: \(\) => \{\n\s+if \(before\?\.tsid && Number\.isFinite\(before\.x\) && Number\.isFinite\(before\.y\)\) savePlayerLocation\(\{ tsid: before\.tsid, x: before\.x, y: before\.y \}\);/);
  });
  it('tripWithRetry runs undo only when the trip fails', async () => {
    let undone = 0;
    await tripWithRetry({ load: async () => 'ok', undo: () => { undone += 1; } });
    assert.equal(undone, 0);
    await assert.rejects(tripWithRetry({ load: async () => { throw new Error('Failed to fetch'); }, undo: () => { undone += 1; } }));
    assert.equal(undone, 1);
  });
  it('a trip home saves the stay at home as it starts', () => {
    const tele = game.slice(game.indexOf('async function teleportHome('));
    assert.ok(tele.indexOf('savePlayerState();') < tele.indexOf('await showLocationTransition('));
    const arrive = game.slice(game.indexOf('async function arriveInHome('));
    assert.ok(arrive.indexOf('savePlayerState();') < arrive.indexOf('const load = () => renderHomeScene'));
  });
});

describe('#767: a street change whose load never finishes leaves the save on the destination', { skip: !chromium && 'no playwright' }, () => {
  it('Cebarkul to Addingfoot Trip with its shrine never loading: the save names Addingfoot Trip', { timeout: 300_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen = null;
    try {
      const chrome = await openBrowser({ label: '#767 trip save', waitMs: 240_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 720 } });
        const page = await ctx.newPage();
        await page.goto(`${base}/play/?autostart=1&questoffer=off&fresh=1&resetgame=1&memqa=1&streetdemo=GIF12PMQ5121D68`, { waitUntil: 'load' });
        await page.waitForFunction(() => window.groddleQA?.travel && window.groddleQA.snapshot?.()?.street?.tsid === 'GIF12PMQ5121D68' && !document.body.classList.contains('is-booting'), null, { timeout: 90_000 });
        await page.waitForTimeout(1500);
        const where = () => page.evaluate(() => JSON.parse(localStorage.getItem('groddle_player_location') || 'null'));
        const before = await where();
        // The destination's shrine sheets never arrive (#818: the street no longer waits on them past 2 s; the save names it from the start).
        await page.route('**/assets/sprites/shrines/**', () => {});
        page.evaluate(() => window.groddleQA.travel('GCR10157DMK1L0G')).catch(() => {});
        await page.waitForTimeout(6000);
        const during = await where();
        const street = await page.evaluate(() => window.groddleQA.snapshot?.()?.street?.tsid || '');
        seen = { before, during, street };
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    assert.equal(seen.before?.tsid, 'GIF12PMQ5121D68', JSON.stringify(seen));
    assert.equal(seen.during?.tsid, 'GCR10157DMK1L0G', `the save names the destination while its load hangs: ${JSON.stringify(seen)}`);
    // Its spot is the destination's arrival, not the old street's spot under the new street's id.
    const expected = tripStartSpot(street('GCR10157DMK1L0G'), {}, { table: JSON.parse(read('public/assets/content/street-arrivals.json')) });
    assert.deepEqual({ x: seen.during.x, y: seen.during.y }, { x: Math.round(expected.x), y: Math.round(expected.y) }, JSON.stringify(seen));
  });
});
