#!/usr/bin/env node
/**
 * Draws the inside of a Snowfall Quarter home (Austin 2026-12-30: "unique. Maybe a mix of the bog design with apartment yet
 * using the Tiny Speak snow artwork"): a stacked house of snow cut open. An igloo's banded walls over a cabin's logs, a loft
 * lined with their quilted cloud paper that opens on a balcony, and a cave of striped ice under the floor.
 *
 * The four winter houses share its floors, ladders and rooms, so an owner may change theirs and nothing in it moves. An Igloo
 * and a Snow Castle have the rooms of snow; a Log Cabin and a Gingerbread House have rooms of what they are built of
 * (Austin 2026-12-31: "slightly different artwork to better match their front design"), under a pitched roof (LOOKS). The Snow
 * Castle has the igloo's rooms under battlements and a turret of its own (I1620, castleTop), after k03_snowcastle_01.
 *
 * Every surface is Tiny Speck's own (kukubee_misc, CC0): its snow is k03_foreground_cloud_01's paper, its logs, boards and
 * chimney k03_logcabin_01's, its quilt k03_backgroundcloud_03's, its icicles k03_iceland_01 and _03, its ornaments the ones
 * they hung on strings, its biscuit and icing k03_gingerbreadhouse_01's. The shapes they fill were drawn for this.
 *
 *   node tools/snow-home/art.mjs            writes public/assets/home-interiors/snow-home/*.webp, its cabin/ and its ginger/ (one: --look=cabin)
 * Px are the layout's own (tools/model-home/layouts/snow-home.json), drawn at 2x, in strips no graphics card refuses.
 */
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANDY_LADDERS, CANDY_LADDER_W, SNOW_CASTLE_STRIPS } from '../../public/js/snow-homes.js?v=2b7b128e';
import { openBrowser } from '../qa/browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DECOS = join(here, '..', '..', 'public', 'assets', 'decos', 'groddle');
const tmp = mkdtempSync(join(tmpdir(), 'snow-home-'));

export const W = 4000; // the street ends at 3600: the rest is what shows past it, beside the side panel
export const H = 1400;
export const STRIP = 900;
/** How much taller the castle's two strips with the turret are, at the top. */
const CASTLE_UP = SNOW_CASTLE_STRIPS.h - H;

const png = (args, name) => {
  const out = join(tmp, `${name}.png`);
  execFileSync('magick', [...args, out]);
  return `data:image/png;base64,${readFileSync(out).toString('base64')}`;
};
const size = (href) => execFileSync('magick', ['identify', '-format', '%w %h', href]).toString().split(' ').map(Number);
/** A piece of one of their pictures; `mirror` lays it with its mirror images, so it tiles without a seam. */
function crop(deco, box, name, { mirror = false, more = [] } = {}) {
  const [x, y, w, h] = box;
  const base = [join(DECOS, `${deco}.webp`), '-crop', `${w}x${h}+${x}+${y}`, '+repage', ...more];
  if (!mirror) return png(base, name);
  return png([...base, '(', '+clone', '-flop', ')', '+append', '(', '+clone', '-flip', ')', '-append'], name);
}
const whole = (deco) => {
  const [w, h] = size(join(DECOS, `${deco}.webp`));
  return { href: png([join(DECOS, `${deco}.webp`)], deco), w: w / 2, h: h / 2 };
};

const TEX = {
  snow: { href: crop('k03_foreground_cloud_01', [520, 760, 700, 420], 'snow', { mirror: true }), w: 700, h: 420 },
  log: { href: crop('k03_logcabin_01', [540, 594, 236, 26], 'log', { mirror: true }), w: 354, h: 39 },
  board: { href: crop('k03_logcabin_01', [128, 500, 72, 290], 'board', { mirror: true, more: ['-rotate', '90'] }), w: 420, h: 104 },
  boardUp: { href: crop('k03_logcabin_01', [128, 500, 72, 290], 'boardup', { mirror: true }), w: 104, h: 420 },
  quilt: { href: crop('k03_backgroundcloud_03', [257, 184, 247, 165], 'quilt'), w: 185, h: 124 },
  honey: { href: crop('k03_logcabin_01', [540, 594, 236, 26], 'honey', { mirror: true, more: ['-modulate', '165,92,104'] }), w: 354, h: 39 },
  biscuit: { href: crop('k03_gingerbreadhouse_01', [115, 790, 120, 380], 'biscuit', { mirror: true }), w: 180, h: 570 },
  crust: { href: crop('k03_gingerbreadhouse_01', [775, 1005, 220, 110], 'crust', { mirror: true }), w: 330, h: 165 },
};
const PIC = Object.fromEntries(['k03_iceland_01', 'k03_iceland_03', 'k03_cloud_01', 'k03_planet_01', 'k03_snowflake_01', 'k03_candycane_01'].map((n) => [n, whole(n)]));
// Two bare patches of their candy cane, its red and its white: the Gingerbread House's ladders are made of it.
TEX.candyRed = { href: crop('k03_candycane_01', [362, 1036, 60, 22], 'candyred', { mirror: true }), w: 60, h: 22 };
TEX.candyWhite = { href: crop('k03_candycane_01', [364, 986, 44, 24], 'candywhite', { mirror: true }), w: 44, h: 24 };
PIC.chimney = { href: crop('k03_logcabin_01', [553, 0, 300, 280], 'chimney'), w: 150, h: 140 };

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const n1 = (v) => Math.round(v * 10) / 10;
const between = (a, b) => a + (b - a) * rnd();

/** The lower edge of a lie of snow from x2 back to x1, with a drip here and there, as their cabin's roof has. */
function drips(x1, x2, y, { low = 10, long = 40, every = 150 } = {}) {
  let x = x2;
  let out = '';
  while (x > x1 + 40) {
    const step = Math.min(x - x1, between(every * 0.6, every * 1.4));
    const nx = x - step;
    if (step > 60 && nx > x1 + 30) {
      const w = between(9, 13);
      const l = between(long * 0.45, long);
      const at = nx + w;
      out += `C${n1(x - step * 0.3)} ${n1(y(x) + low)} ${n1(at + 30)} ${n1(y(at) + low * 0.4)} ${n1(at + w)} ${n1(y(at) + 6)}`
        + `C${n1(at + w * 0.7)} ${n1(y(at) + 12)} ${n1(at + w * 0.8)} ${n1(y(at) + l * 0.6)} ${n1(at + w * 0.8)} ${n1(y(at) + l - 6)}`
        + `C${n1(at + w * 0.8)} ${n1(y(at) + l + 5)} ${n1(at - w * 0.8)} ${n1(y(at) + l + 5)} ${n1(at - w * 0.8)} ${n1(y(at) + l - 6)}`
        + `C${n1(at - w * 0.8)} ${n1(y(at) + l * 0.5)} ${n1(at - w * 0.6)} ${n1(y(at) + 12)} ${n1(at - w - 4)} ${n1(y(at) + 7)}`;
      x = at - w - 4;
    } else {
      out += `C${n1(x - step * 0.3)} ${n1(y(x) + low)} ${n1(nx + step * 0.3)} ${n1(y(nx) + low * 0.7)} ${n1(nx)} ${n1(y(nx))}`;
      x = nx;
    }
  }
  return `${out}L${n1(x1)} ${n1(y(x1))}`;
}

/** The rooms: [left, top, right, floor's front edge], the back wall's foot, and how round its corners are. */
const ROOMS = {
  great: { l: 1890, t: 645, r: 3350, b: 1018, foot: 950, round: 190 },
  loft: { l: 2360, t: 238, r: 3330, b: 602, foot: 537, round: 180 },
  cave: { l: 2300, t: 1096, r: 3340, b: 1374, foot: 1306, round: 130 },
};
const roomPath = ({ l, t, r, b, round: q }) => `M${l} ${b}L${l - 4} ${t + q}C${l - 2} ${t + q * 0.35} ${l + q * 0.4} ${t + 6} ${l + q} ${t}`
  + `C${l + (r - l) * 0.35} ${t - 14} ${r - (r - l) * 0.35} ${t - 14} ${r - q} ${t}C${r - q * 0.4} ${t + 6} ${r + 2} ${t + q * 0.35} ${r + 4} ${t + q}L${r} ${b}Z`;
/** The way in from the yard, a tunnel cut open as the rooms are, and the loft's way out to its balcony. */
const TUNNEL = 'M1712 1018L1708 808C1760 782 1840 774 1960 772L1960 1018Z';
const LOFT_WAY = 'M2274 602L2268 404C2300 374 2350 358 2440 354L2440 602Z';

/** The holes the ladders come up through: { x, the ellipse's middle, the board floor's front edge, where the shaft under it opens out }. */
const HOLES = [{ id: 'loft', x: 2520, y: 566, b: 602, to: 662 }, { id: 'great', x: 3200, y: 982, b: 1018, to: 1118 }];
const HOLE = { rx: 58, ry: 12, side: 66 };
const shaft = ({ x, b, to }) => `M${x - 58} ${b - 2}L${x - 62} ${to}H${x + 62}L${x + 58} ${b - 2}Z`;

const GROUND = 962;
const HILL = `M-20 ${GROUND}C300 ${GROUND - 16} 520 ${GROUND + 8} 800 ${GROUND - 2}C1100 ${GROUND - 14} 1300 ${GROUND + 6} 1640 ${GROUND - 4}`
  + 'L1700 950C1690 900 1690 820 1712 780C1740 716 1830 690 1900 690C1920 640 1960 590 2010 566C2090 556 2190 560 2262 556'
  + 'C2250 480 2250 400 2290 330C2340 220 2470 160 2620 148C2860 128 3060 140 3180 178C3330 226 3440 300 3620 330C3760 353 3900 360 4020 362L4020 1420L-20 1420Z';

const patterns = () => Object.entries(TEX).map(([id, t]) => `<pattern id="${id}" width="${t.w}" height="${t.h}" patternUnits="userSpaceOnUse"><image href="${t.href}" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/></pattern>`);
const paper = (d, tint, more = '') => `<path d="${d}" fill="url(#snow)" ${more}/><path d="${d}" fill="${tint}" style="mix-blend-mode:multiply" ${more}/>`;
const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const pic = (p, x, y, k = 1, more = '') => `<image href="${p.href}" x="${n1(x)}" y="${n1(y)}" width="${n1(p.w * k)}" height="${n1(p.h * k)}" ${more}/>`;

/* The Snow Castle's top (I1620): a keep over the loft, a corner tower over the balcony's end, and the turret at the far end. */
const KEEP = { l: 2332, r: 3250, floor: 140 };
const CORNER = { l: 2240, r: 2352, floor: 300 };
const TURRET = { l: 3206, r: 3444, floor: 14 };
/** Its shape in place of the igloo's dome: HILL up to the balcony, then walls, the turret's foot spreading into the snow bank. */
const CASTLE = `${HILL.slice(0, HILL.indexOf('C2250 480'))}L2256 ${CORNER.floor}H2348V${KEEP.floor}H3244V${TURRET.floor}H3408`
  + 'C3410 300 3418 470 3440 590C3456 676 3510 722 3620 736C3760 748 3900 742 4020 738L4020 1420L-20 1420Z';
/** The edge of a battlement from `l` to `r`: teeth [left, right, height] standing on `floor`, the gaps between them hollowed a little, as theirs are. */
function teeth(l, r, floor, list) {
  const q = 13;
  let d = `M${l} ${floor + 30}`;
  let x = l;
  for (const [a, b, h] of list) {
    const top = floor - h;
    d += a > x ? `L${x} ${floor}H${a - q}Q${a - 1} ${floor} ${a} ${floor - q}` : '';
    d += `L${a + 2} ${top + 11}Q${a + 3} ${top + 1} ${a + 14} ${top}L${b - 13} ${top - 2}Q${b - 2} ${top - 2} ${b - 1} ${top + 9}`;
    d += b < r ? `L${b} ${floor - q}Q${b + 1} ${floor} ${b + q} ${floor}` : `L${b} ${floor}`;
    x = b < r ? b + q : b;
  }
  return `${d}L${r} ${floor}V${floor + 30}`;
}
/** A battlement over a wall: its teeth, its foot bowed as a round tower's is, and its shade on the wall under it. */
function crown({ l, r, floor }, list, { foot, bow, shade, tint, under, lean = 0 }) {
  const mid = (l + r) / 2;
  const low = floor + foot;
  const body = `${teeth(l, r, floor, list)}L${r - lean} ${low}Q${mid} ${low - bow * 2} ${l + lean} ${low}Z`;
  const dark = `M${l + lean} ${low - 2}Q${mid} ${low - bow * 2 - 2} ${r - lean} ${low - 2}L${r - lean - 12} ${low + shade}Q${mid} ${low + shade - bow * 2} ${l + lean + 12} ${low + shade}Z`;
  return paper(dark, under) + paper(body, tint);
}
function castleTop() {
  const keep = '#dcebf1';
  const blue = '#a6c9d8';
  // The flat stretch with no teeth is where the chimney stands and the hatch opens (Austin 2027-01-01: "a flat area for the chimney").
  let g = crown(CORNER, [[CORNER.l, 2268, 36], [2296, 2322, 34]], { foot: 34, bow: 3, shade: 15, tint: '#b9d8e4', under: '#8fb9cb', lean: 4 });
  g += crown(KEEP, [[KEEP.l, 2394, 52], [2426, 2474, 55], [2764, 2826, 54], [2870, 2932, 57], [2976, 3040, 55], [3084, 3146, 52], [3186, KEEP.r, 47]], { foot: 43, bow: 9, shade: 21, tint: keep, under: blue, lean: 5 });
  g += paper('M2500 146C2520 130 2540 136 2560 133C2584 124 2610 127 2632 137C2642 139 2650 142 2660 146Z', keep); // the snow about the chimney's foot
  // The turret: its wall, its window under a lie of snow, a slit, and its own teeth.
  g += paper('M3243 84H3408C3410 300 3418 470 3440 590C3456 676 3510 722 3620 736V780H3236C3244 560 3240 300 3243 84Z', '#e9f2f8');
  g += paper('M3291 262C3288 204 3296 164 3326 162C3352 162 3358 204 3354 262Z', '#b6d6e2') + paper('M3301 262C3299 208 3306 174 3329 168C3352 166 3358 206 3354 262Z', '#9fc2d6');
  g += '<path d="M3282 262C3282 254 3288 256 3300 255H3354C3366 254 3366 260 3364 268C3363 276 3356 274 3355 284C3354 296 3346 296 3346 284C3346 274 3336 278 3326 274C3312 280 3300 272 3296 276C3292 290 3285 286 3286 274C3282 272 3282 268 3282 262Z" transform="translate(2 4)" fill="#9cc3d4"/>'
    + paper('M3282 262C3282 254 3288 256 3300 255H3354C3366 254 3366 260 3364 268C3363 276 3356 274 3355 284C3354 296 3346 296 3346 284C3346 274 3336 278 3326 274C3312 280 3300 272 3296 276C3292 290 3285 286 3286 274C3282 272 3282 268 3282 262Z', '#fbfdfe');
  g += paper('M3386 190C3386 176 3394 176 3395 190L3396 216C3395 226 3387 226 3386 216Z', '#9fc2d6');
  g += '<path d="M3372 380C3366 410 3390 404 3396 392C3404 380 3414 400 3422 404M3366 560C3384 534 3398 548 3404 574C3410 600 3436 592 3450 622" fill="none" stroke="#a9cbd9" stroke-width="4" stroke-linecap="round" opacity=".85"/>';
  g += crown(TURRET, [[TURRET.l, 3246, 38], [3272, 3312, 41], [3340, 3378, 39], [3406, TURRET.r, 36]], { foot: 84, bow: 9, shade: 24, tint: '#e9f2f8', under: blue, lean: 8 });
  g += paper('M3420 92C3419 108 3414 116 3418 130C3420 138 3429 138 3430 128C3431 114 3427 106 3430 92Z', '#cfe3ec'); // an icicle under its rim
  return g;
}

function snowHouse(castle = false) {
  const shape = castle ? CASTLE : HILL;
  const defs = patterns();
  for (const [id, r] of Object.entries(ROOMS)) defs.push(`<clipPath id="in-${id}"><path d="${roomPath(r)}"/></clipPath>`);
  defs.push(`<clipPath id="in-tunnel"><path d="${TUNNEL}"/></clipPath><clipPath id="in-way"><path d="${LOFT_WAY}"/></clipPath>`);
  defs.push(`<linearGradient id="deep" x1="0" y1="${GROUND + 50}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fc0d8" stop-opacity="0"/><stop offset=".3" stop-color="#8fc0d8" stop-opacity=".62"/><stop offset="1" stop-color="#5f9fc2" stop-opacity=".92"/></linearGradient>`);
  defs.push('<linearGradient id="gleam" x1="0" y1="1040" x2="0" y2="1230" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e4f1f7" stop-opacity="0"/><stop offset="1" stop-color="#e4f1f7" stop-opacity=".3"/></linearGradient>');
  defs.push('<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>');
  const out = [];
  const hole = ({ x, y }) => `<ellipse cx="${x}" cy="${y}" rx="${HOLE.rx + 5}" ry="${HOLE.ry + 4}" fill="#5a3310"/><ellipse cx="${x}" cy="${y}" rx="${HOLE.rx}" ry="${HOLE.ry}" fill="#1f4d69"/>`;
  const inRoom = (id, body) => out.push(`<g clip-path="url(#in-${id})">${body}</g>`);

  // The great room: an igloo's three bands, each a curve lower at the middle, and the cabin's logs along the foot.
  {
    const r = ROOMS.great;
    const mid = (r.l + r.r) / 2;
    const band = (y, dip) => `M${r.l - 20} ${y}Q${mid} ${y + dip} ${r.r + 20} ${y}V${r.b}H${r.l - 20}Z`;
    let g = paper(rect(r.l - 20, r.t - 30, r.r - r.l + 40, r.b - r.t + 40), '#dde9f1') + paper(band(738, 30), '#cfe2ec') + paper(band(826, 26), '#bfdae7');
    g += `<path d="M${r.l - 20} 738Q${mid} 768 ${r.r + 20} 738M${r.l - 20} 826Q${mid} 852 ${r.r + 20} 826" fill="none" stroke="#93b9cd" stroke-width="2.5" opacity=".75"/>`;
    for (let i = 0; i < 2; i += 1) {
      const y = 876 + i * 39;
      g += `<g transform="translate(${i * 130} ${y})"><rect x="${r.l - 160 - i * 130}" y="0" width="${r.r - r.l + 320}" height="38" fill="url(#log)"/></g><rect x="${r.l - 20}" y="${y + 29}" width="${r.r - r.l + 40}" height="10" fill="#3a1c0a" opacity=".5"/><rect x="${r.l - 20}" y="${y}" width="${r.r - r.l + 40}" height="6" fill="#d99a5c" opacity=".16"/>`;
    }
    g += `<rect x="${r.l - 20}" y="870" width="${r.r - r.l + 40}" height="7" fill="#eef4f8"/>`;
    g += boards(r) + hole(HOLES[1]);
    inRoom('great', g);
  }
  // The loft: their quilted paper, one warm board to stand on.
  {
    const r = ROOMS.loft;
    let g = `<rect x="${r.l - 20}" y="${r.t - 30}" width="${r.r - r.l + 40}" height="${r.b - r.t + 40}" fill="url(#quilt)"/><rect x="${r.l - 20}" y="${r.t - 30}" width="${r.r - r.l + 40}" height="${r.b - r.t + 40}" fill="#cbdcf0" style="mix-blend-mode:multiply" opacity=".8"/>`;
    g += pic(PIC.k03_cloud_01, 2560, 128, 0.3) + pic(PIC.k03_planet_01, 2965, 60, 0.3);
    g += boards(r) + hole(HOLES[0]);
    inRoom('loft', g);
  }
  // The cave: ice in slanting stripes, as their blocks of it are, their icicles overhead and snow underfoot.
  {
    const r = ROOMS.cave;
    let g = paper(rect(r.l - 20, r.t - 30, r.r - r.l + 40, r.b - r.t + 40), '#8fbfd6');
    for (const [x, w] of [[2210, 70], [2330, 34], [2480, 96], [2640, 40], [2800, 80], [2960, 36], [3060, 100], [3230, 44]]) g += paper(`M${x} ${r.t - 40}h${w}l190 ${r.b - r.t + 60}h${-w}Z`, '#b4d6e5', 'opacity=".8"');
    g += pic(PIC.k03_iceland_01, 2390, 1052, 0.52) + pic(PIC.k03_iceland_03, 2900, 1052, 0.62) + pic(PIC.k03_iceland_01, 3130, 1046, 0.46, 'transform="translate(6486 0) scale(-1 1)"');
    g += paper(`M${r.l - 20} ${r.foot + 4}C2500 ${r.foot - 8} 2700 ${r.foot + 6} 2900 ${r.foot - 2}C3080 ${r.foot - 8} 3200 ${r.foot + 4} ${r.r + 20} ${r.foot - 2}V${r.b + 10}H${r.l - 20}Z`, '#dcebf3');
    inRoom('cave', g);
  }
  const ways = [];
  ways.push(`<g clip-path="url(#in-tunnel)">${paper(rect(1690, 730, 290, 300), '#6fb7d3')}${paper('M1690 962H1980V1030H1690Z', '#cfe3ee')}</g>`);
  ways.push(`<g clip-path="url(#in-way)">${paper(rect(2250, 300, 210, 310), '#86bfd8')}${boards({ l: 2260, r: 2380, foot: 537, b: 602 })}</g>`);

  for (const h of HOLES) ways.push(paper(shaft(h), '#6aa9c6'));

  // Everything between the rooms: the hill, white on top and ice further down.
  out.unshift(...ways); // behind the rooms: where a way in meets its room there is no wall
  const open = [...Object.values(ROOMS).map(roomPath), TUNNEL, LOFT_WAY, ...HOLES.map(shaft)];
  const cut = `<path d="${shape}" fill="#fff"/>${castle ? `<path d="M2200 -100H3460V602H2200Z" fill="#fff"/>` : ''}${open.map((d) => `<path d="${d}" fill="#000"/>`).join('')}`;
  out.push(`<mask id="hillmask" maskUnits="userSpaceOnUse" x="0" y="${castle ? -CASTLE_UP : 0}" width="${W}" height="${H + CASTLE_UP}">${cut}</mask><clipPath id="in-any">${open.map((d) => `<path d="${d}"/>`).join('')}</clipPath>`);
  // The hill's own shade, falling a little way into every opening.
  out.push(`<g clip-path="url(#in-any)"><g filter="url(#soft)" transform="translate(4 9)"><g mask="url(#hillmask)"><rect width="${W}" height="${H}" fill="#24628b" opacity=".62"/></g></g></g>`);
  const hill = [];
  for (const how of ['fill="url(#snow)"', 'fill="#e9f1f7" style="mix-blend-mode:multiply"', 'fill="url(#deep)" style="mix-blend-mode:multiply"']) hill.push(`<path d="${shape}" ${how}/>`);
  const stripes = [];
  for (let x = -260; x < W; x += between(190, 420)) {
    const w = between(26, 110);
    stripes.push(`<path d="M${n1(x)} 1000h${n1(w)}l250 420h${n1(-w)}Z"/>`);
  }
  hill.push(`<g fill="url(#gleam)">${stripes.join('')}</g><g>`
    + `<path d="M1700 838C1790 800 1850 806 1886 800M2262 470C2286 452 2310 446 2352 440${castle ? '' : 'M3334 470C3430 480 3520 500 3620 520'}M3354 800C3440 806 3520 812 3620 830" fill="none" stroke="#a9c6d6" stroke-width="3" opacity=".8"/></g>`);
  if (castle) out.push(stack(2505, 22));
  out.push(`<g mask="url(#hillmask)"><g style="isolation:isolate">${hill.join('')}${castle ? castleTop() : ''}</g></g>`);

  // The snow's own lip over a room, with its drips.
  const lip = (l, r, y, opt) => {
    const was = seed;
    const under = `M${l} ${y(l) - 26}L${r} ${y(r) - 26}L${r} ${y(r)}${drips(l, r, y, opt)}Z`;
    seed = was;
    return `<g clip-path="url(#in-any)"><path d="${under}" transform="translate(0 5)" fill="#a7cbdc"/></g>${paper(under, '#edf4f9')}`;
  };
  const arch = (room) => (x) => {
    const q = room.round;
    const d = Math.max(0, room.l + q - x, x - (room.r - q)) / q;
    const end = Math.max(0, 1 - Math.min(x - room.l - q * 0.55, room.r - q * 0.55 - x) / 110);
    return -16 * end + room.t - 12 * (1 - Math.min(1, Math.abs(x - (room.l + room.r) / 2) / ((room.r - room.l) / 2)) ** 2) + (1 - Math.sqrt(Math.max(0, 1 - d * d))) * q * 0.9;
  };
  out.push(lip(1996, 3244, arch(ROOMS.great), { every: 260, long: 40 }));
  out.push(lip(2460, 3230, arch(ROOMS.loft), { every: 240, long: 34 }));

  if (!castle) out.push(stack(2626, 28));

  function boards(r) {
    const w = r.r - r.l;
    let g = `<rect x="${r.l - 20}" y="${r.foot}" width="${w + 40}" height="${r.b - r.foot + 10}" fill="url(#board)"/>`;
    const rows = [r.foot + 15, r.foot + 36];
    g += rows.map((y) => `<rect x="${r.l - 20}" y="${y}" width="${w + 40}" height="2.5" fill="#8a5a24" opacity=".55"/>`).join('');
    const row = [r.foot, ...rows, r.b + 6];
    for (let i = 0; i < 3; i += 1) for (let x = r.l + 90 + i * 83; x < r.r; x += 270) g += `<rect x="${x}" y="${row[i]}" width="2.5" height="${row[i + 1] - row[i]}" fill="#8a5a24" opacity=".5"/>`;
    return `${g}<rect x="${r.l - 20}" y="${r.foot}" width="${w + 40}" height="7" fill="#6b3f14" opacity=".35"/>`;
  }
  const [top, tall] = castle ? [-CASTLE_UP, H + CASTLE_UP] : [0, H];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${tall}" viewBox="0 ${top} ${W} ${tall}" style="isolation:isolate"><defs>${defs.join('')}</defs>${out.join('')}</svg>`;
}

/* ------------------------------------------------------------------ */
/* The two that are built: logs, and biscuit                          */
/* ------------------------------------------------------------------ */

const DEEP = '<linearGradient id="deep" x1="0" y1="1012" x2="0" y2="1400" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fc0d8" stop-opacity="0"/><stop offset=".3" stop-color="#8fc0d8" stop-opacity=".62"/><stop offset="1" stop-color="#5f9fc2" stop-opacity=".92"/></linearGradient>'
  + '<linearGradient id="gleam" x1="0" y1="1040" x2="0" y2="1230" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e4f1f7" stop-opacity="0"/><stop offset="1" stop-color="#e4f1f7" stop-opacity=".3"/></linearGradient>'
  + '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>';
/** The snow they stand in, banked up behind the house on the right. */
const FIELD = `M-20 ${GROUND}C300 ${GROUND - 16} 520 ${GROUND + 8} 800 ${GROUND - 2}C1100 ${GROUND - 14} 1300 ${GROUND + 6} 1660 ${GROUND - 4}L1720 990H3300L3380 800C3440 760 3520 742 3620 736C3760 728 3900 734 4020 728V1420H-20Z`;
/** Their rooms: the ceilings lie where the snow home's do, the corners cut straight under the roof. */
const BUILT = {
  great: 'M1890 1018V772L2004 646H3338Q3352 646 3352 660V1018Z',
  loft: 'M2360 602V408L2524 238H3166L3330 408V602Z',
  porch: 'M1716 1018V826L1890 716H1960V1018Z',
  way: 'M2276 602V396Q2276 376 2296 376H2440V602Z',
};
const RIDGE = { x: 2845, half: 690 };
/** The roof's top edge over the loft, and the lower one over the porch, which the balcony stands behind. */
const MAIN = (bend) => (x) => 46 + 322 * (Math.abs(x - RIDGE.x) / RIDGE.half) ** bend;
const LEAN = (x) => 556 + (2024 - x) * 0.66;
const along = (f, a, b, step = 24) => {
  const out = [];
  for (let x = a; x < b; x += step) out.push([x, f(x)]);
  return [...out, [b, f(b)]];
};
/** A strip `f` + from .. `f` + to, from a to b. */
const strip = (f, a, b, from, to) => {
  const pts = along(f, a, b);
  const d = (list) => list.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L');
  return `M${d(pts.map(([x, y]) => [x, y + from]))}L${d(pts.reverse().map(([x, y]) => [x, y + to]))}Z`;
};
const line = (f, a, b, dy) => `M${along(f, a, b).map(([x, y]) => `${n1(x)} ${n1(y + dy)}`).join('L')}`;

/** What each is made of: the walls, the floor, the roof, and how its cave is propped. */
const LOOKS = {
  cabin: {
    bend: 1.45,
    great: () => {
      let g = '';
      for (let i = 0; i < 7; i += 1) {
        const y = 628 + i * 49;
        g += `<g transform="translate(${1860 - ((i * 131) % 354)} ${y}) scale(1 1.27)"><rect width="1900" height="39" fill="url(#honey)"/></g><rect x="1860" y="${y}" width="1520" height="50" fill="#c98d4a" opacity=".5"/>`
          + `<rect x="1860" y="${y + 2}" width="1520" height="9" fill="#ffe0ac" opacity=".22"/><rect x="1860" y="${y + 38}" width="1520" height="8" fill="#4a240c" opacity=".16"/><rect x="1860" y="${y + 45}" width="1520" height="5" fill="#4a240c" opacity=".42"/>`;
      }
      return g;
    },
    loft: () => '<rect x="2340" y="220" width="1010" height="400" fill="url(#boardUp)"/><rect x="2340" y="220" width="1010" height="400" fill="#fff0cf" style="mix-blend-mode:soft-light" opacity=".7"/>'
      + `<g fill="url(#log)"><rect x="2340" y="300" width="1010" height="26"/></g><rect x="2340" y="320" width="1010" height="8" fill="#3a1c0a" opacity=".5"/>`,
    floor: 'board',
    dark: '#3a1c0a',
    porch: `<rect x="1700" y="700" width="280" height="330" fill="url(#log)"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="1700" y="${705 + i * 39}" width="280" height="9" fill="#2a1306" opacity=".5"/>`).join('')}`,
    way: '<rect x="2262" y="360" width="190" height="260" fill="url(#boardUp)"/><rect x="2262" y="360" width="190" height="260" fill="#7a4a1c" opacity=".45"/>',
    body: (d) => `<path d="${d}" fill="url(#log)"/><path d="${d}" fill="#2a1306" opacity=".18"/>`,
    roof: (f, a, b) => `<path d="${strip(f, a, b, 30, 66)}" fill="url(#board)"/><path d="${strip(f, a, b, 58, 66)}" fill="#6b3f14" opacity=".55"/>${snowOn(f, a, b, 40)}`,
    after: () => {
      let g = '';
      // The logs' own ends, where the walls turn a corner, as on their cabin.
      const end = (x, y, q = 21) => `<ellipse cx="${x}" cy="${y}" rx="${q * 0.86}" ry="${q}" fill="#e8cba4"/><ellipse cx="${x - 1}" cy="${y - 1}" rx="${q * 0.5}" ry="${q * 0.6}" fill="none" stroke="#cfa878" stroke-width="2.5" opacity=".7"/>`;
      for (let y = 652; y < 1000; y += 45) g += end(3374, y);
      for (let y = 420; y < 590; y += 45) g += end(3352, y);
      g += `<rect x="1696" y="800" width="24" height="222" fill="url(#boardUp)"/><rect x="1713" y="800" width="7" height="222" fill="#6b3f14" opacity=".5"/>`;
      g += `<rect x="2262" y="372" width="18" height="230" fill="url(#boardUp)"/><rect x="2275" y="372" width="5" height="230" fill="#6b3f14" opacity=".5"/>`;
      return g + deck('url(#board)', '#6b3f14');
    },
    chimney: () => stack(),
    cave: () => {
      const post = (x) => `<rect x="${x}" y="1100" width="30" height="220" fill="url(#boardUp)"/><rect x="${x}" y="1100" width="30" height="220" fill="#6b3a12" opacity=".5"/><rect x="${x + 22}" y="1100" width="8" height="220" fill="#2a1306" opacity=".35"/>`;
      return `${post(2404)}${post(3076)}<rect x="2280" y="1112" width="1080" height="34" fill="url(#log)"/><rect x="2280" y="1140" width="1080" height="8" fill="#2a1306" opacity=".5"/>`;
    },
  },
  ginger: {
    bend: 1.28,
    great: () => {
      const frieze = [];
      for (let x = 1930; x < 3400; x += 118) frieze.push(`M${x - 24} 742a24 27 0 1 0 48 0a24 27 0 1 0 -48 0`);
      let wave = 'M1871 800';
      for (let x = 1871; x < 3400; x += 118) wave += `q29.5 -36 59 0t59 0`;
      return '<rect x="1860" y="620" width="1520" height="410" fill="url(#biscuit)"/><rect x="1860" y="876" width="1520" height="90" fill="url(#crust)"/>'
        + icing(`${frieze.join('')}${wave}M1860 876H3380`);
    },
    loft: () => {
      let scallops = '';
      for (let row = 0; row < 2; row += 1) for (let x = 2300 + row * 62; x < 3400; x += 124) scallops += `M${x} ${262 + row * 42}q8 34 62 34t62 -34`;
      return `<rect x="2340" y="220" width="1010" height="400" fill="url(#crust)"/><rect x="2340" y="220" width="1010" height="400" fill="#ffe2b4" style="mix-blend-mode:soft-light" opacity=".55"/>${icing(scallops, 5)}`;
    },
    floor: 'biscuit',
    dark: '#6b3a12',
    porch: '<rect x="1700" y="700" width="280" height="330" fill="url(#crust)"/><rect x="1700" y="700" width="280" height="330" fill="#6b3a12" opacity=".3"/>',
    way: '<rect x="2262" y="360" width="190" height="260" fill="url(#crust)"/><rect x="2262" y="360" width="190" height="260" fill="#6b3a12" opacity=".3"/>',
    body: (d) => `<path d="${d}" fill="url(#crust)"/>`,
    roof: (f, a, b) => {
      let g = `<path d="${strip(f, a, b, 0, 66)}" fill="url(#crust)"/>${snowOn((x) => f(x) + 58, a, b, 12, { every: 270, long: 40 })}${icing(line(f, a, b, 2), 9)}`;
      let scallops = '';
      for (let x = a + 14; x < b - 50; x += 64) scallops += `M${n1(x)} ${n1(f(x) + 24)}Q${n1(x + 32)} ${n1(f(x + 32) + 58)} ${n1(x + 64)} ${n1(f(x + 64) + 24)}`;
      return g + icing(scallops, 5);
    },
    after: () => `<rect x="1692" y="800" width="28" height="222" fill="url(#biscuit)"/><rect x="2258" y="372" width="22" height="230" fill="url(#biscuit)"/>${deck('url(#biscuit)', '#8a5420')}`
      + icing('M1696 806V1016M1716 832V1016M2276 398V560M1894 1012V774L2006 650H3336Q3348 650 3348 662V1012M2364 598V410L2526 242H3164L3326 410V598', 5),
    chimney: () => pic(PIC.k03_candycane_01, 2560, 4, 0.72),
    cave: () => pic(PIC.k03_candycane_01, 2388, 1106, 1.05) + pic(PIC.k03_candycane_01, 2945, 1106, 1.05),
  },
};
/** Piped icing: their white, with its thin shadow. */
const icing = (d, w = 6, shade = 1) => `<path d="${d}" transform="translate(1.5 2.5)" fill="none" stroke="#7a4715" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${0.35 * shade}"/><path d="${d}" fill="none" stroke="#eef4f8" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Snow lying on an edge, `deep` thick, dripping below it. */
function snowOn(f, a, b, deep, { every = 210, long = 44 } = {}) {
  const top = along(f, a, b).map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L');
  const lower = [];
  for (let x = b; x > a; x -= 12) lower.push([x, f(x) + deep + 5 * Math.sin(x / 37)]);
  // A drip every so often, as their cabin's roof has: widening into the snow, thin, round at the end.
  let hang = '';
  for (let x = a + every / 2, i = 0; x < b - 40; x += every * (0.8 + 0.35 * (i % 2)), i += 1) {
    const [y, l] = [f(x) + deep - 4, long * [1, 0.55, 0.8][i % 3]];
    hang += `M${n1(x - 22)} ${n1(f(x - 22) + deep)}Q${n1(x - 7)} ${n1(y + 6)} ${n1(x - 6)} ${n1(y + l * 0.5)}V${n1(y + l)}a6 6 0 0 0 12 0V${n1(y + l * 0.5)}Q${n1(x + 7)} ${n1(y + 6)} ${n1(x + 22)} ${n1(f(x + 22) + deep)}Z`;
  }
  const under = `M${top}L${n1(b + 6)} ${n1(f(b) + deep * 0.6)}L${n1(b)} ${n1(f(b) + deep)}L${lower.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}L${n1(a - 6)} ${n1(f(a) + deep * 0.6)}Z${hang}`;
  return `<path d="${under}" transform="translate(0 5)" fill="#a7cbdc"/>${paper(under, '#edf4f9')}`;
}
/** The balcony you stand on, over the porch. */
const deck = (fill, dark) => `<rect x="1996" y="562" width="284" height="30" fill="${fill}"/><rect x="1996" y="586" width="284" height="8" fill="${dark}" opacity=".5"/>${paper('M1994 560C2060 554 2200 556 2282 560V570C2200 566 2080 574 1994 569Z', '#edf4f9')}`;
/** Their cabin's chimney, its top left at (x, y). */
const stack = (x = 2505, y = 0) => `<g transform="translate(${x} ${y})"><clipPath id="stack"><path d="M0 30L92 -4L150 28L148 62L128 58L106 111L98 116L66 136L39 141L30 128L47 96L41 68L33 54L22 64L14 62Z"/></clipPath><g clip-path="url(#stack)">${pic(PIC.chimney, 0, 0)}</g></g>`;

function builtHouse(look) {
  const L = LOOKS[look];
  const defs = [...patterns(), DEEP];
  const rooms = { ...BUILT, cave: roomPath(ROOMS.cave) };
  for (const [id, d] of Object.entries(rooms)) defs.push(`<clipPath id="in-${id}"><path d="${d}"/></clipPath>`);
  const main = MAIN(L.bend);
  const inRoom = (id, body) => `<g clip-path="url(#in-${id})">${body}</g>`;
  const hole = ({ x, y }) => `<ellipse cx="${x}" cy="${y}" rx="${HOLE.rx + 5}" ry="${HOLE.ry + 4}" fill="#5a3310"/><ellipse cx="${x}" cy="${y}" rx="${HOLE.rx}" ry="${HOLE.ry}" fill="#1f4d69"/>`;
  const floor = (l, r, foot, b) => {
    const at = `x="${l - 20}" width="${r - l + 40}"`;
    let g = `<rect ${at} y="${foot}" height="${b - foot + 10}" fill="url(#${L.floor})"/>`;
    if (L.floor === 'board') g += [foot + 15, foot + 36].map((y) => `<rect ${at} y="${y}" height="2.5" fill="#8a5a24" opacity=".55"/>`).join('');
    else g += `<rect ${at} y="${foot}" height="${b - foot + 10}" fill="#fff3d8" opacity=".28"/>`;
    return `${g}<rect ${at} y="${foot}" height="7" fill="#6b3f14" opacity=".35"/>`;
  };
  defs.push(`<mask id="abovecave" maskUnits="userSpaceOnUse" x="3100" y="1000" width="200" height="140"><rect x="3100" y="1000" width="200" height="140" fill="#fff"/><path d="${rooms.cave}" fill="#000"/></mask>`);
  const out = [];
  out.push(inRoom('porch', L.porch + floor(1690, 1980, 950, 1018)), inRoom('way', L.way + floor(2262, 2440, 537, 602)));
  // Under the loft's boards the way up is cut through the house's own wood or biscuit; under the great room's, through the snow.
  out.push(`<path d="${shaft(HOLES[0])}" fill="${L.dark}"/>`, paper(shaft(HOLES[1]), '#6aa9c6'));
  out.push(inRoom('great', L.great() + floor(1890, 3352, 950, 1018) + hole(HOLES[1])));
  out.push(inRoom('loft', L.loft() + floor(2360, 3330, 537, 602) + hole(HOLES[0])));
  {
    const r = ROOMS.cave;
    let g = paper(rect(r.l - 20, r.t - 30, r.r - r.l + 40, r.b - r.t + 40), '#8fbfd6');
    for (const [x, w] of [[2210, 70], [2330, 34], [2480, 96], [2640, 40], [2800, 80], [2960, 36], [3060, 100], [3230, 44]]) g += paper(`M${x} ${r.t - 40}h${w}l190 ${r.b - r.t + 60}h${-w}Z`, '#b4d6e5', 'opacity=".8"');
    g += L.cave();
    g += pic(PIC.k03_iceland_01, 2530, 1052, 0.52) + pic(PIC.k03_iceland_03, 2800, 1052, 0.62);
    g += paper(`M${r.l - 20} ${r.foot + 4}C2500 ${r.foot - 8} 2700 ${r.foot + 6} 2900 ${r.foot - 2}C3080 ${r.foot - 8} 3200 ${r.foot + 4} ${r.r + 20} ${r.foot - 2}V${r.b + 10}H${r.l - 20}Z`, '#dcebf3');
    out.push(inRoom('cave', g));
  }
  // The house and its snow, cut open where the rooms are; a little of its shade falls into every one.
  const body = `M1700 1022V800L2014 580H2264V${n1(main(2264) + 40)}L${along(main, 2264, 3376).map(([x, y]) => `${n1(x)} ${n1(y + 40)}`).join('L')}V1022Z`;
  const open = [...Object.values(rooms), ...HOLES.map(shaft)];
  defs.push(`<mask id="solid" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><path d="${FIELD}" fill="#fff"/><path d="${body}" fill="#fff"/>${open.map((d) => `<path d="${d}" fill="#000"/>`).join('')}</mask><clipPath id="in-any">${open.map((d) => `<path d="${d}"/>`).join('')}</clipPath>`);
  out.push(`<g clip-path="url(#in-any)"><g filter="url(#soft)" transform="translate(4 9)"><g mask="url(#solid)"><rect width="${W}" height="${H}" fill="#3a2010" opacity=".5"/></g></g></g>`);
  const stripes = [];
  for (let x = -260; x < W; x += between(190, 420)) {
    const w = between(26, 110);
    stripes.push(`<path d="M${n1(x)} 1000h${n1(w)}l250 420h${n1(-w)}Z"/>`);
  }
  const field = ['fill="url(#snow)"', 'fill="#e9f1f7" style="mix-blend-mode:multiply"', 'fill="url(#deep)" style="mix-blend-mode:multiply"'].map((how) => `<path d="${FIELD}" ${how}/>`).join('');
  out.push(`<g mask="url(#solid)"><g style="isolation:isolate">${field}<g fill="url(#gleam)">${stripes.join('')}</g>${L.body(body)}</g></g>`);
  out.push(L.after());
  // Blown snow along the foot of the house, so it stands in the field and not on it.
  out.push(paper('M1640 1026C1700 1004 1790 1014 1900 1016C2300 1010 2700 1020 3100 1012C3240 1010 3340 1008 3440 1026C3200 1040 1900 1042 1640 1026Z', '#e6f0f6'), `<g mask="url(#abovecave)">${paper(shaft(HOLES[1]), '#6aa9c6')}</g>`);
  out.push(L.roof(LEAN, 1650, 2010));
  out.unshift(L.chimney());
  out.push(L.roof(main, RIDGE.x - RIDGE.half + 30, RIDGE.x + RIDGE.half - 30));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="isolation:isolate"><defs>${defs.join('')}</defs>${out.join('')}</svg>`;
}

/** The gingerbread house's own front door, off its picture. */
const biscuitDoor = () => `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="250" viewBox="0 0 150 250"><defs>${patterns().join('')}</defs>`
  + '<path d="M6 249L8 96C14 -10 134 -10 142 104L144 249Z" fill="url(#crust)"/>'
  + `${paper('M20 249L20 104C24 10 122 10 130 110L130 249Z', '#edf4f9')}<circle cx="106" cy="146" r="14" fill="#5f9424"/><circle cx="105" cy="144" r="14" fill="#a5cf3c"/><circle cx="100" cy="139" r="4" fill="#fff" opacity=".85"/>${icing('M11 246L13 98C20 -2 130 -2 137 104L139 246', 5)}</svg>`;

/** The front door: the cabin's own boards, arch and crossbar, a lie of snow on its head. */
function door() {
  const id = 'boardUp';
  const t = TEX[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="250" viewBox="0 0 150 250"><defs><pattern id="b" width="${t.w}" height="${t.h}" patternUnits="userSpaceOnUse"><image href="${t.href}" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/></pattern><pattern id="s" width="${TEX.snow.w}" height="${TEX.snow.h}" patternUnits="userSpaceOnUse"><image href="${TEX.snow.href}" width="${TEX.snow.w}" height="${TEX.snow.h}"/></pattern></defs>`
    + '<path d="M12 249L10 112C10 -8 140 -8 140 112L138 249Z" fill="url(#b)"/><path d="M12 249L10 112C10 -8 140 -8 140 112L138 249Z" fill="#7a3f12" opacity=".55"/>'
    + '<path d="M20 249L18 114C18 6 130 6 130 114L128 249Z" fill="url(#b)"/><path d="M20 249L18 114C18 6 130 6 130 114L128 249Z" fill="#ffd27a" opacity=".22"/>'
    + '<path d="M33 249L31 118C31 26 119 26 119 118L117 249Z" fill="#8a5420"/><path d="M38 249L36 122C36 36 119 32 119 120L117 249Z" fill="url(#b)"/><path d="M38 249L36 122C36 36 119 32 119 120L117 249Z" fill="#d9b04c" opacity=".5"/>'
    + '<path d="M34 146L119 148V170L34 168Z" fill="url(#b)"/><path d="M34 168L119 170V174L34 172Z" fill="#8a5420" opacity=".8"/><circle cx="104" cy="136" r="5" fill="#8fb63a"/>'
    + '<path d="M4 92C10 10 60 -2 78 2C112 4 142 30 146 92C147 104 139 106 137 96C134 84 128 84 126 92C125 100 117 100 117 90C112 50 96 24 74 24C54 24 38 44 32 78C30 90 24 90 23 82C22 76 18 78 17 98C16 110 4 108 4 92Z" fill="url(#s)"/></svg>';
}

/**
 * A ladder of two candy canes, their crooks turned out over the floor it comes up through, with sticks of candy for rungs, 39 px
 * apart as on the wooden one it replaces (js/snow-homes.js CANDY_LADDERS).
 */
function candyLadder(h) {
  const [W0, rail, top] = [CANDY_LADDER_W, 12, 24];
  const mid = W0 / 2;
  const defs = ['candyRed', 'candyWhite'].map((id) => `<pattern id="${id}" width="${TEX[id].w}" height="${TEX[id].h}" patternUnits="userSpaceOnUse"><image href="${TEX[id].href}" width="${TEX[id].w}" height="${TEX[id].h}"/></pattern>`);
  const pole = (x, out) => {
    const crook = `M${x} ${top + 8}V${top - 2}C${x} ${top - 24} ${x + out * 26} ${top - 24} ${x + out * 24} ${top - 3}`;
    let bands = '';
    for (let y = top - 6; y < h + 20; y += 27) bands += `M${x - 7} ${y + 8}Q${x + 1} ${y + 7} ${x + 7} ${y}V${y + 13}Q${x + 1} ${y + 20} ${x - 7} ${y + 21}Z`;
    defs.push(`<clipPath id="rail${out}"><path d="M${x - rail / 2} ${top + 5}H${x + rail / 2}V${h - 5}Q${x} ${h + 2} ${x - rail / 2} ${h - 5}Z"/></clipPath>`);
    return `<path d="${crook}M${x} ${top}V${h - 5}" transform="translate(2 3)" fill="none" stroke="#5a2c0c" stroke-width="${rail}" stroke-linecap="round" opacity=".28"/>`
      + `<path d="${crook}" fill="none" stroke="url(#candyWhite)" stroke-width="${rail}" stroke-linecap="round"/><path d="${crook}" fill="none" stroke="url(#candyRed)" stroke-width="${rail}" stroke-dasharray="12 11" stroke-dashoffset="-9"/>`
      + `<g clip-path="url(#rail${out})"><rect x="${x - 7}" y="${top}" width="14" height="${h}" fill="url(#candyWhite)"/><path d="${bands}" fill="url(#candyRed)"/></g>`;
  };
  let rungs = '';
  for (let y = h - 29; y > top + 14; y -= 39) {
    let marks = '';
    for (let x = mid - 19; x < mid + 14; x += 12) marks += `M${x} ${y + 4}L${x + 3} ${y - 4}H${x + 9}L${x + 6} ${y + 4}Z`;
    rungs += `<rect x="${mid - 21}" y="${y - 1}" width="44" height="8" fill="#5a2c0c" opacity=".28"/><rect x="${mid - 22}" y="${y - 4}" width="44" height="8" fill="url(#candyWhite)"/><path d="${marks}" fill="url(#candyRed)"/>`;
  }
  const joints = [];
  for (let y = h - 29; y > top + 14; y -= 39) for (const x of [mid - 23, mid + 23]) joints.push(`M${x - 5} ${y - 1}q5 -7 10 0q3 6 -5 7q-8 -1 -5 -7`);
  const body = `${rungs}${pole(mid - 23, -1)}${pole(mid + 23, 1)}<path d="${joints.join('')}" transform="translate(1 1.5)" fill="#7a4715" opacity=".3"/><path d="${joints.join('')}" fill="#f4f8fa"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W0}" height="${h}" viewBox="0 0 ${W0} ${h}"><defs>${defs.join('')}</defs>${body}</svg>`;
}

/** The chimney by itself, before whoever climbs down it (js/snow-chimney.js): its front, cut out round the back of its opening. */
const chimneyFront = () => `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="120" viewBox="0 0 150 120"><defs><mask id="cut" maskUnits="userSpaceOnUse" x="0" y="-10" width="150" height="130"><rect y="-10" width="150" height="130" fill="#fff"/><path d="M64 -10H120V9A28 7 0 0 1 64 9Z" fill="#000"/></mask></defs><g mask="url(#cut)">${stack(0, 0)}</g></svg>`;

/** Every house's pictures, and where they are kept: the snow rooms at the top of art/, the other two in a folder of their own. */
const HOUSES = {
  snow: { dir: '', shell: snowHouse, door },
  castle: { dir: 'castle', shell: () => snowHouse(true), h: SNOW_CASTLE_STRIPS.h, strips: SNOW_CASTLE_STRIPS.of }, // the rest of it is the igloo's
  chimney: { dir: '', pieces: () => [['chimney', chimneyFront(), 150, 120]], strips: [] },
  cabin: { dir: 'cabin', shell: () => builtHouse('cabin'), door },
  ginger: { dir: 'ginger', shell: () => builtHouse('ginger'), door: biscuitDoor, pieces: () => CANDY_LADDERS.map(({ name, h }) => [`ladder_${name}`, candyLadder(h), CANDY_LADDER_W, h]) },
};
const only = process.argv.find((a) => a.startsWith('--look='))?.slice(7);
const save = promisify(execFile);
const saves = [];
const chrome = await openBrowser({ label: 'snow home art', waitMs: 20 * 60_000 });
try {
  const page = await (await chrome.browser.newContext({ deviceScaleFactor: 2, viewport: { width: STRIP, height: H } })).newPage();
  for (const [look, house] of Object.entries(HOUSES)) {
    if (only && only !== look) continue;
    seed = 7;
    const to = join(here, '..', '..', 'public', 'assets', 'home-interiors', 'snow-home', house.dir);
    mkdirSync(to, { recursive: true });
    for (const [name, svg, w, h] of [...(house.shell ? [['shell', house.shell(), W, house.h || H]] : []), ...(house.door ? [['door', house.door(), 150, 250]] : []), ...(house.pieces?.() || [])]) {
      await page.setContent(`<body style="margin:0;background:transparent">${svg}`);
      for (let i = 0; i * STRIP < w; i += 1) {
        if (name === 'shell' && house.strips && !house.strips.includes(i + 1)) continue;
        const file = join(tmp, `${look}-${name}-${i}.png`);
        await page.setViewportSize({ width: Math.min(STRIP, w - i * STRIP), height: h });
        await page.evaluate((x) => { document.querySelector('svg').style.marginLeft = `${-x}px`; }, i * STRIP);
        await page.screenshot({ path: file, omitBackground: true });
        saves.push(save('magick', [file, '-quality', '88', '-define', 'webp:alpha-quality=95', join(to, `snow_home_${name}${w > STRIP ? `_${i + 1}` : ''}.webp`)]));
      }
    }
    // The boards in front of a hole, cut from the picture itself: you climb down behind them.
    for (const { id, x, y, b } of house.strips ? [] : HOLES) {
      const at = Math.floor(x / STRIP);
      const [w, h] = [HOLE.side * 4, (b - y) * 2];
      const cutOut = `ellipse ${w / 2},0 ${HOLE.rx * 2},${HOLE.ry * 2} 0,360`;
      saves.push(save('magick', [join(tmp, `${look}-shell-${at}.png`), '-crop', `${w}x${h}+${(x - HOLE.side - at * STRIP) * 2}+${y * 2}`, '+repage', '(', '-size', `${w}x${h}`, 'xc:white', '-fill', 'black', '-draw', cutOut, ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-quality', '90', join(to, `snow_home_lip_${id}.webp`)]));
    }
  }
} finally {
  await chrome.close?.();
}
await Promise.all(saves);
console.log('drawn');
