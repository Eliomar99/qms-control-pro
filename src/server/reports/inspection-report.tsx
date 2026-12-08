import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { ServerSupabase } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type { OrgContext } from "@/server/auth/session";
import type { InspectionDetail, InspectionItem } from "@/server/repositories/inspections";
import {
  INSPECTION_RESULT_LABELS, INSPECTION_STATUS_LABELS, INSPECTION_TYPE_LABELS, ITEM_RESULT_LABELS, type InspectionType,
} from "@/features/inspections/labels";
import { loadPhotos, reportHeader } from "./data";
import { Cell, COLORS, Fields, Paragraph, Photos, ReportDocument, Section, Signatures, Table, textStyles, type Column } from "./layout";
import { pdfText } from "./pdf-text";

const RESULT_COLOR: Record<string, string> = { conforming: COLORS.brandMid, nonconforming: COLORS.danger, not_applicable: COLORS.muted, pending: COLORS.accent };
const person = (p: InspectionDetail["inspector"]) => (p ? p.full_name || p.email : null);

export async function inspectionReport(supabase: ServerSupabase, ctx: OrgContext, ins: InspectionDetail) {
  const statusLabel = ins.result
    ? `${INSPECTION_STATUS_LABELS[ins.status]} · ${INSPECTION_RESULT_LABELS[ins.result]}`
    : INSPECTION_STATUS_LABELS[ins.status];
  const [header, photos] = await Promise.all([
    reportHeader(supabase, ctx, { kind: "Relatório de inspeção", code: ins.code, title: ins.title, status: statusLabel }),
    loadPhotos(supabase, ctx.organization.id, "inspection-item", ins.items.map((i) => i.id)),
  ]);
  const counts = ins.items.reduce<Record<string, number>>((a, i) => ({ ...a, [i.result]: (a[i.result] ?? 0) + 1 }), {});
  const summary = Object.entries(counts).map(([k, n]) => `${ITEM_RESULT_LABELS[k as InspectionItem["result"]]}: ${n}`).join(" · ");

  const columns: Column<InspectionItem>[] = [
    { header: "#", width: "6%", render: (_, i) => <Cell>{String(i + 1)}</Cell> },
    { header: "Item verificado", width: "40%", render: (r) => (
      <View>
        <Cell>{r.description}</Cell>
        {r.criterion && <Text style={[textStyles.td, { fontSize: 7.5, color: COLORS.muted }]}>{pdfText(`Critério: ${r.criterion}`)}</Text>}
      </View>
    ) },
    { header: "Resultado", width: "16%", render: (r) => <Cell bold color={RESULT_COLOR[r.result]}>{ITEM_RESULT_LABELS[r.result]}</Cell> },
    { header: "Observação", width: "26%", render: (r) => <Cell>{r.notes}</Cell> },
    { header: "RNC", width: "12%", render: (r) => <Cell>{r.nc?.code}</Cell> },
  ];
  const withPhotos = ins.items.map((item, i) => ({ item, i, photos: photos.get(item.id) ?? [] })).filter((x) => x.photos.length);

  return (
    <ReportDocument header={header}>
      <Section title="Identificação">
        <Fields items={[
          { label: "Obra", value: ins.project ? `${ins.project.code} · ${ins.project.name}` : null },
          { label: "Tipo de inspeção", value: INSPECTION_TYPE_LABELS[ins.inspection_type as InspectionType] ?? ins.inspection_type },
          { label: "Data programada", value: formatDateOnly(ins.scheduled_date) },
          { label: "Inspetor", value: person(ins.inspector) },
          { label: "Iniciada em", value: ins.started_at ? formatDateTime(ins.started_at) : null },
          { label: "Concluída em", value: ins.completed_at ? formatDateTime(ins.completed_at) : null },
          { label: "Observações", value: ins.notes, wide: true },
        ]} />
      </Section>
      <Section title={`Checklist${summary ? ` (${summary})` : ""}`}>
        <Table columns={columns} rows={ins.items} empty="Nenhum item registrado." />
      </Section>
      {withPhotos.length > 0 && (
        <Section title="Registro fotográfico">
          {withPhotos.map(({ item, i, photos: p }) => (
            <View key={item.id} style={{ marginBottom: 8 }} wrap={false}>
              <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>{pdfText(`${i + 1}. ${item.description}`)}</Text>
              <Photos photos={p} />
            </View>
          ))}
        </Section>
      )}
      <Section title="Conclusão">
        <Paragraph empty={ins.status === "completed" ? "Sem conclusão registrada." : "Inspeção ainda não concluída."}>{ins.conclusion}</Paragraph>
      </Section>
      <Signatures roles={["Inspetor", "Responsável técnico da obra"]} />
    </ReportDocument>
  );
}
