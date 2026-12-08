"use strict";
// Calories > Library: what the log search finds, kept here; nothing is logged from this
// tab. Your own sets and dishes on top, then the built-in dishes and the food base,
// folded. A set is foods you log as they are (your usual breakfast); a dish cooked as a
// whole also keeps the pot's weight, and you log what you weighed on the plate. (In the
// files both are "presets"; a dish has `cooked`, a set has `cooked: null`.)
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  // afterFood: what to do with a food saved from a "Create food" offer elsewhere
  const P = { query: "", editing: null, editingFood: null, afterFood: null, snapshot: "", discard: false, openBuilt: false, openFoods: false };

  const root = () => document.getElementById("presets");
  const usage = () => S.settings.usage || {};
  const byUse = (a, b) => (usage()[b.key] || 0) - (usage()[a.key] || 0) || a.name.localeCompare(b.name);
  const emptyFood = (name) => ({ name: name || "", kcal: "", p: "", f: "", c: "", fiber: "", sugar: "", salt: "", serving: "" });

  const menu = CalUI.menu;

  function startEdit(p) {
    p.tags = p.tags || [];
    P.editing = p;
    P.snapshot = JSON.stringify(p);
    P.discard = false;
  }

  // ---- rows ------------------------------------------------------------------------------
  /** A row: the name with its tags, what it holds under it; a press opens it. */
  function row(x, tools) {
    return h("div", { class: "item" }, h("div", { class: "row" },
      h("button", { class: "open grow", type: "button", title: "Open", onclick: x.open },
        h("span", { class: "row" }, h("span", { class: "pname", text: x.name }), CalUI.tags(x.tags)),
        h("span", { class: "muted small name", text: x.info })),
      tools));
  }

  function presetRow(p) {
    const kind = CalUI.kindOf(p);
    const t = CalUI.totals(p);
    const info = kind === "recipe" ? `${Math.round((t.kcal / p.cooked) * 100)} kcal / 100 g cooked · pot ${Math.round(p.cooked)} g · ${CalUI.contents(p)}` : `${Math.round(t.kcal)} kcal · ${CalUI.contents(p)}`;
    const edit = () => { startEdit(JSON.parse(JSON.stringify(p))); paint(); };
    const remove = CalUI.safe(async () => {
      const backup = JSON.parse(JSON.stringify(p));
      await S.deletePreset(p.key);
      paint();
      CalUI.toast(`${p.builtIn ? "Hid" : "Deleted"} ${p.name}`, "Undo", async () => { if (backup.builtIn) await S.restorePreset(backup.key); else await S.savePreset(backup); paint(); });
    });
    // a copy of yours to change; a built-in one edited in place also becomes yours
    const copy = () => { const c = JSON.parse(JSON.stringify(p)); delete c.key; delete c.builtIn; c.name = p.builtIn ? p.name : `${p.name} (copy)`; c.isNew = true; startEdit(c); paint(); };
    return row({ name: p.name, tags: p.tags, info, open: edit },
      menu([["Edit", edit], [p.builtIn ? "Copy to yours" : "Duplicate", copy], [p.builtIn ? "Hide" : "Delete", remove, "bad"]]));
  }

  function foodRow(f) {
    const mine = CalUI.ownFood(f);
    const builtIn = window.CalSeed.foods.some((r) => r[0] === f.key);
    const edit = () => { P.editingFood = { ...f }; paint(); };
    const remove = CalUI.safe(async () => {
      const backup = { ...f };
      await S.deleteFood(f.key);
      paint();
      CalUI.toast(`${builtIn ? "Hid" : "Deleted"} ${f.name}`, "Undo", async () => { if (builtIn && !mine) await S.restoreFood(f.key); else await S.saveFood(backup); paint(); });
    });
    const info = `${Math.round(f.kcal)} kcal · protein ${f.p} · fat ${f.f} · carbs ${f.c} per 100 g${f.serving ? ` · portion ${f.serving} g` : ""}`;
    return row({ name: f.name, info, open: edit }, menu([["Edit", edit], [builtIn ? "Hide" : "Delete", remove, "bad"]]));
  }

  /** A folded group: its heading opens it. */
  function fold(label, count, open, toggle, body) {
    const chev = h("span", { class: "chev" + (open ? " open" : "") }, CalUI.chevron(0));
    return [
      h("button", { class: "cat fold", type: "button", "aria-expanded": String(open), onclick: toggle }, h("span", { class: "row" }, chev, h("span", { text: label })), h("span", { class: "count", text: String(count) })),
      ...(open ? body() : []),
    ];
  }

  function rows() {
    const q = P.query.trim().toLowerCase();
    if (q) {
      const words = q.split(/\s+/);
      const hit = (name, tags) => CalUI.matches(words, name, tags);
      const presets = S.presets.filter((p) => hit(p.name, p.tags)).sort((a, b) => (a.builtIn ? 1 : 0) - (b.builtIn ? 1 : 0) || byUse(a, b));
      const foods = S.foods.filter((f) => hit(f.name)).sort((a, b) => (CalUI.ownFood(a) ? 0 : 1) - (CalUI.ownFood(b) ? 0 : 1) || byUse(a, b));
      const out = [...presets.map(presetRow), ...foods.slice(0, 60).map(foodRow)];
      return out.length ? out : [h("div", { class: "row muted" }, h("span", { class: "grow", text: "Nothing found." }), h("button", { class: "btn btn-sm", onclick: () => { P.editingFood = emptyFood(P.query.trim()); paint(); } }, CalUI.icon("plus"), `Create food “${P.query.trim()}”`))];
    }
    const mine = S.presets.filter((p) => !p.builtIn).sort(byUse);
    const myFoods = S.foods.filter(CalUI.ownFood).sort(byUse);
    const built = S.presets.filter((p) => p.builtIn).sort((a, b) => a.name.localeCompare(b.name));
    const hiddenDishes = S.ownPresets.filter((o) => o.deleted).length;
    const hiddenFoods = S.ownFoods.filter((o) => o.deleted).length;
    const restore = (n, fn) => (n ? h("div", { class: "row muted small pad" }, h("span", { class: "grow", text: `${n} hidden` }), h("button", { class: "link", text: "Show them again", onclick: CalUI.safe(async () => { await fn(); paint(); }) })) : null);
    return [
      h("div", { class: "cat" }, h("span", { text: "Yours" }), h("span", { class: "count", text: String(mine.length + myFoods.length) })),
      ...(mine.length || myFoods.length ? [...mine.map(presetRow), ...myFoods.map(foodRow)]
        : [h("div", { class: "muted pad", text: "Your sets and dishes go here. The quickest way to make a set: log a meal once, then press “Save as set” over it in Eaten." })]),
      ...fold("Built-in dishes", built.length, P.openBuilt, () => { P.openBuilt = !P.openBuilt; paint(); }, () => [...built.map(presetRow), restore(hiddenDishes, S.restorePresets)]),
      ...fold("Foods", S.foods.length, P.openFoods, () => { P.openFoods = !P.openFoods; paint(); }, () => [...S.foods.slice().sort((a, b) => a.name.localeCompare(b.name)).map(foodRow), restore(hiddenFoods, S.restoreFoods)]),
    ].filter(Boolean);
  }

  // ---- editors ------------------------------------------------------------------------
  /** A food as the JSON the editor takes: the numbers are for `grams` (100 if left out). */
  const SAMPLE = `{
  "name": "Borscht, a bowl",
  "grams": 350,
  "kcal": 210,
  "protein": 9,
  "fat": 8,
  "carbs": 26,
  "fiber": 4,
  "sugar": 8,
  "salt": 2.1
}`;
  const FORMAT_HELP = "One object, or a list of them. Needed: name, kcal, protein, fat, carbs. Optional: fiber, sugar, salt, and grams: the weight the numbers are for (100 if left out), so a whole dish goes in as it is, stored per 100 g with that weight as its usual portion.";

  /** A dish as the JSON the dish editor takes. */
  const DISH_SAMPLE = `{
  "name": "Chicken soup",
  "meal": "lunch",
  "tags": ["soup"],
  "cooked": 3000,
  "items": [
    { "name": "Chicken breast", "grams": 500, "kcal": 600, "protein": 115, "fat": 13, "carbs": 0 },
    { "name": "Potato", "grams": 600, "kcal": 462, "protein": 12, "fat": 1, "carbs": 102 },
    { "food": "White rice, dry", "grams": 100 }
  ]
}`;
  const DISH_HELP = "One object. Needed: name and items. Each item is a food you already have, { food, grams } (by its name), or a new one in full: name, grams, kcal, protein, fat, carbs (and fiber, sugar, salt), the numbers being for those grams, which is also its weight in the dish; new ones are added to your foods. Optional: meal (breakfast, lunch, dinner, snack), tags, and cooked: the weight of the whole pot in grams, for a dish you log by what is on your plate. With no items, the dish's own kcal, protein, fat and carbs (and grams) make it a dish of one entry.";

  /** Copies text; where the page may not use the clipboard, through a selected field. */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
    const t = h("textarea", { style: "position:fixed;opacity:0" });
    t.value = text;
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* not allowed */ }
    t.remove();
    return ok;
  }

  /** The way in by JSON, as one block: what the format is, a template to Copy or put into the field, the field. */
  function jsonBox(sample, help) {
    const field = h("textarea", { class: "input code", rows: "10", spellcheck: "false", placeholder: "Paste the JSON here", "aria-label": "JSON" });
    const node = h("div", { class: "stack-sm", hidden: true },
      h("div", { class: "shint", text: help }),
      h("div", { class: "row" }, h("span", { class: "muted small grow", text: "Template" }),
        h("button", { class: "btn btn-sm", type: "button", onclick: CalUI.safe(async () => CalUI.toast((await copyText(sample)) ? "Template copied" : "Select the template and copy it")) }, CalUI.icon("copy"), "Copy"),
        h("button", { class: "btn btn-sm", type: "button", text: "Use it", title: "Put the template into the field to change it", onclick: () => { field.value = sample; field.focus(); } })),
      h("pre", { class: "codeblock", text: sample }),
      field);
    return { node, field };
  }

  function foodEditor() {
    const f = P.editingFood;
    const isNew = !f.key;
    const fields = {};
    // one line per parameter: its name, the field, its unit
    const mk = (key, label, unit) => {
      fields[key] = CalUI.numInput(f[key] === undefined || f[key] === null ? "" : f[key], { class: "input w-24 ftext", "aria-label": `${label}${unit ? ", " + unit : ""}` });
      return h("label", { class: "frow" }, h("span", { class: "grow", text: label }), fields[key], h("span", { class: "unit muted small", text: unit }));
    };
    const name = h("input", { class: "input", type: "text", value: f.name, placeholder: "Name", "aria-label": "Name" });
    const done = (food) => {
      P.editingFood = null;
      const after = P.afterFood;
      P.afterFood = null;
      if (after) after(food);
      else paint();
    };
    const saveForm = async () => {
      const v = Object.fromEntries(Object.keys(fields).map((k) => [k, Cal.typed(fields[k].value)]));
      if (!name.value.trim()) return CalUI.error(new Error("Give the food a name"));
      if (![v.kcal, v.p, v.f, v.c].every((n) => n >= 0)) return CalUI.error(new Error("Calories, protein, fat and carbs are needed (0 is fine)"));
      const food = { key: f.key, name: name.value.trim(), kcal: v.kcal, p: v.p, f: v.f, c: v.c };
      for (const k of ["fiber", "sugar", "salt"]) food[k] = Number.isFinite(v[k]) ? v[k] : 0;
      if (v.serving > 0) food.serving = v.serving;
      await S.saveFood(food);
      done(food);
    };

    // the same editor takes a food pasted as JSON, for a whole dish in one go
    const box = jsonBox(SAMPLE, FORMAT_HELP);
    const json = box.field;
    const saveJson = async () => {
      const foods = Cal.foodsFromJson(json.value);
      for (const food of foods) await S.saveFood(food);
      done(foods[foods.length - 1]);
      CalUI.toast(foods.length === 1 ? `Added ${foods[0].name}` : `Added ${foods.length} foods`);
    };
    const formPanel = h("div", { class: "stack-sm" },
      h("div", { class: "cat" }, h("span", { text: "Name" })), name,
      h("div", { class: "cat" }, h("span", { text: "Per 100 g" })),
      h("div", { class: "flist" }, mk("kcal", "Calories", "kcal"), mk("p", "Protein", "g"), mk("f", "Fat", "g"), mk("c", "Carbs", "g")),
      h("div", { class: "cat" }, h("span", { text: "Also" })),
      h("div", { class: "flist" }, mk("fiber", "Fiber", "g"), mk("sugar", "Sugar", "g"), mk("salt", "Salt", "g")),
      h("div", { class: "cat" }, h("span", { text: "Portion" })),
      h("div", { class: "flist" }, mk("serving", "Usual portion", "g")));
    const jsonPanel = box.node;

    const hint = h("div", { class: "shint", text: "All numbers are per 100 g." });
    let asJson = false;
    const save = h("button", { class: "btn btn-primary", text: "Save" });
    save.addEventListener("click", CalUI.safe(() => (asJson ? saveJson() : saveForm())));
    const modes = h("div", { class: "seg", role: "group", "aria-label": "How to add" }, [["form", "Fields"], ["json", "Paste JSON"]].map(([id, label]) =>
      h("button", { type: "button", "data-mode": id, "aria-pressed": String(id === "form"), text: label, onclick: () => {
        asJson = id === "json";
        for (const b of modes.children) b.setAttribute("aria-pressed", String(b.dataset.mode === id));
        formPanel.hidden = asJson;
        jsonPanel.hidden = !asJson;
        hint.hidden = asJson;
        save.textContent = asJson ? "Add" : "Save";
        (asJson ? json : name).focus();
      } })));
    setTimeout(() => (f.name ? fields.kcal : name).focus());
    return h("div", { class: "card" },
      h("div", { class: "row" }, h("h3", { class: "h-card grow", text: isNew ? "New food" : "Edit food" }), isNew ? modes : null),
      hint,
      formPanel, isNew ? jsonPanel : null,
      h("div", { class: "row" }, save, h("button", { class: "btn", text: "Cancel", onclick: () => done(null) })));
  }

  function presetEditor() {
    const p = P.editing;
    const isDish = p.cooked !== null && p.cooked !== undefined;
    const dirty = () => JSON.stringify(p) !== P.snapshot;
    const name = h("input", { class: "input grow", type: "text", value: p.name, placeholder: "Name, e.g. My breakfast", "aria-label": "Name", oninput: (e) => (p.name = e.target.value) });
    const cooked = CalUI.numInput(p.cooked || "", { class: "input w-24", "aria-label": "Weight of the whole pot in grams", oninput: (e) => (p.cooked = Cal.typed(e.target.value) || "") });
    const whole = h("input", { type: "checkbox", checked: isDish, onchange: (e) => { p.cooked = e.target.checked ? "" : null; paint(); } });
    const sum = h("div", { class: "summary" });
    const table = h("div", { class: "items" });
    const sumUp = () => {
      const t = CalUI.totals(p);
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
    const addFood = (food) => { p.items.push({ food: food.key, g: food.serving || 100 }); renderItems(); search.input.value = ""; search.render(); search.input.focus(); };
    const search = CalUI.foodSearch((x) => addFood(x.food), {
      usage, placeholder: "Search a food to add", lazy: true,
      onCreate: (q) => { P.editingFood = emptyFood(q); P.afterFood = (food) => { if (food) p.items.push({ food: food.key, g: food.serving || 100 }); paint(); }; paint(); },
    });
    const save = CalUI.safe(async () => {
      if (!p.name.trim()) return CalUI.error(new Error("Give it a name"));
      if (!p.items.length) return CalUI.error(new Error("Add at least one food"));
      if (p.items.some((it) => !(it.g > 0))) return CalUI.error(new Error("Every food needs its grams"));
      if (isDish && !(Number(p.cooked) > 0)) return CalUI.error(new Error("Weigh the whole pot when cooked and type its weight"));
      const tags = p.tags || [];
      await S.savePreset({ key: p.key, name: p.name.trim(), meal: p.meal || "", cooked: isDish ? Number(p.cooked) : null, items: p.items.map((it) => ({ food: it.food, g: it.g })), ...(tags.length ? { tags } : {}) });
      // the tags just used go to the front of the suggestions, at most five kept
      if (tags.length) {
        S.settings.recentTags = [...tags, ...(S.settings.recentTags || []).filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()))].slice(0, 5);
        S.saveSettings();
      }
      P.editing = null;
      paint();
    });
    const actions = h("div", { class: "row" });
    const showActions = () => {
      if (P.discard) {
        actions.replaceChildren(h("span", { class: "warn", text: "Throw away your changes?" }), h("button", { class: "btn btn-danger", text: "Discard", onclick: () => { P.editing = null; P.discard = false; paint(); } }), h("button", { class: "btn", text: "Keep editing", onclick: () => { P.discard = false; showActions(); } }));
      } else {
        actions.replaceChildren(h("button", { class: "btn btn-primary", text: asJson ? "Add" : "Save", onclick: asJson ? addJson : save }), h("button", { class: "btn", text: "Cancel", onclick: () => { if (!asJson && dirty()) { P.discard = true; showActions(); } else { P.editing = null; paint(); } } }));
      }
    };
    // a new set or dish can also come as JSON, whole
    const isNew = p.isNew || !p.key;
    const box = jsonBox(DISH_SAMPLE, DISH_HELP);
    let asJson = false;
    const addJson = CalUI.safe(async () => {
      const d = Cal.dishFromJson(box.field.value, (n) => S.foods.find((f) => f.key === n || f.name.toLowerCase() === String(n).trim().toLowerCase()));
      const made = new Map();
      const items = [];
      for (const it of d.items) {
        if (it.food) { items.push({ food: it.food, g: it.g }); continue; }
        const same = made.get(it.newFood.name.toLowerCase());
        if (same) { items.push({ food: same, g: it.g }); continue; }
        await S.saveFood(it.newFood);
        made.set(it.newFood.name.toLowerCase(), it.newFood.key);
        items.push({ food: it.newFood.key, g: it.g });
      }
      await S.savePreset({ name: d.name, meal: d.meal, cooked: d.cooked, items, ...(d.tags.length ? { tags: d.tags } : {}) });
      if (d.tags.length) {
        S.settings.recentTags = [...d.tags, ...(S.settings.recentTags || []).filter((t) => !d.tags.some((x) => x.toLowerCase() === t.toLowerCase()))].slice(0, 5);
        S.saveSettings();
      }
      P.editing = null;
      paint();
      CalUI.toast(`Added ${d.name}${made.size ? ` and ${made.size} new food${made.size > 1 ? "s" : ""}` : ""}`);
    });
    const builder = h("div", { class: "stack-sm" },
      h("div", { class: "row" }, name, CalUI.select([["", "Any meal"], ...Cal.MEALS], p.meal || "", (v) => (p.meal = v), "w-32")),
      tagField(p),
      h("label", { class: "row check" }, whole, h("span", { text: "Cooked as a whole: I weigh the pot and log what is on my plate" })),
      isDish ? h("div", { class: "row" }, h("span", { class: "muted", text: "Weight of the whole pot:" }), cooked, h("span", { class: "muted", text: "g (when you log it you can change it for a new batch)" })) : null,
      h("div", { class: "cat" }, h("span", { text: isDish ? "Ingredients, raw weight" : "Foods" })), table,
      h("div", { class: "row" }, search.input), search.list);
    const modes = h("div", { class: "seg", role: "group", "aria-label": "How to add" }, [["build", "Build"], ["json", "Paste JSON"]].map(([id, label]) =>
      h("button", { type: "button", "data-mode": id, "aria-pressed": String(id === "build"), text: label, onclick: () => {
        asJson = id === "json";
        for (const b of modes.children) b.setAttribute("aria-pressed", String(b.dataset.mode === id));
        builder.hidden = asJson;
        box.node.hidden = !asJson;
        sum.hidden = asJson;
        showActions();
        (asJson ? box.field : name).focus();
      } })));
    renderItems();
    showActions();
    if (!p.name) setTimeout(() => name.focus());
    return h("div", { class: "card editor" },
      h("div", { class: "row" }, h("h3", { class: "h-card grow", text: p.isNew || !p.key ? "New set or dish" : "Edit" }), isNew ? modes : null, sum),
      builder, isNew ? box.node : null,
      actions);
  }

  /** Tags of your own: type one and press Enter (or a comma); the last five you used are offered. */
  function tagField(p) {
    const box = h("div", { class: "row tagfield" });
    const input = h("input", { class: "input tag-input", type: "text", placeholder: "Add a tag", "aria-label": "Add a tag", maxlength: "24" });
    const has = (t) => p.tags.some((x) => x.toLowerCase() === t.toLowerCase());
    const add = (t) => { t = t.trim().replace(/,/g, ""); if (t && !has(t)) p.tags.push(t); input.value = ""; render(); input.focus(); };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(input.value); }
      else if (e.key === "Backspace" && !input.value && p.tags.length) { p.tags.pop(); render(); input.focus(); }
    });
    function render() {
      const offer = (S.settings.recentTags || []).filter((t) => !has(t));
      box.replaceChildren(
        ...p.tags.map((t, i) => h("span", { class: "tag tag-edit" }, t, h("button", { class: "tag-x", type: "button", title: `Remove ${t}`, "aria-label": `Remove ${t}`, onclick: () => { p.tags.splice(i, 1); render(); } }, CalUI.icon("close")))),
        input,
        ...offer.map((t) => h("button", { class: "chip chip-sm", type: "button", title: "Add this tag", onclick: () => add(t) }, `+ ${t}`)));
    }
    render();
    return box;
  }

  let list;
  function paint() {
    const r = root();
    if (P.editingFood) return r.replaceChildren(foodEditor());
    if (P.editing) return r.replaceChildren(presetEditor());
    const search = h("input", { class: "input grow", type: "search", placeholder: "Search your sets, dishes and foods", value: P.query, "aria-label": "Search", oninput: (e) => { P.query = e.target.value; list.replaceChildren(...rows()); } });
    const add = h("details", { class: "menu" },
      h("summary", { class: "btn btn-primary" }, CalUI.icon("plus"), "Add", CalUI.icon("chevronDown")),
      h("div", { class: "menu-pop" },
        h("button", { class: "menu-item", text: "Set or dish", onclick: () => { startEdit({ name: "", meal: "", cooked: null, items: [], isNew: true }); paint(); } }),
        h("button", { class: "menu-item", text: "Food", onclick: () => { P.editingFood = emptyFood(""); paint(); } })));
    list = h("div", { class: "plist" }, ...rows());
    r.replaceChildren(h("div", { class: "row" }, search, add), list);
  }

  window.CalPresets = {
    show: paint,
    /** Opens the editor on a new set (from a meal in the diary). */
    create: (preset) => { P.editingFood = null; startEdit({ ...preset, isNew: true }); App.show("presets"); },
    /** Opens the food editor with a name; `after(food|null)` runs when it is saved or cancelled. */
    newFood: (name, after) => { P.editing = null; P.editingFood = emptyFood(name); P.afterFood = after; App.show("presets"); },
  };
})();
