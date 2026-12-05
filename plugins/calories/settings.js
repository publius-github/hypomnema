"use strict";
// Calories > Settings: the daily goal (worked out from your body or typed in)
// and the preferences that shape the Dashboard.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const ST = { manualOpen: false };
  const root = () => document.getElementById("settings");
  const kg = (n) => `${Cal.r1(n)} kg`;
  const goalOf = () => S.settings.goal;

  const field = (label, input, hint) =>
    h("label", { class: "field" }, h("span", { class: "small muted", text: label }), input, hint ? h("span", { class: "small muted", text: hint }) : null);

  const section = (title, hint, ...kids) =>
    h("div", { class: "card" }, h("div", null, h("h3", { class: "title", text: title }), hint ? h("div", { class: "muted small", text: hint }) : null), ...kids);

  /** A numeric preference that saves when it is left. */
  function pref(get, set, min, max) {
    const i = CalUI.numInput(get(), { class: "input" });
    i.addEventListener("change", CalUI.safe(async () => {
      const v = Cal.typed(i.value);
      if (Number.isFinite(v)) set(Math.min(Math.max(v, min), max));
      await S.saveSettings();
      paint();
    }));
    return i;
  }

  // ---- the goal ------------------------------------------------------------------------
  function goalSummary() {
    const g = goalOf();
    return h("div", { class: "goal-now " + (g ? "" : "muted"), text: g ? `Now: ${g.kcal} kcal · protein ${g.p} g · fat ${g.f} g · carbs ${g.c} g${g.weightTarget ? ` · target ${g.weightTarget} kg` : ""}` : "No goal yet. Fill in the form below and press “Use as my goal”." });
  }

  function wizardForm() {
    const w = { male: false, age: "", height: "", weight: "", work: "SEDENTARY", exercise: "NONE", plan: "MAINTAIN", ...(S.settings.wizard || {}) };
    if (S.latestWeight()) w.weight = S.latestWeight().kg;
    const split = { ...S.settings.split };
    const out = h("div", { class: "small" });
    const age = CalUI.numInput(w.age, { class: "input" });
    const height = CalUI.numInput(w.height, { class: "input" });
    const weight = CalUI.numInput(w.weight, { class: "input" });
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
      const old = goalOf() || {};
      S.settings.goal = { kcal: r.target, ...Cal.splitGrams(split, r.target), weightTarget: old.weightTarget || null, maintenance: r.tdee };
      S.settings.wizard = { ...read(), age: Math.trunc(read().age) };
      S.settings.split = split;
      await S.saveSettings();
      CalUI.toast("Goal saved");
      paint();
    });
    const sel = (opts, key) => CalUI.select(opts.map((o) => [o[0], o[1]]), w[key], (v) => { w[key] = v; calc(); });
    const splitIndex = Math.max(Cal.SPLITS.findIndex((x) => x.protein === split.protein && x.fat === split.fat), 0);
    const splitSel = CalUI.select(Cal.SPLITS.map((x, i) => [String(i), `Protein ${x.protein}% · fat ${x.fat}% · carbs ${100 - x.protein - x.fat}%`]), String(splitIndex), (v) => Object.assign(split, Cal.SPLITS[+v]));
    const drift = S.settings.wizard && S.latestWeight() && Math.abs(S.latestWeight().kg - S.settings.wizard.weight) >= 2;
    const box = h("div", { class: "stack-sm" },
      h("div", { class: "title", text: "Work it out for me" }),
      drift ? h("div", { class: "small warn", text: `Your weight went from ${kg(S.settings.wizard.weight)} to ${kg(S.latestWeight().kg)} since the goal was calculated. Recalculate.` }) : null,
      h("div", { class: "grid" },
        field("Sex", CalUI.select([["f", "Female"], ["m", "Male"]], w.male ? "m" : "f", (v) => { w.male = v === "m"; calc(); })),
        field("Age", age), field("Height, cm", height), field("Weight, kg", weight),
        field("Work", sel(Cal.WORK, "work")), field("Exercise", sel(Cal.EXERCISE, "exercise")),
        field("Plan", sel(Cal.PLANS, "plan")), field("Protein / fat / carbs", splitSel)),
      out,
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Use as my goal", onclick: apply })));
    calc();
    return box;
  }

  function manualForm() {
    const g = goalOf() || { kcal: "", p: "", f: "", c: "", weightTarget: "", maintenance: "" };
    const mk = (v) => CalUI.numInput(v === null || v === undefined ? "" : v, { class: "input" });
    const fields = { kcal: mk(g.kcal), p: mk(g.p), f: mk(g.f), c: mk(g.c), weightTarget: mk(g.weightTarget), maintenance: mk(g.maintenance) };
    const save = CalUI.safe(async () => {
      const v = Object.fromEntries(Object.entries(fields).map(([k, i]) => [k, Cal.typed(i.value)]));
      if (![v.kcal, v.p, v.f, v.c].every((n) => n > 0)) return CalUI.error(new Error("Calories, protein, fat and carbs need positive numbers"));
      S.settings.goal = { kcal: Math.round(v.kcal), p: Math.round(v.p), f: Math.round(v.f), c: Math.round(v.c), weightTarget: v.weightTarget > 0 ? Cal.r1(v.weightTarget) : null, maintenance: v.maintenance > 0 ? Math.round(v.maintenance) : null };
      await S.saveSettings();
      CalUI.toast("Goal saved");
      paint();
    });
    const split = () => {
      const kcal = Cal.typed(fields.kcal.value);
      if (!(kcal > 0)) return;
      const gr = Cal.splitGrams(S.settings.split, kcal);
      fields.p.value = gr.p; fields.f.value = gr.f; fields.c.value = gr.c;
    };
    return h("details", { class: "fold", open: ST.manualOpen, ontoggle: (e) => (ST.manualOpen = e.target.open) },
      h("summary", { class: "title", text: "Set the numbers yourself" }),
      h("div", { class: "stack-sm" },
        h("div", { class: "grid" }, field("Calories", fields.kcal), field("Protein, g", fields.p), field("Fat, g", fields.f), field("Carbs, g", fields.c), field("Target weight, kg", fields.weightTarget, "optional"), field("Maintenance, kcal", fields.maintenance, "optional, the second line in Charts")),
        h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Save goal", onclick: save }), h("button", { class: "btn", text: "Split calories into P / F / C", onclick: split }))));
  }

  // ---- preferences ----------------------------------------------------------------------
  function timeField(key) {
    const s = S.settings;
    const pad = (n) => String(n).padStart(2, "0");
    const i = h("input", { class: "input", type: "time", value: `${pad(Math.floor(s.bounds[key] / 60))}:${pad(s.bounds[key] % 60)}` });
    i.addEventListener("change", CalUI.safe(async () => {
      const [hh, mm] = i.value.split(":").map(Number);
      if (Number.isFinite(hh)) s.bounds[key] = hh * 60 + mm;
      if (s.bounds.dayEnd <= s.bounds.morningEnd) s.bounds.dayEnd = Math.min(s.bounds.morningEnd + 60, 24 * 60 - 1);
      await S.saveSettings();
      paint();
    }));
    return i;
  }

  function partsCard() {
    const s = S.settings;
    const m = pref(() => s.shares.morning, (v) => (s.shares = Cal.sanitizeShares(v, s.shares.day)), 10, 60);
    const d = pref(() => s.shares.day, (v) => (s.shares = Cal.sanitizeShares(s.shares.morning, v)), 10, 80);
    const evening = 100 - s.shares.morning - s.shares.day;
    const preview = h("div", { class: "parts-preview" }, Cal.PARTS.map(([p, label]) => h("div", { class: "pp", style: `flex:${Cal.shareOf(s.shares, p)}`, text: `${label} ${Math.round(Cal.shareOf(s.shares, p) * 100)}%` })));
    return section("Day parts", "The day's calories are split into three budgets. What is left of a finished part moves to the next one.",
      preview,
      h("div", { class: "grid" }, field("Morning, %", m), field("Day, %", d), field("Evening, %", h("div", { class: "input static", text: String(evening) }), "the rest"), field("Morning ends", timeField("morningEnd")), field("Day ends", timeField("dayEnd")), field("Amber past, %", pref(() => s.amber, (v) => (s.amber = v), 0, 100), "slack before a part warns")));
  }

  function limitsCard() {
    const s = S.settings;
    return section("Limits and water", "How far past a target a bar may go before it turns amber, and how the water target is worked out.",
      h("div", { class: "grid" },
        field("Protein over, %", pref(() => s.tol.p, (v) => (s.tol.p = v), 0, 100)), field("Fat over, %", pref(() => s.tol.f, (v) => (s.tol.f = v), 0, 100)), field("Carbs over, %", pref(() => s.tol.c, (v) => (s.tol.c = v), 0, 100)),
        field("Water, ml per kg", pref(() => s.water.mlPerKg, (v) => (s.water.mlPerKg = v), 15, 60)), field("Water from food, %", pref(() => s.water.food, (v) => (s.water.food = v), 0, 50)),
        field("BMI bands", CalUI.select([["0", "Standard"], ["1", "Athletic (wider)"]], s.athletic ? "1" : "0", CalUI.safe(async (v) => { s.athletic = v === "1"; await S.saveSettings(); paint(); })))));
  }

  function coachCard() {
    const s = S.settings;
    const sample = ((window.CalCoach.en[s.coach] || {}).ok || [])[0] || "";
    return section("Coach", "A line under the day's numbers that reacts to your pace.",
      h("div", { class: "row" }, CalUI.select([["off", "Off"], ["gentle", "Gentle"], ["snarky", "Snarky"], ["brutal", "Brutal"]], s.coach, CalUI.safe(async (v) => { s.coach = v; await S.saveSettings(); paint(); })), sample ? h("span", { class: "muted small grow", text: `e.g. “${sample}”` }) : null));
  }

  function paint() {
    root().replaceChildren(
      section("Daily goal", null, goalSummary(), wizardForm(), manualForm()),
      coachCard(), partsCard(), limitsCard());
  }

  window.CalSettings = { show: paint };
})();
