/**
 * I1310: on April 1 two street vendors and one Street Spirit are played by the drawings from the Hall
 * of Rejected Concepts (js/april-first.js; features/vendor-npcs-feature.js, street-spirits-feature.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APRIL_CAST, APRIL_TALK, aprilFirstOn, aprilRole, createAprilTalk, isAprilFirst, stepAprilTalk } from '../public/js/april-first.js?v=8f703a85';
import { SEASONS, calendarSeasons, parseSeasonDate } from '../public/js/seasons.js?v=69e99682';
import { HALL_EXHIBITS } from '../public/js/hall-rejected-concepts.js?v=f0035974';
import { VENDOR_NPCS } from '../public/js/vendor-npcs.js?v=90b0c123';
import { spiritVariantForHub } from '../public/js/street-spirits.js?v=e92921ea';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public');
const read = (p) => readFileSync(join(PUBLIC, p), 'utf8');
const HOUR = 3_600_000;
// April 1 2027 on Ur's clock (PDT, UTC-7): 07:00 UTC on the 1st to 07:00 UTC on the 2nd.
const START = Date.UTC(2027, 3, 1, 7);
const END = Date.UTC(2027, 3, 2, 7);

describe('the day', () => {
  it('is April 1 on the Pacific clock: not the hour before, not the hour after', () => {
    const rows = [[START - HOUR, false], [START - 1, false], [START, true], [START + 12 * HOUR, true], [END - 1, true], [END, false], [END + HOUR, false]];
    for (const [t, want] of rows) assert.equal(isAprilFirst(t), want, new Date(t).toISOString());
  });

  it('is the same moment whatever the player\'s time zone', () => {
    const script = `import('${join(PUBLIC, 'js/april-first.js')}').then((m) => console.log(JSON.stringify([new Date(${START}).getDate(), ${JSON.stringify([START - HOUR, START, END - HOUR, END])}.map((t) => m.isAprilFirst(t))])))`;
    const at = (TZ) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ }, encoding: 'utf8' }));
    for (const tz of ['Pacific/Honolulu', 'Asia/Tokyo']) assert.deepEqual(at(tz)[1], [false, true, true, false], tz);
    assert.notEqual(at('Pacific/Honolulu')[0], at('Asia/Tokyo')[0], 'the two zones are on different dates then');
  });

  it('can be looked at in solo by either switch, and another season\'s switch turns it off', () => {
    const engine = (params) => ({ param: (k) => params[k] ?? null });
    assert.equal(aprilFirstOn(engine({ season: 'april_first' })), true);
    assert.equal(aprilFirstOn(engine({ seasondate: '2027-04-01' })), true);
    assert.equal(aprilFirstOn(engine({ seasondate: '2027-04-02' })), false);
    assert.equal(aprilFirstOn(engine({ seasondate: '2027-04-01', season: 'none' })), false);
    assert.equal(aprilFirstOn(engine({ seasondate: '2027-04-01', season: 'glitchmas' })), false);
    assert.ok(parseSeasonDate('2027-04-01') > START);
  });

  it('is a surprise: no season, calendar, Guide or Encyclopedia names it', () => {
    assert.equal(Object.keys(SEASONS).some((id) => /april/i.test(id)), false);
    assert.deepEqual(calendarSeasons(START + HOUR), []);
    for (const f of ['js/calendar.js', 'js/seasons.js', 'encyclopedia/search.json']) assert.doesNotMatch(read(f), /april[-_ ]first|april 1\b|april fool/i, f);
  });
});

describe('the cast', () => {
  it('is the two vendors and one spirit, each a drawing that stands in the Hall', () => {
    assert.deepEqual(Object.keys(APRIL_CAST), ['npc_gardening_vendor', 'npc_cooking_vendor', 'street_spirit']);
    const shown = new Set(HALL_EXHIBITS.flatMap((e) => e.pieces.map(([art]) => art)));
    for (const r of Object.values(APRIL_CAST)) {
      assert.ok(shown.has(r.art), r.art);
      assert.ok(existsSync(join(PUBLIC, r.sheet.path)), r.sheet.path);
      assert.equal(r.lines.length, 2);
      assert.match(r.lines[1], /Hall of Rejected Concepts, in Jethimadh Tower\.$/);
      for (const line of r.lines) assert.doesNotMatch(line, /[\u2013\u2014]|Glitch/);
    }
  });

  it('leaves every other vendor, and every other spirit\'s street, alone', () => {
    for (const cls of Object.keys(VENDOR_NPCS)) assert.equal(Boolean(aprilRole(cls, 'GIF12PMQ5121D68')), ['npc_gardening_vendor', 'npc_cooking_vendor'].includes(cls), cls);
    assert.equal(aprilRole('toString'), null);
    assert.equal(aprilRole('street_spirit', 'GCR10157DMK1L0G'), null);
    assert.equal(aprilRole('street_spirit', 'LLI32G3NUTD100I'), APRIL_CAST.street_spirit);
  });

  it('puts the spirit on a Groddle street that has one', () => {
    const [tsid] = APRIL_CAST.street_spirit.streets;
    const street = JSON.parse(read('assets/streets/index.json')).streets[tsid];
    assert.match(street.hubName, /^Groddle/);
    assert.equal(spiritVariantForHub(street.hubId), 'groddle');
    assert.equal(JSON.parse(read('assets/content/street-ecology.json')).streets[tsid].counts.street_spirit, 1);
  });
});

describe('what they say', () => {
  const lines = ['hello', 'the Hall'];
  const at = (talk, now, near = true, free = true) => stepAprilTalk(talk, { near, free, now, lines });

  it('greets once on the way in, then points to the Hall, then is quiet while you stay', () => {
    const t = createAprilTalk();
    assert.equal(at(t, 1000, false), '');
    assert.equal(at(t, 1016), 'hello');
    assert.equal(at(t, 1032), '');
    assert.equal(at(t, 1016 + APRIL_TALK.lineMs), 'the Hall');
    assert.equal(at(t, 60_000), '');
  });

  it('waits while a window is open, and drops the rest when you walk off', () => {
    const t = createAprilTalk();
    assert.equal(at(t, 1000, true, false), '');
    assert.equal(at(t, 3000), 'hello');
    assert.equal(at(t, 9000, true, false), '');
    assert.equal(at(t, 9016, false), '');
    assert.equal(at(t, 9032), 'hello');
    assert.equal(at(t, 9048, false), '');
    assert.equal(at(t, 9064), '', 'not again within the gap');
  });
});

it('only the picture and the greeting change: shop, verbs, quests and name never ask about the day', () => {
  const body = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
  const vendors = read('js/features/vendor-npcs-feature.js');
  for (const [from, to] of [['function questsFor(', '\n}'], ['function openShop(', '\n}'], ['function talk(', '\n}'], ['  verbsFor(', '\n  },'], ['  runVerb(', '\n  },']]) {
    const src = body(vendors, from, to);
    assert.ok(src.length > 50, from);
    assert.doesNotMatch(src, /april/i, from);
  }
  assert.doesNotMatch(read('js/vendor-npcs.js') + read('js/vendor.js') + read('js/vendor-walk.js') + read('js/street-spirits.js'), /april/i);
});
