/**
 * Pocket-Size Potion (ours, I1292; js/small-potion.js has the rules): who is small to look at, here and online.
 *
 *  - query('pocketSizeDrink', engine, copy): the drink's effect (potions-feature EFFECTS).
 *  - query('playerLooksScale', engine): your drawn size (game.js applyPlayerFacing), nothing else reads it.
 *  - query('remoteAvatarScale', id): another player's (realtime-feature).
 *  - your time left in the Effects strip and window, where Grow back ends it; also on a bottle you hold.
 *
 * Online the server's word (small_potion.go) is the one that counts: it uses the drink, and a page shows
 * its pass on every connect. An older server never answers small_show: the drink is then this page's own
 * (as in solo), and the others see you full size.
 */
import { POCKET_SIZE, POCKET_SIZE_ITEM, SMALL_MS, SMALL_SCALE, SMALL_TEXT, savedSmall, smallLeft } from '../small-potion.js?v=c918e6d0';
import { ensureItem } from '../inventory.js?v=f2b875a0';
import { answerWaitMs, offlineLine } from '../online-request.js?v=5fa7a635';
import { sharedStreet } from '../shared-street.js?v=db8ffbbe';

let until = 0;
let pass = '';
let mpc = null;
let knows = false; // this connection's server answered small_show
let ask = null; // { copy, at }: a drink the server was asked about
let last = null; // the engine, for frames
let stopOwed = false; // grown back while the server could not hear it
const others = new Map(); // player id -> until

const now = () => Date.now();

/** Where the game gives you a size of its own (quest rooms, memories): you are drawn as it says. */
const rests = (engine) => Boolean(engine?.transientInstance?.()) && engine.query?.('sharedInstance', engine) !== true;

function publish(engine) {
  engine?.setData?.('smallUntil', until ? String(until) : '');
  engine?.setData?.('smallOthers', [...others.keys()].join(','));
}

function changed(engine) {
  engine?.refreshPack?.();
  engine?.save?.();
  publish(engine);
}

function setMine(engine, ms, nextPass = '') {
  const was = smallLeft(until, now()) > 0;
  const left = Math.min(SMALL_MS, Math.max(0, Number(ms) || 0));
  until = left ? now() + left : 0;
  pass = left ? String(nextPass || '') : '';
  changed(engine);
  return was;
}

function say(engine, text) {
  engine?.pushActivity?.(text);
  engine?.toast?.(text, 3200);
}

function attach(engine) {
  if (mpc || engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient');
  if (!c?.on) return;
  mpc = c;
  const show = () => {
    c.send('small_show', until && pass ? { pass } : {});
    if (stopOwed) c.send('small_stop', {});
    stopOwed = false;
  };
  c.on('state', ({ state } = {}) => {
    knows = false;
    ask = null;
    if (state === 'online') show();
  });
  c.on('msg:small_me', (m) => {
    const first = !knows;
    knows = true;
    const ms = Number(m?.ms) || 0;
    // The server's word. A drink taken while no server knew of it (an older one) stays this page's own.
    if (ms > 0 ? !stopOwed : !first || pass) {
      const was = setMine(last, ms, m.pass);
      if (was && !ms) say(last, SMALL_TEXT.grown);
    }
  });
  c.on('msg:small_ok', (m) => {
    const copy = ask?.copy ?? null;
    ask = null;
    last?.query?.('potionServerUse', POCKET_SIZE, copy, m?.use && typeof m.use === 'object' ? m.use : null, last);
    setMine(last, m?.ms, m?.pass);
    last?.playSound?.('SMALLIFY', { volume: 0.7 });
  });
  c.on('msg:small_no', (m) => {
    ask = null;
    if (m?.message) say(last, String(m.message));
  });
  c.on('msg:small', (m) => setOther(m));
  c.on('msg:small_state', (m) => {
    if (m?.street && m.street !== sharedStreet(last)) return;
    others.clear();
    for (const row of Array.isArray(m?.small) ? m.small : []) setOther(row);
  });
  c.on('left', (p) => others.delete(Number(p?.id)));
  if (c.state === 'online') show();
}

function setOther(m) {
  const id = Number(m?.id);
  if (!(id > 0) || id === Number(mpc?.me?.id)) return;
  const ms = Math.min(SMALL_MS, Number(m.ms) || 0);
  if (ms > 0) others.set(id, now() + ms);
  else others.delete(id);
  publish(last);
}

function growBack(engine) {
  if (!smallLeft(until, now())) return false;
  if (mpc?.state === 'online') mpc.send('small_stop', {});
  else stopOwed = Boolean(mpc);
  setMine(engine, 0);
  say(engine, SMALL_TEXT.grown);
  return true;
}

const row = () => ({
  classTsid: POCKET_SIZE,
  sourceItem: POCKET_SIZE,
  appliedAt: until - SMALL_MS,
  expiresAt: until,
  activated: true,
  endByHand: { label: SMALL_TEXT.growLabel, run: () => growBack(last) },
  def: { classTsid: POCKET_SIZE, name: SMALL_TEXT.name, desc: SMALL_TEXT.desc, itemClass: POCKET_SIZE },
});
const rows = () => (smallLeft(until, now()) ? [row()] : null);

export const smallPotionFeature = {
  id: 'small-potion',

  onStreetEnter(_street, engine) {
    last = engine;
    ensureItem(POCKET_SIZE, { ...POCKET_SIZE_ITEM, tags: [...POCKET_SIZE_ITEM.tags] });
    attach(engine);
    publish(engine);
  },

  onStreetClear() {
    others.clear(); // the next street's come with its small_state
  },

  onTick(_dt, _t, engine) {
    last = engine;
    if (!mpc) attach(engine);
    if (until && !smallLeft(until, now())) {
      setMine(engine, 0);
      say(engine, SMALL_TEXT.grown);
    }
  },

  /** The drink: { ok, asked } while the server decides, { ok, msg } where it is this page's own. */
  pocketSizeDrink(engine, copy = null) {
    last = engine;
    if (smallLeft(until, now())) return { ok: false, msg: SMALL_TEXT.again };
    if (mpc && mpc.state !== 'online') return { ok: false, msg: offlineLine(mpc) };
    if (mpc && knows) {
      if (ask && now() - ask.at < answerWaitMs(mpc)) return { ok: false };
      ask = { copy, at: now() };
      mpc.send('small_drink', copy != null ? { k: copy } : {});
      return { ok: true, asked: true };
    }
    setMine(engine, SMALL_MS);
    engine.playSound?.('SMALLIFY', { volume: 0.7 });
    return { ok: true, msg: SMALL_TEXT.done, tag: 'small' };
  },

  isPocketSize: () => smallLeft(until, now()) > 0,
  growBack: (engine) => growBack(engine),

  /** Your drawn size (1: your own). A cloud you walk into still has its ten seconds over it. */
  playerLooksScale(engine) {
    return smallLeft(until, now()) && !rests(engine) && engine.query?.('potionCloudOn', engine) !== true ? SMALL_SCALE : 1;
  },

  remoteAvatarScale(id) {
    const at = others.get(Number(id));
    if (!at) return null;
    if (at > now()) return SMALL_SCALE;
    others.delete(Number(id));
    return null;
  },

  buffStripRows: rows,
  buffPanelRows: rows,

  save: () => (smallLeft(until, now()) ? { until, ...(pass ? { pass } : {}) } : undefined),
  restore(saved) {
    ({ until, pass } = savedSmall(saved, now()));
  },

  _reset() {
    until = 0;
    pass = '';
    mpc = null;
    knows = false;
    ask = null;
    stopOwed = false;
    last = null;
    others.clear();
  },
};
