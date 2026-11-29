/**
 * Bag packing (Austin 2026-11-29, a Live Help request): how the pack's row and every bag keep their slots.
 *  - Pack tightly (the default, ours, inventions bag-packing-setting; Austin 2026-11-29 made it the
 *    default for everyone, players who never touched the setting too): the empty slots move to the end
 *    of the row and of each bag, and a stack (or, in the row, a bag) dropped on a slot holding something
 *    else goes in there and shifts the rest along.
 *  - Fixed slots (the choice in Settings): Glitch's slots (report #786, Austin's ruling of 2026-11-28,
 *    js/pack-slots.js): a stack stays where it was put, a gap stays where something left, and a stack
 *    dropped on another swaps with it (pack-slot-swap, ours).
 * The rules are one copy, js/pack-slots.js layoutPack and moveStack with opts.packing (the rules alone,
 * with no opts.packing, lay out Glitch's fixed slots; the game always passes the player's choice).
 *
 * The choice is the player's: features/bags-feature.js keeps it in the bags save slice (`packing`,
 * written only when it is 'fixed'), so it goes with the solo save in this browser and, online, with
 * the save the site keeps as it is. Slot order exists only in that arrangement on the client (the
 * ledger and the realtime server count classes, never slots), so packing tightly re-arranges the
 * client's own record and never changes what is held.
 *
 * Controls: the Menu's Settings group (js/ui/topbar.js, Modern) and Preferences on `,`
 * (js/classic/classic-prefs.js, both skins).
 */

export const BAG_PACKING_FIXED = 'fixed';
export const BAG_PACKING_TIGHT = 'tight';
export const BAG_PACKING_DEFAULT = BAG_PACKING_TIGHT;
export const BAG_PACKING_LABEL = 'Bag packing';
export const BAG_PACKING_EVENT = 'groddle:bag-packing';
export const BAG_PACKING_CHOICES = Object.freeze([
  Object.freeze({ value: BAG_PACKING_TIGHT, label: 'Pack tightly', hint: 'Empty slots move to the end, and dropping something in the middle shifts the rest along.' }),
  Object.freeze({ value: BAG_PACKING_FIXED, label: 'Fixed slots', hint: 'The 2012 way: things stay where you put them, and empty slots stay where they are.' }),
]);

/** PURE: a stored or chosen value as a packing mode; anything else (nothing chosen) is Pack tightly. */
export function parseBagPacking(v) {
  return v === BAG_PACKING_FIXED ? BAG_PACKING_FIXED : BAG_PACKING_TIGHT;
}

/**
 * The setting for one window (tests make their own). set() is the player's choice and tells
 * listeners with why 'set' (the bags feature saves then); load() takes a saved choice and tells them
 * with why 'load' (the controls redraw, nothing is saved again).
 */
export function createBagPacking({ win = globalThis } = {}) {
  let mode = BAG_PACKING_DEFAULT;
  const listeners = new Set();
  const change = (next, why) => {
    if (next === mode) return mode;
    mode = next;
    for (const fn of [...listeners]) {
      try { fn(mode, why); } catch (err) { console.error(err); }
    }
    try {
      if (why === 'set' && typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(BAG_PACKING_EVENT, { detail: { packing: mode } }));
    } catch { /* no window events (tests) */ }
    return mode;
  };
  return {
    get: () => mode,
    set: (v) => change(parseBagPacking(v), 'set'),
    load: (v) => change(parseBagPacking(v), 'load'),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const setting = createBagPacking();
/** This window's packing mode: 'fixed' or 'tight'. */
export const bagPackingMode = () => setting.get();
export const setBagPacking = (v) => setting.set(v);
export const onBagPackingChange = (fn) => setting.onChange(fn);
/** The shared setting object ({ get, set, load, onChange }) the controls and the bags feature take. */
export const bagPacking = setting;
