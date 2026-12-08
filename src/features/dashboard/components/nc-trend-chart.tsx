"use client";

import { TREND_COLORS, TrendChart } from "./trend-chart";

const SERIES = [
  { key: "opened", label: "Abertas", color: TREND_COLORS.orange },
  { key: "closed", label: "Encerradas", color: TREND_COLORS.green },
];

export function NcTrendChart({ data }: { data: { month: string; opened: number; closed: number }[] }) {
  return <TrendChart data={data} series={SERIES} ariaLabel="Evolução mensal de RNCs abertas e encerradas nos últimos 6 meses" />;
}
