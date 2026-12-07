"use client";

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

type Row = { label: string; count: number };

function BarTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as Row;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-ink">{row.label}</p>
      <p className="text-ink-muted"><span className="font-medium tabular-nums text-ink">{row.count}</span> registro(s)</p>
    </div>
  );
}

/** Barras horizontais de série única (magnitude por categoria). */
export function StatusBarChart({ data, ariaLabel }: { data: Row[]; ariaLabel: string }) {
  const sorted = [...data].sort((a, b) => b.count - a.count);
  return (
    <div style={{ height: Math.max(120, sorted.length * 40 + 16) }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 0 }} barCategoryGap={12}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={104} tick={{ fill: "#5B6B66", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip content={BarTooltip} cursor={{ fill: "#F0F6F3" }} />
          <Bar dataKey="count" fill="#247653" barSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill="#1C2925" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
