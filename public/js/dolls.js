/**
 * The philosopher dolls (report #669): the Ayn Rand, Friedrich Nietzsche and Ludwig Wittgenstein
 * Dolls. In Glitch a summoned Rube could offer one (items/doll_*.js canRubeOffer, defined by
 * include/doll: was_summoned and a 10% roll, with something worth 1,500+ in your pack; js/rube.js
 * makeRubeOffer), and each has Pull string: a quote shuffled from its getQuotes in a 10 s bubble and
 * "The doll starts to speak: ..." in the activity (verbs.pull_string). The Ayn Rand Doll's Share
 * always refuses (verbs.share). Words: js/doll-quotes-data.js (tools/dolls/build.mjs). Pure.
 */
import { DOLL_WORDS } from './doll-quotes-data.js?v=4a65f767';

export const PHILOSOPHER_DOLLS = Object.freeze(Object.keys(DOLL_WORDS));

export const DOLL_TEXT = Object.freeze({
  pullString: 'Pull string',
  pullTip: 'You suspect the doll might say something',
  share: 'Share',
  shareTip: 'Share your loot with others',
});

export function isPhilosopherDoll(classTsid) {
  return Object.hasOwn(DOLL_WORDS, String(classTsid || ''));
}

/** One quote for a pull of the string (utils.shuffle(getQuotes()).pop(): any one, evenly). */
export function dollQuote(classTsid, rng = Math.random) {
  const list = DOLL_WORDS[classTsid]?.quotes || [];
  if (!list.length) return '';
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** "The doll starts to speak: "..."" (verbs.pull_string). */
export function dollSpeakLine(quote) {
  return `The doll starts to speak: "${quote}"`;
}

/** A doll's own Share refusal, or '' when it has no Share verb. */
export function dollShareLine(classTsid) {
  return DOLL_WORDS[classTsid]?.share || '';
}

/** The pack verbs a doll has beyond pick up, give and drop. */
export function dollPackVerbs(classTsid) {
  if (!isPhilosopherDoll(classTsid)) return [];
  const rows = [];
  if (dollShareLine(classTsid)) rows.push({ id: 'share', label: DOLL_TEXT.share, enabled: true, tooltip: DOLL_TEXT.shareTip });
  rows.push({ id: 'pull_string', label: DOLL_TEXT.pullString, enabled: true, tooltip: DOLL_TEXT.pullTip, primary: true });
  return rows;
}
