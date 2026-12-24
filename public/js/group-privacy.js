/**
 * I461: a group's administrator changes who can join it, in the game's edit form (features/groups-feature.js)
 * and on the group's Manage page on the website (groddle-afternoon-site src/Groups.php and GroupPages.php,
 * which say the same words). Ours: Glitch asked once, when the group was made (group.js 33 mode), and
 * admin_edit (group.js 494-499) changed only the name and description.
 *
 * - Going private keeps every member and the invitations already sent. The group leaves Find Groups at once,
 *   nobody joins without an invitation, and its hall's sign reads "A Private Group" (quest.js 1850).
 * - Going public asks first: a new member reads the group chat's recent lines.
 */

const s = (v) => String(v ?? '').trim();

/** The two choices, in the Make a group form's order. */
export const GROUP_MODES = Object.freeze([
  Object.freeze({ id: 'public', label: 'Public: anyone' }),
  Object.freeze({ id: 'private', label: 'Private: by invitation' }),
]);

// Ours: these words.
export const PRIVACY_TEXT = Object.freeze({
  who: 'Who can join',
  yes: 'Make it public',
  no: 'Never mind',
  failed: 'Who can join did not change. Try again in a moment.',
  now: (name, mode) => `${s(name)} is ${mode === 'private' ? 'private' : 'public'} now.`,
});

/** PURE: what happens if the group ({ members, hall }) goes to `mode`, for the line under the choice. */
export function privacyLine({ members = 0, hall = null } = {}, mode) {
  if (mode === 'private') {
    const n = Math.max(0, Math.floor(Number(members) || 0));
    const stay = n === 1 ? 'You stay in it.' : `Your ${n} members stay.`;
    return hall
      ? `${stay} Your hall's sign will read "A Private Group" to everyone else, and the group leaves Find Groups.`
      : `${stay} The group leaves Find Groups, and new members need an invitation.`;
  }
  return `Anyone can find the group and join it. New members can read the group chat's recent lines.${hall ? " Your hall's sign will show the group's name." : ''}`;
}

/** The question before a private group goes public. */
export const publicAsk = (name) => `Make ${s(name)} public? Anyone can join, and new members can read the group chat's recent lines.`;

/**
 * PURE: the groups Find Groups shows once group `id` goes to `mode`: a private one is gone at once.
 * null (nothing found yet) stays null.
 */
export function foundAfter(groups, id, mode) {
  if (!Array.isArray(groups)) return groups;
  return mode === 'private' ? groups.filter((g) => g.id !== id) : groups.map((g) => (g.id === id ? { ...g, mode } : g));
}
