#!/usr/bin/env node
/**
 * #1053 refund prep (Austin 2026-12-07): once shared spacetime portal doors are live, each player
 * whose multiplayer save shows a Door Drink door they poured gets one fresh Door Drink. Before the
 * release a pour made a door only that player could see; online the save's own doors are cleared
 * on the first connect (door-drink.js retireSoloDoors keeps the count as `retired`, and `seq` stays).
 *
 * Read-only unless --apply. It reads every multiplayer save's Door Drink slice
 * (playerState.systems.features['door-drink']) and finds the players with a poured door: a door
 * still in the save, `seq` > 0 (every solo pour counts one), or `retired` > 0 (doors cleared online).
 * A bottle with fewer than three pours is no evidence: an online pour after the release does that too. The game keeps no count of potions_used:potion_chris per
 * class (achievements keep only the potion badges' group sums), so the slice is the evidence. A
 * player already given a Door Drink by an administrator since --since (wp_groddle_admin_actions, kind
 * give) or in this tool's own journal is left out, and so are the staff characters (1, 54) unless
 * --include-staff.
 *
 * The grant is the site's own administrator give (groddle-afternoon-site AdminConsole.php POST
 * groddle/v1/admin/give {"player":id,"items":[{"c":"potion_chris","n":1}]}): a settled ledger trade
 * from nobody, delivered live to an online game or on the next load, logged in the admin actions.
 *
 *   node tools/ops/door-drink-refund.mjs                       dry run against groddle.localhost
 *   node tools/ops/door-drink-refund.mjs --like='zz-%'         only accounts whose email matches
 *   node tools/ops/door-drink-refund.mjs --source=live         read the live database over SSH (deploy.env)
 *   node tools/ops/door-drink-refund.mjs --apply [--like=...]  grant, as MINN_USER / MINN_PASS or MINN_LOGIN_URL
 *
 * Options: --since=YYYY-MM-DD (admin gives counted from; default 2026-12-07), --prefix=wp_,
 * --site=<url> (default https://groddle.localhost, or https://groddleafternoon.com for live),
 * --names (print character names), --include-staff, --json (the plan as JSON).
 * Local HTTPS needs Caddy's root: NODE_EXTRA_CA_CERTS=~/.local/share/caddy/pki/authorities/local/root.crt.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOOR_DRINK = 'potion_chris';
export const STAFF_IDS = Object.freeze([1, 54]);
const LOCAL_WP = join(homedir(), 'Cove/Sites/groddle.localhost/public');

/** What a save's Door Drink slice says about pours: { poured, why[] }. */
export function doorEvidence(slice) {
  const s = slice && typeof slice === 'object' ? slice : {};
  const why = [];
  const doors = s.portals && typeof s.portals === 'object' ? Object.keys(s.portals).length : 0;
  if (doors > 0) why.push(`${doors} door${doors === 1 ? '' : 's'} in the save`);
  if (Number(s.seq) > 0) why.push(`${Math.floor(Number(s.seq))} poured (seq)`);
  if (Number(s.retired) > 0) why.push(`${Math.floor(Number(s.retired))} cleared online`);
  return { poured: why.length > 0, why };
}

/**
 * The plan from the saves' rows ({ id, email, name, slice }) and the ids already given one:
 * { grant: [{ id, name, why }], given: [...], staff: [...], unread: n, saves: n }.
 */
export function refundPlan(rows, { given = new Set(), includeStaff = false } = {}) {
  const plan = { grant: [], given: [], staff: [], unread: 0, saves: rows.length };
  for (const r of rows) {
    if (r.slice === undefined) {
      plan.unread += 1;
      continue;
    }
    const ev = doorEvidence(r.slice);
    if (!ev.poured) continue;
    const row = { id: r.id, name: r.name || '', why: ev.why };
    if (given.has(r.id)) plan.given.push(row);
    else if (!includeStaff && STAFF_IDS.includes(r.id)) plan.staff.push(row);
    else plan.grant.push(row);
  }
  plan.grant.sort((a, b) => a.id - b.id);
  return plan;
}

const hex = (h) => Buffer.from(String(h || ''), 'hex').toString('utf8');
const sqlString = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Runs SQL read-only through WP-CLI, here or on the live host. */
function query(sql, opts) {
  if (opts.source === 'live') {
    const env = Object.fromEntries(readFileSync(join(homedir(), '.config/groddle/deploy.env'), 'utf8').split('\n')
      .map((l) => l.match(/^\s*([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')]));
    if (!env.GRODDLE_KINSTA_SSH) throw new Error('no GRODDLE_KINSTA_SSH in ~/.config/groddle/deploy.env');
    return execFileSync('ssh', [...(env.GRODDLE_KINSTA_PORT ? ['-p', env.GRODDLE_KINSTA_PORT] : []), env.GRODDLE_KINSTA_SSH, 'cd ~/public && wp db query --skip-column-names'],
      { input: sql, encoding: 'utf8', timeout: 300_000, maxBuffer: 256 * 1024 * 1024 });
  }
  return execFileSync('wp', ['db', 'query', '--skip-column-names'], { cwd: opts.wp, input: sql, encoding: 'utf8', timeout: 300_000, maxBuffer: 256 * 1024 * 1024 });
}

const lines = (out) => out.split('\n').filter((l) => l.trim()).map((l) => l.split('\t'));

/** Every multiplayer save's Door Drink slice (HEX keeps the client's escaping out of it). */
export function readSaves(opts) {
  const p = opts.prefix;
  const where = opts.like ? `WHERE u.user_email LIKE ${sqlString(opts.like)}` : '';
  const sql = `SELECT s.user_id, HEX(COALESCE(u.user_email, '')), HEX(COALESCE(c.name, '')),
    HEX(COALESCE(JSON_EXTRACT(JSON_UNQUOTE(JSON_EXTRACT(s.data, '$.entries.playerState')), '$.systems.features."door-drink"'), 'null')),
    JSON_VALID(s.data)
    FROM ${p}groddle_mp_saves s LEFT JOIN ${p}users u ON u.ID = s.user_id LEFT JOIN ${p}groddle_players c ON c.user_id = s.user_id
    ${where} ORDER BY s.user_id;`;
  return lines(query(sql, opts)).map(([id, email, name, slice, valid]) => {
    let parsed;
    if (valid === '1') {
      try { parsed = JSON.parse(hex(slice)); } catch { parsed = undefined; }
    }
    return { id: Number(id), email: hex(email), name: hex(name), slice: parsed };
  });
}

/** Players an administrator already gave a Door Drink since `since`. */
export function readGiven(opts) {
  const sql = `SELECT player_user_id FROM ${opts.prefix}groddle_admin_actions WHERE kind = 'give' AND detail LIKE '%"${DOOR_DRINK}"%' AND at >= ${sqlString(`${opts.since} 00:00:00`)};`;
  return new Set(lines(query(sql, opts)).map(([id]) => Number(id)));
}

function journalPath(site) {
  return join(homedir(), '.cache/groddle/ops', `door-drink-refund-${new URL(site).hostname}.jsonl`);
}

function journalIds(site) {
  const f = journalPath(site);
  if (!existsSync(f)) return new Set();
  return new Set(readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.ok).map((r) => r.id));
}

/** The site's administrator sign-in: a password, or a login link (php minn/bin/minn login). */
async function signIn(site) {
  const { Minn } = await import('../changelog/to-minn.mjs');
  const m = new Minn(site);
  if (process.env.MINN_LOGIN_URL) {
    const res = await fetch(process.env.MINN_LOGIN_URL, { redirect: 'manual' });
    m.jar(res);
    const nonce = await fetch(`${site}/wp-admin/admin-ajax.php?action=rest-nonce`, { headers: { cookie: m.cookie() } });
    m.nonce = (await nonce.text()).trim();
    if (!/^[a-f0-9]{10}$/.test(m.nonce)) throw new Error('the login link did not sign in');
  } else {
    if (!process.env.MINN_USER || !process.env.MINN_PASS) throw new Error('--apply needs MINN_USER and MINN_PASS, or MINN_LOGIN_URL');
    await m.signIn(process.env.MINN_USER, process.env.MINN_PASS);
  }
  return m;
}

function parseArgs(argv) {
  const opts = { source: 'local', prefix: 'wp_', since: '2026-12-07', like: '', apply: false, names: false, includeStaff: false, json: false, wp: LOCAL_WP, site: '' };
  for (const a of argv) {
    const [k, v = ''] = a.replace(/^--/, '').split(/=(.*)/s);
    if (k === 'apply') opts.apply = true;
    else if (k === 'names') opts.names = true;
    else if (k === 'include-staff') opts.includeStaff = true;
    else if (k === 'json') opts.json = true;
    else if (k === 'source' && (v === 'local' || v === 'live')) opts.source = v;
    else if (k === 'prefix' && /^[A-Za-z0-9_]{1,20}$/.test(v)) opts.prefix = v;
    else if (k === 'since' && /^\d{4}-\d{2}-\d{2}$/.test(v)) opts.since = v;
    else if (k === 'like') opts.like = v;
    else if (k === 'site') opts.site = v.replace(/\/$/, '');
    else if (k === 'wp') opts.wp = v;
    else throw new Error(`unknown option ${a}`);
  }
  opts.site ||= opts.source === 'live' ? 'https://groddleafternoon.com' : 'https://groddle.localhost';
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rows = readSaves(opts);
  const given = new Set([...readGiven(opts), ...journalIds(opts.site)]);
  const plan = refundPlan(rows, { given, includeStaff: opts.includeStaff });
  const who = (r) => (opts.names && r.name ? `${r.id} ${r.name}` : String(r.id));
  if (opts.json) {
    console.log(JSON.stringify({ source: opts.source, like: opts.like || null, since: opts.since, ...plan, grant: plan.grant.map((r) => ({ ...r, name: opts.names ? r.name : undefined })) }, null, 1));
  } else {
    console.log(`Door Drink refund (#1053), ${opts.source}${opts.like ? ` (emails like ${opts.like})` : ''}: ${plan.saves} multiplayer saves read, ${plan.unread} unreadable`);
    console.log(`  to get one Door Drink: ${plan.grant.length}`);
    for (const r of plan.grant) console.log(`    ${who(r)}: ${r.why.join(', ')}`);
    console.log(`  already given one since ${opts.since}: ${plan.given.length}${plan.given.length ? ` (${plan.given.map(who).join(', ')})` : ''}`);
    console.log(`  staff left out: ${plan.staff.length}${plan.staff.length ? ` (${plan.staff.map(who).join(', ')})` : ''}`);
    console.log(`  grant: POST ${opts.site}/wp-json/groddle/v1/admin/give {"player":<id>,"items":[{"c":"${DOOR_DRINK}","n":1}]} for each, one at a time`);
  }
  if (!opts.apply) {
    console.log(opts.json ? '' : 'Dry run: nothing was written. Add --apply to grant.');
    return;
  }
  const m = await signIn(opts.site);
  const journal = journalPath(opts.site);
  mkdirSync(dirname(journal), { recursive: true });
  let ok = 0;
  for (const r of plan.grant) {
    let rec;
    try {
      const res = await m.rest('POST', '/groddle/v1/admin/give', { player: r.id, items: [{ c: DOOR_DRINK, n: 1 }] });
      rec = { id: r.id, ok: true, delivery: res?.delivery || '', at: new Date().toISOString() };
      ok += 1;
    } catch (e) {
      rec = { id: r.id, ok: false, error: String(e.message || e).slice(0, 300), at: new Date().toISOString() };
    }
    appendFileSync(journal, `${JSON.stringify(rec)}\n`);
    console.log(`  ${rec.ok ? 'gave' : 'FAILED'} ${who(r)}${rec.ok ? ` (${rec.delivery})` : `: ${rec.error}`}`);
  }
  console.log(`Gave ${ok} of ${plan.grant.length}. Journal: ${journal}`);
  if (ok !== plan.grant.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
}
