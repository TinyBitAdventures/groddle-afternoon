/**
 * #798 (Austin's report G667): player-visible text still promised Teleportation Tokens, a paid web
 * currency the remake does not have. Following build-quests.mjs TEXT_OVERRIDES (Austin 2026-10-31),
 * the text drops the token clause: Teleportation V's description (tools/skill-overrides.mjs over the
 * generated skills.json), the Ilmenskie Jones completion (TEXT_OVERRIDES), the Teleportation Script's
 * description (js/teleportation.js, and the item catalog's ITEM_TEXT_OVERRIDES), and the encyclopedia's
 * imbue verb ("Spend a Teleportation Token", tools/catalog/build.mjs ABSENT_SYSTEM_VERB).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCRIPT_ITEM } from '../public/js/teleportation.js?v=36252e84';
import { SKILL_TEXT_OVERRIDES, applySkillOverrides } from '../tools/skill-overrides.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const json = (p) => JSON.parse(readFileSync(pub(p), 'utf8'));
const TOKEN = /teleportation tokens?|more with tokens/i;
const GSJS = join(root, '..', 'glitch-GameServerJS');

describe('no text promises Teleportation Tokens (#798)', () => {
  it('no skill text mentions teleportation tokens, and Teleportation V reads "twice a day."', () => {
    const skills = json('assets/content/skills.json');
    assert.deepEqual(Object.values(skills).filter((s) => TOKEN.test(`${s.description} ${s.learned}`)).map((s) => s.classTsid), []);
    assert.match(skills.teleportation_5.description, /\(say, your friend Monty\) twice a day\. With more map teleports/);
  });

  it('skills.json has every override applied (node tools/skill-overrides.mjs after a content rebuild)', () => {
    assert.equal(applySkillOverrides(json('assets/content/skills.json')), 0);
    assert.ok(SKILL_TEXT_OVERRIDES.teleportation_5);
    const out = execFileSync(process.execPath, [join(root, 'tools/skill-overrides.mjs'), '--check'], { encoding: 'utf8' });
    assert.match(out, /applied/);
  });

  it('no quest text mentions tokens for teleporting; the Ilmenskie Jones line still reads on', () => {
    const quests = json('assets/content/quests.json');
    assert.deepEqual(Object.entries(quests).filter(([, q]) => TOKEN.test(JSON.stringify(q))).map(([k]) => k), []);
    assert.match(quests.teleportation_rescue_pig.completion, /Let's do that: whenever the mood takes you, just open the map, choose a street to teleport to, and click!/);
  });

  it("the Teleportation Script's description offers only the energy", () => {
    assert.doesNotMatch(SCRIPT_ITEM.desc, /Token/);
    assert.match(SCRIPT_ITEM.desc, /as long as you have the energy to pay for your ride\.$/);
  });

  it('the encyclopedia pages leave out the token verb and the token words', () => {
    for (const page of ['items/teleportation_script', 'items/teleportation_script_imbued', 'skills/teleportation_5', 'quests/teleportation_rescue_pig']) {
      const html = readFileSync(pub(`encyclopedia/${page}/index.html`), 'utf8');
      assert.doesNotMatch(html, TOKEN, page);
    }
    assert.doesNotMatch(readFileSync(pub('encyclopedia/items/data.json'), 'utf8'), TOKEN);
  });

  it('the catalog builder drops the imbue verb and rewords the description', { skip: !existsSync(GSJS) && 'needs glitch-GameServerJS beside the game' }, async () => {
    const { readGsjsItem } = await import('../tools/catalog/build.mjs');
    for (const id of ['teleportation_script', 'teleportation_script_imbued']) {
      const it = readGsjsItem(id);
      assert.equal(it.verbs.some((v) => v.id === 'imbue'), false, id);
      assert.doesNotMatch(it.desc, TOKEN, id);
    }
  });
});
