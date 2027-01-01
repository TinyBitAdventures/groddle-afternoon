/**
 * I1221: signed in, the Encyclopedia's region maps tick the streets your character has been to, dot the ones it has
 * not and count them. Glitch's region pages put a green tick beside each street you had visited (seen in players'
 * pictures of the old website). The pages are one file for everybody, kept in a shared cache, so the list is an answer
 * of its own: groddle/v1/streets/mine (groddle-afternoon-site src/StreetLive.php), signed in only, never kept, the
 * reader's own whatever the request says. Run: node --test tests/encyclopedia-walked-streets-i1221.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { WALKED_TEXT, markWalked, myStreets } from '../public/encyclopedia/map.js?v=e21656fb';
import { HAS_PHP, PHP } from './php.js';

const pub = join(import.meta.dirname, '..', 'public');
const HOME = 'https://groddle.localhost/';
const json = (data, ok = true) => ({ ok, json: async () => data, text: async () => String(data) });

/** A site that answers `heartbeat`, `nonce` and `mine`, and keeps what was asked. */
function site({ beat = { success: false }, nonce = json('abcdef0123'), mine = json({ streets: ['GA1'] }) } = {}) {
  const asked = [];
  const fetchFn = async (url, init = {}) => {
    asked.push([String(url).replace(HOME, ''), init]);
    if (String(url).includes('heartbeat')) return json(beat);
    return String(url).includes('rest-nonce') ? nonce : mine;
  };
  return { asked, fetchFn };
}

describe('I1221 asking for the list', () => {
  it('signed out: one ask that answers 200, and the page is left as it is', async () => {
    const s = site({ beat: { 'wp-auth-check': false, server_time: 1 } });
    assert.equal(await myStreets(HOME, s.fetchFn), null);
    assert.deepEqual(s.asked.map(([u]) => u), ['wp-admin/admin-ajax.php?action=heartbeat']);
  });

  it('signed in: the list, with the sign-in and its nonce, kept nowhere, and no id in the ask', async () => {
    const s = site();
    assert.deepEqual(await myStreets(HOME, s.fetchFn), ['GA1']);
    const [url, init] = s.asked.at(-1);
    assert.equal(url, 'wp-json/groddle/v1/streets/mine');
    assert.equal(init.headers['X-WP-Nonce'], 'abcdef0123');
    for (const [, i] of s.asked) assert.deepEqual([i.cache, i.credentials], ['no-store', 'same-origin']);
  });

  it('without a character, without a nonce or without the site: nothing', async () => {
    assert.equal(await myStreets(HOME, site({ mine: json({ streets: null }) }).fetchFn), null);
    assert.equal(await myStreets(HOME, site({ nonce: json('0', false) }).fetchFn), null);
    assert.equal(await myStreets(HOME, site({ mine: json({ code: 'rest_not_logged_in' }, false) }).fetchFn), null);
    assert.equal(await myStreets(HOME, async () => { throw new Error('offline'); }), null);
  });
});

/** Just enough of the page for markWalked(): two lists, the map's links and the figure's caption. */
function page({ drawn, more }) {
  const el = (extra = {}) => {
    const cls = new Set();
    return { cls, classList: { add: (c) => cls.add(c) }, words: [], append(t) { this.words.push(t); }, ...extra };
  };
  const row = ([id, tsid]) => {
    const r = el({ id, dataset: { tsid }, said: '' });
    r.closed = true;
    r.querySelector = (s) => (s === '.wm-closed' ? { remove() { r.closed = false; } } : { textContent: id, after: (span) => { r.said = span.textContent; } });
    return r;
  };
  const list = (rows) => el({ rows, querySelectorAll: () => rows, before(p) { this.count = p; } });
  const on = list(drawn.map(row));
  const off = more && list(more.map(row));
  const caption = el();
  const links = new Map(drawn.map(([id]) => {
    const g = el({ dataset: { segment: id }, rings: 0 });
    const road = { cloneNode: () => ({ setAttribute() {} }), before: () => { g.rings += 1; } };
    g.querySelector = (s) => (s === '.map-seg' ? road : null);
    const a = { label: `${id}. Closed on a new world.`, getAttribute: () => a.label, setAttribute: (_, v) => { a.label = v; }, querySelector: () => g, g };
    return [id, a];
  }));
  const doc = {
    createElement: () => ({}),
    querySelectorAll: () => [],
    querySelector: (s) => (s.includes('wm-streets-h') ? on : s.includes('wm-more-h') ? off || null : s.includes('figcaption') ? caption : links.get(/data-street="([^"]+)"/.exec(s)?.[1]) || null),
  };
  return { doc, on, off, caption, links };
}

describe('I1221 marking the page', () => {
  it('ticks the walked, dots the rest and counts the streets the map draws', () => {
    const p = page({ drawn: [['a', 'GA'], ['b', 'GB'], ['c', 'GC']] });
    assert.equal(markWalked(p.doc, ['GA', 'GC', 'GELSEWHERE']), true);
    assert.equal(p.on.count.textContent, 'You have been to 2 of 3');
    assert.deepEqual(p.on.rows.map((r) => [...r.cls]), [['is-walked'], ['is-unseen'], ['is-walked']]);
    assert.deepEqual([...p.links.values()].map((a) => a.g.rings), [0, 1, 0]);
    assert.equal(p.links.get('b').label, 'b. Closed on a new world. Not been here yet');
    assert.equal(p.links.get('a').label, 'a. You have been here', 'walked, so it is open');
    assert.deepEqual(p.on.rows.map((r) => r.closed), [false, true, false], 'a walked street is not called closed');
    assert.match(p.on.rows[0].said, /You have been here/);
    assert.deepEqual(p.caption.words, [` ${WALKED_TEXT.legend}`]);
  });

  it('a place the map does not draw gets a tick once walked; an unseen one is never pointed out or counted', () => {
    const p = page({ drawn: [['a', 'GA']], more: [['secret', 'GS'], ['station', 'GT']] });
    markWalked(p.doc, ['GA', 'GT']);
    assert.equal(p.on.count.textContent, 'You have been to 1 of 1');
    assert.deepEqual(p.off.rows.map((r) => [[...r.cls], r.said]), [[[], ''], [['is-walked'], ' (You have been here)']]);
    assert.equal(p.off.count, undefined);
    assert.deepEqual(p.caption.words, [], 'nothing dotted, no word on dots');
  });

  it('the streets the maps draw hold no secret place, and no built page carries a mark', () => {
    for (const r of ['cauda', 'muufo', 'tamila', 'uralia']) {
      const html = readFileSync(join(pub, 'encyclopedia/map', r, 'index.html'), 'utf8');
      const drawn = html.split('id="wm-more-h"')[0];
      for (const t of ['GA9QUBPI49J2MOB', 'GDOOSA8V29J24I3', 'GUV1CSSE49J2P2C']) assert.ok(!drawn.includes(t), `${r}: ${t}`);
      assert.doesNotMatch(html, /is-walked|is-unseen|has-ticks|You have been to/);
    }
  });

  it('plain words, no dashes', () => {
    for (const w of [WALKED_TEXT.count(1, 2), WALKED_TEXT.legend, WALKED_TEXT.seen, WALKED_TEXT.unseen]) assert.doesNotMatch(w, /[–—]|\bI\b|\bwe\b/i);
  });
});

describe('I1221 the site\'s answer', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  const src = () => readFileSync(sitePath('src/StreetLive.php'), 'utf8');

  it('signed in only, the reader\'s own row, never kept', () => {
    const fn = src().slice(src().indexOf("'/groddle/v1/streets/mine'"), src().indexOf('public static function walked'));
    assert.match(fn, /policy: new Policy\(Access::SignedIn\)/);
    assert.match(fn, /WHERE user_id = \?', \[\(int\) \$this->minn->reader->userId\]/);
    assert.match(fn, /'Cache-Control', 'private, no-store'/);
    assert.doesNotMatch(fn, /\$request->/, 'nothing is read from the request');
  });

  it('the streets as the game\'s own Map tells them: the visit labels and the streets with a visit counted', () => {
    const run = (state) => JSON.parse(execFileSync(PHP, ['-r', `require $argv[1]; echo json_encode(Groddle\\Minn\\StreetLive::walked(json_decode($argv[2], true)));`, sitePath('src/StreetLive.php'), JSON.stringify(state)]).toString());
    assert.deepEqual(run({
      systems: { achievements: { groups: { locations_visited: ['GB', 'GA', 'GA', 7, '<b>'], hidden_locations_visited: ['GM'] } } },
      world: { streets: { GC: { features: { 'street-visits': { visits: 3 } } }, GD: { features: { 'street-visits': { visits: 0 } } }, RH_HOME_EXT: { features: { 'street-visits': { visits: 9 } } }, GE: {} } },
    }), ['GA', 'GB', 'GC', 'GM']);
    assert.deepEqual(run({}), []);
    assert.deepEqual(run({ systems: 'x', world: { streets: 'y' } }), []);
  });
});
