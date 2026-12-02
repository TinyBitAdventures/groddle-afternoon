#!/usr/bin/env node
/**
 * Avatar articles against a second SWF renderer (#909, G1365). For each
 * article, every sprite under its parts that nests a Flash mask inside
 * another mask is drawn two ways at the given swf frames:
 *   - reference: FFDec (JPEXS) reads the sprite's frame from the SWF itself,
 *     with its own reading of the mask layers, twice: drawn by its Java
 *     renderer (PNG), and exported as SVG clip paths that Chrome draws;
 *   - compositor: rig.mjs flattenSprite, painted by js/avatar-compositor.js
 *     paintItems in Chrome with the shapes shipped in the article's JSON.
 * Both in the SWF's own colours (no colourway), at 3x, aligned on the
 * sprite's origin, nested clips at the frames a playing movie shows (FFDec's
 * way; the game sends every clip to the same frame). A frame agrees when what each draws is drawn by the other
 * too, in a like colour, within a pixel (see agree); a frame's score is the
 * lower of the two references, and the run fails when any scores under --min.
 *
 *   node tools/qa/browser-lock.mjs run -- node tools/avatar-compositor/reference.mjs
 *   ... --names coat/long_poncho_coat,hair/tracy_turnblad_hair    (default: every article with nested masks)
 *   ... --frames 801,103,109,205,1150                            (stand, walk, jump, climb)
 *   ... --sheets <dir>      side-by-side sheets: FFDec | compositor (| --alt)
 *   ... --alt <rig.mjs>     a second flattener for an extra column (e.g. an older rig.mjs), labelled --alt-label
 *   ... --all-masks         every sprite that places a mask, not only nested ones
 *   ... --work <dir>        FFDec cache (default $TMPDIR/avatar-reference)
 *   ... --prepare           only fill the FFDec cache (minutes; run it outside the browser lock first)
 *
 * Needs FFDec (tools/ffdec beside the repo, run with tools/java.mjs's Java) and
 * Chrome (build.mjs withPage). Research tool: nothing it writes ships.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import { readSwf, displayListAt } from './swf.mjs';
import { flattenSprite } from './rig.mjs';
import { nestedMaskSprites } from './masks.mjs';
import { FFDEC, JAVA } from '../vector-sprites/swf-labels.mjs';
import { CORE_FRAMES } from '../../public/js/avatar-anims.js?v=fb921bf4';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const DATA = join(ROOT, 'public/assets/avatar');
const AUDIT = join(os.homedir(), 'Documents/glitch-audit');
const ZOOM = 3;
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const FRAMES = opt('frames', '801,103,109,205,1150').split(',').map(Number);
const WORK = resolve(opt('work', join(os.tmpdir(), 'avatar-reference')));
const MIN = Number(opt('min', '0.97'));
const SHEETS = opt('sheets', null);
const ALL_MASKS = args.includes('--all-masks');
const manifest = JSON.parse(readFileSync(join(ROOT, 'tools/avatar-compositor/catalog.json'), 'utf8'));
const entries = Object.entries(manifest.articles).flatMap(([type, list]) => list.map((e) => ({
  key: `${type}/${typeof e === 'string' ? e : e.name}`, partsFrom: (typeof e === 'object' && e.partsFrom) || {},
})));
const altFlatten = opt('alt', null) ? (await import(pathToFileURL(resolve(opt('alt'))).href)).flattenSprite : null;
const ALT_LABEL = opt('alt-label', 'alt');

const articleData = (key) => JSON.parse(readFileSync(join(DATA, 'articles', `${key}.json`), 'utf8'));
const swfFile = (data) => join(AUDIT, data.source.replace(/ \(CC0\)$/, ''));
const partIds = (swf, data, partsFrom) => Object.keys(data.parts).map((p) => swf.classes.get(partsFrom[p] || p)).filter((id) => id !== undefined);

/** Sprites under the parts that place a mask (any, or only nested ones). */
function unitsOf(swf, data, partsFrom) {
  const units = new Set();
  for (const id of partIds(swf, data, partsFrom)) {
    if (!ALL_MASKS) { for (const u of nestedMaskSprites(swf, id, CORE_FRAMES).keys()) units.add(u); continue; }
    const seen = new Set();
    const visit = (sid) => {
      if (seen.has(sid)) return;
      seen.add(sid);
      const t = swf.sprites.get(sid);
      if (!t) return;
      for (const n of FRAMES) for (const p of displayListAt(t, Math.min(n, t.frameCount)).values()) {
        if (p.clipDepth) units.add(sid);
        if (swf.kinds.get(p.id) === 'sprite') visit(p.id);
      }
    };
    visit(id);
  }
  return [...units].sort((a, b) => a - b);
}

/** FFDec's frames of each sprite (PNG at ZOOM) and the sprite's origin in them (from its SVG). */
function ffdecFrames(file, units) {
  const dir = join(WORK, basename(file, '.swf'));
  const need = units.filter((u) => !existsSync(join(dir, 'png', `DefineSprite_${u}`)) && !readdirSafe(join(dir, 'png')).some((d) => d.startsWith(`DefineSprite_${u}_`)));
  if (need.length) {
    mkdirSync(dir, { recursive: true });
    execFileSync(JAVA, ['-jar', FFDEC, '-zoom', String(ZOOM), '-selectid', need.join(','), '-format', 'sprite:png', '-export', 'sprite', join(dir, 'png'), file], { stdio: 'ignore' });
    execFileSync(JAVA, ['-jar', FFDEC, '-selectid', need.join(','), '-select', '1', '-format', 'sprite:svg', '-export', 'sprite', join(dir, 'svg'), file], { stdio: 'ignore' });
  }
  const out = new Map();
  for (const u of units) {
    const sub = (kind) => readdirSafe(join(dir, kind)).find((d) => d === `DefineSprite_${u}` || d.startsWith(`DefineSprite_${u}_`));
    const svg = readFileSync(join(dir, 'svg', sub('svg'), '1.svg'), 'utf8');
    const t = svg.match(/<g transform="matrix\(1\.0, 0\.0, 0\.0, 1\.0, (-?[\d.]+), (-?[\d.]+)\)"/);
    out.set(u, { dir: join(dir, 'png', sub('png')), svgDir: join(dir, 'svg', sub('svg')), origin: t ? [Number(t[1]), Number(t[2])] : [0, 0] });
  }
  return out;
}
function readdirSafe(d) { try { return readdirSync(d); } catch { return []; } }

const keys = opt('names', null)?.split(',').map((s) => s.trim()).filter(Boolean)
  || entries.filter(({ key, partsFrom }) => {
    if (!existsSync(join(DATA, 'articles', `${key}.json`))) return false;
    const data = articleData(key);
    const swf = readSwf(swfFile(data));
    return partIds(swf, data, partsFrom).some((id) => nestedMaskSprites(swf, id, CORE_FRAMES).size);
  }).map((e) => e.key);

// Node side: the jobs (one per article, sprite and frame).
const jobs = [];
for (const key of keys) {
  const data = articleData(key);
  const { partsFrom = {} } = entries.find((e) => e.key === key) || {};
  const file = swfFile(data);
  const swf = readSwf(file);
  const units = unitsOf(swf, data, partsFrom);
  if (!units.length) { console.log(`${key}: no masked sprites`); continue; }
  const ref = ffdecFrames(file, units);
  for (const u of units) {
    const t = swf.sprites.get(u);
    for (const n of FRAMES) {
      const k = Math.min(n, t.frameCount);
      const png = join(ref.get(u).dir, `${k}.png`);
      jobs.push({
        key, unit: u, frame: n, origin: ref.get(u).origin,
        ref: `data:image/png;base64,${readFileSync(png).toString('base64')}`,
        svg: `data:image/svg+xml;base64,${readFileSync(join(ref.get(u).svgDir, `${k}.svg`)).toString('base64')}`,
        // FFDec draws a frame as a playing movie: nested clips run from the frame they were placed on.
        ops: flattenSprite(swf, u, k, { playback: true }),
        alt: altFlatten ? altFlatten(swf, u, k, { playback: true }) : null,
      });
    }
  }
}

if (args.includes('--prepare')) { console.log(`FFDec frames ready for ${keys.length} articles, ${jobs.length} sprite frames`); process.exit(0); }
const { withPage } = await import('./build.mjs');
const results = await withPage((page) => page.evaluate(async ({ jobs, zoom, sheets, altLabel }) => {
  const { paintItems } = await import('/js/avatar-compositor.js');
  const cache = new Map();
  const sourceOf = async (key) => {
    if (cache.has(key)) return cache.get(key);
    const [core, idle] = await Promise.all([`/assets/avatar/articles/${key}.json`, `/assets/avatar/articles/${key}.idle.json`].map((u) => fetch(u).then((r) => r.json())));
    const bitmaps = new Map();
    for (const [id, file] of Object.entries({ ...core.bitmaps, ...idle.bitmaps })) {
      const img = new Image();
      img.src = `/assets/avatar/${file}`;
      await img.decode();
      bitmaps.set(Number(id), img);
    }
    const src = { shapes: { ...core.shapes, ...idle.shapes }, bitmaps };
    cache.set(key, src);
    return src;
  };
  const cxm = (cx) => [cx.m[0], 0, 0, 0, cx.o[0], 0, cx.m[1], 0, 0, cx.o[1], 0, 0, cx.m[2], 0, cx.o[2], 0, 0, 0, 1, 0];
  // src: the article (paintItems caches outlines by src and shape id).
  const items = (ops, src) => ops.map((o) => {
    if (o.clip) return { clip: o.clip.flatMap((c) => (c.s !== undefined ? [{ src, s: c.s, m: c.m }] : [])), items: items(o.ops, src) };
    if (o.bm) return { bm: o.bm, a: o.a ?? 1, items: items(o.ops, src) };
    return { src, s: o.s, m: o.m, a: o.a ?? 1, cm: o.cx ? cxm(o.cx) : null };
  });
  const load = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = url; });
  const paint = (img, ops, key, src, origin) => {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    paintItems(c.getContext('2d'), items(ops, key), new Map([[key, src]]), [zoom, 0, 0, zoom, origin[0] * zoom, origin[1] * zoom]);
    return c;
  };
  const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  /**
   * 1 - the share of drawn pixels (alpha over half) with no pixel of a like colour (48 a channel) drawn
   * within R px in the other image, both ways. R (1 source px at 3x) forgives edge antialiasing; a
   * lost or extra shape still counts in full.
   */
  const R = 3;
  const agree = (a, b, w, h) => {
    const near = (p, q, x, y) => {
      for (let dy = -R; dy <= R; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const j = (yy * w + xx) * 4;
          if (q[j + 3] > 127 && Math.abs(p[0] - q[j]) <= 48 && Math.abs(p[1] - q[j + 1]) <= 48 && Math.abs(p[2] - q[j + 2]) <= 48) return true;
        }
      }
      return false;
    };
    let drawn = 0, bad = 0, both = 0, dsum = 0;
    for (const [p, q] of [[a, b], [b, a]]) {
      for (let i = 0, k = 0; i < p.length; i += 4, k++) {
        if (p[i + 3] <= 127) continue;
        drawn++;
        if (!near([p[i], p[i + 1], p[i + 2]], q, k % w, Math.floor(k / w))) bad++;
        else if (p === a && q[i + 3] > 127) { both++; dsum += Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); }
      }
    }
    return { score: drawn ? 1 - bad / drawn : 1, drawn, meanDiff: both ? dsum / both : 0 };
  };
  const out = [];
  const cells = new Map();
  for (const j of jobs) {
    const src = await sourceOf(j.key);
    const ref = await load(j.ref);
    const refC = document.createElement('canvas');
    refC.width = ref.width; refC.height = ref.height;
    refC.getContext('2d').drawImage(ref, 0, 0);
    // The SVG is at 1x: Chrome draws its vectors at 3x into the PNG's frame.
    const svg = await load(j.svg);
    const svgC = document.createElement('canvas');
    svgC.width = ref.width; svgC.height = ref.height;
    svgC.getContext('2d').drawImage(svg, 0, 0, svg.width * zoom, svg.height * zoom);
    const refs = [pixels(refC), pixels(svgC)];
    const score = (c) => {
      const [png, sv] = refs.map((px) => agree(px, pixels(c), ref.width, ref.height));
      return { score: Math.min(png.score, sv.score), png: png.score, svg: sv.score, drawn: png.drawn, meanDiff: png.meanDiff };
    };
    const ours = paint(ref, j.ops, j.key, src, j.origin);
    const r = { key: j.key, unit: j.unit, frame: j.frame, ...score(ours) };
    let alt = null;
    if (j.alt) { alt = paint(ref, j.alt, j.key, src, j.origin); r.alt = score(alt); }
    out.push(r);
    if (sheets) {
      if (!cells.has(j.key)) cells.set(j.key, []);
      cells.get(j.key).push({ j, r, imgs: [['FFDec PNG', refC], ['FFDec SVG', svgC], ['compositor', ours], ...(alt ? [[altLabel, alt]] : [])] });
    }
  }
  const sheetsOut = {};
  for (const [key, list] of cells) {
    // Rows: frames; columns: per sprite, its images side by side.
    const units = [...new Set(list.map((x) => x.j.unit))];
    const frames = [...new Set(list.map((x) => x.j.frame))];
    const colW = units.map((u) => Math.max(...list.filter((x) => x.j.unit === u).map((x) => x.imgs[0][1].width)));
    const rowH = frames.map((f) => Math.max(...list.filter((x) => x.j.frame === f).map((x) => x.imgs[0][1].height)));
    const per = list[0].imgs.length;
    const gap = 10, head = 40, foot = 18;
    const W = units.reduce((s, _, i) => s + colW[i] * per + gap * (per + 1), 0);
    const H = head + frames.reduce((s, _, i) => s + rowH[i] + foot + gap, 0);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#8a7a60'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif';
    ctx.fillText(`${key}: per sprite, ${list[0].imgs.map((x) => x[0]).join(' | ')} (SWF colours, 3x; scores against PNG/SVG)`, 8, 16);
    let x = 0;
    units.forEach((u, ui) => {
      ctx.fillText(`sprite ${u}`, x + gap, 34);
      let y = head;
      frames.forEach((f, fi) => {
        const cell = list.find((v) => v.j.unit === u && v.j.frame === f);
        cell.imgs.forEach(([label, img], k) => {
          const cx = x + gap + k * (colW[ui] + gap);
          ctx.drawImage(img, cx, y);
          const sc = k === 2 ? cell.r : k === 3 ? cell.r.alt : null;
          const score = k === 0 ? `frame ${f}` : sc ? `${label} ${sc.png.toFixed(2)}/${sc.svg.toFixed(2)}` : label;
          ctx.fillText(score, cx, y + rowH[fi] + 14);
        });
        y += rowH[fi] + foot + gap;
      });
      x += colW[ui] * per + gap * (per + 1);
    });
    sheetsOut[key] = c.toDataURL('image/png');
  }
  return { out, sheets: sheetsOut };
}, { jobs, zoom: ZOOM, sheets: Boolean(SHEETS), altLabel: ALT_LABEL }));

let worst = 1;
for (const key of keys) {
  const rows = results.out.filter((r) => r.key === key);
  if (!rows.length) continue;
  const min = Math.min(...rows.map((r) => r.score));
  worst = Math.min(worst, min);
  const altMin = rows[0].alt ? Math.min(...rows.map((r) => r.alt.score)) : null;
  console.log(`${min >= MIN ? 'ok  ' : 'DIFF'} ${key}: ${rows.length} sprite frames, lowest ${min.toFixed(3)}${altMin !== null ? ` (${ALT_LABEL} ${altMin.toFixed(3)})` : ''}`);
  for (const r of rows.filter((v) => v.score < MIN)) console.log(`       sprite ${r.unit} frame ${r.frame}: PNG ${r.png.toFixed(3)}, SVG ${r.svg.toFixed(3)} (${r.drawn} px)`);
}
if (SHEETS) {
  mkdirSync(SHEETS, { recursive: true });
  for (const [key, url] of Object.entries(results.sheets)) writeFileSync(join(SHEETS, `ref-${key.replace('/', '__')}.png`), Buffer.from(url.split(',')[1], 'base64'));
}
mkdirSync(WORK, { recursive: true });
writeFileSync(join(WORK, 'reference.json'), `${JSON.stringify(results.out, null, 1)}\n`);
process.exit(worst >= MIN ? 0 : 1);
