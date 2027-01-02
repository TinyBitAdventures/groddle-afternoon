/**
 * Imagination ("iMG") upgrade shop: the late-Glitch hand of three upgrade
 * cards dealt from the upgrade tree, bought with spendable iMG.
 *
 * Rules: js/imagination.js (GameServerJS players/inc_imagination.js over
 * inc_data_imagination.js). Effects other modules read: js/imagination-effects.js.
 * What each card does here: js/imagination-remake.js (the shop deals only
 * wired cards).
 *
 * Card art is the original imagination_cards.swf kit (bg, pattern, suit,
 * art, icon layers on a 230x310 frame) exported by build-imagination.mjs.
 * The card flips to its back for the description and Get Upgrade button,
 * like ImgCardUI.as.
 *
 * The free re-deal of the day, and an upgrade of ASK_COST iMG or more, ask first (I1417).
 *
 * Owns: pc.imaginationUpgrades (owned ids, read by quoins/food/movement/
 * trants/garden/patches/skills), the save slice (hand, history, brain
 * capacity, energy tank bonus, daily re-deal), movement physics for the
 * walk/jump cards, the skill-time query, and the two keepable cards.
 *
 * QA: ?imgdemo=1 opens the shop with plenty of iMG (&imglevel=N sets the
 * level, &imgseed=N makes the deal deterministic, &imgflip=0-2 shows a card's
 * back, &imgview=owned opens the owned list, &imgcard=<id> deals that card
 * into slot 1, &imgbalance=N leaves N iMG to show unaffordable cards); &imgautoplay=buy buys the
 * first affordable card, uses the free re-deal and buys again; =owned opens
 * the owned list after buying; =card buys slot 1. Canvas attributes: imgHand, imgOwned,
 * imgLast, imgShuffled, imgAutoplay, imgBrain, imgEnergyMax.
 */

import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { quoinDailyLimitFor } from '../quoins.js?v=73c94511';
import { XP_FOR_LEVEL } from '../progression.js?v=03407362';
import {
  CARD_ART_LAYERS,
  HAND_SIZE,
  IMAGINATION_UPGRADES,
  buildDeck,
  STARTER_UPGRADES,
  canFreeReshuffle,
  cardText,
  createImaginationState,
  dealHand,
  grantStarterUpgrades,
  grantUpgrade,
  migrateImaginationState,
  MISSING_CARD_GROUPS,
  missingUpgrades,
  repeatableUpgrades,
  IMAGINATION_SAVE_VERSION,
  learnTimeReductions,
  normalizeImaginationState,
  filterOwnedUpgrades,
  OWNED_SORTS,
  ownedKinds,
  ownedUpgradeList,
  purchaseCard,
  remakeMovementMultipliers,
  ignoresUpgradePhysics,
  reshuffleHand,
  resolvePinnedSlot,
  togglePinCard,
  upgradeDisplayName,
} from '../imagination.js?v=e6e123db';
import { brainCapacityRescale, skillTimeFactor } from '../imagination-effects.js?v=97efb054';
import { betterLearningDiscount } from '../better-learning.js?v=044ff9ff';
import { rescaleStudiesForLearningModifier } from '../skills.js?v=b11b18b9';
import { isOfferedInRemake, isOfferedOnline, remakeStatus } from '../imagination-remake.js?v=6355d529';
import { hellFeature } from './hell-feature.js?v=79cedf3f';
import { CARD_ZOOM_MS, createImgReveal, createLabelPicker, measureArt, playAreaRect, revealContent } from '../img-reveal.js?v=72b4f344';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { cardBadgeLine, cardQuestLine, lockedBadgeCards, lockedQuestCards } from '../upgrade-badge-locks.js?v=ae4eab95';
import { skillTitle } from '../skill-tree.js?v=048656d2';
import { getSkillCatalog } from '../content-catalogs.js?v=f7887cfb';
import { forceMetabolic } from '../metabolics.js?v=48f784bf';
import { PLAY_JUMP, playJumpFixed } from '../builder/play-jump.js?v=a55134ee';
import { statAmount, statIconSvg } from '../stat-icons.js?v=bda12122';

const ART = 'assets/imagination/cards/';
const UI = 'assets/imagination/ui/';
const BASE_ENERGY_TANK = 100;
const RESHUFFLE_CARD = 'upgrade_card_reshuffle';
const RESURRECTION_CARD = 'upgrade_card_instant_resurrection';

const KEEPABLE_ITEMS = {
  [RESHUFFLE_CARD]: {
    label: 'Reshuffle Card',
    namePlural: 'Reshuffle Cards',
    desc: "Swap this card for a free reshuffle of your Upgrade Cards.",
    baseCost: 100,
    stackMax: 50,
    sellable: false,
  },
  [RESURRECTION_CARD]: {
    label: 'Get Out of Hell Free Card',
    namePlural: 'Get Out of Hell Free Cards',
    desc: 'Used while dead, this card resurrects you at once with a full tank of energy and mood.',
    baseCost: 100,
    stackMax: 50,
    sellable: false,
  },
};

let state = createImaginationState();
let engineRef = null;
let panel = null;
let view = 'hand';
let flipped = -1;
/** Report 135: Your upgrades' search and kind, while the window is open; #1172 its order the same way. */
let ownedQuery = '';
let ownedKind = '';
let ownedSort = 'newest';
/** #828: whether the Cards waiting on badges list is open (kept across redraws). */
let locksOpen = false;
/** #1469: whether the Cards waiting on quests list is open (kept across redraws). */
let questLocksOpen = false;
/** I859 (#1906): whether the list of cards you don't have yet is open, and which of its parts are (kept across redraws). */
let missingOpen = false;
const missingGroupsOpen = { deck: true };
let busyAnim = false;
let lastResult = '';
let autoplayDone = false;
let rng = Math.random;
/** The upgrade reveal (js/img-reveal.js) and its button's label picker (setCloseButton). */
let reveal = null;
let labels = null;

// ---------------------------------------------------------------------------
// Context and stats
// ---------------------------------------------------------------------------

function owned(engine = engineRef) {
  const pc = engine?.pc;
  if (!pc) return [];
  if (!Array.isArray(pc.imaginationUpgrades)) pc.imaginationUpgrades = [];
  return pc.imaginationUpgrades;
}

function energyMax(engine = engineRef) {
  return BASE_ENERGY_TANK + state.energyTankBonus;
}

function ctxFor(engine = engineRef) {
  const pc = engine?.pc || {};
  return {
    level: Number(pc.level) || 1,
    owned: owned(engine),
    learned: engine?.learnedSkills || [],
    achievements: engine?.unlockedAchievements || [],
    questsDone: engine?.questState?.completed || [],
    maxEnergy: energyMax(engine),
    quoinMultiplier: Number(engine?.quoinState?.multiplier) || 1,
    brainCapacity: state.brainCapacity,
    inTutorial: false,
    offerable: engine?.mode === 'multiplayer' ? offeredInMultiplayer : isOfferedInRemake,
  };
}

/**
 * Cards that need other players, dealt in multiplayer only: the `online`
 * status in js/imagination-remake.js (each rule cites where it is wired):
 * Trade Channelling opens the Trade Channel there (register G326,
 * groups-feature; player.js:3404 canJoinTradeChat); the Transcendental cards
 * change a radiation between real players (G330, radiance.go: Radius I-III the
 * range, Prolonger and Prolongest the time; Transcendental Highway the
 * radiator's bonus, meditation-feature); Tune Out The Chatter lets an incoming
 * instant message by and Mantra Meditation your own chat (players/player.js
 * 1851-1863); Snapshottery lets Enter take a Snap in Camera Mode (G332,
 * player.js 2148-2173, snaps-feature) and the four filter packs add filters to
 * the Snap (main.js 6871-6893, js/snap-filters.js). Solo deals what it always did.
 */
const offeredInMultiplayer = isOfferedOnline;

/**
 * Keep the player's tank in step with purchased Energy Tank cards. A new card refills
 * (inc_imagination.js 140-142, metabolics_recalc_limits 266-289): energy AND mood set to the new
 * top (apiSet, past any gate), unless you are dead, when neither is.
 */
function syncEnergyTank(engine = engineRef, refill = false) {
  const pc = engine?.pc;
  if (!pc) return;
  pc.energyMax = energyMax(engine);
  if (refill && !hellFeature.isDead?.()) {
    forceMetabolic(pc, 'energy', pc.energyMax);
    forceMetabolic(pc, 'mood', pc.energyMax);
  } else {
    if (pc.energy > pc.energyMax) forceMetabolic(pc, 'energy', pc.energyMax);
    if (pc.mood > pc.energyMax) forceMetabolic(pc, 'mood', pc.energyMax);
  }
}

function dayKey() {
  return getGameDayKey();
}

/** The deal sound of hand slot `slot` (CARD_DEAL1-3), `order` cards after the first. */
export const DEAL_STAGGER_MS = 90;
function dealSound(slot, order) {
  const key = `CARD_DEAL${slot + 1}`;
  if (!order) play(key);
  else setTimeout(() => play(key), order * DEAL_STAGGER_MS);
}

/** The sound of buying a card: Glitch's YOU_WIN (ImaginationPurchaseUpgradeUI.as 226). */
export const PURCHASE_SOUND = 'YOU_WIN';

function play(key, opts = {}) {
  try {
    engineRef?.playSound?.(key, { volume: 0.6, ...opts });
  } catch {
    /* audio is optional */
  }
}

// ---------------------------------------------------------------------------
// Granting
// ---------------------------------------------------------------------------

function ensureKeepableItems() {
  for (const [id, meta] of Object.entries(KEEPABLE_ITEMS)) ensureItem(id, meta);
}

/** Apply a grant effect to the world (stats, items) after the rules record it. */
function applyEffect(effect, engine = engineRef) {
  if (!effect || !engine) return [];
  const notes = [];
  if (effect.energyTank) {
    syncEnergyTank(engine, true);
    notes.push(`Energy tank ${energyMax(engine)}`);
  }
  if (effect.quoinMultiplier && engine.quoinState) {
    engine.quoinState.multiplier = Math.min(100, (Number(engine.quoinState.multiplier) || 1) + effect.quoinMultiplier);
    notes.push(`Quoin multiplier ×${engine.quoinState.multiplier.toFixed(2).replace(/\.?0+$/, '')}`);
  }
  if (effect.quoinLimit && engine.quoinState) {
    engine.quoinState.dailyLimit = Math.max(engine.quoinState.dailyLimit || 0, quoinDailyLimitFor(owned(engine)));
    notes.push(`Daily quoin limit ${engine.quoinState.dailyLimit}`);
  }
  if (effect.brainCapacity) notes.push(`Brain capacity ${state.brainCapacity}`);
  if (effect.item) {
    if (KEEPABLE_ITEMS[effect.item.classTsid]) ensureKeepableItems();
    addItem(engine.inv, effect.item.classTsid, effect.item.count);
    notes.push('Added to your pack');
  }
  return notes;
}

/**
 * skills_increase_brain_capacity: a bigger brain shortens the study in
 * progress by the new/old learning-time modifier (Stoot's 2012 fix).
 */
function rescaleStudyForBrainCapacity(engine, capacityBefore) {
  const queue = engine?.skillQueue;
  if (!queue || capacityBefore === state.brainCapacity) return null;
  const count = (engine.learnedSkills || []).length + Object.keys(queue).length;
  const percent = brainCapacityRescale(count, capacityBefore, state.brainCapacity);
  const result = rescaleStudiesForLearningModifier({ queue }, percent, Date.now());
  engine.setData('imgStudyRescale', result.ok
    ? `${percent.toFixed(4)}:${result.rescaled.map((row) => `${row.classTsid}-${row.timeChange}s`).join(',')}`
    : 'unchanged');
  return result;
}

// ---------------------------------------------------------------------------
// Shop actions
// ---------------------------------------------------------------------------

function refillHand(engine = engineRef) {
  dealHand(state, ctxFor(engine), rng);
}

function buySlot(slot, engine = engineRef) {
  if (!engine || busyAnim) return { ok: false, reason: 'busy' };
  const before = state.hand[slot];
  const pc = engine.pc;
  const wallet = { imagination: Number(pc.imagination) || 0 };
  const capacityBefore = state.brainCapacity;
  const result = purchaseCard(state, owned(engine), wallet, slot, ctxFor(engine), { rng });
  if (!result.ok) {
    play('CLICK_FAILURE');
    engine.toast(result.reason || 'You cannot buy that.');
    lastResult = `fail:${before?.class_tsid || ''}`;
    publish(engine);
    return result;
  }
  pc.imagination = wallet.imagination;
  const notes = applyEffect(result.effect, engine);
  if (result.effect?.brainCapacity) rescaleStudyForBrainCapacity(engine, capacityBefore);
  // #333 (G751): ImaginationPurchaseUpgradeUI.as 226 show(): "play a sound to celebrate", YOU_WIN.
  play(PURCHASE_SOUND, { volume: 0.7 });
  const name = result.text?.name || result.card.class_tsid;
  // The reveal is the announcement when it shows (the open shop): the line goes to the log only,
  // with no notice over the reveal saying it again.
  if (panel && !panel.hidden && engine.notify?.log) engine.notify.log(`You got the ${name} upgrade!`, { kind: 'info' });
  else engine.pushActivity(`You got the ${name} upgrade!`);
  lastResult = `bought:${result.card.class_tsid}`;
  engine.updateHud();
  engine.save();
  flipped = -1;
  celebrate(slot, result, notes);
  publish(engine);
  return result;
}

/** I1417, ours: an upgrade that costs this much asks first. Glitch asked for every one (ImgCardUI.as 229-234, 480). */
export const ASK_COST = 1000;

/** PURE (I1417): the question before a card is bought, { title, text, yes, no }, or null when it is cheap. */
export function upgradeAsk(card, name) {
  if (!card || !(card.cost >= ASK_COST)) return null;
  return { title: 'Please Confirm!', text: `Are you sure you want to get the ${name} upgrade?`, yes: 'Yes, upgrade me!', no: 'Nevermind' };
}
/** The question before the free re-deal (ImaginationRedealUI.as 74-97); "You can do it once a day" is ours, from its button. */
export const REDEAL_ASK = Object.freeze({ title: 'Re-deal?', text: 'Are you sure you want to re-deal? You can do it once a day.', yes: 'Yes, re-deal!', no: 'Nevermind' });

const askCard = () => document.getElementById('quest-dialogue');

/** Ask over the cards, on the game's own yes or no card, with the focus on Nevermind (it goes back where it was after). */
function ask(words, art, onYes, engine) {
  const from = document.activeElement;
  engine.prompt({
    modal: true,
    title: words.title,
    text: words.text,
    choices: [{ label: words.yes, value: true }, { label: words.no, value: false }],
    card: art ? { art } : null,
    onChoice: (v) => {
      if (v === true) onYes();
      else if (from?.isConnected && panel && !panel.hidden) from.focus({ preventScroll: true });
    },
  });
  if (askCard()?.hidden === false) document.getElementById('quest-dialogue-cancel')?.focus({ preventScroll: true });
}

/** Get Upgrade, as the player presses it: a costly one asks; one that can't be bought says why at once. */
function askBuy(slot, engine = engineRef) {
  const card = state.hand[slot];
  const text = card && !busyAnim && (Number(engine?.pc?.imagination) || 0) >= card.cost ? cardText(card, ctxFor(engine)) : null;
  const words = text && upgradeAsk(card, text.name);
  if (!words) {
    buySlot(slot, engine);
    return;
  }
  // Only the card that was asked about: a hand dealt again meanwhile buys nothing.
  ask(words, '', () => { if (state.hand[slot] === card) buySlot(slot, engine); }, engine);
}

/** Re-deal cards, as the player presses it. */
function askRedeal(engine = engineRef) {
  if (!canFreeReshuffle(state, dayKey())) freeRedeal(engine);
  else ask(REDEAL_ASK, `assets/sprites/icons/${RESHUFFLE_CARD}@3x.webp`, () => freeRedeal(engine), engine);
}

function freeRedeal(engine = engineRef) {
  const result = reshuffleHand(state, ctxFor(engine), { dayKey: dayKey(), free: true, rng });
  if (!result.ok) {
    play('CLICK_FAILURE');
    engine.toast(result.reason);
    return result;
  }
  afterRedeal(engine, 'Your upgrade cards have been re-dealt.');
  engine.query?.('daysWorkDid', 'redeal', engine); // A Day's Work (days-work-feature)
  return result;
}

function useReshuffleCard(engine = engineRef) {
  if (!removeItem(engine.inv, RESHUFFLE_CARD, 1)) {
    engine.toast('You need a Reshuffle Card.');
    return { ok: false };
  }
  reshuffleHand(state, ctxFor(engine), { free: false, rng });
  afterRedeal(engine, 'You reshuffled the cards in your hand.');
  return { ok: true };
}

function afterRedeal(engine, message) {
  flipped = -1;
  lastResult = 'redeal';
  play('HAND_SWIPE', { volume: 0.72 });
  engine.pushActivity(message);
  engine.refreshPack?.();
  engine.save();
  render(true);
  publish(engine);
}

function pinSlot(slot, engine = engineRef) {
  if (!engine || busyAnim) return { ok: false, reason: 'busy' };
  const result = togglePinCard(state, slot);
  if (!result.ok) return result;
  const label = cardText(state.hand[slot], ctxFor(engine))?.name || upgradeDisplayName(result.id);
  play('CLICK_SUCCESS');
  lastResult = result.pinned ? `pin:${result.id}` : `unpin:${result.id}`;
  engine.toast?.(result.pinned ? `Pinned ${label}. It will stay in place when you re-deal.` : `Unpinned ${label}.`, 2600);
  engine.save?.();
  render(false);
  publish(engine);
  return result;
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const PANEL_CSS = `
#imagination-panel{background:color-mix(in srgb, var(--c-navy-16) 45%, transparent)}
.img-card-shell{position:relative;width:min(760px,96vw);max-height:min(86vh,700px,calc(100% - 16px));overflow:auto;border-radius:var(--radius-2xl);
  background:var(--c-violet-20) url(${UI}imagination_space.webp) center/341px 187px repeat;box-shadow:0 18px 50px color-mix(in srgb, var(--c-black) 45%, transparent);
  color:var(--c-mauve-95);padding:var(--sp-7) var(--sp-9) var(--sp-8);border:1px solid color-mix(in srgb, var(--c-violet-79) 25%, transparent)}
.img-card-shell::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:radial-gradient(ellipse at 50% 0%,color-mix(in srgb, var(--c-violet-64) 28%, transparent),transparent 60%),radial-gradient(ellipse at 50% 110%,color-mix(in srgb, var(--c-blue-74) 18%, transparent),transparent 55%)}
.img-head{position:relative;display:flex;align-items:center;gap:var(--sp-6);flex-wrap:wrap}
.img-head h2{margin:0;font-size:var(--fs-3xl);font-weight:800;letter-spacing:.01em;color:var(--text-inverse);text-shadow:0 2px 0 color-mix(in srgb, var(--c-black) 35%, transparent)}
.img-head .img-kicker{margin:0;font-size:var(--fs-sm);text-transform:uppercase;letter-spacing:.12em;color:var(--c-violet-83)}
.img-balance{margin-left:auto;display:flex;align-items:center;gap:var(--sp-4);background:color-mix(in srgb, var(--surface-bright) 10%, transparent);border:1px solid color-mix(in srgb, var(--c-white) 18%, transparent);
  border-radius:var(--radius-pill);padding:var(--sp-2) var(--sp-6) var(--sp-2) var(--sp-3);font-weight:700}
.img-balance img{width:38px;height:30px}
.img-balance strong{font-size:var(--fs-lg)}
.img-x{background:color-mix(in srgb, var(--surface-bright) 12%, transparent);color:var(--text-inverse);border:0;border-radius:var(--radius-round);width:30px;height:30px;font-size:var(--fs-2xl);line-height:28px;cursor:pointer}
.img-x:hover{background:color-mix(in srgb, var(--surface-bright) 25%, transparent)}
.img-tabs{position:relative;display:flex;gap:var(--sp-3);margin:var(--sp-6) 0 var(--sp-2)}
.img-tabs button{font:inherit;font-size:var(--fs-md);font-weight:700;color:var(--c-violet-88);background:color-mix(in srgb, var(--surface-bright) 8%, transparent);border:1px solid color-mix(in srgb, var(--c-white) 14%, transparent);
  border-radius:var(--radius-pill);padding:var(--sp-2) var(--sp-6);cursor:pointer}
.img-tabs button[aria-selected="true"]{background:var(--surface-bright);color:var(--c-violet-30)}
.img-hand{position:relative;display:flex;justify-content:center;gap:var(--sp-9);padding:var(--sp-8) 0 var(--sp-3);flex-wrap:wrap}
.img-card{--w:207px;--h:279px;position:relative;width:var(--w);height:var(--h);border:0;padding:0;background:none;cursor:pointer;
  perspective:1100px;border-radius:var(--radius-md);outline-offset:2px}
.img-card.dealing{animation:img-deal .55s cubic-bezier(.2,.8,.25,1) both}
.img-card.dealing:nth-child(2){animation-delay:.09s}.img-card.dealing:nth-child(3){animation-delay:.18s}
@keyframes img-deal{from{transform:translateY(-90px) rotate(-8deg) scale(.7);opacity:0}to{transform:none;opacity:1}}
.img-card.flipped{animation:none}
/* ImaginationHandUI.as showPurchase 339-347: the bought card zooms off (rotation 20, scale 4, fading, .3 s easeInExpo). */
.img-card.bought{animation:img-bought ${CARD_ZOOM_MS}ms cubic-bezier(.95,.05,.795,.035) forwards;pointer-events:none;z-index:var(--z-raised)}
@keyframes img-bought{from{transform:none;opacity:1}to{transform:rotate(20deg) scale(4);opacity:0}}
/* onPurchaseTweenComplete / closePurchaseScreen: the hand fades out (.2 s) while the reveal shows, and back in after. */
#imagination-panel{transition:opacity .2s linear}
#imagination-panel.img-revealing{opacity:0;pointer-events:none}
.img-face{position:absolute;inset:0;border-radius:var(--radius-md);overflow:hidden;
  box-shadow:0 6px 16px color-mix(in srgb, var(--c-black) 45%, transparent);background:var(--c-grey-94)}
.img-face::after{content:"";position:absolute;inset:0;border-radius:var(--radius-md);box-shadow:inset 0 0 0 4.5px color-mix(in srgb, var(--c-white) 30%, transparent);pointer-events:none}
.img-face img.layer{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;user-select:none}
.img-front .img-title{position:absolute;left:4.5px;right:4.5px;bottom:4.5px;padding:var(--sp-5) var(--sp-6) 11px;background:color-mix(in srgb, var(--c-black) 30%, transparent);
  border-radius:0 0 var(--radius-xs) var(--radius-xs);color:var(--text-inverse);font-weight:800;font-size:var(--fs-base);line-height:var(--lh-tight);text-align:center;text-shadow:0 1px 0 color-mix(in srgb, var(--c-black) 40%, transparent)}
/* #2277: no blur on these two. A blurred shadow is drawn in a box of its own, whose edge showed as a thin white line round the
   price and the name while the card moved (Firefox on Windows). */
.img-front .img-cost{position:absolute;top:9px;right:12px;color:var(--text-inverse);font-weight:800;font-size:var(--fs-lg);text-shadow:0 -1px 0 color-mix(in srgb, var(--c-black) 45%, transparent)}
.img-front.keepable .img-title{background:none;color:var(--c-grey-45);text-shadow:none;bottom:31px}
.img-front.keepable .img-cost{color:var(--c-grey-53);text-shadow:none}
.img-card.poor .img-front .img-cost{right:6px;padding:0 var(--sp-3);border-radius:var(--radius-pill);background:color-mix(in srgb, var(--surface-bright) 80%, transparent);
  color:color-mix(in srgb, var(--c-black) 70%, transparent);text-shadow:none}
.img-card.poor .img-front img.art,.img-card.poor .img-front img.icon{opacity:.35}
.img-card.poor .img-front .img-title{background:color-mix(in srgb, var(--surface-bright) 60%, transparent);color:color-mix(in srgb, var(--c-black) 70%, transparent);text-shadow:none}
.img-back{color:var(--c-navy-36);text-align:left}
/* The flip (#2333): the face showing turns to edge on and hides, then the other turns in from edge on. Each face turns
   by itself and never past 90 degrees, so neither can ever show from behind, mirrored. Before, the whole card turned over
   and counted on backface-visibility, which Safari drops inside a button. */
.img-face{transition:transform .28s cubic-bezier(.2,.55,.4,1) .2s,visibility 0s linear .2s}
.img-card:not(.flipped) .img-back,.img-card.flipped .img-front{visibility:hidden;transition:transform .2s cubic-bezier(.45,.1,.9,.8),visibility 0s linear .2s}
.img-card:not(.flipped) .img-back{transform:rotateY(-90deg)}
.img-card.flipped .img-front{transform:rotateY(90deg)}
.img-back .img-back-text{position:absolute;inset:0;padding:var(--sp-8) var(--sp-8) var(--sp-6);display:flex;flex-direction:column}
.img-back h3{margin:0 0 var(--sp-4);font-size:var(--fs-base);line-height:var(--lh-tight);color:var(--text);text-shadow:0 1px 0 var(--c-white)}
.img-back p{margin:0;font-size:var(--fs-sm);line-height:var(--lh-normal);color:var(--c-mauve-40);text-shadow:0 1px 0 color-mix(in srgb, var(--c-white) 70%, transparent)}
.img-back .img-note{margin-top:var(--sp-3);font-size:var(--fs-xs);color:var(--c-violet-48c);font-style:italic}
/* Global chat 2026-11-13: a long description ran the card's Get Upgrade off its foot. The words scroll
   between the title and the button, which always show; the card keeps its size (it flips as one). */
.img-back h3,.img-back .img-buy,.img-back .img-back-cost{flex:none}
.img-back .img-back-words{flex:1 1 auto;min-height:0;margin:0 calc(-1 * var(--sp-2)) var(--sp-3) 0;padding-right:var(--sp-2);overflow-y:auto;overscroll-behavior:contain;
  scrollbar-width:thin;scrollbar-color:color-mix(in srgb, var(--c-mauve-40) 45%, transparent) transparent}
.img-back .img-buy{margin-top:auto;font:inherit;font-weight:800;font-size:var(--fs-base);border:0;border-radius:var(--radius-sm);padding:9px var(--sp-5);cursor:pointer;
  background:linear-gradient(var(--c-green-78),var(--c-green-63));color:var(--text-inverse);text-shadow:0 1px 0 color-mix(in srgb, var(--c-black) 25%, transparent);box-shadow:0 3px 0 var(--c-green-52)}
.img-back .img-buy:disabled{background:var(--c-grey-84);color:var(--c-slate-58b);box-shadow:0 3px 0 var(--c-slate-74b);cursor:not-allowed;text-shadow:none}
.img-back .img-back-cost{align-self:flex-end;margin-top:var(--sp-3);font-weight:800;font-size:var(--fs-lg);color:var(--c-navy-36);text-shadow:0 1px 0 var(--c-white)}
.img-help{position:relative;text-align:center;font-size:var(--fs-md);color:var(--c-violet-88);margin:var(--sp-2) 0 var(--sp-5)}
.img-locks{position:relative;margin:0 0 var(--sp-5);font-size:var(--fs-sm);line-height:var(--lh-normal);color:var(--c-violet-88)}
.img-locks summary{cursor:pointer;text-align:center;font-weight:700}
.img-locks ul{list-style:none;margin:var(--sp-3) 0 0;padding:0;display:grid;gap:var(--sp-2);text-align:left}
.img-locks b{color:var(--text-inverse)}
.img-locks p{margin:var(--sp-3) 0 0}
.img-locks-none{text-align:center}
.img-locks details{margin:var(--sp-2) 0 0}
.img-locks details summary{padding:var(--sp-3) 0;text-align:left}
.img-locks details ul{grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));column-gap:var(--sp-7);margin:0;padding-left:var(--sp-7)}
.img-foot{position:relative;display:flex;align-items:center;justify-content:center;gap:var(--sp-7);flex-wrap:wrap}
.img-foot button{font:inherit;font-size:var(--fs-md);font-weight:700;display:inline-flex;align-items:center;gap:7px;color:var(--text-inverse);
  background:linear-gradient(var(--c-violet-59),var(--c-violet-48b));border:1px solid color-mix(in srgb, var(--c-white) 25%, transparent);border-radius:var(--radius-pill);padding:var(--sp-3) var(--sp-7);cursor:pointer;
  box-shadow:0 2px 0 color-mix(in srgb, var(--c-black) 35%, transparent)}
.img-foot button:hover:not(:disabled){filter:brightness(1.1)}
.img-foot button:disabled{opacity:.45;cursor:not-allowed}
.img-foot img{width:16px;height:17px}
.img-foot small{display:block;width:100%;text-align:center;font-size:var(--fs-sm);color:var(--c-violet-83)}
.img-owned-bar{position:relative;display:flex;flex-wrap:wrap;gap:var(--sp-3);margin:var(--sp-4) 0 0}
.img-owned-bar :is(input,select){box-sizing:border-box;min-height:34px;padding:0 var(--sp-5);border:1px solid var(--border);border-radius:var(--radius-pill);background:var(--surface-card);color:var(--text);font:inherit;font-size:var(--fs-md)}
.img-owned-search{flex:1 1 180px;min-width:0}
.img-owned-kind,.img-owned-sort{flex:0 1 auto;min-width:0;max-width:100%}
.img-empty{position:relative;text-align:center;padding:var(--sp-20) var(--sp-5);color:var(--c-violet-88)}
.img-owned{position:relative;display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:var(--sp-6);padding:var(--sp-6) 0 var(--sp-2)}
.img-mini{position:relative;text-align:center;font-size:var(--fs-sm);line-height:var(--lh-tight);color:var(--c-mauve-93)}
.img-mini .img-mini-card{position:relative;width:92px;height:124px;margin:0 auto 5px;border-radius:var(--radius-sm);overflow:hidden;box-shadow:0 3px 8px color-mix(in srgb, var(--c-black) 45%, transparent)}
.img-mini .img-mini-card img{position:absolute;inset:0;width:100%;height:100%}
.img-mini b{display:block;color:var(--text-inverse)}
.img-mini .img-tag{display:inline-block;margin-top:var(--sp-1);padding:1px var(--sp-3);border-radius:var(--radius-pill);background:color-mix(in srgb, var(--surface-bright) 14%, transparent);font-size:var(--fs-2xs);color:var(--c-violet-88)}
.img-mini .img-count{position:absolute;top:2px;right:calc(50% - 50px);background:var(--c-gold-89);color:var(--c-umber-30);font-weight:800;border-radius:var(--radius-pill);padding:0 var(--sp-3);font-size:var(--fs-xs)}
.img-sparkle{position:absolute;inset:0;pointer-events:none}
.img-card.flipped .img-sparkle{visibility:hidden}
.img-card:not(.flipped) .img-sparkle{transition:visibility 0s linear .2s}
/* Glitch's gold cards twinkled: small stars lit one by one on the card and just past its edge (ImgCardUI.as 411-422, sparkle.svg). */
.img-star{position:absolute;width:13px;height:13px;margin:-6.5px 0 0 -6.5px;opacity:0;animation:img-sparkle 3.2s ease-in-out infinite;background:var(--c-white);
  clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)}
@keyframes img-sparkle{0%,34%,100%{opacity:0;transform:scale(.3) rotate(0)}14%{opacity:1;transform:scale(1) rotate(25deg)}}
.meta-stat.img-stat-link{cursor:pointer}
.meta-stat.img-stat-link:hover{filter:brightness(1.08)}
@media (max-width:640px){.img-card{--w:150px;--h:202px}.img-front .img-title{font-size:var(--fs-sm);padding:7px var(--sp-4)}.img-front .img-cost{font-size:var(--fs-base)}
  .img-back h3{font-size:var(--fs-md)}.img-back p{font-size:var(--fs-2xs)}.img-back .img-back-text{padding:var(--sp-5)}.img-hand{gap:var(--sp-5)}}
@media (max-width:480px){.img-card{--w:132px;--h:178px}}
/* #265, #266 (an upright phone): the third card wrapped under the first two, below the fold. The hand is
   three small cards side by side (each a third of the row, the card's own shape), so every card and its
   Get Upgrade show at once; the back's words keep scrolling between the title and the button. */
@media (max-width:480px){.img-hand{flex-wrap:nowrap}
  .img-card{--w:calc((100% - 2 * var(--sp-3)) / 3);--h:auto;max-width:132px;aspect-ratio:207 / 279}
  .img-front .img-title{left:3px;right:3px;bottom:3px;padding:var(--sp-3) var(--sp-2);font-size:var(--fs-xs)}
  .img-front .img-cost{top:var(--sp-3);right:var(--sp-4);font-size:var(--fs-sm)}
  .img-front.keepable .img-title{bottom:var(--sp-10)}
  .img-back .img-back-text{padding:var(--sp-4) var(--sp-4) var(--sp-3)}
  .img-back h3{margin-bottom:var(--sp-2);font-size:var(--fs-xs)}
  .img-back .img-back-words{margin-bottom:var(--sp-2)}
  .img-back .img-buy{padding:var(--sp-2) var(--sp-1);font-size:var(--fs-xs);box-shadow:0 2px 0 var(--c-green-52)}
  .img-back .img-buy:disabled{box-shadow:0 2px 0 var(--c-slate-74b)}
  .img-back .img-back-cost{margin-top:var(--sp-1);font-size:var(--fs-xs)}}
/* I1418: the hand lies fanned, as Glitch's did (ImaginationHandUI.as 38-40, 578-625: the outer cards lean 10 degrees and sit
   20 px lower; the open card stands straight and the others fade to half, in .3 s). Ours lean a little less, so a phone's
   three narrow cards keep apart. The slot leans, so the card's own flip and deal stay as they were. */
.img-slot{--lean:0deg;--drop:0px;--up:0px;position:relative;transform:translateY(calc(var(--drop) - var(--up))) rotate(var(--lean));transform-origin:50% 100%;
  transition:transform .3s cubic-bezier(.2,.7,.2,1),opacity .3s linear}
.img-slot:first-child:not(:last-child){--lean:-7deg;--drop:14px}
.img-slot:last-child:not(:first-child){--lean:7deg;--drop:14px}
.img-slot:has(.img-card:hover),.img-slot:has(.img-card:focus-visible){--up:8px;z-index:var(--z-raised)}
.img-slot.is-open{--lean:0deg;--drop:0px;--up:0px;z-index:calc(var(--z-raised) + 1);transform:scale(1.05)}
.img-hand:has(.img-slot.is-open) .img-slot:not(.is-open){opacity:.5}
.img-hand:has(.img-slot.is-open) .img-slot:not(.is-open):is(:hover,:focus-within){opacity:.85}
.img-slot:has(.img-card.bought){z-index:calc(var(--z-raised) + 2)}
.img-hand{padding-bottom:var(--sp-9)}
/* The push pin on each card: loose and grey, red under the mouse, and pressed in flat on the card a re-deal leaves alone. */
.img-pin{position:absolute;z-index:calc(var(--z-raised) + 1);top:-20px;left:50%;width:44px;height:44px;margin-left:-22px;padding:0;border:0;background:none;border-radius:var(--radius-round);cursor:pointer}
.img-pin img{position:absolute;left:2px;top:0;width:40px;height:40px;pointer-events:none;transition:transform .15s ease-out}
.img-pin .pin-over,.img-pin .pin-in,.img-pin[aria-pressed="true"] .pin-loose,.img-pin:not([aria-pressed="true"]):is(:hover,:focus-visible) .pin-loose{visibility:hidden}
.img-pin:not([aria-pressed="true"]):is(:hover,:focus-visible) .pin-over,.img-pin[aria-pressed="true"] .pin-in{visibility:visible}
.img-pin:not([aria-pressed="true"]):is(:hover,:focus-visible) img{transform:translate(2px,-4px)}
.img-pin:not([aria-pressed="true"]):active img{transform:translate(-1px,2px)}
.img-pin[aria-pressed="true"] img{width:34px;height:34px;left:5px;top:5px}
.img-pin:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.img-slot:has(.img-card.dealing) .img-pin{animation:img-pin-in .2s .5s linear both}
.img-slot:has(.img-card.bought) .img-pin{visibility:hidden}
@keyframes img-pin-in{from{opacity:0}to{opacity:1}}
.img-card.pinned .img-face{box-shadow:0 0 0 2.5px var(--c-gold-89),0 8px 20px color-mix(in srgb, var(--c-black) 48%, transparent)}
/* The pin's head hangs over the back's first line. */
.img-back .img-back-text{padding-top:26px}
@media (max-width:480px){.img-slot{flex:1 1 0;min-width:0;max-width:132px}.img-slot>.img-card{--w:100%}
  .img-slot:first-child:not(:last-child){--lean:-4deg;--drop:7px}.img-slot:last-child:not(:first-child){--lean:4deg;--drop:7px}
  .img-hand{padding-top:var(--sp-10)}.img-pin img{width:32px;height:32px;left:6px;top:5px}.img-pin[aria-pressed="true"] img{width:28px;height:28px;left:8px;top:8px}
  .img-back .img-back-text{padding-top:18px}}
@media (prefers-reduced-motion:reduce){.img-slot,.img-pin img,.img-card .img-face.img-front,.img-card .img-face.img-back{transition:none}.img-star{animation:none;opacity:.8}}
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  if (text) node.textContent = text;
  return node;
}

function layer(name, cls = '') {
  return el('img', { class: `layer ${cls}`.trim(), src: `${ART}${name}.svg`, alt: '', draggable: 'false' });
}

function frontLayers(config) {
  const out = [];
  for (const field of ['bg', 'pattern', 'suit', 'art', 'icon']) {
    if (config[field]) out.push(layer(`${field}_${config[field]}`, field));
  }
  return out;
}

function formatCost(n) {
  return `${statAmount(Math.round(n))}i`;
}

/** Where a gold card's stars light, in turn (% of the card; some just past its edge). */
const GOLD_STARS = [[18, 22], [84, 12], [101, 46], [62, 31], [9, 68], [79, 78], [-1, 40], [38, 97]];

function buildCard(card, slot, ctx, { dealing = false, pinned = false } = {}) {
  const text = cardText(card, ctx);
  const affordable = (Number(engineRef?.pc?.imagination) || 0) >= card.cost;
  const btn = el('button', {
    type: 'button',
    class: `img-card${dealing ? ' dealing' : ''}${affordable ? '' : ' poor'}${flipped === slot ? ' flipped' : ''}${pinned ? ' pinned' : ''}`,
    dataset: { slot: String(slot), upgrade: card.class_tsid, ...(pinned ? { pinned: '1' } : {}) },
    'aria-label': `${text.name}, ${formatCost(card.cost)}${pinned ? ', pinned' : ''}`,
  });
  // The deal animation holds its last frame (fill both), which would override
  // the flip and hover transforms; drop it once the card has landed.
  if (dealing) btn.addEventListener('animationend', () => btn.classList.remove('dealing'), { once: true });
  const front = el('div', { class: `img-face img-front${text.keepable ? ' keepable' : ''}` });
  front.append(...frontLayers(text.config));
  if (!text.config.hide_front_name) front.append(el('div', { class: 'img-title' }, text.name));
  if (!text.keepable || card.cost) front.append(el('div', { class: 'img-cost' }, formatCost(card.cost)));
  const back = el('div', { class: 'img-face img-back' });
  back.append(layer('bg_back'));
  // Keepable cards have no suit back in the client art (build-imagination.mjs).
  const suitBack = `suit_${text.config.suit}_back`;
  if (text.config.suit && CARD_ART_LAYERS.includes(suitBack)) back.append(layer(suitBack));
  const bt = el('div', { class: 'img-back-text' });
  // The words scroll on their own, so a long description never pushes Get Upgrade off the card.
  const words = el('div', { class: 'img-back-words' });
  words.append(el('p', {}, text.desc));
  const status = remakeStatus(card.class_tsid);
  if (status.status === 'partial') words.append(el('p', { class: 'img-note' }, status.note));
  bt.append(el('h3', {}, text.name), words);
  const buy = el('button', { type: 'button', class: 'img-buy', dataset: { buy: String(slot) }, disabled: !affordable }, affordable ? 'Get Upgrade' : 'Need more iMG');
  bt.append(buy, el('div', { class: 'img-back-cost' }, formatCost(card.cost)));
  back.append(bt);
  btn.append(front, back);
  if (text.config.bg === 'gold') {
    const stars = el('span', { class: 'img-sparkle', 'aria-hidden': 'true' });
    GOLD_STARS.forEach(([x, y], i) => stars.append(el('i', { class: 'img-star', style: `left:${x}%;top:${y}%;animation-delay:${(i * 0.4).toFixed(1)}s` })));
    btn.append(stars);
  }
  return btn;
}

/** I1418: the push pin on a card (drawn for Groddle): loose, under the mouse, and pressed in. */
function pinButton(slot, pinned, name) {
  const words = pinned ? 'Unpin this card' : 'Pin: keep this card when you re-deal';
  const b = el('button', { type: 'button', class: 'img-pin', dataset: { imgPin: String(slot) }, 'aria-pressed': String(pinned), 'aria-label': pinned ? `Pinned: ${name}` : `Pin ${name}`, title: words });
  for (const look of ['loose', 'over', 'in']) b.append(el('img', { class: `pin-${look}`, src: `${UI}pin-${look}.svg`, alt: '', draggable: 'false' }));
  return b;
}

function ensurePanel() {
  if (panel) return panel;
  if (!document.getElementById('img-css')) {
    const style = document.createElement('style');
    style.id = 'img-css';
    style.textContent = PANEL_CSS;
    document.head.appendChild(style);
  }
  // MPANELS: the modern skin gives it the panel shell's centred frame (style.css .ui-sheet-*): the
  // head (icon, title, balance, U key cap, close), the tabs, a body that scrolls and the footer
  // with Re-deal. The parts marked mp-modern-only are the modern skin's alone.
  panel = el('div', { id: 'imagination-panel', class: 'glitch-modal imagination-panel ui-sheet ui-sheet-center', hidden: true });
  panel.innerHTML = `<div class="img-card-shell ui-sheet-card" role="dialog" aria-modal="true" aria-labelledby="img-title">
    <div class="img-head ui-sheet-head">
      <img class="ui-sheet-icon img-head-icon mp-modern-only" src="${UI}imagination_button.webp" alt="" />
      <div class="img-head-title"><p class="img-kicker">Imagination</p><h2 id="img-title" class="ui-sheet-title" tabindex="-1">Upgrade</h2></div>
      <div class="img-balance" title="Spendable imagination"><span class="stat-icon" data-stat-icon="imagination" aria-hidden="true">${statIconSvg('imagination')}</span><img src="${UI}imagination_button.webp" alt="iMG" /><strong data-img-balance>0</strong></div>
      <span class="kcap ui-sheet-key mp-modern-only" aria-hidden="true">U</span>
      <button type="button" class="img-x ui-sheet-x" data-img-close aria-label="Close Upgrades (Esc)">×</button>
    </div>
    <div class="img-tabs ui-sheet-tabs" role="tablist" aria-label="Upgrades">
      <button type="button" role="tab" data-img-tab="hand" aria-selected="true">Your hand</button>
      <button type="button" role="tab" data-img-tab="owned" aria-selected="false" tabindex="-1">Your upgrades</button>
    </div>
    <div class="img-body ui-sheet-body" data-img-body></div>
    <div class="img-foot-bar ui-sheet-foot" data-img-foot></div>
  </div>`;
  const host = document.getElementById('make-panel')?.parentElement || document.body;
  host.appendChild(panel);
  panel.addEventListener('click', onPanelClick);
  window.addEventListener('keydown', onKeyDown, true);
  return panel;
}

function onPanelClick(e) {
  if (e.target === panel || e.target.closest('[data-img-close]')) {
    closePanel();
    return;
  }
  const tab = e.target.closest('[data-img-tab]');
  if (tab) {
    view = tab.dataset.imgTab;
    flipped = -1;
    render();
    return;
  }
  const buy = e.target.closest('[data-buy]');
  if (buy) {
    e.stopPropagation();
    askBuy(Number(buy.dataset.buy));
    return;
  }
  const pin = e.target.closest('[data-img-pin]');
  if (pin) {
    e.stopPropagation();
    pinSlot(Number(pin.dataset.imgPin));
    return;
  }
  if (e.target.closest('[data-img-redeal]')) {
    askRedeal();
    return;
  }
  if (e.target.closest('[data-img-reshuffle-card]')) {
    useReshuffleCard(engineRef);
    return;
  }
  const card = e.target.closest('.img-hand .img-card');
  if (card && !busyAnim) {
    const slot = Number(card.dataset.slot);
    flipped = flipped === slot ? -1 : slot;
    play(flipped === slot ? 'FLIP_OVER' : 'FLIP_BACK');
    for (const node of panel.querySelectorAll('.img-hand .img-card')) {
      node.classList.toggle('flipped', Number(node.dataset.slot) === flipped);
      node.closest('.img-slot')?.classList.toggle('is-open', Number(node.dataset.slot) === flipped);
    }
  }
}

/** Home is an instance but not busy for X and U; Decorate and Cultivate are (as Camera Mode). */
const blocked = () => !engineRef || engineRef.busy({ ignoreHome: true }) || Boolean(engineRef.query?.('homeEditMode', engineRef));

function onKeyDown(e) {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if (!panel || panel.hidden) {
    // HUB: while the modern skin's Imagination hub is up it has the keys (js/ui/imagination-hub.js).
    if (engineRef?.imaginationHubOpen?.()) return;
    if (!typing && (e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
      // X is the Imagination menu (ImgMenuView): the hub in the modern skin, which opens or says why
      // not (HUBX: game.js imaginationHubRefusal; a scene, an instance or a home is no reason), else the panel.
      if (engineRef?.imaginationHub?.()) e.preventDefault();
      else if (!blocked()) {
        e.preventDefault();
        openPanel();
      }
    }
    // G221: U opens the upgrade cards (TSMainView.as 663, uKeyHandler 996-1010:
    // ImgMenuView with Cloud.TYPE_UPGRADES). KeyBeacon.as 288-295 sends Shift+U as
    // SHIFT_PLUS_ U, which nothing hears, and a held key does not fire again.
    if (!typing && (e.key === 'u' || e.key === 'U') && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat &&
        engineRef?.started && !blocked()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openPanel({ view: 'hand' });
    }
    return;
  }
  // I1417: the question over the cards has the keys.
  if (askCard()?.hidden === false) return;
  // Report 135: Your upgrades' search box and kind list keep their keys (game.js and the features
  // leave a text field's keys alone). Esc still closes the window, unless it is closing the kind list.
  if (e.target?.closest?.('.img-owned-bar') && (e.key !== 'Escape' || e.target.getAttribute('aria-expanded') === 'true')) return;
  // The shop is modal: keep keys away from the avatar while it is open.
  e.stopImmediatePropagation();
  if (reveal?.isOpen()) {
    // The reveal holds the keys: Esc and Enter close it (the focused button takes Space itself).
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      closeReveal();
    }
    return;
  }
  // Report 135: an X typed in the search box is a letter; Esc closes the window from there too.
  if (e.key === 'Escape' || (!typing && (e.key === 'x' || e.key === 'X'))) {
    e.preventDefault();
    closePanel();
  } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && e.target?.closest?.('[data-img-tab]')) {
    // MPANELS: the tabs move with the arrow keys (the tab follows focus).
    e.preventDefault();
    view = e.key === 'Home' ? 'hand' : e.key === 'End' ? 'owned' : view === 'hand' ? 'owned' : 'hand';
    flipped = -1;
    render();
    panel.querySelector(`[data-img-tab="${view}"]`)?.focus({ preventScroll: true });
  } else if (['1', '2', '3'].includes(e.key) && view === 'hand' && !busyAnim) {
    const slot = Number(e.key) - 1;
    flipped = flipped === slot ? -1 : slot;
    render();
  } else if (e.key === 'Enter' && flipped >= 0 && !busyAnim && !e.target?.closest?.('summary')) { // Enter on a list opens it
    e.preventDefault();
    askBuy(flipped);
  }
}

function openPanel(opts = {}) {
  if (!engineRef) return;
  ensurePanel();
  // #333: warm the purchase sound with the panel. A cold file that takes longer than the sound
  // board's 350 ms falls back to its synth (sound-board.js LATE_FILE_MS), and the 90 KB
  // imagination_upgrade.mp3 was fetched only at the moment of buying.
  engineRef.preloadSounds?.([PURCHASE_SOUND, 'HAND_PULL_DOWN', 'HAND_SWIPE']);
  if (opts.view) view = opts.view;
  refillHand(engineRef);
  panel.hidden = false;
  flipped = -1;
  if (view === 'hand') play('HAND_PULL_DOWN', { volume: 0.65 });
  render(true);
  publish(engineRef);
}

function closePanel() {
  if (!panel) return;
  panel.hidden = true;
  ownedQuery = '';
  ownedKind = '';
  ownedSort = 'newest';
  reveal?.hide({ immediate: true });
  panel.classList.remove('img-revealing');
  busyAnim = false;
  flipped = -1;
  if (engineRef) publish(engineRef);
}

function render(dealing = false) {
  if (!panel || panel.hidden) return;
  const engine = engineRef;
  const ctx = ctxFor(engine);
  panel.querySelector('[data-img-balance]').textContent = statAmount(engine.pc.imagination);
  const ownedList = ownedUpgradeList(state, owned(engine), { quoinMultiplier: Number(engine?.quoinState?.multiplier) || 1 });
  for (const tab of panel.querySelectorAll('[data-img-tab]')) {
    tab.setAttribute('aria-selected', String(tab.dataset.imgTab === view));
    tab.tabIndex = tab.dataset.imgTab === view ? 0 : -1;
    if (tab.dataset.imgTab === 'owned') tab.textContent = `Your upgrades (${ownedList.length})`;
  }
  const body = panel.querySelector('[data-img-body]');
  // Report 135: a redraw (the balance moved) keeps the caret in the search box.
  const inBar = document.activeElement?.closest?.('.img-owned-bar') ? document.activeElement : null;
  const barControl = inBar?.dataset.imgOwned;
  const caret = inBar?.selectionStart ?? null;
  body.replaceChildren();
  // The footer: Re-deal with the hand, the count of cards with Your upgrades; Esc in both.
  const footBar = panel.querySelector('[data-img-foot]') || body;
  if (footBar !== body) footBar.replaceChildren();
  const escHint = () => {
    if (footBar === body) return;
    const esc = el('span', { class: 'ui-sheet-esc mp-modern-only' });
    esc.append(el('span', { class: 'kcap' }, 'Esc'), document.createTextNode(' close'));
    footBar.append(esc);
  };
  if (view === 'owned') {
    renderOwned(body, ownedList);
    if (barControl) {
      const back = body.querySelector(`[data-img-owned="${barControl}"]`);
      back?.focus({ preventScroll: true });
      if (caret != null) back?.setSelectionRange?.(caret, caret);
    }
    if (footBar !== body) footBar.append(el('p', { class: 'panel-meta img-foot-note mp-modern-only' }, `${ownedList.length} ${ownedList.length === 1 ? 'upgrade' : 'upgrades'} so far`));
    escHint();
    return;
  }
  const hand = el('div', { class: 'img-hand' });
  const pinnedSlot = resolvePinnedSlot(state);
  state.hand.forEach((card, slot) => {
    if (!card) return;
    const isPinned = slot === pinnedSlot;
    // ImaginationHandUI.as 485-493: each card's tween starts CARD_ANI_TIME*i after the
    // first and plays CARD_DEAL<slot+1> as it starts; here at the CSS deal delays (.09 s).
    if (dealing && !isPinned) dealSound(slot, hand.children.length);
    const wrap = el('div', { class: `img-slot${flipped === slot ? ' is-open' : ''}`, dataset: { slot: String(slot), upgrade: card.class_tsid } });
    wrap.append(buildCard(card, slot, ctx, { dealing: dealing && !isPinned, pinned: isPinned }), pinButton(slot, isPinned, cardText(card, ctx).name));
    hand.append(wrap);
  });
  if (!hand.children.length) {
    body.append(el('div', { class: 'img-empty' }, 'Your hand is empty. Level up, learn skills and earn badges to unlock more upgrades.'));
  } else {
    body.append(hand, el('p', { class: 'img-help' }, 'Select a card above to learn about the upgrade'));
  }
  const locks = badgeLocksBlock(ctx);
  if (locks) body.append(locks);
  const questLocks = questLocksBlock(ctx);
  if (questLocks) body.append(questLocks);
  body.append(missingCardsBlock(ctx, Boolean(locks || questLocks)));
  const foot = el('div', { class: 'img-foot' });
  const free = canFreeReshuffle(state, dayKey());
  const redeal = el('button', { type: 'button', dataset: { imgRedeal: '1' }, disabled: !free });
  redeal.append(el('img', { src: `${UI}${free ? 'redeal' : 'redeal_no'}.webp`, alt: '' }), document.createTextNode('Re-deal cards'));
  foot.append(redeal);
  const cards = countItem(engine.inv, RESHUFFLE_CARD);
  if (cards > 0) {
    const use = el('button', { type: 'button', dataset: { imgReshuffleCard: '1' } });
    use.append(el('img', { src: 'assets/sprites/icons/upgrade_card_reshuffle.webp', alt: '', style: 'width:14px;height:19px' }), document.createTextNode(`Use a Reshuffle Card (${cards})`));
    foot.append(use);
  }
  foot.append(el('small', {}, free ? 'You can re-deal once a day' : "You've already re-dealt today"));
  footBar.append(foot);
  escHint();
}

/**
 * #828 (ours, Austin 2026-11-30): the cards still waiting on a badge, each with the badges it needs
 * and which you have (js/upgrade-badge-locks.js reads the gates from the card data). Glitch never
 * said why a card was missing from the deck; Watering Whiz and Tendy Gonzales wait on two
 * gardening badges, and Master Gardener waits on them.
 */
function badgeLocksBlock(ctx) {
  const list = lockedBadgeCards(ctx, { names: { skill: (id) => skillTitle(getSkillCatalog()[id]) || id.replace(/_/g, ' ') } });
  if (!list.length) return null;
  const box = el('details', { class: 'img-locks', dataset: { imgLocks: String(list.length) } });
  box.open = locksOpen;
  box.addEventListener('toggle', () => { locksOpen = box.open; });
  box.append(el('summary', {}, `Cards waiting on badges (${list.length})`));
  const ul = el('ul');
  for (const lock of list) {
    const li = el('li', { dataset: { imgLock: lock.id } });
    const line = cardBadgeLine(lock, { withName: false });
    li.append(el('b', {}, lock.name), document.createTextNode(`: ${line.charAt(0).toLowerCase()}${line.slice(1)}`));
    ul.append(li);
  }
  box.append(ul);
  return box;
}

/**
 * #1469: the cards still waiting on a quest, each with the quest it needs and any other unmet needs.
 */
function questLocksBlock(ctx) {
  const list = lockedQuestCards(ctx, { names: { skill: (id) => skillTitle(getSkillCatalog()[id]) || id.replace(/_/g, ' ') } });
  if (!list.length) return null;
  const box = el('details', { class: 'img-locks', dataset: { imgQuestLocks: String(list.length) } });
  box.open = questLocksOpen;
  box.addEventListener('toggle', () => { questLocksOpen = box.open; });
  box.append(el('summary', {}, `Cards waiting on quests (${list.length})`));
  const ul = el('ul');
  for (const lock of list) {
    const li = el('li', { dataset: { imgQuestLock: lock.id } });
    const line = cardQuestLine(lock, { withName: false });
    li.append(el('b', {}, lock.name), document.createTextNode(`: ${line.charAt(0).toLowerCase()}${line.slice(1)}`));
    ul.append(li);
  }
  box.append(ul);
  return box;
}

const andWords = (list) => (list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** What a card still waits on, in the badge list's words (upgrade-badge-locks.js): a level, a skill, a card, a bigger tank. */
function needWords(r) {
  if (r.type === 2) return `Level ${r.need}`;
  if (r.type === 3) return `the ${upgradeDisplayName(r.imagination_id).replace(/^The /, '')} card`;
  if (r.type === 4) return skillTitle(getSkillCatalog()[r.skill_id]) || r.skill_id.replace(/_/g, ' ');
  if (r.type === 7) return `${r.need} max energy (Energy Tank cards add to it)`;
  return '';
}

/** The cards that never run out and how far the two with a cap have come, as one short paragraph. */
function repeatableLine(ctx) {
  const list = repeatableUpgrades(ctx);
  const tickets = (rows) => {
    const n = rows.filter((c) => c.id.startsWith('ticket_to_paradise_')).length;
    const names = rows.filter((c) => !c.id.startsWith('ticket_to_paradise_')).map((c) => c.name);
    return n ? [...names, `${n} Paradise ${n === 1 ? 'ticket' : 'tickets'}`] : names;
  };
  const always = tickets(list.filter((c) => !c.cap && !c.level));
  const later = list.filter((c) => !c.cap && c.level);
  const parts = [];
  if (always.length) parts.push(`${andWords(always)} never ${always.length === 1 && !/s$/.test(always[0]) ? 'runs' : 'run'} out.`);
  for (const level of [...new Set(later.map((c) => c.level))]) parts.push(`From Level ${level}, so do ${andWords(tickets(later.filter((c) => c.level === level)))}.`);
  for (const c of list.filter((row) => row.cap)) {
    const value = String(Number(c.value.toFixed(2)));
    parts.push(c.full ? `${c.name} is at its cap of ${c.cap}.` : `${c.name} is at ${value} and stops at ${c.cap}.`);
  }
  return parts.join(' ');
}

/**
 * I859 (#1906, ours): every other card you don't have yet, by what it waits on, so you can judge what a
 * re-deal or a Reshuffle Card can bring (imagination.js missingUpgrades). Cards waiting on a badge or a
 * quest are in the two lists above it and not here. With none left it is one plain line.
 */
function missingCardsBlock(ctx, others) {
  const list = missingUpgrades(ctx);
  const repeat = el('p', { dataset: { imgRepeat: '1' } }, repeatableLine(ctx));
  if (!list.length) {
    const none = el('div', { class: 'img-locks img-locks-none', dataset: { imgMissing: '0' } });
    none.append(el('p', {}, others ? 'You have taken every other card.' : 'You have taken every card.'), repeat);
    return none;
  }
  const box = el('details', { class: 'img-locks', dataset: { imgMissing: String(list.length) } });
  box.open = missingOpen;
  box.addEventListener('toggle', () => { missingOpen = box.open; });
  box.append(el('summary', {}, `${others ? 'Other cards' : 'Cards'} you don't have yet (${list.length})`));
  const ready = list.filter((c) => c.group === 'deck').length;
  box.append(el('p', {}, ready
    ? `A re-deal or a Reshuffle Card can bring ${ready === 1 ? 'the card' : `any of the ${ready} cards`} in the deck now.${ready < list.length ? ' The rest join the deck once you have what they wait on.' : ''}`
    : 'A re-deal or a Reshuffle Card cannot bring any of these yet. Each joins the deck once you have what it waits on.'));
  const inHand = new Set(state.hand.map((c) => c?.class_tsid));
  for (const [group, label] of Object.entries(MISSING_CARD_GROUPS)) {
    const rows = list.filter((c) => c.group === group);
    if (!rows.length) continue;
    const part = el('details', { dataset: { imgMissingGroup: group } });
    part.open = Boolean(missingGroupsOpen[group]);
    part.addEventListener('toggle', () => { missingGroupsOpen[group] = part.open; });
    part.append(el('summary', {}, `${label} (${rows.length})`));
    const ul = el('ul');
    for (const row of rows) {
      const li = el('li', { dataset: { imgMissingCard: row.id } });
      li.append(el('b', {}, row.name));
      const note = row.needs.length ? `: needs ${andWords(row.needs.map(needWords))}` : inHand.has(row.id) ? ': in your hand' : '';
      if (note) li.append(document.createTextNode(note));
      ul.append(li);
    }
    part.append(ul);
    box.append(part);
  }
  box.append(repeat);
  return box;
}

function renderOwned(body, list) {
  if (!list.length) {
    body.append(el('div', { class: 'img-empty' }, 'No upgrades yet.'));
    return;
  }
  // Report 135: search and a filter by kind (imagination.js, the Encyclopedia's grouping), #1172 a sort. Only the
  // list below redraws as you type, so the box keeps its caret.
  const bar = el('div', { class: 'img-owned-bar' });
  const search = el('input', { type: 'text', class: 'img-owned-search', placeholder: 'Search your upgrades', 'aria-label': 'Search your upgrades', autocomplete: 'off', spellcheck: 'false', dataset: { imgOwned: 'search' } });
  search.value = ownedQuery;
  const kinds = el('select', { class: 'img-owned-kind', 'aria-label': 'Kind', dataset: { imgOwned: 'kind' } });
  kinds.append(el('option', { value: '' }, 'All kinds'));
  for (const { kind, count } of ownedKinds(list)) kinds.append(el('option', { value: kind }, `${kind} (${count})`));
  kinds.value = ownedKind;
  if (kinds.value !== ownedKind) ownedKind = kinds.value;
  // #1172 (ours): newest first (the list's own order) or A to Z, to read it beside the Encyclopedia.
  const sorts = el('select', { class: 'img-owned-sort', 'aria-label': 'Sort', dataset: { imgOwned: 'sort' } });
  for (const [value, label] of Object.entries(OWNED_SORTS)) sorts.append(el('option', { value }, label));
  sorts.value = ownedSort;
  if (sorts.value !== ownedSort) ownedSort = sorts.value;
  bar.append(search, kinds, sorts);
  const shown = el('div', { dataset: { imgOwnedList: '1' } });
  const draw = () => {
    // The window keeps its height as the list shrinks, so the box does not move under the caret.
    if (shown.isConnected && !shown.style.minHeight) shown.style.minHeight = `${Math.min(shown.offsetHeight, body.clientHeight - bar.offsetHeight - 16)}px`;
    shown.replaceChildren(ownedCards(filterOwnedUpgrades(list, { query: ownedQuery, kind: ownedKind, sort: ownedSort })));
    body.scrollTop = 0;
  };
  search.addEventListener('input', () => {
    ownedQuery = search.value;
    draw();
  });
  kinds.addEventListener('change', () => {
    ownedKind = kinds.value;
    draw();
  });
  sorts.addEventListener('change', () => {
    ownedSort = sorts.value;
    draw();
  });
  draw();
  body.append(bar, shown);
}

/** The cards of Your upgrades, or a plain line when the search and kind leave none. */
function ownedCards(list) {
  if (!list.length) return el('div', { class: 'img-empty img-owned-none' }, 'No upgrades match that.');
  const grid = el('div', { class: 'img-owned' });
  for (const row of list) {
    const status = remakeStatus(row.id);
    const mini = el('div', { class: 'img-mini', title: `${row.desc}\n\nIn this remake: ${status.note}` });
    const card = el('div', { class: 'img-mini-card' });
    card.append(...frontLayers(row.config));
    mini.append(card);
    if (row.count > 1) mini.append(el('span', { class: 'img-count' }, `×${row.count}`));
    mini.append(el('b', {}, row.name));
    const online = status.status === 'online';
    const live = status.status === 'live' || (engineRef?.mode === 'multiplayer' && online);
    const tag = row.starter ? 'Tutorial card' : live ? '' : status.status === 'partial' ? 'Partly here' : online ? 'Works online' : 'Not here yet';
    if (tag) mini.append(el('span', { class: 'img-tag' }, tag));
    grid.append(mini);
  }
  return grid;
}

/** The play area the reveal fills (js/img-reveal.js playAreaRect), in #game-root px. */
function revealRect() {
  const root = document.getElementById('game-root');
  if (!root) return null;
  const rr = root.getBoundingClientRect();
  const cs = getComputedStyle(root);
  const px = (name, fallback) => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) ? v : fallback;
  };
  const bar = document.querySelector('.top-bar')?.getBoundingClientRect();
  return playAreaRect({
    view: engineRef?.locationViewRect?.() || null,
    classic: document.documentElement.dataset.ui === 'classic',
    rootW: rr.width,
    rootH: rr.height,
    topBarBottom: bar && bar.height > 0 ? bar.bottom - rr.top : 0,
    insetL: px('--inset-l', 0),
    insetR: px('--inset-r', 0),
    gap: px('--hud-inset', 8),
  });
}

function ensureReveal() {
  reveal ||= createImgReveal({
    document,
    mount: () => document.getElementById('game-root'),
    rect: revealRect,
    onClose: () => closeReveal(),
    setData: (key, value) => engineRef?.setData?.(key, value),
  });
  labels ||= createLabelPicker(rng);
  return reveal;
}

/**
 * A bought card (ImaginationHandUI.as showPurchase 334-353): the card zooms off, the hand fades
 * out and the reveal fills the play area (js/img-reveal.js).
 */
function celebrate(slot, result, notes) {
  if (!panel || panel.hidden) return;
  busyAnim = true;
  const node = panel.querySelector(`.img-hand .img-card[data-slot="${slot}"]`);
  node?.classList.add('bought');
  const status = remakeStatus(result.card.class_tsid);
  const extra = [...notes];
  if (status.status === 'partial') extra.push(status.note);
  const content = revealContent({
    name: result.text?.name || 'Upgrade',
    desc: result.text?.desc?.replace(/ Your current .*$/, ''),
    notes: extra,
    config: result.text?.config || result.card.config || {},
    artBase: ART,
  });
  // Measure the art while the card zooms, so it is ready when the reveal shows.
  measureArt(document, content.art);
  setTimeout(() => {
    if (!panel || panel.hidden) return;
    panel.querySelector('[data-img-balance]').textContent = statAmount(engineRef.pc.imagination);
    panel.classList.add('img-revealing');
    ensureReveal().show(content, { label: labels.next() });
    engineRef?.setData?.('imgRevealLabelIndex', String(labels.index));
  }, node ? CARD_ZOOM_MS : 0);
}

/** closePurchaseScreen 654-666: the reveal fades out and the hand comes back, re-dealt. */
function closeReveal({ quiet = false } = {}) {
  const was = reveal?.hide() || false;
  if (!panel) return was;
  panel.classList.remove('img-revealing');
  if (!was && !busyAnim) return false;
  busyAnim = false;
  if (was && !quiet) play('CLICK_SUCCESS');
  render(true);
  if (was) panel.querySelector('#img-title')?.focus({ preventScroll: true });
  return was;
}

// ---------------------------------------------------------------------------
// HUD entry points
// ---------------------------------------------------------------------------

function installChrome() {
  if (document.getElementById('img-btn')) return;
  ensurePanel();
  const skills = document.getElementById('skills-btn');
  const btn = el('button', { id: 'img-btn', type: 'button', class: 'chrome-btn img-chrome-btn', title: 'Imagination upgrades (U)' });
  // Text only, like the rest of the menu (Austin 2026-10-29); the iMG mark stays on the panel itself.
  btn.append(document.createTextNode('Upgrades'));
  btn.addEventListener('click', () => (panel && !panel.hidden ? closePanel() : openPanel()));
  if (skills?.parentElement) skills.parentElement.insertBefore(btn, skills.nextSibling);
  const stat = document.getElementById('stat-img')?.closest('.meta-stat');
  if (stat) {
    stat.classList.add('img-stat-link');
    stat.title = 'Spend imagination on upgrades (X)';
    stat.addEventListener('click', () => openPanel());
  }
}

// ---------------------------------------------------------------------------
// QA
// ---------------------------------------------------------------------------

function seededRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function publish(engine = engineRef) {
  if (!engine) return;
  engine.setData('imgHand', state.hand.map((c) => (c ? `${c.class_tsid}:${c.cost}` : '-')).join(','));
  engine.setData('imgOwned', String(owned(engine).length));
  engine.setData('imgLast', lastResult || 'none');
  engine.setData('imgShuffled', canFreeReshuffle(state, dayKey()) ? 'no' : 'yes');
  engine.setData('imgBrain', String(state.brainCapacity));
  engine.setData('imgEnergyMax', String(energyMax(engine)));
  engine.setData('imgPinned', state.pinnedUpgradeId || 'none');
  engine.setData('imgOpen', panel && !panel.hidden ? 'yes' : 'no');
}

let demoStarted = false;

function setupDemo(engine) {
  if (demoStarted || !engine.param('imgdemo')) return;
  demoStarted = true;
  const pc = engine.pc;
  const level = Math.min(XP_FOR_LEVEL.length, Math.floor(Number(engine.param('imglevel')) || 0));
  if (level > 1) {
    pc.xp = Math.max(Number(pc.xp) || 0, XP_FOR_LEVEL[level - 2]);
    pc.level = level;
  }
  pc.imagination = Math.max(Number(pc.imagination) || 0, 250000);
  // QA: &imgbalance=N leaves the player exactly N iMG, so the dear cards show unaffordable.
  const balance = engine.param('imgbalance');
  if (balance !== null && balance !== '' && Number.isFinite(Number(balance))) pc.imagination = Math.max(0, Math.floor(Number(balance)));
  if (engine.param('imgseed')) rng = seededRng(engine.param('imgseed'));
  // QA (#1058): &imgstacks=1 stacks the three stat cards as a long-time player has them
  // (Quoin Multiplier ×14, Brain Capacity ×6, Energy Tank ×3), for Your upgrades' names and counts.
  if (engine.param('imgstacks')) {
    const stacks = [['quoin_multiplier', [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.5, 0.5]], ['brain_capacity', [1, 1, 3, 1, 3, 1]], ['energy_tank', [10, 20, 50]]];
    for (const [id, amounts] of stacks) {
      for (const amount of amounts) applyEffect(grantUpgrade(state, owned(engine), id, { amount }), engine);
    }
  }
  state.hand = Array(HAND_SIZE).fill(null);
  state.shuffledDay = null;
  setTimeout(() => {
    openPanel({ view: engine.param('imgview') === 'owned' ? 'owned' : 'hand' });
    const forced = engine.param('imgcard');
    if (forced && IMAGINATION_UPGRADES[forced]) {
      // QA: put one exact card in the first slot, priced the way the deck would.
      const row = buildDeck({ ...ctxFor(engine), offerable: null }).find((c) => c.class_tsid === forced);
      state.hand[0] = row
        ? { class_tsid: row.class_tsid, amount: row.amount || 0, cost: row.cost }
        : { class_tsid: forced, amount: 0, cost: IMAGINATION_UPGRADES[forced].cost };
      render();
      publish(engine);
    }
    const flip = Number(engine.param('imgflip'));
    if (Number.isInteger(flip) && flip >= 0 && flip < HAND_SIZE && engine.param('imgflip') !== null) {
      flipped = flip;
      render();
    }
    const auto = engine.param('imgautoplay');
    if (auto) runAutoplay(engine, auto);
  }, 400);
}

function cheapestAffordableSlot(engine) {
  let best = -1;
  state.hand.forEach((card, i) => {
    if (card && card.cost <= engine.pc.imagination && (best < 0 || card.cost < state.hand[best].cost)) best = i;
  });
  return best;
}

function runAutoplay(engine, mode) {
  // G971: a buy or a redeal counts only when the game took it (buySlot and freeRedeal can refuse).
  const log = autoplayLog(mode === 'card' ? ['flip', 'buy'] : ['flip', 'buy', 'redeal', 'buy']);
  const finish = () => {
    autoplayDone = true;
    engine.setData('imgAutoplay', log.finish('done'));
    engine.setData('imgAutoplaySteps', log.summary());
    publish(engine);
  };
  if (mode === 'card') {
    setTimeout(() => {
      flipped = 0;
      render();
      log.step('flip', flipped === 0);
    }, 700);
    setTimeout(() => log.step('buy', buySlot(0, engine)?.ok === true), 1600);
    setTimeout(finish, 2400);
    return;
  }
  const steps = [
    () => {
      const slot = cheapestAffordableSlot(engine);
      if (slot >= 0) {
        flipped = slot;
        render();
      }
      log.step('flip', slot >= 0 && flipped === slot);
    },
    () => {
      const slot = flipped >= 0 ? flipped : cheapestAffordableSlot(engine);
      log.step('buy', slot >= 0 && buySlot(slot, engine)?.ok === true);
    },
    () => {
      closeReveal({ quiet: true });
      log.step('redeal', freeRedeal(engine)?.ok === true);
    },
    () => {
      const slot = cheapestAffordableSlot(engine);
      log.step('buy', slot >= 0 && buySlot(slot, engine)?.ok === true);
    },
    () => {
      if (mode === 'owned') {
        closeReveal({ quiet: true });
        view = 'owned';
        render();
      }
      finish();
    },
  ];
  steps.forEach((fn, i) => setTimeout(fn, 900 + i * 1500));
}

/**
 * Where a card jump under x1 counts as x1: the remake's own layouts, built for the classic
 * 142 px jump (or, in the rebuilt quest rooms, its old 105 px one) that every source player
 * had once out of the tutorial (High Jumper II, bought in training level 2). Those are the
 * private instances (engine.transientInstance: every feature-built scene, such as the scene
 * quest rooms, races, puzzle scenes and the tutorial's own training levels, whose jump is the
 * tutorial's (newxp-feature physics); and game.js's memories and quests: Winter Walk and Winter
 * Haven, whose 90 px steps a 69 px jump misses, A Summer's Day and its Annex, De-Embiggenify,
 * Legalize It, the Rook quests and the rest of anyTransientInstance) and any place a feature
 * claims with the `classicJumpPlace` query (a quest-instances run on a street).
 */
function classicJumpPlace(engine) {
  if (engine?.transientInstance?.() === true || engine?.inScene?.() === true) return true;
  return engine?.query?.('classicJumpPlace', engine) === true;
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const imaginationFeature = {
  id: 'imagination',

  init(engine) {
    engineRef = engine;
    ensureKeepableItems();
    installChrome();
    // Fresh games never call restore(): grant the starter tutorial cards here too
    // (not High Jumper I or II: a new character buys those, imagination.js JUMP_CARDS).
    // A new multiplayer player (js/new-player.js) buys them all in the tutorial
    // instead (grantTutorialUpgrade), so they are marked as handled, not granted.
    if (engine.newPlayer) state.starterGranted = true;
    else grantStarterUpgrades(state, owned(engine));
    syncEnergyTank(engine);
    publish(engine);
  },

  onStreetEnter(street, engine) {
    setupDemo(engine);
    publish(engine);
  },

  save() {
    return state;
  },

  restore(slice, engine) {
    engineRef = engine || engineRef;
    state = normalizeImaginationState(slice);
    if (engineRef?.pc) {
      // Every save gets the starter tutorial cards once (fresh games and saves from
      // before the shop). Triple Jump granted by the old stopgap stays owned.
      grantStarterUpgrades(state, owned(engineRef));
      // A save from before High Jumper was bought (slice version 1) keeps the x1 jump it had.
      migrateImaginationState(state, owned(engineRef));
      syncEnergyTank(engineRef);
    }
  },

  onNewDay(now, engine) {
    publish(engine);
    if (panel && !panel.hidden) render();
  },

  /** A solo game started as a new player (game.js startAsNewPlayer): tutorial cards handled, none owned. */
  startNewPlayer(engine) {
    this.restore({ starterGranted: true, cardsVersion: IMAGINATION_SAVE_VERSION }, engine);
  },

  /**
   * A card bought in the tutorial (newxp-feature gotCard) becomes owned
   * (imagination_grant): a new player's cards, a solo game's High Jumper cards,
   * and the walk cards of a player who skips the tutorial (newxp-feature skipTutorial).
   */
  grantTutorialUpgrade(id, engine) {
    const list = owned(engine || engineRef);
    if (!IMAGINATION_UPGRADES[id] || list.includes(id)) return null;
    grantUpgrade(state, list, id, { history: false });
    publish(engine || engineRef);
    return true;
  },

  physics(engine) {
    // The plain setting where the location ignores upgrade physics: no cards, no triple jump.
    if (ignoresUpgradePhysics(engine?.streetTsid)) return { speed: 1, jump: 1, gravity: 1, tripleJump: 0 };
    const m = remakeMovementMultipliers(owned(engine));
    // Places the remake laid out for the classic jump every player had after the source's
    // tutorial keep it for a player without High Jumper II (classicJumpPlace).
    if (m.jump < 1 && classicJumpPlace(engine)) m.jump = 1;
    // A community map or builder draft plays with one fixed jump for everyone, High Jumper or not
    // (Austin 2026-11-29; js/builder/play-jump.js, the number the validator checks ledges with).
    if (playJumpFixed()) m.jump = PLAY_JUMP;
    return m;
  },

  /**
   * #663: what the brain holds and what it knows (known + queued, as skillTimeFactor counts), for the
   * Skills sheet's notes; I586 splits known from queued for the sheet's capacity line.
   */
  skillBrainLoad(engine) {
    const learned = engine?.learnedSkills || [];
    const queued = Object.keys(engine?.skillQueue || {}).length;
    return { count: learned.length + queued, known: learned.length, queued, capacity: state.brainCapacity };
  },

  /** skills_points_to_seconds factor for one skill (brain capacity + category cards + Better Learning). */
  skillTimeFactor(def, engine) {
    const learned = engine?.learnedSkills || [];
    // skills_learn computes the duration before queuing a new skill, but a
    // resumed one is already in the queue and counts (inc_skills.js:815-821).
    const queued = Object.keys(engine?.skillQueue || {}).length;
    return skillTimeFactor({
      count: learned.length + queued,
      brainCapacity: state.brainCapacity,
      categoryId: def?.categoryId ?? null,
      reductions: learnTimeReductions(owned(engine)),
      // G62: Better Learning I to V cut every study by 2 to 20%.
      discount: betterLearningDiscount(learned),
    });
  },

  packVerbs(classTsid, engine) {
    if (classTsid === RESHUFFLE_CARD) {
      return [{ id: 'img_reshuffle', label: 'Reshuffle', enabled: true, primary: true, tooltip: 'Reshuffle the cards in your hand' }];
    }
    if (classTsid === RESURRECTION_CARD) {
      const dead = Boolean(hellFeature.isDead?.());
      return [{
        id: 'img_resurrect',
        label: 'Resurrect',
        enabled: dead,
        primary: true,
        reason: dead ? '' : 'You can only use this when you are dead.',
        tooltip: 'Get out of Hell at once, fully refreshed',
      }];
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId === 'img_reshuffle' && classTsid === RESHUFFLE_CARD) {
      openPanel({ view: 'hand' });
      useReshuffleCard(engine);
      return true;
    }
    if (verbId === 'img_resurrect' && classTsid === RESURRECTION_CARD) {
      if (!hellFeature.isDead?.()) {
        engine.toast('You can only use this when you are dead.');
        return true;
      }
      if (typeof hellFeature.resurrectNow !== 'function' || !removeItem(engine.inv, RESURRECTION_CARD, 1)) return true;
      const ok = hellFeature.resurrectNow(engine, {
        full: true,
        activity: 'You used a Get Out of Hell Free Card. Welcome back!',
      });
      if (!ok) addItem(engine.inv, RESURRECTION_CARD, 1);
      engine.refreshPack?.();
      return true;
    }
    return false;
  },

  /** QA and other features. */
  open: (opts) => openPanel(opts),
  close: () => closePanel(),
  isOpen: () => Boolean(panel && !panel.hidden),
  _state: () => state,
  energyMax: () => energyMax(engineRef),
};

export { STARTER_UPGRADES, IMAGINATION_UPGRADES };
