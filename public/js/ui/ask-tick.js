/**
 * A question with a tick to it (I960: "Remove … ?", "Keep them out"): Never mind has the focus, Escape is
 * Never mind, and nothing is ticked. In the look of js/buddy-chats.js. yes(ticked) runs on the first button.
 */
export function askWithTick({ title, text, tick, tickLine = '', yesLabel, noLabel, yes }) {
  const el = (tag, cls, words = '', attrs = {}) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (words) n.textContent = words;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const back = document.activeElement;
  const box = el('dialog', 'bchat', '', { role: 'alertdialog', 'aria-labelledby': 'ask-tick-title', 'aria-describedby': 'ask-tick-text', 'data-ask-tick': '' });
  const head = el('header', 'bchat-head');
  head.append(el('h2', 'bchat-title', title, { id: 'ask-tick-title' }));
  const form = el('form', 'bchat-form');
  const label = el('label', 'bchat-row is-tick');
  const check = el('input', '', '', { type: 'checkbox' });
  const words = el('span', '', tick);
  if (tickLine) words.append(el('small', 'bchat-note', tickLine));
  label.append(check, words);
  const acts = el('div', 'bchat-acts');
  const no = el('button', 'bchat-btn', noLabel, { type: 'button', autofocus: '' });
  const go = el('button', 'bchat-btn is-leave', yesLabel, { type: 'submit' });
  acts.append(no, go);
  form.append(el('p', '', text, { id: 'ask-tick-text' }), label, acts);
  box.append(head, form);
  no.addEventListener('click', () => box.close());
  box.addEventListener('close', () => { box.remove(); back?.focus?.({ preventScroll: true }); });
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => e.stopPropagation());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const on = check.checked;
    box.close();
    yes(on);
  });
  document.body.append(box);
  box.showModal();
  return box;
}
