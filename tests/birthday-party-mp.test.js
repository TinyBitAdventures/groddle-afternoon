import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthdayPartyFeature as F, birthdayEvent, applyBirthdayEvent, previewGuestsAllowed, autoplaySteps } from '../public/js/features/birthday-party-feature.js?v=834d85c2';
import { BDAY_TSID } from '../public/js/birthday-party.js?v=9a04a557';

const STREET = 'PARTY_00000000000000AB';

function fakeClient() {
  const handlers = new Map();
  const sent = [];
  return {
    me: { id: 7 },
    sent,
    on(kind, fn) {
      if (!handlers.has(kind)) handlers.set(kind, []);
      handlers.get(kind).push(fn);
      return () => {};
    },
    send(kind, payload) {
      sent.push([kind, payload]);
      return true;
    },
    fire(kind, msg) {
      for (const fn of handlers.get(kind) || []) fn(msg);
    },
  };
}

let page = null;

/** The page's one engine (the feature keeps the engine its client handlers were set up with), made fresh for each test. */
function fakeEngine({ tutorial = false, hold = null, client } = {}) {
  const e = page || {};
  page = e;
  for (const k of Object.keys(e)) delete e[k];
  Object.assign(e, {
    mode: 'multiplayer',
    started: true,
    street: { label: 'Hechey Track' },
    streetTsid: 'GLI2V0UN7RD1T2J',
    player: { x: 300, y: 500 },
    instanceHold: hold,
    entered: [],
    toasts: [],
    data: {},
    inScene: () => false,
    query: (hook) => (hook === 'realtimeClient' ? client : hook === 'tutorialActive' ? (tutorial ? true : null) : null),
    async enter(tsid, opts) {
      e.entered.push([tsid, opts]);
      e.streetTsid = tsid;
      return true;
    },
    toast: (t) => e.toasts.push(t),
    pushActivity() {},
    setData: (k, v) => { e.data[k] = v; },
    save() {},
    param: () => null,
  });
  return e;
}

const view = (extra = {}) => ({ id: 'ab', street: STREET, name: 'Flask', message: 'hi', gifts: [{ c: 'pumpkin_pie', n: 1 }], by: 'Austin', left_ms: 30 * 60 * 1000, warned: [], ...extra });

// One page, one realtime client (the feature subscribes once).
const shared = fakeClient();

function reset() {
  applyBirthdayEvent({ setData() {} }, null);
  shared.sent.length = 0;
}

test('online: a capture takes a free player straight into the room, on the event\'s Party Space street', async () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: true, left: false, taken: [], why: 'started' });
  F.onTick(16, Date.now(), engine);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.entered.length, 1);
  assert.equal(engine.entered[0][0], BDAY_TSID);
  assert.equal(birthdayEvent().returnTo.tsid, 'GLI2V0UN7RD1T2J', 'the way back is where they stood');
  assert.equal(F.realtimeStreet(engine), STREET);
  assert.equal(engine.instanceHold, 'birthday');
});

test('online: a player in the tutorial is never taken; one in a race goes when it ends', async () => {
  reset();
  const client = shared;
  const tut = fakeEngine({ tutorial: true, client });
  F.onTick(16, Date.now(), tut);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: true, left: false, taken: [], why: 'connect' });
  for (let i = 0; i < 5; i += 1) F.onTick(16, Date.now(), tut);
  assert.equal(tut.entered.length, 0, 'tutorial untouched');

  // The same page (one client per page): a race's hold keeps them until it lets go.
  tut.query = (hook) => (hook === 'realtimeClient' ? client : null);
  tut.instanceHold = 'race';
  F.onTick(16, Date.now(), tut);
  assert.equal(tut.entered.length, 0, 'not mid-race');
  tut.instanceHold = null;
  F.onTick(16, Date.now(), tut);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(tut.entered.length, 1, 'taken when the race ends');
});

test('online: after leaving the page is not captured again, and the door refusal sends it back kindly', async () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: false, left: true, taken: [], why: 'connect' });
  for (let i = 0; i < 3; i += 1) F.onTick(16, Date.now(), engine);
  assert.equal(engine.entered.length, 0);
  assert.equal(birthdayEvent().left, true);
  assert.deepEqual(F.travelGate(BDAY_TSID, engine, {}), { ok: false, msg: "You've already left the party. We hope you had a lovely time!" });
  client.fire('error', { code: 'bday_left', message: "You've already left the party. We hope you had a lovely time!" });
  assert.ok(engine.toasts.some((t) => /already left/.test(t)));
});

test('online: gifts are the server\'s; the page only asks', () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: false, left: false, taken: [], why: 'connect' });
  const target = { classId: 'bday_gift', state: { classTsid: 'pumpkin_pie' } };
  assert.equal(F.verbsFor(target, engine)[0].enabled, true);
  F.runVerb(target, 'take', engine);
  assert.deepEqual(client.sent.at(-1), ['bday_gift', { c: 'pumpkin_pie' }]);
  assert.equal(birthdayEvent().taken.pumpkin_pie, undefined, 'nothing taken on the page\'s word');
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: false, left: false, taken: ['pumpkin_pie'], why: 'gift' });
  const verb = F.verbsFor(target, engine)[0];
  assert.equal(verb.enabled, false);
  assert.equal(verb.label, 'Taken');
});

test('online: the end sends everyone in the room back', async () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: true, left: false, taken: [], why: 'started' });
  F.onTick(16, Date.now(), engine);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.streetTsid, BDAY_TSID);
  client.fire('msg:bday_event', { t: 'bday_event', event: null, why: 'ended' });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.entered.at(-1)[0], 'GLI2V0UN7RD1T2J');
  assert.equal(engine.entered.at(-1)[1].spawnX, 300);
  assert.equal(birthdayEvent(), null);
});

test('online: the room has no stand-in guests, only real players; they are the solo QA preview\'s alone', async () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  engine.param = (k) => (k === 'qa' ? 'birthday' : null);
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: true, left: false, taken: [], why: 'started' });
  assert.equal(previewGuestsAllowed(engine), false, 'online, even with &qa=birthday');
  // A server's event, even on a solo page, and a solo event without the QA route: none.
  assert.equal(previewGuestsAllowed({ mode: 'solo', param: () => 'birthday' }, { name: 'Flask', mp: { id: 'ab', street: STREET } }), false);
  assert.equal(previewGuestsAllowed({ mode: 'solo', param: () => null }, { name: 'Flask' }), false);
  assert.equal(previewGuestsAllowed({ mode: 'solo', param: (k) => (k === 'qa' ? 'birthday' : null) }, { name: 'Flask' }), true);
  // And the feature never asks the engine for an NPC avatar online.
  let npcs = 0;
  engine.npcGlitch = () => { npcs += 1; return null; };
  F.onTick(16, Date.now(), engine);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(npcs, 0);
});

test('QA autoplay declares its steps (js/autoplay-log.js): each gift, the refused second try, then the leave and the closed door', () => {
  const event = { gifts: [{ c: 'pumpkin_pie', n: 1 }, { c: 'birch_candy', n: 2 }] };
  assert.deepEqual(autoplaySteps('gift', event), ['gift:pumpkin_pie', 'gift:birch_candy', 'again']);
  assert.deepEqual(autoplaySteps('leave', event), ['gift:pumpkin_pie', 'gift:birch_candy', 'again', 'leave', 'noreentry']);
});
