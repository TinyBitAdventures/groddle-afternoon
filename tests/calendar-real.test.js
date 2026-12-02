/**
 * The Calendar is a real-world calendar (Austin 2026-11-30: "the calendar should show only the events
 * by real times. Zilloween in Oct, Thanksgiving on Thanksgiving week and Glitchmas during Christmas and
 * so forth"), and Zilloween runs only in its real-world window (no Zilloween on Ur's own Remember 25-37).
 * Glitch's calendar page showed Ur's year (js/calendar.js header); this is ours (inventions register
 * real-world-calendar, zilloween-real-dates-only).
 * Remake: js/calendar.js, features/calendar-feature.js, js/seasons.js (SEASONS, REAL_WINDOWS, PI_DAY).
 * Run: node --test tests/calendar-real.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { activeSeasons } from '../public/js/seasons.js?v=b3046de4';
import { dametimeParts } from '../public/js/game-day.js?v=2a244305';
import { page } from './social-fake-dom.js';

const LA = 'America/Los_Angeles';
const saved = { document: globalThis.document, window: globalThis.window };
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
});

function soloEngine(over = {}) {
  return {
    mode: 'solo',
    started: true,
    quoinState: { collectedToday: 0, dailyLimit: 100 },
    query: () => null,
    setData() {},
    param: () => null,
    pc: { energy: 50, mood: 40, energyMax: 100 },
    ...over,
  };
}

/** The Calendar window drawn in the small fake DOM at a fixed moment and zone. */
async function drawAt(at, over = {}) {
  const { doc } = page();
  globalThis.document = doc;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const mod = await import('../public/js/features/calendar-feature.js?v=542a4038');
  const engine = soloEngine(over);
  mod.closeCalendar(engine);
  mod.openCalendar(engine, { at, timeZone: LA });
  return { box: doc.body.querySelector('.ur-calendar'), mod, engine };
}

const evOf = (box, key) => {
  const cell = box.querySelector(`.cal-day[data-day="${key}"]`);
  assert.ok(cell, `a cell for ${key}`);
  return String(cell.dataset.ev || '').split(' ').filter(Boolean);
};

const UR_ONLY = ['AlphCon', 'Lemadan', 'Pot Twoday', 'Root', 'Sprinkling', 'Croppaday', 'Belabor Day', 'Recurse Eve'];
const UR_MONTHS = ['Primuary', 'Spork', 'Bruise', 'Candy', 'Fever', 'Junuary', 'Septa', 'Remember', 'Doom', 'Widdershins', 'Eleventy', 'Recurse'];

describe('the Calendar shows real months', () => {
  it('Zilloween on October 17 to November 1, Pot Luck Day on Thanksgiving week, no Ur-only holiday', async () => {
    // October 20, 2026, noon on Ur's clock: the window opens on October and the months after it.
    const { box, mod, engine } = await drawAt(Date.parse('2026-10-20T19:00:00Z'));
    assert.ok(box.querySelector('.cal-month[data-month="2026-10"]'), 'October 2026 is shown');
    assert.ok(box.querySelector('.cal-month[data-month="2026-11"]'), 'November 2026 is shown');
    assert.ok(box.querySelector('.cal-month[data-month="2026-12"]'), 'December 2026 is shown');
    assert.ok(box.querySelector('.cal-day.today[data-day="2026-10-20"]'), 'today is marked');

    for (let d = 17; d <= 31; d += 1) assert.ok(evOf(box, `2026-10-${d}`).includes('zilloween'), `Zilloween on Oct ${d}`);
    assert.ok(evOf(box, '2026-11-01').includes('zilloween'), 'Zilloween on Nov 1');
    assert.ok(!evOf(box, '2026-10-16').includes('zilloween'), 'not before Oct 17');
    assert.ok(!evOf(box, '2026-11-02').includes('zilloween'), 'not after Nov 1');

    // US Thanksgiving 2026 is Thursday November 26: Sunday 22 to Sunday 29 (seasons.js potLuckWindow).
    for (let d = 22; d <= 29; d += 1) assert.ok(evOf(box, `2026-11-${d}`).includes('pot_luck_day'), `Pot Luck Day on Nov ${d}`);
    assert.ok(!evOf(box, '2026-11-21').includes('pot_luck_day'));
    assert.ok(!evOf(box, '2026-11-30').includes('pot_luck_day'));

    // Glitchmas December 12 to January 3; Happy New Ur from December 26 with its show on the 31st.
    assert.ok(evOf(box, '2026-12-12').includes('glitchmas'));
    assert.ok(!evOf(box, '2026-12-11').includes('glitchmas'));
    assert.ok(evOf(box, '2026-12-26').includes('new_ur'));
    assert.ok(evOf(box, '2026-12-31').includes('new_ur_eve'));

    // Ur's own Zilloween (Remember 25-37) fell on December 3 to 5 2026: not on the calendar.
    for (const d of ['2026-12-03', '2026-12-04', '2026-12-05']) assert.deepEqual(evOf(box, d), [], d);
    assert.equal(box.querySelectorAll('.cal-day').some((c) => /zilloween_ur/.test(c.dataset.ev || '')), false);

    const text = box.textContent;
    const tips = box.querySelectorAll('.cal-day').map((c) => c.title).join(' ');
    for (const name of UR_ONLY) {
      assert.doesNotMatch(text, new RegExp(`\\b${name}\\b`), `${name} is not on the calendar`);
      assert.doesNotMatch(tips, new RegExp(`\\b${name}\\b`), `${name} is in no tip`);
    }
    for (const sec of box.querySelectorAll('.cal-month')) {
      const h = sec.querySelector('.cal-month-name').textContent;
      assert.ok(!UR_MONTHS.some((m) => h.includes(m)), h);
    }
    // Today's Ur date stays, small, under the header.
    assert.match(box.querySelector('.cal-ur').textContent, /^On Ur: \d+ [A-Z][a-z]+, Year \d+$/);
    mod.closeCalendar(engine);
  });
});

describe('Zilloween is only in its real-world window', () => {
  it('Remember 25 outside October is not Zilloween', () => {
    const t = Date.parse('2026-12-03T12:00:00Z');
    const p = dametimeParts(t);
    assert.equal(p.month, 'Remember');
    assert.ok(p.monthDay >= 25, `Ur's Zilloween days (${p.monthDay} Remember)`);
    assert.deepEqual(activeSeasons(t, { dametime: p }).ids, []);
    // October is still Zilloween.
    assert.deepEqual(activeSeasons(Date.parse('2026-10-20T19:00:00Z'), { dametime: dametimeParts(Date.parse('2026-10-20T19:00:00Z')) }).ids, ['zilloween']);
  });
});
