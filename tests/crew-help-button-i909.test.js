/**
 * I909: on a phone, one tap joins someone at a rock (js/ui/crew-help-button.js; features/help-mine-feature.js crewHelpAtHand).
 * Run: node --test tests/crew-help-button-i909.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CREW_HELP_KEEP_MS, CREW_HELP_REACH_X, crewAtHand, crewHelpOffer, mountCrewHelpButton } from '../public/js/ui/crew-help-button.js?v=b97d2006';
import { helpMineFeature } from '../public/js/features/help-mine-feature.js?v=c9949f7b';

const PUB = join(import.meta.dirname, '../public');
const me = { x: 0, y: 0 };

describe('I909: Help mine beside Act', () => {
  it('offers the nearest thing someone is at, within reach', () => {
    const near = { x: 60, y: 0, others: 1 };
    assert.equal(crewAtHand([{ x: 120, y: 0, others: 3 }, near], me), near);
    assert.equal(crewAtHand([{ x: 10, y: 0, others: 0 }], me), null, 'nobody at it');
    assert.equal(crewAtHand([{ x: CREW_HELP_REACH_X + 1, y: 0, others: 1 }], me), null, 'too far');
    assert.equal(crewAtHand([{ x: 0, y: 200, others: 1 }], me), null, 'on the ledge below');
  });

  it('waits out the moment between two swings, then goes', () => {
    const offer = { kind: 'mine' };
    const last = crewHelpOffer(offer, null, 1000);
    assert.deepEqual(last, { offer, at: 1000 });
    assert.equal(crewHelpOffer(null, last, 1000 + CREW_HELP_KEEP_MS - 1, () => true), last);
    assert.equal(crewHelpOffer(null, last, 1000 + CREW_HELP_KEEP_MS, () => true), null);
    assert.equal(crewHelpOffer(null, last, 1100, () => false), null, 'the rock went or your pick broke');
  });

  const rock = (x) => ({ rockIndex: x, classId: 'rock_metal_1', sprite: { x, y: 0 }, state: { rock: { chunksRemaining: 50 } } });
  const engineOf = (rocks, miners, verb = { id: 'mine', enabled: true }) => ({
    started: true, mode: 'multiplayer', player: me, interactables: rocks, targetVerbs: () => [verb],
    query: (name, target) => (name === 'realtimeClient' ? { me: { id: 7 } } : name === 'sharedMiners' ? miners(target) : undefined),
  });
  it('online, counts the others at the rock and never you', () => {
    const rocks = [rock(40), rock(90)];
    const at = helpMineFeature.crewHelpAtHand(engineOf(rocks, (t) => (t.sprite.x === 90 ? [7, 8, 9] : [7])));
    assert.equal(at.target, rocks[1]);
    assert.equal(at.others, 2);
    assert.equal(at.kind, 'mine');
  });
  it('is not there when you could not mine: no skill, a broken pick, no energy, or the rock is gone', () => {
    assert.equal(helpMineFeature.crewHelpAtHand(engineOf([rock(40)], () => [8], { id: 'mine', enabled: false })), null);
    assert.equal(helpMineFeature.crewHelpAtHand(engineOf([rock(40)], () => [8], { id: 'pet' })), null);
    const gone = rock(40);
    gone.state.rock.depleted = true;
    assert.equal(helpMineFeature.crewHelpAtHand(engineOf([gone], () => [8])), null);
  });

  it('shows who is at it, and goes at nobody', () => {
    const el = () => ({ attrs: {}, on: {}, kids: [], hidden: false, textContent: '', append(...k) { this.kids.push(...k); }, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.on[t] = f; }, remove() {} });
    let pressed = 0;
    const b = mountCrewHelpButton({ createElement: el }, { controls: el(), onPress: () => { pressed += 1; } });
    assert.equal(b.el.hidden, true);
    b.show('mine', 2);
    assert.equal(b.el.hidden, false);
    assert.equal(b.el.attrs['aria-label'], 'Help mine: 2 players are mining');
    b.el.on.click({ preventDefault() {} });
    assert.equal(pressed, 1);
    b.show('', 0);
    assert.equal(b.el.hidden, true);
  });

  it('shares Water all\'s place, one at a time, the nearer first', () => {
    const game = readFileSync(join(PUB, 'game.js'), 'utf8');
    assert.match(game, /waterAllButton\.show\(helpFirst \? 0 : bed\?\.dry \|\| 0\);\n\s*crewHelpButton\?\.show\(helpFirst \? help\.kind : ''/);
    assert.match(readFileSync(join(PUB, 'style.css'), 'utf8'), /\n:is\(\.touch-water, \.touch-help\) \{/);
  });
});
