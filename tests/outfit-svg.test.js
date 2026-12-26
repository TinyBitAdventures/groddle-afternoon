/**
 * OUTFIT DRAWINGS (Clothing Sandbox "Ask Claude", Austin 2026-12-22): one SVG over the Groddle figure becomes avatar
 * clothes on the rig's own bones (public/js/outfit-svg.js, tools/clothing/build-guide.mjs), and the page's half of
 * getting it there (public/clothing-maker/claude-panel.js). The site's inbox and a map's wardrobe there: tests/map-propose-ur-site.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { colourOf, drawnArticle, normalizeDrawnRecord, OUTFIT_SLOTS, readOutfit, readPath } from '../public/js/outfit-svg.js?v=d3925df4';
import { GUIDE_BODY, GUIDE_PARTS, GUIDE_VIEW } from '../public/js/outfit-guide-data.js?v=6ece1f48';
import { slotAssignments, SLOT_PARTS } from '../public/js/avatar-rig.js?v=c3559f28';
import { parseDesignPack, serializeDesignPack } from '../public/js/clothing-sandbox.js?v=2864f780';
import { mapOutfit, outfitLook, setMapWardrobe, wearOutfit, wornOutfit } from '../public/js/map-wardrobe.js?v=4aa67ecf';
import { outfitId, outfitRefusal } from '../public/js/outfit-rules.js?v=4cd223b2';
import { creatureAnswer, creatureVerbs, normaliseCreature } from '../public/js/map-creatures.js?v=5f6aff06';
import { keptDrawings, wardrobeOp } from '../public/js/builder/editor-wardrobe.js?v=d27ab697';
import { claudeLine, OUTFIT_EXAMPLES, outfitRecords } from '../public/clothing-maker/claude-panel.js?v=e95fafc1';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const svg = (inner, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480" data-groddle-outfit="1" data-name="Test"${attrs}>${inner}</svg>`;
const shirt = (inner) => svg(`<g data-piece="shirt" data-name="Tee"><g data-part="torso">${inner}</g></g>`);
const torso = (got) => got.pieces[0].shapes[got.pieces[0].parts.shirtTorso.variants[0][0].s ?? got.pieces[0].parts.shirtTorso.variants[0][0].ops[0].s];

describe('the figure', () => {
  it('is measured from the rig, and up to date', () => {
    execFileSync(process.execPath, [fileURLToPath(new URL('tools/clothing/build-guide.mjs', root)), '--check']);
  });
  it('has a place for every part a drawing may name', () => {
    for (const [slot, s] of Object.entries(OUTFIT_SLOTS)) {
      const list = slot === 'shoes' ? [...SLOT_PARTS.shoes, ...SLOT_PARTS.boots] : SLOT_PARTS[slot];
      for (const [name, p] of Object.entries(s.parts)) {
        assert.ok(list.some(([part]) => part === p.p), `${slot} ${name}: ${p.p} is a rig part`);
        assert.ok(GUIDE_PARTS[slot][p.p] || (slot === 'shoes' && GUIDE_PARTS.boots[p.p]), `${slot} ${name} has a place`);
        if (p.from) assert.ok(s.parts[p.from], `${slot} ${name} is made from a part of its own piece`);
      }
    }
    // Both figures stand on the page, side on the left half and back on the right.
    for (const [n, b] of Object.entries(GUIDE_BODY)) assert.ok(b[0] > 0 && b[1] > 0 && b[2] < GUIDE_VIEW[0] && b[3] < GUIDE_VIEW[1] && (n.startsWith('back') ? b[0] > 1000 : b[2] < 960), n);
  });
});

describe('reading a drawing', () => {
  it('puts a shape on its bone in the bone\'s own units, and makes the parts left out', () => {
    const got = readOutfit(svg('<g data-piece="shirt"><g data-part="torso"><rect x="340" y="830" width="180" height="300" fill="#c33"/></g><g data-part="arm-upper"><rect x="330" y="835" width="80" height="150" fill="teal"/></g></g>'));
    assert.ok(got.ok); assert.deepEqual(got.problems, []);
    const p = got.pieces[0];
    const s = p.shapes[p.parts.shirtTorso.variants[0][0].s];
    assert.deepEqual(s.b, [-8.6, -30.9, 9.4, -0.9]);
    assert.deepEqual(s.p[0].f, [204, 51, 51, 1]);
    assert.deepEqual(p.made, ['torso-back', 'arm-upper-far', 'arm-upper-back', 'arm-upper-back-right']);
    assert.ok(p.parts.sleeveUpperOffside && p.parts.backSleeveUpperLeft && p.parts.backSleeveUpperRight && !p.parts.sleeveLowerClose);
  });
  it('reads paths, transforms, groups, use, class rules and style as a browser does', () => {
    assert.deepEqual(readPath('m10 10h5v5l-5 0z m2 2 3 3').map((c) => c[0]).join(''), 'MLLLZML');
    assert.deepEqual(readPath('M0 0a5 5 0 0110 0').at(-1).slice(-2).map(Math.round), [10, 0], 'arc flags run together');
    assert.deepEqual(readPath('M0 0C1 1 2 2 3 3S5 5 6 6')[2].slice(1, 3), [4, 4], 'S carries the last handle on');
    const got = readOutfit(svg('<style>.a{fill:#00ff00;stroke:navy;stroke-width:10}</style><defs><circle id="dot" r="10"/></defs><g data-piece="shirt" transform="translate(100 0)"><g data-part="torso"><g transform="scale(2)"><use href="#dot" x="150" y="450" class="a"/></g></g></g>'));
    const s = torso(got);
    const cx = (s.b[0] + s.b[2]) / 2 * 10 + 426;
    assert.ok(Math.abs(cx - 400) < 1, `centre ${cx}`);
    assert.deepEqual(s.p[0].f, [0, 255, 0, 1]);
    assert.equal(s.p[0].s.w, 2, 'a stroke grows with its group');
  });
  it('keeps gradients, clip paths and opacity', () => {
    const got = readOutfit(shirt('<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="100%" style="stop-color:#000;stop-opacity:.5"/></linearGradient><clipPath id="c"><circle cx="430" cy="950" r="90"/></clipPath></defs><g opacity=".5"><rect x="340" y="830" width="180" height="300" fill="url(#g)" clip-path="url(#c)"/></g>'));
    assert.deepEqual(got.problems, []); assert.deepEqual(got.notes, []);
    const f = torso(got).p[0].f;
    assert.equal(f.t, 'l'); assert.deepEqual(f.st, [[0, 255, 255, 255, 0.5], [1, 0, 0, 0, 0.25]]);
    assert.ok(Math.abs(f.m[0] * 1638.4 - 18) < 0.01, 'it runs the width of the shape');
    assert.equal(got.pieces[0].parts.shirtTorso.variants[0][0].clip.length, 1);
    assert.deepEqual([colourOf('hsl(120, 100%, 50%)'), colourOf('rgba(1,2,3,.5)'), colourOf('#abc'), colourOf('none'), colourOf('expression(1)')], [[0, 255, 0, 1], [1, 2, 3, 0.5], [170, 187, 204, 1], null, null]);
  });
  it('says plainly what to fix, and keeps what it could read', () => {
    const got = readOutfit(svg('<g data-piece="shirt"><g data-part="torso"><rect x="340" y="830" width="180" height="300"/></g><g data-part="sleeve"><rect width="1" height="1"/></g></g><g data-piece="cape"><g data-part="body"/></g>'));
    assert.equal(got.pieces.length, 1);
    assert.match(got.problems[0], /"sleeve" is not a part of a shirt\. Its parts: torso/);
    assert.match(got.problems[1], /"cape" is not a kind of clothing/);
    assert.match(readOutfit(svg('<g data-piece="hat"><g data-part="hat-back"><rect x="300" y="300" width="300" height="300"/></g></g>')).problems[0], /belongs on the right figure/);
    assert.match(readOutfit('<svg viewBox="0 0 512 512"></svg>').problems[0], /viewBox="0 0 1920 1480"/);
    assert.match(readOutfit(svg('<g>')).problems[0], /closes <svg> where <g> is open/);
    assert.match(readOutfit('hello').problems[0], /no <svg>/);
  });
  it('nothing but shapes and colours comes through', () => {
    const got = readOutfit(shirt('<script>alert(1)</script><image href="https://x.example/a.png"/><foreignObject><b>hi</b></foreignObject><text>hi</text><rect onload="alert(1)" x="340" y="830" width="180" height="300" fill="url(javascript:1)" stroke="#123"/>'));
    const all = JSON.stringify(got.pieces);
    assert.doesNotMatch(all, /alert|javascript|https?:|onload|<|script/i);
    assert.equal(got.notes.filter((n) => /left out/.test(n)).length, 4);
    assert.equal(readOutfit(svg(`<g data-piece="shirt" data-name="&lt;img src=x&gt;"><g data-part="torso"><rect x="340" y="830" width="9" height="9"/></g></g>`)).pieces[0].name, 'img src=x');
  });
});

describe('wearing one', () => {
  const rec = (inner) => outfitRecords(readOutfit(svg(inner)), { now: 5 })[0];
  const box = '<rect x="340" y="1240" width="100" height="100"/>';
  it('survives the closet and a .json pack number for number, and a tampered record is refused', () => {
    for (const e of OUTFIT_EXAMPLES) {
      const recs = outfitRecords(readOutfit(read(`public/clothing-maker/examples/${e.file}.svg`)), { now: 5 });
      assert.deepEqual(parseDesignPack(JSON.stringify(serializeDesignPack(recs))).items, recs, e.file);
    }
    const r = rec('<g data-piece="hat"><g data-part="hat"><circle cx="450" cy="300" r="90"/></g></g>');
    const bad = (f) => { const c = JSON.parse(JSON.stringify(r)); f(c); return normalizeDrawnRecord(c); };
    assert.equal(bad((c) => { c.shapes[1].p[0].d = 'M0 0"/><script>'; }), null);
    assert.equal(bad((c) => { c.shapes[1].p[0].f = { t: 'b', id: 1, m: [1, 0, 0, 1, 0, 0] }; }), null);
    assert.equal(bad((c) => { c.parts.sideSkull = c.parts.sideHat; }), null);
    assert.equal(bad((c) => { c.parts.sideHat.variants[0][0].s = 999; }), null);
  });
  it('boots go on as boots, a vest shows its sleeves, a hat keeps or hides hair as asked', () => {
    const boots = drawnArticle(rec(`<g data-piece="shoes"><g data-part="boot">${box}</g><g data-part="shoe">${box}</g></g>`));
    assert.ok(slotAssignments({ shoes: boots.outfitEntry }).map.has('sideBootUpperCloseContainer_mc'));
    assert.equal(slotAssignments({ shoes: boots.outfitEntry }).boots, true, 'other trousers tuck in');
    assert.equal(slotAssignments({ shoes: boots.outfitEntry, pants: { name: 'x', drawn: true } }).boots, false, 'its own were drawn to meet it');
    const vest = drawnArticle(rec('<g data-piece="coat"><g data-part="body"><rect x="340" y="830" width="100" height="200"/></g></g>'));
    assert.equal(slotAssignments({ coat: vest.outfitEntry }).hidden.size, 0);
    const hat = (h) => drawnArticle(rec(`<g data-piece="hat" data-hair="${h}"><g data-part="hat"><circle cx="450" cy="300" r="90"/></g></g>`));
    assert.equal(hat('hide').outfitEntry.allowsHair, false);
    assert.equal(hat('below 500').outfitEntry.allowsHair, true);
    assert.ok(hat('below 500').data.parts.sideHatHairMask);
  });
  it('the examples read clean, and the guide names every part and no other', () => {
    for (const e of OUTFIT_EXAMPLES) { const g = readOutfit(read(`public/clothing-maker/examples/${e.file}.svg`)); assert.deepEqual([g.name, g.problems, g.notes], [e.name, [], []]); }
    const md = read('public/clothing-maker/claude.md');
    const table = md.slice(md.indexOf('| Piece | Parts'), md.indexOf('Behind the figure, draw'));
    for (const slot of Object.keys(OUTFIT_SLOTS)) assert.ok(table.includes(`| \`${slot}\` |`), slot);
    const known = new Set(Object.values(OUTFIT_SLOTS).flatMap((s) => Object.keys(s.parts)).concat(Object.keys(OUTFIT_SLOTS), ['-far']));
    for (const [, w] of table.matchAll(/`([a-z-]+)`/g)) assert.ok(known.has(w), `${w} is a real name`);
    assert.doesNotMatch(md, /[—–]/);
  });
});

describe('the line for Claude', () => {
  it('names the guide, the wish and the code; without a code it asks for the SVG', () => {
    assert.equal(claudeLine({ wish: ' a  hive hat ', origin: 'https://groddleafternoon.com', code: 'aaaa-bbbb-cccc' }), 'Read https://groddleafternoon.com/clothing-maker/claude.md and make me this to wear in Groddle Afternoon: a hive hat. If you can run commands, send it to my open sandbox with the code aaaa-bbbb-cccc; if not, give me the SVG to paste in.');
    assert.match(claudeLine({ origin: 'https://x' }), /whimsical\. Give me the SVG to paste into the sandbox\.$/);
  });
  it('a drawing never becomes markup on the page', () => {
    assert.doesNotMatch(read('public/clothing-maker/claude-panel.js'), /innerHTML|insertAdjacentHTML|DOMParser|document\.write/);
  });
});

describe('a community map lends clothes (js/map-wardrobe.js)', () => {
  const cowboy = read('public/clothing-maker/examples/cowboy.svg');
  const hat = svg('<g data-piece="hat"><g data-part="hat"><circle cx="450" cy="300" r="90"/></g></g>');
  it('puts one on over your own look and gives it back as it was', () => {
    const made = [];
    assert.deepEqual(setMapWardrobe([{ id: 'cowboy', name: 'Cowboy suit', svg: cowboy }, { id: 'hat', name: 'Hat', svg: hat }, { id: 'bad', name: 'x', svg: '<svg><script/></svg>' }, { id: '../up', name: 'x', svg: hat }], { map: 'm7abc', register: (n) => made.push(n) }), ['cowboy', 'hat']);
    const own = { outfit: { hair: { name: 'h' }, coat: { name: 'my_coat' }, dress: { name: 'my_dress' }, hat: { name: 'my_hat' } }, colors: { skin: {} } };
    assert.equal(outfitLook(own), own, 'nothing worn: the very same look');
    assert.equal(wearOutfit('cowboy').name, 'Cowboy suit');
    const on = outfitLook(own).outfit;
    assert.ok(on.coat.drawn && on.shirt.drawn && !on.dress, 'your dress is under nothing');
    assert.equal(on.hair.name, 'h');
    assert.ok(made.includes(on.hat.name));
    assert.equal(own.outfit.hat.name, 'my_hat', 'your own look is never changed');
    // Just a hat keeps your clothes; the same again takes it off.
    wearOutfit('hat');
    assert.equal(outfitLook(own).outfit.coat.name, 'my_coat');
    assert.equal(wearOutfit('hat'), null);
    assert.equal(wearOutfit('nope'), null);
    wearOutfit('hat'); setMapWardrobe(null);
    assert.deepEqual([wornOutfit(), mapOutfit('hat')], [null, null], 'off when the map ends');
  });
  it('a creature offers one with a verb, which reads Take it off while it is worn', () => {
    const n = normaliseCreature({ sprite: 'x', x: 0, y: 0, name: 'Keith', verbs: [{ label: 'Borrow a uniform', says: 'Hm.', wear: 'keeper' }, { label: 'Wave', wear: '../x' }] });
    assert.deepEqual(creatureVerbs(n).map((v) => v.label).slice(-2), ['Borrow a uniform', 'Wave']);
    assert.ok(creatureVerbs(n, 'keeper').some((v) => v.label === 'Take it off'));
    assert.equal(creatureAnswer(n, 'creature_0').wear, 'keeper');
    assert.equal(creatureAnswer(n, 'creature_1').wear, undefined);
  });
  it('the map maker takes what the sandbox kept, names it, and refuses what is not a drawing', () => {
    assert.deepEqual(keptDrawings(JSON.stringify([{ name: 'A', svg: hat }, { name: 1 }])), [{ name: 'A', svg: hat }]);
    assert.deepEqual(keptDrawings('{'), []);
    const r = wardrobeOp(`Here you go:\n${cowboy}\nEnjoy!`, [{ id: 'cowboy-suit' }]);
    assert.deepEqual([r.op.op, r.op.id, r.op.outfit.name], ['wardrobe.set', 'cowboy-suit-2', 'Cowboy suit']);
    assert.match(wardrobeOp('hello').why, /no <svg>/);
    assert.equal(outfitId("Keeper's  Uniform!"), 'keeper-s-uniform');
    assert.equal(outfitRefusal(cowboy), '');
    assert.match(outfitRefusal(cowboy.replace('<defs>', '<defs><image href="data:x"/>')), /Only shapes/);
  });
});
