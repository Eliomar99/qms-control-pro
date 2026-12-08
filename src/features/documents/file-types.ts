/**
 * Tipos de arquivo aceitos em revisões de documentos.
 * Espelha private.document_mime_for_ext (banco) e allowed_mime_types (Storage).
 * Compartilhado entre navegador (validação antecipada) e servidor (verificação final).
 */
export const DOCUMENT_FILE_TYPES = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  dwg: "image/vnd.dwg",
  dxf: "image/vnd.dxf",
  zip: "application/zip",
} as const;

export type DocumentFileExt = keyof typeof DOCUMENT_FILE_TYPES;

export const MAX_DOCUMENT_FILE_BYTES = 50 * 1024 * 1024;
export const DOCUMENT_FILE_ACCEPT = Object.keys(DOCUMENT_FILE_TYPES).map((e) => `.${e}`).join(",");
export const DOCUMENT_FILE_HINT = "PDF, Word, Excel, PowerPoint, imagens, DWG, DXF ou ZIP · até 50 MB";

export function fileExtension(name: string): DocumentFileExt | null {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  const ext = m?.[1].toLowerCase();
  return ext && ext in DOCUMENT_FILE_TYPES ? (ext as DocumentFileExt) : null;
}

/** Nome seguro para o caminho no Storage (o nome original é guardado à parte). */
export function storageFileName(name: string): string {
  const ext = fileExtension(name) ?? "bin";
  const base = name
    .replace(/\.[^.]*$/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 100);
  return `${base || "arquivo"}.${ext}`;
}

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP = [0x50, 0x4b, 0x03, 0x04];

/**
 * Confere a assinatura binária ("magic bytes") com a extensão declarada,
 * impedindo, por exemplo, um executável renomeado para .pdf.
 */
export function contentMatchesExtension(ext: DocumentFileExt, head: Uint8Array): boolean {
  switch (ext) {
    case "pdf": return startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "png": return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
    case "jpeg": return startsWith(head, [0xff, 0xd8, 0xff]);
    case "webp": return startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8);
    case "doc":
    case "xls":
    case "ppt": return startsWith(head, OLE);
    case "docx":
    case "xlsx":
    case "pptx":
    case "zip": return startsWith(head, ZIP);
    case "dwg": return startsWith(head, [0x41, 0x43, 0x31, 0x30]); // "AC10"
    case "dxf": {
      // DXF é texto (ASCII) ou binário com cabeçalho próprio.
      const text = new TextDecoder("latin1").decode(head.slice(0, 64));
      return /^\s*0\s*[\r\n]+\s*SECTION/i.test(text) || text.startsWith("AutoCAD Binary DXF") || /^\s*999/.test(text);
    }
  }
}
