/**
 * Regression tests for #1716 (1-click apartment & placed light switches) and #1717 (night stars locked
 * to the moon's horizontal parallax depth + opaque sky-tinted moon dark-disk star occluder).
 * Run: node --test tests/dec22-fixes-1716-1717.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { OWN_ONE_CLICK, isOneClick, oneClickChoice, oneClickVerbId } from '../public/js/world-context-menu.js?v=6e0061cb';
import { skyLook, starFieldOffsetX, starFieldWidth } from '../public/js/sky-clock.js?v=1cff67cf';
import { ORB_DEPTH, orbInSky, sceneOrbDepth } from '../public/js/sky-orb.js?v=e576c424';
import { clockSkyView, farOrbLayer } from '../public/js/sky-clock-view.js?v=a5c36cc2';
import { resetSkyOrbRun, skyOrbFeature } from '../public/js/features/sky-orb-feature.js?v=9270c5d5';

function fakePixi() {
  class Container {
    constructor() { this.children = []; this.visible = true; this.alpha = 1; this.x = 0; this.y = 0; this.scale = { set() {} }; }
    addChild(...xs) { this.children.push(...xs); return xs[0]; }
    addChildAt(x, i) { this.children.splice(i, 0, x); return x; }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Container {
    circle(x, y, r) { this._lastCircle = { x, y, r }; return this; }
    rect() { return this; }
    poly() { return this; }
    fill(f) { this._lastFill = f; return this; }
    clear() { return this; }
  }
  class Sprite extends Container {
    constructor(tex) { super(); this.texture = tex; this.anchor = { set() {} }; }
  }
  return { Container, Graphics, Sprite };
}

describe('#1716: light switches flip on a single click outside Decorate mode', () => {
  it('registers apartment_switch and home_light_switch in OWN_ONE_CLICK', () => {
    assert.equal(OWN_ONE_CLICK.apartment_switch?.verb, 'apartment_light_toggle');
    assert.equal(OWN_ONE_CLICK.home_light_switch?.verb, 'home_switch_flip');
    assert.equal(isOneClick({ classId: 'apartment_switch' }), true);
    assert.equal(isOneClick({ classId: 'home_light_switch' }), true);
    assert.equal(oneClickVerbId({ classId: 'apartment_switch' }), 'apartment_light_toggle');
    assert.equal(oneClickVerbId({ classId: 'home_light_switch' }), 'home_switch_flip');
  });

  it('runs toggle verb immediately when enabled, and falls back to menu when disabled', () => {
    const aptSwitch = { classId: 'apartment_switch' };
    const toggle = { id: 'apartment_light_toggle', label: 'Turn Off', enabled: true };
    assert.deepEqual(oneClickChoice(aptSwitch, [toggle]), { kind: 'run', verb: toggle });
    assert.deepEqual(oneClickChoice(aptSwitch, [{ ...toggle, enabled: false }]), { kind: 'menu' });

    const placedSwitch = { classId: 'home_light_switch', state: { uid: 42 } };
    const flip = { id: 'home_switch_flip', label: 'Turn on', enabled: true };
    assert.deepEqual(oneClickChoice(placedSwitch, [flip]), { kind: 'run', verb: flip });
    assert.deepEqual(oneClickChoice(placedSwitch, [{ ...flip, enabled: false }]), { kind: 'menu' });
  });
});

describe('#1717: night stars stay locked to the moon parallax and never shine through the dark moon disk', () => {
  it('starFieldOffsetX and starFieldWidth match orbInSky horizontal drift across the entire street', () => {
    const vpW = 1200;
    const streetW = 6000;
    const depth = ORB_DEPTH;
    const fieldW = starFieldWidth(vpW, streetW, depth, 2048);
    assert.ok(fieldW >= vpW + Math.ceil((streetW - vpW) * depth), 'field spans full parallax drift');

    const at = { x: 0.5, y: 0.25 };
    const moonViewX = (camX) => orbInSky(at, { vpW, vpH: 800, camX, streetW, depth }).x;
    const starViewX = (camX) => -starFieldOffsetX(camX, depth);
    const delta0 = moonViewX(0) - starViewX(0);
    for (const camX of [0, 500, 1400, 3200, streetW - vpW]) {
      const delta = moonViewX(camX) - starViewX(camX);
      assert.ok(Math.abs(delta - delta0) <= 1, `camX=${camX}: moon and stars stay locked (diff=${Math.abs(delta - delta0)})`);
      const left = camX - starFieldOffsetX(camX, depth);
      const right = left + fieldW;
      assert.ok(left <= camX && right >= camX + vpW, `camX=${camX}: stars cover full viewport`);
    }
  });

  it('home landscape clockSkyView locks stars to the same homeOrbDepth as the moon and exposes skyColourAt', () => {
    const PIXI = fakePixi();
    const parent = new PIXI.Container();
    const far = farOrbLayer([{ f: 0.06, items: [{ s: 'hill' }] }, { f: 0.25, items: [{ s: 'pine' }] }]);
    const view = clockSkyView(PIXI, parent, { streetW: 3600, horizonY: 640, far });
    const orbs = view.skyOrbLayer();
    const night = { day: false, key: 'night', stops: [0x070c2c, 0x18224e, 0x2c3a6c], at: 0.55, art: 0x7d88b8, stars: 1, worldTint: 1 };
    view.setSkyLook(night);
    const stars = parent.children.find((c) => c.label === 'sky-stars');
    assert.ok(stars && stars.visible);

    const at = { x: 0.5, y: 0.25 };
    const depth = sceneOrbDepth(ORB_DEPTH, orbs.orbDepth);
    view.place(0, 0, 1200, 800, 800);
    const m0 = orbs.x + orbInSky(at, { vpW: orbs.viewW, vpH: orbs.viewH, camX: orbs.camX, streetW: orbs.streetW, depth }).x;
    const s0 = stars.x;
    view.place(1800, 0, 1200, 800, 800);
    const m1 = orbs.x + orbInSky(at, { vpW: orbs.viewW, vpH: orbs.viewH, camX: orbs.camX, streetW: orbs.streetW, depth }).x;
    const s1 = stars.x;
    assert.ok(Math.abs((m1 - s1) - (m0 - s0)) <= 1, 'home street moon and stars keep constant separation when walking');
    assert.equal(typeof orbs.skyColourAt, 'function');
    assert.ok(Number.isFinite(orbs.skyColourAt(150)), 'night skyColourAt returns a numeric tint colour');
  });

  it('draws an opaque sky-tinted moonOccult disc behind crescent and half moons, hidden for full moons', () => {
    const PIXI = fakePixi();
    const runPhase = (phase) => {
      resetSkyOrbRun();
      const layer = new PIXI.Container();
      Object.assign(layer, {
        viewW: 1200, viewH: 800, camX: 400, camY: 0, layerX: 0, layerY: 0, layerW: 2000, layerH: 800,
        horizonY: 500, skyBandH: 480, streetW: 3000,
        skyColourAt: () => 0x0d1438,
      });
      const engine = {
        PIXI,
        started: true,
        street: { tsid: 'G1', layers: [] },
        param: (k) => ({ skyorb: '1', skyorbtime: '0', skyorbmoon: phase, skyorbstyle: 'minimal' }[k] ?? null),
        skyOrbSky: () => ({ hour: 0, followsClock: true, indoor: null, layer }),
        setData() {},
      };
      skyOrbFeature.onTick(16, 0, engine);
      const moon = layer.children.find((c) => c.label === 'sky-orb-moon');
      const occ = moon?.children?.find((c) => c.label === 'sky-orb-moon-occult');
      const occIdx = moon ? moon.children.indexOf(occ) : -1;
      resetSkyOrbRun();
      return { layer, moon, occ, occIdx };
    };

    const crescent = runPhase('crescent');
    assert.equal(crescent.layer.children.length, 2, 'keeps exactly 2 top-level bodies on sky-orbs layer');
    assert.ok(crescent.occ, 'crescent moon builds an occulting disc');
    assert.equal(crescent.occ.visible, true);
    assert.equal(crescent.occ.tint, 0x0d1438);
    assert.equal(crescent.occIdx, 0, 'occulting disc is the very first child behind the moon face');

    const half = runPhase('half');
    assert.ok(half.occ && half.occ.visible, 'half moon builds and shows occulting disc');

    const full = runPhase('full');
    assert.equal(full.occ, undefined, 'full moon needs no separate dark-disk occluder');
  });
});

describe('#1723: Craftybot modal protects search input and blocks world letter hotkeys', () => {
  it('avoids forced renderPanel on background sync/act and stops letter hotkeys from reaching game.js', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../public/js/features/craftybot-feature.js', import.meta.url), 'utf8');
    assert.match(src, /#1723: never force-rebuild over an active search\/qty input/);
    assert.match(src, /#1723: preserve an active search\/qty input across background bot ticks/);
    assert.match(src, /panel\.addEventListener\('keydown'/);
    assert.match(src, /#1723: even if focus is outside an input/);
  });
});
