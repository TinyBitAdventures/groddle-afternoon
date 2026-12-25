import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isWholeArtifact, MUSEUM_COPY } from '../public/js/artifacts.js?v=d42f7c62';
import { artifactsFeature } from '../public/js/features/artifacts-feature.js?v=9b99d53a';
import { bookFromSite, notesFromBook } from '../public/js/books.js?v=86e602b5';
import { noteWriteVerb } from '../public/js/street-furniture.js?v=a6402d5c';
import { HARVEST_BONUS_ROLLS, economyTable } from '../tools/build-economy.mjs';

describe('#1458: Group Library takeShelved passes player id so unbound pages stay editable', () => {
  it('hall-library-feature.js passes realtimeClient.me.id to bookFromSite on take', () => {
    const src = readFileSync(new URL('../public/js/features/hall-library-feature.js', import.meta.url), 'utf8');
    const takeFn = src.slice(src.indexOf('async function takeShelved('), src.indexOf('function pickToShelve('));
    assert.doesNotMatch(takeFn, /bookFromSite\(out\.book,\s*0\)/, 'must not hardcode 0');
    assert.match(takeFn, /bookFromSite\(out\.book,\s*me\)/, 'must pass player id');
  });

  it('bookFromSite(site, me) -> notesFromBook keeps author pages editable with Write on', () => {
    const siteBook = {
      key: 'bk-1458',
      title: 'Historical Chronicles',
      pages: [
        { title: 'Page 1', body: 'My own page with a typo.', author: { id: 54, name: 'flask' } },
        { title: 'Page 2', body: 'Another author page.', author: { id: 99, name: 'Osprey' } },
      ],
    };
    const book = bookFromSite(siteBook, 54);
    const notes = notesFromBook(book);
    const penCtx = { learned: ['penpersonship_1'], quillWorking: true };
    assert.equal(notes[0].lastEditor, 'player');
    assert.equal(noteWriteVerb(notes[0], penCtx)?.id, 'write_on');
    assert.equal(notes[1].lastEditor, 'player:99');
    assert.equal(noteWriteVerb(notes[1], penCtx), null);
  });
});

describe('#1408 follow-up: Musicblocks and SWFs allow 15/day harvest bonus rolls in economy.json', () => {
  it('raises daily cap for musicblock_* and swf_* to HARVEST_BONUS_ROLLS (15)', async () => {
    const table = await economyTable();
    assert.equal(HARVEST_BONUS_ROLLS, 15);
    assert.equal(table.items.musicblock_d_blue_03.cap, 15);
    assert.equal(table.items.musicblock_x_shiny_05.cap, 15);
    assert.equal(table.items.swf_2.cap, 15);
  });
});

describe('#1460: Donate whole assembled artifacts to the Archaeological Museum', () => {
  it('identifies all ten assembled artifacts and rejects pieces and unrelated items', () => {
    assert.equal(isWholeArtifact('artifact_platinumium_spork'), true);
    assert.equal(isWholeArtifact('artifact_chicken_brick'), true);
    assert.equal(isWholeArtifact('artifact_platinumium_spork_piece1'), false);
    assert.equal(isWholeArtifact('apple'), false);
  });

  it('offers Donate to Archaeological Museum on whole artifacts and removes them cleanly', () => {
    const notes = [];
    let refreshed = 0;
    let saved = 0;
    const engine = {
      inv: { artifact_platinumium_spork: 2 },
      toast: (m) => notes.push(m),
      pushActivity: () => {},
      refreshPack: () => { refreshed += 1; },
      save: () => { saved += 1; },
      setData: () => {},
    };
    const verbs = artifactsFeature.packVerbs('artifact_platinumium_spork', engine, { stackCount: 1 });
    assert.equal(verbs.length, 1);
    assert.equal(verbs[0].id, 'donate:1');
    assert.equal(verbs[0].label, MUSEUM_COPY.label);
    assert.equal(verbs[0].enabled, true);

    assert.equal(artifactsFeature.runPackVerb('artifact_platinumium_spork', 'donate:1', engine), true);
    assert.equal(engine.inv.artifact_platinumium_spork, 1);
    assert.equal(refreshed, 1);
    assert.equal(saved, 1);
    assert.ok(notes.some((m) => /museum|artifactologist|thank/i.test(m)));
  });
});
