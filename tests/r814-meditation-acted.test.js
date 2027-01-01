/**
 * #814: any action ends meditation, as in Glitch (Austin 2026-11-29, calls: "end").
 * Source: glitch-GameServerJS players/player.js 1832-1883 performPostProcessing: any player message
 * but meditation_ok_verbs (meditate, focus_energy, focus_mood, radiate) ended meditation, even opening
 * an item's menu; items/focusing_orb.js 623-644 cancelAnyMeditation paid what the session had earned.
 * Remake: game.js playerActed (features.collect('onPlayerActed')) at the pack card verbs, the pack's
 * own buttons, the F eat picker, Make and its batch timer and the world verb menus;
 * features/meditation-feature.js onPlayerActed ends the session ('interrupted', reward and all).
 * Before: only movement or engine.acting() ended it, so a Tinkertool repair ran while meditating.
 * Run: node --test tests/r814-meditation-acted.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=ac6fe8b3';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const body = (name) => {
  const i = game.indexOf(`\nfunction ${name}(`);
  assert.ok(i >= 0, name);
  return game.slice(i, game.indexOf('\n}\n', i));
};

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
    playCue: () => Promise.resolve(() => {}),
    floatText() {},
    PIXI: FAKE_PIXI,
    fxLayer: new FxObj(),
    questState: { active: {} },
  };
}

/** Meditate for `secs`, then send one playerActed act through the host; returns the engine. */
function meditateThen(act, secs = 40) {
  const host = createFeatureHost([meditationFeature]);
  const engine = fakeEngine();
  const realNow = Date.now;
  const prevPixi = globalThis.PIXI;
  globalThis.PIXI = FAKE_PIXI;
  const start = realNow();
  try {
    Date.now = () => start;
    meditationFeature.restore({});
    assert.equal(host.runPackVerb('focusing_orb', 'meditate', engine, 'meditation'), true);
    assert.ok(meditationFeature._session(), 'meditating');
    Date.now = () => start + secs * 1000;
    host.collect('onPlayerActed', act, engine);
  } finally {
    Date.now = realNow;
    globalThis.PIXI = prevPixi;
  }
  return engine;
}

describe('#814 any action ends meditation', () => {
  it('a Tinkertool repair (a pack button) ends the session and pays what it earned', () => {
    const engine = meditateThen({ kind: 'repair', classTsid: 'tinkertool' });
    assert.equal(meditationFeature._session(), null, 'the repair ended the meditation');
    assert.ok(engine.activity.length >= 1, 'the end line was told');
    assert.ok(engine.pc.energy > 40 || engine.pc.mood > 30 || engine.pc.imagination > 0, 'the session paid out: ' + engine.activity.join(' / '));
  });

  it('a pack card verb of another feature ends it too', () => {
    meditateThen({ kind: 'pack-verb', classTsid: 'gift_box', verbId: 'wrap', featureId: 'gifts' });
    assert.equal(meditationFeature._session(), null);
  });

  it("the orb's own meditation verbs do not", () => {
    for (const verbId of ['meditate', 'focus_energy', 'focus_mood', 'radiate']) {
      meditateThen({ kind: 'pack-verb', classTsid: 'focusing_orb', verbId, featureId: 'meditation' });
      assert.ok(meditationFeature._session(), `${verbId} leaves it running`);
      meditationFeature._mpReset();
    }
  });

  it('I1256: a Musicblock may play while you meditate, and only that', () => {
    const engine = meditateThen({ kind: 'play', classTsid: 'musicblock_bb_1' });
    assert.ok(meditationFeature._session(), 'the tune leaves it running');
    assert.equal(engine.activity.length, 1, 'its opening line (one of several) and no word of it ending');
    meditationFeature._mpReset();
    for (const act of [{ kind: 'drop', classTsid: 'musicblock_bb_1' }, { kind: 'use', classTsid: 'musicblock_bb_1' }, { kind: 'play', classTsid: 'harmonica' }, { kind: 'menu', classTsid: 'musicblock_bb_1' }]) {
      meditateThen(act);
      assert.equal(meditationFeature._session(), null, `${act.kind} ${act.classTsid}`);
    }
  });

  it('game.js sends playerActed to the features from every choke point', () => {
    assert.match(body('playerActed'), /features\.collect\('onPlayerActed', \{ kind, \.\.\.detail \}, engine\)/);
    for (const fn of [
      'runPackCardVerb', 'usePackItem', 'eatPackedParadiseTicket', 'dropPackItem', 'dropPackBag', 'beginToolRepair',
      'playPackMusicblock', 'runEmotionalBearAction', 'openEmotionalBearPicker', 'upgradePackedEmotionalBear',
      'confirmEmblemSpend', 'stageVendorSell', 'runMakeCraft', 'updateMakeCraft', 'openEatPicker', 'openVerbMenu',
    ]) assert.match(body(fn), /playerActed\(/, `${fn} tells the features the player acted`);
    assert.match(game, /\[data-pack-make\]'\)\?\.addEventListener\('click', \(\) => \{\n\s+playerActed\('make'/);
    assert.match(game, /playerActed: \(kind, detail\) => playerActed\(kind, detail\),/);
  });
});
