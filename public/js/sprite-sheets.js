import { drawnSources, noteSheetGrid, pointAtPart, preloadSource } from './sprite-hires.js?v=f1632931';
import { touchSources } from './upload-pump.js?v=d79e2717';
import { frameTexture, loadTexture, whenLoaded, textureFromUrl } from './textures.js?v=8d7a8f4e';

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
 * Heli Kitties where none live), held decoded for nothing. Lazy, a sheet is ready at once on its
 * placeholder and loads the first time one of its frames is drawn (js/textures.js installLazyWake).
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
  const textures = new Map();
  /** path -> the frame Textures cut from it (they move with its sharp copy's bands). */
  const cut = new Map();
  const framesOfPath = (path) => () => [...(cut.get(path) || [])];
  return {
    load(def) {
      if (bases.has(def.path)) return Promise.resolve(bases.get(def.path));
      if (lazySheets && !loads.has(def.path)) {
        const source = textureFromUrl(def.path, { raw: true, lazy: true }).source;
        bases.set(def.path, source);
        return Promise.resolve(source);
      }
      if (!loads.has(def.path)) {
        loads.set(
          def.path,
          loadTexture(def.path, { raw: true })
            .then((texture) => {
              bases.set(def.path, texture.source);
              return texture.source;
            })
            .catch(() => null)
        );
      }
      return loads.get(def.path);
    },
    loadAll(defs) {
      return Promise.all(defs.map((def) => this.load(def)));
    },
    ready(def) {
      return bases.has(def.path);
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
