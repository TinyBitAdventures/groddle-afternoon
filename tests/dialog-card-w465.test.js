// W465 (Austin 2026-12-31, his pick "B"): the plain dialogs as one card with its picture on top (js/ui/dialog-card.js), Modern only.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADLINE_MAX, ROW_LABEL_MAX, artFor, artOfClass, cardHeading, choiceLayout } from '../public/js/ui/dialog-card.js?v=fa4bc511';
import { buyButton, homeBuyCard } from '../public/js/quarter.js?v=e5701197';
import { HOME_SALE_KINDS, homeSaleDialog, homeSaleLead, homeSaleLines, homeSaleParts } from '../public/js/home-sale.js?v=6590b348';

const PUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (p) => readFileSync(join(PUB, p), 'utf8');

describe('W465: the picture', () => {
  it('finds a speaker, a wild thing or an item by the name on the card, each a file that is there', () => {
    for (const name of ['Sno Cone Vending Machine', 'Fox Ranger', 'Mr. Block', 'Smuggler', 'Myopic Delivery Frog', 'Street Spirit', 'The Greedy Street Spirit', 'Crown Game Teleporter', 'Play Cube', 'MaintenanceBot M-64', 'Greeterbot Sentry G-42', 'Groddle Gazette', 'Helga', 'Uncle', 'Juju Grandma', 'Visiting Stone', 'Bubble Tree', 'Plate of Beans', 'Chicken', 'Mr. Hairball', 'Hardware Vendor', 'Meal Vendor', 'Gardening Goods Vendor', 'Welcoming Flamingo', 'Bureaucrat']) {
      const src = artFor(name);
      assert.ok(src, name);
      assert.ok(existsSync(join(PUB, src)), `${name}: ${src}`);
    }
    assert.equal(artFor('  <b>fox ranger</b> '), artFor('Fox Ranger'));
    assert.ok(existsSync(join(PUB, artOfClass('npc_chicken'))));
  });
  it('shows none for a name it does not know', () => {
    for (const name of ['', null, 'Conversation', 'Skills', 'constructor', 'toString']) assert.equal(artFor(name), '', String(name));
    assert.equal(artOfClass('no_such_thing'), '');
  });
});

describe('W465: the headline', () => {
  it('a short line stands large where the title only says who talks', () => {
    assert.deepEqual(cardHeading({ title: 'Sno Cone Vending Machine', kicker: 'Sno Cone Vending Machine', text: 'How about a Sno Cone, then?' }), { kicker: 'Sno Cone Vending Machine', title: '', headline: true });
    assert.deepEqual(cardHeading({ text: 'Ready?' }), { kicker: '', title: '', headline: true });
  });
  it('a question of its own keeps its title, and a long talk the speaker, said once', () => {
    assert.deepEqual(cardHeading({ title: 'Delete all read mail?', kicker: 'Inbox', text: 'x' }), { kicker: 'Inbox', title: 'Delete all read mail?', headline: false });
    assert.deepEqual(cardHeading({ title: 'Smuggler', kicker: 'Smuggler', text: 'a'.repeat(HEADLINE_MAX + 1) }), { kicker: '', title: 'Smuggler', headline: false });
  });
  it('words that open with their question: the question is the title and nothing is lost', () => {
    const h = cardHeading({ text: 'Cancel your auction of 12 Planks? It comes back to you by mail.' });
    assert.equal(h.title, 'Cancel your auction of 12 Planks?');
    assert.equal(h.rest, 'It comes back to you by mail.');
    // Words with markup stay whole (renderQuestText drew them), and a statement before the question is no title.
    assert.equal(cardHeading({ text: '<b>Sure?</b> It is gone for good then, all of it, and nobody can bring any of it back to you again.' }).rest, undefined);
    assert.equal(cardHeading({ text: 'I know just the street to send you to. Ready to go?' }).rest, undefined);
  });
  it("a caller's own title wins", () => assert.equal(cardHeading({ title: 'This location is for sale!', kicker: '1116 Alakol Estates', text: 'x', card: { title: 'Buy this large home?' } }).title, 'Buy this large home?'));
});

describe('W465: the answers', () => {
  const long = 'x'.repeat(ROW_LABEL_MAX + 1);
  it('one, two side by side, two long ones stacked, more as a list', () => {
    assert.equal(choiceLayout(['OK']).kind, 'one');
    assert.equal(choiceLayout(['Yes', 'No']).kind, 'row');
    assert.equal(choiceLayout(['Yes', long]).kind, 'stack');
    assert.deepEqual(choiceLayout(['a', 'b', 'c', 'd']), { kind: 'list', cols: 2 });
    assert.deepEqual(choiceLayout(['a', 'b', 'c', 'Never mind'], { pinned: true }), { kind: 'list', cols: 1 }, 'the way out is not counted');
    assert.equal(choiceLayout(['a', 'b', 'c', 'd'], { hints: true }).cols, 1);
    assert.equal(choiceLayout(['a', 'b', 'c', long]).cols, 1);
  });
});

describe('W465: buying and selling a home', () => {
  const ESTATE = 'GQRAM1100BLOCK1';
  it('the buy card keeps what the long question says: one more home, its slot, its fixed size and look, half back', () => {
    const c = homeBuyCard({ street: ESTATE, lot: 1116, price: 200000, have: 357283, art: 'a.webp' });
    assert.match(c.title, /^Buy this (large |medium )?home\?$/);
    const said = [c.lead, ...c.facts.map((f) => f.text)].join(' ');
    for (const w of [/this size and this look for good/, /on top of yours/, /extra abode slot/, /Sells back for half: 100,000/]) assert.match(said, w);
    assert.equal(c.yes, 'Buy for 200,000');
    assert.equal(c.foot, 'You have 357,283. That leaves 157,283.');
    assert.equal(c.art, 'a.webp');
    assert.equal(buyButton(50, 12).foot, '', 'no sum below nothing');
  });
  it('the sell card has both columns for every kind, and carries what cannot be packed', () => {
    for (const kind of HOME_SALE_KINDS) {
      for (const room of kind === 'lot' ? [0, 1] : [0]) {
        const p = homeSaleParts(kind, { room, left: ['The feeder stays there.'] });
        assert.ok(p.keep.length && p.lost.length > 1, kind);
        assert.equal(p.lost.at(-1).text, 'The feeder stays there', kind);
        for (const { text } of [...p.keep, ...p.lost]) assert.doesNotMatch(text, /[—–<>]|\bwe\b|\bI\b/, text);
        // The same promises as the lines Classic shows.
        const lines = homeSaleLines(kind, { room }).join(' ');
        const keep = p.keep.map((r) => r.text).join(' ');
        for (const w of ['Furniture tab', 'Moving Box', 'Machines']) assert.equal(keep.includes(w), lines.includes(w) && !(kind === 'model' && w === 'Machines' && !lines.includes('Machines')), `${kind} ${room}: ${w}`);
      }
    }
    assert.equal(homeSaleLead({ back: 60000, paid: 120000 }), 'You get 60,000 currants back, of the 120,000 you paid.');
    assert.equal(homeSaleLead({ back: 0 }), 'You got it free, so nothing comes back.');
    const d = homeSaleDialog({ kind: 'model', label: 'x', back: 1, paid: 2, art: 'h.webp', onYes() {} });
    assert.equal(d.card.art, 'h.webp');
    assert.equal(d.danger, true, 'Keep it still has the focus and Sell still arms late');
  });
});

describe('W465: where it is drawn', () => {
  it('both dialogs dress their card, after its words and look and before it is placed beside its speaker', () => {
    const game = read('game.js');
    const beat = game.slice(game.indexOf('function renderQuestDialogueBeat'), game.indexOf('function fitLogCard'));
    const at = ['applyFamiliarLook(modal', 'dressDialogCard(modal', 'placeDialogueBySpeaker(modal'].map((s) => beat.indexOf(s));
    assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join());
    assert.match(read('js/features/quest-instances-feature.js'), /dressChoices\(dialog\.choices[\s\S]{0,300}dressDialogCard\(dialog\.modal/);
  });
  it('its rules are the Modern plain card’s alone: no rule of its block reaches Classic or the dark looks', () => {
    const css = read('style.css');
    const block = css.slice(css.indexOf('—— DIALOG CARD ——'), css.indexOf('.rook-museum-exhibit {'));
    for (const line of block.split('\n')) if (/\.quest-dialogue/.test(line) && /[{,]$/.test(line.trim())) assert.match(line, /data-ui="modern"\][^{]*data-look="plain"/, line);
    assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b(?![-\w])(?=[;\s)])/i, 'colours are tokens');
  });
  it('every picture a caller names by hand is there', () => {
    const src = readdirSync(join(PUB, 'js/features')).filter((f) => f.endsWith('.js')).map((f) => read(`js/features/${f}`)).join('\n');
    for (const m of src.matchAll(/card: \{ art: '([^']+)'/g)) assert.ok(existsSync(join(PUB, m[1])), m[1]);
  });
});
