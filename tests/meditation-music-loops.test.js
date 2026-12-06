/**
 * Live chat 2026-12-04 (Sporkbender): the meditation music stopped partway through a meditation.
 * focusing_orb.js 1941-1944 (focused), 2007 (standing) and 2113 (transcendental) start the track with
 * pc.announce_music(key, 10): ten loops, so it plays the whole session. Ours played it once
 * (meditation-feature.js begin: playCue without loop), and a 27.8 s track ran out under Clearer Mind's
 * 37.5 s. Now it loops and stops when the meditation ends (any action still ends it, #814).
 * Run: node --test tests/meditation-music-loops.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFeatureHost } from '../public/js/feature-host.js?v=eefaa9f0';
import { createInventory } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=4fd24b95';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=7e901793';


const feature = readFileSync(new URL('../public/js/features/meditation-feature.js', import.meta.url), 'utf8');

class FxObj {
  constructor() {
    this.children = [];
    this.anchor = { set() {} };
    this.position = { set() {} };
  }
  addChild(c) { this.children.push(c); return c; }
  removeChild() {}
  destroy() {}
  play() {}
}
const FAKE_PIXI = {
  Container: FxObj,
  AnimatedSprite: FxObj,
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  ImageSource: class { on() {} emit() {} },
  Texture: class { constructor(o) { Object.assign(this, o); } },
};

function fakeEngine() {
  const activity = [];
  return {
    activity,
    started: true,
    pc: { energy: 40, mood: 30, xp: 0, imagination: 0, energyMax: 100 },
    inv: createInventory({ focusing_orb: 1, tinkertool: 1 }),
    toolState: createToolConditionState(),
    learnedSkills: ['meditativearts_1'],
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, pivot: { y: 0 }, height: 96 },
    street: { label: 'Hechey Track', hubId: '56', hubName: 'Groddle Forest' },
    streetTsid: 'GLI2V0UN7RD1T2J',
    param: () => null,
    setData() {},
    toast() {},
    pushActivity: (line) => activity.push(line),
    updateHud() {},
    save() {},
    achievement() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    travelGate: () => ({ ok: true }),
    metabolicGate: () => ({ ok: true }),
    closeMap() {},
    acting: () => false,
    busy: () => false,
    cues: [],
    playCue(url, opts = {}) {
      const cue = { url, opts, stopped: 0 };
      this.cues.push(cue);
      return Promise.resolve(() => { cue.stopped += 1; });
    },
    floatText() {},
    PIXI: FAKE_PIXI,
    fxLayer: new FxObj(),
    questState: { active: {} },
  };
}


const tick = () => new Promise((r) => setTimeout(r, 0));

describe('the meditation track loops for the whole meditation', () => {
  for (const verbId of ['meditate', 'focus_energy', 'focus_mood']) {
    it(`${verbId}: the cue loops, and an action ends the meditation and its music`, async () => {
      const host = createFeatureHost([meditationFeature]);
      const engine = fakeEngine();
      engine.learnedSkills = ['meditativearts_1', 'meditativearts_2', 'meditativearts_3', 'focused_meditation_1'];
      const prevPixi = globalThis.PIXI;
      globalThis.PIXI = FAKE_PIXI;
      try {
        meditationFeature._mpReset();
        meditationFeature.restore({});
        assert.equal(host.runPackVerb('focusing_orb', verbId, engine, 'meditation'), true, verbId);
        await tick();
        assert.equal(engine.cues.length, 1);
        assert.equal(engine.cues[0].opts.loop, true, `${engine.cues[0].url} loops`);
        assert.equal(engine.cues[0].stopped, 0, 'playing while meditating');
        host.collect('onPlayerActed', { kind: 'repair', classTsid: 'tinkertool' }, engine);
        assert.equal(meditationFeature._session(), null, 'the action ended it');
        assert.equal(engine.cues[0].stopped, 1, 'and stopped the music');
      } finally {
        globalThis.PIXI = prevPixi;
        meditationFeature._mpReset();
      }
    });
  }

  it('the transcendental radiation loops its track too', () => {
    const i = feature.indexOf('TRANSCENDENTAL_MEDITATION_02.mp3');
    assert.ok(i > 0);
    assert.match(feature.slice(i, i + 300), /playCue\(music, \{ volume: 0\.55, loop: true \}\)/);
  });
});
