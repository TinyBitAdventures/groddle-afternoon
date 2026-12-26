/**
 * #1256 boxrelease (Austin 2026-12-13): the group's administrator (founder) and officers may release
 * another member's hall shop box; what is in it and its takings go back to the stocker by mail (the
 * site's HallSocial::boxRelease, run on a throwaway database in tests/hall-social-site.test.js). Here:
 * who is offered the verb, that it asks first, and the hall demo's stand-in site.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { HALL_TEXT, shopBoxVerbs } from '../public/js/group-hall-social.js?v=63d95072';
import { hallDemoSite, setHallDemo } from '../public/js/hall-demo.js?v=2e5aa8b5';

afterEach(() => setHallDemo(null));
const theirs = { uid: 1, class: 'cherry', stock: 4, price: 2, stocker: { id: 7, name: 'Bo' }, mine: false };
const ids = (box, opts) => shopBoxVerbs(box, opts).map((v) => v.id);

describe('#1256 boxrelease: the administrator and officers release a member\'s box', () => {
  it('offered to a lead on another member\'s box (stocked, or emptied with takings waiting); not on their own, a free one, or to a plain member', () => {
    assert.ok(ids(theirs, { member: true, decorate: true, lead: true }).includes('hall_release'));
    assert.ok(ids({ ...theirs, class: '', stock: 0, price: 0 }, { member: true, lead: true }).includes('hall_release'));
    assert.ok(!ids(theirs, { member: true, decorate: true }).includes('hall_release'), 'a plain member');
    assert.ok(!ids({ ...theirs, mine: true, stocker: { id: 1, name: 'Me' } }, { member: true, lead: true }).includes('hall_release'), 'your own');
    assert.ok(!ids({ uid: 2 }, { member: true, lead: true }).includes('hall_release'), 'a free box');
    const v = shopBoxVerbs(theirs, { member: true, lead: true }).find((x) => x.id === 'hall_release');
    assert.equal(v.tooltip, "Send Bo's things and takings back to them by mail, and free the box");
    assert.equal(shopBoxVerbs(theirs, { member: true, lead: true, online: false }).find((x) => x.id === 'hall_release').enabled, false);
  });

  it('the words are plain (no em or en dashes)', () => {
    for (const s of [HALL_TEXT.releaseVerb, HALL_TEXT.releaseTip('Bo'), HALL_TEXT.releaseConfirm('Bo'), HALL_TEXT.released('Bo'), HALL_TEXT.releaseYes, HALL_TEXT.releaseNo]) assert.doesNotMatch(s, /—|–/);
  });

  it('the game asks first, with the hall\'s lead from the site, and calls the site\'s release route', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.match(src, /release: \(gid, uid, body\) => call\(`\$\{g\(gid\)\}\/boxes\/\$\{Number\(uid\)\}\/release`, \{ method: 'POST', body \}\)/);
    assert.match(src, /lead: a\?\.lead === true && a\?\.member === true/);
    assert.match(src, /if \(verb === 'hall_release'\) return confirmRelease\(engine, b, gid, after\);/);
    const fn = src.slice(src.indexOf('function confirmRelease'), src.indexOf('async function shopAct'));
    assert.match(fn, /text: HALL_TEXT\.releaseConfirm\(name\)/);
    assert.match(fn, /onChoice: \(v\) => \{ if \(v === true\) go\(\); \}/);
  });

  it('the demo site: a lead releases another member\'s box; their own and a plain member are refused', async () => {
    setHallDemo('?halldemo=built');
    const site = hallDemoSite();
    await assert.rejects(site.release(1, 2), /yours/);
    const a = await site.release(1, 1);
    assert.deepEqual([a.status, a.items, a.currants], ['released', { cherry: 40 }, 0]);
    assert.equal(a.boxes.find((b) => b.uid === 1).stocker, null);
    await assert.rejects(site.release(1, 1), /free already/);
    setHallDemo('?halldemo=built&hallrole=member');
    await assert.rejects(hallDemoSite().release(1, 3), /administrator and officers/);
  });
});
