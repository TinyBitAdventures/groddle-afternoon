/**
 * MENU822 (report #822, Austin 2026-11-29: "I like the redesign"): the Modern skin's one Settings window.
 * It merges the Menu's old Settings group (Zoom, Zoom keys, Night tint, Street map, Bag packing, the
 * phone's Stick follows your thumb, and the Interface switch, now a Modern | Classic choice) with the
 * Preferences window `,` opened (Keep playing sound in the background, the sound levels), in four tabs:
 * Display, Sound, Controls and Account, one short hint line under each control.
 *
 * Every control changes the same setting as before: it is built on the same { get, set, onChange }
 * objects game.js hands the top bar (js/ui/topbar.js installTopBar), the Mute switch and the phone's
 * stick switch press the Menu's own controls, and the Account tab's buttons press the Menu's own rows
 * (the account features' handlers stay one). The Menu's Settings row and `,` open it in Modern; Classic
 * keeps its 2012 Menu and its own Preferences on `,` (js/classic/classic-prefs.js).
 *
 * Built on first open. Keys pressed in it stay in it (the game's movement keys never fire under it);
 * Esc, `,` and Done close it and focus goes back where it was. Its look is style.css's SETTINGS block.
 */
import { SOUND_GROUP_TEXT } from '../sound-groups.js?v=f8ce4774';
import { CLASSIC, MODERN, onUiModeChange, setUiMode, uiState } from '../classic/ui-mode.js?v=22116513';
import { CLASSIC_MIN_W, CLASSIC_MIN_H } from '../classic/classic-layout.js?v=3272ae1f';
import { NEED_BUBBLES_LABEL, needBubbles } from '../need-bubbles.js?v=e593a487';
import { NIGHT_TINT_LABEL } from '../night-tint.js?v=f9f7e5f2';
import { SIDE_PANELS_HINT, SIDE_PANELS_LABEL, sidePanels } from '../side-panels.js?v=dd3595cb';
import { KEEP_AWAKE_LABEL, KEEP_AWAKE_UNSUPPORTED, screenWake } from '../screen-wake.js?v=3fc6397e';
import { SKY_ORB_LABEL, skyOrbSetting } from '../sky-orb-setting.js?v=85bf37d6';
import { NOTICE_TIME_CHOICES, NOTICE_TIME_LABEL, noticeTime } from '../notice-time.js?v=1bc80271';
import { STREET_MAP_LABEL } from './street-minimap.js?v=98065056';
import { LITE_GRAPHICS_CHOICES, LITE_GRAPHICS_LABEL, LITE_GRAPHICS_SHORT_HINT, liteGraphics } from '../lite-memory.js?v=f8e688e4';
import {
  SAFE_GRAPHICS_LABEL,
  SAFE_GRAPHICS_RELOAD_LABEL,
  SAFE_GRAPHICS_RELOAD_NOTE,
  SAFE_GRAPHICS_SHORT_HINT,
  reloadWithSafeGraphicsPreference,
  safeGraphics,
} from '../safe-graphics.js?v=e7912332';
import {
  SIMPLE_GRAPHICS_LABEL,
  SIMPLE_GRAPHICS_RELOAD_LABEL,
  SIMPLE_GRAPHICS_RELOAD_NOTE,
  SIMPLE_GRAPHICS_SHORT_HINT,
  reloadWithRendererPreference,
  simpleGraphics,
} from '../simple-graphics.js?v=e9076e8c';
import { BAG_PACKING_CHOICES, BAG_PACKING_LABEL } from '../bag-packing.js?v=96fcfb56';
import { CHAT_SWEARS_CHOICES, CHAT_SWEARS_FAILED, CHAT_SWEARS_HINT, CHAT_SWEARS_LABEL, CHAT_SWEARS_NOTE, chatSwears } from '../chat-swears.js?v=fd38a349';
import { RACE_CALLS_HINT, RACE_CALLS_LABEL, raceCalls } from '../race-calls.js?v=00d6206a';
import { ROUTE_PREF_CHOICES, ROUTE_PREF_LABEL, routePref } from '../route-pref.js?v=3db01881';
import { BACKGROUND_SOUND_LABEL } from '../background-sound.js?v=f795781f';
import { OTHER_MUSIC_LABEL } from '../other-music.js?v=5758c002';
import { TABLET_CONTROLS_LABEL } from '../touch-controls.js?v=cf6209e4';
import { focusBack } from './focus-return.js?v=da190597';
import { BUTLER_VISITOR_SETTING } from '../butler-im.js?v=10b453f2';
import { APPEAR_OFFLINE_TEXT, appearOfflineSwitch } from '../appear-offline.js?v=0da37e0c';
import { FOCUS_FOLLOWS_MOUSE_LABEL, FOCUS_FOLLOWS_MOUSE_SHORT_HINT, focusFollowsMouse } from './social-drawer.js?v=2e0e65d7';
import { CLICK_WALK_HINT, CLICK_WALK_LABEL, clickWalk } from '../click-walk.js?v=51f8f102';

export const SETTINGS_TITLE = 'Settings';

/** The tabs, in order. Account shows only when the game has account rows (a site account). */
export const SETTINGS_TABS = Object.freeze([
  { id: 'display', label: 'Display' },
  { id: 'sound', label: 'Sound' },
  { id: 'controls', label: 'Controls' },
  { id: 'account', label: 'Account' },
]);

/** One short line under each control (the report: the Menu's long hints made it the tallest part). */
export const SETTINGS_HINTS = Object.freeze({
  interface: 'Classic is the 2012 look.',
  nightTint: 'Darker at dusk and night.',
  skyOrb: 'They cross the sky with the game clock.',
  keepAwake: 'The screen stays on. It always does while meditating.',
  needBubbles: 'What the nearest animals and trees need, without pointing.',
  streetMap: 'A small map in the corner. Shift+M.',
  noticeTime: Object.freeze(Object.fromEntries(NOTICE_TIME_CHOICES.map((c) => [c.value, c.hint]))),
  zoomKeys: 'The - = and 0 keys zoom the world.',
  focusFollowsMouse: FOCUS_FOLLOWS_MOUSE_SHORT_HINT,
  clickWalk: CLICK_WALK_HINT,
  packing: Object.freeze({ tight: 'Empty slots move to the end.', fixed: 'Things stay where you put them, as in 2012.' }),
  routes: Object.freeze({ shortest: 'Takes the subway and the Moshi Moshi doors when quicker.', streets: 'For a stroll: no subway, no Moshi Moshi doors.' }),
  stick: 'Walk from wherever your thumb lands, low on the left.',
  touchControls: 'A stick, Act and Jump. Off is best with a keyboard.',
  background: 'When you switch to another tab or app.',
  otherMusic: "The game's music stays off; its effects still play.",
  mute: 'Every sound in the game, at once.',
  account: 'Write the bio on your profile page here.',
  switchCharacter: 'Saves first.',
  signOut: 'Saves, then back to sign-in.',
  multiplayer: 'A separate character, saved on the site.',
  backup: 'Three slots on your site account.',
  liteGraphics: LITE_GRAPHICS_SHORT_HINT,
  safeGraphics: SAFE_GRAPHICS_SHORT_HINT,
  simpleGraphics: SIMPLE_GRAPHICS_SHORT_HINT,
});

/** PURE: the tabs to show (Account only with something in it). */
export function settingsTabs({ account = false } = {}) {
  return SETTINGS_TABS.filter((t) => t.id !== 'account' || account);
}

/** PURE: the Account tab's rows from the Menu rows that exist ({ id: true } for each present). */
export function accountRows(present = {}) {
  const rows = [];
  if (present['switch-character-btn'] || present['signout-btn']) {
    if (present['account-btn']) rows.push({ title: 'Profile bio, name, email and password', hint: SETTINGS_HINTS.account, press: 'account-btn', button: 'Change', icon: 'account' });
    if (present['switch-character-btn']) rows.push({ title: 'Switch character', hint: SETTINGS_HINTS.switchCharacter, press: 'switch-character-btn', button: 'Switch', icon: 'switch' });
    if (present['signout-btn']) rows.push({ title: 'Sign out', hint: SETTINGS_HINTS.signOut, press: 'signout-btn', button: 'Sign out', icon: 'signout' });
    return rows;
  }
  if (present['multiplayer-btn']) rows.push({ title: 'Play online', hint: SETTINGS_HINTS.multiplayer, press: 'multiplayer-btn', button: 'Multiplayer', icon: 'multiplayer' });
  if (present['account-btn']) rows.push({ title: 'Back up this solo game', hint: SETTINGS_HINTS.backup, press: 'account-btn', button: 'Back up', icon: 'backup' });
  return rows;
}

/** The keydown that opens or closes it: `,` with no Ctrl, Alt or Cmd (classic-prefs.js isPreferencesKey's rule). */
export function isSettingsKey(e) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return false;
  return e.key === ',' || (e.code === 'Comma' && !e.shiftKey);
}

/** Typing in a field keeps its comma. */
const typingIn = (t) => Boolean(t?.matches?.('input[type="text"], input[type="search"], input[type="email"], input[type="password"], input:not([type]), textarea, select, [contenteditable="true"]'));

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** A setting's row: its title, one hint line, its control at the right (or under it, `wide`). */
function settingRow(doc, { title, hint = '', control, wide = false, data = {} }) {
  const row = el(doc, 'div', { class: `set-row${wide ? ' wide' : ''}` });
  Object.assign(row.dataset, data);
  const id = control.id || control.querySelector?.('input, button')?.id || '';
  const name = el(doc, id ? 'label' : 'b', { class: 'set-title', ...(id ? { for: id } : {}) }, title);
  row.append(name);
  if (hint) row.append(el(doc, 'small', { class: 'set-hint' }, hint));
  control.classList.add('set-ctl');
  row.append(control);
  return row;
}

/** A switch (a checkbox that looks like one): { input, draw }. `setting` is { get, set, onChange }. */
function switchInput(doc, id, label, setting) {
  const input = el(doc, 'input', { type: 'checkbox', id, role: 'switch', class: 'set-switch', 'aria-label': label });
  const draw = () => {
    const on = Boolean(setting.get?.());
    input.checked = on;
    input.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  input.addEventListener('change', () => {
    setting.set?.(input.checked);
    draw();
  });
  setting.onChange?.(draw);
  draw();
  return { input, draw };
}

/** A segmented choice: buttons with aria-pressed. `choices` [[value, label]]; returns { box, draw }. */
function segmented(doc, name, choices, { get, set }) {
  const box = el(doc, 'span', { class: 'set-segs', role: 'group', 'aria-label': name });
  const buttons = choices.map(([value, label]) => {
    const b = el(doc, 'button', { type: 'button', 'data-value': value, 'aria-pressed': 'false' }, label);
    b.addEventListener('click', () => {
      set(value);
      draw();
    });
    box.append(b);
    return b;
  });
  const draw = () => {
    const v = get();
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.value === v));
  };
  draw();
  return { box, draw, buttons };
}

/**
 * The Settings window. `opts` (js/ui/topbar.js installTopBar):
 *   zoomRow(): { row, input, draw } the Zoom slider (topbar zoomSlider, id settings-zoom)
 *   nightTint, streetMap, zoomKeys, bagPacking, routes, skyOrb: { get, set, onChange } (routes, skyOrb: their modules' own when not given)
 *   audio: { levels(), setLevel(kind, 0..100), background: { get, set, onChange }, otherMusic: { get, set } }
 *   phone: a phone (no Interface, Street map or Zoom keys; the stick's switch; a bottom sheet)
 *   labels: { zoomKeys } the Zoom keys words (js/world-zoom.js)
 */
export function createSettingsWindow(doc, opts = {}) {
  let shade = null;
  let win = null;
  let returnFocus = null;
  let tab = 'display';
  const draws = [];
  const parts = {};
  const phone = Boolean(opts.phone);

  const present = () => Object.fromEntries(['account-btn', 'switch-character-btn', 'signout-btn', 'multiplayer-btn'].map((id) => [id, Boolean(doc.getElementById(id))]));

  const showTab = (id, { focus = false } = {}) => {
    const tabs = [...parts.tablist.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden);
    if (!tabs.some((t) => t.dataset.settingsTab === id)) id = tabs[0]?.dataset.settingsTab || 'display';
    tab = id;
    for (const t of parts.tablist.querySelectorAll('[role="tab"]')) {
      const on = t.dataset.settingsTab === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus({ preventScroll: true });
    }
    for (const [pid, panel] of Object.entries(parts.panels)) panel.hidden = pid !== id;
    shade.dataset.tabShown = id;
  };

  const drawAccount = () => {
    const rows = accountRows(present());
    const box = parts.panels.account;
    box.replaceChildren();
    // #1761 (I751): "Appear offline" itself, first, not two windows further on. Online only, once connected.
    const presence = opts.presence?.() || globalThis.groddlePresence || null;
    if (rows.length && presence?.change) {
      if (parts.offlineFor !== presence) {
        parts.offlineFor = presence;
        const said = el(doc, 'small', { class: 'set-note', role: 'status', hidden: true });
        const s = appearOfflineSwitch(doc, presence, { id: 'settings-appear-offline', className: 'set-switch', say: (text) => { said.textContent = text; said.hidden = !text; } });
        parts.offline = settingRow(doc, { title: APPEAR_OFFLINE_TEXT.label, hint: APPEAR_OFFLINE_TEXT.short, control: s.input, data: { appearOfflineControl: 'settings' } });
        parts.offline.append(said);
      }
      box.append(parts.offline);
    }
    // #1916 (Austin 2026-12-27): the Butler's messages about visitors, for a player online who has one.
    const visitorIms = opts.visitorIms?.() || globalThis.groddleButlerIm?.visitorIms || null;
    if (rows.length && visitorIms?.owned?.()) {
      if (parts.visitorImsFor !== visitorIms) {
        parts.visitorImsFor = visitorIms;
        parts.visitorSwitch = switchInput(doc, 'settings-butler-visitors', BUTLER_VISITOR_SETTING.label, visitorIms);
        parts.visitorIms = settingRow(doc, { title: BUTLER_VISITOR_SETTING.label, hint: BUTLER_VISITOR_SETTING.hint, control: parts.visitorSwitch.input, data: { butlerVisitorsControl: 'settings' } });
      }
      parts.visitorSwitch.draw();
      box.append(parts.visitorIms);
    }
    for (const r of rows) {
      const b = el(doc, 'button', { type: 'button', class: 'set-link', 'data-press': r.press, id: `settings-${r.press}` });
      b.append(el(doc, 'span', { class: 'set-link-icon', 'data-icon': r.icon, 'aria-hidden': 'true' }), doc.createTextNode(r.button));
      b.addEventListener('click', () => {
        api.close({ restore: false });
        doc.getElementById(r.press)?.click();
      });
      box.append(settingRow(doc, { title: r.title, hint: r.hint, control: b, data: { settingsRow: r.press } }));
    }
    const t = parts.tablist.querySelector('[data-settings-tab="account"]');
    t.hidden = rows.length === 0;
  };

  const sync = () => {
    if (!shade) return;
    for (const d of draws) d();
    drawAccount();
  };

  const buildDisplay = (box) => {
    if (!phone) {
      const s = segmented(doc, 'Interface', [[MODERN, 'Modern'], [CLASSIC, 'Classic']], {
        get: () => uiState().pref,
        set: (v) => {
          setUiMode(v);
          // Classic has its own Preferences window and Menu: this one closes when the skin goes.
          if (uiState().mode !== MODERN) api.close();
        },
      });
      const note = el(doc, 'small', { class: 'set-note', hidden: true }, `Classic shows on windows at least ${CLASSIC_MIN_W} by ${CLASSIC_MIN_H}.`);
      const row = settingRow(doc, { title: 'Interface', hint: SETTINGS_HINTS.interface, control: s.box, data: { interfaceControl: 'settings' } });
      row.append(note);
      draws.push(() => {
        s.draw();
        note.hidden = !uiState().forced;
      });
      box.append(row);
    }
    if (opts.zoomRow) {
      const z = opts.zoomRow();
      draws.push(z.draw);
      box.append(z.row);
      z.row.classList.add('set-row', 'wide', 'set-zoom');
    }
    if (opts.nightTint) {
      const s = switchInput(doc, 'settings-night-tint', NIGHT_TINT_LABEL, opts.nightTint);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: NIGHT_TINT_LABEL, hint: SETTINGS_HINTS.nightTint, control: s.input, data: { nightTintControl: 'settings' } }));
    }
    // #1772 (Austin 2026-12-23): one plain dark beside a narrow street on a wide window (js/side-panels.js).
    if (!phone) {
      const s = switchInput(doc, 'settings-side-panels', SIDE_PANELS_LABEL, opts.sidePanels || sidePanels);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: SIDE_PANELS_LABEL, hint: SIDE_PANELS_HINT, control: s.input, data: { sidePanelsControl: 'settings' } }));
    }
    // The sun and moon (js/sky-orb-setting.js, ours): on by default, off hides them at once.
    {
      const s = switchInput(doc, 'settings-sky-orb', SKY_ORB_LABEL, opts.skyOrb || skyOrbSetting);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: SKY_ORB_LABEL, hint: SETTINGS_HINTS.skyOrb, control: s.input, data: { skyOrbControl: 'settings' } }));
    }
    // #1684 KEEP SCREEN AWAKE (Austin 2026-12-21): the screen wake lock for any play (js/screen-wake.js); a
    // meditation holds it anyway. A browser without the lock shows the row switched off with a note.
    {
      const setting = opts.keepAwake || screenWake;
      const s = switchInput(doc, 'settings-keep-awake', KEEP_AWAKE_LABEL, setting);
      const row = settingRow(doc, { title: KEEP_AWAKE_LABEL, hint: SETTINGS_HINTS.keepAwake, control: s.input, data: { keepAwakeControl: 'settings' } });
      const supported = typeof setting.supported === 'function' ? setting.supported() : true;
      if (!supported) {
        s.input.disabled = true;
        row.append(el(doc, 'small', { class: 'set-note' }, KEEP_AWAKE_UNSUPPORTED));
      }
      draws.push(s.draw);
      box.append(row);
    }
    // #963: the 2011 rule on a computer (a phone already shows them nearby): js/need-bubbles.js.
    if (!phone) {
      const s = switchInput(doc, 'settings-need-bubbles', NEED_BUBBLES_LABEL, opts.needBubbles || needBubbles);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: NEED_BUBBLES_LABEL, hint: SETTINGS_HINTS.needBubbles, control: s.input, data: { needBubblesControl: 'settings' } }));
    }
    if (opts.streetMap && !phone) {
      const s = switchInput(doc, 'settings-street-map', STREET_MAP_LABEL, opts.streetMap);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: STREET_MAP_LABEL, hint: SETTINGS_HINTS.streetMap, control: s.input, data: { streetMapControl: 'settings' } }));
    }
    // I19 (ours, Austin 2026-12-23): Pop-ups stay, how long a notice is up (js/notice-time.js).
    {
      const setting = opts.noticeTime || noticeTime;
      const hint = el(doc, 'small', { class: 'set-hint' });
      const s = segmented(doc, NOTICE_TIME_LABEL, NOTICE_TIME_CHOICES.map((c) => [c.value, c.label]), { get: () => setting.get(), set: (v) => setting.set(v) });
      const row = settingRow(doc, { title: NOTICE_TIME_LABEL, control: s.box, wide: true, data: { noticeTimeControl: 'settings' } });
      row.querySelector('.set-title').after(hint);
      const draw = () => {
        s.draw();
        hint.textContent = SETTINGS_HINTS.noticeTime[setting.get()] || SETTINGS_HINTS.noticeTime.normal;
      };
      setting.onChange?.(draw);
      draws.push(draw);
      draw();
      box.append(row);
    }
    // LITE GRAPHICS (2026-12-06): Off / On / Auto, the phones' lite mode on any device (js/lite-memory.js).
    {
      const setting = opts.liteGraphics || liteGraphics;
      const s = segmented(doc, LITE_GRAPHICS_LABEL, LITE_GRAPHICS_CHOICES.map((c) => [c.value, c.label]), { get: () => setting.get(), set: (v) => setting.set(v) });
      setting.onChange?.(s.draw);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: LITE_GRAPHICS_LABEL, hint: SETTINGS_HINTS.liteGraphics, control: s.box, data: { liteGraphicsControl: 'settings' } }));
    }
    // SAFE GRAPHICS MODE (#1000, 2026-12-10): reversible switch for safe graphics on reload (js/safe-graphics.js).
    {
      const setting = opts.safeGraphics || safeGraphics;
      const s = switchInput(doc, 'settings-safe-graphics', SAFE_GRAPHICS_LABEL, setting);
      const row = settingRow(doc, { title: SAFE_GRAPHICS_LABEL, hint: SETTINGS_HINTS.safeGraphics, control: s.input, data: { safeGraphicsControl: 'settings' } });
      const reloadNote = el(doc, 'small', { class: 'set-note set-reload-note', hidden: true });
      const reloadBtn = el(doc, 'button', { type: 'button', class: 'set-link set-reload-btn' }, SAFE_GRAPHICS_RELOAD_LABEL);
      reloadBtn.addEventListener('click', () => (opts.onSafeReload || reloadWithSafeGraphicsPreference)());
      reloadNote.append(doc.createTextNode(`${SAFE_GRAPHICS_RELOAD_NOTE} `), reloadBtn);
      row.append(reloadNote);
      const draw = () => {
        s.draw();
        const active = doc.querySelector?.('#game-root canvas[role="application"]')?.dataset?.safeGraphics === '1';
        reloadNote.hidden = Boolean(setting.get?.()) === active;
      };
      setting.onChange?.(draw);
      draws.push(draw);
      draw();
      box.append(row);
    }
    // #1000 SIMPLE GRAPHICS (2026-12-12): Canvas 2D, no graphics card, on reload (js/simple-graphics.js); here so a
    // player the lost-graphics card moved to it can turn it off.
    {
      const setting = opts.simpleGraphics || simpleGraphics;
      const s = switchInput(doc, 'settings-simple-graphics', SIMPLE_GRAPHICS_LABEL, setting);
      const row = settingRow(doc, { title: SIMPLE_GRAPHICS_LABEL, hint: SETTINGS_HINTS.simpleGraphics, control: s.input, data: { simpleGraphicsControl: 'settings' } });
      const reloadNote = el(doc, 'small', { class: 'set-note set-reload-note', hidden: true });
      const reloadBtn = el(doc, 'button', { type: 'button', class: 'set-link set-reload-btn' }, SIMPLE_GRAPHICS_RELOAD_LABEL);
      reloadBtn.addEventListener('click', () => (opts.onSimpleReload || reloadWithRendererPreference)());
      reloadNote.append(doc.createTextNode(`${SIMPLE_GRAPHICS_RELOAD_NOTE} `), reloadBtn);
      row.append(reloadNote);
      const draw = () => {
        s.draw();
        const active = doc.querySelector?.('#game-root canvas[role="application"]')?.dataset?.simpleGraphics === '1';
        reloadNote.hidden = Boolean(setting.get?.()) === active;
      };
      setting.onChange?.(draw);
      draws.push(draw);
      draw();
      box.append(row);
    }
  };

  const buildSound = (box) => {
    const audio = opts.audio;
    if (audio?.levels) {
      for (const [kind, title] of [['effects', SOUND_GROUP_TEXT.effects.title], ['interface', SOUND_GROUP_TEXT.interface.title], ['music', SOUND_GROUP_TEXT.music.title]]) {
        const id = `settings-${kind}`;
        const wrap = el(doc, 'span', { class: 'set-range' });
        const input = el(doc, 'input', { type: 'range', id, min: '0', max: '100', step: '5', 'aria-label': title });
        const ends = el(doc, 'span', { class: 'set-ends', 'aria-hidden': 'true' });
        ends.append(el(doc, 'span', {}, 'Off'), el(doc, 'span', {}, 'Full'));
        wrap.append(input, ends);
        const draw = () => {
          const v = Math.round(Number(audio.levels()?.[kind]) || 0);
          if (doc.activeElement !== input) input.value = String(v);
          input.setAttribute('aria-valuetext', `${v}%`);
          if (kind === 'music') input.disabled = Boolean(audio.otherMusic?.get?.());
        };
        input.addEventListener('input', () => audio.setLevel?.(kind, Math.round(Number(input.value) || 0)));
        input.addEventListener('keydown', (e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) e.stopPropagation();
        });
        draws.push(draw);
        draw();
        box.append(settingRow(doc, { title, hint: SOUND_GROUP_TEXT[kind]?.hint, control: wrap, wide: true, data: { soundControl: kind } }));
      }
    }
    // Mute: the Sound popover's own button (its handler and its saved state stay one).
    const muteBtn = doc.getElementById('mute-btn');
    if (muteBtn) {
      const setting = {
        get: () => muteBtn.getAttribute('aria-pressed') === 'true',
        set: (on) => { if ((muteBtn.getAttribute('aria-pressed') === 'true') !== Boolean(on)) muteBtn.click(); },
      };
      const s = switchInput(doc, 'settings-mute', 'Mute everything', setting);
      draws.push(s.draw);
      if (typeof MutationObserver === 'function') new MutationObserver(s.draw).observe(muteBtn, { attributes: true, attributeFilter: ['aria-pressed'] });
      box.append(settingRow(doc, { title: 'Mute everything', hint: SETTINGS_HINTS.mute, control: s.input, data: { soundControl: 'mute' } }));
    }
    if (audio?.background) {
      const s = switchInput(doc, 'settings-background-sound', BACKGROUND_SOUND_LABEL, audio.background);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: BACKGROUND_SOUND_LABEL, hint: SETTINGS_HINTS.background, control: s.input, data: { backgroundSoundControl: 'settings' } }));
    }
    if (audio?.otherMusic && phone) {
      const s = switchInput(doc, 'settings-other-music', OTHER_MUSIC_LABEL, audio.otherMusic);
      s.input.addEventListener('change', sync);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: OTHER_MUSIC_LABEL, hint: SETTINGS_HINTS.otherMusic, control: s.input, data: { otherMusicControl: 'settings' } }));
    }
  };

  const buildControls = (box) => {
    if (opts.zoomKeys && !phone) {
      const label = opts.labels?.zoomKeys || 'Zoom keys';
      // Not settings-zoom-keys: the Zoom slider's key line has that id (topbar.js zoomSlider `${id}-keys`).
      const s = switchInput(doc, 'settings-zoom-keys-switch', label, opts.zoomKeys);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: label, hint: SETTINGS_HINTS.zoomKeys, control: s.input, data: { zoomKeysControl: 'settings' } }));
    }
    // I1179: a click on the ground walks there; a phone's tap always does.
    if (!phone) {
      const s = switchInput(doc, 'settings-click-walk', CLICK_WALK_LABEL, opts.clickWalk || clickWalk);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: CLICK_WALK_LABEL, hint: SETTINGS_HINTS.clickWalk, control: s.input, data: { clickWalkControl: 'settings' } }));
    }
    // #1361 Option A: optional Focus follows mouse (Chat <-> Game), off by default, desktop only.
    if (!phone) {
      const setting = opts.focusFollowsMouse || focusFollowsMouse;
      const s = switchInput(doc, 'settings-focus-follows-mouse', FOCUS_FOLLOWS_MOUSE_LABEL, setting);
      draws.push(s.draw);
      box.append(settingRow(doc, { title: FOCUS_FOLLOWS_MOUSE_LABEL, hint: SETTINGS_HINTS.focusFollowsMouse, control: s.input, data: { focusFollowsMouseControl: 'settings' } }));
    }
    // The touch controls' switches: the Menu's own (js/touch-controls.js keepTouchSwitch), pressed from here. A
    // phone has the stick's; a tablet its On-screen controls too (#1786); a computer has neither, so no row.
    for (const [menuId, key, title, hintText] of [
      ['menu-touch-controls', 'touch-controls', TABLET_CONTROLS_LABEL, SETTINGS_HINTS.touchControls],
      ['menu-float-stick', 'float-stick', 'Stick follows your thumb', SETTINGS_HINTS.stick],
    ]) {
      const menuInput = () => doc.getElementById(menuId);
      const setting = {
        get: () => Boolean(menuInput()?.checked),
        set: (on) => { const i = menuInput(); if (i && i.checked !== Boolean(on)) i.click(); },
      };
      const s = switchInput(doc, `settings-${key}`, title, setting);
      const row = settingRow(doc, { title, hint: hintText, control: s.input, data: { [key === 'float-stick' ? 'floatStickControl' : 'touchControlsControl']: 'settings' } });
      const draw = () => {
        row.hidden = !menuInput();
        s.draw();
      };
      draws.push(draw);
      draw();
      box.append(row);
    }
    if (opts.bagPacking) {
      const choices = BAG_PACKING_CHOICES.map((c) => [c.value, c.label]);
      const hint = el(doc, 'small', { class: 'set-hint' });
      const s = segmented(doc, BAG_PACKING_LABEL, choices, { get: () => opts.bagPacking.get?.(), set: (v) => opts.bagPacking.set?.(v) });
      const row = settingRow(doc, { title: BAG_PACKING_LABEL, control: s.box, data: { bagPackingControl: 'settings' } });
      row.querySelector('.set-title').after(hint);
      const draw = () => {
        s.draw();
        hint.textContent = SETTINGS_HINTS.packing[opts.bagPacking.get?.()] || SETTINGS_HINTS.packing.tight;
      };
      opts.bagPacking.onChange?.(draw);
      for (const b of s.buttons) b.addEventListener('click', draw);
      draws.push(draw);
      draw();
      box.append(row);
    }
    // #1190 (ours, Austin 2026-12-11): Routes, Shortest or Streets only (js/route-pref.js).
    {
      const setting = opts.routes || routePref;
      const hint = el(doc, 'small', { class: 'set-hint' });
      const s = segmented(doc, ROUTE_PREF_LABEL, ROUTE_PREF_CHOICES.map((c) => [c.value, c.label]), { get: () => setting.get(), set: (v) => setting.set(v) });
      const row = settingRow(doc, { title: ROUTE_PREF_LABEL, control: s.box, data: { routePrefControl: 'settings' } });
      row.querySelector('.set-title').after(hint);
      const draw = () => {
        s.draw();
        hint.textContent = SETTINGS_HINTS.routes[setting.get()] || SETTINGS_HINTS.routes.shortest;
      };
      setting.onChange?.(draw);
      for (const b of s.buttons) b.addEventListener('click', draw);
      draws.push(draw);
      draw();
      box.append(row);
    }
    // I922 (Austin 2026-12-30): swear words in chat, Hidden or Shown (js/chat-swears.js), only where a server has it.
    {
      const setting = opts.chatSwears || chatSwears;
      const hint = el(doc, 'small', { class: 'set-hint', role: 'status' });
      let failed = false;
      const s = segmented(doc, CHAT_SWEARS_LABEL, CHAT_SWEARS_CHOICES.map((c) => [c.value, c.label]), {
        get: () => setting.get(),
        set: async (v) => {
          failed = !(await setting.set(v));
          draw();
        },
      });
      const row = settingRow(doc, { title: CHAT_SWEARS_LABEL, control: s.box, data: { chatSwearsControl: 'settings' } });
      row.querySelector('.set-title').after(hint);
      const draw = () => {
        row.hidden = !setting.offered();
        s.draw();
        hint.textContent = failed ? CHAT_SWEARS_FAILED : `${CHAT_SWEARS_HINT} ${CHAT_SWEARS_NOTE}`;
      };
      setting.onChange?.(() => { failed = false; draw(); });
      draws.push(() => { failed = false; draw(); });
      draw();
      box.append(row);
    }
    // Austin 2026-12-31: a race challenge that asks everybody online (js/race-calls.js), only where a server takes them.
    {
      const setting = opts.raceCalls || raceCalls;
      const s = switchInput(doc, 'settings-race-calls', RACE_CALLS_LABEL, setting);
      const row = settingRow(doc, { title: RACE_CALLS_LABEL, hint: RACE_CALLS_HINT, control: s.input, data: { raceCallsControl: 'settings' } });
      const draw = () => {
        row.hidden = !setting.offered();
        s.draw();
      };
      draws.push(draw);
      draw();
      box.append(row);
    }
  };

  const build = () => {
    shade = el(doc, 'div', { id: 'settings-shade', class: 'settings-shade', hidden: true });
    // A phone's sheet has a grab handle: one more grid row (style.css), or the tabs get the body's 1fr and shrink away.
    win = el(doc, 'section', { id: 'settings-window', class: `settings-window${phone ? ' has-handle' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'settings-title' });
    if (phone) win.append(el(doc, 'div', { class: 'settings-handle', 'aria-hidden': 'true' }));
    const head = el(doc, 'div', { class: 'settings-head' });
    head.append(el(doc, 'span', { class: 'settings-icon', 'aria-hidden': 'true' }), el(doc, 'h2', { id: 'settings-title' }, SETTINGS_TITLE));
    if (!phone) head.append(el(doc, 'span', { class: 'kcap', 'aria-hidden': 'true' }, ','));
    const close = el(doc, 'button', { type: 'button', class: 'settings-close', 'aria-label': 'Close' }, '×');
    head.append(close);
    parts.tablist = el(doc, 'div', { class: 'settings-tabs', role: 'tablist', 'aria-label': SETTINGS_TITLE });
    const body = el(doc, 'div', { class: 'settings-body' });
    parts.panels = {};
    for (const t of SETTINGS_TABS) {
      const b = el(doc, 'button', { type: 'button', role: 'tab', id: `settings-tab-${t.id}`, 'data-settings-tab': t.id, 'aria-controls': `settings-panel-${t.id}`, 'aria-selected': 'false' }, t.label);
      b.addEventListener('click', () => showTab(t.id, { focus: true }));
      parts.tablist.append(b);
      const panel = el(doc, 'div', { class: 'settings-panel', role: 'tabpanel', id: `settings-panel-${t.id}`, 'aria-labelledby': `settings-tab-${t.id}`, 'data-settings-panel': t.id, hidden: true });
      parts.panels[t.id] = panel;
      body.append(panel);
    }
    parts.tablist.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const tabs = [...parts.tablist.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden);
      const i = tabs.findIndex((t) => t.dataset.settingsTab === tab);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      showTab(tabs[next].dataset.settingsTab, { focus: true });
    });
    buildDisplay(parts.panels.display);
    buildSound(parts.panels.sound);
    buildControls(parts.panels.controls);
    const foot = el(doc, 'div', { class: 'settings-foot' });
    const done = el(doc, 'button', { type: 'button', class: 'settings-done' }, 'Done');
    foot.append(el(doc, 'span', {}, 'Changes apply at once.'), done);
    win.append(head, parts.tablist, body, foot);
    shade.append(win);
    doc.body.append(shade);
    close.addEventListener('click', () => api.close());
    done.addEventListener('click', () => api.close());
    shade.addEventListener('pointerdown', (e) => { if (e.target === shade) api.close(); });
    // Keys pressed in the window stay in it: the game's movement keys must not fire under it.
    shade.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || (isSettingsKey(e) && !typingIn(e.target))) {
        e.preventDefault();
        api.close();
      }
    });
    onUiModeChange(() => {
      if (uiState().mode !== MODERN) api.close();
      else sync();
    });
  };

  const api = {
    isOpen: () => Boolean(shade && !shade.hidden),
    /** Open on a tab ('display', 'sound', 'controls', 'account'), or the last one shown. */
    open(which = null) {
      if (!shade) build();
      if (!api.isOpen()) returnFocus = doc.activeElement;
      sync();
      shade.hidden = false;
      showTab(which || tab, { focus: true });
    },
    close({ restore = true } = {}) {
      if (!api.isOpen()) return;
      shade.hidden = true;
      const back = returnFocus;
      returnFocus = null;
      // The opener after a keyboard open and close, the world after a click (focus-return.js).
      if (restore && back && typeof back.focus === 'function' && back.isConnected) focusBack(back, { doc });
    },
    toggle(which = null) {
      if (api.isOpen()) api.close();
      else api.open(which);
    },
    tab: () => tab,
  };
  return api;
}
