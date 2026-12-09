"use strict";
// Calories > Charts: the Tracker's own metric card (plugins/_sdk/metric-card.js) twice. Weight
// is a metric of the Tracker (the 7-day mean over the daily dots, a weigh-in row, the goal).
// Calories are not: the card reads the diary through a small adapter of the same calls
// (a column a day, the goal and the look kept in this plugin's settings). Under them what is
// the plugin's own: the zone figures of the calories, and the BMI under the weight.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const C = { unit: "day", count: { day: 30, week: 26, month: 24 }, picked: null, lib: null, cards: null };
  const root = () => document.getElementById("charts");

  const zoneColor = { on: "var(--hy-done, #2a9d5c)", between: "var(--hy-warn)", off: "var(--hy-danger)" };
  const zoneText = { on: "within the goal", between: "over the goal, under maintenance", off: "over maintenance" };
  const maintenanceOf = (goal) => (goal && goal.maintenance && goal.maintenance !== goal.kcal ? goal.maintenance : null);
  const absolute = (path) => new URL(path, document.baseURI).href;

  async function load() {
    if (!C.lib) {
      const [chart, card] = await Promise.all([import(absolute("/_sdk/chart.js")), import(absolute("/_sdk/metric-card.js"))]);
      C.lib = { ...chart, ...card };
    }
    const count = C.count[C.unit];
    C.picked = null;
    if (C.cards) {
      for (const c of Object.values(C.cards)) c.update({ unit: C.unit, count });
      return;
    }
    paint();
  }

  // ---- calories: the card's calls answered from the diary ------------------------------------
  const CALORIES = { id: "calories", name: "Calories", description: "Filled in from the diary: change a day there, the goal here.", unit: "kcal", decimals: 0, rollup: "avg", chart: "bars" };
  const calorieDef = () => ({ ...CALORIES, ...(S.settings.calorieDef || {}), ...(S.settings.goal ? { goal: S.settings.goal.kcal } : {}) });
  const dayKcal = async (day) => { try { return Math.round(Cal.sum(await S.readDay(day), "kcal")); } catch { return 0; } };
  const caloriesApi = {
    async overview() {
      const days = (await hypomnema.storage.list("log")).map((n) => n.replace(/\.json$/, "")).filter((n) => /^\d{4}-\d\d-\d\d$/.test(n)).sort().reverse();
      const got = [];
      for (const date of days) {
        const value = await dayKcal(date);
        if (value > 0) got.push({ metric: "calories", date, value });
        if (got.length === 2) break;
      }
      return { metrics: [{ def: calorieDef(), latest: got[0] || null, previous: got[1] || null, mean: null }] };
    },
    async series(_id, unit, count) {
      const today = Cal.today();
      const days = await S.readRange(C.lib.periodStarts(unit, count, today)[0], today);
      return C.lib.seriesOf(days.filter((d) => d.kcal > 0).map((d) => ({ date: d.date, value: Math.round(d.kcal) })), { unit, count, today });
    },
    async on(_id, date) { const k = await dayKcal(date); return k > 0 ? k : null; },
    async set() { throw new Error("Calories come from the diary"); },
    async delete() { throw new Error("Calories come from the diary"); },
    /** The goal goes to Settings, the rest of the look stays here. */
    async update(id, def) {
      await S.goalFromMetric(id, def);
      const { goal: _goal, ...look } = def;
      S.settings.calorieDef = look;
      await S.saveSettings();
    },
  };

  // ---- calories: the zones and the way into a day, under the chart ---------------------------
  function calorieExtra({ series, def }) {
    const L = C.lib;
    const goal = S.settings.goal;
    const mk = maintenanceOf(goal);
    const logged = series.points.filter((p) => p.value !== null);
    const word = C.unit === "day" ? "days" : C.unit === "week" ? "weeks" : "months";
    const box = h("div", { class: "stack-sm" });
    if (!logged.length) return h("div", { class: "muted small", text: "Nothing logged in this period. Log food on the Dashboard and the columns appear here." });
    const avg = logged.reduce((n, p) => n + p.value, 0) / logged.length;
    const stats = h("div", { class: "stats" },
      CalUI.stat(`${L.UNIT_LABEL[C.unit]} logged`, `${logged.length} of ${C.count[C.unit]}`),
      CalUI.stat(C.unit === "day" ? "Average a day" : "Average a day (by " + word + ")", `${Math.round(avg)} kcal`));
    if (def.goal) {
      const on = logged.filter((p) => Cal.calorieZone(p.value, def.goal, mk) === "on").length;
      stats.append(CalUI.stat("Within the goal", `${on} of ${logged.length} ${word}`, on === logged.length ? "ok" : ""));
    }
    box.append(stats, h("div", { class: "row", id: "picked-day", hidden: true }));
    return box;
  }

  /** The day a click on a column picked, with a way into it. */
  function showPicked() {
    const row = document.getElementById("picked-day");
    if (!row) return;
    row.hidden = !C.picked;
    if (!C.picked) return;
    row.replaceChildren(h("span", { class: "grow", text: `${CalUI.dayLabel(C.picked)}` }), h("button", { class: "btn", text: "Open day", onclick: () => App.openDay(C.picked) }));
  }

  function calorieChart({ def }) {
    const mk = maintenanceOf(S.settings.goal);
    const zone = (p) => (def.goal && p.value !== null ? Cal.calorieZone(p.value, def.goal, mk) : null);
    return {
      lines: mk ? [{ value: mk, label: "maintenance", color: "var(--hy-danger)" }] : [],
      dotColor: (p) => (zone(p) ? zoneColor[zone(p)] : undefined),
      note: (p) => (zone(p) ? ` — ${zoneText[zone(p)]}` : ""),
      onPick: (date, value) => {
        C.picked = date;
        if (!CalUI.compact()) return showPicked();
        // the phone: the day in a sheet, with the way into it
        const K = window.hyKit;
        K.sheet({ title: CalUI.dayLabel(date) }, (close) => [
          K.valueRow({ label: "Eaten", value: `${Math.round(value)} kcal` }),
          K.actionRow({ label: "Open this day", hint: "Its diary on the Dashboard", onClick: () => { close(); App.openDay(date); } }),
        ]);
      },
    };
  }

  /** BMI as a number over its four bands, with a mark where you stand. */
  function bmiTile(b, band) {
    const ath = S.settings.athletic;
    const cuts = ath ? [18.5, 27.5, 32.5] : [18.5, 25, 30];
    const lo = 15, hi = 40;
    const edges = [lo, ...cuts, hi];
    const names = ["under", "normal", "over", "obese"], labels = ["Underweight", "Normal", "Overweight", "Obese"];
    const cls = band === "normal" ? "ok" : band === "obese" ? "bad" : "warn";
    const pct = (v) => `${((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * 100}%`;
    const scale = h("div", { class: "bmi-scale" }, names.map((n, i) => h("div", { class: "bmi-band " + n + (n === band ? " here" : ""), style: `flex:${edges[i + 1] - edges[i]}`, title: `${labels[i]}: ${edges[i] === lo ? "below" : edges[i]}${i < 3 ? " to " + edges[i + 1] : " and more"}` })), h("div", { class: "bmi-mark", style: `left:${pct(b)}` }));
    const ticks = h("div", { class: "bmi-ticks" }, cuts.map((v) => h("span", { style: `left:${pct(v)}`, text: String(v) })));
    return h("div", { class: "bmi" },
      h("div", { class: "bmi-head" }, h("span", { class: "bmi-num " + cls, text: Cal.r1(b) }), h("span", { class: "muted small", text: "BMI" }), h("span", { class: "small " + cls, text: labels[names.indexOf(band)] })),
      h("div", { class: "bmi-body" }, scale, ticks));
  }


  // ---- weight: the BMI sits under its card ---------------------------------------------------
  function bmiBox() {
    const latest = S.latestWeight();
    const height = S.settings.wizard && S.settings.wizard.height;
    if (!height) return h("div", { class: "muted small", text: "BMI appears once your height is known (Settings tab)." });
    if (!latest) return null;
    const b = Cal.bmi(latest.kg, height);
    return h("div", { class: "card chart-card" }, bmiTile(b, Cal.bmiBand(b, S.settings.athletic)));
  }

  /** The same switches as the Tracker's metrics: days, weeks or months, and how many. */
  function periodBar() {
    const L = C.lib;
    if (CalUI.compact()) {
      // = the Tracker's phone period row (PeriodRow), edge to edge
      return h("div", { class: "hk-bleed", id: "chart-bar" }, L.periodRow({ unit: C.unit, count: C.count[C.unit], onChange: (u, n) => { C.unit = u; C.count[u] = n; paintBar(); load(); } }));
    }
    const units = h("div", { class: "seg", role: "group", "aria-label": "Period" }, ["day", "week", "month"].map((u) =>
      h("button", { "aria-pressed": String(C.unit === u), text: L.UNIT_LABEL[u], onclick: () => { C.unit = u; paintBar(); load(); } })));
    const range = CalUI.select(L.RANGES[C.unit].map((n) => [String(n), `Last ${n} ${L.UNIT_WORD[C.unit]}`]), String(C.count[C.unit]), (v) => { C.count[C.unit] = Number(v); load(); }, "w-40");
    range.setAttribute("aria-label", "Range");
    return h("div", { class: "row", id: "chart-bar" }, units, range);
  }
  function paintBar() {
    const bar = document.getElementById("chart-bar");
    if (bar) bar.replaceWith(periodBar());
  }

  function paint() {
    if (C.cards) for (const c of Object.values(C.cards)) c.destroy();
    const cal = h("div"), wt = h("div"), bmi = h("div");
    root().replaceChildren(periodBar(), cal, wt, bmi);
    const common = { api: hypomnema.metrics, unit: C.unit, count: C.count[C.unit], onError: (e) => CalUI.error(e) };
    const redraw = () => bmi.replaceChildren(...[bmiBox()].filter(Boolean));
    C.cards = {
      calories: C.lib.mountMetricCard(cal, {
        ...common, api: caloriesApi, id: "calories", entry: false, chart: calorieChart, extra: calorieExtra,
      }),
      weight: C.lib.mountMetricCard(wt, {
        ...common, id: "weight",
        onChange: async (kind, def) => { if (kind === "values") { await S.loadWeights(); redraw(); } else if (kind === "def") await S.goalFromMetric("weight", def); },
      }),
    };
    redraw();
  }

  window.CalCharts = { show: load };
})();
