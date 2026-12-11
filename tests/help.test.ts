import { describe, expect, it } from 'vitest';
import { BUILTINS, CONSTANTS, SPECIAL_FORMS } from '../src/core/functions';
import { Graph } from '../src/ui/graph';
import { CONSTANTS_DOC, FUNCTIONS, SECTIONS, markup } from '../src/ui/help';
import { Notebook } from '../src/ui/notebook';
import { SimpleCalc } from '../src/ui/simple';

describe('help', () => {
  it('explains every function and constant', () => {
    const documented = new Set([...FUNCTIONS, ...CONSTANTS_DOC].map((f) => f.name));
    const aliases = new Set(['π', 'φ']);
    for (const name of [...Object.keys(BUILTINS), ...SPECIAL_FORMS, ...Object.keys(CONSTANTS)]) {
      if (!aliases.has(name)) expect(documented, `no help for ${name}`).toContain(name);
    }
  });

  it('has reference examples that work', () => {
    for (const f of [...FUNCTIONS, ...CONSTANTS_DOC]) {
      const nb = new Notebook();
      nb.add('1');
      const v = nb.add(f.example);
      expect(v.error, `${f.name}: ${f.example}`).toBeUndefined();
    }
  });

  it('has examples that work, one group at a time', () => {
    for (const section of SECTIONS) {
      for (const block of section.blocks) {
        if (!('examples' in block)) continue;
        if (block.target === 'scientific') {
          const nb = new Notebook();
          for (const line of block.examples) {
            expect(nb.add(line).error, line).toBeUndefined();
          }
        } else {
          const g = new Graph();
          for (const line of block.examples) g.add(line);
          for (const v of g.views) expect(v.error, v.source).toBeUndefined();
        }
      }
    }
  });

  it('tells the truth about the simple mode', () => {
    const calc = new SimpleCalc();
    for (const k of ['5', '0', '×', '1', '0', '%', '='] as const) calc.press(k);
    expect(calc.view().main).toBe('5');
  });

  it('splits markup', () => {
    expect(markup('a `b` **c** d')).toEqual([
      { text: 'a ', kind: 'plain' },
      { text: 'b', kind: 'code' },
      { text: ' ', kind: 'plain' },
      { text: 'c', kind: 'bold' },
      { text: ' d', kind: 'plain' },
    ]);
  });
});
