#!/usr/bin/env node
/**
 * I363: the subway car's new adverts (ours; js/subway-adverts.js hangs them). Glitch drew five wide ones
 * (subway1.swf subway_ad_1..5) and never changed them. These hang in the same frame: the frame, the
 * panel's cut and the grime over it are subway_ad_1's own vector paths (CC0), and so are the things in the
 * pictures (tinyspeck/glitch-items and the game's own treehouse, chicken and tree art; ART below). The
 * layouts, the backgrounds and the jokes are ours.
 *
 * Lettering: Google Fonts under the SIL Open Font License, drawn into the picture (nothing is shipped):
 * Ranchers, Bangers, Boogaloo, Chango, Creepster, Oleo Script, Londrina Solid, Anton.
 *
 *   node tools/subway-adverts/build.mjs --fonts <folder of the .ttf files> --work <scratch folder> [--only treehouses] [--sheet out.png]
 *
 * Needs FFDec (tools/ffdec.mjs), rsvg-convert, ImageMagick and Python's Pillow (deco extraction). Writes
 * public/assets/sprites/subway/subway_ad_<id>@4x.webp, 4 px a game px, as the five originals.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ffdec } from '../ffdec.mjs';

const GAME = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ITEMS = join(dirname(GAME), 'glitch-items');
const OUT = join(GAME, 'public/assets/sprites/subway');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? '' : process.argv[i + 1] || ''; };
const FONTS = resolve(arg('fonts') || 'fonts');
const WORK = resolve(arg('work') || '.');
const ONLY = arg('only').split(',').filter(Boolean);
if (!arg('fonts') || !arg('work')) { console.log('node tools/subway-adverts/build.mjs --fonts <folder> --work <folder> [--only id,id] [--sheet out.png]'); process.exit(1); }
mkdirSync(WORK, { recursive: true });

const W = 290.3;
const H = 80.75;

/* ------------------------------------------------------------- the art */

/** glitch-items SWFs used as vectors (frame 1), and pictures the game already ships. */
const SWF = {
  chick: 'cubimals/npc_cubimal_chick/npc_cubimal_chick.swf',
  crab: 'cubimals/npc_cubimal_crab/npc_cubimal_crab.swf',
  sloth: 'cubimals/npc_cubimal_sloth/npc_cubimal_sloth.swf',
  lotion: 'tools/tool_base/butterfly_lotion/butterfly_lotion.swf',
  pi: 'food/pi/pi.swf',
  pump1: 'carved_pumpkins/pumpkin_lit_1/pumpkin_lit_1.swf',
  pump3: 'carved_pumpkins/pumpkin_lit_3/pumpkin_lit_3.swf',
  pump4: 'carved_pumpkins/pumpkin_lit_4/pumpkin_lit_4.swf',
};
const PICTURE = {
  house: 'decos/groddle/door_asset_treehouse_03@1.5x.webp',
  tree: 'sprites/made/glitchmas/glitchmas_tree@3x.webp',
  lights: 'sprites/made/glitchmas/glitchmas_tree_lights_1@3x.webp',
  star: 'sprites/made/glitchmas/glitchmas_tree_star@3x.webp',
  turkey: 'sprites/seasons/pot-luck/chicken_turkey_tailfan_stand@3x.webp',
  planet: 'decos/groddle/k03_planet_01@1.5x.webp',
};
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, FONTCONFIG_FILE: join(WORK, 'fonts.conf') } });

/** One frame of a SWF as a picture with a clear ground, `z` px a stage px. */
function vector(name, z) {
  const png = join(WORK, `${name}.png`);
  if (existsSync(png)) return png;
  ffdec(['-zoom', '1', '-format', 'frame:svg', '-export', 'frame', join(WORK, name), join(ITEMS, SWF[name])], { stdio: 'ignore' });
  const svg = readFileSync(join(WORK, name, '1.svg'), 'utf8').replace(/<rect fill="#ffffff"[^>]*>/, '');
  writeFileSync(join(WORK, `${name}.svg`), svg);
  run('rsvg-convert', ['-z', String(z), join(WORK, `${name}.svg`), '-o', png]);
  run('magick', [png, '-trim', '+repage', png]);
  return png;
}
function picture(name, crop = '') {
  const png = join(WORK, `${name}.png`);
  if (existsSync(png)) return png;
  run('magick', [join(GAME, 'public/assets', PICTURE[name]), ...(crop ? ['-crop', crop, '+repage'] : []), ...(name === 'turkey' ? ['-trim', '+repage'] : []), png]);
  return png;
}
/** The Butterfly from above: its own two wing shapes and its body (npc_butterfly.swf shapes 2, 3, 12), the wings mirrored. */
function butterfly() {
  const dir = join(WORK, 'butterfly');
  if (!existsSync(dir)) ffdec(['-selectid', '2,3,12', '-format', 'shape:svg', '-export', 'shape', dir, join(ITEMS, 'misc/npc/npc_butterfly/npc_butterfly.swf')], { stdio: 'ignore' });
  const inner = (n) => readFileSync(join(dir, `${n}.svg`), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const wings = `<g transform="translate(-186 -128) rotate(8 186 158)">${inner(2)}</g><g transform="translate(-146 14) rotate(-14 150 0)">${inner(3)}</g>`;
  return `<g>${wings}</g><g transform="scale(-1 1)">${wings}</g><g transform="translate(-12 -52) scale(1.15)">${inner(12)}</g>`;
}

const size = (png) => run('magick', ['identify', '-format', '%w %h', png]).toString().split(' ').map(Number);
/** A picture `h` units tall, its middle at (x, y), turned `turn` degrees. */
function put(png, x, y, h, { turn = 0, flip = false, extra = '' } = {}) {
  const [w0, h0] = size(png);
  const w = (h * w0) / h0;
  return `<g transform="translate(${x} ${y}) rotate(${turn})${flip ? ' scale(-1 1)' : ''}"><image href="${png}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" ${extra}/></g>`;
}

/* ------------------------------------------------------------- the brushes */

const words = (text, x, y, font, px, fill, { anchor = 'middle', turn = 0, sx = 1, more = '' } = {}) => `<text transform="translate(${x} ${y}) rotate(${turn}) scale(${sx} 1)" text-anchor="${anchor}" font-family="${font}" font-size="${px}" fill="${fill}" ${more}>${text}</text>`;
/** Uneven hand-cut rays round a point, as the originals' starbursts (Lemburger, Emo Bear). */
function burst(cx, cy, n, r0, r1, fill, seed = 1) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const pts = [];
  for (let i = 0; i < n * 2; i += 1) {
    const a = (Math.PI * (i + (rnd() - 0.5) * 0.5)) / n;
    const r = i % 2 ? r0 * (0.9 + rnd() * 0.2) : r1 * (0.75 + rnd() * 0.5);
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r * 0.8).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
}
const flat = (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`;

/* ------------------------------------------------------------- the adverts */

const ADS = {
  treehouses: () => flat('#7fa83c')
    + burst(58, 44, 13, 44, 150, '#a3c653', 5)
    + put(picture('house'), 52, 40, 80, { flip: true })
    + words('TREEHOUSES', 193, 43, 'Ranchers', 35, '#fbf4d3')
    + words('Ground floors are over.', 193, 64, 'Boogaloo', 18.5, '#2f4413'),

  cubimals: () => flat('#f0b521')
    + '<path d="M0 60 L291 50 L291 81 L0 81 Z" fill="#c4622a"/><path d="M0 66 L291 57 L291 59 L0 68 Z M0 75 L291 69 L291 71 L0 77 Z" fill="#e59a5a"/>'
    + '<path d="M4 25 L44 24 L4 27 Z M4 37 L30 36 L4 39 Z M4 48 L38 47 L4 50 Z" fill="#fff3c4"/>'
    + put(vector('sloth', 9), 25, 51, 28, { turn: 4 })
    + put(vector('crab', 9), 61, 49, 35, { turn: -5 })
    + put(vector('chick', 9), 114, 41, 52, { turn: -9 })
    + words('CUBIMAL RACING', 214, 37, 'Bangers', 24, '#5b1d10', { turn: -3 })
    + words('up to ten seconds', 217, 57, 'Bangers', 14.5, '#fff8d8', { turn: -3 })
    + words('OF ACTION!', 218, 72, 'Bangers', 14.5, '#fff8d8', { turn: -3 }),

  lotion: () => flat('#c6a3dc')
    + '<ellipse cx="52" cy="86" rx="92" ry="44" fill="#d9bfe9"/>'
    + `<g transform="translate(58 38) rotate(-12) scale(.235)">${butterfly()}</g>`
    + words('Is your butterfly', 156, 25, 'Oleo Script', 15, '#4d2a63')
    + words('tense?', 156, 58, 'Oleo Script', 43, '#fff6ff')
    + words('Rub first. Milk later.', 156, 73, 'Oleo Script', 11.5, '#4d2a63')
    + put(vector('lotion', 12), 247, 41, 84, { turn: 8 }),

  zilloween: () => flat('#3c2358')
    + '<circle cx="252" cy="18" r="30" fill="#6d4a86"/><path d="M0 70 Q70 60 150 69 T291 66 L291 81 L0 81 Z" fill="#23132f"/>'
    + put(vector('pump3', 9), 27, 49, 46)
    + put(vector('pump1', 9), 112, 49, 46)
    + put(vector('pump4', 9), 69, 47, 58)
    + words('PUMPKINS', 211, 41, 'Creepster', 37, '#ffb52e')
    + words('now with faces!', 211, 63, 'Boogaloo', 21, '#f4e6ff'),

  glitchmas: () => flat('#a3221f')
    + burst(56, 40, 14, 40, 135, '#c23a2e', 11)
    + ['tree', 'lights'].map((n) => put(picture(n), 57, 52, 104)).join('')
    + put(picture('star'), 57, 52, 104)
    + words('GLITCHMAS', 192, 41, 'Ranchers', 36, '#fff3d6')
    + words('Trees don\'t light themselves.', 194, 62, 'Boogaloo', 16, '#ffd76a'),

  pi: () => flat('#2f7f86')
    + burst(58, 42, 12, 42, 66, '#e9d17c', 23)
    + put(vector('pi', 9), 58, 42, 58, { turn: -6 })
    + words('one day only', 126, 25, 'Boogaloo', 16, '#ffe9a3', { anchor: 'start' })
    + words('Fresh PI', 201, 52, 'Chango', 27, '#fff6da')
    + words('goes on forever', 276, 71, 'Boogaloo', 16, '#ffe9a3', { anchor: 'end' }),

  potluck: () => flat('#d9892b')
    + burst(228, 45, 13, 45, 130, '#efb24c', 31)
    + put(picture('turkey'), 230, 47, 84)
    + words('100% TURKEY*', 100, 46, 'Londrina Solid', 31, '#5c1f0e')
    + words('*chicken', 19, 66, 'Boogaloo', 15, '#fff1cf', { anchor: 'start' }),

  newur: () => flat('#22315f')
    + burst(58, 41, 14, 38, 64, '#f1c94c', 41)
    + put(picture('planet', '828x850+0+2537'), 58, 41, 64)
    + words('introducing the all new...', 202, 22, 'Boogaloo', 15, '#ffe9a3')
    + words('UR', 202, 59, 'Chango', 42, '#fff6da')
    + words('same as the old one, only later', 202, 73, 'Boogaloo', 13, '#c9d6ff'),
};

/* ------------------------------------------------------------- the frame */

/** subway_ad_1's own frame (two paths), panel (its outline only: the rest are the holes where that advert's own
 * letters sit) and the gradient of the grime over it. #2342: the grime's own path is the panel's shape a hair to
 * the left, which left a light line along the frame, so the gradient fills the panel itself. */
function frame() {
  const swf = join(WORK, 'subway_ad_1.swf');
  if (!existsSync(swf)) {
    const py = "import sys;sys.dont_write_bytecode=True;sys.path[:0]=['tools/deco-audit','tools/icon-hires','tools/deco-pipeline'];import audit;print(audit.bundled_swf(sys.argv[1],'subway1.swf','subway_ad_1',audit.bundle_index()))";
    const at = execFileSync('python3', ['-c', py, WORK], { cwd: GAME }).toString().trim().split('\n').pop();
    copyFileSync(at, swf);
  }
  const dir = join(WORK, 'subway_ad_1');
  if (!existsSync(dir)) ffdec(['-zoom', '1', '-format', 'frame:svg', '-export', 'frame', dir, swf], { stdio: 'ignore' });
  const svg = readFileSync(join(dir, '1.svg'), 'utf8');
  const paths = svg.match(/<path [^>]*\/>/g);
  const grime = svg.match(/<linearGradient[^>]*id="gradient3"[\s\S]*?<\/linearGradient>/)[0];
  return { under: paths[0] + paths[3], panel: paths[1].match(/ d="(M[^M"]+)/)[1], grime };
}

writeFileSync(join(WORK, 'fonts.conf'), `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${FONTS}</dir><cachedir>${join(WORK, 'fontcache')}</cachedir></fontconfig>`);
const f = frame();
const made = [];
for (const [id, draw] of Object.entries(ADS)) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:ffdec="https://www.free-decompiler.com/flash" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${f.grime}<clipPath id="panel"><path d="${f.panel}"/></clipPath></defs><path d="${f.panel}" fill="#494939" stroke="#494939" stroke-width="1"/>${f.under}<g clip-path="url(#panel)">${draw()}<rect width="${W}" height="${H}" fill="url(#gradient3)"/></g></svg>`;
  const at = join(WORK, `ad_${id}`);
  writeFileSync(`${at}.svg`, svg);
  run('rsvg-convert', ['--unlimited', '-w', '1161', '-h', '323', `${at}.svg`, '-o', `${at}.png`]);
  const out = join(OUT, `subway_ad_${id}@4x.webp`);
  run('magick', [`${at}.png`, '-define', 'webp:method=6', '-define', 'webp:alpha-quality=100', '-quality', '90', out]);
  made.push(out);
}
if (arg('sheet')) run('magick', ['montage', ...made, '-background', '#6b6a58', '-tile', '2x', '-geometry', '870x242+14+12', arg('sheet')]);
console.log(made.join('\n'));
