import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GROUP_SPACE, formatValue } from '../src/core/format';
import { D, complex, real } from '../src/core/value';

const S = GROUP_SPACE;
const f = (x: string, options = {}) => formatValue(real(new D(x)), options);

describe('number formats', () => {
  it('keeps the default form', () => {
    expect(f('1234567.891')).toBe('1234567.891');
    expect(formatValue(real(new D(2).div(3)))).toBe('0.666666666666667');
    expect(f('6.02214076e23')).toBe('6.02214076e23');
  });

  it('shows fewer digits', () => {
    expect(formatValue(real(new D(2).div(3)), { digits: 6 })).toBe('0.666667');
    expect(f('1234567.891', { digits: 6 })).toBe('1.23457e6');
    // whole numbers stay exact
    expect(f('2432902008176640000', { digits: 6 })).toBe('2432902008176640000');
  });

  it('writes scientific and engineering notation', () => {
    expect(f('12345', { notation: 'scientific' })).toBe('1.2345e4');
    expect(f('0.5', { notation: 'scientific' })).toBe('5e-1');
    expect(f('12345', { notation: 'engineering' })).toBe('12.345e3');
    expect(f('0.000123456', { notation: 'engineering' })).toBe('123.456e-6');
    expect(f('42', { notation: 'engineering' })).toBe('42');
    expect(f('-1500000', { notation: 'engineering' })).toBe('-1.5e6');
  });

  it('groups thousands from five digits on', () => {
    expect(f('1234567.891', { group: true })).toBe(`1${S}234${S}567.891`);
    expect(f('-98765', { group: true })).toBe(`-98${S}765`);
    expect(f('1234', { group: true })).toBe('1234');
    expect(f('0.123456', { group: true })).toBe('0.123456');
  });

  it('shows a decimal comma', () => {
    expect(f('3.25', { comma: true })).toBe('3,25');
    expect(f('1234567.5', { comma: true, group: true })).toBe(`1${S}234${S}567,5`);
    expect(f('1.5e-9', { comma: true })).toBe('1,5e-9');
  });

  it('shows complex numbers in polar form, the angle in the angle mode', () => {
    const z = complex(new D(3), new D(4));
    expect(formatValue(z)).toBe('3 + 4i');
    expect(formatValue(z, { polar: 'deg', digits: 6 })).toBe('5∠53.1301°');
    expect(formatValue(z, { polar: 'rad', digits: 6 })).toBe('5∠0.927295');
    expect(formatValue(complex(new D(0), new D(-2)), { polar: 'grad' })).toBe('2∠-100ᵍ');
    // a real number stays as it is
    expect(formatValue(real(-2), { polar: 'deg' })).toBe('-2');
  });
});

describe('settings', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null });
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts with the defaults', async () => {
    const { getSettings, DEFAULTS } = await import('../src/ui/settings');
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('repairs stored nonsense and takes over the old light theme', async () => {
    store.set('calc.settings', JSON.stringify({ digits: 99, notation: 'roman', theme: 'pink', group: 'yes' }));
    const { getSettings } = await import('../src/ui/settings');
    expect(getSettings()).toMatchObject({ digits: 15, notation: 'normal', theme: 'dark', group: false });
  });

  it('takes over the light theme chosen before there were settings', async () => {
    store.set('calc.theme', 'light');
    const { getSettings } = await import('../src/ui/settings');
    expect(getSettings().theme).toBe('light');
  });

  it('keeps a change and tells whether numbers look different', async () => {
    const events: unknown[] = [];
    vi.stubGlobal('window', { dispatchEvent: (e: CustomEvent) => events.push(e.detail ?? e.type) });
    vi.stubGlobal('CustomEvent', class { constructor(public type: string, init?: { detail?: unknown }) { Object.assign(this, init); } });
    vi.stubGlobal('Event', class { constructor(public type: string) {} });
    const { getSettings, setSettings } = await import('../src/ui/settings');
    setSettings({ digits: 8 });
    expect(getSettings().digits).toBe(8);
    expect(JSON.parse(store.get('calc.settings')!).digits).toBe(8);
    expect(events.at(-1)).toEqual({ display: true });
    setSettings({ vibrate: false });
    expect(events.at(-1)).toEqual({ display: false });
  });

  it('formats results on screen with the settings', async () => {
    const { setSettings } = await import('../src/ui/settings');
    const { show } = await import('../src/ui/display');
    vi.stubGlobal('CustomEvent', class { constructor(public type: string) {} });
    setSettings({ comma: true, group: true });
    expect(show(real(new D('-1234567.5')))).toBe(`−1${S}234${S}567,5`);
  });
});
