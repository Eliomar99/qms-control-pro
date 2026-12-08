"use client";

import { TREND_COLORS, TrendChart } from "./trend-chart";

const SERIES = [
  { key: "created", label: "Cadastrados", color: TREND_COLORS.green },
  { key: "approved", label: "Aprovados", color: TREND_COLORS.orange },
];

export function DocumentsTrendChart({ data }: { data: { month: string; created: number; approved: number }[] }) {
  return <TrendChart data={data} series={SERIES} ariaLabel="Evolução mensal de documentos cadastrados e aprovados nos últimos 6 meses" />;
}
