/**
 * SOCIALUI (Austin 2026-11-30, the approved mockup: "I like the proposed new UI. Let's go ahead and
 * implement with your recommendations."): one People window with Buddies and Groups tabs, and the
 * Auctions window, both built from js/ui/social-window.js.
 *
 * - The Menu keeps Buddies and Groups; each opens People on its own tab, and the drawer's Manage
 *   buddies opens the Buddies tab.
 * - One row: IM filled for an online buddy (Visit quiet), Chat filled for a group (Invite quiet);
 *   Remove, Block, Report, Leave and Cancel auction only in the row's ... menu, red, last, each
 *   asking first.
 * - Auctions keeps its own window, tabs All auctions, Sell, Your auctions.
 * - No action of the old windows is lost: each is on a row or in a row's ... menu.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page } from './social-fake-dom.js';
import { buddiesFeature } from '../public/js/features/buddies-feature.js?v=c3c86f67';
import { groupsFeature } from '../public/js/features/groups-feature.js?v=095ea3e0';
import { auctionsFeature } from '../public/js/features/auctions-feature.js?v=eb222674';

const src = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const BUDDIES = {
  limit: 1000,
  buddies: [{ id: 2, name: 'Pebble', mutual: true }, { id: 4, name: 'Moss', mutual: true }, { id: 6, name: 'Yarrow', mutual: false }],
  reverse: [{ id: 5, name: 'Hazel', new: true }],
  ignoring: [{ id: 3, name: 'Grump' }],
  watch: { token: 'tok.sig', expiresIn: 3600 },
};
const GROUPS = {
  max: 20,
  groups: [
    { id: 7, name: 'Bean Counters', description: 'Beans.', mode: 'public', members: 14, role: 'admin' },
    { id: 12, name: 'Moonlit Gardeners', description: '', mode: 'private', members: 6, role: 'member' },
  ],
  invites: [{ id: 9, name: 'Piggy Society', description: '', mode: 'private', members: 9, invitedBy: { id: 4, name: 'Moss' } }],
  channels: { global: true, help: true, trade: false, silenced: [] },
  watch: { token: 'gtok.sig', expiresIn: 3600 },
};
const NOW = Date.now();
const LISTING = (id, extra) => ({ id, c: 'cherry', n: 12, cost: 30, at: NOW - 60000, ends: NOW + 86400000, status: 'active', seller: { id: 2, name: 'Pebble' }, ...extra });
const MINE = { active: [LISTING('00000000000000a1', { mine: true, seller: { id: 1, name: 'Ada' } })], ended: [LISTING('00000000000000a2', { status: 'bought', mine: true, seller: { id: 1, name: 'Ada' }, buyer: { id: 2, name: 'Pebble' }, proceeds: 27 })], deliveries: [], listable: {} };
const BROWSE = { auctions: [LISTING('00000000000000b1')], total: 1, page: 1, per: 20, cats: [['food', 'Food']] };

function fakeClient() {
  const listeners = new Map();
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    players: [],
    sent: [],
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    emit(type, payload) { for (const fn of listeners.get(type) || []) fn(payload); },
    msg(m) { this.emit(`msg:${m.t}`, m); },
    send(kind, payload = {}) { this.sent.push({ t: kind, ...payload }); return true; },
  };
}

describe('the People window and the Auctions window (js/ui/social-window.js)', () => {
  const saved = {};
  let t;
  let client;
  let engine;
  let menu;
  const events = [];
  const posted = [];

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleBuddies', 'groddleGroups', 'groddleAuctions', 'GRODDLE_MP_BOOT', 'addEventListener', 'innerWidth', 'innerHeight']) saved[k] = globalThis[k];
    t = page();
    globalThis.document = t.doc;
    globalThis.addEventListener = () => {};
    globalThis.innerWidth = 1352;
    globalThis.innerHeight = 802;
    t.doc.documentElement = { classList: { contains: () => false } };
    menu = t.doc.createElement('div');
    menu.id = 'more-list';
    t.doc.body.append(menu);
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      posted.push(`${method} ${path}`);
      let body = {};
      if (/trade-items\.json/.test(url)) body = { items: { cherry: { name: 'Cherry', plural: 'Cherries' } }, untradeable: {} };
      else if (path === 'buddies') body = BUDDIES;
      else if (path === 'groups') body = GROUPS;
      else if (path.startsWith('groups/search')) body = { groups: [{ id: 4, name: 'Hooch Hounds', description: 'Brewing.', mode: 'public', members: 38 }, { id: 7, name: 'Bean Counters', description: 'Beans.', mode: 'public', members: 14, member: true }] };
      else if (path === 'groups/7') body = { ...GROUPS.groups[0], people: [{ id: 1, name: 'Ada', role: 'admin' }, { id: 2, name: 'Pebble', role: 'member' }] };
      else if (path === 'auctions/mine') body = MINE;
      else if (path.startsWith('auctions?')) body = BROWSE;
      else if (path === 'auctions/00000000000000a1/cancel') body = { status: 'cancelled' };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    client = fakeClient();
    engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GA5101HF7F429V5',
      pc: { level: 12, currants: 1250, imaginationUpgrades: [] },
      inv: {},
      data: {},
      query: (hook, ...args) => {
        if (hook === 'realtimeClient') return client;
        if (hook === 'imReady' || hook === 'canVisitHomes' || hook === 'auctionsReady') return true;
        if (hook === 'imOpen') { events.push(`im:${args[0]}`); return true; }
        if (hook === 'visitHome') { events.push(`visit:${args[0]}`); return true; }
        if (hook === 'auctionsOpenSeller') return auctionsFeature.auctionsOpenSeller(args[0], args[1], engine);
        return null;
      },
      setData: (k, v) => { engine.data[k] = v; },
      toast: (m) => events.push(`toast:${m}`),
      pushActivity: () => {},
      // Confirmations say Never mind, except a cancel this test asks for.
      prompt: (p) => { events.push(`prompt:${p.text}`); p.onChoice?.(/^Cancel your auction/.test(p.text) ? p.choices?.[0]?.value : false); return ''; },
      openPlayerMenu: (o) => { events.push(`playerMenu:${o.id}`); return true; },
      isPlayerMenuOpen: () => false,
      closePlayerMenu: () => {},
      mailMessages: () => [],
      save: () => {},
      updateHud: () => {},
      refreshPack: () => {},
    };
    auctionsFeature.init(engine);
    buddiesFeature.onTick(16, 0, engine);
    groupsFeature.onTick(16, 0, engine);
    auctionsFeature.onTick(16, 0, engine);
    await wait(20);
    client.msg({ t: 'buddies_status', online: [{ id: 2, name: 'Pebble', street: '' }, { id: 4, name: 'Moss', street: 'GA5101HF7F429V5' }] });
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** querySelectorAll with descendant selectors ("a b"), which the small fake DOM leaves out. */
  const all = (root, sel) => sel.trim().split(/\s+(?![^[]*\])/).reduce((roots, part) => [...new Set(roots.flatMap((r) => r.querySelectorAll(part)))], [root]);
  const one = (root, sel) => all(root, sel)[0] || null;
  const $ = (sel) => one(t.doc.body, sel);
  const $$ = (sel) => all(t.doc.body, sel);
  const shade = () => $('#people-shade');
  const tab = (id) => $(`[data-people-tab="${id}"]`);
  /** The ... menu's items for a row's more button: { label, danger, attrs } in order, separators as '-'. */
  function menuOf(btn) {
    btn.click();
    const pop = one(btn.closest('.sw-shade'), '[data-sw-menu]');
    const items = pop.children.filter((c) => c.tagName === 'BUTTON' || c.tagName === 'HR').map((c) => (c.tagName === 'HR' ? '-' : { label: c.children[0]?.textContent || c.textContent, danger: c.classList.contains('is-danger'), el: c }));
    return items;
  }
  const closeMenus = () => { for (const p of $$('[data-sw-menu]')) { p.hidden = true; } for (const b of $$('[data-sw-more][aria-expanded="true"]')) b.click(); };

  it('one People window: the Menu keeps Buddies and Groups, each opening its own tab', async () => {
    assert.ok(one(menu, '#buddies-btn') && one(menu, '#groups-btn') && one(menu, '#auctions-btn'), 'the Menu keeps all three');
    assert.equal($$('.sw-shade.people-shade').length, 1, 'one People window for both');
    one(menu, '#buddies-btn').click();
    await wait(5);
    assert.equal(shade().hidden, false);
    assert.equal(tab('buddies').getAttribute('aria-selected'), 'true');
    assert.equal(tab('groups').getAttribute('aria-selected'), 'false');
    assert.equal($('[data-buddies-panel]').hidden, false);
    assert.equal($('[data-groups-panel]').hidden, true);
    assert.equal(engine.data.peopleTab, 'buddies');
    one(menu, '#groups-btn').click();
    await wait(5);
    assert.equal(shade().hidden, false, 'the same window');
    assert.equal(tab('groups').getAttribute('aria-selected'), 'true');
    assert.equal($('[data-groups-panel]').hidden, false);
    assert.equal($('[data-buddies-panel]').hidden, true);
    assert.equal(engine.data.peopleTab, 'groups');
    // The drawer's Manage buddies opens the Buddies tab.
    globalThis.groddleBuddies.drawerView().manage();
    assert.equal(tab('buddies').getAttribute('aria-selected'), 'true');
    // The shell: title, meta line, tab counts, the footer status line with the Esc hint.
    assert.equal($('#people-title').textContent, 'People');
    assert.equal($('#people-shade [data-sw-meta]').textContent, '2 of 3 buddies online');
    assert.match(tab('buddies').textContent, /^Buddies3$/);
    assert.match(tab('groups').textContent, /^Groups2$/);
    assert.match($('#people-shade .sw-foot').textContent, /Esc to close/);
    // Clicking the tabs switches them.
    tab('groups').click();
    assert.equal($('[data-groups-panel]').hidden, false);
    tab('buddies').click();
    assert.equal($('[data-buddies-panel]').hidden, false);
  });

  it('Buddies: search and the order at the top; online rows with IM filled and Visit quiet; offline one line, no "seen"', () => {
    const panel = $('[data-buddies-panel]');
    assert.ok(one(panel, '.sw-tools [data-buddies-q]'), 'a search box in the tool bar');
    assert.deepEqual(all(panel, '[data-buddies-sort-mode]').map((b) => b.textContent.trim()), ['Online first', 'A to Z']);
    const heads = all(panel, '.sw-sh').map((h) => h.textContent.replace(/\s+/g, ' ').trim());
    assert.deepEqual(heads, ['Online 2', 'Added you 1', 'Offline 1', 'Blocked 1']);
    const pebble = one(panel, '[data-buddy="2"]');
    const im = one(pebble, '[data-buddy-im]');
    const visit = one(pebble, '[data-buddy-visit]');
    assert.ok(im.classList.contains('is-primary'), 'IM is the filled one');
    assert.ok(visit.classList.contains('is-quiet'), 'Visit is quiet');
    assert.ok(one(pebble, '.social-dot'), 'the drawer\'s green dot on the picture');
    assert.equal(one(pebble, '[data-buddy-remove]'), null, 'Remove is not on the row');
    assert.equal(one(panel, '[data-buddy="4"] [data-buddy-where]').textContent, 'Here with you');
    const yarrow = one(panel, '[data-buddy="6"]');
    assert.ok(yarrow.classList.contains('is-one'), 'an offline buddy is one line');
    assert.equal(one(yarrow, '[data-buddy-where]'), null, 'no meta line: no "Offline", no "seen N days ago"');
    assert.doesNotMatch(yarrow.textContent, /seen|ago/i);
    assert.ok(one(yarrow, '[data-buddy-im]').classList.contains('is-quiet'), 'IM is quiet for an offline buddy');
    assert.equal(one(yarrow, '.social-dot'), null);
    // The Blocked section starts folded; Un-block stays on its row.
    assert.equal(one(panel, '[data-buddies-ignoring]').hidden, true);
    assert.ok(one(panel, '[data-buddy-unignore="3"]'));
    // Search filters the list.
    const q = one(panel, '[data-buddies-q]');
    q.value = 'peb';
    q.dispatch('input');
    assert.ok(one(panel, '[data-buddy="2"]'));
    assert.equal(one(panel, '[data-buddy="4"]'), null);
    q.value = '';
    q.dispatch('input');
  });

  it('Buddies: Remove, Block and Report only in the ... menu, red, last, under a line, and each asks first', () => {
    const pebble = $('[data-buddies-panel] [data-buddy="2"]');
    const items = menuOf(one(pebble, '[data-buddy-more]'));
    const labels = items.map((i) => (i === '-' ? '-' : i.label));
    assert.deepEqual(labels.slice(-4), ['-', 'Remove from Friends', 'Block', 'Report']);
    assert.ok(labels.includes('View Auctions'));
    for (const i of items.slice(-3)) assert.equal(i.danger, true, `${i.label} is red`);
    for (const i of items.slice(0, -4)) assert.equal(i.danger, false, `${i.label} is not red`);
    events.length = 0;
    items.find((i) => i.label === 'Remove from Friends').el.click();
    assert.ok(events.includes('prompt:Remove Pebble from your friends?'), 'Remove still asks first');
    // Added you: Add back filled on the row, Block and Report in its menu.
    const hazel = $('[data-buddies-panel] [data-buddy="5"]');
    assert.ok(one(hazel, '[data-buddy-add]').classList.contains('is-primary'));
    assert.equal(one(hazel, '[data-buddy-ignore]'), null);
    assert.deepEqual(menuOf(one(hazel, '[data-buddy-more]')).map((i) => i.label), ['Block', 'Report']);
    closeMenus();
  });

  it('Buddies: a click on the row opens the player menu, as before', () => {
    events.length = 0;
    const row = $('[data-buddies-panel] [data-buddy="2"]');
    one(row, '[data-buddy-who]').dispatch('click', { detail: 1, clientX: 10, clientY: 10 });
    assert.deepEqual(events.filter((e) => e.startsWith('playerMenu')), ['playerMenu:2']);
    one(row, '[data-buddy-im]').dispatch('click', { detail: 1 });
    assert.ok(events.includes('im:2'), 'IM does IM');
    assert.equal(events.filter((e) => e.startsWith('playerMenu')).length, 1, 'a button opens no player menu');
  });

  it('Groups: the search box at the top, what it found over the Chat channels, Chat filled and Invite quiet, Leave only in the ... menu', async () => {
    one(menu, '#groups-btn').click();
    await wait(5);
    const panel = $('[data-groups-panel]');
    assert.ok(one(panel, '.sw-tools [data-groups-find] [data-groups-q]'), 'Find Groups is the tab\'s search box');
    assert.match(one(panel, '.sw-tools [data-groups-make-open]').textContent, /Make a group/);
    const heads = all(panel, '.sw-sh').map((h) => h.textContent.replace(/\s+/g, ' ').trim());
    assert.equal(heads[0], 'Invitations 1', 'pending invitations render first at the top (#1406)');
    assert.equal(heads[1], 'Groups to join 2', 'then what the search found (W151)');
    assert.equal(heads[2], 'Chat channels', 'then the channels');
    assert.ok(heads.includes('Your groups 2 of 20'), heads.join('|'));
    assert.ok(one(panel, '[data-channel-open="trade"]').classList.contains('is-primary'), 'Open is filled');
    assert.ok(one(panel, '[data-channel="global"]'));
    const bean = one(panel, '[data-groups-mine] [data-group="7"]');
    assert.ok(one(bean, '[data-group-chat="7"]').classList.contains('is-primary'));
    assert.ok(one(bean, '[data-group-invite="7"]').classList.contains('is-quiet'));
    for (const hook of ['data-group-leave', 'data-group-members', 'data-group-edit']) assert.equal(one(bean, `[${hook}]`), null, `${hook} is not on the row`);
    const items = menuOf(one(bean, '[data-group-more="7"]'));
    assert.deepEqual(items.map((i) => (i === '-' ? '-' : i.label)), ['Invite', 'Members', 'Edit group', 'Manage on the website', '-', 'Leave group']);
    assert.equal(items.at(-1).danger, true);
    events.length = 0;
    items.at(-1).el.click();
    assert.ok(events.includes('prompt:Leave Bean Counters?'), 'Leave still asks first');
    // A plain member has no Edit.
    closeMenus();
    const moon = $('[data-groups-panel] [data-groups-mine] [data-group="12"]');
    assert.deepEqual(menuOf(one(moon, '[data-group-more="12"]')).map((i) => (i === '-' ? '-' : i.label)), ['Invite', 'Members', 'Manage on the website', '-', 'Leave group']);
    closeMenus();
    // Invitations: Join filled, Decline quiet. Public groups: Join, or Chat when you are in it.
    const inv = $('[data-groups-invites] [data-group="9"]');
    assert.ok(one(inv, '[data-group-accept="9"]').classList.contains('is-primary'));
    assert.ok(one(inv, '[data-group-decline="9"]').classList.contains('is-quiet'));
    assert.ok($('[data-groups-found] [data-group-join="4"]'));
    assert.ok($('[data-groups-found] [data-group-chat="7"]'));
    // Make a group: the form opens as a card at the top.
    assert.equal($('[data-groups-make]').hidden, true);
    $('[data-groups-panel] .sw-tools [data-groups-make-open]').click();
    assert.equal($('[data-groups-make]').hidden, false);
    assert.equal($('[data-groups-panel] .sw-body').children[0].getAttribute('data-groups-make'), '');
  });

  it('Auctions: its own window from the same parts; tabs All auctions, Sell, Your auctions; the meta line shows your currants', async () => {
    one(shade(), '[data-people-close]').click();
    assert.equal(shade().hidden, true);
    one(menu, '#auctions-btn').click();
    await wait(10);
    const win = $('[data-auctions-window]');
    assert.ok(win.classList.contains('sw-win'), 'the same shell');
    assert.deepEqual(all(win, '[data-auctions-tab]').map((b) => b.childNodes[0].textContent), ['All auctions', 'Sell', 'Your auctions']);
    assert.equal(one(win, '[data-sw-meta]').textContent, 'You have 1,250₡');
    const row = one(win, '[data-auctions-list] [data-auction="00000000000000b1"]');
    assert.ok(one(row, '[data-auction-buy]').classList.contains('is-primary'));
    assert.ok(one(row, '[data-auction-seller="2"]'));
    assert.ok(one(win, '.sw-tools [data-auctions-q]') && one(win, '.sw-tools [data-auctions-cat]') && one(win, '.sw-tools [data-auctions-sort]'));
  });

  it('Auctions: Cancel auction is only in your listing\'s ... menu, red and last, and asks first (the fee is kept)', async () => {
    $('[data-auctions-tab="mine"]').click();
    await wait(10);
    const win = $('[data-auctions-window]');
    const mine = one(win, '[data-auctions-mine] [data-auction="00000000000000a1"]');
    assert.equal(one(mine, '[data-auction-cancel]'), null, 'no Cancel on the row');
    const items = menuOf(one(mine, '[data-auction-more]'));
    assert.deepEqual(items.map((i) => (i === '-' ? '-' : i.label)), ['Find more like this', '-', 'Cancel auction']);
    assert.equal(items.at(-1).danger, true);
    events.length = 0;
    posted.length = 0;
    items.at(-1).el.click();
    await wait(5);
    assert.ok(events.some((e) => /^prompt:Cancel your auction of 12x Cherries\? It comes back to you by mail, and the listing fee is not refunded\.$/.test(e)), events.join('|'));
    assert.ok(posted.includes('POST auctions/00000000000000a1/cancel'), 'cancelled once confirmed');
    // Bought / Sold / Expired on the one segmented control.
    assert.deepEqual(all(win, '[data-auctions-ended-tab]').map((b) => b.childNodes[0].textContent), ['Bought', 'Sold', 'Expired']);
    assert.ok(one(win, '[data-auctions-ended-tabs]').classList.contains('sw-seg'));
  });

  it('no action of the old windows is lost: each is on a row or in a row\'s ... menu', async () => {
    // The old windows' actions (2d36e4cc578): buddies-feature, groups-feature, auctions-feature.
    const OLD = {
      buddies: ['data-buddy-im', 'data-buddy-visit', 'data-buddy-remove', 'data-buddy-add', 'data-buddy-ignore', 'data-buddy-report', 'data-buddy-unignore', 'data-buddy-who', 'data-buddies-sort-mode'],
      groups: ['data-channel-open', 'data-channel-close', 'data-group-chat', 'data-group-invite', 'data-group-members', 'data-group-edit', 'data-group-leave', 'data-group-accept', 'data-group-decline', 'data-group-join', 'data-groups-q', 'data-groups-make', 'data-groups-create'],
      auctions: ['data-auction-buy', 'data-auction-seller', 'data-auction-cancel', 'data-auctions-q', 'data-auctions-cat', 'data-auctions-sort', 'data-auctions-tab', 'data-auctions-ended-tab'],
    };
    const reachable = (root) => {
      const found = new Set();
      const note = (n) => { for (const k of Object.keys(n.attrs)) found.add(k); };
      for (const n of root.all()) note(n);
      for (const more of all(root, '[data-sw-more]')) {
        more.click();
        for (const n of one(more.closest('.sw-shade'), '[data-sw-menu]').all()) note(n);
        more.click();
      }
      return found;
    };
    one(menu, '#auctions-btn').click();
    $('[data-auctions-tab="mine"]').click();
    await wait(10);
    const auc = reachable($('[data-auctions-window]'));
    $('[data-auctions-tab="browse"]').click();
    await wait(10);
    for (const k of reachable($('[data-auctions-window]'))) auc.add(k);
    for (const hook of OLD.auctions) assert.ok(auc.has(hook), `auctions: ${hook}`);
    $('[data-auctions-close]').click();
    one(menu, '#buddies-btn').click();
    const bud = reachable($('[data-buddies-panel]'));
    for (const hook of OLD.buddies) assert.ok(bud.has(hook), `buddies: ${hook}`);
    // An open channel shows Close (as before).
    await globalThis.groddleGroups.openChat('global', { focus: false, intro: false });
    one(menu, '#groups-btn').click();
    await wait(5);
    const grp = reachable($('[data-groups-panel]'));
    for (const hook of OLD.groups) assert.ok(grp.has(hook), `groups: ${hook}`);
  });

  it('the windows use the design tokens and Classic restyles the same elements', () => {
    const sw = src('js/ui/social-window.js');
    assert.match(sw, /\.sw-win \{[^}]*width: min\(600px, 100%\)/, 'one width, 600');
    assert.match(sw, /:root\.touch-phone \.sw-win \{[^}]*height: 100%/, 'a full-screen sheet on a phone');
    assert.match(sw, /:root\.touch-phone \.sw-row \.is-sec/, 'a row\'s quiet second button moves into its menu on a phone');
    const classic = src('css/classic.css');
    for (const sel of ['.sw-win', '.sw-x', '.sw-seg', '.sw-row', '.sw-btn.is-primary', '.sw-btn.is-quiet', '.sw-pop', '.sw-more']) {
      assert.ok(classic.includes(`:root[data-ui="classic"] ${sel}`), `Classic draws ${sel}`);
    }
    assert.match(classic, /--c-classic-online-dot/);
  });
});
