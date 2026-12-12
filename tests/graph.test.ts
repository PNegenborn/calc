import { describe, expect, it } from 'vitest';
import { type Drawable, Graph, defaultRange, niceStep } from '../src/ui/graph';
import { bifurcationBounds, bifurcationColumn } from '../src/ui/plotmath';

function graph(...lines: string[]) {
  const g = new Graph();
  for (const l of lines) g.add(l);
  return g;
}

const kinds = (g: Graph) => g.views.map((v) => v.kind);

describe('graph lines', () => {
  it('plots expressions in x, y = …, and named functions', () => {
    const g = graph('sin(x)', 'y = x^2', 'f(x) = 2x + 1', 'f');
    expect(kinds(g)).toEqual(['curve', 'curve', 'curve', 'curve']);
    const [sin, sq, f] = g.drawables as [Drawable, Drawable, Drawable];
    expect(sin!.kind === 'curve' && sin.f(Math.PI / 2)).toBeCloseTo(1, 12); // radians by default
    expect(sq!.kind === 'curve' && sq.f(3)).toBe(9);
    expect(f!.kind === 'curve' && f.f(2)).toBe(5);
  });

  it('shows the value of a formula without x, which may be far out of view', () => {
    const g = graph('1+2*3^4!', 'x^2');
    expect(g.views[0]).toMatchObject({ kind: 'curve', note: 'y = 564859072963' });
    expect(g.views[1]!.note).toBeUndefined();
  });

  it('turns k = … into a slider that the curves use', () => {
    const g = graph('k = 2', 'k x');
    expect(g.views[0]).toMatchObject({ kind: 'slider', slider: { name: 'k', value: 2, min: -10, max: 10 } });
    g.setSlider(g.views[0]!.id, 3.14159);
    expect(g.views[0]!.source).toBe('k = 3.1'); // rounded to the slider step (0.1)
    const curve = g.drawables[0]!;
    expect(curve.kind === 'curve' && curve.f(2)).toBeCloseTo(6.2, 12);
  });

  it('draws sequences as points, with base cases as plain definitions', () => {
    const g = graph('a(0) = 1', 'a(n) = 0.5a(n-1) + 2');
    expect(kinds(g)).toEqual(['definition', 'sequence']);
    const d = g.drawables[0]!;
    expect(d.kind).toBe('points');
    if (d.kind === 'points') {
      expect(d.start).toBe(0);
      expect(d.f(1)).toBe(2.5);
    }
  });

  it('offers a cobweb for first-order sequences', () => {
    const g = graph('r = 3.2', 'x(0) = 0.2', 'x(n+1) = r x(n)(1 - x(n))');
    const seq = g.views[2]!;
    expect(seq).toMatchObject({ kind: 'sequence', canCobweb: true, cobweb: false });
    g.setCobweb(seq.id, true);
    const d = g.drawables.find((x) => x.id === seq.id)!;
    expect(d.kind).toBe('cobweb');
    if (d.kind === 'cobweb') {
      expect(d.map(0.5)).toBeCloseTo(0.8, 12);
      expect(d.terms[0]).toBe(0.2);
      expect(d.terms[1]).toBeCloseTo(0.512, 12);
    }
  });

  it('does not offer a cobweb when the rule needs more than the previous term', () => {
    const g = graph('fib(0) = 0', 'fib(1) = 1', 'fib(n) = fib(n-1) + fib(n-2)', 'b(0) = 1', 'b(n) = b(n-1) + n');
    expect(g.views[2]!.canCobweb).toBe(false);
    expect(g.views[4]!.canCobweb).toBe(false);
  });

  it('shows errors per line and keeps drawing the rest', () => {
    const g = graph('foo(x)', 'cos(x)', 'plot sin(x)', '2 +');
    expect(kinds(g)).toEqual(['error', 'curve', 'error', 'error']);
    expect(g.views[0]!.error?.message).toMatch(/Unknown function/);
    expect(g.views[2]!.error?.hint).toMatch(/sin\(x\)/);
    expect(g.drawables).toHaveLength(1);
  });

  it('uses definitions from the scientific notebook', () => {
    const g = new Graph(undefined, { cells: [{ id: 1, source: 'c = 5' }, { id: 2, source: 'h(x) = x + c' }], nextId: 3, angle: 'deg' });
    g.add('h(x) * 2');
    const d = g.drawables[0]!;
    expect(d.kind === 'curve' && d.f(1)).toBe(12);
  });

  it('hides lines and switches the angle mode', () => {
    const g = graph('sin(x)');
    g.toggle(g.views[0]!.id);
    expect(g.drawables).toHaveLength(0);
    g.toggle(g.views[0]!.id);
    g.setAngle('deg');
    const d = g.drawables[0]!;
    expect(d.kind === 'curve' && d.f(90)).toBeCloseTo(1, 12);
  });

  it('keeps its state', () => {
    const g = graph('k = 4', 'k sin(x)');
    const copy = new Graph(g.state());
    expect(copy.views.map((v) => v.source)).toEqual(['k = 4', 'k sin(x)']);
    copy.add('x');
    expect(copy.views[2]!.id).toBe(3);
  });
});

describe('slider helpers', () => {
  it('picks a sensible range and step', () => {
    expect(defaultRange(2)).toEqual([-10, 10]);
    expect(defaultRange(-35)).toEqual([-100, 100]);
    expect(niceStep(0.1)).toBe(0.1);
    expect(niceStep(0.37)).toBeCloseTo(0.2, 12);
  });
});

describe('bifurcation diagram', () => {
  function logistic() {
    const g = new Graph();
    g.add('r = 3.2');
    g.add('p(0) = 0.2');
    const seq = g.add('p(n+1) = r p(n)(1 − p(n))');
    return { g, id: seq.id };
  }

  it('is offered for a sequence whose rule uses a slider', () => {
    const { g, id } = logistic();
    const v = g.views.find((x) => x.id === id)!;
    expect(v.param).toBe('r');
    expect(v.bifurcation).toBe(false);
  });

  it('is not offered without a slider in the rule', () => {
    const g = new Graph();
    g.add('u(0) = 1');
    const seq = g.add('u(n) = 0.5u(n−1) + 2');
    expect(g.views.find((x) => x.id === seq.id)!.param).toBeUndefined();
  });

  it('draws the long-term values for each parameter value', () => {
    const { g, id } = logistic();
    g.setBifurcation(id, true);
    const d = g.drawables.find((x) => x.id === id)!;
    expect(d.kind).toBe('bifurcation');
    if (d.kind !== 'bifurcation') return;
    expect(d.param).toBe('r');
    expect(d.start).toBeCloseTo(0.2);
    // r = 2.5: one fixed point 1 − 1/r = 0.6
    const one = bifurcationColumn(d, 2.5);
    expect(new Set(one.map((y) => y.toFixed(6))).size).toBe(1);
    expect(one[0]).toBeCloseTo(0.6, 6);
    // r = 3.2: a 2-cycle; r = 3.5: a 4-cycle
    expect(new Set(bifurcationColumn(d, 3.2).map((y) => y.toFixed(6))).size).toBe(2);
    expect(new Set(bifurcationColumn(d, 3.5).map((y) => y.toFixed(6))).size).toBe(4);
    // r = 3.9: chaos, many different values
    expect(new Set(bifurcationColumn(d, 3.9).map((y) => y.toFixed(6))).size).toBeGreaterThan(50);
    // r = 5: runs away
    expect(bifurcationColumn(d, 5)).toEqual([]);
  });

  it('does not depend on where the slider is', () => {
    const { g, id } = logistic();
    g.setBifurcation(id, true);
    const before = g.drawables.find((x) => x.id === id)!;
    g.setSlider(g.views[0]!.id, 1.5);
    const after = g.drawables.find((x) => x.id === id)!;
    if (before.kind !== 'bifurcation' || after.kind !== 'bifurcation') throw new Error('kind');
    expect(bifurcationColumn(after, 3.5)).toEqual(bifurcationColumn(before, 3.5));
  });

  it('finds the bounded part for the view', () => {
    const { g, id } = logistic();
    g.setBifurcation(id, true);
    const d = g.drawables.find((x) => x.id === id)!;
    if (d.kind !== 'bifurcation') throw new Error('kind');
    const b = bifurcationBounds(d, -10, 10)!;
    // bounded for r from −2 to 4
    expect(b.xmin).toBeGreaterThan(-2.6);
    expect(b.xmin).toBeLessThan(-1.9);
    expect(b.xmax).toBeGreaterThan(3.9);
    expect(b.xmax).toBeLessThan(4.6);
    expect(b.ymax).toBeGreaterThan(1);
    expect(bifurcationBounds(d, 5, 10)).toBeUndefined();
  });

  it('cobweb and bifurcation exclude each other', () => {
    const { g, id } = logistic();
    g.setCobweb(id, true);
    g.setBifurcation(id, true);
    let v = g.views.find((x) => x.id === id)!;
    expect(v.bifurcation).toBe(true);
    expect(v.cobweb).toBe(false);
    g.setCobweb(id, true);
    v = g.views.find((x) => x.id === id)!;
    expect(v.cobweb).toBe(true);
    expect(v.bifurcation).toBe(false);
    expect(g.state().entries.find((e) => e.id === id)!.bifurcation).toBe(false);
  });
});

describe('complex numbers in a graph', () => {
  it('draws a line without x from the exact value, also through complex steps', () => {
    const g = new Graph();
    g.add('abs(3 + 4i)');
    expect(g.views[0]!.note).toBe('y = 5');
    const d = g.drawables[0]!;
    expect(d.kind === 'curve' && d.f(7)).toBe(5);
  });

  it('says so when the value is complex', () => {
    const g = new Graph();
    g.add('2 + i');
    expect(g.views[0]!.note).toBe('y = 2 + i: complex, not on the graph');
  });

  it('leaves out the points where a curve is complex', () => {
    const g = new Graph();
    g.add('sqrt(x)');
    const d = g.drawables[0]!;
    expect(d.kind === 'curve' && d.f(4)).toBe(2);
    expect(d.kind === 'curve' && Number.isNaN(d.f(-4))).toBe(true);
  });
});
