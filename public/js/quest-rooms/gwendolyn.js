/**
 * Gwendolyn's Task (quests/tower_quest.js, tower_quest_part2.js,
 * tower_quest_part3.js, tower_quest_part3repeat.js): the vision quest that
 * teaches "a measure of mastery over your own mind".
 *
 * Source chain (each onAccepted runs instances_create_delayed with
 * exit_delay 2 * 60 and no_auto_return):
 *  - tower_quest -> Area 42 (instance tower_quest_desert, template
 *    LCR8MP0IJI1299U, enter -2077,-105). locations/location.js applies the
 *    its_so_hot buff on entry; items/npc_cactus.js rants on collision, then
 *    spawns a squidBlue npc_squid; items/npc_squid.js doDesert is a
 *    29-state script (swoonerflies fall, its_so_hot2, "Follow me...", the
 *    purple cooling_down and looping blue its_cool flashes) that ends in
 *    offerQuests: tower_quest turns in at the squid (end_npcs) and part 2 is
 *    offered.
 *  - tower_quest_part2 -> The Outer Mind (tower_quest_headspace,
 *    LCR8MQ9JJI12IIK, -911,-410). Three collision boxes: the four-page
 *    innermind_vog_interrupt, make_squid_appear (the squid waits bamfed out
 *    at -543,-950) and end_squiddy_convo; Zzybzfrx turns part 2 in and offers
 *    part 3 (part3repeat on a paid repeat).
 *  - tower_quest_part3 -> The Inner Mind (tower_quest_crystine,
 *    LCR8MRAKJI12UOP, -1924,-143); its crystine_across box opens Gwendolyn's
 *    Chamber (tower_quest_chamber, LCR8MSVKJI12BOU, -408,-163, no exit
 *    delay), where npc_gwendolyn turns part 3 in (1100 xp, 100 mood, 11
 *    Cosma favor, a Random Kindness) and gwendolyn_chamber_exit teleports to
 *    Corridor Five (LTJ10M515812V0C, 102,-534).
 *  - Entering any other location before part 3 is done fails the whole chain
 *    (location.js onPlayerEnter), back to tower_quest.
 *  - exit_delay is not a timer: instances_show_exit_prompt asks "Are you
 *    stuck? Do you want to leave this place?" every 2 minutes; the cactus
 *    and squid collisions push it back.
 *
 * What survives: Area 42 itself (the instantiated copy LHF8DDDBTPF3P4U,
 * geometry GHF8DDDBTPF3P4U, is an imported street), every line of dialogue
 * and timing, and the NPC art (OGA npc_cactus, npc_squid squidBlue and
 * squidPurple, npc_gwendolyn, npc_butterfly rooked frames for the
 * swoonerflies, whose own SWF is the butterfly's, byte for byte). The cactus's spot
 * is lost (its objref carries no x/y); it stands by the trailer, where the
 * three reference recordings (V51lCz1q0qI, 01_XPTF2lZ0, 89tShFGl3uc) show
 * it. The Outer Mind, The Inner Mind and the Chamber are lost and rebuilt
 * from those recordings: a head floating in space with a sunburst brain,
 * glass eyes and one long pink tube from a foot on a checkered floor (G922:
 * re-laid to the 2012 Snaps' 4:3 shape, its pictures made for Groddle, see
 * outerLayout and buildOuter); a white
 * void of glossy shards, jellies, glass domes and glass stairs with mood and
 * energy quoins, a Gurly Drink and the EXIT arrow, matched to its five player
 * Snaps and drawn with the tower_quest set's own CC0 arbito1.swf decos
 * (G71, tools/room-art set gwendolyn_inner_mind); a dark grove of round grey
 * trees (clean vector).
 *
 * Meditation: the step into your own head reuses the Focusing Orb's
 * recovered tool animation and the meditation halo palette
 * (js/meditation.js), and the two mind scenes play the recovered meditation
 * tracks (MEDITATION_MUSIC), which stop the street music while they play (#1188).
 *
 * Room 23 (the tower_quest instance behind Corridor Five's key 5 door) is
 * where the chain starts: Greeterbot Sentry G-42 greets you and the Ghost of
 * Gwendolyn offers tower_quest there (js/gwendolyn-room-23.js,
 * features/gwendolyn-room-23-feature.js; catalog OFFER_OVERRIDES routes the
 * offer to npc_gwendolyn). After a failed run the quest stays in the log and
 * quest-instances' retry prompt takes you back to Area 42.
 *
 * Remake notes: the buffs are drawn by the room (red
 * flashes, "So hot! -3 mood!") rather than added to the buff bar, since
 * they end with the room.
 */

import { ensureQuestOfferState } from '../quest-offers.js?v=c005c117';
import { MEDITATION_MUSIC, ORB_TOOL_SHEET } from '../meditation.js?v=5e214572';
import { gainMetabolic, loseMood } from '../metabolics.js?v=48f784bf';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { frameTexture, onLoaded, sourceFromUrl, textureFromUrl } from '../textures.js?v=f4e1649e';
import { displayTopOf, itemstackOverlayPoint, playSheetOverlay } from '../overlay-art.js?v=00ab1133';
import { GWENDOLYN_INNER_FILES } from './gwendolyn-inner-art.js?v=06b4d5d6';
import { standOnFeet } from '../sprite-feet.js?v=94f0a60e';

export const ROOM_ID = 'gwendolyn';
const ART = `assets/sprites/quest-rooms/${ROOM_ID}/`;

export const TASK = 'tower_quest';
export const PART2 = 'tower_quest_part2';
export const PART3 = 'tower_quest_part3';
export const PART3_REPEAT = 'tower_quest_part3repeat';
export const CHAIN = Object.freeze([TASK, PART2, PART3, PART3_REPEAT]);

/** The four instances (quests/*.js onAccepted, locations/location.js). */
export const INSTANCES = Object.freeze({
  desert: { instanceId: 'tower_quest_desert', template: 'LCR8MP0IJI1299U', label: 'Area 42', x: -2077, y: -105, exitDelaySec: 2 * 60 },
  outer_mind: { instanceId: 'tower_quest_headspace', template: 'LCR8MQ9JJI12IIK', label: 'The Outer Mind', x: -911, y: -410, exitDelaySec: 2 * 60 },
  inner_mind: { instanceId: 'tower_quest_crystine', template: 'LCR8MRAKJI12UOP', label: 'The Inner Mind', x: -1924, y: -143, exitDelaySec: 2 * 60 },
  chamber: { instanceId: 'tower_quest_chamber', template: 'LCR8MSVKJI12BOU', label: "Gwendolyn's Chamber", x: -408, y: -163, exitDelaySec: 0 },
});
export const STAGES = Object.freeze(Object.keys(INSTANCES));

/** Area 42 survives as an instantiated copy (LHF8DDDBTPF3P4U -> geometry GHF8DDDBTPF3P4U). */
export const DESERT_STREET = 'GHF8DDDBTPF3P4U';
const DESERT_BOUNDS = { l: -2250, t: -1000 };
const dx = (x) => x - DESERT_BOUNDS.l;
const dy = (y) => y - DESERT_BOUNDS.t;
/** By the trailer (the recordings); on the plat 887..2249 slope. */
export const CACTUS = Object.freeze({ x: 1600, y: -102 });
/** npc_squid doDesert case 15: apiMoveToXY(275, this.y - 35, 200). */
export const SQUID_GLIDE = Object.freeze({ x: 275, rise: 35, speed: 200 });
/** Every npc in the chain sets apiSetHitBox(400, 400). */
export const HIT_HALF = 200;
/** gwendolyn_chamber_exit: teleportToLocationDelayed('LTJ10M515812V0C', 102, -534). */
export const CHAMBER_EXIT = Object.freeze({ tsid: 'GTJ10M515812V0C', label: 'Corridor Five', x: 102 + 2250, y: -534 + 1500 });

/** items/catalog_buffs.js its_so_hot / its_so_hot2, and npc_squid's two cooling canvases. */
export const HEAT = Object.freeze({
  its_so_hot: { name: "It's So Hot!", tickMs: 5000, mood: 3, color: '#cc0000', steps: [[0.5, 0.5], [0.5, 0.25], [0, 0.5], [0, 3.75]] },
  its_so_hot2: { name: "It's CRAZY Hot!", tickMs: 2000, mood: 3, color: '#cc0000', steps: [[0.5, 0.5], [0.5, 0.25], [0, 0.5], [0, 0.75]] },
});
export const COOLING_DOWN = Object.freeze({ color: '#9e67d1', steps: [[0.5, 1.0], [0.5, 0.5], [0, 1.0]], tip: 'Ahh ...', tipMs: 2500 });
export const ITS_COOL = Object.freeze({ color: '#4781f1', steps: [[0.5, 0.5], [0.5, 0.25], [0, 0.5], [0, 1.25]], loop: true });
export const STUCK_TEXT = 'Are you stuck? Do you want to leave this place?';

/** items/npc_cactus.js onPlayerCollision + onConversation. */
export const CACTUS_LINES = Object.freeze([
  ['Ack! Pfft! Get it OFF ME it’s BURNY.', 'What?'],
  ['TAKE the AIR away. Suck it out. Suck it out & blow it into the North … the northwest. Mybialded. Mebber. … ACK!', 'Um…'],
  ['SUCK IT AWAY AND TAKE IT AWAY. Put it in the bubbles and take it to someone who needs to know what burning is. I know too well already.', 'Listen, I …'],
  ['Tii boiled down the sky and poured it into the caves, and the caves spat it out into the air, and the air has come here to punish me. It’s BURNY. Make it STOP.', 'Oh … kay'],
]);

/** items/npc_squid.js doDesert conversation beats, by state. */
export const DESERT_LINES = Object.freeze({
  0: ['That cactus is CrAzY! Hee hee!', 'Yes.'],
  1: ['It is damn hot out though …', 'It is.'],
  5: ['Don’t worry. This is how vision quests always start.', ':('],
  17: ['It might be scary for you here.', 'It is.'],
  18: ["It's cool, though.", "Doesn't seem like it."],
  19: ["<i>Seriously. It's cool. It's cool. Everything's cool.</i>", '...'],
  23: ['I’m telling you, everything will be cool. It will all BE cool, if you just learn to step into your own head and shut all of this out.', "I'll try."],
  24: ['It’s all cool in there. Are you ready to meet your mind?', 'Just get me out of here.'],
});
export const FOLLOW_ME = 'Follow me...';

/** locations/location.js innermind_vog_interrupt (nuxp_vog_brain). */
export const VOG_LINES = Object.freeze([
  'TRAVELLER: EXAMINE THE PATH. WALK THE PATH WITH HEART. THE ONLY WORTHWHILE CHALLENGE IS TO TRAVERSE THE FULL LENGTH.',
  'BE AWARE, THIS IS YOUR OWN MIND. DO NOT LITTER.  PLEASE LEAVE IT AS YOU WOULD WISH TO FIND IT. YOUR NEAREST EXIT MAY BE ABOVE YOU.',
  'THE ONES WHO CAME BEFORE YOU DID NOT HAVE WHAT YOU HAVE. THEY DID NOT KNOW WHAT YOU KNOW.',
  'KNOWLEDGE IS YOUR RAFT. YOUR PATH IS YOUR OWN. DO NOT GO BACK. DO NOT PASS GO. BE IN YOUR MIND ALWAYS. EVEN WHEN YOU ARE WITHOUT IT.',
]);
/** npc_squid doOuterMind case 1. */
export const OUTER_LINE = Object.freeze(['Hee hee! Neat! C’mere!', 'OK']);

/** Sheet grids (cols, rows, frames) of the recovered OGA art. */
export const SHEETS = Object.freeze({
  squid: { idle: [4, 12, 48], talk: [15, 6, 87], bamfin: [3, 3, 9], bamfout: [3, 3, 8] }, // 235 x 251 cells
  cactus: { idle: [6, 8, 44], talk: [6, 13, 74] }, // 157 x 126
  gwendolyn: { idle: [8, 10, 76], talk: [8, 10, 74] }, // 116 x 191
});
const SWOON_FRAMES = 14; // npc_butterfly fly-rooked, 70 x 65

/* ------------------------------------------------------------------ */
/* Quest chain                                                          */
/* ------------------------------------------------------------------ */

/** The stage a quest's onAccepted sends you to (QA demos start mid-chain). */
export function stageForQuest(questId) {
  if (questId === PART2) return 'outer_mind';
  if (questId === PART3 || questId === PART3_REPEAT) return 'inner_mind';
  return 'desert';
}

/** npc_squid doQuests: part3repeat once part 3 has been done before (npc_widget's repeatingTower). */
export function thirdPartFor(questState) {
  return (questState?.completed || []).includes(PART3) ? PART3_REPEAT : PART3;
}

/** Part 3 (or its repeat) turned in: the chain is safe to leave. */
export function chainFinished(questState) {
  const done = questState?.completed || [];
  return !questState?.active?.[PART3] && !questState?.active?.[PART3_REPEAT] && (done.includes(PART3) || done.includes(PART3_REPEAT))
    && !questState?.active?.[PART2] && !questState?.active?.[TASK];
}

/** A later part is open outside the rooms: location.js would fail the chain on entry. */
export function chainBroken(questState) {
  const active = questState?.active || {};
  return Boolean(active[PART2] || active[PART3] || active[PART3_REPEAT]);
}

/**
 * location.js onPlayerEnter outside the tower instances before part 3 is
 * done (443-456): failQuest part3repeat, part3, part2 (and its done copy),
 * tower_quest (and its done copy). None has onStarted, so failQuest
 * (inc_quests.js 466-469) quests_removes each: the chain leaves the log and
 * Gwendolyn offers tower_quest again in Room 23 (G313; npc_gwendolyn.js
 * onPlayerCollision 215-233). A finished part 3 stays done (failQuest skips a
 * done quest unless fail_completed). Returns true when anything changed.
 */
export function resetChain(questState) {
  if (!questState) return false;
  const offers = ensureQuestOfferState(questState);
  questState.active ||= {};
  let changed = false;
  for (const id of [PART3_REPEAT, PART3, PART2, TASK]) {
    if (questState.active[id]) {
      delete questState.active[id];
      changed = true;
    }
    for (const key of ['managed', 'offered', 'declined', 'failed', 'timers', 'distinct']) delete offers[key]?.[id];
    offers.queue = (offers.queue || []).filter((q) => q !== id);
  }
  const before = (questState.completed || []).length;
  questState.completed = (questState.completed || []).filter((id) => id !== PART2 && id !== TASK);
  if (questState.completed.length !== before) changed = true;
  return changed;
}

/* ------------------------------------------------------------------ */
/* Layouts (pure: tests check reach against the avatar's jump)          */
/* ------------------------------------------------------------------ */

/**
 * The Outer Mind, re-laid to its 2012 shape (G922; Austin 2026-11-16: "re-laid to its 2012 shape, about 4:3,
 * one long tube loop"). Players' Snaps 191039 and 26533 show the whole room (28112 the foot, 28116 the top run
 * and the squid): a rock-rimmed head about 4:3 with a sunburst brain, two glass eyes up top and a third at the
 * right whose socket takes the tube, and ONE long pink tube from a foot standing on the checker floor, up its
 * ankle to a sharp turn at the right, back left along a gently rising run, round a U-turn at the left and right
 * again along the top into the right eye.
 *
 * Measured from Snap 191039 (1250 x 937 px): its avatar stands 124 px tall (hair to feet), as tall as the
 * remake's avatar in units (about 125 with its hair; the checker's 40-unit squares show the remake's view at
 * 1 unit a px), so the snap is read at 1 px a unit. The room is the head picture's size, 1440 x 1080 (4:3); the
 * floor line sits on that picture's own rock lip (960, the checker floor's lip over the head's), and everything
 * else keeps the Snap's place over the floor and across, shifted (+40, +108): the floor line under the avatar's
 * feet 852 -> 960, the foot's toes 710 -> about 720, the turn at the right about 1230-1240, the U-turn's outer
 * edge about 195 -> 225, the top run about 360 -> 460, the eyes (447, 217), (792, 175) and (1093, 357) ->
 * (487, 325), (832, 283), (1133, 465), 150 px across -> r 75 (the head picture's sunburst is taller than the
 * Snap's, so the floor sits lower in it). The source agrees: the
 * spawn (-911, -410) sits 540 under the squid's spot (-543, -950); here the climb is 512 (floor 960 to the top
 * run's walking line, 448) and the squid waits 360 right of the spawn (source 368).
 *
 * The tube is walkable along its centre line (8 units above it, the avatar's feet on the ribbon as the Snaps
 * show them standing in its middle): up the foot to the ankle's end, one hop (90) up onto the run above at the
 * right turn, left along the run, one hop (90) up onto the top run at the U-turn, right along the top to the
 * squid by the eye. Falling drops you back to the floor.
 */
export const OUTER = Object.freeze({
  W: 1440,
  H: 1080,
  FLOOR: 960,
  /** The tube's drawn thickness, and where it narrows into the eye's socket (2012: the top run thins to the eye). */
  T: 60,
  T_END: 38,
  /** Feet stand this far above the tube's centre line. */
  WALK: 8,
  /** The foot: its tube end's right edge (x), its sole's line, and its scale (the end's 122 px to the tube's 60). */
  foot: Object.freeze({ x: 1214, sole: 970, s: 60 / 122 }),
  /** The two turns: centre and radius of each half circle. */
  turnRight: Object.freeze({ x: 1235, r: 45 }),
  turnLeft: Object.freeze({ x: 300, y: 520, r: 45 }),
  /** Centre line of the run back left (from the right turn) and of the top run (from the U-turn into the eye). */
  run: Object.freeze([[1100, 690], [950, 672], [800, 652], [650, 634], [500, 608], [380, 582]]),
  top: Object.freeze([[450, 468], [600, 456], [750, 464], [900, 455], [1000, 461]]),
  eyes: Object.freeze([
    Object.freeze({ x: 487, y: 325, r: 75 }),
    Object.freeze({ x: 832, y: 283, r: 75 }),
    Object.freeze({ x: 1133, y: 465, r: 75, socket: true }),
  ]),
});

/**
 * The made pictures (G922; tools/provenance/made-decos.json): each deco's size in units (its 2x file is twice
 * that in px) and the drop measures the room fits them by (px in the trimmed drop).
 */
export const OUTER_ART = Object.freeze({
  head: Object.freeze({ name: 'gz_ai_om_head', w: 1440, h: 1080 }),
  eye: Object.freeze({ name: 'gz_ai_om_eye', w: 135, px: 407, ball: 410, centre: Object.freeze([201, 205]) }),
  eyeSocket: Object.freeze({ name: 'gz_ai_om_eye_socket', w: 138, px: 416, ball: 411, centre: Object.freeze([210.5, 205.5]), ring: Object.freeze({ x: 27, y: 234, h: 110 }) }),
  tube: Object.freeze({ name: 'gz_ai_om_tube', w: 331, px: Object.freeze([995, 95]) }),
  foot: Object.freeze({ name: 'gz_ai_om_foot', w: 334, px: Object.freeze([1004, 467]), end: Object.freeze([2, 124]) }),
  floor: Object.freeze({ name: 'gz_ai_om_floor', w: 983, px: Object.freeze([2951, 440]), top: 8, front: 281, x1: 100, x2: 1340 }),
});

/** The foot's tube end: its centre (y) and right edge (x). */
export function footEnd(O = OUTER) {
  const { foot } = O;
  const [, ph] = OUTER_ART.foot.px;
  const [e1, e2] = OUTER_ART.foot.end;
  return { x: foot.x, y: foot.sole - (ph - (e1 + e2) / 2) * foot.s };
}

/** Where the socket's ring is (the tube's end goes into it): its centre and height, in room units. */
export function socketRing(O = OUTER) {
  const eye = O.eyes.find((e) => e.socket);
  const a = OUTER_ART.eyeSocket;
  const k = (2 * eye.r) / a.ball;
  return { x: eye.x + (a.ring.x - a.centre[0]) * k, y: eye.y + (a.ring.y - a.centre[1]) * k, h: a.ring.h * k };
}

/** A Catmull-Rom curve through `pts` (each [x, y]), `n` samples a span, the last point included. */
function spline(pts, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts.at(-1));
  return out;
}

/** Half a circle about (cx, cy) from angle a0 to a1 (radians, screen y down). */
function arc(cx, cy, r, a0, a1, n = 14) {
  const out = [];
  for (let k = 0; k <= n; k += 1) {
    const a = a0 + ((a1 - a0) * k) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/**
 * The tube's centre line from under the foot to the eye's ring, sampled, each point with the tube's width there:
 * [{ x, y, w }]. Pure (tests check that the walking lines ride on it).
 */
export function outerTube(O = OUTER) {
  const end = footEnd(O);
  const ring = socketRing(O);
  const tr = O.turnRight;
  const tl = O.turnLeft;
  const runY = end.y - 2 * tr.r;
  const pts = [
    [end.x - 8, end.y],
    ...arc(tr.x, end.y - tr.r, tr.r, Math.PI / 2, -Math.PI / 2).map(([x, y], i) => (i === 0 ? [x, y] : [x, y])),
  ];
  const run = spline([[tr.x, runY], ...O.run, [tl.x, tl.y + tl.r]]);
  const turn = arc(tl.x, tl.y, tl.r, Math.PI / 2, (3 * Math.PI) / 2);
  const top = spline([[tl.x, tl.y - tl.r], ...O.top, [ring.x + 4, ring.y]]);
  const line = [...pts, ...run.slice(1), ...turn.slice(1), ...top.slice(1)];
  // The width: T, narrowing along the top run from x 520 to the ring's height at the eye.
  const endW = Math.min(O.T_END, ring.h * 0.95);
  const topStart = pts.length + run.length + turn.length - 3;
  return line.map(([x, y], i) => {
    if (i < topStart || x < 520) return { x, y, w: O.T };
    const t = Math.min(1, (x - 520) / (ring.x - 520));
    return { x, y, w: O.T + (endW - O.T) * t * t };
  });
}

/** The walking lines over the tube: [x, y] points of the foot, the run back left and the top run (pure). */
export function outerWalks(O = OUTER) {
  const end = footEnd(O);
  const w = O.WALK;
  const { foot } = O;
  // The foot's top, flipped (toes left): the toes' top, the instep, then a straight line up the ankle to the end
  // (inside the ankle's tube, under its top edge), and on along the end to the turn.
  const fx = (px) => foot.x - px * foot.s;
  const fy = (py) => foot.sole - (OUTER_ART.foot.px[1] - py) * foot.s;
  const footLine = [[fx(1032), O.FLOOR], [fx(900), fy(369) + 2], [fx(500), fy(255) + 2], [end.x, end.y - w], [O.turnRight.x + 25, end.y - w]];
  const runY = end.y - 2 * O.turnRight.r - w;
  const runLine = [[O.turnRight.x + 27, runY], [O.turnRight.x, runY], ...O.run.map(([x, y]) => [x, y - w]), [O.turnLeft.x, O.turnLeft.y + O.turnLeft.r - w], [O.turnLeft.x - 26, O.turnLeft.y + O.turnLeft.r - w - 8]];
  const ring = socketRing(O);
  const topLine = [[O.turnLeft.x - 38, O.turnLeft.y - O.turnLeft.r - w], [O.turnLeft.x, O.turnLeft.y - O.turnLeft.r - w], ...O.top.map(([x, y]) => [x, y - w]), [ring.x - 6, ring.y - w]];
  return { foot: footLine, run: runLine, top: topLine };
}

export function outerLayout(kit) {
  const O = OUTER;
  const { W, H, FLOOR } = O;
  const walks = outerWalks(O);
  const seg = (line, id, style) => line.slice(0, -1).map((a, i) => kit.plat(a[0], a[1], line[i + 1][0], line[i + 1][1], style, { id: `${id}_${i + 1}` }));
  const foot = seg(walks.foot, 'om_foot', 'tube');
  const run = seg(walks.run, 'om_run', 'tube');
  const top = seg(walks.top, 'om_top', 'tube');
  const platforms = [kit.plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'om_floor' }), ...foot, ...run, ...top];
  const squidX = 940;
  const squidY = Math.round(top.map((p) => kit.surfaceAt(p, squidX)).find((y) => y != null));
  const topYs = walks.top.map(([, y]) => y);
  const yMax = Math.ceil(Math.max(...topYs)) + 12;
  return {
    W,
    H,
    FLOOR,
    platforms,
    /** The climb, in order: the foot's pieces, the hop at the right turn, the run, the hop at the U-turn, the top. */
    path: [...foot, ...run, ...top].map((p) => p.id),
    /** The two hops between tiers: from the end of one line to the start of the next. */
    hops: [
      { from: foot.at(-1).id, to: run[0].id },
      { from: run.at(-1).id, to: top[0].id },
    ],
    spawn: { x: squidX - 360, y: FLOOR },
    /** Q's top surface: the walking line crosses it 60% of the way from its back edge to its front at the middle. */
    floorArt: { x1: OUTER_ART.floor.x1, x2: OUTER_ART.floor.x2, depth: 0.6 },
    /** innermind_vog_interrupt: soon after you start, walking toward the foot. */
    vogX: squidX - 260,
    /** make_squid_appear: anywhere on the top run (the run below stays under yMax's line). */
    appear: { x1: walks.top[0][0], x2: walks.top.at(-1)[0], yMax },
    squid: { x: squidX, y: squidY },
    /** end_squiddy_convo: next to the squid. */
    endBox: { x1: squidX - 180, x2: walks.top.at(-1)[0], yMax },
    eyes: O.eyes.map((e) => ({ ...e })),
    tube: outerTube(O),
  };
}

/**
 * The Inner Mind: a white void. Three shards stand across the floor, each a
 * wall too tall to jump, climbed by glass stairs to a glass shelf on its face;
 * glass ledges above carry quoins, the last one a Gurly Drink by the EXIT
 * arrow (crystine_across). Its five Snaps (research/wayback/raw/snaps/
 * gwendolyn_inner_mind/, reference only) set the look: glossy shards with
 * their reflections, faded ones behind, a magenta and a separate orange jelly
 * "beehive", glass domes of treats, glass shelves and purple lightning
 * cracks, all arbito1.swf decos (tools/room-art set gwendolyn_inner_mind).
 */
export function innerLayout(kit) {
  const W = 4400;
  const H = 1100;
  const FLOOR = H - 80;
  // `art` is each wall's shard (S PIF3L2MLDT53HEF: the orange jelly with glass
  // stairs at its side; PIFI2ITVSR53NBP: a glass shelf across a jelly's face).
  const crystals = [
    { id: 'beehive', x1: 1000, x2: 1250, top: 800, color: 'orange', shape: 'hive', art: 'object_4b' },
    { id: 'indigo', x1: 2000, x2: 2300, top: 760, color: 'indigo', shape: 'block', art: 'object_7' },
    { id: 'jade', x1: 2900, x2: 3150, top: 780, color: 'green', shape: 'block', art: 'object_8' },
  ];
  const glass = (id, x1, x2, y) => kit.plat(x1, y, x2, y, 'glass', { id });
  const platforms = [
    kit.plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'im_floor' }),
    glass('im_s1', 860, 940, 935),
    glass('im_s2', 920, 1000, 850),
    glass('im_beehive_top', 1000, 1250, 800),
    glass('im_g1', 1790, 1900, 932),
    glass('im_g2', 1880, 2000, 845),
    glass('im_indigo_top', 2000, 2300, 760),
    glass('im_high', 2110, 2270, 668),
    glass('im_s3', 2730, 2820, 935),
    glass('im_s4', 2800, 2900, 855),
    glass('im_jade_top', 2900, 3150, 780),
    glass('im_d1', 3480, 3600, 935),
    glass('im_d2', 3590, 3770, 852),
  ];
  const barriers = crystals.map((c) => ({ id: `im_wall_${c.id}`, x: c.x1, y: c.top, h: FLOOR - c.top, pc_perm: -1 }));
  const q = (type, x, y) => ({ type, x, y });
  const quoins = [
    q('mood', 420, FLOOR - 40), q('energy', 640, FLOOR - 40), q('mood', 900, 890), q('xp', 1120, 760),
    q('energy', 1500, FLOOR - 40), q('mood', 1840, 890), q('energy', 2150, 720), q('xp', 2190, 628),
    q('mood', 2240, 628), q('currants', 2560, FLOOR - 40), q('energy', 2850, 815), q('mood', 3020, 740),
    q('xp', 3330, FLOOR - 40), q('energy', 3540, 895), q('currants', 3880, FLOOR - 40),
  ];
  // Decor (no collision). x is the art's centre; layers scroll at their factor.
  const s = (art, x, scale = 1, extra = {}) => ({ art, x, scale, ...extra });
  return {
    W,
    H,
    FLOOR,
    platforms,
    barriers,
    crystals,
    spawn: { x: 180, y: FLOOR },
    quoins,
    drink: { x: 3700, y: 852 },
    exit: { x: 4150, y: FLOOR, w: 140, h: 220 },
    /** Purple lightning cracks in the floor: x centre, width scale. */
    cracks: [{ x: 470, w: 1 }, { x: 1560, w: 1.4 }, { x: 2470, w: 1.2 }, { x: 3330, w: 1.5 }, { x: 3960, w: 1.2 }],
    domes: [{ x: 1420, art: 'object_3b' }, { x: 2600, art: 'object_3c' }, { x: 3240, art: 'object_3' }],
    // S PHVGULDS9I820D3 28118 / PIF3L2MLDT53HEF: the magenta jelly stands on its own, apart from the orange one.
    jellies: [s('object_4', 745, 0.8), s('object_4b', 1125, 1, { wall: 'beehive' })],
    /** The dark blue shard behind the last ledges, before the EXIT. */
    front: [s('object_6', 3635, 1.15), s('object_9', 4380, 0.8, { flip: true })],
    /** Faded shards far behind (factor 0.35) and nearer ones (0.65): S 28118, 28120, PHFVB7UGK2D283T. */
    far: { factor: 0.35, base: 760, alpha: 0.4, shards: [s('object_1', 120, 0.6), s('object_8', 430, 0.55), s('object_5', 700, 0.6), s('object_7', 980, 0.55), s('object_2', 1260, 0.6), s('object_9', 1560, 0.5), s('object_6', 1850, 0.55), s('object_1', 2120, 0.5, { flip: true })] },
    mid: { factor: 0.65, base: 880, alpha: 0.82, shards: [s('object_9', 180, 0.75), s('object_2', 600, 0.8), s('object_7', 1000, 0.75, { flip: true }), s('object_5', 1420, 0.85), s('object_1', 1800, 0.8), s('object_8', 2250, 0.7, { flip: true }), s('object_2', 2650, 0.7, { flip: true }), s('object_6', 3000, 0.7)] },
  };
}

/** Gwendolyn's Chamber: dark, still, the ghost a few steps from where you arrive. */
export function chamberLayout(kit) {
  const W = 1700;
  const H = 820;
  const FLOOR = H - 80;
  return {
    W,
    H,
    FLOOR,
    platforms: [kit.plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'gc_floor' })],
    spawn: { x: 300, y: FLOOR },
    // She floats a little over the floor in both screenshots of her rooms (hover is drawn only).
    gwen: { x: 820, y: FLOOR - 6, hover: 34 },
    exit: { x: 110, y: FLOOR },
    trees: [
      { x: 120, h: 470, s: 1.0 }, { x: 330, h: 330, s: 0.8, kind: 'stalk' }, { x: 470, h: 360, s: 0.75 }, { x: 640, h: 520, s: 1.1 },
      { x: 1060, h: 430, s: 0.9 }, { x: 1180, h: 300, s: 0.75, kind: 'stalk' }, { x: 1300, h: 540, s: 1.15 }, { x: 1560, h: 380, s: 0.8 },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Screen overlays (canvas flashes, VOG text, tips)                     */
/* ------------------------------------------------------------------ */

let flashEl = null;
let loopFlash = null;
let tipEl = null;
let tipTimer = 0;
let vogEl = null;

function hudHost() {
  return document.getElementById('rook-woods-hud')?.parentElement || document.getElementById('game-root') || document.body;
}

/** vp_canvas: a full-screen colour that steps through [alpha, secs] pairs. */
function canvasFlash(ctx, { color, steps, loop = false }) {
  ctx.setData('gwenFlash', `${color}${loop ? ':loop' : ''}`);
  if (typeof document === 'undefined') return;
  // Over the game view only (the pack and dialogue stay untinted).
  const host = hudHost();
  const cv = host.querySelector('canvas') || document.querySelector('canvas');
  const box = cv?.getBoundingClientRect();
  const hostBox = host.getBoundingClientRect();
  const el = document.createElement('div');
  const rect = box ? `left:${box.left - hostBox.left}px;top:${box.top - hostBox.top}px;width:${box.width}px;height:${box.height}px` : 'inset:0';
  el.style.cssText = `position:absolute;${rect};z-index:20;pointer-events:none;background:${color};opacity:0`;
  host.appendChild(el);
  const total = steps.reduce((s, [, secs]) => s + secs, 0);
  let at = 0;
  const frames = [{ opacity: 0, offset: 0 }];
  for (const [alpha, secs] of steps) {
    at += secs;
    frames.push({ opacity: alpha, offset: Math.min(1, at / total) });
  }
  const anim = el.animate?.(frames, { duration: total * 1000, iterations: loop ? Infinity : 1 });
  if (loop) {
    stopLoopFlash();
    loopFlash = el;
  } else {
    flashEl = el;
    if (anim) anim.onfinish = () => el.remove();
    else setTimeout(() => el.remove(), total * 1000);
  }
}

function stopLoopFlash() {
  loopFlash?.remove();
  loopFlash = null;
}

/** vp_overlay nuxp_vog_smaller: a short line under the room card. */
function tip(ctx, text, ms = 1500) {
  ctx.setData('gwenTip', text);
  if (typeof document === 'undefined') return;
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.style.cssText = 'position:absolute;left:50%;top:31%;transform:translateX(-50%);z-index:78;pointer-events:none;font:900 clamp(1.1rem,2.6vw,1.6rem) Nunito,"Trebuchet MS",sans-serif;color:#fff;text-shadow:0 2px 0 #3a2420,0 0 12px rgba(0,0,0,.45);transition:opacity .3s;white-space:nowrap';
    hudHost().appendChild(tipEl);
  }
  tipEl.textContent = text;
  tipEl.hidden = false;
  tipEl.style.opacity = '1';
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => {
    if (tipEl) tipEl.style.opacity = '0';
  }, ms);
}

/** The locking innermind_vog_interrupt: four pages, click to advance (no spacebar). */
function vog(ctx, pages) {
  ctx.data.vogOpen = true;
  ctx.activity(pages.join(' '));
  if (typeof document === 'undefined') {
    ctx.data.vogOpen = false;
    return Promise.resolve();
  }
  if (!vogEl) {
    vogEl = document.createElement('div');
    vogEl.setAttribute('role', 'dialog');
    vogEl.style.cssText = 'position:absolute;inset:0;z-index:86;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;cursor:pointer;text-align:center;padding:0 16px;background:radial-gradient(ellipse at center,rgba(60,10,50,.45),rgba(60,10,50,.12) 70%)';
    hudHost().appendChild(vogEl);
  }
  let page = 0;
  return new Promise((resolve) => {
    const render = () => {
      vogEl.innerHTML = `<p style="margin:0;max-width:560px;font:900 clamp(1.25rem,3.6vw,2.15rem)/1.15 Nunito,'Trebuchet MS',sans-serif;color:#fff;letter-spacing:.01em;text-shadow:0 3px 0 #5a1d4a,0 0 18px rgba(80,0,60,.55)"></p>
        <span style="font:800 .8rem Nunito,sans-serif;color:#fff;text-shadow:0 1px 2px #000">&#9656; Click to continue (${page + 1}/${pages.length})</span>`;
      vogEl.querySelector('p').textContent = pages[page];
      ctx.setData('gwenVog', `${page + 1}/${pages.length}`);
    };
    const next = () => {
      page += 1;
      if (page < pages.length) {
        render();
        return;
      }
      vogEl.style.display = 'none';
      vogEl.removeEventListener('click', next);
      ctx.data.vogNext = null;
      ctx.data.vogOpen = false;
      ctx.setData('gwenVog', 'done');
      resolve();
    };
    render();
    vogEl.style.display = 'flex';
    ctx.data.vogNext = next;
    setTimeout(() => vogEl?.addEventListener('click', next), 300);
  });
}

function hideTip() {
  clearTimeout(tipTimer);
  if (tipEl) tipEl.hidden = true;
}

function clearScreen() {
  stopLoopFlash();
  flashEl?.remove();
  flashEl = null;
  clearTimeout(tipTimer);
  if (tipEl) tipEl.hidden = true;
  if (vogEl) vogEl.style.display = 'none';
}

/* ------------------------------------------------------------------ */
/* Actors (squid, cactus, ghost) from the recovered sheets              */
/* ------------------------------------------------------------------ */

function makeActor(ctx, prefix, grid, anchor, speed) {
  const { PIXI, kit } = ctx;
  const sheets = {};
  for (const [name, [cols, rows, count]] of Object.entries(grid)) {
    sheets[name] = kit.sheetFrames(PIXI, `${ART}${prefix}_${name}.webp`, cols, rows, count);
  }
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  spr.anchor.set(anchor[0], anchor[1]);
  spr.animationSpeed = speed;
  const c = new PIXI.Container();
  c.addChild(spr);
  return { c, spr, sheets, state: '' };
}

function playActor(actor, state, { loop = true, then = null } = {}) {
  if (!actor) return;
  const sheet = actor.sheets[state];
  actor.state = state;
  const apply = () => {
    if (actor.spr.destroyed || actor.state !== state || !sheet.frames.length) return;
    actor.spr.textures = sheet.frames;
    actor.spr.loop = loop;
    actor.spr.onComplete = loop ? null : () => then?.();
    actor.spr.gotoAndPlay(0);
  };
  if (sheet.frames.length) apply();
  else onLoaded(sheet.base, () => setTimeout(apply, 0));
}

const SQUID_ANCHOR = [151 / 235, 184 / 251]; // body bottom-centre in the 235 x 251 cell
const SQUID_HOVER = 28;

function addSquid(ctx, variant, x, y) {
  const squid = makeActor(ctx, `squid_${variant}`, SHEETS.squid, SQUID_ANCHOR, 0.5);
  squid.c.x = x;
  squid.c.y = y;
  squid.c.visible = false;
  ctx.add(squid.c, 45);
  squid.target = ctx.register({ classId: 'npc_squid', label: 'Zzybzfrx', subtitle: 'Squirt. Squirt', sprite: squid.c });
  ctx.data.squid = squid;
  return squid;
}

/** setAndBroadcastState('bamfIn'): a pink poof, then the squid. */
function bamfIn(ctx) {
  const squid = ctx.data.squid;
  if (!squid) return;
  squid.c.visible = true;
  squid.shown = true;
  playActor(squid, 'bamfin', { loop: false, then: () => playActor(squid, 'idle') });
  ctx.sound('TELEPORTER_VISIBLE_APPEAR', { volume: 0.25 });
}

/** setAndBroadcastState('bamfOut'): the squid goes up in a poof. */
function bamfOut(ctx) {
  const squid = ctx.data.squid;
  if (!squid) return;
  squid.shown = false;
  playActor(squid, 'bamfout', { loop: false, then: () => { if (!squid.shown) squid.c.visible = false; } });
}

function squidTalk(ctx, on) {
  const squid = ctx.data.squid;
  if (!squid?.shown) return;
  playActor(squid, on ? 'talk' : 'idle');
}

/** The walking surface at x nearest to `nearY` (the held street's platforms). */
function groundAt(ctx, x, nearY) {
  let best = null;
  for (const p of ctx.engine.platforms || []) {
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x < lo || x > hi) continue;
    const y = hi === lo ? p.y1 : (p.x1 <= p.x2 ? p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1) : p.y2 + ((x - p.x2) / (p.x1 - p.x2)) * (p.y1 - p.y2));
    if (best == null || Math.abs(y - nearY) < Math.abs(best - nearY)) best = y;
  }
  return best ?? nearY;
}

function squidAt(ctx, x, feetY) {
  const squid = ctx.data.squid;
  if (!squid) return;
  squid.c.x = x;
  squid.c.y = feetY - SQUID_HOVER;
}

/** A blue swoonerfly falls from the sky at the player's side (npc_swoonerfly fall + land). */
function swoonerfly(ctx, offX, offY) {
  const { PIXI, kit } = ctx;
  const p = ctx.player;
  if (!p) return;
  const fall = kit.sheetFrames(PIXI, `${ART}swoonerfly_fall.webp`, SWOON_FRAMES, 1, SWOON_FRAMES);
  const spr = new PIXI.AnimatedSprite(fall.frames.length ? fall.frames : [PIXI.Texture.EMPTY]);
  standOnFeet(spr);
  spr.animationSpeed = 0.5;
  if (!fall.frames.length) onLoaded(fall.base, () => setTimeout(() => { if (!spr.destroyed) { spr.textures = fall.frames; spr.play(); } }, 0));
  else spr.play();
  const destY = groundAt(ctx, p.x + offX, p.y) + offY * 0.4;
  spr.x = p.x + offX;
  spr.y = destY - 520;
  ctx.add(spr, 46);
  (ctx.data.swoons ||= []).push({ spr, destY, landed: false, stars: null });
  ctx.data.swoonCount = (ctx.data.swoonCount || 0) + 1;
}

function stepSwoons(ctx, dtMs, now) {
  for (const s of ctx.data.swoons || []) {
    if (s.spr.destroyed) continue;
    if (!s.landed) {
      // apiMoveToXY(x, y_destination, 400, 'land'): 400 px a second.
      s.spr.y = Math.min(s.destY, s.spr.y + (400 * dtMs) / 1000);
      if (s.spr.y >= s.destY) {
        s.landed = true;
        s.spr.stop();
        s.spr.texture = textureFromUrl(`${ART}swoonerfly_rest.webp`);
        // npc_swoonerfly.js 45-62 land(): itemstack_overlay rooked, delta_y
        // 20 from its top, 3000 ms (Tiny Speck's rooked.fla: little rooks,
        // a skull and a cloud circling, G273).
        const spr = s.spr;
        const at = itemstackOverlayPoint(spr.x, displayTopOf(spr), { dy: 20 });
        s.stars = playSheetOverlay(ctx.PIXI, 'rooked', { layer: ctx.add(new ctx.PIXI.Container(), 47), at: () => at, durationMs: 3000 });
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Heat (its_so_hot / its_so_hot2)                                      */
/* ------------------------------------------------------------------ */

function setHeat(ctx, id) {
  ctx.data.heat = id || null;
  ctx.data.heatNextAt = id ? Date.now() + HEAT[id].tickMs : 0;
  heatBuff(ctx, id);
}

/**
 * The heat is the source buff the player sees (buffs_apply('its_so_hot') /
 * 'its_so_hot2', buffs_remove on cooling or leaving); stepHeat keeps its tick.
 */
function heatBuff(ctx, id) {
  const engine = ctx.engine;
  if (!engine?.applyBuff) return;
  for (const other of Object.keys(HEAT)) {
    if (other !== id && engine.hasBuff?.(other)) engine.removeBuff(other);
  }
  if (id && !engine.hasBuff?.(id)) engine.applyBuff(id);
}

/** on_tick: the red flash, metabolics_lose_mood(3), "So hot! -N mood!", never below 3. */
export function heatTick(pc, buffId) {
  const def = HEAT[buffId];
  // catalog_buffs.js 1114, 1132: metabolics_lose_mood(3), then metabolics_add_mood(3, true)
  // at zero; both through the doors (G300), so the dead lose nothing.
  const actual = loseMood(pc, def.mood);
  if ((Number(pc.mood) || 0) === 0) gainMetabolic(pc, 'mood', 3, { quiet: true });
  return actual;
}

function stepHeat(ctx, now) {
  const id = ctx.data.heat;
  if (!id || now < ctx.data.heatNextAt) return;
  ctx.data.heatNextAt = now + HEAT[id].tickMs;
  if (ctx.dialogOpen()) return; // a locking conversation pauses the sun
  canvasFlash(ctx, { color: HEAT[id].color, steps: HEAT[id].steps });
  const actual = heatTick(ctx.engine.pc, id);
  if (actual) tip(ctx, `So hot! -${actual} mood!`, 1500);
  ctx.data.moodLost = (ctx.data.moodLost || 0) + actual;
  ctx.engine.updateHud();
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const live = (ctx, epoch) => Boolean(ctx.run && ctx.run.status !== 'left' && ctx.data.epoch === epoch);

function awardOpen() {
  return typeof document !== 'undefined' && Boolean(document.querySelector('#award-screen.is-visible:not([hidden])'));
}

function free(ctx) {
  return !ctx.dialogOpen() && !ctx.engine.acting() && !awardOpen() && !ctx.data.vogOpen && !ctx.data.moment;
}

function resetStuck(ctx) {
  const sec = INSTANCES[ctx.stage]?.exitDelaySec || 0;
  ctx.data.stuckAt = sec ? Date.now() + (ctx.stuckPromptMs?.(sec * 1000) ?? sec * 1000) : 0;
}

/** One npc line in the quest dialogue card. */
function line(ctx, speaker, [text, button]) {
  hideTip();
  return ctx.converse({ title: speaker, kicker: INSTANCES[ctx.stage]?.label || '', beats: [{ text, response: button }] });
}

function questStatus(ctx, id) {
  if (ctx.quest(id).active()) return 'active';
  return (ctx.engine.questState?.completed || []).includes(id) ? 'done' : 'none';
}

/** The chain part in progress (the HUD names it). */
function currentPart(ctx) {
  return [PART3_REPEAT, PART3, PART2, TASK].find((id) => ctx.quest(id).active()) || null;
}

const TITLES = Object.freeze({
  [TASK]: "Gwendolyn's Task",
  [PART2]: "Gwendolyn's Task II",
  [PART3]: "Gwendolyn's Task III",
  [PART3_REPEAT]: "Gwendolyn's Task III",
});

/** Hover in the meditation halo with the Focusing Orb, while the scene cools (step into your own head). */
async function stepInside(ctx, ms = 2600) {
  const { PIXI } = ctx;
  const p = ctx.player;
  if (!p) return;
  ctx.data.moment = true;
  const root = ctx.add(new PIXI.Container(), 60);
  const halo = new PIXI.Graphics();
  root.addChild(halo);
  const base = sourceFromUrl(ORB_TOOL_SHEET.url);
  const frames = [];
  for (let i = 0; i < ORB_TOOL_SHEET.frames; i++) {
    const col = i % ORB_TOOL_SHEET.cols;
    const row = Math.floor(i / ORB_TOOL_SHEET.cols);
    frames.push(frameTexture(base, new PIXI.Rectangle(col * ORB_TOOL_SHEET.frameW, row * ORB_TOOL_SHEET.frameH, ORB_TOOL_SHEET.frameW, ORB_TOOL_SHEET.frameH)));
  }
  const orb = new PIXI.AnimatedSprite(frames);
  orb.anchor.set(0.5);
  orb.width = 52;
  orb.height = 52;
  orb.animationSpeed = 0.42;
  orb.play();
  root.addChild(orb);
  const start = Date.now();
  ctx.data.momentDraw = (now) => {
    const t = now - start;
    const breath = 0.5 - 0.5 * Math.cos((t / 4000) * Math.PI * 2);
    const h = 96;
    const chest = p.y - h * 0.52;
    halo.clear();
    for (const [color, alpha, k] of [[0xd9c8ff, 0.09, 1], [0xc3dcff, 0.1, 0.78], [0xf2ecff, 0.12, 0.55]]) {
      halo.ellipse(p.x, chest, (h * 0.62 + breath * 10) * k, (h * 0.72 + breath * 12) * k).fill({ color: color, alpha: alpha * (0.8 + breath * 0.5) });
    }
    p.pivot.y = Math.min(1, t / 700) * (4 + breath * 6);
    orb.position.set(p.x + 28, p.y - h * 0.34 + ORB_TOOL_SHEET.deltaY + Math.sin(t / 900) * 3);
  };
  await ctx.wait(ms);
  ctx.data.momentDraw = null;
  if (p) p.pivot.y = 0;
  ctx.data.moment = false;
}

function startMusic(ctx, url) {
  stopMusic(ctx);
  const token = (ctx.data.musicToken = (ctx.data.musicToken || 0) + 1);
  Promise.resolve(ctx.engine.playCue?.(url, { volume: 0.45 })).then((stop) => {
    if (ctx.data.musicToken !== token) stop?.();
    else ctx.data.stopMusic = stop;
  }).catch(() => {});
}

function stopMusic(ctx) {
  ctx.data.musicToken = (ctx.data.musicToken || 0) + 1;
  ctx.data.stopMusic?.();
  ctx.data.stopMusic = null;
}

/* ------------------------------------------------------------------ */
/* Area 42                                                              */
/* ------------------------------------------------------------------ */

function enterDesert(ctx) {
  setHeat(ctx, 'its_so_hot'); // location.js onPlayerEnter: buffs_apply('its_so_hot')
  const cactus = makeActor(ctx, 'cactus', SHEETS.cactus, [0.5, 125 / 126], 0.4);
  cactus.c.x = dx(CACTUS.x);
  cactus.c.y = dy(CACTUS.y) + 2;
  ctx.add(cactus.c, 40);
  playActor(cactus, 'idle');
  cactus.target = ctx.register({ classId: 'npc_cactus', label: 'Cactus', subtitle: 'Mind the needles...', sprite: cactus.c });
  ctx.data.cactus = cactus;
  addSquid(ctx, 'blue', 0, 0);
  ctx.data.desertState = -1; // no squid yet
  ctx.data.swoons = [];
}

/** npc_cactus onPlayerCollision -> onConversation -> doCrazyShit. */
async function cactusRant(ctx, epoch) {
  const d = ctx.data;
  d.cactusTalked = true;
  resetStuck(ctx);
  setHeat(ctx, null);
  playActor(d.cactus, 'talk');
  setTimeout(() => { if (d.cactus && !d.cactus.spr.destroyed) playActor(d.cactus, 'idle'); }, 2000);
  for (const beat of CACTUS_LINES) {
    if (!live(ctx, epoch)) return;
    await line(ctx, 'Cactus', beat);
  }
  if (!live(ctx, epoch)) return;
  setHeat(ctx, 'its_so_hot');
  await ctx.wait(2000);
  if (!live(ctx, epoch)) return;
  const p = ctx.player;
  squidAt(ctx, p.x - 150, p.y);
  bamfIn(ctx);
  d.desertState = 0;
  // G318: no activity line here: doCrazyShit (npc_cactus.js 222-227) creates the squid without a word.
}

async function pollNear(ctx, epoch, range = 150) {
  while (live(ctx, epoch)) {
    if (Math.abs(ctx.player.x - ctx.data.squid.c.x) < range) return true;
    await ctx.wait(100);
  }
  return false;
}

async function glideSquid(ctx, epoch, x, y, speed) {
  const s = ctx.data.squid.c;
  while (live(ctx, epoch)) {
    const ddx = x - s.x;
    const ddy = y - s.y;
    const dist = Math.hypot(ddx, ddy);
    if (dist < 4) break;
    const step = Math.min(dist, speed / 10);
    s.x += (ddx / dist) * step;
    s.y += (ddy / dist) * step;
    await ctx.wait(100);
  }
}

/** items/npc_squid.js doDesert, state by state with the source timers. */
async function desertScript(ctx, epoch) {
  const d = ctx.data;
  const p = () => ctx.player;
  const ok = () => live(ctx, epoch);
  const talk = async (state) => {
    d.desertState = state;
    squidTalk(ctx, true);
    await line(ctx, 'Zzybzfrx', DESERT_LINES[state]);
    squidTalk(ctx, false);
  };
  resetStuck(ctx);
  setHeat(ctx, null); // case 0
  await talk(0);
  if (!ok()) return;
  await talk(1);
  if (!ok()) return;
  // case 2
  d.desertState = 2;
  setHeat(ctx, 'its_so_hot');
  bamfOut(ctx);
  squidAt(ctx, p().x - 80, p().y);
  swoonerfly(ctx, 85, 30);
  await ctx.wait(3000);
  // case 4: wait for the squid to sit left of you, then the second sun.
  d.desertState = 4;
  while (ok()) {
    if (d.squid.c.x < p().x - 50) {
      setHeat(ctx, null);
      bamfIn(ctx);
      setHeat(ctx, 'its_so_hot2');
      break;
    }
    squidAt(ctx, p().x - 80, p().y);
    await ctx.wait(500);
  }
  await ctx.wait(500);
  if (!ok()) return;
  setHeat(ctx, null);
  await talk(5);
  if (!ok()) return;
  // case 6, 7
  d.desertState = 6;
  setHeat(ctx, 'its_so_hot2');
  bamfOut(ctx);
  await ctx.wait(1000);
  if (!ok()) return;
  d.desertState = 8;
  swoonerfly(ctx, -200, -20);
  await ctx.wait(2000);
  if (!ok()) return;
  d.desertState = 9;
  squidAt(ctx, p().x - 160, p().y);
  swoonerfly(ctx, 180, 10);
  await ctx.wait(3000);
  if (!ok()) return;
  d.desertState = 10;
  bamfIn(ctx);
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 11;
  ctx.say(d.squid.target, FOLLOW_ME, 1500);
  await ctx.wait(1000);
  if (!ok()) return;
  d.desertState = 12;
  swoonerfly(ctx, -290, 10);
  if (!(await pollNear(ctx, epoch))) return;
  d.desertState = 13;
  squidAt(ctx, p().x - 300, p().y);
  bamfOut(ctx);
  await ctx.wait(1000);
  if (!ok()) return;
  d.desertState = 14;
  bamfIn(ctx);
  await ctx.wait(1000);
  if (!ok()) return;
  d.desertState = 15;
  swoonerfly(ctx, 100, 10);
  ctx.say(d.squid.target, FOLLOW_ME, 4000);
  // The source glides 35 px up from where it hovers; here it keeps its hover over the higher ground at 275.
  const glideX = dx(SQUID_GLIDE.x);
  await glideSquid(ctx, epoch, glideX, groundAt(ctx, glideX, d.squid.c.y) - SQUID_HOVER - 8, SQUID_GLIDE.speed);
  d.desertState = 16;
  if (!(await pollNear(ctx, epoch))) return;
  setHeat(ctx, null);
  await talk(17);
  if (!ok()) return;
  await talk(18);
  if (!ok()) return;
  await talk(19);
  if (!ok()) return;
  // case 20: cooling_down
  d.desertState = 20;
  bamfOut(ctx);
  canvasFlash(ctx, COOLING_DOWN);
  tip(ctx, COOLING_DOWN.tip, COOLING_DOWN.tipMs);
  await ctx.wait(2000);
  if (!ok()) return;
  d.desertState = 21;
  squidAt(ctx, p().x + 100, p().y);
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 22;
  canvasFlash(ctx, ITS_COOL);
  d.cool = true;
  bamfIn(ctx);
  await ctx.wait(500);
  if (!ok()) return;
  await talk(23);
  if (!ok()) return;
  await talk(24);
  if (!ok()) return;
  d.desertState = 25;
  bamfOut(ctx);
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 26;
  squidAt(ctx, p().x - 100, p().y);
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 27;
  bamfIn(ctx);
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 28;
  await ctx.wait(500);
  if (!ok()) return;
  d.desertState = 29;
  await desertQuests(ctx, epoch);
}

/** npc_squid doQuests in Area 42: tower_quest turns in here, part 2 is offered. */
async function desertQuests(ctx, epoch) {
  const d = ctx.data;
  if (d.offering) return;
  d.offering = true;
  try {
    if (ctx.quest(TASK).active()) {
      await ctx.quest(TASK).turnIn();
      d.heat = null; // tower_quest onComplete_custom: buffs_remove('its_so_hot2')
    }
    if (!live(ctx, epoch)) return;
    if (!ctx.quest(PART2).active() && questStatus(ctx, PART2) !== 'done') {
      squidTalk(ctx, true);
      const yes = await ctx.offerQuest(PART2, { kicker: 'Zzybzfrx' });
      squidTalk(ctx, false);
      if (!yes || !live(ctx, epoch)) {
        d.declinedAt = Date.now();
        return;
      }
    }
    if (ctx.quest(PART2).active()) {
      // tower_quest_part2 onAccepted: overlay_dismiss('its_cool'), then The Outer Mind.
      stopLoopFlash();
      d.cool = false;
      await stepInside(ctx);
      if (live(ctx, epoch)) ctx.gotoStage('outer_mind');
    }
  } finally {
    d.offering = false;
  }
}

function tickDesert(ctx, dtMs, now) {
  const d = ctx.data;
  const p = ctx.player;
  stepHeat(ctx, now);
  stepSwoons(ctx, dtMs, now);
  if (!p || !free(ctx)) return;
  const near = (x, y) => Math.abs(p.x - x) < HIT_HALF && Math.abs(p.y - y) < HIT_HALF;
  if (!d.cactusTalked && near(d.cactus.c.x, d.cactus.c.y)) {
    cactusRant(ctx, d.epoch);
    return;
  }
  if (d.desertState === 0 && d.squid.shown && near(d.squid.c.x, d.squid.c.y) && !d.scriptRunning) {
    d.scriptRunning = true;
    desertScript(ctx, d.epoch).finally(() => { d.scriptRunning = false; });
    return;
  }
  // desertState 29 (offer declined): bumping into the squid offers again.
  if (d.desertState === 29 && !d.offering && d.squid.shown && near(d.squid.c.x, d.squid.c.y) && now - (d.declinedAt || 0) > 4000) {
    desertQuests(ctx, d.epoch);
  }
}

/* ------------------------------------------------------------------ */
/* The Outer Mind                                                       */
/* ------------------------------------------------------------------ */

/**
 * The tube (G922): the straight tube picture N (gz_ai_om_tube, made to tile) bent along the tube's centre line as
 * one mesh, a whole number of tiles end to end, each tile's ends meeting the next's (the drop's columns 14-1008
 * match as neighbouring columns do). Bent rather than built from N straights and the U-turn O: the 2012 tube winds
 * (Snaps 191039, 26533) and its turns are tighter than O's (its arms are 170 apart at the tube's 60), so O is not
 * shipped. The tile's dashed edge stays on top along both runs (its bands are otherwise the same top and bottom).
 */
function drawTube(PIXI, kit, tube) {
  const art = OUTER_ART.tube;
  const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  let total = 0;
  for (let i = 1; i < tube.length; i += 1) total += len(tube[i - 1], tube[i]);
  const tileLen = OUTER.T * (art.px[0] / art.px[1]);
  const tiles = Math.max(1, Math.round(total / tileLen));
  const step = total / tiles;
  // Split the line at each tile's end, so each tile maps u 0..1 (its end vertex doubled: u 1, then u 0).
  const pts = [];
  let s = 0;
  for (let i = 0; i < tube.length; i += 1) {
    const p = tube[i];
    if (i > 0) {
      const a = tube[i - 1];
      const d = len(a, p);
      let next = (Math.floor(s / step + 1e-9) + 1) * step;
      while (next < s + d - 1e-6) {
        const t = (next - s) / d;
        pts.push({ x: a.x + (p.x - a.x) * t, y: a.y + (p.y - a.y) * t, w: a.w + (p.w - a.w) * t, s: next, seam: true });
        next += step;
      }
      s += d;
    }
    pts.push({ ...p, s });
  }
  const positions = [];
  const uvs = [];
  const indices = [];
  let last = -1;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    // The left-hand normal is up when running right; running left the tile turns over so its dashes stay on top.
    const flip = tx < 0 ? -1 : 1;
    const nx = ty * flip;
    const ny = -tx * flip;
    const h = p.w / 2;
    const tileU = (p.s / step) % 1;
    const us = p.seam && i > 0 ? [1, 0] : [tileU || (p.s > 0 && i === pts.length - 1 ? 1 : 0)];
    for (const u of us) {
      const k = positions.length / 2;
      positions.push(p.x + nx * h, p.y + ny * h, p.x - nx * h, p.y - ny * h);
      uvs.push(u, flip > 0 ? 0 : 1, u, flip > 0 ? 1 : 0);
      if (last >= 0 && !(us.length === 2 && u === 0)) indices.push(last, last + 1, k, k, last + 1, k + 1);
      last = k;
    }
  });
  const geometry = new PIXI.MeshGeometry({ positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) });
  const mesh = new PIXI.Mesh({ geometry, texture: textureFromUrl(`${kit.DECO_DIR}${art.name}.png`) });
  mesh.eventMode = 'none';
  mesh.tiles = tiles;
  return mesh;
}

/** A glass eye (the plain one, or the one whose socket takes the tube), its ball `2r` across, centred on (x, y). */
function drawEye(PIXI, kit, eye) {
  const art = eye.socket ? OUTER_ART.eyeSocket : OUTER_ART.eye;
  const drawnW = art.px * ((2 * eye.r) / art.ball);
  const spr = kit.deco(PIXI, art.name, eye.x, eye.y, { ax: art.centre[0] / art.px, ay: art.centre[1] / art.px, scale: drawnW / (art.w * 2) });
  spr.eventMode = 'none';
  return spr;
}

/**
 * The Outer Mind (G922): the made head picture behind everything (gz_ai_om_head, L squeezed to 4:3), the two
 * plain eyes, the tube, the eye whose socket takes the tube's end, the checker floor on its rock lip (Q, its top
 * surface fitted to the floor line) and the foot standing on it, the tube's start under its ankle. The eyes'
 * irises are drawn into the pictures and stay put, as in every Snap (191039, 26533, 28116: each looks down and
 * left wherever the player stands).
 */
function buildOuter(ctx) {
  const { PIXI, kit } = ctx;
  const L = outerLayout(kit);
  const root = kit.sceneRoot(PIXI, L.W, L.H);
  // Space, with stars, behind the head where a wide window shows past its picture.
  const space = root.layer(0, 0);
  space.addChild(kit.gradient(PIXI, [[0, '#1d0b3a'], [0.6, '#3a1660'], [1, '#2b0f4d']], 960, 640));
  const stars = new PIXI.Graphics();
  for (let i = 0; i < 90; i++) {
    stars.setFillStyle({ color: 0xffffff, alpha: 0.35 + kit.hash01(`s${i}`) * 0.6 });
    stars.circle(kit.hash01(`x${i}`) * 960, kit.hash01(`y${i}`) * 640, 0.8 + kit.hash01(`r${i}`) * 1.6).fill();
  }
  space.addChild(stars);
  const world = root.layer(1, 2);
  const head = OUTER_ART.head;
  world.addChild(kit.deco(PIXI, head.name, 0, 0, { ax: 0, ay: 0, scale: L.W / (head.w * 2) }));
  const eyes = L.eyes.map((eye) => drawEye(PIXI, kit, eye));
  for (const [i, e] of eyes.entries()) if (!L.eyes[i].socket) world.addChild(e);
  const tube = drawTube(PIXI, kit, L.tube);
  world.addChild(tube);
  for (const [i, e] of eyes.entries()) if (L.eyes[i].socket) world.addChild(e);
  ctx.data.eyes = eyes;
  ctx.data.tubeTiles = tube.tiles;
  // The floor: its top surface's line at `depth` of the way from its back edge to its front, on the floor line.
  const fl = OUTER_ART.floor;
  const k = (fl.x2 - fl.x1) / fl.px[0];
  const top = L.FLOOR - (fl.top + (fl.front - fl.top) * L.floorArt.depth) * k;
  world.addChild(kit.deco(PIXI, fl.name, (fl.x1 + fl.x2) / 2, top, { ay: 0, scale: (fl.x2 - fl.x1) / (fl.w * 2) }));
  // The foot, toes left, its tube end on the tube's start.
  const ft = OUTER_ART.foot;
  const fs = OUTER.foot.s;
  world.addChild(kit.deco(PIXI, ft.name, OUTER.foot.x, OUTER.foot.sole, { ax: 0, ay: 1, scale: (ft.px[0] * fs) / (ft.w * 2), flip: true }));
  return {
    label: INSTANCES.outer_mind.label,
    width: L.W,
    height: L.H,
    background: root,
    platforms: L.platforms,
    spawn: L.spawn,
  };
}

function enterOuter(ctx) {
  const L = outerLayout(ctx.kit);
  ctx.data.outer = L;
  addSquid(ctx, 'purple', L.squid.x, L.squid.y - SQUID_HOVER); // onPlayerEnter: apiSetXY(-543, -950), bamfOut
  ctx.data.mindState = -1;
  startMusic(ctx, MEDITATION_MUSIC.MEDITATIVE_ARTS_01);
}

/** npc_squid makeAppear -> doOuterMind 0..2. */
async function makeAppear(ctx, epoch) {
  const d = ctx.data;
  d.appeared = true;
  d.mindState = 0;
  bamfIn(ctx);
  await ctx.wait(500);
  if (!live(ctx, epoch)) return;
  d.mindState = 1;
  squidTalk(ctx, true);
  await line(ctx, 'Zzybzfrx', OUTER_LINE);
  squidTalk(ctx, false);
  d.mindState = 3;
  if (d.finalPending) finalConvo(ctx, epoch);
}

/** npc_squid finalConvo -> doOuterMind 3..5 -> doQuests. */
async function finalConvo(ctx, epoch) {
  const d = ctx.data;
  if (d.mindState !== 3) {
    if (d.mindState >= 0) d.finalPending = true;
    return;
  }
  d.finalPending = false;
  d.mindState = 4;
  bamfOut(ctx);
  squidAt(ctx, ctx.player.x - 70, ctx.player.y);
  await ctx.wait(500);
  if (!live(ctx, epoch)) return;
  bamfIn(ctx);
  await ctx.wait(500);
  if (!live(ctx, epoch)) return;
  d.mindState = 6;
  await outerQuests(ctx, epoch);
}

/** npc_squid doQuests in The Outer Mind: part 2 turns in, part 3 (or the repeat) is offered. */
async function outerQuests(ctx, epoch) {
  const d = ctx.data;
  if (d.offering) return;
  d.offering = true;
  try {
    if (ctx.quest(PART2).active()) {
      squidTalk(ctx, true);
      await ctx.quest(PART2).turnIn();
      squidTalk(ctx, false);
    }
    if (!live(ctx, epoch)) return;
    const third = thirdPartFor(ctx.engine.questState);
    if (!ctx.quest(PART3).active() && !ctx.quest(PART3_REPEAT).active()) {
      squidTalk(ctx, true);
      const yes = await ctx.offerQuest(third, { kicker: 'Zzybzfrx' });
      squidTalk(ctx, false);
      if (!yes || !live(ctx, epoch)) {
        d.declinedAt = Date.now();
        return;
      }
    }
    await stepInside(ctx, 2200);
    if (live(ctx, epoch)) ctx.gotoStage('inner_mind');
  } finally {
    d.offering = false;
  }
}

function tickOuter(ctx, dtMs, now) {
  const d = ctx.data;
  const L = d.outer;
  const p = ctx.player;
  if (!p || !L) return;
  if (!free(ctx)) return;
  if (!d.vogShown && p.x >= L.vogX) {
    // innermind_vog_interrupt (once: pc['!innermind_vog_interrupt_collided']).
    d.vogShown = true;
    vog(ctx, VOG_LINES);
    return;
  }
  const onMouth = (box) => p.x >= box.x1 && p.x <= box.x2 && p.y <= box.yMax;
  if (!d.appeared && onMouth(L.appear)) {
    makeAppear(ctx, d.epoch);
    return;
  }
  if (d.appeared && !d.ended && onMouth(L.endBox)) {
    d.ended = true; // end_squiddy_convo (once)
    finalConvo(ctx, d.epoch);
    return;
  }
  // mindState 6 (offer declined): bumping into the squid offers again.
  if (d.mindState === 6 && !d.offering && d.squid?.shown && Math.abs(p.x - d.squid.c.x) < HIT_HALF && Math.abs(p.y - d.squid.c.y) < HIT_HALF && now - (d.declinedAt || 0) > 4000) {
    outerQuests(ctx, d.epoch);
  }
}

/* ------------------------------------------------------------------ */
/* The Inner Mind                                                       */
/* ------------------------------------------------------------------ */

/** Where each arbito1.swf shard meets its own reflection: a fraction of the art's height, measured off the renders. */
export const INNER_BASE = Object.freeze({
  object_1: 0.684, object_2: 0.698, object_3: 0.57, object_3b: 0.57, object_3c: 0.57, object_4: 0.721, object_4b: 0.721,
  object_5: 0.769, object_6: 0.771, object_7: 0.72, object_8: 0.785, object_9: 0.751, object_10: 0.06, object_10b: 0.06, platform_2b: 0.12,
});
const INNER_ART = `${ART}inner_mind/`;

/** An arbito1.swf piece standing at (x, baseY): its base on the line, its reflection below it. */
function innerArt(PIXI, name, x, baseY, { scale = 1, sy = scale, alpha = 1, flip = false } = {}) {
  const [file] = GWENDOLYN_INNER_FILES[name];
  const spr = new PIXI.Sprite(textureFromUrl(`${INNER_ART}${file}`));
  spr.anchor.set(0.5, INNER_BASE[name] ?? 1);
  spr.scale.set(flip ? -scale : scale, sy);
  spr.x = x;
  spr.y = baseY;
  spr.alpha = alpha;
  spr.eventMode = 'none';
  return spr;
}

/** A glass shelf (platform_2b) stretched along a glass platform. */
function glassShelf(PIXI, x1, x2, y) {
  const [file, w, h] = GWENDOLYN_INNER_FILES.platform_2b;
  const spr = new PIXI.Sprite(textureFromUrl(`${INNER_ART}${file}`));
  spr.anchor.set(0.5, INNER_BASE.platform_2b);
  spr.scale.set((x2 - x1 + 18) / w, 30 / h);
  spr.x = (x1 + x2) / 2;
  spr.y = y;
  spr.eventMode = 'none';
  return spr;
}

function drawExitArrow(PIXI, kit, x, y) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.moveTo(-70, -14).lineTo(10, -14).lineTo(10, -34).lineTo(64, 0).lineTo(10, 34).lineTo(10, 14).lineTo(-70, 14).closePath().fill(0xc9b2ff);
  g.moveTo(10, -34).lineTo(64, 0).lineTo(10, 0).closePath().fill({ color: 0xff8bc8, alpha: 0.85 });
  g.moveTo(10, 34).lineTo(64, 0).lineTo(10, 0).closePath().fill({ color: 0x7fe0f2, alpha: 0.85 });
  c.addChild(g);
  c.addChild(kit.label(PIXI, 'EXIT', -26, 0, { size: 18, fill: 0xffffff, stroke: { color: 0x7a5fc0, width: 4 },  weight: '900' }));
  c.x = x;
  c.y = y;
  return c;
}

function buildInner(ctx) {
  const { PIXI, kit } = ctx;
  const L = innerLayout(kit);
  const root = kit.sceneRoot(PIXI, L.W, L.H);
  const sky = root.layer(0, 0);
  sky.addChild(kit.gradient(PIXI, [[0, '#ffffff'], [0.7, '#fbfaff'], [1, '#f1f0f8']], 960, 640));
  // Faded shards far behind, nearer ones in between.
  for (const band of [L.far, L.mid]) {
    const layer = root.layer(band.factor, band === L.far ? 1 : 2);
    for (const sh of band.shards) layer.addChild(innerArt(PIXI, sh.art, sh.x, band.base, { scale: sh.scale, alpha: band.alpha, flip: sh.flip }));
  }
  const world = root.layer(1, 3);
  // A glossy white floor with soft reflections.
  const floor = new PIXI.Graphics();
  floor.rect(0, L.FLOOR, L.W, 120).fill(0xffffff);
  floor.rect(0, L.FLOOR, L.W, 3).fill({ color: 0xe9e5f6, alpha: 0.8 });
  world.addChild(floor);
  // Purple lightning cracks across the floor: the fissure's far wall (object_10) with the floor's
  // near lip (object_10b) over it, so a jagged purple sliver shows, as in the Snaps.
  L.cracks.forEach((c, i) => {
    world.addChild(innerArt(PIXI, 'object_10', c.x, L.FLOOR, { scale: c.w, sy: 1, flip: i % 2 === 1 }));
    world.addChild(innerArt(PIXI, 'object_10b', c.x, L.FLOOR + 16, { scale: c.w * 1.04, sy: 1, flip: i % 2 === 1 }));
  });
  // The two jellies (the orange one is the first wall), the other walls' shards, the decor shards.
  for (const j of L.jellies) world.addChild(innerArt(PIXI, j.art, j.x, L.FLOOR, { scale: j.scale }));
  for (const c of L.crystals.filter((w) => w.art !== 'object_4b')) world.addChild(innerArt(PIXI, c.art, (c.x1 + c.x2) / 2, L.FLOOR));
  for (const f of L.front) world.addChild(innerArt(PIXI, f.art, f.x, L.FLOOR, { scale: f.scale, flip: f.flip }));
  for (const dome of L.domes) world.addChild(innerArt(PIXI, dome.art, dome.x, L.FLOOR + 4));
  // Glass stairs, shelves and ledges.
  for (const p of L.platforms.filter((q) => q.style === 'glass')) world.addChild(glassShelf(PIXI, p.x1, p.x2, p.y1));
  world.addChild(drawExitArrow(PIXI, kit, L.exit.x, L.FLOOR - 120));
  return {
    label: INSTANCES.inner_mind.label,
    width: L.W,
    height: L.H,
    background: root,
    platforms: L.platforms,
    barriers: L.barriers,
    spawn: L.spawn,
  };
}

function enterInner(ctx) {
  const { PIXI, kit } = ctx;
  const L = innerLayout(kit);
  ctx.data.inner = L;
  ctx.data.quoins = L.quoins.map((q, i) => {
    const spr = ctx.add(ctx.quoinSprite(q.type, q.x, q.y, 0.62), 30);
    return { ...q, id: `im${i}`, spr, taken: false };
  });
  const drink = new PIXI.Container();
  drink.addChild(kit.icon(PIXI, 'gurly_drink', 0, 0, { scale: 0.85 }));
  drink.x = L.drink.x;
  drink.y = L.drink.y;
  ctx.add(drink, 32);
  ctx.data.drink = ctx.register({ classId: 'gurly_drink', label: 'Gurly Drink', subtitle: 'Put it in your pack', sprite: drink });
  ctx.data.drinkTaken = false;
  startMusic(ctx, MEDITATION_MUSIC.MEDITATIVE_ARTS_02);
}

function takeDrink(ctx) {
  if (ctx.data.drinkTaken) return;
  ctx.data.drinkTaken = true;
  const t = ctx.data.drink;
  ctx.give('gurly_drink', 1);
  ctx.floatText(t.sprite.x, t.sprite.y - 40, '+1 Gurly Drink', '#ffffff');
  ctx.sound('ITEM_PICKUP', { volume: 0.5 });
  t.sprite.visible = false;
  ctx.unregister(t);
}

function tickInner(ctx, dtMs, now) {
  const d = ctx.data;
  const L = d.inner;
  const p = ctx.player;
  if (!p || !L) return;
  const t = now / 1000;
  for (const q of d.quoins || []) {
    if (q.taken || !q.spr || q.spr.destroyed) continue;
    q.spr.y = q.y + Math.sin(t * 3 + q.x / 90) * 5;
    // Ticket 37: the street quoin's own box (kit.js touchesQuoin, items/quoin.js onPlayerCollision 156).
    if (ctx.kit.touchesQuoin(ctx, q)) {
      // Ticket 94: at the daily limit it stays, as a street quoin does.
      if (ctx.collectQuoin(q.type, q.x, q.y)?.reason === 'daily_limit') continue;
      q.taken = true;
      q.spr.visible = false;
      d.quoinsTaken = (d.quoinsTaken || 0) + 1;
    }
  }
  if (!d.drinkTaken && Math.abs(p.x - L.drink.x) < 34 && Math.abs(p.y - L.drink.y) < 24) takeDrink(ctx);
  if (!free(ctx) || d.across) return;
  if (p.x >= L.exit.x - L.exit.w / 2 && p.y > L.FLOOR - L.exit.h) {
    // crystine_across: on to Gwendolyn's Chamber.
    d.across = true;
    ctx.gotoStage('chamber');
  }
}

/* ------------------------------------------------------------------ */
/* Gwendolyn's Chamber                                                  */
/* ------------------------------------------------------------------ */

/**
 * A grey ball-branched tree of the Chamber, as a player's screenshot of the
 * room shows it (covertelephants, 2013-08-28, reference only): a thick trunk,
 * curved boughs ending in big discs, each disc a dark rim round a lighter
 * centre, and small beads on short twigs up the boughs. `kind` 'stalk' is the
 * thin beaded stem that grows between the trees.
 */
function drawGroveTree(PIXI, x, floor, h, s, shade, kind = 'tree') {
  const g = new PIXI.Graphics();
  const ball = (bx, by, r) => {
    g.circle(bx, by, r).fill(shade.leaf);
    g.circle(bx + r * 0.08, by + r * 0.06, r * 0.7).fill(shade.edge);
  };
  if (kind === 'stalk') {
    g.moveTo(x, floor).bezierCurveTo(x - 6 * s, floor - h * 0.4, x + 6 * s, floor - h * 0.75, x, floor - h);
    g.stroke({ width: 5 * s, color: shade.trunk, cap: 'round' });
    const beads = [];
    for (let i = 0; i < 9; i++) {
      const at = 0.2 + i * 0.09;
      const dir = i % 2 ? 1 : -1;
      const by = floor - h * at;
      const ex = x + dir * (16 + (i % 3) * 5) * s;
      g.moveTo(x, by).quadraticCurveTo(x + dir * 8 * s, by - 4 * s, ex, by - 10 * s);
      beads.push([ex, by - 10 * s, (9 - i * 0.35) * s]);
    }
    g.stroke({ width: 3 * s, color: shade.trunk, cap: 'round' });
    for (const [bx, by, r] of beads) ball(bx, by, r);
    ball(x, floor - h - 6 * s, 11 * s);
    return g;
  }
  g.moveTo(x, floor).bezierCurveTo(x - 10 * s, floor - h * 0.4, x + 12 * s, floor - h * 0.7, x, floor - h);
  g.stroke({ width: 26 * s, color: shade.trunk, cap: 'round' });
  const boughs = [[-1, 0.42, 0.75], [1, 0.52, 0.7], [-1, 0.7, 0.55], [1, 0.8, 0.5]];
  const ends = [];
  const beads = [];
  for (const [dir, at, len] of boughs) {
    const by = floor - h * at;
    const ex = x + dir * h * 0.36 * len;
    const ey = by - h * 0.22 * len;
    g.moveTo(x, by).quadraticCurveTo(x + dir * h * 0.2 * len, by - 4, ex, ey);
    ends.push([ex, ey]);
    // Two beads on short twigs along the bough.
    for (const t of [0.4, 0.7]) {
      const tx = x + (ex - x) * t;
      const ty = by + (ey - by) * t * t - 6 * s;
      beads.push([tx, ty - 16 * s, 9 * s]);
      g.moveTo(tx, ty).lineTo(tx, ty - 12 * s);
    }
  }
  g.stroke({ width: 10 * s, color: shade.trunk, cap: 'round' });
  for (const [bx, by, r] of beads) ball(bx, by, r);
  for (const [ex, ey] of ends) ball(ex, ey - 26 * s, 30 * s);
  ball(x, floor - h - 34 * s, 42 * s);
  return g;
}

/** The tiny beaded sprigs at the Chamber's foot (the same screenshot). */
function drawGroveSprig(PIXI, x, floor, s, color) {
  const g = new PIXI.Graphics();
  const h = 46 * s;
  g.moveTo(x, floor).lineTo(x, floor - h).stroke({ width: 2 * s, color, cap: 'round' });
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1;
    const by = floor - h * (0.25 + i * 0.13);
    g.moveTo(x, by).lineTo(x + dir * 6 * s, by - 5 * s).stroke({ width: 1.5 * s, color, cap: 'round' });
    g.circle(x + dir * 6 * s, by - 6 * s, 2.6 * s).fill(color);
  }
  g.circle(x, floor - h - 3 * s, 3 * s).fill(color);
  return g;
}

function buildChamber(ctx) {
  const { PIXI, kit } = ctx;
  const L = chamberLayout(kit);
  const root = kit.sceneRoot(PIXI, L.W, L.H);
  const back = root.layer(0, 0);
  back.addChild(kit.gradient(PIXI, [[0, '#030504'], [0.7, '#0a0e0c'], [1, '#111613']], 960, 640));
  const far = root.layer(0.5, 1);
  const farShade = { trunk: 0x151a18, leaf: 0x131816, edge: 0x1b2220 };
  for (let i = 0; i < 7; i++) far.addChild(drawGroveTree(PIXI, 80 + i * 210, 700, 300 + (i % 3) * 60, 0.7, farShade, i % 2 ? 'stalk' : 'tree'));
  const world = root.layer(1, 2);
  const shade = { trunk: 0x2b3431, leaf: 0x29322f, edge: 0x3d4b47 };
  for (const t of L.trees) world.addChild(drawGroveTree(PIXI, t.x, L.FLOOR, t.h, t.s, shade, t.kind));
  // The floor is the dark itself; only the sprigs mark it.
  const ground = new PIXI.Graphics();
  ground.rect(0, L.FLOOR, L.W, 120).fill(0x030404);
  world.addChild(ground);
  for (let x = 40; x < L.W; x += 70) {
    const k = kit.hash01(`g${x}`);
    if (k < 0.45) continue;
    world.addChild(drawGroveSprig(PIXI, x + k * 30, L.FLOOR + 4, 0.7 + k * 0.6, 0x2c4f46));
  }
  // A soft light where you came in (gwendolyn_chamber_exit).
  const exitGlow = new PIXI.Graphics();
  for (let i = 5; i >= 1; i--) exitGlow.ellipse(L.exit.x, L.FLOOR - 70, 26 + i * 12, 70 + i * 10).fill({ color: 0xcfe9e4, alpha: 0.05 * (6 - i) });
  world.addChild(exitGlow);
  return {
    label: INSTANCES.chamber.label,
    width: L.W,
    height: L.H,
    background: root,
    platforms: L.platforms,
    spawn: L.spawn,
  };
}

function enterChamber(ctx) {
  const { PIXI } = ctx;
  const L = chamberLayout(ctx.kit);
  ctx.data.chamber = L;
  const glow = new PIXI.Graphics();
  // A close, soft glow round her (the screenshots show no wide halo).
  for (let i = 5; i >= 1; i--) glow.ellipse(0, -90, 34 + i * 9, 70 + i * 10).fill({ color: 0xa9f0ff, alpha: 0.03 * (6 - i) });
  glow.x = L.gwen.x;
  glow.y = L.gwen.y - L.gwen.hover;
  ctx.add(glow, 38);
  ctx.data.gwenGlow = glow;
  const gwen = makeActor(ctx, 'gwendolyn', SHEETS.gwendolyn, [56 / 116, 171 / 191], 0.4);
  gwen.c.x = L.gwen.x;
  gwen.c.y = L.gwen.y - L.gwen.hover;
  ctx.add(gwen.c, 40);
  playActor(gwen, 'idle');
  gwen.target = ctx.register({ classId: 'npc_gwendolyn', label: 'Ghost of Gwendolyn', subtitle: 'Speak. With words', sprite: gwen.c });
  ctx.data.gwen = gwen;
  if (chainFinished(ctx.engine.questState)) ctx.solve();
}

/** npc_gwendolyn onPlayerCollision -> offerQuests: part 3 (or the repeat) turns in here. */
async function gwendolynTalk(ctx, epoch) {
  const d = ctx.data;
  if (d.talking) return;
  d.talking = true;
  playActor(d.gwen, 'talk');
  try {
    for (const id of [PART3, PART3_REPEAT]) {
      if (!ctx.quest(id).active()) continue;
      await ctx.quest(id).turnIn();
      if (!live(ctx, epoch)) return;
      d.gwenDone = true;
      ctx.solve();
      // G318: no activity line: the turn-in's completion text is the last word, and she does
      // not fade (npc_gwendolyn.js onPlayerCollision 216-236 only offers; resumeIdling after 3 s).
    }
  } finally {
    d.talking = false;
    d.talkCooldownAt = Date.now() + 3000;
    // resumeIdling after 3000 ms.
    setTimeout(() => { if (d.gwen && !d.gwen.spr.destroyed) playActor(d.gwen, 'idle'); }, 3000);
  }
}

function leaveChamber(ctx) {
  if (ctx.data.exiting) return;
  ctx.data.exiting = true;
  // teleportToLocationDelayed('LTJ10M515812V0C', 102, -534): Corridor Five.
  if (ctx.run) ctx.run.returnTo = { tsid: CHAMBER_EXIT.tsid, x: CHAMBER_EXIT.x, y: CHAMBER_EXIT.y };
  ctx.leave({ transition: ctx.fx() });
}

function tickChamber(ctx, dtMs, now) {
  const d = ctx.data;
  const L = d.chamber;
  const p = ctx.player;
  if (!p || !L) return;
  if (d.gwenGlow && !d.gwenGlow.destroyed) d.gwenGlow.alpha = 0.8 + Math.sin(now / 900) * 0.2;
  if (d.gwen && !d.gwen.c.destroyed) d.gwen.c.y = L.gwen.y - L.gwen.hover + Math.sin(now / 1100) * 4;
  if (!free(ctx)) return;
  const ready = ctx.quest(PART3).active() || ctx.quest(PART3_REPEAT).active();
  if (ready && !d.talking && Math.abs(p.x - L.gwen.x) < HIT_HALF && now > (d.talkCooldownAt || 0)) {
    gwendolynTalk(ctx, d.epoch);
    return;
  }
  if (ctx.run?.status === 'solved' && p.x <= L.exit.x + 30) leaveChamber(ctx);
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

const THEMES = { desert: 'warm', outer_mind: 'lab', inner_mind: 'memory', chamber: 'dark' };
let themeStage = 'desert';

export const room = {
  id: ROOM_ID,
  title: "Gwendolyn's Task",
  // G318: all four templates sit in hub 79 "Tower Quest" (inc_data_maps_prod.js 441; streets 18019-18022).
  kicker: 'Tower Quest',
  icon: `${ART}gwendolyn_icon.webp`,
  hubName: 'Tower Quest',
  durationMs: 0, // exit_delay is the "Are you stuck?" prompt, not a clock
  // #486: every Tower quest makes its rooms with {no_auto_return: true} (tower_quest.js 40,
  // tower_quest_part2.js 39, tower_quest_part3.js 64, tower_quest_part3repeat.js 48): once
  // solved you walk back out of the chamber (leaveChamber), no Go back.
  noAutoReturn: true,
  doneTravelText: 'Go back the way you came in.',
  leaveText: 'Leave the vision quest? Gwendolyn’s Task will start over from Area 42.',
  travelText: 'There is no way out of your own head from here. Use Leave to go back.',
  get theme() {
    return THEMES[themeStage] || 'memory';
  },

  firstStage: (questId) => stageForQuest(questId),

  stageLabel(stage) {
    if (STAGES.includes(stage)) themeStage = stage;
    return INSTANCES[stage]?.label || INSTANCES.desert.label;
  },

  hudTitle(ctx) {
    return TITLES[currentPart(ctx)] || TITLES[ctx.questId] || TITLES[TASK];
  },

  street(ctx, stage) {
    if (stage !== 'desert') return null;
    return { tsid: DESERT_STREET, x: dx(INSTANCES.desert.x), y: dy(INSTANCES.desert.y) };
  },

  build(ctx, stage) {
    if (stage === 'outer_mind') return buildOuter(ctx);
    // The Inner Mind's white void keeps its own light (no Dametime tint, G99).
    if (stage === 'inner_mind') return { ...buildInner(ctx), ownLight: true };
    return buildChamber(ctx);
  },

  enter(ctx, stage) {
    themeStage = stage;
    stopMusic(ctx);
    clearScreen();
    const d = ctx.data;
    const keep = { epoch: (d.epoch || 0) + 1, stopMusic: null, musicToken: d.musicToken };
    for (const key of Object.keys(d)) if (!key.startsWith('_')) delete d[key];
    Object.assign(d, keep);
    resetStuck(ctx);
    if (stage === 'desert') enterDesert(ctx);
    else if (stage === 'outer_mind') enterOuter(ctx);
    else if (stage === 'inner_mind') enterInner(ctx);
    else enterChamber(ctx);
    ctx.data.momentDraw = null;
  },

  tick(ctx, dtMs, now) {
    const d = ctx.data;
    d.momentDraw?.(now);
    const stage = ctx.stage;
    if (stage === 'desert') tickDesert(ctx, dtMs, now);
    else if (stage === 'outer_mind') tickOuter(ctx, dtMs, now);
    else if (stage === 'inner_mind') tickInner(ctx, dtMs, now);
    else if (stage === 'chamber') tickChamber(ctx, dtMs, now);
    // instances_show_exit_prompt every 2 minutes (not in the chamber).
    if (d.stuckAt && now >= d.stuckAt && free(ctx) && !d.offering && !d.scriptRunning) {
      d.stuckAt = 0;
      // G304: a prompts_add with icon_buttons (inc_instances.js 322-344): the prompt stack.
      ctx.prompt({
        text: STUCK_TEXT,
        iconButtons: true,
        choices: [{ label: 'Yes, please', value: 'yes' }, { label: 'No thanks', value: 'no' }],
      }).then((choice) => {
        if (choice === 'yes') ctx.leave();
        else if (choice === 'no') resetStuck(ctx); // instances_exit_via_prompt 'no': ask again in 2 * 60
      });
    }
  },

  verbs(ctx, target) {
    const d = ctx.data;
    if (target === d.squid?.target) {
      const can = d.squid.shown && !d.offering && ((ctx.stage === 'desert' && d.desertState === 29) || (ctx.stage === 'outer_mind' && d.mindState === 6));
      return [{ id: 'talk_to', label: 'Talk to', enabled: can, tooltip: 'Squirt. Squirt' }];
    }
    if (target === d.cactus?.target) {
      return [{ id: 'talk_to', label: 'Talk to', enabled: !d.cactusTalked, tooltip: 'Mind the needles...' }];
    }
    if (target === d.gwen?.target) {
      const can = !d.talking && (ctx.quest(PART3).active() || ctx.quest(PART3_REPEAT).active());
      return [{ id: 'talk_to', label: 'Talk to', enabled: can, tooltip: 'Speak. With words' }];
    }
    if (target === d.drink) return [{ id: 'pick_up', label: 'Pick up', enabled: !d.drinkTaken, tooltip: 'Put it in your pack' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    const d = ctx.data;
    if (target === d.squid?.target && verbId === 'talk_to') {
      if (ctx.stage === 'desert') desertQuests(ctx, d.epoch);
      else outerQuests(ctx, d.epoch);
      return true;
    }
    if (target === d.cactus?.target && verbId === 'talk_to') {
      if (!d.cactusTalked) cactusRant(ctx, d.epoch);
      return true;
    }
    if (target === d.gwen?.target && verbId === 'talk_to') {
      gwendolynTalk(ctx, d.epoch);
      return true;
    }
    if (target === d.drink && verbId === 'pick_up') {
      takeDrink(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const d = ctx.data;
    const stage = ctx.stage;
    const heat = d.heat ? [[HEAT[d.heat].name, `-${HEAT[d.heat].mood} mood`]] : [];
    if (stage === 'desert') {
      // G318: remake objective lines, ours: the chain's quests have no requirements to word
      // them (tower_quest.js 23, tower_quest_part2.js 22, tower_quest_part3.js 22).
      let text = 'It is scorching out here. Look around Area 42.';
      if (d.desertState >= 0 && d.desertState < 2) text = 'Something has appeared beside you.';
      else if (d.desertState >= 2 && d.desertState < 17) text = 'Follow Zzybzfrx.';
      else if (d.desertState >= 17) text = 'Listen to Zzybzfrx.';
      return { text, stats: heat };
    }
    if (stage === 'outer_mind') {
      const text = d.appeared ? 'Go to Zzybzfrx.' : 'Walk the path. Your nearest exit may be above you.';
      return { text, stats: [] };
    }
    if (stage === 'inner_mind') {
      return { text: 'Cross the Inner Mind to the exit.', stats: [['quoins', `${d.quoinsTaken || 0}/${d.inner?.quoins.length || 0}`]] };
    }
    if (ctx.run?.status === 'solved') return { text: 'Go back the way you came in.', stats: [] };
    return { text: 'Speak with Gwendolyn.', stats: [] };
  },

  physics(ctx) {
    // The VOG overlay locks you in place, as does the step inside.
    return ctx.data.vogOpen || ctx.data.moment ? { speed: 0, jump: 0 } : null;
  },

  onLeave(ctx, outcome) {
    stopMusic(ctx);
    clearScreen();
    heatBuff(ctx, null);
    if (ctx.player) ctx.player.pivot.y = 0;
    if (outcome === 'complete' || chainFinished(ctx.engine.questState)) return { leaveFlag: false, noTurnIn: true };
    // location.js onPlayerEnter 443-456: leaving before part 3 is done fails the whole chain, and
    // failQuest removes each part (G313): Gwendolyn offers it again in Room 23.
    ctx.quest(TASK).fail();
    resetChain(ctx.engine.questState);
    ctx.activity("You left the vision quest, so Gwendolyn's Task is gone from your log. Gwendolyn can give it to you again in Room 23.");
    return { keepQuest: true, leaveFlag: false, noTurnIn: true };
  },

  clear(ctx) {
    stopMusic(ctx);
    clearScreen();
    heatBuff(ctx, null);
    if (ctx.player) ctx.player.pivot.y = 0;
  },

  publish(ctx) {
    const d = ctx.data;
    ctx.setData('gwenStage', ctx.stage || '');
    ctx.setData('gwenDesertState', String(d.desertState ?? ''));
    ctx.setData('gwenMindState', String(d.mindState ?? ''));
    ctx.setData('gwenHeat', d.heat || '');
    ctx.setData('gwenCool', d.cool ? '1' : '0');
    ctx.setData('gwenMoodLost', String(d.moodLost || 0));
    ctx.setData('gwenSquid', d.squid ? `${d.squid.shown ? 'shown' : 'hidden'}:${Math.round(d.squid.c.x)},${Math.round(d.squid.c.y)}` : '');
    ctx.setData('gwenSwoons', String(d.swoonCount || 0));
    ctx.setData('gwenVogShown', d.vogShown ? '1' : '0');
    ctx.setData('gwenQuoins', String(d.quoinsTaken || 0));
    ctx.setData('gwenDrink', d.drinkTaken ? '1' : '0');
    ctx.setData('gwenQuests', CHAIN.map((id) => `${id}:${questStatus(ctx, id)}`).join(','));
    ctx.setData('gwenPlayer', ctx.player ? `${Math.round(ctx.player.x)},${Math.round(ctx.player.y)}` : '');
  },

  /** G971: the steps from the stage the quest starts on: the desert's script; the Outer Mind's vog, mind and squid; the Inner Mind's drink; Gwendolyn; then out. */
  autoplaySteps(ctx, mode) {
    const stage = ctx.stage;
    if (stage === 'desert') return mode === 'desert' ? ['desert'] : ['desert', 'exit'];
    if (stage === 'outer_mind') return mode === 'outer' ? ['vog', 'mind', 'outer'] : ['vog', 'mind', 'outer', 'exit'];
    const out = stage === 'inner_mind' ? ['drink', 'inner'] : [];
    if (mode === 'inner') return out;
    out.push('gwendolyn');
    return mode === 'chamber' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const drive = async (until, ms = 90_000) => {
      const end = Date.now() + ms;
      while (Date.now() < end && ctx.run && ctx.run.status !== 'left') {
        if (until()) return true;
        if (ctx.data.vogNext) ctx.data.vogNext();
        else if (ctx.dialogOpen()) ctx.advanceDialog();
        else ctx.advanceAward();
        await ctx.wait(250);
      }
      return until();
    };
    await ctx.wait(800);
    if (ctx.stage === 'desert') {
      // Walk up to the cactus, then keep beside the squid through its script.
      ctx.place(dx(CACTUS.x) - 150, dy(CACTUS.y) - 10);
      await drive(() => ctx.data.desertState >= 0);
      ctx.place(ctx.data.squid.c.x + 60, dy(CACTUS.y) - 10);
      await drive(() => {
        const s = ctx.data.squid;
        if (s && (ctx.data.desertState === 12 || ctx.data.desertState === 16) && Math.abs(ctx.player.x - s.c.x) > 120) {
          ctx.place(s.c.x + 60, ctx.player.y - 10);
        }
        return ctx.stage !== 'desert';
      }, 120_000);
      if (!ctx.step('desert', ctx.stage !== 'desert' && runOutcome(run) !== 'abandoned' && runOutcome(run) !== 'expired')) return 'stuck:desert';
      if (mode === 'desert') return 'desert';
    }
    if (ctx.stage === 'outer_mind') {
      const L = ctx.data.outer;
      ctx.place(L.vogX + 20, L.FLOOR - 8);
      ctx.step('vog', await drive(() => ctx.data.vogShown && !ctx.data.vogOpen));
      ctx.place(700, L.appear.yMax - 40);
      ctx.step('mind', await drive(() => ctx.data.mindState === 3));
      ctx.place(L.squid.x + 60, L.appear.yMax - 40);
      await drive(() => ctx.stage !== 'outer_mind');
      if (!ctx.step('outer', ctx.stage !== 'outer_mind' && runOutcome(run) !== 'abandoned' && runOutcome(run) !== 'expired')) return 'stuck:outer';
      if (mode === 'outer') return 'outer';
    }
    if (ctx.stage === 'inner_mind') {
      const L = ctx.data.inner;
      for (const q of L.quoins) {
        ctx.place(q.x, q.y + 20);
        await ctx.wait(220);
      }
      ctx.place(L.drink.x, L.drink.y - 6);
      ctx.step('drink', await drive(() => ctx.data.drinkTaken, 4000));
      ctx.place(L.exit.x, L.FLOOR - 8);
      await drive(() => ctx.stage !== 'inner_mind');
      if (!ctx.step('inner', ctx.stage === 'chamber')) return 'stuck:inner';
      if (mode === 'inner') return 'inner';
    }
    if (ctx.stage === 'chamber') {
      const L = ctx.data.chamber;
      ctx.place(L.gwen.x - 140, L.FLOOR - 8);
      ctx.step('gwendolyn', await drive(() => ctx.run?.status === 'solved'));
      if (mode === 'chamber') return 'chamber';
      ctx.place(L.exit.x + 10, L.FLOOR - 8);
      await drive(() => !ctx.run || ctx.run.status === 'left', 8000);
    }
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },

  world: {
    /** location.js onPlayerEnter: a later part open on an ordinary street fails the chain. */
    onStreetEnter(wctx) {
      const qs = wctx.engine.questState;
      if (!chainBroken(qs)) return;
      resetChain(qs);
      wctx.quest(TASK).fail();
      // npc_gwendolyn.js 215-233: only Gwendolyn offers it again (as onLeave above says).
      wctx.activity("You left the vision quest, so Gwendolyn's Task is gone from your log. Gwendolyn can give it to you again in Room 23.");
      wctx.save();
    },
  },
};

