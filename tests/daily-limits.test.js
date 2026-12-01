/**
 * The clock window's daily limit bars (js/daily-limits.js): the rows DateTimeDialog.as drew (the daily
 * quoin limit, the meditation top), their words from the client, and the bars in the clock's window
 * online (the hi sign board, features/hi-signs-feature.js) and solo (the Calendar the clock opens,
 * features/calendar-feature.js), with the meditation feature's day (features/meditation-feature.js).
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DAILY_LIMIT_ICONS, dailyLimitRows, dailyLimitRowsFor, mountDailyLimits } from '../public/js/daily-limits.js?v=257665b5';
import { page } from './social-fake-dom.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = join(ROOT, '..', 'glitch-client', 'com/tinyspeck/engine/port/DateTimeDialog.as');

const saved = { document: globalThis.document, window: globalThis.window };
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
});

function soloEngine(over = {}) {
  return {
    mode: 'solo',
    started: true,
    quoinState: { collectedToday: 37, dailyLimit: 100 },
    query: (name) => (name === 'meditationToday' ? { value: 12, max: 100, limited: false } : null),
    setData() {},
    param: () => null,
    pc: { energy: 50, mood: 40, energyMax: 100 },
    ...over,
  };
}

describe('daily limit rows (DateTimeDialog.as 240-258)', () => {
  it('words the quoin bar as the client did', () => {
    const [q] = dailyLimitRows({ quoins: { collectedToday: 37, dailyLimit: 100 } });
    assert.deepEqual(
      { id: q.id, title: q.title, now: q.now, left: q.left, share: q.share },
      { id: 'quoins', title: 'Daily quoin limit: 100', now: '37 quoins grabbed today', left: '63 remaining', share: 0.37 },
    );
    assert.equal(dailyLimitRows({ quoins: { collectedToday: 1, dailyLimit: 150 } })[0].now, '1 quoin grabbed today');
    assert.equal(dailyLimitRows({ quoins: { collectedToday: 100, dailyLimit: 100 } })[0].left, '0 remaining');
    assert.deepEqual(dailyLimitRows({ quoins: { collectedToday: 4, dailyLimit: 0 } }), [], 'no limit, no bar (quoin_holder.visible)');
  });

  it('words the meditation bar as the client did while a top applies, and says there is none when it does not', () => {
    const [m] = dailyLimitRows({ meditation: { value: 30, max: 125, limited: true } });
    assert.equal(m.title, 'Daily max energy via meditation: 125');
    assert.equal(m.now, '30 energy gained today with meditation');
    assert.equal(m.left, '95 remaining');
    const [open] = dailyLimitRows({ meditation: { value: 30, max: 125, limited: false } });
    assert.equal(open.now, '30 energy gained today with meditation');
    assert.equal(open.left, '');
    assert.equal(open.share, null);
    assert.match(open.title, /no daily limit/);
  });

  it('has the client\'s strings', { skip: !existsSync(CLIENT) && 'no glitch-client beside the repo' }, () => {
    const as = readFileSync(CLIENT, 'utf8');
    assert.match(as, /'Daily quoin limit: '\+coin_max/);
    assert.match(as, /'quoins' : 'quoin'\) \+ ' grabbed today'/);
    assert.match(as, /'Daily max energy via meditation: '\+meditation_max/);
    assert.match(as, /'energy gained today with meditation'/);
  });

  it('draws the bars and redraws them when a count moves', () => {
    const { doc } = page();
    let n = 10;
    const section = mountDailyLimits(doc, () => dailyLimitRows({ quoins: { collectedToday: n, dailyLimit: 100 }, meditation: { value: 0, max: 100, limited: false } }));
    assert.equal(section.querySelectorAll('.daily-limit').length, 2);
    const bar = section.querySelector('[data-daily-limit="quoins"]').querySelector('.daily-limit-bar');
    assert.equal(bar.getAttribute('role'), 'meter');
    assert.equal(bar.style.getPropertyValue('--share'), '0.1');
    assert.equal(section.refresh(), false, 'nothing changed');
    n = 11;
    assert.equal(section.refresh(), true);
    assert.match(section.textContent, /11 quoins grabbed today/);
    assert.ok(existsSync(join(ROOT, 'public', DAILY_LIMIT_ICONS.quoins)), 'the coin is shipped');
    assert.ok(existsSync(join(ROOT, 'public', DAILY_LIMIT_ICONS.meditation)), 'the orb is shipped');
  });
});

describe('the bars in the clock\'s window', () => {
  it('solo: the Calendar the clock opens starts with them', async () => {
    const { doc } = page();
    globalThis.document = doc;
    const { openCalendar, closeCalendar } = await import('../public/js/features/calendar-feature.js?v=632362ec');
    const engine = soloEngine();
    openCalendar(engine);
    const box = doc.body.querySelector('.ur-calendar');
    const bars = box.querySelector('[data-daily-limits]');
    assert.ok(bars, 'the bars are in the window');
    assert.match(bars.textContent, /Daily quoin limit: 100/);
    assert.match(bars.textContent, /37 quoins grabbed today/);
    assert.match(bars.textContent, /12 energy gained today with meditation/);
    closeCalendar(engine);
  });

  it('online: the hi sign board (the 2012 clock dialog) shows them under its title', async () => {
    const { doc, game } = page();
    const clock = doc.createElement('div');
    clock.id = 'dametime-clock';
    game.append(clock);
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const { hiSignsFeature } = await import('../public/js/features/hi-signs-feature.js?v=060d620c');
    hiSignsFeature._reset();
    const client = { state: 'online', on() {}, send() { return true; } };
    const engine = soloEngine({ mode: 'multiplayer', query: (name) => (name === 'realtimeClient' ? client : name === 'meditationToday' ? { value: 0, max: 100, limited: false } : null) });
    hiSignsFeature._attachMp(engine, client);
    clock.click();
    const board = doc.body.querySelector('.hi-board');
    assert.equal(board.hidden, false);
    const bars = board.querySelector('[data-daily-limits]');
    assert.ok(bars, 'the bars are on the board');
    assert.match(bars.textContent, /Daily quoin limit: 100/);
    const kids = board.children;
    assert.ok(kids.indexOf(bars) === kids.findIndex((k) => k.tagName === 'H2') + 1, 'right under the title');
  });

  it('the meditation feature answers for its day', async () => {
    const { meditationFeature } = await import('../public/js/features/meditation-feature.js?v=65f572fa');
    const day = meditationFeature.meditationToday({ pc: { energyMax: 140, imaginationUpgrades: [] } });
    assert.deepEqual(Object.keys(day).sort(), ['limited', 'max', 'value']);
    assert.equal(day.max, 140, 'get_meditation_bonus() x the tank');
    assert.equal(day.limited, false, 'the top went on 2012-10-31');
    const rows = dailyLimitRowsFor({ quoinState: { collectedToday: 0, dailyLimit: 100 }, query: (n, e) => (n === 'meditationToday' ? meditationFeature.meditationToday(e) : null), pc: { energyMax: 140 } });
    assert.deepEqual(rows.map((r) => r.id), ['quoins', 'meditation']);
  });
});
