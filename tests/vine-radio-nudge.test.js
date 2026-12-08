/**
 * The Vine Radio nudge (Austin 2026-12-06): players finished the crabs' quest (Tunes for Crabs) and
 * never found the radio, though the last line says "Put it out on your home street in Cultivate".
 * Now, the next time the owner is on their home street with the radio not out, the Cultivate button
 * pulses once and a note says "Your Vine Radio is waiting in Cultivate." It clears when Cultivate
 * opens or the radio goes out (or they leave the street), and shows once per player, saved. Modern
 * and Classic share the button (homes-feature renderModes). Ours: inventions ours-vine-radio-nudge.
 * Run: node --test tests/vine-radio-nudge.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RADIO_NUDGE_TEXT, RADIO_QUEST, RADIO_QUEST_ID, radioNudgeStep } from '../public/js/vine-radio.js?v=73986513';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=291b5552';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A solo engine on (or off) its own home street, owning the radio or not. */
function fakeEngine({ owned = true, home = true, out = false } = {}) {
  const calls = { nudge: [], saves: 0, data: {} };
  const engine = {
    started: true,
    player: { x: 0, y: 0 },
    streetTsid: home ? 'RH_HOME_EXT' : 'GLI32G3NUTD100I',
    questState: { active: {}, completed: owned ? [RADIO_QUEST_ID] : [] },
    homeContext: () => ({ inHome: home }),
    cultivating: false,
    out,
    query(name, ...args) {
      if (name === 'homeRadioStreetState') return { out: engine.out, state: {} };
      if (name === 'homeCultivating') return engine.cultivating;
      if (name === 'homeCultivateNudge') {
        calls.nudge.push(args[0]);
        return true;
      }
      return null;
    },
    save: () => { calls.saves += 1; },
    setData: (k, v) => { calls.data[k] = v; },
  };
  return { engine, calls };
}

const fresh = () => radioFeature.restore({});
let clock = 1_000_000;
/** A moment on the street: a tick on arriving, and one 3 s on (the nudge waits past the arrival toasts). */
function tick(engine) {
  radioFeature._tickNudge(engine, clock);
  clock += 3001;
  radioFeature._tickNudge(engine, clock);
}

describe('the Vine Radio nudge', () => {
  it('the rule: once, on the home street, only while the radio is not out', () => {
    assert.deepEqual(radioNudgeStep('', { owned: false, onStreet: true }), { saved: '', show: false });
    assert.deepEqual(radioNudgeStep('', { owned: true, onStreet: false }), { saved: '', show: false });
    assert.deepEqual(radioNudgeStep('', { owned: true, onStreet: true }), { saved: 'done', show: true });
    assert.deepEqual(radioNudgeStep('done', { owned: true, onStreet: true, showing: true }), { saved: 'done', show: true });
    assert.deepEqual(radioNudgeStep('done', { owned: true, onStreet: true }), { saved: 'done', show: false }, 'never twice');
    assert.deepEqual(radioNudgeStep('done', { owned: true, onStreet: true, showing: true, cultivating: true }), { saved: 'done', show: false });
    assert.deepEqual(radioNudgeStep('done', { owned: true, onStreet: true, showing: true, out: true }), { saved: 'done', show: false });
    assert.deepEqual(radioNudgeStep('done', { owned: true, onStreet: false, showing: true }), { saved: 'done', show: false });
    assert.deepEqual(radioNudgeStep('', { owned: true, onStreet: true, out: true }), { saved: 'done', show: false }, 'already out: never shown');
  });

  it('the quest\'s last line already names the place; the note is short and plain', () => {
    assert.match(RADIO_QUEST.completion, /Put it out on your home street in Cultivate/);
    assert.equal(RADIO_NUDGE_TEXT, 'Your Vine Radio is waiting in Cultivate.');
  });

  it('after the quest, on the home street: the nudge shows, is saved, and clears when Cultivate opens', () => {
    fresh();
    const { engine, calls } = fakeEngine();
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT]);
    assert.equal(calls.data.radioNudge, 'shown');
    assert.equal(radioFeature.save().nudge, 'done', 'saved at once: once per player');
    assert.equal(calls.saves, 1);
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT], 'asked once, not every tick');
    engine.cultivating = true;
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT, '']);
    assert.equal(calls.data.radioNudge, 'done');
  });

  it('it waits 3 s after arriving, past the arrival toasts over the button', () => {
    fresh();
    const { engine, calls } = fakeEngine();
    radioFeature._tickNudge(engine, 5_000_000);
    radioFeature._tickNudge(engine, 5_002_900);
    assert.deepEqual(calls.nudge, []);
    radioFeature._tickNudge(engine, 5_003_000);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT]);
  });

  it('putting the radio out clears it', () => {
    fresh();
    const { engine, calls } = fakeEngine();
    tick(engine);
    engine.out = true;
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT, '']);
  });

  it('it shows once per player: after a reload (restore) it does not come back', () => {
    fresh();
    const first = fakeEngine();
    tick(first.engine);
    const slice = JSON.parse(JSON.stringify(radioFeature.save()));
    radioFeature.restore(slice);
    const again = fakeEngine();
    tick(again.engine);
    assert.deepEqual(again.calls.nudge, []);
  });

  it('nothing before the quest, nothing away from home, nothing when the radio is already out', () => {
    for (const opts of [{ owned: false }, { home: false }]) {
      fresh();
      const { engine, calls } = fakeEngine(opts);
      tick(engine);
      assert.deepEqual(calls.nudge, [], JSON.stringify(opts));
      assert.equal(radioFeature.save().nudge, undefined, 'still owed');
    }
    fresh();
    const { engine, calls } = fakeEngine({ out: true });
    tick(engine);
    assert.deepEqual(calls.nudge, []);
    assert.equal(radioFeature.save().nudge, 'done');
  });

  it('leaving the street clears the note, and it stays done', () => {
    fresh();
    const { engine, calls } = fakeEngine();
    tick(engine);
    engine.streetTsid = 'GLI32G3NUTD100I';
    engine.homeContext = () => ({ inHome: false });
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT, '']);
    engine.streetTsid = 'RH_HOME_EXT';
    engine.homeContext = () => ({ inHome: true });
    tick(engine);
    assert.deepEqual(calls.nudge, [RADIO_NUDGE_TEXT, '']);
  });

  it('homes-feature draws it on the one Cultivate button both interfaces use: one pulse, then the note', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /id: 'homes-cultivate-btn', class: `\$\{nudged \? 'is-nudged' : ''\}\$\{pulse \? ' is-nudge-pulse' : ''\}`\.trim\(\)/);
    assert.match(src, /if \(pulse\) cultivateNudge\.pulsed = true;/, 'a re-render does not pulse again');
    assert.match(src, /el\('p', \{ class: 'homes-nudge', id: 'homes-cultivate-nudge', role: 'status', text: cultivateNudge\.text \}\)/);
    assert.match(src, /\.homes-modes button\.is-nudge-pulse\{animation:homes-nudge-pulse 1\.4s ease-out 1\}/, 'once');
    assert.match(src, /prefers-reduced-motion: reduce\)\{\.homes-modes button\.is-nudge-pulse\{animation:none\}/);
    assert.match(src, /homeCultivating\(\) \{\n {4}return mode === 'cultivate';/);
    assert.doesNotMatch(read('public/css/classic.css'), /homes-cultivate-btn[^{]*\{[^}]*display:\s*none/, 'Classic keeps the button');
  });

  it('an inventions entry says it is ours', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const e = inv.entries.find((x) => x.id === 'ours-vine-radio-nudge');
    assert.ok(e, 'ours-vine-radio-nudge');
    assert.match(e.ruling, /Austin 2026-12-06/);
  });
});
