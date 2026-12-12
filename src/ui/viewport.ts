/**
 * Keep the app inside the part of the screen you can see.
 *
 * When a phone keyboard opens, some browsers shrink the page and others leave it
 * at full height and slide it up under the keyboard, pushing the top out of view.
 * The visual viewport always tells the visible part: size the app to it and keep
 * it there, so the layout fits above the keyboard either way.
 */
export function trackViewport(): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  const update = () => {
    root.style.setProperty('--app-h', `${vv.height}px`);
    root.style.setProperty('--app-top', `${vv.offsetTop}px`);
    // The page itself never needs to scroll; undo any scroll the browser did to show a field
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  };
  update();
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  return () => {
    vv.removeEventListener('resize', update);
    vv.removeEventListener('scroll', update);
  };
}

/** The height of the visible part of the screen. */
export function visibleHeight(): number {
  return window.visualViewport?.height ?? window.innerHeight;
}
