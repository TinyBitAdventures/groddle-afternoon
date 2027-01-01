/**
 * #2060 (Osprey; Austin 2026-12-29 on /explainer/dec-29-check-and-research): the Lab's "New features to try"
 * window pops up only for a tester who turned on Pop up when there is something new to test (off by default),
 * so helpful players who don't test are never pushed. On: it opens on a visit to the Lab and once a page load
 * wherever they are. Off: nothing pops up; the Lab's Features button still says how many are new.
 * The choice is kept in the save (online: the Minn save), cleaned by normalizeTesterLabState.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { itemIcon } from '../public/js/inventory.js?v=f2b875a0';
import { TESTER_LAB_GUIDE, TESTER_LAB_TEXT, normalizeTesterLabState } from '../public/js/tester-lab.js?v=33906e64';

const source = readFileSync(new URL('../public/js/features/tester-lab-feature.js', import.meta.url), 'utf8');
const php = readFileSync(new URL('../../groddle-afternoon-site/src/MultiplayerSave.php', import.meta.url), 'utf8');

test('off unless the tester turned it on, and only a real true is kept', () => {
  assert.equal('newsPopup' in normalizeTesterLabState({}), false);
  assert.equal('newsPopup' in normalizeTesterLabState(undefined), false);
  for (const v of ['true', 1, 'on', {}, false, null]) assert.equal('newsPopup' in normalizeTesterLabState({ newsPopup: v }), false, String(v));
  assert.equal(normalizeTesterLabState({ newsPopup: true }).newsPopup, true);
});

test('the choice is carried in the save, the state the game keeps, and back', () => {
  assert.equal(source.match(/\.\.\.\(labState\.newsPopup \? \{ newsPopup: true \} : \{\}\)/g).length, 2, 'syncEngineState and save()');
  assert.match(source, /newsPopup: labState\.newsPopup === true \|\| st\.newsPopup === true/, 'readEngineState');
  assert.match(source, /newsPopup: slice && typeof slice === 'object' \? slice\.newsPopup === true : engine\?\.testerLabState\?\.newsPopup === true/, 'restore: Off in the save sticks');
  // The site's save cleaner only strips earned-tier flags; it leaves this one as the tester set it.
  assert.doesNotMatch(php, /newsPopup/);
});

test('nothing pops up while it is off', () => {
  const ask = source.slice(source.indexOf('function askNewFeatures('), source.indexOf('export function openGuideModal'));
  assert.match(ask, /if \(!labNewsPopupOn\(\) \|\| !engine\.started/, 'off: the ask is dropped');
  assert.match(ask, /if \(!testerLabAllowed\(engine\)\) return;/, 'testers only');
  assert.match(ask, /engine\.busy\?\.\(\{ ignoreHome: true, ignoreHold: true \}\)/, 'outside the Lab it waits until nothing else is open');
  const tick = source.slice(source.indexOf('  onTick(dtMs, now, engine) {'), source.indexOf('askNewFeatures(engine, Date.now());'));
  assert.match(tick, /!askedAnywhere && engine\.started && labNewsPopupOn\(\) && testerLabAllowed\(engine\)/, 'on: once a page load, anywhere');
  // The Features button's count of new ones stays, whatever the switch says.
  assert.match(source, /setHiddenIfChanged\(hud\.featNew, !fresh\);/);
});

test('the switch sits in the Lab features window, worded plainly', () => {
  assert.match(source, /el\('div', \{ class: 'tlab-card-list' \}, \[newsCard\(engine\)\]\)/);
  assert.match(source, /'data-tlab-news-popup': '1'/);
  assert.match(source, /role: 'switch'[\s\S]{0,80}'aria-checked': String\(labNewsPopupOn\(\)\)/);
  for (const k of ['newsTitle', 'newsDesc', 'newsOnToast', 'newsOffToast']) {
    assert.ok(TESTER_LAB_TEXT[k], k);
    assert.doesNotMatch(TESTER_LAB_TEXT[k], /[\u2013\u2014]/, k);
  }
  assert.match(TESTER_LAB_TEXT.newsDesc, /Off: nothing pops up/);
  assert.ok(existsSync(new URL(`../public/${itemIcon('artifact_ear_trumpet').split('?')[0]}`, import.meta.url)));
  const guide = TESTER_LAB_GUIDE.sections.find((s) => s.id === 'lab-features').body;
  assert.match(guide, /pops up new features when you start the game\. It starts off\./);
});
