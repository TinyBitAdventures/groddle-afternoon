/**
 * Color Unblocking (quests/puzzle_level_color_blockage.js + _rem).
 *
 * W266 rebuild from eleven-snaps/Quest Locations/mackenzie/Color Unblocking_mackenzie.png
 * and Color Unblocking AFTER_mackenzie.png:
 * - Authentic 14-column x 11-row grid of clearable colored felt blocks (Red, Yellow, Blue)
 *   and solid indestructible Charcoal ledges over a continuous charcoal felt floor.
 * - Keita Takahashi's "Thank you for playing with us! See you !! love keita" drawing
 *   (CC0 quest01.swf unclutter_your_mind_keita_pic) stands directly behind the blocks on
 *   the white void, progressively revealed as you clear connected colored clusters.
 * - You start in the top-left white pocket (cols 0-2, rows 0-1) and clear colored block
 *   clusters to carve your way down to the bottom-right purple door (arbito1.swf
 *   door_asset_purple) and Crab (npc_crab).
 */

import { COLORS, JUMP_RISE, makeSwitch, pushOutOfSolids, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=65ac0bb5';
import { COLOR_UNBLOCKING_FILES } from '../color-unblocking-art.js?v=ea2b7e7f';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { anchorBottomCentre } from '../sprite-feet.js?v=c6e48011';

export const GRID_COLS = 14;
export const GRID_ROWS = 11;
/** A block in the picture's own px (Color Unblocking_mackenzie.png, 1960 x 1620): bigger than you are. */
const CELL = 140;
const CELL_H = 135;
/** The block size of the switch layout the older tests check (colorLayout). */
const OLD_CELL = 80;
const GRID_X0 = 0;
const FLOOR = 1487;
const GRID_Y0 = FLOOR - GRID_ROWS * CELL_H; // 2
const W = GRID_COLS * CELL; // 1960
const H = 1620;
const PIT = { x1: 2180, x2: 2740 }; // legacy constant kept for COLOR_ROOM_FACTS compatibility
const ART = 'assets/sprites/quest-rooms/color_unblocking/';

/**
 * The 14x11 felt blocks, each square's color read off the middle of its square in Color Unblocking_mackenzie.png:
 * R = Red (#db2d2b), Y = Yellow (#dad716), B = Blue (#336edd),
 * K = Solid Charcoal wall (#4a4a45), . = Open white space.
 */
export const COLOR_GRID = Object.freeze([
  '...KRRRYYYK.BB',
  '...KBRRBBYYBBY',
  'KKBKBRYYBBRRBY',
  'YYBBBYYRRYYRBY',
  'RYYRYYRRRYBRRY',
  'RKRRRKKKKYBYYY',
  'RKBBYK.BBBBBRR',
  'R.BYYRRKRBYYYR',
  'RKBYYBBKRRYKKR',
  'YBBKYBBRRKBB..',
  'YYBRRRBYYYBK..',
]);

/**
 * Felt palette sampled from the Snaps and Keita's finale drawing.
 * Keeps legacy keys (red, blue, green->Yellow, purple->Charcoal, orange) for test parity.
 */
export const FELT = Object.freeze({
  red: Object.freeze({ hex: 0xdb2d2b, css: '#db2d2b', label: 'Red', code: 'R' }),
  blue: Object.freeze({ hex: 0x336edd, css: '#336edd', label: 'Blue', code: 'B' }),
  green: Object.freeze({ hex: 0xdad716, css: '#c9c512', label: 'Yellow', code: 'Y' }),
  purple: Object.freeze({ hex: 0x4a4a45, css: '#4a4a45', label: 'Charcoal', code: 'K' }),
  orange: Object.freeze({ hex: 0xe58a24, css: '#e58a24', label: 'Orange', code: 'O' }),
});
export const CODE_TO_FELT = Object.freeze({ R: 'red', Y: 'green', B: 'blue', K: 'purple' });
export const FELT_FLOOR = 0x4a4a45;
export const FINALE_ART = 'unclutter_your_mind_keita_pic';
/** How long the finale page stays up before the room closes. */
export const FINALE_MS = 3600;

/** Clone the 14x11 grid into a mutable 2D char array. */
export function initialGrid() {
  return COLOR_GRID.map((row) => [...row]);
}

/** Orthogonally connected cells of the same clearable color (R, Y, or B). */
export function connectedGroup(grid, row, col) {
  const ch = grid?.[row]?.[col];
  if (!ch || ch === '.' || ch === 'K') return [];
  const rows = grid.length;
  const cols = grid[0].length;
  const seen = new Set([`${row},${col}`]);
  const q = [[row, col]];
  const out = [];
  while (q.length) {
    const [r, c] = q.shift();
    out.push([r, c]);
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      const key = `${nr},${nc}`;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !seen.has(key) && grid[nr][nc] === ch) {
        seen.add(key);
        q.push([nr, nc]);
      }
    }
  }
  return out;
}

/** Clear the connected colored group containing (row, col). Returns { grid, cleared, color }. */
export function clearGroup(grid, row, col) {
  const ch = grid?.[row]?.[col];
  const group = connectedGroup(grid, row, col);
  if (!group.length) return { grid, cleared: [], color: null };
  const next = grid.map((r) => [...r]);
  for (const [r, c] of group) next[r][c] = '.';
  return { grid: next, cleared: group, color: CODE_TO_FELT[ch] || null };
}

/** World coordinates (top-left and center) of cell (row, col). */
export function cellRect(row, col) {
  const x1 = GRID_X0 + col * CELL;
  const y1 = GRID_Y0 + row * CELL_H;
  return { x1, y1, x2: x1 + CELL, y2: y1 + CELL_H, cx: x1 + CELL / 2, cy: y1 + CELL_H / 2 };
}

/** Remaining clearable (R/Y/B) block count. */
export function remainingClearable(grid) {
  let n = 0;
  for (const row of grid) for (const ch of row) if (ch === 'R' || ch === 'Y' || ch === 'B') n += 1;
  return n;
}

/** Solid collision boxes for all occupied grid cells. */
export function gridSolids(grid) {
  const out = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const ch = grid[r][c];
      if (!ch || ch === '.') continue;
      const rect = cellRect(r, c);
      out.push({ x1: rect.x1, x2: rect.x2, yTop: rect.y1, yBot: rect.y2, color: CODE_TO_FELT[ch] || 'purple', col: `${r}_${c}` });
    }
  }
  return out;
}

/** Walkable platforms: continuous charcoal floor + top of every occupied block whose cell above is open. */
export function gridPlatforms(grid) {
  const out = [{ id: 'cu_floor0', x1: 0, y1: FLOOR, x2: W, y2: FLOOR, style: 'invisible' }];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const ch = grid[r][c];
      if (!ch || ch === '.') continue;
      if (r > 0 && grid[r - 1][c] !== '.') continue;
      const rect = cellRect(r, c);
      out.push({ id: `cu_top_${r}_${c}`, x1: rect.x1, y1: rect.y1, x2: rect.x2, y2: rect.y1, style: 'invisible' });
    }
  }
  return out;
}

/** A seeded felt texture (greyscale fibres on near-white), tinted per block. */
let feltCanvas = null;
function feltTexture(PIXI) {
  if (!feltCanvas && typeof document !== 'undefined') {
    const n = 128;
    const cv = document.createElement('canvas');
    cv.width = n;
    cv.height = n;
    const g = cv.getContext('2d');
    g.fillStyle = '#efefef';
    g.fillRect(0, 0, n, n);
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * n;
      const y = rnd() * n;
      const a = rnd() * Math.PI;
      const len = 2 + rnd() * 5;
      const v = Math.round(214 + rnd() * 41);
      g.strokeStyle = `rgba(${v},${v},${v},${(0.35 + rnd() * 0.4).toFixed(2)})`;
      g.lineWidth = 0.8 + rnd() * 0.8;
      for (const [ox, oy] of [[0, 0], [-n, 0], [0, -n], [-n, -n]]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
        g.stroke();
      }
    }
    feltCanvas = cv;
  }
  return feltCanvas ? PIXI.Texture.from(feltCanvas) : PIXI.Texture.WHITE;
}

/** A felt rectangle: the fibre texture tinted to a colour, with a crisp subtle seam. */
function feltRect(PIXI, w, h, color) {
  const c = new PIXI.Container();
  const t = new PIXI.TilingSprite({ texture: feltTexture(PIXI), width: w, height: h });
  t.tint = color;
  c.addChild(t);
  const edge = new PIXI.Graphics();
  edge.rect(0.5, 0.5, w - 1, h - 1).stroke({ width: 1.5, color: 0x000000, alpha: 0.14 });
  c.addChild(edge);
  return c;
}

/**
 * Legacy compatibility layout helper (kept for existing tests/quest-instance.test.js
 * and tests/quest-room-color-unblocking.test.js switch assertions).
 */
export function colorLayout() {
  const blocks = [];
  const column = (color, x, rows, base = FLOOR) => {
    for (let r = 0; r < rows; r++) blocks.push({ id: `${color}_${x}_${r}`, color, x, top: base - (r + 1) * OLD_CELL, col: `${color}_${x}` });
  };
  column('red', 640, 3);
  column('green', 960, 1);
  column('green', 1040, 2);
  column('green', 1120, 3);
  column('blue', 1460, 5);
  column('green', 1880, 4);
  for (let x = PIT.x1 + OLD_CELL / 2; x < PIT.x2; x += OLD_CELL) blocks.push({ id: `orange_${x}`, color: 'orange', x, top: FLOOR, col: `orange_${x}` });
  column('purple', 2860, 4);
  return {
    blocks,
    ledge: { x1: 1170, x2: 1360, y: FLOOR - 3 * OLD_CELL },
    floors: [{ x1: 0, x2: W, y: FLOOR }],
    switches: [
      { id: 'red', color: 'red', x: 540, y: FLOOR },
      { id: 'green_a', color: 'green', x: 860, y: FLOOR },
      { id: 'blue', color: 'blue', x: 1300, y: FLOOR - 3 * OLD_CELL },
      { id: 'green_b', color: 'green', x: 1760, y: FLOOR },
      { id: 'orange', color: 'orange', x: 2010, y: FLOOR },
      { id: 'purple', color: 'purple', x: 2100, y: FLOOR },
    ],
    checkpoints: [{ x: 160 }],
    quoins: [
      { x: cellRect(0, 11).cx, y: cellRect(0, 11).cy, type: 'xp' },
      { x: cellRect(6, 6).cx, y: cellRect(6, 6).cy, type: 'mood' },
      { x: cellRect(7, 1).cx, y: cellRect(7, 1).cy, type: 'currants' },
      { x: cellRect(9, 12).cx, y: cellRect(9, 12).cy, type: 'energy' },
    ],
    crab: { x: GRID_X0 + 12.1 * CELL, y: FLOOR },
    door: { x: 1896, y: FLOOR },
    spawn: { x: GRID_X0 + 1.0 * CELL, y: cellRect(2, 0).y1 },
    solution: ['red', 'blue', 'green_b', 'purple'],
  };
}

export function colorsAfter(presses) {
  const on = new Set(Object.keys(COLORS));
  const layout = colorLayout();
  for (const id of presses) {
    const sw = layout.switches.find((s) => s.id === id);
    if (!sw) continue;
    if (on.has(sw.color)) on.delete(sw.color);
    else on.add(sw.color);
  }
  return on;
}

export function solidColumns(layout, on) {
  const cols = new Map();
  for (const b of layout.blocks) {
    if (!on.has(b.color)) continue;
    const r = cols.get(b.col) || { x1: b.x - OLD_CELL / 2, x2: b.x + OLD_CELL / 2, yTop: Infinity, yBot: -Infinity, color: b.color, col: b.col };
    r.yTop = Math.min(r.yTop, b.top);
    r.yBot = Math.max(r.yBot, b.top + OLD_CELL);
    cols.set(b.col, r);
  }
  return [...cols.values()];
}

function syncPlatforms(ctx) {
  const list = ctx.engine.platforms;
  if (!list) return;
  const keep = list.filter((p) => !String(p.id).startsWith('cu_'));
  list.length = 0;
  list.push(...keep, ...gridPlatforms(ctx.data.grid));
}

function syncVisuals(ctx) {
  const grid = ctx.data.grid;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const id = `${r}_${c}`;
      const spr = ctx.data.cellSprites?.[id];
      const ch = grid[r][c];
      if (spr) spr.targetAlpha = ch === '.' ? 0 : 1;
      const target = ctx.data.cellTargets?.[id];
      if (target && ch === '.') {
        ctx.unregister(target);
        delete ctx.data.cellTargets[id];
      }
    }
  }
}

export const room = {
  id: 'color_unblocking',
  /** Keeps its own white void: the world-only Dametime tint stays off (G99). */
  ownLight: true,
  title: 'Color Unblocking',
  kicker: 'Unblock your way to the exit',
  icon: 'assets/sprites/icons/play_cube.webp',
  theme: 'warm',
  hubName: 'Puzzles',
  durationMs: 0,
  exitPromptMs: 5 * 60 * 1000,
  leaveText: 'Leave before you find the exit? You will have to start over.',
  travelText: 'Clear coloured felt blocks to reach the purple door, or use Leave.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    const grid = initialGrid();
    const layout = colorLayout();
    ctx.data.grid = grid;
    ctx.data.layout = layout;
    ctx.data.totalClearable = remainingClearable(grid);
    const root = kit.sceneRoot(PIXI, W, H);
    const sky = root.layer(0, 0);
    // Pure white void matching Color Unblocking_mackenzie.png and AFTER_mackenzie.png.
    sky.addChild(kit.gradient(PIXI, [[0, '#ffffff'], [1, '#ffffff']], 960, 640));
    const world = root.layer(1, 3);

    // Keita Takahashi's floor drawing sits directly on the white wall behind the felt blocks,
    // resting on the continuous charcoal felt floor (revealed progressively as blocks clear!).
    const [keitaFile, keitaW, keitaH] = COLOR_UNBLOCKING_FILES[FINALE_ART];
    const keita = new PIXI.Sprite(textureFromUrl(`${ART}${keitaFile}`));
    anchorBottomCentre(keita, 'deco');
    const keitaScale = 860 / keitaW;
    keita.scale.set(keitaScale);
    keita.x = 972;
    keita.y = FLOOR - 4;
    world.addChild(keita);
    ctx.data.keitaWall = keita;

    // Continuous charcoal felt floor spanning the whole room.
    const fl = feltRect(PIXI, W + 160, H - FLOOR + 240, FELT_FLOOR);
    fl.x = -80;
    fl.y = FLOOR;
    world.addChild(fl);

    // The 14x11 felt block grid with crisp white seams between tiles.
    ctx.data.cellSprites = {};
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = grid[r][c];
        if (ch === '.') continue;
        const feltKey = CODE_TO_FELT[ch];
        const rect = cellRect(r, c);
        const spr = feltRect(PIXI, CELL - 5, CELL_H - 5, FELT[feltKey].hex);
        spr.x = rect.x1 + 2.5;
        spr.y = rect.y1 + 2.5;
        spr.targetAlpha = 1;
        world.addChild(spr);
        ctx.data.cellSprites[`${r}_${c}`] = spr;
      }
    }

    // Purple exit door (arbito1.swf door_asset_purple) in the bottom-right open alcove.
    const [doorFile] = COLOR_UNBLOCKING_FILES.door_asset_purple;
    const door = new PIXI.Sprite(textureFromUrl(`${ART}${doorFile}`));
    anchorBottomCentre(door, 'deco');
    door.x = layout.door.x;
    door.y = layout.door.y + 2;
    door.scale.set(door.scale.x * 0.79, door.scale.y * 0.79); // 78 x 143 in the picture
    world.addChild(door);

    return {
      label: 'Color Unblocking',
      width: W,
      height: H,
      background: root,
      platforms: gridPlatforms(grid),
      spawn: layout.spawn,
    };
  },

  enter(ctx) {
    const layout = ctx.data.layout;
    ctx.data.cellTargets = {};
    registerCellTargets(ctx);
    // Reset switch at the top-left spawn pocket so players can always restore all blocks.
    ctx.data.resetSwitch = makeSwitch(ctx, { id: 'reset', color: 'purple', x: GRID_X0 + 0.45 * CELL, y: cellRect(2, 0).y1, on: false, label: 'Reset Blocks' });
    ctx.data.quoins = spawnQuoins(ctx, layout.quoins);
    ctx.data.prevX = layout.spawn.x;
    ctx.data.clears = 0;
    ctx.data.presses = [];
    // Friendly Crab in the lower right alcove beside the door.
    const crab = ctx.kit.animated(ctx.PIXI, `${ART}npc_crab_idle0.webp`, 6, 5, { scale: 0.56, speed: 0.3, count: 30 });
    crab.x = layout.crab.x;
    crab.y = layout.crab.y + 6;
    crab.scale.x = -0.56;
    ctx.data.crab = ctx.register({ classId: 'npc_crab', label: 'Crab', subtitle: 'Loves a good tune', sprite: crab });
    const doorHit = new ctx.PIXI.Graphics();
    doorHit.rect(-42, -146, 84, 146).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = layout.door.x;
    doorHit.y = layout.door.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.phase = 'play';
    // QA preview: &cublocks=clear clears all colored blocks to preview Keita's floor art live.
    if (ctx.engine.param?.('cublocks') === 'clear') {
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          if (ctx.data.grid[r][c] !== 'K') ctx.data.grid[r][c] = '.';
        }
      }
      syncPlatforms(ctx);
      syncVisuals(ctx);
      for (const spr of Object.values(ctx.data.cellSprites)) {
        if (spr && !spr.destroyed) { spr.alpha = spr.targetAlpha; spr.visible = spr.alpha > 0.03; }
      }
      setTimeout(() => ctx.place(GRID_X0 + 7 * CELL, FLOOR), 300);
    }
  },

  tick(ctx) {
    const p = ctx.player;
    if (!p || !ctx.data.grid) return;
    pushOutOfSolids(p, ctx.data.prevX, gridSolids(ctx.data.grid));
    ctx.data.prevX = p.x;
    for (const spr of Object.values(ctx.data.cellSprites || {})) {
      if (!spr || spr.destroyed) continue;
      spr.alpha += (spr.targetAlpha - spr.alpha) * 0.24;
      spr.visible = spr.alpha > 0.03;
    }
    takeQuoins(ctx, ctx.data.quoins || []);
  },

  verbs(ctx, target) {
    if (target.cuCell) {
      const { r, c } = target.cuCell;
      const ch = ctx.data.grid?.[r]?.[c];
      const felt = FELT[CODE_TO_FELT[ch]];
      if (!felt) return [];
      const count = connectedGroup(ctx.data.grid, r, c).length;
      return [{ id: 'clear', label: `Clear ${felt.label}`, enabled: true, tooltip: `Pop ${count} connected ${felt.label.toLowerCase()} ${count === 1 ? 'block' : 'blocks'}` }];
    }
    if (target === ctx.data.resetSwitch?.target) return [{ id: 'reset', label: 'Reset', enabled: true, tooltip: 'Restore all colored felt blocks' }];
    if (target === ctx.data.crab) return [{ id: 'talk_to', label: 'Talk to', enabled: true, tooltip: 'Say hello' }];
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Enter', enabled: true, tooltip: 'Leave through the door' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.cuCell && verbId === 'clear') {
      popCell(ctx, target.cuCell.r, target.cuCell.c);
      return true;
    }
    if (target === ctx.data.resetSwitch?.target && verbId === 'reset') {
      resetBlocks(ctx);
      return true;
    }
    if (target === ctx.data.crab && verbId === 'talk_to') {
      ctx.say(target, `Hey! Hey! ${ctx.engine.pc?.label || 'Ur'}! I want to listen to some tunes! What do you have for me?`, 5000);
      return true;
    }
    if (target === ctx.data.door && verbId === 'enter') {
      exit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const left = remainingClearable(ctx.data.grid || []);
    const total = ctx.data.totalClearable || 1;
    return {
      text: ctx.data.phase === 'done' ? 'You found the exit!' : 'Clear connected colored felt blocks to carve a path to the purple door.',
      stats: [['blocks cleared', `${total - left}/${total}`], ['groups popped', ctx.data.clears || 0]],
    };
  },

  /** Ours: a plain jump rises 106 px and a block is 135, so here it clears one (the charcoal one by the door has no other way over). */
  physics() {
    return { jump: 1.18 };
  },

  onLeave() {
    return { leaveFlag: 'instance_exit_via_door' };
  },

  publish(ctx) {
    ctx.setData('cuRemaining', String(remainingClearable(ctx.data.grid || [])));
    ctx.setData('cuClears', String(ctx.data.clears || 0));
    ctx.setData('cuQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('cuPhase', ctx.data.phase || '');
  },

  autoplaySteps(ctx, mode) {
    return mode === 'door' ? ['clear', 'clear', 'clear'] : ['clear', 'clear', 'clear', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const layout = ctx.data.layout;
    await ctx.wait(450);
    // Pop three color clusters to carve an open path down to the door.
    for (const [r, c] of [[2, 2], [3, 0], [6, 7]]) {
      const before = remainingClearable(ctx.data.grid);
      popCell(ctx, r, c);
      ctx.step('clear', remainingClearable(ctx.data.grid) < before);
      await ctx.wait(350);
    }
    if (mode === 'door') return 'door';
    ctx.place(layout.door.x - 20, FLOOR);
    await ctx.wait(400);
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

function registerCellTargets(ctx) {
  for (const t of Object.values(ctx.data.cellTargets || {})) ctx.unregister(t);
  ctx.data.cellTargets = {};
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = ctx.data.grid[r][c];
      if (ch !== 'R' && ch !== 'Y' && ch !== 'B') continue;
      const felt = FELT[CODE_TO_FELT[ch]];
      const rect = cellRect(r, c);
      const hit = new ctx.PIXI.Graphics();
      hit.rect(-CELL / 2 + 2, -CELL_H / 2 + 2, CELL - 4, CELL_H - 4).fill({ color: 0xffffff, alpha: 0.001 });
      hit.x = rect.cx;
      hit.y = rect.cy;
      ctx.data.cellTargets[`${r}_${c}`] = ctx.register({
        classId: 'felt_block',
        label: `${felt.label} Felt Block`,
        subtitle: 'Clear connected blocks',
        sprite: hit,
        cuCell: { r, c },
      });
    }
  }
}

function popCell(ctx, row, col) {
  const res = clearGroup(ctx.data.grid, row, col);
  if (!res.cleared.length) return;
  ctx.data.grid = res.grid;
  ctx.data.clears = (ctx.data.clears || 0) + 1;
  const felt = FELT[res.color] || FELT.red;
  const rect = cellRect(row, col);
  ctx.sound('CLICK_SUCCESS', { volume: 0.5 });
  ctx.floatText(rect.cx, rect.cy - 20, `-${res.cleared.length} ${felt.label}!`, felt.css);
  syncPlatforms(ctx);
  syncVisuals(ctx);
}

function resetBlocks(ctx) {
  ctx.data.grid = initialGrid();
  ctx.data.clears = 0;
  syncPlatforms(ctx);
  syncVisuals(ctx);
  registerCellTargets(ctx);
  ctx.sound('CLICK_SUCCESS', { volume: 0.45 });
  ctx.place(ctx.data.layout.spawn.x, ctx.data.layout.spawn.y);
  ctx.toast('Colored felt blocks reset.', 1800);
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  if (!ctx.near(ctx.data.layout.door.x, ctx.data.layout.door.y, 160)) {
    ctx.toast('Walk up to the door first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.progress('instance_exit_via_door');
  ctx.solve();
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(400);
  await finale(ctx);
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}

export function finaleArtPlacement(viewW, viewH, floorTop, artH) {
  const top = Math.round(viewH * 0.04);
  const scale = (floorTop - top) / artH;
  return { scale, x: Math.round(viewW * 0.58), bottom: floorTop + Math.round(4 * scale) };
}

async function finale(ctx) {
  const { PIXI } = ctx;
  const cam = ctx.engine.camera;
  if (!cam || !PIXI) return;
  const page = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.rect(-40, -40, cam.w + 80, cam.h + 80).fill(0xffffff);
  page.addChild(bg);
  const player = ctx.engine.player;
  const feet = player ? player.y - cam.y : NaN;
  const floorTop = Number.isFinite(feet) ? Math.max(cam.h * 0.6, Math.min(cam.h - 48, Math.round(feet))) : cam.h - 48;
  const fl = feltRect(PIXI, cam.w + 80, cam.h - floorTop + 80, FELT_FLOOR);
  fl.x = -40;
  fl.y = floorTop;
  page.addChild(fl);
  const [file, w, h] = COLOR_UNBLOCKING_FILES[FINALE_ART];
  const art = new PIXI.Sprite(textureFromUrl(`${ART}${file}`));
  const { scale, x, bottom } = finaleArtPlacement(cam.w, cam.h, floorTop, h);
  anchorBottomCentre(art, 'deco');
  art.scale.set(scale);
  art.x = x;
  art.y = bottom;
  page.addChild(art);
  ctx.coverHud?.(true);
  page.alpha = 0;
  const follow = () => {
    const c = ctx.engine.camera;
    page.x = c.x;
    page.y = c.y;
  };
  follow();
  ctx.add(page, 900);
  const crab = ctx.data.crab;
  if (crab) {
    ctx.unregister(crab);
    if (crab.sprite && !crab.sprite.destroyed) crab.sprite.destroy();
    ctx.data.crab = null;
  }
  if (ctx.data.door) {
    ctx.unregister(ctx.data.door);
    ctx.data.door = null;
  }
  const playerZ = player ? player.zIndex : null;
  if (player) player.zIndex = 901;
  ctx.setData('cuFinale', `${FINALE_ART}:${Math.round(w * scale)}x${Math.round(h * scale)}`);
  const t0 = Date.now();
  while (Date.now() - t0 < FINALE_MS && !page.destroyed) {
    follow();
    page.alpha = Math.min(1, (Date.now() - t0) / 500);
    await ctx.wait(50);
  }
  if (player && !player.destroyed) player.zIndex = playerZ;
}

export const COLOR_ROOM_FACTS = Object.freeze({ W, H, FLOOR, CELL: OLD_CELL, PIT, JUMP_RISE, GRID_COLS, GRID_ROWS });
