/**
 * RACE CALLS (Austin 2026-12-31): a race challenge may ask everybody online, not only its street
 * (groddle-afternoon-server/race_everybody.go decides who may ask, and how often). This is the pure side and the
 * setting; features/races-feature.js does the rest, js/ui/race-ticket-window.js is the window with the tick box.
 *
 * Everybody else gets one line in Global Chat with a Join link, unless they turned these off here or block the
 * challenger. The choice lives in localStorage['groddle.raceCalls'] ('off'; anything else is on), copied into the
 * character save (js/synced-prefs.js). Settings shows it once an online server that takes such calls was met
 * (offer()).
 */
import { raceAcceptChatLink } from './chat-game-links.js?v=f6935cd8';

export const RACE_CALLS_STORAGE_KEY = 'groddle.raceCalls';
export const RACE_CALLS_LABEL = 'Race calls in Global Chat';
export const RACE_CALLS_HINT = 'A line with a Join link when a player asks everybody online for a race.';

export const RACE_CALL_TEXT = Object.freeze({
  tick: 'Ask everybody online',
  tickLine: 'A line with a Join link in Global Chat. You can ask once every 10 minutes.',
  here: 'Stay on this street while you wait, up to a minute. If nobody comes, you keep your ticket.',
  alone: 'Nobody else is on this street, so ask everybody online.',
  challenge: 'Challenge',
  no: 'Never mind',
  over: 'That race challenge is no longer open.',
  place: "You can't join a race from here. Go out to a street first.",
  dead: 'You are too dead to be racing around.',
  smuggling: "You can't join a race while you carry Contraband.",
  rooked: "You can't join a race while a Rook has you.",
});

/** PURE: the line in Global Chat, its link included ('' for a call that is not one). */
export function raceCallLine(msg) {
  const id = Number(msg?.from?.id);
  const name = String(msg?.from?.name || '').trim();
  const title = String(msg?.title || '').trim();
  const link = Number.isInteger(id) && id > 0 ? raceAcceptChatLink(id, 'Join') : '';
  return name && title && link ? `${name} is asking everybody for a race: ${title}. ${link} You come back here after it.` : '';
}

/**
 * PURE: why this player can't be taken into a race from where they are ('' when they can). The server refuses what
 * it can see (Hell, a game, a party space, a home, the Testers' Lab); this adds what only the game knows, so nobody
 * loses a Contraband run or a quest room to a race.
 */
export function farJoinBlock({ dead = false, held = false, home = false, smuggling = false, rooked = false, gate = null } = {}) {
  if (dead) return RACE_CALL_TEXT.dead;
  if (held || home) return RACE_CALL_TEXT.place;
  if (smuggling) return RACE_CALL_TEXT.smuggling;
  if (rooked) return RACE_CALL_TEXT.rooked;
  return gate?.ok === false ? gate.msg || RACE_CALL_TEXT.place : '';
}

/** The setting for one window (tests make their own): on unless this player turned it off. */
export function createRaceCalls({ storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return globalThis.localStorage; } catch { return null; } })();
  let on = true;
  try { on = store?.getItem(RACE_CALLS_STORAGE_KEY) !== 'off'; } catch { /* the default */ }
  let offered = false;
  return {
    get: () => on,
    set(v) {
      on = Boolean(v);
      try { store?.setItem(RACE_CALLS_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
      return on;
    },
    /** This server takes calls to everybody, so the setting has something to do. */
    offer: () => { offered = true; },
    offered: () => offered,
  };
}

/** This window's choice. */
export const raceCalls = createRaceCalls();
