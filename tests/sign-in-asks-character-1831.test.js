/**
 * #1831 (Austin 2026-12-25, explainer call 416): signing in with the form asks which character to play when the login has
 * more than one, as opening the page signed in does. It walked straight in as the last one played.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { characterChoices, signInAsks } from '../public/js/online-boot.js?v=e21e6243';

const src = readFileSync(join(import.meta.dirname, '../public/js/online-boot.js'), 'utf8');

describe('#1831: choose a character after signing in', () => {
  it('asks after a sign-in, Google or a new password, never after a sign-up or its link', () => {
    for (const how of ['signin', 'google', 'reset']) assert.equal(signInAsks(how), true, how);
    for (const how of ['signup', 'verify', undefined]) assert.equal(signInAsks(how), false, String(how));
  });

  it('one character (or a list that did not load) goes straight in; two are asked about; a retired one does not count', () => {
    const session = { player: { id: 54, name: 'Ada' } };
    const rows = (characters) => characterChoices(characters && { current: 54, limit: 3, characters }, session).rows.length;
    assert.equal(rows(null), 1);
    assert.equal(rows([{ id: 54, name: 'Ada', first: true }]), 1);
    assert.equal(rows([{ id: 54, name: 'Ada', first: true }, { id: 77, name: 'Bo', retired: true }]), 1);
    assert.equal(rows([{ id: 54, name: 'Ada', first: true }, { id: 77, name: 'Bo' }]), 2);
    assert.match(src, /if \(justSignedIn && characterChoices\(characters, session\)\.rows\.length < 2\) \{\s+await enter\(/);
  });

  it('the forms\' answer decides whether this tab forgets its character', () => {
    assert.match(src, /const asks = signInAsks\(r\?\.how\);\s+markContinued\(!asks\);/);
  });
});
