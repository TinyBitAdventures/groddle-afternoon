/**
 * #973: on the gut streets the way out (Yellow Yawning to Hazy Gate 3 and its siblings) works, but
 * its post stands behind the front wall with the avatar, and Glitch drew no post there at all
 * (location XML invisible 1). Where such a post works a hint chip names it. The streets come from
 * data (tools/hidden-exits/build.mjs), not a hand list.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { HIDDEN_EXITS, isHiddenExit } from '../public/js/hidden-exits.js?v=f05da19a';
import { hiddenExitHint } from '../public/js/hidden-exit-hint.js?v=753143dd';

const ROOT = join(import.meta.dirname, '..');
const XML = join(ROOT, '..', 'streets', 'mnt', 'stos', 'location_data');
const GUTS = {
  GA9UIKNQ7LD3SN0: 'Yellow Yawning',
  GA931BPTNLD3E35: 'Glutton Greens',
  GA9TCL1H7LD37DC: 'Bilicious Blues',
  GA9U27HN7LD3FVE: 'Greyving Grays',
  GA9TKSRJ7LD3SGK: 'Duodenal Browns',
  GA9UCEFP7LD3523: 'Organish Chute',
};

describe('#973 hidden exits', () => {
  it('the gut streets have the posts Enter reaches listed (#997: not those under a floor)', () => {
    const reached = {
      GA9UIKNQ7LD3SN0: ['signpost_1', 'signpost_2'],
      GA931BPTNLD3E35: ['signpost_1'],
      GA9TCL1H7LD37DC: [],
      GA9U27HN7LD3FVE: ['signpost_1'],
      GA9TKSRJ7LD3SGK: ['signpost_1'],
      GA9UCEFP7LD3523: [],
    };
    for (const [tsid, label] of Object.entries(GUTS)) {
      assert.deepEqual([...(HIDDEN_EXITS[tsid] || [])].sort(), reached[tsid], label);
    }
    assert.equal(isHiddenExit('GIF16GDJ89724E3', 'signpost_1'), false, 'a street with its posts in sight');
    assert.equal(HIDDEN_EXITS.GLI2VDR4JRD1AEG, undefined, 'The Great Hole to Ix: its Groddle Ladder post is buried, a hole to drop into');
  });

  it('Shim Shiri gets no chip: its tube posts keep the light-beam puzzle hidden (Austin 2026-12-04)', () => {
    assert.equal(HIDDEN_EXITS.GA9BT2I0ILD340S, undefined);
    for (const id of ['signpost_2', 'signpost_3', 'signpost_4', 'signpost_5', 'signpost_6']) {
      assert.equal(hiddenExitHint('GA9BT2I0ILD340S', id, ['Yellow Yawning']), null, id);
    }
  });

  it('the chip names the way out', () => {
    assert.deepEqual(hiddenExitHint('GA9UIKNQ7LD3SN0', 'signpost_1', ['Hazy Gate 3']), { key: 'Enter', label: 'to Hazy Gate 3' });
    assert.equal(hiddenExitHint('GA9UIKNQ7LD3SN0', 'signpost_1', []), null);
    assert.equal(hiddenExitHint('GIF16GDJ89724E3', 'signpost_1', ['Somewhere']), null);
  });

  it('game.js shows it where the post works, on a computer too', () => {
    const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(src, /import \{ hiddenExitHint \} from '\.\/js\/hidden-exit-hint\.js/);
    assert.match(src, /else if \(nearSign && \(exitHint = hiddenExitHint\(currentStreet\?\.tsid, nearSign\.signpost\?\.id/);
  });

  it('the list is current with the location XML', { skip: !existsSync(XML) && 'needs ../streets (glitch-locations)' }, () => {
    execFileSync(process.execPath, [join(ROOT, 'tools/hidden-exits/build.mjs'), '--check'], { stdio: 'pipe' });
  });
});
