/**
 * Teleportation as a feature module (see js/feature-host.js).
 *
 * Rules live in js/teleportation.js; this file binds them to the world:
 * - A Teleportation card in the Map panel (host mapCards hook) lists the
 *   player's 1-3 points, with Set here and Teleport buttons, the energy cost
 *   and the cooldown.
 * - Teleportation Scripts in the pack: each is its own copy with its own
 *   destination (js/tools.js row.tags, kind "script"), one to a slot and named
 *   for its street; Read and Teleport act on the one picked (host packVerbs
 *   hook). Paper gains Create Teleportation Script at Teleportation IV with
 *   Penpersonship and a Quill.
 * - Every jump asks the host travelGate first, so the Hell feature's rules
 *   hold: the dead only move within Naraka, nobody teleports into Naraka, and
 *   Pooped blocks teleporting.
 * - A quest room (features/quest-instances-feature.js) can be teleported out of, as Glitch
 *   allowed: teleportation_can_teleport (players/inc_teleportation.js 126-171) checks only
 *   the target, and teleportation_teleport 362-366 leaves the instance (instances_left with
 *   no_auto_return) so you land on the target; arriving outside runs the quest's
 *   onExitLocation (quests/quest_scripting.js 11-20), which fails an unfinished quest
 *   (btc_room_3.js 67-76), as the room's Leave does. Saving a point there stays refused
 *   (can_set_target 313), as does summoning (can_summon 777). A Party Space can be teleported
 *   out of the same way (its party goes on; its teleporter takes you back in). So can another
 *   player's home street, house or Tower floor on a visit (G1226, #648): teleportation_can_teleport
 *   never asks where you stand, only the target (219-262), and teleportation_teleport 371-377 lands
 *   a visitor going home outside it; the visit ends as any trip off it does. The other places
 *   the game holds you (races, Paradise, the older rooms in game.js) keep their own exits.
 * - The jump plays the avatar's hit1 for one second (playHitAnimation('hit1', 1000)
 *   before teleportToLocationDelayed, G892); 500 ms in (that function's own timer,
 *   players/player.js 516-528) engine.enter() lands on the saved x/y, the arm finishing
 *   under the loading card.
 *
 * - Summons (Teleportation V, multiplayer): js/summon-mp.js and
 *   features/summon-mp-feature.js ask here (teleportSummon): 'check' is the
 *   summoner's teleportation_can_summon, 'pay' spends one of the day's two and
 *   its energy once the target said yes, 'arrive' is the target's hit1 and
 *   landing beside the summoner.
 *
 * Source gaps: Teleportation Tokens were a paid web currency, so token map
 * teleports and the summonses past the day's two are not offered. #2176 / I1353:
 * imbuing a Teleportation Script is offered under Teleportation IV for the
 * writer's standard teleport energy cost so any recipient can use it for free.
 * The remake's Map already travels freely between loaded streets, so Teleportation
 * IV's map teleports add nothing there; IV's new power here is writing and
 * imbuing scripts. The script's free-text note is collected when writing. I476 (ours): a saved point has a note of its own on the Map's card, up to
 * 60 characters, for the player only; it goes when the point moves to another street.
 *
 * QA: ?autostart=1&teleportdemo=1 (optional &teleportrank=1..5) learns
 * Teleportation, sets point 1 on the first street, walks you to Sylvan Grove
 * and opens the Map; &teleportautoplay=1 then teleports home.
 * ?teleportdemo=script learns Teleportation IV + Penpersonship with a Quill and
 * Paper and stays put (click Paper in the pack); &teleportautoplay=1 writes a
 * script, travels away and reads it home.
 * &teleportfx=hold holds the departure's hit1 (and the jump) for a screenshot.
 * Canvas data: teleportRank, teleportPoints, teleportCooldown, teleportPhase,
 * teleportLast, teleportScripts (each copy's street, - for one with none), teleportEnergyCost,
 * teleportSummons (summonses today).
 */

import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { canUseTool, copyForVerb, copyTag, copyTags, setCopyTag, takeToolCopy, useToolCondition } from '../tools.js?v=b7d8e78e';
import {
  PAPER_CLASS,
  QUILL_CLASS,
  QUILL_ITEM,
  SCRIPT_CLASS,
  SCRIPT_ITEM,
  TELEPORT_HIT_ANIMATION_MS,
  TELEPORT_MOVE_DELAY_MS,
  TELEPORT_TEXT,
  adoptScripts,
  canCreateScript,
  canImbueScript,
  canMapTeleport,
  canSummon,
  createScript,
  imbueScript,
  listTargets,
  mapTeleport,
  maxTargets,
  normalizeTeleportState,
  paySummon,
  rollTeleportDay,
  scriptFromTag,
  scriptLabel,
  scriptTag,
  setTarget,
  setTargetNote,
  TARGET_NOTE_MAX,
  teleportEnergyCost,
  teleportRank,
  teleportToPoint,
  useScript,
} from '../teleportation.js?v=f2b7d6a2';
import { energyMax, forceMetabolic, loseEnergy, topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { COPY_TAG_RULES } from '../copy-tags.js?v=4883dc8f';
import { openNoteView } from '../note-view.js?v=2c43f4c5';
import { HOME_STREET_TSID } from '../homes.js?v=25fc3f8b';
import { readVisitScene } from '../neighbours-mp.js?v=e6fce431';
import { markOff } from '../ui/why-off.js?v=98613a13';

export const TELEPORT_FEATURE_ID = 'teleportation';
/** inc_teleportation.js 920-937: the cost is a share of your own energy tank (metabolics_get_max_energy). */
const tankOf = (engine) => energyMax(engine?.pc);
const NARAKA_HUB_ID = '40';
const DEMO_AWAY_STREET = 'GCR10NQRPKJ16H6'; // Sylvan Grove, Groddle Forest
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const NO_EXIT = 'This place has its own way out. Teleporting will have to wait.';

let state = normalizeTeleportState();
let pending = null; // { target, events, label, startedAt }
let arrival = null; // { target, events, label } while engine.enter() runs
let engineRef = null;
let lastReconcile = 0;
let demo = { stage: 'idle', at: 0 };

const dayKey = () => getGameDayKey();

function learned(engine) {
  return engine.learnedSkills || [];
}

function here(engine) {
  const street = engine.street || {};
  // inc_teleportation.js 49-64: in your own home the point keeps the street the door is on (your
  // home street), where a teleport there lands you (game.js streetTripTo goes home for it).
  if (engine.homeContext?.().inHome && engine.streetTsid !== HOME_STREET_TSID) {
    return { tsid: HOME_STREET_TSID, label: street.label || 'Your home', hubId: '', hubName: '' };
  }
  return {
    tsid: engine.streetTsid,
    x: Math.round(engine.player?.x || 0),
    y: Math.round(engine.player?.y || 0),
    label: street.label || engine.streetTsid,
    hubId: String(street.hubId || ''),
    hubName: street.hubName || '',
  };
}

function placeLabel(target) {
  if (!target) return '';
  return `${target.label || target.tsid}${target.hubName ? `, ${target.hubName}` : ''}`;
}

/**
 * inc_teleportation.js 322-328: only a home you do not own is refused (your own is homeContext's
 * inHome, never someone else's), as are rooms with their own way out and Naraka.
 */
function unsavable(engine, { script = false } = {}) {
  return Boolean(
    engine.transientInstance() || String(engine.street?.hubId || '') === NARAKA_HUB_ID ||
    // G887: the instance copies the remake keeps as plain streets (a quest room's street, a practice
    // street, a colour level): can_set_target 313 refused any instance, and a point there was a way
    // back onto a street with no road out (quest-instances-feature instanceStreet).
    engine.query?.('instanceStreet', engine.streetTsid, engine) === true ||
    // Ours: a script is handed to others, and RH_HOME_EXT is each reader's own home, so none is written at home.
    (script && engine.homeContext?.().inHome)
  );
}

function quillWorking(engine) {
  return countItem(engine.inv, QUILL_CLASS) > 0 && canUseTool(engine.toolState, QUILL_CLASS, 1).ok;
}

/**
 * can_teleport 288: isRooked() (the player's own Rooked!, items/include/rook.js 9-11, 52-53) or the
 * Rook Recovery after it. Every jump asks it (jumpCtx), a summons as well (summonCtx).
 */
const rooked = (engine) => Boolean(engine.hasBuff?.('rooked') || engine.hasBuff?.('rooked_recovery'));

function jumpCtx(engine) {
  return {
    rooked: rooked(engine),
    learned: learned(engine),
    now: Date.now(),
    energy: engine.pc.energy,
    tank: tankOf(engine),
    currentTsid: engine.streetTsid,
    fromHubId: String(engine.street?.hubId || ''),
    exists: (tsid) => engine.streetExists(tsid),
    teleporting: Boolean(pending || arrival),
  };
}

/**
 * The summoner's side of teleportation_can_summon (js/teleportation.js canSummon): dead, Pooped,
 * Contraband, a Rook attack, and where they stand: a quest room or any place the game holds them
 * in, but a Party Space (main.js:3899), is "You can't summon people here." (776-797). A home
 * (799-806, G668): online, your own home and someone's home street or Tower floor take a
 * summons, and from someone else's house the friend goes to its front door (neighbours-mp-feature
 * summonHomePlace); solo has no summons, and any home answers 'them' as before.
 */
function summonCtx(engine, opts = {}) {
  const partyHere = engine.query?.('summonPartySpace', 'here', engine) === true;
  const home = engine.mode === 'multiplayer' ? engine.query?.('summonHomePlace', engine) : null;
  const place = typeof home === 'string' ? home : engine.homeContext?.().inHome ? 'them' : engine.transientInstance() && !partyHere ? 'here' : '';
  return {
    ...jumpCtx(engine),
    dead: engine.query?.('isDead') === true,
    pooped: Boolean(engine.hasBuff?.('pooped')),
    contraband: Boolean(engine.hasBuff?.('dont_get_caught')),
    asking: Boolean(opts.asking),
    place,
    party: Boolean(opts.party),
  };
}

/** The summoned player's side of teleportation_summon 673-676: hit1, then the summoner's street. */
function arriveSummoned(engine, opts = {}) {
  const tsid = String(opts.street || '');
  if (!tsid || pending || arrival || !engine.streetExists(tsid)) return false;
  // Lane cmds: not onto a street still being built for you (the summoner may stand on one they had stood on before).
  if (engine.travelGate?.(tsid, { via: 'summoned' })?.ok === false) return false;
  const x = Number(opts.x);
  const y = Number(opts.y);
  const target = {
    tsid,
    label: String(opts.label || tsid),
    hubName: '',
    ...(Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {}),
  };
  engine.closeMap();
  engine.setData('teleportLast', `summoned:${tsid}`);
  // 676: achievements_increment('teleportation_others', 'summonee').
  pending = { target, events: [{ counter: 'teleportation_others:summonee', amount: 1 }], label: placeLabel(target), startedAt: Date.now() };
  playWarpHit(engine);
  publish(engine);
  return true;
}

/** Every script's own words, in pack order (none held: no row is made for them). */
function heldTags(engine) {
  return engine.toolState && countItem(engine.inv, SCRIPT_CLASS) > 0 ? copyTags(engine.toolState, SCRIPT_CLASS) : [];
}

/** The script a verb is about: the one picked in the pack, else the first. -1 when none is held. */
function scriptCopy(engine, copy = null) {
  return engine.toolState ? copyForVerb(engine.toolState, SCRIPT_CLASS, copy) : -1;
}

function scriptAt(engine, at) {
  return at >= 0 ? scriptFromTag(copyTag(engine.toolState, SCRIPT_CLASS, at)) : null;
}

/** A script just made or given: the new copy (the last) takes its words. */
function addScript(engine, script) {
  addItem(engine.inv, SCRIPT_CLASS, 1);
  setCopyTag(engine.toolState, SCRIPT_CLASS, countItem(engine.inv, SCRIPT_CLASS) - 1, scriptTag(script));
}

/**
 * Destinations from before each script kept its own (js/teleportation.js adoptScripts): a script
 * with none takes one, on load and whenever one comes back up from where an older save left it.
 */
function settleScripts(engine) {
  if (!engine?.toolState || (!state.scripts.length && !state.looseScripts.length)) return;
  const held = heldTags(engine);
  const out = adoptScripts(state, held);
  state = out.state;
  out.tags.forEach((tag, i) => {
    if (tag !== held[i]) setCopyTag(engine.toolState, SCRIPT_CLASS, i, tag);
  });
}

function publish(engine) {
  engine.setData('teleportRank', String(teleportRank(learned(engine))));
  engine.setData(
    'teleportPoints',
    listTargets(state, learned(engine)).map((row) => `${row.id}:${row.target?.tsid || '-'}`).join(',')
  );
  engine.setData('teleportCooldown', String(Math.max(0, Math.ceil((state.cooldownUntil - Date.now()) / 1000))));
  engine.setData('teleportPhase', pending ? 'warp' : arrival ? 'arriving' : 'idle');
  engine.setData('teleportScripts', heldTags(engine).map((t) => t?.tsid || '-').join(','));
  engine.setData('teleportEnergyCost', String(teleportEnergyCost(learned(engine), tankOf(engine)) ?? 0));
  engine.setData('teleportSummons', String(state.summonsToday || 0));
  if (engine.param('teleportdemo')) engine.setData('teleportDemo', demo.stage);
}

/* ------------------------------------------------------------------ */
/* Warp visuals                                                        */
/* ------------------------------------------------------------------ */

/**
 * G892: a jump is the avatar's own hit1 for one second, nothing drawn round it:
 * players/inc_teleportation.js 399 (point), 528 (map) and 674 (the summoned
 * player) call playHitAnimation('hit1', 1000) before teleportToLocationDelayed,
 * and player.js 2000-2011 sends only that play_hit to the client. (Before: a
 * lavender beam with rising sparkles while the avatar faded, and a star float on
 * arrival, which Glitch never had.)
 */
function playWarpHit(engine) {
  engine.playHit?.('hit1', TELEPORT_HIT_ANIMATION_MS);
  engine.setData('teleportHit', 'hit1');
}

/* ------------------------------------------------------------------ */
/* Jumps                                                               */
/* ------------------------------------------------------------------ */

/** A quest room the jump will leave (quest-instances-feature questRoomHere), else null. */
const questRoomHere = (engine) => engine.query?.('questRoomHere', engine) || null;

/** G1226 (#648): standing on a visit to someone's home (MPH_<owner>, its house _IN, a Tower floor _T<n>), which a jump leaves. */
const homeVisitHere = (engine) => readVisitScene(engine.streetTsid) != null;

/**
 * Held where teleporting waits: any instance but a quest room, a Party Space or a home visit, which
 * a jump leaves (header; teleportation_teleport 362-366 leaves any instance, and
 * teleportation_can_teleport checks only the target: inc_teleportation.js 777 refuses only
 * summoning from a party).
 */
const noExit = (engine) => engine.transientInstance() && !questRoomHere(engine) && engine.query?.('partyHoldHere', engine) !== true && engine.query?.('placeHoldLeavesFree', engine) !== true && !homeVisitHere(engine) && engine.sceneLeavesFree?.() !== true;

/** Shared checks before any jump: held places, then the host travel gate. */
function preflight(engine, target) {
  if (pending || arrival) return { ok: false, msg: 'You are already teleporting.' };
  if (noExit(engine)) return { ok: false, msg: NO_EXIT };
  if (target?.tsid) {
    // via 'teleport': teleportation_can_teleport (players/inc_teleportation.js 126, 219-223) refuses a street still being built.
    // leavesQuestRoom: the quest room's own travel gate lets a teleport go (land leaves it first).
    const gate = engine.travelGate(target.tsid, { via: 'teleport', leavesQuestRoom: true });
    if (!gate.ok) return { ok: false, msg: gate.msg || 'You cannot teleport right now.' };
  }
  return { ok: true };
}

function launch(engine, out, how) {
  // R46: what the jump took, to give back should its trip fail (land).
  const before = { state, energy: Number(engine.pc.energy) || 0 };
  state = out.state;
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  if (out.energyCost) loseEnergy(engine.pc, out.energyCost);
  const spent = { state: before.state, energy: Math.max(0, before.energy - (Number(engine.pc.energy) || 0)) };
  engine.updateHud();
  engine.closeMap();
  engine.pushActivity(
    `You begin to teleport to ${placeLabel(out.target)}.${out.energyCost ? ` -${out.energyCost} energy` : ''}`
  );
  engine.setData('teleportLast', `${how}:${out.target.tsid}:e${out.energyCost || 0}`);
  pending = { target: out.target, events: out.events, label: placeLabel(out.target), startedAt: Date.now(), spent };
  playWarpHit(engine);
  engine.save();
  publish(engine);
}

function teleportPoint(engine, id) {
  const target = state.targets[id];
  const pre = preflight(engine, target);
  if (!pre.ok) return engine.toast(pre.msg), false;
  const out = teleportToPoint(state, id, jumpCtx(engine));
  if (!out.ok) return engine.toast(out.error), false;
  launch(engine, out, `point${id}`);
  return true;
}

/** The Map's street menu: a street you clicked, with what the map knows of it. */
function mapTarget(opts = {}) {
  return { tsid: String(opts.tsid || ''), label: opts.label || '', hubId: String(opts.hubId || ''), hubName: opts.hubName || '' };
}

function mapCtx(engine, target) {
  return { ...jumpCtx(engine), visited: (engine.visitedStreets?.() || []).includes(target.tsid) };
}

/** "Teleport Here" from the Map (teleportation_map_teleport). */
function teleportFromMap(engine, opts) {
  const target = mapTarget(opts);
  const pre = preflight(engine, target);
  if (!pre.ok) return engine.toast(pre.msg), false;
  const out = mapTeleport(state, target, mapCtx(engine, target));
  if (!out.ok) return engine.toast(out.error), false;
  launch(engine, out, 'map');
  return true;
}

function setPoint(engine, id, note = undefined) {
  const out = setTarget(state, id, { ...here(engine), note }, { learned: learned(engine), unsavable: unsavable(engine) });
  if (!out.ok) return engine.toast(out.error), false;
  state = out.state;
  for (const event of out.events) engine.achievement(event.counter, event.amount);
  engine.pushActivity(`Teleportation Point ${id} set: ${placeLabel(out.target)}.`);
  engine.toast(`Teleportation location set to ${placeLabel(out.target)}`, 2200); // TeleportationManager.as 78
  engine.save();
  publish(engine);
  return true;
}

/** teleportation_script.js readScript: the one picked (#1667: reflect Teleportation I skill). */
function readScript(engine, copy = null) {
  const script = scriptAt(engine, scriptCopy(engine, copy));
  const hasTp1 = learned(engine).includes('teleportation_1');
  // TeleportationScriptDialog.as buildBase: the note stands under where it goes, on the script's own paper (I803).
  if (script?.note) {
    const report = engine.mode === 'multiplayer' && globalThis.groddleBugReport?.open;
    const shown = openNoteView({
      kicker: scriptLabel({ imbued: script.imbued }),
      title: script.title,
      body: script.note,
      byline: scriptRule(script, hasTp1),
      extra: report ? [{ label: SCRIPT_NOTE.report, title: SCRIPT_NOTE.reportTip, onClick: () => globalThis.groddleBugReport.open('new') }] : [],
    });
    if (shown) return;
  }
  engine.prompt({
    kicker: 'Teleportation Script',
    title: script ? script.title : 'Where does it go?',
    text: !script
      ? 'The ink on this one is too smudged to read.'
      : scriptRule(script, hasTp1),
  });
}

function scriptRule(script, hasTp1) {
  if (script.imbued) return 'One way, one use. Someone already paid for this ride: no energy, and no skill needed.';
  return hasTp1
    ? 'One way, one use. Choose Teleport in its menu to go there.'
    : "One way, one use. Without Teleportation I you can't read the incantation aloud.";
}

/** The words of the paper that asks for a script's note (I803). */
export const SCRIPT_NOTE = Object.freeze({
  where: 'Where it goes',
  label: 'Add a note, if you like',
  hint: "Whoever reads the script sees it. It can't be changed later.",
  create: 'Create Script', // TeleportationScriptDialog.as create_bt
  report: 'Report',
  reportTip: 'Tell the team about this note',
});

/**
 * paper.js create_script opened the client's TeleportationScriptDialog on where you stood, with room for a note of 180
 * characters before Create Script (TeleportationScriptDialog.as 41-42, onCreateClick). Nothing is spent until then.
 */
function askScript(engine) {
  const place = here(engine);
  const check = canCreateScript(state, scriptCtx(engine));
  if (!check.ok) return engine.toast(check.error || 'You cannot write a script here.'), false;
  const paper = openNoteView({
    kicker: 'Teleportation Script',
    startEdit: true,
    about: { label: SCRIPT_NOTE.where, text: [place.label || place.tsid, place.hubName].filter(Boolean).join(', ') },
    bodyLabel: SCRIPT_NOTE.label,
    hint: SCRIPT_NOTE.hint,
    saveLabel: SCRIPT_NOTE.create,
    maxBody: COPY_TAG_RULES.script.note,
    onSave: (title, note) => {
      writeScript(engine, { place, note });
      return true;
    },
  });
  // No page (tests): written straight away, as with an empty note.
  return paper ? true : writeScript(engine);
}

function scriptCtx(engine) {
  return {
    learned: learned(engine),
    paper: countItem(engine.inv, PAPER_CLASS),
    quillWorking: quillWorking(engine),
    unsavable: unsavable(engine, { script: true }),
    now: Date.now(),
  };
}

function writeScript(engine, { place = here(engine), note = '' } = {}) {
  const out = createScript(state, place, { ...scriptCtx(engine), note });
  if (!out.ok) return engine.toast(out.error || 'You cannot write a script here.'), false;
  removeItem(engine.inv, PAPER_CLASS, out.costs.paper);
  const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
  loseEnergy(engine.pc, out.costs.energy); // G289 loss gate
  state = out.state;
  addScript(engine, out.script);
  for (const event of out.events) engine.achievement(event.counter, event.amount);
  engine.pushActivity(`${out.script.title}. ${out.message} -1 energy`);
  if (wear?.msg) engine.pushActivity(wear.msg);
  // items/teleportation_script.js 434-441: prompts_add timeout 15, no timeout_value (G198).
  engine.prompt({ kicker: 'Teleportation Script', title: out.script.title, text: out.message, timeout: 15 });
  engine.updateHud();
  engine.save();
  publish(engine);
  return true;
}

function readAloud(engine, copy = null) {
  const at = scriptCopy(engine, copy);
  const script = scriptAt(engine, at);
  const pre = preflight(engine, script?.destination);
  if (!pre.ok) return engine.toast(pre.msg), false;
  const out = useScript(state, script, jumpCtx(engine));
  if (!out.ok) return engine.toast(out.error), false;
  // This one leaves from its own slot, and its destination with it (the others keep theirs).
  engine.query?.('packTakeUnit', SCRIPT_CLASS, at, 1, engine);
  takeToolCopy(engine.toolState, SCRIPT_CLASS, { copy: at });
  removeItem(engine.inv, SCRIPT_CLASS, 1);
  if (out.vanished) {
    state = out.state;
    // teleportation_script.js 323: stats_add_imagination, iMG only, no XP (inc_stats.js 494-499).
    engine.pc.imagination = (engine.pc.imagination || 0) + out.refundImg;
    engine.pushActivity(out.message);
    engine.updateHud();
    engine.save();
    return true;
  }
  launch(engine, out, 'script');
  return true;
}

/** #2176 / I1353: pay the writer's teleport energy cost up front to imbue this exact script copy. */
function imbueHeldScript(engine, copy = null) {
  const at = scriptCopy(engine, copy);
  const rawTag = at >= 0 ? copyTag(engine.toolState, SCRIPT_CLASS, at) : null;
  const ctx = jumpCtx(engine);
  const check = canImbueScript(state, rawTag, {
    learned: ctx.learned,
    energy: ctx.energy,
    tank: ctx.tank,
    dead: engine.query?.('isDead') === true,
  });
  if (!check.ok) {
    engine.toast(check.error || 'You cannot imbue this script.');
    return false;
  }
  const nextTag = imbueScript(rawTag);
  if (!nextTag) {
    engine.toast('You cannot imbue this script.');
    return false;
  }
  if (check.energyCost) loseEnergy(engine.pc, check.energyCost);
  setCopyTag(engine.toolState, SCRIPT_CLASS, at, nextTag);
  engine.playSound?.('SPARKLE_POWDER', { volume: 0.55 });
  const script = scriptFromTag(nextTag);
  const place = script ? placeLabel(script.destination) : '';
  const msg = place ? `You imbued a Teleportation Script to ${place}.` : TELEPORT_TEXT.scriptImbued;
  engine.pushActivity(`${msg}${check.energyCost ? ` -${check.energyCost} energy` : ''}`);
  engine.toast(msg, 2200);
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
  return true;
}

/** #819: is `street` (the street just entered) the jump's target? A street's G and L names are one street. */
export function arrivedAt(street, target) {
  const key = (tsid) => String(tsid || '').replace(/^[GL]/, '');
  const here = key(street?.tsid);
  return Boolean(here) && here === key(target?.tsid);
}

async function land(engine) {
  const warp = pending;
  pending = null;
  arrival = warp;
  publish(engine);
  try {
    // From a quest room: leave it as its Leave does, landing on the target (header).
    const left = questRoomHere(engine) ? await engine.query('questRoomLeave', engine, { to: warp.target }) : false;
    // #674: teleportToLocationDelayed (inc_teleportation.js 400, 529): TELEPORT_AWAY, or TELEPORT_AWAY_HUB into another hub.
    if (!left && (await engine.enter(warp.target.tsid, { spawnX: warp.target.x, spawnY: warp.target.y, teleport: true })) === false) {
      // R46: the street never loaded (the trip said so): you stay, and the jump's charge and
      // energy come back, since it never took you anywhere.
      arrival = null;
      if (warp.spent) {
        state = warp.spent.state;
        // G970: an undone loss, past both doors (a gain gate must not keep it).
        forceMetabolic(engine.pc, 'energy', (Number(engine.pc.energy) || 0) + warp.spent.energy);
        engine.updateHud();
        engine.save();
      }
      engine.setData('teleportLast', `failed:${warp.target.tsid}`);
      publish(engine);
    }
  } catch (err) {
    console.error(err);
    arrival = null;
    engine.toast('The teleport fizzled.');
    publish(engine);
  }
}

/* ------------------------------------------------------------------ */
/* Map card                                                            */
/* ------------------------------------------------------------------ */

const CARD_CSS = `
.tp-map-card{margin:var(--sp-5) var(--sp-9) var(--sp-7);padding:11px 13px;border:2px solid var(--c-violet-75);border-radius:var(--radius-xl);
  background:radial-gradient(circle at 10% 15%,color-mix(in srgb, var(--surface-bright) 75%, transparent),transparent 30%),linear-gradient(135deg,var(--surface-lilac),var(--c-mauve-89));color:var(--c-violet-39)}
.tp-map-card header{display:flex;align-items:center;gap:var(--sp-5)}
.tp-map-card header img{width:30px;height:30px;object-fit:contain}
.tp-map-card header strong{display:block;font-size:var(--fs-base)}
.tp-map-card header span{display:block;font-size:var(--fs-xs);color:var(--c-violet-55)}
.tp-map-card ol{list-style:none;margin:9px 0 0;padding:0;display:grid;gap:var(--sp-3)}
.tp-map-card li{display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-3) var(--sp-4);padding:var(--sp-3) var(--sp-4);border-radius:var(--radius-md);background:color-mix(in srgb, var(--surface-bright) 55%, transparent)}
.tp-map-card li>div:first-child{flex:1 1 11rem;min-width:min(100%,9rem)}
.tp-map-card li b{display:block;font-size:var(--fs-sm)}
.tp-map-card li span{display:block;font-size:var(--fs-xs);color:var(--c-violet-55);overflow-wrap:break-word}
.tp-map-card .tp-actions{display:flex;flex:0 1 auto;align-items:center;gap:var(--sp-3);max-width:100%}
.tp-map-card .tp-actions>.tp-set{flex:0 1 auto;min-width:0}
.tp-map-card .tp-actions>.content-action-btn{flex:none}
.tp-map-card button{margin:0;white-space:nowrap}
.tp-map-card .tp-set{background:var(--surface-bright);border:1px solid var(--c-violet-75);color:var(--c-violet-44);border-radius:var(--radius-md);padding:5px 9px;font:inherit;font-size:var(--fs-sm);cursor:pointer}
.tp-map-card button[disabled],.tp-map-card button[aria-disabled="true"]{opacity:.5;cursor:not-allowed}
.tp-map-card li .tp-set{white-space:normal;text-align:center}
.tp-map-card ol[hidden]{display:none}
.tp-map-card .tp-note{flex:1 1 100%;display:flex;align-items:center;gap:var(--sp-3);min-width:0;padding:var(--sp-1) var(--sp-3);border:1px solid var(--c-violet-75);border-radius:var(--radius-md);background:var(--surface-bright)}
.tp-map-card .tp-note[hidden],.tp-map-card .tp-note-form[hidden]{display:none}
.tp-map-card .tp-note-words{flex:1 1 auto;min-width:0;font-size:var(--fs-sm);font-style:italic;color:var(--c-violet-39);overflow-wrap:break-word}
.tp-map-card .tp-note-edit{flex:none;padding:var(--sp-1) var(--sp-2);border:0;border-radius:var(--radius-sm);background:none;color:var(--c-violet-44);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);cursor:pointer}
.tp-map-card .tp-note-edit:hover{text-decoration:underline}
.tp-map-card .tp-actions .tp-note-edit{padding:5px var(--sp-2)}
.tp-map-card .tp-note-form{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2) var(--sp-3);margin:0}
.tp-map-card .tp-note-form~.tp-actions{display:none}
.tp-map-card .tp-note-input{flex:1 1 100%;min-width:0;box-sizing:border-box;padding:5px var(--sp-3);border:1px solid var(--c-violet-75);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--text);font:600 var(--fs-sm)/var(--lh-snug) var(--font-ui)}
html.touch-phone .tp-map-card .tp-note-input{font-size:var(--fs-lg)}
.tp-map-card .tp-confirm .tp-note-input{display:block;width:100%;margin:0 0 var(--sp-4)}
.tp-map-card .tp-confirm{margin-top:9px;padding:var(--sp-4);border-radius:var(--radius-md);background:color-mix(in srgb, var(--surface-bright) 55%, transparent)}
.tp-map-card .tp-confirm strong{display:block}
.tp-map-card .tp-confirm p{margin:var(--sp-2) 0 var(--sp-4);font-size:var(--fs-sm)}
.tp-map-card .tp-confirm-actions{display:flex;gap:var(--sp-3);flex-wrap:wrap}
`;

function ensureCss() {
  if (document.getElementById('tp-map-card-css')) return;
  const style = document.createElement('style');
  style.id = 'tp-map-card-css';
  style.textContent = CARD_CSS;
  document.head.appendChild(style);
}

/** Why a point's Teleport is off now, or '' (TeleportationDialog.as: no destination, here already, too soon, energy). */
function teleportBlock(engine, target, cost, cooling) {
  if (!target) return "You don't have a destination.";
  if (target.tsid === engine.streetTsid) return 'You are already in that location.';
  if (cooling > 0) return 'You teleported too recently.';
  if ((Number(engine.pc.energy) || 0) <= cost) return "You don't have enough energy.";
  return '';
}

function syncTeleportButton(go, why) {
  // #904 (R60): a tap on a Teleport that can't go now says why (it was a hover tooltip only).
  go.disabled = false;
  markOff(go, why);
  if (!why) go.removeAttribute?.('title');
}

/**
 * The open Map's card follows energy (game.js refreshPackPanels' packChanged): eating with the Map
 * open turns Teleport back on, as the Make window's Make more does (Austin 2026-12-01). Only the
 * buttons change, so a "New Teleport Point?" question stays as it is.
 */
function syncMapCard(engine) {
  if (typeof document === 'undefined') return;
  const card = document.querySelector('[data-teleport-card]');
  if (!card) return;
  const skills = learned(engine);
  if (!teleportRank(skills)) return;
  const cost = teleportEnergyCost(skills, tankOf(engine));
  const cooling = Math.max(0, Math.ceil((state.cooldownUntil - Date.now()) / 1000));
  const targets = new Map(listTargets(state, skills).map(({ id, target }) => [String(id), target]));
  for (const go of card.querySelectorAll('[data-teleport-point]')) {
    syncTeleportButton(go, teleportBlock(engine, targets.get(go.dataset.teleportPoint), cost, cooling));
  }
}

function buildMapCard(engine) {
  const skills = learned(engine);
  const rank = teleportRank(skills);
  if (!rank) return null;
  ensureCss();
  const cost = teleportEnergyCost(skills, tankOf(engine));
  const cooling = Math.max(0, Math.ceil((state.cooldownUntil - Date.now()) / 1000));
  const card = document.createElement('section');
  card.className = 'tp-map-card';
  card.dataset.teleportCard = '1';
  const head = document.createElement('header');
  const icon = document.createElement('img');
  icon.src = 'assets/sprites/icons/teleportation_script.webp';
  icon.alt = '';
  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = `Teleportation ${ROMAN[rank]}`;
  const sub = document.createElement('span');
  sub.textContent = `${cost} energy a jump${cooling ? ` · recharging ${cooling}s` : ' · ready'} · ${maxTargets(skills)} ${maxTargets(skills) === 1 ? 'point' : 'points'}`;
  text.append(title, sub);
  head.append(icon, text);
  const list = document.createElement('ol');
  const savable = !unsavable(engine);
  for (const { id, target } of listTargets(state, skills)) {
    const row = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = `Point ${id}`;
    const where = document.createElement('span');
    where.textContent = target ? placeLabel(target) : 'Not set yet. Stand somewhere you love and set it.';
    info.append(name, where);
    // Ticket 91: the client's labels, "Edit" on a set point and "Set this location as Teleport Point"
    // on an empty one (TeleportationDialog.as 283-305), and a press only asks (confirmSetPoint): "Move
    // here" beside "Teleport" saved over a point on one click.
    const set = document.createElement('button');
    set.type = 'button';
    set.className = 'tp-set';
    set.dataset.teleportSet = String(id);
    set.textContent = target ? 'Edit' : 'Set this location as Teleport Point';
    if (target) set.setAttribute('aria-label', `Edit Point ${id}`);
    if (!savable) markOff(set, "You can't save this location as a Teleportation Point.");
    set.addEventListener('click', () => confirmSetPoint(engine, card, id));
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'content-action-btn';
    go.textContent = 'Teleport';
    go.dataset.teleportPoint = String(id);
    syncTeleportButton(go, teleportBlock(engine, target, cost, cooling));
    go.addEventListener('click', () => teleportPoint(engine, id));
    // SHORTCUTS (Austin 2026-11-04, Groddle Meadow at 1000 x 700): the point's name and its line keep a
    // readable width and the two buttons stay together, beside them when the card is wide and under
    // them when it is not (CARD_CSS li, .tp-actions); three columns squeezed the words to one a line.
    const actions = document.createElement('div');
    actions.className = 'tp-actions';
    actions.append(set, go);
    row.append(info);
    if (target) noteRow(engine, row, actions, id, target);
    row.append(actions);
    list.appendChild(row);
  }
  card.append(head, list);
  return card;
}

/** I476: a note's field. Its keys are its own (never the Map's or the street's); Escape is the caller's. */
function noteInput(id, value = '') {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'tp-note-input';
  input.maxLength = TARGET_NOTE_MAX;
  input.autocomplete = 'off';
  input.value = value;
  input.placeholder = 'A note for yourself';
  input.dataset.teleportNoteInput = String(id);
  input.setAttribute('aria-label', `Note for Point ${id}`);
  input.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
  return input;
}

/** I476: a set point's note under its place with Edit note, or Add note by its buttons; either opens the field in the row. */
function noteRow(engine, row, actions, id, target) {
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'tp-note-edit';
  edit.dataset.teleportNote = String(id);
  edit.textContent = target.note ? 'Edit note' : 'Add note';
  edit.setAttribute('aria-label', `${edit.textContent}, Point ${id}`);
  let shown = null;
  if (target.note) {
    shown = document.createElement('div');
    shown.className = 'tp-note';
    const words = document.createElement('div');
    words.className = 'tp-note-words';
    words.textContent = target.note;
    shown.append(words, edit);
    row.append(shown);
  } else actions.append(edit);
  edit.addEventListener('click', () => {
    if (row.querySelector('.tp-note-form')) return;
    const form = document.createElement('form');
    form.className = 'tp-note-form';
    const input = noteInput(id, target.note || '');
    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'tp-set';
    save.textContent = 'Save';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'tp-set';
    cancel.textContent = 'Cancel';
    form.append(input, save, cancel);
    const back = () => {
      form.remove();
      if (shown) shown.hidden = false;
      edit.hidden = false;
      edit.focus({ preventScroll: true });
    };
    cancel.addEventListener('click', back);
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      back();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const card = row.closest('[data-teleport-card]');
      saveNote(engine, id, input.value);
      const fresh = buildMapCard(engine);
      if (!card || !fresh) return;
      card.replaceWith(fresh);
      fresh.querySelector(`[data-teleport-note="${id}"]`)?.focus({ preventScroll: true });
    });
    if (shown) shown.hidden = true;
    edit.hidden = true;
    if (shown) shown.after(form);
    else row.insertBefore(form, actions);
    input.focus({ preventScroll: true });
    input.select();
  });
}

function saveNote(engine, id, text) {
  const out = setTargetNote(state, id, text);
  if (!out.ok) return false;
  state = out.state;
  engine.save();
  publish(engine);
  return true;
}

/**
 * "New Teleport Point?" (TeleportationDialog.as onTeleportSetClick 381-401, onConfirmClick 403-415):
 * the card's points give way to the question, and only "Save this point" sets it; Cancel (or Esc)
 * brings the points back, unchanged.
 */
function confirmSetPoint(engine, card, id) {
  const list = card.querySelector('ol');
  card.querySelector('[data-teleport-confirm]')?.remove();
  const pane = document.createElement('div');
  pane.className = 'tp-confirm';
  pane.dataset.teleportConfirm = String(id);
  pane.setAttribute('role', 'group');
  const title = document.createElement('strong');
  title.id = `tp-confirm-title-${id}`;
  title.textContent = 'New Teleport Point?';
  pane.setAttribute('aria-labelledby', title.id);
  const body = document.createElement('p');
  const place = placeLabel(here(engine));
  body.append('Make a teleport point to ');
  const where = document.createElement('b');
  where.textContent = place || 'your current position';
  body.append(where, "? When you teleport, you'll arrive here.");
  const actions = document.createElement('div');
  actions.className = 'tp-confirm-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'content-action-btn';
  save.dataset.teleportSave = String(id);
  save.textContent = 'Save this point';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'tp-set';
  cancel.dataset.teleportCancel = String(id);
  cancel.textContent = 'Cancel';
  actions.append(save, cancel);
  // I476: say why, while you stand there. Moved within its street, the point still has its note.
  const old = state.targets[id];
  const note = noteInput(id, old && old.tsid === here(engine).tsid ? old.note : '');
  note.placeholder = 'Add a note, if you like';
  note.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    save.click();
  });
  pane.append(title, body, note, actions);
  const back = () => {
    pane.remove();
    if (list) list.hidden = false;
    card.querySelector(`[data-teleport-set="${id}"]`)?.focus({ preventScroll: true });
  };
  save.addEventListener('click', () => {
    if (setPoint(engine, id, note.value)) engine.openMap();
    else back();
  });
  cancel.addEventListener('click', back);
  pane.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    back();
  });
  if (list) list.hidden = true;
  card.append(pane);
  save.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function demoStep(engine, now) {
  const mode = engine.param('teleportdemo');
  if (!mode || demo.stage === 'done' || now < demo.at || pending || arrival) return;
  // The open Map counts as busy; only the first hop waits for a quiet world.
  if (demo.stage === 'ready-to-leave' && engine.busy()) return;
  const auto = engine.param('teleportautoplay') === '1';
  if (demo.stage === 'ready-to-leave') {
    demo = { stage: 'away', at: now + 1 };
    engine.enter(DEMO_AWAY_STREET);
  } else if (demo.stage === 'away-map') {
    engine.openMap();
    demo = auto ? { stage: 'go', at: now + 1800 } : { stage: 'done', at: 0 };
  } else if (demo.stage === 'go') {
    demo = { stage: 'done', at: 0 };
    if (mode === 'script') readAloud(engine, 0);
    else teleportPoint(engine, 1);
  }
}

function demoOnEnter(engine) {
  const mode = engine.param('teleportdemo');
  if (!mode) return;
  if (demo.stage === 'idle') {
    const rank = Math.max(1, Math.min(5, Number(engine.param('teleportrank')) || (mode === 'script' ? 4 : 1)));
    engine.grantSkill('meditativearts_1');
    for (let r = 1; r <= rank; r += 1) engine.grantSkill(`teleportation_${r}`);
    state = { ...state, cooldownUntil: 0 };
    topUpMetabolic(engine.pc, 'energy', 90);
    if (mode === 'script') {
      engine.grantSkill('penmanship_1');
      if (countItem(engine.inv, QUILL_CLASS) < 1) addItem(engine.inv, QUILL_CLASS, 1);
      if (countItem(engine.inv, PAPER_CLASS) < 3) addItem(engine.inv, PAPER_CLASS, 3);
      if (engine.param('teleportautoplay') === '1' && !countItem(engine.inv, SCRIPT_CLASS)) writeScript(engine);
      engine.closeMap();
    } else if (engine.streetTsid !== DEMO_AWAY_STREET) {
      setPoint(engine, 1);
    }
    engine.updateHud();
    const leave = engine.streetTsid !== DEMO_AWAY_STREET;
    if (mode === 'script' && engine.param('teleportautoplay') !== '1') demo = { stage: 'done', at: 0 };
    else demo = leave ? { stage: 'ready-to-leave', at: Date.now() + 1200 } : { stage: 'away-map', at: Date.now() + 1200 };
  } else if (demo.stage === 'away' && engine.streetTsid === DEMO_AWAY_STREET) {
    demo = { stage: 'away-map', at: Date.now() + 1500 };
  }
}

export const teleportationFeature = {
  id: TELEPORT_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    ensureItem(SCRIPT_CLASS, { ...SCRIPT_ITEM });
    ensureItem(QUILL_CLASS, {
      label: QUILL_ITEM.label,
      desc: QUILL_ITEM.desc,
      isTool: true,
      baseCost: QUILL_ITEM.baseCost,
      stackMax: QUILL_ITEM.stackMax,
    });
    publish(engine);
  },

  save() {
    return state;
  },

  /** A jump on its way (its warp, or its arrival not yet entered): its cooldown may still be given back (R46). */
  inFlight() {
    return Boolean(pending || arrival);
  },

  restore(slice, engine) {
    state = normalizeTeleportState(slice || {});
    settleScripts(engine || engineRef);
  },

  onNewDay() {
    state = rollTeleportDay(state, dayKey());
  },

  onStreetEnter(street, engine) {
    if (arrival) {
      const done = arrival;
      arrival = null;
      // #819: only the street the jump was for is an arrival. A trip that failed rebuilt the street
      // you left (R46's restore, js/street-trip.js) and that entry came here too: it said "You
      // teleported to <place>." and counted the badge events before "Couldn't reach <place>." (Map
      // teleports, teleport points, scripts and summons all land here.)
      if (arrivedAt(street, done.target)) {
        engine.pushActivity(`You teleported to ${done.label}.`);
        for (const event of done.events || []) engine.achievement(event.counter, event.amount);
        engine.save();
      }
    }
    demoOnEnter(engine);
    publish(engine);
  },

  packChanged(engine) {
    syncMapCard(engine);
  },

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    if (now - lastReconcile > 400) {
      lastReconcile = now;
      settleScripts(engine);
      publish(engine);
    }
    if (pending) {
      engine.player.vx = 0;
      // QA: &teleportfx=hold keeps the avatar in hit1 and stays put, for a screenshot.
      if (engine.param('teleportfx') === 'hold') engine.playHit?.('hit1', TELEPORT_HIT_ANIMATION_MS);
      if (engine.param('teleportfx') !== 'hold' && now - pending.startedAt >= TELEPORT_MOVE_DELAY_MS) land(engine);
    }
    demoStep(engine, now);
  },

  /**
   * The Map's street menu asks here (engine.query('mapTeleport', action, opts, engine)):
   * 'check' -> { ok, error, energyCost, tooltip } for the Teleport Here entry, 'go' teleports.
   */
  mapTeleport(action, opts, engine) {
    const target = mapTarget(opts);
    if (action === 'check') {
      const pre = preflight(engine, target);
      if (!pre.ok) return { ok: false, error: pre.msg };
      return canMapTeleport(state, target, mapCtx(engine, target));
    }
    if (action === 'go') return teleportFromMap(engine, opts);
    return null;
  },

  /**
   * Summons (js/summon-mp.js, features/summon-mp-feature.js):
   * 'check' -> { ok, error, energyCost, rank } for Summon <name> (opts.asking: one is out already);
   * 'pay' -> pays the summons the target said yes to (opts.name, opts.party), { ok, error, energyCost };
   * 'arrive' -> the summoned player's hit1 and landing on opts.street at opts.x / opts.y.
   */
  teleportSummon(action, opts = {}, engine) {
    const rank = teleportRank(learned(engine));
    if (action === 'check') return { ...canSummon(state, summonCtx(engine, opts)), rank };
    if (action === 'arrive') return arriveSummoned(engine, opts);
    if (action !== 'pay') return null;
    const out = paySummon(state, summonCtx(engine, opts));
    if (!out.ok) {
      engine.pushActivity(out.error);
      return { ok: false, error: out.error, energyCost: out.energyCost };
    }
    state = out.state;
    // 637: metabolics_lose_energy (G289: nothing lost while dead).
    if (out.energyCost) loseEnergy(engine.pc, out.energyCost);
    for (const event of out.events) engine.achievement(event.counter, event.amount);
    engine.updateHud();
    engine.setData('teleportLast', `summon:e${out.energyCost || 0}`);
    engine.save();
    publish(engine);
    return { ok: true, energyCost: out.energyCost };
  },

  /**
   * Ticket 81 (the Projects panel's Teleport): a Teleportation Script in the pack that goes to
   * `tsid` (an imbued one from a finished project, or one you wrote), read as its pack verb reads it.
   * 'check' -> null when you hold none, else { ok, error, copy, imbued, energyCost }; 'go' reads it.
   */
  teleportScriptTo(action, tsid, engine) {
    const want = String(tsid || '').replace(/^L/, 'G');
    const at = want ? heldTags(engine).findIndex((t) => String(t?.tsid || '').replace(/^L/, 'G') === want) : -1;
    if (at < 0) return null;
    if (action === 'go') return readAloud(engine, at);
    if (action !== 'check') return null;
    const script = scriptAt(engine, at);
    const pre = preflight(engine, script.destination);
    if (!pre.ok) return { ok: false, error: pre.msg, copy: at, imbued: script.imbued };
    const ctx = jumpCtx(engine);
    const check = useScript(state, script, ctx);
    const energyCost = script.imbued ? 0 : teleportEnergyCost(ctx.learned, ctx.tank) || 0;
    return { ok: check.ok, error: check.ok ? '' : check.error, copy: at, imbued: script.imbued, energyCost };
  },

  /**
   * teleportation_script.js getLabel 254-260: a script goes by where it goes, in the pack from its copy
   * and on the ground from its stack's first (`tag`). One with no destination keeps the plain name.
   */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (classTsid !== SCRIPT_CLASS) return null;
    const eng = engine || engineRef;
    const script = tag !== undefined ? scriptFromTag(tag) : eng?.toolState ? scriptAt(eng, scriptCopy(eng, copy)) : null;
    return script ? { label: scriptLabel(script), kind: script.imbued ? 'Free one-way trip' : 'One-way trip', one: true, wrap: true } : null;
  },

  mapCards(engine) {
    const card = buildMapCard(engine);
    return card ? [card] : [];
  },

  /**
   * G221: Shift+T, the saved teleport points. TSMainView.as shiftTKeyHandler
   * 915-923 opens the map area's Teleport tab; MapChatArea.as 330-347 shows it
   * when you have Teleportation, or else the teleportation_1 skill info. Here
   * the points are the Map's Teleportation card, so the Map opens with that
   * card shown; without the skill the Skills panel opens on Teleportation I.
   * Canvas data teleportKey: points | skill.
   */
  teleportPointsKey(engine) {
    if (!teleportRank(learned(engine))) {
      engine.setData('teleportKey', 'skill');
      engine.openSkillTree?.('teleportation_1');
      return true;
    }
    engine.setData('teleportKey', 'points');
    Promise.resolve(engine.openMap()).then(() => {
      if (typeof document === 'undefined') return;
      const card = document.querySelector('#map-panel [data-teleport-card]');
      if (!card) return;
      // G192 folds the Map's extra cards into Shortcuts: open it on this card.
      const fold = card.closest('details');
      if (fold && !fold.open) fold.open = true;
      card.scrollIntoView?.({ block: 'nearest' });
    });
    return true;
  },

  packVerbs(classTsid, engine, opts = {}) {
    if (classTsid === SCRIPT_CLASS) {
      const ctx = jumpCtx(engine);
      const verbs = [{ id: 'read', label: 'Read', enabled: true, tooltip: 'Where does it go?' }];
      const at = scriptCopy(engine, opts.copy);
      const rawTag = at >= 0 ? copyTag(engine.toolState, SCRIPT_CLASS, at) : null;
      const script = scriptFromTag(rawTag);
      if (script) {
        const check = useScript(state, script, ctx);
        const reason = noExit(engine) ? NO_EXIT : check.ok ? '' : check.error;
        const cost = script.imbued ? 0 : teleportEnergyCost(ctx.learned, ctx.tank) || 0;
        verbs.push({
          id: 'use',
          label: `Teleport to ${script.destination.label || script.destination.tsid}${cost ? ` · ${cost} energy` : ''}`,
          enabled: !reason,
          reason,
          tooltip: scriptLabel(script),
          primary: true,
        });
        const imbueCheck = canImbueScript(state, rawTag, {
          learned: ctx.learned,
          energy: ctx.energy,
          tank: ctx.tank,
          dead: engine.query?.('isDead') === true,
        });
        if (!imbueCheck.hidden) {
          verbs.push({
            id: 'imbue',
            label: `Imbue${imbueCheck.energyCost ? ` · ${imbueCheck.energyCost} energy` : ''}`,
            enabled: imbueCheck.ok,
            reason: imbueCheck.ok ? '' : imbueCheck.error,
            tooltip: TELEPORT_TEXT.imbueTooltip(imbueCheck.energyCost),
          });
        }
      }
      return verbs;
    }
    if (classTsid === PAPER_CLASS) {
      const check = canCreateScript(state, {
        learned: learned(engine),
        paper: countItem(engine.inv, PAPER_CLASS),
        quillWorking: quillWorking(engine),
        unsavable: unsavable(engine, { script: true }),
      });
      if (check.hidden) return null;
      return [{
        id: 'create_script',
        label: 'Create Teleportation Script',
        enabled: check.ok,
        reason: check.error || '',
        tooltip: 'Turn into a Teleportation Script. Costs 1 energy',
      }];
    }
    return null;
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (classTsid === SCRIPT_CLASS) {
      if (verbId === 'read') readScript(engine, opts.copy);
      else if (verbId === 'use') readAloud(engine, opts.copy);
      else if (verbId === 'imbue') imbueHeldScript(engine, opts.copy);
      else return false;
      return true;
    }
    if (classTsid === PAPER_CLASS && verbId === 'create_script') {
      askScript(engine);
      return true;
    }
    return false;
  },

  /**
   * Hand the player an imbued script to `destination` ({ tsid, x, y, label,
   * hubName }), e.g. street project rewards (players/inc_jobs.js
   * jobs_familiar_job_complete_do). Imbued scripts need no skill or energy.
   */
  grantScript(engine, destination) {
    if (!destination?.tsid) return null;
    const script = { destination, imbued: true };
    if (!scriptTag(script)) return null;
    addScript(engine, script);
    publish(engine);
    return scriptFromTag(scriptTag(script));
  },

  /** QA / tests. */
  _state() {
    return state;
  },
};
