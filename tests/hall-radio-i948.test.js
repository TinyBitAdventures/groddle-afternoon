/**
 * I948 (ours): the Hall Radio, one in every Group Hall's room that everyone there hears together. The game's side
 * (js/hall-radio.js, features/hall-radio-feature.js, where it stands: js/group-hall-social.js) and the site's
 * (src/HallSocial.php keeps its place, src/Groups.php says who may lock it) on a throwaway database. What it plays,
 * the wait and the lock are the realtime server's: groddle-afternoon-server hall_radio_test.go.
 *
 * Run: node --test tests/hall-radio-i948.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, describe, it } from 'node:test';

import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { hallRadioFeature as feature } from '../public/js/features/hall-radio-feature.js?v=df5a3a8f';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=ec7638e5';
import {
  HALL_RADIO, hallFixtureSpots, hallRadioAway, hallRadioSpot, hallRoomDecor, hallRoomDoors, moveHallFixture, setHallRadioAway, stepHallFixture,
} from '../public/js/group-hall-social.js?v=2e9193d9';
import { HALL_RADIO_TEXT, sharedPoint } from '../public/js/hall-radio.js?v=04fb95d2';
import { interiorWidth } from '../public/js/home-decor.js?v=4a327967';
import { MUSIC_LENGTHS } from '../public/js/music-lengths-data.js?v=1d14000e';
import { RADIO_REGIONS } from '../public/js/vine-radio.js?v=73986513';
import { runGuests, skip } from './fixtures/hall-guests/run.mjs';

const music = JSON.parse(readFileSync(new URL('../public/assets/content/ambient-music.json', import.meta.url), 'utf8'));
setAmbientMusicConfig(music);

describe('I948: everyone is on the same track', () => {
  const lengths = { a: 100, b: 50, c: 30 };

  it('whoever comes in late starts on the track the room is on, round the list', () => {
    assert.deepEqual(sharedPoint(['a', 'b', 'c'], 0, lengths), { start: 0, seek: 0 });
    assert.deepEqual(sharedPoint(['a', 'b', 'c'], 99, lengths), { start: 0, seek: 99 });
    assert.deepEqual(sharedPoint(['a', 'b', 'c'], 100, lengths), { start: 1, seek: 0 });
    assert.deepEqual(sharedPoint(['a', 'b', 'c'], 155, lengths), { start: 2, seek: 5 });
    assert.deepEqual(sharedPoint(['a', 'b', 'c'], 180 * 400 + 120, lengths), { start: 1, seek: 20 }, 'a radio left on for days');
  });

  it('one track, or one of no known length, starts from the first (the page wraps one track itself)', () => {
    assert.deepEqual(sharedPoint(['a'], 250, lengths), { start: 0, seek: 250 });
    assert.deepEqual(sharedPoint(['a', 'new'], 250, lengths), { start: 0, seek: 250 });
    assert.deepEqual(sharedPoint([], -4, lengths), { start: 0, seek: 0 });
  });

  it('every region of several tracks has all their lengths (tools/sound/build-music-lengths.mjs)', () => {
    for (const { name, theme } of RADIO_REGIONS) {
      const { tracks } = music.themes[theme];
      if (tracks.length > 1) for (const t of tracks) assert.ok(MUSIC_LENGTHS[t] > 1, `${name}: ${t}`);
    }
  });
});

describe('I948: where it stands', () => {
  it('a hall nobody has arranged gives it clear floor of its own, off the doors and the other three', () => {
    const d = hallRoomDecor(null);
    const w = interiorWidth(d);
    const spots = hallFixtureSpots(d, w);
    const half = HALL_RADIO.w / 2;
    for (const door of hallRoomDoors(w, d)) assert.ok(Math.abs(spots.radio - door.x) >= door.w / 2 + half);
    assert.ok(Math.abs(spots.radio - spots.guestbook) >= half + 40);
    assert.deepEqual(d.fixtures, undefined, 'nothing is stored for it until something is moved');
  });

  it('is moved, stood nearer and put away; put away keeps its place, and there is only ever the one', () => {
    const d = hallRoomDecor(null);
    assert.equal(moveHallFixture(d, 'radio', 960).ok, true);
    const { x } = hallRadioSpot(d, interiorWidth(d));
    assert.equal(x, d.fixtures.radio);
    assert.equal(stepHallFixture(d, 'radio', 1).plat, 'chair');
    assert.ok(hallRadioSpot(d).z > 12 && hallRadioSpot(d).z < 50);
    const pieces = JSON.stringify([d.placed, d.storage]);
    assert.equal(setHallRadioAway(d, true).ok, true);
    assert.equal(hallRadioAway(d), true);
    assert.equal(setHallRadioAway(d, true).ok, false, 'it is away already');
    assert.equal(d.fixtures.radio, x);
    assert.equal(hallRadioAway(hallRoomDecor(JSON.parse(JSON.stringify(d)))), true, 'read back from the site');
    assert.equal(setHallRadioAway(d, false, x + 60).ok, true);
    assert.equal(hallRadioAway(d), false);
    assert.equal(d.fixtures.radio, x + 60);
    assert.equal(JSON.stringify([d.placed, d.storage]), pieces, 'no piece came of it and none went');
  });
});

describe('I948: the radio in the room', () => {
  let engine;
  let handlers;
  let sent;
  let toasts;
  let lines;
  let row;
  const PICK = 'region:56';
  const room = () => feature.partyRadio(engine, null);
  const server = (radio) => handlers['msg:hall_radio']({ job: '692', radio: { on: false, pick: '', by: '', at: 0, now: Date.now(), locked: false, locked_by: '', ...radio } });

  beforeEach(() => {
    feature._reset();
    handlers = {};
    sent = [];
    toasts = [];
    lines = [];
    row = { job: '692', name: 'Zebra Club', lead: false, away: false };
    const client = { state: 'online', on: (k, fn) => { handlers[k] = fn; }, send: (t, b) => { sent.push([t, b]); return true; } };
    engine = {
      started: true,
      streetTsid: 'HALLCLUB_692',
      setData() {},
      toast: (t) => toasts.push(t),
      pushActivity: (t) => lines.push(t),
      query: (name) => (name === 'hallRadioHere' ? row : name === 'hallClient' ? client : null),
    };
    feature.onTick(16, 0, engine);
    feature.hallRoomShown({ job: '692', groundY: 620, width: 1500, decor: hallRoomDecor(null) }, engine);
  });

  it('shows nothing until the server has spoken, from an older site, elsewhere, or put away', () => {
    assert.equal(room(), null);
    server();
    assert.equal(room().mode, 'party');
    assert.equal(room().words.name, 'Hall Radio');
    assert.equal(feature.partyRadio(engine, { tsid: 'HALLLIB_692' }), null);
    row.away = true;
    assert.equal(room(), null);
    assert.equal(feature.partyRadioSet({ on: true, pick: PICK }, engine), null);
    row = null;
    assert.equal(room(), null);
  });

  it('asks the server for a change and shows only its answer; a second one waits', () => {
    server();
    assert.equal(feature.partyRadioSet({ on: true, pick: 'blocks' }, engine), null, 'no musicblocks');
    assert.equal(feature.partyRadioSet({ on: true, pick: PICK }, engine), true);
    assert.deepEqual(sent, [['hall_radio', { on: true, pick: PICK }]]);
    assert.equal(room().state.on, false, 'not before the server says so');
    server({ on: true, pick: PICK, by: 'Ada', at: Date.now() - 5000 });
    assert.equal(room().state.pick, PICK);
    assert.ok(room().seek >= 5 && room().seek < 6);
    assert.deepEqual(lines, ['Ada put on Groddle Forest.']);
    assert.equal(feature.partyRadioSet({ on: false }, engine), null);
    assert.match(toasts.at(-1), /moment/);
    handlers['msg:hall_radio_refused']({ why: 'pick', text: "The radio can't play that." });
    assert.equal(feature.partyRadioSet({ on: false }, engine), true, 'a refused change started no wait');
  });

  it('locked: only the officers change it, and only they lock it', () => {
    server({ on: true, pick: PICK, at: Date.now(), locked: true, locked_by: 'Olga' });
    assert.equal(room().may, false);
    assert.equal(feature.partyRadioSet({ on: false }, engine), null);
    assert.equal(toasts.at(-1), 'Olga locked the radio.');
    assert.equal(feature.partyRadioLock(false, engine), null);
    assert.deepEqual(sent, []);
    row.lead = true;
    assert.equal(room().may, true);
    assert.equal(feature.partyRadioLock(false, engine), true);
    assert.deepEqual(sent, [['hall_radio_lock', { locked: false }]]);
  });

  it('the music the page is given starts where the room is, with the birthday radio\'s own player', () => {
    const { tracks } = music.themes.default;
    server({ on: true, pick: PICK, at: Date.now() - (MUSIC_LENGTHS[tracks[0]] + 12) * 1000 });
    const host = { ...engine, query: (name, ...a) => (name === 'partyRadio' ? feature.partyRadio(...a) : engine.query(name)) };
    const list = radioFeature.streetMusicOverride({ tsid: 'HALLCLUB_692' }, host);
    assert.deepEqual(list.tracks, tracks);
    assert.equal(list.start, 1);
    assert.ok(Math.abs(list.seek - 12) < 1, String(list.seek));
  });

  it('no dash and no old game name in its words', () => {
    const all = Object.values(HALL_RADIO_TEXT).map((t) => (typeof t === 'function' ? t('Ada') : t)).join('\n');
    assert.doesNotMatch(all, /[\u2013\u2014]|Glitch/);
  });
});

describe('I948: the site keeps its place and says who may lock it', { skip }, () => {
  let r;
  before(() => { r = runGuests('radio'); });

  it('a hall has one free, and it is nothing the hall holds', () => {
    assert.equal(r.view, true);
    assert.ok(!Object.keys(r.holdings).some((c) => c.includes('radio')));
  });

  it('decorators move it and put it away; a game from before it leaves it as it is', () => {
    assert.deepEqual([r.moved.status, r.moved.fixtures.radio, r.moved.fixtures.radioPlat, r.moved.fixtures.radioOff], [200, 900, 'front', undefined]);
    assert.equal(r.away.fixtures.radioOff, true);
    assert.deepEqual(r.older.fixtures, { vault: 300, cabinet: 460, radio: 900, radioPlat: 'front', radioOff: true });
    assert.deepEqual(r.olderNone.fixtures, { radio: 900, radioPlat: 'front', radioOff: true });
    assert.deepEqual([r.out.status, r.out.fixtures.radio, r.out.fixtures.radioOff, r.out.fixtures.radioPlat], [200, 1000, undefined, undefined]);
    assert.deepEqual(r.bad, Array(5).fill('groddle_hall_decor'));
  });

  it('a Steward moves it, and does not put it away or bring it out', () => {
    assert.equal(r.stewardOut.code, 'groddle_hall_arrange');
    assert.deepEqual([r.stewardMoves.status, r.stewardMoves.fixtures.radio], [200, 1100]);
    assert.equal(r.stewardAway.code, 'groddle_hall_arrange');
  });

  it('the signed groups list names the groups you are administrator or officer of', () => {
    assert.deepEqual(r.leads, { admin: { g: r.ids, o: r.ids }, officer: { g: r.ids, o: r.ids }, member: { g: r.ids, o: null } });
  });
});
