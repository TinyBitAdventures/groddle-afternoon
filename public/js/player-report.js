/**
 * Report a player (register G872, report #417, Austin 2026-11-16: "public chat only, never IMs").
 * Multiplayer only: Report on another player's menu (js/buddies.js buddyVerbs, under Block), from
 * their Glitch or from a list (a chat name, a Who's here row, a buddy row), never on yourself, and
 * beside Block on the Buddies panel's Added you rows. Glitch had Report Abuse in the chat menu (glitch-client
 * ChatDropdown.as 77) and Block / Report on the player menu (GSJS main.js 3590-3601; the client's
 * three-way confirm, InteractionMenuController.as 869-875), then a window: "You are reporting abuse
 * from <name>. Please provide as much detail as you can." with "Your report:", cancel and report
 * (TSFrontController.as startReportAbuseDialog 2645-2680), and "Reported! Thanks for taking the
 * time to make this report." (reportConfirm 2565-2590).
 *
 * The window here: an optional short note, and Send report as the confirm (nothing goes before it).
 * The site (groddle-afternoon-site src/PlayerReports.php, POST groddle/v1/players/{id}/report) asks
 * the realtime server for the public chat the reporter could see in the last 30 minutes (street,
 * Global, Live Help, Trade and party lines; reports.go) and makes a ticket that shows in the
 * reporter's Reports. Nothing here reads or sends a chat line: the game never sends an IM's words.
 *
 * Pure (no DOM): buddies-feature opens js/note-view.js openReportView with playerReportView's options.
 * QA: canvas data playerReport (open:<id>, sent:<id>:<ticket>, refused:<code>).
 */

import { BUDDY_CHAT_BASE } from './buddy-chats.js?v=74ceb18c';

/** A note's length (PlayerReports::NOTE_MAX). */
export const PLAYER_REPORT_NOTE_MAX = 500;

export const PLAYER_REPORT_CATEGORIES = Object.freeze([
  Object.freeze({ value: 'general', label: 'General report / rule violation', urgent: false }),
  Object.freeze({ value: 'harassment', label: 'Harassment, boundary pushing, or spam', urgent: false }),
  Object.freeze({ value: 'inappropriate', label: 'Inappropriate content', urgent: false }),
  Object.freeze({ value: 'child_safety', label: 'Child safety / minor at risk (Urgent)', urgent: true }),
  Object.freeze({ value: 'urgent_harm', label: 'Self-harm or urgent threat of harm (Urgent)', urgent: true }),
]);

export const PLAYER_REPORT_TEXT = Object.freeze({
  verb: 'Report',
  tip: (name) => `Report ${name} to the administrators`,
  kicker: 'Report a player',
  kickerIm: 'Report IM conversation',
  kickerGroup: 'Report group chat',
  title: (name) => `Report ${name}?`,
  // TSFrontController.as 2672: "You are reporting abuse from <b>name</b>. Please provide as much detail as you can."
  label: (name) => `You are reporting ${name}. What happened? (You can leave this empty.)`,
  categoryLabel: 'Reason',
  alsoBlock: (name) => `Also block ${name} (hides their chat and stops IMs)`,
  hint: 'The administrators get the public chat you could see in the last 30 minutes (street chat, Global, Live Help, Trade and party lines), never your IMs. It shows in your Reports.',
  // Austin 2026-12-18: reporting grants the administrators the review of every IM with this player (the
  // site sends the whole conversation, ChatHistory::imReportSnapshot), and the privacy policy says so.
  hintIm: (name) => `Reporting ${name} lets the administrators read your whole IM conversation with them (edits included), so they can see what happened. Your other IM conversations stay private.`,
  hintGroup: 'The administrators get the last 30 messages from this group chat (including recent edits) so they can review your report.',
  hintBuddies: (name) => `The administrators get the last 30 lines ${name} said in this chat, and nothing else from it.`,
  urgentHelp: 'This alerts an administrator right away. If someone is in immediate physical danger, call local emergency services (911). Free 24/7 help: 988 (Suicide & Crisis Lifeline) or 1-800-422-4453 (Childhelp National Child Abuse Hotline).',
  send: 'Send report',
  sent: 'Reported! Thanks for taking the time to make this report.', // reportConfirm 2570
  sentBlocked: (name) => `Reported and blocked ${name}. Thanks for letting us know.`,
  failed: "That didn't send. Try again in a moment.",
});

/**
 * The report window's options (js/note-view.js openReportView) for player { id, name }, or null.
 * send(id, note, opts) posts it (minn-account reportPlayer) and resolves the site's answer; a refusal
 * throws with the site's words, shown in the window so the player can cancel or try again.
 * @param {{ player: { id: number, name: string }, source?: 'public'|'im'|'group', groupId?: number, send: (id: number, note: string, opts?: any) => Promise<any>, onBlocked?: () => void, engine?: any }} opts
 */
export function playerReportView({ player, source = 'public', groupId = 0, send, onBlocked, engine } = {}) {
  const id = Number(player?.id) || 0;
  const name = String(player?.name || 'them');
  if (!id || typeof send !== 'function') return null;
  const src = source === 'im' || source === 'group' ? source : 'public';
  engine?.setData?.('playerReport', `open:${id}`);
  return {
    kicker: src === 'im' ? PLAYER_REPORT_TEXT.kickerIm : src === 'group' ? PLAYER_REPORT_TEXT.kickerGroup : PLAYER_REPORT_TEXT.kicker,
    title: PLAYER_REPORT_TEXT.title(name),
    label: PLAYER_REPORT_TEXT.label(name),
    categoryLabel: PLAYER_REPORT_TEXT.categoryLabel,
    categories: PLAYER_REPORT_CATEGORIES,
    alsoBlockLabel: PLAYER_REPORT_TEXT.alsoBlock(name),
    alsoBlockDefault: src === 'im',
    urgentHelp: PLAYER_REPORT_TEXT.urgentHelp,
    hint: src === 'im' ? PLAYER_REPORT_TEXT.hintIm(name) : src === 'group' ? (Number(groupId) > BUDDY_CHAT_BASE ? PLAYER_REPORT_TEXT.hintBuddies(name) : PLAYER_REPORT_TEXT.hintGroup) : PLAYER_REPORT_TEXT.hint,
    send: PLAYER_REPORT_TEXT.send,
    maxWhy: PLAYER_REPORT_NOTE_MAX,
    onSend: async (note, extra = null) => {
      try {
        const cleanNote = String(note || '').slice(0, PLAYER_REPORT_NOTE_MAX);
        const category = extra?.category || 'general';
        const alsoBlock = extra?.alsoBlock === true;
        const sendOpts = {};
        if (category !== 'general') sendOpts.category = category;
        if (src !== 'public') sendOpts.source = src;
        if (src === 'group' && groupId > 0) sendOpts.groupId = groupId;
        if (alsoBlock) sendOpts.alsoBlock = true;
        const hasExtra = Object.keys(sendOpts).length > 0;
        const out = hasExtra ? await send(id, cleanNote, sendOpts) : await send(id, cleanNote);
        engine?.setData?.('playerReport', `sent:${id}:${Number(out?.ticket) || 0}`);
        const msg = out?.blocked ? PLAYER_REPORT_TEXT.sentBlocked(name) : PLAYER_REPORT_TEXT.sent;
        engine?.toast?.(msg, 4200);
        engine?.pushActivity?.(msg);
        if (out?.blocked && typeof onBlocked === 'function') onBlocked();
        return { ok: true };
      } catch (err) {
        engine?.setData?.('playerReport', `refused:${err?.code || err?.status || 'failed'}`);
        return { ok: false, text: err?.message || PLAYER_REPORT_TEXT.failed };
      }
    },
  };
}
