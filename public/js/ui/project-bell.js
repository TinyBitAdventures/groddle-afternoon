/**
 * The switch and the Next stage needs list on a Projects card (I469, ours). js/ui/projects-sheet.js projectCard puts
 * them in; js/project-bells.js has the words and the rules. The switch is the settings window's (style.css
 * .social-switch), a real checkbox, so it takes Tab and Space. Everything is set as text.
 *
 * QA hooks: [data-pj-bell=<job id>] the switch, [data-pj-next] the list.
 */

import { BELL_TEXT } from '../project-bells.js?v=4c1e9a07';

/**
 * @param {Document} doc
 * @param {object} e a projectEntry
 * @param {{ on: boolean, note: string }|null} bell null: this project has nothing that opens later
 * @param {(on: boolean, e: object) => void} onBell
 */
export function bellRow(doc, e, bell, onBell) {
  if (!bell) return null;
  const row = doc.createElement('label');
  row.className = 'pj-bell';
  const sw = doc.createElement('input');
  sw.setAttribute('type', 'checkbox');
  sw.setAttribute('role', 'switch');
  sw.className = 'social-switch pj-bell-switch';
  sw.dataset.pjBell = e.jobId;
  sw.checked = Boolean(bell.on);
  const words = doc.createElement('span');
  words.className = 'pj-bell-words';
  const what = doc.createElement('b');
  what.textContent = e.waiting ? BELL_TEXT.waiting : BELL_TEXT.running;
  const note = doc.createElement('span');
  note.className = 'pj-bell-note';
  note.textContent = bell.note || '';
  words.append(what, note);
  sw.setAttribute('aria-label', `${what.textContent}: ${e.title}`);
  sw.addEventListener('change', () => onBell?.(Boolean(sw.checked), e));
  row.append(sw, words);
  return row;
}

/** The next phase's own needs, closed until opened; null when it is not known or there is none. */
export function nextNeeds(doc, e, needRow, open = null) {
  if (e.finished || !e.next?.length) return null;
  const key = `${e.jobId}:next`;
  const box = doc.createElement('details');
  box.className = 'pj-needs pj-next';
  box.dataset.pjNext = '';
  if (open?.has(key)) box.open = true;
  box.addEventListener('toggle', () => {
    if (box.open) open?.add(key);
    else open?.delete(key);
  });
  const head = doc.createElement('summary');
  head.textContent = `${BELL_TEXT.nextNeeds} (${e.next.length})`;
  const list = doc.createElement('ul');
  list.className = 'pj-need-list';
  for (const n of e.next) list.append(needRow(doc, n));
  box.append(head, list);
  return box;
}
