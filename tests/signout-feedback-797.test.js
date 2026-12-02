/**
 * #797: Menu > Sign out gave no feedback. The busy label went on #signout-btn, but the Menu closes on
 * any row tap (game.js installMoreMenu), so nobody saw it; the game then sat still for 1-3 s while it
 * saved (no timeout), ended the session and reloaded /play/online/. Switch character waited the same
 * way. Both now bring the start-game loading card (#boot-loader) back up before the first save, give
 * the save and the sign-out a time limit, and always go on to the next page.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LEAVE_SAVE_TIMEOUT_MS,
  LEAVE_SIGNOUT_TIMEOUT_MS,
  SIGNOUT_COPY,
  SWITCH_COPY,
  settleWithin,
  showLeavingCard,
} from '../public/js/features/account-backup-feature.js?v=ef6bc8f4';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
const feat = read('js/features/account-backup-feature.js');
const fnBody = (name) => {
  const start = feat.indexOf(`async function ${name}(`);
  return feat.slice(start, feat.indexOf('\n}\n', start));
};

/** A small stand-in for the loading card's markup in play/index.html. */
function fakeDoc() {
  const classes = (list) => ({
    set: new Set(list),
    add(...c) { c.forEach((x) => this.set.add(x)); },
    remove(...c) { c.forEach((x) => this.set.delete(x)); },
    contains(c) { return this.set.has(c); },
  });
  let news = { removed: false, remove() { this.removed = true; } };
  const card = { classList: classes(['boot-loader-card', 'has-news']) };
  const loader = {
    hidden: true,
    dataset: {},
    classList: classes(['boot-loader', 'is-leaving']),
    querySelector: (sel) => (sel === '.boot-loader-news' ? news : sel === '.boot-loader-card' ? card : null),
  };
  const els = {
    'boot-loader': loader,
    'boot-loader-title': { textContent: 'Loading Groddle Afternoon' },
    'boot-loader-copy': { textContent: 'Gathering a little scrap of Ur…' },
    'boot-loader-bar': { hidden: false },
  };
  return { doc: { getElementById: (id) => els[id] || null }, els, card, news: () => news };
}

describe('Sign out and Switch character show they are leaving (#797)', () => {
  it('the Menu still closes on a row tap, so the button label alone is never seen', () => {
    assert.match(read('game.js'), /if \(e\.target\.closest\('button, a\[href\]'\)\) setOpen\(false\);/);
  });

  for (const name of ['signOutMultiplayer', 'switchCharacter']) {
    it(`${name} puts the loading card up before its first await`, () => {
      const body = fnBody(name);
      const beforeAwait = body.slice(0, body.indexOf('await'));
      assert.match(beforeAwait, /showLeavingCard\(document,/);
    });

    it(`${name} always goes on to the next page, in a finally`, () => {
      assert.match(fnBody(name), /\} finally \{\s*(\/\/[^\n]*\n\s*)?location\.href = account\.urls\.online;/);
    });
  }

  it('the save and the sign-out each have a time limit', () => {
    assert.match(feat, /settleWithin\(\(async \(\) => \{ await saveStore\.flush\?\.\(\); await saveStore\.flush\?\.\(\); \}\)\(\), LEAVE_SAVE_TIMEOUT_MS\)/);
    assert.match(fnBody('signOutMultiplayer'), /settleWithin\(account\.signOut\(\), LEAVE_SIGNOUT_TIMEOUT_MS\)/);
    assert.ok(LEAVE_SAVE_TIMEOUT_MS >= 3000 && LEAVE_SAVE_TIMEOUT_MS <= 10000, 'a few seconds for a slow network, not forever');
    assert.ok(LEAVE_SIGNOUT_TIMEOUT_MS >= 2000 && LEAVE_SIGNOUT_TIMEOUT_MS <= 10000);
  });

  it('uses the card words asked for, with no em-dashes', () => {
    assert.deepEqual({ ...SIGNOUT_COPY }, { title: 'Signing out', saving: 'Saving your game…', leaving: 'See you soon…' });
    assert.equal(SWITCH_COPY.cardTitle, 'Switching character');
    assert.equal(SWITCH_COPY.saving, 'Saving your game…');
    for (const s of [...Object.values(SIGNOUT_COPY), ...Object.values(SWITCH_COPY)]) assert.doesNotMatch(s, /—/);
  });

  it('showLeavingCard shows the card with its title and words, without the step bar or What\'s new', () => {
    const { doc, els, card, news } = fakeDoc();
    const setCopy = showLeavingCard(doc, { title: SIGNOUT_COPY.title, copy: SIGNOUT_COPY.saving });
    assert.equal(els['boot-loader'].hidden, false);
    assert.equal(els['boot-loader'].classList.contains('is-leaving'), false, 'not mid-fade from the start');
    assert.equal(els['boot-loader-title'].textContent, 'Signing out');
    assert.equal(els['boot-loader-copy'].textContent, 'Saving your game…');
    assert.equal(els['boot-loader-bar'].hidden, true);
    assert.equal(news().removed, true);
    assert.equal(card.classList.contains('has-news'), false);
    setCopy(SIGNOUT_COPY.leaving);
    assert.equal(els['boot-loader-copy'].textContent, 'See you soon…');
  });

  it('showLeavingCard does nothing harmful without the card', () => {
    const setCopy = showLeavingCard({ getElementById: () => null }, { title: 'x', copy: 'y' });
    assert.doesNotThrow(() => setCopy('z'));
  });

  it('settleWithin gives up after its time and never rejects', async () => {
    assert.equal(await settleWithin(Promise.resolve(7), 50), 7);
    assert.equal(await settleWithin(Promise.reject(new Error('offline')), 50), undefined);
    const t = Date.now();
    assert.equal(await settleWithin(new Promise(() => {}), 40), undefined);
    assert.ok(Date.now() - t < 1000);
  });

  it('the loading card covers the page in both interfaces (Classic leaves it alone)', () => {
    assert.match(read('style.css'), /\.boot-loader \{\s*position: fixed;\s*inset: 0;/);
    assert.doesNotMatch(read('css/classic.css'), /boot-loader/);
  });
});
