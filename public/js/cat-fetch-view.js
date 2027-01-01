/**
 * The giant cat drawn to move (I1393; the rules and the poses' names: js/cat-fetch.js). Tiny Speck's own
 * sleeping cat (CC0, deco k04_sleepycat_01) is made of 48 shapes; assets/sprites/cat-fetch/cat.webp keeps them
 * as ten parts, each turned here about its own joint. Ours: the open eyes, a little fur at the neck and the poses.
 * Units are the drawing's own (991 x 399, y down); the root stands on the scenery's foot, at its size.
 */
import { WORLD_FONT_FAMILY } from './world-text.js?v=965e337a';
import { onLoaded, textureFromUrl } from './textures.js?v=fd83a729';
import { CAT_FETCH } from './cat-fetch.js?v=0bd67d82';

export const CAT_SHEET = 'assets/sprites/cat-fetch/cat.webp';
/** Part -> its cell in the sheet [x, y, w, h] and the corner it has in the drawing [dx, dy]. */
export const CAT_PARTS = Object.freeze({
  body: [2, 2, 466, 326, 249, 0], tail: [472, 2, 304, 316, 0, 79], cushion: [2, 332, 823, 272, 169, 128], head: [2, 608, 268, 249, 640, 41], arm: [274, 608, 229, 189, 566, 179],
  neck: [507, 608, 164, 168, 418, 136], far: [675, 608, 112, 165, 767, 197], dent: [791, 608, 204, 116, 610, 210], shut1: [2, 861, 51, 26, 693, 223], shut2: [57, 861, 8, 19, 838, 216],
});

const REST = Object.freeze({ hx: 0, hy: 0, hr: 0, arm: 0, ax: 0, ay: 0, tail: 0, lid: 1, pup: 9, wig: 0 });
/** How far each pose takes the parts: head (hx, hy, hr), near arm (ax, ay, arm), tail, eyelids (1 shut), pupils, wiggle. */
export const CAT_POSES = Object.freeze({
  sleep: {},
  peek: { hr: -4, hy: -10, lid: 0.5 },
  look: { hr: -10, hx: 10, hy: -92, tail: 22, lid: 0, pup: 15 },
  wiggle: { hr: 7, hx: 34, hy: -56, tail: 48, lid: 0, pup: 21, wig: 1, arm: -8, ax: 14 },
  wind: { hr: -20, hx: -6, hy: -128, tail: 55, lid: 0, pup: 21, arm: -96, ax: 62, ay: -52 },
  bat: { hr: 4, hx: 38, hy: -96, tail: 30, lid: 0, pup: 12, arm: -34, ax: 118, ay: -6 },
  pleased: { hr: -7, hx: 8, hy: -78, tail: 14, lid: 0.45, pup: 11 },
  nap: { hr: 5, hx: 16, hy: -6, arm: -16, ax: 64, ay: -6, tail: -4 },
});
const EASE = Object.freeze({ bat: 26, wind: 13 });
const NECKS = 8;
/** Where the ball lies under the paw while the cat naps on it. */
const NAP_BALL = Object.freeze({ x: 880, y: 272, size: 134 });
const EYES = Object.freeze([[718, 222, 25, 27, 1], [822, 214, 16, 24, 0.72]]);
const RAD = Math.PI / 180;

/** PURE: one step of the parts toward a pose. */
export function easeParts(parts, pose, dt) {
  const goal = { ...REST, ...CAT_POSES[pose] };
  const f = 1 - Math.exp(-(EASE[pose] || 6.5) * Math.max(0, dt));
  const out = {};
  for (const k of Object.keys(REST)) out[k] = parts[k] + (goal[k] - parts[k]) * f;
  return out;
}

export function createCatView(PIXI, { ballUrl = '' } = {}) {
  const { cat } = CAT_FETCH;
  const k = cat.w / 991;
  const root = new PIXI.Container();
  root.x = cat.x;
  root.y = cat.y;
  root._worldHitW = 300;
  root._worldHitH = 150;
  const draw = new PIXI.Container();
  draw.scale.set(k);
  draw.x = -cat.w / 2;
  draw.y = -cat.h;
  root.addChild(draw);
  const view = { root, parts: { ...REST }, pose: 'sleep', still: false, ready: false };
  let clock = 0;
  let blink = 3;
  let twitch = 0;
  let eyeKey = '';
  const g = {};

  const joint = (name, px, py, into) => {
    const box = new PIXI.Container();
    box.pivot.set(px, py);
    box.position.set(px, py);
    box.joint = [px, py];
    (into || draw).addChild(box);
    g[name] = box;
    return box;
  };
  const cell = (name, into) => {
    const [x, y, w, h, dx, dy] = CAT_PARTS[name];
    const s = new PIXI.Sprite(new PIXI.Texture({ source: textureFromUrl(CAT_SHEET).source, frame: new PIXI.Rectangle(x, y, w, h) }));
    s.x = dx;
    s.y = dy;
    into.addChild(s);
    return s;
  };

  function build() {
    if (root.destroyed || view.ready) return;
    cell('cushion', joint('cushion', 0, 0));
    cell('tail', joint('tail', 285, 105));
    cell('far', joint('far', 800, 215));
    cell('body', joint('body', 0, 290));
    g.necks = [];
    for (let i = 1; i <= NECKS; i += 1) g.necks.push(cell('neck', draw));
    const head = joint('head', 700, 200);
    cell('head', head);
    g.shut1 = cell('shut1', head);
    g.shut2 = cell('shut2', head);
    g.eyes = new PIXI.Graphics();
    head.addChild(g.eyes);
    cell('dent', joint('dent', 0, 0));
    if (ballUrl) {
      const tex = textureFromUrl(ballUrl);
      g.ball = new PIXI.Sprite(tex);
      onLoaded(tex, () => {
        g.ball.width = NAP_BALL.size;
        g.ball.height = NAP_BALL.size;
      }, { owner: g.ball });
      g.ball.x = NAP_BALL.x - NAP_BALL.size / 2;
      g.ball.y = NAP_BALL.y - NAP_BALL.size / 2;
      g.ball.visible = false;
      draw.addChild(g.ball);
    }
    cell('arm', joint('arm', 622, 215));
    g.zs = [0, 1, 2].map(() => {
      const z = new PIXI.Text({ text: 'z', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 84, fontWeight: '800', fill: 0x4b4a49 } });
      z.visible = false;
      draw.addChild(z);
      return z;
    });
    view.ready = true;
    place(null);
  }

  /** The open eyes: a pale eye, a big dark pupil that follows the ball, a lid in the cat's own grey. */
  function drawEyes(lid, pup, look) {
    const key = `${Math.round(lid * 20)}|${Math.round(pup * 2)}|${Math.round(look[0])}|${Math.round(look[1])}`;
    if (key === eyeKey) return;
    eyeKey = key;
    const e = g.eyes;
    e.clear();
    EYES.forEach(([x, y, rx, ry, m], i) => {
      if (i === 1 && view.pose === 'peek' && lid > 0.35) return;
      e.ellipse(x, y, rx + 3, ry + 3).fill(0x4b4a49);
      e.ellipse(x, y, rx, ry).fill(0xdfe08a);
      const r = Math.min(pup * m, rx - 3);
      const px = x + Math.max(r - rx + 1, Math.min(rx - r - 1, look[0] * m));
      const ph = Math.min(ry - 2, r * 1.3);
      const py = y + Math.max(ph - ry + 1, Math.min(ry - ph - 1, look[1]));
      e.ellipse(px, py, r, ph).fill(0x211c1a);
      e.ellipse(px - r * 0.35, py - ph * 0.4, r * 0.27, r * 0.32).fill(0xf4f1ea);
      if (lid > 0.03) {
        // The part of the eye above the lid's edge.
        const edge = -1 + 2 * Math.min(1, lid);
        const a = Math.acos(edge * -1);
        const pts = [];
        for (let n = 0; n <= 14; n += 1) {
          const q = -Math.PI / 2 - a + (2 * a * n) / 14;
          pts.push(x + Math.cos(q) * (rx + 1), y + Math.sin(q) * (ry + 1));
        }
        e.poly(pts).fill(0x686766);
      }
    });
  }

  function place(ballAt) {
    const p = view.parts;
    const t = clock;
    const live = view.still ? 0 : 1;
    const up = Math.min(1, -p.hy / 60);
    const breath = live * Math.sin(t * 1.7) * (1 - up * 0.5);
    const wx = live * Math.sin(t * 17) * 7 * p.wig;
    const set = (name, rot, dx, dy) => {
      const b = g[name];
      b.position.set(b.joint[0] + dx, b.joint[1] + dy);
      b.rotation = rot * RAD;
    };
    set('tail', p.tail + live * Math.sin(t * (up > 0.5 ? 3.2 : 1)) * (2 + 7 * up), wx, 0);
    set('far', 0, p.hx * 0.3, Math.max(-16, p.hy * 0.12));
    set('body', 0, wx, 0);
    g.body.scale.y = 1 + breath * 0.012;
    const hx = p.hx + wx * 0.4;
    const hy = p.hy + breath * 1.6;
    g.necks.forEach((s, i) => {
      const u = (i + 1) / (NECKS + 1);
      s.visible = p.hy < -14;
      s.x = CAT_PARTS.neck[4] + 140 + u * (hx + 95);
      s.y = CAT_PARTS.neck[5] - 25 + u * hy;
    });
    set('head', p.hr + (twitch > 0 ? live * Math.sin(twitch * 40) * 1.6 : 0), hx, hy);
    const lid = blink > 0 && blink < 0.13 && p.lid < 0.5 ? 1 : p.lid;
    const shut = lid > 0.93;
    g.shut1.visible = shut;
    g.shut2.visible = shut || (view.pose === 'peek' && lid > 0.35);
    g.eyes.visible = !shut;
    if (!shut) {
      let look = [3, 1];
      if (ballAt) {
        const bx = (ballAt.x - (cat.x - cat.w / 2)) / k - (760 + hx);
        const by = (ballAt.y - (cat.y - cat.h)) / k - (200 + hy);
        const a = Math.atan2(by, bx);
        look = [Math.cos(a) * 7, Math.sin(a) * 7];
      }
      drawEyes(lid, p.pup, look);
    }
    g.dent.visible = p.hy > -5 && p.ax < 20;
    set('arm', p.arm, p.ax + wx * 0.5, p.ay);
    if (g.ball) g.ball.visible = view.pose === 'nap' || (view.pose === 'pleased' && view.keeps === true);
    const asleep = (view.pose === 'sleep' || view.pose === 'nap') && p.lid > 0.93;
    g.zs.forEach((z, i) => {
      z.visible = asleep;
      if (!asleep) return;
      const q = view.still ? 0.25 + i * 0.25 : (t * 0.35 + i / 3) % 1;
      z.alpha = Math.sin(q * Math.PI) * 0.8;
      z.scale.set(0.5 + q * 0.5);
      z.x = 850 + q * 90 + Math.sin(q * 6) * 14;
      z.y = -40 - q * 150;
    });
  }

  /** dtMs later, in `pose`, looking at `ballAt` (street px) when its eyes are open. */
  view.step = (dtMs, pose, ballAt = null, { keeps = false } = {}) => {
    const dt = Math.min(0.1, Math.max(0, dtMs / 1000));
    clock += dt;
    twitch = Math.max(0, twitch - dt);
    blink -= dt;
    if (blink <= 0) blink = 3.4;
    if (pose !== view.pose) {
      if (pose === 'peek') twitch = 0.5;
      view.pose = pose;
      eyeKey = '';
    }
    view.keeps = keeps;
    view.parts = view.still ? { ...REST, ...CAT_POSES[pose] } : easeParts(view.parts, pose, dt);
    if (view.ready) place(ballAt);
  };
  view.twitch = () => { twitch = 0.6; };

  const sheet = textureFromUrl(CAT_SHEET);
  onLoaded(sheet, build, { owner: root });
  return view;
}
