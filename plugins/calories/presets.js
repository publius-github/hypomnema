"use strict";
// Calories > Library: what the log search finds, kept here; nothing is logged from this
// tab. Your own sets and dishes on top, then the built-in dishes and the food base,
// folded. A set is foods you log as they are (your usual breakfast); a dish keeps the
// weight of the whole finished thing, and you log the grams you ate. (In the files both
// are "presets"; a dish has `cooked`, its whole weight, a set has `cooked: null`.)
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
    const info = kind === "recipe" ? `${Math.round((t.kcal / p.cooked) * 100)} kcal / 100 g · ${CalUI.contents(p)}` : `${Math.round(t.kcal)} kcal · ${CalUI.contents(p)}`;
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
  const SAMPLE = `// EXAMPLE - the values are made up: replace every one with your own (these // notes may stay)
{
  "name": "Borscht, a bowl", // required
  "grams": 350,              // optional: the weight the numbers are for, 100 if left out
  "kcal": 210,               // required
  "protein": 9,              // required
  "fat": 8,                  // required
  "carbs": 26,               // required
  "fiber": 4,                // optional
  "sugar": 8,                // optional
  "salt": 2.1                // optional
}`;
  const FORMAT_HELP = "One object, or a list of them. Needed (marked required in the template): name, kcal, protein, fat, carbs. Optional: fiber, sugar, salt, and grams: the weight the numbers are for (100 if left out), so a whole dish goes in as it is, stored per 100 g with that weight as its usual portion.";

  /** A dish as the JSON the dish editor takes: the usual one, ready and given by its totals; or from items. */
  const DISH_READY = `// EXAMPLE - the values are made up: replace every one with your own (these // notes may stay)
{
  "name": "Beef goulash", // required
  "grams": 1600,          // optional: the weight of the whole dish the numbers are for, 100 if left out
  "kcal": 2080,           // required
  "protein": 152,         // required
  "fat": 112,             // required
  "carbs": 120,           // required
  "portions": 4,          // optional: how many portions it makes; logging then says how many grams one is
  "meal": "dinner",       // optional: breakfast, lunch, dinner or snack
  "tags": ["goulash"],    // optional: leave it out for none
  "fiber": 16,            // optional
  "sugar": 24,            // optional
  "salt": 12              // optional
}`;
  const DISH_ITEMS = `// EXAMPLE - the values are made up: replace every one with your own (these // notes may stay)
{
  "name": "Chicken soup", // required
  "items": [              // required here: the ingredients
    // a food given in full: name, grams, kcal, protein, fat, carbs are all required (the numbers are for those grams)
    { "name": "Chicken breast", "grams": 500, "kcal": 600, "protein": 115, "fat": 13, "carbs": 0 },
    { "name": "Potato", "grams": 600, "kcal": 462, "protein": 12, "fat": 1, "carbs": 102 },
    // or one you already have, by its name: food and grams are required
    { "food": "White rice, dry", "grams": 100 }
  ],
  "cooked": 2500,         // optional: what the finished whole weighs (default: the sum of the items)
  "portions": 5,          // optional: how many portions it makes
  "meal": "lunch",        // optional
  "tags": ["soup"]        // optional: leave it out for none
}`;
  const DISH_HELP = "One object. The usual way is a ready dish: name, grams (the weight those numbers are for, 100 if left out) and kcal, protein, fat, carbs (fiber, sugar, salt are optional). You log it by the grams you ate. Or give items: each a food you already have, { food, grams } (by its name), or a new one in full; the dish then weighs the sum of its items, unless cooked says what the finished whole weighs. Optional: portions (how many portions the whole dish makes, so logging can say how many grams one is), meal (breakfast, lunch, dinner, snack) and tags. The templates are examples with made-up values; their // notes mark what is required and what is optional, and may stay in what you paste.";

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

  /** The way in by JSON, as one block: what the format is, templates to Copy or put into the field, the field.
   *  `samples`: [[label, text], ...]. */
  function jsonBox(samples, help) {
    const field = h("textarea", { class: "input code", rows: "10", spellcheck: "false", placeholder: "Paste the JSON here", "aria-label": "JSON" });
    const sample = ([label, text]) => [
      h("div", { class: "row" }, h("span", { class: "muted small grow", text: label }),
        h("button", { class: "btn btn-sm", type: "button", onclick: CalUI.safe(async () => CalUI.toast((await copyText(text)) ? "Template copied" : "Select the template and copy it")) }, CalUI.icon("copy"), "Copy"),
        h("button", { class: "btn btn-sm", type: "button", text: "Use it", title: "Put the template into the field to change it", onclick: () => { field.value = text; field.focus(); } })),
      h("pre", { class: "codeblock", text }),
    ];
    const node = h("div", { class: "stack-sm", hidden: true }, h("div", { class: "shint", text: help }), ...samples.flatMap(sample), field);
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
    const box = jsonBox([["Template", SAMPLE]], FORMAT_HELP);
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
    const cooked = CalUI.numInput(p.cooked || "", { class: "input w-24", "aria-label": "Weight of the whole finished dish in grams", oninput: (e) => (p.cooked = Cal.typed(e.target.value) || "") });
    const portionsField = CalUI.numInput(p.portions || "", { class: "input w-24", "aria-label": "How many portions the whole dish makes", oninput: (e) => (p.portions = Cal.typed(e.target.value) || "") });
    const whole = h("input", { type: "checkbox", checked: isDish, onchange: (e) => { p.cooked = e.target.checked ? "" : null; paint(); } });
    const sum = h("div", { class: "summary" });
    const table = h("div", { class: "items" });
    const sumUp = () => {
      const t = CalUI.totals(p);
      const per = isDish && Number(p.cooked) > 0 ? ` · ${Math.round((t.kcal / p.cooked) * 100)} kcal per 100 g` : "";
      sum.replaceChildren(h("span", { class: "big-sm", text: `${Math.round(t.kcal)} kcal` }), h("span", { class: "muted", text: ` protein ${Math.round(t.p)} · fat ${Math.round(t.f)} · carbs ${Math.round(t.c)} g${per}` }));
    };
    const renderItems = () => {
      table.replaceChildren(...[
        p.items.length ? h("div", { class: "irow ihead small muted" }, h("span", { class: "grow", text: "Food" }), h("span", { class: "icol", text: isDish ? "Raw g" : "Grams" }), h("span", { class: "icol", text: "kcal" }), h("span", { class: "ix" })) : null,
        ...p.items.map((it, i) => {
          const food = CalUI.foodOf(it);
          const kc = h("span", { class: "icol muted", text: food ? String(Math.round((food.kcal * (Number(it.g) || 0)) / 100)) : "" });
          const g = CalUI.numInput(it.g, { class: "input icol", "aria-label": `Grams of ${food ? food.name : "food"}` });
          g.addEventListener("input", () => { it.g = Cal.typed(g.value) || 0; if (food) kc.textContent = String(Math.round((food.kcal * it.g) / 100)); sumUp(); });
          return h("div", { class: "item" }, h("div", { class: "row" }, h("span", { class: "grow name", text: food ? food.name : "(removed food)" }), g, kc, h("span", { class: "ix" }, CalUI.iconButton("close", `Remove ${food ? food.name : "food"}`, () => { p.items.splice(i, 1); renderItems(); }, "danger"))));
        }),
        !p.items.length ? h("div", { class: "muted small", text: "No foods yet. Search below and press a food or a dish to add it." }) : null].flat().filter(Boolean));
      sumUp();
    };
    const addFood = (food) => { p.items.push({ food: food.key, g: food.serving || 100 }); renderItems(); search.input.value = ""; search.render(); search.input.focus(); };
    // another dish or set of yours goes in as a food of its own numbers (a copy: later changes to it do not follow)
    const addDish = (preset) => {
      const portion = Cal.portionGrams(preset.cooked, preset.portions);
      p.items.push({ inline: CalUI.asFood(preset), g: portion || 100 });
      renderItems(); search.input.value = ""; search.render(); search.input.focus();
    };
    const search = CalUI.foodSearch((x) => (x.kind === "food" ? addFood(x.food) : addDish(x.preset)), {
      usage, placeholder: "Search a food or one of your dishes to add", lazy: true, presets: true, skip: p.key,
      describe: (x) => (x.kind === "food" ? CalUI.describe(x) : `${Math.round(CalUI.asFood(x.preset).kcal)} kcal / 100 g · a dish: its numbers are copied in`),
      onCreate: (q) => { P.editingFood = emptyFood(q); P.afterFood = (food) => { if (food) p.items.push({ food: food.key, g: food.serving || 100 }); paint(); }; paint(); },
    });
    const save = CalUI.safe(async () => {
      if (!p.name.trim()) return CalUI.error(new Error("Give it a name"));
      if (!p.items.length) return CalUI.error(new Error("Add at least one food"));
      if (p.items.some((it) => !(it.g > 0))) return CalUI.error(new Error("Every food needs its grams"));
      if (isDish && !(Number(p.cooked) > 0)) return CalUI.error(new Error("Type what the whole finished dish weighs"));
      const tags = p.tags || [];
      await S.savePreset({ key: p.key, name: p.name.trim(), meal: p.meal || "", cooked: isDish ? Number(p.cooked) : null, items: p.items.map((it) => ({ ...(it.inline ? { inline: it.inline } : { food: it.food }), g: it.g })), ...(isDish && Number(p.portions) > 0 ? { portions: Number(p.portions) } : {}), ...(tags.length ? { tags } : {}) });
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
    const box = jsonBox([["A ready dish: the usual way", DISH_READY], ["From ingredients", DISH_ITEMS]], DISH_HELP);
    let asJson = false;
    const addJson = CalUI.safe(async () => {
      const d = Cal.dishFromJson(box.field.value, (n) => S.foods.find((f) => f.key === n || f.name.toLowerCase() === String(n).trim().toLowerCase()));
      const items = d.items.map((it) => ({ ...(it.inline ? { inline: it.inline } : { food: it.food }), g: it.g }));
      // tags that came with the JSON stay on the dish: they do not become the suggestions of the tag field
      await S.savePreset({ name: d.name, meal: d.meal, cooked: d.cooked, items, ...(d.portions ? { portions: d.portions } : {}), ...(d.tags.length ? { tags: d.tags } : {}) });
      P.editing = null;
      paint();
      CalUI.toast(`Added ${d.name}`);
    });
    const builder = h("div", { class: "stack-sm" },
      h("div", { class: "row" }, name, CalUI.select([["", "Any meal"], ...Cal.MEALS], p.meal || "", (v) => (p.meal = v), "w-32")),
      tagField(p),
      h("label", { class: "row check" }, whole, h("span", { text: "A dish: I log the grams I ate of the whole (not a fixed set)" })),
      isDish ? h("div", { class: "row" }, h("span", { class: "muted", text: "The whole dish weighs:" }), cooked, h("span", { class: "muted", text: "g when finished; the calories are counted per 100 g of that" })) : null,
      isDish ? h("div", { class: "row" }, h("span", { class: "muted", text: "Makes (optional):" }), portionsField, h("span", { class: "muted", text: "portions; logging then says how many grams one is" })) : null,
      h("div", { class: "cat" }, h("span", { text: isDish ? "Ingredients" : "Foods" })), table,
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
        input,
        ...p.tags.map((t, i) => h("span", { class: "tag tag-edit" }, t, h("button", { class: "tag-x", type: "button", title: `Remove ${t}`, "aria-label": `Remove ${t}`, onclick: () => { p.tags.splice(i, 1); render(); } }, CalUI.icon("close")))),
        ...offer.map((t) => h("button", { class: "chip chip-sm", type: "button", title: "Add this tag", onclick: () => add(t) }, `+ ${t}`)));
    }
    render();
    return box;
  }


  // ---- the phone ---------------------------------------------------------------------------
  // The app's phone screens (hyKit): the search at the top, the list as plain rows under
  // captions (Built-in dishes and Foods fold under theirs), the Day's add row at the bottom.
  // A row opens its editor on a screen of its own, as the app's settings: one row a value,
  // a tap opens a sheet; Duplicate, Hide and Delete are at the editor's foot.
  const K = () => window.hyKit;
  const textParse = (t) => (String(t).trim() ? String(t).trim() : undefined);

  const presetInfo = (p) => {
    const t = CalUI.totals(p);
    const tags = (p.tags || []).map((x) => `#${x}`).join(" ");
    const figures = CalUI.kindOf(p) === "recipe" ? `${Math.round((t.kcal / p.cooked) * 100)} kcal / 100 g` : `${Math.round(t.kcal)} kcal`;
    return [tags, figures, CalUI.contents(p)].filter(Boolean).join(" · ");
  };
  const foodInfo = (f) => `${Math.round(f.kcal)} kcal · protein ${f.p} · fat ${f.f} · carbs ${f.c}${f.serving ? ` · portion ${f.serving} g` : ""}`;
  const presetRowPhone = (p) => K().listRow({ title: p.name, sub: presetInfo(p), onClick: () => openPresetPhone(JSON.parse(JSON.stringify(p))) });
  const foodRowPhone = (f) => K().listRow({ title: f.name, sub: foodInfo(f), onClick: () => openFoodPhone({ ...f }) });

  function rowsPhone() {
    const k = K();
    const q = P.query.trim().toLowerCase();
    if (q) {
      const words = q.split(/\s+/);
      const hit = (name, tags) => CalUI.matches(words, name, tags);
      const presets = S.presets.filter((p) => hit(p.name, p.tags)).sort((a, b) => (a.builtIn ? 1 : 0) - (b.builtIn ? 1 : 0) || byUse(a, b));
      const foods = S.foods.filter((f) => hit(f.name)).sort((a, b) => (CalUI.ownFood(a) ? 0 : 1) - (CalUI.ownFood(b) ? 0 : 1) || byUse(a, b));
      if (!presets.length && !foods.length) return [k.section({ footer: "Nothing found." }, k.actionRow({ label: `Create food “${P.query.trim()}”`, onClick: () => openFoodPhone(emptyFood(P.query.trim())) }))];
      return [k.section({ title: "Found", aside: String(presets.length + foods.length) }, ...presets.map(presetRowPhone), ...foods.slice(0, 60).map(foodRowPhone))];
    }
    const mine = S.presets.filter((p) => !p.builtIn).sort(byUse);
    const myFoods = S.foods.filter(CalUI.ownFood).sort(byUse);
    const built = S.presets.filter((p) => p.builtIn).sort((a, b) => a.name.localeCompare(b.name));
    const hiddenDishes = S.ownPresets.filter((o) => o.deleted).length;
    const hiddenFoods = S.ownFoods.filter((o) => o.deleted).length;
    const restore = (n, fn) => (n ? k.actionRow({ label: "Show the hidden ones again", hint: `${n} hidden`, trailing: null, onClick: CalUI.safe(async () => { await fn(); paint(); }) }) : null);
    const fold = (title, n, open, toggle, rows) => k.section({ title: `${open ? "▾" : "▸"} ${title}`, aside: String(n), onTitle: toggle }, ...(open ? rows() : []));
    return [
      mine.length || myFoods.length
        ? k.section({ title: "Yours", aside: String(mine.length + myFoods.length) }, ...mine.map(presetRowPhone), ...myFoods.map(foodRowPhone))
        : k.section({ title: "Yours", footer: "Your sets and dishes go here. The quickest way to make a set: log a meal once, then tap its name in the diary and Save as set." }),
      fold("Built-in dishes", built.length, P.openBuilt, () => { P.openBuilt = !P.openBuilt; paint(); }, () => [...built.map(presetRowPhone), restore(hiddenDishes, S.restorePresets)]),
      fold("Foods", S.foods.length, P.openFoods, () => { P.openFoods = !P.openFoods; paint(); }, () => [...S.foods.slice().sort((a, b) => a.name.localeCompare(b.name)).map(foodRowPhone), restore(hiddenFoods, S.restoreFoods)]),
    ];
  }

  /** Throw away the changes? A sheet; `proceed` closes the editor. */
  const confirmLeave = (proceed) => K().sheet({ title: "Throw away your changes?" }, (close) => [
    K().actionRow({ label: "Discard", danger: true, trailing: null, onClick: () => { close(); proceed(); } }),
    K().actionRow({ label: "Keep editing", trailing: null, onClick: close }),
  ]);

  /** The JSON way in, on the phone: the format, a template to put in the field, the field, Add. */
  function jsonScreen({ label, samples, help, add }) {
    const k = K();
    const field = k.textarea({ rows: "12", spellcheck: "false", placeholder: "Paste the JSON here", "aria-label": "JSON" });
    k.screen({ label }, (close) => [
      k.section({ footer: help }, ...samples.map(([title, text]) => k.actionRow({ label: `Put in: ${title}`, hint: "An example with made-up values, to change", trailing: null, onClick: () => { field.value = text; field.focus(); } }))),
      k.section({ title: "JSON" }, k.block(field)),
      k.primary({ label: "Add", onClick: CalUI.safe(async () => { await add(field.value); close(); }) }),
    ]);
  }

  // ---- the phone's editors: a form on a screen, as Diaita's (the fields in sight, typed in
  // place), not a settings list where each value opens a sheet of its own --------------------

  /** A number typed in a form field: "," as the decimal mark; "" when empty; NaN when not a number. */
  const numOf = (text) => {
    const t = String(text).trim().replace(",", ".");
    return t === "" ? "" : Number(t);
  };
  /** A form field's number: "", or a value of 0 or more. */
  const okNum = (v) => v === "" || (Number.isFinite(v) && v >= 0);
  const shown = (v) => (v === "" || v === undefined || v === null ? "" : String(v));

  /** A food's editor: its name, per 100 g in a grid of fields, the extras, the usual portion;
   *  Save; then Hide or Delete. */
  function openFoodPhone(f, after) {
    const k = K();
    const isNew = !f.key;
    const builtIn = !isNew && window.CalSeed.foods.some((r) => r[0] === f.key);
    const mine = !isNew && CalUI.ownFood(f);
    const start = JSON.stringify(f);
    let saved = false;
    let scr;
    const finish = (food) => { saved = true; scr.close(); if (after) after(food); else paint(); };
    let save;
    const ok = () => f.name.trim() && ["kcal", "p", "f", "c"].every((key) => f[key] !== "" && okNum(f[key])) && ["fiber", "sugar", "salt", "serving"].every((key) => okNum(f[key] === undefined ? "" : f[key]));
    const sync = () => { if (save) save.disabled = !ok(); };
    const num = (key, label, unit) => k.labeled({ label: `${label}, ${unit}` }, k.input({
      type: "text", inputmode: "decimal", value: shown(f[key]), placeholder: "0", "aria-label": label,
      oninput: (e) => { f[key] = numOf(e.target.value); e.target.classList.toggle("bad-field", !okNum(f[key])); sync(); },
    }));
    scr = k.screen({
      label: isNew ? "New food" : builtIn ? "Built-in food" : "Food",
      onClose: () => { if (!saved && after) after(null); },
      leave: (proceed) => (JSON.stringify(f) === start ? true : (confirmLeave(proceed), false)),
    }, (close) => {
      save = h("button", { type: "button", class: "hk-primary form-save", text: "Save", onclick: CalUI.safe(async () => {
        if (!ok()) return;
        const food = { key: f.key, name: f.name.trim(), kcal: f.kcal, p: f.p, f: f.f, c: f.c };
        for (const key of ["fiber", "sugar", "salt"]) food[key] = Number(f[key]) > 0 ? f[key] : 0;
        if (Number(f.serving) > 0) food.serving = f.serving;
        await S.saveFood(food);
        finish(food);
      }) });
      sync();
      return h("div", { class: "form-page" },
        k.labeled({ label: "Name" }, k.input({ type: "text", value: f.name, placeholder: "What it is", "aria-label": "Name", oninput: (e) => { f.name = e.target.value; sync(); } })),
        h("h3", { class: "form-head", text: "Per 100 g" }),
        h("div", { class: "form-grid" }, num("kcal", "Calories", "kcal"), num("p", "Protein", "g"), num("f", "Fat", "g"), num("c", "Carbs", "g")),
        h("h3", { class: "form-head", text: "Also, if you know them" }),
        h("div", { class: "form-grid form-grid-3" }, num("fiber", "Fiber", "g"), num("sugar", "Sugar", "g"), num("salt", "Salt", "g")),
        k.labeled({ label: "Usual portion, g", hint: "Offered when you log it" }, k.input({ type: "text", inputmode: "decimal", value: shown(f.serving), placeholder: "None", "aria-label": "Usual portion", oninput: (e) => { f.serving = numOf(e.target.value); sync(); } })),
        save,
        isNew
          ? h("button", { type: "button", class: "hk-secondary form-wide", text: "Paste JSON instead", onclick: () => { saved = true; close(); jsonScreen({
            label: "Foods as JSON", samples: [["Template", SAMPLE]], help: FORMAT_HELP,
            add: async (text) => {
              const foods = Cal.foodsFromJson(text);
              for (const food of foods) await S.saveFood(food);
              CalUI.toast(foods.length === 1 ? `Added ${foods[0].name}` : `Added ${foods.length} foods`);
              if (after) after(foods[foods.length - 1]); else paint();
            },
          }); } })
          : h("button", { type: "button", class: "hk-danger-button form-wide", text: builtIn ? "Hide this food" : "Delete this food", onclick: CalUI.safe(async () => {
            const backup = { ...JSON.parse(start) };
            await S.deleteFood(f.key);
            finish(null);
            CalUI.toast(`${builtIn ? "Hid" : "Deleted"} ${backup.name}`, "Undo", async () => { if (builtIn && !mine) await S.restoreFood(backup.key); else await S.saveFood(backup); paint(); });
          }) }));
    });
  }

  /** The tags of a set or dish in a sheet: each to take off, a field to add one, the recent ones offered. */
  function tagsSheet(p, done) {
    const k = K();
    const has = (t) => p.tags.some((x) => x.toLowerCase() === t.toLowerCase());
    k.sheet({ title: "Tags" }, (close) => [
      ...p.tags.map((t, i) => k.actionRow({ label: t, hint: "Tap to take it off", trailing: "✕", onClick: () => { p.tags.splice(i, 1); close(); done(); } })),
      ...(S.settings.recentTags || []).filter((t) => !has(t)).map((t) => k.actionRow({ label: `+ ${t}`, hint: "Used lately", trailing: null, onClick: () => { p.tags.push(t); close(); done(); } })),
      k.inputForm({ label: "New tag", initial: "", placeholder: "New tag", action: "Add", parse: (t) => { const v = String(t).trim().replace(/,/g, ""); return v && v.length <= 24 && !has(v) ? v : undefined; }, onSet: (v) => { p.tags.push(v); close(); done(); } }),
    ]);
  }

  /** A set's or dish's editor (as Diaita's): the name, the meal, set or dish with a dish's
   *  weight and portions, the tags, its foods as cards (a tap sets the grams, ✕ takes it
   *  out), Add a food, Save; then Duplicate (Copy to yours) and Delete (Hide). The fields are
   *  typed in place; only the parts that follow from them repaint, so the keyboard stays. */
  function openPresetPhone(p) {
    const k = K();
    startEdit(p);
    const isNew = p.isNew || !p.key;
    const start = P.snapshot;
    let saved = false;
    let scr;
    const isDish = () => p.cooked !== null && p.cooked !== undefined;
    const done = () => { saved = true; P.editing = null; scr.close(); paint(); };
    const ok = () => p.name.trim() && p.items.length && p.items.every((it) => it.g > 0) && (!isDish() || Number(p.cooked) > 0);

    // the parts that follow from the fields: repainted in place
    const itemsBox = h("div", { class: "form-items" });
    const totalsLine = h("span", { class: "form-aside" });
    const perLine = h("span", { class: "hk-hint" });
    const tagsBox = h("div", { class: "form-tags" });
    const dishBox = h("div", { class: "form-dish" });
    const save = h("button", { type: "button", class: "hk-primary form-save", text: "Save" });
    const sync = () => {
      const t = CalUI.totals(p);
      totalsLine.textContent = p.items.length ? `${Math.round(t.kcal)} kcal · P ${Math.round(t.p)} · F ${Math.round(t.f)} · C ${Math.round(t.c)}` : "";
      perLine.textContent = isDish() && Number(p.cooked) > 0 && p.items.length
        ? `${Math.round((t.kcal / p.cooked) * 100)} kcal per 100 g of the finished dish${Number(p.portions) > 0 ? ` · a portion ≈ ${Cal.portionGrams(Number(p.cooked), Number(p.portions))} g` : ""}`
        : isDish() ? "Weigh it finished: you then log the grams you ate." : "";
      save.disabled = !ok();
    };
    const gramsOf = (it, i) => {
      const food = CalUI.foodOf(it);
      CalUI.gramsSheet({
        title: food ? food.name : "(removed food)", per100: food || { kcal: 0 }, grams: it.g, quick: CalUI.quickOf(food && food.serving),
        rows: (close) => k.section({}, k.actionRow({ label: "Remove", danger: true, trailing: null, onClick: () => { close(); p.items.splice(i, 1); paintItems(); } })),
        onSet: (g) => { it.g = g; paintItems(); },
      });
    };
    function paintItems() {
      itemsBox.replaceChildren(...(p.items.length ? p.items.map((it, i) => {
        const food = CalUI.foodOf(it);
        const g = Number(it.g) || 0;
        return h("div", { class: "item-card" },
          h("button", { type: "button", class: "item-card-main", onclick: () => gramsOf(it, i) },
            h("span", { class: "item-card-name", text: food ? food.name : "(removed food)" }),
            h("span", { class: "hk-hint", text: `${CalUI.fmt(Cal.r1(g))} g · ${food ? Math.round((food.kcal * g) / 100) : 0} kcal` })),
          h("button", { type: "button", class: "item-card-remove", title: "Take it out", "aria-label": `Take out ${food ? food.name : "this food"}`, onclick: () => { p.items.splice(i, 1); paintItems(); } }, CalUI.icon("close")));
      }) : [h("p", { class: "hk-hint", text: "Nothing in it yet." })]));
      sync();
    }
    function paintTags() {
      tagsBox.replaceChildren(
        ...p.tags.map((t, i) => h("button", { type: "button", class: "chip", title: "Take it off", onclick: () => { p.tags.splice(i, 1); paintTags(); } }, `${t} ✕`)),
        h("button", { type: "button", class: "chip", text: "+ Tag", onclick: () => tagsSheet(p, paintTags) }));
    }
    function paintDish() {
      dishBox.replaceChildren(...(isDish() ? [h("div", { class: "form-grid" },
        k.labeled({ label: "Whole dish, g" }, k.input({ type: "text", inputmode: "decimal", value: Number(p.cooked) > 0 ? String(p.cooked) : "", placeholder: "Weighed finished", "aria-label": "Whole dish weighs, g", oninput: (e) => { const v = numOf(e.target.value); p.cooked = v === "" || !(v > 0) ? "" : v; sync(); } })),
        k.labeled({ label: "Portions" }, k.input({ type: "text", inputmode: "numeric", value: Number(p.portions) > 0 ? String(p.portions) : "", placeholder: "Optional", "aria-label": "Portions it makes", oninput: (e) => { const v = numOf(e.target.value); p.portions = v > 0 ? Math.round(v) : ""; sync(); } }))),
      ] : []), perLine);
      sync();
    }
    const addItem = () => {
      const pick = (x) => {
        found.close();
        // the grams asked at once (a food at its usual portion, a dish at one portion of it)
        const food = x.kind === "food" ? x.food : CalUI.asFood(x.preset);
        const g = x.kind === "food" ? x.food.serving || 100 : Cal.portionGrams(x.preset.cooked, x.preset.portions) || 100;
        CalUI.gramsSheet({
          title: x.name, per100: food, grams: g, action: "Add", quick: CalUI.quickOf(x.kind === "food" ? x.food.serving : Cal.portionGrams(x.preset.cooked, x.preset.portions)),
          onSet: (grams) => { p.items.push(x.kind === "food" ? { food: x.food.key, g: grams } : { inline: food, g: grams }); paintItems(); },
        });
      };
      const search = CalUI.foodSearch(pick, {
        phone: true, usage, placeholder: "Search a food or one of your dishes", presets: true, skip: p.key,
        describe: (x) => (x.kind === "food" ? CalUI.describe(x) : `${Math.round(CalUI.asFood(x.preset).kcal)} kcal / 100 g · a dish: its numbers are copied in`),
        onCreate: (q) => { found.close(); openFoodPhone(emptyFood(q), (food) => { if (food) pick({ kind: "food", food, name: food.name, key: food.key }); }); },
      });
      const found = k.screen({ label: isDish() ? "Add an ingredient" : "Add a food" }, () => [h("div", { class: "hk-search" }, search.input), search.list]);
      setTimeout(() => search.input.focus(), 0);
    };
    save.addEventListener("click", CalUI.safe(async () => {
      if (!ok()) return;
      const tags = p.tags || [];
      await S.savePreset({ key: p.key, name: p.name.trim(), meal: p.meal || "", cooked: isDish() ? Number(p.cooked) : null, items: p.items.map((it) => ({ ...(it.inline ? { inline: it.inline } : { food: it.food }), g: it.g })), ...(isDish() && Number(p.portions) > 0 ? { portions: Number(p.portions) } : {}), ...(tags.length ? { tags } : {}) });
      if (tags.length) {
        S.settings.recentTags = [...tags, ...(S.settings.recentTags || []).filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()))].slice(0, 5);
        S.saveSettings();
      }
      done();
    }));

    scr = k.screen({
      label: isNew ? "New set or dish" : p.builtIn ? "Built-in dish" : isDish() ? "Dish" : "Set",
      onClose: () => { if (!saved) P.editing = null; },
      leave: (proceed) => (JSON.stringify(p) === start ? true : (confirmLeave(proceed), false)),
    }, () => {
      const kindHint = h("span", { class: "hk-hint", text: isDish() ? "Cooked as a whole: you log the grams you ate." : "Foods logged together, all at once." });
      const name = k.textarea({ rows: "1", class: "hk-textarea form-name", placeholder: "Its name", "aria-label": "Name", oninput: (e) => { p.name = e.target.value; grow(e.target); sync(); } });
      name.value = p.name;
      const grow = (el) => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
      setTimeout(() => grow(name), 0);
      paintItems();
      paintTags();
      paintDish();
      return h("div", { class: "form-page" },
        k.labeled({ label: "Name" }, name),
        k.labeled({ label: "Kind", hint: kindHint }, k.segmented({ label: "Kind", options: [{ value: "set", label: "Set" }, { value: "dish", label: "Dish" }], value: isDish() ? "dish" : "set", onChange: (v) => {
          p.cooked = v === "dish" ? "" : null;
          kindHint.textContent = v === "dish" ? "Cooked as a whole: you log the grams you ate." : "Foods logged together, all at once.";
          paintDish();
        } })),
        dishBox,
        k.labeled({ label: "Meal" }, k.segmented({ label: "Meal", options: [{ value: "", label: "Any" }, ...Cal.MEALS.map(([value, label]) => ({ value, label }))], value: p.meal || "", onChange: (v) => { p.meal = v; } })),
        h("div", { class: "hk-labeled" }, h("span", { class: "hk-caption", text: "Tags" }), tagsBox),
        h("div", { class: "form-head-row" }, h("h3", { class: "form-head", text: isDish() ? "Ingredients" : "Foods" }), totalsLine),
        itemsBox,
        h("button", { type: "button", class: "hk-secondary form-wide", onclick: addItem }, CalUI.icon("plus"), isDish() ? "Add an ingredient" : "Add a food"),
        save,
        isNew
          ? h("button", { type: "button", class: "hk-secondary form-wide", text: "Paste JSON instead", onclick: () => { saved = true; P.editing = null; scr.close(); jsonScreen({
            label: "A dish as JSON", samples: [["a ready dish", DISH_READY], ["from ingredients", DISH_ITEMS]], help: DISH_HELP,
            add: async (text) => {
              const d = Cal.dishFromJson(text, (n) => S.foods.find((f) => f.key === n || f.name.toLowerCase() === String(n).trim().toLowerCase()));
              const items = d.items.map((it) => ({ ...(it.inline ? { inline: it.inline } : { food: it.food }), g: it.g }));
              await S.savePreset({ name: d.name, meal: d.meal, cooked: d.cooked, items, ...(d.portions ? { portions: d.portions } : {}), ...(d.tags.length ? { tags: d.tags } : {}) });
              paint();
              CalUI.toast(`Added ${d.name}`);
            },
          }); } })
          : h("div", { class: "form-row" },
            h("button", { type: "button", class: "hk-secondary", text: p.builtIn ? "Copy to yours" : "Duplicate", onclick: () => {
              const c = JSON.parse(start); c.name = c.builtIn ? c.name : `${c.name} (copy)`; delete c.key; delete c.builtIn; c.isNew = true;
              saved = true; scr.close(); openPresetPhone(c);
            } }),
            h("button", { type: "button", class: "hk-danger-button", text: p.builtIn ? "Hide" : "Delete", onclick: CalUI.safe(async () => {
              const backup = JSON.parse(start);
              await S.deletePreset(backup.key);
              done();
              CalUI.toast(`${backup.builtIn ? "Hid" : "Deleted"} ${backup.name}`, "Undo", async () => { if (backup.builtIn) await S.restorePreset(backup.key); else await S.savePreset(backup); paint(); });
            }) })));
    });
  }

  let listPhone;
  function paintPhone() {
    const k = K();
    const search = k.field({ type: "search", placeholder: "Search sets, dishes, foods", value: P.query, "aria-label": "Search", oninput: (e) => { P.query = e.target.value; listPhone.replaceChildren(...rowsPhone()); } });
    listPhone = h("div", { class: "hk-list" }, ...rowsPhone());
    // as the Lists index's foot: what to make, its name, Add; the editor opens on it
    const add = k.addRow({
      placeholder: "Name of the new one", kinds: [{ value: "set", label: "Set" }, { value: "dish", label: "Dish" }, { value: "food", label: "Food" }],
      kind: P.addKind || "set", onKind: (v) => { P.addKind = v; },
      onAdd: (name, kind) => {
        P.addKind = kind;
        if (kind === "food") openFoodPhone(emptyFood(name));
        else openPresetPhone({ name, meal: "", cooked: kind === "dish" ? "" : null, items: [], isNew: true });
      },
    });
    root().replaceChildren(h("div", { class: "hk-bleed library-phone" }, h("div", { class: "hk-search" }, search), listPhone, add));
  }

  let list;
  function paint() {
    if (CalUI.compact()) return paintPhone();
    const r = root();
    if (P.editingFood) return r.replaceChildren(foodEditor());
    if (P.editing) return r.replaceChildren(presetEditor());
    const search = h("input", { class: "input grow", type: "search", placeholder: "Search sets, dishes, foods", value: P.query, "aria-label": "Search", oninput: (e) => { P.query = e.target.value; list.replaceChildren(...rows()); } });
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
    create: (preset) => {
      if (CalUI.compact()) return openPresetPhone({ tags: [], ...preset, isNew: true });
      P.editingFood = null; startEdit({ ...preset, isNew: true }); App.show("presets");
    },
    /** Opens the food editor with a name; `after(food|null)` runs when it is saved or cancelled. */
    newFood: (name, after) => {
      if (CalUI.compact()) return openFoodPhone(emptyFood(name), after);
      P.editing = null; P.editingFood = emptyFood(name); P.afterFood = after; App.show("presets");
    },
  };
})();
