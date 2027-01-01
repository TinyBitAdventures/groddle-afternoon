/**
 * #1276: your home street's Mailbox wobbles while mail waits, as the street's Mailboxes do. Street
 * Mailboxes loop the 73-frame has_mail clip (js/street-furniture.js mailboxClip, MAILBOX_SHEETS); the
 * home one was a still has_mail_idle Sprite (homes-feature spawnStreetTargets, game.js
 * spawnHomeSceneTargets and its refresh in updateHomeChrome). Glitch set has_mail at home too
 * (GameServerJS items/npc_mailbox.js doIdle 239-243). One helper draws both now (js/mailbox-art.js).
 *
 * Its sound (Austin 2026-12-13, as Glitch: setPCState 331-343, announce_sound('HAS_MAIL', 999)): HAS_MAIL
 * repeats while mail waits at your own home street's Mailbox and stops when it is read, the Mailbox is
 * open, sound is off, or you leave. The Chrome half: tests/r1276-home-mailbox-browser.test.js.
 * Run: node --test tests/r1276-home-mailbox-wiggle.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOME_MAIL_SOUND, MAILBOX_FPS, homeMailboxClip, homeMailSoundWanted } from '../public/js/mailbox-art.js?v=e56d0417';
import { MAILBOX_SHEETS, createMailboxView, mailboxClip } from '../public/js/street-furniture.js?v=5276c1a4';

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

describe('#1276 HAS_MAIL repeats while mail waits at your home Mailbox', () => {
  it('once a wobble, as the sound everyone hears for new mail', () => {
    assert.equal(HOME_MAIL_SOUND.key, 'HAS_MAIL');
    assert.equal(HOME_MAIL_SOUND.intervalMs, Math.round((73 / MAILBOX_FPS) * 1000));
    assert.equal(HOME_MAIL_SOUND.volume, 0.5);
    // The composer's recording: whole repeats, looped inside the file, and no chime while it loads.
    assert.ok(HOME_MAIL_SOUND.waitForFile && Math.abs(HOME_MAIL_SOUND.loopFrom - 95069 / 44100) < 1e-4);
    assert.equal(HOME_MAIL_SOUND.loopTo, 3 * HOME_MAIL_SOUND.loopFrom);
  });

  it('only on your own home street, with mail waiting, the Mailbox shut and sound on', () => {
    const on = { mailbox: true, ownHomeStreet: true, unread: 1, open: false, muted: false };
    assert.equal(homeMailSoundWanted(on), true);
    assert.equal(homeMailSoundWanted({ ...on, unread: 0 }), false, 'read');
    assert.equal(homeMailSoundWanted({ ...on, open: true }), false, 'open');
    assert.equal(homeMailSoundWanted({ ...on, muted: true }), false, 'muted');
    assert.equal(homeMailSoundWanted({ ...on, ownHomeStreet: false }), false, 'left the street, or a visit');
    assert.equal(homeMailSoundWanted({ ...on, mailbox: false }), false, 'no Mailbox drawn');
    assert.equal(homeMailSoundWanted(), false);
  });

  it('game.js starts and stops it through the sound board, from mail changes and the frame', () => {
    const game = read('public/game.js');
    assert.match(game, /ownHomeStreet: homeState\.owned === true && currentStreetTsid === HOME_STREET_TSID,/);
    assert.match(game, /if \(want && !homeMailSound\) homeMailSound = playSoundLoop\(HOME_MAIL_SOUND\.key, HOME_MAIL_SOUND\);/);
    assert.match(game, /\n {2}tickHomeMailSound\(\);\n {2}\/\/ GrowlQueue\.as/);
    assert.match(game.match(/function updateHomeChrome\(\) \{[\s\S]*?\n\}/)[0], /syncHomeMailSound\(unread\);/);
  });
});
