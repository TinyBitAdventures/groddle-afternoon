/**
 * #1271: a guest in an apartment walked through the balcony's left wall. Its walls were the owner's
 * keepInsideWalls clamp alone (homes-feature, run only in the owner's own room; apartmentBackground left
 * root.barriers empty), so a guest went past x 200 off the balcony floor's end (js/apartment.js), fell
 * with x >= 8 (no street hand-over, js/balcony-jump.js) to the room's bottom, y 1552; a Follow put the
 * owner there and the clamp held them; /stuck at home kept the feet's y. Now: real walls in the room's
 * geometry for owner and guest (apartmentWalls; the treehouse's right end too), anything under the room
 * is out (fallenOffBalcony hands over), and /stuck's door arrival drops the kept y.
 *
 * Run: node --test tests/apartment-walls-1271.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');

const { APARTMENT, apartmentCameraLeft, apartmentFloorLines, apartmentLedgeLines, apartmentLedgeY, apartmentOutside } = await import('../public/js/apartment.js?v=c97b6d7a');
const { TOWERS } = await import('../public/js/tower-floors.js?v=8126f02d');
const { QUARTERS } = await import('../public/js/quarter.js?v=16fc30c2');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=d4ce7002');
const { applyStreetIndex } = await import('../public/js/street-loader.js?v=d2ec8002');
const { barriersScreen } = await import('../public/js/street-model.js?v=4ded635c');
const { TREEHOUSE } = await import('../public/js/treehouse.js?v=86d4ffbc');
const { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=91deacc2');
const jump = await import('../public/js/balcony-jump.js?v=9d9c4b69');
const { balconyJumpFeature, _balconyJumpState, _resetBalconyJump } = await import('../public/js/features/balcony-jump-feature.js?v=15490bf7');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD2 = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)
const OPEN = QUARTERS.filter((q) => q.style === 'apartment').map((q) => TOWERS.find((t) => t.id === q.tower));
const A = APARTMENT;
/** High Jumper I (x0.907, 116 px): the jump most players have from the tutorial; High Jumper II is x1. */
const HIGH_JUMPER_1 = 0.907;

// The street loader reads the built street files (no fetch in Node): serve them from public/.
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).replace(/^https?:\/\/[^/]+\//, '').replace(/^\//, '').split('?')[0];
  try {
    return new Response(readFileSync(join(root, 'public', path), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch {
    return new Response('{}', { status: 404 });
  }
};
after(() => { globalThis.fetch = fetchBefore; });
applyStreetIndex(JSON.parse(read('assets/streets/index.json')));

function homeEngine(player = { x: 0, y: 620 }) {
  const registered = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player,
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

// ---- #1271 (trace 2026-12-13): guest vs owner apartment walls; the space under the room; /stuck there.
const plats = (bg) => bg.platformsScreen;
const worldH = A.height + A.air.depth; // 1552: the stuck press's y
function walk(body, bg, dir, frames, eachFrame = () => {}) {
  const ground = (x, y, vy) => avatarGround(plats(bg), x, y, vy, { bottom: worldH });
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir, NORMAL_BUFF);
    // As game.js steps the avatar: the scene's walls through barriersScreen (scene bounds start at 0, 0).
    const barriers = barriersScreen({ bounds: { l: 0, t: 0 }, barriers: bg.barriers || [] });
    stepAvatar(body, { platforms: plats(bg), barriers, worldW: A.width, worldL: bg.worldLeft, worldH, ground });
    eachFrame(body);
    if (jump.fallenOffBalcony(body)) break;
  }
  return body;
}
const OWNER = { apartmentAt: { street: GT2, lot: 130, label: '130 Gregarious Towers', hall: 'Gregarious Towers, floor 1' }, apartment: { placed: [] } };

describe('#1271 apartment: guest and owner geometry', () => {
  it('a guest walking left along the balcony floor is held at the bed\'s end, as the owner is (no walk through the wall)', () => {
    const v = visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Ada' }, homes: { apartment: { placed: [] } } }, 'apartment');
    // The visitor's page runs no keepInsideWalls (homes-feature onTick: the owner's own `scene` only);
    // its walls are the scene's barriers, which apartmentBackground leaves empty.
    const body = walk({ x: A.walkLeft + 10, y: A.balcony.y, vx: 0, vy: 0, onGround: true }, v.background, -1, 240);
    assert.ok(body.x >= A.walkLeft - 1 && body.y <= A.balcony.y + 1, `guest went through the wall to (${Math.round(body.x)}, ${Math.round(body.y)})`);
  });

  it('the owner, put in the space under the room (Follow), can get out', () => {
    homesFeature.restore(OWNER, homeEngine());
    const p = { x: 1150.55, y: worldH, vx: 0, vy: 0, onGround: true };
    const eng = homeEngine(p);
    const scene = homesFeature.homeScene('interior', eng);
    scene.spawnTargets();
    const body = walk(p, scene.background, -1, 900, () => homesFeature.onTick(16, Date.now(), eng));
    assert.ok(jump.fallenOffBalcony(body) || body.y < A.height, `trapped at (${Math.round(body.x)}, ${Math.round(body.y)}), clamped at the room's walkLeft ${A.walkLeft}`);
  });

  it('/stuck at home (refreshHomeScene arrive door) puts you at the door\'s floor, not at the y you stood on', () => {
    const game = read('game.js');
    const m = game.match(/async refreshHomeScene\(opts = \{\}\) \{[\s\S]*?\n  \},/);
    assert.ok(m, 'found refreshHomeScene');
    // keepY (#1008) is spread before opts; a door arrival passes no spawnY, so the kept feet y would win.
    const keep = m[0].match(/const keepY = ([^;]+);/);
    assert.ok(keep, 'found keepY');
    const keepY = new Function('opts', 'player', `return ${keep[1]};`);
    const standing = { x: 1150, y: worldH, onGround: true };
    assert.deepEqual(keepY({ arrive: 'door', spawnX: undefined }, standing), {}, '/stuck (arrive door) keeps no y');
    assert.deepEqual(keepY({}, standing), { spawnY: worldH }, 'a rebuild in place keeps the y (#1008)');
  });
});

describe('#1271 the player\'s way: through the wall, then right', () => {
  it('a guest who steps back right just past the wall lands in the space under the room, not handed to the street', () => {
    const v = visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Ada' }, homes: { apartment: { placed: [] } } }, 'apartment');
    const body = { x: A.walkLeft + 10, y: A.balcony.y, vx: 0, vy: 0, onGround: true };
    walk(body, v.background, -1, 40); // through the wall and off the floor's end (x 120)
    walk(body, v.background, 1, 400); // then right, as the player jumped right
    assert.ok(!(body.y >= worldH - 1 && body.onGround), `guest standing under the room at (${Math.round(body.x)}, ${Math.round(body.y)})`);
  });
});

describe('#1271 the treehouse\'s right end holds a guest too', () => {
  it('its walls (owner and guest) close the room at walkRight, by the door', () => {
    const v = visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Ada' }, homes: { treehouse: { placed: [] } } }, 'treehouse');
    const bg = v.background;
    assert.ok((bg.barriers || []).some((w) => w.id === 'treehouse-right-wall'), 'a right wall in the scene\'s own geometry');
    const barriers = barriersScreen({ bounds: { l: 0, t: 0 }, barriers: bg.barriers });
    const body = { x: TREEHOUSE.walkRight - 20, y: 620, vx: 0, vy: 0, onGround: true };
    const ground = (x, y, vy) => avatarGround(bg.platformsScreen, x, y, vy, { bottom: bg.worldH });
    for (let i = 0; i < 200; i += 1) {
      steerBody(body, 1, NORMAL_BUFF);
      stepAvatar(body, { platforms: bg.platformsScreen, barriers, worldW: TREEHOUSE.width, worldL: bg.worldLeft, worldH: bg.worldH, ground });
    }
    assert.ok(body.x <= TREEHOUSE.walkRight + 1, `guest walked to x ${Math.round(body.x)} past the room's right end ${TREEHOUSE.walkRight}`);
  });
});
