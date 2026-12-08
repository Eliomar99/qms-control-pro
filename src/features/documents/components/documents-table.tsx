import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import type { DocumentListItem } from "@/server/repositories/documents";
import { DOCUMENT_STATUS_LABELS, DOCUMENT_STATUS_TONES, DOCUMENT_TYPE_LABELS, revisionLabel, type DocumentType } from "../labels";

export function DocumentsTable({ items, showProject = true }: { items: DocumentListItem[]; showProject?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="px-4 py-2.5 font-medium">Documento</th>
            <th className="px-4 py-2.5 font-medium">Tipo</th>
            {showProject && <th className="px-4 py-2.5 font-medium">Obra</th>}
            <th className="px-4 py-2.5 font-medium">Revisão vigente</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">Atualizado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((d) => (
            <tr key={d.id} className="hover:bg-surface/50">
              <td className="px-4 py-3">
                <Link href={`/documents/${d.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{d.title}</Link>
                <p className="font-mono text-xs text-ink-subtle">{d.code}</p>
              </td>
              <td className="px-4 py-3 text-ink-muted">{DOCUMENT_TYPE_LABELS[d.document_type as DocumentType] ?? d.document_type}</td>
              {showProject && <td className="px-4 py-3 text-ink-muted">{d.project ? <span title={d.project.name}>{d.project.code}</span> : "Corporativo"}</td>}
              <td className="px-4 py-3 tabular-nums text-ink-muted">{d.current_revision ? revisionLabel(d.current_revision.revision_number) : "—"}</td>
              <td className="px-4 py-3"><Badge tone={DOCUMENT_STATUS_TONES[d.status]}>{DOCUMENT_STATUS_LABELS[d.status]}</Badge></td>
              <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-muted">{formatDateTime(d.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
