/**
 * Quoin Focus (ticket #1710, idea I722): with its upgrade card you choose which kinds of quoin you
 * collect. One rule: each kind is collected or ignored, and Focus on a kind ignores the others.
 * Pure rules and words; features/quoin-focus-feature.js draws them and answers game.js.
 *
 * - An ignored quoin stays on the street, drawn grey, and touching it does nothing: it is never
 *   asked for from the realtime server or taken here, so it counts toward nothing (no daily count,
 *   no respawn, no shards) and is still there for everyone else.
 * - The filter only ever leaves a quoin; every one that is taken goes the ordinary way
 *   (game.js grabWorldQuoin, features/shared-quoins-feature.js), daily limit and all.
 * - Works on streets, puzzle streets and quest rooms. In Paradise, a Party Space, a race or a game
 *   the quoins are the point, so all of them are collected there (focusWorksHere), as in the quest
 *   rooms whose goal is their quoins (EVERY_QUOIN_ROOMS).
 * - Qurazy is a kind of its own: Focus on another kind never ignores it.
 * - "Leave energy and mood when full" (I1356, Austin 2026-12-31) is one more switch, off to begin with:
 *   energy quoins are left while your energy is full and mood quoins while your mood is, each by its own
 *   meter (meterFull). A mystery quoin is never left by it: nobody knows what it holds.
 */
import { QUOIN_TYPES } from './quoins.js?v=42ba405b';

export const QUOIN_FOCUS_CARD = 'quoin_focus';

/** Every kind, in the quoin sheet's order. */
export const FOCUS_KINDS = Object.freeze(Object.keys(QUOIN_TYPES));

const LABELS = Object.freeze({
  xp: 'iMG', mood: 'Mood', energy: 'Energy', currants: 'Currants', mystery: 'Mystery', favor: 'Favor', time: 'Time', qurazy: 'Qurazy',
});

export const QUOIN_FOCUS_TEXT = Object.freeze({
  title: 'Quoin Focus',
  tip: 'Choose which quoins you collect',
  line: 'Quoins you ignore turn grey and stay where they are.',
  notHere: 'Every quoin counts here, so nothing is ignored until you leave.',
  all: 'Collect every kind',
  choose: 'Choose kinds',
  only: 'Focus',
  full: 'Leave energy and mood when full',
  fullTip: 'They turn grey until you can use them.',
  fullNow: 'full now',
  close: 'Close',
});

/** A kind's name as a heading ("Energy"), and inside a sentence ("energy", but iMG and Qurazy as they are). */
export const kindLabel = (kind) => LABELS[kind] || '';
export const kindWord = (kind) => (kind === 'xp' || kind === 'qurazy' ? kindLabel(kind) : kindLabel(kind).toLowerCase());

/**
 * I1356: the share of a meter that counts as full (energy drops every 90 seconds and high mood every
 * minute, so exactly full lasts moments), and the share it must fall below before its quoins count
 * again, so a coin does not flicker.
 */
export const FULL_AT = 0.95;
export const FULL_UNTIL = 0.9;
/** The kinds that fill a meter. */
export const METER_KINDS = Object.freeze(['mood', 'energy']);

/** Whether a meter counts as full now. `was`: whether it did a moment ago. */
export function meterFull(value, max, was = false) {
  const share = Number(value) / Number(max);
  return share >= (was ? FULL_UNTIL : FULL_AT);
}

/** The saved slice: { ignored: [kind, ...] }, known kinds only, once each, in FOCUS_KINDS order; leaveFull: true while that switch is on. */
export function normalizeQuoinFocus(raw) {
  const list = Array.isArray(raw?.ignored) ? raw.ignored : [];
  return { ignored: FOCUS_KINDS.filter((kind) => list.includes(kind)), ...(raw?.leaveFull === true ? { leaveFull: true } : {}) };
}

/** Whether the setting leaves any quoin at all. */
export const leavesAny = (state) => state.ignored.length > 0 || state.leaveFull === true;

/** The state with "Leave energy and mood when full" on or off. */
export const setLeaveFull = (state, on) => normalizeQuoinFocus({ ...state, leaveFull: on === true });

/** Whether this kind is left because its meter is full. `full`: { energy: boolean, mood: boolean }. */
export const leftWhileFull = (state, kind, full) => state.leaveFull === true && METER_KINDS.includes(kind) && full?.[kind] === true;

export const isIgnored = (state, kind) => state.ignored.includes(kind);

/** The state with one kind ignored or collected. */
export function setIgnored(state, kind, ignored) {
  return normalizeQuoinFocus({ ...state, ignored: ignored ? [...state.ignored, kind] : state.ignored.filter((k) => k !== kind) });
}

/** The state that collects this kind and ignores the others. Qurazy keeps its own setting unless it is the kind. */
export function focusOn(state, kind) {
  if (!FOCUS_KINDS.includes(kind)) return state;
  return normalizeQuoinFocus({
    ...state,
    ignored: FOCUS_KINDS.filter((k) => k !== kind && (k !== 'qurazy' || isIgnored(state, k))),
  });
}

/** Whether this kind is already the only one collected (Qurazy aside). */
export function isFocusedOn(state, kind) {
  return !isIgnored(state, kind) && focusOn(state, kind).ignored.length === state.ignored.length;
}

/** Ignore no kind. The switch for full meters is its own, so it stays as it is. */
export const collectEveryKind = (state = null) => normalizeQuoinFocus({ ...state, ignored: [] });

/**
 * The quest rooms where every quoin counts, by room id (js/features/quest-instances-feature.js ROOM_MODULES), and why:
 * nothing is grey or refused there. Any other room's quoins are left by kind like a street's (quest-rooms/kit.js
 * touchesQuoin); tests/quoin-focus-rooms.test.js holds every room to one or the other.
 */
export const EVERY_QUOIN_ROOMS = Object.freeze({
  rainbow_run: 'thirty coins in thirty seconds is the quest (quests/numismatic_hustle.js, quoins_collected)',
});

/** Where the filter works: an ordinary street, never a private place, an instance or a Party Space. */
export function focusWorksHere({ instance = false, party = false } = {}) {
  return !instance && !party;
}

/**
 * Whether touching this quoin does nothing. `quoin`: { typeId, summersDayRewardIndex }:
 * the post-completion reward Qurazies on the return street are always collected.
 */
export function quoinIgnored(state, quoin, { owned = false, here = true, full = null } = {}) {
  if (!owned || !here || !quoin || !leavesAny(state)) return false;
  if (Number.isInteger(quoin.summersDayRewardIndex)) return false;
  return isIgnored(state, quoin.typeId) || leftWhileFull(state, quoin.typeId, full);
}

/** The rows a click on a quoin of this kind offers (js/ui/context-menu.js). */
export function quoinMenuRows(state, kind) {
  const word = kindWord(kind);
  const off = isIgnored(state, kind);
  return [
    { id: 'focus', label: `Focus on ${word}`, tip: `Collect only ${word} quoins`, disabled: isFocusedOn(state, kind), reason: `You already collect only ${word}.` },
    off
      ? { id: 'collect', label: `Collect ${word}`, tip: `Collect ${word} quoins again` }
      : { id: 'ignore', label: `Ignore ${word}`, tip: `Leave ${word} quoins where they are` },
    ...(state.ignored.length ? [{ id: 'all', label: QUOIN_FOCUS_TEXT.all, tip: 'Ignore nothing' }] : []),
    { id: 'choose', label: QUOIN_FOCUS_TEXT.choose, tip: QUOIN_FOCUS_TEXT.tip, focusBack: false },
  ];
}

/** The state after a row of quoinMenuRows (`choose` changes nothing). */
export function applyQuoinRow(state, kind, id) {
  if (id === 'focus') return focusOn(state, kind);
  if (id === 'ignore') return setIgnored(state, kind, true);
  if (id === 'collect') return setIgnored(state, kind, false);
  if (id === 'all') return collectEveryKind(state);
  return state;
}

/** Grey, a little brighter than the art's own light, as a colour matrix (street-render.js flashColorMatrixFilter). */
const GREY_ROW = Object.freeze([0.3086, 0.6094, 0.082, 0, 0]);
export const GREY_MATRIX = Object.freeze([...GREY_ROW, ...GREY_ROW, ...GREY_ROW, 0, 0, 0, 1, 0]);
/** Qurazy and time quoins are pale already, so an ignored quoin is see-through too. */
export const GREY_ALPHA = 0.7;

/** Extra world px round the coin a finger may miss by. */
export const TOUCH_PAD = 6;
