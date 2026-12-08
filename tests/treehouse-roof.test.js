/**
 * The treehouse's top (lane treetop1206, G1376; Austin 2026-12-06, on the preview at about 1720 x 1080: "Can
 * we finish the artwork on the top of the treehouse?"). Inside "Your Treehouse" the log wall stopped a third
 * of the way down the screen with a flat band of sky over it: treehouse_interior_01 is cut flat at its top
 * (the SWF's one shape is the stage's size), it is drawn from world y 158 (TREEHOUSE.artTop), and the camera
 * may rise to the scene's top, world y 0, whenever the view is taller than the room's floor framing allows
 * (Wide, or a jump). The round wall now closes over the top (js/treehouse.js treehouseRoof, homes-feature
 * treehouseRoofView): the art's plain wall mirrored up from the cut inside the curve the art's log ends lie
 * on, and the art's own log ends (tools/treehouse-roof/build.py, cut from the SWF) along it; past the art's
 * right end an eave of log ends tops the wall drawn on there.
 *
 * Run: node --test tests/treehouse-roof.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};
after(() => {
  globalThis.fetch = fetchBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const { TREEHOUSE, TREEHOUSE_BLOCKS, treehouseRoof } = await import('../public/js/treehouse.js?v=e897486d');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=2085c10b');
const { stageFor } = await import('../public/js/location-view.js?v=0cd392dd');
const { cameraTargetY } = await import('../public/js/movement.js?v=aed0c7e6');

function homeEngine() {
  const base = {
    mode: 'solo',
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: 0, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

const T = TREEHOUSE;
const R = treehouseRoof();
const C = R.curve;
/** Inside the round wall's curve (world px). */
const inside = (x, y) => ((x - C.cx) / C.rx) ** 2 + ((y - C.cy) / C.ry) ** 2 < 1;

describe("the treehouse's roof: the room's art covers the camera's view up to the scene's top", () => {
  it("the camera's highest view on a computer is the scene's top at every window size and zoom, Wide the tallest", () => {
    const sizes = [[1280, 720], [1440, 900], [1720, 1080], [1920, 1080], [2560, 1440]];
    let tallest = 0;
    for (const [width, height] of sizes) {
      for (const zoom of [0, 0.5, 1]) {
        const s = stageFor({ width, height: height - 60, sceneWidth: T.width + T.edge.w, sceneHeight: T.height, zoom });
        const viewH = s.viewH;
        assert.ok(viewH > 0, `${width}x${height} zoom ${zoom}: a view`);
        tallest = Math.max(tallest, viewH);
        // A jump (feet well over the floor) takes the camera to its top: never above the scene's top (0).
        assert.equal(cameraTargetY(100, T.height, viewH, 0.75, 0), 0, `${width}x${height} zoom ${zoom}`);
      }
    }
    // Wide on a tall window shows more than the art's top band leaves: the reason the sky showed.
    assert.ok(tallest > 620 - T.artTop, `the tallest view (${tallest}) reaches over the art's top`);
  });

  it('inside the round wall, every point from the scene top down to the art is the roof\'s wall', () => {
    const W = R.wall;
    const tilesX0 = C.cx - C.rx;
    const tilesX1 = tilesX0 + (Math.ceil((2 * C.rx) / W.w) + 1) * W.w;
    let inRoom = 0;
    for (let y = 0; y < T.artTop; y += 2) {
      for (let x = 0; x <= T.artW; x += 4) {
        if (!inside(x, y)) continue;
        inRoom += 1;
        assert.ok(x >= tilesX0 && x <= tilesX1, `wall tile across x ${x}`);
        assert.ok(y >= W.y - W.h, `wall tile up to y ${y}`);
      }
    }
    assert.ok(inRoom > 2000, 'the dome over the art has an inside');
    // The curve's top is under the scene's top, so its inside is all in the scene.
    assert.ok(C.cy - C.ry > 0 && C.cy - C.ry < T.artTop);
  });

  it("the log ends run unbroken along the curve, from the art's cut one at the top left to the top right", () => {
    const dome = R.logs.filter((l) => l.y < T.artTop + T.roof.eave.y - 1 || l.x < T.artW - 40);
    const byX = [...dome].sort((a, b) => a.x - b.x);
    assert.equal(byX.length, T.roof.count);
    for (let i = 1; i < byX.length; i += 1) {
      const gap = Math.hypot(byX[i].x - byX[i - 1].x, byX[i].y - byX[i - 1].y);
      assert.ok(gap < Math.min(byX[i].w, byX[i - 1].w) * 0.85, `log ends ${i - 1}-${i} overlap (${gap.toFixed(1)})`);
    }
    for (const l of byX) assert.ok(Math.abs(((l.x - C.cx) / C.rx) ** 2 + ((l.y - C.cy) / C.ry) ** 2 - 1) < 0.02, `on the curve at ${l.x}`);
    // The art's two top log ends the cut halves (art px (362, -2) and (1191, 12)) are whole again.
    assert.ok(Math.hypot(byX[0].x - 362, byX[0].y - T.artTop + 2) < 6, 'the top left one');
    assert.ok(Math.hypot(byX.at(-1).x - 1191, byX.at(-1).y - T.artTop - 12) < 16, 'the top right one');
    // Its top log end's top: what the dome covers of the scene.
    assert.ok(R.top < C.cy - C.ry && R.top > 0);
    // The curve fits the art's own top log ends (art px), so the dome goes on from them.
    for (const [x, y] of [[188, 111], [233, 70], [298, 35], [1233, 55], [1296, 98]]) {
      assert.ok(Math.abs(((x - C.cx) / C.rx) ** 2 + ((y + T.artTop - C.cy) / C.ry) ** 2 - 1) < 0.04, `art log end at ${x},${y}`);
    }
  });

  it("past the art's right end the drawn-on wall starts at the eave, and the eave's log ends run to its end", () => {
    const eave = R.logs.filter((l) => l.y === T.roof.eave.y + T.artTop && l.x >= T.roof.eave.x);
    assert.ok(eave.length >= Math.floor(T.edge.w / T.roof.eave.step));
    assert.equal(Math.min(...eave.map((l) => l.x)), T.roof.eave.x);
    assert.ok(Math.max(...eave.map((l) => l.x + l.w / 2)) >= T.artW + T.edge.w, 'to the drawn-on wall\'s end');
    assert.equal(T.edge.topY, T.roof.eave.y);
  });

  it('its log ends are the five SVGs cut from the SWF, at the sizes the layout draws them', () => {
    const tool = readFileSync(join(root, 'tools/treehouse-roof/build.py'), 'utf8');
    for (const end of T.roof.ends) {
      const file = join(root, 'public', T.roof.dir, `${end.name}.svg`);
      assert.ok(existsSync(file), end.name);
      const svg = readFileSync(file, 'utf8');
      const [x0, y0, x1, y1] = end.box;
      assert.match(svg, new RegExp(`^<svg [^>]*width="${x1 - x0 + 2}" height="${y1 - y0 + 2}"`), `${end.name} size`);
      assert.ok(tool.includes(`(${x0}, ${y0}, ${x1}, ${y1})`), `${end.name} box in the tool`);
    }
    for (const l of R.logs) {
      const end = T.roof.ends.find((e) => e.name === l.name);
      assert.equal(l.w, end.box[2] - end.box[0] + 2);
      assert.equal(l.h, end.box[3] - end.box[1] + 2);
    }
  });

  it("the room's scene draws it: the roof in front of the art and behind the furniture, the wall clipped to the curve", async () => {
    assert.equal(await homesFeature.enterTreehouse({ street: TREEHOUSE_BLOCKS[0].tsid, x: -650, label: 'Doon Way Treehouses' }, homeEngine()), true);
    const scene = homesFeature.homeScene('interior', homeEngine());
    const bg = scene.background;
    const roof = bg.roof;
    assert.ok(roof, 'a roof');
    assert.equal(roof.label, 'treehouse-roof');
    assert.ok(roof.zIndex > bg.art.zIndex && roof.zIndex < bg.house.zIndex);
    const wall = roof.children.find((c) => c.label === 'treehouse-roof-wall');
    assert.ok(wall?.mask, 'the wall clipped');
    const tiles = wall.children.filter((c) => c.label === 'treehouse-roof-wall-tile');
    assert.ok(tiles.length * R.wall.w >= 2 * C.rx);
    for (const t of tiles) assert.ok(t.scale.y < 0 && t.y === T.artTop, 'mirrored up from the cut');
    const logs = roof.children.filter((c) => c.label === 'treehouse-roof-log');
    assert.equal(logs.length, R.logs.length);
    assert.deepEqual(logs.map((l) => [l.x, l.y]), R.logs.map((l) => [l.x, l.y]));
    assert.equal(bg.edges[0].y, T.artTop + T.edge.topY, 'the drawn-on wall from the eave down');
  });
});
