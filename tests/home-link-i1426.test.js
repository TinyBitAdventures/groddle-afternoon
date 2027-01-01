/**
 * I1426: the game's side of a profile's Visit Home Street: /play/online/#home=<player id> (js/home-link.js, run by
 * features/neighbours-mp-feature.js). The link says who and no more, is taken once, and the visit is asked of the site
 * as one from a profile. The site's side is tests/home-link-site-i1426.test.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeLink, HOME_LINK_VIA, HOME_LINK_KEPT_MS, homeLinkFrom } from '../public/js/home-link.js?v=daeadf23';
import { createMinnAccount } from '../public/js/minn-account.js?v=d29d2312';

const win = (hash) => {
  const w = { location: { hash, pathname: '/play/online/', search: '?a=1' }, history: { state: { s: 1 }, replaceState(_s, _t, url) { w.location.hash = ''; w.url = url; } } };
  return w;
};

describe('a link to a home street (I1426)', () => {
  it('reads a player and nothing else', () => {
    assert.equal(homeLinkFrom('#home=42'), 42);
    for (const bad of ['', '#home=', '#home=0', '#home=042', '#home=-4', '#home=4.5', '#home=4&name=Ada', '#home=4#home=5', '#home=1e5', '#home=4 ', '#home=<b>', '#homes=4', 'home=4', '#home=1234567890123', null, undefined]) assert.equal(homeLinkFrom(bad), 0, String(bad));
  });

  it('is taken out of the address at once, waits for the game, and goes one time', () => {
    const w = win('#home=42');
    const link = createHomeLink(w, () => 0);
    const went = [];
    const go = (id) => went.push(id);
    assert.equal(link.tick({ ready: false, go }), true, 'a visit a reload would resume stands aside');
    assert.equal(w.url, '/play/online/?a=1', 'a reload does not ask again');
    assert.deepEqual(went, []);
    assert.equal(link.tick({ ready: true, go }), true);
    assert.equal(link.tick({ ready: true, go }), false);
    assert.deepEqual(went, [42]);
    w.location.hash = '#home=7'; // A second link into the open game.
    link.tick({ ready: true, go });
    assert.deepEqual(went, [42, 7]);
  });

  it('is let go when the game never comes online', () => {
    let now = 0;
    const link = createHomeLink(win('#home=42'), () => now);
    const went = [];
    link.tick({ ready: false });
    now = HOME_LINK_KEPT_MS + 1;
    link.tick({ ready: false, go: (id) => went.push(id) });
    assert.equal(link.tick({ ready: true, go: (id) => went.push(id) }), false);
    assert.deepEqual(went, []);
  });

  it('leaves other links alone', () => {
    for (const hash of ['#im=4&name=Ada', '#route=LA1', '']) {
      const w = win(hash);
      assert.equal(createHomeLink(w).tick({ ready: true, go: () => assert.fail() }), false);
      assert.equal(w.location.hash, hash);
    }
  });

  it('the site is asked for it as a visit from a profile, in the address it sends', async () => {
    const asked = [];
    const account = createMinnAccount({ baseUri: 'https://groddle.test/play/online/', nonce: 'n', fetch: async (url) => { asked.push(String(url)); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }); } });
    await account.home(42, '', HOME_LINK_VIA);
    await account.home(42, '', 'anything else');
    assert.match(asked[0], /homes\/42\?via=profile$/);
    assert.match(asked[1], /homes\/42$/);
  });

  it('the visit goes the game\'s own way, asked as one from a profile', () => {
    const src = readFileSync(new URL('../public/js/features/neighbours-mp-feature.js', import.meta.url), 'utf8');
    assert.equal(HOME_LINK_VIA, 'profile');
    assert.match(src, /s\.visitHome\(id, \{ link: true \}\)/);
    assert.match(src, /const fetchVia = link \? HOME_LINK_VIA : roomPlace \|\| via;/);
    assert.match(src, /if \(linked\) resumeVisit = null;\n\s+if \(resumeVisit && s && s\.tryResume/);
  });
});
