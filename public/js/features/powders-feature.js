/**
 * Powders as a feature module (see js/feature-host.js). Rules live in
 * js/powders.js; this file puts each jar's one verb on its pack popover and
 * plays it on the street.
 *
 * - No-No Powder: Sniff. A rush (both tanks held full, croak suppressed by
 *   hell.js) of 360 s halved by every earlier sniff today, then a crash of
 *   the same shape that drains 3% a minute; a crash that ends with no rush
 *   croaks you. A rush kept going more than 660 s after the first sniff
 *   earns Dragon Chaser. Sniffing while pooped wastes the powder.
 * - Sneezing Powder: Scatter. -2 mood and, two seconds later, the ah-choo,
 *   its sneeze overlay over you and a Bean at your feet. (The sneezing fits
 *   are for other players.)
 * - Sparkle Powder: Sprinkle. -20 energy, +10 mood.
 * - Powder of Mild / Startling Fecundity: Disperse. The street's piggies,
 *   butterflies and chickens (15 at most) drop meat, milk and grain 6 / 7 s
 *   later; ten minutes of Fecundity Powder Cooldown. Startling over five or
 *   more animals earns Critter Catalyzer.
 * - Fertilidust: Disperse. Three seconds later every tree on the street grows
 *   one stage (trants to full health too); four or more trees earn Fertilivert.
 *   Every dead trant on the street (a patches-feature plot) comes back at
 *   maturity 4, health 5, for 25 iMG each. Fertilidust Lite: Sprinkle, the
 *   closest living tree only.
 * - Fairly / Extremely Hallowed Shrine Powder: Sprinkle. Doubles / triples
 *   your next shrine donation (js/shrines.js); an Extremely Hallowed donation
 *   worth 1,000 or more earns Hallowed Be Shrine Name (game.js).
 * - Krazy Salts: Push (-2 mood; kept).
 *
 * Charges: a jar has 5 (No-No Powder is used up by each sniff); the open
 * jar's charges are saved per class, and the jar goes at zero.
 *
 * Feats (solo Feats, js/solo-feats.js): Fertilidust that reaches living
 * trees gives "... And Ask Nothing in Return" +3 waiting (fertilidust.js:352
 * pc.feats_increment_for_commit(3), inside `if (trants)`), so the runner
 * sends fertilidust:trees_grown only then; reviving dead trants alone sends
 * just the verb's own fertilidust:disperse, which the Feat does not count.
 * Fertilidust Lite gives +1 (fertilidust_lite.js:296) and a Fecundity powder
 * loses the pile (feats_reset_commit). The source switched these off after
 * the Feat ran (inc_feats.js:321 returns on its first line); solo Feats turn
 * them back on.
 *
 * Multiplayer (G327; engine.mode 'multiplayer' with the realtime client):
 * Scatter and Sprinkle first ask the realtime server (groddle-afternoon-server
 * hi.go powder_spread), which counts the street: over 15 players a Sneezing
 * Powder is "Really? Really?! Why be SUCH a jerk??" and a splanking (three
 * drops of 10 mood), over 10 a Sparkle Powder is "There ain't enough sparkle
 * in the jar for this many people."; neither uses a charge. Otherwise the jar
 * runs as in solo and every other player on the street catches it: the
 * Sneezing buff (sneezes the server times, 0-8 s in and at 13 s, seen by
 * everyone, and at 21 s the last one and a Bean at their feet) or +20 mood,
 * each with the source's line; Sneeze-O-Rama at 5 others, Sparkle Buddy at 7
 * (the server's powders counters). Everyone on the street sees the 150%
 * window sparkle 3 s later (sparkleWindow, sparkle_powder.js 330-337).
 * The jar is the site's ledger's to confirm (G335 slice 5): once the street
 * has room, the server uses one charge through ledger/use before anyone
 * catches it, its go-ahead carries the ledger's word (the jar here holds what
 * it says is left, an emptied jar applied once through ledgerReceipt, as for
 * Fertilidust), and without the jar it answers "You don't have enough of
 * that item." and nobody catches anything.
 * Canvas: powderMp.
 *
 * Fertilidust in multiplayer (G361, G335 slice 4): the street's shared trees
 * are the server's. Using a jar on them asks the server first
 * (street-objects-feature sharedFertilize, the server's objects.go
 * handleDust), which uses one of the jar's charges through the site's ledger
 * (LedgerUse.php) and refuses with the ledger's words when it holds none.
 * Its go-ahead (powderUseGranted) runs the verb here, with the charges the
 * ledger left (an emptied jar applied once through ledgerReceipt), and the
 * server grows the trees for everyone as the dust lands; the local rules run
 * on this page's copy at the same moment.
 *
 * Shared street Patches (G564 slice 2; dark until a release turns it on):
 * the trees grown in Patches the realtime server shares (target.sharedPatch)
 * and their dead trees are the server's too. They count for the jar as the
 * street's own (its lines, the 25 iMG per dead trant brought back, Fertilivert),
 * the jar asks the server (sharedFertilize, obj_dust, even on a street with no
 * shared street trees), and the server revives the dead ones as the jar is used
 * and grows the living ones as the dust lands, for everyone (patches_trees.go):
 * this page never grows or revives them on its own copy. Fertilidust Lite whose
 * closest tree is one names it by its plot key. Without the server's go-ahead
 * (connecting) the jar is not used.
 *
 * Solo: the sneezing and sparkle effects on other players are multiplayer's
 * (Sneeze-O-Rama and Sparkle Buddy stay out of reach). Nothing to build for
 * include/trants.js:1244 onFertilidust: it calls this.reduceRookedness(60) on
 * a rooked trant, but no GSJS file defines reduceRookedness.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&powderdemo=1 packs one of
 *   every powder (a Fecundity cooldown is cleared); &powderautoplay=<class>
 *   runs that powder's verb once on arrival. Canvas: powderDemo, powderLast,
 *   powderCharges, powderNoNo, powderTreesGrown.
 */

import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { isPooped } from '../hell.js?v=500c9a3c';
import { forceMetabolic, gainMetabolic, loseEnergy, loseMood } from '../metabolics.js?v=48f784bf';
import {
  BOG_SAC_ITEM,
  BOG_SAC_POWDER,
  POWDERS,
  POWDER_TEXT,
  bogSacDustOutcome,
  bogSacMultiplierFor,
  bogSacStateActive,
  closestTarget,
  dragonChased,
  fecundityScatter,
  FECUNDITY_DELAY_MS,
  fertilidustLiteTarget,
  fertilidustOutcome,
  fertilizeTree,
  isBogSacTarget,
  isFertileTree,
  noNoCrashSeconds,
  powderVerbFor,
  sniffNoNo,
  sprinkleHallowed,
  usePowderCharge,
  utcDayKey,
} from '../powders.js?v=904aa10e';
import { itemVerbAchievementCounters } from '../item-verbs.js?v=d503a7dd';
import { copyChargesLeft, copyFromLedger, keepsCopies, spendCopyCharge, verbCopy } from '../copy-charges.js?v=8cca5fc8';
import { migrateClassValue } from '../tools.js?v=b7d8e78e';
import { offlineLine, sharedOffline } from '../online-request.js?v=5fa7a635';
import { DEAD_TRANT_CLASSES } from '../patches.js?v=f28c55c6';
import { COPY as SHARED_PATCH_COPY } from '../shared-patches.js?v=9fde2f0f';
import { hellFeature } from './hell-feature.js?v=1d6c903b';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { displayTopOf, playSheetOverlay } from '../overlay-art.js?v=41a46319';
import { pcOverlayPoint, playItemOverlay } from '../item-overlay.js?v=45bdf732';
import { POWDER_SHAKE, powderShakerSheet } from '../powder-shakers.js?v=eb433855';
import { OVERLAY_USES, playOverlay, playWindowOverlay, windowOverlayFit } from '../overlays.js?v=fdf747d6';
import {
  POWDER_MP,
  POWDER_MP_TEXT,
  SPREAD_POWDERS,
  counterRows,
  powderCaughtLine,
  powderRefusedLine,
  powderRefusedSound,
} from '../hi-signs-mp.js?v=43e87f21';

export const POWDERS_FEATURE_ID = 'powders';

/*
 * Each jar's charges are its own (powder_base charges, an instance prop: <powder>.js 33), kept per
 * copy in js/tools.js (2026-11-04: one count per class made a new jar start where the last left off).
 * `charges` only stands in for an engine with no tool state (pure callers, older tests).
 */
let charges = {};
/** The jar a verb acts on while it runs (the pack menu's copy, or null: the one in use). */
let activeCopy = null;
/** The engine last drawn with (tests' _state). */
let lastEngine = null;
let noNo = { day: '', sniffs: 0, startAt: 0 };
/** Per-street Bog Sac Powder state (I554): streetTsid -> { day: 'YYYY-MM-DD', until: unixMs }. */
let bogSacByStreet = {};
let pending = [];
let last = '';
let demoDone = false;
/** G335: the server's go-ahead for a jar on shared trees, while its verb runs: { classTsid, use, bogSac? }. */
let granted = null;

function streetKey(engine) {
  return String(engine?.streetTsid || engine?.street?.tsid || 'solo');
}

function bogSacFor(engine) {
  return bogSacByStreet[streetKey(engine)] || null;
}

function bogSacTargets(engine) {
  return streetTargets(engine, (t) => isBogSacTarget(t.classId));
}

function pruneBogSac(map, now = Date.now()) {
  const today = utcDayKey(now);
  const out = {};
  for (const [k, row] of Object.entries(map || {})) {
    if (!k || !row || typeof row !== 'object') continue;
    const day = String(row.day || '');
    const until = Number(row.until) || 0;
    if (day === today || until > now) out[k] = { day, until };
  }
  return out;
}

/** The charges per class as the canvas and tests read them: the jar in use's, when not full. */
function chargesView(engine) {
  if (!engine?.toolState) return { ...charges };
  const out = {};
  for (const [cls, def] of Object.entries(POWDERS)) {
    if (!def.maxCharges || !keepsCopies(engine, cls) || countItem(engine.inv, cls) < 1) continue;
    const n = copyChargesLeft(engine, cls, null);
    if (n > 0 && n < def.maxCharges) out[cls] = n;
  }
  return out;
}

/** The charges left in the jar a verb acts on (undefined: a full one). */
function chargesFor(engine, classTsid, copy = activeCopy) {
  if (keepsCopies(engine, classTsid)) return copyChargesLeft(engine, classTsid, copy);
  return charges[classTsid];
}

function publish(engine) {
  if (engine) lastEngine = engine;
  engine?.setData?.('powderLast', last);
  engine?.setData?.('powderCharges', Object.entries(chargesView(engine)).map(([k, v]) => `${k}:${v}`).join(','));
  engine?.setData?.('powderNoNo', `${noNo.sniffs}@${noNo.day}${noNo.startAt ? ':rush' : ''}`);
  const bs = engine ? bogSacFor(engine) : null;
  const now = Date.now();
  const bsView = bs ? `${bogSacStateActive(bs, now) ? 'active' : 'dusted'}@${bs.day}` : '';
  engine?.setData?.('powderBogSac', bsView);
}

function later(ms, fn) {
  pending.push({ at: Date.now() + ms, fn });
}

function say(engine, text, ok = true) {
  if (!text) return;
  engine.pushActivity?.(text);
  engine.toast?.(text, ok ? 3600 : 2600);
}

function sniffsToday(now = Date.now()) {
  const day = getGameDayKey(now);
  if (noNo.day !== day) noNo = { ...noNo, day, sniffs: 0 };
  return noNo.sniffs;
}

function nearestPlayerX(engine) {
  return Number(engine.player?.x) || 0;
}

/** The player's feet y, or null with no player (findCloseStack then measures x only). */
function playerY(engine) {
  const y = Number(engine.player?.y);
  return Number.isFinite(y) ? y : null;
}

/** Street trees and animals, from the live targets (game.js, patches, resource nodes). */
function streetTargets(engine, test) {
  return (engine.interactables || []).filter((t) => t?.sprite && !t.sprite.destroyed && test(t));
}

/** G564: a tree or dead tree in a shared street Patch: the server grows and revives it, never this page. */
function inSharedPatch(t) {
  return Boolean(t?.sharedPatch);
}

function treeTargets(engine, { shared = false } = {}) {
  return streetTargets(engine, (t) => isFertileTree(t.classId) && t.state && !/_dead$/.test(t.classId) && (shared || !inSharedPatch(t)));
}

/** Dead trants on the street: patches-feature plots (tree-death-feature adopts dead street trees there). */
function deadTreeTargets(engine, { shared = false } = {}) {
  return streetTargets(engine, (t) => t.featureId === 'patches' && DEAD_TRANT_CLASSES.includes(t.classId) && t.patchKey && (shared || !inSharedPatch(t)));
}

/** This page's own trees (not in a shared Patch): the ones the local rules grow or revive. */
function ownTrees(targets) {
  return targets.filter((t) => !inSharedPatch(t));
}

/**
 * fertilidust.js onUse replaceWith: mark each dead trant's plot; the patches
 * feature's next tick (500 ms) revives it (js/patches.js tickPlot, reviveDeadTree)
 * and redraws it as a living tree.
 */
function reviveDeadTrees(engine, targets, now = Date.now()) {
  const plots = engine.streetSlot?.('patches')?.plots || {};
  const revived = [];
  for (const target of targets) {
    const plot = plots[target.patchKey];
    if (plot?.stage !== 'dead') continue;
    plot.fertilidustAt = now;
    revived.push(`${target.classId}:${target.patchKey}`);
  }
  engine.setData?.('powderTreesRevived', revived.join(','));
  return revived.length;
}

function notify(engine, classTsid, verb) {
  for (const row of itemVerbAchievementCounters(classTsid, verb)) engine.achievement(row.counter, row.amount);
}

/** powder_base doVerb after a successful onUse: use_sound, one charge, notifyVerb. */
/**
 * G380: the powder burst on each tree (fertilidust.js 283-294: target_effect_powder_extreme, 300 px,
 * delta 25 / 200 from the stack's top, 5.4 s after 2 s; fertilidust_lite.js 279-290:
 * target_effect_powder_mild, delta 75 / 200, 4.3 s).
 */
function powderBurst(engine, key, targets, useKey = key) {
  const use = OVERLAY_USES[useKey];
  for (const t of targets) {
    const spr = t?.sprite;
    if (!spr || spr.destroyed) continue;
    playOverlay(engine.PIXI, key, {
      layer: engine.fxLayer || engine.entityLayer,
      at: () => ({ x: spr.x + use.dx, y: displayTopOf(spr) + use.dy }),
      alive: () => !spr.destroyed,
      wh: use.wh,
      durationMs: use.durationMs,
      delayMs: use.delayMs,
      loop: false,
    });
  }
  engine.setData?.('powderBurst', `${key}:${targets.length}`);
}

/**
 * The powder's own jar puffing over the one who used it, for the use's 3 s (the source's
 * pc_overlay, e.g. fertilidust.js 453-467; js/powder-shakers.js). QA: canvas powderShaker
 * (<class>:<frame>), &powdershakerhold=<ms> freezes it.
 */
function playShaker(engine, classTsid) {
  const sheet = powderShakerSheet(classTsid);
  const layer = engine.fxLayer || engine.entityLayer;
  if (!sheet || !engine.PIXI || !layer || !engine.player) return null;
  // G923: everyone else on the street sees the shaker in a bubble over you (fertilidust.js 473 and the rest).
  engine.query?.('itemBubbleStarted', classTsid, POWDER_SHAKE.ms, engine);
  const hold = Number(engine.param?.('powdershakerhold'));
  return playItemOverlay(engine.PIXI, sheet, {
    layer,
    wh: POWDER_SHAKE.wh,
    durationMs: POWDER_SHAKE.ms,
    holdMs: Number.isFinite(hold) && hold > 0 ? hold : null,
    label: `powder-shaker:${classTsid}`,
    onFrame: (frame) => engine.setData?.('powderShaker', `${classTsid}:${frame}`),
    at: () => pcOverlayPoint(engine.player, { dy: POWDER_SHAKE.deltaY }),
  });
}

function finishUse(engine, classTsid) {
  const def = POWDERS[classTsid];
  playShaker(engine, classTsid);
  if (def.sound) engine.playSound?.(def.sound, { volume: 0.6 });
  const use = granted?.classTsid === classTsid ? granted.use : null;
  if (def.maxCharges && keepsCopies(engine, classTsid)) {
    // The jar this verb used: the ledger's word first (it used that jar's charge), then the one use here.
    const at = verbCopy(engine, classTsid, activeCopy);
    if (use) {
      if (use.spent && engine.query?.('ledgerReceipt', String(use.op || ''), engine) === false) {
        // Already applied once (a load): that jar is gone.
        notify(engine, classTsid, def.verb);
        engine.refreshPack?.();
        engine.save?.();
        return;
      }
      copyFromLedger(engine, classTsid, at, use);
    }
    spendCopyCharge(engine, classTsid, at);
    notify(engine, classTsid, def.verb);
    engine.refreshPack?.();
    engine.save?.();
    return;
  }
  if (use && def.maxCharges) {
    // The ledger used this charge (LedgerUse.php): the jar holds what it says is left, and an
    // emptied jar leaves the pack once (the trade slice's applied list holds its op).
    const left = Math.max(0, Math.floor(Number(use.left) || 0));
    if (use.spent && engine.query?.('ledgerReceipt', String(use.op || ''), engine) === false) {
      delete charges[classTsid];
      notify(engine, classTsid, def.verb);
      engine.refreshPack?.();
      engine.save?.();
      return;
    }
    charges[classTsid] = use.spent ? 1 : Math.min(def.maxCharges - 1, left) + 1;
  }
  if (use && !def.maxCharges && use.spent) {
    if (engine.query?.('ledgerReceipt', String(use.op || ''), engine) === false) {
      notify(engine, classTsid, def.verb);
      engine.refreshPack?.();
      engine.save?.();
      return;
    }
  }
  const used = usePowderCharge(classTsid, charges[classTsid]);
  if (used.emptied) {
    removeItem(engine.inv, classTsid, 1);
    delete charges[classTsid];
  } else if (used.charges != null) {
    charges[classTsid] = used.charges;
  }
  notify(engine, classTsid, def.verb);
  engine.refreshPack?.();
  engine.save?.();
}

/**
 * G335 multiplayer: a jar used on the street's shared trees asks the server first (its go-ahead runs
 * the verb again through powderUseGranted). True when asked; false for trees that are only yours.
 */
function askDust(engine, classTsid, targets, lite) {
  if (granted?.classTsid === classTsid) return false;
  const copy = keepsCopies(engine, classTsid) ? verbCopy(engine, classTsid, activeCopy) : null;
  return engine.query?.('sharedFertilize', targets, lite, engine, classTsid, copy) === true;
}

function fertilize(engine, targets) {
  // G361 multiplayer: the server grows the street's shared trees for everyone as the dust lands (it was asked when the jar was used).
  const grown = [];
  for (const target of targets) {
    const before = target.state?.maturity;
    if (!fertilizeTree(target.classId, target.state)) continue;
    grown.push(`${target.classId}:${before}>${target.state.maturity}`);
    engine.refreshTreeVisual?.(target);
  }
  engine.setData?.('powderTreesGrown', grown.join(','));
}

const RUNNERS = {
  no_no_powder(engine, classTsid) {
    const now = Date.now();
    const out = sniffNoNo({ pooped: Boolean(isPooped(hellFeature._state?.(), now)), sniffsToday: sniffsToday(now) });
    if (!out.ok) {
      // no_no_powder.js: a failed sniff still deletes the powder (no sound, no charge).
      removeItem(engine.inv, classTsid, 1);
      engine.refreshPack?.();
      say(engine, out.message, false);
      return 'pooped';
    }
    // pc.no_no_powder_start: set by the first rush of a chain, cleared when a
    // crash ends without one (here: when neither is running, as after a croak).
    if (!noNo.startAt || (!engine.hasBuff('no_no_powder') && !engine.hasBuff('no_no_powder_crash'))) noNo.startAt = now;
    // catalog_buffs.js no_no_powder on_apply: the crash ends, the rush restarts.
    engine.removeBuff('no_no_powder_crash');
    engine.removeBuff('no_no_powder');
    engine.applyBuff('no_no_powder', { durationSec: out.durationSec });
    noNo.sniffs += 1;
    say(engine, out.message);
    finishUse(engine, classTsid);
    return `rush:${out.durationSec}`;
  },

  sneezing_powder(engine, classTsid) {
    const pc = engine.pc;
    loseMood(pc, 2); // sneezing_powder.js 297 metabolics_lose_mood(2) (G300)
    say(engine, POWDER_TEXT.sneezing);
    const x = nearestPlayerX(engine);
    const y = Number(engine.player?.y) || 0;
    // sneezing_powder.js: SNEEZING_AHCHOO and a Bean at your feet two seconds later, and (282-293)
    // the overlay_sneezing_powder pc_overlay over you: delay_ms 2000, 2 s, 300 x 300, delta_y -110.
    later(2000, () => {
      engine.playSound?.('SNEEZING_AHCHOO', { volume: 0.7 });
      engine.dropWorldStack?.('bean_plain', 1, x, y - 1);
      sneezeOverlay(engine, () => (engine.player ? { x: engine.player.x, y: engine.player.y } : null));
    });
    finishUse(engine, classTsid);
    engine.updateHud?.();
    return 'scatter';
  },

  sparkle_powder(engine, classTsid) {
    const pc = engine.pc;
    loseEnergy(pc, 20); // G289 loss gate (inc_metabolics.js 108-122)
    // sparkle_powder.js 289: metabolics_add_mood(10), nothing while dead (inc_metabolics.js 79-86).
    gainMetabolic(pc, 'mood', 10);
    say(engine, POWDER_TEXT.sparkle);
    sparkleWindow(engine);
    finishUse(engine, classTsid);
    engine.updateHud?.();
    return 'sprinkle';
  },

  fecundity(engine, classTsid) {
    const kind = POWDERS[classTsid].fecundity;
    const targets = streetTargets(engine, (t) => /^npc_(?:piggy|butterfly|chicken)$/.test(t.classId));
    const animals = targets.map((t) => ({ classId: t.classId, x: t.sprite.x, y: t.sprite.y }));
    const out = fecundityScatter(kind, animals);
    // G380: the burst on each animal that scatters, following it (powder_of_*_fecundity.js 311-357).
    const useKey = `powder_${kind}_fecundity`;
    powderBurst(engine, OVERLAY_USES[useKey].key, targets.slice(0, out.count), useKey);
    for (const drop of out.drops) {
      later(FECUNDITY_DELAY_MS[kind], () => engine.dropWorldStack?.(drop.classTsid, drop.count, drop.x, drop.y - 1));
    }
    later(2000, () => engine.playSound?.(out.sound, { volume: 0.6 }));
    for (const row of out.achievementCounters) engine.achievement(row.counter, row.amount);
    say(engine, out.message);
    engine.applyBuff('fecundity_cooldown');
    finishUse(engine, classTsid);
    return `${kind}:${out.count}`;
  },

  fertilidust(engine, classTsid) {
    // G564: trees and dead trees in shared Patches count as the street's own (the server grows them).
    const trees = treeTargets(engine, { shared: true });
    const deadTargets = deadTreeTargets(engine, { shared: true });
    const paper = streetTargets(engine, (t) => t.classId === 'paper_tree').length;
    const out = fertilidustOutcome({ trants: trees.length, dead: deadTargets.length, paper });
    const sharedHere = trees.length + deadTargets.length - ownTrees(trees).length - ownTrees(deadTargets).length;
    if (out.ok && askDust(engine, classTsid, [...trees, ...deadTargets.filter(inSharedPatch)], false)) return 'asked';
    if (out.ok && sharedHere && granted?.classTsid !== classTsid) {
      // Shared Patch trees in reach but no go-ahead to be had (connecting): the jar is not used.
      say(engine, SHARED_PATCH_COPY.connecting, false);
      return 'shared-patch-wait';
    }
    for (const msg of out.msgs) say(engine, msg, out.ok);
    if (!out.ok) return 'no-trees';
    const dead = reviveDeadTrees(engine, ownTrees(deadTargets)) + (deadTargets.length - ownTrees(deadTargets).length);
    if (out.xp) {
      // 25 iMG for every dead trant brought back (fertilidust.js 371,
      // stats_add_xp(n, false): the mood bonus applies).
      const xp = grantMoodXp(engine.pc, out.xp);
      if (engine.player) engine.floatText?.(engine.player.x, engine.player.y - 90, `+${xp} iMG`, 0xb388ff);
      engine.updateHud?.();
    }
    const own = ownTrees(trees);
    if (own.length) later(3000, () => fertilize(engine, own));
    powderBurst(engine, 'target_effect_powder_extreme', trees);
    if (out.sound) later(2000, () => engine.playSound?.(out.sound, { volume: 0.6 }));
    for (const row of out.achievementCounters) engine.achievement(row.counter, row.amount);
    // fertilidust.js:352: the Feat counts only when living trees took the dust.
    if (trees.length) engine.achievement('fertilidust:trees_grown', 1);
    finishUse(engine, classTsid);
    return `trees:${trees.length}${dead ? `:revived:${dead}` : ''}`;
  },

  fertilidust_lite(engine, classTsid) {
    const trees = [
      ...treeTargets(engine, { shared: true }),
      ...streetTargets(engine, (t) => t.classId === 'paper_tree'),
    ].map((t) => ({ classId: t.classId, x: t.sprite.x, y: t.sprite.y, target: t }));
    const out = fertilidustLiteTarget(trees, nearestPlayerX(engine), playerY(engine));
    if (out.ok && askDust(engine, classTsid, [out.tree.target], true)) return 'asked';
    // G564: the closest tree grows in a shared Patch, but no go-ahead to be had (connecting): the jar is not used.
    const shared = out.ok && inSharedPatch(out.tree?.target);
    if (shared && granted?.classTsid !== classTsid) {
      say(engine, SHARED_PATCH_COPY.connecting, false);
      return 'shared-patch-wait';
    }
    say(engine, out.message, out.ok);
    if (!out.ok) return 'no-tree';
    if (!shared) later(3000, () => fertilize(engine, [out.tree.target]));
    powderBurst(engine, 'target_effect_powder_mild', [out.tree.target]);
    later(2000, () => engine.playSound?.(out.sound, { volume: 0.6 }));
    finishUse(engine, classTsid);
    return `tree:${out.tree.classId}`;
  },

  hallowed(engine, classTsid) {
    const out = sprinkleHallowed(classTsid, { active: engine.hasBuff(POWDERS[classTsid].buffId) });
    say(engine, out.message, out.ok);
    if (!out.ok) return 'already';
    engine.applyBuff(out.buffId);
    // The effect sound and burst play only with a shrine on the street, on the closest one
    // (findCloseStack isShrine, 10000 px, *_hallowed_shrine_powder.js 283-297).
    const shrines = streetTargets(engine, (t) => /^npc_shrine/.test(String(t.classId)));
    if (shrines.length) {
      later(2000, () => engine.playSound?.(out.sound, { volume: 0.6 }));
      const closest = closestTarget(shrines, nearestPlayerX(engine), playerY(engine));
      const useKey = classTsid === 'extremely_hallowed_shrine_powder' ? 'powder_extremely_hallowed' : 'powder_fairly_hallowed';
      powderBurst(engine, OVERLAY_USES[useKey].key, [closest], useKey);
    }
    finishUse(engine, classTsid);
    return out.buffId;
  },

  krazy_salts(engine, classTsid) {
    const pc = engine.pc;
    loseMood(pc, 2); // krazy_salts.js 111 metabolics_lose_mood(2) (G300)
    say(engine, POWDER_TEXT.krazy);
    notify(engine, classTsid, 'push');
    engine.updateHud?.();
    return 'push';
  },

  bog_sac_powder(engine, classTsid) {
    const now = Date.now();
    const targets = bogSacTargets(engine);
    const isGranted = granted?.classTsid === classTsid;
    if (!isGranted) {
      if (!targets.length) {
        say(engine, POWDER_TEXT.bogSacNone, false);
        return 'no-targets';
      }
      const copy = keepsCopies(engine, classTsid) ? verbCopy(engine, classTsid, activeCopy) : null;
      if (engine.query?.('sharedBogSacDust', targets, engine, classTsid, copy) === true) return 'asked';
    }
    const key = streetKey(engine);
    const out = bogSacDustOutcome({
      targets: targets.length,
      dustedDay: isGranted ? '' : (bogSacByStreet[key]?.day || ''),
      now,
    });
    if (!out.ok) {
      say(engine, out.message, false);
      return out.reason;
    }
    const srv = isGranted ? granted?.bogSac : null;
    const day = srv?.day || out.day;
    const until = srv && Number.isFinite(Number(srv.left)) ? now + Math.max(0, Number(srv.left)) : out.until;
    bogSacByStreet[key] = { day, until };
    say(engine, out.message);
    powderBurst(engine, 'target_effect_powder_extreme', targets);
    if (out.sound) later(2000, () => engine.playSound?.(out.sound, { volume: 0.6 }));
    finishUse(engine, classTsid);
    return `bog:${targets.length}`;
  },
};

function runnerFor(classTsid) {
  const def = POWDERS[classTsid];
  if (!def) return null;
  if (def.fecundity) return RUNNERS.fecundity;
  if (def.buffId) return RUNNERS.hallowed;
  return RUNNERS[classTsid] || null;
}

/** Run a powder's verb (also the QA autoplay and tests). */
export function runPowder(engine, classTsid, copy = null) {
  const def = POWDERS[classTsid];
  if (!def || countItem(engine.inv, classTsid) < 1) return null;
  if (copy != null && activeCopy == null) return withJar(copy, () => runPowder(engine, classTsid));
  const button = powderVerbFor(classTsid, { charges: chargesFor(engine, classTsid), cooldown: engine.hasBuff('fecundity_cooldown') });
  if (!button.enabled) {
    engine.toast?.(button.reason, 2400);
    return null;
  }
  // Multiplayer: Scatter and Sprinkle reach the street; the server says who first (powder_spread).
  if (SPREAD_POWDERS.has(classTsid) && ensureMp(engine)?.state === 'online') {
    if (asking) return null;
    asking = classTsid;
    // The jar picked: the ledger uses that one's charge (its place in pack order).
    askingCopy = keepsCopies(engine, classTsid) ? verbCopy(engine, classTsid, activeCopy) : null;
    mpc.send('powder_spread', { cls: classTsid, ...(askingCopy != null && askingCopy >= 0 ? { k: askingCopy } : {}) });
    last = `${classTsid}:asked`;
    mpNote(engine, last);
    publish(engine);
    return last;
  }
  // G1306: a powder that reaches the street is not run on this page's own rules while it cannot reach it.
  if (SPREAD_POWDERS.has(classTsid) && sharedOffline(ensureMp(engine))) {
    engine.toast?.(offlineLine(mpc), 2400);
    last = `${classTsid}:offline`;
    mpNote(engine, last);
    publish(engine);
    return null;
  }
  last = `${classTsid}:${runnerFor(classTsid)(engine, classTsid)}`;
  publish(engine);
  return last;
}

// ---------------------------------------------------------------------------
// Multiplayer (G327): powders that spread to the other players on the street
// ---------------------------------------------------------------------------

let mpc = null;
let asking = '';
let askingCopy = null;

/** Run `fn` with the verb aimed at one jar (null: the one in use). */
function withJar(copy, fn) {
  const was = activeCopy;
  activeCopy = copy == null ? null : copy;
  try {
    return fn();
  } finally {
    activeCopy = was;
  }
}

function ensureMp(engine) {
  if (mpc) return mpc;
  if (engine?.mode !== 'multiplayer') return null;
  const c = engine.query?.('realtimeClient');
  if (c) attachMp(engine, c);
  return mpc;
}

function mpNote(engine, s) {
  engine.setData?.('powderMp', s);
}

function remoteAt(id) {
  const r = globalThis.groddleRealtime?.remotes?.get?.(Number(id))?.root;
  return r && !r.destroyed ? { x: r.x, y: r.y } : null;
}

let activeSparkle = null;

/** G379 sparkle_powder.js 330-337: the sparkle over the whole window, 6 s, 3 s after the sprinkle. */
function sparkleWindow(engine) {
  const use = OVERLAY_USES.overlay_sparkle_powder;
  later(use.delayMs, () => {
    const root = globalThis.document?.getElementById?.('game-root');
    if (!root) return;
    if (activeSparkle) {
      activeSparkle.stop();
      activeSparkle.canvas?.remove?.();
      activeSparkle = null;
    }
    const { rect, wh } = windowOverlayFit(root.clientWidth, root.clientHeight, use.size);
    const h = playWindowOverlay('overlay_sparkle_powder', { rect, wh, durationMs: use.durationMs, loop: use.loop });
    activeSparkle = h;
    h?.done?.finally?.(() => { if (activeSparkle === h) activeSparkle = null; });
    engine.setData?.('powderSparkle', 'overlay_sparkle_powder');
  });
}

/** The sneeze over a player (pc_overlay overlay_sneezing_powder, 300 x 300, 110 px up). */
function sneezeOverlay(engine, at) {
  let spot = at();
  const layer = engine.fxLayer || engine.entityLayer;
  if (!engine.PIXI || !layer || !spot) return;
  playSheetOverlay(engine.PIXI, 'overlay_sneezing_powder', {
    layer,
    // A pc_overlay stands (center bottom) 110 px above the feet, following them; where they were if they left.
    at: () => {
      spot = at() || spot;
      return { x: spot.x, y: spot.y + POWDER_MP.SNEEZE_DY };
    },
    wh: POWDER_MP.SNEEZE_WH,
    durationMs: POWDER_MP.SNEEZE_MS,
    loop: false,
    zIndex: 70,
  });
}

function attachMp(engine, c) {
  mpc = c;
  c.on('msg:powder_spread', (m) => onSpread(engine, m));
  c.on('msg:powder_caught', (m) => onCaught(engine, m));
  c.on('msg:powder_sneeze', (m) => onSneeze(engine, m));
  c.on('state', ({ state }) => {
    if (state !== 'online') asking = '';
  });
}

/** The server's answer to Scatter / Sprinkle: run the jar (as solo) and count the badge, or refuse. */
function onSpread(engine, m) {
  const cls = String(m.cls || '');
  if (!SPREAD_POWDERS.has(cls) || asking !== cls) return;
  asking = '';
  if (!m.ok) {
    // G335 slice 5: the ledger's refusal (no jar, or no answer) comes with its own words.
    const line = m.message && (m.why === 'no_item' || m.why === 'no_answer') ? String(m.message) : powderRefusedLine(cls, m.why);
    say(engine, line, false);
    const sound = powderRefusedSound(cls, m.why);
    if (sound) engine.playSound?.(sound, { volume: 0.6 });
    if (cls === 'sneezing_powder' && m.why === 'crowd') {
      // naughtySplanking (players/player.js 2936-2970): three drops of 10 mood, 3.5 s apart.
      for (let i = 1; i <= POWDER_MP.SPLANK_DROPS; i += 1) {
        later(i * POWDER_MP.SPLANK_MS, () => {
          loseMood(engine.pc, POWDER_MP.SPLANK_MOOD);
          engine.updateHud?.();
        });
      }
    }
    last = `${cls}:refused:${m.why || ''}`;
    mpNote(engine, last);
    publish(engine);
    return;
  }
  if (countItem(engine.inv, cls) < 1) return;
  // G335 slice 5: the server used this charge through the site's ledger first; the jar holds what it left.
  granted = m.use && typeof m.use === 'object' ? { classTsid: cls, use: m.use } : null;
  const jar = askingCopy != null && askingCopy >= 0 && askingCopy < countItem(engine.inv, cls) ? askingCopy : null;
  askingCopy = null;
  try {
    last = `${cls}:${withJar(jar, () => runnerFor(cls)(engine, cls))}:${Number(m.players) || 0}`;
  } finally {
    granted = null;
  }
  for (const [counter, amount] of counterRows(m.counters)) engine.achievement(counter, amount);
  mpNote(engine, last);
  publish(engine);
}

/** Someone else's powder reached you. */
function onCaught(engine, m) {
  const cls = String(m.cls || '');
  const name = String(m.from?.name || '');
  if (cls === 'sneezing_powder') {
    // catalog_buffs.js 2411: Sneezing, 21 s; its sneezes come from the server (powder_sneeze).
    engine.applyBuff?.('sneezing');
    say(engine, powderCaughtLine(cls, name));
  } else if (cls === 'sparkle_powder') {
    // sparkle_powder.js 324: metabolics_add_mood(20) for each of the others.
    const pc = engine.pc;
    let granted = 0;
    if (pc) granted = Math.round(gainMetabolic(pc, 'mood', POWDER_MP.SPARKLE_MOOD));
    say(engine, powderCaughtLine(cls, name, granted));
    sparkleWindow(engine);
    engine.updateHud?.();
    engine.save?.();
  } else return;
  mpNote(engine, `caught:${cls}:${name}`);
}

/** A sneeze on the street: yours (the sound, the line, at the last one the bean) or another player's overlay. */
function onSneeze(engine, m) {
  const id = Number(m.id) || 0;
  const mine = id && id === Number(mpc?.me?.id);
  if (mine) {
    const pl = engine.player;
    engine.playSound?.('SNEEZING_AHCHOO', { volume: 0.7 });
    sneezeOverlay(engine, () => (engine.player ? { x: engine.player.x, y: engine.player.y } : null));
    if (m.last) {
      say(engine, POWDER_MP_TEXT.lastSneeze);
      // Sneezing on_remove: location.createItem('bean_plain', 1, pc.x, pc.y).
      if (pl) engine.dropWorldStack?.('bean_plain', 1, pl.x, pl.y - 1);
    } else engine.pushActivity?.(POWDER_MP_TEXT.sneeze);
    mpNote(engine, `sneeze:me${m.last ? ':last' : ''}`);
    return;
  }
  if (!id || engine.query?.('realtimeHidden', id)) return;
  sneezeOverlay(engine, () => remoteAt(id));
  mpNote(engine, `sneeze:${id}${m.last ? ':last' : ''}`);
}

function setupDemo(engine) {
  if (demoDone || engine.param?.('powderdemo') !== '1') return;
  demoDone = true;
  for (const classTsid of Object.keys(POWDERS)) {
    if (countItem(engine.inv, classTsid) < 1) addItem(engine.inv, classTsid, 1);
  }
  engine.removeBuff?.('fecundity_cooldown');
  engine.setData?.('powderDemo', '1');
  engine.refreshPack?.();
  const auto = engine.param?.('powderautoplay');
  if (auto && POWDERS[auto]) later(1500, () => runPowder(engine, auto));
}

export const powdersFeature = {
  id: POWDERS_FEATURE_ID,

  init() {
    ensureItem(BOG_SAC_POWDER, { ...BOG_SAC_ITEM, tags: [...BOG_SAC_ITEM.tags] });
  },

  /** #1751: a street's Bog Sac Powder counts down in the buff strip while it lasts, for everyone there. */
  buffStripRows(engine, now = Date.now()) {
    const state = bogSacFor(engine);
    if (!bogSacStateActive(state, now)) return [];
    return [{
      classTsid: BOG_SAC_POWDER,
      sourceItem: BOG_SAC_POWDER,
      def: { classTsid: BOG_SAC_POWDER, name: 'Bog Sac Powder', desc: POWDER_TEXT.bogSacStrip, isTimer: true, itemClass: BOG_SAC_POWDER },
      appliedAt: 0,
      expiresAt: state.until,
      activated: true,
    }];
  },

  /** Harvest yield multiplier for Mortar Barnacles and Jellisacs on the current street (I554). */
  bogSacMultiplier(classId, engine, now = Date.now()) {
    return bogSacMultiplierFor(classId, bogSacFor(engine), now);
  },

  /** Online snapshot or street broadcast for Bog Sac Powder (street-objects-feature). */
  bogSacSynced(street, info, engine, { broadcast = false, byName = '' } = {}) {
    const key = String(street || streetKey(engine));
    const now = Date.now();
    if (!info || !info.day) {
      delete bogSacByStreet[key];
    } else {
      const left = Math.max(0, Number(info.left) || 0);
      bogSacByStreet[key] = { day: String(info.day), until: left > 0 ? now + left : 0 };
      if (broadcast && left > 0 && engine) {
        const targets = bogSacTargets(engine);
        powderBurst(engine, 'target_effect_powder_extreme', targets);
        later(2000, () => engine.playSound?.('EFFECT_EXTREME', { volume: 0.6 }));
        say(engine, POWDER_TEXT.bogSacOther(byName));
      }
    }
    if (engine) publish(engine);
    return true;
  },

  onStreetEnter(street, engine) {
    setupDemo(engine);
    publish(engine);
  },

  onTick(dtMs, now, engine) {
    if (engine?.mode === 'multiplayer' && !mpc) ensureMp(engine);
    if (!pending.length) return;
    const due = pending.filter((p) => p.at <= now);
    if (!due.length) return;
    pending = pending.filter((p) => p.at > now);
    for (const p of due) p.fn();
  },

  onStreetClear() {
    // Effects scheduled for the street you left do not follow you.
    pending = [];
  },

  onEvent(counter, amount, engine) {
    if (counter === 'buff_tick:no_no_powder') {
      // catalog_buffs.js:1487 (on_tick): Dragon Chaser.
      if (dragonChased(noNo.startAt) && !(engine.unlockedAchievements || []).includes('dragon_chaser')) {
        engine.achievement('powders:dragon_chaser', 1);
      }
    } else if (counter === 'buff_expired:no_no_powder') {
      // no_no_powder on_remove: the crash, halved after the first sniff today.
      engine.applyBuff('no_no_powder_crash', { durationSec: noNoCrashSeconds(sniffsToday()) });
    } else if (counter === 'buff_expired:no_no_powder_crash') {
      // no_no_powder_crash on_remove: no rush running, so croak (hell.js croaks at zero energy).
      if (!engine.hasBuff('no_no_powder')) {
        noNo.startAt = 0;
        forceMetabolic(engine.pc, 'energy', 0);
        engine.updateHud?.();
        engine.save?.();
      }
    }
    publish(engine);
  },

  packVerbs(classTsid, engine, opts = {}) {
    if (!POWDERS[classTsid] || countItem(engine.inv, classTsid) < 1) return [];
    return [powderVerbFor(classTsid, { charges: chargesFor(engine, classTsid, opts?.copy ?? null), cooldown: engine.hasBuff('fecundity_cooldown') })];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (!POWDERS[classTsid] || POWDERS[classTsid].verb !== verbId) return false;
    runPowder(engine, classTsid, opts?.copy ?? null);
    return true;
  },

  /**
   * G335: the server's go-ahead for a jar used on shared trees (street-objects-feature, on
   * obj_dust_used): the verb runs now with the charges the ledger left (use: { op, c, left, spent },
   * or null when the server has no ledger and the jar is this page's own word).
   */
  powderUseGranted(classTsid, use, engine, copy = null, extra = null) {
    if (!POWDERS[classTsid] || !engine || countItem(engine.inv, classTsid) < 1) return null;
    granted = { classTsid, use: use && typeof use === 'object' ? use : null, bogSac: extra?.bogSac || null };
    const jar = Number.isInteger(copy) && copy >= 0 && copy < countItem(engine.inv, classTsid) ? copy : null;
    try {
      last = `${classTsid}:${withJar(jar, () => runnerFor(classTsid)(engine, classTsid))}:granted`;
    } finally {
      granted = null;
    }
    publish(engine);
    return true;
  },

  save() {
    // version 2: each jar's charges are saved with the pack's tools (js/tools.js).
    return { version: 2, charges: { ...charges }, noNo: { ...noNo }, bogSac: pruneBogSac(bogSacByStreet) };
  },

  restore(slice, engine) {
    lastEngine = engine || lastEngine;
    charges = {};
    // An older save's one count per class is the first jar's (the one a verb used); other jars are full.
    for (const [k, v] of Object.entries(slice?.charges || {})) {
      const n = Math.floor(Number(v));
      if (!(POWDERS[k]?.maxCharges && n > 0 && n < POWDERS[k].maxCharges)) continue;
      if (keepsCopies(engine, k)) migrateClassValue(engine.toolState, k, n);
      else charges[k] = n;
    }
    const s = slice?.noNo || {};
    noNo = { day: String(s.day || ''), sniffs: Math.max(0, Math.floor(Number(s.sniffs) || 0)), startAt: Math.max(0, Number(s.startAt) || 0) };
    bogSacByStreet = pruneBogSac(slice?.bogSac);
    pending = [];
  },

  /** Tests. */
  _state() {
    return { charges: chargesView(lastEngine), noNo, bogSac: { ...bogSacByStreet }, pending: pending.length, last };
  },
  _attachMp(engine, client) {
    attachMp(engine, client);
  },
  _reset() {
    mpc = null;
    asking = '';
    granted = null;
    charges = {};
    noNo = { day: '', sniffs: 0, startAt: 0 };
    bogSacByStreet = {};
    pending = [];
    last = '';
    demoDone = false;
  },
  _flush(now = Infinity) {
    this.onTick(0, now);
  },
};
