import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { ServerSupabase } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type { OrgContext } from "@/server/auth/session";
import type { AuditDetail } from "@/server/repositories/internal-audits";
import { AUDIT_STATUS_LABELS, AUDIT_TYPE_LABELS, FINDING_TYPE_LABELS, FINDING_TYPES } from "@/features/internal-audits/labels";
import { loadPhotos, reportHeader } from "./data";
import { COLORS, Fields, Paragraph, Photos, ReportDocument, Section, Signatures } from "./layout";
import { pdfText } from "./pdf-text";

const TYPE_COLOR: Record<string, string> = { major_nc: COLORS.danger, minor_nc: COLORS.accent, observation: COLORS.muted, opportunity: COLORS.brandMid };
const person = (p: AuditDetail["creator"]) => (p ? p.full_name || p.email : null);

export async function auditReport(supabase: ServerSupabase, ctx: OrgContext, audit: AuditDetail) {
  const [header, photos] = await Promise.all([
    reportHeader(supabase, ctx, { kind: "Relatório de auditoria interna", code: audit.code, title: audit.title, status: AUDIT_STATUS_LABELS[audit.status] }),
    loadPhotos(supabase, ctx.organization.id, "audit-finding", audit.findings.map((f) => f.id)),
  ]);
  const totals = FINDING_TYPES.map((t) => ({ t, n: audit.findings.filter((f) => f.finding_type === t).length }));

  return (
    <ReportDocument header={header}>
      <Section title="Identificação">
        <Fields items={[
          { label: "Tipo", value: AUDIT_TYPE_LABELS[audit.audit_type] },
          { label: "Norma de referência", value: audit.standard },
          { label: "Data planejada", value: formatDateOnly(audit.planned_date) },
          { label: "Auditor líder", value: person(audit.lead) },
          { label: "Obra auditada", value: audit.project ? `${audit.project.code} · ${audit.project.name}` : "Sistema de gestão (geral)" },
          { label: "Período", value: audit.started_at ? `${formatDateTime(audit.started_at)}${audit.completed_at ? ` a ${formatDateTime(audit.completed_at)}` : ""}` : null },
          { label: "Escopo", value: audit.scope, wide: true },
        ]} />
      </Section>
      <Section title="Resumo das constatações">
        <View style={{ flexDirection: "row", gap: 8 }}>
          {totals.map(({ t, n }) => (
            <View key={t} style={{ flex: 1, borderWidth: 0.75, borderColor: COLORS.line, borderRadius: 3, padding: 6 }}>
              <Text style={{ fontSize: 16, fontFamily: "Helvetica-Bold", color: TYPE_COLOR[t] }}>{n}</Text>
              <Text style={{ fontSize: 7.5, color: COLORS.muted }}>{FINDING_TYPE_LABELS[t]}</Text>
            </View>
          ))}
        </View>
      </Section>
      <Section title="Constatações">
        {audit.findings.length === 0 ? <Paragraph empty="Nenhuma constatação registrada.">{null}</Paragraph> : audit.findings.map((f, i) => (
          <View key={f.id} style={{ borderLeftWidth: 2, borderLeftColor: TYPE_COLOR[f.finding_type], paddingLeft: 8, marginBottom: 10 }} wrap={false}>
            <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold", color: TYPE_COLOR[f.finding_type] }}>
              {pdfText(`${i + 1}. ${FINDING_TYPE_LABELS[f.finding_type]}${f.clause ? ` · Cláusula ${f.clause}` : ""}${f.nc ? ` · ${f.nc.code}` : ""}`)}
            </Text>
            <Text style={{ marginTop: 2 }}>{pdfText(f.description)}</Text>
            {f.evidence && <Text style={{ marginTop: 2, fontSize: 8.5, color: COLORS.muted }}>{pdfText(`Evidência objetiva: ${f.evidence}`)}</Text>}
            <Photos photos={photos.get(f.id) ?? []} />
          </View>
        ))}
      </Section>
      <Section title="Conclusão da auditoria">
        <Paragraph empty={audit.status === "completed" ? "Sem resumo registrado." : "Auditoria ainda não concluída."}>{audit.summary}</Paragraph>
      </Section>
      <Signatures roles={["Auditor líder", "Representante da direção"]} />
    </ReportDocument>
  );
}
