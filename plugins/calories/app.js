"use strict";
// Calories, proof of concept. Everything is kept as JSON in the plugin's
// own folder of the vault:
//   foods.json       the food base: one food per line (so two devices'
//                    edits merge line by line), kcal per 100 g
//   settings.json    { "limit": 2200 }
//   log/<date>.json  what was eaten that day, one entry per line; the
//                    kcal of an entry is a snapshot, so changing a food
//                    later never rewrites a past day
const store = hypomnema.storage;
const $ = (id) => document.getElementById(id);

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};

const state = {
  foods: [],
  foodsBroken: false,
  limit: 2200,
  day: iso(new Date()),
  entries: [],
  totals: {}, // date -> kcal, the last 30 days (the chart)
  usage: {}, // food name -> times eaten in them (what the list offers first)
};

const sum = (entries) => entries.reduce((n, e) => n + e.kcal, 0);
const kcalOf = (food, grams) => Math.round((food.kcal * grams) / 100);
const lines = (items) => "[\n" + items.map((i) => JSON.stringify(i)).join(",\n") + "\n]\n";

function showError(e) {
  $("error").textContent = e ? (e.message || String(e)) : "";
}

/** The parsed file, `fallback` when there is none. A file that is there
 *  but is not JSON is an error, never something to write over. */
async function readJson(path, fallback) {
  const text = await store.read(path);
  if (text === null) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${path} is not valid JSON; fix or delete it in the vault`);
  }
}

function el(tag, props, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

// ---- data ----

async function loadFoods() {
  try {
    const foods = await readJson("foods.json", null);
    if (foods === null) {
      state.foods = window.SEED_FOODS.map((f) => ({ ...f }));
      await store.write("foods.json", lines(state.foods));
    } else {
      state.foods = foods;
    }
  } catch (e) {
    state.foodsBroken = true;
    showError(e);
  }
}

async function saveFoods() {
  if (state.foodsBroken) return;
  state.foods.sort((a, b) => a.name.localeCompare(b.name));
  await store.write("foods.json", lines(state.foods));
}

async function loadDay() {
  state.entries = await readJson(`log/${state.day}.json`, []);
  state.totals[state.day] = sum(state.entries);
}

async function saveDay() {
  state.totals[state.day] = sum(state.entries);
  await store.write(`log/${state.day}.json`, lines(state.entries));
}

async function loadHistory() {
  const today = iso(new Date());
  const first = shift(today, -29);
  const names = (await store.list("log")).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n));
  const days = names.map((n) => n.slice(0, 10)).filter((d) => d >= first && d <= today);
  state.usage = {};
  await Promise.all(
    days.map(async (d) => {
      try {
        const entries = await readJson(`log/${d}.json`, []);
        state.totals[d] = sum(entries);
        for (const e of entries) state.usage[e.name] = (state.usage[e.name] || 0) + 1;
      } catch (e) {
        showError(e);
      }
    }),
  );
}

// ---- screens ----

function renderTotal() {
  const total = sum(state.entries);
  $("sum").textContent = Math.round(total);
  const ratio = state.limit > 0 ? total / state.limit : 0;
  $("fill").style.width = `${Math.min(100, ratio * 100)}%`;
  $("fill").classList.toggle("over", total > state.limit);
  const diff = Math.round(state.limit - total);
  $("left").textContent =
    state.limit <= 0 ? "" : diff >= 0 ? `${diff} kcal left` : `${-diff} kcal over the limit`;
  $("date").value = state.day;
  if (document.activeElement !== $("limit")) $("limit").value = state.limit;
}

function renderLog() {
  const list = $("log");
  list.replaceChildren();
  if (state.entries.length === 0) {
    list.append(el("li", { className: "empty", textContent: "Nothing yet for this day." }));
  }
  state.entries.forEach((entry, i) => {
    list.append(
      el(
        "li",
        {},
        el("span", { className: "name", textContent: entry.name, title: entry.name }),
        el("span", { className: "muted", textContent: `${entry.grams} g` }),
        el("span", { className: "kcal", textContent: `${entry.kcal} kcal` }),
        el("button", {
          className: "x",
          textContent: "✕",
          title: "Remove",
          ariaLabel: `Remove ${entry.name}`,
          onclick: () => removeEntry(i),
        }),
      ),
    );
  });
}

function matches() {
  const q = $("query").value.trim().toLowerCase();
  const byUse = (a, b) =>
    (state.usage[b.name] || 0) - (state.usage[a.name] || 0) || a.name.localeCompare(b.name);
  if (!q) return [...state.foods].sort(byUse).slice(0, 8);
  return state.foods
    .filter((f) => f.name.toLowerCase().includes(q))
    .sort((a, b) => {
      // names that start with the query first
      const sa = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const sb = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return sa - sb || byUse(a, b);
    })
    .slice(0, 30);
}

function renderResults() {
  const list = $("results");
  list.replaceChildren();
  const found = matches();
  if (found.length === 0) {
    list.append(
      el("li", { className: "empty", textContent: "No such food. Add it under Food base below." }),
    );
  }
  for (const food of found) {
    const grams = el("input", {
      type: "number",
      min: "1",
      step: "any",
      value: food.portion,
      ariaLabel: `Grams of ${food.name}`,
    });
    const preview = el("span", { className: "kcal", textContent: `${kcalOf(food, food.portion)} kcal` });
    const add = () => addEntry(food, Number(grams.value));
    grams.addEventListener("input", () => {
      preview.textContent = `${kcalOf(food, Number(grams.value) || 0)} kcal`;
    });
    grams.addEventListener("keydown", (e) => {
      if (e.key === "Enter") add();
    });
    list.append(
      el(
        "li",
        {},
        el("span", { className: "name", textContent: food.name, title: food.name }),
        el("span", { className: "muted", textContent: `${food.kcal}/100 g` }),
        grams,
        el("span", { className: "muted", textContent: "g" }),
        preview,
        el("button", { textContent: "+", title: "Add to this day", ariaLabel: `Add ${food.name}`, onclick: add }),
      ),
    );
  }
}

function renderBase() {
  $("count").textContent = state.foods.length;
  const list = $("base");
  list.replaceChildren();
  for (const food of state.foods) {
    list.append(
      el(
        "li",
        {},
        el("span", { className: "name", textContent: food.name, title: food.name }),
        el("span", { className: "muted", textContent: `${food.kcal} kcal/100 g, portion ${food.portion} g` }),
        el("button", {
          className: "x",
          textContent: "✕",
          title: "Delete from the base",
          ariaLabel: `Delete ${food.name}`,
          onclick: () => removeFood(food.name),
        }),
      ),
    );
  }
}

const SVG = "http://www.w3.org/2000/svg";
function svg(tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function renderChart() {
  const chart = $("chart");
  chart.replaceChildren();
  const today = iso(new Date());
  const days = Array.from({ length: 30 }, (_, i) => shift(today, i - 29));
  const peak = Math.max(state.limit * 1.15, ...days.map((d) => state.totals[d] || 0), 1);
  const left = 34;
  const top = 8;
  const bottom = 150;
  const slot = (600 - left) / days.length;
  const y = (v) => bottom - ((bottom - top) * v) / peak;
  days.forEach((d, i) => {
    const total = state.totals[d] || 0;
    const rect = svg("rect", {
      x: left + i * slot + 1.5,
      y: y(total),
      width: slot - 3,
      height: Math.max(0, bottom - y(total)),
      class: `bar-d${total > state.limit ? " over" : ""}${d === state.day ? " sel" : ""}`,
    });
    rect.append(svg("title", {}));
    rect.firstChild.textContent = `${d}: ${Math.round(total)} kcal`;
    rect.addEventListener("click", () => openDay(d));
    chart.append(rect);
    if (i % 5 === 0 || i === days.length - 1) {
      const label = svg("text", { x: left + i * slot + slot / 2, y: 164, "text-anchor": "middle" });
      label.textContent = d.slice(8);
      chart.append(label);
    }
  });
  if (state.limit > 0) {
    chart.append(svg("line", { x1: left, x2: 600, y1: y(state.limit), y2: y(state.limit), class: "limit" }));
    const label = svg("text", { x: left - 4, y: y(state.limit) + 3, "text-anchor": "end" });
    label.textContent = state.limit;
    chart.append(label);
  }
}

function renderAll() {
  renderTotal();
  renderLog();
  renderResults();
  renderBase();
  renderChart();
}

// ---- actions ----

async function guarded(action) {
  try {
    showError(null);
    await action();
  } catch (e) {
    showError(e);
  }
}

function addEntry(food, grams) {
  if (!(grams > 0)) return;
  return guarded(async () => {
    state.entries.push({ name: food.name, grams, kcal: kcalOf(food, grams) });
    state.usage[food.name] = (state.usage[food.name] || 0) + 1;
    await saveDay();
    $("query").value = "";
    renderAll();
    $("query").focus();
  });
}

function removeEntry(index) {
  return guarded(async () => {
    state.entries.splice(index, 1);
    await saveDay();
    renderAll();
  });
}

function openDay(day) {
  return guarded(async () => {
    state.day = day;
    await loadDay();
    renderAll();
  });
}

function removeFood(name) {
  return guarded(async () => {
    state.foods = state.foods.filter((f) => f.name !== name);
    await saveFoods();
    renderAll();
  });
}

function addFood() {
  const name = $("nf-name").value.trim();
  const kcal = Number($("nf-kcal").value);
  const portion = Number($("nf-portion").value);
  if (!name || !(kcal >= 0) || !(portion > 0)) return;
  guarded(async () => {
    // the same name replaces the food: that is how one is edited
    state.foods = state.foods.filter((f) => f.name.toLowerCase() !== name.toLowerCase());
    state.foods.push({ name, kcal, portion });
    await saveFoods();
    for (const id of ["nf-name", "nf-kcal", "nf-portion"]) $(id).value = "";
    renderAll();
  });
}

$("nf-add").addEventListener("click", addFood);
for (const id of ["nf-name", "nf-kcal", "nf-portion"]) {
  $(id).addEventListener("keydown", (e) => e.key === "Enter" && addFood());
}

$("query").addEventListener("input", renderResults);
$("prev").addEventListener("click", () => openDay(shift(state.day, -1)));
$("next").addEventListener("click", () => openDay(shift(state.day, 1)));
$("today").addEventListener("click", () => openDay(iso(new Date())));
$("date").addEventListener("change", () => $("date").value && openDay($("date").value));
$("limit").addEventListener("change", () =>
  guarded(async () => {
    state.limit = Math.max(0, Number($("limit").value) || 0);
    await store.write("settings.json", JSON.stringify({ limit: state.limit }) + "\n");
    renderAll();
  }),
);

(async () => {
  // not through guarded(): it clears the error line, and a food base that
  // failed to load has just put its message there
  try {
    state.limit = (await readJson("settings.json", { limit: 2200 })).limit ?? 2200;
    await loadFoods();
    await loadDay();
    await loadHistory();
  } catch (e) {
    showError(e);
  }
  renderAll();
})();
