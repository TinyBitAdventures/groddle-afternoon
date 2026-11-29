/**
 * COMMUNITY MAPS, agent access: a stand-in for the site's keyed groddle/v1/maps/ routes (site
 * src/PlayerMaps.php), for the agent-style end-to-end test (tests/maps-agent-keys.test.js) and the
 * readme's route check. Plain Node http on 127.0.0.1, one player (user 7, "Zz Ada") with one map key.
 * The map work is the game's own: ops.js applies the batches, player-mode.js playerRefusal is the
 * allowlist, validate.js checks with the community profile, and the play bundle is the fixture's.
 *
 * It answers what PlayerMaps.php's header says the keyed routes answer (and the readme for agents,
 * docs/maps/agents.md, repeats): a bearer key in Authorization or X-Groddle-Map-Key (401
 * maps_key_refused {reason} without a live one), If-Match on ops (428, 409 with data.rev), the art
 * upload with "dedicateCC0": true (400 maps_art_cc0 otherwise), maps/guide, and
 * maps/drafts/{id}/validate's 501 maps_validate_local {how, context} (the validator runs on the
 * agent's machine). share, unshare and maps/keys answer a key 403 maps_key_scope, as on the site.
 */
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { applyOps, OP_NAMES } from '../../../public/js/builder/ops.js?v=27c7796f';
import { playerRefusal } from '../../../public/js/builder/player-mode.js?v=d8c05d60';
import { PLAYER_LIMITS } from '../../../public/js/builder/limits.js?v=f8eb9de1';
import { playBundle } from '../builder/community-map.mjs';

export const MOCK_USER = Object.freeze({ id: 7, name: 'Zz Ada' });
export const MOCK_KEY_ID = '0123456789abcdef';
export const MOCK_KEY = `gmk_${MOCK_KEY_ID}_${'A1b2C3d4E5'.repeat(4)}xyz`;

/** The routes the stand-in answers: "METHOD path" with {id} for a map id (the readme names these). */
export const MOCK_ROUTES = Object.freeze([
  'GET /me', 'GET /drafts', 'POST /drafts', 'GET /drafts/{id}', 'POST /drafts/{id}/ops', 'POST /drafts/{id}/archive',
  'POST /drafts/{id}/art', 'GET /drafts/{id}/art', 'GET /drafts/{id}/play', 'POST /drafts/{id}/validate',
  'GET /shared', 'GET /guide',
]);

/** PURE: a PNG's or WebP's pixel size, or null. */
export function pictureSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) };
    }
    if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

/** The stand-in site. start() answers its base url; stop() closes it. seen: every request. */
export function createMockMapsSite() {
  const drafts = new Map();
  const art = new Map(); // id -> [{name, sha256, w, h, bytes}]
  const seen = [];
  let server = null;
  let base = '';

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };
  const fail = (res, status, code, message, data = {}) => send(res, status, { code, message, data: { status, ...data } });
  const row = (z) => ({ id: z.id, title: z.title, rev: z.rev, state: z.state || 'draft', streets: z.streets.map((s) => ({ key: s.key, tsid: s.street.tsid, label: s.street.label })), hub: z.hub, owner: MOCK_USER.id, basedOn: null, shared: false, updatedAt: '2026-11-29T12:00:00Z' });
  const mine = () => [...drafts.values()].filter((z) => z.state !== 'archived');
  const usage = (id) => {
    const list = art.get(id) || [];
    return { pieces: list.length, bytes: list.reduce((n, a) => n + a.bytes, 0) };
  };

  async function handle(req, res) {
    const url = new URL(req.url, base);
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const body = raw ? JSON.parse(raw) : {};
    const m = /^\/wp-json\/groddle\/v1\/maps(\/.*)$/.exec(url.pathname);
    seen.push({ method: req.method, path: m ? m[1] : url.pathname, auth: req.headers.authorization || '', ifMatch: req.headers['if-match'] || '', body });
    if (!m) return fail(res, 404, 'rest_no_route', 'No route.');
    const token = /^Bearer\s+(.+)$/.exec(String(req.headers.authorization || ''))?.[1] || String(req.headers['x-groddle-map-key'] || '');
    if (token !== MOCK_KEY) return fail(res, 401, 'maps_key_refused', 'That map key does not work. Make a new one in the map maker.', { reason: /^gmk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}$/.test(token) ? 'unknown' : 'shape' });
    const path = m[1];
    const parts = path.split('/').filter(Boolean);
    const id = parts[0] === 'drafts' ? parts[1] : null;
    const z = id ? drafts.get(id) : null;
    if (id && (!z || z.state === 'archived')) return fail(res, 404, 'maps_not_found', 'No such map.');
    const route = `${req.method} /${parts.map((p, i) => (i === 1 && parts[0] === 'drafts' ? '{id}' : p)).join('/')}`;

    switch (route) {
      case 'GET /me':
        return send(res, 200, { enabled: true, allowed: true, reason: null, drafts: mine().map(row), maxDrafts: 5, limits: PLAYER_LIMITS, hubId: '899', key: { id: MOCK_KEY_ID } });
      case 'GET /drafts':
        return send(res, 200, { drafts: mine().map(row), maxDrafts: 5 });
      case 'POST /drafts': {
        const title = String(body.title || '').trim();
        if (!title || title.length > 48) return fail(res, 400, 'maps_bad_title', 'Give the map a title of up to 48 characters, with no rude words.');
        if (mine().length >= 5) return fail(res, 429, 'maps_quota', 'You have 5 maps.');
        const nid = `m${MOCK_USER.id}-${randomBytes(3).toString('hex')}`;
        const zone = { format: 'groddle-zone/1', id: nid, title, rev: 1, hub: { id: '899', name: title }, streets: [], edits: [], assets: {} };
        drafts.set(nid, zone);
        return send(res, 201, zone, { ETag: '"1"' });
      }
      case 'GET /drafts/{id}':
        return send(res, 200, z, { ETag: `"${z.rev}"` });
      case 'POST /drafts/{id}/ops': {
        const want = String(req.headers['if-match'] || '').replace(/"/g, '');
        if (!want) return fail(res, 428, 'builder_rev_required', 'Send If-Match with the map\'s rev.');
        if (Number(want) !== z.rev) return fail(res, 409, 'builder_rev_conflict', 'The map changed.', { rev: z.rev });
        const ops = body.ops;
        if (!Array.isArray(ops) || !ops.length) return fail(res, 422, 'builder_invalid', 'No ops.', { op: 0, reason: 'empty' });
        if (ops.length > PLAYER_LIMITS.opsPerBatch) return fail(res, 413, 'builder_too_large', 'Too many ops.');
        const why = playerRefusal(ops, z);
        if (why) return fail(res, 403, 'maps_op_not_allowed', why, { op: 0, reason: why });
        const work = JSON.parse(JSON.stringify(z));
        let changed;
        try {
          changed = applyOps(work, ops).changed;
        } catch (e) {
          return fail(res, 422, 'builder_invalid', e.message, { op: e.index, reason: e.code });
        }
        work.rev = z.rev + 1;
        drafts.set(z.id, work);
        return send(res, 200, { rev: work.rev, changed }, { ETag: `"${work.rev}"` });
      }
      case 'POST /drafts/{id}/archive':
        z.state = 'archived';
        return send(res, 200, { id: z.id, state: 'archived' });
      case 'POST /drafts/{id}/art': {
        if (body.dedicateCC0 !== true) return fail(res, 400, 'maps_art_cc0', 'Only CC0 art can go in a map: send "dedicateCC0": true.');
        const part = String(body.name || '');
        if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(part)) return fail(res, 400, 'maps_art_bad_name', 'Name the art with lowercase words joined by _.');
        const file = Buffer.from(String(body.file2 || ''), 'base64');
        const size = pictureSize(file);
        if (!size) return fail(res, 422, 'builder_asset_refused', 'That is not a PNG or WebP.', { report: { ok: false, findings: [{ code: 'format', severity: 'refuse' }] } });
        const name = `gz_u${MOCK_USER.id}_${part}`;
        const sha256 = createHash('sha256').update(file).digest('hex');
        const list = art.get(z.id) || [];
        if (!list.some((a) => a.name === name)) list.push({ name, sha256, ...size, bytes: file.length });
        art.set(z.id, list);
        const asset = { origin: 'player', licence: 'CC0-1.0', author: MOCK_USER.name, source: MOCK_USER.name, sha256, w: size.w, h: size.h, intake: `in-${sha256.slice(0, 16)}`, ...(body.tool ? { tool: body.tool } : {}), ...(body.prompt ? { prompt: body.prompt } : {}) };
        return send(res, 201, { report: { ok: true, findings: [] }, asset, op: { op: 'asset.set', name, asset }, kept: true, name, usage: usage(z.id) });
      }
      case 'GET /drafts/{id}/art':
        return send(res, 200, { art: (art.get(z.id) || []).map((a) => ({ ...a, label: a.name.replace(/^gz_u\d+_/, ''), url: `/maps-art/${z.id}/${a.sha256}`, placed: Boolean(z.assets[a.name]) })), usage: usage(z.id), artPieces: PLAYER_LIMITS.artPieces, artMB: PLAYER_LIMITS.artMB });
      case 'GET /drafts/{id}/play': {
        const b = playBundle(z);
        for (const a of art.get(z.id) || []) if (z.assets[a.name]) b.art[a.name] = { sha256: a.sha256, url: `/maps-art/${z.id}/${a.sha256}` };
        return send(res, 200, b);
      }
      case 'POST /drafts/{id}/validate':
        return fail(res, 501, 'maps_validate_local', 'Validate this map on your machine with the game\'s validator.', {
          how: 'node tools/builder/cli.mjs --site <url> validate',
          context: { rev: z.rev, profile: 'community', owner: MOCK_USER.id, artUsage: usage(z.id), basedOn: null, ownLabels: [] },
        });
      case 'GET /shared':
        return send(res, 200, { maps: [] });
      case 'GET /guide':
        return send(res, 200, { format: 'groddle-maps-guide/1', readme: `${base}/maps/agents.md`, limits: PLAYER_LIMITS, maxDrafts: 5, hubId: '899', ops: OP_NAMES.map((op) => ({ op, allowed: !['edit.add', 'edit.remove', 'hub.set', 'hubmap.set'].includes(op) })) });
      default:
        if (parts[0] === 'keys' || route === 'POST /drafts/{id}/share' || route === 'POST /drafts/{id}/unshare') return fail(res, 403, 'maps_key_scope', 'The player does that in the map maker, never with a key.');
        return fail(res, 404, 'rest_no_route', `No route ${route}.`);
    }
  }

  return {
    seen,
    drafts,
    art,
    async start() {
      server = createServer((req, res) => handle(req, res).catch((e) => fail(res, 500, 'mock_error', e.message)));
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      base = `http://127.0.0.1:${server.address().port}`;
      return base;
    },
    stop: () => new Promise((r) => (server ? server.close(r) : r())),
  };
}
