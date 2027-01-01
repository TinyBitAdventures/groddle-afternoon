/**
 * Gaare Grims' light puzzle (Austin 2026-12-03, decision page v092c "gaare": build it as a small extra).
 * The street's five Clickable Broadcasters fired s1..s5 (LA512IH5226256P.xml events): each plays its
 * note (MB_B1, MB_C2, MB_E2, MB_G2, MB_B2) and lights its light; played in order, B C E G B, the code
 * calls solved ("*yawn*"), glow_all and show_ss (the hidden spirit picture and its stems). The
 * broadcasters' places were never archived: ours, one on each light (tools/inventions/inventions.json
 * street-toys-gaare-lights).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGaareState, gaareLight, prepareToyStreet, streetToysFor, toyDecoId } from '../public/js/street-toys.js?v=c384930e';
import { SYNTH_KEY_RECIPES, SYNTH_RECIPES } from '../public/js/synth-sfx.js?v=9244e180';

const root = join(import.meta.dirname, '..');
const street = () => JSON.parse(readFileSync(join(root, 'public/assets/streets/GA512IH5226256P.json'), 'utf8'));

describe('Gaare Grims: five lights, five notes', () => {
  it('B, C, E, G, B in order solves it; a wrong light starts again', () => {
    const st = createGaareState();
    assert.deepEqual(['s1', 's2', 's3', 's4'].map((e) => gaareLight(st, e)), [false, false, false, false]);
    assert.equal(gaareLight(st, 's5'), true);
    assert.deepEqual(st, createGaareState(), 'puzzle_reset after s5');
    for (const e of ['s1', 's2', 's4']) gaareLight(st, e);
    assert.equal(st.st1 || st.st2 || st.st3, false, 'out of order clears every step');
    assert.equal(gaareLight(st, 's5'), false);
    for (const e of ['s1', 's1', 's2', 's3', 's4']) gaareLight(st, e);
    assert.equal(gaareLight(st, 's5'), true, 's1 again only starts over');
    assert.equal(gaareLight(st, 'solved'), false);
  });

  it('each toy stands on its light and fires its event; the street has what they play', () => {
    const def = streetToysFor('LA512IH5226256P');
    assert.equal(def?.name, 'Gaare Grims');
    assert.ok(!def.local, 'shared online across all players on the street (#1783, I761)');
    const s = street();
    assert.deepEqual(prepareToyStreet(s, def).missing, []);
    const decos = new Set(s.layers.flatMap((l) => (l.decos || []).map((d) => d.id)).filter(Boolean));
    def.toys.forEach((toy, i) => {
      assert.ok(decos.has(toyDecoId(toy)), toy.id);
      assert.deepEqual([...toy.events], [`s${i + 1}`]);
      const ev = s.events[`s${i + 1}`];
      assert.ok(ev.some((a) => a.type === 'deco_show' && a.deco === toyDecoId(toy)), `s${i + 1} lights ${toyDecoId(toy)}`);
      assert.match(toy.why, /^Ours/);
    });
    for (const name of ['solved', 'glow_all', 'show_ss']) assert.ok(s.events[name], name);
    assert.ok(s.events.solved.some((a) => a.code?.type === 'activity' && a.code.text === '*yawn*'));
    assert.ok(s.hiddenDecos.includes('streetspirit_test_1345852963516'), 'the spirit picture starts hidden');
  });

  it('each note keeps a pitch of its own as the fallback while its recording loads (report #966: tests/sounds-player-archive-966.test.js)', () => {
    const keys = ['MB_B1', 'MB_C2', 'MB_E2', 'MB_G2', 'MB_B2'];
    const names = keys.map((k) => SYNTH_KEY_RECIPES[k]);
    assert.equal(new Set(names).size, 5);
    for (const n of names) assert.equal(typeof SYNTH_RECIPES[n], 'function', n);
  });

  it('the feature runs the light code locally in solo and through the server online (#1783)', () => {
    const src = readFileSync(join(root, 'public/js/features/street-toys-feature.js'), 'utf8');
    assert.match(src, /def\.script === 'gaare-lights' && gaareLight\(lights, name\)/);
    assert.match(src, /for \(const done of \['solved', 'glow_all', 'show_ss'\]\) locationEventsApi\.fire\(engine, done\);/);
    assert.match(src, /const c = def && !def\.local \? liveClient\(engine\) : null;/);
  });
});
