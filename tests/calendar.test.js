/**
 * The Calendar (register G800).
 * Source: glitch-client com/tinyspeck/engine/port/DateTimeDialog.as 131-160 (the Calendar button in
 * the clock's dialog), TSFrontController.as openCalendarPage 4353-4358 (/calendar/), the 2012
 * calendar page (Ur's year in eight-day weeks, real-world tips).
 * Remake (Austin 2026-11-30): a real-world calendar of the events and Feats, not Ur's year
 * (tests/calendar-real.test.js has the reproduction). js/calendar.js, features/calendar-feature.js,
 * features/hi-signs-feature.js (the board's Calendar button), features/solo-feats-feature.js
 * calendarFeats, classic/classic-topbar.js.
 * Run: node --test tests/calendar.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as calendar from '../public/js/calendar.js?v=0712d2dc';
import {
  CALENDAR_TEXT,
  aboutWhen,
  calendarEvents,
  dayEvents,
  eventWindow,
  eventsBetween,
  featRunAt,
  featTurns,
  featAnchor,
  fmtLocal,
  monthAt,
  realMonth,
  urLine,
  urMidnight,
  zoneMidnight,
} from '../public/js/calendar.js?v=0712d2dc';
import { GAME_DAY_MS, dametimeParts } from '../public/js/game-day.js?v=72598839';
import { RUN_MS, runAt } from '../public/js/feats-mp.js?v=f5e5df59';
import { calendarSeasons } from '../public/js/seasons.js?v=b3046de4';
import { page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const client = join(root, '..', 'glitch-client');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// 11:10 pm Pacific on 2026-11-21, the night before Pot Luck Day.
const NOW = Date.parse('2026-11-22T07:10:00Z');

describe('real months, in your own time zone', () => {
  it('lays a month out in weeks from Sunday, one cell a day from your midnight to the next', () => {
    const nov = realMonth(2026, 11, { timeZone: 'America/New_York' });
    assert.equal(nov.key, '2026-11');
    assert.equal(nov.days.length, 30);
    assert.equal(nov.lead, 0, 'November 1 2026 is a Sunday');
    assert.equal(realMonth(2026, 10, { timeZone: 'UTC' }).lead, 4, 'October 1 2026 is a Thursday');
    assert.equal(realMonth(2027, 2, { timeZone: 'UTC' }).days.length, 28);
    assert.equal(nov.days[0].start, Date.parse('2026-11-01T04:00:00Z'), 'midnight in New York (daylight time)');
    assert.equal(nov.days[1].start, Date.parse('2026-11-02T05:00:00Z'), 'a 25-hour day as the clocks go back');
    assert.equal(nov.days[29].end, zoneMidnight(2026, 12, 1, 'America/New_York'));
    assert.deepEqual(monthAt(NOW, 0, { timeZone: 'America/Los_Angeles' }), { y: 2026, m: 11 });
    assert.deepEqual(monthAt(NOW, -11, { timeZone: 'America/Los_Angeles' }), { y: 2025, m: 12 });
    assert.deepEqual(monthAt(NOW, 2, { timeZone: 'America/Los_Angeles' }), { y: 2027, m: 1 });
  });

  it("keeps today's Ur date as one small line, as the clock says it", () => {
    const p = dametimeParts(NOW);
    assert.equal(urLine(NOW), `On Ur: ${p.monthDay} ${p.month}, Year ${p.year}`);
  });

  it("has none of Ur's own calendar: no Ur year, no Ur holidays, no Ur Zilloween", () => {
    for (const gone of ['UR_HOLIDAYS', 'urHolidaysOn', 'urYear', 'urDayOfYear', 'DAMETIME_ZILLOWEEN', 'dametimeZilloween']) assert.equal(calendar[gone], undefined, gone);
    const src = read('public/js/calendar.js');
    // The dates come from js/seasons.js (REAL_WINDOWS, PI_DAY, potLuckWindow), never a second copy.
    assert.doesNotMatch(src, /urMidnight\(y(?: \+ 1)?, (?:1[0-2]|[1-9]), \d+\)/);
    assert.match(src, /REAL_WINDOWS\[id\]/);
    assert.match(src, /PI_DAY\.month/);
  });

  it('says how far off a day is in the page\'s words', () => {
    assert.equal(aboutWhen(NOW + 12 * 86_400_000, NOW), 'About 12 real world days from now');
    assert.equal(aboutWhen(NOW - 4 * 3_600_000, NOW), 'About 4 real world hours ago');
    assert.equal(aboutWhen(NOW + 60_000, NOW), 'About 1 real world minute from now');
  });
});

describe('the events the remake runs, on their real dates', () => {
  it('Pot Luck Day starts at midnight on Ur\'s clock (Pacific) and is shown in your own zone', () => {
    const rows = calendarEvents(NOW);
    const pot = rows.find((r) => r.id === 'pot_luck_day');
    assert.equal(pot.on, false);
    assert.equal(pot.glitch, false, 'a Groddle original');
    assert.equal(pot.start, Date.parse('2026-11-22T08:00:00Z'));
    assert.equal(pot.end, Date.parse('2026-11-30T08:00:00Z'));
    assert.equal(fmtLocal(pot.start, { locale: 'en-US', timeZone: 'America/New_York' }), 'Sun, Nov 22, 3:00 AM');
    assert.equal(fmtLocal(pot.start, { locale: 'en-US', timeZone: 'Europe/London' }), 'Sun, Nov 22, 8:00 AM');
    assert.deepEqual(new Set(rows.map((r) => r.id)), new Set(['pot_luck_day', 'glitchmas', 'pi_day', 'zilloween', 'new_ur', 'new_ur_eve']));
    // Soonest first.
    assert.deepEqual(rows.map((r) => r.start), [...rows.map((r) => r.start)].sort((a, b) => a - b));
  });

  it('every window agrees with seasons.js, hour by hour, across a year', () => {
    const t0 = Date.parse('2026-01-01T00:30:00Z');
    for (let t = t0; t < t0 + 366 * 86_400_000; t += 3_600_000) {
      const on = new Set(calendarSeasons(t));
      for (const id of ['zilloween', 'glitchmas', 'pi_day', 'pot_luck_day', 'new_ur']) {
        const y = new Date(t).getUTCFullYear();
        const inside = [y - 1, y, y + 1].some((yy) => {
          const w = eventWindow(id, yy);
          return w.start <= t && t < w.end;
        });
        assert.equal(inside, on.has(id), `${id} at ${new Date(t).toISOString()}`);
      }
    }
  });

  it('marks the days an event covers, and when it starts or ends inside one', () => {
    const rows = eventsBetween(Date.parse('2026-11-01T00:00:00Z'), Date.parse('2026-12-01T00:00:00Z'), NOW);
    const pot = rows.find((r) => r.id === 'pot_luck_day');
    const la = realMonth(2026, 11, { timeZone: 'America/Los_Angeles' });
    assert.deepEqual(dayEvents(la.days[21], rows).map((e) => [e.row.id, e.whole]), [['pot_luck_day', true]]);
    assert.deepEqual(dayEvents(la.days[20], rows), []);
    // In New York Pot Luck Day starts at 3:00 AM on the 22nd and ends at 3:00 AM on the 30th.
    const ny = realMonth(2026, 11, { timeZone: 'America/New_York' });
    const [first] = dayEvents(ny.days[21], rows);
    assert.equal(first.from, pot.start);
    const [last] = dayEvents(ny.days[29], rows);
    assert.equal(last.to, pot.end);
  });

  it('every occurrence in the months shown, Glitchmas across New Year included', () => {
    const rows = eventsBetween(Date.parse('2026-12-01T08:00:00Z'), Date.parse('2027-04-01T07:00:00Z'), NOW);
    assert.deepEqual(rows.map((r) => r.id), ['glitchmas', 'new_ur', 'new_ur_eve', 'pi_day']);
    assert.equal(rows.find((r) => r.id === 'new_ur_eve').midnights.length, 6);
  });

  it('a standard-time boundary keeps midnight', () => {
    assert.equal(urMidnight(2026, 3, 8), Date.parse('2026-03-08T08:00:00Z'));
    assert.equal(urMidnight(2026, 3, 9), Date.parse('2026-03-09T07:00:00Z'));
    assert.equal(urMidnight(2026, 11, 31), urMidnight(2026, 12, 1));
  });
});

describe('the Feats', () => {
  it('online: one a real day in the server\'s order, six Ur days each, from today\'s run', () => {
    const turns = featTurns(NOW, null, 6);
    const r = runAt(NOW);
    assert.equal(turns[0].feat, r.feat);
    assert.equal(turns[0].start, r.start);
    assert.equal(RUN_MS, 6 * GAME_DAY_MS);
    for (let i = 1; i < turns.length; i += 1) {
      assert.equal(turns[i].start, turns[i - 1].end);
      assert.equal(turns[i].feat, runAt(turns[i].start).feat);
    }
  });

  it('online: follows the run the server sent when its order was moved', () => {
    const r = runAt(NOW);
    const other = runAt(NOW + 3 * RUN_MS).feat;
    const anchor = featAnchor(NOW, { feat: other, start: r.start, end: r.end });
    assert.equal(featRunAt(NOW, anchor).feat, other);
    assert.equal(featRunAt(NOW + RUN_MS, anchor).feat, runAt(NOW + 4 * RUN_MS).feat);
  });

  it('the Feat feature answers calendarFeats in both modes', () => {
    const src = read('public/js/features/solo-feats-feature.js');
    assert.match(src, /calendarFeats\(\) \{/);
    assert.match(src, /return \{ mode: 'world', run: /);
    assert.match(src, /return \{ mode: 'solo', rows: featRows\(state\)/);
  });
});

describe('the window', () => {
  it('online puts each listed Feat turn on its day, with its blurb', async () => {
    const saved = { document: globalThis.document, window: globalThis.window };
    try {
      const { doc } = page();
      globalThis.document = doc;
      globalThis.window = { addEventListener() {}, removeEventListener() {} };
      const { openCalendar, closeCalendar } = await import('../public/js/features/calendar-feature.js?v=38d93783');
      const engine = { mode: 'multiplayer', query: (n) => (n === 'calendarFeats' ? { mode: 'world', run: null } : null), setData() {}, param: () => null };
      openCalendar(engine, { at: NOW, timeZone: 'America/Los_Angeles' });
      const box = doc.body.querySelector('.ur-calendar');
      const marks = box.querySelectorAll('.cal-day').filter((c) => c.querySelector('.feat'));
      assert.equal(marks.length, 7, "today's Feat and the six after it");
      const turns = featTurns(NOW, null, 6);
      assert.deepEqual(marks.map((c) => c.querySelector('.feat').dataset.feat), turns.map((f) => f.feat));
      assert.match(marks[0].title, /^.*Feat: /);
      assert.equal(box.querySelectorAll('.cal-month').length, 3);
      assert.equal(box.querySelector('.cal-month').dataset.month, '2026-11');
      closeCalendar(engine);
    } finally {
      globalThis.document = saved.document;
      globalThis.window = saved.window;
    }
  });
});

describe('where the Calendar opens', () => {
  it("Glitch's clock dialog had a Calendar button", { skip: !existsSync(client) }, () => {
    const as = readFileSync(join(client, 'com/tinyspeck/engine/port/DateTimeDialog.as'), 'utf8');
    assert.match(as, /label: 'Calendar'/);
    assert.match(as, /openCalendarPage/);
  });

  it('the hi sign board (the clock dialog online) has one; solo the clock opens it; Classic passes the click on', () => {
    assert.match(read('public/js/features/hi-signs-feature.js'), /new CustomEvent\('groddle:calendar'\)/);
    const feature = read('public/js/features/calendar-feature.js');
    assert.match(feature, /export const CALENDAR_EVENT = 'groddle:calendar'/);
    assert.match(feature, /engine\?\.mode === 'multiplayer'\) return;/);
    assert.match(read('public/js/classic/classic-topbar.js'), /clock\?\.dataset\.calendar !== undefined/);
    assert.match(read('public/js/features/index.js'), /FEATURES\.push\(calendarFeature\)/);
  });
});
