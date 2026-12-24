#!/usr/bin/env node
/**
 * Keeps the edge sweep's rulings when a street's file changed in something nobody sees past its end (its
 * walls, say). gate.json names each swept file by its bytes, and those carry a hash of the street file, so any
 * change to a street un-ships its extension until it is swept again. This moves a ruling over only when the
 * extension built now is byte for byte the swept one but for that hash; every other street still needs a sweep.
 *
 *   node tools/street-ext/rekey.mjs --from=<git revision of the streets that were swept> [--check]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { availableDecos, extensionFile, fileHash, readCover, readCut, readMend, readOpen, readRepair, readSeam } from './build.mjs';

const root = join(import.meta.dirname, '../..');
const GATE_PATH = join(root, 'tools/street-ext/gate.json');
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const from = arg('from');
if (!from) throw new Error('--from=<git revision> is needed');

const changed = execFileSync('git', ['diff', '--name-only', '--relative', from, '--', 'public/assets/streets'], { cwd: root, encoding: 'utf8' })
  .split('\n').map((f) => f.match(/^public\/assets\/streets\/([^/]+)\.json$/)?.[1]).filter((t) => t && t !== 'index');
const gate = JSON.parse(readFileSync(GATE_PATH, 'utf8'));
const lists = [availableDecos(), readRepair(), readCut(), readMend(), readSeam(), readCover(), readOpen()];
const moved = [];
const sweep = [];
for (const tsid of changed) {
  const g = gate.streets[tsid];
  const path = join(root, `public/assets/streets/${tsid}.json`);
  if (!g?.file || !existsSync(path)) continue;
  const now = extensionFile(tsid, ...lists);
  if (g.file === fileHash(now)) continue;
  const old = execFileSync('git', ['show', `${from}:./public/assets/streets/${tsid}.json`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const hashNow = JSON.parse(now).street;
  const swept = now.replace(`"street":"${hashNow}"`, `"street":"${fileHash(old)}"`);
  if (fileHash(swept) !== g.file) { sweep.push(tsid); continue; }
  g.file = fileHash(now);
  moved.push(tsid);
}
if (!process.argv.includes('--check') && moved.length) writeFileSync(GATE_PATH, `${JSON.stringify(gate)}\n`);
console.log(`street-ext rekey: ${changed.length} streets changed, ${moved.length} rulings kept (nothing drawn changed)${sweep.length ? `; sweep again: ${sweep.join(', ')}` : ''}`);
