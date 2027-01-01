/**
 * Puzzle streets brought back to life: the colour levels (Orangian,
 * Griinolyza, Piryan, Purplysa, Blooian, Fernucopia, Amberlyza), Piano Party
 * and the gut tubes.
 *
 * Their event scripts survived (street.events, run by location-events), but
 * the items that fired them did not. This feature reads the reconstructed
 * triggers in assets/content/puzzle-triggers.json (rules in
 * js/puzzle-triggers.js) and fires the recovered events through
 * locationEventsApi when the avatar enters or leaves each box, exactly as the
 * Collision-triggered Event Boxes did. Streets marked `strict` turn the
 * location-events walkable fallback off, so platforms appear and vanish as
 * the scripts say.
 *
 * Around the triggers: the street's source quoin count placed along the
 * route (collected through the normal quoin economy and daily limit), pit
 * recovery to the last ledge passed, the exit door as the finish line (first
 * finish pays the colour-level reward), and a Map card to reach the levels.
 * The colour levels' exit door pays the first finish, then takes the player
 * through it to a random tower basement, as Glitch's did (report #959;
 * features/doors-feature.js doorEnter; js/doors.js doorDestination), however
 * they came in (a basement's locked door or the card). Piano Party has no
 * door and is a real street far from anywhere, so
 * after a card arrival (and only then) the card shows "Back to <street>"
 * there, which does the same; its two signposts still lead on, and leaving by
 * one forgets the return (register G618; rules in js/puzzle-triggers.js).
 *
 * A trigger with `verb` is an item the player clicks rather than walks into:
 * Shim Shiri's six Light Beams (items/light_beam.js beam_up "Beam Up", key e,
 * proximity_override 160, tooltip "Travel to " + its town) broadcast their event
 * from the verb (events_broadcast, target_pc), so they register as targets
 * on their beam art and never fire on contact.
 *
 * A street entry with `instance` (A Summer's Day: 'summers-day') belongs to a private
 * quest instance that game.js holds on the imported street: its triggers and scripts run
 * only while engine.heldInstance() names that instance, never on a plain visit. Such
 * entries may add `signs` (deco id -> the deco's archived sign_txt, drawn while the
 * street's events show the deco), triggers with `teleport` (the lost Collision-triggered
 * Teleporter: stand there) and triggers with `moment` (reported to the instance through
 * engine.instanceMoment when the avatar enters them).
 *
 * G887: a puzzle street with no road out (the colour levels, Umbra, Penumbra:
 * js/puzzle-triggers.js NO_EXIT_PUZZLE_STREETS) answers as a quest room does
 * (questRoomHere, questRoomLeave), so /stuck, the Menu's I'm stuck and the Map
 * card's Leave take you back where you came in, never to the level's finish
 * door (a reload left /stuck standing you in Orangian's exit door, a step from
 * its reward) and never paying it; a teleport out lands on its own target.
 * G888: a reload saved on a colour level stays there (G887 moved you out): with
 * no Map card trip running, the street shows the generic EXIT sign
 * (features/dead-ends-feature.js; deadEndRun here says when a level is in
 * progress).
 *
 * G904: a party teleporter taken on a puzzle street holds its run (partyTrip 'depart': Glitch kept
 * an instance left for another instance, groups/instance.js player_exited_location 343-363) and the
 * party leads back to the spot you left: the quoins already taken stay taken, a solved level stays
 * solved, a level the Map card took you to stays in progress (no dead-end EXIT), even after a reload
 * at the party (save.held). The street's own scripts start over, as on any arrival.
 * G911: a run inside a game.js instance (A Summer's Day's memory, De-Embiggenify's catalogue page)
 * is held with the instance game.js holds for the party (instanceHeld, in the page only, as game.js
 * keeps the instance): game.js answers the way back, and the run carries on when it is put back.
 *
 * QA: ?autostart=1&questoffer=off&puzzledemo=<tsid> travels to a puzzle
 * street and stands at its start; &puzzleautoplay=1 walks the triggers in
 * order by placing the avatar on each (1.2 s apart), collects every quoin,
 * then uses the exit; &puzzleautoplay=<triggerId> stops on that trigger;
 * &puzzlex=&puzzley= start elsewhere; &puzzleend=x,y moves the avatar there
 * after the last step (framing a result). Canvas data: puzzleStreet,
 * puzzleStrict, puzzleTriggers, puzzleFired, puzzleLast, puzzleQuoins,
 * puzzleRespawns, puzzleComplete, puzzleReward, puzzleDemo, puzzleReturn
 * ("<street left>><street the card sent to>"), puzzleWayBack (1 while the
 * card offers the way back here).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { isHomePlaceTsid } from '../homes.js?v=d576373e';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { locationEventsApi } from './location-events-feature.js?v=83799802';
import { TOUCH_JUMP_EVENT, hasTouchControls } from '../touch-controls.js?v=cf6209e4';
import { collectQuoin, QUOIN_SHEET, QUOIN_TYPES } from '../quoins.js?v=73c94511';
import {
  CARD_RETURN_TEXT,
  COLOUR_LEVEL_STREETS,
  NO_EXIT_PUZZLE_STREETS,
  PUZZLE_LEAVE_TEXT,
  PUZZLE_DATA_URL,
  SOURCE_PHYSICS,
  autoplaySteps,
  cardArrival,
  cardDeparture,
  cardReturn,
  completionReward,
  normalizePuzzleData,
  normalizePuzzleSave,
  quoinsInReach,
  respawnPoint,
  rewardBits,
  exitDestinations,
  finishCardBody,
  showExitDoor,
  stepTriggers,
  triggerDistance,
} from '../puzzle-triggers.js?v=7a6034de';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { isLoaded, onLoaded, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import { partySpaceForStreet } from '../party-spaces.js?v=d3bbc51d';
import { anchorBottomCentre } from '../sprite-feet.js?v=c11b1587';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { GRAVITY_FLIP_GAP_MS, gutBodyHeight, gutCeilingIds } from '../gut-gravity.js?v=a4f3939b';

export const PUZZLES_FEATURE_ID = 'puzzles';
export const LIGHT_BEAM_CLASS = 'light_beam';
export const BEAM_UP_VERB = 'beam_up';
/** items/light_beam.js: label, verb name, get_tooltip. */
export const LIGHT_BEAM = Object.freeze({ label: 'Light Beam', verb: 'Beam Up', tooltip: (dest) => `Travel to ${dest || 'a new location'}` });
const DATA_MS = 250;
/** #1019: an armOnLeave box this near the arrival (feet, px) is held shut too... */
const ARRIVAL_NEAR = 24;
/** ...until the feet are this far from it (px): past the rise of a jump or a turn over on arrival. */
const ARM_CLEAR = 200;
const BODY_H = 34; // avatar height at the colour levels' 0.41 scale

let data = null; // { [tsid]: def }
let loading = null;
let save = normalizePuzzleSave();
let run = null; // per visit
let lastData = 0;
let demo = { stage: 'idle', at: 0, queue: [], target: '' };
let leaving = false;
/** QA `&puzzlespriteh=<px>`: the avatar's sprite height the hold reads, in place of the sprite's own (#1219). */
let qaSpriteH = 0;
// G888: the colour level the Map card is taking you to (this page only: a reload ends the trip).
let cardTrip = '';
/** G911: a run held with a game.js instance for a party (not saved: the instance lives in the page). */
let instanceHeld = null;
/** #1325: lightweight Leave pill shown on NO_EXIT_PUZZLE_STREETS when #quest-instance-hud is hidden. */
let leaveHud = null;

function load() {
  if (data) return Promise.resolve(data);
  if (!loading) {
    loading = fetchRetry(`${PUZZLE_DATA_URL}?v=puzzles-3`)
      .then((r) => r.json())
      .then((raw) => {
        data = normalizePuzzleData(raw);
        return data;
      })
      .catch((err) => {
        console.warn('puzzle triggers', err);
        loading = null;
        return null;
      });
  }
  return loading;
}

const key = (tsid) => (String(tsid || '').startsWith('L') ? `G${String(tsid).slice(1)}` : String(tsid || ''));
const defFor = (tsid) => data?.[key(tsid)] || null;

/**
 * Repaired scripts: a street entry's `events` replace source events whose
 * logic can never run as archived (each carries `eventsWhy`). Applied before
 * location-events reads the street.
 */
function patchStreet(street) {
  const def = defFor(street?.tsid);
  if (!def || !street) return { doorsChanged: false };
  if (def.events) street.events = { ...(street.events || {}), ...def.events };
  // Amberlyza's exit door is switched off in the source data (report #184): the finish needs it.
  const shown = showExitDoor(street, def);
  // #959: the four exits whose door leads to its own level lead to a random basement too.
  const dests = exitDestinations(street, def);
  // #1325: colour levels' exit door shows a clear Exit label instead of "An Unknown Destination".
  let labeled = false;
  if (def.exit?.door === true) {
    const exitLabel = def.name ? `Exit ${def.name}` : 'Exit';
    for (const door of street.doors || []) {
      if (door && !door.hidden && door.label !== exitLabel) {
        door.label = exitLabel;
        labeled = true;
      }
    }
  }
  // No floor past a line's end under a wall (js/avatar-step.js avatarGround; `lineEndsAtWallsWhy`).
  if (def.lineEndsAtWalls) street.lineEndsAtWalls = true;
  // Geometry a street's own events still name but the archive lost (`platforms`, source
  // space, each with its `why`), with the art that marks it (`decos`, middleground).
  for (const plat of def.platforms || []) {
    if (!(street.platforms || []).some((pl) => pl.id === plat.id)) {
      const { why, ...row } = plat;
      (street.platforms ||= []).push(row);
    }
  }
  // A source line whose permeability shuts the way its own street's script sends you
  // (`platformPerms`, each with its `why`): Fernucopia's exit-ledge underside (report #198).
  for (const fix of def.platformPerms || []) {
    const pl = (street.platforms || []).find((row) => row.id === fix.id);
    if (pl && 'pc_perm' in fix) pl.pc_perm = fix.pc_perm;
  }
  const mg = (street.layers || []).find((layer) => layer.id === 'middleground');
  for (const deco of def.decos || []) {
    if (mg && !mg.decos.some((d) => d.id === deco.id)) {
      const { why, ...row } = deco;
      mg.decos.push(row);
    }
  }
  return { doorsChanged: Boolean(shown || dests > 0 || labeled) };
}

locationEventsApi.register({
  strict: (street) => defFor(street?.tsid)?.strict === true,
  // A private instance on an archived street runs that street's own scripts.
  instance: (street, engine) => {
    const def = defFor(street?.tsid);
    return Boolean(def?.instance && engine?.heldInstance?.() === def.instance);
  },
  // /stuck (location-events-feature stuck): let go of a tube ceiling and a beam's pull, and
  // re-arm every one-shot launch pad, so the spot you are put back on works again.
  stuck: (engine) => puzzleStuck(engine),
});

/**
 * One-shot launch pads (`rearm`: { flag, event, x0, x1, y0, y1, why }): the street's script
 * sets `flag` when the pad fires and clears it only on player_enter, so a launch that falls
 * short could not be tried again without leaving the street (report #198, Fernucopia's
 * whistle stand, jet_pack_01's jetpack_once). Once the avatar has been in the air since the
 * pad fired and stands again inside the region, `event` re-arms it (clears the flag, shows the
 * pad); step off and back on to fly again.
 */
function stepRearm(engine, p) {
  for (const r of run.def.rearm || []) {
    if (!locationEventsApi.flag(r.flag)) {
      run.rearmAir.delete(r.flag);
      continue;
    }
    if (!p.onGround) {
      run.rearmAir.add(r.flag);
      continue;
    }
    if (!run.rearmAir.has(r.flag) || p.x < r.x0 || p.x > r.x1 || p.y < r.y0 || p.y > r.y1) continue;
    run.rearmAir.delete(r.flag);
    locationEventsApi.fire(engine, r.event);
  }
}

/** /stuck on a puzzle street: no ceiling hold, no pull, every pad re-armed. */
function puzzleStuck(engine) {
  if (!run || !runsHere(engine, run.def)) return false;
  run.pinned = false;
  run.hold.pinned = false;
  run.pull = null;
  run.prevY = engine.player?.y ?? null;
  run.prevX = engine.player?.x ?? null;
  for (const r of run.def.rearm || []) {
    if (locationEventsApi.flag(r.flag)) locationEventsApi.fire(engine, r.event);
  }
  run.rearmAir = new Set();
  return true;
}

/** May this entry run now? Plain entries off instances; instance entries only inside their own. */
function runsHere(engine, def) {
  if (!def) return false;
  if (def.instance) return engine.heldInstance?.() === def.instance;
  return !engine.transientInstance();
}

/* ------------------------------------------------------------------ */
/* Quoins                                                              */
/* ------------------------------------------------------------------ */

let quoinFrames = null;
function quoinTexture(engine, type) {
  const { PIXI } = engine;
  if (!quoinFrames) {
    const base = sourceFromUrl(QUOIN_SHEET.url);
    quoinFrames = {};
    for (const def of Object.values(QUOIN_TYPES)) {
      quoinFrames[def.id] = new PIXI.Texture(
        { source: base, frame: new PIXI.Rectangle(0, def.row * QUOIN_SHEET.frameHeight, QUOIN_SHEET.frameWidth, QUOIN_SHEET.frameHeight) },
      );
    }
  }
  return quoinFrames[type] || quoinFrames.xp;
}

function spawnQuoins(engine, def) {
  const { PIXI } = engine;
  for (const q of def.quoins) {
    const spr = new PIXI.Sprite(quoinTexture(engine, q.type));
    spr.anchor.set(0.5, 0.5);
    spr.x = q.x;
    spr.y = q.y;
    spr.scale.set(0.55);
    spr.zIndex = 40;
    spr.puzzleQuoin = q;
    // Flagged quoins wait for the street's script (Penumbra's covered windows).
    if (q.flag) spr.visible = false;
    engine.entityLayer.addChild(spr);
    engine.query?.('quoinTint', spr, q.type, engine);
    run.sprites.push(spr);
    run.quoinViews.set(q.id, { spr, baseY: q.y, phase: (q.x % 97) / 15, type: q.type });
  }
}

function takeQuoins(engine) {
  const p = engine.player;
  for (const view of run.quoinViews.values()) {
    if (view?.spr && !view.spr.destroyed && view.spr.visible) {
      engine.query?.('quoinTint', view.spr, view.type, engine);
    }
  }
  for (const q of quoinsInReach(run.def.quoins, run.taken, p.x, p.y, 34, locationEventsApi.flag)) {
    if (engine.query?.('quoinIgnored', { typeId: q.type }, engine) === true) continue;
    const opts = q.amount ? { amount: q.amount } : {};
    const result = collectQuoin(engine.quoinState, q.type, engine.pc, opts);
    if (result.reason === 'daily_limit') {
      // Ticket 94: as on a street (items/quoin.js 159 keeps the limit here), the quoin stays;
      // #202: a line says why, once a minute (game.js quoinLimitTouched).
      engine.quoinLimitTouched?.();
      continue;
    }
    if (result.hitLimit) engine.announceQuoinLimit?.(result.dailyLimit);
    run.taken.add(q.id);
    const view = run.quoinViews.get(q.id);
    if (view?.spr && !view.spr.destroyed) view.spr.visible = false;
    const label = QUOIN_TYPES[result.resolvedTypeId || q.type]?.label || 'iMG';
    if (result.ok) {
      // items/quoin.js 205: an iMG quoin shows what landed after the mood bonus.
      engine.floatText(q.x, q.y - 16, `+${['xp', 'qurazy'].includes(result.resolvedTypeId) ? result.actual : result.amount} ${label}`, '#ffffff');
      engine.playSound(`QUOIN_${String(result.typeId || 'xp').toUpperCase()}`, { volume: 0.5 });
    }
    engine.updateHud();
  }
}

/* ------------------------------------------------------------------ */
/* Run                                                                 */
/* ------------------------------------------------------------------ */

function clearRun(engine) {
  hideLeaveHud();
  if (!run) return;
  for (const spr of run.sprites) {
    if (spr.parent) spr.parent.removeChild(spr);
    if (!spr.destroyed) spr.destroy();
  }
  run = null;
}

const ART_BASE = 'assets/sprites/puzzles/';

/** Recovered CC0 item art the lost objects wore (e.g. Shim Shiri's light beams). */
function spawnArt(engine, def) {
  const { PIXI } = engine;
  for (const a of def.art || []) {
    const spr = new PIXI.Sprite(textureFromUrl(`${ART_BASE}${a.sprite}.webp`));
    anchorBottomCentre(spr, 'deco');
    spr.x = a.x;
    spr.y = a.y;
    // Size once the texture is real (a 1x1 placeholder would inflate the scale).
    const size = () => {
      spr.width = a.w;
      spr.height = a.h;
    };
    if (isLoaded(spr.texture)) size();
    else onLoaded(spr.texture.source, size);
    if (a.tint != null) spr.tint = Number(a.tint);
    spr.alpha = a.alpha ?? 0.6;
    spr.zIndex = a.z ?? 5;
    if (a.blend === 'add') spr.blendMode = 'add';
    spr.puzzleArt = a;
    engine.entityLayer.addChild(spr);
    run.sprites.push(spr);
    run.artViews.push({ spr, a, phase: (a.x % 53) / 9 });
  }
}

/**
 * Vent currents: the WindCurl swirl the source drew has a blank first frame,
 * so a vent shows as a column of crisp rising bubbles inside its box.
 */
function spawnBubbles(engine, def) {
  const { PIXI } = engine;
  for (const t of def.triggers) {
    if (!t.bubbles) continue;
    const layer = new PIXI.Container();
    layer.zIndex = 30;
    const bubbles = [];
    const count = Math.max(10, Math.min(22, Math.round((t.w * t.h) / 5000)));
    for (let i = 0; i < count; i += 1) {
      const g = new PIXI.Graphics();
      const r = 3 + ((i * 7) % 6);
      g.circle(0, 0, r).fill({ color: 0xdff6ff, alpha: 0.18 }).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
      g.circle(-r * 0.35, -r * 0.35, Math.max(1, r * 0.25)).fill({ color: 0xffffff, alpha: 0.8 });
      layer.addChild(g);
      bubbles.push({ g, u: ((i * 37) % 100) / 100, v: (i * 0.61803) % 1, speed: 0.004 + ((i * 13) % 7) * 0.0012 });
    }
    engine.entityLayer.addChild(layer);
    run.sprites.push(layer);
    run.bubbleViews.push({ t, bubbles });
  }
}

function stepBubbles() {
  for (const view of run.bubbleViews) {
    const { t } = view;
    for (const b of view.bubbles) {
      b.v = (b.v + b.speed) % 1;
      b.g.x = t.x - t.w / 2 + t.w * (0.15 + 0.7 * b.u) + Math.sin((b.v + b.u) * 12) * 6;
      b.g.y = t.y - t.h * b.v;
      b.g.alpha = Math.min(1, b.v * 6, (1 - b.v) * 6);
    }
  }
}

/**
 * The street's own sign text (instance entries' `signs`): each label follows its sign
 * deco's show, hide and fade from the street's events.
 */
function spawnSigns(engine, street, def) {
  const { PIXI } = engine;
  if (!def.signs || !PIXI?.Text) return;
  const mg = (street.layers || []).find((layer) => layer.id === 'middleground');
  const bounds = street.bounds || { l: 0, t: 0 };
  for (const deco of mg?.decos || []) {
    const text = def.signs[deco.id];
    if (!text) continue;
    const label = new PIXI.Text({
      text: String(text).replace(/\s*<br>\s*/g, '\n'),
      style: {
        fontFamily: WORLD_FONT_FAMILY,
        fontWeight: '700',
        fontSize: 15,
        fill: 0xffffff,
        align: 'center',
        lineHeight: 18,
        wordWrap: true,
        wordWrapWidth: Math.max(160, (deco.w || 400) * 0.9),
        // The recording's white lettering with a soft blue edge, readable on the pale sky.
        dropShadow: { color: 0x2f6f8a, alpha: 0.55, blur: 3, distance: 1, angle: Math.PI / 2 },
      },
    });
    label.resolution = 3;
    label.anchor.set(0.5, 0.5);
    // Middleground decos are source space, bottom-centre: the text sits on the sign's middle.
    label.x = deco.x - bounds.l;
    label.y = deco.y - bounds.t - (deco.h || 248) / 2;
    label.zIndex = 36;
    label.visible = false;
    engine.entityLayer.addChild(label);
    run.sprites.push(label);
    run.signs.push({ id: deco.id, label });
  }
}

function syncSigns(engine) {
  if (!run?.signs?.length) return;
  const views = engine.decoViews;
  const shown = [];
  for (const row of run.signs) {
    if (row.label.destroyed) continue;
    const view = views?.get(row.id);
    const visible = Boolean(view && !view.destroyed && view.visible && view.alpha > 0);
    row.label.visible = visible;
    row.label.alpha = view ? view.alpha : 0;
    if (visible) shown.push(row.id.slice(-4));
  }
  const data = shown.join(' ');
  if (data !== run.signData) {
    run.signData = data;
    engine.setData('puzzleSigns', data);
  }
}

function startRun(engine, street, def) {
  // patchStreet's `platformPerms` on the live lines too, for a street that arrived before the data.
  for (const fix of def.platformPerms || []) {
    const live = (engine.platforms || []).find((pl) => pl.id === fix.id);
    if (live && 'pcPerm' in live) live.pcPerm = fix.pc_perm == null ? null : Number(fix.pc_perm);
  }
  run = {
    tsid: key(street.tsid),
    def,
    inside: new Set(),
    // #997/#1019: armOnLeave boxes the avatar was set down in or by, held shut until it is clear.
    held: new Set(),
    spent: new Set(),
    taken: new Set(),
    sprites: [],
    quoinViews: new Map(),
    bestX: def.start?.x ?? 0,
    fired: 0,
    last: '',
    respawns: 0,
    complete: false,
    startedAt: locationEventsApi.clock(),
    repeatAt: new Map(),
    artViews: [],
    bubbleViews: [],
    pull: null,
    toasted: new Set(),
    rearmAir: new Set(),
    prevY: null,
    prevX: null,
    pinned: false,
    // #1019: the head's hold under the ceilings, stepped in every movement sub-step (gutHold).
    hold: { pinned: false, prevX: null, prevY: null },
    arrivalChecked: false,
    ceilings: def.ceilings ? gutCeilingIds(street) : null,
    // Right way up, the same less the one-way roof lines (gut-gravity.js GUT_ROOF_LINES).
    uprightCeilings: def.ceilings ? gutCeilingIds(street, { reversed: false }) : null,
    signs: [],
    signData: null,
  };
  spawnSigns(engine, street, def);
  spawnQuoins(engine, def);
  spawnArt(engine, def);
  spawnBubbles(engine, def);
  spawnVerbTargets(engine, def);
}

/** Clicked triggers (light beams): a target on the art standing at the trigger's x. */
function spawnVerbTargets(engine, def) {
  for (const t of def.triggers) {
    if (t.verb !== BEAM_UP_VERB) continue;
    const view = run.artViews.find((v) => Math.abs(v.a.x - t.x) <= t.w / 2);
    if (!view?.spr || typeof engine.register !== 'function') continue;
    engine.register({
      classId: LIGHT_BEAM_CLASS,
      featureId: PUZZLES_FEATURE_ID,
      label: LIGHT_BEAM.label,
      subtitle: LIGHT_BEAM.tooltip(t.town || t.dest),
      sprite: view.spr,
      state: { trigger: t.id },
      // The Map's GPS lights the beam, not the post on the ceiling, for a route on to its street (map-routes-feature).
      routeTo: t.dest,
      routeVerb: BEAM_UP_VERB,
    });
  }
}

/** beam_up handler: broadcast the beam's event(s) to the street, aimed at the player. */
function beamUp(engine, triggerId) {
  const t = run?.def.triggers.find((tr) => tr.id === triggerId && tr.verb === BEAM_UP_VERB);
  if (!t) return false;
  fireAll(engine, t.onEnter, t.id);
  if (!run) return true;
  // moveAvatar stand-in: ease the avatar onto the beam while it lifts.
  if (t.pullMs) run.pull = { x: t.x, until: locationEventsApi.clock() + t.pullMs };
  return true;
}

function place(engine, x, y) {
  const p = engine.player;
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.onGround = false;
  engine.snapCamera();
}

function fireAll(engine, names, via) {
  for (const name of names) {
    if (locationEventsApi.fire(engine, name, true)) {
      run.fired += 1;
      run.last = `${via}:${name}`;
    }
  }
}

function respawn(engine, msg) {
  const at = respawnPoint(run.def, run.bestX);
  if (!at) return;
  run.respawns += 1;
  // Whatever the scripts did to gravity ends with the attempt.
  if (run.def.respawnEvents) fireAll(engine, run.def.respawnEvents, 'respawn');
  place(engine, at.x, at.y - 4);
  engine.floatText(at.x, at.y - 50, msg, '#fff3c4');
}

function avatarHeight(p) {
  return gutBodyHeight(qaSpriteH || p.height, BODY_H);
}

/**
 * Source ceilings (platform pc_perm 1/null, "hard from below") stop the avatar's head: the
 * remake's platforms are all one-way floors, which is fine until a street's scripts turn gravity
 * upside down. Reversed (the gut tubes' gravity -1, Purplysa's x-0.1 pads), as in the client
 * (AvatarAnimationState, AvatarPhysicsHandler) the avatar stays upright in its airborne pose and
 * its head stops on the ceilings and the one-way roof lines (gut-gravity.js GUT_ROOF_LINES); while
 * it presses one the head follows that ceiling up and down its slope as the avatar moves, so it
 * slides along the roof of a tube instead of tunnelling through where the line dips.
 *
 * #1019: the hold itself (gut-gravity.js pinToCeiling) runs in js/avatar-step.js stepAvatar in
 * every movement sub-step, in either gravity (game.js physics() asks gutHold), as the reach graph
 * steps it. It ran here once a game tick, so at 30 fps a head rose two frames before it was looked
 * at, and its move along a ceiling was checked against nothing.
 */
function gutHold(engine) {
  if (!run?.ceilings || !runsHere(engine, run.def)) return null;
  const reversed = locationEventsApi.gravity() < 0;
  if (!reversed) run.hold.pinned = false;
  run.pinned = run.hold.pinned;
  return { ceilings: reversed ? run.ceilings : run.uprightCeilings, height: avatarHeight(engine.player || {}), state: run.hold };
}

/**
 * Gut tubes: Space flips which way is down (and Up and Down, gravityFlipKey).
 * Where the archive lost the boxes that flipped gravity at each bend, the
 * traveller works the street's own invert/reset scripts instead
 * (def.gravityToggle names them); Duodenal Browns and Organish Chute have
 * their bend boxes back.
 */
let flipKeysBound = false;
/**
 * Flip which way is down (the street's invert/reset scripts). Space on a keyboard; on a phone,
 * which has no Space key, its Jump button (Greyving Grays chat "stuck", 2026-11-13: the flip only
 * heard the Space key, so a phone could never turn over at a bend).
 */
function flipGravity(engine) {
  const flip = run?.def?.gravityToggle;
  if (!flip || engine.busy() || engine.transientInstance()) return false;
  const now = performance.now();
  if (now - (run.flippedAt || -1e9) < GRAVITY_FLIP_GAP_MS) return false;
  run.flippedAt = now;
  const inverted = locationEventsApi.gravity() < 0;
  fireAll(engine, [inverted ? flip.normal : flip.invert], 'flip');
  run.flips = (run.flips || 0) + 1;
  engine.playSound('JUMP', { volume: 0.4, rate: inverted ? 0.8 : 1.3 });
  return true;
}

/**
 * Whether a key flips gravity on a street with a gravity toggle: Space either way; Down (or S)
 * puts a reversed avatar back on its feet, Up (or W) turns a right-way-up one over, a manual
 * fallback beside the bend boxes (report #390: pinned head first in a tube's corner, Down did
 * nothing). Never while climbing: there Up and Down are the ladder's (the gut streets have none).
 */
export function gravityFlipKey(code, inverted, { climbing = false } = {}) {
  if (code === 'Space') return true;
  if (climbing) return false;
  if (code === 'ArrowDown' || code === 'KeyS') return inverted;
  if (code === 'ArrowUp' || code === 'KeyW') return !inverted;
  return false;
}

function bindGravityFlip(engine) {
  if (flipKeysBound || typeof window === 'undefined') return;
  flipKeysBound = true;
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const tag = String(e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (!gravityFlipKey(e.code, locationEventsApi.gravity() < 0, { climbing: Boolean(engine.player?.climbing) })) return;
    flipGravity(engine);
  });
  window.addEventListener(TOUCH_JUMP_EVENT, () => flipGravity(engine));
}

/** A puzzle street's toast names Space; a phone's key for it is its Jump button. */
export function puzzleToast(text, touch = hasTouchControls()) {
  return touch ? String(text || '').replace(/\bpress Space\b/g, 'tap Jump').replace(/\bSpace\b/g, 'Jump') : text;
}

/**
 * #997: the flags a street keeps over a reload (`keepFlags`). Duodenal Browns' flip scripts ask
 * pc.startedAT, which Glitch kept on the player from the start box to the exit
 * (LA9TKSRJ7LD3SGK.xml start_bottom/set_top set it, should_tp_top/should_tp_bottom delete it); a
 * reload used to work it out again from where the avatar stood, so a traveller from the heart who
 * reloaded in the upper half became one from the mouth.
 */
function keepFlags(engine) {
  const names = run?.def?.keepFlags;
  if (!Array.isArray(names) || !names.length) return;
  const on = names.filter((n) => locationEventsApi.flag(n));
  const had = save.startedAt?.tsid === run.tsid ? save.startedAt.flags : [];
  if (on.length === had.length && on.every((n) => had.includes(n))) return;
  if (on.length) save.startedAt = { tsid: run.tsid, flags: on };
  else delete save.startedAt;
  engine.save?.();
}

function restoreKeptFlags() {
  const names = run?.def?.keepFlags;
  if (!Array.isArray(names) || save.startedAt?.tsid !== run.tsid) return;
  for (const f of save.startedAt.flags) if (names.includes(f)) locationEventsApi.setFlag(f, true);
}

function stepRun(engine) {
  const p = engine.player;
  if (!p || !run) return;
  run.bestX = Math.max(run.bestX, p.x);
  const height = avatarHeight(p);
  stepRearm(engine, p);
  if (!run.arrivalChecked) {
    run.arrivalChecked = true;
    // #997: a gut's end box the avatar arrives in (a reload on it, or data that came after the
    // avatar landed) waits until the avatar has left it: Glitch's ends stood past where a
    // traveller is set down, so arriving never sent anyone straight back. #1019: left it well
    // (ARM_CLEAR), and one the avatar is set down just by (ARRIVAL_NEAR) waits too: on a gut
    // street Space both jumps and turns gravity over, so a jump on entry left the end and fell
    // back in (Greyving Grays from the Shim Shiri post), and Space at the brown beam's landing
    // dropped the traveller 6 px onto the heart's floor and out to Shim Shiri (Duodenal Browns).
    for (const t of run.def.triggers) {
      if (t.armOnLeave && !t.verb && triggerDistance(t, p.x, p.y) <= ARRIVAL_NEAR) run.held.add(t.id);
    }
    // Where the avatar arrived decides which way the street runs (the gut
    // tubes' player_enter checked pc.y, Duodenal Browns' start boxes): fire that region's events once.
    let arrived = false;
    for (const rule of run.def.arrival || []) {
      if (p.x >= rule.x0 && p.x <= rule.x1 && p.y >= rule.y0 && p.y <= rule.y1) {
        fireAll(engine, rule.events || [], 'arrival');
        if (rule.toast) engine.toast(puzzleToast(rule.toast));
        arrived = true;
        break;
      }
    }
    // #997: elsewhere (a reload mid-gut) the end you came in at is the one you kept (pc.startedAT).
    if (!arrived) restoreKeptFlags();
  }
  keepFlags(engine);
  const now = locationEventsApi.clock();
  const prev = run.prevX == null || run.prevY == null ? null : { x: run.prevX, y: run.prevY };
  for (const id of run.held) {
    const t = run.def.triggers.find((x) => x.id === id);
    if (!t || triggerDistance(t, p.x, p.y) > ARM_CLEAR) run.held.delete(id);
  }
  for (const edge of stepTriggers(run.def.triggers.filter((t) => !t.verb && !run.held.has(t.id)), run.inside, run.spent, p.x, p.y, height, prev)) {
    fireAll(engine, edge.events, edge.trigger.id);
    if (!run) return;
    if (edge.edge === 'enter') run.repeatAt.set(edge.trigger.id, now + (edge.trigger.repeatMs || 0));
    // moveAvatar stand-in: ease the avatar to the trigger's centre (a light
    // beam lifting it straight up its column).
    if (edge.edge === 'enter' && edge.trigger.pullMs) run.pull = { x: edge.trigger.x, until: now + edge.trigger.pullMs };
    if (edge.edge === 'enter' && edge.trigger.toast && !run.toasted.has(edge.trigger.id)) {
      run.toasted.add(edge.trigger.id);
      engine.toast(puzzleToast(edge.trigger.toast));
    }
    // An instance's moment (A Summer's Day's birds, stones, water, orbs and dots).
    if (edge.edge === 'enter' && edge.trigger.moment) engine.instanceMoment?.(edge.trigger.moment, edge.trigger.id);
    if (!run) return;
    // The lost Collision-triggered Teleporter: stand at its target.
    if (edge.edge === 'enter' && edge.trigger.teleport) {
      place(engine, edge.trigger.teleport.x, edge.trigger.teleport.y);
      run.inside.delete(edge.trigger.id);
      run.prevY = engine.player?.y ?? null;
      run.prevX = engine.player?.x ?? null;
      return;
    }
    if (edge.edge === 'enter' && edge.trigger.respawn) {
      respawn(engine, edge.trigger.respawnText || 'Ouch! Back to the last safe spot.');
      run.inside.delete(edge.trigger.id);
      run.prevY = engine.player?.y ?? null;
      run.prevX = engine.player?.x ?? null;
      return;
    }
  }
  // Boxes that keep firing while the avatar stays inside (fire, wind).
  for (const t of run.def.triggers) {
    if (!t.repeatMs || !run.inside.has(t.id) || now < (run.repeatAt.get(t.id) || 0)) continue;
    run.repeatAt.set(t.id, now + t.repeatMs);
    fireAll(engine, t.onEnter, t.id);
  }
  if (run.pull) {
    if (now > run.pull.until) run.pull = null;
    else {
      p.x += (run.pull.x - p.x) * 0.15;
      p.vx *= 0.5;
    }
  }
  for (const view of run.artViews) {
    if (view.a.steady) continue; // solid set pieces (Umbra's return ledge) do not pulse
    view.phase += 0.05;
    if (view.spr && !view.spr.destroyed) view.spr.alpha = (view.a.alpha ?? 0.6) * (0.85 + Math.sin(view.phase) * 0.15);
  }
  stepBubbles();
  syncSigns(engine);
  takeQuoins(engine);
  if (run.def.fallY != null && p.y > run.def.fallY) respawn(engine, 'Whoops! Back to the ledge.');
  const exit = run.def.exit;
  // A finish the street's own script declares (Piano Party's moon_done).
  if (exit?.flag && !run.complete && locationEventsApi.flag(exit.flag)) complete(engine);
  if (exit && !exit.door && !exit.flag && !run.complete && Math.abs(p.x - exit.x) <= (exit.w || 60) / 2 && p.y <= exit.y + 4 && p.y >= exit.y - (exit.h || 80)) {
    complete(engine);
  }
  for (const [id, view] of run.quoinViews) {
    view.phase += 0.08;
    if (!view.spr || view.spr.destroyed) continue;
    view.spr.y = view.baseY + Math.sin(view.phase) * 4;
    const flag = view.spr.puzzleQuoin?.flag;
    if (flag && !view.spr.visible && !run.taken.has(id) && locationEventsApi.flag(flag)) view.spr.visible = true;
  }
  run.prevY = engine.player?.y ?? null;
  run.prevX = engine.player?.x ?? null;
}

/** Pays the reward; returns it with any energy or mood the gate refused set to 0. */
function payout(engine, r) {
  const pc = engine.pc;
  // puzzle_level_color_blockage.js 45: metabolics_add_energy, which gives
  // nothing while dead or Super Pooped and says so (inc_metabolics.js 40-53, 79-86).
  // G970: what landed (metabolics_add_* returns the change after the cap).
  const energy = r.energy > 0 ? gainMetabolic(pc, 'energy', r.energy) : 0;
  const mood = r.mood > 0 ? gainMetabolic(pc, 'mood', r.mood) : 0;
  if (r.xp) {
    pc.xp = (pc.xp || 0) + r.xp;
    pc.imagination = (pc.imagination || 0) + r.xp;
  }
  if (r.currants) {
    pc.currants = (pc.currants || 0) + r.currants;
    noteCurrants(pc, r.currants, 'quest', { l: 'Puzzle solved' });
  }
  const ledger = pc.giantFavor;
  for (const f of r.favor || []) {
    // stats_add_favor_points: capped at the emblem target (pc.addGiantFavor, inc_stats.js 975-976).
    if (typeof pc.addGiantFavor === 'function') pc.addGiantFavor(f.giant, f.points);
    else if (ledger) ledger[f.giant] = Math.max(0, Number(ledger[f.giant]) || 0) + f.points;
  }
  return { ...r, energy, mood };
}

function complete(engine, { door = null } = {}) {
  if (!run || run.complete) return;
  run.complete = true;
  const tsid = run.tsid;
  const reward = completionReward(run.def, save, tsid);
  const ms = Math.max(0, Math.round(locationEventsApi.clock() - run.startedAt));
  save.completed[tsid] = (save.completed[tsid] || 0) + 1;
  if (!save.best[tsid] || ms < save.best[tsid]) save.best[tsid] = ms;
  const name = run.def.name || engine.street?.label || 'Puzzle street';
  const quoins = `${run.taken.size}/${run.def.quoins.length} quoins`;
  const bits = rewardBits(reward ? payout(engine, reward) : null);
  engine.setData('puzzleComplete', `${tsid}:${save.completed[tsid]}`);
  engine.setData('puzzleReward', bits.join(' · ') || 'none');
  engine.pushActivity(reward ? `You solved ${name}! ${bits.join(', ')}` : `You solved ${name} again (${quoins}).`);
  engine.award({
    kind: 'quest',
    title: `${name} solved!`,
    body: finishCardBody(run.def, reward, quoins),
    subtitle: bits.join(' · ') || quoins,
    primaryLabel: 'OK',
  });
  engine.updateHud();
  engine.save();
  if (run.def.exit?.stay) return;
  // #959: a colour level's exit door is a door: through it to a random tower basement.
  if (door?.door?.destinations?.length) {
    save.returnTo = null;
    setTimeout(() => {
      if (!run || run.tsid !== tsid || key(engine.streetTsid) !== tsid || run.exiting) return;
      if (engine.query?.('doorEnter', door, engine) === true) {
        run.exiting = true;
        return;
      }
      const back = wayOut(engine, tsid);
      if (back && key(back.tsid) !== tsid && engine.travelGate?.(back.tsid)?.ok !== false && noExitHere(engine)) {
        leavePuzzle(engine);
      } else {
        engine.toast?.('Use the Exit door or Leave button to head back out.');
      }
    }, 1200);
    return;
  }
  // G887: a level with no road out goes back where you came in, never onto another dead end (the
  // card taken from a quest room's street sent Orangian's door there), else the safe way out.
  const back = noExit(tsid) ? wayOut(engine, tsid) : save.returnTo;
  save.returnTo = null;
  if (back && key(back.tsid) !== tsid && engine.travelGate(back.tsid)?.ok !== false) {
    setTimeout(() => engine.enter(back.tsid, { spawnX: back.x, spawnY: back.y }), 1200);
  } else if (run.def.start) {
    place(engine, run.def.start.x, run.def.start.y);
    engine.toast('Open the Map to head back out.');
  }
}

/* ------------------------------------------------------------------ */
/* G904: away at a party                                               */
/* ------------------------------------------------------------------ */

/**
 * partyTrip 'depart' on a puzzle street with a course (a finish) or no road out: hold the run.
 * G911: inside a game.js instance the run is held with it, and game.js answers (null here).
 */
function departForParty(engine) {
  if (!run || !runsHere(engine, run.def) || key(engine.streetTsid) !== run.tsid) return null;
  const owned = Boolean(run.def.instance);
  if (!owned && !run.def.exit && !noExit(run.tsid)) return null;
  const p = engine.player;
  const spot = { x: Math.round(Number(p?.x) || 0), y: Math.round(Number(p?.y) || 0) };
  const held = {
    tsid: run.tsid,
    ...spot,
    taken: [...run.taken].map(String),
    complete: run.complete,
    viaCard: Boolean(run.viaCard),
    bestX: Math.round(run.bestX || 0),
    respawns: run.respawns || 0,
    elapsedMs: Math.max(0, Math.round(locationEventsApi.clock() - run.startedAt)),
  };
  if (owned) {
    instanceHeld = held;
    return null;
  }
  save.held = held;
  engine.save?.();
  const label = run.def.name || engine.street?.label || 'Puzzle street';
  return { hold: PUZZLES_FEATURE_ID, tsid: engine.streetTsid, ...spot, label, at: spot };
}

/** Back on the held street: the run carries on where it was (the street's scripts start over). */
function applyHeld(engine) {
  const held = save.held || instanceHeld;
  if (!held || !run || held.tsid !== run.tsid) return false;
  save.held = null;
  instanceHeld = null;
  for (const q of run.def.quoins) {
    if (!held.taken.includes(String(q.id))) continue;
    run.taken.add(q.id);
    const view = run.quoinViews.get(q.id);
    if (view?.spr && !view.spr.destroyed) view.spr.visible = false;
  }
  run.complete = held.complete;
  run.viaCard = held.viaCard;
  run.bestX = Math.max(run.bestX, held.bestX);
  run.respawns = held.respawns;
  run.startedAt = locationEventsApi.clock() - held.elapsedMs;
  engine.setData?.('puzzleHeld', `back:${held.tsid}`);
  return true;
}

/* ------------------------------------------------------------------ */
/* Map card                                                            */
/* ------------------------------------------------------------------ */

/** A street with no road out (a puzzle street, a quest room's, a practice street): never a way back (G887). */
const noExit = (tsid) => NO_EXIT_PUZZLE_STREETS.includes(key(tsid));
const deadEnd = (engine, tsid) => noExit(tsid) || engine.query?.('deadEndStreet', tsid, engine) === true;

/**
 * G887: the way out of a puzzle street with no road out: where the card took you from, unless that
 * is a dead end too, else the last ordinary street (quest-instances-feature safeWayOut).
 */
function wayOut(engine, here = engine.streetTsid, opts = {}) {
  const r = save.returnTo;
  const prefer = r?.tsid && key(r.tsid) !== key(here) && !deadEnd(engine, r.tsid) ? { tsid: r.tsid, x: r.x, y: r.y } : null;
  return engine.query?.('safeWayOut', engine, { prefer, allowHome: opts.allowHome }) || prefer || { tsid: 'GLI2V0UN7RD1T2J', x: null, y: null };
}

/** The puzzle street with no road out you stand on (not a held instance), else null (G887). */
function noExitHere(engine) {
  const here = key(engine?.streetTsid);
  if (!here || !noExit(here) || engine.transientInstance?.() || engine.homeContext?.().inHome) return null;
  return { tsid: here, title: defFor(here)?.name || engine.street?.label || 'Puzzle street' };
}

/**
 * G887: off a puzzle street with no road out, unsolved and unpaid: to `to` (a teleport's target) or
 * back where you came in (wayOut). Answers whether you left.
 */
async function leavePuzzle(engine, opts = {}) {
  if (leaving || !noExitHere(engine)) return false;
  leaving = true;
  try {
    const to = opts.to?.tsid ? opts.to : wayOut(engine);
    const kept = save.returnTo;
    save.returnTo = null;
    engine.closeMap?.();
    const ok = (await engine.enter(to.tsid, {
      ...(Number.isFinite(to.x) ? { spawnX: to.x } : {}),
      ...(Number.isFinite(to.y) ? { spawnY: to.y } : {}),
      useTransition: opts.transition !== false,
    })) !== false;
    if (!ok) {
      // R46: the trip failed (it said so): the way back is kept for another go.
      save.returnTo = kept;
      return false;
    }
    hideLeaveHud();
    engine.setData?.('puzzleLeft', key(to.tsid));
    engine.save?.();
    return true;
  } catch (err) {
    console.warn('puzzle leave', err);
    return false;
  } finally {
    leaving = false;
  }
}

/** The card is clicked for `dest`: remember this street, marked for the street the card sends to (G618). */
function rememberReturn(engine, dest) {
  const p = engine.player;
  save.returnTo = cardDeparture(save.returnTo, {
    here: key(engine.streetTsid),
    tsid: engine.streetTsid,
    // G887: a dead end (a quest room's street) is no way back either: the return already kept stands.
    onPuzzle: Boolean(defFor(engine.streetTsid) || engine.transientInstance() || deadEnd(engine, engine.streetTsid)),
    dest: key(dest),
    x: p?.x || 0,
    y: p?.y || 0,
    name: engine.street?.label || '',
  });
}

/** The way back the card offers on this street: only on Piano Party, only after a card arrival (G618). */
function wayBack(engine) {
  const here = key(engine.streetTsid);
  const back = cardReturn(save.returnTo, defFor(here), here);
  return back && engine.streetExists(back.tsid) ? back : null;
}

/** Back to the street the card took the player from, at the spot they stood on. */
function goBack(engine) {
  const back = wayBack(engine);
  if (!back) return false;
  const gate = engine.travelGate(back.tsid);
  if (gate && gate.ok === false) {
    if (gate.msg) engine.toast(gate.msg);
    return false;
  }
  save.returnTo = null;
  engine.closeMap?.();
  engine.enter(back.tsid, { spawnX: back.x, spawnY: back.y });
  return true;
}

function travelTo(engine, tsid) {
  const def = defFor(tsid);
  if (!def || !engine.streetExists(tsid)) return false;
  const gate = engine.travelGate(tsid);
  if (gate && gate.ok === false) {
    if (gate.msg) engine.toast(gate.msg);
    return false;
  }
  rememberReturn(engine, tsid);
  cardTrip = key(tsid);
  engine.closeMap?.();
  engine.enter(tsid, def.start ? { spawnX: def.start.x, spawnY: def.start.y } : {});
  return true;
}

function buildMapCard(engine) {
  if (!data || typeof document === 'undefined') return null;
  const rows = Object.entries(data).filter(([, def]) => def.exit && def.mapCard !== false);
  if (!rows.length) return null;
  const card = document.createElement('section');
  card.className = 'map-feature-card puzzle-map-card';
  card.style.cssText = 'padding:8px 10px;margin:0 0 8px;border-radius:10px;background:#f6f0ff;border:1px solid #d8c8f0;font-size:13px';
  const head = document.createElement('div');
  head.textContent = 'Puzzle streets';
  head.style.cssText = 'font-weight:700;margin-bottom:6px;color:#4b2f75';
  card.appendChild(head);
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  for (const [tsid, def] of rows) {
    const b = document.createElement('button');
    b.type = 'button';
    const done = save.completed[tsid] > 0;
    b.textContent = `${done ? '✓ ' : ''}${def.name}`;
    b.title = def.blurb || def.name;
    b.style.cssText = `padding:3px 9px;border-radius:999px;border:1px solid #bfa8e6;background:${done ? '#e3f4d8' : '#fff'};cursor:pointer`;
    b.disabled = key(engine.streetTsid) === tsid;
    b.addEventListener('click', () => travelTo(engine, tsid));
    wrap.appendChild(b);
  }
  card.appendChild(wrap);
  // G618: Piano Party has no exit door, so after a card arrival the card itself is the way back.
  // The remake's own words (no source: the original had no Map card).
  const back = wayBack(engine);
  if (back) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'puzzle-map-back';
    b.textContent = CARD_RETURN_TEXT.button(back.name);
    b.title = 'Return to the street the Map card took you from';
    b.style.cssText = 'display:block;margin-top:8px;padding:4px 12px;border-radius:999px;border:1px solid #8f6fc9;background:#4b2f75;color:#fff;font-weight:700;cursor:pointer';
    b.addEventListener('click', () => goBack(engine));
    card.appendChild(b);
  }
  // G887: on a street with no road out the card is the Map's way back to Ur (the remake's own words,
  // like the card).
  const stuck = noExitHere(engine);
  if (stuck && !back) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'puzzle-map-back puzzle-map-leave';
    b.textContent = PUZZLE_LEAVE_TEXT.button(stuck.title);
    b.title = PUZZLE_LEAVE_TEXT.tip;
    b.style.cssText = 'display:block;margin-top:8px;padding:4px 12px;border-radius:999px;border:1px solid #8f6fc9;background:#4b2f75;color:#fff;font-weight:700;cursor:pointer';
    b.addEventListener('click', () => leavePuzzle(engine));
    card.appendChild(b);
  }
  return card;
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function publish(engine, now) {
  if (now - lastData < DATA_MS) return;
  lastData = now;
  engine.setData('puzzleStreet', run?.tsid || '');
  engine.setData('puzzleStrict', locationEventsApi.strict() ? '1' : '0');
  engine.setData('puzzleTriggers', run ? run.def.triggers.length : 0);
  engine.setData('puzzleFired', run?.fired || 0);
  engine.setData('puzzleLast', run?.last || '');
  engine.setData('puzzleQuoins', run ? `${run.taken.size}/${run.def.quoins.length}` : '');
  engine.setData('puzzleRespawns', run?.respawns || 0);
  engine.setData('puzzleGravity', run ? Number(locationEventsApi.gravity().toFixed(2)) : '');
  engine.setData('puzzleFlips', run?.flips || 0);
  // G618: the remembered return ("<street>><card street>") and whether this street offers the way back.
  const r = save.returnTo;
  engine.setData('puzzleReturn', r ? `${r.tsid}>${r.card || ''}` : '');
  engine.setData('puzzleWayBack', wayBack(engine) ? '1' : '0');
  syncLeaveHud(engine);
}

function demoStep(engine, now) {
  const want = engine.param('puzzledemo');
  if (!want || demo.stage === 'done' || !data) return;
  if (demo.stage === 'away' && run?.tsid === key(want)) demo = { ...demo, stage: 'arrived', at: now + 600 };
  if (now < demo.at) return;
  const def = defFor(want);
  if (demo.stage === 'idle') {
    if (!def || !engine.streetExists(key(want))) {
      demo.stage = 'done';
      engine.setData('puzzleDemo', 'unknown-street');
      return;
    }
    if (run?.tsid === key(want)) {
      demo = { ...demo, stage: 'arrived', at: now + 400 };
      return;
    }
    demo = { ...demo, stage: 'away', at: now + 25000 };
    engine.setData('puzzleDemo', 'travelling');
    engine.enter(key(want), def.start ? { spawnX: def.start.x, spawnY: def.start.y } : {});
    return;
  }
  if (demo.stage === 'away') {
    if (run?.tsid === key(want)) demo = { ...demo, stage: 'arrived', at: now + 400 };
    else demo.stage = 'done';
    return;
  }
  if (!run) return;
  if (demo.stage === 'arrived') {
    const x = Number(engine.param('puzzlex'));
    const y = Number(engine.param('puzzley'));
    if (Number.isFinite(x) && x > 0 && Number.isFinite(y) && y > 0) place(engine, x, y);
    else if (def.start) place(engine, def.start.x, def.start.y);
    engine.setData('puzzleDemo', 'arrived');
    const auto = engine.param('puzzleautoplay');
    if (!auto) {
      demo.stage = 'done';
      return;
    }
    const steps = autoplaySteps(def);
    const stopAt = auto !== '1' ? auto : '';
    if (stopAt) {
      const at = steps.findIndex((s) => s.kind === 'trigger' && s.id === stopAt);
      demo.queue = at >= 0 ? steps.slice(0, at + 1) : steps.filter((s) => s.kind === 'trigger');
    } else {
      demo.queue = steps;
    }
    demo.stage = 'run';
    demo.at = now + 800;
    return;
  }
  if (engine.busy() && !run.complete) return;
  const step = demo.queue.shift();
  if (!step) {
    // &puzzleend=x,y frames a result (e.g. the moon) once the steps are done.
    const end = String(engine.param('puzzleend') || '').split(',').map(Number);
    if (end.length === 2 && end.every(Number.isFinite)) place(engine, end[0], end[1]);
    engine.setData('puzzleDemo', run.complete ? 'complete' : `held:${run.last}`);
    demo.stage = 'done';
    return;
  }
  if (step.kind === 'trigger') {
    const t = def.triggers.find((tr) => tr.id === step.id);
    if (t) {
      // Stand inside the box: feet on its floor line, or at its middle for
      // mid-air (body) boxes.
      const y = t.standY ?? (t.body ? t.y - t.h / 2 : t.y - 2);
      place(engine, t.standX ?? t.x, y);
      engine.player.onGround = !t.body;
      // A clicked trigger (a light beam) runs its verb once the avatar stands there.
      if (t.verb === BEAM_UP_VERB) beamUp(engine, t.id);
    }
    engine.setData('puzzleDemo', `trigger:${step.id}`);
  } else if (step.kind === 'quoin') {
    place(engine, step.q.x, step.q.y + 20);
    engine.setData('puzzleDemo', `quoin:${step.q.id}`);
  } else if (step.kind === 'exit') {
    if (def.exit?.flag) {
      // The street's own script finishes it (Piano Party's moon): wait for it.
      step.tries = (step.tries || 0) + 1;
      if (!run.complete && step.tries < 40) demo.queue.unshift(step);
      engine.setData('puzzleDemo', run.complete ? 'exit' : `waiting:${def.exit.flag}`);
    } else {
      // #959: through the level's own exit door, as a player's Exit does.
      const door = def.exit?.door ? (engine.interactables || []).find((t) => t?.classId === 'street_door' && t.door) : null;
      complete(engine, { door });
      engine.setData('puzzleDemo', 'exit');
    }
  }
  demo.at = now + (step.kind === 'trigger' ? 1200 : 300);
}

/* ------------------------------------------------------------------ */
/* Leave HUD (#1325)                                                   */
/* ------------------------------------------------------------------ */

const LEAVE_HUD_STYLE = `
.puzzle-leave-hud{position:absolute;z-index:var(--z-quest-hud);top:66px;left:50%;transform:translateX(-50%);
  display:inline-flex;align-items:center;padding:5px;max-width:calc(100% - 32px);
  border:2px solid color-mix(in srgb, var(--c-white) 85%, transparent);border-radius:var(--radius-pill);
  background:linear-gradient(180deg,color-mix(in srgb, var(--surface-bright) 95%, transparent),color-mix(in srgb, var(--surface-lilac) 95%, transparent));
  box-shadow:0 8px 24px color-mix(in srgb, var(--c-sky-31) 26%, transparent),inset 0 0 0 1px color-mix(in srgb, var(--c-slate-76) 35%, transparent);
  backdrop-filter:blur(7px);pointer-events:none;font-family:inherit}
.puzzle-leave-hud[hidden]{display:none}
.puzzle-leave-hud button{padding:5px 13px;font:inherit;font-size:var(--fs-sm);font-weight:800;color:var(--c-navy-40);
  border:1px solid color-mix(in srgb, var(--c-slate-63) 45%, transparent);border-radius:var(--radius-pill);
  background:var(--surface-bright);cursor:pointer;pointer-events:auto;white-space:nowrap}
.puzzle-leave-hud button:hover{filter:brightness(0.97)}
@media (max-width:640px){.puzzle-leave-hud{top:58px;padding:4px}.puzzle-leave-hud button{padding:4px 11px}}
:root.phone-layout[data-ui="modern"] #game-root #puzzle-leave-hud{top:calc(2 * var(--hud-h) + var(--space-4) + var(--safe-t))}
:root.phone-layout[data-ui="modern"][data-phone-sheet="map"] #game-root #puzzle-leave-hud{visibility:hidden}
`;

function questHudVisible() {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return false;
  const qiHud = document.getElementById('quest-instance-hud');
  return Boolean(qiHud && !qiHud.hidden);
}

function ensureLeaveHud(engine) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  if (leaveHud?.bar && (!document.getElementById || document.getElementById('puzzle-leave-hud') === leaveHud.bar)) {
    leaveHud.engine = engine;
    return leaveHud;
  }
  const host = document.getElementById?.('rook-woods-hud')?.parentElement
    || document.getElementById?.('game-root')
    || document.body;
  if (!host || typeof host.appendChild !== 'function') return null;
  if (document.head && typeof document.head.appendChild === 'function' && !document.getElementById?.('puzzle-leave-style')) {
    const style = document.createElement('style');
    style.id = 'puzzle-leave-style';
    style.textContent = LEAVE_HUD_STYLE;
    document.head.appendChild(style);
  }
  const bar = document.createElement('section');
  bar.id = 'puzzle-leave-hud';
  bar.className = 'puzzle-leave-hud';
  bar.hidden = true;
  bar.setAttribute?.('aria-live', 'polite');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute?.('data-puzzle-leave', '');
  btn.addEventListener('click', () => {
    if (leaveHud?.engine) leavePuzzle(leaveHud.engine);
  });
  bar.appendChild(btn);
  host.appendChild(bar);
  leaveHud = { bar, btn, engine };
  return leaveHud;
}

function hideLeaveHud() {
  if (leaveHud?.bar) leaveHud.bar.hidden = true;
}

function syncLeaveHud(engine) {
  const stuck = engine ? noExitHere(engine) : null;
  if (!stuck || questHudVisible()) {
    hideLeaveHud();
    return;
  }
  const ui = ensureLeaveHud(engine);
  if (!ui) return;
  ui.engine = engine;
  ui.btn.textContent = PUZZLE_LEAVE_TEXT.button(stuck.title);
  ui.btn.title = PUZZLE_LEAVE_TEXT.tip;
  ui.bar.hidden = false;
}

/* ------------------------------------------------------------------ */
/* Feature                                                             */
/* ------------------------------------------------------------------ */

export const puzzlesFeature = {
  id: PUZZLES_FEATURE_ID,

  init(engine) {
    bindGravityFlip(engine);
    if (engine.param('puzzledemo')) engine.setData('puzzleDemo', 'idle');
    qaSpriteH = Number(engine.param('puzzlespriteh')) || 0;
    load();
  },

  ecologyOverride(street) {
    const def = defFor(street?.tsid);
    // Puzzle levels and gut tubes are hand-built courses: no wandering piggies
    // or vendors. Hub streets with rebuilt triggers (Shim Shiri) keep theirs.
    if (!def || def.emptyEcology === false || !(def.exit || def.emptyEcology)) return null;
    return { label: def.name, sourceTsid: key(street.tsid), counts: {}, empty: true };
  },

  prepareStreet(street) {
    patchStreet(street);
  },

  onStreetEnter(street, engine) {
    clearRun(engine);
    if (!street || engine.homeContext?.().inHome) return;
    if (engine.transientInstance() && !engine.heldInstance?.()) return;
    const tsid = street.tsid;
    // G904: a hold is for its own street; arriving anywhere else but the party ends it (a reload
    // into the space comes before the space sets its instance hold).
    if (save.held && save.held.tsid !== key(tsid) && !partySpaceForStreet(tsid)) save.held = null;
    if (instanceHeld && instanceHeld.tsid !== key(tsid) && !partySpaceForStreet(tsid)) instanceHeld = null;
    // #997: the end you came in at is kept for that street alone; off it, it is done with.
    if (save.startedAt && save.startedAt.tsid !== key(tsid)) delete save.startedAt;
    // G888: arrived by the Map card (or a ?puzzledemo= run): the level is in progress, no exit sign.
    const viaCard = cardTrip === key(tsid) || key(engine.param?.('puzzledemo')) === key(tsid);
    cardTrip = '';
    // G618: a card return lasts only while the player stays on the street the card sent them to.
    const settleReturn = () => {
      if (!engine.transientInstance()) save.returnTo = cardArrival(save.returnTo, key(tsid), data);
    };
    const setup = () => {
      syncLeaveHud(engine);
      const def = defFor(tsid);
      if (!def || !runsHere(engine, def) || key(engine.streetTsid) !== key(tsid) || run) return;
      startRun(engine, street, def);
      run.viaCard = viaCard;
      applyHeld(engine);
      const back = wayBack(engine);
      if (back) engine.toast(CARD_RETURN_TEXT.toast(back.name), 5000);
    };
    syncLeaveHud(engine);
    if (data) {
      settleReturn();
      setup();
    } else {
      load().then(() => {
        if (key(engine.streetTsid) !== key(tsid)) return;
        settleReturn();
        // The street arrived before the trigger data: patch doors/geometry and rerun scripts strictly.
        const def = defFor(tsid);
        if (!runsHere(engine, def)) return;
        const patched = patchStreet(street);
        if (def?.events || (def?.strict && !locationEventsApi.strict())) {
          locationEventsApi.restart(engine);
        }
        if (patched?.doorsChanged) {
          engine.query?.('refreshDoors', street, engine);
        }
        setup();
      });
    }
  },

  onStreetClear(engine) {
    clearRun(engine);
  },

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    demoStep(engine, now);
    if (run && runsHere(engine, run.def)) stepRun(engine);
    publish(engine, now);
  },

  /** game.js leaves head-against-ceiling to gutHold on these streets. */
  ownsCeilings(engine) {
    return run?.ceilings && runsHere(engine, run.def) ? true : null;
  },

  /** #1019: the head's hold game.js physics() hands to stepAvatar (`hold`), or null. */
  gutHold(engine) {
    return gutHold(engine);
  },

  physics(engine) {
    const def = run?.def;
    if (!def || !runsHere(engine, def)) return null;
    const p = def.physics || {};
    const src = def.sourcePhysics ? SOURCE_PHYSICS : { speed: 1, gravity: 1 };
    return { speed: src.speed * (p.speed ?? 1), jump: p.jump ?? 1, gravity: src.gravity * (p.gravity ?? 1) };
  },

  verbsFor(target) {
    if (target?.classId !== LIGHT_BEAM_CLASS) return null;
    const t = run?.def.triggers.find((tr) => tr.id === target.state?.trigger);
    if (!t) return [];
    return [{ id: BEAM_UP_VERB, label: LIGHT_BEAM.verb, sort: 50, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: LIGHT_BEAM.tooltip(t.town || t.dest) }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== LIGHT_BEAM_CLASS || verbId !== BEAM_UP_VERB) return false;
    beamUp(engine, target.state?.trigger);
    return true;
  },

  verbOverride(target, engine) {
    if (!run?.def?.exit?.door || target?.classId !== 'street_door') return null;
    return [{ id: 'enter', label: 'Exit', enabled: true, tooltip: 'Finish the puzzle street', durationMs: 0 }];
  },

  runVerbOverride(target, verbId, engine) {
    if (!run?.def?.exit?.door || target?.classId !== 'street_door') return null;
    if (verbId !== 'enter' && verbId !== 'puzzle_exit') return null;
    if (run.complete) {
      if (engine.query?.('doorEnter', target, engine) === true) {
        run.exiting = true;
      } else if (noExitHere(engine) && !target?.door?.destinations?.length) {
        leavePuzzle(engine);
      }
      return true;
    }
    complete(engine, { door: target });
    return true;
  },

  /**
   * #959: a tower basement's locked door picked this colour level: a run starts there, as the
   * card's does (no dead-end EXIT sign while it is in progress, G888). Others may hear it too.
   */
  doorTrip(tsid) {
    if (COLOUR_LEVEL_STREETS.includes(key(tsid))) cardTrip = key(tsid);
    return null;
  },

  /** G904: the party teleporter's depart (see departForParty); the street itself is the way back. */
  partyTrip(action, engine) {
    return action === 'depart' ? departForParty(engine) : null;
  },

  /** G904: a reload in a party space that has ended meanwhile goes back to the held spot. */
  reloadLocation(saved, engine) {
    const held = save.held;
    if (!held || !partySpaceForStreet(saved?.tsid) || engine?.query?.('partyTrip', 'inside', engine) === true) return null;
    return { tsid: held.tsid, x: held.x, y: held.y };
  },

  /**
   * G888: a colour level taken from the Map card and not yet solved is in progress (in the source
   * the Color Unblocking quest's instance, quests/puzzle_level_color_blockage.js): its exit door,
   * the Map card's Leave and /stuck are its ways out, so no dead-end exit shows. Reached by a link
   * or a reload, nothing runs and the exit shows (features/dead-ends-feature.js).
   */
  deadEndRun(engine) {
    if (!run?.viaCard || run.complete || key(engine?.streetTsid) !== run.tsid) return null;
    return COLOUR_LEVEL_STREETS.includes(run.tsid) ? 'puzzle' : null;
  },

  /** G887: a puzzle street with no road out, for /stuck and teleporting (nothing to fail). */
  questRoomHere(engine) {
    const here = noExitHere(engine);
    return here ? { title: here.title, solved: true, stray: true, puzzle: true } : null;
  },

  /** G887: /stuck, I'm stuck and a teleport out of one (leavePuzzle); null elsewhere. */
  questRoomLeave(engine, opts = {}) {
    return noExitHere(engine) ? leavePuzzle(engine, opts) : null;
  },

  /** #1950 / #2129 / #2290: teleporting home from a no-exit puzzle street (or Map-card puzzle) keeps the pre-puzzle Ur street, never an ordinary connected street or an internal home TSID (RH_HOME_EXT). */
  placeReturnTo(engine) {
    const here = key(engine?.streetTsid);
    if (!here || engine?.homeContext?.().inHome) return null;
    const wb = wayBack(engine);
    const validWb = wb?.tsid && !isHomePlaceTsid(wb.tsid) ? wb : null;
    if (!noExitHere(engine) && !validWb) return null;
    const to = validWb || wayOut(engine, here, { allowHome: false });
    return to?.tsid && !isHomePlaceTsid(to.tsid) && key(to.tsid) !== here ? { tsid: to.tsid, x: to.x, y: to.y } : null;
  },

  /** #1950 / #2129: heal any already-saved home returnLocation pointing into a no-exit puzzle street (never ordinary Ur streets with vents/guts). */
  homeReturnTo(back, engine) {
    const tsid = key(back?.tsid);
    if (!tsid || !noExit(tsid)) return null;
    const to = wayOut(engine, tsid, { allowHome: false });
    return to?.tsid && key(to.tsid) !== tsid ? { tsid: to.tsid, x: to.x, y: to.y } : null;
  },

  mapCards(engine) {
    const card = buildMapCard(engine);
    return card ? [card] : [];
  },

  save() {
    return save;
  },

  restore(slice) {
    save = normalizePuzzleSave(slice);
  },
};
