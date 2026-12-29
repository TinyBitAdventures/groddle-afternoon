/**
 * Public-street spinnable Letter Block (W265 / I322, items/letter_block.js).
 *
 * Pure helpers for reading, cycling and rendering Tiny Speck's CC0 wooden
 * Letter Blocks (A, B, E, M, S, T; assets/sprites/quests/four-letter/letter-block-<L>.webp)
 * when dropped onto any public or home street.
 */

export const LETTER_BLOCK_CLASS = 'letter_block';
/** items/letter_block.js 34: default letters A,B,E,M,S,T (all six have CC0 SWF art). */
export const LETTER_BLOCK_LETTERS = Object.freeze(['A', 'B', 'E', 'M', 'S', 'T']);
/** items/letter_block.js 187: verbatim Spin verb tooltip. */
export const LETTER_BLOCK_SPIN_TOOLTIP = 'Click to spin this letter block and see what you get!';
/** assets/sprites/quests/four-letter/letter-block-<L>.webp: two 139x197 frames side by side. */
export const LETTER_BLOCK_FRAME = Object.freeze({ w: 139, h: 197, scale: 0.85 });

const TAG_PREFIX = 'letter:';

/** Normalize any letter string to one of LETTER_BLOCK_LETTERS (default 'A'). */
export function normalizeBlockLetter(letter) {
  const c = String(letter || '').trim().toUpperCase().slice(0, 1);
  return LETTER_BLOCK_LETTERS.includes(c) ? c : LETTER_BLOCK_LETTERS[0];
}

/** Extract the stored letter from a dropped stack's tags array (e.g. ['letter:M']). */
export function blockLetterFromTags(tags) {
  if (!Array.isArray(tags)) return LETTER_BLOCK_LETTERS[0];
  for (const t of tags) {
    if (typeof t === 'string' && t.startsWith(TAG_PREFIX)) {
      return normalizeBlockLetter(t.slice(TAG_PREFIX.length));
    }
  }
  return LETTER_BLOCK_LETTERS[0];
}

/** Write a letter tag into a copy of tags (replacing any prior letter: tag). */
export function withBlockLetterTag(tags, letter) {
  const next = normalizeBlockLetter(letter);
  const rest = Array.isArray(tags) ? tags.filter((t) => !(typeof t === 'string' && t.startsWith(TAG_PREFIX))) : [];
  return [`${TAG_PREFIX}${next}`, ...rest];
}

/** items/letter_block.js nextLetter: advance one step through A, B, E, M, S, T, wrapping. */
export function nextBlockLetter(letter) {
  const cur = normalizeBlockLetter(letter);
  const idx = LETTER_BLOCK_LETTERS.indexOf(cur);
  return LETTER_BLOCK_LETTERS[(idx + 1) % LETTER_BLOCK_LETTERS.length];
}

/** CC0 sprite sheet URL for the given letter block face. */
export function letterBlockSheetUrl(letter) {
  return `assets/sprites/quests/four-letter/letter-block-${normalizeBlockLetter(letter)}.webp`;
}

/** Spin verb row for a dropped letter_block target on a street (items/letter_block.js 180-195). */
export function groundSpinVerb() {
  return {
    id: 'spin',
    label: 'Spin',
    sort: 50,
    tooltip: LETTER_BLOCK_SPIN_TOOLTIP,
    enabled: true,
    reason: '',
  };
}
