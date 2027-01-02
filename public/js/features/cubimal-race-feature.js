/**
 * Cubimal figures out of the box (G95): Race, Name / Rename, and the source
 * "set free, with love" conversation and farewell flight. Rules and numbers
 * live in js/cubimals.js (npc_cubimal_base, in every items/npc_cubimal_*.js).
 *
 * As in the source these are pack verbs. Race (verbs.race 488) takes the
 * figure out of the pack, sets it down at the player's feet with
 * CUBIMAL_WIND_UP, and after 2 s it runs right at randInt(15, 85) for
 * randInt(2, 10) s (CUBIMAL_RACE loop), stopping early at a platform edge or
 * 200 px from the street's right end. It winds down, the activity reads
 * "Your Chick Cubimal went 7.24 planks before stopping.", 8.9 planks counts
 * toward The Loneliness of the Long Distance Cubimal, 31 figures racing on one
 * street at once earn The Swarm, and 3 s later the figure is back in the pack.
 * While it races it cannot be picked up (canPickup 525). Leaving the street
 * or reloading puts racing figures straight back in the pack.
 *
 * Name / Rename (animal_naming.js) keep one name per figure class; the bubble
 * reads 'And they shall call me "Sprocket"'. A named figure goes by its name
 * on hover while racing, on its pack card and slot tooltip, and as a dropped
 * stack (itemDisplayName), its figure type beside the name. Set free (game.js setPackedCubimalFree asks this feature through
 * query('confirmCubimalFree')) opens the source conversation; on yes the
 * figure leaves the pack, poofs in 80 px ahead of the player and 60 px up,
 * says one of the five farewells at 300 ms, and at 2.5 s flies 1000 px up in
 * 1.5 s with SPINACHJUMP as game.js pays the Imagination (setFree 1041).
 *
 * I818 (ours): Race pressed in an open bag shuts that bag, so nothing hides the run, and the
 * bag opens again once the racer is back in it: not when another bag, menu or panel was opened
 * meanwhile, nor when the racer landed elsewhere (its slot taken, or the street left).
 *
 * Dropping and picking up a figure are the pack's own Drop and the dropped
 * stack's pick up (js/world-items.js), saved per street.
 *
 * Online (#896, register G947): the race is the street's, as in Glitch, where
 * the figure stood on the location and the server moved it for everyone there
 * (apiPutItemIntoPosition, apiFindPath + setAndBroadcastState('race')) and the
 * planks line went to the whole location (location.js sendActivity 4068-4080).
 * Your game still rolls and walks your own figure; it tells the realtime server
 * (cubimal_race.go: cubi_race, then cubi_race_end with where it stopped), which
 * tells the street. Other players' figures are drawn here from cubi_race /
 * cubi_races, run the same roll over the same street, stop where their owner's
 * game said (cubi_race_end), and their line reads "Ada's Chick Cubimal went 7.24
 * planks before stopping." in the activity feed. The server counts The Swarm
 * from every player's figures on the street (cubi_swarm grants it).
 *
 * Online too (R3, the #896 follow-up): a figure set free poofs in and flies off
 * for everyone on the street, and a figure's new name is said over its owner to
 * the street, as Glitch's location saw them (onConversation 855
 * createItemStackWithPoof, setFree 1041 apiMoveToXY with setAndBroadcastState;
 * include/animal_naming.js 49 sendBubble with no pc: location.apiSendMsg,
 * item.js 562-599). The goodbye and SPINACHJUMP stay the owner's, as in Glitch
 * (sendResponse and announce_sound to the pc). Your game tells the realtime
 * server (cubimal_free.go: cubi_free, cubi_named), which tells the street.
 *
 * Tottly's Toys (solo Feats, G143): a race of 5 planks or more gives +2
 * (raceEnd, npc_cubimal_*.js:942). Battles are features/cubimal-battle-feature.js
 * (G40); a figure's battle level rides in its copy's words beside its name, so
 * a race, a rename or a reload keeps it. Not here: sloth taunts (no source:
 * npc_sloth has no race hook).
 *
 * Art: the client's CC0 race recordings, assets/sprites/cubimals/*_race.webp
 * (tools/cubimal-race-art.mjs), 60 frames at 30 fps, frame 0 for the wound-down
 * state. Each has a 3x render from its vector SWF beside it (*_race@3x.webp,
 * tools/vector-sprites/cubimals.json) that sprite-sheets.js swaps in when the
 * racer is first drawn on a dense screen.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&cubimaldemo=race
 *   (&cubimalitem=npc_cubimal_<slug>, default the Chick) puts the figure in the
 *   pack. &cubimalautoplay=race | name | free | drop | 1 (name, race, rename,
 *   drop, pick up, set free). &cubimalracespeed=15..85 and
 *   &cubimalracesecs=2..10 pin the roll; &cubimalname=<name>;
 *   &cubimalfreeroll=0..1 picks the farewell. Screenshot holds:
 *   &cubimalnamehold=1 (Name Me! box), &cubimalwindhold=1 (wound up),
 *   &cubimaldrophold=1 (on the ground), &cubimalfreehold=1 (conversation),
 *   &cubimalflighthold=1 (farewell bubble).
 *   Canvas: cubimalRaceState, cubimalRaceClass, cubimalRaceSpeed,
 *   cubimalRaceSecs, cubimalRacePlanks, cubimalRaceMessage, cubimalRacing,
 *   cubimalLongDistance, cubimalName, cubimalNameBubble, cubimalFlight,
 *   cubimalStep, cubimalInPack.
 */

import { addItem, countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { copyForVerb, copyTag, copyTags, migrateClassTag, setCopyTag, takeToolCopy } from '../tools.js?v=ea13537f';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c1e7c6b1';
import { landingY, walkSurfaceY } from '../walk-surface.js?v=16fd1968';
import { playPoofIn, poofInAlpha } from '../overlay-art.js?v=41a46319';
import {
  CUBIMAL_FREE,
  CUBIMAL_FREE_RESPONSES,
  CUBIMAL_NAMING,
  CUBIMAL_RACE,
  advanceCubimalRacer,
  cubimalFreeQuestion,
  cubimalFreeResponseIndex,
  cubimalInfo,
  cubimalNameBubble,
  cubimalNameVerb,
  cubimalRaceEndMessage,
  cubimalRaceOutcome,
  cubimalRacePlanks,
  cubimalRacePxPerSec,
  cubimalRaceSheet,
  cubimalRaceVerbMessage,
  isCubimal,
  nameCubimal,
  rollCubimalRace,
} from '../cubimals.js?v=82649e36';
import { cleanCopyTagOf } from '../copy-tags.js?v=d8bf1c61';
import { packSlotFor } from '../pack-slot-qa.js?v=1d74bf2d';
import { cubimalBattleLabel, cubimalBattleStats, cubimalTagName, cubimalTagWith } from '../cubimal-battle.js?v=4679d820';
import { readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { OBJECT_NAME_NEEDS_MSG, strippedNameNotice } from '../object-names.js?v=7bf96d88';

export const CUBIMAL_RACE_FEATURE_ID = 'cubimal-race';
/** What a figure saying goodbye keeps its slot under (bags-feature packGoesOut), apart from the racers'. */
const FREE_ID = 'cubimal-free';
const DEMO_DEFAULT = 'npc_cubimal_chick';
/**
 * itemDef in_foreground: true puts the figure over other items (FG_ITEM), still under the avatars
 * (zIndex 50; MiddleGroundRenderer.setupEndShapes 111-171).
 */
const RACER_Z = 40;

let loader = null;
/**
 * Each figure's own name (npc_cubimal_chick.js 437-483 user_name, an instance prop): the copy's words
 * in js/tools.js (row.tags), so a new figure has none and two of a kind keep their own (2026-11-04;
 * before, one name per class). `eng` is the engine the last verb or restore ran with.
 */
let eng = null;

function nameOf(classTsid, copy = null) {
  const tools = eng?.toolState;
  if (!tools || !isCubimal(classTsid)) return '';
  const at = copyForVerb(tools, classTsid, copy);
  const t = at >= 0 ? copyTag(tools, classTsid, at) : null;
  return cubimalTagName(t);
}

/** One copy's whole words (its name, and its battle level once it has won: js/cubimal-battle.js). */
function tagOf(classTsid, copy = null) {
  const tools = eng?.toolState;
  if (!tools || !isCubimal(classTsid)) return null;
  const at = copyForVerb(tools, classTsid, copy);
  return at >= 0 ? copyTag(tools, classTsid, at) : null;
}

/** The pure rules' { class: name } view of one copy (js/cubimals.js nameCubimal / cubimalNameVerb). */
function namesOf(classTsid, copy = null) {
  const n = nameOf(classTsid, copy);
  return n ? { [classTsid]: n } : {};
}
/** Live racers: { classTsid, sprite, target, state, x, y, startX, speed, secs, ... }. */
let racers = [];
/** Farewell flights after a set free. */
let flights = [];
let poofs = [];
let racedTotal = 0;
let lastRace = null;
let nameBubble = '';
let nameModal = null;
let raceLoop = null;
/** I818: a bag whose racer is back, waiting to open (tickReopenBag). */
let reopenBag = '';
let demoStarted = false;
let demoTimers = [];
let step = '';
/** #896: the realtime session (client + its listeners), other players' figures racing here (by id), refs. */
let session = null;
const others = new Map();
let raceRef = 0;
let heard = '';
/** R3: the last free and name heard from another player (canvas QA). */
let freeHeard = '';
let nameHeard = '';
/** How long another player's figure that stopped waits for its owner's planks before it goes. */
const OTHER_END_WAIT_MS = 8_000;

const now = () => Date.now();

function publish(engine) {
  if (!engine?.setData) return;
  const active = racers.filter((r) => r.state !== 'returned');
  engine.setData('cubimalRacing', String(active.length));
  engine.setData('cubimalRaceState', active[0]?.state || lastRace?.state || 'idle');
  engine.setData('cubimalRaceClass', active[0]?.classTsid || lastRace?.classTsid || '');
  engine.setData('cubimalRaceSpeed', String(active[0]?.speed ?? lastRace?.speed ?? ''));
  engine.setData('cubimalRaceSecs', String(active[0]?.secs ?? lastRace?.secs ?? ''));
  engine.setData('cubimalRacePlanks', lastRace?.planks == null ? '' : String(lastRace.planks));
  engine.setData('cubimalRaceMessage', lastRace?.message || '');
  engine.setData('cubimalLongDistance', lastRace?.longDistance ? '1' : '0');
  engine.setData('cubimalRaced', String(racedTotal));
  const named = [];
  if (engine.toolState && engine.inv) {
    for (const k of Object.keys(engine.inv)) {
      if (!isCubimal(k)) continue;
      for (const t of copyTags(engine.toolState, k)) if (cubimalTagName(t)) named.push(`${k.replace('npc_cubimal_', '')}:${cubimalTagName(t)}`);
    }
  }
  engine.setData('cubimalName', named.join(','));
  engine.setData('cubimalNameBubble', nameBubble);
  engine.setData('cubimalFlight', flights.length ? flights[0].phase : '');
  engine.setData('cubimalStep', step);
  engine.setData('cubimalRaceOthers', String(others.size));
  engine.setData('cubimalRaceHeard', heard);
  engine.setData('cubimalFreeHeard', freeHeard);
  engine.setData('cubimalNameHeard', nameHeard);
  if (engine.inv) {
    const owned = Object.keys(engine.inv).filter((k) => isCubimal(k) && countItem(engine.inv, k) > 0);
    engine.setData('cubimalInPack', owned.map((k) => k.replace('npc_cubimal_', '')).join(','));
  }
}

function labelFor(classTsid, copy = null, name = null) {
  return (name ?? nameOf(classTsid, copy)) || cubimalInfo(classTsid)?.label || 'Cubimal';
}

function feetY(engine, x, y) {
  return landingY(engine.platforms, x, y - 4) ?? walkSurfaceY(engine.platforms, x, y, { up: 120, down: 120 }) ?? y;
}

function makeFigure(engine, classTsid, x, y, dir = 1) {
  const PIXI = engine.PIXI;
  const def = cubimalRaceSheet(classTsid);
  const ready = Boolean(def && loader?.ready(def));
  const sprite = new PIXI.AnimatedSprite(ready ? loader.frames(def) : [PIXI.Texture.EMPTY]);
  standOnFeet(sprite);
  sprite.x = x;
  sprite.y = y;
  if (dir < 0 && sprite.scale) sprite.scale.x = -Math.abs(sprite.scale.x || 1);
  sprite.zIndex = RACER_Z;
  sprite.label = 'cubimal-figure';
  sprite.animationSpeed = pixiSpeed(CUBIMAL_RACE.fps);
  sprite.loop = true;
  sprite.gotoAndStop(0);
  engine.entityLayer?.addChild(sprite);
  // A figure won this session may not have its sheet yet: swap the frames in when it lands.
  if (!ready && def && loader) {
    // #1006: swapped in once the picture is there (a lazy sheet's placeholder is no picture).
    loader.want(def).then(() => {
      const frames = loader.ready(def) ? loader.frames(def) : [];
      if (sprite.destroyed || !frames.length) return;
      const playing = sprite.playing;
      sprite.textures = frames;
      if (playing) sprite.play();
      else sprite.gotoAndStop(0);
    });
  }
  return sprite;
}

function destroySprite(sprite) {
  if (!sprite) return;
  if (sprite.parent) sprite.parent.removeChild(sprite);
  if (!sprite.destroyed) sprite.destroy({ children: true });
}

/**
 * cubimals.js onConversation 855: createItemStackWithPoof, so the figure
 * appears in Tiny Speck's proto_puff (js/overlay-art.js playPoofIn, G272),
 * centred on it. (x, y) is the figure's feet.
 */
function poof(engine, x, y) {
  const h = playPoofIn(engine.PIXI, { layer: engine.fxLayer || engine.entityLayer, x, bottom: y, itemH: 40 });
  poofs.push({ h, at: now() });
}

// —— Race ———————————————————————————————————————————————————————————————

function busyForCubimal(engine) {
  // #1774 / #2045: Glitch's npc_cubimal_base verbs.race has no location restriction, so own homes,
  // visited homes (MPH_* scenes), and leave-free interior rooms (HALLCLUB_*/HALLLIB_*) allow racing.
  return Boolean(
    engine.query?.('homeEditMode', engine) ||
      engine.busy?.({ ignoreHome: true, ignoreInstance: Boolean(readVisitScene(engine.streetTsid) || engine.sceneLeavesFree?.()) })
  );
}

function sameRaceStreet(msgStreet, engine, client) {
  if (!msgStreet) return true;
  if (client?.street && msgStreet === client.street) return true;
  if (engine?.streetTsid && msgStreet === engine.streetTsid) return true;
  return !client?.street && !engine?.streetTsid;
}

function startRace(engine, classTsid, copy = null) {
  eng = engine;
  const info = cubimalInfo(classTsid);
  const player = engine.player;
  if (!info || !player || !engine.started) return false;
  if (busyForCubimal(engine)) {
    engine.toast?.('Not right now.');
    return false;
  }
  // The figure picked races, with its own name; it leaves the pack from its own slot.
  const at = engine.toolState ? copyForVerb(engine.toolState, classTsid, copy) : -1;
  const raceName = at >= 0 ? nameOf(classTsid, at) : '';
  const raceTag = at >= 0 ? tagOf(classTsid, at) : null;
  // npc_cubimal_*.js former_slot and former_container: it comes back to the slot it left (#1885).
  const home = at >= 0 ? engine.query?.('packGoesOut', CUBIMAL_RACE_FEATURE_ID, classTsid, at, engine) ?? null : null;
  const bag = home == null ? '' : engine.query?.('packHomeBag', home) || '';
  if (at >= 0) {
    engine.query?.('packTakeUnit', classTsid, at, 1, engine);
    takeToolCopy(engine.toolState, classTsid, { copy: at });
  }
  if (countItem(engine.inv, classTsid) < 1 || !removeItem(engine.inv, classTsid, 1)) {
    engine.toast?.('That Cubimal is no longer in your pack.');
    return false;
  }
  const x = Math.round(player.x);
  const y = feetY(engine, x, player.y);
  // #1775: race in the direction the player is facing (1 right, -1 left).
  const dir = player.facing === 'left' || Number(player.facing) < 0 ? -1 : 1;
  const sprite = makeFigure(engine, classTsid, x, y, dir);
  // onRaceStart's roll, made as the figure goes down so the street can be told it (#896).
  const roll = rollCubimalRace(Math.random, { speed: engine.param('cubimalracespeed'), secs: engine.param('cubimalracesecs') });
  const racer = {
    classTsid,
    name: raceName,
    tag: raceTag,
    home,
    sprite,
    target: null,
    state: 'windup',
    x,
    y,
    startX: x,
    dir,
    roll,
    speed: null,
    secs: null,
    placedAt: now(),
    startAt: 0,
    endAt: 0,
    returnAt: 0,
    ref: 0,
    /** I818: the open bag this race shut, to open again when the racer is back in it. */
    shutBag: '',
  };
  racer.target = engine.register({
    classId: 'cubimal_racer',
    featureId: CUBIMAL_RACE_FEATURE_ID,
    label: labelFor(classTsid, null, raceName),
    subtitle: info.label,
    sprite,
    state: { classTsid },
  });
  racers.push(racer);
  if (bag && engine.query?.('packOpenBag') === bag) {
    engine.query('packToggleBag', bag, engine);
    racer.shutBag = bag;
  }
  tellStreet(engine, racer);
  engine.playSound?.('CUBIMAL_WIND_UP', { volume: 0.7 });
  engine.pushActivity?.(cubimalRaceVerbMessage(classTsid));
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
  return true;
}

function raceStart(engine, racer) {
  const pins = { speed: engine.param('cubimalracespeed'), secs: engine.param('cubimalracesecs') };
  const roll = racer.roll || rollCubimalRace(Math.random, pins);
  racer.speed = roll.speed;
  racer.secs = roll.secs;
  racer.startX = Math.round(racer.x);
  racer.startAt = now();
  racer.endAt = racer.startAt + roll.secs * 1000;
  racer.state = 'racing';
  racer.sprite?.gotoAndPlay?.(0);
  if (!raceLoop) raceLoop = engine.playSoundLoop?.('CUBIMAL_RACE', { intervalMs: 3_400, volume: 0.55 }) || null;
  // isSwarm: every figure out racing on this street (wind-up, run, wind-down) counts.
  const out = racers.filter((r) => r.state !== 'returned').length;
  if (out >= CUBIMAL_RACE.swarmSize) engine.grantAchievement?.(CUBIMAL_RACE.swarmAchievement);
  publish(engine);
}

function raceEnd(engine, racer) {
  racer.state = 'stopped';
  racer.sprite?.gotoAndStop?.(0);
  const planks = cubimalRacePlanks(racer.startX, racer.x, racer.dir);
  const message = cubimalRaceEndMessage(racer.classTsid, planks);
  const outcome = cubimalRaceOutcome(planks);
  // npc_cubimal_*.js onRaceEnd 941-942: Tottly's Toys +2 at 5 planks or more (G143).
  if (planks >= 5) engine.featsIncrement?.('tottlys_toys', 2);
  // #896: where it stopped, for the street's planks line (the server holds it to the roll).
  if (racer.ref && session?.client) session.client.send('cubi_race_end', { ref: racer.ref, x: Math.round(racer.x) });
  racer.returnAt = now() + CUBIMAL_RACE.returnMs;
  racedTotal += 1;
  lastRace = {
    classTsid: racer.classTsid,
    speed: racer.speed,
    secs: racer.secs,
    planks,
    message,
    longDistance: outcome.longDistance,
    state: 'stopped',
  };
  if (!racers.some((r) => r.state === 'racing')) {
    raceLoop?.stop?.();
    raceLoop = null;
  }
  engine.playSound?.('CUBIMAL_WIND_DOWN', { volume: 0.7 });
  engine.pushActivity?.(message);
  engine.toast?.(message, 4_200);
  if (outcome.longDistance) engine.achievement?.(CUBIMAL_RACE.longDistanceCounter, 1);
  publish(engine);
}

function returnToPack(engine, racer, { quiet = false } = {}) {
  if (racer.state === 'returned') return;
  racer.state = 'returned';
  const bag = quiet ? '' : racer.shutBag;
  const inBag = bag ? engine.query?.('packCountInBag', bag, racer.classTsid, engine) || 0 : 0;
  engine.query?.('packComesBack', CUBIMAL_RACE_FEATURE_ID, racer.classTsid, racer.home);
  addItem(engine.inv, racer.classTsid, 1);
  // Back in the pack with its own name (the copy that just arrived is the last).
  const back = racer.tag ?? (racer.name || null);
  if (back && engine.toolState) setCopyTag(engine.toolState, racer.classTsid, countItem(engine.inv, racer.classTsid) - 1, back);
  if (racer.target) engine.unregister?.(racer.target);
  else destroySprite(racer.sprite);
  racer.sprite = null;
  racer.target = null;
  if (lastRace && lastRace.classTsid === racer.classTsid) lastRace.state = 'returned';
  if (bag && (engine.query?.('packCountInBag', bag, racer.classTsid, engine) || 0) > inBag) reopenBag = bag;
  if (!quiet) {
    engine.refreshPack?.();
    engine.save?.();
  }
}

/**
 * I818: opens the bag its racer is back in, once the player stands still (on a phone the bag covers
 * the joystick). Something else open by then (another bag, a menu, a panel): it stays shut.
 */
function tickReopenBag(engine) {
  if (!reopenBag) return;
  const other = engine.query?.('packOpenBag') || engine.busy?.({ ignoreHome: true, ignoreInstance: true, ignoreHold: true });
  if (!other && (Math.abs(Number(engine.player?.vx) || 0) > 1 || Math.abs(Number(engine.player?.vy) || 0) > 1)) return;
  const bag = reopenBag;
  reopenBag = '';
  if (other) return;
  engine.query?.('packToggleBag', bag, engine);
  engine.refreshPack?.();
}

function tickRacers(engine) {
  const t = now();
  const worldW = Math.max(0, Number(engine.worldW) || 0);
  const rightLimit = Math.max(0, worldW - CUBIMAL_RACE.rightMargin);
  const leftLimit = Math.min(CUBIMAL_RACE.rightMargin, worldW);
  const surface = (x, y) => walkSurfaceY(engine.platforms, x, y, { up: 24, down: 24 });
  const bagNow = racers.some((r) => r.shutBag) ? engine.query?.('packOpenBag') || '' : '';
  for (const racer of racers) {
    // I818: the player opened a bag during the race; from here their choice stands.
    if (bagNow) racer.shutBag = '';
    // &cubimalwindhold=1 (QA) keeps the figure wound up at the player's feet.
    if (racer.state === 'windup' && t - racer.placedAt >= CUBIMAL_RACE.windUpMs && engine.param('cubimalwindhold') !== '1') raceStart(engine, racer);
    if (racer.state === 'racing') {
      const elapsed = Math.min(t, racer.endAt) - racer.startAt;
      const dir = racer.dir < 0 ? -1 : 1;
      const targetX = racer.startX + dir * (cubimalRacePxPerSec(racer.speed) * elapsed) / 1000;
      const limitX = dir < 0 ? leftLimit : rightLimit;
      const next = advanceCubimalRacer(racer, targetX, surface, limitX);
      racer.x = next.x;
      racer.y = next.y;
      if (racer.sprite && !racer.sprite.destroyed) {
        racer.sprite.x = racer.x;
        racer.sprite.y = racer.y;
      }
      // onPathing: arriving or a broken path ends the race early.
      if (next.blocked || t >= racer.endAt) raceEnd(engine, racer);
    }
    if (racer.state === 'stopped' && t >= racer.returnAt) {
      returnToPack(engine, racer);
      publish(engine);
    }
  }
  racers = racers.filter((r) => r.state !== 'returned');
}

// —— Online: the street's races (#896) ————————————————————————————————————————

function isMp(engine) {
  return engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
}

function myId() {
  return Number(session?.client?.me?.id) || 0;
}

/** verbs.race's apiPutItemIntoPosition: the street hears of your figure and its roll. */
function tellStreet(engine, racer) {
  if (!isMp(engine)) return;
  ensureSession(engine);
  const client = session?.client;
  if (!client || client.state !== 'online') return;
  raceRef += 1;
  const sent = client.send('cubi_race', {
    ref: raceRef,
    c: racer.classTsid,
    name: racer.name || '',
    x: Math.round(racer.x),
    y: Math.round(racer.y),
    dir: racer.dir < 0 ? -1 : 1,
    speed: racer.roll.speed,
    secs: racer.roll.secs,
  });
  if (sent) racer.ref = raceRef;
}

/** Another player's figure set down on this street (cubi_race, cubi_races). */
function addOther(engine, race) {
  if (!race || !isCubimal(race.c) || Number(race.owner) === myId()) return;
  const id = String(race.id || '');
  if (!id || others.has(id)) return;
  const x = Math.round(Number(race.x) || 0);
  const y = feetY(engine, x, Number(race.y) || 0);
  const dir = Number(race.dir) < 0 ? -1 : 1;
  const sprite = makeFigure(engine, race.c, x, y, dir);
  const roll = rollCubimalRace(() => 0, { speed: race.speed, secs: race.secs });
  const placedAt = now() - Math.max(0, Number(race.ago) || 0);
  const other = {
    id,
    owner: Number(race.owner) || 0,
    ownerName: String(race.name || ''),
    classTsid: race.c,
    sprite,
    target: null,
    state: 'windup',
    x,
    y,
    startX: x,
    dir,
    speed: roll.speed,
    secs: roll.secs,
    placedAt,
    startAt: placedAt + CUBIMAL_RACE.windUpMs,
    endAt: placedAt + CUBIMAL_RACE.windUpMs + roll.secs * 1000,
    returnAt: 0,
  };
  const kind = cubimalInfo(race.c)?.label || 'Cubimal';
  other.target = engine.register({
    classId: 'cubimal_racer',
    featureId: CUBIMAL_RACE_FEATURE_ID,
    label: String(race.label || kind),
    subtitle: other.ownerName ? `${other.ownerName}'s ${kind}` : kind,
    sprite,
    state: { classTsid: race.c, owner: other.owner },
  });
  others.set(id, other);
  publish(engine);
}

function removeOther(engine, id) {
  const o = others.get(id);
  if (!o) return;
  others.delete(id);
  if (o.target) engine.unregister?.(o.target);
  else destroySprite(o.sprite);
  o.sprite = null;
  publish(engine);
}

function clearOthers(engine) {
  for (const id of [...others.keys()]) removeOther(engine, id);
}

/** onRaceEnd for another player's figure: it stops where its owner's game said, and the street reads the line. */
function otherEnd(engine, msg) {
  const o = others.get(String(msg.id || ''));
  if (!o) return;
  const x = Number(msg.x);
  if (Number.isFinite(x)) {
    o.x = x;
    const y = walkSurfaceY(engine.platforms, x, o.y, { up: 120, down: 120 });
    if (y != null) o.y = y;
  }
  o.state = 'stopped';
  o.returnAt = now() + CUBIMAL_RACE.returnMs;
  if (o.sprite && !o.sprite.destroyed) {
    o.sprite.x = o.x;
    o.sprite.y = o.y;
    o.sprite.gotoAndStop?.(0);
  }
  const text = String(msg.text || '');
  if (text) {
    heard = text;
    engine.pushActivity?.(text);
  }
  publish(engine);
}

function tickOthers(engine) {
  const t = now();
  const worldW = Math.max(0, Number(engine.worldW) || 0);
  const rightLimit = Math.max(0, worldW - CUBIMAL_RACE.rightMargin);
  const leftLimit = Math.min(CUBIMAL_RACE.rightMargin, worldW);
  const surface = (x, y) => walkSurfaceY(engine.platforms, x, y, { up: 24, down: 24 });
  for (const o of [...others.values()]) {
    if (o.state === 'windup' && t >= o.startAt) {
      o.state = 'racing';
      o.sprite?.gotoAndPlay?.(0);
    }
    if (o.state === 'racing') {
      const elapsed = Math.min(t, o.endAt) - o.startAt;
      const dir = o.dir < 0 ? -1 : 1;
      const targetX = o.startX + dir * (cubimalRacePxPerSec(o.speed) * elapsed) / 1000;
      const limitX = dir < 0 ? leftLimit : rightLimit;
      const next = advanceCubimalRacer(o, targetX, surface, limitX);
      o.x = next.x;
      o.y = next.y;
      if (o.sprite && !o.sprite.destroyed) {
        o.sprite.x = o.x;
        o.sprite.y = o.y;
      }
      // Run out: it waits, wound down, for its owner's planks.
      if (next.blocked || t >= o.endAt) {
        o.state = 'waiting';
        o.sprite?.gotoAndStop?.(0);
      }
    }
    if (o.state === 'waiting' && t >= o.endAt + OTHER_END_WAIT_MS) removeOther(engine, o.id);
    if (o.state === 'stopped' && t >= o.returnAt) removeOther(engine, o.id);
  }
}

function ensureSession(engine) {
  if (!isMp(engine)) return session;
  const client = engine.query('realtimeClient');
  if (session?.client === client) return session;
  for (const off of session?.offs || []) off?.();
  const offs = [];
  const on = (kind, fn) => offs.push(client.on(kind, (msg) => fn(msg || {}, eng || engine)));
  session = { client, offs };
  on('msg:cubi_race', (msg, e) => addOther(e, msg.race));
  on('msg:cubi_races', (msg, e) => {
    if (!sameRaceStreet(msg.street, e, client)) return;
    clearOthers(e);
    for (const race of Array.isArray(msg.races) ? msg.races : []) addOther(e, race);
  });
  on('msg:cubi_race_end', (msg, e) => otherEnd(e, msg));
  on('msg:cubi_race_gone', (msg, e) => removeOther(e, String(msg.id || '')));
  // R3: a figure set free and a figure named, as the street sees them.
  on('msg:cubi_free', (msg, e) => otherFlight(e, msg));
  on('msg:cubi_named', (msg, e) => otherNamed(e, msg));
  // isSwarm: 31 figures racing on the street, every player's counted.
  on('msg:cubi_swarm', (msg, e) => {
    for (const id of Array.isArray(msg.grant) ? msg.grant : []) if (id === CUBIMAL_RACE.swarmAchievement) e.grantAchievement?.(id);
  });
  return session;
}

// —— Name / Rename ————————————————————————————————————————————————————————

function closeNameModal() {
  if (nameModal?.parentElement) nameModal.parentElement.removeChild(nameModal);
  nameModal = null;
}

/** The Name Me! box's OK (exported for the tests, which have no page). */
export function applyCubimalName(engine, classTsid, value, copy = null) {
  return applyName(engine, classTsid, value, copy);
}

function applyName(engine, classTsid, value, copy = null) {
  eng = engine;
  const at = engine.toolState ? copyForVerb(engine.toolState, classTsid, copy) : -1;
  const res = nameCubimal(namesOf(classTsid, at), classTsid, value);
  if (!res.ok) {
    if (res.reason === 'empty' && String(value ?? '').trim()) engine.toast?.(OBJECT_NAME_NEEDS_MSG, 2400);
    return false;
  }
  // The name only: a figure's battle level stays with it (js/cubimal-battle.js).
  if (at >= 0) setCopyTag(engine.toolState, classTsid, at, cubimalTagWith(copyTag(engine.toolState, classTsid, at), { name: res.name }));
  nameBubble = res.bubble;
  const player = engine.player;
  if (player) engine.say?.({ sprite: player, label: cubimalInfo(classTsid)?.label || '' }, res.bubble, res.bubbleMs);
  else engine.toast?.(res.bubble, res.bubbleMs);
  if (res.stripped) engine.toast?.(strippedNameNotice(res.name), 3200);
  engine.achievement?.(res.counter, 1);
  tellNamed(engine, classTsid, res.name);
  // The pack card and slot tooltip read the name (itemDisplayName).
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
  return true;
}

/** askPlayer 'Name Me!' / 'Rename Me!' with input_label 'My new name:' (verbs.name 446, verbs.rename 478). */
function openNameModal(engine, classTsid, copy = null) {
  eng = engine;
  closeNameModal();
  if (typeof document === 'undefined') return null;
  const verb = cubimalNameVerb(namesOf(classTsid, copy), classTsid);
  const host = document.getElementById('verb-menu')?.parentElement || document.body;
  const wrap = document.createElement('div');
  wrap.className = 'verb-menu animal-name-modal cubimal-name-modal';
  wrap.id = 'cubimal-name-modal';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `
    <div class="verb-menu-card">
      <div class="verb-menu-head">
        <div class="verb-menu-title"></div>
        <button type="button" class="verb-menu-x" aria-label="Cancel">×</button>
      </div>
      <form style="padding:0.2rem 0.85rem 0.85rem;display:grid;gap:0.55rem">
        <label style="font-size:0.82rem;opacity:0.75"></label>
        <input type="text" maxlength="${CUBIMAL_NAMING.maxLength}" autocomplete="off" spellcheck="false"
          style="font:inherit;padding:0.45rem 0.6rem;border:1px solid #d9ccb3;border-radius:8px;background:#fff" />
        <div style="display:flex;gap:0.5rem;justify-content:flex-end">
          <button type="button" data-cancel class="verb-choice prompt-btn">Cancel</button>
          <button type="submit" class="verb-choice prompt-btn prompt-ok">OK</button>
        </div>
      </form>
    </div>`;
  wrap.querySelector('.verb-menu-title').textContent = verb.title;
  wrap.querySelector('label').textContent = CUBIMAL_NAMING.inputLabel;
  const input = wrap.querySelector('input');
  input.value = verb.value;
  const cancel = () => closeNameModal();
  wrap.querySelector('.verb-menu-x').addEventListener('click', cancel);
  wrap.querySelector('[data-cancel]').addEventListener('click', cancel);
  wrap.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = input.value;
    closeNameModal();
    applyName(engine, classTsid, value, copy);
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  });
  host.appendChild(wrap);
  nameModal = wrap;
  requestAnimationFrame(() => input.focus());
  return wrap;
}

// —— Set free, with love ——————————————————————————————————————————————————

function startFlight(engine, classTsid, response, { done = null, roll = 0, label = null, tag = null, home = null } = {}) {
  const player = engine.player;
  if (!player) return null;
  const x = Math.round(player.x + CUBIMAL_FREE.offsetX);
  const y = Math.round(player.y + CUBIMAL_FREE.offsetY);
  poof(engine, x, y);
  const sprite = makeFigure(engine, classTsid, x, y);
  flights.push({
    classTsid,
    sprite,
    target: { sprite, label: label ?? labelFor(classTsid) },
    response,
    y0: y,
    at: now(),
    phase: 'poof',
    done,
    roll,
    tag,
    home,
    paid: !done,
  });
  publish(engine);
  return { x, y };
}

/**
 * R3: another player's figure set free on this street (cubi_free): it poofs in where their game put
 * it and flies off on the same clock. Its goodbye and SPINACHJUMP were its owner's (sendResponse and
 * announce_sound to the pc), so it says nothing here and nobody is paid.
 */
function otherFlight(engine, msg) {
  if (!isCubimal(msg.c) || Number(msg.owner) === myId()) return;
  const x = Math.round(Number(msg.x));
  const y = Math.round(Number(msg.y));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  poof(engine, x, y);
  const sprite = makeFigure(engine, msg.c, x, y);
  const kind = cubimalInfo(msg.c)?.label || 'Cubimal';
  flights.push({ classTsid: msg.c, sprite, target: { sprite, label: String(msg.label || kind) }, response: null, y0: y, at: now(), phase: 'poof', done: null, roll: 0, paid: true, other: true });
  freeHeard = `${Number(msg.owner) || 0}:${msg.c}:${x},${y}`;
  publish(engine);
}

/** R3: another player named a figure (cubi_named): the bubble over them, as the location heard it. */
function otherNamed(engine, msg) {
  if (!isCubimal(msg.c) || Number(msg.owner) === myId()) return;
  const name = String(msg.label || '').slice(0, CUBIMAL_NAMING.maxLength);
  if (!name) return;
  const bubble = cubimalNameBubble(name);
  nameHeard = `${Number(msg.owner) || 0}:${bubble}`;
  const root = engine.query?.('remoteAvatar', Number(msg.owner));
  if (root) engine.say?.({ sprite: root, label: String(msg.name || '') }, bubble, 5_000);
  publish(engine);
}

/** R3: onConversation's poof and setFree's flight, for the street. */
function tellFreed(engine, classTsid, name, at) {
  if (!at || !isMp(engine)) return;
  const client = ensureSession(engine)?.client;
  if (client?.state === 'online') client.send('cubi_free', { c: classTsid, name: name || '', x: at.x, y: at.y });
}

/** R3: animal_naming.js's bubble, for the street. */
function tellNamed(engine, classTsid, name) {
  if (!name || !isMp(engine)) return;
  const client = ensureSession(engine)?.client;
  if (client?.state === 'online') client.send('cubi_named', { c: classTsid, name });
}

function tickFlights(engine) {
  const t = now();
  for (const f of flights) {
    const age = t - f.at;
    // poofItIn: the stack fades in over 1 s, 0.2 s after the puff starts.
    if (f.sprite && !f.sprite.destroyed) f.sprite.alpha = poofInAlpha(age);
    if (f.phase === 'poof' && age >= CUBIMAL_FREE.responseMs) {
      f.phase = 'farewell';
      if (f.response) engine.say?.(f.target, f.response, CUBIMAL_FREE.flyAtMs + CUBIMAL_FREE.riseMs - CUBIMAL_FREE.responseMs);
      publish(engine);
    }
    // &cubimalflighthold=1 (QA) keeps the figure saying goodbye.
    if (f.phase === 'farewell' && age >= CUBIMAL_FREE.flyAtMs && engine.param('cubimalflighthold') !== '1') {
      f.phase = 'rising';
      f.sprite?.gotoAndPlay?.(0);
      if (!f.other) engine.playSound?.(CUBIMAL_FREE.sound, { volume: 0.7 });
      payFlight(engine, f);
      publish(engine);
    }
    if (f.phase === 'rising') {
      const k = Math.min(1, (age - CUBIMAL_FREE.flyAtMs) / CUBIMAL_FREE.riseMs);
      if (f.sprite && !f.sprite.destroyed) f.sprite.y = f.y0 - CUBIMAL_FREE.riseY * k;
      if (k >= 1) {
        f.phase = 'gone';
        destroySprite(f.sprite);
        f.sprite = null;
        publish(engine);
      }
    }
  }
  flights = flights.filter((f) => f.phase !== 'gone');
  poofs = poofs.filter((p) => t - p.at < 2400);
}

/**
 * The conversation (verbs.set_free_with_love 413-421): yes runs game.js's
 * set free (pack removal, Imagination, cubimals_freed badge counter, award)
 * through `done`, then the figure says goodbye and flies off.
 */
function confirmFree(engine, classTsid, done, copy = null) {
  eng = engine;
  const question = cubimalFreeQuestion(classTsid);
  if (!question || typeof done !== 'function' || !engine.scriptedDialogue) return null;
  const info = cubimalInfo(classTsid);
  engine.scriptedDialogue({
    title: labelFor(classTsid, copy),
    // A named figure keeps its kind on the kicker line.
    kicker: nameOf(classTsid, copy) ? info.label : null,
    beats: [{ text: question, response: CUBIMAL_FREE.yes }],
    cancelable: true,
    primaryLabel: CUBIMAL_FREE.yes,
    cancelLabel: CUBIMAL_FREE.no,
    onComplete: () => {
      // onConversation 855-862: the pack figure is deleted now, a new one poofs in
      // beside the player, says goodbye at 300 ms, and setFree pays at 2.5 s.
      // The figure picked is the one set free, its name with it (onTrade deletes user_name).
      const at = engine.toolState ? copyForVerb(engine.toolState, classTsid, copy) : -1;
      const name = at >= 0 ? nameOf(classTsid, at) : '';
      const tag = at >= 0 ? tagOf(classTsid, at) : null;
      // Refused after all (payFlight), or a reload while it says goodbye: back to the slot it left (#1885).
      const home = at >= 0 ? engine.query?.('packGoesOut', FREE_ID, classTsid, at, engine) ?? null : null;
      if (at >= 0 && countItem(engine.inv, classTsid) > 0) {
        engine.query?.('packTakeUnit', classTsid, at, 1, engine);
        takeToolCopy(engine.toolState, classTsid, { copy: at });
      }
      if (countItem(engine.inv, classTsid) < 1 || !removeItem(engine.inv, classTsid, 1)) {
        engine.toast?.('That Cubimal is no longer in your pack.');
        return;
      }
      const roll = freeRoll(engine);
      engine.refreshPack?.();
      const label = name || cubimalInfo(classTsid)?.label || 'Cubimal';
      const spot = startFlight(engine, classTsid, CUBIMAL_FREE_RESPONSES[cubimalFreeResponseIndex(roll)], { done, roll, label, tag, home });
      tellFreed(engine, classTsid, name, spot);
      engine.save?.();
    },
  });
  return true;
}

function freeRoll(engine) {
  const pinned = engine.param('cubimalfreeroll');
  return pinned !== null && Number.isFinite(Number(pinned)) ? Number(pinned) : Math.random();
}

/** setFree 1041: put the figure back for game.js's set free (removal, Imagination, badge counter, award). */
function payFlight(engine, f) {
  if (f.paid) return;
  f.paid = true;
  engine.query?.('packComesBack', FREE_ID, f.classTsid, f.home);
  addItem(engine.inv, f.classTsid, 1);
  const result = f.done?.({ responseRoll: f.roll });
  if (!result || result.ok === false) {
    // game.js refused: keep the figure rather than lose it.
    if (countItem(engine.inv, f.classTsid) < 1) addItem(engine.inv, f.classTsid, 1);
    if (f.tag != null && engine.toolState) setCopyTag(engine.toolState, f.classTsid, countItem(engine.inv, f.classTsid) - 1, f.tag);
    engine.refreshPack?.();
    return;
  }
  engine.save?.();
}

// —— QA autoplay ——————————————————————————————————————————————————————————

function later(ms, fn) {
  demoTimers.push(setTimeout(fn, ms));
}

function click(sel) {
  const el = typeof document !== 'undefined' ? document.querySelector(sel) : null;
  if (el && !el.disabled) {
    el.click();
    return true;
  }
  return false;
}

/** The figure's pack card, as a player opens it; in a fresh game it sits in a bag, opened first (js/pack-slot-qa.js). */
function openSlot(engine, classTsid) {
  const slot = packSlotFor(engine, classTsid);
  if (!slot || slot.disabled) return false;
  slot.click();
  return true;
}

function setStep(engine, value) {
  step = value;
  publish(engine);
}

function demoName(engine, classTsid, value, then) {
  setStep(engine, 'name');
  const modal = openNameModal(engine, classTsid);
  later(700, () => {
    const input = modal?.querySelector('input');
    if (input) input.value = value;
    setStep(engine, 'name-typed');
    // &cubimalnamehold=1 leaves the filled Name Me! box open for a screenshot.
    if (engine.param('cubimalnamehold') === '1') return;
    later(500, () => {
      modal?.querySelector('form')?.requestSubmit();
      then?.();
    });
  });
}

function demoRace(engine, classTsid, then) {
  setStep(engine, 'race');
  startRace(engine, classTsid);
  const wait = () => {
    if (racers.some((r) => r.classTsid === classTsid)) {
      later(250, wait);
      return;
    }
    setStep(engine, 'race-done');
    then?.();
  };
  later(500, wait);
}

function demoDrop(engine, classTsid, then) {
  setStep(engine, 'drop');
  openSlot(engine, classTsid);
  later(500, () => {
    click('[data-pack-drop]');
    later(1_200, () => {
      setStep(engine, 'dropped');
      if (engine.param('cubimaldrophold') === '1') return;
      later(1_000, () => {
        setStep(engine, 'pickup');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
        later(600, () => {
          const button = [...document.querySelectorAll('#verb-menu-list .verb-choice')].find((b) => /pick up/i.test(b.textContent || ''));
          button?.click();
          // Pick up is a timed verb: wait for the figure to land in the pack.
          const t0 = now();
          const back = () => {
            if (countItem(engine.inv, classTsid) < 1 && now() - t0 < 15_000) {
              later(200, back);
              return;
            }
            setStep(engine, 'picked-up');
            later(600, () => then?.());
          };
          later(300, back);
        });
      });
    });
  });
}

function demoFree(engine, classTsid, then) {
  setStep(engine, 'free');
  openSlot(engine, classTsid);
  later(500, () => {
    click('[data-pack-use]');
    later(900, () => {
      setStep(engine, 'free-dialog');
      later(engine.param('cubimalfreehold') === '1' ? 60_000 : 900, () => {
        click('#quest-dialogue-next');
        setStep(engine, 'freed');
        then?.();
      });
    });
  });
}

function setupDemo(engine) {
  if (demoStarted || engine.param('cubimaldemo') !== 'race') return;
  demoStarted = true;
  const wanted = engine.param('cubimalitem');
  const classTsid = isCubimal(wanted) ? wanted : DEMO_DEFAULT;
  if (countItem(engine.inv, classTsid) < 1) addItem(engine.inv, classTsid, 1);
  engine.refreshPack?.();
  const mode = engine.param('cubimalautoplay');
  const name = engine.param('cubimalname') || 'Sprocket';
  publish(engine);
  if (!mode) return;
  const go = () => {
    if (mode === 'race') demoRace(engine, classTsid);
    else if (mode === 'name') demoName(engine, classTsid, name);
    else if (mode === 'free') demoFree(engine, classTsid);
    else if (mode === 'drop') demoDrop(engine, classTsid);
    else if (mode === '1' || mode === 'all') {
      demoName(engine, classTsid, name, () =>
        later(2_500, () =>
          demoRace(engine, classTsid, () =>
            later(1_500, () =>
              demoName(engine, classTsid, `${name} Two`, () =>
                later(2_500, () =>
                  demoDrop(engine, classTsid, () =>
                    later(1_500, () => demoFree(engine, classTsid, () => later(4_500, () => setStep(engine, 'done'))))
                  )
                )
              )
            )
          )
        )
      );
    }
  };
  later(Number(engine.param('cubimaldelay')) || 2_000, go);
}

// —— Feature ———————————————————————————————————————————————————————————————

export const cubimalRaceFeature = {
  id: CUBIMAL_RACE_FEATURE_ID,

  init(engine) {
    loader = createSheetLoader(engine.PIXI);
    publish(engine);
  },

  onStreetEnter(street, engine) {
    // Warm the sheets of the figures in the pack so Race starts animated.
    const defs = Object.keys(engine.inv || {})
      .filter((k) => isCubimal(k))
      .map((k) => cubimalRaceSheet(k))
      .filter(Boolean);
    const demo = cubimalRaceSheet(isCubimal(engine.param('cubimalitem')) ? engine.param('cubimalitem') : DEMO_DEFAULT);
    if (engine.param('cubimaldemo') === 'race' && demo) defs.push(demo);
    loader?.loadAll(defs).then(() => setupDemo(engine));
  },

  onStreetClear(engine) {
    // The figures were on this street: back to the pack (returnToPack) before it goes.
    for (const racer of racers) returnToPack(engine, racer, { quiet: true });
    racers = [];
    reopenBag = '';
    clearOthers(engine);
    for (const f of flights) {
      payFlight(engine, f);
      destroySprite(f.sprite);
    }
    flights = [];
    for (const p of poofs) p.h?.stop();
    poofs = [];
    raceLoop?.stop?.();
    raceLoop = null;
    closeNameModal();
    engine.refreshPack?.();
    publish(engine);
  },

  onTick(dtMs, t, engine) {
    if (engine.mode === 'multiplayer' && engine.started) {
      eng = engine;
      ensureSession(engine);
    }
    if (others.size) tickOthers(engine);
    tickReopenBag(engine);
    if (!racers.length && !flights.length && !poofs.length) return;
    tickRacers(engine);
    tickFlights(engine);
  },

  /** A racing figure has nothing to do: canPickup refuses while is_racing. */
  verbsFor(target) {
    return target?.classId === 'cubimal_racer' ? [] : null;
  },

  runVerb() {
    return false;
  },

  /** Source sort_on: name 55, rename 56, race 57 (set free 54 is game.js's primary button). */
  packVerbs(classTsid, engine, opts = {}) {
    if (!isCubimal(classTsid) || countItem(engine.inv, classTsid) < 1) return [];
    eng = engine;
    const nameVerb = cubimalNameVerb(namesOf(classTsid, opts?.copy), classTsid);
    return [
      { id: `cubimal_${nameVerb.id}`, label: nameVerb.label, tooltip: nameVerb.tooltip },
      { id: 'cubimal_race', label: 'Race', tooltip: 'Race it against another Cubimal' },
    ];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (!isCubimal(classTsid)) return false;
    eng = engine;
    if (verbId === 'cubimal_race') {
      startRace(engine, classTsid, opts?.copy);
      return true;
    }
    if (verbId === 'cubimal_name' || verbId === 'cubimal_rename') {
      openNameModal(engine, classTsid, opts?.copy);
      return true;
    }
    return false;
  },

  /**
   * game.js pack card, pack slot tooltip and dropped-stack label: a named
   * figure goes by its name, the figure type beside it. The server sent
   * getLabel() as the stack label (common.js make_item_simple 546; cubimal
   * getLabel 580 is user_name, plus " Lvl." and the battle level, shown here
   * once a battle has raised it above 1) and
   * the client showed that label in place of the item's (Itemstack.as
   * getLabel 445, PackItemstackView.as 102).
   */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (engine) eng = engine;
    if (!isCubimal(classTsid)) return null;
    // A ground stack names its first figure's own words (`tag`); a pack slot its copy's.
    const words = tag !== undefined ? tag : tagOf(classTsid, copy);
    const name = cubimalTagName(words);
    const kind = cubimalInfo(classTsid)?.label || 'Cubimal';
    // getLabel's " Lvl.N" once a battle has raised it (level 1, every new figure, reads as before).
    const { level } = cubimalBattleStats(words);
    if (level > 1) return { label: cubimalBattleLabel(classTsid, name, level), kind };
    return name ? { label: name, kind } : null;
  },

  /** game.js setPackedCubimalFree: the source conversation instead of window.confirm. */
  confirmCubimalFree(classTsid, engine, done, copy = null) {
    return confirmFree(engine, classTsid, done, copy);
  },

  save() {
    const out = racers.filter((r) => r.state !== 'returned').map((r) => r.classTsid);
    // A figure saying goodbye has not been paid for yet: a reload keeps it.
    const leaving = flights.filter((f) => !f.paid);
    for (const f of leaving) out.push(f.classTsid);
    // Names are each figure's own (js/tools.js row.tags, saved with the pack's tools); a racer's rides with it.
    const live = racers.filter((r) => r.state !== 'returned');
    return { version: 2, out, outNames: live.map((r) => r.name || ''), outTags: [...live, ...leaving].map((r) => r.tag ?? null) };
  },

  restore(slice, engine) {
    eng = engine || eng;
    // A reload mid-race: the figure goes home to the pack, with its name.
    const outNames = Array.isArray(slice?.outNames) ? slice.outNames : [];
    const outTags = Array.isArray(slice?.outTags) ? slice.outTags : [];
    (Array.isArray(slice?.out) ? slice.out : []).forEach((classTsid, i) => {
      if (!isCubimal(classTsid) || !engine?.inv) return;
      // The racers come first (save), each with a row in outNames; the rest were saying goodbye.
      engine.query?.('packComesBack', i < outNames.length ? CUBIMAL_RACE_FEATURE_ID : FREE_ID, classTsid);
      addItem(engine.inv, classTsid, 1);
      const n = typeof outNames[i] === 'string' ? outNames[i].slice(0, CUBIMAL_NAMING.maxLength) : '';
      // Its whole words (a battle level too) when the save has them, else the name.
      const t = outTags[i] != null ? cleanCopyTagOf('name', outTags[i]) : n || null;
      if (t && engine.toolState) setCopyTag(engine.toolState, classTsid, countItem(engine.inv, classTsid) - 1, t);
    });
    // An older save's one name per class (2026-11-04) is the first figure's; any other is unnamed.
    for (const [k, v] of Object.entries(slice?.names || {})) {
      if (isCubimal(k) && typeof v === 'string' && v && engine?.toolState) migrateClassTag(engine.toolState, k, v.slice(0, CUBIMAL_NAMING.maxLength));
    }
    racers = [];
    flights = [];
  },
};
