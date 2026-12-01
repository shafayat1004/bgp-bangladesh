/**
 * The tab strip scrolls sideways when the six tabs don't fit (phones). Mark
 * the sides that hide more tabs, so the CSS fades only those sides and a
 * reader can tell more views exist, and keep the selected tab fully in view.
 */

/** Keep the `more-left` / `more-right` classes on `nav` up to date. */
export function watchTabStrip(nav) {
  const mark = () => {
    const max = nav.scrollWidth - nav.clientWidth;
    nav.classList.toggle('more-left', nav.scrollLeft > 1);
    nav.classList.toggle('more-right', nav.scrollLeft < max - 1);
  };
  nav.addEventListener('scroll', mark, { passive: true });
  new ResizeObserver(mark).observe(nav);
  mark();
}

/**
 * Scroll the strip (only the strip, never the page) so `tab` is fully
 * visible, clear of the faded edge and of anything covering the strip's ends
 * (`--strip-edge`, the menu and search buttons on phones).
 */
export function revealTab(nav, tab) {
  const edge = parseFloat(getComputedStyle(nav).getPropertyValue('--strip-edge')) || 0;
  const clear = edge + 32;
  const n = nav.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  if (t.left < n.left + clear) nav.scrollLeft -= n.left + clear - t.left;
  else if (t.right > n.right - clear) nav.scrollLeft += t.right - (n.right - clear);
}
