/**
 * Report #1630: what one player does to another (the Emotional Bear's emotes, the Plank, Bestow) says
 * who did it in Local chat, on both sides, as Glitch did.
 *
 * Glitch: the doer's pc.sendActivity("You hugged X. Energy -5, Mood +2") (items/emotional_bear.js 112)
 * and the target's vp_overlay msg ("X hugged you! Mood +2", 104) both went to the growl and to the
 * Local Chat pane (glitch-client NCMsgHandler.as 1926-1952 do_ACTIVITY, AnnouncementController.as
 * 966-971, RightSideManager.as 143, 439-457 activityChat -> chatUpdate(ChatArea.NAME_LOCAL ...)).
 * Random Kindness: the target's sendActivity (random_kindness.js 301, 308) and the giver's
 * buildVerbMessage (316-317). Bystanders got nothing (sendActivity is the one player's).
 * The remake showed them as a notice and an Activity log line only; the modern skin's Local tab had none.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

import { VERB_TEXT } from '../public/js/player-verbs-mp.js?v=679277c4';
import { playerVerbsMpFeature } from '../public/js/features/player-verbs-mp-feature.js?v=cf46e432';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=a2436346';
import { createQuestState } from '../public/js/quests.js?v=cf81edba';

const ROOT = join(import.meta.dirname, '..');
const bear = readFileSync(join(ROOT, '../glitch-GameServerJS/items/emotional_bear.js'), 'utf8');
const kindness = readFileSync(join(ROOT, '../glitch-GameServerJS/items/random_kindness.js'), 'utf8');

before(async () => {
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
});

function fakeClient(me = 1) {
  const listeners = new Map();
  const sent = [];
  return {
    me: { id: me, name: 'Ada' },
    state: 'online',
    players: [{ id: 2, name: 'Bo', x: 10, y: 0 }],
    sent,
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload) { sent.push([kind, payload]); return true; },
  };
}

function fakeEngine(client, social) {
  const log = { activity: [], toasts: [], local: [] };
  return {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'GA5A',
    player: { x: 0, y: 0 },
    pc: { energy: 100, mood: 50, maxEnergy: 100, maxMood: 100, xp: 0, imagination: 0, currants: 0, level: 12 },
    inv: { emotional_bear: 1, plank: 1, random_kindness: 1 },
    questState: createQuestState(),
    log,
    social,
    query(hook) { return hook === 'realtimeClient' ? client : null; },
    pushActivity(text) { log.activity.push(text); },
    toast(text) { log.toasts.push(text); },
    setData() {},
    playSound() {},
    floatText() {},
    achievement() {},
    featsIncrement() { return 1; },
    hasBuff: () => false,
    activeBuffIds: () => [],
    emotionalBearUpgrades: () => ['kiss'],
    targetVerbs: () => [],
    updateHud() {},
    refreshPack() {},
    save() {},
  };
}

describe('#1630 player-to-player verb lines reach Local chat', () => {
  const local = [];
  const social = { push(id, line) { if (id !== 'local') return false; local.push(line); return true; } };
  const client = fakeClient(1);
  const engine = fakeEngine(client, social);

  it('holds the source lines', () => {
    assert.match(bear, /linkifyPlayer\(pc\)\+' hugged you! Mood \+2'/);
    assert.match(bear, /pc\.sendActivity\("You hugged "\+linkifyPlayer\(target\)\+"\. Energy -5, Mood \+2"\)/);
    assert.match(kindness, /target\.sendActivity\(pc\.label\+' bestowed Random Kindness on you\. \+'\+mood\+' mood'\)/);
  });

  it('the target sees who hugged them in Local', () => {
    playerVerbsMpFeature.init(engine);
    playerVerbsMpFeature.restore(null, engine);
    playerVerbsMpFeature.onTick(16, 1000, engine);
    client.msg({ t: 'verb_got', verb: 'hug', id: 'v-1', from: { id: 2, name: 'Bo' } });
    assert.equal(engine.log.toasts.at(-1), 'Bo hugged you! Mood +2');
    assert.deepEqual(local.at(-1), { note: true, text: 'Bo hugged you! Mood +2' });
  });

  it('the doer gets the confirmation in Local', () => {
    playerVerbsMpFeature.runVerbOverride({ classId: 'pc_remote', playerId: 2, label: 'Bo' }, 'pverb_hug', engine);
    const [, payload] = client.sent.find(([k]) => k === 'verb_do');
    client.msg({ t: 'verb_done', verb: 'hug', ref: payload.ref, status: 'ok', id: 'v-2', to: { id: 2, name: 'Bo' } });
    assert.deepEqual(local.at(-1), { note: true, text: VERB_TEXT.hugged('Bo') });
  });

  it('Random Kindness says who bestowed it, and the giver hears what landed', () => {
    engine.pc.mood = 10;
    engine.pc.energy = 80;
    client.msg({ t: 'verb_got', verb: 'bestow', id: 'v-3', from: { id: 2, name: 'Bo' } });
    assert.deepEqual(local.at(-1), { note: true, text: 'Bo bestowed Random Kindness on you. +50 mood' });
    client.msg({ t: 'verb_landed', verb: 'bestow', id: 'v-4', to: { id: 2, name: 'Bo' }, stat: 'energy', n: 20 });
    assert.deepEqual(local.at(-1), { note: true, text: 'You bestowed Bo with a Random Kindness. They gain 20 energy.' });
  });

  it('without a drawer (no Local tab) the notice and Activity line still come', () => {
    const before = local.length;
    engine.social = null;
    client.msg({ t: 'verb_got', verb: 'high_five', id: 'v-5', from: { id: 2, name: 'Bo' } });
    assert.equal(engine.log.activity.at(-1), 'Bo high fived you! Mood +10');
    assert.equal(local.length, before);
    engine.social = social;
  });
});
