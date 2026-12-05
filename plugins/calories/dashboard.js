"use strict";
// Calories > Dashboard: one day at a glance (calories, day parts, macros, water,
// weight), the buttons that add to it, and the day's diary.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const D = { entries: [], panel: null, phrase: null, settingsOpen: false };

  const root = () => document.getElementById("dashboard");

  const kg = (n) => `${Cal.r1(n)} kg`;
  const goalOf = () => S.settings.goal;
  const heightOf = () => (S.settings.wizard ? S.settings.wizard.height : null);
  const weightNow = () => (S.latestWeight() ? S.latestWeight().kg : S.settings.wizard ? S.settings.wizard.weight : null);

  // ---- loading and saving the day -------------------------------------------
  async function load() {
    D.entries = await S.readDay(App.day);
  }
  async function save() {
    await S.writeDay(App.day, D.entries);
  }
  async function refresh() {
    await load();
    paint();
  }

  /** Adds entries to the day shown (backfilling another day gets that day at the current time). */
  App.addEntries = async (day, entries) => {
    const list = day === App.day ? D.entries : await S.readDay(day);
    list.push(...entries);
    await S.writeDay(day, list);
    if (day === App.day) D.entries = list;
    for (const e of entries) if (e.food) S.settings.usage = { ...S.settings.usage, [e.food]: ((S.settings.usage || {})[e.food] || 0) + 1 };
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

  // ---- the summary --------------------------------------------------------------
  function partTotals(entries) {
    const t = { morning: 0, day: 0, evening: 0 };
    for (const e of entries) t[Cal.partOf(e, S.settings.bounds)] += Cal.num(e.kcal);
    return t;
  }

  function summary() {
    const goal = goalOf();
    const total = Cal.sum(D.entries, "kcal");
    if (!goal) {
      return h(
        "div",
        { class: "card" },
        h("div", { class: "title", text: "Set your daily goal" }),
        h("div", { class: "muted", text: `${U_kcal(total)} eaten. Tell the plugin your body stats and plan and it works out the daily calories, protein, fat and carbs. Or type your own.` }),
        h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Calculate my goal", onclick: () => openSettings(true) }), h("span", { class: "muted small", text: "Everything below fills in once there is a goal." })),
      );
    }
    const today = App.day === Cal.today();
    const now = Cal.minuteOfDay(new Date());
    const band = Cal.calorieOverBand(total, goal.kcal, goal.maintenance);
    const left = Math.round(goal.kcal - total);
    const tone = U_tone(band);

    const parts = partTotals(D.entries);
    const budgets = Cal.dayPartBudgets(goal.kcal, S.settings.shares, parts, today ? now : 24 * 60, S.settings.bounds, today);
    const currentPart = today ? Cal.partNow(now, S.settings.bounds) : null;
    const dayOver = left < 0;
    const bands = {};
    for (const [p] of Cal.PARTS) bands[p] = Cal.dayPartBand(Math.round(parts[p]), budgets[p].target, S.settings.amber, dayOver);

    const card = h("div", { class: "card" });
    card.append(
      h(
        "div",
        { class: "row headline" },
        h("span", { class: "big " + tone, text: String(Math.round(total)) }),
        h("span", { class: "muted", text: `/ ${goal.kcal} kcal` }),
        h("span", { class: "grow" }),
        h("span", { class: tone, text: left >= 0 ? `${left} kcal left` : `${-left} kcal over` }),
      ),
      CalUI.bar(total / goal.kcal, CalUI.color(tone), "var(--hy-surface-alt)"),
    );

    const micro = microLine();
    if (micro) card.append(micro);
    card.append(weightLine());

    // day parts
    const seg = h("div", { class: "parts" });
    for (const [p, label] of Cal.PARTS) {
      const b = budgets[p];
      const c = Math.round(parts[p]);
      const isCur = p === currentPart;
      const effLeft = Math.min(b.target - c, left);
      const text =
        isCur && c <= b.target && effLeft > 0
          ? `${effLeft} left`
          : b.carriedIn !== 0
            ? `${c} / ${b.base}${b.carriedIn > 0 ? "+" : ""}${b.carriedIn}`
            : `${c} / ${b.target}`;
      const cls = U_tone(bands[p]);
      seg.append(
        h(
          "div",
          { class: "part", style: `flex:${Cal.shareOf(S.settings.shares, p)}` },
          CalUI.bar(b.target > 0 ? parts[p] / b.target : 0, CalUI.color(cls)),
          h("div", { class: "small " + (isCur ? "ok strong" : ""), text: label }),
          h("div", { class: "small " + (cls || "muted") + (isCur ? " strong" : ""), text }),
        ),
      );
    }
    card.append(seg);

    const coach = coachLine(total, goal, bands);
    if (coach) card.append(coach);

    // macros and water
    const tol = S.settings.tol;
    const bars = h("div", { class: "macros" });
    for (const [key, label, target, tl] of [["p", "P", goal.p, tol.p], ["f", "F", goal.f, tol.f], ["c", "C", goal.c, tol.c]]) {
      if (!target) continue;
      const got = Cal.sum(D.entries, key);
      const st = Cal.macroState(got, target, tl);
      bars.append(macroRow(label, st.progress, got, target, st.over ? "warn" : "", st.over ? "⚠" : st.reached ? "✓" : ""));
    }
    const wt = S.settings.water;
    const wTarget = Cal.waterTarget(weightNow() || 0, wt.mlPerKg, wt.food);
    const wTotal = S.water[App.day] || 0;
    const wBand = Cal.waterBand(wTotal, wTarget, wt.amber, wt.red);
    const wTone = wBand === "red" ? "bad" : wBand === "amber" ? "warn" : "";
    bars.append(macroRow("W", wTotal / wTarget, wTotal, wTarget, wTone, wBand !== "within" ? "⚠" : wTotal >= wTarget ? "✓" : "", wTone ? CalUI.color(wTone) : "#4a90d9", "ml"));
    card.append(bars);
    return card;
  }

  const U_kcal = (n) => `${Math.round(n)} kcal`;
  const U_tone = (b) => CalUI.tone[b] || "";

  function macroRow(label, progress, got, target, tone, mark, color, unit) {
    return h(
      "div",
      { class: "macro" },
      h("span", { class: "small macro-label", text: label }),
      CalUI.bar(progress, color || CalUI.color(tone)),
      h("span", { class: "macro-mark " + tone, text: mark }),
      h("span", { class: "small macro-fig " + (tone || "muted"), text: `${Math.round(got)}/${target}${unit ? " " + unit : " g"}` }),
    );
  }

  function microLine() {
    const spans = [];
    for (const [key, label, limit, tol] of Cal.MICRO) {
      const have = D.entries.filter((e) => e[key] !== undefined && e[key] !== null);
      if (!have.length) continue;
      const g = Cal.sum(have, key);
      const band = Cal.microBand(g, limit, S.settings.micro ? S.settings.micro[key] : tol);
      const text = key === "salt" ? Cal.r1(g) : Math.round(g);
      spans.push(h("span", { class: band === "within" ? "" : band === "over" ? "warn" : "bad", text: `${label} ${text} g` }));
    }
    if (!spans.length) return null;
    return h("div", { class: "row small muted micro" }, ...spans.flatMap((s, i) => (i ? [" · ", s] : [s])));
  }

  function weightLine() {
    const w = S.weightOn(App.day);
    if (w === undefined) return h("div", { class: "small muted", text: "Weight: —" });
    const height = heightOf();
    let cls = "muted";
    if (height) {
      const band = Cal.bmiBand(Cal.bmi(w, height), S.settings.athletic);
      cls = band === "normal" ? "ok" : band === "obese" ? "bad" : "warn";
    }
    return h("div", { class: "small " + cls, text: `Weight: ${kg(w)}` });
  }

  function coachLine(total, goal, bands) {
    const tone = S.settings.coach;
    if (tone === "off") return null;
    const mood = total > goal.kcal ? "over" : Object.values(bands).some((b) => b === "medium" || b === "large") ? "warn" : !D.entries.length ? "empty" : "ok";
    const key = `${App.day}|${mood}|${tone}`;
    if (!D.phrase || D.phrase.key !== key) {
      const lang = App.locale.startsWith("ru") ? "ru" : "en";
      const pool = ((window.CalCoach[lang] || {})[tone] || {})[mood] || [];
      D.phrase = { key, text: pool.length ? pool[Math.floor(Math.random() * pool.length)] : "" };
    }
    if (!D.phrase.text) return null;
    return h("div", { class: "small coach " + (mood === "over" ? "bad" : mood === "warn" ? "warn" : "muted"), text: D.phrase.text });
  }

  // ---- the three adders -------------------------------------------------------------
  function actions() {
    const btn = (id, label, primary) =>
      h("button", { class: "btn " + (primary ? "btn-primary" : ""), text: label, "aria-pressed": D.panel === id ? "true" : "false", onclick: () => { D.panel = D.panel === id ? null : id; paint(); } });
    return h("div", { class: "row" }, btn("food", "+ Log food", true), btn("weight", "Log weight"), btn("water", "Log water"));
  }

  function panel() {
    if (D.panel === "food") return foodPanel();
    if (D.panel === "weight") return weightPanel();
    if (D.panel === "water") return waterPanel();
    return null;
  }

  function foodPanel() {
    let picked = null;
    let meal = Cal.mealAt(Cal.minuteOfDay(new Date()));
    const box = h("div", { class: "card" });
    const detail = h("div", { class: "row" });
    const search = CalUI.foodSearch(pick, { usage: S.settings.usage || {} });
    function pick(f) {
      picked = f;
      renderDetail();
    }
    function renderDetail() {
      if (!picked) return detail.replaceChildren();
      const grams = CalUI.numInput(picked.serving || 100, { class: "input w-20", "aria-label": "Grams" });
      const add = CalUI.safe(async () => {
        const g = Cal.typed(grams.value);
        if (!(g > 0)) return CalUI.error(new Error("Type the grams eaten"));
        await App.addEntries(App.day, [{ id: S.newId(), food: picked.key, ...Cal.entryOf(picked, g, meal, App.atFor(App.day)) }]);
        picked = null;
        search.input.value = "";
        search.render();
        renderDetail();
        search.input.focus();
      });
      grams.addEventListener("keydown", (e) => e.key === "Enter" && add());
      detail.replaceChildren(
        h("strong", { class: "grow", text: picked.name }),
        grams,
        h("span", { class: "muted", text: "g" }),
        CalUI.select(Cal.MEALS, meal, (v) => (meal = v), "w-28"),
        h("button", { class: "btn btn-primary", text: "Add", onclick: add }),
      );
      grams.focus();
      grams.select();
    }
    box.append(h("div", { class: "title", text: `Add food to ${CalUI.dayLabel(App.day)}` }), h("div", { class: "row" }, search.input), detail, search.list);
    setTimeout(() => search.input.focus());
    return box;
  }

  function weightPanel() {
    const cur = S.weightOn(App.day) || (S.latestWeight() || {}).kg || "";
    const input = CalUI.numInput(cur, { class: "input w-24", "aria-label": "Weight in kg" });
    const save = CalUI.safe(async () => {
      const v = Cal.typed(input.value);
      if (!(v >= 20 && v <= 400)) return CalUI.error(new Error("Weight in kg, 20 to 400"));
      await S.setWeight(App.day, Cal.r1(v));
      D.panel = null;
      paint();
    });
    input.addEventListener("keydown", (e) => e.key === "Enter" && save());
    setTimeout(() => { input.focus(); input.select(); });
    return h("div", { class: "card" }, h("div", { class: "title", text: `Weight on ${CalUI.dayLabel(App.day)}` }), h("div", { class: "row" }, input, h("span", { class: "muted", text: "kg" }), h("button", { class: "btn btn-primary", text: "Save", onclick: save })));
  }

  function waterPanel() {
    const total = S.water[App.day] || 0;
    const set = CalUI.safe(async (ml) => {
      await S.setWater(App.day, Math.max(ml, 0));
      paint();
    });
    const custom = CalUI.numInput("", { class: "input w-24", placeholder: "ml", "aria-label": "Milliliters" });
    return h(
      "div",
      { class: "card" },
      h("div", { class: "title", text: `Water on ${CalUI.dayLabel(App.day)}: ${total} ml` }),
      h("div", { class: "row" }, ...[150, 250, 330, 500].map((ml) => h("button", { class: "btn", text: `+${ml}`, onclick: () => set(total + ml) })), custom, h("button", { class: "btn", text: "Add", onclick: () => { const v = Cal.typed(custom.value); if (v > 0) set(total + v); } }), h("span", { class: "grow" }), h("button", { class: "btn btn-danger", text: "−250", onclick: () => set(total - 250) }), h("button", { class: "btn btn-danger", text: "Reset", onclick: () => set(0) })),
    );
  }

  // ---- the diary ---------------------------------------------------------------------
  function diary() {
    const box = h("div", { class: "diary" });
    const total = Cal.sum(D.entries, "kcal");
    box.append(h("div", { class: "row" }, h("h3", { class: "title grow", text: "Eaten" }), copyButton(null)));
    if (!D.entries.length) {
      box.append(h("div", { class: "muted", text: "Nothing logged for this day yet. Press “+ Log food”, or pick a preset on the Presets tab." }));
      return box;
    }
    const sections = [...Cal.MEALS.map((m) => m[0]), ""];
    for (const meal of sections) {
      const list = D.entries.filter((e) => (meal ? e.meal === meal : !Cal.MEALS.some((m) => m[0] === e.meal)));
      if (!list.length) continue;
      box.append(
        h("div", { class: "row meal-head" }, h("span", { class: "title grow", text: `${Cal.mealName(meal)} · ${Math.round(Cal.sum(list, "kcal"))} kcal` }), meal ? copyButton(meal) : null),
        ...Cal.groupRows(list).map(entryRow),
      );
    }
    box.append(h("div", { class: "muted small total", text: `Total ${Math.round(total)} kcal · P ${Cal.r1(Cal.sum(D.entries, "p"))} · F ${Cal.r1(Cal.sum(D.entries, "f"))} · C ${Cal.r1(Cal.sum(D.entries, "c"))} g` }));
    return box;
  }

  function copyButton(meal) {
    const from = Cal.shift(App.day, -1);
    return h("button", {
      class: "btn btn-sm",
      text: meal ? "Copy from yesterday" : "Copy all from yesterday",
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

  function entryRow(row) {
    const one = row.items.length === 1 && !row.items[0].group;
    const kcal = Math.round(Cal.sum(row.items, "kcal"));
    const el = h("div", { class: "entry" });
    const remove = h("button", {
      class: "btn btn-sm btn-danger", text: "✕", title: "Delete",
      onclick: CalUI.safe(async () => {
        const before = D.entries.slice();
        D.entries = D.entries.filter((e) => !row.items.includes(e));
        await save();
        paint();
        CalUI.toast(`Deleted ${row.name}`, "Undo", async () => { D.entries = before; await save(); paint(); });
      }),
    });
    if (one) {
      const e = row.items[0];
      const grams = CalUI.numInput(e.grams, { class: "input w-20 small-input", "aria-label": `Grams of ${e.name}` });
      const resize = CalUI.safe(async () => {
        const g = Cal.typed(grams.value);
        if (!(g > 0) || g === e.grams) return (grams.value = e.grams);
        const k = g / e.grams;
        for (const key of ["kcal", "p", "f", "c", "fiber", "sugar", "salt"]) if (e[key] !== undefined) e[key] = key === "kcal" ? Math.round(e[key] * k) : Cal.r1(e[key] * k);
        e.grams = Cal.r1(g);
        await save();
        paint();
      });
      grams.addEventListener("change", resize);
      el.append(h("span", { class: "grow name", text: e.name }), grams, h("span", { class: "muted small", text: "g" }), h("span", { class: "kcal", text: `${kcal} kcal` }), remove);
    } else {
      const head = h("div", { class: "row" }, h("span", { class: "grow name", text: `${row.name} (${row.items.length})` }), h("span", { class: "kcal", text: `${kcal} kcal` }), remove);
      const body = h("div", { class: "sub", hidden: true }, row.items.map((e) => h("div", { class: "row small muted", text: `${e.name} · ${Math.round(e.grams)} g · ${e.kcal} kcal` })));
      head.querySelector(".name").addEventListener("click", () => (body.hidden = !body.hidden));
      head.querySelector(".name").classList.add("clickable");
      el.append(head, body);
    }
    return el;
  }

  // ---- goal and preferences -----------------------------------------------------------
  function openSettings(on) {
    D.settingsOpen = on;
    paint();
    if (on) setTimeout(() => document.getElementById("goal-card") && document.getElementById("goal-card").scrollIntoView({ block: "center" }));
  }

  function settingsCard() {
    const goal = goalOf();
    const box = h("details", { class: "card", id: "goal-card", open: D.settingsOpen, ontoggle: (e) => (D.settingsOpen = e.target.open) });
    box.append(h("summary", { class: "title", text: "Goal and preferences" }));
    box.append(wizardForm(), goalForm(), prefsForm());
    return box;
  }

  function field(label, input, hint) {
    return h("label", { class: "field" }, h("span", { class: "small muted", text: label }), input, hint ? h("span", { class: "small muted", text: hint }) : null);
  }

  function wizardForm() {
    const w = { male: false, age: "", height: "", weight: weightNow() || "", work: "SEDENTARY", exercise: "NONE", plan: "MAINTAIN", ...(S.settings.wizard || {}) };
    if (S.latestWeight()) w.weight = S.latestWeight().kg;
    const split = { ...S.settings.split };
    const out = h("div", { class: "muted small" });
    const age = CalUI.numInput(w.age, { class: "input w-24" });
    const height = CalUI.numInput(w.height, { class: "input w-24" });
    const weight = CalUI.numInput(w.weight, { class: "input w-24" });
    const read = () => ({ male: w.male, age: Cal.typed(age.value), height: Cal.typed(height.value), weight: Cal.typed(weight.value), work: w.work, exercise: w.exercise, plan: w.plan });
    const calc = () => {
      const r = Cal.wizardResult(read());
      out.className = "small " + (r ? "" : "muted");
      out.textContent = r ? `Resting ${r.bmr} kcal · maintenance ${r.tdee} kcal · goal ${r.target} kcal${r.raisedToMinimum ? " (raised to the safe minimum)" : ""}` : "Fill in age (10-100), height (cm) and weight (kg) to see the numbers.";
      return r;
    };
    [age, height, weight].forEach((i) => i.addEventListener("input", calc));
    const apply = CalUI.safe(async () => {
      const r = calc();
      if (!r) return CalUI.error(new Error("Age, height and weight are not valid yet"));
      const grams = Cal.splitGrams(split, r.target);
      const old = goalOf() || {};
      S.settings.goal = { kcal: r.target, ...grams, weightTarget: old.weightTarget || null, maintenance: r.tdee };
      S.settings.wizard = { ...read(), age: Math.trunc(read().age) };
      S.settings.split = split;
      await S.saveSettings();
      CalUI.toast("Goal saved");
      paint();
    });
    const sel = (opts, key, cls) => CalUI.select(opts.map((o) => [o[0], o[1]]), w[key], (v) => { w[key] = v; calc(); }, cls);
    const splitSel = CalUI.select(Cal.SPLITS.map((s, i) => [String(i), `Protein ${s.protein}% · fat ${s.fat}% · carbs ${100 - s.protein - s.fat}%`]), String(Math.max(Cal.SPLITS.findIndex((s) => s.protein === split.protein && s.fat === split.fat), 0)), (v) => Object.assign(split, Cal.SPLITS[+v]));
    const drift = S.settings.wizard && S.latestWeight() && Math.abs(S.latestWeight().kg - S.settings.wizard.weight) >= 2;
    const box = h(
      "div",
      { class: "settings-group" },
      h("div", { class: "title", text: "Work it out for me" }),
      drift ? h("div", { class: "small warn", text: `Your weight changed from ${kg(S.settings.wizard.weight)} to ${kg(S.latestWeight().kg)} since the goal was calculated. Recalculate below.` }) : null,
      h("div", { class: "grid" },
        field("Sex", CalUI.select([["f", "Female"], ["m", "Male"]], w.male ? "m" : "f", (v) => { w.male = v === "m"; calc(); })),
        field("Age", age), field("Height, cm", height), field("Weight, kg", weight),
        field("Work", sel(Cal.WORK, "work")), field("Exercise", sel(Cal.EXERCISE, "exercise")),
        field("Plan", sel(Cal.PLANS, "plan")), field("Protein / fat / carbs", splitSel)),
      out,
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Use as my goal", onclick: apply })),
    );
    calc();
    return box;
  }

  function goalForm() {
    const g = goalOf() || { kcal: "", p: "", f: "", c: "", weightTarget: "", maintenance: "" };
    const fields = {
      kcal: CalUI.numInput(g.kcal, { class: "input w-24" }),
      p: CalUI.numInput(g.p, { class: "input w-24" }),
      f: CalUI.numInput(g.f, { class: "input w-24" }),
      c: CalUI.numInput(g.c, { class: "input w-24" }),
      weightTarget: CalUI.numInput(g.weightTarget || "", { class: "input w-24" }),
      maintenance: CalUI.numInput(g.maintenance || "", { class: "input w-24" }),
    };
    const save = CalUI.safe(async () => {
      const v = Object.fromEntries(Object.entries(fields).map(([k, i]) => [k, Cal.typed(i.value)]));
      if (![v.kcal, v.p, v.f, v.c].every((n) => n > 0)) return CalUI.error(new Error("Calories, protein, fat and carbs need positive numbers"));
      S.settings.goal = { kcal: Math.round(v.kcal), p: Math.round(v.p), f: Math.round(v.f), c: Math.round(v.c), weightTarget: v.weightTarget > 0 ? Cal.r1(v.weightTarget) : null, maintenance: v.maintenance > 0 ? Math.round(v.maintenance) : null };
      await S.saveSettings();
      CalUI.toast("Goal saved");
      paint();
    });
    const quick = () => {
      const kcal = Cal.typed(fields.kcal.value);
      if (!(kcal > 0)) return;
      const gr = Cal.splitGrams(S.settings.split, kcal);
      fields.p.value = gr.p; fields.f.value = gr.f; fields.c.value = gr.c;
    };
    return h("div", { class: "settings-group" },
      h("div", { class: "title", text: "Or type it yourself" }),
      h("div", { class: "grid" }, field("Calories", fields.kcal), field("Protein, g", fields.p), field("Fat, g", fields.f), field("Carbs, g", fields.c), field("Target weight, kg", fields.weightTarget, "optional"), field("Maintenance, kcal", fields.maintenance, "optional; the red line in Charts")),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Save goal", onclick: save }), h("button", { class: "btn", text: "Split calories into P / F / C", onclick: quick })));
  }

  function prefsForm() {
    const s = S.settings;
    const save = CalUI.safe(async () => { await S.saveSettings(); paint(); });
    const num = (get, set, attrs) => {
      const i = CalUI.numInput(get(), { class: "input w-24", ...attrs });
      i.addEventListener("change", CalUI.safe(async () => { const v = Cal.typed(i.value); if (v >= 0) set(v); await S.saveSettings(); paint(); }));
      return i;
    };
    const time = (key) => {
      const i = h("input", { class: "input", type: "time", value: `${String(Math.floor(s.bounds[key] / 60)).padStart(2, "0")}:${String(s.bounds[key] % 60).padStart(2, "0")}` });
      i.addEventListener("change", CalUI.safe(async () => { const [hh, mm] = i.value.split(":").map(Number); if (Number.isFinite(hh)) s.bounds[key] = hh * 60 + mm; if (s.bounds.dayEnd <= s.bounds.morningEnd) s.bounds.dayEnd = s.bounds.morningEnd + 60; await save(); }));
      return i;
    };
    const shares = () => {
      const m = num(() => s.shares.morning, (v) => (s.shares = Cal.sanitizeShares(v, s.shares.day)));
      const d = num(() => s.shares.day, (v) => (s.shares = Cal.sanitizeShares(s.shares.morning, v)));
      return [field("Morning, %", m), field("Day, %", d), field("Evening, %", h("div", { class: "input static", text: String(100 - s.shares.morning - s.shares.day) }))];
    };
    return h("div", { class: "settings-group" },
      h("div", { class: "title", text: "Preferences" }),
      h("div", { class: "grid" },
        field("Coach", CalUI.select([["off", "Off"], ["gentle", "Gentle"], ["snarky", "Snarky"], ["brutal", "Brutal"]], s.coach, async (v) => { s.coach = v; await save(); })),
        ...shares(),
        field("Morning ends", time("morningEnd")), field("Day ends", time("dayEnd")),
        field("Day-part slack, %", num(() => s.amber, (v) => (s.amber = Math.min(v, 100))), "amber past this"),
        field("Protein over, %", num(() => s.tol.p, (v) => (s.tol.p = Math.min(v, 100)))), field("Fat over, %", num(() => s.tol.f, (v) => (s.tol.f = Math.min(v, 100)))), field("Carbs over, %", num(() => s.tol.c, (v) => (s.tol.c = Math.min(v, 100)))),
        field("Water, ml per kg", num(() => s.water.mlPerKg, (v) => (s.water.mlPerKg = Math.min(Math.max(v, 15), 60)))), field("Water from food, %", num(() => s.water.food, (v) => (s.water.food = Math.min(v, 50)))),
        field("Athletic BMI bands", CalUI.select([["0", "Off"], ["1", "On"]], s.athletic ? "1" : "0", async (v) => { s.athletic = v === "1"; await save(); }), "wider overweight bands")),
    );
  }

  // ---- the page ---------------------------------------------------------------------------
  function dayNav() {
    return h("div", { class: "row daynav" },
      h("button", { class: "btn", text: "◀", "aria-label": "Previous day", onclick: () => App.setDay(Cal.shift(App.day, -1)) }),
      h("div", { class: "title grow center", text: CalUI.dayLabel(App.day) }),
      h("button", { class: "btn", text: "▶", "aria-label": "Next day", onclick: () => App.setDay(Cal.shift(App.day, 1)) }),
      App.day !== Cal.today() ? h("button", { class: "btn", text: "Today", onclick: () => App.setDay(Cal.today()) }) : null,
    );
  }

  function paint() {
    root().replaceChildren(dayNav(), summary(), actions(), panel(), diary(), settingsCard());
  }

  window.CalDashboard = { show: refresh, repaint: paint };
})();
