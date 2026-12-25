/**
 * The currants ledger (I774, report #1807, Austin 2026-12-24, ours): where a character's currants went and
 * came from, kept 14 days in their own save. Glitch wrote a reason for every change too
 * (players/inc_stats.js 813-880, GAIN_CURRANTS / LOSE_CURRANTS), for its staff only.
 *
 * Every place that changes pc.currants calls noteCurrants(pc, amount, kind, about) (js/currants-note.js) beside the change.
 * syncCurrants (a few times a second, and with every save) compares the notes with the purse, and what no
 * note explains goes under "Everything else", so the ledger always adds up to the purse. It only reads the
 * purse: it can never pay or charge.
 *
 * One line per thing, place, way and local day; quoins are one line a day. A row is
 * [at (minutes since 1970), kind, amount (below 0: spent), class, count, words, place].
 * Everyone's is kept; the window is a Testers' Lab opt-in (features/currants-ledger-feature.js).
 *
 * Pure rules and the one live ledger. No DOM, no imports (forty modules note through it).
 */
import { onCurrantsNote } from './currants-note.js?v=413baa0a';
export const CURRANTS_LEDGER_DAYS = 14;
/** The most rows a save keeps; past it the oldest days' small rows are folded together. */
export const CURRANTS_LEDGER_ROWS = 400;

/** kind: [heading when spent, heading when earned, the item whose picture it shows]. */
export const CURRANTS_KINDS = Object.freeze({
  vendor: ['Vendors', 'Sold to vendors', 'seed_corn'],
  auction: ['Auctions', 'Auction sales', 'girder'],
  shop: ['Player shops', 'Your shops', 'irrigator_9000'],
  trade: ['Trades', 'Trades', 'musicblock_d_blue_01'],
  mail: ['Mail and postage', 'Mail', 'note'],
  project: ['Street projects', 'Street projects', 'plank'],
  home: ['Homes and furniture', 'Homes sold', 'bag_furniture_smallcabinet'],
  travel: ['Subway and tickets', 'Fares back', 'race_ticket'],
  papers: ['Permits and papers', 'Permits and papers', 'your_papers'],
  game: ['Games and parties', 'Games and races', 'gameshow_ticket'],
  group: ['Group bank', 'Group bank', 'pile_of_currants'],
  giant: ['Giants', 'Giants', 'pile_of_currants'],
  quoin: ['Quoins', 'Quoins', 'pile_of_currants'],
  quest: ['Quests, badges and levels', 'Quests, badges and levels', 'fancy_pick'],
  find: ['Out in the world', 'Found in the world', 'artifact_platinumium_spork'],
  gift: ['Gifts', 'Gifts', 'pile_of_currants'],
  away: ['While you were away', 'While you were away', 'pile_of_currants'],
  other: ['Everything else', 'Everything else', 'pile_of_currants'],
});

export const LEDGER_TEXT = Object.freeze({
  title: 'Currants',
  lab: 'Lab Beta',
  close: 'Close',
  row: 'Where your currants went',
  ranges: Object.freeze([[1, 'Today'], [3, '3 days'], [7, '7 days'], [14, '14 days']]),
  range: 'How far back',
  tabs: Object.freeze({ out: 'Spent', in: 'Earned', all: 'In order' }),
  find: 'Find',
  findLabel: 'Find an item, a place or a kind',
  vendor: 'Find a vendor',
  foot: 'Kept for 14 days. Only you can see this.',
  gap: (date) => `The game began writing everything down on ${date}. Before that, only auctions, player shops, trades, mail, projects and rewards were kept.`,
  none: 'Nothing here yet.',
  noMatch: (q) => `Nothing here matches "${q}".`,
  day: (day, out, inn) => `${day}: spent ${out}, earned ${inn}`,
  quoins: "The day's quoins",
  /** The purse at both ends of what is shown (report #1807); `start` '' when the ledger did not see it. */
  balance: ({ start, end, now, date }) => {
    if (!start) return now ? `You have ${end} now.` : `You ended the day with ${end}.`;
    if (date) return `You had ${start} at the start of ${date} and have ${end} now.`;
    return `You started the day with ${start} and ${now ? `have ${end} now` : `ended with ${end}`}.`;
  },
  dayBalance: ({ start, end, now }) => (start ? `${start} to ${end}` : now ? `${end} now` : `ended with ${end}`),
  small: 'Smaller things together',
  away: 'Moved since you last played',
  other: 'Not named yet',
  enabledToast: 'Currants Ledger enabled! Press your currants on the top bar, then Where your currants went.',
  disabledToast: 'Currants Ledger disabled. The game still keeps your last 14 days.',
});

const MIN = 60000;
const DAY = 86400000;
const whole = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };
const words = (v, most) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, most);
const cleanClass = (v) => (/^[a-z0-9_]{1,64}$/.test(String(v || '')) ? String(v) : '');

/** The local day a moment falls on, as a plain day number. */
export function localDay(ms) {
  return Math.floor((ms - new Date(ms).getTimezoneOffset() * MIN) / DAY);
}

const AT = 0; const KIND = 1; const AMT = 2; const CLS = 3; const N = 4; const TEXT = 5; const PLACE = 6;

const blank = () => ({ rows: [], since: 0, purse: null, noted: 0 });
let live = blank();
let player = null;
let choice = { on: false };
let version = 0;

/** The player object whose purse this is (the game's one pc); notes about any other are not kept. */
export function bindCurrants(pc) {
  player = pc || null;
}

const kindOf = (k) => (Object.hasOwn(CURRANTS_KINDS, k) ? k : 'other');

function same(r, row, day) {
  return r[KIND] === row[KIND] && (r[AMT] < 0) === (row[AMT] < 0) && r[CLS] === row[CLS] && r[TEXT] === row[TEXT]
    && r[PLACE] === row[PLACE] && localDay(r[AT] * MIN) === day;
}

/** Drop rows past their 14 days, and fold the oldest small ones once there are too many. */
function trim(now) {
  const first = localDay(now) - CURRANTS_LEDGER_DAYS + 1;
  if (live.rows.some((r) => localDay(r[AT] * MIN) < first)) live.rows = live.rows.filter((r) => localDay(r[AT] * MIN) >= first);
  while (live.rows.length > CURRANTS_LEDGER_ROWS) {
    const days = new Map();
    for (const r of live.rows) {
      if (!r[CLS] && !r[TEXT] && !r[PLACE]) continue;
      const d = localDay(r[AT] * MIN);
      days.set(d, (days.get(d) || 0) + 1);
    }
    if (!days.size) { live.rows = live.rows.slice(-CURRANTS_LEDGER_ROWS); return; }
    const old = Math.min(...days.keys());
    const kept = [];
    const folded = new Map();
    for (const r of live.rows) {
      if (localDay(r[AT] * MIN) !== old) { kept.push(r); continue; }
      const key = `${r[KIND]}:${r[AMT] < 0}`;
      const f = folded.get(key);
      if (f) { f[AMT] += r[AMT]; f[AT] = Math.max(f[AT], r[AT]); } else folded.set(key, [r[AT], r[KIND], r[AMT], '', 0, '', '']);
    }
    live.rows = [...folded.values(), ...kept];
  }
}

function write(amount, kind, { c = '', n = 0, l = '', p = '' } = {}, now = Date.now()) {
  const row = [Math.floor(now / MIN), kindOf(kind), amount, cleanClass(c), Math.max(0, whole(n)), words(l, 80), words(p, 60)];
  const day = localDay(now);
  const had = live.rows.find((r) => same(r, row, day));
  if (had) {
    had[AMT] += amount;
    had[N] += row[N];
    had[AT] = row[AT];
  } else live.rows.push(row);
  trim(now);
  version += 1;
}

/**
 * Take a change back out of the newest line it was written on (a refund); what no line holds is written as it is.
 * Only the same day's: an earlier day ended without the refund, and its balance (currantsBalance) says so.
 */
function unwrite(amount, kind, about, now) {
  let left = amount;
  const c = cleanClass(about.c);
  const l = words(about.l, 80);
  const today = localDay(now);
  for (let i = live.rows.length - 1; i >= 0 && left; i -= 1) {
    const r = live.rows[i];
    if (r[KIND] !== kindOf(kind) || (r[AMT] < 0) === (left < 0) || r[CLS] !== c || r[TEXT] !== l || localDay(r[AT] * MIN) !== today) continue;
    const take = Math.sign(left) * Math.min(Math.abs(left), Math.abs(r[AMT]));
    r[AMT] += take;
    r[N] = Math.max(0, r[N] - whole(about.n));
    left -= take;
    version += 1;
    if (!r[AMT]) live.rows.splice(i, 1);
  }
  if (left) write(left, kind, about, now);
}

/**
 * Why the purse changed: call it beside the change, once, in the same turn.
 * @param {object} pc whose purse
 * @param {number} amount below 0 spent, above 0 earned
 * @param {string} kind a CURRANTS_KINDS key
 * @param {{ c?: string, n?: number, l?: string, p?: string, back?: boolean }} [about] the item class and how
 *   many, or the words; the place or person; back: it undoes an earlier change (a refund)
 */
export function noteCurrants(pc, amount, kind, about = {}, now = Date.now()) {
  const n = Math.trunc(Number(amount) || 0);
  if (!n || !pc || pc !== player) return;
  if (live.purse === null) return; // the first look at the purse is still to come
  live.noted += n;
  if (about.back) unwrite(n, kind, about, now);
  else write(n, kind, about, now);
}
onCurrantsNote(noteCurrants);

/** Compare the notes with the purse; what no note explains is written down as Everything else. */
export function syncCurrants(now = Date.now()) {
  if (!player) return;
  const purse = whole(player.currants);
  if (live.purse === null) {
    live.purse = purse;
    live.since = live.since || now;
    live.noted = 0;
    return;
  }
  const loose = purse - live.purse - live.noted;
  if (loose) write(loose, live.away ? 'away' : 'other', {}, now);
  live.away = false;
  live.purse = purse;
  live.noted = 0;
}

/** The save's slice, with the purse it adds up to. */
export function saveCurrantsLedger(now = Date.now()) {
  syncCurrants(now);
  return { v: 1, on: choice.on, since: live.since, purse: live.purse ?? 0, rows: live.rows.map((r) => [...r]) };
}

function cleanRow(r, now) {
  if (!Array.isArray(r)) return null;
  const at = whole(r[AT]);
  const amount = Math.trunc(Number(r[AMT]) || 0);
  if (!amount || at <= 0 || at * MIN > now + DAY) return null;
  return [at, kindOf(r[KIND]), amount, cleanClass(r[CLS]), Math.max(0, whole(r[N])), words(r[TEXT], 80), words(r[PLACE], 60)];
}

/** Read a save's slice. A purse that moved since that save (the site settled something) is "While you were away". */
export function restoreCurrantsLedger(saved, now = Date.now()) {
  live = blank();
  choice = { on: saved?.on === true };
  version += 1;
  if (saved?.v !== 1 || !(Number(saved.since) > 0)) return;
  live.since = Math.min(now, whole(saved.since));
  live.rows = (Array.isArray(saved.rows) ? saved.rows : []).map((r) => cleanRow(r, now)).filter(Boolean);
  live.purse = Math.max(0, whole(saved.purse));
  live.away = true;
  trim(now);
}

export const currantsLedgerChoice = () => ({ ...choice });
export function setCurrantsLedgerChoice(on) {
  choice = { on: on === true };
  return choice.on;
}

/** Counts up with every change, so an open window knows when to draw again. */
export const currantsLedgerVersion = () => version;
export const currantsLedgerSince = () => live.since;

/** The rows as plain objects, newest first: { at (ms), day (0 today), k, a, c, n, l, p }. */
export function currantsRows(now = Date.now(), extra = []) {
  const today = localDay(now);
  const own = live.rows.map((r) => ({ at: r[AT] * MIN, k: r[KIND], a: r[AMT], c: r[CLS], n: r[N], l: r[TEXT], p: r[PLACE] }));
  return [...own, ...extra].map((r) => ({ ...r, day: today - localDay(r.at) }))
    .filter((r) => r.day >= 0 && r.day < CURRANTS_LEDGER_DAYS).sort((x, y) => y.at - x.at);
}

/** The site's own record of the days before this ledger began (CurrantsHistory.php), cleaned as rows. */
export function historyRows(list, before) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const at = whole(r?.at);
    const a = Math.trunc(Number(r?.a) || 0);
    if (!a || at <= 0 || at >= before) continue;
    out.push({ at, k: kindOf(r.k), a, c: cleanClass(r.c), n: Math.max(0, whole(r.n)), l: words(r.l, 80), p: '' });
  }
  return out;
}

/**
 * The purse at the start of the day `from` days ago and at the end of the day `to` days ago (0: today, so now),
 * worked back from the purse through every line since: the lines add up to it, so nothing more is kept. `start` is
 * null for a day the ledger did not see begin, `end` for one before it began.
 */
export function currantsBalance(from, to, now = Date.now()) {
  if (live.purse === null || !live.since) return { start: null, end: null };
  const today = localDay(now);
  const began = today - localDay(live.since);
  const after = (days) => live.rows.reduce((sum, r) => sum + (today - localDay(r[AT] * MIN) < days ? r[AMT] : 0), 0);
  const purse = live.purse + live.noted;
  return { start: from < began ? purse - after(from + 1) : null, end: to <= began ? purse - after(to) : null };
}

/** What was spent, earned and is left of rows. */
export function currantsTotals(rows) {
  let out = 0;
  let inn = 0;
  for (const r of rows) if (r.a < 0) out -= r.a; else inn += r.a;
  return { out, in: inn, net: inn - out };
}

/** Rows of one way by kind, the biggest first, Everything else last: [{ k, title, icon, sum, rows }]. */
export function currantsByKind(rows, way) {
  const by = new Map();
  for (const r of rows) {
    if ((r.a < 0) !== (way === 'out')) continue;
    if (!by.has(r.k)) by.set(r.k, []);
    by.get(r.k).push(r);
  }
  const last = (k) => Number(k === 'other');
  return [...by].map(([k, list]) => ({
    k, title: CURRANTS_KINDS[k][way === 'out' ? 0 : 1], icon: CURRANTS_KINDS[k][2],
    sum: list.reduce((s, r) => s + Math.abs(r.a), 0),
    rows: k === 'quoin' ? list : list.slice().sort((x, y) => Math.abs(y.a) - Math.abs(x.a)),
  })).sort((x, y) => last(x.k) - last(y.k) || y.sum - x.sum);
}
