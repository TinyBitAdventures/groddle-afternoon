/**
 * #1000 (Yen, Austin's call 2026-12-04): the game asks Pixi for WebGL, and Pixi 8 quietly takes WebGPU when the
 * browser gives no WebGL (its preference list), and its Canvas 2D renderer when there is no WebGPU either
 * (Chrome turns the whole GPU off after its GPU process crashes a few times: the 12-05 reproduction). Either
 * draws some of the game wrong, so the game keeps playing and says so, once per session: a notice in plain
 * words on how to get WebGL back. Not when the player asked for WebGPU (`?renderer=webgpu`), and the report's
 * device line says "webgpu (fallback)" or "canvas (fallback)" (js/render-probe.js renderProbeLine) so the
 * digest shows it. Ours: Glitch ran in Flash and had nothing like it.
 */

/** The notice's words. */
export const RENDERER_FALLBACK_TEXT =
  'Your browser has turned off WebGL for this site, so the game is using a backup renderer and may look wrong. Fully quit and reopen your browser to bring WebGL back.';

/** sessionStorage key: set once the notice has shown in this tab's session. */
export const RENDERER_FALLBACK_KEY = 'groddle.rendererFallbackNotice';

/** How long after the arrival lines the notice comes (they come in a burst, which hurries Classic's growl). */
export const RENDERER_FALLBACK_DELAY_MS = 5000;

/** How long the notice stays (js/notify.js caps a notice at NOTICE_MAX_MS); a click on it closes it sooner. */
export const RENDERER_FALLBACK_MS = 12000;

/**
 * PURE: the backend a Pixi 8 renderer runs on, 'webgl' | 'webgpu' | 'canvas' | '' (renderer.name, else whether
 * it has a GL context). 'canvas': the browser gave neither WebGL nor WebGPU (its GPU turned off after crashes).
 */
export function rendererBackend(renderer) {
  const name = String(renderer?.name || '').toLowerCase();
  if (name === 'webgl' || name === 'webgpu' || name === 'canvas') return name;
  if (renderer?.gl) return 'webgl';
  return renderer ? 'webgpu' : '';
}

/** PURE: true when Pixi started a backend other than the one asked for. */
export function rendererFellBack(asked, used) {
  return Boolean(asked && used && asked !== used);
}

/**
 * The notice's words when it is due now, else null: the game asked for WebGL and got something else, and it
 * has not shown in this session. store: { get(), set(v) } over sessionStorage (null: due, never marked).
 */
export function rendererFallbackDue({ asked, used, store = null } = {}) {
  if (asked !== 'webgl' || !rendererFellBack(asked, used)) return null;
  try {
    if (store?.get()) return null;
  } catch { /* storage refused: show it */ }
  return RENDERER_FALLBACK_TEXT;
}

/** Marks the notice shown for this session (every access in try/catch: a private window may show it again). */
export function markRendererFallbackShown(store) {
  try { store?.set('1'); } catch { /* storage refused */ }
}

/** The notice as markup: its words and a close button (a card with a button takes clicks, js/notify-view.js). */
export function rendererFallbackHtml(text = RENDERER_FALLBACK_TEXT) {
  return `<span class="renderer-fallback-text">${text}</span> <button type="button" class="renderer-fallback-close">Got it</button>`;
}

/** sessionStorage as a store, or null where it is refused. */
export function sessionStore(win = globalThis.window, key = RENDERER_FALLBACK_KEY) {
  try {
    const s = win?.sessionStorage;
    if (!s) return null;
    return { get: () => s.getItem(key), set: (v) => s.setItem(key, v) };
  } catch {
    return null;
  }
}
