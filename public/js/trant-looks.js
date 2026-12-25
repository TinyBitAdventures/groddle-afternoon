/**
 * #735: which picture a trant shows. The one chooser street trees (game.js) and patch trees
 * (features/patches-feature.js) share, and the drawing of the fruit counts between bare and full.
 *
 * Glitch drew a trant from one clip per maturity 1-10 (trees[maturity - 1] in each glitch-items
 * trant_*.as) holding fruit_amt (f_num / f_cap) of the fruit slots its health allows
 * (updateTrantDisplay: fruitPosArray / getFruitingPos [maturity][health]; the fruit tree floors,
 * the others round up and count only the clips there are). The art
 * (tools/vector-sprites/trant-fruit-levels.mjs, under assets/sprites/trants/frames/):
 *  - trant_<species>_m<1-10>.webp: the tree holding all the fruit a health-10 tree shows;
 *  - trant_<species>_m<stage>_f0.webp: bare, for the stages that bear fruit (4-10);
 *  - every count between: the bare still with pieces pasted on in Glitch's order
 *    (trant_<species>_m<stage>_fruit.webp, js/trant-fruit-pieces.js), drawn here once per look.
 *
 * M33 (player-memories audit): health on the leaves. Glitch drew each tree at its health 1-10, one
 * look per health, no bands (updateTrantDisplay: the bean's branches and the egg and bubble clips on
 * frame health, the spice and gas clips on 11 - health, the fruit tree's fol_N leaves on health +/-
 * jitter, held to one seed here). Below health 10 a look is trant_<species>_m<stage>_h<health>.webp
 * (bare, at that health) with that health's pieces (_h<health>_fruit.webp, TRANT_FRUIT_PIECES
 * byHealth), drawn like any count between bare and full; it stands on the health-10 tree's foot and
 * goes sharp when the health-10 tree does. A health with no art drawn yet shows the health-10 tree.
 */
import { createByteLru } from './byte-lru.js?v=3c09d03e';
import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { fruitCapacityAt } from './trants.js?v=b9577da7';
import { TRANT_FRUIT_PIECES } from './trant-fruit-pieces.js?v=9aaba213';
import { hiresSpriteUrl } from './sprite-hires.js?v=52145e13';
import { setTextureFoot } from './sprite-feet.js?v=8ed95d2e';
import { isLoaded, onFailed, onLoaded, textureFromUrl } from './textures.js?v=68c7cf1a';

export const TRANT_FRAMES = 'assets/sprites/trants/frames';
export const TRANT_FRAME_VERSION = 'all-species-cell-3';
/** Every maturity has its own picture, as every maturity had its own clip. */
export const TRANT_STAGES = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The maturity clip a tree draws: trees[maturity - 1], 1-10 (0 draws the sprout; an unknown maturity the tall tree, 7). */
export function trantStage(maturity) {
  const n = Number(maturity ?? 7);
  return Number.isFinite(n) ? clamp(Math.floor(n), 1, 10) : 7;
}

/** The art file of a frame key (trant_fruit_m4, trant_fruit_m4_f0, trant_fruit_m4_fruit). */
export function trantFrameUrl(key) {
  return `${TRANT_FRAMES}/${key}.webp?v=${TRANT_FRAME_VERSION}`;
}

/** M33: a tree's health as it draws, 1-10 (no health: 10, the full tree). */
export function trantHealth(state) {
  const n = Number(state?.health);
  return Number.isFinite(n) ? clamp(Math.floor(n), 1, 10) : 10;
}

/**
 * M33: the pieces of a stage at a health below 10 ({ ids, pieces }), or null when that health has no
 * art drawn (the tree then shows its health-10 look).
 */
export function trantHealthStage(classTsid, stage, health) {
  if (health >= 10) return null;
  return TRANT_FRUIT_PIECES[classTsid]?.byHealth?.[health]?.[stage] || null;
}

/**
 * How many of its fruit a tree shows (updateTrantDisplay): fruit_amt = fruitCount / fruitCapacity
 * of the slots its maturity and health allow; the fruit tree shows the cherries numbered up to
 * floor(fruit_amt * slots), the others the first ceil(fruit_amt * slots) of their fruit clips
 * (below health 10, of the clips that health's picture holds).
 * @param {string} classTsid
 * @param {{ maturity?: number, health?: number, fruitCount?: number, fruitCapacity?: number }} state
 */
export function trantFruitShown(classTsid, state) {
  const sp = TRANT_FRUIT_PIECES[classTsid];
  const stage = trantStage(state?.maturity);
  const h = trantHealth(state);
  const st = trantHealthStage(classTsid, stage, h) || sp?.stages?.[stage];
  if (!st || !st.ids.length) return 0;
  const slots = sp.slots[stage - 1]?.[h - 1] || 0;
  const cap = Number(state?.fruitCapacity ?? fruitCapacityAt(classTsid, stage, h)) || 0;
  const count = Math.max(0, Number(state?.fruitCount) || 0);
  // f_num never passes f_cap in Glitch; a stale count here does not grow fruit the health forbids.
  const amt = cap > 0 ? Math.min(1, count / cap) : 0;
  if (sp.rounding === 'floor') {
    const top = Math.floor(amt * slots);
    return st.ids.filter((id) => id <= top).length;
  }
  return Math.min(Math.ceil(amt * slots), st.ids.filter((id) => id <= slots).length);
}

/**
 * The look of a trant at `maturity`: with its state, holding the fruit it holds; without, holding
 * all a health-10 tree shows. `key` names the look (one per maturity and fruit count); `url` is its
 * file (full or bare), or null for a count drawn from `base` + `pieces` (loadTrantLook).
 * @param {string} classTsid
 * @param {number} maturity
 * @param {object|null} [state]
 */
export function trantLook(classTsid, maturity, state = null) {
  const stage = trantStage(maturity);
  const health = state ? trantHealth(state) : 10;
  const hs = trantHealthStage(classTsid, stage, health);
  if (hs) return trantHealthLook(classTsid, stage, health, hs, state);
  const st = TRANT_FRUIT_PIECES[classTsid]?.stages?.[stage];
  const of = st ? st.ids.length : 0;
  const shown = state && st ? trantFruitShown(classTsid, { ...state, maturity: stage }) : of;
  const name = `${classTsid}_m${stage}`;
  const key = shown >= of ? name : shown <= 0 ? `${name}_f0` : `${name}_n${shown}`;
  return {
    classTsid,
    stage,
    shown,
    of,
    key,
    url: shown >= of ? trantFrameUrl(name) : shown <= 0 ? trantFrameUrl(`${name}_f0`) : null,
    base: of ? trantFrameUrl(`${name}_f0`) : null,
    atlas: of ? trantFrameUrl(`${name}_fruit`) : null,
    pieces: st && shown < of ? st.pieces.slice(0, shown) : [],
  };
}

/**
 * M33: the look of a tree below health 10: that health's bare still with the first `shown` of that
 * health's pieces. `ref` is the health-10 still the tree stands on (its foot, and whether it is drawn
 * sharp).
 */
function trantHealthLook(classTsid, stage, health, hs, state) {
  const name = `${classTsid}_m${stage}`;
  const of = hs.ids.length;
  const shown = of ? trantFruitShown(classTsid, { ...state, maturity: stage, health }) : 0;
  const tenStage = TRANT_FRUIT_PIECES[classTsid]?.stages?.[stage];
  return {
    classTsid,
    stage,
    health,
    shown,
    of,
    key: `${name}_h${health}_n${shown}`,
    url: null,
    base: trantFrameUrl(`${name}_h${health}`),
    atlas: of && hs.pieces.some(Boolean) ? trantFrameUrl(`${name}_h${health}_fruit`) : null,
    pieces: hs.pieces.slice(0, shown),
    ref: trantFrameUrl(tenStage?.ids?.length ? `${name}_f0` : name),
  };
}

/** Every file a look draws from (tests; a count between bare and full takes its bare still and pieces). */
export function trantLookFiles(look) {
  return look.url ? [look.url] : [look.base, look.atlas].filter(Boolean);
}

/** Drawn counts by key: { texture, promise }. */
const drawn = new Map();
/**
 * Decoded base/atlas ImageBitmaps kept in a byte-budgeted LRU (32 MB); closed on eviction. A draw
 * pins the urls it waits on (pinBitmaps) from before its first await to after its last drawImage:
 * an evicted bitmap a draw holds is closed when the last draw holding it lets go, not under it (a
 * closed bitmap throws in drawImage, and the tree never drew).
 */
const TRANT_BITMAP_BUDGET = 32 * 1024 * 1024;
/** Pins by url, and the evicted bitmaps waiting for their url's pins to go. */
const bitmapPins = new Map();
const bitmapEvicted = new Map();
const closeBitmap = (bmp) => {
  try {
    bmp?.close?.();
  } catch {
    // Already closed.
  }
};
const bitmapCache = createByteLru({
  budget: TRANT_BITMAP_BUDGET,
  onEvict(bmp, url) {
    if (!bitmapPins.get(url)) return closeBitmap(bmp);
    let held = bitmapEvicted.get(url);
    if (!held) bitmapEvicted.set(url, (held = new Set()));
    held.add(bmp);
  },
});
const bitmapPending = new Map();

/** Hold `urls`' bitmaps open for a draw; the function returned lets go (once). */
function pinBitmaps(urls) {
  for (const url of urls) bitmapPins.set(url, (bitmapPins.get(url) || 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    for (const url of urls) {
      const n = (bitmapPins.get(url) || 0) - 1;
      if (n > 0) {
        bitmapPins.set(url, n);
        continue;
      }
      bitmapPins.delete(url);
      const held = bitmapEvicted.get(url);
      if (!held) continue;
      bitmapEvicted.delete(url);
      for (const bmp of held) closeBitmap(bmp);
    }
  };
}

function bitmap(url) {
  const cached = bitmapCache.get(url);
  if (cached) return Promise.resolve(cached);
  let p = bitmapPending.get(url);
  if (!p) {
    p = fetchRetry(url)
      .then((res) => {
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return res.blob();
      })
      .then((blob) => createImageBitmap(blob))
      .then((bmp) => {
        bitmapPending.delete(url);
        bitmapCache.set(url, bmp, (bmp.width || 1) * (bmp.height || 1) * 4);
        return bmp;
      }, (err) => {
        bitmapPending.delete(url);
        throw err;
      });
    bitmapPending.set(url, p);
  }
  return p;
}

/** A url at 3x: `name.webp?v=..` -> `name@3x.webp?v=..`. */
const at3x = (url) => url.replace(/\.webp(?=\?|$)/, '@3x.webp');

/**
 * The bare still with the first `shown` pieces pasted on, each replacing its box, at 3x when the
 * game draws sprites sharp (js/sprite-hires.js), else 1x. Its foot is the bare still's.
 */
async function draw(look) {
  const PIXI = globalThis.PIXI;
  // M33: a health look has no hires listing of its own; it goes sharp when its health-10 tree does.
  const hi = look.ref ? (hiresSpriteUrl(look.ref) ? at3x(look.base) : null) : hiresSpriteUrl(look.base);
  const res = hi ? 3 : 1;
  const baseUrl = hi || look.base;
  const atlasUrl = look.atlas && look.pieces.length ? (hi ? at3x(look.atlas) : look.atlas) : null;
  const unpin = pinBitmaps(atlasUrl ? [baseUrl, atlasUrl] : [baseUrl]);
  try {
    const [base, atlas] = await Promise.all([bitmap(baseUrl), atlasUrl ? bitmap(atlasUrl) : null]);
    return paint(PIXI, look, res, base, atlas);
  } finally {
    unpin();
  }
}

/**
 * #1829: static still URL for a trant look when the live stage holds an offscreen CanvasSource
 * (partially harvested health-10 trants and health 1-9 trants). Health-10 trees with fruit showing
 * fall back to their full-fruit still; bare or sub-10-health trees use their exact `base` still.
 */
export function trantHomeLayoutUrl(look) {
  if (!look) return null;
  if (look.url) return look.url;
  if (look.health == null && look.shown > 0 && look.classTsid && look.stage) {
    return trantFrameUrl(`${look.classTsid}_m${look.stage}`);
  }
  return look.base || look.ref || null;
}

/** draw's picture: the bare still with its pieces pasted on, as a Texture. */
function paint(PIXI, look, res, base, atlas) {
  const canvas = document.createElement('canvas');
  canvas.width = base.width;
  canvas.height = base.height;
  // #1000: keep 3x trant sheet compositing on the CPU before uploading to WebGL.
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
  ctx.drawImage(base, 0, 0);
  for (const piece of look.pieces) {
    if (!piece) continue;
    const [ax, ay, w, h, x, y] = piece.map((n) => n * res);
    ctx.clearRect(x, y, w, h);
    ctx.drawImage(atlas, ax, ay, w, h, x, y, w, h);
  }
  const source = new PIXI.CanvasSource({ resource: canvas, resolution: res, scaleMode: 'linear', autoGarbageCollect: true });
  // #1829: CanvasSource has no groddleUrl; expose the static still so profile dioramas keep the tree.
  const fallback = trantHomeLayoutUrl(look);
  if (fallback) source.homeLayoutUrl = fallback;
  const texture = new PIXI.Texture({ source, label: look.key });
  setTextureFoot(texture, look.ref || look.base);
  return texture;
}

/**
 * The look's Texture once it is ready, else null (and it starts loading or drawing it: ask again,
 * as the game's ticker does, to swap it in).
 */
export function trantLookTexture(look) {
  if (look.url) {
    const tex = textureFromUrl(look.url);
    return isLoaded(tex.source) ? tex : null;
  }
  let entry = drawn.get(look.key);
  if (!entry) {
    entry = { texture: null, promise: null };
    entry.promise = draw(look).then(
      (texture) => (entry.texture = texture),
      () => {
        drawn.delete(look.key);
        return null;
      }
    );
    drawn.set(look.key, entry);
  }
  return entry.texture;
}

/** The look's Texture when it is ready (null when it cannot load). */
export function loadTrantLook(look) {
  if (look.url) {
    const tex = textureFromUrl(look.url);
    if (isLoaded(tex.source)) return Promise.resolve(tex);
    return new Promise((resolve) => {
      onLoaded(tex.source, () => resolve(tex));
      onFailed(tex.source, () => resolve(null));
    });
  }
  trantLookTexture(look);
  return drawn.get(look.key)?.promise ?? Promise.resolve(null);
}

/**
 * #735 review: start loading what any fruit count of this look's maturity is drawn from (its full
 * and bare stills, the bare still and pieces at the density draw() takes), so the next harvest's
 * look is a canvas draw away instead of a download. Street trees warm theirs when they are drawn.
 */
export function warmTrantLook(look) {
  const full = `${TRANT_FRAMES}/${look.classTsid}_m${look.stage}.webp?v=${TRANT_FRAME_VERSION}`;
  try {
    textureFromUrl(full);
    if (!look.base) return;
    if (look.ref) {
      // M33: a health look: its own bare still and pieces, at the density its health-10 tree takes.
      const sharp = Boolean(hiresSpriteUrl(look.ref));
      bitmap(sharp ? at3x(look.base) : look.base).catch(() => {});
      if (look.atlas) bitmap(sharp ? at3x(look.atlas) : look.atlas).catch(() => {});
      return;
    }
    textureFromUrl(look.base);
    const hi = hiresSpriteUrl(look.base);
    bitmap(hi || look.base).catch(() => {});
    bitmap(hi ? at3x(look.atlas) : look.atlas).catch(() => {});
  } catch {
    // No Pixi or no fetch (Node): nothing to warm.
  }
}

/**
 * #735 review: what a tree whose look changed shows now: its new look once that is ready, else the
 * picture it already shows (never the picture of another maturity or fruit count, which flashed a
 * full tree for half a second after every harvest), and only a tree with no picture yet takes
 * `standIn()`. Patch trees already wait for their look (features/patches-feature.js).
 * @param {ReturnType<typeof trantLook>} look
 * @param {any} current the Texture the tree shows, or null
 * @param {() => any} [standIn]
 */
export function trantShownTexture(look, current, standIn = () => null) {
  return trantLookTexture(look) || current || standIn();
}
