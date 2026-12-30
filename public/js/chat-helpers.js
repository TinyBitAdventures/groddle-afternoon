/**
 * What a chat helper has in the public channels (I922, Austin 2026-12-30): Hide line on a line until the team has
 * looked, and Slow mode for an hour. The site chooses and checks them (groddle-afternoon-site src/ChatHelpers.php);
 * the realtime server holds everybody to slow mode (chat_slow.go). The words and the rules, shared by the game
 * (js/features/groups-feature.js) and the website's /chat/ (community/chat-app.js).
 */

export const HELPER_TEXT = Object.freeze({
  hide: 'Hide line',
  hideLabel: (name) => `Hide ${name}'s line from everyone`,
  hideTip: 'Take it off everyone\'s screen until the team has looked.',
  hideTitle: 'Hide this line from everyone?',
  hideConfirm: 'Hide it',
  hideConfirmTip: 'The team sees it and decides whether it comes back.',
  hidden: 'Line hidden. The team will look at it.',
  failed: 'That didn\'t work. Try again in a moment.',
  slow: 'Slow mode',
  endSlow: 'End slow mode',
  slowOnTip: 'For an hour, each player can say one line every 30 seconds here.',
  slowOffTip: (until) => `On until ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`,
  slowOn: 'Slow mode is on for an hour.',
  slowOff: 'Slow mode is over.',
});

const CHANNELS = ['global', 'help', 'trade'];

/** PURE: the site's word on what you may do ({ role: 'team' | 'helper', slow: { global: until } }), or null. */
export function helpOf(answer) {
  const role = answer?.role;
  if (role !== 'team' && role !== 'helper') return null;
  return { role, slow: slowOf(answer.slow) };
}

/** PURE: the slow channels with when each ends (ms). */
export function slowOf(slow) {
  return Object.fromEntries(CHANNELS.filter((c) => Number(slow?.[c]) > 0).map((c) => [c, Number(slow[c])]));
}

/** PURE: whether a line of `channel` ('global', 'help', 'trade') is yours to hide: a helper's only (the team deletes), not your own. */
export const mayHide = (help, channel, mine = false) => help?.role === 'helper' && !mine && CHANNELS.includes(channel);

/** PURE: when slow mode of a channel ends (0: it is not on). */
export const slowUntil = (help, channel, now = Date.now()) => (Number(help?.slow?.[channel]) > now ? Number(help.slow[channel]) : 0);

/** The Slow mode button as it is now: hidden for anyone else and outside the public channels. */
export function dressSlow(btn, help, channel, now = Date.now()) {
  btn.hidden = !help || !CHANNELS.includes(channel);
  const until = slowUntil(help, channel, now);
  btn.textContent = until > 0 ? HELPER_TEXT.endSlow : HELPER_TEXT.slow;
  btn.title = until > 0 ? HELPER_TEXT.slowOffTip(until) : HELPER_TEXT.slowOnTip;
}
