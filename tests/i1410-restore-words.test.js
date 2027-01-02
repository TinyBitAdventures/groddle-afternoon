// I1410: the restore window's words are quests/quest.js getDesc's, with the end item's own name_single.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { cultivationDef, restoreDescription } from '../public/js/home-cultivation.js?v=4209c752';

const root = new URL('../', import.meta.url);
const items = new URL('../glitch-GameServerJS/items/', root);
const jobs = JSON.parse(readFileSync(new URL('public/assets/content/street-jobs.json', root), 'utf8'));
const textOf = (name) => `This ${name} has been depleted! Complete this project to restore it to its youthful state.`;

describe('a worn out cultivation says it has been depleted (I1410)', () => {
  it('names the end item as the source does, for every restore project', { skip: !existsSync(items) }, () => {
    const protos = Object.entries(jobs.restorations);
    assert.ok(protos.length >= 16);
    for (const [proto, rest] of protos) {
      const src = readFileSync(new URL(`${rest.endItems[0]}.js`, items), 'utf8');
      const name = /var name_single = "([^"]+)"/.exec(src)[1];
      assert.equal(restoreDescription(proto), textOf(name), proto);
    }
  });

  it('calls every garden just Garden, and keeps its size in the title', () => {
    assert.equal(restoreDescription('proto_herb_garden_large'), textOf('Garden'));
    const cls = jobs.restorations.proto_herb_garden_large.phases[0].classTsid;
    assert.equal(jobs.classes[cls].title, 'Large Herb Garden');
    assert.ok(cultivationDef('proto_herb_garden_large'));
  });

  it('is the words of both your own project and a friend\'s', () => {
    const own = readFileSync(new URL('public/js/features/homes-feature.js', root), 'utf8');
    const friend = readFileSync(new URL('public/js/features/home-street-mp-feature.js', root), 'utf8');
    assert.match(own, /desc: restoreDescription\(item\.protoClass\)/);
    assert.match(friend, /desc: restoreDescription\(r\.proto\)/);
  });
});
