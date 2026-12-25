/**
 * #1645 (bandits) — Root R25: Double music on macOS Safari / desktop.
 * - Pooled `<audio>` elements stayed connected to the Web Audio graph after `voice.release()` without
 *   aborting pending listeners (`timeupdate`/`ended`/`loadedmetadata`), and an in-flight `el.play()`
 *   promise could resolve after `release()`/`stop()`.
 * - `playCue` and `playMusicblockAudio` used separate async cancellation tokens (`cuePlayToken` vs
 *   `musicblockPlayToken`) so two tracks could race and play simultaneously.
 *
 * Run: node --test tests/music-double-1645.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMusicVoice } from '../public/js/music-voice.js?v=dad23f31';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function makeFakeElement(src, playDef = null) {
  const et = new EventTarget();
  const log = [];
  const el = Object.assign(et, {
    src,
    paused: true,
    muted: false,
    loop: true,
    currentTime: 5,
    readyState: 4,
    _trackListeners: null,
    _loopListener: null,
    play() {
      log.push('play');
      if (playDef) {
        return playDef.promise.then(() => {
          this.paused = false;
        });
      }
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      log.push('pause');
      this.paused = true;
    },
    removeAttribute(k) {
      if (k === 'src') {
        this.src = '';
        log.push('src-dropped');
      }
    },
    load() { log.push('load'); },
  });
  return { el, log };
}

describe('#1645 music-voice.js released pooled element cannot resume, listen, or bleed', () => {
  it('release() disconnects source node, mutes, pauses, clears loop, zeroes gain, and aborts all track/loop listeners', () => {
    const { el, log } = makeFakeElement('track1.mp3');
    let trackEvents = 0;
    let loopEvents = 0;
    const trackAC = new AbortController();
    const loopAC = new AbortController();
    el._trackListeners = trackAC;
    el._loopListener = loopAC;
    el.addEventListener('timeupdate', () => { trackEvents += 1; }, { signal: trackAC.signal });
    el.addEventListener('ended', () => { trackEvents += 1; }, { signal: trackAC.signal });
    el.addEventListener('loadedmetadata', () => { loopEvents += 1; }, { signal: loopAC.signal });

    let connected = true;
    const node = {
      connect() { connected = true; log.push('node.connect'); },
      disconnect() { connected = false; log.push('node.disconnect'); },
    };
    const param = { value: 0.26, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; } };
    const gain = { gain: param, disconnect() { log.push('gain.disconnect'); } };
    const voice = createMusicVoice({ url: 'track1.mp3', el, node, gain, ctx: { currentTime: 10 }, win: null });

    voice.play();
    assert.equal(el.paused, false);
    assert.equal(el.muted, false);

    const released = voice.release();
    assert.ok(released);
    assert.equal(connected, false, 'MediaElementSource disconnected from Web Audio graph while pooled');
    assert.equal(el.muted, true, 'element muted while pooled');
    assert.equal(el.loop, false, 'loop cleared while pooled');
    assert.equal(el.paused, true, 'element paused while pooled');
    assert.equal(param.value, 0, 'gain held at 0');
    assert.equal(trackAC.signal.aborted, true, 'track listeners aborted on release');
    assert.equal(loopAC.signal.aborted, true, 'loop listener aborted on release');

    // Firing events on the pooled element after release must be a no-op.
    el.dispatchEvent(new Event('timeupdate'));
    el.dispatchEvent(new Event('ended'));
    el.dispatchEvent(new Event('loadedmetadata'));
    assert.equal(trackEvents, 0);
    assert.equal(loopEvents, 0);
    assert.equal(voice.play(), false, 'released voice refuses play()');
  });

  it('a pending el.play() promise that resolves AFTER release() or stop() immediately re-pauses and mutes', async () => {
    const playDef = deferred();
    const { el } = makeFakeElement('safari.mp3', playDef);
    const param = { value: 0.26, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; } };
    const gain = { gain: param, disconnect() {} };
    const node = { disconnect() {} };
    const voice = createMusicVoice({ url: 'safari.mp3', el, node, gain, ctx: { currentTime: 2 }, win: null });

    voice.play();
    voice.release();
    assert.equal(el.paused, true);

    // Safari resolves the earlier play() promise asynchronously after release():
    playDef.resolve();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(el.paused, true, 'stale play() resolution immediately re-paused');
    assert.equal(el.muted, true, 'stale play() resolution stays muted');
    assert.equal(param.value, 0, 'gain stays 0');
  });
});

describe('#1645 unified async cancellation between playCue and playMusicblockAudio + pooled reconnect', () => {
  it('simulates racing playCue and playMusicblockAudio so only the latest starter can ever play', async () => {
    // Reproduces the exact synchronized token protocol in game.js.
    let musicblockPlayToken = 0;
    let cuePlayToken = 0;
    const playing = [];
    const decodes = new Map();

    async function startCue(id) {
      if (cuePlayToken < musicblockPlayToken) cuePlayToken = musicblockPlayToken;
      const token = ++cuePlayToken;
      musicblockPlayToken = token;
      await decodes.get(id).promise;
      if (token !== cuePlayToken) return false;
      playing.push(`cue:${id}`);
      return true;
    }

    async function startBlock(id) {
      if (musicblockPlayToken < cuePlayToken) musicblockPlayToken = cuePlayToken;
      const token = ++musicblockPlayToken;
      cuePlayToken = token;
      await decodes.get(id).promise;
      if (token !== musicblockPlayToken) return false;
      playing.push(`block:${id}`);
      return true;
    }

    // Cue A starts, Musicblock B starts before A decodes, B finishes first, then A finishes:
    decodes.set('A', deferred());
    decodes.set('B', deferred());
    const pA = startCue('A');
    const pB = startBlock('B');
    decodes.get('B').resolve();
    decodes.get('A').resolve();
    const [okA, okB] = await Promise.all([pA, pB]);
    assert.equal(okA, false, 'stale cue A cancelled by newer musicblock B');
    assert.equal(okB, true, 'newer musicblock B plays');
    assert.deepEqual(playing, ['block:B']);

    // Reverse race: Musicblock C starts, Cue D starts before C decodes, C finishes AFTER D:
    playing.length = 0;
    decodes.set('C', deferred());
    decodes.set('D', deferred());
    const pC = startBlock('C');
    const pD = startCue('D');
    decodes.get('D').resolve();
    decodes.get('C').resolve();
    const [okC, okD] = await Promise.all([pC, pD]);
    assert.equal(okC, false, 'stale musicblock C cancelled by newer cue D');
    assert.equal(okD, true, 'newer cue D plays');
    assert.deepEqual(playing, ['cue:D']);
  });

  it('game.js unifies cuePlayToken and musicblockPlayToken, sequences streetTrackToken, and reconnects pooled nodes', () => {
    const mb = game.slice(game.indexOf('async function playMusicblockAudio('), game.indexOf('let crabBleedPlayToken'));
    assert.match(mb, /if \(musicblockPlayToken < cuePlayToken\) musicblockPlayToken = cuePlayToken;\n\s*const token = \+\+musicblockPlayToken;\n\s*cuePlayToken = token;/);
    assert.match(mb, /else previousGain\?\.disconnect\?\.\(\);/);

    const cue = game.slice(game.indexOf('  async playCue(url, {'), game.indexOf('  npcGlitch('));
    assert.match(cue, /if \(cuePlayToken < musicblockPlayToken\) cuePlayToken = musicblockPlayToken;\n\s*const token = \+\+cuePlayToken;\n\s*musicblockPlayToken = token;/);

    const voiceFn = game.slice(game.indexOf('function streetMusicVoice('), game.indexOf('function streetMusicSource('));
    assert.match(voiceFn, /node\?\.connect\?\.\(gain\)/, 'reconnects pooled source node on reuse');
    assert.match(voiceFn, /el\.muted = false/, 'unmutes pooled element on reuse');
    assert.match(voiceFn, /el\._loopListener\?\.abort\?\.\(\)/, 'aborts stale loop metadata listener');
    assert.match(voiceFn, /trackToken !== streetTrackToken/, 'guards async buffer handover with streetTrackToken');

    const srcFn = game.slice(game.indexOf('function streetMusicSource('), game.indexOf('const STREET_LOOP_BUFFER_MAX_SEC'));
    assert.match(srcFn, /el\.muted = true;/, 'preloaded element starts muted until played');

    const startFn = game.slice(game.indexOf('function startStreetTrack('), game.indexOf('const audioLevels ='));
    assert.match(startFn, /const trackToken = \+\+streetTrackToken;/);
    assert.match(startFn, /trackToken !== streetTrackToken \|\| ambientPlaylistState !== list/);
  });
});
