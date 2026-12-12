/** Colour themes. "system" follows the dark or light setting of the device. */
export type ThemeName = 'system' | 'dark' | 'light' | 'ocean' | 'forest' | 'sunset' | 'paper' | 'contrast';

export interface ThemeInfo {
  name: ThemeName;
  label: string;
  /** Background, a key and the accent: for the little preview in the settings. */
  swatch: [string, string, string];
}

export const THEMES: ThemeInfo[] = [
  { name: 'system', label: 'System', swatch: ['#0e1014', '#eef0f4', '#3d7bfd'] },
  { name: 'dark', label: 'Dark', swatch: ['#0e1014', '#22262e', '#3d7bfd'] },
  { name: 'light', label: 'Light', swatch: ['#eef0f4', '#ffffff', '#3d7bfd'] },
  { name: 'ocean', label: 'Ocean', swatch: ['#0a1420', '#13243a', '#1fa3d9'] },
  { name: 'forest', label: 'Forest', swatch: ['#0d1410', '#18241c', '#2fae62'] },
  { name: 'sunset', label: 'Sunset', swatch: ['#160f17', '#271a28', '#f0703c'] },
  { name: 'paper', label: 'Paper', swatch: ['#f3ecdf', '#fffaf1', '#b5651d'] },
  { name: 'contrast', label: 'High contrast', swatch: ['#000000', '#141414', '#ffd400'] },
];

/** The status bar colour of a phone, per theme (the background). */
const BAR: Record<Exclude<ThemeName, 'system'>, string> = {
  dark: '#0e1014', light: '#eef0f4', ocean: '#0a1420', forest: '#0d1410',
  sunset: '#160f17', paper: '#f3ecdf', contrast: '#000000',
};

const prefersLight = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;

let chosen: ThemeName = 'dark';
let watching = false;

/** Apply a theme to the page and the phone's status bar. */
export function applyTheme(theme: ThemeName): void {
  chosen = theme;
  const actual = theme === 'system' ? (prefersLight() ? 'light' : 'dark') : theme;
  document.documentElement.dataset.theme = actual;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[actual]);
  // Follow the device when it switches between dark and light (for "system")
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (chosen === 'system') applyTheme('system');
    });
  }
  // The plot draws on a canvas: tell it to repaint in the new colours
  window.dispatchEvent(new Event('calc-theme'));
}
