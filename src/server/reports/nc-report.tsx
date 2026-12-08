import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { ServerSupabase } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type { OrgContext } from "@/server/auth/session";
import type { NcDetail } from "@/server/repositories/non-conformities";
import { NC_ORIGIN_LABELS, NC_SEVERITY_LABELS, NC_STATUS_LABELS } from "@/features/non-conformities/labels";
import { loadPhotos, reportHeader } from "./data";
import { Cell, Fields, Paragraph, Photos, ReportDocument, Section, Signatures, Table, type Column } from "./layout";

const person = (p: NcDetail["creator"]) => (p ? p.full_name || p.email : null);
type Ev = NcDetail["events"][number];

export async function ncReport(supabase: ServerSupabase, ctx: OrgContext, nc: NcDetail) {
  const orgId = ctx.organization.id;
  const budget = { left: 60 };
  const [items, findings] = await Promise.all([
    supabase.from("inspection_items").select("id").eq("organization_id", orgId).eq("non_conformity_id", nc.id),
    supabase.from("audit_findings").select("id").eq("organization_id", orgId).eq("non_conformity_id", nc.id),
  ]);
  const [header, own, fromItems, fromFindings] = await Promise.all([
    reportHeader(supabase, ctx, { kind: "Relatório de não conformidade", code: nc.code, title: nc.title, status: `${NC_STATUS_LABELS[nc.status]} · Gravidade ${NC_SEVERITY_LABELS[nc.severity].toLowerCase()}` }),
    loadPhotos(supabase, orgId, "nc", [nc.id], budget),
    loadPhotos(supabase, orgId, "inspection-item", (items.data ?? []).map((i) => i.id), budget),
    loadPhotos(supabase, orgId, "audit-finding", (findings.data ?? []).map((f) => f.id), budget),
  ]);
  const ownPhotos = own.get(nc.id) ?? [];
  const originPhotos = [...fromItems.values(), ...fromFindings.values()].flat();
  const closing = [...nc.events].reverse().find((e) => e.to_status === "closed" || e.to_status === "canceled");

  const columns: Column<Ev>[] = [
    { header: "Data", width: "20%", render: (e) => <Cell>{formatDateTime(e.created_at)}</Cell> },
    { header: "Etapa", width: "30%", render: (e) => <Cell bold>{e.from_status ? `${NC_STATUS_LABELS[e.from_status]} -> ${NC_STATUS_LABELS[e.to_status]}` : "RNC registrada"}</Cell> },
    { header: "Usuário", width: "20%", render: (e) => <Cell>{person(e.actor) ?? "Sistema"}</Cell> },
    { header: "Justificativa", width: "30%", render: (e) => <Cell>{e.notes}</Cell> },
  ];

  return (
    <ReportDocument header={header}>
      <Section title="Identificação">
        <Fields items={[
          { label: "Origem", value: NC_ORIGIN_LABELS[nc.origin] },
          { label: "Detectada em", value: formatDateOnly(nc.detected_at) },
          { label: "Prazo", value: nc.due_date ? formatDateOnly(nc.due_date) : null },
          { label: "Responsável", value: person(nc.responsible) },
          { label: "Obra", value: nc.project ? `${nc.project.code} · ${nc.project.name}` : null },
          { label: "Registrada por", value: `${person(nc.creator) ?? "Sistema"} em ${formatDateTime(nc.created_at)}` },
          ...(nc.inspection ? [{ label: "Inspeção de origem", value: `${nc.inspection.code} · ${nc.inspection.title}`, wide: true }] : []),
          ...(nc.audit ? [{ label: "Auditoria de origem", value: `${nc.audit.code} · ${nc.audit.title}`, wide: true }] : []),
        ]} />
      </Section>
      <Section title="Descrição da não conformidade"><Paragraph>{nc.description}</Paragraph></Section>
      <Section title="Ação imediata (disposição)"><Paragraph>{nc.immediate_action}</Paragraph></Section>
      <Section title="Análise de causa raiz"><Paragraph>{nc.root_cause}</Paragraph></Section>
      <Section title="Ação corretiva"><Paragraph>{nc.corrective_action}</Paragraph></Section>
      <Section title="Verificação de eficácia">
        {closing ? (
          <View>
            <Fields items={[
              { label: nc.status === "closed" ? "Encerrada por" : "Cancelada por", value: person(nc.closer) },
              { label: "Data", value: nc.closed_at ? formatDateTime(nc.closed_at) : null },
            ]} />
            <Text>{closing.notes ?? ""}</Text>
          </View>
        ) : <Paragraph empty="Tratamento em andamento.">{null}</Paragraph>}
      </Section>
      {(ownPhotos.length > 0 || originPhotos.length > 0) && (
        <Section title="Evidências">
          {ownPhotos.length > 0 && <Photos photos={ownPhotos} />}
          {originPhotos.length > 0 && (
            <View style={{ marginTop: 6 }} wrap={false}>
              <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>Evidências da {nc.origin === "inspection" ? "inspeção" : "auditoria"} de origem</Text>
              <Photos photos={originPhotos} />
            </View>
          )}
        </Section>
      )}
      <Section title="Histórico do tratamento">
        <Table columns={columns} rows={nc.events} empty="Sem eventos." />
      </Section>
      <Signatures roles={["Responsável pela ação", "Verificação de eficácia"]} />
    </ReportDocument>
  );
}
