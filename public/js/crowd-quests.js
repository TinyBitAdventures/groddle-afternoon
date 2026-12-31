/**
 * Quests that need a crowd (idea I787, Austin 2026-12-29: the smaller version; no quest's numbers change).
 * Ours: Glitch had thousands online and showed nothing about who shared a quest. On the few quests that
 * need other players, the card in the Quests window says how many others online have the same quest and has
 * one button that asks for company in Global Chat. Pure words and helpers; features/crowd-quests-feature.js
 * talks to the realtime server, whose crowd_quests.go counts, writes the line and holds it to one an hour.
 */

/** The crowd quests, the ids crowd_quests.go crowdLines has words for (tests/crowd-quests-i787.test.js compares). */
export const CROWD_QUESTS = Object.freeze([
  'meditative_arts_with_friends',
  'transcendentalradiation_radiate_to_five_people',
  'play_musicblocks',
  'kindly_randomness',
  'teleportation_teleport_with_followers',
  'watering_time',
  'bogspecialization_harvest_full_peat_bog_in_time_period',
]);

/** Blocks That Rock (quests/play_musicblocks.js) keeps Tiny Speck's words; players read them as 25 at once. */
export const BLOCKS_THAT_ROCK_QUEST = 'play_musicblocks';
export const BLOCKS_THAT_ROCK_HINT = 'Hint: the 25 players don\'t have to be there together. Play for them one at a time, all within one game day.';

export const CROWD_TEXT = Object.freeze({
  ask: 'Ask in Global Chat',
  open: 'Open Global Chat',
  says: 'Says, as you:',
  sure: 'Send this to everyone in Global Chat?',
  send: 'Send it',
  notNow: 'Not now',
  place: 'Go to a street others can reach, then ask from there.',
  global: 'You need Global Chat open to ask there.',
  suspended: 'You can\'t ask while you are suspended from Global Chat.',
  asked: 'Asked in Global Chat.',
  notAsked: 'That was not sent. Please try again in a moment.',
});

/** PURE: the crowd quests in this log now, in CROWD_QUESTS order: not a try that has ended, not one on hold. */
export function crowdQuestsIn(questState, onHold = () => false) {
  return CROWD_QUESTS.filter((id) => questState?.active?.[id] && !questState.offers?.failed?.[id] && !onHold(id));
}

/** PURE: how many others have it. None is said plainly, with what is still true: anyone can come and help. */
export function crowdCountText(n) {
  const others = Math.max(0, Math.floor(Number(n) || 0));
  if (others === 0) return 'Nobody else online has this quest right now, but anyone can help.';
  return others === 1 ? '1 other player online has this quest' : `${others} other players online have this quest`;
}

/** PURE: when you may ask again, whole minutes, never "0 minutes". */
export function crowdWaitText(ms) {
  const min = Math.max(1, Math.ceil((Number(ms) || 0) / 60_000));
  return `You asked in Global Chat. You can ask again in ${min} ${min === 1 ? 'minute' : 'minutes'}.`;
}

/**
 * PURE: the server's crowd_quests as the card uses it, or null for anything else.
 * { quests: { id: { n, line } }, why, until } (until: when the hour is up, on this clock).
 */
export function readCrowdAnswer(msg, now = Date.now()) {
  if (!msg || typeof msg.quests !== 'object' || !msg.quests) return null;
  const quests = {};
  for (const id of CROWD_QUESTS) {
    const row = Object.hasOwn(msg.quests, id) ? msg.quests[id] : null;
    if (row && Number.isFinite(Number(row.n))) quests[id] = { n: Math.max(0, Math.floor(Number(row.n))), line: String(row.line || '').slice(0, 400) };
  }
  return { quests, why: String(msg.why || ''), until: now + Math.max(0, Number(msg.wait) || 0) };
}

/**
 * PURE: what the card shows for a quest: { count, note, line, button } or null with no count for it.
 * button: { id: 'ask' | 'open', label, off }.
 */
export function crowdPanel(answer, questId, now = Date.now()) {
  const row = answer?.quests?.[questId];
  if (!row) return null;
  const count = crowdCountText(row.n);
  const ask = (off) => ({ id: 'ask', label: CROWD_TEXT.ask, off });
  if (answer.why === 'wait' && answer.until > now) return { count, note: crowdWaitText(answer.until - now), line: '', button: ask(true) };
  if (answer.why === 'place') return { count, note: CROWD_TEXT.place, line: '', button: ask(true) };
  if (answer.why === 'suspended') return { count, note: CROWD_TEXT.suspended, line: '', button: ask(true) };
  if (answer.why === 'global') return { count, note: CROWD_TEXT.global, line: '', button: { id: 'open', label: CROWD_TEXT.open, off: false } };
  return { count, note: '', line: row.line, button: ask(false) };
}
