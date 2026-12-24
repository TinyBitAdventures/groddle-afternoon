/**
 * Player request #839 (Austin's /groddle-check direction 2026-11-30), four points, both interfaces:
 *  (a) wherever a station is named, its region follows, both in bold where the words can be bold:
 *      the train's announcements and their activity log line, the Get off train? prompt, the line
 *      map's footer, the ticket window's Next Stop lines, the GPS pill's Next line (plain, short);
 *  (b) the GPS pill on the train drops the arrow's column (no-arrow), so its words start at the left;
 *  (c) the ticket window writes the fare as every price is written (50₡, js/price.js priceText);
 *  (d) the ticket buttons read "Red Line (50₡)" and "Blue Line (50₡)", each in its line's colour
 *      (LINE_COLOURS) with a small ticket, the words readable on it.
 * Run: node --test tests/subway-region-839.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LINE_TOKENS,
  announce,
  findStation,
  lineText,
  messageParts,
  messageText,
  stationPlace,
  ticketOffer,
} from '../public/js/subway.js?v=43d1ddd7';
import { resolveTokens } from './css-tokens.js';
import { parseColour } from '../tools/tokens/colour.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const feature = readFileSync(join(ROOT, 'public/js/features/subway-feature.js'), 'utf8');
const routes = readFileSync(join(ROOT, 'public/js/features/map-routes-feature.js'), 'utf8');
const mallos = findStation('Mallos Means');

describe('#839 (a) a station is named with its region', () => {
  it('the station knows its region (subway-line.js hubName)', () => {
    assert.equal(mallos.hubName, 'Bortola');
    assert.equal(stationPlace(mallos), 'Mallos Means in Bortola');
  });

  it('the announcements: "The next stop is Mallos Means in Bortola", station and region in bold', () => {
    const msg = announce.nextStop(mallos);
    assert.equal(messageText(msg), 'The next stop is Mallos Means in Bortola, arriving in 10 seconds.');
    assert.deepEqual(messageParts(msg), ['The next stop is ', { b: 'Mallos Means' }, ' in ', { b: 'Bortola' }, ', arriving in 10 seconds.']);
    assert.equal(messageText(announce.arrived(mallos)), 'The train has arrived at Mallos Means in Bortola.');
    assert.equal(messageText(announce.doorsClose(mallos)), 'This train will depart for Mallos Means in Bortola in a few seconds.');
  });

  it('the Get off train? prompt', () => {
    assert.deepEqual(messageParts(announce.getOff(mallos)), ['This stop is ', { b: 'Mallos Means' }, ' in ', { b: 'Bortola' }, '. Get off train?']);
  });

  it('the line map footer', () => {
    const grange = findStation('Gregarious Grange');
    assert.equal(messageText(lineText.at(mallos)), 'The train is at Mallos Means in Bortola.');
    assert.equal(messageText(lineText.between(grange, mallos)), `The train is between Gregarious Grange in ${grange.hubName} and Mallos Means in Bortola.`);
    assert.equal(messageText(lineText.getOffAt(mallos, 2)), 'You get off at Mallos Means in Bortola, 2 stops from here.');
  });

  it('the ticket window names each line\'s next stop with its region', () => {
    const offer = ticketOffer(mallos.id);
    for (const line of offer.lines) assert.ok(line.nextHub, `${line.name} next stop ${line.next} has its region`);
    assert.match(feature, /' Next Stop: ', \.\.\.messageNodes\(\{ text: '\{name\}', name: line\.next, hub: line\.nextHub/);
  });

  it('the feature draws messages in bold: the announcement, its activity line (html), dialog words, the footer', () => {
    const show = feature.slice(feature.indexOf('function showAnnouncement('), feature.indexOf('function clearAnnouncement('));
    assert.match(show, /el\.append\(\.\.\.messageNodes\(msg\)\)/);
    // #1186: the log keeps the line (html) with no notice card under the overlay.
    assert.match(show, /engine\.notify\?\.log\?\.\(plain, \{ html: html\.includes\('<b>'\) \? html : null \}\)/);
    assert.doesNotMatch(show, /pushActivity/);
    assert.match(feature, /p\.append\(\.\.\.messageNodes\(text\)\)/);
    // #1186: the stop's prompt is in the corner prompt stack; lane auditfix: its words go as parts, the
    // station and region in bold (tests/subway-get-off-bold-839.test.js), its plain text kept.
    assert.match(feature, /const msg = announce\.getOff\(station\);/);
    assert.match(feature, /parts: \[mine, \.\.\.messageParts\(msg\)\],/);
    for (const call of ['announce.doorsClose(ev.next)', 'announce.nextStop(ev.next)', 'announce.arrived(ev.station)']) assert.ok(feature.includes(call), call);
    assert.match(feature, /lineMap\.now\.replaceChildren\(\.\.\.messageNodes\(/);
  });
});

describe('#839 (b) the GPS pill on the train has no empty arrow column', () => {
  it('a no-arrow class takes the arrow out and the grid down to two columns', () => {
    assert.match(routes, /\.route-gps\.no-arrow\{grid-template-columns:1fr auto auto\}/, 'the words, the hops and the close button');
    assert.match(routes, /\.route-gps\.no-arrow \.route-gps-arrow\{display:none\}/);
    assert.match(routes, /g\.el\.classList\.toggle\('no-arrow', Boolean\(text\.offPath \|\| text\.noArrow\)\)/);
    assert.doesNotMatch(routes, /arrow\.style\.visibility/, 'no hidden arrow holding its 30 px column');
  });
});

describe('#839 (c, d) the ticket window', () => {
  const offer = ticketOffer(mallos.id);

  it('writes the fare as every price is written: "Train tickets 50₡."', () => {
    assert.equal(offer.title, 'Train tickets 50₡.');
    assert.doesNotMatch(JSON.stringify(offer), /50C/);
  });

  it('labels the buttons "Red Line (50₡)" and "Blue Line (50₡)", each naming its line', () => {
    assert.deepEqual(offer.choices.slice(0, 2).map((c) => [c.label, c.line]), [['Red Line (50₡)', 'forwards'], ['Blue Line (50₡)', 'backwards']]);
  });

  it('draws each in its line\'s colour (LINE_COLOURS) with a small inline ticket', () => {
    assert.match(feature, /btn\.style\.setProperty\('--line-colour', LINE_COLOURS\[choice\.line\]\)/);
    assert.match(feature, /btn\.insertAdjacentHTML\('afterbegin', TICKET_SVG\)/);
    assert.match(feature, /const TICKET_SVG = '<svg class="subway-ticket-icon"[^']*aria-hidden="true"/);
    assert.match(feature, /button\.subway-ticket \{[^}]*background: var\(--line-colour\); color: var\(--text-inverse\);/);
  });

  it('the words are readable on both colours (4.5:1 or better)', () => {
    const lum = (c) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const text = parseColour(resolveTokens('var(--text-inverse)'));
    for (const token of Object.values(LINE_TOKENS)) {
      const bg = parseColour(resolveTokens(`var(${token})`));
      const [a, b] = [lum(text), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      assert.ok(ratio >= 4.5, `${token}: ${ratio.toFixed(2)}:1`);
    }
  });
});
