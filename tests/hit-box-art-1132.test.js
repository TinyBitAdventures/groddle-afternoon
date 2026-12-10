/**
 * Report #1132 (root R56): in a group's Hall Room a mouse click on the Group Cabinet did nothing while
 * Enter opened it. Its click box was set by hand to 90 x 120 (group-hall-social-feature.js spawnCabinet)
 * over art drawn 142 x 187 (homes-catalog.js bag_furniture_cabinet), so its upper doors were outside
 * it; Enter takes the nearest thing and never asked the box. Glitch hit-tested the art drawn
 * (LocationRenderer.as getMostLikelyItemstackFromList 1863-1953), whatever its size.
 *
 * Fixed as a class: js/pick.js takes a thing whose box was set by hand wherever its art is solid
 * beyond that box, the cabinet's and the hall shop boxes' boxes come from their art, and
 * deadArtSpots (groddleQA.artDeadSpots) finds any solid art that picks nothing.
 *
 * - pure: the cabinet as drawn from its real art file, a hand box short of it, the pick;
 * - in Chrome (the solo hall demo, the player's 1453 x 805 desktop): a mouse click on the cabinet's
 *   upper doors opens it, and no thing's solid art in the hall room, the machine room, the hall street
 *   or the lot picks nothing.
 * Run: node --test tests/hit-box-art-1132.test.js (GRODDLE_TEST_PURE=1: the pure checks only).
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readImage } from '../tools/builder/art-image.mjs';
import { pieceArt } from '../public/js/home-decor.js?v=58e390b3';
import { deadArtSpots, pickTarget, resetPickMasks } from '../public/js/pick.js?v=3631b14c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let magick = true;
try {
  execFileSync('magick', ['-version'], { stdio: 'ignore' });
} catch {
  magick = false;
}

// —— A stand-in for Pixi's Sprite: translate and scale, an anchor, a texture over a real art file ——
class Node {
  constructor() {
    Object.assign(this, { x: 0, y: 0, scale: { x: 1, y: 1 }, children: [], parent: null, zIndex: 0, visible: true, alpha: 1, sortableChildren: false });
  }
  addChild(c) {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  toGlobal(p) {
    let { x, y } = p;
    for (let n = this; n; n = n.parent) {
      x = x * n.scale.x + n.x;
      y = y * n.scale.y + n.y;
    }
    return { x, y };
  }
  toLocal(g) {
    const chain = [];
    for (let n = this; n; n = n.parent) chain.unshift(n);
    let { x, y } = g;
    for (const n of chain) {
      x = (x - n.x) / n.scale.x;
      y = (y - n.y) / n.scale.y;
    }
    return { x, y };
  }
}
class Container extends Node {}
class Graphics extends Node {}
class Sprite extends Node {
  constructor(texture) {
    super();
    this.texture = texture;
    this.anchor = { x: 0, y: 0 };
  }
  get width() {
    return Math.abs(this.texture.orig.width * this.scale.x);
  }
  get height() {
    return Math.abs(this.texture.orig.height * this.scale.y);
  }
}
const PIXI = { Sprite, Graphics, Texture: { EMPTY: {} } };

function texture(path, w, h) {
  const img = readImage(join(root, 'public', path));
  const frame = { x: 0, y: 0, width: w, height: h };
  return { frame, orig: { width: w, height: h }, trim: null, source: { width: w, resource: { width: img.w }, img } };
}
function pixelsOf(tex) {
  const { img } = tex.source;
  const k = img.w / tex.source.width;
  const w = Math.round(tex.frame.width * k);
  const h = Math.round(tex.frame.height * k);
  return { rgba: img.px.subarray(0, w * h * 4), w, h };
}

/** The Hall Room's cabinet as spawnCabinet draws it: bottom centre on the floor, sized to its art. */
function hallCabinet(hand = null) {
  const layer = new Container();
  const art = pieceArt('bag_furniture_cabinet');
  const spr = layer.addChild(new Sprite(texture(art.path, art.w, art.h)));
  spr.anchor = { x: 0.5, y: 1 };
  spr.x = 600;
  spr.y = 400;
  if (hand) {
    spr._worldHitW = hand.w;
    spr._worldHitH = hand.h;
  }
  return { layer, art, spr, t: { classId: 'group_hall_cabinet', label: 'Group Cabinet', sprite: spr } };
}

describe('#1132 a thing\'s solid art takes a click beyond a hand-set box (pure)', { skip: !magick && 'ImageMagick (magick) is not installed' }, () => {
  it('the cabinet\'s upper doors, outside the old 90 x 120 box, pick the cabinet', () => {
    resetPickMasks();
    const { layer, art, spr, t } = hallCabinet({ w: 90, h: 120 });
    assert.deepEqual([art.w, art.h], [142, 187], 'the cabinet is drawn 142 x 187');
    const opts = { PIXI, layer, pixelsOf };
    // Its upper doors: 150 px up, well over the old box's top (120 + 8 px pad).
    // Compare classId (never pass `t` directly to assert.equal/deepEqual: its embedded RGBA Uint8Array
    // triggers a multi-GB Myers diff blowup in Node's AssertionError formatter on failure).
    const up = { x: spr.x, y: spr.y - 150 };
    assert.equal(pickTarget([t], up.x, up.y, opts)?.classId, t.classId, 'a click on the upper doors reaches the cabinet');
    assert.equal(pickTarget([t], spr.x, spr.y - 60, opts)?.classId, t.classId, 'inside the box, as before');
    // Beyond the art, nothing.
    assert.equal(pickTarget([t], spr.x, spr.y - 230, opts)?.classId ?? null, null, 'above the art: nothing');
    assert.equal(pickTarget([t], spr.x + 100, spr.y - 150, opts)?.classId ?? null, null, 'beside the art: nothing');
    const spots = deadArtSpots([t], (x, y) => pickTarget([t], x, y, opts), opts)
      .map(({ t: item, solid, dead, at }) => ({ classId: item.classId, solid, dead, at }));
    assert.deepEqual(spots, [], 'no solid art of it picks nothing');
  });

  it('deadArtSpots finds the old cabinet\'s dead doors (a pick by its box alone)', () => {
    resetPickMasks();
    const { layer, t } = hallCabinet({ w: 90, h: 120 });
    const boxOnly = (x, y) => pickTarget([t], x, y, { layer });
    const dead = deadArtSpots([t], boxOnly, { PIXI, layer, pixelsOf });
    assert.equal(dead.length, 1);
    assert.ok(dead[0].dead > 20 && dead[0].dead < dead[0].solid, `some of its art dead: ${dead[0].dead} of ${dead[0].solid}`);
  });

  it('an exact box (a player\'s) stays its box alone', () => {
    resetPickMasks();
    const { layer, spr, t } = hallCabinet({ w: 90, h: 120 });
    spr._worldHitExact = true;
    assert.equal(pickTarget([t], spr.x, spr.y - 150, { PIXI, layer, pixelsOf })?.classId ?? null, null);
  });

  it('the cabinet and the hall shop boxes take their boxes from their art', () => {
    const src = read('public/js/features/group-hall-social-feature.js');
    const cab = src.slice(src.indexOf('function spawnCabinet('), src.indexOf('/* The mascot'));
    assert.doesNotMatch(cab, /_worldHit[WH]\s*=/, 'spawnCabinet sets no hand-made box');
    assert.match(src, /box\._worldHitW = art\.w \|\| 60;\n\s*box\._worldHitH = art\.h \|\| 80;/);
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try {
    chromium = (await import('playwright')).chromium;
  } catch {
    /* no Playwright */
  }
}

describe('#1132 in Chrome: the hall\'s things take clicks on their art', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hit-box-art-1132 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('a mouse click on the cabinet\'s upper doors opens it; no solid art in the hall picks nothing', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1453, height: 805 } });
    const tab = await ctx.newPage();
    try {
      await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built&hallstart=room`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'group_hall_cabinet'), null, { timeout: 40_000 });
      await tab.waitForTimeout(1500);
      await tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        const c = s.interactables.find((x) => x.classId === 'group_hall_cabinet');
        window.groddleQA.placeAvatar(c.x - 160, s.player.y - 10);
      });
      await tab.waitForTimeout(900);
      const deadRoom = await tab.evaluate(() => window.groddleQA.artDeadSpots(6));
      const at = await tab.evaluate(() => window.groddleHallDemo.where('group_hall_cabinet'));
      const upY = at.y - Math.round(at.h * 0.45);
      await tab.mouse.move(at.x, upY);
      await tab.waitForTimeout(200);
      await tab.mouse.click(at.x, upY);
      await tab.waitForTimeout(900);
      const opened = await tab.evaluate(() => ({
        menu: [...document.querySelectorAll('#verb-menu button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()),
        win: [...document.querySelectorAll('[class*=hst]')].filter((e) => e.getClientRects().length).length,
      }));
      if (process.env.OUT) await tab.screenshot({ path: join(process.env.OUT, 'hall-cabinet-1132.png') });
      assert.ok(opened.win > 0 || opened.menu.length > 0, `a click on the upper doors opened nothing: ${JSON.stringify(opened)}`);
      assert.deepEqual(deadRoom, [], 'the hall room: no solid art that picks nothing');
      const dead = { room: deadRoom };
      for (const [place, go] of [['machine', 'machineRoom'], ['street', 'enterHall'], ['lot', 'lot']]) {
        await tab.evaluate((g) => window.groddleHallDemo[g](), go);
        await tab.waitForTimeout(2500);
        dead[place] = await tab.evaluate(() => window.groddleQA.artDeadSpots(8));
      }
      assert.deepEqual(dead, { room: [], machine: [], street: [], lot: [] }, 'no solid art in the hall\'s places picks nothing');
    } finally {
      await ctx.close();
    }
  });
});
