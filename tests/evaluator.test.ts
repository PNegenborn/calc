import { beforeEach, describe, expect, it } from 'vitest';
import { Engine } from '../src/core/evaluator';
import { CalcEvalError } from '../src/core/errors';
import { formatValue } from '../src/core/format';

let eng: Engine;
beforeEach(() => {
  eng = new Engine();
});

/** Run lines in order; return the formatted result of the last one. */
const calc = (...lines: string[]): string => {
  let out = '';
  for (const line of lines) {
    const r = eng.run(line);
    out = r.kind === 'value' || (r.kind === 'assigned' && r.value) ? formatValue(r.value!) : r.kind;
  }
  return out;
};

const fails = (...lines: string[]): CalcEvalError => {
  try {
    calc(...lines);
  } catch (e) {
    if (e instanceof CalcEvalError) return e;
    throw e;
  }
  throw new Error(`expected an evaluation error for ${lines.join(' ; ')}`);
};

describe('arithmetic with decimals', () => {
  it('has no binary floating point errors', () => {
    expect(calc('0.1 + 0.2')).toBe('0.3');
    expect(calc('1.1 * 1.1')).toBe('1.21');
    expect(calc('0.3 - 0.1')).toBe('0.2');
  });

  it('follows the precedence rules', () => {
    expect(calc('1 + 2*3')).toBe('7');
    expect(calc('-2^2')).toBe('-4');
    expect(calc('2^3^2')).toBe('512');
    expect(calc('x = 4', '1/2x')).toBe('0.125');
  });

  it('rounds the display, not the stored value', () => {
    expect(calc('1/3')).toBe('0.333333333333333');
    expect(calc('1/3 * 3')).toBe('1');
    expect(calc('2/3')).toBe('0.666666666666667');
  });

  it('switches to scientific notation for large and small numbers', () => {
    expect(calc('2^100')).toBe('1.26765060022823e30');
    expect(calc('1/2^30')).toBe('9.31322574615479e-10');
    expect(calc('1e-7')).toBe('0.0000001');
    expect(calc('123456789012345')).toBe('123456789012345');
    expect(calc('1234567890123456.5')).toBe('1.23456789012346e15');
    expect(calc('2^64')).toBe('18446744073709551616');
  });

  it('computes mod with the sign of the divisor', () => {
    expect(calc('17 mod 5')).toBe('2');
    expect(calc('-7 mod 3')).toBe('2');
    expect(calc('7.5 mod 2')).toBe('1.5');
  });

  it('handles percent and factorial', () => {
    expect(calc('20%')).toBe('0.2');
    expect(calc('200 * 15%')).toBe('30');
    expect(calc('5!')).toBe('120');
    expect(calc('0!')).toBe('1');
    expect(calc('20!')).toBe('2432902008176640000');
    expect(calc('0.5!')).toBe(calc('sqrt(pi)/2'));
  });

  it('reports division by zero and bad powers', () => {
    expect(fails('1/0').message).toMatch(/Division by zero/);
    expect(fails('5 mod 0').message).toMatch(/mod 0/);
    expect(fails('0^-1').message).toMatch(/negative power/);
    expect(calc('(-8)^(1/3)')).toBe('1 + 1.73205080756888i'); // the principal value; root(-8, 3) is -2
    expect(calc('(-2)^3')).toBe('-8');
    expect(fails('(-3)!').message).toMatch(/negative integer/);
  });

  it('reports errors with the span of the failing part', () => {
    const e = fails('1 + 2/(3-3)');
    expect([e.span?.start, e.span?.end]).toEqual([4, 11]);
  });
});

describe('comparisons and if', () => {
  it('returns 1 for true and 0 for false', () => {
    expect(calc('3 > 2')).toBe('1');
    expect(calc('3 < 2')).toBe('0');
    expect(calc('2 <= 2')).toBe('1');
    expect(calc('2 != 2')).toBe('0');
  });

  it('ignores rounding noise in equality', () => {
    expect(calc('1/3*3 == 1')).toBe('1');
    expect(calc('sin(30) == 0.5')).toBe('1');
    expect(calc('1/3*3 < 1')).toBe('0');
  });

  it('only evaluates the chosen branch of if', () => {
    expect(calc('if(1 > 0, 5, 1/0)')).toBe('5');
    expect(calc('if(0, 1/0, 7)')).toBe('7');
  });
});

describe('constants and angles', () => {
  it('knows the constants', () => {
    expect(calc('pi')).toBe('3.14159265358979');
    expect(calc('π')).toBe('3.14159265358979');
    expect(calc('e')).toBe('2.71828182845905');
    expect(calc('φ')).toBe('1.61803398874989');
    expect(calc('r = 1', '2πr')).toBe('6.28318530717959');
  });

  it('uses degrees by default, with exact quarter turns', () => {
    expect(calc('sin(30)')).toBe('0.5');
    expect(calc('sin(180)')).toBe('0');
    expect(calc('cos(90)')).toBe('0');
    expect(calc('cos(-720)')).toBe('1');
    expect(calc('tan(45)')).toBe('1');
    expect(fails('tan(90)').message).toMatch(/is undefined/);
    expect(calc('asin(1)')).toBe('90');
    expect(calc('atan2(1, -1)')).toBe('135');
  });

  it('supports radians and grads', () => {
    eng.setAngle('rad');
    expect(calc('sin(pi)')).toBe('0');
    expect(calc('cos(pi/3)')).toBe('0.5');
    expect(calc('sin(30°)')).toBe('0.5');
    expect(fails('tan(pi/2)').message).toMatch(/is undefined/);
    eng.setAngle('grad');
    expect(calc('sin(100)')).toBe('1');
    expect(calc('sin(90°)')).toBe('1');
  });

  it('knows i', () => {
    expect(calc('2i')).toBe('2i');
    expect(calc('i^2')).toBe('-1');
  });
});

describe('functions', () => {
  it('evaluates roots, logs and exponentials', () => {
    expect(calc('sqrt(2)^2')).toBe('2');
    expect(calc('√16')).toBe('4');
    expect(calc('cbrt(-27)')).toBe('-3');
    expect(calc('root(-32, 5)')).toBe('-2');
    expect(calc('ln(e^3)')).toBe('3');
    expect(calc('log(1000)')).toBe('3');
    expect(calc('log(8, 2)')).toBe('3');
    expect(calc('log2(1024)')).toBe('10');
    expect(calc('sqrt(-1)')).toBe('i');
    expect(fails('ln(0)').message).toMatch(/> 0/);
    expect(fails('asin(2)').message).toMatch(/RAD mode/); // complex, and the engine is in DEG
  });

  it('evaluates rounding and number theory', () => {
    expect(calc('round(2.5)')).toBe('3');
    expect(calc('round(pi, 3)')).toBe('3.142');
    expect(calc('floor(-2.5)')).toBe('-3');
    expect(calc('frac(-2.75)')).toBe('-0.75');
    expect(calc('max(3, 9, 4)')).toBe('9');
    expect(calc('gcd(12, 18, 30)')).toBe('6');
    expect(calc('lcm(4, 6)')).toBe('12');
    expect(calc('nCr(49, 6)')).toBe('13983816');
    expect(calc('nPr(5, 2)')).toBe('20');
    expect(fails('gcd(1.5, 3)').message).toMatch(/integer/);
  });

  it('computes the gamma function accurately', () => {
    expect(calc('gamma(5)')).toBe('24');
    expect(calc('gamma(0.5)^2')).toBe(calc('pi'));
    expect(calc('gamma(1/3)')).toBe('2.67893853470775');
    expect(calc('gamma(-0.5)')).toBe('-3.54490770181103');
    expect(fails('gamma(-2)').message).toMatch(/pole/);
    // Reference: Γ(n+½) = (2n)! / (4^n n!) · √π, computed exactly
    expect(calc('170.5!')).toBe('9.4833675668248e307');
    eng.run('gamma(171.5)');
    expect(formatValue(eng.ans!, { digits: 30 })).toBe('9.4833675668247993362534054692e307');
  });

  it('checks the number of arguments', () => {
    expect(fails('sin(1, 2)').message).toMatch(/expects 1 argument,/);
    expect(fails('max()').message).toMatch(/at least 1/);
    expect(fails('log(1, 2, 3)').message).toMatch(/1 to 2/);
  });

  it('computes sums and products', () => {
    expect(calc('sum(k, 1, 100, k)')).toBe('5050');
    expect(calc('prod(k, 1, 5, k)')).toBe('120');
    expect(calc('sum(k, 1, 1000, 1/k^2)')).toBe('1.64393456668156');
    expect(calc('sum(k, 5, 1, k)')).toBe('0');
    expect(fails('sum(2, 1, 3, 1)').message).toMatch(/name/);
  });
});

describe('variables', () => {
  it('stores values with =', () => {
    expect(calc('k = 2.5', 'k * 2')).toBe('5');
    expect(calc('k = 2.5', 'y = 2k', 'k = 10', 'y')).toBe('5');
  });

  it('stores formulas with :=', () => {
    expect(calc('k = 2.5', 'y := 2k', 'k = 10', 'y')).toBe('20');
  });

  it('reports the current value of a formula, or none if it cannot be computed yet', () => {
    const r = eng.run('z := w + 1');
    expect(r).toMatchObject({ kind: 'assigned', name: 'z', mode: 'formula', value: undefined });
    expect(calc('w = 1', 'z')).toBe('2');
  });

  it('detects circular formulas', () => {
    expect(fails('a := b', 'b := a + 1', 'a').message).toMatch(/Circular reference/);
  });

  it('keeps ans and history references', () => {
    expect(calc('6 * 7', 'ans + 1')).toBe('43');
    eng.cellValue = (n) => (n === 3 ? eng.ans : undefined);
    expect(calc('#3 * 2')).toBe('86');
    expect(fails('#9').message).toMatch(/#9/);
  });

  it('protects builtin names', () => {
    expect(fails('pi = 3').message).toMatch(/built in/);
    expect(fails('sin(x) = x').message).toMatch(/built in/);
    expect(fails('ans = 1').message).toMatch(/built in/);
  });

  it('gives helpful errors for unknown names and misuse', () => {
    expect(fails('foo + 1').message).toMatch(/Unknown name 'foo'/);
    expect(fails('foo(1)').message).toMatch(/Unknown function/);
    expect(fails('a = 3', 'a(2)').hint).toBe('did you mean a*(…)?');
    expect(fails('sin + 1').hint).toBe('use sin(x)');
    expect(fails('[1, 2]').message).toMatch(/Matrices/);
  });
});

describe('user functions', () => {
  it('defines and calls functions', () => {
    expect(calc('f(x) = x^2 + 1', 'f(3)')).toBe('10');
    expect(calc('g(x, y) = sqrt(x^2 + y^2)', 'g(3, 4)')).toBe('5');
    expect(calc('h(x) = f(x) * 2', 'h(2)')).toBe('10');
  });

  it('binds late: functions see the current value of globals', () => {
    expect(calc('k = 2', 'f(x) = k*x', 'k = 5', 'f(3)')).toBe('15');
  });

  it('keeps parameters local', () => {
    expect(calc('x = 100', 'f(x) = x + 1', 'f(1)')).toBe('2');
    expect(calc('x')).toBe('100');
  });

  it('checks arity and name clashes', () => {
    expect(fails('f(x) = x', 'f(1, 2)').message).toMatch(/1 argument,/);
    expect(fails('f(x) = x', 'f(x, y) = x').message).toMatch(/already has 1 parameter/);
    expect(fails('v = 1', 'v(x) = x').message).toMatch(/already a variable/);
    expect(fails('f(x) = x', 'f = 1').message).toMatch(/already a function/);
  });

  it('allows recursion with if, up to a depth limit', () => {
    expect(calc('fac(n) = if(n <= 1, 1, n*fac(n-1))', 'fac(10)')).toBe('3628800');
    expect(calc('fac(500) > 0')).toBe('1');
    const e = fails('loop(n) = loop(n+1)', 'loop(1)');
    expect(e.message).toMatch(/Recursion too deep/);
    expect(e.hint).toMatch(/base cases/);
  });
});

describe('recursive sequences', () => {
  it('evaluates a sequence with a base case', () => {
    calc('a(0) = 1', 'a(n) = 0.5*a(n-1) + 2');
    expect(calc('a(1)')).toBe('2.5');
    expect(calc('a(2)')).toBe('3.25');
    expect(calc('a(100)')).toBe('4');
  });

  it('evaluates Fibonacci quickly and exactly through memoization', () => {
    calc('fib(0) = 0', 'fib(1) = 1', 'fib(n) = fib(n-1) + fib(n-2)');
    expect(calc('fib(30)')).toBe('832040');
    expect(calc('fib(80)')).toBe('23416728348467685');
  });

  it('computes deep terms bottom-up without blowing the stack', () => {
    calc('s(0) = 0', 's(n) = s(n-1) + n');
    expect(calc('s(20000)')).toBe('200010000');
  });

  it('supports the forward notation x(n+1)', () => {
    calc('r = 2', 'x(0) = 0.2', 'x(n+1) = r*x(n)*(1 - x(n))');
    expect(calc('x(1)')).toBe('0.32');
    expect(calc('x(2)')).toBe('0.4352');
  });

  it('recomputes when something it depends on changes', () => {
    calc('r = 2', 'x(0) = 0.2', 'x(n+1) = r*x(n)*(1 - x(n))');
    expect(calc('x(1)')).toBe('0.32');
    calc('r = 3');
    expect(calc('x(1)')).toBe('0.48');
    calc('x(0) = 0.5');
    expect(calc('x(1)')).toBe('0.75');
  });

  it('restricts the domain to integers from the first base case', () => {
    calc('a(0) = 1', 'a(n) = 2a(n-1)');
    expect(fails('a(-1)').message).toBe('a(n) only exists for integer n ≥ 0');
    expect(fails('a(1.5)').message).toMatch(/integer/);
    expect(calc('a(10)')).toBe('1024');
  });

  it('allows redefining and removing a single case', () => {
    calc('a(0) = 1', 'a(n) = 2a(n-1)');
    calc('a(0) = 3');
    expect(calc('a(2)')).toBe('12');
    eng.undefineCase('a', '0');
    expect(fails('a(2)').message).toMatch(/Recursion too deep/);
  });

  it('refuses absurdly many terms', () => {
    calc('a(0) = 1', 'a(n) = a(n-1)');
    expect(fails('a(10^9)').message).toMatch(/more than 100000 terms/);
  });
});

describe('statements', () => {
  it('returns plot commands unevaluated for the plot engine', () => {
    expect(eng.run('plot sin(x), -5..5').kind).toBe('plot');
  });

  it('treats comment-only lines as empty', () => {
    expect(eng.run('// kopje').kind).toBe('empty');
  });

  it('only updates ans for plain expressions', () => {
    calc('5');
    calc('k = 9');
    expect(calc('ans')).toBe('5');
  });
});
