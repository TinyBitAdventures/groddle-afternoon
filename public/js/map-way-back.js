/**
 * I421 (ours): where a one-off trip brings you back to, said before you go. A Ticket to Paradise and a Race
 * Ticket return you to where you stood (players/inc_instances.js 85, 172); Glitch's prompt never said so.
 * PURE: the caller gives the very place the return reads (game.js instanceSourceHere).
 * @param {{ tsid?: string } | null} back
 * @param {{ home?: boolean, label?: string }} [at] home: the place is your own home; label: the street's name
 * @returns {string} the line, or '' when the place has no name to say
 */
export function wayBackLine(back, { home = false, label = '' } = {}) {
  if (!back?.tsid) return '';
  if (home) return 'You’ll come back to your home.';
  const name = String(label || '').trim();
  return name ? `You’ll come back to ${name}.` : '';
}
