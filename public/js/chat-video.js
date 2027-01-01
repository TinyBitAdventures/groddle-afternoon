/**
 * Videos in chat (ours, Austin 2027-01-01, W523: "a link on a line by itself is converted into a embedded clip,
 * like snaps, which allow you view the video in a modal popup"): a YouTube link alone on its line is drawn as a
 * small card under the words, as a Snap's is (js/snap-links.js); with any word beside it, it stays the link that
 * was typed, so nobody has to turn a card back. The community boards read a line the same way (the site's
 * CommunityText::videoOf, which this follows address for address).
 *
 * The card is a picture and the video's name, asked of YouTube when the card comes into view. Nothing else of
 * YouTube's loads until a press: bindChatLinks (js/chat-links.js) sends VIDEO_OPEN_EVENT, and the game answers it with
 * its window (features/chat-video-feature.js, js/ui/chat-video-window.js); on the website the boards' own pop-up
 * (community/video-dialog.js) takes the same `data-video`. Unanswered, or pressed with Ctrl, it opens YouTube.
 *
 * Of an address only the id and the start are kept: every address drawn or asked here is written from those.
 */

export const VIDEO_OPEN_EVENT = 'groddle:chat-video';
/** The most videos one line draws as cards; the links after them stay links. */
export const VIDEO_CARDS_MAX = 3;
export const VIDEO_TEXT = Object.freeze({
  untitled: 'YouTube video',
  where: 'YouTube',
  play: (title) => `Play video: ${title}`,
});
const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'];
const TITLE_MAX = 160;

/** PURE: the video an address is, { id, start (seconds) }, or null. */
export function readVideoLink(href) {
  let u;
  try {
    u = new URL(String(href || ''));
  } catch {
    return null;
  }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return null;
  const host = u.host.toLowerCase();
  let id = null;
  if (host === 'youtu.be') id = u.pathname.replace(/^\/+/, '').split('/')[0];
  else if (HOSTS.includes(host)) id = u.pathname.replace(/\/+$/, '') === '/watch' ? u.searchParams.get('v') : /^\/(?:shorts|live|embed)\/([^/]+)\/?$/.exec(u.pathname)?.[1];
  if (!ID.test(id || '')) return null;
  const t = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s?)?$/.exec(u.searchParams.get('t') ?? u.searchParams.get('start') ?? '');
  return { id, start: t ? Number(t[1] || 0) * 3600 + Number(t[2] || 0) * 60 + Number(t[3] || 0) : 0 };
}

/** PURE: the video's page on YouTube. */
export const videoPage = ({ id, start = 0 }) => `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${start}s` : ''}`;

/** PURE: YouTube's player for it, by its privacy-enhanced address; '' for no video. */
export function videoPlayer({ id, start = 0 } = {}) {
  return ID.test(String(id || '')) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${start > 0 ? `&start=${Math.floor(start)}` : ''}` : '';
}

/**
 * PURE: takes the videos that stand alone on a line out of a message's pieces (js/chat-links.js namedLinks): each
 * { video, href, title } goes to `found` and its line goes from the words. Left alone: a link inside a code block or a
 * spoiler, and one past `max`.
 */
export function takeVideos(segs, found, max = VIDEO_CARDS_MAX) {
  if (!segs.some((s) => s.href && readVideoLink(s.href)) || segs.some((s) => !s.href && /```|\|\|/.test(s.text || ''))) return segs;
  const out = segs.map((s) => ({ ...s }));
  for (let i = 0; i < out.length && found.length < max; i += 1) {
    const seg = out[i];
    const video = seg.href ? readVideoLink(seg.href) : null;
    if (!video) continue;
    const before = out[i - 1];
    const after = out[i + 1];
    if ((before && (before.href || before.game || !/(^|\n)[^\S\n]*$/.test(before.text) || (!before.text.includes('\n') && i > 1)))
      || (after && (after.href || after.game || !/^[^\S\n]*(\n|$)/.test(after.text) || (!after.text.includes('\n') && i + 2 < out.length)))) continue;
    found.push({ video, href: videoPage(video), title: String(seg.words || '').trim() });
    if (before) before.text = before.text.replace(/[^\S\n]*$/, '');
    if (after) after.text = after.text.replace(/^[^\S\n]*\n?/, '');
    // The last line of the message: the break before it has nothing under it.
    if (before && !(after?.text || out.length > i + 2)) before.text = before.text.replace(/\n$/, '');
    out.splice(i, 1);
    i -= 1;
  }
  // Words left side by side are one stretch again.
  return out.reduce((all, s) => {
    const last = all.at(-1);
    if (last && !last.href && !last.game && !s.href && !s.game) last.text += s.text;
    else all.push(s);
    return all;
  }, []).filter((s) => s.href || s.game || s.text);
}

/** id -> its name ('' where YouTube had none), kept for the page: a line is drawn again many times. */
const names = new Map();
const asking = new Map();

/** The video's name from YouTube, or '' (gone, private, no answer: asked again with the next card). */
export function videoName(id, { fetch = globalThis.fetch } = {}) {
  if (names.has(id)) return Promise.resolve(names.get(id));
  if (!asking.has(id)) {
    asking.set(id, Promise.resolve()
      .then(() => fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoPage({ id }))}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }))
      .then((r) => (r.ok ? r.json() : r.status < 500 ? { title: '' } : null))
      .then((d) => {
        if (!d) return '';
        const title = (typeof d.title === 'string' ? d.title : '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
        names.set(id, title);
        return title;
      })
      .catch(() => '')
      .finally(() => asking.delete(id)));
  }
  return asking.get(id);
}

function setName(card, title) {
  const say = title || VIDEO_TEXT.untitled;
  card.setAttribute('data-video-title', say);
  card.setAttribute('aria-label', VIDEO_TEXT.play(say));
  card.querySelector('[data-video-name]').textContent = say;
}

/** A video's card: a link to its page on YouTube, drawn with createElement and textContent only. */
export function videoCardElement(doc, { video, title = '' }, { rel = 'noopener noreferrer nofollow ugc' } = {}) {
  const make = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  const img = make('img', { class: 'chat-snap-card-img', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg` });
  img.addEventListener?.('error', () => img.remove?.());
  const card = make('a', { class: 'chat-snap-card chat-video-card', href: videoPage(video), target: '_blank', rel, 'data-video': video.id, 'data-video-start': String(video.start) },
    make('span', { class: 'chat-snap-card-pic', 'aria-hidden': 'true' }, img, make('span', { class: 'chat-video-play' })),
    make('span', { class: 'chat-snap-card-words' }, make('span', { class: 'chat-snap-card-caption', 'data-video-name': '' }), make('span', { class: 'chat-snap-card-meta' }, doc.createTextNode(VIDEO_TEXT.where))));
  setName(card, title || names.get(video.id) || '');
  if (!title && !names.has(video.id)) whenSeen(card, doc, () => videoName(video.id).then((name) => { if (name) setName(card, name); }));
  return card;
}

const watchers = new WeakMap();
/** Runs once, as the card comes near view: a chat's whole history asks YouTube nothing. */
function whenSeen(card, doc, fn) {
  const IO = doc?.defaultView?.IntersectionObserver;
  if (!IO) return;
  let w = watchers.get(doc);
  if (!w) {
    w = { todo: new WeakMap() };
    w.io = new IO((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        w.io.unobserve(e.target);
        w.todo.get(e.target)?.();
      }
    }, { rootMargin: '160px 0px' });
    watchers.set(doc, w);
  }
  w.todo.set(card, fn);
  w.io.observe(card);
}
