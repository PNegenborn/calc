/**
 * What the tabs share: the last result (to carry it from one tab to another),
 * copying to the clipboard, and short messages ("Copied").
 */
import { formatValue } from '../core/format';
import { type Value, decode, encode, parts } from '../core/value';

export type Source = 'simple' | 'scientific';

export interface Shared {
  from: Source;
  /** The exact value (see encode in value.ts). */
  value: string;
  /** How it was shown. */
  result: string;
  at: number;
}

const KEY = 'calc.last';

/** Remember a result as the latest one of all tabs. */
export function publish(from: Source, value: Value): void {
  const shared: Shared = { from, value: encode(value), result: formatValue(value).replace(/^-/, '−'), at: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(shared));
  } catch {
    // storage blocked: nothing is shared, everything else still works
  }
}

/** The latest result, if it came from another tab than `here`. */
export function fromOtherTab(here: Source): Shared | undefined {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Shared | null;
    if (!s || s.from === here || typeof s.value !== 'string') return undefined;
    decode(s.value); // must be a number
    return s;
  } catch {
    return undefined;
  }
}

/** A shared value written so the calculator reads it back exactly: −0.5, or (3 − 4i). */
export function sourceText(encoded: string): string {
  const num = (d: { toString(): string }) => d.toString().replace(/e\+/g, 'e');
  const { re, im } = parts(decode(encoded));
  if (im.isZero()) return num(re).replace(/^-/, '−');
  const imag = `${num(im.abs())}i`;
  if (re.isZero()) return `${im.isNeg() ? '−' : ''}${imag}`;
  return `(${num(re).replace(/^-/, '−')} ${im.isNeg() ? '−' : '+'} ${imag})`;
}

/** Forget a shared result once it has been used (or dismissed). */
export function consume(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export const TAB_NAME: Record<Source, string> = { simple: 'Simple', scientific: 'Scientific' };

/** A short message at the bottom of the screen. */
export function toast(message: string): void {
  window.dispatchEvent(new CustomEvent('calc-toast', { detail: message }));
}

/** Copy a result: with a plain minus sign, so it pastes well elsewhere. */
export async function copyResult(text: string): Promise<void> {
  const plain = text.replace(/−/g, '-').replace(/\s/g, '');
  try {
    await navigator.clipboard.writeText(plain);
    toast(`Copied ${plain}`);
  } catch {
    // Older browsers, or no permission: the classic way via a hidden text field
    if (copyTheOldWay(plain)) toast(`Copied ${plain}`);
    else toast('Copying is not allowed here');
  }
}

function copyTheOldWay(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  field.remove();
  return ok;
}
