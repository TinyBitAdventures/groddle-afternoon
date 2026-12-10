/**
 * Report #1152: On phones / Lite Graphics (`lite: true`), home-night.js gather()
 * must keep all room lights (table lamps, Firefly Jars, Fish Tank Coffee Tables,
 * wall lamps, fireplaces, ceiling lamps) instead of dropping lower-ranked lights.
 *
 * Run: node --test tests/home-night-lite-lights-1152.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

function fakeDoc() {
  const canvases = [];
  return {
    canvases,
    createElement() {
      const c = {
        width: 0,
        height: 0,
        px: null,
        getContext() {
          if (!c.px || c.px.length !== c.width * c.height * 3) c.px = new Float64Array(c.width * c.height * 3);
          const ctx = {
            globalCompositeOperation: 'source-over',
            fillStyle: null,
            createRadialGradient(x0, y0, r0, x1, y1, r1) {
              const stops = [];
              return { x: x1, y: y1, r: r1, stops, addColorStop: (o, col) => stops.push([o, col]) };
            },
            fillRect(x, y, w, h) {
              const f = ctx.fillStyle;
              for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j++) {
                for (let i = Math.max(0, Math.floor(x)); i < Math.min(c.width, Math.ceil(x + w)); i++) {
                  const col = typeof f === 'string' ? parse(f) : gradAt(f, i + 0.5, j + 0.5);
                  for (let k = 0; k < 3; k++) {
                    const at = (j * c.width + i) * 3 + k;
                    c.px[at] = ctx.globalCompositeOperation === 'lighter' ? Math.min(255, c.px[at] + col[k] * col[3]) : col[k];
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

function parse(s) {
  const n = String(s).match(/[\d.]+/g).map(Number);
  return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1];
}

function gradAt(g, x, y) {
  const d = Math.hypot(x - g.x, y - g.y) / g.r;
  if (d >= 1) return [0, 0, 0, 0];
  let a = g.stops[0];
  let b = g.stops[g.stops.length - 1];
  for (let i = 1; i < g.stops.length; i++) if (d <= g.stops[i][0]) { a = g.stops[i - 1]; b = g.stops[i]; break; }
  const k = (d - a[0]) / Math.max(1e-6, b[0] - a[0]);
  const ca = parse(a[1]);
  const cb = parse(b[1]);
  return ca.map((v, i) => v + (cb[i] - v) * k);
}

function addPiece(PIXI, parent, markHomeLight, { cls, up = '', x, y, w = 60, h = 70, ceiling = false }) {
  const box = new PIXI.Container();
  const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: w, height: h }) }));
  spr.anchor.set(0.5, ceiling ? 0 : 1);
  box.addChild(spr);
  box.x = x;
  box.y = y;
  parent.addChild(box);
  const L = markHomeLight(PIXI, box, spr, cls, up);
  assert.ok(L, `${cls}/${up} should register as a home night light`);
  return box;
}

describe('report #1152: table lamps, firefly jars and fish tank coffee table on phones (lite)', () => {
  it('still light up on a ground floor that has 4+ stronger lights elsewhere in the room', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    try {
      const mod = await import('../public/js/home-night.js?fresh=t1152');
      const { createHomeNightView, enableHomeNight, markHomeLight, homeNightAmbient } = mod;
      enableHomeNight(true);

      const world = new PIXI.Container();
      const entities = new PIXI.Container();
      const fx = new PIXI.Container();
      world.addChild(entities, fx);

      // 4 stronger lights across the ground floor (ceiling lamps, fireplace, floor lamp)
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_ceilinglamp', x: 200, y: 40, ceiling: true });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_ceilinglamp', x: 600, y: 40, ceiling: true });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_fireplace', x: 900, y: 500, w: 120, h: 140 });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_floorlamp', x: 1100, y: 500, w: 60, h: 180 });

      // Sitting area on the right half of the ground floor (report #1152 pieces):
      // 2 Jaffa Orange Table Lamps (421), 2 Firefly Jars (423), 1 Fish Tank Coffee Table (194)
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_tablelamp', up: '421', x: 1700, y: 440, w: 56, h: 65 });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_tablelamp', up: '421', x: 2020, y: 440, w: 56, h: 65 });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_tabledeco', up: '423', x: 1820, y: 455, w: 48, h: 56 });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_tabledeco', up: '423', x: 1900, y: 455, w: 48, h: 56 });
      addPiece(PIXI, entities, markHomeLight, { cls: 'furniture_coffeetable', up: '194', x: 1860, y: 500, w: 261, h: 69 });

      const doc = fakeDoc();
      let t = 0;
      const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
      const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => t, makeTexture });
      const bounds = { l: 0, r: 2400, t: 0, b: 600 };

      // Desktop (lite: false) baseline: all 9 lights are active.
      const full = view.update({ active: true, hour: 5.4, bounds, lite: false });
      assert.equal(full.lights, 9, 'desktop should light all 9 pieces');

      // Phone (lite: true): table lamps, firefly jars and fish tank coffee table must not be extinguished.
      t += 500;
      const phone = view.update({ active: true, hour: 5.4, bounds, lite: true });
      assert.equal(phone.lights, 9, 'phone (lite) should keep all 9 room lights');
      const sittingPoints = phone.points.filter((p) => p.x >= 1650 && p.x <= 2070);
      assert.equal(
        sittingPoints.length,
        5,
        `phone (lite) dropped sitting-area lights (${sittingPoints.length}/5; total lights=${phone.lights})`,
      );
      assert.equal(view.state().halos, 0, 'phone (lite) still skips additive halos');

      // Pixel check: table lamp (x=1700), firefly jar (x=1820) and fish tank (x=1860) all brighten above raw 5:24 AM ambient.
      const dark = view.host.children.find((c) => c.label === 'home-night-dark');
      const map = doc.canvases.at(-1);
      const scale = phone.scale;
      const luma = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      const lumaAt = (wx, wy) => {
        const i = Math.floor((wx - dark.x) / scale);
        const j = Math.floor((wy - dark.y) / scale);
        const o = (j * map.width + i) * 3;
        return luma([map.px[o], map.px[o + 1], map.px[o + 2]]);
      };
      const ambient = luma(homeNightAmbient(5.4));
      const atLamp = lumaAt(1700, 390);
      const atJar = lumaAt(1820, 420);
      const atTank = lumaAt(1860, 470);
      assert.ok(atLamp > ambient + 40, `table lamp pixel luma ${atLamp.toFixed(1)} vs ambient ${ambient.toFixed(1)}`);
      assert.ok(atJar > ambient + 40, `firefly jar pixel luma ${atJar.toFixed(1)} vs ambient ${ambient.toFixed(1)}`);
      assert.ok(atTank > ambient + 40, `fish tank pixel luma ${atTank.toFixed(1)} vs ambient ${ambient.toFixed(1)}`);
    } finally {
      delete globalThis.PIXI;
    }
  });
});
