/**
 * Regression tests for #1414 (Bog Apartment hanging lanterns + foreground pod joining walls)
 * and Group Library night lighting (library_furniture_lamp + arched window moonlight).
 *
 * Run: node --test tests/bog-frames-and-library-lights-1414.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import vm from 'node:vm';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy(
  {
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=1f5b2a60');
const {
  BOG_APARTMENT,
  bogApartmentHoleForeground,
  BOG_APARTMENT_STYLES,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=d14db16c');
const { setBogApartment } = await import('../public/js/apartment.js?v=07f8cccc');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=e8053734');
const {
  enableHomeNight,
  homeNightAmbient,
  lightFor,
  liveLights,
} = await import('../public/js/home-night.js?v=9f1e9808');
const { isLampFurniture, isSwitchable, ownLightOf } = await import('../public/js/home-lights.js?v=080f451a');
const { LIBRARY_ROOM, libraryTsid } = await import('../public/js/group-hall-library.js?v=2a718258');
const { LIBRARY_WINDOW_LIGHT, hallLibraryFeature } = await import('../public/js/features/hall-library-feature.js?v=9e15a7cd');
const { setHallFeatures } = await import('../public/js/group-hall-lot.js?v=12bd1d08');

const ROOT = join(import.meta.dirname, '..');

after(() => {
  enableHomeNight(false);
  hallLibraryFeature._reset();
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function collectNodes(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collectNodes(c, out);
  return out;
}

function homeEngine() {
  const registered = [];
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    refreshHomeScene() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    data,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('#1414 (a): Bog Apartment hanging lanterns tuck cleanly into pod ceiling rims across all 3 layouts', () => {
  it('places all 4 sprite lanterns so their wire tops tuck ~4px inside room_frame4a ceiling rim and bulbY matches lantern.webp globe', () => {
    const expected = [
      { style: 'twin', id: 'right', podId: 'right', rimY: 179.1, y: 216, h: 82, bulbY: 240 },
      { style: 'stacked', id: 'upper', podId: 'upper', rimY: 43.7, y: 79, h: 78, bulbY: 102 },
      { style: 'stacked', id: 'lower', podId: 'lower', rimY: 340.4, y: 375, h: 78, bulbY: 398 },
      { style: 'grand', id: 'lowerLeft', podId: 'lowerLeft', rimY: 334.7, y: 369, h: 78, bulbY: 392 },
      { style: 'grand', id: 'upperRight', podId: 'upperRight', rimY: 47.7, y: 83, h: 78, bulbY: 106 },
    ];

    for (const exp of expected) {
      const spec = bogStyleSpec(exp.style);
      const lan = spec.lanterns.find((l) => l.id === exp.id);
      assert.ok(lan, `${exp.style}/${exp.id}: lantern spec exists`);
      assert.equal(lan.sprite, 'lantern');
      assert.equal(lan.y, exp.y, `${exp.style}/${exp.id}: y`);
      assert.equal(lan.h, exp.h, `${exp.style}/${exp.id}: h`);
      assert.equal(lan.bulbY, exp.bulbY, `${exp.style}/${exp.id}: bulbY`);

      const wireTop = lan.y - lan.h / 2;
      const tuckPx = exp.rimY - wireTop;
      assert.ok(tuckPx >= 3 && tuckPx <= 6, `${exp.style}/${exp.id}: wire top ${wireTop} tucks ${tuckPx.toFixed(1)}px inside ceiling rim ${exp.rimY}`);

      // Glass globe on lantern.webp (54x110) spans ~68%..86% from top (center ~78%).
      const bulbRatio = (lan.bulbY - wireTop) / lan.h;
      assert.ok(bulbRatio >= 0.74 && bulbRatio <= 0.82, `${exp.style}/${exp.id}: bulbY ratio ${bulbRatio.toFixed(3)} lands on glass globe`);

      // Verify rendered sprite bottom (anchorY = 1) and light box match spec coords.
      const eng = homeEngine();
      homesFeature.restore(
        {
          apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa', hall: 'Froughtful Villa' },
          apartment: { place: 'apartment', bogLayout: exp.style, starterKit: true },
        },
        eng,
      );
      const built = homesFeature.homeScene('interior', eng);
      const nodes = collectNodes(built.background);
      const spr = nodes.find((n) => n.label === `bog-lantern-${exp.id}`);
      const lightBox = nodes.find((n) => n.label === `bog-lantern-light-${exp.id}`);
      assert.ok(spr, `${exp.style}/${exp.id}: lantern sprite mounted`);
      assert.ok(lightBox, `${exp.style}/${exp.id}: lantern light box mounted`);
      assert.equal(spr.y, lan.y + lan.h / 2, `${exp.style}/${exp.id}: sprite bottom at l.y + l.h / 2`);
      assert.equal(lightBox.y, lan.bulbY - spec.y0, `${exp.style}/${exp.id}: light box aligned with bulbY`);
    }

    // #1896: no built-in light without a lantern to see, in any layout.
    for (const style of BOG_APARTMENT_STYLES) for (const l of bogStyleSpec(style).lanterns) assert.equal(l.sprite, 'lantern', `${style}/${l.id}`);
  });
});

describe('#1414 (b): Bog Apartment dark pod joining walls/frames render in foreground above avatars (owner & visitor)', () => {
  const cases = [
    { style: 'twin', lot: 101, fgFrames: ['bog-pod-frame-left', 'bog-pod-frame-right'], bgFrames: [], hasPorthole: false },
    { style: 'stacked', lot: 201, fgFrames: ['bog-pod-frame-upper', 'bog-pod-frame-lower'], bgFrames: [], hasPorthole: false },
    { style: 'grand', lot: 303, fgFrames: ['bog-pod-frame-upperLeft', 'bog-pod-frame-lowerLeft', 'bog-pod-frame-upperRight'], bgFrames: [], hasPorthole: false },
  ];

  for (const c of cases) {
    it(`${c.style}: mounts foreground pod frames at zIndex 0 under aprons (5) and covers (6) with no floating porthole and pointer pass-through for owner and visitor`, () => {
      // 1. Owner scene
      const ownerEng = homeEngine();
      homesFeature.restore(
        {
          apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: c.lot, label: `${c.lot} Froughtful Villa`, hall: 'Froughtful Villa' },
        },
        ownerEng,
      );
      const built = homesFeature.homeScene('interior', ownerEng);
      built.spawnTargets();
      built.enter();

      const bgFrames = collectNodes(built.background)
        .filter((n) => String(n.label || '').startsWith('bog-pod-frame-'))
        .map((n) => n.label);
      assert.deepEqual(bgFrames, c.bgFrames, `${c.style}: background has no pod frames (all mounted in foreground)`);

      const fg = ownerEng.entityLayer.children.find((n) => n.label === 'bog-ladder-hole-foreground');
      assert.ok(fg, `${c.style}: foreground overlay mounted in entityLayer`);
      assert.equal(fg.zIndex, 85, `${c.style}: fg zIndex=85 (above avatar 50, below front furniture 90)`);
      assert.equal(fg.eventMode, 'none', `${c.style}: fg eventMode='none'`);
      assert.equal(fg.interactiveChildren, false, `${c.style}: fg interactiveChildren=false`);

      const fgFrameNodes = fg.children.filter((n) => String(n.label || '').startsWith('bog-pod-frame-'));
      assert.deepEqual(fgFrameNodes.map((n) => n.label), c.fgFrames, `${c.style}: foreground pod frames`);
      for (const f of fgFrameNodes) assert.equal(f.zIndex, 0, `${c.style}/${f.label}: child zIndex=0`);

      const aprons = fg.children.filter((n) => String(n.label || '').startsWith('bog-ladder-hole-apron'));
      const covers = fg.children.filter((n) => String(n.label || '').startsWith('bog-ladder-hole-cover'));
      assert.ok(aprons.length >= 1 && covers.length >= 1);
      for (const a of aprons) assert.equal(a.zIndex, 5, `${c.style}/${a.label}: apron zIndex=5`);
      for (const k of covers) assert.equal(k.zIndex, 6, `${c.style}/${k.label}: cover zIndex=6`);
      const porthole = fg.children.find((n) => n.label === 'bog-porthole-frame');
      if (c.hasPorthole) {
        assert.ok(porthole, `${c.style}: porthole mounted`);
        assert.equal(porthole.zIndex, 7, `${c.style}: porthole zIndex=7`);
      } else {
        assert.equal(porthole, undefined);
      }

      // 2. Visitor scene parity
      const visEng = homeEngine();
      const visBuilt = visitorHomeScene(
        visEng,
        {
          owner: { id: 77, name: 'BogHost' },
          home: { owned: true, style: 'firebog' },
          homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { bogLayout: c.style, placed: [] } },
          key: true,
          insideApartment: true,
        },
        'apartment',
        { apartmentStreet: FROUGHTFUL_VILLA_TSID, lot: c.lot },
      );
      visBuilt.populate(visEng);

      const visBgFrames = collectNodes(visBuilt.background)
        .filter((n) => String(n.label || '').startsWith('bog-pod-frame-'))
        .map((n) => n.label);
      assert.deepEqual(visBgFrames, c.bgFrames, `${c.style} visitor: background pod frames match owner`);

      const visFg = visEng.entityLayer.children.find((n) => n.label === 'bog-ladder-hole-foreground');
      assert.ok(visFg, `${c.style} visitor: foreground overlay mounted`);
      assert.equal(visFg.zIndex, 85);
      assert.equal(visFg.eventMode, 'none');
      assert.equal(visFg.interactiveChildren, false);
      assert.deepEqual(
        visFg.children.filter((n) => String(n.label || '').startsWith('bog-pod-frame-')).map((n) => n.label),
        c.fgFrames,
        `${c.style} visitor: foreground pod frames match owner`,
      );
    });
  }

  it('direct bogApartmentHoleForeground() call sets eventMode none and interactiveChildren false', () => {
    const texDeps = {
      textureFromUrl: () => FakeTexture.EMPTY,
      decoUrl: (s) => `/assets/decos/groddle/${s}.webp`,
      isLoaded: () => true,
      onLoaded: () => {},
    };
    const fg = bogApartmentHoleForeground({ PIXI: testPixi }, texDeps, 'grand');
    assert.equal(fg.zIndex, 85);
    assert.equal(fg.eventMode, 'none');
    assert.equal(fg.interactiveChildren, false);
    assert.equal(fg.children.filter((n) => String(n.label || '').startsWith('bog-pod-frame-')).length, 3);
  });
});

describe('Group Library night lighting: library_furniture_lamp + arched window moonlight', () => {
  it('registers library_furniture_lamp in lightFor() (radius 245, warm golden glow) and home-lights.js switches', () => {
    const L = lightFor('library_furniture_lamp');
    assert.ok(L, 'library_furniture_lamp has night light');
    assert.equal(L.kind, 'lamp');
    assert.equal(L.frame, 'art');
    assert.equal(L.fx, 0.5);
    assert.equal(L.fy, 0.32);
    assert.equal(L.color, 0xffe59a);
    assert.equal(L.radius, 245);
    assert.ok(L.strength > 0 && L.halo > 0);

    const row = { classTsid: 'library_furniture_lamp' };
    assert.ok(ownLightOf(row), 'ownLightOf recognizes library_furniture_lamp');
    assert.equal(isSwitchable(row), true, 'library_furniture_lamp is dimmable/switchable');
    assert.equal(isLampFurniture(row), true, 'library_furniture_lamp counts as lamp furniture');
  });

  it('registers markHomeLight (kind window) on both arched windows in hall-library-feature and cleans up on clearRoom', () => {
    setHallFeatures(true);
    enableHomeNight(true);
    const house = new Display();
    house.addChild(new Display(), new Display());
    const background = new Display();
    background.addChild(house);

    const eng = {
      mode: 'multiplayer',
      streetTsid: libraryTsid('697'),
      PIXI: testPixi,
      entityLayer: new Display(),
      setData() {},
      register: (t) => t,
      unregister() {},
      query: () => null,
    };

    hallLibraryFeature.hallLibraryShown({ job: '697', group: 1, name: 'Test Hall', groundY: 620, width: 1500, background }, eng);

    assert.equal(house.children[0].label, 'hall-library-sky', 'sky stays at child index 0 behind the wall');
    const winLights = house.children.filter((c) => String(c.label || '').startsWith('hall-library-window-light-'));
    assert.equal(winLights.length, LIBRARY_ROOM.windows.length, 'mounts one light per arched window');
    for (let i = 0; i < LIBRARY_ROOM.windows.length; i += 1) {
      const [x, y] = LIBRARY_ROOM.windows[i].glass;
      const box = winLights[i];
      assert.equal(box.x, x);
      assert.equal(box.y, y);
      assert.equal(box.eventMode, 'none');
      assert.ok(box.homeLight, `window ${i} registered with markHomeLight`);
      assert.equal(box.homeLight.kind, 'window');
      assert.equal(box.homeLight.color, LIBRARY_WINDOW_LIGHT.color);
      assert.equal(box.homeLight.halo, 0);
      assert.ok(liveLights().includes(box), `window ${i} present in liveLights()`);
    }

    // Leaving the room destroys both window lights and prunes them from liveLights().
    hallLibraryFeature.onStreetClear(eng);
    for (const box of winLights) {
      assert.equal(box.destroyed, true);
      assert.equal(liveLights().includes(box), false);
    }
    enableHomeNight(false);
  });

  it('on vendored Pixi v8, a 1500px Library at night gets moonlight through both arched windows plus warm glow from library_furniture_lamp', async () => {
    const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
    g.window = g;
    g.self = g;
    g.globalThis = g;
    vm.createContext(g);
    vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
    const PIXI = g.PIXI;

    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = PIXI;
    try {
      const { createHomeNightView, enableHomeNight: en, markHomeLight } = await import('../public/js/home-night.js?fresh=lib1414');
      en(true);

      const world = new PIXI.Container();
      const bg = new PIXI.Container();
      const entities = new PIXI.Container();
      const fx = new PIXI.Container();
      world.addChild(bg, entities, fx);

      // Register both arched Library windows using the exact same LIBRARY_ROOM.windows geometry & LIBRARY_WINDOW_LIGHT spec.
      for (const [i, win] of LIBRARY_ROOM.windows.entries()) {
        const [x, y, w, h] = win.glass;
        const box = new PIXI.Container();
        box.label = `hall-library-window-light-${i}`;
        box.x = x;
        box.y = y;
        const pane = new PIXI.Graphics();
        pane.rect(0, 0, w, h).fill({ color: LIBRARY_WINDOW_LIGHT.color, alpha: 0.001 });
        box.addChild(pane);
        bg.addChild(box);
        assert.ok(markHomeLight(PIXI, box, pane, 'hall_library_window', '', { level: 1, light: LIBRARY_WINDOW_LIGHT }));
      }

      // Register starter Reading Lamp (library_furniture_lamp) on the right side (x = 1150, floor y = 555).
      const lampBox = new PIXI.Container();
      const lampSpr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 75, height: 99 }) }));
      lampSpr.anchor.set(0.5, 1);
      lampBox.addChild(lampSpr);
      lampBox.x = 1150;
      lampBox.y = 555;
      entities.addChild(lampBox);
      assert.ok(markHomeLight(PIXI, lampBox, lampSpr, 'library_furniture_lamp', ''));

      // Pixel-capturing fake 2D canvas (mirrors tests/home-night.test.js)
      const parse = (s) => {
        const n = String(s).match(/[\d.]+/g).map(Number);
        return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1];
      };
      const gradAt = (gr, x, y) => {
        const d = Math.hypot(x - gr.x, y - gr.y) / gr.r;
        if (d >= 1) return [0, 0, 0, 0];
        let a = gr.stops[0];
        let b = gr.stops[gr.stops.length - 1];
        for (let i = 1; i < gr.stops.length; i += 1) {
          if (d <= gr.stops[i][0]) { a = gr.stops[i - 1]; b = gr.stops[i]; break; }
        }
        const k = (d - a[0]) / Math.max(1e-6, b[0] - a[0]);
        const ca = parse(a[1]);
        const cb = parse(b[1]);
        return ca.map((v, idx) => v + (cb[idx] - v) * k);
      };
      const canvases = [];
      const doc = {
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
                  for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j += 1) {
                    for (let i = Math.max(0, Math.floor(x)); i < Math.min(c.width, Math.ceil(x + w)); i += 1) {
                      const col = typeof f === 'string' ? parse(f) : gradAt(f, i + 0.5, j + 0.5);
                      for (let k = 0; k < 3; k += 1) {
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

      const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
      const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => 0, makeTexture });
      const st = view.update({
        active: true,
        hour: 23.5,
        bounds: { l: 0, r: 1500, t: 0, b: 663 },
        avatars: [{ x: 300, y: 555 }],
        textRoots: [entities],
      });

      assert.equal(st.active, true);
      assert.equal(st.lights, 3, '2 arched windows + 1 starter library_furniture_lamp');
      const halos = view.host.children.find((c) => c.label === 'home-night-halos');
      assert.equal(halos.children.length, 1, 'only the Reading Lamp gets an additive halo (windows have halo: 0)');

      const dark = view.host.children.find((c) => c.label === 'home-night-dark');
      const c = canvases.find((x) => x.px && x.width > 100);
      const scale = view.state().scale;
      const rgbAt = (wx, wy) => {
        const i = Math.floor((wx - dark.x) / scale);
        const j = Math.floor((wy - dark.y) / scale);
        const o = (j * c.width + i) * 3;
        return [c.px[o], c.px[o + 1], c.px[o + 2]];
      };
      const luma = ([r, gr, b]) => 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      const ambient = homeNightAmbient(23.5);

      // Left arched window (x = 588) illuminates left/mid bays with cool moonlight!
      const underLeftWin = rgbAt(588, 450);
      const midLeftWin = rgbAt(468, 450); // 120px out in the moonlight pool (below 255 ceiling)
      const farLeftCorner = rgbAt(60, 260);
      assert.ok(luma(underLeftWin) > luma(farLeftCorner) + 45, `left arched window brightens room (${luma(underLeftWin).toFixed(0)} vs corner ${luma(farLeftCorner).toFixed(0)})`);
      assert.ok(underLeftWin[2] > underLeftWin[0], 'window moonlight center is cool blue');
      assert.ok(midLeftWin[2] - ambient[2] > midLeftWin[0] - ambient[0], 'window moonlight adds cool blue over ambient');

      // Right Reading Lamp (x = 1150) illuminates reading area with warm golden light!
      const nearLamp = rgbAt(1150, 488);
      const midLamp = rgbAt(1260, 488); // 110px out in the lamp pool
      assert.ok(luma(nearLamp) > luma(farLeftCorner) + 80, `Reading Lamp brightens reading corner (${luma(nearLamp).toFixed(0)} vs corner ${luma(farLeftCorner).toFixed(0)})`);
      assert.ok(midLamp[0] - ambient[0] > midLamp[2] - ambient[2], 'Reading Lamp adds warm golden light');
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });
});
