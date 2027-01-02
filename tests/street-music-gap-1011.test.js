/**
 * #1011 (a player, 384x748 Brave on a phone): a silent gap between two street music tracks. On
 * `ended` game.js startStreetTrack made the next track's <audio> element (streetMusicVoice) and its
 * file was fetched from nothing, so the music stopped until enough of it arrived.
 * Now the next track of the set (a hub's library, a Vine Radio playlist) is made and loads 20 s before
 * the current one ends (js/music-next.js), and a played element is kept for the library's next round
 * as SoundMaster.as kept its loaded tracks (onSoundComplete 632-637); on a phone one readied element
 * at most, none kept; nothing is made while the music may not play.
 * A fake audio clock drives the tracks: an element loads in LOAD_SEC once its src is set.
 * Run: node --test tests/street-music-gap-1011.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMusicNext, musicNextDue, nextTrackUrl, MUSIC_NEXT_LEAD_SEC } from '../public/js/music-next.js?v=5281ff08';
import { createMusicVoice } from '../public/js/music-voice.js?v=d911a770';

const root = join(import.meta.dirname, '..');
const LOAD_SEC = 3; // a phone's network for a library track's first seconds
const TRACK_SEC = 120;

/** The fake audio clock and the elements on it. */
function clock() {
  const c = { now: 0, made: [], dropped: [] };
  c.make = (url) => {
    const el = { src: url, readyState: 0, currentTime: 0, duration: TRACK_SEC, bornAt: c.now };
    c.made.push(el);
    return { url, el, node: {}, gain: {} };
  };
  c.drop = (item) => c.dropped.push(item.el);
  c.advance = (sec) => {
    c.now += sec;
    for (const el of c.made) if (c.now - el.bornAt >= LOAD_SEC) el.readyState = 4;
  };
  return c;
}

/**
 * The street music as game.js plays a set: each track from its start to its end, ticking the
 * readying 4 times a second (timeupdate); at its end the next comes from `take` or is made then.
 * Returns the silence before each next track could play (its load still to go).
 */
function playSet(next, c, { tracks, rounds = 1, allowed = true, onTick = () => {} }) {
  const list = { tracks, index: 0, loop: false };
  const gaps = [];
  let item = next.take(tracks[0]) || c.make(tracks[0]);
  c.advance(LOAD_SEC);
  for (let n = 0; n < tracks.length * rounds; n += 1) {
    item.el.currentTime = 0;
    for (let t = 0; t < TRACK_SEC; t += 0.25) {
      item.el.currentTime = t;
      next.tick({ list, duration: item.el.duration, time: t, allowed });
      onTick(next, item);
      c.advance(0.25);
    }
    next.keep(item);
    list.index = (list.index + 1) % tracks.length;
    item = next.take(tracks[list.index]) || c.make(tracks[list.index]);
    const wait = item.el.readyState >= 4 ? 0 : LOAD_SEC - (c.now - item.el.bornAt);
    gaps.push(wait);
    c.advance(wait);
  }
  return gaps;
}

describe('#1011: the next street track is ready when the one before ends', () => {
  it('due 20 s before the end, never for a stream or an unknown length', () => {
    assert.equal(MUSIC_NEXT_LEAD_SEC, 20);
    assert.equal(musicNextDue({ duration: 120, time: 99 }), false);
    assert.equal(musicNextDue({ duration: 120, time: 100 }), true);
    assert.equal(musicNextDue({ duration: Infinity, time: 100 }), false);
    assert.equal(musicNextDue({ duration: Number.NaN, time: 100 }), false);
    assert.equal(nextTrackUrl({ tracks: ['a', 'b'], index: 1 }), 'a', 'round to the first');
    assert.equal(nextTrackUrl({ tracks: ['a'], index: 0, loop: true }), '', 'a looped track has no next');
  });

  it('a phone: no gap between tracks, one readied element at most, none kept', () => {
    const c = clock();
    const next = createMusicNext({ make: c.make, drop: c.drop, keep: 0 });
    let most = 0;
    const gaps = playSet(next, c, {
      tracks: ['t1.mp3', 't2.mp3', 't3.mp3'],
      onTick: () => { most = Math.max(most, c.made.length - c.dropped.length - 1); },
    });
    assert.deepEqual(gaps, [0, 0, 0], 'before: each next track waited its whole load (3 s of silence)');
    assert.ok(most <= 1, `at most one element beside the playing one (${most})`);
    const firstReady = c.made[1].bornAt;
    assert.equal(firstReady, LOAD_SEC + TRACK_SEC - MUSIC_NEXT_LEAD_SEC, 'made 20 s before the end, not before');
    assert.equal(c.made.length, 4, 'every round makes its tracks again on a phone (none kept)');
    assert.deepEqual(next.state(), { prepared: null, kept: [] });
  });

  it('desktop: the second round of the library reuses the played elements (SoundMaster loaded)', () => {
    const c = clock();
    const next = createMusicNext({ make: c.make, drop: c.drop, keep: 4 });
    const gaps = playSet(next, c, { tracks: ['a.mp3', 'b.mp3', 'c.mp3'], rounds: 2 });
    assert.ok(gaps.every((g) => g === 0), `gapless (${gaps})`);
    assert.equal(c.made.length, 3, 'three tracks made once, round two plays them from the kept elements');
    assert.equal(c.dropped.length, 0);
  });

  it('nothing is made while the music may not play; clear lets every held element go', () => {
    const c = clock();
    const next = createMusicNext({ make: c.make, drop: c.drop, keep: 4 });
    playSet(next, c, { tracks: ['a.mp3', 'b.mp3'], allowed: false });
    assert.equal(c.made.length, 2, 'only the tracks played (made when they start), none ahead');
    next.prepare('x.mp3');
    next.keep(c.make('y.mp3'));
    next.clear();
    assert.deepEqual(next.state(), { prepared: null, kept: [] });
    assert.ok(c.dropped.some((el) => el.src === 'x.mp3') && c.dropped.some((el) => el.src === 'y.mp3'));
  });

  it('a readied track for another set goes when a different track starts (a new street\'s library)', () => {
    const c = clock();
    const next = createMusicNext({ make: c.make, drop: c.drop, keep: 0 });
    next.prepare('old-next.mp3');
    assert.equal(next.take('new-theme.mp3'), null);
    assert.deepEqual(c.dropped.map((el) => el.src), ['old-next.mp3']);
  });
});

describe('#1011: a played element is kept whole (js/music-voice.js release)', () => {
  it('stopped, paused, its src kept while its source node is disconnected and gain held at 0 (#1645)', () => {
    const log = [];
    const el = { src: 'a.mp3', pause() { log.push('pause'); }, removeAttribute() { log.push('src-dropped'); }, play() { return Promise.resolve(); } };
    const gain = { gain: { cancelScheduledValues() { log.push('cancel'); }, setValueAtTime(v) { log.push(`gain=${v}`); } }, disconnect() { log.push('gain.disconnect'); } };
    const node = { disconnect() { log.push('node.disconnect'); } };
    const voice = createMusicVoice({ url: 'a.mp3', el, node, gain, ctx: { currentTime: 5 }, win: null });
    const item = voice.release();
    assert.deepEqual(item, { url: 'a.mp3', el, node, gain });
    assert.equal(voice.stopped, true);
    assert.deepEqual(log, ['cancel', 'gain=0', 'node.disconnect', 'pause']);
    assert.equal(el.src, 'a.mp3');
    assert.equal(el.muted, true);
    assert.equal(voice.release(), null, 'once');
  });
});

describe('#1011: game.js plays the set through it', () => {
  const game = readFileSync(join(root, 'public/game.js'), 'utf8');
  it('streetMusicVoice takes a readied element before making one; the next is readied on timeupdate while allowed', () => {
    assert.match(game, /const made = streetMusicNext\.take\(url\) \|\| streetMusicSource\(url\);/);
    assert.match(game, /voice\.el\.addEventListener\('timeupdate', \(\) => \{[\s\S]*?streetMusicNext\.tick\(\{ list: ambientPlaylistState, duration: voice\.el\.duration, time: voice\.el\.currentTime, allowed: streetMusicAllowed\(\) && !audioHushed\(\) \}\);/);
  });
  it('the ended track is released and kept (or let go), the next one still starts', () => {
    assert.match(game, /const released = voice\.release\(\);\n\s*if \(released\) streetMusicNext\.keep\(released\);/);
    assert.match(game, /\(audio\.music !== null && audio\.music !== voice\)\) return;/);
  });
  it('none kept on a phone; the music going off clears them', () => {
    assert.match(game, /keep: TOUCH_PHONE \|\| LITE_MEMORY \? 0 : MUSIC_KEEP_MAX,/);
    assert.match(game, /\/\/ #1011: no music, no readied or kept elements either\.\n  if \(!allowed\) streetMusicNext\.clear\(\);/);
  });
});
