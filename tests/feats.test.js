/**
 * "The Last Feat" acceptance and GSJS incantation-chain rules.
 * Run: node --test tests/feats.test.js
 */
import assert from 'node:assert/strict';
import { imageSize } from '../tools/image-size.mjs';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  INCANTATION_LINES,
  createFeatState,
  featStatus,
  incantationStepForMessage,
  normalizeFeatSnapshot,
  normalizeFeatState,
  submitIncantation,
} from '../public/js/feats.js?v=ddcc8206';

const publicRoot = join(import.meta.dirname, '..', 'public');

describe('Incantations of Absurdity Feat', () => {
  it('recognizes the three source-authored phrases case-insensitively within chat', () => {
    assert.equal(incantationStepForMessage('This game is absolutely preposterous!'), 1);
    assert.equal(incantationStepForMessage('well, I AGREE WHOLEHEARTEDLY.'), 2);
    assert.equal(incantationStepForMessage('And yet, I will really miss it'), 3);
    assert.equal(incantationStepForMessage('This is ordinary local chat.'), 0);
  });

  it('scores 1, 2, and 3 points for three different Glitches in order', () => {
    const state = createFeatState();
    const first = submitIncantation(state, INCANTATION_LINES[0].phrase, 'Ur', 100);
    const second = submitIncantation(state, INCANTATION_LINES[1].phrase, 'Amp', 200);
    const third = submitIncantation(state, INCANTATION_LINES[2].phrase, 'Bumbishfish', 300);
    assert.deepEqual(
      [first.points, second.points, third.points],
      [1, 2, 3]
    );
    assert.equal(first.firstContribution, true);
    assert.equal(second.firstContribution, false);
    assert.equal(third.chainCompleted, true);
    assert.deepEqual(third.chainParticipants, ['Ur', 'Amp', 'Bumbishfish']);
    assert.deepEqual(featStatus(state), {
      title: "The First Glimmer of the Giants' Awakening",
      totalPoints: 6,
      personalPoints: 1,
      contributions: 1,
      chainsCompleted: 1,
      nextStep: 1,
      currentPoints: 0,
      nextLine: INCANTATION_LINES[0],
      participants: [],
    });
  });

  it('breaks an active chain on unrelated chat or an out-of-order line', () => {
    for (const [message, participant, reason] of [
      ['What a nice tree.', 'Amp', 'other-chat'],
      [INCANTATION_LINES[2].phrase, 'Amp', 'out-of-order'],
      ['Nice weather.', 'Ur', 'other-chat'],
    ]) {
      const state = createFeatState();
      submitIncantation(state, INCANTATION_LINES[0].phrase, 'Ur', 100);
      const result = submitIncantation(state, message, participant, 200);
      assert.equal(result.broken, true, reason);
      assert.equal(result.reason, reason);
      assert.equal(result.activityLine, 'Oops! The incantation chain has been broken!');
      assert.equal(state.nextStep, 1);
      assert.deepEqual(state.participants, []);
    }
  });

  it('does not start or announce a break for ordinary chat without an active chain', () => {
    const state = createFeatState();
    const result = submitIncantation(state, 'Hello, Groddle!', 'Ur');
    assert.equal(result.ok, false);
    assert.equal(result.broken, false);
    assert.equal(result.reason, 'not-incantation');
  });

  it('repairs and persists the durable contribution snapshot without a transient chain leak', () => {
    assert.deepEqual(normalizeFeatState({
      totalPoints: 12.9,
      personalPoints: 3,
      contributions: 1,
      chainsCompleted: 2,
      nextStep: 3,
      participants: ['Amp', 'Amp', 'Bumbishfish', '<bad>'],
      activeSince: 44,
      ignored: true,
    }), {
      featId: 'makeup_feat_redux',
      totalPoints: 12,
      personalPoints: 3,
      contributions: 1,
      chainsCompleted: 2,
      nextStep: 3,
      participants: ['Amp', 'Bumbishfish'],
      activeSince: 44,
    });
    assert.deepEqual(normalizeFeatSnapshot({
      totalPoints: 12,
      personalPoints: 3,
      contributions: 1,
      chainsCompleted: 2,
      nextStep: 3,
      participants: ['Amp', 'Bumbishfish'],
      activeSince: 44,
    }), {
      featId: 'makeup_feat_redux',
      totalPoints: 12,
      personalPoints: 3,
      contributions: 1,
      chainsCompleted: 2,
      nextStep: 1,
      participants: [],
      activeSince: 0,
    });
  });
});

describe('Feat client integration', () => {
  it('ships the recovered client Feat badge and local chat panel wiring', () => {
    const game = readFileSync(join(publicRoot, 'game.js'), 'utf8');
    const html = readFileSync(join(publicRoot, 'play/index.html'), 'utf8');
    const css = readFileSync(join(publicRoot, 'style.css'), 'utf8');
    assert.match(game, /submitIncantation\(featState, text, participant/);
    assert.match(game, /'feats:contributed'/);
    assert.match(game, /badge-icons\.json\?v=catalog-art-3/);
    assert.match(game, /finishAssistedFeatChain/);
    assert.match(game, /updateLocalChatDockPosition/);
    assert.match(html, /id="feat-panel"/);
    assert.match(html, /id="local-chat-input"/);
    assert.match(css, /\.local-chat-dock/);
    assert.match(css, /--pack-live-height/);
    const png = readFileSync(join(publicRoot, 'assets/sprites/feat_badge_small.webp'));
    assert.equal(imageSize(png).w, 30);
    assert.equal(imageSize(png).h, 25);
    const badgeMap = JSON.parse(
      readFileSync(join(publicRoot, 'assets/content/badge-icons.json'), 'utf8')
    );
    assert.equal(badgeMap.feat_first, 'assets/badges/feat_first.webp');
    const badge = readFileSync(join(publicRoot, badgeMap.feat_first));
    assert.equal(imageSize(badge).w, 180);
    assert.equal(imageSize(badge).h, 180);
  });
});

describe('Incantations between real players (multiplayer, 2026-11-11)', () => {
  it('another player\'s lines carry the chain and only your own line scores for you', () => {
    const state = createFeatState();
    assert.equal(submitIncantation(state, 'This game is absolutely preposterous', 'Ada', 1).ok, true);
    const mine = submitIncantation(state, 'I agree wholeheartedly', 'Ur', 2);
    assert.equal(mine.ok, true);
    const last = submitIncantation(state, 'And yet, I will really miss it', 'Bo', 3);
    assert.equal(last.chainCompleted, true);
    assert.deepEqual(last.chainParticipants, ['Ada', 'Ur', 'Bo']);
    assert.equal(state.personalPoints, 2);
    assert.equal(state.totalPoints, 6);
  });

  it('a line from someone who already spoke is ignored and the chain waits (location.js 4527, G656)', () => {
    const state = createFeatState();
    submitIncantation(state, 'This game is absolutely preposterous', 'Ur', 1);
    const again = submitIncantation(state, 'I agree wholeheartedly', 'Ur', 2);
    assert.equal(again.ignored, true);
    assert.equal(again.broken, false);
    assert.equal(again.reason, 'same-participant');
    assert.equal(state.nextStep, 2, 'still waiting for line 2');
    assert.deepEqual(state.participants, ['Ur']);
    assert.equal(submitIncantation(state, 'And yet, I will really miss it', 'Ur', 3).ignored, true);
    // Someone new carries it on, and other chat still breaks it.
    assert.equal(submitIncantation(state, 'I agree wholeheartedly', 'Ada', 4).ok, true);
    assert.equal(submitIncantation(state, 'hmm', 'Bo', 5).reason, 'other-chat');
    assert.equal(state.nextStep, 1);
  });

  it('online your own line reads with your name, and a first contribution that closes a chain still says it is complete', () => {
    const game = readFileSync(join(publicRoot, 'game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function featSpeakerName('), game.indexOf('function sayLocalChat('));
    assert.match(fn, /return name === 'Ur' \? features\.query\('playerChatName', engine\) \|\| 'Ur' : name;/);
    assert.match(fn, /result\.activityLine\.replace\(\/\^Ur \/, `\$\{featSpeakerName\('Ur'\)\} `\)/);
    assert.match(fn, /\n    \}\n[^\n]*\n    if \(result\.chainCompleted\) \{\s*toast\(`Chain complete! \$\{result\.chainParticipants\.map\(featSpeakerName\)/);
    assert.ok(!fn.includes('} else if (result.chainCompleted)'), 'not hidden behind the first contribution');
  });

  it('the realtime feature hands other players\' Local lines to the chain', () => {
    const realtime = readFileSync(join(publicRoot, 'js', 'features', 'realtime-feature.js'), 'utf8');
    assert.match(realtime, /\(engine\.hearLocal \|\| engine\.chatLine\)\?\.\(name, text/);
    const game = readFileSync(join(publicRoot, 'game.js'), 'utf8');
    assert.match(game, /function hearLocalChat\([^)]*\) \{[\s\S]{0,600}runIncantation\(oneLine\(text\), participant\)/);
    assert.match(game, /function runIncantation\(text, participant\) \{[\s\S]{0,300}submitIncantation\(featState, text, participant/);
  });
});

describe('the repeat-line hint (G656)', () => {
  it('your own ignored line shows the hint once a session', () => {
    const game = readFileSync(join(publicRoot, 'game.js'), 'utf8');
    assert.match(game, /if \(result\.ignored && participant === 'Ur'\) featRepeatHint\(\);/);
    assert.match(game, /const FEAT_REPEAT_HINT = 'The next line needs someone else on this street\.';/);
    const fn = game.slice(game.indexOf('function featRepeatHint('), game.indexOf('function sayLocalChat('));
    assert.match(fn, /if \(featRepeatHinted\) return;\s*featRepeatHinted = true;\s*toast\(FEAT_REPEAT_HINT/);
  });
});
