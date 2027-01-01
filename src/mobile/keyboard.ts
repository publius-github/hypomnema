/**
 * Where the on-screen keyboard leaves room, in CSS px.
 *
 * The phone's activity runs edge to edge (MainActivity enableEdgeToEdge),
 * and from Android 15 on an edge-to-edge window is not resized for the
 * keyboard: `adjustResize` is ignored, the page keeps its full height and
 * the keyboard lies over its bottom. Only the visual viewport shrinks, and
 * the WebView then slides it down the page to the focused field, which
 * carries the page's top under the status bar. So the visible part is
 * written to the document root:
 * - `--keyboard`: how much of the page's bottom is out of sight;
 * - `--viewport-top`: how much of its top is.
 * `.safe-area` (styles.css) keeps every full-height screen between the two,
 * the sheets stand on the first, and plugin pages get it through
 * PluginPanel. Where the window does resize, both are 0.
 */
interface Visible {
  top: number;
  bottom: number;
  /** the keyboard's own height, wherever the page has slid to */
  keyboard: number;
}

const NONE: Visible = { top: 0, bottom: 0, keyboard: 0 };

function measure(): Visible {
  const vv = window.visualViewport;
  if (!vv) return NONE;
  const keyboard = Math.round(window.innerHeight - vv.height * vv.scale);
  // a browser bar changes it by a little; a keyboard is tall
  if (keyboard <= 80) return NONE;
  return {
    top: Math.max(0, Math.round(vv.offsetTop)),
    bottom: Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)),
    keyboard,
  };
}

/**
 * Calls `fn` with the covered bottom whenever the visible part changes;
 * returns the unsubscribe. The document root is up to date by then, so `fn`
 * measures the page as already laid out around the keyboard.
 */
export function onKeyboard(fn: (inset: number, keyboard: number) => void): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  let last: Visible | null = null;
  const check = () => {
    const now = measure();
    if (last && now.top === last.top && now.bottom === last.bottom && now.keyboard === last.keyboard) return;
    last = now;
    const root = document.documentElement.style;
    root.setProperty("--keyboard", `${now.bottom}px`);
    root.setProperty("--viewport-top", `${now.top}px`);
    fn(now.bottom, now.keyboard);
  };
  vv.addEventListener("resize", check);
  vv.addEventListener("scroll", check);
  check();
  return () => {
    vv.removeEventListener("resize", check);
    vv.removeEventListener("scroll", check);
  };
}

/** The caret's top and bottom inside a textarea's content, off a hidden copy of its text. */
function caretSpan(area: HTMLTextAreaElement): { top: number; bottom: number } {
  const style = getComputedStyle(area);
  const copy = document.createElement("div");
  for (const name of [
    "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing",
    "tab-size", "padding-top", "padding-right", "padding-bottom", "padding-left",
  ]) {
    copy.style.setProperty(name, style.getPropertyValue(name));
  }
  copy.style.cssText +=
    ";position:fixed;top:0;left:0;visibility:hidden;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:break-word";
  copy.style.width = `${area.clientWidth}px`;
  copy.textContent = area.value.slice(0, area.selectionEnd);
  const caret = document.createElement("span");
  caret.textContent = "\u200b";
  copy.append(caret);
  document.body.append(copy);
  const span = { top: caret.offsetTop, bottom: caret.offsetTop + caret.offsetHeight };
  copy.remove();
  return span;
}

/**
 * Brings the field being typed in back into sight after its screen shrank:
 * a field low in a scrolled form, or the caret's line in a textarea that
 * fills the screen (the journal, a note), which does not follow on its own.
 */
function revealFocused() {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
  field.scrollIntoView({ block: "nearest" });
  if (!(field instanceof HTMLTextAreaElement)) return;
  const caret = caretSpan(field);
  const gap = 8;
  if (caret.bottom + gap > field.scrollTop + field.clientHeight) {
    field.scrollTop = caret.bottom + gap - field.clientHeight;
  }
}

/** Fits the phone's screens to the part of the page the keyboard leaves visible (the app's shells). */
export function trackKeyboard(): () => void {
  let height = 0;
  return onKeyboard((_inset, keyboard) => {
    // only as the keyboard grows: a slide of the page is the user's own scroll
    if (keyboard > height) revealFocused();
    height = keyboard;
  });
}
