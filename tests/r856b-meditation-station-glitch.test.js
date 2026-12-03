/**
 * #856 (reopened 12-02): "The quest day timers seems to reset once I meditate on other streets."
 * Trace: the remake's own Meditation Station rule (one street, 11 game days, a lapse after 6 game days,
 * that is 24 real hours) reset the reporter's 2 of 11 days to 0 of 11 when a day passed, and pinned the
 * practice to the street where the next meditation happened.
 * Austin 2026-12-02: back to Glitch's rule. quests/meditativearts_meditation_station.js 22-30 has one
 * requirement, counter meditation_time 60, "Meditate for 60 seconds", counted after every meditation on
 * any street by items/focusing_orb.js 845 (pc.quests_inc_counter('meditation_time', seconds)).
 * A run under the old rule carries over once: any meditation it recorded counts as the full 60 seconds.
 * Run: node --test tests/r856b-meditation-station-glitch.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir, getQuestCatalog } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { createQuestState } from '../public/js/quests.js?v=4ad34914';
import { acceptOffer, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=74f84869';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { createInventory } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=566a4559';
import { meditationFeature } from '../public/js/features/meditation-feature.js?v=bf0a7077';
import * as station from '../public/js/meditation-station.js?v=0fa61e10';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const QUEST = 'meditativearts_meditation_station';
const PATOMI = 'GA9JJL6KCE924IK';
const VUOKSI = 'GTJ135JKNQU113D';
// The offer engine's own routing context (quest-offers-feature questContext).
const ctx = () => ({ inv: {}, managedOnly: true, pc: { currants: 0, xp: 0, energy: 50, mood: 50, imagination: 0 } });

class FxObj {
  constructor() { this.children = []; this.anchor = { set() {} }; this.position = { set() {} }; }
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

function engineOn(tsid, label, questState) {
  const activity = [];
  const counters = [];
  return {
    activity, counters, started: true, questState,
    pc: { energy: 40, mood: 30, xp: 0, imagination: 0, energyMax: 100 },
    inv: createInventory({ focusing_orb: 1 }), toolState: createToolConditionState(), learnedSkills: ['meditativearts_1'],
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, pivot: { y: 0 }, height: 96 },
    street: { label }, streetTsid: tsid,
    param: (k) => (k === 'meditateroll' ? '0.99' : null),
    setData() {}, toast() {}, pushActivity: (l) => activity.push(l), updateHud() {}, save() {},
    achievement: (c, n) => counters.push([c, n]),
    transientInstance: () => false, homeContext: () => ({ inHome: false }), streetExists: () => true,
    travelGate: () => ({ ok: true }), metabolicGate: () => ({ ok: true }), closeMap() {}, acting: () => false, busy: () => false,
    playCue: () => Promise.resolve(() => {}), floatText() {}, PIXI: FAKE_PIXI, fxLayer: new FxObj(),
  };
}

/** A session on the engine's street from `start`, cut by a step after `stopAfterS` seconds. */
function meditateAt(engine, slice, start, stopAfterS = 40) {
  const host = createFeatureHost([meditationFeature]);
  const realNow = Date.now;
  const prev = globalThis.PIXI;
  globalThis.PIXI = FAKE_PIXI;
  try {
    Date.now = () => start;
    meditationFeature.restore(slice);
    assert.equal(host.runPackVerb('focusing_orb', 'meditate', engine, 'meditation'), true);
    for (let s = 1; s <= 40 && meditationFeature._session(); s += 1) {
      Date.now = () => start + s * 1000;
      if (s === stopAfterS) engine.player.x += 50; // walked off
      meditationFeature.onTick(1000, start + s * 1000, engine);
    }
  } finally {
    Date.now = realNow;
    globalThis.PIXI = prev;
  }
}

/** A run accepted as the offer engine accepts it, with the old rule's progress when `oldDays` is given. */
function run(oldDays = null) {
  const qs = createQuestState();
  qs.completed.push('meditativearts_get_max_relax');
  assert.equal(acceptOffer(qs, QUEST, { inv: { focusing_orb: 1 }, now: 1 }).ok, true);
  if (oldDays != null) qs.active[QUEST].progress = { meditation_station_days: oldDays };
  return qs;
}

describe("#856: Meditation Station is Glitch's 60 seconds of meditation anywhere", () => {
  before(async () => { await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content')); });

  it("the quest asks what Glitch's asks: Meditate for 60 seconds (r470, meditation_time 60)", () => {
    const def = getQuestCatalog()[QUEST];
    assert.deepEqual(def.requirements.map((r) => [r.id, r.type, r.name, r.num, r.desc]),
      [['r470', 'counter', 'meditation_time', 60, 'Meditate for 60 seconds']]);
    const gsjs = read('../glitch-GameServerJS/quests/meditativearts_meditation_station.js');
    assert.match(gsjs, /"name"\t\t: "meditation_time",\n\t\t"num"\t\t: 60,/);
    // calls1203 (Austin 2026-12-02, card meditext): the card says what the quest checks, not Glitch's "11 game days".
    assert.match(gsjs, /var desc = "Visit the same street at least once every 6 game days/);
    assert.equal(def.desc, 'Meditate for 60 seconds, anywhere you like.');
    assert.doesNotMatch(read('build-quests.mjs'), /meditation_station_days/, 'no override of the source requirement');
  });

  it("30 s on one street and 30 s on another finish it, as focusing_orb.js 845 counts them", () => {
    const qs = run();
    const a = routeQuestEvent(qs, 'meditation_seconds', 30, ctx());
    assert.equal(qs.active[QUEST].progress.meditation_time, 30);
    assert.deepEqual(a.completable, []);
    const b = routeQuestEvent(qs, 'meditation_seconds', 30, ctx());
    assert.deepEqual(b.completable.map((r) => [r.classTsid, r.turnIn]), [[QUEST, 'familiar']]);
    assert.equal(turnInQuest(qs, QUEST, ctx().pc, ctx()).ok, true);
    assert.ok(qs.completed.includes(QUEST));
  });

  it('a meditation on any street pins nothing, resets nothing and says nothing about a station', () => {
    const qs = run();
    const engine = engineOn(VUOKSI, 'Vuoksi Vale', qs);
    // The reporter's old record: 2 days at Patomi Bunya, the last more than 6 game days ago.
    meditateAt(engine, { station: { tsid: PATOMI, label: 'Patomi Bunya', days: 2, lastDay: 1, today: 1, todaySeconds: 60 } }, Date.parse('2026-12-02T14:30:00Z'), 30);
    const lines = engine.activity.join(' / ');
    assert.doesNotMatch(lines, /station|practice|game days/i, lines);
    assert.deepEqual(engine.counters.filter(([c]) => /station/.test(c)), []);
    const secs = engine.counters.filter(([c]) => c === 'meditation_seconds');
    assert.equal(secs.length, 1);
    assert.ok(secs[0][1] > 0, 'the seconds go to the quest engine (meditation_time)');
  });

  it('the Quests card has no station line of ours and the old rule is gone from the code', () => {
    const game = read('public/game.js');
    assert.doesNotMatch(game, /meditationStationHint|STATION_QUEST/);
    const feature = read('public/js/features/meditation-feature.js');
    assert.doesNotMatch(feature, /recordStationSession|stationHint|stationMessage/);
    assert.doesNotMatch(read('public/js/quest-offers.js'), /meditation_station_days/);
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const entry = (inv.entries || []).find((e) => e.id === 'meditation-station-same-street');
    assert.equal(entry?.status, 'dropped', 'kept in the register, marked retired');
    assert.match(entry.ruling, /Austin 2026-12-02/);
  });
});

describe('#856: a run under the old rule carries over once, and nobody loses ground', () => {
  before(async () => { await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content')); });

  it('the module offers the carry-over', () => {
    assert.equal(typeof station.settleStationQuest, 'function');
    assert.equal(station.STATION_COUNTER, 'meditation_time');
  });

  it('2 of 11 days: the full 60 seconds, ready to turn in', () => {
    const qs = run(2);
    const r = station.settleStationQuest(qs, { tsid: PATOMI, label: 'Patomi Bunya', days: 2, lastDay: 5, today: 5, todaySeconds: 60 });
    assert.deepEqual(r, { credit: 60, seconds: 60, complete: true });
    assert.deepEqual(qs.active[QUEST].progress, { meditation_time: 60 });
    assert.equal(turnInQuest(qs, QUEST, ctx().pc, ctx()).ok, true);
  });

  it("the reporter's live save (0 of 11 after the lapse, 29 s at Vuoksi Vale): the full 60 seconds", () => {
    const qs = run(0);
    const r = station.settleStationQuest(qs, { tsid: VUOKSI, label: 'Vuoksi Vale', days: 0, lastDay: null, today: 9, todaySeconds: 29 });
    assert.equal(r.seconds, 60);
    assert.equal(r.complete, true);
  });

  it('accepted but never meditated: 0 of 60, and the run stays', () => {
    const qs = run(0);
    const r = station.settleStationQuest(qs, null);
    assert.deepEqual(r, { credit: 0, seconds: 0, complete: false });
    assert.deepEqual(qs.active[QUEST].progress, { meditation_time: 0 });
    assert.ok(qs.active[QUEST]);
  });

  it('once only, and never on a run under the new rule', () => {
    const qs = run(1);
    assert.equal(station.settleStationQuest(qs, null).seconds, 60);
    assert.equal(station.settleStationQuest(qs, null), null, 'settled');
    const fresh = run();
    routeQuestEvent(fresh, 'meditation_seconds', 20, ctx());
    assert.equal(station.settleStationQuest(fresh, { tsid: PATOMI, days: 3 }), null);
    assert.equal(fresh.active[QUEST].progress.meditation_time, 20);
  });

  it("the meditation feature keeps the old record from the save until it is carried, then lets it go", () => {
    const qs = run(2);
    const engine = engineOn(PATOMI, 'Patomi Bunya', qs);
    const host = createFeatureHost([meditationFeature]);
    const rec = { tsid: PATOMI, label: 'Patomi Bunya', days: 2, lastDay: 5, today: 5, todaySeconds: 60 };
    meditationFeature.restore({ station: rec });
    assert.deepEqual(meditationFeature.save().station, rec, 'kept across a save while not carried');
    assert.deepEqual(host.query('meditationStationLegacy', engine), rec);
    station.settleStationQuest(qs, host.query('meditationStationLegacy', engine));
    assert.equal(host.query('meditationStationLegacy', engine), null);
    assert.equal(meditationFeature.save().station, undefined);
    meditationFeature.restore({});
  });

  it('the offer engine settles it on load and turns the quest in', () => {
    const src = read('public/js/features/quest-offers-feature.js');
    assert.match(src, /settleStationQuest\(qs, engine\.query\?\.\('meditationStationLegacy', engine\)\)[\s\S]{0,200}finish\(\[\{ classTsid: STATION_QUEST/);
  });
});
