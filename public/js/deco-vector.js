/**
 * Playing decos drawn from their vector timeline (tools/deco-pipeline/vector.py, Austin 2026-12-06).
 *
 * A playing deco's frame strip (js/deco-anim.js) holds every frame of its loop as a picture, so
 * its resolution is what the byte budget leaves: Hell One's yelling stone face had 0.79 texels per
 * world px and the grass hanging over Mahatam Audarika 0.28, soft and speckled on a Retina screen.
 * Flash drew them as vectors. The decos in js/deco-vector-list.js also ship their timeline as
 * Tiny Speck's own shapes (assets/decos/vector/<name>.json: each look a list of shapes under
 * their matrices), and here a street draws the look its clock is on into one render texture at
 * the screen's need, anti-aliased (MSAA), whenever the look changes:
 * - one clip per deco, layer and size band (placements within about 2x of each other share one
 *   texture; a much smaller one gets its own, so no copy shrinks more than that);
 * - the texture has the still's logical size, so a placement keeps its anchor, size and flip;
 * - a layer whose colour is baked into its decos (street-render bakeLayerColour) gets that colour
 *   through the same filter (flashColorMatrixFilter) when the look is drawn, as a bake recolours a
 *   still; a layer still on its live filter gets it there;
 * - the clock is the street's (js/deco-anim.js clockFrame), so the loop keeps Flash's timing;
 * - off screen (every placement culled) nothing is drawn; a resolution change redraws at the new
 *   need; a lost WebGL context draws again on the next tick.
 * The strip stays the fallback: blurred layers (baked at their own density), the canvas renderer
 * and a timeline that fails to load all play the strip as before.
 */
import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { createKeptCache } from './late-art.js?v=4b9015ba';
import { VECTOR_DECOS } from './deco-vector-list.js?v=925dc5ab';
import { clockFrame } from './deco-anim.js?v=2c1be94d';
import { wantsHiresDecos } from './deco-hires.js?v=b65efcdf';

export const VECTOR_BASE = 'assets/decos/vector/';
/** Largest side of a clip's texture in device px (every WebGL 2 GPU takes 4096). */
export const VECTOR_MAX_SIDE = 4096;
/** Placements share a clip while within this factor of its largest (the copy is drawn smaller). */
export const VECTOR_BAND = 2;
/** A clip redraws at a new resolution when the need moves this much (window resizes, zoom). */
export const VECTOR_RES_SLACK = 1.15;

/** Is `name` drawn from its vector timeline where it plays? */
export function isVectorDeco(name) {
  return VECTOR_DECOS.has(name);
}

/** Device px a placement may spend on one texel of its strip before the vector clip takes over. */
export const VECTOR_STRIP_SLACK = 1.25;

/**
 * Does this placement draw its vector clip rather than its strip? Only where the strip it would play
 * (js/deco-anim.js pickStrip: the 3x one near and unblurred above HIRES_DECO_SCALE, else the 2x one)
 * gives fewer than resolution / VECTOR_STRIP_SLACK texels per world px; blurred layers keep the
 * strip (baked at their own density). `deco`: the placement (its w and h).
 */
export function wantsVector(name, deco, resolution, { far = false, blur = 0 } = {}) {
  const row = VECTOR_DECOS.get(name);
  if (!row || blur > 0) return false;
  const [, , res2, res3, w, h] = row;
  const scale = placementScale(deco, [w, h]);
  const res = res3 > 0 && !far && wantsHiresDecos(resolution) ? res3 : res2;
  return (res / Math.max(1e-3, scale)) * VECTOR_STRIP_SLACK < resolution;
}

/** Can this renderer draw vector clips (render textures)? The canvas fallback cannot. */
export function vectorRenderer(renderer) {
  const name = String(renderer?.name || '').toLowerCase();
  return Boolean(renderer) && (name === 'webgl' || name === 'webgpu');
}

/**
 * The decos' vector timelines by URL. R77: a failed fetch is not kept for the session (the next
 * street's ask after a wait fetches again, js/late-art.js createKeptCache); meanwhile the strip plays.
 */
const data = createKeptCache((url) => fetchRetry(url).then((res) => (res.ok ? res.json() : null)));
/** The deco's vector timeline (a promise; null when this try failed, and the next ask after a wait tries again). */
export function loadVectorData(name, base = VECTOR_BASE) {
  return data.get(`${base}${name}.json`);
}

/** Logical px per still px a placement draws at (its size over the still's). */
export function placementScale(deco, size) {
  const sx = Math.abs(Number(deco?.w) || 0) / (size?.[0] || 1);
  const sy = Math.abs(Number(deco?.h) || 0) / (size?.[1] || 1);
  return Math.max(sx, sy) || 1;
}

/** The size band a placement's scale falls in (clips are shared within a band). */
export function scaleBand(scale) {
  return Math.round(Math.log(Math.max(1e-3, scale)) / Math.log(VECTOR_BAND));
}

/**
 * Texels per logical px a clip's texture needs: its largest placement's scale times the renderer's
 * resolution, capped so neither side passes `maxSide` device px.
 */
export function clipResolution(scale, resolution, size, maxSide = VECTOR_MAX_SIDE) {
  const want = Math.max(0.25, scale * Math.max(0.25, resolution));
  const cap = maxSide / Math.max(1, size[0], size[1]);
  return Math.min(want, cap);
}

/**
 * The vector clips of one street: `attach(spr, name, opts)` hands a placement to its clip, `tick(now)`
 * draws each clip's look when it changes, `destroy()` frees them. `resolution()` is the street's
 * draw resolution now.
 */
export function createVectorClips(PIXI, renderer, {
  clock = performance.now(),
  resolution = () => renderer?.resolution || 1,
  // The layers' own colour filter (street-render flashColorMatrixFilter: Flash's clamping on see-through art).
  colourFilter = (matrix) => Object.assign(new PIXI.ColorMatrixFilter(), { matrix }),
} = {}) {
  const clips = new Map();
  const stats = { clips: 0, draws: 0, users: 0 };

  /** Build (once) the shape a look draws. */
  const shapeContext = (clip, i) => {
    if (!clip.contexts[i]) {
      clip.contexts[i] = new PIXI.GraphicsContext().svg(`<svg xmlns="http://www.w3.org/2000/svg">${clip.data.shapes[i]}</svg>`);
    }
    return clip.contexts[i];
  };

  const holderFor = (clip, look) => {
    let holder = clip.holders.get(look);
    if (!holder) {
      holder = new PIXI.Container();
      for (const [shape, a, b, c, d, tx, ty] of clip.data.looks[look]) {
        const g = new PIXI.Graphics(shapeContext(clip, shape));
        g.setFromMatrix(new PIXI.Matrix(a, b, c, d, tx, ty));
        holder.addChild(g);
      }
      clip.holders.set(look, holder);
    }
    return holder;
  };

  const freeTexture = (clip) => {
    if (clip.texture && !clip.texture.destroyed) clip.texture.destroy(true);
    clip.texture = null;
  };

  const makeTexture = (clip, res) => {
    freeTexture(clip);
    const [w, h] = clip.data.size;
    // Whole device px on both sides: the width sets the resolution, the height rounds to it.
    const r = Math.max(1, Math.round(w * res)) / w;
    const ph = Math.max(1, Math.round(h * r));
    clip.texture = PIXI.RenderTexture.create({ width: w, height: ph / r, resolution: r, antialias: true });
    clip.res = r;
    clip.look = -1;
    for (const spr of clip.users) if (!spr.destroyed) show(clip, spr);
  };

  const show = (clip, spr) => {
    // The placement leaves its baked colour copy: the clip draws the colour itself.
    if (spr.recolour) {
      spr.recolour.entry.users.delete(spr);
      spr.recolour = null;
    }
    spr.texture = clip.texture;
    spr.decoVector?.size?.();
  };

  const colourFor = (clip) => {
    const rc = clip.layer?.recoloured;
    if (!rc) return null;
    if (clip.colourKey !== rc.key || !clip.colourFilter) {
      clip.colourFilter?.destroy?.();
      const f = colourFilter([...rc.colour.matrix]);
      f.antialias = 'on';
      clip.colourFilter = f;
      clip.colourKey = rc.key;
    }
    clip.colourFilter.resolution = clip.res;
    return clip.colourFilter;
  };

  const draw = (clip, look) => {
    const holder = holderFor(clip, look);
    const [w, h] = clip.data.size;
    const [sw, sh] = clip.data.stage;
    holder.scale.set(w / sw, h / sh);
    const colour = colourFor(clip);
    holder.filters = colour ? [colour] : null;
    renderer.render({ container: holder, target: clip.texture, clear: true });
    holder.filters = null;
    clip.look = look;
    clip.drawnKey = clip.colourKey;
    clip.drawnColour = Boolean(colour);
    stats.draws += 1;
  };

  /**
   * Hand placement `spr` (showing its still) to the clip of deco `name` on `layer`; `deco` is the
   * placement (its w and h), `size(spr)` re-applies its size. `fallback()` plays the strip instead
   * when the timeline does not load. Returns the clip.
   */
  const attach = (spr, name, { layer, deco, size = () => {}, fallback = () => {} } = {}) => {
    const st = VECTOR_DECOS.get(name);
    // Bands need the still's size; until the timeline is in, the placement's own w and h place it.
    const key = `${name}|${layer?.uid ?? ''}`;
    let group = clips.get(key);
    if (!group) {
      group = { name, layer, bands: new Map(), pending: [], data: null, failed: false };
      clips.set(key, group);
      loadVectorData(name).then((json) => {
        group.data = json;
        if (!json || !st) group.failed = true;
        for (const p of group.pending) place(group, p);
        group.pending.length = 0;
      });
    }
    const entry = { spr, deco, size, fallback };
    spr.decoVector = { name, ready: false };
    if (group.data || group.failed) place(group, entry);
    else group.pending.push(entry);
    return group;
  };

  const place = (group, { spr, deco, size, fallback }) => {
    if (spr.destroyed) return;
    if (group.failed || !group.data) {
      spr.decoVector = null;
      fallback();
      return;
    }
    const scale = placementScale(deco, group.data.size);
    const band = scaleBand(scale);
    let clip = group.bands.get(band);
    if (!clip) {
      clip = {
        name: group.name, layer: group.layer, data: group.data, users: new Set(), scale: 0, res: 0, texture: null,
        contexts: [], holders: new Map(), look: -1, colourKey: null, colourFilter: null,
      };
      group.bands.set(band, clip);
      stats.clips += 1;
    }
    clip.users.add(spr);
    clip.scale = Math.max(clip.scale, scale);
    spr.decoVector = { name: group.name, ready: true, clip, size };
    stats.users += 1;
    const res = clipResolution(clip.scale, resolution(), clip.data.size);
    if (!clip.texture || Math.abs(Math.log(res / clip.res)) > Math.log(VECTOR_RES_SLACK)) makeTexture(clip, res);
    else show(clip, spr);
    // Drawn at once, so a view nobody culls (a snapshot, the map maker) shows the deco too.
    if (clip.look < 0) draw(clip, lookAt(clip, performance.now()));
  };

  const lookAt = (clip, now) => clip.data.seq[clockFrame(now, clock, clip.data.frames, clip.data.loopFrom)] ?? 0;

  /** Draw each clip's look where it changed (and a placement is on screen). */
  const tick = (now = performance.now()) => {
    const r = resolution();
    for (const group of clips.values()) {
      for (const clip of group.bands.values()) {
        let near = false;
        for (const spr of clip.users) {
          if (spr.destroyed) {
            clip.users.delete(spr);
            continue;
          }
          if (!spr.culled && spr.visible !== false) near = true;
        }
        if (!near || !clip.texture) continue;
        const res = clipResolution(clip.scale, r, clip.data.size);
        if (Math.abs(Math.log(res / clip.res)) > Math.log(VECTOR_RES_SLACK)) makeTexture(clip, res);
        const look = lookAt(clip, now);
        const colourKey = clip.layer?.recoloured?.key ?? null;
        if (look !== clip.look || colourKey !== (clip.drawnColour ? clip.drawnKey : null)) draw(clip, look);
      }
    }
  };

  /** A lost WebGL context empties render textures: draw every clip again on the next tick. */
  const redraw = () => {
    for (const group of clips.values()) for (const clip of group.bands.values()) clip.look = -1;
  };

  const destroy = () => {
    for (const group of clips.values()) {
      for (const clip of group.bands.values()) {
        freeTexture(clip);
        for (const holder of clip.holders.values()) holder.destroy({ children: true });
        for (const ctx of clip.contexts) ctx?.destroy?.();
        clip.colourFilter?.destroy?.();
      }
    }
    clips.clear();
  };

  /** QA: each clip's deco, placements, texture size and look. */
  const report = () => [...clips.values()].flatMap((group) => [...group.bands.entries()].map(([band, clip]) => ({
    name: clip.name,
    band,
    users: [...clip.users].filter((s) => !s.destroyed).length,
    scale: +clip.scale.toFixed(3),
    res: +clip.res.toFixed(3),
    px: clip.texture ? [clip.texture.source.pixelWidth, clip.texture.source.pixelHeight] : null,
    look: clip.look,
    coloured: Boolean(clip.drawnColour),
  })));

  return { attach, tick, redraw, destroy, report, stats };
}
