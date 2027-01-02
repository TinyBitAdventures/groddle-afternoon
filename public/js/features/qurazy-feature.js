/**
 * G260: your Qurazy quoin on a street's Qurazy marker. Rules: js/qurazy.js
 * (GameServerJS locations/location.js 200-265, 731-760).
 *
 * - Which streets: the 1,306 archived locations whose item list holds a
 *   "Qurazy marker" (js/qurazy-markers.js, five with two). The markers' own
 *   x/y were never archived, so each marker takes a stable spot from the
 *   street planner on the recovered platforms (the `qurazy` group, asked for
 *   after every other group so nothing else moves).
 * - Entering rolls once a game day per street: always on a first visit, then
 *   0.1 to 0.7 by how long since your last visit, 0 if one was here today,
 *   yesterday or the day before, 0 after 5 today; Max Luck always places one.
 *   The quoin is the ordinary Qurazy: the level table reward, outside the
 *   daily quoin limit (js/quoins.js collectQuoin).
 * - Leaving the street drops one you did not grab (onPlayerExit 1008-1014).
 *   A reload is a reconnect: the same Qurazy is still where it was.
 * - Distant End's own script sets one in its light (eventQuoin, asked by location-events-feature):
 *   once a game day and within the five, no banner (the source has none there).
 * - Not on Gentle Island (newxp-feature places its scripted Qurazies,
 *   newbie_island.js) or in races, rooms and other transient instances.
 *
 * QA: &qurazy=off (no roll), &qurazy=force (as Max Luck), &qurazyrng=<0-1>
 * (fixed roll), &qurazyreset=1 (forget the day's rolls and finds),
 * &qurazydemo=near|collect (stand beside it, or on it). Canvas data:
 * qurazyMarkers, qurazyRoll (`spawn|miss|skip:reason:chance`), qurazyLive
 * (`x,y` or empty), qurazyFoundToday, qurazyCollected.
 */

import { GENTLE_ISLAND_TSIDS, isNewxpSceneTsid } from '../newxp.js?v=da65876b';
import { qurazyMarkersFor } from '../qurazy-markers.js?v=f7a8124b';
import { OVERLAY_FADE, loadOverlayManifest, overlayPlacement, playVectorOverlay } from '../overlay-art.js?v=41a46319';
import {
  QURAZY_EVENT_STREETS,
  QURAZY_SPAWN_LINE,
  createQurazyState,
  eventQurazy,
  qurazyDayIndex,
  qurazyFoundToday,
  rollQurazy,
  rollQurazyDay,
} from '../qurazy.js?v=f5bb6554';

export const QURAZY_FEATURE_ID = 'qurazy';
export const QURAZY_PLACEMENT_GROUP = 'qurazy';

/** How far a small coin's middle is over its item's foot on Distant End (half its 45 px tile at item_scale .393). */
const EVENT_COIN_UP = 9;

let st = createQurazyState();
/** The Qurazy sprite placed this session (null when none is out). */
let liveQuoin = null;
/** True from load until the first street is built: that entry is a reconnect. */
let reconnecting = true;
let lastRoll = '';
let collected = 0;
/** QA &qurazydemo: where to stand once the boot has placed the avatar. */
let demo = null;

function params() {
  try {
    return new URLSearchParams(globalThis.location?.search || '');
  } catch {
    return new URLSearchParams('');
  }
}

/** A street the roll runs on (not the island, not a newxp scene). */
export function qurazyStreetEligible(tsid) {
  const key = String(tsid || '');
  return Boolean(key) && !GENTLE_ISLAND_TSIDS.includes(key) && !isNewxpSceneTsid(key) && qurazyMarkersFor(key) > 0;
}

function fixedRng() {
  const raw = params().get('qurazyrng');
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? () => Math.max(0, Math.min(1, n)) : null;
}

function publish(engine) {
  if (typeof engine?.setData !== 'function') return;
  engine.setData('qurazyMarkers', qurazyMarkersFor(engine.streetTsid));
  engine.setData('qurazyRoll', lastRoll);
  engine.setData('qurazyLive', st.live ? `${Math.round(st.live.x)},${Math.round(st.live.y)}` : '');
  engine.setData('qurazyFoundToday', qurazyFoundToday(st));
  engine.setData('qurazyCollected', collected);
}

function markerSpot(engine, index) {
  const points = engine.placement(QURAZY_PLACEMENT_GROUP) || [];
  // #2317 (Yen): in Naraka (hub 40), croaked players are Pooped/Super Pooped (jump: 0.5 = 1/4 jump height),
  // so avoid spawning Qurazy quoins on high floating ledges unreachable without full Triple Jump.
  if (String(engine?.street?.hubId || '') === '40' && Array.isArray(engine?.platforms) && engine.platforms.length) {
    let maxFloorY = -Infinity;
    for (const p of engine.platforms) {
      if (!p || (p.pcPerm !== undefined && p.pcPerm !== -1 && p.pcPerm !== 0)) continue;
      if (Number.isFinite(p.y1)) maxFloorY = Math.max(maxFloorY, p.y1);
      if (Number.isFinite(p.y2)) maxFloorY = Math.max(maxFloorY, p.y2);
    }
    if (Number.isFinite(maxFloorY)) {
      const lowPoints = points.filter((pt) => Number.isFinite(pt?.y) && maxFloorY - pt.y <= 220);
      if (lowPoints.length) {
        const picked = lowPoints[index % lowPoints.length] || lowPoints[0];
        return { x: picked.x, y: picked.y };
      }
      const quoinSpots = (engine.placement('quoins') || []).filter((pt) => Number.isFinite(pt?.y) && maxFloorY - pt.y <= 220);
      if (quoinSpots.length) {
        const picked = quoinSpots[index % quoinSpots.length] || quoinSpots[0];
        return { x: picked.x, y: picked.y };
      }
    }
  }
  const point = points[index] || points[0];
  if (point) return { x: point.x, y: point.y };
  // The planner ran out of room: above the street's last natural quoin spot.
  const quoinSpots = engine.placement('quoins') || [];
  const last = quoinSpots[quoinSpots.length - 1];
  return last ? { x: last.x, y: last.y - 80 } : null;
}

function placeQurazy(engine, spot) {
  const q = engine.spawnQuoin?.(spot, 'qurazy', { phaseIndex: 0 });
  if (!q) return null;
  q.qurazyMarker = true;
  // Distant End draws its items small (its G*.xml physics item_scale .393), its Qurazy too in a 2012 film.
  const small = QURAZY_EVENT_STREETS.includes(engine.streetTsid) ? Number(engine.street?.physics?.setting?.item_scale) : 0;
  if (small > 0) {
    q.baseScale = small;
    q.scale?.set?.(small);
  }
  liveQuoin = q;
  return q;
}

/**
 * location.js 746-756: announce_vp_overlay o_qurazy_quoin_overlay, 10 s,
 * x 50%, top_y -5%, fade_out_sec 3 (scale_to_stage leaves a SWF at 1:1:
 * InWindowAnnouncementOverlay.as 177), Tiny Speck's own art (tools/overlay-art,
 * G251) on the 960-wide viewport. The toast stands in if it cannot load.
 */
export const QURAZY_OVERLAY = Object.freeze({ key: 'o_qurazy_quoin_overlay', durationMs: 10000, x: 0.5, topY: -0.05, fadeOutMs: 3000 });

/** Space between the street-name pill and the banner's drawn top, in screen px. */
export const QURAZY_PILL_GAP = 6;

/**
 * G274: the banner's top_y, moved down only as far as the street-name pill
 * needs. The client had no pill there (its location name sat in the HUD
 * above the viewport), so at the source's -5% the banner's drawn top (the
 * stage top plus the art box's top, overlayPlacement in overlay-art.js) lands
 * right on the remake's own chrome. Size, timing, fades and x stay the source's.
 * `pillBottom` is in px from the viewport's top; null (no pill) keeps -5%.
 */
export function qurazyBannerTopY({ height, scale = 1, boxTop = 0, pillBottom = null, gap = QURAZY_PILL_GAP, topY = QURAZY_OVERLAY.topY }) {
  if (!(height > 0) || !Number.isFinite(pillBottom)) return topY;
  const drawnTop = height * topY + boxTop * scale;
  const want = pillBottom + gap;
  return drawnTop >= want ? topY : (want - boxTop * scale) / height;
}

/**
 * G927 (#456): what stands under the top bar where the banner lands. Upright on a phone the route card
 * (js/features/map-routes-feature.js .route-gps, G860) and the quest step line (js/ui/quest-pin-button.js,
 * while it is out) sit below the street-name pill, and the banner lay over them; it goes under the lowest.
 */
export const QURAZY_CLEAR_OF = Object.freeze(['#street-nameplate', '.route-gps', '#quest-pins-btn[data-line="on"] .qpb-line']);

/**
 * PURE (G927): the lowest bottom edge among the shown boxes ({ left, right, top, bottom, width, height },
 * any one px space) that share columns with `span` ({ left, right }; null: every box), or null when none.
 * A route card off to the side of a wide window never meets the banner, so it moves nothing.
 */
export function lowestBottomOver(rects, span = null) {
  let low = null;
  for (const r of rects || []) {
    if (!r?.width || !r.height) continue;
    if (span && !(r.left < span.right && r.right > span.left)) continue;
    if (low === null || r.bottom > low) low = r.bottom;
  }
  return low;
}

/** The lowest of QURAZY_CLEAR_OF's bottom edges over the banner's columns, in px from the viewport canvas's top, or null. */
function chromeBottomIn(c, span) {
  const rects = QURAZY_CLEAR_OF.map((sel) => document.querySelector(sel)?.getBoundingClientRect());
  const low = lowestBottomOver(rects, span);
  return low === null ? null : low - c.top;
}

/**
 * G297: the banner's drawn box (the art box, as overlayPlacement and
 * playVectorOverlay place it) in the px of `rect`'s parent (#game-root):
 * { left, top, right, bottom }.
 */
export function qurazyBannerBox(meta, rect, { x = QURAZY_OVERLAY.x, topY = QURAZY_OVERLAY.topY, scale = 1 } = {}) {
  if (!meta?.stage || !meta?.box || !rect) return null;
  const at = overlayPlacement(meta, rect.width * x, rect.height * topY + (meta.stage[1] * scale) / 2, scale);
  const left = rect.left + at.left;
  const top = rect.top + at.top;
  return { left, top, right: left + at.width, bottom: top + at.height };
}

/** True when two { left, top, right, bottom } boxes share any area. */
export function boxesOverlap(a, b) {
  return Boolean(a && b) && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * G297 then NOTIFY (UI audit 2026-10-29): while the banner is up its art box is a reserved zone
 * (engine.reserveZone, js/notify-view.js), in #game-root px: the notices move down under it and
 * the Enter hint and speech bubbles keep off it. The zone goes with the canvas.
 */
export const QURAZY_ZONE = 'qurazy-banner';

/**
 * PURE (routecard 2026-12-11): how far the banner's canvas moves from where it started (`topY0`, a
 * fraction of the stage height) so its drawn top stays under the chrome it clears (QURAZY_CLEAR_OF)
 * as that chrome is now: the route card opens from its chip, gains its hop chips or its legs, folds.
 * The banner never rises above the source's top_y (qurazyBannerTopY). In px.
 */
export function qurazyBannerShift({ height, scale = 1, boxTop = 0, pillBottom = null, topY0 }) {
  if (!(height > 0) || !Number.isFinite(topY0)) return 0;
  return (qurazyBannerTopY({ height, scale, boxTop, pillBottom }) - topY0) * height;
}

/**
 * G297 + routecard (2026-12-11): while the banner is up it keeps clear of the chrome under the top bar
 * (G927) every frame, not only where that chrome stood when it started: on an upright phone the route
 * card opened from its chip (or its legs opened) under a banner placed for the chip, and lay under it.
 * Its reserved zone moves with it, so the notices stay under both.
 */
function followChrome(engine, canvas, box, place) {
  const reserve = typeof engine?.reserveZone === 'function';
  let shift = null;
  const step = () => {
    if (!canvas.isConnected) {
      if (reserve && box) engine.reserveZone(QURAZY_ZONE, null);
      return;
    }
    const now = Math.round(place.shift());
    if (now !== shift) {
      shift = now;
      canvas.style.top = `${place.top + now}px`;
      engine.setData?.('qurazyOverlayShift', String(now));
      if (reserve && box) engine.reserveZone(QURAZY_ZONE, { ...box, top: box.top + now, bottom: box.bottom + now });
    }
    setTimeout(step, 120);
  };
  step();
}

/** Bumped when a banner starts or is stopped, so a stopped one does not report "done". */
let bannerRun = 0;
/** A banner is playing or loading (G309: overlay-art may cancel it before onStreetClear runs). */
let bannerLive = false;

/**
 * G320: the start card (#overlay .card) is up while the first street loads, and the banner played
 * over it: it waits for the card to close (engine.started), in multiplayer and, since Austin's
 * solo play of 2026-10-28 (the banner sat on the welcome card after a reload), in solo too.
 */
function afterStartCard(engine, run) {
  if (engine.started !== false) return Promise.resolve(true);
  engine.setData?.('qurazyOverlay', 'held');
  return new Promise((resolve) => {
    const poll = () => {
      if (run !== bannerRun) resolve(false);
      else if (engine.started === false) setTimeout(poll, 200);
      else resolve(true);
    };
    poll();
  });
}

async function showSpawnOverlay(engine) {
  const run = ++bannerRun;
  if (!(await afterStartCard(engine, run)) || run !== bannerRun) return;
  const root = typeof document === 'undefined' ? null : document.getElementById('game-root');
  const stageCanvas = root?.querySelector('canvas:not(.overlay-art):not(.lonely-fireworks):not(.lonely-portrait)');
  const c = stageCanvas?.getBoundingClientRect();
  if (!c?.width) {
    engine.toast?.(QURAZY_SPAWN_LINE);
    return;
  }
  const r = root.getBoundingClientRect();
  const rect = { left: c.left - r.left, top: c.top - r.top, width: c.width, height: c.height };
  // CSS px per game px: the view follows the window (g458; game.js writes its width on the canvas).
  const scale = c.width / (Number(stageCanvas.dataset?.viewWidth) || 960);
  // The art box (overlays.json); playVectorOverlay reads the same cached manifest.
  const meta = await loadOverlayManifest().then((m) => m?.[QURAZY_OVERLAY.key] || null, () => null);
  if (run !== bannerRun) return;
  const boxTop = meta?.box?.[1] ?? 0;
  // The banner's columns (its x is the source's; top_y moves it up and down only), in viewport px.
  const across = qurazyBannerBox(meta, rect, { scale });
  const span = across ? { left: across.left + r.left, right: across.right + r.left } : null;
  const topY = qurazyBannerTopY({ height: c.height, scale, boxTop, pillBottom: chromeBottomIn(c, span) });
  engine.setData?.('qurazyOverlay', 'playing');
  engine.setData?.('qurazyOverlayTopY', String(Math.round(topY * 1000) / 1000));
  const box = qurazyBannerBox(meta, rect, { topY, scale });
  // playVectorOverlay adds its canvas once the frames load: watch for it (3 s at most).
  const t0 = Date.now();
  const watch = () => {
    if (run !== bannerRun || Date.now() - t0 > 3000) return;
    const canvas = root.querySelector('canvas.qurazy-overlay');
    if (canvas) {
      followChrome(engine, canvas, box, {
        top: rect.top,
        shift: () => qurazyBannerShift({ height: c.height, scale, boxTop, pillBottom: chromeBottomIn(stageCanvas.getBoundingClientRect(), span), topY0: topY }),
      });
    } else requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  bannerLive = true;
  playVectorOverlay(root, QURAZY_OVERLAY.key, {
    rect,
    x: QURAZY_OVERLAY.x,
    topY,
    scale,
    durationMs: QURAZY_OVERLAY.durationMs,
    fade: { inMs: OVERLAY_FADE.inMs, outMs: QURAZY_OVERLAY.fadeOutMs },
    loop: false,
    className: 'overlay-art qurazy-overlay',
  }).then((ok) => {
    if (run !== bannerRun) return;
    bannerLive = false;
    // null: a street change cancelled it (overlay-art cancelAllOverlays, G309).
    if (ok === null) {
      engine.setData?.('qurazyOverlay', 'stopped');
      return;
    }
    engine.setData?.('qurazyOverlay', ok ? 'done' : 'missing');
    if (!ok) engine.toast?.(QURAZY_SPAWN_LINE);
  });
}

function standBeside(engine, mode) {
  const player = engine.player;
  if (!player || !liveQuoin) return;
  const onIt = mode === 'collect';
  player.x = liveQuoin.x - (onIt ? 0 : 70);
  player.y = liveQuoin.baseY + (onIt ? 28 : 58);
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
}

export const qurazyFeature = {
  id: QURAZY_FEATURE_ID,

  placementGroups(population, street) {
    const count = qurazyStreetEligible(street?.tsid) ? qurazyMarkersFor(street.tsid) : 0;
    return count ? [{ key: QURAZY_PLACEMENT_GROUP, count, clearance: 40 }] : [];
  },

  onStreetEnter(street, engine) {
    const tsid = street?.tsid || engine.streetTsid;
    const wasReconnect = reconnecting;
    reconnecting = false;
    liveQuoin = null;
    const p = params();
    const mode = String(p.get('qurazy') || '').toLowerCase();
    const now = Date.now();
    const today = qurazyDayIndex(now);
    rollQurazyDay(st, today);
    const markers = qurazyMarkersFor(tsid);

    // A reload on the street you left it on: the same Qurazy waits for you.
    if (wasReconnect && st.live && st.live.tsid === tsid && st.live.day === today && mode !== 'off') {
      placeQurazy(engine, st.live);
      lastRoll = 'spawn:reconnect:1';
    } else {
      st.live = null;
      if (mode === 'off') {
        lastRoll = 'skip:off:0';
      } else if (!qurazyStreetEligible(tsid) || engine.transientInstance?.()) {
        lastRoll = `skip:${markers ? 'not_here' : 'no_marker'}:0`;
      } else if (engine.query?.('arrivalQuiet', engine) === true) {
        // G339: the street under the tutorial's clouds; nothing is rolled, so the day's roll waits.
        lastRoll = 'skip:tutorial:0';
      } else {
        const roll = rollQurazy(st, {
          tsid,
          markers,
          visitsBefore: engine.streetVisitsBefore?.(tsid) ?? 0,
          lastVisits: engine.streetLastVisits?.() || {},
          maxLuck: mode === 'force' || Boolean(engine.hasBuff?.('max_luck')),
          rng: fixedRng() || Math.random,
          now,
        });
        const chance = Math.round(roll.chance * 100) / 100;
        lastRoll = `${roll.spawn ? 'spawn' : roll.rolled ? 'miss' : 'skip'}:${roll.reason}:${chance}`;
        const spot = roll.spawn ? markerSpot(engine, roll.markerIndex) : null;
        if (spot && placeQurazy(engine, spot)) {
          st.live = { tsid, day: today, x: spot.x, y: spot.y };
          // NOTIFY: the banner says it; the line goes to the Activity log only (a notice too said it twice).
          if (engine.notify) engine.notify.moment(QURAZY_SPAWN_LINE);
          else engine.pushActivity?.(QURAZY_SPAWN_LINE);
          showSpawnOverlay(engine);
        }
      }
    }
    const demoMode = String(p.get('qurazydemo') || '').toLowerCase();
    demo = demoMode && liveQuoin ? { mode: demoMode, at: now + 600 } : null;
    engine.save?.();
    publish(engine);
  },

  /**
   * A street's event script sets down a quoin ({ x, y, props }, world px; location-events-feature.js):
   * true when it is now out. Only the Qurazies of QURAZY_EVENT_STREETS; it hangs in the middle of the
   * street's light (a 2012 film, lyplj2QqWQg 1:01), as `y` is an item's foot. Kept as `live`, so a
   * reload finds it where it was and leaving drops it, like any other.
   */
  eventQuoin(fx, engine) {
    const tsid = engine.streetTsid;
    if (fx?.props?.type !== 'qurazy' || liveQuoin || !engine.street?.bounds) return false;
    if (engine.transientInstance?.() || String(params().get('qurazy') || '').toLowerCase() === 'off') return false;
    const now = Date.now();
    const res = eventQurazy(st, { tsid, now });
    lastRoll = `${res.spawn ? 'spawn' : 'skip'}:${res.reason}:${res.spawn ? 1 : 0}`;
    if (res.spawn) {
      // spawnQuoin hangs a coin 58 px over its spot.
      const spot = { x: fx.x - engine.street.bounds.l, y: fx.y - engine.street.bounds.t - EVENT_COIN_UP + 58 };
      st.live = { tsid, day: qurazyDayIndex(now), x: spot.x, y: spot.y };
      placeQurazy(engine, spot);
      engine.save?.();
    }
    publish(engine);
    return res.spawn;
  },

  onStreetClear(engine) {
    // onPlayerExit: one you did not grab is gone. The boot's first clear
    // comes before the reconnect check, so it keeps the saved one.
    if (!reconnecting) st.live = null;
    liveQuoin = null;
    // G303, G311: the banner goes with the street (cancelAllOverlaysWeCan 193-215). It is a
    // playVectorOverlay, so game.js endStreetOverlays has already taken its canvas down, and its
    // reserved zone goes with the canvas (reserveBannerZone). One still waiting on the manifest
    // has not started its player yet: the run bump keeps it off the next street.
    bannerRun += 1;
    const wasLive = bannerLive;
    bannerLive = false;
    if (wasLive) engine?.setData?.('qurazyOverlay', 'stopped');
  },

  onTick(dtMs, now, engine) {
    if (demo && liveQuoin && Date.now() >= demo.at) {
      standBeside(engine, demo.mode);
      demo = null;
    }
    if (!liveQuoin) return;
    const list = engine.quoins || [];
    if (list.includes(liveQuoin)) return;
    // Grabbed (collectQuoin ran in the quoin loop): nothing waits here now.
    liveQuoin = null;
    st.live = null;
    collected += 1;
    engine.save?.();
    publish(engine);
  },

  save() {
    return {
      day: st.day,
      notFound: [...st.notFound],
      foundToday: { ...st.foundToday },
      lastFound: { ...st.lastFound },
      live: st.live ? { ...st.live } : null,
      totalSpawned: st.totalSpawned,
    };
  },

  restore(slice) {
    st = params().get('qurazyreset') === '1' ? createQurazyState() : createQurazyState(slice);
    reconnecting = true;
    liveQuoin = null;
  },
};

/** Tests: the live state and a clean slate. */
export function qurazyFeatureState() {
  return st;
}

export function resetQurazyFeatureForTests(seed = {}) {
  st = createQurazyState(seed);
  liveQuoin = null;
  reconnecting = true;
  lastRoll = '';
  collected = 0;
  demo = null;
}
