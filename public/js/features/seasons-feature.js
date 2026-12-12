/**
 * Seasonal calendar (js/seasons.js) as a feature: whichever holiday the
 * player's real-world date falls in dresses the streets, stocks the shops,
 * and switches on its items, verbs, quests and badges.
 *
 * Zilloween (source): two or three talking Jack-O-Lanterns per street (Trick
 * or treat once a game day); Carve a Pumpkin with a
 * Pick and a Knife & Board (5 Pepitas, a Clump of Jellisac and one of five
 * faces), Light it with a full Firefly Jar, Smash it, Place it at home and
 * Teach it phrases; candy gives a Sugar Rush (11 a day, then toothache);
 * give candy to Piggies, Chickens, Butterflies and Street Spirits for the
 * Tricksy-Treater badges. Carved pumpkins rot when Zilloween ends.
 * Glitchmas (source): light snow and candy canes by the signposts; the Toy
 * Vendor stocks Crackers (pull one with a nearby critter's help) and Cards
 * (sign, read, mail); Egg Nog; "A Holiday Thing" (say "yay" for a Present
 * with a Collectors' Edition Yeti inside); the Yeti's cracker letter from
 * December 24.
 * Egg Hunt (source, all year, not a dated event): Egg Plants drop the eggs
 * (drops-feature, lgt_egg_plant_pet); this module counts each egg into
 * collection_egg_hunter as it lands in the pack, however it got there, and
 * then trades one of each for the Egg Hunter Trophy, once (planEggTrophy).
 * Pi Day (source): Pi's Estimate verb.
 * Pot Luck Day (designed, G982): the Toy Vendor's chicken costumes (SEASONAL_STOCK); the
 * costumes, the dressing and the Fancy Feather live in features/pot-luck-feature.js.
 * Happy New Ur (designed, G1195): the countdown, the show and the party street live in
 * features/new-ur-feature.js; this module only lists it on the season card.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&season=zilloween
 *     (glitchmas | pi_day | none), &seasondate=2026-12-24 previews a
 *     date, &seasonautoplay=1 runs the event's loop (=hold stops before the
 *     end), &seasondemo=1 stocks the pack for it, &eggdemo=1,2,3,4 puts those
 *     chocolate eggs in the pack. Canvas: seasonActive,
 *     seasonVia, seasonDecor, seasonLast, seasonAutoplay, seasonCandy,
 *     seasonGiftees, seasonFaces, seasonCrackers, seasonEggs (egg kinds in the
 *     pack), seasonTrophy, seasonPlaced.
 */

import { addItem, countItem, ensureItem, removeItem, registerItemUse, ITEM_CATALOG } from '../inventory.js?v=a765eb41';
import { getGameDayKey } from '../game-day.js?v=1d62b128';
import { SEASONAL_SEEDS, seedInSeason, seedSeasonLine, seedSeasons, setSeasonalSeedCheck as setGardenSeasonGate } from '../garden.js?v=1e5887ed';
import { setSeasonalSeedCheck as setMasterGardenSeasonGate } from '../garden.js?v=1e5887ed';
import { setSeasonalRecipeCheck } from '../making.js?v=b0a63faa';
import { getToolCondition, copyForVerb, copyTag, migrateClassTag, setCopyTag, takeToolCopy } from '../tools.js?v=a4443966';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d9848500';

/*
 * Each lit pumpkin's phrases are its own (pumpkin_lit_*.js this.phrases, 380-391, at most 3), kept
 * as that copy's words in js/tools.js (row.tags; 2026-11-04: one list per face made a new pumpkin
 * speak the old one's). state.pumpkinPhrases stands in only for an engine with no tool state.
 */
function keepsPumpkins(engine, cls) {
  return Boolean(engine?.toolState && isLitPumpkin(cls));
}

function phrasesOf(engine, cls, copy = null) {
  if (!keepsPumpkins(engine, cls)) return [...(state.pumpkinPhrases[cls] || [])];
  const at = copyForVerb(engine.toolState, cls, copy);
  const t = at >= 0 ? copyTag(engine.toolState, cls, at) : null;
  return Array.isArray(t) ? t.filter((p) => typeof p === 'string') : [];
}

function setPhrases(engine, cls, copy, list) {
  if (!keepsPumpkins(engine, cls)) {
    state.pumpkinPhrases[cls] = [...list];
    return;
  }
  const at = copyForVerb(engine.toolState, cls, copy);
  if (at >= 0) setCopyTag(engine.toolState, cls, at, list.length ? [...list] : null);
}

/** The pumpkin picked leaves the pack from its own slot, its phrases with it. */
function takePumpkin(engine, cls, copy) {
  if (!keepsPumpkins(engine, cls)) return;
  const at = copyForVerb(engine.toolState, cls, copy);
  if (at < 0) return;
  engine.query?.('packTakeUnit', cls, at, 1, engine);
  takeToolCopy(engine.toolState, cls, { copy: at });
}
import { landingY, nearestSurfaceY } from '../walk-surface.js?v=fa5ff992';
import { isStandable } from '../street-model.js?v=b305b14d';
import { isBatterflyHabitat } from '../animal-husbandry.js?v=274969a2';
import { emblemCostFor } from '../shrines.js?v=148965af';
import { rollDropTable } from '../drop-tables.js?v=1ed0b596';
import { openNoteView, noteViewOpen } from '../note-view.js?v=e6c257ae';
import { payDrop } from './drops-feature.js?v=fb9fedb2';
import { fireflyJarCounts, setFireflyJar } from './resource-nodes-feature.js?v=4e32b540';
import { SEASON_DATA } from '../seasons-data.js?v=b5174bc9';
import { forceMetabolic, shiftMetabolic, topUpMetabolic } from '../metabolics.js?v=48f784bf';
import {
  CANDY_CLASSES,
  CANDY_DAILY_MAX,
  CARVE,
  CARVED_CLASSES,
  CRACKER,
  EGG_CLASSES,
  LIGHT,
  LIT_CLASSES,
  NOG,
  PIE_DAILY_MAX,
  PUMPKIN_CLASSES,
  PUMPKIN_SPEECH,
  SEASONAL_ITEMS,
  SEASONAL_STOCK,
  SEASONS,
  SOURCE_LINES,
  STREET_LANTERN_LINES,
  TREATER_BOOST,
  YETI_DOLLS,
  activeSeasons,
  candyEatGate,
  carveCheck,
  carveOutcome,
  createSeasonState,
  crackerNote,
  dailyEatLimit,
  dailyRow,
  daysLeft,
  estimatePi,
  faceOf,
  isCandyLover,
  isLitPumpkin,
  lightCheck,
  litClass,
  nogCheck,
  parseSeasonDate,
  pieEatGate,
  placeCheck,
  planEggTrophy,
  pumpkinTreat,
  recordCandyEaten,
  recordCandyGiven,
  recordCarvedFace,
  saysYay,
  seasonYearKey,
  smashOutcome,
  speechMs,
  syncCards,
  teachPhrase,
  yetiMailDue,
  yetiQuote,
} from '../seasons.js?v=3d9220d4';
import { frameTexture, sourceFromUrl, textureFromUrl } from '../textures.js?v=0b52501e';
import { playOverlay } from '../overlays.js?v=fa437687';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { MAIL_POST_SENDER } from '../mailbox.js?v=67b78432';
import { filterText } from '../word-filter.js?v=9a7a7ebb';
import { giveTrophy, trophyGotText, trophyOwned } from '../home-trophies.js?v=956b9429';
import { dollPackVerbs, dollQuote, dollShareLine, dollSpeakLine, isPhilosopherDoll } from '../dolls.js?v=cc9c07bf';

export const SEASONS_FEATURE_ID = 'seasons';
const LANTERN_GROUP = 'seasons:lantern';
const HOME_TSIDS = new Set(['RH_HOME_EXT', 'RH_HOME_INT']);
const TALK_SIZE = { 1: [49, 47], 2: [49, 47], 3: [50, 47], 4: [48, 47], 5: [50, 55] };
const TALK_COLS = 19;
const TALK_FRAMES = 74;
// The talk sheets and the cracker have 3x renders from their SWFs
// (tools/vector-sprites/seasons.json, routed by js/sprite-hires.js).
const GIVE_RANGE = 260;
const HELPER_NAMES = { npc_piggy: 'Piggy', npc_chicken: 'Chicken', npc_butterfly: 'Butterfly' };

let state = createSeasonState();
let season = { ids: [], primary: null, via: 'none' };
let lastCheck = 0;
let last = '';
let spawnedFor = null;
let decor = []; // { kind, sprite, target?, glow?, t, ... }
let snow = null;
let chip = null;
let carving = null; // { until, step, face?, toolSprite }
let cracker = null; // { waitingSince, art, helper, popAt }
let pendingBoosts = []; // { at, candy, recipient }
let questOfferAt = 0;
let autoplayAt = 0;
let autoplayStep = 0;
let autoplayLog = [];
let demoDone = false;
let eatQaDone = false;
let batchLine = null; // { cls, line }: the cap line a batch eat leaves for the pack's one toast
let engineRef = null;
let eggsOwned = null; // egg kinds in the pack at the last look (null before the first)
let eggDemoDone = false;
let eggCheckAt = 0;
const textures = new Map();

const dayKey = () => getGameDayKey(Date.now());
const isOn = (id) => season.ids.includes(id);
const nowForCalendar = (engine) => parseSeasonDate(engine?.param?.('seasondate')) ?? Date.now();
const sleepyRng = Math.random;

/* --------------------------------------------------------------- helpers */

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('seasonActive', season.ids.join(',') || 'none');
  engine.setData('seasonVia', season.via);
  engine.setData('seasonDecor', decor.map((d) => d.kind).join(',') || 'none');
  engine.setData('seasonLast', last || 'none');
  engine.setData('seasonCandy', String(state.daily?.candy || 0));
  engine.setData('seasonGiftees', String(state.giftees.length));
  engine.setData('seasonFaces', state.carvedFaces.join(',') || 'none');
  engine.setData('seasonCrackers', String(state.crackersOpened));
  engine.setData('seasonEggs', String(EGG_CLASSES.filter((cls) => countItem(engine.inv, cls) > 0).length));
  engine.setData('seasonTrophy', state.trophyGiven ? 'given' : 'none');
  engine.setData('seasonPlaced', state.placed.map((r) => `${r.cls}@${r.tsid}`).join(',') || 'none');
}

function say(engine, msg, ok = true, effects = null) {
  last = String(msg || '').trim();
  if (effects && Object.keys(effects).length) engine.pushActivity?.({ base: last.replace(/\.$/, ''), effects });
  else engine.pushActivity?.(last);
  engine.toast?.(last, ok ? 3200 : 2600);
  engine.refreshPack?.();
  publish(engine);
}

function grant(engine, stat, amount) {
  const pc = engine.pc;
  if (!pc || !amount) return 0;
  if (stat === 'xp') {
    pc.xp = (pc.xp || 0) + amount;
    pc.imagination = (pc.imagination || 0) + amount;
    engine.updateHud?.();
    return amount;
  }
  // G970: a rise is metabolics_add_* (nothing while dead, no energy while Super Pooped), a fall
  // metabolics_lose_* (nothing while dead), capped at the tank and never lowering a stat above it.
  const landed = shiftMetabolic(pc, stat, amount);
  engine.updateHud?.();
  return Math.round(landed);
}

function grantAll(engine, effects) {
  const out = {};
  for (const [stat, amount] of Object.entries(effects || {})) {
    const got = grant(engine, stat, amount);
    if (got) out[stat] = got;
  }
  return out;
}

function grantFavor(engine, giant, amount) {
  const shrine = engine.shrineState;
  const favor = shrine?.favor || engine.pc?.giantFavor;
  if (!favor) return 0;
  const cap = shrine ? emblemCostFor(shrine, giant) : Infinity;
  const before = favor[giant] || 0;
  favor[giant] = Math.min(cap, before + amount);
  engine.updateHud?.();
  return Math.round(favor[giant] - before);
}

function tex(engine, url) {
  if (!textures.has(url)) textures.set(url, textureFromUrl(url));
  return textures.get(url);
}

function talkFrames(engine, face) {
  const key = `talk:${face}`;
  if (textures.has(key)) return textures.get(key);
  const [w, h] = TALK_SIZE[face] || TALK_SIZE[1];
  const base = sourceFromUrl(`assets/sprites/seasons/pumpkin_lit_${face}_talk.webp`);
  const frames = [];
  for (let i = 0; i < TALK_FRAMES; i += 1) {
    const x = (i % TALK_COLS) * w;
    const y = Math.floor(i / TALK_COLS) * h;
    frames.push(frameTexture(base, new engine.PIXI.Rectangle(x, y, w, h)));
  }
  textures.set(key, frames);
  return frames;
}

function hasWorkingTool(engine, id) {
  if (countItem(engine.inv, id) < 1) return false;
  const c = getToolCondition(engine.toolState, id);
  return !c.tracked || !c.broken;
}

/** The most Fireflies any one jar holds: lighting needs a jar of seven (pumpkin_carved_1.js 174-180). */
function jarFlies(engine) {
  return Math.max(0, ...fireflyJarCounts(engine));
}

/** Lighting empties the first full jar (pumpkin_carved_1.js 198-201 findFirst num_flies 7, set to 0). */
function emptyJar(engine) {
  const at = fireflyJarCounts(engine).findIndex((n) => n >= 7);
  if (at >= 0) setFireflyJar(engine, at, 0);
}

function outdoors(engine) {
  const street = engine.street || {};
  if (HOME_TSIDS.has(engine.streetTsid) && engine.streetTsid !== 'RH_HOME_EXT') return false;
  if (engine.transientInstance?.() && engine.streetTsid !== 'RH_HOME_EXT') return false;
  if (street.physics?.setting?.jetpack || street.physics?.jetpack) return false;
  return !isBatterflyHabitat(street);
}

function nearestLover(engine, range = GIVE_RANGE) {
  const p = engine.player;
  if (!p) return null;
  let best = null;
  let bestD = range;
  for (const t of engine.interactables || []) {
    if (!t?.sprite || t.sprite.destroyed || t.sprite.visible === false) continue;
    if (!isCandyLover(t.classId) || t.rooked) continue;
    const d = Math.hypot((t.sprite.x || 0) - p.x, ((t.sprite.y || 0) - p.y) * 0.5);
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

const loverName = (t) => (/^street_spirit/.test(t.classId) ? 'Street Spirit' : HELPER_NAMES[t.classId] || t.label || 'friend');
const loverKey = (engine, t) => `${engine.streetTsid}:${t.classId}:${Math.round(t.sprite?.baseX ?? t.sprite?.x ?? 0)}`;

/* ------------------------------------------------------------ season state */

function refreshSeason(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastCheck < 2000) return false;
  lastCheck = now;
  const calendarNow = nowForCalendar(engine);
  const next = activeSeasons(calendarNow, { override: engine.param?.('season') || '' });
  const before = season.ids.join(',');
  season = next;
  if (before === next.ids.join(',') && !force) return false;
  const was = state.lastActive || [];
  for (const id of next.ids) {
    if (!was.includes(id) && engine.started) say(engine, `${SEASONS[id].label} has come to Ur!`);
  }
  // ?season= and ?seasondate= preview a season for this load only: they never rot a
  // save's carved pumpkins or change which season it last saw (G342).
  if (!isPreview(engine, next)) {
    if (was.includes('zilloween') && !next.ids.includes('zilloween')) rotPumpkins(engine);
    state.lastActive = [...next.ids];
  }
  renderChip(engine);
  return true;
}

/** A season shown by a QA param rather than the calendar (js/seasons.js activeSeasons via). */
function isPreview(engine, next) {
  return next.via === 'override' || parseSeasonDate(engine?.param?.('seasondate')) != null;
}

function rotPumpkins(engine) {
  const inv = engine.inv;
  let any = false;
  for (const cls of PUMPKIN_CLASSES) {
    const n = countItem(inv, cls);
    if (!n) continue;
    removeItem(inv, cls, n);
    for (const [id, qty] of smashOutcome(cls).items) addItem(inv, id, qty * n);
    any = true;
  }
  for (const row of state.placed) {
    for (const [id, qty] of smashOutcome(row.cls).items) addItem(inv, id, qty);
    any = true;
  }
  state.placed = [];
  state.pumpkinPhrases = {};
  if (any) {
    clearDecor(engine, (d) => d.kind === 'placed');
    say(engine, SOURCE_LINES.rot);
    engine.save?.();
  }
}

/* --------------------------------------------------------------- season chip */

function renderChip(engine) {
  if (typeof document === 'undefined') return;
  const plate = document.getElementById('street-nameplate');
  if (!plate) return;
  if (!chip) {
    chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'season-chip';
    chip.addEventListener('click', () => openSeasonCard(engineRef));
    if (!document.getElementById('season-chip-style')) {
      const style = document.createElement('style');
      style.id = 'season-chip-style';
      style.textContent = `
.season-chip { display: inline-flex; align-items: center; gap: 0.3rem; margin-left: 0.45rem; padding: 0.05rem var(--sp-4) 0.05rem 0.2rem; border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-size: var(--fs-sm); font-weight: 700; cursor: pointer; vertical-align: middle; }
.season-chip[data-season="glitchmas"] { background: var(--c-slate-98); border-color: var(--c-sky-84); color: var(--c-blue-44); }
.season-chip[data-season="pi_day"] { background: var(--surface-moss); border-color: var(--c-green-83b); color: var(--c-green-48); }
.season-chip[data-season="new_ur"] { background: var(--c-slate-98); border-color: var(--c-gold-84b); color: var(--c-blue-44); }
/* The nameplate lets clicks through to the street (pointer-events: none); the chip is a button, so it takes them back. */
.season-chip { pointer-events: auto; cursor: pointer; }
.season-chip img { width: 18px; height: 18px; object-fit: contain; }
.season-chip:hover { filter: brightness(1.04); }
/* Its display: inline-flex would beat [hidden]: out of season it leaves no empty pill on the nameplate. */
.season-chip[hidden] { display: none; }
@media (max-width: 640px) { .season-chip span { display: none; } .season-chip { padding-right: 0.2rem; } }
.season-card-list { margin: var(--sp-3) 0 0; padding-left: var(--sp-9); font-size: var(--fs-base); line-height: var(--lh-loose); color: var(--text-brown); }
`;
      document.head.appendChild(style);
    }
    plate.appendChild(chip);
  }
  const id = season.primary;
  chip.hidden = !id;
  if (!id) return;
  const def = SEASONS[id];
  const left = daysLeft(id, nowForCalendar(engine));
  chip.dataset.season = id;
  chip.title = `${def.label}${left != null ? `: ${left === 0 ? 'last day' : `${left} day${left === 1 ? '' : 's'} left`}` : ''}. Click for what is on.`;
  chip.innerHTML = `<img src="assets/sprites/icons/${def.icon}.webp" alt=""><span>${def.label}</span>`;
}

/** The season card's line for each seed that plants in this season (js/garden.js SEASONAL_SEEDS). */
function seedTodo(id) {
  return Object.keys(SEASONAL_SEEDS).filter((seed) => seedSeasons(seed).includes(id)).map(seedSeasonLine);
}

function seasonTodo(id) {
  if (id === 'zilloween') {
    return [
      'Trick or treat at a street Jack-O-Lantern once a day.',
      'Carve a Pumpkin from your pack (Pick and Knife & Board, 15 energy): 5 Pepitas, a Clump of Jellisac and a face.',
      'Light a carved pumpkin with a full Firefly Jar, then Place it at home.',
      'Eat candy for a Sugar Rush (eleven a day before the toothache).',
      'Give candy to Piggies, Chickens, Butterflies and Street Spirits.',
      ...seedTodo('zilloween'),
      'Carved pumpkins rot when Zilloween ends.',
    ];
  }
  if (id === 'glitchmas') {
    return [
      'The Toy Vendor stocks Glitchmas Crackers and Glitchmas Cards.',
      'Pull a cracker next to a Piggy, Chicken, Butterfly or Street Spirit.',
      'Sign a card and mail it. Nog an Egg once a day for 11 iMG.',
      'Somebody would like to hear you say "yay" in local chat.',
    ];
  }
  if (id === 'pi_day') return ['Cook Pi with a Frying Pan.', 'Estimate Pi from your pack: the year\'s first estimate pays favor with Tii.'];
  if (id === 'pot_luck_day') {
    // G982 (ours): features/pot-luck-feature.js.
    return [
      'The Toy Vendor sells Turkey Tailfans and Rooster Plumes.',
      'Drop one on a Chicken, or Dress it up from its menu: everyone on the street sees the costume.',
      'Squeeze a dressed Chicken: now and then it lets go of a Fancy Feather (five a day at most).',
      'When Pot Luck Day ends the costumes fall off and Fancy Feathers rot into loam.',
      ...seedTodo('pot_luck_day'),
    ];
  }
  if (id === 'new_ur') {
    // G1195 (ours): features/new-ur-feature.js.
    return [
      'On December 31 every Groddle midnight (every four real hours) gets a countdown, sparkles and fireworks, on every street.',
      'The one nearest 1 PM Pacific is the big one: the party is at Unnu Slight, by the stone dragon.',
      'In the hour before it, the countdown has a button for one free trip to the party.',
      'The Calendar shows all six midnights in your own time.',
    ];
  }
  return [];
}

function openSeasonCard(engine) {
  const id = season.primary;
  if (!id || !engine) return;
  const def = SEASONS[id];
  const sourceNote = def.source === 'source'
    ? 'Recovered from the original game.'
    : def.source === 'reconstructed'
      ? 'The original items survive; how the hunt worked was lost, so this is a rebuild.'
      : 'Written for this remake.';
  const wrap = openNoteView({
    kicker: 'Holiday',
    title: def.label,
    body: `${def.blurb}\n\nOn ${def.window}.`,
    byline: sourceNote,
  });
  const body = wrap?.querySelector?.('.note-body');
  if (body) {
    const list = document.createElement('ul');
    list.className = 'season-card-list';
    for (const line of seasonTodo(id)) {
      const li = document.createElement('li');
      li.textContent = line;
      list.appendChild(li);
    }
    body.after(list);
  }
}

/* ------------------------------------------------------------- decorations */

function clearDecor(engine, pred = () => true) {
  const keep = [];
  for (const d of decor) {
    if (!pred(d)) {
      keep.push(d);
      continue;
    }
    if (d.target) engine.unregister?.(d.target);
    else if (d.sprite && !d.sprite.destroyed) d.sprite.destroy({ children: true });
    if (d.glow && !d.glow.destroyed) d.glow.destroy();
    if (d.extra && !d.extra.destroyed) d.extra.destroy({ children: true });
  }
  decor = keep;
}

function clearSnow() {
  if (snow?.root && !snow.root.destroyed) snow.root.destroy({ children: true });
  snow = null;
}

/** Where a lantern, pumpkin or candy cane rests (walk-surface's item rule); `solid` isStandable for the avatar. */
function groundAt(engine, x, refY, solid = undefined) {
  return landingY(engine.platforms, x, (refY ?? engine.groundY) - 60, solid)
    ?? nearestSurfaceY(engine.platforms, x, refY ?? engine.groundY, solid)
    ?? engine.groundY;
}


function lanternCount(engine) {
  const w = engine.worldW || 2000;
  return Math.max(1, Math.min(3, Math.round(w / 1300)));
}

function spawnLantern(engine, pt, index) {
  const { PIXI } = engine;
  const face = ((index + String(engine.streetTsid).length) % 5) + 1;
  const y = groundAt(engine, pt.x, pt.y);
  const spr = new PIXI.AnimatedSprite(talkFrames(engine, face));
  standOnFeet(spr);
  spr.x = pt.x;
  spr.y = y;
  // pumpkin_lit_N is a normal item (NRM_ITEM): in front of the trants beside the path.
  spr.zIndex = itemZ(litClass(face), 1);
  spr.animationSpeed = 0.5;
  spr.loop = true;
  spr.gotoAndStop(0);
  spr._worldHitW = 70;
  spr._worldHitH = 70;
  engine.entityLayer.addChild(spr);
  // No ring round the lantern: Tiny Speck's lit pumpkin art (pumpkin_lit_N.fla) glows only inside its face.
  const glow = null;
  const target = engine.register({
    classId: litClass(face),
    featureId: SEASONS_FEATURE_ID,
    label: 'Jack-O-Lantern',
    subtitle: dailyRow(state, dayKey()).treats[engine.streetTsid] ? 'Already treated you today' : 'Trick or treat?',
    sprite: spr,
    seasonDecor: 'lantern',
  });
  decor.push({ kind: 'lantern', sprite: spr, target, glow, t: index * 1.7, face, talkUntil: 0, nextTalk: Date.now() + 4000 + index * 2500 });
}

function spawnCandyCanes(engine) {
  const street = engine.street || {};
  const posts = street.signposts || [];
  const l = street.bounds?.l || 0;
  const t = street.bounds?.t || 0;
  posts.slice(0, 6).forEach((post, i) => {
    const sx = post.x - l + (i % 2 ? 58 : -58);
    const sy = groundAt(engine, sx, post.y - t);
    const spr = new engine.PIXI.Sprite(textureFromUrl('assets/decos/groddle/bling_candycane_1.png'));
    anchorBottomCentre(spr, 'deco');
    spr.scale.set(0.3);
    if (i % 2) spr.scale.x = -0.3;
    spr.x = sx;
    spr.y = sy + 4;
    spr.zIndex = 3;
    engine.entityLayer.addChild(spr);
    decor.push({ kind: 'candycane', sprite: spr, t: i });
  });
}

function startSnow(engine) {
  clearSnow();
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.eventMode = 'none';
  const cam = engine.camera || { w: 960, h: 408 };
  const flakes = [];
  for (let i = 0; i < 46; i += 1) {
    const g = new PIXI.Graphics();
    const r = 1.2 + Math.random() * 2.2;
    g.setFillStyle({ color: 0xffffff, alpha: 0.55 + Math.random() * 0.35 });
    g.circle(0, 0, r).fill();
    g.x = Math.random() * cam.w;
    g.y = Math.random() * cam.h;
    root.addChild(g);
    flakes.push({ g, vy: 18 + r * 9, sway: Math.random() * 6.28, amp: 6 + Math.random() * 10 });
  }
  const stage = engine.stage;
  if (!stage) return;
  stage.addChild(root);
  snow = { root, flakes, w: cam.w, h: cam.h };
}

function tickSnow(dtMs) {
  if (!snow) return;
  const dt = Math.min(0.1, dtMs / 1000);
  for (const f of snow.flakes) {
    f.sway += dt * 1.3;
    f.g.y += f.vy * dt;
    f.g.x += Math.sin(f.sway) * f.amp * dt;
    if (f.g.y > snow.h + 6) {
      f.g.y = -6;
      f.g.x = Math.random() * snow.w;
    }
    if (f.g.x < -6) f.g.x = snow.w + 4;
    if (f.g.x > snow.w + 6) f.g.x = -4;
  }
}

function spawnPlaced(engine, row) {
  const { PIXI } = engine;
  const lit = isLitPumpkin(row.cls);
  const y = groundAt(engine, row.x, row.y);
  const spr = lit ? new PIXI.AnimatedSprite(talkFrames(engine, faceOf(row.cls))) : new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${row.cls}.webp`));
  standOnFeet(spr);
  spr.x = row.x;
  spr.y = y;
  spr.zIndex = itemZ(row.cls, 1);
  if (lit) {
    spr.animationSpeed = 0.5;
    spr.gotoAndStop(0);
  }
  engine.entityLayer.addChild(spr);
  const glow = null; // lit or not: the art's own lit face is the glow (pumpkin_lit_N.fla)
  const target = engine.register({
    classId: row.cls,
    featureId: SEASONS_FEATURE_ID,
    label: ITEM_CATALOG[row.cls]?.label || 'Pumpkin',
    subtitle: lit ? `${(row.phrases || []).length} phrase${(row.phrases || []).length === 1 ? '' : 's'} learned` : 'Carved for Zilloween',
    sprite: spr,
    placedId: row.id,
  });
  decor.push({ kind: 'placed', sprite: spr, target, glow, t: Math.random() * 6, row, talkUntil: 0, lastMessage: 0 });
}

function spawnAll(engine) {
  spawnedFor = engine.streetTsid;
  clearDecor(engine);
  clearSnow();
  if (!engine.street) return publish(engine);
  const inHome = HOME_TSIDS.has(engine.streetTsid);
  // Interiors (the Jethimadh Tower Base corridors and rooms) and source-empty
  // streets (the Stoot memorial, puzzle courses) get no lanterns or canes.
  const bare = Boolean(engine.population?.interior || engine.population?.sourceEmpty);
  const blocked = (engine.transientInstance?.() || bare) && !inHome;
  if (!blocked && !inHome) {
    if (isOn('zilloween')) {
      const points = engine.placement(LANTERN_GROUP) || [];
      const n = lanternCount(engine);
      const pts = points.length ? points.slice(0, n) : fallbackPoints(engine, n);
      pts.forEach((pt, i) => spawnLantern(engine, pt, i));
    }
    if (isOn('glitchmas')) {
      spawnCandyCanes(engine);
      if (outdoors(engine)) startSnow(engine);
    }
  }
  if (inHome && isOn('glitchmas') && engine.streetTsid === 'RH_HOME_EXT') startSnow(engine);
  for (const row of state.placed) if (row.tsid === engine.streetTsid) spawnPlaced(engine, row);
  previewAt(engine);
  publish(engine);
}

/** QA: &seasonpreview=lantern|candycane|placed stands the avatar beside that decoration once. */
let previewDone = false;
function previewAt(engine) {
  const kind = engine.param?.('seasonpreview');
  if (!kind || previewDone || !engine.player) return;
  const d = decor.find((x) => x.kind === kind);
  if (!d?.sprite) return;
  previewDone = true;
  engine.player.x = d.sprite.x - 90;
  engine.player.y = groundAt(engine, engine.player.x, d.sprite.y, isStandable) - 2;
  engine.player.vx = 0;
  engine.player.vy = 0;
  engine.snapCamera?.();
}

function fallbackPoints(engine, n) {
  const w = engine.worldW || 2000;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const x = Math.round(w * ((i + 1) / (n + 1)) + 37);
    out.push({ x, y: groundAt(engine, x, engine.groundY) });
  }
  return out;
}

/* ---------------------------------------------------------------- pumpkins */

function startCarve(engine) {
  const check = carveCheck({
    zilloween: isOn('zilloween'),
    carving: Boolean(carving),
    hasPick: hasWorkingTool(engine, 'pick') || hasWorkingTool(engine, 'fancy_pick'),
    hasKnife: hasWorkingTool(engine, 'knife_and_board'),
    energy: engine.pc?.energy,
  });
  if (!check.ok) return say(engine, check.msg, false), true;
  if (countItem(engine.inv, 'pumpkin') < 1) return say(engine, 'You need a Pumpkin to carve.', false), true;
  const pick = hasWorkingTool(engine, 'pick') ? 'pick' : 'fancy_pick';
  const fast = engine.param?.('seasonautoplay') ? 0.35 : 1;
  carving = { step: 0, until: Date.now() + CARVE.stepMs[0] * fast, fast, tool: pick, toolSprite: null };
  showToolOverHead(engine, pick);
  engine.playSound?.('PICK', { volume: 0.5 });
  say(engine, 'You start carving the pumpkin.');
  return true;
}

function showToolOverHead(engine, tool) {
  if (carving?.toolSprite && !carving.toolSprite.destroyed) carving.toolSprite.destroy();
  const spr = new engine.PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${tool}.webp`));
  spr.anchor.set(0.5);
  spr.zIndex = 40;
  engine.fxLayer?.addChild(spr);
  if (carving) carving.toolSprite = spr;
}

function tickCarve(engine, now) {
  if (!carving) return;
  const p = engine.player;
  const spr = carving.toolSprite;
  if (spr && !spr.destroyed && p) {
    spr.x = p.x + 6;
    spr.y = (p.y || 0) - 120 + Math.sin(now / 90) * 4;
    spr.rotation = Math.sin(now / 70) * 0.5;
  }
  if (now < carving.until) return;
  if (carving.step === 0) {
    carving.step = 1;
    carving.until = now + CARVE.stepMs[1] * carving.fast;
    showToolOverHead(engine, 'knife_and_board');
    engine.playSound?.('KNIFE_AND_BOARD', { volume: 0.5 });
    return;
  }
  if (carving.toolSprite && !carving.toolSprite.destroyed) carving.toolSprite.destroy();
  carving = null;
  if (countItem(engine.inv, 'pumpkin') < 1) return;
  const out = carveOutcome(sleepyRng);
  removeItem(engine.inv, 'pumpkin', 1);
  for (const [id, qty] of out.outputs) addItem(engine.inv, id, qty);
  const effects = grantAll(engine, out.effects);
  if (isOn('zilloween')) {
    engine.achievement?.(out.counter, 1);
    if (recordCarvedFace(state, out.face)) engine.grantAchievement?.('pumpkin_carver');
  }
  state.stats.carved = (state.stats.carved || 0) + 1;
  say(engine, out.growl, true, effects);
  engine.save?.();
}

function lightPumpkin(engine, cls) {
  const check = lightCheck(jarFlies(engine));
  if (!check.ok) return say(engine, check.msg, false), true;
  if (countItem(engine.inv, cls) < 1) return true;
  removeItem(engine.inv, cls, 1);
  const lit = litClass(faceOf(cls));
  addItem(engine.inv, lit, 1);
  emptyJar(engine);
  const effects = grantAll(engine, { energy: -LIGHT.energy, mood: LIGHT.mood, xp: LIGHT.xp });
  engine.achievement?.(`VERB:light:${cls}`, 1);
  say(engine, `You lit ${ITEM_CATALOG[cls]?.label || 'the pumpkin'} with seven Fireflies.`, true, effects);
  engine.save?.();
  return true;
}

function smashPumpkin(engine, cls, copy = null) {
  const out = smashOutcome(cls);
  if (!out || countItem(engine.inv, cls) < 1) return true;
  takePumpkin(engine, cls, copy);
  removeItem(engine.inv, cls, 1);
  for (const [id, qty] of out.items) addItem(engine.inv, id, qty);
  if (isLitPumpkin(cls)) delete state.pumpkinPhrases[cls];
  engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  say(engine, out.line);
  engine.save?.();
  return true;
}

function placePumpkin(engine, cls, copy = null) {
  const ctx = engine.homeContext?.() || {};
  const check = placeCheck({ inHome: ctx.inHome || HOME_TSIDS.has(engine.streetTsid), partySpace: false });
  if (!check.ok) return say(engine, check.msg, false), true;
  if (countItem(engine.inv, cls) < 1) return true;
  const p = engine.player;
  const x = Math.round((p?.x || 0) + 80 * (p?.scale?.x < 0 ? -1 : 1));
  const row = {
    id: `pk${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`,
    cls,
    tsid: engine.streetTsid,
    x,
    y: Math.round(p?.y || engine.groundY),
    phrases: isLitPumpkin(cls) ? phrasesOf(engine, cls, copy) : [],
  };
  takePumpkin(engine, cls, copy);
  removeItem(engine.inv, cls, 1);
  if (isLitPumpkin(cls) && !keepsPumpkins(engine, cls)) delete state.pumpkinPhrases[cls];
  state.placed.push(row);
  spawnPlaced(engine, row);
  if (isOn('zilloween')) engine.achievement?.(`pumpkins_placed:${isLitPumpkin(cls) ? 'lit' : 'carved'}`, 1);
  engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  say(engine, `You placed ${ITEM_CATALOG[cls]?.label || 'the pumpkin'}.`);
  engine.save?.();
  return true;
}

function teachDialog(engine, phrases, onDone) {
  const list = phrases;
  const forget = list.map((phrase, i) => ({
    label: `Forget "${phrase.length > 20 ? `${phrase.slice(0, 20)}...` : phrase}"`,
    onClick: () => {
      list.splice(i, 1);
      onDone();
      say(engine, SOURCE_LINES.forgot);
      teachDialog(engine, list, onDone);
    },
  }));
  openNoteView({
    kicker: 'Jack-O-Lantern',
    title: list.length >= 3 ? SOURCE_LINES.teachFull : list.length ? SOURCE_LINES.teachMore : SOURCE_LINES.teachAsk,
    body: list.length ? list.map((p) => `"${p}"`).join('\n') : 'It does not know any phrases yet.',
    editable: list.length < 3,
    editTitle: 'A witty phrase',
    editBody: '',
    maxTitle: 30,
    maxBody: 150,
    extra: forget,
    onSave: (_title, body) => {
      const res = teachPhrase(list, body);
      if (!res.ok) return res.msg || 'Type a phrase first.';
      onDone();
      say(engine, res.msg);
      return true;
    },
  });
}

/* ------------------------------------------------------------------ candy */

function giveCandy(engine, cls) {
  const lover = nearestLover(engine);
  if (!lover) return say(engine, 'Nobody nearby to give candy to. Find a Piggy, Chicken, Butterfly or Street Spirit.', false), true;
  if (countItem(engine.inv, cls) < 1) return true;
  removeItem(engine.inv, cls, 1);
  const name = loverName(lover);
  if (isOn('zilloween')) {
    const res = recordCandyGiven(state, loverKey(engine, lover));
    if (res.fresh) engine.achievement?.(`zilloween_candy_given:${loverKey(engine, lover)}`, 1);
    for (const id of res.badges) engine.grantAchievement?.(id);
  }
  pendingBoosts.push({ at: Date.now() + 1400, candy: cls, recipient: lover, name });
  engine.say?.(lover, 'Ooh! Candy!', 1600);
  say(engine, `You gave ${ITEM_CATALOG[cls]?.label || 'candy'} to a ${name}.`);
  engine.save?.();
  return true;
}

function tickBoosts(engine, now) {
  if (!pendingBoosts.length) return;
  const due = pendingBoosts.filter((b) => b.at <= now);
  pendingBoosts = pendingBoosts.filter((b) => b.at > now);
  for (const b of due) {
    if (b.recipient?.sprite && !b.recipient.sprite.destroyed) engine.say?.(b.recipient, '*munch munch*', 1800);
    // zilloweenBoostCheck: eaten inside 30 seconds of the gift. The giver hears only
    // the source line (players/inc_items.js 838); nothing narrates the eater.
    const effects = { mood: grant(engine, 'mood', TREATER_BOOST.mood) };
    say(engine, SOURCE_LINES.candyEaten, true, effects);
  }
}

/* -------------------------------------------------------------- Glitchmas */

function syncNotes(engine) {
  state.notes ||= [];
  for (const cls of ['glitchmas_cracker_joke', 'glitchmas_cracker_factoid']) {
    const have = countItem(engine.inv, cls);
    const rows = state.notes.filter((n) => n.cls === cls);
    while (rows.length > have) {
      const r = rows.pop();
      state.notes.splice(state.notes.indexOf(r), 1);
    }
    while (rows.length < have) {
      const n = crackerNote(cls === 'glitchmas_cracker_joke' ? () => 0.1 : () => 0.9);
      const row = { cls, title: n.title, body: n.body };
      rows.push(row);
      state.notes.push(row);
    }
  }
}

const CRACKER_PULL_MS = 3167; // glitchmas_cracker.js 349 apiSetTimerX('crackerPull', 3167)

function pullCracker(engine) {
  if (cracker) return say(engine, SOURCE_LINES.crackerAlready, false), true;
  if (countItem(engine.inv, 'glitchmas_cracker') < 1) return true;
  const helper = nearestLover(engine, CRACKER.helpRange);
  cracker = { waitingSince: Date.now(), sprite: null };
  // G381 glitchmas_cracker.js 178-215: Tiny Speck's glitchmas_cracker pc_overlay, state waiting,
  // 140 px over the puller until someone grabs it (js/overlays.js).
  const p = engine.player;
  cracker.art = playOverlay(engine.PIXI, 'glitchmas_cracker', {
    layer: engine.fxLayer || engine.entityLayer,
    at: () => ({ x: p?.x || 0, y: (p?.y || 0) - 140 }),
    durationMs: 0,
    state: 'waiting',
    zIndex: 40,
  });
  engine.setData?.('crackerArt', 'waiting');
  if (helper) return popCracker(engine, helper), true;
  say(engine, SOURCE_LINES.crackerWait);
  return true;
}

function stopWaiting(engine) {
  cracker?.art?.stop();
  cracker = null;
  say(engine, SOURCE_LINES.crackerAway);
  return true;
}

function popCracker(engine, helper) {
  if (!cracker) return;
  cracker.helper = helper;
  // onOverlayClicked 330-350: the grab state, GLITCHMAS_CRACKER, and the pop 3167 ms later (the grab
  // clip's 96 frames at 30 fps).
  cracker.art?.setState('grab');
  engine.setData?.('crackerArt', 'grab');
  engine.playSound?.('GLITCHMAS_CRACKER', { volume: 0.7 });
  cracker.popAt = Date.now() + (engine.param?.('seasonautoplay') ? 500 : CRACKER_PULL_MS);
  engine.say?.(helper, 'One, two, three... PULL!', 1400);
}

function tickCracker(engine, now) {
  if (!cracker) return;
  if (!cracker.helper) {
    const helper = nearestLover(engine, 150);
    if (helper) popCracker(engine, helper);
    return;
  }
  if (now < cracker.popAt) return;
  const helper = cracker.helper;
  cracker.art?.stop();
  cracker = null;
  if (!removeItem(engine.inv, 'glitchmas_cracker', 1)) return;
  // crackerPull: the helper gets the joke or fun fact (a critter cannot read, so it hands it to you); the owner gets the toy.
  const note = crackerNote(sleepyRng);
  addItem(engine.inv, note.classTsid, 1);
  state.notes ||= [];
  state.notes.push({ cls: note.classTsid, title: note.title, body: note.body });
  const name = loverName(helper);
  engine.say?.(helper, 'POP!', 1600);
  const result = rollDropTable(CRACKER.table, sleepyRng);
  const paid = payDrop(engine, result, { source: 'glitchmas_cracker' });
  state.crackersOpened += 1;
  engine.achievement?.(CRACKER.counter, 1);
  say(engine, `POP! The ${name} helped pull your Glitchmas Cracker and handed you the ${note.classTsid === 'glitchmas_cracker_joke' ? 'joke' : 'fun fact'}.${paid.lines?.length ? ' Merry Glitchmas!' : ''}`);
  engine.save?.();
}

function readNote(engine, cls) {
  syncNotes(engine);
  const row = state.notes.find((n) => n.cls === cls);
  if (!row) return true;
  openNoteView({
    kicker: ITEM_CATALOG[cls]?.label || 'Glitchmas Cracker',
    title: row.title,
    body: row.body,
    byline: cls === 'glitchmas_cracker_joke' ? 'Found in a Glitchmas Cracker' : 'Found in a Glitchmas Cracker. Possibly even true.',
  });
  return true;
}

function cardRow(engine) {
  syncCards(state, countItem(engine.inv, 'glitchmas_card'));
  return state.cards.find((c) => !c.signed) || state.cards[0] || null;
}

function readCard(engine) {
  syncCards(state, countItem(engine.inv, 'glitchmas_card'));
  const card = state.cards.find((c) => c.signed) || state.cards[0];
  if (!card) return true;
  const poem = SEASON_DATA.cardPoems[card.poem] || SEASON_DATA.cardPoems[0];
  openNoteView({
    kicker: 'Glitchmas Card',
    title: poem.title,
    body: `${poem.contents}${card.message ? `\n\n${card.message}` : ''}`,
    byline: card.signed ? `Signed by ${card.from || 'you'}` : 'Not signed yet',
  });
  return true;
}

function signCard(engine) {
  const card = cardRow(engine);
  if (!card) return true;
  const poem = SEASON_DATA.cardPoems[card.poem] || SEASON_DATA.cardPoems[0];
  openNoteView({
    kicker: 'Glitchmas Card · Sign',
    title: poem.title,
    body: poem.contents,
    editable: true,
    startEdit: false,
    editTitle: poem.title,
    editBody: '',
    maxBody: 300,
    onSave: (_title, body) => {
      card.message = filterText(String(body || '').trim().slice(0, 300)); // the remake's own word filter (js/word-filter.js)
      card.signed = true;
      card.from = engine.pc?.name || 'you';
      say(engine, 'You signed the Glitchmas Card. Mail it to someone nice.');
      engine.save?.();
      return true;
    },
  });
  return true;
}

function offerHolidayQuest(engine) {
  const key = seasonYearKey('glitchmas', nowForCalendar(engine));
  if (state.holidayQuest[key]) return false;
  const q = SEASON_DATA.holidayQuest;
  const [beat1, beat2] = String(q.offer).split(/<split butt_txt="([^"]*)"\s*\/?>/).filter((_, i) => i !== 1);
  const response = String(q.offer).match(/<split butt_txt="([^"]*)"/)?.[1] || 'OK …';
  engine.offerQuestDialogue?.({
    title: q.title,
    kicker: 'Magic Rock',
    beats: [{ text: beat1, response }, { text: beat2, response: 'Yay?' }],
    acceptLabel: 'Yay?',
    // G255: glitchmas2010 has no onStarted, so its offer has only accept (quest.js get_status
    // 1119-1124). Closed unanswered, it is asked again at the next check (questOfferAt, 10 min).
    declinable: false,
    onAccept: () => {
      state.holidayQuest[key] = 'offered';
      say(engine, `${q.title}: ${q.desc}`);
      engine.save?.();
    },
  });
  return true;
}

function completeHolidayQuest(engine) {
  const key = seasonYearKey('glitchmas', nowForCalendar(engine));
  if (state.holidayQuest[key] !== 'offered') return false;
  state.holidayQuest[key] = 'done';
  const q = SEASON_DATA.holidayQuest;
  const mood = grant(engine, 'mood', q.rewards.mood);
  addItem(engine.inv, 'glitchmas_present', 1);
  engine.playSound?.('QUEST_COMPLETE', { volume: 0.6 });
  // G294: a quest's completion text is not a prompt: it keeps the quest card (engine.prompt is the bottom-right stack).
  engine.scriptedDialogue?.({ title: q.title, kicker: 'Quest complete', beats: [{ text: q.completion, response: 'OK' }] });
  say(engine, `${q.title} complete`, true, { mood });
  engine.save?.();
  return true;
}

function onChatSubmit(event) {
  const form = event.target;
  if (!form || form.id !== 'local-chat-form' || !engineRef) return;
  const text = document.getElementById('local-chat-input')?.value || '';
  if (isOn('glitchmas') && saysYay(text)) setTimeout(() => completeHolidayQuest(engineRef), 300);
}

/* ------------------------------------------------------------------- misc */

function lanternSpeak(engine, d, text, now) {
  d.talkUntil = now + speechMs(text);
  if (d.sprite && !d.sprite.destroyed && d.sprite.play) {
    d.sprite.gotoAndPlay(0);
  }
  if (d.target) engine.say?.(d.target, text, speechMs(text) + 250);
}

function tickDecor(engine, dtMs, now) {
  const p = engine.player;
  for (const d of decor) {
    d.t += dtMs / 1000;
    if (d.glow && !d.glow.destroyed) d.glow.alpha = 0.75 + Math.sin(d.t * 7.3) * 0.12 + Math.sin(d.t * 13.1) * 0.08;
    if ((d.kind === 'lantern' || d.kind === 'placed') && d.sprite?.stop && d.talkUntil && now > d.talkUntil) {
      d.talkUntil = 0;
      d.sprite.gotoAndStop(0);
    }
    // Home scenes always count as busy(), so only a verb, menu or dialogue pauses the chatter.
    if (!p || engine.acting?.() || engine.questDialogueOpen?.() || noteViewOpen() || !d.sprite || d.sprite.destroyed) continue;
    const near = Math.abs(p.x - d.sprite.x) < 200 && Math.abs((p.y || 0) - d.sprite.y) < 150;
    // Street lanterns mutter as you pass; placed lit pumpkins say what you taught them (every 6 s).
    if (d.kind === 'lantern' && near && now >= d.nextTalk) {
      d.nextTalk = now + PUMPKIN_SPEECH.everyMs * 2 + Math.random() * 6000;
      lanternSpeak(engine, d, STREET_LANTERN_LINES[Math.floor(Math.random() * STREET_LANTERN_LINES.length)], now);
    }
    if (d.kind === 'placed' && isLitPumpkin(d.row.cls) && (d.row.phrases || []).length && near && now - d.lastMessage > PUMPKIN_SPEECH.everyMs) {
      d.lastMessage = now;
      lanternSpeak(engine, d, d.row.phrases[Math.floor(Math.random() * d.row.phrases.length)], now);
    }
  }
}

/* ---------------------------------------------------------------- Egg Hunt */

/**
 * collection_egg_hunter counts in_inventory per egg. Eggs reach the pack from
 * an Egg Plant (drops-feature), a trade, mail or anything else, so the pack is
 * watched: each kind is counted the first time it shows up (and every kind
 * owned at the first look, which is harmless: each condition needs 1). Then,
 * once the badge is unlocked, the trophy exchange runs (planEggTrophy).
 */
function tickEggs(engine, now = Date.now()) {
  if (!engine?.inv || !engine.started || now < eggCheckAt) return;
  eggCheckAt = now + 1000;
  const qa = engine.param?.('eggdemo');
  if (qa && !eggDemoDone) {
    eggDemoDone = true;
    for (const n of String(qa).split(',').map(Number)) {
      const cls = EGG_CLASSES[n - 1];
      if (cls && countItem(engine.inv, cls) < 1) addItem(engine.inv, cls, 1);
    }
    engine.refreshPack?.();
  }
  const owned = EGG_CLASSES.filter((cls) => countItem(engine.inv, cls) > 0);
  const fresh = eggsOwned ? owned.filter((cls) => !eggsOwned.has(cls)) : owned;
  eggsOwned = new Set(owned);
  for (const cls of fresh) engine.achievement?.(`in_inventory:${cls}`, 1);
  const plan = planEggTrophy(state, engine.unlockedAchievements, (cls) => countItem(engine.inv, cls));
  if (plan && trophyOwned(engine, plan.trophy) > 0) {
    // Guard (report 99): one trophy a class. Held in the pack or at home (a trophy case too, #876) with no record of giving it: recorded, no second.
    state.trophyGiven = true;
    engine.save?.();
  } else if (plan) {
    state.trophyGiven = true;
    for (const cls of plan.take) removeItem(engine.inv, cls, 1);
    giveTrophy(engine, plan.trophy, 1);
    eggsOwned = new Set(EGG_CLASSES.filter((cls) => countItem(engine.inv, cls) > 0));
    const trophy = ITEM_CATALOG[plan.trophy]?.label || 'Egg Hunter Trophy';
    say(engine, trophyGotText(plan.take.length === EGG_CLASSES.length ? `You got the ${trophy}, in exchange for your five chocolate eggs.` : `You got the ${trophy}.`));
    engine.save?.();
  } else if (fresh.length) publish(engine);
}

/* ----------------------------------------------------------------------- QA */

/** QA: &candyeaten=N / &pieseaten=N set today's candy or pie count once (Eat how many?'s caps). */
function eatQaSetup(engine) {
  if (eatQaDone) return;
  eatQaDone = true;
  const row = dailyRow(state, dayKey());
  const candy = Number(engine.param?.('candyeaten'));
  const pies = Number(engine.param?.('pieseaten'));
  if (engine.param?.('candyeaten') != null && Number.isFinite(candy)) row.candy = Math.max(0, Math.min(CANDY_DAILY_MAX, Math.floor(candy)));
  if (engine.param?.('pieseaten') != null && Number.isFinite(pies)) row.pies = Math.max(0, Math.min(PIE_DAILY_MAX, Math.floor(pies)));
}

function demoSetup(engine) {
  const demo = engine.param?.('seasondemo') || engine.param?.('seasonautoplay');
  if (demoDone || !demo) return;
  demoDone = true;
  const inv = engine.inv;
  const need = (id, n) => {
    if (countItem(inv, id) < n) addItem(inv, id, n - countItem(inv, id));
  };
  const pc = engine.pc;
  topUpMetabolic(pc, 'energy', 80);
  forceMetabolic(pc, 'mood', Math.min(Number(pc.mood) || 0, 60));
  if (isOn('zilloween')) {
    need('pumpkin', 3);
    need('pick', 1);
    need('knife_and_board', 1);
    need('birch_candy', 4);
    need('corn_syrup_squares', 2);
    need('firefly_jar', 1);
    setFireflyJar(engine, 0, 7);
  }
  if (isOn('glitchmas')) {
    need('glitchmas_cracker', 2);
    need('glitchmas_card', 1);
    need('egg_plain', 2);
  }
  if (isOn('pi_day')) need('pi', 1);
  // G982: enough currants to buy both Pot Luck Day costumes from the Toy Vendor (QA, ?seasondemo=1).
  if (isOn('pot_luck_day') && pc && (Number(pc.currants) || 0) < 400) pc.currants = 400;
  engine.refreshPack?.();
  if (engine.param?.('seasonautoplay')) autoplayAt = Date.now() + 1800;
  publish(engine);
}

const AUTOPLAY = {
  zilloween: [['carve'], ['wait', 1600], ['carve'], ['wait', 1600], ['light'], ['eat'], ['eat'], ['give'], ['wait', 1800], ['treat'], ['hold'], ['home'], ['wait', 2600], ['place'], ['teach'], ['wait', 7000], ['done']],
  glitchmas: [['nog'], ['quest'], ['yay'], ['wait', 800], ['unwrap'], ['yeti'], ['card'], ['crack'], ['wait', 1500], ['read'], ['done']],
  pi_day: [['pi'], ['wait', 9000], ['done']],
};

function autoplay(engine, now) {
  const steps = AUTOPLAY[season.primary] || [['done']];
  const step = steps[autoplayStep];
  const mode = engine.param?.('seasonautoplay');
  if (!step || step[0] === 'done' || (step[0] === 'hold' && mode === 'hold')) {
    engine.setData('seasonAutoplay', step?.[0] === 'hold' ? 'hold' : 'done');
    engine.setData('seasonSteps', autoplayLog.join('|'));
    autoplayAt = 0;
    return;
  }
  autoplayStep += 1;
  autoplayAt = now + 700;
  const run = (cls, verb) => seasonsFeature.runPackVerb(cls, verb, engine);
  const lantern = decor.find((d) => d.kind === 'lantern');
  switch (step[0]) {
    case 'wait':
      autoplayAt = now + step[1];
      break;
    case 'carve':
      run('pumpkin', 'carve');
      autoplayAt = now + 2000;
      break;
    case 'light': {
      const cls = CARVED_CLASSES.find((c) => countItem(engine.inv, c) > 0);
      if (cls) run(cls, 'light');
      break;
    }
    case 'eat':
      seasonsFeature._eat(engine, 'birch_candy');
      break;
    case 'give': {
      const lover = nearestLover(engine, 5000);
      if (lover && engine.player) engine.player.x = lover.sprite.x - 40;
      run('corn_syrup_squares', 'give');
      break;
    }
    case 'treat':
      if (lantern && engine.player) {
        engine.player.x = lantern.sprite.x - 30;
        seasonsFeature.runVerb(lantern.target, 'treat', engine);
      }
      break;
    case 'home':
      engine.enter?.('RH_HOME_EXT', { spawnX: 900 });
      autoplayAt = now + 2500;
      break;
    case 'place': {
      const cls = LIT_CLASSES.find((c) => countItem(engine.inv, c) > 0) || CARVED_CLASSES.find((c) => countItem(engine.inv, c) > 0);
      if (cls) run(cls, 'place');
      break;
    }
    case 'teach': {
      const d = decor.find((x) => x.kind === 'placed' && isLitPumpkin(x.row.cls));
      if (d) {
        teachPhrase(d.row.phrases, 'Happy Zilloween from Groddle!');
        if (engine.player) engine.player.x = d.sprite.x - 20;
      }
      break;
    }
    case 'nog':
      run('egg_plain', 'nog');
      break;
    case 'quest':
      offerHolidayQuest(engine);
      setTimeout(() => engine.acceptOpenOffer?.(), 400);
      break;
    case 'yay':
      completeHolidayQuest(engine);
      setTimeout(() => engine.acceptOpenOffer?.(), 500);
      break;
    case 'unwrap':
      run('glitchmas_present', 'unwrap');
      break;
    case 'yeti':
      run('collectors_edition_2010_glitchmas_yeti', 'pull_string');
      break;
    case 'card': {
      const card = cardRow(engine);
      if (card) {
        card.signed = true;
        card.message = 'Happy Glitchmas from Groddle!';
      }
      break;
    }
    case 'crack': {
      const lover = nearestLover(engine, 5000);
      if (lover && engine.player) engine.player.x = lover.sprite.x - 50;
      run('glitchmas_cracker', 'pull');
      autoplayAt = now + 1200;
      break;
    }
    case 'read': {
      const cls = ['glitchmas_cracker_joke', 'glitchmas_cracker_factoid'].find((c) => countItem(engine.inv, c) > 0);
      if (cls) run(cls, 'read');
      break;
    }
    case 'pi':
      run('pi', 'estimate');
      break;
    default:
      break;
  }
  autoplayLog.push(`${step[0]}:${last.slice(0, 26)}`);
  engine.setData('seasonSteps', autoplayLog.join('|'));
  publish(engine);
}

/* ---------------------------------------------------------------- feature */

export const seasonsFeature = {
  id: SEASONS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    for (const [id, meta] of Object.entries(SEASON_DATA.items)) {
      if (ITEM_CATALOG[id] && !PUMPKIN_CLASSES.includes(id)) continue;
      ensureItem(id, {
        label: meta.label,
        namePlural: meta.namePlural,
        desc: meta.desc,
        baseCost: meta.baseCost,
        stackMax: meta.stackMax,
        sellable: !['glitchmas_present', 'trophy_egghunt', 'collectors_edition_2010_glitchmas_yeti'].includes(id),
        tags: meta.tags,
      });
    }
    // egghunt eggs: food, base_cost 150 x energy_factor 0.33.
    for (const id of EGG_CLASSES) {
      const meta = SEASON_DATA.items[id];
      registerItemUse(id, { kind: 'food', verb: 'Eat', energy: Math.round(meta.baseCost * (meta.energyFactor || 0.33)), source: `items/${id}.js base_cost ${meta.baseCost} x energy_factor ${meta.energyFactor}` }, { label: meta.label });
    }
    const gate = (seedId, seasonId) => isOn(seasonId);
    setGardenSeasonGate(gate);
    setMasterGardenSeasonGate(gate);
    setSeasonalRecipeCheck((seasonId) => isOn(seasonId));
    if (typeof document !== 'undefined') document.addEventListener('submit', onChatSubmit, true);
    refreshSeason(engine, true);
    publish(engine);
  },

  placementGroups(population, street) {
    // Indoor hubs (street-ecology.js INTERIOR_HUBS) and source-empty streets get no street decor.
    if (!street?.tsid || !engineRef || population?.interior || population?.sourceEmpty) return [];
    refreshSeason(engineRef, true);
    const groups = [];
    if (isOn('zilloween')) groups.push({ key: LANTERN_GROUP, count: lanternCount({ worldW: (street.bounds?.r || 0) - (street.bounds?.l || 0) || 2000 }), clearance: 110 });
    return groups;
  },

  /** Whether season `id` is on now (features/pot-luck-feature.js, G982). */
  seasonOn(id, engine) {
    if (engine) refreshSeason(engine);
    return isOn(id);
  },

  /** Whether a QA param (?season=, ?seasondate=) shows the seasons now: a preview never rots anything (G342). */
  seasonPreview(engine) {
    return isPreview(engine, season);
  },

  /** Seasonal stock in and out of the Toy Vendor. */
  vendorProfile(profile) {
    if (!profile?.offers) return null;
    const extra = [];
    for (const [id, stores] of Object.entries(SEASONAL_STOCK)) {
      if (!isOn(id)) continue;
      for (const o of stores[profile.key] || []) {
        extra.push({ classTsid: o.classTsid, label: o.label, buyPrice: o.cost, sellPrice: Math.max(1, Math.floor(o.cost * 0.66)), after: o.after });
      }
    }
    const offers = profile.offers.filter((o) => !SEASONAL_ITEMS[o.classTsid] || isOn(SEASONAL_ITEMS[o.classTsid]));
    const have = new Set(offers.map((o) => o.classTsid));
    for (const { after, ...o } of extra) {
      if (have.has(o.classTsid)) continue;
      // A row with `after` sits on the shelf beside that row (the Winter Wingding pack by the full packs).
      const at = after ? offers.findIndex((x) => x.classTsid === after) : -1;
      if (at >= 0) offers.splice(at + 1, 0, o);
      else offers.push(o);
      have.add(o.classTsid);
    }
    if (offers.length === profile.offers.length && !extra.length) return null;
    return { ...profile, offers };
  },

  /** Daily limits the source put on eating: candy 11, pumpkin pie 5. */
  packUseGate(classTsid) {
    if (CANDY_CLASSES.includes(classTsid)) return candyEatGate(state, dayKey());
    if (classTsid === 'pumpkin_pie') return pieEatGate(state, dayKey());
    return null;
  },

  /** Eat how many? (js/eat-many.js): how many more candy or pie today allows (seasons.js dailyEatLimit). */
  packEatLimit(classTsid) {
    return dailyEatLimit(state, dayKey(), classTsid);
  },

  /** The cap line a batch eat of `classTsid` just left (the toothache, no more pie), once. */
  packEatLine(classTsid) {
    if (!batchLine || batchLine.cls !== classTsid) return null;
    const line = batchLine.line;
    batchLine = null;
    return line;
  },

  onStreetEnter(street, engine) {
    refreshSeason(engine, true);
    eatQaSetup(engine);
    demoSetup(engine);
    spawnAll(engine);
  },

  onStreetClear(engine) {
    for (const d of decor) {
      if (d.glow && !d.glow.destroyed) d.glow.destroy();
      if (d.extra && !d.extra.destroyed) d.extra.destroy({ children: true });
    }
    decor = [];
    clearSnow();
    cracker?.art?.stop();
    if (cracker) cracker.art = null;
    if (carving?.toolSprite && !carving.toolSprite.destroyed) carving.toolSprite.destroy();
    if (carving) carving.toolSprite = null;
    spawnedFor = null;
    pendingBoosts = [];
    if (engine) engine.setData?.('seasonDecor', 'none');
  },

  onNewDay(now, engine) {
    dailyRow(state, dayKey());
    if (engine) publish(engine);
  },

  onTick(dtMs, now, engine) {
    if (refreshSeason(engine) && engine.street) spawnAll(engine);
    tickEggs(engine, now);
    if (engine.street && spawnedFor !== engine.streetTsid) spawnAll(engine);
    if (autoplayAt && now >= autoplayAt) autoplay(engine, now);
    tickCarve(engine, now);
    tickCracker(engine, now);
    tickBoosts(engine, now);
    tickDecor(engine, dtMs, now);
    tickSnow(dtMs);
    if (isOn('glitchmas') && engine.started) {
      const key = yetiMailDue(state, nowForCalendar(engine));
      if (key && SEASON_DATA.yetiMail) {
        state.yetiMail.push(key);
        engine.deliverMail?.({ sender: MAIL_POST_SENDER, subject: 'A gift from the Yeti', text: SEASON_DATA.yetiMail, deliveryAt: Date.now(), attachment: { classTsid: 'glitchmas_cracker', count: 1 } });
        say(engine, 'You have mail: a box from the Glitchmas Yeti.');
        engine.save?.();
      }
      const qKey = seasonYearKey('glitchmas', nowForCalendar(engine));
      if (!state.holidayQuest[qKey] && !autoplayAt && !engine.param?.('seasonautoplay') && engine.param?.('questoffer') !== 'off') {
        if (!questOfferAt) questOfferAt = now + 20_000;
        if (now >= questOfferAt && !engine.busy?.() && !engine.questOffersHeld?.()) {
          questOfferAt = now + 10 * 60 * 1000;
          offerHolidayQuest(engine);
        }
      }
    }
  },

  /** Native Eat side effects (the generic pack Eat already paid the energy); `amount` is how many went in. */
  onEvent(counter, amount, engine) {
    const m = String(counter).match(/^([a-z0-9_]+):eat$/);
    if (!m) return;
    seasonsFeature._afterEat(engine, m[1], amount);
  },

  /**
   * `count` from the pack's Eat how many? Candy runs its rule once per candy, in order
   * (birch_candy.js 146-189 did the batch at once: candy_eaten += num, one toothache when
   * the total reaches 11 and no rush for that last one, the rush applied once and extended
   * one duration for each other candy). Pie: pies_eaten += count and Full of Pie once
   * (pumpkin_pie.js 112-117). A batch keeps its cap line for the pack's one toast.
   */
  _afterEat(engine, cls, count = 1) {
    const day = dayKey();
    const n = Math.max(1, Math.floor(Number(count) || 1));
    if (n > 1) batchLine = null;
    if (CANDY_CLASSES.includes(cls)) {
      for (let i = 0; i < n; i++) {
        const res = recordCandyEaten(state, day, { zilloween: isOn('zilloween'), hasRush: engine.hasBuff?.('sugar_rush') });
        if (res.counter) engine.achievement?.(res.counter, 1);
        if (res.toothache) {
          const lost = -grant(engine, 'mood', -10);
          const line = SOURCE_LINES.toothache(lost);
          if (n > 1) {
            // One toast for the batch: the pack's "You ate 3 …" carries this line (packEatLine).
            last = line;
            engine.pushActivity?.(line);
            batchLine = { cls, line };
          } else say(engine, line, false);
        } else if (res.rush === 'apply') engine.applyBuff?.('sugar_rush');
        else if (res.rush === 'extend') engine.applyBuff?.('sugar_rush', { extendMs: 120_000 });
      }
    } else if (cls === 'pepitas') {
      engine.applyBuff?.('smug_healthy_glow');
    } else if (cls === 'pumpkin_pie') {
      const row = dailyRow(state, day);
      row.pies += n;
      engine.applyBuff?.('full_of_pie');
      // The next Eat is disabled with the source's line (pumpkin_pie.js 254-257); a batch that
      // reached the five says it in its toast.
      if (n > 1 && row.pies >= PIE_DAILY_MAX) batchLine = { cls, line: SOURCE_LINES.noMorePie };
    } else if (EGG_CLASSES.includes(cls)) {
      engine.applyBuff?.('chocolate_high');
    } else return;
    engine.save?.();
    publish(engine);
  },

  /** QA: eat one item through the same path as the pack's Eat button. */
  _eat(engine, cls) {
    const gate = seasonsFeature.packUseGate(cls);
    if (gate && gate.ok === false) return say(engine, gate.msg, false);
    if (countItem(engine.inv, cls) < 1) return null;
    removeItem(engine.inv, cls, 1);
    grant(engine, 'energy', Number(ITEM_CATALOG[cls]?.baseCost) || 5);
    seasonsFeature._afterEat(engine, cls);
    last = `ate ${cls}`;
    return true;
  },

  /**
   * R64: a carved or lit pumpkin goes down only by Place (carved_pumpkin_base verbs.drop was the
   * placement, home or a party only), and a pumpkin being carved stays in the pack (pumpkin.js verbs.drop).
   */
  packDropBlockReason(classTsid) {
    if (CARVED_CLASSES.includes(classTsid) || LIT_CLASSES.includes(classTsid)) return SOURCE_LINES.usePlace;
    // R64, glitchmas_cracker.js 88-96 verbs.drop: not while it is being pulled (isPulled).
    if (classTsid === 'glitchmas_cracker' && cracker) return SOURCE_LINES.crackerNoDrop;
    return classTsid === 'pumpkin' && carving ? SOURCE_LINES.noDropCarving : null;
  },

  /**
   * #1177: game.js packBagDropBlockReason: a bag holding the cracker being pulled or the pumpkin being
   * carved stays; a carved or lit pumpkin (Place only on its own) goes down inside its bag.
   */
  packBagContentBlockReason(classTsid) {
    if (classTsid === 'glitchmas_cracker' && cracker) return SOURCE_LINES.crackerNoDrop;
    return classTsid === 'pumpkin' && carving ? SOURCE_LINES.noDropCarving : null;
  },

  packVerbs(classTsid, engine) {
    const rows = [];
    const z = isOn('zilloween');
    if (classTsid === 'pumpkin') {
      const check = carveCheck({
        zilloween: z,
        carving: Boolean(carving),
        hasPick: hasWorkingTool(engine, 'pick') || hasWorkingTool(engine, 'fancy_pick'),
        hasKnife: hasWorkingTool(engine, 'knife_and_board'),
        energy: engine.pc?.energy,
      });
      rows.push({ id: 'carve', label: 'Carve', enabled: check.ok, reason: check.msg || '', tooltip: 'Carve a pumpkin', primary: check.ok });
    } else if (CARVED_CLASSES.includes(classTsid)) {
      const check = lightCheck(jarFlies(engine));
      rows.push({ id: 'light', label: 'Light', enabled: check.ok, reason: check.msg || '', tooltip: 'Light this pumpkin', primary: check.ok });
      rows.push({ id: 'smash', label: 'Smash', enabled: true, tooltip: 'Smash it' });
      rows.push({ id: 'place', label: 'Place', enabled: true, tooltip: 'Drop it on the ground' });
    } else if (LIT_CLASSES.includes(classTsid)) {
      rows.push({ id: 'teach', label: 'Teach', enabled: true, tooltip: 'Teach me a new phrase', primary: true });
      rows.push({ id: 'smash', label: 'Smash', enabled: true, tooltip: 'Smash it' });
      rows.push({ id: 'place', label: 'Place', enabled: true, tooltip: 'Drop it on the ground' });
    } else if (classTsid === 'seed_pumpkin' && !seedInSeason(classTsid)) {
      // seed_pumpkin.js verbs.lament: offered only while the seeds will not plant (js/garden.js SEASONAL_SEEDS).
      rows.push({ id: 'lament', label: 'Lament', enabled: true, tooltip: SOURCE_LINES.lamentTooltip });
    } else if (CANDY_CLASSES.includes(classTsid)) {
      const lover = nearestLover(engine);
      rows.push({
        id: 'give',
        label: lover ? `Give to ${loverName(lover)}` : 'Give',
        enabled: Boolean(lover),
        reason: 'Stand next to a Piggy, Chicken, Butterfly or Street Spirit.',
        tooltip: z ? 'Trick or treat! Give candy away for the Tricksy-Treater badges' : 'Give candy away',
      });
    } else if (classTsid === 'glitchmas_cracker') {
      if (cracker) rows.push({ id: 'stop_waiting', label: 'Stop waiting', enabled: true, tooltip: '' });
      else rows.push({ id: 'pull', label: 'Pull', enabled: true, tooltip: 'Open the cracker!', primary: true });
    } else if (classTsid === 'glitchmas_card') {
      const unsigned = cardRow(engine);
      if (unsigned && !unsigned.signed) rows.push({ id: 'sign', label: 'Sign', enabled: true, tooltip: 'Sign your name (and add a personal message if you want)', primary: true });
      rows.push({ id: 'read', label: 'Read', enabled: true, tooltip: 'Who is it from? What does it say?' });
    } else if (classTsid === 'glitchmas_cracker_joke' || classTsid === 'glitchmas_cracker_factoid') {
      rows.push({ id: 'read', label: 'Read', enabled: true, tooltip: 'Read it', primary: true });
    } else if (classTsid === 'glitchmas_present') {
      rows.push({ id: 'unwrap', label: 'Unwrap', enabled: true, tooltip: 'I wonder what it is! I wonder what it is!', primary: true });
    } else if (YETI_DOLLS.includes(classTsid)) {
      rows.push({ id: 'pull_string', label: 'Pull string', enabled: true, tooltip: 'You suspect the doll might say something', primary: true });
    } else if (isPhilosopherDoll(classTsid)) {
      // Report #669: the philosopher dolls' Pull string (and the Ayn Rand Doll's Share), js/dolls.js.
      rows.push(...dollPackVerbs(classTsid));
    } else if (classTsid === 'egg_plain' && isOn('glitchmas')) {
      const check = nogCheck(state, dayKey());
      rows.push({ id: 'nog', label: 'Nog', enabled: check.ok, reason: check.msg || '', tooltip: 'Nog the Egg' });
    } else if (classTsid === 'pi' && isOn('pi_day')) {
      const done = dailyRow(state, dayKey()).pi >= 1;
      rows.push({ id: 'estimate', label: 'Estimate', enabled: !done, reason: SOURCE_LINES.piAlready, tooltip: 'Estimate Pi', primary: !done });
    }
    return rows;
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    const copy = opts?.copy ?? null;
    if (classTsid === 'pumpkin' && verbId === 'carve') return startCarve(engine);
    if (verbId === 'light' && CARVED_CLASSES.includes(classTsid)) return lightPumpkin(engine, classTsid);
    if (verbId === 'smash' && PUMPKIN_CLASSES.includes(classTsid)) return smashPumpkin(engine, classTsid, copy);
    if (verbId === 'place' && PUMPKIN_CLASSES.includes(classTsid)) return placePumpkin(engine, classTsid, copy);
    if (verbId === 'teach' && LIT_CLASSES.includes(classTsid)) {
      // The pumpkin picked learns (its own phrases).
      const at = keepsPumpkins(engine, classTsid) ? copyForVerb(engine.toolState, classTsid, copy) : null;
      const list = phrasesOf(engine, classTsid, at);
      teachDialog(engine, list, () => {
        setPhrases(engine, classTsid, at, list);
        engine.save?.();
      });
      return true;
    }
    if (verbId === 'lament' && classTsid === 'seed_pumpkin') {
      if (countItem(engine.inv, 'seed_pumpkin') < 1 || seedInSeason(classTsid)) return true;
      removeItem(engine.inv, 'seed_pumpkin', 1);
      const xp = grant(engine, 'xp', 2);
      say(engine, SOURCE_LINES.lament, true, { xp });
      engine.save?.();
      return true;
    }
    if (verbId === 'give' && CANDY_CLASSES.includes(classTsid)) return giveCandy(engine, classTsid);
    if (classTsid === 'glitchmas_cracker') return verbId === 'stop_waiting' ? stopWaiting(engine) : pullCracker(engine);
    if (classTsid === 'glitchmas_card') return verbId === 'sign' ? signCard(engine) : readCard(engine);
    if (verbId === 'read' && /^glitchmas_cracker_(joke|factoid)$/.test(classTsid)) return readNote(engine, classTsid);
    if (classTsid === 'glitchmas_present' && verbId === 'unwrap') {
      if (countItem(engine.inv, 'glitchmas_present') < 1) return true;
      removeItem(engine.inv, 'glitchmas_present', 1);
      addItem(engine.inv, 'collectors_edition_2010_glitchmas_yeti', 1);
      engine.playSound?.('DISCOVER_USEFUL_NEW_ITEM', { volume: 0.6 });
      say(engine, `${SOURCE_LINES.unwrap} It's a Collectors' Edition 2010 Glitchmas Yeti!`);
      engine.save?.();
      return true;
    }
    if (YETI_DOLLS.includes(classTsid) && verbId === 'pull_string') {
      const quote = yetiQuote(classTsid, sleepyRng);
      if (engine.player) engine.floatText?.(engine.player.x, (engine.player.y || 0) - 120, `"${quote}"`, 0xffffff);
      say(engine, `The doll starts to speak: "${quote}"`);
      return true;
    }
    if (isPhilosopherDoll(classTsid) && verbId === 'pull_string') {
      const quote = dollQuote(classTsid, sleepyRng);
      if (engine.player) engine.floatText?.(engine.player.x, (engine.player.y || 0) - 120, `"${quote}"`, 0xffffff);
      say(engine, dollSpeakLine(quote));
      return true;
    }
    if (isPhilosopherDoll(classTsid) && verbId === 'share' && dollShareLine(classTsid)) return say(engine, dollShareLine(classTsid), false), true;
    if (classTsid === 'egg_plain' && verbId === 'nog') {
      const check = nogCheck(state, dayKey());
      if (!isOn('glitchmas') || !check.ok) return say(engine, check.msg || 'Not now.', false), true;
      dailyRow(state, dayKey()).nog += 1;
      const xp = grant(engine, 'xp', NOG.xp);
      say(engine, SOURCE_LINES.nog, true, { xp });
      engine.save?.();
      return true;
    }
    if (classTsid === 'pi' && verbId === 'estimate') return estimate(engine);
    return false;
  },

  verbsFor(target, engine) {
    const d = decor.find((x) => x.target === target);
    if (!d) return [];
    if (d.kind === 'lantern') {
      const done = dailyRow(state, dayKey()).treats[engine.streetTsid];
      return [
        { id: 'treat', label: 'Trick or treat', enabled: !done, reason: 'Already treated you today', tooltip: 'Knock knock', durationMs: 0 },
        { id: 'talk', label: 'Talk to', enabled: true, tooltip: 'It has opinions', durationMs: 0 },
      ];
    }
    if (d.kind === 'placed') {
      const rows = [{ id: 'pickup', label: 'Pick up', enabled: true, tooltip: 'Put it in your pack', durationMs: 0 }];
      if (isLitPumpkin(d.row.cls)) rows.unshift({ id: 'teach', label: 'Teach', enabled: true, tooltip: 'Teach me a new phrase', durationMs: 0 });
      return rows;
    }
    return [];
  },

  runVerb(target, verbId, engine) {
    const d = decor.find((x) => x.target === target);
    if (!d) return false;
    const now = Date.now();
    if (d.kind === 'lantern' && verbId === 'talk') {
      lanternSpeak(engine, d, STREET_LANTERN_LINES[Math.floor(Math.random() * STREET_LANTERN_LINES.length)], now);
      return true;
    }
    if (d.kind === 'lantern' && verbId === 'treat') {
      const res = pumpkinTreat(state, engine.streetTsid, dayKey(), sleepyRng);
      if (!res.ok) return say(engine, res.msg, false), true;
      target.subtitle = 'Already treated you today';
      if (res.kind === 'treat') {
        addItem(engine.inv, res.candy, 1);
        lanternSpeak(engine, d, 'Treat!', now);
        engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
        say(engine, `${res.line} You got ${ITEM_CATALOG[res.candy]?.label || 'candy'}.`);
      } else {
        lanternSpeak(engine, d, 'TRICK! MWA-HA-HA!', now);
        const effects = grantAll(engine, { mood: res.mood || 0, energy: res.energy || 0 });
        say(engine, res.line, true, effects);
      }
      engine.save?.();
      return true;
    }
    if (d.kind === 'placed') {
      if (verbId === 'teach') {
        teachDialog(engine, d.row.phrases ||= [], () => {
          target.subtitle = `${d.row.phrases.length} phrase${d.row.phrases.length === 1 ? '' : 's'} learned`;
          engine.save?.();
        });
        return true;
      }
      if (verbId === 'pickup') {
        state.placed = state.placed.filter((r) => r !== d.row);
        addItem(engine.inv, d.row.cls, 1);
        // It comes back with its own phrases (the copy that just arrived is the last).
        if (isLitPumpkin(d.row.cls) && d.row.phrases?.length) setPhrases(engine, d.row.cls, countItem(engine.inv, d.row.cls) - 1, d.row.phrases);
        clearDecor(engine, (x) => x === d);
        say(engine, `You picked up ${ITEM_CATALOG[d.row.cls]?.label || 'the pumpkin'}.`);
        engine.save?.();
        return true;
      }
    }
    return false;
  },

  save() {
    return state;
  },

  restore(slice, engine) {
    state = createSeasonState(slice || {});
    // An older save's one list per face is the first such pumpkin's; any other lit pumpkin knows none.
    if (engine?.toolState) {
      for (const [cls, list] of Object.entries(state.pumpkinPhrases)) {
        if (keepsPumpkins(engine, cls) && Array.isArray(list) && list.length && countItem(engine.inv, cls) > 0) migrateClassTag(engine.toolState, cls, list.filter((p) => typeof p === 'string').slice(0, 3));
      }
      state.pumpkinPhrases = {};
    }
    state.notes = Array.isArray(slice?.notes) ? slice.notes.filter((n) => n && typeof n.cls === 'string') : [];
    if (engine) publish(engine);
  },

  /** QA / tests. */
  _state() {
    return { state, season, decor: decor.map((d) => d.kind) };
  },
  _reset() {
    state = createSeasonState();
    season = { ids: [], primary: null, via: 'none' };
    lastCheck = 0;
    decor = [];
    carving = null;
    cracker = null;
    pendingBoosts = [];
    demoDone = false;
    eatQaDone = false;
    batchLine = null;
    eggsOwned = null;
    eggDemoDone = false;
    eggCheckAt = 0;
    autoplayAt = 0;
    autoplayStep = 0;
    autoplayLog = [];
  },
};

function estimate(engine) {
  if (!isOn('pi_day')) return say(engine, 'You can only estimate Pi on Pi Day.', false), true;
  const row = dailyRow(state, dayKey());
  if (row.pi >= 1) return say(engine, SOURCE_LINES.piAlready, false), true;
  row.pi += 1;
  const year = String(new Date(nowForCalendar(engine)).getUTCFullYear());
  const favor = !state.piYears.includes(year);
  if (favor) state.piYears.push(year);
  const res = estimatePi(sleepyRng, { favor });
  say(engine, SOURCE_LINES.piStart);
  let total = 0;
  res.digits.forEach((digit, i) => {
    setTimeout(() => {
      const got = favor ? grantFavor(engine, 'ti', digit) : grant(engine, 'mood', digit);
      total += got;
      if (engine.player) engine.floatText?.(engine.player.x, (engine.player.y || 0) - 110 - (i % 4) * 14, String(digit), 0x9be3a8);
      engine.pushActivity?.(favor ? `You gain ${got} favor with Tii.` : `You gain ${got} mood.`);
      if (i === res.digits.length - 1) {
        say(engine, `${SOURCE_LINES.piDone} You gained a total of ${total} ${favor ? 'favor with Tii' : 'mood'}.`);
        engine.save?.();
      }
    }, 500 * (i + 1));
  });
  return true;
}
