/**
 * #2223: Key Ring unclickable + lag/crash on phone, plus window-stack.js shade stacking mismatch.
 *
 * Verifies:
 *  1. `ringCanTakeOut` matches `ringTakeOut` across randomized pack/bag/badge states with zero JSON clones.
 *  2. Opening and refreshing the Key Ring Tickets tab with 25 tickets invokes `layoutPack` O(1) times
 *     (not O(N)), performs zero `JSON.parse` deep-clones, and avoids redundant `packDropBlocked` sweeps.
 *  3. `loadKeys`/`loadAccess` resolving with unchanged state does NOT replace DOM buttons, and header/tab
 *     controls stay intact across body redraws.
 *  4. Toggling `hidden` on a shade wrapper (`.kring-shade`, `.keys-shade`, etc.) raises and settles its
 *     dialog in `window-stack.js`, while `NOT_WINDOW_SELECTOR` shades (`.hotkeys-shade`) are ignored.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { layoutPack, ringCanTakeOut, ringPutOn, ringTakeOut, moveStack } from '../public/js/pack-slots.js?v=faee49b7';
import { isRingClass, isRingTicket, cleanKeyRingSave, setKeyRingChoice } from '../public/js/key-ring.js?v=83353557';
import { PARADISE_COURSES } from '../public/js/paradise-flight.js?v=c1b914e3';
import { bagsFeature, KEEP_VERB } from '../public/js/features/bags-feature.js?v=743399c3';
import { keyRingFeature } from '../public/js/features/key-ring-feature.js?v=1db0e651';
import { createWindowStack } from '../public/js/window-stack.js?v=d4d0aa12';

const ring = (auto = true) => ({ takes: isRingClass, auto });
const O = (extra = {}) => ({ capacity: 16, catalog: ITEM_CATALOG, packing: 'tight', ...extra });
const ON = (extra = {}) => O({ ring: ring(), ...extra });

/** Minimal DOM implementation sufficient to exercise key-ring-feature.js in Node. */
function makeFakeDom() {
  class FakeEl {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.dataset = {};
      this.style = {};
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.hidden = false;
      this.scrollTop = 0;
      this._text = '';
      this._html = '';
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.body || cur === doc.head) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get id() { return this.attrs.id || ''; }
    set id(v) { this.attrs.id = String(v); }
    get className() { return this.attrs.class || ''; }
    set className(v) { this.attrs.class = String(v); }
    get textContent() {
      if (this.children.length) return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
      return this._text;
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v ?? '');
    }
    get innerHTML() { return this._html; }
    set innerHTML(v) { this._html = String(v ?? ''); }
    setAttribute(k, v) {
      const val = String(v);
      this.attrs[k] = val;
      if (k === 'hidden') this.hidden = true;
      if (k.startsWith('data-')) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[prop] = val;
      }
    }
    getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          this._text += n;
        } else if (n && typeof n === 'object') {
          n.remove?.();
          n.parentElement = this;
          this.children.push(n);
        }
      }
    }
    insertBefore(node, ref) {
      node.remove?.();
      node.parentElement = this;
      const idx = this.children.indexOf(ref);
      if (idx >= 0) this.children.splice(idx, 0, node);
      else this.children.push(node);
    }
    replaceChildren(...nodes) {
      for (const c of this.children) if (c && typeof c === 'object') c.parentElement = null;
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    remove() {
      if (!this.parentElement) return;
      const i = this.parentElement.children.indexOf(this);
      if (i >= 0) this.parentElement.children.splice(i, 1);
      this.parentElement = null;
    }
    focus() { doc.activeElement = this; }
    matches(sel) {
      return sel.split(',').some((part) => {
        const s = part.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.className.split(/\s+/).includes(s.slice(1));
        if (s === '[data-kr]') return Object.hasOwn(this.attrs, 'data-kr');
        if (s === '[role="tab"][aria-selected="true"]') return this.attrs.role === 'tab' && this.attrs['aria-selected'] === 'true';
        const attr = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(s);
        if (attr) return attr[2] !== undefined ? this.attrs[attr[1]] === attr[2] : Object.hasOwn(this.attrs, attr[1]);
        return this.tagName === s.toUpperCase();
      });
    }
    closest(sel) {
      for (let cur = this; cur; cur = cur.parentElement) if (cur.matches?.(sel)) return cur;
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (typeof c !== 'object') continue;
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const head = new FakeEl('head');
  const body = new FakeEl('body');
  const doc = {
    head,
    body,
    activeElement: body,
    createElement: (tag) => new FakeEl(tag),
    getElementById: (id) => head.querySelector(`#${id}`) || body.querySelector(`#${id}`),
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
  };
  return doc;
}

describe('#2223 ringCanTakeOut fast room check', () => {
  it('matches ringTakeOut across 400 randomized pack/bag/badge states with zero JSON.parse calls', () => {
    let seed = 42;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const ringClasses = ['door_key_1', 'door_key_9', 'race_ticket', 'drink_ticket', 'bag_greeter_badge'];
    const fillers = Object.keys(ITEM_CATALOG).filter((c) => !isRingClass(c) && !c.startsWith('bag_')).slice(0, 24);
    const inv = { bag_generic: 1 };
    let prefs = null;
    const origParse = JSON.parse;
    let fastParseCalls = 0;

    for (let i = 0; i < 400; i += 1) {
      const mode = [ON(), O({ ring: ring(false) }), ON({ packing: 'fixed' })][rnd(3)];
      const action = rnd(6);
      if (action === 0) {
        const c = ringClasses[rnd(ringClasses.length)];
        inv[c] = c === 'bag_greeter_badge' ? 1 : (inv[c] || 0) + 1 + rnd(4);
      } else if (action === 1) {
        const c = fillers[rnd(fillers.length)];
        inv[c] = (inv[c] || 0) + 1;
      } else if (action === 2) {
        const c = fillers[rnd(fillers.length)];
        inv[c] = Math.max(0, (inv[c] || 0) - 1);
      } else if (action === 3) {
        const c = ringClasses[rnd(ringClasses.length)];
        prefs = ringPutOn(inv, prefs, c, null, mode).prefs;
      } else if (action === 4) {
        const c = ringClasses[rnd(ringClasses.length)];
        prefs = ringTakeOut(inv, prefs, c, 1, mode).prefs;
      } else {
        const l0 = layoutPack(inv, prefs, mode);
        const k = l0.pack.slots.findIndex((s) => s.kind === 'stack');
        if (k >= 0 && l0.bags.b1) prefs = moveStack(inv, prefs, { container: 'pack', index: k }, { bag: 'b1' }, mode).prefs;
      }

      const layout = layoutPack(inv, prefs, mode);
      prefs = layout.prefs;
      for (const cls of ringClasses) {
        JSON.parse = (...args) => { fastParseCalls += 1; return origParse(...args); };
        let fast;
        try {
          fast = ringCanTakeOut(layout, cls, 1, mode);
        } finally {
          JSON.parse = origParse;
        }
        const slow = ringTakeOut(inv, prefs, cls, 1, mode).ok;
        assert.equal(fast, slow, `mismatch for ${cls} at step ${i} (used=${layout.used}, ring=${layout.ring[cls] || 0})`);
      }
    }
    assert.equal(fastParseCalls, 0, 'ringCanTakeOut must never JSON.parse/deep-clone');
  });
});

describe('#2223 Key Ring Tickets tab performance and DOM stability', () => {
  it('opens and refreshes 25 tickets with O(1) layoutPack calls, zero JSON.parse clones, and no DOM wipe on unchanged async load', async () => {
    const prevDoc = globalThis.document;
    const doc = makeFakeDom();
    globalThis.document = doc;
    setKeyRingChoice(cleanKeyRingSave({ on: true, auto: true }));

    // Build 25 distinct real ring-ticket classes (Paradise tickets + race/drink/gameshow/cards).
    const paradiseIds = Object.values(PARADISE_COURSES).map((c) => c.ticketId).filter(Boolean);
    const ticketClasses = [
      ...new Set([
        ...paradiseIds,
        'paradise_ticket_beam_me_down',
        'drink_ticket',
        'gameshow_ticket',
        'upgrade_card_reshuffle',
        'upgrade_card_instant_resurrection',
        'race_ticket',
        'race_ticket_it_game',
        'race_ticket_hogtied_piggy',
        'race_ticket_grab_em_good',
        'race_ticket_crystals',
        'race_ticket_quoin_grab',
        'race_ticket_race_a',
        'race_ticket_race_b',
        'race_ticket_race_c',
        'race_ticket_race_d',
        'race_ticket_race_e',
      ]),
    ].filter(isRingTicket).slice(0, 25);
    assert.equal(ticketClasses.length, 25, 'need 25 distinct ticket classes');

    // Inventory with 25 ringed tickets + 1 kept non-ring item so keptWhy is active.
    const rawInv = { grain: 1 };
    for (const cls of ticketClasses) rawInv[cls] = 3;

    // Sentinel probe: `'apple'` is NOT in rawInv, so only `layoutPack -> classOrder` reads it.
    let layoutPackCalls = 0;
    const inv = new Proxy(rawInv, {
      get(target, prop, receiver) {
        if (prop === 'apple') layoutPackCalls += 1;
        return Reflect.get(target, prop, receiver);
      },
    });

    let resolveKeys;
    let resolveAccess;
    const deskStub = {
      keys: { own: [], received: [] },
      access: { places: {} },
      busy: false,
      visiting: '',
      alreadyHere: '',
      loadKeys: () => new Promise((r) => { resolveKeys = r; }),
      loadAccess: () => new Promise((r) => { resolveAccess = r; }),
      candidates: () => [],
      given: () => [],
    };

    let dropBlockedCalls = 0;
    let packVerbsForCalls = 0;
    let queryRingLayoutCalls = 0;

    const engine = {
      mode: 'multiplayer',
      started: true,
      inv,
      unlockedAchievements: [],
      param: () => null,
      setData: () => {},
      save: () => {},
      updateHud: () => {},
      playSound: () => {},
      itemDesc: () => 'A ticket.',
      packUseInfo: () => ({ verb: 'Use', usable: true, message: '' }),
      packDropBlocked(cls) {
        dropBlockedCalls += 1;
        return bagsFeature.packIsKept?.(cls) ? 'kept' : '';
      },
      packVerbsFor(cls) {
        packVerbsForCalls += 1;
        // Exercise real bagsFeature.packVerbs alongside a gift verb to prove no O(N) layoutPack storm.
        const bagVerbs = bagsFeature.packVerbs(cls, engine) || [];
        return [...bagVerbs, { id: 'gift_give_to', label: 'Give', enabled: true, reason: '', tooltip: '' }];
      },
      query(hook, ...args) {
        if (hook === 'houseKeysDesk') return deskStub;
        if (hook === 'packRingLayout') { queryRingLayoutCalls += 1; return bagsFeature.packRingLayout(...args); }
        if (typeof bagsFeature[hook] === 'function') return bagsFeature[hook](...args);
        return null;
      },
    };

    const origParse = JSON.parse;
    let jsonParseCalls = 0;

    try {
      bagsFeature.restore(null);
      bagsFeature.init(engine);
      // Mark grain as kept so bagsFeature's keeper (`anyKept()`) is active.
      bagsFeature.runPackVerb('grain', KEEP_VERB, engine);
      // Hang all 25 tickets on the ring before opening.
      bagsFeature.packRingAll(engine);

      // Reset counters before measuring open + ticks.
      layoutPackCalls = 0;
      dropBlockedCalls = 0;
      packVerbsForCalls = 0;
      queryRingLayoutCalls = 0;
      jsonParseCalls = 0;
      JSON.parse = (...args) => { jsonParseCalls += 1; return origParse(...args); };

      keyRingFeature.init(engine);
      keyRingFeature.keyRingOpen('tickets', engine);

      const layoutAfterOpen = layoutPackCalls;
      const verbsAfterOpen = packVerbsForCalls;
      assert.ok(layoutAfterOpen <= 2, `open(25 tickets) called layoutPack ${layoutAfterOpen} times (expected O(1), <= 2)`);
      assert.equal(jsonParseCalls, 0, 'open(25 tickets) must not call JSON.parse');
      assert.equal(dropBlockedCalls, 0, 'closed More rows must not call packDropBlocked per ticket');
      assert.equal(verbsAfterOpen, 25, `packVerbsFor should run once per ticket (got ${verbsAfterOpen}, not 50-150)`);
      assert.equal(queryRingLayoutCalls, 1, 'open/render should query packRingLayout once (reused for signature)');

      // Capture live DOM button references before async loadKeys/loadAccess resolves.
      const tabTicketsBefore = doc.getElementById('key-ring-tab-tickets');
      const tabDoorBefore = doc.getElementById('key-ring-tab-door');
      const closeBtnBefore = doc.querySelector('.kring-x');
      const firstTicketBtnBefore = doc.querySelector('[data-ticket]')?.querySelector('button');
      assert.ok(tabTicketsBefore && closeBtnBefore && firstTicketBtnBefore, 'expected rendered controls');

      // Resolve loadKeys and loadAccess with unchanged state: must NOT wipe/replace DOM nodes!
      resolveKeys();
      resolveAccess();
      await Promise.resolve();
      await Promise.resolve();

      assert.strictEqual(doc.getElementById('key-ring-tab-tickets'), tabTicketsBefore, 'tab button preserved after unchanged async load');
      assert.strictEqual(doc.getElementById('key-ring-tab-door'), tabDoorBefore, 'door tab preserved after unchanged async load');
      assert.strictEqual(doc.querySelector('.kring-x'), closeBtnBefore, 'close button preserved after unchanged async load');
      assert.strictEqual(doc.querySelector('[data-ticket]')?.querySelector('button'), firstTicketBtnBefore, 'ticket action button preserved — no mid-tap DOM wipe');
      assert.equal(layoutPackCalls, layoutAfterOpen, 'unchanged async check reuses cached layoutPack (0 extra calls)');

      // Simulate 5 onTick refreshes with unchanged state: 0 extra layoutPack calls, 0 JSON.parse calls, DOM untouched.
      const origNow = Date.now;
      let fakeNow = origNow() + 10_000;
      Date.now = () => fakeNow;
      try {
        for (let t = 0; t < 5; t += 1) {
          fakeNow += 500;
          keyRingFeature.onTick(0.4, fakeNow, engine);
        }
      } finally {
        Date.now = origNow;
      }
      assert.equal(layoutPackCalls, layoutAfterOpen, '5 unchanged ticks must trigger 0 extra layoutPack calls');
      assert.equal(jsonParseCalls, 0, '5 unchanged ticks must trigger 0 JSON.parse calls');
      assert.strictEqual(doc.querySelector('[data-ticket]')?.querySelector('button'), firstTicketBtnBefore, 'DOM buttons untouched across unchanged ticks');

      // Mutate 1 ticket count and tick: layoutPack runs only +1 time (O(1)), and shell buttons stay identical!
      rawInv[ticketClasses[0]] = 4;
      const beforeMut = layoutPackCalls;
      const origNow2 = Date.now;
      Date.now = () => origNow2() + 50_000;
      try {
        keyRingFeature.onTick(0.4, Date.now(), engine);
      } finally {
        Date.now = origNow2;
      }
      assert.equal(layoutPackCalls - beforeMut, 1, 'refresh after inv change runs layoutPack exactly once (O(1))');
      assert.equal(jsonParseCalls, 0, 'refresh after inv change runs 0 JSON.parse calls');
      assert.strictEqual(doc.getElementById('key-ring-tab-tickets'), tabTicketsBefore, 'tab button survives body redraw');
      assert.strictEqual(doc.querySelector('.kring-x'), closeBtnBefore, 'close button survives body redraw');

      keyRingFeature.keyRingToggle(engine);
    } finally {
      JSON.parse = origParse;
      globalThis.document = prevDoc;
      setKeyRingChoice(cleanKeyRingSave(undefined));
    }
  });
});

describe('#2223 window-stack.js raises shade-wrapped dialogs when hidden toggles', () => {
  it('reopening a .kring-shade wrapper raises it above newer windows and closing settles them back', async () => {
    const observers = [];
    class FakeMutationObserver {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe() {}
      disconnect() {}
      emit(records) { this.cb(records); }
    }

    const sels = (sel) => sel.split(',').map((s) => s.trim());
    const all = [];
    const body = { nodeType: 1, tagName: 'BODY', id: '', parentElement: null, children: [] };
    const doc = {
      body,
      documentElement: { nodeType: 1, tagName: 'HTML', id: '' },
      defaultView: {
        MutationObserver: FakeMutationObserver,
        getComputedStyle: (e) => ({
          position: e.cssZ == null ? 'static' : 'fixed',
          zIndex: e.cssZ == null ? 'auto' : e.style.zIndex || String(e.cssZ),
        }),
      },
      addEventListener() {},
      querySelectorAll: (sel) => all.filter((e) => e.matches(sel)),
    };

    const make = (as, z, parent, { hidden = false } = {}) => {
      const e = {
        nodeType: 1,
        as,
        cssZ: z,
        style: { zIndex: '' },
        dataset: {},
        hidden,
        isConnected: true,
        parentElement: parent,
        children: [],
        id: '',
        getClientRects: () => (e.hidden || parent?.hidden ? [] : [1]),
        matches: (sel) => sels(sel).includes(as),
        closest: (sel) => (sels(sel).includes(as) ? e : parent?.closest?.(sel) || null),
        querySelector: (sel) => e.querySelectorAll(sel)[0] || null,
        querySelectorAll: (sel) => {
          const out = [];
          const walk = (n) => {
            for (const c of n.children) {
              if (c.matches(sel)) out.push(c);
              walk(c);
            }
          };
          walk(e);
          return out;
        },
      };
      parent.children.push(e);
      all.push(e);
      return e;
    };

    const kringShade = make('.kring-shade', 74, body, { hidden: true });
    make('[role="dialog"][aria-modal="true"]', null, kringShade);

    const quest = make('.quest-dialogue', 510, body, { hidden: true });

    const hotkeysShade = make('.hotkeys-shade', 95, body, { hidden: true });
    make('[role="dialog"][aria-modal="true"]', null, hotkeysShade);

    const zNow = (e) => Number(e.style.zIndex || e.cssZ);
    const stack = createWindowStack({ doc });
    stack.install();
    assert.equal(observers.length, 1);
    const obs = observers[0];

    const toggleHidden = (el, nextHidden) => {
      const wasHidden = el.hidden;
      el.hidden = nextHidden;
      obs.emit([{ type: 'attributes', target: el, attributeName: 'hidden', oldValue: wasHidden ? '' : null }]);
    };

    // 1. Open Key Ring via its shade wrapper, then open a higher-CSS-z quest dialogue over it.
    toggleHidden(kringShade, false);
    await Promise.resolve();
    assert.equal(stack.top(), kringShade);

    toggleHidden(quest, false);
    await Promise.resolve();
    assert.ok(zNow(quest) > zNow(kringShade), `newer quest (${zNow(quest)}) sits over older key ring (${zNow(kringShade)})`);
    assert.equal(stack.top(), quest);

    // 2. Close Key Ring via its shade wrapper: quest settles back to its base z (510).
    toggleHidden(kringShade, true);
    await Promise.resolve();
    assert.equal(zNow(quest), 510);
    assert.equal(kringShade.dataset.windowZ, undefined);

    // 3. Reopen Key Ring via its shade wrapper: MUST raise above the still-open quest dialogue!
    toggleHidden(kringShade, false);
    await Promise.resolve();
    assert.ok(zNow(kringShade) > zNow(quest), `reopened key ring (${zNow(kringShade)}) must raise above quest (${zNow(quest)})`);
    assert.equal(stack.top(), kringShade);

    // 4. NOT_WINDOW_SELECTOR shade (.hotkeys-shade) toggling hidden must NOT join the stack.
    toggleHidden(hotkeysShade, false);
    await Promise.resolve();
    assert.equal(stack.top(), kringShade, '.hotkeys-shade must remain excluded from window stack');
  });
});
