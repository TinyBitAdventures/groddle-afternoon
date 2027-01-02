/**
 * The Calendar window (register G800; rules and the source in js/calendar.js).
 *
 * Glitch put a Calendar button in the clock's dialog (DateTimeDialog.as 131-160), which opened the
 * calendar page of Ur's year. Here (Austin 2026-11-30) it is a real-world calendar:
 *  - Multiplayer: the clock's dialog is the hi sign board (features/hi-signs-feature.js), and its
 *    Calendar button opens this window (the groddle:calendar event).
 *  - Solo: the clock has no dialog of its own (the board is the multiplayer one), so the clock
 *    itself opens the Calendar; in Classic the date block passes its click on (classic-topbar.js).
 * The window says today's Ur date in one small line, lists what is on now and coming up (the events
 * with their real dates and times in your own time zone, the Feats), then three real months from this
 * one (back two and on ten with the arrows), a key to the colours, weeks from Sunday, today marked, each event on the days
 * it covers in your zone (a strip on a day it only starts or ends in), the shared Feat's turns online
 * and solo the day each finished Feat opens again. A day's tip has each event's blurb; a tap writes
 * it under its month (phones have no hover). Classic keeps its skin and shows the same window.
 *
 * #838 (Austin 2026-11-30): a second tab, "Ur's calendar", shows Ur's year as Glitch's page did, for
 * browsing only (js/ur-calendar.js): Ur's months in eight-day weeks, today's Ur date marked, Glitch's
 * Ur holidays (Croppaday, Belabor Day and the rest) on their days, a year at a time. The real calendar
 * stays the default each time the window opens; Ur's own Zilloween stays off (October only).
 *
 * #1457 (ours, inventions ur-calendar-dates): that tab also has your Ur-day (the day you were imagined,
 * your age in Ur years, the next one; online the buddies' of this week), a countdown to Ur's New Year,
 * and a converter both ways between a real date and an Ur date, which turns the year shown to the day it
 * found and marks it. Your Ur-day, New Year's Day (1 Primuary) and Recurse are marked in every year.
 * On New Year's Day, once an Ur year (the save's `greeted`), a notice and a chime say so after the New
 * Day screen: no reward, and never over Happy New Ur (js/new-ur.js, the real New Year's Eve).
 * The groddle:calendar event's detail.view 'ur' opens on this tab (the hi sign board's button).
 *
 * QA: ?autostart=1&questoffer=off&calendaropen=1 opens it; &calendarmonth=<n> starts n months from now;
 * &calendarview=ur opens Ur's calendar (&calendaryear=<n> on Ur year n). &urnewyear=1 says the New Year
 * greeting now, for the year shown by the clock (nothing is kept).
 * Canvas: calendarOpen (0 | 1), calendarMonth (the first month shown, 2026-11), calendarEvents (ids on
 * now and coming), calendarFeat, calendarView (real | ur), calendarYear (the Ur year shown on that tab). Solo the window starts with the clock window's daily limit bars
 * (js/daily-limits.js, [data-daily-limits]).
 */

import {
  CALENDAR_TEXT,
  aboutWhen,
  calendarEvents,
  dayEvents,
  eventsBetween,
  featTurns,
  fmtLocal,
  fmtSpan,
  fmtTime,
  midnightsLine,
  monthAt,
  realMonth,
  urLine,
  weekdayNames,
} from '../calendar.js?v=61c9d705';
import { FEAT_BY_ID } from '../solo-feats.js?v=c0bd6509';
import {
  UR_CALENDAR_TEXT,
  UR_YEAR_LAST,
  createUrYearState,
  fmtRealDate,
  fmtRealMoment,
  nextUrNewYear,
  realFields,
  realLeft,
  realToUr,
  urDateLine,
  urDayAt,
  urHolidaysOn,
  urMomentLine,
  urNewYearsDay,
  urNowLine,
  urToReal,
  urWeekdayHeads,
  urYear,
  urYearAt,
  urYearToGreet,
  urYearTurn,
} from '../ur-calendar.js?v=94b316c9';
import { MONTH_LENGTHS, MONTH_NAMES, gameNow, newDayPending } from '../game-day.js?v=fbd5cf0d';
import { newUrMoment } from '../new-ur.js?v=de16e575';
import { buddyUrDaysSoon, ownerImagined, urBirthdayFacts } from '../ur-birthday.js?v=87467f5d';
import { clockDayLinesFor, mountClockDay } from '../clock-day-lines.js?v=8be0f79e';
import { dailyLimitRowsFor, mountDailyLimits } from '../daily-limits.js?v=257665b5';

export const CALENDAR_FEATURE_ID = 'calendar';
export const CALENDAR_EVENT = 'groddle:calendar';
/** The Menu row that opens the Calendar (js/ui/topbar.js MENU_ROWS / MODERN_MENU_ROWS). */
export const CALENDAR_MENU = Object.freeze({ id: 'calendar-btn', label: CALENDAR_TEXT.button, tip: CALENDAR_TEXT.clockTip });

/** Three months from this one; the arrows go back two and on ten. */
export const MONTHS_SHOWN = 3;
export const MONTHS_BACK = 2;
export const MONTHS_ON = 12;

const STYLE = `
.ur-calendar { position: fixed; z-index: var(--z-dialog); top: calc(3rem + var(--safe-t, 0px)); left: 50%; transform: translateX(-50%); width: min(44rem, calc(100vw - 1rem)); max-height: calc(100vh - 4rem - var(--safe-t, 0px) - var(--safe-b, 0px)); overflow: auto; box-sizing: border-box;
  border-radius: var(--radius-xl); padding: 0.8rem 0.9rem var(--sp-7); background: var(--surface-card); color: var(--c-sand-28); box-shadow: var(--shadow-3); font: var(--fs-md)/var(--lh-normal) var(--font-ui); }
.ur-calendar[hidden] { display: none; }
.ur-calendar h2 { margin: 0; font-size: var(--fs-lg); }
.ur-calendar h3 { margin: var(--sp-6) 0 var(--sp-3); font-size: var(--fs-base); }
.ur-calendar .cal-close { float: right; border: 0; background: transparent; font-size: var(--fs-xl); line-height: var(--lh-none); cursor: pointer; color: var(--c-sand-28); }
.ur-calendar .cal-ur { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-3); }
.ur-calendar li { padding: var(--sp-3) var(--sp-4); border-radius: var(--radius-lg); background: var(--surface-parchment); }
.ur-calendar li b { margin-right: var(--sp-3); }
.ur-calendar li small { display: block; color: var(--c-sand-39); }
.ur-calendar .cal-tag { font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar li[data-on] { box-shadow: inset 0.25rem 0 0 var(--c-green-48); }
.ur-calendar .cal-feats li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 var(--sp-4); }
.ur-calendar .cal-feats li small { display: inline; }
.ur-calendar .cal-tz { margin: var(--sp-3) 0 0; font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar .cal-monthbar { display: flex; align-items: center; gap: var(--sp-4); margin-top: var(--sp-7); }
.ur-calendar .cal-monthbar h3 { margin: 0; flex: 1; }
.ur-calendar .cal-monthbar button { border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; padding: 0 var(--sp-5); cursor: pointer; }
.ur-calendar .cal-monthbar button:disabled { opacity: 0.4; cursor: default; }
.ur-calendar .cal-key { display: flex; flex-wrap: wrap; gap: var(--sp-2) var(--sp-5); margin: var(--sp-3) 0 0; padding: 0; font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar .cal-key span { display: inline-flex; align-items: center; gap: var(--sp-2); }
.ur-calendar .cal-key i { display: inline-block; width: 0.9em; height: 0.9em; border-radius: var(--radius-sm); }
.ur-calendar .cal-key i[data-ev="feat"] { background: var(--c-sky-54); }
.ur-calendar .cal-pick { min-height: 1.4em; margin: var(--sp-3) 0 0; font-size: var(--fs-sm); color: var(--c-brown-46); }
.ur-calendar h4 { margin: var(--sp-6) 0 var(--sp-2); font-size: var(--fs-base); }
.ur-calendar .cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
.ur-calendar .cal-head { font-size: var(--fs-xs); text-align: center; color: var(--c-sand-39); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ur-calendar .cal-day { position: relative; min-height: 2.9rem; padding: 7px 3px 9px; border-radius: var(--radius-sm); background: var(--surface-sunken); font-size: var(--fs-xs); line-height: 1.15; overflow: hidden; cursor: pointer; }
.ur-calendar .cal-day.blank { background: transparent; cursor: default; }
.ur-calendar .cal-day .date { display: block; font-weight: 700; }
.ur-calendar .cal-day .lbl { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ur-calendar .cal-day.past { opacity: 0.6; }
.ur-calendar .cal-day.today { outline: 2px solid var(--c-gold-63); }
.ur-calendar .cal-day.today .date::after { content: ' ${CALENDAR_TEXT.today}'; font-weight: 400; }
.ur-calendar .cal-day[data-fill="zilloween"], .ur-calendar .cal-strip[data-ev="zilloween"], .ur-calendar .cal-key i[data-ev="zilloween"] { background: var(--c-orange-81); }
.ur-calendar .cal-day[data-fill="glitchmas"], .ur-calendar .cal-strip[data-ev="glitchmas"], .ur-calendar .cal-key i[data-ev="glitchmas"] { background: var(--c-blue-79); }
.ur-calendar .cal-day[data-fill="pi_day"], .ur-calendar .cal-strip[data-ev="pi_day"], .ur-calendar .cal-key i[data-ev="pi_day"] { background: var(--surface-moss); }
.ur-calendar .cal-day[data-fill="pot_luck_day"], .ur-calendar .cal-strip[data-ev="pot_luck_day"], .ur-calendar .cal-key i[data-ev="pot_luck_day"] { background: var(--c-gold-84); }
.ur-calendar .cal-day[data-fill="new_ur"], .ur-calendar .cal-strip[data-ev="new_ur"], .ur-calendar .cal-key i[data-ev="new_ur"] { background: var(--c-plum-86); }
.ur-calendar .cal-day[data-fill="new_ur_eve"], .ur-calendar .cal-strip[data-ev="new_ur_eve"], .ur-calendar .cal-key i[data-ev="new_ur_eve"] { background: var(--c-gold-84b); }
.ur-calendar .cal-bars { position: absolute; left: 0; right: 0; top: 0; display: flex; flex-direction: column; }
.ur-calendar .cal-strip { display: block; height: 3px; }
.ur-calendar .cal-party { margin-top: var(--sp-2); border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; padding: 0 var(--sp-5); cursor: pointer; }
.ur-calendar .cal-day .feat { position: absolute; left: 0; right: 0; bottom: 0; height: 7px; background: var(--c-sky-54); }
.ur-calendar .cal-day .feat.odd { background: var(--c-green-57); }
.ur-calendar .cal-day.picked { outline: 2px solid var(--c-brown-46); }
.ur-calendar .cal-tabs { display: flex; gap: var(--sp-2); margin: var(--sp-4) 0 0; }
.ur-calendar .cal-tabs button { flex: 1 1 0; min-width: 0; border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; padding: var(--sp-1) var(--sp-4); cursor: pointer; }
.ur-calendar .cal-tabs button[aria-selected="true"] { background: var(--c-brown-46); border-color: var(--c-brown-46); color: var(--text-inverse); }
.ur-calendar .cal-now { margin: var(--sp-5) 0 0; color: var(--c-sand-39); }
.ur-calendar .cal-urnote { margin: var(--sp-2) 0 0; font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar .cal-yearbar { display: flex; align-items: center; gap: var(--sp-4); margin-top: var(--sp-7); }
.ur-calendar .cal-yearbar h3 { margin: 0; flex: 1; }
.ur-calendar .cal-yearbar button { border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; padding: 0 var(--sp-5); cursor: pointer; }
.ur-calendar .cal-yearbar button:disabled { opacity: 0.4; cursor: default; }
.ur-calendar .cal-grid.is-ur { grid-template-columns: repeat(8, minmax(0, 1fr)); }
.ur-calendar .cal-grid.is-ur .cal-day { padding-top: 2px; }
.ur-calendar .cal-day.holiday .lbl.hol { color: var(--c-red-46); font-weight: 700; }
.ur-calendar .cal-year { scroll-margin-top: var(--sp-4); }
.ur-calendar .cal-day[data-turn="new-year"], .ur-calendar .cal-key i[data-turn="new-year"] { background: var(--c-gold-84b); }
.ur-calendar .cal-day[data-turn="year-end"], .ur-calendar .cal-key i[data-turn="year-end"] { background: var(--c-blue-79); }
.ur-calendar .cal-day[data-ur-birthday], .ur-calendar .cal-key i[data-ur-birthday] { background: var(--c-plum-86); }
.ur-calendar .cal-day.found { opacity: 1; background: var(--surface-moss); box-shadow: inset 0 0 0 2px var(--c-green-48); }
.ur-calendar .cal-convert { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-4); }
.ur-calendar .cal-convert fieldset { display: flex; flex-direction: column; gap: var(--sp-3); min-width: 0; margin: 0; padding: var(--sp-4); border: 0; border-radius: var(--radius-lg); background: var(--surface-parchment); }
.ur-calendar .cal-convert legend { float: left; padding: 0; font-weight: 700; }
.ur-calendar .cal-fields { display: flex; flex-wrap: wrap; gap: var(--sp-3); clear: both; }
.ur-calendar .cal-fields label { display: flex; flex: 1 1 5rem; flex-direction: column; min-width: 0; font-size: var(--fs-sm); color: var(--c-sand-39); }
.ur-calendar .cal-fields label.is-wide { flex-basis: 8rem; }
.ur-calendar .cal-fields input, .ur-calendar .cal-fields select { box-sizing: border-box; width: 100%; min-width: 0; min-height: 2.2rem; padding: 0 var(--sp-3); border: 1px solid var(--c-gold-84b); border-radius: var(--radius-sm); background: var(--c-cream-99b); color: var(--c-sand-28); font: inherit; font-size: var(--fs-base); }
.ur-calendar .cal-urfacts { margin-top: var(--sp-5); }
.ur-calendar .cal-fields .combo { width: 100%; min-width: 0; }
.ur-calendar .cal-convert output { display: block; min-height: 4.2em; }
.ur-calendar .cal-convert output b, .ur-calendar .cal-convert output small { display: block; }
.ur-calendar .cal-convert output small { color: var(--c-sand-39); }
.ur-calendar .cal-show { align-self: start; margin-top: auto; border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; padding: var(--sp-1) var(--sp-5); cursor: pointer; }
.ur-calendar .cal-show:disabled { opacity: 0.4; cursor: default; }
@media (max-width: 520px) { .ur-calendar .cal-convert { grid-template-columns: minmax(0, 1fr); } .ur-calendar .cal-convert output { min-height: 0; } }
@media (max-width: 520px) { .ur-calendar { top: calc(2.6rem + var(--safe-t, 0px)); padding: 0.6rem 0.55rem var(--sp-6); } .ur-calendar .cal-day { min-height: 2.5rem; padding: 6px 2px 8px; } .ur-calendar .cal-day.today .date::after { content: none; } }
`;

let engineRef = null;
let box = null;
/** The first month shown, in months from this one (-MONTHS_BACK .. MONTHS_ON - MONTHS_SHOWN + 1). */
let monthOffset = 0;
/** The clock and zone the window draws with (tests pass a fixed moment and zone). */
let fixedAt = null;
let zoneOpts = {};
let clockBound = false;
let listening = false;
let lastData = '';
let lastMonth = '';
/** #838: which tab is shown ('real', the default each time the window opens, or 'ur') and the Ur year on it. */
let view = 'real';
let urShown = null;
/** The clock window's daily limit bars (js/daily-limits.js), solo, where the clock opens this window. */
let limits = null;
let limitsEngine = null;
/** I971: the real time left in the day and what today came to (js/clock-day-lines.js), beside the bars. */
let dayLines = null;
/** #1457: the converter's fields (kept while the window is open) and the real span it found, marked on the year. */
let fields = null;
let found = null;
/** #1457: the save's slice: the last Ur year the New Year greeting was said for. */
let yearState = createUrYearState();
let greeting = false;
let greetCheckAt = 0;
let greetQa = false;
let greetedQa = false;

/** The clock's own time (js/server-clock.js), so the window and the clock agree on the Ur date. */
function now() {
  return fixedAt ?? gameNow();
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function ensureBox() {
  if (typeof document === 'undefined') return null;
  if (box && box.ownerDocument && box.ownerDocument !== document) box = null;
  if (box && !document.body.contains?.(box)) box = null;
  if (box) return box;
  if (!document.getElementById('ur-calendar-css')) {
    const style = document.createElement('style');
    style.id = 'ur-calendar-css';
    style.textContent = STYLE;
    document.head.append(style);
  }
  box = document.createElement('section');
  box.className = 'ur-calendar';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', CALENDAR_TEXT.title);
  box.dataset.calendar = '';
  document.body.append(box);
  return box;
}

/** The Feats from the Feat feature (solo-feats-feature calendarFeats). */
function featsInfo(engine) {
  return engine?.query?.('calendarFeats', engine) || (engine?.mode === 'multiplayer' ? { mode: 'world', run: null } : { mode: 'solo', rows: [] });
}

const clampOffset = (n) => Math.max(-MONTHS_BACK, Math.min(MONTHS_ON - MONTHS_SHOWN + 1, Math.floor(Number(n) || 0)));

/**
 * Open the window. opts: { month (first month shown, in months from this one), at (a fixed moment,
 * tests), timeZone (tests; else the player's own) }.
 */
export function openCalendar(engine = engineRef, opts = {}) {
  if (!ensureBox()) return;
  const o = opts && typeof opts === 'object' ? opts : {};
  fixedAt = Number.isFinite(Number(o.at)) && o.at !== null ? Number(o.at) : null;
  zoneOpts = o.timeZone ? { timeZone: o.timeZone } : {};
  monthOffset = clampOffset(o.month);
  view = o.view === 'ur' ? 'ur' : 'real';
  urShown = Number.isFinite(Number(o.year)) && o.year !== null && o.year !== '' ? Math.max(0, Math.floor(Number(o.year))) : null;
  fields = null;
  found = null;
  box.hidden = false;
  render(engine, now());
  box.scrollTop = 0;
  publish(engine);
}

/** #838: switch tabs (the window stays open; the real calendar is the default at each opening). */
export function showCalendarView(engine = engineRef, next = 'real') {
  if (!box || box.hidden) return;
  view = next === 'ur' ? 'ur' : 'real';
  render(engine, now());
  box.scrollTop = 0;
  box.querySelector?.(`[data-cal-tab="${view}"]`)?.focus?.({ preventScroll: true });
  publish(engine);
}

/** Today's Ur day into view (the Ur tab's Today button). */
function scrollToUrToday() {
  box?.querySelector?.('.cal-day.today')?.scrollIntoView?.({ block: 'center' });
}

export function closeCalendar(engine = engineRef) {
  if (!box || box.hidden) return;
  box.hidden = true;
  publish(engine);
}

const eventTag = (r) => (r.glitch ? CALENDAR_TEXT.fromGlitch : CALENDAR_TEXT.ours);

function render(engine, t) {
  const events = calendarEvents(t);
  const feats = featsInfo(engine);
  const world = feats.mode === 'world';
  const parts = [];

  const close = el('button', 'cal-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', CALENDAR_TEXT.close);
  close.addEventListener('click', () => closeCalendar(engine));
  parts.push(close, el('h2', '', CALENDAR_TEXT.title), el('p', 'cal-ur selectable', urLine(t)));
  // DateTimeDialog.as 76-105, 240-258: solo the clock opens this window, so its daily limit bars are here
  // (online they are on the clock's own window, the hi sign board).
  if (engine?.mode !== 'multiplayer') {
    limitsEngine = engine || engineRef;
    if (!limits || limits.ownerDocument !== document) limits = mountDailyLimits(document, () => dailyLimitRowsFor(limitsEngine));
    else limits.refresh();
    if (!dayLines || dayLines.ownerDocument !== document) dayLines = mountClockDay(document, () => clockDayLinesFor(limitsEngine));
    else dayLines.refresh();
    parts.push(dayLines, limits);
  }

  // #838: the real calendar and Ur's, as two tabs.
  const tabs = el('div', 'cal-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const [id, label] of [['real', UR_CALENDAR_TEXT.tabReal], ['ur', UR_CALENDAR_TEXT.tabUr]]) {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(view === id));
    b.dataset.calTab = id;
    b.addEventListener('click', () => { if (view !== id) showCalendarView(engine, id); });
    tabs.append(b);
  }
  parts.push(tabs);
  if (view === 'ur') {
    renderUr(engine, t, parts);
    box.replaceChildren(...parts);
    return;
  }

  // On now and coming up: the events, soonest first.
  const on = events.filter((r) => r.on);
  const coming = events.filter((r) => !r.on);
  const evList = (rows) => {
    const ul = el('ul', 'cal-events');
    for (const r of rows) {
      const li = el('li');
      li.dataset.event = r.id;
      if (r.on) li.dataset.on = '';
      li.append(el('b', '', r.label), el('span', 'cal-tag', eventTag(r)));
      li.append(el('small', '', `${fmtSpan(r.start, r.end, zoneOpts)} (${r.on ? `ends ${aboutWhen(r.end, t).replace(/^About/, 'about')}` : aboutWhen(r.start, t)})`));
      // G1195: Happy New Ur's six Groddle midnights in your own time, and the free trip while it is open.
      if (r.midnights) {
        li.append(el('small', 'cal-midnights', midnightsLine(r.midnights, zoneOpts)));
        const trip = engine?.query?.('newUrPartyTrip', engine);
        if (trip?.open) {
          const go = el('button', 'cal-party', trip.label);
          go.type = 'button';
          go.title = trip.tip || '';
          go.addEventListener('click', () => {
            closeCalendar(engine);
            engine.query?.('newUrGoParty', engine);
          });
          li.append(go);
        }
      }
      // G1375: while Glitchmas is on, how the town's Glitchmas Tree stands (glitchmas-tree-feature).
      if (r.id === 'glitchmas' && r.on) {
        const tree = engine?.query?.('glitchmasTreeLine', engine);
        if (tree) li.append(el('small', 'cal-tree', tree));
      }
      li.title = r.blurb;
      ul.append(li);
    }
    return ul;
  };
  if (on.length) parts.push(el('h3', '', CALENDAR_TEXT.onNow), evList(on));
  parts.push(el('h3', '', CALENDAR_TEXT.comingUp), evList(coming));

  // The Feats, as a list and as marks on their days: online the turns listed, solo the reopenings.
  parts.push(el('h3', '', CALENDAR_TEXT.feats));
  const fl = el('ul', 'cal-feats');
  /** { at (a moment on the day), label, tip, feat, odd } for the month grid. */
  const featMarks = [];
  if (world) {
    const turns = featTurns(t, feats.run, 6);
    turns.forEach((f, i) => {
      const li = el('li');
      li.dataset.feat = f.feat;
      if (i === 0) li.dataset.on = '';
      li.append(el('b', '', i === 0 ? `${CALENDAR_TEXT.featNow}: ${f.title}` : f.title));
      li.append(el('small', '', i === 0 ? `ends ${fmtLocal(f.end, zoneOpts)} (${aboutWhen(f.end, t).replace(/^About/, 'about')})` : `${fmtLocal(f.start, zoneOpts)} (${aboutWhen(f.start, t)})`));
      const what = FEAT_BY_ID[f.feat]?.what || '';
      li.title = what;
      fl.append(li);
      featMarks.push({ start: f.start, end: f.end, label: f.title, tip: `${CALENDAR_TEXT.featDay(f.title)}, ${fmtSpan(f.start, f.end, zoneOpts)}${what ? `: ${what}` : ''}`, feat: f.feat, odd: f.n % 2 === 1 });
    });
  } else {
    const rows = feats.rows || [];
    const done = rows.filter((r) => r.complete && r.reopensAt);
    const open = rows.length - done.length;
    const intro = el('li');
    intro.append(el('span', '', `${CALENDAR_TEXT.soloFeats} ${done.length ? CALENDAR_TEXT.soloOpen(open) : CALENDAR_TEXT.allOpen}`));
    fl.append(intro);
    for (const r of done.sort((a, b) => a.reopensAt - b.reopensAt)) {
      const li = el('li');
      li.dataset.feat = r.id;
      const what = FEAT_BY_ID[r.id]?.what || '';
      li.title = what;
      li.append(el('b', '', r.title), el('small', '', `${CALENDAR_TEXT.soloDone} ${fmtLocal(r.reopensAt, zoneOpts)} (${aboutWhen(r.reopensAt, t)})`));
      fl.append(li);
      featMarks.push({ start: r.reopensAt, end: r.reopensAt + 1, label: r.title, tip: `${CALENDAR_TEXT.featOpens(r.title)}, ${fmtLocal(r.reopensAt, zoneOpts)}${what ? `: ${what}` : ''}`, feat: r.id, odd: false });
    }
  }
  parts.push(fl, el('p', 'cal-tz', `${CALENDAR_TEXT.yourTime} ${CALENDAR_TEXT.tapDay}`));

  // Real months, from this one.
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const { y, m } = monthAt(t, monthOffset + i, zoneOpts);
    return realMonth(y, m, zoneOpts);
  });
  const rows = eventsBetween(months[0].start, months[months.length - 1].end, t);
  const bar = el('div', 'cal-monthbar');
  const prev = el('button', '', '‹');
  prev.type = 'button';
  prev.setAttribute('aria-label', CALENDAR_TEXT.earlier);
  prev.disabled = monthOffset <= -MONTHS_BACK;
  prev.addEventListener('click', () => { monthOffset = clampOffset(monthOffset - 1); render(engine, now()); publish(engine); });
  const next = el('button', '', '›');
  next.type = 'button';
  next.setAttribute('aria-label', CALENDAR_TEXT.later);
  next.disabled = monthOffset >= MONTHS_ON - MONTHS_SHOWN + 1;
  next.addEventListener('click', () => { monthOffset = clampOffset(monthOffset + 1); render(engine, now()); publish(engine); });
  bar.append(prev, el('h3', '', `${months[0].name} to ${months[months.length - 1].name}`), next);
  // A key to the colours: the events in these months (their names are cut short in a narrow day).
  const key = el('p', 'cal-key');
  const seen = new Set();
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const item = el('span');
    const sw = el('i');
    sw.dataset.ev = r.id;
    item.append(sw, r.label);
    key.append(item);
  }
  if (featMarks.length && world) {
    const item = el('span');
    const sw = el('i');
    sw.dataset.ev = 'feat';
    item.append(sw, CALENDAR_TEXT.feats);
    key.append(item);
  }
  parts.push(bar, key);

  const heads = weekdayNames();
  const wrap = el('div', 'cal-months');
  for (const month of months) {
    const sec = el('div', 'cal-month');
    sec.dataset.month = month.key;
    sec.append(el('h4', 'cal-month-name', month.name));
    const grid = el('div', 'cal-grid');
    for (const d of heads) grid.append(el('span', 'cal-head', d));
    for (let i = 0; i < month.lead; i += 1) grid.append(el('span', 'cal-day blank'));
    const pick = el('p', 'cal-pick');
    pick.setAttribute('aria-live', 'polite');
    for (const day of month.days) {
      const cell = el('div', 'cal-day');
      cell.dataset.day = day.key;
      cell.append(el('span', 'date', String(day.d)));
      const isToday = day.start <= t && t < day.end;
      if (isToday) cell.classList.add('today');
      else if (day.end <= t) cell.classList.add('past');
      const lines = [];
      const evs = dayEvents(day, rows);
      // An event fills the days whose midday it holds; a day it only starts or ends in gets a strip.
      const noon = day.start + (day.end - day.start) / 2;
      const prevNoon = noon - (day.end - day.start);
      const holds = (r, at) => r.start <= at && at < r.end;
      if (evs.length) {
        cell.dataset.ev = evs.map((e) => e.row.id).join(' ');
        const filled = evs.filter((e) => holds(e.row, noon));
        const fill = filled.find((e) => e.row.id === 'new_ur_eve') || filled[0];
        if (fill) cell.dataset.fill = fill.row.id;
        // Each other event on the day is a strip along the top: one that also fills it, or only touches it.
        const bars = el('span', 'cal-bars');
        for (const e of evs) {
          const r = e.row;
          // Its name on its first day, the 1st of the month and Sundays.
          if (holds(r, noon) && (day.d === 1 || day.weekDay === 0 || !holds(r, prevNoon))) cell.append(el('span', 'lbl', r.label));
          if (e !== fill) {
            const strip = el('i', 'cal-strip');
            strip.dataset.ev = r.id;
            bars.append(strip);
          }
          const when = [e.from ? CALENDAR_TEXT.starts(fmtTime(e.from, zoneOpts)) : '', e.to ? CALENDAR_TEXT.ends(fmtTime(e.to, zoneOpts)) : ''].filter(Boolean).join(', ');
          const mid = r.midnights ? ` ${midnightsLine(r.midnights, zoneOpts)}.` : '';
          lines.push(`${r.label}${when ? ` (${when})` : ''}: ${r.blurb}${mid}`);
        }
        if (bars.children.length) cell.append(bars);
      }
      // A Feat on the day whose midday its turn holds (online); solo the day a Feat opens again.
      for (const f of featMarks) {
        const here = world ? f.start <= noon && noon < f.end : f.start >= day.start && f.start < day.end;
        if (!here) continue;
        const mark = el('i', `feat${f.odd ? ' odd' : ''}`);
        mark.dataset.feat = f.feat;
        cell.append(mark, el('span', 'lbl', f.label));
        lines.push(f.tip);
      }
      const when = isToday ? CALENDAR_TEXT.today : aboutWhen(day.start, t);
      const tip = lines.length ? `${lines.join(' ')} (${when})` : `${when}.`;
      cell.title = tip;
      cell.addEventListener('click', () => {
        for (const n of box.querySelectorAll('.cal-day.picked')) n.classList.remove('picked');
        cell.classList.add('picked');
        pick.textContent = `${fmtLocal(day.start, { ...zoneOpts }).replace(/,[^,]*$/, '')}: ${tip}`;
      });
      grid.append(cell);
    }
    sec.append(grid, pick);
    wrap.append(sec);
  }
  parts.push(wrap);
  box.replaceChildren(...parts);
  lastData = [...on, ...coming].map((r) => `${r.id}${r.on ? ':on' : ''}`).join(',');
  lastMonth = months[0].key;
}

/**
 * #838: Ur's year as Glitch's page laid it out, for browsing: "Right at this very moment, it's ...",
 * the year's twelve months in eight-day weeks, today marked, Glitch's Ur holidays on their days, and
 * each day's tip how far off it is in real time and its real date in your zone. No events or Feats:
 * the game runs those on real dates (the other tab).
 */
function renderUr(engine, t, parts) {
  if (urShown == null) urShown = urYearAt(t);
  const yearBox = el('div', 'cal-year');
  parts.push(el('p', 'cal-now selectable', urNowLine(t)), el('p', 'cal-urnote', UR_CALENDAR_TEXT.note), ...urFacts(engine, t), ...urConverter(engine, t, yearBox), yearBox);
  drawYear(engine, t, yearBox);
}

/** When your Glitch was made; a solo save not yet marked is being played for the first time now (game.js notePlayedTime). */
const madeAt = (engine, t) => ownerImagined(engine) || (engine?.mode !== 'multiplayer' && engine?.started ? t : 0);

/** #1457: a list with your Ur-day, the buddies' of this week (online) and the countdown to Ur's New Year. */
function urFacts(engine, t) {
  const T = UR_CALENDAR_TEXT;
  const ul = el('ul', 'cal-urfacts');
  const row = (kind, head, ...lines) => {
    const li = el('li');
    li.dataset.urFact = kind;
    li.append(el('b', '', head), ...lines.filter(Boolean).map((x) => el('small', '', x)));
    ul.append(li);
    return li;
  };
  const me = urBirthdayFacts(madeAt(engine, t), t);
  const soon = buddyUrDaysSoon(engine?.query?.('buddyUrDays', engine), t).slice(0, 4);
  const buddies = soon.length ? T.buddies(soon.map((b) => (b.today ? T.buddyToday(b.name, b.age) : T.buddySoon(b.name, b.age, realLeft(b.at - t))))) : '';
  if (me) {
    const li = row(
      'birthday',
      T.you,
      T.imagined(urDateLine(me.at), fmtRealDate(me.at, zoneOpts)),
      `${me.today ? T.ageToday(me.age) : me.age ? T.age(me.age) : T.ageNew} ${T.nextUrDay(me.next.age, realLeft(me.next.at - t), fmtRealMoment(me.next.at, zoneOpts))}`,
      buddies,
    );
    if (me.today) li.dataset.on = '';
  } else if (buddies) row('buddies', T.you, buddies);
  const day = urNewYearsDay(t);
  const next = nextUrNewYear(t);
  const li = row('new-year', T.newYearHead, day !== null ? T.newYearToday(day) : '', T.newYearNext(next.year, realLeft(next.at - t), fmtRealMoment(next.at, zoneOpts)));
  if (day !== null) li.dataset.on = '';
  return [ul];
}

/**
 * #1457: the converter, a real date (and time) to its Ur date and an Ur date to its four real hours. A
 * change draws only its own answer and the year below, so the field keeps the keys; the button goes to
 * the day on the calendar.
 */
function urConverter(engine, t, yearBox) {
  const T = UR_CALENDAR_TEXT;
  if (!fields) {
    const d = urDayAt(t);
    fields = { ...realFields(t, zoneOpts), year: String(d.year), month: d.month, day: String(d.day) };
  }
  const field = (label, control, key, wide = false) => {
    const l = el('label', wide ? 'is-wide' : '', label);
    control.dataset.calField = key;
    control.value = fields[key];
    l.append(control);
    return l;
  };
  const input = (type, attrs = {}) => {
    const n = el('input');
    n.type = type;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const options = (select, values) => {
    select.replaceChildren(...values.map((v) => {
      const o = el('option', '', String(v));
      o.value = String(v);
      return o;
    }));
  };
  /** One side: its fields, its answer, and the button to its day. */
  const side = (id, title, controls, answer) => {
    const set = el('fieldset');
    set.dataset.calConvert = id;
    const out = el('output');
    const show = el('button', 'cal-show', T.show);
    show.type = 'button';
    const row = el('div', 'cal-fields');
    row.append(...controls);
    const say = (changed) => {
      const a = answer();
      out.replaceChildren(a.head ? el('b', '', a.head) : '', ...a.lines.map((x) => el('small', '', x)));
      show.disabled = !a.span;
      if (changed) mark(a.span);
      return a.span;
    };
    /** The span on the calendar below: its year shown, its day or days marked. */
    const mark = (span) => {
      found = span;
      if (span) urShown = urYearAt(span.start);
      drawYear(engine, now(), yearBox);
      publish(engine);
    };
    show.addEventListener('click', () => {
      mark(say(false));
      yearBox.querySelector('.cal-day.found')?.scrollIntoView?.({ block: 'center' });
    });
    set.append(el('legend', '', title), row, out, show);
    say(false);
    return { set, say };
  };

  const date = input('date', { min: '2009-04-01' });
  const time = input('time');
  const toUr = side('ur', T.toUr, [field(T.date, date, 'date', true), field(T.time, time, 'time')], () => {
    const a = realToUr(fields, zoneOpts);
    if (!a.ok) return { lines: [{ blank: T.pickDate, early: T.early, late: T.late(UR_YEAR_LAST) }[a.why]], span: null };
    const span = { start: a.from.start, end: a.to.end };
    if (a.timed) return { head: urMomentLine(a.at), lines: [T.dayRuns(fmtRealMoment(span.start, zoneOpts), fmtRealMoment(span.end, zoneOpts))], span };
    return { head: T.urTo(urDateLine(a.from.start), urDateLine(a.to.start)), lines: [T.addTime], span };
  });
  for (const n of [date, time]) {
    n.addEventListener('input', () => {
      fields[n.dataset.calField] = n.value;
      toUr.say(true);
    });
  }

  const year = input('number', { min: '0', max: String(UR_YEAR_LAST), step: '1', inputmode: 'numeric' });
  const month = el('select');
  options(month, MONTH_NAMES);
  const day = el('select');
  /** The month's own days; a day past its end becomes its last. */
  const monthDays = () => {
    const len = MONTH_LENGTHS[MONTH_NAMES.indexOf(fields.month)];
    options(day, Array.from({ length: len }, (_, i) => i + 1));
    fields.day = String(Math.min(len, Number(fields.day) || 1));
    day.value = fields.day;
  };
  monthDays();
  const toReal = side('real', T.toReal, [field(T.month, month, 'month', true), field(T.day, day, 'day'), field(T.yearField, year, 'year')], () => {
    const a = urToReal(fields);
    if (!a.ok) return { lines: [T.badUr(UR_YEAR_LAST)], span: null };
    const { start, end } = a.day;
    return { head: T.realRuns(fmtRealMoment(start, zoneOpts), fmtRealMoment(end, zoneOpts)), lines: [`${urDateLine(start)}. ${start <= now() && now() < end ? CALENDAR_TEXT.today : aboutWhen(start, now())}.`], span: { start, end } };
  });
  for (const n of [year, month, day]) {
    n.addEventListener('input', () => {
      fields[n.dataset.calField] = n.value;
      if (n === month) monthDays();
      toReal.say(true);
    });
  }

  const wrap = el('div', 'cal-convert');
  wrap.append(toUr.set, toReal.set);
  return [el('h3', '', T.convert), wrap, el('p', 'cal-tz', CALENDAR_TEXT.yourTime)];
}

/** The year shown, on its own: the arrows, a key to the marks and the twelve months. */
function drawYear(engine, t, yearBox) {
  const parts = [];
  const current = urYearAt(t);
  const year = urYear(urShown);
  const me = urBirthdayFacts(madeAt(engine, t), t);
  const bar = el('div', 'cal-yearbar');
  const prev = el('button', '', '‹');
  prev.type = 'button';
  prev.setAttribute('aria-label', UR_CALENDAR_TEXT.year(year.year - 1));
  prev.disabled = year.year <= 0;
  prev.addEventListener('click', () => turnYear(engine, yearBox, Math.max(0, urShown - 1), 0));
  const next = el('button', '', '›');
  next.type = 'button';
  next.setAttribute('aria-label', UR_CALENDAR_TEXT.year(year.year + 1));
  next.addEventListener('click', () => turnYear(engine, yearBox, urShown + 1, 3));
  // Today: back to this year, with today's Ur day in view.
  const todayBtn = el('button', 'cal-today', CALENDAR_TEXT.today);
  todayBtn.type = 'button';
  todayBtn.dataset.calUrToday = '';
  todayBtn.addEventListener('click', () => {
    turnYear(engine, yearBox, urYearAt(now()), 2);
    scrollToUrToday();
  });
  bar.append(prev, el('h3', '', `${UR_CALENDAR_TEXT.year(year.year)}${year.year === current ? ` (${UR_CALENDAR_TEXT.thisYear.toLowerCase()})` : ''}`), todayBtn, next);
  // A key to the marks in this year.
  const key = el('p', 'cal-key');
  const item = (set, label) => {
    const sw = el('i');
    set(sw.dataset);
    const span = el('span');
    span.append(sw, label);
    key.append(span);
  };
  if (me) item((d) => { d.urBirthday = ''; }, UR_CALENDAR_TEXT.urDay);
  item((d) => { d.turn = 'new-year'; }, UR_CALENDAR_TEXT.newYearDay);
  item((d) => { d.turn = 'year-end'; }, UR_CALENDAR_TEXT.yearEnd);
  parts.push(bar, key);

  const heads = urWeekdayHeads();
  const wrap = el('div', 'cal-months');
  for (const m of year.months) {
    const sec = el('div', 'cal-month');
    sec.dataset.urMonth = m.name;
    sec.append(el('h4', 'cal-month-name', m.name));
    const grid = el('div', 'cal-grid is-ur');
    for (const d of heads) grid.append(el('span', 'cal-head', d));
    for (let i = 0; i < m.days[0].weekDay; i += 1) grid.append(el('span', 'cal-day blank'));
    const pick = el('p', 'cal-pick');
    pick.setAttribute('aria-live', 'polite');
    for (const day of m.days) {
      const cell = el('div', 'cal-day');
      cell.dataset.urDay = `${m.name}-${day.day}`;
      cell.append(el('span', 'date', String(day.day)));
      const isToday = day.start <= t && t < day.end;
      if (isToday) cell.classList.add('today');
      else if (day.end <= t) cell.classList.add('past');
      const hols = urHolidaysOn(day);
      if (hols.length) {
        cell.classList.add('holiday');
        cell.dataset.holiday = hols.join(' / ');
        for (const h of hols) cell.append(el('span', 'lbl hol', h));
      }
      // #1457: the turn of the year, your Ur-day, and what the converter found.
      const notes = [];
      const turn = urYearTurn(day);
      if (turn) {
        cell.dataset.turn = turn;
        cell.append(el('span', 'lbl', turn === 'new-year' ? UR_CALENDAR_TEXT.newYearCell : UR_CALENDAR_TEXT.yearEnd));
        notes.push(turn === 'new-year' ? UR_CALENDAR_TEXT.newYearTip(year.year) : UR_CALENDAR_TEXT.yearEndTip(year.year));
      }
      if (me && day.dayOfYear === me.dayOfYear) {
        const age = year.year - me.year;
        cell.dataset.urBirthday = String(age);
        cell.append(el('span', 'lbl', age ? UR_CALENDAR_TEXT.urDay : UR_CALENDAR_TEXT.urDayMade));
        notes.push(age ? UR_CALENDAR_TEXT.urDayTip(age) : UR_CALENDAR_TEXT.urDayMadeTip);
      }
      if (found && day.start < found.end && found.start < day.end) cell.classList.add('found');
      const when = isToday ? CALENDAR_TEXT.today : aboutWhen(day.start, t);
      const tip = `${hols.length ? `${hols.join(', ')}: ${UR_CALENDAR_TEXT.holiday} (${when})` : when}. ${notes.map((x) => `${x}. `).join('')}${fmtRealMoment(day.start, zoneOpts)}.`;
      cell.title = tip;
      cell.addEventListener('click', () => {
        for (const n of box.querySelectorAll('.cal-day.picked')) n.classList.remove('picked');
        cell.classList.add('picked');
        pick.textContent = `${day.day} ${m.name}: ${tip}`;
      });
      grid.append(cell);
    }
    sec.append(grid, pick);
    wrap.append(sec);
  }
  parts.push(wrap);
  yearBox.replaceChildren(...parts);
}

/** Another year on the Ur tab; the button pressed (its place in the bar) keeps the focus through the redraw. */
function turnYear(engine, yearBox, year, at) {
  urShown = year;
  drawYear(engine, now(), yearBox);
  yearBox.querySelector('.cal-yearbar')?.children[at]?.focus?.({ preventScroll: true });
  publish(engine);
}

/* ------------------------------------------------------------ #1457: the New Year greeting */

/**
 * On New Year's Day (1 Primuary, four real hours), once an Ur year: a notice and a chime, queued behind
 * the New Day screen. It waits for the new day to turn, for the tutorial to end and for a Happy New Ur
 * midnight to pass, and is kept in the save only once it has been said.
 */
export function greetNewYear(engine, at = gameNow) {
  const t = at();
  const qa = greetQa;
  const year = qa ? urYearAt(t) : urYearToGreet(yearState, t);
  if (!year || greeting || !engine?.started) return false;
  if (!qa && (newDayPending(t) || engine.query?.('tutorialRunning', engine) === true || newUrMoment(t).phase !== 'none')) return false;
  greeting = true;
  greetQa = false;
  const say = () => {
    // A screen before this one may have stayed up past the day, or another tab's save said it.
    if (!qa && urYearToGreet(yearState, at()) !== year) return;
    if (!qa) {
      yearState = { greeted: year };
      engine.save?.();
    }
    const line = UR_CALENDAR_TEXT.newYearNotice(year);
    engine.toast?.(line, 8000);
    engine.pushActivity?.(line);
    engine.playSound?.('HI_FLOWERS', { volume: 0.5 });
    engine.setData?.('urNewYear', String(year));
  };
  const done = () => { greeting = false; };
  if (engine.queueScreen) Promise.resolve(engine.queueScreen(say, { requiresFocus: false })).then(done, done);
  else {
    say();
    done();
  }
  return true;
}

function publish(engine) {
  engine?.setData?.('calendarOpen', box && !box.hidden ? '1' : '0');
  // Lane hints: solo the clock is the Calendar's button; open, it says so, and the top bar keeps its tooltip
  // away (js/ui/topbar.js installTooltips skips aria-expanded; the clock's text changes every tick re-hovered it).
  const clock = typeof document === 'undefined' ? null : document.getElementById('dametime-clock');
  if (clock?.dataset.calendar !== undefined) clock.setAttribute('aria-expanded', box && !box.hidden ? 'true' : 'false');
  engine?.setData?.('calendarView', view);
  engine?.setData?.('calendarYear', urShown == null ? '' : String(urShown));
  engine?.setData?.('calendarMonth', lastMonth);
  engine?.setData?.('calendarEvents', lastData);
  const f = featsInfo(engine);
  engine?.setData?.('calendarFeat', f.mode === 'world' ? featTurns(now(), f.run, 0)[0].feat : 'solo');
}

/** Solo: the clock opens the Calendar (multiplayer: the hi sign board's button does). */
function bindClock(engine) {
  if (clockBound || typeof document === 'undefined' || engine?.mode === 'multiplayer') return;
  const clock = document.getElementById('dametime-clock');
  if (!clock) return;
  clockBound = true;
  clock.dataset.calendar = '';
  // A click on the clock leaves the keys with the world (js/ui/focus-return.js), so Space jumps.
  clock.dataset.clickReleases = '';
  clock.dataset.tip = CALENDAR_TEXT.clockTip;
  clock.setAttribute('tabindex', '0');
  clock.setAttribute('role', 'button');
  const toggle = () => (box && !box.hidden ? closeCalendar(engineRef) : openCalendar(engineRef));
  clock.addEventListener('click', toggle);
  clock.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    toggle();
  });
}

function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener(CALENDAR_EVENT, (e) => openCalendar(engineRef, { view: e?.detail?.view }));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && box && !box.hidden) closeCalendar(engineRef);
  });
  if (!document.getElementById('ur-calendar-clock-css')) {
    const style = document.createElement('style');
    style.id = 'ur-calendar-clock-css';
    // The nameplate lets clicks through to the street; the solo clock takes them for the Calendar.
    style.textContent = '.dametime-clock[data-calendar] { cursor: pointer; pointer-events: auto; }';
    document.head.append(style);
  }
}

/** Add the Calendar row to the top bar Menu (#more-list) if not already mounted. */
function mountMenuRow(engine) {
  if (typeof document === 'undefined') return;
  const list = document.getElementById?.('more-list');
  if (!list || document.getElementById(CALENDAR_MENU.id)) return;
  const btn = el('button', 'chrome-btn', CALENDAR_MENU.label);
  btn.type = 'button';
  btn.id = CALENDAR_MENU.id;
  btn.title = CALENDAR_MENU.tip;
  btn.addEventListener('click', () => openCalendar(engineRef || engine));
  list.append(btn);
}

export const calendarFeature = {
  id: CALENDAR_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    listen();
    bindClock(engine);
    mountMenuRow(engine);
  },

  /** The bars follow the quoins grabbed while the window is open. */
  onTick(_dtMs, _now, engine) {
    // Ur's New Year, looked at once a second.
    if (engine?.started && performance.now() >= greetCheckAt) {
      greetCheckAt = performance.now() + 1000;
      greetNewYear(engine);
    }
    if (limits && box && !box.hidden && engine?.mode !== 'multiplayer') limits.tick(performance.now());
    if (dayLines && box && !box.hidden && engine?.mode !== 'multiplayer') dayLines.tick(performance.now());
  },

  onStreetEnter(_street, engine) {
    engineRef = engine;
    bindClock(engine);
    mountMenuRow(engine);
    if (engine.param?.('urnewyear') === '1' && !greetedQa) {
      greetedQa = true;
      greetQa = true;
    }
    if (engine.param?.('calendaropen') === '1' && !box) {
      openCalendar(engine, { month: engine.param?.('calendarmonth'), view: engine.param?.('calendarview'), year: engine.param?.('calendaryear') });
    }
  },

  /** #1457: the last Ur year the New Year greeting was said for. */
  save() {
    return createUrYearState(yearState);
  },

  restore(slice) {
    yearState = createUrYearState(slice || {});
  },
};
