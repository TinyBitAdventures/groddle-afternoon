/**
 * R63 (2026-12-13): Glitchmas Cards arrived blank. Glitch kept a card's words on the item itself
 * (glitch-GameServerJS items/glitchmas_card.js: which_poem 25-30, onCreate 272-285; Sign 157-193 makes the
 * signer its last_editor; only the signer changes its title and body, onInputBoxResponse 287-306, 150 and
 * 1000 characters; Read 195-230 shows them filtered, "Signed by" the signer). The remake kept one row per
 * card in the seasons slice, beside the pack, so a card given, mailed or traded arrived as a new unsigned
 * card. Now each copy carries its words (js/tools.js copy tags, js/copy-tags.js `card`, js/glitchmas-cards.js),
 * and between players a signed card travels as { poem, key } with its words and signer kept by the site.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

// The smallest DOM note-view.js needs: every node is kept, with its listeners, so a test can press a button.
const nodes = [];
function fakeNode(tag) {
  const n = {
    tag, children: [], parentElement: null, className: '', style: {}, _text: '', value: '', listeners: {},
    classList: { contains: (c) => (n.className || '').split(' ').includes(c), add() {}, remove() {}, toggle() {} },
    setAttribute() {}, removeAttribute() {}, focus() {}, querySelector: () => null,
    addEventListener(k, fn) { (n.listeners[k] ||= []).push(fn); }, removeEventListener() {},
    appendChild(c) { c.parentElement = n; n.children.push(c); return c; },
    removeChild(c) { n.children = n.children.filter((x) => x !== c); c.parentElement = null; },
    remove() { n.parentElement?.removeChild(n); },
    set textContent(v) { n._text = v; },
    get textContent() { return n._text; },
    set innerHTML(_v) { n.children = []; },
  };
  nodes.push(n);
  return n;
}
globalThis.document = {
  head: fakeNode('head'), body: fakeNode('body'), baseURI: 'https://groddle.localhost/play/online/',
  createElement: fakeNode, getElementById: () => null,
  addEventListener() {}, removeEventListener() {},
};
globalThis.requestAnimationFrame ||= () => 0;

const { seasonsFeature } = await import('../public/js/features/seasons-feature.js?v=d2cfd298');
const { createInventory, addItem, countItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { SEASON_DATA } = await import('../public/js/seasons-data.js?v=b5174bc9');
const { bindToolInventory, cleanCopyTag, copyTags, createToolConditionState, leavingCopyTag, normalizeToolConditionState, receiveToolCopies, receiveToolCopy, takeToolCopy } = await import('../public/js/tools.js?v=0ee68ad3');
const { closeNoteView } = await import('../public/js/note-view.js?v=309ed2ae');
const { keptLine } = await import('../public/js/kept-with-you.js?v=62cbfd95');
const { CARD_TEXT } = await import('../public/js/glitchmas-cards.js?v=79becf4a');

const CARD = 'glitchmas_card';

/** What the open card shows: its title, body, byline and buttons. */
function shownCard() {
  const live = nodes.filter((n) => n.className === 'note-card').at(-1);
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  if (live) walk(live);
  const text = (pick) => all.filter(pick).map((n) => n._text).at(-1) ?? '';
  return {
    title: text((n) => n.tag === 'h2'),
    body: text((n) => n.className === 'note-body'),
    byline: text((n) => n.className === 'note-byline'),
    buttons: all.filter((n) => n.tag === 'button').map((n) => n._text),
    press(label) { all.find((n) => n.tag === 'button' && n._text === label).listeners.click.forEach((f) => f({})); },
    write(title, body) {
      const again = [];
      const w = (n) => { again.push(n); n.children.forEach(w); };
      walk(live);
      w(live);
      again.find((n) => n.tag === 'input').value = title;
      again.find((n) => n.tag === 'textarea').value = body;
      again.find((n) => n.tag === 'form').listeners.submit.forEach((f) => f({ preventDefault() {} }));
    },
  };
}

/** The site's groddle/v1/glitchmas-cards, in memory: the signer is whoever is signed in (`me`). */
function siteFor(store, me, name) {
  store.names[me] = name;
  return {
    async publishGlitchmasCard({ op, card }) {
      store.calls.push(['publish', me]);
      const key = (store.next++).toString(16).padStart(16, '0');
      store.cards[key] = { key, poem: card.poem, title: card.title, body: card.body, signer: { id: me, name }, at: 1_765_000_000, op };
      return { status: 'published', card: store.cards[key] };
    },
    async glitchmasCard(key) {
      store.calls.push(['read', me]);
      if (!store.cards[key]) throw Object.assign(new Error('missing'), { status: 404 });
      return store.cards[key];
    },
  };
}

function player(id, mode = 'multiplayer') {
  const inv = createInventory();
  const toolState = bindToolInventory(createToolConditionState(), inv);
  const params = { season: 'glitchmas' };
  return {
    id, inv, toolState, mode, started: true, param: (k) => params[k] ?? null, player: { x: 100, y: 100 }, interactables: [],
    query: (k) => (k === 'realtimeClient' && mode === 'multiplayer' ? { me: { id } } : undefined),
    activity: [], pushActivity(l) { this.activity.push(l); }, say() {}, save() {}, setData() {}, achievement() {}, playSound() {}, refreshPack() {},
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
let clock = 1_000_000;
async function tick(engine) {
  clock += 1500;
  seasonsFeature.onTick(16, clock, engine);
  await flush();
}

/** Ada signs and writes on both her cards, then waits for the site to keep them (keys). */
async function adaSignsTwo(store) {
  const ada = player(7);
  addItem(ada.inv, CARD, 2);
  seasonsFeature._reset();
  seasonsFeature.restore({}, ada);
  seasonsFeature.init?.(ada);
  seasonsFeature._setCardAccount(siteFor(store, 7, 'Ada'));
  for (const [copy, title, body] of [[0, 'To Bo', 'Merry Glitchmas, Bo!'], [1, 'To Cy', 'Happy snowy days, Cy.']]) {
    seasonsFeature.runPackVerb(CARD, 'sign', ada, { copy });
    const view = shownCard();
    assert.match(view.byline, /^Signed by you/, 'signing makes you its signer (readNote 343-345)');
    view.press('Write on it');
    shownCard().write(title, body);
    closeNoteView();
  }
  assert.equal(keptLine(CARD), CARD_TEXT.wait, 'online a card waits the moment before the site keeps its words');
  for (let k = 0; k < 4; k++) await tick(ada);
  assert.equal(keptLine(CARD), '', 'kept: it may travel');
  return ada;
}

describe('R63 Glitchmas Cards keep their own words', () => {
  let store;
  beforeEach(() => {
    store = { cards: {}, names: {}, calls: [], next: 0xa1 };
    nodes.length = 0;
  });

  it('a card sent arrives with its words and its signer (give)', async () => {
    const ada = await adaSignsTwo(store);
    const tags = copyTags(ada.toolState, CARD);
    assert.ok(tags.every((t) => t?.key && t.by === 'player'), `each signed copy has a key: ${JSON.stringify(tags)}`);
    // Give the first card (gifts-feature: leavingCopyTag with the copy picked), as the server and site clean it.
    const sent = cleanCopyTag(CARD, leavingCopyTag(ada.toolState, CARD, 1, 0));
    assert.deepEqual(sent, { poem: tags[0].poem, key: tags[0].key }, 'it travels as its poem and key');
    const bo = player(9);
    seasonsFeature._setCardAccount(siteFor(store, 9, 'Bo'));
    addItem(bo.inv, CARD, 1);
    receiveToolCopy(bo.toolState, CARD, null, 1, sent);
    seasonsFeature.runPackVerb(CARD, 'read', bo, { copy: 0 });
    await flush();
    const view = shownCard();
    assert.equal(view.title, 'To Bo');
    assert.equal(view.body, 'Merry Glitchmas, Bo!');
    assert.match(view.byline, /^Signed by Ada/);
    assert.ok(!view.buttons.includes('Write on it'), 'only its signer may change it');
    closeNoteView();
    // Bo's pack offers Read on it, not Sign.
    assert.deepEqual(seasonsFeature.packVerbs(CARD, bo, { copy: 0 }).map((v) => v.id), ['read']);
  });

  it('words written on a card left open while the site keeps it still stick (the two-player check)', async () => {
    const ada = player(7);
    addItem(ada.inv, CARD, 1);
    seasonsFeature._reset();
    seasonsFeature.restore({}, ada);
    seasonsFeature.init?.(ada);
    seasonsFeature._setCardAccount(siteFor(store, 7, 'Ada'));
    seasonsFeature.runPackVerb(CARD, 'sign', ada, { copy: 0 });
    // The site keeps the signed poem (its own time, in seconds) while the card is still open.
    for (let k = 0; k < 4; k++) await tick(ada);
    assert.ok(copyTags(ada.toolState, CARD)[0]?.key, 'kept under a key');
    shownCard().press('Write on it');
    shownCard().write('To Bo', 'Written while it was kept.');
    assert.equal(copyTags(ada.toolState, CARD)[0]?.body, 'Written while it was kept.', 'the new words are on the copy');
    for (let k = 0; k < 4; k++) await tick(ada);
    const tag = copyTags(ada.toolState, CARD)[0];
    assert.equal(store.cards[tag.key]?.body, 'Written while it was kept.', 'and kept again under a new key');
  });

  it('two copies keep different words through give, mail, trade and a reload', async () => {
    const ada = await adaSignsTwo(store);
    const [first, second] = copyTags(ada.toolState, CARD);
    const bo = player(9);
    seasonsFeature._setCardAccount(siteFor(store, 9, 'Bo'));
    // Mail takes the last copy (player-mail-feature: leavingCopyTag with no copy named), a give the one picked.
    const mailed = cleanCopyTag(CARD, leavingCopyTag(ada.toolState, CARD, 1));
    const given = cleanCopyTag(CARD, leavingCopyTag(ada.toolState, CARD, 1, 0));
    assert.equal(mailed.key, second.key);
    assert.equal(given.key, first.key);
    addItem(bo.inv, CARD, 1);
    receiveToolCopy(bo.toolState, CARD, null, 1, mailed);
    addItem(bo.inv, CARD, 1);
    receiveToolCopy(bo.toolState, CARD, null, 1, given);
    // A trade's slots, one copy each (trade-feature receiveToolCopies), in the order offered.
    addItem(bo.inv, CARD, 2);
    receiveToolCopies(bo.toolState, CARD, [{ t: given }, { t: mailed }]);
    const want = ['Happy snowy days, Cy.', 'Merry Glitchmas, Bo!', 'Merry Glitchmas, Bo!', 'Happy snowy days, Cy.'];
    const read = async (engine) => {
      const out = [];
      for (let copy = 0; copy < 4; copy++) {
        seasonsFeature.runPackVerb(CARD, 'read', engine, { copy });
        await flush();
        out.push(shownCard().body);
        closeNoteView();
      }
      return out;
    };
    assert.deepEqual(await read(bo), want, 'each copy reads its own words');
    // A reload: the save's tool state, read back.
    const reads = store.calls.filter((c) => c[0] === 'read').length;
    const saved = JSON.parse(JSON.stringify(bo.toolState));
    const bo2 = player(9);
    addItem(bo2.inv, CARD, 4);
    bo2.toolState = bindToolInventory(normalizeToolConditionState(saved), bo2.inv);
    assert.deepEqual(await read(bo2), want, 'and again after a reload');
    assert.equal(store.calls.filter((c) => c[0] === 'read').length, reads, 'the words were kept: no second read from the site');
    // Bo gives one back to Ada: hers again, and she may change it.
    const back = cleanCopyTag(CARD, leavingCopyTag(bo2.toolState, CARD, 1, 1));
    takeToolCopy(bo2.toolState, CARD, { copy: 1 });
    const ada2 = player(7);
    seasonsFeature._setCardAccount(siteFor(store, 7, 'Ada'));
    addItem(ada2.inv, CARD, 1);
    receiveToolCopy(ada2.toolState, CARD, null, 1, back);
    seasonsFeature.runPackVerb(CARD, 'read', ada2, { copy: 0 });
    await flush();
    assert.match(shownCard().byline, /^Signed by you/);
    assert.ok(shownCard().buttons.includes('Write on it'));
    closeNoteView();
  });

  it('an unsigned card keeps its own poem; Sign only while unsigned, Read after', () => {
    const solo = player(0, 'solo');
    addItem(solo.inv, CARD, 2);
    seasonsFeature._reset();
    seasonsFeature._setCardAccount(null);
    seasonsFeature.restore({}, solo);
    assert.deepEqual(seasonsFeature.packVerbs(CARD, solo, { copy: 1 }).map((v) => v.id), ['sign']);
    const poems = copyTags(solo.toolState, CARD).map((t) => t.poem);
    assert.ok(poems.every((p) => Number.isInteger(p) && p >= 0 && p < 4), `each copy picked its poem: ${poems}`);
    seasonsFeature.runPackVerb(CARD, 'sign', solo, { copy: 1 });
    const poem = SEASON_DATA.cardPoems[poems[1]];
    assert.equal(shownCard().title, poem.title);
    assert.equal(shownCard().body, poem.contents);
    closeNoteView();
    assert.deepEqual(seasonsFeature.packVerbs(CARD, solo, { copy: 1 }).map((v) => v.id), ['read']);
    assert.deepEqual(seasonsFeature.packVerbs(CARD, solo, { copy: 0 }).map((v) => v.id), ['sign']);
    const t = copyTags(solo.toolState, CARD)[1];
    assert.equal(t.by, 'player');
    assert.equal(t.key, undefined, 'solo a card keeps its whole words and needs no key');
    // At most 150 and 1000 characters (onInputBoxResponse 300-301), and the word filter.
    seasonsFeature.runPackVerb(CARD, 'read', solo, { copy: 1 });
    shownCard().press('Write on it');
    shownCard().write('x'.repeat(200), `shit ${'y'.repeat(1200)}`);
    closeNoteView();
    const after = copyTags(solo.toolState, CARD)[1];
    assert.equal(after.title.length, 150);
    assert.equal(Array.from(after.body).length, 1000);
    assert.match(after.body, /^#!@\$ y/);
  });

  it('an older save\'s card rows go onto the copies (the signed one keeps its message)', () => {
    const p = player(0, 'solo');
    addItem(p.inv, CARD, 2);
    seasonsFeature._reset();
    seasonsFeature.restore({ cards: [{ poem: 1, message: '', signed: false }, { poem: 2, message: 'Love, me', signed: true, from: 'Ann' }] }, p);
    const [a, b] = copyTags(p.toolState, CARD);
    assert.deepEqual(a, { poem: 1 });
    assert.equal(b.by, 'player');
    assert.equal(b.body, `${SEASON_DATA.cardPoems[2].contents.trim()}\n\nLove, me`);
    assert.deepEqual(seasonsFeature.save().cards, [], 'the slice keeps none after');
  });
});

describe('R63 the site keeps a signed card\'s words with its signer', () => {
  const skip = skipWithoutSite || !HAS_PHP;
  function php(classes, call, args) {
    const code = `
      foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      $a = json_decode(stream_get_contents(STDIN), true);
      echo json_encode(${call});`;
    return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify(args) })));
  }
  const classes = ['WordFilter', 'Economy', 'CopyTags', 'LedgerMath', 'LedgerCredits', 'Ledger', 'LedgerGift', 'LedgerDrop', 'LedgerMail', 'GlitchmasCards'];

  it('cleans a card\'s words as a letter\'s (150 and 1000 characters, the word filter) and names its signer', { skip }, () => {
    const w = php(classes, '\\Groddle\\Minn\\GlitchmasCards::words($a)', { poem: 3, title: `<b>${'T'.repeat(200)}`, body: 'fuck\nyes', by: 'player:9' });
    assert.equal(w.poem, 3);
    assert.equal(w.title, `<b>${'T'.repeat(147)}`);
    assert.equal(w.body, '#!@$\nyes');
    assert.equal(php(classes, '\\Groddle\\Minn\\GlitchmasCards::words($a)', { poem: 9 }).poem, 0);
    const out = php(classes, '\\Groddle\\Minn\\GlitchmasCards::out($a[0], $a[1])', [{ card_key: '00000000000000a1', poem: '2', title: 'Hi', body: 'B', author_id: '7', signed_at: '2026-12-13 10:00:00' }, { 7: 'Ada' }]);
    assert.deepEqual(out, { key: '00000000000000a1', poem: 2, title: 'Hi', body: 'B', signer: { id: 7, name: 'Ada' }, at: 1797156000 });
  });

  it('a letter and a gift keep a card\'s poem and key (never its words), and a missed gift puts them on the copy', { skip }, () => {
    const letter = php(classes, '\\Groddle\\Minn\\LedgerMail::call($a)', { id: '0123456789abcdef', to: 'Bo', text: 'hi', item: { c: CARD, n: 1, t: { poem: 1, key: '00000000000000a1', title: 'made up', by: 'player:3' } }, currants: 0 });
    assert.equal(letter.item.t, '{"poem":1,"key":"00000000000000a1"}');
    const state = { version: 7, inventory: { [CARD]: 1 }, player: { currants: 0 }, systems: { tools: { condition: { [CARD]: { copies: [0], tags: [{ poem: 0 }] } } }, features: {} } };
    const g = { op: 'gift-00000000000000c1', from: 7, to: 9, items: [{ c: CARD, n: 1, r: 0, t: { poem: 2, key: '00000000000000a2' } }], box: false, ref: '', note: null, at: 0 };
    const after = php(classes, '\\Groddle\\Minn\\LedgerGift::apply($a[0], "got", $a[1])', [{ playerState: JSON.stringify(state) }, g]);
    assert.deepEqual(JSON.parse(after.playerState).systems.tools.condition[CARD].tags, [{ poem: 0 }, { poem: 2, key: '00000000000000a2' }]);
  });

  it('declares its table additively', { skip: skipWithoutSite }, () => {
    const minn = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.ok(minn.tables.groddle_glitchmas_cards.some((c) => c.startsWith('PRIMARY KEY  (card_key)')));
  });
});
