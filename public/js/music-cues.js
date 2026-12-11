/**
 * #1188 (root R6): a music cue stops the street music, and the street music comes back when it ends.
 *
 * Glitch's SoundMaster.playSound (glitch-client SoundMaster.as 264-277): music (announce_music,
 * is_music) or an exclusive sound (announce_sound is_exclusive: the Rube's song, the Conch) stopped
 * the hub's ambient set outright (ambientStop 568-583: pauseMusic fades each playing track out over
 * 1 s, then pauses it, 602-610) and paused a location's own music_file (music_id). When the cue ended,
 * onSoundComplete (612-645) resumed the music_file, or called ambientPlay (522-566), which resumed
 * the paused set track from where it had paused, fading in over AMBIENT_FADE_MS (1 s), unless other
 * music still played or the place had no ambient music. A sound effect that was neither left it alone.
 *
 * game.js engine.playCue takes a hold for each music cue from the moment it is asked for (so a room's
 * set never starts under a cue still loading) until the cue's source ends; syncStreetMusic asks
 * streetMusicStep what the street voice does.
 */

/** pauseMusic's fade out and ambientPlay's fade back in (AMBIENT_FADE_MS 1000, SoundMaster.as 31). */
export const CUE_STREET_FADE_SEC = 1;

/** Whether a cue stops the street music: music does; a recorded sound effect (`effect: true`) does not. */
export function cueStopsStreet(opts = {}) {
  return !opts.effect;
}

/**
 * The music cues holding the street music: take() when a cue is asked for, release(hold) when it
 * ends (or never starts). A cue that replaces another takes its hold before the other lets go, so
 * a room's looping cue started again (Esquibeth's waterfall every 110 s) never lets the street in.
 */
export function createCueHolds() {
  const holds = new Set();
  return {
    take() {
      const hold = Symbol('music cue');
      holds.add(hold);
      return hold;
    },
    /** True when this hold was still held. */
    release(hold) {
      return holds.delete(hold);
    },
    held() {
      return holds.size > 0;
    },
    get size() {
      return holds.size;
    },
  };
}

/**
 * What the street voice does now:
 * - 'stop': the music is not allowed (Mute, Music 0, other apps' music): it stops at once;
 * - 'pause': a music cue holds it: it fades out over CUE_STREET_FADE_SEC and its place is kept;
 * - 'start': nothing plays, the place has a set and is not a silent one: its track starts (from the
 *   kept place when it is the same track);
 * - 'none': leave it.
 * @param {{ allowed: boolean, held: boolean, hasVoice: boolean, voicePlaying: boolean, hasList: boolean, silent: boolean }} s
 */
export function streetMusicStep({ allowed, held, hasVoice, voicePlaying, hasList, silent }) {
  if (!allowed) return hasVoice ? 'stop' : 'none';
  if (held) return hasVoice ? 'pause' : 'none';
  if (voicePlaying || !hasList || silent) return 'none';
  return 'start';
}
