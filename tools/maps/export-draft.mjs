#!/usr/bin/env node
/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share, "The first map"): a level builder draft
 * turned into a map pack that tools/maps/import-map.mjs puts into a player's name on a site
 * (POST groddle/v1/admin/maps/import, administrators only).
 *
 *   node tools/maps/export-draft.mjs --owner <user id> --out <dir> (--draft <id> [--site <url>] | --zone <file> --art <dir>)
 *        [--title "Mount Ashomel"] [--webroot <Minn webroot>] [--json]
 *
 * Reads, never writes, the source draft: from a site's admin REST (a builder key with drafts:read,
 * as tools/builder/cli.mjs signs, or else an administrator's session on a local Minn site through a
 * one-time login link, tools/builder/admin-session.mjs, --webroot), or from a zone file and its art
 * folder (<name>.webp and <name>@1.5x.webp, as cli.mjs pull and publish --art leave them).
 *
 * The pack (packZone, pure) is the draft as a player's map:
 * - the reserved hub 899 named after the title (no hub map, not a new hub); every street's hubId
 *   and hubName, and every arm's hub_id, follow;
 * - `edits` dropped (a player's map adds no way in on a shipped street), and every arm or door
 *   that leads out of the map dropped with them (a signpost left with no arm goes too);
 * - its new art renamed into the owner's namespace, gz_<name> to gz_u<owner>_<name> (a gz_ai_
 *   piece keeps its ai_ word), in assets{} and in every deco's, effect's and creature's sprite; each row
 *   becomes a player's piece: origin player, licence CC0-1.0, its author, tool and prompt kept
 *   (the site sets the author to the owner's display name and fills the kept file's sha256 when it
 *   takes the art through intake again);
 * - no basedOn; the title from --title or the draft's.
 *
 * On disk: <out>/map.json {format, title, owner, from, zone, art: {<name>: {from, file, file3?,
 * bytes, w, h, licence, author, tool?, prompt?}}} and <out>/art/<name>.webp (+ @1.5x.webp). The
 * pack is checked here with the validator's community profile and the player limits (js/builder/limits.js); exit 1 when it has an error a site would refuse, 2 on wrong usage.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLAYER_HUB_ID, PLAYER_LIMITS } from '../../public/js/builder/limits.js?v=05ead113';
import { validateZone } from '../../public/js/builder/validate.js?v=87a29722';
import { longPictures } from '../../public/js/map-long.js?v=dbdf1f02';
import { thingsOf } from '../../public/js/map-routines.js?v=6804c889';
import { PLAYER_ART_LICENCE, PLAYER_ART_ORIGIN, isPlayerArtName } from '../../public/js/builder/player-art.js?v=51affbe7';

export const PACK_FORMAT = 'groddle-map-pack/1';

class UsageError extends Error {}

const clone = (v) => JSON.parse(JSON.stringify(v));

/** PURE: a draft's art name in the owner's namespace: gz_ai_t3_ember is gz_u1_ai_t3_ember. */
export function ownerArtName(name, owner) {
  const part = String(name).replace(/^gz_(u\d+_)?/, '');
  return `gz_u${Number(owner) | 0}_${part}`;
}

/** Every deco and effect sprite in a street, as [holder, key] pairs to read or rename. */
function spriteSlots(street) {
  const out = [];
  for (const l of street?.layers || []) for (const d of l?.decos || []) if (typeof d?.sprite === 'string') out.push(d);
  for (const e of street?.emitters || []) if (typeof e?.sprite === 'string') out.push(e);
  for (const c of [...(street?.creatures || []), ...(street?.gadgets || [])]) if (typeof c?.sprite === 'string' && c.sprite) out.push(c);
  for (const c of street?.creatures || []) out.push(...longPictures(c));
  // The things a creature hands over are drawn too (js/map-routines.js).
  for (const c of street?.creatures || []) for (const { thing } of thingsOf(c)) if (typeof thing.pic?.sprite === 'string') out.push(thing.pic);
  return out;
}

/**
 * PURE: a builder draft's zone as a player's map (see the header). Answers { zone, renamed: {old:
 * new}, dropped: { edits, arms: [{street, signpost, tsid}], doors, signposts } }.
 */
export function packZone(source, { owner, title = '' }) {
  if (!Number.isInteger(Number(owner)) || Number(owner) <= 0) throw new UsageError('--owner is the user id the map goes to (a whole number).');
  const zone = clone(source);
  const name = String(title || zone.title || '').trim();
  if (!name) throw new UsageError('The map needs a title: --title "...".');
  zone.title = name;
  const region = zone.hub?.map && Array.isArray(zone.hub.map.streets) ? zone.hub.map : null;
  zone.hub = { id: PLAYER_HUB_ID, name };
  delete zone.basedOn;
  zone.rev = 0;
  const dropped = { edits: Array.isArray(zone.edits) ? zone.edits.length : 0, arms: [], doors: [], signposts: [] };
  zone.edits = [];
  const own = new Set((zone.streets || []).map((r) => r?.street?.tsid).filter(Boolean));

  // The new art's new names.
  const renamed = {};
  for (const [n, row] of Object.entries(zone.assets || {})) {
    if (row?.origin === 'new' || row?.origin === PLAYER_ART_ORIGIN || /^gz_/.test(n)) renamed[n] = ownerArtName(n, owner);
  }
  const assets = {};
  for (const [n, row] of Object.entries(zone.assets || {})) {
    if (!renamed[n]) { assets[n] = row; continue; }
    const next = { origin: PLAYER_ART_ORIGIN, licence: PLAYER_ART_LICENCE, author: String(row?.author || '').trim() || 'unknown' };
    for (const k of ['tool', 'prompt']) if (typeof row?.[k] === 'string' && row[k].trim()) next[k] = row[k];
    for (const k of ['sha256', 'w', 'h', 'registration', 'inputs']) if (row?.[k] != null) next[k] = row[k];
    next.source = `${next.author}${next.tool ? ` with ${next.tool}` : ''}`;
    assets[renamed[n]] = next;
  }
  zone.assets = assets;
  // The region map goes along (its own streets, its own picture); exits to other hubs do not.
  if (region) {
    const { hubs, bg, ...rest } = region;
    const picture = bg && renamed[bg] ? renamed[bg] : '';
    zone.hub.map = { ...rest, ...(picture ? { bg: picture } : {}), streets: region.streets.filter((x) => own.has(x?.tsid)) };
  }

  // Its own items, badges and stations are drawn too (js/map-real.js).
  for (const k of ['items', 'badges', 'stations', 'buffs']) for (const x of zone[k] || []) if (renamed[x?.pic?.sprite]) x.pic.sprite = renamed[x.pic.sprite];
  for (const row of zone.streets || []) {
    const st = row?.street;
    if (!st) continue;
    st.hubId = PLAYER_HUB_ID;
    st.hubName = name;
    for (const slot of spriteSlots(st)) if (renamed[slot.sprite]) slot.sprite = renamed[slot.sprite];
    const posts = [];
    for (const post of st.signposts || []) {
      const keep = [];
      for (const c of post?.connects || []) {
        if (c?.tsid && own.has(c.tsid)) keep.push({ ...c, hub_id: PLAYER_HUB_ID });
        else dropped.arms.push({ street: row.key, signpost: post.id, tsid: c?.tsid || null, label: c?.label || '' });
      }
      if (keep.length) posts.push({ ...post, connects: keep });
      else dropped.signposts.push({ street: row.key, signpost: post.id });
    }
    if (Array.isArray(st.signposts)) st.signposts = posts;
    if (Array.isArray(st.doors)) {
      st.doors = st.doors.filter((d) => {
        const ok = !d?.connect?.tsid || own.has(d.connect.tsid);
        if (!ok) dropped.doors.push({ street: row.key, door: d.id, tsid: d.connect.tsid });
        return ok;
      });
      for (const d of st.doors) if (d?.connect) d.connect.hub_id = PLAYER_HUB_ID;
    }
  }
  return { zone, renamed, dropped };
}

/** PURE: the pack's art rows from the packed zone and the files found: name -> row. */
export function packArt(zone, renamed, files) {
  const back = Object.fromEntries(Object.entries(renamed).map(([o, n]) => [n, o]));
  const art = {};
  for (const [n, row] of Object.entries(zone.assets || {})) {
    if (row?.origin !== PLAYER_ART_ORIGIN) continue;
    const f = files[n];
    art[n] = {
      from: back[n] || n,
      file: f ? `art/${n}.webp` : null,
      ...(f?.three ? { file3: `art/${n}@1.5x.webp` } : {}),
      bytes: f?.bytes ?? null,
      sha256: f?.sha256 ?? null,
      w: row.w ?? null,
      h: row.h ?? null,
      licence: PLAYER_ART_LICENCE,
      author: row.author,
      ...(row.tool ? { tool: row.tool } : {}),
      ...(row.prompt ? { prompt: row.prompt } : {}),
      ...(Array.isArray(row.inputs) && row.inputs.length ? { inputs: row.inputs } : {}),
    };
  }
  return art;
}

/** PURE: what a site would refuse in a pack: its art past the limits, or missing files. */
export function packProblems(pack, limits = PLAYER_LIMITS) {
  const out = [];
  const rows = Object.entries(pack.art || {});
  if ((pack.zone?.streets || []).length > limits.streets) out.push(`${pack.zone.streets.length} streets (at most ${limits.streets}).`);
  if (rows.length > limits.artPieces) out.push(`${rows.length} pieces of art (at most ${limits.artPieces}).`);
  const bytes = rows.reduce((n, [, r]) => n + (Number(r.bytes) || 0), 0);
  if (bytes > limits.artMB * 1024 * 1024) out.push(`${(bytes / 1048576).toFixed(1)} MB of art (at most ${limits.artMB}).`);
  for (const [n, r] of rows) {
    if (!isPlayerArtName(n)) out.push(`${n} is not a player's art name (gz_u<id>_<words>).`);
    if (!r.file) out.push(`${n} (from ${r.from}) has no file.`);
  }
  return out;
}

// —— Reading the source ——

function arg(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function readFromSite({ site, draft, webroot }) {
  const { settings, createClient } = await import('../builder/cli.mjs');
  const cfg = settings();
  const url = (site || cfg.url).replace(/\/+$/, '');
  if (cfg.key && (!site || url === cfg.url)) {
    const client = createClient({ url, key: cfg.key });
    const { data: zone } = await client.call('GET', `/drafts/${encodeURIComponent(draft)}`);
    const art = async (sha, three) => {
      try {
        const res = await client.call('GET', `/drafts/${encodeURIComponent(draft)}/art/${sha}`, { query: three ? { size: '3' } : null, raw: true });
        return Buffer.from(await res.arrayBuffer());
      } catch (e) {
        if (three && e.status === 404) return null;
        throw e;
      }
    };
    return { zone, art, url };
  }
  // An administrator's session on a local Minn site (a one-time login link made on this machine).
  const root = webroot || (url === 'https://groddle.localhost' ? join(homedir(), 'Cove/Sites/groddle.localhost/public') : '');
  if (!root) throw new UsageError('No builder key for that site: give --webroot <Minn webroot> for a local one, or set GRODDLE_BUILDER_KEY.');
  const { adminSession } = await import('../builder/admin-session.mjs');
  const s = await adminSession({ webroot: root, url });
  const got = await s.call('GET', `admin/builder/drafts/${encodeURIComponent(draft)}`);
  if (got.status !== 200) throw new Error(`GET draft ${draft}: ${got.status} ${got.data?.code || ''} ${got.data?.message || ''}`);
  const art = async (sha, three) => {
    const r = await fetch(`${url}/wp-json/groddle/v1/admin/builder/drafts/${encodeURIComponent(draft)}/art/${sha}${three ? '?size=3' : ''}`, { headers: { Cookie: s.cookie(), 'X-WP-Nonce': s.nonce } });
    if (three && r.status === 404) return null;
    if (!r.ok) throw new Error(`art ${sha.slice(0, 12)}: ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  };
  return { zone: got.data, art, url };
}

function readFromFiles({ zoneFile, artDir }) {
  const zone = JSON.parse(readFileSync(resolve(zoneFile), 'utf8'));
  const dir = artDir ? resolve(artDir) : null;
  const byName = new Map();
  if (dir && existsSync(dir)) for (const f of readdirSync(dir)) byName.set(f, join(dir, f));
  const art = async (sha, three, name) => {
    for (const f of three ? [`${name}@1.5x.webp`, `${sha}@1.5x.webp`] : [`${name}.webp`, `${sha}.webp`, `${name}.png`]) {
      if (byName.has(f)) return readFileSync(byName.get(f));
    }
    return null;
  };
  return { zone, art, url: `file:${resolve(zoneFile)}` };
}

export async function main(argv = process.argv.slice(2)) {
  const owner = Number(arg(argv, 'owner'));
  const out = arg(argv, 'out');
  const draft = arg(argv, 'draft');
  const zoneFile = arg(argv, 'zone');
  if (!out || (!draft && !zoneFile)) throw new UsageError('Usage: export-draft.mjs --owner <user id> --out <dir> (--draft <id> [--site <url>] | --zone <file> --art <dir>) [--title "..."]');
  const src = draft ? await readFromSite({ site: arg(argv, 'site'), draft, webroot: arg(argv, 'webroot') }) : readFromFiles({ zoneFile, artDir: arg(argv, 'art') });
  const { zone, renamed, dropped } = packZone(src.zone, { owner, title: arg(argv, 'title') });

  const dir = resolve(out);
  mkdirSync(join(dir, 'art'), { recursive: true });
  const files = {};
  for (const [oldName, newName] of Object.entries(renamed)) {
    const row = src.zone.assets?.[oldName];
    const sha = String(row?.sha256 || '');
    const two = await src.art(sha, false, oldName);
    if (!two) continue;
    writeFileSync(join(dir, 'art', `${newName}.webp`), two);
    const three = await src.art(sha, true, oldName);
    if (three) writeFileSync(join(dir, 'art', `${newName}@1.5x.webp`), three);
    files[newName] = { bytes: two.length, sha256: createHash('sha256').update(two).digest('hex'), three: Boolean(three) };
  }
  const pack = {
    format: PACK_FORMAT,
    title: zone.title,
    owner,
    from: { url: src.url, draft: draft || src.zone.id || null, rev: Number(src.zone.rev) || null },
    zone,
    art: packArt(zone, renamed, files),
  };
  writeFileSync(join(dir, 'map.json'), `${JSON.stringify(pack, null, 1)}\n`);

  const problems = packProblems(pack);
  const { loadValidatorContext } = await import('../builder/validator-context.mjs');
  const ctx = { ...loadValidatorContext({ publish: true }), profile: 'community', owner };
  const bytes = Object.values(pack.art).reduce((n, r) => n + (Number(r.bytes) || 0), 0);
  const report = validateZone(zone, { ...ctx, artUsage: { pieces: Object.keys(pack.art).length, bytes } });
  const errors = report.findings.filter((f) => !f.waived && (f.severity === 'fatal' || f.severity === 'error'));
  const summary = {
    pack: dir,
    title: zone.title,
    owner,
    streets: zone.streets.map((r) => r.street?.label),
    art: { pieces: Object.keys(pack.art).length, mb: Math.round((bytes / 1048576) * 10) / 10, withFile: Object.values(pack.art).filter((r) => r.file).length },
    dropped,
    findings: report.counts,
    errors: errors.map((f) => `${f.rule} ${f.at}: ${f.message}`),
    problems,
  };
  return { summary, exit: problems.length || errors.length ? 1 : 0 };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().then(({ summary, exit }) => {
    if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    else {
      const s = summary;
      process.stdout.write(`${s.title} for user ${s.owner}: ${s.streets.length} streets (${s.streets.join(', ')}), ${s.art.pieces} pieces of art, ${s.art.mb} MB\n`);
      process.stdout.write(`dropped: ${s.dropped.edits} way(s) in, ${s.dropped.arms.length} arm(s) out, ${s.dropped.doors.length} door(s) out, ${s.dropped.signposts.length} empty signpost(s)\n`);
      process.stdout.write(`findings: ${s.findings.fatal} fatal, ${s.findings.error} errors, ${s.findings.warn} warnings\n`);
      for (const e of [...s.problems, ...s.errors]) process.stdout.write(`  ${e}\n`);
      process.stdout.write(`pack: ${s.pack}\n`);
    }
    process.exitCode = exit;
  }).catch((e) => {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = e instanceof UsageError ? 2 : 1;
  });
}
