/**
 * Street Upgrade! (systems audit 2026-11-29, C-client-ui.md "Street upgrades", register G654): when a
 * project finished and the street upgraded, everyone on the street was moved with change_type 'upgrade'
 * (GSJS locations/inc_upgrades.js upgrades_apply_template 133, upgrades_move_players 729-739;
 * players/player.js reloadGeometry 2315-2340) and the client showed StreetUpgradeView as the street
 * reloaded (NetController.as 1517-1519, 1684-1686): the upgrade badge, "Street Upgrade!", "This street,
 * <name>, was just upgraded ..." and "Fantastic!". The remake reloaded the street with no screen.
 * Run: node --test tests/street-upgrade-screen.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STREET_UPGRADE_BADGE, streetUpgradePayload, streetUpgradeText, upgradeChangedHere } from '../public/js/street-upgrade-screen.js?v=d7cf39a2';
import { AWARD_BUTTON_IN, awardButtonLabel, awardScreenKind } from '../public/js/screen-fx.js?v=f94ef097';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const CLIENT = join(root, '..', 'glitch-client', 'com/tinyspeck/engine/view/gameoverlay/StreetUpgradeView.as');

describe('Street Upgrade! (StreetUpgradeView.as)', () => {
  it("says the client's words with the street's name, under its badge, and closes on Fantastic!", () => {
    const p = streetUpgradePayload('Sylvan Grove');
    assert.equal(p.title, 'Street Upgrade!');
    assert.equal(awardScreenKind(p), 'streetUpgrade');
    assert.equal(awardButtonLabel(p), 'Fantastic!');
    assert.deepEqual({ ...AWARD_BUTTON_IN.streetUpgrade }, { delay: 1.3, time: 0.4, rise: 40 }, 'the button bounces in at 1.3 s (animate 150-157)');
    assert.equal(p.iconUrl, STREET_UPGRADE_BADGE);
    assert.ok(existsSync(join(root, 'public', STREET_UPGRADE_BADGE)), 'upgrade_badge ships');
    assert.equal(p.sound, null, 'the view plays no sound of its own');
    assert.equal(
      streetUpgradeText('Sylvan Grove'),
      'This street, Sylvan Grove, was just upgraded thanks to lovely people like you who contributed to a project here.\n\n' +
        'Give us a second to reload the street and then stroll about and peruse the improvements!',
    );
    assert.doesNotMatch(p.body, /—|Glitch/);
  });

  it('matches the source text', { skip: !existsSync(CLIENT) && 'glitch-client is not beside the game' }, () => {
    const as = readFileSync(CLIENT, 'utf8');
    assert.match(as, /<p class="street_upgrade_title">Street Upgrade!<\/p>/);
    assert.match(as, /label: 'Fantastic!'/);
    const plain = as.replace(/<[^>]+>/g, '').replace(/'\s*\+\s*'/g, '').replace(/'\+model\.worldModel\.location\.label\+'/, 'NAME');
    assert.ok(plain.includes(streetUpgradeText('NAME').replace('\n\n', '')), 'the body, word for word');
  });

  it('shows for an upgrade that finished while you stood there, not for a street learned late', () => {
    assert.equal(upgradeChangedHere('', 'more_animals'), true, 'standing on the street, someone finishes its upgrade');
    assert.equal(upgradeChangedHere('a', 'b'), true);
    assert.equal(upgradeChangedHere(null, 'more_animals'), false, 'online, the world came after the street was built');
    assert.equal(upgradeChangedHere('a', 'a'), false);
    assert.equal(upgradeChangedHere('a', null), false);
  });

  it('the street projects reload queues it, for the finisher on the street and for everyone else there', () => {
    const f = read('public/js/features/street-jobs-feature.js');
    assert.match(f, /import \{ streetUpgradePayload, upgradeChangedHere \} from '\.\.\/street-upgrade-screen\.js/);
    assert.match(f, /upgraded: job\.street === engine\.streetTsid/, 'a contributor elsewhere gets only the completion');
    assert.match(f, /quiet: true, upgraded: upgradeChangedHere\(was, now\)/, 'others on the street see it too');
    assert.match(f, /if \(r\.upgraded\) \{\s*engine\.award\?\.\(streetUpgradePayload\(streetLabel\(r\.tsid\)\)\)/);
    const css = read('public/style.css');
    assert.match(css, /\.award-screen\[data-kind="street_upgrade"\] \{\s*background: color-mix\(in srgb, var\(--c-sand-61\) 90%, transparent\);/);
    assert.match(css, /--c-sand-61: #aaa78e;/, 'street_upgrade_bg 0xaaa78e');
    assert.match(read('public/game.js'), /if \(payload\.sound !== null\) playSound\(/);
  });
});
