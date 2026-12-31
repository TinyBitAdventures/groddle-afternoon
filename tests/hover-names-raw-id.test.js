/**
 * Release review 2026-12-03: hovering a Gaare Grims puzzle light showed "clickable_broadcaster", the raw class
 * id (street-toys-feature registered its toys with no label, and hoverText fell back to the class id).
 * Each street toy now carries the street's word for it ("Light", "Icicle"), and no hover, Enter chooser tile,
 * menu title or action bar ever shows a raw class id: enter-chooser playerName makes one readable.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RAW_CLASS_ID, buildEnterChoices, hoverText, playerName } from '../public/js/enter-chooser.js?v=c2da94a1';
import { STREET_TOYS } from '../public/js/street-toys.js?v=4a9fbed2';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('no hover shows a raw class id', () => {
  it('a labelled target shows its label; an unlabelled one a readable name, never lowercase_with_underscores', () => {
    assert.equal(hoverText({ classId: 'clickable_broadcaster', label: 'Light' }), 'Light');
    for (const classId of ['clickable_broadcaster', 'npc_mailbox', 'rock_beryl_1', 'apple']) {
      const t = { classId };
      for (const shown of [hoverText(t), playerName(t), buildEnterChoices({ near: [{ target: { ...t, sprite: {} }, distance: 10 }] })[0].label]) {
        assert.doesNotMatch(shown, RAW_CLASS_ID, `${classId} -> ${shown}`);
        assert.doesNotMatch(shown, /^[a-z]/, `${classId} -> ${shown}`);
      }
    }
    assert.equal(playerName({ classId: 'clickable_broadcaster' }), 'Clickable broadcaster');
    assert.equal(hoverText({}), 'interact');
  });

  it('every street toy (Gaare Grims\' lights among them) has a player-facing name', () => {
    for (const [tsid, def] of Object.entries(STREET_TOYS)) {
      for (const toy of def.toys) {
        const name = toy.label || def.label;
        assert.ok(name && !RAW_CLASS_ID.test(name), `${tsid} ${toy.id}`);
      }
    }
    assert.equal(STREET_TOYS.GA512IH5226256P.label, 'Light');
    assert.match(read('public/js/features/street-toys-feature.js'), /label: toy\.label \|\| def\.label \|\| 'Light',/);
  });

  it('no feature registers a world target whose label is a raw class id or empty beside a raw-id class', () => {
    const dir = join(root, 'public/js/features');
    const bad = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      for (const m of src.matchAll(/classId: '([a-z0-9_]+)',\s*\n\s*label: '([^']*)'/g)) {
        if (!m[2] || RAW_CLASS_ID.test(m[2])) bad.push(`${f}: ${m[1]} label '${m[2]}'`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('game.js names targets through playerName where a player reads them', () => {
    const game = read('public/game.js');
    assert.doesNotMatch(game, /textContent = target\.label \|\| target\.classId/);
    assert.match(game, /setMenuTitle\(document, title, playerName\(target\), menuLevelNote\(target\)\);/);
  });
});
