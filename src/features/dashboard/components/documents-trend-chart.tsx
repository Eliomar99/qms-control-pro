"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { formatMonth } from "@/lib/format";

// Paleta validada (contraste ≥ 3:1 e separação para daltonismo ΔE ≥ 8).
const SERIES = [
  { key: "created", label: "Cadastrados", color: "#14935C" },
  { key: "approved", label: "Aprovados", color: "#C9650E" },
] as const;

type Row = { month: string; created: number; approved: number };

function TrendTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-ink">{formatMonth(String(label))}</p>
      {SERIES.map((s) => {
        const p = payload.find((x) => x.dataKey === s.key);
        return (
          <p key={s.key} className="flex items-center gap-2 text-ink-muted">
            <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}: <span className="font-medium tabular-nums text-ink">{p?.value ?? 0}</span>
          </p>
        );
      })}
    </div>
  );
}

export function DocumentsTrendChart({ data }: { data: Row[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.created, d.approved]));
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-ink-muted" aria-hidden>
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: s.color }} />{s.label}</span>
        ))}
      </div>
      <div className="h-64" role="img" aria-label="Evolução mensal de documentos cadastrados e aprovados nos últimos 6 meses">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#EEF2F0" vertical={false} />
            <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fill: "#5B6B66", fontSize: 12 }} axisLine={{ stroke: "#E2E8E5" }} tickLine={false} />
            <YAxis allowDecimals={false} domain={[0, max]} tick={{ fill: "#5B6B66", fontSize: 12 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip content={TrendTooltip} cursor={{ stroke: "#8A9893", strokeWidth: 1 }} />
            {SERIES.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
                dot={{ r: 4, fill: s.color, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-xs text-ink-muted">
        <summary className="cursor-pointer select-none font-medium text-brand-600">Ver dados em tabela</summary>
        <table className="mt-2 w-full text-left">
          <thead><tr className="border-b border-line"><th className="py-1 font-medium">Mês</th>{SERIES.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}</tr></thead>
          <tbody>{data.map((d) => <tr key={d.month} className="border-b border-line/60"><td className="py-1">{formatMonth(d.month)}</td><td className="py-1 text-right tabular-nums">{d.created}</td><td className="py-1 text-right tabular-nums">{d.approved}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
