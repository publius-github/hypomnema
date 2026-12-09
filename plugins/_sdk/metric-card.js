// Hypomnema plugin metric card: the Tracker's card for one metric (its name, where
// it stands and its pace, the goal and the day it is reached, the chart, the row
// to enter or correct a day's value, and the form to change the metric itself),
// framework-free, over the same `hypomnema.metrics` calls. A plugin loads it with
//   const { mountMetricCard } = await import(new URL("/_sdk/metric-card.js", document.baseURI).href);
//   const card = mountMetricCard(element, { api: hypomnema.metrics, id: "weight", unit: "day", count: 30 });
//   card.update({ unit: "week", count: 26 });   // another period
//   card.refresh();                              // the values changed elsewhere
//   card.destroy();
//
// options:
//   api, id, unit, count     as above; the metric must exist (add it with api.add)
//   entry: false             no row to enter a value (values that come from elsewhere)
//   canRemove: true          "Remove metric" in the form; a plugin cannot do it, so no
//   height                   of the chart, 160 as in the Tracker (120 on the phone)
//   chart                    options handed to the chart (chart.js): bars, lines, dotColor,
//                            note, onPick(date, value); or a function of ({ series, def })
//                            returning them, so they follow a goal the user just changed
//   extra({ series, def })   a node shown under the chart (a plugin's own figures)
//   onChange(kind, def)      "values" after a value was set or deleted, "def" after the
//                            metric was changed (with the new definition)
//   onError(error)           where a refused call is shown; default: an alert line in the card
// Needs /_sdk/base.css for its buttons and fields. On the phone (html[data-compact]) with
// /_sdk/kit.js loaded, the row to enter a value is the Tracker's phone one: the Day's add
// row in the card, opening a sheet with the value, the day and Delete (Metrics.tsx).
//
//   periodRow({ unit, count, onChange(unit, count) })  the phone's period row (= PeriodRow in
//                            Metrics.tsx): "Last 30 days", every unit and range in a sheet

import { dateLabel, formatValue, goalDate, metricName, mountChart, pace, parseNumber, RANGES, UNIT_WORD, withUnit } from "./chart.js";

const el = (tag, props, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "style") node.style.cssText = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k === "value") node.value = v;
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== undefined && kid !== null && kid !== false) node.append(kid);
  return node;
};

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** = dayWord in Metrics.tsx: "Today", "Yesterday", else "9 Dec". */
function dayWord(date) {
  const today = todayISO();
  if (date === today) return "Today";
  const y = new Date(`${today}T00:00:00`);
  y.setDate(y.getDate() - 1);
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  return date === yesterday ? "Yesterday" : dateLabel(date, "day", false);
}

/** = PeriodRow in Metrics.tsx (needs /_sdk/kit.js). */
export function periodRow({ unit, count, units = ["day", "week", "month"], label = "Period", onChange }) {
  const options = units.flatMap((u) => RANGES[u].map((n) => ({ value: `${u}:${n}`, label: `Last ${n} ${UNIT_WORD[u]}` })));
  return window.hyKit.choiceRow({ label, value: `${unit}:${count}`, options, onChange: (v) => { const [u, n] = v.split(":"); onChange(u, Number(n)); } });
}

const LABEL = "font-size:0.6875rem;font-weight:var(--hy-w-semibold,600);letter-spacing:0.05em;text-transform:uppercase;color:var(--hy-content-muted)";

export function mountMetricCard(host, initial) {
  // the Tracker's card is 160 high, 120 on the phone (html[data-compact], sdk.js)
  const compact = document.documentElement.dataset.compact !== undefined;
  let o = { entry: true, canRemove: false, height: compact ? 120 : 160, ...initial };
  const st = { editing: false, view: null, series: null, existing: null, date: todayISO(), text: "" };
  let chart = null;
  let gone = false;

  const fail = (e) => (o.onError ? o.onError(e) : host.prepend(el("div", { class: "warn small", role: "alert", text: e && e.message ? e.message : String(e) })));

  async function refresh() {
    try {
      const overview = await o.api.overview();
      st.view = overview.metrics.find((v) => v.def.id === o.id) || null;
      if (st.view) {
        [st.series, st.existing] = await Promise.all([o.api.series(o.id, o.unit, o.count), o.api.on(o.id, st.date)]);
      }
    } catch (e) {
      return fail(e);
    }
    if (!gone) render();
  }

  function teardown() {
    if (chart) chart.destroy();
    chart = null;
  }

  // ---- the card ----------------------------------------------------------------------------
  function render() {
    teardown();
    const view = st.view;
    if (!view) return host.replaceChildren(el("div", { class: "card muted", text: `No metric "${o.id}" yet.` }));
    if (st.editing) return host.replaceChildren(form(view.def));
    const def = view.def;
    const smooth = def.line === "mean";
    const headline = smooth && view.mean !== null ? view.mean : (view.latest ? view.latest.value : null);
    const trend = smooth && st.series ? pace(st.series, o.unit === "day") : null;
    const reach = trend && def.goal !== undefined && view.latest && headline !== null ? goalDate(view.latest.date, headline, def.goal, trend.rate) : null;

    const head = el("div", { class: "row", style: "align-items:baseline;justify-content:space-between;gap:0.5rem" }, el("span", { style: LABEL, text: metricName(def) }));
    const right = el("span", { class: "row", style: "align-items:baseline;gap:0.5rem" });
    if (view.latest && headline !== null) {
      right.append(el("span", { style: "font-weight:var(--hy-w-semibold,600)", title: smooth ? `mean of the 7 days to ${dateLabel(view.latest.date, "day")}; last value ${withUnit(view.latest.value, def)}` : "", text: withUnit(headline, def) }));
      right.append(smooth ? (trend ? paceBadge(trend, def) : null) : change(view));
    } else right.append(el("span", { class: "muted small", text: "no values yet" }));
    if (def.goal !== undefined) right.append(el("span", { class: "muted small", title: reach ? "at this pace" : "", text: `goal ${withUnit(def.goal, def)}${reach ? ` · ~${dateLabel(reach, "day")}` : ""}` }));
    right.append(el("button", { class: "btn btn-ghost btn-icon btn-sm", type: "button", title: "Edit this metric", "aria-label": `Edit ${metricName(def)}`, onclick: () => { st.editing = true; render(); } }, window.hyIcon ? window.hyIcon("more") : "⋯"));
    head.append(right);

    const chartHost = el("div");
    const box = el("div", { class: "card", style: "gap:0.5rem" }, head,
      def.description ? el("p", { class: "muted small", style: "margin:0;white-space:pre-line", text: def.description }) : null, chartHost);
    if (st.series) {
      const chartOptions = (typeof o.chart === "function" ? o.chart({ series: st.series, def }) : o.chart) || {};
      chart = mountChart(chartHost, {
        series: st.series, def, unit: o.unit, height: o.height, ...chartOptions,
        onPick: (d, v) => {
          st.date = d;
          st.text = formatValue(v, def);
          if (phone() && o.entry) { st.existing = v; openSheet(def); } else syncEntry();
          if (chartOptions.onPick) chartOptions.onPick(d, v);
        },
      });
      const extra = o.extra && o.extra({ series: st.series, def });
      if (extra) box.append(extra);
    }
    if (o.entry) box.append(phone() ? phoneEntry(def) : entryRow(def));
    host.replaceChildren(box);
  }

  function change(view) {
    if (!view.latest || !view.previous) return null;
    const delta = view.latest.value - view.previous.value;
    if (Math.abs(delta) < 1e-9) return el("span", { class: "muted small", text: "no change" });
    const better = view.def.better || "none";
    const good = better === "none" ? null : (better === "up") === delta > 0;
    return el("span", { class: "small " + (good === null ? "muted" : good ? "accent" : "bad"), title: `since ${view.previous.date}`, text: `${delta > 0 ? "▲" : "▼"} ${withUnit(Math.abs(delta), view.def)}` });
  }

  function paceBadge(p, def) {
    const shown = formatValue(Math.abs(p.rate), def);
    const title = `from ${withUnit(p.from.value, def)} on ${dateLabel(p.from.date, "day")} to ${withUnit(p.to.value, def)} on ${dateLabel(p.to.date, "day")}`;
    if (Number(shown) === 0) return el("span", { class: "muted small", title, text: "flat" });
    const better = def.better || "none";
    const good = better === "none" ? null : (better === "up") === p.rate > 0;
    return el("span", { class: "small " + (good === null ? "muted" : good ? "accent" : "bad"), title, text: `${p.rate > 0 ? "▲" : "▼"} ${def.unit ? `${shown} ${def.unit}` : shown}/wk` });
  }

  // ---- the phone: the Day's add row, a sheet with the value, the day and Delete ------------------
  const phone = () => compact && !!window.hyKit;
  function phoneEntry(def) {
    const has = st.existing !== null && st.existing !== undefined;
    const open = () => openSheet(def);
    const bar = window.hyKit.addBar({ placeholder: has ? `${dayWord(st.date)}: ${withUnit(st.existing, def)}` : `${dayWord(st.date)}${def.unit ? `, ${def.unit}` : ""}`, action: has ? "Edit" : "Add", onClick: open });
    bar.classList.add("hk-add-inline");
    return bar;
  }
  function openSheet(def) {
    const K = window.hyKit;
    const has = st.existing !== null && st.existing !== undefined;
    K.sheet({ title: metricName(def) }, (close) => [
      K.inputForm({
        label: `${metricName(def)} value`, initial: st.text, placeholder: has ? formatValue(st.existing, def) : def.unit || "value",
        inputmode: "decimal", action: has ? "Replace" : "Add", parse: (t) => parseNumber(t) ?? undefined,
        onSet: async (v) => {
          close();
          try { await o.api.set(o.id, st.date, v); } catch (e) { return fail(e); }
          afterValue();
        },
      }),
      K.dateRow({ label: "Day", value: st.date, display: dayWord(st.date), max: todayISO(), onChange: async (day) => {
        st.date = day;
        st.text = "";
        try { st.existing = await o.api.on(o.id, st.date); } catch (err) { return fail(err); }
        close();
        render();
        openSheet(def);
      } }),
      has ? K.actionRow({ label: "Delete this day's value", hint: withUnit(st.existing, def), danger: true, trailing: null, onClick: async () => {
        close();
        try { await o.api.delete(o.id, st.date); } catch (e) { return fail(e); }
        afterValue();
      } }) : null,
    ]);
  }

  // ---- a day's value: a date, a value, Add or Replace, delete -----------------------------------
  let dateIn, valueIn, saveBtn, delBtn;
  function entryRow(def) {
    dateIn = el("input", { class: "input", style: "width:8rem", type: "date", "aria-label": `${metricName(def)} date`, max: todayISO(), value: st.date });
    valueIn = el("input", { class: "input", style: "width:6rem", type: "text", inputmode: "decimal", "aria-label": `${metricName(def)} value`, value: st.text });
    saveBtn = el("button", { class: "btn btn-sm", type: "submit" });
    delBtn = el("button", { class: "btn btn-ghost btn-icon btn-sm danger", type: "button", title: "Delete this day's value", "aria-label": `Delete the ${metricName(def)} value of ${st.date}`, onclick: async () => {
      try { await o.api.delete(o.id, st.date); } catch (e) { return fail(e); }
      afterValue();
    } }, window.hyIcon ? window.hyIcon("trash") : "×");
    dateIn.addEventListener("change", async () => {
      st.date = dateIn.value || todayISO();
      try { st.existing = await o.api.on(o.id, st.date); } catch (e) { return fail(e); }
      syncEntry();
    });
    valueIn.addEventListener("input", () => { st.text = valueIn.value; syncEntry(); });
    syncEntry(def);
    return el("form", { class: "row", onsubmit: async (e) => {
      e.preventDefault();
      const v = parseNumber(st.text);
      if (v === null) return;
      try { await o.api.set(o.id, st.date, v); } catch (err) { return fail(err); }
      afterValue();
    } }, dateIn, valueIn, saveBtn, delBtn);
  }
  function syncEntry(def) {
    if (!dateIn || !st.view) return;
    def = def || st.view.def;
    const has = st.existing !== null && st.existing !== undefined;
    dateIn.value = st.date;
    if (valueIn.value !== st.text) valueIn.value = st.text;
    valueIn.placeholder = has ? formatValue(st.existing, def) : def.unit || "value";
    saveBtn.textContent = has ? "Replace" : "Add";
    saveBtn.disabled = parseNumber(st.text) === null;
    delBtn.style.visibility = has ? "visible" : "hidden";
  }
  async function afterValue() {
    st.text = "";
    st.date = todayISO();
    await refresh();
    if (o.onChange) o.onChange("values");
  }

  // ---- the metric itself: its definition, as the Tracker's form has it -------------------------------
  function form(def) {
    const row = (label, control, hint) => el("div", { style: "display:grid;grid-template-columns:9rem minmax(0,1fr);gap:0.25rem 1rem;align-items:start" },
      el("label", { class: "muted", style: "font-size:0.875rem;padding-top:0.375rem", text: label }),
      el("div", { style: "display:flex;flex-direction:column;gap:0.25rem;min-width:0" }, control, hint ? el("span", { class: "shint", text: hint }) : null));
    const input = (value, attrs) => el("input", { class: "input", style: "width:100%", value, ...attrs });
    const select = (value, options) => {
      const s = el("select", { class: "input", style: "width:100%" }, options.map(([v, label]) => el("option", { value: v, text: label })));
      s.value = value;
      return s;
    };
    const name = input(def.name || "", { placeholder: "Weight", "aria-label": "Name" });
    const description = el("textarea", { class: "input", style: "width:100%;resize:vertical", rows: "2", placeholder: "Optional: what is measured and how", "aria-label": "Description" });
    description.value = def.description || "";
    const unit = input(def.unit || "", { placeholder: "kg", "aria-label": "Unit" });
    const decimals = input(def.decimals !== undefined ? String(def.decimals) : "", { inputmode: "numeric", placeholder: "as typed", "aria-label": "Decimals" });
    const goal = input(def.goal !== undefined ? String(def.goal) : "", { inputmode: "decimal", "aria-label": "Goal" });
    const better = select(def.better || "none", [["none", "either way"], ["down", "lower is better"], ["up", "higher is better"]]);
    const line = select(def.line || "raw", [["raw", "values as entered"], ["mean", "7-day mean"]]);
    const rollup = select(def.rollup || "avg", [["avg", "average"], ["sum", "sum"], ["last", "last value"]]);
    const chartKind = select(def.chart || "line", [["line", "a line"], ["bars", "columns"]]);
    const submit = async (e) => {
      e.preventDefault();
      const g = goal.value.trim() === "" ? null : parseNumber(goal.value);
      if (goal.value.trim() !== "" && g === null) return fail(new Error("The goal must be a number"));
      if (decimals.value.trim() !== "" && !/^[0-6]$/.test(decimals.value.trim())) return fail(new Error("Decimals: a digit from 0 to 6"));
      const next = {
        id: def.id,
        ...(name.value.trim() ? { name: name.value.trim() } : {}),
        ...(description.value.trim() ? { description: description.value.trim() } : {}),
        ...(unit.value.trim() ? { unit: unit.value.trim() } : {}),
        ...(decimals.value.trim() !== "" ? { decimals: Number(decimals.value.trim()) } : {}),
        ...(g !== null ? { goal: g } : {}),
        ...(better.value !== "none" ? { better: better.value } : {}),
        rollup: rollup.value,
        ...(line.value !== "raw" ? { line: line.value } : {}),
        ...(chartKind.value !== "line" ? { chart: chartKind.value } : {}),
      };
      try { await o.api.update(def.id, next); } catch (err) { return fail(err); }
      st.editing = false;
      await refresh();
      if (o.onChange) o.onChange("def", next);
    };
    return el("form", { class: "card", style: "gap:0.75rem", "aria-label": `Edit ${metricName(def)}`, onsubmit: submit },
      el("span", { style: LABEL, text: metricName(def) }),
      row("Name", name, `Values are stored under the id "${def.id}": the name can change, the id stays.`),
      row("Description", description),
      row("Unit", unit),
      row("Decimals", decimals, "0-6; empty shows values as typed."),
      row("Goal", goal, "Optional: drawn as a dashed line on the chart."),
      row("Better", better),
      row("Chart", chartKind, "Columns stand on zero, one for each day or period; a line follows the points."),
      row("Days as", line, "A 7-day mean suits a number that wobbles day to day, like a body weight."),
      row("A week as", rollup, "How the week and month views fold a period's values into one."),
      el("div", { class: "row", style: "border-top:1px solid var(--hy-line);padding-top:0.75rem" },
        el("button", { class: "btn btn-primary", type: "submit", text: "Save" }),
        el("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { st.editing = false; render(); } }),
        o.canRemove ? el("span", { class: "grow" }) : null,
        o.canRemove ? el("button", { class: "btn btn-danger", type: "button", text: "Remove metric", onclick: async () => {
          try { await o.api.update(def.id, null); } catch (err) { return fail(err); }
          if (o.onChange) o.onChange("removed");
        } }) : null));
  }

  refresh();
  return {
    refresh,
    update(next) {
      o = { ...o, ...next };
      refresh();
    },
    destroy() {
      gone = true;
      teardown();
      host.replaceChildren();
    },
  };
}
