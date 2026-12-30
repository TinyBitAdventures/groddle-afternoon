/**
 * Search what was said in chat (I1342, Austin 2026-12-30): the glass in Social's head, on Global, Live Help,
 * the Trade Channel and your groups (js/ui/social-drawer.js askChat). The site looks (groddle-afternoon-site
 * src/ChatSearch.php): only the kept lines of the channel or of a group you are in at that moment, without
 * removed lines and those of players you block. Private messages are never searched: an IM has no glass, and
 * the site's search cannot reach them. By player and by day, and all your chats at once: the website's page.
 *
 * Multiplayer only. Ours: Glitch's client had no search of its chat.
 */
import { createMinnAccount } from '../minn-account.js?v=a64983d0';

export const CHAT_SEARCH_FEATURE_ID = 'chat-search';

/** PURE: the website's search with the same chat and words. */
export function chatSearchUrl({ c = '', q = '' } = {}) {
  return `/chat/search/?${new URLSearchParams({ in: 'chat', ...(c ? { c } : {}), ...(q ? { q } : {}) })}`;
}

let on = false;

export const chatSearchFeature = {
  id: CHAT_SEARCH_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (on || engine.mode !== 'multiplayer' || !engine.started) return;
    const client = engine.query?.('realtimeClient');
    if (!client || !engine.social?.setChatSearch) return;
    on = true;
    let account = null;
    engine.social.setChatSearch({
      search: (ask) => (account ||= createMinnAccount({ baseUri: document.baseURI })).searchChat(ask),
      url: chatSearchUrl,
      isMe: (id) => Number(id) > 0 && Number(id) === Number(client.me?.id),
    });
  },
};
