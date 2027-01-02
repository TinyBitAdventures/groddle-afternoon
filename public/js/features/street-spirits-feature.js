/**
 * Regional Street Spirits (register G181). game.js spawnVendorNpc still
 * places one Street Spirit on every street whose archived location lists
 * one, selling the street's store; this feature dresses it as its region's
 * spirit (js/street-spirits.js): the Groddle, Firebog or Uralia (zutto)
 * spirit's own CC0 sheets, idle and talk clips, and talk lines. Store,
 * verbs and quests are the same for every spirit in the source, so they
 * are untouched.
 *
 * Behaviour from GameServerJS:
 * - Groddle: paces (#848, js/street-spirits.js GRODDLE_PACE): glides up to
 *   200 px in idle_move, stops in idle_hold, turns 1.65 s later, moves off
 *   10 s after arriving; stands still in idle_hold while the player has its
 *   menu or store open, talks to it, or while it cries, and moves off 1.5 s
 *   after. Talk
 *   while speaking, back to idle_hold after (street_spirit_groddle.js
 *   onConversationEnding 366-368). Its container (click box, name, job
 *   bubble, speech) goes with it. Online its pace runs on the server's clock
 *   (street-objects' sharedClockNow), so every player sees it in one place;
 *   one that stopped for you falls back in step at its next end.
 * - Firebog: idle_move as its idle, never walks (street_spirit_firebog.js
 *   369-388).
 * - Uralia: asleep on the ground (groundIdle); a player within 250 px wakes
 *   it (raise, hoverIdle), it talks with hoverTalk, lowers when they leave,
 *   and turns to face them; "Asset is backwards" (street_spirit_zutto.js
 *   checkForPlayers 369-408, facePlayer 422-429, onInteractionStarting
 *   452-458, onTalking 488-491).
 * - Ix: idle, talk, faces the player on interaction (street_spirit_ix.js
 *   383-396). Placed on no street; QA only.
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=<tsid> on a spirit street
 * (Groddle: GCR10157DMK1L0G Addingfoot Trip; Firebog: GLI57DI72HI153U
 * Somewhat Sump, Shimla Mirch; Uralia: GA910DULG012JIE Punar Grotta,
 * Ilmenskie Deeps), or &spiritdemo=groddle|firebog|zutto|ix to dress the
 * current street's spirit as that variant, &spiritlook=<look> for one look,
 * &spiritautoplay=near|far|talk to stand beside it, 330 px off, or talk to
 * it (&spiritwait=<ms> before talking, default 2500). Canvas:
 * spiritVariant, spiritLook, spiritClip, spiritStreetHub, spiritBob (I362: the bob over its ground).
 *
 * Conversations (register G185, js/street-spirit-talks.js): walking up to
 * the spirit offers its region's next conversation with a call-out bubble;
 * Talk to then runs it step by step in the shared scripted dialogue, once
 * per player. With nothing offered, Talk to keeps the single lines
 * (content.js). Since G189 the ledger is the player's one conversation
 * record (js/conversations.js, saved by features/conversations-feature.js):
 * the first talk of each pair waits for real on its shrine conversation,
 * and the old saved ledger is handed over on load. A talk cut off by a
 * reload opens again at its line when the player is still by the spirit
 * (conversations_login, inc_conversations.js 192-220; G202). QA: &spiritconvo=dev or
 * &convo=dev (the source's dev-server rules: no login wait, no shrine quest,
 * 10 s timeouts), &spiritgates=strict (kept; every gate is real now),
 * &spiritlore=<id,id> (record conversations as told). Canvas:
 * spiritConvoOffered, spiritConvoActive, spiritConvoNext,
 * spiritConvoCompleted, spiritConvoLast.
 *
 * Loneliness (G185, features/spirit-loneliness-feature.js): while this
 * street's spirit is lonely it plays its cry clip (the class prop
 * loneliness_state: Groddle and Firebog idle_cry as their idle, Uralia
 * hoverCry in bursts while it hovers) and offers no conversation, as
 * onPlayerCollision runs lonelinessVisit first (street_spirit.js 541-545).
 * The loneliness feature answers engine.query('spiritCry') and
 * engine.query('spiritLonelyHere').
 *
 * Reminisce (G562, js/spirit-reminisce.js): every spirit's menu has the
 * source's reminisce verb while it has a memory repeat to offer (A Summer's
 * Day, Winter Walk, An Autumn Day; street_spirit.js 207-245), and that verb
 * is the only way back into them. One offer opens its card; more ask which
 * first. Canvas: spiritReminisce (the offers when the menu was drawn),
 * spiritReminisceLast.
 */

import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c1e7c6b1';
import { nearestSurfaceY, walkSurfaceY } from '../walk-surface.js?v=b3938bb1';
import { STREET_SPIRIT_SPEECH_OFFSET } from '../speech-placement.js?v=8f66f47b';
import {
  GRODDLE_PACE,
  SPIRIT_BOB,
  STREET_SPIRIT_ART,
  STREET_SPIRIT_VARIANTS,
  createPacer,
  pacePhase,
  paceRange,
  paceSpeed,
  spiritAnchor,
  spiritBobs,
  spiritBobY,
  spiritCell,
  spiritCrySheet,
  spiritForStreet,
  spiritSheet,
  spiritSheets,
  stepPacer,
  vendorStandInParts,
  zuttoNear,
  zuttoNextClip,
  floorRun,
  SPIRIT_FADE_MS,
  groddlePose,
  leanEase,
  leanMs,
  mixPose,
  poseOffset,
} from '../street-spirits.js?v=4f233f1d';
import {
  TALK_CLASSES,
  TALK_ORDER,
  TALK_RULES,
  SPIRIT_CONVERSATIONS,
  canOffer,
  completeTalk,
  hasCompleted,
  offerBubble,
  offerNext,
  offeredFor,
  talkBeats,
} from '../street-spirit-talks.js?v=080cb1a2';
import { CONVERSATIONS } from '../conversations-data.js?v=f11b7e02';
import {
  adoptLegacyTalks,
  afterRecordRestore,
  clearCurrentState,
  conversationRecord,
  currentState,
  markHeard,
  resumeTarget,
  setCurrentState,
} from '../conversations.js?v=8b5536cc';
import { pcLabel } from '../pc-label.js?v=d54da634';
import { acceptOffer, npcQuestOffers, questStatus } from '../quest-offers.js?v=1178b682';
import { getQuestCatalog } from '../content-catalogs.js?v=3a86ad8f';
import { questRoomConverse } from './quest-instances-feature.js?v=b614ef80';
import { SPIRIT_REMINISCE_TEXT, isStreetSpiritClass, spiritReminisceOffers, withReminisceVerb } from '../spirit-reminisce.js?v=45d53f46';
import { questDoneAt } from '../quests.js?v=58d15107';
import { SPIRIT_MEMORY, SUMMERS_DAY_QUEST_ID, noteSpiritMemoryNo, spiritMemoryLine } from '../summers-day.js?v=4c76cff7';
import { APRIL_TALK, aprilFirstOn, aprilRole, createAprilTalk, stepAprilTalk } from '../april-first.js?v=0fcccf0a';

export const STREET_SPIRITS_FEATURE_ID = 'street-spirits';
const TALK_MS = 5000; // the remake's talk bubble; the source talks until the conversation ends

let loader = null;
let generation = 0;
/** { target, variant, look, sprite, clip, done, talkUntil, near } */
let spirit = null;
/** The player's conversation record (js/conversations.js; the conversations feature saves it). */
const record = () => conversationRecord();
let sessionStart = Date.now();
/** The street's vendor spirit and its region, known before its art loads. */
let talkTarget = null;
let talkVariant = '';
let streetEnteredAt = 0;
let wasNear = false;
let nextCheckAt = 0;
/** Until when its offer bubble is up (I1310: the April 1 greeting waits for it). */
let offerUntil = 0;
/** I1668: it has called you over for A Summer's Day on this visit to the street. */
let memoryCalled = false;
/** { id, variant, target } while a conversation is open. */
let active = null;
let lastTalk = '';
let publishAt = 0;
/** conversations_login: one try per load, for 15 s after the first street. */
let resume = { pending: true, until: 0 };
const RESUME_WINDOW_MS = 15000;

function publish(engine) {
  engine.setData('spiritVariant', spirit?.variant || '');
  engine.setData('spiritLook', spirit?.look || '');
  engine.setData('spiritClip', spirit?.clip || '');
  // #848: the pace: mode, x and facing (empty where the spirit does not pace).
  const p = spirit?.pacer;
  engine.setData('spiritPace', p ? `${p.mode}:${Math.round(spirit.target.sprite.x)}:${p.dir}` : '');
  engine.setData('spiritPaceRange', p ? `${Math.round(p.range.left)},${Math.round(p.range.right)}` : '');
  // I362: the bob's offset over its ground, in tenths of a game px (QA).
  engine.setData('spiritBob', spirit ? String(Math.round((spirit.target.sprite.y - spirit.baseY) * 10) / 10) : '');
}

/** The source's dev-server rules: ?spiritconvo=dev, or ?convo=dev for every teller. */
function devRules(engine) {
  return engine.param('spiritconvo') === 'dev' || engine.param('convo') === 'dev';
}

function talkCtx(engine, now) {
  return {
    now,
    dev: devRules(engine),
    strict: engine.param('spiritgates') === 'strict',
    sessionStart,
    streetEnteredAt,
    shrinesDone: questStatus(engine.questState || {}, TALK_RULES.shrineQuest) === 'done',
    shrinesDoneAt: questDoneAt(engine.questState || {}, TALK_RULES.shrineQuest), // inc_conversations.js 99
  };
}

/** Where the region's conversations stand: the first untold one and why it waits. */
function nextStatus(engine, now) {
  const order = TALK_ORDER[talkVariant] || [];
  const id = order.find((c) => !hasCompleted(record(), c));
  if (!id) return order.length ? 'all-told' : '';
  if (offeredFor(record(), talkVariant).includes(id)) return `${id}:offered`;
  const res = canOffer(record(), id, talkCtx(engine, now));
  return `${id}:${res.ok ? 'ready' : res.reason}`;
}

function publishTalk(engine, now = Date.now()) {
  engine.setData('spiritConvoOffered', talkVariant ? offeredFor(record(), talkVariant).join(',') : '');
  engine.setData('spiritConvoActive', active?.id || '');
  engine.setData('spiritConvoNext', talkVariant ? nextStatus(engine, now) : '');
  engine.setData('spiritConvoCompleted', Object.values(record().completed).flatMap((row) => Object.keys(row)).join(','));
  engine.setData('spiritConvoLast', lastTalk);
}

/**
 * The Street Spirit's collision box: apiSetHitBox(400, 400) (street_spirit.js 430,
 * street_spirit_groddle.js 375 and 386), 200 px either side of it and 400 px up from its feet, read
 * as the other tellers' boxes are (features/conversations-feature.js inBox). It was 90 x 120 here.
 */
export const SPIRIT_HIT_BOX = Object.freeze([400, 400]);

export function inSpiritBox(player, sprite, [w, h] = SPIRIT_HIT_BOX) {
  if (!player || !sprite) return false;
  return Math.abs(player.x - sprite.x) <= w / 2 && player.y <= sprite.y + 40 && player.y >= sprite.y - h;
}

/** street_spirit onPlayerCollision: a player walking up gets the next conversation offered. */
function tickOffer(engine, now) {
  const t = talkTarget;
  const p = engine.player;
  if (!t || !p || active || !t.sprite || t.sprite.destroyed) return;
  // G185: a lonely spirit's collision is the loneliness visit (street_spirit.js 541-545).
  if (engine.query?.('spiritLonelyHere', engine)) return;
  // Gap 3: a spirit offering a project offers no conversation (onPlayerCollision, street_spirit.js 547).
  if (engine.query?.('spiritHasJobs', t, engine) === true) return;
  const near = inSpiritBox(p, t.sprite);
  const dev = devRules(engine);
  // Collision fires on the way in; dev QA keeps checking while the player stands there.
  const entering = near && (!wasNear || (dev && now >= nextCheckAt));
  wasNear = near;
  if (!entering) return;
  nextCheckAt = now + 1000;
  if (engine.busy?.() || engine.transientInstance?.()) return;
  // A plain or an Ix spirit tells no stories, but has the memory (street_spirit.js 557-575).
  const res = TALK_ORDER[talkVariant] ? offerNext(record(), talkVariant, talkCtx(engine, now)) : { id: '', reason: '' };
  if (!res.id) {
    if (res.reason) lastTalk = `held:${res.reason}`;
    callForMemory(engine, t, now);
    return;
  }
  lastTalk = `offered:${res.id}`;
  engine.say(t, offerBubble(undefined, pcLabel(engine)), TALK_RULES.bubbleMs);
  offerUntil = now + TALK_RULES.bubbleMs;
  engine.save();
}

/** I1668: what this Spirit would say to ask you to A Summer's Day, or '' (js/summers-day.js SPIRIT_MEMORY). */
function memoryLine(engine, now) {
  if (!engine.questState || engine.questOffersHeld?.() || engine.query?.('spiritLonelyHere', engine) || engine.canOfferStoryQuest?.(SUMMERS_DAY_QUEST_ID) !== true) return '';
  return spiritMemoryLine(engine.questState, { level: Number(engine.pc?.level) || 1, name: pcLabel(engine), now });
}

/** With nothing else to offer it calls you over, once a visit to the street; a story already waiting is what it would tell. */
function callForMemory(engine, target, now) {
  if (memoryCalled || offeredFor(record(), talkVariant).length) return;
  const line = memoryLine(engine, now);
  if (!line) return;
  memoryCalled = true;
  engine.say(target, line, SPIRIT_MEMORY.bubbleMs);
  offerUntil = now + SPIRIT_MEMORY.bubbleMs;
  engine.setData('spiritMemory', 'called');
}

/** Talk to: the memory's own offer card from this Spirit. */
function offerMemory(engine, target) {
  if (!memoryLine(engine, Date.now())) return false;
  const opened = engine.openStoryQuestOffer?.(SUMMERS_DAY_QUEST_ID, {
    kicker: target?.label || 'Street Spirit',
    acceptLabel: SPIRIT_REMINISCE_TEXT.accept,
    declineLabel: SPIRIT_REMINISCE_TEXT.decline,
    onDecline: () => {
      noteSpiritMemoryNo(engine.questState);
      engine.setData('spiritMemory', 'not-now');
      engine.say(target, SPIRIT_MEMORY.notNow, SPIRIT_MEMORY.bubbleMs);
      engine.save();
    },
  }) === true;
  if (opened) engine.setData('spiritMemory', 'offered');
  return opened;
}

/** conversations_set_current_state: the spirit and the line the player is on. */
function saveState(engine, variant, id, target, step) {
  setCurrentState(record(), { cls: TALK_CLASSES[variant], id, step, street: engine.streetTsid || '', x: target.sprite?.x || 0, y: target.sprite?.y || 0 });
}

/** talk_to: run the first conversation this region's spirits have offered, or (resume) the saved one from its line. */
function startConversation(engine, target, now, from = null) {
  const id = from ? from.id : offeredFor(record(), talkVariant)[0];
  if (!id || !engine.scriptedDialogue || !SPIRIT_CONVERSATIONS[id]) return false;
  const def = SPIRIT_CONVERSATIONS[id];
  const variant = talkVariant;
  active = { id, variant, target };
  lastTalk = `talking:${id}`;
  // Only a state saved before this load resumes.
  resume.pending = false;
  markHeard(record(), id, now);
  if (spirit?.target === target) spirit.talkUntil = Infinity;
  const all = talkBeats(id);
  const start = from ? Math.min(Math.max(0, from.step), all.length - 1) : 0;
  saveState(engine, variant, id, target, start);
  engine.save();
  const beats = all.slice(start).map((beat, k) => {
    const i = start + k;
    if (i === all.length - 1) return beat;
    return { ...beat, onAnswer: () => {
      saveState(engine, variant, id, target, i + 1);
      engine.save();
    } };
  });
  engine.scriptedDialogue({
    title: def.title,
    kicker: target.state?.vendorLabel || 'Street Spirit',
    beats,
    cancelable: true,
    cancelLabel: 'Close',
    // DIALOGENTER: a talk: Close only leaves, so Enter gives the answer.
    talk: true,
    onComplete: () => {
      completeTalk(record(), variant, id, Date.now());
      clearCurrentState(record());
      lastTalk = `completed:${id}`;
      endConversation(engine);
      engine.pushActivity(`You talked to the Street Spirit: ${def.title}.`);
      engine.save();
    },
  });
  publishTalk(engine, now);
  return true;
}

/**
 * conversations_login 192-220, once per load: a spirit talk cut off by a
 * reload opens again at its line when this street's spirit is in range
 * (300 x 150 px). Other tellers' states are the conversations feature's.
 */
function resumeTick(engine, now) {
  if (!resume.pending || active || !engine.player || !streetEnteredAt) return;
  const st = currentState(record());
  if (!st || !Object.values(TALK_CLASSES).includes(st.cls)) {
    resume.pending = false;
    return;
  }
  if (!resume.until) resume.until = now + RESUME_WINDOW_MS;
  if (now > resume.until) {
    resume.pending = false;
    lastTalk = `kept:${st.id}:${st.step}`;
    return;
  }
  const t = talkTarget;
  if (!t?.sprite || t.sprite.destroyed || TALK_CLASSES[talkVariant] !== st.cls || SPIRIT_CONVERSATIONS[st.id]?.variant !== talkVariant) return;
  if (engine.busy?.() || engine.transientInstance?.() || engine.questDialogueOpen?.()) return;
  if (!resumeTarget(record(), { street: engine.streetTsid, player: engine.player, targets: [{ cls: st.cls, x: t.sprite.x, y: t.sprite.y }] })) return;
  resume.pending = false;
  lastTalk = `resumed:${st.id}:${st.step}`;
  if (spirit && spirit.target === t) startTalk(engine, now);
  startConversation(engine, t, now, { id: st.id, step: st.step });
}

/** The dialogue closed (told or not): stop the talk clip. An untold conversation stays offered. */
function endConversation(engine) {
  if (active && lastTalk === `talking:${active.id}`) lastTalk = `closed:${active.id}`;
  active = null;
  if (spirit && spirit.talkUntil === Infinity) spirit.talkUntil = Date.now();
  publishTalk(engine);
}

/** QA: &spiritlore=<id,id> records those conversations as told (any id, e.g. facts_of_the_giants_4, under its first teller). */
function seedLore(engine) {
  const ids = String(engine.param('spiritlore') || '').split(',').map((s) => s.trim()).filter((s) => /^\w+$/.test(s));
  const rec = record();
  for (const id of ids) {
    if (hasCompleted(rec, id)) continue;
    const variant = SPIRIT_CONVERSATIONS[id]?.variant;
    // Old enough that the 30-minute gap after a completion has passed.
    const at = Date.now() - TALK_RULES.offerTimeoutMs - 1000;
    if (variant) completeTalk(rec, variant, id, at);
    else (rec.completed[CONVERSATIONS[id]?.tellers[0] || 'qa_lore'] ||= {})[id] = at;
  }
}

function vendorSpirit(engine) {
  return (engine.interactables || []).find(
    (it) => String(it.classId || '').startsWith('street_spirit_') && it.state?.vendorKey && it.sprite && !it.sprite.destroyed
  );
}

/** G185: the cry clip loads only when a spirit is lonely; it keeps the look's ground line. */
function clipDef(s, clip) {
  return clip === 'cry' ? spiritCrySheet(s.variant, s.look) : spiritSheet(s.variant, s.look, clip);
}

/** #1006: the clip's sheet is there to switch to (asking starts a lazy one's load). */
function clipReady(s, clip) {
  const def = clipDef(s, clip);
  return Boolean(def) && loader.clip(def).length > 0;
}

function setClip(s, clip, startMs = 0) {
  const def = clipDef(s, clip);
  // #1006: the first clip may show its placeholder until it lands; a switch waits for its sheet (lite
  // mode loads on use), the clip before holding, and is asked again (the pace, the talk code).
  const frames = def ? (s.clip ? loader.clip(def) : loader.frames(def)) : [];
  if (!frames.length && def && clip === 'cry') loader.load(def);
  if (!frames.length || s.sprite.destroyed) return;
  const a = def.anchor || spiritAnchor(s.variant, s.look);
  s.sprite.anchor.set(a.x, a.y);
  s.clip = clip;
  if (s.april) return showAprilPicture(s, loader.frames(s.april.sheet)); // one still picture for every clip
  s.done = false;
  s.sprite.textures = frames;
  s.sprite.loop = !def.once;
  s.sprite.animationSpeed = pixiSpeed(def.fps);
  s.sprite.onComplete = def.once ? () => { s.done = true; } : null;
  // #848: a turn seen part way through (arriving at the street mid-turn) starts where the clock has it.
  const at = Math.max(0, Math.floor((startMs / 1000) * def.fps));
  s.sprite.gotoAndPlay(def.once ? Math.min(frames.length - 1, at) : at % frames.length);
}

/** The art stands this far below its container's ground. */
const SPIRIT_SPRITE_Y = 2;

/** Hide the stand-in body and put the region's spirit in its place, moving the name above it. */
export function dress(engine, target, variant, look) {
  const { PIXI } = engine;
  const g = target.sprite;
  // #757: by name, never by place: a glow rim drawn before the art loaded sits first.
  const { body, label } = vendorStandInParts(g);
  const box = spiritCell(variant, look);
  const anchor = spiritAnchor(variant, look);
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  spr.anchor.set(anchor.x, anchor.y);
  spr.y = SPIRIT_SPRITE_Y;
  if (body) body.visible = false;
  g.addChildAt(spr, 0);
  const h = box.crop.h;
  // The name above its head.
  if (label) label.y = -h - 8;
  // Speech bubbles sit over the art (game.js positionSpeechBubble), not the
  // container's bounds with the name label, nor the 170 px cap for unknown
  // sprites: the large Firebog spirit is 244 px tall. The art stands 2 px low.
  target.artHeight = h - 2;
  // Every Street Spirit's conversation_offset_x/y, 0 and 60 (street_spirit*.js
  // classProps 26-27): its bubbles point 60 px down into its art, which keeps
  // the Firebog's in view beside the player (G214, js/speech-placement.js).
  target.speechOffset = STREET_SPIRIT_SPEECH_OFFSET;
  const def = STREET_SPIRIT_VARIANTS[variant];
  target.state.spiritVariant = variant;
  target.state.spiritClass = def.classTsid;
  if (def.dialogueKey !== 'street_spirit') target.state.spiritDialogue = def.dialogueKey;
  else delete target.state.spiritDialogue;
  // I362: the bob rides on the container over `baseY`, its ground (the pace moves baseY); its own start.
  spirit = { target, variant, look, sprite: spr, clip: '', done: false, talkUntil: 0, near: false, pacer: null, groundY: g.y, baseY: g.y, bobPhase: Math.random() * 2 * SPIRIT_BOB.halfMs, bobWeight: 0, bobAt: 0, april: null, aprilTalk: createAprilTalk() };
  setClip(spirit, def.idle);
  spirit.pacer = makePacer(engine, spirit);
  return spirit;
}

/* ------------------------------------------------------------------ */
/* I1310: April 1 (js/april-first.js)                                   */
/* ------------------------------------------------------------------ */

function showAprilPicture(s, frames) {
  s.sprite.anchor.set(s.april.anchor.x, s.april.anchor.y);
  s.sprite.textures = frames;
  s.sprite.onComplete = null;
  s.sprite.gotoAndStop(0);
}

/**
 * On April 1 one Groddle spirit is played by an early drawing of it. Its pace, bob, talks and store go on
 * under it. Checked every frame, so it changes and changes back by itself, once the picture is there.
 */
function tickApril(engine, s, now) {
  const role = s.variant === 'groddle' && aprilFirstOn(engine) ? aprilRole('street_spirit', engine.streetTsid) : null;
  if (role !== s.april) {
    const frames = loader.clip(role ? role.sheet : clipDef(s, s.clip));
    if (!frames.length) return;
    s.april = role;
    s.aprilTalk = createAprilTalk();
    // Upright: a lean is measured on its own art's poses.
    dropFade(s);
    s.lean = null;
    s.sprite.rotation = 0;
    s.sprite.position.set(0, SPIRIT_SPRITE_Y);
    const h = role ? role.h + role.lift : spiritCell(s.variant, s.look).crop.h;
    const { label } = vendorStandInParts(s.target.sprite);
    if (label) label.y = -h - 8;
    s.target.artHeight = h - 2;
    // Its face is high on the drawing: bubbles point at the top of it, not 60 px in.
    s.target.speechOffset = role ? { x: 0, y: 0 } : STREET_SPIRIT_SPEECH_OFFSET;
    if (!role) engine.closeSay?.(s.target);
    setClip(s, s.clip);
  }
  if (!s.april) return;
  const free = !engine.busy?.() && !active && now >= offerUntil && !engine.query?.('spiritLonelyHere', engine);
  const line = stepAprilTalk(s.aprilTalk, { near: inSpiritBox(engine.player, s.target.sprite), free, now, lines: s.april.lines });
  if (line) engine.say(s.target, line, APRIL_TALK.lineMs);
}

/* ------------------------------------------------------------------ */
/* #848: the Groddle spirit's pace                                      */
/* ------------------------------------------------------------------ */

// #1034: floorRun moved to street-spirits.js (the planner keeps nodes off the pace too); re-exported here.
export { floorRun };

/** A Groddle spirit on an ordinary street paces (not in a private place or scene; QA &spiritpace=off). */
function makePacer(engine, s) {
  if (s.variant !== 'groddle' || engine.param('spiritpace') === 'off') return null;
  if (engine.transientInstance?.()) return null;
  const g = s.target.sprite;
  const run = floorRun(engine.platforms, g.x, g.y);
  const range = paceRange({ x: g.x, floorLeft: run.left, floorRight: run.right, worldW: Number(engine.worldW) || Infinity });
  if (!range) return null;
  const speed = paceSpeed(engine.streetTsid);
  const moveMs = Math.round(((range.right - range.left) / speed) * 1000);
  return createPacer({ range, speed, phase: pacePhase(engine.streetTsid, 2 * (moveMs + GRODDLE_PACE.waitMs)) });
}

/** The pace's clock: the realtime server's time on a shared street (every player in step), else this page's. */
function paceNow(engine, now) {
  const shared = engine.query?.('sharedClockNow', engine);
  return Number.isFinite(shared) ? shared : now;
}

/**
 * What stops it (onInteractionStarting -> stopMoving): this player's menu or timed verb on it, its
 * store open, talking (its talk clip or a conversation or offer open beside it) or crying (startMoving
 * 739). Not the mouse over it: the client sent doMouseOver only for 'npc' classes with indicators
 * (LocationItemstackView.as 304-311), and the footage shows it gliding on under the pointer.
 */
function paceHeld(engine, s, now) {
  const t = s.target;
  if (s.talkUntil && now < s.talkUntil) return true;
  if (active?.target === t) return true;
  if (engine.actingOn?.(t)) return true;
  if (t.state?.vendorKey && engine.shopOpen?.(t.state.vendorKey)) return true;
  if (lonelyCry(engine)) return true;
  if (engine.questDialogueOpen?.() && inSpiritBox(engine.player, t.sprite)) return true;
  return false;
}

/** Each frame: move the container (click box, name, bubbles) along the pace and play its clip. */
function tickPace(engine, now) {
  const s = spirit;
  const g = s.target.sprite;
  const held = paceHeld(engine, s, now);
  const step = stepPacer(s.pacer, paceNow(engine, now), { held });
  if (Math.abs(step.x - g.x) > 0.01) {
    g.x = step.x;
    const y = walkSurfaceY(engine.platforms, g.x, s.baseY, { up: 12, down: 12 });
    if (y != null) s.baseY = y;
  }
  // Talk and cry clips are the talk and loneliness code's (onTick); the pace picks the clip otherwise.
  const paced = !(s.talkUntil || s.clip === 'cry' || lonelyCry(engine));
  const want = step.clip === 'idle' ? STREET_SPIRIT_VARIANTS.groddle.idle : step.clip;
  // #1006: not before its sheet is there (no crossfade into a clip that cannot show yet).
  const change = paced && want !== s.clip && clipReady(s, want);
  // It leans out of the pose it is in (its facing as it was) and into the new clip's.
  if (change && s.paced) startLean(engine, s, now, want);
  // Polarity switched (LocationItemstackView.as 124): the Groddle art faces left unflipped.
  s.sprite.scale.x = step.dir === 'right' ? -1 : 1;
  if (change) setClip(s, want, step.clipMs ?? step.turnMs ?? 0);
  s.paced = true;
}

/** The pose this sprite draws right now, before any lean is added. */
function ownPose(s) {
  return groddlePose(s.look, s.clip, s.sprite.currentFrame, s.sprite.scale.x < 0);
}

/** The pose on screen: `own`, or on the way to it from where the last clip left the body. */
function shownPose(s, own, now) {
  return s.lean ? mixPose(s.lean.from, own, leanEase(now - s.lean.start, s.lean.ms)) : own;
}

/**
 * #848, W82: no two of the pace's clips meet on one pose in Tiny Speck's art, and Glitch cut between them.
 * Here the body leans from the pose it was in to the new clip's (js/street-spirits.js GRODDLE_LEAN), and the
 * old frame fades over the new one in the same pose, so nothing is ever seen twice (EwIsHFCAjiA 7.4 to 7.5 s: Glitch's cut from
 * idle_hold to the glide, within one recorded frame). Call it before the clip or the facing changes.
 */
function startLean(engine, s, now, next) {
  const old = s.sprite;
  if (s.april) return;
  if (!old?.parent || !old.texture || old.texture === engine.PIXI.Texture.EMPTY) return;
  const own = ownPose(s);
  const from = shownPose(s, own, now);
  dropFade(s);
  s.lean = { from, start: now, ms: leanMs(next) };
  // Beside the spirit's container, not in it: the hover rim traces the container's art parts.
  const box = old.parent;
  const layer = box.parent;
  if (!layer) return;
  const ghost = new engine.PIXI.Sprite(old.texture);
  ghost.anchor.set(old.anchor.x, old.anchor.y);
  ghost.scale.set(old.scale.x * box.scale.x, old.scale.y * box.scale.y);
  ghost.zIndex = box.zIndex;
  ghost.eventMode = 'none';
  ghost.label = 'spirit-crossfade';
  layer.addChildAt(ghost, layer.getChildIndex(box) + 1);
  s.fade = { sprite: ghost, start: now, box, own };
}

/** Each frame, once the spirit has its place: lean the clip, and the old frame fading over it, into one pose. */
function tickLean(s, now) {
  if (!s.lean) return;
  const own = ownPose(s);
  const pose = shownPose(s, own, now);
  const at = poseOffset(own, pose);
  s.sprite.rotation = at.rotation;
  s.sprite.position.set(at.x, SPIRIT_SPRITE_Y + at.y);
  tickFade(s, pose, now);
  if (now - s.lean.start >= s.lean.ms) s.lean = null;
}

function tickFade(s, pose, now) {
  const f = s.fade;
  if (!f) return;
  const k = (now - f.start) / SPIRIT_FADE_MS;
  if (k >= 1 || f.sprite.destroyed || f.box.destroyed) return dropFade(s);
  // It keeps to the spirit (the glide has begun under it).
  const at = poseOffset(f.own, pose);
  f.sprite.rotation = at.rotation;
  f.sprite.position.set(f.box.x + at.x * f.box.scale.x, f.box.y + (SPIRIT_SPRITE_Y + at.y) * f.box.scale.y);
  f.sprite.alpha = (1 - k) * (1 - k);
}

function dropFade(s) {
  if (s.fade?.sprite && !s.fade.sprite.destroyed) s.fade.sprite.destroy();
  s.fade = null;
}

/** I362: how long the bob takes to come in or settle (Uralia rising to hover, reduced motion turned on). */
const SPIRIT_BOB_EASE_MS = 300;

const reducedMotion = () => {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
};

/**
 * I362: the spirit's bob (js/street-spirits.js spiritBobY), an offset on its container over its ground,
 * idle and pacing alike; Uralia's hover state has its own in the art, and reduced motion has none.
 */
function tickBob(s, now) {
  const g = s.target.sprite;
  const dt = s.bobAt ? Math.min(100, Math.max(0, now - s.bobAt)) : 0;
  s.bobAt = now;
  const want = spiritBobs(s.variant, s.clip) && !reducedMotion() ? 1 : 0;
  const step = dt / SPIRIT_BOB_EASE_MS;
  s.bobWeight = want > s.bobWeight ? Math.min(want, s.bobWeight + step) : Math.max(want, s.bobWeight - step);
  g.y = s.baseY + s.bobWeight * spiritBobY(now, s.bobPhase);
}

function face(s, player, backwards) {
  if (!player) return;
  const right = player.x > s.target.sprite.x;
  // zutto.js facePlayer: "Asset is backwards", so it flips to face a player on the right.
  s.sprite.scale.x = (backwards ? right : !right) ? -1 : 1;
}

function tickZutto(engine, now) {
  const s = spirit;
  const talking = now < s.talkUntil;
  const near = talking || zuttoNear(s.target.sprite, engine.player);
  if (near && !s.near) face(s, engine.player, true);
  s.near = near;
  if (talking) {
    if (s.clip === 'hover' || s.clip === 'cry' || (s.clip === 'raise' && s.done)) setClip(s, 'talk');
    return;
  }
  if (s.clip === 'talk') {
    setClip(s, 'hover');
    return;
  }
  // G185: zutto.js declareLoneliness 410-418: hoverCry for 5 s, only while it hovers.
  const cry = lonelyCry(engine);
  if (near && cry && s.clip === 'hover') {
    setClip(s, 'cry');
    return;
  }
  if (near && !cry && s.clip === 'cry') {
    setClip(s, 'hover');
    return;
  }
  const next = zuttoNextClip(s.clip, near, s.done);
  if (next !== s.clip) setClip(s, next);
}

/** G185: whether the loneliness feature wants this street's spirit crying now. */
function lonelyCry(engine) {
  return engine.query?.('spiritCry', engine) === true;
}

function startTalk(engine, now) {
  const s = spirit;
  s.talkUntil = now + TALK_MS;
  if (s.variant === 'zutto') {
    face(s, engine.player, true);
    if (s.clip === 'hover') setClip(s, 'talk');
    return;
  }
  if (s.variant === 'ix') face(s, engine.player, false);
  // W82: talked to on its way, it straightens up into its talk clip.
  if (s.paced && s.clip !== STREET_SPIRIT_VARIANTS[s.variant].talk) startLean(engine, s, now, 'talk');
  setClip(s, STREET_SPIRIT_VARIANTS[s.variant].talk);
}

/** The QA &spiritautoplay=far offsets tried, nearest 330 first (all past the 250 px wake box). */
const FAR_DX = [330, -330, 300, -300, 380, -380, 430, -430, 280, -280];

/**
 * Where &spiritautoplay=far stands the player (G239): outside the Uralia
 * spirit's wake box (|dx| and |dy| under 250, street_spirit_zutto.js
 * checkForPlayers 377) and with the spirit still on screen. A floor at the
 * spirit's own height 280-430 px to either side wins. A spirit on a short
 * deck (Somewhat Sump's sits on a 330 px deck above the ground) has none,
 * so the player stands 330 px off on the floor nearest that height and the
 * camera is lifted (lookY, negative is up) until the spirit's head is in
 * the view (the point of this QA), but never past the player's feet at the
 * view's bottom edge. The camera follows its target at `anchor` of the
 * view's height (movement.js cameraTargetY).
 */
export function spiritFarSpot(platforms, x, y, { artHeight = 120, viewH = 408, anchor = 0.75 } = {}) {
  for (const dx of FAR_DX) {
    const sy = walkSurfaceY(platforms, x + dx, y, { up: 60, down: 60 });
    if (sy != null) return { x: x + dx, y: sy, lookY: 0 };
  }
  for (const dx of [330, -330]) {
    const sy = nearestSurfaceY(platforms, x + dx, y);
    if (sy == null) continue;
    const top = Math.max(y - artHeight - 12, sy - viewH);
    const lookY = Math.min(0, Math.round(top + anchor * viewH - sy));
    return { x: x + dx, y: sy, lookY };
  }
  return { x: x + 330, y, lookY: 0 };
}

let farLook = false;

function autoplay(engine) {
  const mode = engine.param('spiritautoplay');
  if (!mode || !spirit || !engine.player) return;
  const g = spirit.target.sprite;
  // far: beyond the Uralia spirit's 250 px wake radius, still on screen.
  const spot = mode === 'far'
    ? spiritFarSpot(engine.platforms, g.x, g.y, { artHeight: Number(spirit.target.artHeight) || 120, viewH: engine.camera?.h || 408 })
    : { x: g.x + 80, y: g.y, lookY: 0 };
  engine.player.x = spot.x;
  engine.player.y = spot.y - 4;
  engine.player.vx = 0;
  engine.player.vy = 0;
  if (spot.lookY) {
    farLook = true;
    engine.setCameraLook?.(0, spot.lookY);
  }
  engine.setData('spiritAutoplaySpot', `${Math.round(spot.x)},${Math.round(spot.y)},${spot.lookY}`);
  // QA for speech bubbles near the top of the view: lift the spirit by N px.
  const lift = Number(engine.param('spiritlift')) || 0;
  if (lift > 0) g.y -= lift;
  if (mode !== 'talk') return;
  setTimeout(() => {
    if (!spirit) return;
    const verb = (engine.targetVerbs(spirit.target) || []).find((v) => v.id === 'talk_to');
    if (verb) engine.beginVerb(spirit.target, verb);
  }, Math.max(0, Number(engine.param('spiritwait')) || 2500));
}

/* ------------------------------------------------------------------ */
/* G562: reminisce                                                      */
/* ------------------------------------------------------------------ */

const AUTUMN_REPEAT = 'an_autumn_day_part2';
const AUTUMN_PART1 = 'an_autumn_day';

function reminisceCtx(engine) {
  return {
    level: engine.pc?.level,
    xp: engine.pc?.xp,
    inv: engine.inv,
    pc: engine.pc,
    now: Date.now(),
    // an_autumn_day_part2.js canOffer 73-87, answered by features/quest-instances-feature.js.
    customPrereq: (id, prereq) => engine.questCustomPrereq?.(id, prereq) === true,
  };
}

/**
 * The Autumn repeat's offer card from this spirit, or null (the offer engine: its npc trigger and canOffer).
 * #1097: a part 1 that failed and was let go (quest-offers.js releaseFailedQuest) is the spirit's to
 * offer again in its place, so the memory is never out of reach.
 */
function autumnCard(engine, target) {
  const offered = npcQuestOffers(engine.questState, target.classId, engine.pc, reminisceCtx(engine)).offered;
  return offered.find((c) => c.classTsid === AUTUMN_REPEAT) || offered.find((c) => c.classTsid === AUTUMN_PART1) || null;
}

/** The repeats this spirit can offer now (Summer and Winter: game.js's own checks; Autumn: the offer engine). */
function reminisceOffers(engine, target) {
  const qs = engine.questState;
  if (!qs || !isStreetSpiritClass(target?.classId)) return [];
  return spiritReminisceOffers({
    done: (id) => (qs.completed || []).includes(id),
    canOffer: (id) => (id === AUTUMN_REPEAT ? Boolean(autumnCard(engine, target)) : engine.canOfferStoryQuest?.(id) === true),
  });
}

function offerRepeat(engine, target, id) {
  const kicker = target?.label || 'Street Spirit';
  engine.setData('spiritReminisceLast', `offer:${id}`);
  if (id !== AUTUMN_REPEAT) {
    engine.openStoryQuestOffer?.(id, { kicker, acceptLabel: SPIRIT_REMINISCE_TEXT.accept, declineLabel: SPIRIT_REMINISCE_TEXT.decline });
    return;
  }
  const card = autumnCard(engine, target);
  if (!card) return;
  engine.offerQuestDialogue({
    title: card.title,
    kicker,
    beats: card.beats,
    acceptLabel: SPIRIT_REMINISCE_TEXT.accept,
    declineLabel: SPIRIT_REMINISCE_TEXT.decline,
    note: card.moveNote,
    onAccept: () => {
      // quest-instances-feature starts the room for an accepted, managed quest (maybeStartAccepted).
      const result = acceptOffer(engine.questState, card.classTsid, reminisceCtx(engine));
      engine.setData('spiritReminisceLast', result.ok ? `accepted:${card.classTsid}` : `accept-failed:${card.classTsid}`);
      if (result.ok) engine.pushActivity(`New quest: ${card.title}`);
      engine.save();
      engine.updateHud?.();
    },
    // npc_conversation.js: a declined NPC offer is simply asked again next time.
    onDecline: () => engine.setData('spiritReminisceLast', `declined:${id}`),
  });
}

/** reminisce -> offerQuests (npc_quests.js 190-350): one offer opens its card, more ask which. */
function openReminisce(engine, target) {
  const offers = reminisceOffers(engine, target);
  if (!offers.length) return false;
  if (offers.length === 1) {
    offerRepeat(engine, target, offers[0]);
    return true;
  }
  const label = target?.label || 'Street Spirit';
  engine.setData('spiritReminisceLast', 'choose');
  questRoomConverse(engine, {
    kicker: label,
    text: SPIRIT_REMINISCE_TEXT.choose,
    choices: [
      ...offers.map((id) => ({ label: getQuestCatalog()?.[id]?.title || id, value: id })),
      { label: SPIRIT_REMINISCE_TEXT.cancel, value: '', cancel: true },
    ],
  }).then((id) => {
    // Asked again: an hour may have run out or a run started while the question was up.
    if (id && reminisceOffers(engine, target).includes(id)) setTimeout(() => offerRepeat(engine, target, id), 0);
    else engine.setData('spiritReminisceLast', 'cancel');
  });
  return true;
}

export const streetSpiritsFeature = {
  id: STREET_SPIRITS_FEATURE_ID,

  /** G562: the reminisce verb, after Browse goods in a spirit's menu while it has a repeat to offer (else not shown). */
  decorateVerbs(target, verbs, engine) {
    if (!isStreetSpiritClass(target?.classId)) return null;
    const offers = reminisceOffers(engine, target);
    engine.setData('spiritReminisce', offers.join(','));
    return withReminisceVerb(verbs, offers);
  },

  init(engine) {
    loader = createSheetLoader(engine.PIXI);
    sessionStart = Date.now();
    resume = { pending: true, until: 0 };
    seedLore(engine);
    // The conversations feature restores the record after this one: seed again then.
    afterRecordRestore(() => seedLore(engine));
    publish(engine);
  },

  onStreetEnter(street, engine) {
    generation += 1;
    const mine = generation;
    if (spirit) dropFade(spirit);
    spirit = null;
    if (active) endConversation(engine);
    const target = vendorSpirit(engine);
    engine.setData('spiritStreetHub', String(engine.street?.hubId || ''));
    streetEnteredAt = Date.now();
    wasNear = false;
    offerUntil = 0;
    memoryCalled = false;
    talkTarget = target || null;
    talkVariant = '';
    if (!target) {
      publish(engine);
      publishTalk(engine);
      return;
    }
    const forced = engine.param('spiritdemo') || '';
    const pick = spiritForStreet({ hubId: engine.street?.hubId, tsid: engine.streetTsid }, forced);
    talkVariant = TALK_CLASSES[pick.variant] ? pick.variant : '';
    publishTalk(engine);
    const wantLook = engine.param('spiritlook');
    const look = wantLook && STREET_SPIRIT_ART[pick.variant].looks[wantLook] !== undefined ? wantLook : pick.look;
    // #1006: the spirit paces through its clips on this street, so they all load now (lite mode
    // loads a sheet on use: each turn showed the blank placeholder until its sheet landed).
    const sheets = spiritSheets(pick.variant, look);
    // I1310: the day's picture first, so its own is not seen before it.
    const april = pick.variant === 'groddle' && aprilFirstOn(engine) ? aprilRole('street_spirit', engine.streetTsid) : null;
    Promise.all([...sheets, ...(april ? [april.sheet] : [])].map((def) => loader.want(def))).then(() => {
      if (mine !== generation || target.sprite.destroyed) return;
      // Keep the stand-in if the art did not load.
      if (!sheets.every((def) => loader.ready(def))) return;
      dress(engine, target, pick.variant, look);
      tickApril(engine, spirit, Date.now());
      autoplay(engine);
      publish(engine);
    });
  },

  onStreetClear(engine) {
    generation += 1;
    if (spirit) dropFade(spirit);
    spirit = null;
    if (farLook) {
      farLook = false;
      engine?.setCameraLook?.(0, 0);
    }
    talkTarget = null;
    talkVariant = '';
  },

  onTick(dtMs, now, engine) {
    const wall = Date.now();
    if (active && !engine.questDialogueOpen?.()) endConversation(engine);
    resumeTick(engine, wall);
    tickOffer(engine, wall);
    if (talkTarget && wall >= publishAt) {
      publishAt = wall + 500;
      publishTalk(engine, wall);
    }
    if (!spirit || spirit.sprite.destroyed) return;
    if (spirit.variant === 'zutto') tickZutto(engine, now);
    else {
      // #848: the Groddle pace moves it and picks its clip unless it talks or cries (below).
      if (spirit.pacer) tickPace(engine, now);
      if (spirit.talkUntil && now >= spirit.talkUntil) {
        spirit.talkUntil = 0;
        setClip(spirit, STREET_SPIRIT_VARIANTS[spirit.variant].idle);
      } else if (!spirit.talkUntil) {
        // G185: onLonelinessStart makes idle_cry its idle (street_spirit.js 493-498); onLonelinessEnd ends it.
        const cry = lonelyCry(engine);
        if (cry && spirit.clip !== 'cry' && clipReady(spirit, 'cry')) {
          if (spirit.paced) startLean(engine, spirit, now, 'cry');
          setClip(spirit, 'cry');
        }
        else if (!cry && spirit.clip === 'cry') setClip(spirit, STREET_SPIRIT_VARIANTS[spirit.variant].idle);
      }
    }
    tickApril(engine, spirit, wall);
    tickBob(spirit, now);
    tickLean(spirit, now);
    publish(engine);
  },

  /**
   * Talk to the spirit: an offered conversation runs here (true); otherwise
   * play the talk clip and leave the verb to content.js's single lines (null).
   */
  runVerbOverride(target, verbId, engine) {
    if (verbId === 'reminisce' && isStreetSpiritClass(target?.classId)) {
      openReminisce(engine, target);
      return true;
    }
    if (verbId !== 'talk_to') return null;
    if (spirit && target === spirit.target) startTalk(engine, Date.now());
    // Gap 3: a spirit with a street project offers it first (street_spirit.js talk_to 309-315:
    // hasJobs -> talk clip, offerJobs); its conversations wait until the project is done.
    if (engine.query?.('spiritOfferJobs', target, engine) === true) return true;
    if (target && target === talkTarget && !active && startConversation(engine, target, Date.now())) return true;
    if (!active && isStreetSpiritClass(target?.classId) && offerMemory(engine, target)) return true;
    return null;
  },

  /** The record is saved by the conversations feature; this marks the old ledger as handed over. */
  save() {
    return { moved: 'conversations' };
  },

  /** A save from before G189 holds the ledger here: hand it to the shared record (js/conversations.js). */
  restore(slice, engine) {
    if (slice?.moved !== 'conversations') adoptLegacyTalks(slice);
    if (engine) seedLore(engine);
  },

  /** QA / tests. */
  _state() {
    return spirit ? { variant: spirit.variant, look: spirit.look, clip: spirit.clip, pace: spirit.pacer ? { ...spirit.pacer, x: spirit.target.sprite.x } : null } : null;
  },
  _talks() {
    return { talks: record(), active: active?.id || '', variant: talkVariant, last: lastTalk };
  },
};
