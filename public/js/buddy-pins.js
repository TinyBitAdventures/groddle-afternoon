/**
 * #1926: pin the buddies you talk to most to the top of your list. The words and the player menu's row;
 * the order is js/buddies.js sortBuddies, the pin itself is kept by the site (groddle-afternoon-site
 * src/Buddies.php pin()) on your own row. Apart from js/buddies.js so the phone page, which has no
 * buddy list, does not load it. Pure (no DOM).
 */
export const BUDDY_PIN_VERBS = Object.freeze({ pin: 'buddy_pin', unpin: 'buddy_unpin' });

export const BUDDY_PIN_TEXT = Object.freeze({
  section: 'Pinned',
  pinVerb: 'Pin to top',
  pinTip: 'Keep them at the top of your buddy list. Only you can see this',
  unpinVerb: 'Unpin',
  unpinTip: 'Put them back in order on your buddy list',
  pinSub: 'Keep them above everyone else',
  unpinSub: 'Back in order with the rest',
  pinned: (name) => `${name} is pinned to the top of your buddies.`,
  unpinned: (name) => `${name} is not pinned any more.`,
});

export const isPinned = (list, id) => Boolean(list?.buddies.some((b) => b.id === id && b.pinned));

/** PURE: the player menu's row for a buddy you hold (just above Remove from Friends), or none. */
export function pinVerbs(list, player) {
  const id = Number(player?.id) || 0;
  if (!id || !list?.buddies.some((b) => b.id === id)) return [];
  const on = isPinned(list, id);
  return [{
    id: on ? BUDDY_PIN_VERBS.unpin : BUDDY_PIN_VERBS.pin,
    label: on ? BUDDY_PIN_TEXT.unpinVerb : BUDDY_PIN_TEXT.pinVerb,
    tooltip: on ? BUDDY_PIN_TEXT.unpinTip : BUDDY_PIN_TEXT.pinTip,
    enabled: true, reason: '', durationMs: 0, sort: 1,
  }];
}
