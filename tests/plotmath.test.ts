import { describe, expect, it } from 'vitest';
import {
  bounds, fitY, formatBound, formatTick, formatValue, fromPx, fromPy, gridStep, homeView, sampleCurve, squareView, toPx, upgradeView,
  viewFromBounds, visibleValues, zoomAt, type Feature, findFeatures,
} from '../src/ui/plotmath';

const size = { width: 400, height: 300 };

describe('plot math', () => {
  it('maps between graph units and pixels', () => {
    const v = homeView(size);
    expect(v).toEqual({ cx: 0, cy: 0, sx: 20, sy: 20 });
    expect(toPx(0, v, size)).toBe(200);
    expect(fromPx(400, v, size)).toBe(10);
    expect(bounds(v, size)).toEqual({ xmin: -10, xmax: 10, ymin: -7.5, ymax: 7.5 });
  });

  it('zooms around the pointer', () => {
    const v = zoomAt(homeView(size), size, 2, 2, 300, 150);
    expect([v.sx, v.sy]).toEqual([40, 40]);
    expect(fromPx(300, v, size)).toBeCloseTo(5, 12); // the point under the pointer stays put
  });

  it('stretches one axis at a time and squares it again', () => {
    const v = zoomAt(homeView(size), size, 1, 4, 200, 100);
    expect([v.sx, v.sy]).toEqual([20, 80]);
    expect(fromPy(100, v, size)).toBeCloseTo(2.5, 12);
    expect(squareView(v).sy).toBe(20);
  });

  it('turns a typed range into a view and back', () => {
    const v = viewFromBounds({ xmin: 0, xmax: 100, ymin: -1, ymax: 5 }, size)!;
    const b = bounds(v, size);
    expect([b.xmin, b.xmax, b.ymin, b.ymax].map((n) => +n.toFixed(9))).toEqual([0, 100, -1, 5]);
    expect(viewFromBounds({ xmin: 3, xmax: 1, ymin: 0, ymax: 1 }, size)).toBeUndefined();
    expect(formatBound(-7.499999999)).toBe('-7.5');
  });

  it('reads views stored by the older version', () => {
    expect(upgradeView({ cx: 1, cy: 2, scale: 30 })).toEqual({ cx: 1, cy: 2, sx: 30, sy: 30 });
    expect(upgradeView({ cx: 1 })).toBeUndefined();
  });

  it('fits the y axis to what is visible', () => {
    const home = homeView(size);
    const far = fitY(visibleValues([{ kind: 'curve', id: 1, color: '', f: () => 564859072963 }], home, size), home, size)!;
    expect(bounds(far, size).ymin).toBeLessThan(564859072963);
    expect(bounds(far, size).ymax).toBeGreaterThan(564859072963);
    const exp = fitY(visibleValues([{ kind: 'curve', id: 1, color: '', f: Math.exp }], home, size), home, size)!;
    expect(bounds(exp, size).ymax).toBeGreaterThan(Math.exp(10));
    // tan: the spikes near the asymptotes are left out
    const tan = fitY(visibleValues([{ kind: 'curve', id: 1, color: '', f: Math.tan }], home, size), home, size)!;
    expect(bounds(tan, size).ymax).toBeLessThan(100);
    expect(far.sx).toBe(home.sx); // x stays the same
    expect(fitY([], home, size)).toBeUndefined();
  });

  it('chooses grid steps of 1, 2 or 5', () => {
    expect(gridStep(20).major).toBe(5);
    expect(gridStep(100).major).toBe(1);
    expect(gridStep(400).major).toBe(0.2);
    expect(gridStep(400).minor).toBe(0.05);
  });

  it('formats ticks and values without noise', () => {
    expect(formatTick(0.30000000000000004, 0.1)).toBe('0.3');
    expect(formatTick(-2, 1)).toBe('−2');
    expect(formatTick(1e-17, 0.5)).toBe('0');
    expect(formatTick(2000000, 1000000)).toBe('2e6');
    expect(formatValue(Math.PI)).toBe('3.14159');
    expect(formatValue(NaN)).toBe('undefined');
    expect(formatValue(-1e-7)).toBe('−1e−7');
  });

  it('breaks curves at gaps and asymptotes', () => {
    const v = homeView(size);
    expect(sampleCurve((x) => x, v, size)).toHaveLength(1);
    expect(sampleCurve((x) => Math.sqrt(x), v, size)).toHaveLength(1); // left half is NaN
    expect(sampleCurve((x) => 1 / x, v, size).length).toBe(2);
    expect(sampleCurve(Math.tan, v, size)).toHaveLength(7); // 6 asymptotes in [−10, 10]
    expect(sampleCurve((x) => 1000 * x, v, size)).toHaveLength(1); // steep, but continuous
  });
});

describe('points of interest', () => {
  const size = { width: 400, height: 400 };
  const view = { cx: 0, cy: 0, sx: 20, sy: 20 }; // x and y from −10 to 10
  const curve = (f: (x: number) => number, color = '#5b9cff') => ({ kind: 'curve' as const, id: 1, color, f });
  const of = (fs: Feature[], kind: Feature['kind']) => fs.filter((f) => f.kind === kind);

  it('finds the zeros and the bottom of a parabola', () => {
    const fs = findFeatures([curve((x) => x * x - 2)], view, size);
    const roots = of(fs, 'root').map((f) => f.x).sort((a, b) => a - b);
    expect(roots).toHaveLength(2);
    expect(roots[0]).toBeCloseTo(-Math.SQRT2, 9);
    expect(roots[1]).toBeCloseTo(Math.SQRT2, 9);
    const [min] = of(fs, 'min');
    expect(min!.x).toBeCloseTo(0, 6);
    expect(min!.y).toBeCloseTo(-2, 9);
    expect(of(fs, 'max')).toHaveLength(0);
  });

  it('finds the tops and bottoms of sin(x)', () => {
    const fs = findFeatures([curve(Math.sin)], view, size);
    expect(of(fs, 'root')).toHaveLength(7); // −3π … 3π
    const maxima = of(fs, 'max');
    expect(maxima.length).toBe(3);
    for (const m of maxima) {
      expect(m.y).toBeCloseTo(1, 9);
      expect(Math.sin(m.x)).toBeCloseTo(1, 9);
    }
    expect(of(fs, 'min').length).toBe(3);
  });

  it('does not take the jumps of tan(x) for zeros', () => {
    const fs = findFeatures([curve(Math.tan)], view, size);
    const roots = of(fs, 'root');
    expect(roots).toHaveLength(7);
    for (const r of roots) expect(Math.abs(Math.tan(r.x))).toBeLessThan(1e-9);
  });

  it('finds where two curves cross', () => {
    const fs = findFeatures([curve((x) => x * x), curve((x) => x + 2, '#ff7a7a')], view, size);
    const cross = of(fs, 'cross').map((f) => [f.x, f.y]).sort((a, b) => a[0]! - b[0]!);
    expect(cross).toHaveLength(2);
    expect(cross[0]![0]).toBeCloseTo(-1, 9);
    expect(cross[0]![1]).toBeCloseTo(1, 9);
    expect(cross[1]![0]).toBeCloseTo(2, 9);
    expect(cross[1]![1]).toBeCloseTo(4, 9);
  });

  it('marks nothing for a straight line that never reaches 0 in view', () => {
    expect(findFeatures([curve(() => 3)], view, size)).toEqual([]);
  });
});
