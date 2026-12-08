"use strict";
// Calories > Settings, laid out as the app's own Settings: groups with a ruled
// heading, and one setting per block (its name, a hint, the control below).
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const ST = { open: {}, editing: false, mode: "calc" };
  const root = () => document.getElementById("settings");
  const kg = (n) => `${Cal.r1(n)} kg`;
  const goalOf = () => S.settings.goal;

  /** A group, as in the app's Settings: a bold heading over a rule with "Customize" at its right.
   *  Closed until asked for, open by itself when one of its values differs from the default
   *  (then "reset" puts them back). `always` groups stay open and have no link. */
  const group = (id, title, opts, build) => {
    const keys = opts.keys || [];
    const changed = keys.filter((k) => JSON.stringify(S.settings[k]) !== JSON.stringify(S.DEFAULTS[k])).length;
    const open = !!opts.always || (ST.open[id] ?? changed > 0);
    const links = [];
    if (!opts.always && changed > 0 && keys.length) links.push(h("button", { class: "link", text: "reset", title: "Put every value in this group back to its default", onclick: CalUI.safe(async () => { for (const k of keys) S.settings[k] = JSON.parse(JSON.stringify(S.DEFAULTS[k])); await S.saveSettings(); paint(); }) }));
    if (!opts.always) links.push(h("button", { class: "link", text: open ? "collapse" : "Customize", onclick: () => { ST.open[id] = !open; paint(); } }));
    return h("section", { class: "sgroup" },
      h("div", { class: "sgroup-head" }, h("span", { class: "sgroup-title", text: title }), h("span", { class: "sgroup-links" }, ...links)),
      ...(open ? build() : []));
  };

  /** One setting: its name, a hint under it, the control. */
  const setting = (label, control, hint) =>
    h("label", { class: "sfield" }, h("span", { class: "sname", text: label }), hint ? h("span", { class: "shint", text: hint }) : null, control);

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
  const choice = (options, value, onchange) => CalUI.select(options, value, CalUI.safe(async (v) => { onchange(v); await S.saveSettings(); paint(); }));

  // ---- the goal ------------------------------------------------------------------------
  /** The goal as figures; "Change goal" opens the two ways of setting it, as a switch. */
  function goalGroup() {
    const g = goalOf();
    const editing = ST.editing || !g;
    const stat = CalUI.stat;
    const out = [];
    if (g) {
      out.push(h("div", { class: "stats" },
        stat("Calories", `${g.kcal} kcal`), stat("Protein", `${g.p} g`), stat("Fat", `${g.f} g`), stat("Carbs", `${g.c} g`),
        g.weightTarget ? stat("Target weight", kg(g.weightTarget)) : null,
        g.maintenance ? stat("Maintenance", `${g.maintenance} kcal`) : null));
    } else out.push(h("div", { class: "shint", text: "No goal yet. Work one out from your body and plan, or type your own numbers." }));
    const drift = S.settings.wizard && S.latestWeight() && Math.abs(S.latestWeight().kg - S.settings.wizard.weight) >= 2;
    if (drift && !editing) {
      out.push(h("div", { class: "row small" },
        h("span", { class: "warn", text: `Your weight went from ${kg(S.settings.wizard.weight)} to ${kg(S.latestWeight().kg)} since the goal was worked out.` }),
        h("button", { class: "link accent", text: "Recalculate", onclick: () => { ST.editing = true; ST.mode = "calc"; paint(); } })));
    }
    if (!editing) {
      out.push(h("div", { class: "row" }, h("button", { class: "btn", text: "Change goal", onclick: () => { ST.editing = true; paint(); } })));
      return group("goal", "Daily goal", { always: true }, () => out);
    }
    out.push(h("div", { class: "seg", role: "group", "aria-label": "How to set the goal" },
      [["calc", "Work it out"], ["manual", "Type the numbers"]].map(([id, label]) => h("button", { "aria-pressed": String(ST.mode === id), text: label, onclick: () => { ST.mode = id; paint(); } }))));
    out.push(...(ST.mode === "manual" ? manualFields(g) : wizardFields(g)));
    return group("goal", "Daily goal", { always: true }, () => out);
  }

  const cancelButton = (g) => (g ? h("button", { class: "btn", text: "Cancel", onclick: () => { ST.editing = false; paint(); } }) : null);

  function wizardFields(g) {
    const w = { male: false, age: "", height: "", weight: "", work: "SEDENTARY", exercise: "NONE", plan: "MAINTAIN", ...(S.settings.wizard || {}) };
    if (S.latestWeight()) w.weight = S.latestWeight().kg;
    const split = { ...S.settings.split };
    const result = h("div", { class: "shint" });
    const age = CalUI.numInput(w.age, { class: "input" });
    const height = CalUI.numInput(w.height, { class: "input" });
    const weight = CalUI.numInput(w.weight, { class: "input" });
    const read = () => ({ male: w.male, age: Cal.typed(age.value), height: Cal.typed(height.value), weight: Cal.typed(weight.value), work: w.work, exercise: w.exercise, plan: w.plan });
    const calc = () => {
      const r = Cal.wizardResult(read());
      result.textContent = r ? `Resting ${r.bmr} kcal · maintenance ${r.tdee} kcal · goal ${r.target} kcal${r.raisedToMinimum ? " (raised to the safe minimum)" : ""}` : "Fill in age (10-100), height (cm) and weight (kg) to see the numbers.";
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
      await S.goalsToMetrics();
      ST.editing = false;
      CalUI.toast("Goal saved");
      paint();
    });
    const sel = (opts, key) => CalUI.select(opts.map((o) => [o[0], o[1]]), w[key], (v) => { w[key] = v; calc(); });
    const splitIndex = Math.max(Cal.SPLITS.findIndex((x) => x.protein === split.protein && x.fat === split.fat), 0);
    const splitSel = CalUI.select(Cal.SPLITS.map((x, i) => [String(i), `Protein ${x.protein}% · fat ${x.fat}% · carbs ${100 - x.protein - x.fat}%`]), String(splitIndex), (v) => Object.assign(split, Cal.SPLITS[+v]));
    calc();
    return [
      h("div", { class: "sfields" },
        setting("Sex", CalUI.select([["f", "Female"], ["m", "Male"]], w.male ? "m" : "f", (v) => { w.male = v === "m"; calc(); })),
        setting("Age", age), setting("Height, cm", height), setting("Weight, kg", weight)),
      h("div", { class: "sfields" }, setting("Work", sel(Cal.WORK, "work")), setting("Exercise", sel(Cal.EXERCISE, "exercise"))),
      h("div", { class: "sfields" }, setting("Plan", sel(Cal.PLANS, "plan")), setting("Protein, fat and carbs", splitSel)),
      result,
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Use this goal", onclick: apply }), cancelButton(g))];
  }

  function manualFields(g0) {
    const g = g0 || { kcal: "", p: "", f: "", c: "", weightTarget: "", maintenance: "" };
    const mk = (v) => CalUI.numInput(v === null || v === undefined ? "" : v, { class: "input" });
    const fields = { kcal: mk(g.kcal), p: mk(g.p), f: mk(g.f), c: mk(g.c), weightTarget: mk(g.weightTarget), maintenance: mk(g.maintenance) };
    const save = CalUI.safe(async () => {
      const v = Object.fromEntries(Object.entries(fields).map(([k, i]) => [k, Cal.typed(i.value)]));
      if (![v.kcal, v.p, v.f, v.c].every((n) => n > 0)) return CalUI.error(new Error("Calories, protein, fat and carbs need positive numbers"));
      S.settings.goal = { kcal: Math.round(v.kcal), p: Math.round(v.p), f: Math.round(v.f), c: Math.round(v.c), weightTarget: v.weightTarget > 0 ? Cal.r1(v.weightTarget) : null, maintenance: v.maintenance > 0 ? Math.round(v.maintenance) : null };
      await S.saveSettings();
      await S.goalsToMetrics();
      ST.editing = false;
      CalUI.toast("Goal saved");
      paint();
    });
    const split = () => {
      const kcal = Cal.typed(fields.kcal.value);
      if (!(kcal > 0)) return CalUI.error(new Error("Type the calories first"));
      const gr = Cal.splitGrams(S.settings.split, kcal);
      fields.p.value = gr.p; fields.f.value = gr.f; fields.c.value = gr.c;
    };
    return [
      h("div", { class: "sfields" }, setting("Calories", fields.kcal), setting("Protein, g", fields.p), setting("Fat, g", fields.f), setting("Carbs, g", fields.c)),
      h("div", { class: "row" }, h("button", { class: "link accent", text: "Fill protein, fat and carbs from the calories", title: "Uses the split chosen under “Work it out”", onclick: split })),
      h("div", { class: "sfields" }, setting("Target weight, kg", fields.weightTarget, "optional"), setting("Maintenance calories", fields.maintenance, "optional; a second line in Charts")),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Save goal", onclick: save }), cancelButton(g0))];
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

  function coachGroup() {
    const s = S.settings;
    const sample = ((window.CalCoach.en[s.coach] || {}).ok || [])[0] || "";
    return group("coach", "Coach", { keys: ["coach"] }, () => [
      setting("Voice", choice([["off", "Off"], ["gentle", "Gentle"], ["snarky", "Snarky"], ["brutal", "Brutal"]], s.coach, (v) => (s.coach = v)), sample ? `A line under the day's numbers that reacts to your pace. For example: “${sample}”` : "No line under the day's numbers.")]);
  }

  function partsGroup() {
    const s = S.settings;
    const evening = 100 - s.shares.morning - s.shares.day;
    // drawn as the Dashboard draws the parts, so the setting looks like what it changes
    const preview = h("div", { class: "parts" }, Cal.PARTS.map(([p, label]) => h("div", { class: "part", style: `flex:${Cal.shareOf(s.shares, p)}` }, CalUI.bar(1, "var(--hy-accent)"), h("div", { class: "small muted", text: `${label} ${Math.round(Cal.shareOf(s.shares, p) * 100)}%` }))));
    return group("parts", "Day parts", { keys: ["shares", "bounds", "amber"] }, () => [
      h("div", { class: "shint", text: "The day's calories are split into three budgets. What is left of a finished part moves to the next one." }),
      preview,
      h("div", { class: "sfields" },
        setting("Morning share, %", pref(() => s.shares.morning, (v) => (s.shares = Cal.sanitizeShares(v, s.shares.day)), 10, 60)),
        setting("Day share, %", pref(() => s.shares.day, (v) => (s.shares = Cal.sanitizeShares(s.shares.morning, v)), 10, 80)),
        h("div", { class: "sfield" }, h("span", { class: "sname", text: "Evening share, %" }), h("div", { class: "static-value", text: String(evening) }), h("span", { class: "shint", text: "what is left" }))),
      h("div", { class: "sfields" }, setting("Morning ends at", timeField("morningEnd")), setting("Day ends at", timeField("dayEnd"))),
      setting("Slack before a part turns amber, %", pref(() => s.amber, (v) => (s.amber = v), 0, 100), "how far past its budget a part may go and still read green")]);
  }

  function limitsGroup() {
    const s = S.settings;
    return group("limits", "Limits", { keys: ["tol"] }, () => [
      h("div", { class: "shint", text: "How far over its target a macro may go before its bar turns amber, in %." }),
      h("div", { class: "sfields" },
        setting("Protein", pref(() => s.tol.p, (v) => (s.tol.p = v), 0, 100)),
        setting("Fat", pref(() => s.tol.f, (v) => (s.tol.f = v), 0, 100)),
        setting("Carbs", pref(() => s.tol.c, (v) => (s.tol.c = v), 0, 100)))]);
  }

  function waterGroup() {
    const s = S.settings;
    return group("water", "Water and body", { keys: ["water", "athletic"] }, () => [
      setting("Water per kg of weight, ml", pref(() => s.water.mlPerKg, (v) => (s.water.mlPerKg = v), 15, 60), "15 to 60; the daily water target is this times your weight"),
      setting("Share of water that comes from food, %", pref(() => s.water.food, (v) => (s.water.food = v), 0, 50), "taken off the target"),
      setting("BMI bands", choice([["0", "Standard"], ["1", "Athletic (wider)"]], s.athletic ? "1" : "0", (v) => (s.athletic = v === "1")), "athletic bands call a muscular build overweight later")]);
  }

  function paint() {
    root().replaceChildren(goalGroup(), coachGroup(), partsGroup(), limitsGroup(), waterGroup());
  }

  window.CalSettings = { show: paint };
})();
