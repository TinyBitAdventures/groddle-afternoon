/**
 * Lane neonfix: 39215a8 culled entityLayer's children (game.js cullEntities) but checked them again
 * only when the camera moved 64 px or the layer's child count changed. An entity that moves on its
 * own (another player, a wandering animal, a walking NPC) walked into a still camera's view culled,
 * and stayed undrawn until the camera moved. Now each entity is culled by its own position every
 * frame.
 *
 * Run: node --test tests/entity-cull-walk-in.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

/** One top-level function out of game.js by name. */
function fnSource(name) {
  const at = game.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} in game.js`);
  let depth = 0;
  for (let i = game.indexOf('{', at); i < game.length; i++) {
    if (game[i] === '{') depth++;
    else if (game[i] === '}' && --depth === 0) return game.slice(at, i + 1);
  }
  throw new Error(`unclosed ${name}`);
}

class Container {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.visible = true;
    this.culled = false;
    this.destroyed = false;
  }
}
class Sprite extends Container {}

/** game.js cullEntities with its globals stood in (the camera-gate state of 39215a8 declared too). */
function makeCull() {
  const body = `
    let entityLayer = null, bgLayer = null, player = null;
    var entityCullLast = null, entityCullBg = null, entityCullCount = -1;
    ${fnSource('cullEntities')}
    return { set(s) { entityLayer = s.entityLayer; bgLayer = s.bgLayer; player = s.player; }, cullEntities };`;
  return new Function('PIXI', body)({ Sprite });
}

describe('neonfix: entities walking into a still view are drawn', () => {
  const VIEW = [0, 0, 1000, 600];

  it('a wandering animal (sprite) walking in from far away is unculled with the camera still', () => {
    const { set, cullEntities } = makeCull();
    const animal = new Sprite(3000, 400);
    set({ entityLayer: { children: [animal], destroyed: false }, bgLayer: {}, player: null });
    cullEntities(...VIEW);
    assert.equal(animal.culled, true, 'far off: culled');
    animal.x = 600;
    cullEntities(...VIEW);
    assert.equal(animal.culled, false, 'in view, camera unmoved: drawn');
  });

  it('another player (a container) walking in is unculled, and culled again walking out', () => {
    const { set, cullEntities } = makeCull();
    const friend = new Container(-2500, 300);
    const tree = new Sprite(400, 500);
    set({ entityLayer: { children: [tree, friend], destroyed: false }, bgLayer: {}, player: null });
    cullEntities(...VIEW);
    assert.equal(friend.culled, true);
    assert.equal(tree.culled, false);
    for (let x = -2500; x <= 200; x += 40) {
      friend.x = x;
      cullEntities(...VIEW);
    }
    assert.equal(friend.culled, false, 'arrived on screen undrawn');
    friend.x = 4000;
    cullEntities(...VIEW);
    assert.equal(friend.culled, true, 'walked off: culled again');
  });

  it('the player and world-space group containers at (0,0) are never culled', () => {
    const { set, cullEntities } = makeCull();
    const me = new Sprite(9000, 0);
    const group = new Container(0, 0);
    group.culled = true;
    set({ entityLayer: { children: [me, group], destroyed: false }, bgLayer: {}, player: me });
    cullEntities(5000, 0, 1000, 600);
    assert.equal(me.culled, false);
    assert.equal(group.culled, false);
  });
});
