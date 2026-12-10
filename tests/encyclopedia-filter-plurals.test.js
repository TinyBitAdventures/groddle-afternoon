/**
 * Encyclopedia review (2026-12-10, B3): the skills and achievements filters said "All categorys",
 * because the list's "All …" option added an "s" to its group word.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ency = join(import.meta.dirname, '..', 'public', 'encyclopedia');

describe('encyclopedia: the list filters\' "All …" option', () => {
  it('reads "All categories" on skills and achievements', () => {
    for (const s of ['skills', 'achievements']) assert.match(readFileSync(join(ency, s, 'index.html'), 'utf8'), /<option value="">All categories<\/option>/, s);
  });

  it('no section list says "All …ys" or "All …s" for a word that does not take one', () => {
    for (const s of readdirSync(ency)) {
      const f = join(ency, s, 'index.html');
      if (!existsSync(f)) continue;
      const opts = [...readFileSync(f, 'utf8').matchAll(/<option value="">All ([^<]+)<\/option>/g)].map((m) => m[1]);
      for (const o of opts) assert.ok(!/ys$/.test(o), `${s}: "All ${o}"`);
    }
  });
});
