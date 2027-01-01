/**
 * #2261 (Austin 2026-12-31: "the common bumper sticker outlines"; "these icons on a small wood sign"): each kind of home
 * as one outline, on the sign by a front door (js/places-signpost.js, baked by tools/places-sign/build.mjs) and as
 * the pins of the map it opens (js/ui/places-map.js). Ours, drawn by hand in a box 60 x 58. No DOM.
 */
export const MARK_BOX = Object.freeze({ w: 60, h: 58 });

export const PLACE_MARKS = Object.freeze({
  house: 'M6 27L30 7L54 27M11 24V53H49V24M25 53V38H35V53M41 15V7H46V19M16 30H22V36H16ZM38 30H44V36H38Z',
  apartment: 'M15 53V12H43V53ZM11 12H47L43 5H15ZM22 20H27M33 20H37M22 28H27M33 28H37M22 36H27M33 36H37M25 53V44H34V53',
  treehouse: 'M26 53C27 45 27 40 25 34M36 53C34 45 34 40 36 34M14 30C4 28 5 15 15 15C16 5 32 2 36 9C47 4 57 14 50 22C55 30 46 34 41 31M19 34H43V22L31 14L19 22ZM28 34V27H34V34',
  model: 'M4 53V27L16 16L28 27V53ZM28 30H56V53H28M26 25L34 19H52L56 30M12 53V42H20V53M34 37H40M46 37H51M34 45H40M46 45H51M12.6 30A3.4 3.4 0 1 0 19.4 30A3.4 3.4 0 1 0 12.6 30',
  // A house on a Quarter block, its picket fence each side.
  lot: 'M13 25L30 8L47 25M17 22V53H43V22M25 53V39H35V53M25 25H35V32H25ZM3 53V41L6.5 37L10 41V53M10 46H17M50 53V41L53.5 37L57 41V53M43 46H50',
});

/** The outline of a kind of home; a house for one it does not know. */
export const markOf = (kind) => PLACE_MARKS[kind] || PLACE_MARKS.house;

/** The file of it on the sign, or 'wall' for the one over an apartment's door. */
export const markFile = (kind, on = 'mark') => `assets/ui/places/${on}-${Object.hasOwn(PLACE_MARKS, kind) ? kind : 'house'}.webp`;

/**
 * The sign as it stands on a street, against the sizes below (Austin 2026-12-31: "for the smaller house, maybe just a
 * shrinked down version"); the board hung under a treehouse's name plank, and the outlines over an apartment's door.
 */
export const SIGN_SCALE = 0.6;
export const HUNG_SCALE = 0.55;
export const OVER_DOOR = Object.freeze({ w: 19, h: 18.4, gap: 2.5, perRow: 6, lift: 9, arc: 0.0032 });

/** One outline on the sign and the gap between two. */
export const SIGN_MARK = Object.freeze({ w: 33, h: 32, gap: 4 });

/**
 * The sign's boards, street px. It grows with the homes: four to a row, then a second row and a third.
 * Each: how many outlines a row, how many rows, the picture's size (its foot is the middle of
 * its bottom edge), and the middle of the board up from the foot.
 */
export const SIGN_BOARDS = Object.freeze([
  Object.freeze({ id: '2', cols: 2, rows: 1, w: 112, h: 88, mid: 58 }),
  Object.freeze({ id: '3', cols: 3, rows: 1, w: 148, h: 88, mid: 58 }),
  Object.freeze({ id: '4', cols: 4, rows: 1, w: 184, h: 90, mid: 58 }),
  Object.freeze({ id: '6', cols: 3, rows: 2, w: 148, h: 124, mid: 76 }),
  Object.freeze({ id: '8', cols: 4, rows: 2, w: 184, h: 126, mid: 76 }),
  Object.freeze({ id: '12', cols: 4, rows: 3, w: 184, h: 162, mid: 94 }),
]);
/** The boards that hang: one row of up to six, then two. `h` has the cords over the board; `mid` is down from their top. */
export const HUNG_BOARDS = Object.freeze([2, 3, 4, 5, 6, 12].map((n) => {
  const [cols, rows] = [Math.min(6, n), Math.ceil(n / 6)];
  const tall = rows * 36 + 6;
  return Object.freeze({ id: `hung-${n}`, cols, rows, w: cols * 37 + 22, h: tall + 24, mid: 20 + tall / 2 });
}));
export const SIGN_TILT = -2.5;
export const boardFile = (id) => `assets/ui/places/board-${id}.webp`;

/** PURE: the board for n homes and where each outline's middle goes on it ({ x, y } from the board's middle). */
export function signLayout(n, boards = SIGN_BOARDS) {
  const board = boards.find((b) => b.cols * b.rows >= n) || boards[boards.length - 1];
  const shown = Math.min(n, board.cols * board.rows);
  const spots = Array.from({ length: shown }, (_, i) => {
    const row = Math.floor(i / board.cols);
    const inRow = Math.min(board.cols, shown - row * board.cols);
    return {
      x: (i % board.cols - (inRow - 1) / 2) * (SIGN_MARK.w + SIGN_MARK.gap),
      y: (row - (board.rows - 1) / 2) * (SIGN_MARK.h + 4),
    };
  });
  return { board, spots };
}

/** PURE: the outlines over an apartment's door for n homes, in rows along its arch ({ x, y, turn } up from its top, radians), and their box. */
export function overDoorLayout(n) {
  const O = OVER_DOOR;
  const shown = Math.min(n, O.perRow * 2);
  const rows = Math.ceil(shown / O.perRow);
  const first = Math.ceil(shown / rows);
  const spots = Array.from({ length: shown }, (_, i) => {
    const row = i < first ? 0 : 1;
    const inRow = row ? shown - first : first;
    const x = (i - row * first - (inRow - 1) / 2) * (O.w + O.gap);
    // The first row is the upper one.
    return { x, y: O.arc * x * x - O.h / 2 - (rows - 1 - row) * (O.h + 3), turn: Math.atan(2 * O.arc * x) };
  });
  return { spots, w: first * (O.w + O.gap), h: rows * (O.h + 3) };
}
