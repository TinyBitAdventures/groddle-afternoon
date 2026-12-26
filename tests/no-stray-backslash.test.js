/**
 * The buff "Steady as a Rook" read: Slows down your \"natural mood loss\" by half. The builder
 * (glitch-audit scripts/extract-gsjs-content.mjs) copied the words between the source file's quotes with
 * their escapes. The same cut left two sign lines of a skill quest as `<font color=\` (js/location-events.js
 * parseEventCode stopped at the first escaped quote).
 *
 * No text the built data shows a player holds a backslash, but for Glitch's own two faces: \o/ and :\
 * Run: node --test tests/no-stray-backslash.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import { parseEventCode } from '../public/js/location-events.js?v=fac54a7b';

const PUB = join(import.meta.dirname, '../public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const stray = (s) => s.replaceAll('\\o/', '').replaceAll(':\\', '').includes('\\');

/** Every string in a value that holds a stray backslash, as "path: text". */
function strays(value, path = '', seen = new Set()) {
  if (typeof value === 'string') return stray(value) ? [`${path}: ${value.slice(0, 120)}`] : [];
  if (!value || typeof value !== 'object' || value instanceof RegExp || seen.has(value)) return [];
  seen.add(value);
  const rows = value instanceof Map ? [...value] : Object.entries(value);
  return rows.flatMap(([k, v]) => [...(stray(String(k)) ? [`${path}.${k} (key)`] : []), ...strays(v, `${path}.${k}`, seen)]);
}

describe('no stray backslash in what a player reads', () => {
  it('the catalogs in assets/content (buffs, skills, items, badges, quests, recipes)', () => {
    const files = readdirSync(join(PUB, 'assets/content')).filter((f) => f.endsWith('.json') && f !== 'zone.schema.json');
    for (const f of ['buffs.json', 'skills.json', 'item-info.json', 'achievements.json', 'quests.json']) assert.ok(files.includes(f), f);
    for (const f of files) assert.deepEqual(strays(json(`assets/content/${f}`)), [], f);
  });

  it('the generated data modules and the item, upgrade and skill catalogs', async () => {
    const files = readdirSync(join(PUB, 'js')).filter((f) => /(-data|^inventory|^imagination.*|^skill-.*|^buffs|^furniture.*|-catalog)\.js$/.test(f));
    for (const f of ['imagination-data.js', 'item-names-data.js', 'inventory.js', 'skill-tree.js', 'buffs.js']) assert.ok(files.includes(f), f);
    for (const f of files) {
      const mod = await import(pathToFileURL(join(PUB, 'js', f)).href);
      assert.deepEqual(strays({ ...mod }), [], f);
    }
  });

  it('the encyclopedia\'s own copies', () => {
    for (const f of ['encyclopedia/search.json', 'encyclopedia/items/facts.json', 'encyclopedia/facts/buffs.json']) assert.deepEqual(strays(json(f)), [], f);
  });

  it('the streets\' lines (signs, voices)', () => {
    for (const f of readdirSync(join(PUB, 'assets/streets')).filter((x) => /^[GL][A-Z0-9]+\.json$/.test(x))) {
      assert.deepEqual(strays(json(`assets/streets/${f}`).events || {}), [], f);
    }
  });
});

describe('where the words are cut from the source', () => {
  const GSJS = join(import.meta.dirname, '../../glitch-GameServerJS/items/catalog_buffs.js');
  it('Steady as a Rook and the camera\'s wait say what the source says', { skip: !existsSync(GSJS) }, () => {
    const src = readFileSync(GSJS, 'utf8');
    const buffs = json('assets/content/buffs.json');
    for (const id of ['rookswort', 'camera_recharging']) {
      assert.ok(buffs[id].desc.includes('"'));
      assert.ok(src.includes(`"${buffs[id].desc.replaceAll('"', '\\"')}"`), id);
    }
  });

  it('an escaped quote does not end an activity line', () => {
    assert.deepEqual(parseEventCode("pc.sendActivity('<font color=\\'#000000\\'>Regular watering.</font>', null, true);"), { type: 'activity', text: 'Regular watering.' });
    assert.deepEqual(parseEventCode('pc.sendActivity("Say \\"hi\\"");'), { type: 'activity', text: 'Say "hi"' });
  });
});
