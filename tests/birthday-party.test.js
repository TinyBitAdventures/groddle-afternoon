import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BDAY_ARRIVE,
  BDAY_CAKE,
  BDAY_CAKE_ART,
  BDAY_CAKE_SPOT,
  BDAY_GIFTS,
  BDAY_RADIO_EVERY_MS,
  BDAY_RADIO_SPOT,
  BDAY_LENGTHS,
  BDAY_SECONDS,
  BDAY_TEXT,
  BDAY_TSID,
  birthdayStreet,
  cakeStage,
  cleanGifts,
  cleanMessage,
  cleanName,
  eventAlive,
  eventWarningDue,
  giftSpots,
  isHonoree,
  mayEnter,
  mayTake,
  mayTakeSlice,
  mayTune,
  normalizeEvent,
  normalizeRadio,
  partyPick,
  radioSeekSec,
  startEvent,
  warningText,
  warningsFor,
} from '../public/js/birthday-party.js?v=2505079e';
import { INTERROGATION_BOUNDS, INTERROGATION_FLOOR_Y } from '../public/js/interrogation-room.js?v=f621c3b9';

const T0 = 1_800_000_000_000;

test('birthday: the dedication is plain text, markup and controls dropped, lengths capped', () => {
  assert.equal(cleanName('  Flask  '), 'Flask');
  assert.equal(cleanName('<b>Fl</b>ask & "co"'), 'bFl/bask co');
  assert.equal(cleanName('<font color="#f00">x</font>'), 'font color=#f00x/font');
  assert.ok(!/[<>&"]/.test(cleanName('<script>alert(1)</script>')));
  assert.equal(cleanName('a‮b\u0000c\nd'), 'abc d');
  assert.equal([...cleanName('x'.repeat(80))].length, 32);
  assert.equal([...cleanMessage('y'.repeat(400))].length, 140);
  assert.equal(cleanName(42), '');
  assert.equal(startEvent({ name: '<>' }).ok, false);
});

test('birthday: 10 minutes by default; warnings at 1 minute, and at 5 only for a longer party', () => {
  assert.equal(BDAY_SECONDS, 600);
  assert.equal(startEvent({ name: 'Flask', now: T0 }).event.expiresAt - T0, 600_000);
  assert.deepEqual(BDAY_LENGTHS, [5, 10, 15, 30]);
  assert.deepEqual(warningsFor(300), [60]);
  assert.deepEqual(warningsFor(600), [300, 60]);
  assert.deepEqual(warningsFor(120), [60]);
  // A 5-minute party: no five-minute warning (it starts there), the one-minute one at 4 minutes.
  const five = startEvent({ name: 'Flask', now: T0, seconds: 300 }).event;
  assert.equal(eventWarningDue(five, T0 + 1000), 0);
  assert.equal(eventWarningDue(five, T0 + 4 * 60_000 + 1), 60);
});

test('birthday: a 30-minute party warns at 5 and 1 minute, each once', () => {
  const { event } = startEvent({ name: 'Flask', now: T0, seconds: 1800 });
  assert.equal(eventWarningDue(event, T0 + 10 * 60_000), 0);
  assert.equal(eventWarningDue(event, T0 + 25 * 60_000 + 1), 300);
  event.warned = [300];
  assert.equal(eventWarningDue(event, T0 + 27 * 60_000), 0);
  assert.equal(eventWarningDue(event, T0 + 29 * 60_000 + 1), 60);
  // A page that slept through both says only the latest.
  assert.equal(eventWarningDue({ ...event, warned: [] }, T0 + 29 * 60_000 + 1), 60);
  assert.equal(warningText(300), BDAY_TEXT.warning5);
  assert.equal(warningText(60), BDAY_TEXT.warning1);
  assert.equal(eventAlive(event, T0 + 1800 * 1000), false);
  assert.equal(eventWarningDue(event, T0 + 1800 * 1000 + 5), 0);
});

test('birthday: once out, no way back in', () => {
  const { event } = startEvent({ name: 'Flask', now: T0 });
  assert.equal(mayEnter(event, T0 + 1000).ok, true);
  event.left = true;
  const no = mayEnter(event, T0 + 2000);
  assert.equal(no.ok, false);
  assert.equal(no.why, 'left');
  assert.equal(no.text, BDAY_TEXT.noReentry);
  assert.equal(mayEnter({ ...event, left: false }, T0 + BDAY_SECONDS * 1000 + 1).why, 'over');
  // A reload keeps it.
  assert.equal(normalizeEvent(event, T0 + 5000).left, true);
});

test('birthday: each gift once per guest, only from the list', () => {
  const { event } = startEvent({ name: 'Flask', now: T0 });
  assert.deepEqual(event.gifts, BDAY_GIFTS.map((g) => ({ ...g })));
  assert.equal(mayTake(event, 'pumpkin_pie', T0).ok, true);
  event.taken.pumpkin_pie = true;
  assert.equal(mayTake(event, 'pumpkin_pie', T0).why, 'taken');
  assert.equal(mayTake(event, 'bubble_tea', T0).ok, true);
  assert.equal(mayTake(event, 'npc_cubimal_factorydefect_chick', T0).why, 'gift');
  // Another guest's record is their own: the pie is still there for them.
  const other = startEvent({ name: 'Flask', now: T0 }).event;
  assert.equal(mayTake(other, 'pumpkin_pie', T0).ok, true);
  assert.equal(mayTake(event, 'bubble_tea', T0 + BDAY_SECONDS * 1000 + 1).why, 'over');
});

test('birthday: an administrator\'s gift list is cleaned', () => {
  assert.deepEqual(cleanGifts([{ c: 'cherry', n: 99 }, { c: 'cherry', n: 1 }, { c: 'Bad Class' }, { c: 'apple' }]), [{ c: 'cherry', n: 5 }, { c: 'apple', n: 1 }]);
  assert.equal(cleanGifts(Array.from({ length: 30 }, (_, i) => ({ c: `x${i}` }))).length, 12);
  assert.deepEqual(cleanGifts(null), BDAY_GIFTS.map((g) => ({ ...g })));
});

test('birthday: the default gifts are known to the site economy and cheap', () => {
  let economy;
  try {
    economy = JSON.parse(readFileSync(new URL('../../bdayparty-site/data/economy.json', import.meta.url), 'utf8'));
  } catch {
    try {
      economy = JSON.parse(readFileSync(new URL('../../groddle-afternoon-site/data/economy.json', import.meta.url), 'utf8'));
    } catch {
      return;
    }
  }
  let total = 0;
  for (const g of BDAY_GIFTS) {
    const row = economy.items[g.c];
    assert.ok(row, `${g.c} is in the economy`);
    total += row.v * g.n;
  }
  assert.ok(total <= 700, `default gifts worth ${total}`);
});

test('birthday: the room is the Interrogation room\'s shell, closed, its own tsid, a floor under the arrival', () => {
  const s = birthdayStreet();
  assert.equal(s.tsid, BDAY_TSID);
  assert.deepEqual(s.bounds, { ...INTERROGATION_BOUNDS });
  assert.equal(s.platforms[0].y1, INTERROGATION_FLOOR_Y);
  assert.equal(s.signposts.length, 0);
  assert.equal(s.doors.length, 0);
  assert.equal(BDAY_ARRIVE.y, INTERROGATION_FLOOR_Y);
  const decos = s.layers.flatMap((l) => l.decos.map((d) => d.sprite));
  for (const name of ['k04_table_03', 'k04_candle_01', 'k04_candlestick_01', 'hanging_lightbulb', 'groddle_sign_blank_plank', 'door_asset_bureaucratic_hall_int']) assert.ok(decos.includes(name), name);
  const banner = s.layers.find((l) => l.name === 'middleground').decos.find((d) => d.id === 'deco_bday_banner');
  assert.equal(banner.signText, '');
  const file = JSON.parse(readFileSync(new URL(`../public/assets/streets/${BDAY_TSID}.json`, import.meta.url), 'utf8'));
  assert.deepEqual(file, JSON.parse(JSON.stringify(s)), 'run node tools/build-rebuilt-rooms.mjs');
  for (const spot of giftSpots(6)) assert.ok(spot.x > s.barriers[0].x && spot.x < s.barriers[1].x);
  // The whole cake is the feature's (it is cut down as slices go): no plated slices on the table now,
  // the candles stand clear of it and the gifts clear of both.
  assert.equal(decos.includes('k04_cake_01'), false);
  const candles = s.layers.flatMap((l) => l.decos).filter((d) => d.sprite === 'k04_candle_01');
  assert.equal(candles.length, 2);
  for (const c of candles) assert.ok(Math.abs(c.x - BDAY_CAKE_SPOT.x) > BDAY_CAKE_ART.w / 2, `candle at ${c.x}`);
  for (const n of [1, 6, 12]) for (const spot of giftSpots(n)) assert.ok(Math.abs(spot.x - BDAY_CAKE_SPOT.x) > BDAY_CAKE_ART.w / 2 + 30, `gift at ${spot.x}`);
  // The radio stands on the table's left end, the gifts clear of it.
  assert.ok(BDAY_RADIO_SPOT.x > -245 && BDAY_RADIO_SPOT.x < BDAY_CAKE_SPOT.x - BDAY_CAKE_ART.w);
  for (const spot of giftSpots(12)) assert.ok(spot.x - BDAY_RADIO_SPOT.x > 40, `gift at ${spot.x}`);
  // The party room's lightbulb: every deco's middle stands between the walls (its cord bulb hung past the left one).
  for (const d of s.layers.find((l) => l.name === 'middleground').decos) assert.ok(d.x > s.barriers[0].x && d.x < s.barriers[1].x, `${d.sprite} at ${d.x}`);
  assert.ok(!decos.includes('apartment_hall_lightbulb'), 'the long-cord bulb is gone: no spot under the camera reads');
});

test('birthday cake: one slice each, cut for everyone, never fewer than 12, shrinking in 6 stages', () => {
  assert.equal(BDAY_CAKE.c, 'pumpkin_pie', 'a slice is an existing item (the site and server agree)');
  assert.equal(BDAY_CAKE.min, 12);
  assert.equal(cakeStage(12, 12), 6);
  assert.equal(cakeStage(11, 12), 6);
  assert.equal(cakeStage(10, 12), 5);
  assert.equal(cakeStage(6, 12), 3);
  assert.equal(cakeStage(1, 12), 1, 'the last piece still shows');
  assert.equal(cakeStage(0, 12), 0, 'all eaten');
  assert.equal(cakeStage(19, 30), 4);
  const ev = startEvent({ name: 'Flask', now: T0 }).event;
  assert.deepEqual(ev.cake, { slices: 12, left: 12, mine: false });
  assert.deepEqual(mayTakeSlice(ev, T0 + 1000), { ok: true });
  const had = normalizeEvent({ ...ev, cake: { slices: 20, left: 3, mine: true } });
  assert.deepEqual(had.cake, { slices: 20, left: 3, mine: true });
  assert.equal(mayTakeSlice(had, T0 + 1000).why, 'taken');
  assert.equal(mayTakeSlice(had, T0 + 1000).text, BDAY_TEXT.sliceHad);
  assert.equal(mayTakeSlice(ev, T0 + BDAY_SECONDS * 1000 + 1).why, 'over');
  assert.deepEqual(normalizeEvent({ ...ev, cake: { slices: 3, left: 99 } }).cake, { slices: 12, left: 12, mine: false }, 'a short cake is cut for 12, never more left than cut');
});

test('birthday radio: the Vine Radio\'s picks only, a wait between changes, the birthday Glitch\'s lock', () => {
  assert.equal(partyPick('region:58'), 'region:58');
  assert.equal(partyPick('track:Groddle_Meadow-Theme'), 'track:Groddle_Meadow-Theme');
  for (const bad of ['blocks', 'where', '', 'region:x', 'track:../../x', 'javascript:1']) assert.equal(partyPick(bad), '', bad);
  assert.equal(BDAY_RADIO_EVERY_MS, 10_000);
  const r = normalizeRadio({ on: true, pick: 'region:58', by: '<b>Amp</b>', at: 1000, now: 4000, locked: false });
  assert.equal(r.by, 'bAmp/b');
  assert.equal(normalizeRadio({ on: true, pick: 'blocks' }).on, false, 'nothing to play is off');
  assert.deepEqual(mayTune(r, { lastAt: 0, now: 5000 }), { ok: true });
  assert.equal(mayTune(r, { lastAt: 1000, now: 5000 }).why, 'slow');
  assert.equal(mayTune(r, { lastAt: 1000, now: 5000 }).waitMs, 6000);
  assert.deepEqual(mayTune(r, { lastAt: 1000, now: 11_000 }), { ok: true });
  assert.deepEqual(mayTune(r, { keeper: true, lastAt: 4000, now: 5000 }), { ok: true }, 'the birthday Glitch never waits');
  const locked = normalizeRadio({ ...r, locked: true, locked_by: 'Flask' });
  assert.equal(mayTune(locked, { now: 50_000 }).why, 'locked');
  assert.equal(mayTune(locked, { now: 50_000 }).text, 'Flask locked the radio.');
  assert.deepEqual(mayTune(locked, { keeper: true, now: 50_000 }), { ok: true });
  // Everyone starts from the same point: the server's (now - at), plus the time since its word came.
  assert.equal(radioSeekSec(r, 10_000, 12_000), 5);
  assert.equal(radioSeekSec({ ...r, on: false }, 10_000, 12_000), 0);
  const ev = startEvent({ name: 'Flask', now: T0 }).event;
  assert.equal(isHonoree(ev, 'flask'), true);
  assert.equal(isHonoree(ev, 'Amp'), false);
});
