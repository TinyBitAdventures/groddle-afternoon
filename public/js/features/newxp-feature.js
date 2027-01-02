/**
 * Newxp: Glitch's last new-player experience, restored as an opt-in start.
 * Rules, source data and layouts live in js/newxp.js (read its header for
 * the GSJS files and what was rebuilt).
 *
 * Flow (players/player.js goToNewNewStartingLevel onward):
 *  1. clouds     newxp_intro: fall into the clouds, "Use Arrow Keys to move",
 *                walk past the giant words, drop through (feature scene).
 *  2. training1  the Welcoming Flamingo: slow default walk, the first iMG
 *                quoin and Walk Speed I, mushrooms and High Jumper I, the
 *                sloth, the ladder, a name and a look, the tube (scene).
 *  3. training2  the Dustbunny: High Jumper II, food (energy), drinks
 *                (mood), the Egg Plant, Walk Speed II, the Magic Rock's
 *                Home Street ticket and the selection machine (scene).
 *  4. house      the Magic Rock on your new home street (engine.grantHome:
 *                the house is imagined for free, in the style you chose),
 *                then "Take your pick …" of three first skills.
 *  5. skill      the practice street for that skill (A L'il Animal Kinship
 *                and Lift Your Light Green Thumb imported; Breezy, EZ Cookin'
 *                rebuilt from snaps, js/practice-streets.js) with the flamingo.
 *  6. island     Gentle Island (hub 129, imported): the rock's bag quest
 *                (978 currants, buy_two_bags at the cheap bag vendor on
 *                Progress Way); then home (Progress Way is held: "Not so
 *                fast — head home first …") for the rock's Skill Learning
 *                Brain talk, which offers On to the Big Time; back on the
 *                island, Gentle Island Exit drops you on a random
 *                newxp_exits street, and 15 s later the quest completes
 *                with its Greeter Twig relic. Along the way the island's own
 *                scripts run: no map until the Surveyor's Stroll Qurazy opens
 *                the first upgrade hand (imagination_reduce_to_hand) and
 *                Mappery reveals the map on Progress Way; High Jumper's
 *                Gully's two quoins open more hands; the Exit's Qurazy points
 *                at the upgrade menu; hint signs, the Doonboggle Musicblock
 *                and Spinach garden, the Gameshow Ticket and the singing
 *                street spirit (see "Gentle Island scripts").
 *
 * Opt-in: a brand-new save's start card offers "Start with the tutorial" or
 * "Skip to Ur"; existing saves and autostart routes are never redirected.
 * Multiplayer: a new character (js/new-player.js) has only "Start", which
 * starts the tutorial, as every new player in the original did.
 * Solo or multiplayer is picked before the game, on the Play page
 * (/play/online/, js/online-boot.js): /play/ is the solo game.
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&newxp=1 (or
 * =training1|training2|house|skill|island) forces it; &newxpautoplay=1 runs
 * it end to end (&newxphold=<stage> stops on reaching that stage, =sloth at
 * the sloth's poof with the puff frozen at &newxpholdms=<ms>,
 * &newxpskill=animalkinship_1|ezcooking_1|light_green_thumb_1,
 * &newxpstyle=meadow|firebog|uralia). Canvas data: newxpStatus, newxpStage,
 * newxpStep, newxpUpgrades, newxpIsland, newxpAutoplay, newxpLast, newxpFlags,
 * newxpCard (island:<hand>), newxpIslandCard, newxpStreetEvent, newxpGarden,
 * newxpSlothPoof, and on the practice street newxpAk (its trail), newxpAkTable
 * and newxpSigns (each shown hint sign: id tail @ x,y a alpha). The island
 * autoplay also tours the gully and Doonboggle (&newxpisland=quick
 * skips them); &newxpcard=<id> picks that card from an island hand.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { packPickupRefused, packPickupRoom, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { itemName } from '../item-names.js?v=02574403';
import {
  BAGS_NEEDED,
  BAG_REMINDER_MS,
  CHEAP_BAG_PRICE,
  cheapBagPrice,
  FIRST_SKILLS,
  GENTLE_ISLAND,
  GENTLE_ISLAND_TSIDS,
  ISLAND_ARRIVAL,
  ISLAND_BOXES,
  ISLAND_CONFIRM,
  ISLAND_CURRANTS,
  ISLAND_LINES,
  ISLAND_MUSICBLOCKS,
  ISLAND_MUSICBLOCK_AT,
  ISLAND_QUOINS,
  ISLAND_SIGNS,
  ISLAND_TICKET_AT,
  SPIRIT_SING,
  SPIRIT_PAN,
  spiritPanDue,
  islandBoxesFor,
  islandHand,
  reduceToHand,
  sourceToStreet,
  LEAVE_FLAG_DELAY_MS,
  leaveFlagStreet,
  LINES,
  NEWXP_UPGRADES,
  PRACTICE_ARRIVAL,
  PRACTICE_TOOLS,
  practiceToolToPlace,
  LGT_PRACTICE_TSID,
  lgtTrantEvents,
  lgtTrantVerbRefusal,
  QUOIN_BENEFITS,
  SCENE_STAGES,
  SCENE_TSIDS,
  STAGES,
  TRAINING2_DRINKS,
  TRAINING2_ENERGY_AFTER_EAT,
  training2ItemsToPlace,
  training2MeterFull,
  TRAINING2_ENTER_METABOLICS,
  TRAINING2_FOOD,
  UPGRADE_HANDS,
  CLOUD_LETTERS,
  CLOUD_LETTER_FADE_MS,
  CLOUD_WORDS,
  CLOUD_WORD_FADE_MS,
  CLOUD_WORD_STAGGER_MS,
  cloudLetterDeco,
  cloudWordDeco,
  cloudsLayout,
  cloudsResume,
  cloudUnder,
  firstSkill,
  inBox,
  inHitBox,
  isNewxpSceneTsid,
  islandExitOpen,
  exitBoxAction,
  islandHomeReturn,
  islandWayBack,
  ISLAND_LEFT_RETURN,
  nextStage,
  normalizeNewxpSave,
  pickNewxpExit,
  shouldResume,
  tutorialPillSpot,
  tutorialWindowLocked,
  instructionFor,
  instructionClearTop,
  markStage,
  markStep,
  startNewxp,
  street4Check,
  questQueueLine,
  talkPages,
  training1Layout,
  training2Layout,
  TRAINING2_TABLE_ART,
  TRAINING2_TABLE_SCALE,
  TRAINING2_TABLE_SINK,
  tutorialPhysics,
  SKIP_TUTORIAL_CARDS,
  vogPages,
  tutorialNameDefault,
  TUTORIAL_NAME_MAX,
  HOME_TRIP_REFUSED,
  islandPauseDue,
  pauseOffIsland,
  tutorialHold as tutorialHoldRule,
  tutorialHoldLine,
  tutorialPlace,
} from '../newxp.js?v=da65876b';
import { createCallouts } from '../newxp-callout.js?v=a0d54dcc';
import { countWords } from '../words.js?v=274023af';
import { ALWAYS_OPEN_WINDOWS } from '../window-gate.js?v=15666123';
import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { QUOIN_SHEET, QUOIN_TYPES, qrazyRewardForLevel } from '../quoins.js?v=73c94511';
import { loadRoadsFor, reachableStreets } from '../street-graph.js?v=f8e1e050';
import { soundForQuoin } from '../sound-moments.js?v=b83975f8';
import { IMAGINATION_UPGRADES } from '../imagination.js?v=e6e123db';
import { EZ_COOKIN_TSID, EZ_FOOD, ezCookinHint, practiceScreen } from '../practice-streets.js?v=35465121';
import { assignQuest, completeQuest } from '../quests.js?v=912f0f5e';
import { acceptOffer, enqueueQuestOffer, ensureQuestOfferState, genericBagsOwned, questAwardPayload, turnInQuest } from '../quest-offers.js?v=e547ec37';
import {
  REPLAY_DONE_COUNTER,
  REPLAY_GATE,
  REPLAY_QUEST_ID,
  REPLAY_TEXT,
  replayEligible,
  replayGrants,
  replayOwnedCards,
  replaySkill,
  replayStage,
} from '../newxp-replay.js?v=97f9e520';
import { getQuestCatalog } from '../content-catalogs.js?v=cf9474b6';
import { locationEventsApi } from './location-events-feature.js?v=e1ff4fb7';
import * as kit from '../quest-rooms/kit.js?v=3009de7a';
import { forgetTexture, frameTexture, onLoaded, sourceFromUrl, textureFromUrl, whenLoaded } from '../textures.js?v=11bd5173';
import { upgradeSource } from '../sprite-hires.js?v=8e0d2c0c';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { displayTopOf, itemstackOverlayPoint, playPoofIn, playSheetOverlay, poofInAlpha } from '../overlay-art.js?v=41a46319';
import { HOME_MACHINE } from '../home-ticket.js?v=1f74e532';
import { createAnimalState } from '../animals.js?v=ff50a89d';
import {
  AK_ANIMALS,
  AK_BUBBLE,
  AK_EVENT_BOXES,
  AK_POOF_OUT,
  AK_QUOINS,
  AK_SIDE_TABLE,
  AK_SIGNS,
  AK_WALL_OFF_MS,
  SKILLQUEST_AK_SOURCE,
  SKILLQUEST_AK_TSID,
  akAnimalForEvent,
  akSideTablePlacement,
  akVerbReaction,
  createAkState,
} from '../skillquest-ak.js?v=397a9d19';
import { filterText } from '../word-filter.js?v=bbb92ee0';
import { hasTouchControls, isPhoneDevice, phoneScreenFrame, safeAreaInsets, touchWords } from '../touch-controls.js?v=d0066540';
import { energyMax, forceMetabolic, moodMax } from '../metabolics.js?v=48f784bf';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { flyOrFloat } from '../gather-flight.js?v=60cb22c8';

export const NEWXP_FEATURE_ID = 'newxp';
/** newxp_training1.js 705-706 slothRemove: deleteWithPoof, then hideTree 0.5 s later. */
const SLOTH_TREE_HIDE_MS = 500;
/**
 * Every 1x sheet here is CC0 Tiny Speck art (G308, research/coverage/g308-provenance.md): the
 * flamingo_*, dustbunny_* and rock_* sheets are byte copies of the OGA dump's extracted_newxp
 * npc_flamingo, npc_newxp_dustbunny and magic_rock_book_orangeBook x1 sheets; sloth.png is frame 1
 * of glitch-items inhabitants/sloth/npc_sloth.swf sprite 123. The levels, not the art, were rebuilt
 * from the playthrough (geometry only: every word is from GSJS, the CC0 overlays or the remake, G310).
 */
const ART = 'assets/sprites/newxp/';
const CARD_ART = 'assets/imagination/cards/';
/** A first skill's picture: its overlay from glitch-overlays, one frame at 2x (tools/overlays). */
export const skillPictureUrl = (skill) => `assets/sprites/overlays/newxpchooseskill_${skill.art}_overlay@2x.webp`;
const HOME_STREET_TSID = 'RH_HOME_EXT';
const DEFAULT_START = ISLAND_LEFT_RETURN; // Hechey Track (index default)

// homestreet_ticket is registered by js/home-ticket.js (homestreet_ticket.js text, G208).
// G318: items/greeter_twig.js 8 and items/bag_generic.js 8, as Tiny Speck wrote them; the twig's tags are
// greeter_twig.js 227-231 (#868).
ensureItem('greeter_twig', { label: 'Greeter Twig', desc: 'This twig vibrates in the frequency of Greeters, the helpful humans inhabiting the world of Glitch.', baseCost: 0, sellable: false, tags: ['no_rube', 'no_trade', 'no_auction'] });
ensureItem('bag_generic', { label: 'Generic Bag', desc: 'An honest, unpretentious burlap sack. You could probably put things in it, perhaps 10 things, and give it a name. Just a thought.', baseCost: 900 });

let save = normalizeNewxpSave();
let hadSave = false;
/** inc_houses.js 952-953 houses_visit's newxp_us (and the site's Neighbours::TEXT_NEWXP_US). */
const VISIT_REFUSED = "You can't do that until you finish the tutorial.";
/** #770: the off-island pause was looked at for this load (pauseAway). */
let pauseChecked = false;
let engineRef = null;
let token = 0;
let run = null; // per-stage runtime: { stage, layout, views, quoins, pickups, npcs, data }
let rooted = false;
let ui = null;
let startCardShown = false;
let pendingStage = null;
let resumeChecked = false;
/** A reload found the tutorial in progress: the game starts straight back into it (no welcome card). */
let resumeQueued = false;
/** A reload in the Cloud Level after the chain was pulled: where runClouds puts the player back (cloudsResume). */
let cloudsResumeAt = null;
let lastTsid = '';
let lastData = 0;
let auto = false;
let holdAt = '';
let islandBusy = false;
let reminderAt = 0;
/** Ticket 26: since when the player has stood on streets that count toward On to the Big Time (0: not now). */
let leaveSince = 0;
let leaveFinishing = false;
let jumpWatch = { onGround: true, count: 0 };

class Cancel extends Error {}

/* ------------------------------------------------------------------ */
/* Small async kit                                                      */
/* ------------------------------------------------------------------ */

function alive(t) {
  if (t !== token) throw new Cancel('newxp: stage changed');
}

function sleep(t, ms) {
  return new Promise((resolve) => setTimeout(resolve, auto ? Math.min(ms, 300) : ms)).then(() => alive(t));
}

/** Wait for fn() to be true. In autoplay, `help` runs once to make it so. */
async function until(t, fn, { help = null, every = 120 } = {}) {
  let helped = false;
  for (;;) {
    alive(t);
    if (fn()) return;
    if (auto && help && !helped) {
      helped = true;
      try { await help(); } catch (err) { if (err instanceof Cancel) throw err; }
    }
    await sleep(t, every);
  }
}

const P = () => engineRef?.player;

function place(x, y) {
  const p = P();
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  engineRef.snapCamera();
}

function nameVars(extra = {}) {
  return { name: save.name || 'friend', ...extra };
}

function setStep(step) {
  if (run) run.step = step;
  engineRef?.setData('newxpStep', step);
  // The step marker (newxp.step, stepAt): saved as it changes, so a scan can see where a player stopped.
  const before = save.step;
  markStep(save, step);
  if (save.step !== before && active()) engineRef?.save?.();
}

/* ------------------------------------------------------------------ */
/* DOM chrome: bubbles, VOG, overlays, cards, instructions, pill        */
/* ------------------------------------------------------------------ */

const CSS = `
.nx-bubble[hidden],.nx-say[hidden],.nx-vog[hidden],.nx-instr[hidden],.nx-card[hidden],.nx-pill[hidden],.nx-start[hidden]{display:none!important}
.nx-bubble{position:fixed;z-index:calc(var(--z-notice) + 10);max-width:300px;min-width:150px;background:var(--surface-bright);color:var(--c-grey-35);border-radius:var(--radius-xl);padding:var(--sp-5) var(--sp-6) 9px;
  box-shadow:0 4px 14px color-mix(in srgb, var(--c-black) 28%, transparent);font:600 var(--fs-md)/var(--lh-normal) var(--font-round);transform:translate(-50%,-100%);pointer-events:auto}
.nx-bubble::after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-8px;border:8px solid transparent;border-bottom:0;border-top-color:var(--c-white)}
.nx-bubble .nx-who{display:block;font-size:var(--fs-xs);color:var(--c-sand-60);margin-bottom:var(--sp-1);text-transform:uppercase;letter-spacing:.06em}
.nx-bubble .nx-btns{display:flex;gap:var(--sp-3);justify-content:center;margin-top:7px;flex-wrap:wrap}
.nx-bubble button,.nx-card button,.nx-pill button{font:800 var(--fs-sm) var(--font-round);border:0;border-radius:var(--radius-sm);padding:5px var(--sp-6);cursor:pointer;
  background:linear-gradient(var(--c-gold-90),var(--c-gold-81e));color:var(--c-umber-38);box-shadow:0 2px 0 var(--c-gold-70)}
.nx-bubble button.alt{background:var(--c-grey-94);color:var(--c-grey-45);box-shadow:0 2px 0 var(--c-grey-84)}
.nx-bubble input{font:inherit;width:100%;box-sizing:border-box;margin-top:var(--sp-3);padding:5px 7px;border:1px solid var(--border-strong);border-radius:var(--radius-sm)}
.nx-say{position:fixed;z-index:calc(var(--z-notice) + 9);max-width:240px;background:var(--surface-bright);color:var(--c-grey-35);border-radius:var(--radius-lg);padding:7px var(--sp-5);font:700 var(--fs-sm)/var(--lh-snug) var(--font-round);
  box-shadow:var(--shadow-2);transform:translate(-50%,-100%);pointer-events:none}
.nx-vog{position:fixed;z-index:calc(var(--z-notice) + 11);display:flex;align-items:center;justify-content:center;text-align:center;background:color-mix(in srgb, var(--c-black) 45%, transparent);cursor:pointer;
  color:var(--text-inverse);font:800 var(--fs-3xl)/var(--lh-snug) var(--font-round);text-shadow:0 2px 4px color-mix(in srgb, var(--c-black) 50%, transparent);padding:var(--sp-10);box-sizing:border-box}
.nx-vog small{display:block;font-size:var(--fs-md);font-weight:700;margin-top:var(--sp-5);opacity:.8}
.nx-vog .nx-vog-body{max-width:640px}
.nx-vog .nx-vog-body p{margin:var(--sp-3) 0 0;font-size:var(--fs-lg);font-weight:700}
.nx-vog button{margin-top:var(--sp-7);font:800 var(--fs-base) var(--font-round);border:0;border-radius:var(--radius-pill);padding:7px var(--sp-9);background:var(--surface-bright);color:var(--c-navy-38b);cursor:pointer}
.nx-instr{position:fixed;z-index:calc(var(--z-notice) + 8);transform:translateX(-50%);background:color-mix(in srgb, var(--surface-bright) 92%, transparent);color:var(--c-grey-45);border-radius:var(--radius-pill);padding:var(--sp-3) var(--sp-8);
  font:700 var(--fs-base) var(--font-round);box-shadow:var(--shadow-2);pointer-events:none;white-space:nowrap}
.nx-instr b{color:var(--c-grey-35)}
/* G315: the hand's help text sits where the instruction overlay does; the client filled the viewport behind the hand
   (glitch-client ImgMenuView.as 323-336, beginFill(0, .7)), so an open card hides the instruction until it closes. */
body:has(.nx-card:not([hidden])) :is(.nx-instr,.nx-arrow){visibility:hidden}
/* #2242: .nx-instr and .nx-pill sit on document.body above .glitch-modal / #avatar-panel (z-index: 40);
   hide them while Character Builder, any .glitch-modal, Settings or Bug Report is open (keeps .nx-bubble over #map-panel). */
body:has(#avatar-panel:not([hidden]),.glitch-modal:not([hidden]),.settings-shade:not([hidden]),#bug-report-panel:not([hidden])) :is(.nx-instr,.nx-pill,.nx-arrow){visibility:hidden;pointer-events:none}
.nx-card{position:fixed;inset:0;z-index:calc(var(--z-notice) + 12);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-7);background:color-mix(in srgb, var(--c-navy-15) 72%, transparent);color:var(--text-inverse);
  font:700 var(--fs-base) var(--font-round);text-align:center}
.nx-card h2{margin:0;font-size:var(--fs-5xl);font-weight:800}
.nx-hand{display:flex;gap:var(--sp-8);justify-content:center;flex-wrap:wrap}
.nx-up{position:relative;width:150px;height:202px;border:0;padding:0;border-radius:var(--radius-md);overflow:hidden;cursor:pointer;background:var(--c-grey-94);box-shadow:0 6px 16px color-mix(in srgb, var(--c-black) 45%, transparent)}
.nx-up img{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.nx-up .nx-up-name{position:absolute;left:4px;right:4px;bottom:4px;padding:7px var(--sp-3);background:color-mix(in srgb, var(--c-black) 30%, transparent);color:var(--text-inverse);font:800 var(--fs-sm) var(--font-round);border-radius:0 0 var(--radius-xs) var(--radius-xs)}
.nx-up .nx-up-cost{position:absolute;top:7px;right:9px;color:var(--text-inverse);font:800 var(--fs-base) var(--font-round);text-shadow:0 -1px 1.5px color-mix(in srgb, var(--c-black) 55%, transparent)}
.nx-up.dim{opacity:.38;cursor:default}
/* I1418: the same fan as the hand on X (features/imagination-feature.js). */
.nx-hand:not(.nx-skills)>.nx-up:first-child:not(:last-child){transform:translateY(14px) rotate(-7deg)}
.nx-hand:not(.nx-skills)>.nx-up:last-child:not(:first-child){transform:translateY(14px) rotate(7deg)}
.nx-skills{gap:0;align-items:flex-end}
.nx-card .nx-skill{width:150px;display:flex;justify-content:center;min-width:0;min-height:0;border:0;padding:0;background:none!important;box-shadow:none!important;cursor:pointer}
.nx-skill img{display:block}
.nx-skill:hover img,.nx-skill:focus-visible img{filter:brightness(1.1)}
.nx-got{max-width:360px;background:var(--surface-bright);color:var(--c-navy-36);border-radius:var(--radius-xl);padding:var(--sp-8) var(--sp-9);box-shadow:var(--shadow-3)}
.nx-got h3{margin:0 0 var(--sp-3);font-size:var(--fs-2xl)}
.nx-got p{margin:0 0 var(--sp-6);font-weight:600}
.nx-pill{position:fixed;z-index:calc(var(--z-notice) + 7);display:flex;gap:var(--sp-4);align-items:center;background:color-mix(in srgb, var(--surface-bright) 90%, transparent);border-radius:var(--radius-pill);padding:var(--sp-2) var(--sp-3) var(--sp-2) var(--sp-6);
  font:800 var(--fs-sm) var(--font-round);color:var(--c-mauve-40);box-shadow:var(--shadow-2)}
.nx-pill button{background:var(--surface-lilac);color:var(--c-mauve-40);box-shadow:none;padding:3px var(--sp-5);border-radius:var(--radius-pill)}
.nx-fade{position:fixed;z-index:calc(var(--z-notice) + 13);background:var(--c-black);opacity:0;pointer-events:none;transition:opacity .35s}
/* STARTCARD: the tutorial choice (.nx-start) is the start card's actions: its buttons, row and note are laid
   out and drawn with Start exploring and Customize look first in style.css (.start-actions). */
body.nx-hide-meta .metabolics-cluster>:not(.meta-pill),body.nx-hide-energy .meta-pill.energy,body.nx-hide-mood .meta-pill.mood{visibility:hidden}
body.nx-hide-pack #pack-bar{visibility:hidden}
body.nx-hide-map #map-btn,body.nx-hide-map #street-nameplate,body.nx-hide-location #street-nameplate,body.nx-hide-currants .meta-stat.currants{visibility:hidden}
/* hideUIOnLoad cultivate_button, decorate_button and inventory_search (the pack's search, whose key #925's gate
   already shuts while the bar is hidden). */
body.nx-hide-home #homes-modes,body.nx-hide-actions #pack-search-btn{visibility:hidden}
body.nx-island-map #map-panel .map-feature-card:not(.nx-map-card),body.nx-island-map #map-panel .map-home-card,body.nx-island-map #map-panel .map-quest-teleport,body.nx-island-map #map-panel .map-hub-picker{display:none!important}
body.nx-island-world #map-panel .map-feature-card:not(.nx-map-card),body.nx-island-world #map-panel .map-quest-teleport,body.nx-island-world #map-panel .map-hub-picker{display:none!important}
body.nx-island-map #map-panel .map-view-toggles,body.nx-island-map #map-panel .rf-head-btn,body.nx-island-world #map-panel .map-view-toggles,body.nx-island-world #map-panel .rf-head-btn{display:none!important}
@keyframes nx-map-pulse{0%,100%{stroke:var(--c-gold-88b);stroke-width:9}50%{stroke:var(--c-yellow-98b);stroke-width:13}}
#map-panel.nx-map-progress .map-street[data-tsid="GA94UK1BH3D3FJL"] .map-seg{animation:nx-map-pulse 1s ease-in-out infinite}
.nx-map-card{margin:0 0 var(--sp-4);padding:var(--sp-4) var(--sp-6);border-radius:var(--radius-lg);background:var(--c-cream-97);color:var(--c-umber-40);font:800 var(--fs-md) var(--font-round);text-align:center}
/* #925: the Menu (Settings is in it) and the bug report stay on the bar; the Menu's other rows are shut by
   game.js windowLocked ([data-window-locked], style.css). */
body.nx-hide-actions .top-actions>:not(#mute-btn):not(#sound-btn):not(#bug-btn):not(.more-menu),body.nx-hide-actions .quest-tracker{visibility:hidden}
body.nx-hide-chat #local-chat-dock{visibility:hidden}
/* Austin 2026-11-08: in Modern a part the tutorial has not shown yet takes no room, so its pill shrinks to what is
   shown (the sound button alone on the right) and a pill with nothing in it goes away. Classic keeps its frame. */
:root[data-ui="modern"] body.nx-hide-meta .metabolics-cluster,:root[data-ui="modern"] body.nx-hide-energy .meta-pill.energy,:root[data-ui="modern"] body.nx-hide-mood .meta-pill.mood{display:none}
:root[data-ui="modern"] body.nx-hide-meta.nx-hide-energy.nx-hide-mood #hud-stats{display:none}
:root[data-ui="modern"] body.nx-hide-meta.nx-hide-energy.nx-hide-mood .top-bar .top-actions{margin-left:auto}
:root[data-ui="modern"] body.nx-hide-actions .top-actions>:not(#mute-btn):not(#sound-btn):not(#bug-btn):not(.more-menu),:root[data-ui="modern"] body.nx-hide-actions .quest-tracker{display:none}
:root[data-ui="modern"] body.nx-hide-currants .meta-stat.currants{display:none}
`;

function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, String(v));
  }
  if (html) node.innerHTML = html;
  return node;
}

function ensureUi() {
  if (ui || typeof document === 'undefined') return ui;
  if (!document.getElementById('newxp-style')) {
    const style = el('style', { id: 'newxp-style' });
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const host = document.body;
  ui = {
    bubble: el('div', { class: 'nx-bubble', id: 'newxp-bubble', hidden: true, role: 'dialog', 'aria-live': 'polite' }),
    say: el('div', { class: 'nx-say', id: 'newxp-say', hidden: true }),
    vog: el('div', { class: 'nx-vog', id: 'newxp-vog', hidden: true, role: 'dialog' }),
    instr: el('div', { class: 'nx-instr', id: 'newxp-instruction', hidden: true }),
    card: el('div', { class: 'nx-card', id: 'newxp-card', hidden: true, role: 'dialog' }),
    pill: el('div', { class: 'nx-pill', id: 'newxp-pill', hidden: true }, '<span data-nx-label>Tutorial</span><button type="button" data-nx-skip>Skip tutorial</button>'),
    fade: el('div', { class: 'nx-fade', id: 'newxp-fade' }),
    bubbleFor: null,
    sayFor: null,
    sayUntil: 0,
    instrSince: 0,
    resolve: null,
  };
  for (const node of [ui.bubble, ui.say, ui.vog, ui.instr, ui.card, ui.pill, ui.fade]) host.appendChild(node);
  ui.pill.querySelector('[data-nx-skip]').addEventListener('click', () => {
    // Back to Gentle Island: the card's button is Leave (solo and online), which ends the try.
    if (save.replay) {
      askLeaveReplay(engineRef);
      return;
    }
    if (engineRef?.mode === 'multiplayer') return;
    askFirst(engineRef, {
      title: 'Skip the tutorial?',
      text: "You'll head straight into Ur.",
      yes: 'Skip it',
      no: 'Keep going',
    }, () => skipTutorial(engineRef));
  });
  // Enter advances conversations (the source's button_instructions overlay);
  // capture it before the game opens a verb menu.
  // (hideUIOnLoad 'map', no map on Gentle Island until Mappery: game.js windowLocked shuts M and G.)
  window.addEventListener('keydown', (e) => {
    // A question over the bubble (Skip the tutorial?) answers its own Enter.
    if (!bubbleTakesEnter(e) || engineRef?.questDialogueOpen?.()) return;
    const open = [ui.bubble, ui.vog, ui.card].find((n) => !n.hidden);
    if (!open) return;
    const b = open.querySelector('button:not(:disabled):not(.dim)');
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    b.click();
  }, true);
  return ui;
}

/**
 * #770 review: Enter answers the rock's bubble only when no text box has the focus. The capture
 * listener took it from the chat box too, so a typed command (/home) stayed unsent while a bubble
 * was open. A field's Enter is its own (send the line); the game's keys already skip fields.
 */
function typingIn(target) {
  return Boolean(target?.isContentEditable || target?.matches?.('input, textarea, select, [contenteditable]'));
}
function bubbleTakesEnter(e) {
  return e?.key === 'Enter' && !typingIn(e.target);
}

function canvasRect() {
  const c = document.querySelector('#game-root canvas') || document.querySelector('canvas');
  return c ? c.getBoundingClientRect() : { left: 0, top: 0, width: 960, height: 540 };
}

/** World point to viewport (fixed) pixels. */
function pageOf(wx, wy) {
  const r = canvasRect();
  const cam = engineRef?.camera || { x: 0, y: 0, w: 960 };
  // CSS px per world px: the view follows the window (g458), so measure against its width.
  const s = r.width / (cam.w || 960);
  return { x: r.left + (wx - cam.x) * s, y: r.top + (wy - cam.y) * s, rect: r };
}

function positionBubbles() {
  if (!ui) return;
  const r = canvasRect();
  const clampX = (x) => Math.max(r.left + 160, Math.min(r.left + r.width - 160, x));
  const clampY = (y) => Math.max(r.top + 110, Math.min(r.top + r.height - 20, y));
  for (const [node, who] of [[ui.bubble, ui.bubbleFor], [ui.say, ui.sayFor]]) {
    if (node.hidden || !who) continue;
    let head = null;
    try { head = who.head ? who.head() : { x: who.x, y: who.y - 120 }; } catch { head = null; }
    if (!head) {
      if (node === ui.say) node.hidden = true;
      continue;
    }
    const p = pageOf(head.x, head.y);
    node.style.left = `${clampX(p.x)}px`;
    node.style.top = `${clampY(p.y)}px`;
  }
  if (ui.say && !ui.say.hidden && ui.sayUntil && Date.now() > ui.sayUntil) ui.say.hidden = true;
  ui.vog.style.left = `${r.left}px`;
  ui.vog.style.top = `${r.top}px`;
  ui.vog.style.width = `${r.width}px`;
  ui.vog.style.height = `${r.height}px`;
  ui.fade.style.left = `${r.left}px`;
  ui.fade.style.top = `${r.top}px`;
  ui.fade.style.width = `${r.width}px`;
  ui.fade.style.height = `${r.height}px`;
  ui.instr.style.left = `${r.left + r.width / 2}px`;
  let instrTop = r.top + Math.min(r.height - 60, (engineRef?.camera?.h || 408) * (r.width / (engineRef?.camera?.w || 960)) - 44);
  // TOUCH: on a phone the instruction sits over the stick and Jump (js/touch-controls.js), never on them.
  const thumbs = hasTouchControls() ? document.querySelector('#touch-controls .touch-stick')?.getBoundingClientRect() : null;
  if (thumbs?.height > 0) instrTop = Math.min(instrTop, thumbs.top - ui.instr.offsetHeight - 8);
  // Never over the avatar (instructionClearTop): above its head, under the HUD's top row.
  if (!ui.instr.hidden) {
    const avatar = rooted ? null : avatarBox();
    const w = ui.instr.offsetWidth;
    instrTop = instructionClearTop({ top: instrTop, left: r.left + r.width / 2 - w / 2, width: w, height: ui.instr.offsetHeight }, avatar, { minTop: r.top + 56 });
  }
  ui.instr.style.top = `${instrTop}px`;
  // Under the energy, mood and level (#hud-stats), never over them (player report 2026-11-01).
  // TOUCH: a phone's pill keeps to the screen's top-left, inside the safe area (js/touch-controls.js).
  const frame = globalThis.GRODDLE_DEVICE === 'phone' ? phoneScreenFrame(window.innerWidth, window.innerHeight, safeAreaInsets(document)) : r;
  const pill = tutorialPillSpot(frame, document.querySelector('#hud-stats')?.getBoundingClientRect());
  // I1051: an upright phone's street name stands where the stats push the pill, and its map button with it: under the name too.
  const name = document.getElementById('street-nameplate');
  const at = name && getComputedStyle(name).visibility !== 'hidden' ? name.getBoundingClientRect() : null;
  if (at?.height > 0 && at.left < pill.left + ui.pill.offsetWidth && at.top < pill.top + ui.pill.offsetHeight && at.bottom > pill.top) pill.top = Math.round(at.bottom + 8);
  ui.pill.style.left = `${pill.left}px`;
  ui.pill.style.top = `${pill.top}px`;
}

/** The avatar's drawn height above its feet (world px, hair included) that an instruction keeps clear of. */
const INSTR_AVATAR_H = 125;

/** The avatar's box in viewport px, or null. */
function avatarBox() {
  const p = P();
  if (!p) return null;
  const head = pageOf(p.x - 34, p.y - INSTR_AVATAR_H);
  const feet = pageOf(p.x + 34, p.y);
  return { top: head.y, bottom: feet.y, left: head.x, right: feet.x };
}

const plain = (html) => String(html || '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/**
 * NPC conversation (npc.talk / conversation_start): the source text's
 * <split butt_txt> pages, then `buttons` (labels) or `choices` ({label,
 * value}). Roots the avatar while it is open. Resolves with the value.
 */
async function talk(t, who, text, { buttons = ['OK'], choices = null, vars = {}, input = null, free = false, mode = null, gone = null } = {}) {
  alive(t);
  let watch = 0;
  ensureUi();
  const finalChoices = choices || buttons.map((label, i) => ({ label, value: i === 0 ? 'ok' : label }));
  const pages = talkPages(text, nameVars(vars), finalChoices[0].label);
  if (!free) rooted = true;
  who?.setMode?.(mode || 'talk');
  engineRef.pushActivity(`${who?.name || 'Someone'}: ${plain(pages.map((p) => p.text).join(' '))}`);
  try {
    for (let i = 0; i < pages.length; i += 1) {
      const last = i === pages.length - 1;
      const opts = last ? finalChoices : [{ label: pages[i].button, value: 'next' }];
      const value = await new Promise((resolve) => {
        ui.bubbleFor = who;
        ui.bubble.innerHTML = `${who?.name ? `<span class="nx-who">${who.name}</span>` : ''}<div>${pages[i].text}</div>`;
        let field = null;
        if (last && input) {
          field = el('input', { type: 'text', maxlength: input.max || 19, placeholder: input.placeholder || '', 'aria-label': input.placeholder || 'Name' });
          field.value = input.value || '';
          ui.bubble.appendChild(field);
        }
        const row = el('div', { class: 'nx-btns' });
        opts.forEach((opt, k) => {
          const b = el('button', { type: 'button', class: k ? 'alt' : '', 'data-nx-choice': opt.value });
          b.textContent = opt.label;
          b.addEventListener('click', () => resolve(field ? { value: opt.value, text: field.value } : opt.value), { once: true });
          row.appendChild(b);
        });
        ui.bubble.appendChild(row);
        ui.bubble.hidden = false;
        ui.resolve = resolve;
        positionBubbles();
        engineRef.setData('newxpTalk', plain(pages[i].text).slice(0, 80));
        if (field) setTimeout(() => field.focus(), 30);
        if (auto) setTimeout(() => resolve(field ? { value: opt0(opts), text: 'Tester' } : opt0(opts)), 260);
        // `gone()`: the speaker left the street (the home rock, homeRockTalk): the talk ends as TALK_GONE.
        if (gone) watch = setInterval(() => { if (gone()) resolve(TALK_GONE); }, 150);
      });
      clearInterval(watch);
      alive(t);
      if (value === TALK_GONE || last) return value;
    }
  } finally {
    clearInterval(watch);
    if (ui) {
      ui.bubble.hidden = true;
      ui.resolve = null;
    }
    who?.setMode?.(null);
    if (!free) rooted = false;
    engineRef?.setData('newxpTalk', '');
  }
  return 'ok';
}

/** talk's answer when its speaker left mid-talk (its `gone` option). */
const TALK_GONE = Symbol('newxp talk gone');

const opt0 = (opts) => {
  const want = engineRef?.param('newxpchoice');
  return (want && opts.find((o) => o.value === want)?.value) || opts[0].value;
};

/** sendBubble: a short line with no buttons. */
function say(who, text, ms = 3000, { log = true } = {}) {
  ensureUi();
  ui.sayFor = who;
  ui.say.innerHTML = text;
  ui.say.hidden = false;
  ui.sayUntil = Date.now() + ms;
  positionBubbles();
  if (log) engineRef?.pushActivity(`${who?.name || 'Someone'}: ${plain(text)}`);
}

/** announce_vog_fade: big words over the scene; '//' pages; click or wait. */
async function vog(t, text, { holdMs = null } = {}) {
  ensureUi();
  for (const page of vogPages(text)) {
    alive(t);
    ui.vog.innerHTML = `<div class="nx-vog-body">${page}<small>${touchWords('Click anywhere…')}</small></div>`;
    ui.vog.hidden = false;
    engineRef.setData('newxpVog', plain(page).slice(0, 80));
    const ms = holdMs ?? Math.max(2600, page.length * 70);
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        ui.vog.removeEventListener('click', done);
        resolve();
      };
      const timer = setTimeout(done, auto ? 250 : ms);
      ui.vog.addEventListener('click', done);
      ui.vogDone = done;
    });
    ui.vog.hidden = true;
  }
  engineRef.setData('newxpVog', '');
  alive(t);
}

/** A locking overlay with a title, body and one button (newxp_img*_overlay, first_*_overlay). */
async function overlay(t, { title = '', body = '', button = 'OK' } = {}) {
  ensureUi();
  alive(t);
  rooted = true;
  ui.vog.innerHTML = `<div class="nx-vog-body">${title}${body ? `<p>${body}</p>` : ''}<br><button type="button" data-nx-overlay>${button}</button></div>`;
  ui.vog.hidden = false;
  engineRef.setData('newxpOverlay', plain(title).slice(0, 60));
  engineRef.playSound('IMAGINATION_OPEN', { volume: 0.5 });
  await new Promise((resolve) => {
    const b = ui.vog.querySelector('button');
    b.addEventListener('click', () => resolve(), { once: true });
    setTimeout(() => b.focus?.(), 30);
    if (auto) setTimeout(() => resolve(), 260);
  });
  ui.vog.hidden = true;
  rooted = false;
  engineRef.setData('newxpOverlay', '');
  alive(t);
}

/** The strip at the bottom. It never shows with an arrow (pointAt): one thing to read. */
function instruction(keysText) {
  arrows?.hide();
  showStrip(keysText);
}

function showStrip(keysText) {
  ensureUi();
  // A phone reads the touch controls' words (js/newxp.js TOUCH_LINES).
  const text = instructionFor(keysText, { touch: hasTouchControls() });
  ui.instr.innerHTML = text.replace(/(Arrow Keys|Space Bar|Up\/Down Keys|Enter|the Stick|Jump|Tap|Click|\bAct\b)/g, '<b>$1</b>');
  ui.instr.hidden = false;
  ui.instrSince = Date.now();
  engineRef?.setData('newxpInstruction', text);
}

function clearInstruction() {
  arrows?.hide();
  if (!ui) return;
  ui.instr.hidden = true;
  engineRef?.setData('newxpInstruction', '');
}

/** What an arrow's words keep off: the HUD, the tutorial's own bubbles and pill, the thumb controls, the Imagination menu's tiles, notices and you. */
const ARROW_AVOID = '#newxp-pill, #newxp-bubble, #newxp-say, #street-nameplate, #hud-stats, .top-actions, #street-minimap, #pack-bar, #pack-popover, .social-rail, .hub-tile, .hub-pill, [data-hub-cloud], .notify-notices:not(.is-waiting) .notify-card, #touch-controls .touch-stick, #touch-controls button';
let arrows = null;

/**
 * ui_callout (I1051): Tiny Speck's words and a curved arrow beside one thing on the screen
 * (js/newxp-callout.js CALLOUTS), in place of the strip: that shows `text` only when there is
 * nothing to point at. `ms` 0 stays until clearInstruction.
 */
function pointAt(section, { item = '', text = '', ms = 0, keep = true } = {}) {
  if (typeof document === 'undefined') return;
  clearInstruction();
  ensureUi();
  arrows ||= createCallouts({
    strip: (words) => {
      if (words) showStrip(words);
      else if (ui) ui.instr.hidden = true;
    },
    avoid: () => {
      const seen = [...document.querySelectorAll(ARROW_AVOID)].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      const you = avatarBox();
      if (you) seen.push(you);
      // Classic's pale header above the street: white words belong on the street itself.
      const street = canvasRect();
      if (street.top > 0) seen.push({ left: 0, top: 0, right: window.innerWidth, bottom: street.top });
      return seen;
    },
    changed: (where) => engineRef?.setData('newxpCallout', where),
  });
  engineRef?.setData('newxpInstruction', text);
  arrows.show(section, { item, text, ms, keep, touch: hasTouchControls() });
}

function cardLayers(config = {}) {
  return ['bg', 'pattern', 'suit', 'art', 'icon']
    .filter((f) => config[f])
    .map((f) => `<img src="${CARD_ART}${f}_${config[f]}.svg" alt="">`)
    .join('');
}

/**
 * The imagination menu the tutorial opens (showImaginationMenu): a hand of
 * three cards where only the earned one is affordable. Pick it, Get
 * Upgrade, then the "Got it!" card (upgrade_granted / upgrade_confirmed).
 */
async function upgradeHand(t, key) {
  ensureUi();
  const hand = UPGRADE_HANDS[key];
  const buy = hand.buy;
  rooted = true;
  const imgOf = (id) => IMAGINATION_UPGRADES[id] || {};
  const html = hand.cards.map((id) => {
    const u = imgOf(id);
    const cost = NEWXP_UPGRADES[id]?.cost ?? u.cost ?? 0;
    return `<button type="button" class="nx-up${id === buy ? '' : ' dim'}" data-nx-upgrade="${id}" ${id === buy ? '' : 'disabled'}>
      ${cardLayers(u.config)}<span class="nx-up-cost">${cost}i</span><span class="nx-up-name">${u.name || id}</span></button>`;
  }).join('');
  ui.card.innerHTML = `<h2>Upgrade</h2><div class="nx-hand">${html}</div><div>${LINES.upgradeHelp}</div>`;
  ui.card.hidden = false;
  engineRef.setData('newxpCard', `upgrade:${key}`);
  await new Promise((resolve) => {
    const b = ui.card.querySelector(`[data-nx-upgrade="${buy}"]`);
    b.addEventListener('click', () => resolve(), { once: true });
    if (auto) setTimeout(() => resolve(), 260);
  });
  alive(t);
  return gotCard(t, buy);
}

/** upgrade_granted / upgrade_confirmed: spend the iMG, then the "Got it!" card. */
async function gotCard(t, buy) {
  const imgOf = (id) => IMAGINATION_UPGRADES[id] || {};
  const u = imgOf(buy);
  const cost = NEWXP_UPGRADES[buy]?.cost ?? u.cost ?? 0;
  ui.card.innerHTML = `<div class="nx-got"><h3>Got it! ${u.name || buy}</h3><p>${u.desc || ''}</p><button type="button" data-nx-got>OK</button></div>`;
  engineRef.playSound('IMAGINATION_PURCHASE', { volume: 0.5 });
  // Spend the iMG the quoins gave; the walk/jump physics apply in the training levels.
  const pc = engineRef.pc;
  pc.imagination = Math.max(0, (Number(pc.imagination) || 0) - cost);
  if (!save.upgrades.includes(buy)) save.upgrades.push(buy);
  // The card is owned from now on (a no-op for a card the save already owns).
  engineRef.query?.('grantTutorialUpgrade', buy, engineRef);
  engineRef.updateHud();
  engineRef.save();
  engineRef.setData('newxpUpgrades', save.upgrades.join(','));
  await new Promise((resolve) => {
    ui.card.querySelector('button').addEventListener('click', () => resolve(), { once: true });
    if (auto) setTimeout(() => resolve(), 260);
  });
  ui.card.hidden = true;
  rooted = false;
  engineRef.setData('newxpCard', '');
  alive(t);
  return buy;
}

/**
 * The island quoins' menu (open_img_menu section 'upgrades', hide_close):
 * the dealt hand, every affordable card buyable, no way to close it.
 */
async function islandUpgradeHand(t, cards) {
  ensureUi();
  rooted = true;
  const pc = engineRef.pc;
  const have = Number(pc.imagination) || 0;
  const imgOf = (id) => IMAGINATION_UPGRADES[id] || {};
  const html = cards.map((id) => {
    const u = imgOf(id);
    const cost = NEWXP_UPGRADES[id].cost;
    const ok = cost <= have;
    return `<button type="button" class="nx-up${ok ? '' : ' dim'}" data-nx-upgrade="${id}" ${ok ? '' : 'disabled'}>
      ${cardLayers(u.config)}<span class="nx-up-cost">${cost}i</span><span class="nx-up-name">${u.name || NEWXP_UPGRADES[id].name}</span></button>`;
  }).join('');
  ui.card.innerHTML = `<h2>Upgrade</h2><div class="nx-hand">${html}</div><div>${LINES.upgradeHelp}</div>`;
  ui.card.hidden = false;
  engineRef.playSound('IMAGINATION_OPEN', { volume: 0.5 });
  engineRef.setData('newxpCard', `island:${cards.join('+')}`);
  const affordable = cards.filter((id) => NEWXP_UPGRADES[id].cost <= have);
  const pick = await new Promise((resolve) => {
    ui.card.querySelectorAll('[data-nx-upgrade]:not([disabled])').forEach((b) => b.addEventListener('click', () => resolve(b.dataset.nxUpgrade), { once: true }));
    if (auto) {
      const want = engineRef.param('newxpcard');
      setTimeout(() => resolve(affordable.includes(want) ? want : affordable[0]), 260);
    }
  });
  alive(t);
  return gotCard(t, pick);
}

/** magic_rock.js showSkillChooser (1174-1272): three first skills, Tiny Speck's pictures (G393), which carry their names. */
async function skillChooser(t) {
  ensureUi();
  rooted = true;
  const html = FIRST_SKILLS.map((s) => {
    const url = skillPictureUrl(s);
    return `<button type="button" class="nx-skill" data-nx-skill="${s.id}" aria-label="${s.name}"><img srcset="${url} 2x" alt=""></button>`;
  }).join('');
  ui.card.innerHTML = `<h2>Choose a skill</h2><div class="nx-hand nx-skills">${html}</div><div>The Magic Rock can give you one skill instantly.</div>`;
  ui.card.hidden = false;
  engineRef.setData('newxpCard', 'skills');
  const pick = await new Promise((resolve) => {
    ui.card.querySelectorAll('[data-nx-skill]').forEach((b) => b.addEventListener('click', () => resolve(b.dataset.nxSkill), { once: true }));
    if (auto) setTimeout(() => resolve(firstSkill(engineRef.param('newxpskill'))?.id || 'animalkinship_1'), 260);
  });
  ui.card.hidden = true;
  rooted = false;
  engineRef.setData('newxpCard', '');
  alive(t);
  return firstSkill(pick);
}

async function fadeOut() {
  ensureUi();
  if (!ui) return;
  positionBubbles();
  ui.fade.style.opacity = '1';
  await new Promise((r) => setTimeout(r, 380));
}

function fadeIn() {
  if (ui) ui.fade.style.opacity = '0';
}

/* ------------------------------------------------------------------ */
/* HUD visibility (hideUIOnLoad)                                         */
/* ------------------------------------------------------------------ */

/** What the stage hides (hud, islandHud): the one answer the keys, buttons and Menu rows ask (#925). */
let hudHidden = {};

/**
 * Austin 2026-12-03 (Glitch's way): on the new home street and the practice street the bar shows only the
 * pack, energy and mood; the rest of the bar, the street's name, the home's Cultivate and Change Style, the
 * pack's search and every window they open wait for Gentle
 * Island (newxp_house_exterior.js hideUIOnLoad 36-41, skill_quest.js and skillquest_*_v2.js 47-57: all but
 * pack, energy, mood and the furniture bag; imagination and skill learning only after the intro).
 */
export const HOME_PRACTICE_HUD = Object.freeze({ meta: true, actions: true, location: true, home: true });

function hud(parts = {}) {
  hudHidden = { ...parts, map: hudHidden.map, search: hudHidden.search };
  engineRef?.refreshWindowLocks?.();
  if (typeof document === 'undefined') return;
  const b = document.body.classList;
  b.toggle('nx-hide-meta', Boolean(parts.meta));
  b.toggle('nx-hide-energy', Boolean(parts.energy));
  b.toggle('nx-hide-mood', Boolean(parts.mood));
  b.toggle('nx-hide-pack', Boolean(parts.pack));
  b.toggle('nx-hide-actions', Boolean(parts.actions));
  b.toggle('nx-hide-location', Boolean(parts.location));
  b.toggle('nx-hide-home', Boolean(parts.home));
  // Nobody else is in the clouds or the training rooms, so Local chat waits for the home street.
  b.toggle('nx-hide-chat', Boolean(parts.chat));
}

function showPill(on) {
  ensureUi();
  if (!ui) return;
  ui.pill.hidden = !on;
  // Multiplayer: no way out of the tutorial (players/player.js onCreate 1238-1239; Austin 2026-10-26).
  const skip = ui.pill.querySelector('[data-nx-skip]');
  // Back to Gentle Island can always be left (js/newxp-replay.js), online too.
  if (skip) {
    skip.hidden = engineRef?.mode === 'multiplayer' && !save.replay;
    skip.textContent = save.replay ? REPLAY_TEXT.leave : 'Skip tutorial';
  }
  const label = ui.pill.querySelector('[data-nx-label]');
  if (label) label.textContent = `Tutorial · ${({ clouds: 'Welcome', training1: 'Training', training2: 'Training', house: 'Home Street', skill: 'Practice', island: 'Gentle Island' })[save.stage] || ''}`;
}

/* ------------------------------------------------------------------ */
/* Pixi views                                                           */
/* ------------------------------------------------------------------ */

const SHEETS = {
  flamingo: {
    name: 'Welcoming Flamingo', scale: 0.85, anchor: [0.5, 0.97], headY: 210,
    modes: { idle: ['flamingo_idle', 1, 1, 1], talk: ['flamingo_talk_tall', 13, 7, 89], short: ['flamingo_talk_short', 13, 7, 89], fly: ['flamingo_flying', 3, 4, 12], hover: ['flamingo_hover', 3, 4, 12] },
  },
  dustbunny: {
    name: 'Dustbunny', scale: 1.15, anchor: [0.5, 0.96], headY: 70,
    modes: { idle: ['dustbunny_idle', 9, 20, 172], talk: ['dustbunny_talk', 9, 6, 50], walk: ['dustbunny_walk', 8, 1, 8], walkRight: ['dustbunny_walk_right', 9, 1, 9] },
  },
  rock: {
    name: 'Magic Rock', scale: 1, anchor: [0.5, 0.95], headY: 80,
    modes: { idle: ['rock_read', 9, 2, 18], talk: ['rock_talk', 13, 7, 90], appear: ['rock_appear', 10, 2, 19] }, // G276: talk cell 90 and appear cell 19 are blank
  },
};

const sheetCache = new Map();
function isLiteMemory(engine) {
  return engine?.canvas?.dataset?.liteMemory === '1'
    || (typeof document !== 'undefined' && document.documentElement?.dataset?.liteMemory === '1');
}
function framesFor(PIXI, file, cols, rows, count) {
  const key = `${file}`;
  if (!sheetCache.has(key)) sheetCache.set(key, kit.sheetFrames(PIXI, `${ART}${file}.webp`, cols, rows, count));
  return sheetCache.get(key);
}
/** Release cached NewXP sprite sheets from GPU and decoded image memory (keeps older iPads under iOS RAM caps). */
function releaseNewxpSheets() {
  for (const [file, sheet] of [...sheetCache]) {
    try {
      for (const f of sheet?.frames || []) if (f && !f.destroyed) f.destroy?.(false);
    } catch { /* already destroyed */ }
    try { sheet?.base?.unload?.(); } catch { /* not uploaded */ }
    try { forgetTexture(`${ART}${file}.webp`); } catch { /* already forgotten */ }
  }
  sheetCache.clear();
}

function makeNpc(engine, kind, x, y, extra = {}) {
  const { PIXI } = engine;
  const def = SHEETS[kind];
  const box = new PIXI.Container();
  box.x = x;
  box.y = y;
  box.zIndex = 25;
  const anim = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  anim.anchor.set(def.anchor[0], def.anchor[1]);
  anim.scale.set(def.scale);
  anim.animationSpeed = 0.4;
  box.addChild(anim);
  engine.entityLayer.addChild(box);
  const npc = {
    kind,
    name: def.name,
    sprite: box,
    anim,
    get x() { return box.x; },
    set x(v) { box.x = v; },
    get y() { return box.y; },
    set y(v) { box.y = v; },
    mode: '',
    base: extra.base || 'idle',
    dest: null,
    head() {
      if (box.destroyed) return null;
      return { x: box.x, y: box.y - def.headY * def.scale - (npc.mode === 'hover' || npc.mode === 'fly' ? 20 : 0) };
    },
    setMode(mode) {
      let want = mode && def.modes[mode] ? mode : mode === 'talk' && kind === 'flamingo' ? 'talk' : npc.base;
      // Lite memory (older iPads/phones): reuse flamingo_talk_tall instead of decoding a second 25 MB talk sheet.
      if (kind === 'flamingo' && want === 'short' && isLiteMemory(engine)) want = 'talk';
      if (npc.mode === want) return;
      npc.mode = want;
      const [file, c, r, n] = def.modes[want];
      const sheet = framesFor(PIXI, file, c, r, n);
      const apply = () => {
        if (!sheet.frames.length || anim.destroyed) return;
        anim.textures = sheet.frames;
        anim.loop = want !== 'appear';
        anim.play();
      };
      if (sheet.ready()) apply();
      else onLoaded(sheet.base, () => setTimeout(apply, 0));
    },
    face(dir) {
      anim.scale.x = Math.abs(anim.scale.x) * (dir < 0 ? -1 : 1);
    },
    /** Walk/fly to a point at px/s; resolves on arrival. */
    moveTo(tx, ty = box.y, speed = 300, moveMode = null) {
      return new Promise((resolve) => {
        npc.dest = { x: tx, y: ty, speed, resolve, moveMode };
        if (moveMode) npc.setMode(moveMode);
      });
    },
  };
  npc.setMode(npc.base);
  if (extra.register) {
    npc.target = engine.register({ classId: extra.classId || `newxp_${kind}`, featureId: NEWXP_FEATURE_ID, label: def.name, subtitle: extra.subtitle || '', sprite: box, npc });
  }
  return npc;
}

function stepNpcs(dtMs) {
  if (!run) return;
  for (const npc of run.npcs) {
    const d = npc.dest;
    if (!d || npc.sprite.destroyed) continue;
    const dx = d.x - npc.x;
    const dy = d.y - npc.y;
    const dist = Math.hypot(dx, dy);
    const step = (d.speed * dtMs) / 1000;
    if (dist <= step || auto) {
      npc.x = d.x;
      npc.y = d.y;
      npc.dest = null;
      if (d.moveMode) npc.setMode(null);
      d.resolve();
    } else {
      npc.x += (dx / dist) * step;
      npc.y += (dy / dist) * step;
      if (Math.abs(dx) > 2) npc.face(dx);
    }
  }
}

let quoinFrames = null;
function quoinTexture(PIXI, type = 'xp') {
  if (!quoinFrames) {
    const base = sourceFromUrl(QUOIN_SHEET.url);
    quoinFrames = {};
    for (const def of Object.values(QUOIN_TYPES)) {
      quoinFrames[def.id] = frameTexture(base, new PIXI.Rectangle(0, def.row * QUOIN_SHEET.frameHeight, QUOIN_SHEET.frameWidth, QUOIN_SHEET.frameHeight));
    }
  }
  return quoinFrames[type] || quoinFrames.xp;
}

/**
 * deleteWithPoof (items/item.js 490-508): itemstack_overlay proto_puff at
 * the stack's display top plus delta_x / delta_y (2 s, its last frame
 * held), PROTO_PUFF, and the stack is gone (G285).
 */
function deleteWithPoof(engine, spr, dx = 0, dy = 0, { holdMs = null, x = spr?.x, top = null } = {}) {
  if (!spr || spr.destroyed) return null;
  const at = itemstackOverlayPoint(x, top ?? displayTopOf(spr), { dx, dy });
  engine.playSound('PROTO_PUFF', { volume: 0.5 });
  return playSheetOverlay(engine.PIXI, 'proto_puff', { layer: engine.fxLayer || engine.entityLayer, at: () => at, durationMs: 2000, loop: false, zIndex: 70, holdMs });
}

/** items/item.js 509 deleteWithPoof: apiSetTimer('apiDelete', 200), the stack goes 200 ms after the puff. */
const POOF_DELETE_MS = 200;

/**
 * G303: npc_sloth.swf (glitch-items/inhabitants/sloth) against the remake's
 * sloth.png. The client stands an itemstack_overlay on the stack's x plus
 * delta_x and its display top plus delta_y (InLocationAnnouncementOverlay.as
 * 84-101; the top is getYAboveDisplay, the drawn rect's top,
 * LocationItemstackView.as 633-654), the movie's stage bottom centre on the
 * stack's x,y (LocationItemstackView.as 853-854). The SWF's stage is
 * 260 x 240 with sloth_mc at (130, 114); hanging (sloth_mc frames 141-428:
 * the end of drop, hangIdle, talk) its drawn rect runs from 221 px above the
 * stack's y (the canopy shape over the branch) to 10 px above it, and the
 * sloth itself spans 11-117 px to one side of x and 10-134 px up. slothCreate
 * sets dir 'left' (newxp_training1.js 665-667), so it hangs 11-117 px left of
 * x, its middle 64 px left. deleteWithPoof(-50, 250) thus stands the puff
 * (proto_puff, 175 px above its point and 13 below) 39 px under the sloth's
 * feet and 14 px behind its middle: the puff covers it. The remake's
 * sloth.png is a tighter cut with no canopy shape, so its display top would
 * put the puff about 250 px down; these numbers measure from the drawn
 * sloth instead.
 */
export const SLOTH_POOF_ART = Object.freeze({
  /** The SWF's drawn top above the sloth's feet: 221 - 10. */
  topAboveFeet: 211,
  /** The stack's x from the sloth's middle, on its back side. */
  regFromMiddle: 64,
});

/**
 * Where slothRemove's deleteWithPoof(-50, 250) lands for a sloth drawn in
 * `bounds` ({ left, right, bottom } world px) facing `facing` (1 right, -1
 * left): { x, top } to hand deleteWithPoof as the stack's x and display top,
 * with delta_x mirrored to the sloth's facing (the source's dx is for one
 * facing left). Returns { x, top, dx }.
 */
export function slothPoofBase(bounds, facing = 1, dx = -50) {
  const middle = (bounds.left + bounds.right) / 2;
  const back = facing >= 0 ? -1 : 1;
  return {
    x: middle + back * SLOTH_POOF_ART.regFromMiddle,
    top: bounds.bottom - SLOTH_POOF_ART.topAboveFeet,
    dx: facing >= 0 ? -dx : dx,
  };
}

/**
 * QA: &newxphold=sloth stops the autoplay at the sloth's poof in training1 and
 * freezes the puff &newxpholdms=<ms> into its 2 s run (default 400) for a
 * screenshot (G298; canvas newxpAutoplay hold:sloth, newxpSlothPoof x,y).
 */
function slothHoldMs() {
  if (holdAt !== 'sloth') return null;
  const raw = engineRef?.param('newxpholdms');
  const ms = raw == null || raw === '' ? NaN : Number(raw);
  return Number.isFinite(ms) && ms >= 0 ? ms : 400;
}

/**
 * createItemStackWithPoof (locations/location.js 2054-2070) for a quoin:
 * poof_in with the given overlay (newxp_training1.js 444 passes
 * smoke_puff_overlay, the same FLA as smoke_puff), PROTO_PUFF, and the quoin
 * fading in (js/overlay-art.js playPoofIn, poofInAlpha).
 */
function poofInQuoin(engine, q, key = 'smoke_puff') {
  const h = q.spr.height || 0;
  q.poofAt = Date.now();
  q.spr.alpha = 0;
  engine.playSound('PROTO_PUFF', { volume: 0.5 });
  playPoofIn(engine.PIXI, { layer: engine.fxLayer || engine.entityLayer, x: q.x, bottom: q.y + h / 2, itemH: h, key });
}

/** An iMG quoin with a location_event_id; `onTake` runs once when touched. */
function addQuoin(engine, id, x, y, onTake, { type = 'xp', reach = 78, amount = null } = {}) {
  const spr = new engine.PIXI.Sprite(quoinTexture(engine.PIXI, type));
  spr.anchor.set(0.5, 0.5);
  spr.scale.set(0.6);
  spr.x = x;
  spr.y = y;
  spr.zIndex = 30;
  engine.entityLayer.addChild(spr);
  const q = { id, x, y, spr, taken: false, onTake, type, reach, amount };
  run.quoins.push(q);
  return q;
}

function stepQuoins(engine) {
  const p = P();
  if (!run || !p) return;
  const t = Date.now() / 300;
  for (const q of run.quoins) {
    if (q.taken || q.spr.destroyed) continue;
    q.spr.y = q.y + Math.sin(t + q.x) * 3;
    if (q.poofAt) q.spr.alpha = poofInAlpha(Date.now() - q.poofAt);
    if (Math.abs(q.x - p.x) < 34 && q.y > p.y - (q.reach || 78) && q.y < p.y + 12) takeQuoin(engine, q);
  }
}

function takeQuoin(engine, q) {
  if (q.taken) return;
  q.taken = true;
  q.spr.visible = false;
  const pc = engine.pc;
  // items/quoin.js 184, 209: stats_add_xp(amount, false) takes the mood bonus.
  const n = grantMoodXp(pc, q.amount ?? QUOIN_BENEFITS[q.id] ?? 1);
  engine.floatText(q.x, q.y - 14, q.type === 'qurazy' ? `Qurazy! +${n} iMG` : `+${n} iMG`, '#ffffff');
  engine.playSound(soundForQuoin(q.type || 'xp'), { volume: q.type === 'qurazy' ? 0.82 : 0.5, rate: q.type === 'qurazy' ? 1.2 : 1 });
  engine.updateHud();
  engine.setData('newxpLast', `quoin:${q.id}`);
  q.onTake?.(q);
}

/** A world item stack (createItemStack) the player picks up with Enter/click. */
function addPickup(engine, id, classTsid, count, x, y, onPick) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  const spr = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${classTsid}.webp`));
  standOnFeet(spr);
  spr.scale.set(0.8);
  box.addChild(spr);
  box.x = x;
  box.y = y;
  box.zIndex = 28;
  engine.entityLayer.addChild(box);
  const label = engine.inv && ITEM_LABEL(classTsid);
  const target = engine.register({ classId: 'newxp_item', featureId: NEWXP_FEATURE_ID, label: count > 1 ? `${label} ×${count}` : label, sprite: box, nxPickup: id });
  const row = { id, classTsid, count, target, sprite: box, picked: false, onPick };
  run.pickups.push(row);
  return row;
}

function ITEM_LABEL(classTsid) {
  return itemName(classTsid);
}

function pickUp(engine, row) {
  if (!row || row.picked) return;
  const want = { cls: row.classTsid, count: row.count };
  if (packPickupRefused(engine, want)) return;
  // takeable_pickup 84-93: a part that fits is taken, the rest stays down.
  const n = Math.min(row.count, packPickupRoom(engine, want));
  if (n < row.count) {
    row.count -= n;
    addItem(engine.inv, row.classTsid, n);
    row.target.label = row.count > 1 ? `${ITEM_LABEL(row.classTsid)} ×${row.count}` : ITEM_LABEL(row.classTsid);
    engine.refreshPack();
    engine.playSound('ITEM_PICKUP', { volume: 0.5 });
    engine.pushActivity(`You picked up ${countWords(n, itemName(row.classTsid), itemName(row.classTsid, 2))}.`);
    engine.setData('newxpLast', `pickup:${row.id}:${n}`);
    return;
  }
  row.picked = true;
  addItem(engine.inv, row.classTsid, row.count);
  engine.unregister(row.target);
  engine.refreshPack();
  engine.playSound('ITEM_PICKUP', { volume: 0.5 });
  engine.pushActivity(`You picked up ${countWords(row.count, itemName(row.classTsid), itemName(row.classTsid, 2))}.`);
  engine.setData('newxpLast', `pickup:${row.id}`);
  row.onPick?.(row);
}

function registerFixture(engine, sprite, classId, label, extra = {}) {
  engine.entityLayer.addChild(sprite);
  return engine.register({ classId, featureId: NEWXP_FEATURE_ID, label, sprite, ...extra });
}

/* ------------------------------------------------------------------ */
/* Scene building                                                       */
/* ------------------------------------------------------------------ */

function newRun(stage, layout = null) {
  return { stage, layout, npcs: [], quoins: [], pickups: [], fixtures: [], data: {}, step: '', views: {} };
}

/** Stage sizes of the newxpblack floating platforms (newxp_cloud.swf, CC0). */
const PLATFORM_ART_SIZE = Object.freeze({ small: [188, 65], green_small: [190, 71], medium: [397, 105] });
/** Where a floating platform's walking line sits under its art's top (the middle of its top face). */
export const PLATFORM_ART_TOP = 0.14;

/**
 * A layout platform drawn as its Tiny Speck floating platform (`art`): 12% wider than the walking
 * line, as tall as that scale allows up to 1.5x, the walking line across the middle of its top face.
 */
export function platformArtFit(p) {
  const size = p.art?.includes('_medium_') ? PLATFORM_ART_SIZE.medium : p.art?.includes('green_small') ? PLATFORM_ART_SIZE.green_small : PLATFORM_ART_SIZE.small;
  const sx = ((p.x2 - p.x1) * 1.12) / size[0];
  const sy = Math.min(sx, 1.5);
  return { x: (p.x1 + p.x2) / 2, y: p.y1 - size[1] * PLATFORM_ART_TOP * sy, sx, sy };
}

function drawPlatforms(PIXI, root, platforms) {
  const layer = new PIXI.Container();
  for (const p of platforms) {
    if (!p.art || p.tree) continue;
    const f = platformArtFit(p);
    layer.addChild(stageDeco(PIXI, p.art, f.x, f.y, { ay: 0, sx: f.sx, sy: f.sy }));
  }
  root.addChild(layer);
  return layer;
}

/**
 * The training rooms' black space and its star field: Tiny Speck's groundstars rows
 * (newxp_cloud.swf groundstars_*_newxpblack), far rows above the walking line, nearer and
 * bigger ones under it, as the recording's floor reads (K2q5GXruLvE 1:28-5:20).
 */
const STAR_ROWS = Object.freeze([
  ['groundstars_bg2_01a_newxpblack', -34], ['groundstars_bg1_01a_newxpblack', -22], ['groundstars_middleback_01a_newxpblack', -8],
  ['groundstars_row_6a_newxpblack', 4], ['groundstars_middle_01a_newxpblack', 16], ['groundstars_row_4a_newxpblack', 34],
  ['groundstars_row_3a_newxpblack', 52], ['groundstars_row_2a_newxpblack', 72], ['groundstars_middleplus_01a_newxpblack', 96],
  ['groundstars_row_1a_newxpblack', 124],
]);
function starVoid(PIXI, root, width, height, floorY) {
  const bg = new PIXI.Graphics();
  bg.rect(-700, -500, width + 1400, height + 1000).fill(0x000000);
  root.addChild(bg);
  STAR_ROWS.forEach(([name, dy], row) => {
    for (let x = -400 + (row % 3) * 230, i = 0; x < width + 400; x += 860, i++) {
      root.addChild(stageDeco(PIXI, name, x, floorY + dy, { sx: i % 2 ? -1 : 1, sy: 1 }));
    }
  });
}

/** #925: how far under the tube's line Teleporter_Base's bottom edge is drawn (its foot then meets the island's front lip). */
export const TELEPORTER_DROP = 32;

/** A dark wall (newxpblack_wallcover_middle_01a) standing for a barrier until it opens. */
function wallArt(PIXI, b) {
  return stageDeco(PIXI, 'newxpblack_wallcover_middle_01a', b.x, b.y + b.h, { ay: 1, sx: 1, sy: b.h / 1000 });
}

function enterNewxpScene(engine, stage, layout, background, label) {
  engine.enterScene({
    tsid: SCENE_TSIDS[stage],
    label,
    hubName: 'Tutorial', // remake label (G310: no source names the newxp levels' region)
    width: layout.width,
    height: layout.height,
    background,
    platforms: layout.platforms.map((p) => ({ ...p })),
    walls: (layout.ladders || []).map((l) => ({ x: l.x, yTop: l.yTop, yBot: l.yBot })),
    spawn: layout.spawn,
  });
  if (engine.street) engine.street.barriers = (layout.barriers || []).map((b) => ({ ...b }));
}

function openWall(engine, id) {
  const w = (engine.street?.barriers || []).find((b) => b.id === id);
  if (w) w.pc_perm = 0;
  engine.setData('newxpLast', `wall:${id}`);
}

function addPlatforms(engine, list) {
  const plats = engine.platforms;
  for (const p of list) if (!plats.some((q) => q.id === p.id)) plats.push({ ...p });
}

/* ------------------------------------------------------------------ */
/* Stage: clouds (newxp_intro)                                          */
/* ------------------------------------------------------------------ */

/** A deco at its stage size (decos ship at 2x, js/deco-hires.js): centre-anchored unless told. */
function stageDeco(PIXI, name, x, y, { ax = 0.5, ay = 0.5, scale = 1, sx = null, sy = null, rot = 0, alpha = 1, flipY = false } = {}) {
  const spr = kit.deco(PIXI, name, x, y, { ax, ay, scale: 0.5 * scale });
  if (sx != null) spr.scale.x = 0.5 * sx;
  if (sy != null) spr.scale.y = 0.5 * sy;
  if (flipY) spr.scale.y *= -1;
  if (rot) spr.rotation = (rot * Math.PI) / 180;
  spr.alpha = alpha;
  return spr;
}

/** How long you stand still on a style tube's ring before it asks to pick that style (ms). */
export const STYLE_RING_DWELL_MS = 1000;
/** Slower than this counts as standing still on the ring (px per ms). */
export const STYLE_RING_STILL_VX = 0.05;
/** PURE: the hint as you step onto a tube's ring ("Pick Uralia Style" -> its tip). */
export function styleRingHint(label) {
  const name = String(label || '').replace(/^Pick\s+/i, '');
  return `Stand still here to pick ${name}, or keep walking to see the others.`;
}
/** #554: the question a ring asks once you stand still on it, and its two answers. */
export const STYLE_RING_ASK = Object.freeze({ yes: 'Yes', no: 'Keep looking' });
/** PURE: "Pick Uralia Style" -> "Pick Uralia Style?" (the tube's own verb, asked). */
export function styleRingQuestion(label) {
  const name = String(label || '').replace(/^Pick\s+/i, '');
  return `Pick ${name}?`;
}

/**
 * PURE (#554, Austin 2026-11-19): one look at the rings. `style` is the ring under your feet ('' on
 * none), `still` whether you stand still on it. Returns the next ring state and what to do:
 * `hint` (just stepped on: say how to pick), `ask` (stood still for STYLE_RING_DWELL_MS: ask
 * "Pick <style>?"), `close` (walked off while it asked: keep looking). A ring asks once per visit:
 * Keep looking leaves it quiet until you step off and back on. It never picks by itself; Yes does.
 */
export function styleRingStep(ring, { style = '', still = false, now = 0 } = {}) {
  const asking = Boolean(ring?.asking);
  if (!style) return { ring: null, close: asking };
  if (ring?.style !== style) return { ring: { style, since: now, asked: false, asking: false }, hint: true, close: asking };
  const next = { ...ring };
  if (!still && !next.asked) next.since = now;
  if (!next.asked && now - next.since >= STYLE_RING_DWELL_MS) {
    next.asked = true;
    next.asking = true;
    return { ring: next, ask: true };
  }
  return { ring: next };
}

/** Camera look while you wait at the chain: shows the arrow's bottom (world y 667) in a 408 px view. */
const CHAIN_LOOK_Y = 370;

/**
 * Lane clouds (Austin 2026-11-15): the first screen lost new players at the chain. Its only cue was
 * the white "click to pull" arrow on a pale sky, 4 s in, half the time at a third of its alpha, and a
 * phone had a thumb-wide handle to find. Now the arrow and the instruction (LINES.pullChain) come
 * 1.5 s in, or at once when the player presses or taps anything; the arrow blinks between 0.6 and 1
 * over a soft dark copy of itself so it reads on the sky; and the chain takes a tap anywhere on its
 * handle or the arrow under it.
 */
export const CHAIN_HINT_MS = 1500;
/** The chain's hit area in its frame (x, y, w, h): the handle (frame y ~440-475) and the arrow below it (world y ~500-615). */
export const CHAIN_HIT = Object.freeze([-60, 230, 120, 410]);
/** PURE: the arrow's alpha `ms` after the hint is due (0 before it): a soft blink, never faint. */
export function chainArrowAlpha(ms) {
  if (!(ms >= 0)) return 0;
  return 0.8 + 0.2 * Math.cos((ms / 900) * Math.PI * 2);
}

/**
 * newxp_chain's 58 x 505 x1 sheets (OGA extracted_newxp newxp_chain, CC0): hang loops, pull plays once.
 * Each has a 3x twin rendered from glitch-items misc/newxp_chain/newxp_chain.swf (sprite 17, labels
 * hang 1-60, pull 61-105; tools/vector-sprites/newxp-chain.json), used when the view is magnified
 * (js/sprite-hires.js): same frames, same placement, so the chain's spot, hit area and timing hold.
 */
const CHAIN_ART = Object.freeze({
  hang: { url: `${ART}chain_hang.webp`, cols: 15, rows: 4, count: 60 },
  pull: { url: `${ART}chain_pull.webp`, cols: 16, rows: 3, count: 45 },
});
/**
 * G596: the handle's bolt runs into its cell's right edge (alpha up to 255 in the last column of
 * 21 hang and 35 pull frames at 1x), and smooth sampling at the next cell's left edge drew that
 * column as a faint 1 px line about 6 world px left of the handle. Every frame's first column is
 * empty (both sheets, 1x and 3x), so each frame leaves it off: the line goes, the art and its
 * place stay.
 */
export const CHAIN_INSET_LEFT = 1;

function buildClouds(engine) {
  const { PIXI } = engine;
  const L = cloudsLayout();
  const root = kit.sceneRoot(PIXI, L.width, L.height);
  const sky = root.layer(0, 0);
  sky.addChild(kit.gradient(PIXI, [[0, '#7ec4f2'], [0.6, '#cfeaf7'], [1, '#fdf3cf']], 960, 640));
  // sun_01a_newxp, the low sun of the recording's sky (K2q5GXruLvE 0:20-1:20), fixed to the view.
  sky.addChild(stageDeco(PIXI, 'sun_01a_newxp', 780, 470, { alpha: 0.85 }));
  const far = root.layer(0.35, 1);
  for (let x = -200, i = 0; x < L.width; x += 420, i++) {
    far.addChild(stageDeco(PIXI, i % 2 ? 'clouds_bg_1_01a_newxp' : 'clouds_bg_2_01a_newxp', x, 700 + (i % 3) * 420, { alpha: 0.7 }));
  }
  const world = root.layer(1, 2);
  // The chain hangs under the ceiling (items/newxp_chain.js): click it, or press Enter, to pull.
  const chain = kit.animated(PIXI, CHAIN_ART.hang.url, CHAIN_ART.hang.cols, CHAIN_ART.hang.rows, { count: CHAIN_ART.hang.count, ax: 0.5, ay: 0, speed: 0.4, insetLeft: CHAIN_INSET_LEFT });
  chain.x = L.chain.x;
  chain.y = L.chain.top;
  chain.eventMode = 'static';
  chain.cursor = 'pointer';
  chain.hitArea = new PIXI.Rectangle(...CHAIN_HIT);
  chain.on('pointertap', () => pullChain(engine));
  world.addChild(chain);
  // The pull sheet is cut now and swapped to its 3x twin before the click (it is first drawn mid-pull,
  // which would show its opening frames soft); upgradeSource does nothing on small views.
  const pull = kit.sheetFrames(PIXI, CHAIN_ART.pull.url, CHAIN_ART.pull.cols, CHAIN_ART.pull.rows, CHAIN_ART.pull.count, { insetLeft: CHAIN_INSET_LEFT });
  upgradeSource(pull.base, CHAIN_ART.pull.url, whenLoaded);
  // newxp_clicktopull_arrow: blinks under the handle while you wait (K2q5GXruLvE 0:22-0:24), over a
  // soft dark copy of itself so its white reads on the pale sky (CHAIN_HINT_MS).
  const arrow = new PIXI.Container();
  arrow.alpha = 0;
  const shade = stageDeco(PIXI, 'newxp_clicktopull_arrow', L.chain.x + 1, L.chain.top + 542, { alpha: 0.95, scale: 1.04 });
  shade.tint = 0x143857;
  shade.filters = [new PIXI.BlurFilter({ strength: 3, quality: 2 })];
  arrow.addChild(shade, stageDeco(PIXI, 'newxp_clicktopull_arrow', L.chain.x, L.chain.top + 540));
  world.addChild(arrow);
  // The stone GLITCH, unlit, with its lit copy over it (CLOUD_LETTERS).
  const letters = new PIXI.Container();
  const lit = [];
  for (const [c, dx, base, ms] of CLOUD_LETTERS) {
    letters.addChild(stageDeco(PIXI, cloudLetterDeco(c, true), L.letters.x + dx, L.letters.y + base, { ay: 1 }));
    const on = stageDeco(PIXI, cloudLetterDeco(c), L.letters.x + dx, L.letters.y + base, { ay: 1, alpha: 0 });
    letters.addChild(on);
    lit.push({ spr: on, ms });
  }
  world.addChild(letters);
  // The phrases: every word hidden until its cloud is reached (geo_deco_toggle_visibility fades).
  const phrases = [];
  for (const t of L.terraces.filter((q) => q.phrase)) {
    const words = CLOUD_WORDS[t.phrase].map(([w, dx, dy, deg, scale = 1]) => {
      const spr = stageDeco(PIXI, cloudWordDeco(w), t.at + dx, t.y + dy, { rot: deg, scale, alpha: 0 });
      world.addChild(spr);
      return spr;
    });
    phrases.push({ id: t.phrase, terrace: t, words, shownAt: 0 });
  }
  // The clouds you walk on, upper first so each lower one draws over the one above's underside.
  for (const t of L.terraces) world.addChild(cloudFloor(PIXI, t));
  // The ceiling: the newxp cloud banks upside down over a soft white band, drawn over the avatar
  // (bgLayer.frontView, game.js syncStreetFront) so you wait hidden above it.
  const front = new PIXI.Container();
  const band = new PIXI.Graphics();
  band.rect(-300, -500, 2400, 500 + L.ceilingY - 60).fill(0xf7fbff);
  band.filters = [new PIXI.BlurFilter({ strength: 18, quality: 3 })];
  front.addChild(band);
  for (let x = -200, i = 0; x < 2100; x += 380, i++) {
    front.addChild(stageDeco(PIXI, i % 2 ? 'clouds_bg_middleplus_01b_newxp' : 'clouds_bg_middleplus_01a_newxp', x, L.ceilingY - 70 + (i % 2) * 18, { flipY: true }));
  }
  root.frontView = front;
  // Scene names: the source files' header comments (newxp_intro.js 1, newxp_training1.js 3, newxp_training2.js 3).
  enterNewxpScene(engine, 'clouds', L, root, 'Cloud Level');
  run.views = { root, chain, pull, arrow, lit, phrases };
  return L;
}

/** The last cloud's right end: walking past it falls to Training Level One. */
export function cloudEdge(L) {
  return L.platforms.find((p) => p.id === 'cloud')?.x2 ?? L.dropX;
}

/**
 * Past a cloud's edge the game's ground slack (street-model.js platformYAt's
 * 4 px margin, game.js resolveGround's 8 px seam bridge) held an avatar that
 * stepped off slowly standing on air against the cloud's side until pushed
 * again. Feet standing past the edge are moved just clear of that slack, so
 * the avatar falls at once. Returns the x to move to, or null.
 */
export const CLOUD_EDGE_CLEAR = 9;
export function cloudStepOff(edge, p) {
  if (!Number.isFinite(edge) || !p?.onGround || !(p.x > edge) || p.x >= edge + CLOUD_EDGE_CLEAR) return null;
  return edge + CLOUD_EDGE_CLEAR;
}

/** The same at every cloud's edge (each drops onto the next): the terrace whose walking line the feet are on. */
export function cloudStepOffAny(terraces, p) {
  for (const t of terraces || []) {
    if (Math.abs((p?.y ?? NaN) - t.y) > 12) continue;
    const x = cloudStepOff(t.x2, p);
    if (x != null) return x;
  }
  return null;
}

/**
 * Puffs (x from the edge, y from the floor's top, radius) that round each
 * cloud's end and tuck it in underneath, so it ends as a cloud, not a white
 * block's hard side: simple Pixi shapes in the floor's own colour, blurred to
 * the soft edge of the newxp cloud decos over them (G395 lane).
 */
export const CLOUD_END_PUFFS = Object.freeze([
  [-90, 20, 90], [-60, 120, 80], [-100, 220, 90], [-170, 320, 100],
]);
/** How far a cloud's body reaches under its walking line: less than the drop to the next one. */
export const CLOUD_BODY_DEPTH = 420;

function cloudFloor(PIXI, terrace) {
  const { x1, x2: edge } = terrace;
  const top = terrace.y + 60;
  const root = new PIXI.Container();
  const colour = 0xf7fbff;
  const body = new PIXI.Graphics();
  body.rect(x1 - 300, top, edge - 160 - x1 + 300, CLOUD_BODY_DEPTH - 60).fill(colour);
  for (const [dx, dy, r] of CLOUD_END_PUFFS) body.circle(edge + dx, top + dy, r).fill(colour);
  // Blurred whole, so the floor's top meets the deco row softly too (no ruled line).
  body.filters = [new PIXI.BlurFilter({ strength: 18, quality: 3 })];
  root.addChild(body);
  // Tiny Speck's own cloud banks along the top (clouds_bg_middleplus, clouds_bg_middle); the row stops at the edge.
  for (let x = x1 - 120, i = 0; x < edge - 150; x += 300, i++) {
    const name = ['clouds_bg_middleplus_01a_newxp', 'clouds_bg_middle_01a_newxp', 'clouds_bg_middleplus_01b_newxp'][i % 3];
    root.addChild(stageDeco(PIXI, name, x + 120, terrace.y + 70 + (i % 2) * 16, { ay: 1 }));
  }
  root.addChild(stageDeco(PIXI, 'clouds_bg_middleplus_01b_newxp', edge - 140, terrace.y + 150, { ay: 1 }));
  root.addChild(stageDeco(PIXI, 'clouds_bg_middle_01a_newxp', edge - 230, terrace.y + 300, { ay: 1, alpha: 0.95 }));
  return root;
}

const CLOUDS_MODAL_SELECTOR = '#avatar-panel:not([hidden]), #bug-report-panel:not([hidden]), .glitch-modal:not([hidden]), .settings-shade:not([hidden])';

/** #2242: true while Character Builder or another blocking modal is open over the Cloud Level. */
function cloudsModalOpen() {
  if (typeof document === 'undefined') return false;
  if (document.getElementById?.('avatar-panel')?.hidden === false) return true;
  if (document.getElementById?.('bug-report-panel')?.hidden === false) return true;
  return Boolean(document.querySelector?.(CLOUDS_MODAL_SELECTOR));
}

/** #2242: true while the start card/look hold or a blocking modal holds the Cloud Level chain. */
function cloudsBlocked(engine = engineRef) {
  return Boolean(engine?.startHeld?.() || cloudsModalOpen());
}

/** items/newxp_chain.js pull: the pull animation, CHAIN_PULL, and the location event "glitch" drops you. */
function pullChain(engine) {
  if (!run || run.stage !== 'clouds' || run.data.pulled || cloudsBlocked(engine)) return;
  run.data.pulled = true;
  const { chain, arrow } = run.views;
  if (arrow) arrow.visible = false;
  clearInstruction();
  if (chain && !chain.destroyed) {
    const pull = run.views.pull || kit.sheetFrames(engine.PIXI, CHAIN_ART.pull.url, CHAIN_ART.pull.cols, CHAIN_ART.pull.rows, CHAIN_ART.pull.count, { insetLeft: CHAIN_INSET_LEFT });
    const go = () => {
      if (chain.destroyed || !pull.frames.length) return;
      chain.textures = pull.frames;
      chain.loop = false;
      chain.onComplete = () => { chain.visible = false; };
      chain.gotoAndPlay(0);
    };
    if (pull.ready()) go();
    else onLoaded(pull.base, () => setTimeout(go, 0));
    chain.eventMode = 'none';
    chain.cursor = 'default';
  }
  engine.playSound('CHAIN_PULL', { volume: 0.6 });
  const plats = engine.platforms;
  const i = plats.findIndex((p) => p.id === 'perch');
  if (i >= 0) plats.splice(i, 1);
  const p = P();
  if (p) p.onGround = false;
  rooted = false;
  engine.setData('newxpLast', 'chain:pulled');
}

/** The letters lighten from the middle out once you land (CLOUD_LETTERS), each over CLOUD_LETTER_FADE_MS. */
function lightLetters(now) {
  const views = run?.views;
  if (!views?.lit || !run.data.landedAt) return;
  for (const { spr, ms } of views.lit) {
    const k = (now - run.data.landedAt - ms) / CLOUD_LETTER_FADE_MS;
    spr.alpha = Math.max(0, Math.min(1, k));
  }
}

/** A phrase's words appear one after another once you stand past its spot on its cloud. */
function revealPhrases(now, p) {
  for (const ph of run?.views?.phrases || []) {
    const t = ph.terrace;
    if (!ph.shownAt && p && p.x >= t.box && p.x <= t.x2 + 40 && Math.abs(p.y - t.y) < 60) {
      ph.shownAt = now;
      engineRef?.setData('newxpLast', `words:${ph.id}`);
    }
    if (!ph.shownAt) continue;
    ph.words.forEach((spr, i) => {
      spr.alpha = Math.max(0, Math.min(1, (now - ph.shownAt - i * CLOUD_WORD_STAGGER_MS) / CLOUD_WORD_FADE_MS));
    });
  }
}

async function runClouds(t) {
  const engine = engineRef;
  hud({ meta: true, energy: true, mood: true, pack: true, actions: true, chat: true });
  const L = buildClouds(engine);
  const back = cloudsResumeAt;
  cloudsResumeAt = null;
  if (back) return resumeClouds(t, L, back);
  fadeIn();
  // newxp_chain: you wait hidden above the ceiling until the chain is pulled.
  setStep('chain');
  rooted = true;
  // Frame the hanging chain and its click-to-pull arrow (world y ~230-670) below the hidden avatar:
  // the camera stops at the level's top, which left the arrow under the bottom edge.
  engine.setCameraLook?.(0, CHAIN_LOOK_Y);
  engine.snapCamera?.();
  // #2242: wait until Character Builder ("Customize look first") / start hold / any open modal closes
  // before starting the chain hint timer, showing LINES.pullChain, or listening for Enter/taps.
  let hintAt = Infinity;
  let hinted = false;
  let listenersOn = false;
  // Enter (or Act on a phone, the same keydown) pulls it; taken first (capture) so the game's own
  // Enter does not say "Nothing nearby". Any other key or a tap that misses brings the hint at once.
  const onKey = (e) => {
    if (run?.stage !== 'clouds' || run.data.pulled || cloudsBlocked(engine) || typingIn(e.target)) return;
    if (e.key !== 'Enter') {
      hintAt = Math.min(hintAt, Date.now());
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    pullChain(engine);
  };
  const onPoke = () => {
    if (run?.stage !== 'clouds' || run.data.pulled || cloudsBlocked(engine)) return;
    hintAt = Math.min(hintAt, Date.now());
  };
  try {
    if (engine.afterStart) {
      await engine.afterStart();
      alive(t);
    }
    await until(t, () => !cloudsBlocked(engine), { every: 60 });
    hintAt = Date.now() + CHAIN_HINT_MS;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('pointerdown', onPoke, true);
      listenersOn = true;
    }
    await until(t, () => {
      const arrow = run.views.arrow;
      // The arrow blinks under the handle (reconstructed from K2q5GXruLvE 0:22-0:24), with the
      // instruction where every instruction is said (CHAIN_HINT_MS).
      if (arrow && !run.data.pulled && !cloudsBlocked(engine)) {
        const ms = Date.now() - hintAt;
        arrow.alpha = chainArrowAlpha(ms);
        if (ms >= 0 && !hinted) {
          hinted = true;
          instruction(LINES.pullChain);
        }
      }
      return run.data.pulled;
    }, { help: () => pullChain(engine), every: 60 });
  } finally {
    if (listenersOn && typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPoke, true);
    }
    engine.setCameraLook?.(0, 0);
  }
  const first = L.terraces[0];
  await until(t, () => P()?.onGround && Math.abs(P().y - first.y) < 12, { help: () => place(L.spawn.x, first.y) });
  run.data.landedAt = Date.now();
  run.data.terraces = L.terraces;
  return cloudsWalk(t, L, 'move');
}

/**
 * A reload after the chain was pulled (cloudsResume): no chain, no perch; the player stands on the
 * cloud they reached with the stone letters lit, and carries on from the step they were on.
 */
async function resumeClouds(t, L, back) {
  const engine = engineRef;
  run.data.pulled = true;
  const { chain, arrow } = run.views;
  if (chain && !chain.destroyed) {
    chain.visible = false;
    chain.eventMode = 'none';
  }
  if (arrow) arrow.visible = false;
  const i = engine.platforms.findIndex((p) => p.id === 'perch');
  if (i >= 0) engine.platforms.splice(i, 1);
  place(back.x, back.y - 2);
  setStep(back.step);
  rooted = false;
  fadeIn();
  engine.setData('newxpLast', `resume:cloud_${back.cloud}`);
  const land = L.terraces[back.cloud];
  await until(t, () => P()?.onGround && Math.abs(P().y - land.y) < 12, { help: () => place(back.x, land.y) });
  run.data.landedAt = Date.now() - 10000;
  run.data.terraces = L.terraces;
  return cloudsWalk(t, L, back.step);
}

/** From standing on a cloud: the move instruction (unless already past it), then walk off the last edge. */
async function cloudsWalk(t, L, from) {
  if (from === 'move') await cloudsMove(t);
  setStep('walk');
  // Past the last edge and falling: on to training1. Testing the edge itself (not dropX, 10 px on)
  // means an avatar that steps off slowly never lands on the catch floor below and stands
  // against the cloud's side.
  const edge = cloudEdge(L);
  run.data.cloudEdge = edge;
  await until(t, () => P().x > edge && P().y > L.dropY, { help: () => place(L.dropX + 60, L.dropY + 60) });
  return 'training1';
}

async function cloudsMove(t) {
  setStep('move');
  instruction(LINES.moveInstructions);
  const startX = P().x;
  // checkMovement: dismissed once the avatar is 50 px right of where it landed.
  await until(t, () => P().x - startX > 50, { help: () => place(startX + 80, P().y) });
  clearInstruction();
}

/* ------------------------------------------------------------------ */
/* Stage: training1 (the Welcoming Flamingo)                             */
/* ------------------------------------------------------------------ */

function buildTraining1(engine) {
  const { PIXI } = engine;
  const L = training1Layout();
  const root = new PIXI.Container();
  root.worldH = L.height;
  starVoid(PIXI, root, L.width, L.height, L.floorY);
  // You arrive down a striped shaft from a hole in green ground (K2q5GXruLvE 1:22-1:26):
  // newxp_t1_striations_bg_01a, _01a, _middleplus_01a and _sun_01a over the spawn.
  const sx = L.spawn.x;
  root.addChild(stageDeco(PIXI, 'newxp_t1_striations_bg_01a', sx + 120, 235, { ay: 1 }));
  root.addChild(stageDeco(PIXI, 'newxp_t1_striations_sun_01a', sx + 470, 70, { alpha: 0.9 }));
  root.addChild(stageDeco(PIXI, 'newxp_t1_striations_01a', sx, 158, { ay: 0 }));
  root.addChild(stageDeco(PIXI, 'newxp_t1_striations_middleplus_01a', sx, 166));
  // The flamingo's rocks (rock_rubble_*_al1, newxp_misc.swf), where it waits (1:42-2:28).
  root.addChild(stageDeco(PIXI, 'rock_rubble_01e_al1', 1240, L.floorY + 20, { ay: 1, scale: 0.55 }));
  root.addChild(stageDeco(PIXI, 'rock_rubble_01a_al1', L.mushroom.x, L.floorY + 20, { ay: 1, scale: 0.7 }));
  // The mushroom stack (shroom_fade): mushroom_funnel_2 caps on the green glow, fading in.
  const shrooms = new PIXI.Container();
  shrooms.alpha = 0;
  const caps = L.platforms.filter((q) => q.style === 'mushroom');
  shrooms.addChild(stageDeco(PIXI, 'greenbase_01a_newxpblack', (caps[0].x1 + caps.at(-1).x2) / 2, L.floorY + 6));
  for (const cap of caps) {
    const s = ((cap.x2 - cap.x1) * 1.2) / 94;
    shrooms.addChild(stageDeco(PIXI, 'mushroom_funnel_2', (cap.x1 + cap.x2) / 2, cap.y1 - 8 * s, { ay: 0, scale: s }));
  }
  shrooms.addChild(stageDeco(PIXI, 'bling_mushroom_bunch_ground_1', caps[0].x1 - 20, L.floorY + 8, { ay: 1 }));
  root.addChild(shrooms);
  drawPlatforms(PIXI, root, L.platforms);
  // The sloth's tree on the blue island (tree_plane_*_g1, newxp_misc.swf; Snap TR1 PIF5BPPLOK535TE 58004):
  // its branches become platforms once it hides (hideTree).
  const isle = L.platforms.find((q) => q.id === 'isle_b');
  const tree = new PIXI.Container();
  tree.addChild(stageDeco(PIXI, 'tree_plane_trunk_01c_g1', (isle.x1 + isle.x2) / 2, isle.y1 + 6, { ay: 1 }));
  tree.addChild(stageDeco(PIXI, 'tree_plane_foliage_01a_g1', (isle.x1 + isle.x2) / 2 - 5, 1075, { scale: 0.8 }));
  root.addChild(tree);
  const branches = new PIXI.Container();
  for (const p of L.platforms.filter((q) => q.tree)) {
    // #925: the limb's top (art row 56-58 of 94, drawn at 0.6) on the line the feet stand on, not 28 px under it.
    branches.addChild(stageDeco(PIXI, 'tree_plane_branch_01a_g1', (p.x1 + p.x2) / 2, p.y1 - 34, { ay: 0, sx: ((p.x2 - p.x1) * 1.1) / 86, sy: 1.2 }));
  }
  branches.alpha = 0;
  root.addChild(branches);
  // The starry ladder (ladder_starry_1a_newxpblack), two lengths up to the top (3:08-3:14).
  for (const l of L.ladders) {
    const half = (l.yBot - l.yTop) / 2;
    for (let i = 0; i < 2; i++) root.addChild(stageDeco(PIXI, 'ladder_starry_1a_newxpblack', l.x, l.yBot - i * half, { ay: 1, sx: 1, sy: half / 232.7 }));
  }
  // wall1: a dark wall until Walk Speed I.
  const wall = wallArt(PIXI, L.barriers.find((b) => b.id === 'wall1'));
  root.addChild(wall);
  // The tube (the teleport to training2) on the top island: Teleporter_Base and its beam (newxp_misc.swf).
  // #925: the base's foot (art row 1024 of 1058) on the green top's front lip (TELEPORTER_DROP), as the tube
  // stands in the recording (2:55-3:08), not floating at its back edge.
  root.addChild(stageDeco(PIXI, 'Teleporter_Base', L.tube.x, L.tube.y + TELEPORTER_DROP, { ay: 1 }));
  const beam = stageDeco(PIXI, 'Teleporter_Beam', L.tube.x, L.tube.y + TELEPORTER_DROP, { ay: 1, alpha: 0 });
  root.addChild(beam);
  enterNewxpScene(engine, 'training1', L, root, 'Training Level One');
  run.views = { shrooms, tree, branches, wall, beam };
  return L;
}

async function runTraining1(t) {
  const engine = engineRef;
  hud({ meta: true, energy: true, mood: true, pack: true, actions: true, chat: true });
  const L = buildTraining1(engine);
  fadeIn();
  const fl = makeNpc(engine, 'flamingo', L.flamingo.x, L.flamingo.y, { register: true, subtitle: 'Not a patient Flamingo' });
  run.npcs.push(fl);
  fl.face(-1);
  await until(t, () => P()?.onGround);
  // intro_greet + intro_greet_pause
  setStep('intro_greet');
  rooted = true;
  await sleep(t, 1300);
  const instrTimer = setTimeout(() => instruction(LINES.buttonInstructions), auto ? 0 : 2000);
  const shownAt = Date.now() + 2000;
  await talk(t, fl, LINES.t1Talk1, { buttons: ['Uh …'] });
  clearTimeout(instrTimer);
  setTimeout(() => clearInstruction(), Math.max(0, shownAt + 4000 - Date.now()));
  await talk(t, fl, LINES.t1Talk2, { buttons: ['OK!'], mode: 'short' });
  // intro_hover1 / intro_flyaway1
  setStep('flyaway');
  fl.setMode('hover');
  await sleep(t, 2000);
  rooted = false;
  fl.moveTo(L.flyaway, L.flamingo.y - 140, 420, 'fly');
  await until(t, () => inBox(L.boxes.pre_pickup_walk, P().x, P().y), { help: () => place(L.boxes.pre_pickup_walk.x, L.floorY) });
  // intro_flyback1 / intro_hover2
  await fl.moveTo(P().x + 400, L.flamingo.y - 140, 500, 'fly');
  alive(t);
  rooted = true;
  await fl.moveTo(P().x + 280, L.flamingo.y, 300, 'hover');
  alive(t);
  setStep('slow_talk');
  await talk(t, fl, LINES.t1Slow1, { buttons: ['!!!!!!!'] });
  await talk(t, fl, LINES.t1Slow2, { buttons: ['Hmm?'], mode: 'short' });
  // slow_tmp: fly to the mushroom; slow_create_coin
  fl.moveTo(L.mushroom.x, L.mushroom.y - 160, 500, 'fly');
  await sleep(t, 1000);
  setStep('walk_coin');
  const coinX = Math.min(P().x + 300, L.walkCoin.maxX);
  let got = false;
  // slow_create_coin (newxp_training1.js 439-450): the quoin poofs in on smoke_puff_overlay.
  poofInQuoin(engine, addQuoin(engine, 'img_pickup_walk', coinX, L.walkCoin.y, () => { got = true; }));
  await until(t, () => got, { help: () => place(coinX, L.floorY) });
  await sleep(t, 600);
  await overlay(t, LINES.img1);
  await upgradeHand(t, 'walk');
  openWall(engine, 'wall1');
  if (run.views.wall) run.views.wall.visible = false;
  engine.pushActivity(LINES.t1CatchUp);
  engine.toast(LINES.t1CatchUp, 3000);
  // slow_flyaway2: wait to bump into the flamingo at the mushroom
  setStep('catch_up');
  await fl.moveTo(L.mushroom.x, L.mushroom.y, 400, 'fly');
  alive(t);
  await until(t, () => Math.abs(P().x - fl.x) < 70 && Math.abs(P().y - fl.y) < 80, { help: () => place(fl.x - 50, L.floorY) });
  await talk(t, fl, LINES.t1JumpTalk, { buttons: ['Ok'] });
  // jump_mushroom: three jumps, the shrooms fade in, the coin waits above
  setStep('jump_mushroom');
  fl.moveTo(fl.x, L.doorway.y - 120, 150, 'hover');
  setTimeout(() => { if (run?.views?.shrooms) run.views.shrooms.alpha = 1; }, auto ? 0 : 3000);
  let jumpCoin = false;
  addQuoin(engine, 'img_pickup_jump', L.jumpCoin.x, L.jumpCoin.y, () => { jumpCoin = true; });
  jumpWatch = { onGround: true, count: 0 };
  const jumpsAtStart = 0;
  run.data.watchJumps = true;
  let nagAt = Date.now() + 15000;
  await until(t, () => {
    if (inBox(L.boxes.jumpInstructions, P().x, P().y) && !run.data.jumpInstr) {
      run.data.jumpInstr = true;
      instruction(LINES.jumpInstructions);
    }
    if (Date.now() > nagAt && !jumpCoin) {
      nagAt = Date.now() + 10000;
      engine.toast(run.data.nagged ? LINES.t1JumpHigher : LINES.t1GoGetQuoin, 3000);
      run.data.nagged = true;
    }
    return jumpCoin || jumpWatch.count - jumpsAtStart >= 3;
  }, { help: () => { jumpWatch.count = 3; } });
  clearInstruction();
  setStep('jump_coin');
  await until(t, () => jumpCoin, { help: () => place(L.jumpCoin.x, L.jumpCoin.y + 28) });
  // jump_get_coin: moveAvatar(1422, -116), the img2 overlay, High Jumper I
  place(L.afterJumpCoin.x, L.afterJumpCoin.y);
  await overlay(t, LINES.img2);
  await upgradeHand(t, 'jump');
  // door_flamingo: the flamingo heads up to the door; the sloth waits in the tree
  setStep('climb');
  fl.moveTo(L.doorway.x, L.doorway.y, 400, 'fly').then(() => fl.setMode(null));
  const sloth = new engine.PIXI.Sprite(textureFromUrl(`${ART}sloth.webp`));
  sloth.anchor.set(0.35, 0.1);
  sloth.x = L.sloth.x;
  sloth.y = L.sloth.y;
  sloth.alpha = 0;
  sloth.zIndex = 24;
  engine.entityLayer.addChild(sloth);
  run.fixtures.push(sloth);
  const slothWho = { name: 'Sloth', head: () => ({ x: sloth.x + 30, y: sloth.y - 10 }) };
  let ladderCoin = false;
  addQuoin(engine, 'img_pickup_ladder', L.ladderCoin.x, L.ladderCoin.y, () => { ladderCoin = true; });
  let slothShownAt = 0;
  let treeGone = false;
  let treeHidden = false;
  const hideTree = () => {
    if (treeGone) return;
    treeGone = true;
    // slothRemove (newxp_training1.js 695-708): deleteWithPoof(-50, 250), the tree right after.
    const holdMs = slothHoldMs();
    if (sloth.alpha > 0 && sloth.visible) {
      // G303: measured from the drawn sloth (SLOTH_POOF_ART); sloth.png faces right.
      const lb = sloth.getLocalBounds();
      const sx = sloth.scale?.x ?? 1;
      const sy = sloth.scale?.y ?? 1;
      const base = slothPoofBase({
        left: sloth.x + Math.min(lb.x * sx, (lb.x + lb.width) * sx),
        right: sloth.x + Math.max(lb.x * sx, (lb.x + lb.width) * sx),
        bottom: sloth.y + (lb.y + lb.height) * sy,
      }, sx >= 0 ? 1 : -1);
      deleteWithPoof(engine, sloth, base.dx, 250, { holdMs, x: base.x, top: base.top });
      engine.setData('newxpSlothPoof', `${Math.round(sloth.x)},${Math.round(sloth.y)}`);
      engine.setData('newxpSlothPuff', `${Math.round(base.x + base.dx)},${Math.round(base.top + 250)}`);
      if (holdMs != null) {
        auto = false;
        engine.setData('newxpAutoplay', 'hold:sloth');
      }
    }
    // The sloth stays until apiDelete, 200 ms after the puff (kept under a held puff before that).
    setTimeout(() => {
      if (t === token && (holdMs == null || holdMs >= POOF_DELETE_MS)) sloth.visible = false;
    }, POOF_DELETE_MS);
    engine.playSound('SLOTH_ARRIVES', { volume: 0.3 });
    // apiSetTimer('hideTree', 0.5*1000): treehide and plat1 half a second after the poof (G290).
    setTimeout(() => {
      if (t !== token) return;
      treeHidden = true;
      if (run?.views) {
        run.views.tree.alpha = 0.25;
        run.views.branches.alpha = 1;
      }
      addPlatforms(engine, L.platforms.filter((p) => p.tree));
      engine.setData('newxpLast', 'treeplats_on');
    }, SLOTH_TREE_HIDE_MS);
  };
  await until(t, () => {
    const p = P();
    if (inBox(L.boxes.spacebarPlusArrows, p.x, p.y) && !run.data.across) {
      run.data.across = true;
      instruction(LINES.jumpAcrossInstructions);
    }
    // slothPeek: the sloth drops in and talks (newxp_talk), gone after 3.5-7.5 s.
    if (!slothShownAt && inBox(L.sloth.peekBox, p.x, p.y)) {
      slothShownAt = Date.now();
      clearInstruction();
      sloth.alpha = 1;
      engine.playSound('SLOTH_ARRIVES', { volume: 0.5 });
      say(slothWho, LINES.sloth, 3000);
    }
    const shown = slothShownAt ? Date.now() - slothShownAt : 0;
    if (slothShownAt && !treeGone && (shown > 7500 || (shown > 3500 && p.y < 1290))) hideTree();
    if (treeHidden && inBox(L.boxes.upDownForLadders, p.x, p.y) && !run.data.climb) {
      run.data.climb = true;
      instruction(LINES.climbInstructions);
    }
    return ladderCoin;
  }, {
    help: async () => {
      place(2300, 1350);
      // &newxphold=sloth: stand in the peek box and let the sloth show, talk and poof (slothHoldMs).
      if (slothHoldMs() != null) return;
      slothShownAt = Date.now() - 8000;
      hideTree();
      await new Promise((r) => setTimeout(r, SLOTH_TREE_HIDE_MS + 150));
      place(L.ladderCoin.x, L.ladderCoin.y + 30);
    },
  });
  clearInstruction();
  await overlay(t, LINES.img3);
  setStep('to_door');
  await until(t, () => inBox(L.boxes.at_door, P().x, P().y) && P().onGround, { help: () => place(2680, L.door.y) });
  // door_talk1-6
  rooted = true;
  fl.face(-1);
  await talk(t, fl, LINES.t1Door1, { buttons: ['Guess so!'], mode: 'short' });
  if (!save.name) {
    await talk(t, fl, LINES.t1Name, { buttons: ['Hmm …'] });
    // Online the box already holds the character name the player signed up with (tutorialNameDefault).
    const res = await talk(t, fl, LINES.t1NamePrompt, { buttons: ['OK'], input: { max: TUTORIAL_NAME_MAX, placeholder: 'Your name', value: tutorialNameDefault() } });
    const name = filterText(String(res?.text || '').replace(/[<>]/g, '').trim().slice(0, TUTORIAL_NAME_MAX)); // the remake's own word filter (js/word-filter.js)
    save.name = name || 'Friend'; // our fallback (the source's name box refused an empty name: newxp_training1.js 582 check_user_name); "friend" as quests.js fills {pc_label}
    engine.save();
  }
  await talk(t, fl, LINES.t1Look, { buttons: ['OK'] });
  if (!auto && typeof document !== 'undefined') {
    document.getElementById('avatar-btn')?.click();
    // open_avatar_picker (newxp_training1.js 586) is Tiny Speck's new-player picker: the Start fresh tab.
    document.querySelector('#avatar-tabs [data-slot="fresh"]')?.click();
    await sleep(t, 400);
    await until(t, () => document.getElementById('avatar-panel')?.hidden !== false);
  }
  rooted = true;
  await talk(t, fl, LINES.t1Bye, { buttons: ['Thank you'] });
  // door_show1-3: the flamingo poofs (door_show2, newxp_training1.js 629-631:
  // deleteWithPoof(10, 170)); walk into the tube.
  await sleep(t, 1000);
  deleteWithPoof(engine, fl.sprite, 10, 170);
  fl.sprite.visible = false;
  if (fl.target) engine.unregister(fl.target);
  await sleep(t, 1000);
  rooted = false;
  setStep('tube');
  await until(t, () => inBox(L.tube.box, P().x, P().y), { help: () => place(L.tube.x, L.tube.y) });
  // 'tp' hitbox: playHitAnimation('hit1', 5 s), teleport to training2; the tube's beam lights (5:08-5:12).
  if (run.views.beam) run.views.beam.alpha = 1;
  engine.playHit('hit1', 1200);
  engine.playSound('TELEPORT_AWAY', { volume: 0.5 });
  await sleep(t, 1200);
  return 'training2';
}

/* ------------------------------------------------------------------ */
/* Stage: training2 (the Dustbunny)                                      */
/* ------------------------------------------------------------------ */

/** Each style's station (K2q5GXruLvE 7:36-7:56): tube, target ring, CHOOSE board and picture. */
const STYLE_TARGETS = Object.freeze({ meadow: 'newxpblack_target_01a', firebog: 'newxpblack_target_01b', uralia: 'newxpblack_target_01c' });

function buildTraining2(engine) {
  const { PIXI } = engine;
  const L = training2Layout();
  const root = new PIXI.Container();
  root.worldH = L.height;
  starVoid(PIXI, root, L.width, L.height, L.floorY);
  // The green glow the tables stand on (greenbase_01a_newxpblack, 4:04-6:32).
  for (const tab of Object.values(L.tables)) root.addChild(stageDeco(PIXI, 'greenbase_01a_newxpblack', tab.x, L.floorY + 4, { scale: 0.95 }));
  drawPlatforms(PIXI, root, L.platforms);
  // Table one (the White Tablecloth Table) and the drinks bench (the Firebog Counter): Tiny Speck's
  // furniture renders (js/newxp.js TRAINING2_TABLE_ART, G892), standing on the glow.
  for (const [kind, tab] of Object.entries(L.tables)) {
    const art = TRAINING2_TABLE_ART[kind];
    const table = new PIXI.Sprite(textureFromUrl(art.path));
    standOnFeet(table);
    table.x = tab.x;
    table.y = L.floorY + TRAINING2_TABLE_SINK;
    table.scale.set(TRAINING2_TABLE_SCALE);
    table.label = `training2-table-${kind}`;
    root.addChild(table);
  }
  // The walls are Tiny Speck's dark wall panels (the tube building's, 7:20-7:32).
  const walls = {};
  for (const b of L.barriers.filter((w) => w.id !== 'left')) {
    const w = wallArt(PIXI, b);
    root.addChild(w);
    walls[b.id] = w;
  }
  // Egg Plant (trant_egg) on its ledge.
  const egg = new PIXI.Sprite(textureFromUrl('assets/sprites/trants/frames/trant_egg_m10.webp'));
  standOnFeet(egg);
  egg.x = L.eggPlant.x;
  // On its measured foot (the old + 8 made up for the frame's 7 blank rows), 2 px into the line as
  // every tree stands (js/enchanted-forests.js grimssea: measured on the snap).
  egg.y = L.eggPlant.y + 2;
  egg.scale.set(0.8);
  // The Go talk to your Magic Rock sign, on the way to the rock (sign_t2streetstyle_newxp, 7:36).
  root.addChild(stageDeco(PIXI, 'sign_t2streetstyle_newxp', 3150, L.floorY + 6, { ay: 1 }));
  // The Home Street Selection Machine: a station per style (homestreet_ticket_dispenser.js choices).
  const machine = new PIXI.Container();
  const first = L.machine.choices[0];
  machine.addChild(stageDeco(PIXI, 'newxp_homestreetchoosingfacilitysign', first.x - 160, L.floorY - 290));
  for (const c of L.machine.choices) {
    machine.addChild(stageDeco(PIXI, STYLE_TARGETS[c.style], c.x, L.floorY + 4));
    machine.addChild(stageDeco(PIXI, 'newxpblack_tube_metal_01a_back', c.x, L.floorY - 240, { ay: 1 }));
    machine.addChild(stageDeco(PIXI, 'newxpblack_tube_metal_01a_front', c.x, L.floorY - 230, { ay: 1 }));
    machine.addChild(stageDeco(PIXI, `newxpblack_choosestreetstyle_blueprint_${c.style}`, c.x - 160, L.floorY - 96));
    machine.addChild(stageDeco(PIXI, 'newxpblack_choosestreetstyle_pole', c.x + 222, L.floorY + 2, { ay: 1 }));
    machine.addChild(stageDeco(PIXI, `newxpblack_choosestreetstyle_${c.style}`, c.x + 160, L.floorY - 104));
  }
  root.addChild(machine);
  enterNewxpScene(engine, 'training2', L, root, 'Training Level Two');
  run.views = { walls, root };
  run.data.egg = egg;
  return L;
}

function clickPackUse(engine, classTsid) {
  const slot = document.querySelector(`#pack-items [data-tsid="${classTsid}"], #pack-tools [data-tsid="${classTsid}"]`);
  slot?.click();
  setTimeout(() => document.querySelector('#pack-popover [data-pack-use]')?.click(), 120);
  return Boolean(slot);
}

/** Puts this restart's food or drink on the table; returns a stack already in the pack, as a first pick. */
function placeTraining2Items(engine, L, rows, onPick) {
  const { place, carried } = training2ItemsToPlace(rows, save.trainingTaken, (cls) => countItem(engine.inv, cls));
  for (const r of place) {
    const spot = L.items[r.id];
    addPickup(engine, r.id, r.classTsid, r.count, spot.x, spot.y, (row) => {
      if (!save.trainingTaken.includes(row.id)) save.trainingTaken.push(row.id);
      engine.save();
      onPick(row);
    });
  }
  return carried ? { classTsid: carried } : null;
}

async function runTraining2(t) {
  const engine = engineRef;
  // hideUIOnLoad: pack until the first pickup, energy until food, mood until a drink.
  hud({ meta: true, energy: true, mood: true, pack: true, actions: true, chat: true });
  const L = buildTraining2(engine);
  fadeIn();
  const pc = engine.pc;
  // playerEntered 96-99: both meters are set to 99, not raised to it, so there is always room to eat and drink.
  forceMetabolic(pc, 'energy', TRAINING2_ENTER_METABOLICS);
  forceMetabolic(pc, 'mood', TRAINING2_ENTER_METABOLICS);
  engine.updateHud();
  const db = makeNpc(engine, 'dustbunny', L.dustbunny.initial, L.floorY, { register: true, classId: 'newxp_dustbunny', subtitle: 'An aficionado of EGGs' });
  run.npcs.push(db);
  db.face(-1);
  const eggTarget = registerFixture(engine, run.data.egg, 'newxp_egg_plant', 'Egg Plant', { subtitle: 'Harvest it' });
  run.data.eggTarget = eggTarget;
  await until(t, () => P()?.onGround);
  setStep('dustbunny_start');
  rooted = true;
  await sleep(t, 800);
  await talk(t, db, LINES.t2Talk1, { buttons: ['Hm?'] });
  await db.moveTo(L.dustbunny.initial - 50, L.floorY, 250);
  alive(t);
  await talk(t, db, LINES.t2Talk5, { buttons: ['OK'] });
  // dustbunny_talk6: it runs to the table; the first quoin waits on the way.
  db.moveTo(L.dustbunny.table1a, L.floorY, 150, 'walkRight');
  let q1 = false;
  addQuoin(engine, 'img_pickup_1', L.quoins.img_pickup_1.x, L.quoins.img_pickup_1.y, () => { q1 = true; });
  setStep('upgrade');
  await until(t, () => q1, { help: () => place(L.quoins.img_pickup_1.x, L.floorY) });
  await sleep(t, 600);
  await upgradeHand(t, 'jump2');
  // Food.
  setStep('dustbunny_food');
  await until(t, () => inBox(L.boxes.to_food, P().x, P().y), { help: () => place(L.boxes.to_food.x, L.floorY) });
  await talk(t, db, LINES.t2Food, { buttons: ['ok'] });
  instruction(LINES.interactInstructions);
  db.moveTo(L.dustbunny.table1b, L.floorY, 250, 'walkRight');
  let firstPick = null;
  run.data.eaten = false;
  firstPick = placeTraining2Items(engine, L, TRAINING2_FOOD, (row) => { firstPick ||= row; });
  await until(t, () => firstPick, { help: () => pickUp(engine, run.pickups.find((r) => TRAINING2_FOOD.some((f) => f.id === r.id))) });
  clearInstruction();
  // first_inv_overlay, then the pack appears.
  await overlay(t, LINES.firstInventory);
  hud({ meta: true, energy: true, mood: true, pack: false, actions: true, chat: true });
  // food_wait_eat: the slot callout and the nagging.
  setStep('food_wait_eat');
  // "Eat This" / "Drink This": glitch-client graphics/callout_eat.png and callout_drink.png; the rest is remake copy.
  pointAt('eat', { item: firstPick.classTsid, text: `Eat This: ${hasTouchControls() ? 'tap' : 'click'} the ${ITEM_LABEL(firstPick.classTsid)} in your pack, then Eat` });
  let nag = 0;
  let nagAt = Date.now() + 3000;
  await until(t, () => {
    if (Date.now() > nagAt) {
      say(db, LINES.t2EatNag[nag % 2], 3000);
      nag += 1;
      nagAt = Date.now() + 6000;
    }
    // newxp_training2.js 506-507: full energy skips the wait (a new game day refills the meters here).
    return run.data.eaten || training2MeterFull(pc.energy, energyMax(pc));
  }, { help: () => { if (!clickPackUse(engine, firstPick.classTsid)) run.data.eaten = true; setTimeout(() => { run.data.eaten = true; }, 900); } });
  clearInstruction();
  // food_eaten: energy to 80, the overlay, then the energy meter appears.
  if (ui) ui.say.hidden = true;
  forceMetabolic(pc, 'energy', TRAINING2_ENERGY_AFTER_EAT);
  engine.updateHud();
  await overlay(t, { title: LINES.firstEat, button: 'OK' });
  rooted = true;
  hud({ meta: true, energy: false, mood: true, pack: false, actions: true, chat: true });
  pointAt('energy', { text: LINES.watchEnergy });
  await sleep(t, 4000);
  clearInstruction();
  rooted = false;
  const foodLeft = () => run.pickups.filter((r) => !r.picked && TRAINING2_FOOD.some((f) => f.id === r.id)).length;
  if (foodLeft()) await talk(t, db, LINES.t2FoodRest, { buttons: ['OK'] });
  // pickup_item5 / dustbunny_drink1: on to the drinks (the leave_food box opens the wall).
  setStep('dustbunny_drink');
  db.moveTo(L.dustbunny.table2a, L.floorY, 250, 'walkRight');
  await until(t, () => inBox(L.boxes.leave_food, P().x, P().y), {
    help: () => {
      for (const r of run.pickups) if (!r.picked) pickUp(engine, r);
      place(L.boxes.leave_food.x, L.floorY);
    },
  });
  openWall(engine, 'wall_to_drinks');
  if (run.views.walls.wall_to_drinks) run.views.walls.wall_to_drinks.visible = false;
  await talk(t, db, LINES.t2Drinks, { buttons: ['ok'] });
  db.moveTo(L.dustbunny.table2b, L.floorY, 250, 'walkRight');
  let drinkPick = null;
  run.data.drank = false;
  drinkPick = placeTraining2Items(engine, L, TRAINING2_DRINKS, (row) => { drinkPick ||= row; });
  instruction(LINES.interactInstructions);
  // leave_drink before drinking: back you go.
  await until(t, () => {
    if (inBox(L.boxes.leave_drink, P().x, P().y)) {
      place(1928, L.floorY);
      say(db, LINES.t2DrinkFirst, 3000);
    }
    return drinkPick;
  }, { help: () => pickUp(engine, run.pickups.find((r) => TRAINING2_DRINKS.some((d) => d.id === r.id))) });
  clearInstruction();
  await overlay(t, { title: LINES.firstDrink, button: 'OK' });
  setStep('drink_wait_drink');
  pointAt('drink', { item: drinkPick.classTsid, text: `Drink This: ${hasTouchControls() ? 'tap' : 'click'} the ${ITEM_LABEL(drinkPick.classTsid)} in your pack, then Drink` });
  setTimeout(() => { if (run?.stage === 'training2' && !run.data.drank) say(db, LINES.t2DrinkIt, 3000); }, 2000);
  await until(t, () => {
    if (inBox(L.boxes.leave_drink, P().x, P().y)) {
      place(1928, L.floorY);
      say(db, LINES.t2DrinkFirst, 3000);
    }
    // newxp_training2.js 582-583: full mood skips the wait too.
    return run.data.drank || training2MeterFull(pc.mood, moodMax(pc));
  }, { help: () => { if (!clickPackUse(engine, drinkPick.classTsid)) run.data.drank = true; setTimeout(() => { run.data.drank = true; }, 900); } });
  clearInstruction();
  // drink_drank: the mood meter appears with its callout.
  rooted = true;
  await sleep(t, 2000);
  hud({ meta: true, energy: false, mood: false, pack: false, actions: true, chat: true });
  pointAt('mood', { text: LINES.keepMood });
  await sleep(t, 3750);
  clearInstruction();
  rooted = false;
  const drinksLeft = () => run.pickups.filter((r) => !r.picked && TRAINING2_DRINKS.some((d) => d.id === r.id)).length;
  if (drinksLeft()) await talk(t, db, LINES.t2DrinkRest, { buttons: ['ok'] });
  // dustbunny_egg0: the wall to the Egg Plant opens.
  setStep('dustbunny_egg');
  openWall(engine, 'wall_to_eggplant');
  if (run.views.walls.wall_to_eggplant) run.views.walls.wall_to_eggplant.visible = false;
  db.moveTo(L.dustbunny.eggs1, L.floorY, 250, 'walkRight');
  await until(t, () => inBox(L.boxes.dustbunny_egg, P().x, P().y), {
    help: () => {
      for (const r of run.pickups) if (!r.picked) pickUp(engine, r);
      place(L.boxes.dustbunny_egg.x, L.floorY);
    },
  });
  await talk(t, db, LINES.t2Egg1, { buttons: ['Uh huh'] });
  await sleep(t, 1000);
  await talk(t, db, LINES.t2Egg1c, { buttons: ['OK'] });
  setTimeout(() => engine.pushActivity(LINES.t2Egg2), 1000);
  engine.toast(LINES.t2Egg2, 4000);
  db.moveTo(L.dustbunny.eggs2, L.floorY, 250, 'walkRight').then(() => {
    if (run?.stage !== 'training2') return;
    say(db, LINES.t2Egg3, 4000);
    setTimeout(() => { if (run?.stage === 'training2') db.moveTo(L.dustbunny.building, L.floorY, 250, 'walkRight'); }, auto ? 0 : 4000);
  });
  // The ledges hold two more quoins: Walk Speed II.
  let eggQuoins = 0;
  const onEggQuoin = () => {
    eggQuoins += 1;
    if (eggQuoins === 2) run.data.walk2 = upgradeHand(t, 'walk2').catch(() => {});
  };
  addQuoin(engine, 'img_pickup_egg_a', L.quoins.img_pickup_egg_a.x, L.quoins.img_pickup_egg_a.y, onEggQuoin);
  addQuoin(engine, 'img_pickup_egg_b', L.quoins.img_pickup_egg_b.x, L.quoins.img_pickup_egg_b.y, onEggQuoin);
  // dustbunny_egg4b: harvest the Egg Plant, give the egg.
  setStep('egg_give');
  run.data.eggGiven = false;
  // QA: &newxphold=egg stops the autoplay here with an Egg in the pack, beside the Dustbunny (its pack verb).
  if (holdAt === 'egg' && auto) {
    for (const q of run.quoins) if (!q.taken) takeQuoin(engine, q);
    if (!run.data.eggHarvested) harvestEgg(engine);
    place(db.x - 80, L.floorY);
    auto = false;
    engine.setData('newxpAutoplay', 'hold:egg');
  }
  let lastNear = 0;
  await until(t, () => {
    const near = Math.abs(P().x - db.x) < 70 && Math.abs(P().y - db.y) < 60;
    if (near && Date.now() - lastNear > 6000 && !db.dest) {
      lastNear = Date.now();
      if (countItem(engine.inv, 'egg_plain') > 0) say(db, LINES.t2HaveEgg, 3000);
      else say(db, LINES.t2NoEgg.replace(/<br>/g, ' '), 3000);
      engine.pushActivity(LINES.t2GiveHint);
    }
    return run.data.eggGiven;
  }, {
    help: async () => {
      for (const q of run.quoins) if (!q.taken) takeQuoin(engine, q);
      await (run.data.walk2 || Promise.resolve());
      place(L.eggPlant.x - 40, L.eggPlant.y);
      harvestEgg(engine);
      place(db.x - 50, L.floorY);
      giveEgg(engine);
    },
  });
  if (run.data.walk2) await run.data.walk2;
  // dustbunny_egg5/6: bounce, thanks, the walls come down.
  setStep('thanks');
  rooted = true;
  for (let i = 0; i < 2; i++) {
    await db.moveTo(db.x, L.floorY - 10, 200);
    await db.moveTo(db.x, L.floorY, 200);
  }
  alive(t);
  say(db, LINES.t2Delicious, 2000);
  await sleep(t, 3000);
  await talk(t, db, LINES.t2Thanks, { buttons: ['OK'] });
  openWall(engine, 'tube_building');
  if (run.views.walls.tube_building) run.views.walls.tube_building.visible = false;
  setTimeout(() => engine.pushActivity(LINES.t2FindRock), 3000);
  await sleep(t, 1000);
  await talk(t, db, LINES.t2Bye, { buttons: ['Bye'] });
  // dustbunny_done1: it runs off; the Magic Rock waits on its ledge.
  db.moveTo(db.x - 700, L.floorY, 250, 'walk').then(() => { db.sprite.visible = false; if (db.target) engine.unregister(db.target); });
  const rock = makeNpc(engine, 'rock', L.rock.x, L.rock.y, { register: true, classId: 'newxp_rock', subtitle: 'Reading' });
  run.npcs.push(rock);
  rock.face(-1);
  setStep('magicrock');
  await until(t, () => inBox(L.boxes.magicrock_reveal, P().x, P().y) || P().x > L.boxes.magicrock_reveal.x, { help: () => place(L.boxes.magicrock_reveal.x, L.floorY) });
  await sleep(t, 1500);
  await talk(t, rock, LINES.rockUpHere, { buttons: ['OK'] });
  await until(t, () => inBox(L.boxes.magicrock_talk, P().x, P().y), { help: () => place(L.rock.x - 50, L.rock.y) });
  await talk(t, rock, LINES.rockTicket, { buttons: ['OK'] });
  rock.setMode('idle');
  await sleep(t, 1000);
  await talk(t, rock, LINES.rockOhRight, { buttons: ['Yes …'] });
  // magicrock_talk6 / done: the Home Street Ticket.
  if (countItem(engine.inv, 'homestreet_ticket') < 1) addItem(engine.inv, 'homestreet_ticket', 1);
  engine.refreshPack();
  engine.pushActivity('The Magic Rock gave you a Home Street Ticket.');
  setStep('machine');
  const panels = L.machine.choices.map((c) => {
    const spr = new engine.PIXI.Container();
    spr.x = c.x;
    spr.y = L.floorY;
    const hit = new engine.PIXI.Graphics();
    hit.rect(-58, -190, 116, 190).fill({ color: 0xffffff, alpha: 0.001 });
    spr.addChild(hit);
    return registerFixture(engine, spr, 'newxp_machine', c.label, { nxStyle: c.style });
  });
  run.data.panels = panels;
  run.data.style = '';
  // QA: &newxphold=machine stops the autoplay here, so the stations can be walked to and stood on.
  if (holdAt === 'machine' && auto) {
    auto = false;
    engine.setData('newxpAutoplay', 'hold:machine');
  }
  // Austin 2026-11-08: the rock stands past the three tubes, so walking back from it crossed Uralia's
  // ring first and chose it. #554 (Austin 2026-11-19): standing still on a ring (STYLE_RING_DWELL_MS)
  // asks "Pick Uralia Style?" with Yes and Keep looking (styleRingStep); Yes picks, walking off or
  // Keep looking keeps looking. Glitch picked by the tube's verb alone (homestreet_ticket_dispenser.js
  // 44-145), which still picks at once (verbRun 'choose').
  let ring = null;
  let ask = null;
  await until(t, () => {
    const p = P();
    const c = L.machine.choices.find((m) => Math.abs(p.x - m.x) < 40 && p.y > L.floorY - 20);
    const open = c && countItem(engine.inv, 'homestreet_ticket') >= 1 && !run.data.style;
    const still = Math.abs(Number(p.vx) || 0) <= STYLE_RING_STILL_VX && Boolean(p.onGround);
    const step = styleRingStep(ring, { style: open ? c.style : '', still, now: Date.now() });
    ring = step.ring;
    if (step.close && ask) ask.close();
    if (step.hint) engine.toast(styleRingHint(c.label), 2200);
    if (step.ask) {
      const style = c.style;
      ask = askStyleRing(engine, c, L.floorY, (yes) => {
        ask = null;
        if (ring?.style === style) ring = { ...ring, asking: false };
        if (yes && !run.data.style) run.data.style = style;
      });
    }
    return run.data.style;
  }, { help: () => { run.data.style = engine.param('newxpstyle') || 'meadow'; } });
  if (ask) ask.close();
  removeItem(engine.inv, 'homestreet_ticket', 1);
  engine.refreshPack();
  save.homeStyle = run.data.style;
  engine.playSound('TELEPORT_AWAY', { volume: 0.5 });
  engine.save();
  return 'house';
}

function harvestEgg(engine) {
  if (!run || run.data.eggHarvested) {
    engine.toast('The Egg Plant has nothing left to give.', 2000);
    return false;
  }
  run.data.eggHarvested = true;
  addItem(engine.inv, 'egg_plain', 1);
  engine.refreshPack();
  engine.playSound('HARVEST', { volume: 0.5 });
  const plant = run.data.eggTarget?.sprite;
  if (plant) flyOrFloat(engine, [['egg_plain', 1]], plant, () => {});
  engine.pushActivity('You harvested 1 Egg.');
  engine.setData('newxpLast', 'harvest:egg_plain');
  return true;
}

/** The pack's Give Egg reaches the Dustbunny while it is in plain view nearby (the original's drag needed it on screen). */
export const EGG_GIVE_REACH = 600;
function eggGiveNear(engine) {
  const db = run?.npcs?.find((n) => n.classId === 'newxp_dustbunny' || n.kind === 'dustbunny');
  const p = engine?.player;
  if (!db || !p) return true;
  return Math.abs(p.x - db.x) <= EGG_GIVE_REACH && Math.abs(p.y - db.y) <= 400;
}

function giveEgg(engine) {
  if (!run || run.stage !== 'training2' || run.step !== 'egg_give') return false;
  if (countItem(engine.inv, 'egg_plain') < 1) {
    engine.toast('Get an Egg from the Egg Plant first.', 2000);
    return false;
  }
  removeItem(engine.inv, 'egg_plain', 1);
  engine.refreshPack();
  run.data.eggGiven = true;
  engine.setData('newxpLast', 'egg_given');
  return true;
}

/**
 * #554: the ring's question in the tutorial's own bubble, over the tube: "Pick Uralia Style?" with
 * Yes and Keep looking. You can still walk while it asks (not rooted); walking off closes it
 * (close(), answered as Keep looking). `done(yes)` runs once. Autoplay answers as talk does.
 * QA: canvas data newxpRingAsk is the asked style while it is open.
 */
function askStyleRing(engine, choice, floorY, done) {
  ensureUi();
  let over = false;
  const finish = (yes) => {
    if (over) return;
    over = true;
    if (ui && ui.resolve === answer) {
      ui.bubble.hidden = true;
      ui.bubbleFor = null;
      ui.resolve = null;
    }
    engine.setData('newxpRingAsk', '');
    engine.setData('newxpTalk', '');
    done(yes);
  };
  const answer = (value) => finish(value === 'yes');
  const handle = { close: () => finish(false), answer };
  if (!ui) {
    finish(false);
    return handle;
  }
  const text = styleRingQuestion(choice.label);
  ui.bubbleFor = { x: choice.x, y: floorY, head: () => ({ x: choice.x, y: floorY - 200 }) };
  ui.bubble.innerHTML = `<div>${text}</div>`;
  const row = el('div', { class: 'nx-btns' });
  [['yes', STYLE_RING_ASK.yes], ['no', STYLE_RING_ASK.no]].forEach(([value, label], k) => {
    const b = el('button', { type: 'button', class: k ? 'alt' : '', 'data-nx-choice': value });
    b.textContent = label;
    b.addEventListener('click', () => answer(value), { once: true });
    row.appendChild(b);
  });
  ui.bubble.appendChild(row);
  ui.bubble.hidden = false;
  ui.resolve = answer;
  positionBubbles();
  engine.setData('newxpTalk', text);
  engine.setData('newxpRingAsk', choice.style);
  if (auto) setTimeout(() => answer(engine.param('newxpchoice') === 'no' ? 'no' : 'yes'), 260);
  return handle;
}

/* ------------------------------------------------------------------ */
/* Stage: house (the Magic Rock on your new home street)                 */
/* ------------------------------------------------------------------ */

/**
 * #1584/#1585: the home street's Magic Rock (the house stage, runHouse; the island's wrap-up,
 * homeWrapUp, and its On to the Big Time offer while the island is home_done). run.data.homeRock
 * keeps { kind: 'house'|'wrap', step, npc, backAt, made }; a street change drops the npc
 * (onStreetClear), and back on the home street homeRockTick makes it again, as
 * newxp_house_exterior.js playerEnterCallback 9-18 did (findFirst('magic_rock'), else createRock
 * 2 s later). The stage's script waits for it (homeRockTalk) and carries on at the step it was on.
 */
const HOME_ROCK_BACK_MS = 2000;

function makeHomeRock(engine, x, y) {
  const hr = run.data.homeRock;
  const rock = makeNpc(engine, 'rock', x, y, { register: true, classId: 'newxp_rock', subtitle: 'Your Magic Rock', base: 'idle' });
  run.npcs.push(rock);
  rock.face(-1);
  hr.npc = rock;
  hr.backAt = 0;
  hr.made += 1;
  engine.setData('newxpHomeRock', `${hr.kind}:${hr.step}:${hr.made}`);
  return rock;
}

function startHomeRock(kind, step) {
  run.data.homeRock = { kind, step, npc: null, backAt: 0, made: 0 };
  return run.data.homeRock;
}

function homeRockStep(step) {
  const hr = run?.data?.homeRock;
  if (!hr) return;
  hr.step = step;
  engineRef?.setData('newxpHomeRock', `${hr.kind}:${step}:${hr.made}`);
}

/** Each frame: the home rock again on the home street when it is missing (createRock, 2 s after entering). */
function homeRockTick(engine, now) {
  if (!run || engine.streetTsid !== HOME_STREET_TSID || !P()) return;
  let hr = run.data.homeRock;
  // home.js (is_postnewxp): the rock stays at home with the offer until On to the Big Time is taken (a reload too).
  if (!hr && run.stage === 'island' && save.stage === 'island' && save.island === 'home_done') hr = startHomeRock('wrap', 'offer');
  if (!hr || (hr.npc && !hr.npc.sprite.destroyed)) return;
  if (hr.kind === 'wrap' && !['go_home', 'home_done'].includes(save.island)) {
    run.data.homeRock = null;
    return;
  }
  if (!hr.backAt) {
    hr.backAt = now + (auto ? 300 : HOME_ROCK_BACK_MS);
    return;
  }
  if (now < hr.backAt) return;
  const rock = makeHomeRock(engine, homeRockSpot(engine, P().x + 240), engine.groundY);
  // magic_rock.js onPlayerEnter 1017-1026: a new rock appears (appear1), then idles.
  rock.setMode('appear');
  setTimeout(() => { if (!rock.sprite.destroyed && rock.mode === 'appear') rock.setMode(null); }, 1000);
}

/**
 * createRock's pc.x+240, moved along to the nearest spot clear of the street's other things: the rock
 * is small, and back out of the door its spot can fall behind a delivery box or the mailbox (ours).
 */
export function homeRockSpot(engine, want) {
  const b = engine.street?.bounds || {};
  const lo = (b.l ?? 0) + 80;
  const hi = (b.r || 1500) - 80;
  const clamp = (x) => Math.max(lo, Math.min(hi, x));
  const taken = (engine.interactables || [])
    .filter((it) => it?.featureId !== NEWXP_FEATURE_ID && it?.sprite && !it.sprite.destroyed)
    .map((it) => it.sprite.x);
  for (const dx of [0, 120, -120, 240, -240, 360, -360]) {
    const x = clamp(want + dx);
    if (!taken.some((tx) => Math.abs(tx - x) < 100)) return x;
  }
  return clamp(want);
}

/** The home rock, once it is on this street (made again by homeRockTick after a trip away). */
async function homeRockBack(t) {
  let rock = null;
  await until(t, () => {
    rock = run?.data?.homeRock?.npc;
    return Boolean(rock && !rock.sprite.destroyed);
  });
  return rock;
}

/** talk() with the home rock; left mid-talk, the same talk again once the rock is back. */
async function homeRockTalk(t, text, opts = {}) {
  for (;;) {
    const rock = await homeRockBack(t);
    const value = await talk(t, rock, text, { ...opts, gone: () => run?.data?.homeRock?.npc !== rock || rock.sprite.destroyed });
    if (value !== TALK_GONE) return value;
  }
}

async function runHouse(t) {
  const engine = engineRef;
  hud(HOME_PRACTICE_HUD);
  const style = save.homeStyle || 'meadow';
  const owned = engine.homeOwned?.() || engine.grantHome?.(style) === true;
  if (owned) {
    // #1141: the stage's own fade (fadeOut before it, fadeIn here) is this trip's transition.
    await engine.enter(HOME_STREET_TSID, { spawnX: 250, useTransition: false });
  }
  fadeIn();
  alive(t);
  await sleep(t, 600);
  const p = P();
  const hr = startHomeRock('house', 'ooof');
  const rock = makeHomeRock(engine, (p?.x || 250) + 240, owned ? engine.groundY : p.y);
  rock.setMode('appear');
  setStep('ooof');
  await sleep(t, 1000);
  say(rock, LINES.ooof, 1500);
  await sleep(t, 2500);
  rock.setMode('idle');
  homeRockStep('home_street');
  await homeRockTalk(t, LINES.homeStreet, { buttons: ['I bet'] });
  setStep('choose_skill');
  homeRockStep('choose_skill');
  // magic_rock.js callToNewxpPlayer 469-475: the choose-skill question and its two answers.
  const chooseSkill = () => homeRockTalk(t, LINES.chooseSkill, { choices: [{ label: 'I’m ready now', value: 'learn-skill' }, { label: 'Give me a minute', value: 'give-me-a-minute' }] });
  let answer = await chooseSkill();
  while (answer !== 'learn-skill') {
    await homeRockTalk(t, LINES.giveMinute, { buttons: ['OK'] });
    // Waits to be talked to (magic_rock.js 669-673), or for a trip into the house and back.
    homeRockStep('give_minute');
    run.data.rockTalk = false;
    const made = hr.made;
    await until(t, () => run.data.rockTalk || hr.made !== made, { help: () => { run.data.rockTalk = true; } });
    if (run.data.rockTalk) break;
    // Back on the street the rock is made again and calls the player: the location's current_step is
    // still choose_skill, so it asks again (newxp_house_exterior.js 9-18; magic_rock.js onPlayerEnter
    // 1017-1026 waits 1 s on the house exterior, then callToNewxpPlayer 469-475).
    await sleep(t, 1000);
    if (run.data.rockTalk) break;
    homeRockStep('choose_skill');
    answer = await chooseSkill();
  }
  homeRockStep('take_pick');
  await homeRockTalk(t, LINES.takePick, { buttons: ['OK'] });
  const skill = await skillChooser(t);
  engine.grantSkill(skill.id);
  giveFinished(engine, skill.quest);
  save.skill = skill.id;
  engine.save();
  engine.updateHud();
  homeRockStep('good_choice');
  await homeRockTalk(t, LINES.goodChoice, { buttons: ['OK'], vars: { skill: skill.name } });
  return 'skill';
}

/** quests_give_finished: done with no rewards; the chain offer still follows (onComplete_custom). */
function giveFinished(engine, questId) {
  const qs = engine.questState;
  const def = getQuestCatalog()[questId];
  if (!qs || !def || qs.completed.includes(questId)) return false;
  if (!qs.active[questId]) assignQuest(qs, questId, { ignorePrereq: true });
  completeQuest(qs, questId, null);
  for (const next of def.chainOffers || []) enqueueQuestOffer(qs, next);
  engine.setData('newxpLast', `given_finished:${questId}`);
  return true;
}

/** The first walk line at or below y at x (street platforms). */
function groundBelow(engine, x, y) {
  let best = null;
  for (const pl of engine.platforms || []) {
    if (x < Math.min(pl.x1, pl.x2) || x > Math.max(pl.x1, pl.x2)) continue;
    const sy = pl.y1 + ((x - pl.x1) / ((pl.x2 - pl.x1) || 1)) * (pl.y2 - pl.y1);
    if (sy >= y - 20 && (best == null || sy < best)) best = sy;
  }
  return best ?? y;
}

/* ------------------------------------------------------------------ */
/* Stage: skill (practice street)                                       */
/* ------------------------------------------------------------------ */

async function runSkill(t) {
  const engine = engineRef;
  hud(HOME_PRACTICE_HUD);
  const skill = firstSkill(save.skill) || FIRST_SKILLS[0];
  if (!skill.street || !engine.streetExists(skill.street)) {
    engine.pushActivity(`${skill.name}: the practice place is lost, so straight on to the Island.`);
    return 'island';
  }
  await engine.enter(skill.street, { spawnX: PRACTICE_ARRIVAL.x, spawnY: PRACTICE_ARRIVAL.y, quiet: true, bypassFeatureGates: true });
  fadeIn();
  alive(t);
  const street = engine.street;
  const boxes = street?.boxes || [];
  const box = (id) => boxes.find((b) => b.id === id);
  // Signs and walls the location script broadcast (wall_off, sign*, lotion).
  // (Only the deco/wall events: a few carry broken client-side activity text.)
  const SAFE = new Set(['deco_show', 'deco_hide', 'wall', 'plat', 'flag_set', 'flag_has_exit', 'flag_clear']);
  const fireSafe = (ev) => {
    const actions = street?.events?.[ev];
    if (Array.isArray(actions) && actions.every((a) => SAFE.has(a.type))) locationEventsApi.fire(engine, ev);
  };
  const ak = skill.id === 'animalkinship_1' && engine.streetTsid === SKILLQUEST_AK_TSID;
  if (ak) {
    // skillquest_ak.js: wall_off after 1 s; the signs and animals come from the event boxes (G290).
    run.data.ak = { ...createAkState(), animals: {}, inBox: new Set() };
    const mine = run.data.ak;
    setTimeout(() => { if (run?.data?.ak === mine) fireSafe('wall_off'); }, AK_WALL_OFF_MS);
    islandSigns(engine, AK_SIGNS, { follow: true });
  } else {
    for (const ev of ['wall_off', 'sign1', 'sign2', 'sign3', 'sign4', 'lotion', 'wateringcan_on', 'bottom1', 'bottom2', 'bottom3']) fireSafe(ev);
  }
  // The practice tool waiting on the street (createItemStack in reset()).
  const groundAt = (x, y) => groundBelow(engine, x, y);
  const { place: toolRows, carried: toolCarried } = practiceToolToPlace(skill.id, save.trainingTaken, (cls) => countItem(engine.inv, cls));
  for (const tool of toolRows) {
    addPickup(engine, tool.id, tool.classTsid, tool.count, tool.x, groundAt(tool.x, tool.y), (row) => {
      if (!save.trainingTaken.includes(row.id)) save.trainingTaken.push(row.id);
      engine.save();
      fireSafe(tool.off);
    });
  }
  // A tool already in the pack has nothing to point at: its sign stays down.
  if (toolCarried) {
    if (ak) run.data.ak.toolCarried = true;
    else fireSafe(PRACTICE_TOOLS[skill.id].off);
  }
  if (ak) akSideTable(engine);
  // skillquest_ezc_v2.js reset(): the food on the three counters (G682).
  if (skill.id === 'ezcooking_1') {
    for (const food of EZ_FOOD) {
      const at = practiceScreen(EZ_COOKIN_TSID, food.x, food.y);
      if (save.trainingTaken.includes(food.id)) continue;
      addPickup(engine, food.id, food.classTsid, food.count, at.x, groundAt(at.x, at.y), (row) => {
        if (!save.trainingTaken.includes(row.id)) save.trainingTaken.push(row.id);
        engine.save();
      });
    }
  }
  // flamingo_talk1: the flamingo pops in to say hello.
  const fl = makeNpc(engine, 'flamingo', 370, groundAt(370, 880), { register: true });
  run.npcs.push(fl);
  fl.face(-1);
  setStep('practice_hello');
  await until(t, () => P()?.onGround);
  await sleep(t, 1000);
  await talk(t, fl, skill.practice, { buttons: [skill.reply] });
  fl.moveTo(2750, fl.y - 200, 500, 'fly').then(() => { fl.sprite.visible = false; if (fl.target) engine.unregister(fl.target); });
  setStep('practice');
  const finish = box(skill.finishBox) || { x: (street?.bounds ? street.bounds.r - street.bounds.l : 3400) - 300, y: 900, w: 200, h: 800 };
  engine.toast(`Practise ${skill.name}, then head right to the EXIT.`, 4000);
  if (ak && auto) await akAutoplay(t, engine, fireSafe);
  // EZ Cooking: what the food is for, in place of the street's lost hint signs (js/practice-streets.js
  // ezCookinHint; a Lazy Salad made here is skillquest_ezc_v2.js items_added lazy_salad). A hint only.
  const ez = skill.id === 'ezcooking_1';
  const saladsBefore = ez ? countItem(engine.inv, 'lazy_salad') : 0;
  let ezSalad = false;
  let ezShown = '';
  const ezTick = () => {
    ezSalad ||= countItem(engine.inv, 'lazy_salad') > saladsBefore;
    const text = ezCookinHint({ taken: (id) => save.trainingTaken.includes(id) || (id === 'knife_and_board' && toolCarried), salad: ezSalad });
    if (text !== ezShown) {
      ezShown = text;
      instruction(text);
    }
  };
  await until(t, () => {
    if (ak) akTick(engine, fireSafe);
    if (ez) ezTick();
    return inBox(finish, P().x, P().y);
  }, { help: () => place(finish.x, finish.y - 20) });
  if (ez) clearInstruction();
  return 'island';
}

/* ------------------------------------------------------------------ */
/* skillquest_ak: the practice animals (js/skillquest-ak.js, G290)      */
/* ------------------------------------------------------------------ */

/** The Side Table the lotion stands on (js/skillquest-ak.js AK_SIDE_TABLE, G298): scenery, as a stack with no verbs. */
function akSideTable(engine) {
  const bounds = engine.street?.bounds;
  const plat = AK_SIDE_TABLE.platform;
  const top = sourceToStreet(bounds, (plat.x1 + plat.x2) / 2, plat.y);
  const floor = groundBelow(engine, top.x, top.y + 25);
  const at = akSideTablePlacement(floor + (bounds?.t ?? 0));
  const spr = new engine.PIXI.Sprite(textureFromUrl(AK_SIDE_TABLE.art));
  anchorBottomCentre(spr, 'deco');
  spr.x = top.x;
  spr.y = floor + 2;
  spr.width = at.width;
  spr.height = at.height;
  spr.zIndex = 26;
  spr.eventMode = 'none';
  engine.entityLayer.addChild(spr);
  run.fixtures.push(spr);
  engine.setData('newxpAkTable', `${Math.round(spr.x)},${Math.round(floor)},${at.width}x${at.height}`);
}

/** QA trail on the canvas (data-newxp-ak): what the practice street did, in order. */
function akLog(engine, what) {
  const ak = run?.data?.ak;
  if (ak) (ak.log ||= []).push(what);
  engine.setData('newxpAk', (ak?.log || [what]).slice(-16).join(','));
}

/** The rebuilt Collision-triggered Event Boxes (enter edge), then the signs. */
function akTick(engine, fireSafe) {
  const ak = run?.data?.ak;
  const p = P();
  if (!ak || !p) return;
  for (const box of AK_EVENT_BOXES) {
    if (!inHitBox(box, p.x, p.y)) {
      ak.inBox.delete(box.id);
      continue;
    }
    if (ak.inBox.has(box.id)) continue;
    ak.inBox.add(box.id);
    for (const ev of box.events) {
      const classId = akAnimalForEvent(ev);
      if (classId) akSpawn(engine, classId);
      else if (ev !== 'lotion' || !ak.toolCarried) fireSafe(ev);
    }
  }
  syncSigns(engine);
}

function akFrames(engine, classId) {
  const t = engine.textures || {};
  if (classId === 'npc_piggy') return (t.piggyWalk?.frames || []).slice(0, 8);
  if (classId === 'npc_chicken') return (t.chickenWalk?.frames || []).slice(0, 6);
  return (t.butterfly?.frames || []).slice(0, 12);
}

/**
 * spawnChicken / spawnPiggy / spawnButterfly (skillquest_ak.js 227-250):
 * once per visit, createItemStackWithPoof at the location target (proto_puff,
 * PROTO_PUFF, the stack fading in), a fresh animal (reset() made new ones),
 * and its bubble 2 s later for 5 s.
 */
function akSpawn(engine, classId) {
  const ak = run?.data?.ak;
  const def = AK_ANIMALS[classId];
  if (!ak || !def || ak.spawned[classId]) return null;
  ak.spawned[classId] = true;
  const { PIXI } = engine;
  const at = sourceToStreet(engine.street?.bounds, def.x, def.y);
  const frames = akFrames(engine, classId);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  const scale = classId === 'npc_piggy' ? 0.97 : 0.7;
  // On its feet, turning about its own middle (js/sprite-feet.js; a flier hangs from its centre).
  if (def.airborne) spr.anchor.set(0.5, 0.5);
  else standOnFeet(spr);
  spr.baseScale = scale;
  spr.scale.set(scale);
  spr.animationSpeed = def.airborne ? 0.25 : 0.13;
  spr.zIndex = def.airborne ? 40 : 20;
  spr.x = at.x;
  spr.y = def.airborne ? at.y : groundBelow(engine, at.x, at.y - 20);
  spr.alpha = 0;
  spr.play();
  engine.entityLayer.addChild(spr);
  const textures = engine.textures || {};
  const playOnce = (key, n, walkKey, walkN, speed) => (durationMs = 0) => {
    const actionFrames = (textures[key]?.frames || []).slice(0, n);
    if (!actionFrames.length || spr.destroyed) return;
    spr.textures = actionFrames;
    spr.loop = false;
    spr.animationSpeed = durationMs > 0 ? Math.min(0.3, Math.max(0.025, actionFrames.length / (60 * (durationMs / 1000)))) : 0.18;
    spr.gotoAndPlay(0);
    spr.onComplete = () => {
      if (spr.destroyed) return;
      spr.loop = true;
      spr.textures = (textures[walkKey]?.frames || []).slice(0, walkN);
      spr.animationSpeed = speed;
      spr.gotoAndPlay(0);
      spr.onComplete = null;
    };
  };
  if (classId === 'npc_piggy') {
    spr.playPet = playOnce('piggyNibble', 10, 'piggyWalk', 8, 0.13);
    spr.playNibble = spr.playPet;
  } else if (classId === 'npc_chicken') {
    spr.playSqueeze = playOnce('chickenPeck', 6, 'chickenWalk', 6, 0.12);
  }
  const target = engine.register({
    classId,
    label: def.label,
    sprite: spr,
    airborne: Boolean(def.airborne),
    state: createAnimalState(classId),
    akAnimal: true,
  });
  const h = spr.height || 0;
  const row = { classId, sprite: spr, target, baseX: at.x, baseY: spr.y, vx: classId === 'npc_piggy' ? 0.45 : -0.5, phase: 0, poofAt: Date.now(), gone: false };
  ak.animals[classId] = row;
  engine.playSound('PROTO_PUFF', { volume: 0.5 });
  playPoofIn(PIXI, { layer: engine.fxLayer || engine.entityLayer, x: spr.x, bottom: def.airborne ? spr.y + h / 2 : spr.y, itemH: h });
  setTimeout(() => {
    if (run?.data?.ak !== ak || row.gone || spr.destroyed) return;
    engine.say(target, def.bubble, AK_BUBBLE.durationMs);
  }, AK_BUBBLE.delayMs);
  akLog(engine, `spawn:${classId}`);
  return row;
}

/** Each frame: the poof-in fade, a short wander (the source animals walk about), the butterfly's flutter. */
function akStep(dtMs) {
  const ak = run?.data?.ak;
  if (!ak) return;
  for (const row of Object.values(ak.animals)) {
    const spr = row.sprite;
    if (row.gone || !spr || spr.destroyed) continue;
    spr.alpha = poofInAlpha(Date.now() - row.poofAt);
    row.phase += dtMs / 1000;
    if (row.classId === 'npc_butterfly') {
      spr.x = row.baseX + Math.sin(row.phase * 0.6) * 24;
      spr.y = row.baseY + Math.sin(row.phase * 1.3) * 10;
      continue;
    }
    if (!spr.loop) continue; // mid squeeze / pet / nibble
    spr.x += row.vx * (dtMs / 16.7);
    if (spr.x > row.baseX + 70) row.vx = -Math.abs(row.vx);
    if (spr.x < row.baseX - 70) row.vx = Math.abs(row.vx);
    spr.scale.x = (row.vx < 0 ? -1 : 1) * Math.abs(spr.baseScale || spr.scale.x);
  }
}

/** eventScriptEventFired (skillquest_ak.js 103-143): what a successful verb sets off, 2.5 s later. */
function akVerb(engine, cls, verb) {
  const ak = run?.data?.ak;
  if (!ak || !AK_ANIMALS[cls]) return;
  akLog(engine, `verb:${cls}:${verb}`);
  const alive = (classId) => Boolean(ak.animals[classId] && !ak.animals[classId].gone);
  const r = akVerbReaction(ak, verb, alive);
  if (!r) return;
  akLog(engine, `${verb}:${r.poof || ''}:${r.event || ''}`);
  setTimeout(() => {
    if (run?.data?.ak !== ak) return;
    if (r.poof) akPoofOut(engine, r.poof);
    if (r.event) fireStreetEvent(engine, r.event);
  }, AK_POOF_OUT.delayMs);
}

/** deleteWithPoof(20, 100) (items/item.js 490-510): the puff, PROTO_PUFF, and gone 200 ms later. */
function akPoofOut(engine, classId) {
  const ak = run?.data?.ak;
  const row = ak?.animals[classId];
  if (!row || row.gone) return;
  row.gone = true;
  deleteWithPoof(engine, row.sprite, AK_POOF_OUT.dx, AK_POOF_OUT.dy);
  setTimeout(() => {
    if (run?.data?.ak !== ak) return;
    engine.unregister(row.target);
    akLog(engine, `gone:${classId}`);
  }, AK_POOF_OUT.deleteMs);
}

/** &newxpautoplay=1: walk the boxes and do each verb the signs ask for. */
async function akAutoplay(t, engine, fireSafe) {
  const ak = run?.data?.ak;
  if (!ak) return;
  const tick = () => akTick(engine, fireSafe);
  // Real time (sleep() caps at 300 ms in autoplay), so the poofs and bubbles play out on screen.
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)).then(() => alive(t));
  const visit = async (box) => {
    place(box.x, box.y - 20);
    await until(t, () => { tick(); return ak.inBox.has(box.id); });
    await wait(2600);
  };
  // game.js isScreenFxBlocking stops a verb under these screens.
  const awardUp = () => typeof document !== 'undefined' && ['award-screen', 'new-day-screen', 'screen-transition'].some((id) => {
    const el = document.getElementById(id);
    return Boolean(el && !el.hidden && el.classList.contains('is-visible'));
  });
  const heard = (classId, verbId) => (ak.log || []).filter((x) => x === `verb:${classId}:${verbId}`).length;
  // An award screen popping up can stop a verb, so each one is tried until its success event comes.
  const doVerb = async (classId, verbId) => {
    const before = heard(classId, verbId);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const row = ak.animals[classId];
      if (!row || row.gone) return false;
      await until(t, () => !awardUp() && !engine.currentAction);
      place(row.sprite.x - 60, AK_ANIMALS[classId].airborne ? row.sprite.y + 60 : row.sprite.y - 10);
      await wait(300);
      const verb = (engine.targetVerbs(row.target) || []).find((v) => v.id === verbId && v.enabled !== false);
      if (!verb) {
        akLog(engine, `autoplay:no-${verbId}`);
        await wait(700);
        continue;
      }
      akLog(engine, `do:${verbId}:${engine.beginVerb(row.target, verb) ? 'ok' : 'busy'}`);
      await until(t, () => { tick(); return !engine.currentAction; });
      await wait(500);
      if (heard(classId, verbId) > before) return true;
    }
    return false;
  };
  const [chicken, pig, lotion, butterfly] = AK_EVENT_BOXES;
  await visit(chicken);
  await doVerb('npc_chicken', 'squeeze');
  await doVerb('npc_chicken', 'squeeze');
  await wait(3200);
  await visit(pig);
  await doVerb('npc_piggy', 'pet');
  await doVerb('npc_piggy', 'nibble');
  await wait(3200);
  await visit(lotion);
  const bottle = run.pickups.find((row) => row.classTsid === 'butterfly_lotion' && !row.picked);
  if (bottle) pickUp(engine, bottle);
  await wait(1500);
  await visit(butterfly);
  await doVerb('npc_butterfly', 'massage');
  await doVerb('npc_butterfly', 'milk');
  await wait(3200);
}

/* ------------------------------------------------------------------ */
/* Stage: island (Gentle Island)                                         */
/* ------------------------------------------------------------------ */

function questCtx(engine) {
  return { inv: engine.inv, pc: engine.pc, level: engine.pc.level, skills: engine.learnedSkills, addItem, removeItem, countItem, now: Date.now() };
}

async function runIsland(t) {
  const engine = engineRef;
  hud({});
  if (!GENTLE_ISLAND_TSIDS.includes(engine.streetTsid) && save.island !== 'exited') {
    await engine.enter(ISLAND_ARRIVAL.tsid, { spawnX: ISLAND_ARRIVAL.x, spawnY: ISLAND_ARRIVAL.y, quiet: true, bypassFeatureGates: true });
  }
  fadeIn();
  alive(t);
  // The rest is event driven: islandEnter / islandTick.
  islandEnter(engine);
  await until(t, () => save.stage !== 'island' || save.status !== 'active', { every: 400 });
  return null;
}

function rockOnSurveyors(engine) {
  if (!run || run.data.rock || engine.streetTsid !== GENTLE_ISLAND.surveyors_stroll) return run?.data.rock || null;
  const ground = groundBelow(engine, 560, 700);
  const rock = makeNpc(engine, 'rock', 560, ground, { register: true, classId: 'newxp_rock', subtitle: 'Reading' });
  rock.face(-1);
  run.npcs.push(rock);
  run.data.rock = rock;
  return rock;
}

function islandEnter(engine) {
  if (!run || save.stage !== 'island') return;
  const tsid = engine.streetTsid;
  // Called from onStreetEnter and the stage runner: once per street visit.
  if (run.data.enteredTsid === tsid && run.data.rock && !run.data.rock.sprite.destroyed) return;
  run.data.enteredTsid = tsid;
  engine.setData('newxpIsland', save.island);
  if (GENTLE_ISLAND_TSIDS.includes(tsid) && run.data.scriptsTsid !== tsid) {
    run.data.scriptsTsid = tsid;
    islandStreetScripts(engine);
  }
  if (tsid === GENTLE_ISLAND.progress_way) {
    // The street spirit is the cheap bag vendor; if none spawned, a stall stands in.
    setTimeout(() => {
      if (!run || engine.streetTsid !== GENTLE_ISLAND.progress_way || run.data.stall) return;
      if ((engine.interactables || []).some((it) => String(it.classId || '').startsWith('street_spirit'))) return;
      const { PIXI } = engine;
      const stall = new PIXI.Container();
      const g = new PIXI.Graphics();
      g.roundRect(-60, -90, 120, 90, 8).fill(0x8a5a2e);
      g.roundRect(-70, -112, 140, 26, 6).fill(0xe9c46a);
      stall.addChild(g);
      stall.addChild(kit.icon(PIXI, 'bag_generic', 0, -40));
      stall.addChild(kit.label(PIXI, 'Cheap Bags', 0, -99, { size: 13, fill: 0x5b3a00 }));
      stall.x = 2300;
      stall.y = groundBelow(engine, 2300, 600);
      stall.zIndex = 22;
      run.data.stall = registerFixture(engine, stall, 'newxp_bag_vendor', 'Cheap Bag Vendor', { subtitle: 'Bags, cheap' });
    }, 900);
  }
  if (tsid === GENTLE_ISLAND.surveyors_stroll) {
    const rock = rockOnSurveyors(engine);
    if (save.island === 'arrive' && !islandBusy) islandRockScript(engine, token, rock);
  }
}

async function islandRockScript(engine, t, rock) {
  islandBusy = true;
  try {
    setStep('island_rock');
    await sleep(t, 2000);
    // Back to Gentle Island (js/newxp-replay.js): a player who already holds bags, or did the bag
    // quest on an earlier try, skips it: no 978 currants, no bags, the quest given finished.
    const plan = save.replay ? replayPlan(engine) : null;
    if (plan && plan.bagQuest !== 'run') {
      await talk(t, rock, REPLAY_TEXT.rockBagsHeld, { buttons: ['Great'] });
      setFlag('currants_revealed');
      islandHud(engine);
      if (plan.bagQuest === 'given_finished') giveFinished(engine, 'buy_two_bags');
      save.island = 'bags_done';
      engine.save();
      engine.updateHud();
      engine.setData('newxpLast', `replay:bags_${plan.bagQuest}`);
      setStep('bags_held');
      return;
    }
    const skill = firstSkill(save.skill) || FIRST_SKILLS[0];
    await talk(t, rock, LINES.islandHello, { choices: [{ label: 'Yes, I need some bags', value: 'give-quest' }], vars: { skill: skill.name } });
    await vog(t, LINES.watchThis);
    const ans = await talk(t, rock, LINES.explainQuest, { choices: [{ label: 'Currants? What are currants?', value: 'explain-currants' }] });
    if (ans) await vog(t, LINES.currants);
    // revealCurrants: the counter appears (callout), then +978.
    setFlag('currants_revealed');
    islandHud(engine);
    pointAt('currants', { ms: 3000, keep: false });
    await sleep(t, 2000);
    // G948: paid once. The flag goes into the save in the same tick (setFlag saves), so a reload
    // before save.island moves on replays the talk, not the 978, and the site credits the 978 from
    // the flag (G942 gap A14: they came out of a new character's budget and were taken if it was spent).
    if (!hasFlag('island_currants')) {
      engine.pc.currants = (Number(engine.pc.currants) || 0) + ISLAND_CURRANTS;
      setFlag('island_currants');
      noteCurrants(engine.pc, ISLAND_CURRANTS, 'gift', { l: 'Your first currants' });
      engine.floatText(P().x, P().y - 90, `+${ISLAND_CURRANTS} currants`, '#ffe28a');
      engine.playSound('QUOIN_CURRANTS', { volume: 0.4 });
      engine.updateHud();
    }
    await sleep(t, 4000);
    await talk(t, rock, LINES.shortChange, { buttons: ['Thanks'] });
    await vog(t, LINES.thatWasQuest);
    // giveQuest: buy_two_bags straight into the log.
    const res = acceptOffer(engine.questState, 'buy_two_bags', questCtx(engine));
    engine.setData('newxpLast', `accept:buy_two_bags:${res.reason}`);
    engine.playSound('QUEST_ADDED', { volume: 0.6 });
    engine.pushActivity(LINES.questLogHint);
    engine.toast(LINES.questLogHint, 4000);
    save.island = 'quest_given';
    reminderAt = Date.now() + BAG_REMINDER_MS;
    engine.save();
    engine.updateHud();
    await sleep(t, 2000);
    say(rock, LINES.goodLuck, 3000);
    setStep('find_bags');
    if (auto) autoIslandTour(engine, t).then(() => autoBags(engine, t)).catch(() => {});
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp island', err);
  } finally {
    islandBusy = false;
  }
}

/**
 * The cheap bag vendor (Progress Way): Generic Bags at the rock's "about 500", or for what you
 * have left once you are short of that (newxp.js cheapBagPrice, live report 218). The price is
 * read each time the shelf draws or a bag is bought, so it follows your purse.
 */
function bagShopProfile(engine = null) {
  const price = () => (engine?.pc && engine.questState?.active?.buy_two_bags ? cheapBagPrice(engine.pc.currants, bagsBought(engine)) : CHEAP_BAG_PRICE);
  return {
    key: 'newxp_bags',
    id: 'street_spirit_bags',
    badge: 'B',
    color: 0xc79a4a,
    label: 'Cheap Bag Vendor',
    desc: 'Bags, cheap.',
    // She buys nothing back: Glitch's Bag Vendor (catalog_stores.js 1573-1580, store 24: Generic Bags
    // at 500, buy_multiplier 0; inc_stores.js storeSell 301-307 "You can't sell that item."). At 0.66
    // she paid 594 (round(900 x 0.66), bag_generic base_cost) for a bag she sold for 500, a loop.
    buyMultiplier: 0,
    offers: [{ classTsid: 'bag_generic', label: 'Generic Bag', get cost() { return price(); }, get buyPrice() { return price(); } }],
  };
}

const bagsBought = (engine) => Number(engine.questState?.active?.buy_two_bags?.progress?.generic_bag_purchased) || 0;
const questDone = (engine, id) => (engine.questState?.completed || []).includes(id);

/**
 * How many bags the quest still wants, the way the original client said it
 * after each purchase (QuestQueue.as 142-181: the quest's title and
 * "Purchase a Generic Bag (1/2)" for four seconds, COMPLETE_QUEST_REQUIREMENT,
 * and "Quest Progress: ..." in the local log). Shown after each bag bought,
 * and again after the Progress Way gate's "You haven't bought your bags"
 * (a departure: the source said only that line there, and players with one
 * bag read it as a bug). Null when the quest isn't running.
 */
function bagProgress(engine, { sound = true } = {}) {
  const def = getQuestCatalog().buy_two_bags;
  const req = def?.requirements?.find((r) => r.name === 'generic_bag_purchased');
  const done = questDone(engine, 'buy_two_bags');
  if (!def || !req || (!done && !engine.questState?.active?.buy_two_bags)) return null;
  const q = questQueueLine(def.title, req.desc, done ? req.num : bagsBought(engine), req.num);
  engine.toast(`${q.title}: ${q.line}`, 4000);
  if (sound) engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  engine.pushActivity(`Quest Progress: ${q.title}. ${q.line}`);
  engine.setData('newxpBagProgress', q.line);
  return q;
}

async function autoBags(engine, t) {
  try {
    await engine.enter(GENTLE_ISLAND.progress_way, { spawnX: 2300, quiet: true, bypassFeatureGates: true });
    alive(t);
    const pc = engine.pc;
    if ((pc.currants || 0) < CHEAP_BAG_PRICE * BAGS_NEEDED) pc.currants = CHEAP_BAG_PRICE * BAGS_NEEDED;
    for (let i = 0; i < BAGS_NEEDED; i++) {
      pc.currants -= CHEAP_BAG_PRICE;
      noteCurrants(pc, -CHEAP_BAG_PRICE, 'vendor', { c: 'bag_generic', n: 1 });
      addItem(engine.inv, 'bag_generic', 1);
      engine.refreshPack();
      // The vendor's own event, so the managed quest advances the normal way.
      engine.achievement?.('vendor_bought:bag_generic', 1);
      await sleep(t, 300);
    }
    engine.updateHud();
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp bags', err);
  }
}

async function afterBags(engine, t) {
  islandBusy = true;
  try {
    // Wait for the turn-in award screen (and any shop) to close.
    const awardOpen = () => {
      const a = document.getElementById('award-screen');
      return Boolean(a && !a.hidden && a.getClientRects().length);
    };
    await until(t, () => !awardOpen() && !engine.questDialogueOpen() && !engine.shopOpen(), { every: 300 });
    // buy_two_bags onComplete_custom, then revealImagination/openImagination:
    // the source opened the iMG menu on its "go home" callout; here the Home
    // panel opens on Teleport home.
    await vog(t, LINES.backAndForth);
    if (!engine.homeOwned?.()) engine.grantHome?.(save.homeStyle || 'meadow');
    save.island = 'go_home';
    engine.save();
    engine.setData('newxpIsland', save.island);
    setStep('go_home');
    openHomePanel(engine);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp after bags', err);
  } finally {
    islandBusy = false;
  }
}

/** The Home panel (#home-btn), standing in for the source iMG menu's go-home callout. */
function openHomePanel(engine) {
  const panel = document.getElementById('home-panel');
  if (panel && !panel.hidden) return;
  document.getElementById('home-btn')?.click();
  if (auto) {
    setTimeout(() => document.querySelector('#home-panel [data-home-action="teleport"]')?.click(), 400);
  }
}

/**
 * home.js (is_postnewxp) → magic_rock.js give-skill-learning → home.js
 * closedImaginationMenu / closedImaginationMenu2 → checkSideStreetsConvo
 * (force_bye) → remind-img → giveQuests. The remake grants the Skill
 * Learning card to every save, so the gift is the talk alone.
 */
async function homeWrapUp(engine, t) {
  islandBusy = true;
  try {
    setStep('home_gift');
    await sleep(t, 2000);
    const p = P();
    // #1585: kept in run.data.homeRock, so a trip into the house and back brings it again (homeRockTick).
    startHomeRock('wrap', 'home_gift');
    if (engine.streetTsid === HOME_STREET_TSID) makeHomeRock(engine, Math.min((p?.x || 250) + 240, (engine.street?.bounds?.r || 1500) - 80), engine.groundY);
    await homeRockTalk(t, LINES.homeGift, { buttons: ['Nice'] });
    const studying = document.getElementById('study-chip')?.hidden === false;
    if (!studying) {
      homeRockStep('skill_brain');
      await homeRockTalk(t, LINES.skillBrain, { buttons: ['Will do'] });
      // open-skills: the Skills panel; the rock carries on when it closes.
      const panel = () => document.getElementById('skills-panel');
      if (!auto) document.getElementById('skills-btn')?.click();
      await sleep(t, 300);
      await until(t, () => !panel() || panel().hidden, { every: 300 });
    }
    homeRockStep('well_kid');
    await homeRockTalk(t, LINES.wellKid, { buttons: ['OK'] });
    await homeRockTalk(t, LINES.chapterBye, { buttons: ['Bye'] });
    await sleep(t, auto ? 300 : 4000);
    await vog(t, LINES.whenReady);
    save.island = 'home_done';
    engine.save();
    engine.setData('newxpIsland', save.island);
    setStep('leave_offer');
    homeRockStep('offer');
    offerLeave(engine, t);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp home', err);
  } finally {
    islandBusy = false;
  }
}

/** home.js giveQuests: quests_offer('leave_gentle_island'). */
function offerLeave(engine, t) {
  const def = getQuestCatalog().leave_gentle_island;
  if (!def || save.island !== 'home_done') return;
  const pages = talkPages(def.offer, {}, 'OK');
  engine.offerQuestDialogue({
    title: def.title,
    kicker: 'Magic Rock',
    beats: pages.map((p) => ({ text: p.text.replace(/<[^>]+>/g, ''), response: p.button })),
    acceptLabel: 'I’ll find it',
    // G255: leave_gentle_island has no onStarted: one button (quest.js get_status 1119-1124).
    // Closed unanswered, talking to the rock offers it again.
    declinable: false,
    onAccept: () => {
      acceptOffer(engine.questState, 'leave_gentle_island', questCtx(engine));
      save.island = 'leaving';
      engine.save();
      engine.setData('newxpIsland', save.island);
      engine.toast('Find the way off Gentle Island: Progress Way, then Gentle Island Exit.', 4000);
      if (auto) autoLeave(engine, t);
    },
  });
  if (auto) setTimeout(() => engine.acceptOpenOffer(), 300);
}

async function autoLeave(engine, t) {
  try {
    // From the home street, Return to Ur first (back to the remembered island street).
    if (engine.homeContext?.().inHome) {
      document.getElementById('home-btn')?.click();
      await sleep(t, 300);
      document.querySelector('#home-panel [data-home-action="return"]')?.click();
      await until(t, () => !engine.homeContext?.().inHome, { every: 300 });
      await sleep(t, 600);
    }
    await engine.enter(GENTLE_ISLAND.exit, { spawnX: 5600, quiet: true, bypassFeatureGates: true });
    alive(t);
    place(ISLAND_BOXES.gentle_island_exit.x, ISLAND_BOXES.gentle_island_exit.y - 40);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp leave', err);
  }
}

/* ------------------------------------------------------------------ */
/* Exits with a way out (G401)                                          */
/* ------------------------------------------------------------------ */

/**
 * G401 (Austin 2026-10-28, stranded on Rappam Rolls after the tutorial): an exit only counts when its
 * roads lead back to the starting street. The remake opens most of Ur through street projects (a road
 * into a street still being built stays closed: js/street-jobs.js roadClosure), while newxp_exits is from
 * a world whose roads were all built, so on a fresh world 100 of the 115 drops were pockets with every
 * signpost closed ("still under construction"), and a new player has no Teleportation for the Map.
 * `graph` is the street graph (js/street-graph.js: signposts and doors, the closed roads out, R11 G969;
 * a door into a street under construction is closed too, as Glitch locked it, inc_jobs.js
 * jobs_modify_connections), walked without keyed doors (a new player holds no keys); `start` the
 * street the open world grows from (Hechey Track: its roads are never closed).
 */
export function exitLeadsHome(tsid, graph, start = DEFAULT_START) {
  const g = (t) => { const s = String(t || ''); return s.startsWith('L') ? `G${s.slice(1)}` : s; };
  const from = g(tsid);
  const home = g(start);
  if (!from || !graph) return false;
  if (from === home) return true;
  return reachableStreets(graph, { starts: [from], keyed: false }).has(home);
}

/**
 * player.js teleportHome's pick, kept to exits with a way out; the starting street when none has one,
 * with no spot (G913: game.js enterStreet stands you on its arrival, js/street-arrival.js; a drop at
 * x 0, mid-street, came down in Hechey Track's pines).
 */
export function pickOpenExit(rng, exists, open) {
  if (!open) return pickNewxpExit(rng, exists);
  return pickNewxpExit(rng, (tsid) => exists(tsid) && open(tsid)) || { sourceTsid: '', tsid: DEFAULT_START, x: null, y: null };
}

/** A predicate for streets a new player can walk out of; null while the roads or the graph are unknown. */
async function exitRoads(engine) {
  // A failed load is tried again next time (loadRoadsFor fetches again).
  const graph = await loadRoadsFor(engine);
  if (!graph || !Array.isArray(engine.query?.('closedRoads', engine))) return null;
  return (tsid) => exitLeadsHome(tsid, graph);
}

/** player.js teleportHome: the source x, dropped in from above (x 0 is mid-street). */
function dropAtExit(engine, exit) {
  const b = engine.street?.bounds;
  if (b && engine.streetTsid === exit.tsid && Number.isFinite(exit.x)) place(Math.max(60, Math.min(b.r - b.l - 60, exit.x - b.l)), 40);
}

/** The tutorial's chrome is down once the island is left: nothing of it holds the avatar on the exit street. */
function unrootForExit() {
  rooted = false;
  if (!ui) return;
  for (const n of [ui.bubble, ui.card, ui.vog, ui.instr]) n.hidden = true;
  ui.resolve = null;
}

/** player.js teleportHome: choose_one(config.newxp_exits). */
async function leaveIsland(engine) {
  if (!islandExitOpen(save.island)) return;
  const open = await exitRoads(engine);
  if (!islandExitOpen(save.island)) return;
  const exit = pickOpenExit(Math.random, (tsid) => engine.streetExists(tsid), open);
  if (!exit) return;
  save.island = 'exited';
  save.exit = { tsid: exit.tsid, x: exit.x };
  engine.save();
  engine.setData('newxpExit', exit.tsid);
  unrootForExit();
  await fadeOut();
  await engine.enter(exit.tsid, { quiet: true, bypassFeatureGates: true });
  dropAtExit(engine, exit);
  fadeIn();
  islandEnter(engine);
}

let exitBoxBusy = false;
/**
 * newbie_island.js hitBox gentle_island_exit (24-29): the box at the end of Gentle Island Exit, under
 * the down arrow, sends anyone in it to a newxp exit (player.js teleportHome 2041-2045), whether or not
 * the tutorial is running. The tutorial's last step goes through leaveIsland (islandTick); everyone
 * else is just taken off the island, the save left as it is. tutleak: an island step before the
 * leave is pushed back out of the box with what to finish first (exitBoxAction 'held').
 */
let exitHeldAt = 0;
function exitBoxTick(engine) {
  const box = ISLAND_BOXES.gentle_island_exit;
  if (exitBoxBusy || engine.streetTsid !== box.tsid) return;
  const action = exitBoxAction(save);
  if (action === 'held') {
    // tutleak: back out of the box with what to finish first, once per bump (as street4_check).
    const p = P();
    if (!p || !inHitBox(box, p.x, p.y)) return;
    place(p.x - 150, p.y);
    const now = Date.now();
    if (now - exitHeldAt > 4000) {
      exitHeldAt = now;
      engine.toast?.(tutorialHoldLine(save), 4000);
    }
    return;
  }
  if (action !== 'teleport') return;
  const p = P();
  if (!p || !inHitBox(box, p.x, p.y) || islandBusy || engine.busy?.()) return;
  exitBoxBusy = true;
  takeExitBox(engine)
    .catch((err) => console.warn('newxp exit box', err))
    .finally(() => { exitBoxBusy = false; });
}

async function takeExitBox(engine) {
  const from = engine.streetTsid;
  const open = await exitRoads(engine);
  if (engine.streetTsid !== from) return;
  const exit = pickOpenExit(Math.random, (tsid) => engine.streetExists(tsid), open);
  if (!exit) return;
  engine.setData('newxpExit', exit.tsid);
  engine.setData('newxpExitBox', 'teleport');
  await fadeOut();
  await engine.enter(exit.tsid, { quiet: true, bypassFeatureGates: true });
  dropAtExit(engine, exit);
  fadeIn();
}

let strandChecked = '';
let strandRetryAt = 0;
/**
 * G401: a player already left on a street with every road still being built (dropped there before the
 * pick above, or on a world whose roads have closed since) is set down on an exit with a way out, once,
 * when the street is entered or the game reloads there.
 */
async function rescueStranded(engine) {
  const tsid = engine.streetTsid;
  if (!save.exit || tsid !== save.exit.tsid || !(save.status === 'done' || save.island === 'exited')) return false;
  const open = await exitRoads(engine);
  if (!open) return 'unknown';
  if (open(tsid) || engine.streetTsid !== tsid) return false;
  const exit = pickOpenExit(Math.random, (t) => engine.streetExists(t), open);
  if (!exit || exit.tsid === tsid) return false;
  const from = engine.street?.label || 'this street';
  save.exit = { tsid: exit.tsid, x: exit.x };
  engine.save();
  engine.setData('newxpExit', exit.tsid);
  engine.setData('newxpRescued', `${tsid}>${exit.tsid}`);
  unrootForExit();
  await fadeOut();
  await engine.enter(exit.tsid, { quiet: true, bypassFeatureGates: true });
  dropAtExit(engine, exit);
  fadeIn();
  strandChecked = engine.streetTsid;
  engine.toast?.(`The roads out of ${from} are still under construction, so you were set down on ${engine.street?.label || 'a street nearby'}.`, 6000);
  return true;
}

async function finishTutorial(engine, t) {
  islandBusy = true;
  try {
    // Back to Gentle Island: what this player already has, read before On to the Big Time turns in.
    const plan = save.replay ? replayPlan(engine) : null;
    const qs = engine.questState;
    if (!qs.active.leave_gentle_island) acceptOffer(qs, 'leave_gentle_island', questCtx(engine));
    const quest = qs.active.leave_gentle_island;
    if (quest) {
      quest.progress ||= {};
      quest.progress.leave_gentle_island = 1;
      const done = turnInQuest(qs, 'leave_gentle_island', engine.pc, { ...questCtx(engine), force: true });
      if (done.ok) {
        engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
        engine.pushActivity(`Quest complete: ${done.def.title}`);
        engine.updateHud();
        await engine.award(questAwardPayload(done.def, done.rewards || {}));
      }
    }
    alive(t);
    // onComplete_custom: the Greeter Twig, a relic of the Island (on Back to Gentle Island, only
    // to a player who holds none and never finished On to the Big Time).
    if (!plan || plan.twig) {
      await sleep(t, 2000);
      await vog(t, LINES.relic);
      addItem(engine.inv, 'greeter_twig', 1);
      engine.refreshPack();
      await vog(t, LINES.greeterTwig);
    }
    await vog(t, LINES.explore);
    save.status = 'done';
    save.stage = 'done';
    save.doneAt = Date.now();
    engine.save();
    // #2012 (Austin 2026-12-28 Option A): join Global Chat once the player graduates from Gentle Island.
    engine.query?.('groupsOpenChat', 'global', engine);
    teardown(engine);
    replayDone(engine);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp finish', err);
  } finally {
    islandBusy = false;
  }
}

/**
 * Ticket 26 (location.js onPlayerEnter 686-688): with On to the Big Time accepted (or the island's
 * last step left behind), 15 s on any real street sets its flag and the quest turns in. It used to
 * count only on the exit street the island picked, and only while the player stayed there from that
 * same arrival, so walking on, reloading or leaving the island another way never finished it.
 */
function leaveFlagTick(engine, now) {
  const qs = engine.questState;
  if (!qs || leaveFinishing || islandBusy) return;
  // Back to Gentle Island for a player who finished On to the Big Time before skipping: the try
  // still ends with the 15 s (finishTutorial pays nothing twice).
  if (qs.completed?.includes('leave_gentle_island') && !(save.replay && active())) {
    leaveSince = 0;
    return;
  }
  const tutorialLeft = active() && save.stage === 'island' && ['leaving', 'exited'].includes(save.island);
  if (!qs.active?.leave_gentle_island && !tutorialLeft) {
    leaveSince = 0;
    return;
  }
  const counts = leaveFlagStreet({
    tsid: engine.streetTsid,
    instance: Boolean(engine.transientInstance?.()),
    inHome: Boolean(engine.homeContext?.().inHome),
    dead: engine.query?.('isDead', engine) === true,
  });
  if (!counts) {
    leaveSince = 0;
    return;
  }
  if (!leaveSince) leaveSince = now;
  if (now - leaveSince < (auto ? 1500 : LEAVE_FLAG_DELAY_MS) || engine.busy?.()) return;
  leaveSince = 0;
  leaveFinishing = true;
  engine.setData('newxpLeaveFlag', engine.streetTsid);
  const done = () => { leaveFinishing = false; };
  if (tutorialLeft && run) {
    // The tutorial's own ending: the quest, the relic and the wrap-up lines.
    if (save.island !== 'exited') {
      save.island = 'exited';
      save.exit ||= { tsid: engine.streetTsid, x: 0 };
      engine.save();
    }
    finishTutorial(engine, token).finally(done);
    return;
  }
  finishLeaveQuest(engine).finally(done);
}

/** On to the Big Time outside the tutorial's run (a later session, the tutorial state gone): turn in and the relic. */
async function finishLeaveQuest(engine) {
  const qs = engine.questState;
  const plan = active() && save.replay ? replayPlan(engine) : null;
  if (!qs.active.leave_gentle_island) acceptOffer(qs, 'leave_gentle_island', questCtx(engine));
  const quest = qs.active.leave_gentle_island;
  if (!quest) return;
  quest.progress ||= {};
  quest.progress.leave_gentle_island = 1;
  const result = turnInQuest(qs, 'leave_gentle_island', engine.pc, { ...questCtx(engine), force: true });
  if (!result.ok) return;
  engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  engine.pushActivity(`Quest complete: ${result.def.title}`);
  // leave_gentle_island.js onComplete_custom 59-75: the Greeter Twig, a relic of the Island
  // (Back to Gentle Island: only to a player who holds none).
  if (!plan || plan.twig) {
    addItem(engine.inv, 'greeter_twig', 1);
    engine.pushActivity(LINES.relic.replace(/<[^>]+>/g, ''));
  }
  // #770: a tutorial paused off the island with On to the Big Time in its log ends here too.
  if (active() || save.status === 'paused') {
    save.status = 'done';
    save.stage = 'done';
    save.doneAt = Date.now();
    // #2012: auto-join Global Chat when graduating off the island.
    engine.query?.('groupsOpenChat', 'global', engine);
    teardown(engine);
    replayDone(engine);
  }
  engine.refreshPack();
  engine.updateHud();
  engine.save();
  await engine.award(questAwardPayload(result.def, result.rewards || {}));
}

function islandTick(engine, now) {
  if (!run || save.stage !== 'island' || save.status !== 'active') return;
  const p = P();
  if (!p) return;
  const tsid = engine.streetTsid;
  islandHud(engine);
  if (GENTLE_ISLAND_TSIDS.includes(tsid)) islandScriptsTick(engine, now);
  // newbie_island.js street4_check: Progress Way is held until On to the
  // Big Time is accepted (no bags: back 250; bags but not home yet: back 150).
  const gate = ISLAND_BOXES.street4_check;
  const block = tsid === gate.tsid && inHitBox(gate, p.x, p.y) ? street4Check(save.island, questDone(engine, 'buy_two_bags')) : null;
  // One message per bump: walking straight back in re-pushes without stacking VoGs.
  const speak = block && now - (run.data.gateAt || 0) > 4000;
  if (speak) run.data.gateAt = now;
  if (block === 'noBags') {
    place(p.x - 250, p.y);
    if (speak) vog(token, LINES.noBagsYet).then(() => bagProgress(engine, { sound: false })).catch(() => {});
  } else if (block === 'notSoFast') {
    place(p.x - 150, p.y);
    if (speak) vog(token, LINES.notSoFast).then(() => { if (save.island === 'go_home') openHomePanel(engine); }).catch(() => {});
  }
  const exitBox = ISLAND_BOXES.gentle_island_exit;
  if (tsid === exitBox.tsid && inHitBox(exitBox, p.x, p.y) && islandExitOpen(save.island) && !run.data.leaving) {
    run.data.leaving = true;
    engine.setData('newxpExitBox', 'tutorial');
    leaveIsland(engine).finally(() => { if (run) run.data.leaving = false; });
  }
  if (save.island === 'quest_given' && questDone(engine, 'buy_two_bags') && !islandBusy) {
    save.island = 'bags_done';
    engine.save();
  }
  if (save.island === 'bags_done' && !islandBusy && !scriptBusy && !run.data.afterBags) {
    run.data.afterBags = true;
    afterBags(engine, token);
  }
  // home.js playerEnterCallback (is_postnewxp): the rock's wrap-up at home.
  if (save.island === 'go_home' && tsid === HOME_STREET_TSID && !islandBusy && !scriptBusy && !run.data.homeTalk) {
    run.data.homeTalk = true;
    homeWrapUp(engine, token);
  }
  if (save.island === 'quest_given' && now > reminderAt && GENTLE_ISLAND_TSIDS.includes(tsid)) {
    reminderAt = now + BAG_REMINDER_MS;
    engine.pushActivity(LINES.bagReminder);
  }
  engine.setData('newxpBags', bagsBought(engine));
}

/* ------------------------------------------------------------------ */
/* Gentle Island scripts: upgrade quoins, Mappery, signs, side streets  */
/* ------------------------------------------------------------------ */

const hasFlag = (f) => save.flags.includes(f);
function setFlag(f) {
  if (save.flags.includes(f)) return;
  save.flags.push(f);
  engineRef?.save();
  engineRef?.setData('newxpFlags', save.flags.join(','));
}

const onIsland = (engine) => GENTLE_ISLAND_TSIDS.includes(engine.streetTsid);
const islandLive = (engine) => active() && save.stage === 'island' && onIsland(engine);
/** The island stage still runs (on the island or home in the middle of it). */
const islandHeld = () => active() && save.stage === 'island' && save.island !== 'exited';
let scriptBusy = false;

/** newbie_island.js hideUIOnLoad: no map or location until Mappery; Surveyor's Stroll hides currants until the rock's gift. */
function islandHud(engine) {
  const live = islandLive(engine);
  const mapWas = hudHidden.map;
  hudHidden.map = live && !save.upgrades.includes('mappery');
  hudHidden.search = live;
  if (mapWas !== hudHidden.map) engine.refreshWindowLocks?.();
  if (typeof document === 'undefined') return;
  const b = document.body.classList;
  b.toggle('nx-hide-map', hudHidden.map);
  // hideUIOnLoad 'world_map' / 'home_street_visiting': the island map shows only the island.
  b.toggle('nx-island-map', live);
  // Austin 2026-12-20 ("only show them Gentle Island"): home during the island stage too. Glitch had no
  // world map until the tutorial ended (hideUIOnLoad 'world_map'); at home the map kept its region picker,
  // so a new player could browse all of Ur. The home card stays: it is the way back to the island. Both
  // also hide the World and Subway views and the Resource Finder (finder-feature's Find), which reach all of Ur.
  b.toggle('nx-island-world', !live && islandHeld());
  b.toggle('nx-hide-currants', live && engine.streetTsid === GENTLE_ISLAND.surveyors_stroll && save.island === 'arrive' && !hasFlag('currants_revealed'));
}

/** vp_canvas: a black wash over the street at `alpha` (0 clears it). */
function dim(alpha) {
  ensureUi();
  positionBubbles();
  ui.fade.style.opacity = String(alpha);
}

/** A screen point on this street from source coordinates. */
function streetPoint(engine, src) {
  return sourceToStreet(engine.street?.bounds, src.x, src.y);
}

/** Spawn the island event quoins for this street that are still to find. */
function islandQuoins(engine) {
  for (const def of ISLAND_QUOINS) {
    if (def.tsid !== engine.streetTsid || hasFlag(def.event)) continue;
    if (run.quoins.some((q) => q.id === def.id && !q.taken)) continue;
    let at;
    if (def.source) {
      at = streetPoint(engine, def.source);
      at.y -= 30; // the item's registration point is its bottom; the sprite is centred
    } else {
      const ground = groundBelow(engine, def.rebuilt.x, 0);
      at = { x: def.rebuilt.x, y: ground - def.rebuilt.above };
    }
    const amount = def.type === 'qurazy' ? qrazyRewardForLevel(engine.pc.level) : QUOIN_TYPES.xp.baseAmount;
    addQuoin(engine, def.id, at.x, at.y, () => islandQuoinEvent(engine, def), { type: def.type, reach: 110, amount });
  }
}

/** The quoin's location_event_id. */
async function islandQuoinEvent(engine, def) {
  if (hasFlag(def.event)) return;
  setFlag(def.event);
  const t = token;
  scriptBusy = true;
  try {
    engine.setData('newxpLast', `island_event:${def.event}`);
    if (def.event === 'explain_upgrades') {
      // pc_vog, then callout_upgrades: open_img_menu + the upgrades callout.
      await vog(t, ISLAND_LINES.explainUpgrades);
      if (typeof document !== 'undefined') {
        await openUpgradesMenu(t);
      }
      return;
    }
    const hand = islandHand(save.upgrades);
    if (!hand.length) return;
    // imagination_reduce_to_hand, then (2 s later for Mappery) the menu with no close button.
    engine.pc.imagination = reduceToHand(hand, engine.pc.imagination);
    engine.updateHud();
    if (def.event === 'mappery_upgrade') await sleep(t, 2000);
    const id = await islandUpgradeHand(t, hand);
    engine.setData('newxpIslandCard', id);
    await upgradeConfirmed(engine, t, id);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp island quoin', err);
  } finally {
    scriptBusy = false;
  }
}

/**
 * open_img_menu with its upgrades callout: the Imagination menu, an arrow on its Upgrades (I1051). A
 * menu that will not open now: the Upgrades window itself, as before.
 */
async function openUpgradesMenu(t) {
  const tile = () => [...document.querySelectorAll('[data-hub-tile="upgrades"], [data-hub-cloud="upgrades"]')].find((n) => n.getClientRects().length);
  // A street still coming in, or a talk still up, would refuse the menu.
  const since = Date.now();
  await until(t, () => !engineRef.busy?.() || Date.now() - since > 4000);
  if (!tile()) document.querySelector(document.documentElement.dataset.ui === 'classic' ? '.top-bar .hud-img' : '#imagination-btn')?.click();
  await sleep(t, 300);
  if (!tile()) {
    document.getElementById('img-btn')?.click();
    return;
  }
  pointAt('upgrades', { ms: 5000, keep: false });
  if (auto) tile().click();
}

/** newbie_island.js upgradeConfirmed (2 s after the card). */
async function upgradeConfirmed(engine, t, id) {
  if (id === 'mappery') return revealMappery(engine, t);
  const key = ISLAND_CONFIRM[id];
  if (!key) return null;
  await sleep(t, 2000);
  await vog(t, ISLAND_LINES[key]);
  return null;
}

const MAP_ARROW_MS = 5000; // UICalloutView.as display_time's default
/** The small map shows for its arrow (revealMappery; tutorialShowsMap). */
let mapIntro = false;

/** upgradeConfirmed('mappery') → revealMappery → revealMappery2 → calloutMap. */
async function revealMappery(engine, t) {
  setStep('mappery');
  await sleep(t, 2000);
  await vog(t, ISLAND_LINES.mappery);
  // A 0.3 black canvas for a moment, the map and location come on, the minimap callout.
  islandHud(engine);
  dim(0.3);
  // I1051: the small map shows while the arrow points at it (the tutorial hides it otherwise).
  mapIntro = true;
  try {
    pointAt('mini_map', { ms: 3000 });
    await sleep(t, 3000);
  } finally {
    mapIntro = false;
    dim(0);
  }
  await vog(t, ISLAND_LINES.mappery2);
  // calloutMap: the map icon, the hub map opened on Progress Way, the activity line.
  pointAt('icon_map', { ms: MAP_ARROW_MS });
  if (run) run.data.mapHint = true;
  engine.pushActivity(ISLAND_LINES.mapperyActivity);
  setStep('map_progress_way');
  // map_open_delayed only chose where the map opens once the player opens it (NCMsgHandler.as 2931): theirs to
  // press while the arrow is up, then it opens by itself.
  const mapOpen = () => document.getElementById('map-panel')?.hidden === false;
  const shownAt = Date.now();
  await until(t, () => mapOpen() || Date.now() - shownAt >= (auto ? 800 : MAP_ARROW_MS));
  clearInstruction();
  if (engine.streetTsid === GENTLE_ISLAND.progress_way) return null;
  if (!mapOpen()) await engine.openMap(String(engine.street?.hubId || '129'));
  if (typeof document !== 'undefined') document.getElementById('map-panel')?.classList.add('nx-map-progress');
  if (auto) {
    // A street click opens its Set as Destination / Teleport Here menu (G356) and never travels, so
    // autoplay just closes the Map, as a player who has read it would; the tour walks on by itself.
    await sleep(t, 400);
    engine.closeMap?.();
  }
  return null;
}

/** The hint signs' text (the client printed sign_txt over the invisible groddle_sign_blank decos). */
function islandSigns(engine, table = ISLAND_SIGNS, { follow = false } = {}) {
  const street = engine.street;
  if (!street || !run) return;
  run.data.signs = [];
  for (const layer of street.layers || []) {
    const raw = layer.id !== 'middleground' && layer.w > 0 && layer.h > 0;
    for (const deco of layer.decos || []) {
      const sign = table[deco.id];
      if (!sign?.face) continue;
      const pos = raw || /^T_/.test(String(layer.id || '')) ? { x: deco.x, y: deco.y } : sourceToStreet(street.bounds, deco.x, deco.y);
      const h = deco.h || 248;
      const label = new engine.PIXI.Text({
        text: sign.text.replace(/<br>\s*/g, '\n'),
        style: {
          fontFamily: WORLD_FONT_FAMILY,
          fontWeight: '800',
          fontSize: sign.plaque ? 20 : 22,
          fill: 0xffffff,
          align: 'center',
          wordWrap: true,
          wordWrapWidth: Math.max(160, (deco.w || 400) * 0.9),
          dropShadow: { color: 0x5b3a1a, alpha: 1, blur: 0, distance: 3, angle: Math.PI / 3 },
        },
      });
      label.anchor.set(0.5, 0.5);
      label.x = pos.x;
      label.y = pos.y - h / 2;
      label.zIndex = 3;
      label.visible = false;
      engine.entityLayer.addChild(label);
      run.fixtures.push(label);
      run.data.signs.push({ id: deco.id, label, follow: follow ? h / 2 : 0 });
    }
  }
}

/** Above every deco of a layer (deco z values are small whole numbers). */
const SIGN_WORDS_Z = 100000;

/** Follow each sign deco's show/hide (and its fade) from the street's own events. */
function syncSigns(engine) {
  const views = engine.decoViews;
  for (const row of run?.data?.signs || []) {
    if (row.label.destroyed) continue;
    const view = views?.get(row.id);
    row.label.visible = Boolean(view && !view.destroyed && view.visible);
    row.label.alpha = view ? view.alpha : 0;
    // `follow`: the words ride in the deco's own (parallax) layer, centred on it, above every
    // other deco there. The client drew sign_txt inside the sign deco (DecoRenderer.as 287-322)
    // and stacked sign decos on top of their layer (LayerRenderer.as 201-203), so a cover deco
    // on that layer never hid them (report #259: the practice street's blackcover over the hint).
    if (row.follow && row.label.visible && view.parent) {
      if (row.label.parent !== view.parent) {
        view.parent.addChild(row.label);
        row.label.zIndex = SIGN_WORDS_Z;
      }
      row.label.x = view.x;
      row.label.y = view.y - row.follow;
    }
  }
  // QA (data-newxp-signs): each shown sign's deco id tail and label centre in world px.
  const worldOf = (label) => (label.parent && engine.entityLayer && label.parent !== engine.entityLayer
    ? engine.entityLayer.toLocal(label.parent.toGlobal({ x: label.x, y: label.y }))
    : label);
  const shown = (run?.data?.signs || []).filter((row) => row.label.visible && !row.label.destroyed)
    .map((row) => { const at = worldOf(row.label); return `${row.id.slice(-4)}@${Math.round(at.x)},${Math.round(at.y)}a${row.label.alpha.toFixed(2)}`; }).join(' ');
  if (shown !== lastSignsData) {
    lastSignsData = shown;
    engine.setData('newxpSigns', shown);
  }
}
let lastSignsData = null;

function fireStreetEvent(engine, name) {
  const ok = locationEventsApi.fire(engine, name);
  engine.setData('newxpStreetEvent', name);
  return ok;
}

/** The Collision-triggered Event Boxes, rebuilt (enter edge). */
function islandBoxes(engine, p) {
  run.data.inBox ||= new Set();
  // has_ak: the source hid the butterfly hints from players who know Animal Kinship. Every remake save
  // starts with it as a demo skill, so the tutorial asks whether it was the skill the rock gave.
  const hasAk = save.skill === 'animalkinship_1';
  for (const box of islandBoxesFor(engine.streetTsid)) {
    const key = `${box.tsid}:${box.event}`;
    const inside = inHitBox({ x: box.x, y: box.y, w: box.w, h: box.h }, p.x, p.y);
    if (!inside) {
      run.data.inBox.delete(key);
      continue;
    }
    if (run.data.inBox.has(key)) continue;
    run.data.inBox.add(key);
    if (box.unlessAk && hasAk) continue;
    if (box.event === 'crazy') {
      // flag cray: once; and only while the Qurazy is still there.
      if (hasFlag('cray') || hasFlag('mappery_upgrade')) continue;
      setFlag('cray');
      vog(token, `${ISLAND_LINES.crazy}//${ISLAND_LINES.crazy2}`).catch(() => {});
      continue;
    }
    const offFlag = `${box.event.replace(/_on$/, '')}_off_called`;
    if (hasFlag(offFlag)) continue;
    fireStreetEvent(engine, box.event);
  }
}

/** eventFired: items_added / verb_activate / verb_massage turn the hints off. */
function islandHints(engine) {
  const tsid = engine.streetTsid;
  const inv = engine.inv;
  const d = run.data;
  if (tsid === GENTLE_ISLAND.high_jumpers_gully) {
    const spinach = countItem(inv, 'spinach');
    if (d.spinachSeen == null) d.spinachSeen = spinach;
    if (spinach > d.spinachSeen && !hasFlag('spinach_hint_off_called')) {
      setFlag('spinach_hint_off_called');
      fireStreetEvent(engine, 'spinach_hint_off');
    }
    d.spinachSeen = spinach;
    if (engine.hasBuff?.('spinach') && !hasFlag('spinach_hint2_off_called')) {
      setFlag('spinach_hint2_off_called');
      fireStreetEvent(engine, 'spinach_hint2_off');
    }
  }
  if (tsid === GENTLE_ISLAND.progress_way || tsid === GENTLE_ISLAND.diversionary_path) {
    const lotion = countItem(inv, 'butterfly_lotion');
    if (d.lotionSeen == null) d.lotionSeen = lotion;
    if (lotion > d.lotionSeen && !hasFlag('butterfly_lotion_msg_off_called')) {
      setFlag('butterfly_lotion_msg_off_called');
      fireStreetEvent(engine, 'butterfly_lotion_msg_off');
    }
    d.lotionSeen = lotion;
  }
}

/** NB_Side_Street2: a random Musicblock at (-988, -467) and the garden full of Spinach. */
function doonboggleSetup(engine) {
  if (!hasFlag('musicblock')) {
    if (!save.musicblock) {
      save.musicblock = ISLAND_MUSICBLOCKS[Math.floor(Math.random() * ISLAND_MUSICBLOCKS.length)];
      engine.save();
    }
    const at = streetPoint(engine, ISLAND_MUSICBLOCK_AT);
    addPickup(engine, 'musicblock', save.musicblock, 1, at.x, groundBelow(engine, at.x, at.y - 40), () => {
      setFlag('musicblock');
      if (!hasFlag('musicblock_msg_off_called')) {
        setFlag('musicblock_msg_off_called');
        fireStreetEvent(engine, 'musicblock_msg_off');
      }
    });
  }
  if (!hasFlag('garden')) {
    // garden.js setNewXPGarden: every plot a ripe Spinach crop.
    setTimeout(() => {
      if (!run || engine.streetTsid !== GENTLE_ISLAND.doonboggle_trail) return;
      const target = (engine.interactables || []).find((it) => it.classId === 'garden_new');
      const garden = target?.state?.garden;
      if (!garden?.plots) return;
      const now = Date.now();
      for (const plot of Object.values(garden.plots)) {
        plot.seed = 'seed_spinach';
        plot.state = 'crop';
        plot.stageStartedAt = now;
        plot.growthMs = 0;
      }
      engine.refreshGarden(target);
      setFlag('garden');
      engine.setData('newxpGarden', Object.keys(garden.plots).length);
    }, 300);
  }
}

/** High Jumper's Gully: the Gameshow Ticket on its stand (gst_off / hide_gst once taken). */
function gullySetup(engine) {
  if (hasFlag('gst')) {
    fireStreetEvent(engine, 'hide_gst');
    return;
  }
  const at = streetPoint(engine, ISLAND_TICKET_AT);
  addPickup(engine, 'gameshow_ticket', 'gameshow_ticket', 1, at.x, groundBelow(engine, at.x, at.y - 40), () => {
    setFlag('gst');
    fireStreetEvent(engine, 'gst_off');
    fireStreetEvent(engine, 'hide_gst');
  });
}

/** Progress Way: the street spirit sings until you walk up to her (singTo / onPlayerCollision). */
function spiritWho(engine) {
  const it = (engine.interactables || []).find((x) => String(x.classId || '').startsWith('street_spirit'));
  const sprite = it?.sprite || run?.data?.stall;
  if (!sprite || sprite.destroyed) return null;
  return { name: 'Street Spirit', x: sprite.x, head: () => (sprite.destroyed ? null : { x: sprite.x, y: sprite.y - 130 }) };
}

function spiritTick(engine, now, p) {
  if (hasFlag('spirit_sang') || engine.streetTsid !== GENTLE_ISLAND.progress_way || scriptBusy) return;
  const who = spiritWho(engine);
  if (!who) return;
  const d = run.data;
  if (Math.abs(p.x - who.x) <= SPIRIT_SING.hitW / 2 && p.y > who.head().y - SPIRIT_SING.hitH + 130 && !engine.acting() && !islandBusy) {
    setFlag('spirit_sang');
    spiritOh(engine, token, who);
    return;
  }
  if (!d.singAt || now >= d.singAt) {
    d.singAt = now + SPIRIT_SING.everyMs;
    d.songIndex = ((d.songIndex ?? -1) + 1) % ISLAND_LINES.song.length;
    say(who, ISLAND_LINES.song[d.songIndex], 3000, { log: d.songIndex === 0 && !d.sangOnce });
    d.sangOnce = true;
  }
}

async function spiritOh(engine, t, who) {
  scriptBusy = true;
  try {
    rooted = true;
    if (ui) ui.say.hidden = true;
    await sleep(t, SPIRIT_SING.lockMs);
    await talk(t, who, ISLAND_LINES.spiritOh, { buttons: ['OK'] });
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp spirit', err);
  } finally {
    rooted = false;
    scriptBusy = false;
  }
}

/**
 * G1168: Progress Way's street_spirit_pan box (newbie_island.js hitBox 30-39). upgradeGranted set
 * qurazy_got when an upgrade was bought on this street (an island card or the iMG menu); walking
 * into the box after that centres the camera on the spirit for 5 s, once (pc.centerCamera). The
 * camera holds the spirit's spot while you walk, as camera_center_pt did, then comes back.
 */
function spiritPanTick(engine, now, p) {
  const d = run.data;
  if (engine.streetTsid !== GENTLE_ISLAND.progress_way) {
    releaseSpiritPan(engine);
    return;
  }
  const owned = Array.isArray(engine.pc?.imaginationUpgrades) ? engine.pc.imaginationUpgrades.length : 0;
  if (d.pwOwned == null) d.pwOwned = owned;
  else if (owned > d.pwOwned) {
    d.pwOwned = owned;
    setFlag('qurazy_got');
  }
  if (d.spiritPan) {
    const pan = d.spiritPan;
    const look = engine.cameraLook || { x: 0, y: 0 };
    // Camera Mode or another look took the camera: let it have it.
    if (now >= pan.until || look.x !== pan.dx || look.y !== pan.dy) releaseSpiritPan(engine);
    else {
      pan.dx = Math.round(pan.x - p.x);
      pan.dy = Math.round(pan.y - p.y);
      engine.setCameraLook(pan.dx, pan.dy);
    }
  }
  const inside = inHitBox(ISLAND_BOXES.street_spirit_pan, p.x, p.y);
  if (!inside || d.inPanBox) {
    d.inPanBox = inside;
    return;
  }
  d.inPanBox = true;
  if (!spiritPanDue(save.flags) || typeof engine.setCameraLook !== 'function') return;
  const look = engine.cameraLook || { x: 0, y: 0 };
  if (look.x || look.y) return;
  const who = spiritWho(engine);
  const head = who?.head();
  if (!head) return;
  setFlag('street_spirit_pan');
  const pan = { x: who.x, y: head.y + 130, until: now + SPIRIT_PAN.ms };
  pan.dx = Math.round(pan.x - p.x);
  pan.dy = Math.round(pan.y - p.y);
  d.spiritPan = pan;
  engine.setCameraLook(pan.dx, pan.dy);
  engine.setData('newxpSpiritPan', 'panned');
  // A run that ends mid-pan still gives the camera back.
  setTimeout(() => releaseSpiritPan(engine, pan), SPIRIT_PAN.ms + 1000);
}

function releaseSpiritPan(engine, only = null) {
  const pan = run?.data?.spiritPan || only;
  if (!pan || (only && run?.data?.spiritPan && run.data.spiritPan !== only)) return;
  const look = engine?.cameraLook;
  if (look && look.x === pan.dx && look.y === pan.dy) engine.setCameraLook(0, 0);
  if (run?.data) run.data.spiritPan = null;
}

/** Per street entry on Gentle Island during the tutorial. */
function islandStreetScripts(engine) {
  const tsid = engine.streetTsid;
  // G1168: upgrades bought from here on count for this street (spiritPanTick).
  run.data.pwOwned = null;
  run.data.inPanBox = false;
  islandHud(engine);
  islandSigns(engine);
  islandQuoins(engine);
  if (tsid === GENTLE_ISLAND.doonboggle_trail) doonboggleSetup(engine);
  if (tsid === GENTLE_ISLAND.high_jumpers_gully) gullySetup(engine);
  if (tsid === GENTLE_ISLAND.progress_way && run?.data.mapHint) {
    run.data.mapHint = false;
    if (typeof document !== 'undefined') document.getElementById('map-panel')?.classList.remove('nx-map-progress');
  }
}

/** Per frame on Gentle Island during the tutorial. */
function islandScriptsTick(engine, now) {
  const p = P();
  if (!p || !run) return;
  islandHud(engine);
  syncSigns(engine);
  islandBoxes(engine, p);
  islandHints(engine);
  spiritTick(engine, now, p);
  spiritPanTick(engine, now, p);
}

/** Autoplay: the island's own beats (the Qurazy and Mappery, the gully's quoins, the side streets). */
async function autoIslandTour(engine, t) {
  const grab = async (id) => {
    const q = run?.quoins.find((x) => x.id === id && !x.taken);
    if (!q) return;
    place(q.x, q.y + 40);
    await until(t, () => q.taken, { every: 120 });
    await until(t, () => !scriptBusy && ui?.card.hidden !== false && ui?.vog.hidden !== false, { every: 200 });
  };
  await grab('qurazy_stroll');
  await until(t, () => engine.streetTsid === GENTLE_ISLAND.progress_way || !engine.busy(), { every: 300 });
  if (engine.param('newxpautoplay') !== '1' || engine.param('newxpisland') === 'quick') return;
  for (const tsid of [GENTLE_ISLAND.high_jumpers_gully, GENTLE_ISLAND.doonboggle_trail]) {
    await engine.enter(tsid, { quiet: true, bypassFeatureGates: true });
    alive(t);
    await sleep(t, 600);
    if (tsid === GENTLE_ISLAND.high_jumpers_gully) {
      await grab('zoom_upgrade');
      await grab('other_upgrade');
      const ticket = run?.pickups.find((r) => r.id === 'gameshow_ticket' && !r.picked);
      if (ticket) pickUp(engine, ticket);
    } else {
      const block = run?.pickups.find((r) => r.id === 'musicblock' && !r.picked);
      if (block) pickUp(engine, block);
    }
    await sleep(t, 400);
  }
}

/* ------------------------------------------------------------------ */
/* Stage driver                                                         */
/* ------------------------------------------------------------------ */

const RUNNERS = { clouds: runClouds, training1: runTraining1, training2: runTraining2, house: runHouse, skill: runSkill, island: runIsland };

function clearRun(engine) {
  if (!run) return;
  for (const npc of run.npcs) {
    if (npc.target) engine.unregister(npc.target);
    if (npc.sprite && !npc.sprite.destroyed) npc.sprite.destroy({ children: true });
  }
  for (const row of run.pickups) if (!row.picked) engine.unregister(row.target);
  for (const q of run.quoins) if (q.spr && !q.spr.destroyed) q.spr.destroy();
  for (const f of run.fixtures) if (f && !f.destroyed) f.destroy?.({ children: true });
  for (const target of run.data.panels || []) engine.unregister(target);
  if (run.data.eggTarget) engine.unregister(run.data.eggTarget);
  run = null;
  if (isLiteMemory(engine)) releaseNewxpSheets();
}

async function beginStage(engine, stage) {
  token += 1;
  const t = token;
  if (ui) {
    ui.bubble.hidden = true;
    ui.card.hidden = true;
    ui.vog.hidden = true;
    ui.say.hidden = true;
  }
  clearInstruction();
  rooted = false;
  if (SCENE_STAGES.includes(stage) && engine.started) await fadeOut();
  if (t !== token) return;
  clearRun(engine);
  run = newRun(stage);
  save.stage = stage;
  save.status = 'active';
  markStage(save, stage);
  save.step = '';
  save.stepAt = Date.now();
  engine.save();
  showPill(true);
  engine.setData('newxpStage', stage);
  engine.setData('newxpStatus', 'active');
  if (holdAt && holdAt === stage) {
    engine.setData('newxpAutoplay', `hold:${stage}`);
    auto = false;
  }
  const runner = RUNNERS[stage];
  if (!runner) return;
  try {
    const next = await runner(t);
    if (t !== token || !next) return;
    await beginStage(engine, next);
  } catch (err) {
    if (!(err instanceof Cancel)) console.warn('newxp stage', stage, err);
  }
}

function teardown(engine) {
  token += 1;
  clearRun(engine);
  releaseNewxpSheets();
  rooted = false;
  scriptBusy = false;
  hudHidden = {};
  hud({});
  if (typeof document !== 'undefined') document.body.classList.remove('nx-hide-map', 'nx-hide-currants', 'nx-island-map', 'nx-island-world');
  if (ui) {
    for (const n of [ui.bubble, ui.vog, ui.card, ui.say, ui.instr]) n.hidden = true;
    ui.pill.hidden = true;
    ui.fade.style.opacity = '0';
  }
  engine.setData('newxpStatus', save.status);
  engine.setData('newxpStage', save.stage);
  // Austin 2026-11-12: a player still in the tutorial sees no street project status (the featured pill and row).
  if (typeof document !== 'undefined') document.body?.classList.toggle('nx-tutorial', active());
  if (auto) engine.setData('newxpAutoplay', save.status === 'done' ? 'done' : save.status);
}

/**
 * Solo only (multiplayer has no skip): a player who skips the tutorial is given the walk and jump
 * cards its training levels sell (newxp.js SKIP_TUTORIAL_CARDS), as owned cards with no iMG spent
 * and no history, the way a save from before the jump was bought keeps them.
 */
function grantSkipCards(engine) {
  if (engine?.mode === 'multiplayer') return;
  for (const id of SKIP_TUTORIAL_CARDS) engine.query?.('grantTutorialUpgrade', id, engine);
}

async function skipTutorial(engine) {
  save.status = 'skipped';
  grantSkipCards(engine);
  engine.save();
  engine.query?.('groupsOpenChat', 'global', engine);
  const inScene = engine.inScene() && isNewxpSceneTsid(engine.streetTsid);
  teardown(engine);
  if (inScene || GENTLE_ISLAND_TSIDS.includes(engine.streetTsid)) {
    await engine.enter(DEFAULT_START, { quiet: true, bypassFeatureGates: true });
  } else if (engine.homeOwned?.()) {
    // Skipped at home: the home street's signpost arm and targets read the way back again (no longer the island).
    await engine.refreshHomeScene?.();
  }
  engine.toast('Welcome to Ur. The tutorial is skipped.', 3000);
}

/**
 * The tutorial's first move once the game starts: a chosen stage (the start card, ?newxp, a new
 * character) or a saved one resumed. Runs once, from onTick, or earlier from startScene (#925).
 */
function firstStart(engine) {
  if (resumeChecked) return;
  resumeChecked = true;
  pauseAway(engine);
  reconcileReplay(engine);
  if (pendingStage) {
    const stage = pendingStage;
    pendingStage = null;
    startTutorial(engine, stage);
  } else if (shouldResume(save, { fresh: engine.param('fresh') != null, resetgame: engine.param('resetgame') != null })) {
    // Training scenes restart at the top (reset()); the island resumes in place; the Cloud
    // Level, once its chain is pulled, on the cloud the player reached (cloudsResume).
    cloudsResumeAt = cloudsResume(save);
    beginStage(engine, save.stage);
  }
}

function startTutorial(engine, stage = 'clouds') {
  save = startNewxp(save, stage);
  if (stage !== 'clouds' && !save.skill && STAGES.indexOf(stage) > STAGES.indexOf('house')) save.skill = firstSkill(engine.param('newxpskill'))?.id || 'animalkinship_1';
  // The rock grants the chosen skill before the practice street (runHouse); a forced later stage does too (G290).
  if (STAGES.indexOf(stage) > STAGES.indexOf('house') && save.skill && !(engine.learnedSkills || []).includes(save.skill)) engine.grantSkill(save.skill);
  if (stage !== 'clouds' && !save.name) save.name = 'Tester';
  // A forced later stage still has the home street the house stage imagines.
  if (STAGES.indexOf(stage) > STAGES.indexOf('house') && !engine.homeOwned?.()) {
    engine.grantHome?.(save.homeStyle || engine.param('newxpstyle') || 'meadow');
  }
  if (STAGES.indexOf(stage) >= STAGES.indexOf('training2')) {
    for (const id of ['walk_speed_1', 'jump_1']) if (!save.upgrades.includes(id)) save.upgrades.push(id);
  }
  // training2 sold High Jumper II and Walk Speed II.
  if (STAGES.indexOf(stage) > STAGES.indexOf('training2')) {
    for (const id of ['jump_2', 'walk_speed_2']) if (!save.upgrades.includes(id)) save.upgrades.push(id);
  }
  // A forced later stage owns what the training levels before it sold, as gotCard records it.
  for (const id of save.upgrades) engine.query?.('grantTutorialUpgrade', id, engine);
  engine.stopFollowing?.();
  engine.closeMap?.();
  beginStage(engine, save.stage);
}

/* ------------------------------------------------------------------ */
/* Back to Gentle Island: a skipped tutorial played later (ours)          */
/* ------------------------------------------------------------------ */

/** What this try hands out, from what the player already has (js/newxp-replay.js replayGrants). */
function replayPlan(engine) {
  return replayGrants({
    bags: genericBagsOwned(engine.inv, { countItem }),
    currantsPaid: hasFlag('island_currants'),
    bagQuestDone: questDone(engine, 'buy_two_bags'),
    leaveDone: questDone(engine, 'leave_gentle_island'),
    homeOwned: Boolean(engine.homeOwned?.()),
    twigs: countItem(engine.inv, 'greeter_twig'),
  });
}

/**
 * Taking Back to Gentle Island (its offer, or Try it in the log): the tutorial runs again from
 * the island's first step (or the rock's skill pick for a save that knows no first skill),
 * with every hold of the tutorial in force (active()), remembering where the player was.
 */
function startReplay(engine) {
  const p = P();
  const tsid = String(engine.streetTsid || '');
  const from = tsid && !isNewxpSceneTsid(tsid) && !engine.homeContext?.().inHome
    ? { tsid, x: Number.isFinite(p?.x) ? Math.round(p.x) : null, y: Number.isFinite(p?.y) ? Math.round(p.y) : null }
    : null;
  // #770: a tutorial paused off the island picks up at the step it reached, with its cards, flags,
  // skill and quests as they were; the island's own steps pay what they pay, once (their flags and
  // the quest log), and replayPlan keeps the bags and the twig from coming twice.
  if (save.status === 'paused' && save.stage === 'island') {
    save.status = 'active';
    save.replay = { was: 'paused', from, at: Date.now() };
    save.exit = null;
    save.doneAt = 0;
    engine.stopFollowing?.();
    engine.closeMap?.();
    engine.setData('newxpReplay', `resume:${save.island}`);
    engine.save();
    beginStage(engine, 'island');
    return;
  }
  const was = save.status === 'off' ? 'off' : 'skipped';
  const skills = engine.learnedSkills || [];
  const stage = replayStage(skills);
  save = startNewxp(save, stage);
  save.replay = { was, from, at: Date.now() };
  // The island from its first step; its one-time flags (finds, quoins, the rock's currants) stay.
  save.island = 'arrive';
  save.exit = null;
  save.leftAt = 0;
  save.doneAt = 0;
  // The hands deal only the tutorial cards this player does not own yet.
  save.upgrades = replayOwnedCards(engine.pc?.imaginationUpgrades);
  if (!save.skill) save.skill = replaySkill(save, skills);
  engine.stopFollowing?.();
  engine.closeMap?.();
  engine.setData('newxpReplay', `start:${stage}`);
  engine.save();
  beginStage(engine, stage);
}

/** The tutorial ended during the try: the quest turns in on its flag (quest-offers-feature). */
function replayDone(engine) {
  if (!save.replay) return;
  save.replay = null;
  engine.save();
  engine.setData('newxpReplay', 'done');
  engine.achievement?.(REPLAY_DONE_COUNTER, 1);
}

/** The quest back in the log, not started, with Try it (quest-offers.js putOffOffer's state). */
function putBackReplayQuest(qs, now = Date.now()) {
  if (!qs) return;
  if (qs.active) delete qs.active[REPLAY_QUEST_ID];
  const offers = ensureQuestOfferState(qs);
  delete offers.offered[REPLAY_QUEST_ID];
  offers.declined[REPLAY_QUEST_ID] = now;
}

function askLeaveReplay(engine) {
  if (!save.replay || !active()) return;
  askFirst(engine, REPLAY_TEXT.leaveAsk, () => {
    leaveReplay(engine).catch((err) => console.warn('newxp leave replay', err));
  });
}

/** Ask on the game's own card before the tutorial ends; `go` runs on the yes, if the tutorial is still on. */
function askFirst(engine, { title, text, yes, no }, go) {
  if (auto || typeof engine?.scriptedDialogue !== 'function') {
    go();
    return;
  }
  engine.scriptedDialogue({
    title,
    kicker: null, // no speaker: no heading in Classic (js/familiar.js familiarCardHeading)
    beats: [{ text, response: yes }],
    cancelable: true,
    primaryLabel: yes,
    cancelLabel: no,
    card: { art: 'assets/sprites/icons/magic_rock@3x.webp' },
    onComplete: () => {
      if (active()) go();
    },
  });
}

/**
 * Leave: the try ends, the record goes back to what it was (skipped), the quest goes back in the
 * log with Try it, and the player goes back to the spot they took it from. What they found or
 * earned on the way is kept; the island's flags keep it from coming twice.
 */
async function leaveReplay(engine) {
  if (!save.replay || !active()) return false;
  const back = save.replay.from;
  save.status = save.replay.was || 'skipped';
  save.replay = null;
  const qs = engine.questState;
  // On to the Big Time is the rock's to offer again next time: left in the log, its 15 s on a
  // street would end the tutorial away from it.
  if (qs?.active) delete qs.active.leave_gentle_island;
  putBackReplayQuest(qs);
  engine.save();
  teardown(engine);
  engine.setData('newxpReplay', 'left');
  // A trip that fails says so itself (R46); leaving then falls back to Ur's start street, so the
  // player is never left on the island with the replay ended.
  let backOk = false;
  if (back?.tsid && engine.streetExists?.(back.tsid) !== false) {
    backOk = (await engine.enter(back.tsid, { ...(back.x != null ? { spawnX: back.x } : {}), ...(back.y != null ? { spawnY: back.y } : {}), quiet: true, bypassFeatureGates: true })) !== false;
  }
  if (!backOk && (GENTLE_ISLAND_TSIDS.includes(engine.streetTsid) || engine.homeContext?.().inHome)) {
    if ((await engine.enter(DEFAULT_START, { quiet: true, bypassFeatureGates: true })) === false) engine.pushActivity?.(REPLAY_TEXT.left);
  }
  engine.toast(REPLAY_TEXT.left, 5000);
  engine.pushActivity(REPLAY_TEXT.left);
  engine.updateHud?.();
  return true;
}

/**
 * #770: a save loaded off Gentle Island with the island stage under way is paused there
 * (js/newxp.js islandPauseDue / pauseOffIsland), not pulled back: Back to Gentle Island is the way
 * back, at the step it reached. A try of the quest ends as Leave ends it, without the trip.
 * Once per load, before the tutorial would resume.
 */
function pauseAway(engine, tsid = engine?.streetTsid) {
  if (pauseChecked || pendingStage) return false;
  if (engine?.param?.('fresh') != null || engine?.param?.('resetgame') != null) return false;
  if (!tsid) return false;
  pauseChecked = true;
  if (!islandPauseDue(save, { tsid, inHome: tsid === HOME_STREET_TSID || Boolean(engine.homeContext?.()?.inHome) })) return false;
  const was = save.replay ? 'replay' : 'tutorial';
  save = pauseOffIsland(save);
  // On to the Big Time is the rock's to offer again on the try (leaveReplay does the same).
  if (was === 'replay' && engine.questState?.active) delete engine.questState.active.leave_gentle_island;
  engine.setData?.('newxpPaused', `${was}:${save.island}`);
  engine.save?.();
  return true;
}

/** A quest in the log with no try under way (a reload between the two, a save edited): back to Try it. */
function reconcileReplay(engine) {
  const qs = engine.questState;
  if (!qs?.active?.[REPLAY_QUEST_ID] || (active() && save.replay)) return false;
  putBackReplayQuest(qs);
  if (!active()) save.replay = null;
  engine.save();
  return true;
}

/* ------------------------------------------------------------------ */
/* Start card (brand-new saves only)                                     */
/* ------------------------------------------------------------------ */

/**
 * PURE: whether a brand-new save gets the tutorial choice on the start card. Not on a level builder
 * play-test (?draft=) or a player's own map (?mapdraft=): those play one place in a practice copy,
 * and the tutorial would take the player out of it into the clouds (community maps landing).
 */
export function wantsStartCard({ started, hadSave, param }) {
  if (started || hadSave) return false;
  return !param('autostart') && !param('newxp') && !param('draft') && !param('mapdraft');
}

function showStartCard(engine) {
  if (startCardShown || typeof document === 'undefined') return;
  const card = document.querySelector('#overlay .card');
  const startBtn = document.getElementById('start-btn');
  if (!card || !startBtn) return;
  ensureUi();
  startCardShown = true;
  const box = el('div', { class: 'nx-start', id: 'newxp-start' }, '');
  // STARTCARD: the card focuses its first action as it appears (game.js focusStartCard); a box that
  // comes in after that takes the focus over from Start exploring.
  const hadFocus = document.activeElement === startBtn;
  startBtn.hidden = true;
  startBtn.parentNode.insertBefore(box, startBtn);
  const tutorialChoice = () => {
    box.dataset.step = 'tutorial';
    // Multiplayer: every new player went through the tutorial (players/player.js onCreate
    // 1238-1239 goToNewNewStartingLevel; skipping was only a testing flag), so there is no Skip to Ur.
    const focusStart = () => {
      if (hadFocus) box.querySelector('[data-nx-start]')?.focus({ preventScroll: true });
    };
    if (engine.mode === 'multiplayer') {
      box.innerHTML = `
    <div class="nx-start-row">
      <button type="button" data-nx-start>Start</button>
    </div>
    <p><strong>Welcome to Ur.</strong> Every new player starts in the clouds: meet the Welcoming Flamingo,
      the Dustbunny and your Magic Rock, then find your way off Gentle Island.</p>`;
      box.querySelector('[data-nx-start]').addEventListener('click', () => {
        pendingStage = 'clouds';
        startBtn.click();
      });
      engine.setData('newxpStartCard', 'tutorial-only');
      focusStart();
      return;
    }
    box.innerHTML = `
    <div class="nx-start-row">
      <button type="button" data-nx-start>Start with the tutorial</button>
      <button type="button" class="alt" data-nx-skipstart>Skip to Ur</button>
    </div>
    <p><strong>New to Ur?</strong> Fall out of the clouds and meet the Welcoming Flamingo,
      the Dustbunny and your Magic Rock, then find your way off Gentle Island.</p>`;
    box.querySelector('[data-nx-start]').addEventListener('click', () => {
      // Austin 2026-10-28: a brand-new solo game that takes the tutorial starts as a new
      // multiplayer character does, from zero (game.js startAsNewPlayer, js/new-player.js;
      // players/player.js onCreate 1188-1243). Skip to Ur keeps the demo kit.
      const fresh = engine.startAsNewPlayer?.() === true;
      engine.setData('newxpFreshStart', fresh ? '1' : '0');
      pendingStage = 'clouds';
      startBtn.click();
    });
    box.querySelector('[data-nx-skipstart]').addEventListener('click', () => {
      save.status = 'skipped';
      grantSkipCards(engine);
      startBtn.click();
    });
    // "Customize look first" on a brand-new save is the tutorial's own path with the look
    // builder opened first (Austin 2026-10-28): from zero, into the clouds. game.js opens the
    // builder on the same click; this capture listener runs before it.
    document.getElementById('start-customize-btn')?.addEventListener('click', () => {
      if (save.status === 'skipped' || pendingStage) return;
      const fresh = engine.startAsNewPlayer?.() === true;
      engine.setData('newxpFreshStart', fresh ? '1' : '0');
      pendingStage = 'clouds';
    }, { capture: true, once: true });
    engine.setData('newxpStartCard', 'shown');
    focusStart();
  };
  // Solo or multiplayer is chosen before the game, on the Play page (/play/online/: sign in, or
  // Play solo; Austin 2026-10-26), so a new solo game goes straight to the tutorial choice.
  tutorialChoice();
}

/**
 * A reload with the tutorial in progress: no welcome card ("Welcome to a scrap
 * of Ur" over Hechey Track); the game starts by itself once the page has booted
 * and onTick's resume puts the player back in the stage it was on. The scenes
 * and the house and practice stages start again from their top; the island
 * resumes where the player stood. Sound waits for the first key or click
 * (game.js resumeAudioOnGesture), as under ?autostart.
 */
function resumeOnReload(engine) {
  if (resumeQueued || typeof document === 'undefined') return;
  const overlay = document.getElementById('overlay');
  const startBtn = document.getElementById('start-btn');
  if (!overlay || !startBtn) return;
  resumeQueued = true;
  overlay.classList.add('hidden');
  engine.setData('newxpResume', save.stage);
  const go = () => {
    if (engine.started) return;
    if (document.body.classList.contains('is-booting')) {
      setTimeout(go, 60);
      return;
    }
    startBtn.click();
  };
  setTimeout(go, 0);
}

/* ------------------------------------------------------------------ */
/* Feature                                                              */
/* ------------------------------------------------------------------ */

function active() {
  return save.status === 'active';
}

function inTutorialScene(engine) {
  return active() && SCENE_STAGES.includes(save.stage) && engine.inScene() && isNewxpSceneTsid(engine.streetTsid);
}

function publish(engine, now) {
  if (now - lastData < 300) return;
  lastData = now;
  engine.setData('newxpStatus', save.status);
  engine.setData('newxpStage', save.stage);
  // Austin 2026-11-12: a player still in the tutorial sees no street project status (the featured pill and row).
  if (typeof document !== 'undefined') document.body?.classList.toggle('nx-tutorial', active());
  engine.setData('newxpUpgrades', save.upgrades.join(','));
  engine.setData('newxpIsland', save.island);
  engine.setData('newxpRooted', rooted ? '1' : '0');
  engine.setData('newxpFlags', save.flags.join(','));
}

export const newxpFeature = {
  id: NEWXP_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    const want = engine.param('newxp');
    auto = engine.param('newxpautoplay') === '1';
    holdAt = String(engine.param('newxphold') || '');
    if (want) {
      pendingStage = STAGES.includes(want) && want !== 'done' ? want : 'clouds';
      engine.setData('newxpAutoplay', auto ? 'running' : 'off');
    } else if (engine.newPlayer) {
      // A new multiplayer character starts in the tutorial however the game is started.
      pendingStage = 'clouds';
    }
  },

  onStreetEnter(street, engine) {
    if (wantsStartCard({ started: engine.started, hadSave, param: (k) => engine.param(k) })) showStartCard(engine);
    // #770: a save loaded off the island mid-island-stage waits there (pauseAway), so it is not resumed.
    if (!engine.started && hadSave && !engine.param('newxp')) pauseAway(engine, street?.tsid);
    if (!engine.started && hadSave && !engine.param('autostart') && !engine.param('newxp')
      && shouldResume(save, { fresh: engine.param('fresh') != null, resetgame: engine.param('resetgame') != null })) resumeOnReload(engine);
    if (active() && save.stage === 'island' && run && !isNewxpSceneTsid(street?.tsid)) islandEnter(engine);
    // players/inc_newxp.js newxpReturnToGentleIsland: back on the island after finishing it.
    if (save.status === 'done' && GENTLE_ISLAND_TSIDS.includes(street?.tsid) && !hasFlag('returned') && engine.started) {
      setFlag('returned');
      setTimeout(() => vog(token, ISLAND_LINES.returnToIsland).catch(() => {}), 1500);
    }
  },

  onStreetClear(engine) {
    if (!run) return;
    // Scene and street changes destroy world entities; drop our references.
    run.npcs = [];
    // #1584: the home rock's step stays; its sprite goes, made again back on the home street (homeRockTick).
    if (run.data?.homeRock) {
      run.data.homeRock.npc = null;
      run.data.homeRock.backAt = 0;
    }
    run.quoins = [];
    run.pickups = [];
    run.fixtures = [];
    if (run.data) {
      run.data.panels = [];
      run.data.eggTarget = null;
      run.data.rock = null;
      run.data.stall = null;
      run.data.enteredTsid = '';
      run.data.scriptsTsid = '';
      run.data.signs = [];
      run.data.inBox = null;
      run.data.spinachSeen = null;
      run.data.lotionSeen = null;
      run.data.singAt = 0;
      run.data.ak = null;
    }
    if (ui) {
      ui.bubbleFor = null;
      ui.say.hidden = true;
    }
  },

  ecologyOverride(street) {
    // skillquest_ak.js reset() removes every npc_chicken, npc_piggy and npc_butterfly; the
    // event boxes poof one of each in (akSpawn, G290), so the street itself has none.
    // LHFRK14DDU53RQQ.xml items (273-290) are the whole street: ten event boxes, 3 Coins
    // (items/quoin.js), a Side Table (akSideTable) and a hidden teleporter (the EXIT, our
    // finish box). As an exact row (street-ecology.js `interior`, like tower-rooms-feature)
    // it gets those 3 quoins and no apples, Musicblocks or seasonal decor (G298).
    if (street?.tsid === SKILLQUEST_AK_TSID) {
      return { label: 'A L\'il Animal Kinship', sourceTsid: SKILLQUEST_AK_SOURCE, counts: {}, interior: true, quoins: AK_QUOINS };
    }
    return null;
  },

  /**
   * #925 (R6): game.js beginGame asks this before the start card goes. A start that goes into one of
   * the tutorial's scenes (a new character's Cloud Level, or a reload in a training level) builds that
   * scene now, so the street loaded under the card (Hechey Track) is never on screen and nothing of
   * it carries into the scene. Glitch sent a new player straight to newxp_intro (players/player.js
   * onCreate 1239, goToNewNewStartingLevel 1542-1570). True when the scene is up.
   */
  startScene(engine) {
    if (resumeChecked || engine.started) return null;
    const resume = shouldResume(save, { fresh: engine.param('fresh') != null, resetgame: engine.param('resetgame') != null });
    const stage = pendingStage || (resume ? save.stage : '');
    if (!SCENE_STAGES.includes(stage)) return null;
    firstStart(engine);
    return inTutorialScene(engine) ? true : null;
  },

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    if (!resumeChecked) firstStart(engine);
    // G401: once a street is settled (no card, panel or transition up), a player stranded on the exit street is moved on.
    if (save.exit && engine.streetTsid !== strandChecked && now >= strandRetryAt && !islandBusy && !engine.busy?.()) {
      strandChecked = engine.streetTsid;
      rescueStranded(engine)
        .then((res) => {
          // The street projects or the graph still loading: look again in a moment.
          if (res === 'unknown') { strandChecked = ''; strandRetryAt = Date.now() + 2000; }
        })
        .catch((err) => console.warn('newxp stranded', err));
    }
    exitBoxTick(engine);
    leaveFlagTick(engine, now);
    if (!active()) {
      publish(engine, now);
      return;
    }
    if (engine.streetTsid !== lastTsid) {
      lastTsid = engine.streetTsid;
    }
    // Autoplay presses the award screens (quest turn-ins) as they come.
    if (auto && now - (run?.data?.awardAt || 0) > 700) {
      if (run) run.data.awardAt = now;
      const next = document.querySelector('#award-screen [data-award-next]');
      if (next && !next.closest('[hidden]')) next.click();
    }
    if (run?.stage === 'clouds' && run.data.terraces) {
      const p = P();
      const x = cloudStepOffAny(run.data.terraces, p);
      if (x != null) {
        p.x = x;
        p.onGround = false;
      }
      // The furthest cloud stood on, saved so a reload lands there (cloudsResume).
      const under = cloudUnder(run.data.terraces, p);
      if (under > save.cloud) {
        save.cloud = under;
        engine.save();
      }
      lightLetters(Date.now());
      revealPhrases(Date.now(), p);
    }
    homeRockTick(engine, now);
    stepNpcs(dtMs);
    akStep(dtMs);
    // The practice street's hint signs follow their decos' fades and parallax every frame (G298).
    if (run?.data?.ak) syncSigns(engine);
    stepQuoins(engine);
    // Three jumps (countJumps): a take-off from the ground.
    const p = P();
    if (p && run?.data.watchJumps) {
      if (jumpWatch.onGround && !p.onGround && p.vy < -2) jumpWatch.count += 1;
      jumpWatch.onGround = Boolean(p.onGround);
    }
    if (ui && (!ui.bubble.hidden || !ui.say.hidden)) positionBubbles();
    else if (ui && (!ui.instr.hidden || !ui.pill.hidden)) positionBubbles();
    islandTick(engine, now);
    publish(engine, now);
  },

  onEvent(counter, amount, engine) {
    if (!active() || !run) return;
    const [cls, verb] = String(counter).split(':');
    // newbie_island.js eventFired verb_massage: the flying-butterflies hint is done.
    if (cls === 'npc_butterfly' && /massage/.test(String(verb)) && islandLive(engine) && !hasFlag('butterfly_msg_off_called')) {
      setFlag('butterfly_msg_off_called');
      fireStreetEvent(engine, 'butterfly_msg_off');
    }
    // A bag bought at the cheap vendor: the quest's progress, as the original client showed it (after the
    // vendor's own toast has had a moment).
    if (/^vendor_bought:bag_(generic|bigger)$/.test(String(counter)) && save.stage === 'island') {
      setTimeout(() => bagProgress(engine), 1500);
    }
    // skillquest_ak eventScriptEventFired: verb_<x>_success from the practice animals.
    if (run.data?.ak && verb) akVerb(engine, cls, verb);
    if (run.stage === 'training2') {
      if (TRAINING2_FOOD.some((f) => f.classTsid === cls) && verb && verb !== 'pickup') run.data.eaten = true;
      if (TRAINING2_DRINKS.some((d) => d.classTsid === cls) && verb && verb !== 'pickup') run.data.drank = true;
    }
  },

  physics(engine) {
    // Rooted only while the tutorial runs and the island is not yet left (G401: never on the exit street).
    if (rooted && active() && save.island !== 'exited' && (inTutorialScene(engine) || ui?.bubble?.hidden === false || ui?.card?.hidden === false)) {
      return { speed: 0.0001, jump: 0, gravity: 1, tripleJump: 0 };
    }
    if (!inTutorialScene(engine)) return null;
    const ph = tutorialPhysics(save.upgrades);
    // can_3_jump 0: no Triple Jump in the training levels.
    return { speed: ph.speed, jump: ph.jump, gravity: 1, tripleJump: 0 };
  },

  metabolicGate(stat, direction, engine) {
    // metabolics_lose_energy/mood: no loss in the intro and training1.
    if (direction === 'loss' && active() && ['clouds', 'training1'].includes(save.stage) && inTutorialScene(engine)) return { ok: false, msg: '' };
    return null;
  },

  /**
   * No quest offers while the tutorial runs: from the start card's choice
   * (pendingStage, before the first stage has begun) to leaving Gentle Island,
   * and never in its scenes. inc_quests.js quests_offer 622-624 held every
   * offer while !has_done_intro, on an is_newxp location or on newbie_island
   * before buy_two_bags, and quests_give_level_do 1035-1036 gave none during
   * newxp. The tutorial's own quests (buy_two_bags, leave_gentle_island) are
   * accepted by this feature directly, not offered.
   */
  holdQuestOffers(engine) {
    if (pendingStage || active()) return true;
    return isNewxpSceneTsid(engine?.streetTsid) ? true : null;
  },

  /**
   * Feat cards wait for the tutorial's end (features/solo-feats-feature.js holds them, never drops
   * them). players/inc_feats.js feats_increment 42-43 counted nothing before has_blown_conch, the
   * Conch blown after The Last Pilgrimage of Esquibeth (items/conch.js 439, 529), so no Feat line
   * or Feat badge (Feat First, Quick on Your Feat) ever came during the intro. The remake opens the
   * Feats to every save (js/solo-feats.js ACTIVE FEATS), so what is earned now is shown later.
   * Same window as holdQuestOffers.
   */
  holdFeatCards(engine) {
    if (pendingStage || active()) return true;
    return isNewxpSceneTsid(engine?.streetTsid) ? true : null;
  },

  /**
   * G938: the street the tutorial set this player down on when they left Gentle Island (player.js
   * teleportHome's newxp exit, or the one a G401 rescue moved them to), or null before that. It is
   * a start street for features/musicblocks-feature.js, as Glitch's greeting locations were.
   */
  newxpExitStreet() {
    if (!save?.exit?.tsid || !(save.island === 'exited' || save.status === 'done')) return null;
    return save.exit.tsid;
  },

  /** MINIMAP (G370): the tutorial is about to start or running (the street map waits for it). */
  tutorialRunning(engine) {
    if (pendingStage || active()) return true;
    return isNewxpSceneTsid(engine?.streetTsid) ? true : null;
  },

  /** I1051: the small map, hidden for the tutorial, shows while the arrow introduces it (street-minimap-feature). */
  tutorialShowsMap() {
    return mapIntro ? true : null;
  },

  /**
   * #925 (R39): a window the tutorial has not shown yet: its key, its button and its Menu row are all
   * shut (game.js windowLocked). Settings and the bug report never are (ALWAYS_OPEN_WINDOWS).
   */
  windowLocked(id) {
    if (!active()) return null;
    return tutorialWindowLocked(id, hudHidden, ALWAYS_OPEN_WINDOWS) ? true : null;
  },

  /**
   * The birthday party (features/birthday-party-feature.js): a player still in the tutorial is never
   * taken into it. true while the tutorial runs, else null (no opinion).
   */
  tutorialActive() {
    return active() && save.island !== 'exited' ? true : null;
  },

  /**
   * G339: the street under the tutorial's scenes says nothing on arrival (no
   * "loaded" toast or new-afternoon line, no Qurazy roll) while the tutorial is
   * about to start or running, or a new save's start card is still up.
   */
  arrivalQuiet(engine) {
    if (pendingStage || inTutorialScene(engine)) return true;
    // A stage before the island (resumed after a reload, or between scenes): no arrival lines.
    if (active() && save.stage !== 'island') return true;
    return !engine?.started && startCardShown && !hadSave ? true : null;
  },

  /**
   * G231: true while the tutorial's own Magic Rock has your home street (the
   * house stage, runHouse; the wrap-up, homeWrapUp, until the street is left),
   * so homes-feature keeps its street rock away: one rock a street. In the
   * source both are the one magic_rock item (newxp_house_exterior.js createRock
   * 43-50, home.js 101-136; inc_homes.js homes_demo_frontyard 2469-2471).
   */
  homeRockHeld(engine) {
    if (!active() || engine?.streetTsid !== HOME_STREET_TSID) return null;
    if (run?.stage === 'house' || save.island === 'go_home' || run?.data?.homeRock) return true;
    // #1585: the rock with On to the Big Time stays the street's one rock until it is taken (a reload too).
    if (save.stage === 'island' && save.island === 'home_done') return true;
    return run?.npcs?.some((npc) => npc.kind === 'rock' && npc.sprite && !npc.sprite.destroyed) ? true : null;
  },

  /**
   * #770: a trip home (game.js teleportHome: the Home panel, the Map, /home, /house, /tower) waits
   * until the island's go-home step, as Glitch's /home did (js/newxp.js homeTripOpen).
   */
  homeTripGate(engine, meta = {}) {
    if (!pendingStage && !active()) return null;
    // #770 review: a visit to someone else's home (neighbours-mp visitHome: Visit Home Street, a
    // buddy's Visit, a random visit, a key, a summons) waits for the tutorial's end, whatever its
    // step: inc_houses.js houses_visit 1027-1032 refused a non-owner visit while !has_done_intro or
    // leave_gentle_island was todo, with error newxp_us (952-953, the site's own TEXT_NEWXP_US).
    if (meta?.visit) return { ok: false, msg: VISIT_REFUSED };
    if (pendingStage) return { ok: false, msg: HOME_TRIP_REFUSED };
    // tutleak: home is one of the tutorial's places from the house stage and the island's go-home
    // step on (js/newxp.js tutorialPlace); before then the line says what to finish first.
    return tutorialPlace(save, HOME_STREET_TSID) ? null : { ok: false, msg: tutorialHoldLine(save, { home: true }) };
  },

  /**
   * tutleak: the one rule every street change goes through (js/newxp.js tutorialHold): from one of
   * the tutorial's places only to another. Here for the trips a feature or the game asks about
   * first (the Map, signposts, doors, follow, a party, teleports); game.js tutorialHoldFor asks the
   * same rule (tutorialHold below) as the street or home loads, whatever began the trip.
   */
  travelGate(tsid, engine, meta = {}) {
    if (!active()) return null;
    // The Home Street Ticket's trip (game.js homeTicketHost gate) follows the home rule.
    if (meta?.via === 'home') return newxpFeature.homeTripGate(engine);
    // Multiplayer has no Skip (G334), so only solo is told about it.
    if (inTutorialScene(engine)) return { ok: false, msg: engine?.mode === 'multiplayer' ? 'Follow the tutorial for now.' : 'Follow the tutorial (or skip it from the Tutorial card).' };
    // G1319: a player already off the tutorial's places is refused nothing (the rule's `from`).
    return tutorialHoldRule(save, { from: engine?.streetTsid, to: tsid });
  },

  /** tutleak: game.js tutorialHoldFor, as a street or a home starts to load (null: go). */
  tutorialHold(tsid, engine) {
    if (!active()) return null;
    return tutorialHoldRule(save, { from: engine?.streetTsid, to: tsid });
  },

  /** #2012: true while the player is still inside the tutorial (groups-feature holds auto-joining Global until graduation). */
  inTutorial() {
    return active() && save.stage !== 'done' ? true : null;
  },

  /** G1319: Back to world from home leads back to Gentle Island while the island stage runs (islandHomeReturn). */
  homeReturnTo(back) {
    return islandHomeReturn(save, back);
  },

  /** Home's way-out button while it leads back to Gentle Island (newxp.js islandWayBack), else null. */
  homeIslandWay(dest) {
    return islandWayBack(save, dest?.tsid, { label: dest?.label || '', touch: hasTouchControls() });
  },

  /** Back to Gentle Island's offer gate (quest-instances-feature customPrereq asks): a skipper who has not done it. */
  questCustomGate(value, questId, engine) {
    if (value !== REPLAY_GATE) return null;
    return replayEligible(save, engine?.questState);
  },

  /**
   * Taking Back to Gentle Island (quest-offers-feature acceptCard): not from a home, a scene or a
   * private instance (the try puts you back where you took it); otherwise accepted and begun.
   */
  questStartGate(classTsid, gate, engine) {
    if (classTsid !== REPLAY_QUEST_ID) return null;
    const away = engine.homeContext?.().inHome || engine.inScene?.() || engine.transientInstance?.() || engine.heldInstance?.();
    if (away || active() || !replayEligible(save, engine.questState)) {
      gate.refuse(REPLAY_TEXT.notHere);
      return true;
    }
    gate.go();
    if (engine.questState?.active?.[REPLAY_QUEST_ID]) startReplay(engine);
    return true;
  },

  /** Back to Gentle Island's log card: Leave Gentle Island while the try runs. */
  questLogActions(classTsid, engine) {
    if (classTsid !== REPLAY_QUEST_ID || !save.replay || !active() || typeof document === 'undefined') return [];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'content-action-btn';
    b.dataset.newxpLeave = '1';
    b.textContent = REPLAY_TEXT.leaveLog;
    b.addEventListener('click', () => askLeaveReplay(engine));
    return [b];
  },

  mapCards(engine) {
    if (!run?.data?.mapHint || !islandLive(engine) || typeof document === 'undefined') return [];
    return [el('div', { class: 'nx-map-card', 'data-newxp-map': 'progress-way' }, ISLAND_LINES.mapperyActivity)];
  },

  /**
   * G886: the tutorial walks its practice street itself (runSkill), so quest-instances-feature
   * leaves a player there alone while the skill stage runs or is about to start or resume.
   */
  practiceStreetHeld() {
    if (pendingStage) return true;
    return active() && save.stage === 'skill' && (run?.stage === 'skill' || !resumeChecked) ? true : null;
  },

  /**
   * G888: the tutorial owns the way off its practice street while the skill stage holds it, and off
   * Gentle Island while it runs (the island's exit box leads on): no dead-end exit shows there
   * (features/dead-ends-feature.js deadEndActive). Once the tutorial is done, a link back to either
   * shows it.
   */
  deadEndRun(engine) {
    if (newxpFeature.practiceStreetHeld()) return 'tutorial';
    const here = String(engine?.streetTsid || '');
    return active() && GENTLE_ISLAND_TSIDS.some((t) => t.slice(1) === here.slice(1)) ? 'tutorial' : null;
  },

  reloadLocation(saved, engine) {
    // A reload inside a training scene restarts that scene once the game starts.
    // No spot (G913): the starting street's own arrival (game.js enterStreet), not its corner at 0, 0.
    if (isNewxpSceneTsid(saved?.tsid)) return { tsid: DEFAULT_START, x: null, y: null };
    return null;
  },

  /**
   * The Egg in the pack (Austin 2026-11-08): while the Dustbunny waits for it, the Egg's own menu
   * offers Give Egg to Dust Bunny, as the original's drag onto it did (verbs.give_egg is a drop
   * target, drop_tip "Give Egg to Dust Bunny", npc_newxp_dustbunny.js 190-195).
   */
  packVerbs(classTsid, engine) {
    if (classTsid !== 'egg_plain' || !run || run.stage !== 'training2' || run.step !== 'egg_give') return null;
    const near = eggGiveNear(engine);
    return [{ id: 'nx_give_egg', label: LINES.t2GiveEggPack, enabled: near, reason: near ? '' : LINES.t2GiveEggFar, tooltip: LINES.t2GiveEggPack, primary: true }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId !== 'nx_give_egg' || classTsid !== 'egg_plain') return false;
    if (!eggGiveNear(engine)) {
      engine.toast(LINES.t2GiveEggFar, 2000);
      return true;
    }
    giveEgg(engine);
    return true;
  },

  /** #971: the Light Green Thumb practice street's step gating (newxp.js lgtTrantVerbRefusal). */
  decorateVerbs(target, verbs, engine) {
    if (engine?.streetTsid !== LGT_PRACTICE_TSID || target?.featureId) return null;
    if (target?.classId !== 'trant_fruit' && target?.classId !== 'trant_bean') return null;
    const events = lgtTrantEvents(engine.interactables || []);
    return verbs.map((v) => {
      const reason = v.enabled === false ? null : lgtTrantVerbRefusal(target.classId, v.id, events);
      return reason ? { ...v, enabled: false, reason } : v;
    });
  },

  verbsFor(target, engine) {
    switch (target?.classId) {
      case 'newxp_item': return [packPickupVerb(engine, run?.pickups.find((r) => r.target === target)?.classTsid || '', { id: 'pickup', label: 'Pick up', enabled: true, durationMs: 0 })];
      case 'newxp_egg_plant': return [{ id: 'harvest', label: 'Harvest', enabled: !run?.data.eggHarvested, reason: 'Nothing left to harvest', durationMs: 2000 }];
      case 'newxp_dustbunny': return [{ id: 'give_egg', label: 'Give Egg', enabled: true, durationMs: 0 }];
      case 'newxp_bag_vendor': return [{ id: 'buy', label: 'Buy', enabled: true, durationMs: 0 }];
      // homestreet_ticket_dispenser.js 43-143: "Pick <Style> Style" and its tooltip.
      case 'newxp_machine': return [{ id: 'choose', label: HOME_MACHINE.verb(target.nxStyle).name, tooltip: HOME_MACHINE.verb(target.nxStyle).tooltip, enabled: true, durationMs: 0 }];
      case 'newxp_rock':
      case 'newxp_flamingo': return [{ id: 'talk', label: 'Talk to', enabled: true, durationMs: 0 }];
      default: return [];
    }
  },

  runVerb(target, verbId, engine) {
    if (!run) return false;
    if (target?.classId === 'newxp_item' && verbId === 'pickup') {
      const p = engine.player;
      if (p && (Math.abs(p.x - target.sprite.x) > 220 || Math.abs(p.y - target.sprite.y) > 160)) {
        engine.toast('Get a little closer first.', 2000);
        return true;
      }
      pickUp(engine, run.pickups.find((r) => r.target === target));
      return true;
    }
    if (target?.classId === 'newxp_egg_plant' && verbId === 'harvest') {
      const p = engine.player;
      if (p && (Math.abs(p.x - target.sprite.x) > 170 || Math.abs(p.y - target.sprite.y) > 60)) {
        engine.toast('Jump up to the Egg Plant first.', 2500);
        return true;
      }
      if (!run.data.eggHarvested) engine.pushActivity(LINES.t2Harvest);
      harvestEgg(engine);
      return true;
    }
    if (target?.classId === 'newxp_dustbunny' && verbId === 'give_egg') {
      giveEgg(engine);
      return true;
    }
    if (target?.classId === 'newxp_machine' && verbId === 'choose') {
      if (countItem(engine.inv, 'homestreet_ticket') < 1) engine.toast(HOME_MACHINE.needTicket, 2500);
      else run.data.style = target.nxStyle;
      return true;
    }
    if (target?.classId === 'newxp_rock' && verbId === 'talk') {
      run.data.rockTalk = true;
      if (save.stage === 'island' && save.island === 'home_done') offerLeave(engine, token);
      else if (save.stage === 'island' && target.npc) say(target.npc, LINES.goodLuck, 2500);
      return true;
    }
    if (target?.classId === 'newxp_bag_vendor' && verbId === 'buy') {
      engine.openShop(bagShopProfile(engine));
      return true;
    }
    if (target?.classId === 'newxp_flamingo' && verbId === 'talk') return true;
    return false;
  },

  verbOverride(target, engine) {
    // Progress Way's street spirit is the cheap bag vendor while the bag quest runs.
    if (!target?.classId?.startsWith?.('street_spirit') || engine.streetTsid !== GENTLE_ISLAND.progress_way) return null;
    if (!engine.questState?.active?.buy_two_bags) return null;
    return [{ id: 'newxp_buy_bags', label: 'Buy', enabled: true, durationMs: 0, tooltip: 'The cheap bag vendor' }];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== 'newxp_buy_bags') return null;
    engine.openShop(bagShopProfile(engine));
    return true;
  },

  save() {
    return save;
  },

  restore(slice) {
    hadSave = true;
    save = normalizeNewxpSave(slice);
  },
};

/** Test hooks (pure state only). */
export const __newxpTest = {
  get save() { return save; },
  set save(v) { save = normalizeNewxpSave(v); },
  bagShopProfile,
  // G401: the exit pick and the stranded rescue, with a stub engine and fetch.
  leaveIsland,
  rescueStranded,
  get rooted() { return rooted; },
  set rooted(v) { rooted = Boolean(v); },
  resetExits() { strandChecked = ''; strandRetryAt = 0; },
  // Ticket 26: On to the Big Time's 15 s on a real street.
  leaveFlagTick,
  resetLeave() { leaveSince = 0; leaveFinishing = false; },
  get leaveFinishing() { return leaveFinishing; },
  // Back to Gentle Island (js/newxp-replay.js).
  replayPlan,
  startReplay,
  leaveReplay,
  reconcileReplay,
  finishLeaveQuest,
  pauseAway,
  resetPause() { pauseChecked = false; },
  bubbleTakesEnter,
  // #925: what a stage hides, the one answer windowLocked gives the keys and buttons.
  hud,
  islandHud,
  // #2242: Cloud Level modal/builder hold.
  cloudsModalOpen,
  cloudsBlocked,
  CLOUDS_MODAL_SELECTOR,
  teardown,
};
