/**
 * Lane hints (live chat 2026-12-13, no ticket): a player could not find the holiday calendar ("my search
 * failed me"); another found it by clicking the clock in the top bar. The design stays; the way in is named:
 *  - online, the clock opens the hi sign board (whose Calendar button opens the Calendar), and its tooltip
 *    said nothing of either: Modern's top bar tooltip on it now names the Calendar first;
 *  - solo, the clock is the Calendar's own and its tooltip already says so;
 *  - Classic keeps the client's own words on its date block (DateTimeUI.as 62);
 *  - the Encyclopedia has a "How do I…" guide for it, so a search for calendar, holidays or events finds it.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOARD_TEXT } from '../public/js/hi-signs-mp.js?v=fb2368df';
import { CALENDAR_TEXT } from '../public/js/calendar.js?v=ebf21796';
import { GUIDES, guideTexts } from '../tools/encyclopedia/guides.mjs';
import { addFacts, createIndex, search } from '../public/encyclopedia/search-core.js?v=ec214beb';
import { page } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');

const saved = { document: globalThis.document, window: globalThis.window };
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
});

describe('the clock names the Calendar', () => {
  it('online: the clock that opens the hi sign board has a tooltip naming the Calendar', async () => {
    assert.equal(BOARD_TEXT.clockTip, 'Calendar, hi signs and daily limits');
    const { doc, game } = page();
    const clock = doc.createElement('span');
    clock.id = 'dametime-clock';
    clock.setAttribute('title', 'Hairday, 3rd of Remember, Year 25');
    game.append(clock);
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const { hiSignsFeature } = await import('../public/js/features/hi-signs-feature.js?v=e269838f');
    hiSignsFeature._reset();
    const client = { state: 'online', on() {}, send() { return true; } };
    const engine = { mode: 'multiplayer', started: true, quoinState: { collectedToday: 0, dailyLimit: 100 }, setData() {}, param: () => null, pc: {}, query: (name) => (name === 'realtimeClient' ? client : null) };
    hiSignsFeature._attachMp(engine, client);
    assert.equal(clock.dataset.hiBoard, '', 'the clock is the board\'s');
    assert.equal(clock.dataset.tip, BOARD_TEXT.clockTip);
    assert.match(clock.dataset.tip, /^Calendar/);
    // The board it opens has the Calendar button.
    clock.click();
    const board = doc.body.querySelector('.hi-board');
    assert.equal(board.hidden, false);
    assert.equal(board.querySelector('[data-calendar-open]')?.textContent, 'Calendar');
    // Open, the clock is expanded, so the top bar's tooltip stays off it (it came back over the board each tick).
    assert.equal(clock.getAttribute('role'), 'button');
    assert.equal(clock.getAttribute('aria-expanded'), 'true');
    clock.click();
    assert.equal(board.hidden, true);
    assert.equal(clock.getAttribute('aria-expanded'), 'false');
  });

  it('solo: the clock is the Calendar\'s, says so, and is expanded while the Calendar is open', async () => {
    assert.equal(CALENDAR_TEXT.clockTip, 'Calendar: events and Feats');
    const { doc, game } = page();
    const clock = doc.createElement('span');
    clock.id = 'dametime-clock';
    game.append(clock);
    globalThis.document = doc;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const { calendarFeature, openCalendar, closeCalendar } = await import('../public/js/features/calendar-feature.js?v=314c242c');
    const engine = { mode: 'solo', started: true, quoinState: { collectedToday: 3, dailyLimit: 100 }, setData() {}, param: () => null, pc: {}, query: () => null };
    calendarFeature.init(engine);
    assert.equal(clock.dataset.tip, CALENDAR_TEXT.clockTip);
    openCalendar(engine);
    assert.equal(clock.getAttribute('aria-expanded'), 'true');
    closeCalendar(engine);
    assert.equal(clock.getAttribute('aria-expanded'), 'false');
  });

  it('the top bar shows no tooltip on an expanded control', () => {
    assert.ok(read('js/ui/topbar.js').includes("if (!text || el.getAttribute('aria-expanded') === 'true' || !el.getClientRects().length) return;"));
  });

  it('Classic keeps the client\'s words on its date block', () => {
    assert.ok(read('js/classic/classic-topbar.js').includes("const tip = clock.dataset.hiBoard !== undefined ? 'Daily limits and things' : 'Calendar';"));
  });

  it('the top bar shows a data-tip on the nameplate, where the clock is', () => {
    const topbar = read('js/ui/topbar.js');
    assert.ok(topbar.includes("installTooltips(doc, [bar, doc.getElementById('street-nameplate')])"));
    assert.match(read('play/index.html'), /<div id="street-nameplate"[^>]*>[\s\S]{0,200}<span id="dametime-clock"/);
  });
});

describe('the Encyclopedia finds the Calendar', () => {
  const g = GUIDES.find((x) => x.slug === 'calendar');

  it('has a guide that says where it is, in plain words', () => {
    assert.ok(g, 'a calendar guide');
    assert.equal(g.question, 'Where is the calendar of events and holidays?');
    const text = guideTexts(g).join('\n');
    assert.match(text, /Click the clock beside the street name/);
    assert.match(text, /Press the Calendar button/);
    assert.match(text, /Classic interface/);
    for (const t of [g.question, ...guideTexts(g)]) assert.doesNotMatch(t, /[—–]/);
  });

  it('a search for calendar, holidays or events brings it first (the built search)', () => {
    const data = JSON.parse(read('encyclopedia/search.json'));
    const index = createIndex(data.entries, data.sections);
    for (const [s, path] of Object.entries(data.facts || {})) addFacts(index, s, JSON.parse(read(`encyclopedia/${path}`)));
    for (const q of ['calendar', 'holiday calendar', 'holidays', 'events calendar', 'when is glitchmas']) {
      const top = search(index, q).hits[0];
      assert.equal(top ? `${top.e.s}:${top.e.id}` : 'nothing', 'how:calendar', q);
    }
  });

  it('its page is built, and the guides index and A Holiday Thing link it', () => {
    assert.ok(read('encyclopedia/how/calendar/index.html').includes('<h1>Where is the calendar of events and holidays?</h1>'));
    assert.ok(read('encyclopedia/how/index.html').includes('href="calendar/"'));
    assert.ok(read('encyclopedia/quests/glitchmas2010/index.html').includes('encyclopedia/how/calendar/">'));
  });
});
