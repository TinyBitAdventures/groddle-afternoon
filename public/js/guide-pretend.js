/**
 * The Guide's pretend multiplayer (?guide=1&pretend=1, tools/guide/PRETEND.md): the real game, started as multiplayer,
 * with the Groddle site and the realtime server both played by this one script inside the page. The people and their
 * words are data in js/guide-pretend-world.js. js/practice-mode.js loads the two, for such a link only.
 *
 * SHUT FIRST. Nothing here may reach the site or a socket, whoever is signed in in this browser:
 * - fetch goes to the network only for the game's own files (FILES below, GET, this site). Every other call, the
 *   site's routes and the nonce above all, is answered here; one nobody wrote an answer for gets {} and is named once
 *   in the console. XMLHttpRequest, sendBeacon and EventSource refuse anything but those files.
 * - WebSocket is the pretend server (class Socket): no real one can be made.
 * - A Content-Security-Policy put in the page's head says the same to the browser itself (connect, img, frame, form),
 *   so a way out nobody thought of is shut too.
 * - localStorage is the practice copy's own (js/practice-mode.js); sessionStorage and BroadcastChannel are swapped here,
 *   so the tab's own marks and another tab playing for real neither see nor hear this page.
 * - window.open and picture URLs of the site's player pages are taken here as well.
 * Only once all that stands does it say shut, set GRODDLE_MODE and hand the game its (empty) save: a page where this
 * failed half way stays a solo practice copy (js/game-mode.js).
 *
 * The answers follow the real ones: groddle-afternoon-site src/*.php (Buddies, Groups, LedgerAuction, LedgerMail,
 * HallSocial ...) and the header comments of groddle-afternoon-server/*.go. The game's own demo parameters work as in any
 * Guide demo. &pretendstate=<name>[,<name>] picks states (the world's `states`).
 * Tests: tests/guide-pretend.test.js.
 */
(function guidePretend(w) {
  'use strict';
  const world = w.groddlePretendWorld;
  const doc = w.document;
  if (!world || w.groddlePractice !== true || w.groddlePretend) return;
  let query;
  try { query = new URLSearchParams(w.location.search); } catch { return; }
  if (query.get('guide') !== '1' || query.get('pretend') !== '1') return;

  const said = new Set();
  /** Named once in the console, and kept for the tests: what the game asked for that nobody here answers. */
  function once(what) {
    if (said.has(what)) return;
    said.add(what);
    w.console?.info?.(`[pretend] no answer written for ${what}`);
  }

  /* ---------------------------------------------------------------- */
  /* Shutting the page                                                 */
  /* ---------------------------------------------------------------- */

  const base = new URL(doc?.baseURI || w.location.href);
  const root = base.pathname.replace(/[^/]*$/, '');
  /** What the game reads from its own site: folders of files, and the files beside them. */
  const FOLDERS = ['assets', 'css', 'js', 'vendor', 'world', 'encyclopedia', 'restoration', 'group-halls', 'musicblocks', 'site', 'guide', 'landing', 'brand', 'changelog'];
  const ONE_FILE = /^(?:play\/)?[\w.-]+\.(?:js|css|json|png|webp|svg|ico|webmanifest)$/;
  /** The path of a URL under the site's root, or null for another site. */
  function sitePath(input) {
    let url;
    try { url = new URL(String(input?.url ?? input), base); } catch { return null; }
    if (url.protocol === 'data:' || url.protocol === 'blob:') return 'data:';
    if (url.origin !== base.origin || !url.pathname.startsWith(root)) return null;
    return url.pathname.slice(root.length);
  }
  function isFile(input) {
    const p = sitePath(input);
    if (p === null) return false;
    if (p === 'data:') return true;
    let plain;
    try { plain = decodeURIComponent(p); } catch { return false; }
    if (/(?:^|\/)\.\.?(?:\/|$)|\\/.test(plain)) return false;
    return FOLDERS.includes(plain.split('/')[0]) && plain.includes('/') || ONE_FILE.test(plain);
  }

  const realFetch = w.fetch?.bind(w);
  const JSON_HEAD = { 'Content-Type': 'application/json' };
  function shutFetch(input, init = {}) {
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    if (isFile(input) && (method === 'GET' || method === 'HEAD')) return realFetch(input, init);
    return new Promise((resolve, reject) => {
      const signal = init?.signal || input?.signal;
      if (signal?.aborted) { reject(new w.DOMException('Aborted', 'AbortError')); return; }
      Promise.resolve(answer(method, input, init)).then(([status, body]) => {
        const words = typeof body === 'string';
        after(0.06, () => resolve(new w.Response(words ? body : JSON.stringify(body), { status, headers: words ? {} : JSON_HEAD })));
      }, reject);
    });
  }

  function shutThePage() {
    const put = (o, k, value) => Object.defineProperty(o, k, { configurable: true, writable: true, value });
    put(w, 'fetch', shutFetch);
    put(w, 'WebSocket', Socket);
    if (w.navigator) put(w.navigator, 'sendBeacon', () => true);
    put(w, 'EventSource', class { constructor() { throw new Error('Not in the Guide'); } });
    const xhr = w.XMLHttpRequest?.prototype;
    if (xhr) {
      const open = xhr.open;
      put(xhr, 'open', function openFile(method, url, ...rest) {
        if (!isFile(url) || String(method).toUpperCase() !== 'GET') throw new Error('Not in the Guide');
        return open.call(this, method, url, ...rest);
      });
    }
    put(w, 'BroadcastChannel', class { postMessage() {} close() {} addEventListener() {} removeEventListener() {} });
    const kept = new Map();
    const store = {
      getItem: (k) => (kept.has(String(k)) ? kept.get(String(k)) : null),
      setItem: (k, v) => { kept.set(String(k), String(v)); },
      removeItem: (k) => { kept.delete(String(k)); },
      clear: () => kept.clear(),
      key: (i) => [...kept.keys()][i] ?? null,
      get length() { return kept.size; },
    };
    Object.defineProperty(w, 'sessionStorage', { configurable: true, get: () => store });
    const open = w.open?.bind(w);
    put(w, 'open', (url, ...rest) => {
      if (isFile(url)) return open?.(url, ...rest) ?? null;
      once(`opening ${sitePath(url) ?? url}`);
      return null;
    });
    // Links out of the page: the game's files open; a player's page, the shop or an account page does not.
    doc?.addEventListener?.('click', (e) => {
      const a = e.target?.closest?.('a[href]');
      if (!a || a.getAttribute('href').startsWith('#') || isFile(a.href)) return;
      e.preventDefault();
      once(`opening ${sitePath(a.href) ?? a.href}`);
    }, true);
    // A player's picture (js/buddy-list.js /players/<id>/tile) is one of the Guide's own.
    const face = (v) => {
      const p = typeof v === 'string' ? sitePath(v) : null;
      if (p === null || isFile(v)) return v;
      const id = Number(/^players\/(\d+)\/tile/.exec(p)?.[1]) || 0;
      return person(id) ? new URL(`guide/pics/pretend/${id}.webp`, base).href : 'data:,';
    };
    const img = w.HTMLImageElement?.prototype;
    const src = img && Object.getOwnPropertyDescriptor(img, 'src');
    if (src?.set) Object.defineProperty(img, 'src', { ...src, set(v) { src.set.call(this, face(v)); } });
    const el = w.Element?.prototype;
    if (el?.setAttribute) {
      const setAttribute = el.setAttribute;
      put(el, 'setAttribute', function setSafe(name, value) {
        return setAttribute.call(this, name, String(name).toLowerCase() === 'src' && w.HTMLImageElement && this instanceof w.HTMLImageElement ? face(value) : value);
      });
    }
    // And the browser's own word for it.
    if (doc?.head) {
      const at = (p) => new URL(p, base).href;
      const files = [...FOLDERS.map((f) => at(`${f}/`)), ...['play/whats-new.json', 'game.js', 'style.css', 'content.js', 'favicon.svg', 'favicon.ico', 'manifest.webmanifest'].map(at)].join(' ');
      const meta = doc.createElement('meta');
      meta.setAttribute('http-equiv', 'Content-Security-Policy');
      meta.setAttribute('content', `connect-src data: blob: ${files}; img-src data: blob: ${files} ${at('apple-touch-icon.png')} ${at('favicon-192.png')}; frame-src 'none'; form-action 'none'`);
      doc.head.append(meta);
    }
  }

  /* ---------------------------------------------------------------- */
  /* The world                                                         */
  /* ---------------------------------------------------------------- */

  const MIN = 60_000;
  const start = Date.now();
  const ago = (minutes) => start - Math.round(minutes * MIN);
  const iso = (ms) => new Date(ms).toISOString();
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const after = (seconds, fn) => w.setTimeout(fn, Math.round(seconds * 1000));

  const asked = String(query.get('pretendstate') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const states = asked.map((name) => {
    if (!Object.hasOwn(world.states, name)) once(`the state "${name}"`);
    return Object.hasOwn(world.states, name) ? world.states[name] : {};
  });
  const state = Object.assign({}, ...states);
  const setting = Object.assign({}, ...states.map((s) => s.set || {}));
  const then = states.flatMap((s) => s.then || []);

  const me = { ...world.me };
  const cast = new Map(clone(world.cast).map((p) => [p.id, { online: true, ...p }]));
  if (setting.addedYou === false) for (const p of cast.values()) p.addedYou = false;
  if (state.here) for (const p of cast.values()) {
    if (state.here.includes(p.id)) p.street = 'here';
    else if (p.street === 'here') p.street = '';
  }
  const person = (id) => (Number(id) === me.id ? me : cast.get(Number(id)) || null);
  const nameOf = (id) => person(id)?.name || 'Someone';
  const who = (id) => ({ id: Number(id), name: nameOf(id) });
  const byName = (name) => {
    const n = String(name || '').trim().toLowerCase();
    return n ? [...cast.values()].find((p) => p.name.toLowerCase() === n) || [...cast.values()].find((p) => p.name.toLowerCase().includes(n)) || null : null;
  };

  const buddies = new Set(state.buddies || [...cast.values()].filter((p) => p.buddy).map((p) => p.id));
  const pinned = new Set();
  const reverse = new Map([...cast.values()].filter((p) => p.addedYou || (p.mutual && buddies.has(p.id))).map((p) => [p.id, false]));
  const ignoring = new Set();

  const groups = clone(world.groups).map((g) => ({ ...g, people: g.people.map(([id, role, decorate]) => ({ id, role, decorate: role !== 'member' || decorate === true, joinedAt: iso(ago(60 * 24 * 90)) })) }));
  if (state.groups) for (const g of groups) g.people = g.people.filter((p) => p.id !== me.id || state.groups.includes(g.id));
  if (state.admin) {
    const g = groups.find((x) => x.id === state.admin);
    for (const p of g?.people || []) Object.assign(p, p.id === me.id ? { role: 'admin', decorate: true } : p.role === 'admin' ? { role: 'officer' } : {});
  }
  const invites = new Map(state.invites || []);
  let chats = clone(world.chats);
  const memberOf = (g) => g?.people.find((p) => p.id === me.id) || null;
  const groupOf = (id) => groups.find((g) => g.id === Number(id)) || null;

  let lid = start;
  const nextLid = () => (lid += 7);
  /** lid -> { id, name, text, at, r: Map(reaction -> ids), channel, parent } for every line said anywhere. */
  const lines = new Map();
  function line(channel, by, text, { at = Date.now(), r = {}, parent = 0 } = {}) {
    const l = { lid: nextLid(), channel, parent, id: Number(by), name: nameOf(by), text: String(text), at, r: new Map(Object.entries(r).map(([k, ids]) => [k, new Set(ids)])), thread: [] };
    lines.set(l.lid, l);
    if (parent) lines.get(parent)?.thread.push(l);
    return l;
  }
  const reactions = (l) => [...l.r].filter(([, ids]) => ids.size).map(([e, ids]) => ({ e, by: [...ids].map(who) }));
  const edits = (l) => (l.edited ? { edited: l.edited, revisions: l.revisions } : {});
  const wire = (l) => ({
    lid: l.lid, id: l.id, name: l.name, text: l.text, at: l.at, ...edits(l),
    ...(reactions(l).length ? { r: reactions(l) } : {}),
    ...(l.thread.length ? { th: { n: l.thread.length, last: { id: l.thread.at(-1).id, name: l.thread.at(-1).name } } } : {}),
  });
  /** channel -> its lines, oldest first. */
  const logs = new Map();
  /** I1345: the pins ('group-9901' -> line ids, newest first) and the polls (line id -> poll). */
  const pinIds = new Map();
  const polls = new Map();
  const chatOfKey = (key) => key.replace(/^group-/, 'group:');
  const pinsOf = (key) => (pinIds.get(key) || []).map((id) => lines.get(id)).filter(Boolean).map((l) => ({ lid: l.lid, id: l.id, name: l.name, text: l.text, at: l.at, by: me.name }));
  function askPoll(channel, by, { q, options, multi = false, hours = 24 }, votes = {}) {
    const l = speak(channel, by, `Poll: ${q}\n${options.map((o, i) => `${i + 1}. ${o}`).join('\n')}`);
    polls.set(l.lid, { l, q, options, multi, closes: Date.now() + hours * 3600e3, votes: new Map(Object.entries(votes).map(([id, c]) => [Number(id), c])) });
    return pollWire(l.lid);
  }
  function pollWire(lid) {
    const p = polls.get(lid);
    return { lid, id: p.l.id, q: p.q, options: p.options, n: p.options.map((_, i) => [...p.votes.values()].filter((c) => c.includes(i)).length), voters: p.votes.size, multi: p.multi, closes: p.closes, closed: p.closes <= Date.now(), mine: p.votes.get(me.id) || [] };
  }
  const log = (channel) => { if (!logs.has(channel)) logs.set(channel, []); return logs.get(channel); };
  for (const [channel, rows] of Object.entries(world.channels)) {
    for (const [minutes, by, text, more = {}] of rows) {
      const l = line(channel, by, text, { at: ago(minutes), r: more.r });
      for (const [m, b, t] of more.th || []) line(channel, b, t, { at: ago(m), parent: l.lid });
      log(channel).push(l);
    }
  }

  /** id -> { lines: [{ id, from, text, at, r, parent }], unread, closed } */
  const ims = new Map();
  let imLine = 100;
  const imWith = (id) => { if (!ims.has(id)) ims.set(id, { lines: [], unread: 0 }); const c = ims.get(id); return c; };
  const imLineOf = (from, text, at = Date.now(), parent = 0) => ({ id: (imLine += 1), from, text: String(text), at, reacted: new Map(), ...(parent ? { parent } : {}) });
  const imWire = ({ reacted, ...l }) => ({ ...l, ...([...reacted].some(([, s]) => s.size) ? { r: imReactions({ reacted }) } : {}) });
  const imReactions = (l) => [...l.reacted].filter(([, s]) => s.size).map(([e, s]) => ({ e, by: [...s].map(who) }));
  for (const c of world.ims) if (person(c.with)) ims.set(c.with, { unread: c.unread || 0, lines: c.lines.map(([m, from, text]) => imLineOf(from, text, ago(m))) });

  const HEX = '0123456789abcdef';
  const hex16 = () => Array.from({ length: 16 }, () => HEX[Math.floor(Math.random() * 16)]).join('');
  const goods = (items = [], currants = 0) => ({ items, currants });

  /* ---------------------------------------------------------------- */
  /* The site: its routes                                              */
  /* ---------------------------------------------------------------- */

  const refuse = (message, status = 400, code = 'groddle_pretend') => [status, { code, message }];
  const refused = (why, text) => [409, { status: 'refused', why, text }];
  const watch = () => ({ token: 'pretend', expiresIn: 3600 });

  const buddyAnswer = () => {
    const out = {
      limit: 1000, group: 'Buddies', watch: watch(), told: 'pretend',
      buddies: [...buddies].filter((id) => !ignoring.has(id)).map((id) => ({ ...who(id), addedAt: iso(ago(60 * 24 * 30)), mutual: reverse.has(id), pinned: pinned.has(id), imagined: iso(ago(60 * 24 * 200)), seen: iso(ago(cast.get(id)?.online ? 3 : 60 * 9)) })),
      reverse: [...reverse].filter(([id]) => !ignoring.has(id)).map(([id, isNew]) => ({ ...who(id), addedAt: iso(ago(60 * 5)), new: isNew })),
      ignoring: [...ignoring].map(who),
    };
    for (const id of reverse.keys()) reverse.set(id, false);
    return out;
  };

  const groupCard = (g) => ({ id: g.id, name: g.name, description: g.description, mode: g.mode, members: g.people.length, hall: g.hall ? { job: g.hall } : null });
  const groupShown = (g) => ({ ...groupCard(g), member: Boolean(memberOf(g)), invited: invites.has(g.id), people: g.people.map((p) => ({ ...p, name: nameOf(p.id) })), ...(memberOf(g)?.role === 'admin' ? { keptOut: (g.keptOut || []).map(who) } : {}) });
  /** I1344: private chats of buddies: [{ id, name, people: [ids] }]. */
  const few = (state.few || []).map((c, i) => ({ id: 1e9 + 1 + i, name: c.name || '', people: [...c.people, me.id] }));
  const fewOf = (id) => few.find((c) => c.id === Number(id) && c.people.includes(me.id));
  const groupsAnswer = () => {
    const mine = groups.filter(memberOf).sort((a, b) => a.name.localeCompare(b.name));
    return {
      max: 20, count: mine.length, chats, watch: watch(),
      ...(state.chatHelp ? { chatHelp: { role: 'helper', slow: slowChats } } : {}),
      buddyChats: few.filter((c) => c.people.includes(me.id)).map((c) => ({ id: c.id, name: c.name, people: c.people.map((id) => ({ id, name: nameOf(id) })) })),
      groups: mine.map((g) => {
        const m = memberOf(g);
        const heir = g.people.find((p) => p.id !== me.id);
        return { ...groupCard(g), role: m.role, decorate: m.decorate, founder: false, joinedAt: m.joinedAt, ...(m.role === 'admin' && heir ? { heir: who(heir.id) } : {}) };
      }),
      invites: [...invites].map(([id, by]) => ({ ...groupCard(groupOf(id)), invitedBy: who(by), invitedAt: iso(ago(30)) })),
      channels: { global: true, help: 'newbie', trade: true, greeters: Boolean(state.greeter), silenced: [] },
    };
  };
  const chanOfKey = (key) => String(key).replace(/^group-/, 'group:');

  const HOURS = 72;
  const AUCTION_RULES = { listPercent: 1.5, listMin: 3, commission: 8, hours: HOURS, delivery: 600, maxActive: 100, costMax: 9999999, searchMin: 3, slip: 140 };
  const CATS = [['advanced_resource', 'Advanced Resources'], ['alchemy', 'Alchemical Compounds & Powders'], ['basic_resource', 'Basic Resources'], ['collectible', 'Collectibles'], ['croppery_gardening_supplies', 'Croppery & Gardening Supplies'], ['drink', 'Drink'], ['emblems_icons', 'Emblems & Icons'], ['food', 'Food'], ['gassesbubbles', 'Gasses & Bubbles'], ['herbalism_supplies', 'Herbalism Supplies'], ['herdkeepingsupplies', 'Herdkeeping Supplies'], ['key', 'Keys'], ['bureaucracy', 'Licenses & Permits'], ['machineparts_products', 'Machines & Fuel'], ['spice', 'Spices'], ['tinctures_potions', 'Tinctures & Potions'], ['tool', 'Tools'], ['toys', 'Toys'], ['upgrade_card', 'Upgrade Cards'], ['furniture', 'Furniture'], ['other', 'Other']];
  const auctions = clone(world.auctions).map((a) => ({ ...a, status: 'active', at: ago(a.ago), ends: ago(a.ago) + HOURS * 60 * MIN }));
  for (const d of state.deliveries || []) auctions.push({ ...d, cost: 200, cat: 'food', status: 'bought', at: ago(d.ago + 60), ends: ago(d.ago) + MIN, ended: ago(d.ago), buyer: me.id, deliverAt: ago(d.ago - 10) });
  const receipts = [];
  const purse = setting.currants ?? world.currants;
  if (purse > 0) receipts.push({ op: `auc-${'0'.repeat(15)}1-p`, gave: goods(), got: goods([], purse) });
  const listing = (a) => ({
    id: a.id, c: a.c, n: a.n, cost: a.cost, cat: a.cat, seller: who(a.by), status: a.status, at: a.at, ends: a.ends, mine: a.by === me.id,
    ...(a.r != null ? { r: a.r } : {}), ...(a.slip ? { slip: a.slip } : {}), ...(a.ended ? { ended: a.ended } : {}), ...(a.buyer ? { buyer: who(a.buyer) } : {}),
    ...(a.by === me.id ? { fee: Math.max(3, Math.trunc(a.cost * 0.015)), ...(a.status === 'bought' ? { proceeds: Math.round(a.cost * 0.92) } : {}) } : {}),
  });
  const delivery = (a) => ({ id: a.id, op: `auc-${a.id}-d`, kind: a.status === 'bought' ? 'purchased' : a.status, item: { c: a.c, n: a.n, ...(a.r != null ? { r: a.r } : {}) }, at: a.deliverAt, collected: a.collected === true, ...(a.slip && a.status === 'bought' ? { slip: a.slip } : {}) });
  /**
   * The game's own word on what may be sold and what it is worth (js/auctions.js auctionable, js/store-catalog.js), read
   * once the game is up: the same modules it runs, by the same keyed addresses.
   */
  let trading = null;
  const goodsRules = () => (trading ||= Promise.all([import('./auctions.js?v=a673f94e'), import('./store-catalog.js?v=45414817'), realFetch(new URL('assets/content/trade-items.json', base).href).then((r) => r.json())])
    .then(([a, s, table]) => ({ may: (c) => a.auctionable(c, table), classes: Object.keys(table.items), cost: (c) => Number(s.ITEM_BASE_COSTS[c]) || 0 }))
    .catch(() => { trading = null; return { may: () => false, classes: [], cost: () => 0 }; }));
  /** LedgerAuction.php mine(): what you may list, { class: { n: how many, v: the going rate of one } }; the pack says how many you hold. */
  async function listable() {
    const { may, classes, cost } = await goodsRules();
    return Object.fromEntries(classes.filter(may).map((c) => [c, { n: 9999, v: Math.round(cost(c) * 0.9) || 1000 }]));
  }
  const auctionsMine = async () => ({
    active: auctions.filter((a) => a.by === me.id && a.status === 'active').sort((x, y) => y.at - x.at).map(listing),
    ended: auctions.filter((a) => a.status !== 'active' && (a.by === me.id || a.buyer === me.id)).sort((x, y) => y.ended - x.ended).map(listing),
    deliveries: auctions.filter((a) => a.deliverAt && !a.collected && (a.buyer === me.id || (a.by === me.id && a.status !== 'bought'))).map(delivery),
    receipts, listable: await listable(), currants: 0, rules: AUCTION_RULES, now: Date.now(),
  });
  /** When a purchase or a cancelled stack arrives: in ten minutes, as in the game, or at once (the state quick-post). */
  const delivered = () => Date.now() + (setting.quickPost ? 4000 : AUCTION_RULES.delivery * 1000);
  const auction = (id) => auctions.find((a) => a.id === id) || null;
  function sell(a, buyer) {
    if (!a || a.status !== 'active') return;
    Object.assign(a, { status: 'bought', buyer, ended: Date.now() });
    if (a.by === me.id) receipts.push({ op: `auc-${a.id}-p`, gave: goods(), got: goods([], Math.round(a.cost * 0.92)) });
  }
  if (state.sold) sell(auction(state.sold[0]), state.sold[1]);

  const MAIL_RULES = { textMax: 300, countMax: 999, currantsMax: 999999, delay: 0, delayAttached: 420, baseCost: 2, postageMax: 200, mailboxMax: 50, sendPerHour: 30 };
  const letters = clone(setting.mail || world.mail).map((l) => ({ from: me.id, to: me.id, currants: 0, postage: 2, ...l, sent: ago(l.ago * 60), at: ago(l.ago * 60) }));
  const letterWire = (l) => ({
    id: l.id, box: l.to === me.id ? 'in' : 'sent', from: who(l.from), to: who(l.to), text: l.text, item: l.item || null, currants: l.currants || 0, postage: l.postage,
    at: l.at, sent: l.sent, collected: l.collected === true, reply: l.reply || null, replied: l.replied === true, ...(l.to === me.id ? { read: l.read === true } : {}),
  });
  const mailAnswer = () => {
    const here = letters.filter((l) => !l.deleted && l.at <= Date.now()).sort((a, b) => b.at - a.at);
    return { letters: here.filter((l) => l.to === me.id).map(letterWire), sent: here.filter((l) => l.to !== me.id).map(letterWire), next: null, receipts: [], rules: MAIL_RULES, now: Date.now(), deleted: [] };
  };
  function letterCame(l) {
    const letter = { id: hex16(), to: me.id, currants: 0, postage: 2, at: Date.now(), sent: Date.now(), ...l };
    letters.push(letter);
    push({ t: 'mail_arrived', id: letter.id, from: who(letter.from) });
  }

  const hall = clone(world.hall);
  Object.assign(hall, { rev: 3, open: 0, decor: { placed: hall.placed, nextId: 20, geo: 2, place: 'hall', storage: { furniture_chair: 2 } }, library: { rev: 0, decor: { placed: [], storage: {}, fresh: true } } });
  hall.notes = hall.notes.map(([m, by, body], i) => ({ id: i + 1, author: who(by), by: who(by), authorId: by, name: nameOf(by), body, at: ago(m), createdAt: ago(m) }));
  const boxWire = (b) => ({ uid: b.uid, class: b.class, stock: b.stock, price: b.price, selling: Boolean(b.class && b.stock && b.price), stocker: b.by ? who(b.by) : null, mine: b.by === me.id, ...(b.by === me.id ? { income: b.income || 0 } : {}) });
  const hallView = (g) => {
    const m = memberOf(g);
    return {
      group: { id: g.id, name: g.name }, job: hall.job, member: Boolean(m), role: m?.role || null, decorate: m?.decorate === true, arrange: m?.decorate === true, lead: Boolean(m) && m.role !== 'member',
      open: hall.open > Date.now() ? { until: hall.open } : null, nextAnnounce: null, decor: hall.decor, rev: hall.rev, share: m?.decorate === true, library: m ? hall.library : null,
      cabinet: m ? hall.cabinet : null, boxes: hall.boxes.map(boxWire), gives: 5, guestbook: { read: true, new: 0 },
    };
  };

  const page = (s) => ({ ...s, page: s.public ? `/players/you/snaps/${s.id}/` : null });
  const snaps = (state.snaps || []).map(([file, caption, open], i) => ({ id: i + 1, url: new URL(file, document.baseURI).pathname, small: new URL(file, document.baseURI).pathname, caption, street: '', x: 0, y: 0, at: iso(start - (i + 1) * 86400e3), public: open, owner: me }));
  const album = () => ({ snaps: [...snaps].reverse().map(page), max: 120, captionMax: 140, profile: null });
  const profile = { about: '', avatar: null, home: null, tower: null, homeLayout: null };
  const presence = { off: false };
  const slowChats = {};
  const nameColours = {};
  const status = Object.fromEntries(Object.entries(state.status || {}).map(([id, text]) => [id, { text, until: start + 4 * 3600e3 }]));
  let saved = 1;

  /** [method, path under groddle/v1/, (match, body, params) -> body or [status, body]] */
  const ROUTES = [
    // No count of the day's trees: Find on the Map keeps the ones it was built with (js/finder-day.js).
    ['GET', /^streets\/today$/, () => ({ day: null })],
    ['GET', /^me$/, () => ({ signedIn: true, player: me })],
    ['PUT', /^save$/, () => ({ version: (saved += 1), updatedAt: iso(Date.now()) })],
    ['GET', /^save$/, () => ({ version: saved, updatedAt: iso(start), data: null })],
    ['POST', /^save-errors$/, () => ({})],
    ['POST', /^realtime$/, () => (away ? [503 + 1, { code: 'groddle_pretend_away', message: 'Away' }] : { ticket: 'pretend', expiresIn: 60, path: '/ws' })],
    ['GET', /^characters$/, () => ({ login: 1, current: me.id, limit: 3, canCreate: false, characters: [{ ...me, level: 5, lastPlayedAt: iso(start), retired: false, first: true }] })],
    ['GET', /^characters\/name$/, () => ({ name: me.name, cost: 1000, days: 30, nextAt: null, currants: 0, formerly: [] })],
    ['GET', /^account\/presence$/, () => presence],
    ['PUT', /^account\/presence$/, (m, b) => { presence.off = b.off === true; return { ...presence, live: true }; }],

    // I1341: how far you have read each chat; the state "away" says how many lines came after.
    ['GET', /^chat\/places$/, () => ({ places: Object.fromEntries(['global', 'help', 'trade', ...groups.filter(memberOf).map((g) => `group:${g.id}`)].map((ch) => {
      const n = state.away?.[ch] || 0;
      return [ch, { lid: log(ch).at(-1 - n)?.lid || 0, n }];
    })) })],
    // I1344: private chats of buddies.
    ['POST', /^buddy-chats$/, (m, b) => { const c = { id: 1e9 + 1 + few.length, name: String(b.name || ''), people: [me.id, ...b.people] }; few.push(c); after(2, () => speak(`group:${c.id}`, b.people[0], 'Oh good, just us!')); return [201, { ...groupsAnswer(), created: c.id }]; }],
    ['POST', /^buddy-chats\/(\d+)\/people$/, ([, id], b) => { fewOf(id).people.push(...b.people); return groupsAnswer(); }],
    ['PUT', /^buddy-chats\/(\d+)$/, ([, id], b) => { fewOf(id).name = String(b.name || ''); return groupsAnswer(); }],
    ['DELETE', /^buddy-chats\/(\d+)\/people$/, ([, id]) => { const c = fewOf(id); c.people = c.people.filter((p) => p !== me.id); return groupsAnswer(); }],
    // I1345: pins and polls.
    ['GET', /^chat\/channels\/([\w-]+)\/extras$/, ([, key]) => {
      const role = memberOf(groupOf(Number(key.slice(6))))?.role;
      return { pins: pinsOf(key), polls: [...polls.values()].filter((p) => p.l.channel === chatOfKey(key)).map((p) => pollWire(p.l.lid)), can: { pin: role === 'admin' || role === 'officer', poll: Boolean(role) } };
    }],
    ['PUT', /^chat\/channels\/([\w-]+)\/pins\/(\d+)$/, ([, key, lid]) => { pinIds.set(key, [Number(lid), ...(pinIds.get(key) || []).filter((x) => x !== Number(lid))].slice(0, 5)); return { pins: pinsOf(key) }; }],
    ['DELETE', /^chat\/channels\/([\w-]+)\/pins\/(\d+)$/, ([, key, lid]) => { pinIds.set(key, (pinIds.get(key) || []).filter((x) => x !== Number(lid))); return { pins: pinsOf(key) }; }],
    ['POST', /^chat\/channels\/([\w-]+)\/polls$/, ([, key], b) => [201, { poll: askPoll(chatOfKey(key), me.id, b) }]],
    ['POST', /^chat\/channels\/[\w-]+\/polls\/(\d+)\/vote$/, ([, lid], b) => { const p = polls.get(Number(lid)); if (b.choices.length) p.votes.set(me.id, b.choices); else p.votes.delete(me.id); return { poll: pollWire(Number(lid)) }; }],
    ['POST', /^chat\/channels\/[\w-]+\/polls\/(\d+)\/close$/, ([, lid]) => { polls.get(Number(lid)).closes = Date.now(); return { poll: pollWire(Number(lid)) }; }],
    ['GET', /^name-colours$/, () => ({ picks: nameColours, mine: nameColours[me.id] ?? null, team: state.team || [] })],
    // I1346: a few words of status beside a name.
    ['GET', /^status-words$/, () => ({ words: status })],
    ['PUT', /^account\/status-words$/, (m, b) => {
      const text = String(b.text || '').slice(0, 60);
      if (text) status[me.id] = { text, until: Date.now() + b.hours * 3600e3 };
      else delete status[me.id];
      return { text, until: status[me.id]?.until || 0, live: true };
    }],
    ['PUT', /^account\/name-colour$/, (m, b) => {
      if (b.c === null) delete nameColours[me.id];
      else nameColours[me.id] = b.c;
      return { c: b.c, live: true };
    }],

    ['GET', /^buddies$/, buddyAnswer],
    ['POST', /^buddies$/, (m, b) => {
      const id = Number(b.id);
      if (!cast.has(id)) return refuse('No such player.', 404);
      buddies.add(id);
      if (!reverse.has(id)) after(2.6, () => { if (buddies.has(id) && cast.get(id).online) addsYou(id); });
      return buddyAnswer();
    }],
    ['DELETE', /^buddies\/(\d+)$/, (m) => { buddies.delete(Number(m[1])); return buddyAnswer(); }],
    ['PUT', /^buddies\/(\d+)\/pin$/, (m, b) => { if (b.on === true) pinned.add(Number(m[1])); else pinned.delete(Number(m[1])); return buddyAnswer(); }],
    ['POST', /^buddies\/ignores$/, (m, b) => { ignoring.add(Number(b.id)); buddies.delete(Number(b.id)); return buddyAnswer(); }],
    ['DELETE', /^buddies\/ignores\/(\d+)$/, (m) => { ignoring.delete(Number(m[1])); return buddyAnswer(); }],
    ['GET', /^players\/(\d+)\/page$/, (m) => ({ listed: true, url: `/players/${nameOf(m[1]).toLowerCase().replace(/[^a-z0-9]+/g, '-')}/`, level: cast.get(Number(m[1]))?.level || 12 })],
    ['POST', /^players\/(\d+)\/report$/, (m, b) => {
      if (b.alsoBlock === true) { ignoring.add(Number(m[1])); buddies.delete(Number(m[1])); }
      return [201, { status: 'reported', ticket: 1, lines: 5, urgent: false, blocked: b.alsoBlock === true }];
    }],
    // Whole names only, as the site's (ChatPeople::find).
    ['GET', /^chat\/people\/find$/, (m, b, q) => { const p = [...cast.values()].find((c) => c.name.toLowerCase() === String(q.get('name') || '').toLowerCase()); return { player: p ? who(p.id) : null }; }],

    ['GET', /^groups$/, groupsAnswer],
    ['PUT', /^groups\/chats$/, (m, b) => { chats = { channels: b.channels || [], muted: b.muted || [], closed: b.closed || [], quiet: b.quiet || [] }; return { chats }; }],
    ['GET', /^groups\/search$/, (m, b, q) => ({ q: q.get('q') || '', groups: groups.filter((g) => g.mode !== 'private' && g.name.toLowerCase().includes(String(q.get('q') || '').toLowerCase())).map((g) => ({ ...groupCard(g), member: Boolean(memberOf(g)) })) })],
    ['POST', /^groups$/, (m, b) => {
      const g = { id: 9950 + groups.length, name: String(b.name), description: String(b.description || ''), mode: ['private', 'request'].includes(b.mode) ? b.mode : 'public', people: [{ id: me.id, role: 'admin', decorate: true, joinedAt: iso(Date.now()) }] };
      groups.push(g);
      return [201, { ...groupsAnswer(), created: g.id }];
    }],
    ['GET', /^groups\/(\d+)$/, (m) => (groupOf(m[1]) ? groupShown(groupOf(m[1])) : refuse('Group not found', 404))],
    ['PUT', /^groups\/(\d+)$/, (m, b) => {
      const g = groupOf(m[1]);
      if (!g) return refuse('Group not found', 404);
      for (const k of ['name', 'description', 'mode']) if (b[k] !== undefined) g[k] = b[k];
      return groupShown(g);
    }],
    ['GET', /^groups\/(\d+)\/skills$/, () => ({ live: true, online: 3, skills: [] })],
    ['POST', /^groups\/(\d+)\/members$/, (m) => {
      const g = groupOf(m[1]);
      if (!g) return refuse('Group not found', 404);
      if (!memberOf(g)) g.people.push({ id: me.id, role: 'member', decorate: false, joinedAt: iso(Date.now()) });
      invites.delete(g.id);
      const first = g.people.find((p) => cast.get(p.id)?.online);
      if (first) after(2.2, () => speak(`group:${g.id}`, first.id, `Welcome, ${me.name}!`));
      return groupsAnswer();
    }],
    ['DELETE', /^groups\/(\d+)\/members$/, (m) => { const g = groupOf(m[1]); if (g) g.people = g.people.filter((p) => p.id !== me.id); return groupsAnswer(); }],
    // I960: removing a member, and letting one back.
    ['DELETE', /^groups\/(\d+)\/members\/(\d+)$/, (m, b) => { const g = groupOf(m[1]); const id = Number(m[2]); g.people = g.people.filter((p) => p.id !== id); if (b?.keepOut) (g.keptOut ||= []).push(id); return { ...groupShown(g), removed: who(id) }; }],
    ['DELETE', /^groups\/(\d+)\/removed\/(\d+)$/, (m) => { const g = groupOf(m[1]); g.keptOut = (g.keptOut || []).filter((id) => id !== Number(m[2])); return groupShown(g); }],
    ['PUT', /^groups\/(\d+)\/members\/(\d+)$/, (m, b) => {
      const g = groupOf(m[1]);
      const p = g?.people.find((x) => x.id === Number(m[2]));
      if (!p) return refuse('They are not in the group.', 404);
      if (b.role === 'admin') for (const x of g.people) if (x.role === 'admin') x.role = 'officer';
      if (b.role) Object.assign(p, { role: b.role, decorate: p.decorate || b.role !== 'member' });
      if (typeof b.decorate === 'boolean') p.decorate = b.decorate;
      return { ...groupShown(g), member: b.role === 'admin' ? true : { ...p, name: nameOf(p.id) } };
    }],
    ['POST', /^groups\/(\d+)\/invites$/, (m, b) => {
      const g = groupOf(m[1]);
      const id = Number(b.id);
      if (g && cast.get(id)?.online && !g.people.some((p) => p.id === id)) {
        after(3, () => {
          g.people.push({ id, role: 'member', decorate: false, joinedAt: iso(Date.now()) });
          push({ t: 'channel_note', channel: `group:${g.id}`, text: `${nameOf(id)} joined the group.`, at: Date.now() });
        });
      }
      return groupsAnswer();
    }],
    ['DELETE', /^groups\/(\d+)\/invites$/, (m) => { invites.delete(Number(m[1])); return groupsAnswer(); }],

    ['GET', /^chat\/channels\/([\w-]+)$/, () => ({ lines: [], more: false })],
    ['GET', /^chat\/search$/, (m, b, params) => {
      const words = String(params.get('q') || '').toLowerCase().split(' ').filter(Boolean);
      if (words.join('').length < 3) return refuse('Type three letters or more, or a player\'s name.', 400);
      const found = [...lines.values()].filter((l) => l.channel === chanOfKey(params.get('c')) && words.every((w) => l.text.toLowerCase().includes(w))).sort((x, y) => y.at - x.at).slice(0, 25);
      return { lines: found.map((l) => ({ lid: l.lid, parent: l.parent, id: l.id, name: l.name, text: l.text, at: l.at })), total: found.length, more: false, since: Date.UTC(2026, 10, 4), message: found.length ? '' : 'Nobody said that where you looked. Try fewer words, or other days.' };
    }],
    ['GET', /^chat\/channels\/([\w-]+)\/threads\/(\d+)$/, (m) => { const l = lines.get(Number(m[2])); return { parent: l ? wire(l) : null, lines: (l?.thread || []).map(wire), now: Date.now() }; }],
    ['POST', /^chat\/channels\/([\w-]+)\/lines\/(\d+)\/edit$/, (m, b) => {
      const l = lines.get(Number(m[2]));
      if (!l || l.id !== me.id) return refuse('That is not your line.', 403);
      editLine(l, b.text);
      return { status: 'edited', lid: l.lid, parent: l.parent || null, text: l.text, ...edits(l), live: true };
    }],
    ['GET', /^chat\/channels\/([\w-]+)\/lines\/(\d+)\/revisions$/, (m) => { const l = lines.get(Number(m[2])); return l ? { lid: l.lid, parent: l.parent || null, author: who(l.id), at: l.at, edited: l.edited || 0, current: { text: l.text, at: l.edited || l.at }, revisions: l.revisions || [] } : refuse('Gone', 404); }],
    ['GET', /^chat\/ims\/(\d+)$/, () => ({ lines: [], more: false, blocked: false })],
    ['GET', /^chat\/ims\/(\d+)\/threads\/(\d+)$/, (m) => ({ lines: (ims.get(Number(m[1]))?.lines || []).filter((l) => l.parent === Number(m[2])).map(imWire), blocked: false })],
    ['POST', /^chat\/ims\/(\d+)\/lines\/(\d+)\/edit$/, (m, b) => {
      const l = ims.get(Number(m[1]))?.lines.find((x) => x.id === Number(m[2]));
      if (!l || l.from !== me.id) return refuse('That is not your line.', 403);
      editLine(l, b.text);
      return { status: 'edited', with: Number(m[1]), line: l.id, parent: l.parent || null, text: l.text, ...edits(l), live: true };
    }],
    ['GET', /^chat\/ims\/(\d+)\/lines\/(\d+)\/revisions$/, (m) => { const l = ims.get(Number(m[1]))?.lines.find((x) => x.id === Number(m[2])); return l ? { line: l.id, parent: null, from: l.from, at: l.at, edited: l.edited || 0, current: { text: l.text, at: l.edited || l.at }, revisions: l.revisions || [] } : refuse('Gone', 404); }],

    ['GET', /^auctions$/, (m, b, q) => {
      const words = String(q.get('q') || '').trim().toLowerCase();
      let list = auctions.filter((a) => a.status === 'active' && (q.get('others') !== '1' || a.by !== me.id) && !ignoring.has(a.by)
        && (!q.get('cat') || a.cat === q.get('cat')) && (!q.get('c') || a.c === q.get('c')) && (!Number(q.get('seller')) || a.by === Number(q.get('seller')))
        && (!words || a.c.replace(/_/g, ' ').includes(words) || nameOf(a.by).toLowerCase().includes(words)));
      const sort = { unit: (x, y) => x.cost / x.n - y.cost / y.n, price: (x, y) => x.cost - y.cost, ends: (x, y) => x.ends - y.ends }[q.get('sort')] || ((x, y) => y.at - x.at);
      list = [...list].sort(sort);
      return { auctions: list.map(listing), total: list.length, page: 1, per: 20, q: words, cats: CATS, rules: AUCTION_RULES };
    }],
    ['GET', /^auctions\/mine$/, auctionsMine],
    ['POST', /^auctions$/, async (m, b) => {
      if (!(await goodsRules()).may(String(b.c))) return refused('forbidden', 'This type of item can not be auctioned.');
      const a = { id: String(b.id || hex16()), c: String(b.c), n: Number(b.n) || 1, cost: Number(b.cost) || 1, cat: 'other', by: me.id, status: 'active', at: Date.now(), ends: Date.now() + HOURS * 60 * MIN, ...(b.r != null ? { r: b.r } : {}), ...(b.slip ? { slip: String(b.slip).slice(0, 140) } : {}) };
      auctions.push(a);
      return { status: 'listed', auction: listing(a), receipt: { op: `auc-${a.id}-l`, gave: goods([{ c: a.c, n: a.n }], listing(a).fee), got: goods() } };
    }],
    ['POST', /^auctions\/([0-9a-f]+)\/buy$/, (m) => {
      const a = auction(m[1]);
      if (!a || a.status !== 'active') return refused('sold', 'You snooze, you lose... Someone purchased this auction.');
      if (a.by === me.id) return refused('is_ours', "That's your own auction.");
      sell(a, me.id);
      a.deliverAt = delivered();
      return { status: 'bought', auction: listing(a), receipt: { op: `auc-${a.id}-b`, gave: goods([], a.cost), got: goods() }, delivery: delivery(a) };
    }],
    ['POST', /^auctions\/([0-9a-f]+)\/cancel$/, (m) => {
      const a = auction(m[1]);
      if (!a || a.by !== me.id || a.status !== 'active') return refused('not_found', 'That is not your auction.');
      Object.assign(a, { status: 'cancelled', ended: Date.now(), deliverAt: delivered() });
      return { status: 'cancelled', auction: listing(a), delivery: delivery(a) };
    }],
    ['POST', /^auctions\/([0-9a-f]+)\/collect$/, (m) => {
      const a = auction(m[1]);
      if (!a?.deliverAt) return refused('not_found', 'There is nothing to collect.');
      if (a.deliverAt > Date.now()) return refused('early', 'That delivery is still on its way.');
      a.collected = true;
      return { status: 'collected', receipt: { op: `auc-${a.id}-d`, gave: goods(), got: goods([{ c: a.c, n: a.n }]) }, delivery: delivery(a) };
    }],
    ['POST', /^auctions\/([0-9a-f]+)\/report$/, () => [201, { status: 'reported', ticket: 1 }]],
    ['GET', /^homes\/sellers$/, (m, b, q) => ({ class: q.get('class') || '', page: 1, per: 20, total: 0, more: false, sellers: [] })],

    ['GET', /^mail$/, mailAnswer],
    ['POST', /^mail$/, async (m, b) => {
      const to = typeof b.to === 'number' ? person(b.to) : byName(b.to);
      if (!to || to.id === me.id || to.name.toLowerCase() !== nameOf(to.id).toLowerCase()) return refused('no_player', 'There is no player by that name.');
      const item = b.item ? { c: String(b.item.c), n: Number(b.item.n) || 1, ...(b.item.r != null ? { r: b.item.r } : {}) } : null;
      const currants = Math.max(0, Number(b.currants) || 0);
      const postage = Math.min(200, 2 + (item ? Math.round(Math.max(1, (await goodsRules()).cost(item.c) * 0.1 * item.n)) : 0) + Math.round(currants * 0.1));
      const answered = letters.find((l) => l.id === b.reply);
      if (answered) answered.replied = true;
      const l = { id: String(b.id || hex16()), from: me.id, to: to.id, text: String(b.text || ''), item, currants, postage, sent: Date.now(), at: Date.now(), reply: answered ? { text: answered.text, from: who(answered.from) } : null };
      letters.push(l);
      if (to.online && !ignoring.has(to.id)) after(7, () => letterCame({ from: to.id, text: item || currants ? `Oh, ${me.name}! Thank you, that is just what I needed.` : 'Got your letter! It made my day. Come and say hi when you see me.', reply: { text: l.text, from: who(me.id) } }));
      return { status: 'sent', letter: letterWire(l), receipt: { op: `mail-${l.id}-s`, gave: goods(item ? [{ c: item.c, n: item.n }] : [], postage + currants), got: goods() }, tell: null };
    }],
    ['POST', /^mail\/([0-9a-f]+)\/collect$/, (m) => {
      const l = letters.find((x) => x.id === m[1]);
      if (!l) return refused('not_found', 'There is nothing to collect.');
      l.collected = true;
      return { status: 'collected', receipt: { op: `mail-${l.id}-c`, gave: goods(), got: goods(l.item ? [{ c: l.item.c, n: l.item.n }] : [], l.currants) }, letter: letterWire(l) };
    }],
    ['POST', /^mail\/read$/, (m, b) => { for (const l of letters) if (b.ids?.includes(l.id)) l.read = true; return { status: 'read', read: b.ids || [], unread: 0 }; }],
    ['POST', /^mail\/delete$/, (m, b) => { for (const l of letters) if (b.ids?.includes(l.id)) l.deleted = true; return { status: 'deleted', deleted: b.ids || [], refused: [], unread: 0 }; }],

    ['GET', /^halls\/(\d+)$/, (m) => (Number(m[1]) === hall.group ? hallView(groupOf(m[1])) : refuse('That group has no hall.', 404))],
    ['PUT', /^halls\/(\d+)\/decor$/, (m, b) => {
      if (b.room === 'library') { hall.library = { rev: hall.library.rev + 1, decor: b.decor }; return { status: 'saved', ...hall.library, gave: {}, got: {} }; }
      hall.decor = b.decor;
      return { status: 'saved', rev: (hall.rev += 1), decor: hall.decor, gave: {}, got: {} };
    }],
    ['POST', /^halls\/(\d+)\/open$/, () => { hall.open = Date.now() + 60 * MIN; return { open: { until: hall.open }, announced: true }; }],
    ['DELETE', /^halls\/(\d+)\/open$/, () => { hall.open = 0; return { open: null }; }],
    ['PUT', /^halls\/(\d+)\/boxes\/(\d+)$/, (m, b) => { const x = hall.boxes.find((y) => y.uid === Number(m[2])); if (x) x.price = Number(b.price) || 0; return { box: boxWire(x || hall.boxes[0]) }; }],
    ['POST', /^halls\/(\d+)\/boxes\/(\d+)\/stock$/, (m, b) => {
      const x = hall.boxes.find((y) => y.uid === Number(m[2]));
      if (!x || (x.by && x.by !== me.id)) return refuse("That box is another member's.", 403);
      Object.assign(x, { class: b.class, stock: x.stock + (Number(b.n) || 0), by: me.id });
      return { n: Number(b.n) || 0, box: boxWire(x) };
    }],
    ['GET', /^halls\/(\d+)\/notes$/, () => ({ notes: hall.notes })],
    ['POST', /^halls\/(\d+)\/notes$/, (m, b) => { const n = { id: hall.notes.length + 1, author: who(me.id), by: who(me.id), authorId: me.id, name: me.name, body: String(b.body || ''), at: Date.now(), createdAt: Date.now() }; hall.notes.unshift(n); return { status: 'posted', note: n, notes: hall.notes }; }],
    ['DELETE', /^halls\/(\d+)\/notes\/(\d+)$/, (m) => { hall.notes = hall.notes.filter((n) => n.id !== Number(m[2])); return { status: 'deleted', notes: hall.notes }; }],
    ['GET', /^halls\/(\d+)\/motions$/, () => ({ motions: [] })],
    ['GET', /^halls\/(\d+)\/shrine$/, () => refuse('No shrine yet.', 404)],
    ['GET', /^hall-library\/(\d+)$/, (m) => ({ job: m[1], group: who(hall.group), admin: false, officer: false, capacity: 40, books: [], bays: [], log: [] })],
    ['GET', /^hall-charter\/(\d+)$/, () => ({ group: { id: hall.group, name: groupOf(hall.group).name }, builtAt: ago(60 * 24 * 30), upgrades: [], members: groupOf(hall.group).people.map((p) => ({ ...who(p.id), role: p.role, title: '', books: 0 })), admin: false })],

    ['POST', /^chat\/channels\/(global|help|trade)\/slow$/, (m, b) => { if (b.on === true) slowChats[m[1]] = Date.now() + 3600e3; else delete slowChats[m[1]]; return { slow: { ...slowChats } }; }],
    ['POST', /^chat\/channels\/(global|help|trade)\/lines\/(\d+)\/hide$/, (m) => ({ status: 'hidden', lid: Number(m[2]), parent: 0 })],
    ['GET', /^snaps$/, album],
    ['POST', /^snaps$/, (m, b) => {
      const url = /^data:/.test(b.image || '') ? b.image : `data:image/webp;base64,${b.image || ''}`;
      const s = { id: snaps.length + 1, url, small: url, caption: String(b.caption || ''), street: b.street, x: b.x, y: b.y, at: iso(Date.now()), public: false, owner: me };
      snaps.push(s);
      return [201, { snap: s, ...album() }];
    }],
    ['DELETE', /^snaps\/(\d+)$/, (m) => { const i = snaps.findIndex((s) => s.id === Number(m[1])); if (i >= 0) snaps.splice(i, 1); return album(); }],
    ['POST', /^snaps\/(\d+)\/public$/, (m, b) => { const s = snaps.find((x) => x.id === Number(m[1])); if (s) s.public = b.public === true; return { snap: s ? page(s) : null, ...album() }; }],
    ['GET', /^snaps\/buddies$/, () => ({ today: iso(Date.now()).slice(0, 10), snaps: [], next: null })],
    ['GET', /^snaps\/random$/, () => ({ snap: null })],
    ['GET', /^snaps\/cards$/, () => ({ cards: {} })],

    ['GET', /^profile$/, () => ({ ...me, url: '/players/visitor/', aboutMax: 500, homeLayoutVersions: [], ...profile })],
    ['PUT', /^profile$/, (m, b) => { profile.about = String(b.about || ''); return { ...me, url: '/players/visitor/', aboutMax: 500, ...profile }; }],
    ['PUT', /^profile\/[\w-]+$/, () => ({ ...me, url: '/players/visitor/', aboutMax: 500, ...profile })],
    ['GET', /^homes\/access$/, () => ({ access: { house: 'open', apartment: 'open', treehouse: 'open' }, places: { house: true, apartment: false, treehouse: false } })],
    ['GET', /^homes\/visitors$/, () => ({ allow: false, can: { ok: true, error: '', reason: '' } })],
    ['GET', /^homes\/(?:tending|yard|machines|icons|drops|pool)$/, () => ({ acts: [], icons: [], stacks: [], machines: [] })],
    ['GET', /^homes\/\d+$/, () => refuse('The players in the Guide are pretend, so there is no home to visit.', 404)],
    ['POST', /^homes\/random$/, () => refuse('The players in the Guide are pretend, so there is no home to visit.', 404)],
    ['GET', /^keys$/, () => ({ given: [], received: [], houseLimit: 20, playerLimit: 20, hasHouse: true, hasApartment: false, homeKeys: { given: [], received: [] }, homes: [{ place: 'house' }] })],
    ['GET', /^quarter\/(\w+)$/, (m) => ({ street: m[1], lots: [], mine: null, held: {}, holdings: [], slots: {}, signKinds: [], ownerNames: [], moves: true })],
    ['GET', /^greeters\/me$/, () => ({ opted: Boolean(state.greeter), graduated: Boolean(state.greeter), trainee: false, great: 0, meh: 0, eligible: false, why: 'level', text: '', level: 5, need: 11, barredUntil: 0 })],
    ['GET', /^radiance$/, () => ({ rank: 0, cards: [], watch: watch() })],
    ['GET', /^teleportation$/, () => ({ rank: 0, watch: watch() })],
    ['GET', /^gifts$/, () => ({ gifts: [] })],
    ['GET', /^drops$/, () => ({ drops: [] })],
    ['GET', /^boards\/mine$/, () => ({ boards: [] })],
    ['GET', /^butler$/, () => ({ parcels: [] })],
    ['GET', /^currants\/history$/, () => ({ rows: [] })],
    ['GET', /^tickets\/unread$/, () => ({ unread: 0 })],
    ['GET', /^tickets$/, () => ({ tickets: [] })],
    ['POST', /^ledger\/starter-bags$/, () => ({ status: 'none' })],
    ['POST', /^community\/notices\/game$/, () => ({ notices: [] })],
    ['POST', /^feedback$/, () => [201, { status: 'sent', id: 1 }]],
    ['GET', /^events\/(?:mine|open)$/, () => ({ event: null, events: [] })],
    ['GET', /^backups$/, () => ({ slots: 3, maxBytes: 0, backups: [] })],
    ['GET', /^maps\/gates$/, () => ({ gates: [] })],
  ];

  function editLine(l, text) {
    const at = Date.now();
    l.revisions = [...(l.revisions || []), { text: l.text, at: l.edited || l.at, replacedAt: at }];
    l.edited = at;
    l.text = String(text || '').trim() || l.text;
  }

  /** The answer to a call that is not for a file: [status, body], or a promise of it. */
  function answer(method, input, init) {
    const path = sitePath(input);
    let url;
    try { url = new URL(String(input?.url ?? input), base); } catch { return [404, {}]; }
    if (path === 'wp-admin/admin-ajax.php') return [200, url.searchParams.get('action') === 'rest-nonce' ? '0123456789' : { success: false }];
    const route = path?.startsWith('wp-json/groddle/v1/') ? path.slice('wp-json/groddle/v1/'.length).replace(/\/$/, '') : null;
    if (route !== null) {
      let body = {};
      if (typeof init?.body === 'string') { try { body = JSON.parse(init.body) || {}; } catch { body = {}; } }
      for (const [verb, re, fn] of ROUTES) {
        const m = verb === method ? re.exec(route) : null;
        if (!m) continue;
        const out = fn(m, body, url.searchParams);
        const shape = (o) => (Array.isArray(o) ? o : [200, o]);
        return typeof out?.then === 'function' ? out.then(shape) : shape(out);
      }
    }
    once(`${method} ${path ?? url.origin}`);
    return [200, {}];
  }

  /* ---------------------------------------------------------------- */
  /* The realtime server                                               */
  /* ---------------------------------------------------------------- */

  /** The one socket that is open, and whether the server is away (the reconnecting states). */
  let socket = null;
  let away = false;
  class Socket {
    constructor(url) {
      this.url = String(url);
      this.readyState = 0;
      after(0.03, () => {
        if (this.readyState !== 0) return;
        if (away) { this.shutBy(1006); return; }
        this.readyState = 1;
        socket = this;
        this.onopen?.({});
      });
    }

    send(data) {
      let msg = null;
      try { msg = JSON.parse(data); } catch { return; }
      after(0.03, () => { if (this.readyState === 1) hear(msg); });
    }

    close(code = 1000) { this.shutBy(code); }

    shutBy(code) {
      if (this.readyState === 3) return;
      this.readyState = 3;
      if (socket === this) socket = null;
      after(0, () => this.onclose?.({ code }));
    }

    addEventListener(type, fn) { this[`on${type}`] = fn; }

    removeEventListener() {}
  }
  for (const [k, v] of Object.entries({ CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })) { Socket[k] = v; Socket.prototype[k] = v; }
  /** A frame from the server. */
  const push = (msg) => { if (socket?.readyState === 1) socket.onmessage?.({ data: JSON.stringify(msg) }); };

  /** Where you are, and the street the demo started on. */
  let at = { street: '', x: 0, y: 0, dir: 1 };
  let homeStreet = query.get('streetdemo') || world.street.tsid;
  let started = false;
  /** A player following you: your own steps, a moment later. */
  const following = new Set();
  const [TANSY, BISCUIT] = world.cast.map((p) => p.id);
  const isHall = (street) => street === 'GA51318ODPB2UF7' || street === 'GHALLROOM00692' || street === 'HALLCLUB_692';
  const placeOf = (p) => (p.street === 'here' ? homeStreet : p.street);
  function hereNow() {
    if (!at.street) return [];
    if (isHall(at.street)) return [TANSY, BISCUIT].map((id) => cast.get(id)).filter((p) => p?.online);
    return [...cast.values()].filter((p) => p.online && placeOf(p) === at.street);
  }
  const standing = new Map();
  function playerWire(p) {
    // In a hall you come in by a door at its end: they stand further in.
    const off = isHall(at.street) ? (p.id === TANSY ? 230 : 420) : p.at || 200;
    if (!standing.has(p.id)) standing.set(p.id, { x: Math.round(at.x + off), y: at.y, dir: off > 0 ? -1 : 1, anim: state.dance?.includes(p.id) ? 'dance' : 'stand' });
    return { id: p.id, name: p.name, look: p.look, ...standing.get(p.id) };
  }
  const online = (p) => p.online && !ignoring.has(p.id);
  const statusRow = (p) => ({ id: p.id, name: p.name, street: placeOf(p) || '' });
  function addsYou(id) {
    reverse.set(id, false);
    push({ t: 'buddy_added', ...who(id) });
  }

  /* —— Talking —— */
  const turns = new Map();
  /** The words someone answers with in a place, or ''. */
  function reply(place, text) {
    const rows = world.replies[place] || [];
    const row = rows.find((r) => !r.if || new RegExp(r.if, 'i').test(String(text).trim()));
    if (!row) return '';
    const n = turns.get(row) || 0;
    turns.set(row, n + 1);
    return row.say[n % row.say.length].replace(/\{name\}/g, me.name);
  }
  /** Who answers: the one named in the words, else one of `ids` in turn. */
  function answerer(ids, text) {
    const list = ids.filter((id) => cast.get(id)?.online && !ignoring.has(id));
    if (!list.length) return 0;
    const named = list.find((id) => nameOf(id).toLowerCase().split(' ').some((n) => n.length > 2 && String(text).toLowerCase().includes(n)));
    if (named) return named;
    const n = turns.get('answerer') || 0;
    turns.set('answerer', n + 1);
    return list[n % list.length];
  }
  /** A line of a channel, a group or the party, from anyone; you hear it. */
  function speak(channel, by, text, parent = 0) {
    if (ignoring.has(Number(by))) return null;
    const l = line(channel, by, text, { parent });
    if (parent) push({ t: 'thread_said', channel, parent, line: wire(l), n: lines.get(parent)?.thread.length || 1, last: who(by) });
    else if (channel === 'party') push({ t: 'party_said', ...wire(l) });
    else { log(channel).push(l); push({ t: 'channel_said', channel, ...wire(l) }); }
    return l;
  }
  function sayHere(by, text) {
    if (!hereNow().some((p) => p.id === by) || ignoring.has(by)) return;
    push({ t: 'said', ...wire(line('local', by, text)) });
  }
  /** They type for a moment, then say it on the street. */
  function answerHere(by, text) {
    const s = standing.get(by);
    if (s) { s.dir = at.x < s.x ? -1 : 1; push({ t: 'moved', id: by, ...s }); }
    after(0.7, () => push({ t: 'typing', id: by }));
    after(2.1, () => sayHere(by, text));
  }
  function im(withId, from, text, parent = 0) {
    const c = imWith(withId);
    const l = imLineOf(from, text, Date.now(), parent);
    c.lines.push(l);
    c.closed = false;
    if (from !== me.id) c.unread += 1;
    push({ t: 'im', with: { ...who(withId), online: cast.get(withId)?.online === true }, line: imWire(l), unread: c.unread });
  }
  const names = (list) => (list.length < 2 ? `${list[0] || 'nobody'}` : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
  const roster = (list) => (list.length ? `${names(list)} ${list.length === 1 ? 'is' : 'are'} here` : 'You are the only person here.');
  const peopleIn = (channel) => {
    const g = /^group:(\d+)$/.exec(channel);
    const ids = g ? (groupOf(g[1])?.people || []).map((p) => p.id) : [...cast.keys()];
    return ids.filter((id) => id !== me.id && cast.get(id)?.online && !ignoring.has(id));
  };

  /* —— The party —— */
  let party = null;
  const partyWire = () => (party ? { leader: party.leader, members: party.ids.map((id) => ({ ...who(id), leader: id === party.leader, online: true, away: false, street: id === me.id ? at.street : placeOf(cast.get(id)) || '' })) } : null);
  const partyNow = () => push({ t: 'party', party: partyWire() });
  const partyLine = (text) => push({ t: 'party_activity', text });
  function joinParty(id) {
    party ||= { leader: me.id, ids: [me.id] };
    if (party.ids.includes(id)) return;
    party.ids.push(id);
    partyNow();
    partyLine(`${nameOf(id)} has joined the party`);
    if (party.ids.length === 2) after(1.6, () => party && speak('party', id, `Hi, ${me.name}! Where shall we go?`));
  }

  /* —— Trading —— */
  let trade = null;
  const side = () => ({ v: 0, items: [], currants: 0, accepted: false });
  const tradeNow = (extra = {}) => push({ t: 'trade_state', trade: trade.id, mine: trade.mine, theirs: trade.theirs, ...extra });
  function openTrade(id, by = me.id) {
    if (trade) { push({ t: 'error', code: 'trade', message: 'You are already trading with someone else. Finish that up first.' }); return; }
    trade = { id: `pretend-${hex16()}`, with: id, mine: side(), theirs: side() };
    push({ t: 'trade_open', trade: trade.id, with: who(id), by });
    const t = trade;
    after(1.8, () => {
      if (trade !== t) return;
      const offer = clone(world.offers[id] || world.offers.any);
      Object.assign(t.theirs, offer, { v: t.theirs.v + 1, accepted: false });
      t.mine.accepted = false;
      tradeNow();
    });
  }
  function settleTrade(t) {
    if (trade !== t || !t.mine.accepted) return;
    t.theirs.accepted = true;
    tradeNow();
    after(0.5, () => {
      if (trade !== t) return;
      trade = null;
      const offer = (s) => goods(s.items, s.currants);
      push({ t: 'trade_done', trade: t.id, with: who(t.with), gave: offer(t.mine), got: offer(t.theirs) });
      if (hereNow().some((p) => p.id === t.with)) after(1.4, () => sayHere(t.with, 'Thank you! Lovely doing business with you.'));
    });
  }

  /* —— The ground, the hall's cabinet and shop —— */
  const ground = new Map();
  const groundHere = () => { if (!ground.has(at.street)) ground.set(at.street, new Map()); return ground.get(at.street); };

  let roads = null;
  /** Every road built and the pie club's hall theirs (assets/content/street-jobs.json says which projects there are). */
  async function projects() {
    if (!roads) {
      roads = {};
      try {
        const jobs = (await (await realFetch(new URL('assets/content/street-jobs.json', base).href)).json()).jobs || {};
        for (const [id, job] of Object.entries(jobs)) if (job.kind === 'street') roads[id] = { at: ago(60 * 24 * 60), option: '' };
      } catch { /* the roads stay as the game has them */ }
    }
    const now = Date.now();
    push({ t: 'project_world', now, built: { ...roads, [hall.job]: { at: ago(60 * 24 * 6), option: '' } }, rest: {} });
    const g = groupOf(hall.group);
    push({ t: 'project_street', street: at.street, now, jobs: at.street === 'GLI32N0F1UD114O' || isHall(at.street) ? { [hall.job]: { phase: 0, got: {}, mine: {}, done: ago(60 * 24 * 6), count: 4, top: [{ ...who(TANSY), cost: 5200 }, { ...who(BISCUIT), cost: 3100 }], hall: { claim: 200, minutes: 180, claimed: true, owned: true, by: who(TANSY), group: { id: g.id, name: g.name } } } } : {} });
  }

  const HI = ['stars', 'hearts', 'flowers', 'birds'];
  const board = { bats: 1, birds: 4, butterflies: 2, cubes: 0, flowers: 5, hands: 1, hearts: 6, hi: 2, pigs: 3, rocketships: 0, stars: 3 };
  let hiSign = '';

  /** Kinds the game sends that ask for no answer. */
  const QUIET = new Set(['active', 'afk', 'buddy_tell', 'feat_add', 'feat_ack', 'garden_ack', 'garlic_breath', 'gift_holds', 'greeter_mute', 'greeter_sync', 'hi_ack', 'hi_hit', 'home_access_tell', 'home_key_tell', 'home_pass', 'im_read', 'listen_set',
    'love_set', 'mail_tell', 'meteor_sync', 'new_ur_sync', 'obj_dig', 'obj_mine', 'owed_ack', 'patch_ack', 'pets_put', 'project_ack', 'quoin_status', 'radiance_watch', 'rook_attacks', 'rook_sync', 'summon_paid', 'trade_ack', 'verb_landed', 'verbs_influence', 'seat', 'hall_goals_sync', 'hall_shrine_sync', 'birthday_sync', 'event_sync', 'emote_off', 'bacon_sniff']);

  /** Somebody writes in a small chat ('group:9901', or their IM). */
  const typingAt = (channel, id) => push({ t: 'chat_typing', ...(String(channel).startsWith('group:') ? { channel } : { with: id }), id, name: nameOf(id) });
  const HEARD = {
    chat_typing: () => {},
    auth: () => push({ t: 'hello', you: me, off: presence.off, halls: true, hallExtras: false, look: true, wait: 5000, aptTowers: [], upkeep: '' }),
    ping: () => push({ t: 'pong' }),
    join(m) {
      at = { street: m.street, x: Number(m.x) || 0, y: Number(m.y) || 0, dir: m.dir < 0 ? -1 : 1 };
      const first = !started;
      if (first) { started = true; homeStreet = m.street; }
      standing.clear();
      for (const id of following) { const p = cast.get(id); p.street = m.street; }
      push({ t: 'street', street: m.street, players: hereNow().filter(online).map(playerWire) });
      push({ t: 'ground_state', street: m.street, stacks: [...groundHere().values()] });
      if (party) partyNow();
      if (first) {
        if (state.greeter) push({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
        for (const p of hereNow().filter(online)) if (buddies.has(p.id) || reverse.has(p.id)) push({ t: 'buddy_moved', ...statusRow(p) });
        if (state.party) { party = { leader: me.id, ids: [me.id, ...state.party] }; partyNow(); }
        for (const [seconds, what, ...rest] of then) after(seconds, () => EVENTS[what]?.(...rest));
      }
    },
    leave: () => { at = { ...at, street: '' }; },
    look: () => {},
    typing: () => {},
    move(m) {
      const step = { x: m.x, y: m.y, dir: m.dir, anim: m.anim };
      Object.assign(at, { x: m.x, y: m.y, dir: m.dir });
      for (const id of following) after(0.7, () => { if (!standing.has(id)) return; const s = { ...step, x: step.x - 70 * (step.dir < 0 ? -1 : 1) }; standing.set(id, s); push({ t: 'moved', id, ...s }); });
    },
    chat(m) {
      push({ t: 'said', ...wire(line('local', me.id, m.text)) });
      const by = answerer(hereNow().map((p) => p.id), m.text);
      const words = by && reply('local', m.text);
      if (words) answerHere(by, words);
    },
    emote(m) {
      if (!['happy', 'surprise', 'angry'].includes(m.e)) return;
      const by = answerer(hereNow().map((p) => p.id), '');
      if (by) after(1.1, () => push({ t: 'emoted', id: by, e: m.e === 'angry' ? 'surprise' : 'happy' }));
    },
    react(m) {
      const l = lines.get(Number(m.line));
      if (!l) return;
      toggle(l.r, m.e, m.on);
      push({ t: 'reacted', line: l.lid, r: reactions(l) });
    },

    buddies_watch: () => push({ t: 'buddies_status', online: [...cast.values()].filter((p) => online(p) && (buddies.has(p.id) || reverse.has(p.id))).map(statusRow) }),
    presence_watch: () => push({ t: 'presence_count', n: world.onlineCount }),
    small_show: () => {}, // nobody here has drunk a Pocket-Size Potion, so there is nothing to answer
    greeter_new_players: () => state.greeter && push({ t: 'greeter_new_players', players: state.fresh.map((f) => ({ ...who(f.id), level: f.level, street: f.away ? undefined : homeStreet })) }),
    groups_watch: () => { push({ t: 'groups_status', groups: groups.filter(memberOf).map((g) => g.id), channels: ['global', 'help', 'trade'], newbie: true, open: [...chats.channels.filter((c) => c !== 'greeters'), ...groups.filter(memberOf).filter((g) => !chats.closed.includes(g.id)).map((g) => `group:${g.id}`)].filter((c) => { HEARD.channel_join({ channel: c }); return true; }), typing: true }); push({ t: 'channel_places', places: {} }); },
    channel_read: () => {},
    channel_join: (m) => push({ t: 'channel_joined', channel: m.channel, history: log(m.channel).slice(-50).map(wire) }),
    channel_leave: (m) => push({ t: 'channel_left', channel: m.channel }),
    channel_say(m) {
      speak(m.channel, me.id, m.text);
      const by = answerer(peopleIn(m.channel), m.text);
      const words = by && reply(m.channel.startsWith('group:') ? 'group' : m.channel, m.text);
      if (words && m.channel.startsWith('group:')) after(0.6, () => typingAt(m.channel, by));
      if (words) after(2.4, () => speak(m.channel, by, words));
    },
    channel_who: (m) => push({ t: 'channel_note', channel: m.channel, text: roster(peopleIn(m.channel).map(nameOf)) }),
    thread_get: (m) => push({ t: 'thread', channel: m.channel, parent: Number(m.parent), known: true, lines: (lines.get(Number(m.parent))?.thread || []).map(wire) }),
    thread_say(m) {
      speak(m.channel, me.id, m.text, Number(m.parent));
      const by = answerer(peopleIn(m.channel), m.text);
      if (by) after(2.4, () => speak(m.channel, by, reply('thread', m.text), Number(m.parent)));
    },

    im_sync: () => push({ t: 'im_state', convs: [...ims].filter(([id, c]) => !c.closed && !ignoring.has(id)).sort((a, b) => b[1].lines.at(-1).at - a[1].lines.at(-1).at).map(([id, c]) => ({ with: { ...who(id), online: cast.get(id)?.online === true }, lines: c.lines.map(imWire), unread: c.unread })) }),
    im_send(m) {
      const to = Number(m.to);
      if (!cast.has(to)) { push({ t: 'im_no', reason: to === me.id ? 'self' : 'offline', with: to }); return; }
      if (ignoring.has(to)) { push({ t: 'im_no', reason: 'on your ignore list', with: to }); return; }
      im(to, me.id, m.text, Number(m.parent) || 0);
      if (cast.get(to).online) after(0.7, () => typingAt('im', to));
      if (cast.get(to).online) after(2.6, () => im(to, to, reply('im', m.text), Number(m.parent) || 0));
    },
    im_read: (m) => { const c = ims.get(Number(m.with)); if (c) c.unread = 0; },
    im_close: (m) => { const c = ims.get(Number(m.with)); if (c) c.closed = true; },
    im_react(m) {
      const l = ims.get(Number(m.with))?.lines.find((x) => x.id === Number(m.line));
      if (!l) return;
      toggle(l.reacted, m.e, m.on);
      push({ t: 'im_reacted', with: Number(m.with), line: l.id, r: imReactions(l) });
    },

    party_invite(m) {
      const p = m.id ? cast.get(Number(m.id)) : byName(m.name);
      if (!p?.online) { partyLine(`${p?.name || m.name || 'That player'} is currently offline.`); return; }
      if (party?.ids.includes(p.id)) { partyLine(`${p.name} is already in your party.`); return; }
      partyLine(`You have invited ${p.name} to join your party.`);
      after(2, () => joinParty(p.id));
    },
    party_accept(m) {
      const id = Number(m.from);
      party = { leader: id, ids: [id, me.id] };
      partyNow();
      partyLine(`You joined a party with ${nameOf(id)}`);
      after(1.6, () => party && speak('party', id, reply('party', 'hi')));
    },
    party_decline: () => {},
    party_leave() { if (!party) return; party = null; partyNow(); partyLine('You have left the party'); },
    party_chat(m) {
      if (!party) return;
      speak('party', me.id, m.text);
      const by = answerer(party.ids.filter((id) => id !== me.id), m.text);
      if (by) after(2, () => party && speak('party', by, reply('party', m.text)));
    },
    party_space_start: () => push({ t: 'party_space_refused', why: 'ledger', text: 'Party Packs stay shut in the Guide.' }),

    trade_start(m) {
      const p = m.id ? cast.get(Number(m.id)) : byName(m.name);
      if (!p || !hereNow().includes(p)) { push({ t: 'error', code: 'trade', message: 'You must be in the same location!' }); return; }
      openTrade(p.id);
    },
    trade_offer(m) {
      if (!trade || m.trade !== trade.id) return;
      Object.assign(trade.mine, { v: Number(m.v) || trade.mine.v + 1, items: m.items || [], currants: Number(m.currants) || 0, accepted: false });
      trade.theirs.accepted = false;
      tradeNow();
    },
    trade_accept(m) {
      if (!trade || m.trade !== trade.id) return;
      trade.mine.accepted = true;
      tradeNow();
      const t = trade;
      after(1.5, () => settleTrade(t));
    },
    trade_unlock(m) { if (trade && m.trade === trade.id) { trade.mine.accepted = false; tradeNow(); } },
    trade_cancel(m) { if (trade && m.trade === trade.id) { trade = null; push({ t: 'trade_cancel', trade: m.trade }); } },
    trade_check: (m) => push({ t: 'trade_void', trade: m.trade }),
    trade_request() {
      push({ t: 'trade_requested', from: who(me.id), text: 'You are looking for someone to trade with.', timeout: 300, mine: true });
      const by = answerer(hereNow().map((p) => p.id), '');
      if (by) after(3.5, () => { push({ t: 'trade_unrequested', from: me.id }); openTrade(by, by); });
    },
    trade_request_cancel: () => push({ t: 'trade_unrequested', from: me.id }),
    trade_request_accept(m) { push({ t: 'trade_unrequested', from: Number(m.from) }); openTrade(Number(m.from), Number(m.from)); },

    gift_give(m) {
      const p = cast.get(Number(m.to));
      const op = `gift-${hex16()}`;
      const ok = p && hereNow().includes(p);
      push({ t: 'gift_given', op, ref: m.ref, to: who(m.to), status: ok ? 'settled' : 'refused', ...(ok ? {} : { why: 'not_there', text: "You can't do that to a player that isn't there!" }), item: m.item || null, box: m.box || null, ...(m.bag ? { bag: m.bag, bagKey: m.bagKey } : {}), note: Boolean(m.note), level: 7 });
      if (ok) answerHere(p.id, `For me? Thank you, ${me.name}!`);
    },
    verb_do(m) {
      const p = cast.get(Number(m.to));
      const ok = p && hereNow().includes(p);
      push({ t: 'verb_done', verb: m.verb, ref: m.ref, status: ok ? 'ok' : 'refused', ...(ok ? {} : { text: 'That player is too far away. Try moving a little closer.' }), to: who(m.to), id: `v-${hex16()}`, block: m.block || '', garlic: m.garlic === true });
      if (ok && ['hug', 'high_five', 'kiss'].includes(m.verb)) after(2.2, () => push({ t: 'verb_got', verb: m.verb === 'kiss' ? 'hug' : m.verb, id: `v-${hex16()}`, from: who(p.id), block: '', garlic: false }));
    },
    follow_start(m) {
      const id = Number(m.id);
      push({ t: 'follow_waiting', ...who(id) });
      after(1.6, () => push({ t: 'follow_started', ...who(id), streets: 1 }));
    },
    // I1288: the leader shakes one off, as follow.go does.
    follow_evade(m) {
      const id = Number(m.id);
      if (following.delete(id)) push({ t: 'follow_list', followers: [...following].map(who), added: 0, removed: id, why: 'evaded' });
    },
    follow_stop: () => push({ t: 'follow_ended', id: 0, name: '', why: 'stopped' }),
    follow_answer(m) {
      const id = Number(m.id);
      if (m.accept !== true) return;
      following.add(id);
      push({ t: 'follow_list', followers: [who(id)], added: id, removed: 0, why: '' });
    },

    hi_sync: () => push({ t: 'hi_state', day: 1, variant: hiSign, butler: '', board, yesterday: { variant: 'hearts', count: 31, top: { ...who(TANSY), count: 9, variant: 'hearts' } }, held: 0 }),
    hi_board: () => push({ t: 'hi_board', board }),
    hi_say() {
      const random = !hiSign;
      hiSign ||= HI[Math.floor(Math.random() * HI.length)];
      const by = answerer(hereNow().map((p) => p.id), '');
      push({ t: 'hi_said', variant: hiSign, random, target: by ? who(by) : null, infected: Boolean(by), bonus: false, mood: 0, counters: [], grant: [], activity: by ? `You said hi to ${nameOf(by)}.` : '' });
      if (by) after(2, () => { push({ t: 'hi_got', from: who(by), variant: hiSign, infected: false, bonus: false, mood: 5, counters: [], activity: `${nameOf(by)} said hi to you.` }); push({ t: 'hi_emoted', id: by, variant: hiSign, target: me.id, mood: 5 }); });
    },

    // Things on the street are yours alone here, by the rules of a solo game: the server shares none of them.
    quoin_sync: (m) => push({ t: 'quoins', street: m.street, shared: false, quoins: [], gone: [] }),
    obj_sync: () => push({ t: 'objs', street: at.street, snap: true, none: true, objs: [] }),
    garden_sync: () => push({ t: 'gardens', street: at.street, snap: true, none: true, now: Date.now(), plots: {} }),
    patch_sync: () => push({ t: 'patches', street: at.street, snap: true, none: true, now: Date.now(), plots: {} }),
    project_sync: () => { projects(); },
    feat_sync: () => {},

    ground_drop(m) {
      const s = { id: `drop-${hex16()}`, ...m.item, x: m.x, y: m.y, by: who(me.id), at: Date.now() };
      groundHere().set(s.id, s);
      push({ t: 'ground_added', stack: s });
      push({ t: 'ground_dropped', op: s.id, ref: m.ref, status: 'settled', stack: s });
    },
    ground_pickup(m) {
      const s = groundHere().get(m.id);
      const op = `${m.id}-t`;
      if (!s) { push({ t: 'ground_taken', op, id: m.id, status: 'refused', why: 'gone', text: 'Someone got there first.', item: null }); return; }
      groundHere().delete(m.id);
      push({ t: 'ground_taken', op, id: m.id, status: 'settled', item: { c: s.c, n: s.n, ...(s.r != null ? { r: s.r } : {}), ...(s.t != null ? { t: s.t } : {}) } });
      push({ t: 'ground_gone', id: m.id, by: who(me.id), why: 'picked' });
    },

    hall_cabinet_move(m) {
      const n = Math.max(1, Number(m.n) || 1);
      const row = hall.cabinet.find((r) => r.classTsid === m.class);
      if (m.kind === 'take' && (!row || row.count < n)) { push({ t: 'hall_cabinet_moved', group: m.group, op: m.op, status: 'refused', why: 'short', text: "The cabinet doesn't have that many." }); return; }
      if (row) row.count += m.kind === 'take' ? -n : n;
      else hall.cabinet.push({ classTsid: m.class, count: n });
      hall.cabinet = hall.cabinet.filter((r) => r.count > 0);
      push({ t: 'hall_cabinet_moved', group: m.group, op: m.op, status: 'settled', kind: m.kind, class: m.class, slot: m.slot, n, contents: hall.cabinet });
    },
    hall_sdb_buy(m) {
      const b = hall.boxes.find((x) => x.uid === Number(m.uid));
      const n = Math.max(1, Number(m.count) || 1);
      if (!b || b.stock < n) { push({ t: 'hall_sdb_bought', group: m.group, op: m.op, uid: m.uid, status: 'refused', why: 'stock', text: 'That box is empty.' }); return; }
      b.stock -= n;
      push({ t: 'hall_sdb_bought', group: m.group, op: m.op, uid: b.uid, status: 'settled', class: b.class, n, price: b.price, total: n * b.price, stock: b.stock });
    },
  };
  function toggle(map, e, on) {
    if (!map.has(e)) map.set(e, new Set());
    const s = map.get(e);
    if (on === true || (on === undefined && !s.has(me.id))) s.add(me.id);
    else s.delete(me.id);
  }
  function hear(msg) {
    const kind = String(msg?.t || '');
    if (Object.hasOwn(HEARD, kind)) HEARD[kind](msg);
    else if (!QUIET.has(kind)) once(`the message "${kind}"`);
  }

  /** What a state's `then` can make happen. */
  const EVENTS = {
    typing: (tab, id) => typingAt(tab, id),
    poll: (channel, by, ask, votes) => { const p = askPoll(channel, by, ask, votes); push({ t: 'chat_poll', channel, poll: { ...p, mine: undefined } }); },
    pin: (channel, nth) => { const key = channel.replace(':', '-'); pinIds.set(key, [log(channel).at(nth).lid, ...(pinIds.get(key) || [])]); push({ t: 'chat_pins', channel, pins: pinsOf(key) }); },
    say: sayHere,
    channel: speak,
    im: (by, text) => im(by, by, text),
    'buddy-added': addsYou,
    online: (id, street) => { Object.assign(cast.get(id), { online: true, street }); push({ t: 'buddy_online', ...statusRow(cast.get(id)) }); if (placeOf(cast.get(id)) === at.street) push({ t: 'joined', player: playerWire(cast.get(id)) }); },
    offline: (id) => { cast.get(id).online = false; push({ t: 'buddy_offline', ...who(id) }); if (standing.delete(id)) push({ t: 'left', id }); },
    'party-ask': (id) => push({ t: 'party_invited', from: who(id), text: `${nameOf(id)} has invited you to join their Party Chat.`, timeout: 89 }),
    'trade-ask': (id) => push({ t: 'trade_requested', from: who(id), text: `${nameOf(id)} is looking for someone to trade with.`, timeout: 300, mine: false }),
    'trade-open': (id) => openTrade(id, id),
    'follow-ask': (id) => push({ t: 'follow_asked', ...who(id) }),
    gift: (id, item) => push({ t: 'gift_got', op: `gift-${hex16()}`, from: who(id), item, box: null, note: null }),
    mail: letterCame,
    drop: (seconds) => { away = true; socket?.shutBy(1006); if (seconds) after(seconds, () => { away = false; }); },
  };

  /* ---------------------------------------------------------------- */
  /* Shut, then multiplayer                                            */
  /* ---------------------------------------------------------------- */

  shutThePage();
  // The demo's own start, in the address the game reads, as js/practice-mode.js fills in a Guide link: an open street,
  // and a home of your own (a mailbox comes with it).
  const starts = { ...(query.has('streetdemo') ? {} : { streetdemo: world.street.tsid, streetx: String(world.street.x) }), homedemo: 'owned' };
  for (const [k, v] of Object.entries(starts)) if (!query.has(k)) query.set(k, v);
  try { w.history.replaceState(w.history.state, '', `${w.location.pathname}?${query}${w.location.hash}`); } catch { /* the game's own start */ }
  w.GRODDLE_MODE = 'multiplayer';
  w.GRODDLE_WEATHER = 'off';
  w.GRODDLE_MP_BOOT = {
    saveUrl: new URL('wp-json/groddle/v1/save', base).href,
    nonceUrl: new URL('wp-admin/admin-ajax.php?action=rest-nonce', base).href,
    nonce: '0123456789',
    version: 1,
    updatedAt: iso(start),
    serverNow: start,
    // A save with nothing in it (never "no save", which is a brand-new player in the tutorial): the start kit, as every Guide demo has.
    entries: { playerState: '{}' },
    player: { ...me },
    writer: 'guidepretend0001',
  };
  w.groddlePretend = { shut: true, unanswered: said, states: Object.keys(world.states), isFile, hear, get trade() { return trade; } };
})(typeof window !== 'undefined' ? window : globalThis);
