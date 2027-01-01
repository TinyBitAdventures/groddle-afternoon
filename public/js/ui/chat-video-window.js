/**
 * A video from a chat line, over the game (W523, js/chat-video.js): YouTube's player in a window, its name, Watch on
 * YouTube and Close. The player loads as it opens and goes as it closes, so the sound stops. Closed by its button,
 * Escape, or a press that starts and ends beside it. Keys in it stay in it: nothing walks behind. It looks and
 * answers as the community boards' own pop-up (the site's community/video-dialog.js).
 *
 * QA: [data-chat-video-window], [data-chat-video-close], [data-chat-video-out].
 */
import { videoPage, videoPlayer, VIDEO_TEXT } from '../chat-video.js?v=b3914998';
import { focusBack } from './focus-return.js?v=da190597';

export const VIDEO_WINDOW_TEXT = Object.freeze({ close: 'Close', out: 'Watch on YouTube' });

let current = null;
/** The window open now, or null. */
export const chatVideoWindow = () => current;

/** Opens it. Null where there is nothing to play or no window to play it in (the link is then just followed). */
export function openChatVideo({ video, title = '', opener = null, doc = globalThis.document, onClose = () => {} } = {}) {
  const src = videoPlayer(video || {});
  const root = src ? doc?.createElement('dialog') : null;
  if (typeof root?.showModal !== 'function') return null;
  current?.close();
  const make = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  const name = title || VIDEO_TEXT.untitled;
  const close = make('button', { type: 'button', class: 'chat-video-btn', 'data-chat-video-close': '' }, VIDEO_WINDOW_TEXT.close);
  const out = make('a', { class: 'chat-video-btn is-main', href: videoPage(video), target: '_blank', rel: 'noopener noreferrer', 'data-chat-video-out': '' }, VIDEO_WINDOW_TEXT.out);
  root.className = 'chat-video-window';
  root.setAttribute('data-chat-video-window', video.id);
  root.setAttribute('aria-label', name);
  root.append(
    make('div', { class: 'chat-video-bar' }, make('h2', {}, name), close),
    // The player refuses a page that sends no referrer (its error 153): it gets the site's origin and no more.
    make('div', { class: 'chat-video-frame' }, make('iframe', { src, title: name, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' })),
    make('div', { class: 'chat-video-foot' }, out),
  );
  for (const type of ['keydown', 'keyup', 'pointerdown', 'wheel']) root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  let beside = false;
  root.addEventListener('pointerdown', (e) => { beside = e.target === root; });
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === root && beside) root.close();
  });
  close.addEventListener('click', () => root.close());
  // On YouTube now: the copy here stops.
  out.addEventListener('click', () => setTimeout(() => root.close(), 0));
  root.addEventListener('close', () => {
    root.remove();
    if (current === root) current = null;
    focusBack(opener?.isConnected ? opener : null, { doc });
    onClose();
  }, { once: true });
  doc.body.append(root);
  root.showModal();
  close.focus();
  current = root;
  return root;
}
