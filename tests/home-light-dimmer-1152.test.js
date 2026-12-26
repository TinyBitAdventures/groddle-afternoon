/**
 * Report #1152 (ideas I412, I413, I419; ours, js/home-lights.js): a dimmer and an off switch on each home
 * light, the whole room's lights at once, and under-shelf lights on Shelves and Storage Display Boxes.
 *
 * - The level is saved on the piece (`light`, absent = Full) and loaded back; an old save with no field is Full.
 * - Off takes the light off the night's light map and its halo; a dimmer step's strength and halo go by the
 *   square of its level, so Full, Bright, Soft and Low each show (#1755: Soft, 0.5, is a quarter).
 * - The room's switch turns every light off, and every light that is off back on.
 * - A visitor can't set it (only the owner, in their own home or in Decorate).
 * - The under-shelf light adds a light under the piece only when it is on, and is saved and removed.
 *
 * Run: node --test tests/home-light-dimmer-1152.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import {
  LIGHT_STEPS, canUnderLight, cleanLightLevel, hasUnderLight, isSwitchable, lightPickerRows, mayTendLights,
  pickedLevel, pieceLightLevel, roomLightState, setPieceLight, setRoomLights, setUnderLight,
} from '../public/js/home-lights.js?v=a3ca4558';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=0b969a9a';
import { buybackRoom } from '../public/js/home-buyback.js?v=09ea18dd';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const lamp = (id, extra = {}) => ({ id, classTsid: 'furniture_floorlamp', upgradeId: '', x: 200 + id * 100, y: 570, ...extra });

describe('#1152 the dimmer on a piece: saved and loaded', () => {
  it('five steps, Full to Off; anything unknown is Full', () => {
    assert.deepEqual(LIGHT_STEPS.map((s) => [s.label, s.level]), [['Full', 1], ['Bright', 0.75], ['Soft', 0.5], ['Low', 0.25], ['Off', 0]]);
    assert.equal(cleanLightLevel(undefined), 1);
    assert.equal(cleanLightLevel('0.5'), 0.5);
    assert.equal(cleanLightLevel(0.4), 1, 'not a step');
    assert.equal(cleanLightLevel(true), 1);
  });

  it('an old save with no field is Full, and Full is not written', () => {
    const row = lamp(1);
    assert.equal(pieceLightLevel(row), 1);
    assert.equal(setPieceLight(row, 0.5), true);
    assert.equal(row.light, 0.5);
    setPieceLight(row, 1);
    assert.equal('light' in row, false, 'Full drops the field: an old home stays byte-for-byte the same');
  });

  it('the level survives the save (JSON) and the load (normalizeHomeDecorState), old rows load as Full', () => {
    const seed = { placed: [lamp(1, { light: 0.5 }), lamp(2, { light: 0 }), lamp(3), { id: 4, classTsid: 'furniture_shelf', x: 500, y: 300, underLight: true, light: 0.25 }] };
    const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(seed)));
    const by = Object.fromEntries(loaded.placed.map((r) => [r.id, r]));
    assert.equal(by[1].light, 0.5);
    assert.equal(by[2].light, 0);
    assert.equal('light' in by[3], false);
    assert.equal(pieceLightLevel(by[3]), 1);
    assert.equal(by[4].underLight, true);
    assert.equal(by[4].light, 0.25);
    const again = normalizeHomeDecorState(JSON.parse(JSON.stringify(loaded)));
    assert.deepEqual(again.placed.map((r) => [r.id, r.light ?? null, r.underLight ?? null]), loaded.placed.map((r) => [r.id, r.light ?? null, r.underLight ?? null]));
  });

  it('a piece with nothing to switch keeps no level; a window has no switch', () => {
    const loaded = normalizeHomeDecorState({ placed: [{ id: 1, classTsid: 'furniture_chair', x: 300, light: 0 }, { id: 2, classTsid: 'furniture_shelf', x: 500, y: 300, light: 0 }, { id: 3, classTsid: 'furniture_chair', x: 600, underLight: true }] });
    for (const r of loaded.placed) {
      assert.equal('light' in r, false, `${r.classTsid} ${r.id}`);
      assert.equal('underLight' in r, false, `${r.classTsid} ${r.id}`);
    }
    assert.equal(isSwitchable({ classTsid: 'furniture_largewindow' }), false);
    assert.equal(isSwitchable({ classTsid: 'furniture_fireplace' }), true);
  });

  it('a sold home bought back keeps its lights as set', () => {
    const snap = buybackRoom({ placed: [lamp(1, { light: 0.25 }), { id: 2, classTsid: 'bag_furniture_sdb', x: 800, y: 500, underLight: true }] });
    assert.equal(snap.pieces[0].light, 0.25);
    assert.equal(snap.pieces[1].underLight, true);
  });
});

describe('#1152 the picker and the room switch (I419)', () => {
  it('the picker offers the five steps with the piece\'s own checked, then the room switch', () => {
    const rows = [lamp(1, { light: 0.5 }), lamp(2)];
    const picker = lightPickerRows(rows[0], rows);
    assert.deepEqual(picker.slice(0, 5).map((r) => [r.label, r.current]), [['Full', false], ['Bright', false], ['Soft', true], ['Low', false], ['Off', false]]);
    // #1539: Only this one comes first of the room's rows (another light is lit).
    assert.deepEqual(picker.slice(5).map((r) => r.label), ['Only this one', 'Turn all lights in this room off']);
    assert.equal(pickedLevel('light:soft'), 0.5);
    assert.equal(pickedLevel('light:off'), 0);
    assert.equal(pickedLevel('room:off'), null);
  });

  it('the room switch sets all: off turns every light off; on brings back the ones that are off, a dimmed one keeps its level', () => {
    const rows = [lamp(1), lamp(2, { light: 0.25 }), { id: 3, classTsid: 'furniture_largewindow', x: 500, y: 400 }, { id: 4, classTsid: 'furniture_chair', x: 600 }, { id: 5, classTsid: 'furniture_shelf', x: 700, y: 300, underLight: true }];
    assert.equal(setRoomLights(rows, false), 3);
    assert.deepEqual(rows.map((r) => r.light ?? null), [0, 0, null, null, 0]);
    assert.deepEqual(roomLightState(rows), { off: false, on: true });
    rows[1].light = 0.25;
    assert.equal(setRoomLights(rows, true), 2);
    assert.deepEqual(rows.map((r) => r.light ?? null), [null, 0.25, null, null, null]);
  });
});

describe('#1152 a visitor can\'t set it', () => {
  it('only the owner, in their own home', () => {
    assert.equal(mayTendLights({ inHome: true, owned: true }), true);
    assert.equal(mayTendLights({ inHome: true, owned: false }), false, 'someone else\'s home');
    // homes-feature visitorHomeScene's shim answers { inHome: false, owned: true }.
    assert.equal(mayTendLights({ inHome: false, owned: true }), false, 'a visit');
    assert.equal(mayTendLights(null), false);
  });

  it('every way in (the piece menu, Decorate, a box\'s own menu, the room switch) goes through the owner check', () => {
    const homes = read('public/js/features/homes-feature.js');
    const fn = (start) => {
      const at = homes.indexOf(start);
      assert.ok(at >= 0, start);
      return homes.slice(at, homes.indexOf('\n}\n', at));
    };
    assert.match(fn('\nfunction mayTendLightsHere('), /mode === 'decorate' \|\| mayTendLights\(engine\.homeContext\?\.\(\)\)/);
    for (const name of ['pieceLightRows', 'openLightPicker', 'setLightFor', 'setRoomLightsFor', 'toggleUnderLightFor']) {
      assert.match(fn(`\nfunction ${name}(`), /mayTendLightsHere\(engine\)/, name);
    }
    // A visitor's menu has no light rows: pieceLightVerbs is built from pieceLightRows.
    assert.match(homes, /pieceLightVerbs\(id, engine\) \{[\s\S]{0,200}pieceLightRows\(engine, item\)/);
  });
});

describe('#1152 under-shelf lights (I413): saved and removed', () => {
  it('Shelves and Storage Display Boxes, any style, take one; other pieces do not', () => {
    assert.equal(canUnderLight('furniture_shelf'), true);
    assert.equal(canUnderLight('bag_furniture_sdb'), true);
    assert.equal(canUnderLight('furniture_bookcase'), false);
    const shelf = { id: 1, classTsid: 'furniture_shelf', upgradeId: '93' };
    assert.equal(setUnderLight(shelf, true), true);
    assert.equal(hasUnderLight(shelf), true);
    assert.equal(isSwitchable(shelf), true, 'its dimmer works on the strip');
    setPieceLight(shelf, 0.5);
    assert.equal(setUnderLight(shelf, false), true);
    assert.equal('underLight' in shelf, false);
    assert.equal('light' in shelf, false, 'removing the light drops its level');
    const chair = { id: 2, classTsid: 'furniture_chair' };
    assert.equal(setUnderLight(chair, true), false);
    assert.equal('underLight' in chair, false);
  });
});

/* ------------------------------------------------------------------ */
/* At night: the light map and halos (Pixi in a vm, a canvas that adds) */
/* ------------------------------------------------------------------ */

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

const parse = (s) => {
  const n = String(s).match(/[\d.]+/g).map(Number);
  return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1];
};

/** A canvas that paints solid fills and radial gradients (with 'lighter' adding), and a scale-x transform. */
function fakeDoc() {
  const canvases = [];
  return {
    canvases,
    createElement() {
      const c = { width: 0, height: 0, px: null };
      c.getContext = () => {
        if (!c.px || c.px.length !== c.width * c.height * 3) c.px = new Float64Array(c.width * c.height * 3);
        let m = [1, 0, 0, 1, 0, 0];
        const at = (g, x, y) => {
          const lx = (x - m[4]) / m[0];
          const d = Math.hypot(lx - g.x, y - g.y) / g.r;
          if (d >= 1) return [0, 0, 0, 0];
          let a = g.stops[0];
          let b = g.stops[g.stops.length - 1];
          for (let i = 1; i < g.stops.length; i++) if (d <= g.stops[i][0]) { a = g.stops[i - 1]; b = g.stops[i]; break; }
          const k = (d - a[0]) / Math.max(1e-6, b[0] - a[0]);
          const ca = parse(a[1]);
          const cb = parse(b[1]);
          return ca.map((v, i) => v + (cb[i] - v) * k);
        };
        const ctx = {
          globalCompositeOperation: 'source-over',
          fillStyle: null,
          setTransform: (a, b, cc, d, e, f) => { m = [a, b, cc, d, e, f]; },
          createRadialGradient: (x0, y0, r0, x1, y1, r1) => {
            const stops = [];
            return { x: x1, y: y1, r: r1, stops, addColorStop: (o, col) => stops.push([o, col]) };
          },
          fillRect(x, y, w, h) {
            const X0 = x * m[0] + m[4];
            const X1 = (x + w) * m[0] + m[4];
            const f = ctx.fillStyle;
            for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j++) {
              for (let i = Math.max(0, Math.floor(X0)); i < Math.min(c.width, Math.ceil(X1)); i++) {
                const col = typeof f === 'string' ? parse(f) : at(f, i + 0.5, j + 0.5);
                for (let k = 0; k < 3; k++) {
                  const o = (j * c.width + i) * 3 + k;
                  c.px[o] = ctx.globalCompositeOperation === 'lighter' ? Math.min(255, c.px[o] + col[k] * col[3]) : col[k];
                }
              }
            }
          },
        };
        return ctx;
      };
      canvases.push(c);
      return c;
    },
  };
}

describe('#1152 at night: Off leaves the map and halos, Soft halves, the under-shelf strip lights below', () => {
  it('markHomeLight takes the level: Off marks nothing, Soft is a quarter; a shelf gives a strip only with its light on', async () => {
    const PIXI = loadPixi();
    const { enableHomeNight, markHomeLight, lightFor, LIGHT_KINDS } = await import('../public/js/home-night.js?fresh=t1152dim');
    enableHomeNight(true);
    const piece = () => {
      const box = new PIXI.Container();
      const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 60, height: 160 }) }));
      box.addChild(spr);
      return { box, spr };
    };
    const full = lightFor('furniture_floorlamp');
    const a = piece();
    assert.equal(markHomeLight(PIXI, a.box, a.spr, 'furniture_floorlamp', '', { level: 0 }), null, 'Off: not a light');
    assert.equal(a.box.homeLight, undefined);
    const b = piece();
    const soft = markHomeLight(PIXI, b.box, b.spr, 'furniture_floorlamp', '', { level: 0.5 });
    assert.equal(soft.strength, full.strength * 0.25);
    assert.equal(soft.halo, full.halo * 0.25);
    const c = piece();
    assert.equal(markHomeLight(PIXI, c.box, c.spr, 'furniture_shelf', '93'), null, 'a shelf gives no light of its own');
    const d = piece();
    const strip = markHomeLight(PIXI, d.box, d.spr, 'furniture_shelf', '93', { under: true });
    assert.equal(strip.kind, 'strip');
    assert.ok(LIGHT_KINDS.strip.strength < LIGHT_KINDS.glow.strength, 'a little under a glow');
    const e = piece();
    assert.equal(markHomeLight(PIXI, e.box, e.spr, 'furniture_shelf', '93', { under: true, level: 0 }), null, 'a strip switched Off');
    enableHomeNight(false);
  });

  it('in the room: the Off lamp is gone from the map and halos, the Soft lamp at a quarter strength, the strip lights under its shelf', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    try {
      const { createHomeNightView, enableHomeNight, markHomeLight, homeNightAmbient } = await import('../public/js/home-night.js?fresh=t1152room');
      enableHomeNight(true);
      const world = new PIXI.Container();
      const entities = new PIXI.Container();
      const fx = new PIXI.Container();
      world.addChild(entities, fx);
      const add = (cls, x, y, opts, w = 60, h = 160) => {
        const box = new PIXI.Container();
        const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: w, height: h }) }));
        spr.anchor.set(0.5, 1);
        box.addChild(spr);
        box.x = x;
        box.y = y;
        entities.addChild(box);
        return markHomeLight(PIXI, box, spr, cls, '', opts);
      };
      add('furniture_floorlamp', 300, 560, { level: 1 });
      add('furniture_floorlamp', 1100, 560, { level: 0.5 });
      add('furniture_floorlamp', 1900, 560, { level: 0 });
      add('furniture_shelf', 2600, 300, { under: true }, 230, 40);
      add('furniture_shelf', 3300, 300, {}, 230, 40);
      const doc = fakeDoc();
      const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => 0, makeTexture: (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) }) });
      const st = view.update({ active: true, hour: 23.5, bounds: { l: 0, r: 3600, t: 0, b: 640 } });
      assert.equal(st.lights, 3, 'the Full lamp, the Soft lamp and the strip; not the Off lamp, not the shelf without its light');
      assert.equal(view.state().halos, 3);
      assert.deepEqual(st.points.map((p) => [p.kind, p.level]), [['lamp', 1], ['lamp', 0.5], ['strip', 1]]);
      const dark = view.host.children.find((ch) => ch.label === 'home-night-dark');
      const map = doc.canvases.find((cv) => `${cv.width}x${cv.height}` === st.size);
      const luma = (wx, wy) => {
        const i = Math.floor((wx - dark.x) / st.scale);
        const j = Math.floor((wy - dark.y) / st.scale);
        const o = (j * map.width + i) * 3;
        return 0.2126 * map.px[o] + 0.7152 * map.px[o + 1] + 0.0722 * map.px[o + 2];
      };
      const amb = (() => { const c = homeNightAmbient(23.5); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; })();
      const liftAt = (x) => luma(x, 470) - amb;
      const fullLift = liftAt(300);
      const softLift = liftAt(1100);
      assert.ok(Math.abs(liftAt(1900)) < 1, `the Off lamp lifts nothing (${liftAt(1900).toFixed(1)})`);
      assert.ok(fullLift > 40, `the Full lamp lifts (${fullLift.toFixed(1)})`);
      // Soft is a quarter of the Full lamp's strength and halo, scaled before the soft ceiling (which then bends both).
      assert.deepEqual(st.points.slice(0, 2).map((p) => p.strength), [1, 0.25]);
      const halo = view.host.children.find((ch) => ch.label === 'home-night-halos').children;
      assert.ok(Math.abs(halo[1].baseAlpha / halo[0].baseAlpha - 0.25) < 1e-9, 'the Soft halo is a quarter of the Full one');
      assert.ok(softLift > 20 && softLift < fullLift - 10, `Soft lifts less than Full (${softLift.toFixed(1)} / ${fullLift.toFixed(1)})`);
      // The strip: under the shelf brighter than over it, across the shelf's width, and nothing under the shelf with no light.
      const under = luma(2600, 360) - amb;
      const over = luma(2600, 200) - amb;
      assert.ok(under > 30 && under > over + 15, `under the shelf ${under.toFixed(1)}, over it ${over.toFixed(1)}`);
      assert.ok(luma(2700, 350) - amb > 20, 'the strip is wide: lit toward the shelf\'s end too');
      assert.ok(Math.abs(luma(3300, 360) - amb) < 1, 'a shelf with no light lights nothing');
      enableHomeNight(false);
    } finally {
      delete globalThis.PIXI;
    }
  });

  it('a placed piece draws by its row: Off skips the lit frame (unlit by day too), the level and the strip go to markHomeLight', () => {
    const homes = read('public/js/features/homes-feature.js');
    const at = homes.indexOf('\nfunction furnitureView(');
    const body = homes.slice(at, homes.indexOf('\n}\n', at));
    assert.match(body, /const lightLevel = pieceLightLevel\(item\);/);
    assert.match(body, /const lit = switchedOff \? null : attachLitFrame\(PIXI, box, spr, art\);/);
    // #1173: a Fireplace's glow only while its fire is lit (js/home-fireplace.js fireplaceGlowLevel; any other light: its level).
    assert.match(body, /markHomeLight\(PIXI, box, spr, item\.classTsid, upgradeId, \{ level: fireplaceGlowLevel\(item, lightLevel\), under(, outdoor: isYardPiece\(item\))? \}\);/);
    assert.match(body, /if \(under\) drawUnderShelfFixture\(/);
  });
});
