/**
 * #1457 (Austin 2026-12-16): the Calendar's Ur tab converts dates both ways, knows your Ur-day, counts down
 * to Ur's New Year and marks it, and greets it once an Ur year with a notice and a chime.
 * Remake: js/ur-calendar.js, js/ur-birthday.js, features/calendar-feature.js, features/hi-signs-feature.js.
 * Run: node --test tests/ur-calendar-dates-1457.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DAY_NAMES, GAME_DAY_MS, GAME_EPOCH_MS, GAME_HOUR_MS, GAME_YEAR_MS, MONTH_LENGTHS, MONTH_NAMES, setLastNewDayTs } from '../public/js/game-day.js?v=7985047b';
import {
  UR_CALENDAR_TEXT, UR_YEAR_LAST, createUrYearState, fmtRealMoment, nextUrNewYear, parseRealFields, realFields, realLeft, realToUr,
  urDateLine, urDayAt, urDayOfYear, urMomentLine, urNewYearsDay, urToReal, urYear, urYearStart, urYearToGreet, urYearTurn,
} from '../public/js/ur-calendar.js?v=3108040d';
import { buddyUrDaysSoon, urBirthdayAge, urBirthdayFacts } from '../public/js/ur-birthday.js?v=cdf22db2';
import { newUrMidnights, newUrMoment } from '../public/js/new-ur.js?v=2dc4140d';
import { page } from './social-fake-dom.js';

// The new day's key is kept in the save store: Node needs a place for it.
const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const LA = 'America/Los_Angeles';
const NY = 'America/New_York';
const saved = { document: globalThis.document, window: globalThis.window, boot: globalThis.GRODDLE_MP_BOOT };
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
  globalThis.GRODDLE_MP_BOOT = saved.boot;
});

describe('a real date to its Ur date', () => {
  it("agrees with Glitch's own calendar page (Wayback 2012-10-25: 9:15pm, Hairday, the 16th of Fever, Year 25)", () => {
    const a = realToUr({ date: '2012-10-25', time: '04:32' }, { timeZone: 'UTC' });
    assert.equal(a.ok && a.timed, true);
    assert.equal(urDateLine(a.at), 'Hairday, the 16th of Fever, Year 25');
    assert.match(urMomentLine(a.at), /^9:1\dpm, Hairday, the 16th of Fever, Year 25$/);
  });

  it('reads the fields in the player\'s own zone, summer and winter', () => {
    assert.equal(realToUr({ date: '2026-12-16', time: '20:00' }, { timeZone: NY }).at, Date.UTC(2026, 11, 17, 1));
    assert.equal(realToUr({ date: '2026-07-04', time: '20:00' }, { timeZone: NY }).at, Date.UTC(2026, 6, 5, 0));
    const t = Date.UTC(2026, 6, 5, 0, 7);
    assert.deepEqual(realFields(t, { timeZone: NY }), { date: '2026-07-04', time: '20:07' });
    assert.equal(realToUr(realFields(t, { timeZone: NY }), { timeZone: NY }).at, t);
  });

  it('with no time, every Ur day the real day touches, first and last', () => {
    const a = realToUr({ date: '2026-12-16' }, { timeZone: NY });
    assert.equal(a.timed, false);
    assert.equal(a.from.start <= a.at && a.at < a.from.end, true);
    const end = a.at + 86_400_000;
    assert.equal(a.to.start < end && end <= a.to.end, true);
  });

  it('refuses no date, a date that is not one, and dates off the calendar', () => {
    const tz = { timeZone: 'UTC' };
    for (const date of ['', 'nope', '2026-02-31', '2026-13-01']) assert.deepEqual(realToUr({ date }, tz), { ok: false, why: 'blank' }, date);
    assert.equal(parseRealFields('2028-02-29').d, 29);
    assert.deepEqual(realToUr({ date: '0002-01-01' }, tz), { ok: false, why: 'early' });
    assert.deepEqual(realToUr({ date: '2009-03-31' }, tz), { ok: false, why: 'early' });
    assert.equal(realToUr({ date: '2009-04-01' }, tz).from.start, GAME_EPOCH_MS, 'the day Ur\'s calendar starts');
    assert.deepEqual(realToUr({ date: '2200-01-01' }, tz), { ok: false, why: 'late' });
  });
});

describe('an Ur date to its real hours', () => {
  it('runs four real hours, and every day of a year makes the round trip', () => {
    for (const year of [0, 25, 126, UR_YEAR_LAST]) {
      let at = urYearStart(year);
      MONTH_NAMES.forEach((month, m) => {
        for (let day = 1; day <= MONTH_LENGTHS[m]; day += 1) {
          const a = urToReal({ year, month, day });
          assert.equal(a.day.start, at, `${month} ${day}, ${year}`);
          assert.equal(a.day.end - a.day.start, 4 * 3_600_000);
          for (const t of [a.day.start, a.day.end - 1]) {
            const back = urDayAt(t);
            assert.deepEqual([back.year, back.month, back.day], [year, month, day]);
          }
          at += GAME_DAY_MS;
        }
      });
      assert.equal(at, urYearStart(year + 1));
    }
  });

  it('through the fields and a time zone as well', () => {
    for (const [month, day] of [['Primuary', 29], ['Spork', 1], ['Eleventy', 11], ['Recurse', 1], ['Primuary', 1]]) {
      const { start } = urToReal({ year: 126, month, day }).day;
      const back = realToUr(realFields(start, { timeZone: LA }), { timeZone: LA });
      assert.deepEqual([back.from.month, back.from.day, back.from.year], [month, day, 126]);
    }
  });

  it('Recurse is one day, and the weekday turns by 307 days a year', () => {
    const recurse = urToReal({ year: 126, month: 'Recurse', day: 1 }).day;
    const newYear = urToReal({ year: 127, month: 'Primuary', day: 1 }).day;
    assert.equal(recurse.end, newYear.start);
    for (let y = 0; y < 20; y += 1) {
      const a = urDayAt(urYearStart(y)).weekDay;
      assert.equal(a, (307 * y) % 8);
      assert.equal(urYear(y).months[0].days[0].weekDay, a, 'as the grid has it');
      // 308 days on, but 307 counted: Recurse and the next 1 Primuary share a weekday.
      assert.equal(urDayAt(urYearStart(y + 1) - 1).weekDay, urDayAt(urYearStart(y + 1)).weekDay);
    }
    assert.equal(DAY_NAMES[recurse.weekDay], DAY_NAMES[newYear.weekDay]);
  });

  it('refuses a day the month does not have and a year off the calendar', () => {
    for (const bad of [{ year: 126, month: 'Recurse', day: 2 }, { year: 126, month: 'Spork', day: 4 }, { year: 126, month: 'May', day: 1 }, { year: '', month: 'Spork', day: 1 }, { year: -1, month: 'Spork', day: 1 }, { year: 1.5, month: 'Spork', day: 1 }, { year: UR_YEAR_LAST + 1, month: 'Spork', day: 1 }]) assert.equal(urToReal(bad).ok, false, JSON.stringify(bad));
  });
});

describe('the words', () => {
  it('time left in its two biggest units', () => {
    const M = 60_000;
    assert.deepEqual([1, 60, 61, 1440, 1500, 2880 + 180].map((m) => realLeft(m * M)), ['1 minute', '1 hour', '1 hour and 1 minute', '1 day', '1 day and 1 hour', '2 days and 3 hours']);
    assert.equal(realLeft(1), '1 minute');
  });
  it('no dash in any of them', () => {
    const said = Object.values(UR_CALENDAR_TEXT).map((v) => (typeof v === 'function' ? (() => { try { return String(v(['a'], 'b', 'c')); } catch { return ''; } })() : v));
    for (const t of said) assert.doesNotMatch(t, /[—–]/);
  });
});

describe('your Ur-day', () => {
  const MADE = urToReal({ year: 100, month: 'Fever', day: 16 }).day.start + 5 * GAME_HOUR_MS;
  it('knows the day, the age and the next one, as the Butler counts it', () => {
    const day = (year, month, d) => urToReal({ year, month, day: d }).day.start + GAME_HOUR_MS;
    const at = (t) => { const f = urBirthdayFacts(MADE, t); return [f.age, f.today, f.next.age, f.next.at]; };
    const on = (y) => urToReal({ year: y, month: 'Fever', day: 16 }).day.start;
    assert.deepEqual(at(MADE + 1), [0, false, 1, on(101)], 'the day of making is no Ur-day');
    assert.deepEqual(at(day(101, 'Fever', 15)), [0, false, 1, on(101)]);
    assert.deepEqual(at(day(101, 'Fever', 16)), [1, true, 2, on(102)]);
    assert.deepEqual(at(day(101, 'Fever', 17)), [1, false, 2, on(102)]);
    assert.deepEqual(at(day(103, 'Primuary', 1)), [2, false, 3, on(103)]);
    for (let t = MADE; t < MADE + 3 * GAME_YEAR_MS; t += GAME_DAY_MS) assert.equal(urBirthdayFacts(MADE, t).today ? urBirthdayFacts(MADE, t).age : 0, urBirthdayAge(MADE, t));
    for (const bad of [0, '', null, 'nope', MADE + 10]) assert.equal(urBirthdayFacts(bad, MADE), null);
  });

  it('active buddies whose Ur-day is today or this week, soonest first', () => {
    const now = MADE + 10 * GAME_YEAR_MS;
    const iso = (ms) => new Date(ms).toISOString();
    const b = (name, imagined, seen = now) => ({ name, imagined: iso(imagined), seen: iso(seen) });
    const got = buddyUrDaysSoon([b('Later', MADE + 60 * GAME_DAY_MS), b('Soon', MADE + 12 * GAME_DAY_MS), b('Today', MADE + GAME_YEAR_MS), b('Gone', MADE, now - 400 * GAME_DAY_MS)], now);
    assert.deepEqual(got.map((x) => [x.name, x.age, x.today]), [['Today', 9, true], ['Soon', 10, false]]);
    assert.deepEqual(buddyUrDaysSoon(null, now), []);
  });
});

describe("Ur's New Year", () => {
  const start = urYearStart(127);
  it('the year ends on Recurse and turns on 1 Primuary', () => {
    assert.deepEqual(nextUrNewYear(start - 1), { year: 127, at: start });
    assert.deepEqual(nextUrNewYear(start), { year: 128, at: urYearStart(128) });
    assert.equal(urNewYearsDay(start - 1), null);
    assert.equal(urNewYearsDay(start), 127);
    assert.equal(urNewYearsDay(start + GAME_DAY_MS - 1), 127);
    assert.equal(urNewYearsDay(start + GAME_DAY_MS), null);
    assert.deepEqual(urYear(126).months.flatMap((m) => m.days).filter(urYearTurn).map((d) => [d.month, d.day, urYearTurn(d)]), [['Primuary', 1, 'new-year'], ['Recurse', 1, 'year-end']]);
    assert.equal(urDayOfYear('Recurse', 1), 307);
  });

  it('is due once an Ur year, on the day only', () => {
    assert.equal(urYearToGreet({}, start - 1), 0);
    assert.equal(urYearToGreet({}, start), 127);
    assert.equal(urYearToGreet({ greeted: 126 }, start), 127);
    assert.equal(urYearToGreet({ greeted: 127 }, start), 0);
    assert.equal(urYearToGreet({}, start + GAME_DAY_MS), 0);
    for (const bad of [undefined, null, {}, { greeted: 'x' }, { greeted: -3 }]) assert.deepEqual(createUrYearState(bad), { greeted: 0 });
  });

  const load = async () => {
    const { doc } = page();
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    return import('../public/js/features/calendar-feature.js?v=314c242c');
  };
  const game = (extra = {}) => {
    const log = { toast: [], activity: [], sound: [], saves: 0, queued: [] };
    return { log, started: true, mode: 'solo', pc: { energy: 5, currants: 7 }, setData() {}, param: () => null, query: () => null, toast: (t) => log.toast.push(t), pushActivity: (t) => log.activity.push(t), playSound: (k) => log.sound.push(k), save: () => { log.saves += 1; }, ...extra };
  };

  it('says so once with a chime, kept in the save, and gives nothing', async () => {
    const { calendarFeature, greetNewYear } = await load();
    calendarFeature.restore(undefined);
    setLastNewDayTs(start, { allowBackward: true });
    const g = game();
    assert.equal(greetNewYear(g, () => start - 1), false, 'not on Recurse');
    assert.equal(greetNewYear(g, () => start + 1000), true);
    assert.deepEqual(g.log.toast, ['Happy Ur Year 127! Out with Recurse, in with Primuary.']);
    assert.deepEqual(g.log.activity, g.log.toast);
    assert.equal(g.log.sound.length, 1);
    assert.equal(g.log.saves, 1);
    assert.deepEqual(g.pc, { energy: 5, currants: 7 });
    assert.equal(greetNewYear(g, () => start + 2000), false);
    const slice = JSON.parse(JSON.stringify(calendarFeature.save()));
    assert.deepEqual(slice, { greeted: 127 });
    calendarFeature.restore(slice);
    assert.equal(greetNewYear(g, () => start + 3000), false, 'a reload on the same day');
    assert.equal(g.log.toast.length, 1);
  });

  it('waits for the new day, the tutorial and the start, and follows the New Day screen in its queue', async () => {
    const { calendarFeature, greetNewYear } = await load();
    calendarFeature.restore({});
    const at = () => start + 1000;
    setLastNewDayTs(start - 1, { allowBackward: true });
    assert.equal(greetNewYear(game(), at), false, 'the new day has not turned');
    setLastNewDayTs(start, { allowBackward: true });
    assert.equal(greetNewYear(game({ started: false }), at), false);
    assert.equal(greetNewYear(game({ query: (h) => h === 'tutorialRunning' }), at), false);
    let show = null;
    let opts = null;
    let closed = null;
    const g = game({ queueScreen: (fn, o) => { show = fn; opts = o; return new Promise((res) => { closed = res; }); } });
    assert.equal(greetNewYear(g, at), true);
    assert.deepEqual(opts, { requiresFocus: false });
    assert.deepEqual([g.log.toast.length, calendarFeature.save().greeted], [0, 0], 'not kept before it is said');
    assert.equal(greetNewYear(g, at), false, 'queued once');
    show();
    assert.deepEqual([g.log.toast.length, calendarFeature.save().greeted], [1, 127]);
    closed();
    await new Promise((res) => { setTimeout(res, 0); });
  });

  it('never over Happy New Ur: Year 169 begins on one of its midnights (Dec 31, 2032), so it waits that out', async () => {
    const { calendarFeature, greetNewYear } = await load();
    const day = urYearStart(169);
    assert.ok(newUrMidnights(2032).some((m) => m.at === day), 'the two meet');
    calendarFeature.restore({ greeted: 168 });
    setLastNewDayTs(day, { allowBackward: true });
    const g = game();
    assert.equal(greetNewYear(g, () => day + 1000), false);
    const after = day + 2 * GAME_HOUR_MS;
    assert.equal(newUrMoment(after).phase, 'none');
    assert.equal(greetNewYear(g, () => after), true);
    assert.deepEqual(g.log.toast, ['Happy Ur Year 169! Out with Recurse, in with Primuary.']);
  });
});

describe("the Calendar's Ur tab", () => {
  const NOW = Date.parse('2026-12-17T04:00:00Z');
  const MADE = NOW - 2 * GAME_YEAR_MS - 10 * GAME_DAY_MS;
  async function draw(extra = {}) {
    const { doc } = page();
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const mod = await import('../public/js/features/calendar-feature.js?v=314c242c');
    const data = {};
    const engine = { mode: 'solo', started: true, quoinState: { collectedToday: 0, dailyLimit: 100 }, query: () => null, setData(k, v) { data[k] = v; }, data, param: () => null, pc: { imaginedAt: MADE }, ...extra };
    mod.closeCalendar(engine);
    mod.openCalendar(engine, { at: NOW, timeZone: NY, view: 'ur' });
    return { box: doc.body.querySelector('.ur-calendar'), mod, engine };
  }
  const set = (box, key, value) => {
    const n = box.querySelector(`[data-cal-field="${key}"]`);
    n.value = value;
    n.dispatch('input');
  };
  const answer = (box, id) => box.querySelector(`[data-cal-convert="${id}"]`).querySelector('output').textContent;
  const found = (box) => box.querySelectorAll('.cal-day.found').map((c) => c.dataset.urDay);

  it('says when you were imagined, your age and your next Ur-day, and marks it in any year', async () => {
    const { box, mod, engine } = await draw();
    const me = box.querySelector('[data-ur-fact="birthday"]').textContent;
    assert.ok(me.includes(`You were imagined on ${urDateLine(MADE)} (`), me);
    assert.match(me, /You are 2 Ur years old\. You turn 3 in \d+ days? and \d+ hours? \(/);
    const made = urDayAt(MADE);
    for (const year of [made.year, made.year + 1, 140]) {
      mod.openCalendar(engine, { at: NOW, timeZone: NY, view: 'ur', year });
      const marks = box.querySelectorAll('.cal-day[data-ur-birthday]');
      assert.deepEqual(marks.map((c) => c.dataset.urDay), [`${made.month}-${made.day}`]);
      assert.equal(marks[0].dataset.urBirthday, String(year - made.year));
    }
    mod.closeCalendar(engine);
  });

  it("online it reads the site's day of making and names buddies close to theirs", async () => {
    globalThis.GRODDLE_MP_BOOT = { player: { id: 7, imagined: new Date(NOW - 3 * GAME_YEAR_MS).toISOString() } };
    const { box, mod, engine } = await draw({ mode: 'multiplayer', query: (h) => (h === 'buddyUrDays' ? [{ name: 'Bo', imagined: new Date(NOW - GAME_YEAR_MS).toISOString(), seen: new Date(NOW).toISOString() }] : null) });
    const me = box.querySelector('[data-ur-fact="birthday"]').textContent;
    assert.match(me, /Happy Ur-day! You are 3 Ur years old today\./);
    assert.match(me, /Buddies' Ur-days: Bo is 1 today\./);
    mod.closeCalendar(engine);
  });

  it("counts down to Ur's New Year and marks it and Recurse", async () => {
    const { box, mod, engine } = await draw();
    const next = nextUrNewYear(NOW);
    assert.ok(box.querySelector('[data-ur-fact="new-year"]').textContent.includes(`Year ${next.year} begins in ${realLeft(next.at - NOW)} (${fmtRealMoment(next.at, { timeZone: NY })}).`));
    assert.equal(box.querySelector('.cal-day[data-ur-day="Primuary-1"]').dataset.turn, 'new-year');
    assert.match(box.querySelector('.cal-day[data-ur-day="Primuary-1"]').title, /New Year's Day: Year \d+ begins/);
    assert.equal(box.querySelector('.cal-day[data-ur-day="Recurse-1"]').dataset.turn, 'year-end');
    assert.equal(box.querySelectorAll('.cal-day[data-turn]').length, 2);
    mod.closeCalendar(engine);
  });

  it('converts both ways, turns the year shown and marks the day, keeping the field in place', async () => {
    const { box, mod, engine } = await draw();
    assert.deepEqual(found(box), [], 'nothing marked until a date is picked');
    const field = box.querySelector('[data-cal-field="date"]');
    set(box, 'date', '2012-10-25');
    set(box, 'time', '00:32');
    assert.match(answer(box, 'ur'), /^9:1\dpm, Hairday, the 16th of Fever, Year 25/);
    assert.deepEqual([engine.data.calendarYear, found(box)], ['25', ['Fever-16']]);
    assert.equal(box.querySelector('[data-cal-field="date"]'), field, 'the same field, so the keys stay in it');
    set(box, 'time', '');
    assert.match(answer(box, 'ur'), /Add a time for the exact one\.$/);
    assert.ok(found(box).length >= 6);
    set(box, 'date', '');
    assert.equal(answer(box, 'ur'), 'Pick a date.');
    assert.deepEqual(found(box), []);

    set(box, 'day', '6');
    set(box, 'month', 'Recurse');
    assert.equal(box.querySelector('[data-cal-field="day"]').value, '1', 'a month of one day');
    assert.equal(box.querySelector('[data-cal-field="day"]').children.length, 1);
    set(box, 'year', '25');
    const { start, end } = urToReal({ year: 25, month: 'Recurse', day: 1 }).day;
    assert.ok(answer(box, 'real').startsWith(`${fmtRealMoment(start, { timeZone: NY })} to ${fmtRealMoment(end, { timeZone: NY })}`));
    assert.deepEqual([engine.data.calendarYear, found(box)], ['25', ['Recurse-1']]);
    set(box, 'year', '');
    assert.equal(answer(box, 'real'), 'Pick a year from 0 to 999.');
    assert.equal(box.querySelector('[data-cal-convert="real"]').querySelector('.cal-show').disabled, true);
    mod.closeCalendar(engine);
  });
});

describe('the ways in', () => {
  it("online, the hi sign board names today's Ur date and opens Ur's calendar", async () => {
    const { doc, game } = page();
    const clock = doc.createElement('span');
    clock.id = 'dametime-clock';
    game.append(clock);
    globalThis.document = doc;
    const sent = [];
    globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: (e) => sent.push(e) };
    const { hiSignsFeature } = await import('../public/js/features/hi-signs-feature.js?v=cb4baffa');
    hiSignsFeature._reset();
    const client = { state: 'online', on() {}, send() { return true; } };
    const engine = { mode: 'multiplayer', started: true, quoinState: { collectedToday: 0, dailyLimit: 100 }, setData() {}, param: () => null, pc: {}, query: (name) => (name === 'realtimeClient' ? client : null) };
    hiSignsFeature._attachMp(engine, client);
    clock.click();
    const board = doc.body.querySelector('.hi-board');
    const dateLine = urDateLine(Date.now());
    const urDateP = board.querySelector('.hi-urdate');
    assert.ok(urDateP.textContent.startsWith(`${dateLine} `));
    // #1522: only the date text is inside .selectable; the Copy and Ur's calendar buttons stay outside.
    const selSpan = urDateP.querySelector('span.selectable');
    assert.ok(selSpan, 'Ur date text wrapped in span.selectable');
    assert.equal(selSpan.textContent, dateLine);
    const calBtn = urDateP.querySelector('[data-ur-calendar-open]');
    assert.ok(!calBtn.classList.contains('selectable'), 'Ur calendar button stays outside .selectable');
    const copyBtn = urDateP.querySelector('[data-ur-date-copy]');
    assert.ok(copyBtn && !copyBtn.classList.contains('selectable'), 'Copy button is present and non-selectable');
    assert.equal(copyBtn.textContent, 'Copy');
    const copied = [];
    const toasts = [];
    engine.toast = (msg) => toasts.push(msg);
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async (text) => { copied.push(text); } } },
    });
    try {
      copyBtn.click();
      await new Promise((res) => setImmediate(res));
      assert.deepEqual(copied, [dateLine]);
      assert.equal(copyBtn.textContent, 'Copied');
      assert.deepEqual(toasts, ['Copied']);
    } finally {
      if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
      else delete globalThis.navigator;
    }
    calBtn.click();
    assert.equal(board.hidden, true);
    assert.deepEqual(sent.map((e) => [e.type, e.detail]), [['groddle:calendar', { view: 'ur' }]]);
  });

  it('#1522: the Calendar panel marks both .cal-ur and .cal-now as selectable', async () => {
    const { doc } = page();
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const { openCalendar, closeCalendar } = await import('../public/js/features/calendar-feature.js?fresh=selectable1522');
    const engine = { mode: 'solo', started: true, quoinState: { collectedToday: 0, dailyLimit: 100 }, setData() {}, param: () => null, pc: {}, query: () => null };
    const at = Date.parse('2026-12-17T04:00:00Z');
    openCalendar(engine, { at, timeZone: NY, view: 'real' });
    const box = doc.body.querySelector('.ur-calendar');
    assert.ok(box.querySelector('.cal-ur')?.classList.contains('selectable'), '.cal-ur has selectable class');
    openCalendar(engine, { at, timeZone: NY, view: 'ur' });
    assert.ok(box.querySelector('.cal-ur')?.classList.contains('selectable'), '.cal-ur stays selectable on Ur tab');
    assert.ok(box.querySelector('.cal-now')?.classList.contains('selectable'), '.cal-now has selectable class');
    closeCalendar(engine);
  });

  it('the calendar event opens on the tab it names, the real calendar without one', async () => {
    const { doc } = page();
    globalThis.document = doc;
    const on = {};
    globalThis.window = { addEventListener: (t, f) => { on[t] = f; }, removeEventListener() {} };
    const { calendarFeature, closeCalendar } = await import('../public/js/features/calendar-feature.js?fresh=ways');
    const data = {};
    const engine = { mode: 'multiplayer', started: true, setData(k, v) { data[k] = v; }, param: () => null, pc: {}, query: () => null };
    calendarFeature.init(engine);
    on['groddle:calendar']({ detail: { view: 'ur' } });
    assert.equal(data.calendarView, 'ur');
    closeCalendar(engine);
    on['groddle:calendar']({});
    assert.equal(data.calendarView, 'real');
    closeCalendar(engine);
  });
});
