/**
 * Styled words in the speech bubble over a player (#2379): the bold, italic, struck and code words the chat draws
 * (js/chat-style.js styleRanges), where the bubble had one plain style. Glitch's bubble was one style too
 * (ChatBubble.as); marks are ours, so this is.
 *
 * The bubble stays one PIXI.Text whatever its words wear: its runs are written as tags of our own naming
 * (TextStyle.tagStyles, drawn in one texture), so a street full of styled lines costs what plain ones do. Pixi draws
 * no line through words, so a line with struck or code words has one Graphics more: the strokes and the code's tint.
 * A line with no runs never comes here (game.js showSpeechBubble).
 */

const CODE_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
/** Room round the words, so a slanted last letter is not cut by the texture's edge. */
export const STYLED_PAD = 2;

const keyOf = (r) => `${r.bold ? 'b' : ''}${r.italic ? 'i' : ''}${r.struck ? 's' : ''}${r.code ? 'c' : ''}`;

/**
 * PURE: `text` with its `runs` ({ from, to, bold, italic, struck, code }, in order) written as Pixi's tags:
 * { text, tagStyles }, or null when nothing is styled. The tags' names are ones the words do not hold, and the styles
 * have no inherited names, so "<b>" or "<constructor>" typed by a player stays what they typed.
 */
export function taggedSpeech(text, runs) {
  const s = String(text ?? '');
  const on = (runs || []).filter((r) => keyOf(r) && r.to > r.from && r.to <= s.length);
  if (!on.length) return null;
  let name = 'w';
  while (new RegExp(`<\\s*/?\\s*${name}`).test(s)) name += 'w';
  const tagStyles = Object.create(null);
  let out = '';
  let at = 0;
  for (const r of on) {
    const tag = `${name}${keyOf(r)}`;
    tagStyles[tag] ||= { ...(r.bold ? { fontWeight: '800' } : {}), ...(r.italic ? { fontStyle: 'italic' } : {}), ...(r.code ? { fontFamily: CODE_FONT, fontSize: 12 } : {}) };
    out += `${s.slice(at, r.from)}<${tag}>${s.slice(r.from, r.to)}</${tag}>`;
    at = r.to;
  }
  return { text: out + s.slice(at), tagStyles };
}

/**
 * PURE: where the strokes and tints go: [{ kind: 'struck' | 'code', x, y, w, h }] in the words' own px. `lines` are
 * the drawn lines as runs ({ text, width }, Pixi's runsByLine measured), `lineHeight` each line's. A wrapped line loses
 * the spaces at its ends, so the letters are counted, not the spaces.
 */
export function speechMarks(text, runs, lines, lineHeight) {
  const s = String(text ?? '');
  const wears = [];
  for (let i = 0; i < s.length; i += 1) if (!/\s/.test(s[i])) wears.push(runs.find((r) => i >= r.from && i < r.to) || null);
  const out = [];
  let n = 0;
  lines.forEach((line, row) => {
    let x = 0;
    for (const piece of line) {
      const run = wears[n] || null;
      const letters = piece.text.replace(/\s/g, '').length;
      if (letters && run?.code) out.push({ kind: 'code', x: x - 2, y: row * lineHeight + 1, w: piece.width + 4, h: lineHeight - 2 });
      if (letters && run?.struck) out.push({ kind: 'struck', x, y: row * lineHeight + Math.round(lineHeight * 0.55), w: piece.width, h: 1 });
      n += letters;
      x += piece.width;
    }
  });
  return out;
}

/** The Graphics of a drawn `body`'s strokes and tints, or null when it has none. `tagged` is what taggedSpeech gave. */
export function drawSpeechMarks(PIXI, body, text, runs, { fill, lineHeight }) {
  if (!runs.some((r) => r.struck || r.code)) return null;
  const { runsByLine } = PIXI.CanvasTextMetrics.measureText(body.text, body.style);
  if (!runsByLine) return null;
  const lines = runsByLine.map((line) => line.map((piece) => ({ text: piece.text, width: PIXI.CanvasTextMetrics.measureText(piece.text, piece.style, undefined, false).width })));
  const g = new PIXI.Graphics();
  for (const m of speechMarks(text, runs, lines, lineHeight)) {
    if (m.kind === 'code') g.roundRect(m.x, m.y, m.w, m.h, 3).fill({ color: fill, alpha: 0.1 });
    else g.rect(m.x, m.y, m.w, m.h).fill({ color: fill });
  }
  return g;
}
