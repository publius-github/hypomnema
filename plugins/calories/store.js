"use strict";
// Calories: what is kept, in the plugin's own folder of the vault. Every file is
// JSON with one record per line, so two devices' edits merge line by line.
//   settings.json    goal, wizard answers, day-part shares, coach voice, tolerances
//   foods.json       the user's foods and edits of the built-in ones (by key)
//   presets.json     the user's presets and edits of the built-in dishes (by key)
//   water.json       [{date, ml}]
//   log/<date>.json  what was eaten that day: snapshots, so editing a food later
//                    never rewrites a past day
// Weight and the day's calories are not kept here but as metrics of the Tracker
// ("weight", "calories"), so they chart and edit like any metric there. The plugin
// adds them the first time, takes the old weight.json over and leaves a metric the
// user already has alone.
(function () {
  const store = hypomnema.storage;
  const S = {};
  S.settings = null;
  S.foods = []; // merged: built-in + the user's
  S.presets = []; // merged
  S.weights = []; // [{date, kg}] sorted: a cache of the "weight" metric
  S.water = {}; // date -> ml

  const lines = (items) => "[\n" + items.map((i) => JSON.stringify(i)).join(",\n") + "\n]\n";
  S.DEFAULTS = {
    goal: null, // { kcal, p, f, c, weightTarget|null, maintenance|null }
    wizard: null, // { male, age, height, weight, work, exercise, plan }
    split: { protein: 30, fat: 25 },
    shares: { morning: 30, day: 40 },
    bounds: { morningEnd: 12 * 60, dayEnd: 17 * 60 },
    coach: "snarky", // off | gentle | snarky | brutal
    amber: 10, // day-part slack, %
    tol: { p: 50, f: 15, c: 20 },
    water: { mlPerKg: 30, food: 20, amber: 50, red: 100 },
    athletic: false,
  };

  /** The parsed file, `fallback` when there is none. A file that is there but is
   *  not JSON is an error, never something to write over. */
  async function readJson(path, fallback) {
    const text = await store.read(path);
    if (text === null) return fallback;
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${path} is not valid JSON; fix or delete it in the vault`);
    }
  }

  let chain = Promise.resolve();
  /** Writes one after another, so two quick edits never cross. */
  const queued = (fn) => (chain = chain.then(fn, fn));

  function merged(builtIn, own) {
    const byKey = new Map(builtIn.map((x) => [x.key, x]));
    for (const o of own) {
      if (o.deleted) byKey.delete(o.key);
      else byKey.set(o.key, o);
    }
    return [...byKey.values()];
  }

  const seedFoods = () => window.CalSeed.foods.map(Cal.foodOfRow);
  const seedDishes = () =>
    window.CalSeed.dishes.map((d) => ({
      key: d[0],
      name: d[1],
      meal: "",
      cooked: d[2],
      items: d[3].map(([food, g]) => ({ food, g })),
      builtIn: true,
    }));

  S.load = async () => {
    const saved = await readJson("settings.json", {});
    S.settings = { ...S.DEFAULTS, ...saved };
    S.ownFoods = await readJson("foods.json", []);
    // the first version kept foods by name, with "portion": give them keys
    if (S.ownFoods.some((f) => !f.key)) {
      S.ownFoods = S.ownFoods.map((f) => (f.key ? f : { key: "f_" + f.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"), name: f.name, kcal: f.kcal, p: f.p, f: f.f, c: f.c, fiber: 0, sugar: 0, salt: 0, serving: f.portion }));
      await store.write("foods.json", lines(S.ownFoods));
    }
    S.ownPresets = await readJson("presets.json", []);
    S.foods = merged(seedFoods(), S.ownFoods);
    S.presets = merged(seedDishes(), S.ownPresets);
    await S.ensureMetrics();
    await S.loadWeights();
    S.water = Object.fromEntries((await readJson("water.json", [])).map((w) => [w.date, w.ml]));
  };

  S.saveSettings = () => queued(() => store.write("settings.json", JSON.stringify(S.settings, null, 1) + "\n"));

  const newKey = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  S.foodByKey = (key) => S.foods.find((f) => f.key === key);

  /** Adds or replaces a food (same key). A new one gets a key. */
  S.saveFood = (food) => {
    if (!food.key) food.key = newKey("f_");
    S.ownFoods = S.ownFoods.filter((f) => f.key !== food.key).concat([food]);
    S.foods = merged(seedFoods(), S.ownFoods);
    return queued(() => store.write("foods.json", lines(S.ownFoods)));
  };
  S.deleteFood = (key) => {
    S.ownFoods = S.ownFoods.filter((f) => f.key !== key);
    if (window.CalSeed.foods.some((r) => r[0] === key)) S.ownFoods.push({ key, deleted: true });
    S.foods = merged(seedFoods(), S.ownFoods);
    return queued(() => store.write("foods.json", lines(S.ownFoods)));
  };

  S.savePreset = (preset) => {
    if (!preset.key) preset.key = newKey("p_");
    delete preset.builtIn;
    S.ownPresets = S.ownPresets.filter((p) => p.key !== preset.key).concat([preset]);
    S.presets = merged(seedDishes(), S.ownPresets);
    return queued(() => store.write("presets.json", lines(S.ownPresets)));
  };
  S.deletePreset = (key) => {
    S.ownPresets = S.ownPresets.filter((p) => p.key !== key);
    if (window.CalSeed.dishes.some((d) => d[0] === key)) S.ownPresets.push({ key, deleted: true });
    S.presets = merged(seedDishes(), S.ownPresets);
    return queued(() => store.write("presets.json", lines(S.ownPresets)));
  };

  /** Brings back hidden built-ins: one by key, or all of a kind. */
  S.restoreFood = (key) => S.restoreFoods([key]);
  S.restoreFoods = (keys) => {
    S.ownFoods = S.ownFoods.filter((o) => !(o.deleted && (!keys || keys.includes(o.key))));
    S.foods = merged(seedFoods(), S.ownFoods);
    return queued(() => store.write("foods.json", lines(S.ownFoods)));
  };
  S.restorePreset = (key) => S.restorePresets([key]);
  S.restorePresets = (keys) => {
    S.ownPresets = S.ownPresets.filter((o) => !(o.deleted && (!keys || keys.includes(o.key))));
    S.presets = merged(seedDishes(), S.ownPresets);
    return queued(() => store.write("presets.json", lines(S.ownPresets)));
  };

  // ---- the diary ---------------------------------------------------------
  const logPath = (day) => `log/${day}.json`;
  S.readDay = (day) => readJson(logPath(day), []);
  S.writeDay = (day, entries) =>
    queued(async () => {
      if (entries.length) await store.write(logPath(day), lines(entries));
      else await store.remove(logPath(day)).catch(() => {});
      await S.syncCalories(day, entries);
    });
  /** Per-day kcal and macros from `from` to `to` (inclusive): the history. */
  S.readRange = async (from, to) => {
    const names = new Set(await store.list("log"));
    const out = [];
    for (let d = from; d <= to; d = Cal.shift(d, 1)) {
      if (names.has(`${d}.json`)) {
        try {
          const entries = await S.readDay(d);
          out.push({ date: d, kcal: Cal.sum(entries, "kcal"), entries });
        } catch {
          out.push({ date: d, kcal: 0, entries: [], broken: true });
        }
      } else out.push({ date: d, kcal: 0, entries: [] });
    }
    return out;
  };
  S.newId = () => newKey("e_");

  // ---- the metrics: weight and the day's calories -----------------------------
  const WEIGHT = { id: "weight", name: "Weight", unit: "kg", decimals: 1, line: "mean", rollup: "avg" };
  const CALORIES = { id: "calories", name: "Calories", description: "Filled in from the Calories diary: change a day there, the goal here.", unit: "kcal", decimals: 0, rollup: "avg" };
  S.metricDef = async (id) => ((await metrics().overview()).metrics.find((v) => v.def.id === id) || {}).def;

  /** Adds the two metrics where the Tracker has none (a metric it already has is left as the user made it),
   *  takes the old weight.json over, and fills the calories of the days already logged. */
  S.ensureMetrics = async () => {
    const have = new Set((await metrics().overview()).metrics.map((v) => v.def.id));
    const goal = S.settings.goal;
    if (!have.has("weight")) await metrics().add({ ...WEIGHT, ...(goal && goal.weightTarget ? { goal: goal.weightTarget } : {}) });
    const old = await readJson("weight.json", null);
    if (old) {
      const known = new Set((await metrics().since("1970-01-01")).filter((m) => m.metric === "weight").map((m) => m.date));
      for (const w of old) if (!known.has(w.date)) await metrics().set("weight", w.date, w.kg);
      await store.remove("weight.json");
    }
    if (!have.has("calories")) {
      await metrics().add({ ...CALORIES, ...(goal ? { goal: goal.kcal } : {}) });
      for (const name of await store.list("log")) {
        const day = name.replace(/\.json$/, "");
        if (day !== name) await S.syncCalories(day, await S.readDay(day).catch(() => []));
      }
    }
  };
  /** The day's calories as the calories metric's value of that day (no entries, no value). */
  S.syncCalories = async (day, entries) => {
    const kcal = Math.round(Cal.sum(entries, "kcal"));
    if (kcal > 0) await metrics().set("calories", day, kcal);
    else if ((await metrics().on("calories", day)) !== null) await metrics().delete("calories", day);
  };
  /** The goal figures of Settings into the metrics' goals (calories; weight when a target is set). */
  S.goalsToMetrics = async () => {
    const g = S.settings.goal;
    if (!g) return;
    for (const [id, value] of [["calories", g.kcal], ["weight", g.weightTarget]]) {
      const def = await S.metricDef(id);
      if (def && value && def.goal !== value) await metrics().update(id, { ...def, goal: value });
    }
  };
  /** A goal changed on a metric's card goes back into Settings, so the Dashboard's budgets follow it. */
  S.goalFromMetric = async (id, def) => {
    const g = S.settings.goal;
    if (!g) return;
    if (id === "calories" && def.goal > 0 && def.goal !== g.kcal) {
      const kcal = Math.round(def.goal);
      S.settings.goal = { ...g, kcal, ...Cal.splitGrams(S.settings.split || S.DEFAULTS.split, kcal) };
    } else if (id === "weight" && (def.goal || null) !== (g.weightTarget || null)) S.settings.goal = { ...g, weightTarget: def.goal || null };
    else return;
    await S.saveSettings();
  };

  // ---- water ----------------------------------------------------------------
  const metrics = () => hypomnema.metrics;
  /** The weight cache from the metric: every weigh-in, oldest first. */
  S.loadWeights = async () => {
    const rows = await metrics().since("1970-01-01");
    S.weights = rows.filter((m) => m.metric === "weight").map((m) => ({ date: m.date, kg: m.value })).sort((a, b) => (a.date < b.date ? -1 : 1));
  };
  S.setWeight = async (date, kg) => {
    await metrics().set("weight", date, kg);
    S.weights = S.weights.filter((w) => w.date !== date).concat([{ date, kg }]).sort((a, b) => (a.date < b.date ? -1 : 1));
  };
  S.weightOn = (date) => (S.weights.find((w) => w.date === date) || {}).kg;
  S.latestWeight = () => (S.weights.length ? S.weights[S.weights.length - 1] : null);
  S.setWater = (date, ml) => {
    if (ml > 0) S.water[date] = ml;
    else delete S.water[date];
    const rows = Object.keys(S.water).sort().map((d) => ({ date: d, ml: S.water[d] }));
    return queued(() => store.write("water.json", lines(rows)));
  };

  window.CalStore = S;
})();
