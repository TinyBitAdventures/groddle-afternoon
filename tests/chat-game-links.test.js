/**
 * Links to an item or a place in chat (js/chat-game-links.js, js/chat-links.js, features/chat-game-links-feature.js):
 * Glitch's client links (RightSideManager.as CLIENT_LINK_WRAP, createClientLink, parseClientLink), the
 * verbs that make them (GetInfoDialog.as "Create link for chat", InteractionMenuController.as "Create Link
 * for Chat"), sending them in every chat, IMs too, drawing them as links named
 * by the game, and what a click opens. The client's lines are read when glitch-client is beside the repo.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GAME_LINK_TEXT,
  GAME_LINK_WRAP,
  cleanLinkLabel,
  expandChatLinks,
  forgetChatLinks,
  gameLinkMarkup,
  gameLinkSegments,
  gameLinkWords,
  itemChatLink,
  locationChatLink,
  pendingChatLinks,
  plainGameLinks,
  readGameLink,
  rememberChatLink,
} from '../public/js/chat-game-links.js?v=f6935cd8';
import { GAME_LINK_EVENT, appendLinkedText, bindChatLinks, quoteOf, setGameLinkLabels, setPlaceFinder, withoutBoldMarks } from '../public/js/chat-links.js?v=b227b1a5';
import { chatBubbleText } from '../public/js/ui/chat-input.js?v=230c3a36';
import { chatGameLinksFeature, expandForSend, findPlace, followChatLink, insertChatLink } from '../public/js/features/chat-game-links-feature.js?v=a8bd0325';
import { page } from './social-fake-dom.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = join(ROOT, '..', 'glitch-client', 'com/tinyspeck/engine');

const APPLE = '!##TS##!item|apple|Apple!##TS##!';
const HECHEY = '!##TS##!location|56#GA5101HF7F429V5|Hechey Track in Groddle Forest!##TS##!';

const savedDoc = globalThis.document;
afterEach(() => {
  forgetChatLinks();
  setGameLinkLabels(null);
  globalThis.document = savedDoc;
});

describe('the wire text (RightSideManager.as 76, 1332-1376)', () => {
  it('is the client\'s', { skip: !existsSync(CLIENT) && 'no glitch-client beside the repo' }, () => {
    const rsm = readFileSync(join(CLIENT, 'port/RightSideManager.as'), 'utf8');
    assert.match(rsm, new RegExp(`CLIENT_LINK_WRAP:String = '${GAME_LINK_WRAP}'`));
    const tsl = readFileSync(join(CLIENT, 'view/ui/TSLinkedTextField.as'), 'utf8');
    assert.match(tsl, /LINK_ITEM:String = 'item'/);
    assert.match(tsl, /LINK_LOCATION:String = 'location'/);
    assert.match(readFileSync(join(CLIENT, 'port/GetInfoDialog.as'), 'utf8'), new RegExp(`label: '${GAME_LINK_TEXT.itemVerb}'`));
    const imc = readFileSync(join(CLIENT, 'control/InteractionMenuController.as'), 'utf8');
    assert.match(imc, new RegExp(`label: '${GAME_LINK_TEXT.placeVerb}'`));
    assert.match(imc, new RegExp(`tooltip: '${GAME_LINK_TEXT.placeTip}'`));
    assert.match(imc, /street\.name\+' in '\+hub\.label, TSLinkedTextField\.LINK_LOCATION\+'\|'\+hub\.tsid\+'#'\+street\.tsid/);
  });

  it('makes item and place links, and only those', () => {
    assert.equal(gameLinkMarkup('item', 'apple', 'Apple'), APPLE);
    assert.equal(locationChatLink('56', 'GA5101HF7F429V5', 'Hechey Track', 'Groddle Forest').markup, HECHEY);
    assert.equal(locationChatLink('56', 'GA5101HF7F429V5', 'Hechey Track', 'Groddle Forest').display, '[Hechey Track in Groddle Forest]');
    assert.deepEqual(itemChatLink('apple', 'Apple'), { display: '[Apple]', markup: APPLE });
    assert.equal(gameLinkMarkup('external', 'https://example.com', 'x'), '');
    assert.equal(gameLinkMarkup('item', 'Bad Id', 'x'), '');
    assert.equal(gameLinkMarkup('item', 'apple', ''), '');
    assert.deepEqual(readGameLink('location', '56#LA5101HF7F429V5'), { kind: 'location', id: '56#GA5101HF7F429V5', hubId: '56', tsid: 'GA5101HF7F429V5' });
    assert.equal(cleanLinkLabel(`a|b${GAME_LINK_WRAP}c!`), 'a b c');
  });

  it('cuts a line into words and links; anything else wrapped is its label as words', () => {
    const segs = gameLinkSegments(`see ${APPLE} at ${HECHEY}!`);
    assert.deepEqual(segs.map((s) => [s.text, s.link?.kind || '']), [['see ', ''], ['Apple', 'item'], [' at ', ''], ['Hechey Track in Groddle Forest', 'location'], ['!', '']]);
    assert.deepEqual(gameLinkSegments('!##TS##!teleport|GA1|Free stuff!##TS##! now').map((s) => [s.text, s.link || null]), [['Free stuff now', null]]);
    assert.deepEqual(gameLinkSegments('cut !##TS##!item|apple|Ap').map((s) => s.text), ['cut !##TS##!item|apple|Ap'], 'half a link stays words');
    assert.equal(plainGameLinks(`an ${APPLE}`), 'an Apple');
    assert.equal(chatBubbleText(`an ${APPLE} for you`), 'an Apple for you', 'the bubble shows its name');
  });
});

describe('sending (InputField.as 315-360)', () => {
  it('turns each asked-for [label] into its link, staying under the length', () => {
    const p = [itemChatLink('apple', 'Apple')];
    assert.deepEqual(expandChatLinks('an [apple] please', p), { text: `an ${APPLE} please`, used: 1, left: [] });
    assert.deepEqual(expandChatLinks('nothing here', p), { text: 'nothing here', used: 0, left: p });
    assert.equal(expandChatLinks('x'.repeat(990) + ' [Apple]', p).used, 0, 'past 1,000 it stays [Apple]');
  });

  it('the pack card offers it, and it goes into the chat box', () => {
    const { doc, input } = page();
    globalThis.document = doc;
    const verbs = chatGameLinksFeature.packVerbs('apple');
    assert.deepEqual(verbs.map((v) => [v.id, v.label]), [['chat_link', 'Create link for chat']]);
    assert.deepEqual(chatGameLinksFeature.packVerbs('not_an_item_at_all'), []);
    input.value = 'look';
    const social = { showing: 'local', revealInput() { this.revealed = true; }, select(id) { this.showing = id; } };
    assert.equal(insertChatLink(itemChatLink('apple', 'Apple'), { doc, social }), input);
    assert.equal(input.value, 'look [Apple]');
    assert.equal(social.revealed, true);
    assert.deepEqual(pendingChatLinks().map((p) => p.display), ['[Apple]']);
    assert.equal(expandForSend(input.value, social).text, `look ${APPLE}`);
  });

  it('goes into the IM on show, and is sent there as a link (W526)', () => {
    const { doc, input } = page();
    globalThis.document = doc;
    forgetChatLinks();
    const social = { showing: 'im:7', revealInput() {}, select(id) { this.showing = id; } };
    insertChatLink(itemChatLink('apple', 'Apple'), { doc, social });
    assert.equal(social.showing, 'im:7');
    assert.equal(input.value, '[Apple]');
    assert.deepEqual(expandForSend('[Apple]'), { text: APPLE, used: 1, left: [] });
  });

  it('a link asked for in one chat\'s box waits while the other chat sends', () => {
    const [apple, track] = [itemChatLink('apple', 'Apple'), locationChatLink('56', 'GA5101HF7F429V5', 'Hechey Track', 'Groddle Forest')];
    const out = expandChatLinks('an [Apple]', [apple, track]);
    assert.deepEqual([out.used, out.left], [1, [track]]);
    rememberChatLink(apple);
    forgetChatLinks(out.left);
    assert.deepEqual(pendingChatLinks(), [track]);
    forgetChatLinks();
  });

  it('a sent line is edited and quoted in words, and goes back as it was', () => {
    const line = `${APPLE} and ${APPLE} by ${HECHEY}!`;
    const { text, links } = gameLinkWords(line);
    assert.equal(text, '[Apple] and [Apple] by [Hechey Track in Groddle Forest]!');
    assert.equal(expandChatLinks(text, links).text, line);
    assert.equal(quoteOf('Ada', HECHEY), '> Ada: [Hechey Track in Groddle Forest]\n');
    assert.equal(withoutBoldMarks(`**go** to ${HECHEY}`), 'go to Hechey Track in Groddle Forest');
  });

  it('the Map\'s street menu makes "<street> in <region>"', () => {
    assert.equal(chatGameLinksFeature.chatLinkForStreet({ tsid: 'GA5101HF7F429V5', hubId: '56', label: 'Hechey Track', hubName: 'Groddle Forest' }).display, '[Hechey Track in Groddle Forest]');
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /features\.query\('chatLinkForStreet'/);
    assert.match(game, /label: GAME_LINK_TEXT\.placeVerb/);
    assert.match(game, /reason: building \? GAME_LINK_TEXT\.placeNoNav : ''/);
  });
});

describe('drawing and following a link', () => {
  it('draws it as a link named by the game, the rest as words and addresses', () => {
    const { doc } = page();
    const li = doc.createElement('li');
    setGameLinkLabels((link) => (link.kind === 'item' && link.id === 'apple' ? 'Apple (the game\'s name)' : ''));
    const n = appendLinkedText(li, `buy an ${APPLE} at https://groddleafternoon.com/ or ${HECHEY}`, { doc });
    assert.equal(n, 3);
    const links = li.querySelectorAll('a');
    assert.deepEqual(links.map((a) => [a.getAttribute('data-game-link'), a.getAttribute('data-game-id'), a.textContent]), [
      ['item', 'apple', "Apple (the game's name)"],
      [null, null, 'https://groddleafternoon.com/'],
      ['location', '56#GA5101HF7F429V5', 'Hechey Track in Groddle Forest'],
    ]);
    assert.equal(links[0].getAttribute('href'), '#', 'the game follows it, never the browser');
  });

  it('a listed place typed as "[street in region]" is its link; other words, code and [link](address) are not (W526)', () => {
    const { doc } = page();
    const streets = { GA5101HF7F429V5: { label: 'Hechey Track', hubId: '56', hubName: 'Groddle Forest' }, GZZZZZZZZZZZZ1: { label: 'Hidden', hubId: '56', hubName: 'Groddle Forest', unlisted: true } };
    setPlaceFinder((words) => findPlace(words, null, streets));
    const draw = (text) => {
      const li = doc.createElement('li');
      appendLinkedText(li, text, { doc });
      return [li.querySelectorAll('a').map((a) => a.getAttribute('data-game-id')), li.textContent];
    };
    try {
      assert.deepEqual(draw('see [hechey track in Groddle Forest], now')[0], ['56#GA5101HF7F429V5']);
      assert.deepEqual(draw(`${APPLE} [Hechey Track in Groddle Forest]`)[0], ['apple', '56#GA5101HF7F429V5']);
      for (const text of ['[Hidden in Groddle Forest]', '[one in a million]', '[Apple]', '`[Hechey Track in Groddle Forest]`']) {
        assert.deepEqual(draw(text), [[], text.replaceAll('`', '')]);
      }
      assert.deepEqual(draw('[Hechey Track in Groddle Forest](https://groddleafternoon.com/)')[0], [null]);
    } finally {
      setPlaceFinder(null);
    }
  });

  it('a click sends the game the link', () => {
    const { doc, game } = page();
    const li = doc.createElement('li');
    game.append(li);
    appendLinkedText(li, `an ${APPLE}`, { doc });
    const got = [];
    const win = { CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } }, dispatchEvent: (e) => got.push(e) };
    bindChatLinks(game, { doc, win });
    const e = li.querySelector('a').click();
    assert.equal(e.defaultPrevented, true);
    assert.deepEqual(got.map((x) => [x.type, x.detail.kind, x.detail.id]), [[GAME_LINK_EVENT, 'item', 'apple']]);
  });

  it('an item opens its Get Info where there is one, else its Encyclopedia page; a place opens the Map', () => {
    const calls = [];
    const engine = (info) => ({
      setData() {},
      query: (name, id) => (name === 'showItemInfo' && info ? (calls.push(['info', id]), true) : null),
      openEncyclopedia: (s) => calls.push(['encyclopedia', s.id, s.name]),
      openLocationLink: (l) => (calls.push(['map', l]), true),
    });
    followChatLink(engine(true), { kind: 'item', id: 'apple' });
    followChatLink(engine(false), { kind: 'item', id: 'apple' });
    followChatLink(engine(false), { kind: 'location', id: '56#GA5101HF7F429V5' });
    assert.equal(followChatLink(engine(false), { kind: 'external', id: 'x' }), false);
    assert.deepEqual(calls, [['info', 'apple'], ['encyclopedia', 'apple', 'Apple'], ['map', 'location|56#GA5101HF7F429V5']]);
  });

  it('an item link opens the Get Info window (engine.openItemInfo) once both have landed', () => {
    const calls = [];
    const engine = {
      setData() {},
      query: () => null,
      openItemInfo: (cls) => calls.push(['getinfo', cls]),
      openEncyclopedia: (s) => calls.push(['encyclopedia', s.id]),
    };
    assert.equal(followChatLink(engine, { kind: 'item', id: 'apple' }), true);
    // An id the game has no item for still goes to its Encyclopedia page.
    followChatLink(engine, { kind: 'item', id: 'no_such_item_zz' });
    assert.deepEqual(calls, [['getinfo', 'apple'], ['encyclopedia', 'no_such_item_zz']]);
  });
});
