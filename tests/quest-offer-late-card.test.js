/**
 * A Magic Rock quest card that waits behind another (game.js holdScriptedDialog, an award) still takes its yes
 * when it finally shows. Make It Yours and Hall Monitor dropped a late Accept: the offer counted as closed the
 * first tick the card was not up yet (found building Finding Your Way, 2026-12-19).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAKE_IT_YOURS_DEF, MAKE_IT_YOURS_QUEST } from '../public/js/make-it-yours-quest.js?v=a71884d8';
import { questOpensAt } from '../public/js/quest-schedule.js?v=12be9cf7';
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=bbd80ba1';
import { createQuestState } from '../public/js/quests.js?v=29544bb0';
import { makeItYoursFeature } from '../public/js/features/make-it-yours-feature.js?v=ae07cff3';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const OWN = Object.freeze({ inHome: true, owned: true, place: 'house', room: 'interior' });
const OPEN_NOW = (questOpensAt(MAKE_IT_YOURS_QUEST) || Date.UTC(2027, 0, 1)) + 1;

let realNow;
let clock = 1_000_000;
before(async () => {
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
  const cat = getQuestCatalog();
  if (!cat[MAKE_IT_YOURS_QUEST]) cat[MAKE_IT_YOURS_QUEST] = JSON.parse(JSON.stringify(MAKE_IT_YOURS_DEF));
  realNow = performance.now;
  performance.now = () => clock;
});
after(() => { performance.now = realNow; });

describe('a late quest card', () => {
  it('Make It Yours: a card held behind an award is not dropped, and its Accept takes the quest', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: OPEN_NOW });
    const eng = {
      questState: createQuestState(),
      cards: [],
      dialogOpen: false,
      homeContext: () => OWN,
      param: () => null,
      questOffersHeld: () => false,
      questDialogueOpen: () => eng.dialogOpen,
      offerQuestDialogue: (card) => { eng.cards.push(card); }, // held: not up yet
      achievement() {},
      setData() {},
      save() {},
      pushActivity() {},
      updateHud() {},
    };
    const tick = (ms = 300) => { clock += ms; makeItYoursFeature.onTick(ms, Date.now(), eng); };
    makeItYoursFeature.init(eng);
    tick(); tick(25_000); tick();
    assert.equal(eng.cards.length, 1, 'offered once');
    tick(5_000); tick();
    assert.equal(eng.cards.length, 1, 'not asked twice while it waits');
    eng.dialogOpen = true;
    tick();
    eng.cards[0].onAccept();
    assert.ok(eng.questState.active[MAKE_IT_YOURS_QUEST], 'taken');
  });

  it('Hall Monitor keeps the same rule: answered once, and a card waiting to show is not closed', () => {
    const src = readFileSync(join(PUBLIC, 'js/features/hall-tour-feature.js'), 'utf8');
    assert.match(src, /let answered = false;\n\s+const done = \(accepted\) => \{\n\s+if \(answered\) return;/);
    assert.match(src, /if \(engine\.questDialogueOpen\?\.\(\)\) offerSeen = true;\n\s+else if \(offerSeen \|\| performance\.now\(\) - offerSince > OFFER_HELD_MS\)/);
  });
});
