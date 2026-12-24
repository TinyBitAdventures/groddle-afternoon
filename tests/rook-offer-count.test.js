/**
 * Ticket 70 (a player, Hell One): "donating toward rook attacks only gives the option of all or
 * nothing". The shrine's donate verb has requires_target_item_count (GSJS items/npc_shrine_zille.js
 * 352), so Glitch asked how many of the chosen stack: All, 1 and a quantity picker that opened at half
 * the stack (glitch-client InteractionMenuController.as 1338-1343, getCountChoices 1724-1765), and the
 * damage was the count's (items/include/shrines.js 1007, 1034). The remake's offering panel had only
 * 1 and All. Each row now keeps 1 and All as quick picks and opens the game's one How many chooser
 * (js/ui/count-chooser.js) at half the stack, with the damage the count will do; solo strikes with
 * that count, online the rook_strike message carries it (the server takes 1-999, rook.go 1183).
 * Run: node --test tests/rook-offer-count.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeEl, FakeText } from './social-fake-dom.js';
import { offerDefaultCount, strikeDamageFor } from '../public/js/rook-attack.js?v=6b72c65a';
import { strikeDamage as mpStrikeDamage } from '../public/js/rook-mp.js?v=8987f429';
import { donationValueFor } from '../public/js/shrines.js?v=de87e00d';

const src = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

/** FakeEl that parses the markup it is given (tags, attributes, text), enough for the offering panel. */
class HtmlEl extends FakeEl {
  get disabled() { return 'disabled' in this.attrs; }
  set disabled(v) { if (v) this.attrs.disabled = ''; else delete this.attrs.disabled; }
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = String(v); }
  set innerHTML(html) {
    this.children = [];
    this._text = '';
    const stack = [this];
    const re = /<\/([a-z0-9]+)\s*>|<([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/gi;
    for (const m of String(html).matchAll(re)) {
      const top = stack[stack.length - 1];
      if (m[1]) {
        stack.pop();
      } else if (m[2]) {
        const el = new HtmlEl(m[2]);
        for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) el.attrs[a[1]] = (a[2] ?? '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        if (el.tagName === 'INPUT') el.value = el.attrs.value ?? '';
        top.append(el);
        if (!m[4] && !['IMG', 'INPUT', 'BR'].includes(el.tagName)) stack.push(el);
      } else if (m[5].trim()) {
        top.append(new FakeText(m[5].trim()));
      }
    }
  }
  appendChild(child) { this.append(child); return child; }
  removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentElement = null; return child; }
  after(node) {
    const p = this.parentElement;
    if (node.parentElement) node.parentElement.removeChild(node);
    p.children.splice(p.children.indexOf(this) + 1, 0, node);
    node.parentElement = p;
  }
  getContext() { return { clearRect() {}, fillRect() {}, drawImage() {} }; }
  scrollIntoView(opts) { (this.scrolled ||= []).push(opts); }
  key(key) { return this.dispatch('keydown', { key }); }
}

const saved = {};
before(() => {
  for (const k of ['document', 'requestAnimationFrame', 'PIXI']) saved[k] = globalThis[k];
  const body = new HtmlEl('body');
  globalThis.document = {
    body,
    activeElement: null,
    createElement: (t) => new HtmlEl(t),
    getElementById: (id) => body.all().find((n) => n.id === id) || null,
  };
  globalThis.requestAnimationFrame = (fn) => fn(0);
  globalThis.PIXI = fakePixi();
});
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

const panel = () => document.getElementById('rook-offer-panel');
const row = (cls) => panel()?.querySelectorAll('li').find((li) => li.getAttribute('data-rook-offer') === cls);
const chooser = () => panel()?.querySelector('[data-rook-count]');
const shown = (sel) => chooser().querySelector(sel);

function baseEngine(extra) {
  return {
    started: true,
    interactables: [],
    player: { x: 400, y: 800 },
    pc: { energy: 500, mood: 500, imaginationUpgrades: [] },
    camera: { x: 0, y: 0, w: 1280 },
    platforms: [],
    inScene: () => false,
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    busy: () => false,
    acting: () => false,
    param: () => null,
    setData: () => {},
    say: () => {},
    save: () => {},
    toast: () => {},
    pushActivity: () => {},
    playSound: () => {},
    updateHud: () => {},
    refreshPack: () => {},
    achievement: () => {},
    floatText: () => {},
    nudgeCamera: () => {},
    streetSlot: () => ({}),
    learnedSkills: [],
    ...extra,
  };
}

/** A stand-in for Pixi so onTick (and updateOfferPanel) can run after an attack arrives. */
function fakePixi() {
  const make = (init) => {
    const kept = { ...(init && typeof init === 'object' ? init : {}) };
    const proxy = new Proxy(function () {}, {
      get(_, key) {
        if (key in kept) return kept[key];
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === 'then' || key === 'destroyed' || typeof key === 'symbol') return undefined;
        if (key === 'children') return (kept[key] = []);
        return (kept[key] = make());
      },
      set(_, key, value) { kept[key] = value; return true; },
      apply() { return proxy; },
      construct(_, args) { return make(args[0]); },
    });
    return proxy;
  };
  return make();
}

const shrine = () => ({ classId: 'npc_shrine_zille', label: 'Shrine to Zille', state: { giantId: 'zille' }, sprite: { x: 600, y: 800, destroyed: false } });

describe('ticket 70: how many of an offering', () => {
  it('opens at half the stack, rounded, as the client\'s quantity picker did', () => {
    assert.deepEqual([1, 2, 3, 7, 40, 41, 999].map(offerDefaultCount), [1, 1, 2, 4, 20, 21, 500]);
    assert.equal(offerDefaultCount(0), 1);
    assert.equal(offerDefaultCount('x'), 1);
  });

  it('the panel uses the one How many chooser on its own hooks, and both skins style its OK', () => {
    const feature = src('js/features/rook-attack-feature.js');
    assert.match(feature, /import \{ bindCountField, countKeyValue, countStart, countStepMarkup, isJustOneKey, justOneMarkup, openCountField \} from '\.\.\/ui\/count-chooser\.js/);
    assert.match(feature, /countStepMarkup\(\{ value: n, min: o\.minCount, max: o\.count, verb: 'Give', attrs: OFFER_COUNT_ATTRS \}\)/);
    assert.match(feature, /const n = Math\.max\(o\.minCount, countStart\('rookOffer', o\.count\)\);/);
    // COUNTUI: Give is the chooser's own OK (count-pop-go), styled by the one rule in each skin.
    assert.match(feature, /<button type="button" class="rook-offer-give count-pop-go" data-rook-count-give><\/button>/);
    assert.match(src('style.css'), /\[data-ui="modern"\] \.count-pop :is\(\.feed-picker-qty-go, \[data-rook-count-give\]\) \{/);
    assert.match(src('css/classic.css'), /\.count-pop :is\(\.count-pop-go, \.feed-picker-qty-go\) \{/);
  });

  it('solo: 1, All and How many each strike with their count, and the chooser shows the damage', async () => {
    const { rookAttackFeature: f } = await import('../public/js/features/rook-attack-feature.js?fresh=rook-offer-count-solo');
    const TSID = 'GLI2V0UN7RD1T2J';
    const engine = baseEngine({ mode: 'solo', street: { tsid: TSID }, streetTsid: TSID, inv: { plank: 40, cherry: 2 } });
    const s = shrine();
    const health = 100000;
    f.restore({ active: { tsid: TSID, phase: 'stunned', health, maxHealth: health, stun: 1000, maxStun: 1000, startedAt: Date.now() } });
    f.runVerbOverride(s, 'rook_prime', engine);
    f.runVerbOverride(s, 'rook_strike', engine);
    assert.ok(panel(), 'the offering panel opens');
    // A stack of two is 1 or All; three or more ask how many.
    assert.equal(row('cherry').querySelector('[data-rook-some]'), null);
    const plank = row('plank');
    assert.ok(plank.querySelector('[data-rook-give="1"]') && plank.querySelector('[data-rook-give="all"]'), '1 and All stay as quick picks');
    plank.querySelector('[data-rook-some]').click();
    assert.equal(plank.querySelector('[data-rook-some]').getAttribute('aria-expanded'), 'true');
    const dmg = (n) => strikeDamageFor({ baseCost: donationValueFor('plank'), count: n });
    assert.equal(shown('[data-rook-count-num]').value, '20', 'half of 40');
    assert.equal(document.activeElement, shown('[data-rook-count-num]'), 'the field takes the focus');
    assert.equal(shown('.count-pop-of').textContent, `20 of 40 · ${dmg(20)} damage`);
    assert.equal(shown('[data-rook-count-give]').textContent, 'Give 20');
    assert.equal(shown('.count-pop-title').textContent, 'Strike with how many Planks?');
    // Mouse: − and +, Max; keys on the step row: Page Down, Home, End.
    shown('[data-rook-count-inc]').click();
    assert.equal(shown('[data-rook-count-num]').value, '21');
    shown('[data-rook-count-max]').click();
    assert.equal(shown('[data-rook-count-num]').value, '40');
    assert.equal(shown('[data-rook-count-inc]').disabled, true);
    assert.equal(shown('[data-rook-count-max]').getAttribute('aria-pressed'), 'true');
    shown('[data-rook-count-dec]').key('PageDown');
    assert.equal(shown('[data-rook-count-num]').value, '30');
    shown('[data-rook-count-dec]').key('Home');
    assert.equal(shown('[data-rook-count-num]').value, '1');
    assert.equal(shown('[data-rook-count-dec]').disabled, true);
    // Keyboard in the field: arrows step, Esc goes back to the offerings (the panel stays).
    shown('[data-rook-count-num]').key('ArrowUp');
    assert.equal(shown('[data-rook-count-num]').value, '2');
    shown('[data-rook-count-num]').key('Escape');
    assert.equal(chooser(), null);
    assert.ok(panel(), 'Esc in the chooser leaves the offering panel open');
    assert.equal(document.activeElement, plank.querySelector('[data-rook-some]'));
    // Typed and Enter: gives what was typed.
    plank.querySelector('[data-rook-some]').click();
    shown('[data-rook-count-num]').value = '13';
    shown('[data-rook-count-num]').key('Enter');
    assert.equal(panel(), null, 'giving closes the panel');
    assert.equal(engine.inv.plank, 27);
    assert.match(f._state().lastAction, new RegExp(`^strike:${dmg(13)}:`));
    // The quick picks: 1, then (after the shrine recharges) All.
    const strikeAgain = (pick) => {
      f.runVerbOverride(s, 'rook_prime', engine);
      f.runVerbOverride(s, 'rook_strike', engine);
      row('plank').querySelector(pick).click();
    };
    strikeAgain('[data-rook-give="1"]');
    assert.equal(engine.inv.plank, 26);
    strikeAgain('[data-rook-give="all"]');
    assert.equal(engine.inv.plank || 0, 0);
  });

  /** An online player on a street whose Rook is stunned and whose shrine they primed. */
  async function online(name, inv, { open = true } = {}) {
    document.body.children = [];
    const { rookAttackFeature: f } = await import(`../public/js/features/rook-attack-feature.js?fresh=rook-offer-count-${name}`);
    const TSID = 'LIF12PMQ5121D68';
    const handlers = {};
    const sent = [];
    const toasts = [];
    const s = shrine();
    const client = { me: { id: 7 }, state: 'online', street: TSID, players: [], on: (k, fn) => { (handlers[k] ||= []).push(fn); }, send: (k, p) => { sent.push([k, p]); return true; } };
    const slots = {};
    const engine = baseEngine({
      mode: 'multiplayer', street: { tsid: TSID, hubId: '27' }, streetTsid: TSID, inv,
      PIXI: fakePixi(), stage: fakePixi(), fxLayer: fakePixi(),
      interactables: [s],
      toast: (msg) => toasts.push(msg),
      streetSlot: (id) => (slots[id] ||= {}), query: (k) => (k === 'realtimeClient' ? client : null),
    });
    f.onStreetClear(engine);
    let t = 10000;
    const tick = (dt = 500) => { t += dt; f.onTick(dt, t, engine); };
    for (let i = 0; i < 10; i++) tick();
    const sendRook = (attack) => {
      for (const fn of handlers['msg:rook'] || []) fn({ street: TSID, attack, rooked: {} });
    };
    const sendRookNo = (msg) => {
      for (const fn of handlers['msg:rook_no'] || []) fn(msg);
    };
    const stunned = (primed = { by: 7, name: 'Me', in: 10000 }) => ({ phase: 'stunned', health: 5000, maxHealth: 5000, stun: 125, maxStun: 125, crowd: 1, clock: 120000, orbs: [], primed });
    sendRook(stunned());
    if (open) f.runVerbOverride(s, 'rook_strike', engine);
    return { f, engine, shrine: s, toasts, tick, sendRook, sendRookNo, stunned, strikes: () => sent.filter(([k]) => k === 'rook_strike') };
  }

  it('online: the rook_strike message carries the chosen count, half the stack by default', async () => {
    const { strikes } = await online('mp', { meat: 9 });
    assert.ok(panel(), 'the offering panel opens online');
    row('meat').querySelector('[data-rook-some]').click();
    assert.equal(shown('[data-rook-count-num]').value, '5', 'half of 9, rounded');
    const meat = donationValueFor('meat');
    assert.equal(shown('.count-pop-of').textContent, `5 of 9 · ${mpStrikeDamage({ baseCost: meat, count: 5 })} damage`);
    shown('[data-rook-count-dec]').click();
    shown('[data-rook-count-give]').click();
    assert.equal(panel(), null);
    assert.deepEqual(strikes(), [['rook_strike', { item: 'meat', count: 4 }]]);
  });

  it('online: a stack past the server\'s 999 stops there, and opens at half of it', async () => {
    const { strikes } = await online('mp999', { plank: 1500 });
    assert.equal(row('plank').querySelector('span').textContent, 'Plank ×999');
    row('plank').querySelector('[data-rook-some]').click();
    assert.equal(shown('[data-rook-count-num]').value, '500');
    shown('[data-rook-count-max]').click();
    assert.equal(shown('[data-rook-count-num]').value, '999');
    shown('[data-rook-count-num]').key('Enter');
    assert.deepEqual(strikes(), [['rook_strike', { item: 'plank', count: 999 }]]);
  });

  it('report #1326: low-value raw items online (Planks, Plain Bubbles, Cherries) disable 0-damage buttons and clamp How many to minCount', async () => {
    // baseCost: plank=5 (minCount 2), plain_bubble=2 (minCount 5), cherry=1 (minCount 10)
    await online('mp-low-exact', { plank: 2, plain_bubble: 5, cherry: 10, emblem_zille: 2 });
    // Each of these has minCount === count: no partial count < count deals damage, so How many? is hidden.
    for (const [cls, min] of [['plank', 2], ['plain_bubble', 5], ['cherry', 10]]) {
      const r = row(cls);
      assert.ok(r, `${cls} is listed`);
      const oneBtn = r.querySelector('[data-rook-give="1"]');
      assert.equal(oneBtn.disabled, true, `${cls}: 1 · 0 is disabled`);
      assert.equal(oneBtn.dataset.rookZero, '1', `${cls}: 1 · 0 marked data-rook-zero`);
      assert.match(oneBtn.title, new RegExp(`Need at least ${min}`));
      assert.equal(r.querySelector('[data-rook-some]'), null, `${cls}: How many? hidden when minCount === count`);
      assert.equal(r.querySelector('[data-rook-give="all"]').disabled, false, `${cls}: All is enabled`);
    }
    // Emblem of the shrine's Giant still deals 250 for 1 (minCount 1).
    assert.equal(row('emblem_zille').querySelector('[data-rook-give="1"]').disabled, false);

    // Stacks with partial counts >= minCount show How many? clamped to [minCount, count].
    await online('mp-low-partial', { plank: 3, plain_bubble: 6, cherry: 15 });
    // Plain Bubble (count 6, minCount 5): half is 3, clamped up to 5.
    row('plain_bubble').querySelector('[data-rook-some]').click();
    assert.equal(shown('[data-rook-count-num]').value, '5', 'Plain Bubble ×6 starts at minCount 5, not half (3)');
    assert.equal(shown('.count-pop-of').textContent, '5 of 6 · 1 damage');
    assert.equal(shown('[data-rook-count-give]').textContent, 'Give 5');
    assert.equal(shown('[data-rook-count-dec]').disabled, true, 'minus disabled at minCount 5');
    assert.equal(shown('[data-rook-count-one]').disabled, true, 'Just One disabled when 1 deals 0 damage');
    assert.equal(shown('[data-rook-count-one]').dataset.rookZero, '1');
    shown('[data-rook-count-inc]').click();
    assert.equal(shown('[data-rook-count-num]').value, '6');
    shown('[data-rook-count-dec]').key('Home');
    assert.equal(shown('[data-rook-count-num]').value, '5', 'Home clamps to minCount 5');
    shown('[data-rook-count-dec]').key('PageDown');
    assert.equal(shown('[data-rook-count-num]').value, '5', 'PageDown clamps to minCount 5');

    // Cherry (count 15, minCount 10): half is 8, clamped up to 10; typing 3 previews clamped to 10.
    row('cherry').querySelector('[data-rook-some]').click();
    assert.equal(shown('[data-rook-count-num]').value, '10', 'Cherry ×15 starts at minCount 10, not half (8)');
    assert.equal(shown('.count-pop-of').textContent, '10 of 15 · 1 damage');
    assert.equal(shown('[data-rook-count-dec]').disabled, true);
    const num = shown('[data-rook-count-num]');
    num.value = '3';
    num.dispatch('input');
    assert.equal(shown('.count-pop-of').textContent, '10 of 15 · 1 damage', 'preview clamps to minCount');
    assert.equal(shown('[data-rook-count-give]').textContent, 'Give 10');
    assert.equal(shown('[data-rook-count-dec]').disabled, true);

    // Plank (count 3, minCount 2): starts at 2, minus disabled at 2.
    row('plank').querySelector('[data-rook-some]').click();
    assert.equal(shown('[data-rook-count-num]').value, '2');
    assert.equal(shown('[data-rook-count-dec]').disabled, true);
    assert.equal(shown('[data-rook-count-one]').disabled, true);
  });

  it('report #1326: giveOffering refuses 0-damage strikes without closing or sending rook_strike', async () => {
    const { toasts, strikes } = await online('mp-refuse-zero', { plain_bubble: 12 });
    // Even if 1 · 0 is triggered directly, giveOffering refuses it without closing.
    row('plain_bubble').querySelector('[data-rook-give="1"]').click();
    assert.ok(panel(), 'panel stays open on 0-damage refusal');
    assert.deepEqual(strikes(), []);
    assert.equal(toasts.at(-1), 'Need at least 5 of that to hurt the Rook.');

    // Pressing J (Just One) or typing 3 + Enter in How many? also refuses without closing.
    row('plain_bubble').querySelector('[data-rook-some]').click();
    shown('[data-rook-count-one]').click();
    assert.ok(panel());
    assert.deepEqual(strikes(), []);
    shown('[data-rook-count-num]').key('j');
    assert.ok(panel());
    assert.deepEqual(strikes(), []);
    shown('[data-rook-count-num]').value = '3';
    shown('[data-rook-count-num]').key('Enter');
    assert.ok(panel(), 'typing a 0-damage count and pressing Enter keeps panel open');
    assert.deepEqual(strikes(), []);
    assert.equal(toasts.at(-1), 'Need at least 5 of that to hurt the Rook.');

    // Typing a damaging count (5) and pressing Enter succeeds.
    shown('[data-rook-count-num]').value = '5';
    shown('[data-rook-count-num]').key('Enter');
    assert.equal(panel(), null);
    assert.deepEqual(strikes(), [['rook_strike', { item: 'plain_bubble', count: 5 }]]);
  });

  it('report #1326: updateOfferPanel keeps 0-damage buttons disabled after waiting clears', async () => {
    const { tick, sendRook, stunned } = await online('mp-wait-zero', { plank: 6, meat: 5 });
    row('plank').querySelector('[data-rook-some]').click();
    assert.equal(row('plank').querySelector('[data-rook-give="1"]').disabled, true);
    assert.equal(shown('[data-rook-count-one]').disabled, true);
    assert.equal(row('meat').querySelector('[data-rook-give="1"]').disabled, false);

    // Prime expires -> panel enters waiting state; all give buttons disabled.
    sendRook(stunned(null));
    tick();
    assert.equal(panel().dataset.waiting, 'true');
    assert.equal(row('plank').querySelector('[data-rook-give="all"]').disabled, true);
    assert.equal(shown('[data-rook-count-give]').disabled, true);
    assert.equal(row('meat').querySelector('[data-rook-give="1"]').disabled, true);

    // Shrine re-primed -> waiting clears, damaging buttons re-enable, 0-damage buttons STAY disabled.
    sendRook(stunned());
    tick();
    assert.equal(panel().dataset.waiting, 'false');
    assert.equal(row('plank').querySelector('[data-rook-give="1"]').disabled, true, '1 · 0 stays disabled');
    assert.equal(shown('[data-rook-count-one]').disabled, true, 'Just One stays disabled');
    assert.equal(row('plank').querySelector('[data-rook-give="all"]').disabled, false);
    assert.equal(shown('[data-rook-count-give]').disabled, false);
    assert.equal(row('meat').querySelector('[data-rook-give="1"]').disabled, false);
  });

  it('report #1326: msg:rook_no clears optimistic strike cooldown except when code is recharging', async () => {
    const { f, engine, shrine: s, toasts, sendRookNo, strikes } = await online('mp-rook-no', { meat: 10 });
    // Strike once -> optimistic 3s cooldown (mp.strikeAt) starts.
    row('meat').querySelector('[data-rook-give="1"]').click();
    assert.equal(strikes().length, 1);
    assert.equal(panel(), null);

    // Immediately trying to open the offer panel is blocked by recharging.
    f.runVerbOverride(s, 'rook_strike', engine);
    assert.equal(panel(), null);
    assert.equal(toasts.at(-1), 'The shrine is still recharging.');

    // A 'recharging' refusal keeps the cooldown active.
    sendRookNo({ what: 'strike', code: 'recharging', message: 'The shrine is still recharging.' });
    f.runVerbOverride(s, 'rook_strike', engine);
    assert.equal(panel(), null, 'recharging refusal preserves cooldown');

    // Any other strike refusal clears mp.strikeAt so the player can immediately strike again.
    sendRookNo({ what: 'strike', code: 'no_damage', message: 'That offering was too small.' });
    f.runVerbOverride(s, 'rook_strike', engine);
    assert.ok(panel(), 'non-recharging strike refusal clears optimistic cooldown');
  });

  it('report #1326: dragging an item ranked down the list scrolls both its row and How many chooser into view', async () => {
    // 10 high-value items ahead of plank so plank sits well down the list.
    const inv = {
      emblem_zille: 1,
      meat: 50,
      cheese: 50,
      butter: 50,
      milk_butterfly: 50,
      egg_plain: 50,
      grain: 50,
      flour: 50,
      pumpkin: 50,
      carrot: 50,
      plank: 6,
    };
    const { f, engine, shrine: s } = await online('mp-drag-scroll', inv, { open: false });
    f.rookStrikeWith(s, 'plank', engine);
    assert.ok(panel());
    const r = row('plank');
    const pop = chooser();
    assert.ok(pop, 'How many auto-opens for dragged plank ×6');
    assert.deepEqual(r.scrolled, [{ block: 'nearest' }], 'pickedRow scrolled into view');
    assert.deepEqual(pop.scrolled, [{ block: 'nearest' }], 'opened count popover scrolled into view');

    // Dragging plank ×2 (minCount === count): does not open How many, scrolls row into view, focuses All (not disabled 1 · 0).
    engine.inv.plank = 2;
    f.rookStrikeWith(s, 'plank', engine);
    assert.equal(chooser(), null, 'How many does not open when minCount === count');
    assert.deepEqual(row('plank').scrolled, [{ block: 'nearest' }]);
    assert.equal(document.activeElement, row('plank').querySelector('[data-rook-give="all"]'));
  });
});
