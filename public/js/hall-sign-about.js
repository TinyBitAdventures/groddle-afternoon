/**
 * I1226 (ours): what a Group Hall's sign outside says of its group: the start of the group's own description, who can
 * join, how many are in it, and rows to join or to read all of it. Glitch's groups had a description (group.js 24-35)
 * and told an outsider only whose property a hall was (inc_houses.js 500).
 *
 * The words are the group's description from Menu, Groups (its administrator writes it; the site filters it), as the
 * site's hall answer has them (groddle-afternoon-site src/GroupReports.php about(): `about` { text, mode, members }, null
 * for a private group, whose sign says none of this). Joining and asking go through the Groups window's own calls
 * (features/groups-feature.js groupJoinFrom), so the site's same rules settle them. Pure; the feature is
 * features/hall-sign-about-feature.js.
 */

import { GROUP_TEXT } from './groups.js?v=6e197b84';

/** The most of the description the sign shows; About this group has all of it (up to 300). */
export const SIGN_CUT = 140;

/** A report's reason, at most (the site's GroupReports::WHY_MAX). */
export const GROUP_REPORT_WHY_MAX = 500;

export const SIGN_VERBS = Object.freeze({ join: 'hall_group_join', ask: 'hall_group_ask', takeBack: 'hall_group_take_back', about: 'hall_group_about' });

export const SIGN_TEXT = Object.freeze({
  members: (n) => `${n} ${n === 1 ? 'member' : 'members'}`,
  public: 'Anyone can join',
  request: 'Anyone can ask to join',
  join: 'Join this group',
  joinTip: 'You can join at once. Its members will see it in their chat.',
  joinAsk: (name) => `Join ${name}? Its group chat opens in your Chats, and you can leave any time from Menu, Groups.`,
  joinYes: 'Join',
  invitedTip: 'You are invited, so you can join at once.',
  ask: GROUP_TEXT.ask,
  askTip: 'Its administrator or an officer will answer.',
  askAsk: (name) => `Ask to join ${name}? Its administrator or an officer will answer.`,
  no: 'Never mind',
  takeBack: 'Take back your request',
  takeBackTip: 'You asked to join. Its administrator or an officer will answer.',
  about: 'About this group',
  aboutTip: 'Read what the group says about itself',
  kicker: 'About this group',
  noWords: 'This group has not written about itself yet.',
  yours: 'You are in this group.',
  report: 'Report',
  reportTitle: 'Report this group?',
  reportLabel: 'What is wrong with its name or description?',
  reportHint: "The group's name and description go to the people who run the game, with who its administrator is.",
  reportSend: 'Send report',
  reported: 'Thanks. Your report was sent.',
  reportedAlready: 'You have reported these words already.',
  reportFailed: "That didn't send. Try again in a moment.",
  demo: 'This hall is for practice, so nothing was sent.',
});

/** PURE: the site's `about`, checked: { text, mode, members }, or null (a private group, or a site that says nothing of it). */
export function normalizeAbout(a) {
  const mode = a?.mode === 'public' || a?.mode === 'request' ? a.mode : null;
  if (!mode) return null;
  return { text: String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 300), mode, members: Math.max(0, Math.floor(Number(a.members) || 0)) };
}

/** PURE: the description's start, cut between words. */
export function signCut(text, max = SIGN_CUT) {
  const chars = [...String(text || '').trim()];
  if (chars.length <= max) return chars.join('');
  const cut = chars.slice(0, max).join('');
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:!?]+$/, '')}…`;
}

/** PURE: "Anyone can join · 12 members". */
export const signNote = (about) => `${SIGN_TEXT[about.mode]} · ${SIGN_TEXT.members(about.members)}`;

/**
 * PURE: the sign's rows for this player. `place` is their place by the site's groups list (features/groups-feature.js
 * groupPlace: { member, invited, asking, full }), null before it has come: then nothing about joining is said.
 */
export function signVerbs(about, place) {
  if (!about) return [];
  const row = (id, label, tooltip, enabled = true) => ({ id, label, tooltip, enabled, durationMs: 0 });
  const rows = [];
  if (place && !place.member) {
    const full = place.full ? GROUP_TEXT.limit(place.full) : '';
    if (about.mode === 'public' || place.invited) rows.push(row(SIGN_VERBS.join, SIGN_TEXT.join, full || (place.invited ? SIGN_TEXT.invitedTip : SIGN_TEXT.joinTip), !full));
    else if (place.asking) rows.push(row(SIGN_VERBS.takeBack, SIGN_TEXT.takeBack, SIGN_TEXT.takeBackTip));
    else rows.push(row(SIGN_VERBS.ask, SIGN_TEXT.ask, full || SIGN_TEXT.askTip, !full));
  }
  rows.push(row(SIGN_VERBS.about, SIGN_TEXT.about, SIGN_TEXT.aboutTip));
  return rows;
}
