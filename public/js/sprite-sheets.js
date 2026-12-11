import { drawnSources, noteSheetGrid, pointAtPart, preloadSource } from './sprite-hires.js?v=765de892';
import { touchSources } from './upload-pump.js?v=93c3c2ff';
import { frameTexture, isLoaded, keepRetrying, loadKeptTexture, whenLoaded, textureFromUrl } from './textures.js?v=0b52501e';

/**
 * Grid sprite-sheet slicing for feature modules (foxes, Heli Kitties).
 * A sheet def is { path, fw, fh, cols, frames, first? }: fixed fw×fh cells read
 * left to right, top to bottom, `frames` populated cells starting at `first`.
 * Cells are sliced exactly; atlases are never alpha-trimmed.
 */

/** Pixel rect of cell `index` (0-based within the populated run). */
export function cellRect(def, index) {
  const i = (def.first || 0) + index;
  const col = i % def.cols;
  const row = Math.floor(i / def.cols);
  return { x: col * def.fw, y: row * def.fh, w: def.fw, h: def.fh };
}

/** The texture cache key of one cell: its file and pixel rect (1x units). */
export function textureKey(path, rect) {
  return `${path}#${rect.x},${rect.y},${rect.w},${rect.h}`;
}

/** Frames per Pixi tick (60 Hz) for a clip authored at `fps`. */
export function pixiSpeed(fps = 30) {
  return fps / 60;
}

/**
 * G663 (lite mode, phones): features load their sheets on every street (the Rook's head, foxes and
 * Heli Kitties where none live), held decoded for nothing. Lazy, a sheet is known at once on its
 * placeholder (`has`, `frames` for a sprite being made) and loads the first time one of its frames
 * is drawn (js/textures.js installLazyWake), or when `want`/`clip` ask for it.
 * #1006: it is `ready` only once its picture has landed, and `clip` (a clip switch on a creature
 * already drawn) hands out nothing until then, so the creature keeps the clip it shows instead of
 * blinking out on the 1x1 placeholder while the new sheet loads.
 */
let lazySheets = false;
export function setLazySheets(on) {
  lazySheets = Boolean(on);
}

/**
 * A small loader bound to one PIXI namespace. Sheets load once; textures are
 * cached per (path, cell rectangle), so two clips cutting one file from
 * different start cells (`first`) or grids never share frames (G281).
 */
export function createSheetLoader(PIXI) {
  const bases = new Map();
  const loads = new Map();
  /** R77: sheets whose late landing is listened for (one listener a sheet). */
  const watching = new Set();
  const textures = new Map();
  /** path -> the frame Textures cut from it (they move with its sharp copy's bands). */
  const cut = new Map();
  const framesOfPath = (path) => () => [...(cut.get(path) || [])];
  return {
    load(def) {
      if (bases.has(def.path)) return Promise.resolve(bases.get(def.path));
      if (lazySheets && !loads.has(def.path)) {
        const source = textureFromUrl(def.path, { raw: true, lazy: true }).source;
        // R77 (#1111): a lazy sheet whose load fails asks again by itself; its frames fill in place.
        keepRetrying(source);
        bases.set(def.path, source);
        return Promise.resolve(source);
      }
      if (!loads.has(def.path)) {
        // R77 (#1111): a failed load is not kept as final. The next load() asks again, the source
        // retries by itself, and once it lands the sheet is known (has, ready, frames) to every caller.
        const watch = !watching.has(def.path);
        if (watch) watching.add(def.path);
        const take = (texture) => {
          watching.delete(def.path);
          if (!bases.has(def.path)) bases.set(def.path, texture.source);
          loads.set(def.path, Promise.resolve(bases.get(def.path)));
        };
        loads.set(
          def.path,
          loadKeptTexture(def.path, { raw: true }, watch ? take : null).then((texture) => {
            if (!texture) {
              loads.delete(def.path);
              return null;
            }
            if (!bases.has(def.path)) bases.set(def.path, texture.source);
            return bases.get(def.path);
          })
        );
      }
      return loads.get(def.path);
    },
    loadAll(defs) {
      return Promise.all(defs.map((def) => this.load(def)));
    },
    /** Known (a lazy sheet on its placeholder counts): the old `ready`, for what only needs it registered. */
    has(def) {
      return bases.has(def.path);
    },
    /** #1006: its picture is there (a lazy sheet once loaded). */
    ready(def) {
      const base = bases.get(def.path);
      return Boolean(base) && isLoaded(base);
    },
    /**
     * #1006: wanted soon (a clip switch coming, a creature on this street): starts a lazy sheet's
     * load; resolves with its source once the picture is there, or null when it cannot load.
     */
    want(def) {
      const loading = this.load(def);
      const settle = (base) => {
        if (!base) return null;
        return isLoaded(base) ? base : whenLoaded(base).then(() => base, () => null);
      };
      // A lazy sheet is registered at once: woken now, not a microtask on.
      return bases.has(def.path) ? Promise.resolve(settle(bases.get(def.path))) : loading.then(settle);
    },
    /**
     * #1006: the frames to switch a shown sprite to: its frames once the sheet's picture is there,
     * else none (the caller keeps the clip it shows) and the load starts, so a later call has them.
     */
    clip(def) {
      if (this.ready(def)) return this.frames(def);
      this.want(def).catch(() => null);
      return [];
    },
    /** The loaded TextureSource of a sheet, or null. */
    source(def) {
      return bases.get(def.path) || null;
    },
    frames(def) {
      const base = bases.get(def.path);
      if (!base) return [];
      // R59b: the sharp copy comes on first draw (js/sprite-hires.js installHiresFirstDraw), sized
      // by how big the frames are drawn, not here when a clip is chosen; the grid lets it come in
      // bands of whole rows, a few MB a frame.
      noteSheetGrid(base, def, framesOfPath(def.path));
      const out = [];
      for (let i = 0; i < def.frames; i += 1) {
        const r = cellRect(def, i);
        const key = textureKey(def.path, r);
        if (!textures.has(key)) {
          const texture = frameTexture(base, new PIXI.Rectangle(r.x, r.y, r.w, r.h));
          textures.set(key, texture);
          if (!cut.has(def.path)) cut.set(def.path, new Set());
          cut.get(def.path).add(texture);
          // Cut after the copy's bands arrived: drawn from its band at once.
          if (base.hiresParts) pointAtPart(base, texture);
        }
        out.push(textures.get(key));
      }
      return out;
    },
    /**
     * R59b: load `defs` and put each one's copy for the size it will be drawn at
     * (`drawScale(def)`: stage px per 1x art px) on the GPU ahead of its first draw, spread over
     * frames (js/upload-pump.js). Resolves once all are there. Not in lite mode (setLazySheets).
     */
    preload(defs, { drawScale = () => 0 } = {}) {
      // G663 lite mode (phones): only what is drawn is held; their 1x sheets are small to upload.
      if (lazySheets) return Promise.resolve([]);
      return Promise.all(defs.map((def) => this.load(def).then((base) => {
        if (!base) return false;
        this.frames(def);
        return preloadSource(base, def.path, whenLoaded, { drawScale: Number(drawScale(def)) || 0 });
      })));
    },
    /** Keep `defs`' GPU copies (and their bands) from Pixi's texture GC while they may be drawn any moment. */
    keepAlive(defs) {
      const list = [];
      for (const def of defs) list.push(...drawnSources(bases.get(def.path)));
      touchSources(list);
    },
  };
}
