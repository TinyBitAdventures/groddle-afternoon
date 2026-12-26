import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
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

const hfSrc = readFileSync(fileURLToPath(new URL('../public/js/features/homes-feature.js', import.meta.url)), 'utf8');
const homeNightSpec = hfSrc.match(/from '\.\.\/(home-night\.js[^']*)'/)?.[1] || 'home-night.js';
const { APT_LOOK } = await import('../public/js/apartment-style.js?v=6ccc40d5');
const { APARTMENT, APARTMENT_BULB_LIGHT, APARTMENT_ROOM_TEXT, apartmentDecorSeed } = await import('../public/js/apartment.js?v=c97b6d7a');
const { createHomeDecorState, normalizeHomeDecorState } = await import('../public/js/home-decor.js?v=11e29278');
const { enableHomeNight } = await import(`../public/js/${homeNightSpec}`);
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=7369d4e6');

after(() => {
  enableHomeNight(false);
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function makeEngine() {
  let saves = 0;
  const sounds = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() { saves += 1; },
    setData() {},
    toast() {},
    playSound(k) { sounds.push(k); },
    pushActivity() {},
    inv: {},
    player: { x: 1500, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    _saves: () => saves,
    _sounds: sounds,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Report #1315 (I484): apartment wall light switch wired to ceiling bulb', () => {
  it('defaults apartment bulb to on and preserves false across normalize/save', () => {
    const fresh = createHomeDecorState(apartmentDecorSeed());
    assert.equal(fresh.bulb, true);
    const off = normalizeHomeDecorState({ ...apartmentDecorSeed(), bulb: false });
    assert.equal(off.bulb, false);
    assert.equal(typeof APARTMENT_BULB_LIGHT.color, 'number', 'hex color for home-night lightInk');
  });

  it('registers apartment_switch, toggles the ceiling bulb light and saves, and mirrors in visitor view', () => {
    enableHomeNight(true);
    const eng = makeEngine();
    homesFeature.restore({
      decor: { storage: {} },
      apartment: { ...apartmentDecorSeed(), look: APT_LOOK, placed: [], walls: Array(7).fill('red_brick') },
      apartmentAt: { street: 'GDOBRNDMU2V2Q34', lot: 360, label: '360 Gregarious Towers', hall: 'Gregarious Towers, floor 3' },
    }, eng);
    const scene = homesFeature.homeScene('interior', eng);
    const targets = scene.spawnTargets();
    assert.ok(targets.lightSwitch, 'registers lightSwitch target');
    assert.equal(targets.lightSwitch.classId, 'apartment_switch');
    assert.equal(targets.lightSwitch.sprite.x, APARTMENT.wallSwitch.x);
    assert.equal(targets.lightSwitch.sprite.y, APARTMENT.wallSwitch.y);
    assert.equal(scene.background.bulbOn, true);
    assert.equal(scene.background.switchOffSpr.visible, false, 'switch toggle is UP when light is on');
    assert.ok(scene.background.bulbBox.homeLight, 'marks ceiling bulb light when on');

    // Transparent vector light fixture (bulb + wire + switch) and switch-off art ship at @2x/@3x.
    const labels = scene.background.shell.children.map((c) => c.label);
    assert.ok(labels.includes('apartment-light-fixture'), 'overlays transparent bulb+wire+switch fixture');
    assert.ok(labels.includes('apartment-switch-off'), 'mounts physical switch-down sprite');
    const rootDir = join(import.meta.dirname, '..');
    for (const s of [2, 3]) {
      assert.ok(existsSync(join(rootDir, `public/assets/homes/apartment/${APARTMENT.lightFixture.piece}@${s}x.webp`)), `ships @${s}x transparent fixture`);
      assert.ok(existsSync(join(rootDir, `public/assets/homes/apartment/${APARTMENT.switchOff.piece}@${s}x.webp`)), `ships @${s}x switch-off art`);
    }

    const vOff = homesFeature.verbsFor(targets.lightSwitch, eng);
    assert.equal(vOff[0].id, 'apartment_light_toggle');
    assert.equal(vOff[0].label, APARTMENT_ROOM_TEXT.switchOffVerb);

    assert.equal(homesFeature.runVerb(targets.lightSwitch, 'apartment_light_toggle', eng), true);
    assert.equal(scene.background.bulbOn, false);
    assert.equal(scene.background.switchOffSpr.visible, true, 'switch toggle flips DOWN when light is off');
    assert.equal(scene.background.bulbBox.homeLight, null, 'clears light emitter when switched off');
    assert.equal(eng._saves(), 1);
    assert.ok(eng._sounds.includes('CLICK_SUCCESS'));
    assert.equal(homesFeature.save().apartment.bulb, false);

    // Visitor scene sees bulb off when owner saved bulb: false.
    const visitOff = visitorHomeScene(eng, { owner: { id: 1, name: 'Test' }, homes: { apartment: { ...apartmentDecorSeed(), bulb: false, placed: [] } } }, 'apartment');
    assert.equal(visitOff.background.bulbOn, false);
    assert.equal(visitOff.background.switchOffSpr.visible, true, 'visitor also sees switch flipped DOWN');
    assert.equal(visitOff.background.bulbBox.homeLight, null);

    // Flip back on.
    const vOn = homesFeature.verbsFor(targets.lightSwitch, eng);
    assert.equal(vOn[0].label, APARTMENT_ROOM_TEXT.switchOnVerb);
    assert.equal(homesFeature.runVerb(targets.lightSwitch, 'apartment_light_toggle', eng), true);
    assert.equal(scene.background.bulbOn, true);
    assert.ok(scene.background.bulbBox.homeLight);
    assert.equal(homesFeature.save().apartment.bulb, true);
  });
});
