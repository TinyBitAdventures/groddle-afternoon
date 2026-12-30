/**
 * The count on a game challenge. glitch-client ActionRequestUI.as:91 drew
 * "got/need joined" beside every game_accept request, the challenger's Cancel and
 * everyone else's Accept alike, and "waiting..." when need was 0. The server sends
 * need = min_players - 1, fixed (inc_games.js:2392 broadcastActionRequest), and got,
 * how many have accepted so far (updateActionRequest, inc_games.js 2511, 2568, 2592).
 * Used by the Game of Crowns, race and Math Mayhem prompts.
 * I1255 (Austin 2026-12-30): a ticket's label counts everyone, you included ("4 players"), and this count only the
 * others, so it says so: "1 of 3 others joined", where Glitch's read "1/3 joined".
 */

/** "1 of 3 others joined" ("0 of 1 other joined" for a pair), or '' when the message names no need. */
export function joinedCount(got, need) {
  const n = Math.max(0, Math.floor(Number(need) || 0));
  if (!n) return '';
  return `${Math.max(0, Math.floor(Number(got) || 0))} of ${n} ${n === 1 ? 'other' : 'others'} joined`;
}

/** A prompt's text with the count after it: "Waiting for other players... 1 of 3 others joined". */
export function withJoinedCount(text, got, need) {
  const base = String(text || '').trim();
  const count = joinedCount(got, need);
  return count ? (base ? `${base} ${count}` : count) : base;
}

/** got from a server message: got, or have from an older server. */
export function challengeGot(msg) {
  return msg?.got ?? msg?.have ?? 0;
}
