/**
 * Where a player picks the interface (Austin 2026-10-30): the Menu item
 * "Interface: Classic" (or "Interface: Modern" once Classic is chosen) and the
 * Preferences window on `,` (the client's commaKeyHandler, TSMainView.as
 * 806-814, PrefsDialog.as 44-275). One key map for both skins, so `,` opens
 * Preferences in either.
 *
 * Preferences shows only what works (open question 5): Interface (Modern or
 * Classic), with Classic chosen "Original window size" (open question 2:
 * the world at the 2012 client's 1000 x 600), and in both skins the world Zoom
 * (js/world-zoom.js: Wide to Original; Original window size already is the
 * 2012 picture, so the slider rests while it is on) and Night tint (js/night-tint.js:
 * the world darkens with the game clock; the 2012 client had none), Sun and moon in the sky (ours, js/sky-orb-setting.js)
 * and Street map (G370,
 * js/ui/street-minimap.js: the map the 2012 client always showed), Need bubbles nearby (#963, js/need-bubbles.js:
 * the 2011 client's rule), and "Keep playing sound in the
 * background" (#693, js/background-sound.js, the same switch as the Sound popover's), and two of ours (Austin
 * 2026-11-29): "Zoom keys" (js/world-zoom.js zoomKeys) and "Bag packing" (js/bag-packing.js), "Routes"
 * (#1190, Austin 2026-12-11, js/route-pref.js: Shortest or Streets only), and "Lite graphics"
 * (2026-12-06, js/lite-memory.js: Off, On or Auto). The original's six checkboxes
 * have nothing behind them here and are left out. Changes apply at once, so the
 * window has Done where the original had Save.
 *
 * The window is built on first open. Keys pressed in it stay in it, so the
 * game's movement keys never fire under it; Esc, `,` and Done close it and
 * focus goes back where it was. Its modern look is the <style> below; Classic
 * restyles it in public/css/classic.css.
 */
import { CLASSIC, MODERN, onUiModeChange, setUiMode, setUiSize, uiState } from './ui-mode.js?v=beee5489';
import { CLASSIC_MIN_W, CLASSIC_MIN_H } from './classic-layout.js?v=9cc54dbd';
import { installClassicChrome } from './classic-chrome.js?v=b41b3608';
import { ZOOM_KEYS_LABEL, ZOOM_KEYS_SWITCH_HINT, clampZoom, onZoomChange, onZoomKeysChange, setWorldZoom, setZoomKeys, worldZoom, worldZoomMin, zoomKeysHint, zoomKeysOn, zoomLabel, zoomValueText } from '../world-zoom.js?v=b7baaa5e';
import { BAG_PACKING_CHOICES, BAG_PACKING_LABEL, bagPackingMode, onBagPackingChange, setBagPacking } from '../bag-packing.js?v=96fcfb56';
import { NOTICE_TIME_CHOICES, NOTICE_TIME_LABEL, noticeTime } from '../notice-time.js?v=1bc80271';
import { CHAT_SWEARS_CHOICES, CHAT_SWEARS_FAILED, CHAT_SWEARS_HINT, CHAT_SWEARS_LABEL, CHAT_SWEARS_NOTE, chatSwears } from '../chat-swears.js?v=fd38a349';
import { RACE_CALLS_HINT, RACE_CALLS_LABEL, raceCalls } from '../race-calls.js?v=00d6206a';
import { ROUTE_PREF_CHOICES, ROUTE_PREF_LABEL, onRoutePrefChange, routePrefNow, setRoutePref } from '../route-pref.js?v=3db01881';
import { NIGHT_TINT_HINT, NIGHT_TINT_LABEL, nightTintOn, onNightTintChange, setNightTint } from '../night-tint.js?v=f9f7e5f2';
import { SKY_ORB_HINT, SKY_ORB_LABEL, onSkyOrbChange, setSkyOrb, skyOrbOn } from '../sky-orb-setting.js?v=85bf37d6';
import { NEED_BUBBLES_HINT, NEED_BUBBLES_LABEL, needBubblesOn, onNeedBubblesChange, setNeedBubbles } from '../need-bubbles.js?v=e593a487';
import { STREET_MAP_HINT, STREET_MAP_LABEL, onStreetMapChange, setStreetMap, streetMapOn } from '../ui/street-minimap.js?v=98065056';
import { LITE_GRAPHICS_CHOICES, LITE_GRAPHICS_HINT, LITE_GRAPHICS_LABEL, liteGraphicsChoice, onLiteGraphicsChange, setLiteGraphics } from '../lite-memory.js?v=f8e688e4';
import {
  SAFE_GRAPHICS_HINT,
  SAFE_GRAPHICS_LABEL,
  SAFE_GRAPHICS_RELOAD_LABEL,
  SAFE_GRAPHICS_RELOAD_NOTE,
  onSafeGraphicsChange,
  reloadWithSafeGraphicsPreference,
  safeGraphicsOn,
  setSafeGraphics,
} from '../safe-graphics.js?v=e7912332';
import {
  SIMPLE_GRAPHICS_HINT,
  SIMPLE_GRAPHICS_LABEL,
  SIMPLE_GRAPHICS_RELOAD_LABEL,
  SIMPLE_GRAPHICS_RELOAD_NOTE,
  onSimpleGraphicsChange,
  reloadWithRendererPreference,
  setSimpleGraphics,
  simpleGraphicsOn,
} from '../simple-graphics.js?v=e9076e8c';
import { BACKGROUND_SOUND_HINT, BACKGROUND_SOUND_LABEL, backgroundSoundOn, onBackgroundSoundChange, setBackgroundSound } from '../background-sound.js?v=f795781f';
import { focusBack } from '../ui/focus-return.js?v=da190597';
import { FOCUS_FOLLOWS_MOUSE_HINT, FOCUS_FOLLOWS_MOUSE_LABEL, focusFollowsMouseOn, onFocusFollowsMouseChange, setFocusFollowsMouse } from '../ui/social-drawer.js?v=d99c94cc';
import { CLICK_WALK_HINT, CLICK_WALK_LABEL, clickWalk } from '../click-walk.js?v=51f8f102';

export const PREFS_TITLE = 'Preferences';

/** The Menu item's words for the player's choice: it offers the other skin. */
export function interfaceMenuLabel(pref) {
  return pref === CLASSIC
    ? { label: 'Interface: Modern', title: 'Switch to the Modern interface (Preferences: ,)' }
    : { label: 'Interface: Classic', title: 'Switch to the Classic interface, the 2012 look (Preferences: ,)' };
}

/** The keydown that opens or closes Preferences: `,` with no Ctrl, Alt or Cmd (Cmd+, is the browser's). */
export function isPreferencesKey(e) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return false;
  return e.key === ',' || (e.code === 'Comma' && !e.shiftKey);
}

/** Typing in a field keeps its comma. */
const typingIn = (t) => Boolean(t?.matches?.('input[type="text"], input[type="search"], input[type="email"], input[type="password"], input:not([type]), textarea, select, [contenteditable="true"]'));

export const PREFS_STYLE = `
.prefs-shade { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; padding: var(--sp-8); background: color-mix(in srgb, var(--c-sage-23) 30%, transparent); }
.prefs-shade[hidden] { display: none; }
.prefs-window { position: relative; width: min(26rem, 100%); max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); overflow: auto; overscroll-behavior: contain; border-radius: var(--radius-2xl); padding: var(--sp-8) var(--sp-9) var(--sp-9);
  background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3); font: var(--fs-base)/var(--lh-loose) var(--font-ui); }
.prefs-window h2 { margin: 0 0 var(--sp-5); font-size: var(--fs-xl); color: var(--text-heading); }
.prefs-window fieldset { margin: 0 0 var(--sp-6); padding: 0; border: 0; }
.prefs-window legend { padding: 0; margin-bottom: var(--sp-3); font-weight: 700; }
.prefs-window .prefs-choice { display: flex; align-items: flex-start; gap: var(--sp-4); padding: var(--sp-3) 0; cursor: pointer; }
.prefs-window .prefs-choice input { margin: var(--sp-1) 0 0; accent-color: var(--accent); }
.prefs-window .prefs-choice small { display: block; color: var(--text-muted); }
.prefs-window .prefs-note { margin: var(--sp-2) 0 0; color: var(--text-muted); font-size: var(--fs-sm); }
.prefs-window .prefs-reload-btn { margin-left: var(--sp-2); font: inherit; font-weight: 700; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: var(--sp-1) var(--sp-3); background: var(--surface-raised); color: var(--text); cursor: pointer; }
.prefs-window .prefs-note[hidden], .prefs-window .prefs-choice[hidden], .prefs-window fieldset[hidden] { display: none; }
.prefs-window .prefs-foot { display: flex; justify-content: flex-end; margin-top: var(--sp-6); }
.prefs-window .prefs-done { font: inherit; font-weight: 700; border: 0; border-radius: var(--radius-md); padding: var(--sp-4) var(--sp-8); cursor: pointer;
  color: var(--text-inverse); background: linear-gradient(180deg, var(--c-orange-76), var(--c-orange-68)); box-shadow: 0 2px 0 var(--c-orange-57); }
.prefs-window .prefs-close { position: absolute; top: var(--sp-5); right: var(--sp-5); border: 0; padding: var(--sp-1) var(--sp-4); background: transparent; color: var(--text-muted);
  font-size: var(--fs-2xl); line-height: var(--lh-none); cursor: pointer; }
.prefs-window .prefs-zoom { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--sp-2) var(--sp-4); margin: var(--sp-4) 0 var(--sp-6); }
.prefs-window .prefs-zoom label { font-weight: 700; }
.prefs-window .prefs-zoom input { grid-column: 1 / -1; width: 100%; margin: 0; accent-color: var(--accent); }
.prefs-window .prefs-zoom-ends { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--text-muted); font-size: var(--fs-sm); }
.prefs-window .prefs-zoom .prefs-note { grid-column: 1 / -1; }
.prefs-window button:focus-visible, .prefs-window input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * The Preferences window (built on first open).
 * @param {Document} doc
 */
export function createPreferences(doc) {
  let shade = null;
  let returnFocus = null;
  const parts = {};

  /** I922: the account's own choice; gone on a server without it. */
  const drawSwears = (failed = false) => {
    parts.swearsBox.hidden = !chatSwears.offered();
    for (const r of parts.swears) r.checked = r.value === chatSwears.get();
    parts.swearsHint.textContent = failed ? CHAT_SWEARS_FAILED : `${CHAT_SWEARS_HINT} ${CHAT_SWEARS_NOTE}`;
  };

  const sync = () => {
    if (!shade) return;
    const s = uiState();
    for (const r of parts.radios) r.checked = r.value === s.pref;
    parts.size.checked = s.size === 'original';
    parts.sizeRow.hidden = s.pref !== CLASSIC;
    parts.small.hidden = !s.forced;
    // ZOOM: "Original window size" is the 2012 picture at 1:1, so the zoom rests while Classic shows it.
    const held = s.mode === CLASSIC && s.size === 'original';
    const least = worldZoomMin();
    parts.zoom.min = String(Math.round(least * 100));
    parts.zoomFar.textContent = zoomLabel(least);
    const z = clampZoom(worldZoom(), least);
    parts.zoom.disabled = held;
    if (doc.activeElement !== parts.zoom) parts.zoom.value = String(Math.round(z * 100));
    parts.zoomOut.textContent = zoomLabel(z);
    parts.zoom.setAttribute('aria-valuetext', zoomValueText(z));
    parts.zoomHeld.hidden = !held;
    parts.tint.checked = nightTintOn();
    parts.skyOrb.checked = skyOrbOn();
    parts.streetMap.checked = streetMapOn();
    parts.needBubbles.checked = needBubblesOn();
    parts.background.checked = backgroundSoundOn();
    parts.zoomKeysSwitch.checked = zoomKeysOn();
    parts.zoomKeys.textContent = zoomKeysHint(zoomKeysOn());
    parts.focusFollowsMouse.checked = focusFollowsMouseOn();
    parts.clickWalk.checked = clickWalk.get();
    drawSwears();
    parts.raceCalls.checked = raceCalls.get();
    parts.raceCallsRow.hidden = !raceCalls.offered();
    for (const r of parts.packing) r.checked = r.value === bagPackingMode();
    for (const r of parts.routes) r.checked = r.value === routePrefNow();
    for (const r of parts.noticeTime) r.checked = r.value === noticeTime.get();
    for (const r of parts.lite) r.checked = r.value === liteGraphicsChoice();
    parts.safeGraphics.checked = safeGraphicsOn();
    const safeActive = doc.querySelector?.('#game-root canvas[role="application"]')?.dataset?.safeGraphics === '1';
    parts.safeReload.hidden = safeGraphicsOn() === safeActive;
    parts.simpleGraphics.checked = simpleGraphicsOn();
    const simpleActive = doc.querySelector?.('#game-root canvas[role="application"]')?.dataset?.simpleGraphics === '1';
    parts.simpleReload.hidden = simpleGraphicsOn() === simpleActive;
  };

  const build = () => {
    const style = el(doc, 'style', { id: 'prefs-css' });
    style.textContent = PREFS_STYLE;
    doc.head.append(style);
    shade = el(doc, 'div', { id: 'prefs-shade', class: 'prefs-shade', hidden: true });
    const win = el(doc, 'section', { id: 'prefs-window', class: 'prefs-window', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'prefs-title' });
    const close = el(doc, 'button', { type: 'button', class: 'prefs-close', 'aria-label': 'Close' }, '×');
    const title = el(doc, 'h2', { id: 'prefs-title' }, PREFS_TITLE);
    const group = el(doc, 'fieldset', { class: 'prefs-interface' });
    group.append(el(doc, 'legend', {}, 'Interface'));
    parts.radios = [];
    for (const [value, label, hint] of [
      [MODERN, 'Modern', 'The game as new players see it.'],
      [CLASSIC, 'Classic', 'The 2012 look: the face and energy arc, the chat column, the pack along the foot.'],
    ]) {
      const row = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-ui': value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-ui', value });
      input.addEventListener('change', () => { if (input.checked) setUiMode(value); });
      const words = el(doc, 'span', {}, label);
      words.append(el(doc, 'small', {}, hint));
      row.append(input, words);
      group.append(row);
      parts.radios.push(input);
    }
    parts.small = el(doc, 'p', { class: 'prefs-note', 'data-prefs-note': 'small-window', hidden: true },
      `Classic shows on windows at least ${CLASSIC_MIN_W} by ${CLASSIC_MIN_H}. Make the window bigger to see it.`);
    group.append(parts.small);
    parts.sizeRow = el(doc, 'label', { class: 'prefs-choice prefs-size', 'data-prefs-size': '', hidden: true });
    parts.size = el(doc, 'input', { type: 'checkbox', id: 'prefs-original-size' });
    parts.size.addEventListener('change', () => setUiSize(parts.size.checked ? 'original' : 'fill'));
    const sizeWords = el(doc, 'span', {}, 'Original window size');
    sizeWords.append(el(doc, 'small', {}, 'The world at 1000 by 600, as the 2012 client drew it, with the page around it.'));
    parts.sizeRow.append(parts.size, sizeWords);
    // ZOOM: the world zoom, the same slider as the Menu's (js/world-zoom.js).
    const zoomBox = el(doc, 'div', { class: 'prefs-zoom', 'data-zoom-control': 'prefs' });
    const zoomLbl = el(doc, 'label', { for: 'prefs-zoom' }, 'Zoom');
    parts.zoom = el(doc, 'input', { type: 'range', id: 'prefs-zoom', min: '0', max: '100', step: '1', 'aria-describedby': 'prefs-zoom-ends prefs-zoom-keys' });
    parts.zoomOut = el(doc, 'output', { for: 'prefs-zoom' });
    const zoomEnds = el(doc, 'span', { id: 'prefs-zoom-ends', class: 'prefs-zoom-ends' });
    parts.zoomFar = el(doc, 'span', {}, 'Wide');
    zoomEnds.append(parts.zoomFar, el(doc, 'span', {}, 'Original'));
    parts.zoomHeld = el(doc, 'p', { class: 'prefs-note', 'data-prefs-note': 'zoom-held', hidden: true }, 'Original window size keeps the world at 1000 by 600, so zoom waits until it is off.');
    // The keys that do the same from anywhere in the game (world-zoom.js zoomKeyAction).
    parts.zoomKeys = el(doc, 'p', { id: 'prefs-zoom-keys', class: 'prefs-note prefs-zoom-keys' }, zoomKeysHint(zoomKeysOn()));
    zoomBox.append(zoomLbl, parts.zoom, parts.zoomOut, zoomEnds, parts.zoomKeys, parts.zoomHeld);
    // ZOOM KEYS SWITCH (Austin 2026-11-29): the same switch as the Menu's (world-zoom.js zoomKeys).
    const keysRow = el(doc, 'label', { class: 'prefs-choice prefs-zoom-keys-switch', 'data-zoom-keys-control': 'prefs' });
    parts.zoomKeysSwitch = el(doc, 'input', { type: 'checkbox', id: 'prefs-zoom-keys-switch' });
    parts.zoomKeysSwitch.addEventListener('change', () => setZoomKeys(parts.zoomKeysSwitch.checked));
    const keysWords = el(doc, 'span', {}, ZOOM_KEYS_LABEL);
    keysWords.append(el(doc, 'small', {}, ZOOM_KEYS_SWITCH_HINT));
    keysRow.append(parts.zoomKeysSwitch, keysWords);
    // BAG PACKING (Austin 2026-11-29): Fixed slots or Pack tightly, the same choice as the Menu's (js/bag-packing.js).
    const packBox = el(doc, 'fieldset', { class: 'prefs-bag-packing', 'data-bag-packing-control': 'prefs' });
    packBox.append(el(doc, 'legend', {}, BAG_PACKING_LABEL));
    parts.packing = [];
    for (const c of BAG_PACKING_CHOICES) {
      const choice = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-bag-packing': c.value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-bag-packing', value: c.value });
      input.addEventListener('change', () => { if (input.checked) setBagPacking(c.value); });
      const words = el(doc, 'span', {}, c.label);
      words.append(el(doc, 'small', {}, c.hint));
      choice.append(input, words);
      packBox.append(choice);
      parts.packing.push(input);
    }
    // ROUTES (#1190, Austin 2026-12-11): Shortest or Streets only, the same choice as Modern's Settings (js/route-pref.js).
    const routesBox = el(doc, 'fieldset', { class: 'prefs-routes', 'data-route-pref-control': 'prefs' });
    routesBox.append(el(doc, 'legend', {}, ROUTE_PREF_LABEL));
    parts.routes = [];
    for (const c of ROUTE_PREF_CHOICES) {
      const choice = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-routes': c.value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-routes', value: c.value });
      input.addEventListener('change', () => { if (input.checked) setRoutePref(c.value); });
      const words = el(doc, 'span', {}, c.label);
      words.append(el(doc, 'small', {}, c.hint));
      choice.append(input, words);
      routesBox.append(choice);
      parts.routes.push(input);
    }
    // I922 (Austin 2026-12-30): swear words in chat, the same choice as Modern's Settings (js/chat-swears.js).
    parts.swearsBox = el(doc, 'fieldset', { class: 'prefs-routes', 'data-chat-swears-control': 'prefs' });
    parts.swearsBox.append(el(doc, 'legend', {}, CHAT_SWEARS_LABEL));
    parts.swears = CHAT_SWEARS_CHOICES.map((c) => {
      const choice = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-swears': c.value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-swears', value: c.value });
      input.addEventListener('change', async () => {
        if (input.checked) drawSwears(!(await chatSwears.set(c.value)));
      });
      choice.append(input, el(doc, 'span', {}, c.label));
      parts.swearsBox.append(choice);
      return input;
    });
    parts.swearsHint = el(doc, 'small', { role: 'status' });
    parts.swearsBox.append(parts.swearsHint);
    // I19 (Austin 2026-12-23): Pop-ups stay, the same choice as Modern's Settings (js/notice-time.js).
    const timeBox = el(doc, 'fieldset', { class: 'prefs-notice-time', 'data-notice-time-control': 'prefs' });
    timeBox.append(el(doc, 'legend', {}, NOTICE_TIME_LABEL));
    parts.noticeTime = [];
    for (const c of NOTICE_TIME_CHOICES) {
      const choice = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-notice-time': c.value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-notice-time', value: c.value });
      input.addEventListener('change', () => { if (input.checked) noticeTime.set(c.value); });
      const words = el(doc, 'span', {}, c.label);
      words.append(el(doc, 'small', {}, c.hint));
      choice.append(input, words);
      timeBox.append(choice);
      parts.noticeTime.push(input);
    }
    // LITE GRAPHICS (2026-12-06): Off / On / Auto, the same choice as Modern's Settings (js/lite-memory.js).
    const liteBox = el(doc, 'fieldset', { class: 'prefs-lite-graphics', 'data-lite-graphics-control': 'prefs' });
    liteBox.append(el(doc, 'legend', {}, LITE_GRAPHICS_LABEL));
    parts.lite = [];
    for (const c of LITE_GRAPHICS_CHOICES) {
      const choice = el(doc, 'label', { class: 'prefs-choice', 'data-prefs-lite-graphics': c.value });
      const input = el(doc, 'input', { type: 'radio', name: 'prefs-lite-graphics', value: c.value });
      input.addEventListener('change', () => { if (input.checked) setLiteGraphics(c.value); });
      choice.append(input, el(doc, 'span', {}, c.label));
      liteBox.append(choice);
      parts.lite.push(input);
    }
    liteBox.append(el(doc, 'p', { class: 'prefs-note' }, LITE_GRAPHICS_HINT));
    // SAFE GRAPHICS MODE (#1000, 2026-12-10): reversible switch matching Modern's Settings (js/safe-graphics.js).
    const safeRow = el(doc, 'label', { class: 'prefs-choice prefs-safe-graphics', 'data-safe-graphics-control': 'prefs' });
    parts.safeGraphics = el(doc, 'input', { type: 'checkbox', id: 'prefs-safe-graphics' });
    parts.safeGraphics.addEventListener('change', () => setSafeGraphics(parts.safeGraphics.checked));
    const safeWords = el(doc, 'span', {}, SAFE_GRAPHICS_LABEL);
    safeWords.append(el(doc, 'small', {}, SAFE_GRAPHICS_HINT));
    safeRow.append(parts.safeGraphics, safeWords);
    parts.safeReload = el(doc, 'p', { class: 'prefs-note prefs-safe-reload', hidden: true });
    const safeReloadBtn = el(doc, 'button', { type: 'button', class: 'prefs-reload-btn' }, SAFE_GRAPHICS_RELOAD_LABEL);
    safeReloadBtn.addEventListener('click', () => reloadWithSafeGraphicsPreference());
    parts.safeReload.append(doc.createTextNode(`${SAFE_GRAPHICS_RELOAD_NOTE} `), safeReloadBtn);
    // #1000 SIMPLE GRAPHICS (2026-12-12): Canvas 2D, no graphics card, matching Modern's Settings (js/simple-graphics.js).
    const simpleRow = el(doc, 'label', { class: 'prefs-choice prefs-simple-graphics', 'data-simple-graphics-control': 'prefs' });
    parts.simpleGraphics = el(doc, 'input', { type: 'checkbox', id: 'prefs-simple-graphics' });
    parts.simpleGraphics.addEventListener('change', () => setSimpleGraphics(parts.simpleGraphics.checked));
    const simpleWords = el(doc, 'span', {}, SIMPLE_GRAPHICS_LABEL);
    simpleWords.append(el(doc, 'small', {}, SIMPLE_GRAPHICS_HINT));
    simpleRow.append(parts.simpleGraphics, simpleWords);
    parts.simpleReload = el(doc, 'p', { class: 'prefs-note prefs-simple-reload', hidden: true });
    const simpleReloadBtn = el(doc, 'button', { type: 'button', class: 'prefs-reload-btn' }, SIMPLE_GRAPHICS_RELOAD_LABEL);
    simpleReloadBtn.addEventListener('click', () => reloadWithRendererPreference());
    parts.simpleReload.append(doc.createTextNode(`${SIMPLE_GRAPHICS_RELOAD_NOTE} `), simpleReloadBtn);
    parts.zoom.addEventListener('input', () => {
      setWorldZoom(clampZoom(Number(parts.zoom.value) / 100, worldZoomMin()));
      sync();
    });
    // NIGHT TINT: the same switch as the Menu's (js/night-tint.js).
    const tintRow = el(doc, 'label', { class: 'prefs-choice prefs-night-tint', 'data-night-tint-control': 'prefs' });
    parts.tint = el(doc, 'input', { type: 'checkbox', id: 'prefs-night-tint' });
    parts.tint.addEventListener('change', () => setNightTint(parts.tint.checked));
    const tintWords = el(doc, 'span', {}, NIGHT_TINT_LABEL);
    tintWords.append(el(doc, 'small', {}, NIGHT_TINT_HINT));
    tintRow.append(parts.tint, tintWords);
    // The sun and moon (ours): the same switch as Settings' (js/sky-orb-setting.js).
    const orbRow = el(doc, 'label', { class: 'prefs-choice prefs-sky-orb', 'data-sky-orb-control': 'prefs' });
    parts.skyOrb = el(doc, 'input', { type: 'checkbox', id: 'prefs-sky-orb' });
    parts.skyOrb.addEventListener('change', () => setSkyOrb(parts.skyOrb.checked));
    const orbWords = el(doc, 'span', {}, SKY_ORB_LABEL);
    orbWords.append(el(doc, 'small', {}, SKY_ORB_HINT));
    orbRow.append(parts.skyOrb, orbWords);
    // MINIMAP (G370): the street map, the same switch as the Menu's and Shift+M.
    const mapRow = el(doc, 'label', { class: 'prefs-choice prefs-street-map', 'data-street-map-control': 'prefs' });
    parts.streetMap = el(doc, 'input', { type: 'checkbox', id: 'prefs-street-map' });
    parts.streetMap.addEventListener('change', () => setStreetMap(parts.streetMap.checked));
    const mapWords = el(doc, 'span', {}, STREET_MAP_LABEL);
    mapWords.append(el(doc, 'small', {}, STREET_MAP_HINT));
    mapRow.append(parts.streetMap, mapWords);
    // #963: need bubbles over the nearest animals and trees without pointing (js/need-bubbles.js).
    const needRow = el(doc, 'label', { class: 'prefs-choice prefs-need-bubbles', 'data-need-bubbles-control': 'prefs' });
    parts.needBubbles = el(doc, 'input', { type: 'checkbox', id: 'prefs-need-bubbles' });
    parts.needBubbles.addEventListener('change', () => setNeedBubbles(parts.needBubbles.checked));
    const needWords = el(doc, 'span', {}, NEED_BUBBLES_LABEL);
    needWords.append(el(doc, 'small', {}, NEED_BUBBLES_HINT));
    needRow.append(parts.needBubbles, needWords);
    // #693: sound while the page is hidden, the same switch as the Sound popover's.
    const bgRow = el(doc, 'label', { class: 'prefs-choice prefs-background-sound', 'data-background-sound-control': 'prefs' });
    parts.background = el(doc, 'input', { type: 'checkbox', id: 'prefs-background-sound' });
    parts.background.addEventListener('change', () => setBackgroundSound(parts.background.checked));
    const bgWords = el(doc, 'span', {}, BACKGROUND_SOUND_LABEL);
    bgWords.append(el(doc, 'small', {}, BACKGROUND_SOUND_HINT));
    bgRow.append(parts.background, bgWords);
    // I1179: a click on the ground walks there.
    const clickWalkRow = el(doc, 'label', { class: 'prefs-choice prefs-zoom-keys-switch prefs-click-walk', 'data-click-walk-control': 'prefs' });
    parts.clickWalk = el(doc, 'input', { type: 'checkbox', id: 'prefs-click-walk' });
    parts.clickWalk.addEventListener('change', () => clickWalk.set(parts.clickWalk.checked));
    const clickWalkWords = el(doc, 'span', {}, CLICK_WALK_LABEL);
    clickWalkWords.append(el(doc, 'small', {}, CLICK_WALK_HINT));
    clickWalkRow.append(parts.clickWalk, clickWalkWords);
    // #1361 Option A: optional Focus follows mouse (Chat <-> Game), off by default.
    const focusFollowsRow = el(doc, 'label', { class: 'prefs-choice prefs-focus-follows-mouse', 'data-focus-follows-mouse-control': 'prefs' });
    parts.focusFollowsMouse = el(doc, 'input', { type: 'checkbox', id: 'prefs-focus-follows-mouse' });
    parts.focusFollowsMouse.addEventListener('change', () => setFocusFollowsMouse(parts.focusFollowsMouse.checked));
    const focusFollowsWords = el(doc, 'span', {}, FOCUS_FOLLOWS_MOUSE_LABEL);
    focusFollowsWords.append(el(doc, 'small', {}, FOCUS_FOLLOWS_MOUSE_HINT));
    focusFollowsRow.append(parts.focusFollowsMouse, focusFollowsWords);
    // Austin 2026-12-31: a race challenge that asks everybody online (js/race-calls.js), only where a server takes them.
    parts.raceCallsRow = el(doc, 'label', { class: 'prefs-choice prefs-race-calls', 'data-race-calls-control': 'prefs' });
    parts.raceCalls = el(doc, 'input', { type: 'checkbox', id: 'prefs-race-calls' });
    parts.raceCalls.addEventListener('change', () => raceCalls.set(parts.raceCalls.checked));
    const raceCallsWords = el(doc, 'span', {}, RACE_CALLS_LABEL);
    raceCallsWords.append(el(doc, 'small', {}, RACE_CALLS_HINT));
    parts.raceCallsRow.append(parts.raceCalls, raceCallsWords);
    const foot = el(doc, 'div', { class: 'prefs-foot' });
    const done = el(doc, 'button', { type: 'button', class: 'prefs-done' }, 'Done');
    foot.append(done);
    win.append(close, title, group, parts.sizeRow, zoomBox, keysRow, clickWalkRow, tintRow, orbRow, mapRow, needRow, bgRow, packBox, routesBox, parts.swearsBox, timeBox, focusFollowsRow, parts.raceCallsRow, liteBox, safeRow, parts.safeReload, simpleRow, parts.simpleReload, foot);
    shade.append(win);
    doc.body.append(shade);
    close.addEventListener('click', () => api.close());
    done.addEventListener('click', () => api.close());
    shade.addEventListener('pointerdown', (e) => { if (e.target === shade) api.close(); });
    // Keys pressed in the window stay in it: the game's movement keys must not fire under it.
    shade.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || (isPreferencesKey(e) && !typingIn(e.target))) {
        e.preventDefault();
        api.close();
      }
    });
    noticeTime.onChange(sync);
    chatSwears.onChange(sync);
    onUiModeChange(sync);
    onZoomChange(sync);
    onNightTintChange(sync);
    onSkyOrbChange(sync);
    onStreetMapChange(sync);
    onNeedBubblesChange(sync);
    onBackgroundSoundChange(sync);
    onZoomKeysChange(sync);
    onFocusFollowsMouseChange(sync);
    clickWalk.onChange(sync);
    onBagPackingChange(sync);
    onRoutePrefChange(sync);
    onLiteGraphicsChange(sync);
    onSafeGraphicsChange(sync);
    onSimpleGraphicsChange(sync);
  };

  const api = {
    isOpen: () => Boolean(shade && !shade.hidden),
    open() {
      if (!shade) build();
      if (!api.isOpen()) returnFocus = doc.activeElement;
      sync();
      shade.hidden = false;
      (parts.radios.find((r) => r.checked) || parts.radios[0]).focus({ preventScroll: true });
    },
    close() {
      if (!api.isOpen()) return;
      shade.hidden = true;
      const back = returnFocus;
      returnFocus = null;
      // The opener after a keyboard open and close, the world after a click (focus-return.js).
      if (back && typeof back.focus === 'function' && back.isConnected) focusBack(back, { doc });
    },
    toggle() {
      if (api.isOpen()) api.close();
      else api.open();
    },
  };
  return api;
}

/**
 * The Menu item, the `,` key and the Classic chrome (game.js calls this once, after installMoreMenu).
 * @param {{ doc?: Document, engine?: object, avatarPortrait?: () => Promise<string|null>, settings?: { open(): void, isOpen(): boolean } }} [o]
 * @returns {{ prefs: ReturnType<typeof createPreferences> }}
 */
export function installInterfaceSettings({ doc = globalThis.document, engine = null, avatarPortrait = null, settings = null } = {}) {
  const prefs = createPreferences(doc);
  const list = doc.getElementById('more-list');
  if (list && !doc.getElementById('interface-btn')) {
    const btn = el(doc, 'button', { id: 'interface-btn', type: 'button', class: 'chrome-btn interface-chrome-btn' });
    const label = () => {
      const { label: text, title } = interfaceMenuLabel(uiState().pref);
      btn.textContent = text;
      btn.title = title;
    };
    label();
    btn.addEventListener('click', () => setUiMode(uiState().pref === CLASSIC ? MODERN : CLASSIC));
    onUiModeChange(label);
    list.append(btn);
  }
  doc.addEventListener('keydown', (e) => {
    if (!isPreferencesKey(e) || e.repeat || typingIn(e.target)) return;
    if (prefs.isOpen() || settings?.isOpen?.()) return; // the window's own handler closes it
    // Not while the loading card or the start card is up.
    if (doc.body?.classList.contains('is-booting')) return;
    const start = doc.getElementById('overlay');
    if (start && !start.classList.contains('hidden')) return;
    e.preventDefault();
    // MENU822: Modern's `,` opens its one Settings window (js/ui/settings-window.js); Classic keeps Preferences.
    if (settings && uiState().mode === MODERN) settings.open();
    else prefs.open();
  });
  const chrome = installClassicChrome({ doc, engine, avatarPortrait });
  return { prefs, chrome };
}
