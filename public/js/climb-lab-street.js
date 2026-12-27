/**
 * CLIMB LAB street (lane climblab, ours): builds the lab's street JSON from its data
 * (public/assets/lab/climb-lab.json, the wall's profile). PURE: no Pixi, no DOM.
 *
 * World space as every street: x from bounds.l, y up is negative, the ground line at y 0. The street is
 * tall and narrow (1100 x 7200): ground on the left, the rock wall rising from x ~600 into the clouds,
 * the summit ledge at the top right. The street holds what the game's own renderer draws: the sky's
 * gradient, far mountains and clouds as parallax layers (Tiny Speck's CC0 alpine and cloud decos, as
 * Haraiva's streets use them), the ground's ledge and plants, the summit's cairn and flag (our art),
 * and the floors and walls the avatar stands on. The rock itself (its fill, the edge pieces along the
 * profile, holds and anchors) is drawn by js/features/climb-lab-feature.js from the same profile.
 *
 * It has no signposts and no hub: nothing in the world links to it (tests/climb-lab.test.js).
 */
import { buildProfile, CLIMB_LAB_TSID } from './climb-lab.js?v=c06c8072';

export const CLIMB_LAB_HUB_ID = 'lab';
const MADE = 'assets/sprites/made/climb-lab/';

/** World y of a height above the ground line. */
const wy = (h) => -Number(h);

/** PURE: the lab's street bounds from its data: the ground line at world y 0, `-groundY` px of earth under it. */
export function climbLabBounds(data) {
  const b = -Number(data.groundY || 0);
  return { l: 0, r: Number(data.width), t: b - Number(data.height), b };
}

/** PURE: the floors: the ground left of the wall, every ledge segment, the summit. World space. */
export function climbLabPlatforms(data, profile = buildProfile(data)) {
  const W = Number(data.width);
  const pts = data.profile;
  const out = [{ id: 'plat_ground', x1: 0, y1: 0, x2: Number(pts[0][0]), y2: 0, pc_perm: -1, item_perm: -1 }];
  for (const seg of profile.segs) {
    if (seg.kind !== 'ledge') continue;
    const a = pts[seg.i];
    const z = pts[seg.i + 1];
    out.push({ id: `plat_ledge_${seg.i}`, x1: Number(a[0]), y1: wy(a[1]), x2: Number(z[0]), y2: wy(z[1]), pc_perm: -1, item_perm: -1 });
  }
  const top = pts[pts.length - 1];
  out.push({ id: 'plat_summit', x1: Number(top[0]), y1: wy(top[1]), x2: Number(data.summit?.to ?? W), y2: wy(top[1]), pc_perm: -1, item_perm: -1 });
  return out;
}

/** PURE: the walls the avatar walks into: the foot of the wall, and the face rising from each ledge's far end. */
export function climbLabBarriers(data, profile = buildProfile(data)) {
  const pts = data.profile;
  const out = [{ id: 'wall_base', x: Number(pts[0][0]), y: wy(240), h: 240, pc_perm: null }];
  for (const seg of profile.segs) {
    // No face rises from the summit's far end: a wall there stopped you walking back off the top
    // (Austin 2026-12-18, "an invisible wall here preventing me from walking off the ledge").
    if (seg.kind !== 'ledge' || seg.i === profile.segs.length - 1) continue;
    const z = pts[seg.i + 1];
    out.push({ id: `wall_ledge_${seg.i}`, x: Number(z[0]), y: wy(Number(z[1]) + 140), h: 140, pc_perm: null });
  }
  return out;
}

const deco = (sprite, x, y, w, h, z = 1, extra = {}) => ({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z, r: 0, ...extra });

/** PURE: the lab's street JSON (registerDraftStreets takes it as a draft street on this page only). */
export function climbLabStreet(data) {
  const profile = buildProfile(data);
  const W = Number(data.width);
  const H = Number(data.height);
  const bounds = climbLabBounds(data);
  const groundScreen = H + Number(data.groundY || 0);
  const band = data.cloudBand || { from: 4300, to: 5250 };
  const top = data.profile[data.profile.length - 1];
  const summitTo = Number(data.summit?.to ?? W);

  // Far sky (slides least): distant blue mountains at the foot, high wisps far up.
  const skyH = 2200;
  const sky = {
    id: 'climblab_sky', name: 'sky', z: -3, w: W, h: skyH,
    filters: { tintColor: 31462, tintAmount: 30, blur: 4, saturation: -30 },
    decos: [
      deco('mountain_blue_1', W * 0.3, skyH, 1300, 434, 1),
      deco('mountain_blue_1', W * 0.85, skyH + 30, 1100, 367, 2, { flip: true }),
      deco('clouds_bg_middleplus_01a_newxp', W * 0.5, skyH * 0.62, 1300, 271, 3),
      deco('clouds_bg_middleplus_01b_newxp', W * 0.2, skyH * 0.4, 560, 215, 4),
      deco('clouds_bg_middleplus_01b_newxp', W * 0.8, skyH * 0.22, 520, 200, 5, { flip: true }),
    ],
  };
  // Distant range: snowy peaks that slide by as you climb.
  const farH = 4200;
  const far = {
    id: 'climblab_far', name: 'distant', z: -2, w: W, h: farH,
    filters: { tintColor: 2201599, tintAmount: 45, blur: 2, saturation: -30, brightness: 12 },
    decos: [
      deco('craggyMountain_background_01', W * 0.22, farH, 620, 784, 1),
      deco('cone_top_snow_01a_al1', W * 0.7, farH - 260, 700, 588, 2),
      deco('craggyMountain_background_01', W * 0.95, farH - 700, 420, 531, 3, { flip: true }),
      // Real clouds (the k03_backgroundcloud pieces are Tiny Speck's graph-paper cut-outs, not clouds).
      deco('cloud_fluffy_1', W * 0.55, farH * 0.45, 640, 360, 4),
      deco('clouds_bg_middleplus_01a_newxp', W * 0.2, farH * 0.3, 900, 190, 5),
      deco('cloud_fluffy_2', W * 0.75, farH * 0.15, 620, 244, 6, { flip: true }),
    ],
  };
  // Clouds near the wall: in the band the climb passes through, behind the rock (z -1 slides a little).
  const nearH = H;
  const near = {
    id: 'climblab_clouds', name: 'clouds', z: -1, w: W, h: nearH,
    filters: {},
    decos: [],
  };
  const sy = (h) => groundScreen - h;
  for (let h = band.from, i = 0; h <= band.to; h += 190, i += 1) {
    const left = i % 2 === 0;
    near.decos.push(deco(i % 3 === 0 ? 'cloud_fluffy_2' : 'cloud_fluffy_1', left ? W * 0.22 : W * 0.62, sy(h), i % 3 === 0 ? 640 : 520, i % 3 === 0 ? 252 : 293, 10 + i, left ? {} : { flip: true }));
  }
  // A big soft cloud just under the summit (not k03_cloud_01: that one hangs on a rope).
  near.decos.push(deco('cloud_fluffy_2', W * 0.4, sy(band.to + 900), 900, 354, 3));
  // In front of everything: a few thin wisps across the band, so the climb goes up through cloud.
  const fore = {
    id: 'climblab_wisps', name: 'wisps', z: 1, w: W, h: H,
    filters: {},
    decos: [
      deco('clouds_bg_middleplus_01a_newxp', W * 0.35, sy(band.from + 220), 1200, 250, 1),
      deco('clouds_bg_middleplus_01b_newxp', W * 0.75, sy(band.from + 620), 620, 238, 2, { flip: true }),
      // Kept under ledge 4 (band.to), so the rest stop over the cloud stays clear.
      deco('clouds_bg_middleplus_01a_newxp', W * 0.5, sy(band.to - 420), 1100, 230, 3, { flip: true }),
    ],
  };
  // The street's own ground: the starting ledge, rocks and alpine plants (world space).
  const base = data.profile[0];
  const mid = {
    id: 'middleground', name: 'middleground', z: 0, w: W, h: H,
    decos: [
      deco('platform_horizontal_ledge_mountaineering_01a_al1', Number(base[0]) * 0.5, 120, Number(base[0]) + 240, 160, 2),
      deco('rock_snowy_1a_al1', 70, 6, 150, 110, 5),
      deco('mountain_flora_01a_al1', 260, 4, 109, 83, 6),
      deco('mountain_flora_01c_al1', 420, 3, 124, 39, 7),
      deco('mountain_bonsai_01a_al1', 520, 2, 70, 60, 8),
      // Kept clear of the foot of the wall, where the climber stands to rope up.
      deco('rock_rubble_01a_al1', Number(base[0]) - 250, 10, 150, 74, 9),
      // The summit (our own art: tools/climb-art).
      deco('summit_cairn', Number(top[0]) + 70, wy(top[1]) + 2, 70, 84, 20, { src: `${MADE}summit_cairn@3x.webp` }),
      deco('summit_flag', Math.min(summitTo - 40, Number(top[0]) + 130), wy(top[1]) + 2, 56, 120, 21, { src: `${MADE}summit_flag@3x.webp` }),
    ],
  };
  return {
    source: 'ours: the climb lab (js/climb-lab-street.js from assets/lab/climb-lab.json), never part of the world',
    tsid: data.tsid || CLIMB_LAB_TSID,
    label: data.label || 'Climb Lab',
    hubId: CLIMB_LAB_HUB_ID,
    hubName: data.hubName || 'Lab',
    lab: 'climb',
    bounds,
    gradient: data.gradient || { top: '2C6FB8', bottom: 'CDEBF7' },
    platforms: climbLabPlatforms(data, profile),
    barriers: climbLabBarriers(data, profile),
    ladders: [],
    signposts: [],
    layers: [sky, far, near, mid, fore],
    ownLight: true,
    noEcology: true,
  };
}

/** PURE: the spawn point in screen space (the street's top-left origin). */
export function climbLabSpawn(data) {
  const H = Number(data.height);
  const groundScreen = H + Number(data.groundY || 0);
  return { x: Number(data.spawn?.x ?? 150), y: groundScreen - Number(data.spawn?.h ?? 0) };
}

/**
 * PURE: what stands on and hangs off the wall, by height (Austin 2026-12-17, "feel done": the climb
 * passes places). Profile space (the street's top-left origin, y down), each piece's bottom centre at
 * x, y unless `anchor` says otherwise, `r` in radians. Tiny Speck's CC0 al1 alpine set, the newxp
 * camp pieces and our cairn. js/features/climb-lab-feature.js draws them over the ledge tops.
 *
 *  - Rest stops (the ledges): a cairn on each small one; a camp (tent and fire) on ledge 2; a bench on
 *    ledge 4, the first ledge over the cloud.
 *  - Below the cloud: grass tufts on the slabs, plants hanging from the overhangs' lips, a bonsai.
 *  - Above it: icicles under the lips, snow on the ledges and the summit.
 */
export function climbLabLandmarks(profile, { snowFrom = 5250, groundY = 0 } = {}) {
  const out = [];
  const add = (sprite, x, y, w, h, extra = {}) => out.push({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), r: 0, anchor: [0.5, 1], ...extra });
  const hOf = (y) => groundY - y;
  const segs = profile.segs;
  const last = segs.length - 1;
  // A bonsai holding on to the high slab, under the cloud (the leaning wall's top); no tuft beside it.
  const bonsai = segs.find((g) => g.kind === 'slab' && hOf(g.ay) > 3800 && hOf(g.ay) < snowFrom - 600);
  let lips = 0;
  let tufts = 0;
  for (const seg of segs) {
    const a = { x: seg.ax, y: seg.ay };
    const b = { x: seg.ax + seg.tx * seg.len, y: seg.ay + seg.ty * seg.len };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const snowy = hOf(mid.y) >= snowFrom;
    const along = Math.atan2(seg.ty, seg.tx);
    if (seg.kind === 'ledge' && seg.i !== last) {
      const wide = seg.len > 140;
      const at = (k) => ({ x: a.x + seg.tx * seg.len * k, y: a.y + seg.ty * seg.len * k });
      if (wide && !snowy) {
        const tent = at(0.72);
        const fire = at(0.3);
        add('juju_grandma_tent_01a_al1', tent.x, tent.y + 4, 150, 119);
        add('juju_grandma_campfire_01a_al1', fire.x, fire.y + 6, 58, 58);
      } else if (wide) {
        const bench = at(0.62);
        add('bench', bench.x, bench.y + 3, 112, 29);
        add('snow_drift_01a_al1', at(0.2).x, at(0.2).y + 6, 90, 26);
      } else {
        const c = at(0.62);
        add('summit_cairn', c.x, c.y + 2, 30, 36, { src: `${MADE}summit_cairn@3x.webp` });
        if (!snowy) add('mountain_flora_01g_al1', at(0.2).x, at(0.2).y + 4, 48, 22);
        else add('snow_drift_01b_al1', at(0.2).x, at(0.2).y + 5, 60, 20);
      }
      continue;
    }
    if (seg.kind === 'slab' && seg.len > 90 && !snowy && seg !== bonsai) {
      const k = tufts++ % 2;
      add(k ? 'mountain_flora_01b_al1' : 'mountain_flora_01d_al1', mid.x, mid.y + 3, k ? 64 : 80, k ? 35 : 19, { r: along });
    }
    if (seg.kind === 'overhang' && segs[seg.i + 1]?.kind !== 'overhang') {
      // The lip: where an overhang turns back to climbable rock. Something hangs from it into the air.
      if (snowy) {
        add('icicle_1a_al1', b.x + 6, b.y - 4, 22, 58, { anchor: [0.5, 0.04] });
        add('icicle_1b_al1', b.x + 30, b.y - 2, 16, 42, { anchor: [0.5, 0.04] });
      } else {
        const k = lips++ % 2;
        add(k ? 'draping_plant_01b_al1' : 'draping_plant_01a_al1', b.x + 22, b.y - 6, k ? 104 : 76, k ? 83 : 100, { anchor: [0.5, 0.06] });
      }
    }
  }
  if (bonsai) add('mountain_bonsai_01b_al1', bonsai.ax + bonsai.tx * bonsai.len * 0.5 - 6, bonsai.ay + bonsai.ty * bonsai.len * 0.5 + 8, 84, 77);
  // Snow on the summit.
  const top = profile.points[profile.points.length - 1];
  add('snow_bush_01a_al1', top.x + 115, top.y + 6, 92, 54);
  add('snow_drift_01a_al1', top.x + 30, top.y + 5, 70, 20);
  return out;
}
