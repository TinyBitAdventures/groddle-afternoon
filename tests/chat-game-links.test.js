/**
 * Links to an item or a place in chat (js/chat-game-links.js, js/chat-links.js, features/chat-game-links-feature.js):
 * Glitch's client links (RightSideManager.as CLIENT_LINK_WRAP, createClientLink, parseClientLink), the
 * verbs that make them (GetInfoDialog.as "Create link for chat", InteractionMenuController.as "Create Link
 * for Chat"), sending them in Local, channels and the party but never an IM, drawing them as links named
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
  itemChatLink,
  locationChatLink,
  pendingChatLinks,
  plainGameLinks,
  readGameLink,
} from '../public/js/chat-game-links.js?v=de87fe7b';
import { GAME_LINK_EVENT, appendLinkedText, bindChatLinks, setGameLinkLabels } from '../public/js/chat-links.js?v=edeb8d65';
import { chatBubbleText } from '../public/js/ui/chat-input.js?v=5289fa8a';
import { chatGameLinksFeature, expandForSend, followChatLink, insertChatLink } from '../public/js/features/chat-game-links-feature.js?v=338601f5';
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
    assert.deepEqual(expandChatLinks('an [apple] please', p), { text: `an ${APPLE} please`, used: 1 });
    assert.deepEqual(expandChatLinks('nothing here', p), { text: 'nothing here', used: 0 });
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

  it('never in an IM: the link goes to Local, and an IM\'s words go as typed', () => {
    const { doc, input } = page();
    globalThis.document = doc;
    const social = { showing: 'im:7', revealInput() {}, select(id) { this.showing = id; } };
    insertChatLink(itemChatLink('apple', 'Apple'), { doc, social });
    assert.equal(social.showing, 'local');
    assert.equal(input.value, '[Apple]');
    assert.deepEqual(expandForSend('[Apple]', { showing: 'im:7' }), { text: '[Apple]', used: 0 });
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
