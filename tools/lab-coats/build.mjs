#!/usr/bin/env node
/**
 * The Testers' Lab's lab coats (Austin 2026-12-26), drawn here as code: outfits.mjs the four outfits a player wears
 * (clothing-maker drawings, public/assets/lab-coats/*.svg), hanging.mjs the same coats on their pegs and the rail
 * (3x lossless WebP, public/assets/sprites/made/lab-coats/). Ours, own-work-CC0, no picture went in: Glitch's own
 * lab_coat is a plain open white coat. Lists the pictures in tools/provenance/made-sprites.json.
 *
 *   node tools/lab-coats/build.mjs [--check]
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeLosslessWebp } from '../webp-lossless.mjs';
import { LAB_COATS } from '../../public/js/lab-coats.js?v=96930e6d';
import { D } from './outfits.mjs';
import { HANGING, RAILS } from './hanging.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUILT = join(root, 'tools/lab-coats/built.json');
const PROVENANCE = join(root, 'tools/provenance/made-sprites.json');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const check = process.argv.includes('--check');
const problems = [];

const outfits = LAB_COATS.map((c) => ({ file: `public/${c.file}`, text: D[c.key]() }));
const pictures = Object.entries({ ...HANGING, ...RAILS }).map(([key, draw]) => ({ key, file: `public/assets/sprites/made/lab-coats/${key}@3x.webp`, svg: draw() }));

for (const o of outfits) {
  const abs = join(root, o.file);
  if (check) { if (!existsSync(abs) || readFileSync(abs, 'utf8') !== o.text) problems.push(`${o.file}: not what outfits.mjs draws`); continue; }
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, o.text);
}
if (check) {
  const built = JSON.parse(readFileSync(BUILT, 'utf8')).pictures;
  for (const p of pictures) {
    const b = built[p.key];
    if (b?.svgSha256 !== sha(p.svg)) problems.push(`${p.key}: its drawing changed since the last build`);
    else if (!existsSync(join(root, p.file)) || sha(readFileSync(join(root, p.file))) !== b.sha256) problems.push(`${p.file}: not the bytes built.json names`);
  }
  if (problems.length) { console.error([...problems, 'Rerun: node tools/lab-coats/build.mjs'].join('\n')); process.exit(1); }
  console.log(`lab-coats: ${outfits.length} outfits and ${pictures.length} pictures match`);
} else {
  const dir = mkdtempSync(join(tmpdir(), 'lab-coats-'));
  const built = {};
  const made = JSON.parse(readFileSync(PROVENANCE, 'utf8'));
  try {
    for (const p of pictures) {
      const abs = join(root, p.file);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(join(dir, 'a.svg'), p.svg);
      execFileSync('rsvg-convert', ['-z', '3', '-o', join(dir, 'a.png'), join(dir, 'a.svg')]);
      encodeLosslessWebp(join(dir, 'a.png'), abs);
      built[p.key] = { file: p.file, svgSha256: sha(p.svg), sha256: sha(readFileSync(abs)) };
      made.sprites[`lab_coats_${p.key.replace(/-/g, '_')}`] = {
        file: p.file, sha256: built[p.key].sha256, licence: 'own-work-CC0', author: 'Austin Ginder (directed), Claude (drew it as code)',
        tool: 'Claude, drawing it in code (SVG in tools/lab-coats/hanging.mjs, rsvg-convert at 3x, lossless WebP)', made: '2026-12-26', experiment: true,
        uses: [`The Testers' Lab: ${p.key === 'rail' ? 'the rail the lab coats hang from' : 'a lab coat on its peg'} (js/lab-coats.js)`],
        prompt: 'Austin 2026-12-26: "We should add a hanging lab coats visually to the testers lab, which simply opens up the made for you section with these lab coats as options for testers."',
        inputs: [`own:${p.key} drawn as code in tools/lab-coats/hanging.mjs; no picture went into it`],
        source: { tool: 'tools/lab-coats/build.mjs', files: 'every picture hashed with its drawing in tools/lab-coats/built.json' },
      };
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  writeFileSync(BUILT, `${JSON.stringify({ about: 'Written by tools/lab-coats/build.mjs. Do not edit: rerun it.', pictures: built }, null, 2)}\n`);
  writeFileSync(PROVENANCE, `${JSON.stringify(made, null, 2)}\n`);
  console.log(`lab-coats: wrote ${outfits.length} outfits and ${pictures.length} pictures`);
}
