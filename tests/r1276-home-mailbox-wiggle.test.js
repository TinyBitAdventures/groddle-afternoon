/**
 * #1276: your home street's Mailbox wobbles while mail waits, as the street's Mailboxes do. Street
 * Mailboxes loop the 73-frame has_mail clip (js/street-furniture.js mailboxClip, MAILBOX_SHEETS); the
 * home one was a still has_mail_idle Sprite (homes-feature spawnStreetTargets, game.js
 * spawnHomeSceneTargets and its refresh in updateHomeChrome). Glitch set has_mail at home too
 * (GameServerJS items/npc_mailbox.js doIdle 239-243). One helper draws both now (js/mailbox-art.js).
 *
 * It makes no sound while mail waits (Austin 2027-01-01: the wobble is enough; Glitch looped HAS_MAIL there).
 * The Chrome half: tests/r1276-home-mailbox-browser.test.js.
 * Run: node --test tests/r1276-home-mailbox-wiggle.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { homeMailboxClip } from '../public/js/mailbox-art.js?v=690f6578';
import { MAILBOX_SHEETS, createMailboxView, mailboxClip } from '../public/js/street-furniture.js?v=a86fa6fa';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('#1276 the home Mailbox is the street\'s Mailbox', () => {
  it('picks its clip as the street\'s do: the looping 73-frame has_mail while mail waits', () => {
    assert.equal(homeMailboxClip(2), mailboxClip(createMailboxView(), 2));
    assert.equal(homeMailboxClip(2), 'has_mail');
    assert.equal(homeMailboxClip(0), 'idle');
    assert.equal(MAILBOX_SHEETS.has_mail.frames, 73);
  });

  it('both home spawners and the refresh draw it with the shared helper, mirrored (mailboxRight), never the still frame', () => {
    const feature = read('public/js/features/homes-feature.js').match(/function spawnStreetTargets[\s\S]*?engine\.register\(/)[0];
    const game = read('public/game.js');
    const legacy = game.match(/function spawnHomeSceneTargets[\s\S]*?register\(/)[0];
    for (const body of [feature, legacy]) {
      assert.match(body, /createMailboxSprite\(PIXI, \{ facing: -1, clip: homeMailboxClip\(unread\) \}\)/);
      assert.doesNotMatch(body, /has_mail_idle/);
    }
    assert.match(game, /showMailboxClip\(homeMailboxTarget\.sprite, homeMailboxClip\(unread\)\);/);
    assert.doesNotMatch(game, /homeMailboxTarget\.sprite\.texture = /);
    // The open squash keeps its facing.
    assert.match(game, /const sx = Math\.sign\(homeMailboxTarget\.sprite\.scale\.x\) \|\| 1;/);
    // The street's Mailboxes draw through the same helper.
    const street = read('public/js/features/street-furniture-feature.js');
    assert.match(street, /const spr = createMailboxSprite\(engine\.PIXI, \{ facing \}\);/);
    assert.match(street, /showMailboxClip\(entity\.sprite, clip, loader\)/);
  });
});

describe('#1276 the home Mailbox is quiet while mail waits', () => {
  it('nothing loops HAS_MAIL; new mail still chimes once', () => {
    for (const rel of ['public/game.js', 'public/js/mailbox-art.js', 'public/js/features/homes-feature.js', 'public/js/features/street-furniture-feature.js']) {
      assert.doesNotMatch(read(rel), /playSoundLoop\([^)]*MAIL|'HAS_MAIL'/, rel);
    }
    assert.match(read('public/js/features/player-mail-feature.js'), /playSound\?\.\('HAS_MAIL', \{ volume: 0\.5, synth: true \}\)/);
  });
});
