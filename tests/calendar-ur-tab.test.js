/**
 * #838 (Austin 2026-11-30): the Calendar window has an "Ur's calendar" tab that shows Ur's year as
 * Glitch's calendar page did, for browsing only: Ur's months in eight-day weeks (js/game-day.js),
 * today's Ur date marked, Glitch's Ur holidays (UR_HOLIDAYS: Croppaday, Belabor Day...). The real
 * calendar stays the default at every opening, and Ur's own Zilloween stays off (October only).
 * Remake: js/ur-calendar.js, features/calendar-feature.js (inventions real-world-calendar).
 * Run: node --test tests/calendar-ur-tab.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DAY_NAMES, MONTH_LENGTHS, MONTH_NAMES, dametimeParts } from '../public/js/game-day.js?v=72598839';
import { UR_HOLIDAYS, urDayOfYear, urHolidaysOn, urYear } from '../public/js/ur-calendar.js?v=610777d0';
import { page } from './social-fake-dom.js';

const LA = 'America/Los_Angeles';
const saved = { document: globalThis.document, window: globalThis.window };
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
});

function soloEngine() {
  const data = {};
  return {
    mode: 'solo',
    started: true,
    quoinState: { collectedToday: 0, dailyLimit: 100 },
    query: () => null,
    setData(k, v) { data[k] = v; },
    data,
    param: () => null,
    pc: { energy: 50, mood: 40, energyMax: 100 },
  };
}

async function drawAt(at) {
  const { doc } = page();
  globalThis.document = doc;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const mod = await import('../public/js/features/calendar-feature.js?v=2e88d4e9');
  const engine = soloEngine();
  mod.closeCalendar(engine);
  mod.openCalendar(engine, { at, timeZone: LA });
  return { box: doc.body.querySelector('.ur-calendar'), mod, engine };
}

const NOW = Date.parse('2026-11-30T19:00:00Z');

describe("Ur's year (js/ur-calendar.js)", () => {
  it("lays Ur's twelve months out from game-day.js, in eight-day weeks with the client's weekday turn", () => {
    const p = dametimeParts(NOW);
    const y = urYear(p.year);
    assert.deepEqual(y.months.map((m) => m.name), MONTH_NAMES);
    assert.deepEqual(y.months.map((m) => m.days.length), MONTH_LENGTHS);
    const today = y.months.flatMap((m) => m.days).find((d) => d.start <= NOW && NOW < d.end);
    assert.equal(today.month, p.month);
    assert.equal(today.day, p.monthDay);
    assert.equal(DAY_NAMES[today.weekDay], p.weekDay, "the weekday column is the clock's weekday");
  });

  it("names Glitch's Ur holidays on their days, and no Zilloween", () => {
    assert.deepEqual(urHolidaysOn({ month: 'Junuary', day: 17 }), ['Croppaday']);
    assert.deepEqual(urHolidaysOn({ month: 'Septa', day: 1 }), ['Belabor Day']);
    for (const d of [2, 3, 4]) assert.deepEqual(urHolidaysOn({ month: 'Candy', day: d }), ['Root']);
    assert.deepEqual(urHolidaysOn({ month: 'Remember', day: 37 }), []);
    assert.equal(UR_HOLIDAYS.some((h) => /zilloween/i.test(h.label)), false);
    assert.equal(UR_HOLIDAYS.length, 8);
    assert.equal(urDayOfYear('Spork', 1), 29);
  });
});

describe("the Calendar window's Ur's calendar tab", () => {
  it('opens on the real calendar; the tab shows the Ur year with today marked and the holidays', async () => {
    const { box, mod, engine } = await drawAt(NOW);
    const tabs = box.querySelectorAll('[data-cal-tab]');
    assert.deepEqual(tabs.map((b) => [b.dataset.calTab, b.textContent, b.getAttribute('aria-selected')]), [['real', 'Real calendar', 'true'], ['ur', "Ur's calendar", 'false']]);
    assert.ok(box.querySelector('.cal-month[data-month="2026-11"]'), 'real months by default');
    assert.equal(box.querySelectorAll('.cal-month[data-ur-month]').length, 0);
    assert.equal(engine.data.calendarView, 'real');

    box.querySelector('[data-cal-tab="ur"]').click();
    assert.equal(engine.data.calendarView, 'ur');
    assert.equal(box.querySelector('[data-cal-tab="ur"]').getAttribute('aria-selected'), 'true');
    const months = box.querySelectorAll('.cal-month[data-ur-month]');
    assert.deepEqual(months.map((m) => m.dataset.urMonth), MONTH_NAMES);
    assert.equal(box.querySelectorAll('.cal-month[data-month]').length, 0, 'no real months on this tab');
    const p = dametimeParts(NOW);
    assert.equal(engine.data.calendarYear, String(p.year));
    const today = box.querySelectorAll('.cal-day.today');
    assert.equal(today.length, 1);
    assert.equal(today[0].dataset.urDay, `${p.month}-${p.monthDay}`);
    assert.match(box.querySelector('.cal-now').textContent, new RegExp(`^Right at this very moment, it's .*, Year ${p.year}$`));
    // The week's heads are Ur's eight days.
    const grid = box.querySelectorAll('.cal-grid')[0];
    assert.deepEqual(grid.children.filter((c) => c.classList.contains('cal-head')).map((c) => c.textContent), DAY_NAMES.map((d) => d.slice(0, 3)));
    // Holidays on their days, with a tip in real time.
    const crop = box.querySelector('.cal-day[data-ur-day="Junuary-17"]');
    assert.equal(crop.dataset.holiday, 'Croppaday');
    assert.match(crop.title, /^Croppaday: a holiday on Ur's calendar \(About \d+ real world (day|hour)s? (ago|from now)\)\./);
    assert.equal(box.querySelector('.cal-day[data-ur-day="Septa-1"]').dataset.holiday, 'Belabor Day');
    // For browsing only: no events or Feats on Ur's days, and no Zilloween.
    assert.equal(box.querySelectorAll('.cal-day').some((c) => c.dataset.ev), false);
    assert.doesNotMatch(box.textContent, /Zilloween/);
    assert.equal(box.querySelectorAll('.cal-day').some((c) => /Zilloween/.test(c.title)), false);

    // A year on and back.
    const yearButton = (label) => box.querySelector('.cal-yearbar').children.find((b) => b.getAttribute?.('aria-label') === label);
    yearButton(`Year ${p.year + 1}`).click();
    assert.equal(engine.data.calendarYear, String(p.year + 1));
    assert.equal(box.querySelectorAll('.cal-day.today').length, 0);
    yearButton(`Year ${p.year + 2}`).click();
    assert.equal(engine.data.calendarYear, String(p.year + 2));
    // Today takes it back to this year, today marked.
    box.querySelector('[data-cal-ur-today]').click();
    assert.equal(engine.data.calendarYear, String(p.year));
    assert.equal(box.querySelectorAll('.cal-day.today').length, 1);

    // Back to the real calendar; and the real one is the default at the next opening.
    box.querySelector('[data-cal-tab="real"]').click();
    assert.ok(box.querySelector('.cal-month[data-month="2026-11"]'));
    box.querySelector('[data-cal-tab="ur"]').click();
    mod.closeCalendar(engine);
    mod.openCalendar(engine, { at: NOW, timeZone: LA });
    assert.equal(engine.data.calendarView, 'real');
    assert.ok(box.querySelector('.cal-month[data-month="2026-11"]'));
    mod.closeCalendar(engine);
  });

  it('opens on the Ur tab and year from QA options', async () => {
    const { box, mod, engine } = await drawAt(NOW);
    mod.closeCalendar(engine);
    mod.openCalendar(engine, { at: NOW, timeZone: LA, view: 'ur', year: 100 });
    assert.equal(engine.data.calendarView, 'ur');
    assert.equal(engine.data.calendarYear, '100');
    assert.match(box.querySelector('.cal-yearbar').textContent, /Year 100/);
    mod.closeCalendar(engine);
  });
});
