/**
 * Report #808, Austin's ruling: from a lower floor of a house, draw the floor above (its rugs,
 * Doors, machines and stacks) and let a jump look up at it, as Glitch's one tall house did.
 * glitch-GameServerJS locations/inc_homes.js homes_get_floor_bounds 373-400 stacks every floor a
 * storey apart in one location, so a Shortcut to Urth on the second floor was on screen from the
 * ground floor whenever CameraMan (bounded only by the location) reached it. The remake drew the
 * floor above's walls and boards (#762) but nothing that stood on it, and the camera stopped at
 * the room's top (world y 0), so a jump moved it about 5 px.
 * Run: node --test tests/floor-above-808.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { floorAbove, floorAboveIndex, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=09f64dad');
const { INTERIOR, createHomeDecorState, floorRestY } = await import('../public/js/home-decor.js?v=7f966b84');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=acc55c79');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=efeff56a');
const { GLITCH_VIEW_H, upperFloorLeadY } = await import('../public/js/movement.js?v=fb03196e');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const RUG = { classTsid: 'furniture_rug', upgradeId: 310 };

/** A house of `n` floors built as the game builds them, a Shortcut to Urth on the second floor at room x 800. */
function house(n) {
  const ground = createHomeDecorState({});
  const fs = createFloorsState({}, ground);
  for (let f = 1; f < n; f += 1) {
    const top = f === 1 ? ground : fs.upper[f - 2];
    top.placed.push({ id: top.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    assert.equal(noteDoorPlaced(fs, f - 1, top.nextId - 1).ok, true);
    assert.equal(addFloor(fs, ground).ok, true);
  }
  const second = fs.upper[0];
  if (second) second.placed.push({ id: second.nextId++, ...RUG, slot: 'rug', x: 800, y: INTERIOR.floorY, facingRight: true, z: 0, on: null });
  return { ground, fs, floor: (i) => (i ? fs.upper[i - 1] : ground) };
}

function visit(h, floor) {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, register: () => { throw new Error('nothing upstairs is a target'); } };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
  const homes = { cult: { items: [] }, backYard: { items: [] }, decor: h.ground, floors: { upper: h.fs.upper, links: h.fs.links } };
  return visitorHomeScene(engine, { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes }, 'interior', { floor });
}

const all = (node, out = []) => {
  for (const k of node.children || []) {
    out.push(k);
    all(k, out);
  }
  return out;
};

describe('#808: the floor above, seen from below', () => {
  it('floorAboveIndex names the floor over each floor (0 on the top floor)', () => {
    const h = house(3);
    assert.deepEqual([0, 1, 2].map((i) => floorAboveIndex(h.fs, h.ground, h.floor(i))), [1, 2, 0]);
    assert.equal(floorAbove(h.fs, h.ground, h.ground), h.fs.upper[0]);
  });

  it('the ground floor draws the second floor\'s rug one storey up, never as a target (fails before)', () => {
    const h = house(2);
    const scene = visit(h, 0);
    const up = scene.background.upstairs;
    assert.ok(up, 'a layer for what stands upstairs');
    const room = roomPieces(h.ground, { floorY: INTERIOR.floorY, leftOpen: true, above: h.fs.upper[0] });
    assert.equal(up.y, -room.pitch, 'one storey (475 px) up');
    assert.equal(room.pitch, 475);
    const item = h.fs.upper[0].placed.find((p) => p.classTsid === RUG.classTsid);
    const rug = all(up).find((k) => k.furnitureId === item.id && k.x === 800);
    assert.ok(rug, 'the Shortcut to Urth is drawn');
    assert.ok(rug.y >= INTERIOR.floorY && rug.y <= INTERIOR.floorFront + 4, `on its own floor's boards (${rug.y})`);
    assert.ok(rug.y + up.y < INTERIOR.ceilingY, 'lifted one storey, over this room\'s ceiling');
    const door = up.children.find((k) => k.x === 600 && !('furnitureId' in k));
    assert.ok(door, 'the Door down drawn in its own art');
    assert.equal(up.eventMode, 'none');
    assert.equal(up.interactiveChildren, false);
    assert.ok(scene.background.cameraTopReach > 0, 'the camera may rise above the room');
    assert.equal(scene.background.cameraTopReach, -room.top);
  });

  it('the second floor of three draws the third; the top floor draws nothing over it', () => {
    const h = house(3);
    assert.ok(visit(h, 1).background.upstairs, 'second floor');
    // (A fake display answers any name: ask whether the scene set it.)
    const top = visit(h, 2).background;
    assert.equal('upstairs' in top, false);
    assert.equal('cameraTopReach' in top, false, 'the top floor keeps its camera');
    assert.equal('upstairs' in visit(house(1), 0).background, false, 'a one-floor house');
  });

  it('your own floors draw it with the stacks, machines and bot the save keeps upstairs; a visit without them', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /interiorBackground\(engine, \{ yard: true, upstairs: 'own' \}\)/, 'your ground floor');
    assert.match(homes, /interiorBackground\(engine, \{ upstairs: 'own' \}\)/, 'your second floor');
    assert.match(homes, /interiorBackground\(shim, \{ yard: true, upstairs: 'visit' \}\)/);
    assert.match(homes, /interiorBackground\(shim, \{ upstairs: 'visit' \}\)/);
    assert.match(homes, /kept: kind === 'own'/);
  });

  it('the camera may rise above the room, and in the air under a floor it frames as Glitch\'s taller view did', () => {
    const game = read('public/game.js');
    assert.match(game, /function cameraTopLimit\(\) \{\n  const reach = Number\(bgLayer\?\.cameraTopReach\);/);
    assert.match(game, /-cameraTopLimit\(\), Math\.max\(0, activeCameraWorldHeight/);
    assert.match(game, /const leading = upperFloor && player\.onGround === false && !climb\.active;/);
    assert.equal(GLITCH_VIEW_H, 600, 'config max_vp_h');
    // The feet 450 px under the top (y_cam_offset 150 of 600), unless that sinks them past feetMax.
    assert.equal(upperFloorLeadY({ playerY: 550, target: 157, anchor: 0.75, feetMax: 454 }), 100);
    assert.equal(upperFloorLeadY({ playerY: 550, target: 157, anchor: 0.75, feetMax: 400 }), 150, 'the feet stay over the pack');
    assert.equal(upperFloorLeadY({ playerY: 550, target: 90, anchor: 0.75, feetMax: 454 }), 90, 'never lower than the usual look');
    assert.equal(upperFloorLeadY({ playerY: 200, target: -10, anchor: 0.75, feetMax: 454, topLimit: 120 }), -120, 'never past the top limit');
    // Third round: the view Glitch framed starts under what covers the canvas's top (Modern's top bar and button row).
    assert.equal(upperFloorLeadY({ playerY: 550, target: 157, anchor: 0.75, feetMax: 600, topCover: 88 }), 12);
    assert.equal(upperFloorLeadY({ playerY: 550, target: 157, anchor: 0.75, feetMax: 484, topCover: 88 }), 66, 'still never with the feet under feetMax');
  });

  it('third round: in Modern on a computer the jump counts the HUD over the canvas and lets the feet near the pack row', () => {
    const game = read('public/game.js');
    assert.match(game, /const UPPER_FLOOR_LEAD_CLEARANCE = 8;/);
    assert.match(game, /function desktopModernCamera\(\) \{\n  return !TOUCH_PHONE && PINNED_VIEW_H <= 0 && modernUi\(\);/, 'not Classic, not the phone');
    assert.match(game, /leadTopCoverCss = measureTopHudCss\(\['homes-modes'\]\);/, 'the home\'s button row counts');
    assert.match(game, /const feetMax = upperFloor \? upperFloorFeetMax\(\) : 0;/);
    assert.match(game, /topCover: upperFloorTopCover\(\) \}\);/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#808 on the real game: a plain jump from the ground floor at 1440x727 Modern (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: '#808 floor above test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: new URL('../public', import.meta.url).pathname });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the eased camera shows the second floor\'s boards (and its crack) at the peak, the feet over the pack row (fails before)', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 });
    try {
      const tab = await ctx.newPage();
      // A house of three floors standing on the second, a Shortcut to Urth at room x 800 there: fall through it.
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&homex=600&homefloordemo=built3up&homeholedemo=310@800&awardautoclose=1`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.player, null, { timeout: 60_000 });
      await tab.waitForTimeout(3000);
      const snap = () => tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        const d = document.querySelector('canvas').dataset;
        return { y: s.player.y, camY: Number(d.cameraY), view: Number(d.locationViewportHeight), up: d.homeUpstairs || '', ui: document.documentElement.dataset.ui || 'modern' };
      });
      await tab.mouse.click(300, 400);
      await tab.keyboard.press('Escape');
      await tab.keyboard.down('a'); await tab.waitForTimeout(900); await tab.keyboard.up('a');
      await tab.waitForTimeout(3000);
      let now = await snap();
      // Off the shelf the hole drops you on, onto the floor.
      for (let i = 0; i < 12 && now.y < 600; i += 1) {
        await tab.keyboard.down('d'); await tab.waitForTimeout(150); await tab.keyboard.up('d');
        await tab.waitForTimeout(700);
        now = await snap();
      }
      await tab.waitForTimeout(2500);
      now = await snap();
      assert.equal(now.ui, 'modern');
      assert.equal(Math.round(now.y), INTERIOR.floorY, 'standing on the ground floor');
      assert.ok(now.view > 0 && now.view < GLITCH_VIEW_H, `the real Modern view at 1440x727 (${now.view}), shorter than Glitch's`);
      await tab.evaluate(() => {
        const c = document.querySelector('canvas');
        const k = Number(c.dataset.stageScale) || 1;
        const pack = document.getElementById('pack-bar')?.getBoundingClientRect();
        const box = c.getBoundingClientRect();
        // What covers the canvas's top in Modern: the top bar, the street's name and the home's button row.
        const low = ['#wrap > header.top-bar', '#street-nameplate', '#homes-modes'].map((sel) => document.querySelector(sel)?.getBoundingClientRect())
          .filter((r) => r && r.height > 0).map((r) => (r.bottom - box.top) / k);
        const bar = document.querySelector('#wrap > header.top-bar')?.getBoundingClientRect();
        window.__jump = { min: Infinity, feet: 0, packTop: pack?.height ? (pack.top - box.top) / k : Infinity, hud: Math.max(0, ...low), bar: bar?.height ? (bar.bottom - box.top) / k : 0 };
        const t0 = performance.now();
        const tick = () => {
          const cam = Number(c.dataset.cameraY);
          window.__jump.min = Math.min(window.__jump.min, cam);
          window.__jump.feet = Math.max(window.__jump.feet, Number(c.dataset.playerScreenY));
          if (performance.now() - t0 < 1600) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await tab.keyboard.down('Space'); await tab.waitForTimeout(60); await tab.keyboard.up('Space');
      await tab.waitForTimeout(1800);
      const got = await tab.evaluate(() => window.__jump);
      const boards = INTERIOR.floorY - 475; // the second floor's walk line in this room (one storey up)
      assert.ok(got.min < boards - 25, `camera top at the peak ${got.min.toFixed(1)}: the boards upstairs start at ${boards}`);
      assert.ok(got.feet <= got.packTop - 4, `the feet stay over the pack row (lowest ${got.feet.toFixed(1)}, row at ${got.packTop.toFixed(1)})`);
      // Third round (fails before): the Shortcut to Urth's crack runs through the upper floor's boards, from 65 px
      // behind its walk line to its front edge 43 px in front, one storey up. At the peak it must show under
      // Modern's HUD, not behind it: its middle below the top bar, its near edge well below the button row.
      const crackBack = INTERIOR.floorY - 65 - 475;
      const crackNear = INTERIOR.floorFront - 475;
      const middle = (crackBack + crackNear) / 2 - got.min;
      const near = crackNear - got.min;
      assert.ok(got.hud > got.bar && got.bar > 0, `the top bar (${got.bar.toFixed(1)}) and the button row under it (${got.hud.toFixed(1)}) measured`);
      assert.ok(middle > got.bar + 10, `the crack's middle at ${middle.toFixed(1)} on screen, under the top bar's bottom edge at ${got.bar.toFixed(1)}`);
      assert.ok(near > got.hud + 20, `the crack's near edge at ${near.toFixed(1)} on screen, clear of the HUD's bottom edge at ${got.hud.toFixed(1)}`);
      const back = await snap();
      assert.ok(Math.abs(back.camY - now.camY) < 2, 'after landing the camera is back where it rests');
    } finally {
      await ctx.close();
    }
  });
});
