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
 *     layers: { <layer id>: [deco, ...] } } }
 *
 * Each deco is a street deco ({ sprite, x, y, w, h, z, r?, flip? }) in its layer's own coordinates
 * (the middleground's world x/y, a parallax layer's local x/y). street-render draws a layer's list
 * as a layer of its own just behind it, clipped at the layer's end (EXT_CLIP), so a copy reaching
 * back over the street never shows there. Decos only: no platforms, walls, ladders, boxes or
 * signposts. `shift`/`dy`: how far on the builder copied the end window and how much it lifted it
 * (QA). `backstop`: the ground's top past the end every w / (n - 1) px from the end (street y);
 * street-render fills under it, behind every layer, in the ground's colour.
 *
 * The 21 streets narrower than some views are FRAMED where they sit centred (Austin: like Glitch's
 * grey page margins, not extended): narrowFrameRect below, drawn by game.js.
 */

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

/** PURE: the extension decos one layer draws (an empty list when it has none). */
export function extDecosFor(ext, layerId) {
  const list = ext?.right?.layers?.[layerId];
  return Array.isArray(list) ? list : [];
}

/** PURE: the fade's span in street x: from the extension's far end less its fade, to its far end. */
export function extFadeSpan(ext, streetW) {
  const W = Number(streetW) || 0;
  const w = Math.max(0, Number(ext?.right?.w) || STREET_EXT_W);
  const fade = Math.max(1, Math.min(w, Number(ext?.right?.fade) || STREET_EXT_FADE));
  return { x0: W + w - fade, x1: W + w };
}

let indexLoad = null;

/** Tests: forget the loaded index. */
export function resetStreetExtIndex() {
  indexLoad = null;
}

/**
 * The street's extension, or null (none listed, a failed fetch, another version): the street then
 * keeps its v0.90.0 edge. The index is fetched once; data-urls keys both URLs.
 */
export async function loadStreetExt(street, fetchImpl = globalThis.fetch) {
  const tsid = street?.tsid;
  if (!tsid || typeof fetchImpl !== 'function') return null;
  indexLoad ||= (async () => {
    try {
      const res = await fetchImpl(`${STREET_EXT_DIR}/index.json`);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  })();
  const index = await indexLoad;
  if (!index?.streets?.[tsid]) return null;
  try {
    const res = await fetchImpl(`${STREET_EXT_DIR}/${tsid}.json`);
    if (!res.ok) return null;
    const ext = await res.json();
    return usableStreetExt(ext, street) ? ext : null;
  } catch {
    return null;
  }
}

/** Glitch's page colour round the location view (LayoutModel.as bg_color). */
export const NARROW_FRAME_COLOUR = 0xe6ecee;
/** The location view's rounded corners, in screen px (LayoutModel.as loc_vp_elipse_radius 6, TSMainView.as 1303). */
export const NARROW_FRAME_RADIUS_CSS = 6;

/**
 * PURE (the 21 narrow streets, Austin 2026-12-02: framed like Glitch's grey page margins): where the
 * page colour stands when a street narrower than the view sits centred (game.js
 * cameraTargetForPlayer). Glitch kept its location view at most 1000 px and painted its page colour
 * in the gutters either side (TSMainView.as resizeToStage 1228-1263), with the view's corners
 * rounded. In world px: the hole is the street's width over the whole canvas height from the camera
 * down, corners rounded by NARROW_FRAME_RADIUS_CSS screen px; null when the street fills the view.
 */
export function narrowFrameRect({ worldW, viewW, camY, viewH, cssPerWorld = 1, pad = 4096 }) {
  const W = Number(worldW) || 0;
  const vw = Number(viewW) || 0;
  if (!(W > 0) || !(vw > W + 0.5)) return null;
  const y = Number(camY) || 0;
  const h = Math.max(1, Number(viewH) || 0);
  const r = NARROW_FRAME_RADIUS_CSS / Math.max(0.05, Number(cssPerWorld) || 1);
  return { outer: { x: -pad, y: y - pad, w: W + 2 * pad, h: h + 2 * pad }, hole: { x: 0, y, w: W, h, r } };
}
