/**
 * #2238 (iPhone Safari 17+): ~1-2s audio snippet played on each street then faded out when
 * #2020's handOver() tore down the streaming <audio> element.
 *
 * Two causes fixed:
 *   1. other-music.js applyAudioSession(false) requested 'auto', which promotes to Playback while
 *      <audio> streams and drops back to Ambient once only Web Audio remains — muting both music
 *      and SFX under the hardware Silent switch. Now requests 'playback' when otherMusic is off
 *      (and keeps 'ambient' when otherMusic is on).
 *   2. music-voice.js handOver() tore down the streaming <audio> element even if ctx.state was
 *      'suspended' or 'interrupted'. Now returns false and leaves <audio> intact unless ctx.state
 *      is 'running' (or absent in minimal mocks).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyAudioSession } from '../public/js/other-music.js?v=5758c002';
import { createMusicVoice } from '../public/js/music-voice.js?v=de904e14';

function makeRig({ ctxState = 'running' } = {}) {
  const log = [];
  const el = {
    paused: true,
    ended: false,
    muted: false,
    loop: true,
    currentTime: 1.5,
    src: 'groddle.mp3',
    play() {
      log.push('el.play');
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      log.push('el.pause');
      this.paused = true;
    },
    removeAttribute(k) {
      if (k === 'src') {
        this.src = '';
        log.push('el.src-dropped');
      }
    },
    load() {
      log.push('el.load');
    },
  };
  const node = { disconnect() { log.push('node.disconnect'); } };
  const gain = { disconnect() { log.push('gain.disconnect'); } };
  const ctx = {
    state: ctxState,
    currentTime: 10,
    createBufferSource() {
      log.push('ctx.createBufferSource');
      return {
        buffer: null,
        loop: false,
        started: null,
        connect() { log.push('buffer.connect'); },
        start(at, offset) { this.started = { at, offset }; log.push('buffer.start'); },
        stop() { log.push('buffer.stop'); },
      };
    },
  };
  const win = { addEventListener() {}, removeEventListener() {} };
  const voice = createMusicVoice({ url: 'groddle.mp3', el, node, gain, ctx, win });
  return { voice, el, node, gain, ctx, log };
}

describe('#2238 iOS audio session & handOver guard', () => {
  it('applyAudioSession sets playback when otherMusic is false and ambient when true', () => {
    const nav = { audioSession: { type: 'auto' } };
    assert.equal(applyAudioSession(false, nav), 'playback');
    assert.equal(nav.audioSession.type, 'playback');

    assert.equal(applyAudioSession(true, nav), 'ambient');
    assert.equal(nav.audioSession.type, 'ambient');

    assert.equal(applyAudioSession(false, nav), 'playback');
    assert.equal(nav.audioSession.type, 'playback');
  });

  it('handOver returns false and leaves <audio> intact when ctx.state is suspended', () => {
    const { voice, el, log } = makeRig({ ctxState: 'suspended' });
    voice.play();
    log.length = 0;

    assert.equal(voice.handOver({ duration: 120 }, { loop: false }), false);
    assert.equal(voice.looper, null);
    assert.equal(el.paused, false);
    assert.equal(el.muted, false);
    assert.equal(el.src, 'groddle.mp3');
    assert.deepEqual(log, []);
  });

  it('handOver returns false and leaves <audio> intact when ctx.state is interrupted', () => {
    const { voice, el, log } = makeRig({ ctxState: 'interrupted' });
    voice.play();
    log.length = 0;

    assert.equal(voice.handOver({ duration: 120 }, { loop: false }), false);
    assert.equal(voice.looper, null);
    assert.equal(el.paused, false);
    assert.equal(el.muted, false);
    assert.equal(el.src, 'groddle.mp3');
    assert.deepEqual(log, []);
  });

  it('handOver succeeds and silences <audio> once ctx.state is running', () => {
    const { voice, el, ctx, log } = makeRig({ ctxState: 'suspended' });
    voice.play();
    assert.equal(voice.handOver({ duration: 120 }, { loop: false }), false);

    ctx.state = 'running';
    log.length = 0;
    assert.equal(voice.handOver({ duration: 120 }, { loop: false }), true);
    assert.ok(voice.looper);
    assert.equal(voice.looper.started.offset, 1.5);
    assert.equal(el.paused, true);
    assert.equal(el.muted, true);
    assert.equal(el.src, '');
    assert.ok(log.includes('ctx.createBufferSource'));
    assert.ok(log.includes('buffer.start'));
    assert.ok(log.includes('node.disconnect'));
    assert.ok(log.includes('el.src-dropped'));
  });
});
