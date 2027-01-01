#!/usr/bin/env node
/**
 * Report credits: points for the players whose bug reports led to a change,
 * for the Contribute page's testers board (Austin 2026-11-03: "maybe an AI
 * agent could go through each bug record and give it a contribution scoring
 * after it's closed"). The site keeps one score per ticket
 * (groddle-afternoon-site src/ReportCredits.php, the console's Credit box);
 * this tool is the agent's side, in three steps, and never writes to a site
 * without being told to:
 *
 *   read   GETs the site's tickets (admin/tickets, every page: readAllTickets; then each closed or answered
 *          thread) and its scores (admin/credits, when the site has them) and
 *          writes <out>/tickets.json and a draft <out>/proposals.json: every
 *          closed or answered report nobody has scored yet, with the commits in
 *          the three repos that cite its number as candidates. A report with
 *          news nobody has read is left out, since opening it in the console
 *          marks it read.
 *   check  validates a proposals file (kinds, the points arithmetic, reasons,
 *          refs) and prints the board as it would stand; --md=<file> writes the
 *          table Austin reviews (proposalsMarkdown).
 *   apply  PUTs each proposal to admin/tickets/<id>/credit with "by": "agent".
 *          A dry run unless --yes; a site that is not *.localhost also needs
 *          --live (only with Austin's OK). A proposal whose ticket on that site
 *          has another subject or player is skipped, so a local copy with other
 *          tickets is never scored by mistake.
 *
 *   node tools/reports/credits.mjs read  --site=https://groddleafternoon.com --jar=<cookies.txt> --nonce-file=<nonce.txt> --out=<dir>
 *   node tools/reports/credits.mjs check --proposals=<dir>/proposals.json [--md=<dir>/proposals.md]
 *   node tools/reports/credits.mjs apply --site=https://groddle.localhost --jar=... --nonce-file=... --proposals=... [--yes] [--live]
 *
 * Signing in: a Netscape cookie jar (curl -c) and a REST nonce file (from
 * /wp-admin/admin-ajax.php?action=rest-nonce), or MINN_USER and MINN_PASS in
 * the environment (tools/changelog/to-minn.mjs's Minn helper).
 *
 * The rubric (the site's ReportCredits::KINDS): safety_fix 5 (a fix that keeps
 * saves, accounts or security safe), bug_fixed 3, improvement_shipped 2,
 * partial_or_clue 1, none 0 (working as Glitch intended, the same player's repeat,
 * withdrawn, nothing changed; the reason says so kindly). A report that holds
 * several things scores each on its own (Austin 2026-12-30): list them in "scores",
 * and "points" is their sum. (An older proposal without "scores" is its best change
 * plus 1 for each other, at most 8.)
 * The proposals file:
 *   {"version":1,"source":url,"read_at":iso,"rubric":{…},
 *    "proposals":[{"ticket","player":{id,name},"status","subject","kind","points","items":[…],"reason","refs":[…]}],
 *    ("scores":[{"kind","reason","refs":[…],"lab_tested"?,"shown"?}] on a proposal: its things one by one; shown: the
 *    player reads that line in the game)
 *    "skipped":[{"ticket","player","why"}],"notes":[…]}   items: each change the report led to, so
 *   extras = items - 1; createdAt: when the report was sent (the board's tie-break); notes: judgement
 *   calls for Austin to look at, shown in the .md
 * See tools/reports/README.md for where this sits in a release.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GAME_DIR, SERVER_DIR, SITE_DIR, HAS_SERVER, HAS_SITE } from '../repos.mjs';

/** Each kind of change and its points (src/ReportCredits.php KINDS). */
export const KINDS = Object.freeze({ safety_fix: 5, bug_fixed: 3, improvement_shipped: 2, partial_or_clue: 1, none: 0 });
/** The most one report earns (ReportCredits::CAP). */
export const CAP = 8;
export const REASON_MAX = 200;
export const REFS_MAX = 12;
export const REF_MAX = 64;
/** Never on the board (ReportCredits::EXCLUDED): Austin's accounts. */
export const EXCLUDED = Object.freeze([1, 54]);
/** Scored statuses (ReportCredits::SCORABLE). */
export const SCORABLE = Object.freeze(['closed', 'answered']);
export const RUBRIC = Object.freeze({ ...KINDS, extra_item: 1, cap: CAP });

/** A report's points: its kind's, plus 1 for each other change in it, at most CAP. */
export function pointsFor(kind, extras = 0) {
  if (!(kind in KINDS)) throw new Error(`not a kind: ${kind}`);
  if (kind === 'none') return 0;
  return Math.min(CAP, KINDS[kind] + Math.max(0, Math.trunc(extras)));
}

/** The most things one report holds (ReportCredits::ITEMS_MAX). */
export const ITEMS_MAX = 20;

const VALID_ACTIONS = Object.freeze(['create', 'update_item', 'add_item']);

/** What is wrong with one proposal (an empty list when nothing). One with "scores" is checked thing by thing. */
export function proposalProblems(p) {
  if (Array.isArray(p?.scores)) {
    const out = p.scores.flatMap((s, i) => {
      const k = s?.kind ?? '';
      if (k === '') {
        // #2329: waiting item (ReportCredits::itemInput allows kind === '' with 0 points and empty refs)
        const w = [];
        const reason = typeof s?.reason === 'string' ? s.reason.trim() : '';
        if (!reason) w.push('no reason');
        if ([...reason].length > REASON_MAX) w.push(`reason is over ${REASON_MAX} characters`);
        if (/—/.test(reason)) w.push('reason has an em-dash');
        if (/@|\b\d{1,3}(\.\d{1,3}){3}\b/.test(reason)) w.push('reason looks like it has an email or an IP');
        if (s?.action && !VALID_ACTIONS.includes(s.action)) w.push(`unknown action "${s.action}"`);
        return w.map((m) => `scores ${i + 1}: ${m}`);
      }
      const errs = proposalProblems({ ticket: p.ticket, player: p.player, kind: k, points: KINDS[k], reason: s?.reason, refs: s?.refs });
      if (s?.action && !VALID_ACTIONS.includes(s.action)) errs.push(`unknown action "${s.action}"`);
      return errs.map((w) => `scores ${i + 1}: ${w}`);
    });
    if (!p.scores.length || p.scores.length > ITEMS_MAX) out.push(`scores holds 1 to ${ITEMS_MAX} things`);
    const sum = p.scores.reduce((n, s) => n + (s?.kind === '' ? 0 : (KINDS[s?.kind] || 0)), 0);
    if (p.points !== sum) out.push(`points ${p.points} is not the sum of its scores (${sum})`);
    return out;
  }
  const out = [];
  if (p?.action && !VALID_ACTIONS.includes(p.action)) out.push(`unknown action "${p.action}"`);
  if (p?.action === 'update_item' && (!Number.isInteger(p?.itemId) || p.itemId < 0)) out.push('update_item needs a non-negative integer itemId');
  if (!Number.isInteger(p?.ticket) || p.ticket <= 0) out.push('ticket is not an id');
  if (!(p?.kind in KINDS)) out.push(`kind "${p?.kind}" is not one of ${Object.keys(KINDS).join(', ')}`);
  if (!Number.isInteger(p?.points) || p.points < 0 || p.points > CAP) out.push(`points ${p?.points} is not 0 to ${CAP}`);
  else if (p.kind in KINDS) {
    if ((p.points === 0) !== (p.kind === 'none')) out.push(p.kind === 'none' ? 'kind none has no points' : 'a change has at least 1 point');
    else if (p.kind !== 'none' && p.points < KINDS[p.kind]) out.push(`points ${p.points} is under ${p.kind}'s ${KINDS[p.kind]}`);
    else if (Array.isArray(p.items) && p.kind !== 'none' && p.points !== pointsFor(p.kind, p.items.length - 1)) out.push(`points ${p.points} is not ${p.kind} + ${p.items.length - 1} extra (${pointsFor(p.kind, p.items.length - 1)})`);
  }
  const reason = typeof p?.reason === 'string' ? p.reason.trim() : '';
  if (!reason) out.push('no reason');
  if ([...reason].length > REASON_MAX) out.push(`reason is over ${REASON_MAX} characters`);
  if (/—/.test(reason)) out.push('reason has an em-dash');
  if (/@|\b\d{1,3}(\.\d{1,3}){3}\b/.test(reason)) out.push('reason looks like it has an email or an IP');
  if (!Array.isArray(p?.refs)) out.push('refs is not a list');
  else {
    if (p.refs.length > REFS_MAX) out.push(`more than ${REFS_MAX} refs`);
    for (const r of p.refs) if (typeof r !== 'string' || !r.trim() || r.length > REF_MAX) out.push(`ref ${JSON.stringify(r)} is not a short text`);
    if (p.kind !== 'none' && p.refs.length === 0) out.push('a change with no refs');
  }
  if (EXCLUDED.includes(p?.player?.id)) out.push(`player ${p.player.id} is never scored`);
  return out;
}

/** Each player's totals from proposals (as the site's ReportCredits::totals): points, reports with points, the first such report's createdAt. */
export function totalsFrom(proposals, createdAt = {}) {
  const by = new Map();
  for (const p of proposals) {
    const id = p.player?.id;
    if (!Number.isInteger(id)) continue;
    const t = by.get(id) || { id, name: p.player.name || `#${id}`, points: 0, reports: 0, first: null };
    t.points += p.points;
    if (p.points > 0) {
      t.reports += 1;
      const at = createdAt[p.ticket] ?? p.createdAt ?? null;
      if (at && (!t.first || at < t.first)) t.first = at;
    }
    by.set(id, t);
  }
  return [...by.values()];
}

/** The board (ReportCredits::rank): points, then reports, then the earliest first report, then the lower id; no banned, excluded or pointless players. */
export function rank(totals, limit = 10) {
  return totals
    // admin: the site's team (src/Team.php, by capability; Austin 2026-11-24), never on the board.
    .filter((t) => t.points > 0 && !t.banned && !t.admin && !EXCLUDED.includes(t.id))
    .sort((a, b) => b.points - a.points || b.reports - a.reports || String(a.first ?? '9999').localeCompare(String(b.first ?? '9999')) || a.id - b.id)
    .slice(0, limit);
}

/** Ticket numbers a commit message cites: "ticket 37", "tickets 51-57", "tickets 12 and 13", "#21". */
export function citedTickets(message) {
  const out = new Set();
  for (const m of String(message).matchAll(/\btickets?\s+((?:#?\d+(?:\s*(?:-|to|,|and|&)\s*#?\d+)*))/gi)) {
    for (const part of m[1].split(/\s*(?:,|and|&)\s*/i)) {
      const range = /^#?(\d+)\s*(?:-|to)\s*#?(\d+)$/i.exec(part.trim());
      if (range) { for (let n = Number(range[1]); n <= Math.min(Number(range[2]), Number(range[1]) + 50); n++) out.add(n); continue; }
      const one = /^#?(\d+)$/.exec(part.trim());
      if (one) out.add(Number(one[1]));
    }
  }
  for (const m of String(message).matchAll(/(?:^|[\s(,])#(\d{1,4})\b/g)) out.add(Number(m[1]));
  return [...out].sort((a, b) => a - b);
}

/** Commits on main in each repo that cite a ticket: {ticket: ["game abc1234 subject", ...]}. */
export function candidates(repos = defaultRepos()) {
  const out = {};
  for (const [name, dir] of repos) {
    let log = '';
    try { log = execFileSync('git', ['-C', dir, 'log', 'main', '--format=%x1e%h%x1f%s%x1f%b'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); } catch { continue; }
    for (const entry of log.split('\x1e').slice(1)) {
      const [sha, subject, body] = entry.split('\x1f');
      for (const n of citedTickets(`${subject}\n${body}`)) (out[n] ||= []).push(`${name} ${sha} ${subject.trim()}`);
    }
  }
  return out;
}

function defaultRepos() {
  return [['game', GAME_DIR], ...(HAS_SITE ? [['site', SITE_DIR]] : []), ...(HAS_SERVER ? [['server', SERVER_DIR]] : [])];
}

/** The cookies in a Netscape jar (curl -c) that a host is sent, as a Cookie header. */
export function cookieHeader(jar, host) {
  const pairs = [];
  for (const raw of String(jar).split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#HttpOnly_')) line = line.slice('#HttpOnly_'.length);
    else if (line.startsWith('#')) continue;
    const f = line.split('\t');
    if (f.length < 7) continue;
    const domain = f[0].replace(/^\./, '').toLowerCase();
    if (host === domain || host.endsWith(`.${domain}`)) pairs.push(`${f[5]}=${f[6]}`);
  }
  return pairs.join('; ');
}

/** Whether a site may be written to without --live: only a *.localhost one. */
export function isLocal(site) {
  try { const h = new URL(site).hostname; return h === 'localhost' || h.endsWith('.localhost'); } catch { return false; }
}

// —— The site ——

async function client(args) {
  const site = String(args.site || '').replace(/\/$/, '');
  if (!/^https?:\/\//.test(site)) throw new Error('--site=https://… is needed');
  if (args.jar) {
    const cookie = cookieHeader(readFileSync(resolve(args.jar), 'utf8'), new URL(site).hostname);
    const nonce = args['nonce-file'] ? readFileSync(resolve(args['nonce-file']), 'utf8').trim() : '';
    if (!cookie || !/^[0-9a-f]{10}$/.test(nonce)) throw new Error('the jar has no cookies for that site, or the nonce file holds no nonce');
    return {
      site,
      async rest(method, route, body) {
        const res = await fetch(`${site}/wp-json${route}`, { method, headers: { cookie, 'x-wp-nonce': nonce, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch { data = text; }
        if (!res.ok) throw Object.assign(new Error(`${method} ${route}: ${res.status} ${typeof data === 'string' ? data.slice(0, 160) : data?.message || ''}`), { status: res.status });
        return data;
      },
    };
  }
  const { Minn } = await import('../changelog/to-minn.mjs');
  const minn = new Minn(site);
  await minn.signIn(process.env.MINN_USER || 'admin', process.env.MINN_PASS || '');
  return { site, rest: (m, r, b) => minn.rest(m, r, b).catch((e) => { throw Object.assign(e, { status: Number(/: (\d{3}) /.exec(e.message)?.[1]) || 0 }); }) };
}

/**
 * Every ticket in admin/tickets, a page at a time (site 3c79b40: the list holds TicketStore::LIST_MAX,
 * 200, from `offset`, with `more` while a later page holds some and `total`). Pages until more is false,
 * so no report past the first 200 is missed. A site from before paging ignores offset and sends no
 * total: then the first page is all there is to read, with a warning. A ticket on two pages (the list
 * moved between reads) is kept once. `rest(method, route)` as client()'s.
 * @returns {Promise<{ tickets: object[], total: number|null, pages: number, paged: boolean }>}
 */
export async function readAllTickets(rest, { warn = (m) => console.warn(m), maxPages = 500 } = {}) {
  const tickets = [];
  const seen = new Set();
  let total = null;
  let pages = 0;
  for (let offset = 0; pages < maxPages;) {
    const page = await rest('GET', `/groddle/v1/admin/tickets?status=all${offset ? `&offset=${offset}` : ''}`);
    pages += 1;
    const rows = Array.isArray(page?.tickets) ? page.tickets : [];
    let added = 0;
    for (const t of rows) {
      if (seen.has(t?.id)) continue;
      seen.add(t?.id);
      tickets.push(t);
      added += 1;
    }
    if (Number.isFinite(page?.total)) total = page.total;
    if (!page?.more) return { tickets, total, pages, paged: total !== null };
    if (total === null) {
      warn('the site has more tickets than one list holds and does not page admin/tickets (no total, no offset): only the first page was read');
      return { tickets, total, pages, paged: false };
    }
    if (!rows.length || !added) {
      warn(`admin/tickets sent no new tickets at offset ${offset}: stopped with ${tickets.length} of ${total}`);
      return { tickets, total, pages, paged: true };
    }
    offset += rows.length;
  }
  warn(`stopped after ${maxPages} pages of admin/tickets`);
  return { tickets, total, pages, paged: total !== null };
}

/** #2329: extract explicit report/ticket #N references (never board/forum/refs.db IDs). */
export function extractReportIds(text) {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const bare = /^#(\d{1,7})(?:\s*\([^)]*\))?$/.exec(s);
  if (bare) return [Number(bare[1])];
  const out = [];
  for (const g of s.matchAll(/\b(?:report|ticket)s?\s*#(\d{1,7})(?:\s*(?:,|&|and|\/)\s*#(\d{1,7}))*/gi)) {
    for (const m of g[0].matchAll(/#(\d{1,7})\b/g)) out.push(Number(m[1]));
  }
  return out;
}

/** #2329: read built Cove ideas mapped by report ticket id (gracefully empty if file absent). */
function readBuiltIdeaTickets(ideasPath) {
  const byTicket = new Map();
  if (!ideasPath || !existsSync(ideasPath)) return byTicket;
  try {
    const doc = JSON.parse(readFileSync(ideasPath, 'utf8'));
    const list = Array.isArray(doc?.ideas) ? doc.ideas : Array.isArray(doc) ? doc : [];
    for (const idea of list) {
      if (String(idea?.status || '') !== 'built') continue;
      for (const src of Array.isArray(idea.sources) ? idea.sources : []) {
        for (const tid of extractReportIds(src)) {
          const arr = byTicket.get(tid) || [];
          arr.push({ id: idea.id, title: idea.title || '', outcome: idea.outcome || '' });
          byTicket.set(tid, arr);
        }
      }
    }
  } catch { /* optional local helper */ }
  return byTicket;
}

/** #2329: read rl.py ledger provenance (coveredBy, commits, release, summary) if sqlite3 + ledger exist. */
function readLedgerProvenance(ledgerPath) {
  const out = new Map();
  if (!ledgerPath || !existsSync(ledgerPath)) return out;
  try {
    const reps = JSON.parse(execFileSync('sqlite3', ['-json', ledgerPath, 'SELECT ticket, state, commits, release, summary FROM reports'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }) || '[]');
    for (const r of reps) out.set(Number(r.ticket), { state: r.state || '', commits: r.commits || '', release: r.release || '', summary: r.summary || '', coveredBy: null });
    const replies = JSON.parse(execFileSync('sqlite3', ['-json', ledgerPath, 'SELECT ticket, covers FROM replies'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }) || '[]');
    for (const rp of replies) {
      const mainId = Number(rp.ticket);
      let cov = [];
      try { cov = JSON.parse(rp.covers || '[]'); } catch { cov = []; }
      for (const cid of Array.isArray(cov) ? cov : []) {
        const n = Number(cid);
        if (n > 0 && n !== mainId) {
          const cur = out.get(n) || { state: '', commits: '', release: '', summary: '', coveredBy: null };
          cur.coveredBy = mainId;
          out.set(n, cur);
        }
      }
    }
  } catch { /* optional local helper */ }
  return out;
}

async function read(args) {
  const out = resolve(args.out || '.');
  const api = await client(args);
  const list = await readAllTickets((m, r, b) => api.rest(m, r, b));
  if (list.total !== null && list.tickets.length < list.total) console.warn(`read ${list.tickets.length} of the site's ${list.total} tickets`);
  const creditsById = new Map();
  const unscoredById = new Map();
  let hasServerCredits = true;
  try {
    const cr = await api.rest('GET', '/groddle/v1/admin/credits');
    for (const c of cr.credits || []) creditsById.set(c.ticket, c);
    for (const u of cr.unscored || []) unscoredById.set(u.id, u);
  } catch (e) {
    if (e.status !== 404) throw e;
    hasServerCredits = false;
    console.warn('the site has no report credits yet (admin/credits 404): every closed or answered report counts as unscored');
  }
  const researchRoot = resolve(GAME_DIR, '..', 'research');
  const builtByTicket = readBuiltIdeaTickets(args.ideas ? resolve(args.ideas) : join(researchRoot, 'ideas', 'ideas.json'));
  const ledgerByTicket = readLedgerProvenance(args.ledger ? resolve(args.ledger) : join(researchRoot, 'reports', 'ledger.sqlite'));
  const threads = [];
  const skipped = [];
  const metaByTicket = new Map();
  for (const t of list.tickets) {
    if (!SCORABLE.includes(t.status)) continue;
    if (EXCLUDED.includes(t.player?.id)) { skipped.push({ ticket: t.id, player: t.player, why: 'one of Austin\'s own accounts' }); continue; }
    if (t.unread) { skipped.push({ ticket: t.id, player: t.player, why: 'has news nobody has read; read it in the console first' }); continue; }
    const existing = creditsById.get(t.id) || null;
    const isUnscored = !hasServerCredits || unscoredById.has(t.id) || !existing;
    const builtIdeas = builtByTicket.get(t.id) || [];
    const needsIdeaRescore = !isUnscored && builtIdeas.length > 0 && existing.points === 0;
    if (!isUnscored && !needsIdeaRescore) continue;
    const r = await api.rest('GET', `/groddle/v1/admin/tickets/${t.id}`);
    threads.push({ ticket: r.ticket, messages: r.messages.map((m) => ({ author: m.author, at: m.at, body: m.body })), context: { street: r.context?.streetName || '', build: r.context?.build || '' } });
    const existingItems = unscoredById.get(t.id)?.items || existing?.items || [];
    const waitingItem = existingItems.find((it) => it.kind === '');
    const zeroItem = existingItems.length === 1 && existingItems[0].points === 0 ? existingItems[0] : null;
    let action = 'create';
    let itemId = null;
    if (waitingItem) { action = 'update_item'; itemId = waitingItem.id; }
    else if (needsIdeaRescore && zeroItem) { action = 'update_item'; itemId = zeroItem.id; }
    else if (needsIdeaRescore) { action = 'add_item'; }
    metaByTicket.set(t.id, { action, itemId, existingItems, builtIdeas, ledger: ledgerByTicket.get(t.id) || null });
  }
  const cites = candidates();
  const proposals = threads.map(({ ticket: t }) => {
    const m = metaByTicket.get(t.id) || {};
    return {
      ticket: t.id, player: t.player, status: t.status, subject: t.subject, createdAt: t.createdAt,
      action: m.action || 'create',
      ...(m.itemId !== null && m.itemId !== undefined ? { itemId: m.itemId } : {}),
      kind: null, points: null, items: [], reason: '', refs: [], candidates: cites[t.id] || [],
      ...(m.existingItems?.length ? { existingItems: m.existingItems } : {}),
      ...(m.builtIdeas?.length ? { builtIdeas: m.builtIdeas } : {}),
      ...(m.ledger ? { ledger: m.ledger } : {}),
    };
  });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'tickets.json'), `${JSON.stringify({ source: api.site, read_at: new Date().toISOString(), threads }, null, 1)}\n`);
  writeFileSync(join(out, 'proposals.json'), `${JSON.stringify({ version: 1, source: api.site, read_at: new Date().toISOString(), rubric: RUBRIC, proposals, skipped }, null, 1)}\n`);
  console.log(`${threads.length} reports to score (${proposals.filter((p) => p.action !== 'create').length} rescore/waiting), ${skipped.length} skipped, ${creditsById.size} scored already: ${join(out, 'proposals.json')}`);
}

function load(file) {
  const doc = JSON.parse(readFileSync(resolve(file), 'utf8'));
  if (doc?.version !== 1 || !Array.isArray(doc.proposals)) throw new Error(`${file} is not a proposals file (version 1)`);
  return doc;
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const proposalKind = (p) => Array.isArray(p?.scores) ? p.scores.map((s) => s.kind || 'waiting').join(' + ') : (p.kind ?? '');
const proposalReason = (p) => Array.isArray(p?.scores) ? p.scores.map((s) => s.reason).join(' / ') : (p.reason ?? '');
const proposalRefs = (p) => Array.isArray(p?.scores) ? [...new Set(p.scores.flatMap((s) => s.refs || []))] : (p.refs || []);
const proposalKindList = (proposals) => proposals.flatMap((p) => (Array.isArray(p?.scores) ? p.scores.map((s) => s.kind || 'waiting') : [p.kind]));

/** The proposals as a table for review: each report, then the board as it would stand, then the notes. */
export function proposalsMarkdown(doc) {
  const rows = [...doc.proposals].sort((a, b) => a.ticket - b.ticket);
  const lines = [`# Report credits: proposals`, '', `From ${doc.source || 'a site'}, read ${doc.read_at || ''}. Nothing is saved until \`credits.mjs apply\` runs with Austin's OK.`, '',
    '| Ticket | Player | Points | Kind | Reason | Refs |', '|---|---|---|---|---|---|',
    ...rows.map((p) => `| ${p.ticket} | ${cell(p.player?.name)} | ${p.points} | ${cell(proposalKind(p))} | ${cell(proposalReason(p))} | ${cell(proposalRefs(p).join(', '))} |`)];
  const board = rank(totalsFrom(doc.proposals), Infinity);
  lines.push('', '## The board as it would stand', '', '| Rank | Player | Points | Reports that led to a change | First such report |', '|---|---|---|---|---|',
    ...board.map((t, i) => `| ${i + 1} | ${cell(t.name)} (${t.id}) | ${t.points} | ${t.reports} | ${t.first ?? ''} |`));
  const allKinds = proposalKindList(doc.proposals);
  const kinds = Object.keys(KINDS).map((k) => `${k} ${allKinds.filter((x) => x === k).length}`).join(', ');
  lines.push('', `Kinds: ${kinds}.`);
  if (doc.skipped?.length) lines.push('', '## Skipped', '', ...doc.skipped.map((s) => `- ${s.ticket} (${cell(s.player?.name)}): ${cell(s.why)}`));
  if (doc.notes?.length) lines.push('', '## Judgement calls', '', ...doc.notes.map((n) => `- ${cell(n)}`));
  return `${lines.join('\n')}\n`;
}

function check(args) {
  const doc = load(args.proposals);
  let bad = 0;
  const seen = new Set();
  for (const p of doc.proposals) {
    const problems = proposalProblems(p);
    if (seen.has(p.ticket)) problems.push('scored twice');
    seen.add(p.ticket);
    if (problems.length) { bad++; console.log(`#${p.ticket}: ${problems.join('; ')}`); }
  }
  const board = rank(totalsFrom(doc.proposals));
  const allKinds = proposalKindList(doc.proposals);
  const kinds = Object.fromEntries(Object.keys(KINDS).map((k) => [k, allKinds.filter((x) => x === k).length]));
  console.log(`${doc.proposals.length} proposals, ${bad} with problems; ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  board.forEach((t, i) => console.log(`${i + 1}. ${t.name} (${t.id}): ${t.points} points, ${t.reports} reports, first ${t.first}`));
  if (args.md) { writeFileSync(resolve(args.md), proposalsMarkdown(doc)); console.log(`wrote ${resolve(args.md)}`); }
  if (bad) process.exitCode = 1;
}

function toItemBody(s) {
  const k = s.kind ?? '';
  return {
    kind: k,
    ...(k === '' ? {} : { points: KINDS[k] ?? s.points }),
    reason: s.reason,
    refs: s.refs || [],
    ...(typeof s.lab_tested === 'boolean' ? { lab_tested: s.lab_tested } : {}),
    ...(typeof s.shown === 'boolean' ? { shown: s.shown } : {}),
    by: 'agent',
  };
}

async function apply(args) {
  const doc = load(args.proposals);
  const site = String(args.site || '');
  if (!isLocal(site) && !args.live) throw new Error(`${site} is not a *.localhost site: add --live, and only with Austin's OK`);
  const bad = doc.proposals.filter((p) => proposalProblems(p).length);
  if (bad.length) throw new Error(`fix these first (check): ${bad.map((p) => `#${p.ticket}`).join(', ')}`);
  const api = await client(args);
  let done = 0;
  for (const p of doc.proposals) {
    let there;
    try { there = await api.rest('GET', `/groddle/v1/admin/tickets/${p.ticket}/credit`); } catch (e) {
      if (e.status === 404) { console.log(`#${p.ticket}: not on ${api.site}, skipped`); continue; }
      throw e;
    }
    if (there.ticket.subject !== p.subject || there.ticket.player.id !== p.player.id) {
      console.log(`#${p.ticket}: on ${api.site} it is another report ("${there.ticket.subject}" from ${there.ticket.player.name}), skipped`);
      continue;
    }
    const existingItems = Array.isArray(there.items) ? there.items : [];
    const action = p.action || 'create';
    if (action === 'update_item') {
      const target = existingItems.find((it) => it.id === p.itemId) || (existingItems.length === 1 ? existingItems[0] : null);
      if (!target) { console.log(`#${p.ticket}: item ${p.itemId} not found, skipped`); continue; }
      if (target.points > 0 && !args['force-rescore']) { console.log(`#${p.ticket}: item ${target.id} already has +${target.points} pts, skipped (pass --force-rescore to override)`); continue; }
      const itemBody = toItemBody(Array.isArray(p.scores) ? p.scores[0] : p);
      if (!args.yes) { console.log(`#${p.ticket}: would PUT /credit/items/${target.id} ${JSON.stringify(itemBody)}`); continue; }
      await api.rest('PUT', `/groddle/v1/admin/tickets/${p.ticket}/credit/items/${target.id}`, itemBody);
      done++;
      continue;
    }
    if (action === 'add_item') {
      const list = Array.isArray(p.scores) ? p.scores : [p];
      for (const s of list) {
        const itemBody = toItemBody(s);
        if (!args.yes) { console.log(`#${p.ticket}: would POST /credit/items ${JSON.stringify(itemBody)}`); continue; }
        await api.rest('POST', `/groddle/v1/admin/tickets/${p.ticket}/credit/items`, itemBody);
      }
      if (args.yes) done++;
      continue;
    }
    if (existingItems.length > 0 && p.scores) {
      console.log(`#${p.ticket}: already scored (${existingItems.length} items), skipped`);
      continue;
    }
    const body = p.scores
      ? { items: p.scores.map(toItemBody), by: 'agent' }
      : (existingItems.length === 0 ? { items: [toItemBody(p)], by: 'agent' } : { kind: p.kind, points: p.points, reason: p.reason, refs: p.refs, ...(typeof p.lab_tested === 'boolean' ? { lab_tested: p.lab_tested } : {}), by: 'agent' });
    if (!args.yes) { console.log(`#${p.ticket}: would PUT ${JSON.stringify(body)}`); continue; }
    await api.rest('PUT', `/groddle/v1/admin/tickets/${p.ticket}/credit`, body);
    done++;
  }
  console.log(args.yes ? `scored ${done} reports on ${api.site}` : 'dry run: add --yes to save them');
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
  if (cmd === 'read') return read(args);
  if (cmd === 'check') return check(args);
  if (cmd === 'apply') return apply(args);
  console.log('usage: node tools/reports/credits.mjs read|check|apply …  (see the comment at the top)');
  process.exitCode = 2;
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
