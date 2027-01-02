/**
 * The street music voice (game.js streetMusicVoice builds its element, source node and gain): one
 * track that plays as exactly ONE copy.
 *
 * A track streams from an <audio> element through a MediaElementSource into the music bus. A short
 * loop (60 s or less) hands over to a decoded AudioBuffer once it has one, because an element's loop
 * leaves a gap at the seam. #504 (root R25): the hand-over only paused the element, once; Safari
 * may ignore or undo that pause (a pause during a pending play(), a resume after an interruption),
 * and then the element and the buffer played the track together, almost in step. So the hand-over
 * takes the element out for good: its node is disconnected from the gain and its src dropped
 * (which also aborts a pending play()), and play() on a handed-over voice does nothing: the buffer
 * runs on the AudioContext, so resuming the context brings it back (js/audio-resume.js).
 */

import { holdGain } from './audio-buses.js?v=16d53112';

/**
 * el: the <audio> element; node: its MediaElementSource (connected to gain); gain: the voice's
 * GainNode; ctx: the AudioContext; win: where the autoplay retry listens (window).
 */
export function createMusicVoice({ url, el, node, gain, ctx, win = globalThis.window }) {
  let retries = [];
  let stopTimer = null;
  let tornDown = false;
  function clearRetries() {
    for (const retry of retries) {
      for (const type of ['pointerdown', 'keydown', 'touchend']) {
        win?.removeEventListener?.(type, retry, { capture: true });
      }
    }
    retries = [];
  }
  function teardown() {
    if (stopTimer !== null) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (tornDown) return;
    tornDown = true;
    clearRetries();
    silence();
    try {
      if (voice.looper) {
        voice.looper.onended = null;
        voice.looper.stop();
        voice.looper.buffer = null;
      }
    } catch { /* ended */ }
    try { gain.disconnect(); } catch { /* */ }
    try { voice.onTeardown?.(); } catch { /* */ }
  }
  const voice = {
    url,
    el,
    gain,
    stopped: false,
    /** Optional hook invoked once when this voice tears down or releases (game.js liveVoices). */
    onTeardown: null,
    /** The decoded loop that took over from the element (#504), or null. */
    looper: null,
    /** The looper's start: ctx time and offset into the buffer, for time(). */
    loopFrom: null,
    /** Plays the element: only while the voice streams (never stopped, never handed over). */
    play() {
      if (voice.stopped || voice.looper) return false;
      try { el.muted = false; } catch { /* */ }
      const silenceIfStale = () => {
        // #1645: if stop()/handOver()/release() ran while el.play() was in flight on Safari,
        // re-pause and silence immediately so the stale promise never leaves two tracks playing.
        if (voice.stopped || voice.looper) {
          try { el.muted = true; } catch { /* */ }
          try { el.pause(); } catch { /* */ }
          if (gain?.gain) holdGain(gain.gain, 0, ctx);
        }
      };
      const started = el.play();
      // Autoplay refused before the first click or key: start on the next one.
      started?.then?.(silenceIfStale, () => {
        if (voice.stopped || voice.looper) return;
        const retry = () => {
          clearRetries();
          if (!voice.stopped && !voice.looper && el.paused) {
            try { el.muted = false; } catch { /* */ }
            el.play()?.then?.(silenceIfStale, () => {});
          }
        };
        retries.push(retry);
        // A tap on an iPhone is a gesture when it ends (touchend), not when it starts.
        for (const type of ['pointerdown', 'keydown', 'touchend']) win?.addEventListener?.(type, retry, { once: true, capture: true });
      });
      return true;
    },
    /**
     * #504: the buffer takes over at the element's point and the element goes for good. False when
     * the voice is stopped, already handed over, or the AudioContext is not running (#2238: never
     * tear down a working <audio> stream onto a suspended/interrupted context).
     */
    handOver(buffer, { loop = true, onEnded = null } = {}) {
      if (voice.stopped || voice.looper || !buffer) return false;
      if (ctx?.state && ctx.state !== 'running') return false;
      clearRetries();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = Boolean(loop);
      src.connect(gain);
      const rawOffset = Math.max(0, el.currentTime || 0);
      const offset = src.loop ? rawOffset % buffer.duration : Math.min(rawOffset, Math.max(0, buffer.duration - 0.05));
      if (!src.loop && typeof onEnded === 'function') {
        src.onended = () => {
          src.onended = null;
          src.buffer = null;
          if (!voice.stopped) onEnded();
        };
      }
      src.start(0, offset);
      voice.looper = src;
      voice.loopFrom = { at: ctx.currentTime, offset, loop: src.loop };
      silence();
      return true;
    },
    /** Where the track is, in seconds (the looper's place once it has taken over). */
    time() {
      if (voice.looper && voice.loopFrom) {
        const d = voice.looper.buffer?.duration || 0;
        const t = voice.loopFrom.offset + Math.max(0, ctx.currentTime - voice.loopFrom.at);
        return voice.loopFrom.loop && d > 0 ? t % d : (d > 0 ? Math.min(t, d) : t);
      }
      return el.currentTime || 0;
    },
    /**
     * #1011 / #1645: a track that played to its end, kept whole for a later round (js/music-next.js):
     * the voice is done (stopped), pending listeners are aborted, its gain is held at 0, its source
     * node is disconnected from the Web Audio graph, and the element is muted/paused so Safari can
     * never resume or bleed it while pooled (streetMusicVoice reconnects node->gain on reuse).
     * Null for a voice already stopped or handed over (a short loop, never kept).
     */
    release() {
      if (voice.stopped || voice.looper) return null;
      voice.stopped = true;
      tornDown = true;
      if (stopTimer !== null) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      clearRetries();
      try { el?._trackListeners?.abort?.(); } catch { /* */ }
      try { el?._loopListener?.abort?.(); } catch { /* */ }
      if (gain?.gain) holdGain(gain.gain, 0, ctx);
      try { node?.disconnect?.(); } catch { /* already */ }
      try { el.muted = true; } catch { /* */ }
      try { el.loop = false; } catch { /* */ }
      try { el.pause(); } catch { /* */ }
      try { voice.onTeardown?.(); } catch { /* */ }
      return { url, el, node, gain };
    },
    stop(afterSec = 0) {
      voice.stopped = true;
      clearRetries();
      if (tornDown) return;
      if (!(afterSec > 0)) {
        teardown();
        return;
      }
      if (stopTimer !== null) clearTimeout(stopTimer);
      stopTimer = setTimeout(teardown, afterSec * 1000);
    },
  };
  function silence() {
    try { el?._trackListeners?.abort?.(); } catch { /* */ }
    try { el?._loopListener?.abort?.(); } catch { /* */ }
    try { node?.disconnect(); } catch { /* already */ }
    try { el.muted = true; } catch { /* */ }
    try { el.loop = false; } catch { /* */ }
    try { el.pause(); } catch { /* */ }
    el.removeAttribute?.('src');
    try { el.load?.(); } catch { /* */ }
  }
  return voice;
}
