/**
 * Homes at night (ours, Austin 2026-12-08, behind a flag that is off): a home's rooms darken with Ur's
 * clock and their lamps light them (js/home-night.js, data tools/home-night/build.mjs).
 *
 * - The flag: off by default; the device setting turns it on online and solo alike; solo's ?homenight=
 *   wins for the page; multiplayer strips every query, so online it is the setting alone. With it off
 *   game.js makes no layer at all.
 * - The clock: white by day, dark at night, eased (no snap) through dusk and dawn, warm then cool.
 * - Where: the rooms of a home (house, Tower floors, hall rooms), the room past a yard or balcony
 *   (house, apartment, treehouse), party spaces; never a street, a home street or a place with its own
 *   light.
 * - The lights: every lamp gives light; the lit Red Fringe lamp pink, firefly pieces green, fires warm;
 *   the windows' night glass exists; the data is up to date with the art.
 * - On the vendored Pixi: the dark is a multiply sprite under the bubbles' layer, painted once, not per
 *   frame; a lamp's neighbourhood in its light map is brighter than an unlit corner.
 * Run: node --test tests/home-night.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import {
  HOME_NIGHT_DEFAULT,
  HOME_NIGHT_STORAGE_KEY,
  homeNightAmbient,
  homeNightFlag,
  homeNightLevel,
  homeNightScope,
  lightFor,
  lightInk,
  glassFor,
} from '../public/js/home-night.js?v=73bec679';
import { HOME_NIGHT_GLASS, HOME_NIGHT_LIGHTS } from '../public/js/home-night-lights-data.js?v=1d43bfd4';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

describe('homes at night: the flag', () => {
  it('is on by default since v0.101.0 (it shipped off in v0.100.0), and nothing said keeps it on', () => {
    assert.equal(HOME_NIGHT_DEFAULT, true);
    assert.equal(homeNightFlag({}), true);
    assert.equal(homeNightFlag({ search: '?autostart=1&timedemo=night', stored: null }), true);
    assert.equal(homeNightFlag({ stored: 'maybe' }), true);
  });

  it('is no longer held back from the release notes', () => {
    const held = JSON.parse(read('tools/release/held-back.json')).features;
    assert.equal(held.find((f) => f.id === 'homenight-1208'), undefined);
  });

  it('NIGHT TINT off still turns it off: no scope, so no dark and no lift', () => {
    const game = read('public/game.js');
    assert.match(game, /const scope = state\.started && nightTintOn\(\)\n {4}\? homeNightScope\(/);
  });

  it('the device setting turns it on (online and solo alike); solo ?homenight= wins for the page', () => {
    assert.equal(HOME_NIGHT_STORAGE_KEY, 'groddle.homeNight');
    assert.equal(homeNightFlag({ stored: 'on' }), true);
    assert.equal(homeNightFlag({ search: '?homenight=1' }), true);
    assert.equal(homeNightFlag({ search: '?homenight=0', stored: 'on' }), false);
    assert.equal(homeNightFlag({ search: '', stored: 'off' }), false);
  });

  it('multiplayer strips the query before the game reads it, so online the setting alone decides', () => {
    const page = read('public/play/online/index.html');
    assert.match(page, /strips location\.search/);
    assert.match(page, /if \(loc\.search\) loc\.replace\(clean\)/);
  });

  it('game.js makes no layer while the flag is off, and the player sees no setting for it yet', () => {
    const game = read('public/game.js');
    const tick = game.slice(game.indexOf('function tickHomeNight()'), game.indexOf('globalThis.groddleHomeNight'));
    assert.match(tick, /^function tickHomeNight\(\) \{\n {2}if \(!homeNight\.get\(\) \|\| !world \|\| !app\) return;\n {2}homeNightView \|\|= createHomeNightView/);
    assert.match(game, /run\('home night', tickHomeNight\)/);
    for (const f of ['public/js/ui/topbar.js', 'public/js/classic/classic-prefs.js']) assert.doesNotMatch(read(f), /homeNight|home-night/, `${f} offers no switch yet`);
  });
});

describe('homes at night: the clock', () => {
  it('white by day, dark at night', () => {
    assert.deepEqual(homeNightAmbient(12), [255, 255, 255]);
    assert.equal(homeNightLevel(12), 0);
    assert.equal(homeNightLevel(23.5), 1);
    assert.equal(homeNightLevel(2), 1);
  });

  it('dusk and dawn ease: no step bigger than a small one between game minutes', () => {
    let last = homeNightLevel(0);
    let maxStep = 0;
    for (let m = 1; m <= 24 * 60; m++) {
      const v = homeNightLevel(m / 60);
      maxStep = Math.max(maxStep, Math.abs(v - last));
      last = v;
    }
    assert.ok(maxStep < 0.02, `largest step a game minute ${maxStep}`);
    assert.ok(homeNightLevel(19.5) > 0.2 && homeNightLevel(19.5) < 0.9, 'half dark at dusk');
    assert.ok(homeNightLevel(6.25) > 0.1 && homeNightLevel(6.25) < 0.9, 'half dark at dawn');
  });

  it('warm at dusk, cool at night', () => {
    const [r1, , b1] = homeNightAmbient(19);
    const [r2, , b2] = homeNightAmbient(23);
    assert.ok(r1 > b1, `dusk warm ${homeNightAmbient(19)}`);
    assert.ok(b2 > r2, `night cool ${homeNightAmbient(23)}`);
  });
});

describe('homes at night: where', () => {
  it('a home room, the room past a yard or balcony, party spaces', () => {
    // (The bounds each scene's room gives: tests/home-night-inside.test.js.)
    const all = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity };
    assert.deepEqual(homeNightScope({ homePlace: 'room' }), { area: all, edge: -Infinity });
    assert.deepEqual(homeNightScope({ homePlace: 'yard' }, { houseX: 1200 }), { area: { ...all, l: 1200 }, edge: 1200 });
    assert.deepEqual(homeNightScope({ homePlace: 'balcony' }, { houseX: 400, outsideX: 520 }), { area: { ...all, l: 520 }, edge: 520 });
    assert.deepEqual(homeNightScope({ hubId: '108', tsid: 'LPARTY' }), { area: all, edge: -Infinity });
  });

  it('never a street, a home street, or a place with its own light', () => {
    assert.equal(homeNightScope({ homePlace: 'street' }), null);
    assert.equal(homeNightScope({ hubId: '58', tsid: 'LHECHEY' }), null);
    assert.equal(homeNightScope({ homePlace: 'room', ownLight: true }), null);
    assert.equal(homeNightScope({ hubId: '108', ownLight: true }), null);
    assert.equal(homeNightScope(null), null);
  });

  it('the scenes the rooms are drawn in say they are rooms (homePlace)', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /root\.homePlace = opts\.yard \|\| opts\.roofWalk \? 'yard' : 'room';/, 'house rooms, Tower floors and hall rooms (interiorBackground)');
    assert.equal((homes.match(/root\.homePlace = 'balcony';/g) || []).length, 2, 'apartment and treehouse');
    assert.match(homes, /markHomeLight\(PIXI, box, spr, item\.classTsid, upgradeId, \{ level: fireplaceGlowLevel\(item, lightLevel\), under(, outdoor: isYardPiece\(item\))? \}\);/, 'every room piece goes through furnitureView (#1152: with its dimmer and under-shelf light)');
  });
});

describe('homes at night: the lights', () => {
  it('every lamp, plain and styled, gives light', () => {
    for (const cls of ['furniture_tablelamp', 'furniture_floorlamp', 'furniture_ceilinglamp', 'furniture_walllamp']) {
      assert.ok(lightFor(cls), cls);
      for (const id of Object.keys(FURNITURE_UPGRADES[cls].upgrades)) assert.equal(lightFor(cls, id)?.kind, 'lamp', `${cls}/${id}`);
    }
  });

  it('a lamp lights in its own colour: the Red Fringe pink, firefly jars green, fires warm', () => {
    const [r, g, b] = rgb(lightFor('furniture_floorlamp', '83').color);
    assert.ok(r > g && r > b, `Red Fringe pink ${[r, g, b]}`);
    for (const key of ['furniture_tabledeco/423', 'furniture_ceilinglamp/424', 'furniture_tablelamp/425', 'furniture_floorlamp/355']) {
      const [cls, id] = key.split('/');
      const [fr, fg, fb] = rgb(lightFor(cls, id).color);
      assert.ok(fg > fb && fg >= fr, `${key} green ${[fr, fg, fb]}`);
    }
    for (const id of ['', ...Object.keys(FURNITURE_UPGRADES.furniture_fireplace.upgrades)]) {
      const L = lightFor('furniture_fireplace', id);
      assert.equal(L.kind, 'fire');
      const [fr, , fb] = rgb(L.color);
      assert.ok(fr > fb, `fireplace ${id} warm`);
    }
  });

  it('every moving light counts: fire, lava lamp, firefly jars, Disco Ball, LCD screens, the fishbowl', () => {
    const want = ['furniture_tabledeco/708', 'furniture_tablelamp/188', 'furniture_tabledeco/423', 'furniture_ceilingdeco/190', 'furniture_walldeco/191', 'furniture_walldeco/192', 'furniture_tabledeco/356'];
    for (const key of want) assert.ok(HOME_NIGHT_LIGHTS[key], key);
    assert.equal(lightFor('furniture_ceilingdeco', '190').turns, true, 'the Disco Ball turns its colours');
    assert.equal(lightFor('furniture_tabledeco', '708').flicker, true, 'fire flickers');
    assert.equal(lightFor('furniture_sofa', ''), null, 'a sofa gives no light');
  });

  it('windows let moonlight in and show the night', () => {
    for (const cls of ['furniture_largewindow', 'furniture_smallwindow']) {
      assert.equal(lightFor(cls).kind, 'window');
      assert.ok(existsSync(join(ROOT, 'public', glassFor(cls))), `${cls} night glass`);
      assert.equal(glassFor(cls), HOME_NIGHT_GLASS[cls]);
    }
  });

  it('a light is nothing by day and its colour at night', () => {
    assert.deepEqual(lightInk(0xff8040, 1, 0), [0, 0, 0]);
    assert.deepEqual(lightInk(0xff8040, 1, 1), [255, 128, 64]);
  });

  it('the data is up to date with the art (tools/home-night/build.mjs --check)', { skip: spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }).status !== 0 && 'no Python with Pillow' }, () => {
    const r = spawnSync(process.execPath, [join(ROOT, 'tools/home-night/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });
});

/* ------------------------------------------------------------------ */
/* On the vendored Pixi: the view                                      */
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

/** A canvas whose 2D context paints a light map we can read back: fills and radial gradients, 'lighter' adds. */
function fakeDoc() {
  const canvases = [];
  const doc = {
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
  return doc;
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

describe('homes at night: the view on the vendored Pixi', () => {
  it('dark under the bubbles, painted once, a lamp brighter than an unlit corner, gone by day', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight, markHomeLight } = await import('../public/js/home-night.js?fresh=view');
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const entities = new PIXI.Container();
    const fx = new PIXI.Container();
    world.addChild(bg, entities, fx);
    // A Red Fringe Floor Lamp standing at x 300 on a floor at y 500, its texture 66 x 182.
    const box = new PIXI.Container();
    const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 66, height: 182 }) }));
    spr.anchor.set(0.5, 1);
    box.addChild(spr);
    box.x = 300;
    box.y = 500;
    bg.addChild(box);
    assert.equal(markHomeLight(PIXI, box, spr, 'furniture_floorlamp', '83'), null, 'flag off: no mark');
    assert.equal(box.homeLight, undefined);
    enableHomeNight(true);
    assert.ok(markHomeLight(PIXI, box, spr, 'furniture_floorlamp', '83'));
    const doc = fakeDoc();
    let t = 0;
    const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
    const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => t, makeTexture });
    assert.ok(world.getChildIndex(view.host) < world.getChildIndex(fx), 'the dark is under the bubbles and effects');
    assert.equal(world.getChildIndex(view.host), world.getChildIndex(entities) + 1, 'over the avatars');
    const dark = view.host.children.find((c) => c.label === 'home-night-dark');
    assert.equal(dark.blendMode, 'multiply');

    const bounds = { l: 0, r: 1200, t: 0, b: 600 };
    const opts = { active: true, hour: 23.5, bounds, avatars: [{ x: 900, y: 500 }], textRoots: [entities] };
    const st = view.update(opts);
    assert.equal(st.active, true);
    assert.equal(st.level, 1);
    assert.equal(st.lights, 1);
    assert.equal(st.paints, 1);
    for (let i = 0; i < 30; i++) { t += 16; view.update(opts); }
    assert.equal(view.state().paints, 1, 'nothing changed: not painted again');

    // Pixel measure: the light map beside the lamp's shade against an unlit corner of the room.
    const c = doc.canvases.find((x) => x.px && x.width > 100);
    const scale = view.state().scale;
    const area = { x: dark.x, y: dark.y };
    const at = (wx, wy) => {
      const i = Math.floor((wx - area.x) / scale);
      const j = Math.floor((wy - area.y) / scale);
      const o = (j * c.width + i) * 3;
      return 0.2126 * c.px[o] + 0.7152 * c.px[o + 1] + 0.0722 * c.px[o + 2];
    };
    const nearLamp = at(330, 420);
    const corner = at(1150, 40);
    assert.ok(nearLamp > corner + 80, `beside the lamp ${nearLamp.toFixed(0)} vs the corner ${corner.toFixed(0)}`);
    assert.ok(corner > 100 && corner < 150, `the unlit corner is cozy night ambient (${corner.toFixed(0)})`);
    // What the lamp adds over the cool night ambient, half way out its pool, is its own pink-warm.
    const ambient = homeNightAmbient(23.5);
    const [r, , b] = [0, 1, 2].map((k) => c.px[(Math.floor((403 - area.y) / scale) * c.width + Math.floor((420 - area.x) / scale)) * 3 + k] - ambient[k]);
    assert.ok(r > b, `the Red Fringe lamp lights pink-warm (adds ${r.toFixed(0)} red, ${b.toFixed(0)} blue)`);

    // Moving the lamp paints again (four times a second at most).
    box.x = 500;
    t += 300;
    view.update(opts);
    assert.equal(view.state().paints, 2);

    // By day the layer is hidden and nothing is read.
    t += 300;
    const day = view.update({ ...opts, hour: 12 });
    assert.equal(day.active, false);
    assert.equal(view.host.visible, false);
    delete globalThis.PIXI;
  });
});
