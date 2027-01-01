/**
 * I1328 (Austin 2026-12-30): two players swap homes. A Testers' Lab try-out, off until a tester turns it on; both
 * players need it on. Ours: Glitch had no swap.
 *
 * One player stands at another's front door and offers one of their own homes for it; the other sees the same two homes,
 * what happens to the things inside and the fee, and says yes or no. The site (groddle-afternoon-site src/HomeSwap.php)
 * decides what can be swapped and for how much, and makes the swap in one step. Two homes with the same rooms can keep
 * everything where it is, for more; any other pair is packed in boxes.
 *
 * Pure rules and words. No DOM. features/home-swap-feature.js draws the window.
 */
import { testerLabAllowed } from './tester-lab.js?v=3554c8bc';
import { ABODE_TEXT } from './ui/abode-slots.js?v=6583e136';

export const HOME_SWAP_ID = 'home-swap';

const cur = (n) => `${Number(n || 0).toLocaleString('en-US')} currants`;

export const HOME_SWAP_TEXT = Object.freeze({
  on: 'Swapping homes is on. Go to the front door of another tester\'s home and choose Offer to swap homes. Offers wait in your Home window.',
  off: 'Swapping homes is off. Nobody can send you an offer.',
  title: 'Swap homes',
  verb: 'Offer to swap homes',
  verbTip: 'Offer one of your homes for this one. You see everything before you ask.',
  card: 'Home swaps',
  cardSub: (n) => (n ? `${n === 1 ? 'One offer is' : `${n} offers are`} waiting for your answer` : 'Offers you sent and got'),
  give: 'You give',
  get: 'You get',
  which: 'Which of your homes?',
  things: 'What happens to your things?',
  thingsHead: 'Your things',
  keep: 'Leave everything where it is',
  keepBody: 'You keep your rooms just as they are: furniture, cabinets, garden, animals and walls. Only the two addresses change places. Both homes have the same rooms, so the movers can do this.',
  keepAddress: 'Your house, yard and Tower stay yours, just as they are. Only the addresses change places.',
  box: 'Pack everything in boxes',
  boxBody: 'Your furniture goes to your Furniture tab, and all the rest comes in Moving Boxes to your house. Both of you move into an empty home.',
  boxAddress: 'Your house stands on this lot, and it stays yours with all that is in it. There is nothing to pack.',
  boxOnly: 'The rooms are not the same, so everything has to be packed.',
  follow: 'Your keys, your door setting and your name on the door come with you. When you sell the new home, you get what your old one would have brought you.',
  fee: (n) => `The movers ask ${cur(n)} from each of you.`,
  purse: (n) => `You have ${cur(n)}.`,
  ask: (name) => `Ask ${name}`,
  askHint: (hours) => `Nothing moves and nothing is paid until they say yes. The offer stays open for ${hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} hours`}.`,
  asking: 'Asking...',
  asked: (name) => `${name} has your offer. You can take it back until they answer.`,
  looking: 'Looking at both homes...',
  noHome: 'You need a home of your own to swap.',
  incoming: 'For you to answer',
  outgoing: 'Waiting for them',
  from: (name) => `${name} would like to swap homes with you`,
  to: (name) => `You asked ${name}`,
  ends: (left) => `Open for ${left}`,
  yes: 'Yes, swap',
  yesSure: 'Swap for good',
  yesHint: 'Press again to swap. It can not be undone, only swapped again.',
  no: 'No, thank you',
  back: 'Take it back',
  swapping: 'Swapping...',
  empty: 'No offers',
  emptyBody: 'Go to the front door of another tester\'s home and choose Offer to swap homes.',
  offline: 'No connection right now. Try again in a moment.',
  notYet: 'Swapping homes is not open yet.',
  cantPack: 'Something in there can not be packed right now. Make room in your bags or furniture storage first.',
  gotOffer: (name) => `${name} would like to swap homes with you. Your Home window has the offer, under Home swaps.`,
  done: (label, mode, cost) => `You live at ${label} now. ${mode === 'keep' ? 'Everything is where you left it.' : 'Your things are in your Furniture tab and in Moving Boxes.'} The movers took ${cur(cost)}.`,
  walkOut: 'The swap is done, so you are back at your house.',
  declined: (name) => `${name} would rather not swap homes.`,
  withdrawn: 'You took your offer back.',
  saidNo: 'You said no, thank you.',
  void: (name) => `Your offer to ${name} has ended: one of the two homes has changed.`,
  ended: (name) => `Your offer to ${name} has ended without an answer.`,
  pretend: (name) => `Local test: ${name}`,
  pretendBody: 'This player is only on the local site. Answer for them here, or have them ask you.',
  pretendYes: 'They say yes',
  pretendNo: 'They say no',
  pretendLook: 'Offer a swap for this home',
  pretendAsk: 'Have them ask for your home',
});

let on = false;

export const homeSwapChoice = () => ({ on });
export function setHomeSwapChoice(next) {
  on = next === true;
  return homeSwapChoice();
}

/** Solo QA (?homeswap=demo): the window with made-up homes; nothing is swapped. */
export const homeSwapDemo = (engine) => engine?.mode !== 'multiplayer' && String(engine?.param?.('homeswap') || '') === 'demo';

/** Whether this player may swap homes, and has turned it on. */
export function homeSwapEnabled(engine) {
  return Boolean(engine) && (homeSwapDemo(engine) || (engine.mode === 'multiplayer' && on && testerLabAllowed(engine)));
}

export const swapKind = (home) => ABODE_TEXT.kind[home?.kind] || 'Home';

/** One home by its address, whatever street name it is told by (G or L). */
export const sameHome = (a, b) => Boolean(a && b) && Number(a.lot) === Number(b.lot) && String(a.street || '').slice(1) === String(b.street || '').slice(1);

/** What a choice means for the things in the home you give. */
export function swapThings(mode, gives) {
  if (mode === 'keep') return gives?.address ? HOME_SWAP_TEXT.keepAddress : HOME_SWAP_TEXT.keepBody;
  return gives?.address ? HOME_SWAP_TEXT.boxAddress : HOME_SWAP_TEXT.boxBody;
}

/** The pair and choice a window opens on: the first that can be done, and what was picked before while it is still there. */
export function swapPick(look, { home = null, mode = '' } = {}) {
  const pairs = look?.mine || [];
  const can = (p) => p.modes.find((m) => m.mode === mode && !m.why) || p.modes.find((m) => !m.why) || p.modes.find((m) => m.mode === mode) || p.modes[0] || null;
  const pair = pairs.find((p) => sameHome(p.home, home)) || pairs.find((p) => p.modes.some((m) => !m.why)) || pairs[0] || null;
  return { pair, mode: pair ? can(pair) : null };
}

/** How long an offer is still open, in a player's words. */
export function swapLeft(ends, now) {
  const hours = Math.max(0, (Number(ends) * 1000 - now) / 3600000);
  if (hours >= 47) return `${Math.round(hours / 24)} days`;
  if (hours >= 1.5) return `${Math.round(hours)} hours`;
  return 'less than two hours';
}

export function newSwapOp(random = globalThis.crypto) {
  const b = random.getRandomValues(new Uint8Array(8));
  return `hsw-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** The site's answer, cleaned. */
export function cleanSwaps(data) {
  const rows = (list) => (Array.isArray(list) ? list : []).filter((o) => Number(o?.id) > 0 && o.with && typeof o.with === 'object');
  const p = data?.pretend;
  return {
    offers: rows(data?.offers).filter((o) => o.gives && o.gets),
    answered: rows(data?.answered),
    pretend: p && Number(p.id) > 0 && Array.isArray(p.homes) ? p : null,
  };
}

/** ?homeswap=demo: a site of made-up homes to look at the window with, in memory only. */
export function demoSwapSite() {
  const APT = { street: 'GDOBRNDMU2V2Q34', lot: 240, kind: 'apartment', room: 0, size: 'apartment-tower' };
  const TREE = { street: 'GTRDW1100BLOCK1', lot: 1125, kind: 'treehouse', room: 0, size: 'treehouse', treeStyle: 'gf01' };
  const LOT = { street: 'GQRAM1100BLOCK1', lot: 1116, kind: 'model', room: 1, size: 'model:large' };
  const THEIRS = { street: 'GDOBRNDMU2V2Q34', lot: 270, kind: 'apartment', room: 0, size: 'apartment-tower' };
  const BO = { id: 8, name: 'Bo Marigold' };
  const keep = { mode: 'keep', fee: 2000, terms: 'k' };
  const box = { mode: 'box', fee: 1000, terms: 'b' };
  const list = { offers: [], answered: [] };
  let id = 1;
  const offer = (o) => list.offers.unshift({ id: id++, with: BO, ends: Date.now() / 1000 + 3 * 86400 - 60, terms: 'x', ...o });
  offer({ out: false, mode: 'box', fee: 1000, gives: APT, gets: LOT });
  return async (path = '', { body } = {}) => {
    if (path === '/look') return { with: BO, home: THEIRS, mine: [{ home: APT, modes: [keep, box] }, { home: TREE, modes: [box] }], purse: 12480, hours: 72 };
    if (path === '' && body) offer({ out: true, mode: body.mode, fee: body.mode === 'keep' ? 2000 : 1000, gives: body.lot === 240 ? APT : TREE, gets: THEIRS });
    if (path.length > 1) list.offers = list.offers.filter((o) => `/${o.id}` !== path);
    return structuredClone(list);
  };
}
