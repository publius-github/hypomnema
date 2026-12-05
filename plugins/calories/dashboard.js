"use strict";
// Calories > Dashboard: one day at a glance (calories, day parts, macros, water,
// weight), the place to add food, and the day's diary.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const D = { entries: [], phrase: null, meal: null, food: null, addOpen: false, folded: new Set() };

  const root = () => document.getElementById("dashboard");
  const goalOf = () => S.settings.goal;
  const heightOf = () => (S.settings.wizard ? S.settings.wizard.height : null);
  const weightNow = () => (S.latestWeight() ? S.latestWeight().kg : S.settings.wizard ? S.settings.wizard.weight : null);
  const tone = (b) => CalUI.tone[b] || "";

  // ---- loading and saving the day -------------------------------------------
  async function refresh() {
    D.entries = await S.readDay(App.day);
    paint();
  }
  const save = () => S.writeDay(App.day, D.entries);

  /** Adds entries to a day (backfilling another day gets that day at the current time). */
  App.addEntries = async (day, entries) => {
    const list = day === App.day ? D.entries : await S.readDay(day);
    list.push(...entries);
    await S.writeDay(day, list);
    if (day === App.day) D.entries = list;
    const usage = { ...(S.settings.usage || {}) };
    for (const e of entries) if (e.food) usage[e.food] = (usage[e.food] || 0) + 1;
    S.settings.usage = usage;
    S.saveSettings();
    if (App.section === "dashboard") paint();
  };
  App.atFor = (day) => {
    const now = new Date();
    if (day === Cal.today()) return now.getTime();
    const d = Cal.parseDay(day);
    d.setHours(now.getHours(), now.getMinutes(), 0, 0);
    return d.getTime();
  };

  // ---- the day bar --------------------------------------------------------------------
  /** As on the Journal and the day grid: ‹ › , the date picker, then the day's name. */
  function dayNav() {
    const arrow = (dir, title) => h("button", { class: "btn nav-arrow text-sm", title, "aria-label": title, onclick: () => App.setDay(Cal.shift(App.day, dir)) }, CalUI.chevron(dir));
    const pick = h("input", {
      class: "input datepick", type: "date", title: "Jump to a date", "aria-label": "Jump to a date", min: "1970-01-01", max: "9999-12-31", value: App.day,
      onchange: (e) => { const v = e.target.value; if (v && Number(v.slice(0, 4)) >= 1970) App.setDay(v); },
    });
    return h("div", { class: "row daynav" },
      h("div", { class: "row tight-gap" }, arrow(-1, "Previous day"), arrow(1, "Next day"), pick),
      h("div", { class: "daytitle grow", text: CalUI.dayLabel(App.day) }),
      App.day !== Cal.today() ? h("button", { class: "btn btn-sm", text: "Back to today", onclick: () => App.setDay(Cal.today()) }) : null);
  }

  // ---- first run ----------------------------------------------------------------------
  function checklist() {
    const goal = goalOf();
    if (goal && S.weights.length) return null;
    const step = (done, text, action) => h("div", { class: "row step" },
      h("span", { class: done ? "ok" : "muted", text: done ? "✓" : "○" }),
      h("span", { class: "grow " + (done ? "muted" : ""), text }),
      !done && action ? action : null);
    return h("div", { class: "card" },
      h("h3", { class: "title", text: "Get started" }),
      step(!!goal, "Set a daily goal", h("button", { class: "btn btn-primary btn-sm", text: "Set goal", onclick: () => App.show("settings") })),
      step(S.weights.length > 0, "Log your weight (the water target and BMI use it)", h("button", { class: "btn btn-sm", text: "Log weight", onclick: () => { const i = document.getElementById("weight-input"); if (i) { i.focus(); i.select(); } } })),
      step(D.entries.length > 0, "Add what you ate", h("button", { class: "btn btn-sm", text: "Search foods", onclick: () => openAdd() })));
  }

  // ---- the summary ----------------------------------------------------------------------
  function partTotals(entries) {
    const t = { morning: 0, day: 0, evening: 0 };
    for (const e of entries) t[Cal.partOf(e, S.settings.bounds)] += Cal.num(e.kcal);
    return t;
  }

  function bar(label, progress, color, figure, figClass, mark) {
    return h("div", { class: "macro" },
      h("span", { class: "small macro-label", text: label }),
      CalUI.bar(progress, color),
      h("span", { class: "macro-mark " + (figClass || ""), text: mark || "" }),
      h("span", { class: "small macro-fig " + (figClass || "muted"), text: figure }));
  }

  function summary() {
    const goal = goalOf();
    const total = Cal.sum(D.entries, "kcal");
    const card = h("div", { class: "card" });
    if (!goal) {
      card.append(h("div", { class: "row headline" }, h("span", { class: "big", text: String(Math.round(total)) }), h("span", { class: "muted", text: "kcal eaten" })), h("div", { class: "muted", text: "Set a daily goal to see what is left, the day-part budgets and the macro bars." }));
      card.append(footer());
      return card;
    }
    const today = App.day === Cal.today();
    const now = Cal.minuteOfDay(new Date());
    const band = Cal.calorieOverBand(total, goal.kcal, goal.maintenance);
    const left = Math.round(goal.kcal - total);
    const t = tone(band);
    card.append(
      h("div", { class: "row headline" },
        h("span", { class: "big " + t, text: String(Math.round(total)) }),
        h("span", { class: "muted", text: `/ ${goal.kcal} kcal` }),
        h("span", { class: "grow" }),
        h("span", { class: t, text: left >= 0 ? `${left} kcal left` : `${-left} kcal over` })),
      CalUI.bar(total / goal.kcal, CalUI.color(t)));

    // morning / day / evening budgets
    const parts = partTotals(D.entries);
    const budgets = Cal.dayPartBudgets(goal.kcal, S.settings.shares, parts, today ? now : 24 * 60, S.settings.bounds, today);
    const currentPart = today ? Cal.partNow(now, S.settings.bounds) : null;
    const bands = {};
    const seg = h("div", { class: "parts" });
    for (const [p, label] of Cal.PARTS) {
      const b = budgets[p];
      const c = Math.round(parts[p]);
      bands[p] = Cal.dayPartBand(c, b.target, S.settings.amber, left < 0);
      const isCur = p === currentPart;
      const effLeft = Math.min(b.target - c, left);
      const text = isCur && c <= b.target && effLeft > 0 ? `${effLeft} left` : b.carriedIn !== 0 ? `${c} / ${b.base}${b.carriedIn > 0 ? "+" : ""}${b.carriedIn}` : `${c} / ${b.target}`;
      const cls = tone(bands[p]);
      seg.append(h("div", { class: "part", style: `flex:${Cal.shareOf(S.settings.shares, p)}` },
        CalUI.bar(b.target > 0 ? parts[p] / b.target : 0, CalUI.color(cls)),
        h("div", { class: "small " + (isCur ? "accent strong" : "muted"), text: label }),
        h("div", { class: "small " + (cls || "muted") + (isCur ? " strong" : ""), text: text })));
    }
    card.append(seg);

    const coach = coachLine(total, goal, bands);
    if (coach) card.append(coach);

    // macros and water
    const bars = h("div", { class: "macros" });
    const tol = S.settings.tol;
    for (const [key, label, target, tl] of [["p", "Protein", goal.p, tol.p], ["f", "Fat", goal.f, tol.f], ["c", "Carbs", goal.c, tol.c]]) {
      if (!target) continue;
      const got = Cal.sum(D.entries, key);
      const st = Cal.macroState(got, target, tl);
      bars.append(bar(label, st.progress, CalUI.color(st.over ? "warn" : ""), `${Math.round(got)}/${target} g`, st.over ? "warn" : "", st.over ? "⚠" : st.reached ? "✓" : ""));
    }
    bars.append(waterRow());
    card.append(bars, footer());
    return card;
  }

  function waterRow() {
    const wt = S.settings.water;
    const target = Cal.waterTarget(weightNow() || 0, wt.mlPerKg, wt.food);
    const total = S.water[App.day] || 0;
    const wb = Cal.waterBand(total, target, wt.amber, wt.red);
    const cls = wb === "red" ? "bad" : wb === "amber" ? "warn" : "";
    const set = CalUI.safe(async (ml) => { await S.setWater(App.day, Math.max(ml, 0)); paint(); });
    const row = bar("Water", total / target, cls ? CalUI.color(cls) : CalUI.WATER, `${total}/${target} ml`, cls, wb !== "within" ? "⚠" : total >= target ? "✓" : "");
    row.classList.add("water");
    row.append(
      h("button", { class: "btn btn-sm", text: "+250", title: "Add a glass", onclick: () => set(total + 250) }),
      h("button", { class: "btn btn-sm", text: "+500", title: "Add a bottle", onclick: () => set(total + 500) }),
      ...(total > 0 ? [h("button", { class: "btn btn-sm", text: "−250", title: "Take a glass off", onclick: () => set(total - 250) })] : []));
    return row;
  }

  function footer() {
    const spans = [];
    for (const [key, label, limit, tl] of Cal.MICRO) {
      const have = D.entries.filter((e) => e[key] !== undefined && e[key] !== null);
      if (!have.length) continue;
      const g = Cal.sum(have, key);
      const band = Cal.microBand(g, limit, tl);
      spans.push(h("span", { class: band === "within" ? "" : band === "over" ? "warn" : "bad", text: `${label} ${key === "salt" ? Cal.r1(g) : Math.round(g)} g` }));
    }
    const w = S.weightOn(App.day);
    let wcls = "muted";
    if (w !== undefined && heightOf()) {
      const band = Cal.bmiBand(Cal.bmi(w, heightOf()), S.settings.athletic);
      wcls = band === "normal" ? "ok" : band === "obese" ? "bad" : "warn";
    }
    const input = CalUI.numInput(w === undefined ? "" : w, { class: "input weight-input", id: "weight-input", placeholder: "—", "aria-label": "Weight in kg", title: "Weight on this day, kg" });
    const commit = CalUI.safe(async () => {
      const v = Cal.typed(input.value);
      if (input.value.trim() === "" || v === w) return;
      if (!(v >= 20 && v <= 400)) { input.value = w === undefined ? "" : w; return CalUI.error(new Error("Weight in kg, 20 to 400")); }
      await S.setWeight(App.day, Cal.r1(v));
      paint();
    });
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
    return h("div", { class: "row foot small" },
      h("span", { class: wcls, text: "Weight" }), input, h("span", { class: "muted", text: "kg" }),
      h("span", { class: "grow" }),
      ...spans.flatMap((s, i) => (i ? [h("span", { class: "muted", text: "·" }), s] : [s])));
  }

  function coachLine(total, goal, bands) {
    const voice = S.settings.coach;
    if (voice === "off") return null;
    const mood = total > goal.kcal ? "over" : Object.values(bands).some((b) => b === "medium" || b === "large") ? "warn" : !D.entries.length ? "empty" : "ok";
    const key = `${App.day}|${mood}|${voice}`;
    if (!D.phrase || D.phrase.key !== key) {
      const lang = App.locale.startsWith("ru") ? "ru" : "en";
      const pool = ((window.CalCoach[lang] || {})[voice] || {})[mood] || [];
      D.phrase = { key, text: pool.length ? pool[Math.floor(Math.random() * pool.length)] : "" };
    }
    return D.phrase.text ? h("div", { class: "small coach " + (mood === "over" ? "bad" : mood === "warn" ? "warn" : "muted"), text: D.phrase.text }) : null;
  }

  // ---- adding food: behind a button, so the screen is not a long list ------------------
  function openAdd() {
    D.addOpen = true;
    paint();
    D.food.focus();
  }
  function closeAdd() {
    D.addOpen = false;
    paint();
  }

  function buildFoodCard() {
    let picked = null;
    const detail = h("div", { class: "row picked" });
    const search = CalUI.foodSearch(pick, { usage: () => S.settings.usage || {}, chips: true, placeholder: "Search a food to add" });
    search.input.id = "food-search";
    search.input.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAdd(); });
    const done = h("button", { class: "btn", text: "Done", onclick: closeAdd });
    const panel = h("div", { class: "addfood" }, h("div", { class: "row" }, search.input, done), detail, search.list);
    function pick(f) { picked = f; renderDetail(); }
    function renderDetail() {
      if (!picked) return detail.replaceChildren();
      let chosen = D.meal || Cal.mealAt(Cal.minuteOfDay(new Date()));
      const grams = CalUI.numInput(picked.serving || 100, { class: "input w-20", "aria-label": "Grams" });
      const add = CalUI.safe(async () => {
        const g = Cal.typed(grams.value);
        if (!(g > 0)) return CalUI.error(new Error("Type the grams eaten"));
        D.meal = chosen;
        await App.addEntries(App.day, [{ id: S.newId(), food: picked.key, ...Cal.entryOf(picked, g, chosen, App.atFor(App.day)) }]);
        CalUI.toast(`Added ${picked.name}`);
        picked = null;
        search.input.value = "";
        search.render();
        renderDetail();
        search.input.focus();
      });
      grams.addEventListener("keydown", (e) => e.key === "Enter" && add());
      detail.replaceChildren(
        h("strong", { class: "grow name", text: picked.name }), grams, h("span", { class: "muted", text: "g" }),
        CalUI.select(Cal.MEALS, chosen, (v) => (chosen = v), "w-28"),
        h("button", { class: "btn btn-primary", text: "Add", onclick: add }));
      grams.focus();
      grams.select();
    }
    return { node: panel, focus: () => setTimeout(() => { search.render(); search.input.focus(); }) };
  }

  // ---- the diary ---------------------------------------------------------------------------
  function diary() {
    const box = h("div", { class: "card diary" });
    box.append(h("div", { class: "row" },
      h("h3", { class: "title grow", text: "Eaten" }),
      copyButton(null),
      h("button", { class: "btn btn-primary", text: D.addOpen ? "Close" : "+ Add food", onclick: () => (D.addOpen ? closeAdd() : openAdd()) })));
    if (D.addOpen) box.append(D.food.node);
    if (!D.entries.length) {
      box.append(h("div", { class: "muted", text: "Nothing logged for this day yet. Press “+ Add food”, or log a preset on the Presets tab." }));
      return box;
    }
    for (const meal of [...Cal.MEALS.map((m) => m[0]), ""]) {
      const list = D.entries.filter((e) => (meal ? e.meal === meal : !Cal.MEALS.some((m) => m[0] === e.meal)));
      if (!list.length) continue;
      const folded = D.folded.has(meal);
      const toggle = () => { folded ? D.folded.delete(meal) : D.folded.add(meal); paint(); };
      // the plate, as the app marks a zone: bold name · count, a rule, a fold mark
      box.append(h("div", { class: "plate", title: folded ? "Show the meal" : "Fold the meal" },
        h("span", { class: "plate-name", text: Cal.mealName(meal), onclick: toggle }),
        h("span", { class: "plate-count", text: `· ${Math.round(Cal.sum(list, "kcal"))} kcal`, onclick: toggle }),
        h("span", { class: "rule", onclick: toggle }),
        meal ? copyButton(meal) : null,
        h("button", { class: "plate-fold", "aria-label": folded ? "Show the meal" : "Fold the meal", text: folded ? "▸" : "▾", onclick: toggle })));
      if (!folded) box.append(...Cal.groupRows(list).map(entryRow));
    }
    box.append(h("div", { class: "muted small total", text: `Total ${Math.round(Cal.sum(D.entries, "kcal"))} kcal · protein ${Cal.r1(Cal.sum(D.entries, "p"))} g · fat ${Cal.r1(Cal.sum(D.entries, "f"))} g · carbs ${Cal.r1(Cal.sum(D.entries, "c"))} g` }));
    return box;
  }

  function copyButton(meal) {
    const from = Cal.shift(App.day, -1);
    return h("button", {
      class: "btn btn-sm", text: meal ? "Copy from yesterday" : "Copy day from yesterday",
      title: `Adds ${meal ? Cal.mealName(meal).toLowerCase() : "everything"} of ${CalUI.dayLabel(from)} to this day`,
      onclick: CalUI.safe(async () => {
        const src = (await S.readDay(from)).filter((e) => !meal || e.meal === meal);
        if (!src.length) return CalUI.toast("Nothing to copy from yesterday");
        const shift = Cal.epochDay(App.day) - Cal.epochDay(from);
        const copies = src.map((e) => ({ ...e, id: S.newId(), at: (e.at || 0) + shift * 86400000 }));
        const before = D.entries.slice();
        await App.addEntries(App.day, copies);
        CalUI.toast(`Copied ${copies.length} entries`, "Undo", async () => { D.entries = before; await save(); paint(); });
      }),
    });
  }

  function removeButton(row) {
    return h("button", {
      class: "x", title: "Delete", "aria-label": `Delete ${row.name}`, text: "✕",
      onclick: CalUI.safe(async () => {
        const before = D.entries.slice();
        D.entries = D.entries.filter((e) => !row.items.includes(e));
        await save();
        paint();
        CalUI.toast(`Deleted ${row.name}`, "Undo", async () => { D.entries = before; await save(); paint(); });
      }),
    });
  }

  function entryRow(row) {
    const kcal = Math.round(Cal.sum(row.items, "kcal"));
    const one = row.items.length === 1 && !row.items[0].group;
    const el = h("div", { class: "entry" });
    if (one) {
      const e = row.items[0];
      const amount = h("button", { class: "plain", title: "Change the amount", text: `${Cal.r1(e.grams)} g` });
      amount.addEventListener("click", () => {
        const input = CalUI.numInput(e.grams, { class: "input w-20 tight", "aria-label": `Grams of ${e.name}` });
        const done = CalUI.safe(async () => {
          const g = Cal.typed(input.value);
          if (!(g > 0) || g === e.grams) return paint();
          const k = g / e.grams;
          for (const key of ["kcal", "p", "f", "c", "fiber", "sugar", "salt"]) if (e[key] !== undefined) e[key] = key === "kcal" ? Math.round(e[key] * k) : Cal.r1(e[key] * k);
          e.grams = Cal.r1(g);
          await save();
          paint();
        });
        input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") input.blur(); if (ev.key === "Escape") { input.value = e.grams; input.blur(); } });
        input.addEventListener("blur", done);
        amount.replaceWith(input);
        input.focus();
        input.select();
      });
      el.append(h("div", { class: "row" }, h("span", { class: "grow name", text: e.name }), amount, h("span", { class: "kcal", text: `${kcal} kcal` }), removeButton(row)));
    } else {
      const chev = h("span", { class: "chev" }, CalUI.chevron(0));
      const body = h("div", { class: "sub", hidden: true }, row.items.map((e) => h("div", { class: "row small muted" }, h("span", { class: "grow name", text: e.name }), h("span", { text: `${Math.round(e.grams)} g` }), h("span", { class: "kcal", text: `${e.kcal} kcal` }))));
      const head = h("div", { class: "row" },
        h("button", { class: "plain grow name groupname", "aria-expanded": "false", onclick: (ev) => { body.hidden = !body.hidden; chev.classList.toggle("open", !body.hidden); ev.currentTarget.setAttribute("aria-expanded", String(!body.hidden)); } }, chev, h("span", { text: `${row.name} · ${row.items.length} items` })),
        h("span", { class: "kcal", text: `${kcal} kcal` }), removeButton(row));
      el.append(head, body);
    }
    return el;
  }

  // ---- the page ---------------------------------------------------------------------------
  function paint() {
    if (App.section === "settings") return CalSettings.show();
    if (!D.food) D.food = buildFoodCard();
    root().replaceChildren(...[dayNav(), checklist(), summary(), diary()].filter(Boolean));
  }

  // keys: ← → step the day, / jumps to the food search
  document.addEventListener("keydown", (e) => {
    if (App.section !== "dashboard" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
    if (e.key === "ArrowLeft") { App.setDay(Cal.shift(App.day, -1)); e.preventDefault(); }
    else if (e.key === "ArrowRight") { App.setDay(Cal.shift(App.day, 1)); e.preventDefault(); }
    else if (e.key === "/" && D.food) { openAdd(); e.preventDefault(); }
  });

  window.CalDashboard = { show: refresh };
})();
