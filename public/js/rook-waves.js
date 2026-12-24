/**
 * The Rook's waves (I720) and the hug and kiss windows (I317): the rules both the solo fight
 * (js/rook-attack.js) and the online one (groddle-afternoon-server/rook_waves.go) play by. No Pixi, no
 * DOM; js/rook-waves-view.js draws it and js/features/rook-attack-feature.js binds it.
 *
 * Glitch's own numbers: include/rook.js 35 (a wave hits half of what is there), catalog_buffs.js
 * "rooked" (10 s, frozen), "rooked_recovery" (30 s, vx_max 0.5, vy_jump 0.5) and
 * "rook_vulnerability_hug" / "_kiss" (10 s, and their words), emotional_bear.js (a hug 5 energy, a kiss
 * 10 and it needs the Lips), inc_rook.js 803-811 (only who fought was ever rooked).
 *
 * Ours: the second wave at three quarters and the third at everything; nobody below level 5 or on their
 * own is knocked down; a friend's 3 second help; when a window opens, the 5 seconds each hug or kiss
 * adds, 3 a player and 30 seconds in all. Glitch also refused teleports during Rook Recovery; being
 * dizzy here never holds anyone on the street.
 */
export const ROOK_WAVES = Object.freeze({
  chances: Object.freeze([0.5, 0.75, 1]),
  downMs: 10000,
  dizzyMs: 30000,
  dizzySpeed: 0.5,
  dizzyJump: 0.5,
  downLevel: 5,
  helpMs: 3000,
  reach: 300,
  loveWaitMinMs: 5000,
  loveWaitMaxMs: 20000,
  loveMs: 10000,
  loveAddMs: 5000,
  loveEach: 3,
  loveMaxMs: 30000,
  loveEnergy: Object.freeze({ hug: 5, kiss: 10 }),
});

export const ROOK_WAVE_TEXT = Object.freeze({
  wave: (n) => `Wave ${n} of ${ROOK_WAVES.chances.length}`,
  waveHint: Object.freeze([
    'The next wave hits about half of the street.',
    'The next wave hits about three quarters of the street.',
    'The last wave hits everything, and the fight is lost.',
  ]),
  down: (s) => `You are knocked down. Up in ${s} s, or now if a friend helps you up.`,
  onGround: 'You are knocked down.',
  helpingYou: (name) => `${name || 'A friend'} is helping you up`,
  helpingThem: (name) => `Helping ${name || 'them'} up`,
  theyAreDown: (name) => `${name || 'Someone'} is knocked down.`,
  helpUp: 'Help up',
  tooFar: 'Get closer to help.',
  up: 'You are back on your feet.',
  upBy: (name) => `${name || 'A friend'} helped you up.`,
  upThem: (name) => `You helped ${name || 'them'} up.`,
  dizzy: (s) => `You are dizzy and slow. ${s} s`,
  dizzyLine: 'The wave brushed you. You are dizzy and slow for a while.',
  lost: 'The street lost this fight. Everything the Rook left behind needs reviving.',
  // catalog_buffs.js rook_vulnerability_hug and _kiss, word for word.
  window: Object.freeze({
    hug: 'The Rook is vulnerable to hugs! Quick, use your Emo Bear to hug nearby plants and animals',
    kiss: 'The Rook is vulnerable to kisses! Quick, use your Emo Bear to kiss nearby plants and animals',
  }),
  noBear: Object.freeze({
    hug: 'The Rook is vulnerable to hugs! Anyone with an Emotional Bear can hold it. Everyone else, prime the shrine and strike!',
    kiss: 'The Rook is vulnerable to kisses! Anyone whose Emotional Bear has Lips can hold it. Everyone else, prime the shrine and strike!',
  }),
  verb: Object.freeze({ hug: 'Hug', kiss: 'Kiss' }),
  verbTip: Object.freeze({
    hug: (cost) => `Hold the Rook a little longer. Costs ${cost} energy`,
    kiss: (cost) => `Hold the Rook a little longer. Costs ${cost} energy`,
  }),
  give: Object.freeze({ hug: (label) => `Hug the ${label}`, kiss: (label) => `Kiss the ${label}` }),
  gave: Object.freeze({
    hug: (who, label) => `${who} hugged ${label ? `the ${label}` : 'a friend'}.`,
    kiss: (who, label) => `${who} kissed ${label ? `the ${label}` : 'a friend'}.`,
  }),
  longer: (s) => `Stunned ${s} s longer`,
  nobodyNear: 'Get close to an animal or a plant.',
  enough: 'You have done your part. Let the others have a turn.',
  full: 'The Rook will not hold still any longer than this.',
  used: 'That one has had its turn. Try another.',
  closed: 'The moment has passed.',
  tired: Object.freeze({
    // emotional_bear.js: "You tried to hug X, but you just don't have the energy."
    hug: (label) => `You tried to hug the ${label}, but you just don't have the energy.`,
    kiss: (label) => `You tried to kiss the ${label}, but you just don't have the energy.`,
  }),
});

/** How likely the nth wave (1 the first) hits each thing and player. */
export function waveChance(n) {
  const list = ROOK_WAVES.chances;
  return list[Math.min(list.length, Math.max(1, Math.floor(Number(n) || 1))) - 1];
}

/** The wave an attack is waiting for, 1 to 3, or 0 when none is coming (not here yet, beaten, gone). */
export function nextWave(a) {
  if (!a || !['build_up', 'angry', 'stunned'].includes(a.phase)) return 0;
  return Math.min(ROOK_WAVES.chances.length, Math.max(0, Math.floor(Number(a.wingBeats) || 0)) + 1);
}

// ~~ Hugs and kisses, solo (online the server keeps this: rook_waves.go rookLove) ~~

/** A stun begins: its one window opens a little later, for hugs, or for kisses when the player can give one. */
export function planLove(a, at, { rng = Math.random, canKiss = false } = {}) {
  dropLove(a);
  a.loveKind = canKiss && rng() >= 0.5 ? 'kiss' : 'hug';
  a.loveAt = at + Math.round(ROOK_WAVES.loveWaitMinMs + rng() * (ROOK_WAVES.loveWaitMaxMs - ROOK_WAVES.loveWaitMinMs));
}

export function dropLove(a) {
  a.loveKind = '';
  a.loveAt = null;
  a.loveEndAt = null;
  a.loveHeldMs = 0;
  a.loveUsed = [];
}

/** The open window of a solo or an online attack: { kind, until }, or null. */
export function loveWindow(a, now) {
  if (!a || a.phase !== 'stunned') return null;
  if (a.mp) return a.love && a.love.until > now ? a.love : null;
  return a.loveKind && a.loveAt == null && a.loveEndAt > now ? { kind: a.loveKind, until: a.loveEndAt } : null;
}

/** One hug or kiss on a thing in the solo fight: the stun runs longer, or why not. */
export function giveLove(a, { kind, key, now }) {
  const open = loveWindow(a, now);
  if (!open || open.kind !== kind) return { ok: false, reason: ROOK_WAVE_TEXT.closed };
  if (a.loveUsed.includes(key)) return { ok: false, reason: ROOK_WAVE_TEXT.used };
  if (a.loveUsed.length >= ROOK_WAVES.loveEach) return { ok: false, reason: ROOK_WAVE_TEXT.enough };
  if (a.loveHeldMs >= ROOK_WAVES.loveMaxMs) return { ok: false, reason: ROOK_WAVE_TEXT.full };
  a.loveUsed.push(key);
  a.loveHeldMs += ROOK_WAVES.loveAddMs;
  a.recoveryAt += ROOK_WAVES.loveAddMs;
  return { ok: true, addMs: ROOK_WAVES.loveAddMs, heldMs: a.loveHeldMs };
}

/** The saved window fields of a solo attack, clean (a save from before them has none). */
export function normalizeLove(a) {
  const n = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const kind = a?.loveKind === 'hug' || a?.loveKind === 'kiss' ? a.loveKind : '';
  return {
    loveKind: kind,
    loveAt: kind ? n(a.loveAt) : null,
    loveEndAt: kind ? n(a.loveEndAt) : null,
    loveHeldMs: Math.min(ROOK_WAVES.loveMaxMs, Math.max(0, n(a?.loveHeldMs) || 0)),
    loveUsed: (Array.isArray(a?.loveUsed) ? a.loveUsed : []).map(String).slice(0, ROOK_WAVES.loveEach),
  };
}

// ~~ Knocked down, online (rook_waves.go's messages) ~~

/** The server's "down" list on this page's clock: [{ id, name, until, by, byName, done }]. */
export function downFromServer(raw, now) {
  const out = [];
  for (const d of Array.isArray(raw) ? raw : []) {
    const id = Number(d?.id) || 0;
    // Never longer than the rule, whatever a message says.
    const left = Math.min(ROOK_WAVES.downMs, Math.max(0, Number(d?.in) || 0));
    if (!id || !left) continue;
    const by = Number(d.by) || 0;
    out.push({ id, name: String(d.name || ''), until: now + left, by, byName: by ? String(d.byName || '') : '', done: by ? now + Math.min(ROOK_WAVES.helpMs, Math.max(0, Number(d.done) || 0)) : 0 });
    if (out.length >= 64) break;
  }
  return out;
}

/** Whole seconds left, never under 1 while any is left. */
export function secondsLeft(until, now) {
  return until > now ? Math.max(1, Math.ceil((until - now) / 1000)) : 0;
}

/** How far a share of a wait has gone, 0 to 1. */
export function waitShare(until, ms, now) {
  return Math.min(1, Math.max(0, 1 - (until - now) / ms));
}

/**
 * What the fight's one card says now, the most pressing first: you on the ground, the help you are
 * giving, a friend on the ground, the window, being dizzy. Null for none.
 *   s: { now, me, down (downFromServer), near (ids in reach), love ({kind, until}), kit ({bear, can}),
 *        pick ({key, label}), given, held, dizzyUntil }
 */
export function rookCard(s) {
  const T = ROOK_WAVE_TEXT;
  const now = s.now;
  const down = (s.down || []).filter((d) => d.until > now);
  const mine = down.find((d) => d.id === s.me);
  if (mine) {
    const left = secondsLeft(mine.until, now);
    return {
      kind: 'down', icon: 'rook', text: T.down(left), time: '', button: null,
      bar: mine.by ? { text: T.helpingYou(mine.byName), share: waitShare(mine.done, ROOK_WAVES.helpMs, now) } : null,
    };
  }
  const helping = down.find((d) => d.by && d.by === s.me);
  if (helping) return { kind: 'helping', icon: 'rook', text: T.theyAreDown(helping.name), time: '', button: null, bar: { text: T.helpingThem(helping.name), share: waitShare(helping.done, ROOK_WAVES.helpMs, now) } };
  const near = s.near || [];
  const friend = down.filter((d) => !d.by).sort((x, y) => Number(near.includes(y.id)) - Number(near.includes(x.id)))[0];
  const helpable = Boolean(friend && near.includes(friend.id));
  if (friend && (helpable || !s.love)) {
    return { kind: 'friend', icon: 'rook', text: helpable ? T.theyAreDown(friend.name) : `${T.theyAreDown(friend.name)} ${T.tooFar}`, time: '', bar: null, button: helpable ? { act: 'help', id: friend.id, text: T.helpUp } : null };
  }
  if (s.love && s.love.until > now) {
    const { kind } = s.love;
    const time = `0:${String(secondsLeft(s.love.until, now)).padStart(2, '0')}`;
    if (!s.kit?.can) return { kind: 'love', icon: 'bear', text: T.noBear[kind], time, bar: null, button: null };
    if ((s.given || 0) >= ROOK_WAVES.loveEach) return { kind: 'love', icon: 'bear', text: T.enough, time, bar: null, button: null };
    if ((s.held || 0) >= ROOK_WAVES.loveMaxMs) return { kind: 'love', icon: 'bear', text: T.full, time, bar: null, button: null };
    return { kind: 'love', icon: 'bear', text: T.window[kind], time, bar: null, button: s.pick ? { act: 'love', key: s.pick.key, text: T.give[kind](s.pick.label) } : null, hint: s.pick ? '' : T.nobodyNear };
  }
  if (s.dizzyUntil > now) return { kind: 'dizzy', icon: 'rook', text: T.dizzy(secondsLeft(s.dizzyUntil, now)), time: '', bar: null, button: null };
  return null;
}
