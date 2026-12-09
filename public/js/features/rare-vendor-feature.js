/**
 * The Extremely Rare Items Vendor at night on Haqiq Cedony (#949, Austin 2026-12-04, ours; the rules
 * and the why are js/rare-vendor.js, inventions rare-vendor-night).
 *
 * He stands at RARE_VENDOR_SPOT while it is night on Ur's clock and is gone by day: solo the page's
 * clock decides (checked about once a second, so he comes and goes while you stand there); online the
 * realtime server's (rare_vendor.go: a frame on arrival, at dusk and at dawn), and until it has said so
 * he is not there. Buy opens store 25, the same store and items as the penalty cell's Smuggler
 * (quest-rooms/penalty.js), and the rare stock only he keeps (rare-vendor.js RARE_VENDOR_OFFERS: the
 * Stoot Barfield Pullstring Doll). A store of his left open at dawn closes.
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GDORIA62TLQ2HOH&streetx=3900&streety=760&timedemo=night
 * (solo, the clock hook: timedemo=night|dawn|day|dusk sets the hour he goes by, as it sets the sky);
 * &rarevendorautoplay=buy opens his store (rareVendorAutoplay: done, on js/autoplay-log.js). Canvas: rareVendor (here | gone | elsewhere),
 * rareVendorClock (local | demo | server), rareVendorAt (x,y), rareVendorShop (open).
 */

import {
  RARE_VENDOR_BUY_TOOLTIP,
  RARE_VENDOR_LABEL,
  RARE_VENDOR_OFFERS,
  RARE_VENDOR_SPOT,
  RARE_VENDOR_STREET,
  RARE_VENDOR_SUBTITLE,
  readRareVendorFrame,
  rareVendorHere,
} from '../rare-vendor.js?v=21bef582';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { timestampForGameHour } from '../game-day.js?v=1d62b128';
import { animated } from '../quest-rooms/kit.js?v=dd234bca';
import { ensureRareItems, rareStoreProfile, VENDOR_Z } from '../quest-rooms/penalty.js?v=6204a5ed';
import { landingY } from '../walk-surface.js?v=f19a4a70';

export const RARE_VENDOR_FEATURE_ID = 'rare-vendor';

/** penalty.js VENDOR / VENDOR_CLIPS: the 187 x 91 idle cells, 5 across, 109 frames (G276). */
const ART = 'assets/sprites/quest-rooms/penalty/vendor_idle.webp';
const IDLE = { cols: 5, count: 109, ax: 153 / 187, ay: 90 / 91 };
/** game.js DAMETIME_DEMO_HOURS: the hour ?timedemo= shows. */
const DEMO_HOURS = { night: 23, dawn: 6, day: 12, dusk: 19 };
const CHECK_MS = 1000;

const run = {
  vendor: null, // { sprite, target }
  server: null, // online: true | false | null (not said yet)
  client: null,
  lastCheck: -Infinity,
  shopOpen: false,
  autoplayDone: false,
  last: '',
};

function online(engine) {
  return engine?.mode === 'multiplayer';
}

/** Solo: the clock he goes by (the real one, or the hour ?timedemo= shows). */
function soloNow(engine) {
  const hour = DEMO_HOURS[String(engine?.param?.('timedemo') || '').toLowerCase()];
  return Number.isFinite(hour) ? timestampForGameHour(Date.now(), hour, 30) : Date.now();
}

function clockName(engine) {
  if (online(engine)) return 'server';
  return DEMO_HOURS[String(engine?.param?.('timedemo') || '').toLowerCase()] ? 'demo' : 'local';
}

function hereNow(engine) {
  return rareVendorHere(engine?.streetTsid, { now: soloNow(engine), online: online(engine), server: run.server });
}

/** His idle loop (tests swap in a plain object: rareVendorFeature._makeSprite). */
function idleSprite(engine) {
  return animated(engine.PIXI, ART, IDLE.cols, Math.ceil(IDLE.count / IDLE.cols), { count: IDLE.count, ax: IDLE.ax, ay: IDLE.ay, speed: 0.5 });
}

function spawn(engine) {
  if (run.vendor) return;
  const spr = (rareVendorFeature._makeSprite || idleSprite)(engine);
  spr.x = RARE_VENDOR_SPOT.x;
  spr.y = landingY(engine.platforms || [], RARE_VENDOR_SPOT.x, RARE_VENDOR_SPOT.y - 40) ?? RARE_VENDOR_SPOT.y;
  spr.scale.x = RARE_VENDOR_SPOT.facing;
  spr._worldHitW = 70;
  spr._worldHitH = 90;
  spr.zIndex = VENDOR_Z;
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: 'npc_rare_item_vendor',
    featureId: RARE_VENDOR_FEATURE_ID,
    label: RARE_VENDOR_LABEL,
    subtitle: RARE_VENDOR_SUBTITLE,
    sprite: spr,
  });
  run.vendor = { sprite: spr, target };
}

function despawn(engine) {
  const v = run.vendor;
  run.vendor = null;
  if (!v) return;
  engine?.unregister?.(v.target);
  if (!v.sprite.destroyed) v.sprite.destroy();
  if (run.shopOpen) {
    run.shopOpen = false;
    if (engine?.shopOpen?.()) engine.openShop?.(null);
  }
}

function publish(engine) {
  const state = engine?.streetTsid !== RARE_VENDOR_STREET ? 'elsewhere' : run.vendor ? 'here' : 'gone';
  const at = run.vendor ? `${Math.round(run.vendor.sprite.x)},${Math.round(run.vendor.sprite.y)}` : '';
  const key = `${state}|${at}|${run.shopOpen}|${clockName(engine)}`;
  if (key === run.last) return;
  run.last = key;
  engine?.setData?.('rareVendor', state);
  engine?.setData?.('rareVendorAt', at);
  engine?.setData?.('rareVendorClock', clockName(engine));
  engine?.setData?.('rareVendorShop', run.shopOpen ? 'open' : '');
}

/** Spawn or remove him to match the clock (or the server's word). */
function settle(engine) {
  if (engine?.streetTsid !== RARE_VENDOR_STREET) return;
  if (hereNow(engine)) spawn(engine);
  else despawn(engine);
  publish(engine);
}

function openStore(engine) {
  ensureRareItems();
  engine.openShop?.(rareStoreProfile(RARE_VENDOR_OFFERS));
  run.shopOpen = true;
  publish(engine);
}

function watchServer(engine) {
  if (run.client || !online(engine)) return;
  const c = engine.query?.('realtimeClient');
  if (!c?.on) return;
  run.client = c;
  c.on('msg:rare_vendor', (m) => {
    const f = readRareVendorFrame(m);
    if (!f) return;
    run.server = f.here;
    settle(engine);
  });
}

export const rareVendorFeature = {
  id: RARE_VENDOR_FEATURE_ID,

  onStreetEnter(_street, engine) {
    watchServer(engine);
    // Online, the word of a visit before this one is stale: wait for this arrival's frame.
    run.server = null;
    run.lastCheck = -Infinity;
    if (online(engine) && engine.streetTsid === RARE_VENDOR_STREET) run.client?.send?.('rare_vendor_sync', {});
    settle(engine);
  },

  onStreetClear() {
    // Street clear destroys the entity layer; only drop references.
    run.vendor = null;
    run.shopOpen = false;
    run.last = '';
  },

  onTick(_dtMs, now, engine) {
    if (engine.streetTsid !== RARE_VENDOR_STREET) return;
    if (run.shopOpen && !engine.shopOpen?.()) {
      run.shopOpen = false;
      publish(engine);
    }
    if (now - run.lastCheck >= CHECK_MS) {
      run.lastCheck = now;
      settle(engine);
    }
    if (!run.autoplayDone && run.vendor && engine.param?.('rarevendorautoplay') === 'buy') {
      run.autoplayDone = true;
      const log = autoplayLog(['open']);
      openStore(engine);
      log.step('open', run.shopOpen === true);
      engine.setData?.('rareVendorAutoplay', log.finish('done'));
    }
  },

  verbsFor(target) {
    if (!run.vendor || target !== run.vendor.target) return [];
    return [{ id: 'buy', label: 'Buy', tooltip: RARE_VENDOR_BUY_TOOLTIP, enabled: true, reason: '', durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (!run.vendor || target !== run.vendor.target) return false;
    if (verbId === 'buy') openStore(engine);
    return true;
  },

  /** Tests. */
  _makeSprite: null,
  _reset() {
    Object.assign(run, { vendor: null, server: null, client: null, lastCheck: -Infinity, shopOpen: false, autoplayDone: false, last: '' });
  },
  _state() {
    return { here: Boolean(run.vendor), server: run.server, shopOpen: run.shopOpen };
  },
};
