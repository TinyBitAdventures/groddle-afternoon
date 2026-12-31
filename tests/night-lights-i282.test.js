/**
 * I282, Night Lights: the shared Feat of Fireflies set free after dark (feats_night.go in the realtime
 * server counts them). Off, no page may name it; with its days set, the Feat card, the Calendar and the
 * start card follow the server.
 * Run: node --test tests/night-lights-i282.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { daylightState } from '../public/js/game-day.js?v=fbd5cf0d';
import { EVENT_FEATS, FEAT_BY_ID, NIGHT_LIGHTS, SOLO_FEATS, vogTextFor } from '../public/js/solo-feats.js?v=1c57d8b9';
import { MP_ORDER, MP_PACE, NIGHT_WHISTLE_NOTE, RUN_EPOCH_MS, RUN_MS, eventFromServer, mpGoals, mpGoalsFor, nightAt, nightCounted, nightLine, nightReason, runAt, runFromServer } from '../public/js/feats-mp.js?v=1fcfc224';
import { featTurns } from '../public/js/calendar.js?v=8629b85f';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=0aa956d5';

const DAY = Date.UTC(2027, 0, 6, 5); // the first run of 2027-01-06..2027-01-08
const EVENT = { feat: NIGHT_LIGHTS, start: DAY, end: DAY + 3 * RUN_MS };

function fakeClient() {
  const listeners = new Map();
  return {
    sent: [], state: 'open', me: { id: 7 },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    send(kind, payload) { this.sent.push({ kind, ...payload }); return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
  };
}

describe('I282 Night Lights', () => {
  it('is in no list a page shows while it is off', () => {
    assert.ok(!SOLO_FEATS.some((f) => f.id === NIGHT_LIGHTS) && !MP_ORDER.includes(NIGHT_LIGHTS));
    assert.equal(MP_ORDER.length, 11, 'the turns, and the message ids made from them, stay as they are');
    for (let d = 0; d < 40; d += 1) assert.notEqual(runAt(DAY + d * RUN_MS).feat, NIGHT_LIGHTS);
    assert.ok(featTurns(DAY, null, 20).every((r) => r.feat !== NIGHT_LIGHTS));
  });

  it('has the usual goals', () => {
    assert.deepEqual(mpGoals(NIGHT_LIGHTS), { goal: 42, bonus: 84, super: 126 });
    assert.equal(mpGoalsFor(NIGHT_LIGHTS, 100).goal, 1400);
    assert.deepEqual([MP_PACE[NIGHT_LIGHTS].n, MP_PACE[NIGHT_LIGHTS].everyMs, MP_PACE[NIGHT_LIGHTS].burst], [7, 60_000, 70]);
  });

  it("calls night what the sky does, minute by minute", () => {
    for (let m = 0; m < 24 * 60; m += 1) {
      const t = RUN_EPOCH_MS + 5000 * 4 * 3_600_000 + m * 10_000;
      const n = nightAt(t);
      assert.equal(n.night, daylightState(t).phase === 'night', `game minute ${m}`);
      assert.ok(n.until > t);
      assert.notEqual(nightAt(n.until).night, n.night, 'until is when it turns');
    }
  });

  it('takes its days on the Calendar and gives the rest back', () => {
    const now = DAY - 30 * 3_600_000;
    const due = runAt(now);
    const plain = featTurns(now, { feat: due.feat, start: due.start, end: due.end }, 7);
    const with_ = featTurns(now, { feat: due.feat, start: due.start, end: due.end, event: EVENT }, 7);
    assert.deepEqual(with_.filter((r) => r.feat === NIGHT_LIGHTS).map((r) => r.start), [0, 1, 2].map((d) => DAY + d * RUN_MS));
    with_.forEach((r, i) => { if (r.feat !== NIGHT_LIGHTS) assert.equal(r.feat, plain[i].feat); });
    // On its own days, the turns after it are the usual ones too.
    const during = featTurns(DAY + 1000, { feat: NIGHT_LIGHTS, start: DAY, end: DAY + RUN_MS, event: { ...EVENT, start: EVENT.start + 800, end: EVENT.end + 800 } }, 4);
    assert.deepEqual(during.map((r) => r.feat), [NIGHT_LIGHTS, NIGHT_LIGHTS, NIGHT_LIGHTS, runAt(DAY + 3 * RUN_MS).feat, runAt(DAY + 4 * RUN_MS).feat]);
  });

  it('refuses an event it does not know', () => {
    for (const bad of [null, {}, { feat: 'x', start: 1, end: 2 }, { feat: NIGHT_LIGHTS, start: 5, end: 5 }]) assert.equal(eventFromServer(bad), null);
    assert.equal('event' in runFromServer({ feat: 'animal_love', run: 1 }), false);
  });

  it('is written plainly', () => {
    const f = EVENT_FEATS[0];
    const dark = DAY; // 05:00 UTC is midnight on Ur
    const lines = [f.title, f.what, vogTextFor(f.id, 12), NIGHT_WHISTLE_NOTE, nightCounted(1), nightCounted(7), nightLine(dark), nightLine(dark + 60 * 60_000), nightReason('day', dark + 60 * 60_000), nightReason('seen', dark), nightReason('pace', dark)];
    for (const l of lines) assert.ok(l && !/[–—]|glitch|undefined|NaN/i.test(l), l);
    assert.equal(nightLine(dark), 'It is night: they count now, for 50 minutes more.');
    assert.equal(nightLine(dark + 60 * 60_000), 'It is day: night falls in 2 hours 30 minutes.');
    assert.equal(nightReason('', dark), '');
  });

  it('follows the server, says one line a jar, and reports nothing itself', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAY + 60_000 });
    const client = fakeClient();
    const lines = [];
    const engine = {
      mode: 'multiplayer', started: true, inv: {}, pc: {}, player: { x: 0, y: 0 }, streetTsid: 'GA91161VALA21D4', questState: { completed: [] }, quoinState: { qurazyFound: 0 },
      hasBuff: () => false, inScene: () => false, param: () => null, query: (n) => (n === 'realtimeClient' ? client : null),
      achievement() {}, grantAchievement: () => true, award() {}, save() {}, setData() {}, pushActivity: (l) => lines.push(String(l)), toast() {},
    };
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({}, engine);
    assert.notEqual(soloFeatsFeature.startCardFeat().title, 'Night Lights', 'before the server says so, it is not named');
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
    const state = { t: 'feat_state', now: Date.now(), run: 5000, feat: NIGHT_LIGHTS, start: DAY, end: DAY + RUN_MS, total: 5, goal: 42, bonus: 84, super: 126, tier: 0, count: 1, mine: 0, place: 0, top: [], event: EVENT };
    client.deliver(state);
    assert.equal(soloFeatsFeature.featToday(), NIGHT_LIGHTS);
    assert.deepEqual(soloFeatsFeature.calendarFeats().run.event, EVENT);
    for (let i = 1; i <= 5; i += 1) client.deliver({ t: 'feat_counted', feat: NIGHT_LIGHTS, run: 5000, n: 1, total: 5 + i, mine: i, place: 1 });
    for (let i = 0; i < 2; i += 1) client.deliver({ t: 'feat_counted', feat: NIGHT_LIGHTS, run: 5000, n: 0, total: 10, mine: 5, place: 1, reason: 'seen' });
    assert.deepEqual(lines, []);
    t.mock.timers.tick(3000);
    assert.deepEqual(lines, ['5 Fireflies counted towards Night Lights.', nightReason('seen', Date.now(), 2)]);
    assert.match(lines[1], /^2 did not count/);
    assert.ok(!client.sent.some((m) => m.kind === 'feat_add'), 'the server sees them itself');
    // The days are kept for the start card, until they are over or the server says otherwise.
    const slice = JSON.parse(JSON.stringify(soloFeatsFeature.save()));
    assert.deepEqual(slice.event, EVENT);
    client.deliver({ ...state, event: undefined, feat: 'animal_love', run: 5001 });
    assert.equal('event' in soloFeatsFeature.save(), false);
    soloFeatsFeature.restore({ ...slice, event: { ...EVENT, end: Date.now() - 1 } }, engine);
    assert.equal('event' in soloFeatsFeature.save(), false);
  });
});
