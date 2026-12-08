/**
 * The birthday party (ours, Austin 2026-12-07): a one-time event an administrator runs for a
 * player's birthday. Pure rules, words and the room's street (no Pixi, no DOM);
 * features/birthday-party-feature.js draws it and runs it, and in multiplayer the realtime server
 * owns it (groddle-afternoon-server birthday.go, on the Party Spaces module: a PARTY_<id> instance).
 *
 * The room is Tiny Speck's own staff room. Glitch's developers' hub 67 (GSJS
 * inc_data_maps_prod.js:17992) lists "Interrogation" (LIFLFPPBUUT11SP), a dark room with one bulb
 * that nothing in the released game led into; the remake rebuilt it from its 2011 render as the
 * moderators' room (js/interrogation-room.js, G352). The party uses the same shell: the same 1080 x
 * 1296 street, floor, walls, hanging bulbs over pools of light, the Bureaucratic Hall's interior door
 * at the left as the way out, black all round. The cubicles, the chair and the pictogram stay in the
 * Interrogation room; here the decor makes the space: two long tables end to end (kukubee2.swf
 * k04_table_03), cakes (k04_cake_01), candlesticks and candles (k04_candlestick_01, k04_candle_01),
 * a string of bulbs (bldg_int_apt.swf apartment_hall_lightbulb), lanterns (firebog.swf lantern) and
 * the banner, a plank sign (groddle1.swf groddle_sign_blank_plank) with "Happy Birthday, <name>!"
 * printed the way the game prints sign words (js/deco-sign.js). Glitch had no balloons, streamers,
 * party hats or birthday cake items, so there are none (no invented art).
 *
 * Rules
 * - One event at a time, dedicated to a player (a name, at most BDAY_NAME_MAX characters) with an
 *   optional short message (BDAY_MESSAGE_MAX). Both are plain text: markup characters are dropped.
 * - It lasts BDAY_SECONDS (10 minutes; the console offers BDAY_LENGTHS) on one clock; a warning at
 *   1 minute, and at 5 minutes only when the party is longer than that; at the end everyone goes
 *   back where they came from. Online the clock is the realtime server's (birthday.go).
 * - Leave (the door, or the HUD's Leave party) any time takes you back; once out you stay out
 *   (`left`), and the way in refuses with BDAY_TEXT.noReentry.
 * - The gifts table: each attendee takes each gift once (per player, not first come first served),
 *   from the event's list (BDAY_GIFTS unless the administrator set one). Nothing is sold or bought.
 *   Online every gift is the server's grant through the site's ledger, never the page's word.
 *
 * QA (solo): /play/?autostart=1&fresh=1&questoffer=off&qa=birthday&bdayname=Flask
 *   (&bdaymsg=<text>, &bdayexpire=<seconds> for the clock, &bdayautoplay=gift|leave).
 */

import { INTERROGATION_BOUNDS, INTERROGATION_DOOR, INTERROGATION_FLOOR_Y, INTERROGATION_WALLS } from './interrogation-room.js?v=f621c3b9';

export const BDAY_TSID = 'GIFBDAYPARTY001';
export const BDAY_LABEL = 'Birthday Party';
export const BDAY_SECONDS = 10 * 60;
/** The lengths an administrator picks from (minutes; the console, AdminBirthday.php, birthday.go). */
export const BDAY_LENGTHS = Object.freeze([5, 10, 15, 30]);
export const BDAY_WARNINGS = Object.freeze([5 * 60, 60]);
/** The warnings a party of `seconds` gives: 1 minute always, 5 minutes only when it is longer than 5. */
export const warningsFor = (seconds) => BDAY_WARNINGS.filter((w) => w < (Number(seconds) || BDAY_SECONDS));
export const BDAY_NAME_MAX = 32;
export const BDAY_MESSAGE_MAX = 140;
export const BDAY_GIFTS_MAX = 12;
/** The street the instance is drawn from; online it is the server's PARTY_<id>. */
export const BDAY_MP_STREET_RE = /^PARTY_[0-9A-F]{16}$/;

/**
 * The default gifts (Austin's call; the console can set another list): common party food and drink,
 * about 500 currants of value in all at the site's economy values, nothing rare, nothing to resell.
 */
export const BDAY_GIFTS = Object.freeze([
  Object.freeze({ c: 'pumpkin_pie', n: 1 }),
  Object.freeze({ c: 'gammas_pancakes', n: 1 }),
  Object.freeze({ c: 'bubble_tea', n: 1 }),
  Object.freeze({ c: 'fruity_juice', n: 1 }),
  Object.freeze({ c: 'birch_candy', n: 2 }),
  Object.freeze({ c: 'fortune_cookie', n: 1 }),
]);

export const BDAY_TEXT = Object.freeze({
  title: (name) => `Happy Birthday, ${name}!`,
  partyOf: (name) => `${name}'s birthday party`,
  arrived: (name) => `You've arrived at ${name}'s birthday party!`,
  warning5: 'The party ends in 5 minutes.',
  warning1: 'The party ends in 1 minute.',
  ended: 'The birthday party is over. Thanks for coming!',
  left: 'You left the party. Thanks for coming!',
  noReentry: "You've already left the party. We hope you had a lovely time!",
  door: 'Door',
  doorSub: 'The way back',
  leave: 'Leave party',
  leaveTip: 'Back to where you came from (you can\'t come back in)',
  leaveConfirm: 'Leave the party? Once you go, you can\'t come back in.',
  leaveYes: 'Leave',
  leaveNo: 'Stay',
  giftTable: 'Gifts table',
  giftSub: 'One of each for every guest',
  take: 'Take',
  takeTip: 'One for you, with love',
  taken: 'You already took one. Leave some joy for the others!',
  takenVerb: 'Taken',
  gotGift: (label) => `You took a ${label} from the gifts table.`,
  guestSub: 'Party guest',
  honoreeSub: 'The birthday Glitch',
  offline: 'Not connected. Try again in a moment.',
});

/** The guests a solo preview shows standing round (the honoree joins them). */
export const BDAY_PREVIEW_GUESTS = Object.freeze(['Amp', 'Bumbishfish', 'Lily Linguistic', 'Juju Bandit']);

const MARKUP = /[<>&"`\\]/g;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g;

/** A dedication field as shown: a string, controls and markup characters dropped, spaces folded, at most `max` characters. */
export function cleanText(value, max) {
  const text = (typeof value === 'string' ? value : '').replace(/[\t\n\r]/g, ' ').replace(CONTROL, '').replace(MARKUP, '').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, max).join('').trim();
}

export const cleanName = (value) => cleanText(value, BDAY_NAME_MAX);
export const cleanMessage = (value) => cleanText(value, BDAY_MESSAGE_MAX);

/** The gifts list cleaned: known-looking classes, 1..5 each, no repeats, at most BDAY_GIFTS_MAX. */
export function cleanGifts(list) {
  if (!Array.isArray(list)) return BDAY_GIFTS.map((g) => ({ ...g }));
  const out = [];
  const seen = new Set();
  for (const row of list) {
    const c = String(row?.c || '');
    if (!/^[a-z0-9_]{1,64}$/.test(c) || seen.has(c)) continue;
    seen.add(c);
    out.push({ c, n: Math.min(5, Math.max(1, Math.floor(Number(row?.n) || 1))) });
    if (out.length >= BDAY_GIFTS_MAX) break;
  }
  return out;
}

/** A fresh event (solo): { name, message, gifts, startedAt, expiresAt, warned, taken, left, returnTo }. */
export function startEvent({ name, message = '', gifts = null, now = Date.now(), seconds = BDAY_SECONDS } = {}) {
  const who = cleanName(name);
  if (!who) return { ok: false, error: 'name' };
  return {
    ok: true,
    event: {
      name: who,
      message: cleanMessage(message),
      gifts: cleanGifts(gifts),
      startedAt: now,
      expiresAt: now + Math.max(1, Number(seconds) || BDAY_SECONDS) * 1000,
      warned: [],
      taken: {},
      left: false,
      inside: false,
      returnTo: null,
    },
  };
}

export const eventRemainingMs = (ev, now = Date.now()) => (ev ? Math.max(0, Number(ev.expiresAt) - now) : 0);
export const eventAlive = (ev, now = Date.now()) => eventRemainingMs(ev, now) > 0;

/** The warning due now (seconds left it is for: 300 or 60), or 0. Each fires once, the latest only. */
export function eventWarningDue(ev, now = Date.now()) {
  if (!eventAlive(ev, now)) return 0;
  const left = eventRemainingMs(ev, now) / 1000;
  const length = (Number(ev.expiresAt) - Number(ev.startedAt)) / 1000;
  const due = warningsFor(length).filter((s) => left <= s && !(ev.warned || []).includes(s));
  return due.length ? Math.min(...due) : 0;
}

export const warningText = (seconds) => (seconds <= 60 ? BDAY_TEXT.warning1 : BDAY_TEXT.warning5);

/** May this guest go in: a live event they have not left. */
export function mayEnter(ev, now = Date.now()) {
  if (!eventAlive(ev, now)) return { ok: false, why: 'over' };
  if (ev.left) return { ok: false, why: 'left', text: BDAY_TEXT.noReentry };
  return { ok: true };
}

/** May this guest take `c` from the table: in the list, and not taken by them yet. */
export function mayTake(ev, c, now = Date.now()) {
  if (!eventAlive(ev, now)) return { ok: false, why: 'over' };
  const row = (ev.gifts || []).find((g) => g.c === c);
  if (!row) return { ok: false, why: 'gift' };
  if (ev.taken?.[c]) return { ok: false, why: 'taken', text: BDAY_TEXT.taken };
  return { ok: true, row };
}

/** A saved event, cleaned (solo save slice); null when it is over or broken. */
export function normalizeEvent(seed, now = Date.now()) {
  if (!seed || typeof seed !== 'object') return null;
  const name = cleanName(seed.name);
  const expiresAt = Number(seed.expiresAt);
  if (!name || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
  const back = seed.returnTo;
  return {
    name,
    message: cleanMessage(seed.message),
    gifts: cleanGifts(seed.gifts),
    startedAt: Number(seed.startedAt) || now,
    expiresAt,
    warned: Array.isArray(seed.warned) ? seed.warned.filter((s) => BDAY_WARNINGS.includes(s)) : [],
    taken: Object.fromEntries(Object.entries(seed.taken || {}).filter(([k, v]) => /^[a-z0-9_]{1,64}$/.test(k) && v)),
    left: seed.left === true,
    inside: seed.inside === true,
    returnTo: back && typeof back.tsid === 'string' && /^[A-Z0-9_]{3,40}$/.test(back.tsid)
      ? { tsid: back.tsid, label: String(back.label || '').slice(0, 80), x: Math.round(Number(back.x) || 0), y: Math.round(Number(back.y) || 0) }
      : null,
    ...(seed.mp && BDAY_MP_STREET_RE.test(String(seed.mp.street || '')) ? { mp: { id: String(seed.mp.id || ''), street: String(seed.mp.street) } } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* The room                                                           */
/* ------------------------------------------------------------------ */

const B = INTERROGATION_BOUNDS;
export const BDAY_BOUNDS = B;
export const BDAY_FLOOR_Y = INTERROGATION_FLOOR_Y;
export const BDAY_WALLS = INTERROGATION_WALLS;
export const BDAY_DOOR = INTERROGATION_DOOR;

/**
 * The long table: two k04_table_03 end to end (2828 x 944 each), drawn 360 x 150 so its top stands
 * over a guest's head: the gifts on it stay clear of the people and their name tags in front.
 */
const TABLE_W = 360;
const TABLE_H = 150;
const TABLE_OVERLAP = 20;
export const BDAY_TABLE = Object.freeze({ l: -245, r: -245 + TABLE_W * 2 - TABLE_OVERLAP, y: BDAY_FLOOR_Y, top: BDAY_FLOOR_Y - TABLE_H + 12 });
export const BDAY_TABLE_MID = Math.round((BDAY_TABLE.l + BDAY_TABLE.r) / 2);
/** Where an arrival stands: in front of the door's light, facing the table. */
export const BDAY_ARRIVE = Object.freeze({ x: -250, y: BDAY_FLOOR_Y });
export const BDAY_ARRIVE_SCREEN = Object.freeze({ x: BDAY_ARRIVE.x - B.l, y: BDAY_ARRIVE.y - B.t });
/** The banner (bottom-centre, world) over the table. */
export const BDAY_BANNER = Object.freeze({ x: BDAY_TABLE_MID, y: BDAY_FLOOR_Y - 250, w: 430, h: 150, id: 'deco_bday_banner' });
/** The pools of light (world centres and radii): the table's two bulbs, the banner, a dim one at the door. */
export const BDAY_LIGHTS = Object.freeze([
  Object.freeze({ x: BDAY_TABLE_MID - 170, y: BDAY_FLOOR_Y - 140, rx: 260, ry: 240, a: 0 }),
  Object.freeze({ x: BDAY_TABLE_MID + 170, y: BDAY_FLOOR_Y - 140, rx: 260, ry: 240, a: 0 }),
  Object.freeze({ x: BDAY_TABLE_MID, y: BDAY_BANNER.y - 60, rx: 320, ry: 150, a: 0.1 }),
  Object.freeze({ x: INTERROGATION_DOOR.x + 20, y: BDAY_FLOOR_Y - 110, rx: 150, ry: 170, a: 0.25 }),
  // A faint pool along the floor, so feet land on the rug, the room still dark.
  Object.freeze({ x: BDAY_TABLE_MID - 60, y: BDAY_FLOOR_Y + 6, rx: 560, ry: 70, a: 0.45 }),
]);
/** The cakes on the table (world x): the big one in the middle, a slice each side. */
export const BDAY_CAKES = Object.freeze([BDAY_TABLE_MID, BDAY_TABLE_MID - 200, BDAY_TABLE_MID + 200]);
/**
 * Where the gifts sit on the table top (world x, bottom on the top), in list order: spread along it
 * between the candlesticks, each kept clear of the cakes.
 */
export function giftSpots(count) {
  const n = Math.max(0, Math.min(BDAY_GIFTS_MAX, count));
  const l = BDAY_TABLE.l + 70;
  const r = BDAY_TABLE.r - 70;
  const free = [];
  for (let x = l; x <= r; x += 4) if (BDAY_CAKES.every((c, i) => Math.abs(x - c) > (i === 0 ? 70 : 48))) free.push(x);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const x = free[Math.round(n === 1 ? (free.length - 1) / 2 : ((free.length - 1) * i) / (n - 1))];
    out.push({ x: Math.round(x), y: BDAY_TABLE.top + 2 });
  }
  return out;
}

const deco = (sprite, x, y, w, h, z, extra = {}) => ({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z, r: 0, ...extra });
const local = (x, y) => ({ x: x - B.l, y: y - B.t });

function tableDecos() {
  const t = BDAY_TABLE;
  const top = t.top;
  const a = t.l + TABLE_W / 2;
  const b = t.r - TABLE_W / 2;
  const out = [
    // A runner rug under it all (bldg_int_apt.swf), so feet land on something.
    deco('apartment_rug_red', BDAY_TABLE_MID - 60, t.y + 26, 880, 63, 0),
    deco('k04_table_03', a, t.y, TABLE_W, TABLE_H, 10),
    deco('k04_table_03', b, t.y, TABLE_W, TABLE_H, 11),
    // The cakes between the gifts, a candlestick at each end, candles round the middle cake.
    deco('k04_candlestick_01', t.l + 22, top + 4, 57, 77, 20),
    deco('k04_candlestick_01', t.r - 22, top + 4, 57, 77, 20),
    deco('k04_cake_01', BDAY_CAKES[0], top + 4, 97, 85, 22),
    deco('k04_cake_01', BDAY_CAKES[1], top + 4, 61, 53, 21),
    deco('k04_cake_01', BDAY_CAKES[2], top + 4, 61, 53, 21, { flip: true }),
    deco('k04_candle_01', BDAY_CAKES[0] - 58, top + 4, 19, 44, 21),
    deco('k04_candle_01', BDAY_CAKES[0] + 58, top + 4, 19, 44, 21),
  ];
  return out;
}

function hangingDecos() {
  const bulbY = BDAY_FLOOR_Y - 290;
  // apartment_hall_lightbulb (bldg_int_apt.swf) is not here: it is one bulb on a long cord to a wall switch,
  // 900 wide it hung its bulb past the left wall (x -451, the wall -430), and the room's camera never shows
  // above the banner (1536 x 702 and 1920 x 1080), so no spot reads; the two bulbs below light the table.
  return [
    // The two bulbs over the table and a lantern each side of the banner.
    deco('hanging_lightbulb', BDAY_TABLE_MID - 170, bulbY, 20, 152, 2),
    deco('hanging_lightbulb', BDAY_TABLE_MID + 170, bulbY, 20, 152, 2),
    deco('lantern', BDAY_BANNER.x - BDAY_BANNER.w / 2 - 40, BDAY_BANNER.y - 20, 41, 83, 3),
    deco('lantern', BDAY_BANNER.x + BDAY_BANNER.w / 2 + 40, BDAY_BANNER.y - 20, 41, 83, 3),
  ];
}

/** The room's street JSON (the banner's words are set per event by the feature's prepareStreet). */
export function birthdayStreet() {
  const W = B.r - B.l;
  const H = B.b - B.t;
  const y = BDAY_FLOOR_Y;
  const D = INTERROGATION_DOOR;
  const platforms = [{ id: 'plat_bday_floor', x1: B.l, y1: y, x2: B.r, y2: y, pc_perm: -1 }];
  const barriers = [
    { id: 'wall_bday_left', x: INTERROGATION_WALLS.l, y: B.t, h: y - B.t, pc_perm: null },
    { id: 'wall_bday_right', x: INTERROGATION_WALLS.r, y: B.t, h: y - B.t, pc_perm: null },
  ];
  const glows = BDAY_LIGHTS.slice(0, 2).map((L) => {
    const at = local(L.x, L.y + 330);
    return deco('bureaucratic_hall_light_ray_1', at.x, at.y, 560, 520, 1);
  });
  const layers = [
    { id: 'T_bday_light', name: 'light', z: -3, w: W, h: H, decos: glows },
    {
      id: 'middleground',
      name: 'middleground',
      z: 0,
      w: W,
      h: H,
      decos: [
        ...hangingDecos(),
        deco('groddle_sign_blank_plank', BDAY_BANNER.x, BDAY_BANNER.y, BDAY_BANNER.w, BDAY_BANNER.h, 4, { id: BDAY_BANNER.id, signText: '', signClass: 'deco_sign_vag_lg_tan' }),
        deco(D.sprite, D.x, D.y, D.w, D.h, 5, { id: 'deco_bday_door' }),
        ...tableDecos(),
      ],
    },
  ];
  const decoCount = layers.reduce((n, l) => n + l.decos.length, 0);
  return {
    source: 'reconstruction (ours): the birthday party room, the Interrogation room\'s shell (js/interrogation-room.js: hub 67\'s staff room) dressed with CC0 Tiny Speck decos (kukubee2.swf, bldg_int_apt.swf, bldg_int_bhall.swf, groddle1.swf, firebog.swf)',
    reconstructed: true,
    tsid: BDAY_TSID,
    label: BDAY_LABEL,
    hubId: '67',
    hubName: '',
    swf_file: 'bldg_int_bhall.swf,groddle1.swf,kukubee2.swf,bldg_int_apt.swf,firebog.swf',
    bounds: { ...B },
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers,
    stats: { platformCount: 1, layerCount: layers.length, decoCount, signpostCount: 0, doorCount: 0, ladderCount: 0, barrierCount: barriers.length },
    // Ours: a deep plum dark under the darkness, so the pools of light read warm.
    gradient: { top: '1C1422', bottom: '2B1F2C' },
    musicFile: 'NO_MUSIC',
    ownLight: true,
    ladders: [],
    // The camera sits lower than the default 150 (feet nearer the bottom), so the banner over the
    // table clears the top bar (movement.js yCamOffsetAnchor).
    // delta: none (zone schema $defs/street wants both; Tiny Speck's own streets carry an empty one too).
    physics: { setting: { y_cam_offset: 220 }, delta: {} },
  };
}

export const birthdayIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: '',
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

export const isBirthdayTsid = (tsid) => String(tsid || '') === BDAY_TSID;
