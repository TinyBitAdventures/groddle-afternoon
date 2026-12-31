/**
 * Where your grave is, said when you croak, and Ask to be mourned (I1385, Austin 2026-12-31: the street only, no exact
 * spot; one press sends one line to Global Chat, once per croak). Glitch said only "You croaked!" and told nobody where.
 *
 * The street is named only when it is one everybody finds on the Map (js/named-place.js), so never a home, a hall, a
 * party or a race. The button shows online only, while the grave stands for the others there (features/graves-mp-feature.js)
 * and nobody has mourned or celebrated it. The line goes out as any line you say in Global: its filter, its limits, its Report.
 *
 * features/hell-feature.js shows the message; features/graves-mp-feature.js holds the ask.
 */
export const MOURN_ASK_WAIT_MS = 6000;

export const MOURN_TEXT = Object.freeze({
  ask: 'Ask to be mourned',
  ok: 'OK',
  gone: 'It goes when you get out, or after an hour.',
  says: 'Asking says so in Global Chat, once.',
  sent: 'You asked in Global Chat.',
  notSent: 'That was not sent to Global Chat. You can try again.',
  line: (link) => `I croaked on ${link}. Would anyone come and mourn me?`,
});

/** PURE: the words after the croak's own, as engine.prompt parts; [] for a grave whose place is not named. */
export function graveParts(place, { asks = false } = {}) {
  if (!place) return [];
  return ['\n\nYour grave is on ', { b: place.label }, `${place.hubName ? ` in ${place.hubName}` : ''}.${asks ? ` ${MOURN_TEXT.gone} ${MOURN_TEXT.says}` : ''}`];
}

/** PURE: a croak's message as engine.prompt takes it: `parts` for the bold street, `text` the same in plain words. */
export function croakPrompt(text, place, { asks = false } = {}) {
  const more = graveParts(place, { asks });
  if (!more.length) return { text };
  return { text: [text, ...more].map((p) => (typeof p === 'string' ? p : p.b)).join(''), parts: [text, ...more] };
}

/**
 * One croak's ask. `say(text)` puts a line in Global (false: it cannot), `joined()` whether Global is open, `open()` opens
 * it. It counts as asked once the server has said the line back (heard), so a line that was refused can be tried again.
 * `done(sent)` is told once a try.
 */
export function createMournAsk({ say, joined, open, done, waitMs = MOURN_ASK_WAIT_MS, later = (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); } }) {
  let asked = 0; // the croak that has been asked for
  let trying = null; // { croak, line, sent, stop }

  function end(sent) {
    if (!trying) return;
    const t = trying;
    trying = null;
    t.stop();
    if (sent) asked = t.croak;
    done(sent, t.croak);
  }
  function send() {
    if (!trying || trying.sent) return;
    trying.sent = true;
    if (say(trying.line) === false) end(false);
  }

  return {
    /** May the button show for this croak? */
    free: (croak) => croak > 0 && asked !== croak && trying?.croak !== croak,
    ask(croak, line) {
      if (!this.free(croak) || trying || !line) return false;
      trying = { croak, line, sent: false, stop: () => {} };
      const stop = later(() => end(false), waitMs);
      if (trying) trying.stop = stop;
      if (joined()) send();
      else open();
      return true;
    },
    /** Global opened on this connection. */
    opened: () => send(),
    /** A line of your own came back from Global. */
    heard(text) {
      if (trying?.sent && String(text) === trying.line) end(true);
    },
  };
}
