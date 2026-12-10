// #1127: the hall room (HALLCLUB_<job>) is a feature scene, so sharedStreet() is '' there unless a feature
// answers realtimeStreet; the server's cabinet check (group_hall_social.go:609) needs cl.Street() == HALLCLUB_<job>.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { groupHallSocialFeature as F } from '../public/js/features/group-hall-social-feature.js?v=d59ddce7';
import { sharedStreet } from '../public/js/shared-street.js?v=537a231b';

it('#1127: standing in a hall room, the realtime server is told HALLCLUB_<job>', () => {
  const engine = {
    player: { x: 0, y: 0 }, mode: 'multiplayer', streetTsid: 'HALLCLUB_697',
    transientInstance: () => true, homeContext: () => ({ inHome: false }),
    query: (name, ...args) => (typeof F[name] === 'function' ? F[name](...args) : null),
  };
  assert.equal(sharedStreet(engine), 'HALLCLUB_697');
});

it('#1127: the hall room answers only online, and only in the room', () => {
  const at = (streetTsid, mode = 'multiplayer') => F.realtimeStreet({ mode, streetTsid });
  assert.equal(at('HALLCLUB_697', 'solo'), null);
  assert.equal(at('HALLCLUB_nope'), null);
  assert.equal(at('LA9156RBK2C1OB8'), null);
});
