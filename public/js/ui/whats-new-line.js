/**
 * The welcome card's one line about what is new (I967, Austin 2026-12-29: "Do you have suggestions for
 * preventing overload on sign in?" and, of this line, "Oh I like this"). Ours: Glitch had no such card.
 *
 * "New since Saturday" with a picture and two names, or the release's first text line when nothing new has
 * a picture. It shows only when there is a release this browser has not read about (js/whats-new.js
 * whatsNewSince), never for a new player, and nothing opens until it is pressed: then the What's new window
 * opens over the card and closing it comes back here. Opened once, it is gone on the next visit.
 * QA: &newsince=v0.125.0 (js/whats-new.js) shows it as after a visit at that release.
 */
import { PICTURES_PATH, lineWords, sinceWords } from '../whats-new-days.js?v=85439e51';
import { startCardOf } from '../whats-new.js?v=62fff1c8';

export const START_NEWS_ID = 'start-new';
export const START_NEWS_TEXT = Object.freeze({ head: (words) => (words ? `New since ${words}` : "What's new") });

/** The line's button from the window's news() ({ since, picks }), or null with nothing to say. */
export function startNewsLine(doc, news, now = Date.now()) {
  const words = news ? lineWords(news.picks) : '';
  if (!words) return null;
  const make = (tag, text = '') => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const btn = make('button');
  btn.setAttribute('type', 'button');
  btn.setAttribute('id', START_NEWS_ID);
  btn.setAttribute('class', 'start-new');
  const file = news.picks.pictures[0]?.file;
  if (file) {
    const img = make('img');
    for (const [k, v] of Object.entries({ src: `${PICTURES_PATH}${file}`, alt: '', width: '60', height: '42' })) img.setAttribute(k, v);
    img.addEventListener('error', () => { img.remove(); btn.classList.add('is-plain'); });
    btn.append(img);
  } else btn.classList.add('is-plain');
  const copy = make('span');
  copy.append(make('b', START_NEWS_TEXT.head(sinceWords(news.since.at, now))), make('small', words));
  const go = make('i', '\u203a');
  go.setAttribute('aria-hidden', 'true');
  btn.append(copy, go);
  return btn;
}

/** Puts the line on the start card, under its goal. `notes` is the What's new window. Resolves to the line or null; never throws. */
export async function mountStartNews(doc, notes) {
  try {
    if (!startCardOf(doc)) return null;
    const line = startNewsLine(doc, await notes.news());
    const main = startCardOf(doc);
    if (!line || !main) return null;
    doc.getElementById(START_NEWS_ID)?.remove();
    line.addEventListener('click', () => { notes.open(); });
    const goal = main.querySelector('.start-goal');
    main.insertBefore(line, goal?.nextSibling || null);
    return line;
  } catch {
    return null;
  }
}
