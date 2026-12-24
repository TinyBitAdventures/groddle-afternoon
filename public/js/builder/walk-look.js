/**
 * LEVEL BUILDER walk mode's look (#1551, Austin 2026-12-18 pick A: "Through a small read-only look
 * route, not the whole save"). The map maker's Walk draws the walker in the player's own look:
 *
 * - Signed in: the site's groddle/v1/me/look (site src/PlayerMaps.php look), which answers the
 *   character's appearance entry and nothing else (no bags, no currants, no other entry), and
 *   whether their Glitch wears the Patch Hoodie (js/patch-hoodie.js, the site's word only). A
 *   signed-in character with no saved look walks in the default look.
 * - Signed out, or the route not there (the map maker demo, a page with no site): this browser's
 *   solo look (the solo save's appearance entry, localStorage SOLO_LOOK_KEY), else the default.
 *
 * Read only: nothing here writes a save, a store or the site, so a walk can never put anything
 * back into a character. The look is painted with js/avatar-compositor.js prepareLook and bakeLook,
 * the three sheets a walk draws (base, jump, climb), the same pixels the game paints for a look that
 * is not the default; the default look keeps its prebaked sheets (js/avatar-vector-sheets.js).
 *
 *   readWalkLook({ look, storage }) -> { from: 'online' | 'solo' | 'default', fields, patchHoodie }
 *   bakeWalkLook(PIXI, pick, { scale }) -> { from, textures: { base, jump, climb }, defs } | null (the default)
 */
import { avatarBakeScaleFor, bakeLook, loadCatalog, prepareLook } from '../avatar-compositor.js?v=ce07d837';
import { lookKey, resolveLook } from '../avatar-looks.js?v=6dbb14ca';
import { withPatchHoodie } from '../patch-hoodie.js?v=e7d132ae';

/** The solo save's look (js/save-store.js SAVE_KEYS.appearance; that module loads only when a walk reads it). */
export const SOLO_LOOK_KEY = 'groddle.avatar.appearance.v1';
/** The sheets a walk draws (walk-mode.js walkFrame). */
export const WALK_SHEETS = Object.freeze(['base', 'jump', 'climb']);

/**
 * PURE: the saved vector fields in an appearance entry's JSON text, or null (no text, not JSON, or a
 * look on a retired bitmap body style, which the game moves to a vector look the next time it loads:
 * the walk shows the default until then).
 */
export function lookFields(text) {
  if (typeof text !== 'string' || !text) return null;
  let a = null;
  try { a = JSON.parse(text); } catch { return null; }
  if (!a || typeof a !== 'object') return null;
  if (a.bodyStyle !== undefined && a.bodyStyle !== 'vector') return null;
  return a.vector && typeof a.vector === 'object' && !Array.isArray(a.vector) ? a.vector : null;
}

/**
 * PURE: which look walks, from the look route's answer (null when it failed or there is none) and
 * the solo save's appearance text.
 */
export function pickWalkLook({ online = null, solo = null } = {}) {
  if (online && online.signedIn === true) {
    const fields = lookFields(online.appearance);
    const patchHoodie = online.patchHoodie === true;
    return fields || patchHoodie ? { from: 'online', fields: fields || {}, patchHoodie } : { from: 'default', fields: null, patchHoodie: false };
  }
  const fields = lookFields(solo);
  return fields ? { from: 'solo', fields, patchHoodie: false } : { from: 'default', fields: null, patchHoodie: false };
}

/**
 * Reads the look to walk in: the route through `look` (the editor's api.look), else the solo store
 * (js/save-store.js's browser store, loaded only then; `storage` is a test's own store). Never writes.
 */
export async function readWalkLook({ look = null, storage = null } = {}) {
  let online = null;
  if (typeof look === 'function') {
    try { online = await look(); } catch { online = null; }
  }
  let solo = null;
  if (!online || online.signedIn !== true) {
    try {
      if (storage) solo = storage.getItem?.(SOLO_LOOK_KEY) ?? null;
      else solo = (await import('../save-store.js?v=7b513f32')).createBrowserSaveStore().get('appearance') ?? null;
    } catch { solo = null; }
  }
  return pickWalkLook({ online, solo });
}

/**
 * Paints a picked look's walk sheets: { from, textures: { name: [Texture per cell] }, defs: { name:
 * {fw, fh, cols, rows, cells, feetY, midX} } } in 1x units (the source carries the bake's
 * resolution), or null for the default look (walk-mode.js keeps the prebaked sheets).
 */
export async function bakeWalkLook(PIXI, pick, { scale = avatarBakeScaleFor(globalThis.devicePixelRatio || 1) } = {}) {
  if (!pick || pick.from === 'default' || !pick.fields) return null;
  const catalog = await loadCatalog();
  let look = resolveLook(pick.fields, catalog);
  if (!pick.patchHoodie && lookKey(look) === lookKey(resolveLook({}, catalog))) return null;
  if (pick.patchHoodie) look = withPatchHoodie(look);
  const prep = await prepareLook(look);
  const { sheets } = await bakeLook(prep, scale, { sheets: WALK_SHEETS, budgetMs: 6 });
  const textures = {};
  const defs = {};
  for (const name of WALK_SHEETS) {
    const { canvas, def } = sheets[name];
    const source = new PIXI.CanvasSource({ resource: canvas, resolution: scale, scaleMode: 'linear' });
    textures[name] = Array.from({ length: def.cells }, (_, i) => new PIXI.Texture({ source, frame: new PIXI.Rectangle((i % def.cols) * def.fw, Math.floor(i / def.cols) * def.fh, def.fw, def.fh) }));
    defs[name] = def;
  }
  return { from: pick.from, textures, defs };
}
