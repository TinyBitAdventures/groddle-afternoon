/**
 * I861 (Austin's Ideas tab): whose Butler you have left a package with during the Feat that counts them, "The Good
 * Neighbor" (solo-feats.js visiting_stones: 2 points a Butler, once a Feat), and which were full when you were there.
 *
 * What was given is the site's to say (ButlerParcels::given, the packages you left since the Feat began); what was
 * full is kept with your own save, from what the visit itself showed you, so the list holds nothing a visit does not.
 * Both belong to one run of the Feat: another run, or none, is an empty list. Only you see it.
 */
/** The Feat that counts packages left with Butlers. */
export const BUTLER_FEAT = 'visiting_stones';

/** The most homes kept for a run. */
export const BUTLER_ROUNDS_MAX = 200;

export const BUTLER_ROUNDS_TEXT = Object.freeze({
  heading: (n) => (n > 0 ? `Butlers this Feat (${n})` : 'Butlers this Feat'),
  given: 'Given',
  full: (ago) => `Full, ${ago}`,
  empty: 'Homes are listed here as you leave packages with their Butlers. Only you see this.',
  note: 'Full means full when you were there. It may have room now. Only you see this list.',
  /** The hover line of a Butler you have given to, after whose it is. */
  tick: 'you gave here this Feat',
});

/** PURE: how long ago a Butler was full: "just now", "5 minutes ago", "2 hours ago" (a Feat runs a day). */
export function fullAgo(ms) {
  const m = Math.floor(Math.max(0, Number(ms) || 0) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  return `${h} hour${h === 1 ? '' : 's'} ago`;
}

const nameOf = (v) => (typeof v === 'string' ? v.trim().slice(0, 40) : '');

/** PURE: the list as a save holds it, kept clean. A name is '' when the owner hides theirs. */
export function normalizeButlerRounds(raw) {
  const run = Math.max(0, Math.floor(Number(raw?.run) || 0));
  const seen = new Set();
  const rows = (run && Array.isArray(raw?.rows) ? raw.rows : []).flatMap((r) => {
    const id = Math.floor(Number(r?.id) || 0);
    const at = Math.floor(Number(r?.at) || 0);
    if (id <= 0 || at <= 0 || seen.has(id) || (r.state !== 'given' && r.state !== 'full')) return [];
    seen.add(id);
    return [{ id, name: nameOf(r.name), at, state: r.state }];
  }).slice(0, BUTLER_ROUNDS_MAX);
  return { run, rows };
}

/** PURE: the list for a run of the Feat (its number): the one kept when it is that run's, else a new one. */
export function butlerRoundsFor(rounds, run) {
  return rounds?.run === run ? rounds : { run: Math.max(0, Math.floor(Number(run) || 0)), rows: [] };
}

/**
 * PURE: a Butler met on a visit: 'given' (it took a package), 'full' (it had no room for one) or 'room' (it has room,
 * so a "full" from before is out of date). Given stays given.
 */
export function noteButler(rounds, { id, name = '', at, state }) {
  const was = rounds.rows.find((r) => r.id === id);
  if (was?.state === 'given' && state !== 'given') return rounds;
  if (state === 'room' && !was) return rounds;
  const rest = rounds.rows.filter((r) => r.id !== id);
  if (state === 'room') return { ...rounds, rows: rest };
  const row = { id, name: nameOf(name) || was?.name || '', at: was?.state === state && state === 'given' ? was.at : at, state };
  if (was && was.name === row.name && was.at === row.at && was.state === row.state) return rounds;
  return { ...rounds, rows: [row, ...rest].slice(0, BUTLER_ROUNDS_MAX) };
}

/** PURE: the site's word on what was given ({ given: [{ id, name, at }] }) added to the list. */
export function addGiven(rounds, answer) {
  const rows = Array.isArray(answer?.given) ? answer.given : [];
  return rows.reduce((out, r) => {
    const id = Math.floor(Number(r?.id) || 0);
    const at = Math.floor(Number(r?.at) || 0);
    return id > 0 && at > 0 ? noteButler(out, { id, name: out.rows.find((k) => k.id === id)?.name || nameOf(r.name), at, state: 'given' }) : out;
  }, rounds);
}

/** PURE: the rows to show, the latest first: { id, name, given, label }. */
export function butlerRoundRows(rounds, { now = Date.now(), someone = 'Someone' } = {}) {
  return [...(rounds?.rows || [])].sort((a, b) => b.at - a.at).map((r) => ({
    id: r.id,
    name: r.name || someone,
    given: r.state === 'given',
    label: r.state === 'given' ? BUTLER_ROUNDS_TEXT.given : BUTLER_ROUNDS_TEXT.full(fullAgo(now - r.at)),
  }));
}
