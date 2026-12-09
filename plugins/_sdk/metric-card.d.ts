// Types of metric-card.js, for the tests and any app-side user.
import type { ChartDef, ChartOptions, ChartSeries } from "./chart.js";

export interface MetricsApi {
  overview(): Promise<{ metrics: { def: ChartDef; latest: { date: string; value: number } | null; previous: { date: string; value: number } | null; mean: number | null }[] }>;
  series(metric: string, unit: string, count: number): Promise<ChartSeries>;
  on(metric: string, date: string): Promise<number | null>;
  set(metric: string, date: string, value: number): Promise<void>;
  delete(metric: string, date: string): Promise<void>;
  update(id: string, def: ChartDef | null): Promise<void>;
}
export interface MetricCardOptions {
  api: MetricsApi;
  id: string;
  unit: "day" | "week" | "month";
  count: number;
  entry?: boolean;
  canRemove?: boolean;
  height?: number;
  chart?: Partial<ChartOptions> | ((ctx: { series: ChartSeries; def: ChartDef }) => Partial<ChartOptions>);
  extra?: (ctx: { series: ChartSeries; def: ChartDef }) => Node | null;
  onChange?: (kind: "values" | "def" | "removed", def?: ChartDef) => void;
  onError?: (error: unknown) => void;
}
export function mountMetricCard(
  host: HTMLElement,
  options: MetricCardOptions,
): { refresh(): Promise<void>; update(options: Partial<MetricCardOptions>): void; destroy(): void };
/** The phone's period row (= PeriodRow in Metrics.tsx); needs /_sdk/kit.js. */
export function periodRow(options: {
  unit: "day" | "week" | "month";
  count: number;
  units?: ("day" | "week" | "month")[];
  label?: string;
  onChange: (unit: "day" | "week" | "month", count: number) => void;
}): HTMLElement;
