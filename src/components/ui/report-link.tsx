import { FileDown } from "lucide-react";

/** Abre o relatório em PDF (gerado no servidor) em nova aba. */
export function ReportLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-surface">
      <FileDown className="size-4" /> Relatório PDF
    </a>
  );
}
