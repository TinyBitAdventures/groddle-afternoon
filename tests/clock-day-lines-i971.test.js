/**
 * I971 (Austin 2026-12-31): the clock's window says the real time left until the new day and what today came
 * to (js/clock-day-lines.js; DateTimeDialog.as 229-232, 262-267), online on the hi sign board and solo on the
 * Calendar, from the record the New Day screen reads (features/daily-history-feature.js dayTotals).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { clockDayLines, dayLeftText, mountClockDay } from '../public/js/clock-day-lines.js?v=8be0f79e';
import { dailyHistoryFeature, sampleDailyHistory } from '../public/js/features/daily-history-feature.js?v=c11a64ea';
import { page } from './social-fake-dom.js';

const MIN = 60_000;
const said = (lines) => lines.map((runs) => runs.map((r) => r.text).join(''));

describe('I971 the clock window: time to the new day, and today', () => {
  it('words the time left in hours and minutes', () => {
    assert.equal(dayLeftText(115 * MIN + 59_000), '1 hour 55 mins');
    assert.equal(dayLeftText(240 * MIN), '4 hours');
    assert.equal(dayLeftText(121 * MIN), '2 hours 1 min');
    assert.equal(dayLeftText(12 * MIN), '12 mins');
    assert.equal(dayLeftText(59_000), 'Less than a minute');
    assert.equal(dayLeftText(-5), 'Less than a minute');
  });

  it('says both lines, and only the time where nobody keeps the totals', () => {
    assert.deepEqual(said(clockDayLines({ msLeft: 115 * MIN, today: { energy: 746, imagination: 13981.4 } })), [
      '1 hour 55 mins of real time until the new day',
      'Today: 746 energy spent, 13,981 imagination gained',
    ]);
    assert.equal(clockDayLines({ msLeft: MIN }).length, 1);
  });

  it('reads the totals the New Day screen will read', () => {
    dailyHistoryFeature.restore(null);
    const engine = { pc: { energy: 90, imagination: 100, xp: 0 }, questState: { completed: [] }, learnedSkills: [], badgesUnlocked: [], setData() {} };
    assert.deepEqual(dailyHistoryFeature.dayTotals(engine), { energy: 0, imagination: 0 });
    sampleDailyHistory(engine);
    Object.assign(engine.pc, { energy: 70, imagination: 160 });
    sampleDailyHistory(engine);
    assert.deepEqual(dailyHistoryFeature.dayTotals(engine), { energy: 20, imagination: 60 });
    const recap = dailyHistoryFeature.newDayRecap(engine, { reset: false });
    assert.deepEqual([recap.energy, recap.imagination], [20, 60]);
    assert.equal(dailyHistoryFeature.dayTotals({}), null);
    dailyHistoryFeature.restore(null);
  });

  it('is drawn again only when what it says changed, at most once a second', () => {
    const { doc } = page();
    let ms = 3 * MIN;
    const box = mountClockDay(doc, () => clockDayLines({ msLeft: ms, today: { energy: 1, imagination: 2 } }));
    assert.equal(box.children.length, 2);
    assert.equal(box.tick(5000), false, 'nothing changed');
    ms = 2 * MIN;
    assert.equal(box.tick(5500), false, 'not yet');
    assert.equal(box.tick(6100), true);
    assert.match(box.children[0].textContent, /^2 mins of real time/);
  });

  it("stands under the date in both of the clock's windows, in the game's own font", () => {
    const hi = readFileSync(new URL('../public/js/features/hi-signs-feature.js', import.meta.url), 'utf8');
    const cal = readFileSync(new URL('../public/js/features/calendar-feature.js', import.meta.url), 'utf8');
    assert.ok(hi.includes('board.limits, urDate, board.day, you'));
    assert.ok(cal.includes('parts.push(dayLines, limits)'));
    for (const src of [hi, cal]) assert.equal(src.includes('var(--font-system); }'), false);
  });
});
