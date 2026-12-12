import { describe, expect, it } from 'vitest';
import { Engine } from '../src/core/evaluator';
import { FloatCompiler, gammaFloat, work } from '../src/core/float';
import { gamma } from '../src/core/gamma';
import { parseExpression } from '../src/core/parser';
import { D } from '../src/core/value';
import { Graph } from '../src/ui/graph';

function setup(lines: string[] = [], angle: 'deg' | 'rad' = 'rad') {
  const engine = new Engine();
  engine.setAngle(angle);
  for (const l of lines) engine.run(l);
  return { engine, compiler: new FloatCompiler(engine) };
}

const fx = (src: string, lines: string[] = [], angle: 'deg' | 'rad' = 'rad') =>
  setup(lines, angle).compiler.compile(parseExpression(src), ['x']);

describe('float compiler', () => {
  it('agrees with the exact engine', () => {
    const exprs = [
      '2x^2 - 3x + 1', 'sin(x) + cos(2x)', '1/2x', 'sqrt(abs(x)) + exp(x/3)', 'ln(x^2 + 1)',
      'x mod 3', 'floor(x) + frac(x)', 'atan(x) * 2', 'max(x, 1, -x)', 'x! ', '√x²', 'x°',
      'log(x^2 + 2, 3)', 'round(x, 2)', 'if(x < 0, -x, x^3)', 'sum(k, 1, 10, x/k)', 'nCr(10, 3) + x',
    ];
    for (const src of exprs) {
      const { engine, compiler } = setup();
      const f = compiler.compile(parseExpression(src), ['x']);
      for (const x of [0.5, 1.25, 2, 3.7]) {
        const exact = engine.evaluate(parseExpression(src), new Map([['x', { kind: 'real', v: new D(x) }]])).v.toNumber();
        expect(f(x), `${src} at ${x}`).toBeCloseTo(exact, 9);
      }
    }
  });

  it('respects the angle mode', () => {
    expect(fx('sin(x)', [], 'deg')(90)).toBeCloseTo(1, 12);
    expect(fx('sin(x)')(Math.PI / 2)).toBeCloseTo(1, 12);
    expect(fx('asin(x)', [], 'deg')(1)).toBeCloseTo(90, 9);
  });

  it('uses variables and user functions from the engine', () => {
    const f = fx('k f(x) + c', ['k = 2.5', 'f(x) = x^2', 'c := k + 1']);
    expect(f(2)).toBeCloseTo(13.5, 12);
  });

  it('supports user functions with recursion via if', () => {
    const f = fx('fac(x)', ['fac(n) = if(n <= 1, 1, n*fac(n-1))']);
    expect(f(5)).toBe(120);
    expect(fx('g(x)', ['g(n) = g(n)'])(1)).toBeNaN(); // endless recursion gives NaN, no crash
  });

  it('computes sequences with the exact engine', () => {
    const { compiler } = setup(['a(0) = 1', 'a(n) = 0.5a(n-1) + 2']);
    const a = compiler.userFunction('a')!;
    expect(a(20)).toBeCloseTo(3.99999713897705, 12);
    expect(a(1.5)).toBeNaN();
    expect(a(-1)).toBeNaN();
  });

  it('gives NaN for impossible values instead of throwing', () => {
    expect(fx('1/(x-1)')(1)).toBe(Infinity);
    expect(fx('ln(x)')(-1)).toBeNaN();
    expect(fx('sqrt(x)')(-4)).toBeNaN();
    expect(fx('x mod 0')(3)).toBeNaN();
  });

  it('reports mistakes in the formula when compiling', () => {
    expect(() => fx('foo(x)')).toThrow(/Unknown function/);
    expect(() => fx('y + 1')).toThrow(/Unknown name 'y'/);
    expect(() => fx('sin(x, 2)')).toThrow(/expects 1 argument/);
  });

  it('can treat self-calls as a variable, for cobweb maps', () => {
    const { engine, compiler } = setup(['r = 3', 'x(0) = 0.2', 'x(n+1) = r*x(n)*(1-x(n))']);
    const body = [...engine.funcs.get('x')!.cases.values()].find((c) => c.params[0]!.kind === 'var')!.body;
    const g = compiler.compile(body, ['t'], { self: { name: 'x', as: 't' } });
    expect(g(0.5)).toBeCloseTo(0.75, 12);
  });
});

describe('gamma for numbers', () => {
  it('matches factorials and known values', () => {
    expect(gammaFloat(5)).toBe(24);
    expect(gammaFloat(0.5)).toBeCloseTo(Math.sqrt(Math.PI), 12);
    expect(gammaFloat(-0.5)).toBeCloseTo(-2 * Math.sqrt(Math.PI), 11);
    expect(gammaFloat(-2)).toBeNaN();
    for (const x of [0.1, 1.7, 3.3, 10.3, 25.5, 120.25, -3.7]) {
      const exact = gamma(new D(x)).toNumber();
      expect(gammaFloat(x) / exact, String(x)).toBeCloseTo(1, 12);
    }
  });
});

describe('time limit for drawing', () => {
  function compiled(...lines: string[]) {
    const g = new Graph();
    for (const l of lines) g.add(l);
    return g.drawables[g.drawables.length - 1]!;
  }

  it('stops a slow recursive function in time and gives NaN for the rest', () => {
    const d = compiled('f(x) = if(x < 2, x, f(x−1) + f(x−2))', 'f');
    if (d.kind !== 'curve') throw new Error('kind');
    work.begin(50);
    const t = performance.now();
    const values = [30, 31, 32, 33].map((x) => d.f(x)); // each would take seconds
    const ms = performance.now() - t;
    expect(work.end()).toBe(true);
    expect(ms).toBeLessThan(500);
    expect(values.every(Number.isNaN)).toBe(true);
  });

  it('stops a long sum in time', () => {
    const d = compiled('sum(k, 1, x, 1/k)');
    if (d.kind !== 'curve') throw new Error('kind');
    work.begin(30);
    const t = performance.now();
    for (let i = 0; i < 2000; i++) d.f(99_000);
    expect(performance.now() - t).toBeLessThan(400);
    expect(work.end()).toBe(true);
  });

  it('leaves quick pictures alone', () => {
    const d = compiled('f(x) = if(x < 2, x, f(x−1) + f(x−2))', 'f');
    if (d.kind !== 'curve') throw new Error('kind');
    work.begin(1000);
    expect(d.f(10)).toBe(55);
    expect(work.end()).toBe(false);
    // and outside a picture there is no limit
    expect(d.f(20)).toBe(6765);
  });

  it('climbs a long sequence over several pictures', () => {
    const d = compiled('r = 3.9', 'p(0) = 0.2', 'p(n+1) = r p(n)(1 − p(n))');
    if (d.kind !== 'points') throw new Error('kind');
    let value = NaN;
    let pictures = 0;
    while (Number.isNaN(value) && pictures < 200) {
      work.begin(15);
      value = d.f(60_000);
      work.end();
      pictures++;
    }
    expect(pictures).toBeGreaterThan(1);
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
  });
});
