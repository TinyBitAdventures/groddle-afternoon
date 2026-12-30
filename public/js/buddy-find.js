/**
 * I597: add a buddy by name. A whole name typed in the Buddies search box finds that one player
 * (features/buddies-feature.js draws it). It is the lookup that starts an IM (/im <name>, the site's
 * ChatPeople::find): the exact name, letter case aside, never a part of one, so nobody can list players by
 * trying letters. It is asked for (Enter, or the button), never while the letters are typed.
 *
 * Glitch's contact list had an Add Friends button that opened a page on the website; what that page
 * offered is not in the files that survive, so the words here are ours.
 */

export const BUDDY_FIND_TEXT = Object.freeze({
  ask: 'For anyone else, type their whole name.',
  go: (name) => `Find a player named ${name}`,
  looking: 'Looking for that name…',
  found: 'But there is a player with this name.',
  missing: 'And no player has exactly that name.',
  failed: 'Could not look up that name right now. Try again in a moment.',
  self: 'That is you.',
  section: 'Not a buddy yet',
  told: 'They will be told',
  add: 'Add buddy',
});

/** The site's longest name for the lookup (ChatPeople::find). */
export const BUDDY_FIND_MAX = 40;

/** PURE: a typed name as the site reads it: one line, single spaces. */
export function wholeName(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

const key = (v) => wholeName(v).toLowerCase();

/** PURE: whether the lists already hold someone with exactly this name (a buddy, who added you, who you block). */
export function nameHeld(list, name) {
  const k = key(name);
  return Boolean(k) && ['buddies', 'reverse', 'ignoring'].some((l) => (list?.[l] || []).some((e) => key(e.name) === k));
}

/**
 * The lookup's state: { name, state: 'looking' | 'found' | 'missing' | 'failed' | 'self', player, message }.
 * at(name) is it for the name in the box now, or null when that name was not looked up. An answer that
 * comes after another name was asked for is dropped.
 */
export function createBuddyFind({ find, me = () => 0, onChange = () => {} }) {
  let now = null;
  return {
    at: (name) => (now && now.key === key(name) ? now : null),
    async look(typed) {
      const name = wholeName(typed);
      if (!name || [...name].length > BUDDY_FIND_MAX) return null;
      if (now?.key === key(name) && (now.state === 'looking' || now.state === 'found')) return now;
      const mine = { key: key(name), name, state: 'looking', player: null, message: '' };
      now = mine;
      onChange();
      try {
        const p = (await find(name))?.player;
        const id = Math.floor(Number(p?.id)) || 0;
        if (!(id > 0)) mine.state = 'missing';
        else if (id === Number(me())) mine.state = 'self';
        else {
          mine.player = { id, name: wholeName(p.name) || name };
          mine.state = 'found';
        }
      } catch (err) {
        mine.state = 'failed';
        mine.message = Number(err?.status) === 429 ? String(err.message || '') : '';
      }
      if (now === mine) onChange();
      return mine;
    },
  };
}
