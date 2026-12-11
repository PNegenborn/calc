import type { SimpleKey } from './simple';

export type KeyKind = 'num' | 'fn' | 'op' | 'eq';

export interface KeyDef {
  /** Text on the key. */
  label: string;
  /** What pressing it does. */
  key: SimpleKey;
  kind: KeyKind;
  /** Screen-reader name when the label is a symbol. */
  aria?: string;
  /** Number of columns the key spans (default 1). */
  span?: number;
}

const num = (d: SimpleKey): KeyDef => ({ label: d, key: d, kind: 'num' });
const op = (key: SimpleKey, aria: string): KeyDef => ({ label: key, key, kind: 'op', aria });

/** Simple mode: 4 × 5, the classic layout. */
export const SIMPLE_KEYPAD: KeyDef[] = [
  { label: 'C', key: 'C', kind: 'fn', aria: 'wissen' },
  { label: '⌫', key: '⌫', kind: 'fn', aria: 'laatste teken wissen' },
  { label: '%', key: '%', kind: 'fn', aria: 'procent' },
  op('÷', 'delen'),
  num('7'), num('8'), num('9'), op('×', 'keer'),
  num('4'), num('5'), num('6'), op('−', 'min'),
  num('1'), num('2'), num('3'), op('+', 'plus'),
  { label: '±', key: '±', kind: 'num', aria: 'teken omdraaien' },
  num('0'),
  { label: '.', key: '.', kind: 'num', aria: 'komma' },
  { label: '=', key: '=', kind: 'eq', aria: 'is' },
];

/** Physical keyboard → key. */
export const KEYBOARD: Record<string, SimpleKey> = {
  '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
  '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
  '.': '.', ',': '.',
  '+': '+', '-': '−', '*': '×', 'x': '×', '/': '÷', ':': '÷',
  '%': '%', '(': '(', ')': ')',
  'Enter': '=', '=': '=',
  'Backspace': '⌫', 'Escape': 'C', 'Delete': 'C',
};
