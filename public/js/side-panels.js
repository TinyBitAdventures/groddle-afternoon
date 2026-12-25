/**
 * DARK SIDE PANELS (#1772, I754; Austin 2026-12-23, Explainer dec-23-afternoon-calls, A). Ours: a player
 * found the panels beside a street narrower than the window distracting, because they take the street's own
 * edge colours and change as you walk (game.js syncStageMargins, #1614). On, they are one plain dark
 * colour that never changes. Glitch kept its page's plain colour there.
 *
 * On by default since #1813 (Austin 2026-12-24, Explainer dec-24-evening-calls, A): a second player read the
 * street's own colours there as a blurry, cut off street. Settings, Display brings those colours back; a
 * player who chose either way before keeps it. A device setting (localStorage, read in try/catch).
 */
export const SIDE_PANELS_KEY = 'groddle.darkSidePanels';
export const SIDE_PANELS_LABEL = 'Dark side panels';
export const SIDE_PANELS_HINT = "On a wide window, plain dark beside a narrow street instead of the street's colours.";
/** The one colour, near black. */
export const SIDE_PANELS_DARK = '#141416';

/** PURE: dark or not, from the stored word: dark until the player switches it off. */
export function darkSidePanels(stored) {
  return stored !== 'off';
}

/** The setting for one window: { get, set, onChange }. */
export function createSidePanels({ win = globalThis } = {}) {
  const storage = () => { try { return win?.localStorage || null; } catch { return null; } };
  let stored = null;
  try { stored = storage()?.getItem(SIDE_PANELS_KEY) ?? null; } catch { stored = null; }
  const listeners = new Set();
  const get = () => darkSidePanels(stored);
  const tell = () => { for (const fn of [...listeners]) fn(get()); };
  return {
    get,
    set(v) {
      stored = v ? 'on' : 'off';
      try { storage()?.setItem(SIDE_PANELS_KEY, stored); } catch { /* not kept past this page */ }
      tell();
      return get();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** This window's setting. */
export const sidePanels = createSidePanels();
