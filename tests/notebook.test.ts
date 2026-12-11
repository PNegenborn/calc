import { describe, expect, it } from 'vitest';
import { LineEditor } from '../src/ui/editor';
import { Notebook, closeParens } from '../src/ui/notebook';

const results = (nb: Notebook): string[] =>
  nb.views.map((v) => (v.kind === 'error' ? `!${v.error!.message}` : v.result));

describe('notebook: cells', () => {
  it('evaluates cells in order and numbers them', () => {
    const nb = new Notebook();
    nb.add('k = 2.5');
    nb.add('f(x) = k x^2 + 1');
    nb.add('f(2)');
    expect(nb.views.map((v) => v.id)).toEqual([1, 2, 3]);
    expect(results(nb)).toEqual(['k = 2.5', 'defined', '11']);
  });

  it('recomputes everything below when a cell changes', () => {
    const nb = new Notebook();
    nb.add('k = 2');
    nb.add('y = 3k');
    nb.add('y + 1');
    nb.update(1, 'k = 10');
    expect(results(nb)).toEqual(['k = 10', 'y = 30', '31']);
  });

  it('shows errors per cell and keeps going', () => {
    const nb = new Notebook();
    nb.add('1/0');
    nb.add('2 + 2');
    expect(results(nb)).toEqual(['!Division by zero', '4']);
    expect(nb.views[0]!.error).toMatchObject({ start: 0, end: 3 });
  });

  it('turns cells that depend on a removed definition into errors', () => {
    const nb = new Notebook();
    nb.add('k = 2');
    nb.add('k + 1');
    nb.remove(1);
    expect(results(nb)).toEqual(["!Unknown name 'k'"]);
  });

  it('keeps ids stable when a cell is removed, so #n still points at the same cell', () => {
    const nb = new Notebook();
    nb.add('10');
    nb.add('20');
    nb.add('#2 * 2');
    nb.remove(1);
    expect(nb.views.map((v) => v.id)).toEqual([2, 3]);
    expect(results(nb)).toEqual(['20', '40']);
    expect(nb.add('5').id).toBe(4);
  });

  it('uses ans for the previous result', () => {
    const nb = new Notebook();
    nb.add('6 * 7');
    nb.add('ans + 1');
    expect(results(nb)).toEqual(['42', '43']);
  });

  it('makes values of assignments available through #n', () => {
    const nb = new Notebook();
    nb.add('k = 4');
    nb.add('#1 + 1');
    expect(results(nb)).toEqual(['k = 4', '5']);
  });

  it('shows formulas with their current value', () => {
    const nb = new Notebook();
    nb.add('y := 2w');
    nb.add('w = 5');
    expect(results(nb)).toEqual(['y := …', 'w = 5']);
    nb.add('y');
    expect(results(nb)[2]).toBe('10');
  });

  it('treats comment lines as headings and plot lines as plots', () => {
    const nb = new Notebook();
    nb.add('// Reeksen');
    nb.add('plot sin(x)');
    expect(nb.views.map((v) => v.kind)).toEqual(['empty', 'plot']);
  });

  it('recomputes in the chosen angle mode', () => {
    const nb = new Notebook();
    nb.add('sin(90)');
    nb.setAngle('rad');
    expect(results(nb)[0]).toBe('0.893996663600558');
    nb.add('sin(pi/2)');
    expect(results(nb)[1]).toBe('1');
  });

  it('evaluates recursive sequences', () => {
    const nb = new Notebook();
    nb.add('fib(0) = 0');
    nb.add('fib(1) = 1');
    nb.add('fib(n) = fib(n-1) + fib(n-2)');
    nb.add('fib(50)');
    expect(results(nb)[3]).toBe('12586269025');
  });

  it('closes missing parentheses', () => {
    const nb = new Notebook();
    nb.add('sin(30');
    expect(results(nb)).toEqual(['0.5']);
  });

  it('saves and restores its state', () => {
    const nb = new Notebook();
    nb.add('k = 3');
    nb.add('k^2');
    nb.setAngle('rad');
    const copy = new Notebook(JSON.parse(JSON.stringify(nb.state())));
    expect(results(copy)).toEqual(['k = 3', '9']);
    expect(copy.angle).toBe('rad');
    expect(copy.add('1').id).toBe(3);
  });

  it('clears everything', () => {
    const nb = new Notebook();
    nb.add('k = 3');
    nb.clear();
    expect(nb.views).toHaveLength(0);
    expect(nb.add('k').kind).toBe('error');
  });
});

describe('notebook: preview and check', () => {
  it('previews expressions and value assignments against the current state', () => {
    const nb = new Notebook();
    nb.add('k = 2');
    expect(nb.preview('k * 21')).toBe('42');
    expect(nb.preview('m = k + 1')).toBe('3');
    expect(nb.preview('sin(30')).toBe('0.5');
  });

  it('shows no preview for plain numbers, definitions, errors and unfinished input', () => {
    const nb = new Notebook();
    expect(nb.preview('42')).toBe('');
    expect(nb.preview('f(x) = x')).toBe('');
    expect(nb.preview('1/0')).toBe('');
    expect(nb.preview('2 +')).toBe('');
  });

  it('does not change the state while previewing', () => {
    const nb = new Notebook();
    nb.preview('k = 5');
    expect(nb.preview('k')).toBe('');
  });

  it('checks the syntax before a line becomes a cell', () => {
    const nb = new Notebook();
    expect(nb.check('2 + 3')).toBeUndefined();
    expect(nb.check('2 +')?.message).toMatch(/incomplete/);
  });
});

describe('closeParens', () => {
  it('adds missing closing parentheses, before a comment', () => {
    expect(closeParens('sin(cos(1')).toBe('sin(cos(1))');
    expect(closeParens('f(2 // test')).toBe('f(2) // test');
    expect(closeParens('(1+2)')).toBe('(1+2)');
  });
});

describe('line editor', () => {
  it('inserts at the cursor', () => {
    const ed = new LineEditor();
    ed.insert('12');
    ed.left();
    ed.insert('+');
    expect([ed.text, ed.cursor]).toEqual(['1+2', 2]);
  });

  it('deletes function names in one step', () => {
    const ed = new LineEditor();
    ed.insert('2sin(');
    ed.backspace();
    expect(ed.text).toBe('2');
    ed.insert(' mod ');
    ed.backspace();
    expect(ed.text).toBe('2');
  });

  it('deletes single characters otherwise', () => {
    const ed = new LineEditor();
    ed.set('x2');
    ed.backspace();
    expect(ed.text).toBe('x');
  });

  it('moves the cursor within bounds', () => {
    const ed = new LineEditor();
    ed.set('abc', 1);
    ed.left();
    ed.left();
    expect(ed.cursor).toBe(0);
    ed.end();
    ed.right();
    expect(ed.cursor).toBe(3);
    ed.home();
    ed.deleteForward();
    expect(ed.text).toBe('bc');
  });

  it('splits the text at the cursor', () => {
    const ed = new LineEditor();
    ed.set('sin(30)', 4);
    expect([ed.before, ed.after]).toEqual(['sin(', '30)']);
  });
});
