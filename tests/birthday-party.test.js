import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BDAY_ARRIVE,
  BDAY_GIFTS,
  BDAY_LENGTHS,
  BDAY_SECONDS,
  BDAY_TEXT,
  BDAY_TSID,
  birthdayStreet,
  cleanGifts,
  cleanMessage,
  cleanName,
  eventAlive,
  eventWarningDue,
  giftSpots,
  mayEnter,
  mayTake,
  normalizeEvent,
  startEvent,
  warningText,
  warningsFor,
} from '../public/js/birthday-party.js?v=b5da6451';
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
  for (const name of ['k04_table_03', 'k04_cake_01', 'k04_candlestick_01', 'hanging_lightbulb', 'groddle_sign_blank_plank', 'door_asset_bureaucratic_hall_int']) assert.ok(decos.includes(name), name);
  const banner = s.layers.find((l) => l.name === 'middleground').decos.find((d) => d.id === 'deco_bday_banner');
  assert.equal(banner.signText, '');
  const file = JSON.parse(readFileSync(new URL(`../public/assets/streets/${BDAY_TSID}.json`, import.meta.url), 'utf8'));
  assert.deepEqual(file, JSON.parse(JSON.stringify(s)), 'run node tools/build-rebuilt-rooms.mjs');
  for (const spot of giftSpots(6)) assert.ok(spot.x > s.barriers[0].x && spot.x < s.barriers[1].x);
  // The party room's lightbulb: every deco's middle stands between the walls (its cord bulb hung past the left one).
  for (const d of s.layers.find((l) => l.name === 'middleground').decos) assert.ok(d.x > s.barriers[0].x && d.x < s.barriers[1].x, `${d.sprite} at ${d.x}`);
  assert.ok(!decos.includes('apartment_hall_lightbulb'), 'the long-cord bulb is gone: no spot under the camera reads');
});
