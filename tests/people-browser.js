/**
 * The real People window (Buddies and Groups) in the game, for browser tests: the solo page, with a made-up
 * site and realtime connection, so nothing leaves this computer. `site` holds the answers and hears the calls.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LONG = 'The Extremely Long Named Beans';

export function fakeSite() {
  const group = (id, name, extra = {}) => ({ id, name, description: '', mode: 'public', members: 9, role: 'member', ...extra });
  return {
    calls: [],
    groups: [
      group(7, 'Zebra Club', { description: 'Stripes, snacks and Saturday hall parties. New Glitches welcome.', members: 14, role: 'admin', hall: { job: '694', street: 'Archimedes Acres' } }),
      group(12, LONG, { description: 'A very long description that goes on for some time, about beans, bean trees, and the people who pet them.', mode: 'private', members: 6, role: 'officer' }),
    ],
    found: [group(7, 'Zebra Club', { members: 14, member: true }), group(4, 'Hooch Hounds', { description: 'Brewing.', members: 38 })],
    invites: [{ id: 9, name: 'Piggy Society', description: 'For anyone who has ever hugged a pig.', mode: 'private', members: 9, invitedBy: { id: 4, name: 'Moss' } }],
    people: [{ id: 1, name: 'Ada', role: 'admin' }, { id: 2, name: 'Pebble', role: 'officer' }, { id: 5, name: 'Hazelnut Underbridge', role: 'member' }],
    list() {
      return { max: 20, groups: this.groups, invites: this.invites, channels: { global: true, help: true, trade: false, silenced: [] }, watch: { token: 'g.t', expiresIn: 3600 } };
    },
    answer(method, path, body) {
      this.calls.push({ method, path, body });
      if (path === 'buddies') return { limit: 1000, buddies: [{ id: 2, name: 'Pebble', mutual: true }, { id: 4, name: 'Moss', mutual: true }, { id: 6, name: 'Yarrow Thistlewick', mutual: false }], reverse: [{ id: 5, name: 'Hazelnut Underbridge', new: true }], ignoring: [{ id: 3, name: 'Grump' }], watch: { token: 't.s', expiresIn: 3600 } };
      if (path === 'groups') return this.list();
      if (path.startsWith('groups/search')) return { groups: this.found };
      const one = /^groups\/(\d+)$/.exec(path);
      if (!one) return {};
      const g = this.groups.find((x) => x.id === Number(one[1])) || {};
      if (method === 'PUT') {
        for (const k of ['name', 'description', 'mode']) if (body?.[k] !== undefined) g[k] = body[k];
        this.found = this.found.filter((f) => f.id !== g.id || g.mode === 'public');
      }
      return { ...g, people: this.people };
    },
  };
}

/** The lines this change needs in files it does not own, until they are in (each entry { file, old, new }). */
function patched(file, text) {
  const hooks = join(root, '../research/ideas/build-2026-12-24/hooks/people-groups.json');
  if (!existsSync(hooks)) return text;
  return JSON.parse(readFileSync(hooks, 'utf8')).filter((h) => h.repo === 'spike' && h.file === file && !text.includes(h.new)).reduce((t, h) => t.replace(h.old, () => h.new), text);
}

/** Opens the game with the two features running over `site`; `client` calls reach the page's made-up connection. */
export async function openPeoplePage(ctx, base, site, query = '') {
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  for (const file of ['public/game.js', 'public/js/window-stack.js', 'public/js/minn-account.js']) {
    await page.route((u) => u.href.startsWith(base) && u.pathname.endsWith(file.slice(6)), (r) => {
      let body = patched(file, readFileSync(join(root, file), 'utf8'));
      if (file === 'public/game.js') body = body.replace('\nconst engine = {', '\nconst engine = globalThis.__engine = {');
      return r.fulfill({ status: 200, contentType: 'text/javascript', body });
    });
  }
  await page.route('**/wp-json/groddle/v1/**', (r) => {
    const q = r.request();
    const path = q.url().split('/groddle/v1/')[1];
    let body = null;
    try { body = q.postDataJSON(); } catch { /* none */ }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(site.answer(q.method(), path, body)) });
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('groddle-play-device', 'qa-game');
    globalThis.GRODDLE_MP_BOOT = globalThis.GRODDLE_MP_BOOT || { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
  });
  await page.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&seasonnotice=off${query.includes("timedemo") ? "" : "&timedemo=day"}${query}`);
  await page.waitForFunction(() => globalThis.__engine?.started && globalThis.__engine.panelShell, null, { timeout: 45_000 });
  const index = readFileSync(join(root, 'public/js/features/index.js'), 'utf8');
  const urls = ['buddies', 'groups'].map((n) => index.match(new RegExp(`\\./(${n}-feature\\.js\\?v=\\w+)`))[1]);
  await page.evaluate(async (files) => {
    const listeners = new Map();
    const client = {
      state: 'online', me: { id: 1, name: 'Ada' }, players: [{ id: 8, name: 'Juniper' }], sent: [],
      on(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); return () => listeners.get(t).delete(fn); },
      send(t, p = {}) { this.sent.push({ t, ...p }); return true; },
      msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    };
    const real = globalThis.__engine;
    const engine = new Proxy(real, {
      get(o, k) {
        if (k === 'mode') return 'multiplayer';
        if (k === 'query') return (hook, ...a) => (hook === 'realtimeClient' ? client : ['imReady', 'canVisitHomes'].includes(hook) ? true : real.query(hook, ...a));
        return Reflect.get(o, k, o);
      },
    });
    const at = document.querySelector('script[src*="game.js"]')?.src || location.href;
    const [b, g] = await Promise.all(files.map((f) => import(new URL(`js/features/${f}`, at).href)));
    b.buddiesFeature.onTick(16, 0, engine);
    g.groupsFeature.onTick(16, 0, engine);
    globalThis.__people = { client, engine };
  }, urls);
  await page.waitForFunction(() => globalThis.groddleGroups && globalThis.groddleBuddies, null, { timeout: 10_000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => globalThis.__people.client.msg({ t: 'buddies_status', online: [{ id: 2, name: 'Pebble', street: '' }, { id: 4, name: 'Moss', street: '' }] }));
  return page;
}

/** Opens a tab of the window as the Menu does. */
export const openTab = (page, tab) => page.evaluate((t) => (t === 'groups' ? globalThis.groddleGroups.openPanel() : (globalThis.groddleBuddies.openPanel || globalThis.groddleBuddies.open)()), tab);

/** Open a group's ... menu. Scrolled to first: a scroll closes an open menu, and its event comes a frame late. */
export async function openMore(page, id) {
  const button = page.locator(`[data-group-more="${id}"]`);
  await button.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await button.click();
}
