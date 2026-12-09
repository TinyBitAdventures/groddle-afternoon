/**
 * The Extremely Rare Items Vendor's counted rows (Austin 2026-12-09; the rules are js/rare-stock.js):
 * 99 Imitation Grichmas Yetis.
 *
 * Solo: this save's own count of 99 (the slice's `sold`). Online: the world's, the realtime server's
 * (rare_stock.go): a buy asks it first (rare_stock_take, after the save is written so the ledger
 * sees the currants), and only a yes buys; its rare_stock frames say how many are left, asked for
 * when store 25 opens. game.js asks this feature through three hooks: vendorStock (the line over the
 * count, "all out!" on the shelf), vendorStockTake (before the buy) and vendorStockGiveBack (a solo
 * take the buy then refused). engine.refreshShop redraws the open store when the count comes.
 *
 * QA: canvas data rareStock (class:left/total, the last count seen), rareStockLast (the last take).
 */

import { RARE_STOCK, RARE_STOCK_TEXT, giveBackRareStock, isRareStock, rareStockOf, readRareStockFrame, readRareStockTook, takeRareStock } from '../rare-stock.js?v=e33d3e71';
import { saveStore, savedThrough } from '../save-store.js?v=ca8ff928';

export const RARE_STOCK_FEATURE_ID = 'rare-stock';
/** How long a take waits for the server's answer. */
export const RARE_STOCK_TAKE_WAIT_MS = 20_000;
/** The key of store 25's profile (quest-rooms/penalty.js rareStoreProfile). */
const RARE_SHOP_KEY = 'rare_items';

const run = {
  sold: {}, // solo: class -> how many this save has bought
  server: null, // online: class -> { left, total } (null before the server has said)
  client: null,
  pending: new Map(), // req -> resolve
  seq: 0,
  shopOpen: false,
};

function online(engine) {
  return engine?.mode === 'multiplayer';
}

function publish(engine, last) {
  const rows = Object.keys(RARE_STOCK).map((c) => {
    const s = online(engine) ? run.server?.[c] : rareStockOf(c, run.sold);
    return s ? `${c}:${s.left}/${s.total}` : `${c}:?`;
  });
  engine?.setData?.('rareStock', rows.join(','));
  if (last) engine?.setData?.('rareStockLast', last);
}

function watch(engine) {
  if (run.client || !online(engine)) return run.client;
  const c = engine.query?.('realtimeClient');
  if (!c?.on) return null;
  run.client = c;
  c.on('msg:rare_stock', (m) => {
    const f = readRareStockFrame(m);
    if (!f) return;
    run.server = { ...(run.server || {}), ...f };
    publish(engine);
    engine.refreshShop?.();
  });
  c.on('msg:rare_stock_took', (m) => {
    const t = readRareStockTook(m);
    if (!t) return;
    if (t.total > 0) run.server = { ...(run.server || {}), [t.c]: { left: t.left, total: t.total } };
    const done = run.pending.get(t.req);
    if (done) {
      run.pending.delete(t.req);
      done(t);
    }
    publish(engine);
    engine.refreshShop?.();
  });
  return c;
}

/** Online: the save written, so the ledger has seen the currants the take is checked against (R28). */
async function persist(engine, store = saveStore) {
  engine.save?.();
  try {
    await savedThrough(store);
  } catch {
    /* the take goes on: the server asks the ledger either way */
  }
}

async function takeOnline(classTsid, n, engine) {
  const c = watch(engine);
  if (!c?.send) return { ok: false, text: RARE_STOCK_TEXT.noAnswer };
  await (rareStockFeature._persist || persist)(engine);
  run.seq += 1;
  const req = `rs${Date.now().toString(36)}${run.seq}`;
  const answer = new Promise((resolve) => {
    run.pending.set(req, resolve);
    setTimeout(() => {
      if (!run.pending.has(req)) return;
      run.pending.delete(req);
      resolve({ ok: false, text: RARE_STOCK_TEXT.noAnswer });
    }, RARE_STOCK_TAKE_WAIT_MS);
  });
  c.send('rare_stock_take', { c: classTsid, n, req });
  return answer;
}

export const rareStockFeature = {
  id: RARE_STOCK_FEATURE_ID,

  onStreetEnter(_street, engine) {
    watch(engine);
  },

  onTick(_dtMs, _now, engine) {
    const open = Boolean(engine.shopOpen?.(RARE_SHOP_KEY));
    if (open && !run.shopOpen && online(engine)) watch(engine)?.send?.('rare_stock_sync', {});
    run.shopOpen = open;
  },

  /** { left, total } for a counted class (online: null until the server has said), else null. */
  vendorStock(classTsid, engine) {
    if (!isRareStock(classTsid)) return null;
    if (online(engine)) return run.server?.[classTsid] || null;
    return rareStockOf(classTsid, run.sold);
  },

  /**
   * Before a buy of a counted class: a Promise of { ok, n } (buy n) or { ok: false, text }; null for
   * a class nobody counts.
   */
  vendorStockTake(classTsid, n, engine) {
    if (!isRareStock(classTsid)) return null;
    const settle = (r) => {
      publish(engine, r.ok ? `took:${classTsid}:${r.n}` : `refused:${classTsid}:${r.text}`);
      return r;
    };
    if (online(engine)) return takeOnline(classTsid, n, engine).then(settle);
    const r = takeRareStock(run.sold, classTsid, n);
    if (r.ok) engine.save?.();
    return Promise.resolve(settle(r));
  },

  /** Solo: the buy after a take was refused (it could not be paid): the units go back. */
  vendorStockGiveBack(classTsid, n, engine) {
    if (!isRareStock(classTsid) || online(engine)) return null;
    giveBackRareStock(run.sold, classTsid, n);
    engine.save?.();
    publish(engine);
    return true;
  },

  save() {
    return { sold: { ...run.sold } };
  },

  restore(slice) {
    run.sold = {};
    for (const [c, n] of Object.entries(slice?.sold || {})) {
      const v = Math.floor(Number(n));
      if (isRareStock(c) && Number.isFinite(v) && v > 0) run.sold[c] = v;
    }
  },

  /** Tests. */
  _persist: null,
  _reset() {
    Object.assign(run, { sold: {}, server: null, client: null, pending: new Map(), seq: 0, shopOpen: false });
  },
};
