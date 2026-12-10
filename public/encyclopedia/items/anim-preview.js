/**
 * #1060: an item page's animation preview (tools/catalog/anim-preview.mjs writes the figure) and its
 * style cards (tools/catalog/styles.mjs). Nothing loads until it is in view:
 *
 *  - figure.cat-anim[data-anim]: the sprite strip on a canvas at Glitch's fps. A band preview draws its
 *    still, cuts the band that moves and draws the band's frame there (js/furniture-anim-img.js's way);
 *    a packed preview draws each frame of the strip in its cell. Under reduced motion it draws the still
 *    (a packed strip: its first drawn frame) and loads no frames; it plays only while on screen and the
 *    tab is shown. A band's frames come from the atlas whose px match the size the band is drawn at
 *    (its CSS px times the screen's density), so an enlarged piece on a 1x screen still gets a sharp
 *    one; a phone takes 2x at most.
 *  - On a phone (a coarse pointer or a narrow screen) a preview shows its still with a play button and
 *    loads no frames: a packed one shows one frame of its strip cut on its own (cfg.poster), drawn where that frame plays. A tap plays
 *    it, stopping the one playing before; a second tap stops it. Elsewhere previews play by themselves.
 *  - img[data-furn-anim]: an animated style card plays its loop (js/furniture-anim-img.js, which keeps
 *    the still under reduced motion); on a phone it keeps its still.
 *  - img[data-lit]: a lamp style's card shows it lit, as it stands in a room (js/lamp-lit.js), once
 *    it is in view.
 */
import { animateStyleImgs } from '../../js/furniture-anim-img.js?v=cf9b75cf';

const ROOT = '../../../';
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const reduced = () => Boolean(reduce?.matches);
const live = new Set();
let timer = 0;
/** A phone: a coarse pointer or a narrow screen. Its previews play on a tap. */
const phoneQuery = globalThis.matchMedia?.('(pointer: coarse), (max-width: 600px)');
const phone = () => Boolean(phoneQuery?.matches);
/** The preview a phone's tap is playing, if any. */
let tapped = null;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`could not load ${url}`));
    im.src = url;
  });
}

/** When `el` first comes near the screen, run `fn` (at once without IntersectionObserver). */
function whenSeen(el, fn) {
  if (!globalThis.IntersectionObserver) { fn(); return; }
  const ob = new IntersectionObserver((rows) => {
    if (!rows.some((r) => r.isIntersecting)) return;
    ob.disconnect();
    fn();
  }, { rootMargin: '200px' });
  ob.observe(el);
}

/**
 * Of [1x, 2x, 3x] files (null where one is missing), the one for `k` device px per 1x px: the least
 * density that covers it (a little blur allowed), 2x at most on a phone, else the densest there is.
 */
function densityFor(files, k, onPhone = phone()) {
  const top = onPhone ? 2 : 3;
  const want = Math.min(top, Math.max(1, Math.ceil(k - 0.15)));
  for (let n = want; n <= top; n += 1) if (files[n - 1]) return files[n - 1];
  for (let n = want - 1; n >= 1; n -= 1) if (files[n - 1]) return files[n - 1];
  return null;
}

/** Device px per 1x px the canvas is drawn at: its CSS width on the page times the screen's density. */
function drawnScale(a, base) {
  const css = a.canvas.getBoundingClientRect().width || a.canvas.width / (globalThis.devicePixelRatio || 1);
  return (css * (globalThis.devicePixelRatio || 1)) / base;
}

function draw(a, i) {
  const { cfg, ctx, canvas } = a;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (cfg.k === 'band') {
    const kx = canvas.width / cfg.still[0];
    const ky = canvas.height / cfg.still[1];
    ctx.drawImage(a.still, 0, 0, canvas.width, canvas.height);
    if (!a.sheet || i < 0) return;
    const [bx, by, bw, bh] = cfg.band;
    const c = cfg.seq[i] ?? 0;
    const sk = a.sheet.naturalWidth / (cfg.cols * bw);
    ctx.clearRect(bx * kx, by * ky, bw * kx, bh * ky);
    ctx.drawImage(a.sheet, (c % cfg.cols) * bw * sk, Math.floor(c / cfg.cols) * bh * sk, bw * sk, bh * sk, bx * kx, by * ky, bw * kx, bh * ky);
    return;
  }
  // The canvas is cfg.box (the box every frame draws in, packed-stills.py), else the whole cell: frames sit at `at` less its corner.
  const [bx, by, bw] = cfg.box || [0, 0, cfg.cell[0]];
  const k = canvas.width / bw;
  const x = (cfg.at[0] - bx) * k;
  const y = (cfg.at[1] - by) * k;
  if (i === POSTER) {
    // The still on its own (tools/catalog/packed-stills.py), where its frame plays.
    ctx.drawImage(a.poster, x, y, cfg.fw * k, cfg.fh * k);
    return;
  }
  const c = cfg.seq[i];
  if (!(c >= 0)) return;
  ctx.drawImage(a.sheet, (c % cfg.cols) * cfg.fw, Math.floor(c / cfg.cols) * cfg.fh, cfg.fw, cfg.fh, x, y, cfg.fw * k, cfg.fh * k);
}

/** The still a packed strip shows under reduced motion: the frame its phone still was cut from (cfg.stillFrame), else its first that draws anything. */
const firstDrawn = (cfg) => (Number.isInteger(cfg.stillFrame) ? cfg.stillFrame : Math.max(0, cfg.seq.findIndex((c) => c >= 0)));
/** draw()'s frame for a packed preview's icon (a phone's still before any tap). */
const POSTER = -3;
const stillOf = (a) => (a.cfg.k === 'band' ? -1 : a.sheet ? firstDrawn(a.cfg) : POSTER);

function tick(now) {
  timer = 0;
  for (const a of live) {
    if (reduced()) { stop(a); continue; }
    if (globalThis.document?.hidden || !a.visible) continue;
    const i = Math.floor((now * a.cfg.fps) / 1000) % a.cfg.seq.length;
    if (i === a.frame) continue;
    a.frame = i;
    draw(a, i);
  }
  if (live.size) timer = requestAnimationFrame(tick);
}

function play(a) {
  live.add(a);
  if (!a.observed && globalThis.IntersectionObserver) {
    a.observed = true;
    new IntersectionObserver((rows) => { a.visible = rows.some((r) => r.isIntersecting); }).observe(a.canvas);
  }
  if (!timer) timer = requestAnimationFrame(tick);
}

/** Every preview started so far (reduced motion turned off plays the stilled ones). */
const started = [];

/** A preview stopped: off the clock, showing its still. */
function stop(a) {
  live.delete(a);
  if (tapped === a) tapped = null;
  a.frame = -1;
  draw(a, stillOf(a));
  a.button?.setAttribute('aria-pressed', 'false');
  a.fig.classList.remove('cat-anim-playing');
}

/** What a preview plays from: a band's atlas at the size it is drawn, a packed preview's strip. */
async function frames(a) {
  if (a.sheet) return;
  a.sheet = await loadImage(a.root + (a.cfg.k === 'band' ? densityFor(a.cfg.sheets, drawnScale(a, a.cfg.still[0])) : a.cfg.src));
}

/** A phone's tap: play this preview (stopping the one playing) or, playing, stop it. */
async function toggle(a) {
  if (tapped === a) { stop(a); return; }
  if (tapped) stop(tapped);
  tapped = a;
  a.button.setAttribute('aria-pressed', 'true');
  a.fig.classList.add('cat-anim-playing');
  try {
    await frames(a);
  } catch {
    stop(a);
    return;
  }
  if (tapped === a) play(a);
}

/** The play button a phone's preview carries. */
function tapButton(a) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cat-anim-tap';
  b.setAttribute('aria-pressed', 'false');
  b.setAttribute('aria-label', 'Play the animation');
  b.innerHTML = '<span aria-hidden="true">\u25B6\uFE0E</span>';
  b.addEventListener('click', (e) => { e.preventDefault(); toggle(a); });
  a.canvas.addEventListener('click', () => toggle(a));
  a.fig.append(b);
  a.button = b;
}

async function start(fig) {
  const canvas = fig.querySelector('canvas');
  if (!canvas) return;
  let cfg;
  try { cfg = JSON.parse(fig.dataset.anim); } catch { return; }
  const dpr = globalThis.devicePixelRatio || 1;
  const w = canvas.width;
  const h = canvas.height;
  // The CSS width stays the figure's; the height follows the canvas's own ratio (anim.css height: auto).
  canvas.style.width = `${w}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const a = { cfg, fig, canvas, root: fig.dataset.root || ROOT, ctx: canvas.getContext('2d'), still: null, sheet: null, poster: null, frame: -1, visible: true, observed: false };
  const onPhone = phone();
  try {
    if (cfg.k === 'band') {
      a.still = await loadImage(a.root + cfg.src);
    } else if (onPhone && cfg.poster) {
      a.poster = await loadImage(a.root + cfg.poster);
    } else {
      a.sheet = await loadImage(a.root + cfg.src);
    }
    draw(a, stillOf(a));
    fig.classList.add('cat-anim-ready');
    started.push(a);
    if (onPhone) {
      if (!reduced()) { fig.classList.add('cat-anim-tappable'); tapButton(a); }
      return;
    }
    if (reduced()) return;
    await frames(a);
  } catch {
    return;
  }
  play(a);
}

for (const fig of document.querySelectorAll('figure.cat-anim[data-anim]')) whenSeen(fig, () => start(fig));
// Reduced motion turned on stills every preview (tick); turned off, the stilled ones play again (a phone's wait for a tap).
reduce?.addEventListener?.('change', async () => {
  if (reduced()) return;
  for (const a of started) {
    if (live.has(a) || a.button) continue;
    try {
      await frames(a);
    } catch {
      continue;
    }
    if (!reduced()) play(a);
  }
});

for (const img of document.querySelectorAll('img[data-lit]')) {
  whenSeen(img, () => {
    const [w, h] = String(img.dataset.litSize || '').split('x').map(Number);
    img.addEventListener('load', () => img.classList.add('cat-lit'), { once: true });
    if (w > 0 && h > 0) { img.width = w; img.height = h; }
    img.src = ROOT + img.dataset.lit;
  });
}

// A phone keeps the style cards' stills and loads no loops (its previews wait for a tap).
if (!phone()) animateStyleImgs(document, ROOT);
