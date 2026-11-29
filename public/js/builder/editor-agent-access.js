/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md; Austin 2026-11-29: "allow testers
 * ability to activate an auth token and be able to communicate directly with the editor via API"):
 * the map maker's Agent access panel at /maps/make/ (js/builder/editor.js mounts it in player mode).
 *
 * A player makes a map key here, gives it to their AI agent, and points the agent at the readme
 * (/maps/agents/ for people, /maps/agents.md for agents; docs/maps/agents.md in the game repo). The
 * agent then works on the player's own maps through the groddle/v1/maps/ routes with
 * `Authorization: Bearer <key>`. The site's half is src/MapKeys.php (session only, never a key):
 *
 *   GET  maps/keys              {keys: [Key], active: Key|null}
 *   POST maps/keys              201 {key: Key, token: "gmk_<16 hex>_<43>", revoked: [<id>]}: the token
 *                               is in this answer and nowhere else; one active key a player, so a new
 *                               key revokes the one before ("Make a new key" is this call again)
 *   POST maps/keys/{id}/revoke  {id, state: "revoked", revokedAt}
 *   Key: {id, createdAt, lastUsedAt|null, revokedAt|null, state: "active"|"revoked"}
 *
 * Keys never expire (Austin 2026-11-29). The panel shows the token once, with Copy; closing the
 * panel drops it from the page. It lists the active key's made and last used times, and Revoke.
 *
 * ctx: { el, btn, root, bar, api (createMapsApi: its call(path, init) is the session's REST caller), say, failed, now? }.
 */

/** The readme for people, and the same text for agents. */
export const README_PAGE = '/maps/agents/';
export const README_MD = '/maps/agents.md';

/** The key routes over the maps client's session caller (never a key: the site refuses one). */
export function keyApi(api) {
  return {
    list: () => api.call('maps/keys'),
    make: () => api.call('maps/keys', { method: 'POST' }),
    revoke: (id) => api.call(`maps/keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  };
}

/** PURE: the active key from GET maps/keys's answer (its `active`, else the first active row), or null. */
export function activeKey(answer) {
  if (answer?.active && answer.active.state !== 'revoked') return answer.active;
  const rows = Array.isArray(answer?.keys) ? answer.keys : [];
  return rows.find((k) => k && k.state === 'active' && !k.revokedAt) || null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** PURE: a time the site gave (ISO 8601, or unix seconds) as milliseconds, or null. */
export function whenMs(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e11 ? value * 1000 : value;
  const t = Date.parse(String(value));
  return Number.isFinite(t) ? t : null;
}

/** PURE: "29 Nov 2026" for a time (in UTC, so tests and players agree on the day it shows). */
export function dayWords(ms) {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** PURE: how long ago, in plain words ("just now", "5 minutes ago", "3 days ago", else the day). */
export function agoWords(ms, now) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} days ago`;
  return `on ${dayWords(ms)}`;
}

/** PURE: the panel's line for a key: "Made 29 Nov 2026. Last used 5 minutes ago." / "Never used yet." */
export function keyWords(key, now = Date.now()) {
  if (!key) return 'No key yet. Make one to let an AI agent work on your maps.';
  const made = whenMs(key.createdAt);
  const used = whenMs(key.lastUsedAt);
  return `${made ? `Made ${dayWords(made)}.` : 'Made.'} ${used ? `Last used ${agoWords(used, now)}.` : 'Never used yet.'}`;
}

/** PURE: the token, if the make answer holds a well-formed one. */
export function tokenOf(answer) {
  const t = String(answer?.token || '');
  return /^gmk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}$/.test(t) ? t : '';
}

export function mountAgentAccess(ctx) {
  const { el, btn, root, api, say, failed } = ctx;
  const keys = keyApi(api);
  const now = () => (typeof ctx.now === 'function' ? ctx.now() : Date.now());
  let current = null;

  const openBtn = btn('Agent access', { 'data-builder-agent-open': '', 'aria-haspopup': 'dialog', title: 'Let an AI agent build in your maps with a key' });
  ctx.bar.querySelector('.builder-bar-group')?.append(openBtn);

  const status = el('p', { class: 'builder-sub', 'data-builder-agent-status': '', role: 'status', 'aria-live': 'polite' });
  const tokenField = el('input', { type: 'text', readonly: true, class: 'builder-agent-token', 'aria-label': 'Your new map key', spellcheck: 'false', autocomplete: 'off', 'data-builder-agent-token': '' });
  const copyBtn = btn('Copy', { class: 'builder-btn builder-primary', 'data-builder-agent-copy': '' });
  const tokenNote = el('p', { class: 'builder-sub builder-agent-once', text: 'This key is shown once. Copy it now and give it to your agent privately, like a password. If you lose it, make a new one.' });
  const tokenBox = el('div', { class: 'builder-agent-new', hidden: true, 'data-builder-agent-new': '' },
    el('div', { class: 'builder-agent-row' }, tokenField, copyBtn), tokenNote);
  const makeBtn = btn('Make a key', { class: 'builder-btn builder-primary', 'data-builder-agent-make': '' });
  const revokeBtn = btn('Revoke', { 'data-builder-agent-revoke': '', hidden: true, title: 'The key stops working at once' });
  const dialog = el('dialog', { class: 'builder-dialog builder-agent', 'aria-labelledby': 'builder-agent-title', 'data-builder-agent-dialog': '' },
    el('h2', { id: 'builder-agent-title', text: 'Agent access' }),
    el('p', { class: 'builder-sub', text: 'A map key lets an AI agent work on your maps for you: make maps, lay out streets, upload art you may share as CC0, check them and send you a link to play. It cannot touch anyone else\'s maps, share your maps, or make keys.' }),
    el('p', { class: 'builder-sub' }, 'Point your agent at ', el('a', { href: README_MD, target: '_blank', rel: 'noopener', 'data-builder-agent-readme': '' }, 'the readme for agents'), ' (', el('a', { href: README_PAGE, target: '_blank', rel: 'noopener' }, 'as a page'), ').'),
    status,
    tokenBox,
    el('div', { class: 'builder-row' }, el('span', { class: 'builder-agent-actions' }, makeBtn, revokeBtn), el('button', { type: 'button', class: 'builder-btn', text: 'Close', 'data-builder-agent-close': '', onclick: () => { hideToken(); dialog.close(); } })));
  root.append(dialog);

  function draw() {
    status.textContent = keyWords(current, now());
    makeBtn.textContent = current ? 'Make a new key' : 'Make a key';
    makeBtn.title = current ? 'A new key replaces the one you have: the old one stops working at once' : 'A key that never expires, until you revoke it';
    revokeBtn.hidden = !current;
  }
  function hideToken() {
    tokenField.value = '';
    tokenBox.hidden = true;
  }
  async function load() {
    status.textContent = 'Looking for your key...';
    try {
      current = activeKey(await keys.list());
    } catch (err) {
      status.textContent = err?.message || 'Your key did not load.';
      return null;
    }
    draw();
    return current;
  }

  openBtn.addEventListener('click', () => {
    hideToken();
    dialog.showModal();
    load();
  });
  dialog.addEventListener('close', hideToken);

  makeBtn.addEventListener('click', async () => {
    if (current && !globalThis.confirm('Make a new key? The key you have now stops working at once.')) return;
    makeBtn.disabled = true;
    try {
      const answer = await keys.make();
      const token = tokenOf(answer);
      current = answer?.key || null;
      draw();
      if (token) {
        tokenField.value = token;
        tokenBox.hidden = false;
        tokenField.focus();
        tokenField.select();
      } else {
        status.textContent = 'The key was made but did not arrive. Make a new one.';
      }
    } catch (err) { failed(err); status.textContent = err?.message || 'That did not work.'; }
    makeBtn.disabled = false;
  });

  copyBtn.addEventListener('click', async () => {
    const t = tokenField.value;
    if (!t) return;
    try {
      await globalThis.navigator.clipboard.writeText(t);
      say('Key copied. Give it to your agent privately.');
      copyBtn.textContent = 'Copied';
    } catch {
      tokenField.select();
      say('Copy did not work here: the key is selected, so press Control+C (or Command+C).');
    }
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 2000);
  });

  revokeBtn.addEventListener('click', async () => {
    if (!current) return;
    if (!globalThis.confirm('Revoke your key? Any agent using it stops at once.')) return;
    revokeBtn.disabled = true;
    try {
      await keys.revoke(current.id);
      current = null;
      hideToken();
      draw();
      say('Your key is revoked.');
    } catch (err) { failed(err); }
    revokeBtn.disabled = false;
  });

  return { dialog, open: () => openBtn.click(), load, button: openBtn };
}
