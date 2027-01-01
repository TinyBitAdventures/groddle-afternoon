/**
 * I845 (the register's auction-slip): a seller's few words with what a shop box sells, as an auction's slip
 * (I718) in a second place. A Storage Display Box in a house or on a Tower floor (js/features/home-storage-
 * feature.js) and a Group Hall's shop box (js/features/group-hall-social-feature.js) share these parts: the
 * slip under the price, the strip a buyer reads, and Report slip.
 *
 * Online the site keeps the words, cleans and filters them and takes them off when the box stops selling
 * (groddle-afternoon-site src/BoxSlips.php), and says how long one may be: a site that says nothing keeps none,
 * so nothing is offered. Offline the box's own row keeps them (home-storage.js setSdbPrice).
 */
import { AUCTION_TEXT, slipWords } from './auctions.js?v=3385e17c';
import { GROUND_NOTE_TEXT } from './ground-notes.js?v=ecf380c9';

/** The longest slip offline, as the site's (LedgerAuction::SLIP_MAX). */
export const BOX_SLIP_MAX = 140;

export const BOX_SLIP_TEXT = Object.freeze({
  label: AUCTION_TEXT.slipLabel,
  hint: (left) => `If you like, say something about it. Buyers see it as your own words. ${left} ${left === 1 ? 'letter' : 'letters'} left.`,
  from: AUCTION_TEXT.slipFrom,
  tip: 'The seller wrote this. It changes nothing about the item.',
  report: AUCTION_TEXT.reportSlip,
  reportKicker: 'Slip · on a shop box',
  reportTitle: AUCTION_TEXT.reportSlipTitle,
  reportHint: AUCTION_TEXT.reportSlipHint,
  reported: AUCTION_TEXT.slipReported,
  reportedAlready: AUCTION_TEXT.slipReportedAlready,
});

/** A slip as one plain line, cut to length; '' for none. */
export const boxSlip = (raw, max = BOX_SLIP_MAX) => slipWords(raw, max);

function el(tag, attrs = {}, text = '') {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text) n.textContent = text;
  return n;
}

/** The price window's slip box: { root, value() }. Enter makes no new line (a slip is one line): it is `onEnter`'s. */
export function slipField({ value = '', max = BOX_SLIP_MAX, onEnter } = {}) {
  const root = el('label', { class: 'hst-slip-in', 'data-hst-slip-field': '' });
  root.append(el('span', {}, BOX_SLIP_TEXT.label));
  const input = el('textarea', { rows: '2', maxlength: String(max), spellcheck: 'true', dir: 'auto', 'data-hst-slip': '' });
  input.value = boxSlip(value, max);
  const left = el('small');
  const count = () => { left.textContent = BOX_SLIP_TEXT.hint(Math.max(0, max - input.value.length)); };
  input.addEventListener('input', count);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    onEnter?.();
  });
  count();
  root.append(input, left);
  return { root, value: () => boxSlip(input.value, max) };
}

/** What a buyer reads under the price, marked as the seller's own words, with Report when it can be reported. */
export function slipStrip(slip, { onReport = null } = {}) {
  const root = el('div', { class: 'hst-slip', 'data-hst-slip-strip': '', title: BOX_SLIP_TEXT.tip });
  const words = el('p');
  words.append(el('b', {}, BOX_SLIP_TEXT.from), document.createTextNode(' '), el('q', { dir: 'auto' }, slip));
  root.append(words);
  if (onReport) {
    const b = el('button', { type: 'button', class: 'hst-slip-report', 'data-hst-slip-report': '' }, BOX_SLIP_TEXT.report);
    b.addEventListener('click', onReport);
    root.append(b);
  }
  return root;
}

/**
 * Report slip, in the game's own report card (`openReportView`, js/note-view.js): `send(body)` posts
 * { why, saw } to the site and answers its { status }, or throws with the words to show.
 */
export function reportBoxSlip(openReportView, { slip, send, toast }) {
  return openReportView({
    kicker: BOX_SLIP_TEXT.reportKicker,
    title: BOX_SLIP_TEXT.reportTitle,
    label: GROUND_NOTE_TEXT.reportLabel,
    hint: BOX_SLIP_TEXT.reportHint,
    send: GROUND_NOTE_TEXT.reportSend,
    onSend: async (why) => {
      try {
        const a = await send({ why: String(why || '').slice(0, 500), saw: slip });
        const text = a?.status === 'already' ? BOX_SLIP_TEXT.reportedAlready : BOX_SLIP_TEXT.reported;
        toast?.(text, 2600);
        return { ok: true, text };
      } catch (err) {
        return { ok: false, text: err?.message || GROUND_NOTE_TEXT.reportFailed };
      }
    },
  });
}
