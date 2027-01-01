/**
 * The Classic top bar (classic-spec spec §2-§6): the 2012 "ear" in the viewport's top-left corner
 * with the mood face, the energy arc, the iMG cloud button and its count; the currants in the
 * viewport's bottom-left corner; the street as "Current location" at the viewport's top right; and
 * the header cluster over the chat column (the game's buttons, help, volume, the date and time).
 *
 * Everything is the modern top bar's own elements (js/ui/topbar.js) moved and painted by
 * css/classic.css, so every id, slug target (#bar-energy, #bar-mood, #stat-img, #stat-currants),
 * click and key keeps working. This module only adds what the 2012 chrome draws that the modern
 * bar has no element for, all hidden under Modern:
 * - the energy arc SVG inside .meta-pill.energy (EnergyBar.as 18-156), filled to the energy share
 *   and coloured from the 11-stop ramp (energy_mood_gradient.png), read from the ring the game
 *   already fills (#bar-energy's stroke-dasharray), so no new game hook;
 * - the mood face's state (PlayerFaceUI.as 37-45, 232-252: 90, 80, 70 and 20%) from #bar-mood;
 * - the mood percent and the exact numbers the face gives way to (PlayerFaceUI.as 228-290), and the
 *   face's expression for each mood (js/mood-face.js, I1085);
 * - the "{cur}/{max} Energy" line from the ring's own tooltip, its number counting (js/stat-roll.js, I1084);
 * - the three-line date block (DateTimeUI.as 49-74) from #dametime-clock;
 * - the help button (GameHeaderUI.as 72-82: it shows the hotkey sheet);
 * - the volume icon's frame (AudioControl.as 214-229) from the Sound sliders and mute;
 * - the day's quoins as a row in the player menu (open question 9);
 * - the face's avatar, and the player's name over it online.
 */
import { uiState, onUiModeChange } from './ui-mode.js?v=22116513';
import { classicArtUrl } from './classic-art.js?v=37201593';
import { musicBusGain } from '../music-scale.js?v=b5851b1e';
import { rollNumber } from '../stat-roll.js?v=6efb69a0';
import { BURST_EVENT } from '../stat-burst.js?v=04a59511';
import { moodPercent } from '../vitals.js?v=5f95ff2b';
import { afterStreetCard } from '../screen-fx.js?v=a6840320';
import { moodFaceUrl } from '../mood-face.js?v=648fe2d5';

/** PURE: a ring's share 0..1 from its stroke-dasharray ("63.5 100"). */
export function shareFromDash(dash) {
  const n = parseFloat(String(dash || '').trim().split(/[\s,]+/)[0]);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : 0;
}

/** PURE: the energy ramp stop 0..10 (energy_mood_gradient.png sampled at floor(pct * 200)). */
export function rampStop(share) {
  return Math.max(0, Math.min(10, Math.floor(Number(share) * 10.9999)));
}

/** PURE: the face's mood state (PlayerFaceUI.as 232-252, tested in order). */
export function moodState(share) {
  const s = Number(share) || 0;
  if (s >= 0.9) return 'sun';
  if (s >= 0.8) return 'glow';
  if (s >= 0.7) return 'fair';
  if (s >= 0.2) return 'meh';
  return 'low';
}

/**
 * PURE: the volume icon's frame (AudioControl.as 214-229): 0 loud .. 3 silent, by the louder channel. Music's
 * slider goes past the game's own mix (js/music-scale.js); the icon is full from that mix up.
 */
export function volumeFrame(effects, music, muted) {
  if (muted) return 3;
  const v = Math.max(Number(effects) || 0, 100 * musicBusGain(Number(music) || 0));
  if (v >= 65) return 0;
  if (v >= 33) return 1;
  if (v > 0) return 2;
  return 3;
}

/** PURE: the date block's three lines from the clock's aria-label ("12:30 PM, Twoday, the 28th of Primuary, year 3"). */
export function dateLines(label, fallbackTime = '') {
  const m = /^\s*(\d{1,2}:\d{2})\s*(AM|PM),\s*([^,]+),\s*the\s+([^,]+?)(?:,\s*year\s+\d+)?\s*$/i.exec(String(label || ''));
  if (!m) return { day: '', time: String(fallbackTime || '').toLowerCase(), date: '' };
  return { day: m[3].trim(), time: `${m[1]} ${m[2].toLowerCase()}`, date: m[4].trim() };
}

/**
 * PURE: the iMG count as the 2012 client wrote it, with commas (PlayerInfoUI.as 767-779,
 * StringUtil.formatNumberWithCommas): "2263" -> "2,263". Idempotent ("2,263" stays); anything
 * that is not a whole number passes through.
 */
export function imgCountText(value) {
  const s = String(value ?? '').trim();
  const digits = s.replace(/,/g, '');
  if (!/^-?\d+$/.test(digits)) return s;
  const neg = digits.startsWith('-');
  const body = (neg ? digits.slice(1) : digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${body}`;
}

/**
 * PURE: what #stat-img shows: the count with commas (report #208), in both skins since #878 (one iMG
 * format: the Upgrade window and the Imagination menu read 5,000, and so does the game's own count).
 * A shortened count (1.3K) passes through.
 */
export function imgStatShown(text) {
  return imgCountText(String(text ?? ''));
}

/** PURE: where the buff strip's left starts, in px from its stage: the energy line's right edge (report #286). */
export function buffsLeftPx(lineRight, hostLeft) {
  const x = Math.round((Number(lineRight) || 0) - (Number(hostLeft) || 0));
  return `${Math.max(0, x)}px`;
}

/** How long the face gives way to the mood's numbers after a change or an arrival (PlayerFaceUI.as 288-290). */
export const MOOD_REVEAL_MS = 3000;

/** PURE: [80, 100] from a ring's numbers ("80/100", commas or not), or null. */
export function ratioOf(text) {
  const m = /^(\d[\d,]*)\/(\d[\d,]*)$/.exec(String(text || ''));
  return m ? [Number(m[1].replace(/,/g, '')), Number(m[2].replace(/,/g, ''))] : null;
}

/** PURE: "80/100" from the energy ring's tooltip ("Energy 80/100"); the mood ring's reads the same way. */
export function energyText(tip) {
  const m = /(\d[\d,]*)\s*\/\s*(\d[\d,]*)/.exec(String(tip || ''));
  return m ? `${m[1]}/${m[2]}` : '';
}

// The arc (EnergyBar.as 48-156, classic-spec §2): the foot, the 13 px band and the top cap, 77 x 64.
const ARC_SHAPE = 'M0,64 Q0,57.5 15,51 Q62,51 64,6 L64,5 Q64,0 69,0 L72,0 Q77,0 77,5 L77,6 Q73,62 15,64 Z';
const ARC_LINE = 'M0,62 L15,57.5 Q67.5,56.5 70.5,6 L70.5,0';

function svgArc(doc) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'classic-arc');
  svg.setAttribute('viewBox', '0 0 77 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<defs><clipPath id="classic-arc-clip"><path d="${ARC_SHAPE}"/></clipPath></defs>`
    + `<path class="classic-arc-track" d="${ARC_SHAPE}"/>`
    + `<path class="classic-arc-fill" d="${ARC_LINE}" pathLength="100" clip-path="url(#classic-arc-clip)" stroke-dasharray="0 100"/>`
    + `<path class="classic-arc-shine" d="M15,52 Q62.5,52 64.5,6"/>`;
  return svg;
}

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** PURE: the name over the face, at most 11 characters (PlayerInfoUI.as 672-694), or '' (solo has none). */
export function faceName(name, max = 11) {
  const n = String(name || '').trim();
  if (!n) return '';
  return [...n].length > max ? `${[...n].slice(0, max - 1).join('')}…` : n;
}

export function installClassicTopbar({ doc = globalThis.document, win = globalThis, avatarPortrait = null } = {}) {
  const energyBtn = doc.querySelector('.top-bar .meta-pill.energy');
  const moodBtn = doc.querySelector('.top-bar .meta-pill.mood');
  const actions = doc.querySelector('.top-bar .hud-actions');
  const added = [];

  // The arc and the energy line, inside the energy ring button.
  let arc = null;
  let energyLine = null;
  if (energyBtn) {
    arc = svgArc(doc);
    energyLine = el(doc, 'span', { class: 'classic-energy-text', 'aria-hidden': 'true' });
    energyLine.append(el(doc, 'span', { class: 'classic-energy-now' }), doc.createTextNode(''));
    energyBtn.append(arc, energyLine);
    added.push(arc, energyLine);
  }

  // The mood's percent over its exact numbers, where the face was (I1085).
  let moodLine = null;
  if (moodBtn) {
    moodLine = el(doc, 'span', { class: 'classic-mood-text', 'aria-hidden': 'true' });
    moodLine.append(el(doc, 'b', { class: 'classic-mood-pct' }), el(doc, 'span', { class: 'classic-mood-ratio' }));
    moodBtn.append(moodLine);
    added.push(moodLine);
  }
  let faceUrl = '';
  let faceAsk = 0;
  let moodShown = '';
  let revealTimer = null;
  let revealedMood = '';
  let revealedAt = 0;
  const endReveal = () => {
    win.clearTimeout(revealTimer);
    revealTimer = null;
    if (moodBtn) delete moodBtn.dataset.classicReveal;
  };
  /** The face gives way to the numbers for 3 s, then comes back (PlayerFaceUI.as 285-290). */
  function revealMood(wait = 0) {
    if (!moodBtn) return;
    win.clearTimeout(revealTimer);
    revealTimer = win.setTimeout(() => {
      if (!classic()) return;
      revealedMood = moodShown;
      revealedAt = Date.now();
      moodBtn.dataset.classicReveal = '';
      revealTimer = win.setTimeout(endReveal, MOOD_REVEAL_MS);
    }, wait);
  }
  // The white circle with the amount pops on the face (I1083): the numbers make way for it and follow
  // it, unless the new ones had been up already (the amount flew there from a speech bubble).
  moodBtn?.addEventListener(BURST_EVENT, (e) => {
    const seen = revealedMood === moodShown && Date.now() - revealedAt > 1000;
    endReveal();
    if (!seen) revealMood(e.detail.ms);
  });
  // Pointing at it and away again brings the face back at once (onRollOut 368-374).
  moodBtn?.addEventListener('pointerleave', endReveal);

  // The date block and the help button, in the header cluster before the sound button.
  const date = el(doc, 'div', { id: 'classic-date', class: 'classic-date', 'aria-hidden': 'true' });
  date.append(el(doc, 'span', { class: 'classic-date-day' }), el(doc, 'span', { class: 'classic-date-time' }), el(doc, 'span', { class: 'classic-date-date' }));
  const help = el(doc, 'button', { id: 'classic-help-btn', type: 'button', class: 'chrome-btn classic-help-btn', 'aria-label': 'Need help? The hotkeys', 'data-tip': 'Need help?', 'data-sub': 'The hotkeys (hold ?)' });
  help.append(el(doc, 'img', { src: classicArtUrl('help_icon'), alt: '', width: '20', height: '21' }));
  if (actions) {
    const sound = doc.getElementById('sound-btn');
    actions.insertBefore(help, sound || null);
    actions.append(date);
  }
  added.push(date, help);

  // Help: the hold-? sheet (the game shows it on a ? keydown and hides it on the keyup).
  let sheetUp = false;
  const hideSheet = () => {
    if (!sheetUp) return;
    sheetUp = false;
    win.dispatchEvent(new win.KeyboardEvent('keyup', { key: '?', code: 'Slash', shiftKey: true, bubbles: true }));
  };
  help.addEventListener('click', (e) => {
    e.stopPropagation();
    if (sheetUp) return hideSheet();
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '?', code: 'Slash', shiftKey: true, bubbles: true }));
    sheetUp = Boolean(doc.getElementById('hotkeys-shade') && !doc.getElementById('hotkeys-shade').hidden);
  });
  doc.addEventListener('pointerdown', (e) => { if (sheetUp && !help.contains(e.target)) hideSheet(); }, true);
  doc.addEventListener('keydown', () => hideSheet(), true);

  // Current location: a click opens the Map (CurrentLocationUI.as 129-141 toggled the hub map).
  // js/ui/topbar.js installLocationLink wires it for both skins (ticket 60): in Classic the whole block.

  // The date block: a click opens the clock's dialog (DateTimeUI.as 71-74: DateTimeDialog, the hi
  // sign board), where the clock has one (multiplayer, hi-signs-feature bindClock), or solo the
  // Calendar the clock opens there (G800, calendar-feature bindClock).
  const clockOpens = (clock) => clock?.dataset.hiBoard !== undefined || clock?.dataset.calendar !== undefined;
  date.addEventListener('click', () => {
    const clock = doc.getElementById('dametime-clock');
    if (classic() && clockOpens(clock)) clock.click();
  });
  date.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    date.click();
  });

  const classic = () => uiState().mode === 'classic';

  // These draw their own hover in Classic (the mood share, the energy line, the study card), so the
  // bar's tooltip (js/ui/topbar.js) shows for them in Modern only.
  for (const n of [moodBtn, energyBtn, doc.getElementById('study-chip')]) if (n) n.dataset.tipOnly = 'modern';

  // The iMG count with commas (report #208; both skins since #878, the game writes them too).
  const imgStat = doc.getElementById('stat-img');
  function syncImg() {
    if (!imgStat) return;
    const want = imgStatShown(imgStat.textContent, classic());
    if (want !== imgStat.textContent) imgStat.textContent = want;
  }

  function syncVitals() {
    if (!classic()) return;
    const e = shareFromDash(doc.getElementById('bar-energy')?.getAttribute('stroke-dasharray'));
    if (arc) {
      arc.querySelector('.classic-arc-fill').setAttribute('stroke-dasharray', `${(e * 100).toFixed(1)} 100`);
      const stop = String(rampStop(e));
      if (energyBtn.dataset.classicRamp !== stop) energyBtn.dataset.classicRamp = stop;
    }
    if (energyLine) {
      const t = energyText(energyBtn.dataset.tip || energyBtn.getAttribute('aria-label'));
      if (energyLine.textContent !== t) {
        const cut = t.indexOf('/');
        energyLine.firstChild.textContent = t.slice(0, Math.max(0, cut));
        energyLine.lastChild.textContent = t.slice(Math.max(0, cut));
      }
      const now = ratioOf(t);
      // Counts as the ring's number is written (no commas), and the line lights up (I1084).
      if (now) rollNumber(energyLine.firstChild, now[0], { lit: energyLine });
    }
    if (moodBtn) {
      const m = shareFromDash(doc.getElementById('bar-mood')?.getAttribute('stroke-dasharray'));
      const state = moodState(m);
      if (moodBtn.dataset.classicMood !== state) {
        moodBtn.dataset.classicMood = state;
        syncFace();
      }
      const t = energyText(moodBtn.dataset.tip || moodBtn.getAttribute('aria-label'));
      const pair = ratioOf(t);
      if (pair && t !== moodShown) {
        moodShown = t;
        const [pct, ratio] = moodLine.children;
        pct.replaceChildren(String(moodPercent(...pair) ?? 0), el(doc, 'small', {}, '%'));
        ratio.textContent = t;
        // A few hundred over a few hundred has to fit the circle; thousands take the smaller size.
        moodLine.toggleAttribute('data-long', t.length > 9);
        // A moment for the circle to come first.
        revealMood(200);
      }
    }
  }

  function syncDate() {
    if (!classic()) return;
    const clock = doc.getElementById('dametime-clock');
    // The board's clock is a button (or solo the Calendar's); without one the block is only words.
    const board = clockOpens(clock);
    if ((date.dataset.hiBoard !== undefined) !== board) {
      if (board) {
        date.dataset.hiBoard = '';
        date.setAttribute('role', 'button');
        date.setAttribute('tabindex', '0');
        date.removeAttribute('aria-hidden');
        const tip = clock.dataset.hiBoard !== undefined ? 'Daily limits and things' : 'Calendar';
        date.setAttribute('aria-label', clock.getAttribute('title') || tip);
        date.dataset.tip = tip;
      } else {
        delete date.dataset.hiBoard;
        delete date.dataset.tip;
        date.removeAttribute('role');
        date.removeAttribute('tabindex');
        date.removeAttribute('aria-label');
        date.setAttribute('aria-hidden', 'true');
      }
    }
    const lines = dateLines(clock?.getAttribute('aria-label'), clock?.textContent);
    const [day, time, when] = date.children;
    if (day.textContent !== lines.day) day.textContent = lines.day;
    if (time.textContent !== lines.time) time.textContent = lines.time;
    if (when.textContent !== lines.date) when.textContent = lines.date;
  }

  function syncVolume() {
    const btn = doc.getElementById('sound-btn');
    if (!btn || !classic()) return;
    const f = String(volumeFrame(doc.getElementById('sfx-volume')?.value, doc.getElementById('music-volume')?.value, btn.dataset.muted === 'true'));
    if (btn.dataset.classicVolume !== f) btn.dataset.classicVolume = f;
  }

  function syncQuoins() {
    const menu = doc.getElementById('player-menu');
    const stats = menu?.querySelector('.pm-stats');
    if (!stats || !classic() || stats.querySelector('[data-classic-quoins]')) return;
    const q = doc.querySelector('#quoin-stat strong')?.textContent?.trim();
    if (!q) return;
    const dt = el(doc, 'dt', { 'data-classic-quoins': '' }, 'Quoins today');
    const dd = el(doc, 'dd', { 'data-classic-quoins': '' });
    dd.append(el(doc, 'b', {}, q));
    stats.append(dt, dd);
  }

  // Report #286: the buff chips (#buff-strip, game.js renderBuffStrip) sat over the energy arc. The
  // client lined them up right of the energy line, "see how fat that energy read out is"
  // (BuffViewManager.as refresh 116-119: x = PlayerInfoUI energy_w + BuffUI.RADIUS + 10; y 20 under
  // the header). The strip's left follows the line's right edge (css/classic.css, lane rep13).
  const strip = doc.getElementById('buff-strip');
  function placeBuffs() {
    if (!strip || !energyLine) return;
    if (!classic()) {
      strip.style.removeProperty('--classic-buffs-x');
      return;
    }
    const host = strip.offsetParent || strip.parentElement;
    const line = energyLine.getBoundingClientRect();
    if (!host || !line.width) return;
    const x = buffsLeftPx(line.right, host.getBoundingClientRect().left);
    if (strip.style.getPropertyValue('--classic-buffs-x') !== x) strip.style.setProperty('--classic-buffs-x', x);
  }

  const sync = () => { syncVitals(); syncDate(); syncVolume(); syncImg(); placeBuffs(); };

  if (typeof win.MutationObserver === 'function') {
    const mo = new win.MutationObserver(sync);
    for (const id of ['bar-energy', 'bar-mood', 'dametime-clock', 'sound-btn']) {
      const n = doc.getElementById(id);
      if (n) mo.observe(n, { attributes: true, characterData: true, childList: true, subtree: true });
    }
    for (const n of [energyBtn, moodBtn]) if (n) mo.observe(n, { attributes: true, attributeFilter: ['data-tip', 'aria-label'] });
    // I1085: a new street shows the mood too, once its loading card has gone (YouDisplayManager.as moveMoveEnded 852-866).
    const street = doc.getElementById('street-name');
    let at = street?.dataset.tsid || '';
    if (street) {
      new win.MutationObserver(() => {
        const here = street.dataset.tsid || '';
        if (here === at) return;
        at = here;
        afterStreetCard().then(() => { if (at === here) revealMood(); });
      }).observe(street, { attributes: true, attributeFilter: ['data-tsid'] });
    }
    // The game writes the count (game.js stat-img); the commas go in before the frame paints.
    if (imgStat) new win.MutationObserver(syncImg).observe(imgStat, { characterData: true, childList: true, subtree: true });
    const menu = doc.getElementById('player-menu');
    if (menu) new win.MutationObserver(syncQuoins).observe(menu, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }
  for (const id of ['sfx-volume', 'music-volume']) doc.getElementById(id)?.addEventListener('input', syncVolume);
  // The line grows with the count and the scale (u), and the stage moves with the window.
  if (energyLine && typeof win.ResizeObserver === 'function') new win.ResizeObserver(placeBuffs).observe(energyLine);
  win.addEventListener?.('resize', placeBuffs);
  if (strip && typeof win.MutationObserver === 'function') new win.MutationObserver(placeBuffs).observe(strip, { attributes: true, attributeFilter: ['hidden'] });

  // The face: your avatar (game.js ownerPortraitUrl, the still the home card draws), the head in the
  // circle as PlayerFaceUI drew it (the avatar at .8, masked to the circle), with the mood's own
  // expression (js/mood-face.js, I1085). Redrawn when the look changes (the Look builder closing), at
  // a new mood band and now and then; each picture is kept by look and band.
  async function syncFace() {
    if (!moodBtn || !classic() || typeof avatarPortrait !== 'function') return;
    faceAsk += 1;
    const ask = faceAsk;
    let url = '';
    try { url = (await moodFaceUrl(moodBtn.dataset.classicMood, doc)) || ''; } catch { url = ''; }
    try { url ||= (await avatarPortrait()) || ''; } catch { url = ''; }
    // Mood moved on while this one was painted: the later ask draws it.
    if (ask !== faceAsk || url === faceUrl) return;
    faceUrl = url;
    if (url) {
      moodBtn.style.setProperty('--classic-face', `url("${url}")`);
      moodBtn.dataset.classicFace = 'avatar';
    } else {
      moodBtn.style.removeProperty('--classic-face');
      delete moodBtn.dataset.classicFace;
    }
  }
  // The name over the face online; the level solo (no player name there).
  function syncName() {
    const btn = doc.getElementById('player-menu-btn');
    if (!btn) return;
    const name = classic() ? faceName(globalThis.GRODDLE_MP_BOOT?.player?.name) : '';
    if (name) btn.dataset.classicName = name;
    else delete btn.dataset.classicName;
  }
  const avatarPanel = doc.getElementById('avatar-panel');
  if (avatarPanel && typeof win.MutationObserver === 'function') {
    new win.MutationObserver(() => { if (avatarPanel.hidden) syncFace(); }).observe(avatarPanel, { attributes: true, attributeFilter: ['hidden'] });
  }
  win.setInterval?.(syncFace, 20000);

  const show = (state) => {
    const on = state.mode === 'classic';
    // Inline display, not [hidden]: an SVG has no hidden property, and Modern has no rule for these.
    for (const n of added) n.style.display = on ? '' : 'none';
    syncName();
    syncImg();
    if (on) {
      sync();
      syncFace();
    }
  };
  onUiModeChange(show);
  show(uiState());
  return { sync };
}
