/**
 * Carry That Weight (quests/help_juju_bandits.js, help_juju_bandits_2.js) in
 * the Juju Hideout, plus the dig sites out on the Kajuu streets.
 *
 * Source:
 *  - onAccepted builds the hint table (four hubs x five streets), picks the
 *    clue hub from where you stand (86 Baqala, 91 Zhambu, 95 Xalanga, else
 *    90 Choru) and one of its streets, then questInstanceLocation(pc,
 *    'juju_camp', -839, -98, 5 * 60). Part II's onStarted is the same call.
 *  - items/npc_juju_grandma.js: a 200 x 200 collision box. First bump runs
 *    explain_task (six beats) and then giveItems: a Juju Trowel, the first
 *    Secret Juju Hint (read at once) and the instance exit prompt "All done
 *    here! Press OK when you're ready to leave." Later bumps: explain_again
 *    (gives the items) or already_started. With the Ancestral Paperweight she
 *    takes it and the trowel, sets return_weight and turns Part II in (its
 *    completion text, 1000 xp, 500 currants, 250 mood, the Paperweight back
 *    and 250 Paper), then the instance closes.
 *  - jujuBanditScene: a grandson (npc_juju_bandit, no bandana, the colour of
 *    the bandit who offered the quest) spawns at -1050, walks to -2304 at the
 *    instance walk speed 150, waits until you are left of -2000, then says one
 *    of eight lines; Grandma answers (angry for lines 0, 1, 4, 5) and the kid
 *    shrinks away. The first visit always plays line 7 with no answer; the
 *    scene repeats every 5-10 s. Bumping Grandma after the first scene sends
 *    the kid off; it restarts 5 s after her conversation ends.
 *  - Leaving the camp before the first hint fails the quest (onExitLocation);
 *    after it the quest stays active and the hunt goes on outside.
 *  - The hunt (world hooks below): entering a clue street's `juju_dig` box
 *    says "Seems like this might be a good place to dig…" and arms digging
 *    within the box +-100 px. The trowel's dig verb ("There's nothing to dig
 *    up here." otherwise) removes the hint, adds solve_clue, and hands over
 *    the next hint from a hub not used yet (read 1.5 s later) or, after the
 *    third, the Ancestral Paperweight. onComplete_custom offers Part II at
 *    once. The Paperweight's celebrate verb costs 2 mood, once.
 *
 * The camp: its street file (LNVDIG7F7DO2CM5) was never released, but players took its whole picture (3000 x 1000,
 * mackenzie's, three of them: empty, with Grandma and with a player; reference only). The room is built in the
 * picture's own px, every one of Tiny Speck's pieces where the picture has it (juju-hideout-art.js,
 * js/measured-room.js): three teepees, Grandma's chair among the stacks of paper, the campfire, two mounds, the mud
 * hollow and the rocky butte on the right, under a violet sky. The picture is l -3000, r 0, t -1000, b 0: players in
 * two of them stand at the source spawn (-839) and by the mound, which gives the walk line, and Grandma sits where
 * that picture has her.
 *
 * Lost: the overworld npc_juju_bandit who offered the quest (catalog.js offers it in the four Kajuu hubs). Ours: the
 * walk line between the places players stand on, and what stands before the players (the near mounds and scrub). The
 * twenty clue streets are the archived streets with their `juju_dig` boxes.
 */

import { anchorBottomCentre } from '../sprite-feet.js?v=236c05d2';
import { onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { loseMood } from '../metabolics.js?v=48f784bf';
import { JUJU_CAMP_FILES } from '../juju-camp-art.js?v=4aa81c05';
import { roomMemoryKey } from '../quest-instance.js?v=f80656d6';
import { copyTags, setCopyTag } from '../tools.js?v=4c56dd02';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { colourFilter } from '../street-render.js?v=e61b590c';
import { LAYOUT as CAMP_ART } from './juju-hideout-art.js?v=a7b1c5ae';

const Q1 = 'help_juju_bandits';
const Q2 = 'help_juju_bandits_2';
const ROOM_ID = 'juju_camp';
const ART = 'assets/sprites/quest-rooms/juju_camp/';
/** save.memory key shared by the room (ctx.memory('hunt')) and the world hooks. */
export const HUNT_KEY = roomMemoryKey(ROOM_ID, 'hunt');

/* ------------------------------------------------------------------ */
/* Source data                                                         */
/* ------------------------------------------------------------------ */

/** buildHintTable(), verbatim. */
export const HINTS = Object.freeze({
  baqala: {
    dust_path: { title: 'Hidden in Baqala', text: 'Dead-end on a trail of dust. Behind the big tree.' },
    empty_via: { title: 'Hidden in Baqala', text: 'At the northwest end of nothing.' },
    stake_claim: { title: 'Hidden in Baqala', text: 'Stake your claim in the southeast, and put down roots.' },
    plains_rte: { title: 'Hidden in Baqala', text: 'Not the fanciest route in the southwest. Behind the tall grass.' },
    parsins_trail: { title: 'Hidden in Baqala', text: 'On your way to Kajuu? Look to your left.' },
  },
  zhambu: {
    rubes_way: { title: 'Hidden in Zhambu', text: 'Looking for a good trade in the southeast? Stop for paper first.' },
    yokel_yarn: { title: 'Hidden in Zhambu', text: "The northeastern bumpkin's tale ended on a small mound." },
    loutish_ln: { title: 'Hidden in Zhambu', text: 'A brute on the way to Xalanga hid something near the street sign.' },
    cornfed_crt: { title: 'Hidden in Zhambu', text: 'If you’re well-fed in the northwest, rest under the tallest tree.' },
    boor_bane: { title: 'Hidden in Zhambu', text: 'On a small mound to the southwest, find the secret to banishing rude guests.' },
  },
  xalanga: {
    hazy_gate: { title: 'Hidden in Xalanga', text: 'Under the eaves of touching trees, you can barely see Choru from here.' },
    fervor_tack: { title: 'Hidden in Xalanga', text: 'Where fiery fervor breaks into deadpan doldrums.' },
    ramble_way: { title: 'Hidden in Xalanga', text: 'The story of the northwestern tree and its rocky friend rambled without conclusion.' },
    distant_drag: { title: 'Hidden in Xalanga', text: 'You can’t drag yourself much further northeast than this. Rest between trees on a tall hill.' },
    languid_line: { title: 'Hidden in Xalanga', text: 'Enervated in the west? Rest near a paper tree.' },
  },
  choru: {
    tumble_rd: { title: 'Hidden in Choru', text: 'Before tumbling into Besara, check behind the sign.' },
    chester_way: { title: 'Hidden in Choru', text: 'A yesterday rhyme. Look on top of this ladder in the southeast.' },
    naif_lane: { title: 'Hidden in Choru', text: 'Naive about alternate spellings? Check this western signpost.' },
    rooks_way: { title: 'Hidden in Choru', text: 'An enemy of imagination rises from behind a tree in the west.' },
    putter_track: { title: 'Hidden in Choru', text: 'If you try golfing in the northeast, avoid this dirt trap.' },
  },
});

/** quests/help_juju_bandits.js `locations` prod_tsid (imported as G<rest>.json). */
export const LOCATION_TSIDS = Object.freeze({
  dust_path: 'LA5P9MNTJK42IJS',
  empty_via: 'LA5BVMNOTH42T8L',
  stake_claim: 'LA515GCSSC42QGF',
  plains_rte: 'LA5N5E10CM42HJ4',
  parsins_trail: 'LA51450HIC42Q4I',
  rubes_way: 'LA5135VC0J52RGQ',
  yokel_yarn: 'LA513OVR0J52BMT',
  loutish_ln: 'LA513A7M0J521F2',
  cornfed_crt: 'LA5137QE0J52UB8',
  boor_bane: 'LA5132LA0J526JJ',
  hazy_gate: 'LIFF949JBO728GK',
  fervor_tack: 'LIFF8EOJAO72U8U',
  ramble_way: 'LIFF8OI1BO72KC1',
  distant_drag: 'LIFF7T7N9O72TP2',
  languid_line: 'LIFF86N5AO72UVT',
  tumble_rd: 'LIFMNSVS7952M4T',
  chester_way: 'LIFNNHRBJG52QS0',
  naif_lane: 'LIFNL5554G52MHJ',
  rooks_way: 'LIFD6TMU2952RMJ',
  putter_track: 'LIFMR8JU7952PH5',
});

/** onAccepted's switch on pc.location.hubid (default Choru). */
export const HUB_BY_ID = Object.freeze({ 86: 'baqala', 91: 'zhambu', 95: 'xalanga', 90: 'choru' });
export const HUBS = Object.freeze(Object.keys(HINTS));
export const CLUES = 3; // r357 solve_clue num 3
export const DIG_MARGIN = 100; // callback_juju_dig: box +-100 px
export const OPEN_HINT_MS = 1500; // doDig: apiSetTimer('openHint', 1500)
/**
 * source: quests/help_juju_bandits.js onAccepted 367 (and _2 onStarted 88): questInstanceLocation(..., 'juju_camp', -839, -98, 5 * 60). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;

export const TEXT = Object.freeze({
  digHere: 'Seems like this might be a good place to dig…',
  dug: 'You dug around in the dirt.',
  anotherHint: 'You found another Secret Juju Hint!',
  cantDig: "There's nothing to dig up here.",
  noReason: 'You have no reason to go around digging in the dirt.',
  digTip: "Something's buried here. Get digging!",
  exitPrompt: "All done here! Press OK when you're ready to leave.",
  celebrate: 'In the middle of the celebrations, you break down.',
  celebrated: 'On second thought, maybe you should just get this back to the Jujus.',
  celebrateTip: 'Celebrate the peerless craftsmanship of this relic',
  noteReason: "You can't write on this.",
});

/** npc_juju_grandma.js conversations. */
export const GRANDMA = Object.freeze({
  explain_task: [
    { text: "Oh, it's you, er… what's-yer-name. Smelly, was it?", response: "So you're the one after my stuff!" },
    { text: 'It’s a lawless land, this, wild and lawless, and the good Giants help them what help themselves. I won’t apologize for going after your paper.', response: 'Fair enough.' },
    { text: 'We’ve brought you here to propose a mutually beneficial agreement between you and the Juju Bandits. See, something of ours has gone missing, and we need it back.', response: "I'm listening…" },
    { text: 'I tasked my grandsons with hiding our most precious heirloom, the Ancestral Paperweight. Only now they can’t remember where they buried it. They wrote clues to its location, but I can’t for the life of me figure them out.', response: 'So you want me to…?' },
    { text: "Follow the clues. Find the Paperweight. Simple. You’re going to need a trowel for digging, and a clear head for puzzling out clues. It'll be well-hidden, so you'll need to decipher the clues. There'll be nothing so conspicuous as a pile of fresh dirt to look for.", response: 'What do I get out of it?' },
    { text: 'You’ll be richly rewarded, I promise. I’ll tell my boys not to mess with you while you’re out, but really I wouldn’t count on them. Here’s your first clue, and a Juju Trowel for digging in the savanna soil.', response: 'OK.' },
  ],
  explain_again: [{ text: "Are you ready now? You'll need to search the savanna, puzzle out the clues and find the artifact.", response: 'OK' }],
  already_started: [{ text: "Go on. You've got work to do.", response: 'OK' }],
});

/** onCreate kid_convos / grandma_convos; scene state 4 turns angry for these. */
export const KID_LINES = Object.freeze([
  'Grandma, I’ve returned with three whole sheets of paper!',
  'Grandma, I managed to nab this Focusing Orb from an unsuspecting sap.',
  'Grandma, I chased someone around like you said, but they were too fast for me',
  'Grandma, I can’t catch anyone. Why do I have to walk around so slowly?',
  'Grandma, I found this Grilled Cheese Sandwich, and it’s the expensive kind!',
  'Grandma, I brought more paper, but don’t we have enough yet?',
  'Grandma, I nabbed this Walloping Big Diamond.',
  "Grandma, I brought that crafty Glitch who's so good at dodging us!",
]);
export const GRANDMA_LINES = Object.freeze([
  'Three sheets? Your grandfather used to return loaded down with paper, his back bent under the weight of it.',
  'What good are shiny trinkets when you want to write something down? No, paper is the thing, sonny, and lots of it!',
  'Did you remember to threaten them? Why, your grandfather could freeze even the bravest Glitch in their boots with a well-placed threat.',
  'Slow and steady wins the race, as your grandfather always said.',
  'A cheese sandwich? So grandma’s paper soup isn’t good enough for you anymore, you ingrate?',
  'Paper was good enough for your grandfather, and his father before him, so it’s good enough for you. Fewer questions, more paper!',
  'Walloping Big Diamond, you say? Well, maybe we can trade it for some paper.',
  "What? That's not… Can't you kids do anything right?",
]);
export const ANGRY_LINES = Object.freeze([0, 1, 4, 5]);
export const FIRST_LINE = 7;

/** Scene timings (ms) and spots (source x). */
export const SCENE = Object.freeze({
  kidSpawnX: -1050,
  kidStopX: -2304,
  pcTriggerX: -2000,
  walkSpeed: 150, // onContainerChanged: instance npc_walk_speed
  enterMs: 500,
  enterWithWeightMs: 3000,
  spawnToWalkMs: 1000,
  walkMs: 8500,
  waitPcMs: 1000,
  kidLineMs: 4000,
  grandmaLineMs: 6000,
  afterAnswerMs: 4500,
  repeatMinMs: 5000,
  repeatMaxMs: 10000,
  restartMs: 5000,
  escapeMs: 1500,
  giveItemsMs: 250,
});
export const GRANDMA_HIT = Object.freeze({ w: 200, h: 200 }); // apiSetHitBox(200, 200)

/** Pack items (ROOM_ITEMS entries; also passed to give() so they read right before the catalog has them). */
export const ITEMS = Object.freeze({
  juju_trowel: {
    label: 'Juju Trowel',
    namePlural: 'Juju Trowels',
    desc: 'A rustic trowel fashioned by Juju Bandits for delicate digging in the dense savanna dirt.',
    stackMax: 1,
    baseCost: 0,
    sellable: false,
    donatable: false,
    tags: ['no_rube', 'no_trade', 'no_auction', 'no_vendor', 'no_donate', 'no_discovery_dialog', 'quest-item'],
  },
  note_hint: {
    label: 'Secret Juju Hint',
    namePlural: 'Secret Juju Hints',
    desc: 'If you can decipher this clue, it might lead you somewhere interesting.',
    stackMax: 1,
    baseCost: 0,
    sellable: false,
    donatable: false,
    tags: ['no_rube', 'no_trade', 'no_auction', 'no_vendor', 'no_donate', 'no_discovery_dialog', 'quest-item', 'bureaucracy'],
  },
  juju_paperweight: {
    label: 'Ancestral Paperweight',
    namePlural: 'Ancestral Paperweight',
    desc: 'An ancient decorative weight of uncanny beauty and density, this relic is used by the Juju Bandits to secure the bounty of their traditional paper hunts.',
    stackMax: 1,
    baseCost: 0,
    sellable: false,
    donatable: false,
    tags: ['no_rube', 'no_trade', 'no_auction', 'no_vendor', 'no_donate', 'quest-item'],
  },
});

/* ------------------------------------------------------------------ */
/* Hunt rules (pure)                                                   */
/* ------------------------------------------------------------------ */

const pickKey = (obj, rng = Math.random) => {
  const keys = Object.keys(obj);
  return keys[Math.floor(rng() * keys.length) % keys.length];
};

/** onAccepted: the clue hub from the hub you stand in. */
export function hubForStart(hubId) {
  return HUB_BY_ID[String(hubId || '')] || 'choru';
}

/** A fresh hunt (buildHintTable + onAccepted + setUpHintText). */
export function newHunt(hubId, rng = Math.random) {
  const hub = hubForStart(hubId);
  const location = pickKey(HINTS[hub], rng);
  const colors = ['red', 'green', 'yellow']; // npc_juju_bandit onCreate variants
  return {
    hub,
    location,
    used: [hub],
    hint: 0,
    color: colors[Math.floor(rng() * colors.length) % colors.length],
    celebrated: false,
  };
}

/** chooseNextHint + setUpHintText: a street in a hub not used yet. */
export function nextClue(hunt, rng = Math.random) {
  const left = HUBS.filter((h) => !hunt.used.includes(h));
  if (!left.length) return false;
  const hub = left[Math.floor(rng() * left.length) % left.length];
  hunt.hub = hub;
  hunt.location = pickKey(HINTS[hub], rng);
  hunt.used.push(hub);
  return true;
}

export function clueFor(hunt) {
  return HINTS[hunt?.hub]?.[hunt?.location] || null;
}

/**
 * #1266: the words a Secret Juju Hint carries. giveHint (help_juju_bandits.js 297-301) wrote the
 * clue's title and contents onto the note as it was made, and Read showed the note's own words
 * (note_hint.js readNote 214-231); the spot moved only after a dig (doDig 277-281, chooseNextHint).
 * Here they ride on the hint's copy (js/tools.js copy tags, kind 'hint'), with the spot they lead to.
 */
export function hintWords(hunt) {
  const clue = clueFor(hunt);
  if (!clue) return null;
  return { title: clue.title, text: clue.text, hub: hunt.hub, location: hunt.location, hint: Math.max(1, Math.floor(Number(hunt.hint) || 1)) };
}

/** Words that name a clue there is (a hub's street with a hint). */
function heldClue(t) {
  return Boolean(t && typeof t === 'object' && typeof t.text === 'string' && t.text && HINTS[t.hub]?.[t.location]);
}

/** The words on the hint you hold, or null (none held, or one from before #1266 with none on it). */
export function heldHintWords(w) {
  const state = w.engine?.toolState;
  if (!state || !(w.count('note_hint') > 0)) return null;
  const tags = copyTags(state, 'note_hint');
  for (let i = tags.length - 1; i >= 0; i -= 1) if (heldClue(tags[i])) return tags[i];
  return null;
}

/** giveHint: write the hunt's clue onto the hint just given (the last copy). */
export function writeHint(w, hunt) {
  const state = w.engine?.toolState;
  const n = w.count('note_hint');
  const words = hintWords(hunt);
  if (!state || !(n > 0) || !words) return false;
  return setCopyTag(state, 'note_hint', n - 1, words);
}

/** The imported street id (G...) for a hint location. */
export function streetForLocation(location) {
  const t = LOCATION_TSIDS[location];
  return t ? `G${t.slice(1)}` : null;
}

const sameTsid = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/** Is this street the current clue's street? */
export function isClueStreet(hunt, tsid) {
  return Boolean(hunt && LOCATION_TSIDS[hunt.location] && sameTsid(LOCATION_TSIDS[hunt.location], tsid));
}

/** The street's `juju_dig` box (screen space, bottom-centre x, y, w, h). */
export function digBox(street) {
  return (street?.boxes || []).find((b) => b.id === 'juju_dig') || null;
}

/** callback_juju_dig: the dig range once you have walked into the box. */
export function digRange(box) {
  if (!box) return null;
  return { left: box.x - box.w / 2 - DIG_MARGIN, right: box.x + box.w / 2 + DIG_MARGIN };
}

/**
 * Inside the box. Imported boxes are bottom-centre, but several dig boxes sit
 * a few px above their floor (Dust Path 1A: box 900, floor 907; Tumble Rd 5:
 * 650 over 657-675), as a centred source hit box would; accept the lower half
 * too so every clue street arms.
 */
export function inDigBox(box, x, y) {
  return Boolean(box) && Math.abs(x - box.x) <= box.w / 2 && y <= box.y + box.h / 2 && y >= box.y - box.h;
}

/** canDig: armed on this street, inside the range, no Paperweight yet. */
export function canDig({ armed, x, hasPaperweight }) {
  if (hasPaperweight || !armed) return false;
  return x > armed.left && x < armed.right;
}

/** doDig's branch: 'next' (another hint) or 'paperweight' (the third clue). */
export function digOutcome(hint) {
  return hint <= CLUES - 1 ? 'next' : 'paperweight';
}

/* ------------------------------------------------------------------ */
/* Camp geometry                                                       */
/* ------------------------------------------------------------------ */

export const BOUNDS = Object.freeze({ l: -3000, r: 0, t: -1000, b: 0 });
const W = BOUNDS.r - BOUNDS.l;
const H = BOUNDS.b - BOUNDS.t;
export const sx = (x) => x - BOUNDS.l;
export const sy = (y) => y - BOUNDS.t;
export const SPAWN = Object.freeze({ x: -839, y: -98 });
/** The walk line, source px: the picture's players have their feet at -80 by the mound and -89 at the spawn. */
export const WALK = Object.freeze([[-3000, -80], [-2307, -80], [-852, -89], [0, -89]]);
/** The floor under source x. */
export function floorAt(x) {
  const k = Math.max(1, WALK.findIndex(([wx]) => x <= wx));
  const [[x1, y1], [x2, y2]] = [WALK[k - 1], WALK[k]];
  return y1 + ((Math.max(BOUNDS.l, x) - x1) / (x2 - x1)) * (y2 - y1);
}
/** Grandma in her chair, a little behind the walk line (the picture with her in it): her frame's anchor and foot. */
export const GRANDMA_X = -2563;
export const GRANDMA_Y = -120;
/** Her chair: its middle, foot, width and height in the picture. */
export const CHAIR = Object.freeze({ x: 436.4, y: 893.7, w: 160.6, h: 207.8 });

export function campPlatforms(kit) {
  return WALK.slice(1).map(([x2, y2], i) => kit.plat(sx(WALK[i][0]), sy(WALK[i][1]), sx(x2), sy(y2), 'invisible', { id: `jc_floor_${i}` }));
}

/* ------------------------------------------------------------------ */
/* Sprites                                                             */
/* ------------------------------------------------------------------ */

const GRANDMA_SHEETS = { idle: [7, 11, 72], talk: [7, 10, 67], angry: [7, 19, 126] };
const KID_SHEETS = { spawn: [4, 6, 23], walk: [4, 4, 16], walk_end: [4, 4, 16], shrink: [4, 6, 21] };

/** An AnimatedSprite that swaps between recovered sheets by state name. */
function npcView(ctx, urlFor, sheets, opts) {
  const { PIXI, kit } = ctx;
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  spr.anchor.set(opts.ax, opts.ay);
  spr.animationSpeed = 0.5; // 30 fps
  const cache = {};
  spr.setState = (name, { loop = true, hold = false } = {}) => {
    const [cols, rows, count] = sheets[name];
    const sheet = (cache[name] ||= kit.sheetFrames(PIXI, urlFor(name), cols, rows, count));
    spr.state = name;
    const apply = () => {
      if (spr.destroyed || spr.state !== name || !sheet.frames.length) return;
      spr.textures = sheet.frames;
      spr.loop = loop;
      if (hold) spr.gotoAndStop(sheet.frames.length - 1);
      else spr.gotoAndPlay(0);
    };
    if (sheet.frames.length) apply();
    else onLoaded(sheet.base, () => setTimeout(apply, 0));
  };
  return spr;
}

/** An invisible hit/label proxy so bubbles sit on the body, not the 254 px frame. */
function proxy(ctx, w, h) {
  const { PIXI } = ctx;
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.rect(-w / 2, -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
  c.addChild(g);
  return c;
}

/* ------------------------------------------------------------------ */
/* Grandma and the kid                                                 */
/* ------------------------------------------------------------------ */

const hunt = (ctx) => ctx.memory('hunt');
const busy = (ctx) => Boolean(ctx.dialogOpen() || ctx.cardOpen() || ctx.engine.questDialogueOpen?.() || ctx.engine.acting?.() || noteOpen());
let noteMod = null;
const noteOpen = () => Boolean(noteMod?.noteViewOpen?.());

/** readNote: the hint's own words ({ title, text }). */
async function openHint(engineLike, clue) {
  if (!clue || typeof document === 'undefined') return;
  noteMod ||= await import('../note-view.js?v=8406cba4');
  noteMod.openNoteView({ kicker: 'Secret Juju Hint', title: clue.title, body: clue.text, reason: TEXT.noteReason });
  engineLike.setData?.('jujuNote', clue.title);
}

function schedule(ctx, state, ms) {
  ctx.data.scene = { state, at: Date.now() + ms };
}

function grandmaState(ctx, name) {
  ctx.data.grandma?.setState(name);
  ctx.data.grandmaMood = name;
}

function spawnKid(ctx) {
  const color = hunt(ctx).color || 'red';
  const view = npcView(ctx, (s) => `${ART}bandit_${color}_${s}.webp`, KID_SHEETS, { ax: 148 / 240, ay: 185 / 254 });
  view.x = sx(SCENE.kidSpawnX);
  view.y = sy(floorAt(SCENE.kidSpawnX));
  view.scale.x = -1; // dir = 'left'
  ctx.add(view, 31);
  view.setState('spawn', { loop: false });
  const hit = proxy(ctx, 56, 80);
  hit.x = view.x;
  hit.y = view.y;
  const target = ctx.register({ classId: 'npc_juju_bandit', label: 'Juju Bandit', subtitle: 'The scourge of the Baqala', /* G318: items/npc_juju_bandit.js 8 */ sprite: hit });
  ctx.sound('JUJU_BANDIT_SPAWN', { volume: 0.5 });
  ctx.data.kid = { view, hit, target, x: view.x, walkTo: null };
}

function kidSay(ctx, text, ms) {
  const kid = ctx.data.kid;
  if (kid) ctx.say(kid.target, text, ms);
  ctx.data.lastKidLine = text;
}

/** escape(): shrink, then gone after 1.5 s. */
function kidEscape(ctx) {
  const kid = ctx.data.kid;
  if (!kid) return;
  ctx.data.kid = null;
  kid.walkTo = null;
  kid.view.setState('shrink', { loop: false });
  ctx.sound('JUJU_BANDIT_SHRINK', { volume: 0.5 });
  try { ctx.unregister(kid.target); } catch { /* gone */ }
  setTimeout(() => {
    for (const obj of [kid.view, kid.hit]) {
      if (obj && !obj.destroyed) {
        obj.parent?.removeChild(obj);
        obj.destroy({ children: true });
      }
    }
  }, SCENE.escapeMs);
}

/** jujuBanditScene(state). */
function sceneStep(ctx, state) {
  ctx.data.scene = null;
  const p = ctx.player;
  switch (state) {
    case 0:
      if (ctx.data.kid) return schedule(ctx, 0, 1000);
      spawnKid(ctx);
      return schedule(ctx, 1, SCENE.spawnToWalkMs);
    case 1: {
      const kid = ctx.data.kid;
      if (!kid) return undefined;
      kid.walkTo = sx(SCENE.kidStopX);
      kid.view.setState('walk');
      return schedule(ctx, 2, SCENE.walkMs);
    }
    case 2:
      if (!p || p.x > sx(SCENE.pcTriggerX)) return schedule(ctx, 2, SCENE.waitPcMs);
      if (ctx.data.doneFirstConvo) {
        ctx.data.convo = Math.floor(Math.random() * 7); // randInt(0, 6)
        kidSay(ctx, KID_LINES[ctx.data.convo], SCENE.kidLineMs);
        return schedule(ctx, 3, SCENE.kidLineMs);
      }
      ctx.data.convo = FIRST_LINE;
      kidSay(ctx, KID_LINES[FIRST_LINE], SCENE.kidLineMs);
      return schedule(ctx, 5, SCENE.kidLineMs);
    case 3:
      grandmaState(ctx, 'talk');
      ctx.say(ctx.data.grandmaTarget, GRANDMA_LINES[ctx.data.convo], SCENE.grandmaLineMs);
      ctx.data.lastGrandmaLine = GRANDMA_LINES[ctx.data.convo];
      return schedule(ctx, 4, SCENE.grandmaLineMs);
    case 4:
      grandmaState(ctx, ANGRY_LINES.includes(ctx.data.convo) ? 'angry' : 'idle');
      ctx.data.kid?.view.setState('walk_end', { loop: false, hold: true }); // idle2
      return schedule(ctx, 5, SCENE.afterAnswerMs);
    case 5:
      if (!ctx.data.talking) {
        grandmaState(ctx, 'idle');
        schedule(ctx, 0, SCENE.repeatMinMs + Math.random() * (SCENE.repeatMaxMs - SCENE.repeatMinMs));
      }
      kidEscape(ctx);
      ctx.data.doneFirstConvo = true;
      ctx.data.scenes = (ctx.data.scenes || 0) + 1;
      return undefined;
    default:
      return undefined;
  }
}

function stepKid(ctx, dtMs) {
  const kid = ctx.data.kid;
  if (!kid || kid.walkTo == null) return;
  const step = (SCENE.walkSpeed * dtMs) / 1000;
  const dx = kid.walkTo - kid.x;
  if (Math.abs(dx) <= step) {
    kid.x = kid.walkTo;
    kid.walkTo = null;
    kid.view.setState('walk_end', { loop: false });
  } else kid.x += Math.sign(dx) * step;
  kid.view.x = kid.x;
  kid.hit.x = kid.x;
  kid.view.y = sy(floorAt(kid.x + BOUNDS.l));
  kid.hit.y = kid.view.y;
}

/** giveItems: trowel, first hint (read now), exit prompt, scene in 5 s. */
async function giveItems(ctx) {
  if (ctx.data.givenItems) return;
  const h = hunt(ctx);
  ctx.give('juju_trowel', 1, ITEMS.juju_trowel);
  ctx.give('note_hint', 1, ITEMS.note_hint);
  h.hint = 1;
  writeHint(ctx, h);
  ctx.data.givenItems = true;
  ctx.engine.save?.();
  ctx.solve(); // the quest now survives leaving (onExitLocation checks current_hint)
  grandmaState(ctx, 'idle');
  schedule(ctx, 0, SCENE.restartMs);
  // npc_juju_grandma.js giveItems 194-195: q.openHint(), then q.offerCampExit() at once.
  await openHint(ctx, heldHintWords(ctx) || hintWords(h));
  offerCampExit(ctx);
}

/**
 * offerCampExit (help_juju_bandits.js 324-337): instances_cancel_exit_prompt('juju_camp'), then a
 * prompts_add with icon_buttons, no timeout and the one choice OK ('yes'): the bottom-right prompt
 * stack, as "Are you stuck?" is (one choice, so a plain OK button: PromptView.as 253). Its callback
 * is instances_exit_via_prompt, so OK leaves at once like Yes, please; there is no "Not yet", the
 * prompt just stays until you press it or leave another way.
 */
export function offerCampExit(ctx) {
  ctx.cancelStuckPrompt?.();
  if (!ctx.run) return;
  ctx.data.campExitAsked = true;
  ctx.prompt({ text: TEXT.exitPrompt, iconButtons: true, choices: [{ label: 'OK', value: 'yes' }], tag: 'camp_exit' })
    .then((answer) => { if (answer === 'yes' && ctx.run) ctx.leave({ transition: ctx.fx() }); });
}

/** Part II: onPlayerCollision with the Paperweight. */
async function returnWeight(ctx) {
  if (ctx.data.returned) return;
  ctx.data.returned = true;
  ctx.take('juju_paperweight', 1);
  ctx.take('juju_trowel', 1);
  ctx.progress('return_weight');
  ctx.solve();
  ctx.data.givingOutQuest = true;
  await ctx.turnIn();
  ctx.data.talking = false;
  // onComplete_custom: instances_left.
  if (ctx.run) ctx.leave({ transition: ctx.fx() });
}

/** onPlayerCollision (and Talk to). */
async function bumpGrandma(ctx) {
  if (ctx.data.talking) return;
  if (ctx.data.doneFirstConvo) {
    ctx.data.scene = null;
    kidEscape(ctx);
  }
  ctx.data.talking = true;
  ctx.data.bumps = (ctx.data.bumps || 0) + 1;
  try {
    if (ctx.questId === Q2 && (ctx.count('juju_paperweight') > 0 || ctx.data.givingOutQuest)) {
      await returnWeight(ctx);
      return;
    }
    const talk = (beats) => ctx.converse({ title: 'Juju Grandma', kicker: 'Juju Hideout', beats: beats.map((b) => ({ ...b })) });
    if (ctx.data.collided) {
      if (ctx.data.givenItems) {
        await talk(GRANDMA.already_started);
        grandmaState(ctx, 'idle');
        schedule(ctx, 0, SCENE.restartMs);
      } else {
        await talk(GRANDMA.explain_again);
        await ctx.wait(SCENE.giveItemsMs);
        ctx.data.talking = false;
        await giveItems(ctx);
      }
    } else {
      ctx.data.collided = true;
      await talk(GRANDMA.explain_task);
      await ctx.wait(SCENE.giveItemsMs);
      ctx.data.talking = false;
      await giveItems(ctx);
    }
  } finally {
    ctx.data.talking = false;
  }
}

function nearGrandma(ctx) {
  const p = ctx.player;
  if (!p) return false;
  const gx = sx(GRANDMA_X);
  const gy = sy(floorAt(GRANDMA_X));
  return Math.abs(p.x - gx) <= GRANDMA_HIT.w / 2 && p.y <= gy + 10 && p.y >= gy - GRANDMA_HIT.h;
}

/* ------------------------------------------------------------------ */
/* Scene art                                                           */
/* ------------------------------------------------------------------ */

/**
 * The hideout as the pictures have it. Every piece but one is the street renderer's; Grandma's chair is not among the
 * streets' pieces, so the room draws it (tools/room-art, from Tiny Speck's own alpine_landscape), in its layer's
 * colours, in front of the paper as in the picture. The campfire plays its loop (js/deco-anim-list.js).
 */
function buildCamp(ctx) {
  const { PIXI } = ctx;
  const view = measuredView(ctx.engine, CAMP_ART, { tsid: ROOM_ID, label: 'Juju Hideout' });
  const [chairFile] = JUJU_CAMP_FILES.juju_grandma_chair_01a_al1;
  const chair = new PIXI.Sprite(textureFromUrl(`${ART}${chairFile}`));
  anchorBottomCentre(chair, 'deco');
  chair.position.set(CHAIR.x, CHAIR.y);
  onLoaded(chair.texture, () => {
    if (chair.destroyed) return;
    chair.width = CHAIR.w;
    chair.height = CHAIR.h;
  });
  const dusk = colourFilter(PIXI, CAMP_COLOURS);
  if (dusk) chair.filters = [dusk];
  view.addChild(chair);
  return view;
}
/** The near layer's colours in the picture (a street file's filters). */
export const CAMP_COLOURS = Object.freeze({ brightness: -50, saturation: -20 });

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

export const room = {
  id: ROOM_ID,
  title: 'Juju Hideout',
  kicker: 'Secret Juju Bandit Hideout',
  icon: 'assets/sprites/icons/juju_paperweight.webp',
  theme: 'warm',
  hubName: 'Secret Juju Bandit Hideout',
  durationMs: 0,
  clientJump: true,
  /** Always the dusk of the players' picture, never the game's night over it (Austin 2026-12-30). */
  ownLight: true,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Leave the hideout? Grandma has not given you anything yet, so you would have to start over.',
  travelText: 'The Juju Bandits are watching the paths. Use Leave to go back.',
  doneLabel: 'Leave',

  start(ctx) {
    const h = ctx.memory('hunt');
    // onAccepted: a new hunt from where you stand; a hunt in progress carries on.
    if (ctx.questId === Q1 && (!h.hub || (h.hint > 0 && ctx.count('juju_trowel') === 0))) {
      Object.keys(h).forEach((k) => delete h[k]);
      Object.assign(h, newHunt(ctx.engine.street?.hubId));
    }
    if (!h.color) h.color = newHunt('').color;
  },

  build(ctx) {
    return {
      label: 'Juju Hideout',
      hubName: 'Secret Juju Bandit Hideout',
      width: W,
      height: H,
      background: buildCamp(ctx),
      platforms: campPlatforms(ctx.kit),
      spawn: { x: sx(SPAWN.x), y: sy(SPAWN.y) },
    };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    void PIXI;
    ctx.data.scene = null;
    ctx.data.kid = null;
    ctx.data.talking = false;
    ctx.data.wasNear = false;
    // Items already given on an earlier visit (a retry after a reload).
    ctx.data.givenItems = ctx.questId === Q1 && hunt(ctx).hint > 0 && ctx.count('juju_trowel') > 0;
    if (ctx.data.givenItems) {
      ctx.data.collided = true;
      ctx.solve();
    }
    const view = npcView(ctx, (s) => `${ART}grandma_${s}.webp`, GRANDMA_SHEETS, { ax: 0.38, ay: 1 });
    view.x = sx(GRANDMA_X);
    view.y = sy(GRANDMA_Y);
    ctx.add(view, 30);
    view.setState('idle');
    ctx.data.grandma = view;
    const hit = proxy(ctx, 110, 128);
    hit.x = view.x;
    hit.y = view.y;
    ctx.data.grandmaTarget = ctx.register({ classId: 'npc_juju_grandma', label: 'Juju Grandma', subtitle: 'The meanest and most mercenary of the Juju band', /* G318: items/npc_juju_grandma.js 8 */ sprite: hit });
    // onPlayerEnter.
    if (ctx.count('juju_paperweight') > 0) {
      ctx.data.doneFirstConvo = true;
      schedule(ctx, 0, SCENE.enterWithWeightMs);
    } else schedule(ctx, 0, SCENE.enterMs);
  },

  verbs(ctx, target) {
    if (target === ctx.data.grandmaTarget) {
      return [{ id: 'talk_to', label: 'Talk to', enabled: !ctx.data.talking, tooltip: 'Bump into her, or click' }];
    }
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target === ctx.data.grandmaTarget && verbId === 'talk_to') {
      bumpGrandma(ctx);
      return true;
    }
    return false;
  },

  tick(ctx, dtMs) {
    const now = Date.now();
    if (ctx.data.scene && now >= ctx.data.scene.at) sceneStep(ctx, ctx.data.scene.state);
    stepKid(ctx, Math.min(100, dtMs || 16));
    const near = nearGrandma(ctx);
    if (near && !ctx.data.wasNear && !ctx.data.talking && !busy(ctx)) bumpGrandma(ctx);
    ctx.data.wasNear = near;
  },

  objective(ctx) {
    const h = hunt(ctx);
    if (ctx.questId === Q2) {
      return { text: ctx.data.returned ? 'Nice doing business with you.' : 'Return the Ancestral Paperweight to Juju Grandma.', stats: [['paperweight', ctx.count('juju_paperweight') ? 'in pack' : 'returned']] };
    }
    const text = ctx.data.givenItems ? TEXT.exitPrompt : 'Find the Juju Grandma at the back of the camp.';
    return { text, stats: [['clues', `${Math.max(0, (h.hint || 0) - 1)}/${CLUES}`]] };
  },

  /**
   * A reload in the camp (the run lost with the page): kept, as leaving is, once Grandma has handed
   * over the first hint (help_juju_bandits.js onExitLocation 383-394 fails it only while
   * !current_hint). quest-instances-feature settleRetries asks this before taking the quest out.
   */
  keepsQuestOnReload(questId, memory) {
    return questId === Q1 && Number(memory?.[HUNT_KEY]?.hint) > 0;
  },

  onLeave(ctx, outcome) {
    const kid = ctx.data.kid;
    if (kid) kidEscape(ctx);
    ctx.data.scene = null;
    if (ctx.questId === Q1) {
      // onExitLocation: leaving before the first hint fails the quest.
      if (ctx.data.givenItems) return { keepQuest: true, leaveFlag: false, noTurnIn: true };
      return {};
    }
    return outcome === 'complete' ? { leaveFlag: false } : {};
  },

  publish(ctx) {
    const h = hunt(ctx);
    ctx.setData('jujuHub', h.hub || '');
    ctx.setData('jujuLocation', h.location || '');
    ctx.setData('jujuHint', String(h.hint || 0));
    ctx.setData('jujuGiven', ctx.data.givenItems ? '1' : '0');
    ctx.setData('jujuScene', ctx.data.scene ? String(ctx.data.scene.state) : '');
    ctx.setData('jujuScenes', String(ctx.data.scenes || 0));
    ctx.setData('jujuKid', ctx.data.kid ? `${Math.round(ctx.data.kid.x)}` : '');
    ctx.setData('jujuKidLine', ctx.data.lastKidLine || '');
    ctx.setData('jujuGrandma', ctx.data.grandmaMood || 'idle');
    ctx.setData('jujuBumps', String(ctx.data.bumps || 0));
    ctx.setData('jujuReturned', ctx.data.returned ? '1' : '0');
    ctx.setData('jujuCampExit', ctx.data.campExitAsked ? '1' : '0');
  },

  /**
   * QA. 'items': talk to Grandma (placing the avatar beside her) and leave
   * with the trowel. 'full': then dig all three clues on their streets and
   * return the Paperweight (Part II). 'scene': wait for the first kid scene.
   */
  /** G971: Grandma's talk, her note, out of the camp, then each clue dug to the Paperweight and the turn-in. */
  autoplaySteps(ctx, mode) {
    if (mode === 'qa' || mode === 'scene') return [mode];
    const out = ['grandma', 'note', 'camp-exit'];
    return mode === 'items' ? out : [...out, ...Array(CLUES).fill('dig'), 'turn-in'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    await ctx.wait(800);
    if (mode === 'qa' && typeof window !== 'undefined') {
      // Real-input QA (tests drive keys and clicks): only travel is scripted.
      const engine = ctx.engine;
      window.jujuQA = {
        go: (tsid, x, y) => engine.enter(tsid, { spawnX: x, spawnY: y, quiet: true, bypassFeatureGates: true, useTransition: false }),
        box: () => digBox(engine.street),
        street: () => engine.streetTsid,
      };
      ctx.step('qa', Boolean(window.jujuQA));
      return 'qa';
    }
    if (mode === 'scene') {
      ctx.place(sx(-2060), sy(floorAt(-2060)) - 10);
      for (let t = 0; t < 200 && !(ctx.data.scenes > 0); t++) await ctx.wait(100);
      ctx.step('scene', ctx.data.scenes > 0);
      return `scene:${ctx.data.scenes || 0}`;
    }
    const engine = ctx.engine;
    ctx.place(sx(GRANDMA_X) + 60, sy(floorAt(GRANDMA_X)) - 10);
    for (let t = 0; t < 40 && !ctx.dialogOpen(); t++) await ctx.wait(100);
    ctx.step('grandma', ctx.dialogOpen());
    for (let t = 0; t < 30 && ctx.dialogOpen(); t++) {
      ctx.advanceDialog();
      await ctx.wait(250);
    }
    for (let t = 0; t < 40 && !noteOpen(); t++) await ctx.wait(100);
    ctx.step('note', noteOpen());
    await ctx.wait(600);
    noteMod?.closeNoteView();
    // offerCampExit's OK, in the prompt stack.
    const campOk = () => [...document.querySelectorAll('.prompt-stack .game-prompt')]
      .find((el) => el.textContent.includes(TEXT.exitPrompt))?.querySelector('[data-prompt-choice]');
    for (let t = 0; t < 30 && !campOk(); t++) await ctx.wait(100);
    campOk()?.click();
    for (let t = 0; t < 30 && run?.status !== 'left'; t++) await ctx.wait(100);
    ctx.step('camp-exit', run?.status === 'left');
    if (mode === 'items') return 'items';
    for (let t = 0; t < 60 && engine.inScene?.(); t++) await ctx.wait(100);
    await ctx.wait(1500);
    const out = await huntAutoplay(engine, ctx.step);
    return out;
  },

  /* ---------------------------------------------------------------- */
  /* The hunt on ordinary streets                                     */
  /* ---------------------------------------------------------------- */

  world: {
    onStreetEnter(w, street) {
      lastWorld = w;
      // onEnterLocation / onExitLocation: a new street drops the armed range.
      w.data.juju = { tsid: street?.tsid || w.engine.streetTsid || '', armed: null, inside: false };
      liveHunt(w);
      publishHunt(w);
    },

    onTick(w) {
      lastWorld = w;
      const st = (w.data.juju ||= { tsid: w.engine.streetTsid, armed: null, inside: false });
      if (st.tsid !== w.engine.streetTsid) Object.assign(st, { tsid: w.engine.streetTsid, armed: null, inside: false });
      if (!w.questActive(Q1)) return;
      const h = w.questMemory(HUNT_KEY);
      const p = w.engine.player;
      if (!p || !h.hint || !isClueStreet(h, st.tsid)) return;
      const box = digBox(w.engine.street);
      const inside = inDigBox(box, p.x, p.y);
      // callback_juju_dig fires on entering the box.
      if (inside && !st.inside && w.count('juju_paperweight') === 0) {
        w.activity(TEXT.digHere);
        // #1947: remind players to use the Juju Trowel from their pack (there is no clickable ground pile).
        if (w.count('juju_trowel') === 0) {
          w.toast?.('Seems like a good place to dig, but you need your Juju Trowel in your pack.', 4200);
        } else {
          w.toast?.('Use your Juju Trowel from your pack to dig here.', 3800);
        }
        st.armed = digRange(box);
        publishHunt(w);
      }
      st.inside = inside;
    },

    packVerbs(w, cls) {
      if (cls === 'juju_trowel' || cls === 'note_hint') liveHunt(w);
      if (cls === 'juju_trowel') {
        const active = w.questActive(Q1);
        const ok = active && canDig({ armed: w.data.juju?.armed, x: w.engine.player?.x || 0, hasPaperweight: w.count('juju_paperweight') > 0 })
          && isClueStreet(w.questMemory(HUNT_KEY), w.engine.streetTsid);
        return [{ id: 'dig', label: 'Dig', primary: true, enabled: ok, reason: active ? TEXT.cantDig : TEXT.noReason, tooltip: TEXT.digTip }];
      }
      if (cls === 'note_hint') {
        const clue = heldHintWords(w) || clueFor(w.questMemory(HUNT_KEY));
        return [{ id: 'read', label: 'Read', primary: true, enabled: Boolean(clue), reason: 'It is blank :(', tooltip: 'What does it say?' }];
      }
      if (cls === 'juju_paperweight') {
        const done = celebratedCopy(w);
        return [{ id: 'celebrate', label: 'Celebrate', enabled: !done, reason: TEXT.celebrated, tooltip: TEXT.celebrateTip }];
      }
      return [];
    },

    runPackVerb(w, cls, verb) {
      if (cls === 'juju_trowel' && verb === 'dig') {
        doDig(w);
        return true;
      }
      if (cls === 'note_hint' && verb === 'read') {
        openHint(w, heldHintWords(w) || hintWords(w.questMemory(HUNT_KEY)));
        return true;
      }
      if (cls === 'juju_paperweight' && verb === 'celebrate') {
        celebrate(w);
        return true;
      }
      return false;
    },
  },
};

let lastWorld = null;

/**
 * #607: the hunt goes on outside and the hint you hold always reads. In the source the clue's
 * text lived on the Secret Juju Hint itself (giveHint: title, contents), and Part I had no way
 * back into the hideout (only Part II's onStarted went there), so a hint was never blank.
 * #1266: the hint you hold is never dealt again. Its words name its spot (hintWords), so a hunt
 * that lost its row or names another spot is set back to the note's; a hint from before #1266
 * with no words takes the hunt's clue now. Only a hint with no words and no hunt (G1120 stripped
 * its key) is dealt one: the same hint number (solve_clue + 1), a street in this hub's clue set
 * (onAccepted's pick), written onto it so it stays.
 */
export function liveHunt(w) {
  const h = w.questMemory(HUNT_KEY);
  if (!w.questActive(Q1) || !(w.count('note_hint') > 0) || w.count('juju_paperweight') > 0) return h;
  const held = heldHintWords(w);
  if (held) {
    if (h.hub === held.hub && h.location === held.location) return h;
    const { color, celebrated } = h;
    const used = Array.isArray(h.used) ? h.used.filter((x) => HUBS.includes(x)) : [];
    if (!used.includes(held.hub)) used.push(held.hub);
    const hint = Math.min(CLUES, Math.max(1, Math.floor(Number(held.hint) || Number(h.hint) || w.questProgress(Q1, 'solve_clue') + 1)));
    Object.assign(h, { hub: held.hub, location: held.location, used, hint, color: color || newHunt('').color, celebrated: Boolean(celebrated) });
    w.save?.();
    return h;
  }
  if (clueFor(h)) {
    if (writeHint(w, h)) w.save?.();
    return h;
  }
  const { color, celebrated } = h;
  const hint = Math.min(CLUES, Math.max(1, Math.floor(w.questProgress(Q1, 'solve_clue')) + 1));
  Object.assign(h, newHunt(w.engine.street?.hubId), { hint }, color ? { color } : {}, celebrated ? { celebrated } : {});
  writeHint(w, h);
  w.save?.();
  return h;
}

function publishHunt(w) {
  const h = w.questMemory(HUNT_KEY);
  w.setData('jujuHub', h.hub || '');
  w.setData('jujuLocation', h.location || '');
  w.setData('jujuStreet', streetForLocation(h.location) || '');
  w.setData('jujuHint', String(h.hint || 0));
  w.setData('jujuArmed', w.data.juju?.armed ? '1' : '0');
}

/** doDig. */
async function doDig(w) {
  if (w.count('juju_paperweight') > 0) return false;
  const h = w.questMemory(HUNT_KEY);
  w.activity(TEXT.dug);
  w.sound('SHOVEL', { volume: 0.5 });
  w.take('note_hint', 1);
  w.progressQuest(Q1, 'solve_clue', 1);
  if (w.data.juju) w.data.juju.armed = null;
  const outcome = digOutcome(h.hint);
  if (outcome === 'next') {
    nextClue(h);
    w.give('note_hint', 1, ITEMS.note_hint);
    h.hint += 1;
    writeHint(w, h);
    w.activity(TEXT.anotherHint);
    publishHunt(w);
    w.save();
    setTimeout(() => openHint(w, heldHintWords(w) || hintWords(h)), OPEN_HINT_MS);
    return true;
  }
  w.give('juju_paperweight', 1, ITEMS.juju_paperweight);
  h.hint = CLUES + 1;
  h.found = Date.now();
  publishHunt(w);
  w.save();
  // Complete now (familiar turn-in), then onComplete_custom offers Part II.
  await w.turnInQuest(Q1);
  const yes = await w.offerQuest(Q2, { kicker: 'Carry That Weight' });
  if (yes) await w.startInstance(Q2);
  return true;
}

/**
 * #1106: Glitch kept `celebrated` on each Paperweight (juju_paperweight.js 29-73, this.celebrated): the
 * one you dig up goes back to Grandma, and Carry That Weight II's reward (help_juju_bandits_2.js 48) is a
 * new one, never celebrated. The copy in the pack is the reward once Part II is done.
 */
export function paperweightCopy(w) {
  return w.questDone?.(Q2) ? 'rewardCelebrated' : 'celebrated';
}

function celebratedCopy(w) {
  return Boolean(w.questMemory(HUNT_KEY)[paperweightCopy(w)]);
}

function celebrate(w) {
  const h = w.questMemory(HUNT_KEY);
  const key = paperweightCopy(w);
  if (h[key]) return;
  h[key] = true;
  const pc = w.engine.pc;
  // juju_paperweight.js 58: metabolics_lose_mood(2) (G300: nothing while dead).
  const lost = pc ? loseMood(pc, 2) : 0;
  w.activity(`You celebrated. ${TEXT.celebrate}`);
  const p = w.engine.player;
  if (p && lost > 0) w.floatText(p.x, p.y - 90, `-${lost} mood`, '#ffd0c4');
  w.engine.updateHud?.();
  w.save();
}

/** QA: walk the three clue streets as a player would (travel, step in the box, dig). */
async function huntAutoplay(engine, step = (name, ok = true) => ok) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 50 && !lastWorld; t++) await wait(100);
  const w = lastWorld;
  if (!w) return 'no-world';
  const log = [];
  for (let i = 0; i < CLUES; i++) {
    const h = w.questMemory(HUNT_KEY);
    const tsid = streetForLocation(h.location);
    log.push(h.location);
    await engine.enter(tsid, { quiet: true, bypassFeatureGates: true, useTransition: false });
    await wait(1200);
    const box = digBox(engine.street);
    if (!box) return `no-box:${h.location}`;
    w.place(box.x, box.y - 40);
    for (let t = 0; t < 40 && !w.data.juju?.armed; t++) await wait(100);
    if (!w.data.juju?.armed) return `not-armed:${h.location}`;
    const hintBefore = h.hint;
    const run = doDig(w);
    if (i < CLUES - 1) {
      await run;
      step('dig', h.hint === hintBefore + 1);
      await wait(OPEN_HINT_MS + 600);
      noteMod?.closeNoteView();
    } else {
      // Paperweight: the turn-in award, then the Part II offer.
      for (let t = 0; t < 60; t++) {
        await wait(250);
        if (w.advanceAward()) break;
      }
      for (let t = 0; t < 40 && !w.dialogOpen(); t++) await wait(100);
      for (let t = 0; t < 20 && w.dialogOpen(); t++) {
        w.advanceDialog();
        await wait(250);
      }
      await run;
      step('dig', Boolean(h.found) && w.count('juju_paperweight') > 0);
    }
  }
  step('turn-in', Boolean(engine.questState?.completed?.includes(Q1)));
  engine.setData('jujuHuntLog', log.join(','));
  return `hunted:${log.join(',')}`;
}
