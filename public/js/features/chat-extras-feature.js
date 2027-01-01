/**
 * Pins and polls in the Social drawer (I1345, Austin 2026-12-30): js/chat-extras.js keeps and draws them, the
 * drawer places them (js/ui/social-drawer.js setExtras), the site keeps them for good and decides who may
 * (groddle-afternoon-site src/ChatExtras.php), and the realtime server tells a change (chat_tell.go).
 *
 * Multiplayer only. A site from before them answers 404: the chats look as they did.
 */
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { appendLinkedText } from '../chat-links.js?v=56097d97';
import { createExtras } from '../chat-extras.js?v=7918266b';

export const CHAT_EXTRAS_FEATURE_ID = 'chat-extras';

export function createChatExtras(engine, client, { account = null } = {}) {
  const site = () => (account ||= createMinnAccount({ baseUri: document.baseURI }));
  const extras = createExtras({
    async ask(what, key, ...rest) {
      try {
        return { ok: true, data: await site().chatExtras(what, key, ...rest) };
      } catch (e) {
        return { ok: false, message: e?.message };
      }
    },
    me: () => Number(client.me?.id) || 0,
    changed: (chat) => engine.social?.extrasIn?.(chat),
    hidden: (id) => Boolean(engine.query?.('realtimeHidden', id)),
    say: (text) => engine.toast?.(text, 4000),
    drawText: (node, text) => appendLinkedText(node, text, { doc: document }),
  });
  client.on('hello', () => {
    extras.stale();
    engine.social?.extrasIn?.('');
  });
  client.on('msg:chat_pins', (m) => extras.heardPins(String(m?.channel || ''), m?.pins));
  client.on('msg:chat_poll', (m) => {
    if (!engine.query?.('realtimeHidden', Number(m?.poll?.id))) extras.heardPoll(String(m?.channel || ''), m?.poll);
  });
  client.on('msg:chat_deleted', (m) => extras.gone(String(m?.channel || ''), Number(m?.lid)));
  engine.social?.setExtras?.(extras);
  return extras;
}

let session = null;

export const chatExtrasFeature = {
  id: CHAT_EXTRAS_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (session || engine.mode !== 'multiplayer' || !engine.started || !engine.social) return;
    const client = engine.query?.('realtimeClient');
    if (client) session = createChatExtras(engine, client);
  },
};
