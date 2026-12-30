/**
 * The dots while somebody writes in a small chat (Austin 2026-12-30): a group's chat and an IM, never the
 * open channels. js/chat-typing.js keeps who writes where, the Social drawer shows it over the box
 * (js/ui/social-drawer.js setTyping), the realtime server passes it on (chat_typing.go) and says that it does
 * in groups_status: an older one is told nothing.
 *
 * Multiplayer only.
 */
import { createTyping } from '../chat-typing.js?v=00000000';

export const CHAT_TYPING_FEATURE_ID = 'chat-typing';

/** PURE: the frame for a chat of the drawer, null where writing is not told. */
export function typingFrame(tab) {
  const m = /^(?:im:(\d+)|(group:\d+))$/.exec(String(tab || ''));
  if (!m) return null;
  return m[1] ? { with: Number(m[1]) } : { channel: m[2] };
}

/** PURE: the drawer's chat a message is about. */
export const typingTab = (msg) => (Number(msg?.with) > 0 ? `im:${Number(msg.with)}` : String(msg?.channel || ''));

export function createChatTyping(engine, client) {
  const typing = createTyping({
    send(tab) {
      const frame = typingFrame(tab);
      return frame ? client.send('chat_typing', frame) : false;
    },
    onChange: (tab) => engine.social?.typingIn?.(tab),
  });
  client.on('msg:groups_status', (m) => { typing.live = m?.typing === true; });
  client.on('msg:chat_typing', (m) => {
    if (!(Number(m?.id) > 0) || engine.query?.('realtimeHidden', Number(m.id))) return;
    typing.heard(typingTab(m), Number(m.id), String(m.name || ''));
  });
  client.on('msg:channel_said', (m) => typing.said(String(m?.channel || ''), Number(m?.id)));
  client.on('msg:im', (m) => typing.said(`im:${Number(m?.with?.id)}`, Number(m?.line?.from)));
  engine.social?.setTyping?.(typing);
  return typing;
}

let session = null;

export const chatTypingFeature = {
  id: CHAT_TYPING_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (session || engine.mode !== 'multiplayer' || !engine.started || !engine.social) return;
    const client = engine.query?.('realtimeClient');
    if (client) session = createChatTyping(engine, client);
  },
};
