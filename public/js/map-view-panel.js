/**
 * TIME AND WEATHER on a community map (#799, ours; Austin 2026-11-30: "Maybe anyone playing on a
 * community map could have a panel to control the weather and time of day").
 *
 * Anyone playing a player's map (/play/?mapdraft=<id>, js/builder/draft-play.js, which the map
 * maker's Play opens too) gets a small "Time and weather" pill over the map's banner. Its panel
 * sets, for that viewer only:
 *
 * - the time of day: a slider over the whole game day, 12:00 AM to 11:59 PM, or Now (the real
 *   Dametime). game.js dametimeDisplayNow() reads mapViewMinute(communityMap()), so the clock, the
 *   world tint and the day/night sky (js/sky-clock.js skyLook, hub 899 follows the clock) all
 *   show that minute. Like ?timedemo=, it is the picture only: daily mechanics keep the real clock.
 * - the weather: Auto (the street's own weather: a player's map sits in hub 899, which has no
 *   weather region, so Auto is clear) or one of weather.js's presets. game.js loads
 *   the weather view module the first time a preset is picked, on this page only.
 *
 * Nothing leaves the page: no storage, no site call, no save field, nothing on the map. The choice
 * is held here for the map it was made on (`mapId`), so it reads as now and Auto for any other map
 * or none, and a new page (leaving the map, a reload, the next Play) starts at now and Auto.
 * Community maps are solo pages only (draft-play.js refuses a multiplayer page), so no one else
 * ever sees it. Glitch had no such panel (it had no weather at all, and one clock for everyone).
 *
 * The weather names are weather.js's (tests/map-view-799.test.js holds the two lists equal);
 * this file never loads the weather modules itself (game.js is their one gate).
 */

/** Auto, then every preset in weather.js's order, with its label. */
export const MAP_VIEW_WEATHER = Object.freeze([
  ['auto', 'Auto'],
  ['light-rain', 'Light rain'],
  ['rain', 'Rain'],
  ['thunderstorm', 'Thunderstorm'],
  ['fog', 'Fog'],
  ['flurries', 'Flurries'],
  ['blizzard', 'Blizzard'],
  ['smoky-haze', 'Smoky haze'],
  ['embers', 'Embers'],
  ['firebog', 'Firebog smoke and embers'],
  ['naraka', 'Naraka fire'],
]);

/** The words the panel shows (plain, no em dashes). */
export const MAP_VIEW_COPY = Object.freeze({
  toggle: 'Time and weather',
  title: 'Time and weather',
  note: 'Only you see this. It goes back to now when you leave the map.',
  time: 'Time of day',
  now: 'Now',
  weather: 'Weather',
  close: 'Close',
  noTint: 'Night tint is off in Settings, so the time of day does not show.',
  noWeather: 'This street keeps its own sky, so the weather does not show here.',
});

/** Minutes in a game day: the slider runs 0 (12:00 AM) to 1439 (11:59 PM). */
export const DAY_MINUTES = 24 * 60;

const NAMES = new Set(MAP_VIEW_WEATHER.map(([n]) => n));

/** The viewer's choice: { mapId, minute (null = now), weather ('auto' or a preset) }. Memory only. */
let view = { mapId: '', minute: null, weather: 'auto' };

const mapIdOf = (map) => (map && typeof map === 'object' && map.id ? `${map.kind || 'map'}:${map.id}` : '');

/** PURE: a minute of the day (0-1439) as the street clock writes it ("12:00 AM", "11:59 PM"). */
export function minuteWords(minute) {
  const m = clampMinute(minute) ?? 0;
  const h24 = Math.floor(m / 60);
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** PURE: a whole minute of the day, or null for anything that is not a number. */
export function clampMinute(minute) {
  if (minute === null || minute === undefined || minute === '') return null;
  const n = Math.floor(Number(minute));
  return Number.isFinite(n) ? Math.max(0, Math.min(DAY_MINUTES - 1, n)) : null;
}

/** Whether a page playing `map` (js/community-map.js's record, or null) gets the panel. */
export function mapViewOn(map) {
  return Boolean(mapIdOf(map));
}

/** The minute this viewer chose on `map`, or null (now): null for any other map or none. */
export function mapViewMinute(map) {
  const id = mapIdOf(map);
  return id && id === view.mapId ? view.minute : null;
}

/** The weather this viewer chose on `map` ('auto' for any other map or none). */
export function mapViewWeather(map) {
  const id = mapIdOf(map);
  return id && id === view.mapId ? view.weather : 'auto';
}

/** Choose a minute (or null for now) on `map`. Returns the minute held. */
export function setMapViewMinute(map, minute) {
  const id = mapIdOf(map);
  if (!id) return null;
  if (id !== view.mapId) view = { mapId: id, minute: null, weather: 'auto' };
  view.minute = clampMinute(minute);
  return view.minute;
}

/** Choose the weather ('auto' or a preset name) on `map`. Returns the weather held. */
export function setMapViewWeather(map, name) {
  const id = mapIdOf(map);
  if (!id) return 'auto';
  if (id !== view.mapId) view = { mapId: id, minute: null, weather: 'auto' };
  view.weather = NAMES.has(name) ? name : 'auto';
  return view.weather;
}

/** Back to now and Auto. */
export function resetMapView() {
  view = { mapId: '', minute: null, weather: 'auto' };
}

/**
 * The pill and its panel, over the map's banner (#draft-banner). `host` (game.js):
 *   map()                 the community map record (js/community-map.js communityMap)
 *   nowMinute()           the real Dametime minute of the day (the slider's place while on Now)
 *   onTime(minute|null)   redraw the clock, tint and sky for the chosen minute (null = now)
 *   onWeather(name)       start or switch the weather; may return a promise
 *   status()              a line to show under the controls, or ''
 * Returns { el, open(), close(), destroy() } or null without a document or a map.
 */
export function mountMapViewPanel(doc, host = {}) {
  const map = host.map?.();
  if (!doc?.body || !mapViewOn(map)) return null;
  doc.getElementById('map-view')?.remove();
  const win = doc.defaultView;
  const make = (tag, attrs = {}, text = '') => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text) e.textContent = text;
    return e;
  };
  const font = 'font:600 12px/1.4 var(--font-ui)'; // the game's own UI font (R17), both interfaces
  const ink = 'color:#fbfaf2';
  const wrap = make('div', { id: 'map-view', 'data-map-view': '' });
  // Bottom left with the banner (draft-play.js showDraftBanner): placed just over it by place().
  wrap.style.cssText = ['position:fixed', 'left:12px', 'bottom:48px', 'z-index:9999', 'display:flex', 'flex-direction:column', 'align-items:flex-start', 'gap:6px', 'max-width:calc(100vw - 24px)', 'box-sizing:border-box', font, ink].join(';');

  const toggle = make('button', { type: 'button', 'data-map-view-toggle': '', 'aria-expanded': 'false', 'aria-controls': 'map-view-panel' }, MAP_VIEW_COPY.toggle);
  toggle.style.cssText = ['padding:4px 12px', 'border-radius:999px', 'border:0', 'cursor:pointer', 'background:rgba(48,70,44,0.88)', ink, font].join(';');

  const panel = make('div', { id: 'map-view-panel', role: 'dialog', 'aria-label': MAP_VIEW_COPY.title, 'data-map-view-panel': '' });
  panel.hidden = true;
  panel.style.cssText = ['width:300px', 'max-width:100%', 'box-sizing:border-box', 'padding:10px 12px 12px', 'border-radius:14px', 'background:rgba(48,70,44,0.94)', 'box-shadow:0 4px 14px rgba(0,0,0,0.28)', 'overflow:auto'].join(';');

  const head = make('div');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
  const title = make('strong', {}, MAP_VIEW_COPY.title);
  title.style.cssText = 'font-size:13px';
  const close = make('button', { type: 'button', 'aria-label': MAP_VIEW_COPY.close, 'data-map-view-close': '' }, '×');
  close.style.cssText = ['border:0', 'background:transparent', ink, 'font:700 18px/1 system-ui,sans-serif', 'cursor:pointer', 'padding:0 2px'].join(';');
  head.append(title, close);
  const note = make('p', {}, MAP_VIEW_COPY.note);
  note.style.cssText = 'margin:2px 0 8px;font-weight:400;opacity:.9';

  // Time of day: the slider over the whole day, and Now.
  const timeRow = make('div');
  timeRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
  const timeLabel = make('label', { for: 'map-view-time' }, MAP_VIEW_COPY.time);
  const timeValue = make('output', { for: 'map-view-time', 'data-map-view-time-words': '' });
  timeValue.style.cssText = 'font-variant-numeric:tabular-nums';
  timeRow.append(timeLabel, timeValue);
  const slider = make('input', { id: 'map-view-time', type: 'range', min: '0', max: String(DAY_MINUTES - 1), step: '1', 'data-map-view-time': '' });
  slider.style.cssText = 'width:100%;margin:4px 0;accent-color:#ffe7a0';
  const ends = make('div');
  ends.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-weight:400';
  const nowBtn = make('button', { type: 'button', 'data-map-view-now': '', 'aria-pressed': 'true' }, MAP_VIEW_COPY.now);
  // The slider's two ends, for the eye (the slider's own value text says the time).
  ends.append(make('span', { 'aria-hidden': 'true' }, minuteWords(0)), nowBtn, make('span', { 'aria-hidden': 'true' }, minuteWords(DAY_MINUTES - 1)));

  // Weather: Auto and each preset, one pressed.
  const weatherHead = make('div', { id: 'map-view-weather-label' }, MAP_VIEW_COPY.weather);
  weatherHead.style.cssText = 'margin-top:8px';
  const chips = make('div', { role: 'group', 'aria-labelledby': 'map-view-weather-label', 'data-map-view-weather': '' });
  chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:4px';
  const chipBtns = MAP_VIEW_WEATHER.map(([name, label]) => {
    const b = make('button', { type: 'button', 'data-weather': name, 'aria-pressed': 'false' }, label);
    chips.append(b);
    return b;
  });
  const status = make('p', { role: 'status', 'data-map-view-status': '' });
  status.style.cssText = 'margin:8px 0 0;font-weight:400;color:#ffe7a0';
  status.hidden = true;

  const small = (b) => {
    b.style.cssText = ['padding:2px 9px', 'border-radius:999px', 'border:1px solid rgba(251,250,242,0.45)', 'cursor:pointer', font, ink, 'background:transparent'].join(';');
  };
  for (const b of [nowBtn, ...chipBtns]) small(b);
  const pressed = (b, on) => {
    b.setAttribute('aria-pressed', String(on));
    b.style.background = on ? '#ffe7a0' : 'transparent';
    b.style.color = on ? '#30462c' : '#fbfaf2';
  };

  panel.append(head, note, timeRow, slider, ends, weatherHead, chips, status);
  wrap.append(panel, toggle);
  doc.body.append(wrap);

  const realMinute = () => clampMinute(host.nowMinute?.()) ?? 0;
  function render() {
    const m = host.map?.();
    const minute = mapViewMinute(m);
    const shown = minute ?? realMinute();
    if (doc.activeElement !== slider) slider.value = String(shown);
    timeValue.textContent = minute === null ? `${MAP_VIEW_COPY.now} (${minuteWords(shown)})` : minuteWords(shown);
    slider.setAttribute('aria-valuetext', timeValue.textContent);
    pressed(nowBtn, minute === null);
    const weather = mapViewWeather(m);
    for (const b of chipBtns) pressed(b, b.dataset.weather === weather);
    const line = String(host.status?.() || '');
    status.hidden = !line;
    status.textContent = line;
    wrap.dataset.mapViewMinute = minute === null ? 'now' : String(minute);
    wrap.dataset.mapViewWeather = weather;
  }

  // Just over the banner (it moves itself over the pack row and the phone's buttons), else at its spot.
  function place() {
    const banner = doc.getElementById('draft-banner');
    const r = banner?.getBoundingClientRect?.();
    const h = win?.innerHeight || 0;
    if (r && r.height > 0 && h) {
      wrap.style.left = `${Math.max(12, Math.round(r.left))}px`;
      wrap.style.bottom = `${Math.max(12, Math.round(h - r.top + 6))}px`;
      // The panel never runs off the top of the window.
      panel.style.maxHeight = `${Math.max(140, Math.round(r.top - 6 - 12 - (toggle.offsetHeight || 26) - 6))}px`;
    }
  }

  let ticker = 0;
  function open() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    place();
    render();
    // The Now reading and the street's status follow the clock and the street while open.
    clearInterval(ticker);
    ticker = win?.setInterval?.(render, 1000) || 0;
  }
  function closePanel() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    clearInterval(ticker);
    ticker = 0;
  }

  // Keys inside stay inside: Space on a button presses it, never a jump; arrows move the slider, never the avatar.
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      e.preventDefault();
      closePanel();
      toggle.focus();
    }
    e.stopPropagation();
  });
  toggle.addEventListener('click', () => (panel.hidden ? open() : closePanel()));
  close.addEventListener('click', () => { closePanel(); toggle.focus(); });
  slider.addEventListener('input', () => {
    const m = host.map?.();
    host.onTime?.(setMapViewMinute(m, slider.value));
    render();
  });
  nowBtn.addEventListener('click', () => {
    host.onTime?.(setMapViewMinute(host.map?.(), null));
    render();
  });
  for (const b of chipBtns) {
    b.addEventListener('click', async () => {
      const name = setMapViewWeather(host.map?.(), b.dataset.weather);
      render();
      try { await host.onWeather?.(name); } catch { /* the weather did not load: the panel says nothing more */ }
      render();
    });
  }

  place();
  render();
  win?.addEventListener?.('resize', place);
  // The banner settles over the pack row a moment after it is made (showDraftBanner's 1.5 s check), and moves
  // again when the pack row or the phone's buttons do: follow its own moves, so the closed pill sits over it too
  // (review 2026-11-30: on a computer in Modern the closed pill stayed under the banner until it was opened).
  const settle = win?.setTimeout?.(place, 1700);
  let moves = null;
  const bannerNow = doc.getElementById('draft-banner');
  if (bannerNow && typeof win?.MutationObserver === 'function') {
    moves = new win.MutationObserver(place);
    moves.observe(bannerNow, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  }
  let sizes = null;
  if (bannerNow && typeof win?.ResizeObserver === 'function') {
    sizes = new win.ResizeObserver(place);
    sizes.observe(bannerNow);
  }
  return {
    el: wrap,
    open,
    close: closePanel,
    render,
    destroy() {
      clearInterval(ticker);
      clearTimeout(settle);
      moves?.disconnect();
      sizes?.disconnect();
      win?.removeEventListener?.('resize', place);
      wrap.remove();
    },
  };
}
