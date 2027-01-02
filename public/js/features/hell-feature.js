/**
 * Croaking and Naraka as a feature module (see js/feature-host.js).
 *
 * Rules live in js/hell.js; this file binds them to the world: the per-frame
 * croak check, Hell One's grapes and their Squish verb, the Hell Hole drop,
 * graveside markers, Pooped physics, and the dead's travel/metabolic gates.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&helldemo=croak sets energy to zero so
 * the next frame croaks; &helldemo=squish arrives dead with 10 grapes already
 * squished; &hellautoplay=1 squishes the nearest grapes until resurrection;
 * &helldemo=dead makes you dead where you stand (no teleport), so a Naraka
 * street's doors and the Hell Bar can be walked as the dead walk them;
 * &helldemo=pooped counts a croak for today and leaves you at 5% energy, so
 * the next energy loss brings the Pooped prompt (catalog_buffs.js 1689-1713)
 * without a trip to Naraka; &helldemo=superpooped does the same with today's
 * energy consumed one short of 20x your tank, so that loss brings Super
 * Pooped instead (inc_metabolics.js 149-152, catalog_buffs.js 2619-2647).
 * Each demo runs once per page load, on the first
 * street (G198: croak used to zero your energy on every street, so a
 * resurrected avatar arrived at 0 and went Pooped at once).
 */

import {
  GRAPES_REQUIRED,
  HELL_LOCATION,
  HELL_ONE_GRAPES,
  HELL_SPRITES,
  HELL_ENTRY_PROMPT_DELAY_FIRST_MS,
  HELL_TEXT,
  checkLowEnergyWarning,
  checkPooped,
  createHellState,
  energyConsumedTodayFor,
  noteEnergyConsumed,
  croak,
  drinkWineOfTheDead,
  enforceHellOnEnter,
  ensureHellItems,
  graveMarkerPhase,
  graveMarkerLabel,
  hellHoleFlagForStreet,
  hellNewDay,
  hellPhysics,
  isInHell,
  isInHellOne,
  lowEnergyNow,
  metabolicGate,
  narakaStreet,
  normalizeHellState,
  noteNarakaVisit,
  onEnergyGained,
  planHellGrapes,
  recognizeDeath,
  remainingGrapes,
  resolveReloadLocation,
  resurrect,
  canTeleport,
  shouldCroak,
  squishGrape,
  wineDrinkConditions,
  goreWarningDue,
  markGoreWarned,
  HELL_GORE_WARNING,
  POOPED_ENERGY_PERCENT,
  SUPER_POOPED_CONSUMED_MULTIPLIER,
} from '../hell.js?v=500c9a3c';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { energyMax, forceMetabolic, moodMax } from '../metabolics.js?v=48f784bf';
import { countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { frameTexture, sourceFromUrl } from '../textures.js?v=11bd5173';
import { standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { vpSequence } from '../quest-rooms/vp-overlay.js?v=9f970ab8';
import { GENTLE_ISLAND_TSIDS } from '../newxp.js?v=b19ee811';
import { croakPrompt } from '../mourn-ask.js?v=f03f9dd1';
import { namedPlace } from '../named-place.js?v=d7a81e5d';
import { publicStreet, sharedStreet } from '../shared-street.js?v=db8ffbbe';

const GRAPE_SCALE = 0.8;
const GRAVE_GIANTS = new Set(HELL_SPRITES.graveside.giants);

let state = createHellState();
let grapeTargets = [];
let graveSprite = null;
let lastEnergy = null;
let promptTimers = [];
/** I1385: the street others can share that you croaked on, '' for a place of your own or a party's. */
let graveAt = '';
let autoplayAt = 0;
let holeDropping = false;
/** &helldemo ran this page load (G198: one-shot). */
let demoRan = false;
/** #911: the gore warning is on screen; it is locking (location.js 1336), so the avatar stands still. */
let goreLocked = false;
let goreCheckAt = 0;

function clearPromptTimers() {
  for (const id of promptTimers) clearTimeout(id);
  promptTimers = [];
}

function grapeTexture(engine, variant) {
  const { PIXI } = engine;
  const sheet = HELL_SPRITES.grapesWorld;
  const base = sourceFromUrl(sheet.url);
  const frame = Math.max(0, Math.min(sheet.frames - 1, variant | 0));
  return frameTexture(base, new PIXI.Rectangle(frame * sheet.frameW, 0, sheet.frameW, sheet.frameH));
}

function publish(engine) {
  engine.setData('hellDead', state.isDead ? '1' : '0');
  engine.setData('hellGrapes', String(state.grapesSquished));
  engine.setData('hellGrapesRequired', String(GRAPES_REQUIRED));
  engine.setData('hellGrapesOnGround', String(grapeTargets.length));
  engine.setData('hellDeaths', String(state.totalDeaths));
  engine.setData('hellPooped', state.pooped?.kind || '');
  engine.setData('hellGoreWarning', goreLocked ? 'showing' : state.hellWarningShown ? 'shown' : '');
  engine.setData('hellEnergyConsumed', String(Math.round(energyConsumedTodayFor(state, Date.now()))));
}

/**
 * Apply a hell.js effects list in order. `prompts: false` skips the prompts,
 * for a caller that shows them once the loading card has gone (G192).
 */
function applyEffects(effects, engine, { prompts = true } = {}) {
  for (const effect of effects || []) {
    switch (effect.type) {
      case 'sound':
        engine.playSound(effect.key === 'SQUISH_GRAPES' ? 'SQUISH_GRAPES' : 'CROAK', { volume: 1 });
        break;
      case 'activity':
        engine.pushActivity(effect.text);
        break;
      case 'metabolics':
        // A croak empties both tanks and a resurrection sets them (apiSet, past the doors: G970).
        for (const [stat, value] of Object.entries(effect.set || {})) forceMetabolic(engine.pc, stat, value);
        engine.updateHud();
        break;
      case 'remove_followers':
        engine.stopFollowing();
        break;
      case 'achievement':
        engine.achievement(effect.counter, effect.amount || 1);
        break;
      case 'quest_flag':
        engine.questFlag(effect.flag);
        break;
      case 'consume_item':
        removeItem(engine.inv, effect.classTsid, effect.count || 1);
        engine.refreshPack();
        break;
      case 'remove_buff':
        // Pooped lives in the hell state (hellPhysics); drop any HUD buff of that name too.
        if (engine.hasBuff?.(effect.buff)) engine.removeBuff(effect.buff);
        break;
      case 'remove_grape': {
        const target = grapeTargets.find((t) => t.grapeId === effect.id);
        if (target) {
          grapeTargets = grapeTargets.filter((t) => t !== target);
          engine.unregister(target);
        }
        break;
      }
      case 'remove_grave_marker':
        if (graveSprite) {
          graveSprite.parent?.removeChild(graveSprite);
          graveSprite.destroy({ children: true });
          graveSprite = null;
        }
        break;
      case 'prompt': {
        if (!prompts) break;
        // G230: no heading. The source sends text only (location.js 321-331
        // is_grape_squish; catalog_buffs.js 1706-1712 pooped, 2629-2635
        // super_pooped: prompts_add with txt and choices, no title) and the
        // client's PromptView shows the text alone (PromptView.as 210-237; a
        // title only when one is sent, 462). Before G230 the card carried
        // invented "Naraka" / "Energy" kickers and a title (G192).
        if (effect.isGrapeSquish) {
          // I1385: the croak's message says where the grave is too, and online carries Ask to be mourned: then soon after
          // you land, not Glitch's 30 s of a second visit, as the others have only as long as you stay.
          const soon = engine.query?.('canAskMourners', engine) === true;
          promptTimers.push(setTimeout(() => croakMessage(effect, engine), soon ? HELL_ENTRY_PROMPT_DELAY_FIRST_MS : Math.max(0, effect.delayMs || 0)));
          break;
        }
        const delay = Math.max(0, effect.delayMs || 0);
        // The source prompts' timeout: 10 (location.js 321-325, catalog_buffs.js 1706/2629);
        // timeout_value '' or none, so it just goes (G198, js/prompt-timeout.js).
        const timed = effect.timeoutMs > 0 ? { timeoutMs: effect.timeoutMs } : {};
        promptTimers.push(
          setTimeout(() => engine.prompt({ text: effect.text, ...timed }), delay)
        );
        break;
      }
      case 'teleport':
        // Handled by the caller once state is committed.
        break;
      default:
        break;
    }
  }
}

/** Where you croaked, when that street has a name for others; the button, while others can mourn you there (graves-mp-feature). */
function croakMessage(effect, engine) {
  const place = state.graveMarker ? namedPlace(graveAt, engine) : null;
  if (engine.query?.('askMourners', croakPrompt(effect.text, place, { asks: true }), engine) === true) return;
  engine.prompt({ ...croakPrompt(effect.text, place), ...(effect.timeoutMs > 0 ? { timeoutMs: effect.timeoutMs } : {}) });
}

function teleportFrom(effects) {
  return (effects || []).find((effect) => effect.type === 'teleport') || null;
}

/**
 * Travel, then the prompts. location.js 315-330 queues Hell One's entry
 * prompt (1 s on the first visit, 30 s after) when you arrive, so the delay
 * starts once the loading card has gone, not when you croak (G192).
 */
function enterThenPrompt(engine, to, effects, after) {
  const arrived = () => {
    applyEffects((effects || []).filter((effect) => effect.type === 'prompt'), engine);
    after?.();
  };
  Promise.resolve(engine.enter(to.tsid, { spawnX: to.x, spawnY: to.y, bypassFeatureGates: true }))
    .then(() => engine.afterStreetCard?.())
    .then(arrived, arrived);
}

/** #151: Beelzebooze (hell_quest) is under way; it ends on the drink, so its drink step is still to do. */
function beelzeboozeUnderWay(engine) {
  return Boolean(engine?.questState?.active?.hell_quest);
}

/**
 * R3 (Austin 2026-12-13, "increase where players can mourn folks that died"): online, an instance
 * other players share with you (a Party Space, a race or Hog Haul, the Game of Crowns or Mayhem arena,
 * a Bureaucratic Hall, a group hall's room: a feature's realtimeStreet key, js/shared-street.js) is a
 * place to croak in, as Glitch's croak() 1245-1311 refuses only a held location lock, Naraka and
 * the intro: the marker goes there for everyone in it (features/graves-mp-feature.js). A one-player
 * instance, and every instance solo, still never croak (the energy checks wait for the street out).
 */
function sharedInstanceHere(engine) {
  if (engine?.mode !== 'multiplayer' || !engine.transientInstance?.()) return false;
  const key = sharedStreet(engine);
  return Boolean(key) && !/^RH_HOME_/.test(key);
}

/** player.js onTimePlaying 837-843: at 10% or less the warning, each minute of play (js/hell.js). `waits`: no croak where you are. */
function warnLowEnergy(engine, now, opts) {
  const warning = lowEnergyNow(engine.pc) ? checkLowEnergyWarning(state, engine.pc, now, opts) : null;
  if (!warning?.warn) return;
  state = warning.state;
  applyEffects(warning.effects, engine);
}

function croakContext(engine) {
  graveAt = publicStreet(engine);
  const home = engine.homeContext();
  const street = engine.street;
  const towerFloor = home.inHome && home.room === 'interior' ? engine.query?.('towerFloorIndex', engine) : null;
  const partyRes = engine.query?.('partyResurrectContext', engine) || null;
  return {
    // #1964: croaking inside a live Party Space resurrects back into it if still alive (doResurrect),
    // falling back to party.returnTo (instanceExit) if the party ended while in Hell.
    ...(partyRes?.returnTo
      ? { instanceExit: partyRes.returnTo }
      : sharedInstanceHere(engine) ? { transient: true } : {}),
    streetTsid: engine.streetTsid,
    x: engine.player.x,
    y: engine.player.y,
    hubId: street?.hubId || '',
    label: street?.label || '',
    home: home.inHome ? home.room : null,
    ...(Number.isInteger(towerFloor) && towerFloor >= 0 ? { towerFloor } : {}),
    giant: street?.officialGiantId || 'generic',
    pc: engine.pc,
    // tutleak: no croak (and no trip to Naraka) before the intro is done or on Gentle Island
    // (players/player.js croak 1250; js/hell.js canCroak 'intro'). The context never said so.
    introDone: engine.query?.('tutorialRunning', engine) !== true,
    newbieIsland: GENTLE_ISLAND_TSIDS.includes(engine.streetTsid),
  };
}

function doCroak(engine) {
  const result = croak(state, croakContext(engine));
  if (!result.ok) return false;
  state = result.state;
  clearPromptTimers();
  applyEffects(result.effects, engine, { prompts: false });
  engine.save();
  enterThenPrompt(engine, result.teleport, result.effects);
  publish(engine);
  return true;
}

function doResurrect(engine, { activity = 'You squished your way out of Naraka. Welcome back!', full = false } = {}) {
  const result = resurrect(state, engine.pc, Date.now(), {
    streetExists: (tsid) => engine.streetExists(tsid),
  });
  if (!result.ok) return false;
  state = result.state;
  clearPromptTimers();
  applyEffects(result.effects, engine);
  if (full) {
    forceMetabolic(engine.pc, 'energy', energyMax(engine.pc));
    forceMetabolic(engine.pc, 'mood', moodMax(engine.pc));
    engine.updateHud?.();
  }
  if (activity) engine.pushActivity?.(activity);
  engine.save();
  const to = teleportFrom(result.effects);
  // #1964 (Glitch player.js:1359-1365): if the player croaked inside a Party Space that is still live,
  // resurrect straight back into the Party Space rather than stranding them outside.
  if (engine.query?.('reenterLiveParty', engine) === true) {
    publish(engine);
    return true;
  }
  if (to) {
    const onTower = to.tsid === 'RH_HOME_INT' && Number.isInteger(to.towerFloor) && to.towerFloor >= 0;
    if (onTower) engine.query?.('towerRestoreFloor', to.towerFloor, engine);
    engine.enter(to.tsid, {
      spawnX: to.x,
      spawnY: to.y,
      ...(onTower ? { arrive: 'exact' } : {}),
      bypassFeatureGates: true,
    });
  }
  publish(engine);
  return true;
}

function spawnGrapes(street, engine) {
  const grapes = isInHellOne(street.tsid) ? HELL_ONE_GRAPES : planHellGrapes(street);
  for (const grape of remainingGrapes(state, grapes)) {
    const sprite = new engine.PIXI.Sprite(grapeTexture(engine, grape.variant));
    standOnFeet(sprite);
    sprite.scale.set(GRAPE_SCALE);
    sprite.x = grape.x;
    sprite.y = grape.y;
    sprite.zIndex = 21;
    sprite.eventMode = 'static';
    sprite.cursor = 'pointer';
    engine.entityLayer.addChild(sprite);
    const target = engine.register({
      classId: 'bunch_of_grapes_hell',
      featureId: 'hell',
      label: 'Bunch of Hellish Grapes',
      subtitle: HELL_TEXT.squishTooltip,
      sprite,
      grapeId: grape.id,
    });
    grapeTargets.push(target);
  }
}

function spawnGrave(street, engine) {
  const marker = state.graveMarker;
  if (!marker || marker.tsid !== street.tsid) return;
  const phase = graveMarkerPhase(state, Date.now());
  if (phase === 'gone') return;
  const giant = GRAVE_GIANTS.has(marker.giant) ? marker.giant : 'generic';
  const sheet = HELL_SPRITES.graveside;
  const { PIXI } = engine;
  const base = sourceFromUrl(sheet.urlPattern.replace('<giant>', giant));
  const frame = Math.max(0, sheet.states.indexOf(marker.state || 'none'));
  graveSprite = new PIXI.Sprite(
    frameTexture(base, new PIXI.Rectangle(frame * sheet.frameW, 0, sheet.frameW, sheet.frameH))
  );
  standOnFeet(graveSprite);
  graveSprite.x = marker.x;
  // The source raises the marker 29px above the croak point; anchor at the feet.
  graveSprite.y = marker.y + 29;
  graveSprite.alpha = phase === 'fading' ? 0.5 : 1;
  graveSprite.zIndex = 20;
  engine.entityLayer.addChild(graveSprite);
  engine.register({
    classId: 'graveside_marker',
    featureId: 'hell',
    label: graveMarkerLabel('you'),
    subtitle: 'Someone died here.', // G318: items/graveside_marker.js 6
    sprite: graveSprite,
  });
}

/**
 * #911: Glitch's one-time warning before Mada Tamaha (location.js 1329-1346): entering Ratna
 * Vitteha's hell_01 box, a character not yet warned gets three locking click-to-advance pages
 * (vp_overlay, top_y 15%); it is marked warned as it is sent, so it never shows again.
 */
function checkGoreWarning(engine, now) {
  if (goreLocked || now - goreCheckAt < 200 || !engine.player) return;
  goreCheckAt = now;
  if (!goreWarningDue(state, { tsid: engine.streetTsid, boxes: engine.street?.boxes, x: engine.player.x, y: engine.player.y })) return;
  state = markGoreWarned(state);
  engine.save();
  goreLocked = true;
  publish(engine);
  const pages = HELL_GORE_WARNING.pages.map((text) => ({ lines: [text], clickToAdvance: true, topY: '15%' }));
  // A street change cancels the overlay and with it the lock (vp-overlay.js, G313).
  vpSequence(engine, pages).finally(() => {
    goreLocked = false;
    publish(engine);
  });
}

function demoSetup(engine) {
  const demo = engine.param('helldemo');
  if (!demo || demoRan) return;
  demoRan = true;
  if (demo === 'croak') {
    forceMetabolic(engine.pc, 'energy', 0);
  } else if ((demo === 'pooped' || demo === 'superpooped') && !state.isDead) {
    // checkPooped (inc_metabolics.js): alive, croaked today, energy at or under 5%, then a loss.
    const now = Date.now();
    const max = energyMax(engine.pc);
    // superpooped: today's energy_consumed one short of top * 20 (inc_metabolics.js 149), so the 1 lost next reaches it.
    const consumed = demo === 'superpooped' ? max * SUPER_POOPED_CONSUMED_MULTIPLIER - 1 : energyConsumedTodayFor(state, now);
    state = normalizeHellState({ ...state, deathsToday: Math.max(1, Number(state.deathsToday) || 0), deathsDayKey: getGameDayKey(now), pooped: null, dontGetPooped: false, energyConsumedToday: consumed, energyConsumedDayKey: getGameDayKey(now) });
    forceMetabolic(engine.pc, 'energy', Math.max(1, Math.floor((max * POOPED_ENERGY_PERCENT) / 100)));
    lastEnergy = engine.pc.energy + 1;
    engine.updateHud?.();
  } else if (demo === 'dead' && !state.isDead) {
    // QA: dead where you stand (no croak teleport), e.g. on a Naraka street for the Hell Bar door.
    state = normalizeHellState({ ...state, isDead: true, croakedAt: Date.now(), visitId: state.visitId + 1 });
    forceMetabolic(engine.pc, 'energy', 0);
    engine.updateHud();
  } else if (demo === 'squish' && !state.isDead) {
    forceMetabolic(engine.pc, 'energy', 0);
    if (doCroak(engine)) {
      const already = HELL_ONE_GRAPES.slice(0, GRAPES_REQUIRED - 1).map((grape) => grape.id);
      state = { ...state, grapesSquished: already.length, squishedGrapeIds: already };
    }
  }
}

export const hellFeature = {
  id: 'hell',

  init(engine) {
    ensureHellItems();
    demoRan = false;
    publish(engine);
  },

  save() {
    return state;
  },

  restore(slice) {
    state = normalizeHellState(slice || {});
  },

  /** Where a reloaded game should start (dead players resume in Naraka). */
  reloadLocation(saved) {
    const decision = resolveReloadLocation(state, saved, Date.now());
    if (decision.action === 'resurrect') {
      const out = resurrect(state, { energy: 0, mood: 0 }, Date.now(), {});
      if (out.ok) state = out.state;
    }
    if (decision.action === 'none' || !decision.target) return null;
    return { tsid: decision.target.tsid, x: decision.target.x, y: decision.target.y };
  },

  ecologyOverride(street) {
    const row = narakaStreet(street.tsid);
    // Hell forbids animals; its archived spawners must not infer piggies.
    return row ? { label: row.label, sourceTsid: row.sourceTsid, counts: {}, empty: true } : null;
  },

  prepareStreet(street) {
    const row = narakaStreet(street.tsid);
    if (!row) return;
    street.label = row.label;
    street.hubId = HELL_LOCATION.hubId;
    street.hubName = HELL_LOCATION.hubName;
  },

  labelFor(tsid) {
    const row = narakaStreet(tsid);
    return row ? { street: row.label, hub: HELL_LOCATION.hubName, hubId: HELL_LOCATION.hubId } : null;
  },

  enterGate(tsid) {
    const redirect = enforceHellOnEnter(state, tsid, narakaStreet(tsid) ? HELL_LOCATION.hubId : '');
    return redirect ? { tsid: redirect.tsid, spawnX: redirect.x, spawnY: redirect.y } : null;
  },

  /** #2336/#2338: unbypassable Hell enforcement so minigame/party/home exits with bypassFeatureGates can never pull a dead player out of Naraka. */
  hellRedirect(tsid) {
    const redirect = enforceHellOnEnter(state, tsid, narakaStreet(tsid) ? HELL_LOCATION.hubId : '');
    return redirect ? { tsid: redirect.tsid, spawnX: redirect.x, spawnY: redirect.y } : null;
  },

  travelGate(tsid, engine, meta = {}) {
    // Ticket 823: Pooped holds only a real teleport (teleportation-feature passes via 'teleport').
    const gate = canTeleport(state, tsid, Date.now(), narakaStreet(tsid) ? HELL_LOCATION.hubId : '', { teleport: meta?.via === 'teleport' });
    return gate.ok ? null : { ok: false, msg: gate.error };
  },

  metabolicGate(stat, direction) {
    const gate = metabolicGate(state, stat, direction, Date.now());
    return gate.allowed ? null : { ok: false, msg: gate.text };
  },

  /** G888: the dead leave Naraka by its grapes, never a dead-end exit (features/dead-ends-feature.js). */
  deadEndRun() {
    return state.isDead ? 'dead' : null;
  },

  /** The Magic Rock leaves the dead alone. */
  holdQuestOffers() {
    return state.isDead ? true : null;
  },

  physics() {
    if (goreLocked) return { speed: 0, jump: 0 };
    return hellPhysics(state, Date.now());
  },

  onStreetEnter(street, engine) {
    const visit = noteNarakaVisit(state, street.tsid, street.hubId);
    state = visit.state;
    for (const event of visit.events) engine.achievement(event.counter, event.amount);
    const flag = hellHoleFlagForStreet(street.tsid);
    if (flag) {
      engine.questFlag(flag);
      // The quest event behind hell_hole's jump_hell_hole flag (js/quest-offers.js COUNTER_ROUTES, G163).
      engine.achievement('hell_hole_jumped', 1);
    }
    if (narakaStreet(street.tsid)) spawnGrapes(street, engine);
    spawnGrave(street, engine);
    demoSetup(engine);
    publish(engine);
  },

  onStreetClear() {
    grapeTargets = [];
    graveSprite = null;
    holeDropping = false;
  },

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    checkGoreWarning(engine, now);
    if (state.isDead) {
      // #2336/#2338 safety net: a dead player must always be in Naraka (never stranded in a party room or public street).
      const onHell = isInHell(engine.streetTsid, engine.street?.hubId);
      if (!onHell && engine.param('helldemo') !== 'dead' && !holeDropping && !engine.streetArriving) {
        holeDropping = true;
        // A trip that fails (false: a lost connection) is tried again 5 s later, never given up on.
        Promise.resolve()
          .then(() => engine.enter(HELL_LOCATION.tsid, { bypassFeatureGates: true, spawnX: HELL_LOCATION.spawnX, spawnY: HELL_LOCATION.spawnY }))
          .catch(() => false)
          .then((ok) => { if (ok === false) setTimeout(() => { holeDropping = false; }, 5000); });
        return;
      }
      // The Hell Hole: falling through Hell One's only floor gap.
      const hole = HELL_LOCATION.hellHole;
      const player = engine.player;
      if (
        isInHellOne(engine.streetTsid) &&
        player.x >= hole.x1 &&
        player.x <= hole.x2 &&
        player.y >= hole.rimY - 2 &&
        !holeDropping
      ) {
        holeDropping = true;
        // #965: the far left, falling onto the walkway, as the footage shows (js/hell.js hellHole.spawnX/Y).
        engine.enter(hole.destinationTsid, { bypassFeatureGates: true, spawnX: hole.spawnX, spawnY: hole.spawnY });
      }
      if (engine.param('hellautoplay') === '1' && now - autoplayAt > 450 && grapeTargets.length) {
        autoplayAt = now;
        const nearest = grapeTargets.reduce((best, t) =>
          Math.abs(t.sprite.x - player.x) < Math.abs(best.sprite.x - player.x) ? t : best
        );
        this.runVerb(nearest, 'squish', engine);
      }
      return;
    }
    if (!isFinite(engine.pc.energy)) return;
    if (engine.transientInstance() && !sharedInstanceHere(engine)) {
      // A quest's own room: no croak here (it lands in the next shared place), so its warning is said here too.
      warnLowEnergy(engine, now, { waits: true });
      return;
    }
    const energy = engine.pc.energy;
    // G289: on the first look after a load (lastEnergy null) too, so a gain that landed before
    // it (a badge reward at boot) still ends Pooped above 5% (metabolics_add_energy 66-70).
    if (lastEnergy == null || energy > lastEnergy) {
      const gained = onEnergyGained(state, engine.pc, now);
      state = gained.state;
      // G258: eating over 5% ends Pooped; drop its HUD buff and refresh data-hell-pooped.
      if (gained.removed) {
        applyEffects(gained.effects, engine);
        publish(engine);
      }
    }
    if (lastEnergy != null && energy < lastEnergy) {
      // metabolics_lose_energy 134: the loss counts toward today's energy_consumed (G200: Super Pooped).
      state = noteEnergyConsumed(state, lastEnergy - energy, now);
      const pooped = checkPooped(state, engine.pc, now, { energyConsumedToday: energyConsumedTodayFor(state, now) });
      if (pooped.applied) {
        state = pooped.state;
        applyEffects(pooped.effects, engine);
        publish(engine);
      }
    }
    lastEnergy = energy;
    // player.js onTimePlaying 837-843: while energy is 10% or less the warning repeats each minute
    // of play, not only when energy drops (ticket 45: a player stuck at 0 heard it once).
    // #1045: above 10% there is no warning to check (lowEnergyNow), so no state copy every frame.
    warnLowEnergy(engine, now);
    if (shouldCroak(engine.pc, state, {
      streetTsid: engine.streetTsid,
      hubId: engine.street?.hubId || '',
      now,
      // Ticket 238: a new day waiting at login refills first (game.js maybeNewDay).
      newDayPending: engine.newDayPending?.(now) === true,
    })) {
      lastEnergy = null;
      doCroak(engine);
    }
  },

  onNewDay(now, engine) {
    const result = hellNewDay(state, engine.pc, now, {
      streetExists: (tsid) => engine.streetExists(tsid),
    });
    state = result.state;
    applyEffects(result.effects, engine);
    const to = result.resurrection?.ok ? teleportFrom(result.effects) : null;
    if (to) engine.enter(to.tsid, { spawnX: to.x, spawnY: to.y, bypassFeatureGates: true });
    publish(engine);
  },

  verbsFor(target) {
    if (target.classId === 'graveside_marker') return [];
    if (target.classId !== 'bunch_of_grapes_hell') return null;
    return [
      {
        id: 'squish',
        label: 'squish',
        enabled: state.isDead,
        tooltip: HELL_TEXT.squishTooltip,
        reason: state.isDead ? '' : 'Only the dead have penance to squish.',
        durationMs: 600,
      },
    ];
  },

  runVerb(target, verbId, engine) {
    if (target.classId !== 'bunch_of_grapes_hell' || verbId !== 'squish') return false;
    const result = squishGrape(state, target.grapeId, Date.now());
    if (!result.ok) return true;
    state = result.state;
    applyEffects(result.effects, engine);
    engine.toast(
      result.canResurrect
        ? 'Penance paid!'
        : `${result.remaining} more bunch${result.remaining === 1 ? '' : 'es'} to squish.`,
      1800
    );
    publish(engine);
    if (result.canResurrect) setTimeout(() => doResurrect(engine), 900);
    else engine.save();
    return true;
  },

  /** items/wine_of_the_dead.js drink: the dead stop being Pooped; the living croak. */
  packVerbs(classTsid, engine) {
    if (classTsid !== 'wine_of_the_dead') return [];
    const cond = wineDrinkConditions(state, Date.now(), { beelzebooze: beelzeboozeUnderWay(engine) });
    return [{ id: 'drink', label: 'Drink', enabled: cond.state === 'enabled', reason: cond.reason, tooltip: cond.tooltip }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== 'wine_of_the_dead' || verbId !== 'drink') return false;
    if (countItem(engine.inv, 'wine_of_the_dead') < 1) return true;
    const beelzebooze = beelzeboozeUnderWay(engine);
    const result = drinkWineOfTheDead(state, { ...croakContext(engine), now: Date.now(), beelzebooze });
    if (!result.ok) {
      if (result.text) engine.toast(result.text, beelzebooze ? 5200 : 2200);
      return true;
    }
    state = result.state;
    clearPromptTimers();
    const to = result.teleport;
    applyEffects(result.effects, engine, { prompts: !to });
    engine.save();
    // The quest event behind hell_quest's drink_wotd flag (wine_of_the_dead.js:96 sets it on every drink; G163).
    // Drinking while alive croaks you into Hell One: send it once that loading card has gone,
    // so Beelzebooze's completion card follows the card instead of covering it (G177).
    const drank = () => engine.achievement('wine_of_the_dead:drink', 1);
    if (to) {
      lastEnergy = null;
      enterThenPrompt(engine, to, result.effects, drank);
    } else {
      drank();
    }
    publish(engine);
    return true;
  },

  /**
   * Another Glitch celebrates or mourns your grave (items/graveside_marker.js
   * 37-137 -> players/player.js recognizeDeath 1430). Commits the hell state and
   * returns js/hell.js recognizeDeath's result; the caller
   * (features/hell-tickets-feature.js, G163) applies its offer / ticket effects.
   */
  recognizeGrave({ type, recognizer, questState, packFull = false } = {}, engine) {
    const result = recognizeDeath(state, {
      type,
      recognizer,
      questState,
      packFull: packFull === true,
      streetTsid: engine.streetTsid,
      hubId: engine.street?.hubId || '',
    });
    if (!result.ok) return result;
    state = result.state;
    engine.save();
    publish(engine);
    return result;
  },

  /** QA / tests. */
  _state() {
    return state;
  },
  /** A place other players share with you (a group hall, a race, a party): energy runs down there, so going away by itself does too (game.js tickAvatarAfk). */
  sharedInstance(engine) {
    return sharedInstanceHere(engine) || null;
  },
  isDead() {
    return state.isDead;
  },
  inHell(tsid) {
    return isInHell(tsid);
  },
  /**
   * Resurrect right away (the Get Out of Hell Free Card,
   * upgrade_card_instant_resurrection.js): pc.resurrect() then, with
   * `full`, +999999 energy and mood, i.e. both tanks full (metabolics_add_mood
   * caps at metabolics.mood.top, the energy tank: G965).
   */
  resurrectNow(engine, { full = false, activity = 'You squished your way out of Naraka. Welcome back!' } = {}) {
    if (!state.isDead) return false;
    return doResurrect(engine, { full, activity });
  },
};
