/**
 * Feature-host hooks added for meditation and teleportation (pack verbs,
 * map cards, gravity) and the two feature modules against a fake engine.
 * Run: node --test tests/meditation-teleport-features.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { createInventory, countItem } from '../public/js/inventory.js?v=3be7988a';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=566a4559';
import { levitateHint, meditationFeature } from '../public/js/features/meditation-feature.js?v=974e71dc';
import { TOUCH_JUMP_EVENT } from '../public/js/touch-controls.js?v=4ad9de23';
import { teleportationFeature } from '../public/js/features/teleportation-feature.js?v=798531ae';

function fakeEngine(overrides = {}) {
  const toasts = [];
  const events = [];
  const learned = overrides.learned || [];
  return {
    toasts,
    events,
    started: true,
    pc: { energy: 80, mood: 50, xp: 0, imagination: 0 },
    inv: createInventory({ focusing_orb: 1 }),
    toolState: createToolConditionState(),
    learnedSkills: learned,
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, pivot: { y: 0 }, height: 96 },
    street: { label: 'Hechey Track', hubId: '56', hubName: 'Groddle Forest' },
    streetTsid: 'GLI2V0UN7RD1T2J',
    param: () => null,
    setData() {},
    toast: (msg) => toasts.push(msg),
    pushActivity() {},
    updateHud() {},
    save() {},
    achievement: (counter, amount) => events.push([counter, amount]),
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    travelGate: overrides.travelGate || (() => ({ ok: true })),
    metabolicGate: () => ({ ok: true }),
    closeMap() {},
    acting: () => false,
    busy: () => false,
    ...overrides.extra,
  };
}

describe('feature host hooks', () => {
  const a = {
    id: 'a',
    packVerbs: (cls) => (cls === 'x' ? [{ id: 'go', label: 'Go' }] : null),
    runPackVerb: (cls, verb) => cls === 'x' && verb === 'go',
    physics: () => ({ gravity: 0.85 }),
    mapCards: () => ['card-a'],
  };
  const b = { id: 'b', physics: () => ({ speed: 2 }), packVerbs: () => [{ id: 'other', label: 'Other' }] };
  const host = createFeatureHost([a, b]);

  it('collects pack verbs tagged with the owning feature', () => {
    assert.deepEqual(host.packVerbs('x', {}), [
      { id: 'go', label: 'Go', featureId: 'a' },
      { id: 'other', label: 'Other', featureId: 'b' },
    ]);
    assert.deepEqual(host.packVerbs('y', {}).map((v) => v.featureId), ['b']);
  });

  it('routes a pack verb to its feature', () => {
    assert.equal(host.runPackVerb('x', 'go', {}, 'a'), true);
    assert.equal(host.runPackVerb('x', 'go', {}, 'b'), false);
    assert.equal(host.runPackVerb('x', 'go', {}), true);
  });

  it('folds gravity with speed and jump', () => {
    assert.deepEqual(host.physics({}), { speed: 2, jump: 1, gravity: 0.85 });
  });

  it('collects map cards', () => {
    assert.deepEqual(host.collect('mapCards', {}), ['card-a']);
  });
});

describe('meditation feature', () => {
  it('offers only Meditate (disabled) without Meditative Arts', () => {
    const engine = fakeEngine();
    meditationFeature.restore({});
    const verbs = meditationFeature.packVerbs('focusing_orb', engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled]), [['meditate', false]]);
    assert.equal(meditationFeature.packVerbs('apple', engine), null);
  });

  it('lists learned orb verbs and answers radiate with the source reason', () => {
    const engine = fakeEngine({ learned: ['meditativearts_2', 'focused_meditation_1', 'transcendental_radiation_1'] });
    meditationFeature.restore({});
    const verbs = meditationFeature.packVerbs('focusing_orb', engine);
    assert.deepEqual(verbs.map((v) => v.id), ['focus_energy', 'focus_mood', 'radiate', 'meditate']);
    assert.equal(verbs.find((v) => v.id === 'radiate').enabled, false);
    assert.equal(meditationFeature.runPackVerb('focusing_orb', 'radiate', engine), true);
    assert.deepEqual(engine.toasts, ["There's nobody near enough for you to radiate."]);
  });
});

/** Just enough Pixi for the orb overlay (buildMeditationFx) in Node. */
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

describe('a teleport mid-meditation (#316)', () => {
  it('credits the session to the street it started on, not the destination', () => {
    const start = Date.now();
    const realNow = Date.now;
    const data = {};
    const engine = fakeEngine({
      learned: ['meditativearts_1'],
      extra: {
        playCue: () => Promise.resolve(() => {}),
        floatText() {},
        PIXI: FAKE_PIXI,
        fxLayer: new FxObj(),
        setData: (k, v) => { data[k] = v; },
        questState: { active: { meditativearts_meditation_station: { progress: {} } } },
      },
    });
    meditationFeature.restore({});
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = FAKE_PIXI;
    try {
      Date.now = () => start;
      assert.equal(meditationFeature.runPackVerb('focusing_orb', 'meditate', engine), true);
      assert.ok(meditationFeature.holdQuestOffers(), 'a session is running');
      // enterStreet: currentStreetTsid moves to the destination, then streetClear.
      Date.now = () => start + 30_000;
      engine.streetTsid = 'LA5PPFP86NF2FOS';
      engine.street = { label: 'Gregarious Grange' };
      meditationFeature.onStreetClear(engine);
      assert.equal(meditationFeature.holdQuestOffers(), null, 'the teleport ended it');
      // #856: Meditation Station counts meditation_time anywhere (Glitch's rule), so the session's 30 s go
      // to the quest engine as meditation_seconds and nothing pins a street.
      assert.deepEqual(engine.events.filter(([c]) => c === 'meditation_seconds'), [['meditation_seconds', 30]]);
      assert.equal(meditationFeature.save().station, undefined);
      assert.match(data.meditationLast || '', /:30s:/);
    } finally {
      Date.now = realNow;
      globalThis.PIXI = prevPixi;
      meditationFeature.restore({});
    }
  });
});

describe('levitation on a phone', () => {
  it('the Jump button lifts in the air like Space, and the toast names Jump on a phone', () => {
    assert.equal(levitateHint(true), 'Levitating! Tap Jump in the air to float higher.');
    assert.equal(levitateHint(false), 'Levitating! Tap Space in the air to float higher.');
    const listeners = {};
    const prevWindow = globalThis.window;
    globalThis.window = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
    try {
      const engine = fakeEngine({ learned: ['meditativearts_1', 'meditativearts_2', 'meditativearts_3', 'levitation_1'] });
      engine.physics = () => ({ jump: 1 });
      meditationFeature.init(engine);
      meditationFeature.restore({ levitateUntil: Date.now() + 60_000 });
      assert.ok(listeners[TOUCH_JUMP_EVENT]?.length, 'the feature listens for the touch Jump');
      engine.player.onGround = false;
      engine.player.vy = 2;
      for (const fn of listeners[TOUCH_JUMP_EVENT]) fn();
      assert.ok(engine.player.vy < 0, 'a touch Jump in the air lifts');
      const lifted = engine.player.vy;
      engine.player.vy = 2;
      for (const fn of listeners.keydown) fn({ key: ' ', repeat: false });
      assert.equal(engine.player.vy, lifted, 'the same lift Space gives');
    } finally {
      globalThis.window = prevWindow;
      meditationFeature.restore({});
    }
  });
});

describe('teleportation feature', () => {
  it('shows no map card without the skill', () => {
    teleportationFeature.restore({});
    assert.deepEqual(teleportationFeature.mapCards(fakeEngine()), []);
  });

  it('asks the host travel gate before a script jump (Hell / Pooped)', () => {
    const engine = fakeEngine({
      learned: ['teleportation_1'],
      travelGate: () => ({ ok: false, msg: 'You are too Pooped to teleport. Eat something first!' }),
    });
    engine.inv = createInventory({ teleportation_script: 1 });
    bindToolInventory(engine.toolState, engine.inv);
    teleportationFeature.restore({
      scripts: [{ id: 'tps1', destination: { tsid: 'GOTHER', x: 1, y: 2, label: 'Elsewhere' } }],
    }, engine);
    assert.equal(teleportationFeature.runPackVerb('teleportation_script', 'use', engine, { copy: 0 }), true);
    assert.deepEqual(engine.toasts, ['You are too Pooped to teleport. Eat something first!']);
    assert.equal(countItem(engine.inv, 'teleportation_script'), 1);
    assert.equal(engine.pc.energy, 80);
  });

  it('hides Create Teleportation Script on Paper before Teleportation IV', () => {
    teleportationFeature.restore({});
    const engine = fakeEngine({ learned: ['teleportation_1'] });
    assert.equal(teleportationFeature.packVerbs('paper', engine), null);
    const t4 = fakeEngine({ learned: ['teleportation_1', 'teleportation_4', 'penmanship_1'] });
    const verbs = teleportationFeature.packVerbs('paper', t4);
    assert.equal(verbs[0].id, 'create_script');
    assert.equal(verbs[0].enabled, false);
    assert.equal(verbs[0].reason, "You'll need a Quill first.");
  });
});
