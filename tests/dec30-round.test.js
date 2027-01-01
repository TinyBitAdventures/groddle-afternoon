/**
 * Small fixes of Dec 30 (Austin's round of UI tickets): what a player sees, held at its source.
 * #2117 the full-screen Snap has a way back on a phone; #2121 the hall sign's crest and emblem stand apart;
 * #2136 tablets have the Hi button; #2141 a sent parcel says whether it was collected; #2142 a click in the mail's
 * item field takes the whole word; the radio keeps a pressed song. (#2124: r807; #2127: low-energy-i892; repairs: 1955.)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { phoneHiFanLayout } from '../public/js/ui/phone-hi.js?v=8564dce2';
import { sentRow } from '../public/js/player-mail.js?v=98f9fcf9';
import { CHAT_SNAP_TEXT } from '../public/js/ui/chat-snap-viewer.js?v=9fd7df49';
import { TESTER_LAB_OLD_GRODDLE_VAULT } from '../public/js/tester-lab.js?v=c52fcb43';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

describe('Dec 30 round', () => {
  it('#2117: both Snap windows keep clear of the clock and have a button by the thumb', () => {
    const css = read('js/features/snaps-feature.js');
    assert.match(css, /\.snap-viewer-x \{ top: calc\(var\(--sp-4\) \+ var\(--safe-t, 0px\)\)/);
    assert.match(css, /:root:is\(\.touch-phone, \.touch-tablet\) \.snap-viewer-back \{ display: inline-flex; \}/);
    assert.match(css, /'data-snap-back': ''/);
    assert.match(read('js/ui/chat-snap-viewer.js'), /back\.addEventListener\('click', \(\) => close\(\)\);/);
    assert.equal(CHAT_SNAP_TEXT.back, 'Back to the game');
  });

  it('#2121: the emblem stands on the far post, the crest on the beam between', () => {
    const src = read('js/features/group-hall-shrine-feature.js');
    assert.match(src, /pic\.x = -\(Number\(board\?\.x\) \|\| -LOT_NAME_SIGN\.w \/ 2\) - EMBLEM_POST_IN - \(46 \* k\) \/ 2;/);
  });

  it('#2136: a tablet mounts the Hi button, and its fan opens round it with no phone regions to read', () => {
    assert.match(read('game.js'), /if \(touchControls && !TOUCH_PHONE\) \{\s+installTouchHi\(\);/);
    const at = { cx: 750, cy: 952, width: 800, height: 1146, upright: true };
    const lay = phoneHiFanLayout({ ...at, bottom: null });
    for (const p of lay.items) assert.ok(Math.hypot(p.x - at.cx, p.y - at.cy) < 220 && p.y > 700, `${p.id} ${p.x},${p.y}`);
  });

  it('#2141: a sent parcel says collected only once it is', () => {
    const row = (over) => sentRow({ id: '0123456789abcdef', to: { id: 9, name: 'Zebra' }, text: 'hi', sent: 1000, ...over });
    assert.equal(row({ item: { classTsid: 'apple', count: 1 }, collected: false }).collectedBy, false);
    assert.equal(row({ item: { classTsid: 'apple', count: 1 }, collected: true }).collectedBy, true);
    assert.ok(!('collectedBy' in row({})), 'a letter with nothing in it says nothing');
    assert.match(read('game.js'), /message\.outgoing \? sentParcelWord\(message\) :/);
  });

  it('#2139: Market St says why its upstairs floors hang in the air', () => {
    const row = TESTER_LAB_OLD_GRODDLE_VAULT.find((s) => s.name === 'Market St');
    assert.match(row.desc, /was lost/);
  });

  it('a home\'s or a street\'s radio plays and keeps the song you press; the party\'s keeps its button', () => {
    const src = read('js/features/vine-radio-feature.js');
    assert.match(src, /if \(sheetMode !== 'party'\) applyPick\(engine, pick\);/);
    assert.match(src, /playBtn\.hidden = playsIt \|\|/);
  });
});
