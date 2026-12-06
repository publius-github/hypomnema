"use strict";
// Calories > Charts: calories per day against the goal and maintenance lines,
// and the weight line with its trend, target date and BMI.
(function () {
  const { h, svg } = CalUI;
  const S = CalStore;
  const App = window.CalApp;
  const C = { range: 30, selected: null, days: [], logWeight: false };
  const RANGES = [7, 14, 30, 90, 365];
  const root = () => document.getElementById("charts");
  const W = 800;

  const zoneColor = { on: "var(--hy-done, #2a9d5c)", between: "var(--hy-warn)", off: "var(--hy-danger)" };

  /** A round axis: the step that gives about `want` ticks, and the top rounded up to it. */
  function niceAxis(lo, hi, want, steps) {
    const raw = (hi - lo) / want;
    const step = steps.find((s) => s >= raw) || steps[steps.length - 1];
    const bottom = Math.floor(lo / step) * step;
    const top = Math.max(Math.ceil(hi / step) * step, bottom + step);
    const ticks = [];
    for (let v = bottom; v <= top + step / 1000; v += step) ticks.push(Math.round(v * 100) / 100);
    return { bottom, top, ticks };
  }
  const zoneText = { on: "within the goal", between: "over the goal, under maintenance", off: "over maintenance" };

  async function load() {
    const to = Cal.today();
    const from = Cal.shift(to, -(C.range - 1));
    const days = await S.readRange(from, to);
    const goal = S.settings.goal;
    // a year is drawn as weeks: the average of the days logged in each
    if (C.range > 90) {
      C.bucket = 7;
      C.days = [];
      for (let i = 0; i < days.length; i += 7) {
        const week = days.slice(i, i + 7);
        const logged = week.filter((d) => d.kcal > 0);
        C.days.push({ date: week[0].date, kcal: logged.length ? Cal.sum(logged, "kcal") / logged.length : 0 });
      }
    } else {
      C.bucket = 1;
      C.days = days;
    }
    C.from = from;
    C.to = to;
    C.goal = goal;
    paint();
  }

  function calorieChart() {
    const goal = C.goal;
    const gk = goal ? goal.kcal : null;
    const mk = goal && goal.maintenance && goal.maintenance !== goal.kcal ? goal.maintenance : null;
    const axis = niceAxis(0, Math.max(...C.days.map((d) => d.kcal), gk || 0, mk || 0, 500), 4, [100, 200, 250, 500, 1000, 2000]);
    const max = axis.top;
    const H = 250, padL = 56, padB = 40, padT = 16;
    const iw = W - padL - 16, ih = H - padB - padT;
    const y = (v) => padT + ih - (v / max) * ih;
    const n = C.days.length;
    const slot = iw / n;
    const bw = Math.max(slot * 0.7, 1.5);
    const el = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": "Calories per day" });
    for (const v of axis.ticks) {
      el.append(svg("line", { x1: padL, x2: W - 16, y1: y(v), y2: y(v), stroke: "var(--hy-line)", "stroke-width": 1 }), Object.assign(svg("text", { x: padL - 14, y: y(v) + 4, "text-anchor": "end", class: "axis" }), { textContent: String(v) }));
    }
    C.days.forEach((d, i) => {
      if (d.kcal <= 0) return;
      const zone = Cal.calorieZone(d.kcal, gk, mk);
      const x = padL + i * slot + (slot - bw) / 2;
      const bar = svg("rect", { x, y: y(d.kcal), width: bw, height: Math.max(y(0) - y(d.kcal), 1), fill: zoneColor[zone], opacity: C.selected === i ? 1 : 0.8, rx: 1.5, class: "bar-hit" });
      bar.append(Object.assign(svg("title"), { textContent: `${CalUI.dayLabel(d.date)}: ${Math.round(d.kcal)} kcal` }));
      bar.addEventListener("click", () => { C.selected = C.selected === i ? null : i; paint(); });
      el.append(bar);
    });
    // the lines are labelled at the left, above their line; two close ones part
    const lines = [[gk, "goal", "var(--hy-done, #2a9d5c)"], [mk, "maintenance", "var(--hy-danger)"]].filter((l) => l[0]);
    lines.forEach(([v, label, color], i) => {
      const near = lines.length === 2 && Math.abs(y(lines[0][0]) - y(lines[1][0])) < 14;
      const below = near && i === 1;
      el.append(svg("line", { x1: padL, x2: W - 16, y1: y(v), y2: y(v), stroke: color, "stroke-width": 1.5, "stroke-dasharray": "5 4" }), Object.assign(svg("text", { x: padL + 10, y: below ? y(v) + 15 : y(v) - 7, "text-anchor": "start", class: "axis", style: `fill:${color}` }), { textContent: `${label} ${v}` }));
    });
    for (const i of new Set([0, Math.floor(n / 2), n - 1])) {
      el.append(Object.assign(svg("text", { x: padL + i * slot + slot / 2, y: H - 12, "text-anchor": i === 0 ? "start" : i === n - 1 ? "end" : "middle", class: "axis" }), { textContent: CalUI.shortDate(C.days[i].date) }));
    }
    return el;
  }

  function calorieSection() {
    const logged = C.days.filter((d) => d.kcal > 0);
    const goal = C.goal;
    const box = h("div", { class: "card chart-card" });
    box.append(h("h3", { class: "h-card", text: "Calories" }));
    if (!logged.length) {
      box.append(h("div", { class: "muted", text: "Nothing logged in this period. Log food on the Dashboard and the bars appear here." }));
      return box;
    }
    const avg = Cal.sum(logged, "kcal") / logged.length;
    const stats = h("div", { class: "stats" },
      CalUI.stat(C.bucket > 1 ? "Weeks logged" : "Days logged", `${logged.length} of ${C.days.length}`),
      CalUI.stat(C.bucket > 1 ? "Average a day (by weeks)" : "Average a day", `${Math.round(avg)} kcal`));
    if (goal) {
      const mk = goal.maintenance && goal.maintenance !== goal.kcal ? goal.maintenance : null;
      const on = logged.filter((d) => Cal.calorieZone(d.kcal, goal.kcal, mk) === "on").length;
      stats.append(CalUI.stat("Within the goal", `${on} of ${logged.length} ${C.bucket > 1 ? "weeks" : "days"}`, on === logged.length ? "ok" : ""));
    } else stats.append(CalUI.stat("Zones", "set a goal in Settings"));
    box.append(stats, calorieChart());
    if (C.selected !== null && C.days[C.selected]) {
      const d = C.days[C.selected];
      const zone = goal ? Cal.calorieZone(d.kcal, goal.kcal, goal.maintenance && goal.maintenance !== goal.kcal ? goal.maintenance : null) : null;
      box.append(h("div", { class: "row" },
        h("span", { class: "grow", text: `${C.bucket > 1 ? "Week of " : ""}${CalUI.dayLabel(d.date)}: ${Math.round(d.kcal)} kcal${zone ? " — " + zoneText[zone] : ""}` }),
        h("button", { class: "btn", text: "Open day", onclick: () => App.openDay(d.date) })));
    }
    return box;
  }

  // ---- weight --------------------------------------------------------------------------
  function weightChart(points, target) {
    const H = 230, padL = 56, padB = 40, padT = 16;
    const iw = W - padL - 20, ih = H - padB - padT;
    const kgs = points.map((p) => p.kg).concat(target ? [target] : []);
    const axis = niceAxis(Math.min(...kgs) - 0.5, Math.max(...kgs) + 0.5, 4, [0.5, 1, 2, 5, 10]);
    const lo = axis.bottom, hi = axis.top;
    const t0 = Cal.epochDay(C.from), t1 = Cal.epochDay(C.to);
    const x = (d) => padL + ((Cal.epochDay(d) - t0) / Math.max(t1 - t0, 1)) * iw;
    const y = (v) => padT + ih - ((v - lo) / (hi - lo)) * ih;
    const el = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": "Weight" });
    for (const v of axis.ticks) {
      el.append(svg("line", { x1: padL, x2: W - 20, y1: y(v), y2: y(v), stroke: "var(--hy-line)" }), Object.assign(svg("text", { x: padL - 14, y: y(v) + 4, "text-anchor": "end", class: "axis" }), { textContent: String(v) }));
    }
    if (target) el.append(svg("line", { x1: padL, x2: W - 20, y1: y(target), y2: y(target), stroke: "var(--hy-done, #2a9d5c)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }), Object.assign(svg("text", { x: padL + 10, y: y(target) - 7, "text-anchor": "start", class: "axis", style: "fill:var(--hy-done, #2a9d5c)" }), { textContent: `target ${target}` }));
    el.append(svg("polyline", { points: points.map((p) => `${x(p.date)},${y(p.kg)}`).join(" "), fill: "none", stroke: "var(--hy-content)", "stroke-width": 2, "stroke-linejoin": "round" }));
    for (const p of points) {
      const dot = svg("circle", { cx: x(p.date), cy: y(p.kg), r: 3.5, fill: "var(--hy-content)" });
      dot.append(Object.assign(svg("title"), { textContent: `${CalUI.dayLabel(p.date)}: ${p.kg} kg` }));
      el.append(dot);
    }
    for (const [d, anchor] of [[C.from, "start"], [C.to, "end"]]) el.append(Object.assign(svg("text", { x: x(d), y: H - 12, "text-anchor": anchor, class: "axis" }), { textContent: CalUI.shortDate(d) }));
    return el;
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

  function weightSection() {
    const points = S.weights.filter((w) => w.date >= C.from && w.date <= C.to);
    const goal = C.goal;
    const target = goal && goal.weightTarget;
    const box = h("div", { class: "card chart-card" });
    const input = CalUI.numInput(S.weightOn(Cal.today()) || (S.latestWeight() || {}).kg || "", { class: "input w-24", "aria-label": "Weight in kg" });
    const save = CalUI.safe(async () => {
      const v = Cal.typed(input.value);
      if (!(v >= 20 && v <= 400)) return CalUI.error(new Error("Weight in kg, 20 to 400"));
      await S.setWeight(Cal.today(), Cal.r1(v));
      C.logWeight = false;
      paint();
    });
    input.addEventListener("keydown", (e) => e.key === "Enter" && save());
    box.append(h("div", { class: "row" }, h("h3", { class: "h-card grow", text: "Weight" }), C.logWeight ? null : h("button", { class: "btn btn-sm", text: "Log weight", onclick: () => { C.logWeight = true; paint(); } })));
    if (C.logWeight) {
      input.addEventListener("keydown", (e) => { if (e.key === "Escape") { C.logWeight = false; paint(); } });
      setTimeout(() => { input.focus(); input.select(); });
      box.append(h("div", { class: "row" }, h("span", { class: "muted", text: "Today" }), input, h("span", { class: "muted", text: "kg" }), h("button", { class: "btn btn-primary btn-sm", text: "Save", onclick: save }), h("button", { class: "btn btn-sm", text: "Cancel", onclick: () => { C.logWeight = false; paint(); } })));
    }
    if (!points.length) {
      box.append(h("div", { class: "muted", text: S.weights.length ? "No weigh-ins in this period." : "No weigh-ins yet. Log your weight to see the line, the trend and when you reach the target." }));
      return box;
    }
    const latest = points[points.length - 1];
    const rate = Cal.ratePerWeek(points);
    const stats = h("div", { class: "stats" }, CalUI.stat(`Latest, ${CalUI.shortDate(latest.date)}`, `${latest.kg} kg`));
    const trend = CalUI.stat("Trend", rate !== null ? `${rate > 0 ? "+" : ""}${Cal.r1(rate)} kg a week` : "—");
    if (rate === null) trend.title = "A trend needs two weigh-ins at least 3 days apart";
    stats.append(trend);
    if (target) {
      const proj = rate === null ? null : Cal.projectedDate(points, target);
      stats.append(CalUI.stat(`Target ${target} kg`, rate === null ? "—" : proj ? `around ${CalUI.shortDate(proj)}` : "not on the way at this rate", rate !== null && !proj ? "warn" : ""));
    }
    box.append(stats);
    // one point is not a line: say what the chart waits for instead of drawing an empty grid
    if (points.length > 1) box.append(weightChart(points, target));
    else box.append(h("div", { class: "muted small", text: "One weigh-in in this period. The line and the trend appear after the next one, at least 3 days later." }));
    const height = S.settings.wizard && S.settings.wizard.height;
    if (height) {
      const b = Cal.bmi(latest.kg, height);
      const band = Cal.bmiBand(b, S.settings.athletic);
      box.append(bmiTile(b, band));
    } else box.append(h("div", { class: "muted small", text: "BMI appears once your height is known (Settings tab)." }));
    return box;
  }

  /** One period for both charts, on top, in the app's own segmented switch. */
  function periodBar() {
    return h("div", { class: "row" }, h("div", { class: "seg", role: "group", "aria-label": "Period" }, RANGES.map((r) => h("button", { "aria-pressed": String(C.range === r), text: r === 365 ? "1 year" : `${r} days`, onclick: () => { C.range = r; C.selected = null; load(); } }))));
  }

  function paint() {
    root().replaceChildren(periodBar(), calorieSection(), weightSection());
  }

  window.CalCharts = { show: load };
})();
