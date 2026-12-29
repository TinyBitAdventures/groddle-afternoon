/**
 * The Greenhouse Wall's live view (idea I887, js/greenhouse-wall.js): the sky behind its panes, painted from the
 * same palette as the greenhouse ceiling's, and its hills and clouds tinted by it. Painted once when the room is
 * drawn and again only when the clock has changed the sky (greenhouseViewKey): nothing moves between.
 */

import { greenhouseSkyAt, greenhouseSkyPatches, greenhouseViewKey, greenhouseViewLight } from './greenhouse-wall.js?v=00000000';

const BANDS = 48;

/**
 * One room's views. `palette(look)` its sky (homes-feature.js greenhouseSkyPalette, the room's own colours in it),
 * `own` a Bog apartment's glass sky or null. `dress(row, view)` takes a view row (greenhouseRows) as the room drew
 * it and gives back what to add in its place; `paint(look)` follows the clock.
 */
export function createGreenhouseViews(PIXI, palette, { look = null, own = null } = {}) {
  const skies = [];
  const lit = [];
  let pal = palette(look);
  let key = greenhouseViewKey(pal, own);
  const light = ({ view, kind }) => {
    const L = greenhouseViewLight(pal, own);
    view.tint = kind === 'sky' ? pal.mid : kind === 'clouds' ? L.cloud : L.hills;
    if (kind === 'clouds') view.alpha = L.cloudAlpha;
  };
  return {
    get size() { return lit.length; },
    dress(row, view) {
      const entry = { view, kind: row.view };
      lit.push(entry);
      light(entry);
      if (row.view !== 'sky') return view;
      const sky = new PIXI.Graphics();
      sky.label = 'greenhouse-wall-sky';
      sky.eventMode = 'none';
      const spot = { g: sky, row, yAt: heights(row) };
      skies.push(spot);
      paintSky(spot, pal);
      const both = new PIXI.Container();
      both.label = 'greenhouse-wall-view';
      both.addChild(view, sky);
      return both;
    },
    paint(next) {
      if (!lit.length) return false;
      pal = palette(next);
      const now = greenhouseViewKey(pal, own);
      if (now === key) return false;
      key = now;
      for (const spot of skies) if (!spot.g.destroyed) paintSky(spot, pal);
      for (const entry of lit) if (!entry.view.destroyed) light(entry);
      return true;
    },
  };
}

/** Where a height of the drawn piece (0..1) is in the room: straight down it, or an apartment's strips (apartment-style.js aptStrips). */
function heights(row) {
  if (!Array.isArray(row.strips)) return (f) => row.y + row.h * f;
  return (f) => {
    const s = row.strips.find((r) => f <= r.sy1) || row.strips[row.strips.length - 1];
    return s.y + ((Math.max(s.sy0, Math.min(s.sy1, f)) - s.sy0) / (s.sy1 - s.sy0 || 1)) * s.h;
  };
}

function paintSky({ g, row, yAt }, pal) {
  g.clear();
  const xAt = (f) => row.x + row.w * (row.flip ? 1 - f : f);
  for (const p of greenhouseSkyPatches(row.frame)) {
    const y0 = (v) => yAt(p.top0 + (p.foot0 - p.top0) * v);
    const y1 = (v) => yAt(p.top1 + (p.foot1 - p.top1) * v);
    const [x0, x1] = [xAt(p.x0), xAt(p.x1)];
    for (let i = 0; i < BANDS; i += 1) {
      const a = (p.v1 * i) / BANDS;
      // Each runs a little under the next, so no line shows between two.
      const b = Math.min(p.v1, (p.v1 * (i + 1)) / BANDS + 0.004);
      g.poly([x0, y0(a), x1, y1(a), x1, y1(b), x0, y0(b)]).fill({ color: greenhouseSkyAt(pal, (a + b) / 2 / 0.62), alpha: 1 });
    }
    if (!(pal.stars > 0)) continue;
    const seed = Math.round(row.x / 150) * 7;
    for (let i = 0; i < 16; i += 1) {
      const u = ((seed + i * 37) % 97) / 97;
      const v = 0.04 + (((seed * 3 + i * 53) % 89) / 89) * Math.min(0.5, p.v1 - 0.06);
      const y = y0(v) + (y1(v) - y0(v)) * u;
      g.circle(x0 + (x1 - x0) * (0.05 + u * 0.9), y, i % 4 === 0 ? 1.5 : 0.95).fill({ color: pal.starColor ?? 0xf4f8ff, alpha: pal.stars * (i % 2 ? 0.55 : 0.85) });
    }
  }
}
