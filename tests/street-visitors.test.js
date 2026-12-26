/**
 * Visitors everybody on the street sees (I829): js/street-visitors.js and
 * features/street-visitors-feature.js, against groddle-afternoon-server visitors.go.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  VISITORS, createVisitorBook, createVisitorSender, readVisitor, visitorLine, visitorVerbs, SEND_EVERY_MS,
} from '../public/js/street-visitors.js?v=9ef3e39b';
import { DUST_TRAP_LOOT } from '../public/js/juju-bandits.js?v=c350ebba';
import { visitorKindsFor, visitorsData } from '../tools/build-realtime-visitors.mjs';
import { serverPath } from '../tools/repos.mjs';

const frame = (o = {}) => ({ t: 'visitor', street: 'GA1', id: 7, name: 'Ada', kind: 'rube', look: '', clip: 'walk', x: 10, y: 20, dir: -1, ...o });
const ART = { rube: [], juju: [], frog: [], smuggler: [] };

describe('street visitors: the lists', () => {
  const go = existsSync(serverPath('visitors.go')) ? readFileSync(serverPath('visitors.go'), 'utf8') : '';
  const skip = go ? false : 'no server checkout beside the game';

  it("the server's words are the game's, kind for kind", { skip }, () => {
    const kinds = [...go.matchAll(/^\t"(\w+)": \{letter: '(\w)'([\s\S]*?)\},\n(?=\t"|\})/gm)];
    assert.deepEqual(kinds.map((m) => m[1]).sort(), Object.keys(VISITORS).sort());
    for (const [, kind, letter, body] of kinds) {
      const words = (field) => (new RegExp(`${field}:\\s+wordSet\\("([^"]*)"\\)`).exec(body)?.[1] || '').split(' ').filter(Boolean).sort();
      if (kind === 'rube') assert.match(body, /looks: map\[string\]bool\{"": true\}/);
      else assert.deepEqual(words('looks'), [...VISITORS[kind].looks].sort(), `${kind} looks`);
      assert.deepEqual(words('clips'), [...VISITORS[kind].clips].sort(), `${kind} clips`);
      assert.deepEqual(words('says'), [...VISITORS[kind].says].sort(), `${kind} says`);
      assert.equal(letter, kind[0]);
    }
    assert.ok(!Object.hasOwn(VISITORS, 'deimaginator'), 'Glitch hid that one on purpose');
  });

  it("the server's street table is current", { skip }, () => {
    assert.equal(readFileSync(serverPath('data', 'visitors.json'), 'utf8'), `${JSON.stringify(visitorsData())}\n`, 'run node tools/build-realtime-visitors.mjs');
  });

  it('each comes only where the game lets it', () => {
    assert.equal(visitorKindsFor('GA1', '58'), 'rfs');
    assert.equal(visitorKindsFor('GA1', '86'), 'rjfs', 'the Savanna');
    assert.equal(visitorKindsFor('GA1', '77'), 'fs', 'a hub the Rube is kept out of');
    assert.equal(visitorKindsFor('GA1', '40'), '', 'Naraka');
  });

  it('every art file a visitor may show is there', () => {
    for (const [kind, def] of Object.entries(VISITORS)) for (const look of def.looks) for (const clip of def.clips) {
      if (def.fits?.(look, clip) === false) continue;
      const [a, b] = look.split('_');
      const file = { rube: `rube/rube_${clip}`, juju: `juju_bandit/juju_${look}_${clip}`, frog: `mail-npc/frog_${a}_${b}_${clip}`, smuggler: `smuggling/smuggler_${look}_${clip}` }[kind];
      assert.ok(existsSync(new URL(`../public/assets/sprites/${file}.webp`, import.meta.url)), file);
      ART[kind].push(file);
    }
    assert.equal(ART.smuggler.length, 30, '7 or 8 sheets a Smuggler');
  });
});

describe('street visitors: what the others may do', () => {
  const row = (kind, o = {}) => visitorVerbs(readVisitor(frame({ kind, look: VISITORS[kind].looks[0], clip: VISITORS[kind].clips[0], ...o })))[0];

  it('greyed as the source greyed them', () => {
    assert.equal(row('rube').reason, "I'm here for Ada.");
    assert.equal(row('rube').enabled, false);
    assert.equal(row('rube', { name: '' }).reason, "I'm here for someone else.");
    assert.equal(row('smuggler').reason, "I'm waiting to talk to someone else right now.");
    assert.equal(row('smuggler').enabled, false);
    assert.equal(row('juju'), undefined, 'the Juju Bandit had no verb');
  });

  it('the Frog answers and hands over nothing', () => {
    assert.equal(row('frog').enabled, true);
    const v = readVisitor(frame({ kind: 'frog', look: 'blue_box', clip: 'idle' }));
    assert.equal(VISITORS.frog.reply(v.name, v), 'On delivery for Ada! No time to talk, brah.');
    assert.match(VISITORS.frog.reply(v.name, { ...v, look: 'blue_none' }), /^Off to my yoga session/);
  });

  it('lines are filled here from words, never from text', () => {
    assert.equal(visitorLine('rube', 'hello', 'Ada'), "Hey, Ada! Come talk to me if you'd like to trade.");
    assert.match(visitorLine('juju', 'steal1', 'Ada', 'paper'), /^Your Sheets of Paper or your life, Ada!/);
    assert.equal(visitorLine('juju', 'steal1', 'Ada', 'rude_word'), '');
    assert.equal(visitorLine('juju', 'steal9', 'Ada', 'paper'), '');
    assert.equal(visitorLine('smuggler', 'hello', 'Ada'), '');
    assert.equal(readVisitor(frame({ kind: 'juju', look: 'red_blue', clip: 'walk', say: 'hi there', item: 'rude_word' })).say, '');
    assert.ok(DUST_TRAP_LOOT.paper);
  });

  it('a frame this game does not know draws nothing', () => {
    for (const bad of [{ kind: 'npc_new' }, { kind: 'constructor' }, { look: 'gold' }, { clip: 'dance' }, { x: 'a' }, { id: 0 }, { kind: 'smuggler', look: 'red_1', clip: 'takeBox' }]) {
      assert.equal(readVisitor(frame(bad)), null, JSON.stringify(bad));
    }
  });
});

describe('street visitors: sending yours', () => {
  const mine = (o = {}) => ({ kind: 'rube', look: '', clip: 'walk', x: 10.4, y: 20, dir: 1, ...o });
  const all = Object.keys(VISITORS);

  it('sends a change, paces a walk and always ends it', () => {
    const s = createVisitorSender();
    assert.deepEqual(s.next(all, [mine()], 1000), [['visitor', { kind: 'rube', look: '', clip: 'walk', x: 10, y: 20, dir: 1 }]]);
    assert.deepEqual(s.next(all, [mine()], 2000), [], 'standing still says nothing');
    assert.equal(s.next(all, [mine({ x: 14 })], 2000).length, 1);
    assert.equal(s.next(all, [mine({ x: 18 })], 2010).length, 0);
    assert.equal(s.next(all, [mine({ x: 18, clip: 'walk_end' })], 2020).length, 1, 'a clip goes at once');
    assert.equal(s.next(all, [mine({ x: 19, clip: 'walk_end' })], 2020 + SEND_EVERY_MS)[0][1].x, 19);
    assert.deepEqual(s.next(all, [], 3000), [['visitor_end', { kind: 'rube' }]]);
    assert.deepEqual(s.next(all, [], 3001), []);
  });

  it('a line goes once, and all of it again on a fresh join', () => {
    const s = createVisitorSender();
    const said = { n: 1, say: 'hello' };
    s.next(all, [mine()], 0);
    assert.equal(s.next(all, [mine({ said })], 1)[0][1].say, 'hello');
    assert.deepEqual(s.next(all, [mine({ said })], 2000), []);
    assert.equal(s.next(all, [mine({ said: { n: 2, say: 'hello' } })], 2001).length, 1);
    s.heard();
    assert.equal(s.next(all, [mine()], 2002).length, 1);
  });

  it('only the kinds the server takes here, and none of an older server', () => {
    const s = createVisitorSender();
    assert.deepEqual(s.next([], [mine()], 0), []);
    assert.deepEqual(s.next(['frog'], [mine(), { kind: 'deimaginator' }], 0), []);
  });
});

describe('street visitors: the book of the others', () => {
  it('keeps the street you joined, and forgets it with the next', () => {
    const b = createVisitorBook();
    b.roster({ street: 'GA1' });
    b.take({ t: 'visitors', street: 'GA1', kinds: ['rube', 'new_kind'], list: [frame({ say: 'hello' }), frame({ kind: 'new_kind' })] });
    assert.deepEqual(b.kinds, ['rube']);
    assert.equal(b.list().length, 1);
    assert.equal(b.list()[0].say, '', 'an old line is not said again');
    b.roster({ street: 'GA1' }); // someone else arrives
    assert.equal(b.list().length, 1);
    assert.equal(b.take(frame({ street: 'GA2' })), null);
    assert.equal(b.take({ t: 'visitor_gone', street: 'GA1', id: 7, kind: 'rube', why: 'left' }).gone, 'left');
    assert.equal(b.list().length, 0);
    assert.equal(b.take({ t: 'visitor_gone', street: 'GA1', id: 7, kind: 'rube', why: 'left' }), null);
    b.take(frame());
    b.roster({ street: 'GA3' });
    assert.equal(b.list().length + b.kinds.length, 0);
  });
});

describe('street visitors: the feature on a street', () => {
  // A world with no art loaded: what is drawn, offered and taken down.
  class Node { constructor() { this.children = []; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; this.scale = { x: 1, y: 1 }; this.anchor = { set() {} }; }
    addChild(c) { this.children.push(c); c.parent = this; return c; } removeChild(c) { this.children = this.children.filter((x) => x !== c); } destroy() { this.destroyed = true; } }
  class Graphics extends Node { rect() { return this; } fill() { return this; } }
  const PIXI = { Container: Node, Graphics, AnimatedSprite: Node, Texture: { EMPTY: {} }, Rectangle: class {} };

  it('sends yours, draws theirs with no way to gain from it, and clears up', async () => {
    const { streetVisitorsFeature: f } = await import('../public/js/features/street-visitors-feature.js?v=93fab4f3');
    for (const kind of Object.keys(f._art)) f._art[kind] = () => ({ frames: [] });
    const on = {};
    const sent = [];
    const said = [];
    const client = { state: 'online', street: 'GA1', on: (k, fn) => { on[k] = fn; return () => {}; }, send: (k, p) => sent.push([k, p]) };
    let mine = [{ kind: 'smuggler', look: 'red_1', clip: 'idleWithBox', x: 5, y: 6, dir: 1 }];
    let hidden = 0;
    let targets = [];
    const engine = {
      PIXI: { ...PIXI }, mode: 'multiplayer', player: { x: 0, y: 0 }, streetTsid: 'GA1', entityLayer: new Node(),
      query: (h, id) => (h === 'realtimeClient' ? client : h === 'realtimeHidden' ? id === hidden : null),
      collect: () => mine, register: (t) => { targets.push(t); return t; }, unregister: (t) => { targets = targets.filter((x) => x !== t); },
      say: (_t, text) => said.push(text), closeSay() {}, playSound() {}, setData() {},
    };
    const tick = (now) => f.onTick(16, now, engine);
    tick(1000);
    assert.deepEqual(sent, [], 'a server that never said visitors is told nothing');
    on.roster({ street: 'GA1' });
    on['msg:visitors']({ t: 'visitors', street: 'GA1', kinds: ['frog', 'rube', 'smuggler'], list: [] });
    tick(1100);
    assert.equal(sent.length, 1);
    on['msg:visitor'](frame({ kind: 'frog', look: 'blue_box', clip: 'idle' }));
    on['msg:visitor'](frame());
    tick(1200);
    assert.deepEqual(targets.map((t) => [t.classId, t.label]), [['street_visitor', 'AFLC Frog'], ['street_visitor', 'The Rube']]);
    const [frog, rube] = targets;
    assert.equal(f.verbsFor(rube)[0].enabled, false);
    f.runVerb(rube, 'talk_to', engine);
    assert.deepEqual(said, [], 'a greyed verb run anyway says and does nothing');
    f.runVerb(frog, 'talk_to', engine);
    assert.deepEqual(said, ['On delivery for Ada! No time to talk, brah.']);
    on['msg:visitor_gone']({ t: 'visitor_gone', street: 'GA1', id: 7, kind: 'rube', why: 'done' });
    assert.deepEqual(targets.map((t) => t.label), ['AFLC Frog']);
    on['msg:visitor_gone']({ t: 'visitor_gone', street: 'GA1', id: 7, kind: 'frog', why: 'left' });
    assert.deepEqual(f.verbsFor(frog), [], 'on its way out');
    // Somebody blocked: theirs go, and stay away.
    on['msg:visitor'](frame({ id: 8 }));
    tick(1300);
    assert.equal(targets.filter((t) => t.label === 'The Rube').length, 1);
    hidden = 8;
    tick(1400);
    tick(1500);
    assert.equal(targets.filter((t) => t.label === 'The Rube').length, 0);
    // Off the street (a home, an instance): nothing is told of there.
    mine = [];
    client.street = '';
    sent.length = 0;
    tick(1600);
    assert.deepEqual(sent, []);
    assert.equal(targets.length <= 1, true);
  });
});
