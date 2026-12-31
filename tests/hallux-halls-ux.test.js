/**
 * Group Halls UX fixes from the three-player walk before v0.100.0 (lane hallux, 2026-12-08). The walk's
 * findings are numbered as it numbered them; behaviour checks sit with each module's own tests where one
 * exists, and the checks of how things are drawn (CSS, which buttons a strip carries) are here.
 *
 * Run: node --test tests/hallux-halls-ux.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = (rel) => readFileSync(join(root, 'public', rel), 'utf8');

describe('#4 the group card\'s hall strip', () => {
  const extras = src('js/features/hall-extras-feature.js');
  it('spans the row under the name, with the window\'s own buttons, on desktop, phone and Classic', () => {
    assert.match(extras, /\.sw-row > \.hx-strip \{ grid-column: 2 \/ -1;/);
    assert.match(extras, /:root\.touch-phone \.sw-row > \.hx-strip \{ grid-column: 1 \/ -1; \}/);
    assert.match(extras, /:root\[data-ui="classic"\] \.sw-row > \.hx-strip \{ grid-column: 1 \/ -1;/);
    assert.match(extras, /b\.className = 'sw-btn is-quiet'/);
  });
  it('shows the hopper only once the group owns a hall', () => {
    assert.match(extras, /if \(group\.hall\) row\.append\(sw\(T\.hopper/);
  });
});

describe('#9 and #6 the lot while a group builds its hall', async () => {
  const { HALL_LAST_CALL_MS, lotClaimView } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  const base = { kind: 'progress', main: ['6.3%', 'of phase 1'], alt: 'Project available', percent: 0.063, clickable: true, featured: false, key: 'x' };
  const hall = (until) => ({ claimed: true, owned: false, until, group: { id: 5, name: 'Walk Club' } });
  it('names the group and the whole build\'s share in the bubble', () => {
    const v = lotClaimView(base, hall(Date.now() + 2 * 3600e3), 0.0315);
    assert.deepEqual(v.main, ['Being built by Walk Club: 3%']);
    assert.equal(v.alt, '', 'no "Project available" flip while it is claimed');
    assert.notEqual(v.key, base.key);
  });
  it('counts down the claim in its last 30 minutes', () => {
    const now = Date.now();
    assert.deepEqual(lotClaimView(base, hall(now + 12 * 60e3 - 1), 0.5, now).main, ['Being built by Walk Club: 50%', '12 minutes left!']);
    assert.equal(lotClaimView(base, hall(now + HALL_LAST_CALL_MS + 60e3), 0.5, now).main.length, 1);
  });
  it('leaves an unclaimed lot and a built one as they were', () => {
    assert.equal(lotClaimView(base, null, 0), base);
    assert.equal(lotClaimView(base, { ...hall(0), owned: true }, 1), base);
  });
  it('the lot\'s sign names the group while it builds', () => {
    const feature = src('js/features/street-jobs-feature.js');
    // #1129: the name a player reads (a member's own group's name; "A Private Group" to anyone else).
    assert.match(feature, /const claimer = hall\?\.claimed && !hall\.owned \? hallGroupFor\(hall\.group, engine\)\?\.name : '';\n\s+const label = claimer \? HALL_TEXT\.buildingName\(claimer\) : LOT_TEXT\.label;/);
  });
});

describe('#5 the claim window: what you get, the clock, phase 2 and the skills', async () => {
  const { HALL_CLAIM_TEXT, hallPhaseAsks, hallWorkSkills, mergeHalls } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  const { normalizeStreetJobState, phaseRequirements } = await import('../public/js/street-jobs.js?v=a45bfb57');
  const catalog = JSON.parse(src('assets/content/street-jobs.json'));
  mergeHalls(catalog);
  const state = normalizeStreetJobState({ initialized: true });
  const phases = catalog.jobs['694'].phases.length;
  it('lists each tool-work skill once, with its tools and phase (Addingfoot Trip asks Mining IV in phase 1)', () => {
    const needs = hallWorkSkills((i) => phaseRequirements(state, catalog, '694', i), phases);
    const mining = needs.find((n) => n.skill === 'mining_4');
    assert.ok(mining, needs.map((n) => n.skill).join(', '));
    assert.equal(mining.phase, 1);
    assert.ok(mining.tools.length >= 1);
    assert.equal(new Set(needs.map((n) => n.skill)).size, needs.length, 'once each');
    assert.ok(needs.some((n) => n.phase === 2), 'phase 2 kitchen tools too');
  });
  it('says what phase 2 asks before the claim, and that only phase 1 has a clock', () => {
    const asks = hallPhaseAsks(phaseRequirements(state, catalog, '694', 1));
    assert.ok(asks.items.length >= 5 && asks.tools.length >= 5, JSON.stringify(asks));
    assert.match(HALL_CLAIM_TEXT.clock(180, 2), /^Phase 1 must be finished within 3 hours of the claim\. If it isn't, the project starts over and everything put in, the claim's currants too, goes back by mail\. The phases after it have no clock\.$/);
    assert.match(HALL_CLAIM_TEXT.get, /Community Machine Room \(its machines sometimes make a bonus Fuel Cell or Urth Block\)/);
    assert.doesNotMatch(HALL_CLAIM_TEXT.get, /5%/, 'the bonus is a chance at an extra, not 5% more');
  });
  it('the window drops the street projects\' amounts note for a hall', () => {
    const feature = src('js/features/street-jobs-feature.js');
    assert.match(feature, /else if \(unclaimed\) statusLine\.textContent = job\.kind === 'hall' \? '' : MP_TEXT\.note;/);
    assert.match(feature, /HALL_CLAIM_TEXT\.nobody\(chosen\?\.name/);
  });
});

describe('#7 finishing, and the build\'s words', async () => {
  const { HALL_TEXT: SOCIAL } = await import('../public/js/group-hall-social.js?v=7991657f');
  const { HALL_TEXT } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  const { stepCountsText } = await import('../public/js/street-jobs.js?v=a45bfb57');
  it('members get "Your hall is built!" with Go in now; leaders a What next list', () => {
    assert.equal(SOCIAL.builtKicker, 'Your hall is built!');
    assert.equal(SOCIAL.goIn, 'Go in now');
    assert.equal(SOCIAL.builtLine('Walk Club', 'Addingfoot Trip'), "Walk Club's Group Hall on Addingfoot Trip is finished. Every member can go in from its lot.");
    // Lane libfind: a fourth line names the Library and where to start it.
    assert.equal(SOCIAL.next.length, 4);
    assert.match(SOCIAL.next[3], /^Build a Library: start it from the Hall project button/);
    const feature = src('js/features/group-hall-social-feature.js');
    assert.match(feature, /if \(mayLead\(mine\.role\)\) \{\n\s+const ul = el\('ul', \{ 'data-hall-next': '' \}\);/);
    assert.match(feature, /hallBuilt\(row, engine\) \{/);
  });
  it('counts the steps beside the percent, says when the next phase opens, and heads its awards as a project\'s', () => {
    assert.equal(stepCountsText([{ type: 'item', done: true }, { type: 'item', done: false }, { type: 'work', done: false }]), 'items 1/2 · work 0/1');
    assert.equal(stepCountsText([]), '');
    assert.equal(HALL_TEXT.opensIn(2, 5), 'Phase 2 opens in 5 minutes.');
    assert.equal(HALL_TEXT.awardPhase, 'Project Phase Complete!');
    assert.match(src('js/features/street-jobs-feature.js'), /job\.kind === 'hall' \? \(out\.finalPhase \? HALL_TEXT\.awardDone : HALL_TEXT\.awardPhase\)/);
  });
});

describe('arriving on a hall street names its group', async () => {
  const { groupHallStreetFeature: F } = await import('../public/js/features/group-hall-street-feature.js?v=1166a083');
  const { setHallFeatures } = await import('../public/js/group-hall-lot.js?v=69600f67');
  const { HALL_STREET_JOBS } = await import('../public/js/group-hall-street.js?v=22ed396c');
  it('from the member\'s own groups list while the server\'s row is still on its way', () => {
    const tsid = HALL_STREET_JOBS['694'].tsid;
    const engine = { query: (hook) => (hook === 'myGroupList' ? [{ id: 5, name: 'Walk Club', hall: { job: '694' } }] : null) };
    const street = { tsid, label: 'A Group Hall', doors: [] };
    setHallFeatures(false);
    try {
      F.prepareStreet(street, engine);
    } finally {
      setHallFeatures(true);
    }
    assert.equal(street.label, "Walk Club's Group Hall");
  });
});

describe('the hall\'s hints and confirms', async () => {
  const { HALL_TEXT } = await import('../public/js/group-hall-social.js?v=7991657f');
  const { HALL_BOOKS_TEXT } = await import('../public/js/group-hall-books.js?v=4c98974c').catch(() => ({}));
  const { HALL_GOALS_TEXT } = await import('../public/js/hall-goals.js?v=6f2fb5d8');
  const feature = src('js/features/group-hall-social-feature.js');
  it('the open house asks first, and says Global chat is told', () => {
    assert.match(HALL_TEXT.openConfirm, /Global chat will be told/);
    assert.match(feature, /\(\) => confirmOpenHouse\(engine\)\)\);/);
  });
  it('the cabinet says how things go in; a member who cannot decorate is told why; the machine room\'s bonus is said', () => {
    assert.match(feature, /sub: `\$\{HALL_TEXT\.cabinetSub\(room\.name\)\}\. \$\{HALL_TEXT\.cabinetHow\}`/);
    assert.match(feature, /data-hall-decorate-not/);
    assert.match(HALL_TEXT.machineBonus, /Fuel Cell or an Urth Block/);
    // Re-walk: once a session, so its toast does not ride into the hall room over the Decorate window.
    assert.match(feature, /if \(machineRoomJob\(tsid\) && !machineBonusSaid\.has\(tsid\)\) \{\n\s*machineBonusSaid\.add\(tsid\);/);
    assert.doesNotMatch(HALL_TEXT.decorateNone, /^No furniture in your pack\. Take some out of your house's Furniture tab first\.$/);
  });
  it('the bookcase says where binding happens; the request says its reward and when it ends', () => {
    const books = src('js/group-hall-books.js');
    assert.match(books, /pick Bind into a book/);
    assert.match(HALL_GOALS_TEXT.reward('pot'), /^Fulfill it and everyone who helped gets favor with Pot/);
    assert.match(HALL_GOALS_TEXT.ends('in 8 hours'), /^This week's request ends in 8 hours/);
    void HALL_BOOKS_TEXT;
  });
});

describe('the members\' shop keeps to what Glitch could sell', async () => {
  const { shopRefuses, HALL_TEXT } = await import('../public/js/group-hall-social.js?v=7991657f');
  const feature = src('js/features/group-hall-social-feature.js');
  it('refuses trophies and no_vendor classes (the Emblem of Cosma), takes a plum or a trophy piece', () => {
    assert.equal(shopRefuses('emblem_cosma'), HALL_TEXT.shopNoSale);
    assert.equal(shopRefuses('million_currant_trophy'), HALL_TEXT.shopNoTrophy);
    assert.equal(shopRefuses('trophy_bubble'), HALL_TEXT.shopNoTrophy);
    assert.equal(shopRefuses('plum'), '');
    // #1920: what may never go to another player is not offered either (it had been, and the refusal read as the hall being away).
    assert.equal(shopRefuses('admin_widget'), HALL_TEXT.shopNoSale);
    assert.match(feature, /\[data\?\.message, data\?\.text\]\.find/);
    assert.equal(shopRefuses('trophy_street_creator_dirt_piece1'), '');
    assert.match(feature, /!isFurniture\(cls\) && !shopRefuses\(cls\)/);
  });
  it('an empty box offers no Buy, and the first box carries the shop\'s sign', () => {
    assert.match(feature, /label: HALL_TEXT\.shopEmptyVerb, enabled: false/);
    assert.doesNotMatch(feature, /id: 'hall_none', label: HALL_TEXT\.buy/);
    assert.equal(HALL_TEXT.shopSign('Walk Club'), "Walk Club's shop");
    assert.match(feature, /label = 'group-hall-shop-sign'/);
  });
});

describe('the claim window names phase 2\'s own asks', async () => {
  const { HALL_CLAIM_TEXT } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  it('a lot whose phase 2 asks for peat is not told to line up cooks', () => {
    const t = HALL_CLAIM_TEXT.phase2('Peat, Plank', 'Shovel');
    assert.equal(t, 'Phase 2 asks for Peat, Plank, and work with Shovel. Line those up before you claim.');
    assert.doesNotMatch(t, /cooked|cooks/);
  });
});

describe('players can find the halls (#8)', async () => {
  const { WHATS_NEW_GUIDES } = await import('../public/js/ui/whats-new-window.js?v=a2e31896');
  const { readFileSync } = await import('node:fs');
  const pub = (rel) => readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8');
  it('the Group Halls guide is built, and the hall street\'s page no longer says no road leads there', () => {
    const guide = pub('encyclopedia/how/build-a-group-hall/index.html');
    assert.match(guide, /How do I build a Group Hall\?/);
    assert.match(guide, /Archimedes Acres/);
    const street = pub('encyclopedia/streets/a-group-hall/index.html');
    assert.doesNotMatch(street, /No road from the starting street leads here/);
    assert.match(street, /how\/build-a-group-hall\//);
  });
  it('a What\'s new line about a group\'s hall lots links the guide; the empty Groups list does too', () => {
    // v0.100.0's own line; whats-new.json keeps the last 20 releases, so it is no longer in the file.
    const line = 'Group Halls: with a group, claim one of ten hall lots';
    assert.ok(WHATS_NEW_GUIDES.some((g) => g.match.test(line) && g.href === '/encyclopedia/how/build-a-group-hall/'));
    assert.match(src('js/features/groups-feature.js'), /GROUP_TEXT\.emptyMineLine, hallGuideLink\(\)/);
    // The link sits in the line's text, not as a third child of the tick-and-text grid row (it wrapped into the tick's column).
    assert.match(src('js/ui/whats-new-window.js'), /span\.append\(' ', a\);/);
    assert.doesNotMatch(src('js/ui/whats-new-window.js'), /li\.append\(' ', a\)/);
  });
});

describe('an invitation waits for an answer', async () => {
  const { GROUP_TEXT } = await import('../public/js/groups.js?v=adb697fb');
  it('a card with See invitation opens Groups', () => {
    const f = src('js/features/groups-feature.js');
    assert.match(f, /choices: \[\{ label: GROUP_TEXT\.inviteLater, value: false \}, \{ label: GROUP_TEXT\.seeInvite, value: true \}\]/);
    assert.match(f, /onChoice: \(v\) => \{ if \(v === true\) openPanel\(\); \}/);
    assert.equal(GROUP_TEXT.seeInvite, 'See invitation');
  });
});

describe('hall windows hold the New Quest card, and the lot\'s sign says the open house\'s time', async () => {
  const { groupHallSocialFeature: F } = await import('../public/js/features/group-hall-social-feature.js?v=67636445');
  const { HALL_TEXT } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  it('holds while a hall window shows', () => {
    const shown = { getClientRects: () => [1] };
    const before = globalThis.document;
    globalThis.document = { querySelectorAll: (sel) => (sel.includes('.hst-win') ? [shown] : []) };
    try {
      assert.equal(F.holdQuestOffers(), true);
      globalThis.document = { querySelectorAll: (sel) => (sel.includes('.hx-strip') ? [shown] : []) };
      assert.equal(F.holdQuestOffers(), true, 'the group card\'s hall strip too (re-walk: the card covered the group card)');
      globalThis.document = { querySelectorAll: () => [] };
      assert.equal(F.holdQuestOffers(), null, 'R58: no opinion is null');
    } finally {
      globalThis.document = before;
    }
  });
  it('the sign\'s open-house line', () => {
    assert.equal(HALL_TEXT.openHouseLeft(12), 'Open house: everyone may go in for 12 more minutes');
    assert.match(src('js/features/street-jobs-feature.js'), /query\?\.\('hallOpenMinutes', lot\.jobId\)/);
  });
});

describe('a fresh Hall Room stands its six pieces out', async () => {
  const { hallRoomDecor } = await import('../public/js/group-hall-social.js?v=7991657f');
  const { HALL_FURNITURE_KIT } = await import('../public/js/group-hall-furniture.js?v=efc6c979');
  it('placed past the cabinet, none left in storage; a decorated room keeps what it has', async () => {
    const fresh = hallRoomDecor(null);
    assert.deepEqual(fresh.placed.map((p) => p.classTsid).sort(), Object.keys(HALL_FURNITURE_KIT).sort());
    // Past the cabinet (x 360, 142 wide) and, lane hallobby, clear of the room's three doors.
    const { furnitureSize } = await import('../public/js/home-decor.js?v=a0e444d4');
    const { hallDoorClearX } = await import('../public/js/group-hall-social.js?v=7991657f');
    for (const p of fresh.placed) {
      const half = Math.ceil(furnitureSize(p.classTsid).w / 2);
      assert.ok(p.x - half >= 360 + 71, `${p.classTsid} at ${p.x} is past the cabinet`);
      assert.equal(hallDoorClearX(p.x, half, 1500), p.x, `${p.classTsid} at ${p.x} is clear of the doors`);
    }
    assert.deepEqual(fresh.storage, {});
    const kept = hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } });
    assert.deepEqual([kept.placed.length, kept.storage.hall_furniture_table], [0, 1]);
  });
});

describe('someone outside the building group can look it up', async () => {
  const { HALL_TEXT } = await import('../public/js/street-jobs-mp.js?v=0ca1646d');
  it('About <group> opens Groups with Find filled', () => {
    assert.equal(HALL_TEXT.aboutGroup('Walk Club'), 'About Walk Club (Groups)');
    assert.match(src('js/features/street-jobs-feature.js'), /engine\.query\?\.\('groupsFind', hall\.group\.name, engine\)/);
    assert.match(src('js/features/groups-feature.js'), /groupsFind\(name, engine\) \{/);
  });
});

describe('a work row says a missing skill once (re-walk)', async () => {
  const { workCheck } = await import('../public/js/street-jobs.js?v=a45bfb57');
  it('workCheck marks a missing skill, and the row skips its But! line for it', () => {
    assert.match(String(workCheck), /missingSkill: true, msg: `You don't know/);
    assert.match(src('js/features/street-jobs-feature.js'), /if \(!check\.ok && !check\.missingSkill\) text\.append\(el\('small', \{ class: 'sj-but'/);
  });
});

describe('the lot opens between phases (re-walk)', async () => {
  const { lotVerb } = await import('../public/js/group-hall-lot.js?v=69600f67');
  it('talk to stays on while the next phase waits, so its minutes can be read', () => {
    assert.equal(lotVerb({ status: 'delayed', phase: 1 }).enabled, true);
    assert.equal(lotVerb({ status: 'active' }).enabled, true);
    assert.equal(lotVerb({ status: 'done' }).enabled, false);
    assert.equal(lotVerb(null).enabled, false);
  });
});

describe('the shop window keeps its count after a buy (re-walk)', () => {
  it('sdbBought updates the open window with the box\'s stock', () => {
    const f = src('js/features/group-hall-social-feature.js');
    assert.match(f, /const win = \{ uid: b\.uid, handle: null \};\n\s*storeWin = win;\n[\s\S]{0,400}?win\.handle = openStoreDialog\(\{/);
    assert.match(f, /onClose: \(\) => \{ if \(storeWin === win\) storeWin = null; \},/);
    assert.match(f, /if \(storeWin && storeWin\.uid === b\.uid\) storeWin\.handle\?\.update\?\.\(\{ count: b\.stock\b[^;]*\}\);/);
  });
});

describe('the hall windows open over the People window (re-walk)', () => {
  it('.hx-win stands above .sw-shade', () => {
    const z = (css, sel) => Number(css.match(new RegExp(`\\${sel} \\{[^}]*z-index: calc\\(var\\(--z-dialog\\) \\+ (\\d+)\\)`))?.[1]);
    const hx = z(src('js/features/hall-extras-feature.js'), '.hx-win');
    const sw = z(src('js/ui/social-window.js'), '.sw-shade');
    assert.ok(hx > sw, `${hx} > ${sw}`);
  });
});
