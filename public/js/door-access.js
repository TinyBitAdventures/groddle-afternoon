/**
 * "Who can come in" on your own door: the row a door's click menu shows its owner (the house's front door, an
 * apartment's, a treehouse's, and the Magic Rock's menu for the house), with the same three choices as the Home
 * window (Open, Knock, Locked), the one in force marked.
 *
 * Ours: Glitch had no lock toggle. A house was entered with a key or after a knock, whatever its owner wanted, so
 * neither the setting (neighbours-mp.js "Place doors") nor this row has an original. The site keeps the setting
 * and says so when it can't (features/neighbours-mp-feature.js setPlaceAccess: its words are the confirmation, and
 * a refusal leaves the old setting); this only asks.
 */
import { NEIGHBOURS_TEXT, PLACE_ACCESS_TEXT, placeDoorControl } from './neighbours-mp.js?v=3c2acbfe';

export const DOOR_ACCESS_VERB = 'place_access';

export const DOOR_ACCESS_TEXT = Object.freeze({
  checking: 'Checking your door...',
  unknown: 'Your door setting is out of reach right now. Try again in a moment.',
});

/** A place the site has not named yet (a home just bought) is asked about again no sooner than this. */
const ASK_AGAIN_MS = 15_000;
const asked = new Map(); // place -> { at, done }
let setting = false; // one change at a time

/** Asks the site for my door settings once, then draws the door's open menu again. */
function ask(engine, place, target) {
  const last = asked.get(place);
  if (last && (!last.done || Date.now() - last.at < ASK_AGAIN_MS)) return last;
  const row = { at: Date.now(), done: false };
  asked.set(place, row);
  const settle = () => {
    row.done = true;
    if (target) engine.refreshVerbMenu?.(target);
  };
  Promise.resolve(engine.query?.('placeAccessLoad', engine)).then(settle, settle);
  return row;
}

/** One choice made: the same call as the Home window's buttons. True when it was sent. */
async function choose(engine, place, value) {
  const now = placeDoorControl(place, engine.query?.('placeAccess', engine))?.options.find((o) => o.on)?.value;
  if (value === now) return true;
  if (setting) {
    engine.toast?.(PLACE_ACCESS_TEXT.busy, 2400);
    return false;
  }
  setting = true;
  try {
    return (await engine.query?.('setPlaceAccess', place, value, engine)) === true;
  } catch {
    engine.toast?.(NEIGHBOURS_TEXT.failed, 3600);
    return false;
  } finally {
    setting = false;
  }
}

/**
 * The row for the door of `place` ('house', 'apartment', 'apartment:1', 'treehouse'...), or null: not signed in
 * online, or not a place of yours. Callers show it on their own door only; the site checks again. `choices` open as
 * a second level of the menu (game.js renderVerbMenu), and `choose(value)` is what one runs.
 */
export function doorAccessVerb(engine, place, target = null) {
  if (engine?.mode !== 'multiplayer' || !place) return null;
  // The house door's and the Magic Rock's rows are the original's small letters ("enter house"), as Classic shows them.
  const heading = PLACE_ACCESS_TEXT.heading;
  const row = { id: DOOR_ACCESS_VERB, label: place === 'house' ? heading.toLowerCase() : heading, sort: 55, durationMs: 0, energy: 0 };
  const state = engine.query?.('placeAccess', engine);
  const control = placeDoorControl(place, state);
  if (!control) {
    const at = ask(engine, place, target);
    // The site answered and this is no place of yours: no row.
    if (at.done && state) return null;
    const why = at.done ? DOOR_ACCESS_TEXT.unknown : DOOR_ACCESS_TEXT.checking;
    return { ...row, enabled: false, tooltip: why, reason: why };
  }
  return {
    ...row,
    enabled: true,
    reason: '',
    tooltip: control.options.find((o) => o.on)?.tip || control.label,
    heading,
    choices: control.options.map((o) => ({ label: o.label, tip: o.tip, current: o.on, value: o.value, verb: `${DOOR_ACCESS_VERB}:${o.value}` })),
    choose: (value) => choose(engine, place, value),
  };
}

/** Tests: forget what was asked. */
export function resetDoorAccess() {
  asked.clear();
  setting = false;
}
