/**
 * Report #891 (desktop 1687x967, multiplayer, a Quarter lot street): a long note written, dropped,
 * picked back up read "A note!", blank, "This is not your note." Root R63: the note's title, words and
 * writer lived in a list beside the pack count (street-furniture-feature `carried`), so a plain drop
 * (count 1 -> 0) forgot them and the pickup (0 -> 1) padded a blank note nobody wrote.
 *
 * Glitch kept them on the item (items/note.js 228-260: title, contents, last_editor), so they went
 * wherever it went; Read and Write on worked on the ground and in the pack (ok_states 109/166), Read
 * greyed "It is blank :(" on a blank one (179) and Write on only for its last writer (126).
 *
 * The unit tests carry a note through the drop and pickup (as game.js dropPackItem and
 * pickupDroppedWorldItem do), a cabinet, a Moving Box and a save from before the fix. The Chrome
 * test plays the report's way at the player's size: Paper -> Write on -> Drop -> Read on the ground
 * -> Pick up -> Read. All fail on 68bbf87f026.
 */
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { addItem, countItem } from '../public/js/inventory.js?v=a765eb41';
import { bindToolInventory, copyTag, copyTags, createToolConditionState, setCopyTag, takeToolCopy } from '../public/js/tools.js?v=a4443966';
import { dropInventoryStack, createDroppedItemState, pickupDroppedStack } from '../public/js/world-items.js?v=545be03a';
import { cabinetPut, cabinetTake } from '../public/js/home-storage.js?v=12ef7ca1';
import { normalizeMovingBox, packMovingBox } from '../public/js/old-house-storage.js?v=0ad9180e';
import { wholeStack } from '../public/js/whole-stack.js?v=58680695';
import { NOTE_TEXT, noteView } from '../public/js/street-furniture.js?v=24211293';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature as feature } from '../public/js/features/street-furniture-feature.js?v=5a80df06';
import { KEPT_OWN } from '../public/js/drops-mp.js?v=7abc43ca';
import { cleanCopyTag } from '../public/js/tools.js?v=a4443966';

const root = join(import.meta.dirname, '..');
const ME = 'player';
const TITLE = 'Notes on Notes';
// A long note (#891's was long): longer than the 600 characters a copy's words could take before.
const BODY = `A long note for others to read. ${'Every word of it stays. '.repeat(38)}`.slice(0, 990);
const PEN = { learned: ['penmanship_1'], quillWorking: true, playerId: ME };

function fakeEngine() {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  addItem(inv, 'quill', 1);
  const log = [];
  return {
    inv,
    toolState,
    learnedSkills: ['penmanship_1'],
    log,
    dropTsid: 'GA5101HF7F429V5',
    refreshPack: () => {},
    toast: (t) => log.push(t),
    pushActivity: (t) => log.push(t),
    setData: () => {},
    save: () => {},
    updateHud: () => {},
    param: () => null,
  };
}

/** The note in the pack now, read the way the feature reads it. */
const held = (engine) => carriedNoteList(engine);

function written(engine) {
  giveCarriedNote(engine, { title: TITLE, body: BODY, lastEditor: ME, lastEdited: 1700000000 });
  return held(engine)[0];
}

function assertReadsAsWritten(note, where) {
  const view = noteView(note, PEN);
  assert.equal(view.title, TITLE, `${where}: title came back as ${JSON.stringify(view.title)}`);
  assert.equal(view.body, BODY, `${where}: the words`);
  assert.equal(note.lastEditor, ME, `${where}: its writer`);
  assert.notEqual(view.disabledReason, NOTE_TEXT.notYours, `${where}: the writer reads "This is not your note."`);
}

afterEach(() => feature.restore({}));

describe('#891: a note keeps its words and writer wherever it goes', () => {
  it('a drop and a pickup (game.js dropPackItem, pickupDroppedWorldItem)', () => {
    const engine = fakeEngine();
    written(engine);
    // dropPackItem: the leaving copies' words go down with the stack (leavingToolTags).
    const tags = copyTags(engine.toolState, 'note').slice(-1);
    const ground = createDroppedItemState();
    const down = dropInventoryStack(ground, engine.inv, 'GA5101HF7F429V5', 'note', 1, { x: 10, y: 0 }, { tags });
    assert.equal(down.ok, true);
    assert.equal(countItem(engine.inv, 'note'), 0);
    assert.equal(held(engine).length, 0);
    assert.ok(down.stack.tags?.[0]?.body, 'the stack on the ground holds the words');
    // pickupDroppedWorldItem: the copy that came takes the words it came with (arrivingToolPoints).
    const up = pickupDroppedStack(ground, engine.inv, 'GA5101HF7F429V5', down.stack.id, 1);
    assert.equal(up.ok, true);
    (up.tags || []).forEach((t, i) => setCopyTag(engine.toolState, 'note', countItem(engine.inv, 'note') - up.tags.length + i, t));
    assert.equal(held(engine).length, 1);
    assertReadsAsWritten(held(engine)[0], 'after the pickup');
  });

  it('with several notes, the one chosen goes down with its own words, not the newest\'s', () => {
    const engine = fakeEngine();
    written(engine);
    giveCarriedNote(engine, { title: 'Shopping', body: 'Cherries.', lastEditor: ME });
    // The first note's slot was chosen: it moves last (game.js dropPackItem takeToolCopy), so it is the one that goes.
    takeToolCopy(engine.toolState, 'note', { copy: 0 });
    const tags = copyTags(engine.toolState, 'note').slice(-1);
    const down = dropInventoryStack(createDroppedItemState(), engine.inv, 'X', 'note', 1, { x: 0, y: 0 }, { tags });
    assert.equal(down.stack.tags[0].title, TITLE);
    assert.deepEqual(held(engine).map((n) => n.title), ['Shopping'], 'the other note stays, with its words');
  });

  it('a cabinet, a Moving Box and a whole-stack copy keep them (R63)', () => {
    const engine = fakeEngine();
    written(engine);
    const words = copyTag(engine.toolState, 'note', 0);
    const slots = Array(4).fill(null);
    assert.equal(cabinetPut(slots, 'note', 1, { max: 1, tags: [words] }), 1);
    const out = cabinetTake(slots, 'note', 1);
    assert.equal(out.tags?.[0]?.body, BODY, 'out of the cabinet with its words');
    assert.equal(wholeStack({ classTsid: 'note', count: 1, tags: [words] })?.tags?.[0]?.body, BODY);
    const box = normalizeMovingBox({ ...packMovingBox({ stacks: [{ classTsid: 'note', count: 1, tags: [words] }] }).boxes[0], id: 'box' });
    assert.equal(box.items[0].tags?.[0]?.body, BODY, 'a Moving Box keeps them');
  });

  it('in the pack: Read greyed on a blank note, Read and Write on for the note chosen', () => {
    const engine = fakeEngine();
    written(engine);
    addItem(engine.inv, 'note', 1); // a blank one (bought, made)
    const blank = feature.packVerbs('note', engine, { copy: 1 });
    const read = blank.find((v) => v.id === 'read_note');
    assert.equal(read.enabled, false, 'Read on a blank note');
    assert.equal(read.reason, NOTE_TEXT.blank);
    const mine = feature.packVerbs('note', engine, { copy: 0 });
    assert.equal(mine.find((v) => v.id === 'read_note').enabled, true);
    assert.ok(mine.some((v) => v.id === 'write_on_note' && v.enabled), 'Write on for its writer');
    assert.equal(feature.itemDisplayName('note', 0, engine)?.label, TITLE, 'note.js getLabel: it goes by its title');
  });

  it('on the ground (its own stack): Read, and Write on for its writer, beside Pick up', () => {
    const engine = fakeEngine();
    written(engine);
    const tags = copyTags(engine.toolState, 'note').slice(-1);
    const ground = createDroppedItemState();
    engine.droppedItems = ground;
    const down = dropInventoryStack(ground, engine.inv, engine.dropTsid, 'note', 1, { x: 10, y: 0 }, { tags });
    const target = { classId: 'dropped_item', worldItemId: down.stack.id, state: { id: down.stack.id, classTsid: 'note', count: 1 } };
    const verbs = feature.decorateVerbs(target, [{ id: 'pickup', label: 'pick up', enabled: true }], engine);
    assert.deepEqual(verbs?.map((v) => [v.id, v.enabled]), [['pickup', true], ['note_write_on', true], ['note_read', true], ['note_copy', false]], 'I202: Copy, greyed with no Paper');
    assert.equal(feature.itemDisplayName('note', null, engine, down.stack.tags[0])?.label, TITLE, 'the stack goes by its title');
    // Someone else's note (a board's, a gift's): no Write on; a blank one: Read greyed.
    down.stack.tags = null;
    ground.streets[engine.dropTsid][0].tags = [{ id: 'n9', title: 'Theirs', body: 'Hi', lastEditor: 'player:7' }];
    assert.deepEqual(feature.decorateVerbs(target, [], engine).map((v) => v.id), ['note_read', 'note_copy']);
    delete ground.streets[engine.dropTsid][0].tags;
    const bare = feature.decorateVerbs(target, [], engine);
    assert.equal(bare.find((v) => v.id === 'note_read').enabled, false);
    assert.equal(bare.find((v) => v.id === 'note_read').reason, NOTE_TEXT.blank);
    // A shared stack (another player's ground online) is never a note of one's own.
    assert.equal(feature.decorateVerbs({ ...target, state: { ...target.state, shared: true } }, [], engine), null);
  });

  it('a save from before the fix (the words in the feature\'s list) loads with every note intact', () => {
    const engine = fakeEngine();
    engine.inv.note = 2;
    feature.restore({ carried: [{ id: 'n1', title: TITLE, body: BODY, lastEditor: ME, history: [{ title: TITLE, body: BODY, editor: ME }] }, { id: 'n2', title: '', body: '' }], nextNoteId: 3 }, engine);
    assert.equal(copyTag(engine.toolState, 'note', 0)?.body, BODY, 'the first copy keeps the words');
    assertReadsAsWritten(held(engine)[0], 'after the load');
    assert.equal(held(engine)[1].body, '');
    // And it saves the pack's notes in the list the site edits (LedgerGift, LedgerBoard).
    assert.deepEqual(feature.save().carried.map((n) => n.id), ['n1', 'n2']);
  });

  it('goes between players with its words (R63, tests/note-hands-r63.test.js), and its own on the shared ground in solo', () => {
    assert.deepEqual(cleanCopyTag('note', { title: TITLE, body: BODY, lastEditor: ME }), { title: TITLE, body: BODY.trim(), author: 0 });
    assert.equal(KEPT_OWN.note, 'note');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { chromium = null; }

describe('#891 in Chrome (1687x967): Paper -> Write on -> Drop -> Read on the ground -> Pick up -> Read', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'note-drop-891', waitMs: 10 * 60_000 });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: 11 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the note reads as written on the ground and after the pickup', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const pctx = await chrome.browser.newContext({ viewport: { width: 1687, height: 967 } });
    const tab = await pctx.newPage();
    tab.setDefaultTimeout(6000);
    // noteautoplay=write grants Penpersonship and a Quill (street-furniture-feature demo).
    await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=GQRMM1200BLOCK1&notedemo=1&noteautoplay=write`);
    await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant, null, { timeout: 40_000 });
    await tab.waitForSelector('.note-view', { timeout: 15_000 });
    const wait = (ms) => tab.waitForTimeout(ms);
    const closeModal = () => tab.evaluate(() => { for (const b of document.querySelectorAll('.note-view button')) if (b.textContent.trim() === 'Close') b.click(); });
    await closeModal();
    await wait(300);
    await tab.evaluate(() => {
      for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
      window.groddlePack.grant('paper', 1);
    });
    const openSlot = (cls) => tab.evaluate(async (c) => {
      const w = () => new Promise((d) => setTimeout(d, 200));
      document.querySelector('#pack-popover [data-pack-close]')?.click();
      await w();
      const find = () => document.querySelector(`.pack-slot[data-tsid="${c}"]`);
      if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); await w(); if (find()) break; b.click(); await w(); }
      find()?.click();
      await w();
      return Boolean(find());
    }, cls);
    assert.ok(await openSlot('paper'), 'paper in the pack');
    await tab.click('#pack-popover [data-feature-pack-verb="write_note"]');
    await tab.waitForSelector('.note-view input, .note-view textarea');
    await tab.fill('.note-view input', TITLE);
    await tab.fill('.note-view textarea', BODY);
    await tab.click('.note-view button[type="submit"]');
    await wait(500);
    const readView = () => tab.evaluate(() => ({
      body: document.querySelector('.note-view .note-body')?.textContent || '',
      reason: document.querySelector('.note-view .note-reason')?.textContent || '',
    }));
    const readInPack = async () => {
      assert.ok(await openSlot('note'), 'note in the pack');
      await tab.click('#pack-popover [data-feature-pack-verb="read_note"]');
      await tab.waitForSelector('.note-view .note-card');
      const got = await readView();
      await closeModal();
      await wait(300);
      return got;
    };
    const before = await readInPack();
    assert.ok(await openSlot('note'));
    await tab.click('#pack-popover [data-pack-drop]');
    await wait(300);
    if (await tab.$('#pack-popover [data-pack-drop-confirm]')) await tab.click('#pack-popover [data-pack-drop-confirm]');
    await wait(800);
    const afterDrop = await tab.evaluate(() => window.groddlePack.counts().note || 0);
    await tab.evaluate(() => document.querySelector('#pack-popover [data-pack-close]')?.click());
    const clickGround = async () => {
      // The dropped note is a dropped_item; class 'note' is the street's placed demo note (90 px ahead). #1140
      // drops at the avatar's spot, so the two no longer overlap and only the dropped one is the note to click.
      const pt = await tab.evaluate(() => window.groddleWorldDrop?.point('dropped_item'));
      assert.ok(pt, 'the dropped note on screen');
      await tab.mouse.click(pt.x, pt.y);
      await tab.waitForSelector('#verb-menu:not([hidden])');
      return tab.evaluate(() => [...document.querySelectorAll('#verb-menu [data-verb]')].map((b) => b.dataset.verb));
    };
    const groundVerbs = await clickGround();
    // Read it where it lies.
    await tab.click('#verb-menu [data-verb="note_read"]');
    await tab.waitForSelector('.note-view .note-card');
    const onGround = await readView();
    await closeModal();
    await wait(300);
    await clickGround();
    await tab.click('#verb-menu [data-verb="pickup"]');
    await wait(1200);
    const afterPick = await tab.evaluate(() => window.groddlePack.counts().note || 0);
    const after = await readInPack();
    await pctx.close();
    assert.equal(before.body, BODY, 'written');
    assert.equal(afterDrop, 0);
    assert.deepEqual(groundVerbs, ['pickup', 'note_write_on', 'note_read', 'note_copy'], 'Pick up, then Write on (its writer) and Read, as note.js sorts them, then our Copy (I202)');
    assert.equal(onGround.body, BODY, 'read on the ground');
    assert.equal(afterPick, 1);
    assert.equal(after.body, BODY, 'after the pickup');
    assert.doesNotMatch(after.reason, /not your note/i);
  });
});
