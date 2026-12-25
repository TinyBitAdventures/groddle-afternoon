/**
 * /code (lane devlook, Austin 2026-12-12: "The /code command put my avatar in sit mode with a laptop out and
 * coding happening"; inventions code-command): the team's laptop sit.
 * - team only: the site's word (groddle/v1/me team in the boot data); anyone else, and solo, gets the
 *   ordinary "Unknown command" (slashPlan answers null), and it is never listed;
 * - it is the ground sit with its own seat id, so the seat message tells the street (f "code") and everyone
 *   there draws the laptop on that Glitch, facing its way;
 * - up like any sit: a walk, a jump, /stand or /code again takes the laptop away.
 * js/code-mode.js, features/code-mode-feature.js, js/slash-commands.js, features/seats-feature.js.
 *
 * Run: node --test tests/code-command-devlook.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, fakePixi } from './fake-scene.js';
import { COMMAND_HELP, SLASH_TEXT, TEAM_COMMANDS, commandHelpLines, slashPlan, unknownLine } from '../public/js/slash-commands.js?v=1c51f55a';
import { CODE_ART, CODE_FX, CODE_SEAT_ID, codeAllowed, codeFxAt, codeFxStep, codeGlowAlpha, codePlan, codeSeat, isCodeSeat } from '../public/js/code-mode.js?v=325ac1f4';
import { GROUND_POSE, SIT_LIE_TEXT } from '../public/js/sit-lie.js?v=0f1706e3';
import { codeModeFeature, _resetCodeMode, _setCodeArt } from '../public/js/features/code-mode-feature.js?v=94a17236';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=f2a4d9bf';
import { slashContext } from '../public/js/features/slash-commands-feature.js?v=0b68adb7';
import { ADMIN_ONLY, guideCommands } from '../tools/encyclopedia/commands.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const LOCAL = { hostname: 'groddle.localhost' };
const HOSTED = { hostname: 'groddleafternoon.com' };

/** A client as seats-feature uses it: on(kind, fn), send(kind, body), the street it is on. */
function fakeClient() {
  const handlers = {};
  const sent = [];
  return {
    street: 'GA5101HF7F429V5',
    sent,
    on(kind, fn) { (handlers[kind] ||= []).push(fn); },
    send(kind, body) { sent.push([kind, body]); return true; },
    emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
  };
}

/** An engine with the seat calls game.js gives (seatPlayer, standPlayer, playerSeat, seatBody). */
function fakeEngine({ mode = 'multiplayer', team = true, params = {}, client = null, remotes = {} } = {}) {
  const data = {};
  const toasts = [];
  const seats = { now: null, history: [] };
  const player = new Display();
  Object.assign(player, { x: 400, y: 600, facing: 'right', zIndex: 50 });
  const entityLayer = new Display();
  const boot = mode === 'multiplayer' ? { team } : undefined;
  globalThis.GRODDLE_MP_BOOT = boot;
  const engine = {
    mode, started: true, PIXI: fakePixi, player, entityLayer, streetTsid: 'GA5101HF7F429V5',
    param: (k) => params[k] ?? null,
    setData: (k, v) => { data[k] = v; },
    toast: (t) => toasts.push(t),
    seatPlayer: (at) => { seats.now = { ...at, since: 1 }; seats.history.push(['sit', at]); seatsFeature.seatChanged({ active: true, ...at }, engine); return true; },
    standPlayer: (how) => { if (!seats.now) return false; seats.now = null; seats.history.push(['stand', how]); seatsFeature.seatChanged({ active: false, how }, engine); return true; },
    playerSeat: () => (seats.now ? { ...seats.now } : null),
    seatBody: () => ({ onGround: true, climbing: false, water: false, moving: false, acting: false }),
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'remoteAvatar') return remotes[args[0]] || null;
      if (hook === 'remoteSeatsNow') return seatsFeature.remoteSeatsNow();
      if (hook === 'codeCommand') return codeModeFeature.codeCommand(engine);
      return null;
    },
  };
  return { engine, data, toasts, seats };
}

const fakeArt = () => ({ open: { name: 'open' }, closed: { name: 'closed' }, bug: { name: 'bug' }, glyphs: Object.fromEntries(CODE_ART.glyphs.map((g) => [g, { name: g }])) });
const laptopsUnder = (parent) => parent.children.filter((c) => c.label === 'code-laptop');

beforeEach(() => {
  _resetCodeMode();
  seatsFeature.onStreetClear({ setData() {}, entityLayer: new Display(), playerSeat: () => null, query: () => null });
  delete globalThis.GRODDLE_MP_BOOT;
});

describe('team only: the site decides, everyone else gets Unknown command', () => {
  it('slashPlan: /code is unknown (null) without the team, a laptop sit with it', () => {
    assert.equal(slashPlan('/code', {}), null);
    assert.equal(slashPlan('/code', { team: false }), null);
    assert.equal(slashPlan('/code', { team: 'yes' }), null, 'only true');
    assert.deepEqual(slashPlan('/code', { team: true }), { command: '/code', code: true });
    assert.deepEqual(slashPlan('/code', { team: true, dead: true }), { command: '/code', say: SLASH_TEXT.dead });
    assert.deepEqual(slashPlan('/code', { team: true, busy: true }), { command: '/code', say: SLASH_TEXT.busy });
    assert.equal(unknownLine('/code'), 'Unknown command: /code');
  });

  it('codeAllowed: online the boot data\'s team/testerLab/admin; solo never, except local ?teamlook=1 or ?qa=testerlab', () => {
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { team: true }), true);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { testerLab: true }), true);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { admin: true }), true);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, { team: false, testerLab: false }), false);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, {}), false);
    assert.equal(codeAllowed({ mode: 'multiplayer' }, undefined), false);
    assert.equal(codeAllowed({ mode: 'multiplayer', param: () => '1' }, {}, LOCAL), false, 'the preview is solo only');
    assert.equal(codeAllowed({ mode: 'solo', param: () => null }, undefined, LOCAL), false);
    assert.equal(codeAllowed({ mode: 'solo', param: (k) => (k === 'teamlook' ? '1' : null) }, undefined, LOCAL), true);
    assert.equal(codeAllowed({ mode: 'solo', param: (k) => (k === 'qa' ? 'testerlab' : null) }, undefined, LOCAL), true);
    assert.equal(codeAllowed({ mode: 'solo', param: (k) => (k === 'teamlook' ? '1' : null) }, undefined, HOSTED), false, 'never on the hosted game');
  });

  it('slashContext carries it from the boot data, so a player\'s /code is unknown', () => {
    const { engine } = fakeEngine({ team: false });
    assert.equal(slashContext(engine).team, false);
    assert.equal(slashPlan('/code', slashContext(engine)), null);
    const team = fakeEngine({ team: true });
    assert.equal(slashContext(team.engine).team, true);
    assert.equal(slashPlan('/code', slashContext(team.engine)).code, true);
  });

  it('a player who gets past the page anyway: the feature refuses too, nothing sits down', () => {
    const { engine, seats } = fakeEngine({ team: false });
    assert.deepEqual(codeModeFeature.codeCommand(engine), { ok: false, how: 'refused', line: '' });
    assert.equal(seats.history.length, 0);
  });

  it('never listed: not in the chat list or the help, and kept off the public guide', () => {
    assert.ok(TEAM_COMMANDS['/code']);
    assert.ok(!COMMAND_HELP.some(([cmd]) => cmd === '/code'));
    assert.ok(!commandHelpLines().some((l) => l.startsWith('/code')));
    assert.ok(ADMIN_ONLY.includes('/code'));
    assert.ok(!guideCommands().some(([cmd]) => cmd === '/code'));
  });

  it('the server refuses anyone else\'s laptop sit (groddle-afternoon-server seats.go), the site sends the claim (source)', async () => {
    const { SERVER_DIR, SITE_DIR } = await import('../tools/repos.mjs');
    const { existsSync } = await import('node:fs');
    if (SERVER_DIR && existsSync(join(SERVER_DIR, 'seats.go'))) assert.match(readFileSync(join(SERVER_DIR, 'seats.go'), 'utf8'), /in\.F == codeSeat && (!cl\.team|!\(cl\.team \|\| cl\.lab \|\| cl\.adm\))/);
    if (SITE_DIR && existsSync(join(SITE_DIR, 'src/RealtimeTicket.php'))) assert.match(readFileSync(join(SITE_DIR, 'src/RealtimeTicket.php'), 'utf8'), /PatchHoodie::team\(\$this->minn->db, \$user->id\)\) \{\s*\$payload\['team'\] = true;/);
  });
});

describe('what /code does: the ground sit with its own seat', () => {
  it('codeSeat: sit_ground at your feet, seat id "code", your facing', () => {
    const s = codeSeat({ x: 100.4, y: 500.6, facing: -1 });
    assert.equal(s.id, CODE_SEAT_ID);
    assert.equal(s.pose, GROUND_POSE);
    assert.deepEqual([s.x, s.y, s.facing, s.side, s.standX, s.standY], [100, 501, -1, -1, 100, 501]);
    assert.ok(isCodeSeat(s));
    assert.ok(isCodeSeat({ f: 'code', pose: 'sit_ground' }));
    assert.ok(!isCodeSeat({ f: 'ground', pose: 'sit_ground' }));
    assert.ok(!isCodeSeat({ id: 'code', pose: 'lie_bed' }));
    assert.ok(!isCodeSeat(null));
  });

  it('codePlan: the ground sit\'s refusals; at the laptop already, it stands you up', () => {
    assert.deepEqual(codePlan({ body: { onGround: true } }), { code: true });
    assert.deepEqual(codePlan({ body: { onGround: false } }), { say: SIT_LIE_TEXT.inAir });
    assert.deepEqual(codePlan({ body: { onGround: true, climbing: true } }), { say: SIT_LIE_TEXT.ladder });
    assert.deepEqual(codePlan({ body: { onGround: true, moving: true } }), { say: SIT_LIE_TEXT.moving });
    assert.deepEqual(codePlan({ seated: codeSeat({}), body: {} }), { stand: true });
    assert.deepEqual(codePlan({ seated: { id: 'h:12', pose: 'sit_chair' }, body: {} }), { code: true }, 'from a chair: down where you got on');
  });

  it('online: the seat message tells the street f "code", the pose sit_ground, your side', () => {
    const client = fakeClient();
    const { engine, data, toasts, seats } = fakeEngine({ client });
    engine.player.facing = 'left';
    const out = engine.query('codeCommand');
    assert.deepEqual(out, { ok: true, how: 'code', line: '' });
    assert.equal(seats.now.id, 'code');
    assert.deepEqual(client.sent.at(-1), ['seat', { f: 'code', pose: 'sit_ground', side: -1 }]);
    assert.equal(data.codeCommand, 'code');
    assert.deepEqual(toasts, ['Jump or walk off to put the laptop away.']);
  });
});

describe('drawn: your laptop while you sit at it, gone when you get up', () => {
  it('appears in front of your Glitch at the seat, mirrored facing left; walking off takes it away', () => {
    const { engine, data } = fakeEngine({ mode: 'solo', params: { teamlook: '1' } });
    globalThis.location = { hostname: 'groddle.localhost' };
    _setCodeArt(fakeArt());
    engine.player.facing = 'left';
    assert.equal(engine.query('codeCommand').ok, true);
    codeModeFeature.onTick(16, 1000, engine);
    const [laptop] = laptopsUnder(engine.entityLayer);
    assert.ok(laptop, 'a laptop on the entity layer');
    assert.equal(laptop.scale.x, -1);
    assert.deepEqual([laptop.x, laptop.y], [400, 600]);
    assert.equal(laptop.zIndex, 51);
    assert.equal(data.codeMode, 'on');
    // The lid opens after openMs.
    for (let t = 0; t < CODE_FX.openMs + 50; t += 16) codeModeFeature.onTick(16, 1000 + t, engine);
    const lid = laptop.children[1];
    assert.equal(lid.texture.name, 'open');
    // Walking off (game.js standFromSeat 'walk'): the seat ends, the laptop goes.
    engine.standPlayer('walk');
    codeModeFeature.onTick(16, 2000, engine);
    assert.equal(laptopsUnder(engine.entityLayer).length, 0);
    assert.ok(laptop.destroyed);
    assert.equal(data.codeMode, '');
    delete globalThis.location;
  });

  it('/code again puts it away and stands you up; a jump does as well', () => {
    const client = fakeClient();
    const { engine, seats } = fakeEngine({ client });
    _setCodeArt(fakeArt());
    engine.query('codeCommand');
    codeModeFeature.onTick(16, 0, engine);
    assert.equal(laptopsUnder(engine.entityLayer).length, 1);
    assert.deepEqual(engine.query('codeCommand'), { ok: true, how: 'stand', line: '' });
    assert.deepEqual(seats.history.at(-1), ['stand', 'walk']);
    assert.deepEqual(client.sent.at(-1), ['seat', { pose: '' }], 'the street hears you stood up');
    codeModeFeature.onTick(16, 16, engine);
    assert.equal(laptopsUnder(engine.entityLayer).length, 0);
    engine.query('codeCommand');
    codeModeFeature.onTick(16, 32, engine);
    engine.standPlayer('jump');
    codeModeFeature.onTick(16, 48, engine);
    assert.equal(laptopsUnder(engine.entityLayer).length, 0);
  });

  it('game.js: walking, a jump and travel stand any seat up, the laptop sit with them (source)', () => {
    const game = read('public/game.js');
    assert.match(game, /function standFromSeat\(how = 'stand'\) \{\n  if \(!seat\.active\) return false;/);
    assert.match(game, /playerSeat: \(\) => \(seat\.active \? \{ \.\.\.seat, pose: currentSeatPose\(\) \} : null\)/);
  });
});

describe('everyone on the street sees it on the team member\'s Glitch', () => {
  it('a seated message with f "code" draws the laptop on their Glitch, their way round; standing takes it away', () => {
    const client = fakeClient();
    const remoteRoot = new Display();
    remoteRoot.addChild(new Display(), new Display());
    const { engine, data } = fakeEngine({ client, team: false, remotes: { 7: remoteRoot } });
    _setCodeArt(fakeArt());
    seatsFeature.onTick(16, 0, Object.assign(Object.create(engine), { homeContext: () => ({}), query: engine.query }));
    client.emit('msg:seated', { id: 7, seat: { f: 'code', pose: 'sit_ground', side: -1 } });
    codeModeFeature.onTick(16, 0, engine);
    const [laptop] = laptopsUnder(remoteRoot);
    assert.ok(laptop, 'the laptop is on their Glitch');
    assert.equal(laptop.scale.x, -1);
    assert.equal(data.codeRemote, '7');
    // An ordinary ground sit draws no laptop.
    client.emit('msg:seated', { id: 7, seat: { f: 'ground', pose: 'sit_ground', side: 1 } });
    codeModeFeature.onTick(16, 16, engine);
    assert.equal(laptopsUnder(remoteRoot).length, 0);
    client.emit('msg:seated', { id: 7, seat: { f: 'code', pose: 'sit_ground', side: 1 } });
    codeModeFeature.onTick(16, 32, engine);
    assert.equal(laptopsUnder(remoteRoot)[0].scale.x, 1);
    client.emit('msg:seated', { id: 7, seat: null });
    codeModeFeature.onTick(16, 48, engine);
    assert.equal(laptopsUnder(remoteRoot).length, 0);
    assert.equal(data.codeRemote, '');
  });

  it('a late arrival is told by the seats list', () => {
    const client = fakeClient();
    const remoteRoot = new Display();
    remoteRoot.addChild(new Display());
    const { engine } = fakeEngine({ client, team: false, remotes: { 3: remoteRoot } });
    _setCodeArt(fakeArt());
    seatsFeature.onTick(16, 0, Object.assign(Object.create(engine), { homeContext: () => ({}), query: engine.query }));
    client.emit('msg:seats', { street: client.street, seats: [{ id: 3, f: 'code', pose: 'sit_ground', side: 1 }] });
    codeModeFeature.onTick(16, 0, engine);
    assert.equal(laptopsUnder(remoteRoot).length, 1);
  });
});

describe('the coding effects', () => {
  it('nothing until the lid is open, then a glyph every so often, sometimes a bug, never more than maxLive', () => {
    let state = null;
    const seq = [0.1, 0.5, 0.3, 0.9, 0.2, 0.7];
    let i = 0;
    const rng = () => seq[i++ % seq.length];
    const spawns = [];
    for (let t = 0; t < 20000; t += 50) {
      const step = codeFxStep(state, 50, rng);
      state = { ...step.state, live: 0 };
      if (step.spawn) spawns.push({ t, ...step.spawn });
    }
    assert.ok(spawns.length >= 12, `about one a second, got ${spawns.length}`);
    assert.ok(spawns[0].t >= CODE_FX.openMs);
    assert.ok(spawns.every((s) => s.kind === 'bug' ? s.art === CODE_ART.bug : CODE_ART.glyphs.includes(s.art)));
    const bugs = codeFxStep({ at: 5000, next: 0, live: 0 }, 16, () => 0).spawn;
    assert.equal(bugs.kind, 'bug');
    assert.equal(codeFxStep({ at: 5000, next: 0, live: CODE_FX.maxLive }, 16, () => 0.5).spawn, null);
  });

  it('a glyph rises and fades; a bug hops out and lands; the glow breathes once open', () => {
    const g = { kind: 'glyph', drift: 5 };
    const a = codeFxAt(g, 100);
    const b = codeFxAt(g, CODE_FX.glyphMs * 0.9);
    assert.ok(b.y < a.y, 'rises');
    assert.ok(b.alpha < 0.5);
    assert.equal(codeFxAt(g, CODE_FX.glyphMs), null);
    const bug = { kind: 'bug', drift: -22 };
    assert.ok(codeFxAt(bug, CODE_FX.bugHop.ms / 2).x < 0);
    assert.equal(codeFxAt(bug, CODE_FX.bugHop.ms), null);
    assert.equal(codeGlowAlpha(0), 0);
    const later = codeGlowAlpha(2000);
    assert.ok(later >= CODE_FX.glowAlpha[0] && later <= 1);
  });

  it('the art is files with fixed names and sizes, so the accepted pictures drop in', async () => {
    const { existsSync } = await import('node:fs');
    for (const f of [CODE_ART.laptopOpen, CODE_ART.laptopClosed, CODE_ART.bug, ...CODE_ART.glyphs]) {
      const file = join(root, 'public', CODE_ART.dir, f);
      assert.ok(existsSync(file), f);
      const b = readFileSync(file);
      const size = [b.readUInt32BE(16), b.readUInt32BE(20)];
      assert.deepEqual(size, f.startsWith('laptop') ? CODE_ART.laptopSize : CODE_ART.glyphSize, f);
    }
  });
});
