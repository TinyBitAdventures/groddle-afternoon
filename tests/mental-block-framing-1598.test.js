/**
 * #1598 (Austin's pick 2026-12-19, Explainer dec-19-evening-check call 13 A): Mental Block's camera frames
 * a whole station as Glitch's did (reference video Y0GgASrJ_GE 72-78 s: the tube and its grey arrows over
 * the blocks while you play), and the Limit board stays clear of the pack bar. The rooms ask for a view
 * FIT_VIEW_H tall (the scene's fitViewH, js/location-view.js computerStage) and hold the camera still in
 * it (sourceWorldH, movement.js cameraHoldsStillY / cameraPinnedY); an upright phone already shows the
 * room's whole height and keeps following the feet. Before, the view was 408-461 px tall with the feet
 * at 0.9 of it (y_cam_offset 240): the tube's mouth sat 170-280 CSS px over the window's top.
 *
 * The model: the game's own stage and pinned-camera rules with the HUD measured in Chrome (the top
 * bar's foot 48 CSS px down the canvas, the pack bar's top 64 CSS px over its bottom, at 1280x720,
 * 1352x802 and 1909x880). The browser half measures the real page at those sizes and a 390x844 phone.
 * Since 2026-12-29 each level is its picture's own height (600 and 800 px, mackenzie's whole-level
 * pictures) and the view asks for the level's height and a little over it for the top bar.
 * Run: node --test tests/mental-block-framing-1598.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeRoomCtx } from './room-autoplay-harness.js';
import { MIN_PACK_HEIGHT, reachableFloorY, stageFor } from '../public/js/location-view.js?v=5a99fc17';
import { cameraHoldsStillY, cameraPinnedY, MIN_GROUND_CLEARANCE } from '../public/js/movement.js?v=9e4bf130';
import { FIT_VIEW_H, levelGeometry, room } from '../public/js/quest-rooms/mental-block.js?v=9ae2e9af';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const TOP_BAR_CSS = 48;
const PACK_COVER_CSS = 64;
/** The tube's body that must show over its mouth (world px): Mental Block's tube hangs 116 px from the level's top. */
const TUBE_SHOWN = 60;
/**
 * The arrows in mackenzie's pictures (world y, top and tip): Mental Block's hang from the level's very top, so
 * under the top bar their heads (the 32 px over the tip) show; Mental Block 2's hang lower and show whole.
 */
const ARROW = { mb1: [10, 82], mb2: [154, 226] };
const arrowShown = (stage) => (stage === 'mb1' ? ARROW.mb1[1] - 32 : ARROW.mb2[0]);
/** What must show of a level's first station: arrows, tube mouth, the Limit panel (its words to the queue box's foot). */
function facts(stage) {
  const s = levelGeometry(stage).sections[0];
  return { ARROW_TOP_Y: arrowShown(stage), ARROW_TIP_Y: ARROW[stage][1], TUBE_MOUTH_Y: s.mouthY, BOARD_TOP_Y: s.limit.word[1] - 12, BOARD_BOTTOM_Y: s.limit.box[1], SHELF_Y: s.shelfY, CORR_Y: s.corrY };
}
const SIZES = [[1280, 720], [1352, 802], [1909, 880]];

/** What a computer window shows of the room (world y) with the feet on `feetY`, by the game's rules. */
function computerFrame(scene, [width, height], feetY) {
  const stage = stageFor({ width, height, packReserve: MIN_PACK_HEIGHT, sceneHeight: scene.height, fitViewH: scene.background.fitViewH });
  const s = stage.scale;
  const viewH = stage.viewH;
  const holds = cameraHoldsStillY(scene.background.sourceWorldH, viewH);
  // game.js cameraFeetMaxScreenY: over the measured pack row, MIN_GROUND_CLEARANCE kept.
  const feetMax = Math.max(viewH, viewH + MIN_PACK_HEIGHT - PACK_COVER_CSS / s) - MIN_GROUND_CLEARANCE;
  const camY = holds
    ? cameraPinnedY({ feetY, pinFeetY: reachableFloorY(scene.platforms, scene.height - 80, scene.width), worldHeight: scene.height + MIN_GROUND_CLEARANCE, viewHeight: viewH, feetMax, headroom: 110, streetHeight: scene.background.sourceWorldH })
    : Math.max(0, feetY - 0.9 * viewH); // the room's y_cam_offset 240 (anchor 0.9), following
  return { holds, s, viewH, top: camY + TOP_BAR_CSS / s, bottom: camY + (height - PACK_COVER_CSS) / s };
}

describe('#1598 Mental Block frames a whole station (the game\'s camera rules)', () => {
  for (const stage of ['mb1', 'mb2']) {
    const ctx = fakeRoomCtx(room, { stage });
    ctx.engine.buildStreetScene = () => new ctx.PIXI.Container();
    const scene = room.build(ctx, stage);
    const F = facts(stage);

    it(`${stage}: the room asks for a ${FIT_VIEW_H[stage]} px view and a camera that holds still in it`, () => {
      assert.equal(scene.background.fitViewH, FIT_VIEW_H[stage]);
      assert.equal(scene.background.sourceWorldH, scene.height);
      assert.ok(cameraHoldsStillY(scene.height, FIT_VIEW_H[stage]), 'the view is within the hold margin of the room');
    });

    for (const size of SIZES) {
      it(`${stage} ${size.join('x')}: on the shelf and in the corridor, the tube, its arrows and the Limit board show`, () => {
        for (const feet of [F.SHELF_Y, F.CORR_Y, levelGeometry(stage).sections[0].solids[0]?.top ?? F.SHELF_Y]) {
          const f = computerFrame(scene, size, feet);
          const at = `feet ${feet}: ${JSON.stringify(f)}`;
          assert.equal(f.holds, true, at);
          assert.ok(f.top <= F.ARROW_TOP_Y, `arrows' tops in view, ${at}`);
          assert.ok(f.top <= F.TUBE_MOUTH_Y - TUBE_SHOWN, `a block of tube over its mouth, ${at}`);
          assert.ok(f.bottom >= F.BOARD_BOTTOM_Y + 8 && f.bottom >= F.CORR_Y, `the board and corridor floor over the pack, ${at}`);
          // Not shrunk past Glitch's size: the avatar (~130 px) at least ~90 CSS px tall.
          assert.ok(f.s >= 0.7, `scale ${f.s}`);
        }
      });
    }
  }
});

describe('#1598 in the browser: the framing as drawn', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'mental-block-framing-1598', waitMs: 30 * 60_000 });
    h.url = (quest) => `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questfx=0&questoffer=off&questdemo=${quest}&mbstation=1`;
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** Screen boxes (CSS px) of the visible area, the arrows, the tube mouth and the board. */
  const measure = (p, F) => p.evaluate((f) => {
    const c = document.querySelector('canvas');
    const cr = c.getBoundingClientRect();
    const cam = window.groddleQA.cameraFrame();
    const s = Number(c.dataset.stageScale);
    const shown = (el) => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
    let top = cr.top;
    for (const el of [document.querySelector('#wrap > header.top-bar'), document.getElementById('street-nameplate')]) if (shown(el)) top = Math.max(top, el.getBoundingClientRect().bottom);
    const pack = document.getElementById('pack-bar');
    const bottom = shown(pack) ? Math.min(cr.bottom, pack.getBoundingClientRect().top) : cr.bottom;
    const y = (wy) => cr.top + (wy - cam.camY) * s;
    return { top, bottom, arrowTop: y(f.ARROW_TOP_Y), mouth: y(f.TUBE_MOUTH_Y), arrowTip: y(f.ARROW_TIP_Y), boardTop: y(f.BOARD_TOP_Y), boardBottom: y(f.BOARD_BOTTOM_Y), feet: Number(c.dataset.playerScreenY) + cam.camY };
  }, { ARROW_TOP_Y: F.ARROW_TOP_Y, ARROW_TIP_Y: F.ARROW_TIP_Y, TUBE_MOUTH_Y: F.TUBE_MOUTH_Y, BOARD_TOP_Y: F.BOARD_TOP_Y, BOARD_BOTTOM_Y: F.BOARD_BOTTOM_Y });

  /** On the shelf, then down the ladder shaft and over to the board (the room puts back a fall through the shelf). */
  async function visit(p, stage, check) {
    const s = levelGeometry(stage).sections[0];
    const F = facts(stage);
    // The street you come from draws first: the avatar is put down only once the room stands.
    await p.waitForFunction(() => { const d = document.querySelector('canvas')?.dataset; return window.groddleQA?.cameraFrame && d?.cameraY && d.qiRoom === 'mental_block' && Number(d.playerY) < 900; }, null, { timeout: 30000 });
    for (const [spot, x, y] of [['shelf', s.positions[0], F.SHELF_Y], ['corridor', s.pillar[0] - 40, F.CORR_Y]]) {
      if (spot === 'corridor') { await p.evaluate(([x0, yy]) => window.groddleQA.placeAvatar(x0, yy - 4), [s.x0, y]); await p.waitForTimeout(300); }
      await p.evaluate(([xx, yy]) => window.groddleQA.placeAvatar(xx, yy - 4), [x, y]);
      await p.waitForTimeout(1600);
      const m = await measure(p, F);
      assert.ok(Math.abs(m.feet - y) < 6, `${spot}: placed (${JSON.stringify(m)})`);
      check(spot, m);
    }
  }

  it('computer windows: the tube with its arrows and the whole board show between the top bar and the pack, on the shelf and in the corridor', { timeout: 120_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: SIZES[0][0], height: SIZES[0][1] } });
    try {
      const p = await ctx.newPage();
      p.setDefaultTimeout(20000);
      for (const [quest, stage] of [['mental_block', 'mb1'], ['mental_block_2', 'mb2']]) {
        await p.goto(h.url(quest));
        for (const [width, height] of quest === 'mental_block' ? SIZES : [SIZES[0]]) {
          await p.setViewportSize({ width, height });
          await visit(p, stage, (spot, m) => {
            const at = `${stage} ${width}x${height} ${spot}: ${JSON.stringify(m)}`;
            assert.ok(m.arrowTop >= m.top, `arrows' tops under the top bar, ${at}`);
            assert.ok(m.mouth - m.top >= 60, `the tube over its mouth shows, ${at}`);
            assert.ok(m.boardTop >= m.top && m.boardBottom <= m.bottom, `the Limit board clear of the pack bar, ${at}`);
          });
        }
      }
    } finally { await ctx.close(); }
  });

  it('an upright phone (390 x 844): the tube\'s mouth and arrows and the whole board show', { timeout: 90_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: IPHONE_UA });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    try {
      const p = await ctx.newPage();
      p.setDefaultTimeout(20000);
      await p.goto(h.url('mental_block_2'));
      await visit(p, 'mb2', (spot, m) => {
        const at = `${spot}: ${JSON.stringify(m)}`;
        // In the corridor the arrows' stems may reach under the top bar's islands; their heads (32 px over the tip) show.
        if (spot === 'shelf') assert.ok(m.arrowTop >= m.top, `arrows, ${at}`);
        else assert.ok(m.arrowTip - 20 >= m.top, `arrow heads, ${at}`);
        assert.ok(m.mouth >= m.top + 20, `the mouth, ${at}`);
        assert.ok(m.boardTop >= m.top && m.boardBottom <= m.bottom, `the Limit board clear of the pack bar, ${at}`);
      });
    } finally { await ctx.close(); }
  });
});
