/**
 * One meteor shower each Glitch night, at a random time (ours; Austin 2026-11-28, in chat: "once
 * randomly per Glitch night"; js/meteor-shower.js nightlyMeteor, features/meteor-shower-feature.js,
 * the realtime server's meteor.go meteorNightly). Night n picks its shower from n alone, so a solo page
 * and the server pick the same one; it starts on a whole game minute from 21:30 to 4:00 on Ur's clock,
 * and the page takes it up a game hour (10 real minutes) ahead. It says nothing (Austin 2026-11-30:
 * no announcement for the regular shower; an administrator's hinted shower keeps its hint).
 *
 * Run: GRODDLE_SERVER_DIR=<server> node --test tests/meteor-nightly.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  METEOR,
  METEOR_TEXT,
  NIGHTLY,
  gameDayOf,
  meteorEventOf,
  mix32,
  nightlyMeteor,
  nightlyMeteorAt,
} from '../public/js/meteor-shower.js?v=93f4f1eb';
import { meteorRun, meteorShowerFeature, resetMeteorRun, takeMeteorFrame } from '../public/js/features/meteor-shower-feature.js?v=72b6a591';
import { GAME_DAY_MS, GAME_EPOCH_MS, GAME_HOUR_MS, GAME_MINUTE_MS, dametimeParts } from '../public/js/game-day.js?v=6ddf2464';
import { skyLook } from '../public/js/sky-clock.js?v=dbd21266';
import { HAS_SERVER, serverPath, skipWithoutServer } from '../tools/repos.mjs?v=00000000';

const DAY = 38_700; // a game day in late 2026 (meteor_nightly_test.go meteorTestDay)
const urMinutes = (ms) => {
  const p = dametimeParts(ms);
  return p.hour24 * 60 + p.minute;
};

describe('the night picks its shower', () => {
  it('Ur\'s clock is the game\'s', () => {
    assert.equal(NIGHTLY.epochMs, GAME_EPOCH_MS);
    assert.equal(NIGHTLY.dayMs, GAME_DAY_MS);
    assert.equal(NIGHTLY.minuteMs, GAME_MINUTE_MS);
    assert.equal(NIGHTLY.warnMs, GAME_HOUR_MS, 'the event comes a game hour ahead');
  });

  it('the same picks as the server (meteor_nightly_test.go golden)', () => {
    const pick = (n) => {
      const e = nightlyMeteor(n);
      return [e.start, e.dur, e.seed, e.id];
    };
    assert.deepEqual(pick(DAY), [1795857660000, 196000, 1009001839, 'mt-0000972c0f5c154d']);
    assert.deepEqual(pick(DAY + 1), [1795871720000, 214000, 1497203853, 'mt-0000972d6de503ad']);
    assert.deepEqual(pick(0), [1238576070000, 184000, 1594822186, 'mt-0000000092edf00e']);
    assert.equal(mix32(0), 0);
    assert.equal(mix32(1), 0x514e28b7, 'murmur3 fmix32');
  });

  it('one time a night, on a whole game minute from 21:30 to 4:00, over well before dawn, in full night', () => {
    const minutes = new Set();
    for (let n = DAY - 3000; n < DAY + 3000; n++) {
      const e = nightlyMeteor(n);
      assert.deepEqual(nightlyMeteor(n), e, 'the same pick every time');
      const m = urMinutes(e.start);
      const off = e.start - (GAME_EPOCH_MS + n * GAME_DAY_MS);
      assert.equal(off % GAME_MINUTE_MS, 0);
      assert.ok(off >= (21 * 60 + 30) * GAME_MINUTE_MS && off <= (24 * 60 + 4 * 60) * GAME_MINUTE_MS, `night ${n} at ${m}`);
      assert.ok(e.dur >= METEOR.showerMinMs && e.dur <= METEOR.showerMaxMs);
      // Full night (the sky's stars whole) from 21:15 to 4:45: never its first or last quarter hour.
      const end = e.start + e.dur;
      assert.ok(urMinutes(end) <= 4 * 60 + 24 || urMinutes(end) >= 21 * 60 + 30, `night ${n} ends at ${urMinutes(end)}`);
      for (const t of [e.start, end]) {
        const p = dametimeParts(t);
        assert.equal(skyLook('#88aaff', '#ddeeff', p.hour24 + p.minute / 60).stars, 1, `night ${n}: full stars`);
      }
      assert.equal(e.warn, e.start - GAME_HOUR_MS);
      assert.equal(gameDayOf(e.start - (e.start - GAME_EPOCH_MS) % GAME_DAY_MS), gameDayOf(e.start));
      minutes.add(off / GAME_MINUTE_MS);
    }
    assert.ok(minutes.size > 300, `random through the window (${minutes.size} start minutes)`);
  });

  it('on from its warning to its last fade; in the small hours, last evening\'s', () => {
    const e = nightlyMeteor(DAY);
    assert.equal(nightlyMeteorAt(e.warn - 1), null);
    assert.equal(nightlyMeteorAt(e.warn).id, e.id);
    assert.equal(nightlyMeteorAt(e.start + e.dur + METEOR.tailMs - 1).id, e.id);
    assert.equal(nightlyMeteorAt(e.start + e.dur + METEOR.tailMs), null);
    // A shower after midnight belongs to the evening before (game day DAY + 1 at 0:00 on).
    for (let n = DAY; n < DAY + 400; n++) {
      const ev = nightlyMeteor(n);
      if (gameDayOf(ev.start) === n + 1) {
        assert.equal(nightlyMeteorAt(ev.start + 1000).id, ev.id);
        return;
      }
    }
    assert.fail('no shower after midnight in 400 nights');
  });

  it('the server\'s frame keeps nightly; there is no warning text left', () => {
    const e = nightlyMeteor(DAY);
    assert.equal(meteorEventOf({ t: 'meteor', ...e }).nightly, true);
    assert.equal(meteorEventOf({ t: 'meteor', ...e, nightly: false }).nightly, undefined);
    assert.deepEqual(Object.keys(METEOR_TEXT).sort(), ['hint', 'tag']);
    const feature = readFileSync(new URL('../public/js/features/meteor-shower-feature.js', import.meta.url), 'utf8');
    assert.doesNotMatch(feature, /Look up tonight|meteorWarned|localStorage/, 'no warning and no device memory of one');
  });

  it('the server\'s constants are these (meteor.go)', { skip: skipWithoutServer }, () => {
    const go = HAS_SERVER ? readFileSync(serverPath('meteor.go'), 'utf8') : '';
    assert.match(go, /meteorNightFrom\s+= \(21\*60 \+ 30\) \* meteorGameMinuteMs/);
    assert.match(go, new RegExp(`meteorNightSpan\\s+= ${NIGHTLY.spanMinutes}\\n`));
    assert.match(go, /meteorWarnLead\s+= 60 \* meteorGameMinuteMs \* time\.Millisecond/);
    assert.match(go, new RegExp(`meteorNightSalt\\s+= 0x${NIGHTLY.salt.toString(16)}\\n`));
  });
});

describe('the night\'s own shower says nothing on a page', () => {
  // Austin 2026-11-30: "Let's remove the announcement of the regular meteor shower ... The admin
  // triggered meteor shower should still have the announcement." The night's own shower still comes
  // and draws, solo and online, but puts nothing in the activity feed (no toast, no chat line).
  let store;
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  beforeEach(() => {
    store = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    });
  });
  afterEach(() => {
    resetMeteorRun();
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  });

  function page(mode) {
    const said = [];
    const data = {};
    const engine = {
      started: true, mode, param: () => null, setData: (k, v) => { data[k] = v; }, pushActivity: (t) => said.push(t),
      toast: (t) => said.push(t), meteorSky: () => ({ look: null, layer: null }), query: () => null,
    };
    return { engine, said, data };
  }
  /** The page's clock at `ms` (the feature's offset), a page that has been playing a while. */
  const at = (ms) => {
    meteorRun().offset = ms - Date.now();
    meteorRun().startedAt = Date.now() - 60000;
  };

  it('solo: the page picks the night\'s shower itself a game hour ahead and runs it, saying nothing', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said, data } = page('solo');
    at(e.warn - 2000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'nothing before its warning time');
    at(e.warn + 500);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event?.id, e.id);
    assert.equal(data.meteor, 'soon');
    assert.equal(data.meteorClock, 'local');
    at(e.start + 5000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(data.meteor, 'on', 'it still happens');
    at(e.start + e.dur + METEOR.tailMs + 1000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'over');
    assert.deepEqual(said, [], 'no announcement');
    assert.equal(store.size, 0, 'nothing kept on the device');
  });

  it('a page just loaded says nothing either, even after 5 s', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said } = page('solo');
    meteorRun().offset = e.warn + 1000 - Date.now();
    meteorShowerFeature.onTick(16, 0, engine);
    meteorRun().startedAt = Date.now() - 5001;
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event?.id, e.id);
    assert.deepEqual(said, []);
  });

  it('online: the server\'s nightly frame runs the shower with no announcement; an administrator\'s hinted shower keeps its hint', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said, data } = page('multiplayer');
    at(e.warn + 1000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'online the server decides (an administrator may have turned it off)');
    const now = Date.now();
    const frame = { t: 'meteor', id: e.id, kind: 'shower', seed: e.seed, start: e.start, dur: e.dur, hint: false, nightly: true, now: e.warn };
    assert.equal(takeMeteorFrame(frame, engine, now), 'started');
    assert.equal(takeMeteorFrame({ ...frame, now: e.warn + 5000 }, engine, now + 5000), 'same');
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(data.meteor, 'soon');
    assert.deepEqual(said, [], 'the night\'s own: no announcement');
    // A hand-started shower with no hint says nothing; one with the console's hint says it once.
    meteorRun().event = null;
    takeMeteorFrame({ ...frame, id: 'mt-00000000000000b2', nightly: undefined, now: e.warn }, engine, now);
    assert.deepEqual(said, []);
    meteorRun().event = null;
    takeMeteorFrame({ ...frame, id: 'mt-00000000000000b3', nightly: undefined, hint: true, now: e.warn }, engine, now);
    takeMeteorFrame({ ...frame, id: 'mt-00000000000000b3', nightly: undefined, hint: true, now: e.warn + 5000 }, engine, now + 5000);
    assert.deepEqual(said, [METEOR_TEXT.hint]);
  });
});
