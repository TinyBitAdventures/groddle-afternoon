/**
 * Player slash commands in Local chat (register row G160), as a feature module
 * (see js/feature-host.js). Rules, source lines and what is left out live in
 * js/slash-commands.js.
 *
 * game.js asks `chatCommand` before saying a line that starts with "/"; the
 * first feature to answer wins (small-items-feature answers /beans before this
 * one). A line nobody answers then gets `unknownChatCommand`, the source's
 * "Unknown command: /line" (main.js:1931), so slash lines are never said aloud.
 *
 * - /makegod, /xyzzy: the source's lines in the activity log (and a toast).
 * - /who: "Ur is here", or the Glitches chatting on the street too.
 * - /home, /house, /leave: the Home panel's travel (engine.homeTravel); /house
 *   lands inside the house, /home on the home street; at home they move between
 *   the house and the street. Without a home the Home panel opens.
 * - #865: in your apartment /home and /house go home (the apartment their way back, game.js
 *   teleportHomeFromApartment); /apartment goes to your apartment's door (the apartment shortcut).
 * - /tower: the Tower's ground floor at its teleport point (towerApi.goToFloor
 *   via 'door'); "You don't have a tower!" until it is built.
 * - #722 (ours): the Map's home card has Home, House and Tower buttons (MAP_HOME_SHORTCUTS),
 *   which run /home, /house and /tower here (mapHomeShortcut); Tower only once it is built, and
 *   never the place you are in (#918).
 * - /butler: the Butler's click response, 0.5 to 1 s later (bag_butler.js
 *   sendIM), in the activity log; silent without a Butler, as in the source.
 *   In multiplayer the IM goes to the Butler's chat, and "/butler <command>"
 *   is an IM to it (features/butler-im-feature.js butlerImCommand, G367).
 * - has_used_house_command / has_used_tower_command are kept (saved) for the
 *   Butler hints that teach /house and /tower (butler_hints.js:382-399).
 * - /stuck (the remake's own; js/slash-commands.js STUCK_TEXT, REMAKE_COMMANDS):
 *   back to where you arrived on this street (engine.stuckReturn: the signpost
 *   or door you came through, else the street's own arrival), standing on the
 *   floor, with the street's event physics dropped and its launch pads re-armed
 *   (location-events-feature stuck: reports #194, #198), or at home to the door
 *   (house, home street or tower floor). In a quest room it leaves the room, back
 *   where you came in, as the room's Leave does (an unfinished quest ends; Austin
 *   2026-11-12), with no cooldown. Otherwise once
 *   every 5 minutes (saved, so a reload does not reset it); refused with its
 *   reason in a race, a Paradise course or another place with its own Leave, dead in
 *   Hell (the grapes), or busy. Online it is a move on the same street like any
 *   step: the realtime server shares it as it shares every move (hub.go "move").
 *   G528: the first time you stand 12 s on a floor a plain jump can't leave
 *   (js/street-traps-data.js, by your jump), a one-time hint names /stuck. The /
 *   key opens Local with the slash typed in the box, as the client did (#1197,
 *   js/ui/social-drawer.js slashKey), so "/stuck" typed from the street is /stuck.
 *   G1086 (#573): standing 4 s in a ladder pocket (js/ladder-pockets-data.js: a floor left only
 *   by a jump and Up onto a ladder whose foot hangs out of reach, Tiny Speck's geometry and
 *   Glitch's grab, as at Jacob's Climb's lower left), a hint says how out, once a visit.
 *   G792: nine players got stuck and most never found /stuck, so the Menu (Modern and
 *   Classic share #more-list; phones too) has an "I'm stuck" row that runs /stuck itself,
 *   with every rule above (cooldown, quest room, refusals), after the Menu has closed.
 *   I390 (#1087): online, a move also records a stuck press for the team (js/stuck-report.js: the place, a small
 *   picture taken before the move without other players or chat, what the game knew, the trail sampled here in
 *   onTick), sent after the move; once the site kept it the one line is STUCK_TEXT.noted. Solo sends nothing.
 * - /sit, /lie, /nap, /stand (ours, Austin 2026-12-10): sit, lie down or nap on the nearest free
 *   seat piece in reach, /sit on the ground when there is none, /stand gets up
 *   (features/seats-feature.js seatCommand); dead or busy they say so (js/slash-commands.js).
 * - /code (lane devlook, Austin 2026-12-12): the team's laptop sit (js/code-mode.js, features/code-mode-feature.js),
 *   the site's word on who is on the team; anyone else sees the ordinary Unknown command line.
 * - /tp: the administrators' teleport (js/admin-teleport.js, v0.2.2), multiplayer
 *   only; the site's admin/teleport route decides who may, and anyone else sees
 *   the ordinary Unknown command line. Solo says /tp is not available.
 *
 * - "/", "/help" or "/?" on its own (CMDHELP, Austin 2026-11-03; the source had no
 *   /help): the command list (js/slash-commands.js COMMAND_HELP) as local lines in
 *   the chat it was typed in, never sent: notes in that drawer conversation online
 *   (Local, Live Help, a group, an IM, the party), one Activity entry solo.
 * - G563: a listed command with one letter in front ("d/home", "a/leave": a walking key's letter
 *   that landed in the box as it opened) runs that command (js/slash-commands.js strayLetterCommand).
 * - A message that is only a listed command with one slip in it ("aa/leave", "5/tower", ".home") runs it
 *   too; one with words after it, or that reaches another player ("aa/invite Ada"), is not said and not
 *   run: the hint below shows and the words stay in the box (js/slash-commands.js slipCommand).
 * - A message that ends with a listed command ("how do I /leave") is still said as typed;
 *   a local line after it says "Commands go at the start of a message: /leave".
 *
 * QA: type the commands into Local chat. Canvas data: slashLast
 *     (`<command>:<outcome>`, `/tp:<kind>:<outcome>` once a /tp is answered,
 *     `/stuck:<arrival|street|home-door|tower-door|quest-room|refused|failed>`,
 *     `ladder-pocket:hint` once the ladder pocket hint shows),
 *     slashLine (the last line shown).
 */

import { BUTLER_STRINGS } from '../butler.js?v=ec3aad02';
import { butlerApi } from './butler-feature.js?v=8292c701';
import { hellFeature } from './hell-feature.js?v=79cedf3f';
import { locationEventsApi } from './location-events-feature.js?v=e1ff4fb7';
import { towerApi } from './home-tower-feature.js?v=86019a3c';
import { platformYAt, platformsScreen } from '../street-model.js?v=baab7932';
import { COMMAND_HELP_GUIDE, COMMAND_HELP_INTRO, STUCK_COOLDOWN_MS, STUCK_MENU, STUCK_TEXT, commandGuideLine, commandHelpLines, commandHint, isCommandHelp, misplacedCommand, SLASH_TEXT, slashPlan, slipCommand, strayLetterCommand, unknownLine } from '../slash-commands.js?v=7aa8f0ad';
import { parseTp, runTeleportCommand, TP_TEXT } from '../admin-teleport.js?v=c4d28509';
import { FIREWORKS_TEXT, parseFireworks, runFireworksCommand } from '../admin-fireworks.js?v=a77df997';
import { codeAllowed } from '../code-mode.js?v=a6e74719';
import { minnUrls } from '../minn-account.js?v=d29d2312';
import { readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { saveStore } from '../save-store.js?v=26cb01ad';
import { STREET_INDEX } from '../street-loader.js?v=cb1145ad';
import { hasTouchControls } from '../touch-controls.js?v=d0066540';
import { STUCK_PICTURE, STUCK_REPORT, prepareStuckNote, trailPush } from '../stuck-report.js?v=21022b21';
import { capturePicture, reportContext } from './bug-report-feature.js?v=b93bcc58';
import { createReportsApi } from '../reports.js?v=97de2026';
import { retryFailedImages } from '../textures.js?v=11bd5173';
import { HALL_HUT_ART } from '../group-hall-upgrades.js?v=cbf0c053';
import { openPickDialog } from '../ui/storage-windows.js?v=869a5b7c';

export const SLASH_COMMANDS_FEATURE_ID = 'slash-commands';

let used = { house: false, tower: false };
/** When /stuck last moved you (ms since epoch), for its 5 minute cooldown. */
let stuckAt = 0;
/** G528: seconds on a trap floor before /stuck's one hint, and how often the feet are checked. */
export const STUCK_HINT_DWELL_MS = 12000;
const TRAP_CHECK_MS = 500;
/** The hint has been shown (once a character, saved). */
let stuckHinted = false;
/** This street's trap floors, screen space, each with `trapJump` (js/street-traps-data.js). */
let trapLines = [];
let trapStreet = null;
let trapMs = 0;
let trapCheckAt = 0;
/**
 * G1086 (#573): seconds standing in a ladder pocket (js/ladder-pockets-data.js: a floor you leave
 * only by a jump and Up onto a ladder whose foot hangs out of reach) before the hint, once a visit.
 */
export const LADDER_POCKET_DWELL_MS = 4000;
let pocketLines = [];
let pocketStreet = null;
let pocketMs = 0;
let pocketCheckAt = 0;
let pocketHinted = false;
/** Tests replace the clock. */
let now = () => Date.now();
/** I390: the last positions and speeds online (js/stuck-report.js trailPush), for a stuck press. */
let stuckTrail = [];
let trailAt = 0;
let stuckApi = null;
/** Tests: what a stuck press is made from (js/stuck-report.js prepareStuckNote deps), or null for the page's own. */
let stuckDeps = null;
let last = '';
let lastLine = '';

function publish(engine) {
  engine.setData?.('slashLast', last);
  engine.setData?.('slashLine', lastLine);
}

/** pc.sendActivity: the activity log, with a toast so the answer shows beside the chat. */
function activity(engine, line) {
  lastLine = line;
  engine.pushActivity?.(line);
  engine.toast?.(line, 3200);
}

/** The remake's state for js/slash-commands.js slashPlan. */
export function slashContext(engine) {
  const home = engine.homeContext?.() || {};
  const tower = towerApi.state?.() || {};
  return {
    who: engine.whoIsHere?.() || ['Ur'],
    home,
    towerBuilt: tower.built === true,
    onTowerFloor: home.inHome === true && home.room === 'interior' && towerApi.currentFloor?.() != null,
    // #865: /apartment's (features/quarter-feature.js apartmentShortcut: the apartment you hold).
    apartment: engine.query?.('apartmentShortcut', engine) != null,
    // /treehouse's (features/treehouse-feature.js treehouseShortcut: the treehouse you hold).
    treehouse: engine.query?.('treehouseShortcut', engine) != null,
    dead: hellFeature.isDead?.() === true,
    busy: engine.acting?.() === true,
    instance: engine.transientInstance?.() === true,
    // #827: Teleport home's own refusal (game.js homeTripBlock), a quest's place here, another player's home.
    homeTrip: engine.homeTripBlock?.() || null,
    quest: engine.questInstanceHere?.() === true,
    homeVisit: readVisitScene(engine.streetTsid) != null,
    freeScene: engine.sceneLeavesFree?.() === true,
    placeHoldLeavesFree: engine.query?.('placeHoldLeavesFree', engine) === true,
    questRoom: engine.query?.('questRoomHere', engine) || null,
    butlerOwned: butlerApi.owned?.() === true,
    stuckWaitMs: Math.max(0, stuckAt + STUCK_COOLDOWN_MS - now()),
    // Lane devlook: on the team, the site's word (js/code-mode.js codeAllowed): /code, else it is unknown.
    team: codeAllowed(engine),
  };
}

/** HTML-safe text for the solo Activity entry. */
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Lines shown only to you, in the chat you typed in (`where`, the drawer's
 * conversation at submit): notes online, else one Activity log entry (solo's
 * drawer is the Activity log, with the chat box under it). Never sent.
 * Answers where they went: the conversation's id, or 'activity'.
 */
export function showLocalLines(engine, lines, where = engine.social?.showing) {
  const social = engine.social;
  if (engine.mode === 'multiplayer' && social) {
    for (const id of [where, 'local']) {
      if (!id || !social.has?.(id)) continue;
      if (lines.every((text) => social.push(id, { note: true, text }))) return id;
    }
  }
  const [head, ...rest] = lines;
  const html = [esc(head), ...rest.map((l) => {
    // The guide's line: its words as a link to the page (the address is for chat, which links it).
    if (l === commandGuideLine()) return `<a href="${esc(COMMAND_HELP_GUIDE.path)}" target="_blank" rel="noopener">${esc(COMMAND_HELP_GUIDE.link)}</a>`;
    const [cmd, ...what] = l.split('  ');
    return what.length ? `<b>${esc(cmd)}</b> ${esc(what.join('  '))}` : esc(l);
  })].join('<br>');
  if (engine.notify?.log) engine.notify.log(lines.join(' '), { kind: 'help', html });
  else for (const l of lines) engine.pushActivity?.(l);
  return 'activity';
}

/**
 * PURE: a street's trap floors, screen space, each with the highest jump it traps at
 * (`trapJump`), or, for a floor that traps only along part of it, `trapRuns` [jump, x1, x2]
 * (js/street-traps-data.js; Wintry Place's floor traps only in the slot right of its ice blocks).
 */
export function trapLinesOn(street, traps) {
  const row = street?.tsid && traps && (traps[street.tsid] || traps[`G${String(street.tsid).slice(1)}`]);
  if (!row || !Array.isArray(street.platforms)) return [];
  return platformsScreen(street).filter((p) => row[p.id] != null).map((p) => (Array.isArray(row[p.id])
    ? { ...p, trapJump: Math.max(...row[p.id].map((r) => r[0])), trapRuns: row[p.id] }
    : { ...p, trapJump: row[p.id] }));
}

/** PURE: standing on a floor, or the part of one, that traps this jump. */
export function onTrapFloor(lines, player, jump = 1) {
  if (!player?.onGround) return false;
  return lines.some((p) => {
    if (jump > p.trapJump + 1e-6) return false;
    if (p.trapRuns && !p.trapRuns.some(([j, x1, x2]) => jump <= j + 1e-6 && player.x >= x1 && player.x <= x2)) return false;
    const y = platformYAt(p, player.x);
    return y != null && Math.abs(y - player.y) <= 8;
  });
}

/**
 * The trap floors' list, loaded the first time it's asked for (70 KB, no use once the hint has
 * shown). A failed load costs only the hint.
 */
let trapData = null;
function loadTraps() {
  trapData ||= import('../street-traps-data.js?v=837015a2').then((m) => m.STREET_TRAPS).catch(() => null);
  return trapData;
}

/** One hint, once a character, after a while on a floor you can't jump off and only when /stuck would move you. */
function stuckHintTick(engine) {
  const t = now();
  const gap = trapCheckAt ? Math.min(TRAP_CHECK_MS * 4, t - trapCheckAt) : 0;
  if (trapCheckAt && gap < TRAP_CHECK_MS) return;
  trapCheckAt = t;
  if (!engine.started || engine.busy?.()) return;
  if (!onTrapFloor(trapLines, engine.player, engine.movementBuff?.()?.jump ?? 1)) return;
  trapMs += gap;
  if (trapMs < STUCK_HINT_DWELL_MS) return;
  if (slashPlan('/stuck', slashContext(engine))?.stuck !== 'arrival') return;
  stuckHinted = true;
  trapLines = [];
  lastLine = STUCK_TEXT.hint;
  engine.pushActivity?.(STUCK_TEXT.hint);
  engine.toast?.(STUCK_TEXT.hint, 8000);
  last = '/stuck:hint';
  publish(engine);
  engine.save?.();
}

/** The ladder pockets' list, loaded the first time a street is entered. A failed load costs only the hint. */
let pocketData = null;
function loadPockets() {
  pocketData ||= import('../ladder-pockets-data.js?v=eb8f9176').then((m) => m.LADDER_POCKETS).catch(() => null);
  return pocketData;
}

/** PURE: the ladder pocket hint's words, for the keys or a phone's stick and Jump button. */
export function ladderPocketText(touch = hasTouchControls()) {
  return touch ? STUCK_TEXT.ladderJumpTouch : STUCK_TEXT.ladderJump;
}

/** G1086: how out of a ladder pocket, once a visit, after a few seconds standing in it. */
function pocketHintTick(engine) {
  const t = now();
  const gap = pocketCheckAt ? Math.min(TRAP_CHECK_MS * 4, t - pocketCheckAt) : 0;
  if (pocketCheckAt && gap < TRAP_CHECK_MS) return;
  pocketCheckAt = t;
  if (!engine.started || engine.busy?.()) return;
  // Time on its floor adds up over the visit, so jumping at the ladder doesn't start it again.
  if (!onTrapFloor(pocketLines, engine.player, engine.movementBuff?.()?.jump ?? 1)) return;
  pocketMs += gap;
  if (pocketMs < LADDER_POCKET_DWELL_MS) return;
  pocketHinted = true;
  pocketLines = [];
  const line = ladderPocketText();
  lastLine = line;
  engine.pushActivity?.(line);
  engine.toast?.(line, 8000);
  last = 'ladder-pocket:hint';
  publish(engine);
}

/**
 * I390: online, what a stuck press sends (js/stuck-report.js), made before the move: a report's context, the
 * picture without other players or chat, the street's physics, the trail; posted through the Reports API.
 */
function stuckNote(engine, plan) {
  if (engine?.mode !== 'multiplayer') return null;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const deps = stuckDeps || {
    context: () => reportContext(engine, [], globalThis),
    capture: () => (typeof document === 'undefined' ? null : capturePicture(engine, document, STUCK_PICTURE)),
    physics: () => ({ gravity: locationEventsApi.gravity?.() ?? 1, names: locationEventsApi.physicsNames?.() || [] }),
    post: (body) => {
      stuckApi ||= createReportsApi({ baseUri: globalThis.document?.baseURI, nonce: boot.nonce || '' });
      return stuckApi.stuck(body);
    },
    storage: globalThis.localStorage,
    playerId: boot.player?.id,
  };
  try {
    return prepareStuckNote(engine, plan, { ...deps, trail: stuckTrail, now: now() });
  } catch {
    return null;
  }
}

/** The move's line, or I390's one line once the site kept the press. */
async function movedLine(note, line) {
  return note && (await note.send()) ? STUCK_TEXT.noted : line;
}

/** /stuck's move: the street's arrival, or the door at home. */
async function stuck(engine, plan) {
  let result;
  // I390: taken here, before the move, so the picture and the place are where the player got stuck.
  const note = stuckNote(engine, plan.stuck);
  // A street whose pictures all failed (a browser out of memory) asks for them again, here and in every room.
  retryFailedImages();
  if (plan.stuck === 'quest-room') {
    // Out of the quest room as its Leave does (quest-instances-feature questRoomLeave); no cooldown.
    const room = engine.query?.('questRoomHere', engine);
    result = await engine.query?.('questRoomLeave', engine, { transition: engine.param?.('questfx') !== '0' });
    if (!result) {
      last = '/stuck:failed:quest-room';
      publish(engine);
      return;
    }
    // G1139: a place with its own words for it (subway-feature: a train car with no ride).
    activity(engine, await movedLine(note, room?.stuckLine || (room?.puzzle ? STUCK_TEXT.donePuzzle : room?.solved ? STUCK_TEXT.doneQuestRoomSolved : STUCK_TEXT.doneQuestRoom)));
    last = '/stuck:quest-room';
    publish(engine);
    return;
  }
  if (plan.stuck === 'tower-door') result = await towerApi.goToFloor(engine, towerApi.currentFloor?.() ?? 0, 'door');
  else if (plan.stuck === 'home-door') {
    engine.standPlayer?.('travel');
    result = await engine.refreshHomeScene?.({ arrive: 'door', spawnX: undefined });
  }
  else result = engine.stuckReturn?.();
  if (result === false || result?.ok === false || result == null) {
    last = `/stuck:failed:${result?.reason || 'blocked'}`;
    publish(engine);
    return;
  }
  // Put back on the street's arrival with its event physics dropped (a gut tube's reversed
  // gravity, a launch's jetpack) and its launch pads re-armed: reports #194, #198.
  if (plan.stuck === 'arrival') locationEventsApi.stuck(engine);
  stuckAt = now();
  activity(engine, await movedLine(note, plan.stuck === 'arrival' ? STUCK_TEXT.done : STUCK_TEXT.doneHome));
  last = `/stuck:${plan.stuck === 'arrival' ? result.from || 'arrival' : plan.stuck}`;
  engine.save?.();
  publish(engine);
}

async function runStep(engine, step, { towerFloor = 0 } = {}) {
  if (step === 'tower') return towerApi.goToFloor(engine, towerFloor, towerFloor > 0 ? 'elevator' : 'door');
  if (step === 'teleport-tower') return towerApi.teleportToFloor(engine, towerFloor, towerFloor > 0 ? 'elevator' : 'door');
  if (step === 'house-from-tower') {
    towerApi.clearFloor();
    return engine.refreshHomeScene?.({ arrive: 'door', inPlace: false });
  }
  if (step === 'teleport-inside') towerApi.clearFloor();
  return engine.homeTravel?.(step);
}

/** Runs a plan's steps in order; true when you got there (`opts.towerFloor`: the Tower floor to land on, else its door). */
async function travel(engine, plan, opts = {}) {
  for (const step of plan.travel) {
    const result = await runStep(engine, step, opts);
    // teleportHome answers { ok:false } when it opened the Home panel or an instance blocked it.
    if (result === false || result?.ok === false) {
      last = `${plan.command}:${step}:${result?.reason || 'blocked'}`;
      publish(engine);
      return false;
    }
  }
  last = `${plan.command}:${plan.travel.join('+')}`;
  engine.save?.();
  publish(engine);
  return true;
}

/** bag_butler.js sendIM: a 500 to 1000 ms delay "for realism", then the line. */
function butlerIm(engine, rand = Math.random) {
  const lines = BUTLER_STRINGS.normalClickResponseList;
  const line = lines[Math.floor(rand() * lines.length) % lines.length];
  const name = butlerApi.label?.() || 'Butler';
  setTimeout(() => {
    activity(engine, `${name}: ${line}`);
    publish(engine);
  }, 500 + Math.floor(rand() * 500));
}

/** What /tp needs from the page (tests replace it). */
let tpDeps = () => {
  const baseUri = globalThis.document?.baseURI || globalThis.location?.href || '';
  return {
    fetch: globalThis.fetch?.bind(globalThis),
    baseUri,
    nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '',
    nonceUrl: baseUri ? minnUrls(baseUri).nonce : '',
    streets: STREET_INDEX.streets,
    flush: () => saveStore.flush?.(),
  };
};

/** /tp <...>: multiplayer administrators only (js/admin-teleport.js). */
function teleportCommand(engine, text, args) {
  if (engine.mode !== 'multiplayer') {
    activity(engine, TP_TEXT.solo);
    last = '/tp:solo';
    publish(engine);
    return;
  }
  last = '/tp:asking';
  publish(engine);
  const deps = tpDeps();
  return runTeleportCommand(args, {
    ...deps,
    engine,
    say: (line) => { if (line) activity(engine, line); },
    unknown: () => activity(engine, unknownLine(text)),
  }).then((outcome) => {
    last = `/tp:${outcome}`;
    publish(engine);
    return outcome;
  });
}

/** /fireworks [all]: multiplayer administrators only (js/admin-fireworks.js). */
function fireworksCommand(engine, text, args) {
  if (engine.mode !== 'multiplayer') {
    activity(engine, FIREWORKS_TEXT.solo);
    last = '/fireworks:solo';
    publish(engine);
    return;
  }
  last = '/fireworks:asking';
  publish(engine);
  const deps = tpDeps();
  return runFireworksCommand(args, {
    ...deps,
    engine,
    say: (line) => { if (line) activity(engine, line); },
    unknown: () => activity(engine, unknownLine(text)),
  }).then((outcome) => {
    last = `/fireworks:${outcome}`;
    publish(engine);
    return outcome;
  });
}

/**
 * G792: the Menu's "I'm stuck" row (js/slash-commands.js STUCK_MENU). It clicks like the Menu's
 * other rows: the Menu closes (it holds the avatar while open), then /stuck runs as if typed, so
 * its cooldown, its quest-room exit and its refusals all stay as they are. Made once #more-list
 * is there (the bar can come after the feature); js/ui/topbar.js MENU_ROWS places it in World.
 */
export function placeStuckRow(engine, doc = globalThis.document) {
  if (!doc?.getElementById || doc.getElementById(STUCK_MENU.id)) return false;
  const list = doc.getElementById('more-list');
  if (!list) return false;
  const row = doc.createElement('button');
  row.type = 'button';
  row.id = STUCK_MENU.id;
  row.className = 'chrome-btn';
  row.textContent = STUCK_MENU.label;
  row.title = STUCK_MENU.tip;
  row.addEventListener('click', () => {
    const more = doc.getElementById('more-btn');
    if (more && !list.hidden) more.click();
    setTimeout(() => runStuckFromMenu(engine), 0);
  });
  list.append(row);
  return true;
}

/** The row's click, after the Menu closed: /stuck, as typed. */
export function runStuckFromMenu(engine) {
  if (!engine?.started) return false;
  runSlashCommand(engine, '/stuck');
  engine.setData?.('stuckMenu', last);
  return true;
}

/**
 * #722 (ours, Austin 2026-11-26): the Map's home card (game.js renderHomeMapCallout) has House and
 * Tower buttons beside its Home button. Glitch's map had no home buttons, only these commands, so
 * a button runs its command here, with the command's own checks and travel. House once you have a
 * home street; Tower once the Tower is built, the check /tower makes (slashContext towerBuilt).
 * #918: Home (/home) too, as Glitch's /home took you to the home street and /house inside
 * (main.js 1873-1882); the tips are the command list's own lines (js/slash-commands.js COMMAND_HELP).
 */
export const MAP_HOME_SHORTCUTS = Object.freeze([
  Object.freeze({ command: '/home', label: 'Home', tip: 'Go to your home street' }),
  Object.freeze({ command: '/house', label: 'House', tip: 'Go inside your house' }),
  Object.freeze({ command: '/tower', label: 'Tower', tip: 'Go to your tower' }),
]);

/**
 * The home card's buttons for now. None before a home street (the card's own button is then "Get
 * your home street"). #918: never the place you are in, as the apartment button (#865): no House in
 * the house (/house is silent there), no Home on the home street. Home only inside your home (the
 * house, a Tower floor): away or in your apartment the card's own button is already Teleport home,
 * which is what /home does there. Tower once it is built (on a Tower floor it takes you to the
 * Tower's door, as /tower does).
 */
export function mapHomeShortcuts(engine) {
  const ctx = slashContext(engine);
  const owned = ctx.home.owned === true;
  const place = owned && ctx.home.inHome === true ? ctx.home.place || (ctx.onTowerFloor ? 'tower' : ctx.home.room === 'interior' ? 'house' : 'street') : null;
  const list = MAP_HOME_SHORTCUTS.filter((s) => {
    if (s.command === '/tower') return ctx.towerBuilt;
    if (!owned) return false;
    if (s.command === '/house') return place !== 'house';
    return place === 'house' || place === 'tower';
  });
  const hall = mapHallShortcut(engine);
  return hall ? [...list, hall] : list;
}

/** I403: the Hall button's words. */
export const MAP_HALL_TEXT = Object.freeze({
  label: 'Hall',
  pickTip: 'Go to one of your group halls',
  pick: 'Which hall?',
});

/** I403: your groups' halls but the one you are in, as the Home window lists them ({ job, name, sub, here, tip }). */
function hallsToGo(engine) {
  const list = engine?.query?.('hallPlaces', engine);
  return (Array.isArray(list) ? list : []).filter((h) => h?.job && !h.here);
}

/**
 * I403 (ours; Glitch's group hall ferry never left its test settings, config_dev.js 129-160): a Hall
 * button after them, while one of your groups has a hall you are not in. One hall: straight there.
 * Several (Austin 2026-12-24): a small window to pick from, each by its group and its street.
 */
export function mapHallShortcut(engine) {
  const halls = hallsToGo(engine);
  if (!halls.length) return null;
  return { command: '/hall', label: MAP_HALL_TEXT.label, tip: halls.length === 1 ? halls[0].tip : MAP_HALL_TEXT.pickTip };
}

/** The Hall button's click: the trip's checks and words are the hall's own (group-hall-social-feature.js hallPlaceGo). */
export function goMapHall(engine, { pick = openPickDialog } = {}) {
  const halls = hallsToGo(engine);
  const go = (job) => {
    const went = engine.query?.('hallPlaceGo', job, engine);
    last = `/hall:${went ? 'travelling' : 'refused'}`;
    publish(engine);
    return went;
  };
  if (!halls.length) return null;
  if (halls.length === 1) return go(halls[0].job);
  pick({
    title: MAP_HALL_TEXT.pick,
    // The window's title says these are halls: the group's own name is enough, and has room.
    items: halls.map((h) => ({ cls: h.job, label: String(h.name).replace(/['’]s Group Hall$/, ''), note: h.sub, count: h.sub, icon: HALL_HUT_ART.card })),
    onPick: go,
    searchable: false,
  });
  last = '/hall:pick';
  publish(engine);
  return true;
}

/**
 * Answer one slash line; null when this feature does not know it. `typed` false (a Map button)
 * leaves has_used_house_command / has_used_tower_command alone: the Butler's hints teach typing them.
 */
export function runSlashCommand(engine, text, { typed = true } = {}) {
  if (isCommandHelp(text)) {
    const where = showLocalLines(engine, commandHelpLines());
    lastLine = COMMAND_HELP_INTRO;
    last = `/help:${where}`;
    publish(engine);
    return true;
  }
  const tp = parseTp(text);
  if (tp !== null) {
    teleportCommand(engine, text, tp);
    return true;
  }
  const fw = parseFireworks(text);
  if (fw !== null) {
    fireworksCommand(engine, text, fw);
    return true;
  }
  const plan = slashPlan(text, slashContext(engine));
  if (!plan) return null;
  if (typed && plan.command === '/house') used.house = true;
  if (typed && plan.command === '/tower') used.tower = true;
  if (plan.say) {
    activity(engine, plan.say);
    last = `${plan.command}:say`;
  } else if (plan.stuck) {
    last = '/stuck:moving';
    stuck(engine, plan);
  } else if (plan.travel) {
    last = `${plan.command}:travelling`;
    travel(engine, plan);
  } else if (plan.apartment) {
    // #865: the apartment shortcut's own trip (its checks, its words).
    const went = engine.query?.('apartmentShortcutGo', engine);
    last = `${plan.command}:${went === true ? 'travelling' : went === false ? 'refused' : 'none'}`;
  } else if (plan.treehouse) {
    // The treehouse shortcut's own trip (treehouse-feature treehouseShortcutGo: its checks, its words).
    const went = engine.query?.('treehouseShortcutGo', engine);
    last = `${plan.command}:${went === true ? 'travelling' : went === false ? 'refused' : 'none'}`;
  } else if (plan.hall) {
    // Lane hallsocial1203: to your group's hall (its checks, its picker, its words).
    const went = engine.query?.('hallGo', engine);
    last = `${plan.command}:${went === true ? 'travelling' : went === false ? 'refused' : 'none'}`;
  } else if (plan.seat) {
    // Ours: /sit, /lie, /nap, /stand (features/seats-feature.js seatCommand: its checks, its words).
    const out = engine.query?.('seatCommand', plan.seat, engine);
    if (out?.line) activity(engine, out.line);
    last = `${plan.command}:${out ? (out.ok ? out.how : 'refused') : 'none'}`;
  } else if (plan.afk) {
    // Ours: /afk toggles Doze/AFK (same as hotkey 4 and the Local tab Away button).
    engine.toggleAfk?.();
    last = `${plan.command}:${engine.playerAfk ? 'on' : 'off'}`;
  } else if (plan.stopLead) {
    const out = engine.query?.('followStopLeading', engine);
    if (out?.line) activity(engine, out.line);
    last = `${plan.command}:${out?.ok ? 'ok' : 'none'}`;
  } else if (plan.code) {
    // Lane devlook: /code, the team's laptop sit (features/code-mode-feature.js codeCommand: its checks, its words).
    const out = engine.query?.('codeCommand', engine);
    if (out?.line) activity(engine, out.line);
    last = `${plan.command}:${out ? (out.ok ? out.how : 'refused') : 'none'}`;
  } else if (plan.clothing) {
    // Saved clothing sets (features/clothing-sets-feature.js clothingCommand): /clothing and /outfit.
    const out = engine.query?.('clothingCommand', text, engine);
    if (out?.lines) {
      showLocalLines(engine, out.lines);
      lastLine = out.lines[0] || '';
    } else if (out?.line) {
      activity(engine, out.line);
    }
    last = `${plan.command}:${out ? (out.ok ? out.how : (out.how || 'refused')) : 'none'}`;
  } else if (plan.butler) {
    last = `${plan.command}:butler`;
    const rest = String(text || '').trim().replace(/^\/butler\b\s*/i, '');
    if (!engine.query?.('butlerImCommand', rest, engine)) butlerIm(engine);
  } else {
    last = `${plan.command}:silent`;
  }
  publish(engine);
  return true;
}

/**
 * A message ending with a listed command ("how do I /leave"): it goes out as typed (every
 * chat's own submit handler), then a local hint shows in the same chat. Capture on the
 * document, before the drawer and the chats read or clear the box.
 */
let engineRef = null;
let hintBound = false;
const CHAT_INPUT = 'local-chat-input';
/** The hint waits this long, so it lands after your own line (a channel's comes back from the server). */
export const HINT_DELAY_MS = 500;
function onChatSubmit(e) {
  const engine = engineRef;
  if (!engine?.started || e?.target?.id !== 'local-chat-form') return;
  const box = globalThis.document?.getElementById(CHAT_INPUT);
  // G563: "d/home" is /home (the walking key's letter came first), before every chat reads the box.
  const stray = strayLetterCommand(box?.value);
  if (stray) {
    box.value = stray;
    last = `stray-letter:${stray}`;
    publish(engine);
    return;
  }
  const slip = slipCommand(box?.value);
  if (slip?.run) {
    box.value = slip.run;
    last = `slip:${slip.run}`;
    publish(engine);
    return;
  }
  const where = engine.social?.showing;
  if (slip?.hint) {
    // Not said and not run: the words stay in the box, to be put right.
    e.preventDefault?.();
    e.stopImmediatePropagation?.();
    showLocalLines(engine, [commandHint(slip.hint)], where);
    last = `slip-hint:${slip.hint}`;
    lastLine = commandHint(slip.hint);
    publish(engine);
    return;
  }
  const cmd = misplacedCommand(box?.value);
  if (!cmd) return;
  setTimeout(() => {
    showLocalLines(engine, [commandHint(cmd)], where);
    last = `hint:${cmd}`;
    lastLine = commandHint(cmd);
    publish(engine);
  }, HINT_DELAY_MS);
}

export const slashCommandsFeature = {
  id: SLASH_COMMANDS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    placeStuckRow(engine);
    if (!hintBound && typeof document !== 'undefined') {
      document.addEventListener('submit', onChatSubmit, true);
      hintBound = true;
    }
  },

  /** Tests: the hint's submit handler. */
  _onChatSubmit: (e) => onChatSubmit(e),

  onStreetEnter(street) {
    stuckTrail = [];
    trailAt = 0;
    trapLines = [];
    trapMs = 0;
    trapCheckAt = 0;
    pocketLines = [];
    pocketMs = 0;
    pocketCheckAt = 0;
    pocketHinted = false;
    placeStuckRow(engineRef);
    if (!street?.tsid) return undefined;
    pocketStreet = street;
    const pockets = loadPockets().then((rows) => {
      if (pocketStreet === street && !pocketHinted) pocketLines = trapLinesOn(street, rows);
    });
    if (stuckHinted) return pockets;
    trapStreet = street;
    return Promise.all([pockets, loadTraps().then((traps) => {
      if (trapStreet === street && !stuckHinted) trapLines = trapLinesOn(street, traps);
    })]);
  },

  onStreetClear() {
    trapStreet = null;
    trapLines = [];
    trapMs = 0;
    trapCheckAt = 0;
    pocketStreet = null;
    pocketLines = [];
    pocketMs = 0;
    pocketCheckAt = 0;
  },

  onTick(_dtMs, _now, engine) {
    // I390: the trail a stuck press carries, online only (solo sends nothing).
    if (engine?.mode === 'multiplayer' && engine.started) {
      const t = now();
      if (t - trailAt >= STUCK_REPORT.trailEveryMs) {
        trailAt = t;
        trailPush(stuckTrail, engine.player, t);
      }
    }
    if (pocketLines.length && !pocketHinted) pocketHintTick(engine);
    if (trapLines.length && !stuckHinted) stuckHintTick(engine);
  },

  /** game.js local chat: main.js doChatCommand, the commands a player can use. */
  chatCommand(text, engine) {
    return runSlashCommand(engine, text);
  },

  /** #722 game.js renderHomeMapCallout: the home card's Home, House and Tower buttons (I403: and Hall). */
  mapHomeShortcuts(engine) {
    return mapHomeShortcuts(engine);
  },

  /** #722: one of those buttons, run as its command; null for anything else. */
  mapHomeShortcut(command, engine) {
    if (command === '/hall') return goMapHall(engine);
    if (!MAP_HOME_SHORTCUTS.some((s) => s.command === command)) return null;
    return runSlashCommand(engine, command, { typed: false });
  },

  /** I345 (the Finder): why no trip home can start now (dead, or at work on something), in the slash commands' words, or ''. */
  homeTripRefusal(engine) {
    const ctx = slashContext(engine);
    return ctx.dead ? SLASH_TEXT.dead : ctx.busy ? SLASH_TEXT.busy : '';
  },

  /**
   * I345 (the Finder): the trip /house or /tower makes, with its own checks and refusals, as a promise: true
   * once you are there. `towerFloor`: which Tower floor to land on.
   */
  async homeTripRun(command, opts, engine) {
    if (command !== '/house' && command !== '/tower') return false;
    const plan = slashPlan(command, slashContext(engine));
    if (plan?.say) activity(engine, plan.say);
    if (plan?.silent) return true;
    return plan?.travel ? travel(engine, plan, opts) : false;
  },

  /** game.js local chat, after every feature passed: main.js:1931. */
  unknownChatCommand(text, engine) {
    const line = unknownLine(text);
    activity(engine, line);
    last = 'unknown';
    publish(engine);
    return true;
  },

  save() {
    return { version: 1, usedHouse: used.house, usedTower: used.tower, ...(stuckAt ? { stuckAt } : {}), ...(stuckHinted ? { stuckHinted: true } : {}) };
  },

  restore(slice) {
    used = { house: slice?.usedHouse === true, tower: slice?.usedTower === true };
    const at = Math.floor(Number(slice?.stuckAt));
    stuckAt = Number.isFinite(at) && at > 0 ? Math.min(at, now()) : 0;
    stuckHinted = slice?.stuckHinted === true;
  },

  /** butler_hints.js:382, :392: has the player used /house or /tower yet. */
  usedCommand(name) {
    return name === 'house' ? used.house : name === 'tower' ? used.tower : false;
  },

  /** Tests: the clock /stuck's cooldown reads. */
  _setClock(fn) {
    now = typeof fn === 'function' ? fn : () => Date.now();
  },

  /** Tests: what /tp reaches instead of the page (fetch, baseUri, nonce, nonceUrl, streets, flush). */
  _setTeleportDeps(fn) {
    tpDeps = fn;
  },

  /** Tests (I390): what a stuck press is made from and posted through, or null for the page's own. */
  _setStuckDeps(deps) {
    stuckDeps = deps || null;
  },

  /** Tests. */
  _state() {
    return { used: { ...used }, last, lastLine, stuckAt, stuckHinted, trapMs, stuckTrail: stuckTrail.map((s) => ({ ...s })) };
  },
  _reset() {
    used = { house: false, tower: false };
    stuckTrail = [];
    trailAt = 0;
    stuckDeps = null;
    stuckAt = 0;
    stuckHinted = false;
    trapLines = [];
    trapMs = 0;
    trapCheckAt = 0;
    pocketStreet = null;
    pocketLines = [];
    pocketMs = 0;
    pocketCheckAt = 0;
    pocketHinted = false;
    last = '';
    lastLine = '';
  },
};
