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
 * Now: off the station the quest says nothing (meditation there is just meditation); the station, today's
 * seconds and how long you may stay away are on the quest's card in the Quests sheet.
 * Run: node --test tests/r856-meditation-station.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { createInventory } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=de68495a';
import { GAME_DAY_MS, getGameDayStartMs } from '../public/js/game-day.js?v=2a244305';
import { STATION_COUNTER, STATION_QUEST, normalizeStationState, recordStationSession, stationHint, stationMessage } from '../public/js/meditation-station.js?v=c7e99261';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=69e0f234';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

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
const STATION = 'GA5101HF7F429V5';
const today = (now) => Math.floor(getGameDayStartMs(now) / GAME_DAY_MS);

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
    questState: { active: questActive ? { [STATION_QUEST]: { progress: { [STATION_COUNTER]: 2 } } } : {} },
  };
}

/** One whole meditation on `engine`'s street, ticked a second at a time; returns its activity lines and reason. */
function meditateFully(engine, station) {
  const host = createFeatureHost([meditationFeature]);
  const realNow = Date.now;
  const prevPixi = globalThis.PIXI;
  globalThis.PIXI = FAKE_PIXI;
  const start = realNow();
  const out = { seconds: 0, endedAt: 0 };
  try {
    Date.now = () => start;
    meditationFeature.restore({ station });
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
  it('a meditation off the station runs its whole time and the quest says nothing after it', () => {
    const engine = fakeEngine();
    const day = today(Date.now());
    const run = meditateFully(engine, { tsid: STATION, label: 'Empty Via 5', days: 2, lastDay: day - 1, today: day - 1, todaySeconds: 60 });
    assert.ok(run.durationMs >= 4000, 'a real session');
    assert.equal(run.endedAt, Math.ceil(run.durationMs / 1000) * 1000, 'it ended on its own timer, not before');
    const lines = engine.activity.join(' / ');
    assert.doesNotMatch(lines, /station|Meditate there|keep up the practice/i, `no quest line off the station: ${lines}`);
    assert.deepEqual(engine.counters.filter(([c]) => c === STATION_COUNTER), [], 'nothing counted off the station');
    assert.equal(meditationFeature.save().station.tsid, STATION, 'the station stays where it is');
  });

  it('on the station the seconds still add up and the day still counts', () => {
    const engine = fakeEngine();
    engine.streetTsid = STATION;
    engine.street = { label: 'Empty Via 5' };
    const day = today(Date.now());
    meditateFully(engine, { tsid: STATION, label: 'Empty Via 5', days: 2, lastDay: day - 1, today: day, todaySeconds: 55 });
    assert.deepEqual(engine.counters.filter(([c]) => c === STATION_COUNTER), [[STATION_COUNTER, 1]], 'the game day counted');
    assert.match(engine.activity.join(' / '), /Meditation Station: day 3 of 11 at Empty Via 5/);
  });

  it('the wrong-street result is still known to the rules, it is just not said', () => {
    let r = recordStationSession(normalizeStationState(), { tsid: STATION, label: 'Empty Via 5', seconds: 60, day: 10 });
    r = recordStationSession(r.state, { tsid: HERE, label: 'Hechey Track', seconds: 30, day: 11 });
    assert.equal(r.wrongStreet, true);
    assert.equal(stationMessage(r), '');
  });

  it("the quest's card tells where the station is and today's seconds", () => {
    assert.match(stationHint(normalizeStationState(), 10), /first street where you meditate 60 seconds/);
    const st = { tsid: STATION, label: 'Empty Via 5', days: 2, lastDay: 9, today: 10, todaySeconds: 25 };
    assert.match(stationHint(st, 10), /Your station: Empty Via 5\. Today: 25 of 60 seconds\./);
    assert.match(stationHint(st, 10), /within 5 game days/);
    assert.match(stationHint({ ...st, lastDay: 10, todaySeconds: 70 }, 10), /Today has counted\. Come back within 6 game days\./);
    assert.match(stationHint(st, 12), /Today: 0 of 60 seconds/, 'a new game day starts at 0');
    assert.match(stationHint(st, 10), /Meditating anywhere else is fine, it just does not count here\./);
    for (const s of [stationHint(st, 10), stationHint(normalizeStationState(), 10)]) assert.doesNotMatch(s, /—/);
  });

  it('the feature answers the card through a query, and game.js draws it on the Meditation Station card', () => {
    const engine = fakeEngine();
    meditationFeature.restore({ station: { tsid: STATION, label: 'Empty Via 5', days: 2, lastDay: today(Date.now()), today: today(Date.now()), todaySeconds: 61 } });
    assert.match(meditationFeature.meditationStationHint(engine), /Your station: Empty Via 5/);
    assert.equal(meditationFeature.meditationStationHint(fakeEngine(false)), null, 'only while the quest is active');
    assert.match(game, /p\.def\.classTsid === STATION_QUEST[\s\S]{0,200}features\.query\('meditationStationHint', engine\)/);
  });
});
