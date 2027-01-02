/**
 * What else is on a real player's home street and in their house in
 * multiplayer (lane HOMES3, registers G328 and G332): the signpost with
 * friends' homes on its arms, Note Poles, furniture for sale and the Pile of
 * Currants a sale leaves, and restoring a friend's worn-out cultivations
 * together. The pure rules and the copy; the feature is
 * js/features/home-street-mp-feature.js, the site's routes are
 * groddle-afternoon-site src/HomeSignpost.php, HomeStreet.php and
 * LedgerFurniture.php, the realtime server's homes_street.go and
 * home_projects.go.
 *
 * Sources (GameServerJS, CC0): locations/home.js addNeighbor 222-256,
 * updateNeighborSignpost 287-327 and achievements/good_neighbour.js; the
 * client's SignpostDialog.as; items/note_pole.js and catalog_recipes.js
 * 303; furniture_base (items/furniture_bed.js 92-191, 344-375, 481-645) and
 * items/pile_of_currants.js; players/inc_jobs.js 420-470 and
 * achievements/philanthropic_member_of_the_social_construct.js.
 *
 * Solo never loads any of this.
 */

import { asWritten } from './html-text.js?v=4835aba1';
import { buddyFaceUrl } from './buddy-list.js?v=cf1b1f9d';
import { packPickupRow } from './pickup-room.js?v=d72989e8';
import { priceText } from './price.js?v=35cd2331';
import { possessive } from './neighbours-mp.js?v=ac7c9f16';
import { COPY_TAG_RULES, cleanCopyTagOf } from './copy-tags.js?v=4883dc8f';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { HOME_KINDS, ROOM_KINDS, isRoomOf } from './home-kinds.js?v=c82a73fb';

export const HOME_STREET_MP_ID = 'home-street-mp';

/** locations/home.js:226: positions 0-4. */
export const SIGNPOST_ARMS = 5;
/** achievements/good_neighbour.js condition 766: signpost:num_neighbors 5. */
export const GOOD_NEIGHBOUR_COUNTER = 'signpost:num_neighbors';
export const GOOD_NEIGHBOUR_AT = 5;
export const PHILANTHROPIC_BADGE = 'philanthropic_member_of_the_social_construct';

export const NOTE_POLE_CLASS = 'note_pole';
export const PILE_CLASS = 'pile_of_currants';
/** items/note_pole.js instancePropsChoices 33-38 and the defaults 25-31 (js/copy-tags.js `pole`: the same lists wherever a pole goes). */
export const POLE_SIZES = COPY_TAG_RULES.pole.sizes;
export const POLE_STYLES = COPY_TAG_RULES.pole.poles.length;
export const POLE_SIGNS = COPY_TAG_RULES.pole.signs.length;
export const POLE_DEFAULT = Object.freeze({ size: 'Tall', pole: '1', sign: '1' });
/** note_pole.js onInputBoxResponse 342-343. */
export const POLE_TITLE_MAX = 150;
export const POLE_BODY_MAX = 1000;
/** Ours: poles one home keeps (the site reads at most this many). */
export const POLES_MAX = 24;

/** furniture_bed.js:154 input_max_chars 6. */
export const PRICE_MAX = 999999;
/** canSell 400-405. */
export const UNSELLABLE = Object.freeze(['furniture_chassis', 'furniture_tower_chassis', 'furniture_door']);
/** I422 (locations/tower.js is_home): a Tower piece's sale uid is TOWER_SALE_UID_BASE * (floor + 1) + id (matches LedgerFurniture / LedgerBoxes). */
export const TOWER_SALE_UID_BASE = 1000000;
export const TOWER_SALE_FLOORS = 9;

/** items/catalog_recipes.js recipes["303"] (6339-6360), in recipes.json's shape. */
export const NOTE_POLE_RECIPE = Object.freeze({
  id: '303',
  name: 'Note Pole',
  tool: 'construction_tool',
  energyCost: 50,
  xpReward: 24,
  waitMs: 3000,
  inputs: [
    { classTsid: 'wood_post', qty: 1 },
    { classTsid: 'metal_rod', qty: 2 },
    { classTsid: 'snail', qty: 4 },
    { classTsid: 'plank', qty: 2 },
  ],
  outputs: [{ classTsid: 'note_pole', qty: 1 }],
  skill: 'furnituremaking_1',
  skills: ['furnituremaking_1'],
  achievements: [],
  toolWear: 2,
  taskLimit: 20,
  learnt: 1,
  source: 'catalog_recipes.js recipes["303"] (multiplayer only: home-street-mp-feature)',
});

/** items/note_pole.js (label, description, base_cost, stackmax). */
export const NOTE_POLE_ITEM = Object.freeze({
  label: 'Note Pole',
  namePlural: 'Note Poles',
  desc: "I'm a little note pole which you can customize to your heart's desire and then place in your yard or your house. Post a note on me to amuse, astonish or edify your visitors.",
  baseCost: 600,
  stackMax: 1,
});

export const HOME_STREET_TEXT = Object.freeze({
  // G795 (ours): the Workbench while the floor's shared project is on its way, and a friend's floor with none.
  towerReady: 'The Workbench is getting ready. Try again in a moment.',
  towerNotNow: 'This floor is not taking help right now. Try again in a moment.',
  // Ours (Austin 2026-12-05): cancelling a shared floor needs the realtime server.
  towerCancelOffline: 'Cancelling a floor needs a connection to the game. Try again in a moment.',
  // SignpostDialog.as 85, 37, 541; main.js 6974, 6979, 6987.
  signpost: 'Signpost',
  editTitle: 'Edit your signpost',
  emptyArm: 'Add a friend',
  removeConfirm: (name) => `Are you sure you want to remove ${name} from your signpost?`,
  notAtHome: 'You are not at home',
  couldNotAdd: 'Could not add neighbor',
  yes: 'Yes',
  no: 'No',
  // Ours: the verbs and the dialog's plain words.
  goVerb: (name) => `Go to ${possessive(name)} Home Street`,
  editVerb: 'Edit your signpost',
  editTip: "Put your friends' homes on your signpost",
  chooseFriend: 'Choose a friend for this arm:',
  noFriends: 'Add some friends first (Menu, Buddies), then you can put their homes on your signpost.',
  // I1113: the post itself in that window (js/ui/friends-signpost.js).
  signHow: 'Press a sign to change it',
  changeSign: (name) => `${name}. Change this sign`,
  removeSign: (name) => `Take ${name} off your signpost`,
  chooseInstead: (name) => `Choose a friend to take ${possessive(name)} place:`,
  remove: 'Remove',
  done: 'Done',
  noArms: "Nobody's home is on this signpost yet.",
  // note_pole.js verbs, conditions and readHelper.
  pole: 'Note Pole',
  readVerb: 'read',
  readTip: 'What does it say?',
  postVerb: 'post',
  postTip: 'Post a note',
  customizeVerb: 'customize',
  customizeTip: 'Make it your own',
  pickupVerb: 'pick up',
  pickupTip: 'Put it in your pack',
  // #1861: note_pole.js flip (dev builds only there). Edit and take are ours: Glitch's owner wrote on the note
  // from read's note_view (still so) and got a posted note back only by posting another.
  flipVerb: 'flip',
  flipTip: 'Turn it around',
  editNoteVerb: 'edit note',
  editNoteTip: 'Change what it says',
  takeNoteVerb: 'take note',
  takeNoteTip: 'Put the note back in your pack',
  tookNote: (title) => `You took ${title ? `"${asWritten(title)}"` : 'the note'} off your Note Pole.`,
  blankNote: 'Give the note a title or some words, or take it off the pole.',
  placeVerb: 'place',
  placeTip: 'Put it here',
  nothingPosted: 'Nothing has been posted',
  noNotes: "You don't have any notes.",
  placeHome: 'Note Poles can only be placed at home.',
  // R64: note_pole.js canDrop {ok: 0} hid its Drop; Place was its way down. Drop shows
  // greyed with this hint, as the Garden Gnome's does.
  useInstead: 'Use Place to set the Note Pole down.',
  notYours: 'This is not your note',
  aNote: 'A note!',
  posted: (title) => `You posted ${title ? `"${asWritten(title)}"` : 'a note'} on your Note Pole.`,
  backInPack: 'The note that was there went back in your pack.',
  // NoteView "Customize" (itemstack_config_start), in plain words: the config option names (note_pole.as 16-20).
  customizeTitle: 'Customize your Note Pole',
  poleLabel: 'Pole',
  signLabel: 'Sign',
  sizeLabel: 'Size',
  save: 'Save',
  cancel: 'Cancel',
  // furniture_bed.js 92-191, 344-375, 511-645.
  setPriceVerb: 'set sale price',
  setPriceTip: 'Start selling it',
  editPriceVerb: 'edit sale price',
  editPriceTip: 'Change the sale price',
  dontSellVerb: "don't sell",
  dontSellTip: 'Stop selling it',
  buyVerb: 'buy',
  buyTip: (price) => `Buy it for ${priceText(price)}`,
  priceTitle: 'Price',
  setPrice: 'Set price',
  stopFirst: 'You have to stop selling it first.',
  /** furniture_base set_sale_price 145 (and the site's LedgerFurniture TEXT_EMPTY): a box or a cabinet with things in it. */
  emptyFirst: 'This item must be emptied before it can be sold.',
  stopped: (label) => `You stopped selling a ${label}.`,
  forSale: (label, price) => `Your ${label} is for sale for ${currants(price)}.`,
  buying: (label) => `Buying ${label}`,
  buyConfirm: (label, price) => `Buy the ${label} for ${currants(price)}?`,
  buy: 'Buy',
  bought: (label, owner) => `You bought ${possessive(owner)} ${label}.`,
  soldToYou: (buyer, label, price) => `${buyer} just bought your ${label} for ${currants(price)}.`,
  afford: "Sorry, you can't afford that.",
  // items/pile_of_currants.js collect, onConversation, onPlayerCollision.
  pile: 'Pile of Currants',
  collectVerb: 'collect',
  collectTip: 'Add to your currants balance',
  pileSource: (buyer, label) => `${buyer} purchasing your ${label}`,
  pileHere: (n, source) => `Here ${n === 1 ? 'is' : 'are'} ${currants(n)}${source ? ` from ${source}` : ''}.`,
  pileCollected: (n, source) => `You collected ${currants(n)}.${source ? ` (From ${source})` : ''}`,
  pileBump: (n, source) => `I have ${currants(n)}${source ? ` from ${source}` : ''}!`,
  ok: 'OK',
  // players/inc_jobs.js 444-457: where a restoration is (#2241: all home yards).
  restorePlace: (name, yard) => {
    const base = String(yard || 'street').split(':')[0];
    if (base === 'back' || base === 'lot') return `in ${possessive(name)} yard`;
    if (base === 'balcony') return `on ${possessive(name)} balcony`;
    if (base === 'bog_cellar') return `in ${possessive(name)} root cellar`;
    if (base === 'tree') return `in ${possessive(name)} treehouse yard`;
    if (base === 'model') return `at ${possessive(name)} estate`;
    return `on ${possessive(name)} home street`;
  },
  restoreKicker: (name, yard) => {
    const base = String(yard || 'street').split(':')[0];
    if (base === 'back' || base === 'lot') return `${possessive(name)} yard`;
    if (base === 'balcony') return `${possessive(name)} balcony`;
    if (base === 'bog_cellar') return `${possessive(name)} root cellar`;
    if (base === 'tree') return `${possessive(name)} treehouse yard`;
    if (base === 'model') return `${possessive(name)} estate`;
    return `${possessive(name)} home street`;
  },
  restoreVerb: 'restore',
  restoreTip: 'Start a project to restore it',
  wornOut: 'Worn out · help restore it',
  offline: 'You are offline right now.',
  failed: "That didn't work. Try again in a moment.",
});

/** utils.number_format. */
export function formatCurrants(n) {
  return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');
}

/** pluralize(n, 'currant', 'currants'). */
export function currants(n) {
  const k = Math.max(0, Math.floor(Number(n) || 0));
  return `${formatCurrants(k)} ${k === 1 ? 'currant' : 'currants'}`;
}

const whole = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.floor(Number(v)) : d);
const clip = (s, n) => String(s ?? '').replace(/<[^>]*>/g, '').slice(0, n);

// —— The signpost ——

/** The five arms in order: { position, id, name } or null for an empty one. */
export function signpostArms(neighbors = []) {
  const arms = Array(SIGNPOST_ARMS).fill(null);
  for (const n of Array.isArray(neighbors) ? neighbors : []) {
    const p = whole(n?.position, -1);
    const id = whole(n?.id);
    if (p < 0 || p >= SIGNPOST_ARMS || id <= 0) continue;
    arms[p] = { position: p, id, name: clip(n.name, 40) || 'A friend' };
  }
  return arms;
}

/** I1220: the signpost's friends as the loading card draws them, in the arms' order: [{ name, faceUrl }], less those `blocked`. */
export function signpostFaces(neighbors = [], blocked = () => false) {
  return signpostArms(neighbors).filter((n) => n && !blocked(n.id)).map((n) => ({ name: n.name, faceUrl: buddyFaceUrl(n.id) }));
}

/** Buddies not on the post already: the ones an arm can take. */
export function signpostCandidates(buddies = [], neighbors = []) {
  const on = new Set((Array.isArray(neighbors) ? neighbors : []).map((n) => whole(n?.id)));
  return (Array.isArray(buddies) ? buddies : [])
    .map((b) => ({ id: whole(b?.id), name: clip(b?.name, 40) }))
    .filter((b) => b.id > 0 && b.name && !on.has(b.id))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// —— Note Poles ——

export function poleConfig(cfg = {}) {
  const size = POLE_SIZES.includes(cfg?.size) ? cfg.size : POLE_DEFAULT.size;
  const pole = Math.max(1, Math.min(POLE_STYLES, whole(cfg?.pole, 1)));
  const sign = Math.max(1, Math.min(POLE_SIGNS, whole(cfg?.sign, 1)));
  // #1861: turned around (note_pole.js flip: dir left). Kept only while it is.
  return { size, pole: String(pole), sign: String(sign), ...(cfg?.flip === true ? { flip: true } : {}) };
}

/**
 * I841: where the Customize window goes so the pole it changes stays in sight. Glitch's stood to the right of the
 * item (ItemstackConfigDialog.as _place 253-271); the other places are ours, for a small screen. `pole`: its box on the page
 * ({ left, top, right, bottom }); `side` and `row`: the window's size as a column beside it and as a wide row over
 * or under it; `view`: the room there is, the safe area left out. Beside when a side has the room, else under or
 * over, whichever has more. { left, top, row }.
 */
export function besidePole(pole, side, row, view, gap = 16) {
  const within = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)));
  const midY = (pole.top + pole.bottom) / 2;
  const roomR = view.right - pole.right - gap;
  const roomL = pole.left - gap - view.left;
  if (Math.max(roomR, roomL) >= side.w) {
    const left = roomR >= side.w ? pole.right + gap : pole.left - gap - side.w;
    return { left: Math.round(left), top: within(midY - side.h / 2, view.top, view.bottom - side.h), row: false };
  }
  const under = view.bottom - pole.bottom > pole.top - view.top;
  return {
    left: within((pole.left + pole.right - row.w) / 2, view.left, view.right - row.w),
    top: within(under ? pole.bottom + gap : pole.top - gap - row.h, view.top, view.bottom - row.h),
    row: true,
  };
}

/** #1861: a pole's look as its copy keeps it in the pack (js/copy-tags.js `pole`): null for a plain one. */
export function poleLook(cfg) {
  return cleanCopyTagOf('pole', poleConfig(cfg));
}

/**
 * A posted note, cleaned. #1861: `own`, from my own save, keeps its words exactly (a "<3" too), since
 * they go back in the pack; a visited pole's lose anything like a tag (the site strips them as well).
 */
export function normalizePoleNote(note, { own = false } = {}) {
  if (!note || typeof note !== 'object') return null;
  // As written: a note is drawn as text (js/note-view.js), so < and > cut nothing, here or on the site (HomeStreet.php).
  const body = String(note.body ?? '').slice(0, POLE_BODY_MAX);
  const title = own ? String(note.title ?? '').slice(0, POLE_TITLE_MAX) : String(note.title ?? '').slice(0, POLE_TITLE_MAX).replace(/\s+/g, ' ').trim();
  if (!body && !title.trim()) return null;
  const by = note.by && typeof note.by === 'object' ? { id: Math.max(0, whole(note.by.id)), name: clip(note.by.name, 40) } : { id: 0, name: '' };
  return {
    title, body, by, at: Math.max(0, whole(note.at)),
    // A copied note (note-copy) says who copied it, on the pole and off it again.
    ...(own && note.copiedBy ? { copiedBy: String(note.copiedBy).slice(0, 64) } : {}),
    ...(own && note.copiedBy && note.copierName ? { copierName: String(note.copierName).slice(0, 64) } : {}),
  };
}

/**
 * #1861: a carried note (js/street-furniture.js normalizeNote) as the pole keeps it: its own title (none
 * stays none: getLabel falls back to Note Pole), words, writer and the time it was written, as Glitch
 * copied contents, title, last_editor and last_edited (note_pole.js post 124-151). `me` is { id, name };
 * `nameOf` names another player by id. Null for a note with neither title nor words.
 */
export function poleNoteFrom(note, { me = { id: 0, name: '' }, nameOf = () => '' } = {}) {
  const other = /^player:(\d+)$/.exec(String(note?.lastEditor || ''));
  const id = note?.lastEditor === 'player' ? whole(me.id) : other ? Number(other[1]) : 0;
  const name = id > 0 && id === whole(me.id) ? me.name : note?.authorName || (id > 0 ? nameOf(id) : '');
  return normalizePoleNote({
    title: note?.title || note?.initialTitle, body: note?.body, by: { id, name }, at: whole(note?.lastEdited) * 1000, copiedBy: note?.copiedBy, copierName: note?.copierName,
  }, { own: true });
}

/** The carried note a posted one makes when it comes off (poleNoteFrom's other way): never mine unless I wrote it. */
export function carriedFromPole(note, me = 0) {
  const id = whole(note?.by?.id);
  const mine = id > 0 && id === whole(me);
  return {
    title: note?.title || '',
    body: note?.body || '',
    lastEditor: mine ? 'player' : id > 0 ? `player:${id}` : null,
    ...(!mine && note?.by?.name ? { authorName: note.by.name } : {}),
    lastEdited: Math.floor(whole(note?.at) / 1000),
    ...(note?.copiedBy ? { copiedBy: note.copiedBy } : {}),
    ...(note?.copiedBy && note?.copierName ? { copierName: note.copierName } : {}),
  };
}

/**
 * A pole as the save keeps it: id, room (street | house | tower), rx (x from the house; on a Tower floor from the
 * room's left end), cfg, note, and on a Tower its floor (0 the ground floor). Glitch's Tower was a home as the house
 * was (locations/tower.js tower_create is_home; note_pole.js place asks houses_is_at_home), so a pole stood on any
 * finished floor of it.
 */
export function normalizePole(row, opts = {}) {
  if (!row || typeof row !== 'object') return null;
  const id = whole(row.id);
  const rx = Number(row.rx);
  if (id <= 0 || !Number.isFinite(rx)) return null;
  const room = row.room === 'house' || row.room === 'tower' ? row.room : 'street';
  const pole = { id, room, rx: Math.round(rx), cfg: poleConfig(row.cfg), note: normalizePoleNote(row.note, { own: opts?.own === true }) };
  // #2006 (ours): how far into the room it stands, as furniture does (home-decor.js PLAT_DEPTH); none on the walk line.
  if (room !== 'street' && POLE_BANDS.includes(row.band)) pole.band = row.band;
  if (room === 'tower') pole.floor = Math.max(0, Math.min(TOWER_SALE_FLOORS - 1, whole(row.floor)));
  // I880 (Austin 2026-12-28): a house's upper floors too; nothing kept for the ground floor.
  else if (room === 'house' && whole(row.floor) > 0) pole.floor = Math.min(HOUSE_POLE_FLOORS - 1, whole(row.floor));
  return pole;
}

/** Floors a house can have (homes-catalog.js MAX_FLOORS). */
const HOUSE_POLE_FLOORS = 3;

/** #2006: the lines off the walk line a pole may stand on indoors: against the wall, behind you, and in the foreground. */
export const POLE_BANDS = Object.freeze(['bookshelf', 'chair', 'front']);
/** Each one's order in the room: behind the furniture at the wall, among it, and in front of you. */
export const POLE_BAND_Z = Object.freeze({ bookshelf: 11, chair: 15, front: 90 });

/** The poles that stand in `room` ('street', or 'house' and 'tower' with a floor; none is the ground floor). */
export function polesIn(poles, room, floor = 0) {
  return poles.filter((p) => p.room === room && (room === 'street' || (p.floor || 0) === (Number(floor) || 0)));
}

export function normalizeHomeStreetSlice(slice) {
  const poles = [];
  const seen = new Set();
  for (const row of Array.isArray(slice?.poles) ? slice.poles : []) {
    const p = normalizePole(row, { own: true });
    if (!p || seen.has(p.id) || poles.length >= POLES_MAX) continue;
    seen.add(p.id);
    poles.push(p);
  }
  const maxId = poles.reduce((m, p) => Math.max(m, p.id), 0);
  const sold = (Array.isArray(slice?.sold) ? slice.sold : []).filter((op) => /^furn-[0-9a-f]{16}$/.test(String(op))).slice(-SOLD_KEEP);
  return { poles, nextPole: Math.max(maxId + 1, whole(slice?.nextPole, 1)), five: slice?.five === true, sold };
}

/** Sales of mine this save has applied (the piece taken out of the house), newest last. */
export const SOLD_KEEP = 64;

/** Remember a sale as applied; false when it was already. */
export function noteSold(slice, op) {
  if (!slice || slice.sold.includes(op)) return false;
  slice.sold = [...slice.sold, op].slice(-SOLD_KEEP);
  return true;
}

/**
 * note_pole.js read_oneclick / read conditions: the owner reads with read, everyone else with one click.
 * packFull: the pick up's room check (js/pickup-room.js packPickupFull), '' when it fits; noteFull the
 * same for the note alone. editWhy: why the note can't be written on now ('' when it can).
 */
export function poleVerbs({ owner = false, hasNote = false, notes = 0, packFull = '', noteFull = '', editWhy = '' } = {}) {
  const T = HOME_STREET_TEXT;
  const read = { id: 'pole_read', label: T.readVerb, tooltip: T.readTip, enabled: hasNote, reason: hasNote ? '' : T.nothingPosted, primary: true };
  if (!owner) return [read];
  // #1861 (ours): Edit and Take, only while a note is up.
  const posted = hasNote ? [
    { id: 'pole_edit', label: T.editNoteVerb, tooltip: T.editNoteTip, enabled: !editWhy, reason: editWhy, durationMs: 0 },
    packPickupRow(noteFull, { id: 'pole_take', label: T.takeNoteVerb, tooltip: T.takeNoteTip, enabled: true, reason: '', durationMs: 0 }),
  ] : [];
  return [
    read,
    ...posted,
    { id: 'pole_post', label: T.postVerb, tooltip: T.postTip, enabled: notes > 0, reason: notes > 0 ? '' : T.noNotes },
    { id: 'pole_customize', label: T.customizeVerb, tooltip: T.customizeTip, enabled: true, reason: '' },
    { id: 'pole_flip', label: T.flipVerb, tooltip: T.flipTip, enabled: true, reason: '', durationMs: 0 },
    packPickupRow(packFull, { id: 'pole_pickup', label: T.pickupVerb, tooltip: T.pickupTip, enabled: true, reason: '' }),
  ];
}

/**
 * #523: note_pole.swf's stage, as the client stood it on the item's x,y: the bottom centre of the
 * whole stage (LocationItemstackView.as 853-854, -round(mc_w / 2), -mc_h), mc_w / mc_h the SWF
 * header rounded (ItemSSManager.as 512-513; 49.35 x 204.15), main mainContainer_mc's tx, ty.
 * tests/tower-stage.test.js reads them from note_pole.fla.
 */
export const NOTE_POLE_STAGE = Object.freeze({ w: 49, h: 204, main: Object.freeze([-2.35, 4]) });

/**
 * Where each part of a pole goes, from the item's foot (the stage's bottom
 * centre, NOTE_POLE_STAGE): note_pole.as initializehead puts pole<Size>_<n> in
 * poleContainer_mc, sign_<n> and signNote_<n> at y 8/64/129, all in
 * mainContainer_mc. The drawn pole ends 8 to 16 px above the foot, as it did.
 * art: js/note-pole-art.js ({ parts, containers, signY }).
 */
export function poleLayout(cfg, hasNote, art) {
  const c = poleConfig(cfg);
  const parts = art?.parts || {};
  const cont = art?.containers || { pole: [0, 0], sign: [0, 0], note: [0, 0] };
  const signY = art?.signY?.[c.size] ?? 8;
  const out = [];
  const add = (name, at, x, y) => {
    const p = parts[name];
    if (!p) return;
    out.push({ name, file: p[0], x: at[0] + x + p[1], y: at[1] + y + p[2], w: p[3], h: p[4] });
  };
  add(`pole${c.size}_${c.pole}`, cont.pole, 0, 0);
  add(`sign_${c.sign}`, cont.sign, 0, signY - cont.sign[1]);
  if (hasNote) add(`signNote_${c.sign}`, cont.note, 0, signY - cont.note[1]);
  if (!out[0]) return [];
  const stage = art?.stage || NOTE_POLE_STAGE;
  const footX = Math.round(stage.w / 2) - stage.main[0];
  const footY = stage.h - stage.main[1];
  return out.map((p) => ({ ...p, x: +(p.x - footX).toFixed(2), y: +(p.y - footY).toFixed(2) }));
}

// —— Furniture for sale ——

export function canSellClass(cls) {
  // #782: never the House Radio (a hard rule, js/house-radio.js).
  return typeof cls === 'string' && /^(furniture_|bag_furniture_)/.test(cls) && !UNSELLABLE.includes(cls) && !houseRadioRefusal(cls);
}

/**
 * The site uid for a placed furniture piece: the local id on the house's ground floor,
 * or TOWER_SALE_UID_BASE * (tower + 1) + id on Tower floor `tower` (0..8); 0 if invalid.
 */
export function saleSiteUid(id, tower = null) {
  const n = whole(id);
  if (n <= 0 || n >= TOWER_SALE_UID_BASE) return 0;
  if (tower == null) return n;
  const f = whole(tower, -1);
  if (f < 0 || f >= TOWER_SALE_FLOORS) return 0;
  return TOWER_SALE_UID_BASE * (f + 1) + n;
}

/** Where a furniture sale uid stands: { tower: floor (0..8) or null, id: local piece id } (id 0 if invalid). */
export function salePlaceOf(uid) {
  const n = whole(uid);
  if (n <= 0) return { tower: null, id: 0 };
  if (n < TOWER_SALE_UID_BASE) return { tower: null, id: n };
  const f = Math.floor(n / TOWER_SALE_UID_BASE) - 1;
  const id = n % TOWER_SALE_UID_BASE;
  if (f < 0 || f >= TOWER_SALE_FLOORS || id <= 0) return { tower: null, id: 0 };
  return { tower: f, id };
}

/**
 * Ticket 55: where the pieces of a house stand, as one string, so the price tags and hit boxes are
 * drawn again when one moves, is restyled or the room shifts (furniture_base getExtraConfig puts the
 * furn_price_tag on the piece itself, so it goes where the piece goes).
 */
export function salePlacementKey(placed = [], roomX = 0) {
  const rows = Array.isArray(placed) ? placed : [];
  return `${Math.round(Number(roomX) || 0)}|${rows.map((p) => `${p?.id}:${Math.round(Number(p?.x) || 0)}:${Math.round(Number(p?.y) || 0)}:${p?.upgradeId || ''}`).join(',')}`;
}

/**
 * A piece's sale hit box (furniture_base's sale verbs: Set sale price, Buy): an invisible box over the
 * piece in the room, at the entity layer's z 13. `art` (a function that finds the piece's art Sprite in
 * the room now, or the Sprite) is named as its rimArt, so the pointer's pick (js/pick.js) tests the
 * piece's own pixels where pieces overlap, as Glitch did (LocationRenderer.as
 * getMostLikelyItemstackFromList 1863-1953), and its rim traces the piece (#712). Without it the box
 * was a bare hit area drawn in front of every piece, and where its rectangle overlapped a bigger
 * piece the smaller rectangle won: a Snap Frame hung over a Shelf gave the Shelf's menu on the
 * frame's picture (the #897 review).
 */
export function saleHitBox(PIXI, { x = 0, y = 0, w = 0, h = 0, ceiling = false, art = null } = {}) {
  const box = new PIXI.Container();
  box.x = Math.round(Number(x) || 0);
  box.y = Math.round(Number(y) || 0);
  box.zIndex = 13;
  const g = new PIXI.Graphics();
  g.rect(-w / 2, ceiling ? 0 : -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
  box.addChild(g);
  box._worldHitW = w;
  box._worldHitH = h;
  if (art) box.rimArt = art;
  return box;
}

/** A price as the site takes it: whole currants 0..999999 (0 stops the sale), or null. */
export function parsePrice(text) {
  const digits = String(text ?? '').replace(/[^0-9]/g, '').slice(0, 6);
  if (!digits) return null;
  const n = Number(digits);
  return Number.isInteger(n) && n >= 0 && n <= PRICE_MAX ? n : null;
}

/** furniture_base set_sale_price / edit_sale_price / dont_sell for the owner, buy for anyone else. */
export function saleVerbs({ owner = false, listing = null, full = false } = {}) {
  const T = HOME_STREET_TEXT;
  if (!owner) {
    if (!listing) return [];
    return [{ id: 'furn_buy', label: T.buyVerb, tooltip: T.buyTip(listing.price), enabled: true, reason: '', primary: true }];
  }
  // Ticket 51: a Storage Display Box or a cabinet with things in it can't go up for sale (canSell).
  if (!listing) return [{ id: 'furn_set_price', label: T.setPriceVerb, tooltip: T.setPriceTip, enabled: !full, reason: full ? T.emptyFirst : '' }];
  return [
    { id: 'furn_edit_price', label: T.editPriceVerb, tooltip: T.editPriceTip, enabled: true, reason: '' },
    { id: 'furn_dont_sell', label: T.dontSellVerb, tooltip: T.dontSellTip, enabled: true, reason: '' },
  ];
}

export function normalizeListings(list) {
  const out = new Map();
  for (const l of Array.isArray(list) ? list : []) {
    const uid = whole(l?.uid);
    const price = whole(l?.price);
    if (uid <= 0 || price <= 0 || price > PRICE_MAX || !/^furn-[0-9a-f]{16}$/.test(String(l?.op || ''))) continue;
    out.set(uid, { op: String(l.op), uid, class: String(l.class || ''), price });
  }
  return out;
}

export function normalizePiles(list) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (!/^furn-[0-9a-f]{16}$/.test(String(p?.op || ''))) continue;
    out.push({
      op: String(p.op),
      uid: whole(p.uid),
      class: String(p.class || ''),
      price: Math.max(0, whole(p.price)),
      x: whole(p.x),
      buyer: { id: whole(p.buyer?.id), name: clip(p.buyer?.name, 40) || 'Someone' },
    });
  }
  return out;
}

// —— Restorations ——

/** #2241: wire prefix letter and room number for a restoration yard name, or null if invalid. */
function restoreYardSpec(yard = 'street') {
  const s = String(yard || 'street');
  if (s === 'street') return { letter: 'h', room: 0, yard: 'street' };
  if (s === 'back') return { letter: 'y', room: 0, yard: 'back' };
  const m = /^([a-z_]+)(?::([1-9][0-9]?))?$/.exec(s);
  if (!m) return null;
  const name = m[1];
  const room = m[2] ? Number(m[2]) : 0;
  for (const kind of ROOM_KINDS) {
    const yards = HOME_KINDS[kind].yards;
    if (Object.hasOwn(yards, name)) {
      if (!isRoomOf(kind, room)) return null;
      return { letter: yards[name], room, kind, yard: room > 0 ? `${name}:${room}` : name };
    }
  }
  return null;
}

/** HomeStreet.php restore: h street, y back yard, or room yard letter (p/c/t/m/l), owner, item, cycle (base 36), optional -<room>. */
export function restoreWireId(ownerId, item, yard = 'street') {
  const o = whole(ownerId);
  const id = whole(item?.id);
  const cycle = Math.max(1, whole(item?.cycle, 1));
  const spec = restoreYardSpec(yard);
  if (o <= 0 || id <= 0 || !spec) return '';
  const suf = spec.room > 0 ? `-${spec.room}` : '';
  const wire = `${spec.letter}${o.toString(36)}-${id.toString(36)}-${cycle.toString(36)}${suf}`;
  return wire.length <= 16 ? wire : '';
}

/** #2241: canonical restoration yard name for a cultivation state object, or ''. */
function cultYardName(st) {
  if (!st || typeof st !== 'object') return '';
  const room = Number(st.homeRoom) > 0 ? Math.floor(Number(st.homeRoom)) : 0;
  const suf = room > 0 ? `:${room}` : '';
  if (st.yard === 'bog_cellar') return `bog_cellar${suf}`;
  if (st.yard === 'balcony') return `balcony${suf}`;
  if (st.yard === 'tree') return `tree${suf}`;
  if (st.yard === 'model') return room > 0 ? `model:${room}` : '';
  if (st.yard === 'back') return room > 0 ? `lot:${room}` : 'back';
  return 'street';
}

/**
 * G778 (#360) / #2241: my worn-out cultivations (home street, back yard, and every room yard) whose
 * restoration the realtime server has no token for yet. A rock, patch or garden that wears out now is
 * in my save on this page only; the site signs its token (HomeStreet.php restores) once the save that
 * holds it is stored. `tokens` is the Map or Set of wire ids already sent.
 */
export function missingRestoreWires(homes, ownerId, tokens) {
  const out = [];
  const seen = new Set();
  const pairs = [['street', homes?.cult], ['back', homes?.backCult]];
  for (const st of [homes?.aptCult, homes?.bogCult, homes?.treeCult]) {
    if (st) pairs.push([cultYardName(st), st]);
  }
  for (const map of [homes?.otherRooms?.apartment, homes?.otherRooms?.treehouse, homes?.modelRooms, homes?.lotRooms]) {
    if (!(map instanceof Map)) continue;
    for (const row of map.values()) {
      for (const st of [row?.cult, row?.bog]) if (st) pairs.push([cultYardName(st), st]);
    }
  }
  for (const [yard, cult] of pairs) {
    if (!yard) continue;
    for (const item of Array.isArray(cult?.items) ? cult.items : []) {
      if (!item?.depleted) continue;
      const wire = restoreWireId(ownerId, item, yard);
      if (wire && !seen.has(wire) && !tokens?.has?.(wire)) {
        seen.add(wire);
        out.push(wire);
      }
    }
  }
  return out;
}

/** How often, and how many times, a missing restoration asks the site again (ours). */
export const RESTORE_RETRY_MS = 5000;
export const RESTORE_RETRIES = 6;

/** { owner, item, cycle, yard } a wire id names, or null. */
export function readWireId(wire) {
  const m = /^([hypctml])([0-9a-z]{1,8})-([0-9a-z]{1,4})-([0-9a-z]{1,2})(?:-([1-9][0-9]?))?$/.exec(String(wire || ''));
  if (!m) return null;
  const room = m[5] ? Number(m[5]) : 0;
  let yard = '';
  if (m[1] === 'h' || m[1] === 'y') {
    if (room !== 0) return null;
    yard = m[1] === 'y' ? 'back' : 'street';
  } else {
    for (const kind of ROOM_KINDS) {
      for (const [yname, code] of Object.entries(HOME_KINDS[kind].yards)) {
        if (code === m[1]) {
          if (!isRoomOf(kind, room)) return null;
          yard = room > 0 ? `${yname}:${room}` : yname;
        }
      }
    }
    if (!yard) return null;
  }
  return { owner: parseInt(m[2], 36), item: parseInt(m[3], 36), cycle: parseInt(m[4], 36), yard };
}

/** #2241: whether a restoration's canonical yard belongs to the visited room/floor. */
export function restoreYardMatchesPlace(yard, room, floor = 0) {
  const n = Math.max(0, whole(floor));
  if (room === 'street') return yard === 'street';
  if (room === 'interior') return n === 0 && yard === 'back';
  const kind = HOME_KINDS[room];
  if (!kind?.rooms || !isRoomOf(room, n)) return false;
  const suf = n > 0 ? `:${n}` : '';
  return Object.keys(kind.yards).some((yname) => yard === `${yname}${suf}`);
}

/** The site's restorations, cleaned: { job, proto, yard, item, cycle, mult, token, rx? }. */
export function normalizeRestores(list) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const parsed = readWireId(r?.job);
    if (!parsed || typeof r.token !== 'string' || !/^proto_[a-z_]+$/.test(String(r.proto || ''))) continue;
    const rx = r.rx != null && Number.isFinite(Number(r.rx)) ? Number(r.rx) : null;
    out.push({ job: String(r.job), proto: String(r.proto), yard: parsed.yard, item: parsed.item, cycle: parsed.cycle, mult: Number(r.mult) || 1, token: r.token, ...(rx != null ? { rx } : {}) });
  }
  return out;
}

/**
 * G795: the floor a Tower is building, from the site (src/HomeStreet.php towers): [{ job, owner,
 * floor, token }], each job the realtime server's t<owner>-<floor> (js/home-tower.js towerFloorWire).
 */
export function normalizeTowers(list) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const m = /^t([0-9a-z]{1,12})-([0-9a-z])$/.exec(String(r?.job || ''));
    if (!m || typeof r.token !== 'string' || !r.token) continue;
    const owner = parseInt(m[1], 36);
    const floor = parseInt(m[2], 36);
    if (!(owner > 0) || floor < 3 || floor > 9 || Number(r.floor) !== floor) continue;
    out.push({ job: String(r.job), owner, floor, token: r.token });
  }
  return out;
}

/** players/inc_jobs.js:459-463, as the realtime server marks it: someone else's restoration, over half of it. */
export function philanthropicReward(msg, me) {
  return Boolean(msg && msg.philanthropic === true && Number(msg.owner) > 0 && Number(msg.owner) !== Number(me) && Number(msg.share) > 0.5);
}
