/**
 * #1508 (12-19 message): an invite card for an event that has already ended still offered
 * "Join now", and joining it left the player in a dead Party Hall (title, 0:00, "1 here").
 *   A. The card checks the phase and the end time: an over or expired event says it has
 *      ended, with no Join now (site view times are 'Y-m-d H:i:s' UTC strings, server
 *      times are ms).
 *   B. If the server still refuses event_enter, the page drops the event and goes back
 *      where the player came from, whether the refusal lands before or after the page
 *      reaches the room.
 *   C. The site reads a running row past its end (or a gathering row past its fill
 *      window) as finished, without writing: list, slot count, mine and create.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { hostEventFeature } from '../public/js/features/host-event-feature.js?v=0b34dd5d';
import { EVENT_HALL_TSID } from '../public/js/host-event.js?v=00122777';
import { FakeEl, page } from './social-fake-dom.js';
import { PHP, phpSkip } from './php.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
const HOME_TSID = 'GLI2V0UN7RD1T2J';

function makeDom() {
  const t = page();
  t.doc.head.appendChild = (c) => { t.doc.head.append(c); return c; };
  t.doc.body.appendChild = (c) => { t.doc.body.append(c); return c; };
  t.doc.documentElement = new FakeEl('html');
  t.doc.baseURI = 'https://groddleafternoon.com/play/online/';
  const ls = new Map();
  const win = {
    innerWidth: 1486, innerHeight: 854,
    CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } preventDefault() {} },
    addEventListener(type, fn) { (ls.get(type) || ls.set(type, []).get(type)).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) { for (const fn of ls.get(ev.type) || []) fn(ev); return true; },
  };
  return { t, win };
}

function makeRt() {
  const listeners = new Map();
  return {
    state: 'online', me: { id: 10, name: 'Guest' }, sent: [],
    on(ev, fn) { (listeners.get(ev) || listeners.set(ev, []).get(ev)).push(fn); return () => {}; },
    emit(ev, msg) { for (const fn of listeners.get(ev) || []) fn(msg); },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
  };
}

const sqlUtc = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

// What the site's GET events/code/<code> returns (HostEvents.php view()).
const siteView = (phase, endsAt, extra = {}) => ({
  id: 42, code: 'AB12CD34', hostId: 99, hostName: 'Host', title: 'thursday night disco', message: 'experimental',
  style: 'disco', venue: 'party_hall', phase, minGuests: 3, capacity: 20, lengthSeconds: 1800, endsAt, ...extra,
});
const ENDED_20H_AGO = Date.now() - 20 * 3600_000;
const IN_20_MIN = Date.now() + 20 * 60_000;

function buttons(t) {
  const out = [];
  const walk = (n) => { if (!n) return; if (n.tagName === 'BUTTON') out.push(n.textContent); for (const c of n.children || []) walk(c); };
  walk(t.doc.body);
  return out;
}
function findButton(t, text) {
  const find = (n) => { if (!n) return null; if (n.tagName === 'BUTTON' && n.textContent === text) return n; for (const c of n.children || []) { const f = find(c); if (f) return f; } return null; };
  return find(t.doc.body);
}

function mpEngine(event, extra = {}) {
  const rt = makeRt();
  const entered = [];
  const toasts = [];
  const engine = {
    mode: 'multiplayer', started: true, player: { id: 10, x: 100, y: -50 }, realtime: rt, streetTsid: HOME_TSID,
    account: { hostEventByCode: async () => ({ event }) },
    toast: (m) => toasts.push(m),
    async enter(tsid) { entered.push(tsid); engine.streetTsid = tsid; return true; },
    ...extra,
  };
  return { rt, entered, toasts, engine };
}

describe('#1508: invite card for an ended event', () => {
  const saved = {};
  let env;
  beforeEach(() => {
    for (const k of ['document', 'window', 'location', 'history', 'CustomEvent']) saved[k] = globalThis[k];
    env = makeDom();
    globalThis.document = env.t.doc;
    globalThis.window = env.win;
    globalThis.CustomEvent = env.win.CustomEvent;
    hostEventFeature._reset();
  });
  afterEach(() => {
    hostEventFeature._reset();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  });

  const linkCases = [
    ['over', ENDED_20H_AGO],
    ['running', ENDED_20H_AGO],
    ['running', sqlUtc(ENDED_20H_AGO)], // the site's own column format
    ['unfilled', 0],
  ];
  for (const [phase, endsAt] of linkCases) {
    it(`A: a #event= link to a "${phase}" event (endsAt ${typeof endsAt}) offers no Join now`, async () => {
      globalThis.location = { pathname: '/play/online/', search: '', hash: '#event=ab12cd34', origin: 'https://groddleafternoon.com', hostname: 'groddleafternoon.com' };
      globalThis.history = { replaceState() { globalThis.location.hash = ''; } };
      const engine = { mode: 'multiplayer', started: true, player: { id: 10 }, account: { hostEventByCode: async () => ({ event: siteView(phase, endsAt) }) }, toast() {} };
      await hostEventFeature._checkHashLink(engine);
      await flush();
      const b = buttons(env.t);
      assert.ok(env.t.doc.body.querySelector('[data-hev-modal]'), 'the card opened');
      assert.ok(!b.includes('Join now'), `card for an ended event still offers: ${JSON.stringify(b)}`);
      assert.ok(!b.includes('Count me in'));
      assert.ok(b.includes('OK'));
    });
  }

  it('A: a gathering card past its fill window, or flagged expired by the site, offers no Join now', async () => {
    const { engine } = mpEngine(null);
    hostEventFeature.openHostEventCard(engine, siteView('gathering', null, { fillUntil: Date.now() - 60_000, need: 3, have: 1 }));
    assert.ok(!buttons(env.t).includes('Join now'));
    hostEventFeature.openHostEventCard(engine, siteView('gathering', null, { expired: true }));
    assert.ok(!buttons(env.t).includes('Join now'));
  });

  it('A: a live running card (ms or site string) still offers Join now', async () => {
    const { engine } = mpEngine(null);
    hostEventFeature.openHostEventCard(engine, siteView('running', IN_20_MIN));
    assert.ok(buttons(env.t).includes('Join now'));
    hostEventFeature.openHostEventCard(engine, siteView('running', sqlUtc(IN_20_MIN)));
    const b = buttons(env.t);
    assert.ok(b.includes('Join now'), JSON.stringify(b));
    assert.ok(!JSON.stringify(env.t.doc.body.textContent || '').includes('NaN'));
  });

  it('A: a card left open past the end does not move the page on Join now', async () => {
    const { engine, entered, toasts } = mpEngine(siteView('running', Date.now() - 1000, { decor: [] }));
    const card = siteView('running', Date.now() + 5, { decor: [] });
    hostEventFeature.openHostEventCard(engine, card);
    await new Promise((r) => setTimeout(r, 20));
    findButton(env.t, 'Join now').dispatch('click');
    await flush();
    assert.deepEqual(entered, []);
    assert.ok(toasts.includes('This event has already ended.'));
  });

  it('B: after Join now on an event the server lost, the refusal ("over") takes the player back out', async () => {
    const live = { ...siteView('running', IN_20_MIN), decor: [] };
    const { rt, entered, toasts, engine } = mpEngine(live);
    hostEventFeature.onTick(16, Date.now(), engine); // wires msg:event_refused
    hostEventFeature.openHostEventCard(engine, live);
    await flush();
    const join = findButton(env.t, 'Join now');
    assert.ok(join, 'Join now shown for a card that still looks live');
    join.dispatch('click');
    await flush();
    assert.equal(entered[0], EVENT_HALL_TSID);
    assert.equal(rt.sent.find(([k]) => k === 'event_enter')?.[0], 'event_enter');
    // The realtime server has no such room (events.go handleEnter).
    rt.emit('msg:event_refused', { why: 'over', text: 'This event has already ended.' });
    await flush();
    assert.ok(toasts.includes('This event has already ended.'));
    assert.equal(hostEventFeature.activeHostEvent(), null, 'page still holds the dead event');
    assert.equal(entered.at(-1), HOME_TSID, 'back where the player came from');
    assert.equal(engine.streetTsid, HOME_TSID);
  });

  it('B: a refusal that lands before the page reaches the room still takes the player back out', async () => {
    const live = { ...siteView('running', IN_20_MIN), decor: [] };
    let arrive;
    const { rt, entered, engine } = mpEngine(live);
    engine.enter = (tsid) => {
      entered.push(tsid);
      if (tsid !== EVENT_HALL_TSID) { engine.streetTsid = tsid; return Promise.resolve(true); }
      return new Promise((r) => { arrive = () => { engine.streetTsid = tsid; r(true); }; });
    };
    hostEventFeature.onTick(16, Date.now(), engine);
    hostEventFeature.openHostEventCard(engine, live);
    findButton(env.t, 'Join now').dispatch('click');
    await flush();
    assert.deepEqual(entered, [EVENT_HALL_TSID]);
    rt.emit('msg:event_refused', { why: 'over', text: 'This event has already ended.' });
    assert.equal(hostEventFeature.activeHostEvent(), null);
    arrive();
    await flush();
    assert.equal(entered.at(-1), HOME_TSID);
    assert.equal(engine.streetTsid, HOME_TSID);
  });

  it('B: a refusal after the server let the player in (event_state) does not move them', async () => {
    const live = { ...siteView('running', IN_20_MIN), decor: [] };
    const { rt, entered, engine } = mpEngine(live);
    hostEventFeature.onTick(16, Date.now(), engine);
    hostEventFeature.openHostEventCard(engine, live);
    findButton(env.t, 'Join now').dispatch('click');
    await flush();
    rt.emit('msg:event_state', { event: live });
    rt.emit('msg:event_refused', { why: 'currants', text: "You don't have enough currants to do that." });
    await flush();
    assert.deepEqual(entered, [EVENT_HALL_TSID]);
    assert.equal(hostEventFeature.activeHostEvent()?.id, 42);
  });
});

describe('#1508: the site reads stale event rows as finished', () => {
  const skip = skipWithoutSite || phpSkip();
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(`${SITE_DIR}/src/HostEvents.php`)}; use Groddle\\Minn\\HostEvents; ${body}`]).toString());

  it('C: expired() and effectiveStatus() by status and time', { skip }, () => {
    const now = Math.floor(Date.now() / 1000);
    const at = (s) => sqlUtc((now + s) * 1000);
    const rows = {
      runningPast: { status: 'running', started_at: at(-21 * 3600), ends_at: at(-20 * 3600), invited_at: at(-22 * 3600), fill_s: 900 },
      runningJustEnded: { status: 'running', started_at: at(-1800), ends_at: at(-60), invited_at: at(-2000), fill_s: 900 },
      runningLive: { status: 'running', started_at: at(-600), ends_at: at(1200), invited_at: at(-900), fill_s: 900 },
      runningNoEndOld: { status: 'running', started_at: at(-4 * 3600), ends_at: null, invited_at: null, fill_s: 900 },
      gatheringPast: { status: 'gathering', invited_at: at(-20 * 3600), fill_s: 900, started_at: null, ends_at: null },
      gatheringLive: { status: 'gathering', invited_at: at(-300), fill_s: 900, started_at: null, ends_at: null },
      prepOld: { status: 'prep', invited_at: null, fill_s: 900, started_at: null, ends_at: null },
      over: { status: 'over', invited_at: at(-20 * 3600), fill_s: 900, started_at: at(-20 * 3600), ends_at: at(-19 * 3600) },
    };
    const out = php(`$now = ${now}; $rows = json_decode(${JSON.stringify(JSON.stringify(rows))}, true); $o = [];
      foreach ($rows as $k => $r) { $o[$k] = [HostEvents::expired($r, $now), HostEvents::effectiveStatus($r, $now)]; }
      echo json_encode($o);`);
    assert.deepEqual(out, {
      runningPast: [true, 'over'],
      runningJustEnded: [false, 'running'], // inside the grace for a server restart
      runningLive: [false, 'running'],
      runningNoEndOld: [true, 'over'],
      gatheringPast: [true, 'gathering'], // keeps its status so the host can still cancel it for the refund
      gatheringLive: [false, 'gathering'],
      prepOld: [false, 'prep'],
      over: [false, 'over'],
    });
  });

  it('C: the list, slot count, mine, create and the code view use it, and nothing is written', { skip }, () => {
    const src = readFileSync(`${SITE_DIR}/src/HostEvents.php`, 'utf8');
    const body = (name) => src.slice(src.indexOf(`function ${name}(`), src.indexOf('\n    }\n', src.indexOf(`function ${name}(`)));
    assert.match(body('open'), /self::expired\(/);
    assert.match(body('invite'), /\$liveCount = count\(array_filter\(\$live, static fn \(array \$r\): bool => !self::expired\(/);
    assert.match(body('mine'), /self::effectiveStatus\(/);
    assert.match(body('create'), /self::effectiveStatus\(/);
    assert.match(body('view'), /'phase' => self::effectiveStatus\(/);
    for (const fn of ['expired', 'effectiveStatus', 'view', 'open', 'mine']) {
      assert.doesNotMatch(body(fn), /\b(UPDATE|INSERT|DELETE)\b|refundDirect|->execute\(/, `${fn} must only read`);
    }
  });
});
