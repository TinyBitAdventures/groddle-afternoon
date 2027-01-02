/**
 * The Vine Radio on a home street (register G1245, report #661; rules and sources in js/vine-radio.js).
 * Ours: Glitch had no radio a player could own.
 *
 * - Drawn: the vine radio decoration (Tiny Speck, CC0, Ix set) where its owner stood it in Cultivate
 *   (homes-feature homeRadio; a visitor's from the owner's saved street, homeRadioVisit). While it
 *   plays, notes drift up from it and a small label names the music; stopped, it stands still.
 * - The owner's menu: Stop (Play when stopped), Choose music, Next track, Examine. A visitor's: Hear
 *   street music instead (just for them, on this visit; then Hear the radio) and Examine.
 * - #995: the House Radio stands in your apartment too (placed in Decorate) and plays there, for you
 *   and the visitors let into the apartment, as in the house (js/house-radio.js).
 * - Choose music: a side sheet of the panel shell (on the left in Modern, a bottom sheet on a phone
 *   through the phone layout, a 2012 window in Classic: css/classic.css lists #vine-radio-panel with
 *   the other windows), tabs Regions, Theme tracks and Musicblocks, Street style music first. Listen
 *   plays the pick on your street for a short while, for you only.
 * - Music: game.js asks streetMusicOverride whenever it sets a street's music; the radio's playlist
 *   streams as street music does (only the playing track loads; phones start it after the first tap
 *   with the rest of the sound). Every 400 ms the radio checks the street music is what it should be
 *   and how loud it is where you stand (radioNearLevel, game.js setStreetMusicNear).
 * - Unlocks kept in this feature's slice: the regions you have visited (hubs_visited counters, and
 *   the streets already in your save: engine.visitedHubs) and the theme tracks you have heard where
 *   the game plays them (game.js noteMusicHeard).
 *
 * - I375, Play where I am (js/play-where.js): a third choice on each radio. The owner's game tells the
 *   realtime server what it is playing (track and position, never where) while any radio is on it;
 *   a visitor's radio on it plays that track from the same point, "Playing where <owner> is", and
 *   falls back to the radio's normal music (the street's own for the Vine Radio, Same as my street
 *   radio for a House Radio) while the owner is offline, hidden, quiet or at home.
 *
 * - The birthday party's House Radio (lane bdayfun, Austin 2026-12-07; features/birthday-party-feature.js
 *   partyRadio): mode 'party', a Host an Event room's too, and a Hall Room's (I948, features/hall-radio-feature.js). Any guest starts, stops and picks it from this list (regions and theme
 *   tracks: the medley and Play where I am are a player's own); everyone in the room hears the same from
 *   the same point (the pick's start on the realtime server's clock), at full level anywhere in the room.
 *   The birthday Glitch and administrators lock it (Lock the radio in its menu).
 *
 * QA: &radiodemo=owned (own it without the quest), out (and stand it out on your home street),
 * play:<pick> (and play that: region:<hub>, track:<id>, blocks), visit (a visitor's view: another
 * player's home street, built from a made-up save, with its radio playing Alakol), sheet (open Choose
 * music when the radio is there). &radiotab=regions|themes|blocks picks the sheet's tab. &radioheard=
 * <musicblock,...> marks those musicblocks heard (#998).
 * Canvas: radio ('own'|'visit'|''), radioPlaying (the playlist key or ''), radioLabel, radioNear
 * (0..1), radioX, radioOptOut, radioSheet (the tab, '' when closed), radioPick (the sheet's selection),
 * radioPreview, radioHubs, radioHeard, radioLast, radioNudge ('' not yet, 'shown' the Cultivate nudge is up,
 * 'done'); I375 radioWhereSent (the owner's last track sent, ''),
 * radioWhere ('follow:<track>' a visitor following the owner, 'fallback' on the radio's own music, '').
 */

import { getAmbientMusicConfig } from '../ambient-music.js?v=e3e11f77';
import { MUSICBLOCK_CATALOG } from '../musicblocks.js?v=70f7289a';
import { musicblocksInPack } from '../crabs.js?v=6bd45320';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { sharedPoint } from '../hall-radio.js?v=04fb95d2';
import { makeWorldLabel, markWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { SIDE_SHEET_IDS, bindTabs, selectTab } from '../ui/panel-shell.js?v=a6c63bd6';
import { homeStreetName, possessive, visitSceneTsid, houseName } from '../neighbours-mp.js?v=f4321834';
import { visitorHomeScene, visitorHomeState } from './homes-feature.js?v=9d98b838';
import {
  PREVIEW_MS,
  RADIO_ART,
  RADIO_CLASS,
  RADIO_FEATURE_ID,
  RADIO_PANEL_ID,
  RADIO_TEXT,
  cleanPick,
  heardTrackId,
  normalizeRadioState,
  pickOpen,
  radioLabel,
  radioNearLevel,
  RADIO_NUDGE_TEXT,
  radioNudgeStep,
  radioOwned,
  radioPlaylist,
  radioSubtitle,
  radioBlocks,
  radioUnlocks,
} from '../vine-radio.js?v=73986513';
import { statIconUrl } from '../stat-icons.js?v=bda12122';
import { WHERE_LOOK_MS, WHERE_PICK, WHERE_TEXT, createWhereSender, knownListenTracks, ownerListenTrack, readListenNow, wherePlaylist } from '../play-where.js?v=c711f8d4';
import { homeRoomOfKey } from '../home-rooms.js?v=6bb87bd6';
import { HOME_TREEHOUSE_TSID } from '../homes.js?v=25fc3f8b';
import {
  HOUSE_RADIO_ART,
  HOUSE_RADIO_CLASS,
  HOUSE_RADIO_ICON,
  HOUSE_RADIO_TEXT,
  SAME_AS_STREET,
  houseRadioBuyCheck,
  houseRadioPick,
  houseRadioRowState,
  houseRadioWaiting,
  visitHouseRadio,
} from '../house-radio.js?v=38b3635f';

const HOME_STREET_TSID = 'RH_HOME_EXT';
/** #782: the house (every house floor and the back yard; a Tower floor is this tsid too, homes-feature tells which). */
const HOME_INTERIOR_TSID = 'RH_HOME_INT';
/** #995 (I374): your apartment; the House Radio plays there when it stands there, as in the house. */
const HOME_APARTMENT_TSID = 'RH_HOME_APT';
/** #782: the House Radio's leaf sway while it plays (radians of skew, and the period). */
const SWAY = Object.freeze({ skew: 0.03, periodMs: 2400 });
const SCAN_MS = 400;
const NOTE_EVERY_MS = 700;
const NOTE_LIFE_MS = 2600;
const NOTE_GLYPHS = ['♪', '♫', '♪', '♬'];
const NOTE_COLOURS = [0x6a3d9a, 0x2f6b3a, 0x8a4b14];

/** Saved unlock memory: regions visited (hub ids), theme tracks heard (ids). */
let memory = { hubs: [], heard: [] };
/** The Cultivate nudge (radioNudgeStep): saved '' or 'done', and whether its note is up now. */
let nudge = '';
let nudgeShowing = false;
/** When you arrived on your home street (0 away): the nudge waits NUDGE_AFTER_MS, past the arrival toasts over the button. */
let nudgeSince = 0;
const NUDGE_AFTER_MS = 3000;
/** ...and while notices are up (js/notify-view.js #notify-notices sits over the row), up to this long. */
const NUDGE_WAIT_MAX_MS = 12000;
const noticesUp = () => (globalThis.document?.getElementById?.('notify-notices')?.childElementCount || 0) > 0;
/** On the street now: { mode: 'own'|'visit', sprite, target, fx, label, notes, x, y }. */
let radio = null;
/** A visited home street's radio, from neighbours-mp-feature: { tsid, owner, name, x, y }. */
let visit = null;
/** A visitor chose street music for this visit (the visit scene's tsid), or ''. */
let optedOut = '';
/** The visit scene whose radio line was given (once a visit, not at every door). */
let announced = '';
/** The owner's Listen: { pick, until }. */
let preview = null;
let lastScan = 0;
let lastNote = 0;
let last = '';
let demoOwned = false;
let demoStep = '';
let sheet = null;
let sheetEngine = null;
let sheetTab = 'regions';
let sheetPick = '';
let listCache = null;
/** #782: the House Radio standing here: { mode: 'house'|'housevisit', target, box, fx, notes, view, x, y }. */
let houseFx = null;
/** #782: a visited house's House Radio piece on this floor (neighbours-mp-feature): { tsid, box, x, y }. */
let visitHouse = null;
/** #782: what the sheet is for ('street' the Vine Radio, 'house' the House Radio), and the house's choice row. */
let sheetMode = 'street';
let houseChoice = SAME_AS_STREET;
let lastHouseNote = 0;
/** I375: what each owner is playing, from the realtime server (listen_now): owner id -> readListenNow record. */
const heardWhere = new Map();
/** I375: the owner's sender, the socket it is wired to, the last look, and the known tracks (built once). */
const whereSender = createWhereSender();
let whereClient = null;
let whereLook = 0;
let whereKnown = null;

const now = () => Date.now();
const isOwner = (here) => here?.mode === 'own' || here?.mode === 'house';
/** The party radio's own words (the rest are the Vine Radio's and the House Radio's). */
const PARTY_TEXT = Object.freeze({
  name: HOUSE_RADIO_TEXT.name,
  examine: "The party's radio. Any guest can choose the music, and everyone here hears it.",
  lead: 'Everyone at the party hears this. Any guest can change it.',
  lockedLead: (who) => `${who} locked the radio: only the host or an administrator can change it.`,
  lockedBy: (who) => `locked by ${who}`,
  lock: 'Lock the radio',
  unlock: 'Unlock the radio',
  lockTip: 'Only the host and administrators can change the music while it is locked',
  locked: (who) => `${who} locked the radio.`,
  stopTip: 'Stop the music for everyone here',
  playTip: 'Play the music again for everyone here',
  chooseTip: 'Pick the music. Everyone here hears it.',
  playHere: 'Play at the party',
});
/** #2153: an extra Quarter lot's House Radio copy (independent of the main house and Tower). */
const LOT_RADIO_TEXT = Object.freeze({
  sheetLead: 'Plays on this Quarter lot for you and the visitors you let in.',
  chips: Object.freeze(['This Quarter lot', 'Its yard', 'Not the house']),
  offSub: 'Off: your Quarter lot plays its own music',
  playIn: 'Play on this lot',
  music: 'Your Quarter lot plays its own music',
  stopLine: 'You stopped your House Radio. Your Quarter lot plays its own music.',
});
/** The words of the shared radio standing here: a place may bring its own (I948, js/hall-radio.js HALL_RADIO_TEXT). */
const partyWords = (here) => (here?.words ? { ...PARTY_TEXT, ...here.words } : PARTY_TEXT);
/** The birthday party's House Radio (birthday-party-feature partyRadio); a Host an Event room's; I948: and a Hall Room's. */
const isParty = (here) => here?.mode === 'party';
/** The party radio's art: the House Radio, standing on the party room's floor at the room's scale. */
const partyArt = (here) => ({ url: HOUSE_RADIO_ART.path, w: HOUSE_RADIO_ART.w, h: HOUSE_RADIO_ART.h, scale: Number(here?.scale) || 1 });
const isVisitor = (here) => here?.mode === 'visit' || here?.mode === 'housevisit';
const isHouse = (here) => here?.mode === 'house' || here?.mode === 'housevisit';
/** A visit's home: its street scene's tsid (its house floors, Tower floors, apartment, treehouse, model home and extra Quarter lots add _IN<n> / _T<n> / _APT / _TREE / _MODEL<n> / _LOT<n>). */
export function visitHomeKey(tsid) {
  return String(tsid || '').replace(/_(IN\d*|T\d*|(?:APT|TREE|MODEL|LOT)\d*)$/, '');
}
/** #782: this visitor chose street music for this visit (the whole visit: street, house, Tower). */
function visitOptedOut(engine) {
  return Boolean(optedOut) && optedOut === visitHomeKey(engine?.streetTsid);
}
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const param = (engine, k) => String(engine?.param?.(k) || '');

/* ------------------------------------------------------------------ what plays */

function config() {
  return getAmbientMusicConfig();
}

/**
 * #998: the tunes on the radio: every musicblock played or heard played for you (heardAt) stays for
 * good, one carried counts too, and `kept` (a saved medley) never loses a tune.
 */
function ownedBlocks(engine, kept = []) {
  return radioBlocks({
    order: Object.keys(MUSICBLOCK_CATALOG),
    heardAt: engine?.musicblockHeard?.() || {},
    carried: musicblocksInPack(engine?.inv || {}).map((b) => b.classTsid),
    kept,
  });
}

const blockAudio = (classTsid) => MUSICBLOCK_CATALOG[classTsid]?.audio || '';

/**
 * On your own home street, outside (not the house, a Tower floor or a back yard). #782: by the scene
 * shown, not the room asked for: the way into the house names the room before the street is gone, and
 * the street's radio must play on until the house's music takes over without a restart.
 */
function onOwnStreet(engine) {
  const home = engine?.homeContext?.();
  return Boolean(home?.inHome) && engine.streetTsid === HOME_STREET_TSID;
}

/** The radio standing where you are: { mode, state, x?, owner? } or null. */
function radioHere(engine, street = engine?.street) {
  // The birthday party's House Radio, in the party room (lane bdayfun).
  const party = engine?.query?.('partyRadio', engine, street);
  if (party) return party;
  if (street?.tsid === HOME_STREET_TSID || (!street && onOwnStreet(engine))) {
    if (!onOwnStreet(engine)) return null;
    const home = engine.query?.('homeRadio', engine);
    if (home) return { mode: 'own', state: normalizeRadioState(home.state), x: home.x, y: home.y };
    // #782: asked while the street is still being built (the way out of the house): its music, not yet its spot.
    const kept = engine.query?.('homeRadioStreetState', engine);
    return kept?.out ? { mode: 'own', state: normalizeRadioState(kept.state) } : null;
  }
  if (street?.homeRadio) {
    const at = visit && visit.tsid === street.tsid ? visit : null;
    return { mode: 'visit', state: normalizeRadioState(street.homeRadio.state), owner: street.homeRadio.owner, ownerId: String(street.homeRadio.ownerId ?? ''), x: at?.x, y: at?.y };
  }
  // #782: the House Radio, in your own house or in a house you visit; #995 or your own apartment, or one you visit; #1471 or your treehouse.
  const room = street?.tsid || engine?.streetTsid;
  if (room === HOME_INTERIOR_TSID || room === HOME_APARTMENT_TSID || room === HOME_TREEHOUSE_TSID || ['model', 'lot'].includes(homeRoomOfKey(room)?.kind)) return houseHere(engine);
  if (street?.houseRadio) return houseVisitHere(engine, street);
  return null;
}

/** #782: what the radio state of a house reads as (on, pick, blocks) once its fallbacks are applied. */
function houseState(res) {
  return { on: Boolean(res), pick: res?.pick || '', blocks: res?.blocks || [] };
}

/** #782: your own House Radio where you stand (a house floor or the back yard), or null. */
function houseHere(engine) {
  const h = engine?.query?.('homeHouseRadio', engine);
  if (!h || !h.owned || !h.here) return null;
  const res = houseRadioPick({ house: h.state, placed: h.placed, street: h.street, streetOut: h.streetOut });
  return { mode: 'house', house: h.state, placed: h.placed, tower: h.tower === true, apartment: h.apartment === true, treehouse: h.treehouse === true, model: h.model === true, lot: h.lot === true, res, state: houseState(res), piece: h.piece, street: h.street, streetOut: h.streetOut, streetQuiet: !houseRadioPick({ house: { ...h.state, on: true, pick: SAME_AS_STREET }, placed: true, street: h.street, streetOut: h.streetOut }) };
}

/** #782: a visited house's House Radio (the scene carries it, js/house-radio.js visitHouseRadio), or null. */
function houseVisitHere(engine, street) {
  const v = street.houseRadio;
  const res = houseRadioPick({ house: v.house, placed: true, street: v.street, streetOut: v.streetOut });
  const at = visitHouse && visitHouse.tsid === street.tsid ? visitHouse : null;
  return { mode: 'housevisit', house: v.house, res, state: houseState(res), owner: v.owner, ownerId: String(v.ownerId ?? ''), piece: at, street: v.street, streetOut: v.streetOut };
}

/** The home noun for a House Radio standing here (menu tooltips, saved confirmation). */
function housePlace(here) {
  return here?.tower ? 'Tower' : here?.apartment ? 'apartment' : here?.treehouse ? 'treehouse' : here?.model ? 'estate' : here?.lot ? 'Quarter lot' : 'house';
}

/** The button that keeps what you picked, by the home you stand in: "Play in my house" in an apartment read as the house's. */
function playInWords(here) {
  const T = HOUSE_RADIO_TEXT;
  return here?.tower ? T.playInTower : here?.apartment ? T.playInApartment : here?.treehouse ? T.playInTreehouse : here?.model ? T.playInModel : here?.lot ? LOT_RADIO_TEXT.playIn : T.playInHouse;
}

/** #2153: confirmation line in the sheet footer when the selected pick is already saved and playing. */
function savedWords(here, list, house, pick) {
  if (pick === WHERE_PICK) return `Saved · ${WHERE_TEXT.name}`;
  const label = list?.label || '';
  if (house) {
    if (here?.lot) return label ? `Saved · Playing ${label} on this lot` : 'Saved · Playing on this lot';
    const place = housePlace(here);
    return label ? `Saved · Playing ${label} in your ${place}` : `Saved · Playing in your ${place}`;
  }
  return label ? `Saved · Playing ${label} on your street` : 'Saved · Playing on your street';
}

/** The playlist the radio plays here now (null: the street's own music). */
function playlistFor(engine, here) {
  if (!here) return null;
  if (isParty(here)) return partyList(here);
  if (isOwner(here) && preview && preview.until > now()) {
    return radioPlaylist(preview.pick, { config: config(), blocks: ownedBlocks(engine), blockAudio });
  }
  if (!here.state.on || !here.state.pick) return null;
  if (isVisitor(here) && visitOptedOut(engine)) return null;
  if (here.state.pick === WHERE_PICK) return whereFor(engine, here);
  const blocks = isOwner(here) ? ownedBlocks(engine, here.state.blocks) : here.state.blocks || [];
  return radioPlaylist(here.state.pick, { config: config(), blocks, blockAudio });
}

/**
 * I375: a radio on Play where I am. A visitor follows the owner's track (wherePlaylist); everyone else,
 * and a visitor with nothing to follow (owner offline, hidden, quiet, at home), hears the radio's
 * normal music: the Vine Radio the street's own (null), a House Radio Same as my street radio.
 */
function whereFor(engine, here) {
  if (isVisitor(here)) {
    const list = wherePlaylist({ heard: heardWhere.get(String(here.ownerId || '')) || null, owner: here.owner, known: knownTracks(), clientNow: now() });
    if (list) return list;
  }
  if (!isHouse(here)) return null;
  const res = houseRadioPick({ house: { owned: true, on: true, pick: SAME_AS_STREET }, placed: true, street: here.street, streetOut: here.streetOut });
  if (!res || res.pick === WHERE_PICK) return null;
  const blocks = isOwner(here) ? ownedBlocks(engine, res.blocks) : res.blocks || [];
  return radioPlaylist(res.pick, { config: config(), blocks, blockAudio });
}

/**
 * The party radio's playlist: its pick, from the point the room is at (seek: seconds since the pick
 * started on the server's clock), or null while it is stopped (the room is quiet, as before).
 */
function partyList(here) {
  if (!here.state.on || !here.state.pick) return null;
  const list = radioPlaylist(here.state.pick, { config: config() });
  // Its key carries the change's time, so a change (even to the same pick) starts everyone together.
  // I948: of a region's several tracks, the one the room is on by now (js/hall-radio.js sharedPoint).
  return list ? { ...list, key: `party:${list.key}@${Number(here.radio?.at) || 0}`, ...sharedPoint(list.tracks, here.seek) } : null;
}

/** I375: the tracks a visitor may be asked to play (the music data and the musicblocks), built once. */
function knownTracks() {
  if (!whereKnown && config()) whereKnown = knownListenTracks(config(), Object.values(MUSICBLOCK_CATALOG).map((d) => d.audio));
  return whereKnown;
}

/** The radio's own playlist as its label shows it, whether or not this visitor opted out. */
function radioList(engine, here) {
  if (!here) return null;
  if (isParty(here)) return partyList(here);
  if (isOwner(here) && preview && preview.until > now()) return radioPlaylist(preview.pick, { config: config(), blocks: ownedBlocks(engine), blockAudio });
  if (!here.state.on || !here.state.pick) return null;
  if (here.state.pick === WHERE_PICK) return whereFor(engine, here);
  const blocks = isOwner(here) ? ownedBlocks(engine, here.state.blocks) : here.state.blocks || [];
  return radioPlaylist(here.state.pick, { config: config(), blocks, blockAudio });
}

function setState(engine, next, line = '') {
  const out = engine.query?.('homeRadioSet', next, engine);
  if (!out) return null;
  if (line) engine.pushActivity?.(line);
  engine.refreshStreetMusic?.();
  sync(engine, true);
  return out;
}

/* ------------------------------------------------------------------ drawing */

function spawn(engine, here) {
  const { PIXI } = engine;
  const party = isParty(here);
  const art = party ? partyArt(here) : RADIO_ART;
  const spr = new PIXI.Sprite(textureFromUrl(art.url));
  if (party) {
    // The House Radio's art at its world size (js/house-radio.js HOUSE_RADIO_ART), on its measured feet.
    standOnFeet(spr, art.url);
    spr.width = art.w * art.scale;
    spr.height = art.h * art.scale;
    spr.eventMode = 'static';
    spr.cursor = 'pointer';
  } else {
    // The decoration's feet, read from its art (js/sprite-feet.js), as the deco itself stands.
    standOnFeet(spr, RADIO_ART.url);
    spr.scale.set(RADIO_ART.scale);
  }
  spr.x = here.x;
  spr.y = here.y;
  spr.zIndex = here.z ?? 31;
  engine.entityLayer.addChild(spr);
  const fx = new PIXI.Container();
  fx.zIndex = Math.max(45, here.z ?? 0);
  engine.entityLayer.addChild(fx);
  // #1255: what it plays, in a pill over it: a world label, left out of a Snap.
  const label = markWorldLabel(new PIXI.Container());
  const text = makeWorldLabel(PIXI, { text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0x3a2a12, padding: 2 } });
  text.resolution = 3;
  text.anchor.set(0.5);
  const bg = new PIXI.Graphics();
  label.addChild(bg, text);
  label.visible = false;
  fx.addChild(label);
  const owner = here.mode === 'own';
  const target = engine.register({
    classId: RADIO_CLASS,
    featureId: RADIO_FEATURE_ID,
    label: party ? partyWords(here).name : owner ? RADIO_TEXT.name : `${possessive(here.owner)} ${RADIO_TEXT.name}`,
    subtitle: RADIO_TEXT.stopped,
    sprite: spr,
    ...(party ? { chooserIcon: HOUSE_RADIO_ICON } : {}),
    state: { owner, party },
  });
  return { mode: here.mode, sprite: spr, target, fx, label, text, bg, notes: [], x: here.x, y: here.y, shown: '', art };
}

function clear(engine) {
  if (!radio) return;
  if (radio.target) engine.unregister?.(radio.target);
  if (radio.fx && !radio.fx.destroyed) {
    radio.fx.parent?.removeChild(radio.fx);
    radio.fx.destroy({ children: true });
  }
  radio = null;
  engine.setStreetMusicNear?.(1);
}

function drawLabel(words) {
  if (!radio || radio.shown === words) return;
  radio.shown = words;
  radio.label.visible = Boolean(words);
  if (!words) return;
  radio.text.text = words;
  const w = Math.ceil(radio.text.width) + 16;
  radio.bg.clear();
  radio.bg.roundRect(-w / 2, -12, w, 24, 8).fill({ color: 0xfff6dc, alpha: 0.94 }).stroke({ width: 2, color: 0x6a8a3a });
}

function tickNotes(engine, playing) {
  if (!radio || radio.fx.destroyed) return;
  const t = now();
  const art = radio.art || RADIO_ART;
  const still = reducedMotion();
  const top = radio.y - art.h * art.scale;
  radio.label.x = radio.x;
  // Over the Enter hint that sits on the radio's top when you stand by it.
  radio.label.y = top - 62;
  if (playing && t - lastNote > NOTE_EVERY_MS) {
    lastNote = t;
    const glyph = NOTE_GLYPHS[Math.floor(Math.random() * NOTE_GLYPHS.length)];
    const note = new engine.PIXI.Text({ text: glyph, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 22, fontWeight: '700', fill: NOTE_COLOURS[radio.notes.length % NOTE_COLOURS.length], padding: 4 } });
    note.resolution = 2;
    note.anchor.set(0.5);
    note.born = t;
    note.dx = (Math.random() - 0.5) * 50;
    note.x0 = radio.x + 6 + (Math.random() - 0.5) * 20;
    note.y0 = top + 30;
    radio.fx.addChild(note);
    radio.notes.push(note);
  }
  radio.notes = radio.notes.filter((n) => {
    const age = (t - n.born) / NOTE_LIFE_MS;
    if (age >= 1 || n.destroyed) {
      if (!n.destroyed) n.destroy();
      return false;
    }
    // Reduced motion: each note fades in and out where it appears, as the House Radio's.
    n.x = still ? n.x0 : n.x0 + Math.sin(age * Math.PI * 2) * 8 + n.dx * age;
    n.y = still ? n.y0 : n.y0 - 75 * age;
    n.alpha = age < 0.15 ? age / 0.15 : 1 - Math.max(0, age - 0.5) / 0.5;
    return true;
  });
}

/* ------------------------------------------------------------------ the House Radio standing here (#782) */

let announcedHouse = '';

/** The words under the House Radio's name in its menu. */
function houseSubtitle(here, list, index) {
  // I375: the owner's House Radio on Play where I am says so; a visitor's reads "Playing where <owner> is".
  if (here.mode === 'house' && here.house.on && here.house.pick === WHERE_PICK && !(preview && preview.until > now())) return WHERE_TEXT.ownerSub;
  if (list?.where) return list.label;
  if (!list) return here.mode === 'house' && !here.house.on ? HOUSE_RADIO_TEXT.stopped : here.tower ? HOUSE_RADIO_TEXT.towerMusic : here.apartment ? HOUSE_RADIO_TEXT.apartmentMusic : here.treehouse ? HOUSE_RADIO_TEXT.treehouseMusic : here.model ? HOUSE_RADIO_TEXT.modelMusic : here.lot ? LOT_RADIO_TEXT.music : HOUSE_RADIO_TEXT.houseMusic;
  const where = list.tracks.length > 1 ? `, track ${index + 1} of ${list.tracks.length}` : '';
  if (here.mode === 'house' && here.res?.same && !(preview && preview.until > now())) return HOUSE_RADIO_TEXT.playingSame(list.label);
  return HOUSE_RADIO_TEXT.playing(`${list.label}${where}`);
}

function hitBox(PIXI, x, y, w, h) {
  const g = new PIXI.Graphics();
  g.rect(x, y, w, h).fill({ color: 0xffffff, alpha: 0.001 });
  return g;
}

function spawnHouse(engine, here, piece) {
  const { PIXI } = engine;
  const { w, h } = HOUSE_RADIO_ART;
  const box = new PIXI.Container();
  box.addChild(hitBox(PIXI, -w / 2, -h, w, h));
  box._worldHitW = w;
  box._worldHitH = h;
  box.x = Math.round(piece.x);
  box.y = Math.round(piece.y);
  box.zIndex = 13;
  engine.entityLayer.addChild(box);
  const fx = new PIXI.Container();
  fx.zIndex = 45;
  engine.entityLayer.addChild(fx);
  const owner = here.mode === 'house';
  const target = engine.register({
    classId: HOUSE_RADIO_CLASS,
    featureId: RADIO_FEATURE_ID,
    label: owner ? HOUSE_RADIO_TEXT.name : HOUSE_RADIO_TEXT.visitorTitle(possessive(here.owner)),
    subtitle: HOUSE_RADIO_TEXT.stopped,
    sprite: box,
    // The Act/Enter chooser shows the piece's art (the box is an invisible hit box).
    chooserIcon: HOUSE_RADIO_ICON,
    state: { owner, house: true },
  });
  return { mode: here.mode, target, box, fx, notes: [], view: piece.view || piece.box || null, x: piece.x, y: piece.y, playing: false };
}

function clearHouse(engine) {
  if (!houseFx) return;
  if (houseFx.view?.art && !houseFx.view.art.destroyed) houseFx.view.art.skew.x = 0;
  if (houseFx.target) engine.unregister?.(houseFx.target);
  if (houseFx.box && !houseFx.box.destroyed) {
    houseFx.box.parent?.removeChild(houseFx.box);
    houseFx.box.destroy({ children: true });
  }
  if (houseFx.fx && !houseFx.fx.destroyed) {
    houseFx.fx.parent?.removeChild(houseFx.fx);
    houseFx.fx.destroy({ children: true });
  }
  houseFx = null;
}

/** Keeps the House Radio's target, hit box and notes on the piece standing on this floor. */
function syncHouse(engine, here, list, index) {
  const piece = isHouse(here) ? here.piece : null;
  const view = piece ? piece.view || piece.box || null : null;
  // Decoration Mode moves and picks up the piece: no menu over it while it is open.
  const editing = engine.query?.('homeEditMode', engine);
  if (!piece || !view || view.destroyed || editing) {
    clearHouse(engine);
    return;
  }
  if (houseFx && (houseFx.mode !== here.mode || houseFx.view !== view || houseFx.box.destroyed)) clearHouse(engine);
  if (!houseFx) houseFx = spawnHouse(engine, here, piece);
  houseFx.x = piece.x;
  houseFx.y = piece.y;
  houseFx.box.x = Math.round(piece.x);
  houseFx.box.y = Math.round(piece.y);
  houseFx.playing = Boolean(list);
  houseFx.target.subtitle = houseSubtitle(here, list, index);
  // A visitor hears its line once a visit, as the street radio's.
  if (here.mode === 'housevisit' && list) {
    const key = visitHomeKey(engine.streetTsid);
    if (announcedHouse !== key) {
      announcedHouse = key;
      engine.pushActivity?.(list.where ? WHERE_TEXT.visitLine(possessive(here.owner), here.owner) : HOUSE_RADIO_TEXT.visitorLine(possessive(here.owner), list.label));
    }
  }
}

/** The party radio's menu: Stop (Play when stopped), Choose music, Lock or Unlock (the birthday Glitch and administrators), Examine. */
function partyVerbs(engine) {
  const here = radioHere(engine);
  if (!isParty(here)) return [];
  const st = here.state;
  const T = partyWords(here);
  const why = here.may ? '' : T.locked(here.radio?.lockedBy || here.name);
  const verbs = [];
  if (st.on && st.pick) verbs.push({ id: 'radio_stop', label: RADIO_TEXT.stop, enabled: here.may, reason: why, tooltip: T.stopTip, durationMs: 0 });
  else verbs.push({ id: 'radio_play', label: RADIO_TEXT.play, enabled: here.may && Boolean(st.pick), reason: why || (st.pick ? '' : RADIO_TEXT.chooseFirst), tooltip: T.playTip, durationMs: 0 });
  verbs.push({ id: 'radio_choose', label: RADIO_TEXT.choose, enabled: here.may, reason: why, tooltip: T.chooseTip, durationMs: 0 });
  if (here.keeper) verbs.push({ id: 'radio_lock', label: here.radio?.locked ? T.unlock : T.lock, enabled: true, reason: '', tooltip: T.lockTip, durationMs: 0 });
  verbs.push({ id: 'radio_examine', label: RADIO_TEXT.examineVerb, enabled: true, reason: '', tooltip: '', durationMs: 0 });
  return verbs;
}

function runPartyVerb(engine, here, verbId) {
  const T = partyWords(here);
  if (verbId === 'radio_examine') {
    engine.say?.(radio?.target, T.examine, 6000);
    last = 'party:examine';
  } else if (verbId === 'radio_stop') {
    engine.query?.('partyRadioSet', { on: false }, engine);
    last = 'party:stop';
  } else if (verbId === 'radio_play') {
    engine.query?.('partyRadioSet', { on: true }, engine);
    last = 'party:play';
  } else if (verbId === 'radio_lock') {
    engine.query?.('partyRadioLock', !here.radio?.locked, engine);
    last = here.radio?.locked ? 'party:unlock' : 'party:lock';
  } else if (verbId === 'radio_choose') {
    openSheet(engine, 'party');
  }
  sync(engine, true);
  return true;
}

/** Notes drift up from the House Radio while it plays, and its leaves sway (still, for reduced motion). */
function tickHouse(engine) {
  if (!houseFx || houseFx.fx.destroyed) return;
  const t = now();
  const art = houseFx.view?.art && !houseFx.view.art.destroyed ? houseFx.view.art : null;
  const still = reducedMotion();
  if (art) art.skew.x = houseFx.playing && !still ? Math.sin((t / SWAY.periodMs) * Math.PI * 2) * SWAY.skew : 0;
  const top = houseFx.y - HOUSE_RADIO_ART.h;
  if (houseFx.playing && t - lastHouseNote > NOTE_EVERY_MS * (still ? 2 : 1)) {
    lastHouseNote = t;
    const glyph = NOTE_GLYPHS[Math.floor(Math.random() * NOTE_GLYPHS.length)];
    const note = new engine.PIXI.Text({ text: glyph, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 20, fontWeight: '700', fill: NOTE_COLOURS[houseFx.notes.length % NOTE_COLOURS.length], padding: 4 } });
    note.resolution = 2;
    note.anchor.set(0.5);
    note.born = t;
    note.dx = (Math.random() - 0.5) * 40;
    note.x0 = houseFx.x + (Math.random() - 0.5) * 24;
    note.y0 = top + 30;
    houseFx.fx.addChild(note);
    houseFx.notes.push(note);
  }
  houseFx.notes = houseFx.notes.filter((n) => {
    const age = (t - n.born) / NOTE_LIFE_MS;
    if (age >= 1 || n.destroyed) {
      if (!n.destroyed) n.destroy();
      return false;
    }
    // Reduced motion: each note fades in and out where it appears, without rising.
    n.x = still ? n.x0 : n.x0 + Math.sin(age * Math.PI * 2) * 8 + n.dx * age;
    n.y = still ? n.y0 : n.y0 - 70 * age;
    n.alpha = age < 0.15 ? age / 0.15 : 1 - Math.max(0, age - 0.5) / 0.5;
    return true;
  });
}

/* ------------------------------------------------------------------ the 400 ms look */

function sync(engine, force = false) {
  const t = now();
  if (!force && t - lastScan < SCAN_MS) return;
  lastScan = t;
  if (preview && preview.until <= t) {
    preview = null;
    engine.refreshStreetMusic?.();
    renderSheet(engine);
  }
  // A visit ends when you leave that home (its street, house and Tower share the scene's prefix):
  // the radio comes back on your next visit, and its line is given again.
  const tsid = String(engine.streetTsid || '');
  const sameHome = (v) => tsid === v || tsid.startsWith(`${v}_`);
  if (optedOut && !sameHome(optedOut)) optedOut = '';
  if (announced && !sameHome(visitHomeKey(announced))) announced = '';
  const here = radioHere(engine);
  const placed = here && Number.isFinite(here.x) && Number.isFinite(here.y);
  if (radio && (!placed || radio.mode !== here.mode || radio.sprite.destroyed)) clear(engine);
  if (!radio && placed) radio = spawn(engine, here);
  if (radio && placed) {
    radio.x = here.x;
    radio.y = here.y;
    radio.sprite.x = here.x;
    // I948: a decorator moves the Hall Radio nearer or further too.
    if (here.z != null) {
      radio.sprite.y = here.y;
      radio.sprite.zIndex = here.z;
    }
  }
  if (sheet && !sheet.hidden && (sheetMode === 'house' ? here?.mode !== 'house' : sheetMode === 'party' ? !isParty(here) : here?.mode !== 'own')) closeSheet(engine);
  // The owner's medley, saved so a visitor hears the same tunes: it only grows (#998, heard once unlocks).
  if (here?.mode === 'own' && here.state.pick === 'blocks') {
    const blocks = ownedBlocks(engine, here.state.blocks);
    if (blocks.join(',') !== (here.state.blocks || []).join(',')) engine.query?.('homeRadioSet', { ...here.state, blocks }, engine);
  }
  if (here?.mode === 'house' && here.house.pick === 'blocks') {
    const blocks = ownedBlocks(engine, here.house.blocks);
    if (blocks.join(',') !== (here.house.blocks || []).join(',')) engine.query?.('homeHouseRadioSet', { blocks }, engine);
  }
  // The street music is the radio's (or the street's own again).
  const want = playlistFor(engine, here);
  const nowPlaying = engine.streetMusicNow?.();
  const key = want ? `radio:${want.key}` : '';
  if (nowPlaying) {
    if ((key && nowPlaying.theme !== key) || (!key && String(nowPlaying.theme).startsWith('radio:'))) engine.refreshStreetMusic?.();
  } else if (key) {
    engine.refreshStreetMusic?.();
  }
  const list = radioList(engine, here);
  listCache = list;
  const index = nowPlaying && list && nowPlaying.theme === `radio:${list.key}` ? nowPlaying.index : 0;
  if (radio) {
    const mine = radio.mode === 'visit' && visitOptedOut(engine);
    // I375: your own Vine Radio on Play where I am says so (you hear your street's own music here).
    const ownWhere = here?.mode === 'own' && here.state.on && here.state.pick === WHERE_PICK && !(preview && preview.until > now());
    radio.target.subtitle = ownWhere ? WHERE_TEXT.ownerSub : radioSubtitle(list, index, { optedOut: mine });
    if (isParty(here) && here.radio?.locked) radio.target.subtitle = `${radio.target.subtitle} · ${partyWords(here).lockedBy(here.radio.lockedBy || here.name)}`;
    drawLabel(ownWhere ? WHERE_TEXT.name : list ? radioLabel(list, index) : '');
  }
  syncHouse(engine, here, list, index);
  // Louder near it (street only: the house and other streets have no radio).
  let near = 1;
  // The party's radio fills its room: everyone hears it alike.
  if (want && radio && engine.player && !isParty(here)) near = radioNearLevel(engine.player.x - radio.x);
  engine.setStreetMusicNear?.(near);
  publish(engine, { here, list, near });
}

function publish(engine, { here, list, near } = {}) {
  engine.setData?.('radio', radio ? radio.mode : '');
  engine.setData?.('radioPlaying', list ? list.key : '');
  engine.setData?.('radioLabel', radio?.shown || '');
  engine.setData?.('radioNear', String(Math.round((near ?? 1) * 100) / 100));
  engine.setData?.('radioX', radio ? String(Math.round(radio.x)) : '');
  engine.setData?.('radioOptOut', visitOptedOut(engine) ? '1' : '0');
  engine.setData?.('radioSheet', sheet && !sheet.hidden ? sheetTab : '');
  engine.setData?.('radioPick', sheet && !sheet.hidden ? sheetPick || 'street' : '');
  engine.setData?.('radioPreview', preview ? preview.pick : '');
  engine.setData?.('radioHubs', String(knownHubs(engine).length));
  engine.setData?.('radioHeard', String(memory.heard.length));
  engine.setData?.('radioLast', last);
  engine.setData?.('radioState', here ? `${here.state.on ? 'on' : 'off'}:${here.state.pick || 'street'}` : '');
  // #782: the House Radio here ('house' yours, 'housevisit' a visited one, '' none), its saved choice, the sheet's mode.
  engine.setData?.('houseRadio', isHouse(here) ? here.mode : '');
  engine.setData?.('houseRadioState', isHouse(here) ? `${here.house.on ? 'on' : 'off'}:${here.house.pick}` : '');
  engine.setData?.('houseRadioPiece', houseFx ? String(Math.round(houseFx.x)) : '');
  engine.setData?.('houseRadioSway', houseFx?.view?.art && !houseFx.view.art.destroyed ? String(Math.round(houseFx.view.art.skew.x * 1000) / 1000) : '');
  engine.setData?.('radioSheetMode', sheet && !sheet.hidden ? sheetMode : '');
  // I375: the owner's last track sent; a visitor's radio following the owner, or on its own music.
  engine.setData?.('radioWhereSent', whereSender.last);
  const whereHere = here && here.state.pick === WHERE_PICK && isVisitor(here);
  engine.setData?.('radioWhere', !whereHere ? '' : list?.where ? `follow:${list.tracks[0]}` : 'fallback');
}

/* ------------------------------------------------------------------ unlocks */

function knownHubs(engine) {
  return [...new Set([...memory.hubs, ...(engine?.visitedHubs?.() || [])])];
}

function unlocks(engine) {
  return radioUnlocks({ config: config(), hubs: knownHubs(engine), heard: memory.heard, blocks: ownedBlocks(engine) });
}

/* ------------------------------------------------------------------ verbs */

function ownerVerbs(engine) {
  const here = radioHere(engine);
  const st = here?.state || normalizeRadioState();
  const list = listCache;
  const verbs = [];
  if (st.on && st.pick) verbs.push({ id: 'radio_stop', label: RADIO_TEXT.stop, enabled: true, reason: '', tooltip: 'Your street plays its own music again', durationMs: 0 });
  else verbs.push({ id: 'radio_play', label: RADIO_TEXT.play, enabled: Boolean(st.pick), reason: st.pick ? '' : RADIO_TEXT.chooseFirst, tooltip: 'Play your pick on your street', durationMs: 0 });
  verbs.push({ id: 'radio_choose', label: RADIO_TEXT.choose, enabled: true, reason: '', tooltip: 'Pick what your street plays. Your visitors hear it too.', durationMs: 0 });
  const steps = Boolean(st.on && list && list.tracks.length > 1);
  verbs.push({ id: 'radio_next', label: RADIO_TEXT.next, enabled: steps, reason: steps ? '' : st.on && list ? RADIO_TEXT.oneTrack : RADIO_TEXT.stopped, tooltip: '', durationMs: 0 });
  // The House Radio is a cutting of this one: its offer has a row in Choose music, where few looked for it.
  const cutting = cuttingOffer(engine);
  if (cutting) verbs.push({ id: 'radio_cutting', label: HOUSE_RADIO_TEXT.cutting, enabled: cutting.ok, reason: cutting.text, tooltip: HOUSE_RADIO_TEXT.cuttingTip(cutting.price), durationMs: 0 });
  verbs.push({ id: 'radio_examine', label: RADIO_TEXT.examineVerb, enabled: true, reason: '', tooltip: '', durationMs: 0 });
  return verbs;
}

/** What a House Radio costs now and whether you can pay (houseRadioBuyCheck), with how many `waiting`; null with no home to keep one in. */
function cuttingOffer(engine) {
  const info = engine.query?.('homeHouseRadioState', engine) || null;
  if (!info) return null;
  const { owned } = info.state;
  return {
    ...houseRadioBuyCheck({ vineOwned: true, owned, count: info.owned || 0, currants: Number(engine.pc?.currants) || 0 }),
    waiting: houseRadioWaiting({ owned, placed: info.placed, stored: info.stored ?? null }),
  };
}

/** Take a cutting: asked first, since it costs currants; then bought as Choose music's row does. */
function takeCutting(engine) {
  const offer = cuttingOffer(engine);
  if (!offer?.ok) return void (offer?.text && engine.toast?.(offer.text, 2600));
  const buy = () => {
    const out = engine.query?.('homeHouseRadioBuy', engine);
    last = out?.ok ? 'house:cutting' : `house:buy:${out?.reason || 'no'}`;
    if (out?.ok) engine.toast?.(offer.more ? HOUSE_RADIO_TEXT.anotherBoughtLine(offer.price) : HOUSE_RADIO_TEXT.boughtLine(offer.price), 6000);
    publish(engine);
  };
  engine.prompt?.({
    modal: true,
    text: HOUSE_RADIO_TEXT.cuttingAsk(offer.price, offer.waiting),
    choices: [{ label: HOUSE_RADIO_TEXT.cuttingYes, value: true }, { label: HOUSE_RADIO_TEXT.cuttingNo, value: false }],
    onChoice: (v) => { if (v === true) buy(); },
  });
}

function visitorVerbs(engine, { house = false } = {}) {
  const out = visitOptedOut(engine);
  return [
    out
      ? { id: 'radio_optin', label: RADIO_TEXT.hearRadio, enabled: true, reason: '', tooltip: RADIO_TEXT.hearRadioTip, durationMs: 0 }
      : { id: 'radio_optout', label: RADIO_TEXT.streetInstead, enabled: true, reason: '', tooltip: house ? HOUSE_RADIO_TEXT.streetInsteadTip : RADIO_TEXT.streetInsteadTip, durationMs: 0 },
    { id: 'radio_examine', label: RADIO_TEXT.examineVerb, enabled: true, reason: '', tooltip: '', durationMs: 0 },
  ];
}

function runRadioVerb(engine, verbId) {
  const here = radioHere(engine);
  if (!here) return false;
  if (isParty(here)) return runPartyVerb(engine, here, verbId);
  if (isHouse(here)) return runHouseVerb(engine, here, verbId);
  if (verbId === 'radio_examine') {
    engine.say?.(radio?.target, RADIO_TEXT.examine, 6000);
    last = 'examine';
  } else if (here.mode === 'visit') {
    if (verbId === 'radio_optout') {
      // The whole visit (street, house, Tower), as the House Radio's own switch (#782).
      optedOut = visitHomeKey(engine.streetTsid);
      engine.pushActivity?.(RADIO_TEXT.optedOut);
      last = 'optout';
    } else if (verbId === 'radio_optin') {
      optedOut = '';
      engine.pushActivity?.(RADIO_TEXT.optedIn);
      last = 'optin';
    }
    engine.refreshStreetMusic?.();
  } else if (verbId === 'radio_stop') {
    setState(engine, { ...here.state, on: false }, RADIO_TEXT.stoppedLine);
    last = 'stop';
  } else if (verbId === 'radio_play') {
    if (!here.state.pick) return true;
    const list = setState(engine, { ...here.state, on: true });
    if (list) engine.pushActivity?.(RADIO_TEXT.nowPlaying(radioList(engine, radioHere(engine))?.label || ''));
    last = 'play';
  } else if (verbId === 'radio_next') {
    engine.refreshStreetMusic?.({ next: true });
    last = 'next';
  } else if (verbId === 'radio_choose') {
    openSheet(engine);
  } else if (verbId === 'radio_cutting') {
    last = 'house:cutting?';
    takeCutting(engine);
  }
  sync(engine, true);
  return true;
}

/** #782: the House Radio's own menu for its owner: Stop (Play when off), Choose music, Examine. */
function houseOwnerVerbs(engine) {
  const here = radioHere(engine);
  const on = here?.mode === 'house' && here.house.on;
  // #995: in your apartment, the apartment's words.
  const place = housePlace(here);
  return [
    on
      ? { id: 'radio_stop', label: RADIO_TEXT.stop, enabled: true, reason: '', tooltip: `Your ${place} plays its own music again`, durationMs: 0 }
      : { id: 'radio_play', label: RADIO_TEXT.play, enabled: true, reason: '', tooltip: 'Play your House Radio', durationMs: 0 },
    { id: 'radio_choose', label: RADIO_TEXT.choose, enabled: true, reason: '', tooltip: `Pick what your ${place} plays. Your visitors hear it too.`, durationMs: 0 },
    { id: 'radio_examine', label: RADIO_TEXT.examineVerb, enabled: true, reason: '', tooltip: '', durationMs: 0 },
  ];
}

/** #782: keep a House Radio change with the house, say so, and play what it plays now. */
function setHouse(engine, next, line = '') {
  const out = engine.query?.('homeHouseRadioSet', next, engine);
  if (!out) return null;
  if (line) engine.pushActivity?.(line);
  engine.refreshStreetMusic?.();
  sync(engine, true);
  renderSheet(engine);
  return out;
}

function runHouseVerb(engine, here, verbId) {
  if (verbId === 'radio_examine') {
    engine.say?.(houseFx?.target, here.mode === 'house' ? HOUSE_RADIO_TEXT.examine : HOUSE_RADIO_TEXT.visitorExamine, 6000);
    last = 'house:examine';
  } else if (here.mode === 'housevisit') {
    if (verbId === 'radio_optout') {
      optedOut = visitHomeKey(engine.streetTsid);
      engine.pushActivity?.(RADIO_TEXT.optedOut);
      last = 'house:optout';
    } else if (verbId === 'radio_optin') {
      optedOut = '';
      engine.pushActivity?.(RADIO_TEXT.optedIn);
      last = 'house:optin';
    }
    engine.refreshStreetMusic?.();
  } else if (verbId === 'radio_stop') {
    setHouse(engine, { on: false }, here.tower ? HOUSE_RADIO_TEXT.stopLineTower : here.apartment ? HOUSE_RADIO_TEXT.stopLineApartment : here.treehouse ? HOUSE_RADIO_TEXT.stopLineTreehouse : here.model ? HOUSE_RADIO_TEXT.stopLineModel : here.lot ? LOT_RADIO_TEXT.stopLine : HOUSE_RADIO_TEXT.stopLine);
    last = 'house:stop';
  } else if (verbId === 'radio_play') {
    setHouse(engine, { on: true }, HOUSE_RADIO_TEXT.playLine);
    last = 'house:play';
  } else if (verbId === 'radio_choose') {
    openSheet(engine, 'house');
  }
  sync(engine, true);
  return true;
}

/* ------------------------------------------------------------------ Choose music */

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function mountSheet(engine) {
  sheetEngine = engine;
  if (sheet || typeof document === 'undefined' || !document.getElementById) return sheet;
  const root = document.getElementById('game-root');
  if (!root) return null;
  sheet = el('div', { id: RADIO_PANEL_ID, class: 'side-panel vine-radio-panel ui-sheet', role: 'region', 'aria-labelledby': 'vine-radio-title', hidden: true });
  const card = el('div', { class: 'side-card ui-sheet-card' });
  const head = el('div', { class: 'side-head ui-sheet-head' });
  head.append(
    el('img', { class: 'ui-sheet-icon', src: RADIO_ART.url, alt: '', width: 22, height: 28, dataset: { vrIcon: '' } }),
    el('h2', { id: 'vine-radio-title', class: 'ui-sheet-title', tabindex: '-1' }, RADIO_TEXT.choose),
  );
  const close = el('button', { type: 'button', id: 'vine-radio-close', class: 'verb-menu-x ui-sheet-x', 'aria-label': 'Close Choose music (Esc)' }, '×');
  close.addEventListener('click', () => closeSheet(sheetEngine));
  head.append(close);
  const body = el('div', { class: 'ui-sheet-body vr-body' });
  body.append(el('p', { class: 'vr-lead', dataset: { vrLead: '' } }, RADIO_TEXT.sheetLead));
  const nowBox = el('div', { class: 'vr-now', dataset: { vrNow: '' } });
  body.append(nowBox);
  // #782: the House Radio's offer (the Vine Radio's sheet), and the House Radio's own controls.
  body.append(el('div', { class: 'vr-buy', dataset: { vrBuy: '' }, hidden: true }));
  body.append(el('div', { class: 'vr-house', dataset: { vrHouse: '' }, hidden: true }));
  const tabs = el('div', { class: 'ui-sheet-tabs vr-tabs', role: 'tablist', 'aria-label': RADIO_TEXT.choose });
  for (const id of ['regions', 'themes', 'blocks']) {
    tabs.append(el('button', { type: 'button', role: 'tab', class: 'vr-tab', dataset: { tab: id, vrTab: id }, 'aria-selected': id === sheetTab ? 'true' : 'false' }, RADIO_TEXT.tabs[id]));
  }
  bindTabs(tabs, { onSelect: (id) => { sheetTab = id; renderSheet(sheetEngine); } });
  body.append(tabs, el('div', { class: 'vr-list', dataset: { vrList: '' }, role: 'list' }));
  const foot = el('div', { class: 'ui-sheet-foot vr-foot' });
  const play = el('button', { type: 'button', class: 'content-action-btn vr-play', dataset: { vrPlay: '' } }, RADIO_TEXT.playOnStreet);
  play.addEventListener('click', () => applyPick(sheetEngine, sheetPick || preview?.pick || ''));
  const saved = el('span', { class: 'panel-meta vr-saved', dataset: { vrSaved: '' }, role: 'status', hidden: true });
  const style = el('button', { type: 'button', class: 'content-action-btn vr-style', dataset: { vrStyle: '' } }, RADIO_TEXT.useStreetStyle);
  style.addEventListener('click', () => applyPick(sheetEngine, ''));
  foot.append(play, saved, style);
  card.append(head, body, foot);
  sheet.append(card);
  root.append(sheet);
  engine.panelShell?.add?.({ id: RADIO_PANEL_ID, close: () => closeSheet(sheetEngine) });
  // Classic has no panel shell: one 2012 window at a time (as Projects does).
  if (typeof MutationObserver === 'function') {
    const watch = new MutationObserver(() => {
      if (!sheet || sheet.hidden || sheetEngine?.panelShell) return;
      if (SIDE_SHEET_IDS.some((id) => id !== RADIO_PANEL_ID && document.getElementById(id) && !document.getElementById(id).hidden)) closeSheet(sheetEngine);
    });
    for (const id of SIDE_SHEET_IDS) {
      const node = document.getElementById(id);
      if (node && id !== RADIO_PANEL_ID) watch.observe(node, { attributes: true, attributeFilter: ['hidden'] });
    }
  }
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeSheet(sheetEngine);
    }
  });
  return sheet;
}

/** Opens Choose music: the Vine Radio's ('street', on your home street) or the House Radio's ('house', in your house). */
function openSheet(engine, mode = 'street') {
  const here = radioHere(engine);
  const want = mode === 'house' ? 'house' : mode === 'party' ? 'party' : 'own';
  if (!here || here.mode !== want || !mountSheet(engine)) return false;
  sheetMode = mode === 'house' ? 'house' : mode === 'party' ? 'party' : 'street';
  const pick = sheetMode === 'house' ? (here.house.pick === SAME_AS_STREET || here.house.pick === WHERE_PICK ? '' : here.house.pick) : here.state.pick;
  // The party radio plays regions and theme tracks only (the medley is a player's own).
  if (sheetMode === 'party' && sheetTab === 'blocks') sheetTab = 'regions';
  if (sheetMode === 'house') houseChoice = here.house.pick === SAME_AS_STREET ? SAME_AS_STREET : here.house.pick === WHERE_PICK ? WHERE_PICK : 'own';
  sheetPick = pick;
  const asked = param(engine, 'radiotab');
  if (['regions', 'themes', 'blocks'].includes(asked)) sheetTab = asked;
  else if (pick.startsWith('track:')) sheetTab = 'themes';
  else if (pick === 'blocks') sheetTab = 'blocks';
  // Modern: one side sheet at a time (the panel shell closes the others as this one opens).
  sheet.hidden = false;
  renderSheet(engine);
  sheet.querySelector('.ui-sheet-title')?.focus?.({ preventScroll: true });
  last = sheetMode === 'house' ? 'house:sheet' : sheetMode === 'party' ? 'party:sheet' : 'sheet';
  publish(engine);
  return true;
}

function closeSheet(engine) {
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  if (preview) {
    preview = null;
    engine.refreshStreetMusic?.();
  }
  last = 'sheet:closed';
  publish(engine);
}

function applyPick(engine, pick) {
  if (sheetMode === 'house') return applyHousePick(engine, pick);
  if (sheetMode === 'party') return applyPartyPick(engine, pick);
  const here = radioHere(engine);
  if (!here || here.mode !== 'own') return;
  const p = cleanPick(pick);
  if (p && !pickOpen(p, unlocks(engine))) return;
  preview = null;
  const next = p ? { on: true, pick: p, blocks: p === 'blocks' ? ownedBlocks(engine) : [] } : { on: false, pick: '' };
  setState(engine, next);
  const list = radioList(engine, radioHere(engine));
  engine.pushActivity?.(p === WHERE_PICK ? WHERE_TEXT.chosenLine : list ? RADIO_TEXT.nowPlaying(list.label) : RADIO_TEXT.streetStyleLine);
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  sheetPick = p;
  last = `pick:${p || 'street'}`;
  renderSheet(engine);
  publish(engine);
}

/** The party radio plays this pick for the room (birthday-party-feature: the server's word online). */
function applyPartyPick(engine, pick) {
  const here = radioHere(engine);
  if (!isParty(here)) return;
  const p = cleanPick(pick);
  if (!p || p === 'blocks' || p === WHERE_PICK || !pickOpen(p, unlocks(engine))) return;
  const ok = engine.query?.('partyRadioSet', { on: true, pick: p }, engine);
  if (ok) engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  sheetPick = p;
  last = ok ? `party:pick:${p}` : `party:pick-refused:${p}`;
  renderSheet(engine);
  publish(engine);
}

/** #782: the House Radio plays this (an own pick, or SAME_AS_STREET), switched on. */
function applyHousePick(engine, pick) {
  const here = radioHere(engine);
  if (!here || here.mode !== 'house') return;
  const same = pick === SAME_AS_STREET || (houseChoice === SAME_AS_STREET && !pick);
  const p = same ? '' : cleanPick(pick);
  if (!same && (!p || !pickOpen(p, unlocks(engine)))) return;
  // I375: Play where I am, the third choice.
  const where = p === WHERE_PICK;
  preview = null;
  const next = same ? { on: true, pick: SAME_AS_STREET } : { on: true, pick: p, blocks: p === 'blocks' ? ownedBlocks(engine) : [] };
  const out = setHouse(engine, next);
  if (!out) return;
  const list = radioList(engine, radioHere(engine));
  engine.pushActivity?.(same ? HOUSE_RADIO_TEXT.sameLine : where ? WHERE_TEXT.chosenLine : HOUSE_RADIO_TEXT.ownLine(list?.label || ''));
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  houseChoice = same ? SAME_AS_STREET : where ? WHERE_PICK : 'own';
  if (!same && !where) sheetPick = p;
  last = `house:pick:${same ? SAME_AS_STREET : p}`;
  renderSheet(engine);
  publish(engine);
}

function listen(engine, pick) {
  const p = cleanPick(pick);
  if (!p || !pickOpen(p, unlocks(engine))) return;
  if (preview?.pick === p) {
    preview = null;
    last = 'listen:stop';
  } else {
    preview = { pick: p, until: now() + PREVIEW_MS };
    // #2153: stage the auditioned song so the footer CTA ("Play in my apartment" / "Play on my street") appears to save it.
    if (sheetMode !== 'party') sheetPick = p;
    last = `listen:${p}`;
  }
  engine.refreshStreetMusic?.();
  renderSheet(engine);
  sync(engine, true);
}

function row(engine, { pick, name, sub, open = true, title = '' }) {
  const selected = sheetPick === pick;
  const r = el('div', { class: `vr-row${open ? '' : ' vr-locked'}${selected ? ' vr-selected' : ''}`, role: 'listitem', dataset: { vrPick: pick || 'street', vrOpen: open ? '1' : '0' } });
  const b = el('button', { type: 'button', class: 'vr-pick', 'aria-pressed': selected ? 'true' : 'false', disabled: !open, title });
  b.append(el('span', { class: 'vr-name' }, name), el('span', { class: 'vr-sub' }, sub));
  // Austin 2026-12-29: a press on a song plays it and keeps it (Listen is for trying one); before, it only marked it and the
  // button at the foot kept it, so a home's music seemed not to save. The party's radio plays for the room: its button stays.
  b.addEventListener('click', () => {
    if (sheetMode !== 'party') applyPick(engine, pick);
    else {
      sheetPick = pick;
      renderSheet(engine);
      publish(engine);
    }
    // The list was drawn again: the keyboard stays on the song.
    for (const r2 of sheet?.querySelectorAll?.('[data-vr-pick]') || []) if (r2.dataset?.vrPick === (pick || 'street')) r2.firstElementChild?.focus?.({ preventScroll: true });
  });
  if (sheetMode === 'party') b.addEventListener('dblclick', () => applyPick(engine, pick));
  r.append(b);
  // The party radio plays for the room straight away: no Listen (it would play over the room's music).
  if (pick && open && pick !== WHERE_PICK && sheetMode !== 'party') {
    const on = preview?.pick === pick;
    const l = el('button', { type: 'button', class: 'vr-listen', dataset: { vrListen: pick }, 'aria-pressed': on ? 'true' : 'false' }, on ? RADIO_TEXT.listening : RADIO_TEXT.listen);
    l.addEventListener('click', () => listen(engine, pick));
    r.append(l);
  }
  return r;
}

function heading(words) {
  return el('h3', { class: 'vr-heading' }, words);
}

/** A currant coin (the top bar's own, js/stat-icons.js) and an amount. */
function currantsEl(n, cls = '') {
  const span = el('span', { class: `vr-currants ${cls}`.trim() });
  span.append(el('img', { src: statIconUrl('currants'), alt: '', width: 14, height: 14, class: 'vr-coin' }), document.createTextNode(Number(n || 0).toLocaleString('en-US')));
  return span;
}

/**
 * #782: the House Radio's row in the Vine Radio's sheet: the offer of the first. #995: then Another
 * House Radio, for as long as the player likes (no cap), in this row and in the House Radio's own
 * sheet too; while some wait in furniture storage the row says so and offers Go home and decorate.
 */
function renderBuy(engine) {
  const box = sheet.querySelector('[data-vr-buy]');
  if (!box) return;
  const info = engine.query?.('homeHouseRadioState', engine) || null;
  const state = info ? houseRadioRowState({ owned: info.state.owned }) : '';
  const waiting = info ? houseRadioWaiting({ owned: info.state.owned, placed: info.placed, stored: info.stored ?? null }) : 0;
  // The House Radio's own sheet shows the row only to an owner (Another House Radio).
  const show = info && sheetMode !== 'party' && (sheetMode === 'street' || state === 'another');
  box.hidden = !show;
  box.textContent = '';
  if (!show) return;
  box.dataset.state = state;
  const purse = Number(engine.pc?.currants) || 0;
  const icon = el('img', { class: 'vr-buy-icon', src: HOUSE_RADIO_ICON, alt: '', width: 31, height: 48 });
  const text = el('div', { class: 'vr-buy-text' });
  const title = el('div', { class: 'vr-buy-title' });
  const another = state === 'another';
  const check = houseRadioBuyCheck({ vineOwned: true, owned: another, count: info.owned || 0, currants: purse });
  title.append(el('span', { class: 'vr-buy-new' }, HOUSE_RADIO_TEXT.rowNew));
  title.append(el('strong', {}, another ? HOUSE_RADIO_TEXT.anotherTitle : HOUSE_RADIO_TEXT.name));
  title.append(currantsEl(check.price, 'vr-buy-price'));
  const lead = !another ? HOUSE_RADIO_TEXT.rowLead : waiting ? HOUSE_RADIO_TEXT.waiting(waiting) : HOUSE_RADIO_TEXT.anotherLead;
  text.append(title, el('span', { class: 'vr-buy-lead' }, lead));
  const act = el('div', { class: 'vr-buy-act' });
  const buy = el('button', { type: 'button', class: 'content-action-btn vr-buy-go', dataset: { vrBuyGo: '' }, disabled: !check.ok, title: check.ok ? '' : check.text }, HOUSE_RADIO_TEXT.buy);
  buy.addEventListener('click', () => {
    const out = engine.query?.('homeHouseRadioBuy', engine);
    last = out?.ok ? (another ? 'house:bought-another' : 'house:bought') : `house:buy:${out?.reason || 'no'}`;
    renderSheet(engine);
    publish(engine);
  });
  const have = el('span', { class: 'vr-buy-have' });
  have.append(document.createTextNode(check.ok ? `${HOUSE_RADIO_TEXT.youHave} ` : `${check.text}. ${HOUSE_RADIO_TEXT.youHave} `), currantsEl(purse));
  act.append(buy, have);
  if (waiting) {
    const go = el('button', { type: 'button', class: 'content-action-btn vr-buy-go', dataset: { vrBuyDecorate: '' } }, HOUSE_RADIO_TEXT.goDecorate);
    go.addEventListener('click', () => {
      closeSheet(engine);
      last = 'house:decorate';
      Promise.resolve(engine.query?.('homeHouseRadioDecorate', engine)).then(() => publish(engine));
    });
    act.append(go);
  }
  box.append(icon, text, act);
}

/** #782: the House Radio's sheet: where it plays, its switch, and Same as my street radio or Its own music. */
function renderHouse(engine, here) {
  const box = sheet.querySelector('[data-vr-house]');
  if (!box) return;
  box.hidden = sheetMode !== 'house';
  box.textContent = '';
  if (sheetMode !== 'house' || here?.mode !== 'house') return;
  const chips = el('div', { class: 'vr-chips', dataset: { vrChips: '' } });
  // #995 / #1923 / #2153: in your Tower, apartment, treehouse, estate, or extra Quarter lot, where it plays there.
  (here.tower ? HOUSE_RADIO_TEXT.chipsTower : here.apartment ? HOUSE_RADIO_TEXT.chipsApartment : here.treehouse ? HOUSE_RADIO_TEXT.chipsTreehouse : here.model ? HOUSE_RADIO_TEXT.chipsModel : here.lot ? LOT_RADIO_TEXT.chips : HOUSE_RADIO_TEXT.chips).forEach((words, i) => chips.append(el('span', { class: `vr-chip${i === 2 ? ' vr-chip-no' : ''}` }, words)));
  const list = radioList(engine, here);
  const on = here.house.on;
  const sw = el('div', { class: 'vr-switch-row' });
  const label = el('div', { class: 'vr-switch-text' });
  label.append(el('strong', { id: 'vr-house-on-label' }, HOUSE_RADIO_TEXT.on), el('span', {}, on ? HOUSE_RADIO_TEXT.onSub(here.house.pick === WHERE_PICK ? WHERE_TEXT.name : list?.label || '') : here.tower ? HOUSE_RADIO_TEXT.offSubTower : here.apartment ? HOUSE_RADIO_TEXT.offSubApartment : here.treehouse ? HOUSE_RADIO_TEXT.offSubTreehouse : here.model ? HOUSE_RADIO_TEXT.offSubModel : here.lot ? LOT_RADIO_TEXT.offSub : HOUSE_RADIO_TEXT.offSub));
  const toggle = el('button', { type: 'button', role: 'switch', class: 'vr-switch', 'aria-checked': on ? 'true' : 'false', 'aria-labelledby': 'vr-house-on-label', dataset: { vrHouseOn: '' } });
  toggle.append(el('span', { class: 'vr-switch-knob', 'aria-hidden': 'true' }));
  toggle.addEventListener('click', () => {
    const next = !radioHere(engine)?.house?.on;
    setHouse(engine, { on: next }, next ? HOUSE_RADIO_TEXT.playLine : here.tower ? HOUSE_RADIO_TEXT.stopLineTower : here.apartment ? HOUSE_RADIO_TEXT.stopLineApartment : here.treehouse ? HOUSE_RADIO_TEXT.stopLineTreehouse : here.model ? HOUSE_RADIO_TEXT.stopLineModel : here.lot ? LOT_RADIO_TEXT.stopLine : HOUSE_RADIO_TEXT.stopLine);
    last = next ? 'house:on' : 'house:off';
    publish(engine);
  });
  sw.append(label, toggle);
  const choice = el('div', { class: 'vr-choice', role: 'radiogroup', 'aria-label': HOUSE_RADIO_TEXT.name, dataset: { vrChoice: '' } });
  const streetPick = houseRadioPick({ house: { owned: true, on: true, pick: SAME_AS_STREET }, placed: true, street: engine.query?.('homeHouseRadio', engine)?.street, streetOut: engine.query?.('homeHouseRadio', engine)?.streetOut });
  const streetList = streetPick ? radioPlaylist(streetPick.pick, { config: config(), blocks: ownedBlocks(engine), blockAudio }) : null;
  const opt = (mode, name, sub) => {
    const pressed = houseChoice === mode;
    const b = el('button', { type: 'button', role: 'radio', class: `vr-choice-row${pressed ? ' vr-selected' : ''}`, 'aria-checked': pressed ? 'true' : 'false', dataset: { vrChoiceMode: mode } });
    b.append(el('span', { class: 'vr-choice-dot', 'aria-hidden': 'true' }), el('span', { class: 'vr-name' }, name), el('span', { class: 'vr-sub' }, sub));
    b.addEventListener('click', () => {
      if (mode === SAME_AS_STREET || mode === WHERE_PICK) applyHousePick(engine, mode);
      else {
        houseChoice = 'own';
        renderSheet(engine);
        publish(engine);
      }
    });
    return b;
  };
  const sameLabel = streetPick?.pick === WHERE_PICK ? WHERE_TEXT.name : streetList?.label || '';
  choice.append(opt(SAME_AS_STREET, HOUSE_RADIO_TEXT.same, HOUSE_RADIO_TEXT.sameSub(sameLabel)), opt('own', HOUSE_RADIO_TEXT.own, HOUSE_RADIO_TEXT.ownSub), opt(WHERE_PICK, WHERE_TEXT.name, WHERE_TEXT.line));
  box.append(chips, sw, choice);
}

function renderSheet(engine) {
  if (!sheet || sheet.hidden) return;
  const here = radioHere(engine);
  const house = sheetMode === 'house';
  const party = sheetMode === 'party';
  const u = unlocks(engine);
  const title = sheet.querySelector('.ui-sheet-title');
  const named = party ? partyWords(here).name : house ? HOUSE_RADIO_TEXT.name : RADIO_TEXT.choose;
  if (title) title.textContent = named;
  const icon = sheet.querySelector('[data-vr-icon]');
  if (icon) icon.src = house || party ? HOUSE_RADIO_ICON : RADIO_ART.url;
  sheet.querySelector('#vine-radio-close')?.setAttribute('aria-label', `Close ${named} (Esc)`);
  sheet.querySelector('[data-vr-lead]').textContent = party
    ? here?.may === false ? partyWords(here).lockedLead(here.radio?.lockedBy || here.name || 'The host') : partyWords(here).lead
    : house ? (here?.tower ? HOUSE_RADIO_TEXT.sheetLeadTower : here?.apartment ? HOUSE_RADIO_TEXT.sheetLeadApartment : here?.treehouse ? HOUSE_RADIO_TEXT.sheetLeadTreehouse : here?.model ? HOUSE_RADIO_TEXT.sheetLeadModel : here?.lot ? LOT_RADIO_TEXT.sheetLead : HOUSE_RADIO_TEXT.sheetLead) : RADIO_TEXT.sheetLead;
  sheet.dataset.mode = sheetMode;
  const nowBox = sheet.querySelector('[data-vr-now]');
  const list = radioList(engine, here);
  const playing = engine.streetMusicNow?.();
  const index = list && playing?.theme === `radio:${list.key}` ? playing.index : 0;
  nowBox.textContent = '';
  nowBox.hidden = house;
  if (!house && here?.state.pick === WHERE_PICK && here.state.on && !preview) {
    // I375: the one plain line for the owner.
    nowBox.append(el('strong', {}, WHERE_TEXT.name), el('span', { dataset: { vrWhereLine: '' } }, WHERE_TEXT.line));
    const stop = el('button', { type: 'button', class: 'vr-stop', dataset: { vrStop: '' } }, RADIO_TEXT.stop);
    stop.addEventListener('click', () => runRadioVerb(engine, 'radio_stop'));
    nowBox.append(stop);
  } else if (!house && list) {
    nowBox.append(el('strong', {}, list.label), el('span', {}, list.tracks.length > 1 ? `Track ${index + 1} of ${list.tracks.length} · ${list.gapSec ? 'each tune once, then the next' : 'each track once, then the next'}` : 'one track, on repeat'));
    if (!preview && (!party || here?.may)) {
      const stop = el('button', { type: 'button', class: 'vr-stop', dataset: { vrStop: '' } }, RADIO_TEXT.stop);
      stop.addEventListener('click', () => runRadioVerb(engine, 'radio_stop'));
      nowBox.append(stop);
    }
  } else if (party) {
    nowBox.append(el('strong', {}, here?.words?.name || HOUSE_RADIO_TEXT.name), el('span', {}, RADIO_TEXT.stopped));
  } else if (!house) {
    nowBox.append(el('strong', {}, RADIO_TEXT.streetStyle), el('span', {}, RADIO_TEXT.streetStyleSub));
  }
  renderBuy(engine);
  renderHouse(engine, here);
  // The House Radio lists the Vine Radio's music only for Its own music.
  const showLists = !house || houseChoice === 'own';
  const tabsEl = sheet.querySelector('[role="tablist"]');
  const box = sheet.querySelector('[data-vr-list]');
  tabsEl.hidden = !showLists;
  box.hidden = !showLists;
  const openRegions = u.regions.filter((r) => r.open);
  const openTracks = u.tracks.filter((t) => t.open);
  const counts = { regions: `${openRegions.length}/${u.regions.length}`, themes: `${openTracks.length}/${u.tracks.length}`, blocks: `${u.blocks.length}/${Object.keys(MUSICBLOCK_CATALOG).length}` };
  for (const tab of sheet.querySelectorAll('[role="tab"]')) {
    // The party radio has no medley (a player's musicblocks are their own).
    const off = party && tab.dataset.tab === 'blocks';
    tab.hidden = off;
    tab.style.display = off ? 'none' : '';
    tab.textContent = '';
    tab.append(document.createTextNode(RADIO_TEXT.tabs[tab.dataset.tab]), el('span', { class: 'vr-count' }, counts[tab.dataset.tab]));
  }
  selectTab(tabsEl, sheetTab);
  box.textContent = '';
  if (showLists) {
    if (!house && !party) box.append(row(engine, { pick: '', name: RADIO_TEXT.streetStyle, sub: 'Your street style, the default' }), row(engine, { pick: WHERE_PICK, name: WHERE_TEXT.name, sub: WHERE_TEXT.line }));
    if (sheetTab === 'regions') {
      box.append(heading(RADIO_TEXT.heard));
      for (const r of openRegions) box.append(row(engine, { pick: `region:${r.hubId}`, name: r.name, sub: `${r.tracks} ${r.tracks === 1 ? 'track' : 'tracks'}` }));
      const locked = u.regions.filter((r) => !r.open);
      if (locked.length) {
        box.append(heading(RADIO_TEXT.notHeard));
        for (const r of locked) box.append(row(engine, { pick: `region:${r.hubId}`, name: r.name, sub: `Visit ${r.name} to hear it`, open: false }));
      }
    } else if (sheetTab === 'themes') {
      const heard = u.tracks.filter((t) => t.open && !t.withRadio);
      const withRadio = u.tracks.filter((t) => t.withRadio);
      const locked = u.tracks.filter((t) => !t.open);
      if (heard.length) {
        box.append(heading(RADIO_TEXT.heard));
        for (const t of heard) box.append(row(engine, { pick: `track:${t.id}`, name: t.title, sub: t.where }));
      }
      box.append(heading(RADIO_TEXT.comesWith));
      for (const t of withRadio) box.append(row(engine, { pick: `track:${t.id}`, name: t.title, sub: 'Theme track' }));
      if (locked.length) {
        box.append(heading(RADIO_TEXT.notHeard));
        for (const t of locked) box.append(row(engine, { pick: `track:${t.id}`, name: t.title, sub: t.where, open: false }));
      }
    } else {
      const n = u.blocks.length;
      box.append(row(engine, { pick: 'blocks', name: RADIO_TEXT.medley, sub: n ? `A medley of the ${n} ${n === 1 ? 'tune' : 'tunes'} you have heard, each once` : RADIO_TEXT.noBlocks, open: n > 0 }));
      const grid = el('div', { class: 'vr-blocks', dataset: { vrBlocks: '' } });
      const owned = new Set(u.blocks);
      for (const def of Object.values(MUSICBLOCK_CATALOG)) {
        const has = owned.has(def.classTsid);
        const tile = el('span', { class: `vr-block${has ? '' : ' vr-locked'}`, title: has ? def.label : `${def.label}: not heard yet`, dataset: { vrBlock: def.classTsid } });
        tile.append(el('img', { src: def.icon, alt: '', width: 36, height: 36 }), el('span', {}, String(def.label || '').replace(/^Musicblock /, '')));
        grid.append(tile);
      }
      box.append(grid);
    }
  }
  const playBtn = sheet.querySelector('[data-vr-play]');
  const can = sheetPick && pickOpen(sheetPick, u);
  playBtn.textContent = party ? partyWords(here).playHere : house ? playInWords(here) : RADIO_TEXT.playOnStreet;
  playBtn.disabled = !can || (party && here?.may === false);
  // It is kept and playing already: nothing left for the button. It stays for a radio that was stopped.
  const playsIt = !party && Boolean(here?.state.on) && !preview && Boolean(sheetPick) && (house ? here.house.pick : here.state.pick) === sheetPick;
  playBtn.hidden = playsIt || (house ? houseChoice !== 'own' || !sheetPick : !sheetPick);
  const savedEl = sheet.querySelector('[data-vr-saved]');
  if (savedEl) {
    const showSaved = playsIt && (!house || houseChoice === 'own');
    savedEl.hidden = !showSaved;
    savedEl.textContent = showSaved ? savedWords(here, list, house, sheetPick) : '';
  }
  const styleBtn = sheet.querySelector('[data-vr-style]');
  styleBtn.hidden = house || party;
  styleBtn.disabled = !here?.state.pick;
}


/* ------------------------------------------------------------------ Play where I am (I375) */

/**
 * The realtime socket, wired once: listen_now keeps what each owner plays (or forgets it: offline,
 * hidden, quiet, at home), and a new socket makes the owner's sender send again. Multiplayer only.
 */
function wireWhere(engine) {
  if (engine?.mode !== 'multiplayer') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  if (whereClient !== client) {
    whereClient = client;
    client.on('hello', () => whereSender.reset());
    client.on('msg:listen_now', (msg) => {
      const owner = String(Number(msg?.owner) || '');
      if (!owner) return;
      const rec = readListenNow(msg, now());
      if (rec) heardWhere.set(owner, rec);
      else heardWhere.delete(owner);
      // The street music follows at once (a short crossfade: game.js startStreetTrack).
      sync(engine, true);
    });
  }
  return client;
}

/**
 * The owner's side, each WHERE_LOOK_MS: while any radio of theirs is on Play where I am and they are
 * away from home, the track they hear and how far in; '' otherwise. Only track and pos are sent.
 */
function tickWhere(engine, t = now()) {
  const client = wireWhere(engine);
  if (!client) return;
  if (t - whereLook < WHERE_LOOK_MS) return;
  whereLook = t;
  const music = engine.streetMusicNow?.();
  const track = ownerListenTrack({ where: engine.query?.('homeRadioWhereOn', engine) === true, atHome: Boolean(engine.homeContext?.()?.inHome), now: music });
  const out = whereSender.update(track, music?.time != null ? music.time * 1000 : null, t);
  if (out && client.send('listen_set', out) === false) whereSender.reset();
}

/** A visitor arriving where a radio is on Play where I am asks again (the join's answer may have come first). */
function askWhere(engine) {
  const here = radioHere(engine);
  if (!whereClient || !here || !isVisitor(here) || here.state.pick !== WHERE_PICK || !(Number(here.ownerId) > 0)) return;
  whereClient.send('listen_ask', { owner: Number(here.ownerId) });
}

/* ------------------------------------------------------------------ the Cultivate nudge */

/**
 * Austin 2026-12-06: after Tunes for Crabs, the first time on your home street with the radio not
 * out, homes-feature pulses its Cultivate button once and shows RADIO_NUDGE_TEXT by it (Modern and
 * Classic share the button). Cleared by Cultivate opening, the radio going out or leaving the street.
 */
function tickNudge(engine, at = now()) {
  if (nudge === 'done' && !nudgeShowing) return;
  const owned = demoOwned || radioOwned(engine?.questState);
  const here = onOwnStreet(engine);
  if (!here) nudgeSince = 0;
  else if (!nudgeSince) nudgeSince = at;
  // Arrived a moment ago, or notices still up: not yet (they sit over the button); once up, it stays.
  const waited = at - nudgeSince;
  const onStreet = here && (nudgeShowing || (waited >= NUDGE_AFTER_MS && (waited >= NUDGE_WAIT_MAX_MS || !noticesUp())));
  const step = radioNudgeStep(nudge, {
    owned,
    onStreet,
    out: owned && engine.query?.('homeRadioStreetState', engine)?.out === true,
    cultivating: engine.query?.('homeCultivating', engine) === true,
    showing: nudgeShowing,
  });
  if (step.saved !== nudge) {
    nudge = step.saved;
    engine.save?.();
  }
  if (step.show !== nudgeShowing) {
    nudgeShowing = step.show;
    engine.query?.('homeCultivateNudge', step.show ? RADIO_NUDGE_TEXT : '', engine);
  }
  engine.setData?.('radioNudge', nudgeShowing ? 'shown' : nudge);
}

/* ------------------------------------------------------------------ QA demos */

function demo(engine) {
  const mode = demoStep;
  if (!mode || !engine.started) return;
  if (mode === 'visit') {
    demoStep = '';
    visitDemo(engine);
    return;
  }
  if (mode.startsWith('housevisit')) {
    demoStep = '';
    houseVisitDemo(engine, mode.slice('housevisit'.length).replace(/^:/, ''));
    return;
  }
  if (!onOwnStreet(engine)) return;
  const home = engine.query?.('homeRadio', engine);
  if (!home) {
    if (engine.query?.('homeRadioPutOut', engine)?.ok !== true) return;
    last = 'demo:out';
  }
  // #998: &radioheard=<musicblock,...> marks those blocks heard (as a play would), so the medley has them.
  const heardAt = engine.musicblockHeard?.();
  for (const b of param(engine, 'radioheard').split(',')) if (heardAt && MUSICBLOCK_CATALOG[b] && heardAt[b] == null) heardAt[b] = Date.now();
  const pick = mode.startsWith('play:') ? cleanPick(mode.slice(5)) : '';
  if (pick) {
    if (pick.startsWith('region:')) memory.hubs = [...new Set([...memory.hubs, pick.slice(7)])];
    setState(engine, { on: true, pick, blocks: pick === 'blocks' ? ownedBlocks(engine) : [] });
  }
  demoStep = '';
  if (param(engine, 'radiodemo') === 'sheet' || param(engine, 'radiosheet') === '1') setTimeout(() => openSheet(engine), 500);
}

/** &radiodemo=visit: another player's home street from a made-up save, its radio playing Alakol. */
function visitDemo(engine) {
  const owner = { id: 4242, name: 'Pip' };
  const view = {
    owner,
    home: { style: 'meadow' },
    homes: { cult: { radioOut: true, radioRx: 520, radio: { on: true, pick: 'region:76' } }, streetStyle: 'meadow' },
  };
  const built = visitorHomeScene(engine, view, 'street', { returnLabel: engine.street?.label || '' });
  const tsid = visitSceneTsid(owner.id, 'street');
  engine.enterScene({
    tsid,
    label: homeStreetName(owner.name),
    hubName: 'Homes',
    width: built.width,
    height: built.height,
    background: built.background,
    platforms: built.platforms,
    walls: [],
    spawn: { x: built.spawnX, y: built.groundY },
    returnTo: { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) },
    musicFile: 'HOME_STREET_GRODDLE_WHISTLE',
    homeRadio: { owner: owner.name, ownerId: String(owner.id), state: normalizeRadioState(view.homes.cult.radio) },
  });
  const spots = built.populate(engine);
  radioFeature.homeRadioVisit({ owner: owner.id, name: owner.name, room: 'street', radio: spots?.radio || null }, engine);
  last = 'demo:visit';
}

/**
 * #782 QA: &radiodemo=housevisit[:<pick>] is a visitor's view of another player's house (from a
 * made-up save, as the site sends it to a visitor let in): its House Radio stands in the room, set
 * to the same as the street (or `pick`), and the owner's Vine Radio plays Alakol.
 */
function houseVisitDemo(engine, pick = '') {
  const owner = { id: 4242, name: 'Pip' };
  const view = {
    owner,
    inside: true,
    home: { style: 'meadow' },
    homes: {
      cult: { radioOut: true, radioRx: 520, radio: { on: true, pick: 'region:76' } },
      streetStyle: 'meadow',
      decor: {
        starterKit: true,
        storage: {},
        placed: [{ id: 1, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x: 520, y: 590, plat: 'chair', facingRight: true, z: 1 }],
        nextId: 2,
        houseRadio: { owned: true, on: true, pick: cleanPick(pick) || 'street' },
      },
    },
  };
  const built = visitorHomeScene(engine, view, 'interior', { returnLabel: engine.street?.label || '' });
  const tsid = visitSceneTsid(owner.id, 'interior', 0);
  engine.enterScene({
    tsid,
    label: houseName(owner.name),
    hubName: 'Homes',
    width: built.width,
    height: built.height,
    background: built.background,
    platforms: built.platforms,
    walls: [],
    spawn: { x: built.spawnX, y: built.groundY },
    returnTo: { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) },
    musicFile: 'HOME_STREET_GRODDLE_WHISTLE',
    houseRadio: visitHouseRadio(visitorHomeState(view), { owner: owner.name, ownerId: owner.id }),
  });
  const spots = built.populate(engine);
  const piece = (spots?.pieces || []).find((p) => p.item?.classTsid === HOUSE_RADIO_CLASS) || null;
  radioFeature.homeRadioVisit({ owner: owner.id, name: owner.name, room: 'interior', radio: null, housePiece: piece ? { box: piece.box, x: piece.box.x + (Number(spots?.roomX) || 0), y: piece.box.y } : null }, engine);
  last = 'demo:housevisit';
}

/* ------------------------------------------------------------------ feature */

export const radioFeature = {
  id: RADIO_FEATURE_ID,

  init(engine) {
    const mode = param(engine, 'radiodemo');
    demoOwned = Boolean(mode);
    demoStep = mode && mode !== 'owned' ? mode : '';
  },

  onStreetClear(engine) {
    clear(engine);
    clearHouse(engine);
    visitHouse = null;
    preview = null;
    if (sheet && !sheet.hidden) closeSheet(engine);
  },

  onTick(dtMs, t, engine) {
    if (!engine.started || !engine.player) return;
    demo(engine);
    tickWhere(engine);
    sync(engine);
    tickNotes(engine, Boolean(radio?.shown));
    tickHouse(engine);
    tickNudge(engine);
  },

  /** game.js setAmbientForStreet: the radio's playlist on its home street, else null. */
  streetMusicOverride(street, engine) {
    const list = playlistFor(engine, radioHere(engine, street));
    // I375: `seek` starts a followed track where its owner is in it.
    return list ? { key: list.key, tracks: list.tracks, loop: list.loop, gapSec: list.gapSec, start: list.start || 0, ...(list.seek ? { seek: list.seek } : {}) } : null;
  },

  /** game.js noteMusicHeard: a downloads-page track the game played; one the radio needs hearing for counts. */
  musicHeard(url, engine) {
    const id = heardTrackId(config(), url);
    if (!id || memory.heard.includes(id)) return null;
    const track = radioUnlocks({ config: config() }).tracks.find((r) => r.id === id);
    if (!track?.played) return null;
    memory.heard = [...memory.heard, id];
    engine?.save?.();
    return null;
  },

  /** hubs_visited:<hub> (js/exploration.js): a region visited opens its music. */
  onEvent(counter, amount, engine) {
    const m = /^hubs_visited:(\d+)$/.exec(String(counter || ''));
    if (!m || memory.hubs.includes(m[1])) return;
    memory.hubs = [...memory.hubs, m[1]];
  },

  /** neighbours-mp-feature: a visited home street was set up (its radio's spot, or null). */
  homeRadioVisit(info, engine) {
    const tsid = engine.streetTsid;
    if (optedOut && optedOut !== visitHomeKey(tsid)) optedOut = '';
    visit = info?.radio ? { tsid, owner: info.owner, name: info.name, x: Math.round(info.radio.x), y: Math.round(info.radio.y) } : null;
    // #782: the House Radio standing on this floor of a visited house (its furniture box).
    visitHouse = info?.housePiece?.box ? { tsid, box: info.housePiece.box, x: Math.round(info.housePiece.x), y: Math.round(info.housePiece.y) } : null;
    clear(engine);
    clearHouse(engine);
    sync(engine, true);
    askWhere(engine);
    const list = visit ? radioList(engine, radioHere(engine)) : null;
    if (list && !info.quiet && announced !== tsid) {
      announced = tsid;
      engine.pushActivity?.(list.where ? WHERE_TEXT.visitLine(possessive(info.name), info.name) : `${possessive(info.name)} radio is playing ${list.label}.`);
    }
    return null;
  },

  /** homes-feature: put out or away, look again now. */
  vineRadioSync(engine) {
    sync(engine, true);
    engine.refreshStreetMusic?.();
    // The party radio changes under an open sheet (another guest's pick): it shows what plays now.
    if (sheet && !sheet.hidden) renderSheet(engine);
    return true;
  },

  /** I948: the shared radio's sprite here, for the Hall Room's Decorate (features/hall-radio-feature.js), or null. */
  partyRadioView() {
    return radio?.mode === 'party' && !radio.sprite.destroyed ? radio.sprite : null;
  },

  /** homes-feature ownsRadio: QA's &radiodemo owns it without the quest. */
  vineRadioOwned(engine) {
    return demoOwned || radioOwned(engine?.questState) ? true : null;
  },

  verbsFor(target, engine) {
    if (houseFx && houseFx.target === target) return houseFx.mode === 'house' ? houseOwnerVerbs(engine) : visitorVerbs(engine, { house: true });
    if (!radio || radio.target !== target) return null;
    return radio.mode === 'party' ? partyVerbs(engine) : radio.mode === 'own' ? ownerVerbs(engine) : visitorVerbs(engine);
  },

  runVerb(target, verbId, engine) {
    if (houseFx && houseFx.target === target) return runRadioVerb(engine, verbId);
    if (!radio || radio.target !== target) return false;
    return runRadioVerb(engine, verbId);
  },

  save() {
    return { hubs: [...memory.hubs], heard: [...memory.heard], ...(nudge ? { nudge } : {}) };
  },

  restore(slice) {
    const s = slice && typeof slice === 'object' ? slice : {};
    nudge = s.nudge === 'done' ? 'done' : '';
    nudgeShowing = false;
    nudgeSince = 0;
    memory = {
      hubs: [...new Set((Array.isArray(s.hubs) ? s.hubs : []).map(String).filter((h) => /^\d+$/.test(h)))],
      heard: [...new Set((Array.isArray(s.heard) ? s.heard : []).map(String).filter((h) => /^[A-Za-z0-9_.-]+$/.test(h)))],
    };
  },

  /** QA / tests. */
  _state: () => ({ memory, nudge, nudgeShowing, radio: radio ? { mode: radio.mode, x: radio.x, y: radio.y, label: radio.shown } : null, visit, optedOut, preview, last, sheetTab, sheetPick }),
  _openSheet: (engine) => openSheet(engine),
  _applyPick: (engine, pick) => applyPick(engine, pick),
  _verb: (engine, id) => runRadioVerb(engine, id),
  _sync: (engine) => sync(engine, true),
  _tickNudge: (engine, at) => tickNudge(engine, at),
  /** I375 tests: a listen_now as the server sends it, the owner's look, and what is held. */
  _listenNow: (engine, msg, at = now()) => {
    const owner = String(Number(msg?.owner) || '');
    const rec = readListenNow(msg, at);
    if (rec) heardWhere.set(owner, rec);
    else heardWhere.delete(owner);
    sync(engine, true);
  },
  _whereLook: (engine, at = now()) => {
    whereLook = 0;
    tickWhere(engine, at);
  },
  _whereHeard: () => Object.fromEntries(heardWhere),
  _whereReset: () => {
    heardWhere.clear();
    whereSender.reset();
    whereClient = null;
    whereLook = 0;
  },
  _playlistFor: (engine, street) => playlistFor(engine, radioHere(engine, street)),
};
