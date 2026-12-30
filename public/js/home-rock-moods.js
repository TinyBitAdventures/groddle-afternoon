/**
 * I1125 (Austin 2026-12-30): the home Magic Rock puts its book down to talk, reacts, and rests from its reading, with
 * Tiny Speck's own sheets for it (magic_rock_book_orangeBook, CC0; tools/home-rock-sheets.py). Until now it read on.
 *
 * items/magic_rock.js onIdle 785-811: read 10 s, readBreak 5 s (the book goes down, and it looks at you), readResume 1 s,
 * read. A talk is readTalk over the open book (387-406, 992-1001). Ours, since the source's rock sat up from its book only
 * where nobody else was talking to it: `react` for the day's iMG and for land you cultivated, with the book put away
 * (readEnd), then `talk` while the card stays open, then the book again (readStart).
 *
 * PURE: `step(now, { talking, react, still })` answers the state to draw. With `still` (reduced motion) it only changes pose.
 */

const DIR = 'assets/sprites/newxp/';
const band = (file, cols, frames) => Object.freeze({ path: `${DIR}${file}.webp`, fw: 75, fh: 86, cols, frames, foot: 67, speed: 0.4 });

/** The rock's sheets by state. `foot`: the rock's ground line in a cell; `loop` ones go round. `read` is cut in homes-feature.js. */
export const HOME_ROCK_SHEETS = Object.freeze({
  readBreak: band('rock_home_break', 8, 15),
  readTalk: Object.freeze({ ...band('rock_home_booktalk', 13, 89), loop: true }),
  readResume: band('rock_home_resume', 9, 18),
  readEnd: band('rock_home_end', 13, 13),
  react: band('rock_home_react', 9, 27),
  talk: Object.freeze({ ...band('rock_home_talk', 13, 90), loop: true }),
  readStart: band('rock_home_start', 8, 16),
});

/** onIdle's timers. */
export const READ_MS = 10000;
export const BREAK_MS = 5000;

/** How long a sheet takes once through, at its speed (frames a 60 Hz tick). */
export const clipMs = (state) => {
  const def = HOME_ROCK_SHEETS[state];
  return def ? Math.ceil((def.frames / def.speed / 60) * 1000) : 0;
};

/** One rock's moods: `state` is what to draw. */
export function createRockMoods(start = 0) {
  let state = 'read';
  let since = start;
  let reacting = false;
  const go = (next, now) => {
    state = next;
    since = now;
  };
  const next = (now, talking) => {
    const age = now - since;
    const done = age >= clipMs(state);
    if (state === 'read') {
      if (reacting) return 'readEnd';
      return talking || age >= READ_MS ? 'readBreak' : null;
    }
    if (state === 'readBreak') {
      if (!done) return null;
      if (reacting) return 'readResume';
      return talking ? 'readTalk' : age >= BREAK_MS ? 'readResume' : null;
    }
    if (state === 'readTalk') return reacting || !talking ? 'readResume' : null;
    if (state === 'readResume' || state === 'readStart') return done ? 'read' : null;
    if (state === 'readEnd') return done ? 'react' : null;
    if (state === 'react') {
      if (!done) return null;
      reacting = false;
      return talking ? 'talk' : 'readStart';
    }
    return reacting ? 'react' : talking ? null : 'readStart'; // talk
  };
  return {
    get state() {
      return state;
    },
    step(now, { talking = false, react = false, still = false } = {}) {
      if (react) reacting = true;
      if (still) {
        // Reduced motion: up from the book while it talks, back to it after; nothing in between moves.
        reacting = false;
        const pose = talking ? 'readTalk' : 'read';
        if (state !== pose) go(pose, now);
        return state;
      }
      const to = next(now, talking);
      if (to) go(to, now);
      return state;
    },
  };
}
