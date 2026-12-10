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

  /** A ⋯ button with a few actions, so a row carries one main action: items are [label, fn, class?]. */
  U.menu = (items) => {
    const pop = h("div", { class: "menu-pop" }, items.filter(Boolean).map(([label, fn, cls]) =>
      h("button", { class: "menu-item" + (cls ? " " + cls : ""), text: label, onclick: (e) => { e.target.closest("details").removeAttribute("open"); fn(); } })));
    return h("details", { class: "menu" }, h("summary", { class: "btn btn-ghost btn-icon btn-sm", title: "More", "aria-label": "More" }, U.icon("more")), pop);
  };
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.removeAttribute("open");
  });

  U.select = (options, value, onchange, cls) => {
    const s = h("select", { class: "input " + (cls || ""), onchange: (e) => onchange(e.target.value) }, options.map(([v, label]) => h("option", { value: v, text: label })));
    s.value = value;
    return s;
  };

  // ---- presets: what they hold and what logging one does ------------------------------
  /** "recipe" (a dish: you log the grams you ate) or "set" (logged as is). */
  U.kindOf = (p) => (p.cooked ? "recipe" : "set");
  /** The food of a preset's item: one of the food base, or one the dish carries itself (`inline`, from JSON). */
  U.foodOf = (it) => it.inline || CalStore.foodByKey(it.food);
  /** kcal and macros of a preset's items, for the whole thing. */
  U.totals = (preset) => {
    const t = { kcal: 0, p: 0, f: 0, c: 0 };
    for (const it of preset.items) {
      const food = U.foodOf(it);
      if (!food) continue;
      const k = (Number(it.g) || 0) / 100;
      t.kcal += food.kcal * k; t.p += food.p * k; t.f += food.f * k; t.c += food.c * k;
    }
    return t;
  };
  /** A preset as a food per 100 g of its weight (a dish: the finished whole; a set: the sum of its grams),
   *  for using one dish as an ingredient of another. A copy of the numbers as they are now. */
  U.asFood = (preset) => {
    const t = U.totals(preset);
    const weight = Number(preset.cooked) > 0 ? Number(preset.cooked) : preset.items.reduce((n, it) => n + (Number(it.g) || 0), 0);
    const per = (n) => Cal.r1((n / weight) * 100);
    return { name: preset.name, kcal: per(t.kcal), p: per(t.p), f: per(t.f), c: per(t.c), fiber: 0, sugar: 0, salt: 0 };
  };
  /** The entries of a preset scaled by `factor` (a dish: eaten / whole weight), as one group. */
  U.portion = (preset, factor, meal, at) => {
    const group = CalStore.newId();
    const out = [];
    for (const it of preset.items) {
      const food = U.foodOf(it);
      if (!food) continue;
      out.push({ id: CalStore.newId(), ...(food.key ? { food: food.key } : {}), ...Cal.entryOf(food, it.g * factor, meal, at), group, preset: preset.name });
    }
    return out;
  };
  /** The foods a set holds, as a short line: "Oats, Milk, Banana +2". */
  U.contents = (preset) => {
    const names = preset.items.map((it) => (U.foodOf(it) || {}).name).filter(Boolean);
    return names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");
  };

  /** The user's own tags of a preset, as small words after its name; nothing when it has none. */
  U.tags = (tags) => (tags && tags.length ? h("span", { class: "tags" }, tags.map((t) => h("span", { class: "tag", text: t }))) : null);
  /** Does every word of the query sit in the name or in one of the tags? */
  U.matches = (words, name, tags) => {
    const hay = [name, ...(tags || [])].map((s) => s.toLowerCase());
    return words.every((w) => hay.some((s) => s.includes(w)));
  };
  /** A food of the user's own (added, or a built-in one they changed). */
  U.ownFood = (f) => CalStore.ownFoods.some((o) => o.key === f.key && !o.deleted);

  /** One line under a name: what a press on it will log. */
  U.describe = (x) => {
    if (x.kind === "food") return `${Math.round(x.food.kcal)} kcal / 100 g`;
    const t = U.totals(x.preset);
    if (x.kind === "recipe") {
      const one = Cal.portionGrams(x.preset.cooked, x.preset.portions);
      return `${Math.round((t.kcal / x.preset.cooked) * 100)} kcal / 100 g${one ? ` · 1 portion ≈ ${one} g` : ""} · type the grams you ate`;
    }
    return `${U.contents(x.preset)} · ${Math.round(t.kcal)} kcal · logs at once`;
  };

  /** Search: a field and a list of matches; `onPick(x)` with x = {kind, food|preset, name, key}.
   *  opts.presets: presets too, not only foods; opts.chips: with nothing typed, the most
   *  used as chips; opts.lazy: with nothing typed, no list at all; opts.onCreate(name):
   *  "Nothing found" offers to create a food of that name. opts.phone: the phone kit's
   *  rows (hyKit) and field instead of the desktop's. */
  U.foodSearch = (onPick, opts) => {
    opts = opts || {};
    const list = h("div", { class: "results" });
    const usage = () => ((typeof opts.usage === "function" && opts.usage()) || {});
    const K = window.hyKit;
    const input = opts.phone
      ? K.field({ type: "search", placeholder: opts.placeholder || "Search foods", "aria-label": "Search", oninput: render })
      : h("input", { class: "input grow", type: "search", placeholder: opts.placeholder || "Search foods", oninput: render });
    const asItem = (p) => ({ kind: U.kindOf(p), preset: p, name: p.name, key: p.key, mine: !p.builtIn, tags: p.tags || [] });
    function pool() {
      const out = CalStore.foods.map((f) => ({ kind: "food", food: f, name: f.name, key: f.key, mine: U.ownFood(f) }));
      if (opts.presets) for (const p of CalStore.presets) if (p.items.length && p.key !== opts.skip) out.unshift(asItem(p));
      return out;
    }
    function rank(q) {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const u = usage();
      const out = [];
      for (const x of pool()) {
        const name = x.name.toLowerCase();
        if (!U.matches(words, x.name, x.tags)) continue;
        const starts = name.startsWith(words[0] || "") ? 0 : 1;
        out.push([starts, -(u[x.key] || 0), x.mine ? 0 : 1, name.length, x]);
      }
      return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]).map((r) => r[4]);
    }
    /** Nothing typed: the most used; before anything is used, the user's own presets. */
    function top(n) {
      const u = usage();
      const used = pool().filter((x) => u[x.key]).sort((a, b) => u[b.key] - u[a.key]);
      return (used.length ? used : pool().filter((x) => x.mine && x.kind !== "food")).slice(0, n);
    }
    function render() {
      const q = input.value.trim();
      if (!q && opts.chips) {
        // the last 3 tags used and the last 5 dishes logged; with none of them, nothing is offered
        list.className = "chips";
        const set = CalStore.settings;
        const tags = (set.recentTags || []).slice(0, 3);
        const dishes = (set.recentPresets || []).map((k) => CalStore.presets.find((p) => p.key === k)).filter((p) => p && p.items.length).slice(0, 5).map(asItem);
        return list.replaceChildren(
          ...tags.map((t) => h("button", { class: "chip", type: "button", title: `Everything tagged ${t}`, onclick: () => { input.value = t; render(); input.focus(); } }, `# ${t}`)),
          ...dishes.map((x) => h("button", { class: "chip", type: "button", title: U.describe(x), onclick: () => onPick(x) }, x.name)));
      }
      list.className = "results";
      if (!q && opts.lazy) return list.replaceChildren();
      const found = q ? rank(q).slice(0, 30) : top(12);
      if (opts.phone) {
        list.className = "hk-rows";
        const out = found.map((x) => K.listRow({ title: x.name, sub: opts.describe ? opts.describe(x) : U.describe(x), onClick: () => onPick(x) }));
        if (!found.length) {
          out.push(h("p", { class: "hk-footer", text: q ? "Nothing found." : "Type a name. What you log often will show here." }));
          if (q && opts.onCreate) out.push(K.actionRow({ label: `Create food “${q}”`, onClick: () => opts.onCreate(q) }));
        }
        return list.replaceChildren(...out);
      }
      const rowsOut = found.map((x) =>
        h("button", { class: "item", type: "button", onclick: () => onPick(x) },
          h("div", { class: "row" }, h("span", { class: "name", text: x.name }), U.tags(x.tags)),
          h("div", { class: "muted small name", text: opts.describe ? opts.describe(x) : U.describe(x) })));
      if (!found.length) {
        rowsOut.push(h("div", { class: "row empty" },
          h("span", { class: "muted small grow", text: q ? "Nothing found." : "Type a name. What you log often will show here." }),
          q && opts.onCreate ? h("button", { class: "btn btn-sm", type: "button", onclick: () => opts.onCreate(q) }, U.icon("plus"), `Create food “${q}”`) : null));
      }
      list.replaceChildren(...rowsOut);
    }
    render();
    return { input, list, render };
  };

  /** How much of a food or a dish, on the phone (as Diaita's quantity sheet): its kcal per
   *  100 g, quick amounts as chips, the grams field with what they come to, the action.
   *  `per100` is food-like ({ kcal }); `quick` [[label, grams]]; `extra` nodes under the field
   *  (the meal); `rows(close)` at the foot (Remove). The keyboard stays up while a chip or the
   *  action is tapped, so the sheet does not jump from under the finger. */
  U.gramsSheet = ({ title, per100, grams, quick = [], action = "Set", extra, rows, onSet }) => {
    const K = window.hyKit;
    const keep = (e) => e.preventDefault(); // a tap that keeps the field's focus (and the keyboard)
    return K.sheet({ title }, (close) => {
      const input = K.input({ type: "text", inputmode: "decimal", value: grams > 0 ? U.fmt(Cal.r1(grams)) : "", placeholder: "grams", "aria-label": "Grams", enterkeyhint: "done" });
      const comes = h("span", { class: "grams-kcal" });
      const set = h("button", { type: "submit", class: "hk-set", text: action, onmousedown: keep });
      const parse = () => {
        const t = input.value.trim().replace(",", ".");
        const n = Number(t);
        return t && Number.isFinite(n) && n > 0 && n <= 100000 ? Cal.r1(n) : undefined;
      };
      const sync = () => {
        const g = parse();
        set.disabled = g === undefined;
        comes.textContent = g === undefined ? "" : `${Math.round((per100.kcal * g) / 100)} kcal`;
      };
      input.addEventListener("input", sync);
      sync();
      setTimeout(() => { input.focus(); input.select(); }, 0);
      return [
        h("p", { class: "hk-footer hk-sheet-hint", text: `${Math.round(per100.kcal)} kcal per 100 g` }),
        quick.length ? h("div", { class: "grams-quick" }, quick.map(([label, g]) =>
          h("button", { type: "button", class: "chip", text: label, onmousedown: keep, onclick: () => { input.value = U.fmt(g); sync(); } }))) : null,
        h("form", { class: "hk-form", onsubmit: (e) => { e.preventDefault(); const g = parse(); if (g !== undefined) { close(); onSet(g); } } },
          input, h("span", { class: "grams-unit", text: "g" }), comes, set),
        ...[extra].flat().filter(Boolean),
        rows ? rows(close) : null,
      ];
    });
  };
  /** The quick amounts of a food: 100 g and its usual portion. */
  U.quickOf = (serving, portionLabel = "portion") => {
    const out = [["100 g", 100]];
    if (serving > 0 && serving !== 100) out.push([`${portionLabel} ${U.fmt(serving)} g`, serving]);
    return out;
  };
  /** The meal as chips (the phone's grams sheet): `onChange(meal)`. */
  U.mealChips = (value, onChange) =>
    h("div", { class: "hk-block meal-chips" }, window.hyKit.segmented({ label: "Meal", options: Cal.MEALS.map(([v, label]) => ({ value: v, label })), value, onChange }));

  /** Laid out for the phone (html[data-compact], set by sdk.js from the app's theme). */
  U.compact = () => document.documentElement.dataset.compact !== undefined;

  U.fmt = (n) => (Number.isInteger(n) ? String(n) : String(Cal.r1(n)));
  U.kcal = (n) => `${Math.round(n)} kcal`;

  window.CalUI = U;
})();
