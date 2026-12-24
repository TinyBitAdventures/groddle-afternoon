/**
 * A group hall's shrine (stage 2A of the group halls, lane hallshrine; ours: Glitch kept no group
 * favor, GameServerJS groups/*.js). Pure data and rules; features/group-hall-shrine-feature.js draws
 * and runs it. The realtime server keeps the shrine (groddle-afternoon-server group_hall_shrine.go)
 * and the site checks who may ask (groddle-afternoon-site src/HallShrine.php); tests compare the
 * three.
 *
 * - The shrine: a shrine to the group's Giant on its hall's street, Tiny Speck's own shrine art (all
 *   eleven Giants' shrines share one body, js/shrines.js), standing where HALL_SHRINE_SPOTS puts it.
 *   It is a shrine like any other: Glitch's donate verb and values, the member's own favor as at any
 *   shrine. A member's donation also adds the favor it earned them to the group's favor with that
 *   Giant.
 * - The Giant: the founder or an officer opens a vote (three days, one vote a member, most votes
 *   wins, a tie keeps the current Giant; one a week). No Giant yet, no shrine.
 * - Perks at the group's favor with its Giant (HALL_SHRINE_PERKS), all small Glitch-scale gifts.
 * - The dais (Grok Bot job 19, research/art-briefs/hall-shrine-arch-2026-12-08/: job 14 A redrawn with a
 *   taller, narrower arch; CC0 1.0, tools/hall-art2/build.py; ours, inventions hall-shrine): a round stone
 *   dais with two steps under a carved arch, the shrine standing on its top (HALL_SHRINE_DAIS_ART), drawn at the shrine's own scale.
 *   Each spot keeps HALL_SHRINE_DAIS clear under and around the shrine.
 */

/** The eleven Giants (js/shrines.js GIANT_IDS, Tii's id is ti; the server's hallShrineGiants, the site's HallShrine::GIANTS). */
export const HALL_SHRINE_GIANTS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);

/**
 * Where each hall's shrine stands: world x on its street, the floor near `nearY` (js/group-hall-lot.js
 * floorYAt). Each is clear of the hut and the building it grows into, the Bookcase, the charter wall,
 * the Community Garden's bed and the Mining Area's rocks, with HALL_SHRINE_DAIS free around it.
 * Mirrored halls mirror their spot.
 */
export const HALL_SHRINE_SPOTS = Object.freeze({
  689: Object.freeze({ x: 900, nearY: -65 }),
  690: Object.freeze({ x: 600, nearY: -45 }),
  691: Object.freeze({ x: -600, nearY: -45 }),
  692: Object.freeze({ x: 1300, nearY: -45 }),
  693: Object.freeze({ x: -900, nearY: -65 }),
  694: Object.freeze({ x: -600, nearY: -41 }),
  695: Object.freeze({ x: 600, nearY: -41 }),
  696: Object.freeze({ x: -1100, nearY: -107 }),
  697: Object.freeze({ x: 1800, nearY: -41 }),
  698: Object.freeze({ x: 1100, nearY: -107 }),
});

/** The room the dais needs (Grok Bot job 14): this wide, centred on the shrine's foot. */
export const HALL_SHRINE_DAIS = Object.freeze({ w: 300, h: 40, job: 14, brief: 'research/art-briefs/hall-identity-2026-12-08/' });

/**
 * The dais's art (tools/hall-art2/built.json hall_shrine_dais), 1x px: its size, where a 151 x 188 shrine's
 * feet stand (`stand`, from its top-left) and the empty medallion at the top of the arch ([x, y, w, h], the
 * group's crest goes there). The @3x file is drawn at the shrine's scale (game.js spawnShrine: 0.78), its
 * bottom on the floor, so the shrine stands (h - stand.y) x scale px up, on the dais's top.
 */
export const HALL_SHRINE_DAIS_ART = Object.freeze({
  url: 'assets/sprites/made/group-hall/hall_shrine_dais@3x.webp',
  w: 318,
  h: 460,
  stand: Object.freeze({ x: 159, y: 386 }),
  medallion: Object.freeze([124, 2, 70, 71]),
});

/**
 * PURE: the dais at shrine scale `k` for a shrine whose feet were at (x, floorY): its top-left, size,
 * the shrine's new y and the medallion's middle.
 *
 * #1494 (Austin's decision): lifting the shrine onto the dais raises `shrineY` by `(A.h - A.stand.y) * s`
 * (~57.7 px at shrine scale 0.78). A shrine on its dais never gives on a walk past (`inEmblemHitbox`):
 * this is intentionally preserved as a Group Hall Shrine perk so members are not auto-claimed on walk-by
 * and can manually choose between "Claim Emblem" and "Learn Faster?" at the shrine.
 */
export function daisPlacement(x, floorY, k = 1) {
  const A = HALL_SHRINE_DAIS_ART;
  const s = Math.abs(Number(k) || 1);
  const left = x - A.stand.x * s;
  const top = floorY - A.h * s;
  const [mx, my, mw, mh] = A.medallion;
  return {
    x: left,
    y: top,
    w: A.w * s,
    h: A.h * s,
    shrineY: floorY - (A.h - A.stand.y) * s,
    medallion: { x: left + (mx + mw / 2) * s, y: top + (my + mh / 2) * s, size: Math.min(mw, mh) * s },
  };
}

/**
 * The perks, at the group's favor with its Giant (the server's hallShrinePerks). Every one is small
 * and Glitch-scale: no currants, and no item from nothing beyond the Machine Room bonus's own table.
 */
export const HALL_SHRINE_PERKS = Object.freeze([
  Object.freeze({ id: 'blessing', short: '+25 mood a day', favor: 1000, label: 'Daily blessing', gives: '+25 mood once a game day for each member who visits the shrine (an emblem\'s Caress)' }),
  Object.freeze({ id: 'emblem', short: 'Emblem on the sign', favor: 2500, label: 'Emblem on the sign', gives: 'The Giant\'s emblem on the hall\'s sign by its lot' }),
  Object.freeze({ id: 'bonus', short: '2nd machine bonus', favor: 5000, label: 'Machine room bonus', gives: 'A second roll of the Machine Room bonus for a finished job in the hall\'s own machine room (its "5%" made 10%)' }),
  Object.freeze({ id: 'blessing2', short: '+20 energy a day', favor: 10000, label: 'Stronger blessing', gives: '+20 energy with the daily blessing too (an emblem\'s Consider)' }),
]);

/** The blessing's gifts (the server's hallBlessMood, hallBlessEnergy). */
export const HALL_SHRINE_BLESSING = Object.freeze({ mood: 25, energy: 20 });

/** The vote (the server's hallVoteFor, hallVoteEvery) and the gift caps (hallGiveMax, hallGiveDaily). */
export const HALL_SHRINE_RULES = Object.freeze({ voteDays: 3, everyDays: 7, giveMax: 1000, giveDaily: 2000 });

export const HALL_SHRINE_TEXT = Object.freeze({
  title: (group) => (group ? `${group}'s shrine` : 'Group shrine'),
  noGiantShort: 'No Giant yet',
  noGiantNote: 'a lead opens a vote',
  voteOpenShort: 'Vote open',
  yourVoteShort: 'Your vote',
  noVoteShort: 'not yet',
  lastKeptShort: 'Last vote tied',
  nextVoteShort: 'Next vote',
  noGiant: 'Your group has no Giant yet. The administrator or an officer opens a vote, and every member has one vote.',
  giant: (name) => `The group's Giant is ${name}.`,
  favor: (n, name) => `Group favor with ${name}: ${n.toLocaleString('en-US')}`,
  next: (perk, n) => `Next: ${perk} at ${n.toLocaleString('en-US')} favor`,
  allPerks: 'Every shrine perk is unlocked.',
  voteOpen: (ends) => `A vote for the group's Giant is open until ${ends}.`,
  voteCount: (n) => `${n} ${n === 1 ? 'vote' : 'votes'}`,
  yourVote: (name) => `Your vote: ${name}.`,
  noVote: 'You haven\'t voted yet.',
  lastKept: (name) => (name ? `The last vote was a tie, so the group kept ${name}.` : 'The last vote had no winner.'),
  nextVote: (when) => `The next vote can open ${when}.`,
  vote: 'Vote',
  voteVerb: 'vote',
  voteTip: 'Vote for the group\'s Giant',
  voteTitle: 'Vote for your group\'s Giant',
  openVote: 'Open a vote',
  openVoteTip: 'Let the members choose the group\'s Giant (three days)',
  opened: 'The vote is open for three days. Every member has one vote.',
  voted: (name) => `You voted for ${name}.`,
  look: 'group shrine',
  lookTip: 'Your group\'s Giant, its favor, its perks and its vote',
  bless: 'receive blessing',
  blessTip: 'Once a game day, the Giant\'s blessing for a member',
  blessed: (name, mood, energy) => `${name} blesses you: +${mood} mood${energy ? `, +${energy} energy` : ''}.`,
  blessedToday: 'You\'ve had today\'s blessing. Come back tomorrow.',
  blessLocked: (n) => `The blessing comes when the group's favor reaches ${n.toLocaleString('en-US')}.`,
  gave: (n, name) => `+${n} group favor with ${name}`,
  members: 'Only the group\'s members can do that at its shrine.',
  offline: 'The hall\'s shrine can\'t be reached right now. Try again in a moment.',
  perkOn: 'on',
  perkAt: (n) => `at ${n.toLocaleString('en-US')}`,
  section: 'Group shrine',
  // I427 (Austin 2026-12-11, #1181; ours): the shrine's place in the hall before the group has a Giant, and the notice of an open vote.
  plinth: 'Shrine plinth',
  plinthSub: 'Your group\'s shrine stands here once it has a Giant',
  plinthVote: 'vote for our Giant',
  notice: (group) => (group ? `Your group ${group} is choosing its Giant.` : 'Your group is choosing its Giant.'),
  noticeVote: 'Vote',
  noticeLater: 'Not now',
});

/** A Giant's name ("Alph"), '' for none. */
export const giantName = (id) => (id === 'ti' ? 'Tii' : HALL_SHRINE_GIANTS.includes(String(id || '')) ? String(id).charAt(0).toUpperCase() + String(id).slice(1) : '');

/** The emblem icon of a Giant (Tiny Speck's emblem_<giant>, CC0). */
export const emblemIcon = (id) => `assets/sprites/icons/emblem_${id}.webp`;

/** The shrine's own icon (Tiny Speck's invoking shrine icon, CC0), for rows with no Giant's emblem. */
export const SHRINE_ICON = 'assets/sprites/icons/invoking_shrine.webp';

/** The perks group favor `favor` has unlocked, in order (ids). */
export function perksAt(favor) {
  const n = Math.max(0, Math.floor(Number(favor) || 0));
  return HALL_SHRINE_PERKS.filter((p) => n >= p.favor).map((p) => p.id);
}

/** The next perk past `favor`, or null. */
export function nextPerk(favor) {
  const n = Math.max(0, Math.floor(Number(favor) || 0));
  return HALL_SHRINE_PERKS.find((p) => n < p.favor) || null;
}

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const giantOr = (v) => (HALL_SHRINE_GIANTS.includes(String(v || '')) ? String(v) : '');

/** The server's shrine view, cleaned (missing or bad fields to safe values). */
export function shrineView(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const giant = giantOr(s.giant);
  const favor = giant ? whole(s.favor) : 0;
  const tally = {};
  let vote = null;
  if (s.vote && typeof s.vote === 'object') {
    for (const [g, n] of Object.entries(s.vote.tally || {})) if (giantOr(g)) tally[g] = whole(n);
    vote = { opened: whole(s.vote.opened), ends: whole(s.vote.ends), by: String(s.vote.by || ''), tally, votes: whole(s.vote.votes), mine: giantOr(s.vote.mine) };
  }
  const last = s.last && typeof s.last === 'object' ? { at: whole(s.last.at), giant: giantOr(s.last.giant), kept: s.last.kept === true } : null;
  return {
    giant,
    favor,
    perks: perksAt(favor),
    next: giant ? nextPerk(favor) : null,
    vote,
    last,
    nextVote: whole(s.nextVote),
    blessed: s.blessed === true,
    given: whole(s.given),
  };
}

/** Whether perk `id` is unlocked in view `v`. */
export const hasPerk = (v, id) => Boolean(v?.giant) && (v.perks || []).includes(id);

/** The most votes wins; a tie at the top, or none, keeps `current` (the server's hallVoteWinner). */
export function voteWinner(ballots = {}, current = '') {
  const tally = {};
  for (const g of Object.values(ballots || {})) if (giantOr(g)) tally[g] = (tally[g] || 0) + 1;
  let best = '';
  let top = 0;
  let tie = false;
  for (const g of Object.keys(tally).sort()) {
    if (tally[g] > top) { best = g; top = tally[g]; tie = false; } else if (tally[g] === top) tie = true;
  }
  return !best || tie ? { giant: giantOr(current), kept: true } : { giant: best, kept: false };
}

/** The group favor one donation adds: what it earned the member (donateToShrine's dailyFavor), within the caps. */
export function groupFavorFrom(result, givenToday = 0) {
  if (!result?.ok) return 0;
  const earned = whole(result.dailyFavor ?? result.favor);
  return Math.max(0, Math.min(earned, HALL_SHRINE_RULES.giveMax, HALL_SHRINE_RULES.giveDaily - whole(givenToday)));
}

/** A date as "Thursday 10 December" (the vote's end, in the player's own time). */
export function voteDate(ms, short = false) {
  const d = new Date(whole(ms));
  if (!Number.isFinite(d.getTime()) || !ms) return '';
  return d.toLocaleDateString('en-GB', short ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' });
}

/**
 * The shrine as words for the window and Menu > Groups: [{ key, icon, name, note }] in order.
 * `lead`: the founder or an officer (the vote's own button is the caller's).
 */
export function shrineRows(view, { now = Date.now() } = {}) {
  const v = view || shrineView(null);
  const T = HALL_SHRINE_TEXT;
  const rows = [];
  const name = giantName(v.giant);
  const n = (x) => x.toLocaleString('en-US');
  if (name) {
    rows.push({ key: 'giant', icon: emblemIcon(v.giant), name, note: `${n(v.favor)} group favor` });
    for (const p of HALL_SHRINE_PERKS) rows.push({ key: `perk-${p.id}`, icon: v.perks.includes(p.id) ? emblemIcon(v.giant) : SHRINE_ICON, name: p.short, note: v.perks.includes(p.id) ? T.perkOn : T.perkAt(p.favor) });
  } else rows.push({ key: 'giant', icon: SHRINE_ICON, name: T.noGiantShort, note: T.noGiantNote });
  if (v.vote) {
    const lead = Object.entries(v.vote.tally).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    rows.push({ key: 'vote', icon: SHRINE_ICON, name: T.voteOpenShort, note: `until ${voteDate(v.vote.ends, true)}` });
    rows.push({ key: 'votes', icon: lead ? emblemIcon(lead[0]) : SHRINE_ICON, name: T.voteCount(v.vote.votes), note: lead ? `${giantName(lead[0])} leads` : '' });
    rows.push({ key: 'mine', icon: v.vote.mine ? emblemIcon(v.vote.mine) : SHRINE_ICON, name: T.yourVoteShort, note: v.vote.mine ? giantName(v.vote.mine) : T.noVoteShort });
  } else if (v.last?.kept) rows.push({ key: 'last', icon: SHRINE_ICON, name: T.lastKeptShort, note: giantName(v.last.giant) ? `kept ${giantName(v.last.giant)}` : '' });
  if (!v.vote && v.nextVote > now) rows.push({ key: 'nextVote', icon: SHRINE_ICON, name: T.nextVoteShort, note: voteDate(v.nextVote, true) });
  return rows;
}

/** The window's line under its title: the next perk, the vote, or how to get a Giant. */
export function shrineSub(view) {
  const v = view || shrineView(null);
  const T = HALL_SHRINE_TEXT;
  if (!v.giant) return v.vote ? T.voteOpen(voteDate(v.vote.ends)) : T.noGiant;
  return v.next ? T.next(v.next.label, v.next.favor) : T.allPerks;
}

/** The hall job whose shrine spot this is, or '' (only halls with a spot). */
export const hallShrineJob = (job) => (HALL_SHRINE_SPOTS[String(job || '')] ? String(job) : '');

/*
 * I427 (Austin 2026-12-11, report #1181; ours: Glitch had no group Giant or vote, GSJS groups/group.js):
 * while a vote is open, a member who hasn't voted gets a notice with a Vote button once a session (on
 * log-in, or on reaching the hall street), not again once they vote or press Not now, until a new vote
 * opens; and the empty shrine plinth in the hall carries the vote before there is a Giant.
 */

/** How many dismissed votes a save keeps (the newest). */
export const HALL_VOTE_NOTICE_KEEP = 20;

/** The open vote of hall `job`'s view as a key ("692:<opened ms>"), '' with no vote open. */
export function voteNoticeKey(job, view) {
  const v = view?.vote;
  return job && v ? `${job}:${whole(v.opened)}` : '';
}

/**
 * Is the open-vote notice due? `view`: the shrine's view (shrineView); `member`: you are in the group;
 * `shown`: the vote keys shown this session (a Set); `off`: the vote keys you said Not now to (saved).
 */
export function voteNoticeDue({ job, view, member = false, shown = new Set(), off = [], now = Date.now() } = {}) {
  const key = voteNoticeKey(job, view);
  if (!key || !member) return false;
  if (view.vote.mine) return false;
  if (view.vote.ends && view.vote.ends <= now) return false;
  return !shown.has(key) && !off.includes(key);
}

/** The saved list of dismissed votes with `key` added (the newest last, at most HALL_VOTE_NOTICE_KEEP). */
export function voteNoticeOff(list, key) {
  const clean = cleanVoteNoticeOff(list);
  if (!key) return clean;
  return [...clean.filter((k) => k !== key), key].slice(-HALL_VOTE_NOTICE_KEEP);
}

/** A saved list of dismissed votes, cleaned. */
export function cleanVoteNoticeOff(list) {
  return (Array.isArray(list) ? list : []).filter((k) => typeof k === 'string' && /^\d{1,6}:\d{1,16}$/.test(k)).slice(-HALL_VOTE_NOTICE_KEEP);
}

/**
 * The plinth's verbs for a member ([{ id, label, tooltip }]): the vote while one is open, else open a vote
 * for a lead whose group may hold one; look always. `lead`: the founder or an officer.
 */
export function plinthVerbs(view, { lead = false, now = Date.now() } = {}) {
  const T = HALL_SHRINE_TEXT;
  const v = view || shrineView(null);
  const out = [];
  if (v.vote) out.push({ id: 'hall_shrine_vote', label: T.plinthVote, tooltip: T.voteTip });
  else if (lead && v.nextVote <= now) out.push({ id: 'hall_shrine_open', label: T.openVote.toLowerCase(), tooltip: T.openVoteTip });
  out.push({ id: 'hall_shrine_look', label: T.look, tooltip: T.lookTip });
  return out;
}
