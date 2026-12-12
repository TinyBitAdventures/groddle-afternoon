#!/usr/bin/env node
/**
 * The lanes check (stranded-lanes audit, 2026-12-11): no lane is left behind by a release.
 *
 * Six lanes Austin had approved sat unmerged for days (research/reports/audit-2026-12-11/stranded.md):
 * held lanes fell out of the session hand-over, lanes finished while a release integrated from an
 * older list, and paired repos landed one half (bdaybanner's site half, isalan3-server and
 * ball1206-server waiting on game halves). This check goes over the game, the server and the site
 * (tools/repos.mjs) and fails while any lane is unaccounted for.
 *
 * A LANE is a branch not merged into main whose tip is younger than 21 days and that carries real
 * commits main does not: a commit that is not a merge, not a `BUILD` commit (keys, data versions),
 * not on main by patch-id (`git log --cherry-pick`) and whose subject main has not got either (a
 * lane landed by cherry-pick or through an integration branch keeps its own ref). Branches named
 * `preview*`, `*-preview`, `*-backup` or `strandcheck-*` are previews, not lanes.
 *
 * Every lane must have a row in tools/release/lanes.json, under its lane name (`<lane>`, whose
 * branches are `<lane>`, `<lane>-server` and `<lane>-site` in any of the three repos):
 *   running   work in flight (`since`: the day it started);
 *   held      approved work kept back: `ruling` (who said so, when) and `target` (the release it is
 *             meant for, vX.Y.Z, or "later" until Austin names one);
 *   dropped   not taken: `ruling` and `reason`. The branch stays until someone deletes it.
 * It fails on:
 *   - an unaccounted lane (no row);
 *   - a row without the fields its state needs;
 *   - a HALF-LANDED pair: one branch of a lane is on main (merged after work was committed on it,
 *     or nothing real left) while another of its branches still carries real commits, unless the
 *     lane's row is `dropped`. A branch made at main and never committed on (its reflog holds only
 *     "branch: Created from") is an empty half, not a landed one;
 *   - with --release=vX.Y.Z: a `held` lane whose target is that release or an earlier one.
 * A row for a branch that no longer carries anything is only reported (a landed lane's row can go).
 *
 *   node tools/release/lanes-check.mjs [--release=vX.Y.Z] [--main=<ref>] [--json]
 * The release gate (tools/release/gate.mjs) runs it first. Exit 0 when every lane is accounted for,
 * 1 when one is not, 2 on bad usage.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** tools/release/lanes.json; $GRODDLE_LANES_PATH names another (the gate's own test runs on a scratch checkout). */
export const LANES_PATH = process.env.GRODDLE_LANES_PATH ? resolve(process.env.GRODDLE_LANES_PATH) : join(HERE, 'lanes.json');
export const MAX_AGE_DAYS = 21;
export const STATES = Object.freeze(['running', 'held', 'dropped']);
/** Branch names that are previews or backups, never lanes. */
export const NOT_A_LANE = /^preview|-preview$|^strandcheck-|-backup$/;
/** A commit that only rebuilds generated data (module keys, data versions, test counts). */
export const BUILD_SUBJECT = /^\S+ BUILD:/u;

/** PURE: a branch's lane name and which half it is ('<lane>-server' and '<lane>-site' pair with '<lane>'). */
export function laneOf(branch) {
  const m = /^(.+)-(server|site)$/.exec(branch);
  return m ? m[1] : branch;
}

/** PURE: vX.Y.Z to a comparable number, or null. */
export function versionNumber(v) {
  const m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(String(v || ''));
  return m ? (Number(m[1]) * 1e6) + (Number(m[2]) * 1e3) + Number(m[3]) : null;
}

/** PURE: what is wrong with one lanes.json row ('' when nothing). */
export function rowProblem(name, row) {
  if (!row || typeof row !== 'object') return `${name}: the row is not an object`;
  if (!STATES.includes(row.state)) return `${name}: state must be one of ${STATES.join(', ')} (is ${JSON.stringify(row.state)})`;
  if (row.state === 'held') {
    if (!row.ruling) return `${name}: a held lane needs its ruling (who held it, when)`;
    if (!row.target || (row.target !== 'later' && versionNumber(row.target) == null)) return `${name}: a held lane needs a target release (vX.Y.Z, or "later")`;
  }
  if (row.state === 'dropped' && (!row.ruling || !row.reason)) return `${name}: a dropped lane needs its ruling and reason`;
  return '';
}

/**
 * PURE: the verdict over every repo's branches.
 *   branches  [{ repo, branch, ageDays, onMain, worked, real: [{ hash, subject }] }]
 *             onMain: merged into main; worked: something was committed on it (its reflog);
 *             real: its commits main has not got (see the header)
 *   lanes     lanes.json's `lanes` ({ name: row })
 *   release   the release being cut (vX.Y.Z) or null
 * Returns { problems: [string], notes: [string], lanes: { name: { row, branches } } }.
 */
export function judgeLanes({ branches, lanes = {}, release = null, maxAgeDays = MAX_AGE_DAYS }) {
  const problems = [];
  const notes = [];
  for (const [name, row] of Object.entries(lanes)) {
    const p = rowProblem(name, row);
    if (p) problems.push(p);
  }
  const byLane = {};
  for (const b of branches) {
    if (b.branch === 'main' || NOT_A_LANE.test(b.branch)) continue;
    if (!(b.ageDays < maxAgeDays)) continue;
    (byLane[laneOf(b.branch)] ||= []).push(b);
  }
  const relN = release ? versionNumber(release) : null;
  for (const [name, list] of Object.entries(byLane).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const row = lanes[name];
    const pending = list.filter((b) => !b.onMain && b.real.length);
    // A landed half: worked on, and on main (merged, or all its commits there by patch or subject).
    const landed = list.filter((b) => b.worked !== false && (b.onMain || !b.real.length));
    const where = (bs) => bs.map((b) => `${b.repo} ${b.branch}`).join(', ');
    if (!pending.length) {
      if (row && row.state !== 'dropped') notes.push(`${name}: listed as ${row.state}, but nothing of it is left off main (${where(list)}); its row can go`);
      continue;
    }
    if (!row) {
      problems.push(`${name}: unaccounted lane (${pending.map((b) => `${b.repo} ${b.branch}, ${b.real.length} commit${b.real.length === 1 ? '' : 's'} not on main: ${b.real[0].subject}`).join('; ')}); add it to tools/release/lanes.json as running, held (ruling, target) or dropped (ruling, reason), or land it`);
      continue;
    }
    if (landed.length && row.state !== 'dropped') {
      problems.push(`${name}: half landed: ${where(landed)} on main, ${where(pending)} not; land the rest with it, or mark the lane dropped and take the landed half back out`);
    }
    if (row.state === 'held' && relN != null && row.target !== 'later' && versionNumber(row.target) <= relN) {
      problems.push(`${name}: held for ${row.target}, and ${release} is being cut: land it, or move its target with Austin's word`);
    }
  }
  return { problems, notes };
}

const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/**
 * One repo's branches with their age and the commits main has not got (git). `main` is the ref judged
 * (the gate passes HEAD, the commit being released); a commit also on the repo's own `main` branch is
 * never a lane's work (a lane made from a newer main than the release carries main's commits, not its own).
 */
export function repoBranches(dir, repo, { main = 'main', now = Date.now() } = {}) {
  let hasMainBranch = true;
  try { execFileSync('git', ['-C', dir, 'rev-parse', '--verify', '-q', 'refs/heads/main'], { stdio: 'ignore' }); } catch { hasMainBranch = false; }
  const out = git(dir, ['for-each-ref', '--format=%(refname:short)%09%(committerdate:unix)', 'refs/heads']);
  const rows = [];
  for (const line of out.split('\n').filter(Boolean)) {
    const [branch, when] = line.split('\t');
    if (branch === main || branch === 'main') continue;
    const ageDays = (now / 1000 - Number(when)) / 86400;
    if (NOT_A_LANE.test(branch) || !(ageDays < MAX_AGE_DAYS)) { rows.push({ repo, branch, ageDays, onMain: false, worked: false, real: [], skipped: true }); continue; }
    try { rows.push(judgeBranch(dir, repo, branch, ageDays, main, hasMainBranch)); } catch (err) {
      // Another lane may delete its branch while this runs: a branch that no longer resolves is gone, not a lane.
      try { git(dir, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`]); } catch { continue; }
      throw err;
    }
  }
  return rows;
}

function judgeBranch(dir, repo, branch, ageDays, main, hasMainBranch) {
  {
    let onMain = false;
    try { execFileSync('git', ['-C', dir, 'merge-base', '--is-ancestor', branch, main], { stdio: 'ignore' }); onMain = true; } catch { onMain = false; }
    // Worked on: its reflog holds more than its creation (no reflog: a clone's branch, taken as worked).
    let worked = true;
    try {
      const reflog = git(dir, ['reflog', 'show', '--format=%gs', `refs/heads/${branch}`]).split('\n').filter(Boolean);
      worked = reflog.some((l) => !/^branch: Created from/.test(l));
    } catch { worked = true; }
    let real = [];
    if (!onMain) {
      // Commits on the branch with no patch-equivalent on the judged ref, and not on the main branch either.
      const log = git(dir, ['log', '--no-merges', '--cherry-pick', '--right-only', '--format=%H%x09%s', `${main}...${branch}`]);
      const notOnMain = hasMainBranch && main !== 'main' ? new Set(git(dir, ['rev-list', branch, '--not', 'main']).split('\n').filter(Boolean)) : null;
      const subjects = new Set();
      for (const ref of new Set([main, ...(hasMainBranch ? ['main'] : [])])) {
        const base = git(dir, ['merge-base', ref, branch]);
        for (const subj of git(dir, ['log', '--no-merges', '--format=%s', `${base}..${ref}`]).split('\n')) if (subj) subjects.add(subj);
      }
      real = log.split('\n').filter(Boolean).map((l) => ({ hash: l.slice(0, l.indexOf('\t')), subject: l.slice(l.indexOf('\t') + 1) }))
        .filter((c) => !BUILD_SUBJECT.test(c.subject) && !subjects.has(c.subject) && (!notOnMain || notOnMain.has(c.hash)))
        .map((c) => ({ ...c, hash: c.hash.slice(0, 11) }));
    }
    return { repo, branch, ageDays, onMain, worked, real };
  }
}

export function readLanes(path = LANES_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Every repo's branches: the game here, the server and the site where tools/repos.mjs finds them. */
export async function allBranches({ main = 'main', now = Date.now(), gameDir, others = 'main' } = {}) {
  const repos = await import('../repos.mjs');
  const list = [['game', gameDir || repos.GAME_DIR]];
  if (repos.HAS_SERVER) list.push(['server', repos.SERVER_DIR]);
  if (repos.HAS_SITE) list.push(['site', repos.SITE_DIR]);
  const missing = ['server', 'site'].filter((r) => !list.some(([n]) => n === r));
  // The game is judged at `main` (the gate: HEAD, the commit being released); the server and the site
  // at `others` (the gate: each checkout's HEAD, which GRODDLE_SERVER_DIR and GRODDLE_SITE_DIR name).
  return { branches: list.flatMap(([repo, dir]) => repoBranches(dir, repo, { main: repo === 'game' ? main : others, now })), missing };
}

/** Runs the check and prints it; returns the exit code. */
export async function runLanesCheck({ release = null, main = 'main', others = 'main', json = false, log = console.log, gameDir } = {}) {
  const { lanes } = readLanes();
  const { branches, missing } = await allBranches({ main, gameDir, others });
  const verdict = judgeLanes({ branches, lanes, release });
  if (json) {
    log(JSON.stringify({ ...verdict, missing }, null, 1));
  } else {
    const counted = branches.filter((b) => !b.skipped && !b.onMain && b.real.length).length;
    log(`lanes check${release ? ` for ${release}` : ''}: ${counted} branches younger than ${MAX_AGE_DAYS} days carry work main has not got; ${Object.keys(lanes).length} rows in tools/release/lanes.json`);
    for (const r of missing) log(`  NOTE: no ${r} checkout (tools/repos.mjs): its branches are not checked`);
    for (const n of verdict.notes) log(`  note: ${n}`);
    for (const p of verdict.problems) log(`  FAIL ${p}`);
    log(verdict.problems.length ? 'lanes: FAILED' : 'lanes: every lane accounted for');
  }
  return verdict.problems.length ? 1 : 0;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? true] : [a, true];
  }));
  const unknown = Object.keys(args).filter((k) => !['release', 'main', 'json'].includes(k));
  if (unknown.length || (args.release && versionNumber(args.release) == null) || !existsSync(LANES_PATH)) {
    console.error('usage: node tools/release/lanes-check.mjs [--release=vX.Y.Z] [--main=<ref>] [--json]');
    process.exit(2);
  }
  runLanesCheck({ release: args.release || null, main: args.main || 'main', json: Boolean(args.json) }).then((code) => process.exit(code), (e) => { console.error(e.stack || e.message); process.exit(2); });
}
