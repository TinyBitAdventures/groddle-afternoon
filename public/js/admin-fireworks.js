/**
 * Admin on-demand fireworks (/fireworks in Local chat): fires Happy New Ur style sparkles and
 * fireworks for everyone on your current street (/fireworks) or everyone online (/fireworks all).
 *
 * Multiplayer administrators only: the site's groddle/v1/admin/fireworks (src/AdminFireworks.php,
 * manage_options) checks permission before anything else, logs the action, and calls the realtime
 * server's signed POST /ws?call=fireworks (new_ur.go). Non-admins get the ordinary "Unknown command"
 * line so players never learn /fireworks is there.
 */

export const FIREWORKS_TEXT = Object.freeze({
  solo: 'Fireworks with /fireworks are not available in solo.',
  usage: 'Use /fireworks for this street, or /fireworks all for everyone online.',
  noStreet: 'Stand on a street first, or use /fireworks all for everyone online.',
  offline: 'The Groddle site is not answering. Try again in a moment.',
  failed: 'Those fireworks did not go off. Try again in a moment.',
});

/** The arguments of a /fireworks line ('' for none), or null when the line is not /fireworks. */
export function parseFireworks(text) {
  const m = /^\/fireworks(?:\s+([\s\S]*))?$/i.exec(String(text || '').trim());
  return m ? (m[1] || '').trim().replace(/\s+/g, ' ') : null;
}

/**
 * What a /fireworks line asks for:
 *   { kind: 'street', tsid }  /fireworks or /fireworks here
 *   { kind: 'all' }           /fireworks all
 *   { kind: 'error', line }   invalid args or no current street
 */
export function planFireworks(args, engine) {
  const a = String(args || '').trim().toLowerCase();
  if (a === 'all' || a === 'everyone' || a === 'world') {
    return { kind: 'all' };
  }
  if (a === '' || a === 'here' || a === 'street') {
    const tsid = String(engine?.streetTsid || '').trim();
    if (!tsid || !/^[A-Za-z0-9_-]{1,32}$/.test(tsid)) {
      return { kind: 'error', line: FIREWORKS_TEXT.noStreet };
    }
    return { kind: 'street', tsid };
  }
  return { kind: 'error', line: FIREWORKS_TEXT.usage };
}

/** The site route's address under the page's base (the site root). */
export function fireworksRoute(baseUri) {
  return new URL('wp-json/groddle/v1/admin/fireworks', baseUri).href;
}

/**
 * Runs one /fireworks line. deps: { engine, fetch, baseUri, nonce, nonceUrl, say(line), unknown() }.
 * Resolves to an outcome string for QA and tests.
 */
export async function runFireworksCommand(args, deps) {
  const { engine, say, unknown } = deps;
  const call = siteCaller(deps);
  // Check admin permission before validating arguments so non-admins never discover /fireworks.
  const check = await call('GET');
  if (check.status === 401 || check.status === 403) {
    unknown();
    return 'refused';
  }
  if (!check.ok) {
    say(check.status === 0 ? FIREWORKS_TEXT.offline : FIREWORKS_TEXT.failed);
    return 'check-failed';
  }
  const plan = planFireworks(args, engine);
  if (plan.kind === 'error') {
    say(plan.line);
    return 'error';
  }
  const body = plan.kind === 'all'
    ? { scope: 'all', party: true }
    : { scope: 'street', tsid: plan.tsid, party: true };
  const r = await call('POST', body);
  if (r.status === 401 || r.status === 403) {
    unknown();
    return 'refused';
  }
  if (!r.ok) {
    say(r.status === 0 ? FIREWORKS_TEXT.offline : (typeof r.data?.message === 'string' && r.data.message) || FIREWORKS_TEXT.failed);
    return `${plan.kind}:${r.data?.code || r.status}`;
  }
  say(String(r.data?.text || ''));
  return `${plan.kind}:${r.data?.delivery || 'done'}`;
}

function siteCaller({ fetch: fetchFn, baseUri, nonce: given = '', nonceUrl = '' }) {
  let nonce = /^[0-9a-f]{10}$/.test(String(given)) ? String(given) : '';
  const url = fireworksRoute(baseUri);
  async function fresh() {
    if (!nonceUrl) return false;
    try {
      const res = await fetchFn(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* offline */ }
    return false;
  }
  return async function call(method, body) {
    if (!nonce) await fresh();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let res;
      try {
        res = await fetchFn(url, {
          method,
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { ...(nonce ? { 'X-WP-Nonce': nonce } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch {
        return { status: 0, ok: false, data: null };
      }
      const next = res.headers?.get?.('X-WP-Nonce');
      if (next && /^[0-9a-f]{10}$/.test(next)) nonce = next;
      const data = await res.json().catch(() => null);
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && await fresh()) continue;
      return { status: res.status, ok: res.ok, data };
    }
    return { status: 0, ok: false, data: null };
  };
}
