/**
 * #1531: "When in decorate mode, with change style open, if you have selected a different style and then try
 * to move the item, it flips back to the original style while moving it and then flashes back to the newly
 * selected style once you drop it."
 *
 * The style picker previews a style on the placed piece (homes-feature upgradePreview, G358 / ticket 52), and
 * the piece in the room draws that preview (furnitureView). A drag carried a ghost made from the piece's own
 * saved style (beginMove placing.upgradeId, updateGhost's `own`), so the carried piece flipped back. Now the
 * ghost wears what the piece shows (carriedStyle): the preview while one is up, else its own style. The
 * preview stays a preview: the move never writes it to the row (moveFurniture keeps upgradeId), and Cancel
 * puts the piece back in its own style.
 *
 * Browser part: 1280x800, solo, homedemo=decorate + furnupautoplay=pick (the picker open on a Chair with a
 * free style chosen). Holds the browser lock under 60 s.
 * Run: node --test tests/decorate-drag-style-1531.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { carriedStyle } from '../public/js/features/homes-feature.js?v=5e81c32d';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const SHOTS = process.env.GRODDLE_SHOTS || '';

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

describe('#1531 the carried piece wears the style it shows (pure)', () => {
  it('its own style with no preview, the previewed style while the picker shows one', () => {
    assert.equal(carriedStyle({ own: '12' }), '12');
    assert.equal(carriedStyle({ own: '', preview: '40' }), '40');
    assert.equal(carriedStyle({ own: '40', preview: '' }), '', 'previewing the plain style shows the plain style');
  });

  it('over the yard: its yard style (#1189), or the preview when that style may stand outdoors', () => {
    assert.equal(carriedStyle({ own: '', yard: true, yardStyle: '720' }), '720');
    assert.equal(carriedStyle({ own: '', preview: '55', yard: true, yardStyle: '720' }), '720', 'an indoor-only preview: the yard style');
    assert.equal(carriedStyle({ own: '', preview: '55', yard: true, yardStyle: '720', previewOutdoors: true }), '55');
  });

  it('wiring: makeGhost and updateGhost ask the shown style; the move itself never writes the preview', () => {
    const src = read('public/js/features/homes-feature.js');
    const ghost = src.slice(src.indexOf('function updateGhost('), src.indexOf('/** The game canvas\'s rect'));
    assert.match(ghost, /carriedStyle\(/);
    const make = src.slice(src.indexOf('function makeGhost('), src.indexOf('export const CULTIVATION_PIN'));
    assert.match(make, /shownStyle\(/);
    // The drop moves the row; its upgradeId is only written by saveFurnitureUpgrade (applyUpgrade).
    const place = src.slice(src.indexOf('function placeAtPointer('), src.indexOf('const st = activeCult();', src.indexOf('function placeAtPointer(')));
    assert.doesNotMatch(place, /upgradeId\s*=/);
    assert.doesNotMatch(place, /upgradePreview/);
  });
});

describe('#1531 in Chrome (1280x800, solo)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'decorate-drag-style-1531', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  it('a previewed style stays on the piece while it is dragged, and is not kept by the move', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&homedemo=decorate&furnupautoplay=pick`);
      const data = (k) => tab.evaluate((key) => document.querySelector('canvas')?.dataset[key] || '', k);
      await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.homeAutoplay === 'furnup:pick:chosen', null, { timeout: 60_000 });
      await tab.waitForTimeout(600);
      const P = (fn, ...a) => tab.evaluate(([f, args]) => globalThis.groddleHomePieces[f](...args), [fn, a]);
      const [idText, chosen] = (await data('furnupPicker')).split(':');
      const id = Number(idText);
      assert.ok(id && chosen, `the picker is open on a piece with a style chosen (${idText}:${chosen})`);
      const row = async () => (await P('list')).find((r) => r.id === id);
      const own = (await row()).upgradeId;
      assert.notEqual(own, chosen, 'the chosen style is not the piece\'s own');

      // Drag the piece by its middle, the picker still up.
      const drag = async (onMid) => {
        const at = await P('point', id);
        await tab.mouse.move(at.x, at.y);
        await tab.mouse.down();
        for (let i = 1; i <= 8; i += 1) await tab.mouse.move(at.x + i * 10, at.y, { steps: 2 });
        await tab.waitForTimeout(150);
        const mid = await onMid();
        await tab.mouse.up();
        await tab.waitForTimeout(400);
        return mid;
      };
      const wearing = await drag(async () => {
        if (SHOTS) await tab.screenshot({ path: join(SHOTS, 'decorate-drag-style-1531.png') });
        return data('homeGhostWear');
      });
      assert.equal(wearing, chosen, 'mid-drag the ghost wears the previewed style');
      const moved = await row();
      assert.equal(moved.upgradeId, own, 'the move did not keep the preview');
      // Cancel the picker: the piece is in its own style, nothing bought.
      await tab.keyboard.press('Escape');
      await tab.waitForTimeout(300);
      assert.equal(await data('furnupPicker'), '', 'the picker closed');
      assert.equal((await row()).upgradeId, own, 'still its own style after Cancel');
      const plain = await drag(() => data('homeGhostWear'));
      assert.equal(plain, own, 'with no preview, the ghost wears the piece\'s own style');

      // An applied style is the piece's own: the ghost wears it.
      assert.equal(await P('style', id, chosen), true);
      await tab.waitForTimeout(900);
      const applied = await drag(() => data('homeGhostWear'));
      assert.equal(applied, chosen, 'an applied style is carried in that style');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
