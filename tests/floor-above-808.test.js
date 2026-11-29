/**
 * Report #808, Austin's ruling: from a lower floor of a house, draw the floor above (its rugs,
 * Doors, machines and stacks) and let a jump look up at it, as Glitch's one tall house did.
 * glitch-GameServerJS locations/inc_homes.js homes_get_floor_bounds 373-400 stacks every floor a
 * storey apart in one location, so a Shortcut to Urth on the second floor was on screen from the
 * ground floor whenever CameraMan (bounded only by the location) reached it. The remake drew the
 * floor above's walls and boards (#762) but nothing that stood on it, and the camera stopped at
 * the room's top (world y 0), so a jump moved it about 5 px.
 * Run: node --test tests/floor-above-808.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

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

const { floorAbove, floorAboveIndex, interiorLook, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=178e440f');
const { INTERIOR, createHomeDecorState, floorRestY } = await import('../public/js/home-decor.js?v=7b946875');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=4454e266');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=bbc76c13');
const { cameraTargetY } = await import('../public/js/movement.js?v=f4be1a05');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const RUG = { classTsid: 'furniture_rug', upgradeId: 310 };

/** A house of `n` floors built as the game builds them, a Shortcut to Urth on the second floor at room x 800. */
function house(n) {
  const ground = createHomeDecorState({});
  const fs = createFloorsState({}, ground);
  for (let f = 1; f < n; f += 1) {
    const top = f === 1 ? ground : fs.upper[f - 2];
    top.placed.push({ id: top.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    assert.equal(noteDoorPlaced(fs, f - 1, top.nextId - 1).ok, true);
    assert.equal(addFloor(fs, ground).ok, true);
  }
  const second = fs.upper[0];
  if (second) second.placed.push({ id: second.nextId++, ...RUG, slot: 'rug', x: 800, y: INTERIOR.floorY, facingRight: true, z: 0, on: null });
  return { ground, fs, floor: (i) => (i ? fs.upper[i - 1] : ground) };
}

function visit(h, floor) {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, register: () => { throw new Error('nothing upstairs is a target'); } };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
  const homes = { cult: { items: [] }, backYard: { items: [] }, decor: h.ground, floors: { upper: h.fs.upper, links: h.fs.links } };
  return visitorHomeScene(engine, { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes }, 'interior', { floor });
}

const all = (node, out = []) => {
  for (const k of node.children || []) {
    out.push(k);
    all(k, out);
  }
  return out;
};

describe('#808: the floor above, seen from below', () => {
  it('floorAboveIndex names the floor over each floor (0 on the top floor)', () => {
    const h = house(3);
    assert.deepEqual([0, 1, 2].map((i) => floorAboveIndex(h.fs, h.ground, h.floor(i))), [1, 2, 0]);
    assert.equal(floorAbove(h.fs, h.ground, h.ground), h.fs.upper[0]);
  });

  it('the ground floor draws the second floor\'s rug one storey up, never as a target (fails before)', () => {
    const h = house(2);
    const scene = visit(h, 0);
    const up = scene.background.upstairs;
    assert.ok(up, 'a layer for what stands upstairs');
    const room = roomPieces(h.ground, { floorY: INTERIOR.floorY, leftOpen: true, above: h.fs.upper[0] });
    assert.equal(up.y, -room.pitch, 'one storey (475 px) up');
    assert.equal(room.pitch, 475);
    const item = h.fs.upper[0].placed.find((p) => p.classTsid === RUG.classTsid);
    const rug = all(up).find((k) => k.furnitureId === item.id && k.x === 800);
    assert.ok(rug, 'the Shortcut to Urth is drawn');
    assert.ok(rug.y >= INTERIOR.floorY && rug.y <= INTERIOR.floorFront + 4, `on its own floor's boards (${rug.y})`);
    assert.ok(rug.y + up.y < INTERIOR.ceilingY, 'lifted one storey, over this room\'s ceiling');
    const door = up.children.find((k) => k.x === 600 && !('furnitureId' in k));
    assert.ok(door, 'the Door down drawn in its own art');
    assert.equal(up.eventMode, 'none');
    assert.equal(up.interactiveChildren, false);
    assert.ok(scene.background.cameraTopReach > 0, 'the camera may rise above the room');
    assert.equal(scene.background.cameraTopReach, -room.top);
  });

  it('the second floor of three draws the third; the top floor draws nothing over it', () => {
    const h = house(3);
    assert.ok(visit(h, 1).background.upstairs, 'second floor');
    // (A fake display answers any name: ask whether the scene set it.)
    const top = visit(h, 2).background;
    assert.equal('upstairs' in top, false);
    assert.equal('cameraTopReach' in top, false, 'the top floor keeps its camera');
    assert.equal('upstairs' in visit(house(1), 0).background, false, 'a one-floor house');
  });

  it('your own floors draw it with the stacks, machines and bot the save keeps upstairs; a visit without them', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /interiorBackground\(engine, \{ yard: true, upstairs: 'own' \}\)/, 'your ground floor');
    assert.match(homes, /interiorBackground\(engine, \{ upstairs: 'own' \}\)/, 'your second floor');
    assert.match(homes, /interiorBackground\(shim, \{ yard: true, upstairs: 'visit' \}\)/);
    assert.match(homes, /interiorBackground\(shim, \{ upstairs: 'visit' \}\)/);
    assert.match(homes, /kept: kind === 'own'/);
  });

  it('a jump from the ground floor looks up at the second floor\'s boards, as the tall house let it (fails before)', () => {
    const game = read('public/game.js');
    assert.match(game, /function cameraTopLimit\(\) \{\n  const reach = Number\(bgLayer\?\.cameraTopReach\);/);
    assert.match(game, /cameraTargetY\(player\.y \+ cameraLook\.y, streetH, LOCATION_VIEW_H, anchor, cameraTopLimit\(\)\)/);
    assert.match(game, /-cameraTopLimit\(\), Math\.max\(0, activeCameraWorldHeight/);
    const reach = -roomPieces(house(2).ground, { floorY: INTERIOR.floorY, leftOpen: true, above: house(2).fs.upper[0] }).top;
    const upperLine = INTERIOR.floorY - 475;
    // A plain jump's apex (js/avatar-step.js: 142.5 px) at the 408 px view (small windows) and 1440x727's 600.
    for (const view of [408, 600]) {
      const look = interiorLook({ view }).walk;
      const apex = cameraTargetY(INTERIOR.floorY - 142.5 + look, 660, view, 0.75, reach);
      const rest = cameraTargetY(INTERIOR.floorY + look, 660, view, 0.75, reach);
      assert.ok(apex < upperLine - 20, `view ${view}: the floor above's rugs are in view at the apex (camera top ${apex})`);
      assert.equal(rest, cameraTargetY(INTERIOR.floorY + look, 660, view, 0.75, 0), `view ${view}: standing, the framing is unchanged`);
      assert.ok(rest - apex > 100, `view ${view}: the camera follows the jump up (${rest} to ${apex})`);
    }
  });
});
