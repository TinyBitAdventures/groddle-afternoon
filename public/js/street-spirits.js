/**
 * Regional Street Spirits (register G181). GameServerJS has five spirit
 * classes: the generic items/street_spirit.js and its regional children
 * street_spirit_groddle.js, street_spirit_firebog.js, street_spirit_zutto.js
 * (the Uralia spirit: its Cubimal is npc_cubimal_uraliastreetspirit,
 * street_spirit_zutto.js 886-888) and street_spirit_ix.js.
 *
 * What the source says differs between them:
 * - Verbs, stores and quests are the same in all five: buy_sell, talk_to,
 *   reminisce and give_cubimal are all "defined by street_spirit", every
 *   store comes from the instance prop store_id, and every class answers the
 *   same seven quests (blue_and_white, le_miserable, winter_walk,
 *   an_autumn_day). So the store a street sells is unchanged here.
 * - The generic class is legacy: street_spirit.js onLoad (456-462) swaps
 *   every placed street_spirit for a street_spirit_groddle with the same
 *   props, and the client calls it "being deprecated in favor of
 *   street_spirit_*" (glitch-client Item.as 453-455). Its art is the Groddle
 *   one (same skull/eyes/top/bottom/base props).
 * - Art: each has its own SWF and clips (getAssetInfo bounds below).
 * - Idle and talk states: Groddle idle_hold / talk (street_spirit.js
 *   onCreate 438-440); Firebog idle_move, never walks (firebog.js 369-388);
 *   Ix idle / talk / move (ix.js 363-371); Uralia sits on the ground and
 *   rises to hover while a player is within 250 px, talks with hoverTalk,
 *   lowers when they leave, faces the player and never walks (zutto.js
 *   369-430, 452-458, 506-509).
 * - Talk: each region has its own conversations (Groddle "Street Spirit
 *   Stories" + "Sonnets of the Street Spirit", Firebog "Street Spirit
 *   Mysteries", Uralia "When Down Was Up"; Ix has none). Lines in
 *   js/dialogue.js.
 * - Loneliness offsets and the cry state differ (G185: built by
 *   js/spirit-loneliness.js and features/spirit-loneliness-feature.js; the
 *   cry clip and the invite's porthole portrait are STREET_SPIRIT_LONELY_ART
 *   below). Firebog's x offset is declared as "loneliness_offset_x"
 *   (street_spirit_firebog.js 30), a name inc_world_events.js 60 never
 *   reads, so its invite uses the default corner offset.
 *
 * Placement: the location dump names every spirit only by its objref label
 * "Street Spirit" (885 streets), never its class, so the variant comes from
 * the street's hub, using GameServerJS main.js rsp.ambient_hub_map
 * (456-510): the 'firebog' hubs get the Firebog spirit, the 'uralia' hub and
 * its 'caverns' (Ilmenskie Caverns and Deeps, built only from the Uralia art
 * set zutto1.swf; the spirit's own lines are about these caverns) get the
 * Uralia spirit, the 'ix' hub gets the Ix spirit, and everything else the
 * Groddle spirit. No Ix street in the dump holds a spirit, so the Ix spirit
 * is placed nowhere (QA: ?spiritdemo=ix).
 *
 * The world side is features/street-spirits-feature.js.
 */
import { walkSurfaceY } from './walk-surface.js?v=e5eacad7';

export const STREET_SPIRITS_SOURCE = 'tinyspeck/glitch-GameServerJS items/street_spirit*.js (CC0)';

/** main.js ambient_hub_map 463-467 ('firebog'). */
export const FIREBOG_HUBS = Object.freeze(['63', '71', '72', '77', '99']);
/** main.js ambient_hub_map 460 ('uralia': 51) and 457-458 ('caverns': 78 Ilmenskie Deeps, 50 Ilmenskie Caverns). */
export const URALIA_HUBS = Object.freeze(['51', '50', '78']);
/** main.js ambient_hub_map 489 ('ix'). */
export const IX_HUBS = Object.freeze(['27']);

export const STREET_SPIRIT_VARIANTS = Object.freeze({
  groddle: Object.freeze({
    classTsid: 'street_spirit_groddle',
    region: 'Groddle',
    gsjs: 'items/street_spirit_groddle.js',
    asset: { x: -84, y: -176, w: 161, h: 201 }, // getAssetInfo 1350
    tags: ['streetspirit', 'no_trade'],
    idle: 'idle',
    talk: 'talk',
    dialogueKey: 'street_spirit',
    conversations: ['street_spirit_stories_1', 'street_spirit_stories_2', 'sonnets_of_the_street_spirit_1', 'sonnets_of_the_street_spirit_2'],
    loneliness: { state: 'idle_cry', size: 250, x: 55, y: 85 },
  }),
  firebog: Object.freeze({
    classTsid: 'street_spirit_firebog',
    region: 'Firebog',
    gsjs: 'items/street_spirit_firebog.js',
    asset: { x: -62, y: -338, w: 117, h: 272 },
    tags: ['firebog', 'streetspirit', 'no_trade'],
    idle: 'idle',
    talk: 'talk',
    dialogueKey: 'street_spirit_firebog',
    conversations: ['street_spirit_mysteries_1', 'street_spirit_mysteries_2'],
    // x is declared as loneliness_offset_x (firebog.js 30): never read (inc_world_events.js 60).
    loneliness: { state: 'idle_cry', size: 325, x: 60, y: 85, xRead: false },
  }),
  zutto: Object.freeze({
    classTsid: 'street_spirit_zutto',
    region: 'Uralia',
    gsjs: 'items/street_spirit_zutto.js',
    asset: { x: -69, y: -97, w: 134, h: 122 },
    tags: ['streetspirit', 'no_trade'],
    idle: 'ground',
    talk: 'talk',
    dialogueKey: 'street_spirit_zutto',
    conversations: ['when_down_was_up_1', 'when_down_was_up_2'],
    loneliness: { state: 'hoverCry', size: 215, x: 55, y: 95 },
    /** checkForPlayers (zutto.js 377): a player within 250 px on both axes wakes it. */
    wakeRadius: 250,
  }),
  ix: Object.freeze({
    classTsid: 'street_spirit_ix',
    region: 'Ix',
    gsjs: 'items/street_spirit_ix.js',
    asset: { x: -64, y: -148, w: 128, h: 149 },
    tags: ['ix', 'streetspirit', 'no_trade'],
    idle: 'idle',
    talk: 'talk',
    dialogueKey: 'street_spirit',
    conversations: [],
    loneliness: null,
  }),
});

export const SPIRIT_VARIANT_IDS = Object.freeze(Object.keys(STREET_SPIRIT_VARIANTS));

/** The regional spirit for a street's hub id. */
export function spiritVariantForHub(hubId) {
  const hub = String(hubId ?? '');
  if (FIREBOG_HUBS.includes(hub)) return 'firebog';
  if (URALIA_HUBS.includes(hub)) return 'zutto';
  if (IX_HUBS.includes(hub)) return 'ix';
  return 'groddle';
}

/**
 * Sheets from the CC0 OGA dump (tools/street-spirit-art.mjs). Each look is
 * one instance-prop combination Tiny Speck exported (Groddle skull/eyes/top/
 * bottom/base, Firebog size, Uralia cap); `cell` is the x1 grid cell, `crop`
 * the union box every state is cut to, `frames` the populated cells kept
 * (every `step`-th one). Strips are 8 columns at
 * assets/sprites/street-spirits/<variant>_<look>_<state>.webp.
 *
 * `live` (#658): the state is drawn from the SWF as the game showed it, not from the OGA sheet.
 * The Firebog spirit's flames and hanging vines are nested clips the client's sheet recorder left
 * on frame 1 (animated_mcs is only its body), so every OGA idle cell is the same still; 2011-12
 * footage of a Firebog street (Eu6dojeQttM, 2:30) shows them flickering and swaying. Its clips are
 * the loops tools/vector-sprites/swf-record.mjs bakes under the label `live`, build.mjs writing
 * their 1x strips from the render too. The idle: 105 frames, the period of its flames (35 and 15
 * frames), every third kept (the vines' 100-frame sway comes round within 5 frames). The talk
 * keeps its 62 frames at 30 fps for the mouth (the vines jump back once a loop of the talk); the
 * cry (STREET_SPIRIT_LONELY_ART) is four rounds of its 24-frame tears, every second frame kept.
 */
export const STREET_SPIRIT_ART = Object.freeze({
  groddle: {
    dir: 'street_spirit_groddle',
    // Each prop combination was exported on its own grid.
    cells: {
      dirt: { w: 98, h: 150 },
      sprout: { w: 132, h: 197 },
      flower: { w: 110, h: 187 },
      lotus: { w: 112, h: 183 },
      leafhat: { w: 105, h: 187 },
      feathers: { w: 126, h: 175 },
    },
    crops: {
      dirt: { x: 15, y: 8, w: 77, h: 99 },
      sprout: { x: 8, y: 5, w: 111, h: 182 },
      flower: { x: 17, y: 0, w: 81, h: 153 },
      lotus: { x: 17, y: 2, w: 81, h: 162 },
      leafhat: { x: 18, y: 0, w: 78, h: 181 },
      feathers: { x: 19, y: 13, w: 107, h: 133 },
    },
    looks: {
      // Item.as 455-461 DEFAULT_CONFIG, the same as street_spirit.js initInstanceProps.
      dirt: 'base_base_L0dirt_bottom_none_eyes_eyes_L0eyes1_skull_skull_L0dirt_top_none',
      sprout: 'base_base_L1dirt_bottom_bottom_L1LeafSkirt_eyes_eyes_L1eyes2_skull_skull_L1dirt_top_top_L1LeafSprout',
      flower: 'base_base_L1dirt_bottom_bottom_L1FlowerBush_eyes_eyes_L1eyes3_skull_skull_L1dirt_top_top_L1FlowerTop',
      lotus: 'base_base_L1dirt_bottom_bottom_L1LotusBottom_eyes_eyes_L1eyes1_skull_skull_L1dirt_top_top_L1LotusTop',
      leafhat: 'base_base_L1wood_bottom_bottom_L1woodRoots_eyes_eyes_L1eyes2_skull_skull_L1wood_top_top_L1woodLeafHat',
      feathers: 'base_base_L1wood_bottom_bottom_L1FallLeaves_eyes_eyes_L1eyes3_skull_skull_L1wood_top_top_L1Feathers',
    },
    /**
     * #848: where the SWF's registration point sits in each look's cell (x, px): the client flips a
     * spirit about it (LocationItemstackView.as _faceLeft/_faceRight, view_holder.scaleX), and the
     * turn clip's last frame is idle_move's first frame mirrored about it. Measured on the OGA cells
     * (turn frame 36 against idle_move frame 0 mirrored, the skull and eyes band, to 0.5 px). The
     * cell centre, used before, put the axis 1 to 8 px off, so the spirit jumped sideways at every
     * flip, as the turn ended.
     */
    axes: { dirt: 57.5, sprout: 59.5, flower: 60, lotus: 59.5, leafhat: 58.5, feathers: 62 },
    states: {
      idle: { oga: 'idle_hold', frames: 85 },
      talk: { oga: 'talk', frames: 73 },
      // #848: the pace (GRODDLE_PACE below). Each has its own crop, anchored on the look's ground and
      // flip axis as the cry is, so the art stays registered with idle_hold (the move clip floats a
      // few px higher in its cells). Every frame of the SWF labels: idle_move 2-120 (119), turn 194-230 (37).
      move: {
        oga: 'idle_move',
        frames: 119,
        crops: {
          dirt: { x: 17, y: 29, w: 75, h: 74 },
          sprout: { x: 9, y: 19, w: 93, h: 163 },
          flower: { x: 19, y: 19, w: 82, h: 130 },
          lotus: { x: 19, y: 21, w: 78, h: 137 },
          leafhat: { x: 20, y: 17, w: 73, h: 158 },
          feathers: { x: 20, y: 39, w: 105, h: 103 },
        },
      },
      turn: {
        oga: 'turn',
        frames: 37,
        once: true,
        crops: {
          dirt: { x: 19, y: 29, w: 79, h: 75 },
          sprout: { x: 10, y: 20, w: 108, h: 162 },
          flower: { x: 18, y: 18, w: 84, h: 133 },
          lotus: { x: 18, y: 21, w: 88, h: 138 },
          leafhat: { x: 19, y: 16, w: 85, h: 160 },
          feathers: { x: 0, y: 37, w: 123, h: 106 },
        },
      },
    },
  },
  firebog: {
    dir: 'street_spirit_firebog',
    // Each size is its own grid. firebog.js 46 gives a new spirit size small,
    // the client defaults to large (Item.as 465-469). The small one (29x110,
    // size_small) is too slight to read as a vendor, so streets use these two.
    cells: { medium: { w: 63, h: 189 }, large: { w: 107, h: 244 } },
    crops: { medium: { x: 0, y: 0, w: 63, h: 189 }, large: { x: 10, y: 0, w: 94, h: 244 } },
    looks: { medium: 'size_medium', large: 'size_large' },
    states: {
      idle: { oga: 'idle_move', frames: 105, step: 3, live: 'idle_live' },
      talk: { oga: 'talk', frames: 62, live: 'talk_live' },
    },
  },
  zutto: {
    dir: 'street_spirit_zutto',
    cell: { w: 151, h: 180 },
    crop: { x: 0, y: 0, w: 151, h: 180 },
    // zutto.js 46 / 431: capPurple unless the instance says otherwise.
    looks: { purple: 'cap_capPurple', aqua: 'cap_capAqua' },
    states: {
      ground: { oga: 'groundIdle', frames: 24 },
      raise: { oga: 'raise', frames: 31, once: true },
      hover: { oga: 'hoverIdle', frames: 23 },
      talk: { oga: 'hoverTalk', frames: 46 },
      lower: { oga: 'lower', frames: 26, once: true },
    },
  },
  ix: {
    dir: 'street_spirit_ix',
    cell: { w: 142, h: 155 },
    crop: { x: 0, y: 0, w: 142, h: 155 },
    looks: { plain: '' },
    states: {
      idle: { oga: 'idle', frames: 58 },
      talk: { oga: 'talk', frames: 122, step: 2 },
    },
  },
});

export const SPIRIT_ART_DIR = 'assets/sprites/street-spirits/';
const STRIP_COLS = 8;

/**
 * Loneliness art (register G185), from the same CC0 OGA dump
 * (tools/street-spirit-art.mjs writes these strips too).
 *
 * - `cry`: the street clip a lonely spirit plays, the class prop
 *   loneliness_state (Groddle and Firebog idle_cry, Uralia hoverCry; Ix has
 *   idleCry but is placed nowhere). Same grid as the look's idle sheet; its
 *   own crop (the tears fall below the feet), anchored so the look's ground
 *   line stays put. Loaded only when a spirit is lonely.
 * - `portrait`: the invite's porthole (inc_world_events.js 45-71:
 *   loneliness_in, then loneliness at 1 s, loneliness_out at 13 s). Each
 *   state has its own grid; strips are cut to the porthole and drawn centred.
 *   Firebog only exported the porthole for size_large (the size_medium
 *   loneliness clips are its plain body), so every Firebog invite uses it.
 *   `frames` counts from cell 0 (loneliness_in's first cell is blank).
 */
export const STREET_SPIRIT_LONELY_ART = Object.freeze({
  groddle: {
    cry: {
      oga: 'idle_cry',
      frames: 33,
      crops: {
        dirt: { x: 0, y: 29, w: 90, h: 121 },
        sprout: { x: 0, y: 21, w: 105, h: 173 },
        flower: { x: 0, y: 19, w: 96, h: 168 },
        lotus: { x: 0, y: 21, w: 96, h: 162 },
        leafhat: { x: 0, y: 19, w: 96, h: 158 },
        feathers: { x: 3, y: 38, w: 118, h: 137 },
      },
    },
    portrait: {
      in: {
        oga: 'loneliness_in',
        frames: 21,
        cells: { dirt: { w: 164, h: 165 }, sprout: { w: 192, h: 186 }, flower: { w: 164, h: 181 }, lotus: { w: 192, h: 178 }, leafhat: { w: 164, h: 166 }, feathers: { w: 164, h: 165 } },
        crops: {
          dirt: { x: 0, y: 1, w: 163, h: 162 },
          sprout: { x: 28, y: 22, w: 163, h: 162 },
          flower: { x: 0, y: 17, w: 163, h: 162 },
          lotus: { x: 28, y: 14, w: 163, h: 162 },
          leafhat: { x: 0, y: 2, w: 163, h: 162 },
          feathers: { x: 0, y: 1, w: 163, h: 162 },
        },
      },
      loop: { oga: 'loneliness', frames: 56, cell: { w: 153, h: 153 }, crop: { x: 1, y: 1, w: 151, h: 151 } },
      out: {
        oga: 'loneliness_out',
        frames: 15,
        cells: { dirt: { w: 164, h: 165 }, sprout: { w: 192, h: 186 }, flower: { w: 164, h: 181 }, lotus: { w: 192, h: 178 }, leafhat: { w: 164, h: 166 }, feathers: { w: 164, h: 165 } },
        crops: {
          dirt: { x: 1, y: 1, w: 162, h: 162 },
          sprout: { x: 29, y: 22, w: 162, h: 162 },
          flower: { x: 1, y: 17, w: 162, h: 162 },
          lotus: { x: 29, y: 14, w: 162, h: 162 },
          leafhat: { x: 1, y: 2, w: 162, h: 162 },
          feathers: { x: 1, y: 1, w: 162, h: 162 },
        },
      },
    },
  },
  firebog: {
    // #658: live (STREET_SPIRIT_ART): 96 frames, four rounds of the 24-frame tears, every second kept.
    // `recorded`: the cells of the OGA idle_cry sheet (the recorder's stills), which the live strip replaces.
    cry: { oga: 'idle_cry', frames: 96, step: 2, live: 'cry_live', recorded: 24, crops: { medium: { x: 0, y: 0, w: 63, h: 189 }, large: { x: 0, y: 0, w: 107, h: 244 } } },
    portraitLook: 'large',
    // #658 (G1264): the porthole's face (sprite 155, placed at loneliness_in) runs its own in/loop/out
    // timeline, which the recorder left on its frame 1, so the OGA loop was one still picture. Live:
    // the face follows the porthole's labels (its in, then its loop section), its own nested clips on
    // their clocks from when it was placed (tick0: the loop follows the 19-frame in, the out the loop).
    portrait: {
      in: { oga: 'loneliness_in', frames: 19, live: 'lonely_in_live', tick0: 0, cell: { w: 183, h: 183 }, crop: { x: 1, y: 1, w: 181, h: 181 } },
      loop: { oga: 'loneliness', frames: 75, live: 'lonely_loop_live', tick0: 19, cell: { w: 167, h: 168 }, crop: { x: 0, y: 1, w: 166, h: 166 } },
      out: { oga: 'loneliness_out', frames: 13, live: 'lonely_out_live', tick0: 94, cell: { w: 183, h: 183 }, crop: { x: 1, y: 1, w: 181, h: 181 } },
    },
  },
  zutto: {
    // The full cell, as the other Uralia clips, so raise/hover/cry share one ground.
    cry: { oga: 'hoverCry', frames: 23, crop: { x: 0, y: 0, w: 151, h: 180 } },
    portrait: {
      in: { oga: 'loneliness_in', frames: 21, cell: { w: 144, h: 144 }, crop: { x: 1, y: 1, w: 142, h: 142 } },
      loop: { oga: 'loneliness', frames: 56, cell: { w: 131, h: 132 }, crop: { x: 1, y: 1, w: 129, h: 129 } },
      out: { oga: 'loneliness_out', frames: 15, cell: { w: 152, h: 152 }, crop: { x: 9, y: 9, w: 142, h: 142 } },
    },
  },
});

export const PORTRAIT_STATES = Object.freeze(['in', 'loop', 'out']);

/** The cry clip's grid cell, crop and anchor for one look (null: no cry art). */
export function spiritCryBox(variant, look) {
  const cry = STREET_SPIRIT_LONELY_ART[variant]?.cry;
  const base = spiritCell(variant, look);
  if (!cry || !base || STREET_SPIRIT_ART[variant].looks[look] === undefined) return null;
  const crop = cry.crops?.[look] || cry.crop;
  if (!crop) return null;
  const ground = base.crop.y + base.crop.h;
  return {
    cell: base.cell,
    crop,
    anchor: { x: (spiritAxis(variant, look) - crop.x) / crop.w, y: (ground - crop.y) / crop.h },
  };
}

/** The look a variant's portrait is cut from (Firebog: always size_large). */
export function portraitLook(variant, look) {
  return STREET_SPIRIT_LONELY_ART[variant]?.portraitLook || look;
}

/** One portrait state's grid cell and crop. */
export function portraitBox(variant, look, state) {
  const p = STREET_SPIRIT_LONELY_ART[variant]?.portrait?.[state];
  const l = portraitLook(variant, look);
  if (!p || STREET_SPIRIT_ART[variant]?.looks[l] === undefined) return null;
  const cell = p.cells?.[l] || p.cell;
  const crop = p.crops?.[l] || p.crop;
  return cell && crop ? { cell, crop } : null;
}

/** Grid cell and crop for one look (Firebog sizes each have their own). */
export function spiritCell(variant, look) {
  const art = STREET_SPIRIT_ART[variant];
  if (!art) return null;
  return { cell: art.cells?.[look] || art.cell, crop: art.crops?.[look] || art.crop };
}

export function spiritSheetName(variant, look, state) {
  return `${variant}_${look}_${state}.webp`;
}

/**
 * One state's crop: the look's union crop, or the state's own (#848: the Groddle move and turn),
 * with the anchor that keeps the look's cell centre and ground line where the idle has them.
 */
export function spiritStateBox(variant, look, state) {
  const sheet = STREET_SPIRIT_ART[variant]?.states?.[state];
  const base = spiritCell(variant, look);
  if (!sheet || !base || STREET_SPIRIT_ART[variant].looks[look] === undefined) return null;
  const own = sheet.crops?.[look];
  if (!own) return { cell: base.cell, crop: base.crop, anchor: null };
  const ground = base.crop.y + base.crop.h;
  return { cell: base.cell, crop: own, anchor: { x: (spiritAxis(variant, look) - own.x) / own.w, y: (ground - own.y) / own.h } };
}

/** sprite-sheets.js sheet def for one state's strip. */
export function spiritSheet(variant, look, state) {
  const sheet = STREET_SPIRIT_ART[variant]?.states?.[state];
  const box = spiritStateBox(variant, look, state);
  if (!sheet || !box) return null;
  return {
    path: `${SPIRIT_ART_DIR}${spiritSheetName(variant, look, state)}`,
    fw: box.crop.w,
    fh: box.crop.h,
    cols: STRIP_COLS,
    frames: Math.ceil(sheet.frames / (sheet.step || 1)),
    fps: 30 / (sheet.step || 1),
    once: Boolean(sheet.once),
    ...(box.anchor ? { anchor: box.anchor } : {}),
  };
}

/** G185: the cry clip's strip (`<variant>_<look>_cry.webp`), with the anchor that keeps the ground line. */
export function spiritCrySheet(variant, look) {
  const cry = STREET_SPIRIT_LONELY_ART[variant]?.cry;
  const box = spiritCryBox(variant, look);
  if (!cry || !box) return null;
  return {
    path: `${SPIRIT_ART_DIR}${spiritSheetName(variant, look, 'cry')}`,
    fw: box.crop.w,
    fh: box.crop.h,
    cols: STRIP_COLS,
    frames: Math.ceil(cry.frames / (cry.step || 1)),
    fps: 30 / (cry.step || 1),
    once: false,
    anchor: box.anchor,
  };
}

/** G185: one portrait state's strip (`<variant>_<look>_lonely_<state>.webp`), drawn centred. */
export function portraitSheet(variant, look, state) {
  const p = STREET_SPIRIT_LONELY_ART[variant]?.portrait?.[state];
  const box = portraitBox(variant, look, state);
  if (!p || !box) return null;
  return {
    path: `${SPIRIT_ART_DIR}${spiritSheetName(variant, portraitLook(variant, look), `lonely_${state}`)}`,
    fw: box.crop.w,
    fh: box.crop.h,
    cols: STRIP_COLS,
    frames: p.frames,
    fps: 30,
    once: state !== 'loop',
  };
}

/** The portrait's largest crop: the invite scales it to the class's loneliness_size (ItemIconView fits wh). */
export function portraitFit(variant, look) {
  return Math.max(0, ...PORTRAIT_STATES.map((s) => portraitBox(variant, look, s)).filter(Boolean).flatMap((b) => [b.crop.w, b.crop.h]));
}

/** Every sheet one look needs. */
export function spiritSheets(variant, look) {
  return Object.keys(STREET_SPIRIT_ART[variant]?.states || {}).map((state) => spiritSheet(variant, look, state)).filter(Boolean);
}

/** Anchor keeping the source cell's centre over the platform point, the crop's bottom on the ground. */
export function spiritAnchor(variant, look) {
  const box = spiritCell(variant, look);
  if (!box) return { x: 0.5, y: 1 };
  return { x: (spiritAxis(variant, look) - box.crop.x) / box.crop.w, y: 1 };
}

/** #848: the x in a look's cell the art stands on and flips about (`axes`), else the cell's centre. */
export function spiritAxis(variant, look) {
  const art = STREET_SPIRIT_ART[variant];
  const box = spiritCell(variant, look);
  const axis = art?.axes?.[look];
  return Number.isFinite(axis) ? axis : (box?.cell.w || 0) / 2;
}

function stableHash(text) {
  let h = 2166136261;
  for (const ch of String(text || '')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * The look a street's spirit wears. The dump keeps no instance props, so the
 * remake picks one of the exported looks per street, stable across visits.
 */
export function spiritLookFor(variant, tsid) {
  const looks = Object.keys(STREET_SPIRIT_ART[variant]?.looks || {});
  if (!looks.length) return null;
  const id = String(tsid || '');
  const key = id.startsWith('L') ? `G${id.slice(1)}` : id;
  return looks[stableHash(key) % looks.length];
}

/** Variant and look for a street, or a forced variant (QA). */
export function spiritForStreet(street = {}, forced = '') {
  // The street's hub is its own location object's (index.json since G184,
  // build-street-names.mjs), so the hub rule needs no per-street overrides.
  const variant = STREET_SPIRIT_VARIANTS[forced] ? forced : spiritVariantForHub(street.hubId);
  return { variant, look: spiritLookFor(variant, street.tsid), ...STREET_SPIRIT_VARIANTS[variant] };
}

/**
 * I362 (#1012; Austin: "check Glitch's art, match it"): in Glitch footage the Groddle street
 * spirit bobs as one piece, about 3 game px up and down, a full cycle every 1.4 to 1.55 s, sine-eased
 * (EwIsHFCAjiA 2.0-7.9 s and 660-661.7 s; Mjo6k3dmrdI 4-17 s). It is not in the sheet frames: it is the
 * client's item bob (glitch-client LocationItemstackView.as startBob/doBob 189-199: the view holder tweened
 * between +bob_amt and -bob_amt, easeInOutSine, each half swing bob_secs, from a random start). Each half
 * swing here is 0.75 s; the start (phase) is the spirit's own.
 */
export const SPIRIT_BOB = Object.freeze({ amt: 3, halfMs: 750 });

/** PURE: the bob's offset in game px at `nowMs` (easeInOutSine between +amt and -amt is a cosine). */
export function spiritBobY(nowMs, phaseMs = 0, bob = SPIRIT_BOB) {
  return bob.amt * Math.cos((Math.PI * ((Number(nowMs) || 0) + (Number(phaseMs) || 0))) / bob.halfMs);
}

/**
 * PURE: whether a spirit in this clip takes the bob: only while it floats (the lead's call on Austin's "match
 * it", 12-05). The Groddle, Firebog and Ix spirits float in every clip; the Uralia spirit never takes it: asleep
 * it rests on the ground (groundIdle), and off the ground its hover art bobs by itself (raise, hoverIdle,
 * hoverTalk, hoverCry, lower). Checked in the art (refs1205 sheet_vmotion, 12-05): no Firebog or Ix state rests on
 * the ground or bobs by itself. The Firebog lantern hangs its vines from a body that holds its height (top 0..1,
 * the vine tips swing 8 px: idle_move, talk, idle_cry, medium and large alike); the Ix spirit's head holds its
 * height while its tentacle tips wave 4 px clear of the ground line (idle; talk nods the head 4 px).
 */
export function spiritBobs(variant, clip) {
  void clip;
  return variant !== 'zutto';
}

/**
 * Uralia spirit state machine (zutto.js checkForPlayers 369-408): asleep on
 * the ground; a near player raises it to hover; it lowers when they leave.
 * Returns the clip to play next given the current clip and whether a player
 * is near (or the spirit is talking).
 */
export function zuttoNextClip(clip, near, finished) {
  if (clip === 'raise') return finished ? (near ? 'hover' : 'lower') : 'raise';
  if (clip === 'lower') return finished ? (near ? 'raise' : 'ground') : 'lower';
  if (clip === 'ground' || !clip) return near ? 'raise' : 'ground';
  return near ? clip : 'lower';
}

/** zutto.js 377: within 250 px on both axes. */
export function zuttoNear(spirit, player, radius = STREET_SPIRIT_VARIANTS.zutto.wakeRadius) {
  if (!spirit || !player) return false;
  return Math.abs(player.x - spirit.x) < radius && Math.abs(player.y - spirit.y) < radius;
}

/**
 * #757: the vendor's loading body and name (game.js spawnVendorNpc), named so a Street Spirit's dress
 * finds them by name: the reach or hover glow puts a rim before the body, and reading the
 * children by place hid the rim and lifted the beehive over the real spirit.
 */
export const VENDOR_STAND_IN_LABEL = 'vendor-loading-body';
export const VENDOR_NAME_LABEL = 'vendor-name';
/** @param {any} g the vendor's Container */
export function vendorStandInParts(g) {
  const kids = Array.isArray(g?.children) ? g.children : [];
  return {
    body: kids.find((c) => c?.label === VENDOR_STAND_IN_LABEL) || null,
    label: kids.find((c) => c?.label === VENDOR_NAME_LABEL) || null,
  };
}

/* ------------------------------------------------------------------ */
/* #848: the Groddle spirit's pace                                     */
/* ------------------------------------------------------------------ */

/**
 * street_spirit_groddle.js is an npc_walkable with walk_type 'pace' (classProps 24): it glides in
 * idle_move (walk_left_state = walk_right_state = 'idle_move', 1289-1291), first to the left
 * (go_dir 'left', npc_walkable_onCreate 671), pace_distance 0 meaning 200 px each way (startMoving
 * 792-797), kept 100 px inside the street's ends (800-805), at randInt(50, 55) px/s (668). At each
 * end it stops in idle_hold (stopMoving 827-832), plays turn (turnAround 646-649) and moves off again
 * 10 s later (onPathing 678-681). A player buying, selling, talking or opening its menu stops it
 * (onInteractionStarting 945-951 -> onWaitStart 733-735 -> stopMoving; buy/sell through
 * players/inc_stores.js 59); it moves off 1.5 s after they are done (onWaitEnd 729-731). A lonely
 * spirit crying stands still too (startMoving 739, stopCrying 636-640). open and close are never used.
 *
 * A leg ends early where its floor or a wall ends (the walk stops there, ARRIVED_NEAR, eleven-server
 * ItemMovement.js moveWalking), so a spirit beside a short floor paces less than 200 px; the next leg
 * goes 200 px back from there. The footage shows legs of about 110 and 150 px (Lily Linguistic's
 * tours, PYKFo_S_0vU, LzUUpfZcX7s, sOvo5Mlstv4). Hovering it does not stop it: the client sends a
 * mouse-over only for an 'npc' class with indicators (LocationItemstackView.as has_mouse 304-311).
 *
 * The stop as the footage shows it: the glide relaxes into idle_hold facing forward, holds about
 * 1.5 s, then the turn plays (at the SWF's 30 fps; the recordings' client ran it at about 13) and
 * rests on its last frame until it moves off (stopMoving then turnAround in the source run in one
 * go; the recordings show the hold first).
 *
 * Where this differs from the source: the two ends are fixed for the street (the source paced 200 px
 * from wherever it stood, so an interruption moved its ends), the floor's ends are kept 30 px in,
 * and where both sides are short it paces the longer one if it is at least `minRun`. Online the pace
 * is a clock: every player's spirit is at the same point of it on the server's time, and one that
 * stopped for this player catches up at its next end.
 */
export const GRODDLE_PACE = Object.freeze({
  distance: 200,
  speedMin: 50,
  speedMax: 55,
  waitMs: 10000,
  resumeMs: 1500,
  edge: 100,
  /** A floor run shorter than this either side keeps it standing. */
  minRun: 40,
  /** Its centre stays this far inside its floor's ends (half its body overhangs otherwise). */
  floorInset: 30,
  /**
   * The footage: idle_hold about 1.5 s after arriving, then the turn. W82: 1650, once the blink on frames 39
   * to 48 is over (at 1500 the eyes were shut, and the turn starts with them open).
   */
  holdBeforeTurnMs: 1650,
});

/** The turn clip's length (37 frames at 30 fps). */
export const SPIRIT_TURN_MS = Math.round((37 / 30) * 1000);

/**
 * W82: how the Groddle spirit's body stands in each clip, so one clip can lean into the next. Its two moving
 * groups (sprite 377's head and body containers) share one lean on every frame, so each pose is one turn and
 * one shift of the same body: the glide leans 6.94 degrees the way it goes, idle_hold, talk and idle_cry stand
 * upright, and the turn runs from the glide's lean to 13.31 the other way. No two of the pace's clips meet on
 * one pose; Glitch cut between them. Degrees clockwise and px from the SWF's matrices, for the art facing left.
 */
export const GRODDLE_LEAN = Object.freeze({
  upright: Object.freeze({ deg: 0, x: -0.3, y: 7.85 }),
  move: Object.freeze({ deg: -6.94, x: 0.825, y: 7.575 }),
  turnEnd: Object.freeze({ deg: 13.31, x: 8.05, y: 7.675 }),
  /** The turn's lean on each frame; the last holds to the end of the clip. */
  turnDegs: Object.freeze([
    -6.94, -6.94, -6.94, -6.94, -6.94, -6.94, -6.94, -6.94, -6.94, -6.8, -6.3, -5.8, -5, -4, -2.8, -1.3, 0,
    1.5, 3, 4.8, 6.3, 7.8, 9.3, 10.5, 11.6, 12.5, 13, 13.31,
  ]),
  /**
   * Per look: how far its ground line (the sprite's anchor) is below the middle of the body, and where the flip
   * axis is in the SWF's px. Measured: the values that lay idle_hold on the glide and the end of the turn on
   * the mirrored glide (the 3x strips).
   */
  looks: Object.freeze({
    dirt: Object.freeze({ up: 43, axis: 3.89 }),
    sprout: Object.freeze({ up: 86, axis: 3.58 }),
    flower: Object.freeze({ up: 59.5, axis: 4.08 }),
    lotus: Object.freeze({ up: 73.75, axis: 3.58 }),
    leafhat: Object.freeze({ up: 106.25, axis: 1.95 }),
    feathers: Object.freeze({ up: 64.5, axis: 3.01 }),
  }),
});

/** PURE: the pose a clip's frame draws, from the sprite's anchor, `flip` when it is drawn mirrored. */
export function groddlePose(look, clip, frame = 0, flip = false) {
  const { upright, move, turnEnd, turnDegs, looks } = GRODDLE_LEAN;
  const at = looks[look] || looks.dirt;
  let p = clip === 'move' ? move : upright;
  if (clip === 'turn') {
    const deg = turnDegs[Math.max(0, Math.min(turnDegs.length - 1, Math.floor(frame)))];
    p = mixPose(move, turnEnd, (deg - move.deg) / (turnEnd.deg - move.deg));
  }
  const side = flip ? -1 : 1;
  return { deg: side * p.deg, x: side * (p.x - at.axis), y: p.y - upright.y - at.up };
}

/** PURE: the pose `k` of the way from a to b. */
export function mixPose(a, b, k) {
  return { deg: a.deg + (b.deg - a.deg) * k, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** PURE: how to turn (radians, about its anchor) and shift a sprite drawing pose `own` so it stands in `want`. */
export function poseOffset(own, want) {
  const rotation = ((want.deg - own.deg) * Math.PI) / 180;
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  return { rotation, x: want.x - (c * own.x - s * own.y), y: want.y - (s * own.x + c * own.y) };
}

/** How long the spirit takes to lean from one clip's pose into the next, and how fast the old drawing goes. */
export const SPIRIT_LEAN_MS = 450;
export const SPIRIT_FADE_MS = 200;
/**
 * The turn starts in the glide's lean, so standing up into it would dip 7 degrees back and then swing 20
 * forward. The lean into it runs until its swing is done (frame 27) instead: hardly a dip, then one swing.
 */
export const SPIRIT_TURN_LEAN_MS = 900;

/** PURE: how long the lean into `clip` takes. */
export function leanMs(clip) {
  return clip === 'turn' ? SPIRIT_TURN_LEAN_MS : SPIRIT_LEAN_MS;
}

/** PURE: the lean's progress (0..1) `ms` after the clip changed, slow at both ends. */
export function leanEase(ms, length = SPIRIT_LEAN_MS) {
  const k = Math.max(0, Math.min(1, ms / length));
  return k * k * (3 - 2 * k);
}

/** randInt(50, 55) px/s, fixed per street so every player's spirit glides at one speed. */
export function paceSpeed(tsid) {
  const id = String(tsid || '');
  const key = id.startsWith('L') ? `G${id.slice(1)}` : id;
  return GRODDLE_PACE.speedMin + (stableHash(`pace:${key}`) % (GRODDLE_PACE.speedMax - GRODDLE_PACE.speedMin + 1));
}

/**
 * The two ends from where the spirit stands (`x`), its floor run (`floorLeft`..`floorRight`) and the
 * street's width: 200 px to the left when there is room, else 200 px to the right (onStuck turned it
 * round), else the longer side if it is `minRun` or more; null keeps it standing.
 */
export function paceRange({ x, floorLeft = -Infinity, floorRight = Infinity, worldW = Infinity }, pace = GRODDLE_PACE) {
  if (!Number.isFinite(x)) return null;
  const lo = Math.max(pace.edge, floorLeft + pace.floorInset);
  const hi = Math.min(worldW - pace.edge, floorRight - pace.floorInset);
  // First leg left 200 px or to the floor's end, then 200 px back from there or to the other end.
  const a = Math.max(lo, x - pace.distance);
  const b = Math.min(hi, a + pace.distance);
  if (b - a >= pace.minRun && b >= x) return { left: a, right: b };
  // Standing past the floor's far end (it was placed on the inset): the longer side.
  const left = Math.max(0, x - lo);
  const right = Math.max(0, hi - x);
  const run = Math.floor(Math.min(pace.distance, Math.max(left, right)));
  if (run < pace.minRun) return null;
  return left >= right ? { left: x - run, right: x } : { left: x, right: x + run };
}

/** #848, #1034: how far its floor runs either side of x (walking it in 2 px steps, as followFloorY), up to `reach`. */
export function floorRun(platforms, x, y, reach = GRODDLE_PACE.distance + GRODDLE_PACE.floorInset + 20) {
  const ends = {};
  for (const sign of [-1, 1]) {
    let fy = walkSurfaceY(platforms, x, y, { up: 8, down: 8 });
    let at = x;
    if (fy == null) return { left: x, right: x };
    for (let d = 2; d <= reach; d += 2) {
      const ny = walkSurfaceY(platforms, x + sign * d, fy, { up: 8, down: 8 });
      if (ny == null) break;
      fy = ny;
      at = x + sign * d;
    }
    ends[sign < 0 ? 'left' : 'right'] = at;
  }
  return ends;
}

/** A street's offset into the clock, so the spirits of neighbouring streets are not in step. */
export function pacePhase(tsid, periodMs) {
  const id = String(tsid || '');
  const key = id.startsWith('L') ? `G${id.slice(1)}` : id;
  return periodMs > 0 ? stableHash(`phase:${key}`) % periodMs : 0;
}

function paceTimes(range, speed, pace) {
  const moveMs = Math.max(1, Math.round(((range.right - range.left) / Math.max(1, speed)) * 1000));
  return { moveMs, waitMs: pace.waitMs, periodMs: 2 * (moveMs + pace.waitMs) };
}

/** A leg's length in ms. */
export function paceLegMs(range, speed, pace = GRODDLE_PACE) {
  return paceTimes(range, speed, pace).moveMs;
}

/**
 * What a stop shows `stopMs` after arriving: idle_hold, then the turn from its first frame, then its
 * last frame held (clipMs past the clip's length). Facing stays the way it came.
 */
export function stopClip(stopMs, pace = GRODDLE_PACE) {
  if (stopMs < pace.holdBeforeTurnMs) return { clip: 'idle', clipMs: stopMs };
  return { clip: 'turn', clipMs: stopMs - pace.holdBeforeTurnMs };
}

/**
 * Where the clock has the spirit at time `t` (ms): leaving the right end to the left at phase 0,
 * 10 s at the left end, back to the right, 10 s there. `dir` is the way it moves, and while stopped
 * the way it came: the stop is the turn clip, played once and held on its last frame (turn is not
 * one of the SWF's loopers, street_spirit_groddle.as; the state stays 'turn' with the arrival dir
 * until startMoving), whose last frame already faces the way it will go. The flip comes with the
 * next idle_move.
 */
export function paceClock(t, range, speed, { phase = 0, pace = GRODDLE_PACE } = {}) {
  const { moveMs, waitMs, periodMs } = paceTimes(range, speed, pace);
  const u = (((t + phase) % periodMs) + periodMs) % periodMs;
  const span = range.right - range.left;
  if (u < moveMs) return { moving: true, x: range.right - (span * u) / moveMs, dir: 'left', end: '', stopMs: 0, legMs: u };
  if (u < moveMs + waitMs) {
    const stopMs = u - moveMs;
    return { moving: false, x: range.left, dir: 'left', end: 'left', stopMs };
  }
  if (u < 2 * moveMs + waitMs) return { moving: true, x: range.left + (span * (u - moveMs - waitMs)) / moveMs, dir: 'right', end: '', stopMs: 0, legMs: u - moveMs - waitMs };
  const stopMs = u - 2 * moveMs - waitMs;
  return { moving: false, x: range.right, dir: 'right', end: 'right', stopMs };
}

/** The first time at or after `t` the clock moves the spirit off `end` ('left' or 'right'). */
export function paceDeparture(t, end, range, speed, { phase = 0, pace = GRODDLE_PACE } = {}) {
  const { moveMs, waitMs, periodMs } = paceTimes(range, speed, pace);
  const start = end === 'left' ? moveMs + waitMs : 0;
  const u = (((t + phase) % periodMs) + periodMs) % periodMs;
  return t + ((((start - u) % periodMs) + periodMs) % periodMs);
}

/**
 * The spirit's pace as this page keeps it. Its clock is the shared one; `held` (a player trading,
 * talking, in its menu, or it crying) stops it where it is in idle_hold. Let go, it waits resumeMs
 * (onWaitEnd), glides on to the end it was heading for, turns, and waits there for the clock's next
 * departure from that end, so it is back in step with every other player's.
 */
export function createPacer({ range, speed, phase = 0, pace = GRODDLE_PACE }) {
  return { range, speed, phase, pace, mode: 'clock', x: range.right, dir: 'left', heading: 'left', at: 0, until: 0, turnAt: -Infinity };
}

/**
 * One step at time `now`. Returns { x, clip: 'move'|'turn'|'idle', dir, turnMs }: turnMs is how far
 * into the turn clip it is (for a turn seen part way through, as on arriving at the street; past its
 * length the clip rests on its last frame). A held spirit shows idle_hold the way it last faced
 * (stopMoving, npc_walkable 827-832).
 */
export function stepPacer(p, now, { held = false } = {}) {
  const opts = { phase: p.phase, pace: p.pace };
  const dt = Math.min(250, Math.max(0, now - (p.at || now)));
  p.at = now;
  if (held && p.mode !== 'hold') {
    if (p.mode === 'clock') {
      const c = paceClock(now, p.range, p.speed, opts);
      p.x = c.x;
      p.dir = c.dir;
      p.heading = c.moving ? c.dir : c.end === 'left' ? 'right' : 'left';
    }
    p.mode = 'hold';
  }
  if (p.mode === 'hold') {
    if (held) return { x: p.x, clip: 'idle', dir: p.dir, turnMs: 0 };
    p.mode = 'resume';
    p.until = now + p.pace.resumeMs;
  }
  if (p.mode === 'resume') {
    if (now < p.until) return { x: p.x, clip: 'idle', dir: p.dir, turnMs: 0 };
    p.mode = 'walk';
  }
  if (p.mode === 'walk') {
    const goal = p.heading === 'left' ? p.range.left : p.range.right;
    const stepPx = (p.speed * dt) / 1000;
    p.dir = p.heading;
    if (Math.abs(goal - p.x) > stepPx) {
      p.x += Math.sign(goal - p.x) * stepPx;
      return { x: p.x, clip: 'move', dir: p.dir, turnMs: 0 };
    }
    p.x = goal;
    p.mode = 'wait';
    p.turnAt = now;
    p.until = paceDeparture(now + p.pace.holdBeforeTurnMs + SPIRIT_TURN_MS, p.heading, p.range, p.speed, opts);
    p.heading = p.heading === 'left' ? 'right' : 'left';
  }
  if (p.mode === 'wait') {
    if (now < p.until) {
      const st = stopClip(now - p.turnAt, p.pace);
      return { x: p.x, clip: st.clip, dir: p.dir, turnMs: st.clip === 'turn' ? st.clipMs : 0, clipMs: st.clipMs };
    }
    p.mode = 'clock';
  }
  const c = paceClock(now, p.range, p.speed, opts);
  p.x = c.x;
  p.dir = c.dir;
  if (c.moving) return { x: c.x, clip: 'move', dir: c.dir, turnMs: 0, clipMs: c.legMs };
  const st = stopClip(c.stopMs, p.pace);
  return { x: c.x, clip: st.clip, dir: c.dir, turnMs: st.clip === 'turn' ? st.clipMs : 0, clipMs: st.clipMs };
}
