import type { AngleMode } from '../core/functions';
import type { Base } from '../core/integer';
import type { FloatKey, FloatInput } from './floatview';
import type { ProgKey } from './programmer';
import type { SimpleKey } from './simple';

export type KeyKind = 'num' | 'fn' | 'op' | 'eq' | 'sci';

export interface KeyDef<K extends string = string> {
  /** Text on the key. */
  label: string;
  /** What pressing it does. */
  key: K;
  kind: KeyKind;
  /** Screen-reader name when the label is a symbol. */
  aria?: string;
  /** Number of columns the key spans (default 1). */
  span?: number;
  /** Shown as switched on (the 2nd key). */
  active?: boolean;
  /** Small second label above the main one (what the key does with 2nd). */
  alt?: string;
  /** Greyed out and not pressable (e.g. digit 9 in binary). */
  disabled?: boolean;
}

// ── simple mode ──────────────────────────────────────────────────────────────

const num = (d: SimpleKey): KeyDef<SimpleKey> => ({ label: d, key: d, kind: 'num' });
const op = (key: SimpleKey, aria: string): KeyDef<SimpleKey> => ({ label: key, key, kind: 'op', aria });

/** Simple mode: 4 × 5, the classic layout. */
export const SIMPLE_KEYPAD: KeyDef<SimpleKey>[] = [
  { label: 'C', key: 'C', kind: 'fn', aria: 'clear' },
  { label: '⌫', key: '⌫', kind: 'fn', aria: 'delete last character' },
  { label: '%', key: '%', kind: 'fn', aria: 'percent' },
  op('÷', 'divide'),
  num('7'), num('8'), num('9'), op('×', 'times'),
  num('4'), num('5'), num('6'), op('−', 'minus'),
  num('1'), num('2'), num('3'), op('+', 'plus'),
  { label: '±', key: '±', kind: 'num', aria: 'change sign' },
  num('0'),
  { label: '.', key: '.', kind: 'num', aria: 'decimal point' },
  { label: '=', key: '=', kind: 'eq', aria: 'equals' },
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

// ── scientific mode ──────────────────────────────────────────────────────────

/**
 * Scientific keys are either text to insert ("ins:sin(") or a command ("cmd:enter").
 */
export type SciCommand = '2nd' | 'angle' | 'left' | 'right' | 'back' | 'clear' | 'enter';
export type SciKey = `ins:${string}` | `cmd:${SciCommand}`;

interface SciSpec {
  label: string;
  insert: string;
  aria?: string;
}

/** A key with a normal and a 2nd function, or a command key. */
type Slot =
  | { normal: SciSpec; second: SciSpec; kind: KeyKind }
  | { command: SciCommand; label: string; aria: string; kind: KeyKind };

const dual = (normal: SciSpec, second: SciSpec = normal, kind: KeyKind = 'sci'): Slot => ({ normal, second, kind });
const cmd = (command: SciCommand, label: string, aria: string, kind: KeyKind = 'fn'): Slot => ({ command, label, aria, kind });
const f = (name: string, aria?: string): SciSpec => ({ label: name, insert: `${name}(`, aria });
const t = (label: string, insert = label, aria?: string): SciSpec => ({ label, insert, aria });
const n = (d: string): Slot => dual(t(d), t(d), 'num');

/** 8 rows of 5: commands, three rows of functions, then the number block. */
const SCI_LAYOUT: Slot[] = [
  cmd('2nd', '2nd', 'second function'), cmd('angle', 'DEG', 'angle mode'),
  cmd('left', '◀', 'cursor left'), cmd('right', '▶', 'cursor right'),
  cmd('clear', 'C', 'clear line'),

  dual(f('sin'), f('asin')), dual(f('cos'), f('acos')), dual(f('tan'), f('atan')),
  dual(f('ln'), t('eˣ', 'e^', 'e to the power')), dual(f('log'), t('10ˣ', '10^', '10 to the power')),

  dual(t('x²', '²', 'square'), t('x³', '³', 'cube')),
  dual(t('xʸ', '^', 'power'), t('ʸ√x', 'root(', 'nth root')),
  dual(t('√', '√', 'square root'), t('∛', 'cbrt(', 'cube root')),
  dual(t('x!', '!', 'factorial'), f('nCr', 'combinations')),
  dual(t('π', 'π', 'pi'), t('φ', 'φ', 'phi')),

  dual(t('('), f('abs', 'absolute value')),
  dual(t(')'), t('mod', ' mod ', 'modulo')),
  dual(t(',', ',', 'comma, separator'), t(':=', ':=', 'assign formula')),
  dual(t('x'), t('n')),
  dual(t('e'), f('if', 'if')),

  n('7'), n('8'), n('9'),
  dual(t('÷', '÷', 'divide'), t('<', '<', 'less than'), 'op'),
  cmd('back', '⌫', 'delete character'),

  n('4'), n('5'), n('6'),
  dual(t('×', '×', 'times'), t('>', '>', 'greater than'), 'op'),
  dual(t('ans', 'ans', 'previous result'), t('#', '#', 'reference to a line'), 'fn'),

  n('1'), n('2'), n('3'),
  dual(t('−', '−', 'minus'), t('≤', '<=', 'less than or equal to'), 'op'),
  dual(t('=', '=', 'define'), t('==', '==', 'is equal to'), 'fn'),

  n('0'), dual(t('.', '.', 'decimal point'), t('i', 'i', 'imaginary unit i'), 'num'),
  dual(t('×10ˣ', '×10^', 'times ten to the power'), t('×10ˣ', '×10^', 'times ten to the power'), 'num'),
  dual(t('+', '+', 'plus'), t('≥', '>=', 'greater than or equal to'), 'op'),
  cmd('enter', '⏎', 'calculate', 'eq'),
];

const ANGLE_LABEL: Record<AngleMode, string> = { deg: 'DEG', rad: 'RAD', grad: 'GRAD' };

/** All scientific keys for the current 2nd state and angle mode. */
export function scientificKeys(second: boolean, angle: AngleMode): KeyDef<SciKey>[] {
  return SCI_LAYOUT.map((slot): KeyDef<SciKey> => {
    if ('command' in slot) {
      const label = slot.command === 'angle' ? ANGLE_LABEL[angle] : slot.label;
      return {
        label,
        key: `cmd:${slot.command}`,
        kind: slot.kind,
        aria: slot.command === 'angle' ? `${slot.aria} ${label}` : slot.aria,
        active: slot.command === '2nd' && second,
      };
    }
    const spec = second ? slot.second : slot.normal;
    return {
      label: spec.label,
      key: `ins:${spec.insert}`,
      kind: slot.kind,
      aria: spec.aria ?? spec.label,
      alt: !second && slot.second.label !== slot.normal.label ? slot.second.label : undefined,
    };
  });
}

export const NEXT_ANGLE: Record<AngleMode, AngleMode> = { deg: 'rad', rad: 'grad', grad: 'deg' };

// ── programmer mode ──────────────────────────────────────────────────────────

const HEX = '0123456789ABCDEF';

/** Programmer keys, 5 × 8; digits that don't exist in the base are greyed out. */
export function programmerKeys(base: Base): KeyDef<ProgKey>[] {
  const d = (digit: string, span?: number): KeyDef<ProgKey> => ({
    label: digit, key: digit as ProgKey, kind: 'num', span, disabled: HEX.indexOf(digit) >= base,
  });
  const logic = (key: ProgKey, aria: string): KeyDef<ProgKey> => ({ label: key, key, kind: 'sci', aria });
  const op = (key: ProgKey, aria: string): KeyDef<ProgKey> => ({ label: key, key, kind: 'op', aria });
  return [
    logic('AND', 'and'), logic('OR', 'or'), logic('XOR', 'exclusive or'), logic('NOT', 'not'),
    { label: 'AC', key: 'AC', kind: 'fn', aria: 'all clear' },

    logic('NAND', 'not and'), logic('NOR', 'not or'), logic('ROL', 'rotate left'), logic('ROR', 'rotate right'),
    { label: '⌫', key: '⌫', kind: 'fn', aria: 'delete last digit' },

    d('A'), logic('<<', 'shift left'), logic('>>', 'shift right'), logic('>>>', 'logical shift right'),
    logic('BSWAP', 'swap bytes'),

    d('B'), { label: '(', key: '(', kind: 'fn' }, { label: ')', key: ')', kind: 'fn' },
    { label: 'mod', key: 'mod', kind: 'op', aria: 'remainder' }, op('÷', 'divide'),

    d('C'), d('7'), d('8'), d('9'), op('×', 'times'),
    d('D'), d('4'), d('5'), d('6'), op('−', 'minus'),
    d('E'), d('1'), d('2'), d('3'), op('+', 'plus'),
    d('F'), { label: '±', key: 'NEG', kind: 'num', aria: 'change sign' }, d('0', 2),
    { label: '=', key: '=', kind: 'eq', aria: 'equals' },
  ];
}

/** IEEE-754 inspector keys, 5 × 6. */
export function floatKeys(input: FloatInput): KeyDef<FloatKey>[] {
  const hex = input === 'hex';
  const d = (digit: FloatKey, span?: number): KeyDef<FloatKey> => ({
    label: digit, key: digit, kind: 'num', span, disabled: !hex && /[A-F]/.test(digit),
  });
  const special = (label: string, key: FloatKey, aria: string): KeyDef<FloatKey> => ({ label, key, kind: 'sci', aria });
  return [
    d('D'), d('E'), d('F'),
    { label: 'AC', key: 'AC', kind: 'fn', aria: 'clear' },
    { label: '⌫', key: '⌫', kind: 'fn', aria: 'delete last character' },

    d('A'), d('B'), d('C'),
    { label: '±', key: '±', kind: 'num', aria: 'change sign' },
    { label: '×10ˣ', key: 'exp', kind: 'num', aria: 'times ten to the power', disabled: hex },

    d('7'), d('8'), d('9'), special('π', 'pi', 'pi'), special('∞', 'inf', 'infinity'),
    d('4'), d('5'), d('6'), special('ulp ▲', 'up', 'next float'), special('NaN', 'nan', 'not a number'),
    d('1'), d('2'), d('3'), special('ulp ▼', 'down', 'previous float'), special('max', 'max', 'largest number'),
    d('0', 3),
    { label: '.', key: '.', kind: 'num', aria: 'decimal point', disabled: hex },
    special('min', 'min', 'smallest number above zero'),
  ];
}
