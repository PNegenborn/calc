/** Dark (the default) or light colours, kept between visits. */
export type Theme = 'dark' | 'light';

const KEY = 'calc.theme';
const BAR: Record<Theme, string> = { dark: '#0e1014', light: '#eef0f4' };

export function currentTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

/** Apply a theme to the page (and the phone's status bar), and keep it. */
export function applyTheme(theme: Theme, keep = true): void {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
  if (keep) {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // not kept, still applied
    }
  }
  // The plot draws on a canvas: tell it to repaint in the new colours
  window.dispatchEvent(new Event('calc-theme'));
}
