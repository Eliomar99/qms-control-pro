"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { formatMonth } from "@/lib/format";

/** Paleta validada (contraste ≥ 3:1 e separação para daltonismo ΔE ≥ 8). */
export const TREND_COLORS = { green: "#14935C", orange: "#C9650E" } as const;

export interface TrendSeries { key: string; label: string; color: string }
type Row = { month: string } & Record<string, number | string>;

export function TrendChart({ data, series, ariaLabel }: { data: Row[]; series: TrendSeries[]; ariaLabel: string }) {
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key] ?? 0))));

  const TrendTooltip = ({ active, payload, label }: TooltipContentProps<ValueType, NameType>) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg">
        <p className="mb-1 font-medium text-ink">{formatMonth(String(label))}</p>
        {series.map((s) => (
          <p key={s.key} className="flex items-center gap-2 text-ink-muted">
            <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}: <span className="font-medium tabular-nums text-ink">{payload.find((x) => x.dataKey === s.key)?.value ?? 0}</span>
          </p>
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-ink-muted" aria-hidden>
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: s.color }} />{s.label}</span>
        ))}
      </div>
      <div className="h-64" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#EEF2F0" vertical={false} />
            <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fill: "#5B6B66", fontSize: 12 }} axisLine={{ stroke: "#E2E8E5" }} tickLine={false} />
            <YAxis allowDecimals={false} domain={[0, max]} tick={{ fill: "#5B6B66", fontSize: 12 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip content={TrendTooltip} cursor={{ stroke: "#8A9893", strokeWidth: 1 }} />
            {series.map((s) => (
              <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
                dot={{ r: 4, fill: s.color, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-xs text-ink-muted">
        <summary className="cursor-pointer select-none font-medium text-brand-600">Ver dados em tabela</summary>
        <table className="mt-2 w-full text-left">
          <thead><tr className="border-b border-line"><th className="py-1 font-medium">Mês</th>{series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
          <tbody>{data.map((d) => (
            <tr key={d.month} className="border-b border-line/60">
              <td className="py-1">{formatMonth(d.month)}</td>
              {series.map((s) => <td key={s.key} className="py-1 text-right tabular-nums">{d[s.key] ?? 0}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </details>
    </div>
  );
}
