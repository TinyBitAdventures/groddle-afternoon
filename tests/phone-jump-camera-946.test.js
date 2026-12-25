/**
 * #946 (R22; an iPhone upright, 402 x 812): "The background of Level 1 West and Level 2 West in Ilmenskie
 * Caverns moves up and down as you jump." Upright, the view is 999 world px tall on a 1000 px street, so
 * Glitch's CameraMan (boundPt / setCameraCenterLimits) never moved it vertically; the remake's phone
 * camera could rise over the top (cameraTopSlack) and sink under the bottom (phoneFeetWorldHeight),
 * followed the feet through the jump, and every parallax layer rode it 1:1 (58 world px on Level 1 West).
 * Now a street no taller than the view holds the camera still (movement.js cameraHoldsStillY), framing
 * the floor last stood on; taller streets still follow.
 * Follow-up (Austin's pick 2026-12-04, "pin"): walking over Estevan Hummock (GLI32KHF0UD1AOK, the walk line
 * rises 140 px and falls again) still carried the view 137 px, the hold framing each floor stood on. Now the
 * camera keeps one height on such a street, as Glitch's did (CameraMan.as 449-452, LocationRenderer.as
 * 1146-1150), the highest that keeps the feet on the deepest floor over the phone's controls (G1229), and
 * follows only where the feet would go under the controls (movement.js cameraPinnedY).
 * #1178 (Austin 2026-12-11): a real iPhone upright shows 873-898 px of a 1000 px street (Safari's bars), so
 * the hold missed it and the camera rode every jump about 60 px, below the street's bottom. Now a street up
 * to CAMERA_HOLD_MARGIN (150 px) taller than the view holds too; a computer, a sideways phone and the tall
 * streets still follow.
 * Run: node --test tests/phone-jump-camera-946.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { CAMERA_HOLD_MARGIN, cameraCeilingHeadroom, cameraHoldFeetY, cameraHoldsStillY, cameraPinnedY } from '../public/js/movement.js?v=9e4bf130';

const root = join(import.meta.dirname, '..');
let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('#946: the vertical camera holds still on a street the view holds whole', () => {
  it('holds when the view is the street\'s height (2 px of rounding), follows a taller street', () => {
    assert.equal(cameraHoldsStillY(1000, 999), true);
    assert.equal(cameraHoldsStillY(1000, 1200), true);
    assert.equal(cameraHoldsStillY(1500, 999), false);
    assert.equal(cameraHoldsStillY(null, 999), false);
    // No margin: only the 2 px of rounding.
    assert.equal(cameraHoldsStillY(1000, 990, 0), false);
  });

  // #1178: a real iPhone upright (Safari's bars) shows 873-898 world px of a 1000 px street; the camera
  // followed each jump about 60 px there, below the street's bottom.
  it('#1178: holds a street only a little taller than the view (CAMERA_HOLD_MARGIN), follows the tall ones', () => {
    assert.equal(CAMERA_HOLD_MARGIN, 150);
    for (const view of [873, 898, 990]) assert.equal(cameraHoldsStillY(1000, view), true, `upright iPhone, ${view} px of 1000`);
    assert.equal(cameraHoldsStillY(1150, 1000), true);
    // A computer (493 px), a sideways phone and the tall streets still follow.
    assert.equal(cameraHoldsStillY(1000, 493), false);
    assert.equal(cameraHoldsStillY(700, 493), false);
    assert.equal(cameraHoldsStillY(1000, 560), false);
    assert.equal(cameraHoldsStillY(1200, 999), false);
    assert.equal(cameraHoldsStillY(1500, 873), false);
  });

  it('#1178: pinned on the near-height street, a jump moves nothing and the head stays in the view', () => {
    // An upright iPhone (873 px) on a 1000 px hall street (Estevan Hummock's, 689): the deepest floor 943,
    // the floor stood on 885, the feet over the controls at 663.5 px down the view.
    const base = { pinFeetY: 943, worldHeight: 1152.5, viewHeight: 873, topSlack: 109, feetMax: 663.5, headroom: 110, streetHeight: 1000 };
    const rest = cameraPinnedY({ ...base, feetY: 885 });
    // Never lower than the floor stood on needs (not the deepest floor's 279.5, the camera's very bottom).
    assert.equal(rest, 885 - 663.5);
    // A floor that clears the controls with the view at the street's bottom: the view stops there.
    assert.equal(cameraPinnedY({ ...base, feetY: 700 }), 1000 - 873);
    assert.equal(cameraPinnedY({ ...base, feetY: 943 }), 943 - 663.5);
    // The floor stood on is held through the jump (cameraHoldFeetY), so the pin is one height.
    let held = cameraHoldFeetY(NaN, { playerY: 885 });
    for (const y of [860, 820, 800, 830, 885]) {
      held = cameraHoldFeetY(held, { playerY: y, onGround: y === 885 });
      assert.equal(cameraPinnedY({ ...base, feetY: held }), rest, `feet ${y}`);
    }
    // A computer (no top bar): a high floor still brings the camera up to keep the head in the view.
    const desk = { pinFeetY: 600, worldHeight: 640, viewHeight: 493, topSlack: 0, feetMax: 453, headroom: 110 };
    assert.equal(cameraPinnedY({ ...desk, feetY: 600 }), 147);
    assert.equal(cameraPinnedY({ ...desk, feetY: 200 }), 90);
  });

  it('frames the floor last stood on: a jump, a fall or a climb keeps it, a landing takes the new floor', () => {
    let y = cameraHoldFeetY(NaN, { playerY: 900, onGround: false });
    assert.equal(y, 900, 'a new street starts at the feet');
    y = cameraHoldFeetY(y, { playerY: 820, onGround: false });
    assert.equal(y, 900, 'in the air');
    y = cameraHoldFeetY(y, { playerY: 700, onGround: true, climbing: true });
    assert.equal(y, 900, 'on a ladder');
    y = cameraHoldFeetY(y, { playerY: 640, onGround: true });
    assert.equal(y, 640, 'landed on a higher floor');
  });

  it('pins one height: the highest that keeps the deepest floor\'s feet over the controls', () => {
    const base = { pinFeetY: 938, worldHeight: 1140, viewHeight: 999, topSlack: 106, feetMax: 798, headroom: 110 };
    // Every floor over the deepest: the same height (Estevan Hummock's walk, 925 up to 785).
    for (const feetY of [938, 925, 860, 785]) assert.equal(cameraPinnedY({ ...base, feetY }), 140, String(feetY));
    // A street whose deepest floor sits high: the view's top at the street's top, under the top bar.
    assert.equal(cameraPinnedY({ ...base, pinFeetY: 600, feetY: 600 }), -106);
    // Feet lower than the deepest floor known: followed, never under the controls (G1229), never past the bottom.
    assert.equal(cameraPinnedY({ ...base, feetY: 1000 }), 141);
    assert.equal(cameraPinnedY({ ...base, worldHeight: 1300, feetY: 1000 }), 202);
    // A floor so high the head would go under the top bar: followed up.
    assert.equal(cameraPinnedY({ ...base, feetY: 300 }), 300 - 106 - 110);
    // No controls (a computer): the view's top at the street's top.
    assert.equal(cameraPinnedY({ feetY: 900, pinFeetY: 938, worldHeight: 1000, viewHeight: 1000, topSlack: 0, feetMax: 0 }), 0);
  });
});

describe('#1811: things on the ceiling show under an upright phone\'s top bar', () => {
  // Fjarcke at 393 x 641: the street 750, its top bridge at 264, Jellisacs at 48 to 97, the pills 108 world px.
  const pin = { pinFeetY: 700, worldHeight: 900, viewHeight: 830, topSlack: 108, feetMax: 600, streetHeight: 750 };
  const at = (feetY, ceilingY) => cameraPinnedY({ ...pin, feetY, headroom: cameraCeilingHeadroom({ feetY, ceilingY, headroom: 110 }) });
  it('on a floor that reaches one, the view rises until it shows; elsewhere nothing moves', () => {
    assert.equal(at(264, NaN), 46, 'before: the pills cover y 46 to 154');
    assert.equal(at(264, 48), -108, 'the street\'s top stands under the pills');
    assert.equal(at(700, 48), at(700, NaN), 'the ground floor, out of reach');
    assert.equal(at(264, 130), 46, 'a thing that shows already');
    assert.equal(cameraCeilingHeadroom({ feetY: 40, ceilingY: 48, headroom: 110 }), 110, 'above it');
  });
});

const LOCK_WAIT_MS = 30 * 60_000;
describe('#946 in the game, phone upright (Chrome, 402 x 812)', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    chrome = await openBrowser({ label: 'phone-jump-camera-946 test', waitMs: LOCK_WAIT_MS });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function jumpOn(street, x = 0, y = null, viewport = { width: 402, height: 812 }) {
    const ctx = await chrome.browser.newContext({ viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${street}&streetx=${x}${y == null ? '' : `&streety=${y}`}`);
      await tab.waitForFunction(() => { const f = window.groddleQA?.cameraFrame?.(); return f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden'); }, null, { timeout: 40_000 });
      await tab.waitForTimeout(1500);
      const at = () => tab.evaluate(() => { const f = window.groddleQA.cameraFrame(); return { camY: f.camY, viewH: f.viewH, streetH: f.streetH, bg: f.worldY + (f.layers[0]?.y ?? 0) }; });
      const ys = [await at()];
      await tab.keyboard.down('Space'); await tab.waitForTimeout(120); await tab.keyboard.up('Space');
      for (let i = 0; i < 25; i++) { await tab.waitForTimeout(50); ys.push(await at()); }
      const cams = ys.map((y) => y.camY);
      const bgs = ys.map((y) => y.bg);
      return { viewH: ys[0].viewH, streetH: ys[0].streetH, camMove: Math.max(...cams) - Math.min(...cams), bgMove: Math.max(...bgs) - Math.min(...bgs) };
    } finally { await ctx.close(); }
  }

  for (const [label, tsid] of [['Level 1 West', 'GHH110KCF411NK6'], ['Level 2 West', 'GHH1011JSO11ORS'], ['Hechey Track', 'GLI2V0UN7RD1T2J']]) {
    it(`${label}: a plain jump moves neither the view nor the backdrop`, { timeout: 120_000 }, async () => {
      const r = await jumpOn(tsid);
      assert.ok(r.viewH >= r.streetH - 2, `the view holds the street's height: ${JSON.stringify(r)}`);
      assert.ok(r.camMove < 1 && r.bgMove < 1, `the view rode the jump: ${JSON.stringify(r)}`);
    });
  }

  it('Estevan Hummock: walking over the rise moves neither the view nor the backdrop, the feet over the controls', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 402, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GLI32KHF0UD1AOK&streetx=1500`);
      await tab.waitForFunction(() => { const f = window.groddleQA?.cameraFrame?.(); return f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden'); }, null, { timeout: 40_000 });
      await tab.waitForTimeout(1200);
      const at = () => tab.evaluate(() => { const f = window.groddleQA.cameraFrame(); const c = document.querySelector('canvas').dataset; return { camY: f.camY, viewH: f.viewH, streetH: f.streetH, py: Number(c.playerY), feetMax: f.pin?.feetMax, bg: f.worldY + (f.layers[0]?.y ?? 0) }; });
      const rows = [await at()];
      await tab.keyboard.down('d');
      for (let i = 0; i < 16; i++) { await tab.waitForTimeout(400); rows.push(await at()); }
      await tab.keyboard.up('d');
      const span = (k) => Math.max(...rows.map((r) => r[k])) - Math.min(...rows.map((r) => r[k]));
      assert.ok(rows[0].viewH >= rows[0].streetH - 2, JSON.stringify(rows[0]));
      assert.ok(span('py') > 100, `the walk climbed the rise: ${span('py')}`);
      assert.ok(span('camY') < 2 && span('bg') < 2, `walking moved the view ${span('camY')} px, the backdrop ${span('bg')} px`);
      for (const r of rows) assert.ok(r.py - r.camY <= r.feetMax + 1, `the feet under the controls: ${JSON.stringify(r)}`);
    } finally { await ctx.close(); }
  });

  it('#1811 Fjarcke\'s top bridge: its Jellisacs stand under the top bar, and a jump moves nothing', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 393, height: 641 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GTJ12E6VSFQ1V4E&streetx=501&streety=264`);
      await tab.waitForFunction(() => { const f = window.groddleQA?.cameraFrame?.(); return f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden'); }, null, { timeout: 40_000 });
      await tab.waitForTimeout(2500);
      const camY = () => tab.evaluate(() => window.groddleQA.cameraFrame().camY);
      const rest = await camY();
      if (process.env.SHOT_1811) await tab.screenshot({ path: process.env.SHOT_1811 });
      assert.ok(rest < -60, `the view rises: ${rest}`);
      const ys = [];
      await tab.keyboard.down('Space'); await tab.waitForTimeout(120); await tab.keyboard.up('Space');
      for (let i = 0; i < 20; i++) { await tab.waitForTimeout(50); ys.push(await camY()); }
      assert.ok(Math.max(...ys.map((y) => Math.abs(y - rest))) < 1, `the jump moved the view: ${ys}`);
    } finally { await ctx.close(); }
  });

  // #1178: 402 x 700 gives the real iPhone's 873 px view of a 1000 px street (Safari's bars).
  for (const [label, tsid] of [['Estevan Hummock\'s Group Hall (689)', 'GIF3E4IKDPB2SCK'], ['Waylon Way\'s Group Hall (691)', 'GIF3LGVODPB29DT']]) {
    it(`#1178 ${label}, a little taller than the view: a jump moves neither the view nor the backdrop`, { timeout: 120_000 }, async () => {
      const r = await jumpOn(tsid, 4450, 900, { width: 402, height: 700 });
      assert.ok(r.viewH < 1000 - 2 && r.viewH >= 1000 - 150, `the view a little short of the street: ${JSON.stringify(r)}`);
      assert.ok(r.camMove < 1 && r.bgMove < 1, `the view rode the jump: ${JSON.stringify(r)}`);
    });
  }

  it('#1178 a sideways phone on the same hall street still follows a jump', { timeout: 120_000 }, async () => {
    const r = await jumpOn('GIF3E4IKDPB2SCK', 4450, 900, { width: 812, height: 402 });
    assert.ok(r.viewH < 1000 - 150, JSON.stringify(r));
    assert.ok(r.camMove > 5, `the camera followed the jump: ${JSON.stringify(r)}`);
  });

  it('a street taller than the view still follows a jump (Vicar\'s Peak)', { timeout: 120_000 }, async () => {
    const r = await jumpOn('GCR1516SFHM122V', 1300, 900);
    assert.ok(r.streetH > r.viewH + 100, JSON.stringify(r));
    assert.ok(r.camMove > 5, `the camera followed the jump: ${JSON.stringify(r)}`);
  });
});
