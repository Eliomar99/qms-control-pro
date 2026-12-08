import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { OrgContext } from "@/server/auth/session";
import { getOrganization } from "@/server/repositories/organizations";
import type { EvidenceKind } from "@/features/evidences/file-types";
import { contentMatchesExtension } from "@/features/documents/file-types";
import type { PdfImage, ReportHeader, ReportPhoto } from "./layout";

/** Limite de fotos incorporadas por relatório (as demais aparecem pelo nome). */
const MAX_EMBEDDED_PHOTOS = 60;
const COLUMN = { nc: "non_conformity_id", "inspection-item": "inspection_item_id", "audit-finding": "audit_finding_id" } as const;

async function download(supabase: ServerSupabase, bucket: string, path: string, mime: string | null): Promise<PdfImage | null> {
  const format = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : null;
  if (!format) return null; // WebP e PDF não são incorporáveis no PDF
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  // Conteúdo diferente do tipo declarado não é incorporado (evita falha na geração).
  if (!contentMatchesExtension(format, bytes.subarray(0, 64))) return null;
  return { data: bytes, format };
}

/** Fotos das evidências, baixadas sob o RLS do usuário, agrupadas por registro. */
export async function loadPhotos(supabase: ServerSupabase, orgId: string, kind: EvidenceKind, parentIds: string[], budget = { left: MAX_EMBEDDED_PHOTOS }) {
  const grouped = new Map<string, ReportPhoto[]>();
  if (!parentIds.length) return grouped;
  const column = COLUMN[kind];
  const { data, error } = await supabase
    .from("evidence_files")
    .select("non_conformity_id, inspection_item_id, audit_finding_id, storage_path, file_name, mime_type, caption")
    .eq("organization_id", orgId)
    .in(column, parentIds)
    .order("created_at");
  if (error) throw toAppError(error, "reports.photos");
  for (const row of data) {
    const parent = (row.non_conformity_id ?? row.inspection_item_id ?? row.audit_finding_id)!;
    const embed = budget.left > 0 && row.mime_type.startsWith("image/");
    if (embed) budget.left -= 1;
    const image = embed ? await download(supabase, "evidences", row.storage_path, row.mime_type) : null;
    grouped.set(parent, [...(grouped.get(parent) ?? []), { image, fileName: row.file_name, caption: row.caption }]);
  }
  return grouped;
}

export async function reportHeader(
  supabase: ServerSupabase,
  ctx: OrgContext,
  v: { kind: string; code: string; title: string; status: string },
): Promise<ReportHeader> {
  const org = await getOrganization(supabase, ctx.organization.id);
  const logoMime = org.logo_path?.endsWith(".png") ? "image/png" : org.logo_path?.match(/\.jpe?g$/) ? "image/jpeg" : null;
  const logo = org.logo_path ? await download(supabase, "organization-logos", org.logo_path, logoMime) : null;
  const { data: me } = await supabase.from("profiles").select("full_name").eq("id", ctx.userId).maybeSingle();
  const detail = [org.legal_name, org.tax_id ? `CNPJ ${org.tax_id}` : null, org.city && org.state ? `${org.city}/${org.state}` : null]
    .filter(Boolean).join(" · ");
  return {
    orgName: org.name,
    orgDetail: detail || null,
    logo,
    ...v,
    generatedBy: me?.full_name || ctx.email,
    generatedAt: formatDateTime(new Date()),
  };
}

export async function logReport(supabase: ServerSupabase, orgId: string, entity: "non_conformity" | "inspection" | "quality_audit", id: string) {
  const { error } = await supabase.rpc("log_report_generated", { p_org: orgId, p_entity: entity, p_id: id });
  if (error) throw toAppError(error, "reports.log");
}
