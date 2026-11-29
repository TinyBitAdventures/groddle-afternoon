#!/usr/bin/env node
/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md): the readme for agents goes from its
 * one source, docs/maps/agents.md, into the game build as public/assets/content/maps-agents.md, a
 * byte copy. The site serves that file (groddle-afternoon-site src/MapsAgentsPage.php, FILE) as
 * /maps/agents.md (text/markdown, what an agent fetches) and draws /maps/agents/ from the same text,
 * so the page, the .md and the repo's copy never drift. tests/maps-agents-readme.test.js runs
 * --check.
 *
 *   node tools/maps/build-agents-readme.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME_DIR } from '../repos.mjs';

export const SOURCE = 'docs/maps/agents.md';
/** Where the site reads it from, under the static root (MapsAgentsPage::FILE). */
export const BUILT = 'public/assets/content/maps-agents.md';

/** PURE: what the built file should hold (the source, byte for byte). */
export function builtText(source) {
  return source;
}

export function main(argv = process.argv.slice(2), root = GAME_DIR) {
  const src = readFileSync(join(root, SOURCE), 'utf8');
  const want = builtText(src);
  const file = join(root, BUILT);
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (argv.includes('--check')) {
    if (have === want) return 0;
    process.stderr.write(`${BUILT} is stale: run node tools/maps/build-agents-readme.mjs\n`);
    return 1;
  }
  if (have !== want) writeFileSync(file, want);
  process.stdout.write(`${BUILT} ${have === want ? 'unchanged' : 'written'} (${Buffer.byteLength(want)} bytes)\n`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) process.exit(main());
