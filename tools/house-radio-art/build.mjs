/**
 * The House Radio's art (report #782, Austin 2026-11-28: "the Vine Radio cutting"), built from two
 * pieces of Tiny Speck's CC0 art and nothing else:
 *
 * - the Vine Radio: public/assets/decos/groddle/vine_radio.svg (glitch-locations Ix set, the deco the
 *   street radio stands as): its wooden box, dial, antenna and the pale stems that grow round it;
 * - a smaller vine stand: the Forest Vines Side Table's art (glitch-items furniture/furniture_sidetable/
 *   furniture_sidetable_forest_vines_pedestal.swf, the upgrade the game shows as
 *   assets/sprites/furniture/upgrades/furniture_sidetable/497@3x.webp), exported to SVG with FFDec,
 *   its round tabletop and its shadow left out, scaled to 0.72, so what is left is a leafy crown on
 *   root legs with a little dark soil in it: a planter, not the Side Table.
 *
 * Both are vector, so the piece is composed as ONE SVG (the radio's stems are clipped under the crown,
 * where the crown's front leaves cover the cut) and rasterised once per size by Chrome: no bitmap is
 * pasted on another, so there is no halo and no seam where the pieces join. The feet (the stand's root
 * tips) sit on the art's bottom edge, the floor line.
 *
 * Writes (lossless WebP, tools/webp-lossless.mjs):
 *   public/assets/sprites/furniture/furniture_house_radio.webp        1x (the size the game places)
 *   public/assets/sprites/furniture/furniture_house_radio@1.5x.webp   1.5x
 *   public/assets/sprites/furniture/furniture_house_radio@3x.webp     3x (what the room draws)
 *   public/assets/sprites/icons/furniture_house_radio.webp            the tray and pack icon, 1x
 *   public/assets/sprites/icons/furniture_house_radio@3x.webp         and 3x
 * and tools/house-radio-art/built.json (each file's size and sha256, the composed SVG's sha256).
 *
 * Run from the game repo root, under the one-browser lock:
 *   GRODDLE_JAVA=<java> node tools/qa/browser-lock.mjs run -- node tools/house-radio-art/build.mjs
 *   node tools/house-radio-art/build.mjs --check   every file is there with the recorded hash; with
 *                                                  FFDec reachable, the composed SVG is unchanged too
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngBufferToWebp } from '../webp-lossless.mjs';
import { JAVA } from '../java.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '../..');
const PUB = join(ROOT, 'public');
const RECORD = join(here, 'built.json');

export const RADIO_SVG = join(PUB, 'assets/decos/groddle/vine_radio.svg');
export const STAND_SWF_REL = 'furniture/furniture_sidetable/furniture_sidetable_forest_vines_pedestal.swf';
const ITEMS = [join(ROOT, '..', 'glitch-items'), join(homedir(), 'Documents/glitch-audit/glitch-items')];
const FFDEC = [join(ROOT, '..', 'tools/ffdec/ffdec.jar'), join(homedir(), 'Documents/glitch-audit/tools/ffdec/ffdec.jar')];

export const OUT = Object.freeze({
  piece: 'assets/sprites/furniture/furniture_house_radio',
  icon: 'assets/sprites/icons/furniture_house_radio',
});

/**
 * The composition, in the stand SVG's and the radio SVG's own units. The radio's paths 0-4 are the
 * stems behind its box, 5-41 the antenna and the box, 42-49 the stems in front (vine_radio.svg order).
 * The stand's paths 39-45 are its tabletop: 39 and 41 (the slab's dark rim) stay as the soil, the
 * pale top (40, 42-45) goes. Leaves whose lowest point is above STAND.rimY are the crown's back rim,
 * drawn behind the box; the rest are drawn in front of it.
 */
export const LAYOUT = Object.freeze({
  radio: { scale: 1.25, centreX: 41.5, boxBottom: 61, back: [0, 5], box: [5, 42], front: [42, 50] },
  stand: { scale: 0.72, centreX: 39.4, feet: 107.2, rimY: 47, crown: 44, soil: [39, 41], drop: [40, 42, 43, 44, 45] },
  // In the piece's own px before the final fit: the box's bottom, the stand's feet, the stems' cut under the crown.
  piece: { centreX: 35, boxBottom: 92, feet: 130, cutBelowCrown: 12 },
  // The whole piece is then scaled so its art is this tall (world px at 1x), its feet on the bottom edge.
  height: 128,
  iconHeight: 52,
});

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const firstExisting = (list) => list.find((p) => existsSync(p)) || null;

/** The <path .../> elements of an SVG fragment, in order. */
export function pathsOf(fragment) {
  return [...String(fragment).matchAll(/<path [^>]*\/>/g)].map((m) => m[0]);
}

/** The lowest y a path's outline reaches (its coordinates are x y pairs). */
export function pathMaxY(path) {
  const d = /\bd="([^"]*)"/.exec(path)?.[1] || '';
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  let max = -Infinity;
  for (let i = 1; i < nums.length; i += 2) max = Math.max(max, nums[i]);
  return max;
}

/** The radio SVG's paths and gradients (pure). */
export function radioParts(svg) {
  const defs = svg.slice(svg.indexOf('<defs>') + 6, svg.lastIndexOf('</defs>'));
  return {
    paths: pathsOf(defs),
    gradients: [...defs.matchAll(/<(linear|radial)Gradient[\s\S]*?<\/\1Gradient>/g)].map((m) => m[0]),
  };
}

/** The stand's own shape (the SWF's table, without its blurred shadow sprites) from FFDec's frame SVG (pure). */
export function standPaths(svg) {
  const at = svg.indexOf('<g id="shape2">');
  if (at < 0) throw new Error('the stand SVG has no shape2 (FFDec export changed?)');
  return pathsOf(svg.slice(at, svg.indexOf('</g>', at)));
}

/**
 * The composed piece (pure): one SVG, viewBox in 1x world px with the feet on its bottom edge.
 * `box` is the art's bounds in the unscaled composition ({ x0, x1, y0 }), measured from a render;
 * without it the viewBox is the generous one used to measure.
 */
export function composeSvg(radioSvg, standSvg, box = null) {
  const { radio: R, stand: S, piece: P } = LAYOUT;
  const r = radioParts(radioSvg);
  const sp = standPaths(standSvg);
  const soil = S.soil.map((i) => sp[i]);
  const kept = sp.filter((p, i) => !S.drop.includes(i) && !S.soil.includes(i));
  const back = [...soil, ...kept.filter((p) => pathMaxY(p) < S.rimY)];
  const front = kept.filter((p) => pathMaxY(p) >= S.rimY);
  const stx = P.centreX - S.centreX * S.scale;
  const sty = P.feet - S.feet * S.scale;
  const rtx = P.centreX - R.centreX * R.scale;
  const rty = P.boxBottom - R.boxBottom * R.scale;
  const cut = sty + S.crown * S.scale + P.cutBelowCrown;
  const g = (list, tx, ty, k) => `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k})">${list.join('')}</g>`;
  const radio = (a, b) => g(r.paths.slice(a, b), rtx, rty, R.scale);
  const body = [
    `<g clip-path="url(#hr-cut)">${radio(...R.back)}</g>`,
    g(back, stx, sty, S.scale),
    radio(...R.box),
    `<g clip-path="url(#hr-cut)">${radio(...R.front)}</g>`,
    g(front, stx, sty, S.scale),
  ].join('');
  // The final fit: scale so the art is LAYOUT.height tall, feet (P.feet) on the bottom edge.
  const vb = box ? fitBox(box) : { x: 0, y: 0, w: 120, h: P.feet, k: 1, tx: 20 };
  const defs = `<defs>${r.gradients.join('')}<clipPath id="hr-cut"><rect x="-50" y="-50" width="200" height="${(cut + 50).toFixed(3)}"/></clipPath></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb.w} ${vb.h}" width="${vb.w}" height="${vb.h}">${defs}<g transform="translate(${vb.tx.toFixed(4)} 0) scale(${vb.k.toFixed(6)})">${body}</g></svg>`;
}

/** The final viewBox for measured art bounds (pure): whole, even 1x sizes (so 1.5x is whole too), feet on the bottom. */
export function fitBox(box) {
  const { piece: P, height } = LAYOUT;
  const k = height / (P.feet - box.y0);
  const w = 2 * Math.ceil(((box.x1 - box.x0) * k + 2) / 2);
  const h = height;
  // Centre the art in the width; the composition's x runs from box.x0.
  const tx = (w - (box.x1 - box.x0) * k) / 2 - box.x0 * k;
  return { x: 0, y: 0, w, h, k, tx };
}

/** FFDec's SVG of the stand's first frame. */
function exportStand() {
  const items = firstExisting(ITEMS);
  const jar = firstExisting(FFDEC);
  if (!items || !jar) return null;
  const swf = join(items, STAND_SWF_REL);
  if (!existsSync(swf)) return null;
  const dir = mkdtempSync(join(tmpdir(), 'house-radio-'));
  try {
    execFileSync(JAVA, ['-jar', jar, '-ignorebackground', '-select', '1', '-format', 'frame:svg', '-export', 'frame', dir, swf], { stdio: 'pipe' });
    const file = readdirSync(dir, { recursive: true }).map(String).find((f) => f.endsWith('.svg'));
    return file ? readFileSync(join(dir, file), 'utf8') : null;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Rasterise an SVG at each scale in Chrome: PNG buffers, and the alpha bounds of the first (in its px). */
async function rasterise(page, svg, scales) {
  const url = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return page.evaluate(async ({ url, scales }) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const vw = img.naturalWidth;
    const vh = img.naturalHeight;
    const out = [];
    for (const k of scales) {
      const c = document.createElement('canvas');
      c.width = Math.round(vw * k);
      c.height = Math.round(vh * k);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1;
      for (let y = 0; y < c.height; y += 1) {
        for (let x = 0; x < c.width; x += 1) {
          if (data[(y * c.width + x) * 4 + 3] > 0) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      out.push({ k, w: c.width, h: c.height, png: c.toDataURL('image/png'), bounds: { x0, x1: x1 + 1, y0, y1: y1 + 1 } });
    }
    return out;
  }, { url, scales });
}

const pngOf = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64');

function record() {
  try {
    return JSON.parse(readFileSync(RECORD, 'utf8'));
  } catch {
    return null;
  }
}

function check() {
  const rec = record();
  const bad = [];
  if (!rec) bad.push(`${relative(ROOT, RECORD)} is missing: run the build`);
  for (const [file, row] of Object.entries(rec?.files || {})) {
    const p = join(PUB, file);
    if (!existsSync(p)) bad.push(`${file} is missing`);
    else if (sha(readFileSync(p)) !== row.sha256) bad.push(`${file} differs from the build's record`);
  }
  const stand = exportStand();
  if (stand && rec) {
    const svg = composeSvg(readFileSync(RADIO_SVG, 'utf8'), stand, rec.box);
    if (sha(Buffer.from(svg)) !== rec.svg) bad.push('the composed SVG changed: rebuild the art');
  }
  if (bad.length) {
    for (const b of bad) console.error(b);
    process.exit(1);
  }
  console.log(`house radio art: ${Object.keys(rec.files).length} files current${stand ? ', composition checked' : ' (FFDec not found: composition not checked)'}`);
}

async function build() {
  const stand = exportStand();
  if (!stand) throw new Error('FFDec could not export the stand (set GRODDLE_JAVA, and glitch-items and tools/ffdec beside the game)');
  const radioSvg = readFileSync(RADIO_SVG, 'utf8');
  const { launchBrowser } = await import('../qa/browser.mjs');
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    // 1. Measure the art in the generous frame (at 8x for a tight box), in the composition's px.
    const loose = composeSvg(radioSvg, stand);
    const [m] = await rasterise(page, loose, [8]);
    const box = { x0: -20 + m.bounds.x0 / 8, x1: -20 + m.bounds.x1 / 8, y0: m.bounds.y0 / 8 };
    // 2. The fitted piece at 1x, 1.5x and 3x; the icon from the same SVG.
    const svg = composeSvg(radioSvg, stand, box);
    const fit = fitBox(box);
    const shots = await rasterise(page, svg, [1, 1.5, 3]);
    const ik = LAYOUT.iconHeight / fit.h;
    const icons = await rasterise(page, svg, [ik, ik * 3]);
    const files = {};
    const write = (rel, png, size) => {
      const p = join(PUB, rel);
      mkdirSync(dirname(p), { recursive: true });
      const webp = pngBufferToWebp(png);
      writeFileSync(p, webp);
      files[rel] = { w: size.w, h: size.h, sha256: sha(webp) };
    };
    const [one, mid, three] = shots;
    write(`${OUT.piece}.webp`, pngOf(one.png), one);
    write(`${OUT.piece}@1.5x.webp`, pngOf(mid.png), mid);
    write(`${OUT.piece}@3x.webp`, pngOf(three.png), three);
    write(`${OUT.icon}.webp`, pngOf(icons[0].png), icons[0]);
    write(`${OUT.icon}@3x.webp`, pngOf(icons[1].png), icons[1]);
    // The feet: the lowest opaque row of the 3x render must be its last row.
    const feetGap = three.h - three.bounds.y1;
    const out = {
      _doc: 'Written by tools/house-radio-art/build.mjs (do not edit): the House Radio piece and icon, each file\'s 1x-relative size and sha256, the art box the fit used (composition px) and the composed SVG\'s sha256.',
      sources: [
        'deco:vine_radio (Tiny Speck, glitch-locations Ix set, CC0): public/assets/decos/groddle/vine_radio.svg, the box, antenna and stems',
        `sprite:${STAND_SWF_REL} (Tiny Speck, glitch-items, CC0): the Forest Vines Side Table's crown, soil and root legs, tabletop and shadow left out, at 0.72`,
      ],
      size: { w: fit.w, h: fit.h, foot: 0, feetGap3x: feetGap },
      box: { x0: +box.x0.toFixed(3), x1: +box.x1.toFixed(3), y0: +box.y0.toFixed(3) },
      svg: sha(Buffer.from(svg)),
      files,
    };
    writeFileSync(RECORD, `${JSON.stringify(out, null, 1)}\n`);
    console.log(`house radio art: ${fit.w}x${fit.h} at 1x, feet gap at 3x ${feetGap} px; ${Object.keys(files).length} files`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) check();
  else await build();
}
