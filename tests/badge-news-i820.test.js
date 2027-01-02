/** I820: "<name> just got the <badge> badge!" to everyone else on the street (inc_achievements.js 314-315). */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVERY_MS, GATHER_MS, STALE_MS, badgeNewsLine, badgeNewsMpFeature as feature, knownBadges } from '../public/js/features/badge-news-mp-feature.js?v=544e2549';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf9474b6';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const pub = (...p) => readFileSync(join(import.meta.dirname, '..', 'public', ...p), 'utf8');
await loadContentCatalogsFromDir(join(import.meta.dirname, '..', 'public', 'assets', 'content'));
const catalog = getAchievementCatalog();
const open = Object.keys(catalog).filter((id) => !catalog[id].isSecret);
const secret = Object.keys(catalog).find((id) => catalog[id].isSecret);

afterEach(() => feature._reset());

function online({ hidden = [] } = {}) {
  const heard = {};
  const sent = [];
  const said = [];
  const client = { state: 'online', on: (k, fn) => { heard[k] = fn; }, send: (t, p) => { sent.push([t, p]); return client.state === 'online'; } };
  const engine = {
    mode: 'multiplayer', started: true, setData() {}, pushActivity: (l) => said.push(l),
    query: (k, id) => (k === 'realtimeClient' ? client : k === 'realtimeHidden' ? hidden.includes(id) : null),
  };
  return { engine, client, heard, sent, said, tick: (ms) => feature.onTick(ms, 0, engine) };
}

describe('the line', () => {
  it('one badge, two, and more than the server names', () => {
    const b = (id, secretly = false) => ({ id, name: `N ${id}`, secret: secretly });
    assert.equal(badgeNewsLine('Ada', [b('a')]).text, 'Ada just got the N a badge!');
    assert.equal(badgeNewsLine('Ada', [b('a'), b('b')]).text, 'Ada just got the N a and N b badges!');
    assert.equal(badgeNewsLine('Ada', [b('a'), b('b'), b('c')], 20).text, 'Ada just got the N a, N b, N c and 17 more badges!');
    assert.equal(badgeNewsLine('Ada', []), null);
    assert.equal(badgeNewsLine('', [b('a')]), null);
  });

  it('a badge is a button to its card, a secret one only its name, and a name is never markup', () => {
    const line = badgeNewsLine('<i>Ada</i>', [{ id: 'a', name: 'A & B', secret: false }, { id: 's', name: 'Hush', secret: true }]);
    assert.match(line.html, /&lt;i&gt;Ada&lt;\/i&gt; just got the <button type="button" class="badge-news" data-badge-news="a">A &amp; B<\/button> and Hush badges!/);
    assert.equal(line.html.match(/<button/g).length, 1);
  });

  it('only badges this game knows', () => {
    assert.ok(open.length && secret, 'the catalog has both kinds');
    assert.deepEqual(knownBadges([open[0], 'not_a_badge', 'constructor', 7]), [{ id: open[0], name: catalog[open[0]].name, secret: false }]);
    assert.equal(knownBadges([secret])[0].secret, true);
  });
});

describe('told and heard', () => {
  it('badges of one moment go as one frame, and the next waits its turn', () => {
    const { engine, sent, tick } = online();
    feature.badgesEarned([open[0]], engine);
    tick(100);
    assert.equal(sent.length, 0);
    feature.badgesEarned([open[1], open[0]], engine);
    tick(GATHER_MS);
    assert.deepEqual(sent, [['badge_news', { ids: [open[0], open[1]] }]]);
    feature.badgesEarned([open[2]], engine);
    tick(GATHER_MS);
    assert.equal(sent.length, 1, 'not again so soon');
    tick(EVERY_MS);
    assert.equal(sent.length, 2);
    tick(EVERY_MS);
    assert.equal(sent.length, 2, 'nothing twice');
  });

  it('news from a dropped connection waits a while, then is old', () => {
    const { engine, client, sent, tick } = online();
    client.state = 'connecting';
    feature.badgesEarned([open[0]], engine);
    tick(STALE_MS / 2);
    tick(STALE_MS);
    client.state = 'online';
    tick(EVERY_MS);
    assert.equal(sent.length, 0);
    feature.badgesEarned([open[0]], { ...engine, mode: 'solo' });
    tick(EVERY_MS);
    assert.equal(sent.length, 0, 'solo tells nobody');
  });

  it('a line is shown for each, never for someone you block or a badge unknown here', () => {
    const { heard, said, tick } = online({ hidden: [9] });
    tick(16);
    heard['msg:badge_news']({ id: 7, name: 'Ada', ids: [open[0]], n: 1 });
    assert.equal(said.length, 1);
    assert.equal(said[0].text, `Ada just got the ${catalog[open[0]].name} badge!`);
    heard['msg:badge_news']({ id: 9, name: 'Bo', ids: [open[0]], n: 1 });
    heard['msg:badge_news']({ id: 7, name: 'Ada', ids: ['nope'], n: 1 });
    assert.equal(said.length, 1);
    heard['msg:badge_news']({ id: 7, name: 'Ada', ids: [open[0], 'nope'], n: 2 });
    assert.equal(said[1].text, said[0].text, 'the unknown one is not counted');
  });

  it('is wired, and the server holds the same limits', { skip: skipWithoutServer }, () => {
    assert.match(pub('js', 'features', 'index.js'), /FEATURES\.push\(badgeNewsMpFeature\);/);
    assert.match(pub('game.js'), /if \(earned\.length\) features\.query\('badgesEarned', earned, engine\);/);
    const go = readFileSync(join(SERVER_DIR, 'badge_news.go'), 'utf8');
    assert.match(go, /badgeNewsMax\s+= 60 /);
    assert.match(go, /badgeNewsEvery = 10 \* time\.Second/);
  });
});
