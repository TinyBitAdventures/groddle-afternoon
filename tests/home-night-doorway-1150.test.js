/**
 * Report #1150 (Austin 2026-12-10: "Mask darkness with the room art's alpha (doorway shows plain yard
 * night)."): a house room's night darkness was a solid rectangle from houseX on, so the ground floor's
 * open doorway onto the back yard (left_open) got stamped with room dark instead of plain outdoor night,
 * and a treehouse's round window darkened over the open sky.
 *
 * - homeNightScope passes inside.shapes through even when area comes from room (yard house, 1-floor and
 *   multi-floor), and passes both shapes and polys when both are present (treehouse).
 * - homes-feature draws room.pieces in its own container (piecesHost, separate from outside timber and
 *   lamp glow pools), wires yard houses' nightInside.shapes to it (and updates on redraw), and wires
 *   treehouse nightInside.shapes to [art, ...edges, roof.wall].
 * - On the vendored Pixi with an alpha-compositing 2D canvas:
 *   - Yard house (1-floor and 2-floor ground floor): every texel in the open doorway is outsideInk
 *     (plain outdoor night), even with a lamp right beside the doorway whose radius reaches across it;
 *     the wall above the doorway and inside the room darken and receive lamp light; swapping a wallpaper
 *     texture of the same count triggers a repaint.
 *   - Treehouse (shapes intersected with polys): the round window hole stays outsideInk, outside the log
 *     ring stays outsideInk, and the opaque wall inside the log ring darkens.
 * Run: node --test tests/home-night-doorway-1150.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

import { homeNightAmbient, homeNightGrid, homeNightScope, outsideInk } from '../public/js/home-night.js?v=445ee7c4';
import { roomPieces } from '../public/js/home-wallpaper.js?v=060cf920';
import { INTERIOR } from '../public/js/home-decor.js?v=61fa3d1f';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const HOUSE = { walls: Array(7).fill('creamy_stripes'), floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
const YARD_W = 750;

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

const parseColor = (s) => {
  if (s === '#fff' || s === '#ffffff') return [255, 255, 255, 1];
  const m = /rgba?\(([^)]+)\)/.exec(s);
  const p = m[1].split(',').map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
};

function pointInPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * RGBA 2D fake canvas supporting source-over, destination-in, lighter, setTransform,
 * drawImage (canvas or RGBA bitmap object), fillRect, clearRect, and polygon fill.
 */
function fakeAlphaDoc() {
  const canvases = [];
  function blendPixel(buf, idx, sr, sg, sb, sa, op) {
    const dr = buf[idx];
    const dg = buf[idx + 1];
    const db = buf[idx + 2];
    const da = buf[idx + 3];
    if (op === 'destination-in') {
      buf[idx + 3] = da * sa;
      return;
    }
    if (op === 'lighter') {
      buf[idx] = Math.min(255, dr + sr * sa);
      buf[idx + 1] = Math.min(255, dg + sg * sa);
      buf[idx + 2] = Math.min(255, db + sb * sa);
      buf[idx + 3] = Math.min(1, da + sa);
      return;
    }
    // source-over (straight alpha)
    const oa = sa + da * (1 - sa);
    if (oa <= 1e-6) {
      buf[idx] = buf[idx + 1] = buf[idx + 2] = buf[idx + 3] = 0;
      return;
    }
    buf[idx] = (sr * sa + dr * da * (1 - sa)) / oa;
    buf[idx + 1] = (sg * sa + dg * da * (1 - sa)) / oa;
    buf[idx + 2] = (sb * sa + db * da * (1 - sa)) / oa;
    buf[idx + 3] = oa;
  }

  return {
    canvases,
    createElement() {
      const c = {
        width: 0,
        height: 0,
        rgba: null,
        getContext() {
          if (!c.rgba || c.rgba.length !== c.width * c.height * 4) c.rgba = new Float64Array(c.width * c.height * 4);
          let tf = [1, 0, 0, 1, 0, 0];
          let path = [];
          const ctx = {
            globalCompositeOperation: 'source-over',
            fillStyle: '#fff',
            setTransform(a, b, cr, d, e, f) { tf = [a, b, cr, d, e, f]; },
            clearRect(x, y, w, h) {
              for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j++) {
                for (let i = Math.max(0, Math.floor(x)); i < Math.min(c.width, Math.ceil(x + w)); i++) {
                  const at = (j * c.width + i) * 4;
                  c.rgba[at] = c.rgba[at + 1] = c.rgba[at + 2] = c.rgba[at + 3] = 0;
                }
              }
            },
            createRadialGradient(x0, y0, r0, x1, y1, r1) {
              const stops = [];
              return { x: x1, y: y1, r: r1, stops, addColorStop: (o, col) => stops.push([o, col]) };
            },
            fillRect(x, y, w, h) {
              const f = ctx.fillStyle;
              const op = ctx.globalCompositeOperation;
              if (op === 'destination-in') {
                // Outside the rect alpha becomes 0; inside keeps alpha * fillAlpha
                const col = typeof f === 'string' ? parseColor(f) : [255, 255, 255, 1];
                const x0 = Math.floor(x), x1 = Math.ceil(x + w);
                const y0 = Math.floor(y), y1 = Math.ceil(y + h);
                for (let j = 0; j < c.height; j++) {
                  for (let i = 0; i < c.width; i++) {
                    const at = (j * c.width + i) * 4;
                    const inside = i >= x0 && i < x1 && j >= y0 && j < y1;
                    c.rgba[at + 3] *= inside ? col[3] : 0;
                  }
                }
                return;
              }
              for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j++) {
                for (let i = Math.max(0, Math.floor(x)); i < Math.min(c.width, Math.ceil(x + w)); i++) {
                  let col = typeof f === 'string' ? parseColor(f) : null;
                  if (!col) {
                    const d = Math.hypot(i + 0.5 - f.x, j + 0.5 - f.y) / f.r;
                    col = d < 1 ? parseColor(f.stops[0][1]).map((v, k) => (k < 3 ? v * (1 - d) : 1)) : [0, 0, 0, 0];
                  }
                  blendPixel(c.rgba, (j * c.width + i) * 4, col[0], col[1], col[2], col[3], op);
                }
              }
            },
            beginPath() { path = []; },
            moveTo(x, y) { path.push([x, y]); },
            lineTo(x, y) { path.push([x, y]); },
            closePath() {},
            fill() {
              const col = parseColor(ctx.fillStyle);
              const op = ctx.globalCompositeOperation;
              for (let j = 0; j < c.height; j++) {
                for (let i = 0; i < c.width; i++) {
                  const inside = pointInPoly(path, i + 0.5, j + 0.5);
                  if (op === 'destination-in') {
                    if (!inside) c.rgba[(j * c.width + i) * 4 + 3] = 0;
                  } else if (inside) {
                    blendPixel(c.rgba, (j * c.width + i) * 4, col[0], col[1], col[2], col[3], op);
                  }
                }
              }
            },
            drawImage(src, ...rest) {
              let sx = 0, sy = 0, sw = src.width, sh = src.height;
              let dx = 0, dy = 0, dw = src.width, dh = src.height;
              if (rest.length === 2) [dx, dy] = rest;
              else if (rest.length === 4) [dx, dy, dw, dh] = rest;
              else if (rest.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = rest;
              const [a, b, cr, d, e, f] = tf;
              const det = a * d - b * cr;
              if (Math.abs(det) < 1e-9) return;
              const op = ctx.globalCompositeOperation;
              for (let j = 0; j < c.height; j++) {
                for (let i = 0; i < c.width; i++) {
                  const px = i + 0.5 - e;
                  const py = j + 0.5 - f;
                  const lx = (d * px - cr * py) / det;
                  const ly = (-b * px + a * py) / det;
                  const u = (lx - dx) / dw;
                  const v = (ly - dy) / dh;
                  let sr = 0, sg = 0, sb = 0, sa = 0;
                  if (u >= 0 && u < 1 && v >= 0 && v < 1) {
                    const ix = Math.max(0, Math.min(src.width - 1, Math.floor(sx + u * sw)));
                    const iy = Math.max(0, Math.min(src.height - 1, Math.floor(sy + v * sh)));
                    const sat = (iy * src.width + ix) * 4;
                    sr = src.rgba[sat];
                    sg = src.rgba[sat + 1];
                    sb = src.rgba[sat + 2];
                    sa = src.rgba[sat + 3];
                  }
                  if (op === 'destination-in') {
                    c.rgba[(j * c.width + i) * 4 + 3] *= sa;
                  } else if (sa > 0) {
                    blendPixel(c.rgba, (j * c.width + i) * 4, sr, sg, sb, sa, op);
                  }
                }
              }
            },
            save() {}, restore() {}, translate() {}, scale() {},
          };
          return ctx;
        },
      };
      canvases.push(c);
      return c;
    },
  };
}

/** Build an RGBA bitmap resource of w x h where alphaFn(x, y) returns 0..1. */
function makeBitmap(w, h, alphaFn) {
  const rgba = new Float64Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = alphaFn(x, y);
      const at = (y * w + x) * 4;
      rgba[at] = 180;
      rgba[at + 1] = 170;
      rgba[at + 2] = 160;
      rgba[at + 3] = a;
    }
  }
  return { width: w, height: h, rgba };
}

describe('#1150: homes at night mask darkness with room art alpha', () => {
  it('homeNightScope keeps inside.shapes when area comes from room (1-floor and 2-floor yard houses)', () => {
    const marker = { label: 'room-pieces' };
    const room1 = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: null, roof: 'cottage' });
    const s1 = homeNightScope({ homePlace: 'yard' }, { houseX: YARD_W, room: room1, inside: { shapes: [marker] } });
    assert.equal(s1.area.l, YARD_W);
    assert.equal(s1.area.t, room1.insideTop);
    assert.equal(s1.area.r, YARD_W + room1.width);
    assert.equal(s1.area.b, room1.insideBottom);
    assert.deepEqual(s1.shapes, [marker]);

    const room2 = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: HOUSE });
    const s2 = homeNightScope({ homePlace: 'yard' }, { houseX: YARD_W, room: room2, inside: { shapes: [marker] } });
    assert.equal(s2.area.t, room2.insideTop);
    assert.deepEqual(s2.shapes, [marker]);
  });

  it('homes-feature separates room pieces from lamp glow pools and wires nightInside.shapes for yard houses and treehouses', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /container\.pieces = piecesHost;/, 'drawRoomShell exposes piecesHost separately from outside and light');
    assert.match(homes, /root\.nightInside = \(opts\.yard \|\| opts\.roofWalk\) && shell\.pieces \? \{ shapes: \[shell\.pieces\] \} : null;/, 'yard houses mask night darkness with room pieces');
    assert.match(homes, /root\.nightInside = \{ \.\.\.treehouseNightInside\(INTERIOR\.floorY, groundHouse\), shapes: \[art, \.\.\.root\.edges, roof\.wall\] \};/, 'treehouse intersects log-ring polys with room art alpha');
  });

  it('light map keeps the open left_open doorway at plain outdoor night even with a lamp right beside it, while darkening and lighting the room art', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight, markHomeLight } = await import('../public/js/home-night.js?fresh=door1150');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const house = new PIXI.Container();
    house.x = YARD_W;
    const pieces = new PIXI.Container();
    house.addChild(pieces);
    bg.addChild(house);
    const fx = new PIXI.Container();
    world.addChild(bg, fx);

    const room = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: null, roof: 'cottage' });
    // Segment 0 left_open wall (x 0..152, y 205..598): open doorway cut out at x 0..76, y >= 433 (local y >= 228).
    const openBmp = makeBitmap(152, 393, (x, y) => (x < 76 && y >= 228 ? 0 : 1));
    const openTex = new PIXI.Texture({ source: new PIXI.TextureSource({ resource: openBmp, width: 152, height: 393 }) });
    const openSpr = new PIXI.Sprite(openTex);
    openSpr.x = 0; openSpr.y = 205; openSpr.width = 152; openSpr.height = 393;
    pieces.addChild(openSpr);

    // Segment 0 floor_left (x 0..150, y 555..663): diagonal cut under doorway (open where x < 76 * (1 - y/108)).
    const floorLeftBmp = makeBitmap(150, 108, (x, y) => (x < Math.round(76 * (1 - y / 108)) ? 0 : 1));
    const floorLeftSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ resource: floorLeftBmp, width: 150, height: 108 }) }));
    floorLeftSpr.x = 0; floorLeftSpr.y = 555; floorLeftSpr.width = 150; floorLeftSpr.height = 108;
    pieces.addChild(floorLeftSpr);

    // Rest of room (x 150..width, y insideTop..insideBottom): solid opaque wall/floor/ceiling/attic.
    const solidBmp = makeBitmap(64, 64, () => 1);
    const solidTex = new PIXI.Texture({ source: new PIXI.TextureSource({ resource: solidBmp, width: 64, height: 64 }) });
    const mainSpr = new PIXI.Sprite(solidTex);
    mainSpr.x = 150; mainSpr.y = room.insideTop; mainSpr.width = room.width - 150; mainSpr.height = room.insideBottom - room.insideTop;
    pieces.addChild(mainSpr);
    const atticLeftSpr = new PIXI.Sprite(solidTex);
    atticLeftSpr.x = 0; atticLeftSpr.y = room.insideTop; atticLeftSpr.width = 150; atticLeftSpr.height = 205 - room.insideTop;
    pieces.addChild(atticLeftSpr);
    const bottomFrameSpr = new PIXI.Sprite(solidTex);
    bottomFrameSpr.x = 0; bottomFrameSpr.y = 663; bottomFrameSpr.width = room.width; bottomFrameSpr.height = 17;
    pieces.addChild(bottomFrameSpr);

    // Lamp placed just inside the left wall (YARD_W + 160): its 210 px radius reaches into the doorway (YARD_W - 50)!
    const lampBox = new PIXI.Container();
    const lampSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 66, height: 182 }) }));
    lampSpr.anchor.set(0.5, 1);
    lampBox.addChild(lampSpr);
    lampBox.x = YARD_W + 160;
    lampBox.y = INTERIOR.floorY;
    bg.addChild(lampBox);
    assert.ok(markHomeLight(PIXI, lampBox, lampSpr, 'furniture_floorlamp', '83'));

    const doc = fakeAlphaDoc();
    let t = 0;
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => t, makeTexture });
    const scope = homeNightScope({ homePlace: 'yard' }, { houseX: YARD_W, room, inside: { shapes: [pieces] } });
    const bounds = { l: 0, r: YARD_W + room.width, t: -320, b: room.bottom };
    const atmo = { color: [18, 28, 68], opacity: 0.3 };
    const st = view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [], lite: false });
    assert.equal(st.active, true);
    assert.equal(st.lights, 1);
    assert.ok(st.shapes >= 5, `room pieces drawn into mask (${st.shapes})`);

    const grid = homeNightGrid(scope.area, bounds, 4);
    const mapCanvas = doc.canvases.find((cv) => cv.width === grid.x.count && cv.height === grid.y.count);
    const ink = outsideInk(atmo.color, atmo.opacity);
    const ambient = homeNightAmbient(23.5);
    const sample = (wx, wy) => {
      const i = Math.floor((wx - grid.x.origin) / grid.x.step);
      const j = Math.floor((wy - grid.y.origin) / grid.y.step);
      const at = (j * mapCanvas.width + i) * 4;
      return [Math.round(mapCanvas.rgba[at]), Math.round(mapCanvas.rgba[at + 1]), Math.round(mapCanvas.rgba[at + 2])];
    };

    // Open doorway: plain outdoor night (no room darkness, no lamp spill!).
    for (const [wx, wy] of [[YARD_W + 24, 460], [YARD_W + 48, 500], [YARD_W + 30, 560]]) {
      assert.deepEqual(sample(wx, wy), ink, `open doorway at (${wx}, ${wy}) must stay outdoor night ${ink}`);
    }
    // Wall above doorway (left_open upper solid area): darkened!
    const aboveDoor = sample(YARD_W + 40, 320);
    assert.ok(aboveDoor[0] < ink[0] - 20, `wall above doorway ${aboveDoor} is darkened vs outdoor ${ink}`);
    // Far unlit room wall: exact night ambient!
    assert.deepEqual(sample(YARD_W + 700, 420), ambient, 'unlit interior wall gets night ambient');
    // Near lamp inside room: brighter than unlit ambient!
    const nearLamp = sample(YARD_W + 170, 520);
    assert.ok(nearLamp[0] > ambient[0] + 60, `near lamp inside room ${nearLamp} is lit vs ambient ${ambient}`);

    // Swapping wallpaper texture (same sprite count, different source uid) triggers a repaint.
    const paintsBefore = st.paints;
    openSpr.texture = new PIXI.Texture({ source: new PIXI.TextureSource({ resource: openBmp, width: 152, height: 393 }) });
    t += 300;
    const st2 = view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [], lite: false });
    assert.equal(st2.paints, paintsBefore + 1, 'swapping a piece texture repaints the mask');
    delete globalThis.PIXI;
  });

  it('treehouse intersects polys (inside log ring) with art alpha (round window stays outdoor night)', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight } = await import('../public/js/home-night.js?fresh=treewin1150');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const fx = new PIXI.Container();
    world.addChild(bg, fx);

    // 400x400 art sprite with a circular transparent window centered at (200, 120) radius 40.
    const artBmp = makeBitmap(400, 400, (x, y) => (Math.hypot(x - 200, y - 120) < 40 ? 0 : 1));
    const artSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ resource: artBmp, width: 400, height: 400 }) }));
    artSpr.x = 0; artSpr.y = 0; artSpr.width = 400; artSpr.height = 400;
    bg.addChild(artSpr);

    // Log-ring poly: box 60..340, 40..360 (excludes outer log rim x<60, x>340, y<40, y>360).
    const poly = [60, 40, 340, 40, 340, 360, 60, 360];
    const scope = homeNightScope(
      { homePlace: 'balcony' },
      { houseX: 0, outsideX: 0, inside: { area: { l: 0, t: 0, r: 400, b: 400 }, polys: [poly], shapes: [artSpr] } },
    );
    const doc = fakeAlphaDoc();
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => 0, makeTexture });
    const bounds = { l: 0, r: 400, t: 0, b: 400 };
    const atmo = { color: [18, 28, 68], opacity: 0.3 };
    view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [], lite: false });

    const grid = homeNightGrid(scope.area, bounds, 4);
    const mapCanvas = doc.canvases.find((cv) => cv.width === grid.x.count && cv.height === grid.y.count);
    const ink = outsideInk(atmo.color, atmo.opacity);
    const ambient = homeNightAmbient(23.5);
    const sample = (wx, wy) => {
      const i = Math.floor((wx - grid.x.origin) / grid.x.step);
      const j = Math.floor((wy - grid.y.origin) / grid.y.step);
      const at = (j * mapCanvas.width + i) * 4;
      return [Math.round(mapCanvas.rgba[at]), Math.round(mapCanvas.rgba[at + 1]), Math.round(mapCanvas.rgba[at + 2])];
    };

    assert.deepEqual(sample(200, 120), ink, 'round window hole stays outdoor night');
    assert.deepEqual(sample(20, 200), ink, 'log ring outside poly stays outdoor night');
    assert.deepEqual(sample(120, 220), ambient, 'opaque wall inside poly darkens');
    delete globalThis.PIXI;
  });

  it('adjacent wallpaper tiles sharing a fractional map texel sum to full mask alpha (zero vertical seam)', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight } = await import('../public/js/home-night.js?fresh=seam1150');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const pieces = new PIXI.Container();
    bg.addChild(pieces);
    const fx = new PIXI.Container();
    world.addChild(bg, fx);

    // Two adjacent tiles overlapping on a shared antialiased boundary column (0.4 + 0.6 = 1.0 under 'lighter';
    // under 'source-over' it would be 0.4 + 0.6 * 0.6 = 0.76, bleeding bright outsideInk as a vertical stripe).
    const leftBmp = makeBitmap(152, 200, (x) => (x >= 148 ? 0.4 : 1));
    const rightBmp = makeBitmap(152, 200, (x) => (x < 4 ? 0.6 : 1));
    const leftSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ resource: leftBmp, width: 152, height: 200 }) }));
    leftSpr.x = 0; leftSpr.y = 0; leftSpr.width = 152; leftSpr.height = 200;
    const rightSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ resource: rightBmp, width: 152, height: 200 }) }));
    rightSpr.x = 148; rightSpr.y = 0; rightSpr.width = 152; rightSpr.height = 200;
    pieces.addChild(leftSpr, rightSpr);

    const scope = homeNightScope({ homePlace: 'yard' }, { houseX: 0, inside: { area: { l: 0, t: 0, r: 300, b: 200 }, shapes: [pieces] } });
    const doc = fakeAlphaDoc();
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => 0, makeTexture });
    const bounds = { l: 0, r: 300, t: 0, b: 200 };
    const atmo = { color: [18, 28, 68], opacity: 0.3 };
    view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [], lite: false });

    const grid = homeNightGrid(scope.area, bounds, 4);
    const mapCanvas = doc.canvases.find((cv) => cv.width === grid.x.count && cv.height === grid.y.count);
    const ambient = homeNightAmbient(23.5);
    const sample = (wx, wy) => {
      const i = Math.floor((wx - grid.x.origin) / grid.x.step);
      const j = Math.floor((wy - grid.y.origin) / grid.y.step);
      const at = (j * mapCanvas.width + i) * 4;
      return [Math.round(mapCanvas.rgba[at]), Math.round(mapCanvas.rgba[at + 1]), Math.round(mapCanvas.rgba[at + 2])];
    };

    // Every texel across the join (144..156) must match exact indoor ambient with zero outdoor bleed.
    for (let wx = 144; wx <= 156; wx += 4) {
      assert.deepEqual(sample(wx, 100), ambient, `seam texel at x=${wx} must have zero outdoor bleed`);
    }
    delete globalThis.PIXI;
  });
});

describe('#1150 in the browser: open doorway shows plain yard night at 1660x891', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'home-night-doorway-1150', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1660, height: 891 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('doorway grass matches yard grass while the wall above the doorway stays darkened, lamps brighten the room, no lifts, no tile seams', { timeout: 45_000 }, async () => {
    const url = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&homedemo=interior&homelampdemo=1&timedemo=night`;
    await h.page.goto(url);
    await h.page.waitForFunction(() => /^on /.test(document.querySelector('canvas')?.dataset.homeNight || ''), null, { timeout: 20_000 });
    await h.page.keyboard.press('Escape');
    const hx = await h.page.evaluate(() => {
      const x = Number(document.querySelector('canvas').dataset.homeHouseX);
      window.groddleQA?.placeAvatar?.(x + 220, 620);
      return x;
    });
    await h.page.waitForTimeout(2500);
    const hn = await h.page.evaluate(() => globalThis.groddleHomeNight?.());
    assert.ok(hn.active && hn.shapes > 0, `masked night layer active (shapes=${hn.shapes})`);
    assert.equal(hn.lifts, 0, 'no blurry lift blob around avatar');
    const a = hn.areaPage;
    const at = (wx, wy, w = 24, h = 24) => ({
      x: Math.round(a.l + (wx - hn.area.l) * a.k),
      y: Math.round(a.t + (wy - hn.area.t) * a.k),
      w,
      h,
    });
    const boxes = [
      at(hx - 40, 560), // yard grass
      at(hx + 24, 560), // open doorway grass (before fix: 48.4 vs 113.9)
      at(hx + 40, 320, 30, 30), // room wall above doorway
      at(hx + 180, 320, 30, 30), // lamp-lit interior wall
    ];
    const png = await h.page.screenshot();
    const [yardGrass, doorGrass, wallAboveDoor, roomWall] = await h.page.evaluate(async ({ b64, boxes }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return boxes.map((b) => {
        const x = Math.max(0, Math.min(img.width - b.w, Math.round(b.x)));
        const y = Math.max(0, Math.min(img.height - b.h, Math.round(b.y)));
        const px = g.getImageData(x, y, b.w, b.h).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        return sum / (px.length / 4);
      });
    }, { b64: png.toString('base64'), boxes });
    assert.ok(Math.abs(doorGrass - yardGrass) < 4, `open doorway grass ${doorGrass.toFixed(1)} matches yard grass ${yardGrass.toFixed(1)}`);
    assert.ok(wallAboveDoor < 130, `wall above doorway ${wallAboveDoor.toFixed(1)} stays darkened at night`);
    assert.ok(roomWall > wallAboveDoor + 30, `lamp-lit room wall ${roomWall.toFixed(1)} much brighter than wall above doorway ${wallAboveDoor.toFixed(1)}`);
  });
});
