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

/** Every backend's way of hearing a loss and a return. Each takes { renderer, canvas, lost, restored } and returns a remover. */
export const LOSS_SOURCES = Object.freeze({
  webgl({ renderer, canvas, lost, restored }) {
    const onLost = () => lost('webglcontextlost');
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
        lost(info?.reason || 'device lost');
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
    const onLost = () => lost('contextlost');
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
 * Listens for the graphics going and coming back on the renderer's backend: onLost(reason) once per loss,
 * onRestored() once the renderer draws again (each restore after a loss; a contextChange with no loss before
 * it is not one). Throws for a backend with no loss source. Returns { backend, stop() }.
 */
export function watchGraphicsLoss({ renderer, canvas, backend, onLost = () => {}, onRestored = () => {} } = {}) {
  const source = LOSS_SOURCES[backend];
  if (!source) throw new Error(`graphics-loss: no loss source for the "${backend}" renderer`);
  let down = false;
  const stop = source({
    renderer,
    canvas,
    lost: (reason) => {
      down = true;
      onLost(reason);
    },
    restored: () => {
      if (!down) return;
      down = false;
      onRestored();
    },
  });
  return { backend, stop };
}
