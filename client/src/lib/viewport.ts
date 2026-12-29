/** Keep `--app-h` equal to the height that is really visible. iOS doesn't shrink
 *  the page when its keyboard opens, so `100dvh` would leave the text field and
 *  the timer behind it. Also flags short screens (landscape phone, or keyboard
 *  open) for the `short:` variant. Called once from main.tsx. */
export function trackViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const update = () => {
    // Ignore pinch zoom: the visible area shrinks but nothing covers the page.
    const h = vv && vv.scale < 1.05 ? vv.height : window.innerHeight;
    root.style.setProperty("--app-h", `${Math.round(h)}px`);
    root.toggleAttribute("data-short", h <= 480);
    // iOS also scrolls the page up to reveal the field: the layout already fits.
    if (vv && vv.offsetTop > 0 && vv.scale < 1.05 && document.querySelector("[data-app-frame]")) window.scrollTo(0, 0);
  };
  update();
  (vv ?? window).addEventListener("resize", update);
  vv?.addEventListener("scroll", update);
}
