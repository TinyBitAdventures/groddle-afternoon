#!/usr/bin/env node
/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share, "The first map"): puts a map pack (from
 * tools/maps/export-draft.mjs) into a player's name on a site, as one call:
 *
 *   node tools/maps/import-map.mjs --site <url> --owner <user id> <pack dir> [--share] [--webroot <dir>] [--dry-run] [--json]
 *   node tools/maps/import-map.mjs --site <url> --owner <user id> <pack dir> --into <map id> --note "..." [--first-note "..."] [--as 2.1]
 *
 * --into makes the pack that map's next version (site MapVersions) instead of a new map: a map with no
 * versions first keeps its draft as v1 (--first-note), then the draft becomes the pack and is kept with
 * --note, called --as (v2.1) or the next whole number. Its address, votes, plays, sharing and entrance stay. A piece the map holds already under the
 * same name is used again when it is the same picture; another picture needs a name of its own (v1 still
 * draws the old one), which the site refuses with builder_asset_name_taken.
 *
 * In pieces (site src/AdminMapImport.php, documented in PlayerMaps' header), so every request stays
 * under the site's 7,000,000 byte body cap (live PHP takes 8 MB a request):
 *   1. POST groddle/v1/admin/maps/import/art {owner, name, file2, file3?, tool?, prompt?, inputs?, role?}
 *      one piece at a time, through BuilderIntake as the owner's upload, kept for them in no map yet
 *      (201 kept, 200 the same picture again: safe to run twice);
 *   2. POST groddle/v1/admin/maps/import {owner, title, zone, share?}, the zone naming those pieces.
 * The site makes the map's id (m<owner>-<6 hex>), rev 1 and hub 899 named after the title; checks
 * every street with the community allowlist and BuilderOps, the zone with PLAYER_LIMITS and all its
 * art with artPieces/artMB; all or nothing. --share shares it with testers at once.
 *
 * Auth: a builder key with drafts:write and assets:write (GRODDLE_BUILDER_KEY, or
 * ~/.config/groddle/builder.env, as tools/builder/cli.mjs; signed X-Groddle-Builder), else an
 * administrator's session on a local Minn site through a one-time login link
 * (tools/builder/admin-session.mjs; --webroot, or groddle.localhost's own). On live this is a
 * release step, Austin's, never a lane's.
 *
 * Exit status: 0 imported (or --dry-run checked); 1 the site refused it; 2 wrong usage or a bad pack.
 */
import { REAL_KEYS } from '../../public/js/map-real.js?v=0f2bf7cf';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { VERSION_NAME } from '../../public/js/map-versions.js?v=98a098c9';
import { PACK_FORMAT, packProblems } from './export-draft.mjs';

class UsageError extends Error {}

const ROUTE = '/groddle/v1/admin/maps/import';
const ART_ROUTE = '/groddle/v1/admin/maps/import/art';
/** The site's body cap a request (PlayerMaps::MAX_ART_BODY). */
export const MAX_BODY = 7_000_000;

/**
 * PURE: the requests for a pack: one import/art body a piece of art, then the import body (the
 * zone's streets and assets, no art inline). Throws on a pack meant for another owner, a pack the
 * site would refuse, or a piece too big for one request.
 */
export function importRequests(pack, { owner, share = false, into = '', note = '', firstNote = '', as = '', readFile }) {
  if (pack?.format !== PACK_FORMAT) throw new UsageError(`Not a map pack (format ${JSON.stringify(pack?.format ?? null)}, want ${PACK_FORMAT}).`);
  if (Number(pack.owner) !== Number(owner)) throw new UsageError(`The pack's art is named for user ${pack.owner}; export it again with --owner ${owner}.`);
  const problems = packProblems(pack);
  if (problems.length) throw new UsageError(`The pack would be refused:\n  ${problems.join('\n  ')}`);
  const art = Object.entries(pack.art || {}).map(([name, r]) => {
    const row = { owner: Number(owner), name, ...(into ? { into } : {}), file2: readFile(r.file).toString('base64') };
    if (r.file3) row.file3 = readFile(r.file3).toString('base64');
    for (const k of ['tool', 'prompt']) if (typeof r[k] === 'string' && r[k]) row[k] = r[k];
    if (Array.isArray(r.inputs) && r.inputs.length) row.inputs = r.inputs;
    if (r.role) row.role = r.role;
    const size = JSON.stringify(row).length;
    if (size > MAX_BODY) throw new UsageError(`${name} is ${(size / 1048576).toFixed(1)} MB as a request; the site takes at most ${(MAX_BODY / 1e6).toFixed(0)} MB (send it without its 3x file, or smaller).`);
    return row;
  });
  const map = { owner: Number(owner), title: pack.title, zone: { ...(pack.zone.hub?.map ? { hub: { map: pack.zone.hub.map } } : {}), ...(pack.zone.wardrobe?.length ? { wardrobe: pack.zone.wardrobe } : {}), ...(pack.zone.proposal ? { proposal: pack.zone.proposal } : {}), ...Object.fromEntries(REAL_KEYS.filter((k) => pack.zone[k]).map((k) => [k, pack.zone[k]])), streets: pack.zone.streets, assets: pack.zone.assets } };
  if (share) map.share = true;
  if (into) Object.assign(map, { into, note, ...(firstNote ? { firstNote } : {}), ...(as ? { as: String(as) } : {}) });
  if (JSON.stringify(map).length > MAX_BODY) throw new UsageError('The zone alone is past the site\'s 7 MB a request.');
  return { art, map };
}

/** What an answer's version n is called: v2.1. */
const called = (map) => (n) => `v${map.versions?.find((v) => v.n === n)?.name ?? n}`;

function arg(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

/** A poster for the site: a builder key's signed requests, else a local administrator's session. */
async function poster(url, { webroot }) {
  const { settings } = await import('../builder/cli.mjs');
  const { signKey } = await import('../builder/sign.mjs');
  const cfg = settings();
  const send = async (route, headers, text) => {
    const res = await fetch(`${url}/wp-json${route}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: text });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  if (cfg.key && url === cfg.url) {
    return (route, body) => {
      const text = JSON.stringify(body);
      return send(route, { 'X-Groddle-Builder': signKey({ keyId: cfg.key.keyId, secret: cfg.key.secret, method: 'POST', route, query: '', body: text }) }, text);
    };
  }
  const root = webroot || (url === 'https://groddle.localhost' ? join(homedir(), 'Cove/Sites/groddle.localhost/public') : '');
  if (!root) throw new UsageError('No builder key for that site: give --webroot <Minn webroot> for a local one, or set GRODDLE_BUILDER_KEY and GRODDLE_BUILDER_URL.');
  const { adminSession } = await import('../builder/admin-session.mjs');
  const s = await adminSession({ webroot: root, url });
  return (route, body) => send(route, { Cookie: s.cookie(), 'X-WP-Nonce': s.nonce }, JSON.stringify(body));
}

export async function main(argv = process.argv.slice(2)) {
  const site = String(arg(argv, 'site') || '').replace(/\/+$/, '');
  const owner = Number(arg(argv, 'owner'));
  const flagged = new Set(['--site', '--owner', '--webroot', '--into', '--note', '--first-note', '--as']);
  const dir = argv.find((a, i) => !a.startsWith('--') && !flagged.has(argv[i - 1]));
  if (!site || !Number.isInteger(owner) || owner <= 0 || !dir) throw new UsageError('Usage: import-map.mjs --site <url> --owner <user id> <pack dir> [--share | --into <map id> --note "..." [--first-note "..."] [--as 2.1]] [--dry-run]');
  const into = argv.includes('--into') ? String(arg(argv, 'into') || '') : '';
  if (argv.includes('--into') && !/^m\d+-[0-9a-f]{4,12}$/.test(into)) throw new UsageError('--into wants a map\'s id, like m7-3fa2c1.');
  if (into && argv.includes('--share')) throw new UsageError('--into keeps the map shared or not as it is: leave --share out.');
  if (!into && ['--note', '--first-note', '--as'].some((f) => argv.includes(f))) throw new UsageError('--note, --first-note and --as go with --into.');
  const as = argv.includes('--as') ? String(arg(argv, 'as') || '') : '';
  if (argv.includes('--as') && !VERSION_NAME.test(as)) throw new UsageError('--as wants a number, like 3 or 2.1.');
  const packDir = resolve(dir);
  const file = join(packDir, 'map.json');
  if (!existsSync(file)) throw new UsageError(`No map.json in ${packDir}.`);
  const pack = JSON.parse(readFileSync(file, 'utf8'));
  const { art, map } = importRequests(pack, { owner, share: argv.includes('--share'), into, note: String(arg(argv, 'note') || ''), firstNote: String(arg(argv, 'first-note') || ''), as, readFile: (rel) => readFileSync(join(packDir, rel)) });
  const biggest = Math.max(0, ...art.map((r) => JSON.stringify(r).length));
  const summary = { site, owner, title: map.title, streets: map.zone.streets.length, art: art.length, biggestMB: Math.round((biggest / 1048576) * 10) / 10, share: Boolean(map.share), ...(into ? { into, ...(as ? { as } : {}) } : {}) };
  if (argv.includes('--dry-run')) return { summary: { ...summary, dryRun: true }, exit: 0 };
  const send = await poster(site, { webroot: arg(argv, 'webroot') });
  const sent = [];
  for (const row of art) {
    const r = await send(ART_ROUTE, row);
    if (r.status !== 201 && r.status !== 200) return { summary: { ...summary, sent, failedAt: row.name, status: r.status, code: r.data?.code || '', message: r.data?.message || '', data: r.data?.data || null }, exit: 1 };
    sent.push({ name: row.name, kept: Boolean(r.data?.kept), sha256: r.data?.sha256 || null });
  }
  const r = await send(ROUTE, map);
  if (r.status !== 201) return { summary: { ...summary, sent: sent.length, status: r.status, code: r.data?.code || '', message: r.data?.message || '', data: r.data?.data || null }, exit: 1 };
  return { summary: { ...summary, sent: sent.length, status: r.status, map: r.data }, exit: 0 };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().then(({ summary, exit }) => {
    if (process.argv.includes('--json') || exit) process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    else if (summary.dryRun) process.stdout.write(`${summary.title}: ${summary.streets} streets, ${summary.art} pieces of art (the biggest request ${summary.biggestMB} MB) for user ${summary.owner} on ${summary.site} (dry run, nothing sent)\n`);
    else if (summary.into) process.stdout.write(`${summary.map.title} (${summary.map.id}) has ${summary.map.made.map(called(summary.map)).join(' and ')} now; Play opens ${called(summary.map)(summary.map.version)}. ${summary.sent} pieces of art, ${summary.map.art?.length ?? 0} of them new\n`);
    else process.stdout.write(`${summary.map.title} is ${summary.map.id} (rev ${summary.map.rev}) for ${summary.map.owner?.name || `user ${summary.owner}`}${summary.map.shared ? ', shared with testers' : ''}: ${summary.map.art?.length ?? 0} pieces of art kept\n`);
    process.exitCode = exit;
  }).catch((e) => {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = e instanceof UsageError ? 2 : 1;
  });
}
