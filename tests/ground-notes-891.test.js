/**
 * #891, the shared half (Austin 2026-12-02, "as Glitch, with the filter and Report"): online, a note
 * dropped on a street or at someone's home lies there for everyone, with its title, words and writer
 * (glitch-GameServerJS items/note.js 228-260: they were the item's own). Anyone there reads it (verbs.read
 * in_location, 164-182; "It is blank :(" on a blank one, 179), its writer (anyone, on a note nobody wrote)
 * writes on it (write_on 107-162, 126), the first to pick it up has it with its words, and nobody picks
 * one up off a greeting street (canPickup 200-207). The words are filtered as the note goes public (the
 * server's wordfilter.go on the drop and on Write on, then the site's LedgerGift::text); Report sends one
 * somebody else wrote to the administrators (a ticket with its words and writer, never an IM), who can
 * take it off the ground (the console's Boards tab, AdminBoards; the server's drop_remove).
 *
 * The pure rules are js/ground-notes.js and js/drops-mp.js; the feature tests drive
 * features/drops-mp-feature.js with a fake realtime client as two players would. The server's side is
 * drops_notes_test.go (Go, -race); the site's is checked here through php -r (GroundNotes, LedgerDrop,
 * AdminBoards). All fail on 924e9a266f6 (note1202): no file js/ground-notes.js, notes kept off the
 * shared ground, and no words, Write on, Report or Remove for them.
 * Run: node --test tests/ground-notes-891.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GROUND_NOTE_TEXT, cleanGroundNote, groundNoteReportable, noteCopyWords, noteDropWire } from '../public/js/ground-notes.js?v=1393e1f7';
import { KEPT_OWN, groundFrom, normalizeGroundStack, normalizeItem, shareReason } from '../public/js/drops-mp.js?v=76bde3af';
import { NOTE_PICKUP_CLASSES, isGreetingStreet } from '../public/js/ground-rules.js?v=e894e9ad';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=0ee68ad3';
import { noteFromWords, noteReadVerb, noteWords, noteWriteVerb } from '../public/js/street-furniture.js?v=dd98b77c';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=groundnotes';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const STREET = 'LA5101HF7F429V';
const PEN = { learned: ['penmanship_1'], quillWorking: true, playerId: 'player' };
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

describe('a note\'s words on the shared ground (js/ground-notes.js)', () => {
  it('reads the server\'s words as note.js keeps them, cut to 150 and 1000 characters', () => {
    const t = cleanGroundNote({ title: 'T'.repeat(200), body: 'B'.repeat(1200), author: { id: 9, name: 'Bo' }, extra: 1 });
    assert.equal(t.title.length, 150);
    assert.equal(t.body.length, 1000);
    assert.deepEqual(t.author, { id: 9, name: 'Bo' });
    assert.deepEqual(cleanGroundNote({ title: 'x', body: 'y', author: null }), { title: 'x', body: 'y', author: null });
    assert.deepEqual(cleanGroundNote({ title: 'Welcome', body: 'Hi', remake: true, author: { id: 9 } }), { title: 'Welcome', body: 'Hi', author: null, remake: true });
    for (const bad of [null, 'note', [1], 3]) assert.equal(cleanGroundNote(bad), null);
  });

  it('a pack copy takes them with who wrote it: you, another player, nobody, or the remake', () => {
    const mine = noteFromWords(noteCopyWords({ title: 'Mine', body: 'my words', author: { id: 7, name: 'Ada' } }, 7));
    assert.equal(mine.lastEditor, 'player');
    assert.equal(noteWriteVerb(mine, PEN).enabled, true, 'Write on is the writer\'s (note.js 126)');
    const theirs = noteFromWords(noteCopyWords({ title: 'Map', body: 'Go left', author: { id: 9, name: 'Bo' } }, 7));
    assert.equal(theirs.lastEditor, 'player:9');
    assert.equal(theirs.authorName, 'Bo');
    assert.equal(noteWriteVerb(theirs, PEN), null, 'hidden for anyone else (note.js 126)');
    assert.equal(noteReadVerb(theirs).enabled, true);
    const blank = noteFromWords(noteCopyWords({ title: '', body: '', author: null }, 7));
    assert.equal(noteReadVerb(blank).enabled, false, 'It is blank :(');
    assert.equal(noteReadVerb(blank).reason, 'It is blank :(');
    assert.equal(noteWriteVerb(blank, PEN).enabled, true, 'a note nobody wrote is anyone\'s to write on (last_editor null)');
    const remake = noteFromWords(noteCopyWords({ title: 'Welcome', body: 'Hi there', author: null, remake: true }, 7));
    assert.equal(remake.remakeText, true);
    assert.equal(remake.initialText, 'Hi there');
  });

  it('a drop sends its words as they read and names another writer, never you', () => {
    assert.deepEqual(noteDropWire(noteWords({ title: 'Mine', body: 'one', lastEditor: 'player' })), { title: 'Mine', body: 'one', author: 0 });
    assert.deepEqual(noteDropWire(noteWords({ title: 'Map', body: 'Go left', lastEditor: 'player:9', authorName: 'Bo' })), { title: 'Map', body: 'Go left', author: 9 });
    assert.deepEqual(noteDropWire(noteWords({ initialTitle: 'Welcome', initialText: 'Hi there', remakeText: true })), { title: 'Welcome', body: 'Hi there', author: 0 });
    assert.deepEqual(noteDropWire(null), { title: '', body: '', author: 0 });
  });

  it('offers Report only on a note somebody else wrote (ours), in plain words', () => {
    assert.equal(groundNoteReportable(noteWords({ title: 'a', body: 'b', lastEditor: 'player:9' })), true);
    assert.equal(groundNoteReportable(noteWords({ title: 'a', body: 'b', lastEditor: 'player' })), false);
    assert.equal(groundNoteReportable(noteWords({ title: '', body: '' })), false);
    for (const line of Object.values(GROUND_NOTE_TEXT)) assert.ok(!/[—–]/.test(line) && !/\bwe\b/i.test(line), line);
  });
});

describe('a note goes down for everyone (js/drops-mp.js)', () => {
  const table = { items: { note: { max: 1 }, cherry: {} } };
  it('once the server says it carries the words; before that it stays your own', () => {
    assert.equal(shareReason('note', table, { street: STREET, notes: true }), '');
    assert.equal(shareReason('note', table, { street: 'HOME_7', notes: true }), '', 'at someone\'s home too');
    assert.equal(shareReason('note', table, { street: 'HOUSE_7', notes: true }), '');
    assert.equal(shareReason('note', table, { street: STREET }), 'note', 'a server from before carries no words');
    assert.equal(shareReason('note', table, { street: 'PARTY_1', notes: true }), 'private');
    assert.equal(KEPT_OWN.note, 'note', 'the site\'s economy keeps "own" for a save\'s old floor notes (HouseFloors leaves them)');
  });

  it('a shared stack draws with its words, and a pickup brings them', () => {
    const s = normalizeGroundStack({ id: 'drop-00000000000000a1', c: 'note', n: 1, x: 1, y: 2, by: { id: 9, name: 'Bo' }, t: { title: 'Map', body: 'Go left', author: { id: 9, name: 'Bo' } } }, STREET, 7);
    assert.deepEqual(s.t, { title: 'Map', body: 'Go left', author: { id: 9, name: 'Bo' } });
    assert.equal(s.tags[0].lastEditor, 'player:9');
    assert.equal(s.tags[0].authorName, 'Bo');
    const g = groundFrom({ street: STREET, notes: true, stacks: [{ id: 'drop-00000000000000a1', c: 'note', n: 1, t: { title: 'Mine', body: 'x', author: { id: 7, name: 'Ada' } } }] }, 7);
    assert.equal(g.notes, true);
    assert.equal(g.stacks[0].tags[0].lastEditor, 'player');
    assert.equal(groundFrom({ street: STREET, stacks: [] }).notes, false);
    assert.deepEqual(normalizeItem({ c: 'note', n: 1, t: { title: 'Map', body: 'Go left', author: { id: 9, name: 'Bo' } } }).t, { title: 'Map', body: 'Go left', author: { id: 9, name: 'Bo' } });
  });

  it('the greeting rule the server keeps is the game\'s (note.js canPickup 200-207)', { skip: !HAS_SERVER && 'no server checkout' }, () => {
    const server = JSON.parse(readFileSync(serverPath('data/trade.json'), 'utf8'));
    const client = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));
    for (const t of [server, client]) {
      assert.deepEqual(t.greeting.classes, [...NOTE_PICKUP_CLASSES].sort());
      for (const s of t.greeting.streets) assert.equal(isGreetingStreet(s), true, s);
      assert.ok(t.greeting.streets.includes('GNVKFBM3PVC2GDD') && t.greeting.streets.includes('GA952QGCH3D31E2'), 'Alakol Start and Gentle Island');
    }
  });
});

function fakeClient(id, name) {
  const handlers = {};
  return {
    state: 'online',
    street: STREET,
    me: { id, name },
    sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('two players and one note (features/drops-mp-feature.js)', () => {
  const client = fakeClient(7, 'Ada');
  const applied = new Set();
  const lines = [];
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: STREET,
    inv,
    toolState,
    player: { x: 900, y: 620 },
    query(hook, op) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') {
        if (applied.has(op)) return false;
        applied.add(op);
        return true;
      }
      return null;
    },
    dropWorldStack: () => ({ ok: true }),
    redrawDroppedStacks: () => {},
    setData: () => {},
    toast: (line) => lines.push(line),
    pushActivity: (line) => lines.push(line),
    playSound: () => {},
    floatText: () => {},
    refreshPack: () => {},
    save: () => {},
  };
  const sent = (kind) => client.sent.filter(([k]) => k === kind).map(([, p]) => p);
  const TABLE = { items: { note: { max: 1, name: 'Note' }, cherry: {} }, untradeable: {} };

  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const u = String(url);
      const body = u.includes('trade-items.json') ? TABLE : u.includes('/report') ? { status: 'reported', ticket: 41 } : { drops: [] };
      globalThis.lastFetch = u;
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    addItem(inv, 'note', 2);
    setCopyTag(toolState, 'note', 0, noteWords({ title: 'Kept', body: 'stays in the pack', lastEditor: 'player' }));
    setCopyTag(toolState, 'note', 1, noteWords({ title: 'For Bo', body: 'Meet at the shrine', lastEditor: 'player' }));
    dropsMpFeature.init(engine);
    dropsMpFeature.onTick(16, 0, engine);
    await wait();
  });
  after(() => {
    delete globalThis.document;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
    delete globalThis.groddleDrops;
    delete globalThis.lastFetch;
  });

  it('before the server says it carries a note\'s words, a note stays your own', async () => {
    assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'note', count: 1, x: 900, y: 620, copy: 1 }, engine), null);
    assert.equal(sent('ground_drop').length, 0);
  });

  it('a note dropped goes to the server with its own words and is gone from the pack once settled', async () => {
    client.emit('msg:ground_state', { street: STREET, notes: true, stacks: [] });
    assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'note', count: 2, x: 900, y: 620, copy: 1 }, engine), true);
    await wait();
    const d = sent('ground_drop');
    assert.equal(d.length, 1);
    assert.equal(d[0].item.c, 'note');
    assert.equal(d[0].item.n, 1, 'one note at a time (note.js stackmax 1)');
    assert.deepEqual(d[0].item.t, { title: 'For Bo', body: 'Meet at the shrine', author: 0 }, 'the copy picked, its words');
    const op = 'drop-00000000000000b1';
    client.emit('msg:ground_dropped', { op, ref: d[0].ref, status: 'settled', stack: { id: op, c: 'note', n: 1, x: 900, y: 600, by: { id: 7, name: 'Ada' }, at: 1, t: { title: 'For Bo', body: 'Meet at the shrine', author: { id: 7, name: 'Ada' } } } });
    assert.equal(countItem(inv, 'note'), 1);
    assert.deepEqual(copyTags(toolState, 'note').map((w) => w.title), ['Kept'], 'the note that went down took its words; the other keeps its own');
    const words = dropsMpFeature.sharedGroundNoteWords(op, engine);
    assert.equal(words.title, 'For Bo');
    assert.equal(words.lastEditor, 'player', 'Ada wrote it');
  });

  it('its writer writes on it for everyone; the words come back filtered from the server', async () => {
    const op = 'drop-00000000000000b1';
    assert.equal(dropsMpFeature.sharedGroundNoteWrite(op, 'For Bo', 'Meet at the shrine at noon', engine), true);
    assert.deepEqual(sent('ground_write').at(-1), { id: op, title: 'For Bo', body: 'Meet at the shrine at noon' });
    assert.equal(dropsMpFeature.sharedGroundNoteWords(op, engine).body, 'Meet at the shrine at noon', 'shown at once');
    client.emit('msg:ground_written', { id: op, status: 'settled' });
    client.emit('msg:ground_added', { stack: { id: op, c: 'note', n: 1, x: 900, y: 600, by: { id: 7, name: 'Ada' }, at: 1, t: { title: 'For Bo', body: 'Meet at the #!@$ shrine', author: { id: 7, name: 'Ada' } } } });
    assert.equal(dropsMpFeature.sharedGroundNoteWords(op, engine).body, 'Meet at the #!@$ shrine', 'as everyone reads it');
  });

  it('a refused Write on goes back to the words the street holds', async () => {
    const op = 'drop-00000000000000b1';
    dropsMpFeature.sharedGroundNoteWrite(op, 'x', 'y', engine);
    client.emit('msg:ground_written', { id: op, status: 'refused', why: 'mine', text: 'This is not your note.' });
    assert.equal(dropsMpFeature.sharedGroundNoteWords(op, engine).body, 'Meet at the #!@$ shrine');
    assert.ok(lines.includes('This is not your note.'));
  });

  it('picking up Bo\'s note brings its words and its writer into the pack', async () => {
    const op = 'drop-00000000000000c2';
    client.emit('msg:ground_added', { stack: { id: op, c: 'note', n: 1, x: 950, y: 600, by: { id: 9, name: 'Bo' }, at: 2, t: { title: 'From Bo', body: 'Thanks!', author: { id: 9, name: 'Bo' } } } });
    const target = { classId: 'dropped_item', state: { id: op, classTsid: 'note', count: 1, shared: true }, worldItemId: op };
    assert.equal(dropsMpFeature.sharedPickup(target, engine, 1), true);
    assert.deepEqual(sent('ground_pickup').at(-1), { id: op });
    client.emit('msg:ground_taken', { op: `${op}-t`, id: op, status: 'settled', item: { c: 'note', n: 1, r: 0, t: { title: 'From Bo', body: 'Thanks!', author: { id: 9, name: 'Bo' } } } });
    assert.equal(countItem(inv, 'note'), 2);
    const got = copyTags(toolState, 'note')[1];
    assert.equal(got.title, 'From Bo');
    assert.equal(got.body, 'Thanks!');
    assert.equal(got.lastEditor, 'player:9');
    assert.equal(got.authorName, 'Bo');
  });

  it('Report sends a note to the administrators through the site', async () => {
    const out = await dropsMpFeature.sharedGroundNoteReport('drop-00000000000000b1', 'rude', engine);
    assert.deepEqual(out, { ok: true, text: GROUND_NOTE_TEXT.reported });
    assert.match(globalThis.lastFetch, /groddle\/v1\/drops\/drop-00000000000000b1\/report$/);
  });
});

function php(body) {
  const classes = ['WordFilter', 'LedgerMath', 'LedgerGift', 'BugReports', 'AdminConsole', 'LedgerBoard', 'AdminBoards', 'GroundNotes', 'LedgerDrop', 'CopyTags', 'Economy'];
  const code = `foreach (${JSON.stringify(classes).replace(/"/g, "'")} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\GroundNotes; use Groddle\\Minn\\LedgerDrop; use Groddle\\Minn\\AdminBoards; echo json_encode(${body}, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

describe('the site keeps a note\'s words with its stack (src/GroundNotes.php)', { skip: skipSite }, () => {
  it('filters the words as the note goes public and keeps the writer it can prove', () => {
    assert.deepEqual(php(`GroundNotes::claim(['title' => "Hi <b>there\\nyou", 'body' => "what the fuck\\nok", 'author' => 9])`), { title: 'Hi <b>there you', body: 'what the #!@$\nok', author: 9, remake: false });
    const w = (claim, reached) => php(`GroundNotes::writer(7, GroundNotes::claim(${claim}), ${reached})`);
    assert.equal(w(`['title' => 'a', 'body' => 'b', 'author' => 9]`, 'true'), 9, 'Bo\'s very words reached Ada');
    assert.equal(w(`['title' => 'a', 'body' => 'b', 'author' => 9]`, 'false'), 7, 'a claim it can\'t prove: the dropper wrote it');
    assert.equal(w(`['title' => 'a', 'body' => 'b']`, 'false'), 7);
    assert.equal(w(`['title' => '', 'body' => '']`, 'false'), 0, 'a blank note has no writer (note.js onCreate)');
    assert.equal(w(`['title' => 'a', 'body' => 'b', 'remake' => true]`, 'false'), 0, 'the remake\'s words have no writer');
    assert.deepEqual(php(`GroundNotes::out(GroundNotes::stored('T', 'B', 9, false), [9 => 'Bo'])`), { title: 'T', body: 'B', author: { id: 9, name: 'Bo' } });
  });

  it('a drop of a note carries its words; two notes in one drop are not one', () => {
    const c = php(`LedgerDrop::call(['op' => 'drop-00000000000000a1', 'id' => 7, 'street' => 'LA5101HF7F429V', 'x' => 1, 'y' => 2, 'item' => ['c' => 'note', 'n' => 1, 't' => ['title' => 'x', 'body' => 'fuck', 'author' => 9]]])`);
    assert.deepEqual(c.note, { title: 'x', body: '#!@$', author: 9, remake: false });
    assert.equal(php(`LedgerDrop::call(['op' => 'drop-00000000000000a1', 'id' => 7, 'street' => 'LA5101HF7F429V', 'item' => ['c' => 'note', 'n' => 2]])`), null);
  });

  it('only the writer writes on it, or anyone on a note nobody wrote (note.js 126)', () => {
    const row = (tag) => `['status' => 'ground', 'class_tsid' => 'note', 'count' => 1, 'tag' => ${tag}]`;
    assert.equal(php(`GroundNotes::mayWrite(${row(`GroundNotes::stored('a', 'b', 9, false)`)}, 7)`), 'mine');
    assert.equal(php(`GroundNotes::mayWrite(${row(`GroundNotes::stored('a', 'b', 9, false)`)}, 9)`), '');
    assert.equal(php(`GroundNotes::mayWrite(${row(`GroundNotes::stored('', '', 0, false)`)}, 7)`), '');
    assert.equal(php(`GroundNotes::mayWrite(['status' => 'taken', 'class_tsid' => 'note', 'count' => 1, 'tag' => null], 7)`), 'gone');
    assert.equal(php(`GroundNotes::mayWrite(null, 7)`), 'gone');
  });

  it('a report carries the note\'s words and writer, and how to remove it, never an IM', () => {
    const m = php(`GroundNotes::reportMessage('Hechey Track', 'drop-00000000000000a1', ['title' => 'Rude', 'body' => 'words', 'author' => ['id' => 9, 'name' => 'Bo']], 'Ada', 'mean')`);
    assert.match(m, /^Reporting a note on the ground in Hechey Track\n/);
    assert.match(m, /Title: Rude\nWritten by: Bo \(#9\)\nDropped by: Ada\n\nwords\n/);
    assert.match(m, /Why: mean\nNote: drop-00000000000000a1\n/);
    assert.match(m, /Boards tab \(Remove\)/);
    assert.ok(!/[—–]/.test(m));
    assert.equal(php(`GroundNotes::placeLabel('HOME-7', [], [7 => 'Ada'])`), "Ada's home street");
    const src = readFileSync(sitePath('src/GroundNotes.php'), 'utf8');
    assert.match(src, /'\/groddle\/v1\/drops\/\{id:drop-\[0-9a-f\]\{16\}\}\/report'/);
    assert.ok(!/groddle_im_lines|ChatHistory/.test(src), 'no IM is read');
  });

  it('the console lists ground notes beside board notes and Remove takes one off the ground', () => {
    const row = php(`GroundNotes::consoleRow(['id' => 'drop-00000000000000a1', 'street' => 'HOME-7', 'dropper_id' => 7, 'tag' => GroundNotes::stored('T', 'B', 9, false), 'status' => 'ground', 'created_at' => '2026-12-02 12:00:00', 'n' => 2], [7 => 'Ada', 9 => 'Bo'], [])`);
    assert.deepEqual([row.status, row.reports, row.ground, row.author.name, row.poster.name, row.street.label], ['pinned', 2, true, 'Bo', 'Ada', "Ada's home street (on the ground)"]);
    const merged = php(`AdminBoards::merged([['id' => 'board-a', 'status' => 'pinned', 'reports' => 0, 'at' => 5]], [['id' => 'drop-b', 'status' => 'pinned', 'reports' => 1, 'at' => 1], ['id' => 'drop-c', 'status' => 'taken', 'reports' => 3, 'at' => 9]])`);
    assert.deepEqual(merged.map((r) => r.id), ['drop-b', 'drop-c', 'board-a'], 'reported ones still down first, then the newest');
    const admin = readFileSync(sitePath('src/AdminBoards.php'), 'utf8');
    assert.match(admin, /LedgerDrop::opId\(\$id\)[\s\S]*removeGround/);
    assert.match(admin, /post\('drop_remove'/);
    assert.match(readFileSync(sitePath('src/Ledger.php'), 'utf8'), /GroundNotes::isNoteOp\(\$this->db, \$p\['trade'\]\) => GroundNotes::catchUp\(/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new GroundNotes\(\$minn\)/);
  });
});
