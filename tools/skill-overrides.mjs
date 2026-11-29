#!/usr/bin/env node
/**
 * Skill text the remake rewords where Tiny Speck's words promise a system it does not have, as
 * build-quests.mjs TEXT_OVERRIDES does for quests (Austin 2026-10-31) and achievement-overrides.mjs
 * for badges. The content build (glitch-audit/scripts/extract-gsjs-content.mjs, outside git) writes
 * public/assets/content/skills.json from GSJS inc_data_skills.js; this table applies after it, so
 * run it again after a content rebuild (the --check in tests fails until then).
 *
 *   node tools/skill-overrides.mjs          apply to skills.json
 *   node tools/skill-overrides.mjs --check  exit 1 when skills.json still has a `from`
 *
 * Each row is an exact [from, to] swap on a skill's description or learned text. A row whose `from`
 * and `to` are both missing means the source changed, and the build stops there.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SKILLS_PATH = join(ROOT, 'public', 'assets', 'content', 'skills.json');

export const SKILL_TEXT_OVERRIDES = Object.freeze({
  // #798 (Austin's report G667): Teleportation Tokens were a paid web currency the remake does not
  // have; Teleportation V gives two energy summonses a day (js/teleportation.js summonsPerDay).
  teleportation_5: [
    ['twice a day, or more with teleportation tokens.', 'twice a day.'],
  ],
});

/** Applies the rows to a skills catalog in place; returns how many swaps were made. */
export function applySkillOverrides(catalog) {
  let swaps = 0;
  for (const [id, rows] of Object.entries(SKILL_TEXT_OVERRIDES)) {
    const def = catalog[id];
    if (!def) throw new Error(`skill-overrides: ${id} is not in skills.json`);
    for (const [from, to] of rows) {
      const key = ['description', 'learned'].find((k) => String(def[k] || '').includes(from));
      if (key) {
        def[key] = def[key].split(from).join(to);
        swaps++;
      } else if (!['description', 'learned'].some((k) => String(def[k] || '').includes(to))) {
        throw new Error(`skill-overrides ${id}: neither "${from}" nor "${to}" is in its text any more`);
      }
    }
  }
  return swaps;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const catalog = JSON.parse(readFileSync(SKILLS_PATH, 'utf8'));
  const swaps = applySkillOverrides(catalog);
  if (process.argv.includes('--check')) {
    if (swaps) {
      console.error(`skills.json is stale: ${swaps} override(s) not applied (node tools/skill-overrides.mjs)`);
      process.exit(1);
    }
    console.log('skills.json overrides are applied');
  } else {
    if (swaps) writeFileSync(SKILLS_PATH, JSON.stringify(catalog));
    console.log(`skill-overrides: ${swaps} swap(s)`);
  }
}
