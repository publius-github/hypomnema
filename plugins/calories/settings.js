"use strict";
// Calories > Settings, laid out as the app's own Settings: on the desktop groups with a
// ruled heading, and one setting per block (its name, a hint, the control below); on the
// phone the app's phone settings rows (hyKit).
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

  // ---- the phone ---------------------------------------------------------------------
  // The app's phone settings (hyKit, = src/mobile/settings/rows.tsx): one row a setting, the
  // value on the right, a tap opens a sheet with the usual values. Every group is open; a
  // changed group ends with "Reset to defaults". The goal is set on a screen of its own,
  // which the phone's back press leaves.
  const K = window.hyKit;
  const saved = (fn) => CalUI.safe(async (v) => { fn(v); await S.saveSettings(); paint(); });
  const pct = (n) => `${n}%`;
  const options = (list) => list.map(([value, label]) => ({ value, label }));

  /** "Reset to defaults" at the end of a group whose values differ from the defaults. */
  function resetRow(keys) {
    const changed = keys.some((k) => JSON.stringify(S.settings[k]) !== JSON.stringify(S.DEFAULTS[k]));
    return changed ? K.actionRow({ label: "Reset to defaults", trailing: null, onClick: saved(() => { for (const k of keys) S.settings[k] = JSON.parse(JSON.stringify(S.DEFAULTS[k])); }) }) : null;
  }

  function openGoal(mode) {
    ST.editing = true;
    if (mode) ST.mode = mode;
    const w = S.settings.wizard || {};
    ST.draft = { male: !!w.male, age: w.age || null, height: w.height || null, weight: S.latestWeight() ? S.latestWeight().kg : w.weight || null, work: w.work || "SEDENTARY", exercise: w.exercise || "NONE", plan: w.plan || "MAINTAIN", split: { ...S.settings.split }, ...(goalOf() ? { ...goalOf() } : { kcal: null, p: null, f: null, c: null, weightTarget: null, maintenance: null }) };
    ST.dropBack = hypomnema.back.push(() => { ST.dropBack = null; ST.editing = false; paint(); });
    paint();
  }
  function closeGoal() {
    if (ST.dropBack) ST.dropBack();
    ST.dropBack = null;
    ST.editing = false;
    paint();
  }

  function goalSectionPhone() {
    const g = goalOf();
    if (!g) return K.section({ title: "Daily goal", footer: "No goal yet. Work one out from your body and plan, or type your own numbers." }, K.actionRow({ label: "Set a goal", onClick: () => openGoal() }));
    const rows = [
      K.valueRow({ label: "Calories", value: `${g.kcal} kcal` }),
      K.valueRow({ label: "Protein", value: `${g.p} g` }),
      K.valueRow({ label: "Fat", value: `${g.f} g` }),
      K.valueRow({ label: "Carbs", value: `${g.c} g` }),
      g.weightTarget ? K.valueRow({ label: "Target weight", value: kg(g.weightTarget) }) : null,
      g.maintenance ? K.valueRow({ label: "Maintenance", value: `${g.maintenance} kcal` }) : null,
    ];
    const drift = S.settings.wizard && S.latestWeight() && Math.abs(S.latestWeight().kg - S.settings.wizard.weight) >= 2;
    if (drift) rows.push(K.actionRow({ label: "Recalculate", hint: `Your weight went from ${kg(S.settings.wizard.weight)} to ${kg(S.latestWeight().kg)} since the goal was worked out.`, onClick: () => openGoal("calc") }));
    rows.push(K.actionRow({ label: "Change goal", onClick: () => openGoal() }));
    return K.section({ title: "Daily goal" }, ...rows);
  }

  /** The goal's own screen: how to set it, then its fields as rows, Save at the foot. */
  function goalScreenPhone() {
    const d = ST.draft;
    const set = (key) => (v) => { d[key] = v; paint(); };
    const how = K.section({}, K.choiceRow({ label: "How", value: ST.mode, options: [{ value: "calc", label: "Work it out" }, { value: "manual", label: "Type the numbers" }], onChange: (v) => { ST.mode = v; paint(); } }));
    const cancel = goalOf() ? K.section({}, K.actionRow({ label: "Cancel", trailing: null, onClick: closeGoal })) : null;
    if (ST.mode === "manual") {
      const fill = () => {
        if (!(d.kcal > 0)) return CalUI.error(new Error("Set the calories first"));
        Object.assign(d, Cal.splitGrams(S.settings.split, d.kcal));
        paint();
      };
      const ok = [d.kcal, d.p, d.f, d.c].every((n) => n > 0);
      const save = CalUI.safe(async () => {
        S.settings.goal = { kcal: Math.round(d.kcal), p: Math.round(d.p), f: Math.round(d.f), c: Math.round(d.c), weightTarget: d.weightTarget > 0 ? Cal.r1(d.weightTarget) : null, maintenance: d.maintenance > 0 ? Math.round(d.maintenance) : null };
        await S.saveSettings();
        await S.goalsToMetrics();
        CalUI.toast("Goal saved");
        closeGoal();
      });
      const g = (n) => `${n} g`;
      return [how,
        K.section({ title: "Daily goal" },
          K.numberRow({ label: "Calories", value: d.kcal, min: 500, max: 10000, format: (n) => `${n} kcal`, onChange: set("kcal") }),
          K.numberRow({ label: "Protein", value: d.p, min: 1, max: 1000, format: g, onChange: set("p") }),
          K.numberRow({ label: "Fat", value: d.f, min: 1, max: 1000, format: g, onChange: set("f") }),
          K.numberRow({ label: "Carbs", value: d.c, min: 1, max: 1000, format: g, onChange: set("c") }),
          K.actionRow({ label: "Fill protein, fat and carbs from the calories", hint: "With the split chosen under Work it out", trailing: null, onClick: fill })),
        K.section({ title: "Optional" },
          K.numberRow({ label: "Target weight", value: d.weightTarget, min: 30, max: 300, decimals: 1, optional: true, format: kg, onChange: set("weightTarget") }),
          K.numberRow({ label: "Maintenance calories", hint: "A second line in Charts", value: d.maintenance, min: 500, max: 10000, optional: true, format: (n) => `${n} kcal`, onChange: set("maintenance") })),
        K.primary({ label: "Save goal", disabled: !ok, onClick: save }),
        cancel];
    }
    const r = Cal.wizardResult(d);
    const apply = CalUI.safe(async () => {
      const old = goalOf() || {};
      S.settings.goal = { kcal: r.target, ...Cal.splitGrams(d.split, r.target), weightTarget: old.weightTarget || null, maintenance: r.tdee };
      S.settings.wizard = { male: d.male, age: Math.trunc(d.age), height: d.height, weight: d.weight, work: d.work, exercise: d.exercise, plan: d.plan };
      S.settings.split = d.split;
      await S.saveSettings();
      await S.goalsToMetrics();
      CalUI.toast("Goal saved");
      closeGoal();
    });
    const splitIndex = Math.max(Cal.SPLITS.findIndex((x) => x.protein === d.split.protein && x.fat === d.split.fat), 0);
    return [how,
      K.section({ title: "You" },
        K.choiceRow({ label: "Sex", value: d.male ? "m" : "f", options: [{ value: "f", label: "Female" }, { value: "m", label: "Male" }], onChange: (v) => { d.male = v === "m"; paint(); } }),
        K.numberRow({ label: "Age", value: d.age, min: 10, max: 100, format: (n) => `${n}`, onChange: set("age") }),
        K.numberRow({ label: "Height", value: d.height, min: 100, max: 250, format: (n) => `${n} cm`, onChange: set("height") }),
        K.numberRow({ label: "Weight", value: d.weight, min: 30, max: 300, decimals: 1, format: kg, onChange: set("weight") })),
      K.section({ title: "Activity and plan", footer: r ? `Resting ${r.bmr} kcal · maintenance ${r.tdee} kcal · goal ${r.target} kcal${r.raisedToMinimum ? " (raised to the safe minimum)" : ""}` : "Set age, height and weight to see the numbers." },
        K.choiceRow({ label: "Work", value: d.work, options: options(Cal.WORK), onChange: set("work") }),
        K.choiceRow({ label: "Exercise", value: d.exercise, options: options(Cal.EXERCISE), onChange: set("exercise") }),
        K.choiceRow({ label: "Plan", value: d.plan, options: options(Cal.PLANS), onChange: set("plan") }),
        K.choiceRow({ label: "Protein, fat and carbs", value: String(splitIndex), options: Cal.SPLITS.map((x, i) => ({ value: String(i), label: `${x.protein} / ${x.fat} / ${100 - x.protein - x.fat}`, hint: `protein ${x.protein}% · fat ${x.fat}% · carbs ${100 - x.protein - x.fat}%` })), onChange: (v) => { d.split = { ...Cal.SPLITS[+v] }; paint(); } })),
      K.primary({ label: "Use this goal", disabled: !r, onClick: apply }),
      cancel];
  }

  function paintPhone() {
    const s = S.settings;
    if (ST.editing && ST.draft) return root().replaceChildren(h("div", { class: "hk-bleed" }, ...goalScreenPhone()));
    const sample = ((window.CalCoach.en[s.coach] || {}).ok || [])[0] || "";
    const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
    const time = (key) => K.inputRow({
      label: key === "morningEnd" ? "Morning ends at" : "Day ends at", value: hm(s.bounds[key]), type: "time",
      parse: (t) => (/^\d{1,2}:\d{2}$/.test(t) ? t : undefined),
      onChange: saved((t) => {
        const [hh, mm] = t.split(":").map(Number);
        s.bounds[key] = hh * 60 + mm;
        if (s.bounds.dayEnd <= s.bounds.morningEnd) s.bounds.dayEnd = Math.min(s.bounds.morningEnd + 60, 24 * 60 - 1);
      }),
    });
    const tol = (key, label) => K.numberRow({ label, value: s.tol[key], presets: [10, 15, 20, 30, 50], min: 0, max: 100, format: pct, onChange: saved((v) => (s.tol[key] = v)) });
    root().replaceChildren(h("div", { class: "hk-bleed" },
      goalSectionPhone(),
      K.section({ title: "Coach", footer: sample ? `A line under the day's numbers that reacts to your pace, e.g. “${sample}”` : "No line under the day's numbers." },
        K.choiceRow({ label: "Voice", value: s.coach, options: [{ value: "off", label: "Off" }, { value: "gentle", label: "Gentle" }, { value: "snarky", label: "Snarky" }, { value: "brutal", label: "Brutal" }], onChange: saved((v) => (s.coach = v)) }),
        resetRow(["coach"])),
      K.section({ title: "Day parts", footer: "The day's calories are split into three budgets. What is left of a finished part moves to the next one." },
        K.numberRow({ label: "Morning share", value: s.shares.morning, presets: [20, 25, 30, 35], min: 10, max: 60, format: pct, onChange: saved((v) => (s.shares = Cal.sanitizeShares(v, s.shares.day))) }),
        K.numberRow({ label: "Day share", value: s.shares.day, presets: [30, 35, 40, 45, 50], min: 10, max: 80, format: pct, onChange: saved((v) => (s.shares = Cal.sanitizeShares(s.shares.morning, v))) }),
        K.valueRow({ label: "Evening share", hint: "What is left", value: pct(100 - s.shares.morning - s.shares.day) }),
        time("morningEnd"), time("dayEnd"),
        K.numberRow({ label: "Slack before amber", hint: "How far past its budget a part may go and still read green", value: s.amber, presets: [0, 5, 10, 15, 20], min: 0, max: 100, format: pct, onChange: saved((v) => (s.amber = v)) }),
        resetRow(["shares", "bounds", "amber"])),
      K.section({ title: "Limits", footer: "How far over its target a macro may go before its bar turns amber." },
        tol("p", "Protein"), tol("f", "Fat"), tol("c", "Carbs"),
        resetRow(["tol"])),
      K.section({ title: "Water and body" },
        K.numberRow({ label: "Water per kg of weight", hint: "The daily target is this times your weight", value: s.water.mlPerKg, presets: [25, 30, 35, 40], min: 15, max: 60, format: (n) => `${n} ml`, onChange: saved((v) => (s.water.mlPerKg = v)) }),
        K.numberRow({ label: "Water from food", hint: "Taken off the target", value: s.water.food, presets: [0, 10, 20, 30], min: 0, max: 50, format: pct, onChange: saved((v) => (s.water.food = v)) }),
        K.choiceRow({ label: "BMI bands", value: s.athletic ? "1" : "0", options: [{ value: "0", label: "Standard" }, { value: "1", label: "Athletic (wider)", hint: "Calls a muscular build overweight later" }], onChange: saved((v) => (s.athletic = v === "1")) }),
        resetRow(["water", "athletic"]))));
  }

  function paint() {
    if (CalUI.compact()) return paintPhone();
    root().replaceChildren(goalGroup(), coachGroup(), partsGroup(), limitsGroup(), waterGroup());
  }

  window.CalSettings = { show: paint };
})();
