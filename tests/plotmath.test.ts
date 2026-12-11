import { describe, expect, it } from 'vitest';
import { bounds, formatTick, formatValue, fromPx, gridStep, homeView, sampleCurve, toPx, zoomAt } from '../src/ui/plotmath';

const size = { width: 400, height: 300 };

describe('plot math', () => {
  it('maps between graph units and pixels', () => {
    const v = homeView(size);
    expect(v.scale).toBe(20);
    expect(toPx(0, v, size)).toBe(200);
    expect(fromPx(400, v, size)).toBe(10);
    expect(bounds(v, size)).toEqual({ xmin: -10, xmax: 10, ymin: -7.5, ymax: 7.5 });
  });

  it('zooms around the pointer', () => {
    const v = zoomAt(homeView(size), size, 2, 300, 150);
    expect(v.scale).toBe(40);
    expect(fromPx(300, v, size)).toBeCloseTo(5, 12); // the point under the pointer stays put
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
