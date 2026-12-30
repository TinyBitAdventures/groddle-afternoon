import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  onlyInspectOpen,
  nextRecentInspectAttempts,
  shouldYieldRecentToChooser,
  chooserStartIndex,
  verbLockCounts,
} from '../public/js/enter-chooser.js?v=d491c4b6';

describe('enter-chooser inspect-only yield (Barnacles & Ice Nubbins)', () => {
  const depletedNubbinVerbs = [
    { id: 'scrape', label: 'Scrape', enabled: false },
    { id: 'inspect', label: 'Inspect', enabled: true },
  ];
  const freshNubbinVerbs = [
    { id: 'scrape', label: 'Scrape', enabled: true },
    { id: 'inspect', label: 'Inspect', enabled: true },
  ];
  const piggyAfterPet = [
    { id: 'pet', label: 'Pet', enabled: false },
    { id: 'nibble', label: 'Nibble', enabled: true },
  ];

  it('detects when only passive Inspect (or nothing) remains open', () => {
    assert.equal(onlyInspectOpen(depletedNubbinVerbs), true);
    assert.equal(onlyInspectOpen([{ id: 'scrape', label: 'Scrape', enabled: false }]), true);
    assert.equal(onlyInspectOpen(freshNubbinVerbs), false);
    assert.equal(onlyInspectOpen(piggyAfterPet), false);
    assert.equal(onlyInspectOpen([{ id: 'inspect', label: 'Inspect', enabled: true }]), false);
    assert.equal(onlyInspectOpen([]), false);
  });

  it('tracks consecutive inspect attempts while resetting on real work verbs', () => {
    const a = { id: 'nubbin-1' };
    const b = { id: 'nubbin-2' };
    let n = nextRecentInspectAttempts({ prevTarget: null, target: a, verbId: 'scrape', prevAttempts: 0 });
    assert.equal(n, 0);
    n = nextRecentInspectAttempts({ prevTarget: a, target: a, verbId: 'inspect', prevAttempts: n });
    assert.equal(n, 1);
    n = nextRecentInspectAttempts({ prevTarget: a, target: a, verbId: 'inspect', prevAttempts: n });
    assert.equal(n, 2);
    // Real work verb on same target resets back to 0 (multi-scrape or pet -> nibble)
    n = nextRecentInspectAttempts({ prevTarget: a, target: a, verbId: 'scrape', prevAttempts: n });
    assert.equal(n, 0);
    // Switching to another target resets based on the verb just run
    assert.equal(nextRecentInspectAttempts({ prevTarget: a, target: b, verbId: 'scrape', prevAttempts: 2 }), 0);
    assert.equal(nextRecentInspectAttempts({ prevTarget: a, target: b, verbId: 'inspect', prevAttempts: 0 }), 1);
  });

  it('yields to the selection window on the 2nd inspect attempt when another target is in reach', () => {
    const n1 = { id: 'nubbin-1' };
    const n2 = { id: 'nubbin-2' };
    const twoChoices = [{ target: n1, open: n1 }, { target: n2, open: n2 }];
    const oneChoice = [{ target: n1, open: n1 }];

    // 1st attempt after scraping n1: allows opening n1 once (to inspect or see cooldown)
    assert.equal(shouldYieldRecentToChooser({ inspectAttempts: 0, verbs: depletedNubbinVerbs, choices: twoChoices }), false);
    // 2nd attempt after inspecting (or dismissing) depleted n1: yields to chooser!
    assert.equal(shouldYieldRecentToChooser({ inspectAttempts: 1, verbs: depletedNubbinVerbs, choices: twoChoices }), true);
    // Still has Scrape open: stays sticky so scrape -> scrape chains smoothly
    assert.equal(shouldYieldRecentToChooser({ inspectAttempts: 2, verbs: freshNubbinVerbs, choices: twoChoices }), false);
    // Piggy pet -> nibble stays sticky
    assert.equal(shouldYieldRecentToChooser({ inspectAttempts: 2, verbs: piggyAfterPet, choices: twoChoices }), false);
    // Only 1 node in reach: never opens a 1-item chooser
    assert.equal(shouldYieldRecentToChooser({ inspectAttempts: 2, verbs: depletedNubbinVerbs, choices: oneChoice }), false);
  });

  it('pre-focuses the fresh sibling target when yielding from an exhausted target', () => {
    const n1 = { id: 'nubbin-1' };
    const n2 = { id: 'nubbin-2' };
    const list = [
      { kind: 'item', classId: 'ice_knob', label: 'Ice Nubbin', target: n1, open: n1 },
      { kind: 'item', classId: 'ice_knob', label: 'Ice Nubbin', target: n2, open: n2 },
    ];
    const counts = [verbLockCounts(depletedNubbinVerbs), verbLockCounts(freshNubbinVerbs)];

    // Normal chooser open keeps index 0
    assert.equal(chooserStartIndex(list, counts), 0);
    // Yielding from n1 pre-focuses n2 (the fresh ready-to-Scrape nubbin!)
    assert.equal(chooserStartIndex(list, counts, { avoidTarget: n1 }), 1);
  });

  it('wires inspect-yield into game.js tryOpenNearestMenu without breaking existing stand-still contracts', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(src, /shouldYieldRecentToChooser\(/);
    assert.match(src, /enterChooserUi\(\)\.open\(plan\.choices,\s*yieldedTarget \? \{ avoidTarget: yieldedTarget \} : \{ preferTarget: lastInteractionTarget \}\)/);
  });
});
