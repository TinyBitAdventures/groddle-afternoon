/**
 * #2237: Medium Alakol / Medium Kajuu model homes + owned Medium Alakol Estate mobile portrait camera framing.
 *
 * On mobile portrait (402x812, viewH ~999), CAMERA_HOLD_MARGIN = 150 catches 1100px two-storey homes
 * (GHV3O6D3AG32NTH Medium Alakol Model Home, GIF1737DK0526F5 Medium Kajuu Model Home, and owned
 * alakol-medium.json) into cameraPinnedY. Previously cameraPinnedY pinned to the lower yard
 * (pinFeetY = 1009) and only lifted when the head hit the top HUD, leaving camY = +101 on the upper
 * floor (y = 461): ceiling clipped behind the top HUD and feet at ~32% down the screen with 57%+
 * empty cliff/trees below.
 *
 * Fix: when anchor is provided and pinFeetY - cameraHoldY > CAMERA_UPPER_STOREY_RISE (350),
 * cameraPinnedY lifts to Math.min(pinnedY, cameraTargetY(cameraHoldY, worldH, viewH, anchor, topSlack)).
 * Keyed on cameraHoldY so jumps on both storeys remain bob-free, gentle hills (Estevan Hummock 153px,
 * #1178 243px) stay untouched, and existing anchor-less callers keep their exact contract.
 *
 * Run: node --test tests/alakol-portrait-camera-2237.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  CAMERA_HOLD_MARGIN,
  CAMERA_UPPER_STOREY_RISE,
  cameraHoldFeetY,
  cameraHoldsStillY,
  cameraPinnedY,
  cameraTargetY,
} from '../public/js/movement.js?v=9e4bf130';

const ROOT = join(import.meta.dirname, '..');
let playwright = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  playwright = await import('playwright');
} catch { /* no Playwright */ }

function loadHomeGeometry(relPath) {
  const j = JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
  const t = j.bounds.t;
  const streetHeight = j.bounds.b - j.bounds.t;
  const yardPlatforms = j.platforms.filter((p) => p.id.includes('_yard_'));
  const mainPlatforms = j.platforms.filter((p) => p.id.includes('_main_'));
  const roofPlatform = j.platforms.find((p) => p.id.includes('under_roof'));
  const pinFeetY = Math.max(...yardPlatforms.flatMap((p) => [p.y1 - t, p.y2 - t]));
  const upperFloorY = Math.round(
    mainPlatforms.reduce((s, p) => s + (p.y1 + p.y2) / 2 - t, 0) / mainPlatforms.length,
  );
  const ceilingY = roofPlatform ? roofPlatform.y1 - t : NaN;
  return { label: j.label, streetHeight, pinFeetY, upperFloorY, ceilingY };
}

describe('#2237: multi-storey portrait camera framing in movement.js', () => {
  const homes = [
    ['Medium Alakol Model Home (GHV3O6D3AG32NTH)', 'public/assets/streets/GHV3O6D3AG32NTH.json'],
    ['Medium Kajuu Model Home (GIF1737DK0526F5)', 'public/assets/streets/GIF1737DK0526F5.json'],
    ['Owned Medium Alakol Estate (alakol-medium)', 'public/assets/home-interiors/alakol-medium.json'],
  ];

  for (const [name, relPath] of homes) {
    it(`${name}: lifts pinned camera on upper storey, stays bob-free on jumps, and pins yard cleanly`, () => {
      const g = loadHomeGeometry(relPath);
      assert.equal(g.streetHeight, 1100);
      assert.equal(g.pinFeetY, 1009);
      assert.ok(g.pinFeetY - g.upperFloorY > CAMERA_UPPER_STOREY_RISE, `rise ${g.pinFeetY - g.upperFloorY} > ${CAMERA_UPPER_STOREY_RISE}`);

      // Mobile portrait 402x812 (viewH ~999, held by CAMERA_HOLD_MARGIN = 150).
      const viewHeight = 999;
      assert.equal(cameraHoldsStillY(g.streetHeight, viewHeight, CAMERA_HOLD_MARGIN), true);
      const common = {
        pinFeetY: g.pinFeetY,
        worldHeight: 1211,
        viewHeight,
        topSlack: 106,
        feetMax: 798,
        headroom: 110,
        streetHeight: g.streetHeight,
        anchor: 0.75,
      };

      // Standing on the upper house floor: lifts to frame upper storey (ceiling clears top HUD).
      const upperCamY = cameraPinnedY({ ...common, feetY: g.upperFloorY });
      const expectedUpper = cameraTargetY(g.upperFloorY, common.worldHeight, viewHeight, common.anchor, common.topSlack);
      assert.equal(upperCamY, expectedUpper);
      assert.equal(upperCamY, -106, 'view top rests right under the top HUD');
      const ceilingScreenY = g.ceilingY - upperCamY;
      assert.ok(ceilingScreenY > common.topSlack + 80, `ceiling (${ceilingScreenY}px) clearly below top HUD (${common.topSlack}px)`);
      const feetScreenY = g.upperFloorY - upperCamY;
      assert.ok(feetScreenY >= 500 && feetScreenY <= 650, `upper floor feet framed near center (${feetScreenY}px of ${viewHeight}px)`);

      // Jumping on the upper floor stays 100% bob-free (keyed on cameraHoldFeetY).
      let held = cameraHoldFeetY(NaN, { playerY: g.upperFloorY, onGround: true });
      for (const airY of [g.upperFloorY - 40, g.upperFloorY - 110, g.upperFloorY - 60, g.upperFloorY]) {
        held = cameraHoldFeetY(held, { playerY: airY, onGround: airY === g.upperFloorY });
        assert.equal(cameraPinnedY({ ...common, feetY: held }), upperCamY, `upper jump y=${airY}`);
      }

      // Standing in the lower yard (y = 920..1009): stays pinned to lower yard (identical to pre-#2237 pin), bob-free.
      const yardCamY = cameraPinnedY({ ...common, feetY: 940 });
      assert.equal(yardCamY, 940 - common.feetMax, 'lower yard keeps feet clear of touch controls (142)');
      assert.equal(yardCamY, cameraPinnedY({ ...common, anchor: NaN, feetY: 940 }), 'lower yard pin unchanged');
      let yardHeld = cameraHoldFeetY(NaN, { playerY: 940, onGround: true });
      for (const airY of [890, 820, 880, 940]) {
        yardHeld = cameraHoldFeetY(yardHeld, { playerY: airY, onGround: airY === 940 });
        assert.equal(cameraPinnedY({ ...common, feetY: yardHeld }), yardCamY, `yard jump y=${airY}`);
      }
    });
  }

  it('leaves gentle hills (Estevan Hummock 153px, #1178 243px) and anchor-less callers completely untouched', () => {
    // Estevan Hummock: pinFeetY 938, hill peak 785 (153px rise <= 350).
    const estevan = { pinFeetY: 938, worldHeight: 1140, viewHeight: 999, topSlack: 106, feetMax: 798, headroom: 110, anchor: 0.75 };
    for (const feetY of [938, 925, 860, 785]) {
      assert.equal(cameraPinnedY({ ...estevan, feetY }), 140, `Estevan feetY=${feetY}`);
    }

    // #1178 hall test: pinFeetY 943, floor 700 (243px rise <= 350).
    const hall = { pinFeetY: 943, worldHeight: 1152.5, viewHeight: 873, topSlack: 109, feetMax: 663.5, headroom: 110, streetHeight: 1000, anchor: 0.75 };
    assert.equal(cameraPinnedY({ ...hall, feetY: 700 }), 1000 - 873);

    // Anchor-less callers keep exact #946 / #1811 contract.
    assert.equal(cameraPinnedY({ pinFeetY: 938, worldHeight: 1140, viewHeight: 999, topSlack: 106, feetMax: 798, headroom: 110, feetY: 300 }), 84);
    assert.equal(cameraPinnedY({ pinFeetY: 700, worldHeight: 900, viewHeight: 830, topSlack: 108, feetMax: 600, headroom: 110, streetHeight: 750, feetY: 264 }), 46);
  });
});

const LOCK_WAIT_MS = 30 * 60_000;
describe('#2237 live portrait framing on Chrome (402x812)', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(ROOT, 'public') });
    chrome = await openBrowser({ label: 'alakol-portrait-camera-2237 test', waitMs: LOCK_WAIT_MS });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function probeSpot(tsid, x, y) {
    const ctx = await chrome.browser.newContext({ viewport: { width: 402, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${tsid}&streetx=${x}&streety=${y}`);
      await tab.waitForFunction(() => {
        const f = window.groddleQA?.cameraFrame?.();
        return f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden');
      }, null, { timeout: 40_000 });
      await tab.waitForTimeout(1500);
      const readCam = () => tab.evaluate(() => {
        const f = window.groddleQA.cameraFrame();
        const c = document.querySelector('canvas').dataset;
        return { camY: f.camY, viewH: f.viewH, streetH: f.streetH, playerY: Number(c.playerY), playerScreenY: Number(c.playerScreenY), pin: f.pin };
      });
      const beforeJump = await readCam();
      const ys = [beforeJump.camY];
      await tab.keyboard.down('Space');
      await tab.waitForTimeout(120);
      await tab.keyboard.up('Space');
      for (let i = 0; i < 20; i++) {
        await tab.waitForTimeout(50);
        ys.push((await readCam()).camY);
      }
      return { ...beforeJump, jumpMove: Math.max(...ys) - Math.min(...ys) };
    } finally {
      await ctx.close();
    }
  }

  for (const [label, tsid] of [['Medium Alakol Model Home', 'GHV3O6D3AG32NTH'], ['Medium Kajuu Model Home', 'GIF1737DK0526F5']]) {
    it(`${label}: upper floor lifts camera clear of top HUD and stays bob-free on jump`, { timeout: 120_000 }, async () => {
      const upper = await probeSpot(tsid, 2700, 460);
      assert.equal(upper.streetH, 1100);
      assert.ok(upper.camY < -50, `upper floor camY lifted clear of HUD: ${JSON.stringify(upper)}`);
      assert.ok(upper.playerScreenY > 450 && upper.playerScreenY < 680, `upper floor player framed cleanly: ${JSON.stringify(upper)}`);
      assert.ok(upper.jumpMove < 1, `upper floor jump stays bob-free: ${JSON.stringify(upper)}`);
    });
  }

  it('Medium Alakol Model Home: lower yard stays pinned to yard and bob-free on jump', { timeout: 120_000 }, async () => {
    const yard = await probeSpot('GHV3O6D3AG32NTH', 1200, 930);
    assert.ok(yard.camY > 50, `lower yard stays pinned to yard: ${JSON.stringify(yard)}`);
    assert.ok(yard.jumpMove < 1, `lower yard jump stays bob-free: ${JSON.stringify(yard)}`);
  });
});
