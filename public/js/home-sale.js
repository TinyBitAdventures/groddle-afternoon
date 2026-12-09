/**
 * #1123 (ours): selling a home asks first, and says what goes with it.
 *
 * Glitch sold a home only through the website's admin routes (GameServerJS locations/inc_admin.js
 * admin_sell 53-58, calling inc_pols.js pols_sellHouse 126-290: 80% of the cost back, the keys taken,
 * everyone inside teleported out, trophies to the owner, the collectibles and imbued Teleportation
 * Scripts given back); the game client had no sell button and no confirmation of its own (glitch-client
 * has none). Here Sell is a verb on the home's own door, beside Enter (features/quarter-feature.js,
 * features/treehouse-feature.js), so one slip of the finger sold an apartment (#1123). Now:
 *
 * - the menu row is marked `danger` (red, after the others, a gap above it: game.js renderVerbMenu), so
 *   it never sits where Enter does;
 * - the question names everything that goes or is packed away (homeSaleLines: what
 *   homes-feature apartmentGiveBack / treehouseGiveBack and quarter-feature release really do), and
 *   its Sell button is red, on the far side from Keep it, does nothing for HOME_SALE_ARM_MS after the
 *   card opens (a double click on the menu row never reaches it), and Enter never presses it
 *   (js/ui/enter-primary.js): Keep it has the focus.
 */
/** 3,200 (as js/quarter.js currantsText; not imported, so this file stays free of the Quarter's data). */
const currantsText = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');

/** The Sell button waits this long after the question opens before it answers a press. */
export const HOME_SALE_ARM_MS = 800;

/** The kinds of home that can be sold. */
export const HOME_SALE_KINDS = Object.freeze(['apartment', 'treehouse', 'lot']);

/**
 * PURE: what selling a home of `kind` does, one plain line each, in the order a player would worry
 * about them. Each line is what the sale code does (tests/home-sale-1123.test.js checks them against it).
 */
export function homeSaleLines(kind) {
  if (kind === 'apartment') {
    return [
      'Your furniture goes back to your Furniture tab. How you arranged it is not kept.',
      'What your cabinets, display boxes and floor hold is packed into a Moving Box in your house.',
      'Your balcony goes back to its one garden. Crops come back as seeds or a harvest in the Moving Box, and what you built there with imagination is not given back.',
      'Your walls, floor and ceiling stay as you chose them, for your next apartment.',
    ];
  }
  if (kind === 'treehouse') {
    return [
      'Your furniture goes back to your Furniture tab. How you arranged it is not kept.',
      'What your cabinets hold and what lies on the deck is packed into a Moving Box in your house.',
      'Its yard goes back to bare ground. Crops come back as seeds or a harvest in the Moving Box, and what you built there with imagination is not given back.',
      'Its walls, floor, style and the name on its porch go back to the start.',
    ];
  }
  return [
    'Its name sign comes down.',
    'If your house shows this lot\'s own house, it goes back to the house you had before.',
    'Your home street and your house are not touched.',
  ];
}

/** PURE: the Sell button's words: what comes back, or Give it up for a home that was free. */
export function homeSaleYes(back) {
  const n = Math.max(0, Math.floor(Number(back) || 0));
  return n > 0 ? `Sell for ${currantsText(n)} currants` : 'Give it up';
}

/** The answer that keeps it (the button with the focus). */
export const HOME_SALE_NO = 'Keep it';

/**
 * PURE: the question's text (js/quest-text.js markup: <br> only): what comes back, then
 * what goes. `label` the home's name ("204 Gregarious Towers"), `back` the currants it brings back.
 */
export function homeSaleText({ kind, label = '', back = 0 } = {}) {
  const n = Math.max(0, Math.floor(Number(back) || 0));
  // A lot's name is the player's own (#807): no markup of its own reaches the card.
  const name = String(label || 'this home').replace(/[<>]/g, '');
  const head = n > 0 ? `Sell ${name} back for ${currantsText(n)} currants?` : `Give up ${name}? You got it free, so nothing comes back.`;
  const lines = homeSaleLines(kind).map((line) => `• ${line}`);
  return [head, '', ...lines].join('<br>');
}

/**
 * The options for engine.scriptedDialogue (game.js openScriptedQuestDialogue `danger`) that ask before
 * a home is sold; `onYes` sells it.
 */
export function homeSaleDialog({ kind, label, back, title, onYes }) {
  const yes = homeSaleYes(back);
  return {
    title: title || (kind === 'apartment' ? 'Sell this apartment?' : kind === 'treehouse' ? 'Sell this treehouse?' : 'Sell this lot?'),
    kicker: label,
    beats: [{ text: homeSaleText({ kind, label, back }), response: yes }],
    cancelable: true,
    primaryLabel: yes,
    cancelLabel: HOME_SALE_NO,
    danger: true,
    onComplete: onYes,
  };
}
