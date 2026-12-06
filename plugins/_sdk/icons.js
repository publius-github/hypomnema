// Hypomnema plugin icons: the app's own outline set (24px grid, round
// strokes), so a plugin draws ✕, ⋯ and arrows the way the app does and not
// in whatever font has the glyph. A page loads it with
//   <script src="/_sdk/icons.js"></script>
// and calls hyIcon("close") for an <svg> sized 1em in the text's color.
// Names: close, more, plus, check, alert, pencil, trash, copy, search,
// chevronLeft, chevronRight, chevronDown.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const SHAPES = {
    close: [["path", { d: "M18 6 6 18" }], ["path", { d: "m6 6 12 12" }]],
    more: [["circle", { cx: 5, cy: 12, r: 1.4, fill: "currentColor" }], ["circle", { cx: 12, cy: 12, r: 1.4, fill: "currentColor" }], ["circle", { cx: 19, cy: 12, r: 1.4, fill: "currentColor" }]],
    plus: [["path", { d: "M12 5v14" }], ["path", { d: "M5 12h14" }]],
    check: [["path", { d: "M20 6 9 17l-5-5" }]],
    alert: [["path", { d: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" }], ["path", { d: "M12 9v4" }], ["path", { d: "M12 17h.01" }]],
    pencil: [["path", { d: "M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" }]],
    trash: [["path", { d: "M3 6h18" }], ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }], ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" }]],
    copy: [["rect", { width: 13, height: 13, x: 8, y: 8, rx: 2 }], ["path", { d: "M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" }]],
    search: [["circle", { cx: 11, cy: 11, r: 7 }], ["path", { d: "m21 21-4.3-4.3" }]],
    chevronLeft: [["path", { d: "m15 18-6-6 6-6" }]],
    chevronRight: [["path", { d: "m9 18 6-6-6-6" }]],
    chevronDown: [["path", { d: "m6 9 6 6 6-6" }]],
  };

  /** An icon as an <svg>: `size` is any CSS length (1em follows the text). */
  window.hyIcon = (name, size = "1em", strokeWidth = 2) => {
    const svg = document.createElementNS(NS, "svg");
    const attrs = { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": strokeWidth, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "icon" };
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    for (const [tag, a] of SHAPES[name] || []) {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(a)) el.setAttribute(k, v);
      svg.append(el);
    }
    return svg;
  };
})();
