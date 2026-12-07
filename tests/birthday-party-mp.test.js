import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthdayPartyFeature as F, birthdayEvent, applyBirthdayEvent, previewGuestsAllowed, autoplaySteps } from '../public/js/features/birthday-party-feature.js?v=f2968cf5';
import { BDAY_TSID } from '../public/js/birthday-party.js?v=4602ce6a';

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
  assert.deepEqual(autoplaySteps('cake', event), ['slice', 'slice-again', 'radio-on', 'radio-slow', 'radio-off']);
});

test('online cake: the page only asks; the slice is the server\'s, once, and the room sees the cake go', () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ cake: { c: 'pumpkin_pie', slices: 12, left: 12 } }), capture: false, left: false, taken: [], why: 'connect' });
  assert.deepEqual(birthdayEvent().cake, { slices: 12, left: 12, mine: false });
  const cake = { classId: 'bday_cake' };
  const verb = F.verbsFor(cake, engine)[0];
  assert.equal(verb.id, 'slice');
  assert.equal(verb.enabled, true);
  F.runVerb(cake, 'slice', engine);
  assert.deepEqual(client.sent.at(-1), ['bday_cake', {}]);
  assert.equal(birthdayEvent().cake.mine, false, 'nothing eaten on the page\'s word');
  // Another guest's slice: one fewer left for everyone.
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ cake: { c: 'pumpkin_pie', slices: 12, left: 11 } }), capture: false, left: false, taken: [], why: 'cake' });
  assert.equal(birthdayEvent().cake.left, 11);
  assert.equal(engine.data.bdayCake, '11/12:6');
  // The server's grant for mine.
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ cake: { c: 'pumpkin_pie', slices: 12, left: 10 } }), capture: false, left: false, taken: [], slice: true, why: 'cake' });
  assert.equal(birthdayEvent().cake.mine, true);
  assert.equal(engine.data.bdayCake, '10/12:5+mine');
  const again = F.verbsFor(cake, engine)[0];
  assert.equal(again.enabled, false);
  client.sent.length = 0;
  F.runVerb(cake, 'slice', engine);
  assert.equal(client.sent.length, 0, 'a second slice is not even asked for');
});

test('online radio: any guest asks, the room\'s state is the server\'s; only keepers lock', () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ radio: { on: false, pick: '', locked: false } }), capture: false, left: false, taken: [], why: 'connect' });
  engine.streetTsid = BDAY_TSID;
  const r = F.partyRadio(engine, { tsid: BDAY_TSID });
  assert.equal(r.mode, 'party');
  assert.equal(r.state.on, false);
  assert.equal(r.keeper, false);
  assert.equal(r.may, true);
  assert.equal(F.partyRadio(engine, { tsid: 'GLI2V0UN7RD1T2J' }), null, 'only in the party room');
  assert.equal(F.partyRadioSet({ on: true, pick: 'region:58' }, engine), true);
  assert.deepEqual(client.sent.at(-1), ['bday_radio', { on: true, pick: 'region:58' }]);
  assert.equal(birthdayEvent().radio.on, false, 'nothing plays on the page\'s word');
  assert.equal(F.partyRadioSet({ on: false }, engine), null, 'a guest waits between changes');
  // The server answers the room.
  client.fire('msg:bday_radio', { t: 'bday_radio', radio: { on: true, pick: 'region:58', by: 'Amp', at: 1000, now: 3000, locked: false } });
  const on = F.partyRadio(engine, { tsid: BDAY_TSID });
  assert.equal(on.state.on, true);
  assert.equal(on.state.pick, 'region:58');
  assert.ok(on.seek >= 2 && on.seek < 3, `seek ${on.seek}`);
  assert.equal(engine.data.bdayRadio, 'on:region:58');
  // A guest may not lock it.
  client.sent.length = 0;
  assert.equal(F.partyRadioLock(true, engine), null);
  assert.equal(client.sent.length, 0);
  // Locked by the birthday Glitch: a guest's menu says so.
  client.fire('msg:bday_radio', { t: 'bday_radio', radio: { on: true, pick: 'region:58', by: 'Flask', at: 1000, now: 9000, locked: true, locked_by: 'Flask' } });
  assert.equal(F.partyRadio(engine, { tsid: BDAY_TSID }).may, false);
  // The birthday Glitch (may_lock from the server) locks and unlocks.
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ radio: { on: true, pick: 'region:58', at: 1000, now: 9000, locked: true, locked_by: 'Flask' } }), capture: false, left: false, taken: [], may_lock: true, why: 'connect' });
  const keeper = F.partyRadio(engine, { tsid: BDAY_TSID });
  assert.equal(keeper.keeper, true);
  assert.equal(keeper.may, true);
  assert.equal(F.partyRadioLock(false, engine), true);
  assert.deepEqual(client.sent.at(-1), ['bday_radio_lock', { locked: false }]);
  client.fire('msg:bday_radio_refused', { t: 'bday_radio_refused', why: 'locked', text: 'Flask locked the radio.' });
  assert.equal(engine.toasts.at(-1), 'Flask locked the radio.');
});

test('the party room: Camera Mode works through its hold, and a Snap is named for the party', () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  client.fire('msg:bday_event', { t: 'bday_event', event: view(), capture: false, left: false, taken: [], why: 'connect' });
  assert.equal(F.cameraHoldAllowed(engine), null, 'not outside the room');
  engine.streetTsid = BDAY_TSID;
  engine.instanceHold = 'birthday';
  assert.equal(F.cameraHoldAllowed(engine), true);
  engine.instanceHold = 'it_game';
  assert.equal(F.cameraHoldAllowed(engine), null, 'another hold still holds');
  assert.deepEqual(F.snapPlaceHere(engine), { place: 'birthday', label: "Flask's birthday party" });
});

test('online radio: a page that kept an old view (its save) plays what the server says on connect', () => {
  reset();
  const client = shared;
  const engine = fakeEngine({ client });
  F.onTick(16, Date.now(), engine);
  // The save's copy of the event, from before the radio went on.
  F.restore({ event: { name: 'Flask', message: 'hi', gifts: [{ c: 'pumpkin_pie', n: 1 }], startedAt: Date.now() - 60_000, expiresAt: Date.now() + 600_000, radio: { on: false }, mp: { id: 'ab', street: STREET } } });
  client.fire('msg:bday_event', { t: 'bday_event', event: view({ radio: { on: true, pick: 'region:58', by: 'Amp', at: 1000, now: 5000, locked: true, locked_by: 'Flask' } }), capture: true, left: false, taken: [], why: 'connect' });
  assert.equal(birthdayEvent().radio.on, true);
  assert.equal(birthdayEvent().radio.locked, true);
  assert.equal(engine.data.bdayRadio, 'on:region:58+locked');
});
