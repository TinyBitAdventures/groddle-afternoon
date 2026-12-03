/**
 * #853: X then H takes you home. The Imagination hub's Home tile (Modern) and Go home cloud
 * (Classic) teleport you home with Teleport home's own rules (game.js teleportHome), as Glitch's
 * Go home cloud did (ImgMenuView.as onHomeClick sent /home). The Home window stays a key away:
 * X then Shift+H, the Home button, and H at home.
 * Run: node --test tests/hub-home-direct.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hubHomeAction, hubHomeWindowKey } from '../public/js/ui/imagination-hub.js?v=85d41288';
import { hotkeySections } from '../public/js/client-hotkeys.js?v=3d7398ab';
import { classicHomePick } from '../public/js/classic/classic-hub.js?v=0ca3439c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
const CLIENT = join(root, '..', 'glitch-client', 'com', 'tinyspeck', 'engine', 'view', 'gameoverlay', 'ImgMenuView.as');

describe('#853 X then H goes home (Modern hub)', () => {
  it('out in the world with a home street, H teleports; with none, or at home, it opens the Home window', () => {
    assert.equal(hubHomeAction({ owned: true, atHome: false }), 'teleport');
    assert.equal(hubHomeAction({ owned: false, atHome: false }), 'window', 'no home street yet: the ticket machine');
    assert.equal(hubHomeAction({ owned: true, atHome: true }), 'window', 'at home: mailbox, house, apartment');
  });

  it('Shift+H in the hub opens the Home window; plain H and other keys do not', () => {
    assert.equal(hubHomeWindowKey({ key: 'H', shiftKey: true }), true);
    assert.equal(hubHomeWindowKey({ key: 'h', shiftKey: true }), true, 'caps lock');
    assert.equal(hubHomeWindowKey({ key: 'h' }), false);
    assert.equal(hubHomeWindowKey({ key: 'H', shiftKey: true, ctrlKey: true }), false);
    assert.equal(hubHomeWindowKey({ key: 'T', shiftKey: true }), false);
  });

  it('game.js: the Home tile runs teleportHome (the Teleport home button\'s own function), Shift+H the Home button', () => {
    const game = read('game.js');
    const at = game.indexOf('imaginationHub = mountImaginationHub(document, {');
    assert.ok(at > 0);
    const block = game.slice(at, game.indexOf('onOpenChange:', at));
    // Austin 2026-12-02: with a house and an apartment (homePlaceCount 2) the window instead (home-places-picker-1202).
    assert.match(block, /home: \(\) => \(hubHomeAction\(\{ owned: homeState\.owned === true, atHome: homeIsInstanced\(\), places: homePlaceCount\(\) \}\) === 'teleport' \? teleportHome\(\) : document\.getElementById\('home-btn'\)\?\.click\(\)\),/);
    assert.match(block, /homeWindow: \(\) => document\.getElementById\('home-btn'\)\?\.click\(\),/);
    // The Home window's Teleport home button runs the same function, so the rules and messages match.
    assert.match(game, /if \(action === 'teleport'\) await teleportHome\(\);/);
  });

  it('the hub hands Shift+H to the Home window and the hotkey sheet says so', () => {
    const hub = read('js/ui/imagination-hub.js');
    assert.match(hub, /if \(hubHomeWindowKey\(e\)\) \{/);
    assert.match(hub, /if \(!e\.repeat\) pick\('homeWindow'\);/);
    const menus = hotkeySections({ hub: true })[0].rows.find((r) => r[0] === 'Imagination Menu');
    assert.match(menus[2], /Shift\+H opens the Home window/);
  });
});

describe('#853 X then H goes home (Classic hub)', () => {
  it('out in the world the Go home cloud teleports; at home it leads back to the world; Shift+H opens the Home window', () => {
    assert.equal(classicHomePick({ owned: true, atHome: false, wayOut: false }), 'teleport');
    assert.equal(classicHomePick({ owned: false, atHome: false, wayOut: false }), 'window');
    assert.equal(classicHomePick({ owned: true, atHome: true, wayOut: true }), 'way-out', 'ImgMenuHome at home: Back to world');
    assert.equal(classicHomePick({ owned: true, atHome: false, wayOut: false, shift: true }), 'window');
    assert.equal(classicHomePick({ owned: true, atHome: true, wayOut: true, shift: true }), 'window');
  });

  it('the cloud runs engine.homeTravel(\'teleport\') (teleportHome) and Shift+H the Home button', () => {
    const src = read('js/classic/classic-hub.js');
    assert.match(src, /else if \(how === 'teleport'\) engine\?\.homeTravel\?\.\('teleport'\);/);
    assert.match(src, /else if \(id === 'homeWindow' \|\| how === 'window'\) click\('home-btn'\);/);
    assert.match(read('game.js'), /if \(action === 'teleport' \|\| action === 'teleport-inside'\) return teleportHome\(/);
  });
});

describe('#853 Glitch\'s Go home cloud', () => {
  it('sent /home straight away (ImgMenuView.as onHomeClick), no window between', { skip: !existsSync(CLIENT) && 'needs glitch-client beside the game' }, () => {
    const src = readFileSync(CLIENT, 'utf8');
    assert.match(src, /new NetOutgoingLocalChatVO\(home\.is_home \? '\/leave' : '\/home'\)/);
  });
});
