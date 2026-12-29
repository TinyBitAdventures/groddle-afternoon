/**
 * Line breaks in chat (I899, Austin 2026-12-29; ours: Glitch's chat box was one line, InputField.as).
 * A message keeps up to CHAT_MAX_LINES lines, in the chats and in the bubble over the speaker. Empty
 * lines are dropped and the words past the last line join it. Three copies of the rule: this, the
 * server's chat_lines.go (which decides) and the site's ChatHistory::cleanLines; all three pass
 * tests/fixtures/chat-lines.json. A server from before it says a message on one line, as it always did.
 */

export const CHAT_MAX_LINES = 8;
/** The most lines of a message its bubble shows, then dots: a taller one hides the street behind it. */
export const BUBBLE_MAX_LINES = 6;

const BREAK = /[\n-\r\u0085\u2028\u2029]/;

/** PURE: the message as it is said: its lines trimmed, no empty ones, at most `max`. */
export function chatLines(text, max = CHAT_MAX_LINES) {
  const lines = String(text ?? '').split(BREAK).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return (lines.length > max ? [...lines.slice(0, max - 1), lines.slice(max - 1).join(' ')] : lines).join('\n');
}

/** PURE: how many lines with words in them. */
export const lineCount = (text) => String(text ?? '').split(BREAK).filter((l) => l.trim()).length;

/** PURE: the words as one line, for a command or for whoever looks for a phrase in them. */
export function oneLine(text) {
  return String(text ?? '').replace(/[ \t]*[\n-\r\u0085\u2028\u2029]+[ \t]*/g, ' ');
}

/** PURE: a typed slash command: one line, but for /p, whose words are a message to the party. */
export function commandLine(text) {
  const t = String(text ?? '').trim();
  return /^\/(?:p|party)(?=\s)/i.test(t) ? t : oneLine(t).trim();
}

/** PURE: the first `max` lines, and whether there were more. */
export function firstLines(text, max = BUBBLE_MAX_LINES) {
  const lines = String(text ?? '').split('\n');
  return { text: lines.slice(0, max).join('\n'), more: lines.length > max };
}
