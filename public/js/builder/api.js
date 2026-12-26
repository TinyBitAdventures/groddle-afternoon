/**
 * LEVEL BUILDER: the site's builder routes (groddle-afternoon-site src/AdminBuilder.php) with the
 * session's REST nonce, as the console calls its routes (console/console.js createApi). Used by the
 * editor (/console/builder/) and the play-test (js/builder/draft-play.js). Every error keeps the
 * site's {code, message, data:{status, ...}} as err.code, err.message, err.status, err.data.
 *
 * createMapsApi is the same client for players (community maps, phase A): the groddle/v1/maps/
 * routes (site src/PlayerMaps.php) with the session's nonce, never an admin route or a builder key.
 * The same methods with the admin routes' bodies and answers, plus me() and archive(); the server
 * picks a draft's id; shipped streets come from the game's own assets/streets/index.json. Phase A+
 * (scratchpad maps-art-share) adds upload() (a player's own art into their map, through the
 * admin builder's intake checks; intake() is the same call, so the editor's one path serves both),
 * share() (Shared with testers, on or off) and shared() (the maps shared with testers).
 */

const ROOT = '/wp-json/groddle/v1/';

/** The site's address for a path (root-absolute against the page's origin, never its <base>). */
function siteUrl(path) {
  const origin = globalThis.location?.origin || '';
  return `${origin}${path}`;
}

/** One REST caller with the session's nonce (refreshed once on a stale-nonce 403). */
function restCaller(fetchImpl) {
  let nonce = '';
  async function fresh() {
    const r = await fetchImpl(siteUrl('/wp-admin/admin-ajax.php?action=rest-nonce'), { credentials: 'same-origin', cache: 'no-store' });
    const t = (await r.text()).trim();
    nonce = r.ok && /^[0-9a-f]{10}$/.test(t) ? t : '';
    return nonce;
  }
  async function call(path, { method = 'GET', body, headers = {} } = {}, retried = false) {
    if (!nonce) await fresh();
    const r = await fetchImpl(siteUrl(`${ROOT}${path}`), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      // Signed out there is no nonce, and an empty one is refused (403) where none at all is a guest: a guest plays shared maps.
      headers: { ...(nonce ? { 'X-WP-Nonce': nonce } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 304) return { notModified: true, etag: r.headers.get('ETag') };
    const data = await r.json().catch(() => null);
    if (r.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && !retried) {
      await fresh();
      return call(path, { method, body, headers }, true);
    }
    if (!r.ok) {
      throw Object.assign(new Error(data?.message || 'That did not work. Try again in a moment.'), { status: r.status, code: data?.code || '', data: data?.data || {} });
    }
    const etag = r.headers.get('ETag');
    return etag && data && typeof data === 'object' ? Object.assign(data, { [ETAG]: etag }) : data;
  }
  return call;
}

export function createBuilderApi({ fetchImpl = (...a) => globalThis.fetch(...a) } = {}) {
  const call = restCaller(fetchImpl);
  const draftPath = (id) => `admin/builder/drafts/${encodeURIComponent(id)}`;
  return {
    call,
    drafts: () => call('admin/builder/drafts').then((r) => r.drafts || []),
    /** A new draft; `hub` is a new hub ({id, name, isNew, map}) or an existing one ({id, name}). */
    create: (id, title, hub = null) => call('admin/builder/drafts', { method: 'POST', body: hub ? { id, title, hub } : { id, title } }),
    /** The draft { zone, rev }, or null when `etag` is still its rev (304). */
    async draft(id, { etag } = {}) {
      const r = await call(draftPath(id), { headers: etag ? { 'If-None-Match': `"${etag}"` } : {} });
      if (r?.notModified) return null;
      const zone = r;
      delete zone[ETAG];
      return { zone, rev: zone.rev | 0 };
    },
    ops: (id, rev, ops, note = '') => call(`${draftPath(id)}/ops`, { method: 'POST', body: { ops, note }, headers: { 'If-Match': `"${rev}"` } }),
    play: (id) => call(`${draftPath(id)}/play`),
    /** New art through intake (spec 9.1): {report, asset, op}; a refusal throws with data.report. */
    intake: (body) => call('admin/builder/assets', { method: 'POST', body }),
    /** The shipped street index as the console has it: [{tsid, label, hub}]. */
    streets: () => call('admin/streets').then((r) => r.streets || []),
    /** The signed-in character's look only (site PlayerMaps me/look, #1551): {signedIn, appearance, patchHoodie}. */
    look: () => call('me/look'),
  };
}

/** PURE: the shipped street list ([{tsid, label, hub, hubId}], by name) from assets/streets/index.json, less any `unlisted`. */
export function streetRows(index) {
  return Object.entries(index?.streets || {})
    .filter(([, r]) => r && r.file && !r.unlisted)
    .map(([tsid, r]) => ({ tsid, label: String(r.label || tsid), hub: String(r.hubName || ''), hubId: String(r.hubId ?? '') }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.tsid.localeCompare(b.tsid));
}

/** The game's street index, read relative to the page (the shell has <base href="/">), keyed as data. */
async function fetchStreetIndex(fetchImpl) {
  const keyed = globalThis.groddleDataUrl;
  const path = typeof keyed === 'function' ? keyed('assets/streets/index.json') : 'assets/streets/index.json';
  const r = await fetchImpl(new URL(path, globalThis.document?.baseURI || siteUrl('/')).href, { credentials: 'same-origin' });
  return r.ok ? r.json() : { streets: {} };
}

/**
 * The players' client: the same shape as createBuilderApi over groddle/v1/maps/.
 * @param {{ fetchImpl?: typeof fetch, streetIndex?: () => Promise<object> }} opts streetIndex: the
 *   parsed assets/streets/index.json (the editor passes street-loader's ensureStreetIndex).
 */
export function createMapsApi({ fetchImpl = (...a) => globalThis.fetch(...a), streetIndex = null } = {}) {
  const call = restCaller(fetchImpl);
  const draftPath = (id) => `maps/drafts/${encodeURIComponent(id)}`;
  return {
    call,
    /** { enabled, allowed, drafts, maxDrafts, limits }: whether this player may make maps, and the quota. */
    me: () => call('maps/me'),
    drafts: () => call('maps/drafts').then((r) => r.drafts || []),
    /**
     * A new draft (the server picks its id, m<user id>-<6 hex>): create({ title, template?, fork? }),
     * or the admin client's create(id, title), whose id is not sent. Answers the new zone.
     */
    create(first, title) {
      const src = first && typeof first === 'object' ? first : { title };
      const body = { title: String(src.title || '').trim() };
      if (src.template) body.template = String(src.template);
      if (src.fork) body.fork = String(src.fork);
      return call('maps/drafts', { method: 'POST', body }).then((zone) => {
        if (zone && typeof zone === 'object') delete zone[ETAG];
        return zone;
      });
    },
    async draft(id, { etag } = {}) {
      const r = await call(draftPath(id), { headers: etag ? { 'If-None-Match': `"${etag}"` } : {} });
      if (r?.notModified) return null;
      const zone = r;
      delete zone[ETAG];
      return { zone, rev: zone.rev | 0 };
    },
    /**
     * The admin ops route's answers, with one more: 403 maps_op_not_allowed {op, reason} (the
     * player allowlist) is thrown as a refusal for good (status 422, httpStatus 403), so the draft
     * session keeps the ops aside as it does for 422 rather than sending them again and again.
     */
    ops: (id, rev, ops, note = '') => call(`${draftPath(id)}/ops`, { method: 'POST', body: { ops, note }, headers: { 'If-Match': `"${rev}"` } }).catch((err) => {
      if (err?.code === 'maps_op_not_allowed') Object.assign(err, { status: 422, httpStatus: 403 });
      throw err;
    }),
    archive: (id) => call(`${draftPath(id)}/archive`, { method: 'POST' }),
    /**
     * The map's versions (site MapVersions): { id, version, versions: [{n, name, note, at, streets, main,
     * newest}], max, next (what a new one is called unless said), changed }. Each change answers the same: keepVersion adds made; changeVersion(id, n, what, body) with what
     * 'note' ({ note }), 'main', 'remove' or 'draft' ({ rev }: put it back in the draft, adds rev).
     */
    versions: (id) => call(`${draftPath(id)}/versions`),
    keepVersion: (id, { note = '', name = '', rev } = {}) => call(`${draftPath(id)}/versions`, { method: 'POST', body: { note, name, rev } }),
    changeVersion: (id, n, what, body = {}) => call(`${draftPath(id)}/versions/${n}/${what}`, { method: 'POST', body }),
    play: (id) => call(`${draftPath(id)}/play`),
    /**
     * A player's own art into their map (phase A+): POST maps/drafts/{id}/art {name, file2, file3?,
     * cc0: true, tool?, prompt?, inputs?, role?}, run through the intake's checks exactly as the admin
     * builder's. Answers {report, asset, op, kept, name, usage}: name is the stored gz_u<id>_<name>,
     * op the asset.set to send through ops. A refusal throws: 422 builder_asset_refused with
     * err.data.report (which check, and why), 413 maps_art_quota {usage}, 400 maps_art_cc0, ...
     */
    upload: (id, body) => call(`${draftPath(id)}/art`, { method: 'POST', body }),
    /** The editor's upload path (the admin client's intake(body) with body.draft): the same call. */
    intake(body) {
      const { draft, ...rest } = body || {};
      return this.upload(draft, rest);
    },
    /** The map's uploads and what counts: {art: [{name, label, sha256, w, h, bytes, url, placed}], usage: {pieces, bytes}, artPieces, artMB}. */
    art: (id) => call(`${draftPath(id)}/art`),
    /** Shared with testers, on or off: POST maps/drafts/{id}/share or /unshare -> {id, shared, sharedAt}. */
    share: (id, shared) => call(`${draftPath(id)}/${shared ? 'share' : 'unshare'}`, { method: 'POST' }),
    /**
     * Propose for Ur (#1551), on or off: POST maps/drafts/{id}/propose or /withdraw -> {id, ur:
     * {state: proposed|accepted|declined|null, proposedAt, decidedAt}}. A shared map of the player's own only.
     */
    propose: (id, on) => call(`${draftPath(id)}/${on ? 'propose' : 'withdraw'}`, { method: 'POST' }),
    /** The signed-in character's look only (site PlayerMaps me/look, #1551): {signedIn, appearance, patchHoodie}. */
    look: () => call('me/look'),
    /** Entrances on Ur's streets, an administrator's (site MapGates): { gates: [{map, tsid, x, y, scale, flip, title, shared, picture}] }. */
    gates: () => call('admin/maps/gates'),
    setGate: (body) => call('admin/maps/gates', { method: 'POST', body }),
    /** The maps shared with testers, newest first: [{id, title, author: {id, name}, basedOn, streets: [{key, tsid, label}], updatedAt}]. */
    shared: () => call('maps/shared').then((r) => (Array.isArray(r?.maps) ? r.maps : [])),
    /** The shipped streets, for "Start from a street": [{tsid, label, hub, hubId}]. */
    streets: async () => streetRows(await (streetIndex ? streetIndex() : fetchStreetIndex(fetchImpl))),
  };
}

const ETAG = Symbol('etag');
