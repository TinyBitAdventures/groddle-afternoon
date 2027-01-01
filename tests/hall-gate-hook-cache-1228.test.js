/**
 * #1228/#1229 (live v0.105.0): online the hall gate opens only with the realtime server's hello,
 * after the feature host is built. 23b83a5d23b indexes each hook's features once (onTick, physics and
 * the other hot hooks at boot, the rest on first use), and a hallGatedFeature hides its hooks while the
 * gate is shut, so the halls' features were left out of the index for good: no display boxes, shrine,
 * seed tree, board or Library on any hall. Solo opens the gate at page load, which is why the suite
 * missed it. The fix: whatever changes a feature's hooks after boot calls featureHooksChanged()
 * (setHallFeatures does), and every host indexes its hooks again before its next call.
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { createFeatureHost, featureHooksChanged } from '../public/js/feature-host.js?v=658580e9';
import { hallFeatures, hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';

const startedOn = hallFeatures();
after(() => setHallFeatures(startedOn));

describe('a hall-gated feature and the hook index (#1228)', () => {
  it('runs its hooks once the hello opens the gate after boot', () => {
    setHallFeatures(false); // online boot: the gate starts shut
    const calls = [];
    const f = {
      id: 'gated-probe',
      onTick() { calls.push('tick'); },
      onStreetEnter() { calls.push('enter'); },
      probeQuery() { return 'answer'; },
    };
    const host = createFeatureHost([hallGatedFeature(f)]);
    host.streetEnter({ tsid: 'LBOOT' }, {}); // the first street, before the hello
    host.tick(16, 0, {});
    assert.equal(host.query('probeQuery'), null); // looked up once while shut
    assert.deepEqual(calls, [], 'nothing runs while the gate is shut');
    setHallFeatures(true); // the hello: halls true
    host.tick(16, 0, {});
    host.streetEnter({ tsid: 'LNEXT' }, {});
    // #1231: the street it stood on when the gate opened is entered late, once, before the first tick.
    assert.deepEqual(calls, ['enter', 'tick', 'enter'], 'gated hooks after the gate opened');
    assert.equal(host.query('probeQuery'), 'answer');
  });

  it('stops running them when a hello shuts the gate again (the kill switch)', () => {
    setHallFeatures(true);
    const calls = [];
    const host = createFeatureHost([hallGatedFeature({ id: 'gated-off', onTick() { calls.push('tick'); }, save() { return { kept: 1 }; } })]);
    host.tick(16, 0, {});
    setHallFeatures(false);
    host.tick(16, 0, {});
    assert.deepEqual(calls, ['tick']);
    assert.deepEqual(host.save(), { 'gated-off': { kept: 1 } }, 'save stays through a shut gate (HALL_GATE_KEEPS)');
  });

  it('a gate set to what it already was leaves the index alone', () => {
    setHallFeatures(true);
    const before = featureHooksChanged();
    setHallFeatures(true);
    assert.equal(featureHooksChanged(), before + 1, 'no extra re-index for a hello that changes nothing');
  });
});

describe('any feature whose hook appears after boot runs (#1228, the class)', () => {
  /** A feature with no hooks at boot; `grow()` gives it one of every hot hook and a lazy one. */
  const lateFeature = (calls) => {
    const f = { id: 'late' };
    f.grow = () => {
      f.onTick = () => calls.push('onTick');
      f.physics = () => ({ speed: 2 });
      f.extraVerbs = () => [{ id: 'late-extra' }];
      f.decorateVerbs = (_t, verbs) => [...verbs, { id: 'late-deco' }];
      f.travelGate = () => ({ ok: false, msg: 'late gate' });
      f.metabolicGate = () => ({ ok: false, msg: 'late meta' });
      f.packVerbs = () => [{ id: 'late-pack' }];
      f.lateQuery = () => 'late answer';
    };
    return f;
  };
  const owner = { id: 'owner', verbsFor: () => [{ id: 'own' }] };

  const check = (host, calls) => {
    host.tick(16, 0, {});
    assert.deepEqual(calls, ['onTick']);
    assert.equal(host.physics({}).speed, 2);
    assert.deepEqual(host.verbsFor({ featureId: 'owner' }, {}).map((v) => v.id), ['own', 'late-extra']);
    assert.deepEqual(host.decorateVerbs({}, [], {}).map((v) => v.id), ['late-deco']);
    assert.equal(host.travelGate('LX', {}).msg, 'late gate');
    assert.equal(host.metabolicGate('energy', 'gain', {}).msg, 'late meta');
    assert.deepEqual(host.packVerbs('apple', {}).map((v) => v.id), ['late-pack']);
    assert.equal(host.query('lateQuery'), 'late answer');
  };

  const warm = (host) => {
    host.tick(16, 0, {});
    host.physics({});
    host.verbsFor({ featureId: 'owner' }, {});
    host.decorateVerbs({}, [], {});
    host.travelGate('LX', {});
    host.metabolicGate('energy', 'gain', {});
    host.packVerbs('apple', {});
    assert.equal(host.query('lateQuery'), null);
  };

  it('after featureHooksChanged(), in every host', () => {
    const calls = [];
    const f = lateFeature(calls);
    const host = createFeatureHost([owner, f]);
    warm(host);
    f.grow();
    featureHooksChanged();
    check(host, calls);
  });

  it('after host.rehook(), in that host', () => {
    const calls = [];
    const f = lateFeature(calls);
    const host = createFeatureHost([owner, f]);
    warm(host);
    f.grow();
    host.rehook();
    check(host, calls);
  });

  it('a feature with onStreetEnter that appears late is held while a street arrives (#1043)', () => {
    const calls = [];
    const f = { id: 'late-street' };
    const host = createFeatureHost([f]);
    host.tick(16, 0, {});
    f.onTick = () => calls.push('tick');
    f.onStreetEnter = () => calls.push('enter');
    featureHooksChanged();
    host.streetClear({}, { arriving: true });
    host.tick(16, 0, {});
    assert.deepEqual(calls, [], 'not ticked between the clear and its onStreetEnter');
    host.streetEnter({ tsid: 'LY' }, {});
    host.tick(16, 0, {});
    assert.deepEqual(calls, ['enter', 'tick']);
  });
});
