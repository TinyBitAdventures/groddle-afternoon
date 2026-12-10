/**
 * #1000 (2026-12-06): one path for losing and getting back the graphics, whatever renderer Pixi started. Only a
 * lost WebGL context was handled (game.js listened for webglcontextlost / webglcontextrestored), so on a browser
 * that gave the game WebGPU (WebGL turned off for the site) a lost GPU device came back through Pixi
 * (GpuDeviceSystem asks for a new device and emits contextChange) with every render texture empty and nothing
 * baked again: the street's backdrop (colour bakes, blur tiles, edge mirrors, ground skirt) went and stayed gone,
 * and the report's device line still said "restores 0".
 *
 * Each backend names how its loss is heard (LOSS_SOURCES); watchGraphicsLoss calls the one onLost / onRestored
 * for all of them, so game.js has a single restore (drop the bakes, count the restore, probe again). A backend
 * rendererBackend (js/renderer-fallback.js RENDERER_BACKENDS) can name but this does not know throws at boot,
 * and tests/graphics-loss-1000.test.js fails on one, so a new backend cannot miss it.
 * - webgl: the canvas's webglcontextlost; back when Pixi's GlContextSystem emits contextChange (its own
 *   webglcontextrestored listener, added before this one).
 * - webgpu: the device's `lost` promise (followed again for every new device); back on Pixi's contextChange
 *   with the new device.
 * - canvas: Canvas 2D's own contextlost / contextrestored on the canvas (Chrome drops a 2D canvas's memory too);
 *   Pixi's canvas renderer has no contextChange of its own for it.
 */

/** Pixi's contextChange runner as a listener; returns the remover (none when the renderer has no runner). */
function onContextChange(renderer, fn) {
  const runner = renderer?.runners?.contextChange;
  if (!runner?.add) return () => {};
  const item = { contextChange: (ctx) => fn(ctx) };
  runner.add(item);
  return () => runner.remove?.(item);
}

const GL_ERROR_NAMES = Object.freeze({
  0x0500: 'INV_ENUM',
  0x0501: 'INV_VAL',
  0x0502: 'INV_OP',
  0x0505: 'OOM',
  0x0506: 'INV_FB',
  0x9242: 'CTX_LOST',
});

/** #1000: readable name for a non-zero WebGL getError() code, or '' on NO_ERROR / unavailable. */
function glErrorName(renderer) {
  try {
    const code = renderer?.gl?.getError?.();
    if (!code) return '';
    return GL_ERROR_NAMES[code] || `0x${Number(code).toString(16)}`;
  } catch {
    return '';
  }
}

const cleanText = (v, max = 60) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Every backend's way of hearing a loss and a return. Each takes { renderer, canvas, lost, restored } and returns a remover. */
export const LOSS_SOURCES = Object.freeze({
  webgl({ renderer, canvas, lost, restored }) {
    const onLost = (e) => lost('webglcontextlost', { detail: cleanText(e?.statusMessage), glError: glErrorName(renderer) });
    canvas.addEventListener('webglcontextlost', onLost);
    const off = onContextChange(renderer, () => restored());
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      off();
    };
  },
  webgpu({ renderer, lost, restored }) {
    let stopped = false;
    // The device Pixi draws with now; a loss of an older one (already replaced) is not heard again.
    const follow = (device) => {
      device?.lost?.then?.((info) => {
        if (stopped || renderer?.gpu?.device !== device) return;
        lost(info?.reason || 'device lost', { detail: cleanText(info?.message) });
      });
    };
    follow(renderer?.gpu?.device);
    const off = onContextChange(renderer, (gpu) => {
      follow(gpu?.device);
      restored();
    });
    return () => {
      stopped = true;
      off();
    };
  },
  canvas({ canvas, lost, restored }) {
    const onLost = (e) => lost('contextlost', { detail: cleanText(e?.statusMessage) });
    const onBack = () => restored();
    canvas.addEventListener('contextlost', onLost);
    canvas.addEventListener('contextrestored', onBack);
    return () => {
      canvas.removeEventListener('contextlost', onLost);
      canvas.removeEventListener('contextrestored', onBack);
    };
  },
});

/**
 * PURE (#1000): compact one-line summary of the latest browser-exposed context-loss diagnostic
 * (timing, boot step, gl.getError(), statusMessage / WebGPU lost message) for the report's device line,
 * or '' when no loss has occurred.
 */
export function formatLossDiagnostics(diag, max = 60) {
  if (!diag || !(diag.count > 0)) return '';
  const parts = [];
  if (Number.isFinite(diag.atSec)) parts.push(`at ${diag.atSec}s`);
  if (diag.bootStep) parts.push(`(${cleanText(diag.bootStep, 16)})`);
  if (diag.glError) parts.push(cleanText(diag.glError, 16));
  const reason = cleanText(diag.reason, 24);
  if (reason && reason !== 'webglcontextlost' && reason !== 'contextlost' && reason !== 'device lost') parts.push(reason);
  const head = parts.join(' ');
  const detail = cleanText(diag.detail, max);
  const out = detail ? (head ? `${head}: ${detail}` : detail) : head;
  return out.slice(0, max);
}

/**
 * Listens for the graphics going and coming back on the renderer's backend: onLost(reason) once per loss,
 * onRestored() once the renderer draws again (each restore after a loss; a contextChange with no loss before
 * it is not one). Throws for a backend with no loss source. Returns { backend, stop(), diagnostics() }.
 */
export function watchGraphicsLoss({
  renderer,
  canvas,
  backend,
  onLost = () => {},
  onRestored = () => {},
  now = () => globalThis.performance?.now?.() ?? Date.now(),
  bootStep = () => globalThis.document?.querySelector?.('[data-boot-step]')?.dataset?.bootStep || '',
} = {}) {
  const source = LOSS_SOURCES[backend];
  if (!source) throw new Error(`graphics-loss: no loss source for the "${backend}" renderer`);
  let down = false;
  const startedAt = now();
  const diag = { count: 0, reason: '', detail: '', glError: '', atSec: null, bootStep: '' };
  const stop = source({
    renderer,
    canvas,
    lost: (reason, extra = {}) => {
      down = true;
      diag.count += 1;
      diag.reason = cleanText(reason, 32);
      diag.detail = cleanText(extra.detail, 80);
      diag.glError = cleanText(extra.glError, 16);
      diag.atSec = Math.max(0, Math.round((now() - startedAt) / 1000));
      try { diag.bootStep = cleanText(bootStep?.(), 24); } catch { diag.bootStep = ''; }
      onLost(reason);
    },
    restored: () => {
      if (!down) return;
      down = false;
      onRestored();
    },
  });
  return { backend, stop, diagnostics: () => ({ ...diag }) };
}
