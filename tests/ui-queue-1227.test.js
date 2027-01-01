/**
 * The UI queue of 2026-12-27 (research/reports/claude-ui-queue-2026-12-27.md): names for hall rooms where others are
 * listed, homes numbered as you hold them, a Door refused where it does nothing, the drawer's count with you in it, an
 * iPad's mouse carrying a stack, the way back into a Party Space, and Garden Gnomes on treehouse porches.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { homeName } from '../public/js/home-keys.js?v=e47d687d';
import { groupHallSocialFeature } from '../public/js/features/group-hall-social-feature.js?v=06c1ae30';
import { groupHallStreetFeature } from '../public/js/features/group-hall-street-feature.js?v=9443b22e';
import { DOOR_TEXT } from '../public/js/home-floors.js?v=f6036b00';
import { iPadLike, touchLift } from '../public/js/drop-targets.js?v=ccad6d32';
import { DOOR_GNOME, DOOR_REACH, doorGnomeSpot, doorPlace, doorPlaceState, gnomesComingHome, hallDoorsOf } from '../public/js/door-gnome.js?v=e6e8ded7';
import { PARTY_TEXT } from '../public/js/party-spaces.js?v=d3bbc51d';

const root = join(import.meta.dirname, '..');
const src = (p) => readFileSync(join(root, 'public', p), 'utf8');

describe('names, not ids', () => {
  const engine = { query: (hook, job) => (hook === 'groupHallOwner' && job === '697' ? { owned: true, group: { id: 4, name: 'Bean Counters' } } : null) };
  it('a hall\'s Library, Hall Room and Machine Room are named where others are listed', () => {
    assert.match(groupHallSocialFeature.labelFor('HALLLIB_697', engine).street, /^Bean Counters.*Library$/);
    assert.match(groupHallSocialFeature.labelFor('HALLCLUB_697', engine).street, /Bean Counters/);
    assert.match(groupHallStreetFeature.labelFor('GHALLROOM00697', engine).street, /Bean Counters.*Machine Room/);
    for (const [f, t] of [[groupHallSocialFeature, 'HALLLIB_692'], [groupHallSocialFeature, 'HALLCLUB_692'], [groupHallStreetFeature, 'GHALLROOM00692']]) {
      const { street } = f.labelFor(t, engine);
      assert.doesNotMatch(street, /\d|_/, `${t}: ${street}`);
      assert.match(street, /Hall/);
    }
    assert.equal(groupHallSocialFeature.labelFor('GIF102FDNU11314', engine), null);
    assert.equal(groupHallStreetFeature.labelFor('GIF102FDNU11314', engine), null);
  });
  it('a home with no known address is numbered as you hold it', () => {
    const keys = (...places) => ({ exact: true, homes: places.map((place) => ({ place })) });
    assert.equal(homeName(keys('house', 'apartment:1'), 'apartment:1').label, 'Apartment', 'your only one');
    assert.deepEqual(['apartment', 'apartment:2'].map((p) => homeName(keys('apartment', 'apartment:2'), p).label), ['Apartment 1', 'Apartment 2']);
    assert.equal(homeName(keys('treehouse'), 'treehouse').label, 'Treehouse');
  });
});

describe('a Door where it does nothing', () => {
  it('says so before it is carried anywhere, and says what it is for', () => {
    const js = src('js/features/homes-feature.js');
    assert.match(js, /const noDoor = inside && classTsid === DOOR_CLASS && \(builtToSize\(\) \|\| inLotHome\(\)\);/);
    assert.match(js, /isDoor && builtToSize\(\) \? \{ ok: false, reason: 'size', msg: DOOR_TEXT\.fullSize \}/);
    for (const t of [DOOR_TEXT.fullSize, DOOR_TEXT.tip]) assert.doesNotMatch(t, /[–—]/);
  });
});

describe('an iPad\'s mouse', () => {
  const node = () => { const on = {}; return { on, addEventListener: (t, f) => { (on[t] ||= []).push(f); }, removeEventListener() {}, fire: (t, e) => (on[t] || []).forEach((f) => f(e)) }; };
  const rig = (nav) => {
    const slot = { closest: () => slot, getBoundingClientRect: () => ({ width: 40, height: 40 }), cloneNode: () => null };
    const doc = { ...node(), body: { appendChild() {} }, elementFromPoint: () => slot, documentElement: null, visibilityState: 'visible' };
    let held = null;
    const box = { ...node(), contains: () => true, setPointerCapture: (id) => { held = id; } };
    const lifted = [];
    const off = touchLift(box, { selector: '.x', stackOf: () => ({ cls: 'apple', n: 3 }), onLift: () => lifted.push('up'), onEnd: (s, on) => lifted.push(on ? 'carried' : 'let go'), doc, nav });
    const ev = (more) => ({ pointerType: 'mouse', pointerId: 5, button: 0, target: slot, clientX: 10, clientY: 10, preventDefault() {}, ...more });
    return { box, doc, lifted, ev, off, held: () => held };
  };
  it('picks a stack up after the first few px, and only there', () => {
    assert.equal(iPadLike({ platform: 'MacIntel', maxTouchPoints: 5 }), true);
    assert.equal(iPadLike({ platform: 'MacIntel', maxTouchPoints: 0 }), false);
    const pad = rig({ platform: 'MacIntel', maxTouchPoints: 5 });
    pad.box.fire('pointerdown', pad.ev());
    pad.box.fire('pointermove', pad.ev({ clientX: 12 }));
    assert.deepEqual(pad.lifted, [], 'a click that shakes is a click');
    pad.box.fire('pointermove', pad.ev({ clientX: 30 }));
    assert.deepEqual([pad.lifted, pad.held()], [['up'], 5]);
    pad.doc.fire('pointerup', pad.ev({ clientX: 60 }));
    assert.deepEqual(pad.lifted, ['up', 'carried']);
    pad.off();
    const right = rig({ platform: 'MacIntel', maxTouchPoints: 5 });
    right.box.fire('pointerdown', right.ev({ button: 2 }));
    right.box.fire('pointermove', right.ev({ clientX: 60 }));
    assert.deepEqual(right.lifted, [], 'the right button opens a menu');
    right.off();
    const mac = rig({ platform: 'MacIntel', maxTouchPoints: 0 });
    mac.box.fire('pointerdown', mac.ev());
    mac.box.fire('pointermove', mac.ev({ clientX: 60 }));
    assert.deepEqual(mac.lifted, [], 'a computer keeps the browser\'s own drag');
    mac.off();
  });
});

describe('counts and the party', () => {
  it('the drawer counts you, as the list it opens does', () => {
    assert.match(src('js/ui/social-drawer.js'), /parts\.push\(`\$\{here \+ 1\} here`\);/);
  });
  it('#1963: Party chat has the way back in, the space\'s own button says what it leaves, and names open menus', () => {
    const spaces = src('js/features/party-spaces-feature.js');
    assert.match(spaces, /data-party-leave>Leave Party Space<\/button>/);
    assert.match(spaces, /partySpaceWayIn\(engine\) \{\s*return wayIn\(engine\);/);
    const party = src('js/features/party-feature.js');
    assert.match(party, /engine\.query\?\.\('partySpaceJoin', engine\)/);
    assert.match(party, /engine\.openPlayerMenu\(\{ id: m\.id, name: m\.name/);
    assert.doesNotMatch(PARTY_TEXT.rejoinFrom, /[–—]/);
  });
  it('a trophy case opens while decorating', () => {
    assert.match(src('js/features/homes-feature.js'), /isTrophyCaseClass\(item\.classTsid\) \? \[\{ label: 'Arrange trophies'/);
    assert.match(src('js/features/home-storage-feature.js'), /homeCaseOpen\(uid, engine\) \{\s*return openTrophyCase\(engine, uid\);/);
  });
});

describe('a Garden Gnome on a treehouse porch', () => {
  const dir = join(root, 'public/assets/streets');
  const blocks = readdirSync(dir).filter((f) => /^GTR.*BLOCK1\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((s) => s.quarter?.style === 'treehouse');
  it('every porch has room for one clear of the door, on the boards, and no two share a spot', () => {
    assert.ok(blocks.length >= 9, String(blocks.length));
    for (const s of blocks) {
      const all = [];
      for (const d of hallDoorsOf(s)) {
        const spots = [];
        for (let x = d.x - DOOR_REACH; x <= d.x + DOOR_REACH; x += 3) { const at = doorGnomeSpot(s, d.lot, x); if (at) spots.push(at); }
        assert.ok(spots.length, `${s.label} ${d.lot}: none`);
        for (const at of spots) {
          assert.ok(Math.abs(at.x - d.x) >= d.w / 2 + DOOR_GNOME.doorClear && Math.abs(at.y - d.ground) <= DOOR_GNOME.floorSlope, `${s.label} ${d.lot}: ${JSON.stringify(at)}`);
          for (const l of s.ladders || []) { const lx = l.x - s.bounds.l; const ly = l.y - s.bounds.t; if (at.y > ly - l.h - 40 && at.y < ly + 40) assert.ok(Math.abs(lx - at.x) > l.w / 2 + 30, `${s.label} ${d.lot}: on the vine`); }
        }
        all.push([d.lot, new Set(spots.map((p) => `${p.x},${p.y}`))]);
      }
      for (const [a, A] of all) for (const [b, B] of all) if (a < b) for (const k of A) assert.ok(!B.has(k), `${s.label}: ${a} and ${b}`);
    }
  });
  it('goes by a porch of yours, one each, and comes home when the treehouse goes', () => {
    const s = blocks[0];
    const d = hallDoorsOf(s)[1];
    assert.equal(doorPlaceState(s, { mine: [d.lot], x: d.x + 40, y: d.ground }).lot, d.lot);
    assert.equal(doorPlaceState(s, { mine: [d.lot], taken: [d.lot], x: d.x, y: d.ground }).enabled, false);
    assert.equal(doorPlaceState(s, { mine: [d.lot], x: d.x, y: d.ground + 380 }).enabled, false, 'the ground under it');
    const g = { id: 'g1', place: doorPlace(s.tsid, d.lot) };
    assert.deepEqual(gnomesComingHome([g], [{ street: s.tsid, lot: d.lot }]), []);
    assert.deepEqual(gnomesComingHome([g], []), [g]);
    assert.match(src('js/features/quarter-feature.js'), /\['apartment', 'treehouse', 'model'\]\.flatMap\(\(kind\) => holdingsOfKind\(engine, kind\)\)/, 'the held list has them all, or it would come home at once');
  });
});
