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
 * - #1123 part 2: the question's last line says a rebuy of the same home within one game day puts its
 *   arrangement and settings back (js/home-buyback.js), and what it does not (balcony or yard, Moving Box).
 * - A model home (own-a-model-home; Austin 2026-12-26: no way back after a mistake, "only a clear red warning naming
 *   what is lost") costs up to 200,000 and gives back half: its question opens with that warning (homeSaleLost), in
 *   bold, which a danger card draws red (style.css .quest-dialogue[data-danger] .quest-dialogue-copy b).
 */
import { GAME_DAY_MS } from './game-day.js?v=fbd5cf0d';
import { homeKindRow } from './home-kinds.js?v=c82a73fb';

/** #1123 part 2 (js/home-buyback.js HOME_BUYBACK_MS, one game day): a rebuy within four real hours puts the home back. */
const HOME_BUYBACK_HOURS = GAME_DAY_MS / 3_600_000;

/** 3,200 (as js/quarter.js currantsText; not imported, so this file stays free of the Quarter's data). */
const currantsText = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');

/** The Sell button waits this long after the question opens before it answers a press. */
export const HOME_SALE_ARM_MS = 800;

/** The kinds of home that can be sold. */
export const HOME_SALE_KINDS = Object.freeze(['apartment', 'treehouse', 'lot', 'model']);

/** I1277: the machines set down there (features/home-machines-feature.js giveBack; online the site's HomeMachines::giveBack). */
const MACHINES_LINE = 'Machines you set down there come back to your pack, with what you made in them. What somebody else made in one goes to them.';

/** PURE: what is gone for good when a home of `kind` is sold, for the red warning; [] where the lines say all of it. `paid` what it cost, `back` what comes back. */
export function homeSaleLost(kind, { paid = 0, back = 0 } = {}) {
  if (kind !== 'model') return [];
  const lost = Math.max(0, Math.floor(Number(paid) || 0) - Math.floor(Number(back) || 0));
  return [
    ...(lost > 0 ? [`${currantsText(lost)} of the ${currantsText(paid)} currants you paid.`] : []),
    'Every garden, Patch and tree you have there, and all the imagination they cost.',
    'Every key to it that you gave out.',
    'The home itself: anybody can buy it at once.',
  ];
}

/**
 * PURE: what selling a home of `kind` does, one plain line each, in the order a player would worry
 * about them. Each line is what the sale code does (tests/home-sale-1123.test.js checks them against it).
 */
export function homeSaleLines(kind, { room = 0 } = {}) {
  if (kind === 'apartment') {
    return [
      'Your furniture goes back to your Furniture tab.',
      'What your cabinets, display boxes and floor hold is packed into a Moving Box in your house. So are its animals, each as its egg.',
      MACHINES_LINE,
      'Your balcony goes back to its one garden. Crops come back as seeds or a harvest in the Moving Box, and what you built there with imagination is not given back.',
      'Your walls, floor and ceiling stay as you chose them, for your next apartment.',
      `Buy this apartment back within one game day (${HOME_BUYBACK_HOURS} hours) and the furniture still in your Furniture tab goes back where it was, with your name plaque as it was. The balcony and the Moving Box stay as they are.`,
    ];
  }
  if (kind === 'treehouse') {
    return [
      'Your furniture goes back to your Furniture tab.',
      'What your cabinets hold and what lies on the deck is packed into a Moving Box in your house. So are its animals, each as its egg.',
      MACHINES_LINE,
      'Its yard goes back to bare ground. Crops come back as seeds or a harvest in the Moving Box, and what you built there with imagination is not given back.',
      'Its walls, floor, style and the name on its porch go back to the start.',
      `Buy this treehouse back within one game day (${HOME_BUYBACK_HOURS} hours) and the furniture still in your Furniture tab goes back where it was, with its walls, floor, style and name as they were. The yard and the Moving Box stay as they are.`,
    ];
  }
  if (kind === 'model') {
    return [
      'Your furniture goes back to your Furniture tab.',
      'Your things and animals are packed into a Moving Box in your house, with your crops as seeds or a harvest.',
      `Buy this home again at the full price within one game day (${HOME_BUYBACK_HOURS} hours) and the furniture still in your Furniture tab goes back where it was.`,
    ];
  }
  if (kind !== 'lot') return [];
  if (Number(room) > 0) {
    return [
      'Your furniture in this house goes back to your Furniture tab.',
      'What its cabinets, display boxes and floor hold is packed into a Moving Box in your house. So are its animals, each as its egg.',
      MACHINES_LINE,
      'Its back yard goes back to bare ground. Crops come back as seeds or a harvest in the Moving Box, and what you built there with imagination is not given back.',
      'Its name sign comes down. Your home street and your other homes are not touched.',
      `Buy this lot back within one game day (${HOME_BUYBACK_HOURS} hours) and the furniture still in your Furniture tab goes back where it was, with its name sign and house style as they were. The back yard and the Moving Box stay as they are.`,
    ];
  }
  return [
    'Its name sign comes down.',
    'If your house shows this lot\'s own house, it goes back to the house you had before.',
    'Your home street and your house are not touched.',
    `Buy this lot back within one game day (${HOME_BUYBACK_HOURS} hours) and its name sign and house come back as they were.`,
  ];
}

/** Said when a Piggy Feeder there holds food: it keeps how much, never which (js/animal-husbandry.js depositFeeder, as Glitch's did), so it can't be given back. */
export const HOME_SALE_FEEDER = 'Food left in a Piggy Feeder is not returned.';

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
export function homeSaleText({ kind, label = '', back = 0, paid = 0, left = [], room = 0 } = {}) {
  const n = Math.max(0, Math.floor(Number(back) || 0));
  // A lot's name is the player's own (#807): no markup of its own reaches the card.
  const name = String(label || 'this home').replace(/[<>]/g, '');
  const head = n > 0 ? `Sell ${name} back for ${currantsText(n)} currants?` : `Give up ${name}? You got it free, so nothing comes back.`;
  // `left`: what in this very home can't be packed (features/homes-feature.js homeSaleLeft), with what is lost where that has a list of its own.
  const red = homeSaleLost(kind, { paid, back: n });
  const lost = red.length ? [...red, ...left] : [];
  const lines = [...homeSaleLines(kind, { room }), ...(red.length ? [] : left)].map((line) => `• ${line}`);
  if (!lost.length) return [head, '', ...lines].join('<br>');
  return [head, '', '<b>You lose, and it can\'t be undone:</b>', ...lost.map((line) => `<b>• ${line}</b>`), '', 'What you keep:', ...lines].join('<br>');
}

const BACK_FOR = `${HOME_BUYBACK_HOURS} hours to buy it back`;
const OWN_MACHINES = { icon: 'tool', text: 'Machines, with what you made in them. What others made goes to them' };
const CROPS = { icon: 'leaf', text: 'Crops, as seeds or a harvest in the Moving Box' };

/**
 * PURE (W465): homeSaleLines and homeSaleLost as the Modern card's two columns (js/ui/dialog-card.js), a few words each: what is gone
 * for good, and what you keep. `left` (what can't be packed) is gone. Classic shows the whole lines (homeSaleText).
 */
export function homeSaleParts(kind, { room = 0, left = [] } = {}) {
  const gone = left.map((text) => ({ icon: 'box', text: String(text).replace(/\.$/, '') }));
  const sofa = { icon: 'sofa', text: 'Furniture, back in your Furniture tab' };
  const packed = (what) => ({ icon: 'box', text: `${what}, and animals as eggs, in a Moving Box in your house` });
  if (kind === 'apartment') {
    return {
      lost: [{ icon: 'leaf', text: 'What you built on the balcony with imagination. It goes back to one garden' }, ...gone],
      keep: [sofa, packed('What cabinets, display boxes and the floor hold'), OWN_MACHINES, CROPS, { icon: 'brush', text: 'Your walls, floor and ceiling, for your next apartment' }, { icon: 'clock', text: `${BACK_FOR} with furniture and name plaque in place` }],
    };
  }
  if (kind === 'treehouse') {
    return {
      lost: [{ icon: 'leaf', text: 'What you built in the yard with imagination. It goes back to bare ground' }, { icon: 'brush', text: 'Its walls, floor, style and the name on its porch' }, ...gone],
      keep: [sofa, packed('What cabinets and the deck hold'), OWN_MACHINES, CROPS, { icon: 'clock', text: `${BACK_FOR} with furniture, walls, style and name in place` }],
    };
  }
  if (kind === 'model') {
    return {
      lost: [{ icon: 'leaf', text: 'Gardens, Patches and trees there, and the imagination they cost' }, { icon: 'key', text: 'Every key you gave out' }, { icon: 'home', text: 'The home itself. Anybody can buy it at once' }, ...gone],
      keep: [sofa, { icon: 'box', text: 'Things and animals, in a Moving Box in your house' }, CROPS, { icon: 'clock', text: `${BACK_FOR} at the full price, with furniture in place` }],
    };
  }
  if (kind !== 'lot') return { lost: gone, keep: [] };
  if (Number(room) > 0) {
    return {
      lost: [{ icon: 'leaf', text: 'What you built in the back yard with imagination. It goes back to bare ground' }, { icon: 'sign', text: 'Its name sign' }, ...gone],
      keep: [sofa, packed('What cabinets, display boxes and the floor hold'), OWN_MACHINES, CROPS, { icon: 'home', text: 'Your home street and your other homes' }, { icon: 'clock', text: `${BACK_FOR} with furniture, sign and house style in place` }],
    };
  }
  return {
    lost: [{ icon: 'sign', text: 'Its name sign' }, { icon: 'home', text: "This lot's own house. If yours shows it, you get back the one you had before" }, ...gone],
    keep: [{ icon: 'home', text: 'Your home street and your house' }, { icon: 'clock', text: `${BACK_FOR} with its name sign and house in place` }],
  };
}

/** PURE: the line over the two columns: what comes back, of what you paid. */
export function homeSaleLead({ back = 0, paid = 0 } = {}) {
  const n = Math.max(0, Math.floor(Number(back) || 0));
  if (!n) return 'You got it free, so nothing comes back.';
  return Number(paid) > n ? `You get ${currantsText(n)} currants back, of the ${currantsText(paid)} you paid.` : `You get ${currantsText(n)} currants back.`;
}

/**
 * The options for engine.scriptedDialogue (game.js openScriptedQuestDialogue `danger`) that ask before
 * a home is sold; `onYes` sells it.
 */
export function homeSaleDialog({ kind, label, back, paid = 0, left = [], room = 0, title, art = '', onYes }) {
  const yes = homeSaleYes(back);
  return {
    title: title || `Sell this ${kind === 'lot' ? 'lot' : homeKindRow(kind)?.noun || 'home'}?`,
    kicker: label,
    beats: [{ text: homeSaleText({ kind, label, back, paid, left, room }), response: yes }],
    cancelable: true,
    primaryLabel: yes,
    cancelLabel: HOME_SALE_NO,
    danger: true,
    card: { art, lead: homeSaleLead({ back, paid }), ...homeSaleParts(kind, { room, left }) },
    onComplete: onYes,
  };
}
