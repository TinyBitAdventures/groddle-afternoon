/**
 * Street rewards (#927, root R18): runs js/street-rewards.js. Unnu Slight's dragon: step into its mouth
 * with 80 Broccoli and it eats them ("Nom nom nom"), its red rays light and fade 3 s later (the
 * street's own apples_got and turn_off_glow, through location-events-feature), and 2 s later a Modestly
 * Sized Ruby flies from the mouth into the pack. Fewer than 80 Broccoli: nothing happens, as in Glitch.
 *
 * The box is ours (inventions street-reward-unnu-dragon-mouth); the rule, the counts, the delay, the
 * words and the point the Ruby comes from are the street's script (LIFUNGIBHQ1243A.xml 80-102).
 * A Ruby still owed when the page goes (the 2 s after the trade) is saved and paid on the next load,
 * as Glitch kept it on the player (players/inc_items.js delayedCreateItems).
 *
 * Online the trade is the player's own save's (the ledger's transform street:<tsid>:check_apples,
 * tools/build-economy.mjs); nothing goes to the realtime server.
 *
 * QA: &unnudemo=1 puts 80 Broccoli in the pack on Unnu Slight (once a load; add
 * &streetdemo=GIFUNGIBHQ1243A&streetx=700&streety=1300 to go there); &unnuautoplay=1 then sets the
 * avatar down in the mouth and logs its steps (js/autoplay-log.js: place, trade, paid; canvas unnuAutoplay). Canvas data: rewardStreet, rewardBox (x,y,w,h), rewardLast
 * (traded | short:<n> | paid:<class>:<n> | dropped:<class>:<n>), rewardPending.
 */

import { addItem, countItem, removeItem } from '../inventory.js?v=a765eb41';
import {
  checkStreetReward,
  dueGifts,
  inRewardBox,
  locationToScreen,
  normalizePendingGifts,
  streetRewardFor,
} from '../street-rewards.js?v=7fed7a86';
import { locationEventsApi } from './location-events-feature.js?v=e11da100';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';

export const STREET_REWARDS_FEATURE_ID = 'street-rewards';

let def = null;
let street = null;
let inside = false;
let pending = [];
let demo = { seeded: false, placed: false, log: null, done: false };

function publish(engine, last) {
  engine.setData?.('rewardStreet', def ? def.name : '');
  engine.setData?.('rewardBox', def ? `${def.box.x},${def.box.y},${def.box.w},${def.box.h}` : '');
  engine.setData?.('rewardPending', pending.length);
  if (last) engine.setData?.('rewardLast', last);
  demoLog(engine, last);
}

/** Pay one owed gift: into the pack as far as it has room, the rest at the player's feet (destroy_remainder false). */
function pay(engine, gift) {
  const room = engine.query?.('packRoom', gift.classTsid, gift.count, engine);
  const fits = Number.isFinite(room) ? Math.max(0, Math.min(gift.count, room)) : gift.count;
  if (fits > 0) {
    addItem(engine.inv, gift.classTsid, fits);
    engine.refreshPack?.();
    if (street && engine.streetTsid === gift.street) engine.flyToPack?.(gift.classTsid, fits, { x: gift.x, y: gift.y });
  }
  const rest = gift.count - fits;
  if (rest > 0 && engine.player) {
    engine.dropWorldStack?.(gift.classTsid, rest, engine.player.x, engine.player.y);
    publish(engine, `dropped:${gift.classTsid}:${rest}`);
    return;
  }
  publish(engine, `paid:${gift.classTsid}:${fits}`);
}

/** The script's event: the check, the take, the glow, the words, and the Ruby owed in 2 s. */
export function runStreetReward(engine, now = Date.now()) {
  if (!def) return false;
  const check = checkStreetReward(def, countItem(engine.inv, def.take.classTsid));
  if (!check.ok) {
    publish(engine, `short:${check.have}`);
    return false;
  }
  if (!removeItem(engine.inv, check.take.classTsid, check.take.count)) return false;
  engine.refreshPack?.();
  locationEventsApi.fire(engine, def.broadcast);
  engine.pushActivity?.(def.activity);
  const at = locationToScreen(street, def.mouth);
  pending.push({ classTsid: check.give.classTsid, count: check.give.count, at: now + check.give.delayMs, x: at.x, y: at.y, street: engine.streetTsid });
  publish(engine, 'traded');
  return true;
}

function inactive(engine) {
  return Boolean(engine.transientInstance?.() || engine.homeContext?.().inHome);
}

function demoStep(engine) {
  if (!def || !engine.player) return;
  if (!demo.seeded && engine.param?.('unnudemo')) {
    demo.seeded = true;
    const short = def.take.count - countItem(engine.inv, def.take.classTsid);
    if (short > 0) addItem(engine.inv, def.take.classTsid, short);
    engine.refreshPack?.();
  }
  if (!demo.placed && demo.seeded && engine.param?.('unnuautoplay')) {
    demo.placed = true;
    engine.player.x = def.box.x;
    engine.player.y = def.box.y - def.box.h / 2;
    engine.player.vx = 0;
    engine.player.vy = 0;
    demo.log = autoplayLog(['place', 'trade', 'paid']);
    demo.log.step('place', inRewardBox(def.box, engine.player.x, engine.player.y));
    engine.setData?.('unnuAutoplay', 'placed');
  }
}

/** The autoplay's later steps, each logged once the game's own state shows it: the trade, then the Ruby paid. */
function demoLog(engine, last) {
  const log = demo.log;
  if (!log || demo.done || !last) return;
  if (last === 'traded' && !log.count('trade')) log.step('trade', true);
  else if (last.startsWith('short:')) {
    demo.done = true;
    engine.setData?.('unnuAutoplay', log.finish(`no-trade:${last}`));
  } else if (/^(paid|dropped):/.test(last) && log.count('trade')) {
    log.step('paid', true);
    demo.done = true;
    engine.setData?.('unnuAutoplay', log.finish('paid'));
  }
}

export const streetRewardsFeature = {
  id: STREET_REWARDS_FEATURE_ID,

  onStreetEnter(s, engine) {
    def = null;
    street = s || null;
    inside = false;
    if (s && !inactive(engine)) def = streetRewardFor(s.tsid);
    publish(engine);
  },

  onStreetClear() {
    def = null;
    street = null;
    inside = false;
  },

  onTick(_dtMs, _now, engine) {
    if (!engine.started) return;
    const now = Date.now();
    if (pending.length) {
      const { due, rest } = dueGifts(pending, now);
      pending = rest;
      for (const gift of due) pay(engine, gift);
      if (due.length) publish(engine);
    }
    if (!def || !engine.player) return;
    demoStep(engine);
    const p = engine.player;
    const within = inRewardBox(def.box, p.x, p.y);
    if (within && !inside) runStreetReward(engine, now);
    inside = within;
  },

  save() {
    return pending.length ? { pending: pending.map((g) => ({ classTsid: g.classTsid, count: g.count, at: g.at })) } : {};
  },

  restore(slice) {
    pending = normalizePendingGifts(slice?.pending);
  },
};
