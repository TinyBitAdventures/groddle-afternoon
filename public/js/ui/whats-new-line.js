/**
 * The welcome card's one line about what is new (I967, Austin 2026-12-29: "Do you have suggestions for
 * preventing overload on sign in?" and, of this line, "Oh I like this"). Ours: Glitch had no such card.
 *
 * "New since Saturday" with a picture and two names, or the release's first text line when nothing new has
 * a picture, while there is a release this browser has not read about (js/whats-new.js whatsNewSince). With all
 * of it read, or the notes not loaded, the line stays as a plain "What's new" (W392, Austin 2026-12-30: "There should
 * always be a link from here to the What's new screen"). Never for a new player, and nothing opens until it is
 * pressed: then the What's new window opens over the card and closing it comes back here.
 * QA: &newsince=v0.125.0 (js/whats-new.js) shows it as after a visit at that release.
 */
import { PICTURES_PATH, lineWords, sinceWords } from '../whats-new-days.js?v=85439e51';
import { startCardOf } from '../whats-new.js?v=62fff1c8';

export const START_NEWS_ID = 'start-new';
export const START_NEWS_TEXT = Object.freeze({ head: (words) => (words ? `New since ${words}` : "What's new"), read: 'Every change, day by day' });

/** The line's button from the window's news() ({ since, picks }); with nothing new, the plain one. */
export function startNewsLine(doc, news, now = Date.now()) {
  const words = news ? lineWords(news.picks) : '';
  const make = (tag, text = '') => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const btn = make('button');
  btn.setAttribute('type', 'button');
  btn.setAttribute('id', START_NEWS_ID);
  btn.setAttribute('class', 'start-new');
  const file = words ? news.picks.pictures[0]?.file : '';
  if (file) {
    const img = make('img');
    for (const [k, v] of Object.entries({ src: `${PICTURES_PATH}${file}`, alt: '', width: '60', height: '42' })) img.setAttribute(k, v);
    img.addEventListener('error', () => { img.remove(); btn.classList.add('is-plain'); });
    btn.append(img);
  } else btn.classList.add('is-plain');
  const copy = make('span');
  copy.append(make('b', START_NEWS_TEXT.head(words ? sinceWords(news.since.at, now) : '')), make('small', words || START_NEWS_TEXT.read));
  const go = make('i', '\u203a');
  go.setAttribute('aria-hidden', 'true');
  btn.append(copy, go);
  return btn;
}

/** Puts the line on the start card, under its goal. `notes` is the What's new window. Resolves to the line or null; never throws. */
export async function mountStartNews(doc, notes) {
  try {
    const put = (news) => {
      const main = startCardOf(doc);
      if (!main) return null;
      const line = startNewsLine(doc, news);
      line.addEventListener('click', () => { notes.open(); });
      const was = doc.getElementById(START_NEWS_ID);
      const held = Boolean(was) && doc.activeElement === was;
      was?.remove();
      const goal = main.querySelector('.start-goal');
      main.insertBefore(line, goal?.nextSibling || null);
      if (held) line.focus?.({ preventScroll: true });
      return line;
    };
    // The plain line at once, so the card keeps its height; its news when the notes are in.
    const plain = put(null);
    if (!plain) return null;
    const news = await Promise.resolve().then(() => notes.news()).catch(() => null);
    return news && lineWords(news.picks) ? put(news) : plain;
  } catch {
    return null;
  }
}
