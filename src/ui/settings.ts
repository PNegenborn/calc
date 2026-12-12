/**
 * The user's settings, kept between visits. Read them with getSettings();
 * change them with setSettings(), which saves, applies the theme and tells the
 * app (event "calc-settings") so the screens can show numbers the new way.
 */
import type { Notation } from '../core/format';
import type { AngleMode } from '../core/functions';
import { type ThemeName, THEMES, applyTheme } from './theme';

export interface Settings {
  theme: ThemeName;
  /** Significant digits shown, 6 to 15. */
  digits: number;
  notation: Notation;
  /** 1 234 567 */
  group: boolean;
  /** 3,14 */
  comma: boolean;
  /** Complex numbers as length∠angle */
  polar: boolean;
  /** A short tick when a key is pressed (phones that support it). */
  vibrate: boolean;
  /** Angle mode of a new Scientific notebook. */
  angle: AngleMode;
}

export const DEFAULTS: Settings = {
  theme: 'dark', digits: 15, notation: 'normal', group: false, comma: false, polar: false, vibrate: true, angle: 'deg',
};

const KEY = 'calc.settings';
/** Before there were settings, only the theme was kept, under this key. */
const OLD_THEME_KEY = 'calc.theme';

/** Settings from storage; anything missing or invalid gets its default. */
export function loadSettings(): Settings {
  let stored: Partial<Settings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    const old = localStorage.getItem(OLD_THEME_KEY);
    if (!stored.theme && old === 'light') stored.theme = 'light';
  } catch {
    stored = {};
  }
  return clean({ ...DEFAULTS, ...stored });
}

function clean(s: Settings): Settings {
  const pick = <T>(value: T, allowed: readonly T[], fallback: T) => (allowed.includes(value) ? value : fallback);
  return {
    theme: pick(s.theme, THEMES.map((t) => t.name), DEFAULTS.theme),
    digits: Number.isInteger(s.digits) ? Math.min(15, Math.max(6, s.digits)) : DEFAULTS.digits,
    notation: pick(s.notation, ['normal', 'scientific', 'engineering'] as const, DEFAULTS.notation),
    group: s.group === true,
    comma: s.comma === true,
    polar: s.polar === true,
    vibrate: s.vibrate !== false,
    angle: pick(s.angle, ['deg', 'rad', 'grad'] as const, DEFAULTS.angle),
  };
}

let current: Settings = loadSettings();

export const getSettings = (): Settings => current;

/** The settings that change how numbers look (the screens redraw when these change). */
const DISPLAY: (keyof Settings)[] = ['digits', 'notation', 'group', 'comma', 'polar'];

export function setSettings(patch: Partial<Settings>): void {
  const before = current;
  current = clean({ ...current, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
    localStorage.removeItem(OLD_THEME_KEY);
  } catch {
    // not kept, still used
  }
  if (current.theme !== before.theme) applyTheme(current.theme);
  const display = DISPLAY.some((k) => current[k] !== before[k]);
  window.dispatchEvent(new CustomEvent('calc-settings', { detail: { display } }));
}

/** Read the settings again (after importing a backup) and apply the theme. */
export function reloadSettings(): void {
  current = loadSettings();
  applyTheme(current.theme);
}
