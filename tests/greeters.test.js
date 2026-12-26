/**
 * Greeters (Austin 2026-11-28, report #773): "The Greeter Twig says it calls a greeter but has only
 * Take out / Drop." The twig's check availability and remove (items/greeter_twig.js), the Greeter
 * Badge (items/bag_greeter_badge.js), the calls to greeters and their ratings (locations/location.js
 * summonGreeters 3937-4003, 586-631; players/inc_prompts.js 150-185), opting in (ours), the Greeters
 * channel and the free summons between greeters (main.js 3661, 3876-3883). The game side
 * (js/greeters.js, features/greeters-feature.js); the site and the server have their own tests.
 *
 * Run: node --test tests/greeters.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LINES } from '../public/js/newxp.js?v=9a7156c8';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { FEATURES } from '../public/js/features/index.js?v=090d75ec';
import { greetersFeature, topUp } from '../public/js/features/greeters-feature.js?v=62d6ef98';
import {
  BADGE,
  GREETER_TEXT,
  TOP_UP_MUSIC_BLOCKS,
  TWIG,
  WELCOME_NOTE,
  badgeVerbs,
  normalizeGreeterState,
  sectionText,
  stateChange,
  topUpPlan,
  twigVerbs,
} from '../public/js/greeters.js?v=4e79254e';
import { BAG_DEFS, bagAccepts } from '../public/js/pack-slots.js?v=6fbee0de';
import { CHANNELS, mayOpen, normalizeGroups } from '../public/js/groups.js?v=34e3e76a';
import { greeterSummonVerb } from '../public/js/summon-mp.js?v=7f607935';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';

function fakeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 7 },
    sent,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type)?.delete(fn);
    },
    send(t, payload = {}) {
      if (this.state !== 'online') return false;
      sent.push({ t, ...payload });
      return true;
    },
    emit(type, msg) {
      for (const fn of listeners.get(type) || []) fn(msg);
    },
    frame(msg) {
      this.emit(`msg:${msg.t}`, msg);
    },
  };
}

function fakeEngine(inv = {}, hooks = {}) {
  const calls = { prompts: [], removed: [], toasts: [], activity: [], dialogs: [], saves: 0, data: {}, queries: [] };
  let uid = 0;
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv,
    calls,
    streetTsid: 'GA5101HF7F429V5',
    player: { x: 300, y: -90 },
    prompt(opts) {
      calls.prompts.push(opts);
      uid += 1;
      return opts.modal ? '' : `p${uid}`;
    },
    removePrompt(id) { calls.removed.push(id); },
    toast(text) { calls.toasts.push(text); },
    pushActivity(text) { calls.activity.push(text); },
    scriptedDialogue(opts) { calls.dialogs.push(opts); },
    setData(k, v) { calls.data[k] = v; },
    save() { calls.saves += 1; },
    refreshPack() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    query(name, ...args) {
      calls.queries.push([name, ...args]);
      if (typeof hooks[name] === 'function') return hooks[name](...args);
      return hooks[name] ?? null;
    },
  };
  return engine;
}

function fakeSite(state = {}) {
  const calls = [];
  const base = { opted: false, graduated: false, trainee: false, great: 0, meh: 0, eligible: true, why: '', text: '', level: 12, need: 10, barredUntil: 0 };
  let now = { ...base, ...state };
  return {
    calls,
    set(next) { now = { ...base, ...next }; },
    async greeterState() { calls.push(['state']); return { ...now }; },
    async optInGreeter() { calls.push(['in']); now = { ...now, opted: true, trainee: !now.graduated }; return { ...now, text: 'You are a greeter in training.' }; },
    async optOutGreeter() { calls.push(['out']); now = { ...now, opted: false, trainee: false }; return { ...now, text: 'Bye' }; },
    async greet(token, rating = null) { calls.push(['greet', token, rating]); return { status: rating ? 'rated' : 'recorded', graduated: false, removed: false }; },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => greetersFeature._reset());
afterEach(() => greetersFeature._reset());

describe('#773: the Greeter Twig calls a greeter', () => {
  it('its pack menu has check availability and remove, as greeter_twig.js 29-57 and 125-176', () => {
    const host = createFeatureHost(FEATURES);
    const engine = fakeEngine({ [TWIG]: 1 });
    const verbs = host.packVerbs(TWIG, engine);
    const labels = verbs.map((v) => v.label);
    assert.ok(labels.includes('check availability'), `the twig offers check availability (had ${labels.join(', ') || 'none'})`);
    assert.ok(labels.includes('remove'));
    const check = verbs.find((v) => v.label === 'check availability');
    assert.equal(check.tooltip, 'Is a Greeter available?');
    // Solo (no realtime session): greyed with why.
    assert.equal(check.enabled, false);
    assert.equal(check.reason, GREETER_TEXT.online);
  });

  it('the tutorial line still says the twig summons a player (inc_newxp.js 96), now true', () => {
    assert.equal(LINES.greeterTwig, 'It’s a Greeter Twig! You can use it to summon another player to come and say hi.');
  });

  it('online: check availability asks the server; nobody free is the occupied prompt', () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    const client = fakeClient();
    const s = greetersFeature._session(engine, client, { account: fakeSite() });
    const v = twigVerbs({ count: 1, online: true });
    assert.equal(v.find((x) => x.id === 'greeter_twig_check').enabled, true);
    assert.equal(greetersFeature.runPackVerb(TWIG, 'greeter_twig_check', engine), true);
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_check' });
    assert.ok(engine.calls.activity.includes("Ok, we're looking to see if anyone is available..."));
    client.frame({ t: 'greeter_available', free: 0, here: false });
    const p = engine.calls.prompts.at(-1);
    assert.equal(p.modal, true);
    assert.equal(p.title, 'Check Availability');
    assert.equal(p.text, 'Oops! Really sorry about this but it looks like all the Greeters are occupied right now. Please feel free to try again later.');
    assert.equal(s.asking, '');
  });

  it('a greeter here greys it with "There is already a Greeter here."', () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite() });
    client.frame({ t: 'greeter_available', free: 3, here: true });
    const v = greetersFeature.packVerbs(TWIG, engine).find((x) => x.id === 'greeter_twig_check');
    assert.equal(v.enabled, false);
    assert.equal(v.reason, 'There is already a Greeter here.');
  });

  it('Yes summons one and uses the twig up; Nevermind keeps it; nobody coming gives it back (ours)', () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite() });
    client.frame({ t: 'greeter_available', free: 2, here: false });
    const offer = engine.calls.prompts.at(-1);
    assert.equal(offer.text, 'A Greeter is a real life human who can come and introduce you to the game. Would you like to summon one?');
    assert.deepEqual(offer.choices.map((c) => c.label), ['Yes', 'Nevermind']);
    offer.onChoice('cancel');
    assert.equal(engine.calls.prompts.at(-1).text, 'Very well. If you change your mind, please use me again.');
    assert.equal(engine.calls.prompts.at(-1).choices[0].label, 'Will do!');
    assert.equal(engine.inv[TWIG], 1);
    offer.onChoice('ok');
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_summon' });
    assert.ok(!(engine.inv[TWIG] > 0), 'the twig is used up (modal_callback 201)');
    assert.equal(engine.calls.prompts.at(-1).text, 'Fantastic! I have summoned a Greeter for you, who should be along shortly.');
    assert.equal(engine.calls.prompts.at(-1).choices[0].label, 'Thanks!');
    client.frame({ t: 'greeter_none', text: 'Oops! Really sorry about this but it looks like all the greeters are occupied right now.' });
    const d = engine.calls.dialogs.at(-1);
    assert.equal(d.title, 'Our Apologies');
    assert.equal(d.beats[0].response, 'Ok, thanks');
    assert.equal(engine.inv[TWIG], 1, 'ours: the twig comes back when nobody came');
  });

  it('a greeter coming and arriving: the new player hears it, the greet goes on the site\'s record, the twig stays used', async () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    const client = fakeClient();
    const site = fakeSite();
    greetersFeature._session(engine, client, { account: site });
    client.frame({ t: 'greeter_available', free: 1 });
    engine.calls.prompts.at(-1).onChoice('ok');
    client.frame({ t: 'greeter_coming', greeter: { id: 9, name: 'Bo' } });
    client.frame({ t: 'greeter_arrived', greeter: { id: 9, name: 'Bo' }, token: 'tok-newbie' });
    const d = engine.calls.dialogs.at(-1);
    assert.equal(d.title, 'Your greeter has arrived!');
    assert.equal(d.beats[0].text, "A greeter has arrived to welcome you, and lend a hand if you need it. Here's what your greeter looks like.");
    await tick();
    assert.deepEqual(site.calls.find((c) => c[0] === 'greet'), ['greet', 'tok-newbie', null]);
    client.frame({ t: 'greeter_none' });
    assert.ok(!(engine.inv[TWIG] > 0), 'no twig back once one came');
  });

  it('remove asks first (Please Confirm!), then the twig is gone', () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    assert.equal(greetersFeature.runPackVerb(TWIG, 'greeter_twig_remove', engine), true);
    const p = engine.calls.prompts.at(-1);
    assert.equal(p.title, 'Please Confirm!');
    assert.equal(p.text, "Are you sure you want to remove the Greeter Twig? You won't be able to get it back...");
    assert.deepEqual(p.choices.map((c) => c.label), ["Yes, I'm sure", "No, I'd like to keep it"]);
    p.onChoice('no-remove');
    assert.equal(engine.inv[TWIG], 1);
    p.onChoice('remove');
    assert.ok(!(engine.inv[TWIG] > 0));
  });

  it('the twig can\'t be dropped (soulbound: takeable.js:120); the badge has no Drop row', () => {
    const host = createFeatureHost(FEATURES);
    assert.equal(host.query('packDropBlockReason', TWIG, fakeEngine()), "This item is locked to you and can't be dropped.");
    assert.equal(host.query('packDropBlockReason', BADGE, fakeEngine()), "This item is locked to you and can't be dropped.");
    assert.equal(host.query('packOwnDrop', BADGE, fakeEngine()), true);
    assert.equal(host.query('packOwnDrop', TWIG, fakeEngine()), null, 'the twig keeps its (greyed) Drop row');
  });
});

describe('the Greeter Badge (bag_greeter_badge.js)', () => {
  it('is a 16-slot bag that takes anything but bags and elements, with Tiny Speck\'s description', () => {
    assert.equal(BAG_DEFS[BADGE].capacity, 16);
    assert.equal(bagAccepts(BAG_DEFS[BADGE], 'spinach'), true);
    assert.equal(bagAccepts(BAG_DEFS[BADGE], 'bag_generic'), false);
    assert.equal(bagAccepts(BAG_DEFS[BADGE], 'element_red'), false);
    assert.match(ITEM_CATALOG[BADGE].desc, /^Your genuine fondness of Glitchkind/);
    assert.ok(ITEM_CATALOG[BADGE].tags.includes('no_trade'));
  });

  it('muted by default; unmute is "You can\'t do that yet." only before the site says greeter; teleport out and backup only when they apply', () => {
    const none = badgeVerbs({ gr: '', online: true });
    assert.deepEqual(none.map((v) => v.label), ['top up', 'unmute']);
    assert.equal(none[1].enabled, false);
    assert.equal(none[1].reason, "You can't do that yet.");
    const full = badgeVerbs({ gr: 'f', online: true, muted: false, greeting: true, back: { street: 'G1' } });
    assert.deepEqual(full.map((v) => v.label), ['top up', 'mute', 'teleport out', 'request backup']);
    assert.deepEqual(full.map((v) => v.tooltip), ['Replenish your greeting items', 'Shut up, shut up, SHUT UP!', 'Return to where you were', 'Ask other greeters to help you here']);
    assert.equal(badgeVerbs({ gr: 'f', online: true }).find((v) => v.label === 'unmute').enabled, true);
  });

  it('#868 (Austin 2026-12-01: trainees get called too): a trainee unmutes the badge, and it stays unmuted through a reload, a reconnect and graduating', async () => {
    const verbs = badgeVerbs({ gr: 't', online: true });
    assert.deepEqual(verbs.map((v) => v.label), ['top up', 'unmute']);
    assert.equal(verbs[1].enabled, true, 'a trainee may unmute');
    assert.equal(verbs[1].reason, '');
    assert.equal(sectionText({ opted: true, graduated: false, great: 1 }), "You're a greeter in training (1 of 3 Great! ratings). Unmute your Greeter Badge to be called when a new player needs you.");

    const engine = fakeEngine({ [BADGE]: 1 });
    const client = fakeClient();
    const site = fakeSite({ opted: true, graduated: false, trainee: true });
    const s = greetersFeature._session(engine, client, { account: site });
    await s.load();
    client.frame({ t: 'greeter_state', gr: 't', muted: true, greeting: false });
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_unmute', engine);
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_mute', muted: false });
    assert.equal(greetersFeature._slice().muted, false);
    assert.ok(!engine.calls.toasts.includes("You can't do that yet."));
    client.frame({ t: 'greeter_state', gr: 't', muted: false, greeting: false });
    await s.load();
    assert.equal(greetersFeature._slice().muted, false, 'the site\'s trainee state does not mute her again');

    // Reconnect: the server starts muted, and is told the saved unmute again.
    client.state = 'offline';
    client.emit('state', { state: 'offline' });
    client.state = 'online';
    client.emit('state', { state: 'online' });
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_mute', muted: false });
    const n = client.sent.length;
    client.frame({ t: 'greeter_state', gr: 't', muted: true, greeting: false });
    assert.deepEqual(client.sent.slice(n), [{ t: 'greeter_mute', muted: false }]);

    // Graduating keeps the setting; being removed mutes it.
    site.set({ opted: true, graduated: true, great: 3 });
    await s.load();
    assert.equal(greetersFeature._slice().muted, false);
    site.set({ opted: false, graduated: true, why: 'barred', eligible: false });
    await s.load();
    assert.equal(greetersFeature._slice().muted, true);
  });

  it('unmute and mute tell the server; the server can refuse', () => {
    const engine = fakeEngine({ [BADGE]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite({ opted: true, graduated: true }) });
    client.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_unmute', engine);
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_mute', muted: false });
    assert.equal(greetersFeature._slice().muted, false);
    assert.ok(engine.calls.activity.includes('You unmuted a Greeter Badge.'));
    client.frame({ t: 'greeter_refused', text: "You can't do that yet." });
    assert.equal(greetersFeature._slice().muted, true);
  });

  it('an unmuted badge stays unmuted after a reload or a reconnect: the save is the mute, not the server\'s default', async () => {
    // Unmute, as a graduate.
    const engine = fakeEngine({ [BADGE]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite({ opted: true, graduated: true }) });
    client.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_unmute', engine);
    client.frame({ t: 'greeter_state', gr: 'f', muted: false, greeting: false });
    const saved = greetersFeature.save();
    assert.equal(saved.muted, false);

    // Reload: the save comes back, a new socket opens. The server has forgotten this socket's unmute and,
    // before the groups list reaches it, does not know the player is a greeter; its first word is muted.
    greetersFeature._reset();
    greetersFeature.restore(saved);
    const engine2 = fakeEngine({ [BADGE]: 1 });
    const client2 = fakeClient();
    const s2 = greetersFeature._session(engine2, client2, { account: fakeSite({ opted: true, graduated: true }) });
    await s2.load();
    client2.emit('state', { state: 'online' });
    assert.deepEqual(client2.sent.filter((m) => m.t === 'greeter_mute'), [{ t: 'greeter_mute', muted: false }]);
    client2.frame({ t: 'greeter_state', gr: '', muted: true, greeting: false });
    client2.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    assert.equal(greetersFeature._slice().muted, false, 'the server\'s default mute is not the badge\'s setting');
    assert.equal(greetersFeature.save().muted, false);
    assert.match(engine2.calls.data.greeterState, /^f:on:/);
    // The server is told the saved setting again once it knows the player is a full greeter.
    assert.deepEqual(client2.sent.filter((m) => m.t === 'greeter_mute').at(-1), { t: 'greeter_mute', muted: false });
    client2.frame({ t: 'greeter_state', gr: 'f', muted: false, greeting: false });
    const told = client2.sent.filter((m) => m.t === 'greeter_mute').length;

    // Reconnect on the same page: the server starts the new socket muted again.
    client2.state = 'offline';
    client2.emit('state', { state: 'offline' });
    client2.state = 'online';
    client2.emit('state', { state: 'online' });
    client2.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    assert.equal(greetersFeature._slice().muted, false);
    assert.equal(greetersFeature.save().muted, false);
    assert.ok(client2.sent.filter((m) => m.t === 'greeter_mute').length > told, 'the reconnect tells the server again');
    assert.deepEqual(client2.sent.filter((m) => m.t === 'greeter_mute').at(-1), { t: 'greeter_mute', muted: false });

    // A muted save stays muted the same way, and a server that agrees is not asked again.
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_mute', engine2);
    client2.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    const n = client2.sent.length;
    client2.frame({ t: 'greeter_state', gr: 'f', muted: true, greeting: false });
    assert.equal(client2.sent.length, n);
    assert.equal(greetersFeature.save().muted, true);
  });

  it('top up makes up each stack (98-168) and leaves the welcome note, once a real day (ours)', () => {
    assert.deepEqual(topUpPlan({ spinach: 2, bean_apple: 3, musicblock_d_red_02: 1, awesome_stew: 2 }, { pick: (l) => l[0] }), [
      { cls: 'spinach', n: 3 },
      { cls: 'fruity_juice', n: 5 },
      { cls: 'bean_fruit', n: 2 },
      { cls: 'butterfly_lotion', n: 1 },
      { cls: 'gameshow_ticket', n: 1 },
      { cls: 'cosmapolitan', n: 2 },
    ]);
    assert.equal(TOP_UP_MUSIC_BLOCKS.length, 20);
    const filled = [];
    const inv = { [BADGE]: 1, spinach: 9 };
    const engine = fakeEngine(inv, {
      packBagCounts: () => ({ key: 'b1', counts: {} }),
      // #868: made inside the badge (bags-feature packFillBag), never moved there from the pack.
      packFillBag: (key, rows) => {
        filled.push({ key, rows });
        for (const r of rows) if (r.add !== false) inv[r.cls] = (inv[r.cls] || 0) + r.count;
        return { ok: true };
      },
      packMove: () => assert.fail('top up moves no stack'),
    });
    const at = new Date(2026, 10, 28, 12).getTime();
    const out = topUp(engine, { pick: () => 'musicblock_d_blue_03', now: at });
    assert.equal(out.ok, true);
    assert.equal(engine.inv.spinach, 14, 'the badge held none: five more');
    assert.equal(engine.inv.fruity_juice, 5);
    assert.equal(engine.inv.bean_fruit, 5);
    assert.equal(engine.inv.musicblock_d_blue_03, 1);
    assert.equal(engine.inv.awesome_stew, 2);
    assert.equal(engine.inv.note, 1, 'the note');
    assert.equal(filled.length, 1, 'into the badge');
    assert.equal(filled[0].key, 'b1');
    assert.deepEqual(filled[0].rows.map((r) => r.cls), ['spinach', 'fruity_juice', 'bean_fruit', 'musicblock_d_blue_03', 'butterfly_lotion', 'gameshow_ticket', 'awesome_stew', 'cosmapolitan', 'note']);
    assert.equal(filled[0].rows.at(-1).add, false, 'the note is the carried note the feature gives');
    assert.equal(WELCOME_NOTE.title, 'Welcome to Glitch!');
    assert.match(WELCOME_NOTE.text, /^Hi!\n\nIt seems you had to step away/);
    // #1655: no face to click in either interface; the Menu's Look is where you change your appearance.
    assert.doesNotMatch(WELCOME_NOTE.text, /Glitchy face/);
    assert.match(WELCOME_NOTE.text, /open the Menu to get lots of helpful links, including Look \(where you can change your appearance\)/);
    assert.deepEqual(topUp(engine, { now: at + 3600e3 }), { ok: false, why: 'today' });
    assert.equal(topUp(engine, { pick: () => 'musicblock_d_blue_03', now: at + 86400e3 }).ok, true, 'again the next day');
  });
});

describe('calls to a greeter', () => {
  it('"<name> is ready to be greeted in <street>. Can you help?" I am eager! / I am busy!, 11 s; eager answers yes', () => {
    const engine = fakeEngine({ [BADGE]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite({ opted: true, graduated: true }) });
    client.frame({ t: 'greeter_asked', uid: 'g-5-1', newbie: { id: 5, name: 'Ada' }, street: 'GA5101HF7F429V5', timeout: 11 });
    const p = engine.calls.prompts.at(-1);
    assert.match(p.text, /^Ada is ready to be greeted in .+\. Can you help\?$/);
    assert.deepEqual(p.choices.map((c) => c.label), ['I am eager!', 'I am busy!']);
    assert.equal(p.timeout, 11);
    assert.equal(p.iconButtons, true);
    assert.equal(p.sound, 'GREETING_NEEDED');
    p.onChoice('yes');
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_answer', uid: 'g-5-1', accept: true });
  });

  it('a backup call; a dead greeter answers busy unseen; a call taken elsewhere goes away', () => {
    const engine = fakeEngine({ [BADGE]: 1 }, { isDead: false });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite() });
    client.frame({ t: 'greeter_asked', uid: 'b-8-1', backup: { id: 8, name: 'Cy' }, street: 'GA5101HF7F429V5', timeout: 30 });
    assert.match(engine.calls.prompts.at(-1).text, /^Cy needs greeter backup in .+\. Can you help\?$/);
    client.frame({ t: 'greeter_ask_gone', uid: 'b-8-1' });
    assert.ok(engine.calls.removed.length === 1);
    const dead = fakeEngine({}, { isDead: true });
    const c2 = fakeClient();
    greetersFeature._session(dead, c2, { account: fakeSite() });
    c2.frame({ t: 'greeter_asked', uid: 'g-5-2', newbie: { id: 5, name: 'Ada' }, street: 'G1', timeout: 11 });
    assert.equal(dead.calls.prompts.length, 0);
    assert.deepEqual(c2.sent.at(-1), { t: 'greeter_answer', uid: 'g-5-2', accept: false, why: 'busy' });
  });

  it('the winner is moved beside the new player and teleport out goes back; a late one hears why', () => {
    const arrived = [];
    const engine = fakeEngine({ [BADGE]: 1 }, { teleportSummon: (action, opts) => { arrived.push([action, opts]); return true; } });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite({ opted: true, graduated: true }) });
    client.frame({ t: 'greeter_go', uid: 'g-5-1', newbie: { id: 5, name: 'Ada' }, street: 'GIF1TSJ7EPB1P3T', x: 850, y: -120 });
    assert.equal(arrived[0][0], 'arrive');
    assert.equal(arrived[0][1].street, 'GIF1TSJ7EPB1P3T');
    assert.equal(arrived[0][1].x, 850);
    assert.deepEqual(greetersFeature._slice().back, { street: 'GA5101HF7F429V5', x: 300, y: -90 });
    assert.ok(greetersFeature.packVerbs(BADGE, engine).some((v) => v.label === 'teleport out'));
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_teleport_out', engine);
    assert.equal(arrived[1][1].street, 'GA5101HF7F429V5');
    assert.equal(greetersFeature._slice().back, null);
    client.frame({ t: 'greeter_late', text: 'Oops, someone else beat you to it.' });
    assert.ok(engine.calls.toasts.includes('Oops, someone else beat you to it.'));
  });

  it('request backup in a greeting location', () => {
    const engine = fakeEngine({ [BADGE]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite({ opted: true, graduated: true }) });
    assert.ok(!greetersFeature.packVerbs(BADGE, engine).some((v) => v.label === 'request backup'));
    client.frame({ t: 'greeter_state', gr: 't', muted: true, greeting: true });
    assert.ok(greetersFeature.packVerbs(BADGE, engine).some((v) => v.label === 'request backup'));
    greetersFeature.runPackVerb(BADGE, 'greeter_badge_backup', engine);
    assert.deepEqual(client.sent.at(-1), { t: 'greeter_backup' });
  });
});

describe('ratings', () => {
  it('the mentor\'s "How did <name> do on this greet with you?" and the new player\'s "Did <name> help?" go to the site', async () => {
    const engine = fakeEngine();
    const client = fakeClient();
    const site = fakeSite();
    greetersFeature._session(engine, client, { account: site });
    client.frame({ t: 'greeter_rate', kind: 'mentor', who: { id: 9, name: 'Bo' }, token: 'tm' });
    const p = engine.calls.prompts.at(-1);
    assert.equal(p.text, 'How did Bo do on this greet with you?');
    assert.deepEqual(p.choices.map((c) => c.label), ['Great!', 'Meh.']);
    p.onChoice('great');
    client.frame({ t: 'greeter_rate', kind: 'newbie', who: { id: 9, name: 'Bo' }, token: 'tn' });
    assert.equal(engine.calls.prompts.at(-1).text, 'Did Bo help?');
    engine.calls.prompts.at(-1).onChoice('meh');
    await tick();
    assert.deepEqual(site.calls.filter((c) => c[0] === 'greet'), [['greet', 'tm', 'great'], ['greet', 'tn', 'meh']]);
  });
});

describe('opting in and out (ours), and the site\'s changes', () => {
  it('opting in gives the badge, asks for a new groups list and opens the Greeters chat; opting out takes it', async () => {
    const refreshed = [];
    const opened = [];
    const engine = fakeEngine({}, { groupsRefresh: () => { refreshed.push(1); return Promise.resolve(); }, groupsOpenChat: (ch) => { opened.push(ch); return true; } });
    const client = fakeClient();
    const s = greetersFeature._session(engine, client, { account: fakeSite({ eligible: true }) });
    await s.load();
    assert.ok(!(engine.inv[BADGE] > 0));
    await s.optIn();
    assert.equal(engine.inv[BADGE], 1);
    assert.equal(refreshed.length, 1);
    assert.deepEqual(opened, ['greeters']);
    assert.equal(s.state.trainee, true);
    await s.optOut();
    assert.ok(!(engine.inv[BADGE] > 0));
  });

  it('the badge follows the site on load; greeter_changed to graduated says so and tells the greeters chat; removed takes the badge', async () => {
    const said = [];
    const engine = fakeEngine({}, { groupsRefresh: () => Promise.resolve(), chatSayIn: (ch, text) => { said.push([ch, text]); return true; } });
    const client = fakeClient();
    const site = fakeSite({ opted: true, graduated: false, trainee: true });
    const s = greetersFeature._session(engine, client, { account: site });
    await s.load();
    assert.equal(engine.inv[BADGE], 1);
    site.set({ opted: true, graduated: true, great: 3 });
    client.frame({ t: 'greeter_changed', gr: 'f' });
    await s.load();
    await tick();
    const did = engine.calls.prompts.find((p) => p.text === "You did it! You're a full greeter now, called first when a new player needs one. Thank you for all you do!");
    assert.ok(did);
    assert.ok(!did.modal, 'prompts_add_simple: a plain prompt, not a modal with a Quest heading');
    assert.deepEqual(said, [['greeters', 'I just graduated from the greeter training program!']]);
    site.set({ opted: false, graduated: true, why: 'barred', eligible: false });
    client.frame({ t: 'greeter_changed', gr: '' });
    await s.load();
    assert.ok(!(engine.inv[BADGE] > 0));
    assert.ok(engine.calls.toasts.includes(GREETER_TEXT.removedLine));
  });

  it('the site\'s state is checked; changes are named', () => {
    assert.equal(normalizeGreeterState(null), null);
    const st = normalizeGreeterState({ opted: true, graduated: false, great: '2', why: 'nonsense' });
    assert.equal(st.trainee, true);
    assert.equal(st.great, 2);
    assert.equal(st.why, '');
    assert.equal(stateChange({ opted: true, trainee: true }, { opted: true, graduated: true }), 'graduated');
    assert.equal(stateChange({ opted: true }, { opted: false }), 'removed');
  });
});

describe('the Greeters channel and the free summons between greeters', () => {
  it('Greeters is a channel the site opens to greeters only', () => {
    assert.ok(CHANNELS.some((c) => c.id === 'greeters' && c.label === 'Greeters'));
    const off = normalizeGroups({ channels: {} });
    assert.equal(off.channels.greeters, false);
    assert.equal(mayOpen('greeters', off), false);
    assert.equal(mayOpen('greeters', normalizeGroups({ channels: { greeters: true } })), true);
  });

  it('Summon <name> on another online greeter in a greeting location, free (main.js 3676-3684)', () => {
    const engine = fakeEngine();
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite() });
    assert.equal(greetersFeature.greeterSummon(9, engine), null);
    client.frame({ t: 'greeter_state', gr: 'f', muted: false, greeting: true });
    client.frame({ t: 'greeter_roster', ids: [7, 9] });
    assert.deepEqual(greetersFeature.greeterSummon(9, engine), { ok: true, free: true });
    assert.equal(greetersFeature.greeterSummon(7, engine), null, 'not yourself');
    assert.deepEqual(greeterSummonVerb({ targetId: 9, name: 'Bo' }), { id: 'mp_summon', label: 'Summon Bo', tooltip: 'Summon this player to your location.', enabled: true, reason: '', durationMs: 0, sort: 950 });
  });

  it('no em dash in any line players read', () => {
    for (const v of Object.values(GREETER_TEXT)) {
      const t = typeof v === 'function' ? v('X', 'Y') : v;
      assert.ok(!t.includes('—'), t);
    }
  });
});
