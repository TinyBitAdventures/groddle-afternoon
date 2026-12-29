/**
 * #898 (desktop 1687 x 967, Modern, inside the house): hovering a Storage Display Box high on the wall,
 * its hover label ("126 Snails (in a Storage Display Box)") went under the house's Decorate / Cultivate /
 * Change Style row. The label was drawn in the Pixi canvas (game.js makePromptChip), and #homes-modes is a
 * page element over the canvas (homes-feature.js .homes-modes, z calc(var(--z-hud) + 13)); with the
 * arrival notice up promptKeepClear moved the label down off the notice, straight into the row.
 *
 * Glitch drew tips over every HUD piece (TSMainView.as 303 adds the TipDisplayManager after
 * main_container; the tip above its target, TipDisplayManager.as 399). The label is now a page element
 * (js/world-tip.js, layer --z-world-tip) placed after every render from the chip's own anchor.
 *
 * Expect: the label is up, stands where the chip stands (bottom centre within a px or so), is the top
 * element where it meets the row, its layer is over the row, the top bar, the minimap and the drawer,
 * and it keeps its place on the chip frame by frame while the camera moves.
 * Holds the browser lock (GRODDLE_BROWSER_LOCK). Run: node --test tests/world-tip-over-hud-898.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let hasPlaywright = true;
try { await import('../tools/qa/playwright-env.mjs'); await import('playwright'); } catch { hasPlaywright = false; }

const PLAY = '/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=decorate&ui=modern&awardautoclose=1&seasonnotice=off';

describe('#898 the hover label draws over the house buttons', { skip: !hasPlaywright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'world-tip-over-hud-898', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1687, height: 967 } });
    h.page = await h.ctx.newPage();
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop?.();
  });

  it('a high display box names its contents over Decorate / Cultivate / Change Style', { timeout: 120_000 }, async () => {
    const tab = h.page;
    await tab.goto(`http://127.0.0.1:${h.server.address().port}${PLAY}`);
    await tab.waitForFunction(() => globalThis.groddleHomePieces?.list?.().some((r) => r.classTsid === 'bag_furniture_sdb'), null, { timeout: 40_000 });
    const id = await tab.evaluate(() => globalThis.groddleHomePieces.place('bag_furniture_sdb', 450));
    await tab.waitForTimeout(800);
    // Decorate's camera glides to its place: take hold once the box stands still, or a busy machine's press misses it.
    await tab.waitForFunction((i) => {
      const at = globalThis.groddleHomePieces.point(i);
      const was = globalThis.__stood;
      const still = was && Math.hypot(at.x - was.x, at.y - was.y) < 0.2;
      globalThis.__stood = { x: at.x, y: at.y, n: still ? was.n + 1 : 0 };
      return globalThis.__stood.n >= 4;
    }, id, { timeout: 15_000, polling: 100 });
    // Drag it to the top of the wall, as the player's column of boxes reaches the ceiling.
    const p = await tab.evaluate(([i]) => globalThis.groddleHomePieces.point(i), [id]);
    await tab.mouse.move(p.x, p.y); await tab.waitForTimeout(300); await tab.mouse.down(); await tab.waitForTimeout(200);
    await tab.mouse.move(p.x, p.y - 30, { steps: 5 }); await tab.mouse.move(p.x, 40, { steps: 20 }); await tab.waitForTimeout(200); await tab.mouse.up();
    await tab.waitForTimeout(600);
    for (let k = 0; k < 2 && await tab.evaluate(() => globalThis.groddleHomePieces.mode()); k++) { await tab.keyboard.press('Escape'); await tab.waitForTimeout(500); }
    assert.equal(await tab.evaluate(() => globalThis.groddleHomePieces.mode()), null, 'Decoration Mode is off, as in the report');
    await tab.evaluate(([i]) => globalThis.groddleHomePieces.show(i, 'snail', 126), [id]);
    // The arrival notices sit at the top centre too (the label keeps off those): let them go, as in the
    // player's pictures, so the label stands at the box's top, on the row.
    await tab.waitForFunction(() => !document.querySelector('#notify-notices > *, #game-root .notify-stack .notice, #game-root [data-notice]'), null, { timeout: 30_000 }).catch(() => {});
    await tab.waitForTimeout(300);
    const q = await tab.evaluate(([i]) => globalThis.groddleHomePieces.point(i), [id]);
    await tab.mouse.move(q.x - 300, q.y + 200); await tab.waitForTimeout(200);
    await tab.mouse.move(q.x, q.y, { steps: 8 });
    // Moving across furniture outside Decorate can show the one-time loose-move toast; wait until notices clear.
    await tab.waitForFunction(() => !document.querySelector('#notify-notices > *'), null, { timeout: 25_000 }).catch(() => {});
    await tab.waitForTimeout(500);

    const s = await tab.evaluate(([i]) => {
      const d = document.querySelector('canvas[aria-label="Groddle game world"]').dataset;
      const m = document.getElementById('homes-modes');
      const r = m.getBoundingClientRect();
      // Before the fix there is no page label: the chip is in the canvas, its bottom at the box's hit top - 12
      // view px, 22 tall (game.js makePromptChip), measured from the canvas data instead.
      const canvasChip = () => {
        const cv = document.querySelector('canvas[aria-label="Groddle game world"]');
        const c = cv.getBoundingClientRect();
        const k = Number(cv.dataset.stageScale) || 1;
        const pt = globalThis.groddleHomePieces.point(i);
        const box = globalThis.groddleQA.drawnArt('bag_furniture_sdb').filter((a) => Math.abs(a.bounds.x + a.bounds.width / 2 - pt.x) < 40).reduce((a, b) => (b.bounds.y < a.bounds.y ? b : a)).bounds;
        const left = c.left + (Number(cv.dataset.promptScreenX) - Number(cv.dataset.promptWidth) / 2) * k;
        return { left, right: left + Number(cv.dataset.promptWidth) * k, top: box.y - 34 * k, bottom: box.y - 12 * k };
      };
      const t = globalThis.groddleQA.worldTip?.() ?? { shown: '', tip: null, chip: canvasChip(), z: null };
      const area = t.tip || t.chip;
      const z = (sel) => { const el = document.querySelector(sel); return el ? Number(getComputedStyle(el).zIndex) || 0 : null; };
      let top = '';
      if (area && area.left < r.right && area.right > r.left && area.top < r.bottom && area.bottom > r.top) {
        // The label takes no pointer (the world under it keeps the hover): let hit testing see it for one read.
        const tipEl = document.getElementById('world-tip');
        if (tipEl) tipEl.style.pointerEvents = 'auto';
        const el = document.elementFromPoint((Math.max(area.left, r.left) + Math.min(area.right, r.right)) / 2, (Math.max(area.top, r.top) + Math.min(area.bottom, r.bottom)) / 2);
        top = el?.closest('#world-tip') ? 'world-tip' : `${el?.tagName}#${el?.id}.${el?.className}`;
        if (tipEl) tipEl.style.pointerEvents = '';
      }
      return { hint: d.enterHint, zone: d.promptZone, t, modes: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, hidden: m.hidden }, top,
        z: { tip: Number(t.z), modes: z('#homes-modes'), bar: z('#wrap > header.top-bar'), minimap: z('#street-minimap'), drawer: z('#local-chat-dock'), panel: Number(getComputedStyle(document.documentElement).getPropertyValue('--z-panel')) } };
    }, [id]);
    console.log(JSON.stringify(s));
    assert.match(s.hint, /126 Snails \(in a Storage Display Box\)/, 'the hover names the count');
    assert.equal(s.modes.hidden, false, 'the Decorate / Cultivate / Change Style row is up');
    assert.equal(s.top, 'world-tip', `the label meets the row and is on top there, not the buttons (${JSON.stringify(s.t)})`);
    assert.ok(s.t.tip, `the hover label is on the page (${JSON.stringify(s.t)})`);
    assert.match(s.t.shown, /126 Snails \(in a Storage Display Box\)/, 'it says what the chip says');
    const mid = (b) => (b.left + b.right) / 2;
    assert.ok(Math.abs(mid(s.t.tip) - mid(s.t.chip)) <= 1.5 && Math.abs(s.t.tip.bottom - s.t.chip.bottom) <= 1.5, `it stands where the chip stands: ${JSON.stringify(s.t)}`);
    for (const k of ['modes', 'bar', 'minimap', 'drawer']) if (s.z[k] !== null) assert.ok(s.z.tip > s.z[k], `its layer ${s.z.tip} is over ${k} (${s.z[k]})`);
    assert.ok(s.z.tip < s.z.panel, `under every panel (${s.z.panel})`);

    // The camera moves (the avatar set down further along): the label keeps to the chip every frame.
    await tab.evaluate(() => {
      const f = globalThis.groddleQA.cameraFrame();
      globalThis.groddleQA.placeAvatar(f.playerX + 90, globalThis.groddleQA.snapshot?.().player?.y ?? 500);
    });
    const trail = await tab.evaluate(() => new Promise((resolve) => {
      const out = [];
      const step = () => {
        const t = globalThis.groddleQA.worldTip();
        if (t.tip && t.chip) out.push({ cam: t.camX, dx: (t.tip.left + t.tip.right) / 2 - (t.chip.left + t.chip.right) / 2, dy: t.tip.bottom - t.chip.bottom });
        if (out.length < 60 && performance.now() - t0 < 4000) requestAnimationFrame(step); else resolve(out);
      };
      const t0 = performance.now();
      requestAnimationFrame(step);
    }));
    const cams = new Set(trail.map((f) => Math.round(f.cam * 10)));
    const worst = Math.max(0, ...trail.map((f) => Math.max(Math.abs(f.dx), Math.abs(f.dy))));
    console.log(JSON.stringify({ frames: trail.length, cams: cams.size, worst }));
    assert.ok(trail.length >= 10, `the label stayed up while the camera moved (${trail.length} frames)`);
    assert.ok(cams.size >= 3, `the camera moved (${cams.size} positions)`);
    assert.ok(worst <= 1.5, `no frame left the label off its chip (worst ${worst.toFixed(2)} px)`);
  });
});

describe('#898 the hover label\'s placement (js/world-tip.js)', () => {
  it('stands its bottom centre on the chip\'s anchor, on whole device pixels', async () => {
    const { worldTipPlacement, worldTipScale } = await import('../public/js/world-tip.js?v=211f6aca');
    const screen = { width: 960, height: 550 };
    const canvas = { left: 0, top: 0, width: 1687, height: 966.5 };
    const k = worldTipScale({ chipScale: 1, screen, canvas });
    assert.equal(k, 1.757);
    const p = worldTipPlacement({ anchor: { x: 480, y: 100 }, screen, canvas, size: { width: 101, height: 22 * k }, dpr: 3.35 });
    assert.ok(Math.abs(p.x + 50.5 - 843.5) <= 1 / 3.35 && Math.abs(p.y + 22 * k - 175.73) <= 1 / 3.35, JSON.stringify(p));
    for (const v of [p.x, p.y]) assert.ok(Math.abs(v * 3.35 - Math.round(v * 3.35)) < 1e-9, `${v} is on a device pixel`);
    assert.equal(worldTipScale({ chipScale: 0.5, screen, canvas: { ...canvas, height: 550 } }), 0.5, 'the world\'s zoom scales it');
  });
  it('has its own layer in the token block, over the HUD and under the panels', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /--z-world-tip: calc\(var\(--z-overlay\) - 1\);/);
    assert.match(css, /\.world-tip \{[^}]*z-index: var\(--z-world-tip\); pointer-events: none;/);
  });
});
