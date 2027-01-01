/**
 * More pack verbs from GameServerJS (register rows G406-G434) as a feature
 * module (see js/feature-host.js). Rules, numbers and lines live in
 * js/item-verbs-more.js; the three potions (Draught of Wisdom, Rocky
 * Regeneration Solution, Alphabet Sauce) are in js/features/potions-feature.js.
 *
 * Pack verbs: Antique Spigot (Apply to forehead, Collect, Contemplate,
 * Spin), Broccoli Activate, Bacon Sniff, Banana Caress, Butterfly Lotion
 * Taste, Boot Inspect, Hard Bubble Pop, Disperse on the four elements,
 * Stinky Cheese Lick and Sniff, Very, Very Stinky Cheese Prod and Sniff,
 * Cheese Sniff, Butterfly Milk Sniff, Licorice's own Eat (it replaces the
 * food Eat: packUseInfo / runPackUse), the Pair of Dice and the 12-sided Die,
 * Juju Shoo-Shoo Powder, Butterfly Net Attract, Dusty Stick Unleash (a
 * Bundle of Joy), the Factory Defect Chick's race that always breaks, and
 * Smash on the twenty Street Creator trophy pieces.
 *
 * A Hog-tied Piggy that reaches the pack with no escape timer (frog mail or
 * the mailbox, inc_mail.js 995 onFrogDelivery) gets one: 1 in 6 a 5-minute
 * attempt with Herdkeeping, 1 in 3 without (hogtied_piggy.js 177-188).
 *
 * Stand-in art (swap when the art lands): the dice overlays (dice_overlay,
 * twelve_sided_die) through js/overlay-stand-in.js, which plays the real
 * overlay once it is in overlays.json; the Bundle of Joy walks with the
 * newxp Dust Bunny sheet (its own npc_bundle_of_joy.swf is not rendered).
 *
 * Multiplayer is not here: the street hearing the dice, Random Kindness (the client hides a verb
 * that needs another player when you are alone, InteractionMenuController.as
 * 1695-1696), and the 12-sided die's rook attack (engine.query('summonRook')
 * has no answer yet). Bacon's "Something smells delicious." for the others on
 * the street goes out through player-verbs-mp-feature (baconSniffed, I824).
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&packverbdemo=1 packs
 *   one of each item here (and an Elemental Pouch; &packverblevel=<n> sets
 *   your level, &packverbmood=<n> / &packverbenergy=<n> your stats);
 *   &packverbautoplay=<class>:<verb> runs one on arrival (the twelve-sided
 *   die: &packverbface=<giant|rook>; the pair: &packverbdice=<l>,<r>).
 *   Canvas: packVerbLast, packVerbMessage, packVerbDice, packVerbJoy,
 *   packVerbNet, packVerbDefect.
 */

import { displayTopOf } from '../overlay-art.js?v=2d1236e3';
import { OVERLAY_USES, playOverlay } from '../overlays.js?v=924ecd7a';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { levelInfoForXp, XP_FOR_LEVEL } from '../progression.js?v=03407362';
import { itemVerbAchievementCounters } from '../item-verbs.js?v=d503a7dd';
import { hasPouch, POUCH_CLASS } from '../elemental-pouch.js?v=7634f49a';
import { GENTLE_ISLAND_TSIDS, isNewxpSceneTsid } from '../newxp.js?v=b8fb0e5c';
import { SKILLQUEST_AK_TSID } from '../skillquest-ak.js?v=397a9d19';
import { getToolCondition, migrateClassValue, setToolRemaining, TOOL_CONDITION_CATALOG, toolCopies, useToolCondition } from '../tools.js?v=4c56dd02';
import { copyChargesLeft, keepsCopies, spendCopyCharge, verbCopy } from '../copy-charges.js?v=5a589a64';
import { HERDKEEPING, hogtieEscapeDelayMs, husbandryPack } from '../animal-husbandry.js?v=dc678d62';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=fcc21d48';
import { sourceFromUrl, frameTexture, isLoaded, onLoaded } from '../textures.js?v=fd83a729';
import {
  LETTER_BLOCK_CLASS,
  LETTER_BLOCK_FRAME,
  blockLetterFromTags,
  groundSpinVerb,
  letterBlockSheetUrl,
  nextBlockLetter,
  withBlockLetterTag,
} from '../letter-block.js?v=fd0c8619';
import { landingY, walkSurfaceY } from '../walk-surface.js?v=f6454e7e';
import { overlayOrStandIn } from '../overlay-stand-in.js?v=ba33fd43';
import {
  BUNDLE_OF_JOY,
  BUTTERFLY_NET,
  DEFECT_CHICK,
  DICE,
  DIE_FACES,
  DUSTY_STICK,
  ELEMENT_CLASSES,
  LICORICE_EAT,
  SPIGOT_VERBS,
  activateBroccoli,
  attractWithNet,
  baconButton,
  bananaButton,
  blowJujuPowder,
  bootButton,
  broccoliButton,
  bubbleButton,
  caressBanana,
  cheeseSniffButton,
  defectRaceButton,
  defectRaceSecs,
  diceButton,
  dieButton,
  dieFaceName,
  dieOutcome,
  disperseButton,
  disperseElements,
  eatLicorice,
  frogDeliveryEscapeChance,
  inspectBoot,
  joyExclamation,
  joyNextLeg,
  jujuChargesLeft,
  jujuPowderButton,
  lickButton,
  lickStinkyCheese,
  lotionButton,
  milkSniffButton,
  netButton,
  netPointsLeft,
  netWaitSpot,
  pairOutcome,
  popBubble,
  prodButton,
  prodCheese,
  randInt,
  smashButton,
  smashTrophy,
  sniffBacon,
  sniffCheese,
  sniffMilk,
  sniffStinkyCheese,
  sniffVeryStinkyCheese,
  spigotVerb,
  stickButton,
  stickPoints,
  stinkySniffButton,
  tasteLotion,
  trophySmash,
  vvSniffButton,
  JUJU_POWDER,
} from '../item-verbs-more.js?v=a6635aa4';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { forceMetabolic } from '../metabolics.js?v=48f784bf';
import { standOnFeet } from '../sprite-feet.js?v=71ae6b18';
import { TESTER_LAB_BUTTON_GAGS, TESTER_LAB_REBOOT_LINE, TESTER_LAB_TEXT, isTesterLabTsid } from '../tester-lab.js?v=740c7481';

export const ITEM_VERBS_MORE_FEATURE_ID = 'item-verbs-more';

const DEMO_ITEMS = Object.freeze([
  'antique_spigot', 'broccoli', 'bacon', 'banana', 'butterfly_lotion', 'boot', 'hard_bubble', 'element_blue',
  'cheese', 'cheese_stinky', 'cheese_very_very_stinky', 'milk_butterfly', 'licorice', 'dice', 'dice_12sided',
  'juju_shoo_shoo_powder', 'butterfly_net', 'dusty_stick', 'npc_cubimal_factorydefect_chick',
  'trophy_street_creator_earth_piece4', POUCH_CLASS,
]);

const now = () => Date.now();
const rng = () => Math.random();

let daily = { day: '', broccoli: 0, rookSummons: 0 };
/*
 * Each Juju Shoo-Shoo Powder's charges, each Butterfly Net's wear and each Dusty Stick's points are
 * that item's own (powder_base charges; tool_base points_remaining: butterfly_net.js 32,
 * dusty_stick.js 32), kept per copy in js/tools.js (2026-11-04: one value each made a new one
 * inherit the old one's). The three below only stand in for an engine with no tool state.
 */
let jujuCharges = null; // the open jar's charges (null: full)
let netPoints = null; // the Butterfly Net's points (null: full)
let stickEmptiedAt = null; // the Dusty Stick, empty since (null: full)
/**
 * The Dusty Sticks' recharge clock: every 12 minutes since it each stick short of 20 gets a point
 * back (dusty_stick.js onRejuvination 336-343: a timer on each stick; here one clock for all of
 * them, so a stick's next point can come up to 12 minutes sooner than its own timer would have).
 */
let stickClock = 0;
/** The copy the pack menu is about while its verbs are drawn or run (feature-host opts.copy). */
let picked = null;

function withCopy(copy, fn) {
  const was = picked;
  picked = copy == null ? null : copy;
  try {
    return fn();
  } finally {
    picked = was;
  }
}

function netPointsNow(engine) {
  if (!keepsCopies(engine, 'butterfly_net')) return netPoints;
  return getToolCondition(engine.toolState, 'butterfly_net', picked != null ? { copy: picked } : {}).remaining;
}

function jujuChargesNow(engine) {
  return keepsCopies(engine, 'juju_shoo_shoo_powder') ? copyChargesLeft(engine, 'juju_shoo_shoo_powder', picked) : jujuCharges;
}

/** A Dusty Stick's points as the old single value read them: emptiedAt for stickPoints. */
function stickEmptiedNow(engine, t) {
  if (!keepsCopies(engine, 'dusty_stick')) return stickEmptiedAt;
  const at = verbCopy(engine, 'dusty_stick', picked);
  if (at < 0) return null;
  const p = getToolCondition(engine.toolState, 'dusty_stick', { copy: at }).remaining;
  return p >= DUSTY_STICK.capacity ? null : t - p * DUSTY_STICK.rechargeMs - (t - stickClock) % DUSTY_STICK.rechargeMs;
}

/** onRejuvination: a point back on every stick short of 20, each 12 minutes of the clock. */
function rechargeSticks(engine, t) {
  if (!keepsCopies(engine, 'dusty_stick')) return;
  const copies = countItem(engine.inv, 'dusty_stick') > 0 ? toolCopies(engine.toolState, 'dusty_stick') : [];
  const short = copies.some((c) => c.remaining < DUSTY_STICK.capacity);
  if (!short || !stickClock) {
    stickClock = t;
    return;
  }
  const ticks = Math.floor((t - stickClock) / DUSTY_STICK.rechargeMs);
  if (ticks <= 0) return;
  stickClock += ticks * DUSTY_STICK.rechargeMs;
  copies.forEach((c, i) => {
    if (c.remaining < DUSTY_STICK.capacity) setToolRemaining(engine.toolState, 'dusty_stick', Math.min(DUSTY_STICK.capacity, c.remaining + ticks), { copy: i });
  });
}
const rolling = { dice: null, dice_12sided: null };
let joys = []; // Bundles of Joy: { id, tsid, x, y, dir, moveDistance, toX, bornAt, phase, excited, view }
let joySeq = 0;
let fibers = []; // a joy that died while you were away: { tsid, x, y }
let attracted = null; // { target }
let defect = null; // { at, phase, secs, x, y, sprite }
let hogtieAt = 0;
let last = '';
let lastMessage = '';
let demoDone = false;
let autoplayAt = 0;
let loader = null;

/* ------------------------------------------------------------------ */
/* Plumbing                                                             */
/* ------------------------------------------------------------------ */

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('packVerbLast', last);
  engine.setData('packVerbMessage', lastMessage);
  engine.setData('packVerbDice', ['dice', 'dice_12sided'].map((k) => (rolling[k] ? `${k}:${rolling[k].phase}` : '')).filter(Boolean).join(','));
  engine.setData('packVerbJoy', joys.filter((j) => j.tsid === engine.streetTsid).map((j) => j.phase).join(','));
  engine.setData('packVerbNet', `${netPointsLeft(netPointsNow(engine))}${attracted ? ':waiting' : ''}`);
  engine.setData('packVerbDefect', defect ? defect.phase : '');
}

function say(engine, text, ok = true) {
  if (!text) return;
  lastMessage = text;
  engine.pushActivity?.(text);
  engine.toast?.(text, ok ? 3400 : 2600);
}

function counters(engine, classTsid, verb, count = 1) {
  for (const row of itemVerbAchievementCounters(classTsid, verb, count)) engine.achievement(row.counter, row.amount);
}

function today() {
  const day = getGameDayKey(now());
  if (daily.day !== day) daily = { day, broccoli: 0, rookSummons: 0 };
  return daily;
}

function level(engine) {
  return levelInfoForXp(engine.pc?.xp).level;
}

function playerName(engine) {
  return engine.query?.('playerChatName', engine) || engine.whoIsHere?.()?.[0] || 'Ur';
}

function refresh(engine) {
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
}

/** One verb's result: the activity line, the item spent, items given, the badge counters. */
function finish(engine, classTsid, verbId, out, { count = 1 } = {}) {
  if (!out) return null;
  if (out.consume) removeItem(engine.inv, classTsid, out.consume);
  for (const [cls, n] of Object.entries(out.give || {})) if (n > 0) addItem(engine.inv, cls, n);
  say(engine, out.message, out.ok);
  if (out.ok) counters(engine, classTsid, verbId, count);
  last = `${classTsid}:${verbId}:${out.ok ? 'ok' : 'failed'}`;
  refresh(engine);
  return out;
}

/**
 * trophy_piece.js 68-78: each element in turn goes where the pack has room (every pouch, not one
 * pouch's cap against the whole pack: bag_elemental_pouch.js canContain 651-659), with the piece
 * still held; what went before takes its slot from what comes after, hence the trial pack.
 */
function smashRoom(engine) {
  const trial = { ...engine.inv };
  return (cls, n) => {
    const room = engine.query?.('packRoom', cls, n, { inv: trial });
    const fits = room === null || room === undefined ? n : Math.max(0, Math.min(n, Math.floor(Number(room) || 0)));
    trial[cls] = (Number(trial[cls]) || 0) + fits;
    return fits;
  };
}

function newxpOrSkillQuest(engine) {
  const tsid = String(engine.streetTsid || '');
  // location.is_newxp (the intro scenes and Gentle Island) or is_skillquest (A L'il Animal Kinship).
  return isNewxpSceneTsid(tsid) || GENTLE_ISLAND_TSIDS.includes(tsid) || tsid === SKILLQUEST_AK_TSID;
}

/* ------------------------------------------------------------------ */
/* Pack buttons                                                         */
/* ------------------------------------------------------------------ */

function buttonsFor(classTsid, engine) {
  const pc = engine.pc || {};
  switch (classTsid) {
    case 'antique_spigot':
      return SPIGOT_VERBS.map((v) => ({ id: v.id, label: v.label, tooltip: v.tooltip, enabled: true, reason: '', primary: v.id === 'applytoforehead' }));
    case 'broccoli':
      return [broccoliButton()];
    case 'bacon':
      return [baconButton()];
    case 'banana':
      return [bananaButton()];
    case 'butterfly_lotion':
      return [lotionButton({ newxpOrSkillQuest: newxpOrSkillQuest(engine) })];
    case 'boot':
      return [bootButton()];
    case 'hard_bubble':
      return [bubbleButton(level(engine))];
    case 'cheese':
      return [cheeseSniffButton(pc)];
    case 'cheese_stinky':
      return [lickButton(pc), stinkySniffButton()];
    case 'cheese_very_very_stinky':
      return [prodButton(pc), vvSniffButton(pc)];
    case 'milk_butterfly':
      return [milkSniffButton()];
    case 'dice':
      return [diceButton({ rolling: Boolean(rolling.dice) })];
    case 'dice_12sided':
      return [dieButton(pc, { rolling: Boolean(rolling.dice_12sided) })];
    case 'juju_shoo_shoo_powder':
      return [jujuPowderButton(jujuChargesNow(engine))];
    case 'butterfly_net':
      return [netButton(netPointsNow(engine))];
    case 'dusty_stick':
      return [stickButton(stickEmptiedNow(engine, now()), now())];
    case 'npc_cubimal_factorydefect_chick': {
      const b = defectRaceButton({ racing: Boolean(defect) });
      return b ? [b] : [];
    }
    case 'gameserver':
      return [{ id: 'reboot', label: 'Reboot', tooltip: 'Reboot gs4:443 (non-destructive keepsake)', enabled: true, reason: '', primary: true }];
    case 'depression_button':
      return [{ id: 'press', label: 'Press', tooltip: 'Seriously, do not press this button', enabled: true, reason: '', primary: true }];
    default:
      if (ELEMENT_CLASSES.includes(classTsid)) return [disperseButton(classTsid, chosenStackCount(engine, classTsid))];
      if (trophySmash(classTsid)) return [smashButton(classTsid, { hasPouch: hasPouch(engine.inv) })];
      return [];
  }
}

/* ------------------------------------------------------------------ */
/* Running a verb                                                       */
/* ------------------------------------------------------------------ */

/** Run one pack verb (button, QA, tests). Returns the result, or null when nothing ran. */
export function runMoreVerb(engine, classTsid, verbId, opts = {}) {
  if (countItem(engine.inv, classTsid) < 1) return null;
  const button = buttonsFor(classTsid, engine).find((b) => b.id === verbId);
  if (!button) return null;
  if (!button.enabled) {
    engine.toast?.(button.reason, 2600);
    last = `${classTsid}:${verbId}:refused`;
    publish(engine);
    return { ok: false, refused: true, message: button.reason };
  }
  const pc = engine.pc;
  const r = opts.rng || rng;
  switch (classTsid) {
    case 'antique_spigot':
      return finish(engine, classTsid, verbId, spigotVerb(pc, verbId));
    case 'broccoli': {
      const out = activateBroccoli(pc, today().broccoli);
      if (out.counted) today().broccoli += 1;
      return finish(engine, classTsid, verbId, out);
    }
    case 'bacon':
      engine.query?.('baconSniffed', engine); // I824: the others on the street smell it (player-verbs-mp-feature)
      return finish(engine, classTsid, verbId, sniffBacon(pc));
    case 'banana':
      return finish(engine, classTsid, verbId, caressBanana(pc, level(engine), r));
    case 'butterfly_lotion': {
      const out = finish(engine, classTsid, verbId, tasteLotion(pc));
      // The open tube's wear starts over once no tube is left (a new one is full).
      if (countItem(engine.inv, 'butterfly_lotion') < 1 && engine.toolState) {
        setToolRemaining(engine.toolState, 'butterfly_lotion', TOOL_CONDITION_CATALOG.butterfly_lotion.capacity);
      }
      return out;
    }
    case 'boot':
      return finish(engine, classTsid, verbId, inspectBoot(pc, r));
    case 'hard_bubble':
      return finish(engine, classTsid, verbId, popBubble(pc, level(engine), 1));
    case 'cheese':
      return finish(engine, classTsid, verbId, sniffCheese(pc, r));
    case 'cheese_stinky':
      return finish(engine, classTsid, verbId, verbId === 'lick' ? lickStinkyCheese(pc) : sniffStinkyCheese());
    case 'cheese_very_very_stinky':
      return finish(engine, classTsid, verbId, verbId === 'prod' ? prodCheese(pc) : sniffVeryStinkyCheese(pc, r));
    case 'milk_butterfly':
      return finish(engine, classTsid, verbId, sniffMilk(pc));
    case 'dice':
      return startPair(engine, opts);
    case 'dice_12sided':
      return startTwelve(engine, opts);
    case 'juju_shoo_shoo_powder':
      return blowPowder(engine);
    case 'butterfly_net':
      return attract(engine);
    case 'dusty_stick':
      return unleash(engine);
    case 'npc_cubimal_factorydefect_chick':
      return startDefectRace(engine, opts);
    case 'gameserver': {
      engine.playSound?.('UI_TOGGLE', { volume: 0.55 });
      if (engine.player) engine.floatText?.(engine.player.x, engine.player.y - 96, 'gs4:443 rebooting...', 0x80e8ff);
      return finish(engine, classTsid, verbId, { ok: true, consume: 0, message: TESTER_LAB_REBOOT_LINE });
    }
    case 'depression_button': {
      engine.playSound?.('ITEM_DROP', { volume: 0.55 });
      const idx = Math.floor(r() * TESTER_LAB_BUTTON_GAGS.length) % TESTER_LAB_BUTTON_GAGS.length;
      const gag = TESTER_LAB_BUTTON_GAGS[idx] || TESTER_LAB_BUTTON_GAGS[0];
      const inLab = isTesterLabTsid(engine?.streetTsid);
      const lowGrav = inLab && Boolean(engine.query?.('testerLabLowGravityStart', engine));
      if (engine.player) {
        engine.floatText?.(engine.player.x, engine.player.y - 96, lowGrav ? 'Low gravity! 15s' : 'DO NOT PRESS!', lowGrav ? 0x9beeff : 0xff7b7b);
      }
      const message = lowGrav ? `DO NOT PRESS: ${gag} ${TESTER_LAB_TEXT.lowGravityStarted}` : `DO NOT PRESS: ${gag}`;
      return finish(engine, classTsid, verbId, { ok: true, consume: 0, message });
    }
    default:
      if (ELEMENT_CLASSES.includes(classTsid)) {
        const stack = chosenStackCount(engine, classTsid);
        const count = opts.count == null ? stack : Math.max(1, Math.min(stack, Math.floor(Number(opts.count)) || 1));
        return finish(engine, classTsid, verbId, disperseElements(pc, classTsid, count), { count });
      }
      if (trophySmash(classTsid)) {
        const out = smashTrophy(classTsid, smashRoom(engine));
        // trophy_piece.js 114: the handler sends its own line (no buildVerbMessage).
        return finish(engine, classTsid, verbId, out);
      }
      return null;
  }
}

/**
 * The most a verb on a whole stack may take: the stack its menu is about (bags-feature
 * packFocused), never the class across every bag. main.js doVerb 2946-2992 found the one itemstack
 * by msg.itemstack_tsid and 3229-3242 capped the count at it.count, so of two Elemental Pouches
 * Disperse emptied the one clicked (report #1886: 120 and 260 Red Elements, 380 went). The slot that
 * empties is marked by the press itself (bags-feature packVerbOn).
 */
function chosenStackCount(engine, classTsid) {
  const held = countItem(engine.inv, classTsid);
  const stack = Math.floor(Number(engine.query?.('packFocused', classTsid, engine)?.count) || 0);
  return stack > 0 ? Math.min(held, stack) : held;
}

/* ---- #139 Elements on the ground: Disperse (element_red.js 93-141, ok_states in_location) ---- */

/** A stack of elements on the ground that is the player's own (a shared stack is the street's: pick it up first). */
function groundElements(target) {
  const s = target?.state;
  return target?.classId === 'dropped_item' && s && !s.shared && !s.contents?.length && ELEMENT_CLASSES.includes(s.classTsid) ? s : null;
}

/* ---- W265 / I322 Public-street spinnable Letter Block (items/letter_block.js) ---- */

const spinningBlocks = new Map(); // worldItemId -> { sprite, startedAt, baseScale }
const blockTexCache = new Map();

function groundLetterBlock(target) {
  const s = target?.state;
  return target?.classId === 'dropped_item' && s && s.classTsid === LETTER_BLOCK_CLASS ? s : null;
}

function letterBlockTexture(PIXI, letter) {
  const url = letterBlockSheetUrl(letter);
  if (blockTexCache.has(url)) return blockTexCache.get(url);
  const src = sourceFromUrl(url);
  if (!isLoaded(src)) return null;
  const tex = frameTexture(src, new PIXI.Rectangle(0, 0, LETTER_BLOCK_FRAME.w, LETTER_BLOCK_FRAME.h));
  blockTexCache.set(url, tex);
  return tex;
}

function applyLetterBlockSprite(PIXI, sprite, letter) {
  if (!PIXI || !sprite || sprite.destroyed) return;
  sprite._letterBlockFace = letter;
  const apply = (tex) => {
    if (sprite.destroyed || sprite._letterBlockFace !== letter) return;
    sprite.texture = tex;
    sprite.anchor?.set?.(0.5, 1);
    sprite.scale?.set?.(LETTER_BLOCK_FRAME.scale);
  };
  const tex = letterBlockTexture(PIXI, letter);
  if (tex) {
    apply(tex);
  } else {
    const src = sourceFromUrl(letterBlockSheetUrl(letter));
    onLoaded(src, () => {
      const ready = letterBlockTexture(PIXI, letter);
      if (ready) apply(ready);
    }, { owner: sprite });
  }
}

/** Spin a dropped Letter Block on any street, cycling A -> B -> E -> M -> S -> T. */
export function spinGroundLetterBlock(engine, target) {
  const s = groundLetterBlock(target);
  if (!s) return null;
  const cur = blockLetterFromTags(s.tags);
  const next = nextBlockLetter(cur);
  const nextTags = withBlockLetterTag(s.tags, next);
  s.tags = nextTags;
  engine.setDroppedStackTags?.(s.id, nextTags);
  const label = `Letter Block (${next})`;
  s.label = label;
  target.label = label;
  target.subtitle = `Shows ${next} · click Spin to cycle A, B, E, M, S, T`;
  if (target.sprite && !target.sprite.destroyed) {
    applyLetterBlockSprite(engine.PIXI, target.sprite, next);
    spinningBlocks.set(s.id, { sprite: target.sprite, startedAt: now(), baseScale: LETTER_BLOCK_FRAME.scale });
  }
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
  if (target.sprite) engine.floatText?.(target.sprite.x, target.sprite.y - 115, next, 0xffe066);
  say(engine, `Letter Block spun to ${next}.`, true);
  last = `letter_block:spin:${next}`;
  publish(engine);
  return next;
}

function tickSpinningBlocks(t) {
  if (!spinningBlocks.size) return;
  for (const [id, b] of [...spinningBlocks]) {
    if (!b.sprite || b.sprite.destroyed) {
      spinningBlocks.delete(id);
      continue;
    }
    const p = (t - b.startedAt) / 320;
    if (p >= 1) {
      b.sprite.scale.x = b.baseScale;
      b.sprite.scale.y = b.baseScale;
      spinningBlocks.delete(id);
    } else {
      const squeeze = Math.max(0.08, Math.abs(Math.cos(p * Math.PI)));
      const hop = Math.sin(p * Math.PI) * 0.08;
      b.sprite.scale.x = b.baseScale * squeeze;
      b.sprite.scale.y = b.baseScale * (1 + hop);
    }
  }
}

/** The ground menu's Disperse row, after Pick up (sort_on 53, as the pack's). */
export function groundDisperseVerb() {
  const b = disperseButton();
  return { id: 'disperse', label: 'disperse', sort: 53, tooltip: b.tooltip, enabled: true, reason: '' };
}

/** Disperse a stack on the ground: it goes whole, stats_add_xp(count / 20) as from the pack. */
export function disperseGroundElements(engine, target) {
  const s = groundElements(target);
  if (!s) return null;
  const taken = engine.takeDroppedStack?.(s.id);
  if (!taken?.ok) {
    engine.toast?.('That stack has already been picked up.', 2600);
    return null;
  }
  const out = disperseElements(engine.pc, taken.classTsid, taken.count);
  say(engine, out.message, true);
  counters(engine, taken.classTsid, 'disperse', taken.count);
  engine.playSound?.('ITEM_DROP', { volume: 0.4 });
  last = `${taken.classTsid}:disperse:ground`;
  refresh(engine);
  return out;
}

/** licorice.js verbs.eat (the default verb). */
export function eatLicoriceNow(engine) {
  if (countItem(engine.inv, 'licorice') < 1) return null;
  return finish(engine, 'licorice', 'eat', eatLicorice(engine.pc));
}

/* ---- Dice ---------------------------------------------------------- */

function overlayAt(engine, dx) {
  return () => {
    const p = engine.player;
    return p ? { x: p.x + dx, y: p.y + DICE.pair.deltaY } : { x: 0, y: 0 };
  };
}

function startPair(engine, opts = {}) {
  const cfg = DICE.pair;
  const pin = String(opts.dice || engine.param?.('packverbdice') || '').split(',').map((n) => Math.floor(Number(n)));
  const roll = {
    phase: 'spin',
    at: now(),
    left: pin[0] >= 1 && pin[0] <= 6 ? pin[0] : null,
    right: pin[1] >= 1 && pin[1] <= 6 ? pin[1] : null,
    views: [
      overlayOrStandIn(engine, cfg.overlay, { at: overlayAt(engine, -cfg.deltaX), wh: cfg.wh, durationMs: cfg.durationMs, state: 'spin', label: '?' }),
      overlayOrStandIn(engine, cfg.overlay, { at: overlayAt(engine, cfg.deltaX), wh: cfg.wh, durationMs: cfg.durationMs, state: 'spin', label: '?' }),
    ],
  };
  rolling.dice = roll;
  counters(engine, 'dice', 'roll');
  last = 'dice:roll:spin';
  refresh(engine);
  return { ok: true, rolling: true };
}

function tickPair(engine, t) {
  const roll = rolling.dice;
  if (!roll) return;
  const cfg = DICE.pair;
  for (const v of roll.views) v.tick?.();
  if (roll.phase === 'spin' && t - roll.at >= cfg.leftMs) {
    // onDiceRollCompleteLeft: randInt(1, 6), overlay_state 'roll' + left.
    roll.left ||= randInt(1, 6);
    roll.views[0].setState(`roll${roll.left}`, String(roll.left));
    roll.phase = 'left';
  }
  if (roll.phase === 'left' && t - roll.at >= cfg.rightMs) {
    roll.right ||= randInt(1, 6);
    const out = pairOutcome(roll.left, roll.right);
    if (out.toys) engine.featsIncrement?.('tottlys_toys', out.toys);
    roll.views[1].setState(`roll${roll.right}`, String(roll.right));
    // pc.location.sendActivity(..., pc): everyone here, your name first.
    say(engine, `${playerName(engine)} ${out.line}`);
    roll.phase = 'landed';
    roll.total = out.total;
    last = `dice:roll:${out.total}`;
    publish(engine);
  }
  if (t - roll.at >= cfg.durationMs) {
    for (const v of roll.views) v.stop?.();
    rolling.dice = null;
    engine.refreshPack?.();
    publish(engine);
  }
}

function startTwelve(engine, opts = {}) {
  const cfg = DICE.twelve;
  const pin = String(opts.face || engine.param?.('packverbface') || '');
  rolling.dice_12sided = {
    phase: 'spin',
    at: now(),
    face: DIE_FACES.includes(pin) ? pin : null,
    views: [overlayOrStandIn(engine, cfg.overlay, { at: overlayAt(engine, 0), wh: cfg.wh, durationMs: cfg.durationMs, state: 'spin', label: '?' })],
  };
  counters(engine, 'dice_12sided', 'roll');
  last = 'dice_12sided:roll:spin';
  refresh(engine);
  return { ok: true, rolling: true };
}

function tickTwelve(engine, t) {
  const roll = rolling.dice_12sided;
  if (!roll) return;
  const cfg = DICE.twelve;
  for (const v of roll.views) v.tick?.();
  if (roll.phase === 'spin' && t - roll.at >= cfg.landMs) {
    // onDiceRollLand: choose_one(config.giants + 'rook').
    const face = roll.face || DIE_FACES[randInt(0, DIE_FACES.length - 1)];
    const out = dieOutcome(engine.pc, face, { rookable: true, rooked: false });
    if (out.rook) {
      engine.featsIncrement?.('tottlys_toys', out.toys);
      // achievements_increment_daily('rook', 'summoned'): nothing reads it but this count.
      today().rookSummons += 1;
    }
    say(engine, `${playerName(engine)} ${out.line}`);
    if (out.moodLine) engine.pushActivity?.(out.moodLine);
    // 15%: startRookAttack on a rookable street that is not already rooked (the rook feature decides).
    if (out.attack) engine.query?.('summonRook', engine, { clearMs: 60 * 1000, source: 'dice_12sided' });
    roll.views[0].setState(`roll_${face}`, dieFaceName(face));
    roll.phase = 'landed';
    last = `dice_12sided:roll:${face}${out.attack ? ':attack' : ''}`;
    engine.updateHud?.();
    publish(engine);
  }
  if (t - roll.at >= cfg.durationMs) {
    for (const v of roll.views) v.stop?.();
    rolling.dice_12sided = null;
    engine.refreshPack?.();
    publish(engine);
  }
}

/* ---- Juju Shoo-Shoo Powder ------------------------------------------ */

/**
 * G380 juju_shoo_shoo_powder.js 279-288: the mild powder burst on every boss on the street, 1:1 for
 * 3 s. Its gang's overlay (289-297) is keyed by the loop index (j.tsid), so no gang member shows one.
 */
function jujuBurst(engine) {
  const use = OVERLAY_USES.powder_juju_shoo_shoo;
  if (!engine.PIXI) return;
  for (const t of engine.interactables || []) {
    const spr = t?.classId === 'npc_juju_boss' ? t.sprite : null;
    if (!spr || spr.destroyed) continue;
    playOverlay(engine.PIXI, use.key, {
      layer: engine.fxLayer || engine.entityLayer,
      at: () => ({ x: spr.x + use.dx, y: displayTopOf(spr) + use.dy }),
      alive: () => !spr.destroyed,
      wh: use.wh,
      durationMs: use.durationMs,
      loop: use.loop,
    });
    engine.setData?.('jujuPowderBurst', use.key);
  }
}

function blowPowder(engine) {
  // pc.location.item_exists('npc_juju_boss'): the remake's streets have no Juju boss (only Dust Trap bandits).
  const bossHere = (engine.interactables || []).some((t) => t?.classId === 'npc_juju_boss');
  const out = blowJujuPowder(jujuChargesNow(engine), { bossHere });
  if (out.ok) {
    engine.playSound?.(JUJU_POWDER.sound, { volume: 0.6 });
    engine.query?.('jujuPowderBlow', engine);
    jujuBurst(engine);
    if (keepsCopies(engine, 'juju_shoo_shoo_powder')) {
      // That jar's charge (the one picked, else the one in use); emptied, that jar is gone.
      spendCopyCharge(engine, 'juju_shoo_shoo_powder', picked);
    } else {
      jujuCharges = out.charges;
      if (out.emptied) {
        removeItem(engine.inv, 'juju_shoo_shoo_powder', 1);
        jujuCharges = null;
      }
    }
  }
  return finish(engine, 'juju_shoo_shoo_powder', 'blow_on', out);
}

/* ---- Butterfly Net -------------------------------------------------- */

function closestButterfly(engine) {
  const p = engine.player;
  if (!p) return null;
  let best = null;
  let bestD = Infinity;
  for (const t of engine.interactables || []) {
    if (t?.classId !== 'npc_butterfly' || !t.sprite || t.sprite.destroyed || t.sprite.visible === false) continue;
    const d = Math.hypot(t.sprite.x - p.x, t.sprite.y - p.y);
    if (d <= BUTTERFLY_NET.range && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

function attract(engine) {
  const target = closestButterfly(engine);
  const out = attractWithNet(engine.pc, netPointsNow(engine), target);
  if (out.ok) {
    // tool_base use(1) on that net (the one picked, else the first that works).
    if (keepsCopies(engine, 'butterfly_net')) useToolCondition(engine.toolState, 'butterfly_net', 1, picked != null ? { copy: picked } : {});
    else netPoints = out.points;
    // onWaitStart: it stops and flies to wait beside you (was_attracted is set and only ever cleared).
    endAttraction();
    attracted = { target };
  }
  return finish(engine, 'butterfly_net', 'attract', out);
}

function endAttraction() {
  const b = attracted?.target?.sprite;
  if (b && !b.destroyed && b._ambient) b.baseY = b.y;
  attracted = null;
}

function tickAttracted(engine) {
  const t = attracted?.target;
  const b = t?.sprite;
  const p = engine.player;
  if (!t || !b || b.destroyed || !p || !(engine.interactables || []).includes(t)) {
    if (attracted) attracted = null;
    return;
  }
  // moveToWait every 500 ms: fly to 20 px behind and 100 px above you, and keep following.
  const spot = netWaitSpot(p.x, p.y);
  b.x += (spot.x - b.x) * 0.08;
  b.y += (spot.y - b.y) * 0.08 + Math.sin(now() / 260) * 0.6;
  const bs = Math.abs(b.baseScale || b.scale.y || 1);
  b.scale.x = (p.x >= b.x ? 1 : -1) * bs;
}

/* ---- Dusty Stick and the Bundle of Joy ------------------------------- */

/**
 * W262: npc_bundle_of_joy.swf is byte-for-byte identical to npc_dustbunny.swf (all four
 * states ship as @3x sheets under assets/sprites/newxp/dustbunny_*.webp). Play the
 * authentic idle_stand, talk, walk (left), and walk_right clips instead of looping walk_right.
 */
const JOY_SHEETS = Object.freeze({
  idle: Object.freeze({ url: 'assets/sprites/newxp/dustbunny_idle.webp', fw: 104, fh: 59, cols: 9, frames: 172, speed: 0.45 }),
  talk: Object.freeze({ url: 'assets/sprites/newxp/dustbunny_talk.webp', fw: 104, fh: 59, cols: 9, frames: 50, speed: 0.45 }),
  walk: Object.freeze({ url: 'assets/sprites/newxp/dustbunny_walk.webp', fw: 104, fh: 59, cols: 8, frames: 8, speed: 0.4 }),
  walkRight: Object.freeze({ url: 'assets/sprites/newxp/dustbunny_walk_right.webp', fw: 104, fh: 59, cols: 9, frames: 9, speed: 0.4 }),
});

function joyFrames(engine, mode = 'walkRight') {
  const { PIXI } = engine;
  if (!PIXI?.Rectangle) return [];
  const spec = JOY_SHEETS[mode] || JOY_SHEETS.walkRight;
  joyFrames.cache ||= {};
  if (joyFrames.cache[mode]) return joyFrames.cache[mode];
  const base = sourceFromUrl(spec.url);
  joyFrames.cache[mode] = Array.from({ length: spec.frames }, (_, i) => {
    const col = i % spec.cols;
    const row = Math.floor(i / spec.cols);
    return frameTexture(base, new PIXI.Rectangle(col * spec.fw, row * spec.fh, spec.fw, spec.fh));
  });
  return joyFrames.cache[mode];
}

function setJoyAnim(engine, joy, mode) {
  const s = joy.view;
  if (!s || s.destroyed || joy.anim === mode) return;
  const frames = joyFrames(engine, mode);
  if (!frames.length) return;
  joy.anim = mode;
  s.textures = frames;
  s.animationSpeed = (JOY_SHEETS[mode] || JOY_SHEETS.walkRight).speed;
  standOnFeet(s);
  s.gotoAndPlay(0);
}

function drawJoy(engine, joy) {
  const { PIXI } = engine;
  if (!PIXI?.AnimatedSprite || !engine.entityLayer || joy.view) return;
  const mode = joy.phase === 'walk' ? (joy.dir === 'left' ? 'walk' : 'walkRight') : 'idle';
  const frames = joyFrames(engine, mode);
  if (!frames.length) return;
  const spr = new PIXI.AnimatedSprite(frames);
  standOnFeet(spr);
  spr.baseScale = 0.9;
  spr.scale.set(0.9);
  spr.animationSpeed = (JOY_SHEETS[mode] || JOY_SHEETS.walkRight).speed;
  spr.zIndex = itemZ('npc_bundle_of_joy', 4);
  spr.eventMode = 'none';
  spr.label = 'bundle-of-joy';
  spr.x = joy.x;
  spr.y = joy.y;
  spr.play();
  engine.entityLayer.addChild(spr);
  joy.view = spr;
  joy.anim = mode;
  joy.target = { sprite: spr, label: 'Bundle of Joy', classId: 'npc_bundle_of_joy' };
}

function dropJoyView(joy) {
  const s = joy.view;
  if (s && !s.destroyed) {
    s.parent?.removeChild(s);
    s.destroy();
  }
  joy.view = null;
  joy.target = null;
}

function unleash(engine) {
  const p = engine.player;
  if (!p || stickPoints(stickEmptiedNow(engine, now()), now()) !== DUSTY_STICK.capacity) return null;
  if (keepsCopies(engine, 'dusty_stick')) {
    // That stick empties (dusty_stick.js 298); the others keep their points.
    rechargeSticks(engine, now());
    setToolRemaining(engine.toolState, 'dusty_stick', 0, { copy: verbCopy(engine, 'dusty_stick', picked) });
  } else {
    stickEmptiedAt = now();
  }
  joySeq += 1;
  const joy = { id: `joy${joySeq}`, tsid: engine.streetTsid, x: Math.round(p.x), y: Math.round(p.y), dir: 'left', moveDistance: 100, toX: null, bornAt: now(), phase: 'born', excited: 0, view: null };
  joys.push(joy);
  drawJoy(engine, joy);
  return finish(engine, 'dusty_stick', 'unleash', { ok: true, consume: 0, message: 'You unleashed a Dusty Stick.' });
}

function streetEdges(engine) {
  const w = Number(engine.worldW) || 4000;
  return { left: 0, right: w };
}

function tickJoys(engine, t, dtMs) {
  const phases = joys.map((j) => j.phase).join(',');
  for (const joy of joys) {
    const age = t - joy.bornAt;
    const here = joy.tsid === engine.streetTsid;
    if (joy.phase !== 'gone' && joy.phase !== 'dying' && age >= BUNDLE_OF_JOY.dieAtMs) {
      // onDie: stop, "Oh no! My existen ...", gone 3 s later.
      joy.phase = 'dying';
      setJoyAnim(engine, joy, 'talk');
      if (here && joy.target) engine.say?.(joy.target, BUNDLE_OF_JOY.dyingBubble, BUNDLE_OF_JOY.dyingBubbleMs);
    }
    if (joy.phase === 'dying' && age >= BUNDLE_OF_JOY.dieAtMs + BUNDLE_OF_JOY.goneAfterMs) {
      // okReallyDieNow: the owner hears it; replaceWithPoofIfOnGround('fiber').
      joy.phase = 'gone';
      engine.pushActivity?.(BUNDLE_OF_JOY.ceased);
      if (here) engine.dropWorldStack?.(BUNDLE_OF_JOY.leaves, 1, joy.x, joy.y);
      else fibers.push({ tsid: joy.tsid, x: joy.x, y: joy.y });
      if (joy.target) engine.closeSay?.(joy.target, { now: true });
      dropJoyView(joy);
      last = 'dusty_stick:joy:gone';
      continue;
    }
    if (joy.phase === 'gone' || joy.phase === 'dying') continue;
    // onExcited every 2 s: the first four say one of the exclamations for a second.
    const due = Math.floor(age / BUNDLE_OF_JOY.exciteEveryMs);
    if (due > joy.excited) {
      joy.excited = due;
      if (due <= BUNDLE_OF_JOY.excitements && here && joy.target) {
        joy.talkUntil = t + BUNDLE_OF_JOY.bubbleMs;
        engine.say?.(joy.target, joyExclamation(Math.floor(rng() * 4), playerName(engine)), BUNDLE_OF_JOY.bubbleMs);
      }
    }
    if (age < BUNDLE_OF_JOY.firstMoveMs) {
      setJoyAnim(engine, joy, t < (joy.talkUntil || 0) ? 'talk' : 'idle');
      continue;
    }
    if (joy.phase === 'born') joy.phase = 'walk';
    if (joy.toX == null) {
      const leg = joyNextLeg(joy, streetEdges(engine));
      joy.dir = leg.dir;
      joy.moveDistance = leg.moveDistance;
      joy.toX = leg.toX;
    }
    const step = (BUNDLE_OF_JOY.walkSpeed * dtMs) / 1000;
    const dx = joy.toX - joy.x;
    if (Math.abs(dx) <= step) {
      joy.x = joy.toX;
      joy.toX = null;
      // walk_onMsg pathing_complete: move_distance *= 1.5.
      joy.moveDistance *= 1.5;
    } else joy.x += Math.sign(dx) * step;
    // npc_can_fall false: it keeps to the walkable surface under it (the source paths along platforms).
    if (engine.platforms) joy.y = landingY(engine.platforms, joy.x, joy.y - 4) ?? walkSurfaceY(engine.platforms, joy.x, joy.y, { up: 60, down: 60 }) ?? joy.y;
    setJoyAnim(engine, joy, joy.dir === 'left' ? 'walk' : 'walkRight');
    const s = joy.view;
    if (s && !s.destroyed) {
      s.x = joy.x;
      s.y = joy.y;
      s.scale.x = s.baseScale;
    }
  }
  const gone = joys.some((j) => j.phase === 'gone');
  joys = joys.filter((j) => j.phase !== 'gone');
  if (gone || joys.map((j) => j.phase).join(',') !== phases) publish(engine);
}

/* ---- The Factory Defect Chick -------------------------------------- */

function defectSprite(engine, sheet, x, y) {
  const { PIXI } = engine;
  if (!PIXI?.AnimatedSprite || !engine.entityLayer) return null;
  loader ||= createSheetLoader(PIXI);
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  standOnFeet(spr);
  spr.x = x;
  spr.y = y;
  spr.zIndex = 30;
  spr.eventMode = 'none';
  spr.animationSpeed = pixiSpeed(30);
  spr.label = 'defect-chick';
  engine.entityLayer.addChild(spr);
  loader.load(sheet).then(() => {
    const frames = loader.frames(sheet);
    if (spr.destroyed || !frames.length) return;
    spr.textures = frames;
    spr.play();
  });
  return spr;
}

function clearDefectSprite() {
  const s = defect?.sprite;
  if (s && !s.destroyed) {
    s.parent?.removeChild(s);
    s.destroy();
  }
  if (defect) defect.sprite = null;
}

function startDefectRace(engine, opts = {}) {
  const p = engine.player;
  if (!p || defect) return null;
  const pinned = Math.floor(Number(opts.secs ?? engine.param?.('packverbracesecs')));
  // verbs.race: set down 50 px ahead, CUBIMAL_WIND_UP. The source takes it out of the pack;
  // here it stays counted there (no Race button while it runs), so a save mid-race never
  // writes a lost and regained 1.36 million-currant rare item to the ledger.
  const face = Number(p.scale?.x ?? 1) < 0 ? -1 : 1;
  const x = Math.round(p.x + DEFECT_CHICK.aheadPx * face);
  defect = { at: now(), phase: 'wound', secs: pinned >= 2 && pinned <= 10 ? pinned : defectRaceSecs(), x, y: Math.round(p.y), sprite: null };
  defect.sprite = defectSprite(engine, DEFECT_CHICK.brokenSheet, x, defect.y);
  engine.playSound?.('CUBIMAL_WIND_UP', { volume: 0.6 });
  return finish(engine, DEFECT_CHICK.classTsid, 'race', { ok: true, consume: 0, message: 'You raced a Factory Defect Chick Cubimal.' });
}

function returnDefect(engine) {
  defect?.loop?.stop?.();
  clearDefectSprite();
  defect = null;
  refresh(engine);
}

function tickDefect(engine, t) {
  if (!defect) return;
  const age = t - defect.at;
  if (defect.phase === 'wound' && age >= DEFECT_CHICK.windUpMs) {
    // onRaceStart: state race (in place: no walk speed), CUBIMAL_RACE.
    defect.phase = 'race';
    clearDefectSprite();
    defect.sprite = defectSprite(engine, DEFECT_CHICK.raceSheet, defect.x, defect.y);
    defect.loop = engine.playSoundLoop?.('CUBIMAL_RACE', { intervalMs: 3_400, volume: 0.55 }) || null;
    publish(engine);
  }
  const raceEnd = DEFECT_CHICK.windUpMs + defect.secs * 1000;
  if (defect.phase === 'race' && age >= raceEnd) {
    // onRaceEnd: "Oh! It's broken!", state 1, CUBIMAL_RACE stops, CUBIMAL_WIND_DOWN.
    defect.phase = 'broken';
    say(engine, DEFECT_CHICK.broken);
    clearDefectSprite();
    defect.sprite = defectSprite(engine, DEFECT_CHICK.brokenSheet, defect.x, defect.y);
    defect.loop?.stop?.();
    defect.loop = null;
    engine.playSound?.('CUBIMAL_WIND_DOWN', { volume: 0.6 });
    last = 'npc_cubimal_factorydefect_chick:broken';
    publish(engine);
  }
  if (defect.phase === 'broken' && age >= raceEnd + DEFECT_CHICK.backMs) {
    // returnToPack.
    last = 'npc_cubimal_factorydefect_chick:back';
    returnDefect(engine);
  }
}

/* ---- Hog-tied Piggy by mail ----------------------------------------- */

function checkHogtie(engine, t) {
  if (t < hogtieAt) return;
  hogtieAt = t + 1000;
  const pack = husbandryPack();
  if (countItem(engine.inv, 'hogtied_piggy') < 1 || pack.hogtie) return;
  // onFrogDelivery: setEscapeTimer(chance) and buffs_apply('hog_tie') (the buff's tick is nextXpAt).
  const chance = frogDeliveryEscapeChance(engine.learnedSkills || []);
  pack.hogtie = { escapeAt: t + hogtieEscapeDelayMs(chance), nextXpAt: t + HERDKEEPING.hogtieTickMs, name: '' };
  last = `hogtied_piggy:delivered:${chance < 0.2 ? '1in6' : '1in3'}`;
  engine.save?.();
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* QA                                                                   */
/* ------------------------------------------------------------------ */

function setupDemo(engine) {
  if (demoDone || engine.param?.('packverbdemo') !== '1') return;
  demoDone = true;
  for (const cls of DEMO_ITEMS) if (countItem(engine.inv, cls) < 1) addItem(engine.inv, cls, cls.startsWith('element_') ? 100 : 1);
  const pc = engine.pc;
  const lvl = Math.floor(Number(engine.param?.('packverblevel')) || 0);
  if (lvl > 1 && pc) pc.xp = Math.max(Number(pc.xp) || 0, XP_FOR_LEVEL[Math.min(XP_FOR_LEVEL.length, lvl) - 2] || 0);
  const mood = engine.param?.('packverbmood');
  if (mood != null && pc) forceMetabolic(pc, 'mood', mood, { overTank: true });
  const energy = engine.param?.('packverbenergy');
  if (energy != null && pc) forceMetabolic(pc, 'energy', energy, { overTank: true });
  engine.setData?.('packVerbDemo', '1');
  refresh(engine);
  if (engine.param?.('packverbautoplay')) autoplayAt = now() + 1800;
}

function runAutoplay(engine) {
  const [cls, verb] = String(engine.param?.('packverbautoplay') || '').split(':');
  if (!cls) return;
  if (cls === 'licorice' && (!verb || verb === 'eat')) {
    eatLicoriceNow(engine);
    return;
  }
  const id = verb || buttonsFor(cls, engine)[0]?.id;
  if (id) runMoreVerb(engine, cls, id);
}

/* ------------------------------------------------------------------ */
/* Feature                                                              */
/* ------------------------------------------------------------------ */

export const itemVerbsMoreFeature = {
  id: ITEM_VERBS_MORE_FEATURE_ID,

  onStreetEnter(street, engine) {
    setupDemo(engine);
    for (const joy of joys) if (joy.tsid === engine.streetTsid) drawJoy(engine, joy);
    // A joy that died while you were away left its fiber where it stood.
    const here = fibers.filter((f) => f.tsid === engine.streetTsid);
    fibers = fibers.filter((f) => f.tsid !== engine.streetTsid);
    for (const f of here) engine.dropWorldStack?.(BUNDLE_OF_JOY.leaves, 1, f.x, f.y);
    publish(engine);
  },

  onStreetClear(engine) {
    endAttraction();
    for (const joy of joys) dropJoyView(joy);
    // Leaving mid-race: the figure goes straight back in the pack (as the series figures do).
    if (defect) returnDefect(engine);
  },

  onTick(dtMs, t, engine) {
    if (!engine?.started && engine?.started !== undefined) return;
    if (engine.param?.('letterblockdemo') === '1' && !engine._letterBlockDemoDone && engine.player && engine.dropWorldStack) {
      engine._letterBlockDemoDone = true;
      ensureItem(LETTER_BLOCK_CLASS);
      const letter = engine.param?.('letterblockface') || 'M';
      engine.dropWorldStack(LETTER_BLOCK_CLASS, 1, engine.player.x + 115, engine.player.y, undefined, withBlockLetterTag([], letter));
    }
    if (engine.param?.('w265overlaydemo') === '1' && !engine._w265OverlayDemoDone && engine.player && engine.PIXI) {
      engine._w265OverlayDemoDone = true;
      const p = engine.player;
      const layer = engine.fxLayer || engine.entityLayer;
      if (layer) {
        playOverlay(engine.PIXI, 'rainbow_goodjob', { layer, at: () => ({ x: p.x, y: p.y }), wh: 400, durationMs: 12000, holdMs: 2200, loop: false });
        playOverlay(engine.PIXI, 'emo_bear_hug', { layer, at: () => ({ x: p.x - 190, y: p.y - 10 }), wh: 180, durationMs: 12000, holdMs: 650, loop: false });
        playOverlay(engine.PIXI, 'firefly_jar_plus_one', { layer, at: () => ({ x: p.x + 85, y: p.y - 125 }), wh: 0, durationMs: 12000, holdMs: 360, loop: false });
        playOverlay(engine.PIXI, 'blockmaker_brick', { layer, at: () => ({ x: p.x + 210, y: p.y - 10 }), wh: 0, durationMs: 12000, holdMs: 320, loop: false });
      }
    }
    tickSpinningBlocks(t);
    tickPair(engine, t);
    tickTwelve(engine, t);
    tickJoys(engine, t, dtMs);
    rechargeSticks(engine, t);
    tickAttracted(engine);
    tickDefect(engine, t);
    checkHogtie(engine, t);
    if (autoplayAt && t >= autoplayAt && !engine.acting?.()) {
      autoplayAt = 0;
      runAutoplay(engine);
    }
  },

  onNewDay(t) {
    daily = { day: getGameDayKey(t), broccoli: 0, rookSummons: 0 };
  },

  onEvent(counter) {
    // Any verb on a butterfly ends the wait (onInteractionEnding -> checkWaiting -> onWaitEnd).
    if (attracted && String(counter || '').startsWith('npc_butterfly:')) endAttraction();
  },

  verbStarted(target) {
    if (attracted && target === attracted.target) endAttraction();
    return null;
  },

  /** W265 / I322: dress a dropped letter_block on any street with its CC0 wooden face sprite. */
  dressDroppedStack(spr, stack, engine) {
    if (stack?.classTsid !== LETTER_BLOCK_CLASS) return null;
    const letter = blockLetterFromTags(stack.tags);
    applyLetterBlockSprite(engine?.PIXI, spr, letter);
    return true;
  },

  /** W265 / I322: show the active face letter on a dropped letter_block's label. */
  itemDisplayName(classTsid, _copy, _engine, tag) {
    if (classTsid !== LETTER_BLOCK_CLASS) return null;
    const letter = blockLetterFromTags(tag ? [tag] : []);
    return { label: `Letter Block (${letter})`, kind: 'Letter Block' };
  },

  /** #139: Disperse on an element stack lying on the ground; W265: Spin on a dropped letter_block. */
  decorateVerbs(target, verbs) {
    if (groundLetterBlock(target) && !verbs.some((v) => v.id === 'spin')) {
      return [groundSpinVerb(), ...verbs];
    }
    if (!groundElements(target) || verbs.some((v) => v.id === 'disperse')) return null;
    return [...verbs, groundDisperseVerb()];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId === 'spin' && groundLetterBlock(target)) {
      spinGroundLetterBlock(engine, target);
      return true;
    }
    if (verbId !== 'disperse' || !groundElements(target)) return null;
    disperseGroundElements(engine, target);
    return true;
  },

  packVerbs(classTsid, engine, opts = {}) {
    if (opts?.copy != null && picked == null) return withCopy(opts.copy, () => itemVerbsMoreFeature.packVerbs(classTsid, engine));
    if (countItem(engine.inv, classTsid) < 1) return [];
    return buttonsFor(classTsid, engine);
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (opts?.copy != null && picked == null) return withCopy(opts.copy, () => itemVerbsMoreFeature.runPackVerb(classTsid, verbId, engine));
    // The How many chooser's answer: `disperse:<n>` (game.js runCount).
    const asked = /^(disperse):([1-9]\d*)$/.exec(String(verbId || ''));
    const id = asked ? asked[1] : verbId;
    if (!buttonsFor(classTsid, engine).some((b) => b.id === id)) return false;
    runMoreVerb(engine, classTsid, id, asked ? { count: Number(asked[2]) } : {});
    return true;
  },

  /** licorice.js verbs.eat replaces food's Eat in the pack (game.js asks before its own use info). */
  packUseInfo(classTsid, engine) {
    if (classTsid !== 'licorice') return null;
    const have = countItem(engine.inv, 'licorice') > 0;
    return {
      usable: have,
      verb: LICORICE_EAT.label,
      singleAction: true,
      effects: {},
      message: LICORICE_EAT.tooltip,
      reason: have ? '' : 'That is no longer in your pack.',
    };
  },

  runPackUse(classTsid, engine) {
    if (classTsid !== 'licorice') return null;
    eatLicoriceNow(engine);
    return true;
  },

  save() {
    return {
      // version 2: each jar's, net's and stick's own number is saved with the pack's tools (js/tools.js).
      version: 2,
      daily: { ...daily },
      jujuCharges,
      netPoints,
      stickEmptiedAt,
      stickClock,
      fibers: fibers.map((f) => ({ ...f })),
    };
  },

  restore(slice, engine) {
    const d = slice?.daily || {};
    daily = { day: String(d.day || ''), broccoli: Math.max(0, Math.floor(Number(d.broccoli) || 0)), rookSummons: Math.max(0, Math.floor(Number(d.rookSummons) || 0)) };
    jujuCharges = slice?.jujuCharges == null ? null : jujuChargesLeft(slice.jujuCharges);
    netPoints = slice?.netPoints == null ? null : netPointsLeft(slice.netPoints);
    stickEmptiedAt = Number.isFinite(Number(slice?.stickEmptiedAt)) && slice?.stickEmptiedAt != null ? Number(slice.stickEmptiedAt) : null;
    stickClock = Math.max(0, Number(slice?.stickClock) || 0);
    // An older save's one value each is the first copy's (the one a verb used); others are new.
    if (engine?.toolState) {
      if (jujuCharges != null && keepsCopies(engine, 'juju_shoo_shoo_powder') && jujuCharges > 0) migrateClassValue(engine.toolState, 'juju_shoo_shoo_powder', jujuCharges);
      if (netPoints != null && keepsCopies(engine, 'butterfly_net')) migrateClassValue(engine.toolState, 'butterfly_net', netPoints);
      if (stickEmptiedAt != null && keepsCopies(engine, 'dusty_stick')) {
        const t = now();
        const pts = stickPoints(stickEmptiedAt, t);
        migrateClassValue(engine.toolState, 'dusty_stick', pts);
        // Its next point comes when it would have (the 12-minute phase since it was emptied).
        stickClock = stickEmptiedAt + pts * DUSTY_STICK.rechargeMs;
      }
      jujuCharges = null;
      netPoints = null;
      stickEmptiedAt = null;
    }
    fibers = (Array.isArray(slice?.fibers) ? slice.fibers : []).filter((f) => f && typeof f.tsid === 'string').map((f) => ({ tsid: f.tsid, x: Number(f.x) || 0, y: Number(f.y) || 0 }));
  },

  /** Tests. */
  _state() {
    return {
      daily: { ...daily },
      jujuCharges,
      netPoints,
      stickEmptiedAt,
      rolling: { dice: rolling.dice ? { ...rolling.dice, views: undefined } : null, dice_12sided: rolling.dice_12sided ? { ...rolling.dice_12sided, views: undefined } : null },
      joys: joys.map((j) => ({ ...j, view: undefined, target: undefined })),
      fibers: fibers.map((f) => ({ ...f })),
      attracted: Boolean(attracted),
      defect: defect ? { ...defect, sprite: undefined, loop: undefined } : null,
      last,
      lastMessage,
    };
  },
  _reset() {
    daily = { day: '', broccoli: 0, rookSummons: 0 };
    jujuCharges = null;
    netPoints = null;
    stickEmptiedAt = null;
    stickClock = 0;
    picked = null;
    rolling.dice = null;
    rolling.dice_12sided = null;
    joys = [];
    joySeq = 0;
    fibers = [];
    attracted = null;
    defect = null;
    hogtieAt = 0;
    last = '';
    lastMessage = '';
    demoDone = false;
    autoplayAt = 0;
    joyFrames.cache = null;
  },
};
