/**
 * I503 (montuos & kevbob) + N1: Imagination Upgrade Cards — Pin 1 Card intact,
 * Hide option removed so deck rarity stays fair and legacy saves restore hidden cards.
 * Run: node --test tests/imagination-pin-hide-i503.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as imagination from '../public/js/imagination.js?v=e6e123db';

const {
  HAND_SIZE,
  buildDeck,
  createImaginationState,
  dealHand,
  normalizeImaginationState,
  purchaseCard,
  reshuffleHand,
  resolvePinnedSlot,
  togglePinCard,
} = imagination;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const featureSrc = readFileSync(join(root, 'public/js/features/imagination-feature.js'), 'utf8');
const styleSrc = readFileSync(join(root, 'public/style.css'), 'utf8');

function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const TEST_POOL = ['jump_1', 'animalkinship_1', 'energy_tank', 'brain_capacity', 'quoin_multiplier', 'keepable_reshuffle'];
function makeCtx(owned = []) {
  return {
    level: 20,
    owned,
    learned: ['animalkinship_1'],
    achievements: [],
    questsDone: [],
    maxEnergy: 100,
    quoinMultiplier: 1,
    brainCapacity: 20,
    offerable: (id) => TEST_POOL.includes(id),
  };
}

describe('I503 Imagination Upgrade Cards: Pin 1 Card', () => {
  it('pins at most 1 card, moves pin when pinning another, unpins on second toggle, and keeps pinned card across reshuffles', () => {
    const state = createImaginationState();
    const ctx = makeCtx([]);
    dealHand(state, ctx, seeded(7));
    assert.equal(state.hand.filter(Boolean).length, HAND_SIZE);

    const slot1Card = { ...state.hand[1] };
    const slot0Card = { ...state.hand[0] };

    // Pin slot 1
    const p1 = togglePinCard(state, 1);
    assert.deepEqual(p1, { ok: true, pinned: true, id: slot1Card.class_tsid });
    assert.equal(state.pinnedUpgradeId, slot1Card.class_tsid);

    // Pinning slot 0 moves the pin (max 1 pinned at a time)
    if (slot0Card.class_tsid !== slot1Card.class_tsid) {
      const p0 = togglePinCard(state, 0);
      assert.deepEqual(p0, { ok: true, pinned: true, id: slot0Card.class_tsid });
      assert.equal(state.pinnedUpgradeId, slot0Card.class_tsid);
      // Pin slot 1 again
      togglePinCard(state, 1);
    }

    // Reshuffle keeps slot 1 pinned in place with exact card details
    const r = reshuffleHand(state, ctx, { dayKey: 'day-1', free: true, rng: seeded(99) });
    assert.equal(r.ok, true);
    assert.equal(r.pinnedSlot, 1);
    assert.deepEqual(state.hand[1], slot1Card, 'pinned card stayed in its exact slot with exact cost/amount');
    assert.equal(state.pinnedUpgradeId, slot1Card.class_tsid);

    // Reshuffle with a Reshuffle Card (free: false) also preserves the pinned slot
    const r2 = reshuffleHand(state, ctx, { free: false, rng: seeded(123) });
    assert.equal(r2.ok, true);
    assert.equal(r2.pinnedSlot, 1);
    assert.deepEqual(state.hand[1], slot1Card);

    // Unpin clears pinnedUpgradeId
    const u = togglePinCard(state, 1);
    assert.deepEqual(u, { ok: true, pinned: false, id: slot1Card.class_tsid });
    assert.equal(state.pinnedUpgradeId, null);
  });

  it('buying the pinned card clears pinnedUpgradeId', () => {
    const state = createImaginationState();
    const owned = [];
    const ctx = makeCtx(owned);
    dealHand(state, ctx, seeded(12));

    const pinned = state.hand[0];
    togglePinCard(state, 0);
    assert.equal(state.pinnedUpgradeId, pinned.class_tsid);

    const wallet = { imagination: 999_999 };
    const res = purchaseCard(state, owned, wallet, 0, ctx, { rng: seeded(13) });
    assert.equal(res.ok, true);
    assert.equal(state.pinnedUpgradeId, null, 'buying pinned card clears pin');
    assert.equal(state.pinnedSlot, null, 'buying pinned card clears pinnedSlot');
  });

  it('keeps the pin on the exact slot when duplicate repeatable cards share a class_tsid (e.g. +20 and +50 Energy Tank)', () => {
    const state = createImaginationState();
    const energyOnlyCtx = {
      ...makeCtx([]),
      offerable: (id) => id === 'energy_tank',
    };
    state.hand = [
      { class_tsid: 'jump_1', amount: 0, cost: 100 },
      { class_tsid: 'keepable_reshuffle', amount: 0, cost: 200 },
      { class_tsid: 'energy_tank', amount: 50, cost: 2500 },
    ];

    // Pin +50 Energy Tank in slot 2
    const pin50 = togglePinCard(state, 2);
    assert.deepEqual(pin50, { ok: true, pinned: true, id: 'energy_tank' });
    assert.equal(state.pinnedSlot, 2);
    assert.equal(resolvePinnedSlot(state), 2);

    // Reshuffle deals other Energy Tank cards into slots 0 & 1 (same class_tsid: 'energy_tank')
    const r1 = reshuffleHand(state, energyOnlyCtx, { dayKey: 'day-2', free: true, rng: seeded(42) });
    assert.equal(r1.ok, true);
    assert.equal(r1.pinnedSlot, 2);
    assert.equal(state.hand[2].amount, 50, '+50 stayed in slot 2');
    assert.equal(state.hand[0].class_tsid, 'energy_tank', 'slot 0 also rolled energy_tank');
    assert.equal(resolvePinnedSlot(state), 2, 'pin stays on slot 2 (+50), does not jump to slot 0');

    // Pinning slot 0 (+20) moves the pin to slot 0; pinning slot 2 (+50) moves it back to slot 2
    state.hand[0] = { class_tsid: 'energy_tank', amount: 20, cost: 1000 };
    const pin20 = togglePinCard(state, 0);
    assert.deepEqual(pin20, { ok: true, pinned: true, id: 'energy_tank' });
    assert.equal(resolvePinnedSlot(state), 0);

    const repin50 = togglePinCard(state, 2);
    assert.deepEqual(repin50, { ok: true, pinned: true, id: 'energy_tank' });
    assert.equal(resolvePinnedSlot(state), 2, 'clicking Pin under +50 pins +50 instead of toggling +20');

    // Save/restore keeps slot 2 pinned even with another energy_tank in slot 0
    const restored = normalizeImaginationState(JSON.parse(JSON.stringify(state)));
    assert.equal(restored.pinnedSlot, 2);
    assert.equal(resolvePinnedSlot(restored), 2);

    // Buying the UNPINNED +20 in slot 0 keeps the +50 in slot 2 pinned
    const owned = [];
    const wallet = { imagination: 5000 };
    const buy20 = purchaseCard(state, owned, wallet, 0, energyOnlyCtx, { rng: seeded(9) });
    assert.equal(buy20.ok, true);
    assert.equal(resolvePinnedSlot(state), 2, 'buying unpinned duplicate keeps +50 pinned');
    assert.equal(state.hand[2].amount, 50);

    // Second reshuffle still keeps +50 in slot 2
    const r2 = reshuffleHand(state, energyOnlyCtx, { free: false, rng: seeded(101) });
    assert.equal(r2.pinnedSlot, 2);
    assert.equal(state.hand[2].amount, 50);
  });
});

describe('N1 Imagination Upgrade Cards: Hide option removed', () => {
  it('removes hideUpgradeCard, unhideUpgradeCard, and hiddenUpgradeList exports', () => {
    assert.equal('hideUpgradeCard' in imagination, false);
    assert.equal('unhideUpgradeCard' in imagination, false);
    assert.equal('hiddenUpgradeList' in imagination, false);
  });

  it('normalizes legacy saves with hiddenUpgradeIds cleanly to [] and keeps all cards eligible in buildDeck/dealHand/reshuffleHand', () => {
    const state = createImaginationState();
    const ctx = makeCtx([]);
    dealHand(state, ctx, seeded(77));
    const pinnedId = state.hand[0].class_tsid;
    const hideId = state.hand[1].class_tsid === pinnedId ? state.hand[2].class_tsid : state.hand[1].class_tsid;
    togglePinCard(state, 0);

    const legacy = { ...JSON.parse(JSON.stringify(state)), hiddenUpgradeIds: [hideId, pinnedId, 'jump_1', 'not_a_real_card'] };
    const restored = normalizeImaginationState(legacy);
    assert.deepEqual(restored.hiddenUpgradeIds, [], 'legacy hiddenUpgradeIds always cleared');
    assert.equal(restored.pinnedUpgradeId, pinnedId, 'pinned card preserved');

    // Even if a caller passes hidden in ctx or state.hiddenUpgradeIds directly, deck and dealHand never filter cards out
    const deckAll = buildDeck(ctx);
    const deckWithHidden = buildDeck({ ...ctx, hidden: ['jump_1', 'keepable_reshuffle'] });
    assert.equal(deckWithHidden.length, deckAll.length);
    assert.ok(deckWithHidden.some((c) => c.class_tsid === 'jump_1'));

    const tinyCtx = {
      ...makeCtx([]),
      offerable: (id) => id === 'jump_1' || id === 'keepable_reshuffle',
    };
    const dirtyState = createImaginationState();
    dirtyState.hiddenUpgradeIds = ['jump_1', 'keepable_reshuffle'];
    dealHand(dirtyState, tinyCtx, seeded(3));
    assert.ok(dirtyState.hand.some((c) => c?.class_tsid === 'jump_1'), 'dealHand ignores hiddenUpgradeIds');
    reshuffleHand(dirtyState, tinyCtx, { free: false, rng: seeded(5) });
    assert.ok(dirtyState.hand.some((c) => c?.class_tsid === 'jump_1'), 'reshuffleHand ignores hiddenUpgradeIds');
  });

  it('keeps Pin UI/CSS in imagination-feature.js and style.css while removing all Hide UI/CSS', () => {
    assert.match(featureSrc, /data-img-pin|imgPin/);
    assert.doesNotMatch(featureSrc, /data-img-hide|imgHide|hideSlot|hideUpgradeCard/);
    assert.doesNotMatch(featureSrc, /data-img-unhide|imgUnhide|unhideCard|unhideUpgradeCard/);
    assert.doesNotMatch(featureSrc, /hiddenCardsBlock|hiddenOpen|img-hidden-badge|\.img-hidden\b|\.img-unhide\b/);

    assert.match(styleSrc, /\[data-ui="modern"\] #imagination-panel \.img-card\.pinned \.img-face/);
    assert.doesNotMatch(styleSrc, /#imagination-panel \.img-hidden\b/);
    assert.doesNotMatch(styleSrc, /#imagination-panel \.img-unhide\b/);

    const uiStrings = featureSrc.match(/(?:Pinned|Unpinned)[^`\n'"]*/g) || [];
    for (const s of uiStrings) assert.ok(!/[—–]/.test(s), `unexpected dash in UI string: ${s}`);
  });
});

describe('I1418: the hand lies fanned, a push pin on each card', () => {
  const src = readFileSync(new URL('../public/js/features/imagination-feature.js', import.meta.url), 'utf8');

  it('the outer cards lean and sit lower; the open one stands straight and the others fade', () => {
    assert.match(src, /\.img-slot:first-child:not\(:last-child\)\{--lean:-7deg;--drop:14px\}/);
    assert.match(src, /\.img-slot:last-child:not\(:first-child\)\{--lean:7deg;--drop:14px\}/);
    assert.match(src, /\.img-slot\.is-open\{--lean:0deg;/);
    assert.match(src, /\.img-slot:not\(\.is-open\)\{opacity:\.5\}/);
    assert.match(src, /prefers-reduced-motion:reduce\)\{\.img-slot,/);
  });

  it('the pin is a button with a name and a state, 44 px to press, drawn by us in three looks', () => {
    assert.match(src, /class: 'img-pin', dataset: \{ imgPin: String\(slot\) \}, 'aria-pressed': String\(pinned\), 'aria-label':/);
    assert.match(src, /\.img-pin\{[^}]*width:44px;height:44px/);
    for (const look of ['loose', 'over', 'in']) assert.match(readFileSync(new URL(`../public/assets/imagination/ui/pin-${look}.svg`, import.meta.url), 'utf8'), /own drawing \(I1418\), CC0/);
  });
});
