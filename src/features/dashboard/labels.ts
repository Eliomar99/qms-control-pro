// Rótulos centralizados nos módulos de origem; aqui aceitam qualquer status vindo do agregado SQL.
import { DOCUMENT_STATUS_LABELS as DOC } from "@/features/documents/labels";
import { PROJECT_STATUS_LABELS as PROJ } from "@/features/projects/labels";

export const DOCUMENT_STATUS_LABELS: Record<string, string> = DOC;
export const PROJECT_STATUS_LABELS: Record<string, string> = PROJ;

import { NC_SEVERITY_LABELS as SEV } from "@/features/non-conformities/labels";
export const NC_SEVERITY_LABELS: Record<string, string> = SEV;
