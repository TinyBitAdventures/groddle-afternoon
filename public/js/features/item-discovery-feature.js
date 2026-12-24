/**
 * "You discover a useful new item!" (report #861; rules and sources in js/item-discovery.js).
 *
 * The save keeps the items_collected record (the slice's itemsCollected: every class seen). The
 * feature watches the pack (engine.inv, the pack and its bags), so every path that puts an item in
 * it counts, as items_added did for every container the player held: picking up, making, buying,
 * rewards, trades, gifts and mail. A class seen once is never new again, so an item dropped and
 * picked back up is no discovery.
 *
 * A new class pays the Qurazy table's iMG for the player's level through grantMoodXp (stats_add_xp
 * with the mood bonus), the path every other client-side iMG reward takes; the ledger does not
 * count iMG, and a level the iMG reaches is credited as any other level-up. Then the card: one
 * Get Info window (engine.showItemDiscovery), queued behind the other screens (js/screen-queue.js);
 * new items that come while it waits or shows join it, the last on top, as the client's repeated
 * get_item_info did (GetInfoDialog.startFromServer). On Gentle Island without Encyclopeddling an
 * activity line instead.
 *
 * Telling old saves from new characters: stampOnce runs after the save loads (game.js) with the
 * classes held then (heldItemClasses). A slice without `stamped` takes them all as seen (Austin
 * 2026-12-01); a new character holds nothing, so its tutorial's items are its first discoveries.
 * On the page that made the stamp, what arrives before the start and in the 2 s after it counts as
 * held too (a new solo game's kit is packed into a Red Toolbox and Bigger Bags as it starts).
 *
 * QA: &discoverydemo=1 gives one item the save has never seen a few seconds after the start
 * (&discoveryitem=<class> picks it), =batch gives three at once (a card each, one OK each since
 * #1198; &discoveryitem=a,b,c names up to eight).
 * Other lanes' QA routes (any *demo / *autoplay param, unless discoverydemo is one) stay quiet: their items are recorded as
 * seen, with no iMG and no card, so their own numbers and screens hold (&discovery=on lifts it,
 * &discovery=off quiets any route). Canvas: itemDiscoveryStamped, itemDiscoverySeen,
 * itemDiscoveryLast (class:shown:iMG), itemDiscoveryCount, itemDiscoveryQuiet.
 */
import { itemName } from '../item-names.js?v=02574403';
import { ITEM_CATALOG, addItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { GENTLE_ISLAND_TSIDS } from '../newxp.js?v=9a7156c8';
import {
  discoveryActivity,
  discoveryOutcome,
  heldItemClasses,
  newClassesIn,
  normalizeDiscoveryState,
  normalizeSeen,
} from '../item-discovery.js?v=4ad58d00';

export const ITEM_DISCOVERY_FEATURE_ID = 'item-discovery';

/** How often the pack is looked at (ms). */
const SCAN_MS = 250;
/** The demo's items: never in the solo demo kit. */
const DEMO_ITEMS = Object.freeze(['cloud_11_smoothie', 'pickle', 'hot_pepper']);
const DEMO_DELAY_MS = 4000;
/**
 * When this page made the stamp (a save from before the record, or a new game), what the first
 * load still hands over as the game starts counts as held too: a solo game's demo kit and the
 * bags it is packed into (bags-feature migrate) arrive just as the player starts.
 */
const STAMP_GRACE_MS = 2000;

let stamped = false;
/** stampedNow: the stamp was made on this page; graceUntil: the end of its first-load window. */
let stampedNow = false;
let graceUntil = 0;
let seen = new Set();
/** suppressDiscovery(cls): the next arrival of that class pays but shows no card (stack.suppress_discovery). */
const suppressNext = new Map();
let sinceScan = 0;
let quiet = null;
let found = 0;
let last = '';
let demoAt = 0;
let demoDone = false;

function qaQuiet(engine) {
  if (quiet != null) return quiet;
  const mode = engine.param?.('discovery');
  if (mode === 'off') return (quiet = true);
  if (mode === 'on') return (quiet = false);
  const keys = typeof location === 'undefined' ? [] : [...new URLSearchParams(location.search).keys()];
  // Its own demo turns it on whatever else the route asks for (&streetdemo= to start elsewhere).
  quiet = !keys.includes('discoverydemo') && keys.some((key) => /demo$|autoplay$/.test(key));
  return quiet;
}

function publish(engine) {
  engine?.setData?.('itemDiscoveryStamped', stamped ? '1' : '0');
  engine?.setData?.('itemDiscoverySeen', String(seen.size));
  engine?.setData?.('itemDiscoveryCount', String(found));
  engine?.setData?.('itemDiscoveryLast', last);
  engine?.setData?.('itemDiscoveryQuiet', quiet ? '1' : '0');
}

function labelOf(cls) {
  return itemName(cls);
}

/** The player's place in the new player experience, for items_added's gates. */
function context(engine) {
  const tsid = String(engine.streetTsid || '');
  return {
    level: Number(engine.pc?.level) || 1,
    // has_done_intro: false while the tutorial runs (newxp-feature tutorialRunning).
    introDone: engine.query?.('tutorialRunning', engine) !== true,
    onIsland: GENTLE_ISLAND_TSIDS.includes(tsid),
    encyclopeddling: (engine.pc?.imaginationUpgrades || []).includes('encyclopeddling'),
  };
}

/** Look at the pack: every class in it not seen before is discovered now. */
export function scanForDiscoveries(engine) {
  if (!stamped || !engine?.inv) return [];
  return discover(engine, newClassesIn(engine.inv, seen));
}

/**
 * #950: an item that arrives and leaves the pack in the same frame is discovered all the same. A
 * Construction Tool piece whose bonus style roll hits moves to furniture storage straight away
 * (homes-feature bonusFurnitureUpgrade), before the pack scan sees it, and was never paid or
 * collected. Glitch counted every item a make created (inc_items.js 602-629 items_added).
 */
function discoverMade(engine, cls) {
  if (!stamped || !cls || seen.has(cls)) return [];
  if (stampedNow) {
    seen.add(cls);
    return [];
  }
  return discover(engine, [cls]);
}

function discover(engine, fresh) {
  if (!fresh.length) return [];
  const ctx = context(engine);
  const cards = [];
  const out = [];
  for (const cls of fresh) {
    seen.add(cls);
    const suppressed = (suppressNext.get(cls) || 0) > 0;
    if (suppressed) suppressNext.set(cls, suppressNext.get(cls) - 1);
    if (qaQuiet(engine)) {
      out.push({ cls, show: 'quiet', xp: 0 });
      continue;
    }
    const outcome = discoveryOutcome(cls, { ...ctx, suppressed });
    // stats_add_xp(xp, false): the mood bonus applies (js/mood-xp.js).
    const xp = outcome.pay > 0 && engine.pc ? grantMoodXp(engine.pc, outcome.pay) : 0;
    if (outcome.show === 'card') cards.push({ cls, xp });
    else if (outcome.show === 'activity') engine.pushActivity?.(discoveryActivity(labelOf(cls), xp));
    found += 1;
    last = `${cls}:${outcome.show}:${xp}`;
    out.push({ cls, show: outcome.show, xp });
  }
  if (out.some((r) => r.xp)) engine.updateHud?.();
  if (cards.length) engine.showItemDiscovery?.(cards);
  publish(engine);
  engine.save?.();
  return out;
}

function runDemo(engine) {
  const mode = String(engine.param?.('discoverydemo') || '');
  const pick = String(engine.param?.('discoveryitem') || '');
  // &discoveryitem= takes a list (a,b,c) for =batch: up to eight, a card each (#1198).
  const pool = (pick ? pick.split(',') : DEMO_ITEMS).filter((c) => /^[a-z0-9_]{1,64}$/.test(c));
  const unseen = pool.filter((c) => !seen.has(c));
  const give = (mode === 'batch' ? unseen.slice(0, pick ? 8 : 3) : unseen.slice(0, 1));
  for (const cls of give) {
    ensureItem(cls);
    addItem(engine.inv, cls, 1);
  }
  engine.refreshPack?.();
  engine.setData?.('itemDiscoveryDemo', give.join(',') || 'none');
}

export const itemDiscoveryFeature = {
  id: ITEM_DISCOVERY_FEATURE_ID,

  save() {
    return { stamped, itemsCollected: [...seen].sort() };
  },

  restore(slice) {
    const st = normalizeDiscoveryState(slice);
    stamped = st.stamped;
    seen = new Set(st.itemsCollected);
  },

  /**
   * Once per save, after it loads: what the player holds now counts as seen (a save from before
   * this record, Austin 2026-12-01). `held` is { playerState, droppedItems } (game.js).
   */
  stampOnce(held, engine) {
    if (!stamped) {
      seen = new Set(normalizeSeen([...seen, ...heldItemClasses(held || {})]));
      stamped = true;
      stampedNow = true;
    }
    qaQuiet(engine);
    publish(engine);
  },

  /** stack.suppress_discovery: the next arrival of `cls` pays its iMG but shows no card (the Sloth's Snails). */
  suppressDiscovery(cls) {
    if (typeof cls !== 'string' || seen.has(cls)) return true;
    suppressNext.set(cls, (suppressNext.get(cls) || 0) + 1);
    return true;
  },

  /** What is being put back into the pack (a community map's visit taken up again) was discovered when it was found. */
  itemsPutBack(classes) {
    for (const cls of classes || []) seen.add(String(cls));
    return true;
  },

  /** True once the class has been in the pack (engine.query('itemSeen', cls)). */
  itemSeen(cls) {
    return seen.has(String(cls || '')) ? true : null;
  },

  /**
   * #950: engine.query('discoverItem', cls, engine): a class that came into the pack and leaves it in
   * the same frame (a made piece the bonus style roll sends to storage) is discovered now.
   */
  discoverItem(cls, engine) {
    discoverMade(engine, String(cls || ''));
    return true;
  },

  onTick(dtMs, now, engine) {
    if (!stamped) return;
    if (stampedNow) {
      // The first load's own arrivals (before the start and just after it) are held, not found.
      if (engine.started && !graceUntil) graceUntil = now + STAMP_GRACE_MS;
      if (!engine.started || now < graceUntil) {
        for (const cls of newClassesIn(engine.inv, seen)) seen.add(cls);
        return;
      }
      stampedNow = false;
      publish(engine);
    }
    if (!demoDone && engine.param?.('discoverydemo') && engine.started) {
      if (!demoAt) demoAt = now + DEMO_DELAY_MS;
      else if (now >= demoAt) {
        demoDone = true;
        runDemo(engine);
      }
    }
    sinceScan += Number(dtMs) || 0;
    if (sinceScan < SCAN_MS) return;
    sinceScan = 0;
    scanForDiscoveries(engine);
  },
};

/** Tests: start clean. */
export function resetItemDiscoveryForTests() {
  stamped = false;
  stampedNow = false;
  graceUntil = 0;
  seen = new Set();
  suppressNext.clear();
  sinceScan = 0;
  quiet = null;
  found = 0;
  last = '';
  demoAt = 0;
  demoDone = false;
}
