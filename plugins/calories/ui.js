"use strict";
// Calories: small building blocks shared by the three sections.
(function () {
  window.CalApp = { day: Cal.today(), section: "dashboard", locale: "en" };
  const U = {};

  /** h("div", {class: "row", onclick: fn, text: "x"}, child, "text", ...) */
  U.h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== undefined && kid !== null && kid !== false) el.append(kid);
    return el;
  };
  const h = U.h;

  U.svg = (tag, attrs, ...kids) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid) el.append(kid);
    return el;
  };

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  U.dayLabel = (day) => {
    const d = Cal.parseDay(day);
    const rel = day === Cal.today() ? "Today, " : day === Cal.shift(Cal.today(), -1) ? "Yesterday, " : "";
    return `${rel}${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };
  U.shortDate = (day) => {
    const d = Cal.parseDay(day);
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };

  /** Colors by band, as CSS classes of base.css. */
  U.tone = { under: "", small: "", medium: "warn", large: "bad", within: "", goal: "warn", maintenance: "bad", on: "ok", between: "warn", off: "bad" };
  // what a color says, the same everywhere: the accent for plain progress, done-green
  // for a target reached, warn for a recoverable overshoot, danger for a blown one;
  // info-blue is water's own color
  U.color = (cls) => (cls === "bad" ? "var(--hy-danger)" : cls === "warn" ? "var(--hy-warn)" : cls === "ok" ? "var(--hy-done, #2a9d5c)" : "var(--hy-accent)");
  U.WATER = "var(--hy-info, #38bdf8)";

  /** The app's outline icons (from /_sdk/icons.js). */
  U.icon = (name, size) => window.hyIcon(name, size);
  /** ‹ for -1, › for 1, ⌄ for 0. */
  U.chevron = (dir) => U.icon(dir < 0 ? "chevronLeft" : dir > 0 ? "chevronRight" : "chevronDown");
  /** A square ghost button carrying one icon; `title` is its name for the pointer and screen readers. */
  U.iconButton = (name, title, onclick, cls) => h("button", { class: "btn btn-ghost btn-icon btn-sm" + (cls ? " " + cls : ""), title, "aria-label": title, onclick }, U.icon(name));
  /** A label over a figure. */
  U.stat = (label, value, cls) => h("div", { class: "stat" }, h("span", { class: "stat-label", text: label }), h("span", { class: "stat-value" + (cls ? " " + cls : ""), text: value }));
  /** A thin progress bar: progress 0..1, a color, an optional track color. */
  U.bar = (progress, color, track) =>
    h(
      "div",
      { class: "pbar", style: track ? `background:${track}` : "" },
      h("div", { class: "pfill", style: `width:${Math.round(Math.min(Math.max(progress, 0), 1) * 100)}%;background:${color}` }),
    );

  let toastTimer = 0;
  /** A message at the bottom with an optional action (Undo). */
  U.toast = (text, actionLabel, action) => {
    const box = document.getElementById("toast");
    box.replaceChildren(h("span", { text }));
    if (actionLabel) box.append(h("button", { class: "btn btn-sm", text: actionLabel, onclick: () => { box.hidden = true; action(); } }));
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (box.hidden = true), actionLabel ? 7000 : 4000);
  };
  U.error = (e) => {
    const box = document.getElementById("error");
    box.textContent = e ? e.message || String(e) : "";
  };
  /** Wraps an async handler so a refused write shows instead of vanishing. */
  U.safe = (fn) => async (...a) => {
    try {
      U.error(null);
      await fn(...a);
    } catch (e) {
      U.error(e);
    }
  };

  /** A number input that takes "," as a decimal mark. */
  U.numInput = (value, attrs) => h("input", { class: "input", type: "text", inputmode: "decimal", value: value === undefined || value === null ? "" : String(value), ...attrs });

  U.select = (options, value, onchange, cls) => {
    const s = h("select", { class: "input " + (cls || ""), onchange: (e) => onchange(e.target.value) }, options.map(([v, label]) => h("option", { value: v, text: label })));
    s.value = value;
    return s;
  };

  /** Food search: a field and a list of matches; `onPick(food)` when one is clicked.
   *  opts.chips: with nothing typed, the foods eaten most as chips; opts.lazy: with
   *  nothing typed, no list at all. */
  U.foodSearch = (onPick, opts) => {
    const list = h("div", { class: "results" });
    const usage = () => ((opts && typeof opts.usage === "function" && opts.usage()) || {});
    const input = h("input", { class: "input grow", type: "search", placeholder: (opts && opts.placeholder) || "Search foods", oninput: render });
    function rank(q) {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const out = [];
      for (const f of CalStore.foods) {
        const name = f.name.toLowerCase();
        if (!words.every((w) => name.includes(w))) continue;
        const starts = name.startsWith(words[0] || "") ? 0 : 1;
        out.push([starts, -(usage()[f.key] || 0), name.length, f]);
      }
      return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map((x) => x[3]);
    }
    function render() {
      const q = input.value.trim();
      if (!q && opts && opts.chips) {
        // nothing typed: the foods eaten most as small chips, not a list
        list.className = "chips";
        const top = CalStore.foods.filter((f) => usage()[f.key]).sort((a, b) => usage()[b.key] - usage()[a.key]).slice(0, 8);
        return list.replaceChildren(...top.map((f) => h("button", { class: "chip", type: "button", text: f.name, onclick: () => onPick(f) })));
      }
      list.className = "results";
      if (!q && opts && opts.lazy) return list.replaceChildren();
      const found = q ? rank(q).slice(0, 30) : CalStore.foods.filter((f) => usage()[f.key]).sort((a, b) => usage()[b.key] - usage()[a.key]).slice(0, 12);
      const rowsOut = found.map((f) =>
        h(
          "button",
          { class: "item", type: "button", onclick: () => onPick(f) },
          h("div", { class: "row" }, h("span", { class: "grow name", text: f.name }), h("span", { class: "muted small", text: `${Math.round(f.kcal)} kcal / 100 g` })),
        ),
      );
      if (!found.length) rowsOut.push(h("div", { class: "muted small empty", text: q ? "Nothing found. Add it on the Presets > Foods tab." : "Type a name. Foods you eat often will show here." }));
      list.replaceChildren(...rowsOut);
    }
    render();
    return { input, list, render };
  };

  U.fmt = (n) => (Number.isInteger(n) ? String(n) : String(Cal.r1(n)));
  U.kcal = (n) => `${Math.round(n)} kcal`;

  window.CalUI = U;
})();
