/**
 * The New Day screen's look back at yesterday (NewDayView.as 296-430), drawn into
 * #new-day-screen: the line "Yesterday, you gained X imagination and spent Y energy" with its
 * figures coloured (new_day_gained, new_day_spent), then one box each for new skills, collections
 * complete, new badges and quests finished, with up to two pictures (the quest box: the familiar's
 * quest book and a red count, NewDayView.as 395-415). A box's tooltip names everything in it
 * (buildElementHolder 469: sp.name = names.join(', ')). Rules and words: js/daily-history.js.
 */
import { NEW_DAY_ELEMENT_ICONS, newDayElements, newDayYesterdayLine, newDayYesterdayParts } from './daily-history.js?v=10342164';

/** The familiar's quest book (glitch-client familiar_dialog_quests.png, 60x40). */
export const NEW_DAY_QUEST_ICON = 'assets/ui/familiar/quests.webp';

/**
 * Fill (or empty) the screen's yesterday line and boxes. `name(kind, id)` and `icon(kind, id)`
 * resolve each id (kind: skills, collections, badges, quests); an icon of '' leaves the picture out.
 * Returns { line, elements } for QA.
 */
export function fillNewDayRecap(el, recap, { name = (_k, id) => id, icon = () => '' } = {}) {
  const lineEl = el?.querySelector?.('[data-nd-yesterday]');
  const boxEl = el?.querySelector?.('[data-nd-elements]');
  const doc = el?.ownerDocument || globalThis.document;
  const elements = newDayElements(recap);
  if (lineEl) {
    lineEl.replaceChildren();
    for (const part of newDayYesterdayParts(recap)) {
      if (!part.tone) {
        lineEl.append(part.text);
        continue;
      }
      const span = doc.createElement('span');
      span.className = `new-day-${part.tone}`;
      span.textContent = part.text;
      lineEl.append(span);
    }
    lineEl.hidden = !recap;
  }
  if (boxEl) {
    boxEl.replaceChildren();
    for (const e of elements) {
      const box = doc.createElement('div');
      box.className = 'new-day-element';
      box.dataset.kind = e.kind;
      const names = e.ids.map((id) => name(e.kind, id));
      box.title = names.join(', ');
      box.setAttribute('aria-label', `${e.lines.join(' ')}: ${names.join(', ')}`);
      const text = doc.createElement('p');
      text.className = 'new-day-element-text';
      text.append(e.lines[0], doc.createElement('br'), e.lines[1]);
      box.append(text);
      if (e.kind === 'quests') {
        const pic = doc.createElement('span');
        pic.className = 'new-day-element-quests';
        const img = doc.createElement('img');
        img.src = NEW_DAY_QUEST_ICON;
        img.alt = '';
        img.width = 60;
        img.height = 40;
        const count = doc.createElement('span');
        count.className = 'new-day-quest-count';
        count.textContent = String(e.count);
        pic.append(img, count);
        box.append(pic);
      } else {
        for (const id of e.ids.slice(0, NEW_DAY_ELEMENT_ICONS)) {
          const src = icon(e.kind, id);
          if (!src) continue;
          const img = doc.createElement('img');
          img.className = 'new-day-element-icon';
          img.dataset.kind = e.kind;
          img.src = src;
          img.alt = '';
          img.width = 40;
          img.height = 40;
          img.decoding = 'async';
          box.append(img);
        }
      }
      boxEl.append(box);
    }
    boxEl.hidden = !elements.length;
  }
  return { line: newDayYesterdayLine(recap), elements: elements.map((e) => `${e.kind}:${e.count}`) };
}
