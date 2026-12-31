/**
 * I1343 (Austin 2026-12-30: "Pictures of your own in board topics, from level 5 and a few days old like votes
 * are. In chat, a button that picks one of your Snaps."). The boards: groddle-afternoon-site
 * src/BoardPictures.php on a throwaway database, each picture through a report's own checks
 * (ReportPicture::acceptUpload). The Snap button: public/js/chat-snap-pick.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SITE_DIR } from '../tools/repos.mjs';
import { SNAP_PICK_TEXT, snapLineLink, snapsToPick, withSnap } from '../public/js/chat-snap-pick.js?v=fb406842';
import { readSnapLink } from '../public/js/snap-links.js?v=c4348ddc';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('your own pictures on the boards (the site)', { skip: dbSkip }, () => {
  const out = dbSkip ? {} : runFixture('chat-kit/board-pictures.php', [engineDir, SITE_DIR]);
  it('are for a character at level 5 and an account 3 days old, 4 a post and 20 a day', () => {
    assert.equal(out.error, undefined);
    const no = 'groddle_board_picture_level';
    assert.deepEqual(out.why, [
      [no, 'You can add pictures once you reach level 5.'],
      [no, 'You can add pictures once your account is 3 days old.'],
      [no, 'You can add pictures once you reach level 5.'],
    ]);
    assert.equal(out['too many'], 'groddle_board_picture_slow');
  });
  it('a file that is not a picture, a tiny one or a fifth one is refused, and nothing of the post is kept', () => {
    assert.deepEqual(out.bad, ['groddle_report_picture_type', 'groddle_board_picture', 'groddle_report_picture_size', 'groddle_board_picture_count', 'groddle_board_picture_count']);
    assert.deepEqual(out['nothing kept'], [0, 0]);
  });
  it('each is drawn again as a JPEG of at most 1280 a side and 300 KB, with nothing the file said about itself', () => {
    assert.deepEqual(out.made, [[1280, 640], [300, 200]]);
    assert.deepEqual(out.kept, [200, 'image/jpeg', true, false, true]);
  });
  it('a reply may be only a picture', () => {
    assert.deepEqual(out['a reply of only a picture'], [201, true, true]);
    assert.equal(out['nothing at all'], 'groddle_community_body');
  });
  it('a report says there are pictures, the console shows them, and removing the post takes them from everybody but the team', () => {
    assert.equal(out['the report'], true);
    assert.equal(out['the console'], 2);
    assert.deepEqual(out.removed, [404, 404, 200]);
  });
  it('go when the writer deletes the post, and on a group\'s board only the group sees them', () => {
    assert.deepEqual(out.deleted, [3, 2]);
    assert.deepEqual(out['a group board'], [200, 404, 404, 404]);
  });
});

describe('the Snap button in chat', () => {
  const row = (id, more = {}) => ({ id, small: `/players/7/snaps/${id}/small`, caption: '', public: true, page: `/players/pipkin/snaps/${id}/`, hidden: false, ...more });
  it('shows your album without what the team hid, and says which ones are private', () => {
    const list = snapsToPick([row(1, { caption: ' Snow ' }), row(2, { public: false, page: null }), row(3, { hidden: true }), row(4, { small: 'javascript:1' }), null]);
    assert.deepEqual(list.map((s) => [s.id, s.ready, SNAP_PICK_TEXT.label(s)]), [[1, true, 'Snap: Snow'], [2, false, 'Snap, private']]);
    assert.deepEqual(snapsToPick(null), []);
  });
  it('puts in the link of a Snap\'s page and nothing else', () => {
    assert.equal(snapLineLink('/players/pipkin/snaps/9/', 'https://groddle.test/play/'), 'https://groddle.test/players/pipkin/snaps/9/');
    for (const bad of [null, '', 'https://elsewhere.test/players/pipkin/snaps/9/', '//elsewhere.test/', '/players/pipkin/', 'javascript:alert(1)']) assert.equal(snapLineLink(bad, 'https://groddle.test/'), '');
  });
  it('the link goes after your words, and only when it fits', () => {
    assert.equal(withSnap('Look! ', 'https://x.test/a'), 'Look! https://x.test/a');
    assert.equal(withSnap('', 'https://x.test/a'), 'https://x.test/a');
    assert.equal(withSnap('a'.repeat(990), 'https://x.test/a'), null);
  });
  it('that link is the one every chat draws as a card', () => {
    assert.ok(readSnapLink(snapLineLink('/players/pipkin/snaps/9/', 'https://groddle.test/'), { hosts: ['groddle.test'] }));
  });
});
