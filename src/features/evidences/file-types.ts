/**
 * Tipos de arquivo aceitos como evidência (fotos e PDF).
 * Espelha private.evidence_mime_for_ext (banco) e allowed_mime_types do bucket "evidences".
 */
import { fileExtension, type DocumentFileExt } from "@/features/documents/file-types";

export const EVIDENCE_FILE_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
} as const satisfies Partial<Record<DocumentFileExt, string>>;

export type EvidenceExt = keyof typeof EVIDENCE_FILE_TYPES;
export type EvidenceKind = "nc" | "inspection-item" | "audit-finding";
export const EVIDENCE_KINDS = ["nc", "inspection-item", "audit-finding"] as const satisfies readonly EvidenceKind[];

export const MAX_EVIDENCE_BYTES = 15 * 1024 * 1024;
export const MAX_EVIDENCES_PER_RECORD = 20;
export const EVIDENCE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf";
export const EVIDENCE_HINT = "Fotos (JPG, PNG, WebP) ou PDF · até 15 MB cada";

export function evidenceExtension(name: string): EvidenceExt | null {
  const ext = fileExtension(name);
  return ext && ext in EVIDENCE_FILE_TYPES ? (ext as EvidenceExt) : null;
}

export const isImageMime = (mime: string) => mime.startsWith("image/");
