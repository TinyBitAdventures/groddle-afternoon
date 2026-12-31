/**
 * I971 (Austin 2026-12-31): the two lines Glitch's clock dialog had under its date, for the clock's window.
 *
 * glitch-client port/DateTimeDialog.as 229-232: how much real time is left until the new game day
 * ("... of real-world time until the New Game Day"; engine/TimeController.as 172-183: hours and minutes,
 * else "Less than a minute"), and 262-267: "Today: <n> energy spent, <n> imagination gained"
 * (pc.stats.energy_spent_today, imagination_gained_today).
 *
 * The time comes from the game's clock (js/game-day.js msUntilNewDay, the server's clock online); the two
 * counts from the record the New Day screen reads (features/daily-history-feature.js dayTotals). They stand
 * under the date in the clock's window: the hi sign board online (features/hi-signs-feature.js) and the
 * Calendar solo (features/calendar-feature.js), like the daily limit bars (js/daily-limits.js).
 */
import { msUntilNewDay } from './game-day.js?v=fbd5cf0d';

const HOUR = 60;

/** PURE: real time left in words: "1 hour 55 mins", "2 hours", "12 mins", "Less than a minute". */
export function dayLeftText(ms) {
  const mins = Math.floor(Math.max(0, Number(ms) || 0) / 60_000);
  if (mins < 1) return 'Less than a minute';
  const h = Math.floor(mins / HOUR);
  const m = mins % HOUR;
  return [h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '', m ? `${m} ${m === 1 ? 'min' : 'mins'}` : ''].filter(Boolean).join(' ');
}

const count = (n) => Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-US');

/**
 * PURE: the lines, each as runs of { text, strong }: the time, then today's totals
 * (`today`: { energy, imagination }, or null when nobody keeps them: no second line).
 */
export function clockDayLines({ msLeft = 0, today = null } = {}) {
  const lines = [[{ text: dayLeftText(msLeft), strong: true }, { text: ' of real time until the new day' }]];
  if (today) {
    lines.push([
      { text: 'Today: ' },
      { text: count(today.energy), strong: true }, { text: ' energy spent, ' },
      { text: count(today.imagination), strong: true }, { text: ' imagination gained' },
    ]);
  }
  return lines;
}

/** The lines as they read now, from the engine. */
export function clockDayLinesFor(engine) {
  return clockDayLines({ msLeft: msUntilNewDay(), today: engine?.query?.('dayTotals', engine) || null });
}

const STYLE = `
.clock-day { margin: 0 0 var(--sp-4); }
.clock-day p { margin: 0; font-variant-numeric: tabular-nums; }
`;

/** The lines as a block (.clock-day), drawn from `read()` now and again when what they say changed. */
export function mountClockDay(doc, read) {
  if (doc.head && !doc.getElementById('clock-day-css')) {
    const style = doc.createElement('style');
    style.id = 'clock-day-css';
    style.textContent = STYLE;
    doc.head.append(style);
  }
  const box = doc.createElement('div');
  box.className = 'clock-day';
  let key = null;
  box.refresh = () => {
    const lines = read() || [];
    const k = JSON.stringify(lines);
    if (k === key) return false;
    key = k;
    box.replaceChildren(...lines.map((runs) => {
      const p = doc.createElement('p');
      for (const run of runs) {
        const part = doc.createElement(run.strong ? 'b' : 'span');
        part.textContent = run.text;
        p.append(part);
      }
      return p;
    }));
    return true;
  };
  // From a frame tick, at most once a second: the time a minute at a time, the totals as they grow.
  let tickedAt = -Infinity;
  box.tick = (now = Date.now()) => {
    if (now - tickedAt < 1000) return false;
    tickedAt = now;
    return box.refresh();
  };
  box.refresh();
  return box;
}
