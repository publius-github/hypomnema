// Hypomnema plugin chart: the Tracker's metric chart, framework-free, so the
// app and a plugin draw the same one. The Tracker (Metrics.tsx) mounts it in a
// React effect; a plugin loads it with
//   const url = new URL("/_sdk/chart.js", document.baseURI).href; // import() of a bare path fails in the sandbox
//   const { mountChart, seriesOf, pace, goalDate } = await import(url);
//
// A chart shows one series on a time axis. The day view draws the measured
// days as a line or, for a def with `line: "mean"`, as faint dots under a
// line of their seven-day mean (a daily weight moves a kilo either way; the
// mean is the trend). The week and month views draw one point per period,
// folded by the def's `rollup`, with a gap where nothing was measured. The
// dashed line is the def's `goal`. Hover or tap picks the nearest point; on
// the day view a click also hands its day to `onPick`.
//
//   const chart = mountChart(element, { series, def, unit, height, onPick, lines, dotColor });
//   chart.update({ ...options });   // new data or options, same element
//   chart.destroy();
//
// series: { start, end, points: [{ date, value|null, avg|null }] }, as the
//   Tracker's metric_series returns it; `seriesOf` builds one from plain
//   {date, value} rows the way the app's backend does.
// def: { id, name?, unit?, decimals?, goal?, line?: "raw"|"mean", rollup?, chart?: "line"|"bars" }
// unit: "day" | "week" | "month"
//
// What a plugin may bend (the base stays the app's own):
//   lines:    [{ value, label, color }]  more dashed reference lines (maintenance next to
//             a calorie goal), named in the legend
//   legend:   [{ color, label, shape?: "dot"|"bar" }]  what a tint means, added to the
//             legend under the chart (within the goal, over maintenance)
//   bars:     true                       columns from zero instead of a line, for a chart
//             that is always columns (a metric chooses with its own `chart: bars`)
//   dotColor: (point) => css color       tint a point or a column (a day over its goal)
//   note:     (point) => string          appended to the picked point's line in the legend
//   trend:    { text, tone: "good"|"bad"|null, title }  the metric's pace or change, at the
//             right of the picked point's line (trendOf builds it)
//   goalLabel: string                    the goal's name in the legend ("goal 90 kg · ~3 Mar")
//   caption:  string                     a sentence about the chart, the legend's last line
//
// On the chart itself only the axes: the figures and the keys sit under it, past a hairline,
// so a narrow chart stays a chart (the card over it holds the name and where it stands).
//
// Colors come from the page's own theme: the plugin SDK's --hy-* variables,
// the app's --color-* ones inside the app.

const NS = "http://www.w3.org/2000/svg";
const ACCENT = "var(--hy-accent, var(--color-accent))";
const MUTED = "var(--hy-content-muted, var(--color-content-muted))";
const LINE = "var(--hy-line, var(--color-line))";
const SURFACE = "var(--hy-surface, var(--color-surface))";
const SURFACE_ALT = "var(--hy-surface-alt, var(--color-surface-alt))";
const CONTENT = "var(--hy-content, var(--color-content))";
const DANGER = "var(--hy-danger, var(--color-danger))";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The ranges each unit offers, and the one it opens on. */
export const RANGES = { day: [7, 14, 30, 90, 365], week: [12, 26, 52], month: [12, 24, 60] };
export const DEFAULT_RANGE = { day: 30, week: 26, month: 24 };
export const UNIT_LABEL = { day: "Days", week: "Weeks", month: "Months" };
export const UNIT_WORD = { day: "days", week: "weeks", month: "months" };

/** The value as it shows: the def's own decimals, else up to two. */
export function formatValue(value, def) {
  if (def.decimals !== undefined) return value.toFixed(def.decimals);
  return String(Math.round(value * 100) / 100);
}

export function metricName(def) {
  return def.name ?? def.id;
}

/** "82.4 kg" */
export function withUnit(value, def) {
  return def.unit ? `${formatValue(value, def)} ${def.unit}` : formatValue(value, def);
}

/** "17 Aug 2026" for a day, "Aug 2026" for a month. */
export function dateLabel(date, unit, year = true) {
  const month = MONTHS_SHORT[Number(date.slice(5, 7)) - 1];
  if (unit === "month") return `${month} ${date.slice(0, 4)}`;
  const day = `${Number(date.slice(8, 10))} ${month}`;
  return year ? `${day} ${date.slice(0, 4)}` : day;
}

/** A typed number, comma or point as the decimal mark; null = not one. */
export function parseNumber(text) {
  const t = String(text).trim().replace(",", ".");
  if (t === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

const dayNumber = (date) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000;
const dayISO = (n) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** A pace needs its ends this many days apart: shorter, a day's wobble is all it shows. */
export const MIN_PACE_DAYS = 3;
/** A goal date further out than this is noise, not a forecast. */
export const MAX_GOAL_DAYS = 730;

/**
 * The pace of the line the chart draws, per week: from its first point to its
 * last, so the number agrees with the ends on screen (a fitted slope follows
 * the whole shape and can point down while the line ends higher than it
 * started). `smooth` reads the seven-day mean. Null with fewer than two points
 * or ends under MIN_PACE_DAYS apart. Returns { rate, from, to }.
 */
export function pace(series, smooth) {
  const line = series.points.flatMap((p) => {
    const v = smooth ? p.avg : p.value;
    return v === null ? [] : [{ date: p.date, value: v }];
  });
  if (line.length < 2) return null;
  const from = line[0];
  const to = line[line.length - 1];
  const span = dayNumber(to.date) - dayNumber(from.date);
  if (span < MIN_PACE_DAYS) return null;
  return { rate: ((to.value - from.value) / span) * 7, from, to };
}

/**
 * The day `value` on `date` reaches `goal` at `rate` per week; null when moving
 * away from it, standing still, or past MAX_GOAL_DAYS.
 */
export function goalDate(date, value, goal, rate) {
  const remaining = goal - value;
  if (remaining === 0) return date;
  if (rate === 0 || remaining * rate < 0) return null;
  const days = Math.round(remaining / (rate / 7));
  return days > MAX_GOAL_DAYS ? null : dayISO(dayNumber(date) + days);
}

/**
 * What stands beside a metric's value: the pace of the line drawn for a 7-day
 * mean (`trend`, from pace()), else the change since the value before; toned
 * by the def's `better`. { text, tone: "good"|"bad"|null, title } or null.
 */
export function trendOf(view, trend) {
  const def = view.def;
  const better = def.better || "none";
  const tone = (up) => (better === "none" ? null : (better === "up") === up ? "good" : "bad");
  if (def.line === "mean") {
    if (!trend) return null;
    const shown = formatValue(Math.abs(trend.rate), def);
    const title = `from ${withUnit(trend.from.value, def)} on ${dateLabel(trend.from.date, "day")} to ${withUnit(trend.to.value, def)} on ${dateLabel(trend.to.date, "day")}`;
    if (Number(shown) === 0) return { text: "flat", tone: null, title };
    return { text: `${trend.rate > 0 ? "▲" : "▼"} ${def.unit ? `${shown} ${def.unit}` : shown}/wk`, tone: tone(trend.rate > 0), title };
  }
  if (!view.latest || !view.previous) return null;
  const delta = view.latest.value - view.previous.value;
  const since = `since ${dateLabel(view.previous.date, "day", false)}`;
  if (Math.abs(delta) < 1e-9) return { text: `no change ${since}`, tone: null, title: "" };
  return { text: `${delta > 0 ? "▲" : "▼"} ${withUnit(Math.abs(delta), def)} ${since}`, tone: tone(delta > 0), title: "" };
}

// ---- building a series from plain rows (the backend's metric_series, for a plugin) ----------

/** The first day of each of the last `count` days, weeks (from Monday) or months up to `today`. */
export function periodStarts(unit, count, today) {
  const t = dayNumber(today);
  const out = [];
  if (unit === "day") {
    for (let n = count - 1; n >= 0; n--) out.push(dayISO(t - n));
  } else if (unit === "week") {
    const monday = t - ((new Date(t * 86_400_000).getUTCDay() + 6) % 7);
    for (let n = count - 1; n >= 0; n--) out.push(dayISO(monday - 7 * n));
  } else {
    const y = +today.slice(0, 4);
    const m = +today.slice(5, 7) - 1;
    for (let n = count - 1; n >= 0; n--) {
      const i = y * 12 + m - n;
      out.push(`${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}-01`);
    }
  }
  return out;
}

/**
 * A series from rows [{ date, value }] (any order, one per day): the days
 * measured on the day view, one folded point per period on the week and month
 * views. `rollup` is "avg" (default), "sum" or "last".
 */
export function seriesOf(rows, { unit, count, today, rollup = "avg" }) {
  const starts = periodStarts(unit, count, today);
  const start = starts[0];
  const values = rows
    .filter((r) => r.value !== null && r.value !== undefined && r.date <= today)
    .map((r) => ({ date: r.date, n: dayNumber(r.date), value: r.value }))
    .sort((a, b) => a.n - b.n);
  let points;
  if (unit === "day") {
    points = values
      .filter((v) => v.date >= start)
      .map((v) => {
        const window = values.filter((w) => w.n <= v.n && w.n > v.n - 7).map((w) => w.value);
        return { date: v.date, value: v.value, avg: window.reduce((a, b) => a + b, 0) / window.length };
      });
  } else {
    const buckets = starts.map(() => []);
    for (const v of values) {
      let slot = -1;
      for (let i = 0; i < starts.length && starts[i] <= v.date; i++) slot = i;
      if (slot >= 0) buckets[slot].push(v);
    }
    const fold = (list) => {
      if (!list.length) return null;
      if (rollup === "sum") return list.reduce((a, v) => a + v.value, 0);
      if (rollup === "last") return list[list.length - 1].value;
      return list.reduce((a, v) => a + v.value, 0) / list.length;
    };
    points = starts.map((s, i) => ({ date: s, value: fold(buckets[i]), avg: null }));
  }
  return { start, end: unit === "day" ? today : starts[starts.length - 1], points };
}

// ---- drawing ---------------------------------------------------------------------------------

function el(tag, attrs, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  for (const kid of kids) if (kid) node.append(kid);
  return node;
}

/** Mounts a chart in `host` (an empty element) and returns { update(options), destroy() }. */
export function mountChart(host, initial) {
  let o = initial;
  let width = 600;
  let active = null;
  const div = (css, tag = "div") => {
    const node = document.createElement(tag);
    node.style.cssText = css;
    return node;
  };
  const box = div("display:flex;flex-direction:column;gap:0.25rem");
  const holder = document.createElement("div");
  const foot = div(`display:flex;justify-content:space-between;font-size:0.6875rem;line-height:1rem;color:${MUTED}`);
  foot.setAttribute("aria-hidden", "true");
  // under a hairline, apart from the chart: the picked point and the trend, what the
  // lines and the colours are, a note
  const below = div(`display:flex;flex-direction:column;gap:0.25rem;margin-top:0.25rem;padding-top:0.5rem;border-top:1px solid color-mix(in srgb, ${LINE} 60%, transparent)`);
  const readout = div("display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 0.75rem;font-size:0.75rem;line-height:1rem");
  readout.setAttribute("aria-hidden", "true");
  const head = div(`color:${CONTENT}`, "span");
  const trendNode = document.createElement("span");
  readout.append(head, trendNode);
  const legend = div(`display:flex;flex-wrap:wrap;gap:0.125rem 0.75rem;font-size:0.6875rem;line-height:1rem;color:${MUTED}`);
  legend.setAttribute("data-chart-legend", "");
  const caption = div(`white-space:pre-line;font-size:0.6875rem;line-height:1rem;color:${MUTED}`);
  below.append(readout, legend, caption);
  box.append(holder, foot, below);
  host.replaceChildren(box);

  let geometry = null; // set by draw(): what pointing needs

  function draw() {
    const { series, def, unit, height } = o;
    const points = series.points;
    const measured = points.filter((p) => p.value !== null);
    const isDay = unit === "day";
    // columns when the metric says `chart: bars` (or the plugin asks); a mean is a line's business
    const bars = o.bars === true || def.chart === "bars";
    const smooth = isDay && def.line === "mean" && !bars;
    const lines = o.lines || [];
    const values = [
      ...measured.map((p) => p.value),
      ...(smooth ? points.flatMap((p) => (p.avg === null ? [] : [p.avg])) : []),
      ...(def.goal !== undefined ? [def.goal] : []),
      ...lines.map((l) => l.value),
    ];
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (!Number.isFinite(lo)) {
      lo = 0;
      hi = 1;
    }
    if (hi - lo < 1e-9) {
      lo -= 1;
      hi += 1;
    }
    // columns stand on zero; a line is padded a tenth either side
    let pad = (hi - lo) * 0.1;
    if (bars) {
      pad = Math.max(hi, 1) * 0.1;
      lo = Math.min(0, lo);
      hi += pad;
    } else {
      lo -= pad;
      hi += pad;
    }

    const padLeft = 44, padRight = 8, padTop = 8, padBottom = 8;
    const plotW = Math.max(width - padLeft - padRight, 10);
    const plotH = height - padTop - padBottom;
    const d0 = dayNumber(series.start);
    const span = Math.max(dayNumber(series.end) - d0, 0);
    // columns: one slot per period, a column in the middle of its slot
    const stepDays = unit === "day" ? 1 : unit === "week" ? 7 : 30.4;
    const slot = plotW / (span / stepDays + 1);
    const x = (date) => bars ? padLeft + slot / 2 + ((dayNumber(date) - d0) / stepDays) * slot : span === 0 ? padLeft + plotW / 2 : padLeft + ((dayNumber(date) - d0) / span) * plotW;
    const y = (v) => padTop + (1 - (v - lo) / (hi - lo)) * plotH;

    // a line breaks at a period with nothing measured
    const path = (pick) => {
      let d = "";
      let pen = false;
      points.forEach((p, i) => {
        const v = pick(i);
        if (v === null) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${x(p.date).toFixed(1)},${y(v).toFixed(1)}`;
        pen = true;
      });
      return d;
    };

    const summary =
      measured.length === 0
        ? "nothing measured in this range"
        : `${measured.length} values from ${withUnit(measured[0].value, def)} on ${dateLabel(measured[0].date, unit)} to ${withUnit(measured[measured.length - 1].value, def)} on ${dateLabel(measured[measured.length - 1].date, unit)}`;
    const svg = el("svg", { role: "img", "aria-label": `${metricName(def)}: ${summary}`, width, height });
    // a finger dragged up or down scrolls the page through the chart; a tap still picks the point
    svg.style.cssText = "display:block;touch-action:pan-y;user-select:none";

    for (const t of bars ? [hi - pad, (hi - pad) / 2, 0] : [hi - pad, (hi + lo) / 2, lo + pad]) {
      const label = el("text", { x: padLeft - 6, y: y(t), "text-anchor": "end", "dominant-baseline": "middle", "font-size": 11, fill: MUTED });
      label.textContent = formatValue(t, def);
      svg.append(el("line", { x1: padLeft, x2: padLeft + plotW, y1: y(t), y2: y(t), stroke: LINE, "stroke-opacity": 0.5 }), label);
    }
    if (def.goal !== undefined) svg.append(el("line", { x1: padLeft, x2: padLeft + plotW, y1: y(def.goal), y2: y(def.goal), stroke: MUTED, "stroke-dasharray": "4 3" }));
    // extra reference lines: drawn here, named in the legend
    for (const l of lines) svg.append(el("line", { x1: padLeft, x2: padLeft + plotW, y1: y(l.value), y2: y(l.value), stroke: l.color || MUTED, "stroke-dasharray": "4 3" }));
    const tint = (p) => (o.dotColor && o.dotColor(p)) || ACCENT;
    if (bars) {
      const w = Math.max(slot * 0.7, 1.5);
      for (const p of measured) svg.append(el("rect", { x: x(p.date) - w / 2, y: Math.min(y(p.value), y(0)), width: w, height: Math.max(Math.abs(y(0) - y(p.value)), 1), rx: 1.5, fill: tint(p), "fill-opacity": 0.85 }));
    } else {
      if (smooth) for (const p of measured) svg.append(el("circle", { cx: x(p.date), cy: y(p.value), r: 2.5, fill: tint(p), "fill-opacity": 0.45 }));
      const stroke = { fill: "none", stroke: ACCENT, "stroke-width": 2, "stroke-linejoin": "round" };
      if (smooth) svg.append(el("path", { d: path((i) => points[i].avg), ...stroke }));
      else svg.append(el("path", { d: path((i) => points[i].value), ...stroke }));
      if (!smooth) for (const p of measured) svg.append(el("circle", { cx: x(p.date), cy: y(p.value), r: 3.5, fill: tint(p), stroke: SURFACE_ALT, "stroke-width": 2 }));
    }
    const marker = el("g", { "pointer-events": "none" });
    svg.append(marker);

    const pick = (clientX) => {
      const left = svg.getBoundingClientRect().left;
      let best = null;
      let bestDist = Infinity;
      points.forEach((p, i) => {
        if (p.value === null) return;
        const dist = Math.abs(x(p.date) - (clientX - left));
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      return best;
    };
    svg.addEventListener("mousemove", (e) => show(pick(e.clientX)));
    svg.addEventListener("click", (e) => {
      const i = pick(e.clientX);
      show(i);
      if (isDay && i !== null && o.onPick) o.onPick(points[i].date, points[i].value);
    });
    svg.addEventListener("mouseleave", () => show(null));

    foot.replaceChildren(
      Object.assign(document.createElement("span"), { textContent: dateLabel(series.start, unit, false) }),
      Object.assign(document.createElement("span"), { textContent: dateLabel(series.end, unit, false) }),
    );
    foot.style.paddingLeft = `${padLeft}px`;
    const keys = [
      ...(smooth ? [{ shape: "line", color: ACCENT, label: "7-day mean" }, { shape: "dot", color: ACCENT, faded: true, label: "a day's value" }] : []),
      ...(def.goal !== undefined ? [{ shape: "dash", color: MUTED, label: o.goalLabel || `goal ${withUnit(def.goal, def)}` }] : []),
      ...lines.map((l) => ({ shape: "dash", color: l.color || MUTED, label: l.label ? `${l.label} ${withUnit(l.value, def)}` : withUnit(l.value, def) })),
      ...(o.legend || []).map((k) => ({ shape: k.shape || (bars ? "bar" : "dot"), color: k.color, label: k.label })),
    ];
    legend.replaceChildren(...keys.map(legendKey));
    legend.hidden = keys.length === 0;
    const t = o.trend;
    trendNode.textContent = t ? t.text : "";
    trendNode.title = t && t.title ? t.title : "";
    trendNode.style.color = t && t.tone === "good" ? ACCENT : t && t.tone === "bad" ? DANGER : MUTED;
    caption.textContent = o.caption || "";
    caption.hidden = !o.caption;
    holder.replaceChildren(svg);
    geometry = { points, measured, unit, def, smooth, bars, x, y, marker, padTop, plotH };
    show(active);
  }

  function legendKey(k) {
    const mark = el("svg", { width: 16, height: 8, "aria-hidden": "true" });
    mark.style.cssText = "flex:none";
    if (k.shape === "line" || k.shape === "dash") mark.append(el("line", { x1: 0, x2: 16, y1: 4, y2: 4, stroke: k.color, "stroke-width": k.shape === "line" ? 2 : 1, "stroke-dasharray": k.shape === "dash" ? "4 3" : null }));
    else if (k.shape === "bar") mark.append(el("rect", { x: 4, y: 0, width: 8, height: 8, rx: 1.5, fill: k.color, "fill-opacity": 0.85 }));
    else mark.append(el("circle", { cx: 8, cy: 4, r: 3, fill: k.color, "fill-opacity": k.faded ? 0.45 : 1 }));
    const item = document.createElement("span");
    item.style.cssText = "display:inline-flex;align-items:center;gap:0.25rem";
    item.append(mark, document.createTextNode(k.label));
    return item;
  }

  /** The legend's first line and the marker follow the picked point (the last one, when none is). */
  function show(i) {
    active = i;
    const g = geometry;
    const shown = i ?? (g.measured.length > 0 ? g.points.lastIndexOf(g.measured[g.measured.length - 1]) : null);
    if (shown === null) head.textContent = "Nothing measured in this range yet";
    else {
      const p = g.points[shown];
      const when = dateLabel(p.date, g.unit);
      const prefix = g.unit === "week" ? `Week of ${when}` : when;
      if (p.value === null) head.textContent = `${prefix}: nothing measured`;
      else head.textContent = `${prefix}: ${withUnit(p.value, g.def)}${g.smooth && p.avg !== null ? ` · 7-day mean ${withUnit(p.avg, g.def)}` : ""}${o.note ? o.note(p) : ""}`;
    }
    g.marker.replaceChildren();
    if (shown !== null && g.points[shown].value !== null) {
      const p = g.points[shown];
      g.marker.append(
        el("line", { x1: g.x(p.date), x2: g.x(p.date), y1: g.padTop, y2: g.padTop + g.plotH, stroke: MUTED, "stroke-opacity": 0.5 }),
        g.bars ? null : el("circle", { cx: g.x(p.date), cy: g.y(p.value), r: 4.5, fill: (o.dotColor && o.dotColor(p)) || ACCENT, stroke: SURFACE, "stroke-width": 2 }),
      );
    }
  }

  const measure = () => {
    const w = host.clientWidth || 600;
    if (w !== width) {
      width = w;
      draw();
    }
  };
  width = host.clientWidth || 600;
  draw();
  let observer = null;
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(measure);
    observer.observe(host);
  }
  return {
    update(next) {
      o = next;
      active = null;
      draw();
    },
    destroy() {
      if (observer) observer.disconnect();
      host.replaceChildren();
    },
  };
}
