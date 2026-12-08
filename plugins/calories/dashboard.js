"use strict";
// Calories > Dashboard: one day at a glance (calories, day parts, macros, water,
// weight) and the day's diary, where food is added.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  // adding: the food search is open in the diary; editWeight: the weight line is a field
  // edit: the logged food or dish being edited (its draft), if any
  const D = { entries: [], phrase: null, meal: null, food: null, adding: false, editWeight: false, edit: null };

  const root = () => document.getElementById("dashboard");
  const goalOf = () => S.settings.goal;
  const heightOf = () => (S.settings.wizard ? S.settings.wizard.height : null);
  const weightNow = () => (S.latestWeight() ? S.latestWeight().kg : S.settings.wizard ? S.settings.wizard.weight : null);
  const tone = (b) => CalUI.tone[b] || "";
  /** "eaten / target unit": the one way a figure against its target is written here. */
  const of = (got, target, unit) => `${got} / ${target}${unit ? " " + unit : ""}`;

  // ---- loading and saving the day -------------------------------------------
  async function refresh() {
    D.entries = await S.readDay(App.day);
    D.editWeight = false;
    D.edit = null;
    paint();
  }
  const save = () => S.writeDay(App.day, D.entries);

  /** Adds entries to a day (backfilling another day gets that day at the current time).
   *  `presetKey` counts the preset as used too, so the search ranks it. */
  App.addEntries = async (day, entries, presetKey) => {
    const list = day === App.day ? D.entries : await S.readDay(day);
    list.push(...entries);
    await S.writeDay(day, list);
    if (day === App.day) D.entries = list;
    const usage = { ...(S.settings.usage || {}) };
    for (const e of entries) if (e.food) usage[e.food] = (usage[e.food] || 0) + 1;
    if (presetKey) {
      usage[presetKey] = (usage[presetKey] || 0) + 1;
      // the last five dishes logged, newest first: what Log food offers
      S.settings.recentPresets = [presetKey, ...(S.settings.recentPresets || []).filter((k) => k !== presetKey)].slice(0, 5);
    }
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
  /** As on the Journal and the day grid: ‹ › , the app's date picker, then the day's name. */
  function dayNav() {
    const arrow = (dir, title) => h("button", { class: "btn nav-arrow", title, "aria-label": title, onclick: () => App.setDay(Cal.shift(App.day, dir)) }, CalUI.chevron(dir));
    const pick = h("input", {
      class: "input datepick", type: "date", title: "Jump to a date", "aria-label": "Jump to a date", min: "1970-01-01", max: "9999-12-31", value: App.day,
      onchange: (e) => { const v = e.target.value; if (v && Number(v.slice(0, 4)) >= 1970) App.setDay(v); },
    });
    return h("div", { class: "row daynav" },
      arrow(-1, "Previous day"), arrow(1, "Next day"), pick,
      h("h2", { class: "h-card grow", text: CalUI.dayLabel(App.day) }),
      App.day !== Cal.today() ? h("button", { class: "btn btn-sm", text: "Back to today", onclick: () => App.setDay(Cal.today()) }) : null);
  }

  // ---- first run ----------------------------------------------------------------------
  function checklist() {
    const goal = goalOf();
    if (goal && S.weights.length) return null;
    const step = (done, text, action) => h("div", { class: "row" },
      h("span", { class: done ? "ok" : "muted" }, CalUI.icon(done ? "check" : "plus")),
      h("span", { class: "grow " + (done ? "muted" : ""), text }),
      !done && action ? action : null);
    return h("div", { class: "card" },
      h("h3", { class: "h-card", text: "Get started" }),
      step(!!goal, "Set a daily goal", h("button", { class: "btn btn-sm", text: "Set goal", onclick: () => App.show("settings") })),
      step(S.weights.length > 0, "Log your weight (the water target and BMI use it)", h("button", { class: "btn btn-sm", text: "Log weight", onclick: () => { D.editWeight = true; paint(); } })),
      step(D.entries.length > 0, "Add what you ate", h("button", { class: "btn btn-sm", text: "Log food", onclick: () => openAdd() })));
  }

  // ---- the summary ----------------------------------------------------------------------
  function partTotals(entries) {
    const t = { morning: 0, day: 0, evening: 0 };
    for (const e of entries) t[Cal.partOf(e, S.settings.bounds)] += Cal.num(e.kcal);
    return t;
  }

  /** A labelled bar: a reached target turns it green with a check, an overshoot amber with a sign. */
  function bar(label, progress, state, figure, color) {
    const cls = state === "over" ? "warn" : state === "bad" ? "bad" : state === "reached" ? "ok" : "";
    return h("div", { class: "macro" },
      h("span", { class: "small macro-label", text: label }),
      CalUI.bar(progress, color || CalUI.color(cls)),
      h("span", { class: "macro-mark " + cls }, state === "reached" ? CalUI.icon("check") : state === "over" || state === "bad" ? CalUI.icon("alert") : null),
      h("span", { class: "small macro-fig " + (cls === "ok" ? "" : cls || "muted"), text: figure }));
  }

  /** The round progress: it fills round, and its middle says what is left (or over). */
  function ring(progress, color, left) {
    const r = 34;
    const c = 2 * Math.PI * r;
    const big = CalUI.svg("text", { x: 42, y: 44, "text-anchor": "middle", class: "ring-big" });
    big.textContent = String(Math.abs(left));
    const sub = CalUI.svg("text", { x: 42, y: 58, "text-anchor": "middle", class: "ring-sub" });
    sub.textContent = left >= 0 ? "left" : "over";
    return CalUI.svg("svg", { viewBox: "0 0 84 84", width: 92, height: 92, class: "ring", role: "img", "aria-label": `${Math.abs(left)} kcal ${left >= 0 ? "left" : "over"}, ${Math.round(progress * 100)}% of the day's goal` },
      CalUI.svg("title", {}, document.createTextNode(`${Math.round(progress * 100)}% of the day's goal`)),
      CalUI.svg("circle", { cx: 42, cy: 42, r, fill: "none", stroke: "var(--hy-line)", "stroke-width": 7 }),
      CalUI.svg("circle", { cx: 42, cy: 42, r, fill: "none", stroke: color, "stroke-width": 7, "stroke-linecap": "round", "stroke-dasharray": `${c * Math.min(Math.max(progress, 0), 1)} ${c}`, transform: "rotate(-90 42 42)" }),
      big, sub);
  }

  function summary() {
    const goal = goalOf();
    const total = Math.round(Cal.sum(D.entries, "kcal"));
    const card = h("div", { class: "card summary-card" });
    const left = goal ? Math.round(goal.kcal - total) : 0;
    const band = goal ? Cal.calorieOverBand(total, goal.kcal, goal.maintenance) : "within";
    const t = tone(band);

    // top: calories, fiber / sugar / salt, weight on the left; the round progress on the right
    const headline = h("div", { class: "row headline" },
      h("span", { class: "big " + t, text: String(total) }),
      h("span", { class: "muted", text: goal ? `/ ${goal.kcal} kcal` : "kcal eaten" }));
    const lines = h("div", { class: "top-left" }, headline, microLine(), weightLine());
    card.append(h("div", { class: "top" }, lines, goal ? ring(total / goal.kcal, CalUI.color(t), left) : null));
    if (!goal) {
      card.append(h("div", { class: "muted", text: "Set a daily goal in Settings to see the round progress, the day-part budgets and the macro bars." }));
      return card;
    }

    // morning / day / evening
    const today = App.day === Cal.today();
    const now = Cal.minuteOfDay(new Date());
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
      const cls = tone(bands[p]);
      const carried = b.carriedIn > 0 ? `${b.carriedIn} kcal carried in from earlier parts` : b.carriedIn < 0 ? `${-b.carriedIn} kcal taken by earlier parts` : "";
      seg.append(h("div", { class: "part", style: `flex:${Cal.shareOf(S.settings.shares, p)}`, title: `${label}: ${of(c, b.target, "kcal")}${carried ? " (" + carried + ")" : ""}` },
        CalUI.bar(b.target > 0 ? parts[p] / b.target : 0, CalUI.color(cls)),
        h("div", { class: "small " + (isCur ? "accent strong" : "muted"), text: label }),
        h("div", { class: "small " + (cls || (isCur ? "" : "muted")), text: of(c, b.target) })));
    }
    card.append(seg);

    // the coach's line
    const coach = coachLine(total, goal, bands);
    if (coach) card.append(coach);

    // protein, fat, carbs
    const bars = h("div", { class: "macros" });
    const tol = S.settings.tol;
    for (const [key, label, target, tl] of [["p", "Protein", goal.p, tol.p], ["f", "Fat", goal.f, tol.f], ["c", "Carbs", goal.c, tol.c]]) {
      if (!target) continue;
      const got = Cal.sum(D.entries, key);
      const st = Cal.macroState(got, target, tl);
      bars.append(bar(label, st.progress, st.over ? "over" : st.reached ? "reached" : "", of(Math.round(got), target, "g")));
    }
    card.append(bars);
    card.append(waterRow());
    return card;
  }

  /** Water: its bar, and the glasses to add right beside it. */
  function waterRow() {
    const wt = S.settings.water;
    const target = Cal.waterTarget(weightNow() || 0, wt.mlPerKg, wt.food);
    const total = S.water[App.day] || 0;
    const wb = Cal.waterBand(total, target, wt.amber, wt.red);
    const state = wb === "red" ? "bad" : wb === "amber" ? "over" : total >= target ? "reached" : "";
    const set = CalUI.safe(async (ml) => { await S.setWater(App.day, Math.max(ml, 0)); paint(); });
    const add = (ml) => h("button", { class: "btn btn-sm", text: `+${ml}`, title: `Add ${ml} ml`, onclick: () => set(total + ml) });
    return h("div", { class: "water divided" },
      bar("Water", total / target, state, of(total, target, "ml"), state === "bad" || state === "over" ? null : CalUI.WATER),
      h("div", { class: "row water-tools" },
        add(150), add(250), add(330), add(500),
        h("button", { class: "btn btn-sm btn-ghost", text: "−250", title: "Take 250 ml back", disabled: total <= 0, onclick: () => set(total - 250) })));
  }

  function microLine() {
    const spans = [];
    for (const [key, label, limit, tl] of Cal.MICRO) {
      const have = D.entries.filter((e) => e[key] !== undefined && e[key] !== null);
      if (!have.length) continue;
      const g = Cal.sum(have, key);
      const band = Cal.microBand(g, limit, tl);
      spans.push(h("span", { class: band === "within" ? "" : band === "over" ? "warn" : "bad", text: `${label} ${key === "salt" ? Cal.r1(g) : Math.round(g)} g` }));
    }
    if (!spans.length) return null;
    return h("div", { class: "row small micro" }, ...spans.flatMap((s, i) => (i ? [h("span", { class: "muted", text: "·" }), s] : [s])));
  }

  /** The day's weight: a line that turns into a field when pressed. */
  function weightLine() {
    const w = S.weightOn(App.day);
    if (D.editWeight) {
      const input = CalUI.numInput(w || (S.latestWeight() || {}).kg || "", { class: "input weight-input", "aria-label": "Weight in kg" });
      const cancel = () => { D.editWeight = false; paint(); };
      const ok = CalUI.safe(async () => {
        const v = Cal.typed(input.value);
        if (!(v >= 20 && v <= 400)) return CalUI.error(new Error("Weight in kg, 20 to 400"));
        await S.setWeight(App.day, Cal.r1(v));
        D.editWeight = false;
        paint();
      });
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); if (e.key === "Escape") cancel(); });
      setTimeout(() => { input.focus(); input.select(); });
      return h("div", { class: "row small weight-edit" }, h("span", { class: "muted", text: "Weight" }), input, h("span", { class: "muted", text: "kg" }),
        h("button", { class: "btn btn-primary btn-sm", text: "Save", onclick: ok }), h("button", { class: "btn btn-sm", text: "Cancel", onclick: cancel }));
    }
    const edit = () => { D.editWeight = true; paint(); };
    if (w === undefined) return h("div", { class: "row small" }, h("span", { class: "muted", text: "Weight —" }), h("button", { class: "link accent", text: "Log weight", onclick: edit }));
    let cls = "";
    if (heightOf()) {
      const band = Cal.bmiBand(Cal.bmi(w, heightOf()), S.settings.athletic);
      cls = band === "normal" ? "ok" : band === "obese" ? "bad" : "warn";
    }
    return h("div", { class: "row small" }, h("span", { class: "muted", text: "Weight" }),
      h("button", { class: "amount " + cls, title: "Change the day's weight", text: `${Cal.r1(w)} kg`, onclick: edit }));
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

  // ---- adding food: a search that opens at the top of the diary -------------------------
  function openAdd() {
    D.adding = true;
    paint();
    D.food.focus();
  }
  function closeAdd() {
    D.adding = false;
    paint();
  }

  /** Logs entries to the shown day with Undo in the toast. */
  async function logWithUndo(entries, label, presetKey) {
    if (!entries.length) return CalUI.error(new Error("Its foods are gone from the food base"));
    const before = D.entries.slice();
    await App.addEntries(App.day, entries, presetKey);
    CalUI.toast(`Added ${label}`, "Undo", async () => { D.entries = before; await save(); paint(); });
  }

  /** The search finds foods, recipes and sets. A set logs at once; a food asks its grams;
   *  a recipe asks what you weighed on the plate and the pot it came from. */
  function buildFoodCard() {
    let picked = null;
    const detail = h("div", { class: "row picked" });
    const search = CalUI.foodSearch((x) => pick(x), {
      usage: () => S.settings.usage || {}, chips: true, presets: true, placeholder: "Search foods, recipes and sets",
      // a food made from "Create food" comes back picked, its grams waiting
      onCreate: (name) => CalPresets.newFood(name, async (food) => {
        await App.show("dashboard");
        if (food) { openAdd(); setTimeout(() => pick({ kind: "food", food, name: food.name, key: food.key })); }
      }),
    });
    search.input.id = "food-search";
    search.input.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAdd(); });
    const panel = h("div", { class: "addfood" }, h("div", { class: "row" }, search.input), detail, search.list);
    const mealNow = () => D.meal || Cal.mealAt(Cal.minuteOfDay(new Date()));
    function reset() {
      picked = null;
      search.input.value = "";
      search.render();
      renderDetail();
      search.input.focus();
    }
    const pick = CalUI.safe(async (x) => {
      if (x.kind === "set") {
        await logWithUndo(CalUI.portion(x.preset, 1, x.preset.meal || mealNow(), App.atFor(App.day)), x.preset.name, x.preset.key);
        return reset();
      }
      picked = x;
      renderDetail();
    });
    function renderDetail() {
      if (!picked) return detail.replaceChildren();
      let chosen = picked.kind === "recipe" && picked.preset.meal ? picked.preset.meal : mealNow();
      const meal = CalUI.select(Cal.MEALS, chosen, (v) => (chosen = v), "w-28");
      if (picked.kind === "recipe") {
        const p = picked.preset;
        const t = CalUI.totals(p);
        const grams = CalUI.numInput("", { class: "input w-20", placeholder: "plate", "aria-label": "Grams on your plate" });
        const pot = CalUI.numInput(p.cooked, { class: "input w-20", "aria-label": "Weight of the whole pot, g", title: "The whole pot when cooked; change it when this batch weighs differently" });
        const hint = h("span", { class: "muted small" });
        const factor = () => Cal.dishFactor(Cal.typed(pot.value), Cal.typed(grams.value));
        const update = () => { const f = factor(); hint.textContent = f === null ? "" : `≈ ${Math.round(t.kcal * f)} kcal`; };
        const add = CalUI.safe(async () => {
          const f = factor();
          if (f === null) return CalUI.error(new Error("Weigh your plate and type its grams (and the pot's, if it changed)"));
          const cooked = Cal.typed(pot.value);
          // a new batch of your own recipe: remember its pot for next time
          if (!p.builtIn && cooked !== p.cooked) await S.savePreset({ ...p, cooked });
          D.meal = chosen;
          await logWithUndo(CalUI.portion(p, f, chosen, App.atFor(App.day)), p.name, p.key);
          reset();
        });
        for (const i of [grams, pot]) { i.addEventListener("input", update); i.addEventListener("keydown", (e) => e.key === "Enter" && add()); }
        detail.replaceChildren(
          h("strong", { class: "grow name", text: p.name }),
          grams, h("span", { class: "muted", text: "g of" }), pot, h("span", { class: "muted", text: "g pot" }), hint, meal,
          h("button", { class: "btn btn-primary", text: "Add", onclick: add }));
        grams.focus();
        return;
      }
      const food = picked.food;
      const grams = CalUI.numInput(food.serving || 100, { class: "input w-20", "aria-label": "Grams" });
      const add = CalUI.safe(async () => {
        const g = Cal.typed(grams.value);
        if (!(g > 0)) return CalUI.error(new Error("Type the grams eaten"));
        D.meal = chosen;
        await logWithUndo([{ id: S.newId(), food: food.key, ...Cal.entryOf(food, g, chosen, App.atFor(App.day)) }], food.name);
        reset();
      });
      grams.addEventListener("keydown", (e) => e.key === "Enter" && add());
      detail.replaceChildren(
        h("strong", { class: "grow name", text: food.name }), grams, h("span", { class: "muted", text: "g" }), meal,
        h("button", { class: "btn btn-primary", text: "Add", onclick: add }));
      grams.focus();
      grams.select();
    }
    return { node: panel, focus: () => setTimeout(() => { search.render(); search.input.focus(); }) };
  }

  // ---- the diary ---------------------------------------------------------------------------
  /** As a day column in Days: a plate, its title, then each meal's name in the accent over its rows. */
  function diary() {
    const box = h("div", { class: "card diary" });
    const total = Math.round(Cal.sum(D.entries, "kcal"));
    box.append(h("div", { class: "row diary-head" },
      h("h2", { class: "h-card", text: "Eaten" }),
      D.entries.length ? h("span", { class: "muted small", text: `${total} kcal` }) : null,
      h("span", { class: "grow" }),
      copyMenu(),
      D.adding ? h("button", { class: "btn btn-sm", text: "Done", onclick: closeAdd })
        : h("button", { class: "btn btn-primary btn-sm", title: "Search foods, recipes and sets (/)", onclick: openAdd }, CalUI.icon("plus"), "Log food")));
    if (D.adding) box.append(D.food.node);
    if (!D.entries.length) {
      box.append(h("div", { class: "muted pad", text: "Nothing logged for this day yet. Press “Log food”: it finds foods, recipes and your sets." }));
      return box;
    }
    for (const meal of [...Cal.MEALS.map((m) => m[0]), ""]) {
      const list = D.entries.filter((e) => (meal ? e.meal === meal : !Cal.MEALS.some((m) => m[0] === e.meal)));
      if (!list.length) continue;
      box.append(h("div", { class: "cat" },
        h("span", { class: "grow", text: Cal.mealName(meal) }),
        h("button", { class: "link cat-tool", title: "Make a set of this meal, to log it again with one press", onclick: () => saveAsSet(meal, list) }, "Save as set"),
        h("span", { class: "count", text: `${Math.round(Cal.sum(list, "kcal"))} kcal` })));
      box.append(...Cal.groupRows(list).map(entryRow));
    }
    return box;
  }

  /** A meal as it was logged becomes a new set, opened in the Library to name and save. */
  function saveAsSet(meal, list) {
    const items = list.filter((e) => e.food && S.foodByKey(e.food) && e.grams > 0).map((e) => ({ food: e.food, g: e.grams }));
    if (!items.length) return CalUI.toast("Nothing in this meal comes from the food base");
    CalPresets.create({ name: "", meal: meal || "", cooked: null, items });
  }

  /** "Copy from yesterday": the whole day, or one meal of it. */
  function copyMenu() {
    const from = Cal.shift(App.day, -1);
    const copy = (meal) => CalUI.safe(async () => {
      const src = (await S.readDay(from)).filter((e) => !meal || e.meal === meal);
      if (!src.length) return CalUI.toast("Nothing to copy from yesterday");
      const shift = Cal.epochDay(App.day) - Cal.epochDay(from);
      const copies = src.map((e) => ({ ...e, id: S.newId(), at: (e.at || 0) + shift * 86400000 }));
      const before = D.entries.slice();
      await App.addEntries(App.day, copies);
      CalUI.toast(`Copied ${copies.length} entries`, "Undo", async () => { D.entries = before; await save(); paint(); });
    });
    const item = (label, meal) => h("button", { class: "menu-item", text: label, onclick: (e) => { e.target.closest("details").removeAttribute("open"); copy(meal)(); } });
    const pop = h("div", { class: "menu-pop" }, item("Whole day", null), ...Cal.MEALS.map((m) => item(Cal.mealName(m[0]), m[0])));
    return h("details", { class: "menu", title: `Adds yesterday's entries (${CalUI.dayLabel(from)}) to this day` },
      h("summary", { class: "btn btn-sm btn-ghost" }, CalUI.icon("copy"), "Copy from yesterday", CalUI.icon("chevronDown")), pop);
  }

  /** Takes `items` out of the day (a whole row, or one ingredient of a dish), with Undo. */
  function removeButton(label, items) {
    return CalUI.iconButton("close", `Delete ${label}`, CalUI.safe(async () => {
      const before = D.entries.slice();
      D.entries = D.entries.filter((e) => !items.includes(e));
      await save();
      paint();
      CalUI.toast(`Deleted ${label}`, "Undo", async () => { D.entries = before; await save(); paint(); });
    }), "danger");
  }

  /** The grams of an entry as a button that turns into a field; the kcal and macros follow. The
   *  entry is a snapshot of the day: the dish in the Library is never touched from here. */
  function amountButton(e) {
    const amount = h("button", { class: "amount", title: "Change the amount", text: `${Cal.r1(e.grams)} g` });
    amount.addEventListener("click", () => {
      const input = CalUI.numInput(e.grams, { class: "input w-20 small-input", "aria-label": `Grams of ${e.name}` });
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
    return amount;
  }

  const rowKey = (row) => row.group || row.items[0].id;

  /** Opens a logged food or dish for editing: a draft of its grams and meal, applied on Save. */
  function openEdit(row) {
    D.edit = { key: rowKey(row), name: row.name, meal: row.items[0].meal, orig: row.items.slice(), items: row.items.map((e) => ({ e, g: e.grams })) };
    paint();
  }

  /** What an entry becomes at `g` grams: its snapshot scaled from the logged amount. */
  const scaledKcal = (it) => (it.g > 0 ? (it.e.kcal * it.g) / it.e.grams : 0);

  /** The editor of one logged food or dish, in place of its row: change the grams of any
   *  ingredient, take one out, say which meal it was. It changes this entry of the day only:
   *  the food or the Library recipe it came from is not touched. */
  function entryEditor() {
    const ed = D.edit;
    const total = h("span", { class: "muted small" });
    const list = h("div", { class: "items" });
    const live = () => { total.textContent = `${Math.round(ed.items.reduce((n, it) => n + scaledKcal(it), 0))} kcal`; };
    const meals = h("div", { class: "seg", role: "group", "aria-label": "Meal" }, Cal.MEALS.map(([id, name]) =>
      h("button", { type: "button", "data-meal": id, "aria-pressed": String(ed.meal === id), text: name, onclick: () => { ed.meal = id; for (const b of meals.children) b.setAttribute("aria-pressed", String(b.dataset.meal === id)); } })));
    const renderItems = () => {
      list.replaceChildren(...ed.items.map((it, i) => {
        const g = CalUI.numInput(it.g, { class: "input icol", "aria-label": `Grams of ${it.e.name}` });
        const kc = h("span", { class: "icol muted", text: String(Math.round(scaledKcal(it))) });
        g.addEventListener("input", () => { it.g = Cal.typed(g.value); kc.textContent = String(Math.round(scaledKcal(it))); live(); });
        return h("div", { class: "irow" }, h("span", { class: "grow name", text: it.e.name }), g, h("span", { class: "muted small" }, "g"), kc, h("span", { class: "ix" }, CalUI.iconButton("close", `Remove ${it.e.name}`, () => { ed.items.splice(i, 1); renderItems(); }, "danger")));
      }));
      if (!ed.items.length) list.append(h("div", { class: "muted small pad", text: "Nothing left: saving removes it from the day." }));
      live();
    };
    const cancel = () => { D.edit = null; paint(); };
    const apply = CalUI.safe(async () => {
      if (ed.items.some((it) => !(it.g > 0))) return CalUI.error(new Error("Every ingredient needs its grams (or remove it)"));
      const before = JSON.parse(JSON.stringify(D.entries));
      const kept = new Set(ed.items.map((it) => it.e));
      D.entries = D.entries.filter((e) => !ed.orig.includes(e) || kept.has(e));
      for (const it of ed.items) {
        const e = it.e;
        if (it.g !== e.grams) {
          const k = it.g / e.grams;
          for (const key of ["kcal", "p", "f", "c", "fiber", "sugar", "salt"]) if (e[key] !== undefined) e[key] = key === "kcal" ? Math.round(e[key] * k) : Cal.r1(e[key] * k);
          e.grams = Cal.r1(it.g);
        }
        e.meal = ed.meal;
      }
      D.edit = null;
      await save();
      paint();
      CalUI.toast(`Saved ${ed.name}`, "Undo", async () => { D.entries = before; await save(); paint(); });
    });
    renderItems();
    const box = h("div", { class: "item entry-edit" },
      h("div", { class: "row" }, h("strong", { class: "grow name", text: ed.name }), total),
      h("div", { class: "row" }, h("span", { class: "muted small", text: "Meal" }), meals),
      list,
      h("div", { class: "shint", text: "Changes this entry only: the food or recipe it came from stays as it is." }),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Save", onclick: apply }), h("button", { class: "btn", text: "Cancel", onclick: cancel })));
    box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") cancel(); });
    return box;
  }

  function entryRow(row) {
    if (D.edit && D.edit.key === rowKey(row)) return entryEditor();
    const kcal = Math.round(Cal.sum(row.items, "kcal"));
    const one = row.items.length === 1 && !row.items[0].group;
    const tools = h("span", { class: "tools" }, CalUI.iconButton("pencil", `Edit ${row.name}`, () => openEdit(row)), removeButton(row.name, row.items));
    const open = (extra) => h("button", { class: "open grow", type: "button", title: "Edit", onclick: () => openEdit(row) }, h("span", { class: "row" }, h("span", { class: "name", text: row.name }), extra));
    if (one) {
      return h("div", { class: "item" }, h("div", { class: "row" }, open(null), amountButton(row.items[0]), h("span", { class: "kcal", text: `${kcal} kcal` }), tools));
    }
    // a dish: pressing it opens the editor with its ingredients
    return h("div", { class: "item" }, h("div", { class: "row" }, open(h("span", { class: "muted small", text: `${row.items.length} items` })), h("span", { class: "kcal", text: `${kcal} kcal` }), tools));
  }

  // ---- the page ---------------------------------------------------------------------------
  function paint() {
    if (App.section === "settings") return CalSettings.show();
    if (!D.food) D.food = buildFoodCard();
    root().replaceChildren(...[dayNav(), checklist(), summary(), diary()].filter(Boolean));
  }

  // keys: ← → step the day, / opens the food search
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
