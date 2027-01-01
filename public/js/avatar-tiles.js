/**
 * Picture tiles for the character builder's parts (Austin 2026-11-12), after
 * the 2012 Vanity page's features pane (glitch-client FeaturesVanityTabPane.as,
 * AbstractVanityTabPane.as, FeatureVanityButton.as): each option is a square
 * button showing the part, the worn one ringed, the name as its tooltip, and a
 * "none" button where a part may be left off.
 *
 * Vanity drew each option from the article's own clip (fillButton: the part
 * alone, hair at 0.4 scale, hair and ears tinted with the player's colours) and
 * laid the buttons out in a grid set by its vanity_layout CSS
 * (features_pane_per_page / _cols / _rows, a 347 x 288 pane under the tabs; the
 * CSS is not in the archive, and the shipped AbstractVanityTabPane put every
 * button on page 0 under the pane's mask, so the 2012 page count is unknown).
 * The remake pages them TILE_PAGE at a time with Previous / Next under the
 * grid, and draws each tile from the vector pipeline (js/avatar-compositor.js)
 * as the part on the player's own look, zoomed to the part, so skin and hair
 * colours read as they would be worn.
 *
 * Tiles paint lazily: only the page on screen asks, each look is prepared a few
 * at a time and painted within a few milliseconds a frame, and finished pictures
 * are kept (TILE_CACHE_MAX) so paging back, or picking within a page, redraws
 * from memory. While a tile's look changes (a new hair colour), it keeps its
 * last picture until the new one is ready.
 */
import { drawListFor, paintItems, prepareLook } from './avatar-compositor.js?v=491baaae';
import { drawListBounds, sleeveHidesBracelet } from './avatar-rig.js?v=c3559f28';
import { lookKey, resolveLook } from './avatar-looks.js?v=e43f1b38';

/** Tiles on a page (six across, two down in Classic; six across, two down in a wide Modern panel, four across and three down on a phone; #1582). */
export const TILE_PAGE = 12;
/** Finished tile pictures kept for redraws. */
export const TILE_CACHE_MAX = 180;
/** Smaller tile cache cap in Safe/Simple/Lite mode (#1000) to bound offscreen canvas backing stores. */
export const TILE_CACHE_MAX_LITE = 48;
/** The standing frame the mirror shows at rest. */
export const TILE_FRAME = 801;
/**
 * Types a look may go without: their first tile is None (Vanity's "none" button). Glitch let
 * every clothing slot be empty (GSJS config_base.js clothing_slots, inc_avatar.js
 * avatar_set_clothing sets a slot to 0), so tops, trousers and shoes come off too.
 */
export const NONE_TYPES = Object.freeze(['hair', 'hat', 'glasses', 'bracelet', 'coat', 'shirt', 'dress', 'pants', 'skirt', 'shoes', 'nose', 'ears', 'lines']);
/** Face parts and hair are drawn bare-headed, a top without its coat. */
const HATLESS = new Set(['hair', 'glasses', 'eyes', 'mouth', 'nose', 'ears', 'lines']);
const COATLESS = new Set(['shirt', 'dress', 'pants', 'skirt', 'bracelet']);
/**
 * The smallest square (rig units; a Glitch stands about 120 tall) each part is
 * framed in, so a small part shows with a little of the face round it.
 */
export const TILE_MIN_SPAN = Object.freeze({ eyes: 30, mouth: 30, nose: 28, ears: 36, hair: 48, hat: 44, shoes: 30, bracelet: 22 });

/**
 * The colourway an article is shown in and starts in when it is not its first (an index into its variants). Set on the
 * look as a pick would, so a look saved without one keeps the first. #1954 (Austin 2026-12-28): glitter pants in black,
 * whose glitter shows; their first is pale and hides it.
 */
export const START_COLOURWAY = Object.freeze({ 'pants/glitter_pants': 2 });

/**
 * I828 (flask): the colourway an article is shown in and picked in while only its SEARCH_ALIASES find it, for one whose
 * other words name a single colour. The Mandarin outfit's third (1043) is black with a white collar: a priest's robe.
 * Found by its own name, or with no search, it starts in its first as before.
 */
export const SEARCH_COLOURWAY = Object.freeze({
  'coat/mandarin_outfit': 2,
  'shoes/converse': 7,
});

/**
 * Wear `name` as the look's `type`, dropping what it cannot be worn with
 * (AvatarSwf: skirt excludes dress). A top and trousers stay on under a dress
 * or skirt, as in Glitch (AvatarSwf adds pants, shirt, then skirt or dress;
 * inc_avatar.js saves each slot on its own; #1562, #2312).
 * A new article starts in its first colourway, or its START_COLOURWAY, or `colourway` (searchColourway).
 * Mutates and returns `v` (saved vector fields).
 */
export function pickPart(v, type, name, colourway = null) {
  v.outfit = v.outfit || {};
  v.outfit[type] = name;
  // Another set of lines (I767) keeps the depth picked.
  if (v.variant && !(type === 'lines' && name !== 'none')) delete v.variant[type];
  if (v.tint) delete v.tint[type];
  const start = colourway ?? START_COLOURWAY[`${type}/${name}`];
  if (start) (v.variant ||= {})[type] = start;
  if (type === 'dress' && name !== 'none') v.outfit.skirt = 'none';
  if (type === 'skirt' && name !== 'none') v.outfit.dress = 'none';
  return v;
}

const clone = (v) => JSON.parse(JSON.stringify(v || {}));

/**
 * The saved fields a tile draws: the player's look wearing `name`, the worn
 * one in its chosen colours, without a hat over a face part or hair and
 * without a coat over a top or trousers, and a bracelet on a bare arm.
 * One a search found by its color (`colourway`) shows that color, the worn one too: it is what a click gives.
 */
export function tileFields(vector, type, name, worn, colourway = null) {
  const v = clone(vector);
  if (name !== worn || colourway != null) pickPart(v, type, name, colourway);
  v.outfit = v.outfit || {};
  if (HATLESS.has(type)) v.outfit.hat = 'none';
  if (type === 'lines') v.outfit.hair = 'none'; // I767: a fringe would hide the brow's
  if (COATLESS.has(type)) v.outfit.coat = 'none';
  // A bracelet on a bare arm: a long sleeve would hide it (avatar-rig.js sleeveHidesBracelet).
  if (type === 'bracelet') { v.outfit.shirt = 'none'; v.outfit.dress = 'none'; }
  return v;
}

/** The resolved look and its cache key for one tile at `px` device pixels. */
export function tileJob(vector, type, name, worn, catalog, px, colourway = null) {
  const look = resolveLook(tileFields(vector, type, name, worn, colourway), catalog);
  return { type, name, px, look, key: `${type}:${name}@${px}|${lookKey(look)}`, family: `${type}:${name}@${px}` };
}

/** The same for one colourway of the worn article, on its colour button (#2312: avatar-looks.js colourwaysChangeArt). */
export function colourwayJob(vector, type, name, i, catalog, px) {
  const v = tileFields(vector, type, name, name);
  (v.variant ||= {})[type] = i;
  if (v.tint) delete v.tint[type];
  const look = resolveLook(v, catalog);
  return { type, name, px, look, key: `${type}:${name}@${px}|${lookKey(look)}`, family: `${type}:${name}@${px}#${i}` };
}

/** Pages for n tiles (at least one). */
export const pageCount = (n, per = TILE_PAGE) => Math.max(1, Math.ceil(n / per));

/**
 * Extra search terms for articles whose colourways or names players look for under another word
 * (#1296: Elven hat holds the four Glitchmas/Santa variants 1295, 1309, 1310, 1311).
 */
export const SEARCH_ALIASES = Object.freeze({
  elven_boy_hat: Object.freeze(['santa', 'santa hat', 'glitchmas', 'christmas', 'xmas', 'antlers', 'holly', 'holiday', 'elf']),
  elven_boy_top: Object.freeze(['elf', 'santa', 'glitchmas', 'christmas', 'xmas', 'holiday']),
  deer: Object.freeze(['reindeer', 'antlers', 'glitchmas', 'christmas']),
  yeti: Object.freeze(['glitchmas', 'grichmas', 'christmas', 'winter']),
  // #1954: what people look for them by.
  mens_laceup_shoes: Object.freeze(['bowling shoes', 'sneakers', 'trainers']),
  glitter_pants: Object.freeze(['disco', 'dance', 'party', 'sparkle', 'sequin']),
  glitter_jacket: Object.freeze(['disco', 'dance', 'party', 'sparkle', 'sequin']),
  catwoman_pants: Object.freeze(['ladycat', 'lady cat', 'cat burglar', 'cat tail']),
  catwoman_mask: Object.freeze(['ladycat', 'lady cat', 'cat burglar']),
  catwoman_shirt: Object.freeze(['ladycat', 'lady cat', 'cat burglar']),
  catwoman_shoes: Object.freeze(['ladycat', 'lady cat', 'cat burglar']),
  striped_tuque: Object.freeze(['beanie', 'toque', 'winter', 'knit']),
  beanies_guy_hat: Object.freeze(['tuque', 'toque', 'winter', 'knit']),
  xmas_sweater: Object.freeze(['glitchmas', 'christmas', 'holiday', 'winter']),
  Candy_Cane_Sweater: Object.freeze(['glitchmas', 'christmas', 'xmas', 'holiday', 'winter']),
  Xmas_RainPiggy_Sweater: Object.freeze(['glitchmas', 'christmas', 'holiday', 'winter', 'reindeer']),
  Xmas_Tree_Sweater: Object.freeze(['glitchmas', 'christmas', 'holiday', 'winter']),
  Xmas_Yeti_Sweater: Object.freeze(['glitchmas', 'grichmas', 'christmas', 'holiday', 'winter']),
  snow_boots: Object.freeze(['winter', 'glitchmas', 'christmas']),
  pumpkin_mask: Object.freeze(['halloween', 'zilloween', 'jack o lantern']),
  evil: Object.freeze(['halloween', 'zilloween', 'demon', 'horns']),
  dotd_mask: Object.freeze(['halloween', 'zilloween', 'skull', 'sunflower day of the dead mask', 'santa muerte mask']),
  mexican_dead_hat: Object.freeze(['halloween', 'zilloween', 'skull', 'day of the dead sombrero', 'sombrero']),
  // Tiny Speck's blog names for single colourways (#1562; labels.mjs takes the names that cover a whole article).
  top_fur_boots: Object.freeze(['biscuit fuzz boots', 'chestnut snow boots']),
  rain_boots: Object.freeze(['wellies', 'tangerine wellies', 'yellow wellies']),
  revolution_military_shirt: Object.freeze(['green revolution shirt']),
  chinese_dress: Object.freeze(['shanghai sunshine dress']),
  tree_print_summer_dress: Object.freeze(['feijoa green summer dress']),
  plaid_coat: Object.freeze(['mocha pea coat', 'pea coat']),
  fez_hat: Object.freeze(['tarboosh']),
  Shirt_and_Tie: Object.freeze(['black shirt and white tie']),
  dead_mask_asia: Object.freeze(['screaming skull mask', 'skull']),
  lucha_libre: Object.freeze(['irish fly']),
  three_layer_skirt: Object.freeze(['singing revolution']),
  sunray_top: Object.freeze(['rebuild nippon shirt']),
  native_top: Object.freeze(['nuxalk top', 'tsimshian top']),
  native_pants: Object.freeze(['nuxalk', 'tsimshian']),
  lady_cake_dress: Object.freeze(['chocolate punch-out dress']),
  // What players remember them by (#1562): the skull buckle and tail are drawn by the dress art.
  rook_dress: Object.freeze(['skull', 'tail', 'rook', 'navy', 'tattered']),
  nose_20101109E: Object.freeze(['cat nose', 'animal nose', 'small dark nose']),
  // #1954: plain words for things with a brand's or a maker's name, and everything for the beach under "beach".
  havaianas: Object.freeze(['flip flops', 'flip-flops', 'flipflops', 'sandals', 'beach', 'summer']),
  cross_strap_sandals: Object.freeze(['beach', 'summer']),
  nike_strap_sandals: Object.freeze(['beach', 'summer']),
  rose_sandals: Object.freeze(['beach', 'summer']),
  sandals_with_heels: Object.freeze(['beach', 'summer']),
  wide_strap_sandals: Object.freeze(['slides', 'beach', 'summer']),
  crocs_with_socks: Object.freeze(['clogs', 'sandals']),
  geta: Object.freeze(['sandals']),
  Hawaii_long: Object.freeze(['hawaiian', 'tropical', 'beach', 'summer']),
  polka_dot_bikini_top: Object.freeze(['swimsuit', 'swimming', 'bathing suit', 'beach', 'summer']),
  polka_dot_bikini_bottom: Object.freeze(['swimsuit', 'swimming', 'bathing suit', 'beach', 'summer']),
  mask_and_snorkel: Object.freeze(['swimming', 'diving', 'goggles', 'beach', 'summer']),
  hawaiian_shirt: Object.freeze(['aloha', 'tropical', 'beach', 'summer']),
  girl_straw_hat: Object.freeze(['sun hat', 'beach', 'summer']),
  man_straw_hat: Object.freeze(['straw hat', 'sun hat', 'beach', 'summer']),
  floral_print_sundress: Object.freeze(['sun dress', 'beach', 'summer']),
  cargo_shorts: Object.freeze(['beach', 'summer']),
  lightweight_shorts: Object.freeze(['swim trunks', 'swimming', 'beach', 'summer']),
  glasses_sunglasses: Object.freeze(['shades', 'beach', 'summer']),
  crabpod_headphones: Object.freeze(['earphones', 'headset', 'crabphones', 'music']),
  // I1274: kept under Dress, where nobody looks for them.
  censor_bar_boys: Object.freeze(['censored', 'censor bars', 'bars']),
  censor_bar_girls: Object.freeze(['censored', 'censor bars', 'bars']),
  // I828: every one of these is its black colourway (SEARCH_COLOURWAY), so words for another of its colors do not go here.
  mandarin_outfit: Object.freeze(['priest', 'vicar', 'robe', 'cassock', 'black robe', 'clerical robe', 'clergy', 'minister', 'pastor', 'white collar']),
  // #2312 (Hawkwell): Converse variants 6 and 7 have glowing animated LED soles hidden behind plain sneaker chips.
  converse: Object.freeze(['led', 'led shoes', 'light up', 'light-up', 'glow', 'blinking', 'sneakers', 'trainers']),
});

const searchText = (q) => String(q || '').trim().toLowerCase();
const byName = (o, s) => String(o.label || '').toLowerCase().includes(s) || String(o.name).toLowerCase().includes(s);
const byAlias = (o, s) => Boolean(SEARCH_ALIASES[o.name]?.some((a) => a.includes(s)));

/** Options matching a search (label, article name, or alias), None kept only with no search. */
export function filterOptions(options, q) {
  const s = searchText(q);
  if (!s) return options;
  return options.filter((o) => o.name !== 'none' && (byName(o, s) || byAlias(o, s)));
}

/** I1274: the search looks in the other parts too from this many letters, and shows this many of what it finds. */
export const OTHER_MIN_LETTERS = 3;
export const OTHER_MAX = 12;

/**
 * PURE (I1274): what a search finds in the other parts ([{ type, title, options }]): the ones whose name has
 * a word starting with it first, then a name with it anywhere, then another word for it (SEARCH_ALIASES).
 */
export function otherFinds(parts, q, max = OTHER_MAX) {
  const s = searchText(q);
  if (s.length < OTHER_MIN_LETTERS) return { finds: [], total: 0 };
  const rank = (o) => (` ${String(o.label || '').toLowerCase()}`.includes(` ${s}`) ? 0 : byName(o, s) ? 1 : 2);
  const all = (parts || []).flatMap(({ type, title, options }) => filterOptions(options, s).map((option) => ({ type, title, option, rank: rank(option) })));
  return { finds: all.sort((a, b) => a.rank - b.rank).slice(0, max), total: all.length };
}

/** PURE (I828): the colourway to show and pick `option` in under this search (SEARCH_COLOURWAY), or null for its usual one. */
export function searchColourway(type, option, q) {
  const s = searchText(q);
  if (!s || byName(option, s) || !byAlias(option, s)) return null;
  return SEARCH_COLOURWAY[`${type}/${option.name}`] ?? null;
}

/**
 * Which page to show: the asked one in range, or (when the worn part changed
 * since the last draw, as Random, Reset or a preset do) the page holding it.
 * state: { q, page, seen }, kept per type by the caller.
 */
export function pageFor(state, list, worn, per = TILE_PAGE) {
  const pages = pageCount(list.length, per);
  if (state.seen !== worn || state.page == null) {
    const i = list.findIndex((o) => o.name === worn);
    if (i >= 0) state.page = Math.floor(i / per);
    state.seen = worn;
  }
  state.page = Math.max(0, Math.min(pages - 1, Number(state.page) || 0));
  return state.page;
}

/** Flatten a draw list to the plain items one source painted (for its bounds). */
export function itemsOf(items, src, out = []) {
  for (const it of items) {
    if (it.items) itemsOf(it.items, src, out);
    else if (it.src === src) out.push(it);
  }
  return out;
}

/** The whole face, the same for every set of lines (I767), so they can be told apart. */
const LINES_FRAME = Object.freeze([-33, -58, 58]);

/**
 * The square a tile shows (rig units): the part's bounds, at least
 * TILE_MIN_SPAN wide, with a little room round it; the whole look when the
 * part draws nothing.
 */
export function tileFrame(partBounds, lookBounds, type) {
  if (type === 'lines') return LINES_FRAME;
  const b = partBounds || lookBounds || [-40, -120, 40, 0];
  const cx = (b[0] + b[2]) / 2;
  const cy = (b[1] + b[3]) / 2;
  const span = Math.max(b[2] - b[0], b[3] - b[1], TILE_MIN_SPAN[type] || 0) * 1.14;
  return [cx - span / 2, cy - span / 2, span];
}

/**
 * #1000: a CPU-backed 2D context (willReadFrequently) so painting or blitting avatar tiles
 * never spins up GPU-accelerated Skia 2D contexts that trip Intel D3D11 resets.
 */
function cpu2d(canvas) {
  return canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
}

function releaseCanvas(canvas) {
  if (!canvas) return;
  try { canvas.width = 0; canvas.height = 0; } catch { /* stub or read-only */ }
}

/** Paint a prepared look into a square canvas, framed on its `name` part. */
export function paintTile(prep, canvas, type, name) {
  const items = drawListFor(prep, TILE_FRAME);
  const part = drawListBounds(itemsOf(items, name), prep.shapeOf);
  const [x, y, span] = tileFrame(part, part ? null : drawListBounds(items, prep.shapeOf), type);
  const w = canvas.width;
  const s = w / span;
  const ctx = cpu2d(canvas);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, canvas.height);
  paintItems(ctx, items, prep.sources, [s, 0, 0, s, -x * s, -y * s]);
  return canvas;
}

/**
 * The tile painter: request(canvas, job) shows the finished picture now when
 * it is kept, else the tile's last one, and queues the job. Looks are
 * prepared `concurrency` at a time; paints run on animation frames within
 * `budgetMs` (at least one a frame). A canvas taken off the page is skipped.
 */
export function createTileArt({
  prepare = prepareLook,
  paint = paintTile,
  frame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16)),
  now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  makeCanvas = (px) => Object.assign(document.createElement('canvas'), { width: px, height: px }),
  budgetMs = 6,
  concurrency = 3,
  lite = false,
  max = lite ? TILE_CACHE_MAX_LITE : TILE_CACHE_MAX,
  onError = (err) => console.warn('avatar tile failed', err),
} = {}) {
  const done = new Map(); // key -> canvas, oldest first
  const last = new Map(); // family -> canvas (the latest picture of a tile, any look)
  const waiting = []; // { canvas, job } still to prepare
  const ready = []; // { canvas, job, prep } to paint
  const pending = new Map(); // key -> [canvas...] asked while it was being made
  let cap = Math.max(0, Number(max) || 0);
  let preparing = 0;
  let pumping = false;
  const stats = { painted: 0, hits: 0, longestMs: 0, frames: 0 };

  const live = (canvas) => canvas && canvas.isConnected !== false;
  const blit = (canvas, src, state) => {
    if (canvas.width !== src.width || canvas.height !== src.height) { canvas.width = src.width; canvas.height = src.height; }
    const ctx = cpu2d(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0);
    if (canvas.dataset) canvas.dataset.art = state;
  };
  const trim = () => {
    while (done.size > cap) {
      const [k, old] = done.entries().next().value;
      done.delete(k);
      for (const [f, p] of last) if (p === old) last.delete(f);
      releaseCanvas(old);
    }
  };
  const keep = (job, pic) => {
    const prev = done.get(job.key);
    if (prev && prev !== pic) {
      for (const [f, p] of last) if (p === prev) last.delete(f);
      releaseCanvas(prev);
    }
    done.delete(job.key);
    done.set(job.key, pic);
    last.set(job.family, pic);
    trim();
  };
  const settle = (key, fn) => {
    const list = pending.get(key) || [];
    pending.delete(key);
    for (const c of list) fn(c);
  };
  const pump = () => {
    pumping = false;
    stats.frames += 1;
    const t0 = now();
    while (ready.length) {
      const { job, prep } = ready.shift();
      if (done.has(job.key)) { settle(job.key, (c) => live(c) && blit(c, done.get(job.key), 'ready')); continue; }
      if (!(pending.get(job.key) || []).some(live)) { pending.delete(job.key); continue; }
      const t = now();
      try {
        const pic = paint(prep, makeCanvas(job.px), job.type, job.name);
        stats.longestMs = Math.max(stats.longestMs, now() - t);
        stats.painted += 1;
        keep(job, pic);
        settle(job.key, (c) => live(c) && blit(c, pic, 'ready'));
      } catch (err) {
        settle(job.key, () => {});
        onError(err);
      }
      if (now() - t0 >= budgetMs) break;
    }
    if (ready.length) schedule();
  };
  const schedule = () => {
    if (pumping) return;
    pumping = true;
    frame(pump);
  };
  const next = () => {
    while (preparing < concurrency && waiting.length) {
      const job = waiting.shift();
      if (!(pending.get(job.key) || []).some(live)) { pending.delete(job.key); continue; }
      preparing += 1;
      Promise.resolve()
        .then(() => prepare(job.look))
        .then((prep) => { ready.push({ job, prep }); schedule(); })
        .catch((err) => { settle(job.key, () => {}); onError(err); })
        .finally(() => { preparing -= 1; next(); });
    }
  };

  return {
    stats,
    /** Show `job` in `canvas` (now when kept, else soon). Returns 'ready', 'stale' or 'queued'. */
    request(canvas, job) {
      const hit = done.get(job.key);
      if (hit) {
        done.delete(job.key);
        done.set(job.key, hit);
        stats.hits += 1;
        blit(canvas, hit, 'ready');
        return 'ready';
      }
      const old = last.get(job.family);
      if (old) blit(canvas, old, 'stale');
      else if (canvas.dataset) canvas.dataset.art = 'queued';
      const list = pending.get(job.key);
      if (list) { list.push(canvas); return old ? 'stale' : 'queued'; }
      pending.set(job.key, [canvas]);
      waiting.push(job);
      next();
      return old ? 'stale' : 'queued';
    },
    /** Pictures kept (for tests and the QA hook). */
    get size() { return done.size; },
    get max() { return cap; },
    setMax(nextMax) { cap = Math.max(0, Number(nextMax) || 0); trim(); },
    has: (key) => done.has(key),
    clear() {
      const released = new Set();
      for (const pic of done.values()) { released.add(pic); releaseCanvas(pic); }
      for (const pic of last.values()) if (!released.has(pic)) releaseCanvas(pic);
      done.clear();
      last.clear();
    },
  };
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * I325: the builder's line under the bracelets (game.js renderStyleChips), as the hats have one for hair: said
 * while the look's sleeves cover the bracelet it wears. Its room is kept while hidden, so nothing jumps.
 */
export const SLEEVES_COVER = 'Your sleeves cover your bracelet.';
export function braceletNote(box, vector, catalog, prepare = prepareLook) {
  const note = el('p', 'avatar-note avatar-hat-note', SLEEVES_COVER);
  note.dataset.off = '1';
  note.setAttribute('aria-hidden', 'true');
  box.appendChild(note);
  return Promise.resolve(prepare(resolveLook(vector, catalog))).then((prep) => {
    if (!sleeveHidesBracelet(prep.look)) return false;
    delete note.dataset.off;
    note.removeAttribute('aria-hidden');
    return true;
  }).catch(() => false);
}

function button(cls, text) {
  const b = el('button', cls, text);
  b.type = 'button';
  return b;
}

/**
 * One part's tiles: the search (long lists), the page of tiles, the name of
 * the one pointed at (else the worn one), and Previous / Next. Each tile is a
 * button.avatar-style-chip.avatar-tile with data-type and data-name (the QA
 * and Reimagined hooks the name chips had), its label as title and
 * aria-label, aria-pressed on the worn one.
 *
 * Keys: arrows move between tiles (past the edge of a page, onto the next
 * one), Home / End jump within the page, Page Up / Page Down turn pages,
 * Enter or Space wears the tile.
 *
 * I1274: from three letters the search also finds pieces in the `others` (asked then; { type, title, options, worn }),
 * shown under the part's own with the part's name; a click (onPickOther) wears one.
 *
 * @param {HTMLElement} box  #avatar-swatches
 * @param {{ type: string, title: string, options: { name: string, label: string }[], worn: string,
 *   state: { q?: string, page?: number, seen?: string }, onPick: (name: string, colourway: number|null) => void,
 *   draw: (canvas: HTMLCanvasElement, name: string, cssPx: number, colourway: number|null) => void, per?: number,
 *   others?: () => { type: string, title: string, options: { name: string, label: string }[], worn: string }[],
 *   onPickOther?: (type: string, name: string, colourway: number|null) => void,
 *   drawOther?: (canvas: HTMLCanvasElement, type: string, name: string, cssPx: number, colourway: number|null) => void }} opts
 * @returns {HTMLElement} the tile grid (.avatar-style-row)
 */
export function renderPartTiles(box, { type, title, options, worn, state, onPick, draw, per = TILE_PAGE, others = null, onPickOther = null, drawOther = null }) {
  const wrap = el('div', 'avatar-tiles');
  wrap.dataset.type = type;
  let search = null;
  if (options.length > per) {
    search = el('input', 'avatar-search');
    search.type = 'search';
    search.placeholder = `Search ${options.filter((o) => o.name !== 'none').length} ${title.toLowerCase()} styles`;
    search.setAttribute('aria-label', `Search ${title.toLowerCase()} styles`);
    search.value = state.q || '';
    search.dataset.type = type;
    wrap.appendChild(search);
  }
  const row = el('div', 'avatar-style-row avatar-tile-row');
  row.dataset.type = type;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', `${title} styles`);
  const caption = el('p', 'avatar-tile-caption');
  caption.setAttribute('aria-hidden', 'true');
  const empty = el('p', 'avatar-note', 'No style matches that.');
  const pager = el('div', 'avatar-pager');
  pager.dataset.type = type;
  const prev = button('avatar-page-btn avatar-page-prev', '‹');
  prev.setAttribute('aria-label', `Previous ${title.toLowerCase()} page`);
  const label = el('span', 'avatar-page-label');
  label.setAttribute('aria-live', 'polite');
  const nextBtn = button('avatar-page-btn avatar-page-next', '›');
  nextBtn.setAttribute('aria-label', `Next ${title.toLowerCase()} page`);
  pager.append(prev, label, nextBtn);
  const finds = el('div', 'avatar-finds');
  finds.hidden = true;
  wrap.append(row, caption, empty, pager, finds);
  box.appendChild(wrap);

  const wornLabel = options.find((o) => o.name === worn)?.label || '';
  const say = (text) => { caption.textContent = text || wornLabel; };
  let list = filterOptions(options, state.q);

  // I1274: the other parts' pieces, when the search finds any (their tiles paint as this part's do).
  const fillFinds = () => {
    for (const c of finds.querySelectorAll?.('canvas') || []) releaseCanvas(c);
    finds.innerHTML = '';
    const parts = search && others && searchText(state.q).length >= OTHER_MIN_LETTERS ? others() : [];
    const got = otherFinds(parts, state.q);
    finds.hidden = !got.finds.length;
    // Nothing in this part: the finds stand where its tiles would (style.css .avatar-tiles.only-finds).
    wrap.classList.toggle('only-finds', !finds.hidden && !list.length);
    wrap.classList.toggle('has-finds', !finds.hidden);
    if (finds.hidden) return;
    const of = got.total > got.finds.length ? ` (${got.finds.length} of ${got.total})` : '';
    const head = el('p', 'avatar-note', list.length ? `Also in other parts${of}:` : `Nothing here matches that. Found in other parts${of}:`);
    head.setAttribute('role', 'status');
    const grid = el('div', 'avatar-tile-row avatar-finds-row');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Found in other parts');
    const jobs = got.finds.map(({ type: t, title: part, option }) => {
      const worns = parts.find((o) => o.type === t)?.worn === option.name;
      const b = button('avatar-find');
      b.dataset.find = `${t}/${option.name}`;
      b.title = option.label;
      b.setAttribute('aria-label', `${option.label}, ${part}`);
      b.setAttribute('aria-pressed', worns ? 'true' : 'false');
      const pic = el('span', `avatar-style-chip avatar-tile${worns ? ' active' : ''}`);
      const art = el('canvas', 'avatar-tile-art');
      art.width = 2;
      art.height = 2;
      art.setAttribute('aria-hidden', 'true');
      pic.appendChild(art);
      b.append(pic, el('span', 'avatar-find-part', part));
      const colourway = searchColourway(t, option, state.q);
      b.addEventListener('click', () => onPickOther?.(t, option.name, colourway));
      grid.appendChild(b);
      return { art, pic, t, name: option.name, colourway };
    });
    finds.append(head, grid);
    let cssPx = 0;
    for (const j of jobs) {
      cssPx ||= Math.round(j.art.clientWidth || j.pic.clientWidth || 56);
      drawOther?.(j.art, j.t, j.name, cssPx, j.colourway);
    }
  };

  const fill = (focusIndex = null) => {
    list = filterOptions(options, state.q);
    const pages = pageCount(list.length, per);
    const page = pageFor(state, list, worn, per);
    for (const c of row.querySelectorAll?.('canvas') || []) releaseCanvas(c);
    row.innerHTML = '';
    const shown = list.slice(page * per, page * per + per);
    shown.forEach((o, i) => {
      const tile = button('avatar-style-chip avatar-tile');
      tile.dataset.type = type;
      tile.dataset.name = o.name;
      tile.dataset.index = String(i);
      tile.title = o.label;
      tile.setAttribute('aria-label', o.label);
      const on = o.name === worn;
      tile.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) tile.classList.add('active');
      tile.tabIndex = -1;
      if (o.name === 'none') {
        tile.classList.add('avatar-tile-none');
        tile.appendChild(el('span', 'avatar-tile-none-label', 'none'));
      } else {
        const art = el('canvas', 'avatar-tile-art');
        art.width = 2;
        art.height = 2;
        art.setAttribute('aria-hidden', 'true');
        tile.appendChild(art);
      }
      tile.addEventListener('click', () => onPick(o.name, searchColourway(type, o, state.q)));
      tile.addEventListener('pointerenter', () => say(o.label));
      tile.addEventListener('pointerleave', () => say(''));
      tile.addEventListener('focus', () => say(o.label));
      tile.addEventListener('blur', () => say(''));
      row.appendChild(tile);
    });
    // One tile in the tab order: the worn one on this page, else the first.
    const tiles = [...row.children];
    const home = tiles.find((t) => t.classList.contains('active')) || tiles[0];
    if (home) home.tabIndex = 0;
    // Paint once layout knows the tile size (measured once a page); only this page asks.
    let cssPx = 0;
    for (const tile of tiles) {
      const art = tile.querySelector('canvas');
      if (!art) continue;
      cssPx ||= Math.round(art.clientWidth || tile.clientWidth || 56);
      draw(art, tile.dataset.name, cssPx, searchColourway(type, shown[Number(tile.dataset.index)], state.q));
    }
    row.dataset.shown = String(shown.length);
    row.dataset.page = String(page);
    row.dataset.pages = String(pages);
    label.textContent = `${page + 1} / ${pages}`;
    prev.disabled = page <= 0;
    nextBtn.disabled = page >= pages - 1;
    pager.hidden = pages < 2;
    empty.hidden = list.length > 0;
    say('');
    if (focusIndex != null && tiles.length) {
      const t = tiles[Math.max(0, Math.min(tiles.length - 1, focusIndex))];
      for (const x of tiles) x.tabIndex = -1;
      t.tabIndex = 0;
      t.focus({ preventScroll: true });
    }
  };
  const turn = (delta, focusIndex = null) => {
    const pages = pageCount(list.length, per);
    const to = Math.max(0, Math.min(pages - 1, (state.page || 0) + delta));
    if (to === state.page) return false;
    state.page = to;
    fill(focusIndex);
    return true;
  };
  prev.addEventListener('click', () => turn(-1));
  nextBtn.addEventListener('click', () => turn(1));
  search?.addEventListener('input', () => {
    state.q = search.value;
    state.page = 0;
    fill();
    fillFinds();
  });
  row.addEventListener('keydown', (e) => {
    const tiles = [...row.children];
    const i = tiles.indexOf(e.target);
    if (i < 0) return;
    // Tiles across, from the grid as laid out (the interfaces set different columns).
    const tpl = typeof getComputedStyle === 'function' ? getComputedStyle(row).gridTemplateColumns : '';
    const across = Math.max(1, tpl && tpl !== 'none' ? tpl.trim().split(/\s+/).length : 1);
    let to = null;
    if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + across;
    else if (e.key === 'ArrowUp') to = i - across;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = tiles.length - 1;
    else if (e.key === 'PageDown') { e.preventDefault(); turn(1, 0); return; }
    else if (e.key === 'PageUp') { e.preventDefault(); turn(-1, 0); return; }
    else return;
    e.preventDefault();
    // Past the page's end or start: on to the next or previous page.
    if (to >= tiles.length) { if (turn(1, 0)) return; to = tiles.length - 1; }
    if (to < 0) { if (turn(-1, per - 1)) return; to = 0; }
    for (const t of tiles) t.tabIndex = -1;
    tiles[to].tabIndex = 0;
    tiles[to].focus();
  });
  fill();
  fillFinds();
  return row;
}

/**
 * The part switch for a tab holding more than one (Face: Eyes, Nose, Mouth,
 * Ears, in Vanity's tab order, feature_tabs_sortA; Top: Top, Dress; Bottom:
 * Trousers, Skirt), one part's tiles shown at a time.
 * @param {HTMLElement} box
 * @param {{ parts: [string, string][], active: string, onPick: (type: string) => void }} opts
 */
export function renderPartSwitch(box, { parts, active, onPick }) {
  const row = el('div', 'avatar-subtabs');
  row.setAttribute('role', 'tablist');
  for (const [type, title] of parts) {
    const b = button('avatar-subtab', title);
    b.dataset.type = type;
    b.setAttribute('role', 'tab');
    const on = type === active;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) b.classList.add('active');
    b.addEventListener('click', () => onPick(type));
    row.appendChild(b);
  }
  box.appendChild(row);
  return row;
}

/** Remember which control in the box had focus, to put it back after a redraw. */
export function focusIn(box) {
  const a = box?.ownerDocument?.activeElement;
  if (!a || !box.contains(a)) return null;
  if (a.classList.contains('avatar-tile')) return { sel: `.avatar-tile[data-type="${a.dataset.type}"][data-name="${a.dataset.name}"]` };
  if (a.classList.contains('avatar-search')) return { sel: `.avatar-search[data-type="${a.dataset.type}"]` };
  if (a.classList.contains('avatar-subtab')) return { sel: `.avatar-subtab[data-type="${a.dataset.type}"]` };
  return null;
}

/** Put focus back (see focusIn). */
export function refocus(box, saved) {
  if (!saved) return;
  const t = box.querySelector(saved.sel);
  if (!t) return;
  if (t.classList.contains('avatar-tile')) {
    for (const x of t.parentElement.children) x.tabIndex = -1;
    t.tabIndex = 0;
  }
  t.focus({ preventScroll: true });
}
