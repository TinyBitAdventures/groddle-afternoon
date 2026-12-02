/**
 * #856: "meditation on other streets seems to have been cut short on many occasions after having the
 * Meditation Station quest disrupting it."
 * Trace: nothing in the quest ends a session (stationAfterSession runs only after end(); a session on any
 * street runs to its rolled time, checked in a browser at 1536x897 with the Quests sheet open). What the
 * player saw: every meditation on a street that is not the station ended with Glitch's own opener ("Darn.
 * Got distracted.") and then the quest's line "Your meditation station is X. Meditate there to keep up the
 * practice.", so the quest looked like it had cut the meditation short and sent the player elsewhere.
 * Glitch's quest (quests/meditativearts_meditation_station.js) never spoke during or after a meditation:
 * it only counted meditation_time (items/focusing_orb.js 845, quests_inc_counter).
 * Since 12-02 (Austin) the quest is Glitch's own again, 60 seconds of meditation anywhere, so there is no
 * station at all (tests/r856b-meditation-station-glitch.test.js); a meditation still runs its whole time.
 * Run: node --test tests/r856-meditation-station.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { createInventory } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=5a05a265';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=ccc5d16a';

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

const HERE = 'GLI2V0UN7RD1T2J';

function fakeEngine(questActive = true) {
  const activity = [];
  const counters = [];
  return {
    activity,
    counters,
    started: true,
    pc: { energy: 40, mood: 30, xp: 0, imagination: 0, energyMax: 100 },
    inv: createInventory({ focusing_orb: 1 }),
    toolState: createToolConditionState(),
    learnedSkills: ['meditativearts_1'],
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, pivot: { y: 0 }, height: 96 },
    street: { label: 'Hechey Track', hubId: '56', hubName: 'Groddle Forest' },
    streetTsid: HERE,
    param: (k) => (k === 'meditateroll' ? '0.99' : null),
    setData() {},
    toast() {},
    pushActivity: (line) => activity.push(line),
    updateHud() {},
    save() {},
    achievement: (counter, n) => counters.push([counter, n]),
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
    questState: { active: questActive ? { meditativearts_meditation_station: { progress: { meditation_time: 0 } } } : {} },
  };
}

/** One whole meditation on `engine`'s street, ticked a second at a time; returns its activity lines and reason. */
function meditateFully(engine) {
  const host = createFeatureHost([meditationFeature]);
  const realNow = Date.now;
  const prevPixi = globalThis.PIXI;
  globalThis.PIXI = FAKE_PIXI;
  const start = realNow();
  const out = { seconds: 0, endedAt: 0 };
  try {
    Date.now = () => start;
    meditationFeature.restore({});
    assert.equal(host.runPackVerb('focusing_orb', 'meditate', engine, 'meditation'), true);
    const session = meditationFeature._session();
    assert.ok(session, 'meditating');
    out.durationMs = session.durationMs;
    for (let s = 1; s <= 40 && meditationFeature._session(); s += 1) {
      Date.now = () => start + s * 1000;
      meditationFeature.onTick(1000, start + s * 1000, engine);
      if (!meditationFeature._session()) out.endedAt = s * 1000;
    }
  } finally {
    Date.now = realNow;
    globalThis.PIXI = prevPixi;
  }
  return out;
}

describe('#856 the Meditation Station never cuts a meditation short', () => {
  it('a meditation on any street runs its whole time and the quest says nothing after it', () => {
    const engine = fakeEngine();
    const run = meditateFully(engine);
    assert.ok(run.durationMs >= 4000, 'a real session');
    assert.equal(run.endedAt, Math.ceil(run.durationMs / 1000) * 1000, 'it ended on its own timer, not before');
    const lines = engine.activity.join(' / ');
    assert.doesNotMatch(lines, /station|Meditate there|keep up the practice/i, `no quest line: ${lines}`);
    assert.deepEqual(engine.counters.filter(([c]) => /station/.test(c)), [], 'no station counter');
    assert.equal(meditationFeature.save().station, undefined, 'no station saved');
  });
});
