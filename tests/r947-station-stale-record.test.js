/**
 * #947 (iPhone 402x812, v0.91.0): Meditation Station showed QUEST COMPLETE after the update though the
 * run had not been finished.
 * Cause: the old same-street rule never cleared its practice record when the quest finished (only the
 * next meditation with no run active did), so a run taken again straight after turning one in kept
 * the finished run's record (11 days, a street, 60 seconds), and v0.91.0's one-time carry-over
 * (js/meditation-station.js stationCarrySeconds, called from features/quest-offers-feature.js) counted
 * that record as meditation in the new run. Austin 2026-12-03: keep the completions already given;
 * a record from an earlier run carries nothing. A run's own meditation still carries the full 60
 * seconds (#856, unchanged).
 * Run: node --test tests/r947-station-stale-record.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as station from '../public/js/meditation-station.js?v=0fa61e10';

const QUEST = 'meditativearts_meditation_station';
const runOf = (days) => ({ active: { [QUEST]: { progress: { meditation_station_days: days }, startedAt: Date.now() } } });

describe('#947 a finished run\'s station record does not complete the next run', () => {
  it('a re-accepted run with no meditation stays at 0 of 60', () => {
    const qs = runOf(0);
    const stale = { tsid: 'GA9JJL6KCE924IK', label: 'Patomi', days: 11, lastDay: 6990, today: 6990, todaySeconds: 60 };
    const out = station.settleStationQuest(qs, stale);
    assert.deepEqual(out, { credit: 0, seconds: 0, complete: false });
    assert.deepEqual(qs.active[QUEST].progress, { meditation_time: 0 });
  });

  it('a record ahead of the run\'s counted days is an earlier run\'s', () => {
    assert.equal(station.stationRecordInRun({ meditation_station_days: 2 }, { tsid: 'X', days: 5 }), false);
    assert.equal(station.stationCarrySeconds({ meditation_station_days: 0 }, { tsid: 'X', days: 3, todaySeconds: 40 }), 0);
  });

  it('the run\'s own record still carries the full 60 seconds (#856)', () => {
    assert.equal(station.stationRecordInRun({ meditation_station_days: 2 }, { tsid: 'X', days: 2 }), true);
    const qs = runOf(0);
    const own = { tsid: 'GHH112FHF411BUI', label: 'Level 1 East', days: 0, lastDay: null, today: 7000, todaySeconds: 5 };
    assert.equal(station.settleStationQuest(qs, own).complete, true);
    assert.equal(station.settleStationQuest(runOf(11), { tsid: 'X', days: 11 }).complete, true, 'a finished run not yet turned in');
  });
});
