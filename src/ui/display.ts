/** How results look on screen: the format options from the settings. */
import { type FormatOptions, formatValue } from '../core/format';
import type { AngleMode } from '../core/functions';
import type { Value } from '../core/value';
import { getSettings } from './settings';

/** Format options for the screen; `angle` is the mode used for polar angles. */
export function displayOptions(angle?: AngleMode): FormatOptions {
  const s = getSettings();
  return {
    digits: s.digits,
    notation: s.notation,
    group: s.group,
    comma: s.comma,
    polar: s.polar ? (angle ?? s.angle) : undefined,
  };
}

/** A value as shown on screen, with − for minus so it matches the keys. */
export const show = (v: Value, angle?: AngleMode): string => formatValue(v, displayOptions(angle)).replace(/^-/, '−');

/** A plain number (axis labels, traces) with the decimal comma when chosen; `all` for every point in the text. */
export const decimalMark = (text: string, all = false): string =>
  getSettings().comma ? text.replace(all ? /\./g : '.', ',') : text;
