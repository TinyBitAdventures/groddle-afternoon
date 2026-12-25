/**
 * Light the Glitchmas Tree (G1375): the town tree on Groddle Forest Junction during Glitchmas. The
 * rules are js/glitchmas-tree.js (ours; inventions register glitchmas-tree-*); this module puts the
 * project in the world.
 *
 *  - The project runs through street-jobs-feature's projectApi (kind 'season'): the same panel,
 *    contributions, work units, shares, top contributors and badges as every street project. Online
 *    the realtime server owns it (glitchmas_tree.go: spawned at the opening, the amounts scaled once
 *    from yesterday's players, cleared after January 3); solo the save does, at the solo size.
 *  - The tree is drawn at its fixed point for everyone on the street, from the project as it stands
 *    (treeStage): the empty site and its board, the bare pine in its stand, the trimmed pine
 *    (ornaments and tinsel), then a bulb for every Bulb given, and the star on the 66th. The bulbs
 *    glow from Dametime dusk to dawn (the street's own daylight phase, ?timedemo= included) and for
 *    one game hour after the lighting; by day they show their off art. Lit, from dusk to dawn, the
 *    street around it darkens a little and a warm pool of light lies under it (treeNight).
 *  - The camera (treeLook, engine.setCameraLook): the full-size pine is taller than the view leaves
 *    over the feet, so near it the camera looks up as far as keeps the avatar over the pack row, and at
 *    the lighting (and a Look at the tree) frames the star whatever the feet.
 *  - The lit moment: fireworks over the street, a moment card, and (solo) Global's line in the log.
 *    Out of season the tree is packed away (solo: the save's row dropped).
 *
 *  - Slice 2: the top 11 helpers' ornaments (pack 1's A, by rank) hang on the trimmed tree and its Look
 *    names them; Admire on the lit tree (+11 mood once a game day); every helper's keepsake, the felt
 *    Glitchmas Tree (js/glitchmas-keepsake.js), once a season: online the server owes it
 *    (project_keepsake, acked once saved), solo at the lighting or the season's end; the lit tree's
 *    helpers count the Tree Lighter badge (TREE_BADGE_COUNTER). The Calendar's Glitchmas line
 *    (query glitchmasTreeLine), a pin on the Map's Junction (query mapEventPin) and a Map card.
 *
 * QA: ?qa=glitchmas opens a small panel to force the season and pick the day, jump to each stage,
 * add other players' contributions (a Bulb at a time, a phase at a time, the phase delay skipped),
 * switch day, dusk and night and the art set, and pack it away. Online the server owns the tree: the
 * panel's gifts, fills, skips and resets go to it as project_tree_dev, which only a server run with
 * GRODDLE_PROJECTS_DEV=1 takes (the day buttons move the page's calendar only; the server's is its own). ?glitchmastree=site|pine|trimmed|lit stands the tree at a stage for shots (solo).
 * window.groddleTree: state(), stage(i: QA_STAGES index 0-5), give(rid, n), fill(), skip(), date('YYYY-MM-DD'), art(set), time(phase).
 * Canvas data: xmasTree (off|site|pine|trimmed|lit), xmasBulbs, xmasLights (on|off), xmasJob, xmasArt.
 */

import { activeSeasons, parseSeasonDate, seasonYearKey } from '../seasons.js?v=f56d18d5';
import { addItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { getGameDayKey } from '../game-day.js?v=fe327301';
import { saveStore, savedThrough } from '../save-store.js?v=7701f9f1';
import { KEEPSAKE_ITEM, STRING_CLASS, STRING_ITEM } from '../glitchmas-keepsake.js?v=d540a171';
import { landingY, nearestSurfaceY } from '../walk-surface.js?v=a5f17b4c';
import { yCamOffsetAnchor } from '../movement.js?v=9e4bf130';
import { anchorBottomCentre } from '../sprite-feet.js?v=8ed95d2e';
import { textureFromUrl } from '../textures.js?v=68c7cf1a';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { exposeQA, qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { projectApi } from './street-jobs-feature.js?v=79124e4c';
import { fireworksUnder, viewport } from './spirit-loneliness-feature.js?v=e459fab2';
import {
  ART_FIT_W,
  BULBS,
  BULB_REQ,
  BULB_SPOTS,
  DRAWN,
  ORNAMENT_SPOTS,
  PINE,
  QA_DAYS,
  SOLO_SCALE,
  STAR_AT,
  STAR_BOX,
  SWAGS,
  SWAG_BULBS,
  SWAG_START,
  TINSEL,
  TINSEL_ART_OF,
  TINSEL_ART_W,
  TREE_AT,
  TREE_ART,
  TREE_CLASSES,
  TREE_GLOBAL,
  TREE_PHASES,
  TREE_SEASON,
  TREE_STREET,
  TREE_TEXT,
  bulbColour,
  bulbsLit,
  lightsOn,
  starTopHeight,
  swagPoint,
  treeArt,
  treeJob,
  treeJobId,
  treeLift,
  treeLook,
  treeNear,
  treeNight,
  treeNotices,
  treeStage,
  ADMIRE_MOOD,
  HUNG_ORNAMENTS,
  LIGHTER_ART,
  LIGHTER_SPOTS,
  LIGHTER_W,
  TREE_BADGE_COUNTER,
  TREE_KEEPSAKE,
  admireDue,
  keepsakeDue,
  lighterOrnament,
  hungFor,
  normalizeHung,
  normalizeLighters,
  treeLookText,
  treeYear,
} from '../glitchmas-tree.js?v=5c208abd';

export const GLITCHMAS_TREE_ID = 'glitchmas-tree';
const STAGE_NAMES = ['site', 'pine', 'trimmed', 'lit'];
const ORNAMENT_ART = 'assets/sprites/made/glitchmas/ornament_xmas@3x.webp';
const BOARD_ART = 'assets/sprites/street-jobs/sign_stake.webp';
const DECO = (n) => `assets/decos/groddle/${n}.webp`;
// The pine by its library name: js/deco-hires.js routes it to its 3x file on a dense screen (Retina), so the full-size pine stays sharp.
const PINE_URL = (n) => `assets/decos/groddle/${n}.png`;
/** How long the camera holds the star in frame after the lighting, and after a Look at the tree (ms). */
const MOMENT_MS = 9000;
const LOOK_MS = 5000;

let engineRef = null;
let season = { on: false, key: '' };
let seasonAt = 0;
let jobId = ''; // the season's project ('xmas-tree-2026'), '' out of season
let registered = ''; // the id registered with projectApi
let scale = SOLO_SCALE; // solo's size; online the server's
let view = null;
let sig = '';
let litAt = 0; // when the tree was lit (ms): the switch-on hour
let told = {}; // the notices shown: { spawn, stood, trimmed, lit } -> season key
let qaDate = null;
let artSet = TREE_ART; // the QA panel may show the other set; the game ships TREE_ART
let panel = null;
let client = null;
let offs = [];
let serverScale = null; // online: the server's word on the amounts
let serverJob = ''; // online: this season's tree as the server holds it ('xmas-tree-2026'), '' when it holds none
let resynced = '';
let lookUntil = 0; // the camera frames the star until then (the lighting, a Look)
let lookSet = null; // the camera look this feature last set ({ x, y }), null when none
let feetBase = NaN; // how far under the view's top the camera keeps the feet (world px), as last used
// Slice 2.
let lighters = []; // the top helpers ({ id, name, cost }; online the server's row, solo you once you helped)
let helpers = 0; // how many helped (online the server's count)
let kept = {}; // the seasons whose keepsake you have: { '2026': true }
let admiredDay = ''; // the game day you last admired the lit tree
let keepsakeApplying = new Set();
let lastKeepsake = '';
let hung = []; // slice 3: the helpers' own ornaments ({ id, name, v, spot }; online the server's row)
let hungAll = 0; // how many have hung one (online the server's count; more than are drawn past HUNG_MAX)
let qaHung = false;
let tag = null; // the name shown over the ornament under the pointer: { text: PIXI.Text, sp, until }

const multiplayer = (engine) => engine?.mode === 'multiplayer';
const nowForCalendar = (engine) => qaDate ?? parseSeasonDate(engine?.param?.('seasondate')) ?? Date.now();
const onTreeStreet = (engine) => String(engine?.streetTsid || '').replace(/^L/, 'G') === TREE_STREET;
// ?qa=glitchmas solo; online the page drops its query (play/online/index.html), so #qa=glitchmas there.
const qaWanted = (engine) => String(engine?.param?.('qa') || '').split(',').includes('glitchmas')
  || /(^#|[#&,])qa=([^&]*,)?glitchmas\b/.test(String(globalThis.location?.hash || ''));
const SERVER_TREE = /^xmas-tree-(\d{4})$/;

/* -------------------------------------------------------------- season */

function refreshSeason(engine, force = false) {
  const now = Date.now();
  if (!force && now - seasonAt < 2000) return false;
  seasonAt = now;
  if (multiplayer(engine)) {
    // Online the server's word decides (glitchmas_tree.go: its calendar, -season-date on a review server):
    // the tree is out while the server holds this season's project.
    const y = SERVER_TREE.exec(serverJob)?.[1];
    const key = y ? `${TREE_SEASON}:${y}` : '';
    const changed = Boolean(key) !== season.on || key !== season.key;
    season = { on: Boolean(key), key };
    jobId = key ? serverJob : '';
    return changed;
  }
  const at = nowForCalendar(engine);
  const ids = activeSeasons(at, { override: engine.param?.('season') || '' }).ids;
  const on = ids.includes(TREE_SEASON);
  const key = on ? seasonYearKey(TREE_SEASON, at) : '';
  const changed = on !== season.on || key !== season.key;
  season = { on, key };
  jobId = on ? treeJobId(key) : '';
  return changed;
}

/** Registers the season's project with street-jobs (its amounts: solo's, or the server's scale online). */
function ensureJob(engine) {
  const want = jobId;
  if (registered && registered !== want) {
    // Solo, a tree never lit still thanks its helper (Austin's pick 7): the keepsake at the season's end.
    if (!multiplayer(engine) && soloHelped() && treeStage(projectApi.status(registered)) < 3) grantKeepsake(engine, { year: treeYear(registered), lit: false });
    // Another year's or the season is over: solo packs its tree away (the row too); online the server does.
    projectApi.unregister(registered, { dropRow: !multiplayer(engine) });
    if (!multiplayer(engine) && registered && engine.started) say(engine, TREE_TEXT.packed);
    registered = '';
    litAt = 0;
  }
  if (!want || registered === want) return Boolean(registered);
  if (!projectApi.catalog()) {
    projectApi.ready?.()?.then?.(() => ensureJob(engine));
    return false;
  }
  const s = multiplayer(engine) ? serverScale ?? 1 : SOLO_SCALE;
  if (!projectApi.register(want, treeJob(s), hooks(engine))) return false;
  registered = want;
  scale = s;
  // Online: the row the server sent before the job was known is asked for again.
  if (multiplayer(engine) && resynced !== want) {
    resynced = want;
    liveClient(engine)?.send?.('project_sync', {});
  }
  return true;
}

function hooks(engine) {
  return {
    kicker: TREE_TEXT.kicker,
    kindLabel: TREE_TEXT.kindLabel,
    place: TREE_TEXT.place,
    iconUrl: treeArt(artSet).star(true),
    target: () => view?.board || view?.look || null,
    onDone: (eng) => {
      lit(eng || engine, true);
      return TREE_TEXT.completion;
    },
  };
}

/* -------------------------------------------------------------- online */

function liveClient(engine) {
  return multiplayer(engine) ? engine.query?.('realtimeClient') || null : null;
}

function watch(engine) {
  const c = liveClient(engine);
  if (c === client) return;
  for (const off of offs) off?.();
  offs = [];
  client = c;
  if (!c?.on) return;
  // The server's row carries the season's scale (glitchmas_tree.go): the amounts follow it.
  const seen = (id) => {
    if (!SERVER_TREE.test(id) || id === serverJob) return;
    serverJob = id;
    if (refreshSeason(engine, true)) {
      ensureJob(engine);
      if (engine.street) spawnTree(engine);
    }
  };
  const take = (id, row) => {
    if (row) seen(id);
    if (row && id === jobId && Array.isArray(row.lighters)) {
      lighters = normalizeLighters(row.lighters);
      helpers = Math.max(0, Math.floor(Number(row.helpers) || 0));
      hung = normalizeHung(row.hung);
      hungAll = Math.max(hung.length, Math.floor(Number(row.hungAll) || 0));
      sig = '';
    }
    if (!row || id !== jobId || !Number.isFinite(Number(row.scale))) return;
    const s = Number(row.scale);
    if (s === serverScale) return;
    serverScale = s;
    if (registered === id && s !== scale) {
      projectApi.unregister(id);
      registered = '';
      resynced = '';
      ensureJob(engine);
    }
  };
  offs.push(c.on('msg:project_street', (msg) => {
    const jobs = msg?.jobs || {};
    for (const [id, row] of Object.entries(jobs)) take(id, row);
    // The tree's own street with no tree in the answer: the server packed it away.
    if (String(msg?.street || '').replace(/^L/, 'G') === TREE_STREET && serverJob && !jobs[serverJob]) {
      serverJob = '';
      if (refreshSeason(engine, true)) {
        ensureJob(engine);
        clearTree(engine);
      }
    }
  }));
  offs.push(c.on('msg:project_state', (msg) => take(String(msg?.job || ''), msg?.row)));
  offs.push(c.on('msg:project_built', (msg) => {
    if (String(msg?.job || '') === jobId && jobId) lit(engine, false);
  }));
  // The server owes every helper the keepsake (glitchmas_tree.go treeKeepsakes): applied once, acked once saved.
  offs.push(c.on('msg:project_keepsake', (msg) => { void applyKeepsake(engine, msg); }));
}

/* -------------------------------------------------------------- keepsake */

/**
 * The keepsake into the pack (and, for a lit tree, one count toward Tree Lighter) with its card, once a
 * season (`kept`). Online the server's owed message carries it; solo the lighting or the season's end.
 */
function grantKeepsake(engine, { year, lit: wasLit, badge = true, text = '' } = {}) {
  const y = String(year || '');
  if (!keepsakeDue({ helped: true, kept, year: y })) return false;
  kept = { ...kept, [y]: true };
  ensureItem(TREE_KEEPSAKE, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
  addItem(engine.inv, TREE_KEEPSAKE, 1);
  // Slice 3 (proposed): a lit tree's helpers get a String of Lights for it too.
  if (wasLit) {
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
    addItem(engine.inv, STRING_CLASS, 1);
  }
  if (wasLit && badge !== false) engine.achievement?.(TREE_BADGE_COUNTER, 1);
  const body = `${text || (wasLit ? TREE_TEXT.keepsake : TREE_TEXT.keepsakeUnlit)}${wasLit ? ` ${TREE_TEXT.keepsakeString}` : ''}`;
  engine.pushActivity?.(body);
  engine.award?.({ kind: 'season', kicker: TREE_TEXT.kicker, title: TREE_TEXT.keepsakeTitle, body: `${body} ${wasLit ? TREE_TEXT.keepsakeStringWhere : TREE_TEXT.keepsakeWhere}`, iconUrl: KEEPSAKE_ITEM.icon, primaryLabel: 'OK' });
  engine.playSound?.('DISCOVER_USEFUL_NEW_ITEM');
  engine.updateHud?.();
  lastKeepsake = `${y}:${wasLit ? 'lit' : 'unlit'}`;
  publish(engine);
  engine.save?.();
  return true;
}

async function applyKeepsake(engine, msg) {
  const id = String(msg?.id || '');
  if (!id || keepsakeApplying.has(id)) return;
  keepsakeApplying.add(id);
  const year = String(msg?.season || treeYear(msg?.job));
  // A repeat (the server sends what is owed at every sync) is acked without a second keepsake.
  grantKeepsake(engine, { year, lit: msg?.lit === true, badge: msg?.badge !== false, text: String(msg?.text || '') });
  let ok = true;
  try {
    ok = await savedThrough(saveStore);
  } catch {
    ok = false;
  }
  keepsakeApplying.delete(id);
  if (ok) liveClient(engine)?.send?.('project_ack', { id });
}

/** Solo: did you put anything in this season's tree? */
function soloHelped() {
  if (!registered) return false;
  const st = projectApi.status(registered);
  if ((st?.phase || 0) > 0 || st?.status === 'done' || st?.status === 'built') return true;
  return Object.values(projectApi.got(registered)).some((n) => Number(n) > 0);
}

/** The ornaments' names: online the server's top 11, solo you once you helped. */
/** QA only: the list groddleTree.lighters(list) set stands in for the server's, solo too. */
let qaTops = false;

function topHelpers(engine) {
  if (multiplayer(engine) || qaTops) return lighters;
  return soloHelped() ? [{ id: 0, name: 'You', cost: 1 }] : [];
}

/** Slice 3: the helpers' own ornaments: online the server's, solo yours once you helped. */
function hungHere(engine) {
  if (multiplayer(engine) || qaHung) return hung;
  if (!soloHelped() || !jobId) return [];
  return [{ id: 0, name: 'You', ...hungFor(jobId, 0) }];
}

/** The name over an ornament: shown while the pointer is on it (a tap shows it for a moment). */
function showTag(engine, sp, ms = 0) {
  const who = sp?._who;
  if (!who || !view || !engine?.PIXI) return;
  const fx = engine.fxLayer || engine.entityLayer;
  if (!tag || tag.text.destroyed) {
    // #1255: a name shown on hover is a world label: never in a Snap.
    const text = makeWorldLabel(engine.PIXI, { text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0xfff6e0, align: 'center', stroke: { color: 0x3a2410, width: 4 } } });
    anchorBottomCentre(text, 'text');
    text.label = 'xmas-ornament-name';
    tag = { text, sp: null, until: 0 };
  }
  if (tag.text.parent !== fx) fx.addChild(tag.text);
  tag.text.text = who;
  const at = fx.toLocal(sp.getGlobalPosition());
  tag.text.x = Math.round(at.x);
  tag.text.y = Math.round(at.y - 4);
  tag.text.visible = true;
  tag.sp = sp;
  tag.until = ms ? Date.now() + ms : 0;
  engine.setData?.('xmasTag', who);
}

function hideTag(engine, sp = null) {
  if (!tag || (sp && tag.sp !== sp)) return;
  if (!tag.text.destroyed) tag.text.visible = false;
  tag.sp = null;
  engine?.setData?.('xmasTag', '');
}

/** An ornament the pointer can name: hover shows whose it is, a tap shows it for a moment (phones). */
function nameable(engine, sp) {
  // Its own picture is its hover area (no wider: the ornaments hang close, and the nearest should answer).
  sp.eventMode = 'static';
  sp.on('pointerover', () => showTag(engine, sp));
  // A finger lifting leaves the sprite too: a tap's name keeps its moment (worldTap).
  sp.on('pointerout', (e) => { if (e?.pointerType !== 'touch') hideTag(engine, sp); });
  sp.on('pointertap', () => showTag(engine, sp, 2500));
}

/** A finger's slack round an ornament, in screen px, when it lands on none (ours). */
const TAP_SLACK = 8;

/**
 * The named ornament under a screen point (the renderer's px, as getBounds), else null. The one
 * drawn on top answers (the top helpers' over the red ones); a red one with no name under the finger
 * is the tree's (its menu). Off every ornament, the nearest named one within TAP_SLACK.
 */
function ornamentAt(x, y) {
  if (!view) return null;
  const order = [...(view.tops || [])].reverse().concat([...(view.ornaments || [])].reverse())
    .filter((sp) => sp && !sp.destroyed && sp.worldVisible !== false && sp.visible);
  let near = null;
  let nearD = Infinity;
  for (const sp of order) {
    const b = sp.getBounds();
    if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return sp._who ? sp : null;
    if (!sp._who) continue;
    const dx = Math.max(b.x - x, 0, x - (b.x + b.width));
    const dy = Math.max(b.y - y, 0, y - (b.y + b.height));
    const d = Math.hypot(dx, dy);
    if (d <= TAP_SLACK && d < nearD) {
      near = sp;
      nearD = d;
    }
  }
  return near;
}

/* -------------------------------------------------------------- the tree */

function groundAt(engine, x, refY) {
  return landingY(engine.platforms, x, (refY ?? engine.groundY) - 60)
    ?? nearestSurfaceY(engine.platforms, x, refY ?? engine.groundY)
    ?? engine.groundY;
}

/** The project as it stands: { stage, bulbs, status }. */
function standing() {
  if (!registered) return { stage: 0, bulbs: 0, status: null };
  const status = projectApi.status(registered);
  const stage = treeStage(status);
  return { stage, bulbs: bulbsLit(stage, projectApi.got(registered)), status };
}

/** The daylight phase the street shows (the overlay game.js keeps: ?timedemo=, a map's own clock). */
function daylight() {
  return globalThis.document?.getElementById?.('daylight-overlay')?.dataset?.phase || 'day';
}

const pineK = () => TREE_AT.w / PINE.fileW;
/** A point in the pine's file px as the tree's local px (the trunk's middle at 0, the ground at 0). */
const local = (px, py) => ({ x: (px - PINE.trunkX) * pineK(), y: (py - PINE.fileH) * pineK() });

function clearTree(engine) {
  releaseCamera(engine);
  hideTag(engine);
  if (!view) return;
  if (view.board) engine.unregister?.(view.board);
  if (view.look) engine.unregister?.(view.look);
  for (const c of [view.root, view.glow, view.boardSprite, view.labelBox]) if (c && !c.destroyed) c.destroy({ children: true });
  // The night layer's textures are its own (drawn on a canvas): they go with it.
  if (view.night?.box && !view.night.box.destroyed) view.night.box.destroy({ children: true, texture: true, textureSource: true });
  view = null;
  sig = '';
  publish(engine);
}

function spawnTree(engine) {
  clearTree(engine);
  if (!season.on || !registered || !onTreeStreet(engine) || !engine.street || engine.inScene?.()) {
    publish(engine);
    return;
  }
  const { PIXI } = engine;
  const l = engine.street?.bounds?.l || 0;
  const t = engine.street?.bounds?.t || 0;
  const x = TREE_AT.x - l;
  const y = groundAt(engine, x, TREE_AT.y - t);
  const root = new PIXI.Container();
  root.x = x;
  root.y = y + 4;
  root.zIndex = 1;
  const glow = new PIXI.Container(); // above the night tint (fxLayer): the lit bulbs and star
  glow.x = root.x;
  glow.y = root.y;
  const site = new PIXI.Container();
  const tree = new PIXI.Container();
  const trim = new PIXI.Container();
  const lights = new PIXI.Container();
  root.addChild(site, tree);
  // The pine, its stand, the trim and the strung lights.
  const stand = new PIXI.Container();
  const pine = new PIXI.Sprite(textureFromUrl(PINE_URL(PINE.deco)));
  pine.anchor.set(PINE.trunkX / PINE.fileW, 1);
  pine.width = TREE_AT.w;
  pine.height = TREE_AT.h;
  // With pack 2's stand the pine is raised into its tub (standLift); the stand stands in front of the trunk.
  const lift = treeLift(treeArt(artSet));
  for (const c of [pine, trim, lights]) c.y = -lift;
  glow.y = root.y - lift;
  tree.addChild(pine, stand, trim, lights);
  drawStand(engine, stand);
  drawSite(engine, site);
  const ornaments = ORNAMENT_SPOTS.map((p) => {
    const s = new PIXI.Sprite(textureFromUrl(ORNAMENT_ART));
    s.anchor.set(0.5, 0);
    s.scale.set(DRAWN.ornamentW / 35); // ornament_xmas@3x loads at its 35 x 52
    s.rotation = ((p.x * 7 + p.y * 3) % 17 - 8) / 60; // each hangs a little its own way
    const q = local(p.x, p.y);
    s.x = q.x;
    s.y = q.y;
    nameable(engine, s);
    return s;
  });
  // The swags: pack 2's E fitted to each arc's chord (its cut ends at the arc's ends), else a gold line.
  const tinselArt = treeArt(artSet).tinsel;
  const tinsel = new PIXI.Container();
  if (tinselArt) {
    TINSEL.forEach((sw, i) => {
      const a = local(sw[0], sw[1]);
      const b = local(sw[2], sw[3]);
      const e = TINSEL_ART_OF[i] ?? Math.min(i, TINSEL_ART_W.length - 1);
      const s = new PIXI.Sprite(textureFromUrl(tinselArt(e)));
      s.anchor.set(0.5, 0.08);
      s.scale.set(Math.hypot(b.x - a.x, b.y - a.y) / TINSEL_ART_W[e]);
      s.x = (a.x + b.x) / 2;
      s.y = (a.y + b.y) / 2;
      s.rotation = Math.atan2(b.y - a.y, b.x - a.x);
      tinsel.addChild(s);
    });
  } else {
    const line = new PIXI.Graphics();
    for (const sw of TINSEL) {
      const pts = Array.from({ length: 25 }, (_, i) => swagPoint(sw, i / 24)).map((p) => local(p.x, p.y));
      line.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) line.lineTo(p.x, p.y);
    }
    line.stroke({ color: 0xe8c84a, width: 4, alpha: 0.95 });
    tinsel.addChild(line);
  }
  // Slice 2: the top helpers' ornaments (pack 1's A by rank), in front of the red ones.
  const tops = LIGHTER_SPOTS.map((p) => {
    const s = new PIXI.Sprite();
    s.anchor.set(0.5, 0);
    const q = local(p.x, p.y);
    s.x = q.x;
    s.y = q.y;
    s.rotation = ((p.x * 5 + p.y * 7) % 13 - 6) / 70;
    s.visible = false;
    s.scale.set(LIGHTER_W / 35);
    nameable(engine, s);
    return s;
  });
  trim.addChild(tinsel, ...ornaments, ...tops);
  const wire = new PIXI.Graphics();
  lights.addChild(wire);
  const bulbs = BULB_SPOTS.map((p, i) => {
    const off = new PIXI.Sprite();
    const on = new PIXI.Sprite();
    const q = local(p.x, p.y);
    for (const s of [off, on]) {
      s.x = q.x;
      s.y = q.y;
      s.visible = false;
    }
    lights.addChild(off);
    glow.addChild(on);
    return { off, on, colour: bulbColour(i) };
  });
  const star = { off: new PIXI.Sprite(), on: new PIXI.Sprite() };
  const tip = local(STAR_AT.x, STAR_AT.y);
  for (const s of [star.off, star.on]) {
    s.x = tip.x;
    s.y = tip.y; // the glow layer is raised with the pine already
    s.visible = false;
  }
  // Both stars ride the glow layer, in front of the street's own fruit tree (its fruit hung over the tip).
  glow.addChild(star.off);
  glow.addChild(star.on);
  // The lit tree's night (treeNight): a black wash over the street, clear around the tree, and a warm
  // pool of light on the ground under it; both above the night tint, under the bulbs.
  const night = nightLayer(engine, x, y, lift);
  engine.entityLayer.addChild(root);
  const fx = engine.fxLayer || engine.entityLayer;
  if (night) fx.addChild(night.box);
  fx.addChild(glow);
  // The Job Board beside the trunk, on the signpost side.
  const boardSprite = new PIXI.Container();
  const sign = new PIXI.Sprite(textureFromUrl(BOARD_ART));
  anchorBottomCentre(sign, 'deco');
  // Two short lines, so the label stays clear of the hub signpost's (they end about 140 px to its left).
  // #1255: the board's name is a world label (makeWorldLabel): a Snap leaves it out, as Glitch's hover tips.
  const label = makeWorldLabel(PIXI, { text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0xfff6e0, align: 'center', lineHeight: 14, stroke: { color: 0x2c4a2c, width: 3 } } });
  anchorBottomCentre(label, 'text');
  label.y = -112;
  boardSprite.addChild(sign);
  boardSprite.x = x + TREE_AT.boardDx;
  boardSprite.y = groundAt(engine, boardSprite.x, TREE_AT.y - t) + 2;
  boardSprite.zIndex = 3;
  boardSprite._worldHitW = 70;
  boardSprite._worldHitH = 110;
  engine.entityLayer.addChild(boardSprite);
  // The board's label rides the fx layer, so a street's own vendor or tree beside the board (Groddle Forest
  // Junction's Hardware Vendor stands just right of it) never cuts it off; it reads in full, as a name does.
  const labelBox = new PIXI.Container();
  labelBox.label = 'xmas-board-label';
  labelBox.x = boardSprite.x;
  labelBox.y = boardSprite.y;
  labelBox.addChild(label);
  fx.addChild(labelBox);
  const board = engine.register({ classId: 'glitchmas_tree_board', featureId: GLITCHMAS_TREE_ID, label: TREE_TEXT.board, subtitle: TREE_TEXT.title, sprite: boardSprite });
  root._worldHitW = TREE_AT.w * 0.6;
  root._worldHitH = TREE_AT.h;
  const look = engine.register({ classId: 'glitchmas_tree', featureId: GLITCHMAS_TREE_ID, label: TREE_TEXT.tree, subtitle: '', sprite: root, artHeight: TREE_AT.h });
  view = { root, glow, site, tree, stand, trim, lights, wire, bulbs, star, tops, ornaments, boardSprite, labelBox, label, board, look, pine, night, starTopY: root.y - starTopHeight(treeArt(artSet)) };
  redraw(engine, true);
}

/** A soft round texture (a canvas radial gradient): white at the middle to clear at the edge, or the other way (`ring`). */
function softTexture(engine, { w = 256, h = 64, cx = 0.5, cy = 0.5, rx = 0.5, ry = 0.5, inner = 0, ring = false } = {}) {
  const c = globalThis.document?.createElement?.('canvas');
  const g = c?.getContext?.('2d');
  if (!g) return null;
  c.width = w;
  c.height = h;
  g.save();
  g.translate(cx * w, cy * h);
  g.scale(rx * w, ry * h);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  const a = ring ? 0 : 1;
  const b = ring ? 1 : 0;
  grad.addColorStop(0, `rgba(255,255,255,${a})`);
  grad.addColorStop(Math.max(0, Math.min(0.95, inner)), `rgba(255,255,255,${a})`);
  grad.addColorStop(1, `rgba(255,255,255,${b})`);
  g.fillStyle = grad;
  // The gradient lives in the scaled space: the whole canvas, in its terms.
  g.fillRect(-cx / rx, -cy / ry, 1 / rx, 1 / ry);
  g.restore();
  return engine.PIXI.Texture.from(c);
}

/**
 * The night layer (treeNight): `shade` a black wash over the whole street, clear in an oval round the
 * tree; `pool` a warm oval of light on the ground under it, added on. Their alphas ease (tickNight).
 */
function nightLayer(engine, x, y, lift) {
  const { PIXI } = engine;
  const W = Math.max(1, engine.street?.bounds ? engine.street.bounds.r - engine.street.bounds.l : 6000) + 2400;
  const H = Math.max(1, engine.street?.bounds ? engine.street.bounds.b - engine.street.bounds.t : 1200) + 1600;
  const left = -1200;
  const top = -1200;
  // The clear oval: about 1.6 trees wide round the tree's middle, fading to the full wash 900 px out.
  const mid = { x: (x - left) / W, y: (y - lift - TREE_AT.h * 0.45 - top) / H };
  const shadeTex = softTexture(engine, { w: 512, h: 160, cx: mid.x, cy: mid.y, rx: 1000 / W, ry: 900 / H, inner: 0.3, ring: true });
  const poolTex = softTexture(engine, { w: 128, h: 32, inner: 0.15 });
  if (!shadeTex || !poolTex) return null;
  const box = new PIXI.Container();
  const shade = new PIXI.Sprite(shadeTex);
  shade.x = left;
  shade.y = top;
  shade.width = W;
  shade.height = H;
  shade.tint = 0x050a1a;
  shade.alpha = 0;
  const pool = new PIXI.Sprite(poolTex);
  pool.anchor.set(0.5, 0.5);
  pool.x = x;
  pool.y = y - 6;
  pool.width = TREE_AT.w * 1.5;
  pool.height = 120;
  pool.tint = 0xffb04a;
  pool.blendMode = 'add';
  pool.alpha = 0;
  box.addChild(shade, pool);
  return { box, shade, pool, want: { shade: 0, pool: 0 } };
}

/** Eases the night layer toward what treeNight asks. */
function tickNight(dtMs) {
  const n = view?.night;
  if (!n || n.box.destroyed) return;
  const k = Math.min(1, (Number(dtMs) || 16) / 700);
  n.shade.alpha += (n.want.shade - n.shade.alpha) * k;
  n.pool.alpha += (n.want.pool - n.pool.alpha) * k;
  n.shade.visible = n.shade.alpha > 0.005;
  n.pool.visible = n.pool.alpha > 0.005;
}

/** Placeholders until pack 2 lands (F the stand: a tub and a red felt skirt; G the site: a mound, the snow and a sign). */
function drawStand(engine, stand) {
  const { PIXI } = engine;
  const art = treeArt(artSet).stand;
  if (art) {
    const s = new PIXI.Sprite(textureFromUrl(art)); // cut 180 wide for a 264 px pine: kept in step with the pine
    anchorBottomCentre(s, 'deco');
    s.scale.set(TREE_AT.w / 264);
    s.y = Math.round(6 * (TREE_AT.w / ART_FIT_W)); // its snow patch sits into the ground
    stand.addChild(s);
    return;
  }
  const skirt = new PIXI.Graphics().ellipse(0, -6, 92, 13).fill({ color: 0xb8202a }).ellipse(0, -6, 92, 13).stroke({ color: 0xf0e2c0, width: 3 });
  const tub = new PIXI.Sprite(textureFromUrl(DECO('barrel_1')));
  anchorBottomCentre(tub, 'deco');
  tub.width = 62;
  tub.height = 44;
  tub.y = -6;
  stand.addChild(skirt, tub);
  stand.scale.set(TREE_AT.w / ART_FIT_W); // drawn for the 232 px pine: in step with the full-size one
}

function drawSite(engine, site) {
  const { PIXI } = engine;
  const art = treeArt(artSet).site;
  if (art) {
    const s = new PIXI.Sprite(textureFromUrl(art)); // cut 240 wide for the 232 px pine: kept in step with the pine
    anchorBottomCentre(s, 'deco');
    s.scale.set(TREE_AT.w / ART_FIT_W);
    s.y = Math.round(8 * (TREE_AT.w / ART_FIT_W)); // flush with the street: its snow patch sits into the ground, no floating slab
    site.addChild(s);
    return;
  }
  const snow = new PIXI.Sprite(textureFromUrl(DECO('k03_snowbank_01')));
  anchorBottomCentre(snow, 'deco');
  snow.width = 170;
  snow.height = 76;
  snow.x = 40;
  const mound = new PIXI.Sprite(textureFromUrl(DECO('dirt_mound_1')));
  anchorBottomCentre(mound, 'deco');
  mound.width = 150;
  mound.height = 38;
  mound.x = -40;
  const sign = new PIXI.Sprite(textureFromUrl(DECO('groddle_sign_blank_plank')));
  anchorBottomCentre(sign, 'deco');
  sign.scale.set(0.24); // 481 x 178: a low plank sign, 115 x 43
  sign.x = 105;
  sign.y = 2;
  const words = new PIXI.Text({ text: TREE_TEXT.site, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 10, fontWeight: '700', fill: 0xfff3d6, align: 'center', wordWrap: true, wordWrapWidth: 96 } });
  words.anchor.set(0.5, 0.5);
  words.x = 105;
  words.y = -20;
  site.addChild(snow, mound, sign, words);
  site.scale.set(Math.min(1.5, TREE_AT.w / ART_FIT_W)); // a bigger worksite for the bigger pine; the sign's words stay readable
}

function bulbTexture(colour, on) {
  return textureFromUrl(treeArt(artSet).bulb(colour, on));
}

/** Sizes a bulb sprite so its body is DRAWN.bulbH tall and its socket sits on the wire. */
function fitBulb(s, box) {
  // An @3x file loads at its 1x logical size (textures.js resolutionOfUrl): the body in logical px.
  const k = DRAWN.bulbH / (box.bodyH / (box.res || 1));
  s.scale.set(k);
  s.anchor.set(box.socketX / box.w, box.socketY / box.h);
}

/** Draws what stands now; cheap when nothing changed (the signature). */
function redraw(engine, force = false) {
  if (!view || view.root.destroyed) return;
  const st = standing();
  const on = st.stage >= 2 && lightsOn(daylight(), { litAt, now: Date.now() });
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const top = topHelpers(engine);
  const s = `${st.stage}:${st.bulbs}:${on}:${artSet}:${st.status?.status}:${top.map((c) => c.name).join('|')}:${hungHere(engine).map((o) => `${o.spot}${o.v}${o.name}`).join('|')}`;
  if (!force && s === sig) return twinkle(on && motion && st.stage >= 3);
  sig = s;
  const art = treeArt(artSet);
  view.site.visible = st.stage === 0;
  view.tree.visible = st.stage >= 1;
  view.trim.visible = st.stage >= 2;
  view.lights.visible = st.stage >= 2;
  // The wire runs once the lights are being strung: each swag from its first bulb on.
  view.wire.clear();
  if (st.stage >= 2 && st.bulbs > 0) {
    SWAGS.forEach((sw, i) => {
      const of = SWAG_BULBS[i];
      const n = Math.min(of, Math.max(0, st.bulbs - SWAG_START[i]));
      if (!n) return;
      const end = n >= of ? 1 : (n - 0.5) / of + 0.02;
      const pts = Array.from({ length: 21 }, (_, k) => swagPoint(sw, (k / 20) * end)).map((p) => local(p.x, p.y));
      view.wire.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) view.wire.lineTo(p.x, p.y);
    });
    view.wire.stroke({ color: 0x183a24, width: 2 });
  }
  view.bulbs.forEach((b, i) => {
    const shown = i < st.bulbs;
    b.off.visible = shown && !on;
    b.on.visible = shown && on;
    if (shown) {
      b.off.texture = bulbTexture(b.colour, false);
      b.on.texture = bulbTexture(b.colour, true);
      fitBulb(b.off, art.bulbBox);
      fitBulb(b.on, art.bulbBox);
    }
  });
  // Slice 3: a helper's own ornament in their spot (pack 1's A by their seed); the rest stay Tiny Speck's red.
  const mine = new Map(hungHere(engine).map((o) => [o.spot, o]));
  view.ornaments.forEach((sp, i) => {
    const o = mine.get(i);
    sp.texture = textureFromUrl(o ? LIGHTER_ART(HUNG_ORNAMENTS[o.v]) : ORNAMENT_ART);
    sp._who = o ? TREE_TEXT.hungName(o.name) : null;
  });
  view.tops.forEach((sp, i) => {
    const who = top[i];
    sp.visible = Boolean(who) && st.stage >= 2;
    sp._who = who ? TREE_TEXT.topName(who.name, i) : null;
    if (!sp.visible) return;
    sp.texture = textureFromUrl(LIGHTER_ART(lighterOrnament(i)));
    sp.scale.set(LIGHTER_W / 35); // cut on ornament_xmas's 35 x 52 canvas
  });
  const starShown = st.stage >= 3;
  for (const [k, sp] of Object.entries(view.star)) {
    sp.texture = textureFromUrl(art.star(k === 'on'));
    sp.anchor.set(STAR_BOX.footX / STAR_BOX.w, STAR_BOX.footY / STAR_BOX.h);
    sp.scale.set(DRAWN.starW / 70); // the star's body is 70 logical px wide in its 100 x 96 canvas
    sp.visible = starShown && (k === 'on' ? on : !on);
  }
  const finished = st.stage >= 3;
  const pct = registered ? Math.round(projectApi.percent(registered) * 100) : 0;
  // #1405: once the tree is lit (stage >= 3), remove the project sign & board target cleanly; re-register if QA resets < 3.
  view.boardSprite.visible = !finished;
  view.labelBox.visible = !finished;
  if (finished) {
    if (view.board) {
      engine.unregister?.(view.board);
      view.board = null;
    }
  } else {
    if (!view.board) {
      view.board = engine.register({ classId: 'glitchmas_tree_board', featureId: GLITCHMAS_TREE_ID, label: TREE_TEXT.board, subtitle: TREE_TEXT.title, sprite: view.boardSprite });
    }
    view.label.text = `${TREE_TEXT.board}\n${TREE_TEXT.boardSub(Math.min(100, ((st.status?.phase || 0) * 100 + pct) / 3 | 0))}`;
    view.board.subtitle = TREE_TEXT.title;
  }
  view.look.label = TREE_TEXT.tree;
  view.look.subtitle = finished ? (multiplayer(engine) && helpers ? `Lit · ${helpers} helped` : 'Lit') : `${st.bulbs} of ${BULBS} bulbs`;
  if (view.night) view.night.want = treeNight({ phase: daylight(), stage: st.stage, bulbs: st.bulbs, on });
  publish(engine, st, on);
}

/* -------------------------------------------------------------- the camera */

/** The view's px under the top bar and the street's name, and over the pack row, in world px from the view's top. */
function viewEdges(engine) {
  const canvas = engine.canvas;
  const cam = engine.camera;
  if (!canvas?.isConnected || !(cam?.w > 0)) return null;
  const c = canvas.getBoundingClientRect();
  const k = c.width / cam.w; // CSS px a world px
  if (!(k > 0)) return null;
  let top = 0;
  for (const el of [document.querySelector('#wrap > header.top-bar'), document.getElementById('street-nameplate')]) {
    const r = el?.getClientRects?.().length ? el.getBoundingClientRect() : null;
    if (r && r.height > 0 && r.bottom < c.top + c.height / 2) top = Math.max(top, (r.bottom - c.top) / k);
  }
  const bar = document.getElementById('pack-bar');
  const br = bar?.getClientRects?.().length ? bar.getBoundingClientRect() : null;
  // The feet stay over the pack row where it stands over the canvas (Modern), and clear of the canvas's bottom (Classic's row is under it).
  const floor = c.height / k - 24;
  const bottom = br && br.height > 0 && br.top > c.top + c.height / 2 ? Math.min(floor, (br.top - c.top) / k - 6) : floor;
  return { top, bottom, phone: document.documentElement.classList.contains('touch-phone') };
}

/**
 * Near the tree the camera looks up (treeLook): as far as keeps the avatar over the pack row (an upright
 * phone: hardly, its feet stay over the controls), and at the lighting or a Look to the star itself.
 * The camera's own ease carries the look in and out. Camera Mode and a house's look keep theirs.
 */
function tickCamera(engine) {
  const p = engine.player;
  const cam = engine.camera;
  if (typeof engine.setCameraLook !== 'function' || !p || !cam || !(cam.h > 0)) return;
  const now = engine.cameraLook || { x: 0, y: 0 };
  const ours = (now.x === 0 && now.y === 0) || (lookSet && now.x === lookSet.x && now.y === lookSet.y);
  if (!ours) return;
  const camMax = Number(engine.canvas?.dataset?.cameraWorldHeight) - cam.h;
  // How far under the view's top the camera keeps the feet: the engine's anchor (game.js streetCameraAnchor:
  // the street's y_cam_offset, Glitch's 150; a phone's own), else the street's offset read here. #1277: never
  // measured from the camera, which is still easing toward the look: the two chased each other (a bob).
  const offset = Number(engine.street?.physics?.setting?.y_cam_offset);
  const engineAnchor = Number(engine.cameraAnchorY);
  const anchor = Number.isFinite(engineAnchor) && engineAnchor > 0 ? engineAnchor : cam.h * yCamOffsetAnchor(Number.isFinite(offset) ? offset : 150, cam.h);
  feetBase = anchor;
  let want = 0;
  let side = 0;
  if (view?.root && !view.root.destroyed) {
    const edges = viewEdges(engine);
    const near = treeNear(p.x - view.root.x);
    if (edges && near > 0 && Math.abs(p.y - view.root.y) < 200) {
      const moment = Date.now() < lookUntil;
      const base = Math.min(Number.isFinite(camMax) ? camMax : Infinity, p.y - anchor);
      // An upright phone keeps its feet over the controls (its camera put them there): a little look only.
      const bottom = edges.phone ? p.y - base + 24 : edges.bottom;
      // The empty site needs no look up; the lean across frames it all the same.
      if (standing().stage >= 1) want = treeLook({ feetY: p.y, starTopY: view.starTopY, anchor, camMax, top: edges.top, bottom, near, moment });
      // Across: the view leans toward the tree, half way, the avatar kept 160 px in from the view's edge;
      // at a moment the tree is centred.
      const dx = view.root.x - p.x;
      const room = Math.max(0, cam.w / 2 - 160);
      side = Math.round(moment ? dx : Math.max(-room, Math.min(room, dx * 0.5)) * near);
      if (Math.abs(side) < 8) side = 0;
    }
  }
  if (want === (lookSet?.y || 0) && side === (lookSet?.x || 0)) return;
  if (!want && !side) {
    if (lookSet) engine.setCameraLook(0, 0);
    lookSet = null;
    return;
  }
  lookSet = { x: side, y: want };
  engine.setCameraLook(side, want);
}

/** Lets the camera go (leaving the street, the tree packed away). */
function releaseCamera(engine) {
  if (!lookSet) return;
  const now = engine?.cameraLook;
  if (now && now.x === lookSet.x && now.y === lookSet.y) engine.setCameraLook(0, 0);
  lookSet = null;
}

/** The lit tree twinkles in three groups (a steady glow under reduced motion). */
function twinkle(active) {
  if (!view) return;
  const t = Date.now() / 1000;
  view.bulbs.forEach((b, i) => {
    if (!b.on.visible) return;
    b.on.alpha = active ? 0.72 + 0.28 * Math.sin(t * 2.6 + (i % 3) * 2.1) : 1;
  });
}

function publish(engine, st = standing(), on = false) {
  if (!engine?.setData) return;
  engine.setData('xmasTree', view && season.on ? STAGE_NAMES[st.stage] : 'off');
  engine.setData('xmasBulbs', String(view ? st.bulbs : 0));
  engine.setData('xmasLights', on ? 'on' : 'off');
  engine.setData('xmasJob', registered || 'none');
  engine.setData('xmasArt', artSet);
  engine.setData('xmasTops', String(view ? topHelpers(engine).length : 0));
  engine.setData('xmasHung', String(view ? hungHere(engine).length : 0));
  engine.setData('xmasKept', Object.keys(kept).sort().join(',') || 'none');
  engine.setData('xmasKeepsake', lastKeepsake || 'none');
  engine.setData('xmasAdmired', admiredDay || 'none');
  renderPanel(engine);
}

function say(engine, text) {
  engine.pushActivity?.(text);
  engine.toast?.(text, 3600);
}

/* -------------------------------------------------------------- moments */

/** The lit moment: fireworks over the street, the switch-on hour and a moment card. */
function lit(engine, mine) {
  if (litAt && Date.now() - litAt < 60_000) return;
  litAt = Date.now();
  lookUntil = litAt + MOMENT_MS;
  if (!multiplayer(engine)) told = { ...told, lit: season.key };
  if (onTreeStreet(engine)) {
    const vp = viewport();
    if (vp) {
      engine.playSound?.('LONELINESS_FIREWORKS', { volume: 0.55 });
      for (const [i, fw] of [{ key: 'fireworks_1', x: 0.5, y: 0.6 }, { key: 'fireworks_2', x: 0.3, y: 0.3 }, { key: 'fireworks_3', x: 0.7, y: 0.3 }].entries()) {
        setTimeout(() => fireworksUnder(engine, fw, vp, 2000).catch(() => {}), i * 1500);
      }
    }
  }
  engine.award?.({ kind: 'season', kicker: TREE_TEXT.kicker, title: 'The Glitchmas Tree is lit!', body: TREE_TEXT.completion, iconUrl: treeArt(artSet).star(true), primaryLabel: 'OK' });
  if (!multiplayer(engine)) engine.pushActivity?.(`Global: ${TREE_GLOBAL.lit}`);
  // Solo: your keepsake and a Tree Lighter count (online the server owes them: project_keepsake).
  if (!multiplayer(engine)) setTimeout(() => grantKeepsake(engine, { year: treeYear(registered) || season.key.split(':')[1], lit: true }), 2500);
  engine.save?.();
  sig = '';
  redraw(engine);
  void mine;
}

/** Admire the lit tree: +11 mood once a game day (the look frames the star, as a Look does). */
function admire(engine) {
  const st = standing();
  if (st.stage < 3) return say(engine, TREE_TEXT.admireDark);
  lookUntil = Math.max(lookUntil, Date.now() + LOOK_MS);
  const today = getGameDayKey();
  if (!admireDue(admiredDay, today)) return say(engine, TREE_TEXT.admiredAgain);
  admiredDay = today;
  const landed = Math.round(gainMetabolic(engine.pc, 'mood', ADMIRE_MOOD));
  engine.updateHud?.();
  engine.playSound?.('HI_FLOWERS');
  say(engine, TREE_TEXT.admired(landed || ADMIRE_MOOD));
  engine.save?.();
  publish(engine);
}

/** The tree as the Calendar, the Map and a card say it: { stage, bulbs, line } or null out of season. */
function treeNow() {
  if (!season.on || !registered) return null;
  const st = standing();
  return { stage: st.stage, bulbs: st.bulbs, line: TREE_TEXT.calendar(st.stage, st.bulbs), pin: TREE_TEXT.mapPin(st.stage, st.bulbs) };
}

/**
 * Solo's notices (online Global says them): the spawn, each stage, once a season each. QA: &seasonnotice=off
 * or &questoffer=off holds them, as the Pot Luck feast's (the season's card would sit over every browser test
 * from December 12 on).
 */
function tellStages(engine) {
  if (multiplayer(engine) || !season.on || !registered) return;
  if (engine.param?.('seasonnotice') === 'off' || engine.param?.('questoffer') === 'off') return;
  if (engine.questOffersHeld?.()) return;
  const due = treeNotices(told, standing().stage, season.key);
  if (!due.length) return;
  for (const which of due) {
    told = { ...told, [which]: season.key };
    if (which === 'spawn') {
      engine.pushActivity?.(`Global: ${TREE_GLOBAL.spawn}`);
      engine.award?.({ kind: 'season', kicker: TREE_TEXT.kicker, title: TREE_TEXT.title, body: TREE_TEXT.desc, iconUrl: treeArt(artSet).star(true), primaryLabel: 'OK' });
    } else if (which === 'stood' || which === 'trimmed') {
      engine.pushActivity?.(`Global: ${TREE_GLOBAL.phase(which === 'stood' ? 1 : 2)}`);
    }
  }
  engine.save?.();
}

/* -------------------------------------------------------------- QA */

const QA_STAGES = Object.freeze([
  { label: 'Site', phase: 0, got: {} },
  { label: 'Pine', phase: 1, got: {} },
  { label: 'Trimmed', phase: 2, got: {} },
  { label: '11 bulbs', phase: 2, got: { [BULB_REQ]: 11 } },
  { label: `${BULBS - 1} bulbs`, phase: 2, got: { [BULB_REQ]: BULBS - 1 } },
  { label: 'Lit', done: true },
]);

/** ?glitchmastree=: site|pine|trimmed|lit, or the stage 0..3, as a QA_STAGES index. */
export function standParam(v) {
  const t = String(v ?? '').toLowerCase();
  const byName = { site: 0, '0': 0, pine: 1, '1': 1, trimmed: 2, '2': 2, lit: 5, '3': 5 };
  return t in byName ? byName[t] : null;
}

/** QA: stands the solo tree at a stage (an index into QA_STAGES). */
function qaStage(engine, which) {
  if (multiplayer(engine) || !registered) return false;
  const pick = QA_STAGES[Number(which)] || QA_STAGES[0];
  const ok = projectApi.qaRow?.(engine, registered, pick.done ? { phase: TREE_PHASES.length - 1, got: {}, readyAt: 0, doneAt: Date.now() } : { phase: pick.phase, got: { ...pick.got }, readyAt: 0, doneAt: 0 });
  if (pick.done) litAt = 0; // the lit tree by day shows its off art; the panel's "Play the lighting" runs the moment
  sig = '';
  redraw(engine);
  return Boolean(ok);
}

/** QA: other players' gifts into the current phase (rid, n); n 'fill' fills the requirement. */
function qaGive(engine, rid, n) {
  if (multiplayer(engine) || !registered) return false;
  return projectApi.qaGive?.(engine, registered, rid, n, { skipDelay: true });
}

/** QA online: one of project_tree_dev's steps (glitchmas_tree.go treeDev; the server refuses it unless run with GRODDLE_PROJECTS_DEV=1). */
function treeDev(engine, msg) {
  const c = liveClient(engine);
  if (!c?.send) return false;
  c.send('project_tree_dev', msg);
  return true;
}

function qaFill(engine) {
  if (multiplayer(engine) || !registered) return false;
  for (const r of projectApi.requirements(registered)) {
    if (r.type !== 'work' && !r.done) qaGive(engine, r.id, 'fill');
  }
  for (const r of projectApi.requirements(registered)) {
    if (!r.done) qaGive(engine, r.id, 'fill');
  }
  return true;
}

function qaDateSet(engine, text) {
  qaDate = parseSeasonDate(text);
  setParam('seasondate', text || null);
  refreshSeason(engine, true);
  ensureJob(engine);
  if (engine.street) spawnTree(engine);
  return season.on;
}

function setParam(k, v) {
  try {
    const u = new URL(globalThis.location.href);
    if (v == null || v === '') u.searchParams.delete(k);
    else u.searchParams.set(k, v);
    globalThis.history?.replaceState?.(globalThis.history.state, '', u.toString());
  } catch { /* QA only */ }
}

function qaTime(engine, phase) {
  setParam('timedemo', phase === 'live' ? null : phase);
  sig = '';
  setTimeout(() => redraw(engine, true), 300);
}

function qaArt(engine, set) {
  artSet = set === 'tinyspeck' ? 'tinyspeck' : 'grok';
  if (engine.street) spawnTree(engine);
}

function qaReset(engine) {
  if (multiplayer(engine) || !registered) return false;
  projectApi.unregister(registered, { dropRow: true });
  registered = '';
  told = {};
  litAt = 0;
  ensureJob(engine);
  if (engine.street) spawnTree(engine);
  return true;
}

function qaGo(engine, again = false) {
  if (onTreeStreet(engine) && !again) return true;
  return engine.enter?.(TREE_STREET, { spawnX: TREE_AT.x - (engine.street?.bounds?.l ?? -3000) - 160 });
}

function el(tag, attrs = {}, kids = []) {
  const e = globalThis.document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') e.addEventListener('click', v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) e.append(k);
  return e;
}

function openPanel(engine) {
  if (panel || typeof document === 'undefined') return;
  const style = el('style', { text: `
    #xmas-qa { position: fixed; left: 8px; bottom: 124px; z-index: var(--z-modal); width: min(360px, calc(100vw - 16px)); max-height: 60vh; overflow: auto;
      background: var(--c-cream-99b); color: var(--c-umber-33); border: 2px solid var(--c-gold-84b); border-radius: 10px; font: var(--fs-md)/1.3 var(--font-ui); padding: 8px; box-shadow: var(--shadow-3); }
    #xmas-qa.min > :not(header) { display: none; }
    #xmas-qa header { display: flex; justify-content: space-between; align-items: center; font-weight: 700; margin-bottom: 4px; }
    #xmas-qa .row { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; align-items: center; }
    #xmas-qa .row > b { width: 100%; font-size: var(--fs-xs); text-transform: uppercase; color: var(--c-umber-41); }
    #xmas-qa button { font: inherit; padding: 6px 8px; min-height: 32px; border-radius: 6px; border: 1px solid var(--c-gold-84b); background: var(--surface-bright); color: var(--c-umber-33); cursor: pointer; }
    #xmas-qa button:active { background: var(--c-cream-97); }
    #xmas-qa pre { white-space: pre-wrap; margin: 4px 0 0; font: var(--fs-xs)/1.35 var(--font-mono); background: var(--c-cream-96b); padding: 4px; border-radius: 4px; }` });
  const status = el('pre');
  const b = (label, fn) => el('button', { type: 'button', text: label, on: () => { try { fn(); } catch (e) { console.warn('xmas qa', e); } renderPanel(engine); } });
  const solo = !multiplayer(engine);
  const box = el('div', { id: 'xmas-qa', role: 'region', 'aria-label': 'Glitchmas Tree QA' }, [
    el('header', {}, [el('span', { text: 'Glitchmas Tree QA' }), b('–', () => box.classList.toggle('min'))]),
    // Online the server's calendar holds the season (a review server runs with -season-date): no day buttons.
    ...(solo ? [el('div', { class: 'row' }, [el('b', { text: 'Day on Ur’s calendar' }), b('Off', () => qaDateSet(engine, '2026-12-05')), ...QA_DAYS.map((d) => b(d.label, () => qaDateSet(engine, d.date))), b('Real date', () => qaDateSet(engine, ''))])] : []),
    el('div', { class: 'row' }, [el('b', { text: 'Go' }), b('To Groddle Forest Junction', () => qaGo(engine)), b('Open the board', () => registered && projectApi.open(engine, registered))]),
    ...(solo ? [
      el('div', { class: 'row' }, [el('b', { text: 'Stage' }), ...QA_STAGES.map((s, i) => b(s.label, () => qaStage(engine, i)))]),
      el('div', { class: 'row' }, [el('b', { text: 'Other players give' }), b('+1 Bulb', () => qaGive(engine, BULB_REQ, 1)), b('+11 Bulbs', () => qaGive(engine, BULB_REQ, 11)), b('Fill this phase', () => qaFill(engine)), b('Skip the delay', () => projectApi.qaRow?.(engine, registered, { readyAt: 0 })), b('Play the lighting', () => { qaStage(engine, 5); litAt = 0; lit(engine, true); })]),
    ] : [
      // Online the server owns the tree: these ask it (project_tree_dev, a server run with GRODDLE_PROJECTS_DEV=1 only; you stand on its street).
      el('div', { class: 'row' }, [el('b', { text: 'Online: give as other players (dev server only)' }), b('+1 Bulb', () => treeDev(engine, { op: 'give', req: BULB_REQ, n: 1 })), b('+11 Bulbs', () => treeDev(engine, { op: 'give', req: BULB_REQ, n: 11 })), b('Fill this phase', () => treeDev(engine, { op: 'fill' })), b('Skip the delay', () => treeDev(engine, { op: 'skip' }))]),
      el('div', { class: 'row' }, [el('b', { text: 'Online: start again' }), b('Reset at 1x', () => treeDev(engine, { op: 'reset', scale: 1 })), b('Reset at 0.5x', () => treeDev(engine, { op: 'reset', scale: 0.5 })), b('Reset at 2x', () => treeDev(engine, { op: 'reset', scale: 2 }))]),
    ]),
    el('div', { class: 'row' }, [el('b', { text: 'Time of day' }), b('Day', () => qaTime(engine, 'day')), b('Dusk', () => qaTime(engine, 'dusk')), b('Night', () => qaTime(engine, 'night')), b('Live', () => qaTime(engine, 'live'))]),
    el('div', { class: 'row' }, [el('b', { text: 'Art' }), b('Grok drop', () => qaArt(engine, 'grok')), b('Tiny Speck fallback', () => qaArt(engine, 'tinyspeck'))]),
    el('div', { class: 'row' }, [el('b', { text: 'Rewards (this page only)' }), b('Keepsake, lit', () => { kept = {}; grantKeepsake(engine, { year: season.key.split(':')[1] || '2026', lit: true }); }), b('Keepsake, never lit', () => { kept = {}; grantKeepsake(engine, { year: season.key.split(':')[1] || '2026', lit: false }); }), b('Admire again', () => { admiredDay = ''; }), b('11 helpers', () => { qaTops = true; lighters = normalizeLighters(Array.from({ length: 11 }, (_, i) => ({ id: i + 1, name: `Helper ${i + 1}`, cost: 100 - i }))); helpers = 23; sig = ''; })]),
    ...(solo ? [el('div', { class: 'row' }, [el('b', { text: 'Season end' }), b('Pack away (Jan 4)', () => qaDateSet(engine, '2027-01-04')), b('Reset the tree', () => qaReset(engine))])] : []),
    status,
  ]);
  document.head.append(style);
  document.body.append(box);
  panel = { box, status, style };
  renderPanel(engine);
}

function renderPanel(engine) {
  if (!panel) return;
  const st = standing();
  const reqs = registered ? projectApi.requirements(registered) : [];
  panel.status.textContent = [
    `season ${season.on ? season.key : 'off'} · job ${registered || 'none'} · scale ${scale}`,
    `stage ${STAGE_NAMES[st.stage]} · phase ${(st.status?.phase ?? 0) + 1}/3 ${st.status?.status || ''}${st.status?.until ? ` until ${new Date(st.status.until).toLocaleTimeString()}` : ''}`,
    `bulbs ${st.bulbs}/${BULBS} · daylight ${daylight()} · lights ${st.stage >= 2 && lightsOn(daylight(), { litAt }) ? 'on' : 'off'} · art ${artSet}`,
    ...reqs.map((r) => `  ${r.desc || r.id}: ${r.got ?? 0}/${r.num ?? r.need ?? '?'}`),
    onTreeStreet(engine) ? '' : 'Not on Groddle Forest Junction: Go there to see the tree.',
  ].filter(Boolean).join('\n');
}

/**
 * QA (tests/glitchmas-board-label.test.js): the board's label on screen, and every street entity drawn over it
 * (a later sprite in the entity layer's draw order whose box crosses the label's). Groddle Forest Junction's
 * Hardware Vendor once cut the label's end off.
 */
function boardLabelCover(engine) {
  const label = view?.label;
  if (!label || label.destroyed) return null;
  const box = label.getBounds();
  const order = [];
  const walk = (c) => {
    if (!c || c.visible === false || c.renderable === false) return;
    order.push(c);
    const kids = [...(c.children || [])];
    if (c.sortableChildren) kids.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    for (const k of kids) walk(k);
  };
  walk(engine.entityLayer);
  const at = order.indexOf(label);
  const inLabel = (c) => { for (let p = c; p; p = p.parent) if (p === label) return true; return false; };
  const over = at < 0 ? [] : order.slice(at + 1).filter((c) => !inLabel(c) && !c.children?.length && c.alpha !== 0).filter((c) => {
    const b = c.getBounds();
    return b.width > 0 && b.height > 0 && b.x < box.x + box.width && b.x + b.width > box.x && b.y < box.y + box.height && b.y + b.height > box.y;
  });
  return {
    text: label.text,
    layer: at >= 0 ? 'entity' : 'fx',
    box: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) },
    screen: { w: engine.renderer?.screen?.width || 0, h: engine.renderer?.screen?.height || 0 },
    over: over.map((c) => c.label || c.parent?.label || c.constructor?.name || 'sprite'),
  };
}

/* -------------------------------------------------------------- feature */

export const glitchmasTreeFeature = {
  id: GLITCHMAS_TREE_ID,

  init(engine) {
    engineRef = engine;
    refreshSeason(engine, true);
    ensureJob(engine);
    exposeQA('groddleTree', {
      state: () => ({ season: { ...season }, job: registered, scale, ...standing(), lights: lightsOn(daylight(), { litAt }), art: artSet, view: Boolean(view), litAt, daylight: daylight(), camera: { look: lookSet?.y || 0, side: lookSet?.x || 0, anchor: feetBase, moment: Date.now() < lookUntil, edges: viewEdges(engine), night: view?.night ? { ...view.night.want, shade: Math.round(view.night.shade.alpha * 100) / 100, pool: Math.round(view.night.pool.alpha * 100) / 100 } : null } }),
      stage: (n) => qaStage(engine, n),
      give: (rid, n) => qaGive(engine, rid, n),
      fill: () => qaFill(engine),
      skip: () => Boolean(registered && projectApi.qaRow?.(engine, registered, { readyAt: 0 })),
      date: (text) => qaDateSet(engine, text),
      art: (set) => qaArt(engine, set),
      time: (phase) => qaTime(engine, phase),
      reset: () => qaReset(engine),
      panel: () => openPanel(engine),
      classes: () => TREE_CLASSES,
      // Slice 2.
      keepsake: (lit = true, year = season.key.split(':')[1] || '2026') => grantKeepsake(engine, { year, lit }),
      forgetKeepsake: () => { kept = {}; lastKeepsake = ''; publish(engine); return true; },
      admire: () => admire(engine),
      forgetAdmire: () => { admiredDay = ''; publish(engine); return true; },
      lighters: (list) => { if (Array.isArray(list)) { qaTops = true; lighters = normalizeLighters(list); helpers = Math.max(helpers, lighters.length); sig = ''; redraw(engine); } return topHelpers(engine); },
      now: () => treeNow(),
      // Slice 3.
      hung: (list) => { if (Array.isArray(list)) { qaHung = true; hung = normalizeHung(list); hungAll = hung.length; sig = ''; redraw(engine); } return hungHere(engine); },
      tag: (i, kind = 'hung') => { const sp = (kind === 'top' ? view?.tops : view?.ornaments)?.[i]; showTag(engine, sp); return tag?.text?.visible ? tag.text.text : ''; },
      boardLabel: () => boardLabelCover(engine),
      go: () => qaGo(engine, true),
      point: (i, kind = 'hung') => { const sp = (kind === 'top' ? view?.tops : view?.ornaments)?.[i]; if (!sp) return null; const b = sp.getBounds(); const c = engine.canvas || document.querySelector('canvas'); const r = c?.getBoundingClientRect?.(); const k = r && engine.renderer?.screen?.width ? r.width / engine.renderer.screen.width : 1; return { cx: (b.x + b.width / 2) * k, cy: (b.y + b.height / 2) * k }; },
    });
  },

  onStreetEnter(street, engine) {
    refreshSeason(engine, true);
    watch(engine);
    ensureJob(engine);
    spawnTree(engine);
    const stand = engine.param?.('glitchmastree');
    if (standParam(stand) != null && !multiplayer(engine)) qaStage(engine, standParam(stand));
    if (qaWanted(engine)) openPanel(engine);
  },

  onStreetClear(engine) {
    if (tag?.text && !tag.text.destroyed) tag.text.destroy();
    tag = null;
    clearTree(engine);
  },

  onTick(dtMs, now, engine) {
    watch(engine);
    if (tag?.until && Date.now() > tag.until) hideTag(engine);
    if (refreshSeason(engine)) {
      ensureJob(engine);
      if (engine.street) spawnTree(engine);
    }
    if (!registered && season.on) ensureJob(engine);
    if (registered && !view && onTreeStreet(engine) && engine.street) spawnTree(engine);
    redraw(engine);
    tickNight(dtMs);
    if (view && onTreeStreet(engine)) tickCamera(engine);
    if (engine.started) tellStages(engine);
    if (panel && now % 1000 < dtMs + 1) renderPanel(engine);
  },

  /**
   * game.js worldPress, before it picks the street's thing: a finger's tap on a named ornament shows
   * whose it is for a moment and takes the tap (chat 12-19: on a phone the tree's menu opened over it).
   * `tap` is { x, y } in the renderer's px and its pointerType; null leaves the tap to the street.
   */
  worldTap(tap, engine) {
    if (tap?.pointerType !== 'touch' || !view) return null;
    const sp = ornamentAt(Number(tap.x), Number(tap.y));
    if (!sp) return null;
    showTag(engine, sp, 2500);
    return true;
  },

  /** calendar-feature: the Glitchmas row's line about the tree (null out of season). */
  glitchmasTreeLine() {
    return treeNow()?.line || null;
  },

  /** game.js's hub Map: a pin on the tree's street ({ label, icon }), null elsewhere or out of season. */
  mapEventPin(tsid) {
    const t = treeNow();
    if (!t || String(tsid || '').replace(/^L/, 'G') !== TREE_STREET) return null;
    return { label: t.pin, icon: treeArt(artSet).star(t.stage >= 3) };
  },

  /** The Map's card while the season runs: where the tree is, how it stands, and the way there. */
  mapCards(engine) {
    const t = treeNow();
    if (!t || typeof document === 'undefined') return [];
    if (!document.getElementById('xmas-map-css')) {
      const css = document.createElement('style');
      css.id = 'xmas-map-css';
      // The street projects' Map card's look (street-jobs-feature .sj-map-card), in the design tokens.
      css.textContent = '.xmas-map-card{display:flex;gap:var(--sp-4);align-items:center;margin:0 0 var(--sp-4);background:var(--c-cream-99b);border:1px solid var(--c-gold-84b);border-radius:var(--radius-md);padding:.45rem var(--sp-5);font-size:var(--fs-sm);color:var(--c-umber-41)}'
        + '.xmas-map-card img{width:28px;height:28px;object-fit:contain;flex:none}.xmas-map-card div{flex:1}.xmas-map-card strong{display:block;font-size:var(--fs-md);color:var(--c-umber-33)}'
        + '.xmas-map-card button{flex:none;font:inherit;font-weight:700;min-height:32px;padding:0 var(--sp-4);border-radius:var(--radius-sm);border:1px solid var(--c-gold-84b);background:var(--surface-bright);color:var(--c-umber-33);cursor:pointer}';
      document.head.append(css);
    }
    const card = document.createElement('section');
    card.className = 'xmas-map-card';
    card.dataset.xmasMap = String(t.stage);
    const img = document.createElement('img');
    img.src = treeArt(artSet).star(t.stage >= 3);
    img.alt = '';
    img.width = 28;
    img.height = 28;
    const text = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = TREE_TEXT.title;
    const span = document.createElement('span');
    span.textContent = t.line;
    text.append(strong, span);
    card.append(img, text);
    if (!onTreeStreet(engine)) {
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = TREE_TEXT.mapWay;
      go.dataset.xmasWay = '';
      go.addEventListener('click', () => engine.query?.('mapRoute', 'set', { to: TREE_STREET, source: 'player' }, engine));
      card.append(go);
    }
    return [card];
  },

  verbsFor(target, engine) {
    if (!view) return null;
    if (view.board && target === view.board) {
      return [{ id: 'open', label: TREE_TEXT.contribute, sort: 10, enabled: Boolean(registered), energy: 0, durationMs: 0 }];
    }
    if (target === view.look) {
      const st = standing();
      const verbs = [
        { id: 'look', label: TREE_TEXT.look, sort: 10, enabled: true, energy: 0, durationMs: 0 },
      ];
      // #1405: omit "Help with" once the tree is finished and lit (stage >= 3).
      if (st.stage < 3) {
        verbs.push({ id: 'open', label: TREE_TEXT.contribute, sort: 20, enabled: Boolean(registered), energy: 0, durationMs: 0 });
      }
      // Slice 2: Admire the lit tree, +11 mood once a game day.
      if (st.stage >= 3) {
        const due = admireDue(admiredDay, getGameDayKey());
        verbs.unshift({ id: 'admire', label: TREE_TEXT.admire, tooltip: due ? TREE_TEXT.admireTip(ADMIRE_MOOD) : TREE_TEXT.admiredAgain, sort: 5, enabled: true, primary: true, energy: 0, durationMs: 0 });
        // #1331 (Austin 2026-12-15): anyone who missed the lighting can still take 1 free Glitchmas Tree + String of Lights.
        const yr = treeYear(jobId || registered);
        if (yr && keepsakeDue({ helped: true, kept, year: yr })) {
          verbs.push({ id: 'claim_tree', label: TREE_TEXT.claim, tooltip: TREE_TEXT.claimTip, sort: 8, enabled: true, energy: 0, durationMs: 0 });
        }
      }
      return verbs;
    }
    return null;
  },

  runVerb(target, verbId, engine) {
    if (!view) return false;
    const onBoard = Boolean(view.board && target === view.board);
    if (!onBoard && target !== view.look) return false;
    if (verbId === 'open') return projectApi.open(engine, registered), true;
    if (verbId === 'look') {
      lookUntil = Math.max(lookUntil, Date.now() + LOOK_MS);
      const st = standing();
      say(engine, treeLookText(st.stage, lightsOn(daylight(), { litAt }), st.bulbs, topHelpers(engine), multiplayer(engine) ? helpers : topHelpers(engine).length));
      return true;
    }
    if (verbId === 'admire') return admire(engine), true;
    if (verbId === 'claim_tree') {
      const yr = treeYear(jobId || registered);
      if (!yr || standing().stage < 3) return false;
      if (multiplayer(engine)) {
        liveClient(engine)?.send?.('project_tree_claim', {});
      } else {
        grantKeepsake(engine, { year: yr, lit: true, badge: false, text: TREE_TEXT.keepsakeVisitor });
      }
      return true;
    }
    return false;
  },

  save() {
    return { told, litAt, kept, admiredDay };
  },

  restore(slice, engine) {
    const s = slice && typeof slice === 'object' ? slice : {};
    told = s.told && typeof s.told === 'object' ? { ...s.told } : {};
    litAt = Math.max(0, Math.floor(Number(s.litAt) || 0));
    kept = s.kept && typeof s.kept === 'object' ? Object.fromEntries(Object.entries(s.kept).filter(([y, v]) => /^\d{4}$/.test(y) && v === true)) : {};
    admiredDay = typeof s.admiredDay === 'string' ? s.admiredDay.slice(0, 16) : '';
    if (engine) refreshSeason(engine, true);
  },
};

export const _test = { local, standing: () => standing(), qaStages: QA_STAGES };
void engineRef;
