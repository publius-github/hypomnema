/**
 * How much of the screen's bottom the on-screen keyboard covers, in CSS px.
 *
 * The phone's activity runs edge to edge (MainActivity enableEdgeToEdge),
 * and from Android 15 on an edge-to-edge window is not resized for the
 * keyboard: `adjustResize` is ignored, the page keeps its full height and
 * the keyboard lies over its bottom. Only the visual viewport shrinks. A
 * sheet pinned to the bottom (a value typed in it) would sit under the
 * keyboard, so the inset is written to `--keyboard` on the document root
 * for the app's sheets, and plugin pages get it through PluginPanel.
 * Where the window does resize, the two heights stay equal and it is 0.
 */
export function keyboardInset(): number {
  const vv = window.visualViewport;
  if (!vv) return 0;
  const covered = window.innerHeight - vv.height - vv.offsetTop;
  // a pinch zoom or a browser bar changes it by a little; a keyboard is tall
  return covered > 80 ? Math.round(covered) : 0;
}

/** Calls `fn` with the inset whenever it changes; returns the unsubscribe. */
export function onKeyboard(fn: (inset: number) => void): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  let last = -1;
  const check = () => {
    const inset = keyboardInset();
    if (inset === last) return;
    last = inset;
    fn(inset);
  };
  vv.addEventListener("resize", check);
  vv.addEventListener("scroll", check);
  check();
  return () => {
    vv.removeEventListener("resize", check);
    vv.removeEventListener("scroll", check);
  };
}

/** Keeps `--keyboard` on the document root at the current inset (the phone's app shell). */
export function trackKeyboard(): () => void {
  return onKeyboard((inset) => document.documentElement.style.setProperty("--keyboard", `${inset}px`));
}
