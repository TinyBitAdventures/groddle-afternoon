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

const { floorAbove, floorAboveIndex, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=8c8d4a87');
const { INTERIOR, createHomeDecorState, floorRestY } = await import('../public/js/home-decor.js?v=1e6d1d0a');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=5a7dda62');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=060cf920');
const { GLITCH_VIEW_H, HOME_INTERIOR_Y_CAM_OFFSET_BONUS, effectiveYCamOffset } = await import('../public/js/movement.js?v=9e4bf130');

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
    assert.ok(top.cameraTopReach >= 300 && top.worldTop < 0, 'the top floor lets the camera rise over its own roof (I745)');
    assert.equal('upstairs' in visit(house(1), 0).background, false, 'a one-floor house');
  });

  it('your own floors draw it with the stacks, machines and bot the save keeps upstairs; a visit without them', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /interiorBackground\(engine, \{ yard: true, upstairs: 'own' \}\)/, 'your ground floor');
    assert.match(homes, /interiorBackground\(engine, \{ upstairs: 'own', roofWalk: floorRoofWalk\(engine, index\) \}\)/, 'your second floor');
    assert.match(homes, /interiorBackground\(shim, \{ yard: true, upstairs: 'visit', owner: v\.owner \|\| 0 \}\)/);
    assert.match(homes, /interiorBackground\(shim, \{ upstairs: 'visit', roofWalk: floorRoofWalk\(shim, floorNo\), owner: v\.owner \|\| 0 \}\)/);
    assert.match(homes, /kept: kind === 'own'/);
  });

  it('the camera may rise above the room, and inside a house uses Glitch CameraMan (+70 offset, 10-frame average)', () => {
    const game = read('public/game.js');
    assert.match(game, /function cameraTopLimit\(\) \{\n  const reach = Number\(bgLayer\?\.cameraTopReach\);/);
    assert.match(game, /-cameraTopLimit\(\), Math\.max\(0, activeCameraWorldHeight/);
    assert.match(game, /cameraAvgY\.step\(camY, targetY, dt \/ 60, camRes, cameraRest\.y\)/);
    assert.equal(GLITCH_VIEW_H, 600, 'config max_vp_h');
    assert.equal(HOME_INTERIOR_Y_CAM_OFFSET_BONUS, 70, 'CameraMan.as 132 home interior offset');
    assert.equal(effectiveYCamOffset(150, { homeInterior: true, playerX: 900, houseX: 600 }), 220);
    assert.equal(effectiveYCamOffset(150, { homeInterior: true, playerX: 300, houseX: 600 }), 150, 'back yard keeps 150');
    assert.equal(effectiveYCamOffset(150, { homeInterior: false, playerX: 900, houseX: 0 }), 150, 'streets keep 150');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#808 on the real game: Glitch vertical follow under an upper floor at 1440x727 Modern (Chrome)', { skip: !chromium && 'no playwright' }, () => {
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

  it('a standing jump stays within Glitch lagged curve with no slide beyond 1/3 s, and a triple jump shows the boards upstairs', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 });
    try {
      const tab = await ctx.newPage();
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&homex=600&homefloordemo=built3up&homeholedemo=310@800&jumpdemo=big&awardautoclose=1`);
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

      const recordJump = async (triple) => {
        await tab.evaluate(() => {
          window.__cam = [];
          const t0 = performance.now();
          window.__camT = setInterval(() => {
            const f = window.groddleQA.cameraFrame();
            const p = window.groddleQA.snapshot().player;
            window.__cam.push({ t: Math.round(performance.now() - t0), camY: f.camY, y: p.y, g: p.onGround });
          }, 50);
        });
        await tab.waitForTimeout(250);
        const y0 = await tab.evaluate(() => window.groddleQA.snapshot().player.y);
        await tab.keyboard.press('Space');
        if (triple) {
          for (let n = 0; n < 2; n += 1) {
            const t = Date.now();
            let up = false;
            while (Date.now() - t < 3000) {
              const p = await tab.evaluate(() => window.groddleQA.snapshot().player);
              if (!p.onGround && p.vy < 0) up = true;
              if (up && p.vy > 0 && p.y > y0 - 25) { await tab.keyboard.press('Space'); break; }
            }
          }
        }
        await tab.waitForTimeout(1800);
        return tab.evaluate(() => { clearInterval(window.__camT); return window.__cam; });
      };

      // Standing jump: camera rise within Glitch's lagged curve (not the old ~78 px aggressive lead),
      // and settles within the 1/3 s running-average tail (+ 1 sample interval).
      const plain = await recordJump(false);
      const plainRest = plain[0].camY;
      const plainRise = plainRest - Math.min(...plain.map((r) => r.camY));
      let land = -1;
      for (let i = plain.length - 1; i > 0; i -= 1) if (!plain[i - 1].g && plain[i].g) { land = i; break; }
      const plainFinal = plain.at(-1).camY;
      let settle = land;
      for (let i = plain.length - 1; i >= land && land >= 0; i -= 1) if (Math.abs(plain[i].camY - plainFinal) > 0.5) { settle = i + 1; break; }
      const slideMs = land >= 0 ? plain[Math.min(settle, plain.length - 1)].t - plain[land].t : 0;
      assert.ok(plainRise < 45, `standing jump camera rose ${plainRise.toFixed(1)} px (expected within Glitch lagged curve)`);
      assert.ok(slideMs <= 420, `standing jump slid ${slideMs} ms after landing (expected within 1/3 s average tail)`);

      // Big jump (triple jump): upstairs boards come into view purely from Glitch's model.
      const trip = await recordJump(true);
      const boards = INTERIOR.floorY - 475; // 145
      const tripMin = Math.min(...trip.map((r) => r.camY));
      assert.ok(tripMin < boards, `triple jump camera top ${tripMin.toFixed(1)} reached upstairs boards at ${boards}`);
      const back = await snap();
      assert.ok(Math.abs(back.camY - now.camY) < 2, 'after landing the camera is back where it rests');
    } finally {
      await ctx.close();
    }
  });
});
