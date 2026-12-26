/**
 * Regression tests for the Dec 17 triage batch:
 * - #1465 (flask): Group Hall vote submission crash on real DOM HTMLCollection + visible open-vote flag on the board (I529).
 * - #1463 (Dr Flavius): "Show recipes" on multi-recipe pack ingredients opens Make's all-tools search list for that item.
 * - #1462 (Yen): Owner's home street signpost renders a visible clickable "Edit" button and adds Edit your signpost to Back to Ur.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FakeEl, fakePixi } from './fake-scene.js';
import { HALL_GOALS_TEXT, setHallGoals } from '../public/js/hall-goals.js?v=0664c72c';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { setHallDemo } from '../public/js/hall-demo.js?v=2e5aa8b5';
import { hallGoalsFeature, openBoard } from '../public/js/features/hall-goals-feature.js?v=7ea89c39';
import { closeNoteView } from '../public/js/note-view.js?v=309ed2ae';
import { ensureMakingItems, loadRecipeCatalogFromFile, searchRecipes } from '../public/js/making.js?v=a1bd2472';

const ROOT = join(import.meta.dirname, '..');
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));

/** Wrap an Array in an HTMLCollection-like iterable (no .find/.map/.filter, matching real browsers). */
function htmlCollectionOf(arr) {
  return {
    get length() { return arr.length; },
    item(i) { return arr[i] ?? null; },
    [Symbol.iterator]() { return arr[Symbol.iterator](); },
  };
}

class RealDomLikeEl extends FakeEl {
  constructor(tag, doc) {
    super(tag, doc);
    this._list = [];
    Object.defineProperty(this, 'children', {
      get: () => htmlCollectionOf(this._list),
      enumerable: true,
    });
  }
  appendChild(child) {
    if (child && !this._list.includes(child)) this._list.push(child);
    if (child) child.parentNode = this;
    return child;
  }
  replaceChildren(...nodes) {
    this._list = [];
    for (const n of nodes) if (n) this.appendChild(n);
  }
  set innerHTML(v) {
    if (v === '') this._list = [];
  }
  get innerHTML() { return ''; }
  _matches(el, sel) {
    if (!el || typeof el !== 'object') return false;
    for (const part of String(sel).split(',').map((s) => s.trim())) {
      if (part.startsWith('[') && part.endsWith(']')) {
        const inner = part.slice(1, -1);
        const [k, raw] = inner.split('=');
        const val = raw ? raw.replace(/^["']|["']$/g, '') : null;
        if (el.attrs && k in el.attrs && (val === null || String(el.attrs[k]) === val)) return true;
      } else if (el.tagName && el.tagName.toLowerCase() === part.toLowerCase()) {
        return true;
      }
    }
    return false;
  }
  querySelector(sel) {
    const walk = (nodes) => {
      for (const n of nodes) {
        if (this._matches(n, sel)) return n;
        if (n?._list?.length) {
          const hit = walk(n._list);
          if (hit) return hit;
        }
      }
      return null;
    };
    return walk(this._list);
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (nodes) => {
      for (const n of nodes) {
        if (n && typeof n === 'object') {
          if (this._matches(n, sel)) out.push(n);
          if (n._list?.length) walk(n._list);
        }
      }
    };
    walk(this._list);
    return out;
  }
}

function makeFakeDoc() {
  const head = new RealDomLikeEl('head', null);
  const body = new RealDomLikeEl('body', null);
  const doc = {
    head,
    body,
    getElementById(id) {
      const walk = (nodes) => {
        for (const n of nodes) {
          if (n?.id === id) return n;
          if (n?._list?.length) {
            const hit = walk(n._list);
            if (hit) return hit;
          }
        }
        return null;
      };
      return walk(body._list) || walk(head._list);
    },
    createElement(tag) {
      return new RealDomLikeEl(tag, doc);
    },
    createTextNode(t) {
      return { textContent: String(t) };
    },
    addEventListener() {},
    removeEventListener() {},
  };
  head.ownerDocument = doc;
  body.ownerDocument = doc;
  return doc;
}

afterEach(() => {
  hallGoalsFeature._reset();
  setHallFeatures(false);
  setHallDemo(null);
});

describe('#1465: Group Hall voting HTMLCollection fix & open-vote bulletin board flag', () => {
  it('submitting a new vote succeeds when row.children is a non-Array HTMLCollection and displays the board flag', async () => {
    const prevDoc = globalThis.document;
    const prevPixi = globalThis.PIXI;
    const doc = makeFakeDoc();
    globalThis.document = doc;
    globalThis.PIXI = fakePixi;
    try {
      setHallFeatures(true);
      setHallGoals(true);

      const job = '692';
      const tsid = HALL_STREET_JOBS[job].tsid;
      const PIXI = fakePixi;
      const entityLayer = new PIXI.Container();
      const targets = [];
      let openMotions = [];
      let createdPayload = null;

      const api = {
        async hallBoardMotions() {
          return {
            motions: openMotions,
            openCount: openMotions.filter((m) => m.status === 'open').length,
            max: 20,
            maxOpen: 5,
            maxTitleChars: 120,
            maxBodyChars: 500,
            maxOptionChars: 80,
            maxOptions: 5,
            canPropose: true,
          };
        },
        async createHallBoardMotion(_gid, payload) {
          createdPayload = payload;
          const m = {
            id: 77,
            title: payload.title,
            body: payload.body || '',
            options: payload.options,
            tallies: payload.options.map(() => 0),
            totalVotes: 0,
            myVote: null,
            status: 'open',
            author: { id: 1, name: 'flask' },
            at: new Date().toISOString(),
            closesAt: null,
            closedAt: null,
            closedBy: null,
            canClose: true,
            canDelete: true,
          };
          openMotions = [m];
          return { motion: m, ...(await api.hallBoardMotions()) };
        },
      };

      const handlers = new Map();
      const fakeClient = {
        state: 'online',
        on(ev, fn) {
          if (!handlers.has(ev)) handlers.set(ev, []);
          handlers.get(ev).push(fn);
          return () => {};
        },
        send() { return true; },
      };

      const engine = {
        mode: 'multiplayer',
        PIXI,
        entityLayer,
        streetTsid: tsid,
        platforms: [{ x1: -2000, y1: 0, x2: 2000, y2: 0 }],
        inv: {},
        register(t) { targets.push(t); return t; },
        unregister(t) {
          const i = targets.indexOf(t);
          if (i >= 0) targets.splice(i, 1);
        },
        setData() {},
        query(name) {
          if (name === 'groupHallOwner') return { group: { id: 42, name: 'Doon-Doon-Doon' } };
          if (name === 'myGroupList') return [{ id: 42, name: 'Doon-Doon-Doon', role: 'admin', hall: { job } }];
          return null;
        },
      };

      hallGoalsFeature._setMotionsApi(api);
      hallGoalsFeature._setClient(fakeClient, engine);
      hallGoalsFeature.onStreetEnter({ bounds: { l: -1000, t: -500 } }, engine);

      // Deliver hall_goals with an active Giant's Request (so votes live behind it, as flask reported)
      for (const fn of handlers.get('msg:hall_goals') || []) {
        fn({
          on: true,
          group: 42,
          job,
          req: { id: 'bring_planks', giant: 'mab', target: 40, total: 5, mine: 0, done: 0, by: [] },
          seed: null,
        });
      }
      await wait(25);

      const boardTarget = targets.find((t) => t.hallGoal === 'board');
      assert.ok(boardTarget, 'bulletin board target spawned');
      assert.equal(boardTarget.sprite.children.some((c) => c?.label === 'hall-board-vote-flag'), false, 'no flag while 0 votes open');
      assert.equal(hallGoalsFeature.verbsFor(boardTarget, engine).some((v) => v.id === 'hall_goal_votes'), false);

      // Open board on Votes tab and submit a new vote using non-Array HTMLCollection children
      assert.equal(openBoard(engine, 'votes'), true);
      await wait(25);

      const form = doc.body.querySelector('[data-hall-motion-form]');
      assert.ok(form, 'motion form rendered');
      const titleInput = form.querySelector('[data-hall-motion-title]');
      const optInputs = form.querySelectorAll('[data-hall-motion-opt-input]');
      assert.equal(optInputs.length, 2);
      titleInput.value = 'Paint the hall roof green?';
      optInputs[0].value = 'Yes, green!';
      optInputs[1].value = 'Keep it wood';

      // Verify row.children truly has NO .find() method (regression guard for #1465)
      const optsBox = form.querySelector('[data-hall-motion-options]');
      assert.equal(typeof optsBox.children.find, 'undefined');
      assert.equal(typeof Array.from(optsBox.children)[0].children.find, 'undefined');

      await form.listeners.submit[0]({ preventDefault() {} });
      await wait(25);

      assert.ok(createdPayload, 'createHallBoardMotion was called without TypeError');
      assert.equal(createdPayload.title, 'Paint the hall roof green?');
      assert.deepEqual(createdPayload.options, ['Yes, green!', 'Keep it wood']);

      // Open-vote flag now appears on the board sprite, subtitle, and verb menu
      const flag = boardTarget.sprite.children.find((c) => c?.label === 'hall-board-vote-flag');
      assert.ok(flag, 'vote-open flag pinned to the bulletin board sprite');
      assert.match(boardTarget.subtitle, /Vote open/);
      const verbs = hallGoalsFeature.verbsFor(boardTarget, engine);
      assert.ok(verbs.some((v) => v.id === 'hall_goal_votes' && v.label === HALL_GOALS_TEXT.votesVerb(1)));
    } finally {
      closeNoteView({ silent: true });
      globalThis.document = prevDoc;
      globalThis.PIXI = prevPixi;
    }
  });
});

describe('#1463: Show recipes on pack ingredients opens the all-tools search list', () => {
  it('game.js routes multi-recipe ingredients to openMakePanel({ search: slot.label }) and clears tool filter', () => {
    const gameSrc = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(gameSrc, /if \(!slot\.isTool && relatedRecipes\.length > 1\) \{\s*\/\/ #1463:[^\n]*\n\s*openMakePanel\(null, \{ search: slot\.label \}\);\s*return;\s*\}/);
    assert.match(gameSrc, /function openMakePanel\(station = null, \{ tool = null, pinned = false, search = '' \} = \{\}\)/);
    assert.match(gameSrc, /const openTool = searchQuery \? null : makeOpeningTool\(/);
    assert.match(gameSrc, /makeSearchQuery = searchQuery;/);
  });

  it('searchRecipes("Snail") finds all Snail recipes across tools rather than just Chair', async () => {
    await loadRecipeCatalogFromFile(join(ROOT, 'public/assets/content/recipes.json'));
    ensureMakingItems();
    const snailRecipes = searchRecipes('Snail', { tool: 'all' });
    assert.ok(snailRecipes.length >= 20, `expected 20+ snail recipes, got ${snailRecipes.length}`);
    assert.ok(snailRecipes.some((r) => /chair/i.test(r.name)));
    assert.ok(snailRecipes.some((r) => /bench/i.test(r.name)));
  });
});

describe('#1462: Edit your signpost is directly clickable on the owner signpost and in Back to Ur menu', () => {
  it('home-street-mp-feature.js adds the owner Edit signBoard and decorates home_return_marker verbs', () => {
    const mpSrc = readFileSync(join(ROOT, 'public/js/features/home-street-mp-feature.js'), 'utf8');
    assert.match(mpSrc, /editArm\.label = 'signpost-edit-button';/);
    assert.match(mpSrc, /verbId: 'sign_edit',\s*tip: T\.editVerb,/);
    assert.match(mpSrc, /decorateVerbs\(target, verbs\) \{\s*if \(!session \|\| target\?\.classId !== 'home_return_marker' \|\| session\.where\(\) !== 'street'\) return verbs;/);
    assert.match(mpSrc, /if \(session && target\?\.classId === 'home_return_marker' && verbId === 'sign_edit' && session\.where\(\) === 'street'\)/);
  });
});
