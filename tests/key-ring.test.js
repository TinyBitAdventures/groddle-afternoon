/** The Key Ring (I740, a Testers' Lab opt-in): what hangs on it, and that no key or ticket is ever lost or made. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutPack, normalizePrefs, ringPutOn, ringTakeOut, roomFor, slotsFilled, takeBag, giveBag, moveStack } from '../public/js/pack-slots.js?v=faee49b7';
import { PARADISE_COURSES } from '../public/js/paradise-flight.js?v=9914c8c6';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { KEY_RING_TEXT, badgeRow, isRingClass, keyDoorRows, keyRingEnabled, keyRingPack, paperRows, ringDoorLine, setKeyRingChoice, ticketRows, cleanKeyRingSave, doorKeyRows, heldLine } from '../public/js/key-ring.js?v=83353557';

const ring = (auto = true) => ({ takes: isRingClass, auto });
const O = (extra = {}) => ({ capacity: 16, catalog: ITEM_CATALOG, packing: 'tight', ...extra });
const ON = (extra = {}) => O({ ring: ring(), ...extra });
const total = (l, cls) => (l.ring[cls] || 0) + (l.slotted[cls] || 0) + (l.rock[cls] || 0);

test('off: the pack lays out exactly as before, and a saved ring goes back to the slots', () => {
  const inv = { door_key_1: 3, apple: 5, gameshow_ticket: 1 };
  const plain = layoutPack(inv, null, O());
  assert.deepEqual(plain.ring, {});
  assert.equal(plain.prefs.ring, undefined);
  assert.equal(plain.used, 3);
  const on = layoutPack(inv, plain.prefs, ON());
  assert.deepEqual(on.prefs.ring, undefined, 'things already in slots stay until they are hung up');
  const hung = layoutPack(inv, null, ON());
  assert.deepEqual(hung.ring, { door_key_1: 3, gameshow_ticket: 1 });
  assert.equal(hung.used, 1);
  const off = layoutPack(inv, hung.prefs, O());
  assert.equal(off.prefs.ring, undefined);
  assert.equal(off.slotted.door_key_1, 3);
  assert.equal(off.slotted.gameshow_ticket, 1);
});

test('a key picked up hangs on the ring; a door takes it from there, then from the pack', () => {
  let p = layoutPack({ door_key_4: 1 }, null, ON()).prefs;
  let l = layoutPack({ door_key_4: 3 }, p, ON());
  assert.deepEqual([l.ring.door_key_4, l.used], [3, 0]);
  p = ringTakeOut({ door_key_4: 3 }, l.prefs, 'door_key_4', 1, ON()).prefs;
  l = layoutPack({ door_key_4: 3 }, p, ON());
  assert.deepEqual([l.ring.door_key_4, l.slotted.door_key_4], [2, 1], 'taken out, it stays out');
  l = layoutPack({ door_key_4: 2 }, l.prefs, ON());
  assert.deepEqual([l.ring.door_key_4, l.slotted.door_key_4], [1, 1]);
  l = layoutPack({ door_key_4: 0 }, layoutPack({ door_key_4: 1 }, l.prefs, ON()).prefs, ON());
  assert.deepEqual([l.ring, l.used], [{}, 0]);
});

test('I1287: one dropped from a full pack comes off the ring, and the words are plain', () => {
  // Sixteen full slots and three keys on the ring: the keys take no slot, and none can come out.
  const inv = { door_key_1: 3 };
  const goods = Object.keys(ITEM_CATALOG).filter((c) => !isRingClass(c)).slice(0, 200);
  let l = layoutPack(inv, null, ON());
  for (const c of goods) {
    if (l.used >= 16) break;
    inv[c] = 1;
    l = layoutPack(inv, l.prefs, ON());
  }
  assert.equal(l.used, 16);
  assert.equal(l.ring.door_key_1, 3);
  const out = ringTakeOut(inv, l.prefs, 'door_key_1', 1, ON());
  assert.equal(out.ok, false);
  assert.ok(out.reason, 'Take one out says why not');
  // The pack's own Drop of one (game.js dropFromRock): the ring gives it, the slots stay as they were.
  inv.door_key_1 = 2;
  const after = layoutPack(inv, l.prefs, ON());
  assert.deepEqual([after.ring.door_key_1, after.used, total(after, 'door_key_1')], [2, 16, 2]);
  const T = KEY_RING_TEXT;
  const words = [T.giveOne, T.dropOne, T.dropNo, T.dropYes, T.dropping, T.more, T.moreFor('a Key'), T.dropped('a Key'), T.dropAsk('a Key', true), T.dropAsk('a Key', false)];
  for (const w of words) assert.doesNotMatch(w, /[\u2013\u2014]|glitch|\bI\b/i, w);
  assert.match(T.dropAsk('a Key', true), /Anybody here can pick it up/);
  assert.doesNotMatch(T.dropAsk('a Key', false), /Anybody/);
});

test('a drop of the stack in the pack takes that one, not one on the ring', () => {
  const inv = { drink_ticket: 3 };
  const out = ringTakeOut(inv, layoutPack(inv, null, ON()).prefs, 'drink_ticket', 1, ON());
  const l = layoutPack({ drink_ticket: 2 }, out.prefs, ON({ takeFirst: [{ cls: 'drink_ticket', container: 'pack', index: 0, n: 1 }] }));
  assert.deepEqual([l.ring.drink_ticket, l.slotted.drink_ticket || 0], [2, 0]);
});

test('with the switch off new ones go in the pack, and what hangs there stays', () => {
  const off = O({ ring: ring(false) });
  const p = layoutPack({ door_key_2: 2 }, null, ON()).prefs;
  const l = layoutPack({ door_key_2: 5 }, p, off);
  assert.deepEqual([l.ring.door_key_2, l.slotted.door_key_2], [2, 3]);
  const back = ringPutOn({ door_key_2: 5 }, l.prefs, 'door_key_2', null, off);
  assert.equal(back.moved, 3);
  assert.deepEqual(layoutPack({ door_key_2: 5 }, back.prefs, off).ring, { door_key_2: 5 });
});

test('a full pack: keys still come, take no slot, and none comes out without room', () => {
  const inv = {};
  for (let i = 1; i <= 16; i += 1) inv[`a_thing_${i}`] = 1;
  assert.equal(Object.keys(inv).length, 16);
  const base = layoutPack(inv, null, ON());
  assert.equal(base.used, 16);
  assert.equal(roomFor(inv, base.prefs, 'door_key_3', 4, ON()), 4);
  assert.equal(slotsFilled(inv, base.prefs, 'door_key_3', 4, ON()), 0);
  assert.equal(roomFor(inv, base.prefs, 'door_key_3', 4, O()), 0);
  const held = { ...inv, door_key_3: 4 };
  const l = layoutPack(held, base.prefs, ON());
  assert.deepEqual([l.ring.door_key_3, l.rockStacks], [4, 0]);
  const res = ringTakeOut(held, l.prefs, 'door_key_3', 1, ON());
  assert.equal(res.ok, false);
  assert.match(res.reason, /no room/);
});

test('a bag that holds a key keeps it through a drop and a pick up', () => {
  const inv = { bag_generic: 1, door_key_5: 3 };
  let p = ringTakeOut(inv, layoutPack(inv, null, ON()).prefs, 'door_key_5', 2, ON()).prefs;
  const from = layoutPack(inv, p, ON());
  const at = from.pack.slots.findIndex((s) => s.cls === 'door_key_5');
  p = moveStack(inv, p, { container: 'pack', index: at }, { bag: 'b1' }, ON()).prefs;
  const gone = takeBag(inv, p, 'b1', ON());
  assert.deepEqual(gone.contents.map((c) => [c.cls, c.count]), [['door_key_5', 2]]);
  const left = { door_key_5: 1 };
  let l = layoutPack(left, gone.prefs, ON());
  assert.deepEqual([l.ring.door_key_5, l.used], [1, 0]);
  const back = giveBag(left, l.prefs, 'bag_generic', [{ cls: 'door_key_5', count: 2 }], ON());
  assert.equal(back.ok, true);
  l = layoutPack(inv, back.prefs, ON());
  assert.deepEqual([l.ring.door_key_5, l.slotted.door_key_5], [1, 2]);
});

test('any run of finds, uses, moves and switches keeps every count exact', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const classes = ['door_key_1', 'door_key_9', 'race_ticket', 'drink_ticket', 'apple', 'bag_greeter_badge'];
  const inv = { bag_generic: 1 };
  let prefs = null;
  let mode = ON();
  for (let i = 0; i < 1500; i += 1) {
    const cls = classes[rnd(classes.length)];
    const l0 = layoutPack(inv, prefs, mode);
    prefs = l0.prefs;
    switch (rnd(6)) {
      case 0: inv[cls] = cls === 'bag_greeter_badge' ? 1 : (inv[cls] || 0) + 1 + rnd(12); break;
      case 1: inv[cls] = Math.max(0, (inv[cls] || 0) - 1 - rnd(6)); break;
      case 2: prefs = ringTakeOut(inv, prefs, cls, 1 + rnd(3), mode).prefs; break;
      case 3: prefs = ringPutOn(inv, prefs, cls, null, mode).prefs; break;
      case 4: { const k = l0.pack.slots.findIndex((s) => s.kind === 'stack'); if (k >= 0) prefs = moveStack(inv, prefs, { container: 'pack', index: k }, { bag: 'b1' }, mode).prefs; break; }
      default: mode = [ON(), O({ ring: ring(false) }), O(), ON({ packing: 'fixed' })][rnd(4)];
    }
    const l = layoutPack(inv, prefs, mode);
    for (const c of classes) assert.equal(total(l, c), inv[c] || 0, `${c} after step ${i}`);
    const again = layoutPack(inv, JSON.parse(JSON.stringify(l.prefs)), mode);
    assert.deepEqual(again.ring, l.ring, 'a reload changes nothing');
    assert.deepEqual(again.slotted, l.slotted);
    prefs = l.prefs;
  }
});

test('#1771: an empty Greeter Badge hangs up by hand only, and comes off with its slot; one with things in it stays', () => {
  const B = 'bag_greeter_badge';
  const inv = { [B]: 1, bag_generic: 1, apple: 2 };
  const base = layoutPack(inv, null, ON());
  assert.deepEqual([base.ring, base.slotted[B]], [{}, 1], 'never by itself');
  const hung = ringPutOn(inv, base.prefs, B, null, ON());
  assert.equal(hung.ok, true);
  let l = layoutPack(inv, JSON.parse(JSON.stringify(hung.prefs)), ON());
  assert.deepEqual([l.ring, l.used, l.slotted[B] || 0, l.rock[B] || 0], [{ [B]: 1 }, base.used - 1, 0, 0]);
  assert.equal(Object.values(l.bags).some((b) => b.cls === B), false);
  // The Lab switch off, or the character stops greeting: back in the pack, or gone, never doubled.
  assert.deepEqual([layoutPack(inv, l.prefs, O()).slotted[B], layoutPack(inv, l.prefs, O()).ring], [1, {}]);
  assert.deepEqual(layoutPack({ bag_generic: 1, apple: 2 }, l.prefs, ON()).ring, {});
  const off = ringTakeOut(inv, l.prefs, B, 1, ON());
  assert.equal(off.ok, true);
  l = layoutPack(inv, off.prefs, ON());
  assert.deepEqual([l.ring, l.slotted[B]], [{}, 1]);
  // With something in it: refused, and nothing changes.
  const key = Object.values(l.bags).find((b) => b.cls === B).key;
  const at = l.pack.slots.findIndex((s) => s.cls === 'apple');
  const full = moveStack(inv, l.prefs, { container: 'pack', index: at }, { bag: key }, ON());
  assert.equal(layoutPack(inv, full.prefs, ON()).bags[key].used, 1);
  const no = ringPutOn(inv, full.prefs, B, null, ON());
  assert.deepEqual([no.ok, no.reason], [false, 'not_empty']);
  assert.equal(layoutPack(inv, no.prefs, ON()).bags[key].used, 1);
  // Any other bag never hangs.
  assert.equal(ringPutOn(inv, l.prefs, 'bag_generic', null, ON()).ok, false);
  assert.deepEqual([badgeRow(inv, { [B]: 1 }), badgeRow({}, {})], [{ cls: B, n: 1, pack: 0 }, null]);
});

test('a saved ring is cleaned', () => {
  assert.deepEqual(normalizePrefs({ ring: { door_key_1: 2.7, 'x"><': -4, bag_generic: 3, apple: 'no' } }).ring, { door_key_1: 2 });
  assert.equal(normalizePrefs({ ring: [1, 2] }).ring, undefined);
  // More on the ring than the character holds: never more than are held.
  assert.deepEqual(layoutPack({ door_key_1: 1 }, { ring: { door_key_1: 99 } }, ON()).ring, { door_key_1: 1 });
  assert.deepEqual(layoutPack({ apple: 1 }, { ring: { apple: 1 } }, ON()).ring, {}, 'only keys and tickets');
});

test('graduated: enabled for everyone (online and solo), keeping the auto-add preference', () => {
  setKeyRingChoice(cleanKeyRingSave(undefined));
  const mp = { mode: 'multiplayer', param: () => null };
  const boot = globalThis.GRODDLE_MP_BOOT;
  try {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 3 };
    assert.equal(keyRingEnabled(mp), true);
    assert.equal(keyRingPack(mp).auto, true);
    setKeyRingChoice({ auto: false });
    assert.equal(keyRingPack(mp).auto, false);
    assert.equal(keyRingEnabled(null), false);
  } finally {
    globalThis.GRODDLE_MP_BOOT = boot;
    setKeyRingChoice(cleanKeyRingSave(undefined));
  }
  assert.equal(keyRingEnabled({ mode: 'solo', param: () => null }), true);
  assert.deepEqual(cleanKeyRingSave({ on: false, auto: false }), { on: true, auto: false });
  assert.deepEqual(cleanKeyRingSave({ on: 'yes', auto: true }), { on: true, auto: true });
});

test('what hangs on it, and the words beside each', () => {
  for (const cls of ['door_key_1', 'door_key_12', 'drink_ticket', 'gameshow_ticket', 'race_ticket', 'race_ticket_it_game', 'paradise_ticket_cloud_rings', 'paradise_ticket_beam_me_down']) assert.ok(isRingClass(cls), cls);
  for (const cls of ['race_ticket_dispenser', 'homestreet_ticket', 'your_papers', 'card_carrying_qualification', 'general_building_permit', 'door_key_13', 'apple']) assert.ok(!isRingClass(cls), cls);
  assert.equal(doorKeyRows({}).length, 12);
  assert.deepEqual(keyDoorRows('door_key_1').at(-1), { hidden: true });
  assert.ok(keyDoorRows('door_key_1').filter((d) => !d.hidden).every((d) => d.into && d.at && d.hubId && d.street));
  assert.match(heldLine({ n: 2, pack: 1 }), /^You have 2\. .* 1 more is in your pack\.$/);
  assert.equal(ringDoorLine({ key_id: 1 }, { door_key_1: 2 }, { door_key_1: 2 }), 'Yellow-Purple Triangle Key: 2 on your ring. This uses one.');
  assert.equal(ringDoorLine({ key_id: 1 }, {}, {}), 'Locked: needs a Yellow-Purple Triangle Key');
  assert.equal(ringDoorLine({}, {}, {}), '');
  assert.deepEqual(ticketRows({ race_ticket: 2, apple: 4 }, { race_ticket: 1 }), [{ cls: 'race_ticket', name: '', n: 1, pack: 1 }]);
  assert.deepEqual(paperRows(['you_have_papers'], { card_carrying_qualification: 1 }).map((r) => r.state), ['In your pack', 'In order', 'Not yet']);
});

test('I771: every Ticket to Paradise hangs up, by itself or by hand, and opting out gives them all back', () => {
  const mine = Object.values(PARADISE_COURSES).map((c) => c.ticketId).filter(Boolean);
  assert.ok(mine.length > 5 && mine.every(isRingClass));
  const [a, b] = mine;
  const inv = { [a]: 3, [b]: 1, apple: 1 };
  const base = layoutPack(inv, null, O());
  let l = layoutPack(inv, base.prefs, ON());
  assert.deepEqual([l.ring, l.used], [{}, 3], 'those in the pack stay until hung up');
  const hung = ringPutOn(inv, l.prefs, a, null, ON());
  l = layoutPack({ ...inv, [b]: 2 }, hung.prefs, ON());
  assert.deepEqual([l.ring[a], l.ring[b], l.slotted[b]], [3, 1, 1], 'a new one goes on the ring');
  const ate = layoutPack({ ...inv, [a]: 2, [b]: 2 }, l.prefs, ON());
  assert.deepEqual([ate.ring[a], total(ate, a)], [2, 2], 'one eaten is one gone');
  const out = layoutPack({ ...inv, [a]: 2, [b]: 2 }, ate.prefs, O());
  assert.deepEqual([out.ring, out.slotted[a], out.slotted[b]], [{}, 2, 2]);
});

test('#1798: the Papers note says what stays and that a spare paper is yours to drop', () => {
  assert.match(KEY_RING_TEXT.papersNote, /your records/);
  assert.match(KEY_RING_TEXT.papersNote, /spare paper in your pack.*you can drop it.*display box/);
  assert.doesNotMatch(KEY_RING_TEXT.papersNote, /[\u2013\u2014]/);
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

test('#1771 in Chrome: the badge hangs up from its Papers card, frees its slot, and comes back', { skip: !chromium && 'no Playwright', timeout: 31 * 60_000 }, async () => {
  const { openBrowser } = await import('../tools/qa/browser.mjs');
  const { startServer } = await import('../tools/qa/serve.mjs');
  const { join } = await import('node:path');
  const server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
  const chrome = await openBrowser({ label: 'key-ring-badge-1771', waitMs: 30 * 60_000 });
  try {
    const page = await (await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&keyring=1`);
    await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('key-ring-btn'), null, { timeout: 40_000 });
    await page.evaluate(() => { window.groddlePack.grant('bag_greeter_badge', 1); });
    const layout = () => page.evaluate(() => { const l = window.groddlePack.layout(); return { ring: l.ring.bag_greeter_badge || 0, used: l.used, held: window.groddlePack.counts().bag_greeter_badge }; });
    const before = await layout();
    await page.keyboard.press('Shift+K');
    await page.locator('#key-ring-tab-papers').click();
    const ringBtn = page.locator('#key-ring-btn');
    assert.equal(await ringBtn.textContent(), '', 'the ring beside the pack wears no count');
    assert.equal(await ringBtn.getAttribute('aria-label'), 'Key Ring');
    if (process.env.SHOT_KRING) await page.screenshot({ path: process.env.SHOT_KRING });
    const card = page.locator('[data-badge]');
    await card.waitFor();
    assert.equal(await card.getAttribute('data-badge'), 'pack');
    await card.getByRole('button', { name: 'Put on the ring' }).click();
    await page.waitForSelector('[data-badge="ring"]');
    assert.deepEqual(await layout(), { ring: 1, used: before.used - 1, held: 1 });
    assert.ok(await card.getByRole('button', { name: 'Top up' }).count(), 'its own buttons work from here');
    if (process.env.SHOT_1771) await page.screenshot({ path: process.env.SHOT_1771 });
    await card.getByRole('button', { name: 'Put in your pack' }).click();
    await page.waitForSelector('[data-badge="pack"]');
    assert.deepEqual(await layout(), { ring: 0, used: before.used, held: 1 });
    // On a phone a long tab scrolls inside the window, so its end can be reached (#1797, #1822).
    await page.setViewportSize({ width: 393, height: 641 });
    await page.locator('#key-ring-tab-door').click();
    const fit = await page.evaluate(() => {
      const box = document.querySelector('.kring');
      const body = document.querySelector('.kring-body');
      const cs = getComputedStyle(body);
      body.scrollTop = 60;
      return {
        end: box.getBoundingClientRect().bottom,
        more: body.scrollHeight > body.clientHeight,
        overflowY: cs.overflowY,
        touchAction: cs.touchAction,
        scrolled: body.scrollTop,
      };
    });
    assert.ok(fit.end <= 642 && fit.more && fit.overflowY === 'auto' && fit.touchAction === 'pan-y' && fit.scrolled > 0, JSON.stringify(fit));
    assert.deepEqual(errors, []);
  } finally {
    await chrome.close();
    await server.stop();
  }
});

test('#1847: every Ticket to Paradise can be eaten, Beam Me Down too, from the pack and from the ring', async () => {
  const { PARADISE_TICKET_IDS, isParadiseTicket } = await import('../public/js/paradise-flight.js?v=9914c8c6');
  assert.ok([...PARADISE_TICKET_IDS, 'paradise_ticket_beam_me_down'].every(isParadiseTicket));
  assert.equal(isParadiseTicket('race_ticket'), false);
  const { readFileSync } = await import('node:fs');
  const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
  assert.match(game, /if \(isParadiseTicket\(classTsid\)\) rows\.push\(\{ attrs: 'data-pack-eat-ticket'/);
  assert.match(game.slice(game.indexOf('function eatPackedParadiseTicket('), game.indexOf('function eatPackedParadiseTicket(') + 260), /!isParadiseTicket\(classTsid\)/);
  const ring = readFileSync(new URL('../public/js/features/key-ring-feature.js', import.meta.url), 'utf8');
  assert.match(ring, /if \(isParadiseTicket\(cls\)\) \{[\s\S]{0,200}id: 'eat'/);
});

test('#1846: Reshuffle Cards and Get Out of Hell Free Cards hang with the tickets and are used from there, one at a time', async () => {
  const [RESHUFFLE, HELL] = ['upgrade_card_reshuffle', 'upgrade_card_instant_resurrection'];
  assert.ok([RESHUFFLE, HELL].every(isRingClass));
  assert.ok(!isRingClass('upgrade_card_craftybot_lesson'), 'a lesson is no ticket');
  // New ones hang up; those in the pack stay until put away; opting out gives every one back.
  const inv = { [RESHUFFLE]: 2, [HELL]: 1, apple: 1 };
  const plain = layoutPack(inv, null, O());
  let l = layoutPack({ ...inv, [RESHUFFLE]: 3 }, layoutPack(inv, plain.prefs, ON()).prefs, ON());
  assert.deepEqual([l.ring[RESHUFFLE], l.slotted[RESHUFFLE], l.slotted[HELL]], [1, 2, 1]);
  l = layoutPack({ ...inv, [RESHUFFLE]: 1 }, l.prefs, ON());
  assert.equal(total(l, RESHUFFLE), 1, 'one used is one gone, wherever it was');
  l = layoutPack(inv, l.prefs, O());
  assert.deepEqual([l.ring, l.slotted[RESHUFFLE], l.slotted[HELL]], [{}, 2, 1]);
  assert.deepEqual(ticketRows({ [RESHUFFLE]: 1 }, { [RESHUFFLE]: 1 }).map((r) => [r.cls, r.n, r.pack]), [[RESHUFFLE, 1, 0]]);
  // The ring runs the pack's own verbs for them (features/imagination-feature.js packVerbs), which spend one of the inventory's count.
  const { readFileSync } = await import('node:fs');
  const src = (f) => readFileSync(new URL(`../public/js/features/${f}`, import.meta.url), 'utf8');
  const verbs = src('key-ring-feature.js').match(/const TICKET_VERBS = new Set\((\[[^\]]+\])\)/)[1];
  const shop = src('imagination-feature.js');
  for (const id of ['img_reshuffle', 'img_resurrect']) {
    assert.ok(verbs.includes(`'${id}'`), id);
    assert.ok(shop.includes(`id: '${id}'`), id);
  }
  assert.match(shop, /const cards = countItem\(engine\.inv, RESHUFFLE_CARD\)/, 'the picker counts every one held, the ring\'s too');
  assert.match(shop, /if \(!removeItem\(engine\.inv, RESHUFFLE_CARD, 1\)\)/);
});

test('#1883: Gameshow Ticket keeps a disabled Use action with its reason while a wheel is active', async () => {
  const { readFileSync } = await import('node:fs');
  const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
  const at = game.indexOf('if (classTsid === GAMESHOW_TICKET_ID) {');
  assert.match(game.slice(at, at + 350), /showDisabled:\s*true/);
  const ring = readFileSync(new URL('../public/js/features/key-ring-feature.js', import.meta.url), 'utf8');
  assert.match(ring, /use\?\.verb && \(use\.usable \|\| use\.showDisabled\)/);
});
