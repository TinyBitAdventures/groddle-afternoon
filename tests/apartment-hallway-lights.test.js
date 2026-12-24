import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const tfSrc = readFileSync(fileURLToPath(new URL('../public/js/features/tower-floors-feature.js', import.meta.url)), 'utf8');
const hnSpec = tfSrc.match(/from '\.\.\/(home-night\.js[^']*)'/)?.[1] || 'home-night.js';
const { enableHomeNight, homeNightScope } = await import(`../public/js/${hnSpec}`);
const { HALLWAY_LIGHTS, HALLWAY_LIGHT_TEXT, isLiveApartmentHallway, towerFloorsFeature } = await import('../public/js/features/tower-floors-feature.js?v=beb6bcb7');

after(() => {
  enableHomeNight(false);
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function makeEngine() {
  const registered = [];
  const data = {};
  const sounds = [];
  const entityLayer = new Display();
  const base = {
    PIXI: testPixi,
    entityLayer,
    setData(k, v) { data[k] = v; },
    playSound(k) { sounds.push(k); },
    register(t) { registered.push(t); return t; },
    unregister(t) {
      const i = registered.indexOf(t);
      if (i >= 0) registered.splice(i, 1);
    },
    _registered: registered,
    _data: data,
    _sounds: sounds,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Apartment hallway ceiling lights and wall switch', () => {
  it('enables indoor night scope on live apartment hallways only (not abandoned ruins or lobbies)', () => {
    assert.equal(isLiveApartmentHallway('GDOBRLULU2V24DS'), true, 'Gregarious Towers floor 1');
    assert.equal(isLiveApartmentHallway('GDOBRNDMU2V2Q34'), true, 'Gregarious Towers floor 2');
    assert.equal(isLiveApartmentHallway('GNV6EBBIS2V2JB8'), true, 'Sabudana Drama Towers floor 1');
    assert.equal(isLiveApartmentHallway('GA5134UPLRU29OH'), false, 'lobby is not a hallway floor');
    assert.equal(isLiveApartmentHallway('GDOBRJIEU2V2Q2G'), false, 'abandoned Hauki Seeks floor stays dark ruin');

    const inside = towerFloorsFeature.homeNightInside({ tsid: 'GDOBRLULU2V24DS' });
    assert.ok(inside?.hallway && inside?.area && inside?.bounds);
    const scope = homeNightScope({ tsid: 'GDOBRLULU2V24DS', hubId: '58' }, { inside });
    assert.deepEqual(scope.area, { l: 0, t: 36, r: 3110, b: 628 });
    assert.deepEqual(scope.bounds, { l: 0, r: 3110, t: 0, b: 642 });
    assert.equal(towerFloorsFeature.homeNightInside({ tsid: 'GDOBRJIEU2V2Q2G' }), null);
  });

  it('mounts 5 default-on ceiling bulbs and an UP/DOWN wall switch on live hallways, and cleans up on exit', () => {
    enableHomeNight(true);
    const rootDir = join(import.meta.dirname, '..');
    for (const piece of ['apt_switch_on', 'apt_switch_off']) {
      for (const s of [2, 3]) {
        assert.ok(existsSync(join(rootDir, `public/assets/homes/apartment/${piece}@${s}x.webp`)), `${piece}@${s}x.webp exists`);
      }
    }

    const eng = makeEngine();
    towerFloorsFeature.onStreetEnter({ tsid: 'GDOBRLULU2V24DS' }, eng);
    assert.equal(eng._data.hallLights, 'on', 'hallway lights default to ON');
    assert.equal(eng._registered.length, 1);
    const sw = eng._registered[0];
    assert.equal(sw.classId, 'apartment_hall_switch');
    assert.equal(sw.sprite.x, HALLWAY_LIGHTS.switchX);
    assert.equal(sw.sprite.y, HALLWAY_LIGHTS.switchY);

    const group = eng.entityLayer.children.find((c) => c.label === 'apartment-hall-lights');
    const bulbs = group.children.filter((c) => c.label === 'apartment-hall-bulb');
    assert.equal(bulbs.length, 5);
    assert.ok(bulbs.every((b) => b.homeLight), 'all 5 bulbs emit light by default');
    const onSpr = sw.sprite.children.find((c) => c.label === 'apartment-hall-switch-on');
    const offSpr = sw.sprite.children.find((c) => c.label === 'apartment-hall-switch-off');
    assert.equal(onSpr.visible, true);
    assert.equal(offSpr.visible, false);

    // Flip switch OFF
    const vOff = towerFloorsFeature.verbsFor(sw);
    assert.equal(vOff[0].id, 'hall_light_toggle');
    assert.equal(vOff[0].label, HALLWAY_LIGHT_TEXT.offVerb);
    assert.equal(vOff[0].enabled, true);
    assert.equal(towerFloorsFeature.runVerb(sw, 'hall_light_toggle', eng), true);
    assert.equal(eng._data.hallLights, 'off');
    assert.ok(bulbs.every((b) => b.homeLight === null), 'all 5 bulb emitters cleared when off');
    assert.equal(onSpr.visible, false);
    assert.equal(offSpr.visible, true);
    assert.ok(eng._sounds.includes('CLICK_SUCCESS'));

    // Flip switch back ON
    const vOn = towerFloorsFeature.verbsFor(sw);
    assert.equal(vOn[0].label, HALLWAY_LIGHT_TEXT.onVerb);
    assert.equal(towerFloorsFeature.runVerb(sw, 'hall_light_toggle', eng), true);
    assert.equal(eng._data.hallLights, 'on');
    assert.ok(bulbs.every((b) => b.homeLight), 'all 5 bulbs lit again');

    // Clean up on exit
    towerFloorsFeature.onStreetClear(eng);
    assert.equal(eng._registered.length, 0);
    assert.equal(eng._data.hallLights, '');
  });
});
