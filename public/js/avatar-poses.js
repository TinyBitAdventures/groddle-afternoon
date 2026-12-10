/**
 * Sitting, lying down and napping (ours: Glitch had no sit or lie pose; players asked many
 * times, ideas I353 and I241). Each pose is Tiny Speck's own vector avatar, its bones turned at
 * the hips, knees, ankles, shoulders, elbows and neck, the whole body tipped for lying: the
 * showcase page built from the game's avatar parts (Austin 2026-12-09, "a code only approach").
 *
 * The poses are baked like every other avatar sheet (js/avatar-compositor.js): a pose frame is a
 * made-up frame number (POSE_FRAMES, 9001 up) on the sheets 'sit', 'lie' and 'nap'
 * (js/avatar-anims.js SHEET_FRAMES), drawn by drawListFor with posedDrawList. Few frames: the
 * pose with its eyes open, half shut and shut (the blink and the nap's closed eyes); breathing is
 * a small stretch of the sprite at runtime.
 *
 * Every pose frame is placed in its cell so its contact point is the standing feet (the anchor
 * every sheet shares, avatar-compositor sheetLayout): a sitter's seat (under the hips, where the
 * body meets the seat line) or a lier's head end on the line they lie on. The game puts the
 * sprite's anchor on the furniture's seat line (js/sit-lie.js) and the pose lands on it for any
 * look.
 *
 * Pure maths (no DOM): the offline build, the browser bake and the tests share it.
 */
import { frameDrawList, mulM } from './avatar-rig.js?v=4bcbfc6e';

const D2R = Math.PI / 180;
const rotM = (deg, px = 0, py = 0) => {
  const r = deg * D2R;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, px - (c * px - s * py), py - (s * px + c * py)];
};
const scaleAbout = (sx, sy, px, py) => [sx, 0, 0, sy, px - sx * px, py - sy * py];
const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** The body's pivot in rig units (between the hips). */
export const HIP_PIVOT = Object.freeze([-5.5, 30]);
/** Rig px a sitter sinks into a cushion (the body below the seat line). */
export const SEAT_SINK = 1.2;

/** Which rig rows move with which bone. */
const GROUPS = {
  thC: ['N:sideLegUpperClose_mc', 'C:sidePantsUpperCloseContainer_mc'],
  shC: ['N:sideLegLowerClose_mc', 'C:sidePantsLowerCloseContainer_mc'],
  ftC: ['N:sideFootClose_mc', 'C:sidePantsFootCloseContainer_mc', 'C:sideShoeCloseContainer_mc', 'C:sideShoeUpperCloseContainer_mc', 'C:sideToeCloseContainer_mc', 'C:sideBootFootCloseContainer_mc', 'C:sideBootUpperCloseContainer_mc'],
  thO: ['N:sideLegUpperOffside_mc', 'C:sidePantsUpperOffsideContainer_mc'],
  shO: ['N:sideLegLowerOffside_mc', 'C:sidePantsLowerOffsideContainer_mc'],
  ftO: ['N:sideFootOffside_mc', 'C:sidePantsFootOffsideContainer_mc', 'C:sideShoeOffsideContainer_mc', 'C:sideShoeUpperOffsideContainer_mc', 'C:sideToeOffsideContainer_mc', 'C:sideBootFootOffsideContainer_mc', 'C:sideBootUpperOffsideContainer_mc'],
  auC: ['N:sideArmUpperClose_mc', 'C:sideGloveSleeveUpperCloseContainer_mc', 'C:sideShirtSleeveUpperCloseContainer_mc', 'C:sideDressSleeveUpperCloseContainer_mc', 'C:sideCoatSleeveUpperCloseContainer_mc'],
  alC: ['N:sideArmLowerClose_mc', 'C:sideGloveSleeveLowerCloseContainer_mc', 'C:sideShirtSleeveLowerCloseContainer_mc', 'C:sideDressSleeveLowerCloseContainer_mc', 'C:sideCoatSleeveLowerCloseContainer_mc'],
  hdC: ['N:sideHandClose_mc', 'C:sideGloveCloseContainer_mc', 'C:sideRingCloseContainer_mc'],
  auO: ['N:sideArmUpperOffside_mc', 'C:sideShirtSleeveUpperOffsideContainer_mc', 'C:sideDressSleeveUpperOffsideContainer_mc', 'C:sideCoatSleeveUpperOffsideContainer_mc'],
  alO: ['N:sideArmLowerOffside_mc', 'C:sideGloveSleeveLowerOffsideContainer_mc', 'C:sideShirtSleeveLowerOffsideContainer_mc', 'C:sideDressSleeveLowerOffsideContainer_mc', 'C:sideCoatSleeveLowerOffsideContainer_mc'],
  hdO: ['N:sideHandOffside_mc', 'C:sideGloveOffsideContainer_mc'],
};
const GROUP_OF = new Map();
for (const [g, keys] of Object.entries(GROUPS)) for (const k of keys) GROUP_OF.set(k, g);
const isHeadKey = (k) => k === 'N:sideSkull_mc' || /^C:side(Eye|Mouth|Nose|Hair|Ear|Hat|Headdress)/.test(k);

/** Long garments: the leg they follow when the thighs swing up, and how much they gather (the soft lap fold). */
const GARMENTS = {
  sideDressContainer_mc: { s: 'C', k: 0.34, k2: 0.5 },
  sideDressOffsideContainer_mc: { s: 'O', k: 0.34, k2: 0.5 },
  sideSkirtContainer_mc: { s: 'C', k: 0.38, k2: 0.55 },
  sideCoatCloseContainer_mc: { s: 'C', k: 0.5, k2: 0.6 },
  sideCoatOffsideContainer_mc: { s: 'O', k: 0.5, k2: 0.6 },
  sideShirtContainer_mc: { s: 'C', k: 0.7, k2: 0.8 },
  sidePantsBottomContainer_mc: { s: 'C', k: 0.85, k2: 0.85 },
};

/** Points on each bone (rig units) the body rests on: the lowest of a set touches the line. */
const PTS = {
  body: [[-14.5, -6], [-14.8, 8], [-14.4, 22], [-12, 30.5], [-6, 32.4], [1, 31.5]],
  head: [[-30, -30], [-28.5, -44], [-25, -14], [-19, -54], [-6, -58], [10, -56], [22, -42], [24, -28], [14, -4]],
  thC: [[-13.4, 30], [-13.2, 41], [-3.8, 30], [-4, 41]],
  thO: [[-6.7, 27], [-6.5, 38], [2, 27], [1.8, 38]],
  shC: [[-13, 42], [-13, 49], [-4.2, 42], [-4.2, 49]],
  shO: [[-6.7, 36], [-6.7, 44], [1.5, 36], [1.5, 44]],
  ftC: [[-13.2, 52], [-12.5, 57.5], [3.8, 57], [3.6, 50]],
  ftO: [[-7.4, 48], [-7, 52.5], [11, 52], [11, 46]],
};

const ZERO = Object.freeze({ lean: 0, neck: 0, thC: 0, thO: 0, knC: 0, knO: 0, ftC: 0, ftO: 0, auC: 0, alC: 0, hC: 0, auO: 0, alO: 0, hO: 0, rot: 0 });

/** Sitting joint angles (degrees), from the showcase page. */
export const SIT = Object.freeze({
  chair: Object.freeze({ thC: -84, thO: -80, knC: 84, knO: 82, lean: -1, auC: -6, alC: -46, auO: -2, alO: -50, hC: -14, hO: -14 }),
  armchair: Object.freeze({ thC: -82, thO: -78, knC: 80, knO: 80, lean: -9, neck: -2, auC: -4, alC: -50, auO: 0, alO: -54, hC: -12 }),
  sofa: Object.freeze({ thC: -84, thO: -80, knC: 82, knO: 80, lean: -3, auC: -20, alC: -40, auO: -16, alO: -44 }),
});
/**
 * Sitting on the ground (ours, Austin 2026-12-10: "one for sitting on the ground"): the hips on the
 * floor, the legs out in front with the knees a little bent, leaning back a touch with the hands on
 * the knees (groundPose puts the soles and the seat on the floor line). `toe`: the soles' tilt
 * (degrees from flat, toes up).
 */
export const GROUND = Object.freeze({ thC: -108, thO: -102, knC: 4, knO: 6, lean: -4, neck: -2, toe: -18, auC: -26, alC: -8, hC: -10, auO: -22, alO: -10, hO: -10 });
/** Lying joint angles; the neck and the tip are solved against the pillow (lyingPose). */
export const LIE = Object.freeze({
  back: Object.freeze({ rot: -88, lean: 0, flatLegs: true, knC: 8, knO: 12, ftC: -8, ftO: -10, auC: -10, alC: -34, hC: -8, auO: -6, alO: -16, hO: -6 }),
  curl: Object.freeze({ rot: -96, lean: 10, thC: -118, thO: -110, knC: 112, knO: 108, ftC: 10, ftO: 10, auC: -58, alC: -66, hC: -20, auO: -52, alO: -70, hO: -20, neckMin: -10, neckMax: 40 }),
  sofa: Object.freeze({ rot: -88, lean: 0, flatLegs: true, knC: 10, knO: 16, ftC: -8, ftO: -10, auC: -14, alC: -44, hC: -10, auO: -6, alO: -16, hO: -6 }),
});
/** How far over the line the head rests (rig px): a bed's pillow, a sofa's armrest (the page's 13 and 9). */
export const HEAD_LIFT = Object.freeze({ bed: 13, sofa: 9 });

/** Swf frames: the stand, the eyes half shut and shut (idle4), and the doze's dropped head (idleSleepy). */
const STAND = 801;
const EYES_HALF = 1052;
const EYES_SHUT = 1053;
const DOZE = 534;

const sit = (sheet, pose, eye, base = STAND) => Object.freeze({ sheet, kind: 'sit', pose, eye, base });
const ground = (eye) => Object.freeze({ sheet: 'sit', kind: 'ground', pose: GROUND, eye, base: STAND });
const lie = (sheet, pose, lift, eye) => Object.freeze({ sheet, kind: 'lie', pose, lift, eye, base: STAND });

/**
 * Every pose frame: its sheet, how it rests (sit: the seat under the hips; lie: the back on the
 * line, the head at the line's end), its joints, the frame its eyes come from and the swf frame
 * its body starts from. Numbers are ours, past every swf frame (the highest is 1163).
 */
export const POSE_FRAMES = Object.freeze({
  9001: sit('sit', SIT.chair, STAND),
  9002: sit('sit', SIT.chair, EYES_HALF),
  9003: sit('sit', SIT.chair, EYES_SHUT),
  9004: sit('sit', SIT.sofa, STAND),
  9005: sit('sit', SIT.sofa, EYES_HALF),
  9006: sit('sit', SIT.sofa, EYES_SHUT),
  9007: sit('sit', SIT.armchair, STAND),
  9008: sit('sit', SIT.armchair, EYES_HALF),
  9009: sit('sit', SIT.armchair, EYES_SHUT),
  // The armchair doze: the sleepy idle's dropped head on the armchair sit.
  9010: sit('sit', SIT.armchair, EYES_SHUT, DOZE),
  // Sitting on the ground: eyes open, half and shut (the blink).
  9011: ground(STAND),
  9012: ground(EYES_HALF),
  9013: ground(EYES_SHUT),
  9101: lie('lie', LIE.back, HEAD_LIFT.bed, STAND),
  9102: lie('lie', LIE.back, HEAD_LIFT.bed, EYES_HALF),
  9103: lie('lie', LIE.back, HEAD_LIFT.bed, EYES_SHUT),
  9104: lie('lie', LIE.sofa, HEAD_LIFT.sofa, STAND),
  9105: lie('lie', LIE.sofa, HEAD_LIFT.sofa, EYES_HALF),
  9106: lie('lie', LIE.sofa, HEAD_LIFT.sofa, EYES_SHUT),
  9201: lie('nap', LIE.curl, HEAD_LIFT.bed, EYES_SHUT),
  9202: lie('nap', LIE.curl, HEAD_LIFT.bed, EYES_HALF),
});

/** True for a made-up pose frame number. */
export function isPoseFrame(fn) {
  return Object.prototype.hasOwnProperty.call(POSE_FRAMES, fn);
}

/** The swf frames a pose frame reads from the rig (its body and its eyes). */
export function poseSourceFrames(fn) {
  const d = POSE_FRAMES[fn];
  return d ? [...new Set([d.base, d.eye])] : [];
}

const rowKey = (rig, r) => (r.n !== undefined ? `N:${rig.nodes[r.n].name}` : r.slot ? `C:${r.slot}` : `S:${r.s}`);

/** The joint pivots of a frame's rows (rig units). */
function pivotsOf(rig, rows) {
  const at = (key, fb) => {
    const r = rows.find((x) => rowKey(rig, x) === key);
    return r ? [r.m[4], r.m[5]] : fb;
  };
  return {
    Hb: HIP_PIVOT,
    hipC: at('N:sideLegUpperClose_mc', [-8.35, 29.4]), knC: at('N:sideLegLowerClose_mc', [-8.7, 40.45]), anC: at('N:sideFootClose_mc', [-9.2, 45.4]),
    hipO: at('N:sideLegUpperOffside_mc', [-2.1, 25.5]), knO: at('N:sideLegLowerOffside_mc', [-1.6, 37.6]), anO: at('N:sideFootOffside_mc', [-0.95, 42.15]),
    shC: at('N:sideArmUpperClose_mc', [-10.55, 0]), elC: at('N:sideArmLowerClose_mc', [-12.5, 10.15]), wrC: at('N:sideHandClose_mc', [-12.8, 21.15]),
    shO: at('N:sideArmUpperOffside_mc', [-0.35, -0.35]), elO: at('N:sideArmLowerOffside_mc', [0, 11.9]), wrO: at('N:sideHandOffside_mc', [1.35, 21.5]),
    neck: at('C:sideHairCloseContainer_mc', [-4.6, -6.7]),
  };
}

/** Every bone's transform for joint angles Q (rig units). */
function poseXf(Q, piv) {
  const L = rotM(Q.lean, piv.Hb[0], piv.Hb[1]);
  const nk = ap(L, piv.neck);
  const Hd = mulM(rotM(Q.neck, nk[0], nk[1]), L);
  const arm = (s, au, al, hw) => {
    const sh = ap(L, piv[`sh${s}`]);
    const AU = mulM(rotM(au, sh[0], sh[1]), L);
    const el = ap(AU, piv[`el${s}`]);
    const AL = mulM(rotM(al, el[0], el[1]), AU);
    const wr = ap(AL, piv[`wr${s}`]);
    return { AU, AL, HA: mulM(rotM(hw, wr[0], wr[1]), AL) };
  };
  const leg = (s, th, kn, ft) => {
    const h = piv[`hip${s}`];
    const A = rotM(th, h[0], h[1]);
    const k = ap(A, piv[`kn${s}`]);
    const T = mulM(rotM(kn, k[0], k[1]), A);
    const a = ap(T, piv[`an${s}`]);
    return { A, T, F: mulM(rotM(ft, a[0], a[1]), T) };
  };
  return { L, Hd, aC: arm('C', Q.auC, Q.alC, Q.hC), aO: arm('O', Q.auO, Q.alO, Q.hO), lC: leg('C', Q.thC, Q.knC, Q.ftC), lO: leg('O', Q.thO, Q.knO, Q.ftO) };
}

function boneFor(X, key) {
  switch (GROUP_OF.get(key)) {
    case 'thC': return X.lC.A; case 'shC': return X.lC.T; case 'ftC': return X.lC.F;
    case 'thO': return X.lO.A; case 'shO': return X.lO.T; case 'ftO': return X.lO.F;
    case 'auC': return X.aC.AU; case 'alC': return X.aC.AL; case 'hdC': return X.aC.HA;
    case 'auO': return X.aO.AU; case 'alO': return X.aO.AL; case 'hdO': return X.aO.HA;
    default: return isHeadKey(key) ? X.Hd : X.L;
  }
}

/** The lap, knee and hem bands of long garments once the thighs swing forward. */
function garmentBands(X, piv, Q) {
  const out = {};
  for (const [slot, gm] of Object.entries(GARMENTS)) {
    const amt = clamp(-(gm.s === 'C' ? Q.thC : Q.thO) / 80, 0, 1);
    if (amt < 0.04) continue;
    const leg = gm.s === 'C' ? X.lC : X.lO;
    const h = piv[`hip${gm.s}`];
    const kn = piv[`kn${gm.s}`];
    const k = lerp(1, gm.k, amt);
    const k2 = lerp(1, gm.k2, amt);
    const cutU = h[1] + lerp(10, 5, amt);
    out[slot] = [
      { rect: [-200, -200, 400, cutU + 0.7 + 200], M: X.L },
      { rect: [h[0] - 6 / k, h[1] - 3, 200, kn[1] + 5 - (h[1] - 3)], M: mulM(leg.A, scaleAbout(k, 1, h[0], 0)) },
      { rect: [-200, kn[1] + 0.2, 400, 200], M: mulM(leg.T, scaleAbout(k2, 1, kn[0], 0)) },
    ];
  }
  return out;
}

/** Rig units to the pose's own space: the hips' pivot at the origin, tipped by rot, facing right. */
function worldM(Q) {
  return mulM(rotM(Q.rot), [1, 0, 0, 1, -HIP_PIVOT[0], -HIP_PIVOT[1]]);
}

function lowestY(Q, piv, sets) {
  const X = poseXf(Q, piv);
  const W = worldM(Q);
  const bone = { body: X.L, head: X.Hd, thC: X.lC.A, shC: X.lC.T, ftC: X.lC.F, thO: X.lO.A, shO: X.lO.T, ftO: X.lO.F };
  let lo = -Infinity;
  for (const s of sets) for (const p of PTS[s]) lo = Math.max(lo, ap(W, ap(bone[s], p))[1]);
  return lo;
}

function midX(Q, piv, set) {
  const X = poseXf(Q, piv);
  const W = worldM(Q);
  const ps = PTS[set].map((p) => ap(W, ap(set === 'head' ? X.Hd : X.L, p))[0]);
  return (Math.min(...ps) + Math.max(...ps)) / 2;
}

function bisect(f, lo, hi, n = 22) {
  let flo = f(lo);
  for (let i = 0; i < n; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m;
  }
  return (lo + hi) / 2;
}

/**
 * A lying pose solved against a line (the page's lying()): the back and hips on the line,
 * straight legs turned at the hip until the heels lie on it too, and the head tipped at the neck
 * (and the shoulders propped) until it rests `lift` px over the line. Returns the joints and the
 * contact: the head's middle x on the line.
 */
function lyingPose(pose, lift, piv) {
  const Q = { ...ZERO, ...pose };
  const sets = ['body', 'thC', 'thO', 'shC', 'shO', 'ftC', 'ftO'];
  const sink = 1.2;
  const flatLegs = () => {
    if (!pose.flatLegs) return;
    for (const s of ['C', 'O']) {
      const c = -90 - Q.rot - Q[`kn${s}`] * 0.5;
      const f = (th) => { Q[`th${s}`] = th; return lowestY(Q, piv, [`sh${s}`, `ft${s}`]) - lowestY(Q, piv, ['body']) + (s === 'O' ? 1.5 : 0); };
      Q[`th${s}`] = bisect(f, c - 50, c + 50);
    }
  };
  const nMin = pose.neckMin ?? -30;
  const nMax = pose.neckMax ?? 40;
  const rMax = pose.rotMax ?? -72;
  const headSink = 2;
  for (let r = pose.rot; ; r += 1.5) {
    Q.rot = r;
    flatLegs();
    const lineY = lowestY(Q, piv, sets) - sink;
    const f = (n) => { Q.neck = n; return lowestY(Q, piv, ['head']) - (lineY - lift + headSink); };
    if (f(nMax) <= 0 || r >= rMax) {
      Q.neck = f(nMin) <= 0 ? nMin : f(nMax) > 0 ? nMax : bisect(f, nMin, nMax);
      return { Q, contact: [midX(Q, piv, 'head'), lowestY(Q, piv, sets) - sink] };
    }
  }
}

/** A sitting pose: the contact is under the hips' pivot, on the seat line the body sinks into. */
function sittingPose(pose, piv) {
  const Q = { ...ZERO, ...pose };
  return { Q, contact: [0, lowestY(Q, piv, ['body', 'thC', 'thO']) - SEAT_SINK] };
}

/**
 * Rig px the lowest rest point of the legs (PTS: the soles, the thighs' backs) reaches past the
 * drawn soles: the floor line is this far over that point (measured on the baked sit sheet; every
 * look alike, the legs' and shoes' art follow the rig's bones).
 */
export const GROUND_SINK = 2.1;
const GROUND_SETS = Object.freeze(['thC', 'thO', 'shC', 'shO', 'ftC', 'ftO']);

/**
 * Sitting on the ground: the hips on the floor, the legs out in front at their joint angles, each
 * sole tilted `toe` degrees from flat (the foot turned against the leg). The contact is under the
 * hips' pivot, on the floor line under the legs' lowest rest point.
 */
function groundPose(pose, piv) {
  const Q = { ...ZERO, ...pose };
  const toe = pose.toe ?? 0;
  for (const s of ['C', 'O']) Q[`ft${s}`] = toe - Q[`th${s}`] - Q[`kn${s}`];
  return { Q, contact: [0, lowestY(Q, piv, GROUND_SETS) - GROUND_SINK] };
}

/** The joints and contact of a pose frame on a rig (its base frame's pivots). */
export function solvePose(rig, fn) {
  const d = POSE_FRAMES[fn];
  if (!d) return null;
  const i = rig.frames.indexOf(d.base);
  if (i < 0) return null;
  const piv = pivotsOf(rig, rig.table[i]);
  if (d.kind === 'ground') return groundPose(d.pose, piv);
  return d.kind === 'lie' ? lyingPose(d.pose, d.lift, piv) : sittingPose(d.pose, piv);
}

/**
 * A ground sit frame's rest on the floor (rig px, y down, from its contact line): each sole's lowest
 * point and the seat's (the trousers' drawn seat), so a check can see them all on the floor.
 */
export function groundRest(rig, fn) {
  const d = POSE_FRAMES[fn];
  if (d?.kind !== 'ground') return null;
  const i = rig.frames.indexOf(d.base);
  if (i < 0) return null;
  const piv = pivotsOf(rig, rig.table[i]);
  const { Q, contact } = groundPose(d.pose, piv);
  const at = (sets) => lowestY(Q, piv, sets) - contact[1];
  return { heelC: at(['ftC']), heelO: at(['ftO']), seat: at(['thC', 'thO']), body: at(['body']) };
}

/** A draw list's items with every matrix taken through M first. */
function transformItems(items, M) {
  return items.map((it) => {
    if (it.clip) return { ...it, clip: it.clip.map((c) => ({ ...c, m: mulM(M, c.m) })), items: transformItems(it.items, M) };
    if (it.bm) return { ...it, items: transformItems(it.items, M) };
    return { ...it, m: mulM(M, it.m) };
  });
}

/**
 * A pose frame as paint-ordered draw items (js/avatar-rig.js frameDrawList), placed so its
 * contact point lands on `anchor` (rig units: the look's standing feet, sheetLayout's anchor).
 * The rig needs the idle frames merged (mergeIdleRig: the eyes and the doze are idle frames).
 */
export function posedDrawList(rig, look, fn, anchor = [0, 0]) {
  const d = POSE_FRAMES[fn];
  const bi = d ? rig.frames.indexOf(d.base) : -1;
  const ei = d ? rig.frames.indexOf(d.eye) : -1;
  if (bi < 0 || ei < 0) return [];
  const { Q, contact } = solvePose(rig, fn);
  const rows = rig.table[bi].map((r) => ({ ...r }));
  const conts = Object.fromEntries(Object.entries(rig.containers?.[bi] || {}).map(([k, m]) => [k, m.slice()]));
  const piv = pivotsOf(rig, rows);
  const X = poseXf(Q, piv);
  for (const r of rows) {
    const M = boneFor(X, rowKey(rig, r));
    r.m0 = r.m;
    r.m = mulM(M, r.m);
    if (r.pm) {
      const p = r.pm;
      r.pm = [M[0] * p[0] + M[2] * p[1], M[1] * p[0] + M[3] * p[1], M[0] * p[2] + M[2] * p[3], M[1] * p[2] + M[3] * p[3]];
    }
  }
  if (conts.sideLegLowerCloseContainer_mc) conts.sideLegLowerCloseContainer_mc = mulM(X.lC.T, conts.sideLegLowerCloseContainer_mc);
  if (conts.sideLegLowerOffsideContainer_mc) conts.sideLegLowerOffsideContainer_mc = mulM(X.lO.T, conts.sideLegLowerOffsideContainer_mc);
  const items = frameDrawList(rig, look, bi, { rows, containers: conts, eyeIndex: ei, bands: garmentBands(X, piv, Q) });
  const M = mulM([1, 0, 0, 1, anchor[0] - contact[0], anchor[1] - contact[1]], worldM(Q));
  return transformItems(items, M);
}
