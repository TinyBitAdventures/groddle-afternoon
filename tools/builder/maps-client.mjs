/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md): the CLI's maps mode talks to a
 * player's own maps through the same groddle/v1/maps/ routes the map maker uses (site
 * src/PlayerMaps.php), with a map key instead of the session:
 *
 *   Authorization: Bearer gmk_<...>
 *
 * A player makes the key in /maps/make/ (Agent access; js/builder/editor-agent-access.js). It is
 * shown once, never expires, and stops working when it is revoked or the player leaves the tester
 * list. The key comes from the environment only (GRODDLE_MAP_KEY, or the variable --map-key-env
 * names): never from the command line, a file in the repo or the state file.
 *
 * The client has the builder client's call(method, path, opts) (cli.mjs createClient), so the CLI's
 * draft target (GET drafts/{id}, POST drafts/{id}/ops with If-Match, rebuilt on a 409) runs over it
 * unchanged. Paths are relative to /groddle/v1/maps. A 429 (maps_rate) waits its Retry-After and
 * tries again, up to three times.
 */

/** The routes' root, under /wp-json. */
export const MAPS_ROUTE = '/groddle/v1/maps';
/** A map key's prefix (site: stored hashed, like builder keys). */
export const MAP_KEY_PREFIX = 'gmk_';
/** The environment variable the key comes from unless --map-key-env names another. */
export const MAP_KEY_ENV = 'GRODDLE_MAP_KEY';
/** The environment variable naming the site when --site is left out. */
export const MAP_SITE_ENV = 'GRODDLE_MAP_SITE';
/** How many times a rate-limited call waits and tries again. */
export const RATE_RETRIES = 3;

/** PURE: whether a string looks like a map key (gmk_ and at least 16 more url-safe characters). */
export function isMapKey(text) {
  return typeof text === 'string' && /^gmk_[A-Za-z0-9_-]{16,200}$/.test(text.trim());
}

/** PURE: a key shown with its secret hidden ("gmk_abcd...wxyz"), for messages. */
export function maskKey(text) {
  const t = String(text || '').trim();
  return t.length > 12 ? `${t.slice(0, 8)}...${t.slice(-4)}` : 'gmk_...';
}

/**
 * PURE: maps mode's settings from the flags and the environment, or null when the CLI is in builder
 * mode: maps mode is on with --site <url> (or GRODDLE_MAP_SITE set). The key is read from the
 * variable --map-key-env names (default GRODDLE_MAP_KEY).
 */
export function mapsSettings(flags = {}, env = {}) {
  const site = typeof flags.site === 'string' ? flags.site : env[MAP_SITE_ENV] || '';
  if (!site) return null;
  const keyEnv = typeof flags['map-key-env'] === 'string' ? flags['map-key-env'] : MAP_KEY_ENV;
  const key = String(env[keyEnv] || '').trim();
  return { url: site.replace(/\/+$/, ''), key, keyEnv };
}

/**
 * The maps client: call(method, path, { query, body, headers, raw }) answers { data, res }, or
 * throws makeError(message, { code, status, data }) with the site's {code, message, data}.
 */
export function createMapsClient({ url, key, keyEnv = MAP_KEY_ENV, fetchImpl = globalThis.fetch, wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), makeError }) {
  const fail = (message, extra) => {
    throw makeError(message, extra);
  };
  async function call(method, path, { query = null, body = undefined, headers = {}, raw = false } = {}) {
    if (!key) fail(`No map key. Make one in the map maker (Agent access) and put it in the environment as ${keyEnv}.`, { code: 'maps_no_key' });
    if (!isMapKey(key)) fail(`${keyEnv} does not hold a map key (they start ${MAP_KEY_PREFIX}).`, { code: 'maps_bad_key' });
    const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString() : '';
    const text = body === undefined ? undefined : JSON.stringify(body);
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetchImpl(`${url}/wp-json${MAPS_ROUTE}${path}${qs ? `?${qs}` : ''}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
          ...(text === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: text,
      }).catch((e) => fail(`Could not reach ${url}: ${e.cause?.code || e.message}`, { code: 'maps_unreachable' }));
      if (raw && res.ok) return res;
      const data = await res.json().catch(() => null);
      if (res.status === 429 && attempt < RATE_RETRIES) {
        const after = Number(res.headers.get('retry-after')) || Number(data?.data?.retryAfter) || 5;
        await wait(Math.min(after, 120));
        continue;
      }
      if (!res.ok) fail(data?.message || `${method} ${path} answered ${res.status}.`, { code: data?.code || `http_${res.status}`, status: res.status, data: data?.data || null });
      return { data, res };
    }
  }
  return { call, maps: true, url };
}
