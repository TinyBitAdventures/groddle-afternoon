/**
 * #818, #819 (R46's sibling): a street's art that comes in late or fails never ends the trip.
 *
 * enterStreet awaited the shrine's sheet with nothing to catch it. A sheet with no answer in 20 s
 * fails (js/textures.js, #768), so the whole trip failed, and R46's restore put the player back on
 * the street they had left (#818: the GPS arrow walk bounced; #819: a Map teleport did the same).
 * Glitch's client drew the location and let an item's art arrive when it came (an item's view
 * loads its own swf: LocationRenderer adds the view at once). Trees, Paradise's decos and the
 * Irrigator already treat their art this way here (`loadTexture(...).catch(() => null)`; a sheet kept
 * in a module's own cache uses js/textures.js loadKeptTexture, R77, so the failure is not kept).
 *
 * - settledWithin(promise, ms): waits a short while for art that is nearly in, so a street whose art
 *   is quick is built in the same order as ever; never rejects.
 * - artWhenItArrives(load, { gone }): runs load() until it resolves, trying again after each of
 *   RETRY_WAITS_MS (js/textures.js asks for a failed picture afresh after the same waits), and stops
 *   once the street it was for is gone. Resolves load's answer, or null; never rejects.
 *
 * The street load's other waits on art already end on their own and never throw: the signpost
 * pictures (street-render.js loadSignpostTextures: 2 s), the words' font (world-text.js
 * loadWorldFont: its wait), and the two data files beside them, the deco manifest (loadDecoManifest
 * falls back to the new zone art) and the arrivals table (street-arrival.js: null).
 * tests/street-load-art-818.test.js stalls each in turn.
 */
import { RETRY_WAITS_MS } from './load-retry.js?v=477aa7a7';

/** How long a street waits for an item's art before it is shown without it (the signposts' 2 s). */
export const STREET_ART_WAIT_MS = 2_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

/** True when `promise` resolves within `ms`; false when it fails or is still out. Never rejects. */
export function settledWithin(promise, ms = STREET_ART_WAIT_MS) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), Math.max(0, Number(ms) || 0));
    Promise.resolve(promise).then(() => finish(true), () => finish(false));
  });
}

/**
 * load() until it resolves, a wait of `waits[i]` after each failure, while `gone()` is false.
 * Resolves load's answer, or null once the street is gone or the tries are spent. Never rejects.
 */
export async function artWhenItArrives(load, { gone = () => false, waits = RETRY_WAITS_MS, pause = sleep, warn } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    if (gone()) return null;
    try {
      return await load();
    } catch (err) {
      warn?.(err, attempt);
      if (attempt >= waits.length) return null;
    }
    await pause(waits[attempt]);
  }
}
