// Types of chart.js, for the app side (Metrics.tsx).
export type ChartUnit = "day" | "week" | "month";
export interface ChartDef {
  id: string;
  name?: string;
  unit?: string;
  decimals?: number;
  goal?: number;
  line?: "raw" | "mean";
  chart?: "line" | "bars";
  rollup?: "avg" | "sum" | "last";
  better?: "up" | "down" | "none";
}
export interface ChartPoint {
  date: string;
  value: number | null;
  avg: number | null;
}
export interface ChartSeries {
  start: string;
  end: string;
  points: ChartPoint[];
}
export interface ChartOptions {
  series: ChartSeries;
  def: ChartDef;
  unit: ChartUnit;
  height: number;
  onPick?: (date: string, value: number) => void;
  bars?: boolean;
  lines?: { value: number; label?: string; color?: string }[];
  legend?: { color: string; label: string; shape?: "dot" | "bar" }[];
  dotColor?: (point: ChartPoint) => string | undefined;
  note?: (point: ChartPoint) => string;
  goalLabel?: string;
  onActive?: (point: ChartPoint | null) => void;
}
export interface Trend {
  text: string;
  tone: "good" | "bad" | null;
  title: string;
}
export interface Pace {
  rate: number;
  from: { date: string; value: number };
  to: { date: string; value: number };
}
export const RANGES: Record<ChartUnit, number[]>;
export const DEFAULT_RANGE: Record<ChartUnit, number>;
export const UNIT_LABEL: Record<ChartUnit, string>;
export const UNIT_WORD: Record<ChartUnit, string>;
export const MIN_PACE_DAYS: number;
export const MAX_GOAL_DAYS: number;
export function formatValue(value: number, def: ChartDef): string;
export function metricName(def: ChartDef): string;
export function withUnit(value: number, def: ChartDef): string;
export function dateLabel(date: string, unit: ChartUnit, year?: boolean): string;
export function parseNumber(text: string): number | null;
export function pace(series: ChartSeries, smooth: boolean): Pace | null;
export function trendOf(
  view: { def: ChartDef; latest: { date: string; value: number } | null; previous: { date: string; value: number } | null },
  trend: Pace | null,
): Trend | null;
export function goalDate(date: string, value: number, goal: number, rate: number): string | null;
export function periodStarts(unit: ChartUnit, count: number, today: string): string[];
export function seriesOf(
  rows: { date: string; value: number | null }[],
  opts: { unit: ChartUnit; count: number; today: string; rollup?: "avg" | "sum" | "last" },
): ChartSeries;
export function mountChart(
  host: HTMLElement,
  options: ChartOptions,
): { update(options: ChartOptions): void; destroy(): void };
