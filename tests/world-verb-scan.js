/**
 * Every verb row a world menu can offer, read from the source (acorn): from each feature's verbsFor,
 * extraVerbs, decorateVerbs and verbOverride, content.js getVerbsFor and game.js menuVerbsFor, through
 * the functions they call, each object literal with an `id` and a `label` (or a helper given its id).
 * For tests/world-verb-kinds.test.js: a verb with no `durationMs` of its own takes its time from
 * js/action-timing.js, so it has to be on one of its lists.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { parse } from 'acorn';

const ENTRY = new Set(['verbsFor', 'extraVerbs', 'decorateVerbs', 'verbOverride']);
/** What a picker's, a tab's or a list's entries carry and a menu's rows never do. */
const NOT_A_ROW = ['tip', 'count', 'current', 'attrs', 'title', 'x', 'sprite', 'items', 'off', 'at', 'body', 'credits', 'kind', 'floorOnly'];
const isFn = (n) => /Function/.test(n?.type || '');
/** Another feature's own menu is its own entry; a pack row runs at once (game.js runPackCardVerb). */
const NOT_WORLD = new Set([...ENTRY, 'packVerbs', 'packVerbsFor', 'runPackVerb', 'runVerb', 'runVerbOverride']);
const nameOf = (k) => (k?.type === 'Identifier' ? k.name : k?.type === 'Literal' ? String(k.value) : '');

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  if (visit(node) === false) return;
  for (const key of Object.keys(node)) {
    const v = node[key];
    if (Array.isArray(v)) v.forEach((x) => walk(x, visit));
    else if (v && typeof v.type === 'string') walk(v, visit);
  }
}

function load(pub, rel, cache) {
  if (cache.has(rel)) return cache.get(rel);
  let src = '';
  try { src = readFileSync(join(pub, rel), 'utf8'); } catch { cache.set(rel, null); return null; }
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const m = { rel, ast, src, fns: new Map(), methods: new Map(), consts: new Map(), imports: new Map(), named: new Set() };
  cache.set(rel, m);
  const add = (map, k, v) => { if (k) (map.get(k) || map.set(k, []).get(k)).push(v); };
  walk(ast, (n) => {
    if (n.type === 'FunctionDeclaration') add(m.fns, n.id?.name, n);
    else if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) {
      if (isFn(n.init)) { add(m.fns, n.id.name, n.init); m.named.add(n.init); }
      else add(m.consts, n.id.name, n.init);
    } else if (n.type === 'Property' && isFn(n.value)) add(m.methods, nameOf(n.key), n.value);
    else if (n.type === 'MethodDefinition') add(m.methods, nameOf(n.key), n.value);
    else if (n.type === 'ImportDeclaration' && String(n.source.value).startsWith('.')) {
      const from = normalize(join(dirname(rel), String(n.source.value).split('?')[0]));
      for (const s of n.specifiers) m.imports.set(s.local.name, { from, name: s.type === 'ImportSpecifier' ? nameOf(s.imported) : '*' });
    }
  });
  return m;
}

/** [{ id, file, line, timed }]: `timed` when the row says its own durationMs. `id` is '' when the source does not name it. */
export function worldVerbs(pub) {
  const cache = new Map();
  // js/ui draws windows and menus; no verb is made there.
  const mod = (rel) => (rel.startsWith('js/ui/') ? null : load(pub, rel, cache));
  const features = readdirSync(join(pub, 'js/features')).filter((f) => f.endsWith('.js')).map((f) => `js/features/${f}`);
  const rows = [];
  const calls = [];
  const done = new Set();
  const queue = [];
  const push = (m, fn) => { if (m && fn && !done.has(fn)) { done.add(fn); queue.push([m, fn]); } };

  const consts = (m, name) => {
    const own = m.consts.get(name);
    if (own) return own.map((node) => [m, node]);
    const imp = m.imports.get(name);
    const from = imp && mod(imp.from);
    return from ? consts(from, imp.name) : [];
  };
  const fnsNamed = (m, name) => {
    const own = m.fns.get(name);
    if (own) return own.map((fn) => [m, fn]);
    const imp = m.imports.get(name);
    const from = imp && mod(imp.from);
    return from ? fnsNamed(from, imp.name) : [];
  };
  /** The strings an id expression can be. */
  const strings = (m, n, depth = 0) => {
    if (!n || depth > 5) return [];
    if (n.type === 'Literal') return typeof n.value === 'string' ? [n.value] : [];
    if (n.type === 'TemplateLiteral') {
      return n.quasis.slice(1).reduce((out, q, i) => {
        const mid = strings(m, n.expressions[i], depth + 1);
        return out.flatMap((a) => (mid.length ? mid : ['*']).map((b) => `${a}${b}${q.value.cooked}`));
      }, [n.quasis[0].value.cooked]);
    }
    if (n.type === 'ConditionalExpression') return [...strings(m, n.consequent, depth + 1), ...strings(m, n.alternate, depth + 1)];
    if (n.type === 'LogicalExpression') return [...strings(m, n.left, depth + 1), ...strings(m, n.right, depth + 1)];
    if (n.type === 'Identifier') return consts(m, n.name).flatMap(([mm, c]) => strings(mm, c, depth + 1));
    if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier') {
      return consts(m, n.object.name).flatMap(([mm, c]) => {
        const obj = c.type === 'CallExpression' ? c.arguments[0] : c;
        const p = obj?.type === 'ObjectExpression' && obj.properties.find((x) => x.type === 'Property' && nameOf(x.key) === n.property.name);
        return p ? strings(mm, p.value, depth + 1) : [];
      });
    }
    return [];
  };
  /** Says its own time: a durationMs whose value can't be `undefined` (content.js verb() passes on what it was given). */
  const timedRow = (o) => {
    const d = prop(o, 'durationMs');
    let open = !d;
    if (d) walk(d.value, (n) => { if (n.type === 'Identifier' && n.name === 'undefined') open = true; });
    return !open;
  };
  const prop = (o, key) => o.properties.find((p) => p.type === 'Property' && nameOf(p.key) === key);

  for (const rel of features) { const m = mod(rel); for (const e of ENTRY) for (const fn of m.methods.get(e) || []) push(m, fn); }
  const content = mod('content.js');
  for (const fn of content.fns.get('getVerbsFor') || []) push(content, fn);
  const game = mod('game.js');
  for (const fn of game.fns.get('menuVerbsFor') || []) push(game, fn);

  while (queue.length) {
    const [m, fn] = queue.pop();
    const params = (fn.params || []).map((p) => (p.type === 'AssignmentPattern' ? p.left : p)).map((p) => (p.type === 'Identifier' ? p.name : ''));
    // rows.map((v) => ({ durationMs: 0, ...v })): that function's rows all have their time.
    let stamped = false;
    walk(fn.body, (n) => {
      if (n.type === 'ObjectExpression' && !prop(n, 'id') && prop(n, 'durationMs') && n.properties.some((p) => p.type === 'SpreadElement')) stamped = true;
    });
    walk(fn.body, (n) => {
      // A helper kept in a const (content.js add) is walked on its own, with its own parameters.
      if (isFn(n) && m.named.has(n)) return false;
      if (n.type === 'ObjectExpression') {
        const id = prop(n, 'id');
        // { ...HELLO_VERB, enabled }: a row kept as a constant.
        if (!id) for (const sp of n.properties) {
          if (sp.type !== 'SpreadElement' || sp.argument.type !== 'Identifier') continue;
          for (const [mm, c] of consts(m, sp.argument.name)) {
            const obj = c.type === 'CallExpression' ? c.arguments[0] : c;
            const kept = obj?.type === 'ObjectExpression' && prop(obj, 'id') && prop(obj, 'label') ? strings(mm, prop(obj, 'id').value) : [];
            kept.forEach((x) => rows.push({ id: x, file: m.rel, line: n.loc.start.line, timed: stamped || timedRow(n) || timedRow(obj) }));
          }
        }
        if (id && prop(n, 'label') && !NOT_A_ROW.some((k) => prop(n, k))) {
          const own = id.value.type === 'Identifier' ? params.indexOf(id.value.name) : -1;
          const ids = own < 0 ? strings(m, id.value) : [];
          if (own >= 0) fn.verbParam = { at: own, timed: stamped || timedRow(n) };
          else (ids.length ? ids : ['']).forEach((x) => rows.push({ id: x, file: m.rel, line: n.loc.start.line, timed: stamped || timedRow(n) }));
        }
        return undefined;
      }
      // An arrow helper kept in a const inside the function is walked where it stands.
      if (n.type !== 'CallExpression') {
        if (n.type === 'Identifier') for (const [mm, f] of fnsNamed(m, n.name)) push(mm, f);
        return undefined;
      }
      const c = n.callee;
      if (c.type === 'Identifier') for (const [mm, f] of fnsNamed(m, c.name)) { push(mm, f); calls.push([m, f, n]); }
      const member = c.type === 'MemberExpression' ? c.property : c.type === 'ChainExpression' && c.expression?.callee?.type === 'MemberExpression' ? c.expression.callee.property : null;
      const method = nameOf(member);
      if (method && method !== 'query' && !NOT_WORLD.has(method)) for (const f of m.methods.get(method) || []) push(m, f);
      if (method === 'query' && n.arguments[0]?.type === 'Literal') {
        for (const rel of features) { const o = mod(rel); for (const f of o.methods.get(String(n.arguments[0].value)) || []) push(o, f); }
      }
      return undefined;
    });
  }
  for (const [m, f, n] of calls) {
    if (!f.verbParam) continue;
    const ids = strings(m, n.arguments[f.verbParam.at]);
    const timed = f.verbParam.timed || n.arguments.some((a) => a.type === 'ObjectExpression' && prop(a, 'durationMs'));
    (ids.length ? ids : ['']).forEach((x) => rows.push({ id: x, file: m.rel, line: n.loc.start.line, timed }));
  }
  return rows;
}
