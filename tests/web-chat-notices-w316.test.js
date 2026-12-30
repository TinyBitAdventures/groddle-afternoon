/**
 * W316: the website's /chat/ draws the game's own notices (a welcome, an event, a hall open, who joined a
 * group's chat) as they come. Who gets them is the server's (web_notes_test.go).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

describe('the game\'s notices on /chat/', { skip: skipWithoutSite }, () => {
  const src = skipWithoutSite ? '' : readFileSync(sitePath('community/chat-app.js'), 'utf8');
  const fn = (name) => {
    const body = new RegExp(`^function ${name}\\(.*?^}$`, 'ms').exec(src)?.[0];
    assert.ok(body, name);
    return body;
  };
  const load = () => new Function('location', 'clockOff', `const NOTES_MAX = 100; let noteN = 0; ${fn('addNote')} ${fn('withNotes')} return { addNote, withNotes };`)({ origin: 'https://groddleafternoon.com' }, 0);

  it('an event\'s notice ends in its link into the game, from a code of letters and digits only', () => {
    const { addNote } = load();
    const c = { notes: [] };
    addNote(c, { text: 'Ada is hosting a Feast.', at: 5, event: { code: 'abcd12' } });
    addNote(c, { text: 'Ada is hosting a Feast.', at: 6, event: { code: 'x" onclick="' } });
    addNote(c, { text: '', at: 7 });
    addNote(c, { text: 'An older server sent no time.' });
    assert.deepEqual(c.notes.slice(0, 2).map((n) => n.text), ['Ada is hosting a Feast. https://groddleafternoon.com/play/online/#event=ABCD12', 'Ada is hosting a Feast.']);
    assert.equal(c.notes.length, 3);
    assert.ok(c.notes[2].at > 1e12);
  });

  it('they stand among the lines by time, none from before the earliest line shown, a hundred at most', () => {
    const { addNote, withNotes } = load();
    const c = { notes: [], more: true };
    for (const at of [5, 15, 25]) addNote(c, { text: `n${at}`, at });
    const lines = [{ id: 1, at: 10 }, { id: 2, at: 20 }];
    assert.deepEqual(withNotes(c, lines).map((l) => l.at), [10, 15, 20, 25]);
    assert.deepEqual(withNotes({ ...c, more: false }, lines).map((l) => l.at), [5, 10, 15, 20, 25]);
    for (let i = 0; i < 200; i += 1) addNote(c, { text: 'n', at: 30 + i });
    assert.equal(c.notes.length, 100);
  });

  it('their words are text nodes, links made as a line\'s are', () => {
    assert.match(fn('noteNode'), /words\(li, l\.text\)/);
    assert.doesNotMatch(fn('noteNode'), /innerHTML/);
    assert.match(src, /case 'channel_note':/);
  });
});
