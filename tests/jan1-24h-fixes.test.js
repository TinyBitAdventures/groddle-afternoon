import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pickPart, filterOptions, searchColourway } from '../public/js/avatar-tiles.js?v=c743e830';
import { expandCatalog, colourwaySwatches } from '../public/js/avatar-looks.js?v=e43f1b38';
import { vendorKinds } from '../public/js/vendor-finder.js?v=db7b87ee';
import { streetSkyHorizon } from '../public/js/sky-orb.js?v=f8a85fad';
import { groundDirt } from '../public/js/upkeep.js?v=d8d718f8';
import { STREET_FIXES } from '../public/js/street-fixes.js?v=68034705';
import { slashPlan, commandHelp } from '../public/js/slash-commands.js?v=7aa8f0ad';

const root = join(import.meta.dirname, '..');

describe('Jan 1 24h chat & report fixes', () => {
  it('#2312 (Hawkwell): skirt + pants stay worn together, and LED Converse is searchable & shows LED swatch corners', () => {
    const worn = pickPart(pickPart({ outfit: {} }, 'pants', 'plain_trousers'), 'skirt', 'Tutu');
    assert.equal(worn.outfit.pants, 'plain_trousers');
    assert.equal(worn.outfit.skirt, 'Tutu');
    const back = pickPart(worn, 'pants', 'leggings_pants');
    assert.equal(back.outfit.skirt, 'Tutu');
    assert.equal(back.outfit.pants, 'leggings_pants');

    const catalog = expandCatalog(JSON.parse(readFileSync(join(root, 'public/assets/avatar/catalog.json'), 'utf8')));
    const shoes = catalog.types.shoes;
    const converse = shoes.find((s) => s.name === 'converse');
    assert.ok(converse);
    assert.ok(filterOptions(shoes, 'led').some((s) => s.name === 'converse'));
    assert.equal(searchColourway('shoes', converse, 'led'), 7);
    const swatches = colourwaySwatches(converse);
    assert.ok(swatches[6].extra.length > 0, 'cyan LED converse variant 6 surfaces LED corner colour');
    assert.ok(swatches[7].extra.length > 0, 'red/yellow LED converse variant 7 surfaces LED corner colour');
  });

  it('tuqui tutorial trap: vendorKinds includes Gentle Island Bag Vendor when includeHub is 129', () => {
    const eco = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
    const idx = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8'));
    const pub = vendorKinds(eco, idx);
    assert.ok(!pub.some((k) => k.key === 'bags'), 'public list still excludes Gentle Island Bag Vendor');
    const tutorial = vendorKinds(eco, idx, undefined, { includeHub: '129' });
    const bags = tutorial.find((k) => k.key === 'bags');
    assert.ok(bags && bags.streets.includes('GA94UK1BH3D3FJL'), 'Progress Way Bag Vendor appears on Gentle Island');
  });

  it('#2311 (flask): streetSkyHorizon falls back to far mountain layer when sky layer has only clouds', () => {
    const skyOnlyClouds = { h: 2208, decos: [{ sprite: 'cloud_fluffy_1', x: 500, y: 400, w: 300, h: 120 }] };
    const mtns = { h: 2208, decos: [{ sprite: 'pinehills_distant_1', x: 500, y: 890, w: 600, h: 220 }] };
    const withoutFallback = streetSkyHorizon(skyOnlyClouds, 2208, { local: true });
    const withFallback = streetSkyHorizon(skyOnlyClouds, 2208, { local: true, fallbackLayers: [{ layer: mtns, local: true }] });
    assert.ok(withoutFallback > 1800, 'cloud-only sky fell back near bottom');
    assert.ok(withFallback < 1000, `mountain fallback anchors horizon in upper sky (got ${withFallback})`);
  });

  it('#2320 (Dr Flavius): Camsteeple Strat cleanup stays above bounds.b and ladder has lower rungs', () => {
    const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GCR1356LOEM1NUI.json'), 'utf8'));
    const pieces = groundDirt(street, { seed: 'GCR1356LOEM1NUI' });
    assert.ok(pieces.length > 0);
    for (const p of pieces) {
      assert.ok(p.y <= (street.bounds.b + 10), `cleanup piece below wall line at y=${p.y}`);
    }
    const fix = STREET_FIXES.GCR1356LOEM1NUI;
    assert.ok(fix && fix.decos.length === 2);
  });

  it('#2331 (Mogen): Verdant Green right extension stacks all 4 dirt_platform_long layers', () => {
    const ext = JSON.parse(readFileSync(join(root, 'public/assets/street-ext/GCR10S7GVKJ1ABI.json'), 'utf8'));
    assert.equal(ext.right.layers.middleground.length, 4);
  });

  it('Locutus stop leading: /stoplead is listed in commandHelp and planned by slashPlan', () => {
    assert.ok(commandHelp().some(([cmd]) => cmd === '/stoplead'));
    assert.deepEqual(slashPlan('/stoplead', {}), { command: '/stoplead', stopLead: true });
  });

  it('montuos web boards: CommunityText::lineHtml parses !##TS##! location and item tokens safely', () => {
    const siteDir = join(root, '../groddle-afternoon-site');
    const php = `
      require '${siteDir}/src/CommunityText.php';
      echo Groddle\\Minn\\CommunityText::lineHtml('See !##TS##!location|56#GLI3272LOTD1B1F|Groddle Forest Junction!##TS##! and !##TS##!item|apple|Apple!##TS##!', ['groddleafternoon.com']);
    `;
    const html = execFileSync('php', ['-r', php], { encoding: 'utf8' });
    assert.match(html, /href="\/world\/#place=56:Groddle%20Forest%20Junction"[^>]*>Groddle Forest Junction<\/a>/);
    assert.match(html, /href="\/encyclopedia\/items\/apple\/"[^>]*>Apple<\/a>/);
  });
});
