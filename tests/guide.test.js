/**
 * The Guide (/guide/, tools/guide/): its pages are built from its topics, its words keep the house rules, its links and
 * pictures are there, and the game's guide mode (js/practice-mode.js ?guide=1) never touches a player's own save.
 * That each demo's steps really play is tools/guide/record.mjs or pictures.mjs (Chrome, a few minutes: run it when a window changes).
 * Run: node --test tests/guide.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import vm from 'node:vm';
import { buildGuide, demosOf, line } from '../tools/guide/build.mjs';
import { GROUPS, loadTopics } from '../tools/guide/topics/index.mjs';
import { servedByMinn } from './minn-served.js';

/** Pages the site itself answers (groddle-afternoon-site src/), with no folder in the build. */
const SITE_PAGES = ['/players/', '/homes/', '/creations/', '/snaps/', '/chat/'];
const pub = join(import.meta.dirname, '..', 'public');
const topics = await loadTopics();
/** Pictures still to take (tools/guide/pictures-to-take.json): play.mjs takes them; a taken one must leave the list. */
const TO_TAKE = new Set(JSON.parse(readFileSync(join(pub, '../tools/guide/pictures-to-take.json'), 'utf8')));
const wordsOf = (t) => [t.title, t.blurb, t.lead, ...t.parts.flatMap((x) => [x.h, ...(x.p || []), ...(x.list || []), x.tip, ...(x.keys || []).map((k) => k[1]), x.demo?.alt, ...(x.demo?.steps || []).map((s) => s.say), x.shot?.alt, ...(x.shot?.marks || []).flatMap((m) => [m.h, m.p])]), ...(t.more || []).map((m) => m[0])].filter(Boolean);

describe('the Guide', () => {
  it('every topic in the contents is written', () => {
    assert.deepEqual(GROUPS.flatMap((g) => g.topics).filter((s) => !topics.some((t) => t.slug === s)), []);
  });
  it('the pages are what the topics build', async () => {
    const stale = Object.entries(await buildGuide()).filter(([f, body]) => !existsSync(join(pub, 'guide', f)) || readFileSync(join(pub, 'guide', f), 'utf8') !== body).map(([f]) => f);
    assert.deepEqual(stale, [], 'run node tools/guide/build.mjs');
  });
  for (const t of topics) {
    it(`${t.slug}: whole, in plain words, its links and pictures there`, () => {
      assert.ok(t.title && t.blurb && t.lead && t.parts.length, 'title, blurb, lead and parts');
      const ids = t.parts.map((x) => x.id);
      assert.equal(new Set(ids).size, ids.length, 'part ids');
      for (const w of wordsOf(t)) {
        assert.doesNotMatch(w, /[–—]/, w);
        // "Your Glitch" is the character (the game's own word); the game itself is never called that. "How do I", "Nudgery I" are fine.
        assert.doesNotMatch(w, /(?<!\b(?:a|an|your|the|each|every|another|other|this|that|new|their) )\bGlitch\b/i, w);
        assert.doesNotMatch(w, /#\d{2,}|\bv\d+\.\d|\b(?:we|we're|our)\b|\bI(?:'ve|'m| have| added| fixed| made)\b/i, w);
      }
      for (const { key, demo } of demosOf(t)) {
        assert.ok(demo.alt && demo.steps?.length, `${key}: alt and steps`);
        assert.ok(existsSync(join(pub, 'guide/demos', `${key}.json`)), `${key}: recorded (tools/guide/record.mjs)`);
        const made = JSON.parse(readFileSync(join(pub, 'guide/demos', `${key}.json`), 'utf8'));
        assert.equal(made.scenes.length, demo.steps.length + 1, `${key}: a screen for each step (record it again)`);
        assert.doesNotMatch(JSON.stringify(made), /127\.0\.0\.1|localhost|\/home\//, `${key}: no address of the computer it was recorded on`);
        assert.doesNotMatch(made.scenes.map((x) => x.html).join(''), /<script|\son[a-z]+="/i, `${key}: no scripts in a recorded screen`);
        for (const s of demo.steps) assert.ok(s.say && s.done, `${key}: ${s.say}`);
        for (const a of demo.setup || []) assert.ok(a.click || a.key || a.wait, `${key}: setup is click, key and wait only`);
        assert.equal(existsSync(join(pub, 'guide/pics', `${key}.webp`)), !TO_TAKE.has(key), `${key}: its picture (tools/guide/record.mjs or pictures.mjs, pictures-to-take.json)`);
        if (TO_TAKE.has(key)) continue;
        assert.ok(statSync(join(pub, 'guide/pics', `${key}.webp`)).size < 330_000, `${key}: a light picture`);
      }
      for (const x of t.parts) if (x.shot) assert.ok(x.shot.alt && existsSync(join(pub, 'guide/pics', `${x.shot.file}.webp`)) === !TO_TAKE.has(x.shot.file), `${x.shot.file}: picture and alt`);
      const links = [...wordsOf(t).flatMap((w) => [...line(w, '/').matchAll(/href="([^"]+)"/g)].map((m) => m[1])), ...t.parts.flatMap((x) => (x.p || []).concat(x.list || [], x.tip || []).flatMap((w) => [...line(w, '/').matchAll(/href="([^"]+)"/g)].map((m) => m[1]))), ...(t.more || []).map((m) => m[1])];
      for (const href of new Set(links)) {
        if (!href.startsWith('/')) { assert.match(href, /^(#|\.\.\/|https:)/, href); continue; }
        const path = href.split(/[?#]/)[0];
        assert.ok(servedByMinn(path) || SITE_PAGES.some((x) => path.startsWith(x)) || existsSync(join(pub, path, 'index.html')) || (existsSync(join(pub, path)) && statSync(join(pub, path)).isFile()), `${t.slug} links ${href}`);
      }
    });
  }
});

describe('?guide=1', () => {
  const run = (search, framed) => {
    const real = new Map([['groddle.save', 'mine'], ['groddle.avatar.appearance.v1', 'my look'], ['groddle.audio.muted', '1']]);
    const store = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } });
    const made = [];
    const document = { documentElement: { dataset: {} }, body: { append: (n) => made.push(n) }, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {} }), addEventListener() {}, write() {}, head: { append() {} } };
    const window = { location: { search, pathname: '/play/', hash: '' }, localStorage: store(real), sessionStorage: store(new Map()), document };
    window.top = framed ? {} : window;
    vm.runInNewContext(readFileSync(join(pub, 'js/practice-mode.js'), 'utf8'), { window, document, location: window.location, history: { replaceState(_, __, url) { window.url = url; } }, URLSearchParams, Map, Set, Object, JSON, String });
    return { window, real, made };
  };
  it('is a copy of nobody\'s game: nothing read but the mute, nothing written, and a quiet start', () => {
    const { window, real } = run('?guide=1&bagdemo=1', true);
    assert.equal(window.localStorage.getItem('groddle.save'), null);
    assert.equal(window.localStorage.getItem('groddle.avatar.appearance.v1'), null);
    assert.equal(window.localStorage.getItem('groddle.audio.muted'), '1');
    window.localStorage.setItem('groddle.save', 'demo');
    window.localStorage.clear();
    assert.equal(real.get('groddle.save'), 'mine');
    assert.match(window.url, /autostart=1.*questoffer=off/);
  });
  it('wears no badge in the Guide\'s frame, and one on its own page', () => {
    assert.equal(run('?guide=1', true).made.length, 0);
    assert.match(run('?guide=1', false).made[0].textContent, /Guide/);
  });
  it('takes a demo\'s own settings into the copy only', () => {
    const { window, real } = run(`?guide=1&guideseed=${encodeURIComponent('{"groddle.zoom":"0.5","other":"x"}')}`, true);
    assert.equal(window.localStorage.getItem('groddle.zoom'), '0.5');
    assert.equal(window.localStorage.getItem('other'), null);
    assert.equal(real.has('groddle.zoom'), false);
  });
});
