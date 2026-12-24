/**
 * I421 (ours): the ticket window says where you will come back to, from the place the return itself reads.
 * Run: node --test tests/ticket-way-back-i421.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wayBackLine } from '../public/js/map-way-back.js?v=bc6f31d0';

const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const fn = (name) => { const at = src.search(new RegExp(`(async )?function ${name}\\(`)); return src.slice(at, src.indexOf('\n}\n', at)); };

describe('I421: where a ticket brings you back', () => {
  it('names the street, or your home', () => {
    assert.equal(wayBackLine({ tsid: 'GLI2V0UN7RD1T2J' }, { label: 'Hechey Track' }), 'You’ll come back to Hechey Track.');
    assert.equal(wayBackLine({ tsid: 'RH_HOME_INT' }, { home: true, label: 'Your House' }), 'You’ll come back to your home.');
  });

  it('says nothing rather than a street\'s id', () => {
    assert.equal(wayBackLine(null, { label: 'x' }), '');
    assert.equal(wayBackLine({ tsid: 'GLI2V0UN7RD1T2J' }, {}), '');
  });

  it('the line and the return read the same place', () => {
    assert.match(fn('wayBackLineHere'), /instanceSourceHere\(/);
    assert.match(fn('startParadiseFlight'), /paradiseSourceLocation = opts\.sourceLocation \|\| instanceSourceHere\(/);
    assert.match(fn('confirmParadiseTicketActivation'), /note: wayBackLineHere\(\),/);
  });
});
