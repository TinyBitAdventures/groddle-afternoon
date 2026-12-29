/**
 * STREET EXTENSIONS (root R34; Austin's rulings 2026-12-02 on the street-ends decision page): past a
 * street's right end, where the Modern camera shows the drawer's width of world beside the Social
 * drawer, each street carries on in its own Tiny Speck art, stored as data. Ours: Glitch never drew
 * past a location's end (its view stopped beside a 300 px right column, TSMainView.as
 * resizeToStage), so these placements are an invention (inventions.json street-extensions); every
 * picture in them is Tiny Speck's own deco from the same street's same layer.
 *
 * Data: one file per street, `assets/street-ext/<tsid>.json`, written by tools/street-ext/build.mjs
 * (generated once from the street's own decos; `--check` in the suite) or copied from a hand override
 * (tools/street-ext/hand/<tsid>.json, the hand pass). `assets/street-ext/index.json` lists the
 * streets that have one, so a street without one costs no fetch and keeps the v0.90.0 edge. Shape:
 *
 *   { v: STREET_EXT_FORMAT, tsid, made: 'generated' | 'hand', builder, street: <8 hex of the street
 *     file>, right: { w, fade, groundTop, shift, dy, backstop: [y, ...], flags: [],
 *     layers: { <layer id>: [deco, ...] }, cut?: [<layer id>, ...] } }
 *
 * Each deco is a street deco ({ sprite, x, y, w, h, z, r?, flip? }) in its layer's own coordinates
 * (the middleground's world x/y, a parallax layer's local x/y). street-render draws a layer's list
 * as a layer of its own just behind it, clipped at the layer's end (EXT_CLIP), so a copy reaching
 * back over the street never shows there. Decos only: no platforms, walls, ladders, boxes or
 * signposts. `shift`/`dy`: how far on the builder copied the end window and how much it lifted it
 * (QA). `backstop`: the ground's top past the end every w / (n - 1) px from the end (street y);
 * street-render fills under it, behind every layer, in the ground's colour. `cut` (END CUT, #940,
 * only on the streets tools/street-ext/cut.json lists): layers whose own art past the end is clipped
 * at it while the end shows, their copies joined at the end itself.
 *
 * The streets narrower than some views are not extended at their ends there: they magnify to fill
 * the window (Austin 2026-12-03, as Glitch: js/location-view.js computerStage fillNarrow).
 */
import { createKeptCache } from './late-art.js?v=4b9015ba';

/** The data's shape; a file of another version is ignored (the street keeps its old edge). */
export const STREET_EXT_FORMAT = 1;

/** World px past the right end an extension covers: every screen measured (a sideways phone with the drawer open reaches 455). */
export const STREET_EXT_W = 480;

/** World px over which the far end of an extension fades into the street's sky and ground colours. */
export const STREET_EXT_FADE = 160;

/** Where the files live under public/. */
export const STREET_EXT_DIR = 'assets/street-ext';

/**
 * View widths (world px) the camera takes (Austin's 1000 px window to 1920 Wide, the sideways
 * phones' 1174 to 1300 and the closest pinch's 760): a layer wider or narrower than its street
 * slides faster or slower than the camera, so past its end it needs more or less of its own px.
 */
export const STREET_EXT_VIEW_WIDTHS = Object.freeze([760, 1000, 1174, 1300, 1366, 1440, 1536, 1680]);

/**
 * PURE: how many of a layer's own px an extension of `extW` world px needs past the layer's end.
 * A layer the street's width moves with the camera: extW. A wider one (a front layer, 724 streets)
 * slides faster: at the camera's furthest the view runs extW x (lw - vpW) / (W - vpW) of its px past
 * its end (street-render parallaxLayerOffset), the most over STREET_EXT_VIEW_WIDTHS, at most twice extW.
 */
export function extLayerWidth(lw, streetW, extW = STREET_EXT_W) {
  const w = Number(lw) || 0;
  const W = Number(streetW) || 0;
  if (!(w > 0) || !(W > 0)) return 0;
  if (Math.abs(w - W) < 1) return extW;
  let most = 0;
  for (const vpW of STREET_EXT_VIEW_WIDTHS) {
    if (!(W > vpW) || !(w > vpW)) continue;
    most = Math.max(most, (extW * (w - vpW)) / (W - vpW));
  }
  return Math.ceil(Math.min(2 * extW, most));
}

/** PURE: an extension file that this game can draw for `street` (its version, its street, its right end). */
export function usableStreetExt(ext, street) {
  if (!ext || typeof ext !== 'object' || ext.v !== STREET_EXT_FORMAT) return false;
  if (street?.tsid && ext.tsid && ext.tsid !== street.tsid) return false;
  const right = ext.right;
  if (!right || typeof right !== 'object' || !right.layers || typeof right.layers !== 'object') return false;
  // An end the builder could only fade (a unique structure: flags 'fade-only') keeps its old edge till the hand pass.
  return Object.values(right.layers).some((list) => Array.isArray(list) && list.length > 0);
}

/**
 * PURE (END CUT, #940): whether the extension names the layer in `right.cut`: the layer's own art
 * that hangs past its end is clipped there (street-render EXT_END_CLIP), its copies joined at the end.
 */
export function extCutsLayer(ext, layerId) {
  const cut = ext?.right?.cut;
  return Array.isArray(cut) && cut.includes(layerId);
}

/** PURE: the extension decos one layer draws (an empty list when it has none). */
export function extDecosFor(ext, layerId) {
  const list = ext?.right?.layers?.[layerId];
  return Array.isArray(list) ? list : [];
}

/**
 * #2031: semi-transparent atmospheric light/glow decos that sit straddling the sharp `extClip` line
 * at `x = lw` get sliced vertically into a glowing bar (Chilling Light `light_shafts_blue_bottom`,
 * plus 126 sibling shafts/pools/spots whose peak alpha is under build.mjs's 128 solid threshold).
 */
export const EXT_LIGHT_DECO = /^(?:light_shafts|light_spot|.*_light_pool|.*shaft_light|.*_light_blur)/i;

/** PURE (#2031): true when an extension deco is a soft light/glow overlay sliced by the layer clip at `lw`. */
export function isStraddlingExtLightDeco(deco, lw, boundsL = 0, localLayer = true) {
  if (!deco || !EXT_LIGHT_DECO.test(String(deco.sprite || ''))) return false;
  const w = Math.abs(Number(deco.w) || 0);
  if (!(w > 0) || !(lw > 0)) return false;
  const cx = localLayer ? Number(deco.x) || 0 : (Number(deco.x) || 0) - (Number(boundsL) || 0);
  return cx - w / 2 < lw - 2 && cx + w / 2 > lw;
}

/** PURE: the fade's span in street x: from the extension's far end less its fade, to its far end. */
export function extFadeSpan(ext, streetW) {
  const W = Number(streetW) || 0;
  const w = Math.max(0, Number(ext?.right?.w) || STREET_EXT_W);
  const fade = Math.max(1, Math.min(w, Number(ext?.right?.fade) || STREET_EXT_FADE));
  return { x0: W + w - fade, x1: W + w };
}

/**
 * The index, fetched once it answers. R77: a failed fetch is not kept for the session (every street
 * then kept its old edge until a reload); a later street asks again after a wait (js/late-art.js).
 */
const indexLoad = createKeptCache(async (url, landed, fetchImpl) => {
  const res = await fetchImpl(url);
  return res.ok ? res.json() : null;
});

/** Tests: forget the loaded index. */
export function resetStreetExtIndex() {
  indexLoad.clear();
}

/** #818: how long a street load waits on its extension's files before it goes on without them. */
export const STREET_EXT_WAIT_MS = 2000;

/** The promise's value, or null once it fails or `ms` pass (it keeps running; a later wait gets it). */
function settledOrNull(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
  });
}

/**
 * The street's extension, or null (none listed, a failed or stalled fetch, another version): the
 * street then keeps its v0.91.0 edge. The index is fetched once; data-urls keys both URLs. Never
 * throws, and never holds a street load more than `waitMs` per file (#818).
 */
export async function loadStreetExt(street, fetchImpl = globalThis.fetch, { waitMs = STREET_EXT_WAIT_MS } = {}) {
  const tsid = street?.tsid;
  if (!tsid || typeof fetchImpl !== 'function') return null;
  const index = await settledOrNull(indexLoad.get(`${STREET_EXT_DIR}/index.json`, fetchImpl), waitMs);
  if (!index?.streets?.[tsid]) return null;
  const ext = await settledOrNull((async () => {
    const res = await fetchImpl(`${STREET_EXT_DIR}/${tsid}.json`);
    return res.ok ? res.json() : null;
  })(), waitMs);
  return ext && usableStreetExt(ext, street) ? ext : null;
}
