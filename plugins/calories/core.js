"use strict";
// Calories: the rules, ported from Diaita as they are (goal wizard maths,
// day-part budgets, over-bands, weight trend, BMI, water). Pure functions,
// no page and no storage, so they can be tested on their own.
(function (root) {
  const Cal = {};

  // ---- dates -------------------------------------------------------------
  const pad = (n) => String(n).padStart(2, "0");
  Cal.iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  Cal.parseDay = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  Cal.shift = (day, n) => {
    const d = Cal.parseDay(day);
    d.setDate(d.getDate() + n);
    return Cal.iso(d);
  };
  Cal.today = () => Cal.iso(new Date());
  Cal.epochDay = (day) => Math.round(Date.UTC(...day.split("-").map((v, i) => (i === 1 ? v - 1 : +v))) / 86400000);
  Cal.minuteOfDay = (d) => d.getHours() * 60 + d.getMinutes();

  // ---- numbers -----------------------------------------------------------
  Cal.r1 = (n) => Math.round(n * 10) / 10;
  Cal.num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  /** A typed number ("," allowed as the decimal mark); NaN when empty. */
  Cal.typed = (s) => (String(s).trim() === "" ? NaN : Number(String(s).trim().replace(",", ".")));

  // ---- meals and day parts -------------------------------------------------
  Cal.MEALS = [
    ["breakfast", "Breakfast"],
    ["lunch", "Lunch"],
    ["dinner", "Dinner"],
    ["snack", "Snack"],
  ];
  Cal.mealName = (m) => (Cal.MEALS.find((x) => x[0] === m) || [0, "Other"])[1];
  Cal.PARTS = [
    ["morning", "Morning"],
    ["day", "Day"],
    ["evening", "Evening"],
  ];
  Cal.DEFAULT_BOUNDS = { morningEnd: 12 * 60, dayEnd: 17 * 60 };
  Cal.DEFAULT_SHARES = { morning: 30, day: 40 }; // evening is the rest

  /** The meal a log made at `minutes` most likely belongs to (Diaita: <11, <16, <21). */
  Cal.mealAt = (minutes) => {
    const h = minutes / 60;
    return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snack";
  };

  Cal.partNow = (minutes, b) => (minutes < b.morningEnd ? "morning" : minutes < b.dayEnd ? "day" : "evening");

  /** Breakfast/lunch/dinner map straight to a part; snacks and the rest by the clock. */
  Cal.partOf = (entry, b) => {
    if (entry.meal === "breakfast") return "morning";
    if (entry.meal === "lunch") return "day";
    if (entry.meal === "dinner") return "evening";
    return Cal.partNow(Cal.minuteOfDay(new Date(entry.at || 0)), b);
  };

  Cal.shareOf = (shares, part) =>
    (part === "morning" ? shares.morning : part === "day" ? shares.day : 100 - shares.morning - shares.day) / 100;

  /** Clamps slider input into a valid pair: every part keeps at least 10%. */
  Cal.sanitizeShares = (morning, day) => {
    const m = Math.min(Math.max(Math.round(morning), 10), 60);
    const d = Math.min(Math.max(Math.round(day), 10), 100 - m - 10);
    return { morning: m, day: d };
  };

  /**
   * Per-part budgets. Each part starts at its share of the goal; once a part's
   * time is over, what is left of its target (or the overshoot) carries into the
   * next part. Past days pass applyCarry=false: a finished day is a record.
   * `consumed` is { morning, day, evening } in kcal. Returns { part: {base, target, carriedIn} }.
   */
  Cal.dayPartBudgets = (goal, shares, consumed, nowMinutes, bounds, applyCarry) => {
    let carry = 0;
    const out = {};
    for (const [part] of Cal.PARTS) {
      const base = goal * Cal.shareOf(shares, part);
      const carriedIn = applyCarry ? carry : 0;
      const raw = base + carriedIn;
      const over = part === "morning" ? nowMinutes >= bounds.morningEnd : part === "day" ? nowMinutes >= bounds.dayEnd : false;
      carry = over ? raw - (consumed[part] || 0) : 0;
      out[part] = { base: Math.round(base), target: Math.round(Math.max(raw, 0)), carriedIn: Math.round(carriedIn) };
    }
    return out;
  };

  /** under | small | medium | large, as Diaita's DayPartOverBand. */
  Cal.dayPartBand = (consumed, target, amberPercent, dayOver) => {
    if (consumed <= target) return "under";
    const overPercent = target <= 0 ? Infinity : ((consumed - target) * 100) / target;
    if (overPercent <= amberPercent) return "small";
    return dayOver ? "large" : "medium";
  };

  // ---- the day's calories against goal and maintenance -----------------------
  /** within | goal | maintenance (the "over" bands of the headline and ring). */
  Cal.calorieOverBand = (consumed, goal, maintenance) => {
    if (consumed <= goal) return "within";
    const m = maintenance && maintenance > goal ? maintenance : null;
    return m !== null && consumed <= m ? "goal" : "maintenance";
  };

  /** on | between | off, direction-aware, for the history bars. */
  Cal.calorieZone = (kcal, goal, maintenance) => {
    if (!goal || goal <= 0) return "on";
    const m = maintenance && maintenance > 0 && maintenance !== goal ? maintenance : null;
    if (m === null) return kcal > goal ? "off" : "on";
    if (goal < m) return kcal <= goal ? "on" : kcal <= m ? "between" : "off";
    return kcal >= goal ? "on" : kcal >= m ? "between" : "off";
  };

  /** A macro bar: progress, and whether it is past its tolerance. */
  Cal.macroState = (consumed, target, tolerancePercent) => ({
    progress: target > 0 ? Math.min(consumed / target, 1) : 0,
    reached: consumed >= target,
    over: consumed > target * (1 + tolerancePercent / 100),
  });
  Cal.DEFAULT_TOL = { p: 50, f: 15, c: 20 };

  // fiber / sugar / salt: reference limits and the user's slack
  Cal.MICRO = [
    ["fiber", "Fiber", 70, 15],
    ["sugar", "Sugar", 50, 50],
    ["salt", "Salt", 5, 20],
  ];
  Cal.microBand = (grams, limit, tolerance) => (grams <= limit ? "within" : grams <= limit * (1 + tolerance / 100) ? "over" : "far");

  // ---- water ---------------------------------------------------------------
  Cal.waterTarget = (weightKg, mlPerKg, foodSharePercent) => {
    const total = weightKg > 0 ? weightKg * mlPerKg : 2000;
    const drink = total * (1 - Math.min(Math.max(foodSharePercent, 0), 100) / 100);
    return Math.max(Math.round(drink / 50) * 50, 250);
  };
  Cal.waterBand = (total, target, amber, red) =>
    target <= 0 ? "within" : total > target * (1 + red / 100) ? "red" : total > target * (1 + amber / 100) ? "amber" : "within";

  // ---- the goal wizard -----------------------------------------------------
  Cal.WORK = [
    ["SEDENTARY", "Sitting most of the day", 1.2],
    ["STANDING", "On my feet, light movement", 1.35],
    ["PHYSICAL", "Physical work", 1.5],
    ["HEAVY", "Heavy physical work", 1.65],
  ];
  Cal.EXERCISE = [
    ["NONE", "None", 0],
    ["LIGHT", "Light, 1-2 times a week", 0.1],
    ["MODERATE", "Moderate, 3-4 times a week", 0.175],
    ["FREQUENT", "Frequent, 5-6 times a week", 0.3],
    ["INTENSE", "Intense, every day", 0.4],
  ];
  Cal.PLANS = [
    ["LOSE_FAST", "Lose weight fast", -1000],
    ["LOSE_STEADY", "Lose weight steadily", -500],
    ["MAINTAIN", "Maintain weight", 0],
    ["GAIN_LEAN", "Gain lean mass", 300],
    ["GAIN_FAST", "Gain weight fast", 500],
  ];
  Cal.SPLITS = [
    { protein: 30, fat: 25 },
    { protein: 40, fat: 30 },
    { protein: 25, fat: 50 },
    { protein: 20, fat: 30 },
  ];
  Cal.splitGrams = (split, kcal) => ({
    p: Math.trunc((kcal * split.protein) / 100 / 4),
    f: Math.trunc((kcal * split.fat) / 100 / 9),
    c: Math.trunc((kcal * (100 - split.protein - split.fat)) / 100 / 4),
  });
  Cal.bmr = (male, age, height, weight) => 10 * weight + 6.25 * height - 5 * age + (male ? 5 : -161);
  Cal.activity = (work, exercise) => {
    const w = Cal.WORK.find((x) => x[0] === work) || Cal.WORK[0];
    const e = Cal.EXERCISE.find((x) => x[0] === exercise) || Cal.EXERCISE[0];
    return Math.min(w[2] + e[2], 1.9);
  };
  /** null while the body stats are not valid (age 10-100, height 100-250, weight 30-300). */
  Cal.wizardResult = (w) => {
    const age = Math.trunc(w.age);
    if (!(age >= 10 && age <= 100 && w.height >= 100 && w.height <= 250 && w.weight >= 30 && w.weight <= 300)) return null;
    const bmr = Cal.bmr(w.male, age, w.height, w.weight);
    const tdee = bmr * Cal.activity(w.work, w.exercise);
    const delta = (Cal.PLANS.find((x) => x[0] === w.plan) || [0, 0, 0])[2];
    const min = w.male ? 1500 : 1200;
    const target = Math.max(Math.trunc(tdee + delta), min);
    return { bmr: Math.trunc(bmr), tdee: Math.trunc(tdee), target, raisedToMinimum: target > Math.trunc(tdee + delta) };
  };

  // ---- weight: BMI (the trend and the projection are the chart's: plugins/_sdk/chart.js) --------------------------------------
  Cal.bmi = (kg, cm) => (kg > 0 && cm > 0 ? kg / ((cm / 100) * (cm / 100)) : null);
  Cal.bmiBand = (bmi, athletic) => {
    const over = athletic ? 27.5 : 25;
    const obese = athletic ? 32.5 : 30;
    return bmi < 18.5 ? "under" : bmi < over ? "normal" : bmi < obese ? "over" : "obese";
  };

  // ---- foods, dishes, entries ------------------------------------------------
  /** Grams of one portion of a dish that makes `portions` of them (`cooked` g in all); null when not given. */
  Cal.portionGrams = (cooked, portions) => (cooked > 0 && portions > 0 ? Math.round(cooked / portions) : null);

  /** A dish portion: the dish's grams scaled by eaten / whole weight (`cooked`); null when not a dish or no grams. */
  Cal.dishFactor = (cooked, eaten) => (!cooked || cooked <= 0 || !(eaten > 0) ? null : eaten / cooked);

  /** A snapshot entry for `grams` of a food {kcal,p,f,c,fiber,sugar,salt per 100 g}. */
  Cal.entryOf = (food, grams, meal, at) => {
    const k = grams / 100;
    const e = {
      name: food.name,
      grams: Cal.r1(grams),
      kcal: Math.round(Cal.num(food.kcal) * k),
      p: Cal.r1(Cal.num(food.p) * k),
      f: Cal.r1(Cal.num(food.f) * k),
      c: Cal.r1(Cal.num(food.c) * k),
      meal,
      at,
    };
    for (const m of ["fiber", "sugar", "salt"]) if (food[m] !== undefined && food[m] !== null) e[m] = Cal.r1(Cal.num(food[m]) * k);
    return e;
  };

  /** Per-100g figures of a food row [key,name,kcal,p,f,c,fiber,sugar,salt,serving]. */
  Cal.foodOfRow = (r) => ({ key: r[0], name: r[1], kcal: r[2], p: r[3], f: r[4], c: r[5], fiber: r[6], sugar: r[7], salt: r[8], serving: r[9] });

  const jsonNum = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN);
  /** `// notes` to the end of a line are allowed (the templates carry them); a `//` inside a string is not one. */
  const withoutComments = (text) => String(text).replace(/"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*/g, (m) => (m[0] === '"' ? m : ""));
  const parseJson = (text) => {
    try {
      return JSON.parse(withoutComments(text));
    } catch {
      throw new Error("That is not valid JSON");
    }
  };

  /**
   * One food from its JSON object: name, kcal, protein, fat, carbs (required); fiber, sugar, salt
   * (optional); grams = the weight those numbers are for (default 100), so a whole dish can be
   * given as it is and is stored per 100 g with that weight as its usual portion. `at` names the
   * item in an error.
   */
  Cal.foodOfObject = (o, at) => {
    if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error(`${at}: an object is expected`);
    if (typeof o.name !== "string" || !o.name.trim()) throw new Error(`${at}: "name" is needed`);
    const grams = o.grams === undefined ? 100 : jsonNum(o.grams);
    if (!(grams > 0)) throw new Error(`${at}: "grams" must be above 0`);
    const need = { kcal: o.kcal, p: o.protein ?? o.p, f: o.fat ?? o.f, c: o.carbs ?? o.c };
    const names = { kcal: "kcal", p: "protein", f: "fat", c: "carbs" };
    for (const k of Object.keys(need)) if (!(jsonNum(need[k]) >= 0)) throw new Error(`${at}: "${names[k]}" is needed (a number, 0 is fine)`);
    const per = (v) => Cal.r1((jsonNum(v) * 100) / grams);
    const food = { name: o.name.trim(), kcal: per(need.kcal), p: per(need.p), f: per(need.f), c: per(need.c) };
    for (const k of ["fiber", "sugar", "salt"]) {
      if (o[k] !== undefined && !(jsonNum(o[k]) >= 0)) throw new Error(`${at}: "${k}" must be a number`);
      food[k] = o[k] === undefined ? 0 : per(o[k]);
    }
    if (grams !== 100) food.serving = Cal.r1(grams);
    return food;
  };
  const nameAt = (o, label) => `${label}${o && typeof o.name === "string" && o.name.trim() ? ` (${o.name.trim()})` : ""}`;

  /** Foods from pasted JSON: one object or an array of them (see foodOfObject). */
  Cal.foodsFromJson = (text) => {
    const data = parseJson(text);
    const list = Array.isArray(data) ? data : [data];
    if (!list.length) throw new Error("Nothing to add: the list is empty");
    return list.map((o, i) => Cal.foodOfObject(o, nameAt(o, `Item ${i + 1}`)));
  };

  /**
   * A dish from pasted JSON: { name, meal?, tags?, ... }. The usual dish is a ready one, given by its
   * totals: { name, grams, kcal, protein, fat, carbs, ... } where `grams` is what the numbers are for
   * (the whole dish, 100 if left out); it is logged by the grams eaten. Or it is made of `items`, each
   * either a food of your food base, { food: "name or key", grams }, or a food given in full as
   * foodOfObject takes it (the numbers are for those grams, which are also its weight in the dish); the
   * dish then weighs the sum of its items unless `cooked` gives the weight of the finished whole.
   * Optional `portions`: how many portions the whole dish makes, so logging can say how many grams one is.
   * `findFood(text)` looks a food up in the food base. Returns { name, meal, cooked, tags, portions, items:
   * [{ food: key, g } | { inline: food, g }] }, `cooked` being the weight of the whole dish: a food
   * given in full stays inside the dish (it is not added to the food base), and one that is the same as
   * a food already there points at it. Throws an Error naming what is wrong.
   */
  Cal.dishFromJson = (text, findFood) => {
    const o = parseJson(text);
    if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("A dish is one JSON object");
    if (typeof o.name !== "string" || !o.name.trim()) throw new Error('The dish needs a "name"');
    const meal = o.meal === undefined || o.meal === null || o.meal === "" ? "" : String(o.meal).toLowerCase();
    if (meal && !Cal.MEALS.some((m) => m[0] === meal)) throw new Error(`"meal" is one of ${Cal.MEALS.map((m) => m[0]).join(", ")}`);
    let tags = [];
    if (o.tags !== undefined) {
      if (!Array.isArray(o.tags) || o.tags.some((t) => typeof t !== "string")) throw new Error('"tags" is a list of words');
      tags = o.tags.map((t) => t.trim().replace(/,/g, "").slice(0, 24)).filter(Boolean).filter((t, i, a) => a.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i);
    }
    let portions = null;
    if (o.portions !== undefined && o.portions !== null && o.portions !== "") {
      portions = jsonNum(o.portions);
      if (!(portions > 0)) throw new Error('"portions" is how many portions the whole dish makes, above 0');
    }
    let cooked = null;
    if (o.cooked !== undefined && o.cooked !== null) {
      cooked = jsonNum(o.cooked);
      if (!(cooked > 0)) throw new Error('"cooked" is the weight of the whole finished dish in grams, above 0');
    }
    let source = o.items;
    const whole = source === undefined || (Array.isArray(source) && !source.length);
    if (whole) {
      if (o.kcal === undefined) throw new Error('The dish needs its own kcal, protein, fat and carbs, or "items"');
      source = [o];
    }
    if (!Array.isArray(source)) throw new Error('"items" is a list');
    const close = (a, b) => ["kcal", "p", "f", "c"].every((k) => Math.abs(Cal.num(a[k]) - Cal.num(b[k])) < 0.15);
    const items = source.map((it, i) => {
      const at = whole ? "The dish" : nameAt(it && (it.food ? { name: it.food } : it), `Ingredient ${i + 1}`);
      if (it && typeof it === "object" && typeof it.food === "string") {
        const food = findFood(it.food);
        if (!food) throw new Error(`${at}: no food "${it.food}" in your food base`);
        const g = jsonNum(it.grams ?? it.g);
        if (!(g > 0)) throw new Error(`${at}: "grams" is needed, above 0`);
        return { food: food.key, g };
      }
      const food = Cal.foodOfObject(it, at);
      delete food.serving;
      const g = it.grams === undefined ? 100 : jsonNum(it.grams);
      const same = findFood(food.name);
      return same && close(same, food) ? { food: same.key, g } : { inline: food, g };
    });
    return { name: o.name.trim(), meal, cooked: cooked ?? items.reduce((n, it) => n + it.g, 0), tags, portions, items };
  };

  Cal.sum = (entries, key) => entries.reduce((n, e) => n + Cal.num(e[key]), 0);

  /** Diaita's diary rows: entries logged from one preset at one moment collapse into one row. */
  Cal.groupRows = (entries) => {
    const rows = [];
    const byGroup = new Map();
    for (const e of entries) {
      if (e.group) {
        let row = byGroup.get(e.group);
        if (!row) {
          row = { group: e.group, name: e.preset || e.name, items: [] };
          byGroup.set(e.group, row);
          rows.push(row);
        }
        row.items.push(e);
      } else rows.push({ name: e.name, items: [e] });
    }
    return rows;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Cal;
  else root.Cal = Cal;
})(typeof window !== "undefined" ? window : globalThis);
