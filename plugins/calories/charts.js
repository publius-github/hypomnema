"use strict";
// Calories > Charts: the Tracker's metric chart (plugins/_sdk/chart.js), as it is in the
// app, for calories and for weight. Calories: a line of the day's kcal with the goal as
// its dashed line, maintenance as a second one, each point tinted by its zone. Weight:
// the mean line over faint daily dots, the pace and the day the target is reached, and
// the same date-and-value form for a weigh-in.
(function () {
  const { h } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const C = { unit: "day", count: { day: 30, week: 26, month: 24 }, picked: null, lib: null, charts: [] };
  const root = () => document.getElementById("charts");

  const zoneColor = { on: "var(--hy-done, #2a9d5c)", between: "var(--hy-warn)", off: "var(--hy-danger)" };
  const zoneText = { on: "within the goal", between: "over the goal, under maintenance", off: "over maintenance" };
  const maintenanceOf = (goal) => (goal && goal.maintenance && goal.maintenance !== goal.kcal ? goal.maintenance : null);

  async function load() {
    if (!C.lib) C.lib = await import(new URL("/_sdk/chart.js", document.baseURI).href);
    const today = Cal.today();
    const count = C.count[C.unit];
    const start = C.lib.periodStarts(C.unit, count, today)[0];
    const days = await S.readRange(start, today);
    C.today = today;
    C.kcal = C.lib.seriesOf(days.filter((d) => d.kcal > 0).map((d) => ({ date: d.date, value: d.kcal })), { unit: C.unit, count, today });
    C.picked = null;
    paint();
  }

  /** Mounts a chart into a fresh element: the plugin's own bends on the app's chart go in `extra`. */
  function chartBox(series, def, extra) {
    const host = h("div", { class: "chart" });
    C.charts.push({ host, options: { series, def, unit: C.unit, height: 200, ...extra } });
    return host;
  }

  // ---- calories ----------------------------------------------------------------------
  function calorieSection() {
    const L = C.lib;
    const goal = S.settings.goal;
    const mk = maintenanceOf(goal);
    const logged = C.kcal.points.filter((p) => p.value !== null);
    const word = C.unit === "day" ? "days" : C.unit === "week" ? "weeks" : "months";
    const box = h("div", { class: "card chart-card" });
    box.append(h("h3", { class: "h-card", text: "Calories" }));
    if (!logged.length) {
      box.append(h("div", { class: "muted", text: "Nothing logged in this period. Log food on the Dashboard and the line appears here." }));
      return box;
    }
    const avg = logged.reduce((n, p) => n + p.value, 0) / logged.length;
    const stats = h("div", { class: "stats" },
      CalUI.stat(`${L.UNIT_LABEL[C.unit]} logged`, `${logged.length} of ${C.count[C.unit]}`),
      CalUI.stat(C.unit === "day" ? "Average a day" : "Average a day (by " + word + ")", `${Math.round(avg)} kcal`));
    if (goal) {
      const on = logged.filter((p) => Cal.calorieZone(p.value, goal.kcal, mk) === "on").length;
      stats.append(CalUI.stat("Within the goal", `${on} of ${logged.length} ${word}`, on === logged.length ? "ok" : ""));
    } else stats.append(CalUI.stat("Zones", "set a goal in Settings"));
    const def = { id: "calories", name: "Calories", unit: "kcal", decimals: 0, ...(goal ? { goal: goal.kcal } : {}) };
    box.append(stats, chartBox(C.kcal, def, {
      lines: mk ? [{ value: mk, label: "maintenance", color: "var(--hy-danger)" }] : [],
      dotColor: goal ? (p) => (p.value === null ? undefined : zoneColor[Cal.calorieZone(p.value, goal.kcal, mk)]) : undefined,
      note: goal ? (p) => (p.value === null ? "" : ` — ${zoneText[Cal.calorieZone(p.value, goal.kcal, mk)]}`) : undefined,
      onPick: (date) => { C.picked = date; showPicked(); },
    }));
    box.append(h("div", { class: "row", id: "picked-day", hidden: true }));
    return box;
  }

  /** The day a click on the chart picked, with a way into it. */
  function showPicked() {
    const row = document.getElementById("picked-day");
    if (!row) return;
    row.hidden = !C.picked;
    if (!C.picked) return;
    const p = C.kcal.points.find((x) => x.date === C.picked);
    row.replaceChildren(h("span", { class: "grow", text: `${CalUI.dayLabel(C.picked)}: ${p ? Math.round(p.value) : 0} kcal` }), h("button", { class: "btn", text: "Open day", onclick: () => App.openDay(C.picked) }));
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
    return h("div", { class: "bmi divided" },
      h("div", { class: "bmi-head" }, h("span", { class: "bmi-num " + cls, text: Cal.r1(b) }), h("span", { class: "muted small", text: "BMI" }), h("span", { class: "small " + cls, text: labels[names.indexOf(band)] })),
      h("div", { class: "bmi-body" }, scale, ticks));
  }

  // ---- weight --------------------------------------------------------------------------
  function weightSection() {
    const L = C.lib;
    const goal = S.settings.goal;
    const target = goal && goal.weightTarget;
    const count = C.count[C.unit];
    const series = L.seriesOf(S.weights.map((w) => ({ date: w.date, value: w.kg })), { unit: C.unit, count, today: C.today });
    const measured = series.points.filter((p) => p.value !== null);
    const latest = S.latestWeight();
    const smooth = C.unit === "day";
    const down = target && latest ? target < latest.kg : null;
    const def = { id: "weight", name: "Weight", unit: "kg", decimals: 1, line: "mean", ...(target ? { goal: target } : {}) };
    const box = h("div", { class: "card chart-card" });

    // the header as a metric card has it: the mean (or the last weigh-in), its pace, the goal and when
    const head = h("div", { class: "row" }, h("h3", { class: "h-card grow", text: "Weight" }));
    const trend = measured.length ? L.pace(series, smooth) : null;
    const lastPoint = measured[measured.length - 1];
    const headline = lastPoint ? (smooth && lastPoint.avg !== null ? lastPoint.avg : lastPoint.value) : null;
    if (headline !== null) {
      head.append(h("span", { class: "strong", title: smooth ? "Mean of the 7 days to the last weigh-in" : "", text: L.withUnit(headline, def) }));
      if (trend) {
        const shown = L.formatValue(Math.abs(trend.rate), def);
        const good = down === null ? null : down === trend.rate < 0;
        head.append(Number(shown) === 0 ? h("span", { class: "muted small", text: "flat" })
          : h("span", { class: "small " + (good === null ? "muted" : good ? "accent" : "bad"), text: `${trend.rate > 0 ? "▲" : "▼"} ${shown} kg/wk` }));
      }
    } else head.append(h("span", { class: "muted small", text: "no values yet" }));
    if (target) {
      const reach = trend && headline !== null ? L.goalDate(lastPoint.date, headline, target, trend.rate) : null;
      head.append(h("span", { class: "muted small", title: reach ? "at this pace" : "", text: `goal ${target} kg${reach ? ` · ~${L.dateLabel(reach, "day")}` : ""}` }));
    }
    box.append(head);
    box.append(chartBox(series, def, {
      onPick: (date, value) => { form.set(date, value); },
    }));

    // a weigh-in: a date and a value, Add or Replace, and delete when the day has one
    const date = h("input", { class: "input w-32", type: "date", "aria-label": "Weigh-in date", max: C.today, value: C.today });
    const value = CalUI.numInput("", { class: "input w-24", "aria-label": "Weight in kg" });
    const save = h("button", { class: "btn btn-sm", type: "submit" });
    const del = h("button", { class: "btn btn-ghost btn-icon btn-sm danger", type: "button", title: "Delete this day's weight", "aria-label": "Delete this day's weight" }, CalUI.icon("trash"));
    const form = {
      sync() {
        const have = S.weightOn(date.value);
        value.placeholder = have !== undefined ? String(have) : "kg";
        save.textContent = have !== undefined ? "Replace" : "Add";
        del.style.visibility = have !== undefined ? "visible" : "hidden";
      },
      set(d, v) { date.value = d; value.value = String(Cal.r1(v)); form.sync(); },
    };
    date.addEventListener("change", () => { if (!date.value) date.value = C.today; form.sync(); });
    const done = async () => { value.value = ""; date.value = C.today; await load(); };
    const submit = CalUI.safe(async () => {
      const v = Cal.typed(value.value);
      if (!(v >= 20 && v <= 400)) return CalUI.error(new Error("Weight in kg, 20 to 400"));
      await S.setWeight(date.value, Cal.r1(v));
      await done();
    });
    del.addEventListener("click", CalUI.safe(async () => { await S.deleteWeight(date.value); await done(); }));
    box.append(h("form", { class: "row", onsubmit: (e) => { e.preventDefault(); submit(); } }, date, value, save, del));
    form.sync();

    if (!measured.length) box.append(h("div", { class: "muted small", text: S.weights.length ? "No weigh-ins in this period." : "No weigh-ins yet. Add one above to see the line, the pace and when you reach the target." }));
    const height = S.settings.wizard && S.settings.wizard.height;
    if (height && latest) {
      const b = Cal.bmi(latest.kg, height);
      box.append(bmiTile(b, Cal.bmiBand(b, S.settings.athletic)));
    } else if (!height) box.append(h("div", { class: "muted small", text: "BMI appears once your height is known (Settings tab)." }));
    return box;
  }

  /** The same switches as the Tracker's metrics: days, weeks or months, and how many. */
  function periodBar() {
    const L = C.lib;
    const units = h("div", { class: "seg", role: "group", "aria-label": "Period" }, ["day", "week", "month"].map((u) =>
      h("button", { "aria-pressed": String(C.unit === u), text: L.UNIT_LABEL[u], onclick: () => { C.unit = u; load(); } })));
    const range = CalUI.select(L.RANGES[C.unit].map((n) => [String(n), `Last ${n} ${L.UNIT_WORD[C.unit]}`]), String(C.count[C.unit]), (v) => { C.count[C.unit] = Number(v); load(); }, "w-40");
    range.setAttribute("aria-label", "Range");
    return h("div", { class: "row" }, units, range);
  }

  function paint() {
    for (const c of C.charts) c.handle && c.handle.destroy();
    C.charts = [];
    const nodes = [periodBar(), calorieSection(), weightSection()];
    root().replaceChildren(...nodes);
    for (const c of C.charts) c.handle = C.lib.mountChart(c.host, c.options);
    showPicked();
  }

  window.CalCharts = { show: load };
})();
