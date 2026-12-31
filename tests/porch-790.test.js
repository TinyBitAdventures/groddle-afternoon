/**
 * Report #790 (the home street part): players could not stand on the raised porches and steps of their
 * house. In Glitch the house was furniture (items/furniture_chassis.js, its own getFurnitureBaseGeo has
 * no plats) and six styles add standing lines on the home street (items/catalog_furniture.js
 * furniture_chassis 3334-3523: Frog, Creepy, Firebog, Whimsy, Shipwreck, Bone; the Firebog House's
 * step at y -60, porch -135, branches -205 to -230), put on the street with the house
 * (include/furniture.js applyUpgrade 50-68, getPlatsAndWalls mirroring them for a house facing left).
 * The remake's home street had one ground line and the #772 plats build skipped the house. Now
 * tools/furniture-plats/build.mjs keeps the house styles' lines and home-house.js houseLines puts them
 * on the owner's home street (homes-feature.js streetBackground), for the owner and visitors.
 * Run: node --test tests/porch-790.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { STREET_GROUND_Y, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=90586b71');
const { FURNITURE_PLATS } = await import('../public/js/furniture-plats-data.js?v=c15fdb7d');
const { HOUSE_LINE_PREFIX, HOUSE_STYLES, houseLines } = await import('../public/js/home-house.js?v=2bd26d01');
const { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=bc7656c0');

const G = STREET_GROUND_Y;

function sceneEngine() {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
}

const view = (house) => ({
  owner: { id: 7, name: 'Owner' },
  home: { style: 'firebog', house },
  homes: { cult: { items: [] }, backYard: { items: [] }, decor: { wallSegments: 9, placed: [] } },
});

function walk(body, lines, frames, worldW) {
  const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: G });
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW, ground });
  }
  return body;
}

describe('#790 the house\'s porches and steps are lines on the home street', () => {
  it('the plats data keeps the six house styles\' standing lines, source-exact (Firebog: step -60, porch -135, branches)', () => {
    const ups = FURNITURE_PLATS.furniture_chassis?.upgrades || {};
    assert.ok(ups['220']?.length, 'no chassis lines');
    assert.deepEqual(ups['220'].map((r) => r.slice(0, 4)), [[32, -60, 97, -59], [-43, -136, 17, -134], [-109, -230, -24, -205], [-24, -205, 74, -205], [74, -205, 133, -229]]);
    assert.deepEqual(Object.keys(ups).sort(), ['201', '213', '220', '249', '709', '711']);
    // The Cottage (no base plats), Tiny Hominid, House of Orient and Tipi Tent added none: the tent still adds none, and the
    // first three have their roof alone (W385, tests/house-roofs.test.js).
    assert.deepEqual(houseLines('tipi', 0, G), []);
    for (const id of ['cottage', 'hominid', 'orient']) assert.ok(houseLines(id, 0, G).every((l) => l.roof === true), id);
  });

  it('houseLines stands them from the house\'s foot, mirrored for a house facing left', () => {
    const left = houseLines({ chassis: 'firebog', facingRight: false }, 1000, G);
    assert.deepEqual(left[0], { id: `${HOUSE_LINE_PREFIX}0`, x1: 903, y1: G - 59, x2: 968, y2: G - 60, pc_perm: -1, item_perm: -1, reachOpen: true });
    const right = houseLines({ chassis: 'firebog', facingRight: true }, 1000, G);
    assert.deepEqual([right[0].x1, right[0].x2, right[0].y1], [1032, 1097, G - 60]);
    assert.equal(HOUSE_STYLES.firebog.upgradeId, '220');
  });

  it('the home street carries them (the owner\'s house, seen by a visitor too) and a jump lands on the step', () => {
    const house = { chassis: 'firebog', facingRight: false };
    const scene = visitorHomeScene(sceneEngine(), view(house), 'street');
    const lines = scene.platforms || scene.background.platformsScreen;
    assert.ok(lines.some((l) => l.id === 'home-ground'), 'the walk line stays');
    const own = lines.filter((l) => String(l.id).startsWith(HOUSE_LINE_PREFIX));
    // The house's foot on the street: the lines are houseLines at one x, on the walk line.
    const x = own[0].x2 - houseLines(house, 0, G)[0].x2;
    assert.ok(x > 0);
    assert.deepEqual(own, houseLines(house, x, G));
    const step = own[0];
    const mid = Math.round((step.x1 + step.x2) / 2);
    const body = walk({ x: mid, y: G, vx: 0, vy: JUMP_SPEED, onGround: false }, lines, 120, scene.width || 4000);
    assert.equal(body.onGround, true);
    assert.ok(Math.abs(body.y - (G - 60)) <= 1, `on the step (y ${body.y}, ground ${G})`);
  });

  it('a Cottage street is the walk line and the Cottage\'s roof (W385)', () => {
    const scene = visitorHomeScene(sceneEngine(), view({ chassis: 'cottage', facingRight: false }), 'street');
    const lines = scene.platforms || scene.background.platformsScreen;
    assert.deepEqual(lines.filter((l) => !l.roof).map((l) => l.id), ['home-ground']);
    assert.equal(lines.filter((l) => l.roof).length, houseLines('cottage').length);
  });
});
