/**
 * SKY ORB (Austin 2026-12-12: "include ... the sun/moon in the next release"): a sun by day and a moon by night crossing
 * an outdoor street's sky with the clock, on for everyone, solo and online. Pins: on by default; Settings' "Sun and
 * moon in the sky" and, in solo only, `?skyorb=0` turn it off (no layer, nothing drawn); the QA flags are ignored
 * online; the home street, a house's back yard and a neighbour's street have it, a house's rooms do not; a frame between asks
 * makes no garbage; it shows only outdoors under a clock-following sky (the snow's indoorReason, the sky
 * clock's ownSkyReason, a street's own painted sun or moon); its place follows the game hour (rises left at dawn,
 * highest near midday, sets right at dusk, the moon by night) and fades at the horizon; `skyorbtime` pins the hour.
 * Run: node --test tests/sky-orb.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MOON_HOURS,
  ORB_ARC,
  SUN_HOURS,
  moonPhaseForDay,
  orbArtFor,
  ORB_FLOOR,
  orbFloorLift,
  orbFloorStep,
  orbInSky,
  ORB_DEPTH,
  ORB_SPAN,
  sceneOrbDepth,
  orbDepthFor,
  skyOrbDepth,
  orbProgress,
  pinnedClock,
  skyOrbHour,
  skyOrbOptions,
  skyOrbReason,
  skyOrbsAt,
  streetOwnOrb,
  streetSkyHorizon,
  lookOwnOrb,
  OWN_ORB_DECOS,
  ORB_SKY_H,
  ORB_TOP,
} from '../public/js/sky-orb.js?v=f8a85fad';
import { EXTERIOR_STYLES, INTERIOR_STYLES } from '../public/js/home-styles-data.js?v=3059a358';
import { yardLook } from '../public/js/home-styles.js?v=b142872e';
import { SCENE_STYLES } from '../public/js/features/neighbour-scene.js?v=1f422c8c';
import { indoorReason } from '../public/js/indoors.js?v=19beca04';
import { skyFollowsClock } from '../public/js/sky-clock.js?v=1cff67cf';
import { SKY_ORB_LABEL, createSkyOrbSetting, parseSkyOrb } from '../public/js/sky-orb-setting.js?v=85bf37d6';
import { clockSkyView, farOrbLayer, homeSkyHorizon } from '../public/js/sky-clock-view.js?v=d63a2d34';
import { parallaxLayerOffset, skyGradientLayerIndex } from '../public/js/street-render.js?v=5645d70c';
import {
  CLEAR_SUN_ATMOSPHERE,
  HUB_SUN_ATMOSPHERE,
  resetSkyOrbRun,
  skyOrbFeature,
  skyOrbRun,
  sunAtmosphereForHub,
} from '../public/js/features/sky-orb-feature.js?v=cd9e679e';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const params = (q) => {
  const p = new URLSearchParams(q);
  return (k) => p.get(k);
};
const sun = (h) => skyOrbsAt(h).find((b) => b.body === 'sun') || null;
const moon = (h) => skyOrbsAt(h).find((b) => b.body === 'moon') || null;

/** Where the preview stands on a street: the reason it is hidden, or null when it shows. */
const reasonOn = (s, q = '') => skyOrbReason({
  options: skyOrbOptions(params(q)),
  followsClock: skyFollowsClock(s),
  indoor: indoorReason({ street: s }),
  ownOrb: streetOwnOrb(s),
  layer: true,
});

/** A fake engine for the feature: `q` the page's query, `mode` solo or multiplayer, `sky` what engine.skyOrbSky says. */
function fakeEngine({ q = '', mode = 'solo', sky = null, indoor = null } = {}) {
  const data = {};
  let asked = 0;
  const engine = {
    started: true,
    mode,
    param: params(q),
    skyOrbSky: () => { asked++; return sky || {}; },
    indoorReason: () => indoor,
    street: { tsid: 'X', layers: [] },
    setData: (k, v) => { data[k] = v; },
  };
  return { engine, data, asked: () => asked };
}

/** A stand-in for Pixi: containers, sprites and graphics that only hold what the feature sets. */
function fakePixi() {
  class Node {
    constructor() { this.children = []; this.scale = { set() {} }; this.anchor = { set() {} }; this.visible = true; this.alpha = 1; this.x = 0; this.y = 0; }
    addChild(...c) { this.children.push(...c); return c[0]; }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Node { circle() { return this; } fill() { return this; } rect() { return this; } poly() { return this; } }
  class Sprite extends Node { constructor(t) { super(); this.texture = t || { width: 100, height: 100 }; } }
  return { Container: Node, Sprite, Graphics, Texture: { from: () => ({ width: 100, height: 100 }) } };
}

describe('sky orb: on by default, the setting and ?skyorb=0 turn it off', () => {
  afterEach(() => resetSkyOrbRun());

  it('no flag gives the look everyone sees; ?skyorb=0 (solo) or the setting off gives none', () => {
    const look = { style: 'classic', size: 'm', phase: null, hour: null, panel: false, depth: ORB_DEPTH };
    assert.deepEqual(skyOrbOptions(params('')), look);
    assert.deepEqual(skyOrbOptions(params('skyorb=')), look);
    assert.equal(skyOrbOptions(params('skyorb=0')), null);
    assert.equal(skyOrbOptions(params('skyorb=off')), null);
    assert.equal(skyOrbOptions(params(''), { setting: false }), null);
    // QA: ?skyorb=1 shows it in solo whatever the setting says.
    assert.deepEqual(skyOrbOptions(params('skyorb=1'), { setting: false }), look);
    assert.equal(reasonOn(street('GCR10NQRPKJ16H6'), 'skyorb=0'), 'off');
    assert.equal(reasonOn(street('GCR10NQRPKJ16H6')), null);
  });

  it('each QA variant reads in solo; online every flag is ignored', () => {
    const q = 'skyorb=1&skyorbstyle=minimal&skyorbsize=l&skyorbmoon=crescent&skyorbtime=19.5&skyorbpanel=1&skyorbdepth=layer';
    assert.deepEqual(skyOrbOptions(params(q)), { style: 'minimal', size: 'l', phase: 'crescent', hour: 19.5, panel: true, depth: 'layer' });
    assert.deepEqual(skyOrbOptions(params('skyorb=1&skyorbstyle=neon&skyorbsize=xl&skyorbmoon=gibbous&skyorbtime=noon')), { style: 'classic', size: 'm', phase: null, hour: null, panel: false, depth: ORB_DEPTH });
    // Online: the defaults, never a pinned hour; ?skyorb=0 does not turn it off there, the setting does.
    assert.deepEqual(skyOrbOptions(params(q), { qa: false }), { style: 'classic', size: 'm', phase: null, hour: null, panel: false, depth: ORB_DEPTH });
    assert.deepEqual(skyOrbOptions(params('skyorb=0'), { qa: false })?.style, 'classic');
    assert.equal(skyOrbOptions(params('skyorb=1'), { qa: false, setting: false }), null);
  });

  it('the setting: "Sun and moon in the sky", on unless stored off, on this device only', () => {
    assert.equal(SKY_ORB_LABEL, 'Sun and moon in the sky');
    assert.equal(parseSkyOrb(null), true);
    assert.equal(parseSkyOrb('off'), false);
    const mem = new Map();
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
    const a = createSkyOrbSetting({ win: null, storage });
    assert.equal(a.get(), true);
    let told = null;
    a.onChange((on) => { told = on; });
    a.set(false);
    assert.equal(told, false);
    assert.equal(mem.get('groddle.skyOrb'), 'off');
    assert.equal(createSkyOrbSetting({ win: null, storage }).get(), false);
  });

  it('Settings (Modern) and Preferences (Classic) both carry the switch', () => {
    const modern = readFileSync(join(root, 'public/js/ui/settings-window.js'), 'utf8');
    assert.match(modern, /switchInput\(doc, 'settings-sky-orb', SKY_ORB_LABEL, opts\.skyOrb \|\| skyOrbSetting\)/);
    assert.match(modern, /skyOrbControl: 'settings'/);
    const classic = readFileSync(join(root, 'public/js/classic/classic-prefs.js'), 'utf8');
    assert.match(classic, /'data-sky-orb-control': 'prefs'/);
    assert.match(classic, /setSkyOrb\(parts\.skyOrb\.checked\)/);
    assert.match(classic, /onSkyOrbChange\(sync\)/);
  });

  it('turned off, the feature asks for no sky, makes no layer and draws nothing', () => {
    const { engine, data, asked } = fakeEngine({ q: 'skyorb=0' });
    for (let i = 0; i < 5; i++) skyOrbFeature.onTick(16, 0, engine);
    assert.equal(asked(), 0);
    assert.equal(skyOrbRun().bodies, null);
    assert.equal(skyOrbRun().reason, 'off');
    assert.equal(data.skyOrb, 'off');
    assert.equal(data.skyOrbBodies, '');
  });

  it('on by default it draws the sun at noon; online the QA flags are ignored (no ?skyorb=0, no pinned hour)', () => {
    const layer = Object.assign(new (fakePixi().Container)(), { viewW: 1000, viewH: 600, camX: 0, streetW: 1000, layerW: 0, layerH: 0 });
    // The minimal look (discs of ours) keeps the textures module out of this test.
    const solo = fakeEngine({ q: 'skyorbstyle=minimal', sky: { hour: 13, followsClock: true, layer } });
    solo.engine.PIXI = fakePixi();
    skyOrbFeature.onTick(16, 0, solo.engine);
    assert.equal(solo.data.skyOrb, 'on');
    assert.match(solo.data.skyOrbBodies, /^sun@/);
    assert.equal(layer.children.length, 2, 'two bodies, built once');
    resetSkyOrbRun();
    // Online: a sky with its own light, so nothing is built; the options it read are the defaults.
    const online = fakeEngine({ mode: 'multiplayer', q: 'skyorb=0&skyorbtime=0&skyorbstyle=minimal', sky: { hour: 13, followsClock: false, layer } });
    skyOrbFeature.onTick(16, 0, online.engine);
    assert.equal(online.data.skyOrb, 'the sky keeps its own light');
    assert.deepEqual(skyOrbRun().options, { style: 'classic', size: 'm', phase: null, hour: null, panel: false, depth: ORB_DEPTH });
  });

  it('a frame between asks only moves the bodies with the camera, into kept objects (no garbage)', () => {
    const layer = Object.assign(new (fakePixi().Container)(), { viewW: 1000, viewH: 600, camX: 0, streetW: 3000, layerX: 0, layerW: 2600, layerH: 0, horizonY: 560, skyBandH: ORB_SKY_H });
    const { engine } = fakeEngine({ q: 'skyorbstyle=minimal', sky: { hour: 13, followsClock: true, layer } });
    engine.PIXI = fakePixi();
    skyOrbFeature.onTick(16, 0, engine);
    const run = skyOrbRun();
    const shown = run.shown;
    const out = run.out.sun;
    const x0 = run.bodies.sun.x;
    layer.camX = 500;
    layer.layerX = -400;
    skyOrbFeature.onTick(16, 0, engine);
    assert.equal(run.shown, shown, 'the QA list is not rebuilt each frame');
    assert.equal(run.out.sun, out);
    assert.equal(run.bodies.sun.x, x0 - Math.round(500 * ORB_DEPTH), 'walking 500 px drifts by ORB_DEPTH');
  });

  it('the Settings switch turned off hides it on the next frame', () => {
    const src = readFileSync(join(root, 'public/js/features/sky-orb-feature.js'), 'utf8');
    assert.match(src, /onSkyOrbChange\(\(\) => \{ run\.askedAt = -Infinity; \}\)/);
    assert.match(src, /skyOrbOptions\(\(k\) => engine\.param\?\.\(k\) \?\? null, \{ setting: skyOrbOn\(\), qa: engine\.mode !== 'multiplayer' \}\)/);
  });

  it('the street view makes its layer only when asked (street-render.js skyOrbLayer)', () => {
    const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(src, /root\.skyOrbLayer = \(\) => \{/);
    assert.equal((src.match(/new PIXI\.Container\(\);\n\s+skyOrbs\.label/g) || []).length, 1, 'made in skyOrbLayer alone');
  });
});

describe('sky orb: only outdoors under a sky that follows the clock', () => {
  afterEach(() => resetSkyOrbRun());

  it('shows on open outdoor streets', () => {
    for (const tsid of ['GA512SK50J52F8M', 'GCR10NQRPKJ16H6', 'GDO2NCNJUR038S7', 'GCR10K3BPJK1U6F', 'GHF583RFVLD3IUE']) {
      assert.equal(reasonOn(street(tsid)), null, tsid);
    }
  });

  it('hides in a cave, a quest room, a dark painted sky, under water and in a house', () => {
    assert.match(reasonOn(street('GCR1664750O1D23')), /^indoors: a cave/); // Twickenrill Grotto: a bright sky, a cave's name
    assert.match(reasonOn(street('GIFH2AKJ5I735SV')), /^indoors: /); // Winter Walk: hub 61, quest rooms
    assert.notEqual(reasonOn(street('GHFHNQ3RFUC3JMI')), null); // Moonlit Grove: painted at night, its own moon
    assert.match(reasonOn({ tsid: 'X', hubId: '86', gradient: { top: 'a0d0ff', bottom: 'ffffff' }, isHouse: true }), /^indoors: a house/);
    assert.match(reasonOn({ tsid: 'X', hubId: '86', gradient: { top: 'a0d0ff', bottom: 'ffffff' }, physics: { setting: { jetpack: true } } }), /^indoors: under water/);
  });

  it('the home street, the back yard and a neighbour\'s street have it; a house\'s room, a treehouse room and an apartment do not', () => {
    const sky = { top: 'a0d0ff', bottom: 'ffffff' };
    assert.equal(reasonOn({ tsid: 'RH_HOME_EXT', hubId: 'home', homePlace: 'street', gradient: sky }), null);
    assert.equal(reasonOn({ tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard', gradient: sky }), null);
    for (const homePlace of ['room']) {
      assert.match(reasonOn({ tsid: 'RH_HOME_IN', hubId: 'home', homePlace, gradient: sky }), /^indoors: /, homePlace);
    }
    assert.match(skyOrbReason({ options: skyOrbOptions(params('')), followsClock: true, indoor: indoorReason({ street: { tsid: 'MPH_12_APT', hubId: 'home' } }), layer: true }), /^indoors: /);
    // Which home backgrounds offer a layer: the home street's root, the house scene's back yard (Austin 2026-12-13:
    // "back yards get the sun and moon too") and a neighbour's street; never a Tower floor, the apartment or the treehouse.
    const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.equal((homes.match(/root\.skyOrbLayer = land\.skyOrbLayer;/g) || []).length, 2, 'the home street and the back yard');
    const streetRoot = homes.slice(homes.indexOf('function streetBackground('));
    assert.match(streetRoot.slice(0, streetRoot.indexOf('\n}\n')), /root\.skyOrbLayer = land\.skyOrbLayer;/);
    const houseRoot = homes.slice(homes.indexOf('function interiorBackground('));
    const yardPart = houseRoot.slice(houseRoot.indexOf('if (opts.yard) {'), houseRoot.indexOf("root.homePlace = opts.yard ? 'yard' : 'room';"));
    assert.match(yardPart, /root\.skyOrbLayer = land\.skyOrbLayer;/, 'only with the yard: a Tower floor has none');
    assert.equal((homes.match(/root\.skyOrbLayer = clockSky\.skyOrbLayer;/g) || []).length, 0, 'the apartment and the treehouse draw no parallax');
    const neighbour = readFileSync(join(root, 'public/js/features/neighbour-scene.js'), 'utf8');
    assert.match(neighbour, /root\.skyOrbLayer = clockSky\.skyOrbLayer;/);
    // clockSkyView's layer: over the stars, pinned to the view, with the location view's height and the street's width.
    const parent = new (fakePixi().Container)();
    const view = clockSkyView(fakePixi(), parent, { streetW: 2400, horizonY: 0 });
    const layer = view.skyOrbLayer();
    assert.equal(view.skyOrbLayer(), layer, 'made once');
    assert.equal(layer.zIndex, -99.4);
    view.place(300, 40, 1000, 700, 600);
    assert.deepEqual([layer.x, layer.y, layer.viewW, layer.viewH, layer.camX, layer.streetW, layer.layerW], [300, 40, 1000, 600, 300, 2400, 0]);
    const at = orbInSky({ x: 0.5, y: 0.3 }, { vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW });
    assert.ok(at.x > 0 && at.x < 1000 && Math.abs(at.y - 180) < 1e-9, JSON.stringify(at));
    // A home landscape: static world-Y horizon (independent of camY), never scaled by horizonY - camY (#1402).
    const home = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 2400, horizonY: 700 });
    const hl = home.skyOrbLayer();
    home.place(0, 300, 1280, 800, 800);
    assert.equal(hl.viewH, 800);
    assert.equal(hl.horizonY, homeSkyHorizon(700));
    assert.equal(hl.layerY, -300);
    const wy0 = hl.y + orbInSky({ x: 0.5, y: 0.22 }, { layerY: hl.layerY, horizonY: hl.horizonY, skyBandH: hl.skyBandH, vpW: hl.viewW, vpH: hl.viewH }).y;
    home.place(0, 150, 1280, 800, 800);
    assert.equal(hl.layerY, -150);
    const wy1 = hl.y + orbInSky({ x: 0.5, y: 0.22 }, { layerY: hl.layerY, horizonY: hl.horizonY, skyBandH: hl.skyBandH, vpW: hl.viewW, vpH: hl.viewH }).y;
    assert.ok(Math.abs(wy1 - wy0) < 1e-9, 'jumping (camY changing by -150 px) changes world Y by 0 px');
  });

  it('a place with its own light keeps it (ownLight: quest rooms, Giants\' memories)', () => {
    assert.equal(reasonOn({ tsid: 'X', hubId: '86', gradient: { top: 'a0d0ff', bottom: 'ffffff' }, ownLight: true }), 'the sky keeps its own light');
  });

  it('a street that paints its own sun or moon keeps it, and no second one comes', () => {
    assert.equal(streetOwnOrb(street('GHF6E6PK0UC34J5')), 'moon'); // Sliding Skimmers (Drifa)
    assert.equal(streetOwnOrb(street('GA93VBH3H3D38HF')), 'sun_horizon_lines_01a_newxp'); // Gentle Island Exit
    assert.equal(streetOwnOrb(street('GCR10NQRPKJ16H6')), null);
    assert.match(skyOrbReason({ options: skyOrbOptions(params('skyorb=1')), followsClock: true, ownOrb: 'moon', layer: true }), /paints its own/);
  });

  it('every sun, moon or planet Tiny Speck painted on a street or a home landscape is one the rule knows (Austin 2026-12-13: a double moon)', () => {
    // Any deco named like a sky body, on any street file or home style, must be in OWN_ORB_DECOS: a new name here
    // would draw a second moon beside the painted one. The contact sheets of every back-layer deco on a clock-sky
    // street (lane doublemoon) found no sun or moon painted into a bigger picture, so the names are the whole list.
    const SKY_BODY = /moon|sun(?!flower)|planet|lunar|crescent/i;
    const dir = join(root, 'public/assets/streets');
    const painted = new Map();
    for (const f of readdirSync(dir).filter((n) => /^G\w+\.json$/.test(n))) {
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      for (const layer of s.layers || []) for (const d of layer.decos || []) {
        if (SKY_BODY.test(d.sprite || '')) {
          assert.ok(OWN_ORB_DECOS.includes(d.sprite), `${f} ${d.sprite}`);
          painted.set(f.slice(0, -5), streetOwnOrb(s));
        }
      }
    }
    assert.equal(painted.size, 30, [...painted.keys()].join(' '));
    for (const [tsid, own] of painted) assert.ok(own, tsid);
    const styled = [];
    for (const style of [...EXTERIOR_STYLES, ...Object.values(SCENE_STYLES).map((look) => ({ key: 'scene', look }))]) {
      for (const layer of style.look?.layers || []) for (const item of layer.items || []) {
        for (const piece of [item, ...(item.alts || [])]) {
          const name = String(piece.s).replace(/\.svg$/, '');
          if (SKY_BODY.test(name)) assert.ok(OWN_ORB_DECOS.includes(name), `${style.key} ${name}`);
        }
      }
      if (lookOwnOrb(style.look)) styled.push(`${style.key}:${lookOwnOrb(style.look)}`);
    }
    // Takia Taken, Midnight Glow, Whimsical Way (the crescent `moon`) and Toxic Moon (moon_asset_plain.svg).
    assert.deepEqual(styled, ['uralia_2_high:moon', 'uralia_2a_high:moon', 'uralia_3_high:moon', '_moon_high:moon_asset_plain']);
  });

  it('a home street whose landscape paints a moon keeps it: no sun or moon of ours, day or night', () => {
    const takia = EXTERIOR_STYLES.find((s) => s.key === 'uralia_2_high');
    const homeStreet = { tsid: 'RH_HOME_EXT', hubId: 'home', homePlace: 'street', gradient: { top: '8cceb2', bottom: 'd6f0ee' }, ownOrb: lookOwnOrb(takia.look) };
    assert.equal(streetOwnOrb(homeStreet), 'moon');
    assert.match(reasonOn(homeStreet), /paints its own \(moon\)/);
    assert.equal(reasonOn({ ...homeStreet, ownOrb: null }), null, 'a landscape with none has ours');
    // game.js hands the landscape's ownOrb to the street the feature reads, and the home landscapes report it.
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /ownStars: sky\?\.ownStars === true, ownOrb: sky\?\.ownOrb \|\| null \}/);
    const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(homes, /ownStars: Boolean\(style\.stars\), ownOrb: lookOwnOrb\(style\) \}/);
    // The feature: a painted moon on the street, at noon and at midnight, draws neither body.
    for (const hour of [12, 0]) {
      const data = {};
      const PIXI = fakePixi();
      const layer = new PIXI.Container();
      Object.assign(layer, { viewW: 1352, viewH: 741, layerW: 5160, layerH: 1000 });
      const engine = {
        started: true,
        PIXI,
        param: params(''),
        skyOrbSky: () => ({ hour, followsClock: true, layer }),
        skyOrbLayer: () => layer,
        indoorReason: () => null,
        street: street('GUV174V0QUB3JT4'), // Ambu Jal (Firozi): the `moon` deco in its sky layer
        setData: (k, v) => { data[k] = v; },
      };
      skyOrbFeature.onTick(16, 0, engine);
      assert.equal(data.skyOrb, 'the street paints its own (moon)', `hour ${hour}`);
      assert.equal(data.skyOrbBodies, '');
      assert.ok(!skyOrbRun().bodies || (!skyOrbRun().bodies.sun.visible && !skyOrbRun().bodies.moon.visible));
      resetSkyOrbRun();
    }
  });

  it('the feature hides it where the place says indoors, before drawing anything', () => {
    const data = {};
    const engine = {
      started: true,
      param: params(''),
      skyOrbSky: () => ({ hour: 12, followsClock: true, layer: {} }),
      indoorReason: () => 'a cave',
      street: { tsid: 'X', layers: [] },
      setData: (k, v) => { data[k] = v; },
    };
    skyOrbFeature.onTick(16, 0, engine);
    assert.equal(skyOrbRun().bodies, null);
    assert.equal(data.skyOrb, 'indoors: a cave');
    assert.equal(data.skyOrbBodies, '');
  });
});

describe('sky orb: its place follows the clock', () => {
  it('the sun is up by day and down at midnight; the moon the other way', () => {
    assert.ok(sun(12));
    assert.equal(moon(12), null);
    assert.equal(sun(0), null);
    assert.ok(moon(0));
    assert.equal(orbProgress(SUN_HOURS.rise, SUN_HOURS), 0);
    assert.equal(orbProgress(SUN_HOURS.set, SUN_HOURS), 1);
    assert.equal(orbProgress(MOON_HOURS.set, MOON_HOURS), 1);
    // The twilight overlap: both low and faint.
    const both = skyOrbsAt(20);
    assert.deepEqual(both.map((b) => b.body).sort(), ['moon', 'sun']);
    for (const b of both) assert.ok(b.alpha < 0.6, `${b.body} faint in the overlap`);
  });

  it('it rises on the left, crosses, and sets on the right, highest near the middle of its time', () => {
    const hours = [6, 8, 10, 13, 16, 18, 20];
    const xs = hours.map((h) => sun(h).x);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1], `x grows from ${hours[i - 1]} to ${hours[i]}`);
    const mid = (SUN_HOURS.rise + SUN_HOURS.set) / 2;
    assert.ok(Math.abs(sun(mid).y - ORB_ARC.peak) < 1e-9, 'highest (smallest y) at the middle');
    assert.ok(sun(7).y > sun(10).y && sun(19).y > sun(16).y, 'lower near dawn and dusk');
    assert.ok(moon(1).x > moon(22).x, 'the moon crosses the same way');
  });

  it('it fades at the horizon and is whole high up; the low sun is warm', () => {
    assert.equal(sun(SUN_HOURS.rise + 0.01).alpha < 0.05, true);
    assert.equal(sun(12).alpha, 1);
    assert.ok(sun(6).warm > 0.5);
    assert.equal(sun(12).warm, 0);
    assert.equal(moon(1).warm, 0);
  });

  it('skyorbtime pins the hour the sky shows in solo only (game.js dametimeDisplayNow)', () => {
    assert.equal(skyOrbHour('6.5'), 6.5);
    assert.equal(skyOrbHour('24'), 0);
    assert.equal(skyOrbHour('25'), null);
    assert.equal(skyOrbHour('-1'), null);
    assert.deepEqual(pinnedClock(19.75), { hour: 19, minute: 45 });
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /const orbHour = GAME_MODE === 'multiplayer' \? null : skyOrbHour\(searchParams\(\)\.get\('skyorbtime'\)\);\n\s+if \(orbHour !== null\)/);
  });

  it('?skyorbdepth=layer still rides the farthest painted layer for QA, without clamping Y to camY', () => {
    // Yokel Yarn 4: a 6000 x 1000 street, its sky layer 5160 x 1000, seen through a 1000 x 600 view.
    const layer = { w: 5160, h: 1000 };
    const street = { w: 6000, h: 1000 };
    const vp = { w: 1000, h: 600 };
    // The layer's slide (street-render.js parallaxLayerOffset): its left edge in view px for a camera at camX, camY.
    const layerAt = (camX, camY) => ({
      layerX: -(camX / (street.w - vp.w)) * (layer.w - vp.w),
      layerY: (camY / (street.h - vp.h)) * (vp.h - layer.h),
    });
    const noon = sun((SUN_HOURS.rise + SUN_HOURS.set) / 2);
    const place = (camX, camY) => orbInSky(noon, { ...layerAt(camX, camY), layerW: layer.w, layerH: layer.h, vpW: vp.w, vpH: vp.h, depth: 'layer' });
    // Walking 500 px right moves it left by the layer's own parallax, (5160 - 1000) / (6000 - 1000) of the walk.
    const k = (layer.w - vp.w) / (street.w - vp.w);
    const a = place(2000, 400);
    const b = place(2500, 400);
    assert.ok(Math.abs(b.x - a.x + 500 * k) < 1e-9, `${a.x} -> ${b.x}`);
    assert.ok(k > 0.5, 'far more than the old fiftieth');
    // The camera going up 100 px moves it down with the layer (never clamped against ORB_TOP * vpH).
    const low = sun(8.5);
    const placeLow = (camX, camY) => orbInSky(low, { ...layerAt(camX, camY), layerW: layer.w, layerH: layer.h, vpW: vp.w, vpH: vp.h, depth: 'layer' });
    const c = placeLow(2000, 300);
    assert.ok(Math.abs(c.y - placeLow(2000, 400).y - 100 * ((layer.h - vp.h) / (street.h - vp.h))) < 1e-9);
    // Over its day with depth='layer' it crosses the layer from east to west.
    const morning = orbInSky(sun(7), { ...layerAt(0, 400), layerW: layer.w, layerH: layer.h, vpW: vp.w, vpH: vp.h, depth: 'layer' });
    const evening = orbInSky(sun(19.5), { ...layerAt(0, 400), layerW: layer.w, layerH: layer.h, vpW: vp.w, vpH: vp.h, depth: 'layer' });
    assert.ok(morning.x > 0 && morning.x < vp.w, 'the morning sun over the street\'s east (left) end');
    assert.ok(evening.x > vp.w, 'the evening sun out of view from the east end');
    // No layer and no horizon: the view itself.
    assert.deepEqual(orbInSky({ x: 0.5, y: 0.25 }, { vpW: 800, vpH: 400 }), { x: 400, y: 100 });
    // Never clamped against ORB_TOP * vpH (which dragged the orb with camY on jumps, #1402).
    const highView = orbInSky({ x: 0.5, y: 0.22 }, { layerY: -900, layerH: 1000, layerW: 1000, vpW: 400, vpH: 900, depth: 'layer' });
    assert.ok(highView.y < ORB_TOP * 900, 'unclamped so camY cannot drag it vertically');
  });

  it('default horizontal drift is one gentle celestial pace (ORB_DEPTH = 0.28) on public streets; home landscapes set their own since #1627 (#1265, #1402)', () => {
    const street = { w: 6000 };
    const vp = { w: 400, h: 700 };
    const opts = (camX) => ({ vpW: vp.w, vpH: vp.h, camX, streetW: street.w, depth: ORB_DEPTH });
    const at = { x: 0.3, y: 0.4 };
    const mid = (street.w - vp.w) / 2;
    assert.equal(orbInSky(at, opts(mid)).x, 0.3 * vp.w);
    const walked = orbInSky(at, opts(mid + 500)).x - orbInSky(at, opts(mid)).x;
    assert.ok(Math.abs(walked + 500 * ORB_DEPTH) < 1e-9, `walk 500 moved it ${walked}`);
    assert.ok(ORB_DEPTH >= 0.25 && ORB_DEPTH <= 0.30, `ORB_DEPTH ${ORB_DEPTH} in 0.25..0.30`);
    assert.equal(ORB_DEPTH, 0.28);
    assert.equal(skyOrbDepth('layer'), 'layer');
    assert.equal(skyOrbDepth('0.35'), 0.35);
    assert.equal(skyOrbDepth('auto'), 'auto');
    assert.equal(skyOrbDepth('far'), ORB_DEPTH);
    assert.equal(skyOrbDepth(''), ORB_DEPTH, 'the default uses the unified gentle celestial drift');
  });

  it('on a long street through a narrow view ?skyorbdepth=auto shrinks drift so it stays near the screen (Northwest Passage on a phone)', () => {
    const vpW = 560;
    const streetW = 6000;
    const k = orbDepthFor('auto', streetW, vpW);
    assert.ok(k < ORB_DEPTH && k > 0.04, `depth ${k}`);
    const at = { x: 0.242, y: 0.4 };
    const ends = [0, streetW - vpW].map((camX) => orbInSky(at, { vpW, vpH: 1079, camX, streetW, depth: 'auto' }).x);
    assert.ok(Math.abs(ends[0] - ends[1]) <= ORB_SPAN * vpW + 1e-9, `drift ${ends}`);
    for (const x of ends) assert.ok(x > 0 && x < vpW, `in view at both ends: ${ends}`);
    // A desktop view on the same street keeps close to the full depth; a short street keeps it all.
    assert.ok(orbDepthFor('auto', streetW, 1440) > 0.12);
    assert.equal(orbDepthFor('auto', 2000, 1440), ORB_DEPTH);
    assert.equal(orbDepthFor(0.35, streetW, vpW), 0.35);
  });

  it('unified celestial drift on public streets: strictly slower than far hills and consistent across windows (#1265, #1402)', () => {
    assert.equal(skyOrbOptions(params('')).depth, ORB_DEPTH);
    assert.equal(skyOrbOptions(params('skyorbdepth=auto'), { qa: false }).depth, ORB_DEPTH, 'online ignores the flag');
    // Yokel Yarn 4: real sky layer (5160 x 1000 on 6000 x 1000 street).
    const s = street('GA512SK50J52F8M');
    const sky = s.layers[skyGradientLayerIndex(s.layers)];
    const W = s.bounds.r - s.bounds.l;
    const H = s.bounds.b - s.bounds.t;
    const horizonY = streetSkyHorizon(sky, sky.h);
    const midnight = moon(0);
    const seen = (camX, camY, vpW, vpH) => {
      const lay = parallaxLayerOffset({ w: sky.w, h: sky.h }, camX, camY, vpW, vpH, W, H);
      const layerX = lay.x - camX;
      const layerY = lay.y - camY;
      const at = orbInSky(midnight, { layerX, layerY, layerW: sky.w, layerH: sky.h, horizonY, vpW, vpH, camX, streetW: W });
      return { x: at.x, y: at.y, worldY: camY + at.y };
    };
    const a = seen(1000, H - 741, 1352, 741);
    const b = seen(2000, H - 741, 1352, 741);
    const farK = (sky.w - 1352) / (W - 1352);
    assert.ok(Math.abs((a.x - b.x) - 1000 * ORB_DEPTH) < 1e-6, `moved ${a.x - b.x}, expected ${1000 * ORB_DEPTH}`);
    assert.ok(ORB_DEPTH < farK, `celestial drift ${ORB_DEPTH} strictly slower than far hills ${farK.toFixed(3)}`);
    // Static world Y across window sizes and jumps.
    const phone = seen(1500, H - 900, 560, 900);
    assert.ok(Math.abs(phone.worldY - a.worldY) < 1e-9, 'same world Y on phone and desktop');
    const jumped = seen(1000, H - 741 - 150, 1352, 741);
    assert.ok(Math.abs(jumped.worldY - a.worldY) < 1e-9, 'jumping (-150 px camY) changes public street orb world Y by 0 px');
    // A tall street: horizon-anchored arc stays inside the sky layer.
    const tall = street('GUV174V0QUB3JT4');
    const tallSky = tall.layers[skyGradientLayerIndex(tall.layers)];
    const tallHorizon = streetSkyHorizon(tallSky, tallSky.h);
    const up = orbInSky(sun(13), { layerX: 0, layerY: 0, layerW: tallSky.w, layerH: tallSky.h, horizonY: tallHorizon, vpW: 1352, vpH: 741 });
    assert.ok(up.y > 0 && up.y < tallSky.h, `${up.y}`);
  });

  it('a home street drifts at its landscape\'s own pace (#1627: just slower than its first tree row) with zero jump-bobbing (#1265, #1402)', () => {
    // #1627 (call 196 A): farOrbLayer also carries the drift (`orb`, sky-orb.js homeOrbDepth); 0.28 was the pace here before.
    assert.deepEqual(farOrbLayer([{ f: 0.2 }, { f: 0.03 }, { f: 0.5 }]), { f: 0.03, orb: 0.12 });
    assert.equal(farOrbLayer([]), null);
    const far = { f: 0.08, orb: 0.14 };
    const view = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 3000, horizonY: 740, far });
    const layer = view.skyOrbLayer();
    assert.equal(layer.orbDepth, 0.14);
    const at = sun(13);
    const read = (camX, camY, vpH = 741) => {
      view.place(camX, camY, 1352, 802, vpH);
      const p = orbInSky(at, { layerX: layer.layerX, layerY: layer.layerY, layerW: layer.layerW, layerH: layer.layerH, horizonY: layer.horizonY, skyBandH: layer.skyBandH, vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW, depth: sceneOrbDepth(ORB_DEPTH, layer.orbDepth) });
      return { x: p.x, y: p.y, worldY: layer.y + p.y };
    };
    const p0 = read(0, 231);
    const p1 = read(1000, 231);
    assert.ok(Math.abs((p0.x - p1.x) - 1000 * far.orb) < 1e-9, `walk 1000 moved it ${p0.x - p1.x}`);
    // Jumping (-150 px camY) changes world Y by 0 px!
    const jump = read(0, 231 - 150);
    assert.ok(Math.abs(jump.worldY - p0.worldY) < 1e-9, 'home street jump (-150 px camY) changes orb world Y by 0 px');
    const resize = read(0, 372, 600);
    assert.ok(Math.abs(resize.worldY - p0.worldY) < 1e-9, 'viewport height change changes orb world Y by 0 px');
    assert.equal(layer.layerW, 3000 * 0.08 + 1352 * 0.92);
    const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(homes, /far: farOrbLayer\(style\.layers\),/);
    const neighbour = readFileSync(join(root, 'public/js/features/neighbour-scene.js'), 'utf8');
    assert.match(neighbour, /far: farOrbLayer\(style\.layers\),/);
  });

  it('a back yard drifts at its landscape\'s own pace (#1627) with zero jump-bobbing; a yard with its own moon keeps it (#1265, #1402)', () => {
    // Every yard style (houses_style_set inside the house): where ours shows, and why not where it does not.
    const hex6 = (n) => n.toString(16).padStart(6, '0');
    const outcome = {};
    for (const row of INTERIOR_STYLES.filter((r) => r.built)) {
      const look = yardLook(row.key);
      const yard = { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard', gradient: { top: hex6(look.sky[0]), bottom: hex6(look.sky[look.sky.length - 1]) }, ownStars: Boolean(look.stars), ownOrb: lookOwnOrb(look) };
      const why = reasonOn(yard);
      const kind = why === null ? 'ours' : /paints its own/.test(why) ? 'painted' : /keeps its own light/.test(why) && !skyFollowsClock(yard) ? 'own sky' : why;
      (outcome[kind] ||= []).push(row.key);
      if (why !== null) continue;
      const far = farOrbLayer(look.layers);
      assert.ok(far && far.f === Math.min(...look.layers.map((l) => l.f)), row.key);
      const view = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 2200, horizonY: 550, far });
      const layer = view.skyOrbLayer();
      const at = sun(13);
      const seen = (camX, camY = 200) => {
        view.place(camX, camY, 1352, 802, 741);
        const p = orbInSky(at, { layerX: layer.layerX, layerY: layer.layerY, layerW: layer.layerW, layerH: layer.layerH, horizonY: layer.horizonY, skyBandH: layer.skyBandH, vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW, depth: sceneOrbDepth(ORB_DEPTH, layer.orbDepth) });
        return { x: p.x, worldY: layer.y + p.y };
      };
      const a = seen(0, 200);
      const b = seen(600, 200);
      const moved = a.x - b.x;
      assert.ok(Math.abs(moved - 600 * far.orb) < 1e-9, `${row.key}: a 600 px walk moved it ${moved}`);
      assert.ok(far.orb < ORB_DEPTH, `${row.key}: #1627 behind its trees, slower than the street pace (${far.orb})`);
      const jumped = seen(0, 50);
      assert.ok(Math.abs(jumped.worldY - a.worldY) < 1e-9, `${row.key}: jumping (-150 px camY) changes world Y by 0 px`);
    }
    assert.deepEqual(outcome.painted, ['uralia_int_2_hor_high'], 'Uralia\'s yard paints the crescent `moon`');
    assert.equal(outcome.ours.length, 25, outcome.ours.join(' '));
    assert.equal(outcome['own sky'].length, 10, outcome['own sky'].join(' '));
    assert.deepEqual(Object.keys(outcome).sort(), ['ours', 'own sky', 'painted']);
    // Both moon-painting yards are known: the second (uralia_int_3) has its own night sky as well.
    assert.deepEqual(INTERIOR_STYLES.filter((r) => lookOwnOrb(yardLook(r.key))).map((r) => r.key), ['uralia_int_2_hor_high', 'uralia_int_3__high']);
    // The yard's sky hands its painted moon on (game.js homeSkyFields reads skyGradient.ownOrb), and its arc spans the
    // sky over its field with the location view's height, as on the home street.
    const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    const houseRoot = homes.slice(homes.indexOf('function interiorBackground('));
    const yardPart = houseRoot.slice(0, houseRoot.indexOf("root.homePlace = opts.yard ? 'yard' : 'room';"));
    assert.match(yardPart, /root\.skyGradient = land\.skyGradient;/);
    assert.match(yardPart, /land\.update\(camX, camY, vpW, skyH, vpH\)/);
    // Standing in the house's room the avatar is indoors (the snow and the weather ask that), out in the yard it is not;
    // the sun and moon ask the scene instead (the next test).
    assert.match(indoorReason({ street: { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard' }, place: 'room' }) || '', /room/);
    assert.equal(indoorReason({ street: { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard' }, place: 'yard' }), null);
  });

  it('#1394: Gimja Preserve (GNVVEB4M8DT2JUB) and all public streets keep noon/afternoon sun above far mountains and water', () => {
    const gimja = street('GNVVEB4M8DT2JUB');
    const gimjaSky = gimja.layers[skyGradientLayerIndex(gimja.layers)];
    const gimjaH = streetSkyHorizon(gimjaSky, gimjaSky.h);
    // Gimja Preserve's mountains (mountain_blue_1) and lake (groddle_light_pool) sit at y = 453..728.
    const gimjaNoon = orbInSky(sun(13), { layerY: 0, layerH: gimjaSky.h, horizonY: gimjaH, vpW: 1352, vpH: 741 });
    const gimjaAfternoon = orbInSky(sun(15.5), { layerY: 0, layerH: gimjaSky.h, horizonY: gimjaH, vpW: 1352, vpH: 741 });
    const gimjaSet = orbInSky(sun(SUN_HOURS.set), { layerY: 0, layerH: gimjaSky.h, horizonY: gimjaH, vpW: 1352, vpH: 741 });
    assert.ok(gimjaNoon.y < 453, `Gimja noon sun (${gimjaNoon.y.toFixed(1)}) must be above lake/mountains top (453)`);
    assert.ok(gimjaAfternoon.y < 453, `Gimja afternoon sun (${gimjaAfternoon.y.toFixed(1)}) must be above lake/mountains top (453)`);
    assert.ok(gimjaSet.y >= 453 && gimjaSet.y <= 728, `Gimja setting sun (${gimjaSet.y.toFixed(1)}) sets behind mountains/water (453..728), never below them`);

    // Sweep every sky-eligible public street in the archive.
    const AIR_RE = /cloud|sky|star|mist|fog|haze|glow|ray|shaft|sun|moon|bird|rainbow|aurora|light_beam|gradient|backdrop/i;
    const dir = join(root, 'public/assets/streets');
    let checked = 0;
    for (const f of readdirSync(dir).filter((n) => /^G\w+\.json$/.test(n))) {
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (!skyFollowsClock(s) || indoorReason({ street: s }) || streetOwnOrb(s)) continue;
      const sky = s.layers[skyGradientLayerIndex(s.layers)];
      if (!sky) continue;
      const H = s.bounds.b - s.bounds.t;
      const lh = sky.h || H;
      const isMg = sky.name === 'middleground' || sky.z === 0;
      const local = !isMg || /^T_/.test(String(sky.id || ''));
      const yOff = local ? 0 : -(s.bounds?.t || 0);
      const land = (sky.decos || [])
        .filter((d) => !d.hidden && !AIR_RE.test(d.sprite || '') && (Number(d.h) > 0 || Number(d.w) > 0))
        .map((d) => ({ top: (Number(d.y) || 0) + yOff - Math.max(0, Number(d.h) || 0), bot: (Number(d.y) || 0) + yOff }))
        .filter((d) => d.bot > 0 && d.top < lh);
      if (!land.length) continue;
      checked++;
      const tops = land.map((d) => d.top).sort((a, b) => a - b);
      const bots = land.map((d) => d.bot).sort((a, b) => a - b);
      const medTop = tops[Math.floor(tops.length / 2)];
      const medBot = bots[Math.floor(bots.length / 2)];
      const maxBot = bots[bots.length - 1];
      const horizonY = streetSkyHorizon(sky, lh, { local, topOffset: s.bounds?.t || 0 });
      const noonY = orbInSky(sun(13), { layerY: 0, layerH: lh, horizonY, vpW: 1352, vpH: 741 }).y;
      const afternoonY = orbInSky(sun(15), { layerY: 0, layerH: lh, horizonY, vpW: 1352, vpH: 741 }).y;
      const setY = orbInSky(sun(SUN_HOURS.set), { layerY: 0, layerH: lh, horizonY, vpW: 1352, vpH: 741 }).y;
      assert.ok(noonY <= medBot + 1e-6, `${f}: noon sun (${noonY.toFixed(1)}) below median land bottom (${medBot})`);
      assert.ok(afternoonY <= medBot + 1e-6, `${f}: afternoon sun (${afternoonY.toFixed(1)}) below median land bottom (${medBot})`);
      if (medTop >= 40) {
        assert.ok(noonY <= medTop + 1e-6, `${f}: noon sun (${noonY.toFixed(1)}) below median land top (${medTop})`);
      }
      assert.ok(setY <= maxBot + 1e-6, `${f}: setting sun (${setY.toFixed(1)}) below lowest land/water (${maxBot})`);
    }
    assert.ok(checked > 900, `swept ${checked} public streets with far land/water decos`);
    // street-render.js computes static streetSkyHorizon once per street and passes horizonY + skyBandH to skyOrbs.
    const sr = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(sr, /const skyHorizonY = streetSkyHorizon\(/);
    assert.match(sr, /horizonY: skyHorizonY,\n\s+skyBandH,/);
  });

  it('#1402: jumping (camY changing by -150 px) moves orb world Y by 0 px on home street, back yard, neighbour street, and Gimja Preserve', () => {
    const hours = [7, 10, 13, 16, 19, 23];
    // 1. Home street (horizonY = 740), Back yard (horizonY = 550), Neighbour street (horizonY = 586).
    for (const [label, horizonY, baseCamY] of [['home street', 740, 231], ['back yard', 550, 120], ['neighbour street', 586, 80]]) {
      const view = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 2600, horizonY, far: { f: 0.08 } });
      const layer = view.skyOrbLayer();
      for (const h of hours) {
        const at = skyOrbsAt(h)[0];
        view.place(400, baseCamY, 1352, 802, 741);
        const yBefore = layer.y + orbInSky(at, { layerX: layer.layerX, layerY: layer.layerY, layerW: layer.layerW, layerH: layer.layerH, horizonY: layer.horizonY, skyBandH: layer.skyBandH, vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW }).y;
        view.place(400, baseCamY - 150, 1352, 802, 741);
        const yAfter = layer.y + orbInSky(at, { layerX: layer.layerX, layerY: layer.layerY, layerW: layer.layerW, layerH: layer.layerH, horizonY: layer.horizonY, skyBandH: layer.skyBandH, vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW }).y;
        assert.ok(Math.abs(yAfter - yBefore) < 1e-9, `${label} at hour ${h}: expected 0 px jump-bob, got ${yAfter - yBefore}`);
      }
    }
    // 2. Public street (Gimja Preserve: sky.h === H === 1000).
    const gimja = street('GNVVEB4M8DT2JUB');
    const sky = gimja.layers[skyGradientLayerIndex(gimja.layers)];
    const W = gimja.bounds.r - gimja.bounds.l;
    const H = gimja.bounds.b - gimja.bounds.t;
    const horizonY = streetSkyHorizon(sky, sky.h);
    const skyBandH = Math.min(sky.h, ORB_SKY_H);
    for (const h of hours) {
      const at = skyOrbsAt(h)[0];
      const worldYAt = (camY) => {
        const lay = parallaxLayerOffset({ w: sky.w, h: sky.h }, 1200, camY, 1352, 741, W, H);
        return camY + orbInSky(at, { layerX: lay.x - 1200, layerY: lay.y - camY, layerW: sky.w, layerH: sky.h, horizonY, skyBandH, vpW: 1352, vpH: 741, camX: 1200, streetW: W }).y;
      };
      const yBefore = worldYAt(259);
      const yAfter = worldYAt(259 - 150);
      assert.ok(Math.abs(yAfter - yBefore) < 1e-9, `Gimja Preserve at hour ${h}: expected 0 px jump-bob, got ${yAfter - yBefore}`);
    }
  });

  it('lane yardsky: from the house\'s room the yard\'s moon shows over the yard\'s sky, no pop at the door (Austin 2026-12-13)', () => {
    // rel108 hid it while the avatar stood in the room (engine.indoorReason, the avatar's side of the door) though
    // the yard and its night sky were on screen, then it popped in at the door. The view now answers for the scene:
    // game.js skyOrbSky's `indoor` is indoorReason for the street on screen, never homePlaceAt's 'room'.
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const ask = game.slice(game.indexOf('  skyOrbSky: () => ({'), game.indexOf('  refreshDametime: () =>'));
    assert.match(ask, /indoor: indoorReason\(\{ street: currentStreet, interior: [^}]*\}\),/);
    assert.doesNotMatch(ask, /homePlaceAt|player\?\.x|skyClock\.place/, 'not where the avatar stands');
    // The scene's answer: the house with its yard is open sky; a house with no yard, its upper floors and a Tower
    // floor are a room (homes-feature interiorBackground homePlace 'room', and no sky orb layer either); a visit's
    // house scene carries the same homePlace (neighbour-scene.js), so a visitor sees what the owner sees.
    assert.equal(indoorReason({ street: { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard' } }), null);
    assert.equal(indoorReason({ street: { tsid: 'MPH_12_IN', hubId: 'home', homePlace: 'yard' } }), null);
    assert.match(indoorReason({ street: { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'room' } }) || '', /room/);
    assert.match(indoorReason({ street: { tsid: 'MPH_12_T2', hubId: 'home', homePlace: 'room' } }) || '', /room/);
    // The feature takes the view's answer over the avatar's: in the room at 22:00 the moon is drawn on the yard's layer.
    const data = {};
    const PIXI = fakePixi();
    const layer = new PIXI.Container();
    Object.assign(layer, { viewW: 1000, viewH: 528, camX: 432, streetW: 2600, layerX: -35, layerW: 1128 });
    const engine = {
      started: true,
      PIXI,
      param: params('skyorbstyle=minimal'),
      skyOrbSky: () => ({ hour: 22, followsClock: true, indoor: null, layer }),
      indoorReason: () => 'a home\'s room',
      street: { tsid: 'RH_HOME_IN', hubId: 'home', homePlace: 'yard', layers: [] },
      setData: (k, v) => { data[k] = v; },
    };
    skyOrbFeature.onTick(16, 0, engine);
    assert.equal(data.skyOrb, 'on');
    assert.match(data.skyOrbBodies, /^moon@/);
    assert.equal(skyOrbRun().bodies.moon.visible, true);
    assert.ok(layer.children.includes(skyOrbRun().bodies.moon), 'on the yard\'s layer, behind the house (zIndex 0 over -99.4)');
    resetSkyOrbRun();
    // A view that says indoors (a Tower floor) still hides it, whatever the avatar's place says.
    const tower = { ...engine, skyOrbSky: () => ({ hour: 22, followsClock: true, indoor: 'a home\'s room', layer }), indoorReason: () => null };
    skyOrbFeature.onTick(16, 0, tower);
    assert.match(data.skyOrb, /^indoors: /);
  });

  it('the moon\'s phase, and each style\'s art (Tiny Speck decos where a look has one)', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(moonPhaseForDay), ['full', 'full', 'half', 'crescent', 'crescent', 'crescent', 'half', 'full', 'full']);
    assert.equal(orbArtFor('classic', 'sun').art, 'sun_asset_plain');
    assert.equal(orbArtFor('classic', 'moon', { phase: 'crescent' }).masked, true);
    assert.equal(orbArtFor('soft', 'moon', { phase: 'crescent' }).art, 'moon');
    assert.equal(orbArtFor('soft', 'moon', { phase: 'crescent' }).masked, false);
    assert.equal(orbArtFor('minimal', 'sun').art, null);
    assert.equal(orbArtFor('classic', 'sun', { size: 'l' }).px > orbArtFor('classic', 'sun', { size: 's' }).px, true);
    for (const name of ['sun_01a_newxp', 'sun_asset_plain', 'moon', 'moon_asset_plain']) {
      assert.ok(readFileSync(join(root, 'public/assets/decos/groddle', `${name}.webp`)).length > 1000, name);
    }
  });
});

describe('sky orb: per-hub atmospheric sun softening on misty & overcast hubs (#1464)', () => {
  afterEach(() => resetSkyOrbRun());

  it('softens misty/overcast, Firebog, and hazy hubs while keeping sunny hubs and fallbacks untouched', () => {
    for (const id of ['93', 93, '76', '109', '112', '114']) {
      const atm = sunAtmosphereForHub(id);
      assert.equal(atm.kind, 'misty-overcast', String(id));
      assert.ok(atm.alpha > 0.3 && atm.alpha < 0.6, `hub ${id} alpha ${atm.alpha}`);
      assert.ok(typeof atm.tint === 'number' && atm.tintMix > 0, `hub ${id} tint`);
    }
    for (const id of ['63', '71', 71, '72', '99']) {
      const atm = sunAtmosphereForHub(id);
      assert.equal(atm.kind, 'smoky-bog', String(id));
      assert.ok(atm.alpha > 0.3 && atm.alpha < 0.55, `hub ${id} alpha ${atm.alpha}`);
      assert.ok(typeof atm.tint === 'number' && atm.tintMix > 0, `hub ${id} tint`);
    }
    for (const id of ['75', '116', '121', '128', '137', '141']) {
      const atm = sunAtmosphereForHub(id);
      assert.equal(atm.kind, 'hazy-mist', String(id));
      assert.ok(atm.alpha > 0.5 && atm.alpha < 0.75, `hub ${id} alpha ${atm.alpha}`);
    }
    // Sunny hubs stay completely crisp and untouched.
    for (const id of ['56', '58', '64', '28', '85', '86', '88', '90', '91', '95', '105', 'home']) {
      assert.equal(sunAtmosphereForHub(id), CLEAR_SUN_ATMOSPHERE, `sunny hub ${id}`);
    }
    // Safe fallback on missing, unknown, or prototype-key inputs.
    for (const bad of [null, undefined, '', {}, { hubId: '' }, '9999', 'toString', 'constructor']) {
      assert.equal(sunAtmosphereForHub(bad), CLEAR_SUN_ATMOSPHERE, String(bad));
    }
    // Real street objects work directly.
    assert.equal(sunAtmosphereForHub(street('GIFCLLMITT727LH')).kind, 'misty-overcast'); // Lunu Lane (Salatu)
    assert.equal(sunAtmosphereForHub(street('GIF1SGGD7EU12T5')).kind, 'smoky-bog'); // Lentua Lane (Jethimadh)
    assert.equal(sunAtmosphereForHub(street('GCR168ITRSL1498')), CLEAR_SUN_ATMOSPHERE); // Beesfast Heave (Groddle Heights)
    assert.ok(Object.isFrozen(HUB_SUN_ATMOSPHERE) && Object.isFrozen(CLEAR_SUN_ATMOSPHERE));
  });

  it('applies hub dimming to midday sun alpha and tint while leaving Groddle crisp and night moon untouched', () => {
    const runOn = (st, hour) => {
      resetSkyOrbRun();
      const PIXI = fakePixi();
      const layer = Object.assign(new PIXI.Container(), { viewW: 1280, viewH: 800, camX: 0, streetW: 2000, layerW: 0, layerH: 0 });
      const { engine } = fakeEngine({ q: 'skyorbstyle=minimal', sky: { hour, followsClock: true, layer } });
      engine.PIXI = PIXI;
      engine.street = st;
      skyOrbFeature.onTick(16, 0, engine);
      const r = skyOrbRun();
      return {
        sunVisible: r.bodies.sun.visible,
        sunAlpha: r.bodies.sun.alpha,
        sunTint: r.bodies.sun.face.tint,
        moonVisible: r.bodies.moon.visible,
        moonAlpha: r.bodies.moon.alpha,
      };
    };

    const groddle = runOn(street('GCR168ITRSL1498'), 13);
    const salatu = runOn(street('GIFCLLMITT727LH'), 13);
    const firebog = runOn(street('GIF1SGGD7EU12T5'), 13);

    const specAlpha = orbArtFor('minimal', 'sun').alpha;
    assert.ok(Math.abs(groddle.sunAlpha - specAlpha) < 1e-6, 'Groddle midday sun keeps full alpha');
    assert.equal(groddle.sunTint, 0xffffff, 'Groddle midday sun keeps untinted white');

    const salAtm = sunAtmosphereForHub('93');
    assert.ok(Math.abs(salatu.sunAlpha - specAlpha * salAtm.alpha) < 1e-6, 'Salatu midday sun alpha is softened');
    assert.notEqual(salatu.sunTint, 0xffffff, 'Salatu midday sun takes subtle cool mist veil');

    const fbAtm = sunAtmosphereForHub('71');
    assert.ok(Math.abs(firebog.sunAlpha - specAlpha * fbAtm.alpha) < 1e-6, 'Firebog midday sun alpha is softened');
    assert.notEqual(firebog.sunTint, 0xffffff, 'Firebog midday sun takes subtle smoky veil');
    assert.ok(firebog.sunAlpha < salatu.sunAlpha && salatu.sunAlpha < groddle.sunAlpha);

    // Night moon stays completely unaffected on misty/smoky hubs.
    const moonSpecAlpha = orbArtFor('minimal', 'moon').alpha;
    for (const tsid of ['GIFCLLMITT727LH', 'GIF1SGGD7EU12T5', 'GCR168ITRSL1498']) {
      const night = runOn(street(tsid), 0);
      assert.equal(night.moonVisible, true, `${tsid} moon visible at midnight`);
      assert.ok(Math.abs(night.moonAlpha - moonSpecAlpha) < 1e-6, `${tsid} moon alpha untouched`);
    }
  });
});

describe('#2222: from high ground the sun and moon cross the sky over you, not under your feet', () => {
  const floor = (y) => ({ at: y, y });
  const run = (state, feet, ms) => { for (let t = 0; t < ms; t += 16) orbFloorStep(state, feet, 16); return state; };

  it('the large Alakol house: on the roof garden the whole arc is over the feet; in the yard nothing changes', () => {
    const home = JSON.parse(readFileSync(join(root, 'public/assets/home-interiors/alakol-large.json'), 'utf8'));
    const far = home.layers.find((l) => l.id === 'bg_2' || l.name === 'bg_2') || home.layers[0];
    const horizon = streetSkyHorizon(far, far.h);
    const lineY = (id) => { const p = home.platforms.find((l) => l.id === id); return Math.max(p.y1, p.y2) - home.bounds.t; };
    const roof = lineY('plat_model_home_top_4');
    assert.ok(horizon > roof, 'the street\'s own horizon is under the roof garden');
    assert.equal(horizon - orbFloorLift(horizon, roof), roof - ORB_FLOOR.clear);
    assert.equal(orbFloorLift(horizon, lineY('plat_model_home_yard_8')), 0);
  });

  it('a jump moves nothing, small steps move nothing; a landing, a climb and a fall do, by a glide', () => {
    const s = orbFloorStep({ at: null, y: null }, { y: 1300, onGround: true }, 16);
    assert.deepEqual(s, floor(1300), 'the first look is there at once');
    run(s, { y: 1100, onGround: false }, 600);
    assert.deepEqual(s, floor(1300), 'in the air');
    run(s, { y: 1230, onGround: true }, 600);
    assert.deepEqual(s, floor(1300), 'a step up');
    orbFloorStep(s, { y: 900, onGround: true }, 16);
    assert.equal(s.at, 900);
    assert.ok(s.y < 1300 && s.y > 1285, 'it glides');
    run(s, { y: 900, onGround: true }, 8000);
    assert.equal(s.y, 900);
    orbFloorStep(s, { y: 700, onGround: false, climbing: true }, 16);
    assert.equal(s.at, 700, 'a ladder');
    orbFloorStep(s, { y: 1250, onGround: false }, 16);
    assert.equal(s.at, 1250, 'a fall');
    assert.equal(orbFloorStep(s, null).at, 1250);
  });
});
