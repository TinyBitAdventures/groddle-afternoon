#!/usr/bin/env node
/**
 * I536: the ruined apartment tower's HOE and Sloth Knockers posters, whole, straight and framed for a wall at home
 * (js/wall-posters.js). The posters are Tiny Speck's own shapes and colours (posters.json, CC0), stood up straight
 * and drawn large; the black frame, its glass and shadow are ours, after the frame of Glitch's Uralia Starry Night
 * Painting.
 *
 *   node tools/wall-posters/build.mjs            writes public/assets/sprites/furniture/upgrades/furniture_walldeco/<id>@3x.webp
 *   node tools/wall-posters/build.mjs <folder>   writes them there instead, with the SVGs beside
 *
 * Needs rsvg-convert and ImageMagick.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { WALL_POSTER_SIZE as SIZE, WALL_POSTERS } from '../../public/js/wall-posters.js?v=e8b5644c';

const POSTERS = JSON.parse(readFileSync(new URL('./posters.json', import.meta.url), 'utf8'));
const SCALE = 3;
/** The frame's width each side, and how much of the poster's edge goes behind it (less than none: a little of its own paper shows round it), game px. */
const FRAME = 10;
const BEHIND = -0.6;

const f = (n) => Number(n.toFixed(3));

/** The projective map taking four `from` corners to the rectangle (x, y, w, h): (px, py) => [x, y]. */
function straighten(from, x, y, w, h) {
  const to = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const m = [];
  from.forEach(([u, v], i) => {
    const [a, b] = to[i];
    m.push([u, v, 1, 0, 0, 0, -u * a, -v * a, a], [0, 0, 0, u, v, 1, -u * b, -v * b, b]);
  });
  for (let c = 0; c < 8; c += 1) {
    const p = m.slice(c).reduce((best, row, i) => (Math.abs(row[c]) > Math.abs(m[best][c]) ? c + i : best), c);
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r += 1) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let q = c; q < 9; q += 1) m[r][q] -= k * m[c][q];
    }
  }
  const s = m.map((row, i) => row[8] / row[i]);
  return (u, v) => {
    const d = s[6] * u + s[7] * v + 1;
    return [(s[0] * u + s[1] * v + s[2]) / d, (s[3] * u + s[4] * v + s[5]) / d];
  };
}

/** An absolute path (M, L, Q and Z only) with every point through `map`. */
function mapped(d, map) {
  let odd = null;
  return d.replace(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g, (t) => {
    if (/[A-Za-z]/.test(t)) {
      if (!'MLQZ'.includes(t)) throw new Error(`path command ${t}`);
      return t;
    }
    if (odd == null) {
      odd = Number(t);
      return '';
    }
    const [x, y] = map(odd, Number(t));
    odd = null;
    return `${f(x)} ${f(y)}`;
  });
}

function drawn(key) {
  const { w, h, shadow } = SIZE;
  const H = h - shadow;
  const P = POSTERS[key];
  const [ix, iy, iw, ih] = [FRAME, FRAME, w - FRAME * 2, H - FRAME * 2];
  const map = straighten(P.corners, ix - BEHIND, iy - BEHIND, iw + BEHIND * 2, ih + BEHIND * 2);
  const ring = (inset, fill) => `<rect x="${inset}" y="${inset}" width="${w - inset * 2}" height="${H - inset * 2}" fill="${fill}"/>`;
  // A bevel: the four sides from inset a to b, lit from the upper left.
  const bevel = (a, b, [top, right, bottom, left]) => [
    [[a, a], [w - a, a], [w - b, b], [b, b], top],
    [[w - a, a], [w - a, H - a], [w - b, H - b], [w - b, b], right],
    [[w - a, H - a], [a, H - a], [b, H - b], [w - b, H - b], bottom],
    [[a, H - a], [a, a], [b, b], [b, H - b], left],
  ].map(([p, q, r, s, fill]) => `<path d="M${p} L${q} L${r} L${s} Z" fill="${fill}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * SCALE}" height="${h * SCALE}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.34"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
<linearGradient id="inner" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
<clipPath id="glass"><rect x="${ix}" y="${iy}" width="${iw}" height="${ih}"/></clipPath>
</defs>
<rect x="2" y="${H - 1}" width="${w - 4}" height="${shadow + 1}" fill="url(#fall)"/>
${ring(0, '#2c2c2d')}
${bevel(0, 1.5, ['#565657', '#262627', '#0f0f10', '#3a3a3b'])}
${bevel(6, 7.4, ['#101011', '#1b1b1c', '#4b4b4c', '#161617'])}
${bevel(7.4, FRAME, ['#0a0a0b', '#242425', '#39393a', '#1c1c1d'])}
<g clip-path="url(#glass)">
<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${P.ink[0][0]}"/>
${P.ink.map(([fill, d]) => `<path fill-rule="evenodd" fill="${fill}" d="${mapped(d, map)}"/>`).join('\n')}
<rect x="${ix}" y="${iy}" width="${iw}" height="3" fill="url(#inner)"/>
<path d="M${ix} ${iy} H${ix + iw * 0.62} L${ix} ${iy + ih * 0.5} Z" fill="#fff" fill-opacity="0.07"/>
</g>
</svg>`;
}

const out = process.argv[2] || fileURLToPath(new URL('../../public/assets/sprites/furniture/upgrades/furniture_walldeco/', import.meta.url));
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'wall-posters-'));
try {
  for (const { id, key } of WALL_POSTERS) {
    const svg = drawn(key);
    if (process.argv[2]) writeFileSync(join(out, `${id}.svg`), svg);
    writeFileSync(join(tmp, 'a.svg'), svg);
    // Drawn four times over and shrunk: no light seams where two inks meet.
    execFileSync('rsvg-convert', ['-w', String(SIZE.w * SCALE * 4), join(tmp, 'a.svg'), '-o', join(tmp, 'a.png')]);
    execFileSync('magick', [join(tmp, 'a.png'), '-filter', 'Lanczos', '-resize', `${SIZE.w * SCALE}x${SIZE.h * SCALE}!`, '-strip', '-define', 'webp:alpha-quality=100', '-quality', '94', join(out, `${id}@3x.webp`)]);
    console.log(`${id} ${key} ${SIZE.w}x${SIZE.h}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
