/**
 * #1021 (a player, iPhone): the phone slept, the window waited on Play here, and the only Play here was
 * in the closed chat drawer (the only other sign a 5.2 s toast). She walked on for 20 minutes and her
 * house drew empty. Glitch asked "Reload the game?" after 3.5 minutes of silence (NetController.as
 * disconnectHandler 596-603, TSFrontController.as maybeReload 4557-4578) and covered the game for a
 * login elsewhere (DisconnectedScreenView.as). js/play-here-prompt.js is that screen: one card, one
 * Play here, every key and click held, in both interfaces; it never reconnects by itself, so another
 * window's takeover stands; the save's own card (online-boot mountSaveAlert) goes over it alone.
 * Run: node --test tests/r1021-play-here-prompt.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAY_HERE_PROMPT_COPY, createPlayHerePrompt, playHerePromptFor } from '../public/js/play-here-prompt.js?v=9f330d0d';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attrs = {};
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.listeners = {};
    this.parent = null;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...kids) { for (const k of kids) { k.parent = this; this.children.push(k); } }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  focus() { doc.activeElement = this; }
  blur() { if (doc.activeElement === this) doc.activeElement = doc.body; }
  remove() {}
  click() { for (const fn of this.listeners.click || []) fn({}); }
}
const doc = {
  body: new El('body'),
  documentElement: new El('html'),
  activeElement: null,
  saveAlert: null,
  createElement: (t) => new El(t),
  querySelector(sel) { return sel === '[data-save-alert]:not([hidden])' && this.saveAlert && !this.saveAlert.hidden ? this.saveAlert : null; },
};
doc.activeElement = doc.body;
const winListeners = [];
const win = { addEventListener: (t, fn, cap) => winListeners.push({ t, fn, cap }), removeEventListener() {} };
function key(k, extra = {}) {
  const e = { key: k, target: doc.activeElement, stopped: false, prevented: false, stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...extra };
  for (const l of winListeners) if (l.t === 'keydown') l.fn(e);
  return e;
}

describe('#1021 the words', () => {
  it('asleep: Glitch\'s "Reload the game?"; replaced: "You logged in elsewhere!"; one button, Play here', () => {
    assert.equal(playHerePromptFor('asleep').title, 'Reload the game?');
    assert.match(playHerePromptFor('asleep').text, /It's been a while since I spoke to the game server/);
    assert.equal(playHerePromptFor('replaced').title, 'You logged in elsewhere!');
    assert.equal(playHerePromptFor('asleep').button, 'Play here');
    for (const c of [PLAY_HERE_PROMPT_COPY.asleep, PLAY_HERE_PROMPT_COPY.replaced]) for (const v of Object.values(c)) assert.doesNotMatch(v, /—/);
  });
  it('no screen for a window that is online, retrying by itself, signed out, or playing another character', () => {
    for (const s of ['online', 'connecting', 'offline', 'idle', 'stopped', 'signed-out', 'other-character', 'booted', 'suspended', 'off', undefined]) assert.equal(playHerePromptFor(s), null, String(s));
  });
});

describe('#1021 the screen', () => {
  let pressed = 0;
  const chat = new El('input');
  doc.body.append(chat);
  const p = createPlayHerePrompt({ doc, win, onPlayHere: () => { pressed += 1; } });
  const screen = doc.body.children.find((c) => 'playHerePrompt' in c.attrs || c.attrs['data-play-here-prompt'] === '');
  const card = screen.children[0];
  const button = card.children.find((c) => c.tagName === 'BUTTON');

  it('starts down; keys pass', () => {
    assert.equal(p.open, false);
    assert.equal(screen.hidden, true);
    assert.equal(key('ArrowRight').stopped, false);
  });
  it('asleep: up over the whole game with its card, the keys on its button (off a half-typed chat line)', () => {
    chat.focus();
    assert.equal(p.sync('asleep'), true);
    assert.equal(p.open, true);
    assert.equal(p.cardShown, true);
    assert.equal(screen.dataset.state, 'asleep');
    assert.equal(doc.documentElement.dataset.playHere, 'asleep');
    assert.equal(card.children[0].textContent, 'Reload the game?');
    assert.equal(card.attrs.role, 'alertdialog');
    assert.equal(doc.activeElement, button);
  });
  it('holds every key from the game (walking, Enter on the street, Escape, typing) but the browser\'s own', () => {
    for (const k of ['ArrowRight', 'a', 'Escape', 'm', '/']) assert.equal(key(k, { target: doc.body }).stopped, true, k);
    const enter = key('Enter', { target: doc.body });
    assert.equal(enter.stopped && enter.prevented, true);
    assert.equal(key('Tab').prevented, true);
    assert.equal(doc.activeElement, button);
    assert.equal(key('Enter', { target: button }).prevented, false, 'Enter on the button presses it');
    assert.equal(key('r', { ctrlKey: true }).stopped, false, 'Ctrl+R still reloads');
    assert.equal(key('F5').stopped, false);
  });
  it('never presses itself: another window that took over keeps the character until this button is pressed', () => {
    p.sync('replaced');
    p.sync('replaced');
    assert.equal(pressed, 0);
    assert.equal(card.children[0].textContent, 'You logged in elsewhere!');
    assert.equal(doc.documentElement.dataset.playHere, 'replaced');
  });
  it('the save\'s own card ("Playing in another tab", its own Play here) goes over the screen alone', () => {
    doc.saveAlert = new El('section');
    p.sync('replaced');
    assert.equal(p.open, true);
    assert.equal(p.cardShown, false);
    assert.equal(card.hidden, true);
    assert.equal(key('ArrowLeft', { target: doc.body }).stopped, true, 'the game is still held');
    doc.saveAlert.hidden = true;
    p.sync('replaced');
    assert.equal(p.cardShown, true);
  });
  it('Play here: once', () => {
    button.click();
    button.click();
    assert.equal(pressed, 1);
    assert.equal(button.disabled, true);
  });
  it('online again: down, the keys back to the game', () => {
    p.sync('online');
    assert.equal(p.open, false);
    assert.equal('playHere' in doc.documentElement.dataset, false);
    assert.equal(key('ArrowRight').stopped, false);
  });
});

describe('#1021 wiring', () => {
  const rt = read('public/js/features/realtime-feature.js');
  const game = read('public/game.js');
  it('realtime-feature mounts the screen and syncs it with every state (publish) and each tick', () => {
    assert.match(rt, /createPlayHerePrompt\(\{ doc: document, win: window, onPlayHere: playHere \}\)/);
    assert.match(rt, /function publish\(\) \{[\s\S]*?syncPrompt\(\);[\s\S]*?\n  \}/);
    assert.match(rt, /tick\(t\) \{\n[^\n]*\n\s+if \(prompt\.open\) syncPrompt\(\);/);
    assert.match(rt, /playHereHolds\(\) \{\n\s+return session\?\.prompt\.open \? true : null;/);
  });
  it('the drawer\'s Play here and the screen\'s do the same: stop, reload', () => {
    assert.match(rt, /const playHere = \(\) => \{\n\s+client\.stop\(\);\n\s+location\.reload\(\);\n\s+\};\n\s+hereBtn\.addEventListener\('click', playHere\);/);
  });
  it('game.js: the screen holds the avatar (avatarHeldByScene)', () => {
    const body = game.match(/function avatarHeldByScene\(\) \{([\s\S]*?)\n\}/)[1];
    assert.match(body, /features\.query\('playHereHolds', engine\) === true/);
  });
  it('both interfaces draw it: Modern in style.css, Classic in classic.css; over everything but the save card', () => {
    const css = read('public/style.css');
    assert.match(css, /--z-play-here: calc\(var\(--z-save-lag\) \+ 1\)/);
    assert.match(css, /\.play-here-prompt \{[^}]*position: fixed; inset: 0; z-index: var\(--z-play-here\)/);
    assert.match(css, /:root\[data-play-here\] \.save-alert \{ z-index: calc\(var\(--z-play-here\) \+ 1\); \}/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] \.play-here-card \{/);
  });
});
