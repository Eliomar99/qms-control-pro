import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { EvidenceKind } from "@/features/evidences/file-types";

const BUCKET = "evidences";
const SIGNED_URL_SECONDS = 600;
const COLUMN = { nc: "non_conformity_id", "inspection-item": "inspection_item_id", "audit-finding": "audit_finding_id" } as const;

export interface Evidence {
  id: string;
  parentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  createdAt: string;
  uploadedBy: string | null;
  /** URL assinada de curta duração, emitida sob o RLS do usuário. */
  url: string | null;
  downloadUrl: string | null;
}

type Row = {
  id: string; non_conformity_id: string | null; inspection_item_id: string | null; audit_finding_id: string | null;
  storage_path: string; file_name: string; mime_type: string; file_size_bytes: number; caption: string | null;
  created_at: string; uploader: { full_name: string } | null;
};

async function withUrls(supabase: ServerSupabase, rows: Row[]): Promise<Evidence[]> {
  if (!rows.length) return [];
  const paths = rows.map((r) => r.storage_path);
  const [view, download] = await Promise.all([
    supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS),
    supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS, { download: true }),
  ]);
  const byPath = (list: typeof view.data) => new Map((list ?? []).map((s) => [s.path, s.signedUrl]));
  const v = byPath(view.data);
  const d = byPath(download.data);
  return rows.map((r) => ({
    id: r.id,
    parentId: (r.non_conformity_id ?? r.inspection_item_id ?? r.audit_finding_id)!,
    fileName: r.file_name,
    mimeType: r.mime_type,
    sizeBytes: r.file_size_bytes,
    caption: r.caption,
    createdAt: r.created_at,
    uploadedBy: r.uploader?.full_name ?? null,
    url: v.get(r.storage_path) ?? null,
    downloadUrl: d.get(r.storage_path) ?? null,
  }));
}

const SELECT = "id, non_conformity_id, inspection_item_id, audit_finding_id, storage_path, file_name, mime_type, file_size_bytes, caption, created_at, uploader:profiles!evidence_files_uploaded_by_fkey(full_name)";

/** Evidências de vários registros do mesmo tipo, agrupadas pelo registro. */
export async function listEvidences(supabase: ServerSupabase, orgId: string, kind: EvidenceKind, parentIds: string[]) {
  const grouped = new Map<string, Evidence[]>();
  if (!parentIds.length) return grouped;
  const { data, error } = await supabase
    .from("evidence_files")
    .select(SELECT)
    .eq("organization_id", orgId)
    .in(COLUMN[kind], parentIds)
    .order("created_at");
  if (error) throw toAppError(error, "evidences.list");
  for (const e of await withUrls(supabase, data as Row[])) {
    grouped.set(e.parentId, [...(grouped.get(e.parentId) ?? []), e]);
  }
  return grouped;
}

/** Evidências registradas na origem de uma RNC (item de inspeção ou constatação de auditoria). */
export async function listNcOriginEvidences(supabase: ServerSupabase, orgId: string, ncId: string): Promise<Evidence[]> {
  const [items, findings] = await Promise.all([
    supabase.from("inspection_items").select("id").eq("organization_id", orgId).eq("non_conformity_id", ncId),
    supabase.from("audit_findings").select("id").eq("organization_id", orgId).eq("non_conformity_id", ncId),
  ]);
  if (items.error) throw toAppError(items.error, "evidences.originItems");
  if (findings.error) throw toAppError(findings.error, "evidences.originFindings");
  const [a, b] = await Promise.all([
    listEvidences(supabase, orgId, "inspection-item", items.data.map((i) => i.id)),
    listEvidences(supabase, orgId, "audit-finding", findings.data.map((f) => f.id)),
  ]);
  return [...a.values(), ...b.values()].flat();
}

/** Página onde o registro é exibido (para revalidação), validando que pertence à empresa. */
export async function evidenceParentRoute(supabase: ServerSupabase, orgId: string, kind: EvidenceKind, parentId: string): Promise<string | null> {
  if (kind === "nc") {
    const { data } = await supabase.from("non_conformities").select("id").eq("organization_id", orgId).eq("id", parentId).maybeSingle();
    return data ? `/non-conformities/${data.id}` : null;
  }
  if (kind === "inspection-item") {
    const { data } = await supabase.from("inspection_items").select("inspection_id").eq("organization_id", orgId).eq("id", parentId).maybeSingle();
    return data ? `/inspections/${data.inspection_id}` : null;
  }
  const { data } = await supabase.from("audit_findings").select("audit_id").eq("organization_id", orgId).eq("id", parentId).maybeSingle();
  return data ? `/internal-audits/${data.audit_id}` : null;
}

export async function readUploadedEvidence(supabase: ServerSupabase, path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw new AppError("Arquivo não encontrado no armazenamento. Envie o arquivo novamente.", "not_found");
  return new Uint8Array(await data.arrayBuffer());
}

export async function insertEvidence(
  supabase: ServerSupabase,
  orgId: string,
  v: { kind: EvidenceKind; parentId: string; storagePath: string; fileName: string; caption: string | null; checksum: string },
) {
  const { error } = await supabase.from("evidence_files").insert({
    organization_id: orgId,
    non_conformity_id: v.kind === "nc" ? v.parentId : null,
    inspection_item_id: v.kind === "inspection-item" ? v.parentId : null,
    audit_finding_id: v.kind === "audit-finding" ? v.parentId : null,
    storage_path: v.storagePath,
    file_name: v.fileName,
    caption: v.caption,
    checksum_sha256: v.checksum,
  });
  if (error) throw toAppError(error, "evidences.insert");
}

/** Remove o vínculo (o RLS só permite com o registro aberto). Retorna a rota a revalidar. */
export async function deleteEvidence(supabase: ServerSupabase, orgId: string, id: string): Promise<string | null> {
  const { data: row, error: readError } = await supabase
    .from("evidence_files")
    .select("non_conformity_id, inspection_item_id, audit_finding_id")
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (readError) throw toAppError(readError, "evidences.get");
  if (!row) throw new AppError("Evidência não encontrada.", "not_found");
  const { data, error } = await supabase.from("evidence_files").delete().eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "evidences.delete");
  if (!data.length) throw new AppError("Esta evidência não pode mais ser removida: o registro está encerrado ou você não tem permissão.", "forbidden");
  const kind: EvidenceKind = row.non_conformity_id ? "nc" : row.inspection_item_id ? "inspection-item" : "audit-finding";
  return evidenceParentRoute(supabase, orgId, kind, (row.non_conformity_id ?? row.inspection_item_id ?? row.audit_finding_id)!);
}

export async function getStorageUsage(supabase: ServerSupabase, orgId: string) {
  const { data, error } = await supabase.rpc("get_storage_usage", { p_org: orgId });
  if (error) throw toAppError(error, "evidences.storageUsage");
  return data as { used_bytes: number; limit_mb: number | null };
}
