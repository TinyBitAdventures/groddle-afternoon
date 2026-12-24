/**
 * Austin 2026-12-24: with a parcel waiting, the mail icon sat low and left in a white box. The parcel's tag
 * was #mail-btn::before, which Modern's bar draws the envelope with, so the tag's place and border went to it.
 * Run: node --test tests/mail-parcel-icon.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../public/style.css'), 'utf8');

it('the parcel tag and the envelope are two pieces', () => {
  assert.match(css, /#mail-btn[^{]*\{ --bar-icon:/, 'Modern draws the envelope from --bar-icon');
  assert.match(css, /#mail-btn\[data-parcel\]::after \{/);
  assert.doesNotMatch(css, /#mail-btn\[data-parcel\][^{]*::before/);
});
