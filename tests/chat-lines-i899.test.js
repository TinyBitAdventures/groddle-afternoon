/**
 * I899: chat messages keep their line breaks. The rule (js/chat-lines.js, the server's chat_lines.go and the
 * site's ChatHistory::cleanLines pass the same cases), the box you type in, the bubble, and the ways out.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAT_MAX_LINES, chatLines, commandLine, lineCount, oneLine } from '../public/js/chat-lines.js?v=1b7abda1';
import { bindChatInput, chatBubbleText, newLineButton, roomForLine, rowsThatFit } from '../public/js/ui/chat-input.js?v=f9d7e0d3';
import { cleanEditText } from '../public/js/chat-edit.js?v=ce8451ec';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { partyCommand } from '../public/js/party.js?v=99127950';
import { FakeEl } from './social-fake-dom.js';
import { SERVER_DIR, SITE_DIR, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = readFileSync(join(root, 'tests/fixtures/chat-lines.json'), 'utf8');
const cases = JSON.parse(fixture);
const eight = '1\n2\n3\n4\n5\n6\n7\n8';

describe('the lines of a message', () => {
  for (const c of cases) it(c.name, () => assert.equal(chatLines(c.in), c.out));

  it('the server holds the same cases', { skip: skipWithoutServer }, () => {
    assert.equal(readFileSync(join(SERVER_DIR, 'testdata/chat-lines.json'), 'utf8'), fixture);
    assert.match(readFileSync(join(SERVER_DIR, 'chat_lines.go'), 'utf8'), new RegExp(`maxChatLines = ${CHAT_MAX_LINES}\\b`));
  });

  it('the site gives the same answers', { skip: skipWithoutSite || !existsSync('/usr/bin/php') }, () => {
    const src = readFileSync(join(SITE_DIR, 'src/ChatHistory.php'), 'utf8');
    const body = /public static function cleanLines\(.*?\n    \}\n/s.exec(src)?.[0];
    assert.ok(body, 'ChatHistory::cleanLines');
    assert.match(src, new RegExp(`const LINES_MAX = ${CHAT_MAX_LINES};`));
    const php = `class T { const LINES_MAX = ${CHAT_MAX_LINES}; const TEXT_MAX = 1000; ${body} } echo json_encode(array_map(fn ($c) => T::cleanLines($c['in']), json_decode(stream_get_contents(STDIN), true)));`;
    const out = JSON.parse(execFileSync('/usr/bin/php', ['-r', php], { input: fixture, encoding: 'utf8' }));
    assert.deepEqual(out, cases.map((c) => c.out));
  });
});

describe('the box', () => {
  function field(win = {}) {
    const f = new FakeEl('textarea');
    const form = new FakeEl('form');
    form.submits = 0;
    form.requestSubmit = () => { form.submits += 1; };
    form.append(f);
    f.value = '';
    f.selectionStart = 0;
    f.setSelectionRange = (a, b) => { f.selectionStart = a; f.selectionEnd = b; };
    const asked = [];
    bindChatInput(f, { form, win, onHistory: (k) => { asked.push(k); return true; } });
    return { f, form, asked };
  }
  const shiftEnter = (f) => f.dispatch('keydown', { key: 'Enter', shiftKey: true });

  it('Shift+Enter is the browser\'s new line until the eighth; Enter still sends', () => {
    const { f, form } = field();
    assert.equal(shiftEnter(f).defaultPrevented, true, 'an empty box starts no line');
    f.value = 'Roses are red,';
    assert.equal(shiftEnter(f).defaultPrevented, false);
    f.value = eight;
    assert.equal(shiftEnter(f).defaultPrevented, true, 'no ninth');
    assert.equal(form.submits, 0, 'none of them sent it');
    assert.equal(f.dispatch('keydown', { key: 'Enter' }).defaultPrevented, true);
    assert.equal(form.submits, 1);
    assert.equal(roomForLine('  \n '), false);
  });

  it('a pasted poem keeps its lines; past eight they join the last, the caret after them', () => {
    const { f } = field();
    f.value = 'one\n\ntwo';
    f.dispatch('input');
    assert.equal(f.value, 'one\n\ntwo', 'left as you wrote it: it is put right when it goes');
    f.value = `${eight}\n9\n10`;
    f.selectionStart = f.value.length;
    f.dispatch('input');
    assert.equal(f.value, `${eight} 9 10`);
    assert.equal(f.selectionStart, f.value.length);
  });

  it('grows to eight lines, or to the room there is, never under three', () => {
    assert.equal(rowsThatFit({}), 8);
    assert.equal(rowsThatFit({ room: 400, extra: 16 }), 8);
    assert.equal(rowsThatFit({ room: 120, extra: 16 }), 5);
    assert.equal(rowsThatFit({ room: 20, extra: 16 }), 3);
  });

  it('the New line button goes when the box is emptied from code (a sent message), not only by typing', () => {
    const src = readFileSync(join(root, 'public/js/ui/chat-input.js'), 'utf8');
    assert.match(src, /function fit\(\) \{\n    onFit\.get\(field\)\?\.\(\);/);
    assert.match(src, /onFit\.set\(field, sync\)/);
  });

  it('a computer gets no New line button', () => {
    const { f, form } = field();
    assert.equal(newLineButton(f, { before: form.children[0], win: { matchMedia: () => ({ matches: false }) } }), null);
  });
});

describe('on its way out, and the bubble', () => {
  it('the solo log keeps the lines of what was said, and only of that', () => {
    const n = createNotifier();
    n.chat('Ur: Roses are red,\npiggies  are pink.\n\nThe end.', { mine: true });
    assert.equal(n.entries.at(-1).text, 'Ur: Roses are red,\npiggies are pink.\nThe end.');
    n.log('Two\nlines');
    assert.equal(n.entries.at(-1).text, 'Two lines');
  });

  it('a command is one line, but /p keeps its message\'s', () => {
    assert.equal(commandLine(' /invite\nAda  Pine '), '/invite Ada  Pine');
    assert.equal(commandLine('/p one\ntwo'), '/p one\ntwo');
    assert.deepEqual(partyCommand(commandLine('/p one\n\n two')), { kind: 'chat', text: 'one\n\ntwo' });
    assert.deepEqual(partyCommand('/invite Ada\nPine'), { kind: 'invite', name: 'Ada Pine' });
    assert.equal(oneLine('and yet, I will\nreally miss it'), 'and yet, I will really miss it');
    assert.equal(cleanEditText(' one \n\ntwo'), 'one\n\ntwo');
    assert.equal(lineCount('a\n\nb'), 2);
  });

  it('the bubble shows six lines, then dots', () => {
    assert.equal(chatBubbleText('a\nb\nc'), 'a\nb\nc');
    assert.equal(chatBubbleText(eight), '1\n2\n3\n4\n5\n6…');
    assert.equal(chatBubbleText('1\n2\n3\n4\n5\n6,\n7'), '1\n2\n3\n4\n5\n6…');
    const long = chatBubbleText(`${'word '.repeat(40)}\n${'more '.repeat(40)}`);
    assert.ok(long.length <= 241 && long.endsWith('…'));
  });
});

describe('paragraphs (Austin 2026-12-30)', () => {
  it('a bubble leaves the empty line out, and a list keeps no gap of its own', async () => {
    const { firstLines } = await import('../public/js/chat-lines.js?v=1b7abda1');
    const { chatBlocks } = await import('../public/js/chat-style.js?v=6bae024a');
    assert.deepEqual(firstLines('one\n\ntwo'), { text: 'one\ntwo', more: false });
    assert.equal(chatBlocks('one\n\ntwo'), null, 'plain paragraphs are drawn as typed');
    const kinds = (s) => chatBlocks(s).map((b) => `${b.kind}${b.lines.length}`).join(' ');
    assert.equal(kinds('Bring:\n\n- pies\n\n- jam\n\nand hats\n\nthanks'), 'text1 ul2 text3');
    assert.equal(kinds('```\na\n\nb\n```'), 'code3', 'code keeps its empty lines');
  });
});
