/** I1417: the free re-deal of the day and a costly upgrade ask first, in the original words (ImgCardUI.as 229-234, 480; ImaginationRedealUI.as 74-97). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASK_COST, REDEAL_ASK, upgradeAsk } from '../public/js/features/imagination-feature.js?v=5e5e433c';

const src = readFileSync(new URL('../public/js/features/imagination-feature.js', import.meta.url), 'utf8');
const body = (name) => src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`))[0];

describe('a question before a re-deal and a costly upgrade (I1417)', () => {
  it('asks from 1,000 iMG up, in the original words', () => {
    assert.equal(ASK_COST, 1000);
    assert.equal(upgradeAsk({ cost: 999 }, 'Sharper Blades'), null);
    assert.equal(upgradeAsk(null, ''), null);
    assert.deepEqual(upgradeAsk({ cost: 1000 }, 'Stack Up'), { title: 'Please Confirm!', text: 'Are you sure you want to get the Stack Up upgrade?', yes: 'Yes, upgrade me!', no: 'Nevermind' });
    assert.deepEqual([REDEAL_ASK.title, REDEAL_ASK.yes, REDEAL_ASK.no], ['Re-deal?', 'Yes, re-deal!', 'Nevermind']);
    assert.match(REDEAL_ASK.text, /^Are you sure you want to re-deal\?/);
  });

  it('every press of the player goes through the question, and only a yes does it', () => {
    assert.match(body('onPanelClick'), /askBuy\(Number\(buy\.dataset\.buy\)\)/);
    assert.match(body('onPanelClick'), /askRedeal\(\)/);
    assert.match(body('onKeyDown'), /askBuy\(flipped\)/);
    for (const fn of ['onPanelClick', 'onKeyDown']) assert.doesNotMatch(body(fn), /\b(buySlot|freeRedeal)\(/, fn);
    assert.match(body('ask'), /if \(v === true\) onYes\(\)/);
    assert.match(body('ask'), /quest-dialogue-cancel'\)\?\.focus/, 'the focus starts on Nevermind');
  });

  it('buys only the card it asked about, and skips the question when nothing would happen', () => {
    assert.match(body('askBuy'), /if \(state\.hand\[slot\] === card\) buySlot\(slot, engine\)/);
    assert.match(body('askRedeal'), /if \(!canFreeReshuffle\(state, dayKey\(\)\)\) freeRedeal\(engine\)/);
  });

  it('the question has the keys while it is up', () => {
    assert.match(body('onKeyDown'), /if \(askCard\(\)\?\.hidden === false\) return;/);
  });
});
