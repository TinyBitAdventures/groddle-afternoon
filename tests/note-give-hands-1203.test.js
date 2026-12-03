/**
 * Notes given through the real Give window (features/gifts-feature.js), review of v0.91.0 (2026-12-03).
 *
 * 1. The writer: a note Ada wrote, given to Bo and then by Bo to Cy, read as Bo's. The Give window
 *    sends noteDropWire(note), but street-furniture-feature's writtenCarriedNotes handed it the note as
 *    { author } with no lastEditor, so the wire always named 0 (the giver) and the site, told "the
 *    giver wrote it", named Bo. In Glitch a note is one item whose last_editor goes wherever it goes
 *    (glitch-GameServerJS items/note.js 228-260): only writing on it makes a new writer.
 * 2. The lost note: giving the first of two written notes left the giver a copy of the note given and
 *    lost the other one.
 *
 * Every give here goes through the session the game runs (open, pick, Give, the server's gift_given and
 * gift_got), with the site's answer shaped as LedgerGift answers it (tests/note-writers-notes2.test.js
 * runs the site's half: it keeps the writer the giver's game names when its records agree).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { page } from './social-fake-dom.js';
import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=3be7988a';
import { bindToolInventory, copyTags, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=566a4559';
import { setCopyTagSelf } from '../public/js/copy-tags.js?v=93c2fa98';
import { carriedNoteList, streetFurnitureFeature } from '../public/js/features/street-furniture-feature.js?v=262bc40c';

const root = join(import.meta.dirname, '..');
const TABLE = readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8');
const ADA = { id: 7, name: 'Ada' };
const BO = { id: 9, name: 'Bo' };
const CY = { id: 11, name: 'Cy' };
const NAMES = { 7: 'Ada', 9: 'Bo', 11: 'Cy' };

let saved = {};
const letters = [];
before(() => {
  saved = { document: globalThis.document, fetch: globalThis.fetch, raf: globalThis.requestAnimationFrame, gifts: globalThis.groddleGifts, boot: globalThis.GRODDLE_MP_BOOT, trade: globalThis.groddleTrade, mail: globalThis.groddlePlayerMail };
  globalThis.document = page().doc;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    let body = u.includes('trade-items.json') ? TABLE : JSON.stringify({ gifts: [], letters: [], sent: [], receipts: [] });
    const path = u.replace('https://groddle.localhost/wp-json/groddle/v1/', '');
    if (path.startsWith('mail') && init.method === 'POST') {
      // The site's answer to a letter (LedgerMail): sent, with the ledger's receipt for what left.
      const letter = JSON.parse(init.body);
      letters.push(letter);
      body = JSON.stringify({
        status: 'sent',
        letter: { id: letter.id, to: { id: 11, name: 'Cy' }, text: letter.text, item: letter.item, sent: Date.now(), postage: 2 },
        receipt: { op: `mail-${letter.id}-s`, gave: { items: [{ c: letter.item.c, n: letter.item.n }], currants: 2 } },
      });
    }
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  };
});
after(() => {
  globalThis.document = saved.document;
  globalThis.fetch = saved.fetch;
  globalThis.requestAnimationFrame = saved.raf;
  globalThis.groddleGifts = saved.gifts;
  globalThis.GRODDLE_MP_BOOT = saved.boot;
  globalThis.groddleTrade = saved.trade;
  globalThis.groddlePlayerMail = saved.mail;
  setCopyTagSelf(0);
  streetFurnitureFeature.restore({});
});

/**
 * One player's game: a pack with notes (each its words as the pack keeps them), and the realtime client.
 * `stacked`: the notes sit in one pack slot (an older save), else each in its own slot (stackMax 1).
 */
function player(me, others, notes = [], { stacked = false } = {}) {
  const inv = createInventory({});
  const toolState = bindToolInventory(createToolConditionState(), inv);
  addItem(inv, 'quill', 1);
  if (notes.length) addItem(inv, 'note', notes.length);
  notes.forEach((w, i) => setCopyTag(toolState, 'note', i, w));
  const handlers = {};
  const client = {
    state: 'online',
    me: { id: me.id },
    players: others.map((o) => ({ id: o.id, name: o.name })),
    sent: [],
    send(kind, payload) { this.sent.push({ kind, payload }); return true; },
    on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; },
    fire(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
  };
  const applied = new Set();
  /** The pack row: quill, then the notes (one slot each, or one stack). */
  const packSlots = () => {
    const n = countItem(inv, 'note');
    const notesRow = !n ? [] : stacked ? [{ kind: 'stack', cls: 'note', count: n }] : Array.from({ length: n }, () => ({ kind: 'stack', cls: 'note', count: 1 }));
    return [{ kind: 'stack', cls: 'quill', count: 1 }, ...notesRow];
  };
  const engine = {
    packSlots,
    mode: 'multiplayer',
    started: true,
    me,
    inv,
    toolState,
    client,
    learnedSkills: ['penmanship_1'],
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'packLayout') return { pack: { slots: packSlots() }, bags: {} };
      if (hook === 'ledgerReceipt') {
        const op = args[0];
        if (applied.has(op)) return false;
        applied.add(op);
        return true;
      }
      return null;
    },
    pc: { currants: 100 },
    mailMessages: () => [],
    recordSentMail() {},
    prompt() {},
    refreshPack() {},
    toast() {},
    pushActivity() {},
    setData() {},
    save() {},
    updateHud() {},
    param: () => null,
    achievement() {},
    playSound() {},
  };
  return engine;
}

/** The gifts feature as one player's page runs it (its own module instance: one session a page). */
async function giftsFor(engine, name) {
  const { giftsFeature } = await import(`../public/js/features/gifts-feature.js?fresh=give1203${name}`);
  giftsFeature.init(engine);
  giftsFeature.onTick(16, 0, engine);
  const session = globalThis.groddleGifts;
  assert.ok(session, 'the Give session is up');
  // Its own Give window: the one this page just made.
  session.win = globalThis.document.body.querySelectorAll('[data-gift-window]').at(-1);
  return session;
}

/** Act as this player (the pack notes read as this player's: setCopyTagSelf, as the page does). */
function as(p) {
  setCopyTagSelf(p.me.id);
  return p;
}

let opN = 0;
const nextOp = () => `gift-${(opN += 1).toString(16).padStart(16, '0')}`;

/**
 * The site's answer to a give (LedgerGift): the writer the giver's game names, when its records show it
 * handed on (notes2), else the giver; 0 means the giver wrote it.
 */
function siteNote(frameNote, from) {
  const id = Number(frameNote.author) > 0 ? Number(frameNote.author) : from.id;
  return { title: frameNote.title, body: frameNote.body, author: { id, name: NAMES[id] } };
}

/**
 * Give one written note from one player to another, through the Give window and the server: picked by
 * its words in the window (`title`), or, with `slot`, opened from that pack slot's own Give to… and given
 * as the window opens. Returns the gift_give frame.
 */
function giveNote(from, session, to, toEngine, title, { slot = null } = {}) {
  as(from);
  const fromSlot = slot == null ? null : { cls: 'note', container: 'pack', index: slot, count: from.packSlots()[slot].count };
  assert.equal(session.open({ to: { id: to.me.id, name: to.me.name }, classTsid: 'note', from: fromSlot }), true);
  const { win } = session;
  assert.equal(win.hidden, false, 'the Give window is open');
  const pick = session.givables().find((g) => g.kind === 'note' && g.label === title);
  assert.ok(pick, `${title} is offered to give`);
  if (slot == null) {
    // Pick it in the window as a player does.
    const tile = win.querySelectorAll('[data-gift-note]').find((x) => x.getAttribute('data-gift-note') === pick.noteId);
    assert.ok(tile, `${title} has its own tile`);
    tile.click();
  }
  assert.equal(session.give.pick?.noteId, pick.noteId, `${title} is the one picked`);
  const before = from.client.sent.length;
  win.querySelector('[data-gift-go]').click();
  const frame = from.client.sent.slice(before).find((m) => m.kind === 'gift_give')?.payload;
  assert.ok(frame, 'the give went to the server');
  const op = nextOp();
  const note = siteNote(frame.note, from.me);
  // As groddle-afternoon-server gifts.go sends them: the giver hears only that a note went (note: true),
  // the receiver hears its words and the writer the site found.
  from.client.fire('msg:gift_given', { t: 'gift_given', op, ref: frame.ref, to: { id: to.me.id, name: to.me.name }, status: 'settled', why: '', text: '', item: frame.item, box: null, note: true, level: 4 });
  as(to);
  toEngine.client.fire('msg:gift_got', { t: 'gift_got', op, from: { id: from.me.id, name: from.me.name }, item: frame.item, box: null, note });
  return frame;
}

function notesOf(p) {
  as(p);
  return carriedNoteList(p).map((n) => `${n.title}|${n.body}|${n.lastEditor || ''}`);
}

describe('a note given through the Give window keeps its writer', () => {
  it('Ada writes, Bo gives it on to Cy: Cy reads Ada, not Bo', async () => {
    const ada = player(ADA, [BO], [{ id: 'n1', title: 'Map', body: 'Go left at the shrine', lastEditor: 'player', lastEdited: 1700000000 }]);
    const bo = player(BO, [ADA, CY]);
    const cy = player(CY, [BO]);
    const adaGifts = await giftsFor(ada, 'ada1');
    const boGifts = await giftsFor(bo, 'bo1');
    await giftsFor(cy, 'cy1');

    const first = giveNote(ada, adaGifts, bo, bo, 'Map');
    assert.equal(first.note.author, 0, 'Ada\'s own note: she wrote it');
    assert.deepEqual(notesOf(bo), ['Map|Go left at the shrine|player:7']);

    const second = giveNote(bo, boGifts, cy, cy, 'Map');
    assert.equal(second.note.author, ADA.id, 'Bo\'s give names Ada, the writer of the copy he holds (v0.91.0 sent 0: Bo)');
    assert.deepEqual(notesOf(cy), ['Map|Go left at the shrine|player:7']);
    assert.deepEqual(notesOf(bo), [], 'Bo gave it away');
  });

  it('a note Bo wrote on himself is Bo\'s when he gives it (writing on it makes the writer)', async () => {
    const bo = player(BO, [CY], [{ id: 'n1', title: 'Mine', body: 'Bo wrote this', lastEditor: 'player', lastEdited: 1700000000 }]);
    const cy = player(CY, [BO]);
    const boGifts = await giftsFor(bo, 'bo2');
    await giftsFor(cy, 'cy2');
    const frame = giveNote(bo, boGifts, cy, cy, 'Mine');
    assert.equal(frame.note.author, 0);
    assert.deepEqual(notesOf(cy), ['Mine|Bo wrote this|player:9']);
  });
});

describe('giving one of two written notes gives that one and keeps the other', () => {
  const ONE = { id: 'n1', title: 'Ada note one', body: 'First words', lastEditor: 'player', lastEdited: 1700000000 };
  const TWO = { id: 'n2', title: 'Ada note two', body: 'Second words', lastEditor: 'player', lastEdited: 1700000001 };

  const CASES = [
    // [where the notes sit, how the give picks, which note goes, the one that must stay]
    ['separate slots', 'the window', ONE, TWO],
    ['separate slots', 'the window', TWO, ONE],
    ['separate slots', 'its own slot', ONE, TWO],
    ['separate slots', 'its own slot', TWO, ONE],
    ['one stack', 'the window', ONE, TWO],
    ['one stack', 'the window', TWO, ONE],
  ];
  for (const [where, how, gone, kept] of CASES) {
    it(`${where}, picked in ${how}: "${gone.title}" leaves, "${kept.title}" stays with its own words, Bo gets exactly it`, async () => {
      const ada = player(ADA, [BO], [ONE, TWO], { stacked: where === 'one stack' });
      const bo = player(BO, [ADA]);
      const adaGifts = await giftsFor(ada, `ada-${where}-${how}-${gone.id}`);
      await giftsFor(bo, `bo-${where}-${how}-${gone.id}`);
      const slot = how === 'its own slot' ? 1 + [ONE, TWO].indexOf(gone) : null;
      const frame = giveNote(ada, adaGifts, bo, bo, gone.title, { slot });
      assert.deepEqual([frame.note.title, frame.note.body], [gone.title, gone.body], 'the give sends the note picked');
      assert.equal(countItem(ada.inv, 'note'), 1);
      assert.deepEqual(notesOf(ada), [`${kept.title}|${kept.body}|player`], 'the given note left; the other kept its words (v0.91.0: a copy of the given one stayed, the other was lost)');
      assert.deepEqual(notesOf(bo), [`${gone.title}|${gone.body}|player:7`], 'Bo got exactly the note given');
      assert.equal(countItem(bo.inv, 'note'), 1);
    });
  }

  it('gives both, one after the other: Bo holds both, each with its own words, Ada none', async () => {
    const ada = player(ADA, [BO], [ONE, TWO]);
    const bo = player(BO, [ADA]);
    const adaGifts = await giftsFor(ada, 'ada-both');
    await giftsFor(bo, 'bo-both');
    giveNote(ada, adaGifts, bo, bo, 'Ada note one');
    giveNote(ada, adaGifts, bo, bo, 'Ada note two');
    assert.equal(countItem(ada.inv, 'note'), 0);
    assert.deepEqual(notesOf(bo).sort(), ['Ada note one|First words|player:7', 'Ada note two|Second words|player:7']);
    assert.deepEqual(copyTags(bo.toolState, 'note').map((t) => t.title).sort(), ['Ada note one', 'Ada note two']);
  });
});

describe('the other hands a note goes by take the very note chosen, with its writer (siblings)', () => {
  const FROM_ADA_1 = { id: 'n1', title: 'Ada note one', body: 'First words', lastEditor: 'player:7', authorName: 'Ada', lastEdited: 1700000000 };
  const FROM_ADA_2 = { id: 'n2', title: 'Ada note two', body: 'Second words', lastEditor: 'player:7', authorName: 'Ada', lastEdited: 1700000001 };

  it('mail: Bo attaches the first of two notes Ada wrote; the letter carries it with Ada as its writer, and the other stays', async () => {
    const bo = as(player(BO, [CY], [FROM_ADA_1, FROM_ADA_2]));
    const { playerMailFeature } = await import('../public/js/features/player-mail-feature.js?fresh=give1203mail');
    playerMailFeature.init(bo);
    const options = playerMailFeature.mailCompose(bo).attachable([{ classTsid: 'note', label: 'Note', count: 2 }]);
    const first = options.find((o) => o.note === '“Ada note one”');
    assert.ok(first, 'Attach offers each note by its title');
    const res = await playerMailFeature.mailSend({ to: 'Cy', text: 'For you', item: { c: 'note', n: 1, copy: first.copy, copies: first.copies, r: first.r, t: first.t }, currants: 0 }, bo);
    assert.equal(res?.ok, true, JSON.stringify(res));
    assert.deepEqual(letters.at(-1).item.t, { title: 'Ada note one', body: 'First words', author: ADA.id });
    assert.deepEqual(notesOf(bo), ['Ada note two|Second words|player:7']);
  });

  it('trade: Bo offers a note of two Ada wrote; the offer names Ada, shows the note that goes, and Bo keeps the other with its words', async () => {
    const bo = as(player(BO, [CY], [FROM_ADA_1, FROM_ADA_2]));
    const { tradeFeature } = await import('../public/js/features/trade-feature.js?fresh=give1203trade');
    const sent = [];
    const handlers = {};
    bo.client.on = (kind, fn) => { (handlers[kind] ||= []).push(fn); return () => {}; };
    bo.client.send = (kind, payload = {}) => { sent.push({ t: kind, ...payload }); return true; };
    const msg = (m) => { for (const fn of handlers[`msg:${m.t}`] || []) fn(m); };
    tradeFeature.init(bo);
    tradeFeature.restore(undefined, bo);
    tradeFeature.onTick(16, 0, bo);
    const s = globalThis.groddleTrade;
    msg({ t: 'trade_open', trade: 'n1-1', with: { id: CY.id, name: 'Cy' }, by: BO.id });
    msg({ t: 'trade_state', trade: 'n1-1', mine: { v: 0, items: [], currants: 0, accepted: false }, theirs: { v: 0, items: [], currants: 0, accepted: false } });
    await new Promise((r) => setTimeout(r, 20));
    s.addFromPack('note');
    await new Promise((r) => setTimeout(r, 350));
    const offer = sent.filter((m) => m.t === 'trade_offer').at(-1);
    assert.ok(offer, 'the offer went');
    assert.equal(offer.items.length, 1);
    const t = offer.items[0].t;
    assert.equal(t.author, ADA.id, 'the offer names Ada as the writer');
    const going = `${t.title}|${t.body}|player:7`;
    const staying = notesOf(bo);
    assert.equal(staying.length, 1);
    assert.notEqual(staying[0], going, 'the note in the hold is not the one left in the pack');
    msg({ t: 'trade_state', trade: 'n1-1', mine: { v: 1, items: offer.items, currants: 0, accepted: true }, theirs: { v: 1, items: [], currants: 0, accepted: true } });
    msg({ t: 'trade_done', trade: 'n1-1', with: { id: CY.id, name: 'Cy' }, gave: { items: [{ c: 'note', n: 1, t }], currants: 0 }, got: { items: [], currants: 0 } });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(countItem(bo.inv, 'note'), 1);
    assert.deepEqual(notesOf(bo), staying, 'the other note stays, with its own words');
    assert.ok([FROM_ADA_1, FROM_ADA_2].some((n) => going === `${n.title}|${n.body}|player:7`), 'what went is one of the two, whole');
  });
});
