/**
 * #1156 (Austin 2026-12-10, "Unticked, makeable first, rest greyed"; idea I416): the Make window's
 * "Can make now" box is ours (Glitch had no filter: MakingDialog.as 166 listed every known recipe,
 * MakingRecipeUI.as 90-98 greyed the ones you could not make). It starts unticked, and a player who
 * ticks it keeps it ticked: the choice lives in localStorage['groddle.makeCanMakeNow'] on this
 * device ('on' or 'off', read and written in try/catch: private windows), never in a save.
 */

export const MAKE_CAN_MAKE_STORAGE_KEY = 'groddle.makeCanMakeNow';
export const MAKE_CAN_MAKE_DEFAULT = false;

const pageStorage = () => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

/** The stored choice; anything else (nothing stored, no storage, storage that throws) is unticked. */
export function loadMakeCanMakeOnly(storage = pageStorage()) {
  try {
    const v = storage?.getItem(MAKE_CAN_MAKE_STORAGE_KEY) ?? null;
    return v === 'on' ? true : v === 'off' ? false : MAKE_CAN_MAKE_DEFAULT;
  } catch {
    return MAKE_CAN_MAKE_DEFAULT;
  }
}

export function saveMakeCanMakeOnly(on, storage = pageStorage()) {
  try {
    storage?.setItem(MAKE_CAN_MAKE_STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* the choice just won't be remembered */
  }
}
