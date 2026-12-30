/**
 * #2073 (Yen, 2026-12-29): a placed Magic Stick's "change radius" asks, as Glitch's did. Rules and words only: no DOM.
 *
 * GameServerJS items/magic_pig_stick.js verbs.change_radius 101-134 (and the chicken and butterfly sticks', the same)
 * opened a conversation on the stick, "How wide should I let the animals roam?", with five choices, Very wide 300 down
 * to Very Tight 50; onConversation 326-336 set the stick's `distance` to the chosen value. The remake had each press
 * step to the next size instead, so reaching one meant pressing up to four times. Now the stick asks again, in the
 * game's own talk bubble beside it (features/animal-husbandry-feature.js askStickRadius). Ours: the size it has now is
 * marked ("Now" under it), and a Never mind closes it without a change (Glitch's had only the five).
 */
import { STICK_DISTANCE, STICK_RADIUS_CHOICES } from './animal-husbandry.js?v=8f1a9b6a';

export const STICK_RADIUS_TEXT = Object.freeze({
  /** magic_pig_stick.js 127: the conversation's line. */
  ask: 'How wide should I let the animals roam?',
  now: 'Now',
  cancel: 'Never mind',
  between: (a, b) => `Now it is as it came, between ${a} and ${b}.`,
  under: (a) => `Now it is as it came, a little tighter than ${a}.`,
  over: (a) => `Now it is as it came, a little wider than ${a}.`,
  asCame: 'as it came',
  subtitle: (many, size) => `${many} roam: ${size}`,
});

/** A stick's distance as one of the five sizes: an old or odd saved value reads as the default (250 is none of them). */
export function stickRadiusNow(row) {
  const d = Number(row?.distance);
  return Number.isFinite(d) && d > 0 ? d : STICK_DISTANCE;
}

/** The five as Glitch listed them, widest first ({ label, value }), and the size a distance is (null for none of them). */
export function stickRadiusChoice(distance) {
  return STICK_RADIUS_CHOICES.find((c) => c.value === Number(distance)) || null;
}

/**
 * PURE: the bubble's words. Glitch's line, and when the stick has none of the five (a new stick: 250, magic_pig_stick.js
 * instanceProps 27) a second line saying where it sits, so the size it has now always shows.
 */
export function stickRadiusAskText(row) {
  const now = stickRadiusNow(row);
  if (stickRadiusChoice(now)) return STICK_RADIUS_TEXT.ask;
  const wider = [...STICK_RADIUS_CHOICES].reverse().find((c) => c.value > now);
  const tighter = STICK_RADIUS_CHOICES.find((c) => c.value < now);
  const where = wider && tighter ? STICK_RADIUS_TEXT.between(wider.label, tighter.label) : wider ? STICK_RADIUS_TEXT.under(wider.label) : STICK_RADIUS_TEXT.over(tighter.label);
  return `${STICK_RADIUS_TEXT.ask}\n${where}`;
}

const MANY = Object.freeze({ magic_pig_stick: 'Piggies', magic_chicken_stick: 'Chickens', magic_butterfly_stick: 'Butterflies' });

/** PURE: a placed stick's line under its name: how close its animals keep, by the size's name. */
export function stickRadiusSubtitle(row) {
  const many = MANY[row?.classTsid] || 'Animals';
  return STICK_RADIUS_TEXT.subtitle(many, stickRadiusChoice(stickRadiusNow(row))?.label || STICK_RADIUS_TEXT.asCame);
}

/**
 * PURE: the bubble's choices, in Glitch's order (widest first), the one the stick has now with a "Now" hint, then
 * Never mind (the dialog's cancel: Escape and a click outside make it). [{ label, value, hint?, current?, cancel? }]
 */
export function stickRadiusChoices(row) {
  const now = stickRadiusNow(row);
  return [
    ...STICK_RADIUS_CHOICES.map((c) => (c.value === now ? { label: c.label, value: c.value, hint: STICK_RADIUS_TEXT.now, current: true } : { label: c.label, value: c.value })),
    { label: STICK_RADIUS_TEXT.cancel, value: 'cancel', cancel: true },
  ];
}

/**
 * PURE: the size a picked value sets, or null (cancelled, closed, or anything that is not one of the five: the same
 * limits as ever, 50 to 300). onConversation's parseInt(msg.choice), held to the list.
 */
export function pickStickRadius(value) {
  if (value == null || value === 'cancel' || value === '' || typeof value === 'boolean') return null;
  return stickRadiusChoice(value);
}
