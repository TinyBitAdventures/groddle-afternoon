/**
 * Snap Frame review (online3): with its Snap made private the frame shows its empty matte, but the
 * owner's frame menu still said "Showing one of your Snaps". The owner's subtitle now follows what
 * the frame really shows (the picture holder homes-feature addFramedSnap paints from the site's answer).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as frame from '../public/js/snap-frame.js?v=3afa9ae2';

const T = frame.SNAP_FRAME_TEXT;
const row = { id: 5, classTsid: frame.SNAP_FRAME_CLASS, snap: 9 };
const sub = (r, holder) => {
  assert.equal(typeof frame.ownFrameSubtitle, 'function', 'snap-frame.js gives the owner subtitle from the frame\'s state');
  return frame.ownFrameSubtitle(r, holder);
};

describe('your Snap Frame\'s subtitle says what it shows', () => {
  it('its Snap made private (or deleted): the site gave no picture, so it is empty', () => {
    const said = sub(row, { snapPainted: true, snapShown: null, snapHidden: false });
    assert.notEqual(said, T.subtitleFramed);
    assert.equal(said, 'Empty: its Snap is private or deleted');
  });
  it('a picture on show', () => {
    assert.equal(sub(row, { snapPainted: true, snapShown: { id: 9, picture: '/players/5/snaps/9/small' } }), 'Showing one of your Snaps');
  });
  it('no Snap chosen, or no answer yet: empty', () => {
    assert.equal(sub({ ...row, snap: undefined }, null), 'Empty');
    assert.equal(sub(row, { snapAskId: 9 }), 'Empty');
  });
  it('hidden by moderators keeps its own words', () => {
    assert.equal(sub(row, { snapPainted: true, snapHidden: true }), T.subtitleHidden);
  });
  it('the frame\'s menu uses it', () => {
    const src = readFileSync(new URL('../public/js/features/snap-frame-feature.js', import.meta.url), 'utf8');
    assert.match(src, /return ownFrameSubtitle\(row, box\?\.snapPicture\);/);
  });
});
