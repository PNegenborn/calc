import { describe, expect, it } from 'vitest';
import { SIMPLE_KEYPAD, scientificKeys } from '../src/ui/keypads';

describe('keypads', () => {
  it('fills the simple grid exactly: 4 × 5', () => {
    expect(SIMPLE_KEYPAD).toHaveLength(20);
  });

  it('fills the scientific grid exactly: 5 × 8', () => {
    expect(scientificKeys(false, 'deg').reduce((n, k) => n + (k.span ?? 1), 0)).toBe(40);
  });

  it('switches functions with 2nd and shows the 2nd function small', () => {
    const normal = scientificKeys(false, 'deg');
    const second = scientificKeys(true, 'deg');
    const sin = normal.findIndex((k) => k.label === 'sin');
    expect(normal[sin]).toMatchObject({ key: 'ins:sin(', alt: 'asin' });
    expect(second[sin]).toMatchObject({ label: 'asin', key: 'ins:asin(', alt: undefined });
    expect(second.find((k) => k.key === 'cmd:2nd')?.active).toBe(true);
  });

  it('shows the angle mode on its key', () => {
    expect(scientificKeys(false, 'rad').find((k) => k.key === 'cmd:angle')?.label).toBe('RAD');
  });

  it('gives every key a unique label within a layer', () => {
    for (const second of [false, true]) {
      const labels = scientificKeys(second, 'deg').map((k) => k.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});
