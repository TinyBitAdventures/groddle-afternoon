/**
 * Image textures by URL for Pixi 8.
 *
 * Pixi 8's Texture.from(url) only reads the Assets cache; it never starts a
 * load. The game builds sprites synchronously from URLs everywhere (sheets
 * are cut before their image arrives), so this module hands out a Texture at
 * once and fills its TextureSource in place when the image has decoded:
 * Textures cut from it keep their frames, sprites resize, and the GPU copy is
 * re-uploaded on the source's resize event.
 *
 * - textureFromUrl(url) / sourceFromUrl(url): cached per URL, never null.
 * - loadTexture(url) resolves once loaded (rejects on a failed load).
 * - isLoaded / onLoaded / whenLoaded work on a Texture or TextureSource;
 *   sources not made here (canvases, render textures) count as loaded.
 * - A URL with `@3x` in its file name gets resolution 3 (logical size
 *   unchanged), like Pixi's own resolver; addUrlRoute() registers the 3x
 *   routes for pack icons and sprite sheets (js/icon-hires.js,
 *   js/sprite-hires.js).
 * - `{ raw: true }` skips the routes (a sheet a loader upgrades itself), except routes added with
 *   `{ raw: true }`: those move where a file lives rather than pick its resolution (a level builder
 *   draft's new art, served from /builder-art/), so they apply to every URL.
 * - SVG files and data URLs are rasterised to a canvas, at { width, height }
 *   or { scale } when given (Pixi 7's SVGResource options).
 * - Image sources are garbage collected on the GPU by Pixi when unused for a
 *   while (ImageSource.autoGarbageCollect); the decoded image stays here.
 * - R30 (#577/#578): a picture from this cache is shared by every module that asked for its URL, so
 *   none of them may free it with `.destroy()` (tests/r30-cached-frees.test.js holds the line). A
 *   module that wants to free a sheet when done takes it with holdSource / holdTexture /
 *   loadHeldTexture and gives it back with releaseTexture, which frees it only once every hold is
 *   given back and nobody took it through the plain calls. A freed picture is never handed out again:
 *   the next ask loads it afresh.
 * - #768: a picture whose request never answers (no load, no error) counts as failed after its time
 *   limit (js/load-retry.js loadTimeoutFor: 20 s, doubled each try) and is asked for again by itself
 *   after RETRY_WAIT_MS, so a house built once still fills in.
 * - R77 (#1111): a sheet a module keeps in a cache of its own is loaded with loadKeptTexture (or
 *   marked with keepRetrying): any failed load of it is asked for again by itself, and the module
 *   hears the picture land (onArrives) instead of keeping the failure as final. A cache of several
 *   pictures by URL is createKeptTextures (js/late-art.js createKeptCache: no failure kept, asked
 *   again after a wait, whenArrives to draw it when it lands).
 */

import { isLoadTimeout, loadTimeoutFor, retryUrl, RETRY_WAITS_MS, timeLimit } from './load-retry.js?v=477aa7a7';
import { createErrorOnce, reportPageError } from './feature-host.js?v=b970334f';
import { onGpu as hasGpuCopy, queueUpload, uploadSource, whenUploadsDrained } from './upload-pump.js?v=93c3c2ff';
import { DECODE_WORKER_URL } from './image-decode-worker.js?v=ea18ca62';
import { createByteLru } from './byte-lru.js?v=3c09d03e';
import { createKeptCache } from './late-art.js?v=4b9015ba';

/** @type {Map<string, any>} url -> TextureSource */
const sources = new Map();
/** @type {Map<string, any>} url -> Texture */
const textures = new Map();
/** @type {Map<string, (url: string) => string|null>} */
const routes = new Map();
/** The routes that apply to raw URLs too (addUrlRoute's `raw`). */
const rawRoutes = new Set();

const LOAD = Symbol('groddleLoad');

function pixi() {
  return globalThis.PIXI;
}

/**
 * Register a URL rewrite (e.g. a 3x route); later routes see earlier results. `raw: true` makes
 * it apply to `{ raw: true }` loads as well (a file that lives somewhere else, not a resolution).
 */
export function addUrlRoute(name, fn, { raw = false } = {}) {
  routes.set(name, fn);
  if (raw) rawRoutes.add(name);
  else rawRoutes.delete(name);
}



/** The URL actually loaded for `url` after routes (a raw load: only the routes added with `raw`). */
export function routeUrl(url, { raw = false } = {}) {
  let out = String(url);
  for (const [name, fn] of routes) {
    if (raw && !rawRoutes.has(name)) continue;
    const next = fn(out);
    if (next) out = next;
  }
  return out;
}

/** Resolution from an `@2x` / `@3x` / `@0.5x` file name, else 1. */
export function resolutionOfUrl(url) {
  const path = String(url).split('?')[0];
  const m = /@(\d+(?:\.\d+)?)x(?=\.[a-z0-9]+$)/i.exec(path);
  return m ? Number(m[1]) : 1;
}

function isSvg(url) {
  const s = String(url);
  return /^data:image\/svg\+xml/i.test(s) || /\.svg$/i.test(s.split('?')[0]);
}

let placeholder = null;
/**
 * #1000: a CPU-backed 2D context (willReadFrequently) for drawing SVGs and resizing images before
 * uploading them to WebGL/WebGPU. Drawing large SVGs on GPU-backed 2D canvases (e.g. 4096 x 761
 * street decos, ~35 at login) triggers Chrome Skia GPU-process resets on Intel drivers (same class
 * as v0.94's overlay-art.js fix 395d7f4a4b0).
 */
function cpuContext(canvas) {
  return canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
}

function placeholderCanvas() {
  if (!placeholder) {
    placeholder = globalThis.document?.createElement('canvas');
    if (placeholder) {
      placeholder.width = 1;
      placeholder.height = 1;
      // WebGPU's copyExternalImageToTexture refuses a canvas with no context.
      cpuContext(placeholder);
    }
  }
  return placeholder;
}

/** An image decoded from `url`; `signal` (timeLimit's) stops the request when it stalls (#768). */
function decodeImage(url, signal) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(() => resolve(img), () => resolve(img));
      else resolve(img);
    };
    img.onerror = () => reject(new Error(`could not load ${url}`));
    signal?.addEventListener?.('abort', () => {
      img.onload = null;
      img.onerror = null;
      // Drops the request; the next try asks again.
      try { img.src = ''; } catch { /* an image double without a src setter */ }
      reject(signal.reason || new Error(`stopped loading ${url}`));
    }, { once: true });
    img.src = url;
  });
}

/**
 * #1045 (R59e): how pictures are decoded and handed to the GPU (setImagePipeline; game.js turns it on
 * for computers, not lite mode). Firefox on an older AMD PC spent 1 to 2 s of 80 to 450 ms frames on
 * each street change: an <img>'s pixels were decoded again, on the main thread, inside each texture
 * upload (Firefox lets an unseen <img> drop its decoded copy), the uploads all ran in the frame the
 * pictures landed in, and every SVG deco was drawn into its canvas there too.
 * - offThread: a raster file is fetched and decoded to an ImageBitmap off the main thread
 *   (createImageBitmap of the file's Blob), so an upload only copies pixels. Phones keep <img>
 *   (lite mode): WebKit counts an ImageBitmap's pixels in full and may purge an <img>'s (G663).
 * - pump: a picture is filled into its texture through js/upload-pump.js, a few MB a frame, and an
 *   SVG is drawn into its canvas there too; `preUpload(url)` names the pictures whose GPU copy is
 *   made then as well (a street's decos), so the street's first frame uploads nothing.
 */
const pipeline = { offThread: false, pump: false, preUpload: null, via: 'worker' };

/**
 * #1045: how a raster file is decoded off the main thread (`via`, measured 2026-12-06 on 2000x6000
 * sheets, the longest main-thread stall each):
 * - 'worker': fetched and decoded to an ImageBitmap in a decode worker. Chrome: 17 to 33 ms (on the
 *   page itself 117 to 133). Firefox decodes createImageBitmap on the page's thread even when a worker
 *   asks (150 to 167 ms), and an <img> again inside each texture upload (100 to 230 ms).
 * - 'canvas' (Firefox): an <img> decoded by img.decode() (Firefox's decoder threads, 17 to 33 ms on
 *   the page), copied into a canvas in bands of a few MB a frame through the pump, then into an
 *   ImageBitmap (uploads copy it, no decode).
 */
export const DECODE_VIAS = Object.freeze(['worker', 'canvas']);

/** #1045: set the picture pipeline (see `pipeline`); returns the settings now in force. */
export function setImagePipeline({ offThread, pump, preUpload, via } = {}) {
  if (offThread !== undefined) pipeline.offThread = Boolean(offThread) && typeof globalThis.createImageBitmap === 'function' && typeof globalThis.fetch === 'function';
  if (pump !== undefined) pipeline.pump = Boolean(pump);
  if (preUpload !== undefined) pipeline.preUpload = typeof preUpload === 'function' ? preUpload : null;
  if (via !== undefined) pipeline.via = DECODE_VIAS.includes(via) ? via : 'worker';
  return { offThread: pipeline.offThread, pump: pipeline.pump, preUpload: Boolean(pipeline.preUpload), via: pipeline.via };
}

/** #1045: rows copied a frame by copyToCanvas (about half the pump's share, the upload takes the rest). */
export const COPY_BAND_BYTES = 3 * 1024 * 1024;

/**
 * #1045 ('canvas'): a decoded <img> copied into a canvas of its size, in bands of rows
 * (COPY_BAND_BYTES a pump job; software backed, willReadFrequently), then into an ImageBitmap.
 * If Firefox is under memory pressure (no 2D context, a band drawImage throws inside the
 * upload pump, or createImageBitmap fails), release the canvas and keep the <img> intact instead
 * of caching a blank transparent texture for the rest of the session.
 */
async function copyToCanvas(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!(w > 0 && h > 0)) return img;
  let canvas = null;
  let ctx = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    ctx = null;
  }
  const freeCanvas = () => {
    if (!canvas) return;
    canvas.width = 0;
    canvas.height = 0;
  };
  if (!ctx) {
    freeCanvas();
    return img;
  }
  const rows = Math.max(1, Math.floor(COPY_BAND_BYTES / (w * 4)));
  const bands = [];
  for (let y = 0; y < h; y += rows) {
    const bh = Math.min(rows, h - y);
    bands.push(queueUpload(() => {
      ctx.drawImage(img, 0, y, w, bh, 0, y, w, bh);
      return true;
    }, w * bh * 4));
  }
  const drawn = await Promise.all(bands);
  if (!drawn.every(Boolean)) {
    freeCanvas();
    return img;
  }
  const releaseImg = () => {
    // The <img>'s own decoded copy goes now (the replacement holds the pixels), not when it is collected.
    try {
      img.onload = null;
      img.onerror = null;
      img.removeAttribute?.('src');
    } catch { /* a test double without attributes */ }
  };
  // One copy kept: the canvas becomes an ImageBitmap (a plain copy, about 15 ms for 46 MB in Firefox)
  // and lets its pixels go at once. A canvas kept as the picture held them twice in Firefox (its
  // snapshot for each upload beside it): the six-street walk's page reached 6 GB.
  if (typeof globalThis.createImageBitmap !== 'function') {
    releaseImg();
    return canvas;
  }
  const bitmap = await queueUpload(() => createImageBitmap(canvas).catch(() => null), w * h * 4);
  freeCanvas();
  if (!bitmap) return img;
  releaseImg();
  return bitmap;
}

/** #1045: the file at `url` as a Blob (rejects on an HTTP error; `signal` stops it, #768). */
async function fetchImageBlob(url, signal) {
  const res = await fetch(url, { signal, credentials: 'same-origin' });
  if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
  return res.blob();
}

/** #1045: createImageBitmap that gives up when `signal` aborts (the decode itself runs on). */
function bitmapOf(blob, opts, signal) {
  const made = createImageBitmap(blob, { premultiplyAlpha: 'premultiply', ...opts });
  if (!signal) return made;
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason || new Error('stopped'));
    signal.addEventListener?.('abort', () => reject(signal.reason || new Error('stopped')), { once: true });
    made.then(resolve, reject);
  });
}

/**
 * #1045: a raster file decoded off the main thread (an ImageBitmap). A file the browser's
 * createImageBitmap refuses (no such format there) falls back to an <img>; a missing file fails.
 */
async function decodeBitmap(url, signal) {
  const blob = await fetchImageBlob(url, signal);
  try {
    return await bitmapOf(blob, {}, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    return decodeImage(url, signal);
  }
}

/**
 * #1045: the decode workers (js/image-decode-worker.js), made on first use; two, so one big sheet
 * does not hold up a street's decos. A worker that fails to start or errors is given up for good and
 * the page decodes on its own thread (decodeBitmap).
 */
const DECODE_WORKERS = 2;
const workers = { list: [], next: 0, broken: false, seq: 0, pending: new Map(), stats: { asked: 0, done: 0, failed: 0, fellBack: 0 } };

function decodeWorker() {
  if (workers.broken || typeof globalThis.Worker !== 'function') return null;
  if (workers.list.length < DECODE_WORKERS) {
    try {
      const w = new globalThis.Worker(DECODE_WORKER_URL, { type: 'module' });
      w.onmessage = (event) => {
        const answer = event.data || {};
        const job = workers.pending.get(answer.id);
        if (!job) {
          answer.bitmap?.close?.();
          return;
        }
        workers.pending.delete(answer.id);
        job.settle(answer);
      };
      w.onerror = () => {
        workers.broken = true;
        for (const [id, job] of workers.pending) {
          workers.pending.delete(id);
          job.settle({ id, error: 'decode worker failed', status: 0, decode: true });
        }
      };
      workers.list.push(w);
    } catch {
      workers.broken = true;
      return null;
    }
  }
  const w = workers.list[workers.next % workers.list.length];
  workers.next += 1;
  return w;
}

/** #1045 QA: the decode workers' requests (asked, done, failed, fell back to the page). */
export function decodeWorkerStats() {
  return { workers: workers.list.length, broken: workers.broken, waiting: workers.pending.size, ...workers.stats };
}

/**
 * #1045: `url` fetched and decoded to an ImageBitmap in a decode worker (`opts`: createImageBitmap's).
 * Resolves the bitmap; rejects with `.http` set for a missing file, `.fallback` set when the worker
 * could not decode it (the caller decodes on the page instead), or `signal`'s reason when stopped.
 */
function decodeInWorker(url, opts, signal) {
  const w = decodeWorker();
  if (!w) return Promise.reject(Object.assign(new Error('no decode worker'), { fallback: true }));
  const id = ++workers.seq;
  // The worker's own fetch is outside js/data-urls.js's hook, so the URL goes keyed (the data-versions
  // key a page fetch would carry), or a release's changed picture loads stale in Firefox.
  const keyed = typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url;
  const abs = new URL(keyed, globalThis.document?.baseURI || globalThis.location?.href).href;
  workers.stats.asked += 1;
  return new Promise((resolve, reject) => {
    let stopped = false;
    workers.pending.set(id, {
      settle(answer) {
        if (stopped) {
          answer.bitmap?.close?.();
          return;
        }
        if (answer.bitmap) {
          workers.stats.done += 1;
          resolve(answer.bitmap);
          return;
        }
        workers.stats.failed += 1;
        reject(Object.assign(new Error(answer.error || `could not load ${url}`), answer.status ? { http: answer.status } : { fallback: true }));
      },
    });
    signal?.addEventListener?.('abort', () => {
      stopped = true;
      // The answer still comes; its bitmap is closed then (pending kept until it does).
      reject(signal.reason || new Error(`stopped loading ${url}`));
    }, { once: true });
    w.postMessage({ id, url: abs, opts: opts || {} });
  });
}

/**
 * #1045: a file decoded to an ImageBitmap in a decode worker, for modules that make their own
 * textures (js/sprite-hires-runtime.js's sharp sheets). Only with the pipeline's offThread on;
 * rejects with `.fallback` when the caller should decode it itself, `.http` for a missing file.
 */
export function decodeOffThread(url, opts = {}, signal = null) {
  if (!pipeline.offThread) return Promise.reject(Object.assign(new Error('off-thread decoding is off'), { fallback: true }));
  // A sized copy keeps createImageBitmap's resampling (the look it had); a whole copy goes by canvas.
  if (pipeline.via === 'canvas' && !opts.resizeWidth && !opts.resizeHeight) return decodeImage(url, signal).then((img) => copyToCanvas(img));
  return decodeInWorker(url, opts, signal);
}

/**
 * A raster file decoded: off the main thread when the pipeline says so (#1045: in a decode worker,
 * else createImageBitmap on the page), or an <img>.
 */
async function decodeRaster(url, signal) {
  if (!pipeline.offThread) return decodeImage(url, signal);
  if (pipeline.via === 'canvas') return copyToCanvas(await decodeImage(url, signal));
  try {
    return await decodeInWorker(url, {}, signal);
  } catch (err) {
    if (signal?.aborted || err?.http) throw err;
    workers.stats.fellBack += 1;
    return decodeBitmap(url, signal);
  }
}

/**
 * #1045 (R59e): rasterised SVG decos, per file and size, kept across streets within a budget
 * (js/byte-lru.js): a street walked into again, or another drawing the same deco at the same size,
 * takes the picture already drawn instead of drawing the SVG again on the main thread.
 */
export const SVG_RASTER_BUDGET_BYTES = 96 * 1024 * 1024;
const svgRasters = createByteLru({ budget: SVG_RASTER_BUDGET_BYTES });

/** #1045: the raster cache's key: the file (no retry mark) and the size asked for. */
export function svgRasterKey(url, { width, height, scale } = {}) {
  const file = String(url).replace(/([?&])retry=\d+(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, '');
  return `${file}|${Math.round(width) || ''}x${Math.round(height) || ''}|${scale || ''}`;
}

/** #1045 QA: the SVG raster cache (entries, MB, hits, misses, evictions). */
export function svgRasterStats() {
  return svgRasters.stats();
}

/** An SVG decoded and drawn at its size: the canvas, or (pump) a raster to run in the fill job. */
async function rasteriseSvg(url, { width, height, scale } = {}, signal, key = null) {
  const kept = key ? svgRasters.get(key) : undefined;
  if (kept) return kept;
  const img = await decodeImage(url, signal);
  const w = Math.max(1, Math.round(width || (img.naturalWidth || img.width) * (scale || 1)));
  const h = Math.max(1, Math.round(height || (img.naturalHeight || img.height) * (scale || 1)));
  const draw = () => {
    // Another load of the same deco and size may have drawn it meanwhile.
    const again = key && svgRasters.has(key) ? svgRasters.get(key) : undefined;
    if (again) return again;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    cpuContext(canvas).drawImage(img, 0, 0, w, h);
    if (key) svgRasters.set(key, canvas, w * h * 4);
    return canvas;
  };
  return pipeline.pump ? { deferredRaster: draw, width: w, height: h } : draw();
}

/**
 * A raster image decoded and drawn at width x height (a far street layer's sharp copy, sized for a
 * nearer placement, loaded at the far need: js/deco-hires.js sharpDeco). The GPU only ever holds
 * the smaller copy.
 */
async function resizeImage(url, { width, height }, signal) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (pipeline.offThread) {
    // #1045: decoded and sized off the main thread; a browser that ignores the size falls through.
    const sized = { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' };
    try {
      const bitmap = await decodeInWorker(url, sized, signal).catch(async (err) => {
        if (signal?.aborted || err?.http) throw err;
        return bitmapOf(await fetchImageBlob(url, signal), sized, signal);
      });
      if (bitmap.width === w && bitmap.height === h) return bitmap;
      bitmap.close?.();
    } catch (err) {
      if (signal?.aborted || err?.http) throw err;
    }
  }
  const img = await decodeImage(url, signal);
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
    } catch {
      // Older engines: the canvas below.
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = cpuContext(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/** #583: the longest texture side the GPU takes (game.js sets it from the renderer); Infinity until then. */
let sideLimit = Infinity;

/**
 * #583: tell this module the renderer's MAX_TEXTURE_SIZE. An image longer than it is drawn smaller
 * on load, its logical size kept (a lower resolution), instead of reaching the GPU too big to
 * upload and drawing nothing: the Grinders' work sheets are one row of 83 frames, 12450 px at 3x,
 * a blank bubble on a phone that takes 4096 or 8192.
 */
export function setTextureSideLimit(n) {
  sideLimit = Number(n) > 0 ? Number(n) : Infinity;
}

/** #583: the pixel size an image of w x h is kept at so its longer side fits `limit`, and the factor. */
export function fitTextureSide(w, h, limit = sideLimit) {
  const big = Math.max(Number(w) || 0, Number(h) || 0);
  if (!(big > limit)) return { w, h, k: 1 };
  const k = limit / big;
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), k };
}

/** #583: the decoded image, or a copy small enough for the GPU (fitTextureSide). */
async function withinSideLimit(image) {
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const fit = fitTextureSide(w, h);
  if (fit.k === 1) return image;
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(image, { resizeWidth: fit.w, resizeHeight: fit.h, resizeQuality: 'high' });
    } catch {
      // Older engines: the canvas below.
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = fit.w;
  canvas.height = fit.h;
  const ctx = cpuContext(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, fit.w, fit.h);
  return canvas;
}

/**
 * #662 (a street's piece of art stayed blank all session, Safari on an Apple GPU): one dropped
 * request or failed decode used to leave a source on its 1x1 placeholder for good, since the cache
 * only made a new one for a destroyed source. A failed source is loaded again, in place, the next
 * time it is asked for (cachedSource), once RETRY_WAIT_MS[attempts - 1] has passed since it failed,
 * at most LOAD_ATTEMPTS times in all, so a file that is really missing is not asked for forever.
 * In place: every sprite and frame already cut from it shows the picture when it lands (the
 * source's resize, as on a first load). Each failure is counted by path for the bug report.
 *
 * 2026-12-26 (a player's streets with no painted layers at all, only rocks and butterflies, on every street and
 * after going home and back): the tries are per visit, not per session. A browser out of memory fails to decode
 * every large picture, and four failures left each one blank until a reload, on streets walked back to as well.
 * A source out of tries has them again when a later street asks for it (askGeneration), and I'm stuck asks for
 * all of them again at once (retryFailedImages).
 */
export const LOAD_ATTEMPTS = 4;
export const RETRY_WAIT_MS = RETRY_WAITS_MS;

/** #662: failed image loads by path (no query, no data or blob contents): { count, loaded }. */
const imageFailures = new Map();
const MAX_FAILURE_PATHS = 40;

/** #662: a URL as a bare path for the report (never a data: or blob: URL's contents, never a query). */
function failurePath(url) {
  const u = String(url || '');
  if (/^data:/i.test(u)) return `data:${(/^data:([^;,]*)/i.exec(u) || [])[1] || ''}`;
  if (/^blob:/i.test(u)) return 'blob:';
  return u.replace(/^[a-z]+:\/\/[^/]+\//i, '').replace(/^\//, '').replace(/[?#].*$/, '').slice(0, 120);
}

function noteImageFailure(state) {
  const path = failurePath(state.asked || state.url);
  const row = imageFailures.get(path) || { count: 0, loaded: false };
  row.count += 1;
  row.loaded = false;
  imageFailures.delete(path);
  imageFailures.set(path, row);
  if (imageFailures.size > MAX_FAILURE_PATHS) imageFailures.delete(imageFailures.keys().next().value);
}

function noteImageRecovered(state) {
  const row = imageFailures.get(failurePath(state.asked || state.url));
  if (row) row.loaded = true;
}

/** #662: the failed image loads so far, newest last: [{ path, count, loaded }]. */
export function imageFailureStats() {
  return [...imageFailures].map(([path, row]) => ({ path, count: row.count, loaded: row.loaded }));
}

/**
 * #662: one line for a bug report's errors, or '' when every image loaded:
 * "images failed: assets/decos/x.png x2 (loaded later), assets/y.png x4". Newest last, at most `max` chars.
 */
export function imageFailureLine(max = 300) {
  const rows = imageFailureStats();
  // #1553: pictures whose natural size changed after their load, after the failures.
  const sized = [...sizeChanges].map(([path, r]) => `${path} ${r.from} then ${r.to}${r.count > 1 ? ` x${r.count}` : ''}`);
  const sizeLine = sized.length ? `image size changed: ${sized.join(', ')}` : '';
  if (!rows.length) return sizeLine.slice(0, max);
  if (sizeLine) return [failedLine(rows, Math.max(60, max - sizeLine.length - 2)), sizeLine].join('; ').slice(0, max);
  return failedLine(rows, max);
}

function failedLine(rows, max) {
  const parts = rows.map((r) => `${r.path} x${r.count}${r.loaded ? ' (loaded later)' : ''}`);
  let line = `images failed: ${parts.join(', ')}`;
  while (line.length > max && parts.length > 1) {
    parts.shift();
    line = `images failed: ... ${parts.join(', ')}`;
  }
  return line.slice(0, max);
}

/** #662: forget the failure counts (tests). */
export function resetImageFailures() {
  imageFailures.clear();
  sizeChanges.clear();
}

/**
 * #1553 (Femke, iPhone Safari: a Coconut Armchair drawn as the top-left half of its picture, at half
 * its size, standing on its foot as if sunk in the floor, until a reload): a source is sized from its
 * <img>'s natural size, and Pixi's WebGL 2 upload hands that size to texImage2D, which takes only the
 * top-left corner of a picture larger than it. Her phone read 516@3x.webp (381 x 354) as half that,
 * the size the style picker's 64 px tiles draw it at on a 3x screen (192 x 178), as she changed its
 * style. An <img>'s natural size is read again a moment after the load and whenever its URL is asked
 * for again (a room drawn again), and a source read short or long takes the true size in place: its
 * sprites and GPU copy follow the resize. Each change is named in the bug report's image line.
 * Austin 2026-12-19, Explainer dec-19-afternoon-check call 10.
 */
export const NATURAL_RECHECK_MS = 1000;

/** #1553: natural sizes that changed after a load, by path: { from, to, count }. */
const sizeChanges = new Map();

/** #1553: record a recovered natural-size change for the bug report's image line. */
function noteSizeChange(state, fromW, fromH, toW, toH) {
  const path = failurePath(state.asked || state.url);
  const row = sizeChanges.get(path) || { from: `${fromW}x${fromH}`, to: '', count: 0 };
  row.to = `${toW}x${toH}`;
  row.count += 1;
  sizeChanges.delete(path);
  sizeChanges.set(path, row);
  if (sizeChanges.size > MAX_FAILURE_PATHS) sizeChanges.delete(sizeChanges.keys().next().value);
}

/** #1553: true when the source took a new natural size. */
function checkNaturalSize(source, state) {
  // Only a state this module made (test doubles may answer every key), filled from an <img>.
  const was = state && typeof state.attempts === 'number' ? state.natural : null;
  if (!was || state.loaded !== true || source?.destroyed === true) return false;
  const img = source.resource;
  const w = Number(img?.naturalWidth) || 0;
  const h = Number(img?.naturalHeight) || 0;
  if (!(w > 0 && h > 0) || (w === was.w && h === was.h)) return false;
  // Past the GPU's side limit the picture keeps its size (#583 sizes such a picture on load only).
  if (fitTextureSide(w, h).k !== 1) return false;
  state.natural = { w, h };
  noteSizeChange(state, was.w, was.h, w, h);
  if (!source.resize(w / state.resolution, h / state.resolution, state.resolution)) source.update();
  return true;
}

/**
 * #1553 (Femke, iPhone Safari: Tetromino Cabinet 689@3x.webp drawn at 1/3 size & top-left 1/3 crop):
 * if WebKit's `CachedImage` hands Pixi an `<img>` whose `naturalWidth` / `naturalHeight` is permanently
 * shorter than the known logical art size (`expectedW * resolution`), re-decode the URL via
 * `fetch` + `createImageBitmap` (bypassing HTMLImageElement's cache) and resize the TextureSource in place.
 */
function healShortExpected(source, state) {
  const exp = state?.expected;
  const was = state?.natural;
  if (!exp || !was || state.loaded !== true || state.bitmapHealing || source?.destroyed === true) return false;
  const wantW = Math.round(exp.w * state.resolution);
  const wantH = Math.round(exp.h * state.resolution);
  if (!(wantW > 0 && wantH > 0) || fitTextureSide(wantW, wantH).k !== 1) return false;
  if (was.w >= wantW * 0.85 && was.h >= wantH * 0.85) return false;
  if (typeof globalThis.createImageBitmap !== 'function' || typeof globalThis.fetch !== 'function') return false;
  state.bitmapHealing = true;
  decodeBitmap(state.url, null).then((bmp) => {
    if (source.destroyed) { bmp?.close?.(); return; }
    const bw = Number(bmp?.naturalWidth || bmp?.width) || 0;
    const bh = Number(bmp?.naturalHeight || bmp?.height) || 0;
    if (!(bw > was.w || bh > was.h) || fitTextureSide(bw, bh).k !== 1) return;
    source.resource = bmp;
    state.natural = null;
    noteSizeChange(state, was.w, was.h, bw, bh);
    if (!source.resize(bw / state.resolution, bh / state.resolution, state.resolution)) source.update();
  }, () => { /* keep existing image on fetch/bitmap error */ });
  return true;
}

/**
 * #1553: register the known 1x logical size of a cached texture (e.g. furniture upgrade art `{ w, h }`)
 * so a WebKit-shrunk `<img>` heals automatically through `createImageBitmap`. No-op for unknown sizes.
 */
export function verifyTextureSize(textureOrSource, expectedW, expectedH) {
  const w = Number(expectedW) || 0;
  const h = Number(expectedH) || 0;
  if (!(w > 0 && h > 0)) return false;
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD];
  if (!state || typeof state.attempts !== 'number' || source.destroyed) return false;
  state.expected = { w, h };
  return healShortExpected(source, state);
}

function createSource(url, opts) {
  const PIXI = pixi();
  const resolution = opts.resolution || resolutionOfUrl(url);
  const source = new PIXI.ImageSource({
    resource: placeholderCanvas(),
    label: url,
    resolution,
    alphaMode: 'premultiply-alpha-on-upload',
    scaleMode: opts.scaleMode || 'linear',
  });
  // holds: holdSource/holdTexture takers not yet released; shared: handed out by a plain call (never freed).
  // attempts, failedAt: #662's retry (startLoad, retryIfDue); run, startedAt, timeoutMs: #768's time limit.
  const state = { url, opts, resolution, loaded: false, failed: false, promise: null, holds: 0, shared: false, own: false, attempts: 0, failedAt: 0, run: null, startedAt: 0, timeoutMs: 0 };
  source[LOAD] = state;
  if (opts.lazy && !lazyEager) holdLazy(source, state);
  else startLoad(source, state);
  return source;
}

/**
 * G663 (lite mode, phones): a sheet a street may never draw (the Spinning Wheel, a quest's cast)
 * loaded and decoded at boot all the same, some 50 megapixels the phone held for nothing. A lazy
 * source waits on its placeholder until it is first wanted: its first draw (installLazyWake, the
 * renderer making its GPU copy), whenLoaded, or a plain textureFromUrl of the same URL. Frames cut
 * from it before then show the picture when it lands, as on any first load.
 */
function holdLazy(source, state) {
  state.lazy = true;
  let settle = null;
  state.promise = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  state.promise.catch(() => {});
  state.settleLazy = settle;
}

/** G663: start a lazy source's load (once); true when this call started it. */
export function wakeLazy(textureOrSource) {
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD];
  if (!state?.lazy || source.destroyed) return false;
  state.lazy = false;
  lazyStats.woken += 1;
  const settle = state.settleLazy;
  state.settleLazy = null;
  startLoad(source, state);
  state.promise.then((v) => settle?.resolve(v), (e) => settle?.reject(e));
  return true;
}

const lazyStats = { woken: 0 };

/** G663 QA: lazy sources still waiting, and how many have been woken. */
export function lazyLoadStats() {
  let waiting = 0;
  for (const source of sources.values()) if (source[LOAD]?.lazy && !source.destroyed) waiting += 1;
  return { waiting, woken: lazyStats.woken };
}

/**
 * #1000: no way to see a draw (a renderer with neither hook below): lazy sources load at once, as
 * without Lite memory, so a sheet is never left on its empty placeholder.
 */
let lazyEager = false;

/**
 * G663: a lazy source loads the first time the renderer draws it (a sprite or frame of it), whatever
 * cut it. The placeholder is drawn meanwhile (nothing to see) and the picture replaces it when it
 * lands. WebGL and WebGPU: the texture system's _initSource (its GPU copy). #1000: Pixi's Canvas 2D
 * renderer has no _initSource (Chrome with the GPU off, Safe graphics turns Lite memory on); every
 * canvas draw of a texture asks PIXI.canvasUtils.getCanvasSource for its picture, so that wakes it.
 * Neither: lazy sources load at once (lazyEager). True once lazy sheets will load.
 */
export function installLazyWake(renderer, PIXI = pixi()) {
  const system = renderer?.texture;
  if (system && typeof system._initSource === 'function') {
    if (system.groddleLazyWake) return true;
    const init = system._initSource;
    system._initSource = function initWaking(source) {
      if (source?.[LOAD]?.lazy) wakeLazy(source);
      return init.call(this, source);
    };
    system.groddleLazyWake = true;
    return true;
  }
  const utils = PIXI?.canvasUtils;
  if (utils && typeof utils.getCanvasSource === 'function') {
    if (utils.groddleLazyWake) return true;
    const get = utils.getCanvasSource;
    utils.getCanvasSource = function canvasSourceWaking(texture) {
      const source = texture?.source;
      if (source?.[LOAD]?.lazy) wakeLazy(source);
      return get.call(this, texture);
    };
    utils.groddleLazyWake = true;
    return true;
  }
  lazyEager = true;
  for (const source of [...sources.values()]) if (source[LOAD]?.lazy) wakeLazy(source);
  return true;
}

/**
 * Load (or, #662, load again) a source's image and fill it in place. `state` is passed in, never read
 * back off the source: a test double for the source (the tests' fake Pixi) may answer every symbol key with
 * itself, and the load's own promise would then go without its catch (an unhandled rejection).
 */
function startLoad(source, state) {
  const { url, opts, resolution } = state;
  state.attempts += 1;
  state.failed = false;
  // #768: a try that neither loads nor fails within its limit fails as stalled (and is tried again below).
  const ms = loadTimeoutFor(state.attempts);
  // #768 review: a later try is a distinct request (retryUrl), or WebKit joins it to the stuck one.
  const ask = retryUrl(url, state.attempts);
  const run = timeLimit((signal) => (isSvg(url) ? rasteriseSvg(ask, opts, signal, svgRasterKey(url, opts)) : opts.width > 0 && opts.height > 0 ? resizeImage(ask, opts, signal) : decodeRaster(ask, signal)), { ms });
  state.run = run;
  state.startedAt = Date.now();
  state.timeoutMs = ms;
  // #1045: a load in flight, for whenLoadsSettled (the loading card waits on a street's).
  state.seq = ++loadSeq;
  inflight.add(state);
  // A try given up on (#768 stalled, a newer one started) changes nothing when it settles late.
  const current = () => state.run === run;
  const fill = (decoded, image) => {
    if (source.destroyed || !current()) return source;
    source.resource = image;
    // The logical size is the file's; an image kept smaller (#583) is a lower resolution of it.
    const w = (decoded.naturalWidth || decoded.width) / resolution;
    const h = (decoded.naturalHeight || decoded.height) / resolution;
    const res = image === decoded ? resolution : resolution * ((image.width || 1) / (decoded.naturalWidth || decoded.width || 1));
    if (!source.resize(w, h, res)) source.update();
    // #1553: the <img>'s natural size as read now, read again later (checkNaturalSize), or healed via
    // createImageBitmap right away if a caller registered the art's known logical size (verifyTextureSize).
    state.natural = image === decoded && decoded.naturalWidth > 0 ? { w: decoded.naturalWidth, h: decoded.naturalHeight } : null;
    state.loaded = true;
    if (state.natural && !healShortExpected(source, state)) {
      const t = setTimeout(() => checkNaturalSize(source, state), NATURAL_RECHECK_MS);
      t?.unref?.();
    }
    if (state.attempts > 1) noteImageRecovered(state);
    // #1045: a street's art goes to the GPU now, a few MB a frame, not all in its first frame.
    if (pipeline.preUpload?.(url)) uploadSource(source);
    source.emit('loaded', source);
    return source;
  };
  state.promise = run.then(
    (decoded) => {
      // #1045: an SVG drawn in its fill job (pump), so the drawing is spread over frames as well.
      if (decoded?.deferredRaster) {
        const bytes = decoded.width * decoded.height * 4;
        return queueUpload(() => {
          if (source.destroyed || !current()) return source;
          const canvas = decoded.deferredRaster();
          return fill(canvas, canvas);
        }, bytes).then(() => source);
      }
      return withinSideLimit(decoded).catch(() => decoded).then((image) => {
        if (!pipeline.pump) return fill(decoded, image);
        // #1045: filled in (and uploaded when on the GPU or preUpload) a few MB a frame; a fill that
        // uploads nothing costs nothing (it waits one frame at most).
        const uploads = hasGpuCopy(source) || Boolean(pipeline.preUpload?.(url));
        return queueUpload(() => fill(decoded, image), uploads ? (image.width || 1) * (image.height || 1) * 4 : 0).then(() => source);
      });
    },
    (err) => {
      if (!current()) throw err;
      state.run = null;
      state.failed = true;
      state.failedAt = Date.now();
      noteImageFailure(state);
      source.emit('error', err, source);
      // #768, R77: every failed picture retries on its own (capped at LOAD_ATTEMPTS), so a room
      // wall or single-draw sprite that fails once recovers without waiting for a full redraw.
      retryLater(source, state);
      throw err;
    }
  );
  // Callers that never ask stay quiet about a missing file (Pixi 7 did too).
  state.promise.catch(() => {});
  // A late settle of a try given up on leaves the newer try counted.
  const settled = () => {
    if (state.run === run || !state.run) inflight.delete(state);
  };
  state.promise.then(settled, settled);
}

/** #768, R77: ask a failed source again by itself after its wait, while attempts are left (one timer at a time). */
function retryLater(source, state) {
  if (state.retryTimer || state.attempts >= LOAD_ATTEMPTS || source.destroyed === true) return;
  const t = setTimeout(() => {
    state.retryTimer = null;
    retryIfDue(source, Date.now(), { force: true });
  }, RETRY_WAIT_MS[Math.min(state.attempts, RETRY_WAIT_MS.length) - 1] ?? 0);
  t?.unref?.();
  state.retryTimer = t;
}

/** #1045: loads started so far (whenLoadsSettled counts from a mark), and those still running. */
let loadSeq = 0;
const inflight = new Set();

/** #1045: a mark for whenLoadsSettled: loads started after it are waited on. */
export function loadMark() {
  return loadSeq;
}

/** #1045 QA: picture loads still in flight. */
export function loadsInFlight() {
  return inflight.size;
}

/**
 * #1045 (R59e): resolves once every picture load started after `mark` has landed or failed and the
 * upload pump is empty (loads they start in turn included), or after `maxMs`, whichever is first.
 * The street trip's loading card waits on it, so the street is shown whole and its art is already
 * decoded and on the GPU. Resolves true when settled, false when the time ran out.
 */
export function whenLoadsSettled(mark = 0, { maxMs = 4000 } = {}) {
  const until = Date.now() + Math.max(0, Number(maxMs) || 0);
  const pending = () => [...inflight].filter((st) => st.seq > mark && !st.lazy).map((st) => st.promise.catch(() => {}));
  const settle = async () => {
    for (let round = 0; round < 50; round += 1) {
      const waits = pending();
      if (!waits.length) {
        await whenUploadsDrained();
        // A filled picture may start another load (a sharp copy) or queue another upload.
        if (!pending().length) return true;
        continue;
      }
      await Promise.all(waits);
    }
    return true;
  };
  return new Promise((resolve) => {
    const left = until - Date.now();
    const t = setTimeout(() => resolve(false), Math.max(0, left));
    settle().then((ok) => {
      clearTimeout(t);
      resolve(ok);
    }, () => {
      clearTimeout(t);
      resolve(false);
    });
  });
}

/**
 * #662: a failed source is loaded again when asked for, after its wait, while attempts are left.
 * #768: one still loading past its time limit (its timer held back, a tab in the background) is
 * given up on and asked for again at once: the stall was its wait. `force`: the stalled try's own
 * timer, already past its wait.
 */
function retryIfDue(source, now = Date.now(), { force = false } = {}) {
  const state = source?.[LOAD];
  // Only a state this module made (a plain object with a number of attempts).
  if (!state || typeof state.attempts !== 'number' || source.destroyed === true) return false;
  if (state.loaded !== true && state.failed === false && state.run && typeof state.run.expire === 'function' && now - state.startedAt >= state.timeoutMs) {
    // Out of tries: its rejection marks it failed as any other.
    if (state.attempts >= LOAD_ATTEMPTS) {
      state.run.expire();
      return false;
    }
    state.run.expire();
    // The stalled try's failure is noted here, not when its rejection lands (it is no longer current).
    state.run = null;
    state.failed = true;
    state.failedAt = now;
    noteImageFailure(state);
    startLoad(source, state);
    return true;
  }
  // Failed for sure. Out of tries on an earlier street: this one has its own.
  if (state.failed === true && state.attempts >= LOAD_ATTEMPTS && state.askedIn !== askGeneration) state.attempts = 0;
  if (state.failed !== true || state.attempts >= LOAD_ATTEMPTS) return false;
  const wait = RETRY_WAIT_MS[Math.min(state.attempts, RETRY_WAIT_MS.length) - 1] ?? 0;
  if (!force && now - state.failedAt < wait) return false;
  startLoad(source, state);
  return true;
}

/** Asks again, with all its tries, for every picture that failed and has none left (I'm stuck). Returns how many. */
export function retryFailedImages() {
  let asked = 0;
  for (const source of [...sources.values()]) {
    const state = source?.[LOAD];
    if (!state || source.destroyed === true || state.failed !== true || !(state.attempts >= LOAD_ATTEMPTS)) continue;
    state.attempts = 0;
    startLoad(source, state);
    asked += 1;
  }
  return asked;
}

/**
 * G663: the street generation a source was last asked for in (askGeneration, moved on by
 * nextAskGeneration when a street's view is about to be built), so freeLeftStreet can tell the art
 * only the street left behind asked for from what the new street asks for again.
 */
let askGeneration = 0;
export function nextAskGeneration() {
  askGeneration += 1;
  return askGeneration;
}
function noteAsked(source) {
  if (source?.[LOAD]) source[LOAD].askedIn = askGeneration;
}

/** The cached source for a URL, made when missing or freed (R30: a destroyed one is never handed out). */
function cachedSource(url, opts) {
  const key = routeUrl(url, { raw: Boolean(opts.raw) });
  let source = sources.get(key);
  if (!source || source.destroyed) {
    source = createSource(key, opts);
    // The URL as the game named it, before a route picked a 3x copy (js/sprite-feet.js reads it).
    source[LOAD].asked = String(url);
    sources.set(key, source);
  } else {
    // G663: asked for by name without lazy (a module that wants it now): it loads.
    if (!opts.lazy && source[LOAD]?.lazy) wakeLazy(source);
    retryIfDue(source);
    // #1553: asked for again (a room drawn again): its natural size read again.
    checkNaturalSize(source, source[LOAD]);
  }
  noteAsked(source);
  return source;
}

/** The cached whole-image Texture for a URL; one over a freed source counts as missing (R30). */
function cachedWhole(url, opts) {
  const key = routeUrl(url, { raw: Boolean(opts.raw) });
  let texture = textures.get(key);
  if (!texture || texture.destroyed || !texture.source || texture.source.destroyed) {
    // dynamic: sprites re-read the size and UVs when the image arrives.
    texture = new (pixi().Texture)({ source: cachedSource(url, opts), label: key, dynamic: true });
    textures.set(key, texture);
  } else {
    retryIfDue(texture.source);
    checkNaturalSize(texture.source, texture.source[LOAD]);
    noteAsked(texture.source);
  }
  return texture;
}

/** The TextureSource for an image URL (shared, filled in when loaded). Never destroy it: see releaseTexture. */
export function sourceFromUrl(url, opts = {}) {
  const source = cachedSource(url, opts);
  source[LOAD].shared = true;
  return source;
}

/** The whole-image Texture for a URL (shared, sized when loaded). Never destroy it: see releaseTexture. */
export function textureFromUrl(url, opts = {}) {
  const texture = cachedWhole(url, opts);
  texture.source[LOAD].shared = true;
  return texture;
}

/**
 * R30: sourceFromUrl for a module that frees the sheet when done with it: give it back once with
 * releaseTexture. Two holders of one URL share one source, freed when both have given it back.
 */
export function holdSource(url, opts = {}) {
  const source = cachedSource(url, opts);
  source[LOAD].holds += 1;
  return source;
}

/** R30: textureFromUrl with a hold on its source (holdSource); give it back with releaseTexture. */
export function holdTexture(url, opts = {}) {
  const texture = cachedWhole(url, opts);
  texture.source[LOAD].holds += 1;
  return texture;
}

/** R30: holdTexture, resolved once loaded (rejects when it fails; the hold is still to be given back). */
export function loadHeldTexture(url, opts = {}) {
  const texture = holdTexture(url, opts);
  return whenLoaded(texture).then(() => texture);
}

/** R30: what releaseTexture did, for QA (groddleQA). */
const releases = { destroyed: 0, held: 0, shared: 0, unknown: 0 };
export function releaseStats() {
  return { ...releases };
}

/**
 * R30 (#577/#578): the one way to free a picture this module loaded. Gives back one hold
 * (holdSource / holdTexture / loadHeldTexture / loadOwnTexture) on the texture's source. Once no hold
 * is left the source is forgotten here and destroyed, unless a plain sourceFromUrl / textureFromUrl /
 * loadTexture caller also has it: they keep it for good, so it stays (an item overlay once freed the
 * pick you swing that way, and the next frame threw). Frames the caller cut from it are its own to
 * destroy (destroy(false)). Returns 'destroyed', 'held' (other holds left), 'shared' (kept for the
 * plain callers), 'gone' (already destroyed) or 'unknown' (not this module's: nothing is done).
 */
export function releaseTexture(textureOrSource) {
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD];
  if (!state) {
    releases.unknown += 1;
    return 'unknown';
  }
  if (source.destroyed) return 'gone';
  if (state.holds > 0) state.holds -= 1;
  if (state.holds > 0) {
    releases.held += 1;
    return 'held';
  }
  if (state.shared) {
    releases.shared += 1;
    return 'shared';
  }
  if (sources.get(state.url) === source) sources.delete(state.url);
  if (textures.get(state.url)?.source === source) textures.delete(state.url);
  source.destroy();
  releases.destroyed += 1;
  return 'destroyed';
}

/**
 * A Texture over part of a source (a sheet frame), or all of it. Frames of a
 * URL source are dynamic, so sprites pick up the real UVs once it loads.
 * @param {any} source a TextureSource (or Texture)
 * @param {any} [frame] a Rectangle in the source's logical units
 * @param {{ orig?: any, trim?: any }} [layout] Pixi's orig and trim: a frame drawn smaller than its cell keeps the cell's size and placement
 */
export function frameTexture(source, frame, layout = {}) {
  const s = sourceOf(source);
  const texture = new (pixi().Texture)({ source: s, frame, ...(layout.orig ? { orig: layout.orig } : {}), ...(layout.trim ? { trim: layout.trim } : {}), dynamic: Boolean(s?.[LOAD]) });
  const url = s?.[LOAD]?.url;
  if (url && frameTracker?.match(url)) {
    let set = frameSets.get(s);
    if (!set) frameSets.set(s, (set = new Set()));
    set.add(texture);
    texture.once('destroy', () => set.delete(texture));
    frameTracker.added?.(s, texture);
  }
  return texture;
}

/** @type {WeakMap<any, Set<any>>} source -> frame Textures cut by frameTexture */
const frameSets = new WeakMap();
/** @type {{ match: (url: string) => boolean, added?: (source: any, texture: any) => void } | null} */
let frameTracker = null;

/**
 * Keep the frame Textures cut from URL sources whose URL passes `match`, so
 * they can be moved to other sources later (js/sprite-hires.js points the
 * frames of a sheet whose 3x is split into parts at the right part). `added`
 * runs for each new frame of a tracked source.
 */
export function trackFrameTextures(tracker) {
  frameTracker = tracker || null;
}

/** The live frame Textures frameTexture cut from a tracked source. */
export function framesOf(textureOrSource) {
  return [...(frameSets.get(sourceOf(textureOrSource)) || [])];
}

/** textureFromUrl, resolved once the image is in (rejects when it fails). */
export function loadTexture(url, opts = {}) {
  const texture = textureFromUrl(url, opts);
  return whenLoaded(texture).then(() => texture);
}

/**
 * R77 (#1111: peat bogs drawn on nothing all session on a phone, their menu still working): a module
 * that keeps a sheet in a cache of its own (resource nodes, js/sprite-sheets.js, js/packed-sheets.js)
 * used to keep a failed first load as final. Nothing asked for the sheet again, and when another ask
 * did fill the source in place (#662), the module never heard it. A kept source asks again by
 * itself after each failure (RETRY_WAIT_MS, LOAD_ATTEMPTS in all, as a stalled one does), whoever
 * asked for it first. Returns false for a source this module did not make.
 */
export function keepRetrying(textureOrSource) {
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD];
  if (!state || typeof state.attempts !== 'number' || source.destroyed === true) return false;
  state.kept = true;
  if (state.failed === true) retryLater(source, state);
  return true;
}

/**
 * R77: run fn once, the next time the source's picture lands (its own retry, or any other ask that
 * filled it in place), or at once when it already has. Never on a failure.
 */
export function onArrives(textureOrSource, fn) {
  const source = sourceOf(textureOrSource);
  if (!source || source.destroyed) return;
  if (isLoaded(source)) {
    fn();
    return;
  }
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    source.off?.('loaded', once);
    if (source.destroyed) return;
    try {
      fn();
    } catch (err) {
      loadedCallbackFailed('image loaded', err);
    }
  };
  source.on?.('loaded', once);
}

/**
 * R77: loadTexture for a module's own sheet cache. Resolves the Texture once loaded, or null when
 * this try failed (the caller draws without it, as before), and keeps the source retrying
 * (keepRetrying); `late(texture)` runs when the picture lands after that null, so the cache can take
 * it in and redraw. A caller should not keep the null as final: ask again next time.
 */
export function loadKeptTexture(url, opts = {}, late = null) {
  const texture = textureFromUrl(url, opts);
  keepRetrying(texture);
  return whenLoaded(texture).then(
    () => texture,
    () => {
      if (late) onArrives(texture, () => late(texture));
      return null;
    }
  );
}

/**
 * R77 (#1284's siblings): a module's own cache of pictures by URL that never keeps a failure
 * (js/late-art.js createKeptCache over loadKeptTexture). get(url) answers the loaded Texture or null
 * for this try; the next get after its wait asks again (the source's own retries and attempts, #662);
 * whenArrives(url, fn) hears the picture land, by its own retry or anyone else's ask, so the caller
 * can draw it then. `opts` are textureFromUrl's.
 */
export function createKeptTextures(opts = {}, cacheOpts = {}) {
  return createKeptCache((url, landed) => loadKeptTexture(url, opts, landed), cacheOpts);
}

/**
 * #577/#578 (R30): a Texture over a TextureSource of its own, not the one shared per URL, for a
 * module that destroys what it loaded when done with it (js/item-overlay.js). Destroying the shared
 * source broke every other holder of that URL: a sheet's frames another module had cut (the pick
 * you swing at a rock) then drew a destroyed source and the render threw. Resolves once loaded.
 */
export function loadOwnTexture(url, opts = {}) {
  const key = routeUrl(url, { raw: Boolean(opts.raw) });
  const source = createSource(key, opts);
  source[LOAD].asked = String(url);
  // Its one holder frees it with releaseTexture; it is never in the cache, so nobody else has it.
  source[LOAD].own = true;
  source[LOAD].holds = 1;
  const texture = new (pixi().Texture)({ source, label: key, dynamic: true });
  return whenLoaded(texture).then(() => texture);
}

/** Preload several URLs; failures resolve to null. */
export function loadTextures(urls, opts = {}) {
  return Promise.all(urls.map((url) => loadTexture(url, opts).catch(() => null)));
}

/** The cached Texture for a URL, or null when it was never requested or has been freed (R30). */
export function cachedTexture(url) {
  const texture = textures.get(routeUrl(url));
  if (!texture || texture.destroyed || !texture.source || texture.source.destroyed) return null;
  if (texture.source[LOAD]) texture.source[LOAD].shared = true;
  return texture;
}

/** Forget a URL (Pixi 7's Texture.removeFromCache); does not destroy it (releaseTexture frees). */
export function forgetTexture(url) {
  const key = routeUrl(url);
  textures.delete(key);
  sources.delete(key);
}

const sourceOf = (t) => t?.source ?? t;

/** The URL a TextureSource was loaded from by this module, or null. */
export function sourceUrl(textureOrSource) {
  return sourceOf(textureOrSource)?.[LOAD]?.url || null;
}

/**
 * The URL the game asked for (before js/sprite-hires.js and friends routed it), or null. A frame of
 * a sheet whose 3x is split into parts draws from a part (sprite-hires pointAtPart), which answers
 * with the sheet it stands in for (`hiresSheet`): without it a split sheet's frames lost their
 * measured foot and the Spinning Wheel hopped up for its spin.
 */
export function askedUrl(textureOrSource) {
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD] ?? source?.hiresSheet?.[LOAD];
  return state ? state.asked || state.url : null;
}

/** Has the image arrived? Non-URL sources (canvas, render textures) are always loaded. */
export function isLoaded(textureOrSource) {
  const source = sourceOf(textureOrSource);
  if (!source || source.destroyed) return false;
  const state = source[LOAD];
  return state ? state.loaded : true;
}

/** Did the image fail to load? */
export function isFailed(textureOrSource) {
  return Boolean(sourceOf(textureOrSource)?.[LOAD]?.failed);
}

/** Resolves when loaded (at once for non-URL sources); rejects on failure. */
export function whenLoaded(textureOrSource) {
  const source = sourceOf(textureOrSource);
  const state = source?.[LOAD];
  if (!state) return Promise.resolve(source);
  // G663: waited on, a lazy source is wanted now.
  if (state.lazy) wakeLazy(source);
  return state.promise;
}

/**
 * Errors thrown by a late onLoaded callback, reported once per message through the game's guarded
 * error path (feature-host reportPageError: the console and the report form's error list hear it,
 * named "image loaded"). Before (#913-#922), a callback that set the size of a sprite a room redraw
 * had already destroyed threw inside the promise and escaped as an unhandled rejection, five at a
 * time for a trophy case, filling players' report error lists.
 */
const loadedCallbackFailed = createErrorOnce({ report: reportPageError });

/** True when the thing a callback draws on is gone (a destroyed Pixi object or source). */
const gone = (thing) => Boolean(thing && thing.destroyed);

/**
 * Run fn now if loaded, else once when it loads (never on failure). `owner`, when given, is what fn
 * draws on (the sprite it sizes): fn is skipped once the owner is destroyed, or once the source
 * itself is. A late fn that throws is reported once per message (loadedCallbackFailed), never left
 * as an unhandled rejection; a fn that runs at once throws to its caller as before.
 */
export function onLoaded(textureOrSource, fn, { owner = null } = {}) {
  if (!textureOrSource) return;
  if (isLoaded(textureOrSource)) {
    if (!gone(owner)) fn();
    return;
  }
  whenLoaded(textureOrSource).then(() => {
    if (gone(owner) || gone(sourceOf(textureOrSource))) return;
    try {
      fn();
    } catch (err) {
      loadedCallbackFailed('image loaded', err);
    }
  }, () => {});
}

/** Run fn once if the image fails to load. */
export function onFailed(textureOrSource, fn) {
  if (!textureOrSource) return;
  whenLoaded(textureOrSource).catch((err) => fn(err));
}

/**
 * Ticket 21 (Safari reloaded the page for its memory in Naraka, or just after): this module keeps
 * every image it ever loaded, decoded, and Pixi frees only the GPU copy (20 s unused). After a dozen
 * streets that was some 500 street decos and 480 megapixels, 1.9 GB as decoded pixels, carried into
 * every street after, so a long session reached Safari's limit about the time a player croaked.
 * An image whose URL passes `match` that has had no GPU copy for `idleMs` (none of the streets
 * since drew it) is forgotten here: whatever still holds it (a culled deco on this street) keeps
 * it and draws it as before, and a later textureFromUrl loads it again from the HTTP cache.
 * `onGpu` is the renderer's managed sources (a Set). Returns how many were forgotten.
 */
export function releaseIdleImages({ match, onGpu, now = Date.now(), idleMs = 30000, askedBefore = null } = {}) {
  if (!(match instanceof RegExp) || !onGpu) return 0;
  let released = 0;
  const forget = (source) => {
    releaseWatch.released += 1;
    try { releaseWatch.registry?.register(source, 1); } catch { /* a plain object (tests) */ }
  };
  for (const [url, source] of [...sources]) {
    const state = source[LOAD];
    if (!state?.loaded || source.destroyed || !match.test(url)) continue;
    if (onGpu.has(source)) {
      state.offGpuSince = 0;
      continue;
    }
    // G663 (lite mode): off the GPU and not asked for since generation `askedBefore` (art only the
    // street left behind asked for): forgotten now, not 30 s on. Whatever still holds it keeps it.
    if (askedBefore != null && (state.askedIn ?? 0) < askedBefore) {
      sources.delete(url);
      if (textures.get(url)?.source === source) textures.delete(url);
      released += 1;
      forget(source);
      continue;
    }
    if (!state.offGpuSince) {
      state.offGpuSince = now;
      continue;
    }
    if (now - state.offGpuSince < idleMs) continue;
    sources.delete(url);
    if (textures.get(url)?.source === source) textures.delete(url);
    released += 1;
    forget(source);
  }
  return released;
}

/**
 * #1045 QA: pictures released from the image cache, and how many of them the engine has since
 * collected (a FinalizationRegistry): a released picture that is never collected is still held
 * somewhere, and its pixels with it.
 */
const releaseWatch = {
  released: 0,
  collected: 0,
  registry: typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(() => { releaseWatch.collected += 1; }) : null,
};
export function releaseWatchStats() {
  return { released: releaseWatch.released, collected: releaseWatch.collected };
}

/**
 * #284 (an iPhone tab killed on a street trip): Pixi frees a GPU copy only after 20 s unused, so for
 * 20 s after a trip the GPU held the street left behind as well as the new one and its colour bakes
 * (2.1 GB in WebKit at iPhone size on the way into Froughtful Fen). Unload now the GPU copies of the
 * images whose URL passes `match` among `managed` (the renderer's managed sources): what still draws
 * them uploads them again from the decoded image this module keeps. Returns how many were unloaded.
 */
export function unloadGpuCopies({ match, managed } = {}) {
  if (!(match instanceof RegExp) || !managed) return 0;
  let unloaded = 0;
  for (const source of [...managed]) {
    const url = source?.[LOAD]?.url;
    if (!url || source.destroyed || !match.test(url) || typeof source.unload !== 'function') continue;
    source.unload();
    unloaded += 1;
  }
  return unloaded;
}

/**
 * #1045 (R59e): queue the GPU copies of the loaded pictures whose URL passes `match` that the street
 * built in generation `generation` asked for (nextAskGeneration) and that have none (a trip unloads
 * the street left behind's, #284, and a deco both streets draw comes back): uploaded through the
 * pump a few MB a frame while the loading card is up, not all in the new street's first frame.
 * Returns how many were queued.
 */
export function uploadAskedArt({ match, generation } = {}) {
  if (!(match instanceof RegExp)) return 0;
  let queued = 0;
  for (const [url, source] of sources) {
    const state = source[LOAD];
    if (!state?.loaded || source.destroyed || state.askedIn !== generation || !match.test(url) || hasGpuCopy(source)) continue;
    queueUpload(() => (source.destroyed ? false : uploadSource(source)), (source.pixelWidth || 1) * (source.pixelHeight || 1) * 4);
    queued += 1;
  }
  return queued;
}

/**
 * MEMQA (ticket 21): the loaded URL images by folder (assets/<a>/<b>), largest first: count and
 * megapixels, and how many of them are in `onGpu` (a Set of the renderer's managed sources: Pixi frees
 * a GPU copy unused for 20 s; the image stays here).
 */
export function textureFolders(limit = 12, onGpu = null) {
  const rows = new Map();
  for (const source of sources.values()) {
    if (!source[LOAD]?.loaded || source.destroyed) continue;
    const m = /assets\/([^/]+(?:\/[^/]+)?)\//.exec(source[LOAD].url);
    const key = m ? m[1] : 'other';
    const row = rows.get(key) || { folder: key, images: 0, mpx: 0, onGpu: 0 };
    row.images += 1;
    row.mpx += (source.pixelWidth * source.pixelHeight) / 1e6;
    if (onGpu?.has(source)) row.onGpu += 1;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.mpx - a.mpx).slice(0, limit).map((r) => ({ ...r, mpx: +r.mpx.toFixed(1) }));
}

/**
 * G663 QA: the loaded URL images by what holds their pixels (HTMLImageElement, ImageBitmap,
 * HTMLCanvasElement): count and megapixels, and how many of them `onGpu` (a Set) holds. WebKit may
 * purge an <img>'s decoded pixels; an ImageBitmap's or a canvas's count in full.
 */
export function resourceKinds(onGpu = null) {
  const rows = {};
  for (const source of sources.values()) {
    if (!source[LOAD]?.loaded || source.destroyed) continue;
    const kind = source.resource?.constructor?.name || 'other';
    const row = (rows[kind] ||= { images: 0, mpx: 0, onGpu: 0 });
    row.images += 1;
    row.mpx += (source.pixelWidth * source.pixelHeight) / 1e6;
    if (onGpu?.has(source)) row.onGpu += 1;
  }
  for (const row of Object.values(rows)) row.mpx = +row.mpx.toFixed(1);
  return rows;
}

/** Loaded-image stats for QA (count and decoded pixels of URL images). */
export function textureStats() {
  let loaded = 0;
  let pixels = 0;
  for (const source of sources.values()) {
    if (!source[LOAD]?.loaded || source.destroyed) continue;
    loaded++;
    pixels += source.pixelWidth * source.pixelHeight;
  }
  return { urls: sources.size, loaded, mpx: +(pixels / 1e6).toFixed(1) };
}

const UPLOAD_GUARD = Symbol('groddleUploadGuard');
/** #312 (G708): how many times one image is sent to the GPU again after a failed upload. */
export const UPLOAD_RETRIES = 3;

/**
 * PURE (#1400): read the WebGL renderer string when available so desktop/tablet Apple GPU drivers
 * can be detected alongside WebKit UAs without relying on TOUCH_PHONE alone.
 */
function glRendererLabel(renderer) {
  const gl = renderer?.gl;
  if (!gl || typeof gl.getParameter !== 'function') return '';
  let name = '';
  try { name = String(gl.getParameter(gl.RENDERER) || ''); } catch { name = ''; }
  if (!name || /^WebKit WebGL$/i.test(name)) {
    try {
      const ext = gl.getExtension?.('WEBGL_debug_renderer_info');
      if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name);
    } catch { /* not exposed */ }
  }
  return name;
}

/**
 * PURE (#312, #1400): whether `guardImageUploads` should be active for this session.
 * Enabled on phones, on WebKit browsers (Safari / iPadOS / macOS WebKit), and on Apple GPU WebGL
 * drivers off phones so failed texture uploads retry instead of sticking as blank/black boxes.
 * `?uploadguard=1` forces it on; `?uploadguard=0` forces it off.
 */
export function shouldGuardImageUploads({ phone = false, param = null, userAgent = '', renderer = null, glRenderer = '' } = {}) {
  if (param === '1') return true;
  if (param === '0') return false;
  if (phone) return true;
  const ua = String(userAgent || '');
  const isWebKit = /AppleWebKit/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|FxiOS|OPR|OPiOS|Android/i.test(ua);
  if (isWebKit) return true;
  const gpu = String(glRenderer || glRendererLabel(renderer) || '');
  return /Apple GPU|Apple M\d|ANGLE \(Apple\b/i.test(gpu);
}

/**
 * #312 (G708): on an iPhone two rocks drew as opaque black boxes the size of their frame. WebGL
 * samples a texture that never got its pixels as opaque black (an incomplete texture), and Pixi
 * never sends an image again once it has tried. A long phone session runs the GPU close to the
 * memory WebKit allows (G663), so an upload can fail with OUT_OF_MEMORY: the rock sheets were the
 * newest art (Yan Jaggery had just opened), so the first to be uploaded after the memory ran out.
 * This checks each image upload's GL error and, on one, frees what Pixi's texture GC can and
 * unloads the source, so its next draw uploads it again (UPLOAD_RETRIES at most). #1400: also
 * enabled on WebKit / Apple GPU off phones (shouldGuardImageUploads). Returns the stats object
 * (checked, failed, retried, gaveUp), or null when the renderer is not WebGL.
 */
export function guardImageUploads(renderer, { retries = UPLOAD_RETRIES, later = (fn) => setTimeout(fn, 0) } = {}) {
  const sys = renderer?.texture;
  const gl = renderer?.gl;
  if (!sys || !gl || typeof gl.getError !== 'function' || typeof sys.onSourceUpdate !== 'function') return null;
  if (sys[UPLOAD_GUARD]) return sys[UPLOAD_GUARD];
  const stats = { checked: 0, failed: 0, retried: 0, gaveUp: 0, last: '' };
  const tries = new WeakMap();
  const upload = sys.onSourceUpdate;
  // An instance property: Pixi's initSource listens with this.onSourceUpdate, so sources first
  // drawn from now on (every street's art) report here.
  sys.onSourceUpdate = function guardedUpload(source) {
    const out = upload.call(this, source);
    if (!source?.[LOAD]?.loaded || source.destroyed) return out;
    stats.checked += 1;
    const err = gl.getError();
    if (err === gl.NO_ERROR || gl.isContextLost?.()) return out;
    stats.failed += 1;
    stats.last = `${source[LOAD].url} 0x${err.toString(16)}`;
    const n = (tries.get(source) || 0) + 1;
    tries.set(source, n);
    if (n > retries) {
      stats.gaveUp += 1;
      return out;
    }
    later(() => {
      try {
        renderer.textureGC?.run?.();
      } catch { /* nothing to free */ }
      if (source.destroyed) return;
      source.unload();
      stats.retried += 1;
    });
    return out;
  };
  sys[UPLOAD_GUARD] = stats;
  return stats;
}
