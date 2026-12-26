/**
 * #1532: the Edit button on your home street's signpost (#1462) was a dark square with a white pencil
 * on the post's lighter wood, and it pulled the eye. At rest it is now only the pencil, cut into the
 * post in the post's own dark rim colour; the full button (dark square, white pencil) shows while the
 * arm is hovered (game.js setSignpostHover lights its glow, the session's tick follows it).
 *
 * Runs the real session (home-street-mp-feature with homes-feature's street) on a fake Pixi, as
 * home-signpost-after-visit does.
 * Run: node --test tests/signpost-edit-quiet-1532.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { homeStreetMpFeature, signpostEditButton, SIGN_EDIT_QUIET } from '../public/js/features/home-street-mp-feature.js?v=3b9eea9a';
import { homesFeature } from '../public/js/features/homes-feature.js?v=5e81c32d';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const ME = { id: 1, name: 'Bo' };
const ADA = { id: 7, name: 'Ada' };
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** A Graphics that remembers the colours it was filled with. */
class PaintedGraphics extends Display {
  constructor() {
    super();
    const self = this;
    this.fills = [];
    const shape = { fill(o) { self.fills.push(o?.color); return self; } };
    this.rect = () => shape;
    this.poly = () => shape;
    return this;
  }
}

function find(node, label) {
  if (!node) return null;
  if (node.label === label) return node;
  for (const c of node.children || []) {
    const hit = find(c, label);
    if (hit) return hit;
  }
  return null;
}

describe('#1532: the signpost Edit button is quiet until hovered', () => {
  it('at rest only the pencil shows, in the post\'s dark wood, not white', () => {
    const PIXI = { ...fakePixi, Container: Display, Graphics: PaintedGraphics };
    const edit = signpostEditButton(PIXI);
    assert.equal(edit.quiet.visible, true);
    assert.equal(edit.bg.visible, false, 'no button square at rest');
    assert.equal(edit.pencil.visible, false, 'no white pencil at rest');
    assert.ok(edit.quiet.fills.length > 0 && edit.quiet.fills.every((c) => c === SIGN_EDIT_QUIET));
    assert.equal(SIGN_EDIT_QUIET, 0x2d2521, 'signpost_post.png\'s dark rim');
    assert.ok(edit.pencil.fills.every((c) => c === 0xffffff), 'the hovered pencil is the button\'s white');
    edit.setLoud(true);
    assert.deepEqual([edit.quiet.visible, edit.bg.visible, edit.pencil.visible], [false, true, true]);
    edit.setLoud(false);
    assert.deepEqual([edit.quiet.visible, edit.bg.visible, edit.pencil.visible], [true, false, false]);
  });

  describe('on your own street', () => {
    const saved = {};
    let engine;
    let home;

    before(() => {
      for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
      globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.PIXI = fakePixi;
      globalThis.fetch = async (url) => {
        const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
        const out = path === `homes/${ME.id}/street` ? { signpost: [{ position: 0, ...ADA }], poles: [], restores: [] } : {};
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
      };
      const client = { state: 'online', me: ME, on: () => () => {}, send: () => true };
      home = { inHome: false, room: 'street', style: 'meadow' };
      const entityLayer = new Display();
      engine = {
        mode: 'multiplayer',
        started: true,
        PIXI: fakePixi,
        entityLayer,
        streetTsid: 'GLI32N0F1UD1532',
        player: { x: 100, y: 870 },
        inv: [],
        pc: { name: ME.name },
        query: (hook) => (hook === 'realtimeClient' ? client : null),
        param: () => null,
        homeContext: () => home,
        setData() {},
        toast() {},
        pushActivity() {},
        achievement() {},
        save() {},
        register(t) { return t; },
      };
      homeStreetMpFeature.onTick(16, 1, engine);
    });

    after(() => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    });

    it('the button follows its arm\'s hover glow', async () => {
      home = { inHome: true, room: 'street', style: 'meadow' };
      homesFeature.homeScene('street', engine).spawnTargets();
      engine.streetTsid = 'RH_HOME_EXT';
      homeStreetMpFeature.onTick(16, 1000, engine);
      await wait(5);
      homeStreetMpFeature.onTick(16, 2000, engine);
      const button = find(engine.entityLayer, 'signpost-edit-button');
      assert.ok(button, 'the owner\'s post has its Edit button');
      const quiet = find(button, 'signpost-edit-quiet');
      const bg = find(button, 'signpost-edit-bg');
      const glow = find(button, 'sign-glow');
      assert.ok(quiet && bg && glow);
      assert.deepEqual([quiet.visible, bg.visible], [true, false], 'quiet at rest');
      glow.visible = true; // game.js setSignpostHover on the Edit arm
      homeStreetMpFeature.onTick(16, 2010, engine);
      assert.deepEqual([quiet.visible, bg.visible], [false, true], 'the full button while hovered');
      glow.visible = false;
      homeStreetMpFeature.onTick(16, 2020, engine);
      assert.deepEqual([quiet.visible, bg.visible], [true, false], 'quiet again when the pointer leaves');
    });
  });
});
