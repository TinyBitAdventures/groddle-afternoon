/**
 * The Snaps window's Buddies tab (idea I961, Austin 2026-12-30: "smaller"): the snaps your buddies put on
 * the website's Snaps page (groddle-afternoon-site src/SnapsPage.php forGame), newest first, to view or to
 * send their owner an IM about. Glitch had an Updates tab beside its chat, with buddies' new snaps, status
 * notes and replies (glitch-client FeedManager.as, FeedChatArea.as); here there are no notes, likes or
 * feed: the IM is the reply. A snap says the day it was shared, never the hour.
 *
 * Pure (no DOM): features/snaps-feature.js draws it.
 */

import { isSnapUrl } from './snaps.js?v=ef73cea3';

export const BUDDY_SNAPS_TEXT = Object.freeze({
  title: 'Snaps',
  yours: 'Yours',
  buddies: 'Buddies',
  whose: 'Whose snaps',
  foot: 'Shared by your buddies',
  empty: 'None of your buddies have shared a snap yet.',
  emptyHow: 'A snap shows here when its owner opens it in Snaps and chooses Make public.',
  im: 'Send an IM',
  imTip: (name) => `Send ${name} an IM`,
  more: 'Show older snaps',
  moreFrom: (n, name) => `${n} more from ${name}`,
  loading: 'Loading…',
  // The site before this list was there answers 404.
  notYet: 'Your buddies\' snaps are on the website\'s Snaps page for now.',
  report: 'Report',
  reportKicker: 'Snaps',
  today: 'Today',
  yesterday: 'Yesterday',
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day a snap was shared: Today, Yesterday, "December 21", or with its year in another one ('' when unknown). */
export function sharedDay(day, today) {
  if (!DAY.test(String(day || '')) || !DAY.test(String(today || ''))) return '';
  const at = Date.parse(`${day}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(at) || !Number.isFinite(now)) return '';
  if (at >= now) return BUDDY_SNAPS_TEXT.today;
  if (now - at === 86_400_000) return BUDDY_SNAPS_TEXT.yesterday;
  return new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
}

/** One answer of the site as the tab shows it: the site's own pictures, from somebody with a name. */
export function buddySnaps(answer) {
  const today = String(answer?.today || '');
  return (Array.isArray(answer?.snaps) ? answer.snaps : [])
    .filter((x) => isSnapUrl(x?.url) && Number(x?.owner?.id) > 0 && String(x?.owner?.name || '').trim())
    .map((x) => ({
      ...x,
      when: sharedDay(x.day, today),
      more: Math.max(0, Math.floor(Number(x.more) || 0)),
      all: /^\/players\/[a-z0-9][a-z0-9.-]{0,80}\/snaps\/$/.test(String(x.all || '')) ? x.all : '',
    }));
}

/** The list with another answer's snaps after it, each snap once (one shared again meanwhile keeps its first place). */
export function joinSnaps(list, more) {
  const seen = new Set(list.map((x) => x.id));
  return [...list, ...more.filter((x) => !seen.has(x.id) && seen.add(x.id))];
}
