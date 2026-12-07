/**
 * R59b (rook fight lag, 2026-12-01): GPU uploads spread over frames.
 *
 * A sharp copy (js/sprite-hires.js) arrived in a promise callback and was uploaded there and then,
 * the whole sheet in one texImage2D, whenever the decode happened to finish: in a Rook fight that
 * was a stun or a hit, and the Rook's head clips are some 50 MB each at 3x. Pixi resized the 1x
 * texture in place, and that re-upload of a texture already in use took 300 to 700 ms in Chrome,
 * where a fresh texture of the same size took 6 to 50 ms.
 *
 * Here each upload is a job with its size in bytes, run at the start of an animation frame: one
 * frame runs jobs until the next would pass UPLOAD_FRAME_BYTES (always at least one job), the rest
 * wait for the next frame. Callers cut big sheets into bands that fit (sprite-hires-runtime.js).
 * Without requestAnimationFrame (Node tests) a job runs at once. uploadSource() makes a source's
 * GPU copy now (the renderer's initSource), so a preloaded sheet is on the GPU before it is drawn.
 */

/** About 5 ms of upload a frame on a desktop GPU (a fresh 6 MB texture took 4 to 6 ms in Chrome). */
export const UPLOAD_FRAME_BYTES = 6 * 1024 * 1024;

const queue = [];
let scheduled = false;
let renderer = null;
/** Test seam: the frame scheduler (requestAnimationFrame). */
let frameScheduler = null;
const stats = { jobs: 0, bytes: 0, frames: 0, maxFrameBytes: 0, maxFrameJobs: 0, uploads: 0 };

/** The renderer uploads go to (game.js, through sprite-hires installHiresFirstDraw). */
export function setUploadRenderer(r) {
  renderer = r || null;
}

export function uploadRenderer() {
  return renderer;
}

/** Test seam: run frames with `fn(cb)` instead of requestAnimationFrame (null: back to it). */
export function setUploadFrameScheduler(fn) {
  frameScheduler = typeof fn === 'function' ? fn : null;
}

function scheduler() {
  if (frameScheduler) return frameScheduler;
  const raf = globalThis.requestAnimationFrame;
  return typeof raf === 'function' ? raf.bind(globalThis) : null;
}

/**
 * Queue `run` (an upload of about `bytes`); resolves with what it returns (false if it throws).
 * Jobs run in the order queued.
 */
export function queueUpload(run, bytes = 0) {
  return new Promise((resolve) => {
    queue.push({ run, bytes: Math.max(0, Number(bytes) || 0), resolve });
    schedule();
  });
}

/**
 * #1045: frames stop in a tab out of sight (no requestAnimationFrame), and an image load now waits on
 * the pump (js/textures.js fills its pictures in through it): a timer runs the share then, so a load
 * started in a hidden tab still lands. Whichever comes first runs it; the other finds it done.
 */
export const PUMP_FALLBACK_MS = 120;

function schedule() {
  if (scheduled || !queue.length) {
    if (!queue.length) settleDrained();
    return;
  }
  const next = scheduler();
  if (!next) {
    // No frames (Node): everything now, in order.
    while (queue.length) runJob(queue.shift());
    settleDrained();
    return;
  }
  scheduled = true;
  const turn = ++pumpTurn;
  const run = () => {
    if (turn !== pumpTurn || !scheduled) return;
    pumpFrame();
  };
  next(run);
  if (!frameScheduler && typeof setTimeout === 'function') {
    const t = setTimeout(run, PUMP_FALLBACK_MS);
    t?.unref?.();
  }
}
let pumpTurn = 0;

/** #1045: waiters for an empty queue (whenUploadsDrained). */
let drainWaiters = [];
function settleDrained() {
  if (queue.length || !drainWaiters.length) return;
  const waiting = drainWaiters;
  drainWaiters = [];
  for (const done of waiting) done(true);
}

/**
 * #1045: resolves once every queued upload has run (at once when none waits). The street trip's
 * loading card waits on it (with its other waits, under a time cap) so a street is shown whole.
 */
export function whenUploadsDrained() {
  if (!queue.length) return Promise.resolve(true);
  return new Promise((resolve) => drainWaiters.push(resolve));
}

function runJob(job) {
  stats.jobs += 1;
  stats.bytes += job.bytes;
  let out = false;
  try {
    out = job.run();
  } catch {
    out = false;
  }
  job.resolve(out);
}

/** One frame's share of the queue. */
export function pumpFrame() {
  scheduled = false;
  let spent = 0;
  let jobs = 0;
  while (queue.length) {
    const job = queue[0];
    if (jobs > 0 && spent + job.bytes > UPLOAD_FRAME_BYTES) break;
    queue.shift();
    spent += job.bytes;
    jobs += 1;
    runJob(job);
  }
  if (jobs) {
    stats.frames += 1;
    stats.maxFrameBytes = Math.max(stats.maxFrameBytes, spent);
    stats.maxFrameJobs = Math.max(stats.maxFrameJobs, jobs);
  }
  schedule();
}

/** True while `source` has a GPU copy on the upload renderer. */
export function onGpu(source) {
  const uid = renderer?.uid;
  return Boolean(source && uid != null && source._gpuData?.[uid]);
}

/** Make `source`'s GPU copy now (no-op without a renderer, or once it has one). True when made. */
export function uploadSource(source) {
  if (!renderer || !source || source.destroyed || onGpu(source)) return false;
  const system = renderer.texture;
  if (typeof system?.initSource !== 'function') return false;
  system.initSource(source);
  stats.uploads += 1;
  return true;
}

/** Keep sources off Pixi's texture GC (20 s unused) while a fight may draw them any moment. */
export function touchSources(sources) {
  const now = renderer?.gc?.now ?? renderer?.textureGC?.count ?? (globalThis.performance?.now?.() ?? Date.now());
  for (const s of sources) {
    if (s && !s.destroyed) s._gcLastUsed = now;
  }
}

/** QA: jobs and bytes run, frames used, the most bytes and jobs in one frame, and what waits. */
export function uploadStats() {
  return { ...stats, waiting: queue.length, waitingBytes: queue.reduce((n, j) => n + j.bytes, 0) };
}

/** Test seam. */
export function resetUploadStats() {
  for (const k of Object.keys(stats)) stats[k] = 0;
}

/**
 * #1045 (R59e): the GPU's side of the street keep. Pixi's texture GC frees a picture's GPU copy once
 * it has gone undrawn for 20 s (game.js gcMaxUnusedTime), so a run through a street every 5 s held
 * the creature, tree and spirit sheets of four streets at once (GPU textures over 1 GB in Chrome).
 * On a trip, the GPU copies Pixi itself may free (autoGarbageCollect: an image or canvas it can upload
 * again) that nothing has drawn since `since` (renderer.gc.now when the street left behind began) are
 * unloaded now: what the street in front and the one just left drew stays. Bakes and render textures
 * (no other copy) are never touched. Returns how many were unloaded.
 */
export function unloadUndrawnSince(r, since) {
  const managed = r?.texture?.managedTextures;
  if (!managed || !Number.isFinite(since)) return 0;
  let n = 0;
  for (const s of [...managed]) {
    if (!s || s.destroyed || !s.autoGarbageCollect || typeof s.unload !== 'function') continue;
    const used = s._gcLastUsed;
    if (!(typeof used === 'number' && used >= 0 && used < since)) continue;
    s.unload();
    n += 1;
  }
  stats.idleUnloads = (stats.idleUnloads || 0) + n;
  return n;
}

/** #1045: the clock Pixi stamps a drawn texture with (renderer.gc.now), or null without one. */
export function gpuClock(r) {
  const now = r?.gc?.now;
  return Number.isFinite(now) ? now : null;
}
