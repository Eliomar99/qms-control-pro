const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Sao_Paulo" });
const number = new Intl.NumberFormat("pt-BR");
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatDateTime = (v: string | Date) => dateTime.format(new Date(v));
export const formatDate = (v: string | Date) => date.format(new Date(v));
/** Datas sem horário ("2026-12-08") são exibidas sem conversão de fuso. */
const dateOnly = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "UTC" });
export const formatDateOnly = (v: string) => dateOnly.format(new Date(`${v.slice(0, 10)}T00:00:00Z`));

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v)} ${units[i]}`;
}
export const formatNumber = (v: number) => number.format(v);
export const formatCurrencyCents = (cents: number) => currency.format(cents / 100);

const monthShort = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
/** "2026-12" → "dez. 26" */
export function formatMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return monthShort.format(new Date(Date.UTC(y, m - 1, 1)));
}

export function relativeTime(v: string | Date): string {
  const diff = (Date.now() - new Date(v).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  if (diff < 60) return "agora";
  if (diff < 3600) return rtf.format(-Math.round(diff / 60), "minute");
  if (diff < 86400) return rtf.format(-Math.round(diff / 3600), "hour");
  if (diff < 86400 * 30) return rtf.format(-Math.round(diff / 86400), "day");
  return formatDate(v);
}

/** Data de hoje (AAAA-MM-DD) no fuso da empresa. */
export function todayIso(timeZone = "America/Sao_Paulo"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
