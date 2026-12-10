/**
 * SAFE GRAPHICS MODE (#1000, Austin's call 2026-12-10: "After graphics are lost and never come back,
 * start the next login in a safe mode? Build it").
 *
 * When a WebGL/WebGPU graphics context is lost and does not come back (createContextLossWatch onStuck),
 * the game remembers 'auto' in localStorage['groddle.safeGraphics'] (device only, never in a save or on
 * the server). The next load starts in safe graphics mode:
 * - render resolution and street bakes capped at 1 (no 3x sprite sheets, decos, or vector avatar bakes);
 * - sharp SVG/oversized deco copies, GPU blur-tile render-target bakes, and vector deco timelines off;
 * - lite memory mode on (rare sheets load lazily, left streets are freed);
 * - CPU-backed 2D canvases stay active throughout (js/textures.js, js/overlay-art.js).
 *
 * Play is unchanged. A clear non-modal banner explains safe graphics mode is active with a one-click
 * "Restore full graphics" button, and Settings (Modern, Display) / Preferences (Classic) include a
 * reversible toggle so a player can turn it on or off at any time.
 * QA override: ?safegfx=1 forces safe mode on for one load; ?safegfx=0 forces it off.
 */

export const SAFE_GRAPHICS_STORAGE_KEY = 'groddle.safeGraphics';
export const SAFE_GRAPHICS_EVENT = 'groddle:safe-graphics';
export const SAFE_GRAPHICS_LABEL = 'Safe graphics mode';
/** Plain hint for Classic's Preferences (no em-dashes). */
export const SAFE_GRAPHICS_HINT = 'Starts with lower resolution and simpler effects if your graphics card keeps resetting. Takes effect on reload.';
/** One short line for Modern's Settings (<= 60 chars, #822). */
export const SAFE_GRAPHICS_SHORT_HINT = 'Lower resolution and simpler effects. Applies on reload.';
export const SAFE_GRAPHICS_BANNER_TITLE = 'Safe graphics mode';
export const SAFE_GRAPHICS_AUTO_TEXT = 'Started in safe graphics mode after your graphics stopped responding last time. Lower resolution and simpler effects are active.';
export const SAFE_GRAPHICS_MANUAL_TEXT = 'Safe graphics mode is on (lower resolution and simpler effects).';
export const SAFE_GRAPHICS_RESTORE_LABEL = 'Restore full graphics';
export const SAFE_GRAPHICS_DISMISS_LABEL = 'Dismiss';
export const SAFE_GRAPHICS_RELOAD_NOTE = 'Reload the page to apply.';
export const SAFE_GRAPHICS_RELOAD_LABEL = 'Reload now';
export const SAFE_RENDER_RESOLUTION = 1;

/** PURE: stored string as 'off', 'auto' or 'on'; anything else is 'off'. */
export function parseSafeGraphics(v) {
  return v === 'auto' || v === 'on' ? v : 'off';
}

/**
 * PURE: whether this page load starts in safe graphics mode, and why ('auto' | 'on' | 'param' | 'off').
 * `?safegfx=1` forces it on; `?safegfx=0` forces it off; otherwise the stored device preference rules.
 */
export function resolveSafeGraphics({ stored = 'off', param = null } = {}) {
  if (param === '1') return { active: true, mode: 'param' };
  if (param === '0') return { active: false, mode: 'off' };
  const mode = parseSafeGraphics(stored);
  return { active: mode === 'auto' || mode === 'on', mode };
}

export function loadSafeGraphics(storage) {
  try {
    return parseSafeGraphics(storage?.getItem(SAFE_GRAPHICS_STORAGE_KEY) ?? null);
  } catch {
    return 'off';
  }
}

export function saveSafeGraphics(mode, storage) {
  const clean = parseSafeGraphics(mode);
  try {
    if (clean === 'off') storage?.removeItem?.(SAFE_GRAPHICS_STORAGE_KEY);
    else storage?.setItem?.(SAFE_GRAPHICS_STORAGE_KEY, clean);
  } catch {
    /* private window or storage refused */
  }
}

/**
 * Safe graphics state for one window (tests pass a fake storage).
 * - get(): boolean (true when 'auto' or 'on') for Settings/Preferences switches
 * - mode(): 'off' | 'auto' | 'on'
 * - set(v): boolean or 'off' | 'auto' | 'on'
 * - armAfterLoss({ activeAtBoot }): persists 'auto' after an unrecovered graphics loss
 * - disarmOnRecover(): clears an auto-arm from this session if the graphics came back after all
 */
export function createSafeGraphics({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  let mode = loadSafeGraphics(store);
  let armedThisSession = false;
  const listeners = new Set();

  const notify = () => {
    const active = mode === 'auto' || mode === 'on';
    for (const fn of [...listeners]) {
      try { fn(active, mode); } catch (err) { console.error(err); }
    }
    try {
      if (typeof win?.CustomEvent === 'function') {
        win.dispatchEvent(new win.CustomEvent(SAFE_GRAPHICS_EVENT, { detail: { active, mode } }));
      }
    } catch { /* no window events in unit tests */ }
  };

  return {
    get: () => mode === 'auto' || mode === 'on',
    mode: () => mode,
    set(v) {
      const next = typeof v === 'boolean' ? (v ? 'on' : 'off') : parseSafeGraphics(v);
      armedThisSession = false;
      if (next === mode) return mode === 'auto' || mode === 'on';
      mode = next;
      saveSafeGraphics(mode, store);
      notify();
      return mode === 'auto' || mode === 'on';
    },
    armAfterLoss({ activeAtBoot = false } = {}) {
      if (activeAtBoot || mode === 'on' || mode === 'auto') return false;
      mode = 'auto';
      armedThisSession = true;
      saveSafeGraphics(mode, store);
      notify();
      return true;
    },
    disarmOnRecover() {
      if (!armedThisSession || mode !== 'auto') return false;
      mode = 'off';
      armedThisSession = false;
      saveSafeGraphics(mode, store);
      notify();
      return true;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const safe = createSafeGraphics();
export const safeGraphics = safe;
export const safeGraphicsOn = () => safe.get();
export const safeGraphicsMode = () => safe.mode();
export const setSafeGraphics = (v) => safe.set(v);
export const onSafeGraphicsChange = (fn) => safe.onChange(fn);
export const armSafeGraphicsAfterLoss = (opts) => safe.armAfterLoss(opts);
export const disarmSafeGraphicsOnRecover = () => safe.disarmOnRecover();

/**
 * Reloads the current page after clearing any `?safegfx=` override so the player's saved choice
 * takes effect cleanly.
 */
export function reloadWithSafeGraphicsPreference(loc = globalThis.location) {
  if (!loc) return;
  try {
    const u = new URL(loc.href);
    if (u.searchParams.has('safegfx')) {
      u.searchParams.delete('safegfx');
      loc.href = u.toString();
      return;
    }
  } catch { /* non-URL location in tests */ }
  loc.reload?.();
}

/**
 * Non-modal banner shown at the top of the game when safe graphics mode is active (Modern and Classic).
 * Offers a one-click "Restore full graphics" button and a "Dismiss" button.
 * Returns { show(), hide(), isShown() }.
 */
export function mountSafeGraphicsBanner(doc = globalThis.document, { mode = 'auto', onRestore = () => {}, onDismiss = () => {} } = {}) {
  let box = null;
  const text = mode === 'auto' ? SAFE_GRAPHICS_AUTO_TEXT : SAFE_GRAPHICS_MANUAL_TEXT;
  return {
    show() {
      if (!doc?.body) return;
      if (!box) {
        box = doc.createElement('section');
        box.id = 'safe-graphics-banner';
        box.className = 'safe-graphics-banner';
        box.setAttribute('role', 'status');
        box.setAttribute('aria-labelledby', 'safe-graphics-title');
        const title = doc.createElement('h2');
        title.id = 'safe-graphics-title';
        title.textContent = SAFE_GRAPHICS_BANNER_TITLE;
        const body = doc.createElement('p');
        body.className = 'safe-graphics-text';
        body.textContent = text;
        const actions = doc.createElement('div');
        actions.className = 'safe-graphics-actions';
        const restore = doc.createElement('button');
        restore.type = 'button';
        restore.className = 'save-trouble-btn safe-graphics-restore';
        restore.textContent = SAFE_GRAPHICS_RESTORE_LABEL;
        restore.addEventListener('click', () => onRestore());
        const dismiss = doc.createElement('button');
        dismiss.type = 'button';
        dismiss.className = 'safe-graphics-dismiss';
        dismiss.textContent = SAFE_GRAPHICS_DISMISS_LABEL;
        dismiss.addEventListener('click', () => {
          box.hidden = true;
          onDismiss();
        });
        actions.append(restore, dismiss);
        box.replaceChildren(title, body, actions);
        (doc.getElementById('game-root') || doc.body).append(box);
      }
      box.hidden = false;
    },
    hide() {
      if (box) box.hidden = true;
    },
    isShown: () => Boolean(box && !box.hidden),
  };
}
