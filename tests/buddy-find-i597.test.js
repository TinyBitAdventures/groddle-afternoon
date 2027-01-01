/**
 * I597: a whole name typed in the Buddies search box finds that one player, with Add buddy
 * (js/buddy-find.js, drawn by js/features/buddies-feature.js; the site's ChatPeople::find, the lookup that
 * starts an IM). Never while typing, never a part of a name, nothing but the name shown.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { page } from './social-fake-dom.js';
import { BUDDY_FIND_TEXT, createBuddyFind, nameHeld, wholeName } from '../public/js/buddy-find.js?v=c215dd65';
import { buddiesFeature } from '../public/js/features/buddies-feature.js?v=b154432b';
import { SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('the lookup (js/buddy-find.js)', () => {
  it('knows a name your lists already hold, whole and in any letter case', () => {
    const list = { buddies: [{ name: 'Moss Quill' }], reverse: [{ name: 'Hazel' }], ignoring: [{ name: 'Grump' }] };
    assert.equal(nameHeld(list, ' moss  quill '), true);
    assert.equal(nameHeld(list, 'HAZEL'), true);
    assert.equal(nameHeld(list, 'grump'), true);
    assert.equal(nameHeld(list, 'moss'), false);
    assert.equal(nameHeld(null, 'moss'), false);
    assert.equal(wholeName('  a \n b '), 'a b');
  });

  it('says found, missing, yourself or failed, and drops an answer to an older name', async () => {
    const waiting = {};
    const asked = [];
    const f = createBuddyFind({ me: () => 1, find: (n) => { asked.push(n); return new Promise((ok, no) => { waiting[n] = { ok, no }; }); } });
    const slow = f.look('Slow');
    const quick = f.look('Juniper  Moss');
    waiting['Juniper Moss'].ok({ player: { id: 8, name: 'Juniper Moss' } });
    await quick;
    waiting.Slow.ok({ player: { id: 9, name: 'Slow' } });
    await slow;
    assert.equal(f.at('juniper moss').state, 'found');
    assert.deepEqual(f.at('juniper moss').player, { id: 8, name: 'Juniper Moss' });
    assert.equal(f.at('Slow'), null);
    await f.look('juniper moss');
    assert.equal(asked.length, 2, 'a name already found is not asked for again');
    for (const [n, a, state] of [['Nobody', { player: null }, 'missing'], ['Ada', { player: { id: 1, name: 'Ada' } }, 'self']]) {
      const p = f.look(n);
      waiting[n].ok(a);
      await p;
      assert.equal(f.at(n).state, state);
    }
    const p = f.look('Ova');
    waiting.Ova.no(Object.assign(new Error('That is a lot of names.'), { status: 429 }));
    await p;
    assert.deepEqual([f.at('Ova').state, f.at('Ova').message], ['failed', 'That is a lot of names.']);
    assert.equal(await f.look('x'.repeat(41)), null);
  });
});

describe('in the People window', () => {
  const saved = {};
  let t;
  let client;
  const calls = [];
  const toasts = [];
  const lists = { limit: 1000, buddies: [], reverse: [], ignoring: [] };
  let refuse = false;

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleBuddies', 'GRODDLE_MP_BOOT', 'addEventListener', 'innerWidth', 'innerHeight']) saved[k] = globalThis[k];
    t = page();
    globalThis.document = t.doc;
    globalThis.addEventListener = () => {};
    globalThis.innerWidth = 1352;
    globalThis.innerHeight = 802;
    t.doc.documentElement = { classList: { contains: () => false } };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Ada' } };
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      const u = new URL(String(url));
      const path = u.pathname.replace('/wp-json/groddle/v1/', '');
      calls.push(`${method} ${path}${u.search}`);
      let status = 200;
      let body = lists;
      if (path === 'chat/people/find') {
        const n = u.searchParams.get('name').toLowerCase();
        body = { player: n === 'moss' ? { id: 8, name: 'Moss' } : null };
      } else if (method === 'POST') {
        if (refuse) { status = 403; body = { code: 'groddle_buddy_ignored', message: 'That player has blocked you.' }; } else {
          lists.buddies = [...lists.buddies, { id: JSON.parse(init.body).id, name: 'Moss' }];
          body = { ...lists, told: 'proof.sig' };
        }
      }
      return { status, ok: status < 400, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    client = { state: 'online', me: { id: 1, name: 'Ada' }, players: [], sent: [], on: () => () => {}, send(k, p) { this.sent.push({ t: k, ...p }); return true; } };
    buddiesFeature.onTick(16, 0, {
      mode: 'multiplayer', started: true, streetTsid: 'GA5101HF7F429V5', data: {},
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      setData: () => {}, toast: (m) => toasts.push(m), pushActivity: () => {}, openPlayerMenu: () => true, isPlayerMenuOpen: () => false, closePlayerMenu: () => {},
    });
    await wait(10);
    globalThis.groddleBuddies.open();
    await wait(10);
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const $ = (sel) => t.doc.body.querySelector(sel);
  const box = () => $('[data-buddies-q]');
  const words = () => $('[data-buddies-panel]').textContent.replace(/\s+/g, ' ');
  const type = (v) => { box().value = v; box().dispatch('input', {}); };
  const finds = () => calls.filter((c) => c.includes('people/find'));

  it('says so to somebody with no buddies yet, and typing asks for nothing', async () => {
    assert.match(words(), /No buddies yet.*type their whole name above/);
    for (const v of ['m', 'mo', 'mos', 'moss']) type(v);
    await wait(10);
    assert.deepEqual(finds(), []);
    assert.match(words(), /No buddies match that/);
    assert.match($('[data-buddies-find]').textContent, /Find a player named moss/);
  });

  it('Enter finds the one player with that name: the name and Add buddy, and nothing else about them', async () => {
    box().dispatch('keydown', { key: 'Enter' });
    await wait(10);
    assert.deepEqual(finds(), ['GET chat/people/find?name=moss']);
    const row = $('[data-buddies-found="8"]');
    assert.match(words(), /But there is a player with this name\..*Not a buddy yet/);
    assert.equal(row.querySelector('.sw-nm').textContent, 'Moss');
    assert.equal(row.querySelector('img'), null);
    assert.equal(row.querySelector('.social-dot'), null);
    assert.equal(row.querySelector('[data-buddies-find-add]').textContent, 'Add buddy');
  });

  it('a player who blocked you: the same words as any other add', async () => {
    refuse = true;
    $('[data-buddies-find-add]').click();
    await wait(10);
    refuse = false;
    assert.equal(toasts.at(-1), 'That player has blocked you.');
    assert.ok($('[data-buddies-find-add]'), 'not added');
  });

  it('Add buddy adds them, tells them, and they are a buddy row now', async () => {
    $('[data-buddies-find-add]').click();
    await wait(10);
    assert.ok(calls.includes('POST buddies'));
    assert.deepEqual(client.sent.filter((m) => m.t === 'buddy_tell'), [{ t: 'buddy_tell', token: 'proof.sig' }]);
    assert.equal($('[data-buddies-found="8"]'), null);
    assert.ok($('[data-buddy="8"]'));
    assert.equal($('[data-buddies-find]'), null, 'nothing more to look for');
  });

  it('a part of a buddy\'s name can still be somebody else\'s whole name; nobody has it, and it says so', async () => {
    type('mos');
    assert.ok($('[data-buddy="8"]'));
    $('[data-buddies-find]').click();
    await wait(10);
    assert.match(words(), new RegExp(BUDDY_FIND_TEXT.missing));
    type('');
    assert.equal($('[data-buddies-find]'), null);
  });
});

describe('the site (ChatPeople::find)', { skip: dbSkip }, () => {
  it('answers a whole name only, and holds one player to its limit', () => {
    const r = runFixture('profiles/find-player-i597.php', [engineDir, SITE_DIR]);
    assert.equal(r.error, undefined);
    assert.deepEqual(r.whole, { player: { id: 12, name: 'Juniper Moss' } });
    assert.deepEqual(r.part, { player: null });
    assert.deepEqual(r.wild, { player: null });
    assert.deepEqual(r.limit, { answered: r.max, status: 429 });
    assert.equal(r.other, 200, 'another player still finds');
  });
});
