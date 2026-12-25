/**
 * Chimney smoke (idea I766, #1791, ours; Austin 2026-12-24, the mockup in research/ideas/chimney-smoke-2026-12-24:
 * soft puffs, a wisp). Glitch's chimneys were part of each house's picture and never smoked. A chimney smokes while
 * the player who owns the house is signed in (js/home-front.js knows who is).
 *
 * This is the drawing: where the chimneys are, and a wisp of puffs from each. Four puffs are drawn once on a canvas
 * in the art's own flat two-tone style, by day and by night. A chimney has PUFFS sprites and no more, used over and
 * over; where each one is comes from the clock alone, so nothing is kept from frame to frame.
 */

/** The mockup drew its pictures at 1.2 px per world px. */
const MOCK = 1 / 1.2;

/** The mockup's wisp, in seconds and world px. */
export const WISP = Object.freeze({
  life: 5.4,
  gap: 1.05,
  rise: 92 * MOCK,
  grow: 34 * MOCK,
  drift: 42 * MOCK,
  sway: 5 * MOCK,
  below: 4 * MOCK,
  big: 1.18 * 1.35,
  alpha: 0.92,
});

/** The most puffs one chimney ever has in the air. */
export const PUFFS = Math.ceil(WISP.life / WISP.gap) + 1;

/**
 * The chimneys, by picture (a house piece's file, js/home-house-art.js; a Tower's, js/home-tower-art; a lot house's or
 * a treehouse's deco): [x, y, wide], the middle of the opening and how wide a puff starts, in 1x art px from the
 * picture's top-left corner. Five of the Cottage's seven chimneys (not the tree branch, nor none), the Adobe Tower's curved
 * one, the Stone Tower's three slate roofs, three treehouses and seven lot houses; and the stone chimney that closes the
 * Cottage's roof top, over its rooms (js/house-roof-top.js; no other style's ends in a chimney).
 */
export const CHIMNEYS = Object.freeze({
  cottage_chimney_1: [[18, 13, 16]],
  cottage_chimney_2: [[32, 7, 22]],
  cottage_chimney_4: [[33, 5, 11], [66, 5, 11]],
  cottage_chimney_5: [[33, 5, 11], [66, 5, 11]],
  cottage_chimney_6: [[33, 5, 11], [66, 5, 11]],
  adobe_floor_top_2: [[22, 6, 12.5]],
  base_floor_top_3: [[80, 4, 24], [220, 4, 24]],
  base_floor_top_4: [[80, 4, 24], [220, 4, 24]],
  base_floor_top_7: [[80, 4, 24], [220, 4, 24]],
  door_asset_treehouse_05: [[152, 11, 18]],
  door_asset_treehouse_07: [[327, 19, 19]],
  door_asset_treehouse_08: [[332, 16, 20]],
  door_asset_house_large_01: [[367, 46, 13]],
  door_asset_house_large_02: [[361, 51, 13]],
  door_asset_house_large_03: [[346, 50, 13]],
  door_asset_house_large_04: [[363, 43, 13]],
  door_asset_house_large_05: [[361, 50, 13]],
  door_asset_house_medium_04: [[104, 12, 20]],
  door_asset_house_small_01: [[88, 13, 13]],
  roof_top_cottage_right: [[115, 4, 26]],
});

/** PURE: a picture's name without its folder, density and extension. */
export function pictureName(file) {
  return String(file || '').split('?')[0].split('/').pop().replace(/(@[\d.]+x)?\.(webp|png)$/, '');
}

/**
 * PURE: puff `i` of a wisp at `t` seconds: { x, y (world px from the chimney's opening), size, alpha, turn }, or null
 * when it is not in the air. `wide` is how wide a puff starts, `dir` which way the air goes.
 */
export function puffAt(i, t, wide, dir = 1, W = WISP) {
  const age = t - i * W.gap;
  if (age < 0 || age >= W.life) return null;
  const u = age / W.life;
  const k = ((((i * 7919) % 97) + 97) % 97) / 97;
  return {
    x: dir * (u * u * W.drift + Math.sin(age * 1.1 + k * 6) * W.sway * u),
    y: W.below - W.rise * (1 - (1 - u) ** 1.35),
    size: (wide * 0.8 + u * W.grow) * W.big * (0.85 + k * 0.3),
    alpha: Math.min(1, u * 7) * (1 - u) ** 1.15 * W.alpha,
    turn: dir * ((k - 0.5) * 0.8 + u * 0.5),
  };
}

/** PURE: the puffs that can be in the air at `t`, oldest first (a number each, that puff's own for good). */
export function puffsAt(t, W = WISP) {
  const out = [];
  for (let i = Math.floor((t - W.life) / W.gap) + 1; i <= Math.floor(t / W.gap); i++) out.push(i);
  return out;
}

/** PURE: when a still wisp is caught (less motion, Lite graphics): the lower, smaller puffs only. */
export const STILL_AT = 100 * WISP.gap + 0.55;
const STILL_PUFFS = 3;

/**
 * The puffs' colours, [shade, light]. The night wash lies over the houses (js/night-tint.js multiplies what is under
 * it), so the night puffs are the mockup's night colours with that taken back out.
 */
const DAY = ['#c9ccd6', '#ffffff'];
const NIGHT = ['#adb8d7', '#eaf3ff'];

const sheets = new WeakMap();

/** One puff, drawn as the mockup drew it: seven lobes, their undersides in shade. */
function drawPuff(doc, seed, [shade, light]) {
  const c = doc.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext?.('2d');
  if (!g) return null;
  let r = seed * 9301 + 49297;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const lobes = [[64, 66, 31]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + rnd() * 0.7;
    lobes.push([64 + Math.cos(a) * 25, 64 + Math.sin(a) * 21, 14 + rnd() * 9]);
  }
  const dots = (color, dx, dy, k) => {
    g.fillStyle = color;
    for (const [x, y, z] of lobes) {
      g.beginPath();
      g.arc(x + dx, y + dy, z * k, 0, 7);
      g.fill();
    }
  };
  g.filter = 'blur(2.5px)';
  dots(shade, 0, 4, 1);
  g.globalCompositeOperation = 'source-atop';
  dots(light, -3, -5, 0.9);
  return c;
}

function sheet(PIXI) {
  let s = sheets.get(PIXI);
  if (s) return s;
  const doc = globalThis.document;
  const set = (colors) => [1, 2, 3, 4].map((seed) => {
    const c = doc?.createElement ? drawPuff(doc, seed, colors) : null;
    return c ? PIXI.Texture.from(c) : PIXI.Texture?.WHITE || PIXI.Texture?.EMPTY;
  });
  sheets.set(PIXI, s = { day: set(DAY), night: set(NIGHT) });
  return s;
}

/**
 * The smoke of one house: `mouths` [{ x, y, wide }] in `layer`'s own px. Nothing is made until the first puff.
 * draw(t, { from, until, night, dir }): puffs born before `from` or after `until` are not there, so smoke starts from
 * the chimney and, stopped, drifts off. Answers how many puffs show.
 */
export function chimneySmoke(PIXI, layer, mouths) {
  const pools = mouths.map(() => []);
  const born = mouths.map(() => new Map());
  const hide = () => pools.forEach((p) => p.forEach((s) => (s.visible = false)));
  const put = (m, slot, i, p, tex) => {
    const pool = pools[m];
    let s = pool[slot];
    if (!s) {
      s = new PIXI.Sprite(tex);
      s.anchor.set(0.5);
      s.eventMode = 'none';
      layer.addChild(s);
      pool[slot] = s;
    }
    if (s.texture !== tex) s.texture = tex;
    s.x = mouths[m].x + p.x;
    s.y = mouths[m].y + p.y;
    s.width = s.height = p.size;
    s.rotation = p.turn;
    s.alpha = p.alpha;
    s.visible = p.alpha > 0.004;
    return s.visible ? 1 : 0;
  };
  return {
    hide,
    draw(t, { from = -Infinity, until = Infinity, night = false, dir = 1 } = {}) {
      const tex = sheet(PIXI);
      let n = 0;
      mouths.forEach((mouth, m) => {
        // Two chimneys side by side do not puff together.
        const tm = t + m * 0.47;
        const live = puffsAt(tm);
        const seen = new Set();
        for (const i of live) {
          const slot = ((i % PUFFS) + PUFFS) % PUFFS;
          const at = i * WISP.gap - m * 0.47;
          const p = at >= from && at <= until ? puffAt(i, tm, mouth.wide, dir) : null;
          if (!p) continue;
          seen.add(slot);
          // A puff keeps the light it was born in, so dusk comes up the wisp and nothing changes in the air.
          if (born[m].get(slot)?.i !== i) born[m].set(slot, { i, night });
          const set = born[m].get(slot).night ? tex.night : tex.day;
          n += put(m, slot, i, p, set[((i % 4) + 4) % 4]);
        }
        pools[m].forEach((s, slot) => {
          if (s && !seen.has(slot)) s.visible = false;
        });
      });
      return n;
    },
    still({ night = false, dir = 1 } = {}) {
      const tex = sheet(PIXI);
      const set = night ? tex.night : tex.day;
      hide();
      let n = 0;
      mouths.forEach((mouth, m) => puffsAt(STILL_AT).slice(-STILL_PUFFS).forEach((i) => {
        const p = puffAt(i, STILL_AT, mouth.wide, dir);
        if (p) n += put(m, ((i % PUFFS) + PUFFS) % PUFFS, i, p, set[((i % 4) + 4) % 4]);
      }));
      return n;
    },
  };
}
