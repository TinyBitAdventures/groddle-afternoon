/**
 * The clock window's daily limit bars (systems audit 2026-11-29, C-client-ui.md "Daily limit bars in
 * the clock dialog").
 *
 * Glitch's clock dialog (glitch-client port/DateTimeDialog.as 34-115, 240-258; view/ui/DailyProgress.as)
 * showed two DailyProgress bars under the date: the quoins grabbed today against the daily quoin limit
 * (pc.stats.quoins_today {value, max}: GSJS players/inc_stats.js 22, 648-651) and the energy gained
 * today by meditation against the meditation top (meditation_today, inc_stats.js 24, 653-656; shown
 * only while its max is above 0). Each bar has a title over it ("Daily quoin limit: 100"), the count on
 * its left ("37 quoins grabbed today") and what is left on its right ("63 remaining").
 *
 * Here the counts are the game's own: the quoin state (js/quoins.js collectedToday / dailyLimit, the
 * same on the top bar's quoin count) and the meditation feature's day (features/meditation-feature.js
 * meditationToday, js/meditation.js energyToday). The meditation top was taken out of the game on
 * 2012-10-31 (@glitchlog: "Daily limits on energy gained through meditation have been permanently
 * removed"; js/meditation.js MEDITATION_DAILY_LIMIT is false), so its row says the energy gained today
 * and that there is no limit, with no bar to fill, until a top applies again.
 *
 * The rows are drawn in the clock's window: the hi sign board online (features/hi-signs-feature.js
 * renderBoard, the 2012 dialog with hi_viral on), the Calendar solo (features/calendar-feature.js,
 * which the clock opens there). Classic restyles them in place (css/classic.css .daily-limits) with
 * DailyProgress's grey frame and ProgressBar's green bar.
 *
 * dailyLimitRows is pure (tests/daily-limits.test.js); mountDailyLimits draws them and redraws on
 * refresh() (tick() from a frame loop: at most twice a second).
 */

/** The words: the source's where it has them (DateTimeDialog.as 240-258, DailyProgress.as 74-84). */
export const DAILY_LIMIT_TEXT = Object.freeze({
  label: 'Daily limits',
  quoinTitle: (max) => `Daily quoin limit: ${max}`,
  quoinNow: (n) => `${n} ${n !== 1 ? 'quoins' : 'quoin'} grabbed today`,
  meditationTitle: (max) => `Daily max energy via meditation: ${max}`,
  meditationNow: (n) => `${n} energy gained today with meditation`,
  remaining: (n) => `${n} remaining`,
  // Ours: the top is gone (see above), so the row says so in place of a remaining count.
  meditationOpenTitle: 'Energy via meditation: no daily limit',
});

/** Tiny Speck's coin (TSEngineAssets daily_coin_icon.png, DateTimeDialog.as 79) and the Focusing Orb (93). */
export const DAILY_LIMIT_ICONS = Object.freeze({
  quoins: 'assets/classic/daily_coin_icon.webp',
  meditation: 'assets/sprites/icons/focusing_orb.webp',
});

const whole = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

/**
 * PURE: the rows to draw, in the dialog's order (quoins, then meditation):
 * [{ id, title, now, left ('' with no limit), share (0..1, null with no limit), value, max }].
 * quoins: { collectedToday, dailyLimit } (no row without a limit, as quoin_holder.visible).
 * meditation: { value, max, limited } (no row without one, as meditation_holder.visible).
 */
export function dailyLimitRows({ quoins = null, meditation = null } = {}) {
  const rows = [];
  const qMax = whole(quoins?.dailyLimit);
  if (qMax > 0) {
    const value = whole(quoins.collectedToday);
    rows.push({
      id: 'quoins',
      title: DAILY_LIMIT_TEXT.quoinTitle(qMax),
      now: DAILY_LIMIT_TEXT.quoinNow(value),
      // DailyProgress.update: remaining = max - current (the cap stops quoins at it).
      left: DAILY_LIMIT_TEXT.remaining(Math.max(0, qMax - value)),
      share: Math.min(1, value / qMax),
      value,
      max: qMax,
    });
  }
  if (meditation) {
    const value = whole(meditation.value);
    const max = whole(meditation.max);
    if (meditation.limited && max > 0) {
      rows.push({
        id: 'meditation',
        title: DAILY_LIMIT_TEXT.meditationTitle(max),
        now: DAILY_LIMIT_TEXT.meditationNow(value),
        left: DAILY_LIMIT_TEXT.remaining(Math.max(0, max - value)),
        share: Math.min(1, value / max),
        value,
        max,
      });
    } else if (!meditation.limited) {
      rows.push({ id: 'meditation', title: DAILY_LIMIT_TEXT.meditationOpenTitle, now: DAILY_LIMIT_TEXT.meditationNow(value), left: '', share: null, value, max: 0 });
    }
  }
  return rows;
}

/** The rows as they read now, from the engine (the quoin state and the meditation feature's day). */
export function dailyLimitRowsFor(engine) {
  return dailyLimitRows({
    quoins: engine?.quoinState || null,
    meditation: engine?.query?.('meditationToday', engine) || null,
  });
}

/** One key for what the rows say, so a redraw happens only when something changed. */
export function dailyLimitKey(rows) {
  return rows.map((r) => `${r.id}:${r.value}/${r.max}:${r.share == null ? '-' : 'bar'}`).join(',');
}

const STYLE = `
.daily-limits { display: grid; gap: var(--sp-4); margin: var(--sp-3) 0 var(--sp-5); padding: var(--sp-4) 0; border-top: 1px solid var(--c-sand-85); border-bottom: 1px solid var(--c-sand-85); clear: both; }
.daily-limit { display: grid; grid-template-columns: 2rem minmax(0, 1fr); align-items: center; gap: var(--sp-4); }
.daily-limit-icon { width: 2rem; height: 2rem; object-fit: contain; }
.daily-limit-title { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); font-weight: var(--fw-bold); color: var(--c-sand-39); }
.daily-limit-bar { position: relative; display: flex; justify-content: space-between; align-items: center; gap: var(--sp-4); min-height: 1.5rem; padding: 0 var(--sp-4); border-radius: var(--radius-pill); background: var(--surface-sunken); overflow: hidden; font-size: var(--fs-xs); font-weight: var(--fw-bold); color: var(--c-sand-28); }
.daily-limit-fill { position: absolute; inset: 0 auto 0 0; width: calc(var(--share, 0) * 100%); background: var(--c-lime-80); }
.daily-limit-bar[data-open] .daily-limit-fill { display: none; }
.daily-limit-now, .daily-limit-left { position: relative; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`;

function ensureStyle(doc) {
  if (!doc?.head || doc.getElementById('daily-limits-css')) return;
  const style = doc.createElement('style');
  style.id = 'daily-limits-css';
  style.textContent = STYLE;
  doc.head.append(style);
}

function drawRow(doc, row) {
  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const box = el('div', 'daily-limit');
  box.dataset.dailyLimit = row.id;
  const icon = el('img', 'daily-limit-icon');
  icon.setAttribute('src', DAILY_LIMIT_ICONS[row.id]);
  icon.setAttribute('alt', '');
  const body = el('div', 'daily-limit-body');
  const bar = el('div', 'daily-limit-bar');
  if (row.share == null) {
    bar.dataset.open = '';
  } else {
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(row.max));
    bar.setAttribute('aria-valuenow', String(row.value));
    bar.setAttribute('aria-label', `${row.title}. ${row.now}, ${row.left}.`);
    bar.style.setProperty('--share', String(row.share));
  }
  bar.append(el('span', 'daily-limit-fill'), el('span', 'daily-limit-now', row.now));
  if (row.left) bar.append(el('span', 'daily-limit-left', row.left));
  body.append(el('p', 'daily-limit-title', row.title), bar);
  box.append(icon, body);
  return box;
}

/**
 * The rows as a section (.daily-limits), drawn now from `read()` (a function giving the rows) and
 * again on section.refresh() when what they say changed. Returns the section.
 */
export function mountDailyLimits(doc, read) {
  ensureStyle(doc);
  const section = doc.createElement('section');
  section.className = 'daily-limits';
  section.dataset.dailyLimits = '';
  section.setAttribute('aria-label', DAILY_LIMIT_TEXT.label);
  let key = null;
  section.refresh = () => {
    const rows = read() || [];
    const k = dailyLimitKey(rows);
    if (k === key) return false;
    key = k;
    section.replaceChildren(...rows.map((r) => drawRow(doc, r)));
    section.hidden = rows.length === 0;
    section.dataset.dailyLimits = k;
    return true;
  };
  // At most twice a second from a frame tick (a quoin grabbed while the window is open shows at once).
  let tickedAt = -Infinity;
  section.tick = (now = Date.now()) => {
    if (now - tickedAt < 500) return false;
    tickedAt = now;
    return section.refresh();
  };
  section.refresh();
  return section;
}
