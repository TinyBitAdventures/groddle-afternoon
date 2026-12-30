/**
 * Upgrade cards of the remake's own, beside the 275 of js/imagination-data.js (generated from
 * GameServerJS; never edited by hand). Same shape as a generated card, plus `remakeOnly`: the
 * Encyclopedia says it is new in Groddle and the inventory lists it apart from Tiny Speck's.
 * js/imagination.js merges the two; what a card does here is said in js/imagination-remake.js.
 * Card art is made of the client's own layers (assets/imagination/cards). Quoin Focus's quoins are its
 * art_quoinmultiple with the two behind in grey (tools/imagination/quoin-focus-art.mjs).
 */
/** Card art layers beside the client's (imagination-data.js CARD_ART_LAYERS). */
export const REMAKE_CARD_ART = Object.freeze(['art_quoinfocus']);

export const REMAKE_CARDS = Object.freeze({
  // #1710, idea I722 (js/quoin-focus.js). Level 10, as Quoiner the Market I; 6,000 iMG
  // (Austin 2026-12-22, first proposed at 2,000): handy with a nearly full tank, and it adds no income.
  quoin_focus: {
    name: 'Quoin Focus',
    desc: 'Choose which kinds of quoin you collect. Click a quoin, or open Quoin Focus in the Menu. In Rainbow Run you still collect them all.',
    cost: 6000,
    chance: 6,
    max_uses: 1,
    config: { bg: 'blue', pattern: 'upgrade', suit: 'upgrade', art: 'quoinfocus', icon: 'upgrade' },
    conditions: [{ type: 2, level: 10 }],
    rewards: [],
    remakeOnly: true,
  },
});
