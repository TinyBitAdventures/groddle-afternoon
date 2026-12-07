/**
 * #1045 (R59e): memory after a six-street walk. Before #1045 a computer kept every street's decoded
 * art until it had been off the GPU for 30 s, and Pixi kept each street's sheets on the GPU for 20 s,
 * so a player running through six streets held all of them at once (Chrome: decoded pictures plus GPU
 * textures +720 MB from the first street to the last; Firefox's page 1.7 GB to 4.1 GB in the report).
 * Now a computer keeps the street in front and the one before it (js/lite-memory.js STREETS_KEPT) and
 * a trip sweeps the GPU copies the last street never drew (js/upload-pump.js unloadUndrawnSince).
 *
 * The browser walk is tools/qa/walk-memory.mjs: Oktyabrya, then six trips 4 s apart, at 1579x912 and
 * device scale 1.6, with the Firefox picture pipeline on (&imgpipe=1; Chrome keeps <img> by default,
 * which holds about +620 MB here). It fails if what the game holds (decoded pictures + GPU textures) after the walk
 * is more than HELD_GROWTH_BUDGET_MB above the first street's (after #1045: about +470 MB; the
 * streets' own art differs, so it never ends at zero). Holds the browser lock (about 45 s).
 * Run: node --test tests/walk-memory-1045.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { WALK_ROUTE, walkSummary } from '../tools/qa/walk-memory.mjs';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** Decoded pictures + GPU textures, MB, that the walk may end above the first street's. */
export const HELD_GROWTH_BUDGET_MB = 600;

describe('tools/qa/walk-memory.mjs walkSummary', () => {
  it('gives first, last, growth and peak of what the game holds and of the page', () => {
    const s = walkSummary([
      { decodedMB: 600, gpuTextureMB: 400, processMB: 1700 },
      { decodedMB: 1200, gpuTextureMB: 900, processMB: 2400 },
      { decodedMB: 800, gpuTextureMB: 500, processMB: 2100 },
    ]);
    assert.deepEqual(s, { streets: 3, heldFirstMB: 1000, heldLastMB: 1300, heldGrowthMB: 300, heldPeakMB: 2100, gpuPeakMB: 900, processFirstMB: 1700, processLastMB: 2100, processGrowthMB: 400, processPeakMB: 2400 });
  });

  it('a page figure it could not read stays null', () => {
    const s = walkSummary([{ decodedMB: 1, gpuTextureMB: 1, processMB: null }, { decodedMB: 2, gpuTextureMB: 2 }]);
    assert.equal(s.processGrowthMB, null);
    assert.equal(s.heldGrowthMB, 2);
  });

  it('walks Oktyabrya and six streets', () => {
    assert.equal(WALK_ROUTE.length, 7);
    assert.equal(new Set(WALK_ROUTE).size, 7);
  });
});

describe('#1045: a six-street walk in the browser ends near the first street', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
  });
  after(async () => {
    await h.server?.stop();
  });

  it(`decoded pictures + GPU textures grow at most ${HELD_GROWTH_BUDGET_MB} MB over the walk`, { timeout: 30 * 60_000 }, async () => {
    const { measureWalkMemory } = await import('../tools/qa/walk-memory.mjs');
    const { rows, summary } = await measureWalkMemory({ port: h.server.address().port, dwellMs: 4000, query: 'imgpipe=1', label: 'walk-memory-1045' });
    assert.equal(rows.length, WALK_ROUTE.length);
    assert.ok(rows.every((r) => r.street), 'every street arrived');
    assert.ok(summary.heldGrowthMB <= HELD_GROWTH_BUDGET_MB, `held +${summary.heldGrowthMB} MB (first ${summary.heldFirstMB}, last ${summary.heldLastMB}, peak ${summary.heldPeakMB})`);
  });
});
