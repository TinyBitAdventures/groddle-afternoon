/**
 * Live chat message editing with revision history viewable by all viewers.
 *
 * Covers:
 * - js/chat-edit.js pure rules (author-only editability across Global, Live Help, Trade, Greeters,
 *   and group chats; never Local, party, IMs, or notes; plain copy with no em/en-dashes);
 * - js/minn-account.js editChannelLine + chatLineRevisions REST calls;
 * - js/ui/social-drawer.js EDITING: inline Edit form on author's own lines, clickable "(edited)"
 *   revision history card open to ALL viewers (author and non-author alike), fallback to cached
 *   live revisions;
 * - groddle-afternoon-site community/chat-pure.js editableKey + lineRows (edit & view edit history).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { EDIT_TEXT, applyLineEdit, cleanEditText, editableChannel, editableIm, formatRevisionTime, imLineIdOf, mayEdit } from '../public/js/chat-edit.js?v=7deab936';
import { createMinnAccount } from '../public/js/minn-account.js?v=5f13a358';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=f002fbba';
import { createNotifier } from '../public/js/notify.js?v=52bcead0';
import { chatLine } from '../public/js/groups.js?v=34e3e76a';
import { drawerLine as imDrawerLine, normalLine as imNormalLine } from '../public/js/player-im.js?v=e6c4a4ed';
import { replyLine } from '../public/js/features/chat-threads-feature.js?v=cbbc09c6';
import { memoryStore, page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DASH = /[—–]/;
const BASE = 'https://groddle.localhost/';

describe('live chat editing rules (js/chat-edit.js)', () => {
  it('only the author may edit kept lines in channels, groups, and IMs; never Local, party, notes, or others', () => {
    const mine = { name: 'Ada', text: 'typo', mine: true, rk: 'l:42' };
    const theirs = { name: 'Bo', text: 'typo', mine: false, rk: 'l:43' };
    const myIm = { name: 'Ada', text: 'im typo', mine: true, rk: 'im:7:3' };
    const theirIm = { name: 'Bo', text: 'im typo', mine: false, rk: 'im:7:4' };
    for (const chatId of ['global', 'help', 'trade', 'greeters', 'group:12']) {
      assert.equal(mayEdit({ chatId, line: mine }), true, chatId);
      assert.equal(mayEdit({ chatId, line: theirs }), false, `${chatId} other player`);
    }
    assert.equal(mayEdit({ chatId: 'im:7', line: myIm }), true, 'own IM line');
    assert.equal(mayEdit({ chatId: 'im:7', line: theirIm }), false, 'other player IM line');
    assert.equal(mayEdit({ chatId: 'im:7', line: mine }), false, 'channel key in IM chat');
    for (const chatId of ['local', 'party', 'butler', 'activity', '']) {
      assert.equal(mayEdit({ chatId, line: mine }), false, chatId);
      assert.equal(mayEdit({ chatId, line: myIm }), false, `${chatId} im line`);
    }
    assert.equal(mayEdit({ chatId: 'global', line: { ...mine, rk: '' } }), false, 'no lid');
    assert.equal(mayEdit({ chatId: 'global', line: { ...mine, rk: 'im:7:3' } }), false, 'IM key in channel');
    assert.equal(mayEdit({ chatId: 'global', line: { ...mine, note: true } }), false, 'note');
    assert.equal(mayEdit({ chatId: 'im:7', line: { ...myIm, note: true } }), false, 'IM note');
    assert.equal(editableChannel('global'), 'global');
    assert.equal(editableChannel('group:42'), 'group-42');
    assert.equal(editableChannel('greeters'), 'greeters');
    assert.equal(editableChannel('local'), '');
    assert.equal(editableIm('im:7'), 7);
    assert.equal(editableIm('global'), 0);
    assert.equal(imLineIdOf('im:7:12'), 12);
    assert.equal(imLineIdOf('l:12'), 0);
  });

  it('cleanEditText, applyLineEdit, formatRevisionTime, and copy contain no em/en-dashes', () => {
    assert.equal(cleanEditText('  hello   world \n '), 'hello world');
    const lines = [
      { lid: 10, text: 'first', edited: 0 },
      { lid: 11, text: 'secnd', edited: 0 },
    ];
    const next = applyLineEdit(lines, {
      lid: 11,
      text: 'second',
      edited: 1700000050000,
      revisions: [{ text: 'secnd', at: 1700000000000, replacedAt: 1700000050000 }],
    });
    assert.notEqual(next, lines);
    assert.equal(next[1].text, 'second');
    assert.equal(next[1].edited, 1700000050000);
    assert.equal(next[1].revisions.length, 1);
    assert.equal(applyLineEdit(lines, { lid: 999, text: 'nope' }), lines);
    assert.ok(formatRevisionTime(1700000000000).length > 0);
    assert.equal(formatRevisionTime(0), '');
    for (const v of Object.values(EDIT_TEXT)) {
      assert.doesNotMatch(typeof v === 'function' ? v(2) : v, DASH);
    }
  });

  it('chatLine, replyLine, and IM lines preserve edited timestamps and cached revisions', () => {
    const rev = [{ text: 'old', at: 1000, replacedAt: 2000 }];
    const cl = chatLine({ id: 7, name: 'Ada', text: 'new', at: 1000, lid: 55, edited: 2000, revisions: rev });
    assert.equal(cl.edited, 2000);
    assert.deepEqual(cl.revisions, rev);
    const rl = replyLine({ id: 7, name: 'Ada', text: 'new', at: 1000, lid: 56, edited: 2500, revisions: rev }, { me: 7 });
    assert.equal(rl.edited, 2500);
    assert.deepEqual(rl.revisions, rev);
    const il = imNormalLine({ id: 9, from: 7, text: 'new im', at: 1000, edited: 3000, revisions: rev });
    assert.equal(il.edited, 3000);
    assert.deepEqual(il.revisions, rev);
    const dl = imDrawerLine(il, { me: 7, myName: 'You', name: 'Bo', withId: 9 });
    assert.equal(dl.edited, 3000);
    assert.deepEqual(dl.revisions, rev);
    assert.equal(dl.rk, 'im:9:9');
    const updatedIm = applyLineEdit([il], { id: 9, text: 'newer im', edited: 4000, revisions: [...rev, { text: 'new im', at: 3000, replacedAt: 4000 }] });
    assert.equal(updatedIm[0].text, 'newer im');
    assert.equal(updatedIm[0].edited, 4000);
    assert.equal(updatedIm[0].revisions.length, 2);

    // Duplicate IM line_ids across rolling history match newest-first (from the end of lines).
    const dupes = [
      { id: 9, rk: 'im:7:9', text: 'older msg', edited: 0 },
      { id: 10, rk: 'im:7:10', text: 'middle msg', edited: 0 },
      { id: 9, rk: 'im:7:9', text: 'newest msg', edited: 0 },
    ];
    const editedNewest = applyLineEdit(dupes, { id: 9, text: 'edited newest', edited: 5000 });
    assert.equal(editedNewest[0].text, 'older msg', 'older duplicate stays untouched');
    assert.equal(editedNewest[2].text, 'edited newest', 'newest duplicate is updated');
  });
});

describe('site REST client for editing and revisions (js/minn-account.js)', () => {
  it('calls POST .../edit and GET .../revisions with the REST nonce', async () => {
    const calls = [];
    const acc = createMinnAccount({
      baseUri: BASE,
      nonce: 'abcdef0123',
      fetch: async (url, init) => {
        calls.push([String(url), init?.method || 'GET', init?.headers?.['X-WP-Nonce'], init?.body || null]);
        if (String(url).endsWith('/edit')) {
          return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ status: 'edited', lid: 12, text: 'fixed', edited: 2000, revisions: [{ text: 'typo', at: 1000, replacedAt: 2000 }] }) };
        }
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ lid: 12, current: { text: 'fixed', at: 2000 }, revisions: [{ text: 'typo', at: 1000, replacedAt: 2000 }] }) };
      },
    });
    const edited = await acc.editChannelLine('group-9', 12, 'fixed');
    assert.equal(edited.text, 'fixed');
    const revs = await acc.chatLineRevisions('group-9', 12);
    assert.equal(revs.revisions[0].text, 'typo');
    const imEdited = await acc.editImLine(7, 4, 'fixed im', 1700000000000);
    assert.equal(imEdited.text, 'fixed');
    const imRevs = await acc.imLineRevisions(7, 4, 1700000000000);
    assert.equal(imRevs.revisions[0].text, 'typo');
    assert.deepEqual(calls, [
      [`${BASE}wp-json/groddle/v1/chat/channels/group-9/lines/12/edit`, 'POST', 'abcdef0123', JSON.stringify({ text: 'fixed' })],
      [`${BASE}wp-json/groddle/v1/chat/channels/group-9/lines/12/revisions`, 'GET', 'abcdef0123', null],
      [`${BASE}wp-json/groddle/v1/chat/ims/7/lines/4/edit`, 'POST', 'abcdef0123', JSON.stringify({ text: 'fixed im', at: 1700000000000 })],
      [`${BASE}wp-json/groddle/v1/chat/ims/7/lines/4/revisions?at=1700000000000`, 'GET', 'abcdef0123', null],
    ]);
  });
});

const SAVED = ['document', 'addEventListener', 'CSS', 'requestAnimationFrame', 'groddleSocial'];

function drawerRig() {
  const t = page();
  globalThis.document = t.doc;
  globalThis.addEventListener = () => {};
  globalThis.CSS = { escape: (s) => s };
  globalThis.requestAnimationFrame = (fn) => fn();
  let drawer = null;
  const notifier = createNotifier({ onChange: () => drawer?.update() });
  drawer = mountSocialDrawer({
    root: t.game,
    dock: t.dock,
    notifier,
    mode: 'online',
    storage: memoryStore(),
    width: () => 1920,
    setData: () => {},
  });
  const log = () => t.dock.querySelector('[data-social-log]');
  const rows = () => log().children.filter((c) => c.tagName === 'P');
  return { t, drawer, log, rows };
}

describe('Social drawer edit button and viewer-visible revision history (js/ui/social-drawer.js)', () => {
  const saved = {};
  let r;
  before(() => {
    for (const k of SAVED) saved[k] = globalThis[k];
    r = drawerRig();
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
  });

  it('solo has no editing API; online draws Edit only on own lines and revision history for ALL viewers', async () => {
    const solo = page();
    assert.equal(mountSocialDrawer({ root: solo.game, dock: solo.dock, notifier: createNotifier({}), mode: 'solo', storage: memoryStore(), width: () => 1920 }).editing, null);
    globalThis.document = r.t.doc;
    r.drawer.channel('global', { label: 'Global Chat', threads: true });
    const at = 1700000000000;
    r.drawer.push('global', { name: 'You', text: 'my typo', mine: true, playerId: 7, at, rk: 'l:101' });
    r.drawer.push('global', { name: 'flask', text: 'aeghor fixed', mine: false, playerId: 9, at: at + 1000, rk: 'l:102', edited: at + 5000 });
    r.drawer.select('global');

    const savedEdits = [];
    const revCalls = [];
    r.drawer.editing.connect({
      can: (chatId, line) => mayEdit({ chatId, line }),
      async save(chatId, line, text) {
        savedEdits.push([chatId, line.rk, text]);
        return { ok: true, text, edited: at + 9000 };
      },
      async revisions(chatId, line) {
        revCalls.push([chatId, line.rk]);
        return {
          lid: 102,
          current: { text: 'aeghor fixed', at: at + 5000 },
          revisions: [{ text: 'auto cucumber', at: at + 1000, replacedAt: at + 5000 }],
        };
      },
    });

    // Only own line gets Edit button (never flask's line).
    const editBtns = r.log().querySelectorAll('[data-line-edit]');
    assert.equal(editBtns.length, 1);
    assert.equal(editBtns[0].getAttribute('data-line-edit'), 'l:101');

    // Clicking Edit opens inline edit form and saves cleanly.
    const ownRow = r.rows()[0];
    assert.equal(r.drawer.editing.openEdit(ownRow), true);
    const form = ownRow.querySelector('[data-line-edit-form]');
    assert.ok(form, 'inline edit form rendered');
    const input = form.querySelector('.line-edit-input');
    input.value = 'my fixed message';
    let preventCalled = false;
    form.dispatch('submit', { preventDefault: () => { preventCalled = true; } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(preventCalled, true);
    assert.deepEqual(savedEdits, [['global', 'l:101', 'my fixed message']]);
    assert.equal(ownRow.querySelector('[data-line-edit-form]'), null, 'form closes after save');

    // Another player's edited line has clickable "(edited)" tag viewable by all viewers.
    const otherRow = r.rows()[1];
    const revBtn = otherRow.querySelector('[data-line-revisions]');
    assert.ok(revBtn, 'edited tag rendered on other player line');
    assert.equal(revBtn.textContent, '(edited)');
    await r.drawer.editing.toggleRevisions(otherRow);
    assert.deepEqual(revCalls, [['global', 'l:102']]);
    const box = otherRow.querySelector('[data-line-revisions-box]');
    assert.ok(box, 'revision history card opened');
    const texts = box.querySelectorAll('.line-rev-text').map((n) => n.textContent);
    assert.deepEqual(texts, ['auto cucumber', 'aeghor fixed']);

    // Multi-connector editing: an IM editor works alongside channels without clobbering them.
    r.drawer.channel('im:9', { label: 'Bo', section: 'private', threads: true });
    r.drawer.push('im:9', { name: 'You', text: 'im typo', mine: true, playerId: 0, at, rk: 'im:9:1' });
    r.drawer.push('im:9', { name: 'Bo', text: 'bo fixed', mine: false, playerId: 9, at: at + 1000, rk: 'im:9:2', edited: at + 4000 });
    const imEdits = [];
    const imRevCalls = [];
    r.drawer.editing.connect({
      key: 'im',
      owns: (chatId) => editableIm(chatId) > 0,
      can: (chatId, line) => mayEdit({ chatId, line }),
      async save(chatId, line, text) {
        imEdits.push([chatId, line.rk, text]);
        return { ok: true, text, edited: at + 8000 };
      },
      async revisions(chatId, line) {
        imRevCalls.push([chatId, line.rk]);
        return {
          line: 2,
          current: { text: 'bo fixed', at: at + 4000 },
          revisions: [{ text: 'bo orig', at: at + 1000, replacedAt: at + 4000 }],
        };
      },
    });
    r.drawer.select('im:9');
    const imBtns = r.log().querySelectorAll('[data-line-edit]');
    assert.equal(imBtns.length, 1);
    assert.equal(imBtns[0].getAttribute('data-line-edit'), 'im:9:1');
    const imOwnRow = r.rows()[0];
    assert.equal(r.drawer.editing.openEdit(imOwnRow), true);
    const imForm = imOwnRow.querySelector('[data-line-edit-form]');
    imForm.querySelector('.line-edit-input').value = 'im fixed';
    imForm.dispatch('submit', { preventDefault: () => {} });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(imEdits, [['im:9', 'im:9:1', 'im fixed']]);
    const imOtherRow = r.rows()[1];
    await r.drawer.editing.toggleRevisions(imOtherRow);
    assert.deepEqual(imRevCalls, [['im:9', 'im:9:2']]);
    const imRevTexts = imOtherRow.querySelector('[data-line-revisions-box]').querySelectorAll('.line-rev-text').map((n) => n.textContent);
    assert.deepEqual(imRevTexts, ['bo orig', 'bo fixed']);
  });
});

describe('website /chat/ pure edit rules (groddle-afternoon-site community/chat-pure.js)', () => {
  it('editableKey covers channels & groups, editableIm covers IMs, and lineRows exposes Edit & View edit history', { skip: skipWithoutSite }, async () => {
    const mod = await import(pathToFileURL(sitePath('community/chat-pure.js')).href);
    assert.equal(mod.editableKey('chan:global'), 'global');
    assert.equal(mod.editableKey('chan:help'), 'help');
    assert.equal(mod.editableKey('chan:trade'), 'trade');
    assert.equal(mod.editableKey('chan:group-12'), 'group-12');
    assert.equal(mod.editableKey('im:7'), '');
    assert.equal(mod.editableIm('im:7'), 7);
    assert.equal(mod.editableIm('chan:global'), 0);
    const ids = mod.lineRows({ mine: true, edit: true, edited: true }).map((r) => r.id);
    assert.ok(ids.includes('edit'));
    assert.ok(ids.includes('revisions'));
    const viewerIds = mod.lineRows({ mine: false, edit: false, edited: true }).map((r) => r.id);
    assert.ok(!viewerIds.includes('edit'));
    assert.ok(viewerIds.includes('revisions'));
  });
});

describe('capture-phase dock submit handlers ignore nested inline edit forms', () => {
  it('player-im-feature and groups-feature only intercept #local-chat-form, never .line-edit-form', () => {
    const imSrc = readFileSync(join(root, 'public/js/features/player-im-feature.js'), 'utf8');
    const grpSrc = readFileSync(join(root, 'public/js/features/groups-feature.js'), 'utf8');
    assert.match(imSrc, /dock\?\.addEventListener\('submit', \(e\) => \{\s*if \(e\?\.target && e\.target !== dock && \(form \? e\.target !== form : e\.target\.id !== 'local-chat-form'\)\) return;/);
    assert.match(grpSrc, /function onSubmit\(e\) \{\s*\/\/ Only intercept[^\n]*\n\s*if \(e\?\.target && e\.target !== dock && \(form \? e\.target !== form : e\.target\.id !== 'local-chat-form'\)\) return;/);
  });
});
