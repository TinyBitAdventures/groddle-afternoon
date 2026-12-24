/**
 * Cleanups in the world (lane upkeep, Austin 2026-12-17; rules and dirt in js/upkeep.js). The realtime server
 * runs one cleanup at a time as the featured project (upkeep.go) and says which: its hello's `upkeep`, then
 * {"t":"upkeep","job":id} to everyone when one starts or ends. This feature:
 * - lays the running cleanup's dirt into its street (or a tower's front and lobby) as the street is built
 *   (prepareStreet; runs after the apartment tower feature has put the tower's look in place);
 * - clears it a piece at a time as the cleanup comes along (the board's own rows: street-jobs-feature projectApi),
 *   each piece fading out once the progress passes its `clearAt`;
 * - builds the street again in place when a cleanup starts or ends there, so its board and dirt come or go.
 * The project itself (board, contributions, rewards, the featured line) is street-jobs-feature's (kind 'upkeep').
 *
 * QA (solo only, never saved): `?upkeepdemo=<id>&upkeepstage=0|1|2|3` (a tower's stages done; a street's 0 or 1) or
 * `&upkeepstage=0.5` shows that cleanup's dirt at that point, and offers it on its board. A tower's dirt is on its
 * restored look: add `&aptrestored=all`. Canvas data: upkeepDirt (`<id>:<shown>/<pieces>` on a cleanup's street, else '').
 * window.groddleUpkeep: state(), pieces() (each piece's screen spot), progress(p) (solo QA: move the dirt to p, 0..1).
 */
import { applyUpkeepDirt, qaUpkeep, setUpkeepRunning, upkeepDirt, upkeepForStreet, upkeepProgress, upkeepRunning } from '../upkeep.js?v=3b531a5b';
import { projectApi } from './street-jobs-feature.js?v=4a3f6182';

export const UPKEEP_FEATURE_ID = 'upkeep';

const CHECK_MS = 400;
const FADE_MS = 900;
let engineRef = null;
let bound = null;
let qa = null; // { id, progress } solo QA
let qaRead = false;
let shown = null; // { tsid, id, pieces: Map(id -> { clearAt, alpha }), progress }
let checkAt = 0;
const fading = new Map(); // deco id -> { spr, from, at }

function readQa(engine) {
  if (qaRead) return qa;
  qaRead = true;
  if (engine?.mode === 'multiplayer') return (qa = null);
  qa = qaUpkeep(engine?.param?.('upkeepdemo'), engine?.param?.('upkeepstage'));
  if (qa) setUpkeepRunning(qa.id);
  return qa;
}

/** Online: the realtime server's hello names the running cleanup, and a start or end is told to all. */
function bind(engine) {
  if (engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient') || null;
  if (!c || bound === c) return;
  bound = c;
  const follow = (me) => {
    if (typeof me?.upkeep === 'string') setUpkeepRunning(me.upkeep);
    checkAt = 0;
  };
  c.on('hello', follow);
  c.on('msg:upkeep', (msg) => {
    setUpkeepRunning(typeof msg?.job === 'string' ? msg.job : '');
    checkAt = 0;
  });
  if (c.me) follow(c.me);
}

/** How clean the running cleanup is, 0..1, from the board's rows (QA: the param). */
function progressOf(id) {
  if (qa && qa.id === id) return qa.progress;
  const job = projectApi.catalog()?.jobs?.[id];
  const status = projectApi.status(id);
  if (!job || !status) return 0;
  return upkeepProgress(status, projectApi.percent(id), job.phases?.length || 1);
}

/** Show or hide each piece for `progress`, fading out the ones it has passed. */
function follow(engine, progress, { instant = false } = {}) {
  const views = engine?.decoViews;
  if (!shown || !views) return;
  shown.progress = progress;
  const now = Date.now();
  let on = 0;
  for (const [id, p] of shown.pieces) {
    const spr = views.get(id);
    if (!spr || spr.destroyed) continue;
    const want = progress < p.clearAt;
    if (want) on += 1;
    if (want) {
      fading.delete(id);
      spr.visible = true;
      spr.alpha = p.alpha;
    } else if (spr.visible && !fading.has(id)) {
      if (instant) spr.visible = false;
      else fading.set(id, { spr, from: spr.alpha, at: now });
    }
  }
  engine.setData?.('upkeepDirt', `${shown.id}:${on}/${shown.pieces.size}`);
}

function stepFades(now) {
  for (const [id, f] of fading) {
    if (f.spr.destroyed) {
      fading.delete(id);
      continue;
    }
    const k = Math.min(1, (now - f.at) / FADE_MS);
    f.spr.alpha = f.from * (1 - k);
    if (k >= 1) {
      f.spr.visible = false;
      fading.delete(id);
    }
  }
}

async function rebuildHere(engine) {
  const tsid = engine.streetTsid;
  shown = null;
  return engine.enter?.(tsid, { spawnX: engine.player?.x, spawnY: engine.player?.y, useTransition: false, quiet: true });
}

export const upkeepFeature = {
  id: UPKEEP_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    bound = null;
    qaRead = false;
    readQa(engine);
    bind(engine);
    if (typeof window !== 'undefined') {
      window.groddleUpkeep = {
        state: () => ({ running: upkeepRunning(), shown: shown ? { tsid: shown.tsid, id: shown.id, progress: shown.progress, pieces: shown.pieces.size } : null, qa }),
        // Each piece of dirt on this street: its deco id, art, where it is on the screen (CSS px) and whether it shows.
        pieces: () => [...(shown?.pieces?.keys() || [])].map((id) => {
          const spr = engineRef?.decoViews?.get(id);
          const at = spr && !spr.destroyed && spr.getGlobalPosition ? spr.getGlobalPosition() : null;
          return { id, sprite: spr?.label || '', x: at ? Math.round(at.x) : null, y: at ? Math.round(at.y) : null, visible: Boolean(spr?.visible && spr.worldVisible !== false) };
        }),
        progress: (p) => {
          if (!qa) return false;
          qa.progress = Math.max(0, Math.min(1, Number(p) || 0));
          checkAt = 0;
          return true;
        },
      };
    }
  },

  prepareStreet(street, engine) {
    engineRef = engine || engineRef;
    readQa(engineRef);
    bind(engineRef);
    fading.clear();
    const id = upkeepRunning();
    const here = id && upkeepForStreet(id, street?.tsid) ? id : '';
    // The street data is kept between visits: dirt from an earlier cleanup goes whenever this street has none now.
    const progress = here ? progressOf(here) : 0;
    applyUpkeepDirt(street, here, progress);
    if (!here) {
      shown = null;
      return;
    }
    const pieces = new Map(upkeepDirt(street, here).map((p) => [p.id, { clearAt: p.clearAt, alpha: Number.isFinite(p.alpha) ? p.alpha : 1 }]));
    shown = { tsid: street.tsid, id: here, pieces, progress };
  },

  onStreetEnter(street, engine) {
    if (!shown || shown.tsid !== street?.tsid) engine?.setData?.('upkeepDirt', '');
    else follow(engine, shown.progress, { instant: true });
    checkAt = 0;
  },

  onTick(_dt, now, engine) {
    bind(engine);
    if (fading.size) stepFades(Date.now());
    if (now < checkAt) return;
    checkAt = now + CHECK_MS;
    const tsid = engine.streetTsid;
    const id = upkeepRunning();
    const wanted = id && upkeepForStreet(id, tsid) ? id : '';
    const had = shown && shown.tsid === tsid ? shown.id : '';
    if (wanted !== had) {
      // A cleanup started or ended here: build the street again (its board, its dirt). Not mid-trip or over a card.
      if (engine.busy?.()) return;
      if (typeof document !== 'undefined' && document.querySelector('#award-screen:not([hidden])')) return;
      rebuildHere(engine);
      return;
    }
    if (!shown) return;
    const p = progressOf(shown.id);
    if (p !== shown.progress) follow(engine, p);
  },

  /** The cleanup running now ('' for none). */
  upkeepRunning: () => upkeepRunning(),
};
