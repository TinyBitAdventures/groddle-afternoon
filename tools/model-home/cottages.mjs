/**
 * A Groddle Meadow cottage's layout: its size's shell (layouts/cottage-<size>.json, where HOUSE stands for the house) with
 * one style's row of cottage-styles.json in it. Glitch drew each house, furniture and all, as one deco, so a style is:
 *
 *   deco       the house, set flush with the street's right end (its left edge is the shell's `house`)
 *   glass      its windows, where a mountain and pines stand behind the glass, as Glitch had them
 *   furniture  the storage and shelf every old house had (scenery), and a loose piece where a room had nowhere to sit
 *   seats      what is sat on in the painted art: { kind, x, y the seat, b its foot, w, label, face? } (js/deco-seats.js paintedDeco)
 *   (the shell's `front` is what the cut at the front of every house of its size leaves nearer than the walk line: the roof's
 *   edge and the two wall ends, [x, y, w, h] in house px, drawn again in the front layer so people pass behind them)
 *   why        what it was and what is guessed, added to the shell's
 *
 * x in a style is in the house's own px (0 its left edge), so a row can be measured on the deco alone. PURE.
 */
/** How wide a street is seen at on a laptop, px. */
const VIEW = 1280;
/**
 * Where a far piece goes, in picture px, to stand in the window at x while you stand by that window: a far layer slides
 * against the house as you walk, and at the street's right end it is well off the whole-street picture's place.
 */
function seenThrough(shell, g, x) {
  const [W] = shell.size;
  const k = shell.layers.find((l) => l.g === g).w / W;
  const camera = Math.min(W - VIEW, Math.max(0, x - VIEW / 2));
  return Math.round((x - camera + (camera * (k * W - VIEW)) / (W - VIEW)) / k);
}

export function cottageLayout(shell, style) {
  const at = (row) => ({ ...row, x: row.x + shell.house });
  const inGlass = (g, n, b, w, h) => style.glass.map(at).map((q) => ({ n, g, x: seenThrough(shell, g, q.x), b: q.b + b, w: w(q), h: q.h * h }));
  const behind = {
    L2: inGlass('L2', 'groddle_mountain_cut1', 0, (q) => q.w * 1.6, 0.75),
    L1: inGlass('L1', 'corey3_tree_pineCluster3', 6, (q) => Math.max(q.w * 1.9, 220), 0.45),
  };
  const house = shell.decos.find((d) => d.n === 'HOUSE');
  const front = shell.front.map((crop) => ({ n: style.deco, g: 'mp', x: shell.house + crop[0] + crop[2] / 2, b: house.b - house.h + crop[1] + crop[3], crop }));
  return {
    ...shell,
    furniture: [...shell.furniture, ...style.furniture.map(at)],
    seats: style.seats.map(at),
    why: { ...shell.why, ...style.why, guessed: [shell.why.guessed, style.why.guessed].filter(Boolean).join(' ') },
    decos: [...shell.decos.map((d) => (d.n === 'HOUSE' ? { ...d, n: style.deco } : d)), ...behind.L2, ...behind.L1, ...front],
  };
}
