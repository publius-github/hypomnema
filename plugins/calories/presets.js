"use strict";
// Calories > Presets: recipes (the ingredients plus the cooked weight: you log what
// you weighed on the plate), sets (a fixed set of foods you log with one press) and
// the food base they are built from. (In the files a recipe is a "dish" and a set a
// "custom" preset.)
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const P = { tab: "dishes", query: "", editing: null, editingFood: null, open: null, snapshot: "", discard: false };

  const root = () => document.getElementById("presets");
  const SUBTABS = [["dishes", "Recipes"], ["custom", "Sets"], ["foods", "Foods"]];
  const NOUN = { dishes: "recipe", custom: "set", foods: "food" };

  /** kcal and macros of a preset's items (raw weights), per whole recipe. */
  function totals(preset) {
    const t = { kcal: 0, p: 0, f: 0, c: 0 };
    for (const it of preset.items) {
      const food = S.foodByKey(it.food);
      if (!food) continue;
      const k = (Number(it.g) || 0) / 100;
      t.kcal += food.kcal * k; t.p += food.p * k; t.f += food.f * k; t.c += food.c * k;
    }
    return t;
  }

  /** Entries of a portion: a dish scales raw weights by eaten / cooked weight. */
  function portion(preset, factor, meal) {
    const group = S.newId();
    const at = App.atFor(App.day);
    const out = [];
    for (const it of preset.items) {
      const food = S.foodByKey(it.food);
      if (!food) continue;
      out.push({ id: S.newId(), food: food.key, ...Cal.entryOf(food, it.g * factor, meal, at), group, preset: preset.name });
    }
    return out;
  }

  /** A ⋯ button with Edit and Delete, so a row carries one main action. */
  function menu(onEdit, onDelete) {
    const pop = h("div", { class: "menu-pop" },
      h("button", { class: "menu-item", text: "Edit", onclick: onEdit }),
      h("button", { class: "menu-item bad", text: "Delete", onclick: onDelete }));
    return h("details", { class: "menu" }, h("summary", { class: "btn btn-ghost btn-icon btn-sm", title: "More", "aria-label": "More" }, CalUI.icon("more")), pop);
  }
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.removeAttribute("open");
  });

  // ---- lists ------------------------------------------------------------------------
  function header() {
    const search = h("input", { class: "input grow", type: "search", placeholder: `Search ${NOUN[P.tab]}s`, value: P.query, "aria-label": "Search", oninput: (e) => { P.query = e.target.value; list.replaceChildren(...rows()); } });
    const add = h("button", {
      class: "btn btn-primary",
      onclick: () => {
        if (P.tab === "foods") P.editingFood = { name: "", kcal: "", p: "", f: "", c: "", fiber: "", sugar: "", salt: "", serving: "" };
        else startEdit({ name: "", meal: "", cooked: P.tab === "dishes" ? "" : null, items: [], isNew: true });
        paint();
      },
    }, CalUI.icon("plus"), `Add ${NOUN[P.tab]}`);
    return h("div", { class: "row" }, search, add);
  }

  function startEdit(p) {
    P.editing = p;
    P.snapshot = JSON.stringify(p);
    P.discard = false;
  }

  function rows() {
    const q = P.query.trim().toLowerCase();
    if (P.tab === "foods") {
      if (!q) return [h("div", { class: "muted", text: `${S.foods.length} foods. Search by name. Your own are kept in the vault; built-in ones can be edited or hidden.` })];
      const found = S.foods.filter((f) => f.name.toLowerCase().includes(q));
      return found.length ? found.slice(0, 60).map(foodRow) : [h("div", { class: "muted", text: "No such food. Add it with “Add food”." })];
    }
    const dish = P.tab === "dishes";
    const items = S.presets.filter((p) => (p.cooked ? true : false) === dish && p.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    if (!items.length) {
      return [h("div", { class: "muted", text: q ? "Nothing found." : dish ? "No recipes yet. A recipe is its raw ingredients plus the weight of the finished pot; you then log what you weighed on the plate." : "No sets yet. A set is a fixed set of foods, like your usual breakfast, that you log with one press." })];
    }
    if (dish) return items.map(presetRow);
    const out = [];
    for (const [m, label] of [...Cal.MEALS, ["", "Any meal"]]) {
      const g = items.filter((p) => (p.meal || "") === m);
      if (g.length) out.push(h("div", { class: "cat" }, h("span", { text: label }), h("span", { class: "count", text: String(g.length) })), ...g.map(presetRow));
    }
    return out;
  }

  function presetRow(p) {
    const t = totals(p);
    const isDish = !!p.cooked;
    const info = isDish ? `${Math.round((t.kcal / p.cooked) * 100)} kcal per 100 g · pot ${Math.round(p.cooked)} g` : `${Math.round(t.kcal)} kcal · protein ${Math.round(t.p)} · fat ${Math.round(t.f)} · carbs ${Math.round(t.c)} g`;
    const el = h("div", { class: "item" });
    const logNow = CalUI.safe(async (meal, factor) => {
      const entries = portion(p, factor, meal);
      if (!entries.length) return CalUI.error(new Error("Its foods are gone from the food base"));
      await App.addEntries(App.day, entries);
      CalUI.toast(`Added ${p.name} to ${CalUI.dayLabel(App.day)}`);
      P.open = null;
      paint();
    });
    el.append(h("div", { class: "row" },
      h("div", { class: "grow" }, h("div", { class: "pname", text: p.name }), h("div", { class: "muted small", text: info })),
      h("button", { class: "btn btn-sm" + (P.open === p.key ? " btn-ghost" : ""), text: isDish && P.open === p.key ? "Close" : "Log", title: isDish ? "Weigh your portion and log it" : `Log it to ${CalUI.dayLabel(App.day)}`, onclick: () => { if (isDish) { P.open = P.open === p.key ? null : p.key; paint(); } else logNow(p.meal || Cal.mealAt(Cal.minuteOfDay(new Date())), 1); } }),
      menu(() => { startEdit(JSON.parse(JSON.stringify(p))); paint(); }, CalUI.safe(async () => {
        const backup = JSON.parse(JSON.stringify(p));
        await S.deletePreset(p.key);
        paint();
        CalUI.toast(`Deleted ${p.name}`, "Undo", async () => { await S.savePreset(backup); paint(); });
      }))));
    if (isDish && P.open === p.key) {
      const grams = CalUI.numInput("", { class: "input w-24", placeholder: "grams", "aria-label": "Grams eaten" });
      let meal = p.meal || Cal.mealAt(Cal.minuteOfDay(new Date()));
      const hint = h("span", { class: "muted small grow" });
      const go = () => {
        const f = Cal.dishFactor(p.cooked, Cal.typed(grams.value));
        if (f === null) return CalUI.error(new Error("Weigh the portion on your plate and type its grams"));
        logNow(meal, f);
      };
      grams.addEventListener("input", () => {
        const f = Cal.dishFactor(p.cooked, Cal.typed(grams.value));
        hint.textContent = f === null ? "" : `≈ ${Math.round(t.kcal * f)} kcal`;
      });
      grams.addEventListener("keydown", (e) => e.key === "Enter" && go());
      el.append(h("div", { class: "row portion" }, h("span", { class: "muted", text: "I ate" }), grams, h("span", { class: "muted", text: "g" }), CalUI.select(Cal.MEALS, meal, (v) => (meal = v), "w-28"), hint, h("button", { class: "btn btn-primary", text: "Add to " + CalUI.dayLabel(App.day), onclick: go })));
      setTimeout(() => grams.focus());
    }
    return el;
  }

  function foodRow(f) {
    return h("div", { class: "item" }, h("div", { class: "row" },
      h("div", { class: "grow" }, h("div", { class: "pname", text: f.name }), h("div", { class: "muted small", text: `${Math.round(f.kcal)} kcal · protein ${f.p} · fat ${f.f} · carbs ${f.c} per 100 g${f.serving ? ` · portion ${f.serving} g` : ""}` })),
      menu(() => { P.editingFood = { ...f }; paint(); }, CalUI.safe(async () => {
        const backup = { ...f };
        await S.deleteFood(f.key);
        paint();
        CalUI.toast(`Deleted ${f.name}`, "Undo", async () => { await S.saveFood(backup); paint(); });
      }))));
  }

  // ---- editors ------------------------------------------------------------------------
  function foodEditor() {
    const f = P.editingFood;
    const fields = {};
    const mk = (key, label) => {
      fields[key] = CalUI.numInput(f[key] === undefined || f[key] === null ? "" : f[key], { class: "input" });
      return h("label", { class: "sfield" }, h("span", { class: "sname", text: label }), fields[key]);
    };
    const name = h("input", { class: "input", type: "text", value: f.name, placeholder: "Name" });
    const save = CalUI.safe(async () => {
      const v = Object.fromEntries(Object.keys(fields).map((k) => [k, Cal.typed(fields[k].value)]));
      if (!name.value.trim()) return CalUI.error(new Error("Give the food a name"));
      if (![v.kcal, v.p, v.f, v.c].every((n) => n >= 0)) return CalUI.error(new Error("Calories, protein, fat and carbs are needed (0 is fine)"));
      const food = { key: f.key, name: name.value.trim(), kcal: v.kcal, p: v.p, f: v.f, c: v.c };
      for (const k of ["fiber", "sugar", "salt"]) food[k] = Number.isFinite(v[k]) ? v[k] : 0;
      if (v.serving > 0) food.serving = v.serving;
      await S.saveFood(food);
      P.editingFood = null;
      paint();
    });
    setTimeout(() => name.focus());
    return h("div", { class: "card" },
      h("div", null, h("h3", { class: "h-card", text: f.key ? "Edit food" : "New food" }), h("div", { class: "shint", text: "All numbers are per 100 g." })),
      h("label", { class: "sfield" }, h("span", { class: "sname", text: "Name" }), name),
      h("div", { class: "sfields" }, mk("kcal", "Calories"), mk("p", "Protein, g"), mk("f", "Fat, g"), mk("c", "Carbs, g"), mk("fiber", "Fiber, g"), mk("sugar", "Sugar, g"), mk("salt", "Salt, g"), mk("serving", "Usual portion, g")),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", text: "Save", onclick: save }), h("button", { class: "btn", text: "Cancel", onclick: () => { P.editingFood = null; paint(); } })));
  }

  function presetEditor() {
    const p = P.editing;
    const isDish = p.cooked !== null;
    const dirty = () => JSON.stringify(p) !== P.snapshot;
    const name = h("input", { class: "input grow", type: "text", value: p.name, placeholder: isDish ? "Recipe name" : "Set name", "aria-label": "Name", oninput: (e) => (p.name = e.target.value) });
    const cooked = CalUI.numInput(p.cooked || "", { class: "input w-24", "aria-label": "Cooked weight in grams", oninput: (e) => (p.cooked = Cal.typed(e.target.value) || "") });
    const sum = h("div", { class: "summary" });
    const table = h("div", { class: "items" });
    const sumUp = () => {
      const t = totals(p);
      const per = isDish && Number(p.cooked) > 0 ? ` · ${Math.round((t.kcal / p.cooked) * 100)} kcal per 100 g cooked` : "";
      sum.replaceChildren(h("span", { class: "big-sm", text: `${Math.round(t.kcal)} kcal` }), h("span", { class: "muted", text: ` protein ${Math.round(t.p)} · fat ${Math.round(t.f)} · carbs ${Math.round(t.c)} g${per}` }));
    };
    const renderItems = () => {
      table.replaceChildren(...[
        p.items.length ? h("div", { class: "irow ihead small muted" }, h("span", { class: "grow", text: "Food" }), h("span", { class: "icol", text: isDish ? "Raw g" : "Grams" }), h("span", { class: "icol", text: "kcal" }), h("span", { class: "ix" })) : null,
        ...p.items.map((it, i) => {
          const food = S.foodByKey(it.food);
          const kc = h("span", { class: "icol muted", text: food ? String(Math.round((food.kcal * (Number(it.g) || 0)) / 100)) : "" });
          const g = CalUI.numInput(it.g, { class: "input icol", "aria-label": `Grams of ${food ? food.name : "food"}` });
          g.addEventListener("input", () => { it.g = Cal.typed(g.value) || 0; if (food) kc.textContent = String(Math.round((food.kcal * it.g) / 100)); sumUp(); });
          return h("div", { class: "item" }, h("div", { class: "row" }, h("span", { class: "grow name", text: food ? food.name : "(removed food)" }), g, kc, h("span", { class: "ix" }, CalUI.iconButton("close", `Remove ${food ? food.name : "food"}`, () => { p.items.splice(i, 1); renderItems(); }, "danger"))));
        }),
        !p.items.length ? h("div", { class: "muted small", text: "No foods yet. Search below and press a food to add it." }) : null].flat().filter(Boolean));
      sumUp();
    };
    const search = CalUI.foodSearch((f) => { p.items.push({ food: f.key, g: f.serving || 100 }); renderItems(); search.input.value = ""; search.render(); search.input.focus(); }, { usage: () => S.settings.usage || {}, placeholder: "Search a food to add", lazy: true });
    const save = CalUI.safe(async () => {
      if (!p.name.trim()) return CalUI.error(new Error("Give it a name"));
      if (!p.items.length) return CalUI.error(new Error("Add at least one food"));
      if (p.items.some((it) => !(it.g > 0))) return CalUI.error(new Error("Every food needs its grams"));
      if (isDish && !(Number(p.cooked) > 0)) return CalUI.error(new Error("Weigh the finished dish and type its cooked weight"));
      await S.savePreset({ key: p.key, name: p.name.trim(), meal: p.meal || "", cooked: isDish ? Number(p.cooked) : null, items: p.items.map((it) => ({ food: it.food, g: it.g })) });
      P.editing = null;
      paint();
    });
    const actions = h("div", { class: "row" });
    const showActions = () => {
      if (P.discard) {
        actions.replaceChildren(h("span", { class: "warn", text: "Throw away your changes?" }), h("button", { class: "btn btn-danger", text: "Discard", onclick: () => { P.editing = null; P.discard = false; paint(); } }), h("button", { class: "btn", text: "Keep editing", onclick: () => { P.discard = false; showActions(); } }));
      } else {
        actions.replaceChildren(h("button", { class: "btn btn-primary", text: "Save", onclick: save }), h("button", { class: "btn", text: "Cancel", onclick: () => { if (dirty()) { P.discard = true; showActions(); } else { P.editing = null; paint(); } } }));
      }
    };
    renderItems();
    showActions();
    return h("div", { class: "card editor" },
      h("div", { class: "row" }, h("h3", { class: "h-card grow", text: p.isNew ? (isDish ? "New recipe" : "New set") : isDish ? "Edit recipe" : "Edit set" }), sum),
      h("div", { class: "row" }, name, CalUI.select([["", "Any meal"], ...Cal.MEALS], p.meal || "", (v) => (p.meal = v), "w-32")),
      isDish ? h("div", { class: "row" }, h("span", { class: "muted", text: "Weight of the finished pot:" }), cooked, h("span", { class: "muted", text: "g (you will log what you weighed on the plate)" })) : null,
      h("div", { class: "cat" }, h("span", { text: isDish ? "Ingredients, raw weight" : "Foods" })), table,
      h("div", { class: "row" }, search.input), search.list,
      actions);
  }

  let list;
  function paint() {
    const r = root();
    if (P.editingFood) return r.replaceChildren(foodEditor());
    if (P.editing) return r.replaceChildren(presetEditor());
    const tabs = h("div", { class: "seg", role: "group", "aria-label": "Kind of preset" }, SUBTABS.map(([id, label]) => h("button", { "aria-pressed": String(P.tab === id), text: label, onclick: () => { P.tab = id; P.query = ""; P.open = null; paint(); } })));
    list = h("div", { class: "plist" }, ...rows());
    r.replaceChildren(
      h("div", { class: "row" }, tabs, h("span", { class: "grow" }), h("span", { class: "muted small", text: `Logging to ${CalUI.dayLabel(App.day)}` })),
      header(), list);
  }

  window.CalPresets = { show: paint };
})();
