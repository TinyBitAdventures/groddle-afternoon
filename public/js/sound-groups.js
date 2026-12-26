/**
 * I784 (Austin 2026-12-25): the effects are two groups with a slider each, "World" (animals, trees, tools,
 * quest clues) and "Buttons and fanfares" (clicks, windows, award cards, the Daily Game Card). Ours: Glitch had
 * one slider for effects and one for music (AudioControl.as 45). A sound is the world's unless it is listed
 * here, so a new sound is never lost by turning the fanfares down.
 */
import { SOUND_CATEGORIES } from './sound-keys.js?v=c5e48df6';

/** The two groups by the level each follows (js/audio-pref.js AUDIO_LEVEL_KEYS). */
export const WORLD_SOUNDS = 'effects';
export const INTERFACE_SOUNDS = 'interface';

/** The names on the sliders; short is the Sound popover's. music has its hint here only: it is no group of effects (js/music-scale.js). */
export const SOUND_GROUP_TEXT = Object.freeze({
  effects: Object.freeze({ title: 'World', short: 'World', hint: 'Animals, trees, tools and quest clues.' }),
  interface: Object.freeze({ title: 'Buttons and fanfares', short: 'Buttons', hint: 'Clicks, award cards and the Daily Game Card.' }),
  music: Object.freeze({ title: 'Music', short: 'Music', hint: 'The middle is the usual level. Further right is louder.' }),
});

/** Catalogued as ui, but heard from something in the world. */
const UI_BUT_WORLD = new Set([
  'CAMERA_SHUTTER', 'CAMERA_WIND', 'CLOUD1', 'CLOUD2', 'CLOUD3', 'CLOUD4', 'CLOUD5', 'CLOUD6', 'CLOUD7', 'DOOR_CLOSE', 'DOOR_OPEN',
  'ELEVATOR_OPENS', 'HI_FLOWERS', 'HI_FLOWERS_2X', 'HI_FLOWERS_HIT', 'Prisencolinensinainciusol', 'TRIPLE_JUMP', 'trumpet',
]);
/** Fanfares, notices and presses catalogued as something else. The Daily Game Card's wheel is SPINNING_WHEEL; HEARTBEAT, beside it in the catalogue, is a quest's clue and stays the world's. */
const FANFARES = new Set([
  'ACHIEVEMENT_UNLOCKED', 'BADGE_FANFARE', 'BUTTON_2', 'CANCEL_DISPATCHER', 'CLIENT_LOADED', 'DISCOVER_USEFUL_NEW_ITEM',
  'DONATION_RECIEVE_EMBLEM', 'GAME_STARTING_SOON', 'GREETING_NEEDED', 'HAS_MAIL', 'IMAGINATION_PURCHASE', 'LEVEL_UP', 'MAILBOX_ALL_DONE',
  'NEWDAY', 'NEWXP_YOU', 'PACKAGE_SENT', 'QUEST_ACCEPT', 'QUEST_COMPLETE', 'QUEST_OFFER', 'SAVE_AND_CHECKOUT', 'SHRINE_EMBLEM',
  'SKILL_ACHIEVED', 'SPINNING_WHEEL', 'TROPHY_RECEIVED', 'UI_PANEL_CLOSE', 'UI_PANEL_OPEN', 'UI_TOGGLE', 'VERB_MENU_OPEN',
]);

/** PURE: the group of a sound key. */
export function soundGroupOf(key) {
  if (FANFARES.has(key)) return INTERFACE_SOUNDS;
  const category = SOUND_CATEGORIES[key];
  if (category === 'ui') return UI_BUT_WORLD.has(key) ? WORLD_SOUNDS : INTERFACE_SOUNDS;
  // The rainbows with words across the screen (RAINBOW_GOODJOB and the rest).
  return category === 'reward' && /^RAINBOW_/.test(key) ? INTERFACE_SOUNDS : WORLD_SOUNDS;
}
/** The lists, for their test. */
export const SOUND_GROUP_LISTS = Object.freeze({ uiButWorld: [...UI_BUT_WORLD], fanfares: [...FANFARES] });
