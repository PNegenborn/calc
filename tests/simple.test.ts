import { beforeEach, describe, expect, it } from 'vitest';
import { type SimpleKey, SimpleCalc } from '../src/ui/simple';

let calc: SimpleCalc;
beforeEach(() => {
  calc = new SimpleCalc();
});

/** Press keys given as a string; every character is one key ("C" and "⌫" included). */
const keys = (s: string): SimpleCalc => {
  for (const k of s) calc.press(k as SimpleKey);
  return calc;
};
const main = (s: string): string => keys(s).view().main;
const sub = (s: string): string => keys(s).view().sub;

describe('simple mode: typing', () => {
  it('shows 0 when empty', () => {
    expect(calc.view().main).toBe('0');
  });

  it('shows the sum with spaces around operators', () => {
    expect(main('125×4')).toBe('125 × 4');
  });

  it('does not allow leading zeros or double points', () => {
    expect(main('007')).toBe('7');
    expect(main('C1.2.3')).toBe('1.23');
    expect(main('C.5')).toBe('0.5');
    expect(main('C3+.')).toBe('3 + 0.');
  });

  it('replaces an operator typed after another', () => {
    expect(main('5+×')).toBe('5 ×');
    expect(main('C5×−')).toBe('5 × −');
    expect(main('C5×−+')).toBe('5 +');
  });

  it('only allows minus at the start', () => {
    expect(main('×')).toBe('0');
    expect(main('−3')).toBe('−3');
  });

  it('removes a dangling point before an operator', () => {
    expect(main('5.+')).toBe('5 +');
  });

  it('erases with backspace', () => {
    expect(main('123⌫')).toBe('12');
    expect(main('⌫⌫⌫')).toBe('0');
  });
});

describe('simple mode: live preview', () => {
  it('previews once there is an operation', () => {
    expect(sub('125')).toBe('');
    expect(sub('×4')).toBe('= 500');
    expect(sub('+')).toBe('= 500');
  });

  it('shows no preview for an error in progress', () => {
    expect(sub('1÷0')).toBe('');
  });

  it('previews percentages', () => {
    expect(sub('200×15%')).toBe('= 30');
  });
});

describe('simple mode: equals and continuing', () => {
  it('shows the sum small and the result big', () => {
    const v = keys('125×4=').view();
    expect(v).toMatchObject({ sub: '125 × 4 =', main: '500', final: true });
  });

  it('continues with the result when an operator follows', () => {
    keys('125×4=+10');
    expect(calc.view().main).toBe('500 + 10');
    expect(keys('=').view().main).toBe('510');
  });

  it('keeps full precision when continuing', () => {
    expect(main('1÷3=×3=')).toBe('1');
  });

  it('starts over when a digit follows', () => {
    expect(main('2+2=7')).toBe('7');
  });

  it('ignores = on empty input and a second =', () => {
    expect(calc.view().history).toHaveLength(0);
    keys('=');
    expect(calc.view().history).toHaveLength(0);
    keys('2+2==');
    expect(calc.view().history).toHaveLength(1);
  });

  it('closes open parentheses automatically', () => {
    expect(main('2×(3+4=')).toBe('14');
  });

  it('computes with decimals, not floats', () => {
    expect(main('0.1+0.2=')).toBe('0.3');
  });

  it('clears the result with backspace', () => {
    expect(main('2+2=⌫')).toBe('0');
  });
});

describe('simple mode: sign and percent', () => {
  it('toggles the sign of the number being typed', () => {
    expect(main('3±')).toBe('−3');
    expect(main('±')).toBe('3');
    expect(main('C5+3±')).toBe('5 − 3');
    expect(main('±')).toBe('5 + 3');
    expect(main('C5×3±')).toBe('5 × −3');
    expect(main('±')).toBe('5 × 3');
    expect(main('C5−3±')).toBe('5 + 3');
  });

  it('toggles the sign of a result', () => {
    keys('2+3=±');
    expect(calc.view().main).toBe('−5');
    expect(keys('=').view().main).toBe('−5');
    expect(keys('×2').view().main).toBe('−5 × 2');
  });

  it('puts a negative result in parentheses after an operator', () => {
    keys('2−5=');
    calc.press('C');
    calc.press('4');
    calc.press('×');
    calc.useEntry(1);
    expect(calc.view().main).toBe('−3');
  });

  it('computes percentages', () => {
    expect(main('50%=')).toBe('0.5');
  });
});

describe('simple mode: errors', () => {
  it('shows the error and keeps the input', () => {
    const v = keys('1÷0=').view();
    expect(v.error).toBe('Division by zero');
    expect(v.main).toBe('1 ÷ 0');
    expect(keys('⌫5=').view().main).toBe('0.2');
  });

  it('clears the error on the next key', () => {
    keys('1÷0=');
    keys('⌫');
    expect(calc.view().error).toBeUndefined();
  });
});

describe('simple mode: history', () => {
  it('records every result', () => {
    keys('2+2=3×3=');
    expect(calc.history.map((e) => `${e.n}: ${e.expression} = ${e.result}`)).toEqual([
      '1: 2 + 2 = 4',
      '2: 3 × 3 = 9',
    ]);
  });

  it('records the expression with the earlier result filled in', () => {
    keys('2+2=×10=');
    expect(calc.history[1]!.expression).toBe('4 × 10');
  });

  it('starts a new sum from a history entry', () => {
    keys('1÷3=5=');
    calc.useEntry(1);
    expect(calc.view().main).toBe('0.333333333333333');
    expect(keys('×3=').view().main).toBe('1');
  });

  it('replaces a history reference when a digit is typed after it', () => {
    keys('2+2=');
    calc.useEntry(1);
    expect(main('7')).toBe('7');
  });
});
