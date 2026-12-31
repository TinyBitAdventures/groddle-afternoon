/**
 * I1312, I1362 (Austin 2026-12-31): the Disco Ball turns and throws soft spots of light, with no flashing, still
 * under reduced motion and fewer on phones.
 * Run: node --test tests/disco-light-i1362.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { DISCO_TURN_S, createDiscoLight, discoSpots, spotAt } from '../public/js/disco-light.js?v=c86cd5ad';

const ROOM = { x: 800, y: 180, l: 50, r: 1550, top: 60, floor: 495, bottom: 569 };
const at = (spot, s) => ({ ...spotAt(spot, (s / DISCO_TURN_S) * Math.PI * 2, ROOM, {}) });

describe('the spots', () => {
  it('stay on the wall and the floor of the room', () => {
    for (const spot of discoSpots()) {
      for (let s = 0; s < DISCO_TURN_S; s += 0.5) {
        const p = at(spot, s);
        if (!p.a) continue;
        assert.ok(p.x > ROOM.l && p.x < ROOM.r && p.y > ROOM.top && p.y < ROOM.bottom, JSON.stringify(p));
        assert.ok(p.a <= 1);
      }
    }
  });

  it('never flash: no spot grows or loses more than a little of its light in a tenth of a second', () => {
    let most = 0;
    for (const spot of discoSpots()) {
      for (let s = 0; s < DISCO_TURN_S; s += 0.1) most = Math.max(most, Math.abs(at(spot, s + 0.1).a - at(spot, s).a));
    }
    assert.ok(most < 0.12, `most ${most}`);
  });

  it('the light of the whole room stays even', () => {
    const spots = discoSpots();
    const sums = [];
    for (let s = 0; s < 12; s += 0.1) sums.push(spots.reduce((n, spot) => n + at(spot, s).a, 0));
    const mean = sums.reduce((a, b) => a + b, 0) / sums.length;
    for (const n of sums) assert.ok(Math.abs(n - mean) / mean < 0.12, `${n} beside ${mean}`);
  });

  it('phones get far fewer', () => {
    assert.ok(discoSpots({ lite: true }).length <= discoSpots().length * 0.4);
  });
});

describe('the drawn light', () => {
  const saved = globalThis.document;
  afterEach(() => {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  });
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
  class Obj {
    constructor() {
      this.children = [];
      this.anchor = { set() {} };
      this.scale = { set: (x, y) => { this.sx = x; this.sy = y; } };
    }
    addChild(c) { this.children.push(c); }
  }
  const PIXI = { Container: Obj, Sprite: Obj, Texture: { from: () => ({}) } };

  it('moves with time, and stands still under reduced motion', () => {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    const light = createDiscoLight(PIXI, ROOM);
    const shot = () => light.view.children.map((s) => [s.visible, s.x, s.y, s.alpha].join()).join('|');
    light.tick(1000);
    const a = shot();
    light.tick(4000);
    assert.notEqual(shot(), a);
    light.tick(5000, { still: true });
    const b = shot();
    light.tick(90000, { still: true });
    assert.equal(shot(), b);
    assert.equal(light.view.eventMode, 'none');
  });

  it('no page or no canvas: no light, no error', () => {
    delete globalThis.document;
    assert.equal(createDiscoLight(PIXI, ROOM), null);
  });

  it('only the ball lights the room', () => {
    const src = readFileSync(new URL('../public/js/features/host-event-feature.js', import.meta.url), 'utf8');
    assert.equal(src.match(/lightDisco\(engine/g).length, 2, 'its definition and one call');
    assert.match(src.slice(src.indexOf("if (def.id === 'disco_ball')")).slice(0, 700), /lightDisco\(engine/);
  });
});
