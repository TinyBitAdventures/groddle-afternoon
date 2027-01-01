/**
 * Videos in chat, played over the game (W523; js/chat-video.js draws the cards, js/ui/chat-video-window.js is the
 * window). A plain press on a card sends VIDEO_OPEN_EVENT (js/chat-links.js bindChatLinks); this answers it, and the
 * street's music waits while the window is open.
 *
 * QA: canvas data `chatVideoOpen` (the video's id while it is open, '' after).
 */
import { VIDEO_OPEN_EVENT } from '../chat-video.js?v=b3914998';
import { openChatVideo } from '../ui/chat-video-window.js?v=01441f22';

let bound = null;

export const chatVideoFeature = {
  id: 'chat-video',

  init(engine) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (bound) window.removeEventListener(VIDEO_OPEN_EVENT, bound);
    bound = (e) => {
      const { video, title, link } = e.detail || {};
      let letGo = null;
      const opened = openChatVideo({
        video,
        title,
        opener: link,
        onClose: () => {
          letGo?.();
          engine?.setData?.('chatVideoOpen', '');
        },
      });
      if (!opened) return;
      e.preventDefault();
      letGo = engine?.holdStreetMusic?.() || null;
      engine?.setData?.('chatVideoOpen', video.id);
    };
    window.addEventListener(VIDEO_OPEN_EVENT, bound);
  },
};
