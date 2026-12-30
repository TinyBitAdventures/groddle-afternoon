/**
 * The loading screen, Watch it grow (Austin 2026-12-23). Ours: Glitch's was a globe with an empty sky.
 * The page (play/index.html #boot-loader) draws the logo's hill, path and sun or moon at once; this adds
 * what is alive on it: one of Tiny Speck's six trees (CC0), a different kind each day, which grows a size
 * at a time through its ten real sizes as the start goes (js/boot-progress.js names the steps),
 * butterflies by day and fireflies by night (data-boot-look on <html>). A tap shakes the tree.
 *
 * The seedling is in the page itself (play/index.html boot-seedling). Most of a slow load is the game's
 * code, so most of the growing is spread over it, file by file, and the next size is fetched before it is
 * wanted. The art never holds up the game: one picture at a time, sizes skipped when they come in slower
 * than the start goes, and nothing waits for them. With no loader on the page every call does nothing.
 * Signing out, it shrinks back the same way while the game saves (I831, shrinkBootTree).
 */

/** The six, one a day in this order. */
export const BOOT_TREES = Object.freeze(['fruit', 'spice', 'bean', 'egg', 'bubble', 'gas']);
export const BOOT_SIZES = 10;
/** The code step grows it to this size, evenly over the files. */
export const CODE_SIZES = 7;
/** The size each later step grows to (js/boot-progress.js BOOT_STEPS). */
const STEP_SIZE = Object.freeze({ screen: 7, pictures: 7, sounds: 8, catalogs: 8, recipes: 8, world: 9, street: 9, look: 10 });
/** The pictures take a while on a slow connection: it grows once more this long into them. */
export const PICTURES_GROW_MS = 3000;
/**
 * Seedling to full grown takes at least this long (Austin 2026-12-23: "slow the loading down to 3 seconds of
 * smooth tree growth"): on a fast connection the game waits for the tree. A longer load is not held up,
 * beyond FINISH_MS for the last size.
 */
export const TREE_MS = 3000;
/** The full-grown tree is seen this long before the game shows. */
export const GROWN_MS = 300;
export const FINISH_MS = 600;
/** At least this long at each size: nine of them and the full-grown moment fill TREE_MS. */
export const SIZE_MS = 290;
/** A picture slower than this: the tree jumps to the size the start has reached. */
export const SLOW_MS = 600;
/** I831: full grown back to a seedling takes this long at sign-out. The save never waits for it. */
export const SHRINK_MS = 2000;
/** PURE: the day's tree, by the player's own calendar day. */
export function treeOfDay(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return BOOT_TREES[day % BOOT_TREES.length];
}

/** PURE: the size (1 to 10) for a step; `share` is how much of the code is in, 0 to 1. */
export function treeSizeFor(step, share = 0) {
  if (step === 'code') return 1 + Math.floor(Math.min(1, Math.max(0, share)) * (CODE_SIZES - 1) + 1e-9);
  return STEP_SIZE[step] || 1;
}

/** PURE: the next size to show: one up, or straight to the target when pictures come in slowly. */
export function nextSize(shown, target, lastMs = 0) {
  if (shown >= target) return 0;
  return lastMs > SLOW_MS ? target : shown + 1;
}

/** PURE (I831): the size due `ms` into the shrinking, from the size it began at: evenly down to the seedling. */
export const shrinkSize = (from, ms) => Math.max(1, from - Math.floor((Math.max(0, ms) / SHRINK_MS) * (from - 1) + 1e-9));

/** PURE (I831): when a size is due, in ms from the start of the shrinking. */
export const shrinkAt = (from, size) => (from > 1 ? (SHRINK_MS * (from - size)) / (from - 1) : 0);

/** PURE: how long the game still waits for the tree once it is ready, `grew` ms after the seedling. */
export const finishMs = (grew) => Math.max(FINISH_MS, TREE_MS - grew);

/** PURE: how long to stay at a size: SIZE_MS, or less when finishing with this much time for these sizes. */
export const sizeMs = (leftMs = Infinity, sizes = 1) => Math.min(SIZE_MS, Math.max(0, leftMs) / Math.max(1, sizes));

export const treePicture = (tree, size) => `assets/boot/trees/${tree}-${size}.webp`;

let scene = null;

const still = () => {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
};

/** True while pictures are worth fetching: the page is booting, or the tree was asked for full grown. */
const wanted = (doc) => Boolean(scene?.grown) || Boolean(doc.body?.classList?.contains('is-booting'));

/**
 * Puts a size up. The picture is swapped whole, in one paint, and the little pop is on the tree around it
 * (style.css boot-pop-a and -b take turns): two pictures fading over each other blinked out while the
 * game's code held the page.
 */
function show(img, size) {
  scene.tree.replaceChildren(img);
  scene.tree.classList.toggle('is-odd', !scene.tree.classList.contains('is-odd'));
  scene.tree.dataset.size = String(size);
  scene.shown = size;
  scene.shownAt = Date.now();
  if (size >= BOOT_SIZES) scene.onGrown?.();
}

function pump(doc) {
  if (!scene || scene.busy || scene.shrinking || !wanted(doc)) return;
  if (scene.ready && scene.ready.size <= scene.target && !scene.grown) {
    const { img, size } = scene.ready;
    const left = scene.until ? scene.until - GROWN_MS - scene.shownAt : Infinity;
    const wait = scene.shownAt + sizeMs(left, BOOT_SIZES - scene.shown) - Date.now();
    if (wait > 0) {
      clearTimeout(scene.timer);
      scene.timer = setTimeout(pump, wait, doc);
      return;
    }
    scene.ready = null;
    show(img, size);
  }
  // Up to date: the next size is fetched now, ready for when it is wanted.
  const size = nextSize(scene.shown, scene.target, scene.grown ? Infinity : scene.lastMs) || (scene.ready || scene.shown >= BOOT_SIZES ? 0 : scene.shown + 1);
  if (!size) return;
  scene.busy = true;
  const t0 = Date.now();
  const img = doc.createElement('img');
  img.alt = '';
  img.decoding = 'sync';
  // Ahead of the code's hundreds of files, or it waits behind all of them; each is small (4 to 84 KB).
  img.fetchPriority = 'high';
  const next = (ok) => {
    if (!ok) {
      scene.shown = size; // a picture that would not load is skipped
      if (size >= BOOT_SIZES) scene.onGrown?.();
    } else if (scene.grown) show(img, size);
    else scene.ready = { img, size };
    scene.busy = false;
    pump(doc);
  };
  img.src = treePicture(scene.kind, size);
  img.decode().then(() => {
    scene.lastMs = Date.now() - t0;
    next(true);
  }, () => next(false));
}

/** js/boot-progress.js: the start is on this step (`share`: how much of the code is in, 0 to 1). */
export function growBootTree(step, share = 0, doc = globalThis.document) {
  if (!scene || doc.body?.classList?.contains('online-gated')) return; // not seen yet: the sign-in is up
  scene.from ||= Date.now();
  scene.target = Math.max(scene.target, treeSizeFor(step, share));
  if (step === 'pictures') setTimeout(growBootTree, PICTURES_GROW_MS, 'sounds', 0, doc);
  pump(doc);
}

/** The tree full grown, whatever size it had reached: the game is ready, or the screen is back up to leave (#797). */
export function showGrownTree(doc = globalThis.document) {
  if (!scene) return;
  scene.grown = true; // straight to the last size
  scene.target = BOOT_SIZES;
  pump(doc);
}

/**
 * I831: signing out, the tree goes back down to a seedling, a size at a time over SHRINK_MS, for as long as the save
 * leaves the page up. Nothing waits for it and it never throws: whoever saves goes on to the next page when the save is
 * done, wherever the tree has got to. A slow picture skips to the size due by then, one that will not load is passed
 * over. The full-grown tree stands still for a player who asked for less motion.
 */
export function shrinkBootTree(doc = globalThis.document) {
  if (!scene || scene.shrinking) return;
  if (still() || scene.shown < 2) { showGrownTree(doc); return; }
  scene.shrinking = true;
  clearTimeout(scene.timer);
  scene.tree.classList.add('is-shrinking');
  const from = scene.shown;
  const t0 = Date.now();
  const down = (above) => {
    const size = Math.min(above - 1, shrinkSize(from, Date.now() - t0));
    if (size < 1) return;
    const img = doc.createElement('img');
    img.alt = '';
    img.decoding = 'sync';
    img.fetchPriority = 'low'; // the save goes first
    img.src = treePicture(scene.kind, size);
    img.decode().then(() => {
      setTimeout(() => { show(img, size); down(size); }, Math.max(0, t0 + shrinkAt(from, size) - Date.now()));
    }, () => down(size));
  };
  down(from);
}

/** What flies: two butterflies in the light look, twelve fireflies in the dark one. */
function addFliers(doc, stage, dark) {
  const add = (className, vars, child) => {
    const el = doc.createElement('i');
    el.className = className;
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
    if (child) el.append(doc.createElement('i'));
    stage.append(el);
  };
  if (!dark) {
    add('boot-fly', { '--at': '-1s' }, true);
    add('boot-fly', { '--at': '-8.5s' }, true);
    return;
  }
  const scatter = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 12; i += 1) {
    add('boot-firefly', {
      '--x': `${(6 + scatter(i + 3) * 80).toFixed(1)}%`,
      '--y': (0.03 + scatter(i + 40) * 0.6).toFixed(2),
      '--glow': `${2.6 + (i % 4) * 0.5}s`,
      '--drift': `${6 + (i % 5)}s`,
      '--at': `${-(i * 0.7).toFixed(1)}s`,
    });
  }
}

/** Puts the living parts on the loading screen. Once; false with no loader on the page. */
export function mountBootScene(doc = globalThis.document) {
  const tree = doc?.getElementById?.('boot-tree');
  if (!tree || scene) return false;
  // The page already put the seedling up and named the day's tree.
  const kind = BOOT_TREES.includes(tree.dataset.tree) ? tree.dataset.tree : treeOfDay();
  scene = { tree, kind, shown: tree.firstElementChild ? 1 : 0, shownAt: Date.now(), from: 0, until: 0, ready: null, timer: 0, target: 1, lastMs: 0, busy: false, grown: false, onGrown: null };
  tree.dataset.tree = scene.kind;
  addFliers(doc, tree.parentElement, doc.documentElement.dataset.bootLook === 'dark');
  doc.getElementById('boot-loader').addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('button')) return;
    tree.classList.remove('is-shaken');
    void tree.offsetWidth; // starts the shake over
    tree.classList.add('is-shaken');
  });
  tree.addEventListener('animationend', (e) => { if (e.animationName === 'boot-shake') tree.classList.remove('is-shaken'); });
  pump(doc);
  return true;
}

/**
 * game.js: the game is ready. Resolves when the tree has finished growing, evenly over what is left of
 * TREE_MS; then the game is simply there, with no fade or other transition (Austin 2026-12-23).
 */
export function finishBootTree(loader) {
  if (!scene || !loader || loader.hidden) return Promise.resolve();
  const now = Date.now();
  const left = finishMs(now - (scene.from || now));
  scene.until = now + left;
  scene.target = BOOT_SIZES;
  return new Promise((resolve) => {
    setTimeout(resolve, left); // a picture that never comes holds nothing up
    scene.onGrown = () => setTimeout(resolve, GROWN_MS);
    if (scene.shown >= BOOT_SIZES) scene.onGrown();
    else pump(loader.ownerDocument);
  });
}
