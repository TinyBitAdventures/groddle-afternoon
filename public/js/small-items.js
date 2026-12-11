/**
 * Small item rules from GameServerJS (register row G155), as pure functions.
 * js/features/small-items-feature.js binds them to the pack, the Local chat
 * and the street.
 *
 * - Fortune Cookie (items/fortune_cookie.js, sold by the Toy Vendor): it is
 *   sold empty. "add a note" (sort 54) takes one written Note (note.js
 *   `contents`, author = last_editor or you) and deletes it; "break" (sort 53,
 *   shown only with a note inside) replaces the cookie with a Fortune that
 *   keeps the text and author: "You broke a Fortune Cookie. The fortune
 *   appears in your pack." getLabel: "Cookie with Fortune" / "Empty Fortune
 *   Cookie". There is no built-in fortune list: every fortune is a note
 *   somebody wrote.
 * - Fortune (items/fortune.js): "read" opens note_view titled "A fortune!",
 *   the text, "This can't be edited.", by its author. Tags no_trade.
 * - Plate of Beans (items/plate_of_beans.js): main.js:1913 `/beans` gives
 *   one from the familiar (pc.createItemFromFamiliar). "overthink" asks
 *   "Are you sure you want to overthink this plate of beans?" (Yes! /
 *   Cancel); every Yes! queues the next question 2^n seconds later (n = the
 *   transient `!think_count`, first wait 1 s) with one more "really" (Yes! /
 *   No); Cancel or No forgets the count.
 * - Ball (items/ball.js, class "ball": label Ball, description "Ball!", plural Balls, stackmax 1,
 *   tags no_rube no_auction no_trade, item_width/height 70). One verb, "hit" (name hit, sort_on 50,
 *   is_default, ok_states in_location, tooltip "Hit the Ball", key h in the location, no conditions,
 *   so it is offered even while the ball flies), whose handler calls the native
 *   this.apiHitTheBall(200, 10, 0.5) and returns true.
 *   Glitch's one Ball is on Plexus (LHVDIELDQQ7228K.xml items objrefs: IHVOUEH1GT72GUM "Ball").
 *   It was a location item, so one ball everyone on the street saw: the server moved the stack and
 *   every client drew it where the location events said (glitch-client LocationItemstackView
 *   changeHandler -> animateXY, FlashVarModel item_animate_duration .35 s: "location_events get
 *   sent every 300 ms"). Footage 31RQQ2jCgm0 0:18-0:23 (Lily Linguistic arriving on Plexus from
 *   Kajuu) shows it: the ball already flying, high over the cells at the Kanji Sink end, drifts
 *   down past her to the west, her Hit menu ("Ball / Hit the Ball") opens on it in mid-air and the
 *   walk to it ends "Could not get close enough". The archive keeps no item x,y (items' own
 *   records were not dumped), so its spot here (BALL_STREETS home) is read from that footage.
 *   apiHitTheBall's engine code is lost (nothing in glitch-client, GSJS or eleven-server), so the
 *   motion (planBallHit, ballHitPose) is the remake's reading of the three arguments: a 200 px
 *   knock away from the hitter, 10 frames of the arc's rise, a bounce that keeps 0.5 of its height.
 *   REIMAGINED (decision desk BALL, 2026-10-25). RULED (Austin, #737, 2026-11-26): the ball flies
 *   by the street's gravity. 200 px is the hit under normal gravity (1190, config_base.js
 *   physics_configs.normal); the same knock under gravity g goes 1190 / g as far, as high and as
 *   long, so on Plexus (345) it floats about 690 px.
 *   OURS: the Ball on Nandu Pitha (Austin 2026-12-06, accepted). The "Ball" in Nandu Pitha's
 *   archived players objrefs (LA9DURMSIAA2S1T.xml, tsid PUVMJA4CDI93TFG) is a player, not an item
 *   (research/notes-ball-nandu-pitha-2026-12-06.md); the remake keeps a ball there as its own.
 *   Online both balls are the street's (the realtime server's balls.go keeps each one's flight;
 *   a hit is an event, the server settles where it rests). Solo keeps a ball of your own.
 *   Fixes (2026-12-06): standing on the ball (within half its width) a hit goes the way you face,
 *   else away from you, and you turn to it (ballKickDir); it rests no nearer a street's end than
 *   the avatar's margin plus its own width (BALL_END_CLEAR), so you can always get behind it.
 */

export const FORTUNE_COOKIE = 'fortune_cookie';
export const FORTUNE = 'fortune';
export const NOTE = 'note';
export const PLATE_OF_BEANS = 'plate_of_beans';
export const BALL = 'ball';

export const FORTUNE_TEXT = Object.freeze({
  breakLabel: 'Break',
  breakTooltip: "There's a fortune inside!",
  addLabel: 'Add a note',
  addTooltip: 'Or, drag note to cookie',
  noNotes: "You don't have any written notes!",
  withNote: 'Cookie with Fortune',
  empty: 'Empty Fortune Cookie',
  // buildVerbMessage(count, 'break', 'broke', ...) + self_msgs.
  broke: 'You broke a Fortune Cookie. The fortune appears in your pack.',
  added: 'You added a note to a Fortune Cookie.',
  readLabel: 'Read',
  readTooltip: '... in bed',
  readTitle: 'A fortune!',
  readReason: "This can't be edited.",
  read: 'You read a Fortune.',
});

export const BEANS_TEXT = Object.freeze({
  command: '/beans',
  label: 'Overthink',
  tooltip: 'Overthink this plate of beans?',
  first: 'Are you sure you want to overthink this plate of beans?',
});

export const BALL_HIT = Object.freeze({
  // ball.js verbs.hit: this.apiHitTheBall(200, 10, 0.5). The arguments are
  // source; the meanings given them below are reimagined (header).
  args: Object.freeze([200, 10, 0.5]),
  distance: 200,
  riseFrames: 10,
  bounce: 0.5,
  // verbs.hit: name, sort_on, is_default, ok_states, tooltip; itemDef.keys_in_location { h: hit }.
  verb: 'hit',
  sortOn: 50,
  isDefault: true,
  okStates: Object.freeze(['in_location']),
  key: 'h',
  label: 'Hit',
  tooltip: 'Hit the Ball',
  // ball.js getAssetInfo position {x:-38, y:-90, w:76, h:71}; item_width/height 70.
  art: Object.freeze({ url: 'assets/sprites/small-items/ball.webp', fw: 104, fh: 91, cols: 10, rows: 7, frames: 61 }),
  draw: Object.freeze({ w: 76, h: 71, lift: 19 }),
});

/** ball.js's item: label, name_single/plural, description, stackmax, tags, item_width/height. */
export const BALL_ITEM = Object.freeze({
  label: 'Ball',
  plural: 'Balls',
  desc: 'Ball!',
  stackmax: 1,
  tags: Object.freeze(['no_rube', 'no_auction', 'no_trade']),
  width: 70,
  height: 70,
});

/**
 * The two Ball streets (G aliases as the remake imports them). home: where the ball starts, in
 * the street's world pixels (x, and a y the floor under it is looked up from). origin: glitch
 * (Glitch's own ball, item IHVOUEH1GT72GUM) or ours.
 *   - Plexus: read from footage 31RQQ2jCgm0 (header): at the Kanji Sink (east) end, on the floor
 *     west of the signpost (x 2622) where the ball came down past the arriving player.
 *   - Nandu Pitha: ours; on the open floor east of the middle (x 1200 to 2800 has no ledge over it).
 */
export const BALL_STREETS = Object.freeze({
  GHVDIELDQQ7228K: Object.freeze({ label: 'Plexus', source: 'LHVDIELDQQ7228K', item: 'IHVOUEH1GT72GUM', origin: 'glitch', home: Object.freeze({ x: 2200, y: -218 }) }),
  GA9DURMSIAA2S1T: Object.freeze({ label: 'Nandu Pitha', source: 'LA9DURMSIAA2S1T', item: null, origin: 'ours', home: Object.freeze({ x: 1400, y: -113 }) }),
});

/**
 * Who the "Ball" on Nandu Pitha was (Austin 2026-12-06): said on the Ball's encyclopedia page and on
 * Nandu Pitha's (tools/catalog/build.mjs ITEM_ARCHIVE_NOTES, tools/encyclopedia/streets.mjs
 * STREET_ARCHIVE_NOTES). Facts from research/notes-ball-nandu-pitha-2026-12-06.md; the public handle
 * only, nothing else about the player.
 */
export const BALL_NANDU_NOTE = 'The "Ball" listed on Nandu Pitha in the archived world data was a player, not an object: a Glitchen named Ball who streaked across at least 70 streets during the Lucky Streak feat in late 2012. Ball\'s last streak ended on Nandu Pitha on 7 December 2012, two days before Glitch closed, so the saved world still shows Ball standing there.';
/** What the remake made of it (said after BALL_NANDU_NOTE). */
export const BALL_NANDU_OURS = 'The Ball you can kick on Nandu Pitha is the remake\'s own, after that listing; Tiny Speck\'s game had one Ball, on Plexus.';

export function ballStreet(tsid) {
  const key = String(tsid || '');
  return BALL_STREETS[key] || BALL_STREETS[key.replace(/^L/, 'G')] || null;
}

const MAX_TEXT = 1000;

function whole(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function cleanFortune(row) {
  if (!row || typeof row !== 'object') return null;
  const text = String(row.text || '').slice(0, MAX_TEXT);
  if (!text) return null;
  return { text, author: String(row.author || 'player').slice(0, 64) };
}

/**
 * Per-stack fortune text: cookies[i] is the note inside cookie i (null when
 * empty), fortunes[i] the text of Fortune i.
 */
export function normalizeFortuneState(seed = {}) {
  const cookies = (Array.isArray(seed.cookies) ? seed.cookies : []).slice(0, 500).map(cleanFortune);
  const fortunes = (Array.isArray(seed.fortunes) ? seed.fortunes : []).slice(0, 500).map(cleanFortune).filter(Boolean);
  return { cookies, fortunes };
}

/**
 * Keep the texts in step with the pack counts: a stack that left the pack
 * (sold, dropped as a plain stack) takes its text with it, a stack that
 * arrived from a vendor is empty. Fortunes only ever come from a broken
 * cookie, so a Fortune with no text reads blank.
 */
export function reconcileFortunes(state, cookieCount = 0, fortuneCount = 0) {
  const s = normalizeFortuneState(state);
  const wantCookies = whole(cookieCount);
  const cookies = s.cookies.slice(0, wantCookies);
  // Filled cookies outlive empty ones when the pack lost some.
  if (s.cookies.length > wantCookies) {
    const filled = s.cookies.filter(Boolean);
    const keep = filled.slice(0, wantCookies);
    while (keep.length < wantCookies) keep.push(null);
    cookies.splice(0, cookies.length, ...keep);
  }
  while (cookies.length < wantCookies) cookies.push(null);
  const fortunes = s.fortunes.slice(0, whole(fortuneCount));
  return { cookies, fortunes };
}

export function cookieCounts(state) {
  const cookies = state?.cookies || [];
  const filled = cookies.filter(Boolean).length;
  return { filled, empty: cookies.length - filled };
}

/** getLabel for the pack: one label when every cookie agrees. */
export function cookieLabel(state) {
  const { filled, empty } = cookieCounts(state);
  if (filled && !empty) return FORTUNE_TEXT.withNote;
  if (empty && !filled) return FORTUNE_TEXT.empty;
  return null;
}

/**
 * Pack buttons for the Fortune Cookie: break (enabled only with a note
 * inside, else hidden) and add a note (hidden once a cookie has a note,
 * disabled without a written note).
 */
export function cookieVerbs(state, writtenNotes = 0) {
  const { filled, empty } = cookieCounts(state);
  const out = [];
  if (filled) {
    out.push({ id: 'break_it', label: FORTUNE_TEXT.breakLabel, tooltip: FORTUNE_TEXT.breakTooltip, enabled: true, reason: '', primary: true });
  }
  if (empty) {
    const ok = whole(writtenNotes) > 0;
    out.push({ id: 'add_note', label: FORTUNE_TEXT.addLabel, tooltip: FORTUNE_TEXT.addTooltip, enabled: ok, reason: ok ? '' : FORTUNE_TEXT.noNotes, primary: !filled });
  }
  return out;
}

/** add_note: the note's contents go into the first empty cookie. */
export function addNoteToCookie(state, note) {
  const s = normalizeFortuneState(state);
  const text = String(note?.body || note?.text || '').slice(0, MAX_TEXT);
  if (!text) return { ok: false, msg: FORTUNE_TEXT.noNotes, state: s };
  const index = s.cookies.findIndex((c) => !c);
  if (index < 0) return { ok: false, msg: '', state: s };
  s.cookies[index] = { text, author: String(note?.author || 'player') };
  return { ok: true, msg: FORTUNE_TEXT.added, state: s, index };
}

/** break_it: replaceWith('fortune') keeps the text and author. */
export function breakCookie(state) {
  const s = normalizeFortuneState(state);
  const index = s.cookies.findIndex(Boolean);
  if (index < 0) return { ok: false, msg: '', state: s };
  const fortune = s.cookies[index];
  s.cookies.splice(index, 1);
  s.fortunes.push(fortune);
  return { ok: true, msg: FORTUNE_TEXT.broke, state: s, fortune };
}

/** fortune.js read: the note_view it sends. */
export function fortuneView(fortune, playerName = 'you') {
  const f = cleanFortune(fortune);
  return {
    title: FORTUNE_TEXT.readTitle,
    body: f?.text || '',
    reason: FORTUNE_TEXT.readReason,
    author: !f || f.author === 'player' ? playerName : f.author,
  };
}

/**
 * plate_of_beans.js modal_callback. `count` is the transient !think_count
 * before this answer. Yes! queues the next question; anything else resets.
 */
export function overthinkAnswer(count, value) {
  if (value !== 'ok') return { count: 0, next: null };
  const n = whole(count);
  const seconds = Math.pow(2, n) || 1;
  const nextCount = n + 1;
  const reallys = Array.from({ length: nextCount }, () => 'really').join(', ');
  return {
    count: nextCount,
    next: { text: `You're ${reallys} sure you want to overthink this?`, yes: 'Yes!', no: 'No', delayMs: seconds * 1000 },
  };
}

/** The first overthink prompt (verbs.overthink). */
export function overthinkPrompt() {
  return { text: BEANS_TEXT.first, yes: 'Yes!', no: 'Cancel', delayMs: 0 };
}

/** main.js doChatCommand: words = txt.split(' '); only `/beans` is a player command here. */
export function chatCommand(text) {
  const words = String(text || '').trim().split(' ');
  if (words[0] === BEANS_TEXT.command) return { command: 'beans', give: { [PLATE_OF_BEANS]: 1 } };
  return null;
}

/** The gravity BALL_HIT.distance is measured under (config_base.js physics_configs.normal). */
export const BALL_NORMAL_GRAVITY = 1190;
/** How many times the normal flight the lightest street may give (the archive's lightest is 280: 4.25). */
export const BALL_MAX_FLOAT = 5;
/** The avatar's feet never come nearer a street's end than this (js/avatar-step.js EDGE_MARGIN). */
export const AVATAR_END_MARGIN = 24;
/**
 * Ours (2026-12-06, the end trap): the ball rests no nearer a street's end than the avatar's margin
 * plus its own width, so a player can always stand behind it. Before it stopped 40 px from the end,
 * inside the 24 px the avatar keeps: you could not get round it and every hit sent it into the end.
 */
export const BALL_END_CLEAR = AVATAR_END_MARGIN + BALL_HIT.draw.w;

/** Where the ball may rest on a street `worldW` wide: { minX, maxX } (screen x). */
export function ballBounds(worldW) {
  const w = Number(worldW);
  const maxX = Number.isFinite(w) && w > 2 * BALL_END_CLEAR ? w - BALL_END_CLEAR : BALL_END_CLEAR;
  return { minX: BALL_END_CLEAR, maxX };
}

/**
 * Which way a hit sends the ball (1 right, -1 left). Ours (2026-12-06): away from the hitter, but a
 * hitter standing on it (within half its width) sends it the way they face, so turning round on
 * the ball sends it back. Before, only the side you stood on counted.
 */
export function ballKickDir(ballX, hitterX, facing = 'right') {
  const dx = (Number(hitterX) || 0) - (Number(ballX) || 0);
  if (Math.abs(dx) <= BALL_HIT.draw.w / 2) return facing === 'left' || facing === -1 ? -1 : 1;
  return dx < 0 ? 1 : -1;
}

/** 1190 / gravity, capped: how many times the normal flight a street's gravity gives. */
export function ballFloat(gravity = BALL_NORMAL_GRAVITY) {
  const g = Number(gravity);
  return g > 0 ? Math.min(BALL_MAX_FLOAT, BALL_NORMAL_GRAVITY / g) : 1;
}

/** One hit's reach and length under `gravity`: { distance px, frames at 60 a second, ms }. */
export function ballFlight(gravity = BALL_NORMAL_GRAVITY) {
  const float = ballFloat(gravity);
  const frames = Math.round(BALL_HIT.riseFrames * 4 * float);
  return { distance: Math.round(BALL_HIT.distance * float), frames, ms: Math.round((frames * 1000) / 60) };
}

/**
 * One hit: the ball flies BALL_HIT.distance away from the hitter under normal
 * gravity, clamped to the street, rising for riseFrames frames and then
 * bouncing once at half height. Reimagined around the apiHitTheBall arguments
 * (header): the 0.3 peak, the 4 x riseFrames length and the easing are the
 * remake's own. #737: under the street's `gravity` (px/s^2) the same knock
 * goes BALL_NORMAL_GRAVITY / gravity as far, as high and as long (a launch's
 * range, height and time all go as 1/g); `maxLift` keeps it under the
 * street's top. `dir` (1 or -1) overrides the side rule (ballKickDir), and
 * `lift0` is how high it already is (a hit in mid-air starts from there).
 */
export function planBallHit(ballX, hitterX, { minX = 0, maxX = Infinity, gravity = BALL_NORMAL_GRAVITY, maxLift = Infinity, dir: wantDir = 0, lift0 = 0 } = {}) {
  const from = Number(ballX) || 0;
  const dir = wantDir === 1 || wantDir === -1 ? wantDir : (Number(hitterX) || 0) <= from ? 1 : -1;
  const lo = Math.min(minX, maxX);
  const hi = Math.max(minX, maxX);
  const float = ballFloat(gravity);
  const { distance, frames } = ballFlight(gravity);
  const to = Math.max(lo, Math.min(hi, from + dir * distance));
  const ceiling = Number(maxLift);
  const peak = Math.min(BALL_HIT.distance * 0.3 * float, Number.isNaN(ceiling) ? Infinity : Math.max(0, ceiling));
  return {
    from,
    to,
    dir,
    // Frames: rise + fall of the main arc, then one bounce at half height.
    frames,
    arc: [peak, peak * BALL_HIT.bounce],
    lift0: Math.max(0, Number(lift0) || 0),
  };
}

/** Ball position at frame `f` of a planned hit: { x, lift } (lift in px above rest). */
export function ballHitPose(plan, f) {
  if (!plan) return { x: 0, lift: 0, done: true };
  const t = Math.max(0, Math.min(1, f / plan.frames));
  const x = plan.from + (plan.to - plan.from) * (1 - Math.pow(1 - t, 2));
  // First arc takes the first half of the time, the bounce the second.
  const [a, b] = plan.arc;
  let lift = t < 0.5 ? a * Math.sin((t / 0.5) * Math.PI) : b * Math.sin(((t - 0.5) / 0.5) * Math.PI);
  // A hit in mid-air: the height it had fades out over the first quarter, so it never jumps.
  if (plan.lift0 > 0 && t < 0.25) lift = Math.max(lift, plan.lift0 * (1 - t / 0.25));
  return { x, lift: Math.max(0, lift), done: f >= plan.frames };
}

/**
 * Online (the realtime server's balls.go): a flight as the server sends it, {x0, x1, t0, ms, dir},
 * as a plan this page draws (its own gravity gives the arc's height; the server gives where and
 * how long). A rest is a flight with ms 0.
 */
export function ballPlanFromLeg(leg, { gravity = BALL_NORMAL_GRAVITY, maxLift = Infinity, lift0 = 0 } = {}) {
  const x0 = Number(leg?.x0);
  const x1 = Number(leg?.x1);
  const ms = Number(leg?.ms);
  if (!Number.isFinite(x0) || !Number.isFinite(x1) || !(ms > 0)) return null;
  const plan = planBallHit(x0, x0, { gravity, maxLift, dir: Number(leg.dir) < 0 ? -1 : 1, lift0, minX: -Infinity, maxX: Infinity });
  return { ...plan, to: x1, frames: Math.max(1, (ms * 60) / 1000), t0: Number(leg.t0) || 0, ms };
}

/** Where a server flight has the ball at server time `now` (balls.go ballLeg.xAt, the same easing). */
export function ballLegX(leg, now) {
  const x0 = Number(leg?.x0);
  const x1 = Number(leg?.x1);
  const ms = Number(leg?.ms);
  if (!Number.isFinite(x0)) return null;
  if (!Number.isFinite(x1) || !(ms > 0)) return x0;
  const t = Math.max(0, Math.min(1, (Number(now) - Number(leg.t0)) / ms));
  return x0 + (x1 - x0) * (1 - Math.pow(1 - t, 2));
}
