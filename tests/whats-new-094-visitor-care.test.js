/**
 * Austin (12-05): the v0.94.0 What's new line about a visitor's care read "asks your home first and pays only
 * once"; it says now "A visitor's care for your trees, animals and garden now counts once and can't be
 * repeated." in both files the loading card and the What's new window read. Fails on main 233abe6ff46.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LINE = "A visitor's care for your trees, animals and garden now counts once and can't be repeated.";

describe('What\'s new v0.94.0: the visitor-care line', () => {
  for (const file of ['public/play/whats-new.json', 'public/play/whats-new-all.json']) {
    it(file, () => {
      const text = readFileSync(join(root, file), 'utf8');
      assert.ok(!text.includes('asks your home first'), 'the old wording is gone');
      const json = JSON.parse(text);
      const releases = Array.isArray(json) ? json : json.releases || Object.values(json).find(Array.isArray);
      const v094 = releases.find((r) => String(r.version || r.v || '').replace(/^v/, '') === '0.94.0');
      assert.ok(v094, 'the v0.94.0 entry');
      assert.ok(JSON.stringify(v094).includes(JSON.stringify(LINE).slice(1, -1)), JSON.stringify(v094).slice(0, 300));
    });
  }
});
