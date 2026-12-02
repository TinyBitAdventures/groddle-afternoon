/**
 * The Classic imagination hub on X (classic-spec spec §9; ImgMenuView.as, ImgMenuElement.as; Austin
 * 2026-10-30: in Classic X opens the hub, as the original did, and U keeps Upgrades). Modern's X is
 * left exactly as it is (imagination-feature.js).
 *
 * A full-viewport overlay with the radial vignette and the seven clouds (imagination_clouds.swf,
 * public/assets/classic/; the skill book, quest book and upgrade cards on the first three), each routed to what the remake already has:
 *   Skills (S), Quests (Q or L), Upgrades (U): the Skills panel, the Quest Log, the upgrade cards;
 *   Your looks (Y): the Look builder (no outfit history exists); Teleport (T): the saved teleport
 *   points (Shift+T); Go home (H): straight home (#853: engine.homeTravel('teleport'), the Home window's
 *   own Teleport home with its rules and messages, as ImgMenuView.as onHomeClick sent /home; before you
 *   have a home street, or with your house and an apartment, the Home window's places picker); Shift+H: the Home window; Back to world (B): closes the hub. GATESIGN: at home the
 *   home cloud reads Back to world and takes you back to the street you came from (ImgMenuHome.as
 *   onHomeClick /leave), its tip that street and hub; on a visit to another player's home the
 *   world cloud takes you back (ImgMenuBackToWorld.as /leave). Both ask engine.homeWayOut().
 * Arrows cycle the clouds, Enter picks, X and Esc close. The iMG button in the ear opens it too.
 *
 * Pictures in the clouds, as the client's (ImgMenuElement.as 119-127, 204-242: an image masked by a
 * second cloud of the same shape): Your looks shows your avatar (game.js ownerPortraitUrl, the same
 * still the home card uses), Teleport the familiar's teleport art, Go home your home street and Back
 * to world the street you are on, both from the game's own view snapshot (engine.snapshotView). The
 * home street is captured while you are on it and kept on this device; until the first visit the
 * cloud stays bare. At home the home cloud reads "Back to world" and the world cloud dims and reads "Go home", as
 * ImgMenuHome / ImgMenuBackToWorld did. The Skills cloud carries up to five skills you could learn
 * and "N available" under it (ImgMenuSkills.as 109-160; classic-skills.js skillsCloud).
 * Opening fades the hub in over .4 s and each cloud in .2 s, .1 s apart, each with its CLOUD1-7
 * sound, after IMAGINATION_OPEN; closing plays IMAGINATION_CLOSE (ImgMenuView.as 151-300).
 *
 * The key listener is registered when this module loads (before the features' own listeners, which
 * come with the game's init), so under Classic it takes X first. It never takes X while typing, while
 * the loading or start card is up, or while the upgrade cards are open (X closes those, as before).
 */
import { uiState, onUiModeChange, readUiCache, writeUiCache } from './ui-mode.js?v=327b9cf8';
import { classicArtUrl } from './classic-art.js?v=37201593';
import { focusBack } from '../ui/focus-return.js?v=da190597';
import { skillsCloud, skillIconUrl, CLOUD_ICONS_ROW } from './classic-skills.js?v=02c3ecd3';

/** The clouds, in the client's two rows (ImgMenuView.as 343-415). */
export const HUB_CLOUDS = Object.freeze([
  { id: 'skills', title: 'Skills', art: 'cloud_skills', icon: 'skill_book_small', keys: ['s'], row: 1 },
  { id: 'quests', title: 'Quests', art: 'cloud_quests', icon: 'quest_book', keys: ['q', 'l'], row: 1 },
  { id: 'upgrades', title: 'Upgrades', art: 'cloud_upgrades', icon: 'upgrade_icon', keys: ['u'], row: 1 },
  { id: 'looks', title: 'Your looks', art: 'cloud_keys', keys: ['y'], row: 2 },
  { id: 'teleport', title: 'Teleport', art: 'cloud_keys', icon: 'familiar_dialog_teleport', keys: ['t'], row: 2 },
  { id: 'home', title: 'Go home', art: 'cloud_home', keys: ['h'], row: 2 },
  { id: 'back', title: 'Back to world', art: 'cloud_back_to_world', keys: ['b'], row: 2 },
]);

/** The cloud shapes' size (imagination_clouds.swf), for the pictures cut to them. */
export const CLOUD_SIZE = Object.freeze({ cloud_home: [207, 80.3], cloud_back_to_world: [148.1, 54.75], cloud_keys: [49.7, 44.3] });

/** PURE: where a snapshot w x h goes in a box bw x bh: cover, centred across, 70% of the spare height down (the ground). */
export function coverRect(w, h, bw, bh) {
  const s = Math.max(bw / w, bh / h);
  const dw = w * s;
  const dh = h * s;
  return { x: (bw - dw) / 2, y: (bh - dh) * 0.7, w: dw, h: dh };
}

/** PURE: the home and world clouds' words and state for where you are (ImgMenuHome.as 24-30, ImgMenuBackToWorld.as 28-43). */
export function placeClouds(atHome) {
  return atHome
    ? { homeTitle: 'Back to world', homePicture: 'world', backTitle: 'Go home', backDisabled: true }
    : { homeTitle: 'Go home', homePicture: 'home', backTitle: 'Back to world', backDisabled: false };
}

/**
 * PURE (#853): what the Go home cloud does: 'way-out' at home (Back to world), 'teleport' out in the
 * world with a home street, else (no home street yet, or Shift+H) 'window', the Home window.
 */
export function classicHomePick({ owned = false, atHome = false, wayOut = false, shift = false, places = 1 } = {}) {
  if (shift) return 'window';
  if (atHome && wayOut) return 'way-out';
  // Austin 2026-12-02: with your house and an apartment (`places` 2) Go home is the Home window's
  // places picker, as Modern's Home tile; at home the cloud still reads Back to world (above).
  return owned && !atHome && places < 2 ? 'teleport' : 'window';
}

/** PURE: the cloud a key picks inside the hub, or null. */
export function hubKey(key) {
  const k = String(key || '').toLowerCase();
  return HUB_CLOUDS.find((c) => c.keys.includes(k))?.id || null;
}

/** PURE: X opens the hub under Classic only, with no modifier, not repeated, not typing. */
export function isHubKey(e, { classic, typing = false }) {
  if (!classic || !e || typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false;
  return String(e.key || '').toLowerCase() === 'x';
}

const typingIn = (t) => Boolean(t?.matches?.('input, textarea, select, [contenteditable="true"]'));

let hub = null;

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function shown(doc, id) {
  const n = doc.getElementById(id);
  return Boolean(n && !n.hidden && !n.closest('[hidden]'));
}

/**
 * An award, new-day or shrine screen holds the keys (js/screen-fx.js screenInput: from its fade-in
 * to its release). polish1202: its key listener is added after this file's, so X here opened the
 * hub over it (Modern's X waits behind it), and Shift+H then put the Home window under it: the
 * first Esc closed the screen, a second the window.
 */
export function screenHoldsKeys(doc) {
  return Boolean(doc?.querySelector?.('[data-award-input="waiting"], [data-award-input="ready"], [data-award-input="closing"]'));
}

/** The game is running and nothing modal is up. */
function gameReady(doc) {
  if (doc.body?.classList.contains('is-booting')) return false;
  const start = doc.getElementById('overlay');
  if (start && !start.classList.contains('hidden')) return false;
  if (screenHoldsKeys(doc)) return false;
  return true;
}

/** The game's view drawn into a cloud-sized JPEG data URL (an offscreen canvas, never on the page). */
async function snapshotUrl(engine, art) {
  const view = engine?.snapshotView?.({ resolution: 0.5 });
  if (!view?.width || !view?.height || typeof OffscreenCanvas !== 'function') return null;
  const [cw, ch] = CLOUD_SIZE[art];
  const c = new OffscreenCanvas(Math.round(cw * 2), Math.round(ch * 2));
  const ctx = c.getContext('2d');
  const r = coverRect(view.width, view.height, c.width, c.height);
  ctx.drawImage(view, r.x, r.y, r.w, r.h);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || '') || null);
    fr.onerror = () => resolve(null);
    fr.readAsDataURL(blob);
  });
}

function createHub(doc, win, { engine = null, avatarPortrait = null } = {}) {
  const root = doc.getElementById('game-root');
  if (!root) return null;
  const box = el(doc, 'section', { id: 'classic-hub', class: 'classic-hub', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Imagination', hidden: true });
  const close = el(doc, 'button', { type: 'button', class: 'classic-hub-close', 'aria-label': 'Close (X)' });
  close.append(el(doc, 'img', { src: classicArtUrl('img_close'), alt: '' }));
  const rows = [el(doc, 'div', { class: 'classic-hub-row is-row1' }), el(doc, 'div', { class: 'classic-hub-row is-row2' })];
  const buttons = [];
  for (const c of HUB_CLOUDS) {
    const b = el(doc, 'button', { type: 'button', class: 'classic-hub-cloud', 'data-hub-cloud': c.id, 'aria-keyshortcuts': c.keys.map((k) => k.toUpperCase()).join(' ') });
    b.style.setProperty('--i', String(buttons.length));
    const cloud = el(doc, 'span', { class: 'classic-hub-art' });
    cloud.append(el(doc, 'img', { src: classicArtUrl(c.art), alt: '' }));
    // A picture cut to the cloud's own shape (a second cloud as its mask).
    if (c.id === 'home' || c.id === 'back') {
      const pic = el(doc, 'img', { class: 'classic-hub-pic', alt: '', hidden: true });
      const mask = `url("${classicArtUrl(c.art)}") center / 100% 100% no-repeat`;
      pic.style.setProperty('-webkit-mask', mask);
      pic.style.setProperty('mask', mask);
      cloud.append(pic);
    }
    // Your looks: the avatar standing on its cloud, mirrored (ImgMenuYourLooks.as 22-63).
    if (c.id === 'looks') cloud.append(el(doc, 'img', { class: 'classic-hub-pic classic-hub-avatar', alt: '', hidden: true }));
    // What sat on the cloud (the skill book, the quest book, the upgrade cards; ImgMenuElement.as).
    if (c.icon) cloud.append(el(doc, 'img', { class: 'classic-hub-icon', src: classicArtUrl(c.icon), alt: '' }));
    b.append(el(doc, 'span', { class: 'classic-hub-title' }, c.title), cloud);
    // Skills: up to five skills you could learn on the cloud and "N available" under it (ImgMenuSkills.as 109-160).
    if (c.id === 'skills') {
      cloud.append(el(doc, 'span', { class: 'classic-hub-skills', hidden: true }));
      b.append(el(doc, 'span', { class: 'classic-hub-sub', hidden: true }));
    }
    b.addEventListener('click', () => pick(c.id));
    rows[c.row - 1].append(b);
    buttons.push(b);
  }
  box.append(close, ...rows);
  root.append(box);
  close.addEventListener('click', () => api.close());

  const cloudOf = (id) => buttons.find((b) => b.dataset.hubCloud === id);
  const setPic = (id, url) => {
    const pic = cloudOf(id)?.querySelector('.classic-hub-pic');
    if (!pic) return;
    if (url) pic.src = url;
    pic.hidden = !url;
  };
  const sound = (key) => { try { engine?.playSound?.(key, { volume: 0.5 }); } catch { /* audio off */ } };
  const atHome = () => {
    try { return Boolean(engine?.homeContext?.()?.inHome); } catch { return false; }
  };
  /** GATESIGN: where leaving leads ({ tip, go }) in your home or on a visit, else null (game.js homeWayOut). */
  const wayOut = () => {
    try { return engine?.homeWayOut?.() || null; } catch { return null; }
  };
  /** The home street as you last saw it here; refreshed while you stand on it (at most every 2 minutes). */
  let homeShotAt = 0;
  async function captureHome({ force = false } = {}) {
    try {
      const ctx = engine?.homeContext?.();
      if (!ctx?.inHome || ctx.room !== 'street') return;
      if (!force && (engine?.busy?.({ ignoreHome: true }) || Date.now() - homeShotAt < 120000)) return;
      homeShotAt = Date.now();
      const url = await snapshotUrl(engine, 'cloud_home');
      if (url) writeUiCache('home', url);
    } catch { /* no snapshot this time */ }
  }
  win.setInterval?.(captureHome, 10000);
  let worldUrl = null;
  async function refreshPictures() {
    const home = atHome();
    // Opened on the home street itself: that is the picture of home from now on.
    if (home) await captureHome({ force: true });
    const words = placeClouds(home);
    const homeCloud = cloudOf('home');
    homeCloud.querySelector('.classic-hub-title').textContent = words.homeTitle;
    cloudOf('back').disabled = words.backDisabled;
    // ImgMenuBackToWorld.as show(): at home the dimmed world cloud reads Go home.
    cloudOf('back').querySelector('.classic-hub-title').textContent = words.backTitle;
    // The tip: the street (and hub) leaving takes you to (ImgMenuHome / ImgMenuBackToWorld drawTip).
    const way = wayOut();
    homeCloud.title = home && way ? way.tip : '';
    cloudOf('back').title = !home && way ? way.tip : '';
    try {
      if (!home) worldUrl = (await snapshotUrl(engine, 'cloud_back_to_world')) || worldUrl;
    } catch { /* keep the last */ }
    setPic('back', home ? null : worldUrl);
    setPic('home', words.homePicture === 'home' ? readUiCache('home') : worldUrl);
    try {
      setPic('looks', (await avatarPortrait?.()) || null);
    } catch { setPic('looks', null); }
  }
  /** The Skills cloud's icons and count, asked for each time the hub opens (ImgMenuSkills.show). */
  function refreshSkills() {
    const b = cloudOf('skills');
    const box = b?.querySelector('.classic-hub-skills');
    const sub = b?.querySelector('.classic-hub-sub');
    if (!box || !sub) return;
    let shown = null;
    try {
      if (typeof engine?.skillsLearnable === 'function') {
        shown = skillsCloud({ learnable: engine.skillsLearnable(), ...(engine.skillStudyNow?.() || {}) });
      }
    } catch { shown = null; }
    box.replaceChildren(...(shown?.icons || []).map((id) => el(doc, 'img', { src: skillIconUrl(id), alt: '' })));
    box.style.setProperty('--n', String(Math.min(CLOUD_ICONS_ROW, shown?.icons.length || 1)));
    box.hidden = !shown?.icons.length;
    sub.textContent = shown?.sub || '';
    sub.hidden = !shown;
    b.setAttribute('aria-label', shown ? `Skills, ${shown.sub}` : 'Skills');
  }

  const click = (id) => doc.getElementById(id)?.click();
  const key = (init) => win.dispatchEvent(new win.KeyboardEvent('keydown', { bubbles: true, ...init }));
  const owned = () => {
    try { return Boolean(engine?.homeContext?.()?.owned); } catch { return false; }
  };
  // Your places: 2 with your house and an apartment (game.js homePlaceCount).
  const places = () => {
    try { return Number(engine?.homePlaceCount?.()) || 0; } catch { return 0; }
  };
  function pick(id) {
    api.close();
    // #853: the Go home cloud's trip, decided as the hub closes (classicHomePick).
    const how = id === 'home' ? classicHomePick({ owned: owned(), atHome: atHome(), wayOut: Boolean(wayOut()), places: places() }) : '';
    // After the hub has gone, so the panel's own focus and keys take over.
    win.setTimeout(() => {
      if (id === 'skills') click('skills-btn');
      else if (id === 'quests') click('quest-btn');
      else if (id === 'upgrades') click('img-btn');
      else if (id === 'looks') click('avatar-btn');
      else if (how === 'way-out') wayOut()?.go?.();
      else if (how === 'teleport') engine?.homeTravel?.('teleport');
      else if (id === 'homeWindow' || how === 'window') click('home-btn');
      else if (id === 'back') wayOut()?.go?.();
      else if (id === 'teleport') key({ key: 'T', code: 'KeyT', shiftKey: true });
    }, 0);
  }

  let returnFocus = null;
  const api = {
    isOpen: () => !box.hidden,
    open() {
      if (!box.hidden) return;
      // HUBX: not over Decorate or Cultivate, a verb menu or a conversation, never in silence
      // (game.js imaginationHubRefusal; where you are is no reason). Open windows and verbs keep the old answer.
      const no = engine?.imaginationHubRefusal?.({ classic: true });
      if (no) {
        if (no.line) engine?.toast?.(no.line, 2600);
        return;
      }
      returnFocus = doc.activeElement;
      refreshPictures();
      refreshSkills();
      box.hidden = false;
      sound('IMAGINATION_OPEN');
      buttons.forEach((b, i) => win.setTimeout(() => { if (!box.hidden) sound(`CLOUD${i + 1}`); }, 100 * i));
      doc.querySelector('.top-bar .hud-img')?.classList.add('is-hub-open');
      buttons[2].focus({ preventScroll: true });
    },
    close() {
      if (box.hidden) return;
      box.hidden = true;
      sound('IMAGINATION_CLOSE');
      doc.querySelector('.top-bar .hud-img')?.classList.remove('is-hub-open');
      const back = returnFocus;
      returnFocus = null;
      // The opener after a keyboard open and close, the world after a click (focus-return.js).
      if (back?.isConnected && typeof back.focus === 'function') focusBack(back, { doc });
    },
    toggle() { if (api.isOpen()) api.close(); else api.open(); },
    /** QA: the cloud pictures now ({ home, world, looks } data URLs or null), and a fresh world snapshot. */
    pictures: () => Object.fromEntries(['home', 'back', 'looks'].map((id) => {
      const pic = cloudOf(id)?.querySelector('.classic-hub-pic');
      return [id, pic && !pic.hidden ? pic.src.slice(0, 40) : null];
    })),
    snapshot: (art = 'cloud_back_to_world') => snapshotUrl(engine, art),
    hasEngine: () => Boolean(engine?.snapshotView),
    /** Keys while it is open: they stay in the hub. */
    onKey(e) {
      const k = String(e.key || '');
      if (k === 'Escape' || hubKey(k) === null && k.toLowerCase() === 'x') { api.close(); return true; }
      const id = hubKey(k);
      // #853: Shift+H, the Home window (H goes home).
      if (id === 'home' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        pick('homeWindow');
        return true;
      }
      if (id && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // ImgMenuView onBKey: at home B is the home cloud's Back to world; on a visit the world cloud's.
        if (id === 'back' && atHome()) pick('home');
        else if (id === 'back' && !wayOut()) api.close();
        else pick(id);
        return true;
      }
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowUp') {
        const i = buttons.indexOf(doc.activeElement);
        const step = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1;
        buttons[(i + step + buttons.length) % buttons.length].focus({ preventScroll: true });
        return true;
      }
      if (k === 'Enter' || k === ' ' || k === 'Tab') return false;
      return true;
    },
  };
  return api;
}

// Registered on load, ahead of the features' window listeners (see the top of the file).
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (!hub) return;
    const classic = uiState().mode === 'classic';
    if (hub.isOpen()) {
      if (!classic) { hub.close(); return; }
      if (hub.onKey(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }
    if (!isHubKey(e, { classic, typing: typingIn(e.target) || typingIn(document.activeElement) })) return;
    if (!gameReady(document) || shown(document, 'imagination-panel')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hub.open();
  }, true);
}

export function installClassicHub({ doc = globalThis.document, win = globalThis, engine = null, avatarPortrait = null } = {}) {
  hub = createHub(doc, win, { engine, avatarPortrait });
  if (!hub) return null;
  // The iMG button in the ear opens the hub under Classic (ImaginationButton.as), not the cards.
  doc.addEventListener('click', (e) => {
    if (uiState().mode !== 'classic' || !e.target?.closest?.('.top-bar .hud-img')) return;
    e.preventDefault();
    e.stopPropagation();
    hub.toggle();
  }, true);
  onUiModeChange((now) => { if (now.mode !== 'classic') hub.close(); });
  win.groddleClassicHub = hub;
  return hub;
}
