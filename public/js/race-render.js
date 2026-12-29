/**
 * Pixi drawing for the reconstructed race courses (js/race-courses.js).
 *
 * Everything here is clean vector work or recovered CC0 decos from
 * assets/decos/groddle (and tools/room-art pieces a decor entry names by
 * `src`); nothing is traced from the reference recordings.
 * renderRaceCourse returns the scene background container that
 * engine.enterScene installs as the street layer: worldH for the camera and
 * updateParallax(camX, camY) for the far layers.
 */

import { measuredView } from './measured-room.js?v=1c107c8c';
import { animInfo, clockFrame } from './deco-anim.js?v=add08906';
import { textureFromUrl } from './textures.js?v=fd83a729';
import { playSheetOverlay } from './overlay-art.js?v=8e144d04';
import { anchorBottomCentre } from './sprite-feet.js?v=c6e48011';
import { WORLD_FONT_FAMILY } from './world-text.js?v=965e337a';

const DECO_DIR = 'assets/decos/groddle/';

/** Loading-screen colours per theme (top, bottom). */
export const RACE_THEME_LOADING = Object.freeze({
  space: ['#05050a', '#26263a'],
  crystal: ['#d8dbe0', '#f5f6f8'],
  amazing: ['#4a3626', '#7fd3f2'],
  warp: ['#21123d', '#8e1fc0'],
  star: ['#120a24', '#7d2ec2'],
  canyon: ['#5fb7c9', '#e8d79a'],
  lava: ['#170606', '#7a1410'],
  forest: ['#2b2d31', '#3d6a24'],
});

export function raceLoadingColors(course) {
  if (course?.layout) return course.layout.sky.map((c) => `#${c}`);
  return RACE_THEME_LOADING[course?.theme] || ['#14141c', '#2a2433'];
}

function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Vertical gradient sprite from [[0..1, '#rrggbb'], ...] stops. */
export function gradientSprite(PIXI, stops, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const sprite = new PIXI.Sprite(PIXI.Texture.from(canvas));
  sprite.width = width;
  sprite.height = height;
  return sprite;
}

function parallaxLayer(factor) {
  return { factor };
}

/* ------------------------------------------------------------------ */
/* Platform styles                                                     */
/* ------------------------------------------------------------------ */

function drawGlass(g, p) {
  const { x1, x2, y1 } = p;
  const y = y1;
  g.rect(x1, y + 4, x2 - x1, 24).fill(0x9aa3ad);
  g.rect(x1, y + 2, x2 - x1, 18).fill(0xc9d0d8);
  g.rect(x1 - 2, y - 5, x2 - x1 + 4, 8).fill({ color: 0xffffff, alpha: 0.96 });
  g.moveTo(x1, y + 28).lineTo(x2, y + 28).stroke({ width: 1, color: 0x7d8791, alpha: 0.9 });
  for (let x = x1 + 150; x < x2 - 40; x += 170) {
    g.moveTo(x, y + 3).lineTo(x, y + 28).stroke({ width: 1, color: 0xa7b0ba, alpha: 0.9 });
  }
  for (let x = x1 + 40; x < x2 - 60; x += 210) {
    g.poly([x, y + 4, x + 26, y + 4, x + 12, y + 20, x - 14, y + 20]).fill({ color: 0xffffff, alpha: 0.35 });
  }
}

function drawSlab(g, p) {
  const { x1, x2, y1: y } = p;
  g.poly([x1, y, x2, y, x2 - 10, y + 16, x1 + 10, y + 16]).fill(0x8e98a3);
  g.poly([x1 + 12, y - 12, x2 - 12, y - 12, x2, y, x1, y]).fill(0xf4f6f8);
  g.moveTo(x1 + 12, y - 12).lineTo(x2 - 12, y - 12).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
  g.poly([x1 + 40, y - 10, x1 + 70, y - 10, x1 + 58, y - 2, x1 + 28, y - 2]).fill({ color: 0xffffff, alpha: 0.5 });
}

function drawGlassStairs(g, p) {
  const steps = Math.max(3, Math.round(Math.abs(p.x2 - p.x1) / 24));
  const w = (p.x2 - p.x1) / steps;
  const bottom = Math.max(p.y1, p.y2) + 26;
  for (let i = 0; i < steps; i += 1) {
    const sx = p.x1 + i * w;
    const t = (i + 0.5) / steps;
    const sy = p.y1 + (p.y2 - p.y1) * t;
    g.rect(sx, sy, w + 0.5, bottom - sy).fill(0xc5ccd4);
    g.rect(sx, sy - 3, w + 0.5, 5).fill({ color: 0xffffff, alpha: 0.95 });
    g.moveTo(sx, sy + 2).lineTo(sx, bottom).stroke({ width: 1, color: 0x8f99a4, alpha: 0.7 });
  }
}

function drawCube(g, p) {
  const depth = p.depth || 110;
  const cell = 104;
  const w = p.x2 - p.x1;
  const cols = Math.max(1, Math.round(w / cell));
  const cw = w / cols;
  const rows = Math.max(1, Math.round(depth / cell));
  const ch = depth / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = p.x1 + c * cw;
      const y = p.y1 + r * ch;
      g.rect(x, y, cw, ch).fill({ color: 0xe6f6ff, alpha: 0.26 }).stroke({ width: 2, color: 0xffffff, alpha: 0.85 });
      g.moveTo(x + 8, y + ch - 8).lineTo(x + cw - 8, y + 8);
      g.stroke({ width: 1, color: 0xffffff, alpha: 0.35 }).rect(x + cw * 0.62, y + 3, cw * 0.32, ch - 6).fill({ color: 0x9ecbe6, alpha: 0.22 });
    }
  }
  g.rect(p.x1 - 2, p.y1 - 4, w + 4, 6).fill({ color: 0xffffff, alpha: 0.95 });
}

/* Shared helpers for the earthy themes. */

function floorBottom(p, ctx) {
  const floorY = ctx.course.floor?.y ?? ctx.course.height;
  return Math.max(p.y1, p.y2) + (p.depth || Math.max(60, floorY - Math.max(p.y1, p.y2) + 40));
}

function jaggedBottom(x1, x2, y, rand, depth = 18, step = 26) {
  const pts = [];
  for (let x = x2; x >= x1; x -= step) pts.push(x, y + rand() * depth);
  pts.push(x1, y);
  return pts;
}

function drawRockMass(g, p, ctx, palette, opts = {}) {
  const rand = seeded(hashString(p.id));
  const bottom = opts.bottom ?? floorBottom(p, ctx);
  const inset = opts.inset ?? 0;
  const pts = [p.x1, p.y1, p.x2, p.y2, p.x2 - inset, bottom];
  pts.push(...jaggedBottom(p.x1 + inset, p.x2 - inset, bottom, rand, opts.jag ?? 0).slice(2));
  g.poly(pts).fill(palette.body);
  // Strata and boulder shading.
  const h = bottom - Math.min(p.y1, p.y2);
  for (let i = 0; i < Math.min(14, Math.floor(h / 70)); i += 1) {
    const t = (i + 1) / (Math.floor(h / 70) + 1);
    const y = Math.min(p.y1, p.y2) + h * t;
    g.moveTo(p.x1 + inset * t + 8, y).lineTo(p.x2 - inset * t - 8, y + (rand() - 0.5) * 10).stroke({ width: 3, color: palette.line, alpha: 0.35 });
  }
  for (let i = 0; i < Math.max(2, Math.floor((p.x2 - p.x1) / 90)); i += 1) {
    const bx = p.x1 + 20 + rand() * (p.x2 - p.x1 - 40);
    const by = Math.min(p.y1, p.y2) + 30 + rand() * Math.min(160, h - 40);
    g.ellipse(bx, by, 14 + rand() * 22, 8 + rand() * 12).fill({ color: palette.shade, alpha: 0.45 });
  }
  // Lit top lip.
  g.poly([p.x1 - 4, p.y1 - 4, p.x2 + 4, p.y2 - 4, p.x2 + 2, p.y2 + 9, p.x1 - 2, p.y1 + 9]).fill(palette.top);
  if (palette.grass) {
    g.poly([p.x1 - 4, p.y1 - 5, p.x2 + 4, p.y2 - 5, p.x2 + 2, p.y2 + 3, p.x1 - 2, p.y1 + 3]).fill(palette.grass);
    for (let x = p.x1 + 6; x < p.x2 - 6; x += 18 + rand() * 20) {
      const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1 || 1)) * (p.y2 - p.y1);
      g.poly([x - 4, y - 2, x, y - 10 - rand() * 6, x + 4, y - 2]).fill(palette.grassDark);
    }
  }
}

const ROCK = { body: 0x7b5a3e, line: 0x4c3524, shade: 0x5b412c, top: 0xb0906a };
const LAVA_ROCK = { body: 0x5e3b2a, line: 0x2e1a12, shade: 0x3c2418, top: 0x9c6b4c };
const MESA = { body: 0xa2683f, line: 0x6d4026, shade: 0x8a5634, top: 0xd39b67 };
const DIRT = { body: 0x6f5134, line: 0x4a3420, shade: 0x5a4029, top: 0x8e6c47, grass: 0x6f9a3a, grassDark: 0x4f7a26 };
const HILL = { body: 0x8ee000, line: 0x6fb800, shade: 0x7ccc00, top: 0x2f6b00, grass: 0xa6f21a, grassDark: 0x5fa800 };

function drawRockLedge(g, p, ctx) {
  const vertical = ctx.course.floor?.kind === 'ground';
  drawRockMass(g, p, ctx, ctx.course.theme === 'lava' ? LAVA_ROCK : ROCK, vertical ? { bottom: Math.max(p.y1, p.y2) + 54, jag: 22, inset: 10 } : {});
}

function drawPillar(g, p, ctx) {
  const rand = seeded(hashString(p.id));
  const bottom = floorBottom(p, ctx);
  const w = p.x2 - p.x1;
  const mid = (p.x1 + p.x2) / 2;
  const neck = w * 0.32;
  g.poly([
    p.x1 + 6, p.y1 + 14, p.x2 - 6, p.y2 + 14, mid + neck + 6, p.y1 + 70, mid + neck - 2, bottom - 30, mid + neck + 18, bottom,
    mid - neck - 18, bottom, mid - neck + 2, bottom - 30, mid - neck - 6, p.y1 + 70,
  ]).fill(LAVA_ROCK.body);
  g.poly([mid + 4, p.y1 + 20, mid + neck + 4, p.y1 + 70, mid + neck, bottom, mid + 6, bottom]).fill({ color: LAVA_ROCK.shade, alpha: 0.55 });
  for (let y = p.y1 + 90; y < bottom - 20; y += 60 + rand() * 30) {
    g.moveTo(mid - neck + 4, y).lineTo(mid + neck - 4, y + (rand() - 0.5) * 8).stroke({ width: 2, color: LAVA_ROCK.line, alpha: 0.5 });
  }
  g.ellipse(mid, p.y1 + 8, w / 2 + 8, 14).fill(0x7d5038);
  g.ellipse(mid, p.y1 + 1, w / 2 + 4, 8).fill(LAVA_ROCK.top);
  g.ellipse(mid, bottom - 6, neck + 30, 10).fill({ color: 0xff6a2a, alpha: 0.35 });
}

function drawMesa(g, p, ctx) {
  drawRockMass(g, p, ctx, MESA, { inset: -26 });
  const rand = seeded(hashString(`${p.id}:streaks`));
  const bottom = floorBottom(p, ctx);
  for (let x = p.x1 + 24; x < p.x2 - 16; x += 34 + rand() * 40) {
    g.moveTo(x, Math.min(p.y1, p.y2) + 16).lineTo(x + (rand() - 0.5) * 20, bottom - 30).stroke({ width: 2, color: 0x8a5634, alpha: 0.5 });
  }
}

function drawDirt(g, p, ctx) {
  drawRockMass(g, p, ctx, DIRT);
}

function drawDirtRock(g, p, ctx) {
  drawRockMass(g, p, ctx, { ...MESA, body: 0x8c6a4a, top: 0xb89770 });
}

function drawCave(g, p, ctx) {
  drawRockMass(g, p, ctx, MESA);
  const rand = seeded(hashString(`${p.id}:roof`));
  const roof = Math.min(p.y1, p.y2) - (p.ceiling || 200);
  const pts = [p.x1 - 60, roof - 1600, p.x2 + 60, roof - 1600];
  for (let x = p.x2 + 60; x >= p.x1 - 60; x -= 40) pts.push(x, roof + rand() * 26 - (x < p.x1 || x > p.x2 ? 60 : 0));
  g.poly(pts).fill(0x8d5a36);
  g.rect(p.x1 - 60, roof - 1600, 40, 1600).rect(p.x2 + 20, roof - 1600, 40, 1600).fill({ color: 0x7a4c2d, alpha: 0.5 });
  for (let x = p.x1 + 30; x < p.x2 - 30; x += 70 + rand() * 50) {
    g.poly([x - 12, roof + 4, x + 12, roof + 4, x, roof + 34 + rand() * 30]).fill(0x7a4c2d);
  }
}

function drawSpire(g, p, ctx) {
  const bottom = floorBottom(p, ctx);
  const mid = (p.x1 + p.x2) / 2;
  const w = p.x2 - p.x1;
  g.poly([p.x1 - 4, p.y1, p.x2 + 4, p.y2, mid + w * 0.9, bottom, mid - w * 0.9, bottom]).fill(0x8a6a4c);
  g.poly([mid + 4, p.y1 + 10, p.x2 + 4, p.y2, mid + w * 0.9, bottom, mid + 10, bottom]).fill({ color: 0x6e5139, alpha: 0.6 });
  g.roundRect(p.x1 - 6, p.y1 - 5, w + 12, 14, 6).fill(0xb8946c);
}

function drawFloatRock(g, p, ctx) {
  const rand = seeded(hashString(p.id));
  const w = p.x2 - p.x1;
  const depth = Math.min(150, 50 + w * 0.45);
  const pts = [p.x1 - 6, p.y1 + 4, p.x2 + 6, p.y2 + 4];
  const n = Math.max(3, Math.round(w / 40));
  for (let i = n; i >= 0; i -= 1) {
    const x = p.x1 + (w * i) / n;
    const edge = i === 0 || i === n;
    pts.push(x, p.y1 + (edge ? 26 : 30 + rand() * depth * (1 - Math.abs(i / n - 0.5))));
  }
  const theme = ctx.course.theme;
  const body = theme === 'amazing' ? 0x8a6448 : 0x9b7150;
  g.poly(pts).fill(body);
  g.poly([p.x1 + w * 0.55, p.y1 + 10, p.x2 + 6, p.y2 + 4, p.x2 - w * 0.2, p.y1 + depth * 0.6]).fill({ color: 0x6a4a33, alpha: 0.5 });
  g.roundRect(p.x1 - 8, p.y1 - 6, w + 16, 14, 7).fill(theme === 'amazing' ? 0x7d9a45 : 0xc39a72);
}

function drawLog(g, p) {
  const angle = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
  const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
  const cx = (p.x1 + p.x2) / 2;
  const cy = (p.y1 + p.y2) / 2 + 13;
  const pts = [];
  for (const [lx, ly] of [[-len / 2 - 8, -14], [len / 2 + 8, -14], [len / 2 + 8, 14], [-len / 2 - 8, 14]]) {
    pts.push(cx + lx * Math.cos(angle) - ly * Math.sin(angle), cy + lx * Math.sin(angle) + ly * Math.cos(angle));
  }
  g.poly(pts).fill(0x5a3d22);
  g.moveTo(pts[0], pts[1] + 8).lineTo(pts[2], pts[3] + 8).stroke({ width: 2, color: 0x3c2614, alpha: 0.7 });
  g.ellipse(pts[2] - 2, (pts[3] + pts[5]) / 2, 7, 14).fill(0xa77d4e);
}

function drawHill(g, p, ctx) {
  // A rounded Arbito hill: flat-topped, shoulders curving out to the floor.
  const bottom = ctx.course.height + 200;
  const top = Math.min(p.y1, p.y2);
  const spread = Math.min(260, (bottom - top) * 0.35);
  g.moveTo(p.x1 - spread, bottom);
  g.bezierCurveTo(p.x1 - spread * 0.7, top + 40, p.x1 - 30, p.y1 - 4, p.x1 + 10, p.y1 - 4);
  g.lineTo(p.x2 - 10, p.y2 - 4);
  g.bezierCurveTo(p.x2 + 30, p.y2 - 4, p.x2 + spread * 0.7, top + 40, p.x2 + spread, bottom);
  g.closePath().fill(0x8ee000).stroke({ width: 5, color: 0x1d3a00, alpha: 0.95 });
  const rand = seeded(hashString(p.id));
  g.ellipse((p.x1 + p.x2) / 2, top + 120, (p.x2 - p.x1) * 0.35, 40).fill({ color: 0x7ccc00, alpha: 0.7 });
  for (let x = p.x1 + 20; x < p.x2 - 20; x += 40 + rand() * 60) {
    g.moveTo(x - 5, p.y1 + 2).lineTo(x - 2, p.y1 - 6).moveTo(x + 1, p.y1 + 2).lineTo(x + 4, p.y1 - 7).stroke({ width: 2, color: 0x1d3a00, alpha: 0.8 });
  }
}

function drawIsland(g, p, ctx) {
  const art = p.art || 'cloud_rock_1';
  const sprite = new ctx.PIXI.Sprite(textureFromUrl(`${DECO_DIR}${art}.png`));
  const w = p.x2 - p.x1;
  // cloud_rock_* tops sit ~11% down the sprite; scale the lilac top to the ledge.
  const nominal = { cloud_rock_1: 534, cloud_rock_2: 454, cloud_rock_3: 490, cloud_rock_4: 514 }[art] || 500;
  const scale = (w + 30) / (nominal * 0.94);
  sprite.anchor.set(0.5, 0.11);
  sprite.scale.set(scale);
  sprite.x = (p.x1 + p.x2) / 2;
  sprite.y = p.y1;
  ctx.under.addChild(sprite);
}

function drawRibbon(g, p) {
  const n = Math.max(6, Math.round((p.x2 - p.x1) / 24));
  for (let i = 0; i < n; i += 1) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const x0 = p.x1 + (p.x2 - p.x1) * t0;
    const x1 = p.x1 + (p.x2 - p.x1) * t1;
    const y0 = p.y1 + (p.y2 - p.y1) * t0;
    const y1 = p.y1 + (p.y2 - p.y1) * t1;
    const w0 = Math.sin(t0 * Math.PI * 3) * (p.wave || 16);
    const w1 = Math.sin(t1 * Math.PI * 3) * (p.wave || 16);
    for (let row = 0; row < 2; row += 1) {
      const top = row * 13;
      const color = (i + row) % 2 ? 0x2f8de4 : 0xffffff;
      g.poly([x0, y0 + top + w0 * row * 0.4, x1, y1 + top + w1 * row * 0.4, x1, y1 + top + 13 + w1 * (row + 1) * 0.4, x0, y0 + top + 13 + w0 * (row + 1) * 0.4]).fill(color);
    }
  }
  g.moveTo(p.x1, p.y1).lineTo(p.x2, p.y2).stroke({ width: 2, color: 0x1d4f8a, alpha: 0.8 });
}

function drawStoneSlab(g, p) {
  const { x1, x2, y1: y } = p;
  const w = x2 - x1;
  g.setStrokeStyle({ width: 3, color: 0x1a1a1a });
  g.poly([x1, y + 4, x2, y + 4, x2 - 6, y + 24, x1 + 6, y + 24]).fill(0xa9b7c4).stroke();
  g.poly([x1 + 8, y - 8, x2 - 4, y - 8, x2, y + 4, x1, y + 4]).fill(0xdde6ee).stroke();
  for (let x = x1 + 50; x < x2 - 30; x += 70) g.moveTo(x, y - 6).lineTo(x - 8, y + 2).lineTo(x - 2, y + 4);
  g.stroke({ width: 2, color: 0x1a1a1a, alpha: 0.75 });
  const rand = seeded(hashString(p.id));
  for (let i = 0; i < Math.max(1, Math.floor(w / 110)); i += 1) {
    const x = x1 + 20 + rand() * (w - 40);
    g.setStrokeStyle({ width: 2, color: 0x1d4a00 }).ellipse(x, y + 3, 16, 6).fill(0x58c51c).stroke();
    g.roundRect(x - 4, y + 3, 8, 16 + rand() * 18, 4).stroke();
  }
}

function drawColumn(g, p, ctx) {
  const sprite = new ctx.PIXI.Sprite(textureFromUrl(`${DECO_DIR}pillar_1.png`));
  const w = p.x2 - p.x1;
  sprite.anchor.set(0.5, 0.012);
  sprite.scale.set((w + 24) / 310);
  sprite.x = (p.x1 + p.x2) / 2;
  sprite.y = p.y1 - 4;
  ctx.under.addChild(sprite);
}

function drawPinkStairs(g, p) {
  const steps = Math.max(2, Math.round(Math.abs(p.x2 - p.x1) / 26));
  const w = (p.x2 - p.x1) / steps;
  for (let i = 0; i < steps; i += 1) {
    const sx = p.x1 + i * w;
    const sy = p.y1 + ((p.y2 - p.y1) * (i + 0.5)) / steps;
    g.rect(sx, sy, w + 0.5, 26).fill(0xff4f86).stroke({ width: 2, color: 0x1a1a1a });
    g.rect(sx + 1, sy + 14, w - 1, 11).fill(0xffa64a);
    g.circle(sx + w / 2, sy + 19, 3.2).fill(0x7fe04a);
  }
}

function drawRainbow(g, p) {
  const colors = [0xff4b4b, 0xff9d3b, 0xffe35b, 0x7fd44a, 0x4fb5ff];
  colors.forEach((color, i) => {
    g.poly([p.x1, p.y1 + i * 9, p.x2, p.y2 + i * 9, p.x2, p.y2 + i * 9 + 10, p.x1, p.y1 + i * 9 + 10]).fill(color);
  });
}

function drawGlassDeco(g, p) {
  const { x1, x2, y1: y } = p;
  g.poly([x1, y, x2, y, x2 - 10, y + 14, x1 + 10, y + 14]).fill({ color: 0x7f97ad, alpha: 0.85 });
  g.poly([x1 + 12, y - 12, x2 - 12, y - 12, x2, y, x1, y]).fill({ color: 0xeaf4fb, alpha: 0.95 });
  for (let x = x1 + 30; x < x2 - 40; x += 46) {
    g.poly([x, y - 11, x + 14, y - 11, x + 6, y - 1, x - 8, y - 1]).fill({ color: 0xa9cde6, alpha: 0.55 });
  }
  g.moveTo(x1 + 12, y - 12).lineTo(x2 - 12, y - 12).stroke({ width: 1, color: 0xffffff });
}

function drawWhiteBlock(g, p) {
  const { x1, x2, y1: y } = p;
  g.rect(x1, y, x2 - x1, 44).fill(0xd9dde2);
  g.poly([x1 + 10, y - 10, x2 - 10, y - 10, x2, y, x1, y]).fill(0xffffff);
  g.rect(x2 - 18, y, 18, 44).fill(0xc2c8cf);
}

function drawCloudTop(g, p) {
  const rand = seeded(hashString(p.id));
  const w = p.x2 - p.x1;
  for (let x = p.x1 - 20; x <= p.x2 + 20; x += 46) {
    g.circle(x, p.y1 + 30 + rand() * 18, 34 + rand() * 20).fill({ color: 0xffffff, alpha: 0.95 });
  }
  g.roundRect(p.x1 - 10, p.y1 - 8, w + 20, 40, 18).fill(0xffffff);
}

function drawSummit(g, p, ctx) {
  drawRockMass(g, p, ctx, { ...ROCK, grass: 0x7fae3e, grassDark: 0x5a8a2a }, { bottom: p.y1 + 220, jag: 70, inset: 60 });
}

/*
 * Grab 'Em Good: Groddle pine boughs and plank shelves drawn with the
 * recovered decos. Each entry: logical size, the walkable span of the art
 * (fractions of its width), the needle-top line (fraction of its height,
 * measured from the alpha), and which end the woody stub is on.
 */
const BOUGH_ART = {
  platform_branch_a01: { w: 520, h: 230, f0: 0.22, f1: 1, top: 0.34, stub: -1 },
  platform_branch_a02: { w: 664, h: 186, f0: 0.15, f1: 0.92, top: 0.04, stub: 1 },
  platform_branch_a03: { w: 300, h: 108, f0: 0.03, f1: 0.97, top: 0.12, stub: -1 },
  platform_branch_a04: { w: 730, h: 208, f0: 0.08, f1: 0.82, top: 0.06, stub: 1 },
};
const PLANK_ART = {
  platform_wood_board_1: { w: 532, h: 252, f0: 0.08, f1: 0.98, top: 0.12, stub: -1 },
  platform_wood_board_2: { w: 532, h: 220, f0: 0.08, f1: 0.98, top: 0.14, stub: -1 },
};

function pickArt(table, len, seed) {
  // The art whose walkable span needs the scale nearest 0.75, ties broken by the seed.
  let best = null;
  for (const [name, art] of Object.entries(table)) {
    const scale = len / ((art.f1 - art.f0) * art.w);
    const score = Math.abs(Math.log(scale / 0.75)) + ((hashString(`${seed}:${name}`) % 100) / 400);
    if (!best || score < best.score) best = { name, art, scale, score };
  }
  return best;
}

function placeSpanArt(ctx, p, table, sink = 4) {
  const len = p.x2 - p.x1;
  const { name, art, scale } = pickArt(table, len, p.id);
  // Point the stub at the trunk the ledge grows from (mirrored ledges sit on the other side).
  const trunk = p.trunk == null ? null : p.mirrored ? ctx.course.width - p.trunk : p.trunk;
  const towards = trunk == null ? (p.mirrored ? 1 : -1) : Math.sign(trunk - (p.x1 + p.x2) / 2) || -1;
  const flip = towards !== art.stub;
  const sprite = new ctx.PIXI.Sprite(textureFromUrl(`${DECO_DIR}${name}.png`));
  sprite.anchor.set(0, 0);
  const span0 = flip ? 1 - art.f1 : art.f0;
  const left = p.x1 - span0 * art.w * scale;
  sprite.scale.set(flip ? -scale : scale, scale);
  sprite.x = flip ? left + art.w * scale : left;
  sprite.y = p.y1 - art.top * art.h * scale - sink;
  ctx.under.addChild(sprite);
  return sprite;
}

function drawBough(g, p, ctx) {
  placeSpanArt(ctx, p, BOUGH_ART);
}

function drawPlank(g, p, ctx) {
  placeSpanArt(ctx, p, PLANK_ART, 0);
}

function drawCanopy(g, p, ctx) {
  // Two long boughs meeting over the middle, under a leafy crown.
  const mid = (p.x1 + p.x2) / 2;
  drawBough(g, { ...p, id: `${p.id}:l`, x2: mid + 20, trunk: p.x1 - 200, mirrored: false }, ctx);
  drawBough(g, { ...p, id: `${p.id}:r`, x1: mid - 20, trunk: p.x2 + 200, mirrored: false }, ctx);
}

const FOREST_DIRT = 0x6a4a2c;
const FOREST_GRASS = 0x7fbf2a;
const FOREST_GRASS_DARK = 0x4e8a1e;

function drawForestHill(g, p, ctx) {
  // The grassy dirt mound the racers start on: dirt down to the floor, a fat grass lip on top.
  const bottom = (ctx.course.floor?.y ?? ctx.course.height) + 60;
  g.poly([p.x1, p.y1, p.x2, p.y2, p.x2, bottom, p.x1, bottom]).fill(FOREST_DIRT);
  const rand = seeded(hashString(p.id));
  for (let i = 0; i < Math.max(2, Math.floor((p.x2 - p.x1) / 60)); i += 1) {
    const x = p.x1 + 20 + rand() * Math.max(1, p.x2 - p.x1 - 40);
    const y = Math.max(p.y1, p.y2) + 30 + rand() * 50;
    g.ellipse(x, y, 16 + rand() * 20, 6 + rand() * 6).fill({ color: 0x573b22, alpha: 0.6 });
  }
  g.poly([p.x1 - 6, p.y1 - 6, p.x2 + 6, p.y2 - 6, p.x2 + 6, p.y2 + 16, p.x1 - 6, p.y1 + 16]).fill(FOREST_GRASS);
  g.poly([p.x1 - 6, p.y1 + 10, p.x2 + 6, p.y2 + 10, p.x2 + 6, p.y2 + 18, p.x1 - 6, p.y1 + 18]).fill(FOREST_GRASS_DARK);
  for (let x = p.x1 + 8; x < p.x2 - 8; x += 22 + rand() * 26) {
    const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1 || 1)) * (p.y2 - p.y1);
    g.poly([x - 5, y - 4, x, y - 13 - rand() * 6, x + 5, y - 4]).fill(FOREST_GRASS);
  }
}

function drawMovingCyan(g, p, ctx) {
  // W264: animated glowing cyan frosted-glass platform (Crystal Climb_zoi.png).
  const spr = new ctx.PIXI.Graphics();
  const w = p.x2 - p.x1;
  spr.poly([0, 0, w, 0, w - 10, 16, 10, 16]).fill({ color: 0x3dc6e8, alpha: 0.86 });
  spr.poly([12, -12, w - 12, -12, w, 0, 0, 0]).fill({ color: 0xbef5ff, alpha: 0.98 });
  spr.moveTo(12, -12).lineTo(w - 12, -12).stroke({ width: 2, color: 0xffffff });
  spr.x = p.x1;
  spr.y = p.y1;
  ctx.under.addChild(spr);
  ctx.movingSprites ||= [];
  ctx.movingSprites.push({
    platform: p,
    sprite: spr,
    baseX1: p.x1,
    baseX2: p.x2,
    baseY1: p.y1,
    baseY2: p.y2,
  });
}

function drawGroundFloor(g, p, ctx) {
  const theme = ctx.course.theme;
  if (theme === 'forest') {
    g.rect(p.x1 - 200, p.y1, p.x2 - p.x1 + 400, ctx.course.height - p.y1 + 300).fill(0x3c2a1a);
    g.rect(p.x1 - 200, p.y1 - 8, p.x2 - p.x1 + 400, 26).fill(FOREST_GRASS_DARK);
    g.rect(p.x1 - 200, p.y1 - 8, p.x2 - p.x1 + 400, 12).fill(0x64a325);
  } else if (theme === 'crystal') {
    g.rect(p.x1, p.y1, p.x2 - p.x1, ctx.course.height - p.y1 + 200).fill(0xf1f3f6);
    g.rect(p.x1, p.y1 - 6, p.x2 - p.x1, 8).fill(0xffffff);
  } else if (theme === 'space') {
    drawGlass(g, p);
  } else if (theme === 'star' || theme === 'warp') {
    drawRockMass(g, p, ctx, HILL, { bottom: ctx.course.height + 200 });
  } else if (theme === 'canyon') {
    drawRockMass(g, p, ctx, MESA, { bottom: ctx.course.height + 200 });
  } else {
    drawRockMass(g, p, ctx, { ...ROCK, body: 0x5e4330, top: 0x8b6a4c }, { bottom: ctx.course.height + 200 });
  }
}

function drawLavaFloor(g, p, ctx) {
  const top = p.y1 - 14;
  const bottom = ctx.course.height + 300;
  g.rect(p.x1 - 200, top, p.x2 - p.x1 + 400, bottom - top).fill(0xc8220f);
  g.rect(p.x1 - 200, top, p.x2 - p.x1 + 400, 22).fill(0xff5a1f);
  const rand = seeded(hashString(p.id));
  for (let x = p.x1 - 200; x < p.x2 + 200; x += 36 + rand() * 30) {
    const w = 18 + rand() * 40;
    g.ellipse(x, top + 6 + rand() * 30, w, 4 + rand() * 4).fill({ color: 0xffb347, alpha: 0.85 });
    g.ellipse(x + 30, top + 40 + rand() * 50, w * 0.8, 6).fill({ color: 0x8e140a, alpha: 0.6 });
  }
}

const PLATFORM_STYLES = {
  glass: drawGlass,
  slab: drawSlab,
  glassStairs: drawGlassStairs,
  cube: drawCube,
  rockLedge: drawRockLedge,
  rockSlope: drawRockLedge,
  pillar: drawPillar,
  mesa: drawMesa,
  dirt: drawDirt,
  dirtRock: drawDirtRock,
  cave: drawCave,
  spire: drawSpire,
  floatRock: drawFloatRock,
  log: drawLog,
  hill: drawHill,
  island: drawIsland,
  ribbon: drawRibbon,
  stoneSlab: drawStoneSlab,
  column: drawColumn,
  pinkStairs: drawPinkStairs,
  rainbow: drawRainbow,
  glassDeco: drawGlassDeco,
  movingCyan: drawMovingCyan,
  whiteBlock: drawWhiteBlock,
  cloudTop: drawCloudTop,
  summit: drawSummit,
  bough: drawBough,
  plank: drawPlank,
  canopy: drawCanopy,
  forestHill: drawForestHill,
  'floor-ground': drawGroundFloor,
  'floor-lava': drawLavaFloor,
};

/* Climbable walls. */

function drawRockFace(g, w, ctx) {
  const rand = seeded(hashString(w.id));
  g.roundRect(w.x - 34, w.yTop - 6, 68, w.yBot - w.yTop + 12, 14).fill(0x7b5a3e);
  g.rect(w.x + 8, w.yTop, 22, w.yBot - w.yTop).fill({ color: 0x5b412c, alpha: 0.5 });
  for (let y = w.yTop + 20; y < w.yBot - 10; y += 34) {
    g.ellipse(w.x - 12 + rand() * 24, y, 9, 5).fill(0xb0906a);
  }
  for (let y = w.yBot - 70; y > w.yTop + 30; y -= 120) {
    g.moveTo(w.x - 10, y + 8).lineTo(w.x, y - 4).lineTo(w.x + 10, y + 8);
    g.moveTo(w.x - 10, y + 22).lineTo(w.x, y + 10).lineTo(w.x + 10, y + 22).stroke({ width: 4, color: 0xffffff, alpha: 0.75 });
  }
}

function drawSlimeLadder(g, w, ctx) {
  let i = 0;
  for (let y = w.yBot; y > w.yTop - 10; y -= 58) {
    const sprite = new ctx.PIXI.Sprite(textureFromUrl(`${DECO_DIR}arbito_ladder_tile_center_0${(i % 3) + 1}_stone.png`));
    anchorBottomCentre(sprite, 'deco');
    sprite.scale.set(0.6);
    sprite.x = w.x;
    sprite.y = y + 6;
    ctx.under.addChild(sprite);
    i += 1;
  }
}

/** Crystal Climb's ladders: a column of white glass rungs. */
function drawGlassLadder(g, w) {
  for (let y = w.yBot - 8; y > w.yTop - 4; y -= 22) {
    g.roundRect(w.x - 24, y - 7, 48, 10, 5).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: 1, color: 0xc9d3e6, alpha: 0.9 });
    g.roundRect(w.x - 18, y + 3, 36, 4, 2).fill({ color: 0xb8c4dc, alpha: 0.55 });
  }
}

const WALL_STYLES = {
  glassLadder: drawGlassLadder,
  rockFace: drawRockFace,
  slimeLadder: drawSlimeLadder,
};

/* ------------------------------------------------------------------ */
/* Props                                                              */
/* ------------------------------------------------------------------ */

const DOME_COLORS = {
  pink: [0xff6fd2, 0xffc2f0],
  blue: [0x63c8ff, 0xc5ecff],
  yellow: [0xffd75a, 0xfff1b8],
};

function drawDome(PIXI, prop) {
  const g = new PIXI.Graphics();
  const r = prop.r || 70;
  const [main, light] = DOME_COLORS[prop.color] || DOME_COLORS.pink;
  // Plant inside: a stem and two seed-pod leaves.
  g.roundRect(-r * 0.12, -r * 0.82, r * 0.24, r * 0.82, 6).fill(0xd84b8a);
  g.ellipse(-r * 0.42, -r * 0.34, r * 0.28, r * 0.13).fill(0xffd24a);
  g.ellipse(r * 0.4, -r * 0.5, r * 0.26, r * 0.12).fill(0x8fe05a);
  g.ellipse(r * 0.05, -r * 0.9, r * 0.16, r * 0.1).fill(0xff8a3d);
  // Glass bubble.
  g.arc(0, 0, r, Math.PI, 0).closePath().fill({ color: main, alpha: 0.42 }).stroke({ width: 2, color: light, alpha: 0.9 });
  g.ellipse(-r * 0.45, -r * 0.62, r * 0.18, r * 0.09).fill({ color: 0xffffff, alpha: 0.45 });
  g.arc(0, 0, r * 0.82, Math.PI * 1.08, Math.PI * 1.38);
  g.stroke({ width: 4, color: 0xffffff, alpha: 0.35 }).rect(-r - 6, -6, r * 2 + 12, 8).fill(0xd5dbe2);
  g.x = prop.x;
  g.y = prop.y;
  return g;
}

function drawCubeStack(PIXI, prop) {
  const g = new PIXI.Graphics();
  const size = 96;
  const cols = prop.cols || 2;
  const rows = prop.rows || 2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols - (r % 2); c += 1) {
      const x = -((cols * size) / 2) + c * size + (r % 2) * (size / 2);
      const y = -(r + 1) * size;
      g.rect(x, y, size, size).fill({ color: 0xe6f6ff, alpha: 0.22 }).stroke({ width: 2, color: 0xffffff, alpha: 0.8 });
      g.moveTo(x + 8, y + size - 8).lineTo(x + size - 8, y + 8).stroke({ width: 1, color: 0xffffff, alpha: 0.3 });
    }
  }
  g.x = prop.x;
  g.y = prop.y;
  g.alpha = 0.85;
  return g;
}

function drawCrystalFacet(PIXI, prop) {
  const g = new PIXI.Graphics();
  const w = prop.w || 400;
  const h = prop.h || 900;
  g.poly([-w / 2, 0, -w * 0.3, -h * 0.82, w * 0.05, -h, w / 2, -h * 0.7, w * 0.42, 0]).fill({ color: prop.color || 0x6a4bd8, alpha: prop.alpha ?? 0.9 });
  g.poly([-w * 0.3, -h * 0.82, w * 0.05, -h, w * 0.02, -h * 0.2, -w * 0.18, 0]).fill({ color: 0xffffff, alpha: 0.16 });
  g.poly([w * 0.05, -h, w / 2, -h * 0.7, w * 0.42, 0, w * 0.1, 0]).fill({ color: 0x000000, alpha: 0.12 });
  g.x = prop.x;
  g.y = prop.y;
  if (prop.flip) g.scale.x = -1;
  return g;
}

/**
 * A hint arrow painted on the sky or the rock (Star Sprint's grey arrows,
 * Crystal Climb's arrows on the crystals, The Amazing Race's white ones).
 * `angle` in degrees, 0 = right, -90 = up; flipped copies mirror it.
 */
function drawArrow(PIXI, prop) {
  const g = new PIXI.Graphics();
  const s = prop.size || 64;
  g.poly([-s * 0.5, -s * 0.16, s * 0.12, -s * 0.16, s * 0.12, -s * 0.42, s * 0.62, 0, s * 0.12, s * 0.42, s * 0.12, s * 0.16, -s * 0.5, s * 0.16])
    .fill({ color: prop.color ?? 0x8e8a9e, alpha: prop.alpha ?? 0.55 });
  g.x = prop.x;
  g.y = prop.y;
  const angle = prop.angle ?? -90;
  // A mirrored twin-route copy (prop.flip) points the mirrored way.
  g.rotation = ((prop.flip ? 180 - angle : angle) * Math.PI) / 180;
  return g;
}

const PROP_DRAWERS = {
  arrow: drawArrow,
  dome: drawDome,
  cubeStack: drawCubeStack,
  crystal: drawCrystalFacet,
};

/* ------------------------------------------------------------------ */
/* Themes                                                             */
/* ------------------------------------------------------------------ */

function starField(PIXI, course, count, minR, maxR, alpha, seed) {
  const rand = seeded(seed);
  const g = new PIXI.Graphics();
  for (let i = 0; i < count; i += 1) {
    const x = rand() * course.width;
    const y = rand() * course.height;
    const r = minR + rand() * (maxR - minR);
    if (r > 1.6) g.circle(x, y, r * 2).fill({ color: 0xffffff, alpha: alpha * 0.1 });
    g.setFillStyle({ color: 0xffffff, alpha: alpha * (0.5 + rand() * 0.5) }).circle(x, y, r).fill();
  }
  return g;
}

function paintSpace(PIXI, root, course) {
  const sky = new PIXI.Graphics();
  sky.rect(-200, -200, course.width + 400, course.height + 400).fill(0x000000);
  root.addChild(sky);
  const area = (course.width * course.height) / 1e6;
  const far = starField(PIXI, course, Math.round(area * 260), 0.6, 1.4, 0.75, hashString(`${course.id}:far`));
  far.parallax = 0.3;
  const near = starField(PIXI, course, Math.round(area * 46), 1.4, 2.6, 0.95, hashString(`${course.id}:near`));
  near.parallax = 0.65;
  root.addChild(far, near);
}

function addParallaxSprite(PIXI, root, name, x, y, opts = {}) {
  const sprite = new PIXI.Sprite(textureFromUrl(`${DECO_DIR}${name}.png`));
  sprite.anchor.set(opts.ax ?? 0.5, opts.ay ?? 1);
  sprite.x = x;
  sprite.y = y;
  sprite.scale.set((opts.flip ? -1 : 1) * (opts.scale || 1), opts.scale || 1);
  if (opts.tint != null) sprite.tint = opts.tint;
  if (opts.alpha != null) sprite.alpha = opts.alpha;
  sprite.parallax = opts.parallax ?? 0.5;
  if (opts.parallaxY != null) sprite.parallaxY = opts.parallaxY;
  root.addChild(sprite);
  return sprite;
}

function paintLava(PIXI, root, course) {
  root.addChild(gradientSprite(PIXI, [[0, '#120303'], [0.45, '#3d0b09'], [1, '#8a1a12']], course.width, course.height + 200));
  const rand = seeded(hashString(`${course.id}:mesas`));
  for (let x = 0; x < course.width; x += 520 + rand() * 360) {
    addParallaxSprite(PIXI, root, rand() > 0.5 ? 'land_l6_mesa_2' : 'land_l5_mesa_1', x, course.floor.y - 20, {
      scale: 0.9 + rand() * 0.5,
      tint: 0x3a0f0b,
      alpha: 0.85,
      parallax: 0.45,
      parallaxY: 1,
    });
  }
  const embers = new PIXI.Graphics();
  for (let i = 0; i < course.width / 60; i += 1) {
    embers.setFillStyle({ color: 0xff8a3d, alpha: 0.25 + rand() * 0.4 }).circle(rand() * course.width, rand() * course.floor.y, 1 + rand() * 2.2).fill();
  }
  embers.parallax = 0.7;
  root.addChild(embers);
}

function paintCanyon(PIXI, root, course) {
  root.addChild(gradientSprite(PIXI, [[0, '#4fb2cc'], [0.55, '#bfe1c9'], [0.8, '#efe1a0'], [1, '#3a2717']], course.width, course.height + 200));
  const rand = seeded(hashString(`${course.id}:far`));
  for (let x = 0; x < course.width; x += 700 + rand() * 500) {
    addParallaxSprite(PIXI, root, 'cloud_fluffy_1', x, 260 + rand() * 260, { scale: 0.6 + rand() * 0.5, alpha: 0.8, parallax: 0.15, parallaxY: 0.3 });
  }
  // Far canyon wall: a soft banded silhouette on the horizon.
  const wall = new PIXI.Graphics();
  for (let band = 0; band < 3; band += 1) {
    const base = 1180 + band * 70;
    const pts = [-400, base + 400];
    for (let x = -400; x <= course.width + 400; x += 140) pts.push(x, base - 120 - band * 30 + rand() * 90);
    pts.push(course.width + 400, base + 400);
    wall.poly(pts).fill({ color: [0xd9c3a6, 0xc9a684, 0xb98a63][band], alpha: 0.85 });
  }
  wall.parallax = 0.3;
  wall.parallaxY = 1;
  root.addChild(wall);
  for (let x = 200; x < course.width; x += 900 + rand() * 700) {
    addParallaxSprite(PIXI, root, rand() > 0.5 ? 'land_l5_mesa_1' : 'land_l6_mesa_2', x, 1240, { scale: 0.5 + rand() * 0.25, tint: 0xd8b49a, alpha: 0.75, parallax: 0.4, parallaxY: 1 });
  }
}

function tileSkyHills(PIXI, root, course, y, parallax) {
  let i = 0;
  for (let x = -200; x < course.width + 800; x += 798) {
    const sprite = addParallaxSprite(PIXI, root, `sky_hills_${(i % 3) + 1}`, x, y, { ax: 0, ay: 0, parallax, parallaxY: 1 });
    sprite.width = 802;
    i += 1;
  }
}

function paintWarp(PIXI, root, course) {
  root.addChild(gradientSprite(PIXI, [[0, '#050308'], [0.5, '#2a1747'], [1, '#9a00c0']], course.width, course.height + 300));
  root.addChild(starField(PIXI, course, Math.round((course.width * 700) / 1e6 * 200), 0.6, 1.8, 0.7, hashString(`${course.id}:stars`)));
  tileSkyHills(PIXI, root, course, course.height - 1500, 0.4);
}

function paintStar(PIXI, root, course) {
  root.addChild(gradientSprite(PIXI, [[0, '#000000'], [0.45, '#0d0618'], [0.75, '#2d1650'], [1, '#9a00c0']], course.width, course.height + 300));
  tileSkyHills(PIXI, root, course, course.height - 1600, 0.6);
  const upper = { ...course, height: course.height * 0.62 };
  root.addChild(starField(PIXI, upper, Math.round((course.width * upper.height) / 1e6 * 160), 0.7, 2.2, 0.9, hashString(`${course.id}:stars`)));
}

function paintCrystal(PIXI, root, course) {
  // W264: Crystal Climb_zoi.png has a clean light-grey/white background (no purple gradient or clouds).
  root.addChild(gradientSprite(PIXI, [[0, '#e3e5e9'], [0.45, '#ecedf0'], [1, '#f7f8fa']], course.width, course.height + 200));
  const rand = seeded(hashString(`${course.id}:facets`));
  const colors = [0x6a4bd8, 0x4a6bff, 0xff8a3d, 0xff6fc8, 0x42d39a, 0x8f5bff, 0xffb84a];
  const facets = new PIXI.Container();
  for (let y = course.height - 100; y > course.height * 0.3 + 300; y -= 260 + rand() * 160) {
    for (const side of [0, 1]) {
      const x = side ? course.width - (rand() * course.width * 0.25) : rand() * course.width * 0.25;
      facets.addChild(drawCrystalFacet(PIXI, { x, y, w: 300 + rand() * 260, h: 700 + rand() * 500, color: colors[Math.floor(rand() * colors.length)], alpha: 0.95, flip: side === 1 }));
    }
    facets.addChild(drawCrystalFacet(PIXI, { x: course.width / 2 + (rand() - 0.5) * 300, y: y + 120, w: 260 + rand() * 200, h: 600 + rand() * 400, color: colors[Math.floor(rand() * colors.length)], alpha: 0.75 }));
  }
  facets.parallax = 0.85;
  facets.parallaxY = 1;
  root.addChild(facets);
}

function paintAmazing(PIXI, root, course) {
  const caveTop = course.floor.y - 1050;
  root.addChild(gradientSprite(PIXI, [[0, '#2f9fdc'], [0.5, '#7fd3f2'], [1, '#c8eefa']], course.width, caveTop + 200));
  const rand = seeded(hashString(`${course.id}:sky`));
  const peaks = new PIXI.Graphics();
  for (const [cx, h, w, color] of [[course.width * 0.3, 900, 900, 0xb9cbd8], [course.width * 0.62, 1150, 1100, 0xa7bccb], [course.width * 0.86, 760, 800, 0xc3d3de]]) {
    const base = caveTop + 160;
    peaks.poly([cx - w / 2, base, cx - w * 0.08, base - h, cx + w * 0.05, base - h * 0.94, cx + w / 2, base]).fill(color);
    peaks.poly([cx - w * 0.11, base - h * 0.76, cx - w * 0.08, base - h, cx + w * 0.05, base - h * 0.94, cx + w * 0.09, base - h * 0.8, cx + w * 0.02, base - h * 0.84, cx - w * 0.04, base - h * 0.74]).fill(0xffffff);
  }
  peaks.parallax = 0.6;
  peaks.parallaxY = 1;
  root.addChild(peaks);
  const clouds = new PIXI.Graphics();
  for (let y = 150; y < caveTop; y += 200 + rand() * 180) {
    const cx = rand() * course.width;
    const w = 160 + rand() * 180;
    for (let i = 0; i < 5; i += 1) clouds.ellipse(cx - w / 2 + (w * i) / 4, y - Math.sin((i / 4) * Math.PI) * 26, w * 0.22, 26 + Math.sin((i / 4) * Math.PI) * 14).fill({ color: 0xffffff, alpha: 0.92 });
  }
  clouds.parallax = 0.8;
  clouds.parallaxY = 1;
  root.addChild(clouds);
  // The starting cave: layered rock walls behind the first climbs.
  const cave = new PIXI.Graphics();
  cave.rect(-100, caveTop, course.width + 200, course.height - caveTop + 300).fill(0x6a4a33);
  const pts = [-100, caveTop + 80];
  for (let x = -100; x <= course.width + 100; x += 60) pts.push(x, caveTop + 30 + rand() * 120);
  pts.push(course.width + 100, caveTop + 300, -100, caveTop + 300);
  cave.poly(pts).fill(0x6a4a33);
  for (let i = 0; i < 80; i += 1) {
    cave.ellipse(rand() * course.width, caveTop + 200 + rand() * (course.height - caveTop - 200), 30 + rand() * 60, 18 + rand() * 30).fill({ color: i % 2 ? 0x7d5a3f : 0x58402c, alpha: 0.55 });
  }
  // The cave mouth opening to the sky.
  cave.rect(0, 0, 1, 1).fill({ color: 0x2f9fdc, alpha: 0 });
  root.addChild(cave);
}

function paintForest(PIXI, root, course) {
  // Night-time Groddle Forest: a flat grey night sky, ranks of pines behind.
  root.addChild(gradientSprite(PIXI, [[0, '#2a2b2f'], [0.55, '#3a3c40'], [0.85, '#3f4a3b'], [1, '#2d3a24']], course.width, course.height + 200));
  const rand = seeded(hashString(`${course.id}:pines`));
  const floorY = course.floor?.y ?? course.height;
  const pines = ['tree_coniferous_1', 'tree_coniferous_2', 'tree_coniferous_3', 'tree_coniferous_4'];
  for (const [parallax, tint, y0, step, scale] of [[0.35, 0x2c3f2a, floorY - 520, 260, 0.9], [0.55, 0x3f6a2c, floorY - 230, 210, 0.75], [0.7, 0x4f8a2e, floorY + 10, 300, 0.55]]) {
    for (let x = -300; x < course.width + 400; x += step + rand() * step * 0.6) {
      addParallaxSprite(PIXI, root, pines[Math.floor(rand() * pines.length)], x, y0 + rand() * 40, {
        scale: scale * (0.8 + rand() * 0.4), tint, parallax, parallaxY: 1, flip: rand() > 0.5,
      });
    }
  }
  for (let x = -200; x < course.width + 600; x += 820) {
    addParallaxSprite(PIXI, root, 'pinehills_2', x, floorY + 30, { scale: 0.6, tint: 0x4a7f2a, parallax: 0.85, parallaxY: 1 });
  }
}

const THEMES = {
  forest: paintForest,
  space: paintSpace,
  lava: paintLava,
  canyon: paintCanyon,
  warp: paintWarp,
  star: paintStar,
  crystal: paintCrystal,
  amazing: paintAmazing,
};

/* ------------------------------------------------------------------ */
/* Course                                                             */
/* ------------------------------------------------------------------ */

export function renderRaceCourse(PIXI, course) {
  const root = new PIXI.Container();
  root.sortableChildren = false;
  (THEMES[course.theme] || paintSpace)(PIXI, root, course);

  const back = new PIXI.Container();
  const front = new PIXI.Container();
  for (const deco of course.decor || []) {
    // `src`: a CC0 piece that is not a street deco (Star Sprint's planet from tools/room-art).
    const sprite = new PIXI.Sprite(textureFromUrl(deco.src || `${DECO_DIR}${deco.name}.png`));
    sprite.anchor.set(deco.ax ?? 0.5, deco.ay ?? 1);
    sprite.x = deco.x;
    sprite.y = deco.y;
    const scale = deco.scale || 1;
    sprite.scale.set(deco.flip ? -scale : scale, scale);
    if (deco.tint != null) sprite.tint = deco.tint;
    if (deco.alpha != null) sprite.alpha = deco.alpha;
    if (deco.rotation) sprite.rotation = deco.rotation;
    if (deco.parallax) {
      sprite.parallax = deco.parallax;
      root.addChild(sprite);
    } else (deco.front ? front : back).addChild(sprite);
  }
  for (const prop of course.props || []) {
    const draw = PROP_DRAWERS[prop.kind];
    if (!draw) continue;
    const node = draw(PIXI, prop);
    (prop.front ? front : back).addChild(node);
  }
  root.addChild(back);

  const under = new PIXI.Container();
  const g = new PIXI.Graphics();
  const ctx = { PIXI, course, under };
  for (const w of course.walls || []) {
    const draw = WALL_STYLES[w.style];
    if (draw) draw(g, w, ctx);
  }
  for (const p of course.platforms) {
    const draw = PLATFORM_STYLES[p.style];
    if (draw) draw(g, p, ctx);
  }
  root.addChild(under, g);
  root.addChild(front);

  root.worldH = course.height;
  root.movingPlatforms = ctx.movingSprites || [];
  const layers = root.children.filter((child) => child.parallax);
  for (const layer of layers) {
    layer.baseX = layer.x;
    layer.baseY = layer.y;
  }
  root.updateParallax = (camX, camY) => {
    for (const layer of layers) {
      layer.x = layer.baseX + camX * (1 - layer.parallax);
      layer.y = layer.baseY + camY * (1 - (layer.parallaxY ?? layer.parallax));
    }
  };
  return root;
}

/**
 * A measured course (js/races/<id>.js): its layout drawn by the street renderer, and each line that moves with the piece
 * that moves on it (`moving.art`, a deco id in the layout).
 */
export function measuredRaceView(engine, course) {
  const view = measuredView(engine, course.layout, { tsid: `RACE_${course.id}` });
  const byId = new Map();
  const walk = (node) => {
    if (node?.glitchDecoId) byId.set(node.glitchDecoId, node);
    for (const c of node?.children || []) walk(c);
  };
  walk(view);
  for (const p of course.platforms) if (p.home) Object.assign(p, p.home);
  view.movingPlatforms = course.platforms.filter((p) => p.moving && byId.has(p.moving.art)).map((platform) => {
    const sprite = byId.get(platform.moving.art);
    // The lines are set from the piece's own spot, which is where the picture caught it.
    return { platform, sprite, dx: sprite.x - platform.x1, dy: sprite.y - platform.y1, baseX1: platform.x1, baseX2: platform.x2, baseY1: platform.y1, baseY2: platform.y2 };
  });
  view.comingPlatforms = course.platforms.filter((p) => p.comes);
  return view;
}

/** Off the course: where a line that has gone waits. */
const GONE_Y = 1e6;

/** Each line that comes and goes, as its piece shows it now: a racer on one that goes falls. */
export function tickComingPlatforms(view, now) {
  for (const p of view?.comingPlatforms || []) {
    const [frames, loopFrom] = animInfo(p.comes.anim) || [1, 0];
    const f = clockFrame(now, view.animClock, frames, loopFrom);
    const there = f >= p.comes.from && f < p.comes.to;
    p.y1 = there ? p.home.y1 : GONE_Y;
    p.y2 = there ? p.home.y2 : GONE_Y;
  }
}

/**
 * The finish gate (race_end_position) in Tiny Speck's own pieces: groddle1.swf groddle_finishline_bar_back, _middle and
 * _close (arbito1.swf's arbito_finishline_bar_* and quest02.swf's copies are the same bytes): the far post behind the
 * racers, the near post in front of them, the red and white bar between them at mid height. Players' whole-street pictures
 * show two gates (measured from Lava Leap, Canyon Run and The Amazing Race; Space Race, Crystal Climb, Star Sprint and Time
 * Warp): on the rock courses the far post is on the left and both are smaller than their stage; on the glass and Arbito
 * courses the gate is mirrored and full size. dx, dy from the finish, which is midway between the two feet.
 */
export const FINISH_GATES = Object.freeze({
  rock: Object.freeze({
    back: Object.freeze({ name: 'groddle_finishline_bar_back', dx: -31, dy: -13, scale: 0.356 }),
    bar: Object.freeze({ name: 'groddle_finishline_bar_middle', dx: -31, dy: -76, scale: 0.5 }),
    close: Object.freeze({ name: 'groddle_finishline_bar_close', dx: 31, dy: 13, scale: 0.391 }),
  }),
  arbito: Object.freeze({
    back: Object.freeze({ name: 'groddle_finishline_bar_back', dx: 28, dy: -14, scale: 0.5 }),
    bar: Object.freeze({ name: 'groddle_finishline_bar_middle', dx: 30, dy: -68, scale: 0.5, flip: true }),
    close: Object.freeze({ name: 'groddle_finishline_bar_close', dx: -28, dy: 14, scale: 0.5 }),
  }),
});
const ARBITO_THEMES = new Set(['space', 'star', 'warp', 'crystal']);
/** Which gate a course has. */
export const gateOf = (course) => FINISH_GATES[course?.gate] || FINISH_GATES[ARBITO_THEMES.has(course?.theme) ? 'arbito' : 'rock'];

function gatePiece(PIXI, piece, finish, anchor) {
  const sprite = new PIXI.Sprite(textureFromUrl(`${DECO_DIR}${piece.name}.png`));
  sprite.anchor.set(...anchor);
  sprite.scale.set(piece.flip ? -piece.scale : piece.scale, piece.scale);
  sprite.x = finish.x + piece.dx;
  sprite.y = finish.y + piece.dy;
  return sprite;
}

/**
 * The gate's two halves: `back` (far post and bar) to draw under the racers, `front` (near post) over
 * them. Each is positioned in world space.
 */
export function drawFinishGate(PIXI, course) {
  const { finish } = course;
  const gate = gateOf(course);
  const back = new PIXI.Container();
  back.addChild(gatePiece(PIXI, gate.back, finish, [0.5, 1]));
  back.addChild(gatePiece(PIXI, gate.bar, finish, [0, 0]));
  const front = gatePiece(PIXI, gate.close, finish, [0.5, 1]);
  return { back, front };
}

/** Small checkpoint pennant; setPassed(true) turns it green. */
export function drawCheckpointFlag(PIXI, cp) {
  const g = new PIXI.Graphics();
  const paint = (passed) => {
    g.clear();
    g.rect(-2, -72, 4, 72).fill(0xe8e8e8);
    g.poly([2, -72, 34, -62, 2, -52]).fill({ color: passed ? 0x7fd44a : 0xffffff, alpha: 0.95 });
    g.poly([2, -72, 34, -62, 2, -52]).stroke({ width: 1.5, color: passed ? 0x3d7d22 : 0x9a9a9a });
    g.ellipse(0, 0, 8, 3).fill(0x5a5a5a);
  };
  paint(false);
  g.setPassed = paint;
  g.x = cp.x;
  g.y = cp.y + 1;
  return g;
}

/**
 * The rainbow_winner arc over the champion (G272): locations/inc_race.js 384
 * winner.show_rainbow('rainbow_winner'), players/player.js 3014-3029 a
 * pc_overlay 400 x 400 standing on the avatar for 4 s; Tiny Speck's own
 * rainbow_winner.fla (tools/overlay-art), held on its last frame (the SWF
 * stop()s). The container goes where the caller puts it (the avatar's feet
 * less `lift`, 30 px in races-feature) and removes itself when the overlay
 * ends. Without the art it draws the old arc instead.
 */
export const WINNER_RAINBOW = Object.freeze({ key: 'rainbow_winner', wh: 400, durationMs: 4000 });

export function drawWinnerRainbow(PIXI, { lift = 30 } = {}) {
  const c = new PIXI.Container();
  c.sortableChildren = true;
  const h = playSheetOverlay(PIXI, WINNER_RAINBOW.key, {
    layer: c,
    at: () => ({ x: 0, y: lift }),
    wh: WINNER_RAINBOW.wh,
    durationMs: WINNER_RAINBOW.durationMs,
    loop: false,
  });
  c.overlay = h;
  h.done.then((ok) => {
    if (c.destroyed) return;
    if (ok) c.destroy({ children: true });
    // A street change cancels it (G309, cancelAllOverlaysWeCan): no stand-in arc then either.
    else if (!h.stopped && !h.cancelled) c.addChild(drawWinnerArc(PIXI));
  });
  return c;
}

/** The hand-drawn arc, for when the art cannot load. */
function drawWinnerArc(PIXI) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  const colors = [0xff4b4b, 0xff9d3b, 0xffe35b, 0x7fd44a, 0x4fb5ff, 0x9a6bff];
  colors.forEach((color, i) => {
    g.arc(0, 0, 110 - i * 9, Math.PI * 1.02, Math.PI * 1.98).stroke({ width: 9, color: color, alpha: 0.9 });
  });
  c.addChild(g);
  const text = new PIXI.Text({ text: 'Winner', style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 26,
    fontWeight: '900',
    fill: 0xffffff,
    stroke: { color: 0x6b3fa0, width: 5 },
  } });
  anchorBottomCentre(text, 'text');
  text.y = -112;
  c.addChild(text);
  return c;
}
