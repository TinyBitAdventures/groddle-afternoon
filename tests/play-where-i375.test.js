/**
 * Play where I am (player idea I375, a player's report; Austin 2026-12-06). Ours: Glitch had no radio
 * a player could own. js/play-where.js holds the rules, features/vine-radio-feature.js sends the
 * owner's music and plays it for visitors, features/homes-feature.js keeps the choice with each radio,
 * the server's listen.go holds and hands it on (its own Go tests).
 *
 * 1. The choice: a third one on each radio, off by default, saved with the radio.
 * 2. The owner's payload: a track and a position only; '' at home, when quiet, or with no radio on it.
 * 3. A visitor: the same track at the same point, follows a change, falls back on "" (the server's word
 *    for offline, hidden, quiet or at home) to the radio's normal music; never a track title.
 * 4. "Hear street music instead" still wins.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  WHERE_DRIFT_MS,
  WHERE_MIN_GAP_MS,
  WHERE_PICK,
  WHERE_TEXT,
  createWhereSender,
  knownListenTracks,
  listenOffsetSec,
  listenTrackId,
  ownerListenTrack,
  ownerPayload,
  readListenNow,
  wherePlaylist,
} from '../public/js/play-where.js?v=c711f8d4';
import { HOUSE_RADIO_CLASS, SAME_AS_STREET, houseRadioPick, normalizeHouseRadio } from '../public/js/house-radio.js?v=d9cb3c50';
import { normalizeRadioState, pickOpen, radioPlaylist, radioSubtitle } from '../public/js/vine-radio.js?v=73986513';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=54c9b180';
import { createHomeDecorState } from '../public/js/home-decor.js?v=a4df433b';
import { homesFeature } from '../public/js/features/homes-feature.js?v=9e658a59';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=caa944f5';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const ambient = JSON.parse(read('public/assets/content/ambient-music.json'));
setAmbientMusicConfig(ambient);

const URALIA = 'assets/audio/sfx/AMBIENT_URALIA1.mp3';
const FIREBOG = 'assets/audio/sfx/AMBIENT_FIREBOGS2.mp3';
const row = (id, x = 330) => ({ id, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x, y: 590, plat: 'chair', facingRight: true, z: 1 });

/** A fake realtime socket: what was sent, and a way to deliver a server message. */
function fakeClient() {
  const sent = [];
  const handlers = {};
  return {
    sent,
    on(name, fn) { (handlers[name] ||= []).push(fn); return () => {}; },
    emit(name, msg) { for (const fn of handlers[name] || []) fn(msg); },
    send(kind, payload) { sent.push({ t: kind, ...payload }); return true; },
  };
}

/** An engine for the radio feature: multiplayer, somewhere (`tsid`), hearing `music`. */
function fakeEngine({ tsid = 'GA5SOMEWHERE', street = null, music = null, client = null, inHome = false, house = null } = {}) {
  const data = {};
  const lines = [];
  let refreshed = 0;
  return {
    data,
    lines,
    get refreshed() { return refreshed; },
    mode: 'multiplayer',
    started: true,
    streetTsid: tsid,
    street: street || { tsid },
    inv: {},
    pc: { currants: 0 },
    music,
    homeContext: () => ({ inHome, owned: true }),
    query(name, ...args) {
      if (name === 'realtimeClient') return client;
      if (name === 'homeRadioWhereOn') return homesFeature.homeRadioWhereOn();
      if (name === 'homeHouseRadio') return house;
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() { refreshed += 1; },
    streetMusicNow() { return this.music; },
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    say() {},
    save() {},
  };
}

const visitStreet = (pick = WHERE_PICK) => ({ tsid: 'MPH_42', homeRadio: { owner: 'Pip', ownerId: '42', state: { on: true, pick } } });
const houseVisitStreet = (pick = WHERE_PICK, street = { on: true, pick: 'region:76' }) => ({
  tsid: 'MPH_42_IN',
  houseRadio: { owner: 'Pip', ownerId: '42', house: { owned: true, on: true, pick }, street, streetOut: true },
});

afterEach(() => radioFeature._whereReset());

describe('1. the choice: a third one on each radio, off by default, saved with the radio', () => {
  it('the Vine Radio and the House Radio keep "where"; nothing starts on it', () => {
    assert.deepEqual(normalizeRadioState({ on: true, pick: WHERE_PICK }), { on: true, pick: WHERE_PICK });
    assert.equal(normalizeRadioState().pick, '');
    assert.equal(normalizeHouseRadio({ owned: true, pick: WHERE_PICK }).pick, WHERE_PICK);
    assert.equal(normalizeHouseRadio({ owned: true }).pick, SAME_AS_STREET);
    assert.equal(pickOpen(WHERE_PICK, {}), true, 'open to every owner');
    assert.equal(radioPlaylist(WHERE_PICK, { config: ambient }), null, 'no playlist of its own');
  });

  it('each radio keeps it in the save: street, house and apartment, round trip', () => {
    homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, count: 2, on: true, pick: WHERE_PICK }, placed: [row(1, 500)] }),
      cult: { radioOut: true, radio: { on: true, pick: WHERE_PICK } },
      apartment: { placed: [row(2)], houseRadio: { owned: true, on: true, pick: WHERE_PICK } },
    }, null);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.equal(saved.cult.radio.pick, WHERE_PICK);
    assert.equal(saved.decor.houseRadio.pick, WHERE_PICK);
    assert.equal(saved.apartment.houseRadio.pick, WHERE_PICK);
    homesFeature.restore(saved, null);
    assert.equal(homesFeature.homeRadioStreetState().state.pick, WHERE_PICK);
    assert.equal(homesFeature.homeHouseRadioState().state.pick, WHERE_PICK);
  });

  it('homeRadioWhereOn: a radio visitors can hear is on it (or a House Radio follows a Vine Radio on it)', () => {
    const home = (cult, house, apt) => homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, count: 2, on: true, pick: house }, placed: [row(1, 500)] }),
      cult,
      apartment: { placed: [row(2)], houseRadio: { owned: true, on: true, pick: apt } },
    }, null);
    home({ radioOut: true, radio: { on: true, pick: 'region:76' } }, SAME_AS_STREET, 'region:27');
    assert.equal(homesFeature.homeRadioWhereOn(), null, 'off by default');
    home({ radioOut: true, radio: { on: true, pick: WHERE_PICK } }, 'region:27', 'region:27');
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the Vine Radio');
    home({ radioOut: false, radio: { on: true, pick: WHERE_PICK } }, SAME_AS_STREET, 'region:27');
    assert.equal(homesFeature.homeRadioWhereOn(), null, 'put away: nobody hears it');
    home({ radioOut: true, radio: { on: true, pick: 'region:76' } }, WHERE_PICK, 'region:27');
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the house');
    home({ radioOut: true, radio: { on: true, pick: 'region:76' } }, 'region:27', WHERE_PICK);
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the apartment');
    home({ radioOut: true, radio: { on: true, pick: WHERE_PICK } }, SAME_AS_STREET, 'region:27');
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the house on Same as my street radio follows it');
  });

  it('the sheets offer it with the one plain line, and the House Radio\'s three choices', () => {
    assert.equal(WHERE_TEXT.name, 'Play where I am');
    assert.equal(WHERE_TEXT.line, "Visitors hear the music you're hearing, wherever you are. Your location isn't shown.");
    const src = read('public/js/features/vine-radio-feature.js');
    assert.match(src, /opt\(WHERE_PICK, WHERE_TEXT\.name, WHERE_TEXT\.line\)/);
    assert.match(src, /row\(engine, \{ pick: WHERE_PICK, name: WHERE_TEXT\.name, sub: WHERE_TEXT\.line \}\)/);
    for (const s of Object.values(WHERE_TEXT)) {
      const words = typeof s === 'function' ? s('Pip', 'Pip') : s;
      assert.ok(!/—/.test(words), 'no em dashes');
    }
  });
});

describe('2. the owner\'s payload: a track and a position, never where', () => {
  const away = { theme: 'uralia', url: URALIA, time: 12.5, playing: true };

  it('ownerListenTrack: a shipped track away from home with a radio on it; else nothing', () => {
    assert.equal(ownerListenTrack({ where: true, atHome: false, now: away }), URALIA);
    assert.equal(ownerListenTrack({ where: false, atHome: false, now: away }), '', 'no radio on it');
    assert.equal(ownerListenTrack({ where: true, atHome: true, now: away }), '', 'at home: they hear their own music');
    assert.equal(ownerListenTrack({ where: true, atHome: false, now: { ...away, theme: 'silence' } }), '', 'a quiet street');
    assert.equal(ownerListenTrack({ where: true, atHome: false, now: null }), '', 'no sound yet');
    assert.equal(listenTrackId('https://elsewhere/x.mp3'), '');
    assert.equal(listenTrackId(`${URALIA}?v=1`), URALIA);
  });

  it('ownerPayload carries only track and pos', () => {
    assert.deepEqual(Object.keys(ownerPayload(URALIA, 1234.4)).sort(), ['pos', 'track']);
    assert.deepEqual(ownerPayload(URALIA, 1234.4), { track: URALIA, pos: 1234 });
    assert.deepEqual(ownerPayload(''), { track: '' });
  });

  it('the sender: a new track, a drift, "" once; never two within the gap; again after a new socket', () => {
    const s = createWhereSender();
    assert.equal(s.update('', null, 0), null, 'nothing to say yet');
    assert.deepEqual(s.update(URALIA, 1000, 10_000), { track: URALIA, pos: 1000 });
    assert.equal(s.update(URALIA, 2000, 11_000), null, 'playing on in step');
    assert.equal(s.update(URALIA, null, 20_000), null, 'muted: counted on');
    assert.deepEqual(s.update(URALIA, 1000 + 10_000 + WHERE_DRIFT_MS + 500, 20_000), { track: URALIA, pos: 14_500 }, 'drifted');
    assert.equal(s.update(FIREBOG, 0, 20_000 + WHERE_MIN_GAP_MS - 1), null, 'too soon');
    assert.deepEqual(s.update(FIREBOG, 600, 20_000 + WHERE_MIN_GAP_MS + 100), { track: FIREBOG, pos: 600 });
    assert.deepEqual(s.update('', null, 30_000), { track: '' });
    assert.equal(s.update('', null, 40_000), null);
    s.reset();
    assert.deepEqual(s.update(FIREBOG, 5, 50_000), { track: FIREBOG, pos: 5 });
  });

  it('the owner\'s game sends listen_set with track and pos only, "" at home, never a street, region or tsid', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }), cult: { radioOut: true, radio: { on: true, pick: WHERE_PICK } } }, null);
    const client = fakeClient();
    const engine = fakeEngine({ tsid: 'GA5URALIASTREET', street: { tsid: 'GA5URALIASTREET', hubId: '51', hubName: 'Uralia' }, music: { theme: 'uralia', url: URALIA, time: 3, playing: true }, client });
    const t0 = Date.now();
    radioFeature._whereLook(engine, t0);
    assert.deepEqual(client.sent, [{ t: 'listen_set', track: URALIA, pos: 3000 }]);
    engine.music = { theme: 'firebog', url: FIREBOG, time: 0.2, playing: true };
    radioFeature._whereLook(engine, t0 + 500);
    assert.equal(client.sent.length, 1, 'not within the gap');
    radioFeature._whereLook(engine, t0 + 2000);
    engine.streetTsid = 'RH_HOME_EXT';
    engine.homeContext = () => ({ inHome: true, owned: true });
    radioFeature._whereLook(engine, t0 + 4000);
    for (const m of client.sent) {
      assert.deepEqual(Object.keys(m).filter((k) => !['t', 'track', 'pos'].includes(k)), [], JSON.stringify(m));
      assert.ok(!/GA5|Uralia\b|RH_HOME|hub|street|tsid|region/i.test(JSON.stringify(Object.values(m).filter((v) => v !== m.track))), JSON.stringify(m));
    }
    assert.ok(client.sent.some((m) => m.track === FIREBOG), 'the change');
    assert.equal(client.sent.at(-1).track, '', 'at home: nothing to follow');
    radioFeature._sync(engine);
    assert.equal(engine.data.radioWhereSent, '');
  });

  it('solo never sends, and a new socket (hello) sends again', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }), cult: { radioOut: true, radio: { on: true, pick: WHERE_PICK } } }, null);
    const client = fakeClient();
    const engine = fakeEngine({ music: { theme: 'uralia', url: URALIA, time: 1, playing: true }, client });
    const t0 = Date.now();
    engine.mode = 'solo';
    radioFeature._whereLook(engine, t0);
    assert.equal(client.sent.length, 0);
    engine.mode = 'multiplayer';
    radioFeature._whereLook(engine, t0 + 2000);
    assert.equal(client.sent.length, 1);
    client.emit('hello', {});
    radioFeature._whereLook(engine, t0 + 4000);
    assert.equal(client.sent.length, 2);
  });
});

describe('3. a visitor hears the owner\'s music at the same point, follows it, and falls back', () => {
  const msg = (track, at = 1_000_000, now = 1_030_000) => ({ t: 'listen_now', owner: 42, track, at, now });

  it('starts the track where the owner is in it (the server\'s now - at, plus the time since)', () => {
    const heard = readListenNow(msg(URALIA), 5000);
    assert.equal(listenOffsetSec(heard, 7000), 32);
    assert.equal(readListenNow(msg(''), 5000), null);
    assert.equal(readListenNow({ ...msg(URALIA), owner: 0 }, 5000), null);
    const known = knownListenTracks(ambient);
    assert.ok(known.has(URALIA) && known.has('assets/audio/ambient/Tubamaphone_1292397289.mp3'));
    assert.equal(wherePlaylist({ heard: { ...heard, track: 'assets/audio/sfx/NOT_MUSIC.mp3' }, owner: 'Pip', known }), null, 'only the game\'s music');
  });

  it('the street radio plays it, labelled "Playing where Pip is", with no track title anywhere', () => {
    const engine = fakeEngine({ tsid: 'MPH_42', street: visitStreet() });
    const t0 = Date.now();
    radioFeature._listenNow(engine, msg(URALIA, 1_000_000, 1_030_000), t0);
    const out = radioFeature.streetMusicOverride(visitStreet(), engine);
    assert.equal(out.key, `where:${URALIA}`);
    assert.deepEqual(out.tracks, [URALIA]);
    assert.equal(out.loop, true);
    assert.ok(out.seek >= 30 && out.seek < 31, `seek ${out.seek}`);
    const list = radioFeature._playlistFor(engine, visitStreet());
    assert.equal(list.label, 'Playing where Pip is');
    assert.equal(radioSubtitle(list), 'Playing where Pip is');
    assert.ok(!/Uralia|URALIA|library/i.test(list.label + radioSubtitle(list)));
    assert.equal(engine.data.radioWhere, `follow:${URALIA}`);
  });

  it('follows a change: a new key (game.js crossfades on a new theme), and asks the music again', () => {
    const engine = fakeEngine({ tsid: 'MPH_42', street: visitStreet() });
    radioFeature._listenNow(engine, msg(URALIA));
    const before = engine.refreshed;
    radioFeature._listenNow(engine, msg(FIREBOG, 2_000_000, 2_000_500));
    assert.equal(radioFeature.streetMusicOverride(visitStreet(), engine).key, `where:${FIREBOG}`);
    assert.ok(engine.refreshed > before || engine.data.radioWhere === `follow:${FIREBOG}`);
    // game.js: the seek reaches the new track, and a new radio key is a crossfade (STREET_TRACK_FADE_SEC).
    const game = read('public/game.js');
    assert.match(game, /seek: Math\.max\(0, Number\(radio\.seek\) \|\| 0\)/);
    assert.match(game, /startStreetTrack\(list\.tracks\[list\.start\], list\.loop, STREET_TRACK_FADE_SEC, outSec, list\.seek \|\| 0\);/);
    assert.match(game, /function startStreetTrack\(url, loop, fadeSec, outSec = STREET_TRACK_FADE_SEC, seekSec = 0\)/);
  });

  it('falls back on "" (offline, hidden, quiet or at home): the street radio to the street\'s own music', () => {
    const engine = fakeEngine({ tsid: 'MPH_42', street: visitStreet() });
    radioFeature._listenNow(engine, msg(URALIA));
    assert.ok(radioFeature.streetMusicOverride(visitStreet(), engine));
    radioFeature._listenNow(engine, msg(''));
    assert.equal(radioFeature.streetMusicOverride(visitStreet(), engine), null);
    assert.equal(engine.data.radioWhere, 'fallback');
    assert.deepEqual(radioFeature._whereHeard(), {});
    // Never heard anything (the owner's first word never came): the same.
    radioFeature._whereReset();
    assert.equal(radioFeature.streetMusicOverride(visitStreet(), engine), null);
  });

  it('a House Radio on it falls back to Same as my street radio', () => {
    const street = houseVisitStreet();
    const engine = fakeEngine({ tsid: 'MPH_42_IN', street });
    assert.equal(radioFeature.streetMusicOverride(street, engine).key, 'region:76', 'the street radio\'s music');
    radioFeature._listenNow(engine, msg(URALIA));
    assert.equal(radioFeature.streetMusicOverride(street, engine).key, `where:${URALIA}`);
    radioFeature._listenNow(engine, msg(''));
    assert.equal(radioFeature.streetMusicOverride(street, engine).key, 'region:76');
    // The street radio on it too, and nothing to follow: the house's own music.
    const both = houseVisitStreet(WHERE_PICK, { on: true, pick: WHERE_PICK });
    assert.equal(radioFeature.streetMusicOverride(both, fakeEngine({ tsid: 'MPH_42_IN', street: both })), null);
    // Same as my street radio while the street radio is on it: follows the owner too.
    const same = houseVisitStreet(SAME_AS_STREET, { on: true, pick: WHERE_PICK });
    radioFeature._listenNow(engine, msg(FIREBOG));
    assert.deepEqual(houseRadioPick({ house: same.houseRadio.house, placed: true, street: same.houseRadio.street, streetOut: true }), { pick: WHERE_PICK, same: true });
    assert.equal(radioFeature.streetMusicOverride(same, fakeEngine({ tsid: 'MPH_42_IN', street: same })).key, `where:${FIREBOG}`);
  });

  it('another owner\'s word never plays here', () => {
    const engine = fakeEngine({ tsid: 'MPH_42', street: visitStreet() });
    radioFeature._listenNow(engine, { ...msg(URALIA), owner: 43 });
    assert.equal(radioFeature.streetMusicOverride(visitStreet(), engine), null);
  });

  it('the owner at home hears their own radio\'s normal music (no feedback loop)', () => {
    // Their own Vine Radio on it: the street style music; their House Radio on it: Same as my street radio.
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }), cult: { radioOut: true, radio: { on: true, pick: WHERE_PICK } } }, null);
    const house = { state: { owned: true, on: true, pick: WHERE_PICK }, owned: true, placed: true, here: true, tower: false, street: { on: true, pick: 'region:76' }, streetOut: true, piece: null };
    const engine = fakeEngine({ tsid: 'RH_HOME_INT', inHome: true, house });
    radioFeature._listenNow(engine, msg(URALIA));
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, engine).key, 'region:76');
  });
});

describe('4. "Hear street music instead" still wins', () => {
  it('a visitor who opted out hears the street\'s own music, and back to the owner\'s on Hear the radio', () => {
    const street = visitStreet();
    const engine = fakeEngine({ tsid: 'MPH_42', street });
    radioFeature.homeRadioVisit({ owner: 42, name: 'Pip', room: 'street', radio: null, quiet: true }, engine);
    radioFeature._listenNow(engine, { t: 'listen_now', owner: 42, track: URALIA, at: 1, now: 2 });
    assert.ok(radioFeature.streetMusicOverride(street, engine));
    radioFeature._verb(engine, 'radio_optout');
    assert.equal(radioFeature.streetMusicOverride(street, engine), null);
    radioFeature._verb(engine, 'radio_optin');
    assert.equal(radioFeature.streetMusicOverride(street, engine).key, `where:${URALIA}`);
  });
});
