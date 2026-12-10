/**
 * #1000 (Austin's call 2026-12-04): the game asks Pixi for WebGL, and Pixi 8 quietly takes WebGPU when the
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
 * Every backend rendererBackend can name. Each one needs its loss source in js/graphics-loss.js LOSS_SOURCES
 * (tests/graphics-loss-1000.test.js holds the two lists together).
 */
export const RENDERER_BACKENDS = Object.freeze(['webgl', 'webgpu', 'canvas']);

/**
 * PURE: the backend a Pixi 8 renderer runs on, 'webgl' | 'webgpu' | 'canvas' | '' (renderer.name, else whether
 * it has a GL context). 'canvas': the browser gave neither WebGL nor WebGPU (its GPU turned off after crashes).
 */
export function rendererBackend(renderer) {
  const name = String(renderer?.name || '').toLowerCase();
  if (RENDERER_BACKENDS.includes(name)) return name;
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

/**
 * A player (Intel UHD, 12-05): the graphics went mid-session and never came back. Pixi asks the browser for the
 * WebGL context again after a loss (GlContextSystem), and most come back within a moment; one that is not back
 * after CONTEXT_LOST_WAIT_MS gets a card with a Reload button in both interfaces (mountContextLostCard), and the
 * report's render-probe line says "lost N (not back)".
 */
export const CONTEXT_LOST_TEXT = 'The game lost its graphics (your browser reset the graphics card) and they have not come back. Reload the page to bring them back.';

/** How long a lost context may take to come back before the notice. */
export const CONTEXT_LOST_WAIT_MS = 3000;

/** The lost-graphics card's title (mountContextLostCard). */
export const CONTEXT_LOST_TITLE = 'Graphics lost';

/**
 * #1000 (reopened 12-08): the lost-graphics card. A notice left after 12 s while the street stayed an empty
 * sky, so a loss that lasts gets a card at the top of the game instead, in the save card's place and style
 * (js/save-trouble.js, both skins): its words and a Reload button, shown until the graphics come back.
 * Returns { show(), hide() }; the card is made on its first show.
 */
export function mountContextLostCard(doc = globalThis.document, { onReload = () => globalThis.location?.reload() } = {}) {
  let box = null;
  return {
    show() {
      if (!doc?.body) return;
      if (!box) {
        box = doc.createElement('section');
        box.id = 'context-lost';
        box.className = 'context-lost';
        box.setAttribute('role', 'alert');
        box.setAttribute('aria-labelledby', 'context-lost-title');
        const title = doc.createElement('h2');
        title.id = 'context-lost-title';
        title.textContent = CONTEXT_LOST_TITLE;
        const body = doc.createElement('p');
        body.textContent = CONTEXT_LOST_TEXT;
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'save-trouble-btn context-lost-reload';
        button.textContent = 'Reload';
        button.addEventListener('click', () => onReload());
        box.replaceChildren(title, body, button);
        (doc.getElementById('game-root') || doc.body).append(box);
      }
      box.hidden = false;
    },
    hide() {
      if (box) box.hidden = true;
    },
  };
}

/**
 * PURE (timers given): counts the context's losses and calls onStuck once a loss has lasted waitMs with no restore
 * (onBack when a stuck context comes back after all). counts(): { lost, stuck } for the report line.
 */
export function createContextLossWatch({ waitMs = CONTEXT_LOST_WAIT_MS, onStuck = () => {}, onBack = () => {}, timers = globalThis, extra = null } = {}) {
  let losses = 0;
  let down = false;
  let stuck = false;
  let timer = null;
  const stop = () => {
    if (timer != null) timers.clearTimeout(timer);
    timer = null;
  };
  return {
    lost() {
      losses += 1;
      down = true;
      stop();
      timer = timers.setTimeout(() => {
        timer = null;
        if (!down || stuck) return;
        stuck = true;
        onStuck();
      }, waitMs);
    },
    restored() {
      down = false;
      stop();
      if (!stuck) return;
      stuck = false;
      onBack();
    },
    counts: () => (extra ? { lost: losses, stuck, ...(extra() || {}) } : { lost: losses, stuck }),
  };
}
