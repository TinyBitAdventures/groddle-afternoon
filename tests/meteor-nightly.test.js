/**
 * One meteor shower each Glitch night, at a random time (ours; Austin 2026-11-28, in chat: "once
 * randomly per Glitch night"; js/meteor-shower.js nightlyMeteor, features/meteor-shower-feature.js,
 * the realtime server's meteor.go meteorNightly). Night n picks its shower from n alone, so a solo page
 * and the server pick the same one; it starts on a whole game minute from 21:30 to 4:00 on Ur's clock,
 * and a game hour (10 real minutes) ahead the activity feed says "Look up tonight: a meteor shower is
 * on its way." once a night.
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
  meteorWarningText,
  mix32,
  nightlyMeteor,
  nightlyMeteorAt,
} from '../public/js/meteor-shower.js?v=018f0dc1';
import { meteorRun, meteorShowerFeature, resetMeteorRun, takeMeteorFrame } from '../public/js/features/meteor-shower-feature.js?v=e70db38c';
import { GAME_DAY_MS, GAME_EPOCH_MS, GAME_HOUR_MS, GAME_MINUTE_MS, dametimeParts } from '../public/js/game-day.js?v=57fecfcb';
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
    assert.equal(NIGHTLY.warnMs, GAME_HOUR_MS, 'the warning is a game hour ahead');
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

  it('the server\'s frame keeps nightly; the warning is plain, with no dashes', () => {
    const e = nightlyMeteor(DAY);
    assert.equal(meteorEventOf({ t: 'meteor', ...e }).nightly, true);
    assert.equal(meteorEventOf({ t: 'meteor', ...e, nightly: false }).nightly, undefined);
    assert.equal(meteorWarningText(e, e.warn), 'Look up tonight: a meteor shower is on its way. It starts in about 10 minutes.');
    assert.equal(meteorWarningText(e, e.start - 50000), 'Look up tonight: a meteor shower is on its way. It starts in about a minute.');
    assert.equal(METEOR_TEXT.warning, 'Look up tonight: a meteor shower is on its way.');
    assert.doesNotMatch(meteorWarningText(e, e.warn), /—|–/);
  });

  it('the server\'s constants are these (meteor.go)', { skip: skipWithoutServer }, () => {
    const go = HAS_SERVER ? readFileSync(serverPath('meteor.go'), 'utf8') : '';
    assert.match(go, /meteorNightFrom\s+= \(21\*60 \+ 30\) \* meteorGameMinuteMs/);
    assert.match(go, new RegExp(`meteorNightSpan\\s+= ${NIGHTLY.spanMinutes}\\n`));
    assert.match(go, /meteorWarnLead\s+= 60 \* meteorGameMinuteMs \* time\.Millisecond/);
    assert.match(go, new RegExp(`meteorNightSalt\\s+= 0x${NIGHTLY.salt.toString(16)}\\n`));
  });
});

describe('the warning on a page', () => {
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
      meteorSky: () => ({ look: null, layer: null }), query: () => null,
    };
    return { engine, said, data };
  }
  /** The page's clock at `ms` (the feature's offset), a page that has been playing a while. */
  const at = (ms) => {
    meteorRun().offset = ms - Date.now();
    meteorRun().startedAt = Date.now() - 60000;
  };

  it('solo: the page picks the night\'s shower itself, warns once a game hour ahead, then runs it', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said, data } = page('solo');
    at(e.warn - 2000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'nothing before the warning');
    assert.deepEqual(said, []);
    at(e.warn + 500);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event?.id, e.id);
    assert.equal(data.meteor, 'soon');
    assert.equal(data.meteorClock, 'local');
    assert.deepEqual(said, ['Look up tonight: a meteor shower is on its way. It starts in about 10 minutes.']);
    at(e.warn + 3000);
    meteorShowerFeature.onTick(16, 0, engine);
    at(e.start + 5000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(data.meteor, 'on');
    assert.equal(said.length, 1, 'once');
    at(e.start + e.dur + METEOR.tailMs + 1000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'over');
  });

  it('a reload in those 10 minutes does not say it again; the next night does', () => {
    const e = nightlyMeteor(DAY);
    let p = page('solo');
    at(e.warn + 1000);
    meteorShowerFeature.onTick(16, 0, p.engine);
    assert.equal(p.said.length, 1);
    resetMeteorRun();
    p = page('solo');
    at(e.warn + 120000);
    meteorShowerFeature.onTick(16, 0, p.engine);
    assert.equal(meteorRun().event?.id, e.id, 'the reloaded page still runs it');
    assert.deepEqual(p.said, []);
    const next = nightlyMeteor(DAY + 1);
    at(next.warn + 1000);
    meteorShowerFeature.onTick(16, 0, p.engine);
    assert.equal(meteorRun().event?.id, next.id);
    assert.equal(p.said.length, 1);
  });

  it('a page just loaded waits 5 s, then says how long is left', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said } = page('solo');
    meteorRun().offset = e.warn + 1000 - Date.now();
    meteorShowerFeature.onTick(16, 0, engine);
    assert.deepEqual(said, [], 'not at once');
    meteorRun().startedAt = Date.now() - 5001;
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(said.length, 1);
    assert.match(said[0], /^Look up tonight: a meteor shower is on its way\. It starts in about (10|9) minutes\.$/);
  });

  it('online: the server\'s nightly frame brings the warning once; the page never picks one itself', () => {
    const e = nightlyMeteor(DAY);
    const { engine, said } = page('multiplayer');
    at(e.warn + 1000);
    meteorShowerFeature.onTick(16, 0, engine);
    assert.equal(meteorRun().event, null, 'online the server decides (an administrator may have turned it off)');
    const now = Date.now();
    const frame = { t: 'meteor', id: e.id, kind: 'shower', seed: e.seed, start: e.start, dur: e.dur, hint: false, nightly: true, now: e.warn };
    assert.equal(takeMeteorFrame(frame, engine, now), 'started');
    assert.equal(takeMeteorFrame({ ...frame, now: e.warn + 5000 }, engine, now + 5000), 'same');
    assert.deepEqual(said, ['Look up tonight: a meteor shower is on its way. It starts in about 10 minutes.']);
    // A hand-started shower (no nightly) gives no warning, and a hint only when it has one.
    meteorRun().event = null;
    takeMeteorFrame({ ...frame, id: 'mt-00000000000000b2', nightly: undefined, now: e.warn }, engine, now);
    assert.equal(said.length, 1);
  });
});
