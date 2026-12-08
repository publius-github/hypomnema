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

  // ---- weight: trend, projection, BMI --------------------------------------
  /** points: [{date, kg}]. kg/week from the first to the last, null when under 3 days apart. */
  Cal.ratePerWeek = (points) => {
    if (points.length < 2) return null;
    const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : 1));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const span = Cal.epochDay(last.date) - Cal.epochDay(first.date);
    if (span < 3) return null;
    return ((last.kg - first.kg) / span) * 7;
  };
  Cal.projectedDate = (points, target) => {
    const rate = Cal.ratePerWeek(points);
    if (rate === null || Math.abs(rate) < 0.05) return null;
    const latest = [...points].sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    const remaining = target - latest.kg;
    if (remaining === 0) return latest.date;
    if (remaining * rate < 0) return null;
    const days = Math.round(remaining / (rate / 7));
    return days > 365 * 2 ? null : Cal.shift(latest.date, days);
  };
  Cal.bmi = (kg, cm) => (kg > 0 && cm > 0 ? kg / ((cm / 100) * (cm / 100)) : null);
  Cal.bmiBand = (bmi, athletic) => {
    const over = athletic ? 27.5 : 25;
    const obese = athletic ? 32.5 : 30;
    return bmi < 18.5 ? "under" : bmi < over ? "normal" : bmi < obese ? "over" : "obese";
  };

  // ---- foods, dishes, entries ------------------------------------------------
  /** Dish portion: raw ingredient grams scaled by eaten / cooked weight; null when not a dish. */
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

  /**
   * Foods from pasted JSON: one object or an array of them. Per object: name, kcal, protein,
   * fat, carbs (required); fiber, sugar, salt (optional); grams = the weight those numbers
   * are for (default 100), so a whole dish can be given as it is and is stored per 100 g
   * with that weight as its usual portion. Throws an Error naming the bad item.
   */
  Cal.foodsFromJson = (text) => {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("That is not valid JSON");
    }
    const list = Array.isArray(data) ? data : [data];
    if (!list.length) throw new Error("Nothing to add: the list is empty");
    return list.map((o, i) => {
      const at = `Item ${i + 1}${o && typeof o.name === "string" && o.name.trim() ? ` (${o.name.trim()})` : ""}`;
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error(`${at}: an object is expected`);
      if (typeof o.name !== "string" || !o.name.trim()) throw new Error(`${at}: "name" is needed`);
      const n = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN);
      const grams = o.grams === undefined ? 100 : n(o.grams);
      if (!(grams > 0)) throw new Error(`${at}: "grams" must be above 0`);
      const need = { kcal: o.kcal, p: o.protein ?? o.p, f: o.fat ?? o.f, c: o.carbs ?? o.c };
      const names = { kcal: "kcal", p: "protein", f: "fat", c: "carbs" };
      for (const k of Object.keys(need)) if (!(n(need[k]) >= 0)) throw new Error(`${at}: "${names[k]}" is needed (a number, 0 is fine)`);
      const per = (v) => Cal.r1((n(v) * 100) / grams);
      const food = { name: o.name.trim(), kcal: Math.round(((n(need.kcal) * 100) / grams) * 10) / 10, p: per(need.p), f: per(need.f), c: per(need.c) };
      for (const k of ["fiber", "sugar", "salt"]) {
        if (o[k] !== undefined && !(n(o[k]) >= 0)) throw new Error(`${at}: "${k}" must be a number`);
        food[k] = o[k] === undefined ? 0 : per(o[k]);
      }
      if (grams !== 100) food.serving = Cal.r1(grams);
      return food;
    });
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
