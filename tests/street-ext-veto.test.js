/**
 * STREET EXTENSIONS VETO LIST (lane ext9): streets the edge sweep passed (or could pass) that read wrong
 * by eye, in tools/street-ext/vetoed.json with a reason each. build.mjs never ships one, so a later
 * gate run (gate.mjs --merge of a passing sweep) cannot bring a vetoed street back.
 * Run: node --test tests/street-ext-veto.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extensionFile, fileHash, readVetoed, shipsExtension } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const EXT_DIR = join(root, 'public/assets/street-ext');
const vetoes = json('tools/street-ext/vetoed.json').streets;
const manifest = new Set(json('public/assets/decos/manifest.json'));

describe('the veto list (tools/street-ext/vetoed.json)', () => {
  it('names real streets, each with its reason', () => {
    const streets = json('public/assets/streets/index.json').streets;
    assert.ok(Object.keys(vetoes).length >= 9, 'lane ext8\'s nine eye vetoes');
    for (const [tsid, why] of Object.entries(vetoes)) {
      assert.ok(tsid in streets, `${tsid}: not a street`);
      assert.ok(typeof why === 'string' && why.length > 20, `${tsid}: give the reason`);
    }
    assert.deepEqual(readVetoed(), new Set(Object.keys(vetoes)));
  });

  it('ships none of them: no file, no index line', () => {
    const listed = json('public/assets/street-ext/index.json').streets;
    for (const tsid of Object.keys(vetoes)) {
      assert.ok(!(tsid in listed), `${tsid} (${vetoes[tsid].split(' (')[0]}) is vetoed but listed`);
      assert.ok(!existsSync(join(EXT_DIR, `${tsid}.json`)), `${tsid}: vetoed but its file ships`);
    }
  });

  it('holds a vetoed street back even when the gate passed its exact bytes', () => {
    const tsid = 'GLI32IDPUTD1F2R'; // Ritzrock Rise: a grass patch hangs on the dirt wall
    const text = extensionFile(tsid, manifest);
    const gate = { streets: { [tsid]: { pass: true, file: fileHash(text) } } };
    assert.equal(shipsExtension(gate, tsid, text), true, 'the gate alone would ship it');
    assert.equal(shipsExtension(gate, tsid, text, readVetoed()), false);
  });
});
