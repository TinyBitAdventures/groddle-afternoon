/**
 * The eleven giants_info rows a Giant introduces itself with (I1663), written into public/js/giant-love.js
 * between its GIANTS_INFO marks from glitch-GameServerJS config_base.js, words as they stand there.
 *
 *   node tools/giants/meets.mjs           write the rows
 *   node tools/giants/meets.mjs --check   exit 1 when the file differs from the source
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FILE = join(ROOT, 'public/js/giant-love.js');
const SOURCE = join(ROOT, '../glitch-GameServerJS/config_base.js');
const START = '// GIANTS_INFO start (tools/giants/meets.mjs)\n';
const END = '// GIANTS_INFO end\n';

/** One `var name = [..]` or `{..}` of config_base.js (it closes at the line's start), evaluated alone. */
function sourceVar(text, name) {
  const m = new RegExp(`^var ${name}\\s*=\\s*([\\[{][\\s\\S]*?^[\\]}]);`, 'm').exec(text);
  if (!m) throw new Error(`config_base.js: no var ${name}`);
  return vm.runInNewContext(`(${m[1]})`, {});
}

/** The rows as source text, in config.giants order. */
export function giantsInfoBlock() {
  const text = readFileSync(SOURCE, 'utf8');
  const info = sourceVar(text, 'giants_info');
  const rows = sourceVar(text, 'giants').map((id) => {
    const g = info[id];
    const row = { giantOf: g.giant_of, personality: g.personality, desc: g.desc, followers: g.followers, gender: g.gender };
    for (const [key, text] of Object.entries(row)) if (!text || /[—–]|glitch/i.test(text)) throw new Error(`${id}.${key}: not fit to show as it stands`);
    return `  ${id}: Object.freeze(${JSON.stringify(row).replace(/"([a-zA-Z]+)":/g, ' $1: ').replace(/,(?= [a-zA-Z]+: ")/g, ',').replace(/}$/, ' }')}),`;
  });
  return `${START}export const GIANTS_INFO = Object.freeze({\n${rows.join('\n')}\n});\n${END}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = readFileSync(FILE, 'utf8');
  const a = now.indexOf(START);
  const b = now.indexOf(END);
  if (a < 0 || b < a) throw new Error('giant-love.js has lost its GIANTS_INFO marks');
  const next = now.slice(0, a) + giantsInfoBlock() + now.slice(b + END.length);
  if (next === now) console.log('giant-love.js: the rows match the source');
  else if (process.argv.includes('--check')) { console.error('giant-love.js: the rows differ from the source; run node tools/giants/meets.mjs'); process.exit(1); }
  else { writeFileSync(FILE, next); console.log('giant-love.js: rows written'); }
}
