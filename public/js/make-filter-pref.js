/**
 * #1156 (Austin 2026-12-10, "Unticked, makeable first, rest greyed"; idea I416): the Make window's
 * "Can make now" box is ours (Glitch had no filter: MakingDialog.as 166 listed every known recipe,
 * MakingRecipeUI.as 90-98 greyed the ones you could not make). It starts unticked, and a player who
 * ticks it keeps it ticked: the choice lives in localStorage['groddle.makeCanMakeNow'] on this
 * device ('on' or 'off', read and written in try/catch: private windows), never in a save.
 *
 * Unticked, the list is Glitch's: only the recipes you know. The ones you haven't learned yet fold
 * into one row at the end ("21 recipes you haven't learned yet"), closed unless the player opened
 * it: localStorage['groddle.makeShowUnknown'], the same way.
 */

export const MAKE_CAN_MAKE_STORAGE_KEY = 'groddle.makeCanMakeNow';
export const MAKE_CAN_MAKE_DEFAULT = false;
export const MAKE_SHOW_UNKNOWN_STORAGE_KEY = 'groddle.makeShowUnknown';
export const MAKE_SHOW_UNKNOWN_DEFAULT = false;

const pageStorage = () => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

function loadFlag(key, fallback, storage) {
  try {
    const v = storage?.getItem(key) ?? null;
    return v === 'on' ? true : v === 'off' ? false : fallback;
  } catch {
    return fallback;
  }
}

function saveFlag(key, on, storage) {
  try {
    storage?.setItem(key, on ? 'on' : 'off');
  } catch {
    /* the choice just won't be remembered */
  }
}

/** The stored choice; anything else (nothing stored, no storage, storage that throws) is unticked. */
export function loadMakeCanMakeOnly(storage = pageStorage()) {
  return loadFlag(MAKE_CAN_MAKE_STORAGE_KEY, MAKE_CAN_MAKE_DEFAULT, storage);
}

export function saveMakeCanMakeOnly(on, storage = pageStorage()) {
  saveFlag(MAKE_CAN_MAKE_STORAGE_KEY, on, storage);
}

/** Whether the row of recipes you haven't learned yet is open; closed unless the player opened it. */
export function loadMakeShowUnknown(storage = pageStorage()) {
  return loadFlag(MAKE_SHOW_UNKNOWN_STORAGE_KEY, MAKE_SHOW_UNKNOWN_DEFAULT, storage);
}

export function saveMakeShowUnknown(open, storage = pageStorage()) {
  saveFlag(MAKE_SHOW_UNKNOWN_STORAGE_KEY, open, storage);
}
