import { describe, expect, it } from 'vitest';
import { BUILTINS, CONSTANTS, SPECIAL_FORMS } from '../src/core/functions';
import { Graph } from '../src/ui/graph';
import { CONSTANTS_DOC, FUNCTIONS, HELP, markup } from '../src/ui/help';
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
    for (const mode of Object.values(HELP)) {
      for (const topic of mode.topics) {
        for (const block of topic.details) {
          if (!('examples' in block)) continue;
          if (block.target === 'scientific') {
            const nb = new Notebook();
            for (const line of block.examples) {
              expect(nb.add(line).error, `${topic.title}: ${line}`).toBeUndefined();
            }
          } else {
            const g = new Graph();
            for (const line of block.examples) g.add(line);
            for (const v of g.views) expect(v.error, `${topic.title}: ${v.source}`).toBeUndefined();
          }
        }
      }
    }
  });

  it('has a short summary for every topic and the reference where functions are used', () => {
    for (const mode of Object.values(HELP)) {
      expect(mode.topics.length).toBeGreaterThan(3);
      for (const t of mode.topics) expect(t.summary.length, t.title).toBeLessThan(80);
    }
    expect(HELP.scientific.topics.some((t) => t.reference)).toBe(true);
    expect(HELP.graph.topics.some((t) => t.reference)).toBe(true);
  });

  it('tells the truth about the scientific mode', () => {
    const nb = new Notebook();
    const value = (src: string) => nb.add(src).result;
    expect(value('2^3!')).toBe('64');
    expect(value('-2^2')).toBe('−4');
    expect(value('2^3^2')).toBe('512');
    expect(value('-7 mod 3')).toBe('2');
    expect(value('1.5e3')).toBe('1500');
    expect(value('0x1F + 0b101 + 0o17')).toBe('51');
    nb.add('x = 4');
    expect(value('1/2x')).toBe('0.125');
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
