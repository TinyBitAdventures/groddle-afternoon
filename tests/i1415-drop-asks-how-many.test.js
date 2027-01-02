// I1415: a stack dropped on a display box asks how many (bag_furniture_sdb.js verbs.deposit drop_many).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homeStorageFeature as homeStorage } from '../public/js/features/home-storage-feature.js?v=51992c03';
import { countStart } from '../public/js/ui/count-chooser.js?v=aa3089ab';

const homes = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');

/** dropInBox as the feature has it, with what it calls given here. */
function rig({ have = 838, refusal = null, asks = true } = {}) {
  const at = homes.indexOf('function dropInBox(');
  const src = homes.slice(at, homes.indexOf('\n}\n', at) + 2);
  const log = { deposits: [], asked: null, toasts: [], data: {} };
  const box = { id: 7, classTsid: 'bag_furniture_sdb' };
  const world = { decor: { items: [box] } };
  const engine = {
    inv: { bubble: have },
    toast: (m) => log.toasts.push(m),
    playSound() {},
    setData: (k, v) => { log.data[k] = v; },
    query: (name, spec) => { assert.equal(name, 'homeDepositAsk'); if (!asks) return null; log.asked = spec; return true; },
  };
  const make = new Function('env', `with (env) { ${src}; return dropInBox; }`);
  const env = {
    get decor() { return world.decor; },
    get scene() { return world.scene === undefined ? {} : world.scene; },
    placedItem: (d, id) => d?.items.find((r) => r.id === id) || null,
    depositInBox: (e, b, cls, n) => { const k = Math.min(n, e.inv[cls]); if (!k) return { ok: false, reason: 'missing' }; e.inv[cls] -= k; log.deposits.push(k); return { ok: true }; },
    countItem: (inv, cls) => inv[cls] || 0,
    displayRefusal: () => refusal,
    displayMeta: () => ({}),
  };
  const drop = make(env);
  return { log, world, box, engine, drop: (n) => drop(engine, box, 'bubble', n, null) };
}

describe('I1415: a drop on a display box', () => {
  it('opens on the dragged stack, of every one you carry', () => {
    assert.equal(countStart('storageDrop', 838, 250), 250);
    const r = rig();
    r.drop(250);
    assert.deepEqual([r.log.asked.max, r.log.asked.stack], [838, 250]);
    assert.deepEqual(r.log.deposits, [], 'nothing moves until it is answered');
    r.log.asked.onOk(300);
    assert.deepEqual([r.log.deposits, r.engine.inv.bubble], [[300], 538]);
  });
  it('a lone one goes straight in, and a refusal is said at once', () => {
    const one = rig({ have: 1 });
    one.drop(1);
    assert.equal(one.log.asked, null);
    assert.deepEqual(one.log.deposits, [1]);
    const no = rig({ refusal: { reason: 'other_class', msg: 'no' } });
    no.drop(250);
    assert.equal(no.log.asked, null);
  });
  it('the answer is checked again: another room, a box taken away, or a pack spent meanwhile', () => {
    const left = rig();
    left.drop(250);
    left.world.decor = { items: [] };
    left.log.asked.onOk(250);
    assert.deepEqual([left.log.deposits.length, left.log.toasts.length, left.engine.inv.bubble], [0, 1, 838]);
    const gone = rig();
    gone.drop(250);
    gone.world.decor.items.length = 0;
    gone.log.asked.onOk(250);
    assert.deepEqual([gone.log.deposits.length, gone.engine.inv.bubble], [0, 838]);
    const spent = rig();
    spent.drop(250);
    spent.engine.inv.bubble = 20;
    spent.log.asked.onOk(250);
    assert.deepEqual([spent.log.deposits, spent.engine.inv.bubble], [[20], 0], 'never more than is carried');
  });
  it('the window answers only for more than one', () => {
    assert.equal(homeStorage.homeDepositAsk({ cls: 'bubble', max: 1, stack: 1, onOk() {} }), null);
    assert.equal(homeStorage.homeDepositAsk({}), null);
  });
});
