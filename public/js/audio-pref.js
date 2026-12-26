import { MUSIC_DEFAULT, musicLevelFromOld, sliderLevel } from './music-scale.js?v=57ff56b0';

/**
 * The player's mute choice, kept in this browser. Sound is on unless they
 * turned it off; storage can be missing or throw (private windows), which
 * reads as "not muted".
 */
export const AUDIO_MUTED_KEY = 'groddle.audio.muted';

export function loadMutedPreference(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(AUDIO_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMutedPreference(muted, storage = globalThis.localStorage) {
  try {
    storage?.setItem(AUDIO_MUTED_KEY, muted ? '1' : '0');
  } catch {
    /* the choice just won't be remembered */
  }
}

/**
 * The Sound popover's levels (the top bar, js/ui/topbar.js), 0 to 100 each, kept in this browser beside
 * the mute choice: effects scales the world's sounds, interface the buttons and fanfares (I784,
 * js/sound-groups.js), music the street music. AUDIO_DEFAULTS is the game's own mix. interface starts
 * where the one Effects slider was, so nothing changed for anyone until they moved one.
 *
 * Music has a longer scale since 2026-12-26 (js/music-scale.js) and a key of its own for it. The old key
 * is only ever read, and only while the new one is empty: a level can't be converted twice, and an older
 * open tab, which writes the old key, can't undo a level set here.
 */
export const AUDIO_LEVEL_KEYS = Object.freeze({ effects: 'groddle.audio.effects', interface: 'groddle.audio.interface', music: 'groddle.audio.music2' });
/** The music level on the old scale (100 was the game's own mix, and the top). */
export const OLD_MUSIC_KEY = 'groddle.audio.music';
export const AUDIO_DEFAULTS = Object.freeze({ effects: 100, interface: 100, music: MUSIC_DEFAULT });

/** A kept level of `kind`; anything odd is the game's own mix. */
const level = (v, kind) => sliderLevel(v, AUDIO_DEFAULTS[kind], kind === 'music' ? 10 : 1);

export function loadAudioLevels(storage = globalThis.localStorage) {
  const out = { ...AUDIO_DEFAULTS };
  for (const [kind, key] of Object.entries(AUDIO_LEVEL_KEYS)) {
    try {
      const kept = storage?.getItem(key) ?? null;
      if (kind === 'interface' && kept === null) out[kind] = out.effects;
      else if (kind === 'music' && kept === null) out[kind] = musicLevelFromOld(storage?.getItem(OLD_MUSIC_KEY));
      else out[kind] = level(kept, kind);
    } catch {
      /* storage blocked: the game's own mix */
    }
  }
  return out;
}

export function saveAudioLevel(kind, value, storage = globalThis.localStorage) {
  const key = AUDIO_LEVEL_KEYS[kind];
  if (!key) return;
  try {
    // The world's slider moves for the first time: the fanfares stay where the two were together.
    if (kind === 'effects' && (storage?.getItem(AUDIO_LEVEL_KEYS.interface) ?? null) === null) storage?.setItem(AUDIO_LEVEL_KEYS.interface, String(loadAudioLevels(storage).interface));
    storage?.setItem(key, String(level(value, kind)));
  } catch {
    /* the level just won't be remembered */
  }
}

/**
 * The level each channel goes back to when its name (Effects, Music) is clicked again after
 * turning it off (js/ui/topbar.js soundChannelToggle), kept in this browser. The old key held Music on
 * the old scale; it is read the same way as OLD_MUSIC_KEY.
 */
export const AUDIO_RESTORE_KEY = 'groddle.audio.restore2';
export const OLD_RESTORE_KEY = 'groddle.audio.restore';

export function loadAudioRestore(storage = globalThis.localStorage) {
  try {
    const kept = storage?.getItem(AUDIO_RESTORE_KEY) ?? null;
    const row = JSON.parse(kept ?? storage?.getItem(OLD_RESTORE_KEY) ?? '{}') || {};
    const out = {};
    for (const kind of Object.keys(AUDIO_LEVEL_KEYS)) {
      if (row[kind] != null) out[kind] = kind === 'music' && kept === null ? musicLevelFromOld(row[kind]) : level(row[kind], kind);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveAudioRestore(restore, storage = globalThis.localStorage) {
  try {
    storage?.setItem(AUDIO_RESTORE_KEY, JSON.stringify(restore || {}));
  } catch {
    /* the levels just won't be remembered */
  }
}

/**
 * G918 (#447): "Let other apps' music keep playing" (js/other-music.js, the Sound popover), kept in
 * this browser beside the other sound settings. Off unless the player turned it on.
 */
export const OTHER_MUSIC_KEY = 'groddle.audio.otherMusic';

export function loadOtherMusic(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(OTHER_MUSIC_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveOtherMusic(on, storage = globalThis.localStorage) {
  try {
    storage?.setItem(OTHER_MUSIC_KEY, on ? '1' : '0');
  } catch {
    /* the choice just won't be remembered */
  }
}

/**
 * #693: "Keep playing sound in the background" (js/background-sound.js, the Sound popover and
 * Preferences), kept in this browser beside the other sound settings. '1' on, '0' off; nothing
 * stored (or storage blocked) is null, which leaves the device's default (on for a computer, off
 * for a phone or tablet).
 */
export const BACKGROUND_SOUND_KEY = 'groddle.audio.background';

export function loadBackgroundSound(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem(BACKGROUND_SOUND_KEY);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

export function saveBackgroundSound(on, storage = globalThis.localStorage) {
  try {
    storage?.setItem(BACKGROUND_SOUND_KEY, on ? '1' : '0');
  } catch {
    /* the choice just won't be remembered */
  }
}
