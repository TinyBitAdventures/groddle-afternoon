// #964 (b): the Encyclopedia listed verbs Glitch had switched off, such as the Crafty Bot's Teach and
// Stop Crafting (npc_crafty_bot.js 500-503 and 565-568, "Disabling for now": their conditions return
// { state: null } first, so the menu never showed them). The pages leave such verbs out.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GSJS, disabledVerb, readGsjsItem } from '../tools/catalog/build.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const skip = existsSync(join(GSJS, 'items/npc_crafty_bot.js')) ? false : `needs GameServerJS at ${GSJS}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

it('reads a conditions that returns { state: null } first as disabled', () => {
  assert.equal(disabledVerb('\t"conditions"\t\t\t: function(pc, drop_stack){\n\n\t\t// Disabling for now.\n\t\treturn {state: null};\n\n\t\tif (x) return {state:\'enabled\'};'), true);
  assert.equal(disabledVerb('\t"conditions"\t\t\t: function(pc, drop_stack){\n\t\tif (!this.isPlayerOwner(pc)){\n\t\t\treturn {state: null};\n\t\t}'), false);
  assert.equal(disabledVerb('\t"name"\t: "craft",'), false);
});

it('the Crafty Bot page shows no Teach or Stop Crafting', { skip }, () => {
  const names = readGsjsItem('npc_crafty_bot').verbs.map((v) => v.name);
  assert.ok(names.includes('craft'));
  assert.ok(!names.includes('teach') && !names.includes('Stop Crafting'), names.join(', '));
  const page = readFileSync(join(root, 'public/encyclopedia/people/npc_crafty_bot/index.html'), 'utf8');
  assert.doesNotMatch(page, /<dt>teach<\/dt>|<dt>Stop Crafting<\/dt>/);
  assert.match(page, /<dt>craft<\/dt>/);
});

it('no Encyclopedia page lists a verb Glitch had disabled', { skip }, () => {
  const disabled = new Map();
  for (const f of readdirSync(join(GSJS, 'items'))) {
    if (!f.endsWith('.js')) continue;
    const text = readFileSync(join(GSJS, 'items', f), 'utf8');
    for (const m of text.matchAll(/^verbs\.([a-z_0-9]+)\s*=\s*\{/gm)) {
      const next = text.slice(m.index + 1).search(/^verbs\./m);
      const lit = text.slice(m.index, next < 0 ? undefined : m.index + 1 + next);
      if (!disabledVerb(lit)) continue;
      const str = (k) => {
        const v = new RegExp(`^\\t"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(lit)?.[1];
        return v == null ? '' : JSON.parse(`"${v}"`);
      };
      const id = f.slice(0, -3);
      if (!disabled.has(id)) disabled.set(id, []);
      disabled.get(id).push(`<dt>${esc(str('name'))}</dt><dd>${esc(str('tooltip'))}</dd>`);
    }
  }
  assert.ok(disabled.size > 10);
  const bad = [];
  let pages = 0;
  for (const section of ['items', 'animals', 'people']) {
    for (const [id, tips] of disabled) {
      const file = join(root, 'public/encyclopedia', section, id, 'index.html');
      if (!existsSync(file)) continue;
      pages++;
      const page = readFileSync(file, 'utf8');
      for (const row of tips) if (page.includes(row)) bad.push(`${section}/${id}: ${row}`);
    }
  }
  assert.ok(pages > 10, `${pages} pages`);
  assert.deepEqual(bad, []);
});
