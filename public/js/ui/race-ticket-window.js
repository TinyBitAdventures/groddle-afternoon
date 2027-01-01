/**
 * A Race Ticket's window online (Austin 2026-12-31): the challenge goes to the street, and with the box ticked to
 * everybody online too (js/race-calls.js). Not ticked to begin with. Escape and Never mind keep the ticket. In the
 * look of js/buddy-chats.js. go(everybody) runs on Challenge; alone: nobody else is on the street, so only a
 * challenge to everybody can go out.
 */
import { RACE_CALL_TEXT as T } from '../race-calls.js?v=00d6206a';

export function openRaceTicketWindow({ title, text, icon = '', alone = false, go }) {
  document.querySelector('[data-race-ticket-window]')?.close();
  const el = (tag, cls, words = '', attrs = {}) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (words) n.textContent = words;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const back = document.activeElement;
  const box = el('dialog', 'bchat race-ticket', '', { 'aria-labelledby': 'race-ticket-title', 'aria-describedby': 'race-ticket-text', 'data-race-ticket-window': '' });
  const head = el('header', 'bchat-head');
  const name = el('h2', 'bchat-title', title, { id: 'race-ticket-title' });
  if (icon) {
    const img = el('img', 'race-ticket-icon', '', { src: icon, alt: '' });
    head.style.justifyContent = 'flex-start';
    img.style.cssText = 'flex: none; width: 34px; height: 34px; object-fit: contain;';
    head.append(img);
  }
  head.append(name);
  const form = el('form', 'bchat-form');
  const label = el('label', 'bchat-row is-tick');
  const check = el('input', '', '', { type: 'checkbox', 'data-race-ask-everybody': '' });
  const words = el('span', '', T.tick);
  words.append(el('small', 'bchat-note', T.tickLine));
  label.append(check, words);
  const only = el('p', 'bchat-said', alone ? T.alone : '', { role: 'status', 'data-race-ticket-alone': '' });
  const acts = el('div', 'bchat-acts');
  const no = el('button', 'bchat-btn', T.no, { type: 'button' });
  const yes = el('button', 'bchat-btn is-main', T.challenge, { type: 'submit', 'data-race-ticket-go': '' });
  acts.append(no, yes);
  form.append(el('p', '', text, { id: 'race-ticket-text' }), label, only, el('p', 'bchat-note', T.here), acts);
  box.append(head, form);
  const draw = () => {
    yes.disabled = alone && !check.checked;
    only.textContent = yes.disabled ? T.alone : '';
  };
  check.addEventListener('change', draw);
  draw();
  no.addEventListener('click', () => box.close());
  box.addEventListener('close', () => { box.remove(); back?.focus?.({ preventScroll: true }); });
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => e.stopPropagation());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (yes.disabled) return;
    const everybody = check.checked;
    box.close();
    go(everybody);
  });
  document.body.append(box);
  box.showModal();
  (alone ? check : yes).focus();
  return box;
}
