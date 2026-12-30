/**
 * The Last Pilgrimage of Esquibeth (quests/last_pilgrimage_of_esquibeth.js
 * and last_pilgrimage_of_esquibeth_reminisce.js): a four-location story walk
 * through the waterfall instances.
 *
 * Source:
 *  - The Grendaline shrine offers it 30 minutes after Giant devotion
 *    (items/npc_shrine_*.js onPlayerCollision; the remake's Magic Rock
 *    delivers it, catalog OFFER_OVERRIDES). onStarted puts you at the
 *    marker_teleport of waterfall_01 (prod LIFQUHITQ583FKK "Eastern Grotto");
 *    the run continues through waterfall_02 (LIFR2OEUQ5832LQ "Western
 *    Grotto"), waterfall_03 (LIFR7REVQ583H6Q "Waterfall Climb") and
 *    waterfall_04_wider (LIFVOTC3H593H7H "Waterfall Hollow"). The 5 * 60
 *    passed to questInstanceLocation (onStarted 108/111, the reminisce
 *    135/138) is the instance's exit delay, not a play clock: after it
 *    "Are you stuck? Do you want to leave this place?" asks
 *    (players/inc_instances.js 317-357, the runtime's shared prompt). This
 *    room has no timer (player.js even holds the new day while you are inside
 *    a waterfall instance). How the lost location events opened the later
 *    waterfalls is unknown, so the one prompt runs from the start of the walk.
 *  - Part 1 has one requirement, the `got_conch` flag ("Find the Conch"), no
 *    rewards and no completion text. onComplete_custom sets end_esquibeth and
 *    locations/location.js then says, 5 s after the next arrival: "Contemplate
 *    well the Last Pilgrimage of Esquibeth. Your knowledge of this hero and her
 *    deeds enables you to participate in Feats."
 *  - The reminisce needs `esquibeth_exit_revealed` ("Go on the Journey") and
 *    `leave` ("Return from the Journey"), pays 500 iMG and 100 Grendaline
 *    favor, and says "What a long, strange trip it's been." It is offered by
 *    the Conch's Reminisce verb (items/conch.js available_quests), only 4 hours
 *    (a game day) after part 1 and after the last repeat or fail (canOffer).
 *  - Leaving any waterfall location for somewhere else fails a quest that is
 *    not complete (onExitLocation).
 *  - items/esquibeth_note_1..5 (the five notes, keys_in_location n),
 *    items/esquibeth_button.js ("Playback Button", a resetting wall_switch),
 *    items/npc_esquibeth_playback.js (Esquibeth's ghost: appear, idle,
 *    note1..note5, disappear), items/conch_decoy.js (the "Conch" on the
 *    pedestal, verb "pick up", tooltip "Pickup") and items/conch.js (music
 *    45000 ms; Blow pays 1000 iMG and 150 Grendaline favor once, after the
 *    quest; Play pays the musicblock freshness XP).
 *  - Sounds (inc_data_sounds.js): the five bells BW_A1/C2/D2/E2/G2,
 *    AMBIENT_WATERFALL(_LEVEL3), WATERFALL_SYMBOL_GLOW, WATERFALL_SUCCESS,
 *    ROCKS_DISAPPEAR and CONCH. The ghost's song is not a sound key: each
 *    playback overlay (glitch-overlays/npc_esquibeth_playbackA/AB/ABC.fla)
 *    streams its own take from frame 84, LIBRARY/Puzzle_Melody_Section_A,
 *    _A_and_B and _A_and_B_and_C_2.1.mp3 (installed as ESQUIBETH_PLAYBACK_*).
 *    Both recordings carry those takes at the ghost's playbacks (chroma match
 *    0.88-0.95). music_map WATERFALL_MELODY (Bells_Waterfall_1.3, 2012-08-29)
 *    is an earlier take of the tune (E G D E C A D, without the repeats); it never
 *    stands out in either recording, so the room does not play it.
 *
 * Lost: all four location geometries and their location events (the
 * narration, the note pickups, the song check, the exits). Rebuilt from the
 * two recordings (BgRgIaeaj9Q part 1, fvin5awPESI the reminisce):
 *  - The narration's words were location events and no CC0 copy survives, so
 *    the narration is the remake's own (G310): only the beats (when a line
 *    shows) follow the recordings. The sound warning is the CC0 overlay's.
 *  - Each grotto hides 3, 4 and then 5 notes ("Found 1 of 3 Notes" ...). With
 *    all found ("You found all the notes. Now, play the song.") Esquibeth's
 *    ghost plays the song at a carved Giant glyph; you play it back on the
 *    notes set into the glyph. The glyph glows, rocks crumble from a passage
 *    and the narration moves you on. The song was recovered from the
 *    takes the ghost plays by matching the five bells, repeats included:
 *    phrase A = E E G D, the second grotto adds B = D E C, the climb adds
 *    C = C A C D (the overlays are npc_esquibeth_playbackA, AB and ABC; 4, 7
 *    and 11 notes, one per mark on each grotto's staff). Beat offsets are the
 *    ghost's own. Which socket rings which bell follows a player's footage of
 *    the original (left E, top G, right D, lower left C).
 *  - Waterfall Hollow is the Esquibeth_End_Overlay library art
 *    (Waterfall_04_Wider.png, Tiny Speck CC0): a faceless copy until
 *    Grendaline fades in through the light. Esquibeth_End_Overlay plays first
 *    (384 frames at 30 fps): she walks to the rock's edge, kneels at the light
 *    and is gone. Then rocks crumble from the pedestal: the Conch (part 1) or
 *    an iMG quoin (the reminisce, as recorded), then out through the light.
 *  - I1109: the location overlays are Tiny Speck's own (OWN_OVERLAYS): she runs
 *    ahead on arrival, a note's sign turns in a glow as you collect it, a note
 *    glows at her hand on each bell, and the sound warning has its icons.
 *    Esquibeth_GiantSymbols_Overlay (morphing signs, 2012-09-06) is not used:
 *    none of the three recordings shows it; the glyphs they show are the decos.
 *  - The Eastern and Western Grottos stand in players' whole-street pictures'
 *    own px, 4000 x 1250 (research/eleven-snaps/Quest Locations, mackenzie's
 *    and cleops', reference only), each piece where they have it
 *    (esquibeth-east-art.js, esquibeth-west-art.js, measured by
 *    tools/room-pieces): a wide lake under the evening sky, the Alakol cliffs
 *    behind, rock islands standing out of it, and under its surface a cavern
 *    with a floor you walk, the glyph carved in its wall. The water is drawn as
 *    the pictures have it, Tiny Speck's haze_gradient_01 stacked and tinted
 *    over the rock from the surface down (dark at the surface, thinning with
 *    depth), not baked into the pieces. The passage out is lower left; the
 *    rubble over it (pieces with ids, measured off the pictures taken before
 *    the song) crumbles when the song is played. Where players' feet stand,
 *    the notes, the glyph, its button and the ghost are read off cleops'
 *    pictures.
 *    Ours, for want of a source: the walk lines (along the islands' lit tops
 *    and the cavern floor), the rubble's wall, and the swimming under the
 *    surface (W266, below the water line: lighter fall, a stronger push up,
 *    bubbles); the recordings show players floating in the water, not how.
 *  - The Climb's terrain is Tiny Speck's Alakol mountaineering set tinted
 *    lavender (G962, BASALT): toppers on the walking lines, column faces,
 *    stepping stones, hanging columns and rubble, as the Snaps show, with the
 *    recovered Alakol cliffs tinted for the far walls.
 *  - The Giant glyphs are Tiny Speck's own esquibeth1.swf decos (glitch-locations,
 *    CC0; tools/esquibeth-art/build.py, js/quest-rooms/esquibeth-art.js):
 *    Spriggan in the Eastern Grotto, Cosma in the Western Grotto and Pot on the
 *    Climb, as players' Snaps show (round3-levels-2026-10-29 and wayback/raw/
 *    snaps/last_pilgrimage_of_esquibeth, reference only). Each glyph carves 3, 4
 *    and 5 note sockets, each marked with its note's sign, so a found note sits
 *    in its own socket. The glyph's _glow art lights it when the song is played,
 *    and its sheetmusiclines staff (01a, 01b, 01c) stands over it. The staff's
 *    progress dots (glyph_dot_01a..e, one per note) are the remake's: each note
 *    played right lights that note's own mark (staffDots); the staff itself
 *    never changes, as in Glitch.
 */

import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=a34d82e0';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { gainMetabolic, loseEnergy } from '../metabolics.js?v=48f784bf';
import { ESQUIBETH_ART, ESQUIBETH_GLYPHS, ESQUIBETH_STAFFS } from './esquibeth-art.js?v=69de54da';
import { standOnFeet } from '../sprite-feet.js?v=1f6b0bc4';
import { CONCH, conchPlayReward, conchVerbsOpen } from '../conch.js?v=846ffad2';
import { measuredView } from '../measured-room.js?v=a07d7042';
import { LAYOUT as EAST_ART } from './esquibeth-east-art.js?v=9e046b91';
import { LAYOUT as WEST_ART } from './esquibeth-west-art.js?v=705bd4d1';
import { holdMoreOverlay, playOverlay } from '../overlays.js?v=e70fb683';

export const ROOM_ID = 'esquibeth';
export const MAIN = 'last_pilgrimage_of_esquibeth';
export const REMINISCE = 'last_pilgrimage_of_esquibeth_reminisce';
const ART = 'assets/sprites/quest-rooms/esquibeth/';
const SFX = 'assets/audio/sfx/';

/** quests/*.js locations, in pilgrimage order. */
export const STAGES = Object.freeze(['waterfall_01', 'waterfall_02', 'waterfall_03', 'waterfall_04_wider']);
/** source: onStarted questInstanceLocation(..., 5*60): the "Are you stuck?" prompt, not a clock. */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** inc_data_maps_prod.js labels of the prod templates. */
export const STAGE_LABELS = Object.freeze({
  waterfall_01: 'Eastern Grotto',
  waterfall_02: 'Western Grotto',
  waterfall_03: 'Waterfall Climb',
  waterfall_04_wider: 'Waterfall Hollow',
});
export const STAGE_TSIDS = Object.freeze({
  waterfall_01: 'LIFQUHITQ583FKK',
  waterfall_02: 'LIFR2OEUQ5832LQ',
  waterfall_03: 'LIFR7REVQ583H6Q',
  waterfall_04_wider: 'LIFVOTC3H593H7H',
});
/** Notes hidden in each location (counted in the recordings). */
export const NOTE_COUNTS = Object.freeze({ waterfall_01: 3, waterfall_02: 4, waterfall_03: 5 });
/**
 * esquibeth_note_1..5 -> its bell. The player's footage of the original (report 803): in the Eastern
 * Grotto (110.4-114.5 s) the left socket (note 1) rings E, the top (2) G and the right (3) D; in the
 * Western (219.7-229.1 s) the lower left (4) rings C. The bottom socket (5) is A, the bell left over.
 */
export const BELLS = Object.freeze({ 1: 'BW_E2', 2: 'BW_G2', 3: 'BW_D2', 4: 'BW_C2', 5: 'BW_A1' });
/** The ghost's takes keep one beat (578 ms), measured on ESQUIBETH_PLAYBACK_ABC.mp3. */
export const BEAT_MS = 578;
/**
 * The song, the one source for what is checked, when the ghost's bells fall and how many marks the
 * staff carries: each phrase as [note, beat], beats counted from the start of the take. A = E E G D,
 * B = D E C, C = C A C D (bell by bell from ESQUIBETH_PLAYBACK_A/AB/ABC.mp3, the player's footage plays
 * back the same notes, repeats included). Each phrase's first note holds two beats.
 */
export const PHRASES = Object.freeze({
  A: Object.freeze([[1, 0], [1, 2], [2, 3], [3, 4]]),
  B: Object.freeze([[3, 6], [1, 7], [4, 8]]),
  C: Object.freeze([[4, 10], [5, 11], [4, 12], [3, 13]]),
});
/** npc_esquibeth_playbackA, AB and ABC: the phrases each grotto's take plays. */
export const STAGE_PHRASES = Object.freeze({ waterfall_01: 'A', waterfall_02: 'AB', waterfall_03: 'ABC' });
const songRows = (stage) => [...(STAGE_PHRASES[stage] || '')].flatMap((p) => PHRASES[p]);
/** The notes to play back, per grotto (4, 7 and 11). */
export const SONGS = Object.freeze(Object.fromEntries(Object.keys(STAGE_PHRASES).map((st) => [st, Object.freeze(songRows(st).map(([n]) => n))])));
/** When each bell sounds (ms from the take's first bell), per grotto. */
export const SONG_BEATS = Object.freeze(Object.fromEntries(Object.keys(STAGE_PHRASES).map((st) => [st, Object.freeze(songRows(st).map(([, b]) => b * BEAT_MS))])));
/** The full song's beats (each grotto's take is the start of it). */
export const SONG_BEATS_MS = SONG_BEATS.waterfall_03;
/** The sheetmusiclines staff over each grotto's glyph: one mark per note of its song. */
export const STAGE_STAFFS = Object.freeze({ waterfall_01: '01a', waterfall_02: '01b', waterfall_03: '01c' });
/** npc_esquibeth_playbackA/AB/ABC: the overlay's own melody take per grotto. */
export const PLAYBACK_SOUNDS = Object.freeze({
  waterfall_01: 'ESQUIBETH_PLAYBACK_A',
  waterfall_02: 'ESQUIBETH_PLAYBACK_AB',
  waterfall_03: 'ESQUIBETH_PLAYBACK_ABC',
});
/** The takes' first bell sounds 30 ms into the file. */
export const PLAYBACK_LEAD_MS = 30;
/** Esquibeth_End_Overlay: 384 frames at 30 fps, then stop(). She fades out in its last 80 or so. */
export const DANCE_MS = 12_800;
/**
 * I1109: Tiny Speck's own Esquibeth overlays (tools/overlays/build.mjs, overlays-more.json), each on
 * the bottom centre of its stage as location overlays stand.
 *  - start: esquibeth_start_overlay (587 x 562, 173 frames), a fixed spot in the Eastern Grotto fitted
 *    on two of cleops' pictures (0.93 and 0.92); the recordings play it twice, starting 1.5 s after the
 *    narration closes.
 *  - end: Esquibeth_End_Overlay (373 x 215), fitted on cleops' Waterfall Hollow3 and 7 (three frames
 *    agree); px of the 1700 x 700 picture, so it takes the Hollow's scale.
 *  - collect: esquibeth_note_collect (92.6 x 132.45, 24 frames at 24 fps): its sign's centre is 46 px
 *    over the stage's foot, and lies on the note.
 *  - notes: npc_esquibeth_playbackABC's note discs, 93.4 px under her middle.
 */
export const OWN_OVERLAYS = Object.freeze({
  start: Object.freeze({ key: 'esquibeth_start_overlay', x: 3429.5, y: 840, waitMs: 1500, durationMs: Math.round((173 / 30) * 2000) }),
  end: Object.freeze({ key: 'Esquibeth_End_Overlay', x: 640.5, y: 531, stageW: 373 }),
  collect: Object.freeze({ key: 'esquibeth_note_collect', dy: 46, durationMs: 1000 }),
  notes: Object.freeze({ key: 'esquibeth_playback_notes', durationMs: 267 }),
});
const NO_FADE = Object.freeze({ inMs: 0, outMs: 0 });
/**
 * Which of npc_esquibeth_playback's note poses goes with each of our notes. The item's note4 and note5
 * are the other way round from ours: in the overlays the pose that throws the C (our note 4) is note5's
 * and the low A (our note 5) note4's. Only the pose changes: the song, bells and signs stay as #803 has them.
 */
export const GHOST_POSE = Object.freeze({ 1: 'note1', 2: 'note2', 3: 'note3', 4: 'note5', 5: 'note4' });
/** location.js: the end vog waits 5 s after the next arrival. */
export const END_VOG_DELAY_MS = 5000;
/** items/conch.js: the Conch's rules live in js/conch.js (its Play for is online, #847). */
export { CONCH, conchPlayReward };
/** canOffer: part 1 and every repeat (or fail) wait 4 hours. */
export const REMINISCE_WAIT_HOURS = 4;

export const LINES = Object.freeze({
  // The words on Tiny Speck's CC0 turn_up_sound overlays (inc_data_overlays.js 186):
  // glitch-overlays/turn_up_sound_overlay_2.fla and turn_up_sound_overlay.fla, LIBRARY/Symbol 1.xml.
  soundBanner: 'Sound required! Turn up your speakers and in-game volume sliders.',
  soundLog: 'This quest requires sound. Please Turn up your speakers and game sound.',
  // Remake copy (G310): the location events that spoke here are lost.
  intro: [
    'A memory of Esquibeth,\none of the Ancient Heroes.',
    'Find the notes in each grotto\nand learn her song.',
  ],
  found: (k, n) => `Notes: ${k} / ${n}`,
  allFound: 'All the notes are here. Listen, then play them back.',
  after: {
    waterfall_01: 'The rocks give way. On through the caves.',
    waterfall_02: 'Up towards the falls.',
    waterfall_03: '',
  },
  hollow: 'Grendaline hears the song.',
  memento: 'A Conch, to remember the pilgrimage by.',
  // locations/location.js 461.
  endVog: 'Contemplate well the Last Pilgrimage of Esquibeth. Your knowledge of this hero and her deeds enables you to participate in Feats.',
});

/* ------------------------------------------------------------------ */
/* Pure rules                                                           */
/* ------------------------------------------------------------------ */

/** One note played back against the song: { ok, done, entered }. A wrong note starts over. */
export function songStep(song, entered, note) {
  const list = Array.isArray(entered) ? entered : [];
  if (song[list.length] === note) {
    const next = [...list, note];
    return { ok: true, done: next.length === song.length, entered: next };
  }
  return { ok: false, done: false, entered: [] };
}

export function nextStage(stage) {
  const i = STAGES.indexOf(stage);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1] : null;
}

/* ------------------------------------------------------------------ */
/* Layouts (world px, y down; a block's top is its walking line)        */
/* ------------------------------------------------------------------ */

/** Basalt blocks [x1, x2, top] from the left edge to the right. */
const blocks = (rows) => rows.map(([x1, x2, top]) => ({ x1, x2, top }));

/**
 * W266: the water line of both grottos, where the swimming starts. The pictures' surface is at y 729 in the Eastern
 * Grotto and 722 in the Western (the drawn water is the layouts' own); one line for both keeps the swim the same.
 */
export const WATER_SURFACE_Y = 725;

/** A walk line [[x, y], ...] left to right, its id. */
const line = (id, ...pts) => ({ id, pts });

/** The Western Grotto's walk lines: the two islands' lit tops and the cavern floor. */
const WEST_LINES = [
  // The left island: low rocks at the water, its steps and the plateau under the golden falls.
  line('w_a0', [600, 705], [760, 700]),
  line('w_a1', [700, 668], [830, 662]),
  line('w_a', [640, 634], [980, 634]),
  line('w_b', [940, 526], [1185, 526]),
  line('w_c', [1075, 486], [1260, 470], [1510, 462]),
  line('w_d', [1400, 493], [1645, 493]),
  line('w_e', [1410, 557], [1844, 557]),
  line('w_f', [1640, 704], [1850, 704]),
  // The right island, terrace over terrace, and the low rocks off its right.
  line('w_g', [2250, 655], [2600, 660]),
  line('w_l', [2600, 668], [2950, 675], [3190, 669]),
  line('w_h', [2362, 530], [2612, 530]),
  line('w_i', [2500, 460], [2750, 455]),
  line('w_j', [2690, 385], [2943, 390], [3072, 403]),
  line('w_k', [3000, 475], [3250, 475]),
  line('w_m', [2700, 550], [3000, 550]),
  line('w_n', [3075, 565], [3475, 585]),
  line('w_o', [3392, 690], [3672, 705]),
  // The cavern floor, from the passage to the arrival.
  line('w_floor', [225, 1137], [2800, 1133], [3500, 1120], [4000, 1117]),
];
const WEST_QUOINS = [
  { x: 2820, y: 390 - 70, type: 'xp' },
  { x: 1300, y: 468 - 70, type: 'currants' },
];

export function stageLayout(stage) {
  if (stage === 'waterfall_01') {
    // Eastern Grotto: the lit tops of the rock islands, highest at the arrival on the right, then the cavern floor
    // under the water (cleops: feet at 3725, 400 on arrival and 1045, 1140 by the glyph).
    return {
      stage,
      width: EAST_ART.size[0],
      height: EAST_ART.size[1],
      waterY: WATER_SURFACE_Y,
      art: EAST_ART,
      sky: 'dusk',
      measured: true,
      lines: [
        line('e_a', [885, 697], [1230, 693]),
        line('e_b', [1150, 496], [1395, 496]),
        line('e_c', [1225, 609], [1650, 600]),
        line('e_d', [1565, 528], [1860, 528]),
        line('e_e', [1785, 421], [2200, 419]),
        line('e_f', [2165, 560], [2700, 560]),
        line('e_g', [2290, 448], [2545, 448]),
        line('e_i', [2785, 543], [3030, 553], [3285, 563]),
        line('e_j', [3060, 462], [3305, 462]),
        line('e_k', [3370, 496], [3615, 496]),
        line('e_l', [3395, 444], [3590, 438], [3640, 412], [3700, 400], [3910, 399]),
        line('e_o', [3830, 327], [4000, 327]),
        line('e_floor', [250, 1135], [2240, 1130], [2700, 1130], [3000, 1100], [3300, 1080], [4000, 1075]),
      ],
      // The passage's back wall, and the rubble's: rock from the top of the room down (nothing to stand on left of it).
      walls: [{ id: 'e_end', x: 250, y: 0, h: 1135 }],
      rocks: { id: 'e_rocks', x: 640, y: 0, h: 1135 },
      blocks: [],
      ledges: [],
      caves: [],
      // cleops' pictures: the orbs at 1290, 390 (over the left island), 1932, 1012 and 2592, 1025 (under the water).
      notes: [{ n: 3, x: 1290, y: 442 }, { n: 1, x: 1932, y: 1064 }, { n: 2, x: 2592, y: 1077 }],
      // The glyph stands carved in the cavern wall over the floor, its foot at 1040 as the pictures have it.
      glyph: { x: 817, y: 1133, lift: 93, name: 'spriggan', staff: STAGE_STAFFS.waterfall_01, scale: 1 },
      button: { x: 892, y: 1116 },
      exit: { x: 400, y: 1134 },
      spawn: { x: 3725, y: 400 },
      ghost: { x: 3225, y: 563 },
      quoins: [{ x: 1990, y: 419 - 70, type: 'xp' }, { x: 3150, y: 462 - 70, type: 'mood' }],
      intro: true,
    };
  }
  if (stage === 'waterfall_02') {
    // Western Grotto: you arrive on the cavern floor on the right (cleops: feet at 3783, 1117, as the recording) and
    // swim up to the islands; the golden falls are on the left.
    return {
      stage,
      width: WEST_ART.size[0],
      height: WEST_ART.size[1],
      waterY: WATER_SURFACE_Y,
      art: WEST_ART,
      sky: 'gold',
      measured: true,
      lines: WEST_LINES,
      walls: [{ id: 'w_end', x: 225, y: 0, h: 1140 }],
      rocks: { id: 'w_rocks', x: 545, y: 0, h: 1140 },
      blocks: [],
      ledges: [],
      caves: [],
      // cleops' pictures: the orbs at 1092, 350 and 2653, 503 (above), 1312, 850 and 2775, 1083 (under the water).
      notes: [{ n: 1, x: 2653, y: 555 }, { n: 4, x: 2775, y: 1135 }, { n: 3, x: 1312, y: 902 }, { n: 2, x: 1092, y: 402 }],
      // cleops: the glyph's foot at 1021 over the floor, its Playback button at 767, 1042, her feet at 862, 1137.
      glyph: { x: 662, y: 1137, lift: 116, name: 'cosma', staff: STAGE_STAFFS.waterfall_02, scale: 1 },
      button: { x: 767, y: 1106 },
      exit: { x: 300, y: 1137 },
      spawn: { x: 3783, y: 1117 },
      quoins: WEST_QUOINS,
    };
  }
  if (stage === 'waterfall_03') {
    // Zigzag stepping stones, 180 wide, 40 apart and 82 up: one ordinary jump each.
    const xs = [380, 600, 820, 1040, 1260, 1040, 820, 600, 380, 160, 380, 600, 820, 1040, 1260, 1040, 820, 600, 380, 600, 820];
    const steps = xs.map((x1, k) => ({ x1, x2: x1 + 180, y: 2420 - k * 82 }));
    const mid = (k) => ({ x: steps[k].x1 + 90, y: steps[k].y });
    return {
      stage,
      width: 1800,
      height: 2620,
      sky: 'rose',
      blocks: blocks([[0, 1800, 2500]]),
      top: { x1: 1080, x2: 1800, y: 700 },
      ledges: steps,
      caves: [],
      notes: [{ n: 2, ...mid(2) }, { n: 4, ...mid(7) }, { n: 5, ...mid(9) }, { n: 3, ...mid(13) }, { n: 1, ...mid(17) }],
      glyph: { x: 1300, y: 700, name: 'pot', staff: STAGE_STAFFS.waterfall_03, scale: 0.8 },
      button: { x: 1180, y: 700 },
      exit: { x: 1690, y: 700 },
      spawn: { x: 200, y: 2500 },
      quoins: [{ x: mid(8).x, y: mid(8).y - 70, type: 'xp' }, { x: mid(14).x, y: mid(14).y - 70, type: 'energy' }],
      climb: true,
    };
  }
  return null;
}

/**
 * Waterfall Hollow: the overlay art's floor, traced on the 1700 x 700 picture
 * (art px), then scaled so the avatar stands as tall against the rock as in the
 * recordings (about 1.35x the overlay's preview size).
 */
export const HOLLOW_ART = Object.freeze({
  width: 1700,
  height: 700,
  floor: [[150, 540], [470, 540], [530, 452], [1100, 442], [1250, 414], [1460, 402], [1640, 402]],
  spawn: { x: 230, y: 540 },
  pedestal: { x: 1293, y: 346, floor: 414 },
  rubble: { x: 1290, y: 414 },
  exit: { x1: 1400, x2: 1640, y: 402 },
  light: { x: 1430, y: 260 },
  revealX: 1050,
});
export const HOLLOW_SCALE = 1.35;
const hs = (v) => Math.round(v * HOLLOW_SCALE);
const hp = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hs(v)]));
export const HOLLOW = Object.freeze({
  scale: HOLLOW_SCALE,
  width: hs(HOLLOW_ART.width),
  height: hs(HOLLOW_ART.height) + 60,
  floor: HOLLOW_ART.floor.map(([x, y]) => [hs(x), hs(y)]),
  spawn: hp(HOLLOW_ART.spawn),
  pedestal: hp(HOLLOW_ART.pedestal),
  rubble: hp(HOLLOW_ART.rubble),
  exit: hp(HOLLOW_ART.exit),
  light: hp(HOLLOW_ART.light),
  revealX: hs(HOLLOW_ART.revealX),
});

/** The platform lines of a layout. */
export function stagePlatforms(kit, stage) {
  if (stage === 'waterfall_04_wider') {
    const out = [];
    const f = HOLLOW.floor;
    for (let i = 0; i < f.length - 1; i++) out.push(kit.plat(f[i][0], f[i][1], f[i + 1][0], f[i + 1][1], 'invisible', { id: `hollow_${i}` }));
    return out;
  }
  const L = stageLayout(stage);
  if (L.lines) return L.lines.flatMap((l) => l.pts.slice(1).map((p, i) => kit.plat(l.pts[i][0], l.pts[i][1], p[0], p[1], 'invisible', { id: `${l.id}${i}` })));
  const out = L.blocks.map((b, i) => kit.plat(b.x1, b.top, b.x2, b.top, 'invisible', { id: `${stage}_b${i}` }));
  L.ledges.forEach((l, i) => out.push(kit.plat(l.x1, l.y, l.x2, l.y, 'invisible', { id: `${stage}_l${i}` })));
  if (L.top) out.push(kit.plat(L.top.x1, L.top.y, L.top.x2, L.top.y, 'invisible', { id: `${stage}_top` }));
  return out;
}

/** Step faces between neighbouring blocks: walls under the higher top (walking down passes). */
export function stageBarriers(stage) {
  if (stage === 'waterfall_04_wider') {
    // #817: the art closes the floor at both ends with rock (the boulders left of the arrival, the
    // cave wall right of the light), where the traced floor stops short of the scene's edges: a
    // wall at each end, or a walk off one drops to the scene's empty bottom with no way back.
    const f = HOLLOW.floor;
    return [f[0], f.at(-1)].map(([x], i) => ({ id: `hollow_end${i}`, x, y: 0, h: HOLLOW.height, pc_perm: null }));
  }
  const L = stageLayout(stage);
  if (!L) return [];
  // A measured grotto: the passage's back wall, and the rubble over the passage until the song opens it.
  if (L.lines) return [...L.walls, L.rocks].map((w) => ({ ...w, pc_perm: null }));
  const out = [];
  for (let i = 0; i < L.blocks.length - 1; i++) {
    const a = L.blocks[i];
    const b = L.blocks[i + 1];
    if (a.top === b.top) continue;
    const top = Math.min(a.top, b.top);
    out.push({ id: `${stage}_step${i}`, x: a.x2, y: top, h: Math.abs(a.top - b.top), pc_perm: null });
  }
  return out;
}

/**
 * The glyph's art sits this far above the floor (scaled). Players' Snaps of all three grottos
 * show its bottom about two thirds of an avatar's height up, and the glyph a little shorter
 * than an avatar (the Climb's Pot smaller still, so `scale` differs per grotto).
 */
export const GLYPH_LIFT = 78;
/** The staff's bottom overlaps the glyph's top by this much (stage px), as in the Snaps. */
export const STAFF_OVERLAP = 6;

/**
 * Where a grotto's glyph, its glow, sockets and staff go (world px). Positions come from the art's
 * stage (js/quest-rooms/esquibeth-art.js): the glyph is centred on glyph.x with its bottom
 * GLYPH_LIFT over the floor at glyph.y; the staff is centred over it.
 */
export function glyphPlacement(stage) {
  const L = stageLayout(stage);
  if (!L) return null;
  const gl = L.glyph;
  const s = gl.scale;
  const art = ESQUIBETH_ART[`glyph_${gl.name}_01a`];
  const glowArt = ESQUIBETH_ART[`glyph_${gl.name}_glow_01a`];
  const staffArt = ESQUIBETH_ART[`glyph_sheetmusiclines_${gl.staff}`];
  const info = ESQUIBETH_GLYPHS[gl.name];
  const ox = gl.x - (art.trim[0] + art.w / 2) * s;
  const oy = gl.y - (gl.lift ?? GLYPH_LIFT) - (art.trim[1] + art.h) * s;
  const top = oy + art.trim[1] * s;
  const sx = gl.x - (staffArt.trim[0] + staffArt.w / 2) * s;
  const sy = top + STAFF_OVERLAP * s - (staffArt.trim[1] + staffArt.h) * s;
  const at = (x0, y0, a) => ({ file: a.file, x: x0 + a.trim[0] * s, y: y0 + a.trim[1] * s, w: a.w * s, h: a.h * s, scale: s });
  return {
    name: gl.name,
    scale: s,
    glyph: at(ox, oy, art),
    glow: at(ox + info.glow[0] * s, oy + info.glow[1] * s, glowArt),
    staff: at(sx, sy, staffArt),
    centre: { x: gl.x, y: top + (art.h * s) / 2 },
    sockets: Object.fromEntries(Object.entries(info.sockets).map(([n, [x, y]]) => [n, { x: ox + x * s, y: oy + y * s }])),
    marks: ESQUIBETH_STAFFS[gl.staff].map(([x, y]) => ({ x: sx + x * s, y: sy + y * s })),
  };
}

/**
 * The progress dots (the remake's, on Tiny Speck's unchanged staff): the song's i-th note lights the
 * staff's i-th mark, the mark Glitch drew for that note, so a rising note lights a higher mark and a
 * repeated note its own next mark. The staff carries exactly one mark per note (tested).
 */
export function staffDots(stage, place = glyphPlacement(stage)) {
  const song = SONGS[stage] || [];
  if (!place || place.marks.length !== song.length) throw new Error(`esquibeth: ${stage} staff has ${place?.marks.length} marks for ${song.length} notes`);
  return song.map((n, i) => ({ n, i, mark: place.marks[i] }));
}

/** The glyph_dot art for note n (01a for note 1 ... 01e for note 5). */
export function noteDot(n) {
  return ESQUIBETH_ART[`glyph_dot_01${'abcde'[n - 1]}`];
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

/**
 * G962: the grottos and the climb are Tiny Speck's Alakol mountaineering set tinted lavender, as
 * players' Snaps show (snap 93906 at 1:1 matches platform_topper_01a_al1 and
 * platform_horizontal_ledge_mountaineering_01a_al1 drawing for drawing; research/art-briefs/
 * quest-rooms-pack3-2026-11-17/02-esquibeth-basalt, reference only). Each piece's [name, width,
 * height] is its 2x file; the set is laid at its stage size (half the file), toppers on the walking
 * lines, column faces under them, stepping stones, hanging columns and the rubble heaps.
 */
export const BASALT = Object.freeze({
  toppers: Object.freeze([['platform_topper_01a_al1', 588, 210], ['platform_topper_01b_al1', 612, 148], ['platform_topper_02a_al1', 1030, 242], ['platform_topper_02b_al1', 432, 278]]),
  ledges: Object.freeze([['platform_horizontal_ledge_mountaineering_01a_al1', 1030, 342], ['platform_horizontal_ledge_mountaineering_01b_al1', 594, 252]]),
  faces: Object.freeze([['cliff_face_mountaineering_01a_al1', 1336, 878], ['cliff_face_mountaineering_01b_al1', 974, 834], ['cliff_face_mountaineering_01c_al1', 620, 846], ['cliff_face_mountaineering_01d_al1', 440, 588], ['cliff_face_mountaineering_01e_al1', 470, 514]]),
  stones: Object.freeze([['cliff_face_plat_01a_al1', 224, 194], ['cliff_face_plat_01b_al1', 346, 164]]),
  cones: Object.freeze([['platform_cone_base_01a_al1', 412, 866], ['platform_cone_base_01b_al1', 382, 504]]),
  rubble: Object.freeze([['rock_rubble_01a_al1', 554, 274], ['rock_rubble_01b_al1', 300, 218], ['rock_rubble_01c_al1', 544, 178], ['rock_rubble_01e_al1', 416, 268], ['rock_rubble_01g_al1', 146, 98]]),
  // The brief's lit tint (0.86, 0.74, 0.95); darker in the caves and on the climb, as the Snaps show.
  tint: Object.freeze({ lit: 0xdbbdf2, cave: 0x9c86b6, climb: 0xa58cb0, wall: 0x5a4a70 }),
  /** Stage size: the files are drawn at 2 px a unit. */
  scale: 0.5,
  /** A topper's top edge stands this far over its walking line (the feet land on the cap's face). */
  capRise: 16,
});

function inCave(L, x) {
  return (L.caves || []).some((c) => x >= c.x1 && x <= c.x2);
}

/** n pieces across x1..x2, each a little wider than its share so they overlap (no gaps). */
function spans(x1, x2, each) {
  const n = Math.max(1, Math.round((x2 - x1) / each));
  const w = (x2 - x1) / n;
  return Array.from({ length: n }, (_, i) => ({ cx: x1 + w * (i + 0.5), w: w * 1.12 }));
}

function pick(list, key, kit) {
  return list[Math.floor(kit.hash01(key) * list.length) % list.length];
}

/** One Alakol piece, width w, its height at stage scale times `squash`; anchored (ax, ay). */
function basaltPiece(PIXI, kit, [name, pw, ph], x, y, w, { tint, flip = false, ay = 0, squash = 1, flipY = false } = {}) {
  const sx = w / pw;
  const sy = BASALT.scale * squash * (flipY ? -1 : 1);
  return kit.deco(PIXI, name, x, y, { scale: sx, sy, flip, tint, ay });
}

/** A terrace: column faces from under the cap down to `bottom`, the cap on its walking line. */
function drawBasalt(PIXI, layer, x1, x2, top, bottom, tint, seedKey, kit, { ledgeEnds = false } = {}) {
  const faces = new PIXI.Container();
  for (const [i, c] of spans(x1, x2, 300).entries()) {
    for (let y = top + 34, row = 0; y < bottom; row += 1) {
      const piece = pick(BASALT.faces, `${seedKey}:f${i}:${row}`, kit);
      const spr = basaltPiece(PIXI, kit, piece, c.cx, y, c.w, { tint, flip: kit.hash01(`${seedKey}:ff${i}:${row}`) < 0.5 });
      faces.addChild(spr);
      y += piece[2] * BASALT.scale * 0.82;
    }
  }
  layer.addChild(faces);
  const caps = spans(x1 - 8, x2 + 8, 270);
  for (const [i, c] of caps.entries()) {
    const end = i === 0 || i === caps.length - 1;
    const useLedge = (ledgeEnds && end) || kit.hash01(`${seedKey}:l${i}`) < 0.25;
    const piece = useLedge ? pick(BASALT.ledges, `${seedKey}:lp${i}`, kit) : pick(BASALT.toppers, `${seedKey}:t${i}`, kit);
    layer.addChild(basaltPiece(PIXI, kit, piece, c.cx, top - BASALT.capRise, c.w, { tint, flip: kit.hash01(`${seedKey}:tf${i}`) < 0.5 }));
  }
}

/** A floating stepping stone (the climb): cliff_face_plat, its cap on the walking line. */
function drawSlab(PIXI, layer, l, tint, kit) {
  const piece = pick(BASALT.stones, `slab${l.x1}:${l.y}`, kit);
  const w = (l.x2 - l.x1) + 24;
  // Squashed so stones one step apart in the zigzag do not cover each other (82 up, 220 across).
  layer.addChild(basaltPiece(PIXI, kit, piece, (l.x1 + l.x2) / 2, l.y - BASALT.capRise, w, { tint, flip: kit.hash01(`slabf${l.x1}:${l.y}`) < 0.5, squash: (w / piece[1]) / BASALT.scale * 0.62 }));
}

/** Hanging columns (platform_cone_base) along an underside line. */
function hangColumns(PIXI, layer, x1, x2, y, tint, seedKey, kit) {
  for (const [i, c] of spans(x1, x2, 150).entries()) {
    const piece = pick(BASALT.cones, `${seedKey}:c${i}`, kit);
    const w = 90 + kit.hash01(`${seedKey}:cw${i}`) * 60;
    const squash = 0.18 + kit.hash01(`${seedKey}:cl${i}`) * 0.22;
    layer.addChild(basaltPiece(PIXI, kit, piece, c.cx, y - 30, w, { tint, flip: i % 2 === 1, squash: (w / piece[1]) / BASALT.scale * squash * 2 }));
  }
}

/** A cave's ceiling: column faces upside down from the top of the world, columns hanging under it. */
function drawCeiling(PIXI, layer, c, tint, kit, worldTop = 0) {
  // The rock's own dark behind the pieces, so no sky shows between their edges.
  const under = new PIXI.Graphics();
  under.rect(c.x1, worldTop - 400, c.x2 - c.x1, c.ceiling - worldTop + 400).fill(0x2c2238);
  layer.addChild(under);
  for (const [i, sp] of spans(c.x1, c.x2, 300).entries()) {
    for (let y = c.ceiling + 30, row = 0; y > worldTop - 40; row += 1) {
      const piece = pick(BASALT.faces, `ceil${c.x1}:${i}:${row}`, kit);
      layer.addChild(basaltPiece(PIXI, kit, piece, sp.cx, y, sp.w, { tint, flipY: true, flip: (i + row) % 2 === 1 }));
      y -= piece[2] * BASALT.scale * 0.82;
    }
  }
  hangColumns(PIXI, layer, c.x1, c.x2, c.ceiling, tint, `ceil${c.x1}`, kit);
}

/** The dark columned wall at the back of a cave. */
function drawBackWall(PIXI, layer, c, floor, kit) {
  const under = new PIXI.Graphics();
  under.rect(c.x1, c.ceiling - 60, c.x2 - c.x1, floor - c.ceiling + 120).fill(0x3b2f4a);
  layer.addChild(under);
  for (const [i, sp] of spans(c.x1, c.x2, 320).entries()) {
    for (let y = c.ceiling - 40, row = 0; y < floor + 40; row += 1) {
      const piece = pick(BASALT.faces, `wall${c.x1}:${i}:${row}`, kit);
      layer.addChild(basaltPiece(PIXI, kit, piece, sp.cx, y, sp.w, { tint: BASALT.tint.wall, flip: kit.hash01(`wallf${c.x1}:${i}:${row}`) < 0.5 }));
      y += piece[2] * BASALT.scale * 0.8;
    }
  }
}

/** A soft radial light (canvas texture), for openings and glows. */
function radial(PIXI, inner, outer, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c2 = canvas.getContext('2d');
  const grad = c2.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  c2.fillStyle = grad;
  c2.fillRect(0, 0, 128, 128);
  const s = new PIXI.Sprite(PIXI.Texture.from(canvas));
  s.anchor.set(0.5);
  s.width = w;
  s.height = h;
  return s;
}

/** A sprite of one esquibeth-art piece at a glyphPlacement spot. */
function artSprite(PIXI, spot) {
  const spr = new PIXI.Sprite(textureFromUrl(spot.file));
  spr.x = spot.x;
  spr.y = spot.y;
  // The @3x file's logical size is the art's stage size (js/textures.js).
  spr.scale.set(spot.scale);
  return spr;
}

/**
 * Sky stops per stage, sampled from players' Snaps (research/wayback/raw/snaps/
 * last_pilgrimage_of_esquibeth/) and the NelLACFkrVg recording (research/video, G79):
 * Eastern Grotto peach-pink at the top (#f9bcb6), Western Grotto a bright pale lemon
 * (#fae093 to #feff99) under a pink flush with a lavender haze low down, the Climb
 * magenta-pink (#eba2e8 to #f5bfee).
 */
export const SKY_STOPS = Object.freeze({
  gold: [[0, '#f6cdb4'], [0.22, '#f0dc9e'], [0.5, '#fae093'], [0.72, '#fbf59a'], [0.88, '#f4f28c'], [1, '#d6c2c8']],
  rose: [[0, '#eba2e8'], [0.5, '#f5bfee'], [0.8, '#f6d7bf'], [1, '#f2e2c0']],
  dusk: [[0, '#f9bcb6'], [0.4, '#f6cdb4'], [0.75, '#ecd6c4'], [1, '#bba9c4']],
});

function skyStops(kind) {
  return SKY_STOPS[kind] || SKY_STOPS.dusk;
}

/** Far cliffs: recovered Alakol cliffside decos, tinted to the grottos' lavender basalt. */
const FAR_CLIFFS = ['cliffside_1a_al1', 'cliffside_1b_al1', 'cliffside_1c_al1', 'cliffside_1d_al1', 'cliff_face_skirt_01a_al1'];

/** The walk line under (x, y) in a measured grotto: the first one at or below y, or null. */
export function standY(L, x, y = -Infinity) {
  let best = null;
  for (const l of L.lines || []) {
    for (let i = 1; i < l.pts.length; i++) {
      const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]];
      if (x < x1 || x > x2) continue;
      const at = y1 + ((x - x1) / (x2 - x1 || 1)) * (y2 - y1);
      if (at >= y - 2 && (best == null || at < best)) best = at;
    }
  }
  return best;
}

/** The street renderer's sky stands at zIndex -1100 (street-render.js skyView), the middleground at 0. */
const SKY_Z = -1100;

/**
 * measured-room.js numbers a layout's back layers from -(layers + 1) and the renderer stands each at ten times that, so
 * past about 108 layers the backmost (the far wall) would sort behind the sky. Keeps their order, spread over the room
 * between the sky and the middleground.
 */
export function stackMeasured(view) {
  const all = Array.isArray(view?.layerContainers) ? view.layerContainers : [];
  const back = all.filter((lc) => /^T_measured_\d+$/.test(lc.label || '') && !lc.inFront).sort((a, b) => a.zIndex - b.zIndex);
  back.forEach((lc, i) => {
    lc.zIndex = SKY_Z + 10 + ((i + 1) * (-SKY_Z - 20)) / (back.length + 1);
  });
  return back.length;
}

/** A measured grotto (esquibeth-east-art.js, esquibeth-west-art.js): the street renderer draws it, the glyph goes on it. */
function buildMeasured(ctx, stage) {
  const { PIXI, kit } = ctx;
  const L = stageLayout(stage);
  const view = measuredView(ctx.engine, L.art, { tsid: STAGE_TSIDS[stage], label: STAGE_LABELS[stage] });
  stackMeasured(view);
  const place = glyphPlacement(stage);
  view.addChild(artSprite(PIXI, place.glyph));
  view.addChild(artSprite(PIXI, place.staff));
  const rocks = [...(view.decoViews?.entries?.() || [])].filter(([id]) => /^rocks/.test(id)).map(([, v]) => v);
  return {
    label: STAGE_LABELS[stage],
    hubName: 'The Last Pilgrimage of Esquibeth',
    width: L.width,
    height: L.height,
    background: view,
    platforms: stagePlatforms(kit, stage),
    barriers: stageBarriers(stage),
    spawn: { ...L.spawn },
    rocks,
    waterSurface: null,
    // The pictures' evening light is the grotto's own: no hour's tint over it.
    ownLight: true,
  };
}

function buildGrotto(ctx, stage) {
  const { PIXI, kit } = ctx;
  const L = stageLayout(stage);
  if (L.measured) return buildMeasured(ctx, stage);
  const root = kit.sceneRoot(PIXI, L.width, L.height);
  const sky = root.layer(0, 0);
  sky.addChild(kit.gradient(PIXI, skyStops(L.sky), 960, 520));
  const far = root.layer(0.25, 1);
  const mid = root.layer(0.5, 2);
  // Parallax: a layer of factor f shows world y at screen y - f * camY, so the
  // mesas sit just above the terraces whichever level the camera is on.
  const rows = L.climb ? [520, 900, 1280] : [760];
  for (const [r, bottom] of rows.entries()) {
    for (let i = 0; i < 8; i++) {
      const name = FAR_CLIFFS[(i + r) % FAR_CLIFFS.length];
      far.addChild(kit.deco(PIXI, name, -180 + i * 330 + r * 90, bottom + (i % 2) * 30, { scale: 0.5, tint: 0xc4b3d2, alpha: 0.8 }));
    }
  }
  const midRows = L.climb ? [700, 1150, 1600] : [960];
  for (const [r, bottom] of midRows.entries()) {
    for (let i = 0; i < 7; i++) {
      const name = FAR_CLIFFS[(i + 2 + r) % FAR_CLIFFS.length];
      if (L.climb && i % 2 === 0) continue;
      mid.addChild(kit.deco(PIXI, name, -120 + i * 520 + r * 140, bottom + (i % 3) * 24, { scale: 0.62, tint: 0x9a88ae, alpha: 0.92 }));
    }
  }
  if (L.climb) {
    // The climb's wall of great columns on the right.
    for (let i = 0; i < 5; i++) {
      mid.addChild(kit.deco(PIXI, i % 2 ? 'cliffside_1b_al1' : 'cliffside_1c_al1', 900 + (i % 2) * 160, 600 + i * 340, { scale: 0.9, tint: 0x5d4b66, alpha: 0.96 }));
    }
  }
  const world = root.layer(1, 3);
  const back = new PIXI.Container();
  world.addChild(back);
  for (const c of L.caves) drawBackWall(PIXI, back, c, Math.max(...L.blocks.filter((b) => b.x1 < c.x2 && b.x2 > c.x1).map((b) => b.top)), kit);
  if (L.climb) {
    const glowTop = radial(PIXI, 'rgba(255,246,200,1)', 'rgba(255,240,190,0)', 520, 520);
    glowTop.x = L.exit.x + 30;
    glowTop.y = L.top.y - 120;
    world.addChild(glowTop);
  }
  // The exit passage: pinkish light in the wall (hidden by rocks until the song is played).
  const exitGlow = radial(PIXI, 'rgba(255,214,206,1)', 'rgba(250,190,200,0)', 260, 300);
  exitGlow.x = L.exit.x;
  exitGlow.y = L.exit.y - 90;
  exitGlow.alpha = 0;
  world.addChild(exitGlow);
  const g = new PIXI.Container();
  world.addChild(g);
  // Lower terraces first, so a higher one's cap and hanging columns draw over the step down to it.
  const order = [...L.blocks.entries()].sort(([, a], [, b]) => b.top - a.top);
  for (const [i, b] of order) {
    const cave = inCave(L, (b.x1 + b.x2) / 2);
    drawBasalt(PIXI, g, b.x1, b.x2, b.top, L.height + 40, cave ? BASALT.tint.cave : L.climb ? BASALT.tint.climb : BASALT.tint.lit, `${stage}:${i}`, kit, { ledgeEnds: true });
  }
  const slabs = new PIXI.Container();
  world.addChild(slabs);
  for (const l of L.ledges) drawSlab(PIXI, slabs, l, L.climb ? BASALT.tint.climb : BASALT.tint.lit, kit);
  if (L.top) {
    drawBasalt(PIXI, slabs, L.top.x1, L.top.x2, L.top.y, L.top.y + 200, BASALT.tint.climb, `${stage}:top`, kit, { ledgeEnds: true });
    hangColumns(PIXI, slabs, L.top.x1 + 40, L.top.x2, L.top.y + 200, BASALT.tint.climb, `${stage}:topc`, kit);
  }
  const ceil = new PIXI.Container();
  world.addChild(ceil);
  for (const c of L.caves) drawCeiling(PIXI, ceil, c, BASALT.tint.cave, kit, 0);
  if (L.climb) {
    // The overhang above the summit ledge frames the bright cave mouth.
    drawCeiling(PIXI, ceil, { x1: 980, x2: 1800, ceiling: 420 }, BASALT.tint.climb, kit, 0);
  }
  // The glyph, carved into the wall, and its staff over it.
  const place = glyphPlacement(stage);
  world.addChild(artSprite(PIXI, place.glyph));
  world.addChild(artSprite(PIXI, place.staff));

  return {
    label: STAGE_LABELS[stage],
    hubName: 'The Last Pilgrimage of Esquibeth',
    width: L.width,
    height: L.height,
    background: root,
    platforms: stagePlatforms(kit, stage),
    barriers: stageBarriers(stage),
    spawn: { ...L.spawn },
    exitGlow,
  };
}

function buildHollow(ctx) {
  const { PIXI, kit } = ctx;
  const root = kit.sceneRoot(PIXI, HOLLOW.width, HOLLOW.height);
  const world = root.layer(1, 1);
  const base = new PIXI.Graphics();
  base.rect(0, 0, HOLLOW.width, HOLLOW.height).fill(0x231b29);
  world.addChild(base);
  const bg = new PIXI.Sprite(textureFromUrl(`${ART}hollow.webp`));
  bg.scale.set(HOLLOW.scale);
  world.addChild(bg);
  const giant = new PIXI.Sprite(textureFromUrl(`${ART}hollow_grendaline.webp`));
  giant.scale.set(HOLLOW.scale);
  giant.alpha = 0;
  world.addChild(giant);
  return {
    label: STAGE_LABELS.waterfall_04_wider,
    hubName: 'The Last Pilgrimage of Esquibeth',
    width: HOLLOW.width,
    height: HOLLOW.height,
    background: root,
    platforms: stagePlatforms(kit, 'waterfall_04_wider'),
    barriers: stageBarriers('waterfall_04_wider'),
    spawn: { ...HOLLOW.spawn },
    giant,
  };
}

/* ------------------------------------------------------------------ */
/* Screen text: the narration overlay and the bottom line               */
/* ------------------------------------------------------------------ */

let overlayEl = null;
let lineEl = null;
let lineTimer = 0;
let soundEl = null;

/**
 * #1075: the narration layer covers the whole view (z 86) and takes clicks, so hiding it must take it
 * away whatever its style says: its display goes with the hidden attribute (an inline display:flex
 * beat [hidden], and the invisible layer ate every click, menus, chat, Leave, until a reload).
 */
function showVog(on) {
  if (!overlayEl) return;
  overlayEl.hidden = !on;
  overlayEl.style.display = on ? 'flex' : 'none';
}

function hudHost() {
  return document.getElementById('rook-woods-hud')?.parentElement || document.getElementById('game-root') || document.body;
}

/** announce_vog: big white lines over a dimmed world; click anywhere (or Enter/Space). */
export function narrate(ctx, text, { width = 800 } = {}) {
  ctx.activity(text.replace(/\n/g, ' '));
  if (typeof document === 'undefined') return Promise.resolve();
  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.className = 'esq-vog';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.style.cssText = 'position:absolute;inset:0;z-index:86;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;cursor:pointer;text-align:center;padding:0 16px;background:radial-gradient(ellipse at center,rgba(20,14,30,.55),rgba(20,14,30,.25) 70%);transition:opacity .45s;opacity:0';
    hudHost().appendChild(overlayEl);
  }
  overlayEl.innerHTML = `<p style="margin:0;max-width:${Math.min(width, 800)}px;font:900 clamp(1.2rem,3.2vw,1.85rem)/1.2 Nunito,'Trebuchet MS',sans-serif;color:#fff;text-shadow:0 2px 0 #2a2230,0 0 16px rgba(0,0,0,.55);white-space:pre-line"></p>
    <span style="font:800 .8rem Nunito,sans-serif;color:#fff;text-shadow:0 1px 2px #000">&#9656; Click anywhere&hellip;</span>`;
  overlayEl.querySelector('p').textContent = text;
  showVog(true);
  const token = (overlayEl.token = (overlayEl.token || 0) + 1);
  requestAnimationFrame(() => { if (overlayEl && overlayEl.token === token && !overlayEl.closing) overlayEl.style.opacity = '1'; });
  overlayEl.closing = false;
  ctx.setData('esqVog', text.replace(/\n/g, ' '));
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey, true);
      overlayEl.closing = true;
      overlayEl.style.opacity = '0';
      setTimeout(() => { if (overlayEl && overlayEl.token === token) showVog(false); }, 450);
      ctx.setData('esqVog', '');
      ctx.data.vogNext = null;
      resolve();
    };
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    };
    ctx.data.vogNext = finish;
    setTimeout(() => {
      overlayEl.addEventListener('click', finish, { once: true });
      window.addEventListener('keydown', onKey, true);
    }, 350);
  });
}

/** The small line at the bottom of the screen ("Found 1 of 3 Notes"). */
function bottomLine(ctx, text, ms = 3200, log = true) {
  if (log) ctx.activity(text);
  ctx.setData('esqLine', text);
  if (typeof document === 'undefined') return;
  if (!lineEl) {
    lineEl = document.createElement('div');
    lineEl.className = 'esq-line';
    lineEl.style.cssText = 'position:absolute;left:50%;bottom:120px;transform:translateX(-50%);z-index:80;pointer-events:none;font:800 .95rem Nunito,sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 8px rgba(0,0,0,.6);transition:opacity .4s;white-space:nowrap';
    hudHost().appendChild(lineEl);
  }
  lineEl.textContent = text;
  lineEl.style.opacity = '1';
  lineEl.hidden = false;
  clearTimeout(lineTimer);
  lineTimer = setTimeout(() => { if (lineEl) lineEl.style.opacity = '0'; }, ms);
}

function clearScreenText() {
  clearTimeout(lineTimer);
  showVog(false);
  if (lineEl) lineEl.hidden = true;
  hideSoundBanner();
}

/**
 * Sound is off for the quest: Mute is on, or Effects is at 0 (the Sound popover's own controls,
 * play/index.html #mute-btn and the Effects name, js/ui/topbar.js installSound).
 */
export function soundIsOff(doc = globalThis.document) {
  const mute = doc?.getElementById?.('mute-btn');
  const effects = doc?.querySelector?.('[data-sound-toggle="effects"]');
  return mute?.getAttribute('aria-pressed') === 'true' || effects?.getAttribute('aria-pressed') === 'true';
}

/** The headphones and loudspeaker Tiny Speck drew under those words (the overlay's own art; its words are the page's). */
const SOUND_ICONS = 'assets/sprites/overlays/turn_up_sound_overlay_2@3x.webp';

/** Turns sound back on through those same controls (their handlers save the setting and wake the audio). */
export function turnSoundOn(doc = globalThis.document) {
  const mute = doc?.getElementById?.('mute-btn');
  if (mute?.getAttribute('aria-pressed') === 'true') mute.click();
  const effects = doc?.querySelector?.('[data-sound-toggle="effects"]');
  if (effects?.getAttribute('aria-pressed') === 'true') effects.click();
  return !soundIsOff(doc);
}

/**
 * The quest's sound warning (turn_up_sound_overlay, LINES.soundBanner). Glitch had no button on it,
 * only the words; ours adds "Turn sound on" while sound is off, above the narration (z 87, so the
 * intro's click-anywhere layer does not cover it). It stays until pressed or the intro ends.
 * With sound on it is the words and the icons alone, for 4.2 s.
 */
let soundShown = 0;
function soundBanner(ctx) {
  ctx.setData('esqSoundButton', '');
  if (typeof document === 'undefined') return;
  const off = soundIsOff(document);
  if (!soundEl) {
    soundEl = document.createElement('div');
    soundEl.className = 'esq-sound';
    soundEl.setAttribute('role', 'status');
    soundEl.style.cssText = 'position:absolute;left:50%;bottom:120px;transform:translateX(-50%);z-index:87;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:8px;width:min(560px,calc(100% - 32px));text-align:center';
    hudHost().appendChild(soundEl);
  }
  // An upright phone: above the stick and the Jump button.
  const upright = /\btouch-(phone|tablet)\b/.test(document.documentElement?.className || '') && window.innerHeight > window.innerWidth;
  soundEl.style.bottom = upright ? '240px' : '120px';
  soundEl.innerHTML = '<p style="margin:0;font:800 .95rem Nunito,sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 8px rgba(0,0,0,.6)"></p>'
    + '<img data-esq-sound-icons alt="" style="display:block;height:39px;width:117px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))">'
    + (off ? '<button type="button" data-esq-sound-on style="pointer-events:auto;padding:5px 16px;font:800 .85rem Nunito,sans-serif;color:#24303a;'
      + 'border:0;border-radius:999px;background:rgba(255,255,255,.92);box-shadow:0 2px 6px rgba(0,0,0,.3);cursor:pointer">Turn sound on</button>' : '');
  soundEl.querySelector('p').textContent = LINES.soundBanner;
  soundEl.querySelector('img').src = SOUND_ICONS;
  soundEl.querySelector('button')?.addEventListener('click', (e) => {
    e.stopPropagation();
    turnSoundOn(document);
    ctx.setData('esqSoundButton', 'pressed');
    hideSoundBanner();
  }, { once: true });
  soundEl.hidden = false;
  soundEl.style.display = 'flex';
  if (off) ctx.setData('esqSoundButton', 'shown');
  const shown = (soundShown += 1);
  if (!off) setTimeout(() => { if (shown === soundShown) hideSoundBanner(); }, 4200);
}

function hideSoundBanner() {
  if (!soundEl) return;
  soundEl.hidden = true;
  soundEl.style.display = 'none';
}

/* ------------------------------------------------------------------ */
/* Esquibeth's ghost (npc_esquibeth_playback sheets, 157 x 205 frames)  */
/* ------------------------------------------------------------------ */

/**
 * Where the playback overlay's stage foot is from the ghost's own foot: her sheet fitted on the overlay's
 * frames (0.93 to 0.95 on all five poses) puts the sheet's cell at -33, -20 of the stage.
 */
export const GHOST_STAGE = Object.freeze({ dx: 3, dy: 10.75 });
/** In the overlay each pose begins 8 frames before its bell, so her hand is out as the note glows. */
export const POSE_LEAD_MS = 267;

const GHOST_SHEETS = {
  appear: [6, 7, 41], idle: [6, 6, 34], disappear: [6, 7, 36],
  note1: [6, 5, 26], note2: [5, 5, 25], note3: [6, 5, 27], note4: [6, 5, 26], note5: [5, 5, 25],
};

function ghostSheets(ctx) {
  if (!ctx.data.ghostSheets) {
    ctx.data.ghostSheets = {};
    for (const [name, [cols, rows, count]] of Object.entries(GHOST_SHEETS)) {
      ctx.data.ghostSheets[name] = ctx.kit.sheetFrames(ctx.PIXI, `${ART}ghost_${name}.webp`, cols, rows, count);
    }
  }
  return ctx.data.ghostSheets;
}

function makeGhost(ctx, x, y) {
  const { PIXI } = ctx;
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  standOnFeet(spr);
  spr.animationSpeed = 0.5;
  spr.x = x;
  spr.y = y;
  ctx.add(spr, 24);
  return spr;
}

/** Play one ghost animation; resolves when a non-looping one ends (or after its frame time). */
function ghostAnim(ctx, spr, name, { loop = false } = {}) {
  const sheet = ghostSheets(ctx)[name];
  return new Promise((resolve) => {
    const go = () => {
      if (!spr || spr.destroyed) return resolve();
      spr.textures = sheet.frames.length ? sheet.frames : [ctx.PIXI.Texture.EMPTY];
      spr.loop = loop;
      spr.onComplete = () => resolve();
      spr.gotoAndPlay(0);
      if (loop) resolve();
      // Headless frames are slow: never wait longer than the animation's real time.
      else setTimeout(resolve, (GHOST_SHEETS[name][2] / 30) * 1000 + 120);
    };
    if (sheet.frames.length) go();
    else onLoaded(sheet.base, () => setTimeout(go, 0));
  });
}

/**
 * One of Esquibeth's big overlays in the street: its sheet is fetched only now and freed when she is
 * gone. Resolves when it has played (at once when it cannot load, so the walk always goes on).
 */
async function ownOverlay(ctx, key, opts) {
  const stage = ctx.stage;
  const sheet = holdMoreOverlay(key);
  try {
    const loaded = await Promise.race([sheet.ready, ctx.wait(8000).then(() => false)]);
    if (!loaded || ctx.stage !== stage || !ctx.engine?.entityLayer) return false;
    ctx.setData('esqOverlay', key);
    return await playOverlay(ctx.PIXI, key, { layer: ctx.engine.entityLayer, ...opts }).done;
  } finally {
    ctx.setData('esqOverlay', '');
    sheet.release();
  }
}

async function ghostVanish(ctx, spr) {
  if (!spr || spr.destroyed) return;
  await ghostAnim(ctx, spr, 'disappear');
  if (!spr.destroyed) spr.visible = false;
}

/* ------------------------------------------------------------------ */
/* Grotto play: notes, the stone, the song                              */
/* ------------------------------------------------------------------ */

/** The note art's disc is centred at (35, 35) in its 51 x 51 file, not the middle. */
const NOTE_CENTRE = 35 / 51;
/** A note in a socket: the 18 px disc at 85% of the glyph's scale fills the carved dent. */
export const NOTE_IN_SOCKET = 0.85;

function noteSprite(ctx, n, state = '1') {
  return ctx.kit.roomArt(ctx.PIXI, ROOM_ID, `note${n}_${state}`, 0, 0, { ax: NOTE_CENTRE, ay: NOTE_CENTRE });
}

function setupGrotto(ctx, stage, scene) {
  const { PIXI, kit } = ctx;
  const L = stageLayout(stage);
  const d = ctx.data;
  d.layout = L;
  d.exitGlow = scene?.exitGlow || d.exitGlow;
  d.found = [];
  d.entered = [];
  d.phase = 'notes';
  d.exitOpen = false;
  d.songHeard = false;
  // World notes: a soft white orb with its glyph, bobbing above the rock.
  d.notes = L.notes.map((note) => {
    const c = new PIXI.Container();
    c.addChild(kit.glow(PIXI, 0, 0, 0xe8fbff, 20));
    const s = noteSprite(ctx, note.n);
    s.scale.set(0.7);
    c.addChild(s);
    c.x = note.x;
    c.y = note.y - 52;
    c.baseY = c.y;
    ctx.add(c, 22);
    return { ...note, sprite: c, taken: false };
  });
  // The glyph's own sockets: each takes its note once found.
  const place = glyphPlacement(stage);
  d.place = place;
  d.glyphLit = artSprite(PIXI, place.glow);
  d.glyphLit.alpha = 0;
  ctx.add(d.glyphLit, -6);
  d.sockets = {};
  for (const [nStr, at] of Object.entries(place.sockets)) {
    const n = Number(nStr);
    const c = new PIXI.Container();
    c.x = at.x;
    c.y = at.y;
    const plain = noteSprite(ctx, n, '1');
    const right = noteSprite(ctx, n, 'right');
    const wrong = noteSprite(ctx, n, 'wrong');
    for (const s of [plain, right, wrong]) {
      s.scale.set(place.scale * NOTE_IN_SOCKET);
      s.visible = false;
      c.addChild(s);
    }
    const key = kit.label(PIXI, String(n), 0, 20, { size: 11, fill: 0xf3ecff, weight: '900' });
    key.alpha = 0;
    c.addChild(key);
    c.hitArea = new PIXI.Circle(0, 0, 18);
    c.eventMode = 'none';
    c.cursor = 'pointer';
    c.on('pointertap', () => playNote(ctx, n));
    ctx.add(c, -5);
    d.sockets[n] = { c, plain, right, wrong, key, flashUntil: 0 };
  }
  // The staff's marks light, one per note of the song, as it is played.
  d.staff = staffDots(stage, place).map(({ n, mark }) => {
    const dot = new PIXI.Container();
    dot.addChild(kit.glow(PIXI, 0, 0, 0x8ff6ea, 6));
    const art = noteDot(n);
    const spr = new PIXI.Sprite(textureFromUrl(art.file));
    spr.anchor.set(0.5);
    spr.scale.set(place.scale);
    dot.addChild(spr);
    dot.x = mark.x;
    dot.y = mark.y;
    dot.alpha = 0;
    ctx.add(dot, -5);
    return dot;
  });
  // esquibeth_button: Playback Button beside the stone (lockOut until all notes are found).
  const btn = new PIXI.Container();
  btn.x = L.button.x;
  btn.y = L.button.y - 64;
  const plate = new PIXI.Graphics();
  plate.roundRect(-20, -26, 40, 52, 8).fill({ color: 0x4b3d5c, alpha: 0.95 }).stroke({ width: 2, color: 0x2a2133, alpha: 1 });
  btn.addChild(plate);
  const sheet = kit.sheetFrames(PIXI, `${ART}button_in.webp`, 8, 1, 8);
  const press = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  press.anchor.set(0.5);
  press.loop = false;
  press.animationSpeed = 0.5;
  const ready = () => {
    if (press.destroyed || !sheet.frames.length) return;
    press.textures = sheet.frames;
    press.gotoAndStop(0);
  };
  if (sheet.frames.length) ready();
  else onLoaded(sheet.base, () => setTimeout(ready, 0));
  btn.addChild(press);
  ctx.add(btn, -4);
  d.button = ctx.register({ classId: 'esquibeth_button', label: 'Playback Button', subtitle: 'Carved beside the glyph', sprite: btn });
  d.button.press = press;
  // The glyph itself: E opens a note menu (keys 1-5 work there too).
  const gl = L.glyph;
  const stoneHit = new PIXI.Container();
  const hit = new PIXI.Graphics();
  hit.rect(-80, -200, 160, 200).fill({ color: 0xffffff, alpha: 0.001 });
  stoneHit.addChild(hit);
  stoneHit.x = gl.x;
  stoneHit.y = gl.y;
  ctx.add(stoneHit, -7);
  d.stone = ctx.register({ classId: 'esquibeth_stone', label: 'The Giant’s glyph', subtitle: 'Notes are set into it', sprite: stoneHit });
  // Exit rocks: a heap of basalt over the passage.
  // The measured grottos have the rubble's own pieces over the passage; the Climb heaps Alakol rubble there.
  d.rocks = L.measured ? null : rockPile(ctx, L.exit.x, L.exit.y, stage);
  d.rockPieces = (L.measured && scene?.rocks) || [];
  for (const r of d.rockPieces) {
    r.alpha = 1;
    r.visible = true;
    r.baseY ??= r.y;
    r.y = r.baseY;
  }
  // Quoins.
  d.quoins = (L.quoins || []).map((q, i) => ({ ...q, id: `${stage}q${i}`, spr: ctx.add(ctx.quoinSprite(q.type, q.x, q.y, 0.7), 28), taken: false }));
  refreshSockets(ctx);
}

/** The heap over a passage: Tiny Speck's Alakol rubble, tinted to the rock around it (G962). */
function rockPile(ctx, x, floor, seed) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const L = ctx.data.layout;
  const tint = seed === 'hollow' ? BASALT.tint.lit : L && inCave(L, x) ? BASALT.tint.cave : L?.climb ? BASALT.tint.climb : BASALT.tint.lit;
  // Two big pieces at the foot, one across them, a small one on top (about 190 wide, 110 tall).
  const heap = [[0, -36, 6, 112], [2, 44, 4, 106], [3, 4, -24, 98], [1, -10, -56, 74], [4, 22, -80, 44]];
  for (const [k, dx, dy, w] of heap) {
    const piece = BASALT.rubble[k];
    c.addChild(basaltPiece(PIXI, kit, piece, dx, dy + 4, w, { tint, ay: 1, flip: kit.hash01(`${seed}r${k}`) < 0.5, squash: (w / piece[1]) / BASALT.scale }));
  }
  c.x = x;
  c.y = floor;
  ctx.add(c, 40);
  return c;
}

function refreshSockets(ctx) {
  const d = ctx.data;
  const now = Date.now();
  const near = d.layout && ctx.near(d.layout.glyph.x, d.layout.glyph.y, 300);
  const playable = d.phase === 'song' && !d.ghostPlaying;
  for (const [nStr, s] of Object.entries(d.sockets || {})) {
    const n = Number(nStr);
    const have = d.found.includes(n);
    const flash = s.flashUntil > now ? s.flashKind : '';
    s.plain.visible = have && !flash;
    s.right.visible = flash === 'right' || (d.phase === 'done' && have);
    s.wrong.visible = flash === 'wrong';
    s.c.eventMode = playable && have ? 'static' : 'none';
    s.key.alpha = playable && have && near ? 0.85 : 0;
  }
  const song = SONGS[ctx.stage] || [];
  (d.staff || []).forEach((dot, i) => {
    const lit = d.phase === 'done' || i < (d.entered?.length || 0) || i < (d.ghostBeat ?? -1) + 1;
    dot.alpha = lit ? 1 : 0;
  });
  return song;
}

function flash(ctx, n, kind, ms = 520) {
  const s = ctx.data.sockets?.[n];
  if (!s) return;
  s.flashKind = kind;
  s.flashUntil = Date.now() + ms;
  refreshSockets(ctx);
  setTimeout(() => refreshSockets(ctx), ms + 20);
}

function collectNote(ctx, note) {
  const d = ctx.data;
  note.taken = true;
  d.found.push(note.n);
  ctx.sound(BELLS[note.n], { volume: 0.55 });
  const n = d.notes.length;
  const k = d.found.length;
  // esquibeth_note_collect: the note's sign turns in a soft glow where it hung, in front of you, as the note goes.
  const spr = note.sprite;
  const sock = d.sockets[note.n]?.c;
  const at = { x: spr.x, y: spr.y + OWN_OVERLAYS.collect.dy };
  if (ctx.PIXI && ctx.engine?.entityLayer) {
    playOverlay(ctx.PIXI, OWN_OVERLAYS.collect.key, { layer: ctx.engine.fxLayer || ctx.engine.entityLayer, at: () => at, durationMs: OWN_OVERLAYS.collect.durationMs, loop: false, fade: NO_FADE });
  }
  const t0 = Date.now();
  const fade = () => {
    if (spr.destroyed) return;
    const t = Math.min(1, (Date.now() - t0) / 250);
    spr.alpha = 1 - t;
    if (t < 1) requestAnimationFrame(fade);
    else spr.visible = false;
  };
  if (typeof requestAnimationFrame === 'function') fade();
  else spr.visible = false;
  if (sock) flash(ctx, note.n, 'right', 900);
  if (k < n) {
    bottomLine(ctx, LINES.found(k, n));
    return;
  }
  bottomLine(ctx, LINES.allFound, 4500);
  d.phase = 'song';
  ctx.engine.updateHud();
  // Esquibeth plays the song at the stone the moment the last note is found.
  setTimeout(() => ghostPlayback(ctx), 900);
}

/** I1109: the playback overlays' glowing note at her hand, for the 8 frames each note has there. */
function noteDisc(ctx, spr, n) {
  const at = () => ({ x: spr.x + GHOST_STAGE.dx, y: spr.y + GHOST_STAGE.dy });
  playOverlay(ctx.PIXI, OWN_OVERLAYS.notes.key, { layer: ctx.engine.entityLayer, at, state: `note${n}`, loop: false, durationMs: OWN_OVERLAYS.notes.durationMs, fade: NO_FADE, zIndex: 25, alive: () => !spr.destroyed && spr.visible });
}

/** npc_esquibeth_playback: appear at the stone, play the song, disappear. */
async function ghostPlayback(ctx) {
  const d = ctx.data;
  if (d.ghostPlaying || d.phase !== 'song' || !d.layout) return;
  d.ghostPlaying = true;
  d.entered = [];
  refreshSockets(ctx);
  const stage = ctx.stage;
  const song = SONGS[stage];
  const gl = d.layout.glyph;
  const spr = d.playbackGhost && !d.playbackGhost.destroyed ? d.playbackGhost : (d.playbackGhost = makeGhost(ctx, gl.x, gl.y + 2));
  spr.visible = true;
  spr.alpha = 0.92;
  const discs = holdMoreOverlay(OWN_OVERLAYS.notes.key);
  try {
    await ghostAnim(ctx, spr, 'appear');
    if (ctx.stage !== stage) return;
    ghostAnim(ctx, spr, 'idle', { loop: true });
    // The overlay's recorded take carries the song; the separate bells are
    // the fallback when it cannot load.
    const melody = PLAYBACK_SOUNDS[stage];
    const warm = melody && ctx.engine.preloadSounds ? await ctx.engine.preloadSounds([melody]) : null;
    if (ctx.stage !== stage || d.phase !== 'song') return;
    // Her first pose begins before the take does.
    const pose = (i, n) => ghostAnim(ctx, spr, GHOST_POSE[n]).then(() => {
      if (!spr.destroyed && d.ghostPlaying && spr.loop === false && d.ghostPose === i) ghostAnim(ctx, spr, 'idle', { loop: true });
    });
    d.ghostPose = 0;
    pose(0, song[0]);
    await ctx.wait(POSE_LEAD_MS);
    if (ctx.stage !== stage || d.phase !== 'song') return;
    const recorded = Boolean(warm?.[0]);
    d.playbackSound = recorded ? melody : null;
    if (recorded) d.playbackHandle = ctx.sound(melody, { volume: 0.8 });
    const t0 = Date.now() + (recorded ? PLAYBACK_LEAD_MS : 0);
    for (const [i, n] of song.entries()) {
      const at = t0 + SONG_BEATS[stage][i];
      if (i > 0) {
        await ctx.wait(Math.max(0, at - POSE_LEAD_MS - Date.now()));
        if (ctx.stage !== stage || d.phase !== 'song') return;
        d.ghostPose = i;
        pose(i, n);
      }
      await ctx.wait(Math.max(0, at - Date.now()));
      if (ctx.stage !== stage || d.phase !== 'song') return;
      d.ghostBeat = i;
      if (!recorded) ctx.sound(BELLS[n], { volume: 0.6 });
      flash(ctx, n, 'right', 480);
      noteDisc(ctx, spr, n);
    }
    await ctx.wait(1100);
    await ghostVanish(ctx, spr);
  } finally {
    discs.release();
    if (ctx.stage !== stage) try { d.playbackHandle?.stop?.(); } catch { /* ended */ }
    d.playbackHandle = null;
    d.ghostPlaying = false;
    d.ghostBeat = -1;
    d.songHeard = true;
    d.entered = [];
    refreshSockets(ctx);
  }
}

/** The player plays one of the stone's notes. */
export function playNote(ctx, n) {
  const d = ctx.data;
  if (d.phase !== 'song' || d.ghostPlaying || !d.found.includes(n)) return false;
  const song = SONGS[ctx.stage];
  ctx.sound(BELLS[n], { volume: 0.6 });
  const step = songStep(song, d.entered, n);
  d.entered = step.entered;
  d.plays = (d.plays || 0) + 1;
  if (!step.ok) {
    d.misses = (d.misses || 0) + 1;
    flash(ctx, n, 'wrong', 650);
    return true;
  }
  flash(ctx, n, 'right', 520);
  if (step.done) songDone(ctx);
  return true;
}

async function songDone(ctx) {
  const d = ctx.data;
  const stage = ctx.stage;
  d.phase = 'done';
  refreshSockets(ctx);
  await ctx.wait(500);
  ctx.sound('WATERFALL_SYMBOL_GLOW', { volume: 0.7 });
  const t0 = Date.now();
  await new Promise((resolve) => {
    const step = () => {
      if (!d.glyphLit || d.glyphLit.destroyed || ctx.stage !== stage) return resolve();
      d.glyphLit.alpha = Math.min(1, (Date.now() - t0) / 1200);
      if (d.glyphLit.alpha < 1) setTimeout(step, 30);
      else resolve();
    };
    step();
  });
  await ctx.wait(900);
  if (ctx.stage !== stage) return;
  await openExit(ctx);
  const line = LINES.after[stage];
  if (line) await narrate(ctx, line);
}

async function openExit(ctx) {
  const d = ctx.data;
  ctx.sound('ROCKS_DISAPPEAR', { volume: 0.7 });
  const rocks = d.rocks;
  const t0 = Date.now();
  await new Promise((resolve) => {
    const step = () => {
      const t = Math.min(1, (Date.now() - t0) / 1100);
      if (rocks && !rocks.destroyed) {
        rocks.alpha = 1 - t;
        rocks.y = d.layout.exit.y + t * 24;
      }
      for (const r of d.rockPieces || []) {
        if (r.destroyed) continue;
        r.alpha = 1 - t;
        r.y = r.baseY + t * 24;
      }
      if (d.exitGlow && !d.exitGlow.destroyed) d.exitGlow.alpha = t;
      if (t < 1) setTimeout(step, 30);
      else resolve();
    };
    step();
  });
  if (rocks && !rocks.destroyed) rocks.visible = false;
  for (const r of d.rockPieces || []) if (!r.destroyed) r.visible = false;
  // The rubble's wall goes with it (the room's walls are the street's: quest-instances enterScene).
  const wall = d.layout?.rocks?.id;
  if (wall) for (const walls of [ctx.engine?.street?.barriers, ctx.engine?.barriers]) {
    if (Array.isArray(walls)) walls.splice(0, walls.length, ...walls.filter((b) => b.id !== wall));
  }
  d.exitOpen = true;
  ctx.engine.updateHud();
}

async function leaveGrotto(ctx) {
  const d = ctx.data;
  if (d.moving) return;
  d.moving = true;
  const next = nextStage(ctx.stage);
  stopMusic(ctx);
  await ctx.gotoStage(next, { transition: ctx.fx() });
  d.moving = false;
}

/* ------------------------------------------------------------------ */
/* Waterfall Hollow                                                     */
/* ------------------------------------------------------------------ */

function setupHollow(ctx, scene) {
  const { PIXI, kit } = ctx;
  const d = ctx.data;
  d.layout = null;
  d.phase = 'arrive';
  d.giant = scene?.giant || d.giant;
  d.exitOpen = false;
  d.revealed = false;
  // The pedestal's rubble.
  d.rocks = rockPile(ctx, HOLLOW.rubble.x, HOLLOW.rubble.y, 'hollow');
  d.rocks.scale.set(1.5, 1.6);
  // The exit light, faint until the way opens.
  const glow = radial(PIXI, 'rgba(255,240,190,1)', 'rgba(255,236,180,0)', 400, 460);
  glow.x = HOLLOW.light.x;
  glow.y = HOLLOW.light.y;
  glow.alpha = 0;
  ctx.add(glow, -8);
  d.exitGlow = glow;
  // The Conch (conch_decoy) or, on a reminisce, an iMG quoin, hidden behind the rubble.
  if (ctx.questId === MAIN) {
    const conch = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
    const sheet = kit.sheetFrames(PIXI, `${ART}conch_decoy.webp`, 6, 5, 30);
    const ready = () => {
      if (conch.destroyed || !sheet.frames.length) return;
      conch.textures = sheet.frames;
      conch.play();
    };
    if (sheet.frames.length) ready();
    else onLoaded(sheet.base, () => setTimeout(ready, 0));
    conch.anchor.set(0.5, 0.62);
    conch.scale.set(0.8);
    conch.animationSpeed = 0.25;
    conch.x = HOLLOW.pedestal.x;
    conch.y = HOLLOW.pedestal.y;
    conch.visible = false;
    ctx.add(conch, 30);
    d.conchSprite = conch;
  } else {
    const q = ctx.quoinSprite('xp', HOLLOW.pedestal.x, HOLLOW.pedestal.y - 10, 0.75);
    q.visible = false;
    ctx.add(q, 30);
    d.pedestalQuoin = { spr: q, x: HOLLOW.pedestal.x, y: HOLLOW.pedestal.y - 10, taken: false };
  }
  hollowScript(ctx);
}

/** How far right she reaches in the finale (world px): the first frame's figure, with a little air. */
export const END_RIGHT_X = 1110;

/**
 * How far the camera looks right of the player to have all of her walk in view (0 where it is already).
 * Ours: the original's window was 760 px wide and showed her whole; a phone's shows 408 and had none of it.
 */
export function endLook(playerX, viewW) {
  return Math.max(0, Math.round(END_RIGHT_X - viewW / 2 - playerX));
}

/** Where her start walk's figure is furthest left (world px). */
export const START_LEFT_X = 3175;

/** The start walk's lean, to the left: towards her as she runs ahead, with the player still in view. */
export function startLook(playerX, viewW) {
  const half = viewW / 2;
  return Math.min(0, Math.max(Math.round(START_LEFT_X + half - playerX), Math.round(60 - half)));
}

/** Keeps her in view while an overlay of hers plays; Camera Mode's own look is left alone. */
function watchHer(ctx, lookOf) {
  const engine = ctx.engine;
  if (typeof engine.setCameraLook !== 'function') return { release() {} };
  let set = null;
  const free = () => {
    const now = engine.cameraLook || { x: 0, y: 0 };
    return (now.x === 0 && now.y === 0) || Boolean(set && now.x === set.x && now.y === set.y);
  };
  const tick = () => {
    const w = engine.camera?.w;
    if (w > 0 && engine.player && free()) set = engine.setCameraLook(lookOf(engine.player.x, w), 0);
  };
  tick();
  const timer = setInterval(tick, 100);
  return { release() { clearInterval(timer); if (set && free()) engine.setCameraLook(0, 0); } };
}

async function hollowScript(ctx) {
  const d = ctx.data;
  await ctx.wait(1200);
  if (ctx.stage !== 'waterfall_04_wider') return;
  // Esquibeth_End_Overlay: she appears on the rock, walks to its edge, kneels at the light and is gone.
  d.phase = 'dance';
  const end = OWN_OVERLAYS.end;
  const look = watchHer(ctx, endLook);
  try {
    await ownOverlay(ctx, end.key, { at: () => ({ x: end.x * HOLLOW.scale, y: end.y * HOLLOW.scale }), wh: end.stageW * HOLLOW.scale, durationMs: DANCE_MS, loop: false, zIndex: 24 });
  } finally {
    look.release();
  }
  if (ctx.stage !== 'waterfall_04_wider') return;
  await narrate(ctx, LINES.hollow);
  // Grendaline fades in through the light.
  d.phase = 'giant';
  d.liftUntil = Date.now() + 7500;
  await fadeGiant(ctx, 1, 2600);
  if (ctx.questId === REMINISCE) {
    ctx.progress('esquibeth_exit_revealed');
    ctx.activity('Quest progress: Go on the Journey');
  } else {
    ctx.activity('Quest progress: Find the Conch');
  }
  d.phase = 'seek';
  ctx.engine.updateHud();
}

function fadeGiant(ctx, to, ms) {
  const d = ctx.data;
  const from = d.giant?.alpha ?? 0;
  const t0 = Date.now();
  return new Promise((resolve) => {
    const step = () => {
      if (!d.giant || d.giant.destroyed) return resolve();
      const t = Math.min(1, (Date.now() - t0) / ms);
      d.giant.alpha = from + (to - from) * t;
      if (t < 1) setTimeout(step, 30);
      else resolve();
    };
    step();
  });
}

async function revealPedestal(ctx) {
  const d = ctx.data;
  if (d.revealed) return;
  d.revealed = true;
  ctx.sound('ROCKS_DISAPPEAR', { volume: 0.7 });
  const t0 = Date.now();
  await new Promise((resolve) => {
    const step = () => {
      const t = Math.min(1, (Date.now() - t0) / 1100);
      if (d.rocks && !d.rocks.destroyed) {
        d.rocks.alpha = 1 - t;
        d.rocks.y = HOLLOW.rubble.y + t * 20;
      }
      if (t < 1) setTimeout(step, 30);
      else resolve();
    };
    step();
  });
  if (d.rocks && !d.rocks.destroyed) d.rocks.visible = false;
  if (d.conchSprite) {
    d.conchSprite.visible = true;
    d.conchTarget = ctx.register({ classId: 'conch_decoy', label: 'Conch', subtitle: 'On the pedestal', sprite: d.conchSprite });
  }
  if (d.pedestalQuoin) d.pedestalQuoin.spr.visible = true;
  ctx.sound('WATERFALL_SUCCESS', { volume: 0.5 });
  if (ctx.questId === REMINISCE) openHollowExit(ctx);
}

function openHollowExit(ctx) {
  const d = ctx.data;
  if (d.exitOpen) return;
  d.exitOpen = true;
  ctx.solve();
  const t0 = Date.now();
  const step = () => {
    if (!d.exitGlow || d.exitGlow.destroyed) return;
    d.exitGlow.alpha = Math.min(1, (Date.now() - t0) / 1000);
    if (d.exitGlow.alpha < 1) setTimeout(step, 30);
  };
  step();
  ctx.engine.updateHud();
}

async function pickUpConch(ctx) {
  const d = ctx.data;
  if (d.conchTaken || !d.revealed) return;
  // conch.js verbs.pickup 74-77: takeable_pickup, so a full pack refuses it (it waits on the pedestal).
  if (ctx.count('conch') === 0 && packPickupRefused(ctx.engine, 'conch')) return;
  d.conchTaken = true;
  if (d.conchTarget) ctx.unregister(d.conchTarget);
  if (d.conchSprite) d.conchSprite.visible = false;
  if (ctx.count('conch') === 0) ctx.give('conch', 1, CONCH_ITEM);
  ctx.progress('got_conch');
  ctx.sound('ITEM_PICKUP', { volume: 0.6 });
  ctx.floatText(HOLLOW.pedestal.x, HOLLOW.pedestal.y - 50, '+1 Conch', '#ffffff');
  await narrate(ctx, LINES.memento);
  // Grendaline looks on once more, then the way out opens.
  d.giant.alpha = 1;
  setTimeout(() => fadeGiant(ctx, 0.55, 1800), 1200);
  openHollowExit(ctx);
}

/** items/conch.js, for the pack (ensureItem). */
export const CONCH_ITEM = Object.freeze({
  label: 'Conch',
  desc: 'A Conch!',
  stackMax: 1,
  baseCost: 700,
  sellable: false,
  donatable: false,
  tags: ['no_rube', 'no_donate', 'no_auction', 'no_mail', 'no_trade'],
});

/* ------------------------------------------------------------------ */
/* Music and keys                                                       */
/* ------------------------------------------------------------------ */

function startMusic(ctx, file) {
  stopMusic(ctx);
  const d = ctx.data;
  d.musicFile = file;
  d.musicAt = Date.now();
  const p = ctx.engine.playCue?.(`${SFX}${file}.mp3`, { volume: 0.45 });
  if (p?.then) p.then((stop) => {
    if (d.musicFile === file) d.stopMusic = stop;
    else stop?.();
  });
}

function stopMusic(ctx) {
  const d = ctx.data;
  d.musicFile = null;
  try { d.stopMusic?.(); } catch { /* ended */ }
  d.stopMusic = null;
}

let keyListener = null;
function attachKeys(ctx) {
  detachKeys();
  keyListener = (e) => {
    const d = ctx.data;
    if (!d || d.phase !== 'song' || !d.layout || ctx.dialogOpen()) return;
    if (!/^[1-5]$/.test(e.key) || e.repeat) return;
    if (!ctx.near(d.layout.glyph.x, d.layout.glyph.y, 300)) return;
    if (playNote(ctx, Number(e.key))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  window.addEventListener('keydown', keyListener, true);
}
function detachKeys() {
  if (keyListener) window.removeEventListener('keydown', keyListener, true);
  keyListener = null;
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
/** Whether the stage shown is a measured grotto (room.clientJump). */
let ownJump = false;

export const room = {
  id: ROOM_ID,
  title: 'The Last Pilgrimage of Esquibeth',
  kicker: 'Retrace her steps',
  icon: 'assets/sprites/icons/conch.webp',
  theme: 'dark',
  hubName: 'The Last Pilgrimage of Esquibeth',
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  firstStage: 'waterfall_01',
  leaveText: 'Leave the pilgrimage? You will have to start over from the Eastern Grotto.',
  travelText: 'The only way on is Esquibeth’s path.',
  doneLabel: 'Go back',
  stageLabel: (stage) => STAGE_LABELS[stage] || 'Eastern Grotto',
  /** The grottos stand at the pictures' own scale, so they take the client's own jump (quest-instances physics). */
  get clientJump() {
    return ownJump;
  },

  /** QA: &esqstage=<location> starts the walk further along. */
  start(ctx) {
    const want = ctx.param('esqstage');
    if (STAGES.includes(want) && ctx.run) ctx.run.stage = want;
  },

  build(ctx, stage) {
    ownJump = Boolean(stageLayout(stage)?.measured);
    const scene = stage === 'waterfall_04_wider' ? buildHollow(ctx) : buildGrotto(ctx, stage);
    ctx.data.scene = scene;
    return scene;
  },

  enter(ctx, stage) {
    const d = ctx.data;
    attachKeys(ctx);
    d.moving = false;
    if (stage === 'waterfall_04_wider') {
      setupHollow(ctx, d.scene);
      startMusic(ctx, 'AMBIENT_WATERFALL_LEVEL3');
      return;
    }
    setupGrotto(ctx, stage, d.scene);
    startMusic(ctx, stage === 'waterfall_03' ? 'AMBIENT_WATERFALL_LEVEL3' : 'AMBIENT_WATERFALL');
    // Warm the ghost's melody so her notes land on the recording's beats.
    if (PLAYBACK_SOUNDS[stage]) ctx.engine.preloadSounds?.([PLAYBACK_SOUNDS[stage]]);
    if (stage === 'waterfall_01' && !d.introDone) intro(ctx);
  },

  verbs(ctx, target) {
    const d = ctx.data;
    if (target === d.button) {
      const ready = d.phase === 'song';
      return [{
        id: 'press',
        label: 'Press',
        enabled: ready && !d.ghostPlaying,
        reason: d.phase === 'notes' ? 'Find all the notes first' : d.ghostPlaying ? 'Esquibeth is playing' : 'The song is played',
        tooltip: 'Hear Esquibeth play the song again',
      }];
    }
    if (target === d.stone) {
      if (d.phase !== 'song') return [{ id: 'look', label: 'Look', enabled: false, reason: d.phase === 'notes' ? 'Find all the notes first' : 'The glyph is glowing', tooltip: '' }];
      return [...d.found].sort().map((n) => ({
        id: `note:${n}`,
        label: `Play the ${ORDINALS[n - 1]} note`,
        enabled: !d.ghostPlaying,
        reason: 'Esquibeth is playing',
        tooltip: `Or press ${n} by the glyph`,
      }));
    }
    if (target === d.conchTarget) return [packPickupVerb(ctx.engine, 'conch', { id: 'pickup', label: 'Pick up', enabled: true })];
    return [];
  },

  runVerb(ctx, target, verbId) {
    const d = ctx.data;
    if (target === d.button && verbId === 'press') {
      d.button.press?.gotoAndPlay?.(0);
      ctx.sound('BUTTON_2', { volume: 0.5 });
      ghostPlayback(ctx);
      return true;
    }
    if (target === d.stone && verbId.startsWith('note:')) {
      playNote(ctx, Number(verbId.slice(5)));
      return true;
    }
    if (target === d.conchTarget && verbId === 'pickup') {
      pickUpConch(ctx);
      return true;
    }
    return false;
  },

  physics(ctx) {
    const L = ctx.data?.layout;
    const p = ctx.player;
    if (!L || !Number.isFinite(L.waterY) || !p) return null;
    // W266: Buoyant underwater swim physics whenever submerged below the grotto waterline.
    if (p.y > L.waterY) return { gravity: 0.36, jump: 1.18, speed: 0.8 };
    return null;
  },

  tick(ctx) {
    const d = ctx.data;
    const p = ctx.player;
    if (!p || d.moving) return;
    const t = Date.now() / 1000;
    if (d.layout && Number.isFinite(d.layout.waterY)) {
      const submerged = p.y > d.layout.waterY;
      d.submerged = submerged;
      if (submerged && p.vy > 4.2) p.vy = 4.2;
      if (d.scene?.waterSurface && !d.scene.waterSurface.destroyed) {
        d.scene.waterSurface.alpha = 0.82 + 0.18 * Math.sin(t * 2.4);
      }
      // Rising air bubbles when swimming underwater.
      if (!d.bubbles) d.bubbles = [];
      if (submerged && (!d.nextBubbleAt || Date.now() >= d.nextBubbleAt) && ctx.PIXI) {
        d.nextBubbleAt = Date.now() + 340;
        const b = new ctx.PIXI.Graphics();
        b.circle(0, 0, 3 + (d.bubbles.length % 3)).stroke({ width: 1.5, color: 0xe8dcff, alpha: 0.72 }).fill({ color: 0xffffff, alpha: 0.25 });
        b.x = p.x + (Math.sin(t * 7) * 14);
        b.y = p.y - 68;
        ctx.add(b, 55);
        d.bubbles.push({ g: b, vy: 1.2 + (d.bubbles.length % 3) * 0.35, phase: t * 3 });
      }
      for (let i = d.bubbles.length - 1; i >= 0; i -= 1) {
        const b = d.bubbles[i];
        if (!b.g || b.g.destroyed) { d.bubbles.splice(i, 1); continue; }
        b.g.y -= b.vy;
        b.g.x += Math.sin(t * 4 + b.phase) * 0.45;
        if (b.g.y <= d.layout.waterY + 4) {
          b.g.destroy();
          d.bubbles.splice(i, 1);
        }
      }
    }
    if (d.musicFile && Date.now() - d.musicAt > 110_000) startMusic(ctx, d.musicFile);
    if (ctx.stage === 'waterfall_04_wider') {
      // Look up into the light while Grendaline shows herself.
      const lift = (d.liftUntil || 0) > Date.now();
      if (lift !== Boolean(d.lifted)) {
        d.lifted = lift;
        ctx.engine.setCameraLook?.(lift ? 200 : 0, lift ? -170 : 0);
      }
      if (d.phase === 'seek' && !d.revealed && p.x >= HOLLOW.revealX) revealPedestal(ctx);
      const q = d.pedestalQuoin;
      if (q && q.spr.visible && !q.taken) {
        q.spr.y = q.y + Math.sin(t * 2.4) * 5;
        // Ticket 94: at the daily limit it stays, as a street quoin does.
        if (ctx.kit.touchesQuoin(ctx, q) && ctx.collectQuoin('xp', q.x, q.y)?.reason !== 'daily_limit') {
          q.taken = true;
          q.spr.visible = false;
        }
      }
      if (d.exitOpen && !d.exiting && p.x >= HOLLOW.exit.x1 + 40) {
        d.exiting = true;
        stopMusic(ctx);
        ctx.leave({ transition: ctx.fx() });
      }
      return;
    }
    // Notes bob; walking into one collects it.
    for (const note of d.notes || []) {
      if (note.taken || note.sprite.destroyed) continue;
      note.sprite.y = note.sprite.baseY + Math.sin(t * 2.2 + note.x / 90) * 6;
      if (Math.abs(p.x - note.x) < 44 && p.y - 100 < note.sprite.y + 20 && p.y + 8 > note.sprite.y - 24) collectNote(ctx, note);
    }
    for (const q of d.quoins || []) {
      if (q.taken || q.spr.destroyed) continue;
      q.spr.y = q.y + Math.sin(t * 2.6 + q.x / 60) * 5;
      // Ticket 37: the street quoin's own box (kit.js touchesQuoin, items/quoin.js onPlayerCollision 156).
      if (ctx.kit.touchesQuoin(ctx, q)) {
        // Ticket 94: at the daily limit it stays, as a street quoin does.
        if (ctx.collectQuoin(q.type, q.x, q.y)?.reason === 'daily_limit') continue;
        q.taken = true;
        q.spr.visible = false;
      }
    }
    if (d.sockets) refreshSockets(ctx);
    const L = d.layout;
    if (L && d.exitOpen && !ctx.data.vogNext && Math.abs(p.x - L.exit.x) < 70 && Math.abs(p.y - L.exit.y) < 30) leaveGrotto(ctx);
  },

  hudTitle: () => 'The Last Pilgrimage of Esquibeth',

  objective(ctx) {
    const d = ctx.data;
    const stage = ctx.stage;
    if (stage === 'waterfall_04_wider') {
      const rem = ctx.questId === REMINISCE;
      let text = 'Contemplate the heroic actions of Esquibeth.';
      if (d.phase === 'seek' && !d.revealed) text = rem ? 'Go on the Journey.' : 'Find the Conch.';
      else if (d.revealed && !d.exitOpen) text = 'Find the Conch.';
      else if (d.exitOpen) text = rem ? 'Return from the Journey: walk on into the light.' : 'Walk on into the light.';
      // #1901: the last step stays up until the Conch is taken: it showed once, folded away, and the song's
      // success sound made the room feel finished with the way out still shut.
      return { text, hold: !rem && (d.phase === 'seek' || d.revealed), stats: [['location', '4/4']] };
    }
    const n = NOTE_COUNTS[stage] || 0;
    const found = d.found?.length || 0;
    const song = SONGS[stage] || [];
    let text = 'Find the notes.';
    if (d.phase === 'song') text = d.ghostPlaying ? 'Listen to Esquibeth’s song.' : 'Play the song on the glyph (click the notes, or press 1-5 there).';
    else if (d.phase === 'done') text = d.exitOpen ? 'Follow her path on through the rocks.' : 'The glyph wakes …';
    return {
      text,
      stats: [['notes', `${found}/${n}`], ['song', `${d.phase === 'done' ? song.length : d.entered?.length || 0}/${song.length}`], ['location', `${STAGES.indexOf(stage) + 1}/4`]],
    };
  },

  onLeave(ctx, outcome) {
    stopMusic(ctx);
    ctx.engine.setCameraLook?.(0, 0);
    detachKeys();
    clearScreenText();
    const engine = ctx.engine;
    if (outcome === 'complete' && ctx.questId === MAIN) {
      // location.js: 5 s after the next arrival (end_esquibeth).
      setTimeout(() => {
        const fake = { activity: (s) => engine.pushActivity(s), setData: (k, v) => engine.setData(k, v), data: {} };
        narrate(fake, LINES.endVog, { width: 600 });
      }, END_VOG_DELAY_MS + 1500);
    }
    return {};
  },

  clear(ctx) {
    // #1188: a run dropped without onLeave (a street replaced the room) stops the waterfall too, as
    // Gwendolyn's clear does, so the street's music comes back.
    if (ctx?.data) stopMusic(ctx);
    detachKeys();
  },

  publish(ctx) {
    const d = ctx.data;
    ctx.setData('esqStage', ctx.stage || '');
    ctx.setData('esqPhase', d.phase || '');
    ctx.setData('esqNotes', (d.found || []).join(','));
    ctx.setData('esqEntered', (d.entered || []).join(','));
    ctx.setData('esqGhost', d.ghostPlaying ? '1' : '0');
    ctx.setData('esqMelody', d.playbackSound || '');
    ctx.setData('esqExit', d.exitOpen ? '1' : '0');
    ctx.setData('esqRevealed', d.revealed ? '1' : '0');
    ctx.setData('esqConch', String(ctx.count('conch')));
    ctx.setData('esqMisses', String(d.misses || 0));
    const gh = d.playbackGhost;
    ctx.setData('esqGhostSpr', gh && !gh.destroyed && gh.visible ? `${Math.round(gh.x)},${Math.round(gh.y)}` : '');
    ctx.setData('esqGiant', d.giant && !d.giant.destroyed ? `${d.giant.alpha.toFixed(2)}:${isLoaded(d.giant.texture) ? 'ok' : 'loading'}` : '');
    if (d.layout) {
      const gl = d.layout.glyph;
      const c = d.place?.centre || { x: gl.x, y: gl.y };
      ctx.setData('esqGlyph', `${Math.round(c.x)},${Math.round(c.y)}`);
    }
  },

  /**
   * G971: at each grotto left to play, its notes found, the ghost's song heard
   * and played back, and on through the passage; then the Hollow: Grendaline,
   * the reveal, the Conch (the main quest), then out.
   */
  autoplaySteps(ctx, mode) {
    const out = [];
    for (const stage of STAGES.slice(0, 3)) {
      if (STAGES.indexOf(ctx.stage) > STAGES.indexOf(stage)) continue;
      out.push(`notes:${stage}`);
      if (mode === 'notes') return out;
      out.push(`ghost:${stage}`);
      if (mode === 'ghost') return out;
      out.push(`song:${stage}`);
      if (mode === stage) return out;
      out.push(`passage:${stage}`);
    }
    out.push('arrive');
    if (mode === 'arrive') return out;
    out.push('giant');
    if (mode === 'giant') return out;
    out.push('reveal');
    if (ctx.questId === MAIN) out.push('conch');
    return mode === 'pedestal' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const d = ctx.data;
    const skipVog = async () => {
      for (let i = 0; i < 240; i++) {
        if (d.vogNext) d.vogNext();
        if (ctx.dialogOpen()) ctx.advanceDialog();
        await ctx.wait(250);
        if (!d.vogNext && !d.introRunning) return;
      }
    };
    for (const stage of STAGES.slice(0, 3)) {
      if (STAGES.indexOf(ctx.stage) > STAGES.indexOf(stage)) continue;
      for (let i = 0; i < 60 && ctx.stage !== stage; i++) await ctx.wait(250);
      await skipVog();
      const L = stageLayout(stage);
      for (const note of L.notes) {
        ctx.place(note.x, note.y - 4);
        for (let i = 0; i < 30 && !d.found.includes(note.n); i++) await ctx.wait(100);
      }
      ctx.step(`notes:${stage}`, L.notes.every((note) => d.found.includes(note.n)));
      if (mode === 'notes') return 'notes';
      ctx.place(L.glyph.x + 60, L.glyph.y - 4);
      for (let i = 0; i < 120 && (d.phase !== 'song' || d.ghostPlaying || !d.songHeard); i++) await ctx.wait(250);
      ctx.step(`ghost:${stage}`, Boolean(d.songHeard));
      if (mode === 'ghost') return 'ghost';
      if (mode === 'wrong') playNote(ctx, SONGS[stage].find((n) => n !== SONGS[stage][0]));
      for (const n of SONGS[stage]) {
        playNote(ctx, n);
        await ctx.wait(350);
      }
      for (let i = 0; i < 80 && !d.exitOpen; i++) await ctx.wait(150);
      if (!ctx.step(`song:${stage}`, Boolean(d.exitOpen))) return `stuck:${stage}`;
      await skipVog();
      if (mode === stage) return stage;
      ctx.place(L.exit.x, L.exit.y - 4);
      for (let i = 0; i < 80 && ctx.stage === stage; i++) await ctx.wait(250);
      ctx.step(`passage:${stage}`, ctx.stage !== stage);
    }
    for (let i = 0; i < 80 && ctx.stage !== 'waterfall_04_wider'; i++) await ctx.wait(250);
    if (!ctx.step('arrive', ctx.stage === 'waterfall_04_wider')) return 'stuck:arrive';
    if (mode === 'arrive') return 'arrive';
    for (let i = 0; i < 160 && d.phase !== 'seek'; i++) {
      if (d.vogNext) d.vogNext();
      await ctx.wait(250);
    }
    ctx.step('giant', d.phase === 'seek');
    if (mode === 'giant') return 'giant';
    ctx.place(HOLLOW.revealX + 80, HOLLOW.floor[3][1] - 4);
    for (let i = 0; i < 40 && !d.revealed; i++) await ctx.wait(150);
    ctx.step('reveal', Boolean(d.revealed));
    await ctx.wait(1400);
    if (ctx.questId === MAIN) {
      ctx.place(HOLLOW.pedestal.x - 30, HOLLOW.pedestal.floor - 4);
      await ctx.wait(400);
      pickUpConch(ctx);
      await ctx.wait(800);
      ctx.step('conch', Boolean(d.conchTaken));
      await skipVog();
    } else {
      ctx.place(HOLLOW.pedestal.x, HOLLOW.pedestal.floor - 4);
      await ctx.wait(800);
    }
    if (mode === 'pedestal') return 'pedestal';
    ctx.place(HOLLOW.exit.x1 + 120, HOLLOW.exit.y - 4);
    for (let i = 0; i < 60 && ctx.run; i++) await ctx.wait(250);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },

  /** The Conch in the pack (quest-instances itemVerbs): Play, and Blow once after part 1. */
  itemClasses: ['conch'],
  itemVerbs(wctx, classTsid) {
    if (classTsid !== 'conch') return [];
    const done = (wctx.engine.questState?.completed || []).includes(MAIN);
    const mem = wctx.questMemory(MAIN);
    const blown = Boolean(mem.conchBlown);
    const out = [];
    if (conchVerbsOpen({ done, blown })) out.push({ id: 'conch_play', label: 'Play', enabled: true, tooltip: 'Put it to your ear' });
    if (!blown && done) out.push({ id: 'conch_blow', label: 'Blow', enabled: true, tooltip: 'Blow the Conch' });
    return out;
  },
  runItemVerb(wctx, classTsid, verbId) {
    if (classTsid !== 'conch') return false;
    const engine = wctx.engine;
    const pc = engine.pc;
    const mem = wctx.questMemory(MAIN);
    const now = Date.now();
    if (verbId === 'conch_blow') {
      if (mem.conchBlown) return false;
      mem.conchBlown = now;
      mem.conchHeard = now;
      pc.xp = (Number(pc.xp) || 0) + CONCH.blowXp;
      pc.imagination = (Number(pc.imagination) || 0) + CONCH.blowXp;
      const favor = pc.giantFavor || pc.favor;
      if (favor && typeof favor === 'object') favor.grendaline = (Number(favor.grendaline) || 0) + CONCH.blowFavor;
      engine.playCue?.(`${SFX}CONCH.mp3`, { volume: 0.6 });
      engine.pushActivity(`You blew the Conch. +${CONCH.blowXp} iMG, +${CONCH.blowFavor} Grendaline favor.`);
      engine.floatText?.(engine.player?.x || 0, (engine.player?.y || 0) - 110, `+${CONCH.blowXp} iMG`, '#ffffff');
      engine.updateHud();
      wctx.save();
      return true;
    }
    if (verbId === 'conch_play') {
      const day = (ts) => Math.floor(ts / (4 * 60 * 60 * 1000));
      const reward = conchPlayReward(mem.conchHeard || 0, now, mem.conchHeard ? day(mem.conchHeard) === day(now) : false);
      mem.conchHeard = now;
      // conch.js 397: metabolics_add_mood(2), nothing while dead (inc_metabolics.js 79-86).
      const moodGained = gainMetabolic(pc, 'mood', 2);
      loseEnergy(pc, 2); // conch.js 406: metabolics_lose_energy(2)
      // conch.js 364-382: stats_add_xp(n, false) takes the mood bonus (the
      // blow's Esquibeth reward above is no_bonus, conch.js 507).
      const xp = reward.xp ? grantMoodXp(pc, reward.xp) : 0;
      engine.playCue?.(`${SFX}CONCH.mp3`, { volume: 0.6 });
      engine.pushActivity(`You played the Conch.${reward.msg ? ` ${reward.msg}` : ''}${xp ? ` +${xp} iMG` : ''}${moodGained ? ` +${moodGained} mood` : ''}`);
      engine.updateHud();
      wctx.save();
      return true;
    }
    return false;
  },
};

async function intro(ctx) {
  const d = ctx.data;
  d.introDone = true;
  d.introRunning = true;
  try {
    // Once the grotto is in view: the words stood over the loading card before.
    const card = () => typeof document !== 'undefined' && document.getElementById('screen-transition')?.classList.contains('is-visible');
    for (let i = 0; i < 80 && card(); i += 1) await ctx.wait(100);
    if (ctx.stage !== 'waterfall_01') return;
    soundBanner(ctx);
    ctx.activity(LINES.soundLog);
    await ctx.wait(ctx.fx() ? 2600 : 300);
    for (const line of LINES.intro) {
      if (ctx.stage !== 'waterfall_01') return;
      await narrate(ctx, line);
    }
    hideSoundBanner();
    // esquibeth_start_overlay: she appears on the ledge, runs ahead, looks back and jumps on down, twice.
    const start = OWN_OVERLAYS.start;
    await ctx.wait(start.waitMs);
    if (ctx.stage !== 'waterfall_01') return;
    const look = watchHer(ctx, startLook);
    try {
      await ownOverlay(ctx, start.key, { at: () => start, durationMs: start.durationMs, zIndex: 24 });
    } finally {
      look.release();
    }
  } finally {
    d.introRunning = false;
    hideSoundBanner();
  }
}
