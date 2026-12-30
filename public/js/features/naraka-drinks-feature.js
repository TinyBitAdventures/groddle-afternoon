/**
 * Drinks on Naraka's high ledges (report #965), and Ancestral Spirits and a Cauldron (#1214): the feature that puts them there. Spots, footage and
 * the respawn rule are js/naraka-drinks.js (ours from footage, inventions naraka-ledge-drinks).
 *
 * Each spot shows one drink in its put-down art (js/world-art.js) on its ledge while it is there on
 * this trip. Click it from the floor below: Pick up works within 800 px (verbs.pickup
 * proximity_override), with no floor check and no Wine of the Dead. Taken, it is gone until the
 * player's next trip into Naraka, as the grapes are.
 *
 * Per player in solo and online alike, as Hell's grapes (features/hell-feature.js): the realtime
 * server holds nothing of Naraka's ground.
 *
 * QA (stand under a drink; &helldemo=dead to be dead there):
 *   /play/?autostart=1&questoffer=off&streetdemo=GA5RPAFK9OE28GN&streetx=1005&streety=600   Spicy Grog
 *   /play/?autostart=1&questoffer=off&streetdemo=GA524M0OMOE2OGT&streetx=1260&streety=672   Earthshaker
 *   /play/?autostart=1&questoffer=off&streetdemo=GA5S44RM9OE2416&streetx=1928&streety=820   Ancestral Spirits (#1214)
 *   /play/?autostart=1&questoffer=off&streetdemo=GA5RPAFK9OE28GN&streetx=2980&streety=621   Cauldron (#1214, #1267)
 * Canvas data: narakaDrinks (id:here|gone per spot on this street), narakaDrinkTrip,
 * narakaDrinkLast (got:id | far:id | gone:id).
 */

import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=a34d82e0';
import { itemName } from '../item-names.js?v=02574403';
import { addItem, ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import { isInHell } from '../hell.js?v=2d77fc85';
import {
  narakaDrinkInReach,
  narakaDrinkPoint,
  narakaDrinkPresent,
  narakaDrinksOn,
  noteNarakaArrival,
  normalizeNarakaDrinks,
  takeNarakaDrink,
} from '../naraka-drinks.js?v=33ce44b0';
import { FALLBACK_MAX, worldArtFor } from '../world-art.js?v=a1b0f089';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { standOnFeet } from '../sprite-feet.js?v=44e03be4';
import { OUT_OF_REACH_LINE } from '../reach.js?v=1cb48301';

export const NARAKA_DRINKS_FEATURE_ID = 'naraka-drinks';
export const NARAKA_DRINK_CLASS = 'naraka_ledge_drink';

/** The labels if the catalog has not got them yet (spicy_grog.js / earthshaker.js `label`). */
const LABELS = Object.freeze({ spicy_grog: 'Spicy Grog', earthshaker: 'Earthshaker', potion_ancestral_spirits: 'Ancestral Spirits', cauldron: 'Cauldron', tomato: 'Tomato' });
/** verbs.pickup tooltip (spicy_grog.js 41, earthshaker.js, potion_ancestral_spirits.js 61, cauldron.js 57). */
const PICKUP_TIP = 'Put it in your pack';

let state = normalizeNarakaDrinks();
/** id -> registered target on this street. */
const shown = new Map();

const labelOf = (cls) => ITEM_CATALOG[cls]?.label || LABELS[cls] || itemName(cls);

function publish(engine, last = '') {
  if (!engine?.setData) return;
  const spots = narakaDrinksOn(engine.streetTsid);
  engine.setData('narakaDrinks', spots.map((d) => `${d.id}:${narakaDrinkPresent(state, d.id) ? 'here' : 'gone'}`).join(','));
  engine.setData('narakaDrinkTrip', String(state.trip));
  if (last) engine.setData('narakaDrinkLast', last);
}

/** The drink's put-down art for one (its '1' scene), else its icon shrunk to a put-down size. */
function dress(sprite, cls) {
  const icon = ITEM_CATALOG[cls]?.icon || `assets/sprites/icons/${cls}.webp`;
  const art = worldArtFor(cls, 1, icon);
  const tex = textureFromUrl(art?.url || icon);
  sprite.texture = tex;
  const size = () => {
    if (sprite.destroyed || sprite.texture !== tex) return;
    standOnFeet(sprite);
    if (art) sprite.scale.set(1);
    else {
      const w = Math.max(1, tex.orig?.width || tex.width || FALLBACK_MAX);
      const h = Math.max(1, tex.orig?.height || tex.height || FALLBACK_MAX);
      sprite.scale.set(Math.min(1, FALLBACK_MAX / Math.max(w, h)));
    }
  };
  size();
  if (!isLoaded(tex)) onLoaded(tex, size);
}

function spawn(engine, row, point) {
  const sprite = new engine.PIXI.Sprite();
  dress(sprite, row.classTsid);
  sprite.x = point.x;
  sprite.y = point.y;
  sprite.zIndex = 21;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: NARAKA_DRINK_CLASS,
    featureId: NARAKA_DRINKS_FEATURE_ID,
    label: labelOf(row.classTsid),
    subtitle: PICKUP_TIP,
    sprite,
    // Glitch's pick up reached 800 px with no line of sight (main.js 2940-2960): a ledge over the
    // floor never hides it (game.js behindFloorFromPlayer); the reach itself is checked in verbsFor.
    reachAnywhere: true,
    narakaDrink: row.id,
    drinkClass: row.classTsid,
    drinkPoint: point,
  });
  shown.set(row.id, target);
}

function remove(engine, id) {
  const target = shown.get(id);
  shown.delete(id);
  if (target) engine.unregister?.(target);
}

function inReach(engine, target) {
  return narakaDrinkInReach(target.drinkPoint, engine.player);
}

/** Pick one up: into the pack, gone until the next trip. */
function pickUp(engine, target) {
  const id = target.narakaDrink;
  if (!inReach(engine, target)) {
    engine.toast?.(OUT_OF_REACH_LINE, 1800);
    publish(engine, `far:${id}`);
    return;
  }
  if (packPickupRefused(engine, target.drinkClass)) {
    publish(engine, `full:${id}`);
    return;
  }
  const out = takeNarakaDrink(state, id);
  if (!out.ok) {
    remove(engine, id);
    publish(engine, `gone:${id}`);
    return;
  }
  state = out.state;
  addItem(engine.inv, out.classTsid, 1);
  const label = labelOf(out.classTsid);
  const { x, y } = target.drinkPoint;
  engine.floatText?.(x, y - 55, `+1 ${label}`, 0x7dcea0);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.65, jitter: 0.04 });
  engine.pushActivity?.(`You picked up a ${label}.`);
  remove(engine, id);
  engine.refreshPack?.();
  engine.save?.();
  publish(engine, `got:${id}`);
}

export const narakaDrinksFeature = {
  id: NARAKA_DRINKS_FEATURE_ID,

  save() {
    return state;
  },

  restore(slice) {
    state = normalizeNarakaDrinks(slice || {});
  },

  onStreetEnter(street, engine) {
    if (engine.transientInstance?.()) {
      publish(engine);
      return;
    }
    const tsid = street?.tsid || engine.streetTsid;
    // #2004: Hell Bar (hub 40) is inside Hell/Naraka, so entering/leaving it stays on the same trip.
    const naraka = isInHell(tsid, street?.hubId);
    const next = noteNarakaArrival(state, naraka);
    if (next.trip !== state.trip || next.inNaraka !== state.inNaraka) {
      state = next;
      engine.save?.();
    }
    if (naraka) {
      for (const row of narakaDrinksOn(tsid)) {
        if (!narakaDrinkPresent(state, row.id)) continue;
        const point = narakaDrinkPoint(row, street);
        if (point) spawn(engine, row, point);
      }
    }
    publish(engine);
  },

  onStreetClear() {
    shown.clear();
  },

  verbsFor(target, engine) {
    if (target?.classId !== NARAKA_DRINK_CLASS) return null;
    const near = engine?.player ? inReach(engine, target) : true;
    return [
      packPickupVerb(engine, target.drinkClass, {
        id: 'pickup',
        label: 'pick up',
        tooltip: PICKUP_TIP,
        enabled: near,
        reason: near ? '' : OUT_OF_REACH_LINE,
      }),
    ];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== NARAKA_DRINK_CLASS) return false;
    if (verbId === 'pickup') pickUp(engine, target);
    return true;
  },
};
